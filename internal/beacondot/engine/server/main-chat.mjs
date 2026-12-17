import { validEmail } from './google.mjs';

export const mainThread = '82e916de-368d-4ceb-8e77-74611107a810';

export function mainChat(store) {
  const db = store.db;

  function ensure() {
    db.prepare('INSERT OR IGNORE INTO threads VALUES (?, ?, ?)').run(mainThread, 'Beacon chat', 0);
  }

  function post({ id, kind, body, created, suggestion = null, sources = [], thread = mainThread }) {
    const inserted = db.prepare('INSERT OR IGNORE INTO messages VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, thread, 'assistant', body, created, 'done', JSON.stringify(sources));
    if (!inserted.changes) return;
    db.prepare('INSERT INTO chat_updates VALUES (?, ?, ?)').run(id, kind, suggestion);
    db.prepare('UPDATE threads SET updated = max(updated, ?) WHERE id = ?').run(created, thread);
    if (suggestion) store.set('main.chatHasGmailData', 'yes');
  }

  function suggestion(item) {
    post({
      id: 'gmail:' + item.id + ':suggestion', kind: 'suggestion', suggestion: item.id,
      body: item.subject + '\n\n' + item.summary + '\n\n' + item.next_step,
      created: item.created, sources: [{ title: 'Open in Gmail', url: item.url }]
    });
  }

  function prepared(item, output, created, related = []) {
    post({
      id: 'gmail:' + item.id + ':prepared', kind: item.kind === 'reply' ? 'draft' : item.kind,
      suggestion: item.id, body: output, created,
      sources: [{ title: 'Open in Gmail', url: item.url }, ...related.filter(source => source.url !== item.url)]
    });
  }

  function dismiss(id) {
    const rows = db.prepare('SELECT message FROM chat_updates WHERE suggestion = ?').all(id);
    db.prepare('DELETE FROM chat_updates WHERE suggestion = ?').run(id);
    const drop = db.prepare('DELETE FROM messages WHERE id = ?');
    for (const row of rows) drop.run(row.message);
  }

  function hasGmailData(thread) {
    return thread === mainThread && store.setting('main.chatHasGmailData') === 'yes';
  }

  function lastUpdate() {
    return db.prepare(`SELECT max(messages.created) AS latest
      FROM messages JOIN chat_updates ON chat_updates.message = messages.id WHERE thread = ?`).get(mainThread).latest || 0;
  }

  return { ensure, post, suggestion, prepared, dismiss, hasGmailData, lastUpdate };
}

const confirmation = /^(?:(?:yes|okay|ok|great),?\s+)?(?:send it|send the (?:email|reply|draft)|go ahead and send(?: it)?|send)[.! ]*$/i;
const command = /^(?:please\s+|(?:can|could|would) you\s+)?/i;
const mailVerb = /^(?:draft|prepare|write|send|email|reply|chase|follow[ -]up)\b/i;
const addressMention = /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const privateLookup = /\b(?:gmail|inbox|my email|my emails|my drive|google drive|my calendar|google calendar|email thread|reply from)\b/i;
const spendingReview = /\b(?:save (?:me )?money\b(?!\s+on\b)|my subscriptions|duplicate charges|subscription charges|review (?:my )?(?:bills|spending))\b/i;

export function chatIntent(prompt) {
  const request = prompt.replace(command, '').trim();
  const link = /https:\/\/mail\.google\.com\/mail\/(?:u\/\d+\/)?#(?:all|inbox|sent)\/([a-z0-9_-]{1,128})/i.exec(request);
  const next = request.replace(/https:\/\/\S+/g, ' ');
  const [to, cc] = next.split(/\bcc\s*:?\s*/i, 2).map(part => (part.match(addressMention) || [])
    .map(value => value.replace(/[.,]$/, '')).filter(validEmail));
  const wantsEmail = mailVerb.test(request) && !/^(?:send|email) me\b/i.test(request) &&
    (/\b(?:email|reply|draft|chase|follow[ -]up)\b/i.test(request) || Boolean(to?.length || link) || /^email\b/i.test(request));
  const wantsEdit = /^(?:edit\b|change\b|remove\b|take\b|replace\b|send it (?:but|without)\b)/i.test(request);
  const wantsSavings = spendingReview.test(request);
  const apps = new Set();
  if (link || wantsSavings || wantsEmail && !to?.length || /\b(?:gmail|inbox|my emails?|email thread|reply from)\b/i.test(request)) apps.add('gmail');
  if (/\b(?:my drive|google drive|(?:find|gather|get|look for|check)\b.{0,45}\b(?:the |my )?(?:documents|paperwork|certificate))\b/i.test(request)) apps.add('drive');
  if (/\b(?:my calendar|google calendar|my (?:appointment|events))\b/i.test(request)) apps.add('calendar');
  const terms = request.replace(/https?:\/\/\S+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, ' ')
    .replace(/\b(?:in|my|the|a|for|about|to|from|it|can|you|please|find|get|look|look up|search|reply|send|write|draft|prepare|email|emails|gmail|google|drive|calendar|inbox|and|out|check|on|of|me|what|when|is|there|did|arrived|any|news|follow|up|chase)\b/gi, ' ')
    .match(/[\p{L}\p{N}'-]{2,}/gu)?.slice(0, 6) || [];
  return { wantsEmail, wantsEdit, confirm: confirmation.test(request), privateLookup: privateLookup.test(request) || Boolean(link),
    apps: [...apps], to: to || [], cc: cc || [], gmailQuery: link ? 'id:' + link[1] :
      wantsSavings ? 'newer_than:90d {subscription renewal "price change" "payment receipt" "billed you"} -category:promotions' :
        terms.map(word => '"' + word + '"').join(' '),
    driveQuery: terms.slice(0, 2).join(' '), calendarQuery: terms.join(' ') };
}
