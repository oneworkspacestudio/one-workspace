import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { workspaceBridge, sharedModels } from './workspace-bridge.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { workspace, secret } from './store.mjs';
import { authorize, oauthCallback, disconnect } from './google.mjs';
import { createDot, uuidPattern } from './dot.mjs';
import { accounts } from './accounts.mjs';
import { HttpError } from './http-error.mjs';
import { browserPool } from './browser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const webRoot = resolve(process.env.BEACON_WEB || join(root, 'web'));
const version = '1.7.0';
const managedOrigin = process.env.BEACON_WORKSPACE_ORIGIN || '';
const managedMode = Boolean(managedOrigin);
const mockMode = !managedMode && process.argv.includes('--mock');
const data = mockMode
  ? resolve(process.env.BEACON_MOCK_DATA || join(process.env.LOCALAPPDATA || homedir(), 'BeaconDot'), 'mock')
  : resolve(process.env.BEACON_DATA || join(root, '.runtime', 'data'));
if (mockMode && data === resolve(process.env.BEACON_DATA || join(root, '.runtime', 'data'))) {
  throw new Error('Mock mode needs a separate data directory.');
}
const settingsPath = join(data, 'config.json');
const settings = existsSync(settingsPath) ? JSON.parse(readFileSync(settingsPath, 'utf8')) : {};
const port = Number(process.env.BEACON_PORT || settings.port || (mockMode ? 4188 : 4178));
const publicOrigin = new URL(managedOrigin || settings.publicOrigin || 'https://dot.m8e.co.uk').origin;
const localOrigin = 'http://127.0.0.1:' + port;
const config = {
  mock: mockMode, localOrigin,
  model: settings.model || 'qwen3.5:9b',
  ollama: process.env.BEACON_OLLAMA || settings.ollama || 'http://127.0.0.1:11434',
  googleClientId: !mockMode && (settings.googleClientId || process.env.GOOGLE_CLIENT_ID),
  googleClientSecret: !mockMode && (settings.googleClientSecret || process.env.GOOGLE_CLIENT_SECRET),
  googleRedirect: settings.googleRedirect || (managedOrigin || publicOrigin) + '/api/google/callback',
  browserReady: !mockMode && !managedMode && process.platform === 'win32' && existsSync(join(root, '.runtime', 'server-browser', '.ready'))
};
const googleReady = Boolean(config.googleClientId && config.googleClientSecret);
const ownerStore = workspace(data);
const bridge = managedMode ? workspaceBridge(ownerStore, process.env.BEACON_WORKSPACE_BRIDGE) : null;
const registry = bridge ? null : accounts(ownerStore, secret(data, 'workspace-key.txt', 24));
if (bridge) config.sharedModels = sharedModels(ownerStore);
const browsers = browserPool(config.browserReady);
const dots = new Map();
const cookieAge = 30 * 86400;
const localCookie = mockMode ? 'beacon-mock' : 'beacon-local';
const attempts = new Map();
const assetTypes = { '/': 'text/html; charset=utf-8', '/app.css': 'text/css; charset=utf-8',
  '/app.js': 'application/javascript; charset=utf-8', '/message-markdown.mjs': 'application/javascript; charset=utf-8',
  '/browser-panel.mjs': 'application/javascript; charset=utf-8',
  '/markdown-it-15.0.3.mjs': 'application/javascript; charset=utf-8', '/beacon.webp': 'image/webp' };

function getDot(id) {
  if (!dots.has(id)) {
    const store = bridge ? workspace(join(data, 'accounts', id)) :
      id === 'owner' ? ownerStore : workspace(join(data, 'members', id));
    const dot = createDot(store, config, (job, url, run) => browsers.research(id, job, url, run));
    dot.recover();
    dots.set(id, dot);
  }
  return dots.get(id);
}

