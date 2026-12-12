import { spawn } from 'node:child_process';
import { isIP } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { hash } from './store.mjs';
import { HttpError } from './http-error.mjs';

const desktopViewport = { width: 1024, height: 768 };
const mobileViewport = { width: 480, height: 700 };
const idleLimit = 15 * 60000;
const sessionLimit = 60 * 60000;

export function browserUrl(value) {
  if (typeof value !== 'string' || value.length > 2000) return '';
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !url.hostname.includes('.') || isIP(url.hostname) || /\.(?:local|localhost|internal)$/i.test(url.hostname)) return '';
    return url.href;
  } catch { return ''; }
}

export function browserReply(text) {
  const match = /^\[beacon-browser\]\s*(.*)$/im.exec(text);
  if (!match) {
    const lastLine = text.lastIndexOf('\n') + 1;
    const tail = text.slice(lastLine).toLowerCase();
    return { text: (tail && '[beacon-browser]'.startsWith(tail) ? text.slice(0, lastLine) : text).trimEnd() };
  }
  const visible = text.slice(0, match.index).trim();
  try {
    const request = JSON.parse(match[1]);
    const url = browserUrl(request.url);
    const reason = typeof request.reason === 'string' ? request.reason.trim().slice(0, 240) : '';
    if (url && reason) return { text: visible, url, reason };
  } catch {}
  return { text: visible };
}

export function requestBrowser(text) {
  const explicit = /\b(?:open (?:the |a )?browser|take over|takeover)\b/i.test(text) ||
    /^\s*(?:(?:please|can you|could you|let me|i need to)\s+)?(?:sign[ -]?in|log[ -]?in|authenticate)\b/i.test(text);
  if (!explicit) return '';
  return firstWebsite(text);
}

export function requestPageRead(text) {
  return /^\s*(?:(?:please|can you|could you)\s+)?(?:read|check|inspect|review|summari[sz]e|look at|extract|find)\b/i.test(text)
    ? firstWebsite(text) : '';
}

function firstWebsite(text) {
  const match = /https:\/\/[^\s<>\x60"]+/i.exec(text);
  if (!match) return '';
  return browserUrl(match[0].replace(/[.,;!?\)\]]+$/, ''));
}

function wire(profile) {
  const trace = process.env.BEACON_BROWSER_TRACE === '1';
  const child = spawn('wsl.exe', ['-d', 'BeaconDotServer', '-u', 'root', '--exec',
    '/usr/local/sbin/beacon-browser', profile], { stdio: ['pipe', 'pipe', trace ? 'inherit' : 'ignore'], windowsHide: true });
  let seq = 0;
  let buffer = Buffer.alloc(0);
  let ended = false;
  const commands = new Map();
  const listeners = new Set();
  const error = () => new HttpError(503, 'The server browser is unavailable. Try opening it again.');

  function stop() {
    ended = true;
    for (const command of commands.values()) command.reject(error());
    commands.clear();
  }
  child.on('error', stop);
  child.on('exit', stop);
  child.stdin.on('error', stop);
  child.stdout.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length > 8000000) {
      stop();
      child.kill();
      return;
    }
    let end;
    while ((end = buffer.indexOf(0)) >= 0) {
      const frame = buffer.subarray(0, end);
      buffer = buffer.subarray(end + 1);
      if (!frame.length) continue;
      let message;
      try { message = JSON.parse(frame.toString('utf8')); }
      catch { continue; }
      const pending = commands.get(message.id);
      if (pending) {
        commands.delete(message.id);
        if (message.error) {
          if (trace) console.error('Browser protocol error:', pending.method, message.error.code, message.error.message);
          pending.reject(new HttpError(409, 'The browser could not complete that action.'));
        }
        else pending.resolve(message.result);
      } else if (message.method) {
        for (const notify of listeners) notify(message);
      }
    }
  });

  function send(method, params = {}, sessionId) {
    if (ended) return Promise.reject(error());
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        commands.delete(id);
        if (trace) console.error('Browser command timed out:', method);
        reject(new HttpError(504, 'The server browser is taking too long. Try again.'));
      }, method === 'Browser.getVersion' ? 45000 : 15000).unref();
      commands.set(id, {
        method,
        resolve: value => { clearTimeout(timeout); resolve(value); },
        reject: value => { clearTimeout(timeout); reject(value); }
      });
      child.stdin.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
    });
  }

  async function close() {
    const fallback = setTimeout(() => {
      child.stdin.end();
      child.kill();
    }, 2500).unref();
    try { await send('Browser.close'); }
    catch { child.kill(); }
    finally {
      clearTimeout(fallback);
      child.stdin.end();
      stop();
    }
  }
  return { send, close, onEvent: listener => listeners.add(listener) };
}

