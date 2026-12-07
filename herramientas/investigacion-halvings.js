/* INVESTIGACIÓN · CICLOS DE HALVING (diciembre 2026). Historia diaria de BTC en USD desde 2010 (CryptoCompare; desde 2017 se compara con Binance).
   Para cada ciclo (de un halving al siguiente): la mayor caída (máximo → mínimo posterior) y la mayor suba (mínimo → máximo posterior), con fechas y precios. */
const fs = require('fs');
async function J(u) { for (let k = 0; k < 4; k++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) {} await new Promise(r => setTimeout(r, 2000)); } return null; }
(async () => {
  const j = await J('https://min-api.cryptocompare.com/data/v2/histoday?fsym=BTC&tsym=USD&allData=true');
  let B = (j && j.Data && j.Data.Data || []).filter(x => x.close > 0).map(x => ({ t: x.time * 1000, h: x.high, l: x.low, c: x.close }));
  /* Yahoo como respaldo y para comparar */
  const y = await J('https://query1.finance.yahoo.com/v8/finance/chart/BTC-USD?period1=1410912000&period2=' + Math.floor(Date.now() / 1000) + '&interval=1d');
  const Y = []; try { const q = y.chart.result[0], o = q.indicators.quote[0]; q.timestamp.forEach((t, i) => { if (o.close[i]) Y.push({ t: t * 1000, h: o.high[i], l: o.low[i], c: o.close[i] }); }); } catch (e) {}
  let CM = []; { let u = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc&metrics=PriceUSD&frequency=1d&start_time=2010-07-01&page_size=10000';
    for (let k = 0; k < 5 && u; k++) { const r = await J(u); if (!r) break; CM = CM.concat((r.data || []).map(x => [Date.parse(x.time), +(+x.PriceUSD).toPrecision(6)])); u = r.next_page_url; } }
  fs.writeFileSync('investigacion-halvings.json', JSON.stringify({ cm: CM, cc: B.map(x => [x.t, +x.h.toPrecision(6), +x.l.toPrecision(6), +x.c.toPrecision(6)]), yahoo: Y.map(x => [x.t, +x.h.toPrecision(6), +x.l.toPrecision(6), +x.c.toPrecision(6)]) }));
  console.log('cm', CM.length, 'cc', B.length, 'yahoo', Y.length);
})();
