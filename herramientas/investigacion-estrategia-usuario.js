/* PRUEBA EN LA PRÁCTICA DE LA ESTRATEGIA DEL USUARIO (diciembre 2026). No cambia la página ni los bots.
   BTC LONG en velas de 1 h de Binance desde 2020. Cada operación: entrada 200 USDT × 4; a 5 % de la liquidación, salvavidas 150 × 5;
   a 4 % de la nueva liquidación:  A) +150 de margen y aguantar  ·  B) cerrar ahí  ·  C) +150 y luego +250 más (otra mitad) a 4 % de la siguiente.
   Cierra al ganar G USDT (G = 25, 50, 100) o cuando liquidan, o al año (a precio de mercado). Comisión 0,05 % por lado y funding 0,01 % cada 8 h sobre la posición.
   Liquidación aproximada en margen aislado con mantenimiento 0,5 %. Dentro de cada vela se mira primero lo malo (mínimo) y después lo bueno (máximo).
   1) 1.500 entradas al azar (semilla fija) → resultados por operación.  2) "Un año operando": 300 recorridos de 1 año que empiezan en fechas al azar,
   una operación tras otra con 1.000 USDT, el 80 % de cada ganancia a Earn y el resto a la cuenta; si la cuenta baja de 500 se deja de operar. */
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function kl(from) { const out = []; let t = from; while (t < Date.now()) { let j = null; for (let k = 0; k < 4 && !j; k++) { try { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&startTime=${t}&limit=1000`); if (r.ok) j = await r.json(); } catch (e) {} if (!j) await sleep(1500); }
    if (!j || !j.length) break; for (const x of j) out.push({ t: +x[0], h: +x[2], l: +x[3], c: +x[4] }); t = +j[j.length - 1][0] + 1; if (j.length < 1000) break; await sleep(40); } return out; }
const MM = .005, FEE = .0005, FUND = .0001, liq = (avg, N, M) => avg * (1 - (M / N - MM));
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
function trade(B, i0, G, V) { const P = B[i0].c; let q = 800 / P, N = 800, M = 200, avg = P, fees = 800 * FEE, sv = 0, mg = 0, mg2 = 0, L = liq(avg, N, M);
  for (let i = i0 + 1; i < B.length && i <= i0 + 8760; i++) { const b = B[i]; if ((i - i0) % 8 === 0) fees += N * FUND;
    if (!sv && b.l <= L * 1.05) { const T = L * 1.05; q += 750 / T; N += 750; M += 150; avg = N / q; fees += 750 * FEE; sv = 1; L = liq(avg, N, M); }
    if (sv && !mg && b.l <= L * 1.04) { const T = L * 1.04; if (V === 'B') { const pnl = (T / avg - 1) * N - fees - N * FEE; return { r: 'corta', pnl, h: i - i0, sv, mg, i }; } M += 150; mg = 1; L = liq(avg, N, M); }
    if (V === 'C' && mg && !mg2 && b.l <= L * 1.04) { M += 250; mg2 = 1; L = liq(avg, N, M); }
    if (b.l <= L) return { r: 'liquida', pnl: -M - fees, h: i - i0, sv, mg, i };
    const tp = avg * (1 + G / N); if (b.h >= tp) return { r: 'gana', pnl: G - fees - N * FEE, h: i - i0, sv, mg, i };
  } const e = Math.min(B.length - 1, i0 + 8760); return { r: 'abierta', pnl: (B[e].c / avg - 1) * N - fees, h: e - i0, sv, mg, i: e }; }
(async () => {
  const B = await kl(Date.UTC(2020, 0, 1)); console.log('velas', B.length); const R = { nota: 'Ver comentario al inicio. pnl en USDT.', por_operacion: {}, un_anio: {} };
  const starts = []; for (let k = 0; k < 1500; k++) starts.push(Math.floor(rnd() * (B.length - 9000)));
  for (const V of ['A', 'B', 'C']) for (const G of [25, 50, 100]) { const L = starts.map(i => trade(B, i, G, V)), c = r => L.filter(x => x.r === r).length, tot = L.reduce((a, x) => a + x.pnl, 0);
      const hs = L.filter(x => x.r === 'gana').map(x => x.h).sort((a, b) => a - b);
      R.por_operacion[V + G] = { n: L.length, gana_pct: +(100 * c('gana') / L.length).toFixed(1), liquida_pct: +(100 * c('liquida') / L.length).toFixed(1), corta_pct: +(100 * c('corta') / L.length).toFixed(1), abierta_pct: +(100 * c('abierta') / L.length).toFixed(1),
        usa_salvavidas_pct: +(100 * L.filter(x => x.sv).length / L.length).toFixed(1), resultado_prom: +(tot / L.length).toFixed(2), peor: +Math.min(...L.map(x => x.pnl)).toFixed(0), dias_mediana_ganar: hs.length ? +(hs[hs.length >> 1] / 24).toFixed(1) : null }; }
  /* un año operando, una tras otra */
  for (const V of ['A', 'B', 'C']) for (const G of [25, 50, 100]) { const res = []; seed = 999;
    for (let k = 0; k < 300; k++) { let i = Math.floor(rnd() * (B.length - 8760 * 2)); const fin = i + 8760; let cta = 1000, earn = 0, n = 0, liqs = 0, cort = 0;
      while (i < fin && cta >= 500) { const t = trade(B, i, G, V); n++; if (t.pnl > 0) { earn += t.pnl * .8; cta += t.pnl * .2; } else cta += t.pnl; if (t.r === 'liquida') liqs++; if (t.r === 'corta') cort++; i = t.i + 1; }
      res.push({ total: cta + earn, earn, n, liqs, cort }); }
    const tot = res.map(x => x.total).sort((a, b) => a - b), p = f => tot[Math.floor(f * (tot.length - 1))];
    R.un_anio[V + G] = { recorridos: res.length, total_mediana: +p(.5).toFixed(0), total_peor_10pct: +p(.1).toFixed(0), total_mejor_10pct: +p(.9).toFixed(0), peor: +tot[0].toFixed(0),
      termina_ganando_pct: +(100 * res.filter(x => x.total > 1000).length / res.length).toFixed(1), con_alguna_liquidacion_pct: +(100 * res.filter(x => x.liqs > 0).length / res.length).toFixed(1), operaciones_prom: +(res.reduce((a, x) => a + x.n, 0) / res.length).toFixed(1) }; }
  fs.writeFileSync('investigacion-estrategia-usuario.json', JSON.stringify(R, null, 1)); console.log('listo');
})();
