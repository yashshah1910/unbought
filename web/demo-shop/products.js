// The demo shop's catalogue. A fictional store, so the demo never depends
// on a real shop's markup. Prices per currency are set by hand, not converted.
const svg = (body, bg) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${bg}"/>${body}</svg>`)}`;

export const PRODUCTS = [
  {
    id: 'earbuds',
    name: 'Halo Pro wireless earbuds',
    blurb: 'Noise cancelling, 30-hour case, the ones everyone on the bus has.',
    prices: { NGN: 45000, USD: 129, INR: 10999, EUR: 119, GBP: 99, BRL: 649 },
    image: svg('<rect x="150" y="150" width="100" height="70" rx="30" fill="#F7F7F5" stroke="#222" stroke-width="5"/><circle cx="160" cy="110" r="34" fill="#fff" stroke="#222" stroke-width="5"/><rect x="150" y="110" width="18" height="70" rx="9" fill="#fff" stroke="#222" stroke-width="5"/><circle cx="240" cy="110" r="34" fill="#fff" stroke="#222" stroke-width="5"/><rect x="232" y="110" width="18" height="70" rx="9" fill="#fff" stroke="#222" stroke-width="5"/>', '#CFE3F5'),
  },
  {
    id: 'runners',
    name: 'Stride 4 running shoes',
    blurb: 'Light, bouncy and in a colour you already own twice.',
    prices: { NGN: 78500, USD: 140, INR: 8999, EUR: 135, GBP: 120, BRL: 799 },
    image: svg('<path d="M70 200 C 90 120, 160 130, 190 150 L 250 175 C 300 185, 340 190, 340 215 L 340 230 L 70 230 Z" fill="#FF6B4A" stroke="#222" stroke-width="6" stroke-linejoin="round"/><rect x="70" y="222" width="270" height="18" rx="9" fill="#fff" stroke="#222" stroke-width="6"/><path d="M180 152 l18 -20 M205 162 l18 -20 M230 171 l18 -20" stroke="#222" stroke-width="5" stroke-linecap="round"/>', '#FFE9C7'),
  },
  {
    id: 'watch',
    name: 'Pulse 2 smart watch',
    blurb: 'Counts your steps, your sleep and the notifications you ignore.',
    prices: { NGN: 165000, USD: 249, INR: 19999, EUR: 239, GBP: 209, BRL: 1499 },
    image: svg('<rect x="170" y="30" width="60" height="240" rx="18" fill="#3B3F4A" stroke="#222" stroke-width="5"/><rect x="140" y="90" width="120" height="120" rx="30" fill="#1D2433" stroke="#222" stroke-width="6"/><circle cx="200" cy="150" r="34" fill="none" stroke="#7CF0B2" stroke-width="8" stroke-dasharray="150 70"/>', '#E3E0F7'),
  },
  {
    id: 'hoodie',
    name: 'Everyday heavyweight hoodie',
    blurb: 'Soft, oversized, the fourth grey one.',
    prices: { NGN: 28000, USD: 68, INR: 2499, EUR: 65, GBP: 55, BRL: 299 },
    image: svg('<path d="M130 70 Q200 30 270 70 L330 120 L305 165 L280 150 L280 255 L120 255 L120 150 L95 165 L70 120 Z" fill="#9AA5B1" stroke="#222" stroke-width="6" stroke-linejoin="round"/><path d="M165 70 Q200 120 235 70" fill="none" stroke="#222" stroke-width="6"/><rect x="160" y="190" width="80" height="40" rx="8" fill="none" stroke="#222" stroke-width="5"/>', '#E8F1E4'),
  },
];

export const CURRENCIES = ['NGN', 'USD', 'INR', 'EUR', 'GBP', 'BRL'];

export function money(amount, ccy) {
  return new Intl.NumberFormat('en', { style: 'currency', currency: ccy, currencyDisplay: 'narrowSymbol', maximumFractionDigits: amount >= 1000 ? 0 : 2 }).format(amount);
}

export function currentCurrency() {
  const q = new URLSearchParams(location.search).get('ccy');
  if (CURRENCIES.includes(q)) return q;
  try { const s = localStorage.getItem('demo-shop:ccy'); if (CURRENCIES.includes(s)) return s; } catch { /* ignore */ }
  return 'NGN';
}

export function setCurrency(ccy) {
  try { localStorage.setItem('demo-shop:ccy', ccy); } catch { /* ignore */ }
}
