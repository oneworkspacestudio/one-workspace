import { DatabaseSync } from 'node:sqlite';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function secret(dir, name, size = 32) {
  const path = join(dir, name);
  if (!existsSync(path)) {
    try {
      writeFileSync(path, randomBytes(size).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  return readFileSync(path, 'utf8').trim();
}

export const hash = value => createHash('sha256').update(value).digest('hex');

export function workspace(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const key = Buffer.from(secret(dir, 'connector.key'), 'base64url');
  const db = new DatabaseSync(join(dir, 'beacon.sqlite'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS threads (id TEXT PRIMARY KEY, title TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, thread TEXT NOT NULL REFERENCES threads(id), role TEXT NOT NULL,
      body TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL, sources TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread, created);
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, thread TEXT NOT NULL REFERENCES threads(id),
      prompt TEXT NOT NULL, app TEXT, query TEXT, created INTEGER NOT NULL, status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS connectors (app TEXT PRIMARY KEY, token TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth (
      state TEXT PRIMARY KEY, app TEXT NOT NULL, session TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS provider_keys (provider TEXT PRIMARY KEY, secret TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS job_models (
      job TEXT PRIMARY KEY REFERENCES jobs(id), provider TEXT NOT NULL, model TEXT NOT NULL, allow_cloud INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS job_actions (
      job TEXT PRIMARY KEY REFERENCES jobs(id), value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inbox_reviewed (
      mailbox TEXT NOT NULL, message TEXT NOT NULL, checked INTEGER NOT NULL, PRIMARY KEY (mailbox, message)
    );
    CREATE TABLE IF NOT EXISTS inbox_suggestions (
      id TEXT PRIMARY KEY, subject TEXT NOT NULL, url TEXT NOT NULL, summary TEXT NOT NULL,
      next_step TEXT NOT NULL, kind TEXT NOT NULL, context TEXT NOT NULL, status TEXT NOT NULL,
      output TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS inbox_retries (
      task TEXT PRIMARY KEY REFERENCES inbox_suggestions(id), attempts INTEGER NOT NULL, next_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS billing_observations (
      id TEXT PRIMARY KEY, mailbox TEXT NOT NULL, merchant TEXT NOT NULL,
      product TEXT NOT NULL, recorded INTEGER NOT NULL, payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS billing_observations_lookup ON billing_observations(mailbox, merchant, recorded);
    CREATE TABLE IF NOT EXISTS chat_updates (
      message TEXT PRIMARY KEY REFERENCES messages(id), kind TEXT NOT NULL,
      suggestion TEXT REFERENCES inbox_suggestions(id)
    );
    CREATE INDEX IF NOT EXISTS chat_updates_suggestion ON chat_updates(suggestion);
    CREATE TABLE IF NOT EXISTS dot_actions (
      id TEXT PRIMARY KEY, thread TEXT NOT NULL REFERENCES threads(id),
      message TEXT REFERENCES messages(id) ON DELETE CASCADE, kind TEXT NOT NULL,
      status TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
      created INTEGER NOT NULL, due INTEGER
    );
    CREATE INDEX IF NOT EXISTS dot_actions_schedule ON dot_actions(kind, status, due);
    CREATE TABLE IF NOT EXISTS browser_handoffs (
      id TEXT PRIMARY KEY, thread TEXT NOT NULL REFERENCES threads(id), message TEXT UNIQUE NOT NULL REFERENCES messages(id),
      url TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL,
      continuation TEXT UNIQUE REFERENCES jobs(id), context TEXT
    );
    CREATE INDEX IF NOT EXISTS browser_handoffs_thread ON browser_handoffs(thread, status);
    CREATE TABLE IF NOT EXISTS chat_work (
      id TEXT PRIMARY KEY, message TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL, status TEXT NOT NULL,
      preview TEXT, created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS chat_work_message ON chat_work(message);
    CREATE INDEX IF NOT EXISTS chat_work_created ON chat_work(created);
  `);

  function encrypt(value) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url');
  }

  function decrypt(value) {
    const buf = Buffer.from(value, 'base64url');
    const cipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12));
    cipher.setAuthTag(buf.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(buf.subarray(28)), cipher.final()]));
  }

  return {
    db,
    seal: encrypt,
    open: decrypt,
    setting(name, fallback = '') {
      return db.prepare('SELECT value FROM preferences WHERE name = ?').get(name)?.value ?? fallback;
    },
    set(name, value) {
      db.prepare('INSERT OR REPLACE INTO preferences VALUES (?, ?)').run(name, value);
    },
    token(app) {
      const row = db.prepare('SELECT token FROM connectors WHERE app = ?').get(app);
      return row && decrypt(row.token);
    },
    saveToken(app, token) {
      db.prepare('INSERT OR REPLACE INTO connectors VALUES (?, ?)').run(app, encrypt(token));
    },
    providerKey(provider) {
      const row = db.prepare('SELECT secret FROM provider_keys WHERE provider = ?').get(provider);
      return row ? decrypt(row.secret) : '';
    },
    saveProviderKey(provider, value) {
      db.prepare('INSERT OR REPLACE INTO provider_keys VALUES (?, ?)').run(provider, encrypt(value));
    },
    transaction(callback) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const value = callback();
        db.exec('COMMIT');
        return value;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
}
