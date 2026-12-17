import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { dotActions, reminderRequest } from '../server/chat-work.mjs';
import { createDot } from '../server/dot.mjs';
import { gmailPayload } from '../server/google.mjs';
import { proactiveInbox } from '../server/inbox.mjs';
import { mainChat, mainThread } from '../server/main-chat.mjs';
import { hash, workspace } from '../server/store.mjs';
import { hostedResearch } from '../server/web-research.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'beacon-actions-'));
  const store = workspace(root);
  t.after(() => {
    store.db.close();
    rmSync(root, { recursive: true, force: true });
  });
  store.saveToken('gmail', { refresh_token: 'synthetic-only', scope: 'https://www.googleapis.com/auth/gmail.send' });
  return store;
}

test('a natural-language reply searches Gmail, previews an editable draft and sends once after approval', async t => {
  const store = fixture(t);
  const mailbox = 'owner@example.invalid';
  const sends = [];
  const searched = [];
  const dot = createDot(store, { googleClientId: 'fixture', googleClientSecret: 'fixture' }, undefined, {
    readApp: (_store, app, query) => {
      searched.push([app, query]);
      return [{ title: 'Inspection', url: 'https://mail.google.com/mail/u/0/#all/a1', email: mailbox,
        content: 'Fixture request', reply: { to: 'agent@example.invalid', subject: 'Inspection',
          threadId: 'abc', messageId: '<receipt@example.invalid>' } }];
    },
    respond: async () => '{"source":1,"body":"Could you send the inspection certificate?","question":""}',
    send: async (_store, _config, draft, id) => {
      sends.push(gmailPayload(draft, id));
      return { id: 'sent1', threadId: 'abc' };
    }
  });
  dot.recover();
  const id = randomUUID();
  dot.enqueue({ id, thread: mainThread, prompt: 'Reply to the agent about the inspection certificate' });
  await dot.runNext();
  assert.equal(searched[0][0], 'gmail');
  assert.equal(sends.length, 0);
  const [draft] = dot.actions.byMessage(mainThread).get(id + ':assistant');
  assert.deepEqual(draft.to, ['agent@example.invalid']);
  assert.equal(draft.from, mailbox);
  const revised = await dot.actions.action({ id: draft.id, revision: draft.revision, action: 'edit',
    draft: { to: draft.to, cc: 'colleague@example.invalid', subject: draft.subject, body: 'Please send the record.', follow: true } });
  await assert.rejects(dot.actions.action({ id: draft.id, revision: draft.revision, action: 'send' }), /changed/);
  assert.equal(sends.length, 0);
  dot.enqueue({ id: randomUUID(), thread: mainThread, prompt: 'Send it' });
  await dot.runNext();
  await dot.actions.action({ id: draft.id, revision: revised.revision, action: 'send' });
  assert.equal(sends.length, 1);
  assert.equal(sends[0].threadId, 'abc');
  const raw = Buffer.from(sends[0].raw, 'base64url').toString();
  assert.match(raw, /Cc: colleague@example.invalid\r\n/);
  assert.match(raw, /In-Reply-To: <receipt@example.invalid>/);
  assert.equal(Buffer.from(raw.split('\r\n\r\n')[1], 'base64').toString(), 'Please send the record.');
  assert(dot.tasks().scheduled.some(task => task.kind === 'reply-watch'));
  assert.equal(dot.actions.pending(mainThread).length, 0);
  const receivedAt = Date.now() + 1000;
  const reply = { threadId: 'abc', receivedAt, url: 'https://mail.google.com/mail/u/0/#all/reply' };
  assert.equal(dot.actions.watchedReply(hash('other@example.invalid'), reply, receivedAt), false);
  assert.equal(dot.actions.watchedReply(hash(mailbox), reply, receivedAt), true);
  assert.equal(dot.actions.watchedReply(hash(mailbox), reply, receivedAt), false);
  assert(!dot.tasks().scheduled.some(task => task.kind === 'reply-watch'));
});

test('an unknown send outcome is visible and a duplicate approval does not resend', async t => {
  const store = fixture(t);
  const chat = mainChat(store);
  chat.ensure();
  chat.post({ id: 'preview', kind: 'draft', body: 'Review', created: Date.now() });
  let attempts = 0;
  const actions = dotActions(store, {}, chat, { send: async () => { attempts++; throw new Error('network interruption'); } });
  actions.draft(mainThread, 'preview', { from: 'owner@example.invalid', to: ['recipient@example.invalid'],
    subject: 'Fixture', body: 'Fixture', follow: true });
  const [draft] = actions.pending(mainThread);
  await assert.rejects(actions.action({ id: draft.id, revision: draft.revision, action: 'send' }), /did not confirm/);
  await assert.rejects(actions.action({ id: draft.id, revision: draft.revision, action: 'send' }), /already being handled/);
  assert.equal(actions.byMessage(mainThread).get('preview')[0].status, 'uncertain');
  assert.equal(attempts, 1);
});

test('a short approval in a different discussion cannot send an older pending draft', async t => {
  const store = fixture(t);
  let sends = 0;
  const dot = createDot(store, {}, undefined, { send: async () => { sends++; } });
  dot.recover();
  const time = Date.now() - 2000;
  dot.chat.post({ id: 'old-preview', kind: 'draft', body: 'Review this email', created: time });
  dot.actions.draft(mainThread, 'old-preview', { from: 'owner@example.invalid', to: ['recipient@example.invalid'],
    subject: 'Fixture', body: 'Fixture' });
  dot.chat.post({ id: 'new-topic', kind: 'update', body: 'A different topic', created: time + 1000 });
  dot.enqueue({ id: randomUUID(), thread: mainThread, prompt: 'Send it' });
  await dot.runNext();
  assert.equal(sends, 0);
  assert.equal(dot.actions.pending(mainThread).length, 1);
});

