/* LAS SEÑALES DE LOS BOTS CON LA GESTIÓN DE RIESGO DEL USUARIO (diciembre 2026). No cambia la página ni los bots: solo mide.
   1) Corre el backtest de 4 años de los bots con sus reglas actuales (historial-anual.js, BT_DAYS=1460, sin publicar).
   2) Toma cada señal (moneda, hora, dirección, precio de entrada) y, en vez de la salida del bot, aplica la gestión del usuario con velas de 1 h:
      entrada 200 USDT × 4; a 5 % de la liquidación, salvavidas 150 × 5; a 4 % de la nueva liquidación  A) +150 de margen y aguantar  ·  B) cerrar.
      Se cierra al ganar G USDT (25, 50 o 100). Comisión 0,05 % por lado, funding 0,01 % cada 8 h. LONG y SHORT (espejo).
   3) Cuenta de 1.000 USDT: como máximo 2 operaciones abiertas a la vez (500 cada una, como en el plan); si hay 2 abiertas, la señal se saltea.
      80 % de cada ganancia a Earn, el resto a la cuenta. Se mide en los últimos 4 años y en el último año. */
const fs = require('fs'), { execSync } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NOW = Date.now(), D = 864e5, MM = .005, FEE = .0005, FUND = .0001;
const MARG = { medio: 350, tx: 350, x: 50 }, NOM = { medio: 'TRADING', tx: 'TRADING X', x: 'SHOOTER' };
async function kl(s, from) { const out = []; let t = from; while (t < NOW) { let j = null; for (let k = 0; k < 4 && !j; k++) { try { const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${s}USDT&interval=1h&startTime=${t}&limit=1000`); if (r.ok) j = await r.json(); } catch (e) {} if (!j) await sleep(1500); }
    if (!j || !j.length) break; for (const x of j) out.push({ t: +x[0], h: +x[2], l: +x[3], c: +x[4] }); t = +j[j.length - 1][0] + 1; if (j.length < 1000) break; await sleep(30); } return out; }
const liq = (avg, N, M, d) => avg * (1 - d * (M / N - MM));
function sim(B, i0, P, d, G, V, SL) { let mfe = 0, q = 800 / P, N = 800, M = 200, avg = P, fees = 800 * FEE, sv = 0, mg = 0, L = liq(avg, N, M, d);
  const bad = b => d > 0 ? b.l : b.h, good = b => d > 0 ? b.h : b.l, past = (x, y) => d > 0 ? x <= y : x >= y;
  for (let i = i0; i < B.length && i <= i0 + 8760; i++) { const b = B[i]; if ((i - i0) % 8 === 7) fees += N * FUND;
    if (V === 'D') { if (SL && past(bad(b), SL)) return { r: 'stop', pnl: d * (SL / P - 1) * N - fees - N * FEE, tEnd: b.t + 36e5, sv: 0, mfe }; if (past(bad(b), L)) return { r: 'liquida', pnl: -M - fees, tEnd: b.t + 36e5, sv: 0 }; const tp = P * (1 + d * G / N); if (d > 0 ? good(b) >= tp : good(b) <= tp) return { r: 'gana', pnl: G - fees - N * FEE, tEnd: b.t + 36e5, sv: 0, mfe: G }; mfe = Math.max(mfe, d * (good(b) / P - 1) * N); continue; }
    const T1 = L * (1 + d * .05); if (!sv && past(bad(b), T1)) { q += 750 / T1; N += 750; M += 150; avg = N / q; fees += 750 * FEE; sv = 1; L = liq(avg, N, M, d); }
    const T2 = L * (1 + d * .04); if (sv && !mg && past(bad(b), T2)) { if (V === 'B') return { r: 'corta', pnl: d * (T2 / avg - 1) * N - fees - N * FEE, tEnd: b.t + 36e5, sv }; M += 150; mg = 1; L = liq(avg, N, M, d); }
    if (past(bad(b), L)) return { r: 'liquida', pnl: -M - fees, tEnd: b.t + 36e5, sv };
    const tp = avg * (1 + d * G / N); if (d > 0 ? good(b) >= tp : good(b) <= tp) return { r: 'gana', pnl: G - fees - N * FEE, tEnd: b.t + 36e5, sv };
  } const e = Math.min(B.length - 1, i0 + 8760); return { r: 'abierta', pnl: d * (B[e].c / avg - 1) * N - fees, tEnd: B[e].t, sv, mfe }; }
const r1 = x => +(+x).toFixed(1);
(async () => {
  if (!fs.existsSync('historial.json') || process.env.REHACER) execSync('node --max-old-space-size=6500 herramientas/historial-anual.js', { stdio: 'inherit', env: Object.assign({}, process.env, { BT_DAYS: '1460', NO_PUBLISH: '1' }) });
  let H = JSON.parse(fs.readFileSync('historial.json', 'utf8')); if (H.cl_enc) { H = require('./cifra.js').decJ(fs.readFileSync('historial.json', 'utf8')); }
  const ops = H.ops.filter(o => o[6] !== 0 && (o[0] === 'medio' || o[0] === 'tx')).map(o => ({ m: o[0], s: o[2], t: o[3], d: o[4], usd: o[7], P: o[10], tEnd: o[9], sl: o[11] })).sort((a, b) => a.t - b.t);
  console.log('señales', ops.length, 'desde', new Date(ops[0].t).toISOString());
  const K = {}; for (const s of [...new Set(ops.map(o => o.s))]) { K[s] = await kl(s, ops.filter(o => o.s === s)[0].t - 36e5); console.log(s, K[s].length); }
  const idx = (B, t) => { let lo = 0, hi = B.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (B[m].t < t) lo = m + 1; else hi = m; } return lo; };
  const R = { nota: 'Ver comentario al inicio. Resultados en USDT por operación de 200 USDT de entrada. bot_200 = lo que hizo el bot con su propia salida, llevado a 200 USDT de margen.', desde: ops[0].t, por_bot: {}, cuenta: {} };
  const VAR = []; for (const V of ['A', 'B', 'D']) for (const G of [25, 50, 100]) VAR.push(V + G);
  for (const o of ops) { const B = K[o.s]; if (!B || !B.length) continue; const i = idx(B, o.t); if (i >= B.length - 1) continue; o.res = {}; for (const v of VAR) o.res[v] = sim(B, i, o.P, o.d, +v.slice(1), v[0], o.sl > 0 && o.sl < .5 ? o.P * (1 - o.d * o.sl) : null); o.bot200 = o.usd / MARG[o.m] * 200; }
  const done = ops.filter(o => o.res);
  for (const [per, T] of [['4 años', 0], ['2 años', NOW - 730 * D], ['último año', NOW - 365 * D]]) { R.por_bot[per] = {}; R.cuenta[per] = {};
    for (const m of ['medio', 'tx', 'tr+tx']) { const L = done.filter(o => o.t >= T && (m === 'tr+tx' ? o.m !== 'x' : o.m === m)); if (!L.length) continue; const x = { n: L.length, bot_200_total: r1(L.reduce((a, o) => a + o.bot200, 0)), bot_200_gana_pct: r1(100 * L.filter(o => o.bot200 > 0).length / L.length) };
      for (const v of VAR) { const P = L.map(o => o.res[v]); x[v] = { gana_pct: r1(100 * P.filter(p => p.r === 'gana').length / P.length), liquida_pct: r1(100 * P.filter(p => p.r === 'liquida').length / P.length), corta_pct: r1(100 * P.filter(p => p.r === 'corta').length / P.length),
          total: r1(P.reduce((a, p) => a + p.pnl, 0)), por_op: r1(P.reduce((a, p) => a + p.pnl, 0) / P.length), peor: r1(Math.min(...P.map(p => p.pnl))), salvavidas_pct: r1(100 * P.filter(p => p.sv).length / P.length), stop_pct: r1(100 * P.filter(p => p.r === 'stop').length / P.length), abierta_pct: r1(100 * P.filter(p => p.r === 'abierta').length / P.length) }; }
      x.stop_pct = {}; R.por_bot[per][NOM[m] || 'TRADING + TRADING X'] = x; }
    /* cuenta de 1.000 con 2 lugares */
    for (const m of ['tr+tx']) for (const v of ['bot'].concat(VAR)) { let cta = 1000, earn = 0, abiertas = [], tomadas = 0, salteadas = 0, liqs = 0, pk = 1000, dd = 0;
      for (const o of done.filter(o => o.t >= T && o.m !== 'x')) { abiertas = abiertas.filter(a => { if (a.tEnd <= o.t) { if (a.pnl > 0) { earn += a.pnl * .8; cta += a.pnl * .2; } else cta += a.pnl; pk = Math.max(pk, cta + earn); dd = Math.min(dd, cta + earn - pk); return false; } return true; });
        if (abiertas.length >= 2 || cta < 500) { salteadas++; continue; } const res = v === 'bot' ? { pnl: o.bot200, tEnd: o.tEnd || o.t + 3 * D, r: '' } : o.res[v]; abiertas.push(res); tomadas++; if (res.r === 'liquida') liqs++; }
      for (const a of abiertas) { if (a.pnl > 0) { earn += a.pnl * .8; cta += a.pnl * .2; } else cta += a.pnl; }
      (R.cuenta[per]['TRADING + TRADING X'] = R.cuenta[per]['TRADING + TRADING X'] || {})[v] = { final: r1(cta + earn), en_earn: r1(earn), cuenta: r1(cta), tomadas, salteadas, liquidaciones: liqs, peor_caida: r1(dd) }; } }
  /* DETALLE de la variante D (entrada y stop del bot, × 4, meta fija) y del bot como está, por ventana */
  R.detalle = {}; const md = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
  for (const [per, dd] of [['1 mes', 30], ['3 meses', 91], ['6 meses', 182], ['1 año', 365], ['2 años', 730], ['4 años', 1e5]]) { const T = NOW - dd * D, L = done.filter(o => o.m !== 'x' && o.t >= T).sort((a, b) => a.t - b.t); R.detalle[per] = { n: L.length };
    for (const v of ['bot', 'D50', 'D100']) { const P = L.map(o => v === 'bot' ? { pnl: o.bot200, tEnd: o.tEnd || o.t, t: o.t, r: o.bot200 > 0 ? 'gana' : 'stop' } : Object.assign({ t: o.t }, o.res[v])); if (!P.length) continue;
      const W = P.filter(p => p.pnl > 0), Ls = P.filter(p => p.pnl <= 0), tot = P.reduce((a, p) => a + p.pnl, 0);
      let rc = 0, rmax = 0; for (const p of P) { if (p.pnl <= 0) { rc++; rmax = Math.max(rmax, rc); } else rc = 0; }
      const cl = [...P].sort((a, b) => a.tEnd - b.tEnd); let s = 0, pk = 0, ddn = 0; for (const p of cl) { s += p.pnl; pk = Math.max(pk, s); ddn = Math.min(ddn, s - pk); }
      let simul = 0; for (const p of P) simul = Math.max(simul, P.filter(q => q.t <= p.t && q.tEnd > p.t).length);
      const x = { total: r1(tot), por_op: r1(tot / P.length), gana_pct: r1(100 * W.length / P.length), ganancia_prom: W.length ? r1(W.reduce((a, p) => a + p.pnl, 0) / W.length) : 0, perdida_prom: Ls.length ? r1(Ls.reduce((a, p) => a + p.pnl, 0) / Ls.length) : 0,
        peor: r1(Math.min(...P.map(p => p.pnl))), mejor: r1(Math.max(...P.map(p => p.pnl))), peor_racha: rmax, peor_caida_acum: r1(ddn), dias_mediana: r1(md(P.map(p => (p.tEnd - p.t) / D))), max_simultaneas: simul, abiertas_al_final: P.filter(p => p.r === 'abierta').length };
      if (v !== 'bot') { x.llega_25_pct = r1(100 * P.filter(p => (p.mfe || 0) >= 25).length / P.length); x.llega_50_pct = r1(100 * P.filter(p => (p.mfe || 0) >= 50).length / P.length); x.llega_100_pct = r1(100 * P.filter(p => (p.mfe || 0) >= 100).length / P.length); }
      R.detalle[per][v] = x; } }
  R.stop_mediano_pct = r1(100 * md(done.filter(o => o.m !== 'x' && o.sl).map(o => o.sl)));
  fs.writeFileSync('investigacion-bots-gestion.json', JSON.stringify(R, null, 1)); console.log('listo');
})();
