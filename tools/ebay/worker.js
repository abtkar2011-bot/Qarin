// قارِن — وسيط eBay (Cloudflare Worker)
// يحفظ مفاتيح eBay سرّية في السيرفر، ويرجّع لـ«قارِن» منتجات حقيقية.
// الأسرار المطلوبة في إعدادات الـWorker: EBAY_CLIENT_ID و EBAY_CLIENT_SECRET
// الأمان: الإحصائيات بمفتاح الأدمن بس (ADMIN_KEY)، حد لعدد الطلبات لكل IP، طلبات المواقع الثانية مرفوضة، و/meta ما يفتح عناوين داخلية
// ينشره GitHub بروحه من tools/ebay (ebay.yml)

let cachedToken = null; // { value, expires }

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };

// ===== الإحصائيات والتقييمات (قاعدة بيانات D1 باسم DB) =====
let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, day TEXT, vid TEXT, kind TEXT, q TEXT)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS ev_kind_day ON events (kind, day)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ratings (vid TEXT PRIMARY KEY, ts INTEGER, day TEXT, stars INTEGER, found TEXT, comment TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS tr_cache (q TEXT PRIMARY KEY, en TEXT, ts INTEGER)'),
  ]);
  tablesReady = true;
}
const omanDay = (offsetDays = 0) => new Date(Date.now() + 4 * 3600e3 - offsetDays * 86400e3).toISOString().slice(0, 10);
const validVid = v => typeof v === 'string' && /^[a-z0-9]{8,40}$/.test(v);

async function handleEvent(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return { error: 'bad json' }; }
  if (!validVid(b.vid) || !['visit', 'search'].includes(b.kind)) return { error: 'bad input' };
  const q = b.kind === 'search' ? String(b.q || '').trim().toLowerCase().slice(0, 60) : '';
  await env.DB.prepare('INSERT INTO events (ts, day, vid, kind, q) VALUES (?, ?, ?, ?, ?)').bind(Date.now(), omanDay(), b.vid, b.kind, q).run();
  return { ok: true };
}

async function handleRate(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return { error: 'bad json' }; }
  const stars = parseInt(b.stars, 10);
  if (!validVid(b.vid) || !(stars >= 1 && stars <= 5)) return { error: 'bad input' };
  const found = ['yes', 'some', 'no'].includes(b.found) ? b.found : '';
  const comment = String(b.comment || '').trim().slice(0, 300);
  await env.DB.prepare('INSERT INTO ratings (vid, ts, day, stars, found, comment) VALUES (?, ?, ?, ?, ?, ?) ' +
    'ON CONFLICT(vid) DO UPDATE SET ts = excluded.ts, day = excluded.day, stars = excluded.stars, found = excluded.found, comment = excluded.comment')
    .bind(b.vid, Date.now(), omanDay(), stars, found, comment).run();
  return { ok: true };
}

async function handleStats(env) {
  const since = omanDay(13);
  const [visits, searches, perDay, top, rate, dist, found, comments, today] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS c, COUNT(DISTINCT vid) AS u FROM events WHERE kind = 'visit'"),
    env.DB.prepare("SELECT COUNT(*) AS c FROM events WHERE kind = 'search'"),
    env.DB.prepare("SELECT day, COUNT(*) AS c, COUNT(DISTINCT vid) AS u FROM events WHERE kind = 'visit' AND day >= ? GROUP BY day ORDER BY day").bind(since),
    env.DB.prepare("SELECT q, COUNT(*) AS c FROM events WHERE kind = 'search' AND q != '' GROUP BY q ORDER BY c DESC LIMIT 10"),
    env.DB.prepare('SELECT COUNT(*) AS c, AVG(stars) AS a FROM ratings'),
    env.DB.prepare('SELECT stars, COUNT(*) AS c FROM ratings GROUP BY stars'),
    env.DB.prepare("SELECT found, COUNT(*) AS c FROM ratings WHERE found != '' GROUP BY found"),
    env.DB.prepare("SELECT stars, comment, day FROM ratings WHERE comment != '' ORDER BY ts DESC LIMIT 12"),
    env.DB.prepare("SELECT COUNT(DISTINCT vid) AS u FROM events WHERE kind = 'visit' AND day = ?").bind(omanDay()),
  ]);
  const one = r => (r.results && r.results[0]) || {};
  return {
    updated: new Date().toISOString(),
    visits: one(visits).c || 0, visitors: one(visits).u || 0, visitorsToday: one(today).u || 0,
    searches: one(searches).c || 0,
    perDay: perDay.results || [], topSearches: top.results || [],
    ratings: one(rate).c || 0, avgStars: one(rate).a ? Math.round(one(rate).a * 10) / 10 : 0,
    starsDist: dist.results || [], found: found.results || [], comments: comments.results || [],
  };
}


