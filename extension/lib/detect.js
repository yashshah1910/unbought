// Find the price of the thing the shopper is about to buy.
// Works on any Document (the real page in the content script, or a parsed
// HTML fixture in the tests). Order of trust:
//   1. cart / checkout totals (the moment of truth)
//   2. per-site adapters for shops that don't publish structured data
//   3. schema.org Product JSON-LD
//   4. Open Graph / product meta tags
//   5. schema.org microdata
import { parsePrice, detectCurrency } from './money.js';

// Currency implied by a shop's domain, used when the page only shows "$"
// or a bare number.
const TLD_CURRENCY = [
  [/\.com\.ng$|\.ng$/, 'NGN'], [/\.co\.in$|\.in$/, 'INR'], [/\.co\.uk$|\.uk$/, 'GBP'],
  [/\.com\.br$|\.br$/, 'BRL'], [/\.com\.ar$|\.ar$/, 'ARS'], [/\.com\.mx$|\.mx$/, 'MXN'],
  [/\.ca$/, 'CAD'], [/\.com\.au$|\.au$/, 'AUD'], [/\.co\.nz$|\.nz$/, 'NZD'],
  [/\.co\.jp$|\.jp$/, 'JPY'], [/\.com\.tr$|\.tr$/, 'TRY'], [/\.ae$/, 'AED'], [/\.sa$/, 'SAR'],
  [/\.sg$/, 'SGD'], [/\.pl$/, 'PLN'], [/\.se$/, 'SEK'], [/\.ph$/, 'PHP'], [/\.co\.id$|\.id$/, 'IDR'],
  [/\.com\.my$|\.my$/, 'MYR'], [/\.co\.za$|\.za$/, 'ZAR'], [/\.cl$/, 'CLP'], [/\.co\.ke$/, 'KES'],
  [/\.com\.eg$/, 'EGP'], [/\.com\.gh$/, 'GHS'],
  [/\.(de|fr|it|es|nl|be|at|ie|pt|fi|gr)$/, 'EUR'],
];

export function currencyFromHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  for (const [re, c] of TLD_CURRENCY) if (re.test(h)) return c;
  return null;
}

const text = (el) => (el ? (el.getAttribute?.('content') || el.textContent || '').trim() : '');

function firstMatch(doc, selectors) {
  for (const sel of selectors) {
    let els;
    try { els = doc.querySelectorAll(sel); } catch { continue; }
    for (const el of els) {
      const t = text(el);
      if (t && /\d/.test(t)) return t;
    }
  }
  return null;
}

function attr(doc, selectors, name) {
  for (const sel of selectors) {
    const el = doc.querySelector(sel);
    const v = el && (name ? el.getAttribute(name) : text(el));
    if (v) return v.trim();
  }
  return null;
}

