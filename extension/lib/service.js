// High-level "compare this price" call used by the extension background
// and by the local server. Wraps the CoinGecko client and the maths.

import { ASSETS } from './assets.js';
import { SUPPORTED_FIAT } from './money.js';
import { compare, toUsd } from './whatif.js';
import { convertFiat } from './coingecko.js';

const last = (series) => (series && series.length ? series[series.length - 1][1] : NaN);

/**
 * @param {ReturnType<import('./coingecko.js').createCoinGecko>} cg
 * @param {{amount:number, currency:string, fallbackCurrency?:string}} input
 */
export async function getComparison(cg, { amount, currency, fallbackCurrency = 'USD' }) {
  let ccy = String(currency || fallbackCurrency).toUpperCase();
  let amt = Number(amount);
  if (!(amt > 0)) throw new Error('amount must be positive');
  let convertedFrom = null;
  if (!SUPPORTED_FIAT.has(ccy)) {
    // CoinGecko has no history in this currency (e.g. KES): convert today's
    // amount into one it has, and say so on the sticker.
    const rates = await cg.exchangeRates();
    const target = SUPPORTED_FIAT.has(fallbackCurrency) ? fallbackCurrency : 'USD';
    const v = convertFiat(amt, ccy, target, rates);
    if (!Number.isFinite(v)) throw new Error(`No CoinGecko rate for ${ccy}`);
    convertedFrom = { amount: amt, currency: ccy };
    amt = v;
    ccy = target;
  }
  const charts = {};
  await Promise.all(ASSETS.map(async (a) => { charts[a.key] = await cg.marketChart(a.cgId, ccy, 365); }));
  return comparisonFromCharts(amt, ccy, charts, { convertedFrom, source: 'live' });
}

export function comparisonFromCharts(amount, currency, charts, extra = {}) {
  const result = compare(amount, charts, ASSETS);
  const pricesNow = Object.fromEntries(ASSETS.map((a) => [a.key, last(charts[a.key])]));
  const asOf = Math.max(...ASSETS.map((a) => charts[a.key]?.at(-1)?.[0] || 0));
  return {
    amount,
    currency,
    usd: toUsd(amount, pricesNow.usd),
    rows: result.rows,
    best: result.best,
    pricesNow,
    asOf,
    convertedFrom: extra.convertedFrom || null,
    source: extra.source || 'live',
  };
}

/** Use the bundled snapshot when CoinGecko can't be reached. */
export function comparisonFromSnapshot(snapshot, { amount, currency }) {
  let ccy = String(currency || 'USD').toUpperCase();
  let amt = Number(amount);
  let convertedFrom = null;
  if (!snapshot.charts[ccy]) {
    const v = convertFiat(amt, ccy, 'USD', snapshot.exchangeRates);
    if (!Number.isFinite(v)) return null;
    convertedFrom = { amount: amt, currency: ccy };
    amt = v;
    ccy = 'USD';
  }
  return comparisonFromCharts(amt, ccy, snapshot.charts[ccy], { convertedFrom, source: 'snapshot' });
}
