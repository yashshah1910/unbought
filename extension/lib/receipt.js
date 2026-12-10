// The onchain "skip receipt": an SPL Memo attached to the stack transaction.
// Only a hash of the item goes onchain. The product name and photo stay in
// the browser, so nobody reading the chain learns what you didn't buy.
//
//   unbought:v1|<jar>|<amount><CCY>|<usd>|<item hash>
//   unbought:v1|gold|45000NGN|32.91|9f2c4e1a7b3d5c60

export const MEMO_PREFIX = 'unbought:v1';
export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 16-hex-char SHA-256 of the item, salted per install so hashes can't be guessed back. */
export async function itemHash(title, url, salt = '') {
  const data = new TextEncoder().encode(`${salt}|${title || ''}|${url || ''}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return hex(digest).slice(0, 16);
}

function cleanNumber(n, digits) {
  if (!Number.isFinite(n)) throw new Error('amount must be a number');
  return Number(n.toFixed(digits)).toString();
}

export function buildMemo({ jar, amount, currency, usd, hash }) {
  if (!/^[a-z0-9]+$/.test(jar || '')) throw new Error('bad jar');
  if (!/^[A-Z]{3}$/.test(currency || '')) throw new Error('bad currency');
  if (!/^[0-9a-f]{16}$/.test(hash || '')) throw new Error('bad hash');
  return [MEMO_PREFIX, jar, `${cleanNumber(amount, 2)}${currency}`, cleanNumber(usd, 2), hash].join('|');
}

/** Parse a memo back. Accepts the raw string or a log line like `Memo (len 52): "..."`. */
export function parseMemo(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim();
  const logLine = s.match(/Memo \(len \d+\): "(.*)"$/);
  if (logLine) s = logLine[1];
  // getParsedTransaction may prefix "[signer] " style annotations; find ours.
  const at = s.indexOf(MEMO_PREFIX);
  if (at < 0) return null;
  const parts = s.slice(at).split('|');
  if (parts.length !== 5) return null;
  const [, jar, amtCcy, usd, hash] = parts;
  const m = amtCcy.match(/^(\d+(?:\.\d+)?)([A-Z]{3})$/);
  if (!m || !/^[0-9a-f]{16}$/.test(hash) || !/^[a-z0-9]+$/.test(jar)) return null;
  const usdN = Number(usd);
  if (!Number.isFinite(usdN)) return null;
  return { jar, amount: Number(m[1]), currency: m[2], usd: usdN, hash };
}
