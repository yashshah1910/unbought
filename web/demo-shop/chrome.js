import { CURRENCIES, currentCurrency, setCurrency } from './products.js';

export function cart() {
  try { return JSON.parse(localStorage.getItem('demo-shop:cart') || '[]'); } catch { return []; }
}
export function saveCart(c) {
  try { localStorage.setItem('demo-shop:cart', JSON.stringify(c)); } catch { /* ignore */ }
}

export function header() {
  const ccy = currentCurrency();
  const n = cart().length;
  document.body.insertAdjacentHTML('afterbegin', `
    <div class="demo-note">Demo shop for <a href="/">Unbought</a>. Nothing here is for sale and no payment is taken.</div>
    <header class="top">
      <a class="name" href="/demo-shop">Kettle &amp; Co.</a>
      <nav>
        <a href="/demo-shop">Shop</a>
        <a href="/demo-shop/checkout">Basket (${n})</a>
        <label>Currency <select id="ccy">${CURRENCIES.map((c) => `<option${c === ccy ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
      </nav>
    </header>`);
  document.getElementById('ccy').addEventListener('change', (e) => {
    setCurrency(e.target.value);
    const u = new URL(location.href);
    u.searchParams.set('ccy', e.target.value);
    location.href = u.href;
  });
}