// --- 1. Site adapters -------------------------------------------------------
// Selectors were checked against each shop's current markup (Dec 2026).
// Shops change markup; every adapter falls through to the generic readers.
export const ADAPTERS = [
  {
    id: 'amazon',
    match: (h) => /(^|\.)amazon\.[a-z.]+$/.test(h),
    cart: ['#sc-subtotal-amount-activecart .a-price .a-offscreen', '#sc-subtotal-amount-buybox .a-price .a-offscreen',
      '#sc-subtotal-amount-activecart', '#sc-subtotal-amount-buybox'],
    checkout: ['#subtotals-marketplace-table .grand-total-price', '.order-summary-grand-total .a-price .a-offscreen',
      '[data-testid="order-summary-total"]'],
    price: ['#corePrice_feature_div .a-offscreen', '#corePriceDisplay_desktop_feature_div .a-offscreen',
      '#corePrice_desktop .a-offscreen', '#apex_desktop .a-price .a-offscreen', '#priceblock_ourprice',
      '#priceblock_dealprice', '#price_inside_buybox', '#tp_price_block_total_price_ww .a-offscreen'],
    title: ['#productTitle'],
    image: ['#landingImage', '#imgBlkFront', '#main-image'],
    imageAttr: 'src',
  },
  {
    id: 'jumia',
    match: (h) => /(^|\.)jumia\.[a-z.]+$/.test(h),
    cart: ['article.card .-fs20.-b', 'p.-fs16.-b.-tar'],
    price: ['div.-hr span.-b.-ubpt.-tal.-fs24', 'span.-b.-ubpt.-tal.-fs24', 'span.-b.-ltr.-tal.-fs24', '.-prxs .-b'],
    title: ['h1.-fs20', 'h1'],
    image: ['#imgs img', 'img.-fw.-fh'],
    imageAttr: 'data-src',
  },
  {
    id: 'flipkart',
    match: (h) => /(^|\.)flipkart\.com$/.test(h),
    price: ['div.Nx9bqj.CxhGGd', 'div._30jeq3._16Jk6d', 'div.Nx9bqj'],
    title: ['span.VU-ZEz', 'span.B_NuCI', 'h1'],
    image: ['img.DByuf4', 'img._396cs4'],
    imageAttr: 'src',
    currency: 'INR',
  },
  {
    id: 'mercadolibre',
    match: (h) => /(^|\.)mercadoli(b|v)re\.[a-z.]+$/.test(h),
    price: ['.ui-pdp-price__second-line meta[itemprop="price"]',
      '.ui-pdp-price__second-line .andes-money-amount__fraction'],
    title: ['h1.ui-pdp-title'],
    image: ['figure.ui-pdp-gallery__figure img'],
    imageAttr: 'src',
  },
  {
    id: 'ebay',
    match: (h) => /(^|\.)ebay\.[a-z.]+$/.test(h),
    price: ['.x-price-primary .ux-textspans', '[itemprop="price"]'],
    title: ['h1.x-item-title__mainTitle .ux-textspans', 'h1'],
    image: ['.ux-image-carousel-item.active img', '.ux-image-carousel-item img'],
    imageAttr: 'src',
  },
  {
    id: 'shopify-checkout',
    match: (h, doc) => !!doc.querySelector('meta[name="shopify-checkout-api-token"], [data-checkout-payment-due-target]') ||
      /checkout\.shopify\.com$/.test(h),
    checkout: ['[data-checkout-payment-due-target]', '.payment-due__price', 'strong[translate="no"][aria-live]'],
  },
];

// Words that label a cart or order total, in the languages of our launch
// markets. "Subtotal" is accepted but ranked below a real total.
const TOTAL_LABEL = /^\s*(order total|grand total|estimated total|total to pay|amount due|total a pagar|total do pedido|gesamtsumme|montant total|totale ordine|toplam|total)\b/i;
const SUBTOTAL_LABEL = /^\s*(sub-?total|items? subtotal)\b/i;
const PRICE_IN_TEXT = /(?:[^\d\s:]{1,4}\s?)?\d[\d.,   ]*\d(?:\s?[^\d\s]{1,4})?|(?:[^\d\s:]{1,4}\s?)?\d/;

function looksLikeCheckout(loc) {
  const p = `${loc?.pathname || ''}${loc?.search || ''}`.toLowerCase();
  if (/\/(checkout|cart|basket|bag|payment|order\/review|gp\/buy|gp\/cart)/.test(p)) return true;
  return /^checkout\./.test(loc?.hostname || '');
}

