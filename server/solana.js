// Solana side of "Skip it, stack it".
//  - devnet: a real transaction carrying the skip receipt (SPL Memo), signed
//    by the shopper's wallet. Jupiter does not run on devnet, so no swap.
//  - mainnet: Jupiter Swap API v2 /build gives the raw swap instructions; we
//    add the same Memo and compile one v0 transaction for the wallet to sign.
//    Mainnet sending is off unless ALLOW_MAINNET=1; "dry run" simulates only.
import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import { MEMO_PROGRAM_ID, parseMemo } from '../extension/lib/receipt.js';
import { USDC_MINT } from '../extension/lib/assets.js';

const CU_MAX = 1_400_000;
const JUPITER = 'https://api.jup.ag/swap/v2';

export function memoInstruction(memo, signer) {
  return new TransactionInstruction({
    programId: new PublicKey(MEMO_PROGRAM_ID),
    // Listing the shopper as a signer ties the receipt to their wallet.
    keys: [{ pubkey: new PublicKey(signer), isSigner: true, isWritable: false }],
    data: Buffer.from(memo, 'utf8'),
  });
}

export function toBase64(tx) {
  return Buffer.from(tx.serialize()).toString('base64');
}

export function fromBase64(b64) {
  return VersionedTransaction.deserialize(Buffer.from(b64, 'base64'));
}

/** Parse a secret key given as base58 or a JSON byte array. */
export function keypairFromSecret(secret) {
  if (!secret) return null;
  const s = secret.trim();
  if (s.startsWith('[')) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(s)));
  return Keypair.fromSecretKey(decodeBase58(s));
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function decodeBase58(str) {
  let n = 0n;
  for (const c of str) {
    const i = B58.indexOf(c);
    if (i < 0) throw new Error('invalid base58');
    n = n * 58n + BigInt(i);
  }
  const bytes = [];
  while (n > 0n) { bytes.unshift(Number(n % 256n)); n /= 256n; }
  for (const c of str) { if (c === '1') bytes.unshift(0); else break; }
  return Uint8Array.from(bytes);
}

/**
 * Devnet receipt: Memo signed by the owner. If a sponsor key is set, it pays
 * the fee (so a brand-new wallet with 0 devnet SOL still works) and co-signs.
 */
export async function buildDevnetReceipt(connection, { owner, memo, sponsor }) {
  const ownerKey = new PublicKey(owner);
  const payer = sponsor ? sponsor.publicKey : ownerKey;
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  const message = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: blockhash,
    instructions: [
      // Memo with a signer measured 32k CU for a 48-byte receipt and 41k for
      // 74 bytes on devnet; no priority fee is set, so headroom costs nothing.
      ComputeBudgetProgram.setComputeUnitLimit({ units: 100_000 }),
      memoInstruction(memo, owner),
    ],
  }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  if (sponsor) tx.sign([sponsor]);
  return { tx, lastValidBlockHeight, sponsored: !!sponsor };
}

function toIx(ix) {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.accounts.map((a) => ({ pubkey: new PublicKey(a.pubkey), isSigner: a.isSigner, isWritable: a.isWritable })),
    data: Buffer.from(ix.data, 'base64'),
  });
}

function toAlts(raw) {
  return Object.entries(raw || {}).map(([key, addrs]) => new AddressLookupTableAccount({
    key: new PublicKey(key),
    state: {
      deactivationSlot: BigInt('18446744073709551615'),
      lastExtendedSlot: 0,
      lastExtendedSlotStartIndex: 0,
      addresses: addrs.map((a) => new PublicKey(a)),
    },
  }));
}

