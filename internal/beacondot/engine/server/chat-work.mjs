import { randomUUID } from 'node:crypto';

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
