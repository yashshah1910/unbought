// First-run questions, shown in the popup and on the welcome page.
import { ASSETS, canBuy } from './lib/assets.js';
import { SUPPORTED_FIAT, REGIONS } from './lib/money.js';
import { el, ask, currencyName, regionName } from './ui.js';

function choice({ checked, disabled, onPick, title, text, color }) {
  return el('button', {
    class: 'choice', role: 'radio', 'aria-checked': String(!!checked), disabled,
    onclick: onPick,
  }, el('i', { class: 'swatch', style: `background:${color || 'transparent'}` }), el('div', {}, el('b', {}, title), el('span', {}, text)));
}

export function onboarding(ctx, head, render) {
  const { draft } = ctx;
  const step = ctx.step;
  const parts = [head(`Step ${step} of 3`)];
  if (step === 1) {
    parts.push(el('h1', {}, 'Which money do you think in?'),
      el('p', {}, 'Prices are shown in this currency, using its own history, so a falling currency shows up in the numbers.'),
      el('label', { class: 'field', for: 'ccy' }, 'Currency'),
      el('select', { id: 'ccy', onchange: (e) => { draft.currency = e.target.value; } },
        [...SUPPORTED_FIAT].sort().map((c) => el('option', { value: c, selected: c === draft.currency }, `${c} · ${currencyName(c)}`))),
      el('label', { class: 'field', for: 'region' }, 'Country'),
      el('select', { id: 'region', onchange: (e) => { draft.region = e.target.value; } },
        el('option', { value: '' }, 'Rather not say'),
        REGIONS.map((r) => el('option', { value: r, selected: r === draft.region }, regionName(r)))),
      el('p', { class: 'muted', style: 'font-size:12px;margin-top:8px' }, 'Only used to hide jars that aren\'t sold where you live. It stays in your browser.'),
      el('button', { class: 'btn-primary', onclick: () => { ctx.step = 2; render(); } }, 'Next'));
  } else if (step === 2) {
    parts.push(el('h1', {}, 'Where should skipped money go?'),
      el('p', {}, 'You can change this on every skip.'),
      el('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Default jar' },
        ASSETS.map((a) => {
          const ok = canBuy(a, draft.region || null);
          return choice({
            checked: draft.jar === a.key, disabled: !ok, color: a.color, title: a.label,
            text: ok ? a.blurb : `Not offered in ${draft.region ? regionName(draft.region) : 'every country'}, so it's off`,
            onPick: () => { draft.jar = a.key; render(); },
          });
        })),
      el('button', { class: 'btn-primary', onclick: () => { ctx.step = 3; render(); } }, 'Next'));
  } else {
    parts.push(el('h1', {}, 'Practice first, or for real?'),
      el('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Mode' },
        choice({ checked: draft.mode === 'practice', title: 'Practice', text: 'Skips are saved at real prices. No wallet, no money moves. You can make them real later.', onPick: () => { draft.mode = 'practice'; render(); } }),
        choice({ checked: draft.mode === 'real', title: 'For real', text: 'Each skip opens a page where your Solana wallet (Phantom, Solflare or Backpack) signs it.', onPick: () => { draft.mode = 'real'; render(); } })),
      el('button', {
        class: 'btn-primary',
        onclick: async () => {
          if (!canBuy(ASSETS.find((a) => a.key === draft.jar), draft.region || null)) draft.jar = 'gold';
          ctx.settings = await ask({ type: 'settings:set', patch: { ...draft, region: draft.region || null, onboarded: true } });
          ctx.step = null;
          render();
        },
      }, 'Start'));
  }
  return parts;
}

