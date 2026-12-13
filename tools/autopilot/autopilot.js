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
  const it = await issue('📸 ستوري اليوم', 'كل يوم الساعة 8 بالليل تقريباً تنزل هني ستوري جديدة لانستقرام من بحث حقيقي في قارِن.\n\nنزّل الصورة من التعليق وانشرها في الستوري.', ['تقرير']);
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
    const body = `التحديث اللي بدأ ${omanDate(new Date(process.env.RUN_STARTED || Date.now()))} ما كمل.\n\nالموقع شغال عادي بآخر نسخة نجحت، والتحديث الجاي يحاول من جديد بروحه (كل يوم الساعة 6 الصبح بتوقيت عمان).\n\nالتفاصيل: ${process.env.RUN_URL || ''}`;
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
  const probs = (h.stores || []).filter(s => s.status !== 'ok');
  const healedWeek = [...new Set(week.flatMap(d => d.healed || []))];
  const name = k => ((h.stores || []).find(s => s.k === k) || {}).name || k;
  const L = [
    `## 📊 تقرير قارِن — أسبوع ${omanDate(new Date(since))} إلى ${omanDate()}`,
    '',
    `- **المنتجات:** ${num(h.products)} (${diff >= 0 ? '+' : ''}${num(diff)} عن بداية الأسبوع)`,
    `- **المتاجر الشغالة:** ${h.storesOn} من ${(h.stores || []).length}`,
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
  const it = await issue('📊 التقرير الأسبوعي', 'كل سبت الصبح ينزل هني تقرير الأسبوع.', ['تقرير']);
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
async function codeDone() {
  const n = Number(process.env.ISSUE_NUMBER);
  await comment(n, fs.readFileSync('/tmp/code_msg.txt', 'utf8'));
  await closeIssue(n);
}

if (require.main === module) (async () => {
  if (!TOKEN) throw new Error('GITHUB_TOKEN missing');
  if (MODE !== 'code' && MODE !== 'code-done') await ensureLabels();
  const fn = { story, build, weekly, code, 'code-done': codeDone }[MODE];
  if (!fn) throw new Error('unknown MODE ' + MODE);
  const r = await fn();
  if (MODE === 'code') fs.writeFileSync(process.env.GITHUB_OUTPUT || '/tmp/gh_out', `changed=${r ? 'yes' : 'no'}\n`, { flag: 'a' });
})().catch(e => { console.error(e); process.exit(1); });

module.exports = { parseForm, storesFromSite, toLatin };
