import { ASSETS, getAsset } from './lib/assets.js';
import { SUPPORTED_FIAT, REGIONS, formatMoney, formatPct } from './lib/money.js';
import { summarize, januaryProgress } from './lib/jar.js';
import { el, ask, currencyName, regionName, convertWith } from './ui.js';
import { onboarding } from './onboarding.js';

const app = document.getElementById('app');
const settingsEl = document.getElementById('settings');
const ctx = { settings: await ask({ type: 'settings:get' }) };

function toast(text) {
  const t = el('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

const explorer = (sig, network) => `https://explorer.solana.com/tx/${sig}${network === 'mainnet' ? '' : '?cluster=devnet'}`;
const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return null; } };

function itemCard(s, display) {
  const asset = getAsset(s.jar);
  const real = !!s.signature;
  const changeCls = s.change >= 0 ? 'gain' : 'loss';
  const pic = s.image
    ? el('img', { class: 'pic', src: s.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: (e) => e.target.replaceWith(el('div', { class: 'mono', 'aria-hidden': 'true' }, (s.title || '?').trim()[0].toUpperCase())) })
    : el('div', { class: 'mono', 'aria-hidden': 'true' }, (s.title || '?').trim()[0].toUpperCase());
  return el('article', { class: `item${real ? ' real' : ''}` },
    pic,
    el('h3', {}, s.title),
    el('p', { class: 'when' }, `Skipped ${dateFmt.format(s.ts)}${host(s.url) ? ` on ${host(s.url)}` : ''}`),
    el('div', { class: 'money' },
      el('span', { class: 'then fig', 'aria-label': `was ${formatMoney(s.amount, s.currency)}` }, formatMoney(s.amount, s.currency)),
      el('span', { class: 'now fig' }, Number.isFinite(s.valueNow) ? formatMoney(s.valueNow, s.currency) : formatMoney(s.amount, s.currency))),
    el('div', { class: 'money' },
      el('span', { class: 'muted', style: 'font-size:12px' }, s.currency !== display ? `${s.currency}` : 'now'),
      Number.isFinite(s.change) ? el('span', { class: `chg ${changeCls}` }, formatPct(s.change)) : el('span', { class: 'chg muted' }, 'price unavailable')),
    el('div', { class: 'meta' },
      el('span', { class: 'chip' }, el('i', { style: `background:${asset?.color}` }), asset?.label || s.jar),
      real
        ? el('a', { href: explorer(s.signature, s.network), target: '_blank', rel: 'noopener' }, s.network === 'mainnet' ? 'Receipt on Solana' : 'Receipt on Solana devnet')
        : el('span', { class: 'muted' }, 'Practice'),
      el('button', {
        class: 'rm', 'aria-label': `Remove ${s.title}`,
        onclick: async () => {
          if (!confirm(`Remove "${s.title}" from your jar? ${real ? 'The onchain receipt stays on Solana.' : ''}`)) return;
          await ask({ type: 'jar:delete', id: s.id });
          render();
        },
      }, 'Remove')));
}

function january(skips) {
  const j = januaryProgress(skips);
  const cal = el('div', { class: 'cal', 'aria-hidden': 'true' });
  if (j.started) {
    const hits = new Set(skips.filter((s) => new Date(s.ts).getFullYear() === j.year && new Date(s.ts).getMonth() === 0).map((s) => new Date(s.ts).getDate()));
    for (let d = 1; d <= 31; d++) cal.append(el('i', { class: `${hits.has(d) ? 'hit' : ''}${d === j.today ? ' today' : ''}` }));
  }
  const text = j.started
    ? `No-Buy January: ${j.daysWithSkip} of ${j.today} days with a skip, ${j.skipped} thing${j.skipped === 1 ? '' : 's'} unbought.`
    : `No-Buy January ${j.year} starts in ${j.daysUntil} day${j.daysUntil === 1 ? '' : 's'}. Every skip in January fills a day.`;
  return el('div', { class: 'jan' }, el('p', {}, text), j.started ? cal : null);
}

