// Unbought service worker: fetches prices, keeps the jar, opens the stack page.
import { createCoinGecko } from './lib/coingecko.js';
import { getComparison, comparisonFromSnapshot } from './lib/service.js';
import { ASSETS, getAsset, canBuy } from './lib/assets.js';
import { currencyFromLocale, regionFromLocale, formatMoney } from './lib/money.js';
import { itemHash } from './lib/receipt.js';

const DEFAULTS = {
  onboarded: false,
  currency: currencyFromLocale(navigator.language),
  region: regionFromLocale(navigator.language),
  jar: 'gold',
  mode: 'practice',          // 'practice' (no wallet) or 'real' (sign on the stack page)
  span: 5,
  autoOpen: 'checkout',      // 'checkout' or 'always'
  hourlyWage: null,
  wageCurrency: null,
  serverUrl: 'http://localhost:8787',
  paused: false,
  pausedHosts: [],
};

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULTS, ...(settings || {}) };
}

async function setSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ settings: next });
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) chrome.tabs.sendMessage(t.id, { type: 'settings:changed', settings: next }).catch(() => {});
  return next;
}

async function salt() {
  let { salt: s } = await chrome.storage.local.get('salt');
  if (!s) {
    s = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ salt: s });
  }
  return s;
}

async function getSkips() {
  const { skips } = await chrome.storage.local.get('skips');
  return skips || [];
}

async function saveSkips(skips) {
  await chrome.storage.local.set({ skips });
}

// ---- Data: local server (holds the API key) -> public CoinGecko -> snapshot
const cg = createCoinGecko();
let snapshot = null;
async function getSnapshot() {
  if (!snapshot) snapshot = await (await fetch(chrome.runtime.getURL('data/snapshot.json'))).json();
  return snapshot;
}

async function viaServer(path, init) {
  const { serverUrl } = await getSettings();
  const res = await fetch(`${serverUrl}${path}`, { ...init, signal: AbortSignal.timeout(init?.timeout || 8000) });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error || `server ${res.status}`);
  return body;
}

async function compare(amount, currency) {
  const { currency: mine } = await getSettings();
  const q = new URLSearchParams({ amount: String(amount), currency, fallback: mine });
  try {
    return await viaServer(`/api/compare?${q}`, { timeout: 6000 });
  } catch { /* server not running */ }
  try {
    return await getComparison(cg, { amount, currency, fallbackCurrency: mine });
  } catch { /* offline or rate-limited */ }
  const snap = comparisonFromSnapshot(await getSnapshot(), { amount, currency });
  if (!snap) throw new Error(`No price data for ${currency}.`);
  return snap;
}

/** Current price of every jar in each currency, for valuing the jar. */
async function jarPrices(currencies) {
  const vs = [...new Set(currencies.map((c) => c.toUpperCase()))];
  const ids = ASSETS.map((a) => a.cgId);
  let raw = null;
  try {
    raw = await viaServer(`/api/prices?ids=${ids.join(',')}&vs=${vs.join(',')}`);
  } catch {
    try { raw = await cg.simplePrice(ids, vs); } catch { raw = null; }
  }
  if (raw) {
    const out = {};
    for (const a of ASSETS) for (const c of vs) {
      const v = raw?.[a.cgId]?.[c.toLowerCase()];
      if (v > 0) (out[c] ||= {})[a.key] = v;
    }
    return { prices: out, source: 'live' };
  }
  const snap = await getSnapshot();
  const out = {};
  for (const c of vs) {
    const ch = snap.charts[c];
    if (ch) out[c] = Object.fromEntries(ASSETS.map((a) => [a.key, ch[a.key]?.at(-1)?.[1]]));
  }
  return { prices: out, source: 'snapshot', snapshotDate: snap.createdAt };
}

/** Live price of one jar in one currency: the same source the jar values with. */
async function livePrice(jar, currency, fallback) {
  try {
    const { prices } = await jarPrices([currency]);
    const v = prices?.[currency]?.[jar];
    if (v > 0) return v;
  } catch { /* use the fallback */ }
  return fallback;
}

// ---- Skips
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

async function makeDraft({ jar, item, comparison }) {
  const asset = getAsset(jar);
  if (!asset) throw new Error('Unknown jar.');
  const hash = await itemHash(item?.title, item?.url, await salt());
  return {
    id: newId(),
    ts: Date.now(),
    title: String(item?.title || 'Something you didn\'t buy').slice(0, 140),
    image: item?.image || null,
    url: item?.url || null,
    amount: Number(comparison.amount),
    currency: comparison.currency,
    usd: Number(comparison.usd),
    jar: asset.key,
    priceAtSkip: await livePrice(asset.key, comparison.currency, Number(comparison.priceNow)),
    hash,
  };
}

async function recordSkip(skip) {
  const skips = await getSkips();
  skips.push(skip);
  await saveSkips(skips);
  return skips;
}

