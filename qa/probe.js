const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
(async () => { const L = []; const B = 'https://raydan.net';
  for (const p of ['/', '/ar', '/ar-om/', '/en', '/products.json?limit=3', '/sitemap.xml', '/sitemap_products.xml', '/robots.txt', '/wp-json/wc/store/products?per_page=2', '/collections/all']) {
    try { const r = await fetch(B + p, { headers: { 'user-agent': UA, 'accept-language': 'ar' }, redirect: 'follow', signal: AbortSignal.timeout(25000) }); const t = await r.text();
      const sig = ['shopify', 'salla', 'zid', 'woocommerce', 'odoo', 'wix', 'squarespace', 'magento', 'expandcart', 'youcan', 'kushk', 'kyte'].filter(s => t.toLowerCase().includes(s));
      L.push(['##', p, r.status, r.url, 'len', t.length, 'sig:', sig.join(','), 'title:', ((t.match(/<title[^>]*>([^<]{0,90})/i) || [])[1] || '').trim(), '/products/:', (t.match(/\/products\//g) || []).length, 'ld:', (t.match(/application\/ld\+json/g) || []).length, 'cur:', (t.match(/OMR|ر\.ع|AED|SAR|ريال/g) || []).slice(0, 3).join(',')].join(' '));
      if (/sitemap|robots|products\.json|wp-json/.test(p)) L.push(t.slice(0, 900));
      else { const links = [...new Set([...t.matchAll(/href="([^"]*\/(products|product|p|collections|categories|ar-om|om)\/[^"]*)"/g)].map(m => m[1]))].slice(0, 12); L.push('links: ' + links.join('  ')); }
    } catch (e) { L.push('## ' + p + ' ERR ' + e.message); } }
  fs.writeFileSync(OUT + '/report.txt', L.join('\n')); console.log(L.join('\n')); })();
