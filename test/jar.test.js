import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skipValue, streak, summarize, januaryProgress } from '../extension/lib/jar.js';
import { DAY_MS } from '../extension/lib/whatif.js';

const NOW = Date.UTC(2026, 11, 11, 12);
const skip = (o) => ({ id: Math.random().toString(36), title: 'x', usd: 1, jar: 'gold', mode: 'practice', ...o });

test('a skip grows with its jar', () => {
  assert.ok(Math.abs(skipValue({ amount: 179, priceAtSkip: 100 }, 113.4) - 202.986) < 1e-9);
  assert.ok(Number.isNaN(skipValue({ amount: 1, priceAtSkip: 0 }, 2)));
});

test('streak counts days in a row ending today or yesterday', () => {
  const s = [0, 1, 2, 4].map((d) => skip({ ts: NOW - d * DAY_MS }));
  assert.equal(streak(s, NOW), 3);
  assert.equal(streak(s.slice(1), NOW), 2); // nothing today yet, streak still alive
  assert.equal(streak([skip({ ts: NOW - 3 * DAY_MS })], NOW), 0);
  assert.equal(streak([], NOW), 0);
});

test('summary totals in one currency', () => {
  const skips = [
    skip({ ts: NOW, amount: 100, currency: 'USD', priceAtSkip: 10 }),
    skip({ ts: NOW - DAY_MS, amount: 45000, currency: 'NGN', priceAtSkip: 1000, signature: 'sig' }),
  ];
  const priceNow = (s) => (s.currency === 'USD' ? 11 : 900);
  const toUsd = (a, c) => (c === 'USD' ? a : a / 1500);
  const r = summarize(skips, priceNow, toUsd, NOW);
  assert.equal(r.count, 2);
  assert.equal(r.skipped, 130);
  assert.ok(Math.abs(r.worth - (110 + 27)) < 1e-9);
  assert.equal(r.streak, 2);
  assert.equal(r.onchain, 1);
  assert.equal(r.items[0].ts, NOW); // newest first
  assert.ok(Math.abs(r.items[1].change - -0.1) < 1e-9);
});

test('an unpriced skip counts at face value', () => {
  const r = summarize([skip({ ts: NOW, amount: 50, currency: 'USD', priceAtSkip: 10 })], () => NaN, (a) => a, NOW);
  assert.equal(r.worth, 50);
  assert.equal(r.allValued, false);
});

test('No-Buy January progress', () => {
  const dec = januaryProgress([], new Date(2026, 11, 11).getTime());
  assert.equal(dec.year, 2027);
  assert.equal(dec.started, false);
  assert.equal(dec.daysUntil, 21);
  const jan = januaryProgress([
    skip({ ts: new Date(2027, 0, 2, 10).getTime() }),
    skip({ ts: new Date(2027, 0, 2, 18).getTime() }),
    skip({ ts: new Date(2027, 0, 5).getTime() }),
  ], new Date(2027, 0, 9, 9).getTime());
  assert.equal(jan.started, true);
  assert.equal(jan.today, 9);
  assert.equal(jan.daysWithSkip, 2);
  assert.equal(jan.skipped, 3);
});
