// قارِن يشتغل بروحه: يرسل الستوري والتقرير والتنبيهات كـ Issues في GitHub (توصلك على الإيميل)، ويضيف أكواد المتاجر من نموذج.
//   MODE=story|build|weekly|code  node tools/autopilot/autopilot.js
// ما يحتاج أي مفتاح غير GITHUB_TOKEN اللي يعطيه GitHub للتشغيل نفسه.
const fs = require('fs');
const path = require('path');

const REPO = process.env.GITHUB_REPOSITORY || 'abtkar2011-bot/Qarin';
const TOKEN = process.env.GITHUB_TOKEN || '';
const MODE = process.env.MODE || '';
const SITE = 'https://abtkar2011-bot.github.io/Qarin/';
const ROOT = path.resolve(__dirname, '../..');
const BOT = 'github-actions[bot]';

async function api(method, p, body, raw) {
  const r = await fetch('https://api.github.com' + p, {
    method,
    headers: { authorization: 'Bearer ' + TOKEN, accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'content-type': 'application/json', 'user-agent': 'qarin-autopilot' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${(await r.text()).slice(0, 300)}`);
  if (r.status === 204) return null;
  return raw ? r.text() : r.json();
}
const rawFile = async (file, ref) => { try { return JSON.parse(await api('GET', `/repos/${REPO}/contents/${file}?ref=${ref}`, null, true)); } catch (e) { console.log('no', file, 'on', ref, e.message); return null; } };

// ===== Issues =====
async function openBotIssues() {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const got = await api('GET', `/repos/${REPO}/issues?state=open&creator=${encodeURIComponent(BOT)}&per_page=100&page=${page}`);
    all.push(...got.filter(i => !i.pull_request));
    if (got.length < 100) break;
  }
  return all;
}
async function ensureLabels() {
  for (const [name, color, description] of [['تقرير', '0E8A5F', 'تقارير قارِن الآلية'], ['مشكلة', 'D93F0B', 'تنبيه من قارِن'], ['كود', '1D76DB', 'كود خصم حصري لمتجر']]) {
    try { await api('POST', `/repos/${REPO}/labels`, { name, color, description }); } catch (e) { /* موجود */ }
  }
}
async function issue(title, body, labels, open) {
  const found = (open || await openBotIssues()).find(i => i.title === title);
  if (found) return found;
  // نذكر صاحب المستودع عشان يشترك في الموضوع ويوصله إيميل مع كل تعليق جديد
  const made = await api('POST', `/repos/${REPO}/issues`, { title, body: body + `\n\n@${REPO.split('/')[0]}`, labels });
  console.log('opened issue', made.number, title);
  return made;
}
const comment = (n, body) => api('POST', `/repos/${REPO}/issues/${n}/comments`, { body });
const closeIssue = (n, reason = 'completed') => api('PATCH', `/repos/${REPO}/issues/${n}`, { state: 'closed', state_reason: reason });

const omanDate = (d = new Date()) => new Date(d.getTime() + 4 * 3600e3).toISOString().slice(0, 10);
const num = n => Number(n || 0).toLocaleString('en-US');
const rial = n => (Math.round(Number(n) * 1000) / 1000).toFixed(3) + ' ر.ع.';

// ===== الستوري اليومية =====
async function story() {
  const ok = process.env.RUN_CONCLUSION === 'success';
  const it = await issue('📸 ستوري اليوم', 'كل يوم تنزل هني ستوري جديدة لانستقرام من بحث حقيقي في قارِن.\n\nنزّل الصورة من التعليق وانشرها في الستوري.', ['تقرير']);
  if (!ok) {
    await comment(it.number, `### ⚠️ ستوري ${omanDate()} ما انعملت\nبكرة تنعمل من جديد بروحها.\n\nالتفاصيل: ${process.env.RUN_URL || ''}`);
    return;
  }
  const br = await api('GET', `/repos/${REPO}/branches/story-out`);
  const sha = br.commit.sha;
  const img = `https://raw.githubusercontent.com/${REPO}/${sha}/story.jpg`;
  const s = await rawFile('story.json', sha) || {};
  const lines = [`### 📸 ستوري ${s.date || omanDate()}`];
  if (s.name) lines.push(`**${s.name}**` + (s.low && s.low.omr ? ` — أرخص سعر ${rial(s.low.omr)} من ${s.low.store || ''}` : '') + (s.save ? `، توفّر ${rial(s.save)}` : ''));
  lines.push('', `![ستوري اليوم](${img})`, '', `⬇️ الصورة كاملة: ${img}`);
  if (s.query) lines.push(`🔎 البحث في قارِن: ${SITE}?q=${encodeURIComponent(s.query)}`);
  await comment(it.number, lines.join('\n'));
  console.log('story posted', sha);
}

// ===== بعد كل تحديث للموقع: فشل؟ متجر خرب؟ متجر صلّح نفسه؟ =====
async function build() {
  const ok = process.env.RUN_CONCLUSION === 'success';
  let open = await openBotIssues();
  const FAIL = '⚠️ تحديث قارِن ما كمل';
  const failIssue = open.find(i => i.title === FAIL);
  if (!ok) {
    const body = `التحديث اللي بدأ ${omanDate(new Date(process.env.RUN_STARTED || Date.now()))} ما كمل.\n\nالموقع شغال عادي بآخر نسخة نجحت، والتحديث الجاي يحاول من جديد بروحه (مرة كل يوم).\n\nالتفاصيل: ${process.env.RUN_URL || ''}`;
    if (failIssue) await comment(failIssue.number, 'ما كمل مرة ثانية.\n\n' + body);
    else await issue(FAIL, body + '\n\nلو تكرر 3 أيام ورا بعض، يحتاج أحد يشوف التفاصيل.', ['مشكلة'], open);
    return;
  }
  if (failIssue) { await comment(failIssue.number, `✅ رجع التحديث يشتغل (${omanDate()}).`); await closeIssue(failIssue.number); }

  const h = await rawFile('health.json', 'health-out');
  const log = await rawFile('log.json', 'health-out');
  if (!h || !Array.isArray(log) || log.length < 2) return;
  // نقارن بس تشغيلات قرت المتاجر فعلاً. النشر السريع (بعد رفع ملف أو كود) يستخدم القوائم المحفوظة وما عنده حالة المتاجر،
  // فلو قارنّاه كان التنبيه يفتح ويتسكّر ويرجع يفتح كل يوم.
  const real = d => d && (d.fresh != null ? d.fresh : d.event !== 'push');
  if (!real(h)) { console.log('quick publish: no store check'); return; }
  const prev = log.slice(0, -1).reverse().find(real);
  if (!prev) return;
  const bad = new Set([...(h.warn || []), ...(h.off || [])]);
  const wasBad = new Set([...(prev.warn || []), ...(prev.off || [])]);
  const healed = new Set(h.healed || []), wasHealed = new Set(prev.healed || []);
  const byK = Object.fromEntries((h.stores || []).map(s => [s.k, s]));
  const name = k => (byK[k] && byK[k].name) || k;
  const tBad = k => `🔧 متجر ${name(k)} ما يتحدث`;
  const tHeal = k => `🩹 متجر ${name(k)} غيّر موقعه وقارِن صلّحه بنفسه`;
  open = await openBotIssues();
  for (const k of bad) {
    if (wasBad.has(k)) continue;
    const s = byK[k] || {};
    const off = (h.off || []).includes(k);
    await issue(tBad(k), [
      `**${name(k)}** ${off ? 'انشال من الموقع' : 'ما قدرنا نحدّث أسعاره'} — ${s.msg || ''}`,
      '',
      'وش يصير الحين:',
      '- قارِن جرّب يقرأ المتجر بكل الطرق المعروفة (Shopify وWooCommerce وغيرها) وما زبط.',
      '- لو المتجر رجع، قارِن يرجّعه بروحه وهذا التنبيه يتسكّر.',
      '- القائمة القديمة تبقى 3 أيام بالكثير، بعدها المتجر ينشال والموقع يكمل عادي.',
      '',
      'لو طوّل أكثر من أسبوع: يمكن المتجر حاط حماية أو سكّر، ويحتاج أحد يعدّل قارئه في `tools/partners/build.js`.',
    ].join('\n'), ['مشكلة'], open);
  }
  for (const k of wasBad) {
    if (bad.has(k)) continue;
    const it = open.find(i => i.title === tBad(k));
    if (it) { await comment(it.number, `✅ ${name(k)} رجع يشتغل (${num(byK[k] && byK[k].n)} منتج).`); await closeIssue(it.number); }
  }
  for (const k of healed) {
    if (wasHealed.has(k)) continue;
    const s = byK[k] || {};
    await issue(tHeal(k), `**${name(k)}** غيّر نظام موقعه أو عنوانه، وقارِن لقى طريقة ثانية يقرأه فيها بروحه.\n\n${s.msg || ''}\n\nالمنتجات: ${num(s.n)} — والمتجر ظاهر في الموقع عادي. ما يحتاج تسوي شي.`, ['تقرير'], open);
  }
  for (const k of wasHealed) {
    if (healed.has(k)) continue;
    const it = open.find(i => i.title === tHeal(k));
    if (it) await closeIssue(it.number);
  }
  if (h.event === 'schedule') await daily(h, prev);
}

// ===== التقرير اليومي (بعد التحديث اليومي) =====
const STATS = 'https://qarin-ebay.abtkar2011.workers.dev/stats';
async function daily(h, prev) {
  let st = null;
  try { st = await (await fetch(STATS, { signal: AbortSignal.timeout(20000) })).json(); } catch (e) { console.log('stats', e.message); }
  const days = (st && st.perDay) || [];
  const today = days[days.length - 1], yest = days[days.length - 2];
  const d = h.products - ((prev && prev.products) || h.products);
  const probs = (h.stores || []).filter(x => x.status !== 'ok' && x.status !== 'removed');
  const healed = (h.stores || []).filter(x => (h.healed || []).includes(x.k));
  const L = [
    `### 📅 ${omanDate()}`,
    '',
    `- **المنتجات:** ${num(h.products)} (${d >= 0 ? '+' : ''}${num(d)} عن آخر تحديث)`,
    `- **المتاجر الشغالة:** ${h.storesOn} من ${(h.stores || []).filter(x => x.status !== 'removed').length}`,
    `- **الكوبونات:** ${num(h.coupons)} — **العروض:** ${num(h.deals)}`,
    st ? `- **الزوار:** أمس ${num(yest && yest.u)} — اليوم لين الحين ${num(today && today.u)} — الكل ${num(st.visitors)}` : '- **الزوار:** ما قدرت أقرأ الإحصائيات اليوم',
    st ? `- **عمليات البحث من البداية:** ${num(st.searches)}${st.ratings ? ` — **التقييم:** ${st.avgStars} من 5 (${num(st.ratings)})` : ''}` : null,
    '',
    probs.length ? '**متاجر فيها مشكلة:**' : '✅ كل المتاجر شغالة',
    ...probs.map(x => `- ${x.status === 'off' ? '⛔' : '⚠️'} ${x.name}: ${x.msg || ''}`),
    healed.length ? '\n**صلّحت نفسها:** ' + healed.map(x => x.name).join('، ') : null,
    '',
    `التفاصيل وكلمات البحث: ${SITE}admin/`,
  ].filter(x => x !== null);
  const it = await issue('📊 التقرير اليومي', 'كل يوم بعد تحديث قارِن ينزل هني تقرير اليوم.', ['تقرير']);
  await comment(it.number, L.join('\n'));
}

// ===== التقرير الأسبوعي =====
async function weekly() {
  const h = await rawFile('health.json', 'health-out');
  const log = await rawFile('log.json', 'health-out') || [];
  if (!h) throw new Error('no health.json');
  const since = Date.now() - 7 * 864e5;
  const week = log.filter(d => Date.parse(d.at) >= since);
  const first = week[0] || h;
  const runs = async wf => {
    const iso = new Date(since).toISOString().slice(0, 10);
    const r = await api('GET', `/repos/${REPO}/actions/workflows/${wf}/runs?created=%3E%3D${iso}&per_page=100`);
    const sch = r.workflow_runs.filter(x => x.event === 'schedule');
    return { all: sch.length, ok: sch.filter(x => x.conclusion === 'success').length };
  };
  const fr = await runs('feed.yml').catch(() => null), sr = await runs('story.yml').catch(() => null);
  const diff = h.products - (first.products || h.products);
  const probs = (h.stores || []).filter(s => s.status !== 'ok' && s.status !== 'removed');
  const healedWeek = [...new Set(week.flatMap(d => d.healed || []))];
  const name = k => ((h.stores || []).find(s => s.k === k) || {}).name || k;
  const L = [
    `## 📊 تقرير قارِن — أسبوع ${omanDate(new Date(since))} إلى ${omanDate()}`,
    '',
    `- **المنتجات:** ${num(h.products)} (${diff >= 0 ? '+' : ''}${num(diff)} عن بداية الأسبوع)`,
    `- **المتاجر الشغالة:** ${h.storesOn} من ${(h.stores || []).filter(x => x.status !== 'removed').length}`,
    `- **الكوبونات:** ${num(h.coupons)} — **صفحات المقارنة:** ${num(h.pages)} — **العروض:** ${num(h.deals)}`,
    `- **بصمات الصور (البحث بالصورة):** ${num(h.prints)}`,
    fr ? `- **التحديث اليومي:** نجح ${fr.ok} من ${fr.all}` : null,
    sr ? `- **الستوري اليومية:** انعملت ${sr.ok} من ${sr.all}` : null,
    '',
    probs.length ? '### متاجر تحتاج انتباه' : '### ✅ كل المتاجر شغالة',
    '',
    ...probs.map(s => `- ${s.status === 'off' ? '⛔' : '⚠️'} **${s.name}**: ${s.msg || (s.age ? `آخر تحديث قبل ${s.age} يوم` : '')}`),
    healedWeek.length ? `\n### 🩹 صلّحت نفسها هالأسبوع\n${healedWeek.map(k => '- ' + name(k)).join('\n')}` : null,
    '',
    `الزوار وكلمات البحث والكليكات: في صفحة الأدمن ${SITE}admin/`,
    'أرباح الأفلييت (Admitad وعلي إكسبرس): من لوحة كل شركة، ما تنقرأ من هني.',
  ].filter(x => x !== null);
  const it = await issue('📊 التقرير الأسبوعي', 'كل سبت ينزل هني تقرير الأسبوع.', ['تقرير']);
  await comment(it.number, L.join('\n'));
}

// ===== كود خصم من نموذج =====
function storesFromSite() {
  // المتاجر العمانية اللي نقرأها (نفس جدول «قارِن يصلّح نفسه») + أسماءها العربية من الموقع
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const NAME = {};
  for (const m of html.matchAll(/^\s*([a-z0-9]+):\s*\{\s*name:\s*'([^']+)'/gm)) NAME[m[1]] = NAME[m[1]] || m[2];
  const { HOME } = require('../partners/build.js');
  const out = {};
  for (const [k, [base]] of Object.entries(HOME)) out[k] = { name: NAME[k] || k, home: base + '/' };
  return out;
}
function parseForm(body) {
  const f = {};
  for (const part of String(body || '').split(/^###\s+/m).slice(1)) {
    const nl = part.indexOf('\n');
    // كل خانة سطر واحد: ناخذ أول سطر مو فاضي (وأي شي بعده مثل توقيع أو خط فاصل نتجاهله)
    const k = part.slice(0, nl).trim(), v = (part.slice(nl + 1).split(/\r?\n/).map(x => x.trim()).find(Boolean) || '');
    f[k] = /^_No response_$/.test(v) ? '' : v;
  }
  return f;
}
const toLatin = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim();
async function code() {
  const n = Number(process.env.ISSUE_NUMBER);
  const f = parseForm(process.env.ISSUE_BODY);
  const stores = storesFromSite();
  const errs = [];
  const key = (String(f['المتجر'] || '').match(/\(([a-z0-9]+)\)\s*$/) || [])[1];
  const st = key && stores[key];
  if (!st) errs.push('اختار المتجر من القائمة.');
  const del = /حذف/.test(f['وش تبي'] || '');
  const c = toLatin(f['الكود']).toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(c) && !(del && !c)) errs.push('الكود لازم يكون من 3 إلى 20 حرف إنجليزي أو رقم (بدون مسافات).');
  let x = toLatin(f['الخصم']).replace(/\s|٪/g, '%').replace(/%+/g, '%');
  if (/^\d{1,2}(\.\d)?$/.test(x)) x += '%';
  if (!del && !/^\d{1,2}(\.\d)?%$/.test(x)) errs.push('الخصم اكتبه رقم مثل 10% .');
  const e = toLatin(f['ينتهي بتاريخ']);
  const today = new Date().toISOString().slice(0, 10);
  if (e && (!/^\d{4}-\d{2}-\d{2}$/.test(e) || isNaN(Date.parse(e)) || e < today)) errs.push('تاريخ الانتهاء اكتبه بهالشكل 2027-01-31 (أو خلّه فاضي).');
  if (errs.length) {
    await comment(n, '❌ ما انضاف الكود:\n' + errs.map(x => '- ' + x).join('\n') + '\n\nعدّل الطلب (Edit) وبيتجرب من جديد بروحه.');
    return false;
  }
  const file = path.join(ROOT, 'coupons_local.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = Array.isArray(data.coupons) ? data.coupons : [];
  const rest = list.filter(o => !(o.pk === key && (!c || String(o.c).toUpperCase() === c)));
  let msg;
  if (del) {
    if (rest.length === list.length) { await comment(n, `ما لقيت كود ${c || ''} لـ ${st.name} عشان أحذفه.`); return false; }
    msg = `🗑️ ${c ? `انحذف الكود ${c} من ${st.name}` : `انحذفت كل أكواد ${st.name}`}. بيختفي من قارِن خلال 10 دقايق تقريباً.`;
  } else {
    rest.push({ t: `خصم ${x} من ${st.name} لزوار قارِن`, c, u: st.home, s: st.name, pk: key, x, ...(e ? { e } : {}), a: today });
    msg = `✅ انضاف كود **${c}** (خصم ${x}) لـ ${st.name}${e ? ' — ينتهي ' + e : ''}.\n\nبيطلع في قارِن على منتجات ${st.name} وفي صفحة الكوبونات خلال 10 دقايق تقريباً (ولو التحديث اليومي شغال وقتها، بعد ما يخلص): ${SITE}coupons.html`;
  }
  data.coupons = rest;
  fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
  fs.writeFileSync('/tmp/code_msg.txt', msg);
  console.log('coupons now', rest.length);
  return true;
}
// ===== إضافة / حذف / إرجاع متجر من نموذج =====
const LOCAL_FILE = path.join(ROOT, 'stores_local.json');
const readLocal = () => { try { const d = JSON.parse(fs.readFileSync(LOCAL_FILE, 'utf8')); return { added: d.added || {}, off: d.off || [] }; } catch (e) { return { added: {}, off: [] }; } };
const writeLocal = d => fs.writeFileSync(LOCAL_FILE, JSON.stringify({ added: d.added, off: [...new Set(d.off)] }, null, 1) + '\n');
const bareHost = u => { try { return new URL(u).host.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
function allStores() {
  // كل المتاجر: من الموقع نفسه + اللي انضافت من الأدمن
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const out = {};
  for (const m of html.matchAll(/^\s*([a-z0-9]+):\s*\{\s*name:\s*'([^']+)'/gm)) out[m[1]] = out[m[1]] || { name: m[2], home: '' };
  const { HOME } = require('../partners/build.js');
  for (const [k, [b]] of Object.entries(HOME)) out[k] = Object.assign(out[k] || { name: k }, { home: b });
  for (const [k, v] of Object.entries(readLocal().added)) out[k] = { name: v.name, home: v.home, added: true };
  return out;
}
function findStore(txt) {
  const all = allStores(), t = String(txt || '').trim(), low = t.toLowerCase(), h = bareHost(/^https?:/i.test(t) ? t : 'https://' + t);
  const norm = x => String(x).replace(/[ً-ْـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '').trim();
  for (const [k, v] of Object.entries(all)) {
    if (k === low || norm(v.name) === norm(t) || v.name.toLowerCase() === low || (h && v.home && bareHost(v.home) === h)) return [k, v];
  }
  return null;
}
async function detectCur(origin) {
  try {
    const r = await fetch(origin + '/', { headers: { 'user-agent': 'Mozilla/5.0 (compatible; QarinBot/1.0)' }, signal: AbortSignal.timeout(20000) });
    const t = (await r.text()).slice(0, 400000);
    const m = t.match(/Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})"/) || t.match(/"currency_code"\s*:\s*"([A-Z]{3})"/) || t.match(/property="og:price:currency"\s+content="([A-Z]{3})"/) || t.match(/"priceCurrency"\s*:\s*"([A-Z]{3})"/);
    return m ? m[1] : 'OMR';
  } catch (e) { return 'OMR'; }
}
async function store() {
  const n = Number(process.env.ISSUE_NUMBER);
  const f = parseForm(process.env.ISSUE_BODY);
  const L = readLocal();
  const say = async (m, close) => { await comment(n, m); if (close) await closeIssue(n, 'not_planned'); return false; };
  if (f['رابط المتجر'] !== undefined) {
    // ➕ إضافة
    let u; try { u = new URL(/^https?:/i.test(f['رابط المتجر']) ? f['رابط المتجر'] : 'https://' + f['رابط المتجر']); } catch (e) { u = null; }
    if (!u || u.protocol !== 'https:' || !/\./.test(u.host)) return say('❌ الرابط مو صحيح. لازم يبدأ بـ https:// (عدّل الطلب وبيتجرب من جديد).');
    const name = String(f['اسم المتجر بالعربي'] || '').replace(/[<>&"'`\\]/g, '').trim().slice(0, 40);
    if (name.length < 2) return say('❌ اكتب اسم المتجر.');
    const section = /قهو/.test(f['القسم'] || '') ? 'coffee' : 'perfume';
    const have = findStore(u.origin) || findStore(name);
    if (have) {
      if (L.off.includes(have[0])) return say(`المتجر «${have[1].name}» موجود بس محذوف. استخدم نموذج «حذف أو إرجاع متجر» واختار «إرجاع».`, true);
      return say(`المتجر «${have[1].name}» موجود في قارِن من قبل ✅`, true);
    }
    const all = allStores();
    let key = bareHost(u.origin).split('.')[0].replace(/[^a-z0-9]/g, '').slice(0, 20) || 'store';
    if (/^\d/.test(key)) key = 's' + key;
    for (let i = 2; all[key]; i++) key = key.replace(/\d+$/, '') + i;
    const cur = await detectCur(u.origin);
    if (!['OMR', 'USD', 'AED', 'SAR'].includes(cur)) return say(`❌ أسعار المتجر بعملة ${cur}، وقارِن يدعم بس الريال العماني والدولار والدرهم والريال السعودي.`, true);
    const b = require('../partners/build.js');
    const tags = name + ' | ' + bareHost(u.origin).split('.')[0];
    b.HOME[key] = [u.origin, tags, cur];
    let r = null; try { r = await b.autoStore(key, 5, null); } catch (e) { r = null; }
    if (!r || !r.data) return say(r && r.blocked
      ? `❌ ما قدرت أضيف «${name}»: موقعه حاط حماية تمنع قراءة الأسعار، وقارِن ما يتخطاها. الحل إنك تطلب منهم يسمحون لقارِن.`
      : `❌ ما قدرت أقرأ منتجات «${name}» (جربت Shopify وWooCommerce وOdoo وEcwid وبيانات المنتجات). ممكن الموقع مبني بطريقة ما نعرفها، ويحتاج أحد يكتب له قارئ خاص.`, true);
    L.added[key] = { name, home: new URL(r.data.store || u.origin).origin, section, cur, tags, via: r.via, at: new Date().toISOString().slice(0, 10) };
    writeLocal(L);
    const ex = r.data.items.slice(0, 3).map(x => `- ${String(x[0]).slice(0, 70)} — ${x[1]} ${cur}`).join('\n');
    fs.writeFileSync('/tmp/code_msg.txt', `✅ انضاف «${name}» لقسم ${section === 'coffee' ? 'القهوة' : 'العطور'}: لقيت ${r.data.items.length} منتج (${r.via}).\n\nأمثلة:\n${ex}\n\nبيطلع في قارِن خلال ربع ساعة تقريباً، ويتحدّث كل يوم مع باقي المتاجر.`);
    fs.writeFileSync('/tmp/only.txt', key);
    return true;
  }
  // 🗑️ حذف أو ↩️ إرجاع
  const hit = findStore(f['المتجر']);
  if (!hit) return say(`❌ ما لقيت متجر اسمه «${String(f['المتجر'] || '').slice(0, 40)}». اكتب اسمه مثل ما يطلع في قارِن، أو رابط موقعه.`);
  const [key, v] = hit;
  const { HOME } = require('../partners/build.js');
  if (!HOME[key] && !L.added[key] && !['vperfumes', 'dermazone'].includes(key)) return say(`«${v.name}» مو من متاجر قارِن الشريكة، فما ينشال من هني.`, true);
  if (/رجا|رجع|ارجاع|إرجاع/.test(f['وش تبي'] || '')) {
    if (!L.off.includes(key)) return say(`«${v.name}» موجود وشغال، ما يحتاج إرجاع ✅`, true);
    L.off = L.off.filter(x => x !== key); writeLocal(L);
    fs.writeFileSync('/tmp/code_msg.txt', `↩️ رجع «${v.name}». بيطلع في قارِن خلال ربع ساعة تقريباً.`);
    fs.writeFileSync('/tmp/only.txt', key);
    return true;
  }
  if (L.off.includes(key)) return say(`«${v.name}» محذوف من قبل.`, true);
  L.off.push(key); writeLocal(L);
  fs.writeFileSync('/tmp/code_msg.txt', `🗑️ انشال «${v.name}» من قارِن. بيختفي خلال 10 دقايق تقريباً.\n\nتقدر ترجّعه أي وقت من نموذج «حذف أو إرجاع متجر».`);
  return true;
}
async function codeDone() {
  const n = Number(process.env.ISSUE_NUMBER);
  await comment(n, fs.readFileSync('/tmp/code_msg.txt', 'utf8'));
  await closeIssue(n);
}

if (require.main === module) (async () => {
  if (!TOKEN) throw new Error('GITHUB_TOKEN missing');
  if (!['code', 'code-done', 'store'].includes(MODE)) await ensureLabels();
  const fn = { story, build, weekly, code, store, 'code-done': codeDone, daily: async () => {
    const h = await rawFile('health.json', 'health-out'), log = await rawFile('log.json', 'health-out') || [];
    const real = d => d && (d.fresh != null ? d.fresh : d.event !== 'push');
    await daily(h, log.slice(0, -1).reverse().find(real));
  } }[MODE];
  if (!fn) throw new Error('unknown MODE ' + MODE);
  const r = await fn();
  if (MODE === 'code' || MODE === 'store') {
    let only = ''; try { only = fs.readFileSync('/tmp/only.txt', 'utf8').trim(); } catch (e) { /* */ }
    fs.writeFileSync(process.env.GITHUB_OUTPUT || '/tmp/gh_out', `changed=${r ? 'yes' : 'no'}\nonly=${/^[a-z0-9]+$/.test(only) ? only : ''}\n`, { flag: 'a' });
  }
})().catch(e => { console.error(e); process.exit(1); });

module.exports = { parseForm, storesFromSite, toLatin, findStore, allStores };
