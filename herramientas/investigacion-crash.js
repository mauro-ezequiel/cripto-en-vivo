/* INVESTIGACIÓN · MOVIMIENTOS VIOLENTOS (diciembre 2026). No cambia la página ni los bots: solo mide.
   A) Qué pasó en los últimos 30 días: BTC, ETH, 20 criptos, acciones (Yahoo), funding, interés abierto y relación long/short de Binance.
   B) ¿Qué datos avisan ANTES de una caída violenta? BTC 1 h desde 2020. "Caída violenta" = el precio toca −7 % o menos en las 24 h siguientes.
      Cada señal se mide con datos hasta la vela actual (sin mirar el futuro). Se compara contra la base (cualquier hora),
      separando 2020-2023 (descubrir) y 2024-2026 (comprobar con datos que no se usaron para elegir).
   C) ¿Un freno en los bots habría evitado pérdidas? Se cruzan las operaciones reales de la IA (ia-ops) y de los bots (bitácora) con esas señales. */
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const H = 36e5, NOW = Date.now(), SPLIT = Date.UTC(2024, 0, 1);
async function J(u, t = 4) { for (let k = 0; k < t; k++) { try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' } }); if (r.ok) return await r.json(); } catch (e) {} await sleep(1500 * (k + 1)); } return null; }
async function kl(s, tf, from, base = 'https://data-api.binance.vision/api/v3/klines') { const out = []; let t = from;
  while (t < NOW) { const j = await J(`${base}?symbol=${s}&interval=${tf}&startTime=${t}&limit=1000`); if (!j || !j.length) break;
    for (const x of j) out.push({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] }); t = +j[j.length - 1][0] + 1; if (j.length < 1000) break; await sleep(60); } return out; }
const ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = null; for (let i = 0; i < a.length; i++) { e = e == null ? a[i] : a[i] * k + e * (1 - k); o.push(i >= n - 1 ? e : NaN); } return o; };
function atr(B, n = 14) { const o = Array(B.length).fill(NaN); let a = 0; for (let i = 1; i < B.length; i++) { const tr = Math.max(B[i].h - B[i].l, Math.abs(B[i].h - B[i - 1].c), Math.abs(B[i].l - B[i - 1].c)); a = i <= n ? a + tr / n : (a * (n - 1) + tr) / n; if (i >= n) o[i] = a; } return o; }
const pct = (a, b) => b ? +(100 * a / b).toFixed(1) : null, r2 = x => x == null || !isFinite(x) ? null : +x.toFixed(2);
const day = t => new Date(t).toISOString().slice(0, 10);

