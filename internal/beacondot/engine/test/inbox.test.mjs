import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { createDot } from '../server/dot.mjs';
import { proactiveInbox } from '../server/inbox.mjs';
import { workspace, hash } from '../server/store.mjs';

function fixture(t, { scan, respond }) {
  const root = mkdtempSync(join(tmpdir(), 'beacon-inbox-'));
  const store = workspace(root);
  t.after(() => {
    store.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  store.saveToken('gmail', { refresh_token: 'synthetic-inbox-token' });
  let time = Date.now();
  const config = { model: 'synthetic-local' };
  const inbox = () => proactiveInbox(store, config, { scan, respond, now: () => time });
  const recover = worker => store.transaction(() => worker.recover());
  return { store, inbox, recover, tasks: () => createDot(store, config).tasks(), advance: ms => { time += ms; } };
}

test('Gmail queues all six follow-ups and posts a decision request only in chat', async t => {
  const messages = Array.from({ length: 6 }, (_, i) => ({
    id: String(i), title: 'Fixture email ' + i, content: 'Synthetic evidence ' + i, url: 'https://example.invalid/' + i
  }));
  const { store, inbox, recover, tasks } = fixture(t, {
    scan: (_store, _config, seen) => ({ mailbox: 'fixture', messages: messages.filter(message => !seen('fixture', message.id)) }),
    respond: ({ provider, json, messages: input }) => {
      assert.equal(provider, 'ollama');
      assert.equal(json, true);
      const evidence = JSON.parse(input.at(-1).content);
      return JSON.stringify(Array.isArray(evidence) ? {
        suggestions: evidence.map(({ index }) => ({
          index, kind: index % 2 ? 'plan' : 'reply', summary: 'Synthetic summary', nextStep: 'Prepare the follow-up.'
        }))
      } : {
        output: 'Prepared ' + evidence.subject,
        question: evidence.subject === messages[5].title ? 'Which of the two dates should I use?' : ''
      });
    }
  });
  const worker = inbox();
  recover(worker);
  await worker.runPending();
  assert.equal(tasks().active.length, 6);
  assert(tasks().active.every(task => task.status === 'queued'));
  for (const message of messages) await worker.runPending();
  assert.equal(tasks().active.length, 0);
  assert.equal(tasks().recent.length, 6);
  assert(tasks().recent.every(task => task.status === 'done'));
  assert(!JSON.stringify(tasks()).includes('Which of the two dates'));
  const prepared = store.db.prepare(`SELECT body FROM messages JOIN chat_updates ON messages.id = chat_updates.message
    WHERE kind IN ('plan', 'draft')`).all();
  assert.equal(prepared.length, 6);
  assert.equal(prepared.filter(message => message.body.includes('Which of the two dates')).length, 1);
});

test('older suggestions are recovered, and a failed attempt retries after restart', async t => {
  let attempts = 0;
  const { store, inbox, recover, tasks, advance } = fixture(t, {
    scan: () => ({ mailbox: 'fixture', messages: [] }),
    respond: ({ messages }) => {
      const { subject } = JSON.parse(messages.at(-1).content);
      if (subject === 'Prior draft' && ++attempts === 1) throw new Error('Synthetic temporary failure');
      if (subject === 'Prior plan') return '{}';
      return JSON.stringify({ output: 'Prepared fixture draft', question: '' });
    }
  });
  const insert = store.db.prepare(`INSERT INTO inbox_suggestions
    (id, subject, url, summary, next_step, kind, context, status, created)
    VALUES (?, ?, 'https://example.invalid/', 'Summary', 'Prepare follow-up', ?, ?, ?, ?)`);
  const draft = hash('prior draft'), plan = hash('prior plan'), dismissed = hash('dismissed');
  const time = Date.now();
  for (const [id, title, kind, status] of [[draft, 'Prior draft', 'reply', 'suggested'],
    [plan, 'Prior plan', 'plan', 'error'], [dismissed, 'Dismissed item', 'reply', 'dismissed']]) {
    insert.run(id, title, kind, store.seal('Synthetic evidence'), status, time);
  }
  const worker = inbox();
  recover(worker);
  assert.equal(tasks().active.length, 2);
  await worker.runPending();
  await worker.runPending();
  assert(tasks().active.every(task => task.status === 'queued' && task.retry_at > time));
  const restarted = inbox();
  recover(restarted);
  await restarted.runPending();
  assert.equal(attempts, 1);
  advance(5 * 60000);
  await restarted.runPending();
  await restarted.runPending();
  assert.equal(attempts, 2);
  assert.equal(tasks().recent.find(task => task.id === draft).status, 'done');
  advance(10 * 60000);
  await restarted.runPending();
  assert.equal(tasks().active.length, 0);
  assert.equal(tasks().recent.find(task => task.id === plan).status, 'error');
  assert.equal(store.db.prepare('SELECT status FROM inbox_suggestions WHERE id = ?').get(dismissed).status, 'dismissed');
  assert.equal(store.db.prepare("SELECT count(*) AS n FROM chat_updates WHERE kind = 'status' AND suggestion = ?").get(plan).n, 1);
});
