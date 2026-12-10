// The stack page: where a skip becomes a signed Solana transaction.
// Wallets don't inject into extension pages, so this runs on the local
// Unbought server (http://localhost:8787/stack) and reports back to the
// extension through its content script.
import { ASSETS, getAsset, canBuy } from '/lib/assets.js';
import { formatMoney } from '/lib/money.js';
import { fairLabel } from '/lib/fair.js';
import { itemHash } from '/lib/receipt.js';

const { VersionedTransaction, Keypair } = window.solanaWeb3;
const app = document.getElementById('app');
const netEl = document.getElementById('net');

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'disabled') node[k] = !!v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) node.append(kid);
  return node;
}

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function readDraft() {
  const m = location.hash.match(/[#&]d=([^&]+)/);
  if (!m) return null;
  try {
    const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch { return null; }
}

const short = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '');
const explorer = (sig, network) => `https://explorer.solana.com/tx/${sig}${network === 'mainnet' ? '' : '?cluster=devnet'}`;

// ---- Wallets: Phantom, Solflare, Backpack, or a devnet-only test wallet.
function detectWallets() {
  const out = [];
  const phantom = window.phantom?.solana;
  if (phantom?.isPhantom) out.push({ id: 'phantom', name: 'Phantom', provider: phantom });
  if (window.solflare?.isSolflare) out.push({ id: 'solflare', name: 'Solflare', provider: window.solflare });
  const backpack = window.backpack?.solana || (window.backpack?.isBackpack ? window.backpack : null);
  if (backpack) out.push({ id: 'backpack', name: 'Backpack', provider: backpack });
  return out;
}

function testWallet() {
  let secret = null;
  try { secret = JSON.parse(localStorage.getItem('unbought:test-wallet') || 'null'); } catch { /* fresh */ }
  const kp = secret ? Keypair.fromSecretKey(Uint8Array.from(secret)) : Keypair.generate();
  if (!secret) { try { localStorage.setItem('unbought:test-wallet', JSON.stringify([...kp.secretKey])); } catch { /* private window */ } }
  return { id: 'test', name: 'Test wallet', keypair: kp, address: kp.publicKey.toBase58(), devnetOnly: true };
}

async function connect(w) {
  if (w.keypair) return w;
  const p = w.provider;
  const r = await p.connect();
  const pk = r?.publicKey || p.publicKey;
  if (!pk) throw new Error(`${w.name} did not share an address.`);
  return { ...w, address: pk.toBase58 ? pk.toBase58() : String(pk) };
}

async function sign(w, tx) {
  if (w.keypair) { tx.sign([w.keypair]); return tx; }
  return w.provider.signTransaction(tx);
}

const toB64 = (tx) => btoa(String.fromCharCode(...tx.serialize()));
const fromB64 = (b64) => VersionedTransaction.deserialize(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

function friendly(e) {
  const m = String(e?.message || e);
  if (/User rejected|rejected the request|cancel/i.test(m)) return 'You cancelled in the wallet. Nothing was sent.';
  if (/no record of a prior credit|insufficient (funds|lamports)|may not be used to pay transaction fees|0x1\b/i.test(m)) {
    return state.network === 'devnet'
      ? 'This wallet has no devnet SOL for the fee. Get free devnet SOL at faucet.solana.com, or ask whoever runs this server to fund its devnet sponsor (npm run devnet:sponsor).'
      : 'Not enough USDC or SOL in this wallet for the swap and its fee.';
  }
  if (/blockhash/i.test(m)) return 'The transaction expired before it was sent. Try again.';
  return m;
}

// ---- State
const state = {
  draft: readDraft(),
  health: null,
  cmp: null,
  jar: 'gold',
  fair: null,
  fairError: null,
  network: 'devnet',
  wallets: [],
  wallet: null,
  steps: null,
  error: null,
  result: null,
  sim: null,
  extension: false,
  manual: { amount: '', currency: 'USD' },
};

window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin) return;
  if (e.data?.type === 'unbought:present') { state.extension = true; }
  if (e.data?.type === 'unbought:receipt-saved' && state.result) { state.result.saved = e.data.ok; render(); }
});
window.postMessage({ type: 'unbought:hello' }, location.origin);

async function loadComparison() {
  const d = state.draft;
  state.cmp = await api(`/api/compare?amount=${d.amount}&currency=${d.currency}`);
}

async function loadFair() {
  state.fair = null;
  state.fairError = null;
  render();
  const usd = state.cmp?.usd ?? state.draft.usd;
  try {
    state.fair = await api(`/api/fair?jar=${state.jar}&usd=${usd.toFixed(2)}`);
  } catch (e) {
    state.fairError = e.message;
  }
  render();
}

