/* ¿Conviene esperar más antes de cerrar por tiempo? (diciembre 2026). Corre historial-anual.js con el plazo máximo PLAZO_D días (TRADING y TRADING X)
   y PLAZO_SH_H horas (SHOOTER) y resume. Las vencidas son las que cierran por plazo (código 5). Salida: prueba-plazo.json */
const { execSync } = require('child_process'), fs = require('fs');
const env = { ...process.env, BT_DAYS: process.env.DIAS || '1460', NO_PUBLISH: '1' };
execSync('node --max-old-space-size=6500 herramientas/historial-anual.js', { env, stdio: ['ignore', 'ignore', 'inherit'], timeout: 5 * 36e5 });
const h = JSON.parse(fs.readFileSync('historial.json', 'utf8')), out = { plazo_dias: +(process.env.PLAZO_D || 7), plazo_sh_h: +(process.env.PLAZO_SH_H || 12), dias: +env.BT_DAYS, bots: {} };
function res(L) { let eq = 0, pk = 0, dd = 0; L.slice().sort((a, b) => (a[9] || a[3]) - (b[9] || b[3])).forEach(o => { eq += o[7]; pk = Math.max(pk, eq); dd = Math.min(dd, eq - pk); });
  return { n: L.length, gana: L.length ? Math.round(100 * L.filter(o => o[7] > 0).length / L.length) : 0, usd: +L.reduce((a, o) => a + o[7], 0).toFixed(0), maxCaida: +dd.toFixed(0), dias_prom: L.length ? +(L.reduce((a, o) => a + ((o[9] || o[3]) - o[3]), 0) / L.length / 864e5).toFixed(1) : 0 }; }
for (const m of ['medio', 'tx', 'x']) { const L = (h.ops || []).filter(o => o[0] === m && o[6] !== 0), V = L.filter(o => o[6] === 5);
  out.bots[m] = { todo: res(L), vencidas: res(V), abiertas: (h.ops || []).filter(o => o[0] === m && o[6] === 0).length }; }
fs.writeFileSync('prueba-plazo.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
