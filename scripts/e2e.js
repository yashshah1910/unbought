// End-to-end run in a real Chromium with the unpacked extension loaded.
// Needs the server running (npm start) and `npx playwright install chromium`.
//   npm run e2e                 demo shop, jar, stack page (devnet + mainnet dry run)
//   npm run e2e -- --real-shop  also tries live shop pages
//   npm run e2e -- --shots      saves screenshots to docs/screenshots/
import { chromium } from 'playwright';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from '../server/config.js';

const SERVER = process.env.UNBOUGHT_SERVER || 'http://localhost:8787';
const EXT = join(ROOT, 'extension');
const SHOTS = join(ROOT, 'docs', 'screenshots');
const args = new Set(process.argv.slice(2));
const wantShots = args.has('--shots');
if (wantShots) mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Reading and clicking inside the sticker's closed shadow root via CDP.
async function tagNodes(page) {
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  let host = null;
  const find = (n) => { if (host) return; if (n.nodeName === 'UNBOUGHT-TAG') { host = n; return; } for (const c of n.children || []) find(c); for (const s of n.shadowRoots || []) find(s); };
  find(root);
  return { cdp, host };
}

function textOf(n) {
  if (n.nodeType === 3) return n.nodeValue;
  if (n.nodeName === 'STYLE') return '';
  return [...(n.children || []), ...(n.shadowRoots || [])].map(textOf).join(' ');
}

async function tagText(page) {
  const { cdp, host } = await tagNodes(page);
  await cdp.detach();
  return host ? textOf(host).replace(/\s+/g, ' ').trim() : '';
}

async function clickTag(page, label) {
  const { cdp, host } = await tagNodes(page);
  if (!host) throw new Error('no sticker');
  let target = null;
  const walk = (n) => {
    if (target) return;
    if ((n.nodeName === 'BUTTON') && textOf(n).replace(/\s+/g, ' ').includes(label)) { target = n; return; }
    for (const c of n.children || []) walk(c);
    for (const s of n.shadowRoots || []) walk(s);
  };
  walk(host);
  if (!target) { await cdp.detach(); throw new Error(`no button "${label}"`); }
  const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId: target.backendNodeId });
  await cdp.detach();
  const [x1, y1, , , x3, y3] = model.content;
  await page.mouse.click((x1 + x3) / 2, (y1 + y3) / 2);
}

async function waitForTag(page, re, timeout = 25000) {
  const end = Date.now() + timeout;
  let last = '';
  while (Date.now() < end) {
    last = await tagText(page).catch(() => '');
    if (re.test(last)) return last;
    await sleep(400);
  }
  throw new Error(`sticker never showed ${re}; last text: ${last.slice(0, 200)}`);
}

async function shot(page, name, clip) {
  if (wantShots) await page.screenshot({ path: join(SHOTS, `${name}.png`), clip });
}

const userDir = mkdtempSync(join(tmpdir(), 'unbought-e2e-'));
const ctx = await chromium.launchPersistentContext(userDir, {
  headless: !args.has('--headed'),
  channel: 'chromium', // full Chromium: the headless shell can't load extensions
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  viewport: { width: 1280, height: 860 },
  locale: 'en-NG',
});

