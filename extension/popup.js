import { formatMoney, formatPct } from './lib/money.js';
import { summarize } from './lib/jar.js';
import { el, ask, convertWith } from './ui.js';
import { onboarding } from './onboarding.js';

const app = document.getElementById('app');
const ctx = { settings: await ask({ type: 'settings:get' }) };
ctx.step = ctx.settings.onboarded ? null : 1;
ctx.draft = { currency: ctx.settings.currency, region: ctx.settings.region || '', jar: ctx.settings.jar, mode: ctx.settings.mode };

function head(stepText) {
  return el('div', { class: 'head' },
    el('img', { src: 'icons/icon32.png', alt: '' }), el('b', {}, 'Unbought'),
    stepText ? el('span', { class: 'step' }, stepText) : null);
}

async function summary() {
  const { settings } = ctx;
  const parts = [head()];
  const data = await ask({ type: 'jar:get' });
  const skips = data?.skips || [];
  const display = settings.currency;
  const toDisplay = convertWith(data?.prices || {}, display);
  const sum = summarize(skips, (s) => data?.prices?.[s.currency]?.[s.jar], toDisplay, Date.now(), new Date().getTimezoneOffset());
  if (!skips.length) {
    parts.push(el('h1', {}, 'Your jar is empty.'),
      el('p', {}, 'Shop as usual. On a product or checkout page a yellow tag appears with what that money could be instead. Try it on the demo shop.'),
      el('a', { class: 'btn-primary', href: `${settings.serverUrl}/demo-shop`, target: '_blank' }, 'Open the demo shop'));
  } else {
    parts.push(el('p', { style: 'margin:0' }, `You didn't buy ${sum.count} thing${sum.count === 1 ? '' : 's'}. Today they're worth`),
      el('div', { class: 'total fig' }, formatMoney(sum.worth, display)),
      el('div', { class: 'stat' }, el('span', {}, 'Skipped'), el('b', { class: 'fig' }, formatMoney(sum.skipped, display))),
      el('div', { class: 'stat' }, el('span', {}, 'Change'), el('b', { class: `fig ${sum.change >= 0 ? 'gain' : 'loss'}` }, formatPct(sum.change))),
      el('div', { class: 'stat' }, el('span', {}, 'Streak'), el('b', { class: 'fig' }, `${sum.streak} day${sum.streak === 1 ? '' : 's'}`)),
      el('a', { class: 'btn-primary', href: 'jar.html', target: '_blank', style: 'margin-top:12px' }, 'Open my jar'));
  }
  let online = false;
  try { online = (await fetch(`${settings.serverUrl}/api/health`, { signal: AbortSignal.timeout(1500) })).ok; } catch { /* off */ }
  parts.push(el('p', { class: 'server' }, el('i', { class: `dot${online ? ' on' : ''}` }),
    online ? 'Unbought server running: live data and wallet page ready.' : 'Unbought server not running: live public data, no wallet page. Run npm start.'));
  parts.push(el('div', { class: 'foot' },
    el('span', {}, settings.mode === 'real' ? 'Mode: for real' : 'Mode: practice'),
    el('a', { href: 'https://www.coingecko.com/?utm_source=unbought&utm_medium=referral', target: '_blank', rel: 'noopener' }, 'Price data by CoinGecko'),
    el('a', { href: 'jar.html#settings', target: '_blank' }, 'Settings')));
  return parts;
}

async function render() {
  app.replaceChildren(...(ctx.step ? onboarding(ctx, head, render) : await summary()));
}
render();
