/* Sonda: qué devuelven las fuentes del dólar y del USDT en pesos, y si dejan leer desde el navegador (CORS). Salida: sonda-dolar.json */
const U = ['https://criptoya.com/api/dolar', 'https://criptoya.com/api/usdt/ars/100', 'https://criptoya.com/api/binancep2p/usdt/ars/100', 'https://dolarapi.com/v1/dolares', 'https://api.argentinadatos.com/v1/cotizaciones/dolares/cripto'];
(async () => { const out = {};
  for (const u of U) { try { const r = await fetch(u, { headers: { Origin: 'https://mauro-ezequiel.github.io' } }), t = await r.text();
      out[u] = { st: r.status, cors: r.headers.get('access-control-allow-origin'), body: t.length > 6000 ? t.slice(0, 3000) + ' … ' + t.slice(-1500) : t }; } catch (e) { out[u] = { err: e.message }; } }
  require('fs').writeFileSync('sonda-dolar.json', JSON.stringify(out, null, 1)); })();
