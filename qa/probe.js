const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
(async () => { W();
  try {
    const E = 'https://qarin-ebay.abtkar2011.workers.dev', S = 'https://abtkar2011-bot.github.io/Qarin/';
    const st = async (u, o = {}) => { try { const r = await fetch(u, o); return r.status + ' ' + (await r.text()).slice(0, 80); } catch (e) { return 'ERR ' + e.message; } };
    L.push('stats no key (script): ' + await st(E + '/stats'));
    L.push('stats evil origin: ' + await st(E + '/stats', { headers: { Origin: 'https://evil.example' } }));
    L.push('ask from other site: ' + await st('https://qarin-ai.abtkar2011.workers.dev/ask', { method: 'POST', headers: { Origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{"messages":[{"role":"user","content":"hi"}]}' }));
    W();
    const { chromium, devices } = require('playwright'); const b = await chromium.launch();
    for (const dev of ['iPhone 13', 'Desktop Chrome']) {
      const ctx = await b.newContext({ ...devices[dev] }); await ctx.addInitScript(() => { localStorage.setItem('qarin.instHide', String(Date.now())); });
      const p = await ctx.newPage(); const errs = [], bad = [];
      p.on('pageerror', e => errs.push(e.message.slice(0, 140))); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 140)); });
      p.on('response', r => { if (r.status() >= 400 && /workers\.dev|abtkar2011-bot/.test(r.url())) bad.push(r.status() + ' ' + r.url().replace(/\?.*/, '').slice(0, 90)); });
      await p.goto(S + '?v=' + Date.now()); await p.waitForTimeout(2500);
      await p.fill('#q', 'مساحات سيارة'); await p.press('#q', 'Enter'); await p.waitForTimeout(10000);
      const r1 = await p.evaluate(() => ({ links: document.querySelectorAll('#results a[href^="http"]').length, ebay: document.querySelectorAll('#results a[href*="ebay."]').length }));
      await p.fill('#q', 'https://www.amazon.ae/dp/B0CHX1W1XY'); await p.press('#q', 'Enter'); await p.waitForTimeout(8000);
      const r2 = await p.evaluate(() => document.getElementById('status') ? document.getElementById('status').innerText.slice(0, 120) : '');
      await p.goto(S + '#perfume'); await p.waitForTimeout(2000); await p.fill('#pfQ', 'عود'); await p.press('#pfQ', 'Enter'); await p.waitForTimeout(7000);
      const r3 = await p.evaluate(() => document.querySelectorAll('a[href^="http"]').length);
      await p.goto(S + 'admin/'); await p.waitForTimeout(1500);
      const r4 = await p.evaluate(async () => { const a = await fetch('https://qarin-ebay.abtkar2011.workers.dev/stats'); return a.status; });
      const w = await p.evaluate(async () => (await fetch('../w.html?x=' + Date.now())).status);
      L.push(`${dev}: search links=${r1.links} ebay=${r1.ebay} | link-paste: ${r2.replace(/\s+/g, ' ')} | perfume=${r3} | admin stats without key=${r4} | w.html=${w}`);
      L.push('  errors ' + JSON.stringify(errs.slice(0, 6)) + ' bad ' + JSON.stringify([...new Set(bad)].slice(0, 6))); W();
      await ctx.close();
    }
    await b.close();
  } catch (e) { L.push('ERR ' + e.stack); W(); }
})();
// 1798759716
