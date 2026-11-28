const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const get = u => fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'ar' }, signal: AbortSignal.timeout(25000) }).then(r => r.text());
(async () => { const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n')); W(); process.on('unhandledRejection', e => { L.push('UNHANDLED ' + e.message); W(); }); try {
  const sm = await get('https://raydan.net/sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  L.push('locs ' + locs.length); L.push(locs.slice(0, 40).join('\n')); W();
  const home = await get('https://raydan.net/');
  const ids = [...new Set([...home.matchAll(/(storeId|store_id|ownerid|"id")["']?\s*[:=]\s*["']?(\d{6,10})/gi)].map(m => m[1] + '=' + m[2]))].slice(0, 8);
  const toks = [...new Set([...home.matchAll(/public_[A-Za-z0-9]{20,}/g)].map(m => m[0]))].slice(0, 3);
  L.push('ids ' + ids.join(' ') + ' | tokens ' + toks.join(' ')); W();
  const prod = locs.find(u => /\/products\/[^/]+-p\d+|\/products\/[^/]+$/.test(u) && !/perfumes$|bukhoor$|gift-set$|scarfs$|perfume-for/.test(u)) || locs[5];
  for (const u of locs.filter(u => /-p\d+$/.test(u)).slice(0, 2).concat([prod])) {
    const t = await get(u);
    L.push('## ' + u + ' len ' + t.length + ' ld ' + (t.match(/application\/ld\+json/g) || []).length + ' og:price ' + ((t.match(/property="product:price:amount" content="([^"]+)"/) || [])[1] || '-') + ' cur ' + ((t.match(/property="product:price:currency" content="([^"]+)"/) || [])[1] || '-') + ' title ' + ((t.match(/<title[^>]*>([^<]{0,90})/) || [])[1] || '').trim() + ' ogimg ' + ((t.match(/property="og:image" content="([^"]+)"/) || [])[1] || '-').slice(0, 90));
    const ld = (t.match(/<script type="application\/ld\+json"[^>]*>([\s\S]{0,700})/) || [])[1]; if (ld) L.push('ld: ' + ld.replace(/\s+/g, ' ').slice(0, 600)); W();
  }
  for (const tk of toks) for (const id of ids.map(x => x.split('=')[1]).slice(0, 3)) { try { const r = await fetch(`https://app.ecwid.com/api/v3/${id}/products?limit=2&token=${tk}`, { signal: AbortSignal.timeout(20000) }); const t = await r.text(); L.push('api ' + id + ' ' + r.status + ' ' + t.slice(0, 500)); W(); } catch (e) { L.push('api err ' + e.message); } }
  } catch (e) { L.push('ERR ' + e.stack); } W(); console.log(L.join('\n')); })();
