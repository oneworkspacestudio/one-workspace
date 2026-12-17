import { randomUUID } from 'node:crypto';
import { HttpError } from './http-error.mjs';
import { gmailCanSend, sendGmail, validEmail } from './google.mjs';
import { hash } from './store.mjs';

export function activityLog(store) {
  const { db } = store;

  function start(message, kind, title, detail) {
    const id = randomUUID();
    db.prepare("INSERT INTO chat_work VALUES (?, ?, ?, ?, ?, 'running', NULL, ?)")
      .run(id, message, kind, title, detail, Date.now());
    return {
      finish(status, detail, frame) {
        const preview = frame?.length > 0 && frame.length <= 256 * 1024
          ? store.seal(frame.toString('base64')) : null;
        db.prepare('UPDATE chat_work SET status = ?, detail = ?, preview = ? WHERE id = ?')
          .run(status, detail, preview, id);
        if (preview) {
          db.exec(`UPDATE chat_work SET preview = NULL WHERE id IN
            (SELECT id FROM chat_work WHERE preview IS NOT NULL ORDER BY created DESC, rowid DESC LIMIT -1 OFFSET 40)`);
        }
      }
    };
  }

  function list(thread) {
    return db.prepare(`SELECT id, message, kind, title, detail, status, preview IS NOT NULL AS has_preview
      FROM chat_work WHERE message IN (
        SELECT id FROM messages WHERE thread = ? ORDER BY created DESC, rowid DESC LIMIT 100
      ) ORDER BY created, rowid`).all(thread);
  }

  function preview(id) {
    const sealed = db.prepare('SELECT preview FROM chat_work WHERE id = ?').get(id)?.preview;
    return sealed && Buffer.from(store.open(sealed), 'base64');
  }

  function recover() {
    db.exec("DELETE FROM chat_work WHERE message IN (SELECT id FROM messages WHERE status = 'running')");
  }

  return { start, list, preview, recover };
}

const day = 86400000;
const idPattern = /^[0-9a-f-]{36}$/i;

function addresses(input) {
  const values = typeof input === 'string' ? input.split(/[;,]/).map(value => value.trim()).filter(Boolean) :
    Array.isArray(input) ? input : [];
  if (values.length > 10 || !values.every(validEmail)) throw new HttpError(400, 'Use up to ten email addresses per field.');
  return [...new Set(values.map(value => value.toLowerCase()))];
}

function mailFields(input) {
  const to = addresses(input.to);
  const cc = addresses(input.cc).filter(address => !to.includes(address));
  const subject = typeof input.subject === 'string' ? input.subject.trim() : '';
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (!to.length || !subject || subject.length > 200 || /[\x00-\x1f\x7f]/.test(subject) ||
    !body || body.length > 10000 || body.includes('\0')) {
    throw new HttpError(400, 'Check the recipients, subject and email text.');
  }
  return { to, cc, subject, body, follow: input.follow === true };
}

function dateParts(time, timeZone) {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'
  });
  return Object.fromEntries(format.formatToParts(time).filter(part => part.type !== 'literal')
    .map(part => [part.type, Number(part.value)]));
}

function zonedTime(time, timeZone) {
  let guess = time;
  for (let attempt = 0; attempt < 3; attempt++) {
    const value = dateParts(guess, timeZone);
    const projected = Date.UTC(value.year, value.month - 1, value.day, value.hour, value.minute);
    if (projected === time) return guess;
    guess += time - projected;
  }
  return 0;
}

