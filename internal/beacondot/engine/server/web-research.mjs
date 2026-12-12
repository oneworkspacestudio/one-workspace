import { setTimeout as delay } from 'node:timers/promises';
import { browserUrl } from './browser.mjs';

export function searchQuery(prompt) {
  if (prompt.length > 400 || /[\r\n]|\bhttps?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(prompt)) return '';
  const question = prompt.replace(/^(?:please|can you|could you|would you)\s+/i, '');
  const explicit = /^(?:search(?: the web| online)?(?: for)?|web search for|look up|find (?:online|on the web))\s+(.+)$/i.exec(question);
  const stock = /^(?:any|are there|is there|check(?: if)?)\s+(.+?)\s+in stock\b(.*)$/i.exec(question);
  if (stock) return (stock[1] + ' stock availability' + stock[2]).replace(/[?!.]+$/, '').trim();
  const current = /^(?:any|is|are|where|who|what|check|find|show|get)\b.+\b(?:in stock|stock availability|available near|buy online|latest|current price|today's price)\b/i.test(question);
  return (explicit?.[1] || (current ? question : '')).replace(/[?!.]+$/, '').trim();
}

function resultLinks(items) {
  const results = new Map();
  for (const item of items) {
    let url = browserUrl(item.url);
    const link = url && new URL(url);
    if (link?.hostname === 'www.bing.com' && link.pathname === '/ck/a') {
      const encoded = link.searchParams.get('u');
      url = encoded?.startsWith('a1') ? browserUrl(Buffer.from(encoded.slice(2), 'base64url').toString('utf8')) : '';
    }
    if (!url || !item.title) continue;
    const destination = new URL(url);
    destination.searchParams.delete('msockid');
    url = destination.href;
    if (results.has(url)) continue;
    results.set(url, { url, title: item.title, snippet: item.snippet || '' });
  }
  return [...results.values()].slice(0, 6);
}

async function pageDetails(browser) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const page = await browser.snapshot(true);
    if (page.site && (page.signIn || page.text?.trim())) return page;
    await delay(350);
  }
  return null;
}

async function capture(browser) {
  try { return await browser.capture(); }
  catch { return undefined; }
}

export async function researchWeb({ job, url, query, start, browse }) {
  const entry = url || 'https://www.bing.com/search?cc=GB&q=' + encodeURIComponent(query);
  const first = url
    ? start('page', 'Reading ' + new URL(url).hostname, 'Opening page')
    : start('search', 'Searching the web', query);
  try {
    return await browse(job, entry, async browser => {
      if (url) {
        const page = await pageDetails(browser);
        const frame = page && await capture(browser);
        first.finish(page?.signIn ? 'waiting' : page?.text ? 'done' : 'error',
          page?.signIn ? 'Sign-in or verification needed' : page?.text ? page.title || 'Page read' : 'Page did not return readable text', frame);
        return {
          handoff: page?.signIn ? url : '',
          results: page?.text && !page.signIn ? [{ url, title: page.title || new URL(url).hostname, text: page.text }] : []
        };
      }
      let results = [];
      for (let attempt = 0; attempt < 14 && !results.length; attempt++) {
        results = resultLinks(await browser.searchResults());
        if (!results.length) await delay(500);
      }
      first.finish(results.length ? 'done' : 'error',
        results.length ? `${results.length} results · Bing` : 'Bing returned no readable results', await capture(browser));

      const checked = new Set();
      for (const item of results) {
        const host = new URL(item.url).hostname.replace(/^www\./, '');
        if (checked.has(host)) continue;
        checked.add(host);
        const step = start('page', 'Checking ' + host, item.title);
        try {
          await browser.navigate(item.url);
          const page = await pageDetails(browser);
          const frame = page && await capture(browser);
          if (page?.text && !page.signIn) item.text = page.text;
          step.finish(item.text ? 'done' : 'error', item.text ? item.title :
            page?.signIn ? 'Site requires sign-in or verification' : 'Page did not return readable text', frame);
        } catch {
          step.finish('error', 'Site could not be opened');
        }
        if (checked.size >= 2) break;
      }
      return { results };
    });
  } catch {
    first.finish('error', 'The server browser could not complete this step');
    return { results: [] };
  }
}