function pump(method) {
  let busy = false;
  return async () => {
    if (busy) return;
    busy = true;
    try {
      const ids = bridge ? bridge.ids() : ['owner', ...registry.list().filter(member => member.enabled).map(member => member.id)];
      for (const id of ids) {
        if (!bridge && id !== 'owner' && !ownerStore.db.prepare('SELECT 1 FROM members WHERE id = ? AND enabled = 1').get(id)) continue;
        await getDot(id)[method]();
      }
    } catch (error) {
      console.error(error.name, error.code || 'background service error');
    } finally {
      busy = false;
    }
  };
}

function common(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function body(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'JSON expected.');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 30000) throw new HttpError(413, 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  throw new HttpError(400, 'Invalid JSON.');
}

function cookie(secure, value, age) {
  const name = secure ? '__Host-beacon' : localCookie;
  return name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + (secure ? '; Secure' : '');
}

function session(req, secure) {
  const name = secure ? '__Host-beacon' : localCookie;
  const match = String(req.headers.cookie || '').split(';').map(x => x.trim())
    .find(x => x.startsWith(name + '='));
  return registry.session(match?.slice(name.length + 1) || '');
}

async function login(req, res, secure, input, join) {
  const ip = String(secure ? req.headers['cf-connecting-ip'] || 'public' : 'local');
  const now = Date.now();
  const recent = (attempts.get(ip) ?? []).filter(time => now - time < 600000);
  if (recent.length >= 8) throw new HttpError(429, 'Try again in ten minutes.');
  if (attempts.size > 1000) {
    for (const [address, times] of attempts) if (now - times.at(-1) >= 600000) attempts.delete(address);
  }
  if (attempts.size >= 5000 && !attempts.has(ip)) throw new HttpError(429, 'Try again shortly.');
  attempts.set(ip, [...recent, now]);
  const identity = await (join ? registry.join(input) : registry.authenticate(input));
  getDot(identity.id);
  const old = session(req, secure);
  const token = registry.start(identity, cookieAge, old);
  if (old) void browsers.close(old.id, old.session);
  attempts.delete(ip);
  res.setHeader('Set-Cookie', cookie(secure, token, cookieAge));
  send(res, 200, { ok: true });
}

