/* PANEL DEL CREADOR (diciembre 2026): rendimiento de cada bot, solo lo ve el administrador en la página.
   - Prueba con historia (backtest): historial.json de 4 años, calculado con historial-anual.js (BT_DAYS=1460) con las reglas ACTUALES de cada bot;
     se corta en ventanas de 6 meses, 1, 2 y 4 años. Se recalcula cuando cambia el código de un bot y una vez por semana.
   - En vivo: las señales reales del bot 24 h (bitacora.json), las versiones en práctica (versiones.json) y las operaciones de la IA (ia-ops.json).
   - IA: lo que midió su entrenamiento con datos que no vio (ia.json).
   Escribe panel-bots.json (lo publica herramientas/publicar.js, que lo cifra si existe DATOS_KEY). */
const fs = require('fs');
const NOW = Date.now(), D = 864e5, RAW = 'https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/';
let CIF = null; try { CIF = require('./cifra.js'); } catch (e) {}
async function J(f) { for (let k = 0; k < 3; k++) { try { const r = await fetch(RAW + f + '?t=' + NOW); if (r.ok) { const t = await r.text(); return CIF ? CIF.decJ(t) : JSON.parse(t); } } catch (e) { console.log(f, e.message); } } return null; }
const r1 = x => x == null || !isFinite(x) ? null : +(+x).toFixed(1);
/* estadística de una lista de resultados (en USD o en % del margen) ordenada por tiempo */
function st(L, HT) { const n = L.length; if (!n) return { n: 0 }; let s = 0, pk = 0, dd = 0, rc = 0, rmax = 0, w = 0;
  for (const v of L) { s += v; pk = Math.max(pk, s); dd = Math.min(dd, s - pk); if (v > 0) { w++; rc = 0; } else { rc++; rmax = Math.max(rmax, rc); } }
  const o = { n, gana: r1(100 * w / n), total: r1(s), por_op: r1(s / n), peor_caida: r1(dd), peor_racha: rmax };
  if (HT && HT.length === n) { const h = HT.map(x => +x || 0); o.obj = [1, 2, 3].map(k => h.filter(x => x >= k).length); } return o; }
const WIN = { '6 meses': 182, '1 año': 365, '2 años': 730, '4 años': 1460 }, WLIVE = { '7 días': 7, '30 días': 30, 'todo': 1e5 };
const NOM = { medio: 'TRADING', tx: 'TRADING X', x: 'SHOOTER' };

