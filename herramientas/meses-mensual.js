/* MESES: recálculo mensual (diciembre 2026). Lo corre .github/workflows/meses-mensual.yml el día 1 de cada mes.
   - meses/base.json: BTC (Yahoo, desde 2014) y S&P 500 (desde 1985), los dos mercados de referencia del calendario.
   - meses/<letra>.json: historia mensual propia de cada acción, ETF y CEDEAR (data912) y del panel argentino (Yahoo con .BA).
     No se deja afuera ningún activo con al menos 12 meses de historia; la página avisa cuando tiene menos de 3 años.
   Formato de cada activo: [año inicial, "r1,r2,…"] con el % de cada mes desde enero de ese año (vacío = sin dato). */
const fs = require('fs'), path = require('path'), sleep = ms => new Promise(r => setTimeout(r, ms)), now = Math.floor(Date.now() / 1000);
const DIR = path.join(__dirname, '..', 'meses'), hoy = new Date(), MESHOY = hoy.getUTCFullYear() * 12 + hoy.getUTCMonth(); // el mes en curso no cuenta
const ETF = ['SPY', 'QQQ', 'DIA', 'IWM', 'GLD', 'SLV', 'TLT', 'XLE', 'XLF', 'XLK', 'SMH', 'ARKK', 'EEM', 'EWZ', 'GDX', 'USO', 'VTI', 'VOO', 'IBIT', 'ETHA', 'SOXX', 'XLV', 'XLI', 'XLY', 'XLP', 'XLU', 'KWEB', 'FXI', 'TQQQ', 'SQQQ', 'SOXL', 'URA', 'COPX', 'ARGT', 'BITO', 'MSTU', 'CONL', 'NVDL', 'TSLL', 'UVXY', 'VIXY', 'HYG', 'LQD', 'EWW', 'EWJ', 'INDA', 'IEMG', 'VEA', 'VWO', 'SCHD', 'JEPI', 'IAU', 'BITX', 'FBTC', 'GBTC', 'ETHE'];
async function j(u) { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) {} await sleep(1500); } return null; }
async function yahoo(sym, p1) { const y = await j(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1mo&period1=${p1}&period2=${now}`);
  try { const q = y.chart.result[0], t = q.timestamp, c = q.indicators.adjclose ? q.indicators.adjclose[0].adjclose : q.indicators.quote[0].close, m = {};
    for (let i = 1; i < t.length; i++) { if (c[i] == null || c[i - 1] == null || c[i - 1] <= 0) continue; const d = new Date(t[i] * 1000 + 3 * 864e5), k = d.getUTCFullYear() * 12 + d.getUTCMonth(); if (k < MESHOY) m[k] = +((c[i] / c[i - 1] - 1) * 100).toFixed(1); }
    return m; } catch (e) { return null; } }
function pack(m) { const ks = Object.keys(m).map(Number).sort((a, b) => a - b); if (!ks.length) return null; const y0 = Math.floor(ks[0] / 12), A = []; for (let k = y0 * 12; k <= ks[ks.length - 1]; k++) A.push(m[k] == null ? '' : m[k]); return [y0, A.join(','), ks.length]; }
function grid(m) { const p = pack(m), L = p[1].split(','), v = []; for (let i = 0; i < L.length; i += 12) v.push(Array.from({ length: 12 }, (_, x) => L[i + x] === '' || L[i + x] == null ? null : +L[i + x])); return { y0: p[0], v }; }
(async () => { fs.mkdirSync(DIR, { recursive: true });
  const btc = await yahoo('BTC-USD', 1388534400), sp = await yahoo('^GSPC', -631152000);
  if (!btc || !sp || Object.keys(sp).length < 400) throw new Error('Yahoo no respondió bien para BTC o S&P 500: no se toca nada');
  fs.writeFileSync(path.join(DIR, 'base.json'), JSON.stringify({ upd: hoy.toISOString().slice(0, 10), c: grid(btc), a: grid(sp) }));
  const T = new Map(); ETF.forEach(s => T.set(s, [s]));
  for (const [u, ar] of [['https://data912.com/live/usa_stocks', 0], ['https://data912.com/live/arg_cedears', 0], ['https://data912.com/live/arg_stocks', 1]]) { const d = await j(u);
    for (const x of d || []) { const s = String(x.symbol || '').toUpperCase().replace(/\.(BA|D|C)$/, ''); if (!/^[A-Z0-9]{1,6}(\.[A-Z])?$/.test(s)) continue;
      const alt = ar ? [s + '.BA', s] : [s.replace('.', '-'), s + '.BA']; if (!T.has(s)) T.set(s, alt); } }
  console.log('activos', T.size); const S = {}, sinDatos = []; let i = 0;
  for (const [s, alts] of T) { let m = null; for (const a of alts) { m = await yahoo(a, 473385600); if (m && Object.keys(m).length >= 12) break; m = null; await sleep(80); }
    if (m) { const p = pack(m); S[s] = [p[0], p[1].replace(/,+$/, '')]; } else sinDatos.push(s);
    if (++i % 500 === 0) console.log(i, Object.keys(S).length); await sleep(100); }
  /* CEDEAR en dólares (terminan en C o D, ej. AAPLC / AAPLD): son la misma acción, la página usa la historia de la base; el resto se prueba en Brasil (.SA) */
  const alias = {}, falta = []; for (const s of sinDatos) { const b = s.replace(/[CD]$/, ''); if (b !== s && S[b]) { alias[s] = b; continue; } const m = await yahoo(s + '.SA', 473385600); if (m && Object.keys(m).length >= 12) { const p = pack(m); S[s] = [p[0], p[1].replace(/,+$/, '')]; } else falta.push(s); await sleep(80); }
  sinDatos.length = 0; sinDatos.push(...falta);
  if (Object.keys(S).length < 1500) throw new Error('muy pocos activos (' + Object.keys(S).length + '): Yahoo falló, no se toca nada');
  const G = {}; for (const [k, v] of Object.entries(S)) { const c = /^[A-Z]/.test(k) ? k[0] : '0'; (G[c] = G[c] || {})[k] = v; }
  for (const f of fs.readdirSync(DIR)) if (/^[A-Z0]\.json$/.test(f) && !G[f[0]]) fs.unlinkSync(path.join(DIR, f));
  for (const [c, o] of Object.entries(G)) fs.writeFileSync(path.join(DIR, c + '.json'), JSON.stringify({ upd: hoy.toISOString().slice(0, 10), s: o }));
  fs.writeFileSync(path.join(DIR, 'resumen.json'), JSON.stringify({ upd: hoy.toISOString().slice(0, 10), activos: Object.keys(S).length, alias_cedear: Object.keys(alias).length, sin_datos_en_yahoo: sinDatos.sort() }, null, 1));
  console.log('listo', Object.keys(S).length, 'sin datos', sinDatos.length); })().catch(e => { console.error(e.message); process.exit(1); });