try {
  let [sw] = ctx.serviceWorkers();
  sw ||= await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  check('extension loads', !!extId, extId);

  // 1. First run: the welcome page asks three questions.
  const welcome = ctx.pages().find((p) => p.url().includes('jar.html')) || await ctx.newPage();
  if (!welcome.url().includes('jar.html')) await welcome.goto(`chrome-extension://${extId}/jar.html#welcome`);
  await welcome.getByText('Which money do you think in?').waitFor();
  await shot(welcome, '0-onboarding', { x: 400, y: 0, width: 480, height: 640 });
  await welcome.getByRole('button', { name: 'Next' }).click();
  await welcome.getByRole('button', { name: 'Next' }).click();
  await welcome.getByRole('button', { name: 'Start' }).click();
  await welcome.getByText('Nothing unbought yet.').waitFor();
  check('onboarding completes', true);

  // 2. Product page: the tag peeks with the price.
  const shop = await ctx.newPage();
  await shop.goto(`${SERVER}/demo-shop/product?id=earbuds&ccy=NGN`);
  const peek = await waitForTag(shop, /₦45,000/);
  check('demo shop price detected', /₦45,000/.test(peek), peek.slice(0, 80));
  await clickTag(shop, '₦45,000');
  const open = await waitForTag(shop, /Kept as NGN cash/);
  check('comparison shows CoinGecko rows', /Gold/.test(open) && /Bitcoin/.test(open) && /CoinGecko/.test(open), open.slice(0, 160));
  await sleep(1000);
  await shot(shop, '1-sticker', { x: 880, y: 220, width: 400, height: 640 });

  // 3. Practice skip lands in the jar.
  await clickTag(shop, 'Skip it, stack it');
  const done = await waitForTag(shop, /Added to your/);
  check('practice skip saved', /Added to your Gold jar/.test(done), done.slice(0, 120));

  // 4. Checkout page opens the tag by itself.
  await shop.goto(`${SERVER}/demo-shop/product?id=runners&ccy=NGN`);
  await shop.getByRole('button', { name: 'Add to basket' }).click();
  await shop.waitForURL(/checkout/);
  const co = await waitForTag(shop, /Skip it, stack it/);
  check('checkout total detected and tag opens', /₦80,855/.test(co), co.slice(0, 80));
  await sleep(900);
  await shot(shop, '2-checkout', { x: 0, y: 0, width: 1280, height: 860 });

  // 5. The jar.
  const jar = await ctx.newPage();
  await jar.goto(`chrome-extension://${extId}/jar.html`);
  await jar.getByText("You didn't buy 1 thing.").waitFor();
  check('jar shows the skip', true);

  // 6. Real mode: the stack page.
  await jar.evaluate(() => chrome.runtime.sendMessage({ type: 'settings:set', patch: { mode: 'real' } }));
  await shop.goto(`${SERVER}/demo-shop/product?id=watch&ccy=NGN`);
  await waitForTag(shop, /₦165,000/);
  await clickTag(shop, '₦165,000');
  await waitForTag(shop, /Skip it, stack it/);
  const [stack] = await Promise.all([ctx.waitForEvent('page'), clickTag(shop, 'Skip it, stack it')]);
  await stack.waitForLoadState();
  await stack.getByText(/Put \$\d+(\.\d+)? into Gold/).waitFor({ timeout: 20000 });
  await stack.getByText(/Fair price|Small markup|High markup/).waitFor({ timeout: 30000 });
  check('stack page: fair-price check vs CoinGecko', true);
  await stack.getByRole('button', { name: 'Test wallet' }).click();
  await shot(stack, '3-stack', { x: 0, y: 0, width: 1280, height: 860 });
  await stack.getByRole('button', { name: 'Sign the skip receipt' }).click();
  const outcome = await Promise.race([
    stack.getByText("You didn't buy").waitFor({ timeout: 60000 }).then(() => 'confirmed'),
    stack.getByRole('alert').waitFor({ timeout: 60000 }).then(async () => `error: ${await stack.getByRole('alert').innerText()}`),
  ]);
  check('devnet receipt signed and confirmed', outcome === 'confirmed', outcome);
  if (outcome === 'confirmed') {
    await stack.getByText('Saved to your jar.').waitFor({ timeout: 10000 });
    check('receipt reported back to the extension', true);
    await shot(stack, '4-receipt', { x: 0, y: 0, width: 1280, height: 860 });
  }

  // 7. Mainnet dry run: the real Jupiter swap + memo, simulated, never signed.
  const dry = await ctx.newPage();
  await dry.goto(stack.url().includes('#d=') ? stack.url() : `${SERVER}/stack`);
  if (outcome === 'confirmed') await dry.goto(`${SERVER}/stack#d=${stack.url().split('#d=')[1] || ''}`);
  await dry.getByText(/Put \$/).waitFor({ timeout: 20000 });
  await dry.getByText('Solana mainnet, dry run').click();
  await dry.getByRole('button', { name: 'Test wallet' }).click();
  await dry.getByRole('button', { name: 'Run the dry run' }).click();
  await dry.getByText(/Dry run (passed|built)/).waitFor({ timeout: 60000 });
  const simText = await dry.locator('.sim').innerText();
  check('mainnet dry run builds Jupiter swap + memo', /bytes/.test(simText) && /unbought:v1/.test(simText), simText.split('\n')[0]);

  await jar.reload();
  await jar.getByText(/You didn't buy \d+ things?\./).waitFor();
  await sleep(500);
  await shot(jar, '5-jar', { x: 0, y: 0, width: 1280, height: 860 });

  // 8. Live shops (network, markup may change): structured data and adapters.
  if (args.has('--real-shop')) {
    // Start from a category page and open its first product, so the run
    // doesn't depend on one listing staying online.
    for (const [start, pattern] of [
      ['https://www.konga.com/category/phones-tablets-5294', '/product/'],
      ['https://www.flipkart.com/search?q=earbuds', '/p/'],
      ['https://colourpop.com/collections/lip', '/products/'],
    ]) {
      const p = await ctx.newPage();
      const name = new URL(start).hostname;
      try {
        await p.goto(start, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await sleep(3000);
        const href = await p.evaluate((pat) => [...document.querySelectorAll('a[href]')].map((a) => a.href).find((h) => h.includes(pat)), pattern);
        if (!href) throw new Error('no product link on the category page');
        await p.goto(href, { waitUntil: 'domcontentloaded', timeout: 30000 });
        const t = await waitForTag(p, /\d/, 25000);
        check(`live shop detected: ${name}`, true, t.slice(0, 60));
        await clickTag(p, t.split(' ')[0]).catch(() => {});
        await waitForTag(p, /Kept as/, 20000).catch(() => {});
        await sleep(900);
        await shot(p, `6-live-${name}`, { x: 0, y: 0, width: 1280, height: 860 });
      } catch (e) {
        check(`live shop detected: ${name}`, false, e.message.slice(0, 120));
      }
      await p.close();
    }
  }
} catch (e) {
  check('run finished', false, e.message);
} finally {
  await ctx.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