(async () => {
  const out = { upd: NOW, nota: 'Backtest: USD con el margen de la simulación (350 USD TRADING, 50 USD SHOOTER) y costos. En vivo: % del margen por operación (bot 24 h) o USD (IA).', bt: null, vivo: {}, versiones: {}, ia: {}, general: {} };
  /* ---------- backtest de 4 años ---------- */
  let H = null; try { const t = fs.readFileSync('historial.json', 'utf8'); H = CIF ? CIF.decJ(t) : JSON.parse(t); } catch (e) { console.log('sin historial de 4 años', e.message); }
  if (H && Array.isArray(H.ops)) { const ops = H.ops.filter(o => o[6] !== 0).sort((a, b) => a[3] - b[3]), desde = Math.min(...ops.map(o => o[3]));
    out.bt = { upd: H.upd || NOW, desde, dias: H.dias, bots: {} };
    for (const m of ['medio', 'tx', 'x']) { const L = ops.filter(o => o[0] === m); out.bt.bots[m] = { nombre: NOM[m], ventanas: {} };
      for (const [k, d] of Object.entries(WIN)) { const T = NOW - d * D; const F = L.filter(o => o[3] >= T); out.bt.bots[m].ventanas[k] = desde > T + 30 * D ? { n: 0, falta: true } : st(F.map(o => o[7]), F.map(o => o[5])); } }
    const all = ops.filter(o => ['medio', 'tx', 'x'].includes(o[0])); out.bt.todos = {}; for (const [k, d] of Object.entries(WIN)) { const T = NOW - d * D; const F = all.filter(o => o[3] >= T); out.bt.todos[k] = desde > T + 30 * D ? { n: 0, falta: true } : st(F.map(o => o[7]), F.map(o => o[5])); } }
  if (!out.bt) { const prev = await J('panel-bots.json'); if (prev && prev.bt) out.bt = prev.bt; } /* sin backtest nuevo: queda el último */
  /* ---------- en vivo: bot 24 h ---------- */
  const bit = await J('bitacora.json'); if (bit && bit.ops) { const L = bit.ops.filter(o => o.out && o.out.pct != null).sort((a, b) => a.out.t - b.out.t);
    for (const m of ['medio', 'tx', 'x']) { const M = L.filter(o => o.m === m); out.vivo[m] = { nombre: NOM[m], ventanas: {}, abiertas: bit.ops.filter(o => o.m === m && !o.out).length, ultima: M.length ? M.at(-1).t : null };
      for (const [k, d] of Object.entries(WLIVE)) { const F = M.filter(o => o.out.t >= NOW - d * D); out.vivo[m].ventanas[k] = st(F.map(o => o.out.pct), F.map(o => o.out.hit)); } }
    out.general.bots_vivo = {}; for (const [k, d] of Object.entries(WLIVE)) { const F = L.filter(o => o.out.t >= NOW - d * D); out.general.bots_vivo[k] = st(F.map(o => o.out.pct), F.map(o => o.out.hit)); } }
  /* ---------- versiones en práctica ---------- */
  const ver = await J('versiones.json'); if (ver && ver.ops) { for (const [m, V] of Object.entries(ver.versiones || {})) { const cur = V.at(-1);
      out.versiones[m] = V.slice(-4).map(v => { const M = ver.ops.filter(o => o.m === m && o.v === v.v && o.out && o.out.pct != null).sort((a, b) => a.out.t - b.out.t); return { v: v.v, desde: v.desde, txt: v.txt, actual: v === cur, ...st(M.map(o => o.out.pct), M.map(o => o.out.hit)) }; }); } }
  /* ---------- IA ---------- */
  const io = await J('ia-ops.json'); if (io && io.ops) { const C = io.ops.filter(o => o.st !== 'open').sort((a, b) => (a.closeT || a.t) - (b.closeT || b.t));
    for (const f of ['sh', 'tr']) for (const pr of [0, 1]) { const M = C.filter(o => o.f === f && !!o.pr === !!pr), k = f + (pr ? '_practica' : '_real'); out.ia[k] = { nombre: (f === 'sh' ? 'IA SHOOTER' : 'IA TRADING') + (pr ? ' (práctica)' : ' (real)'), ventanas: {} };
      for (const [w, d] of Object.entries(WLIVE)) { const F = M.filter(o => (o.closeT || o.t) >= NOW - d * D); out.ia[k].ventanas[w] = st(F.map(o => o.pnl || 0), F.map(o => o.hit)); } }
    out.general.ia_real = {}; for (const [w, d] of Object.entries(WLIVE)) { const F = C.filter(o => !o.pr && (o.closeT || o.t) >= NOW - d * D); out.general.ia_real[w] = st(F.map(o => o.pnl || 0), F.map(o => o.hit)); } }
  const ia = await J('ia.json'); if (ia) for (const f of ['tr', 'sh']) { const E = ia[f] && ia[f].entry; if (!E) continue; const t = E.test || {};
    out.ia['bt_' + f] = { nombre: f === 'sh' ? 'IA SHOOTER' : 'IA TRADING', apta: !!E.apta, auc: t.auc != null ? +(+t.auc).toFixed(3) : null, base: t.base != null ? r1(t.base * (t.base <= 1 ? 100 : 1)) : null, top20: t.top20 != null ? r1(t.top20 * (t.top20 <= 1 ? 100 : 1)) : null, propias: t.propias ? { n: t.propias.n, gana: t.propias.gana, pct: t.propias.pct, base_pct: t.propias.base_pct, bot_pct: t.propias.bot_pct, peor: t.propias.peor } : null, n: t.n || null }; }
  /* ---------- vigía (diciembre 2026): ¿el bot en vivo da las mismas señales que su prueba con historia? ----------
     Compara los últimos 30 días de historial.json (el backtest diario del último año, con las reglas actuales) contra bitacora.json (lo que mandó el bot 24 h).
     Una señal coincide si es el mismo bot, moneda y dirección con menos de 8 h de diferencia (2 h en SHOOTER). Avisa si difieren más del 30 % o si el vivo está mudo. */
  try { const H1 = await J('historial.json'), B = bit; if (H1 && H1.ops && B && B.ops) { const T0 = NOW - 30 * D, V = { upd: NOW, dias: 30, bots: {}, alarma: [] };
      const sy = s => /USDT$/.test(s) ? s : s + 'USDT', f = t => new Date(t).toISOString().slice(5, 16).replace('T', ' ');
      for (const m of ['medio', 'tx', 'x']) { const tol = (m === 'x' ? 2 : 8) * 36e5, bt = H1.ops.filter(o => o[0] === m && o[3] >= T0 && o[3] <= NOW - 6 * 36e5).map(o => ({ s: sy(o[2]), d: o[4], t: o[3] })),
          lv = B.ops.filter(o => o.m === m && o.t >= T0 && o.t <= NOW - 6 * 36e5).map(o => ({ s: o.sym, d: o.dir, t: o.t })), usa = new Set();
        const falt = bt.filter(a => { const k = lv.findIndex((b, i) => !usa.has(i) && b.s === a.s && b.d === a.d && Math.abs(b.t - a.t) < tol); if (k >= 0) { usa.add(k); return false; } return true; });
        const extra = lv.filter((b, i) => !usa.has(i)), coinc = bt.length - falt.length, dif = falt.length + extra.length, base = Math.max(bt.length, lv.length, 1);
        const ult = B.ops.filter(o => o.m === m).reduce((a, o) => Math.max(a, o.t), 0), ultBt = H1.ops.filter(o => o[0] === m).reduce((a, o) => Math.max(a, o[3]), 0);
        const al = (base >= 3 && dif / base > 0.3) ? 'difieren ' + Math.round(100 * dif / base) + ' %' : (bt.length >= 2 && !lv.length) ? 'el vivo no dio ninguna señal y la prueba dio ' + bt.length : null;
        V.bots[m] = { nombre: NOM[m], prueba: bt.length, vivo: lv.length, coinciden: coinc, solo_prueba: falt.slice(-8).map(a => (a.d > 0 ? '▲ ' : '▼ ') + a.s.replace('USDT', '') + ' ' + f(a.t)), solo_vivo: extra.slice(-8).map(a => (a.d > 0 ? '▲ ' : '▼ ') + a.s.replace('USDT', '') + ' ' + f(a.t)), ultima_vivo: ult || null, ultima_prueba: ultBt || null, alarma: al };
        if (al) V.alarma.push(NOM[m] + ': ' + al); }
      out.vigia = V; } } catch (e) { console.log('vigía', e.message); }
  fs.writeFileSync('panel-bots.json', JSON.stringify(out));
  console.log(JSON.stringify(out).slice(0, 3000));
})();
