/* MEJOR AJUSTE DE CADA INDICADOR POR TEMPORALIDAD (enero 2027)
   MERCADO=c → 12 criptos grandes de Binance; MERCADO=a → 32 acciones y ETF grandes de EE. UU. (Yahoo).
   Cada indicador da una señal (long o short) según su regla clásica. Acierto = el precio llegó 1,5 ATR(14) a favor antes que 1,5 ATR en contra,
   dentro de 48 velas (al azar da 50 %). Se elige el ajuste con el 70 % más viejo de los datos (mínimo 40 señales) y se mide en el 30 % más nuevo.
   Salida: investigacion-indicadores.json = { mercado, tf: { ind: { elegido: {p, prueba, n}, clasico: {p, prueba, n} } } } */
const fs = require('fs'), sleep = ms => new Promise(r => setTimeout(r, ms)), MK = process.env.MERCADO || 'c';
const CR = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'LTCUSDT', 'DOTUSDT', 'TRXUSDT'];
const AC = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'JPM', 'V', 'XOM', 'JNJ', 'WMT', 'PG', 'KO', 'DIS', 'BA', 'AMD', 'NFLX', 'INTC', 'CSCO', 'PFE', 'MRK', 'CVX', 'HD', 'MELI', 'BABA', 'UBER', 'COIN', 'MSTR', 'PLTR', 'SPY', 'QQQ'];
const TFC = { '5m': [3e5, 120], '15m': [9e5, 365], '30m': [18e5, 730], '1h': [36e5, 1095], '2h': [72e5, 1460], '4h': [144e5, 2190], '12h': [432e5, 3000], '1d': [864e5, 3300], '1w': [6048e5, 3300] };
async function j(u, h) { for (let k = 0; k < 4; k++) { try { const r = await fetch(u, { headers: h || {} }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 400) return null; } catch (e) {} await sleep(1500); } return null; }
async function binance(s, tf, ms, dias) { const out = [], end = Date.now(); let t = end - dias * 864e5;
  while (t < end) { const d = await j(`https://data-api.binance.vision/api/v3/klines?symbol=${s}&interval=${tf}&startTime=${t}&limit=1000`); if (!d || !d.length) break;
    for (const b of d) out.push({ t: b[0], o: +b[1], h: +b[2], l: +b[3], c: +b[4], v: +b[5] }); t = d[d.length - 1][0] + ms; await sleep(50); } out.pop(); return out; }
