const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
(async () => { const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n')); W();
  for (const [u, lang] of [['https://www.muthalathstore.com/shop', 'en'], ['https://www.muthalathstore.com/shop/page/2', 'en'], ['https://www.muthalathstore.com/ar/shop', 'ar'], ['https://muthalathstore.com/shop', 'en'], ['https://www.muthalathstore.com/sitemap.xml', 'en'],
    ['https://artalofficial.com/wp-json/wc/store/products?per_page=5', 'en'], ['https://artalofficial.com/wp-json/wc/store/v1/products?per_page=5', 'en'], ['https://artalofficial.com/', 'en']]) {
    try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': lang }, redirect: 'follow', signal: AbortSignal.timeout(30000) }); const t = await r.text();
      L.push(['##', u, r.status, r.url, 'len', t.length, 'cart_forms', (t.match(/oe_product_cart/g) || []).length, 'currency', (t.match(/oe_currency_value/g) || []).length, 'title', ((t.match(/<title[^>]*>([^<]{0,80})/i) || [])[1] || '').trim(), 'cf', /cloudflare|cf-ray|challenge/i.test(t) || !!r.headers.get('cf-ray'), 'server', r.headers.get('server')].join(' '));
      if (/wp-json/.test(u)) L.push(t.slice(0, 500));
      if (/shop$/.test(u) && t.length < 3000) L.push(t.slice(0, 800));
    } catch (e) { L.push('## ' + u + ' ERR ' + e.message); } W(); }
  console.log(L.join('\n')); })();
