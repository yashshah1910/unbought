// Small DOM helpers shared by the popup and the jar page.
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'text') node.textContent = v;
    else if (k === 'selected' || k === 'checked' || k === 'disabled') node[k] = !!v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) node.append(kid);
  return node;
}

export const ask = (msg) => chrome.runtime.sendMessage(msg);

const names = { c: null, r: null };
export function currencyName(code) {
  try { names.c ||= new Intl.DisplayNames(undefined, { type: 'currency' }); return names.c.of(code); } catch { return code; }
}
export function regionName(code) {
  try { names.r ||= new Intl.DisplayNames(undefined, { type: 'region' }); return names.r.of(code); } catch { return code; }
}

/**
 * Convert between currencies with the USDC price in each (from CoinGecko):
 * prices[CCY].usd is how many CCY one dollar costs.
 */
export function convertWith(prices, display) {
  return (amount, from) => {
    if (from === display) return amount;
    const a = prices?.[from]?.usd;
    const b = prices?.[display]?.usd;
    if (!(a > 0) || !(b > 0)) return NaN;
    return (amount / a) * b;
  };
}
