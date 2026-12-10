// The jars. Each one has the CoinGecko id used for its price history and,
// for the swap, the Solana token we buy. Mints are resolved at runtime from
// CoinGecko's /rwas/{id}?tokens=true (so a newcomer never gets a look-alike
// token); the values here are only the pinned fallback.

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

export const ASSETS = [
  {
    key: 'gold',
    label: 'Gold',
    blurb: 'Tokenized gold, backed by bars in a vault',
    cgId: 'tether-gold',
    rwaId: 'gold',
    // Preferred Solana tokens for the buy, best liquidity first.
    tokenIds: ['tether-gold-tokens', 'pax-gold'],
    mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW', // PAXG on Solana (Paxos)
    tokenCgId: 'pax-gold',
    color: '#C99A2E',
  },
  {
    key: 'sp500',
    label: 'S&P 500',
    blurb: 'The 500 biggest US companies, as a token',
    cgId: 'sp500-xstock',
    rwaId: 'sp500',
    tokenIds: ['sp500-xstock'],
    mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', // SPYx (Backed xStocks)
    tokenCgId: 'sp500-xstock',
    // xStocks are not offered to people in these countries (Backed / Kraken terms).
    restricted: ['US', 'GB', 'CA', 'AU'],
    color: '#2F6FDE',
  },
  {
    key: 'bitcoin',
    label: 'Bitcoin',
    blurb: 'Bitcoin, held as cbBTC on Solana',
    cgId: 'bitcoin',
    tokenIds: ['coinbase-wrapped-btc'],
    mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij', // cbBTC
    tokenCgId: 'coinbase-wrapped-btc',
    color: '#E8822A',
  },
  {
    key: 'usd',
    label: 'Dollars',
    blurb: 'US dollars as USDC, no swap needed',
    cgId: 'usd-coin',
    tokenIds: ['usd-coin'],
    mint: USDC_MINT,
    tokenCgId: 'usd-coin',
    noSwap: true,
    color: '#3D8B6E',
  },
];

export const ASSET_BY_KEY = Object.fromEntries(ASSETS.map((a) => [a.key, a]));

export function getAsset(key) {
  return ASSET_BY_KEY[key] || null;
}

/** Can someone in `region` (ISO country) buy this asset? Data is shown to everyone. */
export function canBuy(asset, region) {
  if (!asset) return false;
  if (!region) return !asset.restricted; // unknown region: play safe
  return !(asset.restricted || []).includes(String(region).toUpperCase());
}

/** Jar to suggest when the chosen one can't be bought here. */
export function fallbackJar(key, region) {
  const a = getAsset(key);
  if (a && canBuy(a, region)) return a.key;
  return 'gold';
}
