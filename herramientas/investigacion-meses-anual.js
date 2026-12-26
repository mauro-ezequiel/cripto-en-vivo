/* Por cada año: el mes más bajista y el más alcista. Cripto: BTC (Yahoo, desde sep 2014) y canasta de 8 grandes (Binance, desde 2018).
   Acciones: S&P 500 desde 1950 (Yahoo) y Nasdaq 100 desde 1986. Salida: investigacion-meses-anual.json */
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms)), now = Math.floor(Date.now() / 1000);
async function yahoo(s, p1) { let j = null; for (let k = 0; k < 4 && !j; k++) { try { const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1mo&period1=${p1}&period2=${now}`, { headers: { 'User-Agent': 'Mozilla/5.0' } }); if (r.ok) j = await r.json(); else await sleep(2000); } catch (e) { await sleep(2000); } }
  const q = j.chart.result[0], t = q.timestamp, c = q.indicators.adjclose ? q.indicators.adjclose[0].adjclose : q.indicators.quote[0].close, m = {};
  for (let i = 1; i < t.length; i++) { if (c[i] == null || c[i - 1] == null) continue; const d = new Date(t[i] * 1000 + 3 * 864e5); m[d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0')] = c[i] / c[i - 1] - 1; } return m; }
async function binance(s) { const j = await (await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${s}&interval=1M&limit=1000`)).json(), m = {};
  for (const b of j) { const d = new Date(b[0]); m[d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0')] = +b[4] / +b[1] - 1; } return m; }
const N = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], ULT = '2026-11';
function porAño(m) { const A = {}; for (const [k, v] of Object.entries(m)) { if (k > ULT) continue; (A[k.slice(0, 4)] = A[k.slice(0, 4)] || []).push([+k.slice(5) - 1, v]); }
  const out = {}, peor = Array(12).fill(0), mejor = Array(12).fill(0);
  for (const [a, L] of Object.entries(A)) { if (L.length < 10) continue; L.sort((x, y) => x[1] - y[1]); const p = L[0], p2 = L[1], b = L[L.length - 1]; peor[p[0]]++; mejor[b[0]]++;
    out[a] = { peor: N[p[0]] + ' ' + (p[1] * 100).toFixed(1) + '%', peor2: N[p2[0]] + ' ' + (p2[1] * 100).toFixed(1) + '%', mejor: N[b[0]] + ' ' + (b[1] * 100).toFixed(1) + '%' }; }
  return { años: out, veces_peor: Object.fromEntries(N.map((n, i) => [n, peor[i]])), veces_mejor: Object.fromEntries(N.map((n, i) => [n, mejor[i]])) }; }
(async () => { const out = {};
  try { out.btc = porAño(await yahoo('BTC-USD', 1388534400)); } catch (e) { out.btc = { err: e.message }; }
  try { const CR = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'XRPUSDT', 'SOLUSDT', 'ADAUSDT', 'DOGEUSDT', 'LINKUSDT'], M = {}; for (const s of CR) { M[s] = await binance(s); await sleep(200); }
    const c = {}; for (const k of new Set(Object.values(M).flatMap(o => Object.keys(o)))) { const v = CR.map(s => M[s][k]).filter(x => x != null); if (v.length >= 4) c[k] = v.reduce((a, b) => a + b, 0) / v.length; } out.cesta = porAño(c); } catch (e) { out.cesta = { err: e.message }; }
  try { out.sp500 = porAño(await yahoo('^GSPC', -631152000)); } catch (e) { out.sp500 = { err: e.message }; }
  try { out.nasdaq = porAño(await yahoo('^NDX', 473385600)); } catch (e) { out.nasdaq = { err: e.message }; }
  fs.writeFileSync('investigacion-meses-anual.json', JSON.stringify(out, null, 1)); console.log('ok'); })();