async function shareCard(sum, display) {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  await document.fonts.ready;
  const F = (w, size, stretch = 'normal') => `${stretch} ${w} ${size}px 'Unbought Archivo', system-ui, sans-serif`;
  g.fillStyle = '#FFD83D'; g.fillRect(0, 0, 1200, 630);
  g.strokeStyle = '#1D2433'; g.lineWidth = 8; g.strokeRect(24, 24, 1152, 582);
  g.fillStyle = '#1D2433';
  g.font = F(800, 30); g.fillText('Unbought', 70, 100);
  g.font = F(800, 96, 'condensed');
  g.fillText(`I didn't buy ${sum.count} thing${sum.count === 1 ? '' : 's'}.`, 70, 230);
  g.font = F(700, 52);
  g.fillText(`They're worth ${formatMoney(sum.worth, display)} now.`, 70, 310);
  g.font = F(500, 30);
  const names = sum.items.slice(0, 4).map((s) => `· ${s.title.slice(0, 48)}`);
  names.forEach((n, i) => g.fillText(n, 70, 380 + i * 44));
  g.font = F(500, 22);
  g.fillText('Price data by CoinGecko · Past results don\'t predict future ones', 70, 570);
  const a = el('a', { href: c.toDataURL('image/png'), download: 'unbought-jar.png' });
  a.click();
}

async function render() {
  if (!ctx.settings.onboarded) {
    ctx.step ||= 1;
    ctx.draft ||= { currency: ctx.settings.currency, region: ctx.settings.region || '', jar: ctx.settings.jar, mode: ctx.settings.mode };
    const head = (t) => el('div', { class: 'head' }, el('img', { src: 'icons/icon32.png', alt: '' }), el('b', {}, 'Welcome to Unbought'), t ? el('span', { class: 'step' }, t) : null);
    const box = el('div', { class: 'welcome' }, el('main', {}, ...onboarding(ctx, head, render)));
    if (!ctx.step) { ctx.settings = await ask({ type: 'settings:get' }); return render(); }
    app.replaceChildren(box);
    settingsEl.replaceChildren();
    return;
  }
  const data = await ask({ type: 'jar:get' });
  const skips = data?.skips || [];
  const display = ctx.settings.currency;
  const toDisplay = convertWith(data?.prices || {}, display);
  const sum = summarize(skips, (s) => data?.prices?.[s.currency]?.[s.jar], toDisplay, Date.now(), new Date().getTimezoneOffset());
  if (!skips.length) {
    app.replaceChildren(el('section', { class: 'empty' },
      el('h1', {}, 'Nothing unbought yet.'),
      el('p', {}, 'Shop as you normally would. When a product or checkout page has a price, a yellow tag shows what that money could be instead. Press "Skip it, stack it" and it lands here.'),
      el('div', { class: 'actions' },
        el('a', { class: 'btn-primary', href: `${ctx.settings.serverUrl}/demo-shop`, target: '_blank' }, 'Try it on the demo shop')),
      january(skips)));
  } else {
    const practice = skips.filter((s) => s.mode === 'practice');
    const biggest = sum.items.reduce((b, s) => (toDisplay(s.amount, s.currency) > toDisplay(b.amount, b.currency) ? s : b), sum.items[0]);
    app.replaceChildren(
      el('section', { class: 'hero' },
        el('div', {},
          el('h1', {}, `You didn't buy ${sum.count} thing${sum.count === 1 ? '' : 's'}.`),
          el('p', { class: 'worth' },
            el('b', { class: 'fig' }, formatMoney(sum.skipped, display)), ' stayed yours. In your jars it\'s worth ',
            el('b', { class: 'fig' }, formatMoney(sum.worth, display)), ' today, ',
            el('b', { class: sum.change >= 0 ? 'gain' : 'loss' }, formatPct(sum.change)), ' since you skipped.',
            data.source === 'snapshot' ? ` (Offline: CoinGecko snapshot from ${dateFmt.format(new Date(data.snapshotDate))}.)` : '')),
        el('div', { class: 'facts' },
          el('div', { class: 'fact' }, el('span', {}, 'Skip streak'), el('b', { class: 'fig' }, `${sum.streak} day${sum.streak === 1 ? '' : 's'}`)),
          el('div', { class: 'fact' }, el('span', {}, 'Receipts on Solana'), el('b', { class: 'fig' }, String(sum.onchain))),
          el('div', { class: 'fact' }, el('span', {}, 'Practice skips'), el('b', { class: 'fig' }, String(practice.length))),
          el('div', { class: 'fact' }, el('span', {}, 'Biggest skip'), el('b', { class: 'fig' }, formatMoney(biggest.amount, biggest.currency))))),
      el('div', { class: 'actions' },
        practice.length ? el('button', {
          class: 'btn-primary',
          onclick: async () => {
            const r = await ask({ type: 'jar:make-real', ids: practice.map((s) => s.id) });
            if (r?.error) toast(r.error); else toast(`Opening the stack page for ${r.count} skip${r.count === 1 ? '' : 's'}…`);
          },
        }, `Make ${practice.length === 1 ? 'it' : 'them'} real`) : null,
        el('button', { class: 'btn-quiet', onclick: () => shareCard(sum, display) }, 'Save a share card')),
      january(skips),
      el('h2', {}, 'Things you didn\'t buy'),
      el('div', { class: 'shelf' }, sum.items.map((s) => itemCard(s, display))));
  }
  renderSettings();
}