function controller(profile, viewport, temporary) {
  const connection = wire(profile);
  const { send } = connection;
  let current;
  let preferred;
  let tabId;
  let frame;
  let browserContextId;
  connection.onEvent(event => {
    const info = event.params?.targetInfo;
    if (!temporary && event.method === 'Target.targetCreated' && info?.type === 'page' && info.openerId) preferred = info.targetId;
    if (event.method === 'Target.targetDestroyed' && current === event.params.targetId) tabId = undefined;
  });

  async function tab() {
    if (tabId && (!preferred || preferred === current)) return tabId;
    const { targetInfos } = await send('Target.getTargets');
    const pages = targetInfos.filter(item => item.type === 'page' && (!temporary || item.browserContextId === browserContextId));
    const target = pages.find(item => item.targetId === preferred) ||
      pages.find(item => item.targetId === current) || pages[0];
    if (!target) throw new HttpError(409, 'The browser tab was closed.');
    preferred = undefined;
    if (tabId && target.targetId === current) return tabId;
    current = target.targetId;
    const attached = await send('Target.attachToTarget', { targetId: current, flatten: true });
    await send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1, mobile: false }, attached.sessionId);
    await send('Page.bringToFront', {}, attached.sessionId);
    tabId = attached.sessionId;
    return tabId;
  }

  async function navigate(url) {
    const outcome = await send('Page.navigate', { url }, await tab());
    if (outcome.errorText) throw new HttpError(422, 'The browser could not open this site. Check the HTTPS address or try another page.');
  }

  async function start(url) {
    await send('Browser.getVersion');
    await send('Browser.setDownloadBehavior', { behavior: 'deny' });
    await send('Target.setDiscoverTargets', { discover: true });
    if (temporary) ({ browserContextId } = await send('Target.createBrowserContext', { disposeOnDetach: true }));
    const created = await send('Target.createTarget', { url: 'about:blank', ...(browserContextId ? { browserContextId } : {}) });
    preferred = created.targetId;
    await navigate(url);
  }

  async function capture() {
    if (frame) return frame;
    frame = (async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          const result = await send('Page.captureScreenshot', { format: 'jpeg', quality: 65, captureBeyondViewport: false }, await tab());
          return Buffer.from(result.data, 'base64');
        } catch (error) {
          if (error.status !== 409 || attempt >= 6) throw error;
          await delay(250);
        }
      }
    })();
    try { return await frame; } finally { frame = undefined; }
  }

  async function input(event) {
    const id = await tab();
    if (event.type === 'navigate') {
      const url = browserUrl(event.url);
      if (!url) throw new HttpError(400, 'Enter a public HTTPS website address.');
      return navigate(url);
    }
    if (event.type === 'text' && typeof event.text === 'string' && event.text.length > 0 && event.text.length <= 4000) {
      const { site } = await snapshot(false, id);
      if (!site || site !== event.expectedSite) {
        throw new HttpError(409, 'The website address changed. Check the preview before typing again.');
      }
      await send('Input.insertText', { text: event.text }, id);
      return;
    }
    if (event.type === 'key') {
      const keys = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39,
        Home: 36, End: 35, PageUp: 33, PageDown: 34 };
      if (!Object.hasOwn(keys, event.key)) throw new HttpError(400, 'Choose a supported browser key.');
      const properties = { key: event.key, code: event.key, windowsVirtualKeyCode: keys[event.key], modifiers: event.shift ? 8 : 0 };
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...properties }, id);
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...properties }, id);
      return;
    }
    const { x, y } = event;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= viewport.width || y >= viewport.height) {
      throw new HttpError(400, 'Select a point inside the browser preview.');
    }
    if (event.type === 'scroll') {
      if (!Number.isFinite(event.delta) || Math.abs(event.delta) > 1800) throw new HttpError(400, 'Invalid browser scroll.');
      await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: event.delta }, id);
      return;
    }
    if (event.type !== 'click') throw new HttpError(400, 'Choose a browser action.');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, id);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, id);
  }

  async function snapshot(share, targetSession) {
    const details = await send('Runtime.evaluate', {
      expression: share ? `({site:location.origin,title:document.title,
        text:((document.querySelector('main, [role=main]')?.innerText || document.body?.innerText || '')).slice(0,5000),
        signIn: [...document.querySelectorAll('input[type=password]')].some(input=>input.getClientRects().length)
          || /^(?:sign in|log in|verification required|just a moment)[ .!|–-]*$/i.test(document.title.trim())
          || Boolean(document.querySelector('#challenge-form, form[action*="captcha"]'))})` :
        '({site:location.origin})',
      returnByValue: true, timeout: 3000
    }, targetSession || await tab());
    const page = details.result?.value;
    const site = browserUrl(page?.site);
    return {
      site: site ? new URL(site).origin : '',
      ...(share && typeof page?.title === 'string' ? { title: page.title.slice(0, 200) } : {}),
      ...(share && typeof page?.text === 'string' ? { text: page.text.slice(0, 5000), signIn: page.signIn === true } : {})
    };
  }

  async function searchResults() {
    const details = await send('Runtime.evaluate', {
      expression: `location.origin === 'https://www.bing.com' && location.pathname === '/search' ?
        Array.from(document.querySelectorAll('#b_results .b_algo'), item => {
          const link = item.querySelector('h2 a');
          return { url:link?.href, title:link?.innerText.slice(0,160), snippet:item.querySelector('p')?.innerText.slice(0,300) };
        }).slice(0,12) : []`,
      returnByValue: true, timeout: 3000
    }, await tab());
    return details.result?.value || [];
  }

  return { start, navigate, capture, input, snapshot, searchResults, close: connection.close };
}

