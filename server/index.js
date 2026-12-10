// Unbought local server: the page that signs ("stack"), the demo shop, and a
// small API that keeps the CoinGecko / Jupiter / RPC keys out of the browser.
//   npm start  ->  http://localhost:8787
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { PublicKey } from '@solana/web3.js';
import { ROOT, loadConfig } from './config.js';
import { createCoinGecko, solanaMintFromRwa } from '../extension/lib/coingecko.js';
import { getComparison, comparisonFromSnapshot } from '../extension/lib/service.js';
import { ASSETS, getAsset } from '../extension/lib/assets.js';
import { buildMemo } from '../extension/lib/receipt.js';
import { fairPrice } from '../extension/lib/fair.js';
import {
  buildDevnetReceipt, buildMainnetSwap, checkSigned, connectionFor, jupiter, keypairFromSecret,
  scanReceipts, sendSigned, toBase64,
} from './solana.js';

const cfg = loadConfig();
const cg = createCoinGecko({ apiKey: cfg.coingeckoKey, plan: cfg.coingeckoPlan || undefined });
let devnet = connectionFor(cfg.rpcDevnet);
let mainnet = connectionFor(cfg.rpcMainnet);
const GENESIS = {
  '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d': 'mainnet',
  'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG': 'devnet',
};
let customRpc = null;
async function adoptGenericRpc() {
  if (!cfg.rpcAny) return;
  try {
    const c = connectionFor(cfg.rpcAny);
    const cluster = GENESIS[await c.getGenesisHash()];
    if (cluster === 'mainnet') mainnet = c;
    if (cluster === 'devnet') devnet = c;
    customRpc = cluster || 'unknown cluster (ignored)';
  } catch { customRpc = 'unreachable (ignored)'; }
}
let sponsor = null;
try {
  const sponsorFile = join(ROOT, '.devnet-keys', 'sponsor.json');
  sponsor = keypairFromSecret(cfg.devnetSponsor || (existsSync(sponsorFile) ? readFileSync(sponsorFile, 'utf8') : ''));
} catch { console.warn('The devnet sponsor key is not valid; ignoring it'); }

// Use the sponsor only while it can pay: an unfunded one would make every
// devnet receipt fail with "may not be used to pay transaction fees".
let sponsorCheck = { at: 0, funded: false };
async function activeSponsor() {
  if (!sponsor) return null;
  if (Date.now() - sponsorCheck.at > 60_000) {
    try { sponsorCheck = { at: Date.now(), funded: (await devnet.getBalance(sponsor.publicKey)) >= 100_000 }; } catch { sponsorCheck = { at: Date.now(), funded: false }; }
  }
  return sponsorCheck.funded ? sponsor : null;
}

const SNAPSHOT_PATH = join(ROOT, 'extension', 'data', 'snapshot.json');
let snapshot = null;
async function getSnapshot() {
  if (!snapshot) snapshot = JSON.parse(await readFile(SNAPSHOT_PATH, 'utf8'));
  return snapshot;
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

// URL prefix -> folder on disk. Only these are served.
const STATIC = [
  ['/lib/', join(ROOT, 'extension', 'lib')],
  ['/brand/', join(ROOT, 'extension', 'brand')],
  ['/', join(ROOT, 'web')],
];

const send = (res, status, body, headers = {}) => {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'content-type': isJson ? 'application/json' : 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
};

async function readBody(req, limit = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error('body too large'), { status: 413 });
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch {
    throw Object.assign(new Error('invalid JSON'), { status: 400 });
  }
}

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });

function validOwner(owner) {
  try { return new PublicKey(owner).toBase58(); } catch { throw bad('owner must be a Solana address'); }
}

// Resolve the jar token: CoinGecko /rwas/{id}?tokens=true first, so the mint
// comes from CoinGecko's issuer data, then the pinned fallback.
async function resolveToken(asset) {
  if (asset.rwaId) {
    try {
      const rwa = await cg.rwa(asset.rwaId);
      const t = solanaMintFromRwa(rwa, asset.tokenIds);
      if (t) return { ...t, source: 'coingecko-rwa' };
    } catch { /* fall through */ }
  }
  return { tokenId: asset.tokenCgId, symbol: null, mint: asset.mint, issuer: null, source: 'pinned' };
}

async function tokenDecimals(mint) {
  try {
    const t = await cg.onchainToken(mint);
    const d = t?.data?.attributes?.decimals;
    if (Number.isInteger(d)) return d;
  } catch { /* fall back to the chain */ }
  const info = await mainnet.getTokenSupply(new PublicKey(mint));
  return info.value.decimals;
}