function header() {
  const d = state.draft;
  const asset = getAsset(state.jar);
  const usd = state.cmp?.usd ?? d.usd;
  const pic = d.image
    ? el('img', { src: d.image, alt: '', referrerpolicy: 'no-referrer' })
    : el('div', { class: 'mono', 'aria-hidden': 'true' }, (d.title || '?').trim()[0].toUpperCase());
  return el('div', { class: 'ticket-top' }, pic, el('div', {},
    el('p', { class: 'instead' }, d.convert ? 'Making practice skips real' : 'Instead of buying'),
    el('p', { class: 'was' }, `${d.title} · ${formatMoney(d.amount, d.currency)}`),
    el('h1', {}, `Put ${formatMoney(usd, 'USD')} into ${asset.label}`)));
}

function jarSection() {
  const region = state.draft.region || null;
  return el('div', { class: 'section' },
    el('h2', {}, 'Jar'),
    el('div', { class: 'jars', role: 'group', 'aria-label': 'Jar' }, ASSETS.map((a) => {
      const ok = canBuy(a, region) && !(a.noSwap && state.network === 'mainnet');
      return el('button', {
        'aria-pressed': String(a.key === state.jar), disabled: !ok || !!state.draft.convert || !!state.steps,
        title: !canBuy(a, region) ? `${a.label} tokens aren't offered in your country` : a.blurb,
        onclick: () => { state.jar = a.key; loadFair(); },
      }, a.label);
    })),
    el('p', { class: 'hint' }, getAsset(state.jar).blurb));
}

function fairSection() {
  const f = state.fair;
  let body;
  if (state.fairError) {
    body = el('div', { class: 'fair' }, el('span', { class: 'badge wait' }, '?'), el('div', {}, el('b', {}, 'Price check unavailable'), el('span', { class: 'hint' }, state.fairError)));
  } else if (!f) {
    body = el('div', { class: 'fair' }, el('span', { class: 'badge wait' }, '…'), el('div', {}, el('b', {}, 'Checking the price against CoinGecko…')));
  } else if (f.noSwap) {
    body = el('div', { class: 'fair' }, el('span', { class: 'badge fair' }, '✓'), el('div', {}, el('b', {}, 'Dollars stay as USDC'), el('span', { class: 'hint' }, 'No swap and no price risk. The receipt is still recorded on Solana.')));
  } else {
    const t = f.token;
    body = el('div', { class: 'fair' },
      el('span', { class: `badge ${f.verdict}`, 'aria-hidden': 'true' }, f.verdict === 'fair' ? '✓' : '!'),
      el('div', {},
        el('b', {}, fairLabel(f)),
        el('dl', { class: 'facts' },
          el('dt', {}, 'You get'), el('dd', {}, `${f.tokensOut.toPrecision(4)} ${(t.symbol || '').toUpperCase() || 'tokens'}`),
          el('dt', {}, 'Swap price'), el('dd', {}, formatMoney(f.effectivePrice, 'USD')),
          el('dt', {}, 'CoinGecko price'), el('dd', {}, `${formatMoney(f.reference.ref, 'USD')}${f.reference.onchain ? ` (onchain ${formatMoney(f.reference.onchain, 'USD')})` : ''}`),
          el('dt', {}, 'Route'), el('dd', {}, `Jupiter via ${f.quote.route.join(', ') || 'best route'}`),
          el('dt', {}, 'Token'), el('dd', {}, t.issuer ? `${t.issuer}, verified by CoinGecko` : 'Pinned token', ' ', el('code', {}, short(t.mint))))));
  }
  return el('div', { class: 'section' }, el('h2', {}, 'Is this a fair price?'), body);
}

function networkSection() {
  const mainnetOn = state.health?.mainnet === 'enabled';
  const opt = (value, title, text) => el('label', {},
    el('input', { type: 'radio', name: 'net', value, checked: state.network === value, disabled: !!state.steps,
      onchange: () => { state.network = value; if (value === 'mainnet' && getAsset(state.jar).noSwap) state.jar = 'gold'; render(); loadFair(); } }),
    el('div', {}, el('b', {}, title), el('span', {}, text)));
  return el('div', { class: 'section' },
    el('h2', {}, 'Where'),
    el('div', { class: 'nets' },
      opt('devnet', 'Solana devnet (test network)', 'Records your skip receipt onchain with test SOL. No real money moves. Jupiter does not run on devnet, so there is no swap.'),
      opt('mainnet', mainnetOn ? 'Solana mainnet (real money)' : 'Solana mainnet, dry run',
        mainnetOn ? 'Swaps your USDC for the jar token through Jupiter, with the receipt in the same transaction.'
          : 'Builds the real Jupiter swap with your receipt and simulates it on mainnet. Nothing is signed or sent.')));
}