export function browserPool(enabled) {
  const leases = new Map();
  async function close(account, session) {
    const lease = leases.get(account);
    if (!lease || (session && lease.session !== session)) return;
    if (!lease.closing) lease.closing = lease.browser.close();
    try { await lease.closing; }
    finally { if (leases.get(account) === lease) leases.delete(account); }
  }

  async function open(account, session, handoff, url, compact = false) {
    if (!enabled) throw new HttpError(503, 'The server browser has not been installed on this host.');
    const existing = leases.get(account);
    if (existing) {
      if (existing.session !== session || existing.handoff !== handoff || existing.closing) {
        throw new HttpError(409, 'Close your current browser handoff before opening another.');
      }
      await existing.ready;
      existing.touched = Date.now();
      return existing.viewport;
    }
    if (leases.size >= 3) throw new HttpError(503, 'The server browser is busy. Try again shortly.');
    const now = Date.now();
    const viewport = compact ? mobileViewport : desktopViewport;
    const browser = controller(hash(account).slice(0, 24), viewport, session === 'beacon-worker');
    const lease = { session, handoff, browser, viewport, touched: now, started: now };
    leases.set(account, lease);
    lease.ready = browser.start(url);
    try { await lease.ready; return viewport; }
    catch (error) { await close(account, session); throw error; }
  }

  async function current(account, session, handoff) {
    const lease = leases.get(account);
    if (!lease || lease.session !== session || lease.handoff !== handoff || lease.closing) {
      throw new HttpError(409, 'Open your browser from this handoff to continue.');
    }
    await lease.ready;
    if (lease.closing) throw new HttpError(409, 'The browser handoff has closed.');
    lease.touched = Date.now();
    return lease.browser;
  }
  async function research(account, job, url, run) {
    await open(account, 'beacon-worker', job, url);
    try {
      const browser = await current(account, 'beacon-worker', job);
      return await run(browser);
    } finally {
      await close(account, 'beacon-worker');
    }
  }
  function reap() {
    const now = Date.now();
    for (const [account, lease] of leases) {
      if (now - lease.touched > idleLimit || now - lease.started > sessionLimit) void close(account);
    }
  }
  return { open, current, research, close, reap };
}