(async () => {
  const F = 'https://fapi.binance.com';
  const R = { nota: 'Ver comentario al inicio del script. Caída violenta = toca −7 % o menos en las 24 h siguientes (BTC).', A: {}, B: {}, C: {} };
  const save = () => fs.writeFileSync('investigacion-crash.json', JSON.stringify(R, null, 1));
  /* ---------- A) últimos 30 días ---------- */
  if (!process.env.SOLO_B) {
  const T30 = NOW - 32 * 864e5, ALTS = ['ETH','SOL','XRP','BNB','DOGE','ADA','LINK','AVAX','LTC','DOT','TRX','BCH','NEAR','UNI','SUI','HYPE','PEPE','ENA','ZEC','AAVE'];
  const rec = {}; for (const s of ['BTC'].concat(ALTS)) { rec[s] = await kl(s + 'USDT', '1h', T30); }
  const worst = (B, w) => { let best = { d: 0 }; for (let i = w; i < B.length; i++) { const hi = Math.max(...B.slice(i - w, i).map(x => x.h)), d = (B[i].l / hi - 1) * 100; if (d < best.d) best = { d: r2(d), hasta: new Date(B[i].t).toISOString().slice(0, 16), desde_max: r2(hi) }; } return best; };
  R.A.cripto = {}; for (const [s, B] of Object.entries(rec)) { if (!B.length) continue; const c0 = B[0].c, c1 = B.at(-1).c, mx = Math.max(...B.map(x => x.h));
    R.A.cripto[s] = { precio: c1, cambio_30d: r2((c1 / c0 - 1) * 100), desde_max_30d: r2((c1 / mx - 1) * 100), peor_24h: worst(B, 24), peor_4h: worst(B, 4) }; }
  const btc = rec.BTC; R.A.btc_diario = []; { const byD = {}; for (const b of btc) { const d = day(b.t); (byD[d] = byD[d] || []).push(b); }
    for (const [d, L] of Object.entries(byD).slice(-21)) R.A.btc_diario.push({ d, ap: r2(L[0].o), max: r2(Math.max(...L.map(x => x.h))), min: r2(Math.min(...L.map(x => x.l))), ci: r2(L.at(-1).c), cambio: r2((L.at(-1).c / L[0].o - 1) * 100) }); }
  /* derivados */
    const oi = await J(`${F}/futures/data/openInterestHist?symbol=BTCUSDT&period=4h&limit=180`), ls = await J(`${F}/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=4h&limit=180`), fr = await J(`${F}/fapi/v1/fundingRate?symbol=BTCUSDT&limit=90`);
  R.A.derivados = { interes_abierto_btc: oi && oi.filter((_, i) => i % 6 === 5).map(x => ({ d: new Date(+x.timestamp).toISOString().slice(0, 13), oi_usd_mil_m: r2(+x.sumOpenInterestValue / 1e9) })),
    long_short_cuentas: ls && ls.filter((_, i) => i % 6 === 5).map(x => ({ d: new Date(+x.timestamp).toISOString().slice(0, 13), longs_pct: r2(+x.longAccount * 100) })),
    funding_btc: fr && fr.filter((_, i) => i % 3 === 2).map(x => ({ d: new Date(+x.fundingTime).toISOString().slice(0, 13), pct: +(+x.fundingRate * 100).toFixed(4) })) };
  /* acciones */
  R.A.acciones = {}; for (const s of ['SPY','QQQ','NVDA','TSLA','COIN','MSTR','MELI','YPF','GGAL','^VIX']) { const j = await J(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?range=1mo&interval=1d`);
    const q = j && j.chart && j.chart.result && j.chart.result[0]; if (!q) continue; const C = q.indicators.quote[0].close, Tm = q.timestamp; const L = Tm.map((t, i) => ({ d: day(t * 1e3), c: C[i] })).filter(x => x.c != null);
    let pe = { d: 0 }; for (let i = 1; i < L.length; i++) { const d = (L[i].c / L[i - 1].c - 1) * 100; if (d < pe.d) pe = { d: r2(d), dia: L[i].d }; }
    R.A.acciones[s] = { ultimo: r2(L.at(-1).c), cambio_1m: r2((L.at(-1).c / L[0].c - 1) * 100), peor_dia: pe, ultimos: L.slice(-8).map(x => [x.d, r2(x.c)]) }; }
  save(); console.log('A listo'); }

  /* ---------- B) señales previas a caídas violentas, BTC 1 h desde 2020 ---------- */
  const T0 = Date.UTC(2020, 0, 1); const B = await kl('BTCUSDT', '1h', T0); console.log('btc 1h', B.length);
  const AL = {}; for (const s of ['ETH','SOL','XRP','BNB','DOGE','ADA','LINK','AVAX','LTC','DOT']) { AL[s] = await kl(s + 'USDT', '1h', T0); console.log(s, AL[s].length); }
  let FR = []; { let t = T0; while (t < NOW) { const j = await J(`${F}/fapi/v1/fundingRate?symbol=BTCUSDT&startTime=${t}&limit=1000`); if (!j || !j.length) break; FR = FR.concat(j.map(x => [+x.fundingTime, +x.fundingRate])); t = j.at(-1).fundingTime + 1; if (j.length < 1000) break; await sleep(200); } }
  console.log('funding', FR.length);
  const c = B.map(x => x.c), A = atr(B), e200 = ema(c, 200), e800 = ema(c, 800), n = B.length;
  const atrMed = A.map((_, i) => { if (i < 720 || isNaN(A[i])) return NaN; const w = A.slice(i - 720, i).filter(x => !isNaN(x)).sort((a, b) => a - b); return w[w.length >> 1]; });
  /* ancho: % de las 10 alts por debajo de su EMA 200 (1 h) */
  const brd = new Float64Array(n).fill(NaN); { const idx = new Map(B.map((b, i) => [b.t, i])), cnt = new Float64Array(n), tot = new Float64Array(n);
    for (const L of Object.values(AL)) { const cc = L.map(x => x.c), e = ema(cc, 200); L.forEach((b, k) => { const i = idx.get(b.t); if (i == null || isNaN(e[k])) return; tot[i]++; if (b.c < e[k]) cnt[i]++; }); }
    for (let i = 0; i < n; i++) if (tot[i] >= 6) brd[i] = cnt[i] / tot[i]; }
  const frAt = (() => { let k = 0; return t => { while (k + 1 < FR.length && FR[k + 1][0] <= t) k++; return FR[k] && FR[k][0] <= t ? FR[k][1] : null; }; })();
  const lo20 = new Float64Array(n).fill(NaN); { const dq = []; for (let i = 0; i < n; i++) { while (dq.length && B[dq.at(-1)].l >= B[i].l) dq.pop(); dq.push(i); while (dq[0] <= i - 480) dq.shift(); if (i >= 480) lo20[i] = B[dq[0]].l; } }
  /* resultado: mínimo de las 24 h siguientes */
  const fut = new Float64Array(n).fill(NaN); { const dq = []; for (let i = n - 1; i >= 0; i--) { /* mínimo de i+1..i+24 */ while (dq.length && B[dq.at(-1)].l >= B[i + 1 < n ? i + 1 : i].l) dq.pop(); if (i + 1 < n) dq.push(i + 1); while (dq.length && dq[0] > i + 24) dq.shift(); if (i + 24 < n && dq.length) fut[i] = B[dq[0]].l / c[i] - 1; } }
  const sig = i => { const r24 = c[i] / c[i - 24] - 1, r72 = c[i] / c[i - 72] - 1, f = frAt(B[i].t), dw = new Date(B[i].t).getUTCDay();
    return { 'cae ≥5 % en 24 h': r24 <= -.05, 'cae ≥10 % en 3 días': r72 <= -.10, 'tendencia bajista (bajo EMA 200 de 4 h)': c[i] < e800[i] && e800[i] < e800[i - 24], 'volatilidad ×1,8 sobre lo normal': A[i] / atrMed[i] >= 1.8,
      'rompe el mínimo de 20 días': c[i] < lo20[i - 1], '≥ 80 % de las alts bajo su EMA 200': brd[i] >= .8, 'funding alto (> 0,03 %)': f != null && f > .0003, 'funding negativo (< −0,01 %)': f != null && f < -.0001,
      'fin de semana': dw === 0 || dw === 6, 'sube ≥5 % en 24 h': r24 >= .05 }; };
  const keys = Object.keys(sig(900)), combos = keys.map(k => [k]); for (let a = 0; a < keys.length; a++) for (let b = a + 1; b < keys.length; b++) combos.push([keys[a], keys[b]]);
  const st = {}, base = { tr: [0, 0], te: [0, 0] }; const ev = []; let lastEv = -1e9;
  for (let i = 900; i < n - 24; i++) { if (isNaN(fut[i]) || isNaN(atrMed[i])) continue; const y = fut[i] <= -.07 ? 1 : 0, part = B[i].t < SPLIT ? 'tr' : 'te'; base[part][0] += y; base[part][1]++;
    if (y && i - lastEv > 24) { ev.push(i); } if (y) lastEv = i;
    const S = sig(i); for (const cb of combos) { if (!cb.every(k => S[k])) continue; const k = cb.join(' + '); const o = st[k] = st[k] || { tr: [0, 0], te: [0, 0], ev: new Set() }; o[part][0] += y; o[part][1]++; } }
  /* para cada caída (evento), ¿la señal estaba encendida en alguna de las 24 h previas al inicio? */
  for (const i0 of ev) { for (let j = Math.max(900, i0 - 24); j <= i0; j++) { const S = sig(j); for (const cb of combos) if (cb.every(k => S[k])) st[cb.join(' + ')].ev.add(i0); } }
  const P = x => x[1] ? x[0] / x[1] : null, bT = P(base.tr), bE = P(base.te), hrs = (n - 900) || 1;
  R.B.base = { tr_pct: r2(bT * 100), te_pct: r2(bE * 100), eventos: ev.length, eventos_lista: ev.map(i => ({ d: new Date(B[i].t).toISOString().slice(0, 13), cae_pct: r2(fut[i] * 100) })) };
  R.B.senales = Object.entries(st).map(([k, o]) => ({ k, horas_pct: r2(100 * (o.tr[1] + o.te[1]) / hrs), tr_pct: r2(P(o.tr) * 100), tr_n: o.tr[1], te_pct: r2(P(o.te) * 100), te_n: o.te[1], veces_base_te: r2(P(o.te) / bE), veces_base_tr: r2(P(o.tr) / bT), avisa_eventos_pct: pct(o.ev.size, ev.length) }))
    .filter(r => r.tr_n >= 150).sort((a, b) => (b.veces_base_tr || 0) - (a.veces_base_tr || 0));
  /* regla compuesta que usa la página: TORMENTA / PRECAUCIÓN / NORMAL */
  const nivel = i => { const S = sig(i), v = S['volatilidad ×1,8 sobre lo normal'], d1 = S['cae ≥5 % en 24 h'], d3 = S['cae ≥10 % en 3 días'];
    return (d1 && v) || (d3 && v) || (d1 && d3) ? 2 : d1 || d3 || v ? 1 : 0; };
  { const g = {}; const eAlt = {}; const altFut = (i) => { let k = 0, s = 0; for (const L of Object.values(AL)) { const j = L.findIndex ? null : null; } return null; };
    for (let i = 900; i < n - 24; i++) { if (isNaN(fut[i]) || isNaN(atrMed[i])) continue; const lv = nivel(i), part = B[i].t < SPLIT ? 'tr' : 'te', k = lv + part, o = g[k] = g[k] || { n: 0, c7: 0, c5: 0, c10: 0, peor: 0 };
      o.n++; o.c7 += fut[i] <= -.07; o.c5 += fut[i] <= -.05; o.c10 += fut[i] <= -.10; o.peor = Math.min(o.peor, fut[i]); }
    R.B.niveles = Object.fromEntries(Object.entries(g).map(([k, o]) => [k, { horas: o.n, cae5_pct: pct(o.c5, o.n), cae7_pct: pct(o.c7, o.n), cae10_pct: pct(o.c10, o.n), peor_pct: r2(o.peor * 100) }]));
    R.B.niveles_eventos = { avisados_en_24h_previas: pct(ev.filter(i0 => { for (let j = Math.max(900, i0 - 24); j <= i0; j++) if (nivel(j) === 2) return true; return false; }).length, ev.length),
      con_precaucion_o_mas: pct(ev.filter(i0 => { for (let j = Math.max(900, i0 - 24); j <= i0; j++) if (nivel(j) >= 1) return true; return false; }).length, ev.length) };
    /* alts: ¿la tormenta de BTC anticipa caídas de las alts? (mínimo de 24 h ≤ −10 %) */
    const ga = {}; for (const [s, L] of Object.entries(AL)) { const im = new Map(L.map((b, k) => [b.t, k])); for (let i = 900; i < n - 24; i += 1) { const k = im.get(B[i].t); if (k == null || k + 24 >= L.length || isNaN(atrMed[i])) continue;
        let mn = Infinity; for (let j = k + 1; j <= k + 24; j++) mn = Math.min(mn, L[j].l); const y = mn / L[k].c - 1 <= -.10, lv = nivel(i), part = B[i].t < SPLIT ? 'tr' : 'te', o = ga[lv + part] = ga[lv + part] || [0, 0]; o[0] += y; o[1]++; } }
    R.B.alts_cae10_24h = Object.fromEntries(Object.entries(ga).map(([k, o]) => [k, pct(o[0], o[1])])); }
  /* hoy */
  R.B.hoy = Array.from({ length: 72 }, (_, q) => n - 72 + q).map(i => ({ h: new Date(B[i].t).toISOString().slice(5, 13), nivel: nivel(i), r24: r2((c[i] / c[i - 24] - 1) * 100), vol: r2(A[i] / atrMed[i]) }));
  save(); console.log('B listo');

  /* ---------- C) ¿un freno en los bots habría ayudado? ---------- */
  const raw = f => J(`https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/${f}`);
  const ia = await raw('ia-ops.json'), bit = await raw('bitacora.json'); const idx = t => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (B[m].t <= t) lo = m; else hi = m - 1; } return lo; };
  const grp = (ops, val, dirF) => { const out = {}; for (const o of ops) { const v = val(o); if (v == null) continue; const i = idx(o.t - 1); if (i < 900) continue; const S = sig(i), d = dirF(o);
      const lvv = nivel(i); for (const k of keys.concat(['TODAS', 'NIVEL tormenta', 'NIVEL precaución o más'])) { const on = k === 'TODAS' ? true : k === 'NIVEL tormenta' ? lvv === 2 : k === 'NIVEL precaución o más' ? lvv >= 1 : !!S[k]; const g = out[k] = out[k] || { on: [0, 0, 0], off: [0, 0, 0] }, x = g[on ? 'on' : 'off']; x[0]++; x[1] += v > 0; x[2] += v; } }
    return Object.entries(out).map(([k, g]) => ({ k, con_n: g.on[0], con_gana_pct: pct(g.on[1], g.on[0]), con_resultado: r2(g.on[2]), sin_n: g.off[0], sin_gana_pct: pct(g.off[1], g.off[0]), sin_resultado: r2(g.off[2]) })); };
  if (ia && ia.ops) { const L = ia.ops.filter(o => o.st !== 'open'); for (const pr of [0, 1]) { const M = L.filter(o => !!o.pr === !!pr && o.dir === 1); if (M.length >= 20) R.C['ia_long_' + (pr ? 'practica' : 'real')] = { n: M.length, por_senal: grp(M, o => o.pnl, o => o.dir).filter(r => r.k.startsWith('NIVEL') || r.k === 'TODAS') }; } for (const f of ['sh', 'tr']) for (const dir of [1, -1]) { const M = L.filter(o => o.f === f && o.dir === dir); if (M.length < 20) continue;
      R.C['ia_' + f + (dir > 0 ? '_long' : '_short')] = { n: M.length, desde: day(Math.min(...M.map(o => o.t))), por_senal: grp(M, o => o.pnl, o => o.dir) }; } }
  if (bit && bit.ops) { const L = bit.ops.filter(o => o.out && o.out.pct != null); for (const m of ['medio', 'tx', 'x']) for (const dir of [1, -1]) { const M = L.filter(o => o.m === m && o.dir === dir); if (M.length < 8) continue;
      R.C['bot_' + m + (dir > 0 ? '_long' : '_short')] = { n: M.length, por_senal: grp(M, o => o.out.pct, o => o.dir) }; } }
  save(); console.log('listo');
})();