test('quiet Gmail scans report a supported monthly price increase once and ignore routine receipts', async t => {
  const store = fixture(t);
  const now = Date.UTC(2026, 11, 17, 12);
  const messages = [
    { id: 'old', title: 'Receipt', content: 'Fixture Media billed Plus at £10.00 per month.', url: 'https://mail.google.com/a', receivedAt: now - 60000 },
    { id: 'new', title: 'Price change', content: 'Fixture Media Plus will cost £13.00 per month.', url: 'https://mail.google.com/b', receivedAt: now },
    { id: 'duplicate', title: 'Receipt', content: 'Fixture Media Plus £13.00 monthly payment.', url: 'https://mail.google.com/c', receivedAt: now }
  ];
  const inbox = proactiveInbox(store, {}, {
    now: () => now,
    scan: () => ({ mailbox: 'fixture', messages }),
    respond: async ({ messages: input }) => {
      assert(Array.isArray(JSON.parse(input.at(-1).content)));
      return JSON.stringify({ suggestions: [], billing: messages.map((_, i) => ({
        index: i + 1, merchant: 'Fixture Media', product: 'Plus', amount: i ? '£13.00' : '£10.00', period: 'month',
        event: i === 1 ? 'price-change' : 'charge'
      })) });
    }
  });
  inbox.recover();
  await inbox.runPending();
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM messages').get().n, 0);
  await inbox.runPending();
  const rows = store.db.prepare('SELECT body, sources FROM messages').all();
  assert.equal(rows.length, 1);
  assert.match(rows[0].body, /£13\.00 per month, up £3\.00/);
  assert.equal(JSON.parse(rows[0].sources).length, 2);
});

test('a reminder and watch persist, stay quiet and deliver only when due or matched', async t => {
  const store = fixture(t);
  const chat = mainChat(store);
  chat.ensure();
  let now = Date.UTC(2026, 11, 17, 12);
  const actions = dotActions(store, {}, chat, { now: () => now });
  chat.post({ id: 'created', kind: 'reminder', body: 'Scheduled', created: now });
  const reminder = reminderRequest('Remind me to check the invoice this evening', 'Europe/London', now);
  assert.equal(reminder.due, Date.UTC(2026, 11, 17, 19));
  assert.equal(reminder.title, 'check the invoice');
  actions.schedule(mainThread, 'created', reminder);
  actions.watch(mainThread, 'created', { query: 'Fixture controller', price: 45 });
  actions.tick();
  await actions.checkWatch(async () => ({ matched: false }));
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM messages').get().n, 1);
  now = reminder.due;
  actions.tick();
  actions.tick();
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM messages').get().n, 2);
  now = Date.UTC(2026, 11, 18, 1);
  await actions.checkWatch(async () => ({ matched: true, text: '£42 delivered', sources: [{ title: 'Retailer', url: 'https://example.invalid/' }] }));
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM messages').get().n, 3);
});

test('a payment deadline triggers a Gmail receipt check and one concise sourced result', async t => {
  const store = fixture(t);
  const subject = 'Invoice A14980';
  const lookups = [];
  const inbox = proactiveInbox(store, {}, {
    scan: () => ({ mailbox: 'fixture', messages: [{ id: 'a', title: subject, url: 'https://mail.google.com/a',
      content: 'Invoice A14980 is due today by manual payment.' }] }),
    lookup: async (_store, app, query) => {
      lookups.push([app, query]);
      return [{ title: 'Payment receipt', url: 'https://mail.google.com/b', content: 'A14980 was paid.' }];
    },
    respond: async ({ messages }) => {
      const input = JSON.parse(messages.at(-1).content);
      if (Array.isArray(input)) return JSON.stringify({ suggestions: [{ index: 1, kind: 'update',
        summary: 'Invoice due', nextStep: 'Check for a matching receipt.' }] });
      assert.equal(input.paymentEvidence[0].content, 'A14980 was paid.');
      return JSON.stringify({ output: 'I found a receipt for invoice A14980.', question: '' });
    }
  });
  inbox.recover();
  await inbox.runPending();
  await inbox.runPending();
  assert.deepEqual(lookups, [['gmail', '"A14980" {receipt paid payment}']]);
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM messages').get().n, 1);
  const message = store.db.prepare('SELECT body, sources FROM messages').get();
  assert.match(message.body, /found a receipt/);
  assert.equal(JSON.parse(message.sources).length, 2);
});

test('hosted research requires a finished search and direct citations for a price watch', async () => {
  const fetchWeb = async (_url, request) => {
    const body = JSON.parse(request.body);
    assert.equal(body.store, false);
    assert.equal(body.tools[0].type, 'web_search');
    assert.match(body.input, /Fixture controller/);
    return Response.json({ output: [{ type: 'web_search_call', status: 'completed' }, {
      type: 'message', content: [{ type: 'output_text', text: 'OFFER: £40.00 delivered.',
        annotations: [{ type: 'url_citation', title: 'Fixture retailer', url: 'https://example.com/product' }] }]
    }] });
  };
  const result = await hostedResearch({ query: 'Fixture controller', model: 'fixture', key: 'synthetic',
    watch: true, watchPrice: 45, fetchWeb });
  assert(result.matched);
  assert.equal(result.sources.length, 1);
});