async function referencePrice(asset, token) {
  // CoinGecko's own price for the token, plus its onchain DEX price.
  const ids = [...new Set([token.tokenId, asset.tokenCgId].filter(Boolean))];
  const [simple, onchain] = await Promise.allSettled([
    cg.simplePrice(ids, ['usd']),
    cg.onchainTokenPrices([token.mint]),
  ]);
  const s = simple.status === 'fulfilled' ? ids.map((id) => simple.value?.[id]?.usd).find((v) => v > 0) : undefined;
  const o = onchain.status === 'fulfilled' ? onchain.value[token.mint] : undefined;
  return { coingecko: s ?? null, onchain: o ?? null, ref: s ?? o ?? null };
}

const routes = {
  'GET /api/health': async () => ({
    ok: true,
    coingecko: cg.plan,
    jupiterKey: !!cfg.jupiterKey,
    devnetSponsor: sponsor ? { address: sponsor.publicKey.toBase58(), funded: !!(await activeSponsor()) } : null,
    mainnet: cfg.allowMainnet ? 'enabled' : 'dry-run',
    assets: ASSETS.map((a) => ({ key: a.key, label: a.label, restricted: a.restricted || [] })),
  }),

  'GET /api/compare': async (q) => {
    const amount = Number(q.get('amount'));
    const currency = (q.get('currency') || 'USD').toUpperCase();
    if (!(amount > 0) || amount > 1e12) throw bad('amount must be a positive number');
    if (!/^[A-Z]{3}$/.test(currency)) throw bad('currency must be a 3-letter code');
    const fallbackCurrency = (q.get('fallback') || 'USD').toUpperCase();
    try {
      return await getComparison(cg, { amount, currency, fallbackCurrency });
    } catch (e) {
      const snap = comparisonFromSnapshot(await getSnapshot(), { amount, currency });
      if (!snap) throw e;
      return { ...snap, liveError: String(e.message || e) };
    }
  },

  'GET /api/prices': async (q) => {
    const allowed = new Set(ASSETS.map((a) => a.cgId));
    const ids = String(q.get('ids') || '').split(',').filter((id) => allowed.has(id));
    const vs = String(q.get('vs') || 'USD').split(',').filter((c) => /^[A-Za-z]{3}$/.test(c)).slice(0, 12);
    if (!ids.length || !vs.length) throw bad('ids and vs are required');
    return cg.simplePrice(ids, vs);
  },

  'GET /api/fair': async (q) => {
    const asset = getAsset(q.get('jar'));
    const usd = Number(q.get('usd'));
    if (!asset) throw bad('unknown jar');
    if (!(usd > 0) || usd > 100_000) throw bad('usd must be between 0 and 100000');
    const token = await resolveToken(asset);
    if (asset.noSwap) {
      return { jar: asset.key, token, noSwap: true, verdict: 'fair', premium: 0 };
    }
    const [decimals, ref, quote] = await Promise.all([
      tokenDecimals(token.mint),
      referencePrice(asset, token),
      jupiter('order', { inputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', outputMint: token.mint, amount: Math.round(usd * 1e6) }, { apiKey: cfg.jupiterKey }),
    ]);
    const fair = fairPrice({ usdIn: usd, outAmount: quote.outAmount, decimals, refPriceUsd: ref.ref });
    return {
      jar: asset.key,
      token: { ...token, decimals },
      reference: ref,
      quote: {
        outAmount: quote.outAmount,
        priceImpactPct: Number(quote.priceImpactPct || 0),
        route: (quote.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean),
        feeUsd: quote.feeBps != null ? (usd * quote.feeBps) / 10_000 : null,
      },
      ...fair,
    };
  },

  'POST /api/build': async (_q, body) => {
    const asset = getAsset(body.jar);
    if (!asset) throw bad('unknown jar');
    const owner = validOwner(body.owner);
    const network = body.network === 'mainnet' ? 'mainnet' : 'devnet';
    const usd = Number(body.usd);
    if (!(usd > 0) || usd > 100_000) throw bad('usd must be between 0 and 100000');
    const memo = buildMemo({ jar: asset.key, amount: Number(body.amount), currency: body.currency, usd, hash: body.hash });
    if (network === 'devnet') {
      const r = await buildDevnetReceipt(devnet, { owner, memo, sponsor: await activeSponsor() });
      return { network, memo, tx: toBase64(r.tx), lastValidBlockHeight: r.lastValidBlockHeight, sponsored: r.sponsored };
    }
    if (asset.noSwap) throw bad('The Dollars jar has no swap on mainnet; pick another jar');
    const token = await resolveToken(asset);
    const r = await buildMainnetSwap(mainnet, {
      owner, memo, outputMint: token.mint, usdAmount: usd, apiKey: cfg.jupiterKey,
    });
    return {
      network,
      memo,
      token,
      dryRun: !cfg.allowMainnet || !!body.dryRun,
      tx: toBase64(r.tx),
      size: r.tx.serialize().length,
      lastValidBlockHeight: r.lastValidBlockHeight,
      quote: r.quote,
      simulation: r.simulation,
    };
  },

  'POST /api/send': async (_q, body) => {
    const network = body.network === 'mainnet' ? 'mainnet' : 'devnet';
    if (network === 'mainnet' && !cfg.allowMainnet) throw bad('Mainnet sending is off (dry run only). Set ALLOW_MAINNET=1 to enable.');
    const owner = validOwner(body.owner);
    if (typeof body.tx !== 'string' || body.tx.length > 3000) throw bad('tx missing');
    // Only relay transactions we built: the right memo, signed by the owner.
    const check = checkSigned(body.tx, { owner, memo: String(body.memo || '') });
    if (!check.hasMemo || !check.signed) throw bad('transaction is not a signed Unbought receipt');
    const sig = await sendSigned(network === 'mainnet' ? mainnet : devnet, body.tx, body.lastValidBlockHeight);
    return { network, signature: sig };
  },

  'GET /api/receipts': async (q) => {
    const owner = validOwner(q.get('owner'));
    const network = q.get('network') === 'mainnet' ? 'mainnet' : 'devnet';
    return { network, owner, receipts: await scanReceipts(network === 'mainnet' ? mainnet : devnet, owner) };
  },

  'POST /api/airdrop': async (_q, body) => {
    const owner = validOwner(body.owner);
    const sig = await devnet.requestAirdrop(new PublicKey(owner), 10_000_000); // 0.01 devnet SOL
    await devnet.confirmTransaction(sig, 'confirmed');
    return { signature: sig };
  },
};

async function serveStatic(pathname, res) {
  let path = pathname;
  if (path === '/') path = '/index.html';
  if (!extname(path)) path += '.html';
  for (const [prefix, dir] of STATIC) {
    if (!path.startsWith(prefix)) continue;
    const file = normalize(join(dir, path.slice(prefix.length)));
    if (!file.startsWith(dir)) return send(res, 403, 'forbidden');
    try {
      if (!(await stat(file)).isFile()) continue;
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': MIME[extname(file)] || 'application/octet-stream',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      });
      return res.end(body);
    } catch { /* try next */ }
  }
  if (pathname === '/vendor/web3.js') {
    const body = await readFile(join(ROOT, 'node_modules', '@solana', 'web3.js', 'lib', 'index.iife.min.js'));
    res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'max-age=86400' });
    return res.end(body);
  }
  return send(res, 404, 'not found');
}

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const route = routes[`${req.method} ${url.pathname}`];
  try {
    if (route) {
      const body = req.method === 'POST' ? await readBody(req) : null;
      return send(res, 200, await route(url.searchParams, body));
    }
    if (req.method === 'GET') return await serveStatic(url.pathname, res);
    return send(res, 405, 'method not allowed');
  } catch (e) {
    const status = e.status || 502;
    if (status >= 500) console.error(`${req.method} ${url.pathname}:`, e.message);
    return send(res, status, { error: String(e.message || e) });
  }
});

if (process.argv[1] && process.argv[1].endsWith(join('server', 'index.js'))) {
  if (!cfg.coingeckoPlan) await cg.detectPlan().catch(() => {});
  await adoptGenericRpc();
  server.listen(cfg.port, cfg.host, () => {
    console.log(`Unbought is running at http://localhost:${cfg.port}`);
    console.log(`  CoinGecko: ${cg.plan === 'none' ? 'no key (public API, rate-limited; snapshot fallback)' : `${cg.plan} key`}`);
    console.log(`  SOLANA_RPC_URL: ${customRpc || 'not set (public endpoints)'}`);
    console.log(`  Jupiter key: ${cfg.jupiterKey ? 'yes' : 'no (keyless)'}`);
    console.log(`  Devnet fee sponsor: ${sponsor ? sponsor.publicKey.toBase58() : 'none (wallet pays its own devnet fee)'}`);
    console.log(`  Mainnet: ${cfg.allowMainnet ? 'ENABLED (real swaps)' : 'dry run only'}`);
    console.log(`  Demo shop: http://localhost:${cfg.port}/demo-shop`);
  });
}