function walletSection() {
  const ws = state.wallets.filter((w) => !(w.devnetOnly && state.network === 'mainnet' && state.health?.mainnet === 'enabled'));
  return el('div', { class: 'section' },
    el('h2', {}, 'Wallet'),
    el('div', { class: 'wallets' }, ws.map((w) => el('button', {
      class: state.wallet?.id === w.id ? 'on' : '', disabled: !!state.steps,
      onclick: async () => {
        state.error = null;
        try { state.wallet = await connect(w); } catch (e) { state.error = friendly(e); }
        render();
      },
    }, w.name))),
    state.wallet
      ? el('p', { class: 'connected' }, `Connected: ${state.wallet.name} `, el('code', {}, short(state.wallet.address)),
        state.wallet.devnetOnly ? ' (devnet only, kept in this browser)' : '')
      : el('p', { class: 'hint' }, state.wallets.length > 1
        ? 'No Solana wallet? The test wallet works on devnet with no setup.'
        : 'No wallet extension found. The test wallet works on devnet with no setup; for mainnet, install Phantom, Solflare or Backpack.'));
}

const STEP_TEXT = {
  devnet: ['Building the receipt', 'Waiting for your signature', 'Sending to Solana devnet', 'Confirmed on Solana'],
  mainnet: ['Building the swap with Jupiter', 'Waiting for your signature', 'Sending to Solana', 'Confirmed on Solana'],
  dry: ['Building the swap with Jupiter', 'Simulating on mainnet'],
};

function goSection() {
  const dry = state.network === 'mainnet' && state.health?.mainnet !== 'enabled';
  const canGo = state.wallet && !state.steps && (state.network === 'devnet' || dry || state.fair);
  const label = dry ? 'Run the dry run' : state.network === 'devnet' ? 'Sign the skip receipt' : `Confirm in ${state.wallet?.name || 'wallet'}`;
  return el('div', { class: 'go' },
    el('button', { class: 'btn-primary', disabled: !canGo, onclick: go }, state.wallet ? label : 'Connect a wallet first'),
    state.steps ? el('ol', { class: 'steps' }, state.steps.map((s) => el('li', { class: s.status }, s.text))) : null,
    state.error ? el('p', { class: 'error', role: 'alert' }, state.error) : null,
    state.sim ? simBox() : null);
}

function simBox() {
  const s = state.sim;
  const ok = !s.simulation.err;
  return el('div', { class: 'sim' },
    el('b', {}, ok ? 'Dry run passed: this exact transaction would succeed now.' : 'Dry run built the transaction; the simulation failed.'),
    el('p', { class: 'hint' }, `${s.size} bytes, ${s.simulation.unitsConsumed ?? '?'} compute units, route ${s.quote.route.join(' → ')}. Receipt memo: ${s.memo}`),
    !ok ? el('p', { class: 'hint' }, `Reason: ${JSON.stringify(s.simulation.err)}. Usually the wallet holds no USDC; the swap itself is valid.`) : null,
    el('pre', {}, (s.simulation.logs || []).join('\n')));
}

function doneView() {
  const r = state.result;
  const asset = getAsset(state.jar);
  return el('div', { class: 'ticket' }, el('div', { class: 'done' },
    el('div', { class: 'coin', 'aria-hidden': 'true' }, '¢'),
    el('h1', {}, state.draft.convert ? 'Your practice skips are real now.' : `You didn't buy ${state.draft.title}.`),
    el('p', {}, r.network === 'devnet'
      ? `${formatMoney(state.draft.amount, state.draft.currency)} stays yours. The skip receipt for your ${asset.label} jar is on Solana devnet.`
      : `${formatMoney(state.cmp?.usd ?? state.draft.usd, 'USD')} is now ${asset.label}, with the receipt in the same transaction.`),
    el('div', { class: 'memo' }, 'Onchain memo: ', el('code', {}, r.memo)),
    el('p', { class: 'hint' }, 'Only a hash of the item is onchain. Its name and photo stay in your browser.'),
    el('div', { class: 'row' },
      el('a', { class: 'btn-primary', href: explorer(r.signature, r.network), target: '_blank', rel: 'noopener' }, 'View on Solana Explorer'),
      state.extension ? el('button', { class: 'btn-quiet', onclick: () => window.postMessage({ type: 'unbought:open-jar' }, location.origin) }, 'Open my jar') : null),
    el('p', { class: 'hint' }, state.extension
      ? (r.saved === false ? 'The extension could not find this skip. The receipt is still on Solana.' : r.saved ? 'Saved to your jar.' : 'Saving to your jar…')
      : 'Install the Unbought extension to keep a jar of these.')));
}