export function reminderRequest(prompt, timeZone = 'Europe/London', now = Date.now()) {
  const request = /^(?:please\s+)?remind me\b\s*(.*)$/i.exec(prompt);
  if (!request) return null;
  const text = request[1].trim().replace(/[.!?]+$/, '');
  const relative = /\bin\s+(\d{1,3})\s+(minute|hour|day)s?\b/i.exec(text);
  if (relative) {
    const due = now + Number(relative[1]) * { minute: 60000, hour: 3600000, day }[relative[2].toLowerCase()];
    return { title: text.replace(relative[0], '').replace(/^\s*to\s+/i, '').trim(), due: due > now && due - now <= 90 * day ? due : 0 };
  }
  const date = /\b(today|tonight|this evening|tomorrow(?: (?:morning|evening))?|(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i.exec(text);
  const clock = /\b(?:at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?|(\d{1,2})(?::(\d{2}))?\s*(am|pm))\b/i.exec(text);
  if (!date && !clock) return { title: '', due: 0 };
  let local;
  try { local = dateParts(now, timeZone); }
  catch { return { title: '', due: 0 }; }
  const word = (date?.[0] || '').toLowerCase();
  const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const today = Date.UTC(local.year, local.month - 1, local.day);
  const selectedDay = weekdays.indexOf(word.replace(/^next /, ''));
  const offset = selectedDay >= 0 ? (selectedDay - new Date(today).getUTCDay() + 7) % 7 || 7 : Number(word.startsWith('tomorrow'));
  const suffix = (clock?.[3] || clock?.[6] || '').toLowerCase();
  const hour = Number(clock ? clock[1] || clock[4] : /evening|tonight/.test(word) ? 19 : 9);
  const minute = Number(clock?.[2] || clock?.[5] || 0);
  if (minute > 59 || (suffix ? hour < 1 || hour > 12 : hour > 23)) return { title: '', due: 0 };
  const localHour = suffix ? hour % 12 + (suffix === 'pm' ? 12 : 0) : hour;
  const target = today + offset * day + localHour * 3600000 + minute * 60000;
  let due = zonedTime(target, timeZone);
  if (!date && due && due <= now) due = zonedTime(target + day, timeZone);
  const title = text.replace(clock?.[0] || '', '').replace(date?.[0] || '', '').replace(/^\s*to\s+/i, '').trim();
  return { title, due: due > now ? due : 0 };
}

export function dotActions(store, config, chat, { send = sendGmail, now = Date.now } = {}) {
  const { db } = store;
  const get = db.prepare('SELECT * FROM dot_actions WHERE id = ?');
  const insert = db.prepare('INSERT INTO dot_actions (id, thread, message, kind, status, payload, created, due) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');

  function draft(thread, message, input) {
    if (!validEmail(input.from)) return false;
    const fields = mailFields(input);
    insert.run(randomUUID(), thread, message, 'email', 'pending', store.seal({
      ...fields, from: input.from.toLowerCase(), threadId: input.threadId || '', messageId: input.messageId || ''
    }), now(), null);
    store.set('action.thread.' + thread, 'yes');
    return true;
  }

  function schedule(thread, message, { title, due }) {
    const id = randomUUID();
    insert.run(id, thread, message, 'reminder', 'scheduled', store.seal({ title }), now(), due);
    return id;
  }

  function watch(thread, message, { query, price }) {
    if (db.prepare("SELECT count(*) AS n FROM dot_actions WHERE kind = 'public-watch' AND status = 'scheduled'").get().n >= 5) {
      throw new HttpError(409, 'You have five active web watches. Cancel one in chat to add another.');
    }
    const time = now();
    insert.run(randomUUID(), thread, message, 'public-watch', 'scheduled', store.seal({
      title: query, query, price, until: time + 7 * day
    }), time, time);
  }

  function view(row) {
    const item = store.open(row.payload);
    if (row.kind === 'email') return {
      id: row.id, kind: row.kind, status: row.status, revision: row.revision, ...item, canSend: gmailCanSend(store)
    };
    return { id: row.id, kind: row.kind, status: row.status, revision: row.revision, due: row.due,
      title: item.title, ...(row.kind === 'public-watch' ? { until: item.until } : {}) };
  }

  function byMessage(thread) {
    const map = new Map();
    const rows = db.prepare(`SELECT * FROM dot_actions WHERE message IN (
      SELECT id FROM messages WHERE thread = ? ORDER BY created DESC, rowid DESC LIMIT 100
    ) ORDER BY created, rowid`).all(thread);
    for (const row of rows) {
      if (!map.has(row.message)) map.set(row.message, []);
      map.get(row.message).push(view(row));
    }
    return map;
  }

  function pending(thread) {
    return db.prepare("SELECT * FROM dot_actions WHERE thread = ? AND kind = 'email' AND status = 'pending' ORDER BY created DESC LIMIT 2")
      .all(thread).map(row => ({ ...view(row), message: row.message }));
  }

  function linkDraft(id, thread, message) {
    db.prepare("UPDATE dot_actions SET message = ? WHERE id = ? AND thread = ? AND kind = 'email' AND status = 'pending'")
      .run(message, id, thread);
  }

  function list() {
    return db.prepare(`SELECT * FROM dot_actions WHERE kind IN ('reminder', 'reply-watch', 'public-watch')
      AND status IN ('scheduled', 'done') ORDER BY due DESC LIMIT 40`).all().map(row => {
      const item = store.open(row.payload);
      return { id: row.id, thread: row.thread, created: row.due, status: row.status, kind: row.kind, title: item.title };
    });
  }

  async function action({ id, revision, action: command, draft: edits }) {
    const row = idPattern.test(id || '') && get.get(id);
    if (!row) throw new HttpError(404, 'This chat action is unavailable.');
    if (row.kind === 'email' && command === 'send' && row.status === 'sent') return view(row);
    if (row.revision !== revision) throw new HttpError(409, 'This action changed. Review the latest version in chat.');
    if (command === 'cancel' && ['pending', 'scheduled'].includes(row.status)) {
      db.prepare("UPDATE dot_actions SET status = 'cancelled', revision = revision + 1 WHERE id = ?").run(id);
      return view(get.get(id));
    }
    if (row.kind !== 'email' || row.status !== 'pending') throw new HttpError(409, 'This action is already being handled or has ended.');
    const payload = store.open(row.payload);
    if (command === 'edit') {
      const fields = mailFields(edits || {});
      if (fields.subject !== payload.subject) {
        payload.threadId = '';
        payload.messageId = '';
      }
      db.prepare('UPDATE dot_actions SET payload = ?, revision = revision + 1 WHERE id = ?')
        .run(store.seal({ ...payload, ...fields }), id);
      return view(get.get(id));
    }
    if (command !== 'send') throw new HttpError(400, 'Choose a chat action.');
    db.prepare("UPDATE dot_actions SET status = 'sending' WHERE id = ?").run(id);
    try {
      const result = await send(store, config, payload, id);
      store.transaction(() => {
        db.prepare("UPDATE dot_actions SET status = 'sent', payload = ?, revision = revision + 1 WHERE id = ?")
          .run(store.seal({ ...payload, sentURL: 'https://mail.google.com/mail/u/0/#sent/' + encodeURIComponent(result.id) }), id);
        if (payload.follow && result.threadId) {
          insert.run(randomUUID(), row.thread, row.message, 'reply-watch', 'scheduled', store.seal({
            title: 'Watch for a Gmail reply', subject: payload.subject, gmailThread: result.threadId,
            mailbox: hash(payload.from), sentAt: now()
          }), now(), now() + 7 * day);
        }
      });
    } catch (error) {
      db.prepare('UPDATE dot_actions SET status = ? WHERE id = ?').run(error instanceof HttpError ? 'pending' : 'uncertain', id);
      if (error instanceof HttpError) throw error;
      throw new HttpError(502, 'Gmail did not confirm the result. Check Sent mail before trying again.');
    }
    return view(get.get(id));
  }

  function tick() {
    const time = now();
    store.transaction(() => {
      const due = db.prepare("SELECT * FROM dot_actions WHERE status = 'scheduled' AND kind <> 'public-watch' AND due <= ? ORDER BY due LIMIT 30").all(time);
      for (const row of due) {
        const item = store.open(row.payload);
        if (row.kind === 'reminder') chat.post({ id: 'reminder:' + row.id, kind: 'reminder',
          body: item.title, created: time, thread: row.thread });
        db.prepare('UPDATE dot_actions SET status = ? WHERE id = ?').run(row.kind === 'reminder' ? 'done' : 'expired', row.id);
      }
    });
  }

  let checking = false;
  async function checkWatch(research) {
    if (checking) return;
    const time = now();
    const row = db.prepare(`SELECT * FROM dot_actions WHERE kind = 'public-watch' AND status = 'scheduled'
      AND due <= ? ORDER BY due LIMIT 1`).get(time);
    if (!row) return;
    const item = store.open(row.payload);
    if (item.until <= time) {
      db.prepare("UPDATE dot_actions SET status = 'expired' WHERE id = ?").run(row.id);
      return;
    }
    checking = true;
    db.prepare('UPDATE dot_actions SET due = ? WHERE id = ?').run(time + day / 2, row.id);
    try {
      const outcome = await research(item);
      if (outcome?.matched && outcome.text && outcome.sources.length) {
        store.transaction(() => {
          const updated = db.prepare("UPDATE dot_actions SET status = 'done', due = ? WHERE id = ? AND status = 'scheduled'")
            .run(now(), row.id);
          if (updated.changes) chat.post({ id: 'offer:' + row.id, kind: 'savings', thread: row.thread,
            body: outcome.text, sources: outcome.sources, created: now() });
        });
      }
    } finally {
      checking = false;
    }
  }

  function watchedReply(mailbox, message, time) {
    if (!message.threadId || !message.receivedAt || message.sent) return false;
    const rows = db.prepare("SELECT * FROM dot_actions WHERE kind = 'reply-watch' AND status = 'scheduled' AND due > ?").all(time);
    let handled = false;
    for (const row of rows) {
      const item = store.open(row.payload);
      if (item.mailbox !== mailbox || item.gmailThread !== message.threadId || message.receivedAt < item.sentAt) continue;
      chat.post({ id: 'reply:' + row.id, kind: 'reply-watch', body: 'A reply arrived about “' + item.subject + '”.',
        thread: row.thread, created: time, sources: [{ title: 'Read the reply in Gmail', url: message.url }] });
      store.set('action.thread.' + row.thread, 'yes');
      db.prepare("UPDATE dot_actions SET status = 'done' WHERE id = ?").run(row.id);
      handled = true;
    }
    return handled;
  }

  function recover() {
    db.exec("UPDATE dot_actions SET status = 'uncertain' WHERE status = 'sending'");
  }

  return { draft, schedule, watch, byMessage, pending, linkDraft, list, action, tick, checkWatch, watchedReply, recover };
}
