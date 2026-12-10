// Small CoinGecko client shared by the extension and the local server.
// - Pro/Analyst keys go to pro-api.coingecko.com with x-cg-pro-api-key.
// - Demo keys (and no key at all) go to api.coingecko.com.
// - Responses are cached (TTL per endpoint) so a page view costs ~nothing.

const HOSTS = {
  pro: 'https://pro-api.coingecko.com/api/v3',
  demo: 'https://api.coingecko.com/api/v3',
  none: 'https://api.coingecko.com/api/v3',
};

export class CoinGeckoError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/** In-memory TTL cache with the same async interface as the extension's storage cache. */
export function memoryCache() {
  const m = new Map();
  return {
    async get(k) {
      const e = m.get(k);
      if (!e) return undefined;
      if (e.exp < Date.now()) { m.delete(k); return undefined; }
      return e.v;
    },
    async set(k, v, ttlMs) { m.set(k, { v, exp: Date.now() + ttlMs }); },
  };
}

/**
 * @param {{apiKey?:string, plan?:'pro'|'demo'|'none', fetch?:typeof fetch, cache?:ReturnType<typeof memoryCache>}} opts
 */
export function createCoinGecko(opts = {}) {
  const apiKey = opts.apiKey || '';
  let plan = opts.plan || (apiKey ? 'pro' : 'none');
  const doFetch = opts.fetch || ((...a) => globalThis.fetch(...a));
  const cache = opts.cache || memoryCache();
  const inflight = new Map();

  function headers() {
    const h = { accept: 'application/json' };
    if (apiKey && plan === 'pro') h['x-cg-pro-api-key'] = apiKey;
    if (apiKey && plan === 'demo') h['x-cg-demo-api-key'] = apiKey;
    return h;
  }

  async function raw(path) {
    const res = await doFetch(`${HOSTS[plan]}${path}`, { headers: headers() });
    if (!res.ok) {
      let msg = `CoinGecko ${res.status}`;
      try {
        const body = await res.json();
        msg += `: ${body?.status?.error_message || body?.error || JSON.stringify(body).slice(0, 120)}`;
      } catch { /* not json */ }
      throw new CoinGeckoError(msg, res.status);
    }
    return res.json();
  }

  async function get(path, ttlMs) {
    const key = `cg:${path}`;
    const hit = await cache.get(key);
    if (hit !== undefined) return hit;
    if (inflight.has(key)) return inflight.get(key);
    const p = raw(path)
      .then(async (v) => { await cache.set(key, v, ttlMs); return v; })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }

  const enc = encodeURIComponent;

  return {
    get plan() { return plan; },

    /**
     * Work out which host a key belongs to. Analyst/Pro keys answer on the
     * pro host; a Demo key gets a 400/401 there and works on the public host.
     */
    async detectPlan() {
      if (!apiKey) { plan = 'none'; return plan; }
      for (const p of ['pro', 'demo']) {
        plan = p;
        try { await raw('/ping'); return plan; } catch { /* try next */ }
      }
      plan = 'none';
      return plan;
    },

    /** /simple/price — ids x vs_currencies. */
    simplePrice(ids, vs, ttlMs = 60_000) {
      return get(`/simple/price?ids=${enc(ids.join(','))}&vs_currencies=${enc(vs.map((v) => v.toLowerCase()).join(','))}&include_24hr_change=true&include_last_updated_at=true`, ttlMs);
    },

    /** /coins/{id}/market_chart — daily prices in one currency. */
    async marketChart(id, vs, days = 365, ttlMs = 60 * 60_000) {
      const r = await get(`/coins/${enc(id)}/market_chart?vs_currency=${enc(vs.toLowerCase())}&days=${days}&interval=daily`, ttlMs);
      return r?.prices || [];
    },

    /** /rwas/{id}?tokens=true — the real-world asset and its tokens per chain, with issuers. */
    rwa(id, ttlMs = 24 * 60 * 60_000) {
      return get(`/rwas/${enc(id)}?tokens=true`, ttlMs);
    },

    /** /onchain/simple/networks/solana/token_price/{mints} — DEX-derived USD price per mint. */
    async onchainTokenPrices(mints, ttlMs = 30_000) {
      const r = await get(`/onchain/simple/networks/solana/token_price/${mints.map(enc).join(',')}`, ttlMs);
      const out = {};
      const prices = r?.data?.attributes?.token_prices || {};
      for (const [mint, p] of Object.entries(prices)) out[mint] = Number(p);
      return out;
    },

    /** /onchain/networks/solana/tokens/{mint} — decimals, liquidity. */
    onchainToken(mint, ttlMs = 10 * 60_000) {
      return get(`/onchain/networks/solana/tokens/${enc(mint)}?include=top_pools`, ttlMs);
    },

    /** /exchange_rates — BTC-based rates, used to convert between fiat currencies. */
    exchangeRates(ttlMs = 10 * 60_000) {
      return get('/exchange_rates', ttlMs);
    },
  };
}

/**
 * Convert between fiat currencies using /exchange_rates (all rates are
 * "per 1 BTC"). Returns NaN if either currency is missing.
 */
export function convertFiat(amount, from, to, rates) {
  if (from === to) return amount;
  const r = rates?.rates || rates;
  const f = r?.[String(from).toLowerCase()]?.value;
  const t = r?.[String(to).toLowerCase()]?.value;
  if (!(f > 0) || !(t > 0)) return NaN;
  return (amount / f) * t;
}

/**
 * Pick the Solana mint for an RWA from /rwas/{id}?tokens=true, preferring
 * the issuers we trust, in order. Returns null if none is on Solana.
 */
export function solanaMintFromRwa(rwa, preferredTokenIds = []) {
  const tokens = (rwa?.tokens || []).filter((t) => t?.platforms?.solana);
  if (!tokens.length) return null;
  const ranked = tokens.slice().sort((a, b) => {
    const ia = preferredTokenIds.indexOf(a.id);
    const ib = preferredTokenIds.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const t = ranked[0];
  return { tokenId: t.id, symbol: t.symbol, mint: t.platforms.solana, issuer: t.issuer_details?.name || null };
}
