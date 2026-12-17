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