function manualView() {
  const m = state.manual;
  return el('div', { class: 'ticket' },
    el('div', { class: 'section' },
      el('h2', {}, 'What did you not buy?'),
      el('p', { class: 'hint' }, 'Opened without the extension. Type the price to stack it here.'),
      el('div', { class: 'manual' },
        el('input', { type: 'text', placeholder: 'What it was', 'aria-label': 'What it was', oninput: (e) => { m.title = e.target.value; } }),
        el('span'),
        el('input', { type: 'number', min: '1', step: 'any', placeholder: 'Price', 'aria-label': 'Price', oninput: (e) => { m.amount = e.target.value; } }),
        el('input', { type: 'text', value: m.currency, maxlength: '3', 'aria-label': 'Currency', oninput: (e) => { m.currency = e.target.value.toUpperCase(); } }))),
    el('div', { class: 'go' }, el('button', {
      class: 'btn-primary',
      onclick: async () => {
        const amount = Number(m.amount);
        if (!(amount > 0) || !/^[A-Z]{3}$/.test(m.currency)) { state.error = 'Enter a price and a 3-letter currency like USD or NGN.'; render(); return; }
        const salt = [...crypto.getRandomValues(new Uint8Array(8))].join('');
        state.draft = { title: m.title || 'Something I didn\'t buy', amount, currency: m.currency, usd: 0, jar: 'gold', hash: await itemHash(m.title, '', salt) };
        await start();
      },
    }, 'Continue'), state.error ? el('p', { class: 'error' }, state.error) : null));
}

function render() {
  netEl.textContent = state.network === 'mainnet' ? (state.health?.mainnet === 'enabled' ? 'Mainnet' : 'Mainnet dry run') : 'Devnet';
  netEl.className = `net${state.network === 'mainnet' ? ' main' : ''}`;
  if (!state.draft) { app.replaceChildren(manualView()); return; }
  if (state.result) { app.replaceChildren(doneView()); return; }
  app.replaceChildren(el('div', { class: 'ticket' },
    header(), jarSection(), fairSection(), networkSection(), walletSection(), goSection()));
}

function setStep(i, status) {
  state.steps[i].status = status;
  for (let j = 0; j < i; j++) state.steps[j].status = 'done';
  render();
}

async function go() {
  const dry = state.network === 'mainnet' && state.health?.mainnet !== 'enabled';
  const kind = dry ? 'dry' : state.network;
  state.error = null;
  state.sim = null;
  state.steps = STEP_TEXT[kind].map((text) => ({ text, status: '' }));
  let i = 0;
  try {
    setStep(i, 'doing');
    const d = state.draft;
    const built = await api('/api/build', {
      network: state.network, jar: state.jar, owner: state.wallet.address, dryRun: dry,
      amount: d.amount, currency: d.currency, usd: Number((state.cmp?.usd ?? d.usd).toFixed(2)), hash: d.hash,
    });
    if (dry) {
      setStep(++i, 'doing');
      state.sim = built;
      setStep(i, 'done');
      state.steps = null;
      render();
      return;
    }
    setStep(++i, 'doing');
    const signed = await sign(state.wallet, fromB64(built.tx));
    setStep(++i, 'doing');
    const sent = await api('/api/send', {
      network: state.network, owner: state.wallet.address, memo: built.memo, tx: toB64(signed), lastValidBlockHeight: built.lastValidBlockHeight,
    });
    setStep(++i, 'done');
    state.result = { network: state.network, signature: sent.signature, memo: built.memo };
    window.postMessage({
      type: 'unbought:receipt',
      receipt: {
        draftId: d.id, signature: sent.signature, network: state.network, jar: state.jar,
        usd: state.cmp?.usd ?? d.usd, priceAtSkip: state.cmp?.pricesNow?.[state.jar], wallet: state.wallet.address,
      },
    }, location.origin);
    render();
  } catch (e) {
    state.steps[i].status = 'fail';
    state.error = friendly(e);
    const failed = state.steps;
    state.steps = null;
    render();
    // Keep the failed step visible under the button.
    app.querySelector('.go')?.append(el('ol', { class: 'steps' }, failed.map((s) => el('li', { class: s.status }, s.text))));
  }
}

async function start() {
  render();
  try {
    await loadComparison();
  } catch (e) {
    app.replaceChildren(el('p', { class: 'error' }, `Could not load prices: ${e.message}`));
    return;
  }
  const region = state.draft.region || null;
  state.jar = canBuy(getAsset(state.draft.jar), region) ? state.draft.jar : 'gold';
  render();
  loadFair();
}

(async () => {
  try { state.health = await api('/api/health'); } catch { state.health = null; }
  // Wallet extensions inject a moment after load.
  await new Promise((r) => setTimeout(r, 400));
  state.wallets = [...detectWallets(), testWallet()];
  if (!state.draft) { render(); return; }
  await start();
})();
