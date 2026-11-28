const fs=require('fs');const OUT=process.env.OUT||'probe-out';fs.mkdirSync(OUT,{recursive:true});
const UA = 'Mozilla/5.0 (compatible; QarinBot/1.0; +https://abtkar2011-bot.github.io/Qarin/about.html)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const okUrl = u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ''));
const pack = (x, extra) => [String(x.t).replace(/[<>]/g, ' '), x.p, okUrl(x.i) ? x.i : '', x.u, x.tags.toLowerCase(), x.o || 0, x.r || 0, x.n || 0];
async function get(url, tries = 3, extra = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: Object.assign({ 'user-agent': UA, 'accept-language': 'en' }, extra), signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (r.ok) return await r.text();
    } catch (e) { /* نعيد المحاولة */ }
    await sleep(1500 * (i + 1));
  }
  return null;
}
async function raydan() {
  // ريدان انتقل من زد إلى Ecwid (raydan.net، نوفمبر 2026). نقرأ المنتجات من واجهة Ecwid العامة
  // بالتوكن العام اللي في صفحتهم (نفس اللي يستخدمه متصفح أي زائر)، والأسعار بالريال العماني
  const B = 'https://raydan.net';
  const home = (await get(B + '/')) || '';
  const tok = (home.match(/public_[A-Za-z0-9]{20,}/) || [])[0], sid = (home.match(/ownerid["']?\s*[:=]\s*["']?(\d{6,10})/i) || [])[1];
  if (!tok || !sid) throw new Error('raydan: no Ecwid token/store id');
  const api = q => get(`https://app.ecwid.com/api/v3/${sid}/${q}${q.includes('?') ? '&' : '?'}token=${tok}`).then(t => JSON.parse(t || '{}'));
  const cats = {};
  for (const c of (await api('categories?limit=100')).items || []) cats[c.id] = [c.nameTranslated && c.nameTranslated.en || c.name, c.nameTranslated && c.nameTranslated.ar].filter(Boolean).join(' | ');
  const clean = x => String(x || '').replace(/\s+I\s+/g, ' · ').replace(/\s+/g, ' ').trim();
  const all = [];
  for (let off = 0; off < 2000; off += 100) {
    const [en, ar] = await Promise.all([api(`products?enabled=true&limit=100&offset=${off}`), api(`products?enabled=true&limit=100&offset=${off}&lang=ar`)]);
    const arName = {}; (ar.items || []).forEach(x => { arName[x.id] = clean(x.name); });
    for (const x of en.items || []) {
      if (!x.inStock || !(x.price > 0) || !x.url) continue;
      const u = String(x.url).replace(/^https:\/\/raydan\.net\/(?!ar\/)/, B + '/ar/');   // صفحة المنتج بالعربي
      all.push({ t: clean(x.name), p: x.price, i: x.hdThumbnailUrl || x.imageUrl || '', u, o: x.compareToPrice > x.price ? x.compareToPrice : 0,
        tags: ['raydan | ريدان | دار ريدان للعطور', arName[x.id], ...(x.categoryIds || []).map(id => cats[id])].filter(Boolean).join(' | ') });
    }
    if ((en.items || []).length < 100) break;
  }
  console.log('raydan', all.length);
  return { updated: new Date().toISOString(), cur: 'OMR', store: B, brands: [], items: all.map(pack) };
}

(async()=>{let out;try{const d=await raydan();const ok=d.items.filter(r=>okUrl(r[3]));out={n:d.items.length,okUrls:ok.length,sample:d.items.slice(0,6),disc:d.items.filter(r=>r[5]>0).length};}catch(e){out={err:e.stack}}fs.writeFileSync(OUT+'/report.txt',JSON.stringify(out,null,1));console.log(JSON.stringify(out).slice(0,3000));})();
