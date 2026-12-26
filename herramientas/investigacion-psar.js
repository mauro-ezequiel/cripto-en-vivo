/* PARABÓLICO SAR (diciembre 2026): qué configuración funciona mejor en cada temporalidad.
   Sistema de prueba: siempre dentro del mercado, se da vuelta cuando el precio cruza el SAR (así se usa el indicador), con 0,1 % de costo por cada vuelta.
   Para no sobreajustar: se elige la mejor configuración con el 70 % más viejo de los datos y se mide en el 30 % más nuevo, contra la clásica (0,02 / 0,02 / 0,2).
   Salida: investigacion-psar.json */
const fs = require('fs'), API = 'https://data-api.binance.vision/api/v3/klines';
const COINS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'LTCUSDT'];
const TFS = { '5m': [3e5, 180], '15m': [9e5, 365], '30m': [18e5, 730], '1h': [36e5, 1095], '2h': [72e5, 1460], '4h': [144e5, 2190], '12h': [432e5, 3000], '1d': [864e5, 3300], '1w': [6048e5, 3300] };
const STARTS = [0.005, 0.01, 0.015, 0.02, 0.025, 0.03, 0.04], MAXS = [0.05, 0.1, 0.15, 0.2, 0.3], COST = 0.001;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function kl(s, tf, ms, dias) { const out = [], end = Date.now(); let t = end - dias * 864e5;
  while (t < end) { let j = null; for (let k = 0; k < 4 && !j; k++) { try { const r = await fetch(`${API}?symbol=${s}&interval=${tf}&startTime=${t}&limit=1000`); if (r.ok) j = await r.json(); else await sleep(1500); } catch (e) { await sleep(1500); } }
    if (!j || !j.length) break; for (const b of j) out.push([+b[2], +b[3], +b[4]]); t = j[j.length - 1][0] + ms; await sleep(60); }
  out.pop(); return out; } // [high, low, close]; la última vela está en curso
// SAR de Wilder: af arranca en 'st', suma 'st' en cada nuevo extremo, tope 'mx'
function sar(B, st, mx) { const n = B.length, ps = new Float64Array(n), up = new Int8Array(n); if (n < 3) return { ps, up };
  let u = B[1][2] >= B[0][2], ep = u ? Math.max(B[0][0], B[1][0]) : Math.min(B[0][1], B[1][1]), s = u ? Math.min(B[0][1], B[1][1]) : Math.max(B[0][0], B[1][0]), af = st;
  for (let i = 2; i < n; i++) { let ns = s + af * (ep - s);
    if (u) { ns = Math.min(ns, B[i - 1][1], B[i - 2][1]); if (B[i][1] < ns) { u = false; ns = ep; ep = B[i][1]; af = st; } else if (B[i][0] > ep) { ep = B[i][0]; af = Math.min(mx, af + st); } }
    else { ns = Math.max(ns, B[i - 1][0], B[i - 2][0]); if (B[i][0] > ns) { u = true; ns = ep; ep = B[i][0]; af = st; } else if (B[i][1] < ep) { ep = B[i][1]; af = Math.min(mx, af + st); } }
    s = ns; ps[i] = s; up[i] = u ? 1 : 0; } return { ps, up }; }
// resultado del sistema entre las velas a y b: entra al cierre de la vela que da vuelta, sale al cierre de la próxima vuelta
function sim(B, up, a, b) { let pos = 0, px = 0, lr = 0, tr = 0, gan = 0, gp = 0, gl = 0;
  for (let i = Math.max(a, 3); i < b; i++) { const d = up[i] ? 1 : -1; if (d !== pos) { const c = B[i][2]; if (pos) { const r = Math.log(pos > 0 ? c / px : px / c) - COST; lr += r; tr++; if (r > 0) { gan++; gp += r; } else gl -= r; } pos = d; px = c; } }
  return { lr, tr, gan, pf: gl ? gp / gl : (gp ? 9 : 0) }; }
const med = a => { const s = a.filter(x => isFinite(x)).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
(async () => { const out = { nota: 'Sistema siempre en mercado que se da vuelta al cruzar el SAR, 0,1 % de costo por vuelta. elegido = mejor en el 70 % viejo (mediana de rendimiento anual entre monedas); prueba = el 30 % nuevo.', tf: {} };
  for (const [tf, [ms, dias]] of Object.entries(TFS)) { const D = {};
    for (const c of COINS) { try { const B = await kl(c, tf, ms, dias); if (B.length > 300) D[c] = B; } catch (e) {} }
    const R = []; // por combinación: mediana entre monedas
    for (const st of STARTS) for (const mx of MAXS) { if (mx <= st) continue; const tr = [], te = [], pfT = [], pfE = [], nT = [], gE = [];
      for (const [c, B] of Object.entries(D)) { const { up } = sar(B, st, mx), cut = Math.floor(B.length * 0.7), yr = ms / (365 * 864e5);
        const a = sim(B, up, 0, cut), b = sim(B, up, cut, B.length);
        tr.push(a.lr / (cut * yr)); te.push(b.lr / ((B.length - cut) * yr)); pfT.push(a.pf); pfE.push(b.pf); nT.push(b.tr / ((B.length - cut) * yr)); gE.push(b.tr ? b.gan / b.tr : NaN); }
      R.push({ st, mx, entrena_anual: +(med(tr) * 100).toFixed(1), prueba_anual: +(med(te) * 100).toFixed(1), pf_entrena: +med(pfT).toFixed(2), pf_prueba: +med(pfE).toFixed(2), vueltas_por_año: Math.round(med(nT)), aciertos_prueba: +(med(gE) * 100).toFixed(0), monedas_ganan_prueba: te.filter(x => x > 0).length + '/' + te.length }); }
    R.sort((x, y) => y.entrena_anual - x.entrena_anual);
    const clas = R.find(r => r.st === 0.02 && r.mx === 0.2), best = R[0];
    // estabilidad: promedio de los vecinos del elegido en la grilla (si un vecino es mucho peor, el elegido puede ser casualidad)
    const iS = STARTS.indexOf(best.st), iM = MAXS.indexOf(best.mx), vec = R.filter(r => Math.abs(STARTS.indexOf(r.st) - iS) <= 1 && Math.abs(MAXS.indexOf(r.mx) - iM) <= 1 && r !== best);
    out.tf[tf] = { monedas: Object.keys(D).length, velas_btc: (D.BTCUSDT || []).length, elegido: best, clasico: clas, vecinos_prueba_media: vec.length ? +(vec.reduce((a, r) => a + r.prueba_anual, 0) / vec.length).toFixed(1) : null, top5: R.slice(0, 5), mejor_en_prueba: R.slice().sort((x, y) => y.prueba_anual - x.prueba_anual)[0] };
    console.log(tf, JSON.stringify({ e: best, c: clas })); }
  fs.writeFileSync('investigacion-psar.json', JSON.stringify(out, null, 1)); })();
