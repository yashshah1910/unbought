# Unbought

**Every price tag has two futures. Unbought shows you the other one.**

Unbought is a Chrome extension for the moment before you pay. On a product or checkout page, a yellow price tag swings in. It shows what that money would be worth today if you had put it into gold, the S&P 500, Bitcoin or dollars instead, in your own currency, using CoinGecko price history. Press **Skip it, stack it** and the purchase goes into your jar instead. You can do this as a practice skip, or as a Solana transaction your wallet signs, with an onchain receipt.

Built for the Consumer track of the CoinGecko × Superteam "Long Tail" hackathon. The launch hook is **No-Buy January**.

## Demo video

[![Watch the Unbought demo on YouTube](docs/video-thumbnail.png)](https://youtu.be/8Mic2FQVLpw)

**[Watch the 2-minute demo on YouTube](https://youtu.be/8Mic2FQVLpw)**: the tag on a live shop, a practice skip, a real devnet receipt on Solana, the mainnet dry run, and the jar.

| Sticker on a live shop (Allbirds) | The jar |
|---|---|
| ![Unbought on Allbirds](docs/screenshots/6-live-www.allbirds.com.png) | ![The jar](docs/screenshots/5-jar.png) |

| Sticker on the demo shop | Stack page with the fair-price check |
|---|---|
| ![Sticker](docs/screenshots/1-sticker.png) | ![Stack page](docs/screenshots/3-stack.png) |

## The problem

- Impulse buys happen at checkout, and every savings app needs you to open it on purpose. Nothing is there at the moment of the decision.
- In high-inflation countries, "save it" in local money isn't much of an answer. Over the last five years, ₦45,000 kept as naira is still ₦45,000. The same amount held as dollars would now be about ₦150,000, and in gold about ₦310,000 (CoinGecko data, Dec 2026). Unbought shows this with each currency's own history, so a falling naira shows up in the numbers.
- The no-buy movement starts again every January. Unbought gives it a scoreboard: a jar of the things you didn't buy and what they're worth now.

**Who it's for:** 18 to 35 year-olds who shop online and want to spend less, especially in Nigeria, India, Brazil, Argentina and Türkiye. You don't need to know anything about crypto: practice mode needs no wallet at all.

## What it does

1. **Onboarding (3 questions):** your currency, your country (only to hide jars that aren't sold there; xStocks aren't offered in the US, UK, Canada or Australia), your default jar, and practice or real mode.
2. **The tag:** on product pages it waits as a small tab; on cart and checkout pages it opens by itself. It shows the price, then *"Skip it, and ₦45,000 stays yours. Put away 1y / 3y / 5y ago, it would be worth:"* with Gold, S&P 500, Bitcoin, Dollars and *Kept as cash*. Every jar uses the same time span, and losses are shown as losses. If you set your hourly pay, it also shows the price as hours of work. A "Not the right price?" link lets you fix a misread price.
3. **Skip it, stack it:**
   - *Practice:* saved to your jar at today's live price. No wallet, no money moves.
   - *For real:* opens the stack page, which checks the swap price against CoinGecko, then your wallet (Phantom, Solflare or Backpack, or a built-in devnet test wallet) signs. You get an onchain receipt.
4. **The jar:** every thing you didn't buy hangs as a tag showing the product, when you skipped it, the price crossed out, and its value now. There are totals, a skip streak, a No-Buy January calendar, a link to each Solana receipt, **Make them real** (turn practice skips into a signed transaction) and a **share card** ("I didn't buy 7 things. They're worth ₦655,000 now"), which never includes your wallet address.

## Quick start (about 3 minutes)

Requires Node 20.12+ and Chrome (or any Chromium browser).

```bash
git clone <this repo> unbought && cd unbought
npm install
cp .env.example .env      # optional: add a CoinGecko key (see below)
npm start                 # http://localhost:8787
```

Then load the extension:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `extension/` folder.
3. A welcome tab opens with the three questions. Answer them.
4. Open http://localhost:8787/demo-shop (a fictional shop), or any real shop such as Konga, Flipkart or a Shopify store.

**Keys are optional.**
- With no CoinGecko key, Unbought uses the public API (1 year of history) and falls back to a bundled, clearly labelled snapshot.
- With a CoinGecko Demo or Analyst key in `.env`, you get 5 years of history, RWA token data and onchain prices. The key stays in the local server and never reaches the browser.
- With no server running, the extension still works: it calls CoinGecko's public API directly, and you can use practice mode.

**Signing on devnet.**
- The built-in test wallet works with no setup, but a devnet transaction still needs a fee.
- Either your wallet holds devnet SOL, or you fund the server's sponsor once: run `npm run devnet:sponsor`, then send free devnet SOL to the address it prints, at https://faucet.solana.com.
- Mainnet is a **dry run** by default. It builds the real Jupiter swap with the receipt and simulates it on mainnet, but signs and sends nothing. Real swaps need `ALLOW_MAINNET=1`.

## How CoinGecko API is used

CoinGecko data drives every number on screen, and each screen says "Price data by CoinGecko" with a link.

| What | Endpoint | Where |
|---|---|---|
| "Put away 1/3/5 years ago" for each jar, priced directly in the shopper's currency (NGN, INR, BRL…) so currency moves are inside the numbers | `GET /coins/{id}/market_chart?vs_currency={ccy}&days=1825&interval=daily` for `tether-gold`, `sp500-xstock`, `bitcoin`, `usd-coin` | sticker, `extension/lib/service.js` |
| Prices in a currency CoinGecko has no history for (e.g. KES) are converted, and the tag says so | `GET /exchange_rates` | `lib/service.js` |
| **The real Solana token for each jar**, so a newcomer never buys a look-alike: the mint and issuer come from CoinGecko's RWA data (gold resolves to XAUt0, issued by Tether) | `GET /rwas/{id}?tokens=true` | stack page, `server/index.js` |
| **Fair-price check** before signing: the Jupiter quote's effective price against CoinGecko's price for the same token. Up to 1% over is "fair", up to 2.5% is a "small markup", and anything above is flagged | `GET /simple/price` + `GET /onchain/simple/networks/solana/token_price/{mint}` | stack page, `lib/fair.js` |
| Token decimals for that maths | `GET /onchain/networks/solana/tokens/{mint}` | `server/index.js` |
| Live value of the jar: each skip records the jar's price at the moment you skipped, and is valued with today's price | `GET /simple/price?ids=…&vs_currencies=…` | jar, popup |
| Offline fallback, shown with a "snapshot" label | the same `market_chart` data, saved weekly by `npm run snapshot` | `extension/data/snapshot.json` |

Responses are cached (60 s for prices, 1 h for history), so a page view costs almost nothing.

## How Solana is used

- **A real transaction per skip.** The stack page builds a transaction and your wallet signs it. It carries an **SPL Memo** skip receipt, `unbought:v1|gold|45000NGN|32.91|9f2c4e1a7b3d5c60`, with the shopper as a signer of the memo, so it's tied to their wallet. Only a salted hash of the item goes onchain; the product name and photo stay in your browser.
- **Mainnet: Jupiter Swap API v2.** `/build` returns the raw swap instructions (USDC to the jar token: XAUt0, SPYx or cbBTC). Unbought adds the memo, compiles one v0 transaction with Jupiter's address lookup tables, and simulates it once to size the compute budget (`server/solana.js`). The swap and the receipt land together or not at all.
- **Devnet:** Jupiter doesn't run on devnet, so the devnet transaction carries the receipt without a swap. An optional server-side sponsor pays the devnet fee, so a brand-new wallet can sign.
- **The relay only forwards what it built.** `/api/send` refuses any transaction that isn't signed by the owner and doesn't carry the exact memo the server built.
- **The jar can be rebuilt from the chain.** `GET /api/receipts?owner=…` scans the wallet's transactions for `unbought:v1` memos.
- **Wallets:** Phantom, Solflare and Backpack through their injected providers, plus a devnet-only test wallet kept in the page's local storage. Wallets don't inject into `chrome-extension://` pages, so signing happens on the local server's page, which then reports the receipt back to the extension.

## 3-minute demo script

| Time | What happens |
|---|---|
| 0:00–0:20 | "It's 11 pm, there's a ₦165,000 phone in your Konga cart, and January is No-Buy month." Show the live Konga page with the yellow tag peeking in. |
| 0:20–0:55 | Open the tag: "Skip it, and ₦165,000 stays yours." Switch between 1y, 3y and 5y. Gold ₦1.1M, Dollars ₦550k, Kept as naira ₦165k. "That's the naira's fall, in CoinGecko's own NGN history. Same span for every jar, and losses show as losses. Past results don't predict future ones." |
| 0:55–1:20 | Demo shop, product page then checkout: the tag opens by itself on the order total. Press **Skip it, stack it** in practice mode: "Added to your Gold jar. No wallet needed." |
| 1:20–2:10 | Switch to real mode. The stack page shows "Put $120.93 into Gold", then the fair-price check: "Fair price: 0.1% over CoinGecko", with the token verified by CoinGecko (XAUt0 by Tether) and the Jupiter route. Sign with the wallet on devnet, then open the receipt on Solana Explorer and point at the memo. Then the mainnet dry run: the real Jupiter swap plus memo in one transaction, simulated, with its size and compute units. |
| 2:10–2:40 | The jar: things you didn't buy, worth today, streak, No-Buy January calendar, receipts, **Make them real**, share card. |
| 2:40–3:00 | Close: CoinGecko history in the shopper's currency, RWA mints, and the onchain fair-price check; Jupiter v2 plus Memo on Solana. "It runs from this README with no keys." |

## Tests

```bash
npm test          # 48 unit tests: price parsing in 19 formats, 13 shop page structures,
                  # the what-if maths, jar totals and streaks, memo round-trip,
                  # Jupiter /build -> one v0 transaction that fits in 1,232 bytes, fair-price check
npm run e2e       # real Chromium with the unpacked extension: onboarding, sticker,
                  # practice skip, checkout total, jar, stack page, devnet receipt, mainnet dry run
npm run e2e -- --real-shop   # also live shops: Konga (NGN), Flipkart (INR), ColourPop (USD)
```

## Price detection

In order of trust:
1. Cart and checkout totals: shop adapters, then a generic "Order total / Total / Amount due" reader.
2. Shop adapters for Amazon, Jumia, Flipkart, Mercado Libre and eBay.
3. schema.org Product JSON-LD (most Shopify, WooCommerce and Magento shops, plus Konga).
4. Open Graph `product:price` meta tags.
5. schema.org microdata.

A bare "$" follows the shop's country (pesos on `.com.ar`), and every price can be corrected by hand on the tag.

## Privacy

- Only the amount and currency leave the browser, to CoinGecko through your own local server, or to CoinGecko's public API directly.
- The jar, your settings and the product names stay in `chrome.storage` on your machine.
- Onchain, a receipt holds the jar, the amount and a salted hash, never what the item was.

## Honest limits

- Devnet has no Jupiter, so devnet skips are receipts, not swaps. The swap itself is shown with the mainnet dry run.
- Tokenized S&P 500 history starts in July 2025, so for 3 and 5 years the S&P row is labelled "Token history starts Jul 2025".
- Amazon's markup varies by region and A/B test. The adapter is covered by fixtures, but Amazon served this project's headless test browser an empty price block, so live Amazon is unverified. Use "Not the right price?" if a price is misread.
- Unbought isn't financial advice. You choose the jar.

## Project layout

```
extension/          MV3 extension, no build step (load unpacked)
  lib/              shared, tested modules: money, detect, whatif, jar, receipt, fair, coingecko, service, assets
  content.js        finds the price; content-ui.js draws the tag in a closed shadow root
  background.js     data (local server -> public CoinGecko -> snapshot), jar storage, stack page hand-off
  popup.*, jar.*    onboarding, jar, settings
server/             local API: keeps keys server-side, builds transactions (Node, no framework)
web/                stack page (wallet signing) and the demo shop
scripts/            snapshot, devnet sponsor, e2e
test/               node --test
```

Everything here was built during the hackathon, from 11 Dec 2026.

## License

MIT. The Archivo font is under the SIL Open Font License.
