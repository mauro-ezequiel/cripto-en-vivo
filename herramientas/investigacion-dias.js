/* INVESTIGACIÓN · DÍAS DE LA SEMANA Y HORARIOS (diciembre 2026). No cambia la página ni los bots: solo mide.
   30 criptos de Binance, velas de 1 h, últimos 4 años; el día y la hora en horario de Argentina (UTC−3).
   Para cada día de la semana: cambio promedio y mediano, % de días que sube, volatilidad (cambio absoluto y rango del día),
   cuántas veces cae o sube fuerte, volumen comparado con el promedio de la semana y "fragilidad" (cuánto se mueve por cada unidad de volumen).
   Se separa: últimos 4 años y último año; BTC solo y el conjunto de las 30. Error estándar para ver si las diferencias son reales o ruido. */
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NOW = Date.now(), D = 864e5, T0 = NOW - 4 * 365 * D - 3 * D, T1 = NOW - 365 * D, AR = -3 * 36e5;
const SYMS = ['BTC','ETH','SOL','XRP','BNB','DOGE','ADA','LINK','AVAX','LTC','DOT','TRX','BCH','NEAR','UNI','ATOM','APT','ARB','OP','SUI','FIL','INJ','AAVE','ETC','XLM','HBAR','TIA','SEI','WLD','PEPE'];
async function J(u) { for (let k = 0; k < 4; k++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) {} await sleep(1500 * (k + 1)); } return null; }
async function kl(s) { const out = []; let t = T0; while (t < NOW) { const j = await J(`https://data-api.binance.vision/api/v3/klines?symbol=${s}USDT&interval=1h&startTime=${t}&limit=1000`); if (!j || !j.length) break;
    for (const x of j) out.push({ t: +x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], q: +x[7] }); t = +j[j.length - 1][0] + 1; if (j.length < 1000) break; await sleep(50); } return out; }
const DN = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const r2 = x => x == null || !isFinite(x) ? null : +x.toFixed(2);
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };

(async () => {
  const R = { nota: 'Día y hora de Argentina (UTC−3). cambio = cierre/apertura del día − 1. rango = (máx − mín)/apertura. vol_rel = volumen del día / promedio de su semana. fragilidad = |cambio| / vol_rel (más alto = se mueve más con menos volumen). ee = error estándar del promedio.', dias: {}, horas: {} };
  const days = {}; /* sym -> [{d, wd, ret, rng, q, wk}] */ const hours = {};
  for (const s of SYMS) { const B = await kl(s); console.log(s, B.length); if (B.length < 2000) continue;
    const by = new Map(); for (const b of B) { const ta = b.t + AR, d = Math.floor(ta / D); let o = by.get(d); if (!o) { o = { d, t: b.t, o: b.o, h: b.h, l: b.l, c: b.c, q: 0, n: 0 }; by.set(d, o); } o.h = Math.max(o.h, b.h); o.l = Math.min(o.l, b.l); o.c = b.c; o.q += b.q; o.n++;
      const hr = new Date(ta).getUTCHours(), H = hours[hr] = hours[hr] || { r: [], q: [], qt: [] }; if (b.t >= T1 && s === 'BTC') { H.r.push(Math.abs(b.c / b.o - 1) * 100); H.q.push(b.q); } }
    const L = [...by.values()].filter(o => o.n >= 23).sort((a, b) => a.d - b.d);
    /* volumen relativo a la semana (lunes a domingo de Argentina) */
    const wk = new Map(); for (const o of L) { const dt = new Date(o.d * D), wd = dt.getUTCDay(), k = o.d - ((wd + 6) % 7); o.wd = wd; o.wk = k; const w = wk.get(k) || []; w.push(o.q); wk.set(k, w); }
    days[s] = L.map(o => { const w = wk.get(o.wk); return { t: o.t, wd: o.wd, ret: (o.c / o.o - 1) * 100, rng: (o.h - o.l) / o.o * 100, vr: w.length >= 7 ? o.q / mean(w) : null }; }); }
  const stat = (L, big) => { const ret = L.map(x => x.ret), ab = ret.map(Math.abs), vr = L.map(x => x.vr).filter(x => x != null), fr = L.filter(x => x.vr).map(x => Math.abs(x.ret) / x.vr);
    return { n: L.length, cambio_prom: r2(mean(ret)), ee: r2(sd(ret) / Math.sqrt(L.length)), cambio_mediano: r2(med(ret)), sube_pct: r2(100 * ret.filter(x => x > 0).length / L.length), volat: r2(mean(ab)), rango: r2(mean(L.map(x => x.rng))),
      cae_fuerte_pct: r2(100 * ret.filter(x => x <= -big).length / L.length), sube_fuerte_pct: r2(100 * ret.filter(x => x >= big).length / L.length), vol_rel: r2(mean(vr)), fragilidad: r2(mean(fr)) }; };
  for (const [per, T] of [['4 años', T0], ['último año', T1]]) { R.dias[per] = {};
    for (const [grp, list, big] of [['BTC', ['BTC'], 3], ['30 criptos', Object.keys(days), 5]]) { R.dias[per][grp] = {};
      for (let wd = 0; wd < 7; wd++) { const L = list.flatMap(s => (days[s] || []).filter(x => x.t >= T && x.wd === wd)); R.dias[per][grp][DN[wd]] = stat(L, big); } } }
  for (const [h, H] of Object.entries(hours)) R.horas[h] = { volat_btc: r2(mean(H.r)), vol_btc_mill: r2(mean(H.q) / 1e6) };
  fs.writeFileSync('investigacion-dias.json', JSON.stringify(R, null, 1)); console.log('listo');
})();
