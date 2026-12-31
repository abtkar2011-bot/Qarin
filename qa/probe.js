const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const get = async (u, h = {}) => { try { const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en', ...h }, redirect: 'follow', signal: AbortSignal.timeout(30000) }); return { s: r.status, u: r.url, t: await r.text(), h: Object.fromEntries(r.headers) }; } catch (e) { return { s: 0, t: '', e: e.message }; } };
(async () => { W();
  try {
    // 1) ePanda
    for (const u of ['https://www.epandaom.com/', 'https://www.epandaom.com/shop', 'https://www.epandaom.com/shop/page/2', 'https://epandaom.com/shop']) {
      const r = await get(u);
      const t = r.t;
      L.push(`== ${u} → ${r.s} ${r.u} len=${t.length} title=${(t.match(/<title>([^<]{0,90})/i) || [])[1]} server=${r.h && r.h.server}`);
      L.push(`  odoo=${/odoo|website_sale/i.test(t)} oe_product_cart=${(t.match(/oe_product_cart/g) || []).length} o_wsale_product=${(t.match(/o_wsale_product/g) || []).length} product_price=${(t.match(/product_price/g) || []).length} itemprop=${(t.match(/itemprop="name"/g) || []).length} ld=${(t.match(/ld\+json/g) || []).length} cf=${/just a moment|cf-chl/i.test(t)}`);
      const links = [...new Set([...t.matchAll(/href="(\/shop\/[^"#?]+)"/g)].map(m => m[1]))].slice(0, 8); L.push('  shop links: ' + links.join(' '));
      const i = t.search(/o_wsale_product|oe_product|product_price|data-product-id/); if (i > 0) L.push('  snippet: ' + t.slice(i - 200, i + 900).replace(/\s+/g, ' '));
      W();
    }
    const sm = await get('https://www.epandaom.com/sitemap.xml'); L.push(`sitemap ${sm.s} ${sm.t.slice(0, 300).replace(/\s+/g, ' ')}`);
    const js = await get('https://www.epandaom.com/shop/products/json'); L.push(`json ${js.s}`);
    W();
    // 2) live site + admin + AI
    const { chromium, devices } = require('playwright');
    const b = await chromium.launch();
    for (const dev of ['iPhone 13', 'Desktop Chrome']) {
      const ctx = await b.newContext({ ...devices[dev] }); await ctx.addInitScript(() => { localStorage.setItem('qarin.instHide', String(Date.now())); });
      const p = await ctx.newPage(); const errs = []; const bad = [];
      p.on('pageerror', e => errs.push(e.message.slice(0, 150))); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 150)); });
      p.on('response', r => { if (r.status() >= 400 && /abtkar2011/.test(r.url())) bad.push(r.status() + ' ' + r.url().slice(0, 120)); });
      const S = 'https://abtkar2011-bot.github.io/Qarin/';
      await p.goto(S + '?v=' + Date.now()); await p.waitForTimeout(3000);
      const home = await p.evaluate(() => ({ fab: !!document.getElementById('aiFab') && getComputedStyle(document.getElementById('aiFab')).display !== 'none', stores: document.querySelectorAll('#platformChecks input').length, w: document.documentElement.scrollWidth }));
      await p.fill('#q', 'iphone 15 case'); await p.press('#q', 'Enter'); await p.waitForTimeout(9000);
      const res = await p.evaluate(() => document.querySelectorAll('#results a[href^="http"]').length);
      await p.goto(S + '#perfume'); await p.waitForTimeout(2500); await p.fill('#pfQ', 'عود'); await p.press('#pfQ', 'Enter'); await p.waitForTimeout(8000);
      const perf = await p.evaluate(() => document.querySelectorAll('a[href^="http"]').length);
      await p.goto(S + 'admin/'); await p.waitForTimeout(2000);
      const adm = await p.evaluate(async () => { const r = await fetch('data.json', { cache: 'no-store' }); const j = await r.json().catch(() => ({})); return { status: r.status, lm: r.headers.get('last-modified'), enc: !!j.ct, ai: !!document.getElementById('aiBox'), rep: !!document.getElementById('repBox') }; });
      const ai = await p.evaluate(async () => { try { return await (await fetch('https://qarin-ai.abtkar2011.workers.dev/')).json(); } catch (e) { return { err: e.message }; } });
      L.push(`${dev}: home ${JSON.stringify(home)} search-links=${res} perfume-links=${perf} admin=${JSON.stringify(adm)} ai=${JSON.stringify(ai)}`);
      L.push(`  errors ${JSON.stringify(errs.slice(0, 8))} bad ${JSON.stringify(bad.slice(0, 8))}`); W();
      await ctx.close();
    }
    await b.close();
  } catch (e) { L.push('ERR ' + e.stack); W(); }
})();
// 1798758889
