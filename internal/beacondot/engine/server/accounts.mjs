import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { hash } from './store.mjs';

const derive = promisify(scrypt);
const secretPattern = /^[\w-]{43}$/;
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const day = 86400000;

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

export function accounts(store, ownerKey) {
  const db = store.db;
  const owner = { id: 'owner', username: 'Owner', owner: true };
  const ownerDigest = Buffer.from(hash(ownerKey));
  const dummySalt = randomBytes(24);
  let passwordWork = 0;
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL,
      enabled INTEGER NOT NULL, created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS member_sessions (
      id TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id), expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS member_sessions_member ON member_sessions(member);
    CREATE TABLE IF NOT EXISTS member_invites (
      id TEXT PRIMARY KEY, expires INTEGER NOT NULL
    );
  `);

  async function passwordHash(password, salt) {
    if (passwordWork >= 3) fail(503, 'Sign-in is busy. Try again shortly.');
    passwordWork++;
    try { return await derive(password, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }); }
    finally { passwordWork--; }
  }

  function memberView(row) {
    return { id: row.id, username: row.username, owner: false };
  }

  function session(token) {
    if (!secretPattern.test(token)) return null;
    const id = hash(token);
    const now = Date.now();
    if (db.prepare('SELECT 1 FROM sessions WHERE id = ? AND expires > ?').get(id, now)) return { ...owner, session: id };
    const row = db.prepare(`SELECT members.id, members.username FROM member_sessions
      JOIN members ON members.id = member_sessions.member
      WHERE member_sessions.id = ? AND expires > ? AND members.enabled = 1`).get(id, now);
    return row ? { ...memberView(row), session: id } : null;
  }

  function start(identity, ttl, previous) {
    const token = randomBytes(32).toString('base64url');
    const stamp = Date.now();
    const expires = stamp + ttl * 1000;
    store.transaction(() => {
      db.prepare('DELETE FROM sessions WHERE expires <= ?').run(stamp);
      db.prepare('DELETE FROM member_sessions WHERE expires <= ?').run(stamp);
      end(previous);
      if (identity.owner) db.prepare('INSERT INTO sessions VALUES (?, ?)').run(hash(token), expires);
      else db.prepare('INSERT INTO member_sessions VALUES (?, ?, ?)').run(hash(token), identity.id, expires);
    });
    return token;
  }

  function end(identity) {
    if (!identity) return;
    const table = identity.owner ? 'sessions' : 'member_sessions';
    db.prepare('DELETE FROM ' + table + ' WHERE id = ?').run(identity.session);
  }

  async function authenticate(input) {
    if (typeof input.key === 'string' && !input.username) {
      if (input.key.length <= 200 && timingSafeEqual(Buffer.from(hash(input.key.trim())), ownerDigest)) return owner;
      fail(401, 'The workspace key did not match.');
    }
    const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
    if (!usernamePattern.test(username) || typeof input.password !== 'string' ||
      Buffer.byteLength(input.password) > 512) fail(401, 'The username or password did not match.');
    const row = db.prepare('SELECT * FROM members WHERE username = ?').get(username);
    const actual = await passwordHash(input.password, row ? Buffer.from(row.salt, 'base64url') : dummySalt);
    if (!timingSafeEqual(actual, row ? Buffer.from(row.digest, 'base64url') : Buffer.alloc(32)) || !row?.enabled) {
      fail(401, 'The username or password did not match.');
    }
    if (!db.prepare('SELECT 1 FROM members WHERE id = ? AND enabled = 1').get(row.id)) fail(401, 'This account is unavailable.');
    return memberView(row);
  }

  function invite() {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    const expires = now + day;
    store.transaction(() => {
      db.prepare('DELETE FROM member_invites WHERE expires <= ?').run(now);
      if (db.prepare('SELECT count(*) AS total FROM member_invites').get().total >= 24) {
        fail(409, 'There are already 24 pending invitations.');
      }
      db.prepare('INSERT INTO member_invites VALUES (?, ?)').run(hash(token), expires);
    });
    return { token, expires };
  }

  async function join(input) {
    const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
    const { password, invite: token } = input;
    if (!secretPattern.test(token)) fail(400, 'This invitation is invalid or expired.');
    if (!usernamePattern.test(username) || username === 'owner' || typeof password !== 'string' ||
      password.length < 12 || Buffer.byteLength(password) > 512) {
      fail(400, 'Choose a username of 3–32 letters, numbers, dots, hyphens or underscores and a password of at least 12 characters.');
    }
    const inviteId = hash(token);
    if (!db.prepare('SELECT 1 FROM member_invites WHERE id = ? AND expires > ?').get(inviteId, Date.now())) {
      fail(400, 'This invitation is invalid or expired.');
    }
    const salt = randomBytes(24);
    const digest = await passwordHash(password, salt);
    const id = randomUUID();
    return store.transaction(() => {
      if (db.prepare('SELECT 1 FROM members WHERE username = ?').get(username)) fail(409, 'Choose another username.');
      if (db.prepare('SELECT count(*) AS total FROM members').get().total >= 24) fail(409, 'This deployment has reached its member limit.');
      const now = Date.now();
      if (!db.prepare('DELETE FROM member_invites WHERE id = ? AND expires > ?').run(inviteId, now).changes) {
        fail(400, 'This invitation is invalid or expired.');
      }
      db.prepare('INSERT INTO members VALUES (?, ?, ?, ?, 1, ?)')
        .run(id, username, salt.toString('base64url'), digest.toString('base64url'), now);
      return memberView({ id, username });
    });
  }

  function list() {
    return db.prepare('SELECT id, username, enabled, created FROM members ORDER BY username').all();
  }

  function change(id, enabled) {
    store.transaction(() => {
      if (!db.prepare('UPDATE members SET enabled = ? WHERE id = ?').run(Number(enabled), id).changes) fail(404, 'Member unavailable.');
      if (!enabled) db.prepare('DELETE FROM member_sessions WHERE member = ?').run(id);
    });
  }
  return { authenticate, session, start, end, invite, join, list, change };
}