function renderSettings() {
  const s = ctx.settings;
  const saved = el('span', { class: 'saved', role: 'status' });
  const save = async (patch) => {
    ctx.settings = await ask({ type: 'settings:set', patch });
    saved.textContent = 'Saved';
    setTimeout(() => { saved.textContent = ''; }, 1500);
  };
  const field = (label, control, hint) => el('div', {}, el('label', { class: 'field' }, label, control), hint ? el('p', { class: 'hint' }, hint) : null);
  settingsEl.replaceChildren(
    el('h2', { id: 'settings-h' }, 'Settings'),
    el('form', { onsubmit: (e) => e.preventDefault() },
      field('Your currency', el('select', { onchange: (e) => save({ currency: e.target.value }).then(render) },
        [...SUPPORTED_FIAT].sort().map((c) => el('option', { value: c, selected: c === s.currency }, `${c} · ${currencyName(c)}`)))),
      field('Country', el('select', { onchange: (e) => save({ region: e.target.value || null }) },
        el('option', { value: '' }, 'Rather not say'),
        REGIONS.map((r) => el('option', { value: r, selected: r === s.region }, regionName(r)))), 'Hides jars that aren\'t sold where you live.'),
      field('Default jar', el('select', { onchange: (e) => save({ jar: e.target.value }) },
        ASSETS.map((a) => el('option', { value: a.key, selected: a.key === s.jar }, a.label)))),
      field('Mode', el('select', { onchange: (e) => save({ mode: e.target.value }) },
        el('option', { value: 'practice', selected: s.mode === 'practice' }, 'Practice (no wallet)'),
        el('option', { value: 'real', selected: s.mode === 'real' }, 'For real (Solana wallet)'))),
      field('Compare with', el('select', { onchange: (e) => save({ span: Number(e.target.value) }) },
        [1, 3, 5].map((y) => el('option', { value: String(y), selected: y === s.span }, `${y} year${y === 1 ? '' : 's'} ago`))), 'The same span is used for every jar.'),
      field('Open the tag by itself', el('select', { onchange: (e) => save({ autoOpen: e.target.value }) },
        el('option', { value: 'checkout', selected: s.autoOpen === 'checkout' }, 'At checkout only'),
        el('option', { value: 'always', selected: s.autoOpen === 'always' }, 'On product pages too'))),
      field(`Hourly pay (${s.currency})`, el('input', {
        type: 'number', min: '0', step: 'any', value: s.hourlyWage ?? '', placeholder: 'Optional',
        onchange: (e) => save({ hourlyWage: Number(e.target.value) || null, wageCurrency: s.currency }),
      }), 'Shows prices as hours of your work. Stays in this browser.'),
      field('Unbought server', el('input', {
        type: 'url', value: s.serverUrl,
        onchange: (e) => { try { const u = new URL(e.target.value); if (/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) save({ serverUrl: u.origin }); else toast('Use a localhost address.'); } catch { toast('That is not a web address.'); } },
      }), 'Where npm start runs. Holds the API keys and the wallet page.'),
      el('div', { class: 'full' }, el('label', { class: 'field' },
        el('input', { type: 'checkbox', checked: s.paused, onchange: (e) => save({ paused: e.target.checked }) }), ' Pause Unbought on every site')),
      el('div', { class: 'full' }, saved)));
}

await render();
if (location.hash === '#settings') settingsEl.scrollIntoView();
