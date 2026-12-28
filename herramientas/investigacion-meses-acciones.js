/* Historia mensual propia de cada acción (diciembre 2026) para el calendario de meses y la franja del gráfico.
   Lista: acciones de EE. UU. y CEDEAR de data912 + ETF grandes. Datos: Yahoo Finance, velas mensuales desde 1985 (o desde que cotiza).
   Salida: investigacion-meses-acciones.json = { upd, s: { TICKER: [y0, "r1,r2,..."] } } con el % de cada mes (vacío = sin dato). */
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms)), now = Math.floor(Date.now() / 1000);
const ETF = ['SPY', 'QQQ', 'DIA', 'IWM', 'GLD', 'SLV', 'TLT', 'XLE', 'XLF', 'XLK', 'SMH', 'ARKK', 'EEM', 'EWZ', 'GDX', 'USO', 'VTI', 'VOO', 'IBIT', 'ETHA', 'SOXX', 'XLV', 'XLI', 'XLY', 'XLP', 'XLU', 'KWEB', 'FXI', 'TQQQ', 'SQQQ', 'SOXL', 'URA', 'COPX', 'ARGT'];
async function j(u) { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) {} await sleep(1500); } return null; }
(async () => { const T = new Set(ETF);
  for (const u of ['https://data912.com/live/usa_stocks', 'https://data912.com/live/arg_cedears']) { const d = await j(u); for (const x of d || []) { let s = String(x.symbol || '').toUpperCase().replace(/\.(BA|D|C)$/, ''); if (/^[A-Z]{1,5}(\.[A-Z])?$/.test(s)) T.add(s); } }
  console.log('tickers', T.size); const out = { upd: new Date().toISOString().slice(0, 10), s: {} }; let ok = 0;
  for (const s of T) { const y = await j(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s.replace('.', '-'))}?interval=1mo&period1=473385600&period2=${now}`);
    try { const q = y.chart.result[0], t = q.timestamp, c = q.indicators.adjclose ? q.indicators.adjclose[0].adjclose : q.indicators.quote[0].close, m = {};
      for (let i = 1; i < t.length; i++) { if (c[i] == null || c[i - 1] == null || c[i - 1] <= 0) continue; const d = new Date(t[i] * 1000 + 3 * 864e5), k = d.getUTCFullYear() * 12 + d.getUTCMonth(); if (k < 2026 * 12 + 11) m[k] = +((c[i] / c[i - 1] - 1) * 100).toFixed(1); }
      const ks = Object.keys(m).map(Number).sort((a, b) => a - b); if (ks.length < 36) continue; const k0 = ks[0], k1 = ks[ks.length - 1], y0 = Math.floor(k0 / 12), A = [];
      for (let k = y0 * 12; k <= k1; k++) A.push(m[k] == null ? '' : m[k]); out.s[s] = [y0, A.join(',').replace(/,+$/, '')]; ok++; } catch (e) {}
    await sleep(120); }
  console.log('ok', ok); fs.writeFileSync('investigacion-meses-acciones.json', JSON.stringify(out)); })();