// Generic "Order total ... $123.45" reader for checkout pages that have no
// adapter. Looks for a short label element, then a price in the same row.
export function findTotal(doc) {
  const candidates = [];
  const nodes = doc.querySelectorAll('td, th, dt, dd, span, div, p, strong, b, label, h2, h3, h4');
  for (const el of nodes) {
    const own = (el.textContent || '').trim();
    if (!own || own.length > 40) continue;
    const isSub = SUBTOTAL_LABEL.test(own);
    const isTotal = !isSub && TOTAL_LABEL.test(own);
    if (!isTotal && !isSub) continue;
    const rank = isTotal ? 2 : 1;
    // "Total: $45.00" in one element.
    const label = own.replace(TOTAL_LABEL, '').replace(SUBTOTAL_LABEL, '');
    const inOwn = label.match(PRICE_IN_TEXT);
    if (inOwn && detectCurrency(label)) { candidates.push({ text: inOwn[0], rank }); continue; }
    // Otherwise walk up a few levels to find the row and read its price.
    let row = el;
    for (let i = 0; i < 3 && row.parentElement; i++) {
      row = row.parentElement;
      const rowText = (row.textContent || '').replace(own, ' ').trim();
      if (rowText.length > 160) break;
      const m = rowText.match(PRICE_IN_TEXT);
      if (m && detectCurrency(rowText)) {
        candidates.push({ text: m[0], rank });
        break;
      }
    }
  }
  candidates.sort((a, b) => b.rank - a.rank);
  return candidates[0]?.text || null;
}

// --- 2. JSON-LD ------------------------------------------------------------
function* walk(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (const n of node) yield* walk(n); return; }
  yield node;
  if (node['@graph']) yield* walk(node['@graph']);
  if (node.mainEntity) yield* walk(node.mainEntity);
  if (node.itemListElement) yield* walk(node.itemListElement);
}

const isType = (n, t) => {
  const ty = n['@type'];
  return Array.isArray(ty) ? ty.includes(t) : ty === t;
};

function offerPrice(offers) {
  const list = Array.isArray(offers) ? offers : [offers];
  for (const o of list) {
    if (!o || typeof o !== 'object') continue;
    const spec = Array.isArray(o.priceSpecification) ? o.priceSpecification[0] : o.priceSpecification;
    const price = o.price ?? o.lowPrice ?? spec?.price;
    const currency = o.priceCurrency ?? spec?.priceCurrency;
    if (price != null && price !== '') return { price, currency };
    if (o.offers) { const inner = offerPrice(o.offers); if (inner) return inner; }
  }
  return null;
}

export function fromJsonLd(doc) {
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try { data = JSON.parse(s.textContent || ''); } catch { continue; }
    for (const n of walk(data)) {
      if (!(isType(n, 'Product') || isType(n, 'ProductGroup')) ) continue;
      const offers = n.offers || (n.hasVariant && n.hasVariant[0]?.offers);
      const p = offers && offerPrice(offers);
      if (!p) continue;
      const amount = typeof p.price === 'number' ? p.price : parsePrice(String(p.price), { currencyHint: p.currency })?.amount;
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const image = Array.isArray(n.image) ? n.image[0] : (n.image?.url || n.image);
      return {
        amount,
        currency: p.currency ? String(p.currency).toUpperCase() : null,
        title: n.name ? String(n.name) : null,
        image: typeof image === 'string' ? image : null,
        source: 'json-ld',
      };
    }
  }
  return null;
}

// --- 3. Meta tags ----------------------------------------------------------
export function fromMeta(doc) {
  const amountRaw = attr(doc, ['meta[property="product:price:amount"]', 'meta[property="og:price:amount"]',
    'meta[name="twitter:data1"][content*="$"]'], 'content');
  if (!amountRaw) return null;
  const currency = attr(doc, ['meta[property="product:price:currency"]', 'meta[property="og:price:currency"]'], 'content');
  const parsed = parsePrice(amountRaw, { currencyHint: currency || undefined });
  if (!parsed) return null;
  return {
    amount: parsed.amount,
    currency: (currency || parsed.currency || '').toUpperCase() || null,
    title: attr(doc, ['meta[property="og:title"]'], 'content'),
    image: attr(doc, ['meta[property="og:image"]'], 'content'),
    source: 'meta',
  };
}

