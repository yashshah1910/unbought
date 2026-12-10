// The comparison maths: "if you had put this money into X a year ago,
// what would it be worth today, in your own currency?"
//
// Every series is CoinGecko market_chart data priced directly in the
// shopper's currency (vs_currency=ngn etc.), so a falling naira is already
// inside the numbers. No hidden FX step.

export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Price at (or just before) a timestamp. Series is [[ms, price], ...] in
 * time order, as CoinGecko returns it. If ts is before the first point the
 * first point is used, so a young asset is compared from its first day.
 */
export function priceAt(series, ts) {
  if (!Array.isArray(series) || series.length === 0) return NaN;
  if (ts <= series[0][0]) return series[0][1];
  let lo = 0;
  let hi = series.length - 1;
  if (ts >= series[hi][0]) return series[hi][1];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (series[mid][0] <= ts) lo = mid; else hi = mid - 1;
  }
  return series[lo][1];
}

/**
 * What `amount` put into an asset at `fromTs` is worth at the latest point.
 * @returns {{value:number, ratio:number, change:number, priceThen:number,
 *   priceNow:number, fromTs:number, toTs:number, partial:boolean}|null}
 */
export function whatIf(amount, series, { daysAgo = 365, now } = {}) {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!Array.isArray(series) || series.length < 2) return null;
  const toTs = series[series.length - 1][0];
  const nowTs = now ?? toTs;
  const wanted = nowTs - daysAgo * DAY_MS;
  const fromTs = Math.max(wanted, series[0][0]);
  const priceThen = priceAt(series, fromTs);
  const priceNow = series[series.length - 1][1];
  if (!(priceThen > 0) || !(priceNow > 0)) return null;
  const ratio = priceNow / priceThen;
  const value = amount * ratio;
  return {
    value,
    ratio,
    change: value - amount,
    priceThen,
    priceNow,
    fromTs,
    toTs,
    // True when the asset has less history than asked for.
    partial: series[0][0] > wanted + DAY_MS,
  };
}

/**
 * Build the sticker's rows.
 * @param {number} amount price on the page, in `currency`
 * @param {Record<string, Array<[number, number]>>} charts asset key -> series in `currency`
 * @param {Array<{key:string,label:string}>} assets in display order
 */
export function compare(amount, charts, assets, opts = {}) {
  const rows = [];
  for (const a of assets) {
    const r = whatIf(amount, charts[a.key], opts);
    if (r) rows.push({ key: a.key, label: a.label, ...r });
  }
  const best = rows.reduce((b, r) => (b && b.value >= r.value ? b : r), null);
  return { amount, rows, best: best?.key ?? null };
}

/** Amount in dollars (USDC) given USDC's price in the shopper's currency. */
export function toUsd(amount, usdcPriceInCurrency) {
  if (!(usdcPriceInCurrency > 0)) return NaN;
  return amount / usdcPriceInCurrency;
}

/** "That's 3.1 hours of your work." */
export function hoursOfWork(amount, hourlyWage) {
  if (!(hourlyWage > 0) || !(amount > 0)) return null;
  return amount / hourlyWage;
}

export function formatHours(h) {
  if (h == null) return null;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} minutes`;
  if (h < 10) return `${h.toFixed(1)} hours`;
  if (h < 8 * 15) return `${Math.round(h)} hours`;
  return `${(h / 8).toFixed(0)} working days`;
}
