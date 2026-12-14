const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const get = async u => { try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(25000) }); return { s: r.status, u: r.url, t: await r.text() }; } catch (e) { return { s: 0, t: '', e: e.message }; } };
(async () => { W();
  for (const B of ['https://www.justfashionnow.com']) {
    const h = await get(B + '/');
    const t = h.t;
    L.push(`next_f=${(t.match(/__next_f/g) || []).length} nuxt=${/__NUXT__/.test(t)} initial=${/__INITIAL_STATE__|window\.__[A-Z_]+__\s*=/.test(t)}`);
    for (const k of ['"price"', 'salePrice', 'sale_price', '"productId"', 'goodsId', '"spu"', 'href="https']) {
      const i = t.indexOf(k); L.push(`${k} at ${i}: ${i >= 0 ? t.slice(Math.max(0, i - 250), i + 350).replace(/\s+/g, ' ') : ''}`);
    }
    const links = [...new Set([...t.matchAll(/href="(https:\/\/www\.justfashionnow\.com\/[^"#?]{3,100})"/g)].map(m => m[1]))];
    L.push('links ' + links.length + ': ' + links.slice(0, 40).join(' '));
    const scripts = [...t.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => m[1]).slice(0, 10); L.push('scripts: ' + scripts.join(' '));
    W();
  }
})();
// 1797256121
