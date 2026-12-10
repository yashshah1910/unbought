// Money parsing and formatting. Pure functions, shared by the extension,
// the local server and the tests. No DOM access here.

// Symbols and prefixes we recognise, longest first so "R$" wins over "R"
// and "US$" wins over "$". Values are ISO 4217 codes.
const SYMBOLS = [
  ['US$', 'USD'], ['CA$', 'CAD'], ['C$', 'CAD'], ['AU$', 'AUD'], ['A$', 'AUD'],
  ['NZ$', 'NZD'], ['HK$', 'HKD'], ['MX$', 'MXN'], ['S$', 'SGD'], ['R$', 'BRL'],
  ['NT$', 'TWD'], ['GH₵', 'GHS'], ['KSh', 'KES'], ['Rp', 'IDR'], ['RM', 'MYR'],
  ['zł', 'PLN'], ['Kč', 'CZK'], ['CHF', 'CHF'], ['Fr.', 'CHF'], ['AED', 'AED'],
  ['SAR', 'SAR'], ['Rs.', 'INR'], ['Rs', 'INR'], ['TL', 'TRY'],
  ['₦', 'NGN'], ['₹', 'INR'], ['€', 'EUR'], ['£', 'GBP'], ['¥', 'JPY'], ['₱', 'PHP'],
  ['₺', 'TRY'], ['₩', 'KRW'], ['₫', 'VND'], ['฿', 'THB'], ['₴', 'UAH'], ['₪', 'ILS'],
  ['₵', 'GHS'], ['₽', 'RUB'], ['$', 'USD'],
];

// ISO codes CoinGecko accepts as vs_currency (subset we care about).
// Checked against /simple/supported_vs_currencies; KES and EGP are absent.
export const SUPPORTED_FIAT = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'NGN', 'BRL', 'ARS', 'MXN', 'CAD', 'AUD',
  'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'TRY', 'ZAR', 'PHP', 'IDR',
  'MYR', 'SGD', 'THB', 'VND', 'KRW', 'TWD', 'HKD', 'AED', 'SAR', 'ILS', 'UAH', 'RUB',
  'CLP', 'PKR', 'BDT', 'LKR', 'BHD', 'KWD', 'GEL', 'MMK',
]);

// Currencies normally written without minor units.
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'IDR', 'CLP', 'HUF', 'TWD', 'UAH', 'MMK']);

// Currencies whose shops usually write "1.234,56" (dot for thousands).
const DOT_THOUSANDS = new Set([
  'EUR', 'BRL', 'ARS', 'IDR', 'VND', 'TRY', 'CLP', 'DKK', 'NOK', 'CZK', 'PLN', 'HUF', 'UAH',
  'RUB', 'CHF',
]);

const ISO_RE = /\b(USD|EUR|GBP|JPY|CNY|INR|NGN|BRL|ARS|MXN|CAD|AUD|NZD|CHF|SEK|NOK|DKK|PLN|CZK|HUF|TRY|ZAR|PHP|IDR|MYR|SGD|THB|VND|KRW|TWD|HKD|AED|SAR|ILS|UAH|RUB|CLP|PKR|BDT|LKR|KES|EGP|GHS|COP|PEN|MAD)\b/i;

/** Find the currency written in a price string, or null. */
export function detectCurrency(text) {
  if (!text) return null;
  const iso = String(text).match(ISO_RE);
  if (iso) return iso[1].toUpperCase();
  const s = String(text);
  for (const [sym, code] of SYMBOLS) {
    if (sym.length <= 2 && /^[A-Za-z]+\.?$/.test(sym)) {
      // Short letter prefixes ("Rs", "RM", "TL", "Rp") only count as whole words.
      const re = new RegExp(`(^|[^A-Za-z])${sym.replace('.', '\\.')}(?![A-Za-z])`);
      if (re.test(s)) return code;
    } else if (s.includes(sym)) {
      return code;
    }
  }
  return null;
}

/**
 * Turn the digits part of a price into a number, working out which
 * separator is the decimal point. Returns NaN if it can't.
 *   "1,299.99" -> 1299.99    "1.299,99" -> 1299.99   "1 299,99" -> 1299.99
 *   "1,29,999" -> 129999     "45,000"   -> 45000     "€1.299"   -> 1299
 */
