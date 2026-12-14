// قارِن — بيانات صفحة الأدمن (مشفّرة بكلمة السر ADMIN_PASS من أسرار GitHub).
//   node tools/admin/build.js <partners> <out-dir>
// تشفير: PBKDF2-SHA256 (310 ألف دورة) ← مفتاح AES-256-GCM. بدون كلمة السر الملف ما ينقرأ.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const [, , PARTNERS = 'partners', OUT = 'adminout'] = process.argv;
const ROOT = path.resolve(__dirname, '../..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const NAME = {}, GROUP = {};
for (const m of html.matchAll(/^\s*([a-z0-9]+):\s*\{\s*name:\s*'([^']+)'/gm)) NAME[m[1]] = m[2];
for (const m of html.matchAll(/^\s*([a-z0-9]+): Object\.assign\(\{ file: 'data\/p\/[a-z0-9]+\.json'[^}]*\}, (PERF|COFFEE)_FEED[,)]/gm)) GROUP[m[1]] = m[2] === 'PERF' ? 'عطور' : 'قهوة';
const FEEDS = [...html.matchAll(/^\s*([a-z0-9]+):[^\n]*?file: 'data\/p\/([a-z0-9]+)\.json'/gm)].map(m => m[1]);
const readJ = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

const idx = readJ(path.join(PARTNERS, 'index.json'), {}) || {};
const run = readJ(process.env.STATUS_FILE || '/tmp/qarin_status.json', null);
// متاجر انضافت أو انحذفت من صفحة الأدمن
const LOCAL = readJ(path.join(ROOT, 'stores_local.json'), {}) || {};
const OFFSET = new Set(LOCAL.off || []);
for (const [k, v] of Object.entries(LOCAL.added || {})) { NAME[k] = NAME[k] || v.name; GROUP[k] = GROUP[k] || (v.section === 'coffee' ? 'قهوة' : 'عطور'); }
const pe = readJ('embout/pe/index.json', null);
const deals = readJ('seoout/data/deals.json', null);
const coupons = readJ('coupons.json', null);
const now = Date.now();
const stores = [...new Set([...FEEDS, ...Object.keys(LOCAL.added || {}), ...Object.keys(idx)])].filter(k => !OFFSET.has(k)).map(k => {
  const i = idx[k], st = run && run.stores && run.stores[k], pr = pe && pe.stores && pe.stores[k];
  const age = i && i.updated ? (now - Date.parse(i.updated)) / 864e5 : null;
  const status = !i ? 'off' : st && !st.ok ? 'warn' : age > 1.5 ? 'warn' : 'ok';
  return { k, name: NAME[k] || k, group: GROUP[k] || 'متاجر', n: i ? i.n : 0, updated: i ? i.updated : null, age: age == null ? null : +age.toFixed(2),
    prints: pr ? pr.ok : 0, status, msg: st && st.ok && st.healed ? 'صلّح نفسه تلقائياً (' + st.healed + ') — يفضّل أحد يحدّث قارئه' : st && !st.ok ? st.msg + (st.removed ? ' — انشال من الموقع' : st.age != null ? ` — نعرض قائمة عمرها ${st.age} يوم` : '') : (!i ? 'ما له قائمة (مقفل أو ما تحدّث من أكثر من 3 أيام)' : '') };
}).concat([...OFFSET].map(k => ({ k, name: NAME[k] || k, group: GROUP[k] || 'متاجر', n: 0, updated: null, age: null, prints: 0, status: 'removed', msg: 'محذوف من صفحة الأدمن' })))
  .sort((a, b) => ({ off: 0, warn: 1, ok: 2, removed: 3 })[a.status] - ({ off: 0, warn: 1, ok: 2, removed: 3 })[b.status] || b.n - a.n);

const c = coupons && Array.isArray(coupons.coupons) ? coupons.coupons : [];
const data = {
  built: new Date().toISOString(),
  run: process.env.GITHUB_RUN_ID ? `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : '',
  event: process.env.GITHUB_EVENT_NAME || '',
  steps: { partners: process.env.ST_PARTNERS || '', prints: process.env.ST_PRINTS || '', seo: process.env.ST_SEO || '', aliexpress: process.env.ST_ALI || '' },
  stores,
  totals: { products: stores.reduce((a, s) => a + s.n, 0), storesOn: stores.filter(s => s.n).length, prints: pe ? Object.values(pe.stores).reduce((a, s) => a + (s.ok || 0), 0) : 0, printsOn: !!(pe && pe.dim) },
  coupons: { n: c.length, updated: coupons && coupons.updated },
  deals: deals ? deals.items.slice(0, 10) : [],
  pages: fs.existsSync('seoout/compare') ? fs.readdirSync('seoout/compare').filter(f => f.endsWith('.html') && f !== 'index.html').length : 0,
};

fs.mkdirSync(OUT, { recursive: true });
// ملخص صحة المتاجر للتقرير الأسبوعي (فرع health-out). بدون روابط ولا تعليقات ولا إحصائيات الزوار.
{
  const clean = m => String(m || '').replace(/https?:\/\/\S+/g, '[رابط]').slice(0, 140);
  const day = { at: data.built, event: data.event, run: data.run, steps: data.steps, products: data.totals.products, storesOn: data.totals.storesOn,
    prints: data.totals.prints, coupons: data.coupons.n, pages: data.pages, deals: deals ? deals.items.length : 0,
    warn: stores.filter(s => s.status === 'warn').map(s => s.k), off: stores.filter(s => s.status === 'off').map(s => s.k),
    fresh: !!(run && run.stores),   // المتاجر انقرت فعلاً في هالتشغيل (مو نشر سريع بقوائم محفوظة)
    healed: run && run.stores ? Object.keys(run.stores).filter(k => run.stores[k].ok && run.stores[k].healed) : [] };
  const prev = readJ(process.env.HEALTH_PREV || '/tmp/hp/log.json', []);
  // نخلي التشغيلات اليومية الحقيقية سنة كاملة (لأرشيف التقارير)، والنشر السريع أسبوعين بس
  const realRun = d => d.fresh != null ? d.fresh : d.event !== 'push';
  const log = (Array.isArray(prev) ? prev : []).concat([day]).filter(d => Date.parse(d.at) > now - (realRun(d) ? 400 : 14) * 864e5).slice(-1500);
  fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log));
  fs.writeFileSync(path.join(OUT, 'health.json'), JSON.stringify({ ...day, stores: stores.map(s => ({ k: s.k, name: s.name, group: s.group, n: s.n, age: s.age, prints: s.prints, status: s.status, msg: clean(s.msg) })) }, null, 1));
  data.reports = buildReports(log, visitorsHistory());
}

// ===== 📑 أرشيف التقارير (اليومية والأسبوعية) — داخل بيانات الأدمن المشفّرة بس =====
// الزوار باليوم ينحفظون في كاش GitHub (adminhist) مو في الفرع العام، عشان الإحصائيات تبقى للأدمن بس
function visitorsHistory() {
  const dir = process.env.ADMIN_HIST || 'adminhist';
  fs.mkdirSync(dir, { recursive: true });
  const vis = readJ(path.join(dir, 'visitors.json'), {}) || {};
  const qs = readJ(process.env.STATS_FILE || '/tmp/qstats.json', null);
  if (qs && Array.isArray(qs.perDay)) {
    for (const x of qs.perDay) if (x && /^\d{4}-\d{2}-\d{2}$/.test(x.day)) vis[x.day] = Object.assign(vis[x.day] || {}, { u: +x.u || 0 });
    const today = new Date(now + 4 * 3600e3).toISOString().slice(0, 10);
    vis[today] = Object.assign(vis[today] || {}, { s: +qs.searches || 0, v: +qs.visits || 0, t: +qs.visitors || 0, r: +qs.ratings || 0 });
  }
  fs.writeFileSync(path.join(dir, 'visitors.json'), JSON.stringify(vis));
  return vis;
}
function buildReports(log, vis) {
  const dayOf = iso => new Date(Date.parse(iso) + 4 * 3600e3).toISOString().slice(0, 10);
  const shift = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);
  const real = d => d.fresh != null ? d.fresh : d.event !== 'push';
  const nm = k => NAME[k] || k;
  const byDay = new Map();
  for (const d of log) if (d && d.at && real(d)) byDay.set(dayOf(d.at), d);   // آخر تحديث حقيقي في كل يوم
  const days = [...byDay.keys()].sort();
  const snap = d => { for (let i = 0; i < 3; i++) { const v = vis[shift(d, -i)]; if (v && v.s != null) return v; } return null; };
  const daily = days.map((dd, i) => {
    const d = byDay.get(dd), p = i ? byDay.get(days[i - 1]) : null, v = vis[dd] || {}, a = snap(dd), b = snap(shift(dd, -1));
    return { day: dd, products: d.products, dProducts: p ? d.products - p.products : null, storesOn: d.storesOn, coupons: d.coupons, deals: d.deals, pages: d.pages, prints: d.prints,
      warn: (d.warn || []).map(nm), off: (d.off || []).map(nm), healed: (d.healed || []).map(nm),
      failed: Object.entries(d.steps || {}).filter(([, x]) => x === 'failure').map(([k]) => k),
      visitors: v.u != null ? v.u : null, searches: a && b && a !== b ? a.s - b.s : null };
  });
  const weeks = new Map();
  for (const r of daily) { const dt = new Date(r.day + 'T00:00:00Z'); const ws = shift(r.day, -dt.getUTCDay()); (weeks.get(ws) || weeks.set(ws, []).get(ws)).push(r); }
  const weekly = [...weeks.entries()].map(([ws, rs]) => {
    const last = rs[rs.length - 1], first = rs[0];
    let vsum = 0, vdays = 0; for (let i = 0; i < 7; i++) { const v = vis[shift(ws, i)]; if (v && v.u != null) { vsum += v.u; vdays++; } }
    const a = snap(shift(ws, 6)) || snap(last.day), b = snap(shift(ws, -1));
    const uniq = xs => [...new Set(xs)];
    return { from: ws, to: shift(ws, 6), runs: rs.length, products: last.products, dProducts: first.dProducts != null ? last.products - (first.products - first.dProducts) : last.products - first.products,
      storesOn: last.storesOn, coupons: last.coupons, visitors: vdays ? vsum : null, searches: a && b && a !== b ? a.s - b.s : null,
      problems: uniq(rs.flatMap(r => [...r.warn, ...r.off])), healed: uniq(rs.flatMap(r => r.healed)), failedDays: rs.filter(r => r.failed.length).length };
  });
  return { daily: daily.reverse(), weekly: weekly.reverse() };
}
const pass = process.env.ADMIN_PASS || '';
if (!pass) {
  fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify({ v: 1, missing: true }));
  console.log('ADMIN_PASS not set: admin data not published');
} else {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), iter = 310000;
  const key = crypto.pbkdf2Sync(pass, salt, iter, 32, 'sha256');
  const ci = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([ci.update(JSON.stringify(data), 'utf8'), ci.final(), ci.getAuthTag()]);
  fs.writeFileSync(path.join(OUT, 'data.json'), JSON.stringify({ v: 1, iter, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') }));
  console.log('admin data encrypted:', stores.length, 'stores');
}
