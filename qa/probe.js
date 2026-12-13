const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const { autoStore, HOME } = require('./b.js');
const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n'));
(async () => { W();
  HOME.bunalqassab[0] = 'https://bunalqassab.com';   // نحاكي تغيّر العنوان (بدون www)
  for (const k of ['copper', 'alhajis', 'raydan', 'mahaseel', 'bunalqassab', 'spirithub', 'muthalath', 'artal', 'yield', 'fooh']) {
    const t0 = Date.now(); let prev = null;
    try { prev = (await (await fetch('https://abtkar2011-bot.github.io/Qarin/data/p/' + k + '.json')).json()).items; } catch (e) { }
    let r; try { r = await autoStore(k, 5, prev); } catch (e) { r = { err: e.message }; }
    L.push([k, 'prev', prev ? prev.length : '-', '→', r ? (r.blocked ? 'BLOCKED' : r.err ? 'ERR ' + r.err : r.via + ' n=' + r.data.items.length + ' sample=' + JSON.stringify(r.data.items[0]).slice(0, 160)) : 'no fix', Math.round((Date.now() - t0) / 1000) + 's'].join(' ')); W(); console.log(L[L.length - 1]);
  }
})();
// 1797120962
