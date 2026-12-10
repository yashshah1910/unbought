import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparisonFromSnapshot, comparisonFromCharts, getComparison } from '../extension/lib/service.js';
import { createCoinGecko, convertFiat, solanaMintFromRwa } from '../extension/lib/coingecko.js';
import { DAY_MS } from '../extension/lib/whatif.js';

const SNAP = JSON.parse(readFileSync(new URL('../extension/data/snapshot.json', import.meta.url)));

test('the bundled snapshot answers offline, labelled as a snapshot', () => {
  const r = comparisonFromSnapshot(SNAP, { amount: 45000, currency: 'NGN' });
  assert.equal(r.source, 'snapshot');
  assert.equal(r.currency, 'NGN');
  assert.ok(r.snapshotDate);
  assert.ok(r.horizons[1].rows.length >= 3);
  for (const row of r.horizons[1].rows) assert.ok(row.value > 0);
  assert.ok(r.usd > 0 && r.usd < 1000);
});

test('a currency the snapshot lacks is converted to dollars and flagged', () => {
  const r = comparisonFromSnapshot(SNAP, { amount: 5000, currency: 'JPY' });
  assert.equal(r.currency, 'USD');
  assert.deepEqual(r.convertedFrom, { amount: 5000, currency: 'JPY' });
  assert.equal(comparisonFromSnapshot(SNAP, { amount: 1, currency: 'XXX' }), null);
});

test('spans follow the longest history; a young jar is flagged as partial', () => {
  const now = Date.UTC(2026, 11, 11);
  const long = [[now - 5 * 365 * DAY_MS, 1], [now, 2]];
  const short = [[now - 2 * 365 * DAY_MS, 1], [now, 2]];
  const all = comparisonFromCharts(100, 'USD', { gold: long, sp500: long, bitcoin: long, usd: long });
  assert.deepEqual(Object.keys(all.horizons), ['1', '3', '5']);
  const some = comparisonFromCharts(100, 'USD', { gold: long, sp500: short, bitcoin: long, usd: long });
  assert.deepEqual(Object.keys(some.horizons), ['1', '3', '5']);
  const sp5 = some.horizons[5].rows.find((r) => r.key === 'sp500');
  assert.equal(sp5.partial, true);
  assert.equal(some.horizons[5].rows.find((r) => r.key === 'gold').partial, false);
  const young = comparisonFromCharts(100, 'USD', { gold: short, sp500: short, bitcoin: short, usd: short });
  assert.deepEqual(Object.keys(young.horizons), ['1']);
});

test('the client sends the right key header to the right host and caches', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, headers: init.headers });
    return { ok: true, json: async () => ({ prices: [[0, 1], [DAY_MS, 2]] }) };
  };
  const pro = createCoinGecko({ apiKey: 'k', plan: 'pro', fetch: fakeFetch });
  await pro.marketChart('bitcoin', 'NGN', 365);
  await pro.marketChart('bitcoin', 'NGN', 365);
  assert.equal(calls.length, 1, 'second call is cached');
  assert.match(calls[0].url, /^https:\/\/pro-api\.coingecko\.com\/api\/v3\/coins\/bitcoin\/market_chart\?vs_currency=ngn&days=365/);
  assert.equal(calls[0].headers['x-cg-pro-api-key'], 'k');
  const demo = createCoinGecko({ apiKey: 'd', plan: 'demo', fetch: fakeFetch });
  await demo.simplePrice(['bitcoin'], ['USD']);
  assert.match(calls[1].url, /^https:\/\/api\.coingecko\.com/);
  assert.equal(calls[1].headers['x-cg-demo-api-key'], 'd');
});

test('getComparison asks for 5 years with a key, 1 year without', async () => {
  const urls = [];
  const fakeFetch = async (url) => { urls.push(url); return { ok: true, json: async () => ({ prices: [[0, 1], [DAY_MS, 2]] }) }; };
  await getComparison(createCoinGecko({ apiKey: 'k', plan: 'pro', fetch: fakeFetch }), { amount: 10, currency: 'USD' });
  assert.ok(urls.every((u) => u.includes('days=1825')));
  urls.length = 0;
  await getComparison(createCoinGecko({ fetch: fakeFetch }), { amount: 10, currency: 'USD' });
  assert.ok(urls.every((u) => u.includes('days=365')));
});

test('API errors carry the status', async () => {
  const cg = createCoinGecko({ fetch: async () => ({ ok: false, status: 429, json: async () => ({ status: { error_message: 'slow down' } }) }) });
  await assert.rejects(cg.simplePrice(['bitcoin'], ['usd']), (e) => e.status === 429 && /slow down/.test(e.message));
});

test('fiat conversion and RWA mint resolution', () => {
  const rates = { rates: { usd: { value: 100000 }, ngn: { value: 150000000 } } };
  assert.equal(convertFiat(1500, 'NGN', 'USD', rates), 1);
  assert.ok(Number.isNaN(convertFiat(1, 'KES', 'USD', rates)));
  const rwa = { tokens: [
    { id: 'pax-gold', symbol: 'paxg', platforms: { solana: 'P' }, issuer_details: { name: 'Paxos' } },
    { id: 'tether-gold', symbol: 'xaut', platforms: { ethereum: '0x' } },
    { id: 'other-gold', symbol: 'og', platforms: { solana: 'O' } },
  ] };
  assert.deepEqual(solanaMintFromRwa(rwa, ['tether-gold-tokens', 'pax-gold']), { tokenId: 'pax-gold', symbol: 'paxg', mint: 'P', issuer: 'Paxos' });
  assert.equal(solanaMintFromRwa({ tokens: [] }), null);
});