// ===== Etsy (السرّين ETSY_KEY و ETSY_SECRET) =====
async function handleEtsy(url, env) {
  const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
  if (!q) return { error: 'missing q' };
  if (!env.ETSY_KEY || !env.ETSY_SECRET) return { error: 'missing etsy secrets' };
  const headers = { 'x-api-key': env.ETSY_KEY + ':' + env.ETSY_SECRET };
  const base = 'https://openapi.etsy.com/v3/application/';
  const r = await fetch(base + 'listings/active?limit=100&sort_on=score&keywords=' + encodeURIComponent(q), { headers });
  if (!r.ok) return { error: 'etsy ' + r.status, detail: (await r.text()).slice(0, 300) };
  const list = ((await r.json()).results || []).filter(l => l.price && l.price.currency_code === 'USD').slice(0, 50);
  const imgs = {};
  if (list.length) {
    const r2 = await fetch(base + 'listings/batch?includes=Images&listing_ids=' + list.map(l => l.listing_id).join(','), { headers });
    if (r2.ok) for (const l of ((await r2.json()).results || [])) {
      const im = (l.images || [])[0];
      if (im) imgs[l.listing_id] = im.url_570xN || im.url_fullxfull || '';
    }
  }
  return { items: list.map(l => ({
    title: l.title, price: Math.round(l.price.amount / l.price.divisor * 100) / 100,
    url: 'https://www.etsy.com/listing/' + l.listing_id, image: imgs[l.listing_id] || '',
    favorites: l.num_favorers || 0,
  })) };
}

// ===== قراءة اسم المنتج من رابط يلصقه المستخدم =====
// عنوان خارجي عادي بس: بدون IP مباشر ولا localhost ولا منافذ غريبة ولا اسم مستخدم
function safeTarget(u) {
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return false;
  if (u.port && u.port !== '80' && u.port !== '443') return false;
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!h.includes('.') || /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|.*\.home\.arpa)$/.test(h)) return false;
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[') || /^0x/i.test(h)) return false;
  return true;
}
const decodeHtml = t => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
async function handleMeta(url) {
  let u;
  try { u = new URL(url.searchParams.get('url') || ''); } catch (e) { return { error: 'bad url' }; }
  if (!safeTarget(u)) return { error: 'bad url' };
  // نتبع التحويلات بنفسنا (4 بالكثير) ونتأكد من كل عنوان، عشان ما يتحوّل لعنوان داخلي
  let r = null;
  for (let hop = 0; hop < 5; hop++) {
    r = await fetch(u.toString(), {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', 'Accept-Language': 'en,ar;q=0.8' },
    });
    if (r.status < 300 || r.status >= 400) break;
    const loc = r.headers.get('location'); if (!loc || hop === 4) return { error: 'too many redirects' };
    try { u = new URL(loc, u); } catch (e) { return { error: 'bad url' }; }
    if (!safeTarget(u)) return { error: 'bad url' };
  }
  if (!r.ok) return { error: 'page ' + r.status };
  if (!/text\/html|application\/xhtml/i.test(r.headers.get('content-type') || '')) return { error: 'not a page' };
  if (!r.body) return { error: 'empty' };
  const reader = r.body.getReader(); const dec = new TextDecoder(); let html = '';
  while (html.length < 600000) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
  try { reader.cancel(); } catch (e) { /* تجاهل */ }
  const meta = name => {
    const a = html.match(new RegExp('<meta[^>]+(?:property|name)=["\']' + name + '["\'][^>]*content=["\']([^"\']+)', 'i'));
    const b = html.match(new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name)=["\']' + name + '["\']', 'i'));
    return decodeHtml((a && a[1]) || (b && b[1]) || '');
  };
  const t = html.match(/<title[^>]*>([^<]+)/i);
  return { title: (meta('og:title') || meta('twitter:title') || decodeHtml(t ? t[1] : '')).slice(0, 200), image: meta('og:image'), site: u.hostname };
}

