const fs = require('fs'); const OUT = process.env.OUT || 'probe-out'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const L = []; const W = () => fs.writeFileSync(OUT + '/report.txt', L.join('\n')); W();
  try {
    const T = 'public_pC5HVghcVqt5AVrf9tfqjqk8xnb5nsMk', S = 'https://app.ecwid.com/api/v3/108746968';
    const j = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(25000) }); return [r.status, await r.text()]; };
    let [st, t] = await j(`${S}/products?enabled=true&limit=3&token=${T}`); L.push('enabled ' + st + ' ' + t.slice(0, 2500)); W();
    [st, t] = await j(`${S}/products?enabled=true&limit=1&lang=ar&token=${T}`); const d = JSON.parse(t); L.push('total enabled ' + d.total + ' | keys ' + Object.keys((d.items || [])[0] || {}).join(',')); W();
    const it = (d.items || [])[0] || {}; L.push('ar sample: ' + JSON.stringify({ name: it.name, nameTranslated: it.nameTranslated, price: it.price, compareToPrice: it.compareToPrice, url: it.url, imageUrl: it.imageUrl, inStock: it.inStock, categoryIds: it.categoryIds, sku: it.sku }).slice(0, 1200)); W();
    [st, t] = await j(`${S}/profile?token=${T}`); L.push('profile ' + st + ' ' + t.slice(0, 800)); W();
    [st, t] = await j(`${S}/categories?token=${T}&limit=50`); L.push('cats ' + st + ' ' + t.slice(0, 1500)); W();
  } catch (e) { L.push('ERR ' + e.stack); } W(); console.log(L.join('\n')); })();
