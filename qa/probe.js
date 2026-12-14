const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const get = async u => { try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en' }, redirect: 'follow', signal: AbortSignal.timeout(25000) }); return { s: r.status, u: r.url, t: await r.text() }; } catch (e) { return { s: 0, t: '', e: e.message }; } };
function findProducts(o, path = '', out = [], depth = 0) {
  if (!o || typeof o !== 'object' || depth > 14) return out;
  if (Array.isArray(o)) { if (o.length >= 4 && o.every(x => x && typeof x === 'object') && Object.keys(o[0]).some(k => /price/i.test(k)) && Object.keys(o[0]).some(k => /name|title/i.test(k))) out.push([path, o.length, Object.keys(o[0]).join(','), JSON.stringify(o[0]).slice(0, 700)]); o.slice(0, 3).forEach((x, i) => findProducts(x, path + '[' + i + ']', out, depth + 1)); return out; }
  for (const k of Object.keys(o)) findProducts(o[k], path + '.' + k, out, depth + 1);
  return out;
}
(async () => { W();
  for (const B of ['https://www.justfashionnow.com', 'https://www.stylewe.com']) {
    const h = await get(B + '/');
    const nd = (h.t.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/) || [])[1];
    L.push(`== ${B} next=${!!nd} len=${nd ? nd.length : 0}`);
    const links = [...new Set([...h.t.matchAll(/href="(\/[^"#?]{3,80})"/g)].map(m => m[1]))];
    L.push('  links: ' + links.slice(0, 60).join(' '));
    if (nd) { const d = JSON.parse(nd); L.push('  page=' + d.page + ' buildId=' + d.buildId + ' keys=' + Object.keys(d.props.pageProps || {}).join(',')); for (const p of findProducts(d).slice(0, 4)) L.push('  PROD ' + p.join(' | ')); }
    W();
    const cat = links.find(l => /dress/i.test(l)) || links.find(l => /categor|collection|c\//i.test(l));
    if (cat) {
      const c = await get(B + cat);
      const nd2 = (c.t.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/) || [])[1];
      L.push(`  CAT ${cat} ${c.s} next=${!!nd2} len=${c.t.length}`);
      if (nd2) { const d = JSON.parse(nd2); L.push('  page=' + d.page + ' keys=' + Object.keys(d.props.pageProps || {}).join(',')); for (const p of findProducts(d).slice(0, 4)) L.push('  PROD ' + p.join(' | ')); }
      const ap = [...new Set([...c.t.matchAll(/["'](\/api\/[^"']{3,120})["']/g)].map(m => m[1]))].slice(0, 15); L.push('  api: ' + ap.join(' '));
      const pl = [...new Set([...c.t.matchAll(/href="(\/[^"#?]*-p\d+[^"]*|\/product[^"]*)"/g)].map(m => m[1]))].slice(0, 5); L.push('  prodlinks: ' + pl.join(' '));
      W();
      if (pl[0]) { const p = await get(B + pl[0]); const ld = [...p.t.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1].slice(0, 500)); L.push(`  PRODUCT ${p.s} ld=${ld.length} ${ld.join(' || ').replace(/\s+/g, ' ')}`); }
    }
    W();
  }
})();
// 1797256057
