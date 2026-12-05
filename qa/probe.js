const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
const { epanda } = require('./b.js');
(async () => { let out; const t0 = Date.now();
  try { const d = await epanda(); const tagged = d.items.filter(r => r[4].split(' | ').length > 2).length; out = { n: d.items.length, tagged, secs: Math.round((Date.now() - t0) / 1000), sample: d.items.slice(0, 3) }; }
  catch (e) { out = { err: e.stack }; }
  fs.writeFileSync(OUT + '/report.txt', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out).slice(0, 2000)); })();
