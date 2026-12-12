import { createHash, randomBytes } from 'node:crypto';

const googleToken = 'https://oauth2.googleapis.com/token';
const gmailMessages = 'https://gmail.googleapis.com/gmail/v1/users/me/messages';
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
    scope: apps[app].scope, access_type: 'offline', prompt: 'consent', state,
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
  if (!String(token.scope).split(' ').includes(apps[row.app].scope) || !token.refresh_token) {
    throw new Error('Google did not grant offline read access.');
  }
  store.saveToken(row.app, token);
  return apps[row.app].name;
}

export async function disconnect(store, app) {
  store.db.prepare('DELETE FROM connectors WHERE app = ?').run(app);
  store.db.prepare('DELETE FROM oauth WHERE app = ?').run(app);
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

async function gmailMessage(token, item) {
  const msg = await (await google(gmailMessages + '/' + encodeURIComponent(item.id), token, { format: 'full' })).json();
  const headers = Object.fromEntries((msg.payload?.headers ?? []).map(header => [header.name.toLowerCase(), header.value]));
  return {
    id: item.id, title: (headers.subject || 'Untitled email').slice(0, 200),
    url: 'https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(msg.id),
    content: [headers.from?.slice(0, 300), headers.date?.slice(0, 80), gmailText(msg.payload) || msg.snippet]
      .filter(Boolean).join('\n').slice(0, 3000)
  };
}

async function gmailSearch(token, query) {
  const list = await (await google(gmailMessages, token, { q: query || 'newer_than:7d', maxResults: '5' })).json();
  return Promise.all((list.messages ?? []).map(item => gmailMessage(token, item)));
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

export async function readApp(store, app, query, config) {
  const readers = { gmail: gmailSearch, drive: driveSearch, calendar: calendarSearch };
  return readers[app](await accessToken(store, app, config), query || '');
}

export async function scanGmail(store, config, wasReviewed, hash) {
  const token = await accessToken(store, 'gmail', config);
  const profile = await (await google('https://gmail.googleapis.com/gmail/v1/users/me/profile', token)).json();
  if (!profile.emailAddress) throw new Error('Gmail did not return the mailbox identity.');
  const mailbox = hash(profile.emailAddress.toLowerCase());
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
  return { mailbox, messages: await Promise.all(pending.slice(0, 6).map(item => gmailMessage(token, item))) };
}