// ===== علي إكسبرس: بحث مباشر (AliExpress Open Platform — Affiliate API) =====
// يحتاج أسرار في Cloudflare: ALI_APP_KEY و ALI_APP_SECRET (و ALI_TRACKING_ID اختياري لروابط الأفلييت)
async function aliSign(secret, params) {
  const str = Object.keys(params).sort().map(k => k + params[k]).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(str));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
const num2 = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^\d.]/g, '')); return isFinite(n) ? n : null; };
async function handleAli(url, env) {
  const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
  if (!q) return { error: 'missing q' };
  if (!env.ALI_APP_KEY || !env.ALI_APP_SECRET) return { error: 'missing aliexpress secrets' };
  const params = {
    app_key: env.ALI_APP_KEY, method: 'aliexpress.affiliate.product.query', sign_method: 'sha256',
    timestamp: String(Date.now()), format: 'json',
    keywords: q, page_no: '1', page_size: '50', target_currency: 'USD', target_language: 'EN', ship_to_country: 'OM',
  };
  const sort = url.searchParams.get('sort');
  if (['SALE_PRICE_ASC', 'SALE_PRICE_DESC', 'LAST_VOLUME_DESC'].includes(sort)) params.sort = sort;
  if (env.ALI_TRACKING_ID) params.tracking_id = env.ALI_TRACKING_ID;
  params.sign = await aliSign(env.ALI_APP_SECRET, params);
  const r = await fetch('https://api-sg.aliexpress.com/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: new URLSearchParams(params).toString(),
  });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch (e) { return { error: 'aliexpress ' + r.status, detail: text.slice(0, 300) }; }
  const resp = data.aliexpress_affiliate_product_query_response;
  if (!resp) return { error: 'aliexpress', detail: JSON.stringify(data).slice(0, 400) };
  const rr = resp.resp_result || {};
  const code = Number(rr.resp_code || 200);
  if (code !== 200) return code === 405 ? { items: [] } : { error: 'aliexpress ' + code, detail: String(rr.resp_msg || '').slice(0, 200) };
  let list = ((rr.result || {}).products || {}).product || [];
  if (!Array.isArray(list)) list = [list];
  return { items: list.map(p => ({
    id: String(p.product_id || ''),
    title: p.product_title || '',
    price: num2(p.target_sale_price) ?? num2(p.sale_price) ?? num2(p.target_app_sale_price),
    original: num2(p.target_original_price) ?? num2(p.original_price),
    image: p.product_main_image_url || '',
    url: p.promotion_link || p.product_detail_url || '',
    ratingPct: num2(p.evaluate_rate),
    orders: parseInt(p.lastest_volume || 0, 10) || 0,
    category: p.second_level_category_name || p.first_level_category_name || '',
    shipDays: p.ship_to_days ? String(p.ship_to_days) : '',
  })).filter(it => it.title && it.price > 0 && /^https:\/\//.test(it.url)) };
}

async function getToken(env) {
  if (cachedToken && cachedToken.expires > Date.now() + 60000) return cachedToken.value;
  const res = await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': 'Basic ' + btoa(env.EBAY_CLIENT_ID + ':' + env.EBAY_CLIENT_SECRET),
    },
    body: 'grant_type=client_credentials&scope=' + encodeURIComponent('https://api.ebay.com/oauth/api_scope'),
  });
  if (!res.ok) throw new Error('token ' + res.status + ': ' + (await res.text()).slice(0, 200));
  const data = await res.json();
  cachedToken = { value: data.access_token, expires: Date.now() + data.expires_in * 1000 };
  return cachedToken.value;
}

