const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const get = async u => { try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(25000) }); return { s: r.status, u: r.url, t: await r.text(), h: Object.fromEntries(r.headers) }; } catch (e) { return { s: 0, t: '', e: e.message }; } };
(async () => { W();
  for (const B of ['https://www.justfashionnow.com', 'https://www.stylewe.com', 'https://www.noracora.com', 'https://www.kickscrew.com', 'https://www.sedarglobal.com/om-en']) {
    const o = new URL(B).origin;
    const h = await get(B + '/');
    L.push(`== ${B} home ${h.s} ${h.u} len=${h.t.length} server=${h.h && h.h.server} title=${(h.t.match(/<title>([^<]{0,80})/i) || [])[1]} shopify=${/cdn\.shopify|Shopify\.shop/.test(h.t)} ld=${(h.t.match(/application\/ld\+json/g) || []).length} cf=${/just a moment|cf-chl/i.test(h.t)}`); W();
    const pj = await get(o + '/products.json?limit=2');
    L.push(`  products.json ${pj.s} ${pj.t.slice(0, 120).replace(/\s+/g, ' ')}`);
    for (const sm of ['/sitemap.xml', '/sitemap_index.xml', '/robots.txt']) {
      const r = await get(o + sm);
      L.push(`  ${sm} ${r.s} ${r.t.slice(0, 300).replace(/\s+/g, ' ')}`);
    }
    W();
  }
})();
// 1797255847
