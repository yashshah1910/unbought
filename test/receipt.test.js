import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMemo, parseMemo, itemHash } from '../extension/lib/receipt.js';

test('memo round-trips', async () => {
  const hash = await itemHash('Nike Pegasus 41', 'https://shop.example/p/1', 'salt');
  assert.match(hash, /^[0-9a-f]{16}$/);
  const memo = buildMemo({ jar: 'gold', amount: 45000, currency: 'NGN', usd: 32.9123, hash });
  assert.equal(memo, `unbought:v1|gold|45000NGN|32.91|${hash}`);
  assert.ok(memo.length < 80);
  assert.deepEqual(parseMemo(memo), { jar: 'gold', amount: 45000, currency: 'NGN', usd: 32.91, hash });
  assert.deepEqual(parseMemo(`Program log: Memo (len ${memo.length}): "${memo}"`), parseMemo(memo));
});

test('the item name never reaches the memo', async () => {
  const hash = await itemHash('Secret gift', 'https://x');
  const memo = buildMemo({ jar: 'bitcoin', amount: 12.5, currency: 'USD', usd: 12.5, hash });
  assert.ok(!memo.includes('Secret'));
  assert.notEqual(await itemHash('Secret gift', 'https://x', 'a'), await itemHash('Secret gift', 'https://x', 'b'));
});

test('rejects bad memos and bad input', () => {
  assert.equal(parseMemo('hello'), null);
  assert.equal(parseMemo('unbought:v1|gold|abcNGN|1|0123456789abcdef'), null);
  assert.equal(parseMemo('unbought:v1|gold|1NGN|1'), null);
  assert.throws(() => buildMemo({ jar: 'Gold!', amount: 1, currency: 'USD', usd: 1, hash: '0123456789abcdef' }));
  assert.throws(() => buildMemo({ jar: 'gold', amount: 1, currency: 'usd', usd: 1, hash: '0123456789abcdef' }));
});
