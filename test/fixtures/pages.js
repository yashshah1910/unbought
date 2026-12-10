// Trimmed page structures for the detector tests. Each keeps only the
// markup the detector reads, modelled on each shop's live pages.
export const PAGES = {
  amazonProduct: {
    loc: { hostname: 'www.amazon.com', pathname: '/dp/B0D1XD1ZV3', href: 'https://www.amazon.com/dp/B0D1XD1ZV3' },
    html: `<html><head><title>Amazon.com: Apple AirPods 4</title></head><body>
      <span id="productTitle"> Apple AirPods 4 Wireless Earbuds </span>
      <div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">$129.00</span><span aria-hidden="true">$129<sup>00</sup></span></span></div>
      <div id="imgTagWrapperId"><img id="landingImage" src="https://m.media-amazon.com/images/I/airpods.jpg"></div>
      <div class="a-carousel"><span class="a-price"><span class="a-offscreen">$9.99</span></span></div>
    </body></html>`,
    expect: { amount: 129, currency: 'USD', title: 'Apple AirPods 4 Wireless Earbuds', source: 'adapter:amazon', kind: 'product' },
  },
  amazonIndia: {
    loc: { hostname: 'www.amazon.in', pathname: '/dp/B0CX', href: 'https://www.amazon.in/dp/B0CX' },
    html: `<body><span id="productTitle">boAt Airdopes</span>
      <div id="corePriceDisplay_desktop_feature_div"><span class="a-price"><span class="a-offscreen">₹1,299.00</span></span></div></body>`,
    expect: { amount: 1299, currency: 'INR', source: 'adapter:amazon' },
  },
  amazonCart: {
    loc: { hostname: 'www.amazon.co.uk', pathname: '/gp/cart/view.html', href: 'https://www.amazon.co.uk/gp/cart/view.html' },
    html: `<body><div id="sc-subtotal-amount-activecart"><span class="a-price"><span class="a-offscreen">£214.98</span></span></div></body>`,
    expect: { amount: 214.98, currency: 'GBP', source: 'adapter:amazon:cart', kind: 'checkout', title: 'Your cart' },
  },
  jumia: {
    loc: { hostname: 'www.jumia.com.ng', pathname: '/oraimo-freepods-4-123.html', href: 'https://www.jumia.com.ng/oraimo-freepods-4-123.html' },
    html: `<body><h1 class="-fs20 -pts -pbxs">Oraimo FreePods 4 ANC</h1>
      <div class="-hr -mtxs -pvs"><span class="-b -ubpt -tal -fs24 -prxs">₦ 45,000</span><span class="-tal -gy5 -lthr -fs16">₦ 61,000</span></div></body>`,
    expect: { amount: 45000, currency: 'NGN', title: 'Oraimo FreePods 4 ANC', source: 'adapter:jumia' },
  },
  flipkart: {
    loc: { hostname: 'www.flipkart.com', pathname: '/nothing-phone/p/itm', href: 'https://www.flipkart.com/nothing-phone/p/itm' },
    html: `<body><h1><span class="VU-ZEz">Nothing Phone (3a)</span></h1><div class="Nx9bqj CxhGGd">₹24,999</div></body>`,
    expect: { amount: 24999, currency: 'INR', title: 'Nothing Phone (3a)', source: 'adapter:flipkart' },
  },
  mercadolibreAr: {
    loc: { hostname: 'articulo.mercadolibre.com.ar', pathname: '/MLA-1', href: 'https://articulo.mercadolibre.com.ar/MLA-1' },
    html: `<body><h1 class="ui-pdp-title">Zapatillas Running</h1>
      <div class="ui-pdp-price__second-line"><meta itemprop="price" content="89999"><span class="andes-money-amount__currency-symbol">$</span><span class="andes-money-amount__fraction">89.999</span></div></body>`,
    expect: { amount: 89999, currency: 'ARS', title: 'Zapatillas Running', source: 'adapter:mercadolibre' },
  },
  shopifyJsonLd: {
    loc: { hostname: 'www.allbirds.com', pathname: '/products/mens-tree-runners', href: 'https://www.allbirds.com/products/mens-tree-runners' },
    html: `<head><script type="application/ld+json">{"@context":"http://schema.org/","@type":"Product","name":"Men's Tree Runners","image":["https://cdn.shopify.com/runners.png"],"offers":[{"@type":"Offer","price":"100.00","priceCurrency":"USD","availability":"http://schema.org/InStock"}]}</script></head><body></body>`,
    expect: { amount: 100, currency: 'USD', title: "Men's Tree Runners", image: 'https://cdn.shopify.com/runners.png', source: 'json-ld' },
  },
  jsonLdGraph: {
    loc: { hostname: 'shop.example.de', pathname: '/p/1', href: 'https://shop.example.de/p/1' },
    html: `<head><script type="application/ld+json">not json</script><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Product","Thing"],"name":"Jacke","offers":{"@type":"AggregateOffer","lowPrice":"129,95","priceCurrency":"EUR"}}]}</script></head>`,
    expect: { amount: 129.95, currency: 'EUR', title: 'Jacke', source: 'json-ld' },
  },
  ogMeta: {
    loc: { hostname: 'store.example.com', pathname: '/item', href: 'https://store.example.com/item' },
    html: `<head><meta property="og:title" content="Desk Lamp"><meta property="og:image" content="/lamp.jpg"><meta property="product:price:amount" content="49.50"><meta property="product:price:currency" content="GBP"></head>`,
    expect: { amount: 49.5, currency: 'GBP', title: 'Desk Lamp', image: 'https://store.example.com/lamp.jpg', source: 'meta' },
  },
  microdata: {
    loc: { hostname: 'tienda.example.com.mx', pathname: '/x', href: 'https://tienda.example.com.mx/x' },
    html: `<body><div itemscope itemtype="https://schema.org/Product"><span itemprop="name">Mochila</span><div itemprop="offers" itemscope itemtype="https://schema.org/Offer"><span itemprop="price" content="1299.00">$1,299</span><meta itemprop="priceCurrency" content="MXN"></div></div></body>`,
    expect: { amount: 1299, currency: 'MXN', title: 'Mochila', source: 'microdata' },
  },
  genericCheckout: {
    loc: { hostname: 'shop.example.com', pathname: '/checkout', href: 'https://shop.example.com/checkout' },
    html: `<body><table><tr><td>Subtotal</td><td>$90.00</td></tr><tr><td>Shipping</td><td>$5.00</td></tr><tr><th>Order total</th><td><strong>$95.00</strong></td></tr></table></body>`,
    expect: { amount: 95, currency: 'USD', kind: 'checkout', source: 'total' },
  },
  inlineTotal: {
    loc: { hostname: 'shop.example.com', pathname: '/cart', href: 'https://shop.example.com/cart' },
    html: `<body><div class="summary"><p>Total: ₦ 61,500</p></div></body>`,
    expect: { amount: 61500, currency: 'NGN', kind: 'checkout' },
  },
  nothing: {
    loc: { hostname: 'news.example.com', pathname: '/story', href: 'https://news.example.com/story' },
    html: `<body><p>The total cost of the bridge was $4bn.</p></body>`,
    expect: null,
  },
};
