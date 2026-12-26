/* MESES MÁS ALCISTAS Y BAJISTAS (diciembre 2026): rendimiento de cada mes calendario en los últimos 4 años completos (dic 2022 – nov 2026),
   en cripto (BTC, ETH y una canasta de 8 grandes) y acciones (S&P 500, Nasdaq 100, Merval en dólares no: Merval en pesos se distorsiona por inflación, se usa ARGT en dólares).
   Además, para ver si se repite: el mismo cálculo con toda la historia disponible. Salida: investigacion-meses.json */
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms));
const CR = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'XRPUSDT', 'SOLUSDT', 'ADAUSDT', 'DOGEUSDT', 'LINKUSDT'], AC = { 'S&P 500': '^GSPC', 'Nasdaq 100': '^NDX', 'Argentina (ARGT, en USD)': 'ARGT', 'Dow Jones': '^DJI' };
async function mesesBinance(s) { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${s}&interval=1M&limit=1000`); const j = await r.json(); const m = {};
  for (const b of j) { const d = new Date(b[0]); m[d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0')] = +b[4] / +b[1] - 1; } return m; }
async function mesesYahoo(s, rg) { let j = null; for (let k = 0; k < 4 && !j; k++) { try { const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1mo&${rg.startsWith('p') ? rg : 'range=' + rg}`, { headers: { 'User-Agent': 'Mozilla/5.0' } }); if (r.ok) j = await r.json(); else await sleep(2000); } catch (e) { await sleep(2000); } }
  const q = j.chart.result[0], t = q.timestamp, c = q.indicators.adjclose ? q.indicators.adjclose[0].adjclose : q.indicators.quote[0].close, m = {};
  for (let i = 1; i < t.length; i++) { if (c[i] == null || c[i - 1] == null) continue; const d = new Date(t[i] * 1000 + 3 * 864e5); m[d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0')] = c[i] / c[i - 1] - 1; } return m; }
const ULT = '2026-11', INI4 = '2022-12', N = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function resumen(m, desde) { const por = Array.from({ length: 12 }, () => []);
  for (const [k, v] of Object.entries(m)) { if (k < desde || k > ULT) continue; por[+k.slice(5) - 1].push({ a: +k.slice(0, 4), r: +(v * 100).toFixed(1) }); }
  return por.map((L, i) => { const s = L.map(x => x.r).sort((a, b) => a - b); return { mes: N[i], años: L.length, media: L.length ? +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(1) : null, mediana: L.length ? s[s.length >> 1] : null, sube: L.filter(x => x.r > 0).length, cada_año: L }; }); }
(async () => { const out = { nota: 'Rendimiento % de cada mes (cierre/apertura). 4 años = dic 2022 a nov 2026 (4 datos por mes). historia = todo lo disponible (cripto desde 2017-2020, acciones desde décadas atrás).', cripto: {}, acciones: {} };
  const M = {}; for (const s of CR) { try { M[s] = await mesesBinance(s); } catch (e) { console.log(s, e.message); } await sleep(200); }
  const cesta = {}; for (const k of new Set(Object.values(M).flatMap(o => Object.keys(o)))) { const v = CR.map(s => M[s] && M[s][k]).filter(x => x != null); if (v.length >= 4) cesta[k] = v.reduce((a, b) => a + b, 0) / v.length; }
  try { const b = await mesesYahoo('BTC-USD', 'period1=1262304000&period2=' + Math.floor(Date.now() / 1000)); out.cripto['BTC (Yahoo, desde 2014)'] = { historia: resumen(b, '2000-01'), meses: Object.keys(b).length }; } catch (e) { console.log('btc yahoo', e.message); }
  for (const [n, m] of [['BTC', M.BTCUSDT], ['ETH', M.ETHUSDT], ['Canasta 8 grandes', cesta]]) out.cripto[n] = { cuatro_años: resumen(m, INI4), historia: resumen(m, '2000-01') };
  for (const [n, s] of Object.entries(AC)) { try { const m = await mesesYahoo(s, '10y'), h = await mesesYahoo(s, 'period1=946684800&period2=' + Math.floor(Date.now() / 1000)); out.acciones[n] = { cuatro_años: resumen(m, INI4), historia: resumen(Object.keys(h).length > Object.keys(m).length * 1.5 ? h : m, '1990-01'), meses_historia: Object.keys(h).length }; } catch (e) { out.acciones[n] = { err: e.message }; } }
  fs.writeFileSync('investigacion-meses.json', JSON.stringify(out, null, 1)); console.log('ok'); })();