async function route(req, res) {
  common(res);
  const secure = !mockMode && req.headers.host === new URL(publicOrigin).host;
  const origin = secure ? publicOrigin : localOrigin;
  if (!secure && req.headers.host !== new URL(localOrigin).host) throw new HttpError(421, 'Unknown workspace host.');
  const url = new URL(req.url, origin);
  if (url.origin !== origin) throw new HttpError(400, 'Invalid workspace URL.');
  const path = url.pathname;
  const managedUser = bridge && bridge.identity(req);
  if (req.method === 'GET' && Object.hasOwn(assetTypes, path)) {
    const file = join(webRoot, path === '/' ? 'index.html' : path.slice(1));
    if (!existsSync(file)) throw new HttpError(404, 'File unavailable.');
    if (path !== '/') res.setHeader('Cache-Control', 'public, max-age=300');
    res.writeHead(200, { 'Content-Type': assetTypes[path] });
    const asset = readFileSync(file);
    return res.end(bridge && path === '/' ? asset.toString('utf8').replace('<html lang=', '<html data-managed="true" lang=') : asset);
  }
  if (req.method === 'GET' && path === '/healthz') return send(res, 200, { ok: true, version, ...(mockMode ? { mode: 'mock' } : {}) });
  if (req.method === 'POST' && req.headers.origin !== origin) throw new HttpError(403, 'Workspace origin required.');
  if (!bridge && req.method === 'POST' && (path === '/api/login' || path === '/api/join')) {
    return login(req, res, secure, await body(req), path === '/api/join');
  }
  const user = managedUser || session(req, secure);
  if (!user) throw new HttpError(401, 'Unlock your workspace.');
  const { store, db, state: dotState, tasks, setModel, enqueue, manualHandoff, inbox, work, mock, actions } = getDot(user.id);
  const state = () => ({ ...dotState(), managed: managedMode, account: { id: user.id, username: user.username, owner: user.owner } });
  if (req.method === 'GET' && path === '/api/state') return send(res, 200, state());
  if (req.method === 'GET' && path === '/api/tasks') return send(res, 200, tasks());
  if (bridge && path === '/api/admin/providers') {
    if (!user.owner) throw new HttpError(403, 'Only the Workspace owner can manage provider keys.');
    if (req.method === 'GET') return send(res, 200, config.sharedModels.view());
    if (req.method === 'POST') return send(res, 200, config.sharedModels.update(await body(req)));
  }
  if (mock && path === '/api/mock') {
    if (req.method === 'POST') {
      const input = await body(req);
      if (input.scenario) mock.advance(input.scenario);
      inbox.queueScan();
    } else if (req.method !== 'GET') throw new HttpError(405, 'Choose a mock service action.');
    return send(res, 200, mock.panel());
  }
  const mockSource = mock && /^\/mock\/source\/([a-z-]+)$/.exec(path);
  if (mockSource && req.method === 'GET') {
    const value = mock.source(mockSource[1]);
    if (!value) throw new HttpError(404, 'This mock source is unavailable.');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end(value.title + '\n\n' + value.content);
  }
  if (!bridge && path === '/api/members' && ['GET', 'POST'].includes(req.method)) {
    if (!user.owner) throw new HttpError(403, 'Workspace owner access required.');
    if (req.method === 'GET') return send(res, 200, { members: registry.list() });
    const input = await body(req);
    if (input.action === 'invite') return send(res, 201, registry.invite());
    if (input.action === 'access' && uuidPattern.test(input.id) && typeof input.enabled === 'boolean') {
      registry.change(input.id, input.enabled);
      if (!input.enabled) {
        dots.get(input.id)?.inbox.disconnected();
        await browsers.close(input.id);
      }
      return send(res, 200, { members: registry.list() });
    }
    throw new HttpError(400, 'Choose a member action.');
  }
  if (path === '/api/browser/request' && req.method === 'POST') {
    const input = await body(req);
    manualHandoff(input.thread, input.url);
    return send(res, 201, { ok: true });
  }
  if (!bridge && path === '/api/browser/frame' && req.method === 'GET') {
    const id = url.searchParams.get('id');
    if (!uuidPattern.test(id) || !db.prepare("SELECT 1 FROM browser_handoffs WHERE id = ? AND status = 'waiting'").get(id)) {
      throw new HttpError(404, 'This browser handoff is unavailable.');
    }
    const browser = await browsers.current(user.id, user.session, id);
    const frame = await browser.capture();
    const { site } = await browser.snapshot(false);
    if (session(req, secure)?.session !== user.session) throw new HttpError(401, 'Unlock your workspace.');
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': frame.length, 'X-Beacon-Browser-Site': site });
    return res.end(frame);
  }
  if (path === '/api/activity/preview' && req.method === 'GET') {
    const id = url.searchParams.get('id');
    const frame = uuidPattern.test(id) && work.preview(id);
    if (!frame) throw new HttpError(404, 'This activity preview is unavailable.');
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': frame.length, 'Cross-Origin-Resource-Policy': 'same-origin' });
    return res.end(frame);
  }
  if (!bridge && path === '/api/browser/handoff' && req.method === 'POST') {
    const input = await body(req);
    if (session(req, secure)?.session !== user.session) throw new HttpError(401, 'Unlock your workspace.');
    if (!uuidPattern.test(input.id)) throw new HttpError(404, 'This browser handoff is unavailable.');
    const request = db.prepare("SELECT * FROM browser_handoffs WHERE id = ? AND status = 'waiting'").get(input.id);
    if (!request) throw new HttpError(404, 'This browser handoff is unavailable.');
    if (mock) {
      const verified = 'verified.' + request.id;
      if (input.action === 'verify') {
        mock.write(verified, true);
      } else if (input.action === 'return') {
        if (!mock.read(verified, false)) throw new HttpError(409, 'Complete the simulated verification first.');
        enqueue({ id: randomUUID(), thread: request.thread, provider: 'ollama',
          prompt: 'I completed the mock verification and returned control.' },
        { id: request.id, snapshot: { site: 'virgin', verified: true } });
        mock.write('virgin.verified', true);
      } else if (input.action === 'cancel') {
        db.prepare("UPDATE browser_handoffs SET status = 'cancelled' WHERE id = ?").run(request.id);
      } else throw new HttpError(400, 'Choose a simulated handoff action.');
      return send(res, 200, { ok: true });
    }
    if (input.action === 'open') {
      const viewport = await browsers.open(user.id, user.session, request.id, request.url, input.compact === true);
      return send(res, 200, { ok: true, viewport });
    }
    if (input.action === 'pause') await browsers.close(user.id, user.session);
    else if (input.action === 'cancel') {
      db.prepare("UPDATE browser_handoffs SET status = 'cancelled' WHERE id = ?").run(request.id);
      await browsers.close(user.id, user.session);
    } else if (input.action === 'input' || input.action === 'return') {
      const browser = await browsers.current(user.id, user.session, request.id);
      if (input.action === 'input') await browser.input(input.event || {});
      else {
        const snapshot = await browser.snapshot(input.share === true);
        enqueue({ id: randomUUID(), thread: request.thread, provider: 'ollama',
          prompt: 'I returned control of the browser. Please continue with the task.' }, { id: request.id, snapshot });
        await browsers.close(user.id, user.session);
      }
    } else throw new HttpError(400, 'Choose a browser handoff action.');
    return send(res, 200, { ok: true });
  }
  if (req.method === 'POST' && path === '/api/models') {
    setModel(await body(req));
    return send(res, 200, state());
  }
  if (path === '/api/chat-update' && req.method === 'POST') {
    const { id, action } = await body(req);
    inbox.action(id, action);
    return send(res, 200, { ok: true });
  }
  if (path === '/api/actions' && req.method === 'POST') return send(res, 200, await actions.action(await body(req)));
  if (req.method === 'GET' && path === '/api/messages') {
    const thread = url.searchParams.get('thread');
    if (!uuidPattern.test(thread)) throw new HttpError(400, 'Invalid conversation.');
    const messages = db.prepare(`WITH recent AS (
        SELECT rowid AS position, * FROM messages WHERE thread = ? ORDER BY created DESC, rowid DESC LIMIT 100
      ) SELECT recent.*, chat_updates.kind AS update_kind, inbox_suggestions.kind AS task_kind,
        inbox_suggestions.id AS task_id, inbox_suggestions.status AS task_status, inbox_suggestions.error AS task_error,
        browser_handoffs.id AS handoff_id, browser_handoffs.url AS handoff_url,
        browser_handoffs.reason AS handoff_reason, browser_handoffs.status AS handoff_status
      FROM recent LEFT JOIN chat_updates ON chat_updates.message = recent.id
      LEFT JOIN inbox_suggestions ON chat_updates.suggestion = inbox_suggestions.id
      LEFT JOIN browser_handoffs ON recent.id = browser_handoffs.message
      ORDER BY recent.created, recent.position`).all(thread).map(row => ({ ...row, sources: JSON.parse(row.sources) }));
    const byMessage = new Map();
    for (const { message, ...entry } of work.list(thread)) {
      if (!byMessage.has(message)) byMessage.set(message, []);
      byMessage.get(message).push(entry);
    }
    const chatActions = actions.byMessage(thread);
    for (const message of messages) {
      if (byMessage.has(message.id)) message.work = byMessage.get(message.id);
      if (chatActions.has(message.id)) message.actions = chatActions.get(message.id);
      if (mock) {
        const choices = mock.read('choices.' + message.id, null);
        if (choices) message.mock_choices = choices;
      }
    }
    return send(res, 200, { messages, activity: inbox.view() });
  }
  if (path === '/api/message' && req.method === 'POST') {
    enqueue(await body(req));
    return send(res, 202, { ok: true });
  }
  if (path === '/api/preferences' && req.method === 'POST') {
    const { name, color, memory } = await body(req);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 32 ||
      (color !== undefined && !['iris', 'mint', 'rose'].includes(color)) ||
      (memory !== undefined && (typeof memory !== 'string' || memory.length > 2000))) {
      throw new HttpError(400, 'Check the name and memory fields.');
    }
    store.transaction(() => {
      store.set('name', name.trim());
      if (color !== undefined) store.set('color', color);
      if (memory !== undefined) store.set('memory', memory.trim());
    });
    return send(res, 200, state());
  }
  if (!bridge && path === '/api/logout' && req.method === 'POST') {
    registry.end(user);
    await browsers.close(user.id, user.session);
    res.setHeader('Set-Cookie', cookie(secure, '', 0));
    return send(res, 200, { ok: true });
  }
  if (path === '/api/google/callback' && req.method === 'GET' && googleReady) {
    try {
      const app = await oauthCallback(store, url.searchParams, user.session || user.id, config);
      if (app === 'Gmail') {
        inbox.connected();
      }
      res.writeHead(303, { Location: (bridge ? new URL(managedOrigin).pathname : '') + '/?connected=' + encodeURIComponent(app) +
        (app.startsWith('Gmail') ? '#chat' : '#apps') });
    } catch (error) {
      res.writeHead(303, { Location: (bridge ? new URL(managedOrigin).pathname : '') + '/?connection_error=' + encodeURIComponent(error.message) + '#apps' });
    }
    return res.end();
  }
  const appRoute = /^\/api\/apps\/(gmail|drive|calendar)\/(connect|disconnect|enable-sending)$/.exec(path);
  if (appRoute && req.method === 'POST') {
    const [, app, action] = appRoute;
    if (action === 'enable-sending' && (app !== 'gmail' || mock || !store.token('gmail'))) {
      throw new HttpError(409, 'Connect Gmail before enabling sending.');
    }
    if (mock) {
      if (action === 'connect' && !mock.connected(app)) {
        store.saveToken(app, mock.mockToken);
        if (app === 'gmail') inbox.connected();
      } else if (action === 'disconnect') {
        db.prepare('DELETE FROM connectors WHERE app = ?').run(app);
        if (app === 'gmail') inbox.disconnected();
      }
      return send(res, 200, state());
    }
    if (action === 'disconnect') {
      await disconnect(store, app);
      if (app === 'gmail') inbox.disconnected();
      return send(res, 200, state());
    }
    if (!googleReady) throw new HttpError(503, 'Google OAuth credentials are required.');
    if (origin !== new URL(config.googleRedirect).origin) throw new HttpError(400, 'Connect using ' + new URL(config.googleRedirect).origin + '.');
    return send(res, 200, { url: authorize(store, action === 'enable-sending' ? 'gmail-send' : app, user.session || user.id, config) });
  }
  throw new HttpError(404, 'This workspace route does not exist.');
}

if (bridge) {
  process.stdin.on('end', () => process.exit(0));
  process.stdin.resume();
}

const server = http.createServer((req, res) => {
  route(req, res).catch(error => {
    if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Workspace request failed.' });
    if (!error.status) console.error(error.name, error.code || 'request error');
  });
});
server.listen(port, '127.0.0.1', () => {
  if (!bridge) getDot('owner');
  const runNext = pump('runNext');
  const runInbox = pump('runInbox');
  const runWatches = pump('runWatches');
  setInterval(runNext, 750).unref();
  setInterval(runInbox, 1000).unref();
  setInterval(runWatches, 10000).unref();
  setInterval(browsers.reap, 30000).unref();
  runInbox();
  if (bridge) console.log('BEACON_PORT ' + server.address().port);
  else console.log('Beacon Dot' + (mockMode ? ' mock workspace' : '') + ' is listening at ' + localOrigin);
});
