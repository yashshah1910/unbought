// The sticker: a yellow price tag that swings in next to the checkout.
// Lives in a closed shadow root so the shop's CSS can't touch it (and ours
// can't touch the shop).
import { formatMoney, formatPct } from './lib/money.js';
import { ASSETS, canBuy } from './lib/assets.js';
import { hoursOfWork, formatHours } from './lib/whatif.js';

const CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483646;
  font-family: 'Unbought Archivo', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: #1D2433; font-size: 14px; line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}
.fig { font-stretch: 72%; font-weight: 700; font-variant-numeric: tabular-nums lining-nums; }
button { font: inherit; color: inherit; cursor: pointer; }
:focus-visible { outline: 3px solid #2F6FDE; outline-offset: 2px; }

/* The tag hangs from a string at its top centre. */
.tag {
  position: relative; width: 324px; max-width: calc(100vw - 32px);
  background: #FFD83D; border: 2px solid #1D2433; border-radius: 14px 14px 18px 18px;
  padding: 26px 18px 14px; box-shadow: 0 10px 0 -4px rgba(29,36,51,.18), 0 18px 40px rgba(29,36,51,.22);
  transform-origin: 50% -40px;
}
.tag::before { /* punched hole */
  content: ''; position: absolute; top: 9px; left: 50%; width: 12px; height: 12px; margin-left: -6px;
  border-radius: 50%; background: #fff; border: 2px solid #1D2433;
}
.string { position: absolute; left: 50%; top: -42px; width: 2px; height: 50px; margin-left: -1px; background: #1D2433; opacity: .55; }
.swing { animation: swing 900ms cubic-bezier(.2,.7,.3,1) both; }
@keyframes swing {
  0% { transform: translateY(-24px) rotate(-16deg); opacity: 0; }
  35% { transform: translateY(0) rotate(8deg); opacity: 1; }
  60% { transform: rotate(-4deg); }
  80% { transform: rotate(1.5deg); }
  100% { transform: rotate(0); }
}
@media (prefers-reduced-motion: reduce) { .swing { animation: none; } }

.close { position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border: 0; background: none; border-radius: 50%; font-size: 18px; line-height: 1; }
.close:hover { background: rgba(29,36,51,.1); }
.brand { position: absolute; top: 8px; left: 14px; font-weight: 800; font-size: 11px; letter-spacing: .02em; opacity: .75; }

.price { font-size: 44px; line-height: 1; margin: 6px 0 2px; letter-spacing: -.02em; }
.price-row { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.edit { border: 0; background: none; padding: 0; text-decoration: underline; text-underline-offset: 3px; font-size: 12px; opacity: .75; }
.lead { font-size: 17px; font-weight: 750; margin: 2px 0 10px; }
.sub { margin: 0 0 6px; font-size: 13px; }

.spans { display: inline-flex; gap: 2px; background: rgba(29,36,51,.1); border-radius: 999px; padding: 2px; margin-left: 4px; vertical-align: middle; }
.spans button { border: 0; background: none; border-radius: 999px; padding: 2px 9px; font-size: 12px; font-weight: 700; }
.spans button[aria-pressed="true"] { background: #1D2433; color: #FFD83D; }

.rows { list-style: none; margin: 0 0 10px; padding: 8px 0 0; border-top: 2px dashed rgba(29,36,51,.35); }
.rows li { display: grid; grid-template-columns: 1fr auto auto; align-items: baseline; gap: 10px; padding: 3px 0; }
.rows .name { font-weight: 600; }
.rows .val { font-size: 20px; }
.rows .chg { font-size: 12px; min-width: 52px; text-align: right; font-weight: 700; }
.rows .gain { color: #11613A; }
.rows .loss { color: #A3311F; }
.rows .note { grid-column: 1 / -1; font-size: 11px; opacity: .7; margin-top: -3px; }
.rows .cash { opacity: .75; }
.rows li.mine .name::after { content: ' (your jar)'; font-weight: 400; font-size: 11px; }

.hours { font-size: 13px; margin: 0 0 10px; }
.jars { display: flex; gap: 4px; flex-wrap: wrap; margin: 0 0 10px; }
.jars button { border: 2px solid #1D2433; background: transparent; border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: 700; }
.jars button[aria-pressed="true"] { background: #1D2433; color: #FFD83D; }
.jars button[disabled] { opacity: .4; cursor: not-allowed; text-decoration: line-through; }

.actions { display: flex; align-items: center; gap: 12px; }
.primary {
  flex: 1; border: 2px solid #1D2433; background: #1D2433; color: #FFD83D; font-weight: 800; font-size: 15px;
  padding: 11px 14px; border-radius: 999px; box-shadow: 0 3px 0 rgba(29,36,51,.35);
}
.primary:active { transform: translateY(2px); box-shadow: none; }
.secondary { border: 0; background: none; text-decoration: underline; text-underline-offset: 3px; font-weight: 600; padding: 8px 4px; }
.foot { margin-top: 10px; font-size: 11px; opacity: .8; display: flex; justify-content: space-between; gap: 8px; }
.foot a { color: inherit; }
.mode { font-size: 11px; margin: 6px 0 0; opacity: .8; }

.peek {
  display: flex; align-items: center; gap: 10px; border: 2px solid #1D2433; background: #FFD83D; color: #1D2433;
  border-radius: 999px 14px 14px 999px; padding: 8px 14px 8px 10px; box-shadow: 0 8px 24px rgba(29,36,51,.25);
  font-size: 13px; text-align: left; max-width: calc(100vw - 32px);
}
.peek .dot { width: 12px; height: 12px; border-radius: 50%; background: #fff; border: 2px solid #1D2433; flex: none; }
.peek b { font-size: 16px; }

.editbox { display: flex; gap: 6px; margin: 6px 0 10px; }
.editbox input { width: 100%; font: inherit; font-size: 18px; padding: 6px 8px; border: 2px solid #1D2433; border-radius: 8px; background: #fff; color: #1D2433; }
.editbox input.ccy { width: 70px; text-transform: uppercase; }
.editbox button { border: 2px solid #1D2433; background: #1D2433; color: #FFD83D; border-radius: 8px; padding: 0 12px; font-weight: 700; }

.done .big { font-size: 22px; font-weight: 800; margin: 6px 0; line-height: 1.15; }
.coin { width: 46px; height: 46px; border-radius: 50%; background: #E9B949; border: 2px solid #1D2433; display: grid; place-items: center; font-weight: 900; margin: 4px 0 6px; animation: drop 600ms cubic-bezier(.3,1.4,.5,1) both; }
@keyframes drop { from { transform: translateY(-30px); opacity: 0; } to { transform: none; opacity: 1; } }
.err { font-size: 13px; margin: 6px 0 10px; }
.skeleton { height: 18px; border-radius: 6px; background: rgba(29,36,51,.12); margin: 8px 0; }
@media (max-width: 420px) { .wrap { right: 8px; bottom: 8px; left: 8px; } .tag { width: auto; } }
`;

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

let fontsLoaded = false;
function loadFonts(assetUrl) {
  if (fontsLoaded || !document.fonts) return;
  fontsLoaded = true;
  const ranges = {
    'brand/archivo-latin.woff2': 'U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122, U+2212',
    'brand/archivo-latin-ext.woff2': 'U+0100-02BA, U+20A0-20AB, U+20AD-20C4',
  };
  for (const [file, unicodeRange] of Object.entries(ranges)) {
    try {
      const f = new FontFace('Unbought Archivo', `url(${assetUrl(file)})`, { weight: '100 900', stretch: '62% 125%', unicodeRange });
      document.fonts.add(f);
      f.load().catch(() => {});
    } catch { /* page CSP may block it: system font is fine */ }
  }
}

const SPAN_LABEL = { 1: '1y', 3: '3y', 5: '5y' };

export function mountSticker({ ask, assetUrl }) {
  loadFonts(assetUrl);
  const host = h('unbought-tag');
  const root = host.attachShadow({ mode: 'closed' });
  root.append(h('style', { text: CSS }));
  const wrap = h('div', { class: 'wrap', role: 'region', 'aria-label': 'Unbought' });
  root.append(wrap);
  document.documentElement.append(host);

  const state = { found: null, settings: null, cmp: null, span: 5, jar: 'gold', view: 'peek', error: null, editing: false, busy: false, done: null, swung: false };

  async function load() {
    state.cmp = null;
    state.error = null;
    render();
    const r = await ask({ type: 'compare', amount: state.found.amount, currency: state.found.currency });
    if (!r || r.error) {
      state.error = r?.error || 'Unbought could not reach its price data.';
    } else {
      state.cmp = r;
      const spans = Object.keys(r.horizons).map(Number);
      if (!spans.includes(state.span)) state.span = Math.max(...spans);
    }
    render();
  }

  function rowsFor() {
    const hz = state.cmp?.horizons?.[state.span];
    if (!hz) return [];
    const rows = hz.rows.slice();
    rows.sort((a, b) => (a.key === state.jar ? -1 : b.key === state.jar ? 1 : 0));
    return rows;
  }

  const fmt = (n) => formatMoney(n, state.cmp?.currency || state.found.currency);

  function priceBlock() {
    const f = state.found;
    if (state.editing) {
      const amt = h('input', { type: 'number', min: '0', step: 'any', value: String(f.amount), 'aria-label': 'Price' });
      const ccy = h('input', { class: 'ccy', value: f.currency, maxlength: '3', 'aria-label': 'Currency code' });
      const save = () => {
        const a = Number(amt.value);
        const c = String(ccy.value || '').toUpperCase();
        if (a > 0 && /^[A-Z]{3}$/.test(c)) { state.found = { ...f, amount: a, currency: c, source: 'edited' }; state.editing = false; load(); }
      };
      amt.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
      queueMicrotask(() => amt.focus());
      return h('div', { class: 'editbox' }, amt, ccy, h('button', { onclick: save }, 'Use'));
    }
    return h('div', { class: 'price-row' },
      h('div', { class: 'price fig', 'aria-label': `Price ${formatMoney(f.amount, f.currency)}` }, formatMoney(f.amount, f.currency)),
      h('button', { class: 'edit', onclick: () => { state.editing = true; render(); } }, 'Not the right price?'));
  }

  function spanChips() {
    const spans = Object.keys(state.cmp?.horizons || {}).map(Number);
    if (spans.length < 2) return h('span', {}, ` ${spans[0] || 1} year ago`);
    return h('span', { class: 'spans', role: 'group', 'aria-label': 'How long ago' },
      spans.map((s) => h('button', { 'aria-pressed': String(s === state.span), onclick: () => { state.span = s; render(); } }, SPAN_LABEL[s])));
  }

  function openView() {
    const f = state.found;
    const kids = [h('div', { class: 'string', 'aria-hidden': 'true' }),
      h('div', { class: 'brand' }, 'Unbought'),
      h('button', { class: 'close', 'aria-label': 'Hide for now', onclick: () => { state.view = 'peek'; render(); } }, '×'),
      priceBlock()];

    if (state.error) {
      kids.push(h('p', { class: 'err' }, `${state.error} The sticker will try again on the next page.`));
      return kids;
    }
    if (!state.cmp) {
      kids.push(h('div', { class: 'lead' }, 'Skip it and it stays yours.'), h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' }), h('div', { class: 'skeleton' }));
      return kids;
    }
    const c = state.cmp;
    kids.push(h('div', { class: 'lead' }, `Skip it, and ${fmt(c.amount)} stays yours.`));
    if (c.convertedFrom) kids.push(h('p', { class: 'sub' }, `Shown in ${c.currency}: CoinGecko has no price history in ${c.convertedFrom.currency}.`));
    kids.push(h('p', { class: 'sub' }, 'Put away', spanChips(), state.cmp.horizons[state.span] && Object.keys(c.horizons).length > 1 ? ' ago, it would be worth:' : ', it would be worth:'));

    const list = h('ul', { class: 'rows' });
    for (const r of rowsFor()) {
      const asset = ASSETS.find((a) => a.key === r.key);
      const cls = r.change >= 0 ? 'gain' : 'loss';
      list.append(h('li', { class: r.key === state.jar ? 'mine' : '' },
        h('span', { class: 'name' }, asset?.label || r.key),
        h('span', { class: 'val fig' }, fmt(r.value)),
        h('span', { class: `chg ${cls}` }, formatPct(r.ratio - 1)),
        r.partial ? h('span', { class: 'note' }, `Token history starts ${new Date(r.fromTs).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`) : null));
    }
    list.append(h('li', { class: 'cash' }, h('span', { class: 'name' }, `Kept as ${c.currency} cash`), h('span', { class: 'val fig' }, fmt(c.amount)), h('span', { class: 'chg' }, '')));
    kids.push(list);

    const hrs = hoursOfWork(f.amount, state.settings.hourlyWage && state.settings.wageCurrency === f.currency ? state.settings.hourlyWage : 0);
    if (hrs) kids.push(h('p', { class: 'hours' }, `That's ${formatHours(hrs)} of your work.`));

    const region = state.settings.region;
    kids.push(h('div', { class: 'jars', role: 'group', 'aria-label': 'Stack it in' },
      ASSETS.map((a) => {
        const ok = canBuy(a, region);
        return h('button', {
          'aria-pressed': String(a.key === state.jar), disabled: !ok,
          title: ok ? a.blurb : `${a.label} tokens aren't offered in your country`,
          onclick: () => { state.jar = a.key; render(); },
        }, a.label);
      })));

    const real = state.settings.mode === 'real';
    kids.push(h('div', { class: 'actions' },
      h('button', { class: 'primary', disabled: state.busy, onclick: skip }, state.busy ? 'Saving…' : 'Skip it, stack it'),
      h('button', { class: 'secondary', onclick: notNow }, 'Not now')));
    kids.push(h('p', { class: 'mode' }, real
      ? `Opens the stack page to put ${formatMoney(c.usd, 'USD')} into ${ASSETS.find((a) => a.key === state.jar)?.label} with your wallet.`
      : 'Practice mode: saves the skip to your jar at today\'s price. No wallet needed.'));
    kids.push(h('div', { class: 'foot' },
      h('span', {}, 'Past results don\'t predict future ones.'),
      h('a', { href: 'https://www.coingecko.com/?utm_source=unbought&utm_medium=referral', target: '_blank', rel: 'noopener' },
        c.source === 'snapshot' ? `CoinGecko snapshot, ${new Date(c.snapshotDate).toLocaleDateString()}` : 'Price data by CoinGecko')));
    return kids;
  }

  function doneView() {
    const d = state.done;
    return [
      h('div', { class: 'string', 'aria-hidden': 'true' }),
      h('div', { class: 'brand' }, 'Unbought'),
      h('button', { class: 'close', 'aria-label': 'Close', onclick: () => { state.view = 'gone'; render(); } }, '×'),
      h('div', { class: 'done' },
        h('div', { class: 'coin', 'aria-hidden': 'true' }, '¢'),
        h('div', { class: 'big' }, d.message),
        h('p', { class: 'sub' }, d.detail),
        h('div', { class: 'actions' },
          h('button', { class: 'primary', onclick: () => ask({ type: 'open:jar' }) }, 'Open my jar'),
          h('button', { class: 'secondary', onclick: () => { state.view = 'gone'; render(); } }, 'Close'))),
    ];
  }

  function peekView() {
    const f = state.found;
    let line = 'What else could this be?';
    const hz = state.cmp?.horizons?.[state.span];
    const mine = hz?.rows.find((r) => r.key === state.jar) || hz?.rows[0];
    if (mine) line = `${fmt(mine.value)} in ${ASSETS.find((a) => a.key === mine.key)?.label.toLowerCase()} if put away ${state.span}y ago`;
    return [h('button', {
      class: 'peek', 'aria-label': `Unbought: ${formatMoney(f.amount, f.currency)}. Open`,
      onclick: () => { state.view = 'open'; render(); },
    }, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('span', {}, h('b', { class: 'fig' }, formatMoney(f.amount, f.currency)), h('br'), line))];
  }

  function render() {
    wrap.replaceChildren();
    if (!state.found || state.view === 'gone') return;
    if (state.view === 'peek') { wrap.append(...peekView()); return; }
    const tag = h('div', { class: `tag${state.swung ? '' : ' swing'}` });
    state.swung = true;
    tag.append(...(state.view === 'done' ? doneView() : openView()));
    wrap.append(tag);
  }

  async function skip() {
    if (!state.cmp || state.busy) return;
    state.busy = true;
    render();
    const r = await ask({
      type: 'skip',
      jar: state.jar,
      item: { title: state.found.title || document.title, image: state.found.image, url: location.origin + location.pathname, kind: state.found.kind },
      comparison: { amount: state.cmp.amount, currency: state.cmp.currency, usd: state.cmp.usd, priceNow: state.cmp.pricesNow[state.jar] },
    });
    state.busy = false;
    if (!r || r.error) { state.error = r?.error || 'Could not save the skip.'; render(); return; }
    if (r.opened) { state.view = 'peek'; render(); return; }
    state.done = r.done;
    state.view = 'done';
    state.swung = false;
    render();
  }

  function notNow() {
    ask({ type: 'not-now', host: location.hostname });
    state.view = 'gone';
    render();
  }

  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.view === 'open') { state.view = 'peek'; render(); } });

  return {
    show(found, settings) {
      state.found = found;
      state.settings = settings;
      state.jar = canBuy(ASSETS.find((a) => a.key === settings.jar), settings.region) ? settings.jar : 'gold';
      state.span = settings.span || 5;
      // Open by itself at checkout; on product pages wait to be asked.
      state.view = found.kind === 'checkout' || settings.autoOpen === 'always' ? 'open' : 'peek';
      state.swung = false;
      state.editing = false;
      load();
    },
    hide() { state.view = 'gone'; render(); },
  };
}