async function yahoo(s, iv, rg) { const d = await j(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=${iv}&range=${rg}`, { 'User-Agent': 'Mozilla/5.0' });
  try { const q = d.chart.result[0], t = q.timestamp, x = q.indicators.quote[0], out = []; for (let i = 0; i < t.length; i++) if (x.close[i] != null && x.high[i] != null) out.push({ t: t[i] * 1000, o: x.open[i], h: x.high[i], l: x.low[i], c: x.close[i], v: x.volume[i] || 0 }); return out; } catch (e) { return null; } }
function agrup(B, n) { const G = []; let cur = null, k = 0, dia = null; // junta n velas de 1 h del mismo día
  for (const b of B) { const d = new Date(b.t).toISOString().slice(0, 10); if (!cur || k >= n || d !== dia) { if (cur) G.push(cur); cur = { ...b }; k = 1; dia = d; } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v; k++; } } if (cur) G.push(cur); return G; }
// ---------- indicadores ----------
const ema = (a, n) => { const o = new Float64Array(a.length), k = 2 / (n + 1); let e = a[0]; for (let i = 0; i < a.length; i++) { e = i ? a[i] * k + e * (1 - k) : a[0]; o[i] = e; } return o; };
const sma = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const wil = (a, n) => { const o = new Float64Array(a.length).fill(NaN); let s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + a[i]) / n; } return o; };
function trA(B) { return B.map((b, i) => i ? Math.max(b.h - b.l, Math.abs(b.h - B[i - 1].c), Math.abs(b.l - B[i - 1].c)) : b.h - b.l); }
function rsiA(c, n) { const g = [], l = []; for (let i = 0; i < c.length; i++) { const d = i ? c[i] - c[i - 1] : 0; g.push(Math.max(d, 0)); l.push(Math.max(-d, 0)); } const G = wil(g, n), L = wil(l, n); return G.map((x, i) => L[i] === 0 ? 100 : 100 - 100 / (1 + x / L[i])); }
const SIG = {
  rsi: (B, c, [n, L]) => { const r = rsiA(c, n); return i => r[i - 1] < L && r[i] >= L ? 1 : r[i - 1] > 100 - L && r[i] <= 100 - L ? -1 : 0; },
  stochrsi: (B, c, [n]) => { const r = rsiA(c, n), st = r.map((x, i) => { if (i < 2 * n) return NaN; let lo = 1e9, hi = -1e9; for (let k = i - n + 1; k <= i; k++) { lo = Math.min(lo, r[k]); hi = Math.max(hi, r[k]); } return hi > lo ? (x - lo) / (hi - lo) * 100 : 50; });
    const K = sma(st.map(x => isNaN(x) ? 50 : x), 3), D = sma(Array.from(K, x => isNaN(x) ? 50 : x), 3); return i => K[i - 1] < D[i - 1] && K[i] >= D[i] && K[i] < 20 ? 1 : K[i - 1] > D[i - 1] && K[i] <= D[i] && K[i] > 80 ? -1 : 0; },
  ema: (B, c, [a, b]) => { const f = ema(c, a), s = ema(c, b); return i => i > b && f[i - 1] <= s[i - 1] && f[i] > s[i] ? 1 : i > b && f[i - 1] >= s[i - 1] && f[i] < s[i] ? -1 : 0; },
  supertrend: (B, c, [n, m]) => { const at = wil(trA(B), n), dir = new Int8Array(B.length); let up = 0, dn = 0, d = 1;
    for (let i = 0; i < B.length; i++) { const hl = (B[i].h + B[i].l) / 2, u = hl - m * at[i], w = hl + m * at[i]; if (isNaN(at[i])) { dir[i] = 0; continue; }
      up = i && c[i - 1] > up ? Math.max(u, up) : u; dn = i && c[i - 1] < dn ? Math.min(w, dn) : w; if (d === 1 && c[i] < up) d = -1; else if (d === -1 && c[i] > dn) d = 1; dir[i] = d; }
    return i => dir[i - 1] && dir[i] !== dir[i - 1] ? dir[i] : 0; },
  bollinger: (B, c, [n, m]) => { const mu = sma(c, n), sd = c.map((x, i) => { if (i < n - 1) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += (c[k] - mu[i]) ** 2; return Math.sqrt(s / n); });
    return i => c[i - 1] < mu[i - 1] - m * sd[i - 1] && c[i] >= mu[i] - m * sd[i] ? 1 : c[i - 1] > mu[i - 1] + m * sd[i - 1] && c[i] <= mu[i] + m * sd[i] ? -1 : 0; },
  macd: (B, c, [a, b, s]) => { const f = ema(c, a), l = ema(c, b), m = f.map((x, i) => x - l[i]), g = ema(Array.from(m), s); return i => i > b + s && m[i - 1] <= g[i - 1] && m[i] > g[i] ? 1 : i > b + s && m[i - 1] >= g[i - 1] && m[i] < g[i] ? -1 : 0; },
  adx: (B, c, [n, th]) => { const tr = trA(B), pdm = B.map((b, i) => { if (!i) return 0; const u = b.h - B[i - 1].h, d = B[i - 1].l - b.l; return u > d && u > 0 ? u : 0; }), mdm = B.map((b, i) => { if (!i) return 0; const u = b.h - B[i - 1].h, d = B[i - 1].l - b.l; return d > u && d > 0 ? d : 0; });
    const T = wil(tr, n), P = wil(pdm, n), M = wil(mdm, n), pdi = P.map((x, i) => 100 * x / T[i]), mdi = M.map((x, i) => 100 * x / T[i]), dx = pdi.map((x, i) => 100 * Math.abs(x - mdi[i]) / ((x + mdi[i]) || 1)), A = wil(Array.from(dx, x => isNaN(x) ? 0 : x), n);
    return i => A[i] >= th && pdi[i - 1] <= mdi[i - 1] && pdi[i] > mdi[i] ? 1 : A[i] >= th && pdi[i - 1] >= mdi[i - 1] && pdi[i] < mdi[i] ? -1 : 0; },
  ichimoku: (B, c, [a, b, d]) => { const mid = (i, n) => { if (i < n - 1) return NaN; let hi = -1e18, lo = 1e18; for (let k = i - n + 1; k <= i; k++) { hi = Math.max(hi, B[k].h); lo = Math.min(lo, B[k].l); } return (hi + lo) / 2; };
    const T = B.map((_, i) => mid(i, a)), K = B.map((_, i) => mid(i, b)), SA = B.map((_, i) => (T[i] + K[i]) / 2), SB = B.map((_, i) => mid(i, d));
    return i => { if (i < d + b) return 0; const top = Math.max(SA[i - b], SB[i - b]), bot = Math.min(SA[i - b], SB[i - b]); return T[i - 1] <= K[i - 1] && T[i] > K[i] && c[i] > top ? 1 : T[i - 1] >= K[i - 1] && T[i] < K[i] && c[i] < bot ? -1 : 0; }; },
  psar: (B, c, [st, mx]) => { const n = B.length, dir = new Int8Array(n); if (n < 3) return () => 0; let u = c[1] >= c[0], ep = u ? Math.max(B[0].h, B[1].h) : Math.min(B[0].l, B[1].l), s = u ? Math.min(B[0].l, B[1].l) : Math.max(B[0].h, B[1].h), af = st;
    for (let i = 2; i < n; i++) { let ns = s + af * (ep - s); const b = B[i]; if (u) { ns = Math.min(ns, B[i - 1].l, B[i - 2].l); if (b.l < ns) { u = false; ns = ep; ep = b.l; af = st; } else if (b.h > ep) { ep = b.h; af = Math.min(mx, af + st); } }
      else { ns = Math.max(ns, B[i - 1].h, B[i - 2].h); if (b.h > ns) { u = true; ns = ep; ep = b.h; af = st; } else if (b.l < ep) { ep = b.l; af = Math.min(mx, af + st); } } s = ns; dir[i] = u ? 1 : -1; }
    return i => dir[i - 1] && dir[i] !== dir[i - 1] ? dir[i] : 0; },
};
const GRID = { rsi: [[7, 30], [9, 30], [14, 30], [21, 30], [7, 25], [14, 25], [14, 35], [21, 35]], stochrsi: [[9], [14], [21]], ema: [[9, 21], [12, 26], [20, 50], [21, 55], [50, 200]],
  supertrend: [[7, 2], [7, 3], [10, 2], [10, 2.5], [10, 3], [10, 4], [14, 2.5], [14, 3], [14, 4], [21, 3]], bollinger: [[14, 2], [20, 2], [20, 2.5], [30, 2], [30, 2.5]],
  macd: [[12, 26, 9], [8, 21, 5], [5, 35, 5], [19, 39, 9], [24, 52, 9]], adx: [[10, 20], [14, 20], [14, 25], [20, 20], [20, 25]], ichimoku: [[9, 26, 52], [7, 22, 44], [10, 30, 60], [20, 60, 120]],
  psar: [[0.005, 0.05], [0.005, 0.1], [0.01, 0.1], [0.02, 0.05], [0.02, 0.2], [0.03, 0.2]] };
const CLAS = { rsi: [14, 30], stochrsi: [14], ema: [21, 55], supertrend: [10, 3], bollinger: [20, 2], macd: [12, 26, 9], adx: [14, 25], ichimoku: [9, 26, 52], psar: [0.02, 0.2] };
function evalu(B, fn, a, b) { const at = wil(trA(B), 14); let w = 0, l = 0; const H = 48;
  for (let i = Math.max(a, 60); i < b - 1; i++) { const d = fn(i); if (!d || !(at[i] > 0)) continue; const e = B[i].c, up = e + 1.5 * at[i], dn = e - 1.5 * at[i]; let r = 0;
    for (let k = i + 1; k < Math.min(B.length, i + 1 + H); k++) { const hu = B[k].h >= up, hd = B[k].l <= dn; if (hu && hd) { r = 0; break; } if (hu) { r = d > 0 ? 1 : -1; break; } if (hd) { r = d < 0 ? 1 : -1; break; } }
    if (r > 0) w++; else if (r < 0) l++; } return [w, l]; }
(async () => { const D = {}; // tf -> [velas por activo]
  if (MK === 'c') { for (const [tf, [ms, dias]] of Object.entries(TFC)) { D[tf] = []; for (const s of CR) { const B = await binance(s, tf, ms, dias); if (B.length > 400) D[tf].push(B); } console.log(tf, D[tf].length); } }
  else { D['1h'] = []; D['2h'] = []; D['4h'] = []; D['1d'] = []; D['1w'] = []; D['1M'] = [];
    for (const s of AC) { const h = await yahoo(s, '60m', '730d'); if (h && h.length > 400) { D['1h'].push(h); D['2h'].push(agrup(h, 2)); D['4h'].push(agrup(h, 4)); }
      const d = await yahoo(s, '1d', '20y'); if (d && d.length > 400) D['1d'].push(d); const w = await yahoo(s, '1wk', '20y'); if (w && w.length > 200) D['1w'].push(w); const m = await yahoo(s, '1mo', 'max'); if (m && m.length > 120) D['1M'].push(m); await sleep(150); }
    for (const k in D) console.log(k, D[k].length); }
  const out = { mercado: MK, regla: 'acierto = 1,5 ATR a favor antes que 1,5 ATR en contra en 48 velas; elegido con el 70 % viejo, medido en el 30 % nuevo', tf: {} };
  for (const [tf, L] of Object.entries(D)) { if (!L.length) continue; out.tf[tf] = {};
    for (const [ind, grid] of Object.entries(GRID)) { let best = null, clas = null;
      for (const p of grid) { let tw = 0, tl = 0, ew = 0, el = 0;
        for (const B of L) { const c = B.map(b => b.c), fn = SIG[ind](B, c, p), cut = Math.floor(B.length * 0.7); const [a1, b1] = evalu(B, fn, 0, cut), [a2, b2] = evalu(B, fn, cut, B.length); tw += a1; tl += b1; ew += a2; el += b2; }
        const r = { p, entrena: tw + tl ? +(100 * tw / (tw + tl)).toFixed(1) : null, n_entrena: tw + tl, prueba: ew + el ? +(100 * ew / (ew + el)).toFixed(1) : null, n: ew + el };
        if (JSON.stringify(p) === JSON.stringify(CLAS[ind])) clas = r; if (tw + tl >= 40 && (!best || r.entrena > best.entrena)) best = r; }
      out.tf[tf][ind] = { elegido: best, clasico: clas }; }
    console.log(tf, Object.entries(out.tf[tf]).map(([k, v]) => k + ' ' + (v.elegido ? v.elegido.p.join('/') + ' ' + v.elegido.prueba : '-')).join(' | ')); }
  fs.writeFileSync('investigacion-indicadores.json', JSON.stringify(out, null, 1)); })();
