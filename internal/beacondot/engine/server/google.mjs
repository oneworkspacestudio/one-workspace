import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from './http-error.mjs';

const googleToken = 'https://oauth2.googleapis.com/token';
const gmailMessages = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
const gmailProfile = 'https://gmail.googleapis.com/gmail/v1/users/me/profile';
const gmailSendScope = 'https://www.googleapis.com/auth/gmail.send';
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const gmailID = /^[a-z0-9_-]{1,128}$/i;
const messageID = /^<[^<>\s\x00-\x1f\x7f]+@[^<>\s\x00-\x1f\x7f]+>$/;
export const apps = {
  gmail: { name: 'Gmail', scope: 'https://www.googleapis.com/auth/gmail.readonly' },
  drive: { name: 'Google Drive', scope: 'https://www.googleapis.com/auth/drive.readonly' },
  calendar: { name: 'Google Calendar', scope: 'https://www.googleapis.com/auth/calendar.events.readonly' }
};

function post(url, params) {
  return fetch(url, { method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(15000) });
}

async function grant(params, config) {
  const response = await post(googleToken, {
    ...params, client_id: config.googleClientId, client_secret: config.googleClientSecret
  });
  if (!response.ok) throw new Error('Google authorization expired or was declined. Reconnect the app.');
  return response.json();
}