export function parseNumber(raw, currency) {
  if (raw == null) return NaN;
  let s = String(raw).replace(/[\s   ']/g, '');
  s = s.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return NaN;
  s = s.replace(/^[.,]+|[.,]+$/g, '');
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let decimalSep = null;
  if (lastDot >= 0 && lastComma >= 0) {
    decimalSep = lastDot > lastComma ? '.' : ',';
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = s.split(sep);
    const tail = parts[parts.length - 1];
    if (parts.length > 2) {
      decimalSep = null; // "1,234,567" or "1.234.567": all thousands
    } else if (tail.length === 3) {
      // "45,000" / "1.299": a group of three is thousands, unless the
      // integer part is 0 ("0.999") which can only be a decimal.
      decimalSep = /^0+$/.test(parts[0]) ? sep : null;
    } else if (sep === '.' && DOT_THOUSANDS.has(currency) && tail.length !== 3) {
      decimalSep = '.';
    } else {
      decimalSep = sep;
    }
  }
  let normalised;
  if (decimalSep) {
    const other = decimalSep === '.' ? ',' : '.';
    normalised = s.split(other).join('');
    const i = normalised.lastIndexOf(decimalSep);
    normalised = normalised.slice(0, i).split(decimalSep).join('') + '.' + normalised.slice(i + 1);
  } else {
    normalised = s.replace(/[.,]/g, '');
  }
  const n = Number(normalised);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Parse a price as shown on a shop page.
 * @param {string} text e.g. "₦45,000", "1.299,00 €", "R$ 2.499,90", "$129.99"
 * @param {{currencyHint?: string}} [opts] currency to assume when the text
 *   only has "$" or no symbol (e.g. from the shop's domain).
 * @returns {{amount:number, currency:string|null}|null}
 */
export function parsePrice(text, opts = {}) {
  if (text == null) return null;
  const s = String(text).trim();
  if (!s || s.length > 80) return null;
  // Take the first number-looking run (ranges like "$10 – $20" use the first).
  const m = s.match(/\d[\d.,\s   ']*/);
  if (!m) return null;
  let currency = detectCurrency(s);
  if (opts.currencyHint && (!currency || (currency === 'USD' && !/US\$|USD/i.test(s)))) {
    // A bare "$" on a .com.ar or .com.mx shop is pesos, not dollars.
    currency = opts.currencyHint.toUpperCase();
  }
  const amount = parseNumber(m[0].trim(), currency);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency: currency || null };
}

export function fractionDigits(currency, amount) {
  if (ZERO_DECIMAL.has(currency)) return 0;
  if (amount >= 1000) return 0;
  return 2;
}

/** Format an amount in a currency for display, e.g. "₦71,300" or "$203". */
export function formatMoney(amount, currency, locale) {
  if (!Number.isFinite(amount)) return '–';
  const digits = fractionDigits(currency, Math.abs(amount));
  try {
    return new Intl.NumberFormat(locale || 'en', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(digits)}`;
  }
}

/** "+12.4%" / "−3.0%" with a real minus sign. */
export function formatPct(ratio) {
  if (!Number.isFinite(ratio)) return '–';
  const pct = ratio * 100;
  const abs = Math.abs(pct);
  const digits = abs >= 100 ? 0 : 1;
  return `${pct >= 0 ? '+' : '−'}${abs.toFixed(digits)}%`;
}

// Best guess at a shopper's currency from a BCP-47 locale like "en-NG".
const REGION_CURRENCY = {
  US: 'USD', NG: 'NGN', IN: 'INR', GB: 'GBP', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR',
  NL: 'EUR', IE: 'EUR', PT: 'EUR', BE: 'EUR', AT: 'EUR', FI: 'EUR', GR: 'EUR', BR: 'BRL',
  AR: 'ARS', MX: 'MXN', CA: 'CAD', AU: 'AUD', NZ: 'NZD', CH: 'CHF', SE: 'SEK', NO: 'NOK',
  DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', TR: 'TRY', ZA: 'ZAR', PH: 'PHP', ID: 'IDR',
  MY: 'MYR', SG: 'SGD', TH: 'THB', VN: 'VND', KR: 'KRW', JP: 'JPY', TW: 'TWD', HK: 'HKD',
  AE: 'AED', SA: 'SAR', IL: 'ILS', UA: 'UAH', CL: 'CLP', PK: 'PKR', BD: 'BDT', CN: 'CNY',
};

/** Countries we can name in settings (region codes). */
export const REGIONS = Object.keys(REGION_CURRENCY).concat(['KE', 'EG', 'GH', 'CO', 'PE', 'MA']).sort();

export function regionFromLocale(locale) {
  const m = String(locale || '').match(/[-_]([A-Za-z]{2})\b/);
  return m ? m[1].toUpperCase() : null;
}

export function currencyFromLocale(locale) {
  const region = regionFromLocale(locale);
  const c = region && REGION_CURRENCY[region];
  return c && SUPPORTED_FIAT.has(c) ? c : 'USD';
}
