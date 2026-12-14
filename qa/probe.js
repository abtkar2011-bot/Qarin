const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const { chromium, devices } = require('playwright');
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
(async () => { W();
  const b = await chromium.launch();
  for (const dev of ['iPhone 13']) {
    const ctx = await b.newContext({ ...devices[dev] });
    await ctx.addInitScript(() => { localStorage.setItem('qarin.instHide', String(Date.now())); });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('https://abtkar2011-bot.github.io/Qarin/?v=' + Date.now()); await p.waitForTimeout(3000);
    const has = await p.locator('#aiFab').isVisible().catch(() => false);
    L.push('fab visible ' + has); W();
    if (has) {
      await p.click('#aiFab'); await p.fill('#aiIn', 'أبي هدية لأبوي تحت 20 ريال، يحب القهوة'); await p.click('#aiGo');
      await p.waitForSelector('#aiLog .ai-m.a, #aiLog .ai-m.e', { timeout: 45000 }).catch(() => {});
      const r = await p.evaluate(() => ({ msgs: [...document.querySelectorAll('#aiLog .ai-m')].map(d => d.className + ': ' + d.textContent.slice(0, 400)), sugs: [...document.querySelectorAll('.ai-sug')].map(x => x.textContent) }));
      L.push(JSON.stringify(r)); W();
      if (r.sugs.length) { await p.click('.ai-sug >> nth=0'); await p.waitForTimeout(9000); const n = await p.evaluate(() => document.querySelectorAll('.card, .pcard, .product').length); L.push('after click results ' + n + ' q=' + await p.inputValue('#q')); }
    }
    L.push('errors ' + JSON.stringify(errs)); W();
  }
  await b.close();
})().catch(e => { L.push('ERR ' + e.message); W(); });
// 1797260922
