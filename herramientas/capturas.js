/* AUDITORÍA DE CARGA (diciembre 2026, rama temporal): qué pide la página, cuántas veces, cuánto pesa y qué funciones gastan más tiempo al abrir.
   La conexión en vivo de Binance se simula abierta (desde EE.UU. está bloqueada y si se corta la página recarga todo, cosa que en Argentina no pasa). */
const fs = require('fs'), { chromium } = require('playwright-core');
(async () => { fs.mkdirSync('capturas', { recursive: true });
  const br = await chromium.launch({ channel: 'chrome' }), pg = await br.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await pg.addInitScript(() => { const W = window.WebSocket; window.WebSocket = function (u, p) { if (/binance/.test(String(u))) { const f = { readyState: 1, url: u, send() {}, close() { f.readyState = 3; }, addEventListener() {}, removeEventListener() {} }; setTimeout(() => f.onopen && f.onopen({}), 50); return f; } return new W(u, p); }; window.WebSocket.OPEN = 1; window.WebSocket.CLOSED = 3; window.WebSocket.CONNECTING = 0; window.WebSocket.CLOSING = 2; });
  await pg.route(/https:\/\/api\.binance\.com\/api\/v3\/.*/, r => r.continue({ url: r.request().url().replace('https://api.binance.com', 'https://data-api.binance.vision') }));
  const cdp = await pg.context().newCDPSession(pg); await cdp.send('Network.enable'); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  const R = new Map(), T0 = Date.now(); let fase = 'carga';
  cdp.on('Network.requestWillBeSent', e => { if (/^data:|^blob:/.test(e.request.url)) return; R.set(e.requestId, { u: e.request.url, t: Date.now() - T0, fase, kb: 0, st: null }); });
  cdp.on('Network.responseReceived', e => { const x = R.get(e.requestId); if (x) x.st = e.response.status; });
  cdp.on('Network.loadingFinished', e => { const x = R.get(e.requestId); if (x) x.kb = e.encodedDataLength / 1024; });
  cdp.on('Network.loadingFailed', e => { const x = R.get(e.requestId); if (x) x.st = 'falló'; });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await cdp.send('Profiler.start');
  await pg.goto((process.env.PAGE || 'https://mauro-ezequiel.github.io/cripto-en-vivo/') + '?t=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await pg.waitForTimeout(15000);
  const prof = (await cdp.send('Profiler.stop')).profile;
  fase = 'quieta'; await pg.waitForTimeout(120000);
  // tiempo propio por función durante los primeros 15 s
  const dt = {}; prof.samples.forEach((id, i) => { dt[id] = (dt[id] || 0) + (prof.timeDeltas[i] || 0); });
  const fn = {}; for (const n of prof.nodes) { const c = n.callFrame; if (!/index\.html|localhost:8080\/(\?|$)/.test(c.url) && !/github\.io/.test(c.url)) { const k = c.url ? (c.url.split('/').pop().slice(0, 40) || 'otro') : (c.functionName || '(sistema)'); fn['[externo] ' + k] = (fn['[externo] ' + k] || 0) + (dt[n.id] || 0); continue; }
    const k = (c.functionName || '(anónima)') + ' L' + (c.lineNumber + 1); fn[k] = (fn[k] || 0) + (dt[n.id] || 0); }
  const topFn = Object.entries(fn).map(([k, v]) => [k, +(v / 1000).toFixed(0)]).sort((a, b) => b[1] - a[1]).slice(0, 60);
  const key = u => { try { const x = new URL(u); let k = x.host + x.pathname; const q = x.searchParams; if (q.get('symbol')) k += ' ' + q.get('symbol'); if (q.get('interval')) k += ' ' + q.get('interval'); if (q.get('limit')) k += ' lim' + q.get('limit'); return k.slice(0, 120); } catch (e) { return u.slice(0, 120); } };
  const agr = f => { const m = {}; for (const x of R.values()) { if (x.fase !== f) continue; const k = key(x.u); const o = m[k] = m[k] || { n: 0, kb: 0, st: {} }; o.n++; o.kb += x.kb; o.st[x.st] = (o.st[x.st] || 0) + 1; } return Object.entries(m).map(([k, o]) => ({ k, n: o.n, kb: +o.kb.toFixed(1), st: o.st })).sort((a, b) => b.kb - a.kb); };
  const tot = f => { let n = 0, kb = 0; for (const x of R.values()) if (x.fase === f) { n++; kb += x.kb; } return { pedidos: n, kb: +kb.toFixed(0) }; };
  // repetidos: misma dirección exacta pedida 2+ veces en la carga
  const rep = {}; for (const x of R.values()) if (x.fase === 'carga') rep[x.u] = (rep[x.u] || 0) + 1;
  const dom = await pg.evaluate(() => ({ nodos: document.getElementsByTagName('*').length, secciones: [...document.querySelectorAll('main>section,main>div')].map(s => ({ id: s.id, nodos: s.getElementsByTagName('*').length, visible: s.offsetParent !== null })).sort((a, b) => b.nodos - a.nodos).slice(0, 25), html_kb: Math.round(document.documentElement.outerHTML.length / 1024), ls_kb: Math.round(JSON.stringify(localStorage).length / 1024), timers: 0 }));
  fs.writeFileSync('capturas/auditoria.json', JSON.stringify({ carga: tot('carga'), quieta_2min: tot('quieta'), porDestino_carga: agr('carga'), porDestino_quieta: agr('quieta'), repetidos_carga: Object.entries(rep).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 40), cpu_ms_15s: topFn, dom, errs: errs.slice(0, 20) }, null, 1));
  fs.writeFileSync('capturas/errores.json', JSON.stringify({ errs }));
  await br.close();
})();
