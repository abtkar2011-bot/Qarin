const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
(async () => { const L = [];
  for (const u of ['https://raydanuae.com/ar-om/', 'https://raydanuae.com/', 'https://raydanuae.com/sitemap_products.xml', 'https://raydanuae.com/sitemap.xml', 'https://raydan.om/', 'https://www.raydanuae.com/ar-om/']) {
    try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'ar' }, redirect: 'follow', signal: AbortSignal.timeout(25000) }); const t = await r.text();
      L.push(['##', u, r.status, r.url, 'len', t.length, 'closed:', /هذا المتجر غير متاح|store is (not|un)available/i.test(t), 'title:', ((t.match(/<title[^>]*>([^<]{0,90})/i) || [])[1] || '').trim(), 'products:', (t.match(/\/products\//g) || []).length].join(' '));
      if (/sitemap/.test(u)) L.push(t.slice(0, 600));
    } catch (e) { L.push('## ' + u + ' ERR ' + e.message); } }
  fs.writeFileSync(OUT + '/report.txt', L.join('\n')); console.log(L.join('\n')); })();
