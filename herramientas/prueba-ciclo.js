/* Compara la regla de shorts del ciclo: fija (400 días), dinámica (CICLO_DIN: sigue mientras BTC < media de 200 días) y sin regla.
   Corre historial-anual.js con cada variante (BT_DAYS de la variable DIAS) y resume TRADING y TRADING X. Salida: prueba-ciclo.json */
const { execSync } = require('child_process'), fs = require('fs');
const DIAS = process.env.DIAS || '365', V = { fija: {}, cruce: { CICLO_ALT: 'cruce' }, semanal: { CICLO_ALT: 'semanal' }, ...(process.env.CON_SIN ? { sin_regla: { SIN_CICLO: '1' } } : {}) }, out = { dias: +DIAS, variantes: {} };
const corte = Date.parse('2026-11-10T00:00:00Z');
function res(L) { let eq = 0, pk = 0, dd = 0; L.slice().sort((a, b) => (a[9] || a[3]) - (b[9] || b[3])).forEach(o => { eq += o[7]; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); });
  return { n: L.length, ganadas: L.filter(o => o[7] > 0).length, usd: +L.reduce((a, o) => a + o[7], 0).toFixed(1), maxCaida: +dd.toFixed(1) }; }
for (const [k, env] of Object.entries(V)) {
  const t0 = Date.now();
  try { execSync('node --max-old-space-size=6500 herramientas/historial-anual.js', { env: { ...process.env, ...env, BT_DAYS: DIAS, NO_PUBLISH: '1' }, stdio: ['ignore', 'ignore', 'inherit'], timeout: 4 * 36e5 }); } catch (e) { out.variantes[k] = { err: e.message.slice(0, 300) }; continue; }
  const h = JSON.parse(fs.readFileSync('historial.json', 'utf8')), ops = (h.ops || []).filter(o => (o[0] === 'medio' || o[0] === 'tx') && o[6] !== 0), r = {};
  for (const m of ['medio', 'tx']) { const L = ops.filter(o => o[0] === m);
    const byY = {}; L.forEach(o => { const y = new Date(o[3]).getUTCFullYear(); (byY[y] = byY[y] || []).push(o); });
    r[m] = { todo: res(L), longs: res(L.filter(o => o[4] > 0)), shorts: res(L.filter(o => o[4] < 0)), desde_10nov: res(L.filter(o => o[3] >= corte)), porAño: Object.fromEntries(Object.entries(byY).map(([y, x]) => [y, res(x)])) }; }
  r.abiertas = (h.ops || []).filter(o => (o[0] === 'medio' || o[0] === 'tx') && o[6] === 0).length; r.min = +((Date.now() - t0) / 6e4).toFixed(1);
  out.variantes[k] = r; console.log(k, JSON.stringify(r.medio.todo), JSON.stringify(r.tx.todo));
}
fs.writeFileSync('prueba-ciclo.json', JSON.stringify(out, null, 1));