function b64url(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function openStack(draft) {
  const s = await getSettings();
  const { drafts = {} } = await chrome.storage.local.get('drafts');
  drafts[draft.id] = draft;
  await chrome.storage.local.set({ drafts });
  // Everything goes in the #fragment, which the browser never sends to a server.
  await chrome.tabs.create({ url: `${s.serverUrl}/stack#d=${b64url({ ...draft, region: s.region })}` });
}

async function onSkip(msg) {
  const s = await getSettings();
  const asset = getAsset(msg.jar);
  if (!canBuy(asset, s.region)) throw new Error(`${asset?.label || 'That jar'} isn't offered in your country. Pick another jar.`);
  const draft = await makeDraft(msg);
  if (s.mode === 'real') {
    await openStack(draft);
    return { opened: true };
  }
  const skips = await recordSkip({ ...draft, mode: 'practice' });
  return {
    done: {
      message: `${formatMoney(draft.amount, draft.currency)} stays yours.`,
      detail: `Added to your ${asset.label} jar. That's ${skips.length} thing${skips.length === 1 ? '' : 's'} unbought. Practice skip: no money moved.`,
    },
  };
}

/** The stack page reports a signed, confirmed receipt. */
async function onReceipt(r) {
  if (!r || typeof r.signature !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(r.signature)) throw new Error('bad receipt');
  const { drafts = {} } = await chrome.storage.local.get('drafts');
  const draft = drafts[r.draftId];
  const skips = await getSkips();
  const real = { mode: r.network === 'mainnet' ? 'mainnet' : 'devnet', signature: r.signature, network: r.network, wallet: r.wallet || null };
  if (draft?.convert) {
    // "Make it real": practice skips now have an onchain receipt.
    for (const s of skips) if (draft.convert.includes(s.id)) Object.assign(s, real);
  } else if (draft) {
    skips.push({
      ...draft, ...real,
      jar: getAsset(r.jar) ? r.jar : draft.jar,
      usd: Number(r.usd) > 0 ? Number(r.usd) : draft.usd,
      priceAtSkip: getAsset(r.jar) && r.jar !== draft.jar
        ? await livePrice(r.jar, draft.currency, Number(r.priceAtSkip) || draft.priceAtSkip)
        : draft.priceAtSkip,
    });
  } else {
    return { ok: false };
  }
  delete drafts[r.draftId];
  await chrome.storage.local.set({ drafts });
  await saveSkips(skips);
  return { ok: true };
}

async function makeItReal(ids) {
  const skips = (await getSkips()).filter((s) => ids.includes(s.id) && s.mode === 'practice');
  if (!skips.length) throw new Error('Nothing to make real.');
  const currency = skips[0].currency;
  const same = skips.filter((s) => s.currency === currency && s.jar === skips[0].jar);
  const draft = await makeDraft({
    jar: same[0].jar,
    item: { title: same.length === 1 ? same[0].title : `${same.length} things you didn't buy`, url: 'unbought:make-it-real' },
    comparison: {
      amount: same.reduce((t, s) => t + s.amount, 0),
      currency,
      usd: same.reduce((t, s) => t + s.usd, 0),
      priceNow: same[0].priceAtSkip,
    },
  });
  draft.convert = same.map((s) => s.id);
  await openStack(draft);
  return { opened: true, count: same.length };
}

const handlers = {
  'settings:get': () => getSettings(),
  'settings:set': (m) => setSettings(m.patch || {}),
  compare: (m) => compare(Number(m.amount), String(m.currency || 'USD').toUpperCase()),
  skip: (m) => onSkip(m),
  receipt: (m) => onReceipt(m.receipt),
  'not-now': async () => {
    const { notNow = 0 } = await chrome.storage.local.get('notNow');
    await chrome.storage.local.set({ notNow: notNow + 1 });
    return { ok: true };
  },
  'open:jar': () => chrome.tabs.create({ url: chrome.runtime.getURL('jar.html') }).then(() => ({ ok: true })),
  'jar:get': async () => {
    const skips = await getSkips();
    const s = await getSettings();
    const priced = await jarPrices([...skips.map((k) => k.currency), s.currency]);
    return { skips, settings: s, ...priced };
  },
  'jar:delete': async (m) => {
    await saveSkips((await getSkips()).filter((k) => k.id !== m.id));
    return { ok: true };
  },
  'jar:make-real': (m) => makeItReal(m.ids || []),
};

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const fn = handlers[msg?.type];
  if (!fn) return false;
  Promise.resolve()
    .then(() => fn(msg))
    .then((r) => reply(r), (e) => reply({ error: String(e?.message || e) }));
  return true;
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    await chrome.storage.local.set({ settings: DEFAULTS });
    chrome.tabs.create({ url: chrome.runtime.getURL('jar.html#welcome') });
  }
});
