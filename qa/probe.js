const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const S = { bunalqassab: ['https://www.bunalqassab.com/ar', 'https://www.bunalqassab.com/en', 'https://www.bunalqassab.com/ar/contactus', 'https://www.bunalqassab.com/ar/aboutus'],
  mahaseel: ['https://mahaseelalbon.com', 'https://mahaseelalbon.com/ar', 'https://mahaseelalbon.com/contactus', 'https://mahaseelalbon.com/ar/contactus'],
  rawasi: ['https://www.rawasiom.com', 'https://www.rawasiom.com/ar', 'https://www.rawasiom.com/contact', 'https://www.rawasiom.com/about'],
  sura: ['https://www.suraroastery.om', 'https://www.suraroastery.om/ar', 'https://www.suraroastery.om/contactus', 'https://www.suraroastery.om/ar/contactus'],
  yield: ['https://yield-oman.kyte.site'], muthalath: ['https://www.muthalathstore.com/'] };
(async () => { const out = {};
  await Promise.all(Object.entries(S).map(async ([k, urls]) => { const found = {}; const st = [];
    for (const u of urls) { try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'ar,en' }, redirect: 'follow', signal: AbortSignal.timeout(20000) }); st.push(r.status); const t = (await r.text()).replace(/\\\//g, '/');
      for (const m of t.matchAll(/(?:instagram\.com|instagr\.am)\/(?:#!\/)?([A-Za-z0-9_.]{2,30})/gi)) { const h = m[1].replace(/\.$/, '').toLowerCase(); if (!/^(p|reel|reels|explore|stories|accounts|tv|share|direct|developer|about|legal|static|web)$/.test(h)) found[h] = (found[h] || 0) + 1; }
      for (const m of t.matchAll(/(snapchat\.com\/add\/[A-Za-z0-9_.-]+|wa\.me\/\d+|tiktok\.com\/@[A-Za-z0-9_.]+|x\.com\/[A-Za-z0-9_]+|twitter\.com\/[A-Za-z0-9_]+)/gi)) found['other:' + m[1].toLowerCase()] = 1;
    } catch (e) { st.push('ERR'); } }
    out[k] = { found, st: st.join(',') }; }));
  fs.writeFileSync(OUT + '/report.txt', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); })();