/** Call Jupiter /build (or /order for a quote with no taker). */
export async function jupiter(path, params, { apiKey, fetch: f = fetch } = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]));
  const headers = { accept: 'application/json' };
  if (apiKey) headers['x-api-key'] = apiKey;
  const res = await f(`${JUPITER}/${path}?${qs}`, { headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Jupiter ${path} ${res.status}: ${body?.error || body?.message || 'failed'}`);
  return body;
}

/**
 * Compose one v0 transaction from a Jupiter /build response plus our memo.
 * Pure (no network) so it can be unit-tested with a recorded response.
 */
export function composeSwap(build, { owner, memo, computeUnits = CU_MAX }) {
  const blockhash = new PublicKey(Uint8Array.from(build.blockhashWithMetadata.blockhash)).toBase58();
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
    ...(build.computeBudgetInstructions || []).map(toIx),
    ...(build.setupInstructions || []).map(toIx),
    toIx(build.swapInstruction),
    ...(build.cleanupInstruction ? [toIx(build.cleanupInstruction)] : []),
    ...(build.otherInstructions || []).map(toIx),
    ...(build.tipInstruction ? [toIx(build.tipInstruction)] : []),
    memoInstruction(memo, owner),
  ];
  const message = new TransactionMessage({
    payerKey: new PublicKey(owner),
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message(toAlts(build.addressesByLookupTableAddress));
  return new VersionedTransaction(message);
}

/**
 * Build the real mainnet swap: USDC -> jar token, plus the receipt memo.
 * Simulates once to size the compute budget; returns the simulation too,
 * which is what the dry run shows.
 */
export async function buildMainnetSwap(connection, { owner, memo, outputMint, usdAmount, slippageBps = 50, apiKey, fetch: f }) {
  const amount = Math.round(usdAmount * 1e6); // USDC has 6 decimals
  if (!(amount >= 100_000)) throw new Error('Minimum is $0.10');
  const build = await jupiter('build', {
    inputMint: USDC_MINT,
    outputMint,
    amount,
    taker: owner,
    slippageBps,
    maxBytes: 1100, // leave room for the memo
  }, { apiKey, fetch: f });
  let tx = composeSwap(build, { owner, memo });
  const sim = await connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
  const used = sim.value.unitsConsumed;
  if (!sim.value.err && used) {
    tx = composeSwap(build, { owner, memo, computeUnits: Math.min(Math.ceil(used * 1.2), CU_MAX) });
  }
  return {
    tx,
    lastValidBlockHeight: build.blockhashWithMetadata.lastValidBlockHeight,
    quote: {
      inAmount: build.inAmount,
      outAmount: build.outAmount,
      minOut: build.otherAmountThreshold,
      slippageBps: build.slippageBps,
      priceImpactPct: Number(build.priceImpactPct || 0),
      route: (build.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean),
    },
    simulation: { err: sim.value.err, unitsConsumed: used ?? null, logs: (sim.value.logs || []).slice(-12) },
  };
}

/** Send a wallet-signed transaction and wait for confirmation. */
export async function sendSigned(connection, b64, lastValidBlockHeight) {
  const tx = fromBase64(b64);
  const sig = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 });
  const blockhash = tx.message.recentBlockhash;
  const height = lastValidBlockHeight || (await connection.getLatestBlockhash('confirmed')).lastValidBlockHeight;
  const res = await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight: height }, 'confirmed');
  if (res.value.err) throw new Error(`Transaction failed: ${JSON.stringify(res.value.err)}`);
  return sig;
}

/** Check a signed transaction carries the memo we built and is signed by the owner. */
export function checkSigned(b64, { owner, memo }) {
  const tx = fromBase64(b64);
  const keys = tx.message.staticAccountKeys.map((k) => k.toBase58());
  const memoIdx = keys.indexOf(MEMO_PROGRAM_ID);
  const hasMemo = tx.message.compiledInstructions.some((ix) => ix.programIdIndex === memoIdx &&
    Buffer.from(ix.data).toString('utf8') === memo);
  const ownerIdx = keys.indexOf(owner);
  const signed = ownerIdx >= 0 && ownerIdx < tx.message.header.numRequiredSignatures &&
    tx.signatures[ownerIdx] && tx.signatures[ownerIdx].some((b) => b !== 0);
  return { hasMemo, signed };
}

/**
 * Rebuild a jar from the chain: the owner's recent transactions that carry
 * an unbought memo. Product names are not onchain, only the item hash.
 */
export async function scanReceipts(connection, owner, { limit = 50 } = {}) {
  const sigs = await connection.getSignaturesForAddress(new PublicKey(owner), { limit });
  const out = [];
  for (const s of sigs) {
    if (s.err || !s.memo || !s.memo.includes('unbought:v1')) continue;
    const m = parseMemo(s.memo);
    if (m) out.push({ signature: s.signature, ts: (s.blockTime || 0) * 1000, slot: s.slot, ...m });
  }
  return out;
}

export function connectionFor(url) {
  return new Connection(url, 'confirmed');
}
