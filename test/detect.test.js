import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { detectPrice, currencyFromHost } from '../extension/lib/detect.js';
import { PAGES } from './fixtures/pages.js';

for (const [name, page] of Object.entries(PAGES)) {
  test(`detects price: ${name}`, () => {
    const { document } = parseHTML(page.html);
    const got = detectPrice(document, page.loc);
    if (page.expect === null) return assert.equal(got, null);
    assert.ok(got, 'no price found');
    for (const [k, v] of Object.entries(page.expect)) assert.equal(got[k], v, k);
  });
}

test('the shop\'s domain implies a currency', () => {
  assert.equal(currencyFromHost('www.jumia.com.ng'), 'NGN');
  assert.equal(currencyFromHost('www.amazon.de'), 'EUR');
  assert.equal(currencyFromHost('www.amazon.com'), null);
});
