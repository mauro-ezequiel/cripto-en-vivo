/* Reproduce, con datos de ese momento, lo que el bot en vivo (senales-bot.js) habría decidido
   en cada señal TRADING / TRADING X del backtest. Sirve para encontrar por qué el vivo no dio
   señales que el backtest sí dio. Salida: replay-trading.json */
const fs = require('fs'), path = require('path'), Module = require('module');
const DVL = require('./dvol-lib.js');
let src = fs.readFileSync(path.join(__dirname, '..', 'senales-bot.js'), 'utf8');
src = src.replace('const kl = (s, t, n) => getJ(`${API}/klines?symbol=${s}&interval=${t}&limit=${n}`)', 'const kl = (s, t, n) => getJ(`${API}/klines?symbol=${s}&interval=${t}&limit=${n}&endTime=${globalThis.__T - 1}`)');
if (!src.includes('globalThis.__T')) throw new Error('no pude parchear kl');
src = src.replace(/\nrun\(\);\s*$/, '\nglobalThis.__B = { calcRSI, calcST, wilder, trArr, closes, cycFall, lastBarStats, evalTrading, withCandles, calcADX, emaArr, kl, agg3h, SIGCFG, MINCERT, CAL, CALSET };\n');
if (!src.includes('globalThis.__B')) throw new Error('no pude parchear run');
const realNow = Date.now;
const m = new Module(path.join(__dirname, '..', 'senales-bot.js'), module); m.filename = m.id; m.paths = Module._nodeModulePaths(path.join(__dirname, '..'));
m._compile(src, m.filename);
const B = globalThis.__B;
(async () => {
  const C = JSON.parse(fs.readFileSync(path.join(__dirname, 'replay-casos.json'), 'utf8')), out = [];
  const t0 = Math.min(...C.map(c => c.t)), t1 = Math.max(...C.map(c => c.t));
  let DVS = new Map(); try { DVS = await DVL.serie(t0 - 3 * 864e5, t1 + 36e5); } catch (e) {}
  for (const c of C) {
    // el bot corre unos minutos después del cierre de la vela
    const now = c.t + 3 * 6e4; globalThis.__T = now; Date.now = () => now;
    const r = { ...c };
    try {
      const cfg = B.SIGCFG[c.m];
      const [cs, hc] = await Promise.all([B.kl(c.s, '4h', 300), B.kl(c.s, '1d', 120)]);
      r.ultVela = new Date(cs[cs.length - 1].t).toISOString();
      let e = B.evalTrading(cs, hc, 0), tf = '4h';
      if (c.m === 'tx' && !e.dir) for (const [tf2, hh] of [['12h', 12], ['3h', 3]]) { const ms2 = hh * 36e5; if (now - Math.floor(now / ms2) * ms2 > 20 * 6e4) continue;
        const cs2 = tf2 === '3h' ? B.agg3h(await B.kl(c.s, '1h', 900)) : await B.kl(c.s, '12h', 300); if (cs2.length < 220) continue;
        const e2 = B.evalTrading(cs2, hc, 0, Math.sqrt(hh / 4)); if (e2.dir) { e = e2; e.atrSc = Math.sqrt(hh / 4); tf = tf2; break; } }
      if (process.env.DET) { const cc = cs.slice(0, -1); r.det = B.withCandles(cc, () => { const i = cc.length - 1, cl = B.closes(), cb = cc[i].close, atr = B.wilder(B.trArr(), 14)[i], e50 = B.emaArr(cl, 50)[i], e200 = B.emaArr(cl, 200)[i];
        return { vela: new Date(cc[i].t).toISOString(), n: cc.length, st: B.calcST(10, 3).dir[i], e21: B.emaArr(cl, 21)[i], e50, e200, cb, r14: B.calcRSI(14)[i], adx: B.calcADX(14).adx[i], atrP: atr / cb, vr: B.lastBarStats(cc, i).vr, d50: (cb - e50) / atr, d200: (cb / e200 - 1) * 100, cyc: B.cycFall(now), cycVela: B.cycFall(cc[i].t) }; }); }
      r.tf = tf; r.dirVivo = e.dir; r.setupVivo = e.setup; r.atrP = e.atr / e.c;
      const e40 = B.evalTrading(cs, hc, 50); r.dirRank50 = e40.dir; r.setupRank50 = e40.setup;
      const bk = await B.kl('BTCUSDT', '4h', 300), cc = bk.slice(0, -1), cl = cc.map(b => b.close), em = B.emaArr(cl, 50);
      r.btcDir = cl[cl.length - 1] > em[em.length - 1] ? 1 : -1; r.btcAdx = B.withCandles(cc, () => B.calcADX(14).adx)[cc.length - 1];
      const v = DVL.at(DVS, now), p = DVL.at(DVS, now - 864e5); r.dvol = v; r.dvBloquea = DVL.txBloquea(v, v != null && p ? v / p - 1 : null);
      let why = null;
      if (!e.dir) why = 'sin_setup'; else if (!(r.atrP > 0) || r.atrP > cfg.maxAtr * (e.atrSc || 1)) why = 'volatil';
      else if (r.btcDir !== e.dir) why = 'btc_contra'; else if (r.btcAdx != null && r.btcAdx < 24) why = 'btc_sin_fuerza'; else if (r.dvBloquea) why = 'dvol';
      else { const conf = (c.m === 'tx' ? B.CAL.tx.p : B.CALSET[e.setup || 't-pb'] || B.CAL[c.m].p) + 2; if (conf < B.MINCERT[c.m]) why = 'certeza'; }
      r.vivoDiria = why || 'SEÑAL';
    } catch (er) { r.err = er.message; }
    out.push(r); console.log(c.m, c.s, new Date(c.t).toISOString().slice(5, 16), 'vivo:', c.vivo, '→', r.vivoDiria, r.err || '');
  }
  Date.now = realNow;
  fs.writeFileSync('replay-trading.json', JSON.stringify(out, null, 1));
  process.exit(0);
})();
