// The jar: things you didn't buy, and what that money is worth now.
// A skip records the jar asset's price (in the skip's currency) at the
// moment of skipping; its value now is amount * priceNow / priceAtSkip.

import { DAY_MS } from './whatif.js';

/**
 * @typedef {{id:string, ts:number, title:string, image?:string, url?:string,
 *   amount:number, currency:string, usd:number, jar:string,
 *   priceAtSkip:number, mode:'practice'|'devnet'|'mainnet',
 *   signature?:string, hash?:string}} Skip
 */

/** Value now of one skip, in its own currency. NaN if prices are missing. */
export function skipValue(skip, priceNow) {
  if (!(skip?.priceAtSkip > 0) || !(priceNow > 0)) return NaN;
  return skip.amount * (priceNow / skip.priceAtSkip);
}

function dayKey(ts, tzOffsetMin = 0) {
  return Math.floor((ts - tzOffsetMin * 60000) / DAY_MS);
}

/**
 * Days in a row, ending today or yesterday, with at least one skip.
 * tzOffsetMin is Date#getTimezoneOffset() so days follow the shopper's clock.
 */
export function streak(skips, now = Date.now(), tzOffsetMin = 0) {
  const days = new Set(skips.map((s) => dayKey(s.ts, tzOffsetMin)));
  let d = dayKey(now, tzOffsetMin);
  if (!days.has(d)) d -= 1; // today's skip may not have happened yet
  let n = 0;
  while (days.has(d)) { n += 1; d -= 1; }
  return n;
}

/**
 * Totals in one display currency.
 * @param {Skip[]} skips
 * @param {(skip:Skip)=>number} priceNowFor current price of the skip's jar asset in skip.currency
 * @param {(amount:number, from:string)=>number} toDisplay converts an amount into the display currency
 */
export function summarize(skips, priceNowFor, toDisplay, now = Date.now(), tzOffsetMin = 0) {
  let skipped = 0;
  let worth = 0;
  let valued = 0;
  const items = skips
    .slice()
    .sort((a, b) => b.ts - a.ts)
    .map((s) => {
      const v = skipValue(s, priceNowFor(s));
      const amountD = toDisplay(s.amount, s.currency);
      const valueD = Number.isFinite(v) ? toDisplay(v, s.currency) : NaN;
      if (Number.isFinite(amountD)) skipped += amountD;
      if (Number.isFinite(valueD)) { worth += valueD; valued += 1; } else if (Number.isFinite(amountD)) worth += amountD;
      return { ...s, valueNow: v, change: Number.isFinite(v) ? v / s.amount - 1 : NaN };
    });
  return {
    items,
    count: skips.length,
    skipped,
    worth,
    change: skipped > 0 ? worth / skipped - 1 : 0,
    allValued: valued === skips.length,
    streak: streak(skips, now, tzOffsetMin),
    onchain: skips.filter((s) => s.signature).length,
  };
}

/** No-Buy January: how many days of January have had a skip, and today's day number. */
export function januaryProgress(skips, now = Date.now()) {
  const d = new Date(now);
  // During January it's this January; any other month counts down to the next one.
  const year = d.getMonth() === 0 ? d.getFullYear() : d.getFullYear() + 1;
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year, 1, 1).getTime();
  const inJan = skips.filter((s) => s.ts >= start && s.ts < end);
  const days = new Set(inJan.map((s) => new Date(s.ts).getDate()));
  const started = now >= start;
  const today = started && now < end ? d.getDate() : 0;
  return {
    year,
    started,
    daysUntil: started ? 0 : Math.ceil((start - now) / DAY_MS),
    today,
    daysWithSkip: days.size,
    skipped: inJan.length,
  };
}
