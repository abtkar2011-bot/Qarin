const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const S = { copper: 'https://copperroastery.com', souqalbon: 'https://souqalbon.com', bunalqassab: 'https://www.bunalqassab.com/ar', epanda: 'https://www.epandaom.com', fooh: 'https://fooh.store',
  mahaseel: 'https://mahaseelalbon.com', muthalath: 'https://www.muthalathstore.com', barista: 'https://barista-oman.kushk.om', rawasi: 'https://www.rawasiom.com', sura: 'https://www.suraroastery.om',
  yield: 'https://yield-oman.kyte.site', spirithub: 'https://www.spirithubcafe.com' };
const PATHS = ['', '/contact', '/contactus', '/contact-us', '/pages/contact', '/about-us', '/ar/contactus'];
const BAD = /^(p|reel|reels|explore|stories|accounts|tv|share|sharer|direct|developer|about|legal|static|web)$/i;
(async () => { const out = {};
  await Promise.all(Object.entries(S).map(async ([k, B]) => {
    const found = {}; let status = [];
    for (const p of PATHS) { try { const r = await fetch(B + p, { headers: { 'user-agent': UA, 'accept-language': 'ar,en' }, redirect: 'follow', signal: AbortSignal.timeout(20000) }); status.push(p + ':' + r.status); if (!r.ok) continue; const t = await r.text();
      for (const m of t.matchAll(/instagram\.com\/(?:#!\/)?([A-Za-z0-9_.]{2,30})/gi)) { const h = m[1].replace(/\.$/, ''); if (!BAD.test(h)) found[h.toLowerCase()] = (found[h.toLowerCase()] || new Set()).add(p || '/'); } } catch (e) { status.push(p + ':ERR'); } }
    out[k] = { site: B, instagram: Object.fromEntries(Object.entries(found).map(([h, s]) => [h, [...s]])), status: status.slice(0, 4).join(' ') };
  }));
  fs.writeFileSync(OUT + '/report.txt', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); })();
