import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrice, parseNumber, detectCurrency, formatMoney, formatPct, currencyFromLocale, regionFromLocale } from '../extension/lib/money.js';

test('parses prices from many shops and locales', () => {
  const cases = [
    ['$129.99', 129.99, 'USD'],
    ['$1,299.00', 1299, 'USD'],
    ['₦45,000', 45000, 'NGN'],
    ['₦ 1,250,500.50', 1250500.5, 'NGN'],
    ['₹1,29,999', 129999, 'INR'],
    ['Rs. 2,499', 2499, 'INR'],
    ['1.299,99 €', 1299.99, 'EUR'],
    ['€1.299', 1299, 'EUR'],
    ['12,50 €', 12.5, 'EUR'],
    ['R$ 2.499,90', 2499.9, 'BRL'],
    ['£89', 89, 'GBP'],
    ['¥12,800', 12800, 'JPY'],
    ['1 299,99 zł', 1299.99, 'PLN'],
    ['CHF 1’299.00'.replace('’', "'"), 1299, 'CHF'],
    ['USD 45.00', 45, 'USD'],
    ['Rp 1.250.000', 1250000, 'IDR'],
    ['KSh 3,500', 3500, 'KES'],
    ['US$ 0.99', 0.99, 'USD'],
    ['$10.00 – $20.00', 10, 'USD'],
  ];
  for (const [input, amount, currency] of cases) {
    assert.deepEqual(parsePrice(input), { amount, currency }, input);
  }
});

test('a bare "$" follows the shop\'s country', () => {
  assert.deepEqual(parsePrice('$ 45.999', { currencyHint: 'ARS' }), { amount: 45999, currency: 'ARS' });
  assert.deepEqual(parsePrice('$1,299', { currencyHint: 'MXN' }), { amount: 1299, currency: 'MXN' });
  // ...but an explicit US$ stays dollars.
  assert.deepEqual(parsePrice('US$ 20', { currencyHint: 'ARS' }), { amount: 20, currency: 'USD' });
  // A number with no symbol takes the hint.
  assert.deepEqual(parsePrice('2499', { currencyHint: 'INR' }), { amount: 2499, currency: 'INR' });
});

test('rejects things that are not prices', () => {
  for (const bad of [null, '', 'Free', 'Out of stock', '$0.00', '–', 'x'.repeat(100)]) {
    assert.equal(parsePrice(bad), null, String(bad));
  }
});

test('parseNumber handles separators', () => {
  assert.equal(parseNumber('1,234,567'), 1234567);
  assert.equal(parseNumber('1.234.567'), 1234567);
  assert.equal(parseNumber('0.999'), 0.999);
  assert.equal(parseNumber('12.5', 'EUR'), 12.5);
  assert.equal(parseNumber('1 299,99'), 1299.99);
  assert.ok(Number.isNaN(parseNumber('abc')));
});

test('detectCurrency does not mistake words for symbols', () => {
  assert.equal(detectCurrency('Free shipping'), null);
  assert.equal(detectCurrency('RM 120'), 'MYR');
  assert.equal(detectCurrency('Total: 120 TL'), 'TRY');
  assert.equal(detectCurrency('ARMY green'), null);
});

test('formatting', () => {
  assert.equal(formatMoney(71300, 'NGN'), '₦71,300');
  assert.equal(formatMoney(129.5, 'USD'), '$129.50');
  assert.equal(formatMoney(1500.4, 'USD'), '$1,500');
  assert.equal(formatMoney(12800, 'JPY'), '¥12,800');
  assert.equal(formatPct(0.124), '+12.4%');
  assert.equal(formatPct(-0.03), '−3.0%');
  assert.equal(formatPct(1.5), '+150%');
});

test('locale to currency and region', () => {
  assert.equal(currencyFromLocale('en-NG'), 'NGN');
  assert.equal(currencyFromLocale('pt-BR'), 'BRL');
  assert.equal(currencyFromLocale('en'), 'USD');
  assert.equal(currencyFromLocale('sw-KE'), 'USD'); // KES has no CoinGecko history
  assert.equal(regionFromLocale('en-GB'), 'GB');
});
