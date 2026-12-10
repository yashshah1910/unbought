// Unbought content script. Runs on every page, stays quiet unless it finds
// a product price or a checkout total. Nothing about the page leaves the
// browser except the amount and currency, which go to CoinGecko (through
// the local Unbought server when it's running).
(() => {
  if (window.top !== window) return;
  if (window.__unbought) return;
  window.__unbought = true;

  const url = (p) => chrome.runtime.getURL(p);
  let ui = null;
  let lastKey = '';
  let settings = null;
  let tries = 0;

  const ask = (msg) => new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(msg, (r) => resolve(chrome.runtime.lastError ? null : r));
    } catch { resolve(null); } // extension reloaded: stay quiet
  });

  // The stack page (served by the local Unbought server) reports a signed
  // receipt back here, and we pass it to the extension. Only that origin.
  async function relayReceipts() {
    const s = settings || (await ask({ type: 'settings:get' }));
    let origin;
    try { origin = new URL(s?.serverUrl || 'http://localhost:8787').origin; } catch { return false; }
    if (location.origin !== origin || !/^\/stack(\.html)?$/.test(location.pathname)) return false;
    window.addEventListener('message', async (e) => {
      if (e.source !== window || e.origin !== origin) return;
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'unbought:hello') {
        window.postMessage({ type: 'unbought:present', version: chrome.runtime.getManifest().version }, origin);
      } else if (d.type === 'unbought:receipt') {
        const r = await ask({ type: 'receipt', receipt: d.receipt });
        window.postMessage({ type: 'unbought:receipt-saved', ok: !!r?.ok, jarUrl: url('jar.html') }, origin);
      } else if (d.type === 'unbought:open-jar') {
        ask({ type: 'open:jar' });
      }
    });
    window.postMessage({ type: 'unbought:present', version: chrome.runtime.getManifest().version }, origin);
    return true;
  }

  async function scan() {
    if (!settings) settings = await ask({ type: 'settings:get' });
    if (!settings || settings.paused || (settings.pausedHosts || []).includes(location.hostname)) return;
    const { detectPrice } = await import(url('lib/detect.js'));
    const found = detectPrice(document, location);
    if (!found || !found.currency) return;
    const key = `${location.pathname}|${found.amount}|${found.currency}`;
    if (key === lastKey) return;
    lastKey = key;
    if (!ui) {
      const mod = await import(url('content-ui.js'));
      ui = mod.mountSticker({ ask, assetUrl: url });
    }
    ui.show(found, settings);
  }

  let timer = null;
  const soon = (ms = 600) => { clearTimeout(timer); timer = setTimeout(() => scan().catch(() => {}), ms); };

  relayReceipts().then((isStackPage) => {
    if (isStackPage) return;
    soon(300);
    // Shops render prices late and change pages without reloading.
    const mo = new MutationObserver(() => { if (tries++ < 40) soon(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 20_000);
    let href = location.href;
    setInterval(() => {
      if (location.href !== href) { href = location.href; tries = 0; lastKey = ''; soon(); }
    }, 1000);
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'settings:changed') { settings = msg.settings; lastKey = ''; ui?.hide(); soon(100); }
  });
})();
