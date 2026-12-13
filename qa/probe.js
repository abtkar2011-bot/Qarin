const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
(async () => { const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n')); W();
  for (const u of ['https://copperroastery.com/', 'https://copperroastery.com/products.json?limit=5', 'https://www.copperroastery.com/products.json?limit=5', 'https://copperroastery.com/wp-json/wc/store/products?per_page=3', 'https://copperroastery.com/shop', 'https://copperroastery.com/sitemap.xml']) {
    try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(25000) }); const t = await r.text();
      const sig = ['shopify', 'salla', 'zid', 'woocommerce', 'odoo', 'wix', 'squarespace', 'ecwid', 'cloudflare', 'just a moment'].filter(s => t.toLowerCase().includes(s));
      L.push(['##', u, r.status, r.url, 'len', t.length, 'sig', sig.join(','), 'title', ((t.match(/<title[^>]*>([^<]{0,80})/i) || [])[1] || '').trim(), 'server', r.headers.get('server')].join(' '));
      if (/json|sitemap/.test(u)) L.push(t.slice(0, 700));
    } catch (e) { L.push('## ' + u + ' ERR ' + e.message); } W(); }
  console.log(L.join('\n')); })();
// 1797120577
