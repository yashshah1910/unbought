// Build extension/data/snapshot.json: a labelled, offline copy of the
// CoinGecko data the sticker needs, used only when the live API can't be
// reached (no network, rate limit). Weekly points keep it small.
//   npm run snapshot
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, loadConfig } from '../server/config.js';
import { createCoinGecko } from '../extension/lib/coingecko.js';
import { ASSETS } from '../extension/lib/assets.js';

const CURRENCIES = ['USD', 'NGN', 'INR', 'EUR', 'GBP', 'BRL', 'ARS', 'MXN', 'PHP', 'TRY'];
const cfg = loadConfig();
const cg = createCoinGecko({ apiKey: cfg.coingeckoKey, plan: cfg.coingeckoPlan || undefined });
await cg.detectPlan();
const pause = cg.plan === 'none' ? 15_000 : 150;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
console.log(`CoinGecko plan: ${cg.plan}`);

function weekly(series) {
  const out = [];
  for (let i = series.length - 1; i >= 0; i -= 7) out.unshift(series[i]);
  if (out[0] !== series[0]) out.unshift(series[0]);
  return out.map(([t, p]) => [t, Number(p.toPrecision(8))]);
}

async function withRetry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i >= 4 || e.status !== 429) throw e;
      console.log('  rate limited, waiting 60s');
      await sleep(60_000);
    }
  }
}

const charts = {};
for (const ccy of CURRENCIES) {
  charts[ccy] = {};
  for (const a of ASSETS) {
    const s = await withRetry(() => cg.marketChart(a.cgId, ccy, cg.plan === 'none' ? 365 : 1825));
    charts[ccy][a.key] = weekly(s);
    console.log(`  ${ccy} ${a.key}: ${s.length} points`);
    await sleep(pause);
  }
}
const rates = await withRetry(() => cg.exchangeRates());
const exchangeRates = Object.fromEntries(Object.entries(rates.rates).filter(([, r]) => r.type === 'fiat')
  .map(([k, r]) => [k, { value: r.value }]));
const out = {
  note: 'Offline fallback built from CoinGecko /coins/{id}/market_chart and /exchange_rates. Shown with a "snapshot" label; live data is used whenever it is reachable.',
  createdAt: new Date().toISOString(),
  attribution: 'Data by CoinGecko',
  charts,
  exchangeRates,
};
await writeFile(join(ROOT, 'extension', 'data', 'snapshot.json'), JSON.stringify(out));
console.log('wrote extension/data/snapshot.json');
