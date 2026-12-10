import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Keypair } from '@solana/web3.js';
import { composeSwap, memoInstruction, checkSigned, toBase64, fromBase64, keypairFromSecret } from '../server/solana.js';
import { MEMO_PROGRAM_ID } from '../extension/lib/receipt.js';
import { fairPrice, fairLabel } from '../extension/lib/fair.js';

// A real Jupiter Swap API v2 /build response (USDC -> PAXG, $5), recorded
// for a throwaway address that holds nothing.
const BUILD = JSON.parse(readFileSync(new URL('./fixtures/jupiter-build.json', import.meta.url)));
const TAKER = '87hWAJkp8r9pgBB8XCABHve2vQPA6wbx7eNWyLCiSPFv';
const MEMO = 'unbought:v1|gold|5USD|5|0123456789abcdef';

test('the swap and the receipt go in one transaction that fits', () => {
  const tx = composeSwap(BUILD, { owner: TAKER, memo: MEMO, computeUnits: 300_000 });
  const keys = tx.message.staticAccountKeys.map((k) => k.toBase58());
  assert.equal(keys[0], TAKER, 'shopper pays the fee');
  const programs = tx.message.compiledInstructions.map((ix) => keys[ix.programIdIndex]);
  assert.ok(programs.includes(BUILD.swapInstruction.programId), 'has the Jupiter swap');
  assert.equal(programs.at(-1), MEMO_PROGRAM_ID, 'memo is last');
  const size = tx.serialize().length;
  assert.ok(size <= 1232, `fits in a packet (${size} bytes)`);
  assert.equal(tx.message.addressTableLookups.length, Object.keys(BUILD.addressesByLookupTableAddress).length);
});

test('the relay only accepts our memo, signed by the owner', () => {
  const kp = Keypair.generate();
  const owner = kp.publicKey.toBase58();
  const tx = composeSwap(BUILD, { owner, memo: MEMO });
  const unsigned = toBase64(tx);
  assert.deepEqual(checkSigned(unsigned, { owner, memo: MEMO }), { hasMemo: true, signed: false });
  tx.sign([kp]);
  const signed = toBase64(tx);
  assert.deepEqual(checkSigned(signed, { owner, memo: MEMO }), { hasMemo: true, signed: true });
  assert.equal(checkSigned(signed, { owner, memo: 'something else' }).hasMemo, false);
  assert.equal(checkSigned(signed, { owner: TAKER, memo: MEMO }).signed, false);
  assert.ok(fromBase64(signed).signatures.length >= 1);
});

test('memo instruction names the shopper as signer', () => {
  const ix = memoInstruction(MEMO, TAKER);
  assert.equal(ix.programId.toBase58(), MEMO_PROGRAM_ID);
  assert.equal(ix.keys[0].isSigner, true);
  assert.equal(ix.data.toString('utf8'), MEMO);
});

test('secret keys load from JSON or base58', () => {
  const kp = Keypair.generate();
  assert.equal(keypairFromSecret(JSON.stringify([...kp.secretKey])).publicKey.toBase58(), kp.publicKey.toBase58());
  assert.equal(keypairFromSecret(null), null);
});

test('fair-price check against CoinGecko', () => {
  // $5 in, 0.001354 PAXG out (6 decimals) at a CoinGecko price of $3,692.49.
  const r = fairPrice({ usdIn: 5, outAmount: '1354', decimals: 6, refPriceUsd: 3692.49 });
  assert.ok(Math.abs(r.effectivePrice - 3692.76) < 0.01);
  assert.equal(r.verdict, 'fair');
  assert.match(fairLabel(r), /^Fair price: 0\.0% over CoinGecko$/);
  assert.equal(fairPrice({ usdIn: 10, outAmount: '985', decimals: 1, refPriceUsd: 0.1 }).verdict, 'markup');
  assert.equal(fairPrice({ usdIn: 10, outAmount: '90', decimals: 0, refPriceUsd: 0.1 }).verdict, 'high');
  assert.equal(fairPrice({ usdIn: 10, outAmount: '0', decimals: 0, refPriceUsd: 0.1 }), null);
});
