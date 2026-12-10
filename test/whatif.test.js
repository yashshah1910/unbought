import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceAt, whatIf, compare, toUsd, hoursOfWork, formatHours, DAY_MS } from '../extension/lib/whatif.js';

const T0 = Date.UTC(2025, 11, 11);
const daily = (prices) => prices.map((p, i) => [T0 + i * DAY_MS, p]);

test('priceAt picks the point at or before a time', () => {
  const s = daily([10, 11, 12, 13]);
  assert.equal(priceAt(s, T0 - 5), 10);
  assert.equal(priceAt(s, T0 + DAY_MS * 1.5), 11);
  assert.equal(priceAt(s, T0 + DAY_MS * 2), 12);
  assert.equal(priceAt(s, T0 + DAY_MS * 99), 13);
  assert.ok(Number.isNaN(priceAt([], 1)));
});

test('a year in gold, priced in naira', () => {
  // 366 daily points: gold in NGN goes from 4,000,000 to 6,000,000.
  const s = Array.from({ length: 366 }, (_, i) => [T0 + i * DAY_MS, 4_000_000 + (2_000_000 * i) / 365]);
  const r = whatIf(45000, s);
  assert.equal(r.priceThen, 4_000_000);
  assert.equal(r.priceNow, 6_000_000);
  assert.equal(r.value, 67500);
  assert.equal(r.change, 22500);
  assert.equal(r.ratio, 1.5);
  assert.equal(r.partial, false);
});

test('losses are shown, not hidden', () => {
  const r = whatIf(100, daily([50, 40]), { daysAgo: 1 });
  assert.equal(r.value, 80);
  assert.equal(r.change, -20);
});

test('young assets are compared from their first day and flagged', () => {
  const s = daily([10, 20]);
  const r = whatIf(100, s, { daysAgo: 365 });
  assert.equal(r.value, 200);
  assert.equal(r.partial, true);
});

test('bad input gives null', () => {
  assert.equal(whatIf(0, daily([1, 2])), null);
  assert.equal(whatIf(10, daily([1])), null);
  assert.equal(whatIf(10, daily([0, 2]), { daysAgo: 1 }), null);
});

test('compare ranks assets and keeps display order', () => {
  const charts = { gold: daily([1, 1.2]), bitcoin: daily([1, 0.7]), usd: daily([1, 1.1]) };
  const assets = [{ key: 'gold', label: 'Gold' }, { key: 'sp500', label: 'S&P 500' }, { key: 'bitcoin', label: 'Bitcoin' }, { key: 'usd', label: 'Dollars' }];
  const r = compare(100, charts, assets, { daysAgo: 1 });
  assert.deepEqual(r.rows.map((x) => x.key), ['gold', 'bitcoin', 'usd']); // sp500 had no data
  assert.equal(r.best, 'gold');
  assert.ok(Math.abs(r.rows[0].value - 120) < 1e-9);
  assert.ok(Math.abs(r.rows[1].value - 70) < 1e-9);
});

test('dollars and hours of work', () => {
  assert.equal(toUsd(45000, 1500), 30);
  assert.ok(Number.isNaN(toUsd(1, 0)));
  assert.equal(hoursOfWork(120, 40), 3);
  assert.equal(hoursOfWork(120, 0), null);
  assert.equal(formatHours(0.25), '15 minutes');
  assert.equal(formatHours(3), '3.0 hours');
  assert.equal(formatHours(40), '40 hours');
  assert.equal(formatHours(400), '50 working days');
});