export function authorize(store, app, session, config) {
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  store.db.prepare('DELETE FROM oauth WHERE expires < ?').run(Date.now());
  store.db.prepare('INSERT INTO oauth VALUES (?, ?, ?, ?, ?)').run(state, app, session, verifier, Date.now() + 600000);
  const query = new URLSearchParams({
    client_id: config.googleClientId, redirect_uri: config.googleRedirect, response_type: 'code',
    scope: app === 'gmail-send' ? apps.gmail.scope + ' ' + gmailSendScope : apps[app].scope,
    access_type: 'offline', prompt: 'consent', state,
    code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url')
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + query;
}

export async function oauthCallback(store, query, session, config) {
  const row = store.db.prepare('DELETE FROM oauth WHERE state = ? AND session = ? RETURNING *')
    .get(query.get('state') || '', session);
  if (!row || row.expires < Date.now() || !query.get('code')) throw new Error('Google connection was cancelled or expired.');
  const token = await grant({
    grant_type: 'authorization_code', code: query.get('code'),
    code_verifier: row.verifier, redirect_uri: config.googleRedirect
  }, config);
  const upgrading = row.app === 'gmail-send';
  const app = upgrading ? 'gmail' : row.app;
  const scopes = String(token.scope).split(' ');
  if (!scopes.includes(apps[app].scope) || !token.refresh_token || (upgrading && !scopes.includes(gmailSendScope))) {
    throw new Error(upgrading ? 'Google did not grant Gmail sending access.' : 'Google did not grant offline read access.');
  }
  if (upgrading) {
    const previous = store.token('gmail');
    const before = await gmailIdentity(store, config);
    if (!token.access_token || await profileEmail(token.access_token) !== before ||
      previous?.refresh_token !== store.token('gmail')?.refresh_token) {
      throw new Error('Choose the same Gmail account that’s already connected.');
    }
  }
  store.saveToken(app, token);
  return upgrading ? 'Gmail sending' : apps[app].name;
}

export async function disconnect(store, app) {
  store.db.prepare('DELETE FROM connectors WHERE app = ?').run(app);
  store.db.prepare('DELETE FROM oauth WHERE app = ?').run(app);
  if (app === 'gmail') store.db.prepare("DELETE FROM oauth WHERE app = 'gmail-send'").run();
}

async function google(url, token, params) {
  const endpoint = new URL(url);
  if (params) endpoint.search = new URLSearchParams(params).toString();
  const result = await fetch(endpoint, {
    headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(20000)
  });
  if (!result.ok) throw new Error('Google returned ' + result.status + '. Check the app connection and enabled APIs.');
  return result;
}

function gmailText(part) {
  if (part?.mimeType === 'text/plain' && part.body?.data) {
    return Buffer.from(part.body.data, 'base64url').toString('utf8').slice(0, 2500);
  }
  for (const child of part?.parts ?? []) {
    const text = gmailText(child);
    if (text) return text;
  }
  return '';
}

function emailAddress(value = '') {
  const candidate = (/<([^<>]+)>\s*$/.exec(value)?.[1] || value).trim();
  return validEmail(candidate) ? candidate : '';
}

export function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && !/[^\x21-\x7e]/.test(value) && emailPattern.test(value);
}

async function gmailMessage(token, item) {
  const msg = await (await google(gmailMessages + '/' + encodeURIComponent(item.id), token, { format: 'full' })).json();
  const headers = Object.fromEntries((msg.payload?.headers ?? []).map(header => [header.name.toLowerCase(), header.value]));
  const sender = emailAddress(headers.from);
  const recipient = emailAddress(headers['reply-to']) || sender;
  const canReply = recipient && !/(?:^|[._-])(?:no[._-]?reply|do[._-]?not[._-]?reply)@/i.test(recipient) &&
    (!headers['auto-submitted'] || headers['auto-submitted'].toLowerCase() === 'no') && !headers['list-id'] &&
    !msg.labelIds?.includes('SENT');
  return {
    id: item.id, title: (headers.subject || 'Untitled email').slice(0, 200),
    url: 'https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(msg.id),
    threadId: gmailID.test(msg.threadId || '') ? msg.threadId : '',
    reply: canReply && gmailID.test(msg.threadId || '') && messageID.test(headers['message-id'] || '') ?
      { to: recipient, threadId: msg.threadId, messageId: headers['message-id'], subject: headers.subject || 'Untitled email' } : null,
    receivedAt: Number(msg.internalDate) || 0,
    sent: Boolean(msg.labelIds?.includes('SENT')),
    content: [headers.from?.slice(0, 300), headers.date?.slice(0, 80), gmailText(msg.payload) || msg.snippet]
      .filter(Boolean).join('\n').slice(0, 3000)
  };
}

async function gmailSearch(token, query) {
  const direct = /^id:([a-z0-9_-]{1,128})$/i.exec(query);
  if (direct) {
    const item = await gmailMessage(token, { id: direct[1] });
    return [{ ...item, email: await profileEmail(token) }];
  }
  const list = await (await google(gmailMessages, token, { q: query || 'newer_than:7d', maxResults: '5' })).json();
  if (!list.messages?.length) return [];
  const [email, results] = await Promise.all([profileEmail(token), Promise.all(list.messages.map(item => gmailMessage(token, item)))]);
  return results.map(item => ({ ...item, email }));
}

async function snippet(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  try {
    while (text.length < 2500) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      text += decoder.decode(value, { stream: true });
    }
    return text.slice(0, 2500);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function driveSearch(token, query) {
  const base = 'https://www.googleapis.com/drive/v3/files';
  const escaped = query.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
  const list = await (await google(base, token, {
    q: escaped ? "trashed = false and (fullText contains '" + escaped + "' or name contains '" + escaped + "')" : 'trashed = false',
    orderBy: 'modifiedTime desc', pageSize: '5', fields: 'files(id,name,mimeType,webViewLink,description,modifiedTime)'
  })).json();
  return Promise.all((list.files ?? []).map(async file => {
    const url = base + '/' + encodeURIComponent(file.id);
    let content = file.description ?? '';
    if (file.mimeType === 'application/vnd.google-apps.document') {
      content = await snippet(await google(url + '/export', token, { mimeType: 'text/plain' })).catch(() => content);
    } else if (file.mimeType?.startsWith('text/')) {
      content = await snippet(await google(url, token, { alt: 'media' })).catch(() => content);
    }
    return {
      title: file.name.slice(0, 200), url: file.webViewLink || 'https://drive.google.com/open?id=' + encodeURIComponent(file.id),
      content: file.modifiedTime + '\n' + content
    };
  }));
}

async function calendarSearch(token, query) {
  const start = new Date();
  const end = new Date(start.getTime() + 14 * 86400000);
  const response = await google('https://www.googleapis.com/calendar/v3/calendars/primary/events', token, {
    timeMin: start.toISOString(), timeMax: end.toISOString(), singleEvents: 'true',
    orderBy: 'startTime', maxResults: '10', ...(query ? { q: query } : {})
  });
  const list = await response.json();
  return (list.items ?? []).map(event => ({
    title: (event.summary || 'Untitled event').slice(0, 200), url: event.htmlLink || 'https://calendar.google.com/',
    content: [event.start?.dateTime || event.start?.date, event.end?.dateTime || event.end?.date,
      event.location, event.description].filter(Boolean).join('\n').slice(0, 1800)
  }));
}

async function accessToken(store, app, config) {
  const token = store.token(app);
  if (!token?.refresh_token) throw new Error('Connect ' + apps[app].name + ' before using it in chat.');
  const refreshed = await grant({ grant_type: 'refresh_token', refresh_token: token.refresh_token }, config);
  return refreshed.access_token;
}

async function profileEmail(token) {
  const profile = await (await google(gmailProfile, token)).json();
  if (!validEmail(profile.emailAddress)) throw new Error('Gmail did not return the mailbox identity.');
  return profile.emailAddress.toLowerCase();
}

export async function gmailIdentity(store, config) {
  return profileEmail(await accessToken(store, 'gmail', config));
}

export function gmailCanSend(store) {
  return String(store.token('gmail')?.scope || '').split(' ').includes(gmailSendScope);
}

export function gmailPayload(draft, id) {
  const encodedSubject = [];
  const letters = [...draft.subject];
  for (let offset = 0; offset < letters.length; offset += 9) {
    encodedSubject.push('=?UTF-8?B?' + Buffer.from(letters.slice(offset, offset + 9).join('')).toString('base64') + '?=');
  }
  const headers = ['From: ' + draft.from, 'To: ' + draft.to.join(',\r\n ')];
  if (draft.cc.length) headers.push('Cc: ' + draft.cc.join(',\r\n '));
  headers.push('Subject: ' + encodedSubject.join('\r\n '), 'Message-ID: <' + id + '@beacon.invalid>',
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64');
  const reply = messageID.test(draft.messageId || '') && gmailID.test(draft.threadId || '');
  if (reply) headers.push('In-Reply-To: ' + draft.messageId, 'References: ' + draft.messageId);
  const body = Buffer.from(draft.body.replace(/\r?\n/g, '\r\n')).toString('base64').match(/.{1,76}/g).join('\r\n');
  return { raw: Buffer.from(headers.join('\r\n') + '\r\n\r\n' + body + '\r\n').toString('base64url'),
    ...(reply ? { threadId: draft.threadId } : {}) };
}

export async function sendGmail(store, config, draft, id) {
  if (!gmailCanSend(store)) throw new HttpError(409, 'Enable sending for your connected Gmail account first.');
  let token;
  try {
    const saved = store.token('gmail').refresh_token;
    token = await accessToken(store, 'gmail', config);
    if (await profileEmail(token) !== draft.from || saved !== store.token('gmail')?.refresh_token) {
      throw new HttpError(409, 'Reconnect the Gmail account shown in this draft to send it.');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(409, 'Gmail access expired. Reconnect Gmail and try again.');
  }
  const response = await fetch(gmailMessages + '/send', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(gmailPayload(draft, id))
  });
  if (response.status >= 400 && response.status < 500 && response.status !== 408) {
    await response.body?.cancel().catch(() => {});
    throw new HttpError(409, 'Gmail declined this send. Check the connection and recipients.');
  }
  if (!response.ok) throw new Error('Gmail did not confirm the send.');
  const message = await response.json();
  if (!gmailID.test(message.id || '') || !gmailID.test(message.threadId || '')) throw new Error('Missing Gmail receipt.');
  return message;
}

export async function readApp(store, app, query, config) {
  const readers = { gmail: gmailSearch, drive: driveSearch, calendar: calendarSearch };
  return readers[app](await accessToken(store, app, config), query || '');
}

export async function scanGmail(store, config, wasReviewed, hash) {
  const token = await accessToken(store, 'gmail', config);
  const email = await profileEmail(token);
  const mailbox = hash(email);
  const pending = [];
  let pageToken;
  for (let page = 0; page < 3 && pending.length < 6; page++) {
    const list = await (await google(gmailMessages, token, {
      q: 'in:inbox newer_than:3d -category:promotions -category:social -category:forums',
      maxResults: '50', ...(pageToken ? { pageToken } : {})
    })).json();
    pending.push(...(list.messages || []).filter(item => !wasReviewed(mailbox, item.id)));
    pageToken = list.nextPageToken;
    if (!pageToken) break;
  }
  return { mailbox, email, more: pending.length > 6,
    messages: await Promise.all(pending.slice(0, 6).map(item => gmailMessage(token, item))) };
}