// ===== البحث بالصورة: Workers AI يتعرف على المنتج ويرجّع كلمات بحث إنجليزية =====
const IMG_PROMPT = 'What single product is shown in this photo? Reply with ONLY a short English online-shopping search query of 2 to 5 words, for example: wireless earbuds, men leather wallet, coffee grinder. No sentences, no punctuation.';
function cleanQuery(t) {
  t = String(t || '').split('\n')[0].toLowerCase()
    .replace(/\b(this is|it is|the image shows|image of|a photo of|photo of|picture of|search query|query|answer)\b/g, ' ')
    .replace(/[^a-z0-9 \-]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|a|an) /, '');
  return t.split(' ').filter(Boolean).slice(0, 6).join(' ');
}
async function handleImg(request, env) {
  if (request.method !== 'POST') return { error: 'use POST' };
  if (!env.AI) return { error: 'ai not connected' };
  const body = await request.json().catch(() => null);
  const b64 = body && typeof body.image === 'string' ? body.image.replace(/^data:image\/\w+;base64,/, '') : '';
  if (!b64 || b64.length > 1500000) return { error: 'bad image' };
  let bin; try { bin = atob(b64); } catch (e) { return { error: 'bad image' }; }
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // صورة حقيقية بس (JPEG / PNG / GIF / WEBP)، ما نحفظها في أي مكان
  const sig = (...b) => b.every((x, i) => bytes[i] === x);
  const isImg = sig(0xFF, 0xD8, 0xFF) || sig(0x89, 0x50, 0x4E, 0x47) || sig(0x47, 0x49, 0x46, 0x38) || (sig(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50);
  if (!isImg) return { error: 'bad image' };
  for (const model of ['@cf/llava-hf/llava-1.5-7b-hf', '@cf/unum/uform-gen2-qwen-500m']) {
    try {
      const out = await env.AI.run(model, { image: [...bytes], prompt: IMG_PROMPT, max_tokens: 24 });
      const q = cleanQuery(out && (out.description || out.response));
      if (q && q.length >= 3) return { query: q };
    } catch (e) { /* نجرب الموديل الثاني */ }
  }
  return { error: 'not recognized' };
}

// ===== ترجمة البحث بالذكاء الاصطناعي: «مساحات سيارة» ← car wiper blades =====
const TR_SYS = `You convert an online-shopping search, typed by a shopper in any language (usually Gulf or Omani Arabic dialect, sometimes with typos), into the best short English search query for AliExpress and eBay.
Rules:
- Reply with ONLY the English search query: 1 to 6 words, lowercase. No quotes, no punctuation, no explanation, no Arabic.
- Keep brand names, model names and numbers, sizes, colors, materials, gender or age, and the device the item is for.
- Drop filler words such as cheap, original, best, new, I want, buy, price.
- Use the normal product name that sellers use in their listings.
Examples:
مساحات سيارة => car wiper blades
زينة سيارة => car interior decoration
سماعات ابل => apple airpods
كفر ايفون 15 شفاف => clear iphone 15 case
لعبة سيارة => toy car
حلوى عمانية => omani halwa
مصر عماني => omani turban
كيبورد ميكانيكي => mechanical keyboard
شامبو للشعر الجاف => shampoo for dry hair
ابي جوال رخيص => smartphone
عطر عود فخم => oud perfume
اغراض مطبخ => kitchen accessories`;
const TR_MODELS = ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/meta/llama-3.1-8b-instruct-fast', '@cf/meta/llama-3.1-8b-instruct'];
function cleanTr(t) {
  t = String(t || '').trim().split('\n')[0];
  if (t.includes('=>')) t = t.split('=>').pop();
  if (/[\u0600-\u06FF]/.test(t)) return '';
  t = t.toLowerCase().replace(/^(english|query|search|answer)\s*:\s*/, '').replace(/[^a-z0-9 .+\-]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const w = t.split(' ').filter(Boolean);
  return w.length && w.length <= 7 ? w.join(' ') : '';
}
async function handleTr(url, env) {
  const q = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!q || !/\p{L}/u.test(q)) return { error: 'empty' };
  const key = q.toLowerCase();
  if (env.DB) {
    try {
      await ensureTables(env);
      const row = await env.DB.prepare('SELECT en FROM tr_cache WHERE q = ?').bind(key).first();
      if (row && row.en) return { en: row.en, cached: true };
    } catch (e) { /* نكمل بدون كاش */ }
  }
  if (!env.AI) return { error: 'ai not connected' };
  for (const model of TR_MODELS) {
    try {
      const out = await env.AI.run(model, { messages: [{ role: 'system', content: TR_SYS }, { role: 'user', content: q }], max_tokens: 24, temperature: 0 });
      const en = cleanTr(out && (typeof out.response === 'string' ? out.response : JSON.stringify(out.response || '')));
      if (en && en.length >= 2) {
        if (env.DB) { try { await env.DB.prepare('INSERT OR REPLACE INTO tr_cache (q, en, ts) VALUES (?, ?, ?)').bind(key, en, Date.now()).run(); } catch (e) { /* عادي */ } }
        return { en, model: model.split('/').pop() };
      }
    } catch (e) { /* نجرب الموديل اللي بعده */ }
  }
  return { error: 'not translated' };
}

const app = {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const json = (body, status = 200) => new Response(JSON.stringify(body), {
      status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600', ...CORS },
    });

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    if (path === '/event' || path === '/rate' || path === '/stats') {
      if (!env.DB) return json({ error: 'database not connected' }, 500);
      try {
        await ensureTables(env);
        if (path === '/stats') {
          return new Response(JSON.stringify(await handleStats(env)), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=20', ...CORS } });
        }
        if (request.method !== 'POST') return json({ error: 'use POST' }, 405);
        const out = path === '/event' ? await handleEvent(request, env) : await handleRate(request, env);
        return new Response(JSON.stringify(out), { status: out.error ? 400 : 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
      } catch (e) {
        return (console.error(e), json({ error: 'server error' }, 500));
      }
    }
    if (path === '/img') {
      try {
        const out = await handleImg(request, env);
        return new Response(JSON.stringify(out), { status: out.error ? 400 : 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
      } catch (e) { return (console.error(e), json({ error: 'server error' }, 500)); }
    }
    if (path === '/tr') {
      try {
        const out = await handleTr(url, env);
        return new Response(JSON.stringify(out), { status: out.error ? 400 : 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': out.error ? 'no-store' : 'public, max-age=86400', ...CORS } });
      } catch (e) { return (console.error(e), json({ error: 'server error' }, 500)); }
    }
    if (path === '/meta') {
      try { const out = await handleMeta(url); return json(out, out.error ? 400 : 200); }
      catch (e) { return (console.error(e), json({ error: 'server error' }, 502)); }
    }
    if (path === '/ali') {
      try { const out = await handleAli(url, env); return json(out, out.error ? 502 : 200); }
      catch (e) { return (console.error(e), json({ error: 'server error' }, 502)); }
    }
    if (path === '/etsy') {
      try {
        const out = await handleEtsy(url, env);
        return json(out, out.error ? 502 : 200);
      } catch (e) {
        return (console.error(e), json({ error: 'server error' }, 502));
      }
    }
    const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '8', 10)));
    if (!q) return json({ ok: true, msg: 'Qarin eBay proxy is running. Add ?q=headphones' });
    if (!env.EBAY_CLIENT_ID || !env.EBAY_CLIENT_SECRET) return json({ error: 'missing secrets' }, 500);

    try {
      const token = await getToken(env);
      // بس المنتجات اللي سعرها ثابت (مو مزاد) وتوصل لعمان
      const api = 'https://api.ebay.com/buy/browse/v1/item_summary/search?q=' + encodeURIComponent(q) + '&limit=' + limit + '&filter=' + encodeURIComponent('buyingOptions:{FIXED_PRICE},deliveryCountry:OM');
      const res = await fetch(api, {
        headers: {
          'Authorization': 'Bearer ' + token,
          'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US',
          'X-EBAY-C-ENDUSERCTX': 'contextualLocation=country%3DOM',
        },
      });
      if (!res.ok) return json({ error: 'ebay ' + res.status, detail: (await res.text()).slice(0, 300) }, 502);
      const data = await res.json();
      const items = (data.itemSummaries || []).filter(it => it.price && it.price.currency === 'USD').map(it => {
        const ship = (it.shippingOptions || [])[0];
        const shipCost = ship && ship.shippingCost && ship.shippingCost.currency === 'USD' ? parseFloat(ship.shippingCost.value) : null;
        return {
          title: it.title,
          price: parseFloat(it.price.value),
          original: it.marketingPrice && it.marketingPrice.originalPrice ? parseFloat(it.marketingPrice.originalPrice.value) : null,
          image: (it.image && it.image.imageUrl) || (it.thumbnailImages && it.thumbnailImages[0] && it.thumbnailImages[0].imageUrl) || '',
          url: it.itemWebUrl,
          sellerPct: it.seller && it.seller.feedbackPercentage ? parseFloat(it.seller.feedbackPercentage) : null,
          sellerScore: it.seller ? it.seller.feedbackScore || 0 : 0,
          freeShip: shipCost === 0,
          shipCost,
          condition: it.condition || '',
        };
      });
      return json({ items });
    } catch (e) {
      return (console.error(e), json({ error: 'server error' }, 502));
    }
  },
};

// ===================== حارس الأمان (قبل أي طلب) =====================
const SITE = 'https://abtkar2011-bot.github.io';
const MEM = new Map();   // احتياط لو ما فيه Rate Limiting binding
async function tooMany(env, binding, key, max) {
  try { if (env[binding] && typeof env[binding].limit === 'function') return !(await env[binding].limit({ key })).success; } catch (e) { /* نستخدم الاحتياط */ }
  const now = Date.now(), k = binding + ':' + key, h = MEM.get(k) || { t: now, n: 0 };
  if (now - h.t > 60e3) { h.t = now; h.n = 0; }
  h.n++; MEM.set(k, h); if (MEM.size > 10000) MEM.clear();
  return h.n > max;
}
function sameKey(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0;
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const ip = request.headers.get('CF-Connecting-IP') || 'x';
    const origin = request.headers.get('Origin');
    const cors = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Qarin-Key', Vary: 'Origin' };
    const deny = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Max-Age': '86400' } });
    // متصفح من موقع ثاني: مرفوض (السكربتات بدون Origin تمر، بس عليها الحد)
    if (origin && origin !== SITE) return deny(403, 'origin');
    if (path === '/stats') {
      // الإحصائيات للأدمن بس
      if (!env.ADMIN_KEY) return deny(503, 'not configured');
      if (!sameKey(request.headers.get('X-Qarin-Key') || '', env.ADMIN_KEY)) {
        if (await tooMany(env, 'RL_STRICT', 'k:' + ip, 10)) return deny(429, 'slow');
        return deny(401, 'auth');
      }
    } else {
      const strict = path === '/rate' || path === '/img' || path === '/meta';
      if (await tooMany(env, strict ? 'RL_STRICT' : 'RL', ip + (strict ? path : ''), strict ? 10 : 120)) return deny(429, 'slow');
    }
    const res = await app.fetch(request, env, ctx);
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    h.set('X-Content-Type-Options', 'nosniff');
    if (path === '/stats') h.set('Cache-Control', 'no-store');
    return new Response(res.body, { status: res.status, headers: h });
  },
};
