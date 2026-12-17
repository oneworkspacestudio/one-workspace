import { hash } from './store.mjs';

const day = 86400000;
const currency = { '£': 'GBP', '€': 'EUR', '$': 'USD' };

function money(value, evidence) {
  if (typeof value !== 'string' || !evidence.includes(value)) return null;
  const match = /^([£€$])\s*(\d{1,7}|\d{1,3}(?:,\d{3})+)(?:\.(\d\d))?$/.exec(value.trim());
  if (!match) return null;
  return { currency: currency[match[1]], minor: Number(match[2].replaceAll(',', '')) * 100 + Number(match[3] || 0) };
}

function label(value) {
  return typeof value === 'string' ? value.trim().replace(/[^\p{L}\p{N} .&+_-]/gu, '').slice(0, 70) : '';
}

function format(amount, code) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: code }).format(amount / 100);
}

export function billingFacts(rows, messages) {
  const facts = new Map();
  if (!Array.isArray(rows)) return facts;
  for (const row of rows) {
    if (!Number.isInteger(row?.index) || facts.has(row.index) || !messages[row.index - 1] ||
      !['month', 'year'].includes(row.period) || !['charge', 'price-change', 'renewal'].includes(row.event)) continue;
    const evidence = messages[row.index - 1].content.slice(0, 1500);
    const amount = money(row.amount, evidence);
    const previous = money(row.previousAmount, evidence);
    const merchant = label(row.merchant);
    const product = label(row.product);
    if (!amount || !merchant || !product || !evidence.toLowerCase().includes(merchant.toLowerCase()) ||
      !evidence.toLowerCase().includes(product.toLowerCase())) continue;
    const transaction = typeof row.transaction === 'string' && /^[a-z0-9_-]{5,70}$/i.test(row.transaction) &&
      /\d/.test(row.transaction) && evidence.includes(row.transaction) ? hash(row.transaction) : '';
    facts.set(row.index, { ...amount, merchant, product, family: label(row.family), period: row.period, event: row.event,
      previous: previous?.currency === amount.currency ? previous.minor : undefined, transaction });
  }
  return facts;
}

export function savingsLog(store) {
  const { db } = store;

  function record(mailbox, message, fact, time) {
    const id = hash(mailbox + ':' + message.id);
    const merchant = hash(fact.merchant.toLowerCase());
    const product = hash(fact.product.toLowerCase());
    const recorded = message.receivedAt || time;
    const previous = db.prepare(`SELECT product, payload FROM billing_observations
      WHERE mailbox = ? AND merchant = ? AND recorded <= ? ORDER BY recorded DESC, rowid DESC LIMIT 40`)
      .all(mailbox, merchant, recorded).map(row => ({ ...store.open(row.payload), productKey: row.product }));
    db.prepare('INSERT OR IGNORE INTO billing_observations VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, mailbox, merchant, product, recorded, store.seal({ ...fact, url: message.url, recorded }));
    const comparable = item => item.period === fact.period && item.currency === fact.currency;
    const last = previous.find(item => item.productKey === product && comparable(item));
    const priorAmount = fact.previous ?? last?.minor;
    const current = format(fact.minor, fact.currency);
    if (priorAmount !== undefined && fact.minor > priorAmount &&
      (last?.minor !== fact.minor || last.event === 'renewal' && fact.event === 'charge')) {
      const delta = format(fact.minor - priorAmount, fact.currency);
      return { text: fact.product + ' from ' + fact.merchant + ' rose to ' + current + ' per ' + fact.period +
        ', up ' + delta + '. Check the renewal terms for a lower plan or a refund window.',
        priorURL: fact.previous === undefined ? last?.url : '' };
    }
    const recentCharges = fact.event === 'charge' && fact.transaction ? previous.filter(item =>
      item.productKey === product && comparable(item) && item.event === 'charge' && item.transaction &&
      item.minor === fact.minor && recorded - item.recorded <= 3 * day) : [];
    if (recentCharges.length === 1 && recentCharges[0].transaction !== fact.transaction) {
      return { text: fact.merchant + ' sent two receipts for ' + fact.product + ' at ' + current +
        ' within three days. Check whether these are separate accounts or a duplicate charge.', priorURL: recentCharges[0].url };
    }
    if (last || fact.event !== 'charge' || !fact.family) return null;
    const overlap = previous.find(item => item.event === 'charge' && item.productKey !== product && comparable(item) &&
      item.family.toLowerCase() === fact.family.toLowerCase() && recorded - item.recorded < (fact.period === 'year' ? 60 : 32) * day);
    if (!overlap) return null;
    return { text: fact.merchant + ' billed ' + current + ' for ' + fact.product + ' after billing ' +
      format(overlap.minor, overlap.currency) + ' for ' + overlap.product +
      '. Check whether both plans are active before changing either one.', priorURL: overlap.url };
  }

  function prune(time) {
    db.prepare('DELETE FROM billing_observations WHERE recorded < ?').run(time - 400 * day);
  }

  return { record, prune };
}