// --- 4. Microdata ----------------------------------------------------------
export function fromMicrodata(doc) {
  const el = doc.querySelector('[itemtype*="schema.org/Product"] [itemprop="price"], [itemprop="offers"] [itemprop="price"]');
  if (!el) return null;
  const raw = el.getAttribute('content') || el.textContent;
  const cur = doc.querySelector('[itemprop="priceCurrency"]');
  const currency = cur && (cur.getAttribute('content') || cur.textContent || '').trim();
  const parsed = parsePrice(raw, { currencyHint: currency || undefined });
  if (!parsed) return null;
  const scope = el.closest?.('[itemtype*="schema.org/Product"]');
  const name = scope?.querySelector('[itemprop="name"]');
  const img = scope?.querySelector('[itemprop="image"]');
  return {
    amount: parsed.amount,
    currency: (currency || parsed.currency || '').toUpperCase() || null,
    title: name ? text(name) : null,
    image: img ? (img.getAttribute('src') || img.getAttribute('content')) : null,
    source: 'microdata',
  };
}

function pageTitle(doc) {
  return attr(doc, ['meta[property="og:title"]'], 'content') || (doc.title || '').trim() || null;
}

function pageImage(doc) {
  return attr(doc, ['meta[property="og:image"]'], 'content');
}

function absolute(url, base) {
  if (!url) return null;
  try { return new URL(url, base).href; } catch { return null; }
}

/**
 * Detect the price on a page.
 * @param {Document} doc
 * @param {{hostname:string, pathname?:string, search?:string, href?:string}} loc
 * @returns {null | {amount:number, currency:string|null, title:string|null,
 *   image:string|null, source:string, kind:'product'|'checkout'}}
 */
export function detectPrice(doc, loc) {
  const host = String(loc?.hostname || '').toLowerCase();
  const hint = currencyFromHost(host);
  const checkoutish = looksLikeCheckout(loc);
  const adapter = ADAPTERS.find((a) => a.match(host, doc));

  const finish = (raw, source, kind, extra = {}) => {
    const parsed = typeof raw === 'string'
      ? parsePrice(raw, { currencyHint: extra.currencyHint || adapter?.currency || hint || undefined })
      : raw;
    if (!parsed || !Number.isFinite(parsed.amount)) return null;
    const currency = (parsed.currency || adapter?.currency || hint || null);
    return {
      amount: parsed.amount,
      currency: currency ? currency.toUpperCase() : null,
      title: extra.title ?? (adapter?.title && attr(doc, adapter.title)) ?? pageTitle(doc),
      image: absolute(extra.image ?? (adapter?.image && attr(doc, adapter.image, adapter.imageAttr)) ?? pageImage(doc), loc?.href),
      source,
      kind,
    };
  };

  // 1. Checkout and cart totals.
  if (adapter?.checkout) {
    const t = firstMatch(doc, adapter.checkout);
    if (t) return finish(t, `adapter:${adapter.id}:checkout`, 'checkout', { title: 'Your order' });
  }
  if (checkoutish) {
    if (adapter?.cart) {
      const t = firstMatch(doc, adapter.cart);
      if (t) return finish(t, `adapter:${adapter.id}:cart`, 'checkout', { title: 'Your cart' });
    }
    const t = findTotal(doc);
    if (t) return finish(t, 'total', 'checkout', { title: 'Your cart' });
  }

  // 2. Shop adapter for the product page.
  if (adapter?.price) {
    const t = firstMatch(doc, adapter.price);
    if (t) return finish(t, `adapter:${adapter.id}`, 'product');
  }

  // 3–5. Structured data any shop may publish.
  for (const reader of [fromJsonLd, fromMeta, fromMicrodata]) {
    const r = reader(doc);
    if (r) {
      return finish({ amount: r.amount, currency: r.currency || hint }, r.source, 'product', {
        title: r.title || pageTitle(doc), image: r.image || pageImage(doc),
      });
    }
  }
  return null;
}
