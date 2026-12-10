// Fair-price check before you sign: is the swap's price close to
// CoinGecko's price for the same token? Tokenized stocks can carry a
// weekend or thin-pool markup, and a newcomer can't see that in a route.

export const FAIR_LIMIT = 0.01;   // up to 1% over CoinGecko: fair
export const HIGH_LIMIT = 0.025;  // over 2.5%: we suggest waiting or another jar

/**
 * @param {{usdIn:number, outAmount:string|number, decimals:number, refPriceUsd:number}} q
 * @returns {{tokensOut:number, effectivePrice:number, premium:number, verdict:'fair'|'markup'|'high'}|null}
 */
export function fairPrice({ usdIn, outAmount, decimals, refPriceUsd }) {
  const tokensOut = Number(outAmount) / 10 ** decimals;
  if (!(usdIn > 0) || !(tokensOut > 0) || !(refPriceUsd > 0)) return null;
  const effectivePrice = usdIn / tokensOut;
  const premium = effectivePrice / refPriceUsd - 1;
  const verdict = premium <= FAIR_LIMIT ? 'fair' : premium <= HIGH_LIMIT ? 'markup' : 'high';
  return { tokensOut, effectivePrice, premium, verdict };
}

export function fairLabel(r) {
  if (!r) return 'Price check unavailable';
  const pct = `${Math.abs(r.premium * 100).toFixed(1)}%`;
  if (r.verdict === 'fair') return r.premium < 0 ? `Fair price: ${pct} under CoinGecko` : `Fair price: ${pct} over CoinGecko`;
  if (r.verdict === 'markup') return `Small markup: ${pct} over CoinGecko`;
  return `High markup: ${pct} over CoinGecko. Consider waiting or another jar`;
}
