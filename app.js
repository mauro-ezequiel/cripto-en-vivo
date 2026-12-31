/* código principal de la página (separado de index.html en diciembre 2026: el celular lo guarda ya compilado y no lo vuelve a procesar si no cambió) */
const API = 'https://api.binance.com/api/v3';
const WS = 'wss://stream.binance.com:9443';
/* monedas que solo existen en futuros perpetuos de Binance (no en spot): sus velas y precios vienen de la API de futuros */
const KLU=s=>{const t=typeof tickers!=='undefined'&&tickers[s];return t&&t.fut?'https://fapi.binance.com/fapi/v1/klines':API+'/klines';};
/* ---------- ACCIONES DE BYBIT (diciembre 2026) ----------
   Los perpetuos de acciones y ETF de Bybit (USDT, 24 h) entran como un par más, con la terminación ".BY" (ej. NVDAUSDT.BY).
   Para no tocar todo lo que ya pide velas a Binance: cualquier pedido de velas de un par .BY se traduce a la API de Bybit
   (/v5/market/kline) y vuelve con el mismo formato que Binance; la conexión en vivo se traduce igual (stream.bybit.com).
   El resto de datos de Binance (libro de órdenes, financiamiento, liquidaciones) no existen para estos pares y se omiten. */
const BYAPI='https://api.bybit.com',isBy=s=>typeof s==='string'&&s.endsWith('.BY'),byRaw=s=>s.replace(/\.BY$/,'');
const BY_IV={'1m':'1','3m':'3','5m':'5','15m':'15','30m':'30','1h':'60','2h':'120','4h':'240','6h':'360','12h':'720','1d':'D','1w':'W','1M':'M'},BY_AG={'8h':['240',2],'3d':['D',3]};
const BY_MS={'1':6e4,'3':18e4,'5':3e5,'15':9e5,'30':18e5,'60':36e5,'120':72e5,'240':144e5,'360':216e5,'720':432e5,'D':864e5,'W':6048e5,'M':2592e6};
async function byKlines(sym,iv,limit,start,end){const [bi,k]=BY_IV[iv]?[BY_IV[iv],1]:(BY_AG[iv]||['240',1]);let n=Math.min(1000,(+limit||500)*k);
  let u=`${BYAPI}/v5/market/kline?category=linear&symbol=${byRaw(sym)}&interval=${bi}&limit=${n}`;if(end)u+=`&end=${end}`;if(start)u+=`&start=${start}`;
  const r=await _fetch0(u),j=await r.json();if(!j||j.retCode!==0||!j.result)throw new Error('Bybit '+(j&&j.retMsg||r.status));
  const ms=BY_MS[bi];let L=j.result.list.map(x=>{const t=+x[0],v=+x[5],q=+x[6];return [t,x[1],x[2],x[3],x[4],String(v),t+ms-1,String(q),0,String(v/2),String(q/2),'0'];}).sort((a,b)=>a[0]-b[0]);
  if(k>1){const W=iv==='8h'?288e5:3*864e5,G=[];for(const b of L){const t=Math.floor(b[0]/W)*W,g=G[G.length-1];if(g&&g[0]===t){g[2]=String(Math.max(+g[2],+b[2]));g[3]=String(Math.min(+g[3],+b[3]));g[4]=b[4];g[5]=String(+g[5]+ +b[5]);g[7]=String(+g[7]+ +b[7]);g[9]=String(+g[9]+ +b[9]);g[6]=t+W-1;}else G.push([t,b[1],b[2],b[3],b[4],b[5],t+W-1,b[7],0,b[9],b[10],'0']);}L=G;}
  return L;}
const _fetch0=window.fetch.bind(window);
window.fetch=function(u,o){try{const url=typeof u==='string'?u:(u&&u.url)||'';if(url.includes('.BY')){const U=new URL(url),sy=U.searchParams.get('symbol')||'';
    if(isBy(sy)){if(/\/depth$/.test(U.pathname)){return _fetch0(`${BYAPI}/v5/market/orderbook?category=linear&symbol=${byRaw(sy)}&limit=500`).then(r=>r.json()).then(j=>{const o=j&&j.result||{};return new Response(JSON.stringify({bids:o.b||[],asks:o.a||[]}),{status:200,headers:{'content-type':'application/json'}});});}
      if(/\/klines$/.test(U.pathname)){return byKlines(sy,U.searchParams.get('interval')||'4h',U.searchParams.get('limit'),U.searchParams.get('startTime'),U.searchParams.get('endTime')).then(L=>new Response(JSON.stringify(L),{status:200,headers:{'content-type':'application/json'}}));}
      return Promise.resolve(new Response('{"msg":"no disponible para acciones de Bybit"}',{status:404}));}}}catch(e){}
  return _fetch0(u,o);};
/* conexión en vivo: una "falsa" WebSocket de Binance que por dentro escucha a Bybit y entrega los mensajes como los de Binance */
const _WS0=window.WebSocket;
function ByKlineWS(url){const m=/\/([a-z0-9]+usdt)\.by@kline_([0-9a-zA-Z]+)/.exec(url),self=this;this.readyState=0;this.url=url;
  if(!m||!BY_IV[m[2]]){setTimeout(()=>{self.readyState=1;self.onopen&&self.onopen({});},0);this.send=()=>{};this.close=()=>{self.readyState=3;};return;} /* 8h y 3d: solo historial, sin vivo */
  const sym=m[1].toUpperCase(),iv=BY_IV[m[2]],w=new _WS0('wss://stream.bybit.com/v5/public/linear');let pg=null;
  w.onopen=()=>{self.readyState=1;w.send(JSON.stringify({op:'subscribe',args:[`kline.${iv}.${sym}`]}));pg=setInterval(()=>{try{w.send('{"op":"ping"}')}catch(e){}},20000);self.onopen&&self.onopen({});};
  w.onmessage=e=>{let d;try{d=JSON.parse(e.data)}catch(_){return;}if(!d.topic||!Array.isArray(d.data))return;
    for(const k of d.data){const ev={data:JSON.stringify({e:'kline',s:sym+'.BY',k:{t:+k.start,T:+k.end,s:sym+'.BY',i:m[2],o:k.open,h:k.high,l:k.low,c:k.close,v:k.volume,V:String(+k.volume/2),q:k.turnover,x:!!k.confirm}})};self.onmessage&&self.onmessage(ev);}};
  w.onclose=ev=>{clearInterval(pg);self.readyState=3;self.onclose&&self.onclose(ev);};w.onerror=ev=>{self.onerror&&self.onerror(ev);};
  this.send=()=>{};this.close=()=>{clearInterval(pg);self.readyState=3;try{w.onclose=null;w.close();}catch(e){}};this.addEventListener=(t,f)=>{this['on'+t]=f;};this.removeEventListener=()=>{};}
window.WebSocket=function(url,pr){if(typeof url==='string'&&/usdt\.by[@\/]/i.test(url)){if(/@kline_/.test(url))return new ByKlineWS(url);
    const f={readyState:0,url,send(){},close(){f.readyState=3;},addEventListener(){},removeEventListener(){}};return f;} /* otros streams de Binance (libro, trades) no existen para estos pares */
  return pr!==undefined?new _WS0(url,pr):new _WS0(url);};
Object.assign(window.WebSocket,{CONNECTING:0,OPEN:1,CLOSING:2,CLOSED:3});window.WebSocket.prototype=_WS0.prototype;
/* lista y precios: instrumentos (acciones y ETF) una vez por sesión, precios cada 60 s con la página a la vista */
var BYSET=null,BYT=0;
async function loadBybit(){if(document.hidden&&BYSET)return;try{
  if(!BYSET){const r=await Promise.all(['stock','ETF'].map(t=>_fetch0(`${BYAPI}/v5/market/instruments-info?category=linear&symbolType=${t}&limit=1000`).then(x=>x.json()).catch(()=>null)));
    BYSET=new Map();r.forEach((j,k)=>{(j&&j.result&&j.result.list||[]).forEach(i=>{if(i.status==='Trading'&&/USDT$/.test(i.symbol))BYSET.set(i.symbol,{t:k?'ETF':'acción',b:i.baseCoin});});});if(!BYSET.size){BYSET=null;return;}}
  const j=await (await _fetch0(`${BYAPI}/v5/market/tickers?category=linear`)).json();let add=false;
  for(const x of (j&&j.result&&j.result.list)||[]){const i=BYSET.get(x.symbol);if(!i)continue;const k=x.symbol+'.BY';if(!tickers[k])add=true;
    tickers[k]={s:k,n:(i.b||x.symbol.replace(/USDT$/,'')),c:+x.lastPrice,p:+x.price24hPcnt*100,h:+x.highPrice24h,l:+x.lowPrice24h,q:+x.turnover24h,fut:true,by:i.t};}
  BYT=Date.now();if(add&&mode!=='a'||LISTF==='by')renderList();if(isBy(symbol))updateTop();}catch(e){}}

const TFS = [['1m','1m'],['3m','3m'],['5m','5m'],['15m','15m'],['30m','30m'],['1h','1H'],['2h','2H'],['4h','4H'],['8h','8H'],['12h','12H'],['1d','1D'],['1w','1S'],['1M','1Mes']];
const TZ = -new Date().getTimezoneOffset()*60;
const $ = id => document.getElementById(id);

/* ---------- MODOS (solo cambia cómo se calcula el gráfico) ----------
   Para definir el modo X más adelante, edita su entrada aquí. */
const MODES = {
  medio: {
    name: 'TRADING', tag: 'Por defecto',
    desc: 'De 1 minuto a 1 mes: scalping, intradía y operaciones de días',
    info: ['Temporalidad inicial: 4H · de 1m a 30m usa los ajustes de SHOOTER (RSI 7, EMA 9/21, VWAP, Bollinger)', 'Mapa de liquidaciones (Binance, Bybit, OKX)', 'Supertrend, EMA 21/50/200, RSI 14, ADX, CVD, Perfil de volumen, Fibonacci', 'Termómetro de tendencia 1–100 con manos grandes, funding y flujo'],
    tf: '4h', bars: 200,
    inds: ['iav','liq','sop','esc','cap','trend','canal','supertrend','psar','ema','vprofile','fib','smc','div','rsi','adx','cvd','kon','fig']
  },
  x: {
    name: 'SHOOTER', tag: '',
    desc: 'Scalping e intradía de 1 a 30 minutos',
    info: ['Temporalidad inicial: 15m (señales en 15 y 30 min)', 'Señal: rebote tras una caída fuerte (−3 % en 1 h) con la tendencia de 1 h a favor', 'Bollinger, RSI 7, ADX, VWAP, CVD y zonas de liquidación', 'Noticias globales en el termómetro'],
    tf: '15m', bars: 180,
    inds: ['iav','liq','sop','esc','cap','trend','canal','bollinger','vwap','smc','div','rsi','adx','cvd','kon','fig']
  },
  p: {
    name: 'PERSONALIZADO', tag: 'Tus ajustes',
    desc: 'Como TRADING, pero con tus propios ajustes de indicadores',
    info: ['Parte de los valores de TRADING (4H)', 'Cambia colores, medidas y grosor de línea de cada indicador', 'El termómetro y las señales se recalculan con tus ajustes', 'Señales sin calibrar: NO RECOMENDABLE'],
    tf: '4h', bars: 200,
    inds: ['liq','sop','esc','cap','trend','canal','supertrend','psar','ema','bollinger','ichimoku','vwap','vprofile','fib','smc','div','rsi','adx','stochrsi','cvd','kon'],
    def: ['liq','cap','trend','canal','supertrend','psar','ema','vprofile','fib','rsi','adx','cvd','kon']
  },
  a: {
    name: 'ACCIONES', tag: 'NYSE + NASDAQ + BYMA',
    desc: 'Acciones de EE. UU. con CEDEAR (NYSE y NASDAQ), en dólares. Las señales salen solo de NYSE, donde la regla se probó',
    info: ['Velas de 1 h, 2 h y 4 h (60 días) y diarias, semanales y mensuales', 'Zonas de liquidez: stops acumulados y muros de opciones', 'Termómetro con amplitud del mercado, volumen, opciones y noticias', 'Señales (velas diarias): rebote tras caída de 6 meses y ruptura de máximos de 20 días con volumen, solo con el S&P 500 sobre su media de 200 días', 'Simulación: 500 USD con apalancamiento según la acción (tocar el stop cuesta ~40 % del margen, tope × 20), stop 2,5 × ATR diario, objetivos 3 / 6 / 9 × stop'],
    tf: '1d', bars: 160,
    inds: ['liq','sop','trend','canal','supertrend','psar','ema','bollinger','vprofile','fib','smc','div','rsi','adx','cvd','kon','fig'],
    def: ['liq','trend','canal','supertrend','psar','ema','vprofile','rsi','adx','cvd','kon']
  }
};
/* octubre 2026 · TRADING X: señales aparte de TRADING (las manda el bot 24 h). Mismas entradas que TRADING, objetivos más cerca (0,4 × stop)
   y no entra con el DVOL de Deribit > 55 ni con el DVOL cayendo > 10 % en 24 h. Último año: 92,5 % ganadas; 4 años: 88,3 %. */
MODES.tx=Object.assign({},MODES.medio,{name:'TRADING X',tag:'Más aciertos',desc:'Como TRADING, con objetivos más cerca y filtro de volatilidad: gana más seguido, cobra menos por operación',
  info:['Temporalidad inicial: 4H','Mismas entradas que TRADING','Objetivos 0,4 / 0,8 / 1,2 × stop (TRADING: 0,75 / 1,5 / 2,25)','No entra con el DVOL de Deribit > 55 ni cayendo > 10 % en 24 h']});
/* noviembre 2026 · GRÁFICO IA: el mismo gráfico, armado como lo ve nuestra IA. Usa las mismas medidas con las que la IA calcula
   (EMA 21/50/200 o 9/21, RSI 14 o 7, Supertrend 10,3, Bollinger 20,2, ADX 14), prende solo los indicadores que más pesan en su modelo
   (con su peso al lado) y siempre muestra su visión. De 1m a 30m piensa como SHOOTER y de 1h para arriba como TRADING;
   esas dos franjas de temporalidades se pintan de verde o rojo según cómo le vienen yendo sus operaciones. */
MODES.ia=Object.assign({},MODES.medio,{name:'GRÁFICO IA',tag:'Como lo ve la IA',desc:'El mismo gráfico pensado por la IA: sus indicadores, sus medidas y su lectura',
  info:['De 1m a 30m piensa como SHOOTER; de 1h a 1M como TRADING','Prende los indicadores que más pesan en su modelo y muestra el peso','Franjas de temporalidad en verde o rojo según le van sus operaciones','Visión de la IA: sus operaciones y si entraría ahora'],
  inds:['iav','ema','rsi','supertrend','psar','bollinger','adx','cvd','vprofile','fig','macd','canal','kon','liq','esc','sop','trend']});
let mode = 'medio';
let tickers = {}, symbol = 'BTCUSDT', tf = MODES[mode].tf, tool = 'cursor';
let klineWs, candles = [], loadingMore = false, noMore = false, WSRE = 0;
let hlines = {}; // symbol -> [{price, line}]
let ruler = null; // {phase, a:{l,p}, b:{l,p}}

/* ---------- formato ---------- */
/* PRECIOS COMO EN LA APP (21/11/2026): mismos decimales que Binance (el "paso" de precio de cada par, sacado de Binance)
   y mismo formato: coma para los miles y punto para los decimales (59,024.46). Acciones: 2 decimales, como BingX y BYMA. */
const dec = p => p >= 10 ? 2 : p >= 1 ? 3 : p >= 0.1 ? 4 : p >= 0.01 ? 5 : p >= 0.001 ? 6 : 8;
var SYMDEC=(()=>{try{const j=JSON.parse(localStorage.getItem('cv_symdec')||'null');return j&&j.m?j:{t:0,m:{}};}catch(e){return {t:0,m:{}};}})();
const decOf=(s,p)=>{if(s&&typeof STK!=='undefined'&&STK[s])return p<1?4:2;const d=s&&SYMDEC.m[s];return d!=null?d:dec(p);};
/* diciembre 2026: el formateador se arma una vez por cantidad de decimales (toLocaleString con opciones lo armaba en cada llamada y era de lo que más tiempo gastaba) */
const FMTN={};const fmtN=(p,d)=>(FMTN[d]||(FMTN[d]=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}))).format(+p);
const fp = (p,s) => fmtN(p,decOf(s,+p));
const fpS = (s,p) => fp(p,s);
async function symDecLoad(){if(Date.now()-SYMDEC.t<7*864e5&&Object.keys(SYMDEC.m).length>100)return;
  const dd=t=>{t=String(t);const i=t.indexOf('.');if(i<0)return 0;const f=t.slice(i+1).replace(/0+$/,'');return f.length;};const m={};
  try{const j=await (await fetch('https://data-api.binance.vision/api/v3/exchangeInfo?permissions=SPOT&symbolStatus=TRADING')).json();for(const x of j.symbols||[]){if(!/USDT$/.test(x.symbol))continue;const f=(x.filters||[]).find(f=>f.filterType==='PRICE_FILTER');if(f)m[x.symbol]=dd(f.tickSize);}}catch(e){}
  try{const j=await (await fetch('https://fapi.binance.com/fapi/v1/exchangeInfo')).json();for(const x of j.symbols||[]){if(m[x.symbol]!=null||!/USDT$/.test(x.symbol))continue;const f=(x.filters||[]).find(f=>f.filterType==='PRICE_FILTER');if(f)m[x.symbol]=dd(f.tickSize);}}catch(e){}
  if(Object.keys(m).length>100){SYMDEC={t:Date.now(),m};try{localStorage.setItem('cv_symdec',JSON.stringify(SYMDEC));}catch(e){}try{renderList();updateTop();setPrecision(candles.length?candles.at(-1).close:0);}catch(e){}}}
setTimeout(()=>{try{symDecLoad();}catch(e){}},6000);
const fv = v => v>=1e9?(v/1e9).toFixed(2)+' B':v>=1e6?(v/1e6).toFixed(2)+' M':v>=1e3?(v/1e3).toFixed(1)+' K':(+v).toFixed(0);
const fpct = v => (v>=0?'+':'')+(+v).toFixed(2)+'%';

/* ---------- gráfico ---------- */
const chart = LightweightCharts.createChart($('chart'), {
  autoSize: true,
  layout:{background:{type:'solid',color:'#000000'},textColor:'#b2b5be',fontSize:12,attributionLogo:false},
  grid:{vertLines:{color:'#141416'},horzLines:{color:'#141416'}},
  crosshair:{mode:LightweightCharts.CrosshairMode.Normal},
  rightPriceScale:{borderColor:'#26262b'},
  timeScale:{borderColor:'#26262b',timeVisible:true,secondsVisible:false,rightOffset:8,minBarSpacing:.02,
    /* abajo: años al alejar, meses y días al acercar, horas al acercar más (en español) */
    tickMarkFormatter:(t,type)=>{const d=new Date(t*1000),M=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];return type===0?String(d.getUTCFullYear()):type===1?M[d.getUTCMonth()]:type===2?String(d.getUTCDate()):d.toISOString().slice(11,16);}},
  handleScale:{axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:{time:true,price:true},mouseWheel:true,pinch:true},
  handleScroll:{mouseWheel:false,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:true},
  kineticScroll:{touch:true,mouse:false},
  trackingMode:{exitMode:LightweightCharts.TrackingModeExitMode?LightweightCharts.TrackingModeExitMode.OnNextTap:1}
});
const series = chart.addCandlestickSeries({upColor:'#20b26c',downColor:'#ef454a',borderVisible:false,wickUpColor:'#20b26c',wickDownColor:'#ef454a'});
const volume = chart.addHistogramSeries({priceFormat:{type:'volume'},priceScaleId:'vol',lastValueVisible:false,priceLineVisible:false});

const toBar = k => ({time:Math.floor(k[0]/1000)+TZ,t:k[0],open:+k[1],high:+k[2],low:+k[3],close:+k[4],v:+k[5],tb:+k[9]});
const volBar = b => ({time:b.time,value:b.v,color:b.close>=b.open?'rgba(38,166,154,.45)':'rgba(239,83,80,.45)'});

function setPrecision(p){const d=decOf(symbol,p);series.applyOptions({priceFormat:{type:'price',precision:d,minMove:1/10**d}});}

/* =====================================================================
   INDICADORES (modo Medio plazo)
   Superpuestos (dibujados sobre las velas): Ichimoku, Supertrend,
   Bandas de Bollinger, Perfil de volumen, Fibonacci automático.
   Paneles inferiores: RSI, MACD, ADX/DMI.
   ===================================================================== */
// SHOOTER: parámetros calibrados para cada temporalidad (más lentos en 1m para filtrar ruido)
const PRM_X={'1m':{rsi:7,st:[10,3],ema:[9,21],bb:2},'3m':{rsi:7,st:[10,2.5],ema:[9,21],bb:2},'5m':{rsi:7,st:[10,2],ema:[9,21],bb:2},'15m':{rsi:7,st:[10,2.5],ema:[9,21],bb:2},'30m':{rsi:7,st:[10,3],ema:[20,50],bb:2}};
/* PERSONALIZADO: ajustes del usuario (medidas, colores y grosor). Parte de los valores de TRADING. */
const CU_DEF={ema:{len:[21,50,200],c:['#4dd0e1','#ab47bc','#ffb74d'],w:2},supertrend:{len:[10],mult:3,c:['#20b26c','#ef454a'],w:2},bollinger:{len:[20],mult:2,c:['#42a5f5'],w:1},ichimoku:{len:[9,26,52],c:['#2196f3','#c2185b','#20b26c','#ef454a'],w:1},vwap:{c:['#ff9f43'],w:2},rsi:{len:[14],c:['#b388ff'],w:2},macd:{len:[12,26,9],c:['#1a6bff','#ff9800'],w:2},adx:{len:[14],c:['#e0e0e0','#20b26c','#ef454a'],w:2},stochrsi:{len:[14,14,3,3],c:['#26c6da','#ff7043'],w:1},cvd:{c:['#ffd166'],w:2}};
function normCu(src){const o=JSON.parse(JSON.stringify(CU_DEF));if(!src||typeof src!=='object')return o;
  for(const k in o){const s=src[k];if(!s||typeof s!=='object')continue;const d=o[k];
    if(d.len&&Array.isArray(s.len))d.len=d.len.map((v,i)=>{const x=Math.round(+s.len[i]);return x>=1&&x<=500?x:v;});
    if(d.mult!=null&&+s.mult>=.1&&+s.mult<=10)d.mult=+s.mult;
    if(Array.isArray(s.c))d.c=d.c.map((v,i)=>/^#[0-9a-f]{6}$/i.test(s.c[i])?s.c[i]:v);
    if([1,2,3,4].includes(+s.w))d.w=+s.w;}
  return o;}
var CU=normCu((()=>{try{return JSON.parse(localStorage.getItem('cv_custom')||'null')}catch(e){return null}})());
const hexA=(h,a)=>{const n=parseInt(String(h).slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;};
function sty(k,i,dc,dw){return mode==='p'&&CU[k]?[CU[k].c[i]||dc,CU[k].w]:[dc,dw];}
const PRM={medio:{rsi:14,st:[10,3],ema:[21,50,200],bb:2},a:{rsi:14,st:[10,3],ema:[20,50,200],bb:2,bbp:20,macd:[12,26,9],adx:14},
  get x(){return PRM_X[tf]||PRM_X['5m'];},
  get tx(){return PRM.medio;},
  get ia(){return typeof iavFam==='function'&&iavFam()==='sh'?{rsi:7,st:[10,3],ema:[9,21],bb:2,bbp:20,macd:[12,26,9],adx:14}:{rsi:14,st:[10,3],ema:[21,50,200],bb:2,bbp:20,macd:[12,26,9],adx:14};},
  get p(){const u=CU;return {rsi:u.rsi.len[0],st:[u.supertrend.len[0],u.supertrend.mult],ema:u.ema.len,bb:u.bollinger.mult,bbp:u.bollinger.len[0],macd:u.macd.len,adx:u.adx.len[0],ichi:u.ichimoku.len,srsi:u.stochrsi.len};}};
function setNames(){const pr=PRM[mode];IND.rsi.name=`RSI (${pr.rsi})`;IND.supertrend.name=`Supertrend (${pr.st.join(',')})`;{const q=psarCfg();IND.psar.name=`Parabólico SAR (${String(q[0]).replace('.',',')} · ${String(q[1]).replace('.',',')})`;}IND.ema.name=`EMA ${pr.ema.join(' / ')}`;IND.bollinger.name=`Bollinger (${pr.bbp||20},${pr.bb})`;
  IND.macd.name=`MACD (${(pr.macd||[12,26,9]).join(',')})`;IND.adx.name=`ADX / DMI (${pr.adx||14})`;IND.stochrsi.name=`Stoch RSI (${(pr.srsi||[14,14,3,3]).join(',')})`;IND.ichimoku.name=pr.ichi?`Ichimoku (${pr.ichi.join(',')})`:'Ichimoku';
  IND.cvd.name=mode==='a'?'Acumulación / Distribución':'CVD del día (flujo de órdenes)';IND.liq.name=mode==='a'?'Zonas de liquidez (stops y opciones)':'Zonas de liquidación';
  if(typeof applyCuStyles==='function')applyCuStyles();}
const IND = {
  trend:     {name:'Línea de tendencia (todos los datos)',color:'#eceff1',pane:false},
  canal:     {name:'Canal de tendencia',color:'#64b5f6',pane:false},
  vwap:      {name:'VWAP diario ±σ',      color:'#ff9f43', pane:false},
  ema:       {name:'EMA 9 / 21',          color:'#4dd0e1', pane:false},
  stochrsi:  {name:'Stoch RSI (14,14,3,3)',color:'#26c6da', pane:true},
  cvd:       {name:'CVD del día (flujo de órdenes)',color:'#ffd166', pane:true},
  ichimoku:  {name:'Ichimoku',            color:'#20b26c', pane:false},
  supertrend:{name:'Supertrend (10,3)',   color:'#f7c548', pane:false},
  psar:      {name:'Parabólico SAR',      color:'#f7c548', pane:false},
  bollinger: {name:'Bollinger (20,2)',    color:'#42a5f5', pane:false},
  vprofile:  {name:'Perfil de volumen',   color:'#ff9800', pane:false},
  sop:       {name:'Soportes y resistencias fuertes', color:'#00bcd4', pane:false},
  fib:       {name:'Fibonacci auto',      color:'#e040fb', pane:false},
  fig:       {name:'Figuras chartistas',  color:'#ffd600', pane:false},
  liq:       {name:'Zonas de liquidación',color:'#ffd166', pane:false},
  rsi:       {name:'RSI (14)',            color:'#b388ff', pane:true},
  macd:      {name:'MACD (12,26,9)',      color:'#1a6bff', pane:true},
  kon:       {name:'MACD Konkorde',       color:'#1a6bff', pane:true},
  adx:       {name:'ADX / DMI (14)',      color:'#e0e0e0', pane:true},
  smc:       {name:'Zonas Smart Money (FVG y order blocks)', color:'#9575cd', pane:false},
  div:       {name:'Divergencias de RSI', color:'#ffca28', pane:false},
  cap:       {name:'Capitulación (rebote · vela diaria)', color:'#00e676', pane:false},
  esc:       {name:'Escalones de probabilidad', color:'#20b26c', pane:false},
  iav:       {name:'🧠 Visión de la IA', color:'#8c9eff', pane:false}
};
let active = new Set();
let C = {}; // resultados calculados (arrays alineados con candles)
const lineOpt = (scale,color,w=1.5)=>({priceScaleId:scale,color,lineWidth:w,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,visible:false});
const OS = {
  rsi:  {rsi:chart.addLineSeries({...lineOpt('rsi','#b388ff'),autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})})},
  macd: {hist:chart.addHistogramSeries({priceScaleId:'macd',priceLineVisible:false,lastValueVisible:false,visible:false}),
         macd:chart.addLineSeries(lineOpt('macd','#1a6bff')), sig:chart.addLineSeries(lineOpt('macd','#ff9800'))},
  stochrsi:{k:chart.addLineSeries({...lineOpt('stochrsi','#26c6da'),autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})}), d:chart.addLineSeries({...lineOpt('stochrsi','#ff7043',1),autoscaleInfoProvider:()=>({priceRange:{minValue:0,maxValue:100}})})},
  cvd:  {cvd:chart.addLineSeries(lineOpt('cvd','#ffd166'))},
  kon:  {verde:chart.addHistogramSeries({priceScaleId:'kon',color:'rgba(102,255,102,.55)',priceLineVisible:false,lastValueVisible:false,visible:false}),marron:chart.addLineSeries(lineOpt('kon','#1a6bff',2)),
         azul:chart.addHistogramSeries({priceScaleId:'kon',color:'rgba(0,229,255,.8)',priceLineVisible:false,lastValueVisible:false,visible:false}),media:chart.addLineSeries(lineOpt('kon','#ff1744',2))},
  adx:  {adx:chart.addLineSeries(lineOpt('adx','#e0e0e0',2)), pdi:chart.addLineSeries(lineOpt('adx','#20b26c',1)), mdi:chart.addLineSeries(lineOpt('adx','#ef454a',1))}
};
[70,30].forEach(p=>OS.rsi.rsi.createPriceLine({price:p,color:'#555b6b',lineWidth:1,lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:false}));
[80,20].forEach(p=>OS.stochrsi.k.createPriceLine({price:p,color:'#555b6b',lineWidth:1,lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:false}));
OS.adx.adx.createPriceLine({price:25,color:'#555b6b',lineWidth:1,lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:false});

/* ---- matemáticas ---- */
const closes=()=>candles.map(b=>b.close);
function emaArr(v,p){const o=Array(v.length).fill(null),k=2/(p+1);let prev=null,cnt=0,sum=0;
  for(let i=0;i<v.length;i++){const x=v[i];if(x==null)continue;
    if(prev===null){sum+=x;cnt++;if(cnt===p){prev=sum/p;o[i]=prev;}}else{prev=x*k+prev*(1-k);o[i]=prev;}}
  return o;}
function smaStd(v,p){const m=Array(v.length).fill(null),s=Array(v.length).fill(null);
  for(let i=p-1;i<v.length;i++){let a=0;for(let j=i-p+1;j<=i;j++)a+=v[j];a/=p;let q=0;for(let j=i-p+1;j<=i;j++)q+=(v[j]-a)**2;m[i]=a;s[i]=Math.sqrt(q/p);}
  return [m,s];}
function hhll(i,p){let h=-Infinity,l=Infinity;for(let j=i-p+1;j<=i;j++){h=Math.max(h,candles[j].high);l=Math.min(l,candles[j].low);}return (h+l)/2;}
function trArr(){return candles.map((b,i)=>i?Math.max(b.high-b.low,Math.abs(b.high-candles[i-1].close),Math.abs(b.low-candles[i-1].close)):b.high-b.low);}
function wilder(v,p){const o=Array(v.length).fill(null);let s=0;for(let i=0;i<v.length;i++){if(i<p){s+=v[i];if(i===p-1){s/=p;o[i]=s;}}else{s=(s*(p-1)+v[i])/p;o[i]=s;}}return o;}

function calcRSI(p=14){const c=closes(),o=Array(c.length).fill(null);let g=0,l=0;
  for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],up=Math.max(d,0),dn=Math.max(-d,0);
    if(i<=p){g+=up;l+=dn;if(i===p){g/=p;l/=p;o[i]=l===0?100:100-100/(1+g/l);}}
    else{g=(g*(p-1)+up)/p;l=(l*(p-1)+dn)/p;o[i]=l===0?100:100-100/(1+g/l);}}
  return o;}
function calcMACD(pf=12,ps=26,pg=9){const c=closes(),f=emaArr(c,pf),s=emaArr(c,ps);
  const m=c.map((_,i)=>f[i]!=null&&s[i]!=null?f[i]-s[i]:null),sig=emaArr(m,pg);
  return {macd:m,sig,hist:m.map((x,i)=>x!=null&&sig[i]!=null?x-sig[i]:null)};}
/* MACD Konkorde (Blai5): azul = manos fuertes (índice de volumen negativo), verde = minoristas (índice de volumen positivo),
   marrón = tendencia (RSI + MFI + oscilador de Bollinger + estocástico), línea roja = media de 15 del marrón. */
function calcKon(){const n=candles.length,tp=candles.map(b=>(b.open+b.high+b.low+b.close)/4),hl=candles.map(b=>(b.high+b.low+b.close)/3),vol=candles.map(b=>b.v||0);
  const pvi=Array(n).fill(1000),nvi=Array(n).fill(1000);
  for(let i=1;i<n;i++){const r=tp[i-1]?(tp[i]-tp[i-1])/tp[i-1]:0;pvi[i]=vol[i]>vol[i-1]?pvi[i-1]*(1+r):pvi[i-1];nvi[i]=vol[i]<vol[i-1]?nvi[i-1]*(1+r):nvi[i-1];}
  const osc=v=>{const m=emaArr(v,15),o=Array(n).fill(null);for(let i=0;i<n;i++){if(m[i]==null)continue;let mx=-Infinity,mn=Infinity;for(let j=Math.max(0,i-89);j<=i;j++){if(m[j]==null)continue;if(m[j]>mx)mx=m[j];if(m[j]<mn)mn=m[j];}o[i]=mx>mn?(v[i]-m[i])*100/(mx-mn):0;}return o;};
  const oscp=osc(pvi),az=osc(nvi);
  const mfi=Array(n).fill(null);for(let i=14;i<n;i++){let p=0,q=0;for(let j=i-13;j<=i;j++){const ch=hl[j]-hl[j-1],f=vol[j]*hl[j];if(ch>0)p+=f;else if(ch<0)q+=f;}mfi[i]=q===0?100:100-100/(1+p/q);}
  const rsi=Array(n).fill(null);{let g=0,l=0;for(let i=1;i<n;i++){const d=tp[i]-tp[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=14){g+=u;l+=w;if(i===14){g/=14;l/=14;rsi[i]=l===0?100:100-100/(1+g/l);}}else{g=(g*13+u)/14;l=(l*13+w)/14;rsi[i]=l===0?100:100-100/(1+g/l);}}}
  const [bm,bs]=smaStd(tp,25),bo=tp.map((x,i)=>bm[i]==null||!bs[i]?null:(x-bm[i])/(4*bs[i])*100);
  const raw=Array(n).fill(null);for(let i=20;i<n;i++){let h=-Infinity,lo=Infinity;for(let j=i-20;j<=i;j++){if(candles[j].high>h)h=candles[j].high;if(candles[j].low<lo)lo=candles[j].low;}raw[i]=h>lo?100*(tp[i]-lo)/(h-lo):50;}
  const sto=raw.map((x,i)=>i<22||raw[i-2]==null?null:(x+raw[i-1]+raw[i-2])/3);
  const marron=Array(n).fill(null);for(let i=0;i<n;i++)if(rsi[i]!=null&&mfi[i]!=null&&bo[i]!=null&&sto[i]!=null)marron[i]=(rsi[i]+mfi[i]+bo[i]+sto[i]/3)/2;
  return {verde:marron.map((x,i)=>x==null||oscp[i]==null?null:x+oscp[i]),marron,azul:az.map((x,i)=>marron[i]==null?null:x),media:emaArr(marron,15)};}
function calcADX(p=14){const n=candles.length,pdm=[0],mdm=[0];
  for(let i=1;i<n;i++){const up=candles[i].high-candles[i-1].high,dn=candles[i-1].low-candles[i].low;
    pdm.push(up>dn&&up>0?up:0);mdm.push(dn>up&&dn>0?dn:0);}
  const tr=wilder(trArr(),p),sp=wilder(pdm,p),sm=wilder(mdm,p);
  const pdi=tr.map((t,i)=>t?100*sp[i]/t:null),mdi=tr.map((t,i)=>t?100*sm[i]/t:null);
  const dx=pdi.map((x,i)=>x!=null&&(x+mdi[i])>0?100*Math.abs(x-mdi[i])/(x+mdi[i]):null);
  const adx=Array(n).fill(null);let s=0,c=0,prev=null;
  for(let i=0;i<n;i++){if(dx[i]==null)continue;if(prev===null){s+=dx[i];c++;if(c===p){prev=s/p;adx[i]=prev;}}else{prev=(prev*(p-1)+dx[i])/p;adx[i]=prev;}}
  return {adx,pdi,mdi};}
/* PARABÓLICO SAR (diciembre 2026). Configuración por temporalidad elegida con 10 monedas grandes de Binance: se eligió con el 70 % más viejo
   de los datos y se comprobó en el 30 % más nuevo (sistema que se da vuelta al cruzar el SAR, 0,1 % de costo por vuelta).
   [inicio y paso del factor, tope]. De 1m a 30m ninguna configuración ganó: la lenta es la que menos pierde (menos vueltas falsas).
   1h y 1S: la clásica 0,02 / 0,2 fue la mejor en la prueba. 2h, 4h y 1D: la lenta 0,005 con tope bajo (en 1D ganó en 8 de 10 monedas).
   12h: 0,02 con tope 0,05. 8h y 1M no se probaron: usan la de 4h y la de 1S. */
const PSAR_TF={'1m':[.005,.05],'3m':[.005,.05],'5m':[.005,.05],'15m':[.005,.05],'30m':[.005,.05],'1h':[.02,.2],'2h':[.005,.1],'4h':[.005,.05],'8h':[.005,.05],'12h':[.02,.05],'1d':[.005,.05],'1w':[.02,.2],'1M':[.02,.2]};
const psarCfg=()=>PSAR_TF[tf]||[.02,.2];
function calcPSAR(st,mx){const n=candles.length,ps=Array(n).fill(null),dir=Array(n).fill(null);if(n<3)return {ps,dir};const B=candles;
  let u=B[1].close>=B[0].close,ep=u?Math.max(B[0].high,B[1].high):Math.min(B[0].low,B[1].low),s=u?Math.min(B[0].low,B[1].low):Math.max(B[0].high,B[1].high),af=st;
  for(let i=2;i<n;i++){let ns=s+af*(ep-s);const b=B[i];
    if(u){ns=Math.min(ns,B[i-1].low,B[i-2].low);if(b.low<ns){u=false;ns=ep;ep=b.low;af=st;}else if(b.high>ep){ep=b.high;af=Math.min(mx,af+st);}}
    else{ns=Math.max(ns,B[i-1].high,B[i-2].high);if(b.high>ns){u=true;ns=ep;ep=b.high;af=st;}else if(b.low<ep){ep=b.low;af=Math.min(mx,af+st);}}
    s=ns;ps[i]=s;dir[i]=u?1:-1;}
  return {ps,dir};}
function calcST(p=10,m=3){const n=candles.length,atr=wilder(trArr(),p),st=Array(n).fill(null),dir=Array(n).fill(null);
  let fu=null,fl=null,d=1;
  for(let i=0;i<n;i++){if(atr[i]==null)continue;const b=candles[i],hl=(b.high+b.low)/2,ub=hl+m*atr[i],lb=hl-m*atr[i];
    if(fu===null){fu=ub;fl=lb;}else{const pc=candles[i-1].close;fu=(ub<fu||pc>fu)?ub:fu;fl=(lb>fl||pc<fl)?lb:fl;}
    if(d===1&&b.close<fl)d=-1;else if(d===-1&&b.close>fu)d=1;
    st[i]=d===1?fl:fu;dir[i]=d;}
  return {st,dir};}
function calcIchi(pt=9,pk=26,pb=52){const n=candles.length,t=Array(n).fill(null),k=Array(n).fill(null),a=Array(n+26).fill(null),b=Array(n+26).fill(null);
  for(let i=0;i<n;i++){if(i>=pt-1)t[i]=hhll(i,pt);if(i>=pk-1)k[i]=hhll(i,pk);
    if(t[i]!=null&&k[i]!=null)a[i+26]=(t[i]+k[i])/2;if(i>=pb-1)b[i+26]=hhll(i,pb);}
  return {t,k,a,b};}

/* ---------- 🧱 SOPORTES Y RESISTENCIAS FUERTES (noviembre 2026) ----------
   Estudia TODAS las velas cargadas de la temporalidad elegida y marca los niveles donde el precio llega y se frena una y otra vez:
   1) busca los giros (mínimos y máximos de 5 velas a cada lado); 2) junta los que caen a la misma altura (± media volatilidad, ATR);
   3) a cada nivel le cuenta los toques (giros ahí), los falsos quiebres (la mecha lo pasa pero la vela cierra del otro lado) y los quiebres de verdad
   (cierra del otro lado y sigue 3 velas); 4) puntaje = toques + ½ falsos quiebres − 1,5 quiebres, con más peso a lo reciente.
   Muestra los 3 más fuertes debajo del precio (soportes, verdes) y los 3 arriba (resistencias, rojas). Más grueso = más fuerte. */
var SOPK='';
function calcSop(){const n=candles.length;if(n<40)return null;const k=symbol+'|'+tf+'|'+n+'|'+candles[0].time+'|'+Math.round(candles[n-1].close*1e6);if(SOPK.startsWith(symbol+'|'+tf+'|'+n+'|')&&C.sop&&Date.now()-(C.sop.t||0)<6e4)return C.sop;
  const W=5,tr=[];for(let i=0;i<n;i++){const b=candles[i],pc=i?candles[i-1].close:b.open;tr.push(Math.max(b.high-b.low,Math.abs(b.high-pc),Math.abs(b.low-pc)));}
  const atr=[...tr.slice(-200)].sort((a,b)=>a-b)[Math.floor(Math.min(200,n)/2)]||tr[n-1],last=candles[n-1].close,tol=Math.max(.5*atr,last*.0015);
  const P=[];for(let i=W;i<n-W;i++){let lo=true,hi=true;for(let j=i-W;j<=i+W;j++){if(j===i)continue;if(candles[j].low<candles[i].low)lo=false;if(candles[j].high>candles[i].high)hi=false;if(!lo&&!hi)break;}
    if(lo)P.push({p:candles[i].low,i});if(hi)P.push({p:candles[i].high,i});}
  if(P.length<4)return null;P.sort((a,b)=>a.p-b.p);
  const G=[];for(const x of P){const g=G[G.length-1];if(g&&x.p-g.sum/g.m.length<=tol){g.m.push(x);g.sum+=x.p;}else G.push({m:[x],sum:x.p});}
  const L=[];for(const g of G){if(g.m.length<2)continue;const lv=g.sum/g.m.length,idx=[...new Set(g.m.map(x=>x.i))].sort((a,b)=>a-b);let tq=0,lastI=-99;for(const i of idx)if(i-lastI>=W){tq++;lastI=i;}if(tq<2)continue;
    let fq=0,qb=0,side=0;for(let i=idx[0];i<n;i++){const b=candles[i],sd=b.close>lv+tol*.5?1:b.close<lv-tol*.5?-1:0;
      if(sd&&side&&sd!==side){let ok=true;for(let j=i+1;j<=Math.min(n-1,i+3);j++){const s2=candles[j].close>lv?1:-1;if(s2!==sd){ok=false;break;}}if(ok)qb++;else fq++;}
      else if(side===1&&b.low<lv-tol*.5&&b.close>lv)fq++;else if(side===-1&&b.high>lv+tol*.5&&b.close<lv)fq++;
      if(sd)side=sd;}
    const rec=idx.filter(i=>i>n*.7).length,sc=tq+rec*.5+fq*.5-qb*1.5;if(sc<2.5)continue;
    L.push({p:lv,tq,fq,qb,sc,last:idx[idx.length-1],first:idx[0]});}
  const dn=L.filter(x=>x.p<last).sort((a,b)=>b.sc-a.sc).slice(0,3),up=L.filter(x=>x.p>=last).sort((a,b)=>b.sc-a.sc).slice(0,3);
  const mx=Math.max(1,...L.map(x=>x.sc));SOPK=k;
  return {t:Date.now(),tol,lv:dn.map(x=>Object.assign(x,{r:1,f:x.sc/mx})).concat(up.map(x=>Object.assign(x,{r:-1,f:x.sc/mx})))};}
function drawSop(ctx,X,Y,paneW){const S=C.sop;if(!S||!S.lv)return;const xr=paneW-(active.has('liq')?paneW*PROF:0)-6;ctx.font='600 11px system-ui,sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';
  for(const l of S.lv){const y=Y(l.p),y1=Y(l.p+S.tol/2),y2=Y(l.p-S.tol/2);if(y==null)continue;const g=l.r>0,a=.25+.6*l.f,c=g?'38,199,90':'239,59,59',x0=Math.max(0,X(l.first)??0);
    if(y1!=null&&y2!=null){ctx.fillStyle=`rgba(${c},${.06+.12*l.f})`;ctx.fillRect(x0,y1,paneW-x0,Math.max(1,y2-y1));}
    ctx.strokeStyle=`rgba(${c},${a})`;ctx.lineWidth=1+2*l.f;ctx.setLineDash(l.f>.6?[]:[6,4]);ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(paneW,y);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle=`rgba(${c},.95)`;ctx.fillText(`${g?'Soporte':'Resistencia'} ${fp(l.p)} · ${l.tq} toques${l.fq?` · ${l.fq} falsos quiebres`:''}`,xr,y-2);}}
/* ---------- 🚦 SEMÁFORO (noviembre 2026) ----------
   Botón del gráfico que pinta cada indicador en 3 colores según lo que dice ESE indicador solo:
   verde = punto de compra (sobreventa o tendencia a favor de LONG), rojo = punto de venta (sobrecompra o tendencia a la baja), gris = neutral.
   Reglas: RSI ≤ 30 / ≥ 70 · Stoch RSI ≤ 20 / ≥ 80 · MACD sobre o bajo su señal · ADX ≥ 20 con +DI o −DI arriba (si no, gris) ·
   Konkorde marrón sobre o bajo su media · CVD subiendo o bajando en las últimas 5 velas · EMA: precio sobre la rápida y la rápida sobre la lenta (o al revés) ·
   Supertrend según su dirección · Bollinger y VWAP: tocando la banda de abajo (barato) o la de arriba (caro) · Ichimoku: precio sobre o bajo la nube. */
var SEMF=false;try{SEMF=localStorage.getItem('cv_sem')==='1';}catch(e){}
const SEM_C={1:'#26c75a','-1':'#ef3b3b',0:'#8a909c'},semC=v=>SEM_C[v||0],semA=(v,a)=>v===1?`rgba(38,199,90,${a})`:v===-1?`rgba(239,59,59,${a})`:`rgba(138,144,156,${a})`;
const SEM_N={sop:'Soportes',rsi:'RSI',stochrsi:'Stoch RSI',macd:'MACD',adx:'ADX',kon:'Konkorde',cvd:'CVD',ema:'EMA',supertrend:'Supertrend',psar:'Parabólico SAR',bollinger:'Bollinger',vwap:'VWAP',ichimoku:'Ichimoku'};
var SEMS={};
function semCalc(){const n=candles.length,cl=closes(),S={},pr=PRM[mode];if(n<30){SEMS={};return;}
  const g=k=>(C[k]!==undefined&&C[k]!==null);
  const rsi=active.has('rsi')&&C.rsi?C.rsi:calcRSI(pr.rsi);S.rsi=rsi.map(v=>v==null?null:v<=30?1:v>=70?-1:0);
  const sr=active.has('stochrsi')&&C.srsi?C.srsi:calcStochRSI(...(pr.srsi||[]));S.stochrsi=sr.k.map(v=>v==null?null:v<=20?1:v>=80?-1:0);
  const M=active.has('macd')&&C.macd?C.macd:calcMACD(...(pr.macd||[]));{const H=M.hist;S.macd=H.map((v,i)=>{if(v==null)return null;let a=0,c=0;for(let j=Math.max(0,i-100);j<=i;j++)if(H[j]!=null){a+=Math.abs(H[j]);c++;}const e=c?.1*a/c:0;return v>e?1:v<-e?-1:0;});}
  const A=active.has('adx')&&C.adx?C.adx:calcADX(pr.adx||14);S.adx=A.adx.map((v,i)=>v==null||A.pdi[i]==null?null:v<20?0:A.pdi[i]>A.mdi[i]?1:-1);
  const K=active.has('kon')&&C.kon?C.kon:calcKon();S.kon=K.marron.map((v,i)=>v==null||K.media[i]==null?null:Math.abs(v-K.media[i])<.5?0:v>K.media[i]?1:-1);
  const cv=active.has('cvd')&&C.cvd?C.cvd:calcCVD();{const rng=Math.max(1e-9,Math.max(...cv.slice(-200))-Math.min(...cv.slice(-200)));S.cvd=cv.map((v,i)=>i<5||v==null||cv[i-5]==null?null:Math.abs(v-cv[i-5])<rng*.02?0:v>cv[i-5]?1:-1);}
  const E=active.has('ema')&&C.ema?C.ema:{f:emaArr(cl,pr.ema[0]),s:emaArr(cl,pr.ema[1])};S.ema=cl.map((c,i)=>E.f[i]==null||E.s[i]==null?null:c>E.f[i]&&E.f[i]>E.s[i]?1:c<E.f[i]&&E.f[i]<E.s[i]?-1:0);
  const T=active.has('supertrend')&&C.st?C.st:calcST(...pr.st);S.supertrend=T.dir.map(d=>d==null?null:d);
  const B=active.has('bollinger')&&C.bb?C.bb:(()=>{const [m,s]=smaStd(cl,pr.bbp||20);return {m,u:m.map((x,i)=>x==null?null:x+pr.bb*s[i]),l:m.map((x,i)=>x==null?null:x-pr.bb*s[i])};})();
  S.bollinger=cl.map((c,i)=>{if(B.u[i]==null)return null;const w=B.u[i]-B.l[i],pb=w>0?(c-B.l[i])/w:.5;return pb<=.05?1:pb>=.95?-1:0;});
  const V=active.has('vwap')&&C.vwap?C.vwap:calcVWAP();S.vwap=cl.map((c,i)=>V.u1[i]==null||V.l1[i]==null||V.u1[i]===V.l1[i]?null:c<=V.l1[i]?1:c>=V.u1[i]?-1:0);
  const I=active.has('ichimoku')&&C.ichi?C.ichi:calcIchi(...(pr.ichi||[]));S.ichimoku=cl.map((c,i)=>I.a[i]==null||I.b[i]==null?null:c>Math.max(I.a[i],I.b[i])?1:c<Math.min(I.a[i],I.b[i])?-1:0);
  {const SP=C.sop||calcSop();S.sop=cl.map((c,i)=>{if(i<n-1||!SP||!SP.lv)return null;const near=SP.lv.filter(l=>Math.abs(c-l.p)<=SP.tol*1.5).sort((a,b)=>b.f-a.f)[0];return near?near.r:0;});}
  SEMS=S;}
function semBarRender(){const el=$('semBar');if(!el)return;el.hidden=!SEMF;$('semBtn').classList.toggle('on',SEMF);$('semBtn').setAttribute('aria-pressed',SEMF?'true':'false');if(!SEMF)return;
  const last=a=>{if(!a)return null;for(let i=a.length-1;i>=Math.max(0,a.length-3);i--)if(a[i]!=null)return a[i];return null;};let g=0,r=0,n=0;
  const items=Object.keys(SEM_N).map(k=>{const v=last(SEMS[k]);if(v==null)return '';v===1?g++:v===-1?r++:n++;return `<span class="sm-i${active.has(k)?'':' mut'}" title="${SEM_N[k]}: ${v===1?'compra':v===-1?'venta':'neutral'}${active.has(k)?'':' (no está en el gráfico)'}"><i class="sm-d" style="background:${semC(v)}"></i>${SEM_N[k]}</span>`;}).join('');
  const sum=g>r+1?`<span style="color:${SEM_C[1]}">▲ ${g} de ${g+r+n} a favor de LONG</span>`:r>g+1?`<span style="color:${SEM_C[-1]}">▼ ${r} de ${g+r+n} a favor de SHORT</span>`:`<span class="mut">Mixto · ${g} 🟢 ${r} 🔴 ${n} ⚪</span>`;
  el.innerHTML=`<span class="sm-t">🚦 Semáforo</span>${items}<span class="sm-sum">${sum}</span>`;}
function semToggle(){SEMF=!SEMF;try{localStorage.setItem('cv_sem',SEMF?'1':'0');}catch(e){}calcInd(true);try{chartKicks&&chartKicks();}catch(e){}}
/* rendimiento (octubre 2026): el precio del gráfico llega varias veces por segundo y antes cada mensaje recalculaba TODOS los indicadores
   (Kondor, canales, osciladores, ADX…) y redibujaba la leyenda, aunque el gráfico no se viera. Ahora: como mucho 1 vez por segundo si el
   gráfico se ve, cada 5 s si está en otra pestaña, nada con la app en segundo plano; una vela nueva se calcula enseguida. */
var indT=0,indPend=null;
const chartVis=()=>!document.hidden&&!!($('chart')&&$('chart').offsetParent!==null);
function calcIndSoon(nueva){if(nueva){clearTimeout(indPend);indPend=null;indT=Date.now();calcInd(false);return;}if(indPend)return;
  if(document.hidden){indPend=setTimeout(()=>{indPend=null;calcIndSoon();},5000);return;}
  const wait=Math.max(0,(chartVis()?1000:5000)-(Date.now()-indT));indPend=setTimeout(()=>{indPend=null;indT=Date.now();calcInd(false);},wait);}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&candles.length)calcIndSoon();});
function calcInd(full){
  if(!candles.length) return;
  liqDirty=true;
  if(full)for(const k in OS)if(!active.has(k))for(const s in OS[k])OS[k][s].setData([]);
  if(active.has('rsi')){C.rsi=calcRSI(PRM[mode].rsi);try{C.rsiZ=rsiZonas(C.rsi);}catch(e){C.rsiZ=null;}}
  if(active.has('macd')) C.macd=calcMACD(...(PRM[mode].macd||[]));
  if(active.has('kon')) C.kon=calcKon();
  if(active.has('adx')) C.adx=calcADX(PRM[mode].adx||14);
  if(active.has('supertrend')) C.st=calcST(...PRM[mode].st);
  if(active.has('psar')){const q=psarCfg();C.psar=calcPSAR(...q);IND.psar.name=`Parabólico SAR (${String(q[0]).replace('.',',')} · ${String(q[1]).replace('.',',')})`;}
  if(active.has('ichimoku')) C.ichi=calcIchi(...(PRM[mode].ichi||[]));
  if(active.has('bollinger')){const [m,s]=smaStd(closes(),PRM[mode].bbp||20);const kb=PRM[mode].bb;C.bb={m,u:m.map((x,i)=>x==null?null:x+kb*s[i]),l:m.map((x,i)=>x==null?null:x-kb*s[i])};}
  if(active.has('ema')){const cl=closes();const pe=PRM[mode].ema;C.ema={f:emaArr(cl,pe[0]),s:emaArr(cl,pe[1]),t:pe[2]?emaArr(cl,pe[2]):null};}
  if(active.has('vwap'))C.vwap=calcVWAP();
  if(active.has('stochrsi'))C.srsi=calcStochRSI(...(PRM[mode].srsi||[]));
  if(active.has('cvd'))C.cvd=calcCVD();
  C.sop=active.has('sop')||SEMF?calcSop():null;
  C.smc=active.has('smc')?calcSMC():null;
  C.div=active.has('div')?calcDiv():null;
  C.cap=active.has('cap')?calcCap():null;
  C.esc=active.has('esc')?calcEsc():null;
  C.trend=active.has('trend')?calcTrendLine():null;
  C.canal=active.has('canal')?calcCanal():null;
  if(SEMF)try{semCalc();}catch(e){SEMS={};}
  const sp=k=>SEMF&&SEMS[k]?(v,i)=>semC(SEMS[k][i]):null,spA=(k,a)=>SEMF&&SEMS[k]?(v,i)=>semA(SEMS[k][i],a):null;
  const push=(ser,arr,colorFn)=>{
    const pts=[];arr.forEach((v,i)=>{if(v!=null){const p={time:candles[i].time,value:v};if(colorFn)p.color=colorFn(v,i);pts.push(p);}});
    if(full) ser.setData(pts); else if(pts.length) ser.update(pts.at(-1));
  };
  if(active.has('rsi')) push(OS.rsi.rsi,C.rsi,sp('rsi'));
  if(active.has('macd')){push(OS.macd.macd,C.macd.macd,sp('macd'));push(OS.macd.sig,C.macd.sig,spA('macd',.55));
    push(OS.macd.hist,C.macd.hist,SEMF?spA('macd',.6):(v,i)=>{const pr=C.macd.hist[i-1];return v>=0?(pr!=null&&v<pr?'rgba(38,166,154,.45)':'#20b26c'):(pr!=null&&v>pr?'rgba(239,83,80,.45)':'#ef454a');});}
  if(active.has('kon')){push(OS.kon.marron,C.kon.marron,sp('kon'));push(OS.kon.media,C.kon.media,spA('kon',.55));}
  if(active.has('adx')){push(OS.adx.adx,C.adx.adx,sp('adx'));push(OS.adx.pdi,C.adx.pdi,spA('adx',.45));push(OS.adx.mdi,C.adx.mdi,spA('adx',.45));}
  if(active.has('stochrsi')){push(OS.stochrsi.k,C.srsi.k,sp('stochrsi'));push(OS.stochrsi.d,C.srsi.d,spA('stochrsi',.5));}
  if(active.has('cvd'))push(OS.cvd.cvd,C.cvd,sp('cvd'));
  try{semBarRender();}catch(e){}
  renderLegend();
}

/* ---- distribución de paneles ---- */
let PANE=.16;

function calcVWAP(){const n=candles.length,v=Array(n).fill(null),u1=Array(n).fill(null),l1=Array(n).fill(null),u2=Array(n).fill(null),l2=Array(n).fill(null);let day=-1,spv=0,sv=0,sp2v=0;
  for(let i=0;i<n;i++){const b=candles[i],d=Math.floor(b.t/864e5);const nd=d!==day;if(nd){day=d;spv=sv=sp2v=0;}const tp=(b.high+b.low+b.close)/3,vol=b.v||0;spv+=tp*vol;sv+=vol;sp2v+=tp*tp*vol;
    if(sv>0&&!(nd&&i>0&&i<n-1)){const m=spv/sv,sd=Math.sqrt(Math.max(0,sp2v/sv-m*m));v[i]=m;u1[i]=m+sd;l1[i]=m-sd;u2[i]=m+2*sd;l2[i]=m-2*sd;}}
  return {v,u1,l1,u2,l2};}
function calcStochRSI(pr=14,ps=14,pk=3,pd=3){const r=calcRSI(pr),n=r.length,st=Array(n).fill(null);
  for(let i=pr+ps-1;i<n;i++){let mn=Infinity,mx=-Infinity,ok=true;for(let j=i-ps+1;j<=i;j++){if(r[j]==null){ok=false;break;}mn=Math.min(mn,r[j]);mx=Math.max(mx,r[j]);}if(ok)st[i]=mx>mn?(r[i]-mn)/(mx-mn)*100:50;}
  const sma=(a,p)=>a.map((_,i)=>{if(i<p-1)return null;let s=0;for(let j=i-p+1;j<=i;j++){if(a[j]==null)return null;s+=a[j];}return s/p;});
  const k=sma(st,pk);return {k,d:sma(k,pd)};}
const barDelta=b=>{const tb=b.tb!=null&&!isNaN(b.tb)?b.tb:b.v/2;return 2*tb-b.v;};
function calcCVD(){let c=0,day=-1;return candles.map(b=>{const d=Math.floor(b.t/864e5);if(d!==day){day=d;if(mode!=='a')c=0;}c+=barDelta(b);return c;});}
function flowScore(cs,i,n){let ds=0,av=0;for(let j=Math.max(0,i-n+1);j<=i;j++){ds+=barDelta(cs[j]);av+=cs[j].v;}return av?ds/av*2.5:0;}
function oscList(){return ['rsi','stochrsi','macd','kon','adx','cvd'].filter(k=>active.has(k));}
/* tamaño de cada panel de abajo (RSI, MACD…): por defecto todos iguales; arrastrando la línea que los separa se agrandan o achican
   (también la del gráfico principal). Se guarda en este navegador; doble toque en una línea vuelve a los tamaños de siempre. */
var PSZ={};try{PSZ=JSON.parse(localStorage.getItem('cv_psz')||'{}')||{};}catch(e){}
function paneG(){const os=oscList(),def=os.length>=4?.13:.16;let h=os.map(k=>PSZ[k]>0?PSZ[k]:def),tot=h.reduce((a,x)=>a+x,0);
  if(tot>.8){h=h.map(x=>x*.8/tot);tot=.8;}const top=[];let y=1-tot;for(const x of h){top.push(y);y+=x;}return {os,h,top,block:tot};}
function layout(){
  const G=paneG(),os=G.os;PANE=os.length?G.block/os.length:.16;const block=G.block;
  series.priceScale().applyOptions({scaleMargins:{top:.06,bottom:block+.1}});
  chart.priceScale('vol').applyOptions({scaleMargins:{top:1-block-.12,bottom:block+.005}});
  os.forEach((k,i)=>{const st=G.top[i],hh=G.h[i];chart.priceScale(k).applyOptions({scaleMargins:{top:st+Math.min(.03,hh*.18),bottom:Math.max(0,1-st-hh+Math.min(.012,hh*.08))}});});
  for(const k in OS){const on=active.has(k);for(const s in OS[k])OS[k][s].applyOptions({visible:on});}
}

/* ---- señales: cada indicador activo vota de −1 (bajista) a +1 (alcista) ---- */
let lastPOC=null,lastFib=null;
function signals(){
  const i=candles.length-1;if(i<60)return [];
  const c=candles[i].close,out=[];
  const add=(k,s,txt)=>out.push({k,s:clamp(s),txt});
  if(active.has('ichimoku')&&C.ichi){const a=C.ichi.a[i],b=C.ichi.b[i],t=C.ichi.t[i],k=C.ichi.k[i];
    if(a!=null&&b!=null){const top=Math.max(a,b),bot=Math.min(a,b),base=c>top?1:c<bot?-1:0,tk=t!=null&&k!=null?(t>k?.3:-.3):0;
      add('ichimoku',base*.75+tk,c>top?'precio sobre la nube':c<bot?'precio bajo la nube':'precio dentro de la nube');}}
  if(active.has('supertrend')&&C.st){const d=C.st.dir[i];add('supertrend',d,d===1?'alcista':'bajista');}
  if(active.has('psar')&&C.psar){const d=C.psar.dir[i];if(d!=null)add('psar',d,d===1?'puntos abajo: alcista':'puntos arriba: bajista');}
  if(active.has('bollinger')&&C.bb){const m=C.bb.m[i],u=C.bb.u[i];if(m!=null)add('bollinger',(c-m)/((u-m)||1),c>u?'sobre banda sup.':c<C.bb.l[i]?'bajo banda inf.':c>m?'sobre la media':'bajo la media');}
  if(active.has('vprofile')&&lastPOC!=null)add('vprofile',clamp((c/lastPOC-1)*25),(c>lastPOC?'sobre':'bajo')+' POC '+fp(lastPOC));
  if(active.has('smc')&&C.smc){const inz=[...C.smc.F,...C.smc.O].filter(z=>c>=z.bot*.998&&c<=z.top*1.002);if(inz.length){const d=inz.reduce((a,z)=>a+z.d,0);add('smc',clamp(d*.6),d>0?'precio en una zona de compra (FVG / order block)':d<0?'precio en una zona de venta (FVG / order block)':'zonas de compra y venta juntas');}}
  if(active.has('div')&&C.div){const last=C.div.filter(v=>candles.length-1-v.i1<=12).pop();if(last)add('div',last.d*.7,last.d>0?'divergencia alcista reciente: la caída pierde fuerza':'divergencia bajista reciente: la suba pierde fuerza');}
  if(active.has('fib')&&lastFib){const {up,hi,lo}=lastFib,r=(c-lo)/(hi-lo);add('fib',up?(r>.382?.7:-.7):(r<.618?-.7:.7),(up?'tramo alcista':'tramo bajista')+', precio al '+(r*100).toFixed(0)+'%');}
  if(active.has('liq')&&LIQ&&LIQ.cl){const {wL,wS,longs,shorts}=LIQ.cl;if(wL+wS>0){const s=(wS-wL)/(wS+wL),z=s>=0?shorts[0]:longs[0];
    add('liq',s*1.2,z?(s>=0?'imán arriba: shorts en '+fp(z.p):'imán abajo: longs en '+fp(z.p)):(s>=0?'más liquidez arriba':'más liquidez abajo'));}}
  if(active.has('rsi')&&C.rsi){const r=C.rsi[i];if(r!=null)add('rsi',(r-50)/20,r.toFixed(1)+(r>70?' sobrecompra':r<30?' sobreventa':''));}
  if(active.has('macd')&&C.macd){const m=C.macd.macd[i],s=C.macd.sig[i],h=C.macd.hist[i],hp=C.macd.hist[i-1];
    if(m!=null&&s!=null)add('macd',(m>s?.7:-.7)+(h!=null&&hp!=null?(h>hp?.3:-.3):0),(m>s?'sobre señal':'bajo señal')+(h>hp?', impulso sube':', impulso baja'));}
  if(active.has('kon')&&C.kon){const ma=C.kon.marron[i],me=C.kon.media[i],az=C.kon.azul[i],ve=C.kon.verde[i];
    if(ma!=null&&me!=null&&az!=null)add('kon',(ma>me?.45:-.45)+clamp(az/30)*.55,(az>0?'manos fuertes compran':'manos fuertes venden')+(ma>me?', tendencia sobre su media':', tendencia bajo su media')+(ve!=null&&ve>ma?', minoristas compran':''));}
  if(active.has('adx')&&C.adx){const a=C.adx.adx[i],p=C.adx.pdi[i],m=C.adx.mdi[i];
    if(a!=null)add('adx',((p-m)/((p+m)||1))*2*Math.min(1,a/25),'fuerza '+a.toFixed(0)+(a<20?' (sin tendencia)':p>m?', +DI domina':', −DI domina'));}
  if(active.has('vwap')&&C.vwap){const v=C.vwap.v[i],u=C.vwap.u1[i];if(v!=null){const z=(c-v)/((u-v)||1);add('vwap',z*.6,c>v?(z>2?'muy por encima del VWAP':'sobre el VWAP'):(z<-2?'muy por debajo del VWAP':'bajo el VWAP'));}}
  if(active.has('ema')&&C.ema){const f=C.ema.f[i],s=C.ema.s[i],f0=C.ema.f[i-1],s0=C.ema.s[i-1];
    if(f!=null&&s!=null){const cross=f0!=null&&s0!=null&&((f0<=s0)!==(f<=s));add('ema',(f>s?.6:-.6)+(c>f?.4:-.4),(f>s?`EMA ${PRM[mode].ema[0]} sobre ${PRM[mode].ema[1]}`:`EMA ${PRM[mode].ema[0]} bajo ${PRM[mode].ema[1]}`)+(cross?' (cruce reciente)':''));}}
  if(active.has('stochrsi')&&C.srsi){const k=C.srsi.k[i],d=C.srsi.d[i];if(k!=null&&d!=null){let s=k>d?.5:-.5;if(k<20&&k>d)s=1;if(k>80&&k<d)s=-1;add('stochrsi',s,`K ${k.toFixed(0)} / D ${d.toFixed(0)}`+(k>80?' sobrecompra':k<20?' sobreventa':''));}}
  if(active.has('cvd')&&C.cvd&&i>20){const s=flowScore(candles,i,20);add('cvd',s,s>.15?'compradores agresivos dominan':s<-.15?'vendedores agresivos dominan':'flujo equilibrado');}
  return out;
}

/* ---- factores de mercado (futuros): manos grandes, minoristas, funding, flujo, OI ---- */
function marketFactors(){
  if(mode==='a')return stkFactors();
  const out=[];if(!FUT||FUT.none||candles.length<15)return out;
  const add=(k,name,w,s,txt)=>out.push({k,name,w,s:clamp(s),txt,mk:true});
  const last=a=>a&&a.length?a[a.length-1]:null;
  const top=last(FUT.top);if(top){const r=+top.longShortRatio;add('whales','Manos grandes (top traders)',1.5,(r-1)/.6,`${(+top.longAccount*100).toFixed(1)}% long · ratio ${r.toFixed(2)}`);}
  const gl=last(FUT.glob);if(gl){const r=+gl.longShortRatio;add('retail','Minoristas (contrario)',.75,-(r-1)/1.2,`${(+gl.longAccount*100).toFixed(1)}% de cuentas en long`);}
  if(FUT.fund!=null&&!isNaN(FUT.fund)){const f=FUT.fund;add('funding','Funding rate (contrario)',.75,-f/.0006,`${(f*100).toFixed(4)}% cada 8 h`);}
  if(FUT.taker&&FUT.taker.length){const t=FUT.taker.slice(-6),r=t.reduce((a,x)=>a+ +x.buySellRatio,0)/t.length;add('taker','Flujo comprador/vendedor',1,(r-1)*4,`compra/venta ${r.toFixed(2)}`);}
  if(FUT.oi&&FUT.oi.length>12){const o=FUT.oi,a=o[o.length-12].oi,b=o[o.length-1].oi,dO=b/a-1;
    const ci=candleIdx(o[o.length-12].t),p0=ci>=0?candles[ci].close:candles[0].close,dP=candles.at(-1).close/p0-1;
    const s=dO>0?Math.sign(dP)*Math.min(1,dO*20):Math.sign(dP)*.3;
    add('oi','Interés abierto vs precio',1,s,`OI ${fpct(dO*100)} · precio ${fpct(dP*100)}`+(dO>0?(dP>0?' (entran compradores)':' (entran vendedores)'):' (cierre de posiciones)'));}
  return out;
}
const MOM=['rsi','stochrsi','macd','kon'];
function allFactors(){const sg=signals(),nm=sg.filter(x=>MOM.includes(x.k)).length;
  return sg.map(x=>({...x,name:IND[x.k].name,w:x.k==='liq'?1.5:MOM.includes(x.k)&&nm>1?1.5/nm:1,color:IND[x.k].color})).concat(marketFactors()).concat(newsFactors());
}
function gaugeScore(f){const sw=f.reduce((a,x)=>a+x.w,0);if(!sw)return null;
  return Math.max(1,Math.min(100,Math.round(50+50*f.reduce((a,x)=>a+x.w*x.s,0)/sw)));}
const scoreLabel=s=>s>=75?['Muy alcista','up']:s>=58?['Alcista','up']:s>42?['Neutral','neu']:s>25?['Bajista','dn']:['Muy bajista','dn'];

function gaugeSVG(sc){
  const cx=120,cy=112,R=92,seg=[];
  const col=v=>{const a=v<50?[239,83,80]:[93,100,117],b=v<50?[93,100,117]:[38,166,154],t=v<50?v/50:(v-50)/50;return `rgb(${a.map((x,i)=>Math.round(x+(b[i]-x)*t)).join(',')})`;};
  const pt=(v,r)=>{const a=Math.PI*(1-v/100);return [cx+r*Math.cos(a),cy-r*Math.sin(a)];};
  for(let v=0;v<100;v+=2.5){const [x1,y1]=pt(v+.4,R),[x2,y2]=pt(v+2.1,R);seg.push(`<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${col(v+1.25)}" stroke-width="14" fill="none" opacity="${sc!=null&&v<=sc?1:.28}"/>`);}
  const ticks=[0,25,50,75,100].map(v=>{const [x,y]=pt(v,R-22);return `<text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" font-size="10" fill="#7c8394" text-anchor="middle">${v||1}</text>`;}).join('');
  let needle='';if(sc!=null){const [x,y]=pt(sc,R-30);needle=`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e8eaf0" stroke-width="3" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="6" fill="#e8eaf0"/>`;}
  return `<svg viewBox="0 0 240 132" width="100%" style="max-width:260px">${seg.join('')}${ticks}${needle}</svg>`;
}

function renderLegend(){
  const fs=allFactors(),ind=fs.filter(x=>!x.mk);
  // leyenda sobre el gráfico (indicadores superpuestos)
  $('legend').innerHTML=(active.has('canal')&&C.canal?canalLegend():'')+(active.has('trend')&&C.trend&&trendNow()!=null?`<span style="color:${trendCol(trendNow())}"><i style="background:${trendCol(trendNow())}"></i>Línea de tendencia: <b>${trendTxt(trendNow())}</b> · hacia adelante: <b>${fwdSym(TFWD)} ${fwdTxt(TFWD)}</b></span>`:'')+ind.filter(x=>!IND[x.k].pane).map(x=>`<span style="color:${IND[x.k].color}"><i style="background:${IND[x.k].color}"></i>${IND[x.k].name}: <b class="${x.s>.15?'up':x.s<-.15?'dn':''}">${x.txt}</b></span>`).join('');
  // flechas en cada botón de indicador
  document.querySelectorAll('#inds [data-ind]').forEach(b=>{const f=ind.find(x=>x.k===b.dataset.ind),bd=b.querySelector('.bdg');if(!bd)return;
    if(!f){bd.className='bdg';bd.textContent='';return;}
    bd.className='bdg '+(f.s>.15?'up':f.s<-.15?'dn':'neu');bd.textContent=f.s>.15?'▲':f.s<-.15?'▼':'●';});
  const box=$('signal'),dash=$('dash'),sc=gaugeScore(fs);lastGauge=sc;trendFwd(fs);
  if(!MODES[mode].inds.length||sc==null){box.classList.add('hide');dash.classList.add('hide');return;}
  const [lab,cl]=scoreLabel(sc),up=fs.filter(x=>x.s>.15).length,dn=fs.filter(x=>x.s<-.15).length;
  box.innerHTML=`<span>Termómetro ${TFS.find(x=>x[0]===tf)[1]}</span><span class="big ${cl}">${sc}/100 · ${lab}</span>`;
  box.classList.remove('hide');dash.classList.remove('hide');
  $('g-svg').innerHTML=gaugeSVG(sc);
  $('g-num').textContent=sc;$('g-num').className='g-num '+cl;
  $('g-lab').textContent=lab;$('g-lab').className='g-lab '+cl;
  $('g-sub').innerHTML=`<b class="up">${up} ▲</b> · ${fs.length-up-dn} ● · <b class="dn">${dn} ▼</b> de ${fs.length} factores · ${TFS.find(x=>x[0]===tf)[1]}`;
  $('factors').innerHTML=fs.map(x=>{const c=x.s>.15?'up':x.s<-.15?'dn':'neu',w=Math.abs(x.s)*50;
    const v=x.s>.5?'Muy alcista':x.s>.15?'Alcista':x.s<-.5?'Muy bajista':x.s<-.15?'Bajista':'Neutral',ic=x.s>.15?'▲':x.s<-.15?'▼':'●';
    return `<div class="fac"><span class="fn">${x.mk?'◆ ':''}${x.name}</span><span class="vp ${c}">${ic} ${v}</span><span class="fbar"><i class="${c}" style="${x.s>=0?'left:50%':'right:50%'};width:${w}%"></i></span><span class="ft ${c}">${x.txt}</span></div>`;}).join('');
  $('facTf').textContent=`· gráfico ${TFS.find(x=>x[0]===tf)[1]} (◆ = ${mode==='a'?'mercado, opciones y noticias':'futuros y noticias'})`;
  renderMarket();
}
function renderMarket(){if(!$('posCard')||getComputedStyle($('posCard')).display==='none')return;
  if(mode==='a'){renderStkMarket();return;}
  const el=$('market');
  if(!FUT){el.innerHTML='<div class="mut">Cargando datos de futuros…</div>';return;}
  if(FUT.none){el.innerHTML='<div class="mut">Esta moneda no tiene futuros perpetuos en Binance: no hay datos de posiciones apalancadas.</div>';return;}
  const price=candles.at(-1)?.close||0,su=snapUSD(FUT.snap,price),tot=Object.values(su).reduce((a,b)=>a+b,0);
  const exs=['Binance','Bybit','OKX',...(window.BX_OFF?[]:['BingX'])].map(ex=>{const v=su[ex];
    return `<div class="exr"><span>${ex}</span><span class="exb"><i style="width:${v&&tot?v/tot*100:0}%"></i></span><span>${v?fusd(v):'<span class="mut">sin datos</span>'}</span></div>`;}).join('');
  const now=Date.now(),h1=liqEvents.filter(e=>now-e.t<36e5),sL=h1.filter(e=>e.side==='L').reduce((a,e)=>a+e.usd,0),sS=h1.filter(e=>e.side==='S').reduce((a,e)=>a+e.usd,0);
  const feed=liqEvents.slice(-8).reverse().map(e=>`<div class="lq ${e.side==='L'?'up':'dn'}"><span>${new Date(e.t).toLocaleTimeString('es-ES')}</span><span>${e.side==='L'?'Long liquidado':'Short liquidado'}</span><span>${fp(e.p)}</span><b>${fusd(e.usd)}</b><span class="mut">${e.ex}</span></div>`).join('')||'<div class="mut">Esperando liquidaciones en vivo…</div>';
  const cl=LIQ&&LIQ.cl;
  el.innerHTML=`
    <div class="mh">Interés abierto total <b>${tot?fusd(tot):'—'}</b></div>${exs}
    ${cl?`<div class="mh" style="margin-top:8px">Liquidez a liquidar (±15 %)</div>
      <div class="exr"><span class="up">Longs abajo</span><span class="exb"><i class="up" style="width:${cl.tL+cl.tS?cl.tL/(cl.tL+cl.tS)*100:0}%"></i></span><span>${fusd(cl.tL)}</span></div>
      <div class="exr"><span class="dn">Shorts arriba</span><span class="exb"><i class="dn" style="width:${cl.tL+cl.tS?cl.tS/(cl.tL+cl.tS)*100:0}%"></i></span><span>${fusd(cl.tS)}</span></div>`:''}
    <div class="mh" style="margin-top:8px">Liquidaciones reales · última hora <span class="up">L ${fusd(sL)}</span> · <span class="dn">S ${fusd(sS)}</span></div>
    <div class="feed">${feed}</div>`;
}

/* ---- dibujo de superpuestos en el canvas ---- */
/* 🟨 FIGURAS CHARTISTAS (octubre 2026, en prueba): recuadro amarillo sobre las velas de cada figura y si sube, cae o se mantiene */
let FIGC={k:'',t:0,f:[]};
function figList(){const k=symbol+tf+candles.length+':'+(candles.at(-1)||{}).time;if(FIGC.k===k||(Date.now()-FIGC.t<2000&&FIGC.f.length))return FIGC.f;
  try{FIGC={k,t:Date.now(),f:FIG.scan(candles,{formando:true})};}catch(e){FIGC={k,t:Date.now(),f:[]};}return FIGC.f;}
/* ---------- 🟪 ZONAS SMART MONEY (noviembre 2026) ----------
   FVG (hueco de valor): tres velas donde el mínimo de la tercera queda por encima del máximo de la primera (alcista) o al revés (bajista):
   el precio suele volver a "llenar" ese hueco. Se muestran solo los que todavía no se llenaron.
   Order block: la última vela en contra antes de un impulso fuerte (más de 2 ATR en 3 velas) que rompe el máximo/mínimo de 10 velas:
   suele funcionar como soporte (alcista) o resistencia (bajista) cuando el precio vuelve. Se borra cuando el precio la atraviesa. */
function calcSMC(){const b=candles,n=b.length,A=wilder(trArr(),14),F=[],O=[];if(n<30)return {F,O};
  for(let i=2;i<n;i++){const a=A[i]||0;
    if(b[i].low>b[i-2].high&&b[i].low-b[i-2].high>.15*a)F.push({d:1,i:i-1,top:b[i].low,bot:b[i-2].high});
    if(b[i].high<b[i-2].low&&b[i-2].low-b[i].high>.15*a)F.push({d:-1,i:i-1,top:b[i-2].low,bot:b[i].high});
    if(i>=13&&a){const mv=b[i].close-b[i-3].close;
      if(mv>2*a&&b[i].close>Math.max(...b.slice(i-13,i-2).map(x=>x.high))){for(let k=i-3;k>=i-6&&k>=0;k--)if(b[k].close<b[k].open){O.push({d:1,i:k,top:b[k].high,bot:b[k].low});break;}}
      if(-mv>2*a&&b[i].close<Math.min(...b.slice(i-13,i-2).map(x=>x.low))){for(let k=i-3;k>=i-6&&k>=0;k--)if(b[k].close>b[k].open){O.push({d:-1,i:k,top:b[k].high,bot:b[k].low});break;}}}}
  /* vigentes: un FVG se llena cuando el precio vuelve hasta el otro borde; un order block se invalida cuando una vela cierra del otro lado */
  const vivo=(z,fill)=>{for(let j=z.i+2;j<n;j++){if(fill?(z.d>0?b[j].low<=z.bot:b[j].high>=z.top):(z.d>0?b[j].close<z.bot:b[j].close>z.top))return false;}return true;};
  const rec=z=>z.i>=n-150,c=b[n-1].close,cerca=z=>Math.abs((z.top+z.bot)/2/c-1)<.12;
  /* para que se lea mejor: zonas del mismo tipo que se tocan se juntan en una, y quedan las más cercanas al precio */
  const unir=L=>{const out=[];for(const z of L.slice().sort((a,b2)=>a.bot-b2.bot)){const p=out.find(q=>q.d===z.d&&z.bot<=q.top*1.002&&z.top>=q.bot*.998);if(p){p.top=Math.max(p.top,z.top);p.bot=Math.min(p.bot,z.bot);p.i=Math.min(p.i,z.i);p.n=(p.n||1)+1;}else out.push({...z});}return out;};
  const pick=(L,k)=>unir(L).sort((a,b2)=>Math.abs((a.top+a.bot)/2-c)-Math.abs((b2.top+b2.bot)/2-c)).slice(0,k);
  return {F:pick(F.filter(z=>rec(z)&&cerca(z)&&vivo(z,true)),4),O:pick(O.filter(z=>rec(z)&&cerca(z)&&vivo(z,false)),3)};}
/* ---------- 🟨 DIVERGENCIAS DE RSI ----------
   Alcista: el precio hace un mínimo más bajo pero el RSI 14 un mínimo más alto (la caída pierde fuerza). Bajista: al revés en los máximos.
   Se confirman con 3 velas a cada lado del giro (por eso aparecen 3 velas después). */
/* ZONAS DEL RSI (noviembre 2026): roja arriba y verde abajo, a la medida de cada moneda y temporalidad.
   El límite no es el 70/30 fijo: es donde estuvo el RSI solo el 10 % más alto (rojo) y el 10 % más bajo (verde) de su propia historia.
   Además se cuenta qué pasó de verdad cuando el RSI SALIÓ de cada zona en este gráfico: si bajó 1,5 ATR antes de subir 1,5 ATR
   (zona roja) o al revés (zona verde), dentro de 30 velas. Ese porcentaje se muestra: no se promete que "siempre" se dé vuelta. */
function rsiZonas(R){const b=candles,n=b.length;if(n<120)return null;const v=R.filter(x=>x!=null).sort((a,c)=>a-c);if(v.length<100)return null;
  const hi=Math.min(85,Math.max(65,v[Math.floor(v.length*.9)])),lo=Math.max(15,Math.min(35,v[Math.floor(v.length*.1)]));
  const A=[];{let a=0;for(let i=1;i<n;i++){const tr=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));a=i<=14?a+tr/14:(a*13+tr)/14;A[i]=i>=14?a:null;}}
  const res=(i,d)=>{const e=b[i].close,a=A[i];if(!a)return null;const tp=e+d*1.5*a,sl=e-d*1.5*a;for(let j=i+1;j<Math.min(n,i+31);j++){const x=b[j];if(d>0?x.low<=sl:x.high>=sl)return 0;if(d>0?x.high>=tp:x.low<=tp)return 1;}return null;};
  let rw=0,rn=0,gw=0,gn=0;for(let i=15;i<n-1;i++){if(R[i-1]==null||R[i]==null)continue;
    if(R[i-1]>=hi&&R[i]<hi){const o=res(i,-1);if(o!=null){rw+=o;rn++;}}if(R[i-1]<=lo&&R[i]>lo){const o=res(i,1);if(o!=null){gw+=o;gn++;}}}
  return{hi:Math.round(hi),lo:Math.round(lo),r:rn?Math.round(100*rw/rn):null,rn,g:gn?Math.round(100*gw/gn):null,gn};}
function calcDiv(){const b=candles,n=b.length,R=calcRSI(14),L=[],H=[],D=[],k=3;
  for(let i=k;i<n-k;i++){let lo=true,hi=true;for(let j=1;j<=k;j++){if(b[i].low>b[i-j].low||b[i].low>b[i+j].low)lo=false;if(b[i].high<b[i-j].high||b[i].high<b[i+j].high)hi=false;}
    if(lo&&R[i]!=null){const p=L[L.length-1];if(p&&i-p<=40&&b[i].low<b[p].low&&R[i]>R[p]+1&&R[p]<45)D.push({d:1,i0:p,i1:i,p0:b[p].low,p1:b[i].low});L.push(i);}
    if(hi&&R[i]!=null){const p=H[H.length-1];if(p&&i-p<=40&&b[i].high>b[p].high&&R[i]<R[p]-1&&R[p]>55)D.push({d:-1,i0:p,i1:i,p0:b[p].high,p1:b[i].high});H.push(i);}}
  return D.slice(-12);}
function drawSMC(ctx,from,to,X,Y,paneW){const Z=C.smc;if(!Z)return;const xr=paneW-(active.has('liq')?paneW*PROF:0);
  const LY=[];/* etiquetas sin pisarse: si una cae encima de otra, se corre */
  const box=(z,fill,stroke,lab)=>{if(z.i>to)return;const x0=Math.max(0,X(Math.max(z.i,from))??0),y1=Y(z.top),y2=Y(z.bot);if(y1==null||y2==null||xr<=x0)return;
    ctx.fillStyle=fill;ctx.fillRect(x0,y1,xr-x0,Math.max(1,y2-y1));ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.globalAlpha=.8;ctx.strokeRect(x0,y1,xr-x0,Math.max(1,y2-y1));ctx.globalAlpha=1;
    let ly=y1+1;while(LY.some(q=>Math.abs(q-ly)<12))ly+=12;LY.push(ly);const t=lab+(z.n>1?` ×${z.n}`:'');
    ctx.font='600 10px system-ui,sans-serif';ctx.textAlign='left';ctx.textBaseline='top';const tw=ctx.measureText(t).width;ctx.fillStyle='rgba(15,17,21,.75)';ctx.fillRect(x0+2,ly-1,tw+4,12);ctx.fillStyle=stroke;ctx.fillText(t,x0+4,ly);};
  Z.F.forEach(z=>box(z,z.d>0?'rgba(38,166,154,.10)':'rgba(239,83,80,.10)',z.d>0?'rgba(38,166,154,.7)':'rgba(239,83,80,.7)',z.d>0?'FVG ▲':'FVG ▼'));
  Z.O.forEach(z=>box(z,z.d>0?'rgba(149,117,205,.16)':'rgba(255,112,67,.14)',z.d>0?'#9575cd':'#ff7043',z.d>0?'OB compra':'OB venta'));}
/* CAPITULACIÓN (noviembre 2026): vela DIARIA con RSI 14 < 30, cierre por debajo de la Bollinger media −1,5 desvíos y mecha inferior ≥ 60 % de la vela.
   Probado en 30 criptos, 2020-2026 (herramientas/investigacion-capitulacion.js): 155 señales, 73,5 % tocó +1,5 ATR antes que −1,5 ATR
   (cualquier vela: ~50 %), el peor año 64,7 %, y en promedio +4,8 % a los 5 días. En 12 h y 4 h NO funciona: solo vela diaria y solo cripto. */
const CAP_WIN='73 %';
/* marcador real: señales anotadas cada día desde el 17/11/2026 (herramientas/capitulacion-vivo.js) */
var CAPV=null;async function capVivo(){if(CAPV&&Date.now()-CAPV.t0<36e5)return CAPV;try{const r=await fetch('https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/capitulacion.json?t='+Math.floor(Date.now()/36e5));if(r.ok){CAPV=await datosDec(await r.json());CAPV.t0=Date.now();}}catch(e){}return CAPV;}
const capVivoTxt=()=>{const r=CAPV&&CAPV.resumen;if(!r)return 'en vivo: se mide desde el 17/11/2026';const c=r.ganadas+r.perdidas;return c?`en vivo: ${r.ganadas} de ${c} (${r.acierto} %)${r.abiertas?` · ${r.abiertas} abiertas`:''}${c<30?' · todavía son pocas para sacar conclusiones':''}`:`en vivo: ${r.abiertas||0} abiertas, ninguna terminada todavía`;};
/* en la planilla (vela diaria): 2 = capitulación en una de las 2 últimas velas cerradas, 1 = se está formando en la vela de hoy */
function capLast(k){const n=k.length;if(n<40)return 0;const c=k.map(b=>b.close),R=[];{let g=0,l=0;for(let i=1;i<n;i++){const d=c[i]-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=14){g+=u/14;l+=w/14;}else{g=(g*13+u)/14;l=(l*13+w)/14;}R[i]=i>=14?(l?100-100/(1+g/l):100):null;}}
  const ok=i=>{if(i<20||R[i]==null||R[i]>=30)return false;let m=0;for(let j=i-19;j<=i;j++)m+=c[j];m/=20;let v=0;for(let j=i-19;j<=i;j++)v+=(c[j]-m)**2;const sd=Math.sqrt(v/20)||1e-12,x=k[i],rg=(x.high-x.low)||1e-12;return (c[i]-m)/sd<-1.5&&(Math.min(x.open,x.close)-x.low)/rg>=.6;};
  return ok(n-2)||ok(n-3)?2:ok(n-1)?1:0;}
function calcCap(){if(tf!=='1d'||mode==='a')return{off:1};const b=candles,n=b.length;if(n<40)return{L:[]};const R=calcRSI(14),c=closes(),L=[];let last=-9;
  const A=[];{let a=0;for(let i=1;i<n;i++){const tr=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));a=i<=14?a+tr/14:(a*13+tr)/14;A[i]=i>=14?a:null;}}
  for(let i=20;i<n;i++){let m=0;for(let j=i-19;j<=i;j++)m+=c[j];m/=20;let v=0;for(let j=i-19;j<=i;j++)v+=(c[j]-m)**2;const sd=Math.sqrt(v/20)||1e-12,x=b[i],rg=(x.high-x.low)||1e-12,wk=(Math.min(x.open,x.close)-x.low)/rg;
    if(R[i]!=null&&R[i]<30&&(c[i]-m)/sd<-1.5&&wk>=.6&&i-last>=3){last=i;L.push({i,p:x.low,e:x.close,a:A[i],abierta:i===n-1});}}
  return{L};}
function drawCap(ctx,from,to,X,Y,paneW){const D=C.cap;if(!D)return;ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';
  if(D.off){ctx.textAlign='left';ctx.fillStyle='rgba(0,230,118,.75)';ctx.fillText(mode==='a'?'Capitulación: probado solo en cripto':'Capitulación: pasá a vela de 1 día (1D) para verla',10,8);return;}
  for(const v of D.L){if(v.i<from||v.i>to)continue;const x=X(v.i);if(x==null)continue;const y=Y(v.p)+6;ctx.globalAlpha=v.abierta?.55:1;ctx.fillStyle='#00e676';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-6,y+9);ctx.lineTo(x+6,y+9);ctx.closePath();ctx.fill();ctx.fillText(v.abierta?'Capitulación? (vela abierta)':'Capitulación '+CAP_WIN,x,y+12);
    if(v.a&&v.i>=candles.length-6){ctx.setLineDash([4,3]);ctx.lineWidth=1;const xe=Math.min(paneW-4,x+120);for(const [pp,col] of [[v.e+1.5*v.a,'#00e676'],[v.e-1.5*v.a,'#ef454a']]){const yy=Y(pp);ctx.strokeStyle=col;ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(xe,yy);ctx.stroke();}ctx.setLineDash([]);}
    ctx.globalAlpha=1;}}
/* ESCALONES DE PROBABILIDAD (noviembre 2026). Con la historia de ESTA moneda y ESTA temporalidad se mide, para cada vela pasada,
   cuánto subió como máximo y cuánto bajó como máximo en las 12 velas siguientes (en múltiplos de su ATR). Con eso salen los escalones:
   el nivel al que llegó el 80, 65, 50, 35 y 20 % de las veces, arriba (verde) y abajo (rojo), desde el precio de ahora.
   Probado fuera de la muestra en 20 criptos (herramientas/investigacion-escalones-prob.js): lo prometido se cumplió con un error medio
   de 0,6 puntos en 15 min, 1,1 en 1 h, 1,3 en 4 h y 3,6 en 1 día (en diario la tendencia del período pesa más).
   OJO: dice hasta dónde suele LLEGAR el precio, no que vaya a frenar en esos niveles (eso se midió y no tiene ventaja). */
const ESC_P=[80,65,50,35,20],ESC_H=12;
var ESCK=null,ESCV=null;
/* Escalones fijos por vela: se calculan con velas ya cerradas (desde el cierre de la última vela cerrada) y no se mueven hasta que abre la vela siguiente. */
function calcEsc(){const n0=candles.length;if(n0<201)return null;const k=symbol+'|'+candles[n0-1].time+'|'+candles[n0-2].time;if(k===ESCK)return ESCV;const r=calcEsc0(candles.slice(0,n0-1));ESCK=k;ESCV=r;return r;}
function calcEsc0(b){const n=b.length;if(n<200)return null;const A=[];{let a=0;for(let i=1;i<n;i++){const tr=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close));a=i<=14?a+tr/14:(a*13+tr)/14;A[i]=i>=14?a:null;}}
  const U=[],D=[];for(let i=20;i<n-ESC_H;i++){const a=A[i];if(!a)continue;let hh=-Infinity,ll=Infinity;for(let j=i+1;j<=i+ESC_H;j++){if(b[j].high>hh)hh=b[j].high;if(b[j].low<ll)ll=b[j].low;}U.push((hh-b[i].close)/a);D.push((b[i].close-ll)/a);}
  if(U.length<150)return null;U.sort((x,y)=>x-y);D.sort((x,y)=>x-y);const q=(L,p)=>L[Math.min(L.length-1,Math.max(0,Math.floor((1-p/100)*(L.length-1))))];
  const c=b[n-1].close,a=A[n-1];return{c,a,t:b[n-1].time,n:U.length,up:ESC_P.map(p=>({p,v:c+q(U,p)*a})),dn:ESC_P.map(p=>({p,v:c-q(D,p)*a}))};}
/* VISIÓN DE LA IA EN EL GRÁFICO (noviembre 2026).
   Dibuja lo mismo que hace la IA en el bot 24 h, con sus mismas reglas y su mismo modelo:
   · sus operaciones en esta moneda (en curso: entrada, stop y objetivos; cerradas: ✓ ganó / ✗ perdió), las reales y las de práctica;
   · su lectura de la última vela cerrada (4 h para TRADING; 15 o 30 min para SHOOTER): si cumple su regla de entrada, el puntaje y si entraría.
   La lectura queda fija hasta que cierra la vela siguiente. No cambia los bots ni las señales. */
/* textos de encabezado del gráfico con fondo oscuro, para que se lean aunque pasen por encima de otras líneas */
var HDRQ=[];function hdrTxt(ctx,t,x,y){HDRQ.push({t,x,y,f:ctx.font,c:ctx.fillStyle,b:ctx.textBaseline});}
function hdrFlush(ctx){ctx.save();ctx.textAlign='left';for(const q of HDRQ){ctx.font=q.f;ctx.textBaseline=q.b;const m=ctx.measureText(q.t),a=m.actualBoundingBoxAscent||9,d=m.actualBoundingBoxDescent||3;ctx.fillStyle='rgba(8,10,16,.9)';ctx.fillRect(q.x-3,q.y-a-2,m.width+6,a+d+4);ctx.fillStyle=q.c;ctx.fillText(q.t,q.x,q.y);}ctx.restore();HDRQ=[];}
var IAWT={},IAMF='',IAMOK=0;
const IAF2IND={r14:'rsi',r7:'rsi',adx:'adx',di:'adx',d21:'ema',d50:'ema',d200:'ema',e921:'ema',st:'supertrend',fl6:'cvd',vr:'vprofile',z:'bollinger',atrP:'bollinger',fig:'fig',mh:'macd',hl20:'canal',agF:'kon',agC:'kon'};
function iaModeApply(force){const f=iavFam(),ok=!!(typeof IAM!=='undefined'&&IAM&&IAM[f]&&IAM[f].entry);if(!force&&IAMF===f&&IAMOK===+ok)return;IAMF=f;IAMOK=+ok;
  const W={};if(ok)for(const [k,v] of (IAM[f].entry.imp||[])){const ind=IAF2IND[k];if(ind&&v>0)W[ind]=(W[ind]||0)+v;}
  const tot=Object.values(W).reduce((a,b)=>a+b,0)||1,top=Object.entries(W).sort((a,b)=>b[1]-a[1]).slice(0,6);IAWT={};for(const [k,v] of top)IAWT[k]=Math.max(1,Math.round(v/tot*100));
  active=new Set(['iav'].concat(top.length?top.map(x=>x[0]):['ema','rsi','supertrend','bollinger','adx','cvd']));setNames();try{renderChips();layout();}catch(e){}}
function iaFamState(f){const L=((typeof IABOT!=='undefined'&&IABOT&&IABOT.ops)||[]).filter(o=>o.f===f&&o.st!=='open').sort((a,b)=>(a.closeT||a.t)-(b.closeT||b.t)).slice(-10);
  if(L.length<3)return {c:'',txt:'todavía sin suficientes operaciones cerradas'};let mal=0;for(let i=L.length-1;i>=0&&!((L[i].pnl||0)>0);i--)mal++;
  const w=L.filter(o=>(o.pnl||0)>0).length,net=L.reduce((a,o)=>a+(o.pnl||0),0),txt=`últimas ${L.length}: ganó ${w}, ${net>=0?'+':''}${net.toFixed(1)} USD${mal>=3?` · ${mal} pérdidas seguidas`:''}`;
  return {c:mal>=3||net<0?'mal':w>=L.length/2&&net>0?'bien':'',txt};}
var IAV={k:'',busy:0,r:null};
function iavFam(){return TF_SH.includes(tf)?'sh':'tr';}
async function iavTick(){if(mode==='ia'){try{if(!IAMOK&&IAM){iaModeApply(true);calcInd(true);}}catch(_){}if(!IABOT&&!IABOT_BUSY)try{iaBotLoad().then(()=>{try{renderTfs();ovReq();}catch(_){}});}catch(_){}}
  if(!active.has('iav')||mode==='a'||IAV.busy)return;if(!IABOT&&!IABOT_BUSY)try{iaBotLoad().then(()=>{try{ovReq();}catch(_){}});}catch(_){}
  if(!IAM||!window.IA)return;const f=iavFam(),mtf=f==='sh'?(tf==='30m'?'30m':'15m'):'4h',ms=TF_MS[mtf],s=symbol,k=s+'|'+mtf+'|'+Math.floor(Date.now()/ms);if(IAV.k===k)return;
  const E=IAM[f]&&IAM[f].entry;if(!E||!E.model){IAV.k=k;IAV.r={f,mtf,none:'La IA todavía no tiene modelo para '+(f==='sh'?'SHOOTER':'TRADING')+'.'};return;}
  IAV.busy=1;try{const b=(await kl(s,mtf,300)).slice(0,-1);if(s!==symbol)return;if(b.length<220){IAV.k=k;IAV.r={f,mtf,none:'Pocas velas para que la IA lea esta moneda.'};return;}
    const P=IA.prep(b),j=b.length-1,c=b[j].close;let d=0;
    if(f==='tr'){const st=P.st[j];if(st&&P.e200[j]!=null&&Math.sign(P.e21[j]-P.e50[j])===st&&Math.sign(c-P.e200[j])===st)d=st;if(d<0&&!cycFall(Date.now()))d=0;}
    else{const z=P.bs[j]?(c-P.bm[j])/P.bs[j]:0;if(z<=-1.8&&P.r7[j]!=null&&P.r7[j]<=35)d=1;}
    const thr=Math.max(E.thr||0,(IAM.vivo&&IAM.vivo[f]&&IAM.vivo[f].thr)||0),thrP=(E.thr||0)*.85,r={f,mtf,t:b[j].t+ms,c,d,thr,thrP};
    if(d){let bs=0;try{const bb=(await kl('BTCUSDT',mtf,80)).slice(0,-1),e=IA._.ema(bb.map(x=>x.close),50);bs=bb.at(-1).close>e.at(-1)?1:-1;}catch(_){}
      const x=IA.entryX(P,j,d,bs),pp=IA.predict(E.model,x),C=f==='sh'?{a:4,r:.25,cap:.05}:{a:3,r:.75,cap:.036},sl=Math.min(C.cap,Math.max(.004,C.a*(P.atr[j]||0)/c));
      Object.assign(r,{p:pp,why:IA.explain(E.model,x,IA.ENTRY_F).slice(0,3),stop:c*(1-d*sl),tps:[1,2,3].map(q=>c*(1+d*q*C.r*sl))});}
    IAV.k=k;IAV.r=r;}catch(e){}finally{IAV.busy=0;try{ovReq();}catch(_){}}}
setInterval(()=>{try{iavTick();}catch(_){}},3e4);
function iavIdx(tms){const L=candles;let lo=0,hi=L.length-1;if(!L.length||tms<L[0].t)return null;while(lo<hi){const m=(lo+hi+1)>>1;if(L[m].t<=tms)lo=m;else hi=m-1;}return lo;}
function drawIav(ctx,from,to,X,Y,paneW){if(mode==='a')return;setTimeout(()=>{try{iavTick();}catch(_){}},0);
  const fam=iavFam(),ops=((typeof IABOT!=='undefined'&&IABOT&&IABOT.ops)||[]).filter(o=>o.sym===symbol&&o.f===fam);
  ctx.save();ctx.font='600 11px system-ui,sans-serif';ctx.textBaseline='middle';
  const line=(x0,y,col,dash,w)=>{ctx.strokeStyle=col;ctx.lineWidth=w||1.3;ctx.setLineDash(dash||[]);ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(paneW-4,y);ctx.stroke();ctx.setLineDash([]);};
  const tag=(x,y,t,col)=>{const tw=ctx.measureText(t).width+8;x=Math.min(x,paneW-tw-60);ctx.fillStyle='rgba(10,12,30,.82)';ctx.fillRect(x,y-8,tw,16);ctx.fillStyle=col;ctx.textAlign='left';ctx.fillText(t,x+4,y);};
  let win=0,n=0;
  for(const o of ops){const i=iavIdx(o.t-1);if(i==null)continue;const x=X(i);if(o.st!=='open'){n++;if((o.pnl||0)>0)win++;}
    if(x==null||i<from-2||i>to+2){continue;}const y=Y(o.entry);if(y==null)continue;
    if(o.st==='open'){line(x,y,'rgba(220,225,255,.9)',[6,4]);const ys=Y(o.stop);if(ys!=null)line(x,ys,'rgba(239,69,74,.85)',[3,3]);(o.tps||[]).forEach((v,q)=>{const yt=Y(v);if(yt!=null){line(x,yt,`rgba(32,178,108,${.9-q*.2})`,[3,3]);if(q===0)tag(x+4,yt,'🧠 obj 1 '+fp(v,symbol),'#20b26c');}});
      tag(x+4,y,`🧠 IA ${o.dir>0?'LONG':'SHORT'} en curso${o.pr?' (práctica)':''} · ${Math.round((o.p||0)*100)} %`,'#c5cae9');if(ys!=null)tag(x+4,ys,'stop '+fp(o.stop,symbol),'#ef454a');}
    else{const ok=(o.pnl||0)>0;ctx.globalAlpha=o.pr?.55:1;ctx.fillStyle=ok?'#20b26c':'#ef454a';ctx.beginPath();ctx.arc(x,y,6,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='700 9px system-ui,sans-serif';ctx.fillText(ok?'✓':'✗',x,y+.5);ctx.font='600 11px system-ui,sans-serif';ctx.globalAlpha=1;}}
  const R=IAV.r,nm=fam==='sh'?'SHOOTER':'TRADING';let t;
  if(!IAM)t='🧠 IA: cargando su modelo…';else if(!R||R.f!==fam)t='🧠 IA: leyendo la última vela cerrada…';else if(R.none)t='🧠 IA: '+R.none;
  else if(!R.d)t=`🧠 IA ${nm} (velas de ${R.mtf}): sin entrada · no cumple su regla (${fam==='sh'?'caída fuerte con RSI 7 ≤ 35':'tendencia alineada con EMA 21/50/200 y Supertrend'})`;
  else{const pp=Math.round(R.p*100),ent=R.p>=R.thr,pr=!ent&&R.p>=R.thrP;t=`🧠 IA ${nm} (${R.mtf}): ${R.d>0?'LONG':'SHORT'} · puntaje ${pp} % (entra desde ${Math.round(R.thr*100)} %) → ${ent?'ENTRARÍA':pr?'solo en práctica':'no entraría'}`;
    if(ent||pr){const x0=X(candles.length-1)??paneW-160,y=Y(R.c),ys=Y(R.stop);if(y!=null)line(x0,y,'rgba(140,158,255,.9)',[2,3]);if(ys!=null){line(x0,ys,'rgba(239,69,74,.6)',[2,3]);tag(x0+4,ys,'stop '+fp(R.stop,symbol),'#ef454a');}
      R.tps.forEach((v,q)=>{const yt=Y(v);if(yt!=null){line(x0,yt,'rgba(32,178,108,.6)',[2,3]);tag(x0+4,yt,`obj ${q+1} `+fp(v,symbol),'#20b26c');}});}}
  ctx.textAlign='left';ctx.font='600 11px system-ui,sans-serif';ctx.fillStyle='#8c9eff';hdrTxt(ctx,t,10,40);
  ctx.fillStyle='rgba(200,200,200,.7)';ctx.font='11px system-ui,sans-serif';hdrTxt(ctx,n?`IA en ${symbol.replace('USDT','')} (${nm}): ganó ${win} de ${n} cerradas · ✓/✗ en el gráfico · fija hasta que cierra la vela`:`IA en ${symbol.replace('USDT','')} (${nm}): todavía sin operaciones cerradas · fija hasta que cierra la vela`,10,56);
  ctx.restore();}
function drawEsc(ctx,from,to,X,Y,paneW){const E=C.esc;if(!E)return;const n=candles.length,x0=Math.max(0,Math.min(paneW-150,(X(n-2)??paneW-150)));
  ctx.font='600 11px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='right';
  for(const [L,col,rgb] of [[E.up,'#20b26c','32,178,108'],[E.dn,'#ef454a','239,69,74']])L.forEach((z,k)=>{const y=Y(z.v);if(y==null)return;const al=.35+.65*z.p/100;
    ctx.strokeStyle=`rgba(${rgb},${al})`;ctx.lineWidth=z.p===50?2:1.2;ctx.setLineDash(z.p===50?[]:[5,4]);ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(paneW-4,y);ctx.stroke();ctx.setLineDash([]);
    const t=`${z.p} % · ${fp(z.v,symbol)}`,tw=ctx.measureText(t).width+10;ctx.fillStyle='rgba(0,0,0,.72)';ctx.fillRect(paneW-6-tw,y-8,tw,16);ctx.fillStyle=col;ctx.fillText(t,paneW-10,y);});
  ctx.textAlign='left';ctx.fillStyle='rgba(200,200,200,.75)';ctx.font='11px system-ui,sans-serif';hdrTxt(ctx,`Escalones desde el cierre ${fp(E.c,symbol)} · fijos hasta que cierre esta vela · próximas ${ESC_H} velas (${E.n} casos)`,10,24);}
function drawDiv(ctx,from,to,X,Y){const D=C.div;if(!D)return;ctx.lineWidth=2;ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='center';
  D.forEach(v=>{if(v.i1<from||v.i0>to)return;const x0=X(v.i0),x1=X(v.i1);if(x0==null||x1==null)return;const y0=Y(v.p0),y1=Y(v.p1),col=v.d>0?'#20b26c':'#ef454a';
    ctx.strokeStyle=col;ctx.setLineDash([5,3]);ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle=col;ctx.textBaseline=v.d>0?'top':'bottom';ctx.fillText(v.d>0?'div ▲':'div ▼',x1,y1+(v.d>0?6:-6));});}
function drawFig(ctx,from,to,X,Y,paneW){const V=figList().filter(f=>f.i1>=from-5&&f.i0<=to),L=[],PL=[];
  for(let k=V.length-1;k>=0&&L.length<4;k--){const f=V[k];if(L.some(g=>Math.min(g.i1,f.i1)-Math.max(g.i0,f.i0)>.3*Math.min(g.i1-g.i0,f.i1-f.i0)))continue;L.unshift(f);} // las más nuevas, sin encimarse
  for(const f of L){const x0=X(f.i0),x1=X(f.i1),y0=Y(f.hi),y1=Y(f.lo);if(x0==null||x1==null||y0==null||y1==null)continue;
    ctx.save();ctx.strokeStyle='#ffd600';ctx.lineWidth=1.5;ctx.fillStyle='rgba(255,214,0,.07)';if(!f.conf)ctx.setLineDash([5,4]);
    ctx.fillRect(x0,y0,x1-x0,y1-y0);ctx.strokeRect(x0,y0,x1-x0,y1-y0);ctx.setLineDash([]);
    const tx=(f.dir>0?'▲ sube':f.dir<0?'▼ cae':'▬ se mantiene'),col=f.dir>0?'#20b26c':f.dir<0?'#ef454a':'#b0bec5',lb=`${f.nombre}${f.conf?'':' · formándose'}`;
    ctx.font='600 11px system-ui,sans-serif';const w1=ctx.measureText(lb+'  ').width,w2=ctx.measureText(tx).width,bx=Math.max(2,Math.min(paneW-w1-w2-14,x0)),bw=w1+w2+10;let by=Math.max(2,y0-20);
    /* octubre 2026: si el cartel se pisa con el de otra figura, se corre hacia abajo (o hacia arriba) */
    for(let q=0;q<6&&PL.some(r=>bx<r[0]+r[2]&&bx+bw>r[0]&&by<r[1]+r[3]+2&&by+17>r[1]-2);q++)by=q<3?by+19:Math.max(2,y0-20)-19*(q-2);PL.push([bx,by,bw,17]);
    ctx.fillStyle='rgba(20,22,28,.9)';ctx.fillRect(bx,by,w1+w2+10,17);ctx.strokeStyle='#ffd600';ctx.lineWidth=1;ctx.strokeRect(bx,by,w1+w2+10,17);
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#ffd600';ctx.fillText(lb,bx+5,by+9);ctx.fillStyle=col;ctx.fillText(tx,bx+5+w1,by+9);
    if(f.conf&&f.obj!=null){const yo=Y(f.obj),xe=X(f.i1+12);if(yo!=null&&xe!=null){ctx.strokeStyle=col;ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x1,yo);ctx.lineTo(Math.min(xe,paneW),yo);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=col;ctx.font='10px system-ui,sans-serif';ctx.fillText('objetivo '+fp(f.obj),x1+3,yo-7);}}
    ctx.restore();}}
/* arrastrar las líneas que separan los paneles (dedo o mouse) */
var PDRAG=null;
(function(){const el=$('chart');if(!el)return;let lastTap=0;
  const geo=()=>{const r=el.getBoundingClientRect(),ph=r.height-chart.timeScale().height();return {r,ph,G:paneG()};};
  const near=(cy)=>{const {r,ph,G}=geo();const y=cy-r.top;for(let n=0;n<G.os.length;n++){if(Math.abs(y-ph*G.top[n])<=12)return {n,ph,G,r};}return null;};
  const down=e=>{const pt=e.touches?e.touches[0]:e;const h=near(pt.clientY);if(!h)return;
    const now=Date.now();if(now-lastTap<350){PSZ={};try{localStorage.removeItem('cv_psz');}catch(_){}layout();try{ovReq();}catch(_){}lastTap=0;e.stopPropagation();e.preventDefault();return;}lastTap=now;
    PDRAG={n:h.n,ph:h.ph,r:h.r,G:h.G};e.stopPropagation();e.preventDefault();};
  const move=e=>{if(!PDRAG){if(!e.touches){const h=near(e.clientY);el.style.cursor=h?'row-resize':'';}return;}const pt=e.touches?e.touches[0]:e;
    const {n,ph,r,G}=PDRAG,f=Math.max(0,Math.min(1,(pt.clientY-r.top)/ph)),MIN=.05,h=G.h.slice();
    if(n===0){/* línea entre el gráfico principal y el primer panel: cambia el primer panel (y el principal) */const end=G.top[0]+h[0];h[0]=end-Math.max(.2,Math.min(end-MIN,f));}
    else{const a=G.top[n-1],b=G.top[n]+h[n],x=Math.max(a+MIN,Math.min(b-MIN,f));h[n-1]=x-a;h[n]=b-x;}
    G.os.forEach((k,i)=>PSZ[k]=+h[i].toFixed(4));PDRAG.G=Object.assign({},G,{h,top:(()=>{const t=[];let y=1-h.reduce((s2,x)=>s2+x,0);for(const x of h){t.push(y);y+=x;}return t;})()});
    layout();try{ovReq();}catch(_){}e.stopPropagation();e.preventDefault();};
  const up=()=>{if(!PDRAG)return;PDRAG=null;try{localStorage.setItem('cv_psz',JSON.stringify(PSZ));}catch(_){}try{ovReq();}catch(_){}};
  el.addEventListener('mousedown',down,true);el.addEventListener('touchstart',down,{capture:true,passive:false});
  window.addEventListener('mousemove',move,true);window.addEventListener('touchmove',move,{capture:true,passive:false});
  window.addEventListener('mouseup',up,true);window.addEventListener('touchend',up,true);window.addEventListener('touchcancel',up,true);})();
/* franja por mes abajo del gráfico (diciembre 2026): verde si ese mes suele subir, roja si suele bajar, gris si no tiene tendencia clara; más marcada si es fuerte (▲▲ / ▼▼).
   Usa la historia propia de la moneda o acción que estás mirando si tiene 3 años o más; si no, BTC (cripto) o S&P 500 (acciones y Bybit). Solo de 4h a semanal. */
var MESG=[];
/* tocar la franja de un mes muestra qué significa su color (diciembre 2026) */
function mesTip(ev){const el=chartEl,r=el.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top;if(!MESG.length||y<MESG.yb-22||y>MESG.yb+12)return false;
  const g=MESG.find(o=>x>=o.x0&&x<=o.x1);if(!g)return false;const x2=mesStatsChart()[g.m],fp1=v=>(v>0?'+':'')+v.toFixed(1).replace('.',',')+' %',nm=mesCurD()?(mesAccKey()||symbol.replace('USDT','')):(mode==='a'||isBy(symbol)?'S&P 500':'BTC');
  const real=x2.L.find(o=>o.y===g.y);let t=$('mesTipEl');if(!t){t=document.createElement('div');t.id='mesTipEl';t.className='mes-tip';el.parentElement.appendChild(t);t.addEventListener('click',()=>t.hidden=true);}
  t.innerHTML=`<b>${MES_N[g.m]} ${mesEmo(x2)} ${mesTxt(x2)}</b><br>En ${nm} subió ${x2.up} de ${x2.n} años (${Math.round(x2.pc*100)} %; un mes normal sube el ${Math.round(x2.base*100)} %) · mediana ${fp1(x2.med)}`+(real?`<br>Este ${MES_N[g.m].toLowerCase()} de ${g.y}: <b style="color:${real.r>0?'#20b26c':'#ef454a'}">${fp1(real.r)}</b>`:'')+
    `<br><span class="mut">${x2.f?'▲▲ / ▼▼ = suele: la diferencia con un mes normal es clara.':x2.cl==='b'?'Gris = sin tendencia: se comporta como un mes cualquiera.':'▲ / ▼ = tiende: hay diferencia, pero puede ser casualidad.'} Pesa más "suele" que "tiende".</span>`;
  t.hidden=false;const pr=el.parentElement.getBoundingClientRect();t.style.left=Math.max(4,Math.min(ev.clientX-pr.left-120,pr.width-250))+'px';t.style.top=Math.max(4,ev.clientY-pr.top-120)+'px';clearTimeout(t._t);t._t=setTimeout(()=>t.hidden=true,7000);return true;}
function drawMesFondo(ctx,X,from,to,paneW,mainH){if(typeof mesStats!=='function'||!['4h','8h','12h','1d','1w'].includes(tf))return;
  const S=mesStatsChart(),N=['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'],G=[];
  for(let i=Math.max(0,from);i<to&&i<candles.length;i++){const d=new Date(candles[i].time*1000),k=d.getUTCFullYear()*12+d.getUTCMonth();const g=G[G.length-1];if(g&&g.k===k)g.b=i;else G.push({k,m:d.getUTCMonth(),a:i,b:i});}
  const bw=Math.abs((X(1)??0)-(X(0)??0))||4,yb=mainH-30;MESG.length=0;MESG.yb=yb;
  ctx.font='700 10px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  for(const g of G){const xa=X(g.a),xb=X(g.b);if(xa==null||xb==null)continue;const x0=xa-bw/2,x1=xb+bw/2;MESG.push({x0,x1,m:g.m,y:Math.floor(g.k/12)});const cl=S[g.m].cl,col=cl==='v'?'32,178,108':cl==='r'?'239,69,74':'200,200,200';
    const fu=S[g.m].f;ctx.fillStyle=`rgba(${col},${cl==='b'?.25:fu?.9:.5})`;ctx.fillRect(x0+1,yb,Math.max(1,x1-x0-2),fu?7:5);
    if(x1-x0>30){ctx.fillStyle=`rgba(${col},${cl==='b'?.5:fu?.95:.7})`;ctx.fillText(N[g.m]+(cl==='v'?(fu?' ▲▲':' ▲'):cl==='r'?(fu?' ▼▼':' ▼'):''),(Math.max(x0,0)+Math.min(x1,paneW))/2,yb-9);}}}
function drawInd(ctx,w,h){
  if(!active.size||!candles.length) return;
  const ts=chart.timeScale(),paneH=h-ts.height(),paneW=w-series.priceScale().width();
  const PG=paneG(),os=PG.os,block=PG.block,mainH=paneH*(1-block);
  const r=ts.getVisibleLogicalRange();if(!r)return;
  const from=Math.max(0,Math.floor(r.from)-2),to=Math.min(candles.length+26,Math.ceil(r.to)+2);
  const X=i=>ts.logicalToCoordinate(i),Y=p=>series.priceToCoordinate(p);
  const poly=(arr,color,lw=1.5,dash)=>{ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.setLineDash(dash||[]);let on=false;
    for(let i=from;i<to&&i<arr.length;i++){const v=arr[i];if(v==null){on=false;continue;}const x=X(i),y=Y(v);if(x==null||y==null)continue;on?ctx.lineTo(x,y):ctx.moveTo(x,y);on=true;}
    ctx.stroke();ctx.setLineDash([]);};
  const polyS=(arr,st,lw=1.6,dash,a=1)=>{if(!st)return;ctx.lineWidth=lw;ctx.setLineDash(dash||[]);for(let i=Math.max(from,1);i<to&&i<arr.length;i++){const v=arr[i],p=arr[i-1];if(v==null||p==null)continue;
      const x1=X(i-1),x2=X(i),y1=Y(p),y2=Y(v);if(x1==null||x2==null||y1==null||y2==null)continue;ctx.strokeStyle=semA(st[Math.min(i,st.length-1)],a);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}ctx.setLineDash([]);};
  const SM=SEMF?SEMS:null;
  const band=(A,B,colA,colB)=>{for(let i=from;i<to-1&&i+1<A.length;i++){if(A[i]==null||B[i]==null||A[i+1]==null||B[i+1]==null)continue;
    const x1=X(i),x2=X(i+1);if(x1==null||x2==null)continue;ctx.fillStyle=A[i]>=B[i]?colA:colB;ctx.beginPath();
    ctx.moveTo(x1,Y(A[i]));ctx.lineTo(x2,Y(A[i+1]));ctx.lineTo(x2,Y(B[i+1]));ctx.lineTo(x1,Y(B[i]));ctx.closePath();ctx.fill();}};

  if(mode!=='a'&&active.has('liq')&&liqDirty&&performance.now()-liqLast>1500)computeLiq();
  ctx.save();ctx.beginPath();ctx.rect(0,0,paneW,mainH);ctx.clip();
  try{drawMesFondo(ctx,X,from,to,paneW,mainH);}catch(e){}
  if(active.has('liq'))(mode==='a'?drawStkLiq:drawLiq)(ctx,{paneW,mainH,X,Y,from,to:Math.min(candles.length-1,Math.ceil(r.to)+2),dpr:devicePixelRatio||1});

  if(SM&&active.has('ichimoku')&&C.ichi){const I=C.ichi;band(I.a,I.b,'rgba(138,144,156,.10)','rgba(138,144,156,.10)');polyS(I.t,SM.ichimoku,1.4);polyS(I.k,SM.ichimoku,1.4,[4,3]);}
  else if(active.has('ichimoku')&&C.ichi){const I=C.ichi;
    const iP=mode==='p',U=CU.ichimoku,ca=iP?U.c[2]:'#20b26c',cb=iP?U.c[3]:'#ef454a',iw=iP?U.w:1.2;band(I.a,I.b,hexA(ca,.13),hexA(cb,.13));
    poly(I.a,hexA(ca,.6),1);poly(I.b,hexA(cb,.6),1);
    poly(I.t,iP?U.c[0]:'#2196f3',iw);poly(I.k,iP?U.c[1]:'#c2185b',iw);}
  if(SM&&active.has('bollinger')&&C.bb){polyS(C.bb.u,SM.bollinger,1.3);polyS(C.bb.l,SM.bollinger,1.3);polyS(C.bb.m,SM.bollinger,1,[4,4],.6);}
  else if(active.has('bollinger')&&C.bb){const [bc,bw]=sty('bollinger',0,'#42a5f5',1);band(C.bb.u,C.bb.l,hexA(bc,.05),hexA(bc,.05));
    poly(C.bb.u,hexA(bc,.8),bw);poly(C.bb.l,hexA(bc,.8),bw);poly(C.bb.m,hexA(bc,.6),bw,[4,4]);}
  if(SM&&active.has('vwap')&&C.vwap){const V=C.vwap;polyS(V.u1,SM.vwap,1,null,.6);polyS(V.l1,SM.vwap,1,null,.6);polyS(V.v,SM.vwap,2);}
  else if(active.has('vwap')&&C.vwap){const V=C.vwap,[vc,vw]=sty('vwap',0,'#ff9f43',2);band(V.u1,V.l1,hexA(vc,.06),hexA(vc,.06));poly(V.u2,hexA(vc,.35),1,[3,4]);poly(V.l2,hexA(vc,.35),1,[3,4]);poly(V.u1,hexA(vc,.55),1);poly(V.l1,hexA(vc,.55),1);poly(V.v,vc,vw);}
  if(SM&&active.has('ema')&&C.ema){polyS(C.ema.f,SM.ema,1.6);polyS(C.ema.s,SM.ema,1.6,[5,3]);if(C.ema.t)polyS(C.ema.t,SM.ema,2.2,[1,3]);}
  else if(active.has('ema')&&C.ema){poly(C.ema.f,...sty('ema',0,'#4dd0e1',1.6));poly(C.ema.s,...sty('ema',1,'#ab47bc',1.6));if(C.ema.t)poly(C.ema.t,...sty('ema',2,'#ffb74d',2));}
  if(active.has('canal')&&C.canal)drawCanal(ctx,X,Y,from,to);
  if(active.has('trend')&&C.trend)drawTrend(ctx,X,Y,from,to);
  if(active.has('psar')&&C.psar){const {ps,dir}=C.psar;const cu=SM?SEM_C[1]:'#20b26c',cd=SM?SEM_C[-1]:'#ef454a';
    const xa=X(Math.max(from,2)),xb=X(Math.max(from,2)+1),rr=xa!=null&&xb!=null?Math.max(1,Math.min(2.2,Math.abs(xb-xa)*.38)):2.2; // con mucho zoom afuera los puntos se achican para no pegarse
    for(let i=Math.max(from,2);i<to&&i<ps.length;i++){if(ps[i]==null)continue;const x=X(i),y=Y(ps[i]);if(x==null||y==null)continue;
      const fl=dir[i]!==dir[i-1];ctx.fillStyle=dir[i]===1?cu:cd;ctx.beginPath();ctx.arc(x,y,fl?Math.max(3,rr*1.6):rr,0,7);ctx.fill();}}
  if(active.has('supertrend')&&C.st){const {st,dir}=C.st;let [su,sW]=sty('supertrend',0,'#20b26c',2),[sd]=sty('supertrend',1,'#ef454a',2);if(SM){su=SEM_C[1];sd=SEM_C[-1];}ctx.lineWidth=sW;
    for(let i=Math.max(from,1);i<to&&i<st.length;i++){if(st[i]==null||st[i-1]==null||dir[i]!==dir[i-1])continue;
      const x1=X(i-1),x2=X(i);if(x1==null||x2==null)continue;ctx.strokeStyle=dir[i]===1?su:sd;
      ctx.beginPath();ctx.moveTo(x1,Y(st[i-1]));ctx.lineTo(x2,Y(st[i]));ctx.stroke();
      if(i>1&&dir[i-1]!==dir[i-2]){ctx.fillStyle=dir[i]===1?su:sd;ctx.beginPath();ctx.arc(x1,Y(st[i-1]),3.5,0,7);ctx.fill();}}}

  // rango de velas visibles reales
  const v0=Math.max(0,Math.floor(r.from)),v1=Math.min(candles.length-1,Math.ceil(r.to));
  if(v1-v0>5){
    let hi=-Infinity,lo=Infinity,hiI=v0,loI=v0;
    for(let i=v0;i<=v1;i++){if(candles[i].high>hi){hi=candles[i].high;hiI=i;}if(candles[i].low<lo){lo=candles[i].low;loI=i;}}

    if(active.has('vprofile')){
      const N=48,rows=Array.from({length:N},()=>({u:0,d:0})),step=(hi-lo)/N||1;
      for(let i=v0;i<=v1;i++){const b=candles[i],a=Math.max(0,Math.floor((b.low-lo)/step)),z=Math.min(N-1,Math.floor((b.high-lo)/step)),part=b.v/(z-a+1);
        for(let j=a;j<=z;j++)b.close>=b.open?rows[j].u+=part:rows[j].d+=part;}
      const tot=rows.map(x=>x.u+x.d),max=Math.max(...tot),poc=tot.indexOf(max),sum=tot.reduce((a,b)=>a+b,0);
      let va=new Set([poc]),acc=tot[poc],lo_=poc,hi_=poc;
      while(acc<sum*.7&&(lo_>0||hi_<N-1)){const dn=lo_>0?tot[lo_-1]:-1,up=hi_<N-1?tot[hi_+1]:-1;if(up>=dn){hi_++;acc+=up;va.add(hi_);}else{lo_--;acc+=dn;va.add(lo_);}}
      const W=paneW*.22,vpL=active.has('liq');
      rows.forEach((x,j)=>{const y1=Y(lo+(j+1)*step),y2=Y(lo+j*step);if(y1==null||y2==null)return;const hh=Math.max(1,y2-y1-1),wu=W*x.u/max,wd=W*x.d/max,a=va.has(j)?.45:.2;
        ctx.fillStyle=`rgba(38,166,154,${a})`;vpL?ctx.fillRect(0,y1,wu,hh):ctx.fillRect(paneW-wu,y1,wu,hh);ctx.fillStyle=`rgba(239,83,80,${a})`;vpL?ctx.fillRect(wu,y1,wd,hh):ctx.fillRect(paneW-wu-wd,y1,wd,hh);});
      lastPOC=lo+(poc+.5)*step;const py=Y(lastPOC);
      ctx.strokeStyle='#ff9800';ctx.lineWidth=1;ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(0,py);ctx.lineTo(paneW,py);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle='#ff9800';ctx.font='600 11px system-ui,sans-serif';ctx.textAlign=vpL?'left':'right';ctx.textBaseline='bottom';ctx.fillText('POC '+fp(lastPOC),vpL?4:paneW*(active.has('liq')?1-PROF:1)-4,py-2);
    }
    if(active.has('sop'))drawSop(ctx,X,Y,paneW);
    if(active.has('fig'))drawFig(ctx,from,to,X,Y,paneW);
    if(active.has('smc'))drawSMC(ctx,from,to,X,Y,paneW);
    if(active.has('div'))drawDiv(ctx,from,to,X,Y);
    if(active.has('cap'))drawCap(ctx,from,to,X,Y,paneW);
    if(active.has('esc'))drawEsc(ctx,from,to,X,Y,paneW);
    if(active.has('iav'))try{drawIav(ctx,from,to,X,Y,paneW);}catch(e){}
    if(active.has('fib')){
      const up=loI<hiI,LV=[[0,'#9e9e9e'],[.236,'#ef454a'],[.382,'#ff9800'],[.5,'#4caf50'],[.618,'#e040fb'],[.786,'#29b6f6'],[1,'#9e9e9e']];
      lastFib={up,hi,lo};const x0=X(Math.min(hiI,loI));
      ctx.font='11px system-ui,sans-serif';ctx.textAlign='right';ctx.textBaseline='bottom';const fx=paneW-(active.has('liq')?paneW*PROF:active.has('vprofile')?paneW*.22:0)-6;
      LV.forEach(([l,col])=>{const p=up?hi-(hi-lo)*l:lo+(hi-lo)*l,y=Y(p);if(y==null)return;
        ctx.strokeStyle=col;ctx.globalAlpha=l===.618?.95:.6;ctx.lineWidth=l===.618?1.5:1;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(paneW,y);ctx.stroke();
        ctx.fillStyle=col;ctx.fillText(`${l} (${fp(p)})`,fx,y-1);ctx.globalAlpha=1;});
    }
    try{hdrFlush(ctx);}catch(e){HDRQ=[];}
  }
  ctx.restore();

  // paneles inferiores: separadores y etiquetas
  const i=candles.length-1;
  /* zonas roja y verde del RSI (franjas) */
  if(os.includes('rsi')&&C.rsiZ&&OS.rsi&&OS.rsi.rsi){const se=OS.rsi.rsi,n=os.indexOf('rsi'),top=paneH*PG.top[n],bot=top+paneH*PG.h[n],Z=C.rsiZ;
    const yy=v=>{const y=se.priceToCoordinate(v);return y==null?null:Math.max(top,Math.min(bot,y));};const y100=yy(100),yhi=yy(Z.hi),ylo=yy(Z.lo),y0=yy(0);
    if(y100!=null&&yhi!=null){ctx.fillStyle='rgba(239,69,74,.2)';ctx.fillRect(0,y100,paneW,yhi-y100);ctx.strokeStyle='rgba(239,69,74,.75)';ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(0,yhi);ctx.lineTo(paneW,yhi);ctx.stroke();}
    if(ylo!=null&&y0!=null){ctx.fillStyle='rgba(32,178,108,.2)';ctx.fillRect(0,ylo,paneW,y0-ylo);ctx.strokeStyle='rgba(32,178,108,.75)';ctx.beginPath();ctx.moveTo(0,ylo);ctx.lineTo(paneW,ylo);ctx.stroke();}ctx.setLineDash([]);}
  os.forEach((k,n)=>{const y=paneH*PG.top[n];
    ctx.strokeStyle=PDRAG&&PDRAG.n===n?'#f0b90b':'#3a4254';ctx.lineWidth=PDRAG&&PDRAG.n===n?2:1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();
    /* agarradera para arrastrar */ctx.fillStyle=PDRAG&&PDRAG.n===n?'#f0b90b':'#4a5366';const gx=paneW/2;ctx.fillRect(gx-14,y-2,28,4);
    let txt=IND[k].name;
    if(k==='rsi'&&C.rsi){txt+='  '+(C.rsi[i]??0).toFixed(1);const Z=C.rsiZ;if(Z)txt+=`  · 🔴 >${Z.hi}: al salir bajó ${Z.r??'—'} %${Z.rn?` (${Z.rn})`:''} · 🟢 <${Z.lo}: al salir subió ${Z.g??'—'} %${Z.gn?` (${Z.gn})`:''}`;}
    if(k==='macd'&&C.macd)txt+=`  ${(C.macd.macd[i]??0).toPrecision(4)} / señal ${(C.macd.sig[i]??0).toPrecision(4)}`;
    if(k==='kon'&&C.kon)txt+=`  azul ${(C.kon.marron[i]??0).toFixed(1)}  roja ${(C.kon.media[i]??0).toFixed(1)}  · manos fuertes ${(C.kon.azul[i]??0)>=0?'compran':'venden'}`;
    if(k==='stochrsi'&&C.srsi)txt+=`  K ${(C.srsi.k[i]??0).toFixed(1)}  D ${(C.srsi.d[i]??0).toFixed(1)}`;
    if(k==='cvd'&&C.cvd)txt+=`  ${fnum(C.cvd[i]??0)} ${symbol.replace('USDT','')}`;
    if(k==='adx'&&C.adx)txt+=`  ADX ${(C.adx.adx[i]??0).toFixed(1)}  +DI ${(C.adx.pdi[i]??0).toFixed(1)}  −DI ${(C.adx.mdi[i]??0).toFixed(1)}`;
    ctx.font='12px system-ui,sans-serif';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle=IND[k].color;ctx.fillText(txt,10,y+5);});
  /* octubre 2026: la escala de precios del gráfico principal seguía hacia abajo por los paneles (RSI, MACD, ADX, CVD) con precios que no tienen
     nada que ver. Se tapa esa parte y cada panel muestra su propio valor actual y sus niveles de referencia (RSI 70/30, Stoch 80/20, ADX 25) */
  if(os.length){const yT=paneH*(1-block),aw=w-paneW;if(aw>8){ctx.fillStyle='#000000';ctx.fillRect(paneW+1,yT,aw,paneH-yT);ctx.strokeStyle='#26262b';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(paneW+.5,yT);ctx.lineTo(paneW+.5,paneH);ctx.stroke();
    const S={rsi:[OS.rsi.rsi,C.rsi&&C.rsi[i],'#b388ff',C.rsiZ?[C.rsiZ.hi,C.rsiZ.lo]:[70,30]],stochrsi:[OS.stochrsi.k,C.srsi&&C.srsi.k[i],'#26c6da',[80,20]],macd:[OS.macd.macd,C.macd&&C.macd.macd[i],'#1a6bff',[]],
      kon:[OS.kon.marron,C.kon&&C.kon.marron[i],'#1a6bff',[]],adx:[OS.adx.adx,C.adx&&C.adx.adx[i],'#e0e0e0',[25]],cvd:[OS.cvd.cvd,C.cvd&&C.cvd[i],'#ffd166',[]]};
    ctx.font='11px system-ui,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
    os.forEach((k,n)=>{const s=S[k];if(!s)return;const [se,v,col,refs]=s,top=paneH*PG.top[n],bot=top+paneH*PG.h[n];
      for(const r of refs){const y=se.priceToCoordinate(r);if(y!=null&&y>top+4&&y<bot-4){ctx.fillStyle='#6e7687';ctx.fillText(String(r),paneW+6,y);}}
      if(v!=null&&isFinite(v)){let y=se.priceToCoordinate(v);if(y!=null){y=Math.max(top+9,Math.min(bot-9,y));const t=k==='cvd'?fnum(v):k==='macd'?(+v).toPrecision(3):(+v).toFixed(1);
        ctx.fillStyle=col;ctx.fillRect(paneW+1,y-8,aw-1,16);ctx.fillStyle=k==='adx'||k==='cvd'?'#000000':'#fff';ctx.fillText(t,paneW+5,y);}}});}}
}

/* =====================================================================
   MAPA DE LIQUIDACIONES
   Estima dónde están acumuladas las posiciones apalancadas (long y short)
   y en qué precio se liquidarían. Modelo:
   - Interés abierto (OI) histórico de Binance Futures: cuando sube, se abren
     posiciones nuevas en el precio de esa vela; cuando baja, se cierran.
   - El OI se escala al total del mercado con el OI actual de
     Binance + Bybit + OKX + BingX.
   - Reparto long/short según el volumen comprador/vendedor (taker) de la vela.
   - Apalancamientos 5x, 10x, 25x, 50x y 100x con margen de mantenimiento 0,5 %.
   - Cuando el precio toca un nivel, esas posiciones se liquidan y la zona
     desaparece (igual que en los mapas de calor profesionales).
   - Liquidaciones reales en vivo: Binance y Bybit (burbujas en el gráfico).
   ===================================================================== */
const FAPI='https://fapi.binance.com';
const OI_PERIOD={'1m':'5m','3m':'5m','5m':'5m','15m':'15m','30m':'30m','1h':'1h','2h':'2h','4h':'4h','8h':'6h','12h':'12h','1d':'1d','1w':'1d','1M':'1d'};
const TF_MS={'1m':6e4,'3m':18e4,'5m':3e5,'15m':9e5,'30m':18e5,'1h':36e5,'2h':72e5,'4h':144e5,'8h':288e5,'12h':432e5,'1d':864e5,'1w':6048e5,'1M':2592e6};
const BIN_STEP={'1m':.0008,'3m':.001,'5m':.0012,'15m':.0015,'30m':.002,'1h':.0025,'2h':.003,'4h':.0035,'8h':.0045,'12h':.005,'1d':.006,'1w':.01,'1M':.015};
const LEV=[[100,.10],[50,.15],[25,.25],[10,.30],[5,.20]];
const MMR=.005;
let FUT=null, LIQ=null, liqDirty=true, liqLast=0, liqVer=0, liqEvents=[], liqWs=[], futTimer=null, hover=null;
let liqOpts={side:'both',sens:55,view:'zones'};
try{Object.assign(liqOpts,JSON.parse(localStorage.getItem('cv_liqopts')||'{}'))}catch(e){}
const saveLiqOpts=()=>{try{localStorage.setItem('cv_liqopts',JSON.stringify(liqOpts))}catch(e){}};

const getJ0=async(u,ms=9000)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);return await datosDec(await r.json());}finally{clearTimeout(t);}};
/* diciembre 2026: varias partes de la página pedían las mismas velas al mismo tiempo (por ejemplo BTC 4 h y diario, dos veces al abrir).
   Ahora un pedido igual de velas dentro de 15 s reusa el mismo (cada parte recibe su propia copia, así nadie le cambia los datos a otra) */
const GJC=new Map();
const getJ=(u,ms=9000)=>{if(!/\/klines\?/.test(u))return getJ0(u,ms);const now=Date.now();
  for(const [k,v] of GJC)if(now-v.t>15e3)GJC.delete(k);
  let e=GJC.get(u);if(!e){e={t:now,p:getJ0(u,ms)};GJC.set(u,e);e.p.catch(()=>GJC.delete(u));}
  return e.p.then(d=>structuredClone(d));};
/* DATOS CIFRADOS (noviembre 2026): el repositorio es público, así que las señales, la bitácora, el historial, la IA y las planillas
   se suben cifradas (AES-256-GCM). La clave está en Firebase (privado/datos) y solo la pueden leer las cuentas con suscripción activa
   y el dueño. Los archivos sin cifrar se siguen leyendo igual (durante el cambio conviven las dos formas). */
var DKEY=null,DKEYP=null,DKEYERR=null;
const b64u8=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function datosKey(){if(DKEY)return DKEY;if(DKEYP)return DKEYP;
  DKEYP=(async()=>{for(let k=0;k<80&&!(fbUser&&fbDb&&(SUBOK||isAdmin()));k++)await new Promise(z=>setTimeout(z,250));
    if(!fbUser||!fbDb)throw new Error('sin sesión');const d=await fbDb.collection('privado').doc('datos').get();const k64=d.exists&&d.data().k;if(!k64)throw new Error('falta la clave');
    DKEY=await crypto.subtle.importKey('raw',b64u8(k64),'AES-GCM',false,['decrypt']);DKEYERR=null;return DKEY;})();
  try{return await DKEYP;}catch(e){DKEYP=null;DKEYERR=e.message;datosAviso();throw e;}}
async function datosDec(j){if(!j||j.cl_enc!==1)return j;const key=await datosKey();let buf=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u8(j.iv)},key,b64u8(j.d));
  if(j.z)buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return JSON.parse(new TextDecoder().decode(buf));}
const fetchJD=async(u,o)=>datosDec(await (await fetch(u,o)).json());
function datosAviso(){if(document.getElementById('dkAv')||!document.body)return;const d=document.createElement('div');d.id='dkAv';d.className='dk-av';
  d.innerHTML=(fbUser?'🔒 Las señales y los datos de los bots son para cuentas con suscripción activa.':'🔒 Entrá con tu cuenta para ver las señales y los datos de los bots.')+' <button type="button">✕</button>';d.querySelector('button').onclick=()=>d.remove();document.body.appendChild(d);}
const safe=p=>p.then(v=>v,()=>null);
const clamp=(x,a=-1,b=1)=>Math.max(a,Math.min(b,x));
const fusd=v=>'$'+fv(v);

async function resolveFutSym(sym){
  const base=sym.replace(/USDT$/,'');
  for(const [fs,mult] of [[sym,1],['1000'+base+'USDT',1000],['1000000'+base+'USDT',1e6]]){
    const r=await safe(getJ(`${FAPI}/fapi/v1/premiumIndex?symbol=${fs}`));
    if(r&&r.symbol) return {fs,mult,base,fund:+r.lastFundingRate};
  }
  return null;
}
async function oiSnapshots(f){
  const {fs,mult,base}=f;
  const [bn,by,ok,bx]=await Promise.all([
    safe(getJ(`${FAPI}/fapi/v1/openInterest?symbol=${fs}`)),
    safe(getJ(`https://api.bybit.com/v5/market/tickers?category=linear&symbol=${fs}`)),
    safe(getJ(`https://www.okx.com/api/v5/public/open-interest?instType=SWAP&instId=${base}-USDT-SWAP`)),
    window.BX_OFF?null:safe(getJ(`https://open-api.bingx.com/openApi/swap/v2/quote/openInterest?symbol=${base}-USDT`)).then(r=>{if(!r)window.BX_OFF=true;return r;})
  ]);
  const s={};
  if(bn&&bn.openInterest) s.Binance={u:+bn.openInterest,m:mult};
  const byt=by&&by.result&&by.result.list&&by.result.list[0];
  if(byt&&byt.openInterest){s.Bybit={u:+byt.openInterest,m:mult};s.BybitFund=+byt.fundingRate;}
  const okd=ok&&ok.data&&ok.data[0];
  if(okd) s.OKX=okd.oiUsd?{usd:+okd.oiUsd}:{u:+okd.oiCcy,m:1};
  const bxd=bx&&bx.data;
  if(bxd&&bxd.openInterest) s.BingX={usd:+bxd.openInterest};
  return s;
}
function snapUSD(s,price){
  const out={};
  for(const ex of ['Binance','Bybit','OKX','BingX']){const x=s[ex];if(!x)continue;out[ex]=x.usd!=null?x.usd:x.u*x.m*price;}
  // BingX a veces devuelve unidades en vez de USDT: corrección si el valor es absurdo
  if(out.BingX!=null&&out.Binance&&out.BingX<out.Binance*.001) out.BingX*=price*(FUT?.mult||1);
  return out;
}

async function loadFutures(){
  const sym=symbol,t=tf;
  clearInterval(futTimer);closeLiqWs();
  /* acciones de Bybit (diciembre 2026): financiamiento, interés abierto e índice de cuentas long/short salen de la API de Bybit */
  if(isBy(sym)){LIQ=null;liqEvents=[];liqDirty=true;hmKey='';const raw=byRaw(sym);FUT={fs:raw,mult:1,base:raw.replace(/USDT$/,''),by:true,oi:[],snap:{},top:null,glob:null,taker:null};
    await byRefresh(sym,t);futTimer=setInterval(()=>byRefresh(sym,t),60000);return;}
  FUT=null;LIQ=null;liqEvents=[];liqDirty=true;hmKey='';
  const f=await resolveFutSym(sym);
  if(sym!==symbol||t!==tf) return;
  if(!f){FUT={none:true};renderLegend();return;}
  FUT={...f,oi:[],snap:{},top:null,glob:null,taker:null};
  await refreshFutures(sym,t,true);
  if(sym!==symbol||t!==tf) return;
  openLiqWs(f,sym);
  futTimer=setInterval(()=>refreshFutures(sym,t,false),60000);
}
const BY_OIP={'1m':'5min','3m':'5min','5m':'5min','15m':'15min','30m':'30min','1h':'1h','2h':'1h','4h':'4h','6h':'4h','8h':'4h','12h':'4h','1d':'1d','3d':'1d','1w':'1d','1M':'1d'};
async function byRefresh(sym,t){if(!FUT||!FUT.by||sym!==symbol||t!==tf)return;const r=FUT.fs,p=BY_OIP[t]||'1h',B='https://api.bybit.com/v5/market';
  const [tk,oi,ls]=await Promise.all([safe(getJ(`${B}/tickers?category=linear&symbol=${r}`)),safe(getJ(`${B}/open-interest?category=linear&symbol=${r}&intervalTime=${p}&limit=200`)),safe(getJ(`${B}/account-ratio?category=linear&symbol=${r}&period=${p}&limit=30`))]);
  if(!FUT||sym!==symbol||t!==tf)return;
  const x=tk&&tk.result&&tk.result.list&&tk.result.list[0];if(x){if(x.fundingRate!=='')FUT.fund=+x.fundingRate;FUT.snap={Bybit:{u:+x.openInterest,m:1},BybitFund:+x.fundingRate};FUT.nextFund=+x.nextFundingTime||null;}
  const L=oi&&oi.result&&oi.result.list;if(Array.isArray(L))FUT.oi=L.map(o=>({t:+o.timestamp,oi:+o.openInterest})).sort((a,b)=>a.t-b.t);
  const G=ls&&ls.result&&ls.result.list;if(Array.isArray(G)&&G.length)FUT.glob=G.map(o=>({timestamp:+o.timestamp,longAccount:+o.buyRatio,shortAccount:+o.sellRatio,longShortRatio:(+o.sellRatio>0?+o.buyRatio/ +o.sellRatio:1)})).sort((a,b)=>a.timestamp-b.timestamp);
  liqDirty=true;renderLegend();}
async function refreshFutures(sym,t,first){
  if(!FUT||FUT.none||sym!==symbol||t!==tf) return;
  const p=OI_PERIOD[t],fs=FUT.fs;
  const [oi,snap,top,glob,taker,prem]=await Promise.all([
    safe(getJ(`${FAPI}/futures/data/openInterestHist?symbol=${fs}&period=${p}&limit=500`)),
    oiSnapshots(FUT),
    safe(getJ(`${FAPI}/futures/data/topLongShortPositionRatio?symbol=${fs}&period=${p}&limit=30`)),
    safe(getJ(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=${fs}&period=${p}&limit=30`)),
    safe(getJ(`${FAPI}/futures/data/takerlongshortRatio?symbol=${fs}&period=${p}&limit=30`)),
    first?null:safe(getJ(`${FAPI}/fapi/v1/premiumIndex?symbol=${fs}`))]);
  if(!FUT||sym!==symbol||t!==tf) return;
  if(Array.isArray(oi)) FUT.oi=oi.map(x=>({t:+x.timestamp,oi:+x.sumOpenInterest})).sort((a,b)=>a.t-b.t);
  FUT.snap=snap||{};
  FUT.top=Array.isArray(top)?top:null;FUT.glob=Array.isArray(glob)?glob:null;FUT.taker=Array.isArray(taker)?taker:null;
  if(prem&&prem.lastFundingRate!=null) FUT.fund=+prem.lastFundingRate;
  liqDirty=true;renderLegend();
}

/* ---- liquidaciones reales en vivo ---- */
function openLiqWs(f,sym){
  const m=f.mult;
  const push=ev=>{if(sym!==symbol)return;liqEvents.push(ev);if(liqEvents.length>500)liqEvents.shift();};
  const bn=()=>{const w=new WebSocket(`wss://fstream.binance.com/market/ws/${f.fs.toLowerCase()}@forceOrder`);
    w.onmessage=e=>{const o=JSON.parse(e.data).o;if(!o)return;const p=+o.ap||+o.p,q=+o.z||+o.q;
      push({t:+o.T,p:p/m,usd:p*q,side:o.S==='SELL'?'L':'S',ex:'Binance'});};
    w.onclose=()=>{if(sym===symbol&&liqWs.includes(w))setTimeout(()=>{if(sym===symbol){liqWs=liqWs.filter(x=>x!==w);liqWs.push(bn());}},4000);};
    return w;};
  const by=()=>{const w=new WebSocket('wss://stream.bybit.com/v5/public/linear');
    w.onopen=()=>{w.send(JSON.stringify({op:'subscribe',args:['allLiquidation.'+f.fs]}));
      w._pi=setInterval(()=>{try{w.send('{"op":"ping"}')}catch(e){}},20000);};
    w.onmessage=e=>{const d=JSON.parse(e.data);if(!d.data||!String(d.topic||'').startsWith('allLiquidation'))return;
      for(const x of [].concat(d.data))push({t:+x.T,p:+x.p/m,usd:+x.p*+x.v,side:x.S==='Buy'?'L':'S',ex:'Bybit'});};
    w.onclose=()=>{clearInterval(w._pi);if(sym===symbol&&liqWs.includes(w))setTimeout(()=>{if(sym===symbol){liqWs=liqWs.filter(x=>x!==w);liqWs.push(by());}},4000);};
    return w;};
  liqWs=[bn(),by()];
}
function closeLiqWs(){const ws=liqWs;liqWs=[];ws.forEach(w=>{try{clearInterval(w._pi);w.close()}catch(e){}});}

/* ---- cálculo del mapa ---- */
function candleIdx(tms){let a=0,b=candles.length-1,r=-1;while(a<=b){const m=(a+b)>>1;if(candles[m].t<=tms){r=m;a=m+1;}else b=m-1;}return r;}
function computeLiq(){
  liqDirty=false;liqLast=performance.now();
  const n=candles.length;
  if(!FUT||FUT.none||n<20){LIQ=null;return;}
  const mult=FUT.mult,price=candles[n-1].close;
  let mn=Infinity,mx=-Infinity;for(const b of candles){if(b.low<mn)mn=b.low;if(b.high>mx)mx=b.high;}
  const lo=mn*.75,hi=mx*1.25;
  let step=BIN_STEP[tf]||.003,nb=Math.ceil(Math.log(hi/lo)/step);
  while(nb*n>1.2e6){step*=1.4;nb=Math.ceil(Math.log(hi/lo)/step);}
  const lnLo=Math.log(lo),bin=p=>Math.max(0,Math.min(nb-1,Math.floor((Math.log(p)-lnLo)/step)));

  // Escala al mercado total (Binance + Bybit + OKX + BingX)
  const su=snapUSD(FUT.snap,price),tot=Object.values(su).reduce((a,b)=>a+b,0);
  const scale=su.Binance?clamp(tot/su.Binance,1,5):2.2;

  // Variación de OI (en USD) repartida en las velas
  const dOI=new Float64Array(n),hasOI=new Uint8Array(n),oi=FUT.oi.slice();
  if(FUT.snap.Binance&&oi.length) oi.push({t:Date.now(),oi:FUT.snap.Binance.u});
  for(let j=1;j<oi.length;j++){
    const t0=oi[j-1].t,t1=oi[j].t;
    let ia=candleIdx(t0-1)+1,ib=candleIdx(t1-1);
    if(ib<0)continue; if(ia>ib)ia=ib;
    const d=(oi[j].oi-oi[j-1].oi)*mult;
    let vs=0;for(let i=ia;i<=ib;i++)vs+=candles[i].v||1e-9;
    for(let i=ia;i<=ib;i++){const b=candles[i];dOI[i]+=d*((b.v||1e-9)/vs)*b.close;hasOI[i]=1;}
  }
  // proporción OI/volumen para estimar velas sin histórico de OI
  let sa=0,sv=0;for(let i=0;i<n;i++)if(hasOI[i]){sa+=Math.abs(dOI[i]);sv+=candles[i].v*candles[i].close;}
  const kP=sv>0?clamp(sa/sv,.01,.6):.08;

  const L=new Float64Array(nb),S=new Float64Array(nb),colL=new Array(n),colS=new Array(n);
  const add=(arr,k,v)=>{arr[k]+=v*.5;if(k>0)arr[k-1]+=v*.25;if(k<nb-1)arr[k+1]+=v*.25;};
  for(let i=0;i<n;i++){
    const b=candles[i];
    // 1) el precio barre niveles → liquidados
    const bl=bin(b.low),bh=bin(b.high);
    for(let k=bl;k<nb;k++)L[k]=0;
    for(let k=0;k<=bh;k++)S[k]=0;
    // 2) apertura / cierre de posiciones
    let open=0,close=0;
    if(hasOI[i]){const d=dOI[i]*scale;if(d>0)open=d;else close=-d;}
    else{const v=b.v*b.close*kP*scale;open=v;close=v*.92;}
    if(close>0){let t=0;for(let k=0;k<nb;k++)t+=L[k]+S[k];
      if(t>0){const f=Math.max(0,1-close/t);for(let k=0;k<nb;k++){L[k]*=f;S[k]*=f;}}}
    if(open>0){
      const ls=b.v>0&&b.tb!=null?clamp(b.tb/b.v,.2,.8):.5;
      for(const [P,we] of [[(b.high+b.low+b.close)/3,.5],[b.high,.25],[b.low,.25]])
        for(const [lev,wl] of LEV){
          const lp=P*(1-1/lev+MMR),sp=P*(1+1/lev-MMR);
          if(lp<b.low)add(L,bin(lp),open*ls*we*wl);
          if(sp>b.high)add(S,bin(sp),open*(1-ls)*we*wl);
        }
    }
    colL[i]=Float32Array.from(L);colS[i]=Float32Array.from(S);
  }
  LIQ={n,nb,step,lnLo,colL,colS,scale,su,tot,ver:++liqVer,
       pAt:k=>Math.exp(lnLo+(k+.5)*step),pEdge:k=>Math.exp(lnLo+k*step),bin};
  LIQ.cl=liqClusters();
  LIQ.zones=buildZones();
}
function liqClusters(){
  if(!LIQ)return null;
  const {n,nb,colL,colS,pAt}=LIQ,price=candles[n-1].close,Lc=colL[n-1],Sc=colS[n-1];
  const pick=(arr,dir)=>{
    const sm=new Float64Array(nb);for(let k=2;k<nb-2;k++)sm[k]=arr[k-2]+arr[k-1]+arr[k]+arr[k+1]+arr[k+2];
    let mx=0;for(let k=0;k<nb;k++){const p=pAt(k);if((dir<0?p<price:p>price)&&Math.abs(p/price-1)<.3&&sm[k]>mx)mx=sm[k];}
    const peaks=[];
    for(let k=2;k<nb-2;k++){const p=pAt(k);if(dir<0?p>=price:p<=price)continue;if(Math.abs(p/price-1)>.3)continue;
      if(sm[k]>=mx*.18&&sm[k]>=sm[k-1]&&sm[k]>=sm[k+1])peaks.push({k,p,usd:sm[k]});}
    peaks.sort((a,b)=>b.usd-a.usd);
    const out=[];for(const pk of peaks){if(out.every(o=>Math.abs(o.p/pk.p-1)>.008))out.push(pk);if(out.length===3)break;}
    return out;
  };
  let wL=0,wS=0,tL=0,tS=0;
  for(let k=0;k<nb;k++){const p=pAt(k),d=Math.abs(p/price-1);if(d>.15)continue;const w=Math.exp(-d/.04);
    if(p<price){wL+=Lc[k]*w;tL+=Lc[k];}else{wS+=Sc[k]*w;tS+=Sc[k];}}
  return {longs:pick(Lc,-1),shorts:pick(Sc,1),wL,wS,tL,tS};
}

/* ---- zonas de liquidación en cajas (vista principal) ----
   Cada caja nace en la vela donde se abrieron esas posiciones y se extiende
   hacia la derecha mientras siguen vivas. Si el precio la toca, queda
   cortada y marcada como "barrida". */
const fnum=v=>new Intl.NumberFormat('es-ES',{notation:'compact',maximumFractionDigits:2}).format(v);
function buildZones(){
  const {n,nb,colL,colS,pAt,pEdge}=LIQ,out=[];
  const sm=(a,k)=>(a[k-1]||0)+a[k]+(a[k+1]||0);
  const band=(a,ka,kb)=>{let t=0;for(let k=ka;k<=kb;k++)t+=a[k];return t;};
  const peaks=(col,dir,at,max)=>{
    const ref=candles[at].close,c=col[at],cand=[];let mx=0;
    for(let k=1;k<nb-1;k++){const p=pAt(k);if((dir<0?p>=ref:p<=ref)||Math.abs(p/ref-1)>.25)continue;const v=sm(c,k);if(v>mx)mx=v;cand.push([k,v]);}
    const pk=cand.filter(([k,v])=>v>0&&v>=mx*.15&&v>=sm(c,k-1)&&v>=sm(c,k+1)).sort((a,b)=>b[1]-a[1]),res=[];
    for(const [k,v] of pk){if(res.every(r=>Math.abs(pAt(r.k)/pAt(k)-1)>.012))res.push({k,v});if(res.length===max)break;}
    return res.map(({k})=>{let ka=k,kb=k;const lim=c[k]*.45;
      while(ka>0&&k-ka<6&&c[ka-1]>=lim)ka--;while(kb<nb-1&&kb-k<6&&c[kb+1]>=lim)kb++;
      const tot=band(c,ka,kb);let i=at;while(i>0&&band(col[i-1],ka,kb)>=tot*.2)i--;
      return {k,ka,kb,p:pAt(k),lo:pEdge(ka),hi:pEdge(kb+1),usd:tot,i0:i};});
  };
  for(const [side,col,dir] of [['L',colL,-1],['S',colS,1]]){
    peaks(col,dir,n-1,4).forEach((z,j)=>out.push({...z,side,i1:null,rank:j}));
    for(const back of [6,12,24,48,96,192]){const at=n-1-back;if(at<30)break;
      for(const z of peaks(col,dir,at,2)){
        let j=-1;for(let i=at+1;i<n;i++){if(side==='L'?candles[i].low<=z.p:candles[i].high>=z.p){j=i;break;}}
        if(j<0)continue;
        if(out.some(o=>o.side===side&&Math.abs(o.p/z.p-1)<.012&&(o.i1==null?n:o.i1)>=z.i0&&o.i0<=j))continue;
        out.push({...z,side,i1:j,swept:true});}}
  }
  const mx=Math.max(1,...out.filter(z=>!z.swept).map(z=>z.usd));out.forEach(z=>z.str=Math.min(1,z.usd/mx));
  return out;
}
function drawZones(ctx,o,profX){
  const {X,Y,mainH}=o;ctx.save();
  const zs=LIQ.zones.filter(z=>liqOpts.side==='both'||z.side===liqOpts.side).sort((a,b)=>(a.swept?0:1)-(b.swept?0:1)||a.usd-b.usd);
  for(const z of zs){z._box=null;
    let x0=X(z.i0),x1=z.i1==null?profX:X(z.i1);if(x0==null||x1==null)continue;x0=Math.max(0,x0);x1=Math.min(profX,x1);if(x1<=x0)continue;
    const yt=Y(z.hi),yb=Y(z.lo);if(yt==null||yb==null||yb<0||yt>mainH)continue;
    // intensidad por nivel: más intenso donde hay más liquidez dentro de la zona (donde es más probable el rebote)
    const col=(z.side==='L'?LIQ.colL:LIQ.colS)[z.i1==null?LIQ.n-1:Math.max(0,z.i1-1)]||[];let pk=0;
    for(let k=z.ka;k<=z.kb;k++)pk=Math.max(pk,col[k]||0);
    for(let k=z.ka;k<=z.kb;k++){const ya=Y(LIQ.pEdge(k+1)),yb2=Y(LIQ.pEdge(k));if(ya==null||yb2==null)continue;
      const d=pk?Math.min(1,(col[k]||0)/pk):(k===z.k?1:.3);ctx.fillStyle=liqCol(z.side,d,z.swept,z.str);ctx.fillRect(x0,Math.min(ya,yb2),x1-x0,Math.max(1.5,Math.abs(yb2-ya)));}
    ctx.strokeStyle=z.side==='L'?`rgba(105,240,174,${z.swept?.25:.45})`:`rgba(255,138,128,${z.swept?.25:.45})`;ctx.lineWidth=1;ctx.setLineDash(z.swept?[4,4]:[]);
    ctx.strokeRect(x0+.5,Math.min(yt,yb)+.5,x1-x0-1,Math.max(2,Math.abs(yb-yt))-1);ctx.setLineDash([]);
    z._box=[x0,x1];
  }
  // un solo nombre por lado, en la zona con más liquidez
  for(const sd of ['L','S']){let big=null;for(const z of zs)if(z.side===sd&&!z.swept&&z._box&&(!big||z.usd>big.usd))big=z;if(!big)continue;
    const y=Y(big.p);if(y==null||y<8||y>mainH-8)continue;const t=sd==='L'?'Zona de liquidez longs':'Zona de liquidez shorts';
    ctx.font='600 11px system-ui,sans-serif';const tw=ctx.measureText(t).width,lx=Math.max(4,Math.min(big._box[0]+6,profX-tw-10));
    ctx.fillStyle='rgba(15,17,21,.75)';ctx.fillRect(lx-4,y-8,tw+8,16);ctx.fillStyle=sd==='L'?'#69f0ae':'#ff8a80';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(t,lx,y);}
  for(const z of zs)z._box=null;
  ctx.restore();
}
/* colores de las zonas: verde/rojo claro que se intensifica donde se concentra la liquidez */
function liqCol(side,d,swept,str){const a=side==='L'?[185,246,202]:[255,205,210],b=side==='L'?[0,200,83]:[213,0,0];
  const c=a.map((x,i)=>Math.round(x+(b[i]-x)*d)),al=swept?.05+.1*d:.1+.6*d*(.55+.45*(str??1));return `rgba(${c.join(',')},${al.toFixed(3)})`;}

/* ---- dibujo ---- */

const hm=document.createElement('canvas'),hctx=hm.getContext('2d');let hmKey='';
const mkLut=(c0,c1,c2)=>Array.from({length:64},(_,i)=>{const t=i/63,[a,b,u]=t<.6?[c0,c1,t/.6]:[c1,c2,(t-.6)/.4];
  return `rgba(${a.map((x,j)=>Math.round(x+(b[j]-x)*u)).join(',')},${(.18+.8*Math.sqrt(t)).toFixed(3)})`;});
const LUT={S:mkLut([90,12,28],[215,22,50],[255,110,125]),L:mkLut([6,70,40],[0,190,95],[110,255,175])};
const PROF=.16;

function drawLiq(ctx,o){
  if(!LIQ)return;
  const {paneW,mainH,X,Y,from,to,dpr}=o,{n,colL,colS,pEdge,bin}=LIQ;
  const pTop=series.coordinateToPrice(0),pBot=series.coordinateToPrice(mainH);
  if(pTop==null||pBot==null)return;
  const x0=X(Math.max(0,from)),key=[from,to,x0&&x0.toFixed(1),(X(Math.min(n-1,to))||0).toFixed(1),(+pTop).toPrecision(7),(+pBot).toPrecision(7),paneW,mainH,dpr,LIQ.ver,liqOpts.side,liqOpts.sens,liqOpts.view].join('|');
  const profX=paneW*(1-PROF);
  const showHeat=liqOpts.view!=='zones';
  if(showHeat&&key!==hmKey){
    hmKey=key;hm.width=Math.max(1,Math.round(paneW*dpr));hm.height=Math.max(1,Math.round(mainH*dpr));
    hctx.setTransform(dpr,0,0,dpr,0,0);hctx.clearRect(0,0,paneW,mainH);
    const k0=bin(Math.min(pTop,pBot)),k1=bin(Math.max(pTop,pBot)),i0=Math.max(0,from),i1=Math.min(n-1,to);
    const sL=liqOpts.side!=='S',sS=liqOpts.side!=='L';
    let mx=0;for(let i=i0;i<=i1;i++){const a=colL[i],b=colS[i];for(let k=k0;k<=k1;k++){if(sL&&a[k]>mx)mx=a[k];if(sS&&b[k]>mx)mx=b[k];}}
    if(mx>0){
      const thr=mx*(.12-.115*liqOpts.sens/100),rng=mx-thr;
      const ys=[];for(let k=k0;k<=k1+1;k++)ys.push(Y(pEdge(k)));
      const cell=(i,xa,xb,fade)=>{const a=colL[i],b=colS[i];
        for(let k=k0;k<=k1;k++){const vl=sL?a[k]:0,vs=sS?b[k]:0,v=Math.max(vl,vs);if(v<=thr)continue;
          const t=Math.pow((v-thr)/rng,.65),lut=vl>=vs?LUT.L:LUT.S;
          hctx.fillStyle=lut[Math.min(63,Math.floor(t*63*fade))];
          const ya=ys[k+1-k0],yb=ys[k-k0];hctx.fillRect(xa,ya,xb-xa,Math.max(1,yb-ya));}};
      for(let i=i0;i<=i1;i++){const xc=X(i);if(xc==null)continue;const nx=X(i+1),bw=nx!=null?nx-xc:2;cell(i,xc-bw/2,xc+bw/2+.6,1);}
      if(i1===n-1){const xc=X(n-1),nx=X(n),bw=(nx!=null&&xc!=null)?nx-xc:2;if(xc!=null&&xc+bw/2<profX)cell(n-1,xc+bw/2,profX,.85);}
    }
  }
  if(showHeat)ctx.drawImage(hm,0,0,paneW,mainH);
  if(liqOpts.view!=='heat'&&LIQ.zones)drawZones(ctx,o,profX);

  // perfil acumulado de la última vela (derecha)
  const Lc=colL[n-1],Sc=colS[n-1],k0=bin(Math.min(pTop,pBot)),k1=bin(Math.max(pTop,pBot));
  let pm=0;for(let k=k0;k<=k1;k++){if(liqOpts.side!=='S')pm=Math.max(pm,Lc[k]);if(liqOpts.side!=='L')pm=Math.max(pm,Sc[k]);}
  if(pm>0){const W=paneW*PROF-4;
    ctx.fillStyle='rgba(15,17,21,.55)';ctx.fillRect(profX,0,paneW-profX,mainH);
    for(let k=k0;k<=k1;k++){const ya=Y(pEdge(k+1)),yb=Y(pEdge(k));if(ya==null||yb==null)continue;const hh=Math.max(1,yb-ya-.5);
      if(liqOpts.side!=='S'&&Lc[k]>0){ctx.fillStyle='rgba(0,214,163,.85)';const w=W*Lc[k]/pm;ctx.fillRect(paneW-w,ya,w,hh);}
      if(liqOpts.side!=='L'&&Sc[k]>0){ctx.fillStyle='rgba(255,61,113,.85)';const w=W*Sc[k]/pm;ctx.fillRect(paneW-w,ya,w,hh);}}
  }
  // zonas principales (imanes)
  const cl=LIQ.cl;
  if(cl&&liqOpts.view==='heat'){ctx.font='600 11px system-ui,sans-serif';ctx.textBaseline='middle';
    const tag=(z,col,txt,main)=>{const y=Y(z.p);if(y==null||y<0||y>mainH)return;
      ctx.strokeStyle=col;ctx.globalAlpha=main?.9:.45;ctx.lineWidth=main?1.4:1;ctx.setLineDash(main?[]:[5,4]);
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(profX,y);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
      const s=txt,tw=ctx.measureText(s).width+12,tx=profX-tw-6;
      ctx.fillStyle=col;rrect(ctx,tx,y-9,tw,18,4);ctx.fill();ctx.fillStyle='#000000';ctx.textAlign='left';ctx.fillText(s,tx+6,y+.5);};
    if(liqOpts.side!=='S')cl.longs.slice(0,1).forEach((z,j)=>tag(z,'#69f0ae','Zona de liquidez longs',j===0));
    if(liqOpts.side!=='L')cl.shorts.slice(0,1).forEach((z,j)=>tag(z,'#ff8a80','Zona de liquidez shorts',j===0));
  }
  // burbujas de liquidaciones reales
  for(const ev of liqEvents){
    if(liqOpts.side!=='both'&&ev.side!==liqOpts.side)continue;
    const i=candleIdx(ev.t);if(i<0||i<from||i>to)continue;
    const x=X(i),y=Y(ev.p);if(x==null||y==null)continue;
    const r=clamp(2.5+Math.sqrt(ev.usd)/55,2.5,18);
    ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fillStyle=ev.side==='L'?'rgba(0,214,163,.45)':'rgba(255,61,113,.45)';ctx.fill();
    ctx.lineWidth=1;ctx.strokeStyle=ev.side==='L'?'#00d6a3':'#ff3d71';ctx.stroke();
  }
  // lectura bajo el cursor
  if(hover&&hover.y<mainH&&hover.x<profX){
    const i=Math.max(0,Math.min(n-1,Math.round(hover.l))),k=bin(hover.p);
    let vl=0,vs=0;for(let d=-1;d<=1;d++){if(k+d<0||k+d>=LIQ.nb)continue;vl+=colL[i][k+d];vs+=colS[i][k+d];}
    if(vl+vs>0){const s1=`Precio ${fp(hover.p)}`,s2=`Liq. longs: ${fusd(vl)}`,s3=`Liq. shorts: ${fusd(vs)}`;
      ctx.font='12px system-ui,sans-serif';const tw=Math.max(...[s1,s2,s3].map(s=>ctx.measureText(s).width))+16;
      let tx=hover.x+14,ty=hover.y+14;if(tx+tw>profX)tx=hover.x-tw-14;if(ty+62>mainH)ty=hover.y-76;
      ctx.fillStyle='rgba(22,26,34,.95)';ctx.strokeStyle='#3a4256';rrect(ctx,tx,ty,tw,62,6);ctx.fill();ctx.stroke();
      ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#d1d4dc';ctx.fillText(s1,tx+8,ty+6);
      ctx.fillStyle='#00d6a3';ctx.fillText(s2,tx+8,ty+24);ctx.fillStyle='#ff3d71';ctx.fillText(s3,tx+8,ty+42);}
  }
}
function rrect(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
chart.subscribeCrosshairMove(p=>{
  if(!p.point||p.logical==null){hover=null;return;}
  const pr=series.coordinateToPrice(p.point.y);hover=pr==null?null:{x:p.point.x,y:p.point.y,l:p.logical,p:pr};
});

/* ---- barra de indicadores ---- */
/* las 3 temporalidades donde más acertó cada indicador (herramientas/investigacion-temporalidades.js, 15 criptos; acierto = +1,5 ATR antes que −1,5 ATR; al azar 50 %) */
const IND_TF={"trend":[["1D",52],["4h",50],["1h",50]],"sop":[["4h",50],["12h",50],["15m",50]],"cvd":[["4h",52],["1h",51],["12h",51]],"stochrsi":[["1S",56],["15m",50],["4h",49]],"canal":[["1S",56],["15m",50],["12h",49]],"smc":[["15m",50],["12h",50],["4h",50]],"ema":[["1D",56],["4h",52],["12h",51]],"bollinger":[["1S",55],["4h",50],["15m",50]],"kon":[["1S",59],["12h",54],["4h",51]],"vwap":[["1D",52],["12h",52],["4h",51]],"supertrend":[["1D",53],["12h",52],["4h",51]],"ichimoku":[["12h",56],["4h",55],["1D",53]],"rsi":[["12h",50],["15m",49],["4h",48]],"adx":[["1D",50],["4h",50],["1h",50]],"fib":[["4h",50],["1h",49],["15m",49]],"div":[["12h",52],["4h",51],["1D",51]],"cap":[["1D",73]],"esc":[["15m",99],["1h",99],["4h",99]]};
const indTf=k=>{if(mode==='ia'&&typeof IAWT!=='undefined'&&IAWT[k])return `<small class="ind-tf tf-ok" title="Cuánto pesa en el modelo de la IA (${iavFam()==='sh'?'SHOOTER':'TRADING'})">peso IA ${IAWT[k]} %</small>`;if(k==='esc')return '<small class="ind-tf" title="Qué tan bien se cumplieron las probabilidades fuera de la muestra (error medio en puntos): 15 min 0,6 · 1 h 1,1 · 4 h 1,3 · 1 día 3,6"><span class="tf-ok">15m · 1h · 4h</span></small>';const L=IND_TF[k];return L?`<small class="ind-tf" title="Temporalidades donde más acertó en las pruebas (de mayor a menor). Acierto = el precio fue 1,5 ATR a favor antes que 1,5 ATR en contra; al azar da 50 %. Por debajo de 55 % (en gris) la diferencia con el azar es chica y puede ser ruido.">${L.map(([t,v])=>`<span class="${v>=55?'tf-ok':'tf-flojo'}">${t} ${v}%</span>`).join(' · ')}</small>`:'';};
function renderChips(){
  const M=MODES[mode];
  $('inds').classList.toggle('hide',!M.inds.length);
  $('inds').innerHTML=`<button class="ind-tog" id="indTog" type="button">Indicadores · ${active.size} activos <i>▾</i></button>`+'<span class="lbl">Indicadores:</span>'+M.inds.map(k=>`<button class="chip${active.has(k)?' on':''}" data-ind="${k}" style="${active.has(k)?'color:'+IND[k].color:''}"><i></i>${IND[k].name}${indTf(k)}<span class="bdg"></span></button>`).join('')+(mode==='p'?'<button class="chip cu-chip" id="cuOpen">⚙ Personalizar</button>':'');
  $('fsInd').innerHTML='<div class="fsind-h"><b>Indicadores</b><button type="button" class="fsind-x" data-fsx="1" aria-label="Cerrar indicadores">✕ Cerrar</button></div>'+M.inds.map(k=>`<button class="${active.has(k)?'on':''}" data-ind="${k}"><span><i style="background:${IND[k].color}"></i>${IND[k].name}${indTf(k)}</span><span class="sw"></span></button>`).join('');
  $('fsIndBtn').hidden=!M.inds.length;if($('indN'))$('indN').textContent=active.size;if($('indTop'))$('indTop').hidden=!M.inds.length;['halvBtn','fsHalvBtn'].forEach(id=>{const b=$(id);if(b)b.hidden=mode==='a';});$('inds').classList.toggle('open',document.body.classList.contains('ind-open'));
  if($('liqOptsRow'))$('liqOptsRow').hidden=!active.has('liq')||!M.inds.length;
}
$('inds').onclick=e=>{const b=e.target.closest('[data-ind]');if(!b)return;const k=b.dataset.ind;
  active.has(k)?active.delete(k):active.add(k);
  try{localStorage.setItem('cv_ind4_'+mode,JSON.stringify([...active]))}catch(e){}indUserSet(k,active.has(k));
  renderChips();layout();calcInd(true);hmKey='';};
$('fsInd').onclick=e=>{if(e.target.closest('[data-fsx]')){e.stopPropagation();$('fsInd').hidden=true;return;}$('inds').onclick(e);};
/* octubre 2026: el panel de indicadores en pantalla completa se cierra con ✕ o tocando afuera (antes había que salir de pantalla completa) */
document.addEventListener('pointerdown',e=>{const p=$('fsInd');if(!p||p.hidden)return;if(e.target.closest('#fsInd,#fsIndBtn'))return;p.hidden=true;},true);

/* octubre 2026: si el gráfico se cargaba oculto (pantalla de acceso mientras entra la cuenta, otra pestaña) quedaba sin ancho y al aparecer
   mostraba una sola vela gigante. Ahora, cuando el gráfico aparece o queda con muy pocas velas a la vista, se re-centra solo
   (salvo que la persona ya lo haya movido o hecho zoom). */
var CHW=0,CHUSER=false;
try{$('chart').addEventListener('wheel',()=>{CHUSER=true;},{passive:true});$('chart').addEventListener('touchmove',()=>{CHUSER=true;},{passive:true});$('chart').addEventListener('pointermove',e=>{if(e.buttons)CHUSER=true;},{passive:true});
  new ResizeObserver(en=>{const w=en[0].contentRect.width;if(w>50&&CHW<=50&&candles.length&&!CHUSER)requestAnimationFrame(()=>{try{fitView();}catch(_){}});CHW=w;}).observe($('chart'));}catch(_){}
function chartCheck(){if(CHUSER||!candles.length||!$('chart').clientWidth)return;if(typeof HALV!=='undefined'&&HALV)return;const r=chart.timeScale().getVisibleLogicalRange();if(!r||Math.min(r.to,candles.length)-Math.max(r.from,0)<20)fitView();} /* menos de 20 velas reales a la vista (una vela gigante o mirando el vacío) */
setInterval(chartCheck,1500);
/* al abrir o volver a la app (en el celular a veces el gráfico no se volvía a dibujar hasta tocarlo): se re-centra y se fuerza el dibujo
   varias veces en los primeros segundos, salvo que la persona ya lo haya tocado */
function chartKick(){if(!candles.length||!$('chart').clientWidth)return;try{if(!CHUSER&&!(typeof HALV!=='undefined'&&HALV))fitView();else{const r=chart.timeScale().getVisibleLogicalRange();if(r)chart.timeScale().setVisibleLogicalRange({from:r.from,to:r.to});}
  series.priceScale().applyOptions({autoScale:true});}catch(_){}}
function chartKicks(){[400,1200,2500,5000].forEach(ms=>setTimeout(chartKick,ms));}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)chartKicks();});window.addEventListener('pageshow',chartKicks);window.addEventListener('focus',()=>setTimeout(chartKick,300));
function fitView(){const n=MODES[mode].bars;chart.timeScale().setVisibleLogicalRange({from:candles.length-n,to:candles.length+(active.has('ichimoku')?30:active.has('trend')?16:8)});series.priceScale().applyOptions({autoScale:true});}
/* noviembre 2026: un solo gráfico de cripto de 1m a 1M. De 1m a 30m usa por dentro los ajustes de SHOOTER (RSI 7, EMA 9/21, VWAP, Bollinger) y de 1h para arriba los de TRADING.
   Los bots y sus señales (TRADING, TRADING X, SHOOTER) no cambian. */
const TF_SH=['1m','3m','5m','15m','30m'],TF_CR=TF_SH.concat(['1h','2h','4h','8h','12h','1d','1w','1M']);var XBACK='medio';
const TF_MODE={medio:TF_CR,tx:TF_CR,x:TF_CR,ia:TF_CR,p:['1h','2h','4h','8h','12h','1d','1w','1M'],a:['1h','2h','4h','1d','1w','1M']};
function applyMode(m){if(m==='ia')IAMF='';try{VERSEL=null;VERBOX=false;}catch(_){}setTimeout(()=>{try{rsiRender();}catch(e){}},80);
  const wasA=mode==='a';mode=m;const M=MODES[m];if(typeof pilRender==='function')setTimeout(pilRender,0);
  if((m==='a')!==wasA&&typeof switchMarket==='function')switchMarket(m==='a');
  setNames();
  let saved=null;try{saved=JSON.parse(localStorage.getItem('cv_ind4_'+m))}catch(e){}
  try{if(saved&&!saved.includes('trend')&&!localStorage.getItem('cv_tr_'+m)){saved.push('trend');localStorage.setItem('cv_tr_'+m,'1');localStorage.setItem('cv_ind4_'+m,JSON.stringify(saved));}}catch(e){}
  try{if(saved&&!saved.includes('canal')&&!localStorage.getItem('cv_cn_'+m)){saved.push('canal');localStorage.setItem('cv_cn_'+m,'1');localStorage.setItem('cv_ind4_'+m,JSON.stringify(saved));}}catch(e){}
  try{if(saved&&!saved.includes('kon')&&!localStorage.getItem('cv_kon_'+m)){saved.push('kon');localStorage.setItem('cv_kon_'+m,'1');localStorage.setItem('cv_ind4_'+m,JSON.stringify(saved));}}catch(e){}
  try{if(saved&&!saved.includes('cap')&&M.inds.includes('cap')&&!localStorage.getItem('cv_cap_'+m)){saved.push('cap');localStorage.setItem('cv_cap_'+m,'1');localStorage.setItem('cv_ind4_'+m,JSON.stringify(saved));}}catch(e){}
  try{if(saved&&!saved.includes('iav')&&M.inds.includes('iav')&&!localStorage.getItem('cv_iav_'+m)){saved.push('iav');localStorage.setItem('cv_iav_'+m,'1');localStorage.setItem('cv_ind4_'+m,JSON.stringify(saved));}}catch(e){}
  try{if(saved&&!saved.includes('esc')&&M.inds.includes('esc')&&!localStorage.getItem('cv_esc_'+m)){saved.push('esc');localStorage.setItem('cv_esc_'+m,'1');localStorage.setItem('cv_ind4_'+m,JSON.stringify(saved));}}catch(e){}
  active=new Set((indUser()||saved||(M.def||M.inds).filter(k=>k!=='fig')).filter(k=>M.inds.includes(k))); // las figuras arrancan apagadas: se prenden desde Indicadores
  renderChips();layout();
  document.querySelectorAll('#modeSeg [data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===m||(b.dataset.mode==='medio'&&(m==='tx'||m==='x'||m==='p'))));
  tf=(window.__bootTf&&TF_MS[window.__bootTf]&&TF_MODE[m].includes(window.__bootTf))?window.__bootTf:M.tf;window.__bootTf=null;
  renderTfs();
  try{localStorage.setItem('cv_mode',m)}catch(e){}
  loadChart();
}
function showStart(){
  let last='medio';try{last=localStorage.getItem('cv_mode')||'medio';if(last==='p'){last='medio';localStorage.setItem('cv_mode','medio');}}catch(e){}
  if(last==='tx'||last==='x')last='medio';
  $('cards').innerHTML=Object.entries(MODES).filter(([k])=>k!=='tx'&&k!=='x').map(([k,M])=>`<button class="card${k===last?' def':''}" data-m="${k}">
    <b>${M.name}${M.tag?`<span class="tag">${M.tag}</span>`:''}</b><small>${M.desc}</small>
    <ul>${M.info.map(i=>`<li>${i}</li>`).join('')}</ul></button>`).join('');
  $('start').classList.remove('hide');
}
$('cards').onclick=e=>{const c=e.target.closest('[data-m]');if(!c)return;$('start').classList.add('hide');applyMode(c.dataset.m);};
$('modeSeg').onclick=e=>{const b=e.target.closest('[data-mode]');if(!b||b.dataset.mode===mode)return;if(b.dataset.mode==='medio'&&['tx','x','p'].includes(mode))return;applyMode(b.dataset.mode);};

/* ---------- INDICADORES NUEVOS · en prueba: se muestran pero NO se usan en las señales ni en el termómetro ----------
   Libro de órdenes cerca del precio, régimen de volatilidad, sesión del mercado, parecido con BTC y calendario económico de EE. UU. */
const MACRO_EV=[['Inflación de EE. UU. (CPI)',8,30,['2025-10-24','2025-12-18','2026-01-13','2026-02-13','2026-03-11','2026-04-10','2026-05-12','2026-06-10','2026-07-14','2026-08-12','2026-09-11','2026-10-14','2026-11-10','2026-12-10']],
  ['Empleo de EE. UU. (NFP)',8,30,['2025-11-20','2025-12-16','2026-01-09','2026-02-11','2026-03-06','2026-04-03','2026-05-08','2026-06-05','2026-07-02','2026-08-07','2026-09-04','2026-10-02','2026-11-06','2026-12-04']],
  ['Decisión de tasas de la Fed',14,0,['2025-10-29','2025-12-10','2026-01-28','2026-03-18','2026-04-29','2026-06-17','2026-07-29','2026-09-16','2026-10-28','2026-12-09']]];
function etUtcJ(d,hh,mm){const t=Date.parse(d+'T00:00:00Z'),y=+d.slice(0,4),sec=(m,k)=>{const x=new Date(Date.UTC(y,m,1));return Date.UTC(y,m,1+(7-x.getUTCDay())%7+7*(k-1));};const edt=t>=sec(2,2)&&t<sec(10,1);return t+((hh+(edt?4:5))*60+mm)*6e4;}
const MACRO_LIST=MACRO_EV.flatMap(([n,h,m,ds])=>ds.map(d=>({n,t:etUtcJ(d,h,m)}))).sort((a,b)=>a.t-b.t);
function macroNow(){const now=Date.now(),cur=MACRO_LIST.find(e=>now>=e.t-36e5&&now<e.t+2*36e5),next=MACRO_LIST.find(e=>e.t>now);return {cur,next};}
const corrBeta=(a,b)=>{const n=Math.min(a.length,b.length);if(n<50)return null;a=a.slice(-n);b=b.slice(-n);const ma=a.reduce((x,y)=>x+y)/n,mb=b.reduce((x,y)=>x+y)/n;let c=0,va=0,vb=0;for(let i=0;i<n;i++){c+=(a[i]-ma)*(b[i]-mb);va+=(a[i]-ma)**2;vb+=(b[i]-mb)**2;}return {r:c/Math.sqrt(va*vb||1),beta:vb?c/vb:0};};
const rets=b=>b.slice(1).map((x,i)=>Math.log(x.close/b[i].close));
var NI={sym:null,t:0,busy:false};
async function niRender(force){const el=$('niBox');if(!el||NI.busy)return;const s=symbol;if(!force&&NI.sym===s&&Date.now()-NI.t<6e4)return;NI.busy=true;NI.sym=s;NI.t=Date.now();
  const rows=[],row=(nm,val,cls,txt)=>rows.push(`<div class="ni-r"><span>${nm}</span><b class="${cls||''}">${val}</b><small>${txt}</small></div>`);
  try{const isStk=mode==='a',t=tickers[s];
    /* 1. calendario económico */
    const M=macroNow(),fmt=x=>new Date(x).toLocaleString('es-AR',{weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
    if(M.cur)row('Calendario económico','⚠ ahora','dn',`${M.cur.n} (${fmt(M.cur.t)}): suele haber barridas de stop en las dos direcciones. Mejor esperar 2 h.`);
    else if(M.next){const h=(M.next.t-Date.now())/36e5;row('Calendario económico',h<24?`en ${h<1?Math.round(h*60)+' min':Math.round(h)+' h'}`:`en ${Math.round(h/24)} días`,h<3?'dn':'',`${M.next.n} · ${fmt(M.next.t)}`);}
    /* 2. sesión del mercado (hora UTC) y bloques flojos para SHOOTER según el historial */
    {const d=new Date(),h=d.getUTCHours()+d.getUTCMinutes()/60,S=[];if(h<8)S.push('Asia');if(h>=7&&h<16.5)S.push('Europa');if(h>=13.5&&h<20)S.push('EE. UU.');
      const bad=(window.HISTYR&&HISTYR.suplementos&&HISTYR.suplementos.horas_malas_utc&&HISTYR.suplementos.horas_malas_utc.SHOOTER)||[],blk=Math.floor(d.getUTCHours()/4)*4,isBad=bad.includes(blk);
      row('Sesión del mercado',S.join(' + ')||'entre sesiones',isBad?'dn':'',`${S.length>1?'dos mercados abiertos: más volumen':S.length?'un mercado abierto':'poco volumen'}${bad.length?` · en el historial de SHOOTER este horario ${isBad?'perdió plata':'no estuvo entre los flojos'}`:''}`);}
    /* 3. régimen de volatilidad: lo que se mueve ahora contra las últimas 200 velas */
    if(candles&&candles.length>60){const tr=candles.map((b,i)=>i?Math.max(b.high-b.low,Math.abs(b.high-candles[i-1].close),Math.abs(b.low-candles[i-1].close))/b.close:(b.high-b.low)/b.close);
      const a=wilder(tr,14),L=a.slice(-200).filter(x=>x!=null),cur=a.at(-1),pc=L.filter(x=>x<=cur).length/L.length*100;
      row('Régimen de volatilidad',pc>=85?'muy alta':pc>=60?'alta':pc<=15?'muy baja':pc<=40?'baja':'normal',pc>=85||pc<=15?'dn':'',`se mueve ${iaN(cur*100,2)} % por vela; más que el ${Math.round(pc)} % de las últimas 200 velas`);}
    if(!isStk&&t){/* 4. libro de órdenes a ±1 % del precio */
      const dep=await safe(getJ(t.fut?`${FAPI}/fapi/v1/depth?symbol=${s}&limit=500`:`${API}/depth?symbol=${s}&limit=1000`));
      if(dep&&dep.bids&&dep.bids.length&&dep.asks.length){const mid=(+dep.bids[0][0]+ +dep.asks[0][0])/2;let B=0,A=0;for(const [p,q] of dep.bids)if(+p>=mid*.99)B+=p*q;for(const [p,q] of dep.asks)if(+p<=mid*1.01)A+=p*q;
        const imb=(B-A)/((B+A)||1)*100;row('Libro de órdenes ±1 %',`${imb>=0?'+':''}${Math.round(imb)} %`,imb>20?'up':imb<-20?'dn':'',`compras ${fmtUsd(B)} contra ventas ${fmtUsd(A)} cerca del precio${Math.abs(imb)>20?(imb>0?': más compradores esperando':': más vendedores esperando'):''}`);}
      /* 5. parecido con BTC (últimos 30 días, velas de 1 h) */
      if(s!=='BTCUSDT'){const [x,y]=await Promise.all([safe(kl(s,'1h',721)),safe(kl('BTCUSDT','1h',721))]);const c=x&&y?corrBeta(rets(x),rets(y)):null;
        if(c)row('Parecido con BTC',`${iaN(c.r,2)}`,c.r>.8?'dn':'',`se mueve ${c.r>.8?'casi igual que':c.r>.5?'bastante parecido a':'distinto de'} BTC; cuando BTC se mueve 1 %, esta se mueve ${iaN(c.beta,2)} %${c.r>.8?'. Varias operaciones en la misma dirección con monedas así son casi una sola apuesta':''}`);}}
    el.innerHTML=rows.join('')||'<div class="mut">Sin datos todavía.</div>';
  }catch(e){el.innerHTML='<div class="mut">No se pudieron calcular ahora.</div>';}finally{NI.busy=false;}}
const fmtUsd=v=>v>=1e9?(v/1e9).toFixed(1).replace('.',',')+' mil M':v>=1e6?(v/1e6).toFixed(1).replace('.',',')+' M':v>=1e3?Math.round(v/1e3)+' mil':Math.round(v)+'';
setInterval(()=>niRender(),6e4);
let CHGEN=0; // cada carga nueva del gráfico invalida las descargas de historial que quedaron en camino
async function loadChart(){if(mode==='ia')iaModeApply();if(mode!=='a'&&mode!=='p'&&mode!=='ia'){const sh=TF_SH.includes(tf);if(sh&&mode!=='x'){XBACK=mode;window.__bootTf=tf;return applyMode('x');}if(!sh&&mode==='x'){window.__bootTf=tf;return applyMode(XBACK==='tx'?'tx':'medio');}}CHGEN++;
  if(mode==='a')return loadChartStk();
  $('loading').textContent='Cargando…';$('loading').style.display='flex';
  setNames();if(typeof renderChips==='function')renderChips();
  if(klineWs){klineWs.onclose=null;klineWs.close();}
  ruler=null; noMore=false;
  const sym=symbol, t=tf;
  if(MODES[mode].inds.length) loadFutures(); else {clearInterval(futTimer);closeLiqWs();FUT=null;LIQ=null;}
  /* rapidez: dibuja ya las velas guardadas de esta moneda y temporalidad (si hay) mientras llegan las nuevas */
  try{const K=JSON.parse(localStorage.getItem('cv_kc')||'{}'),c=K[sym+'|'+t];if(c&&Date.now()-c.t<7*864e5&&c.b.length>20&&window.LASTK!==sym+'|'+t){
      candles=c.b.map(toBar);setPrecision(candles.at(-1).close);series.setData(candles);volume.setData(candles.map(volBar));
      if(!CHUSER){try{chart.timeScale().setVisibleLogicalRange({from:Math.max(0,candles.length-120),to:candles.length+3});}catch(e){}}$('loading').style.display='none';}}catch(e){}
  try{
    const r=await fetch(`${KLU(sym)}?symbol=${sym}&interval=${t}&limit=1000`);
    const d=await r.json();
    if(sym!==symbol||t!==tf) return;
    try{const K=JSON.parse(localStorage.getItem('cv_kc')||'{}');K[sym+'|'+t]={t:Date.now(),b:d.slice(-300).map(x=>[+x[0],+x[1],+x[2],+x[3],+x[4],+x[5],0,0,0,+x[9]])};
      const ks=Object.keys(K).sort((a,b)=>K[b].t-K[a].t);for(const k of ks.slice(4))delete K[k];localStorage.setItem('cv_kc',JSON.stringify(K));}catch(e){}
    /* octubre 2026: la vista del halving (2016–2030) es para velas semanales. Si quedó prendida y el gráfico abre en otra temporalidad
       (al entrar o al cambiar de moneda), las velas quedaban aplastadas en una franja a la izquierda: se apaga sola */
    if(HALV&&t!=='1w'){HALV=false;HVPREV=null;try{localStorage.setItem('cv_halv','0')}catch(_){}['halvBtn','fsHalvBtn'].forEach(id=>{const b=$(id);if(b)b.classList.remove('on');});}
    const same=window.LASTK===sym+'|'+t;window.LASTK=sym+'|'+t;if(!same)CHUSER=false; /* si solo se reconectó (misma moneda y temporalidad), respeta el zoom de la persona */
    candles=d.map(toBar);
    if(candles.length) setPrecision(candles.at(-1).close);
    series.setData(candles); volume.setData(candles.map(volBar)); calcInd(true);
    if(!(same&&CHUSER)){fitView();if(HALV)hvRange();chartKicks();}
    restoreLines();setTimeout(()=>niRender(true),400);
    if(['1d','3d','1w','1M'].includes(t))setTimeout(loadAllHistory,1500);
  }catch(e){$('loading').textContent='No se pudo cargar el gráfico';return;}
  $('loading').style.display='none';if(!window.__bootOK)setTimeout(()=>{window.__bootOK=1;},2500);
  klineWs=new WebSocket(tickers[sym]&&tickers[sym].fut?`wss://fstream.binance.com/market/ws/${sym.toLowerCase()}@kline_${t}`:`${WS}/ws/${sym.toLowerCase()}@kline_${t}`);
  klineWs.onmessage=e=>{
    const k=JSON.parse(e.data).k;
    const b={time:Math.floor(k.t/1000)+TZ,t:k.t,open:+k.o,high:+k.h,low:+k.l,close:+k.c,v:+k.v,tb:+k.V};
    const last=candles.at(-1);
    if(last&&last.time===b.time) candles[candles.length-1]=b; else if(!last||b.time>last.time) candles.push(b);
    series.update(b); volume.update(volBar(b)); calcIndSoon(b.time!==(last&&last.time));WSRE=0;
  };
  /* diciembre 2026: si la conexión en vivo se corta, cada intento fallido espera el doble (3 s, 6 s, 12 s… hasta 1 min) en vez de recargar
     todo el gráfico cada 3 s; con la página en segundo plano espera a que vuelvas */
  klineWs.onclose=()=>{const w=Math.min(6e4,3000*2**Math.min(WSRE,5));WSRE++;const go=()=>{if(sym===symbol&&t===tf)loadChart();};
    setTimeout(()=>{if(!document.hidden)go();else if(!window.WSWAIT){window.WSWAIT=1;document.addEventListener('visibilitychange',function f(){if(!document.hidden){document.removeEventListener('visibilitychange',f);window.WSWAIT=0;go();}});}},w);};
}

// cargar más historial al desplazarse a la izquierda (y, en velas de 1 día o más, toda la historia de la moneda apenas abre)
async function loadOlder(){if(loadingMore||noMore||!candles.length||mode==='a')return false;loadingMore=true;let ok=false;
  const sym=symbol,t=tf,g=CHGEN,end=(candles[0].time-TZ)*1000-1;
  try{const d=await (await fetch(`${KLU(sym)}?symbol=${sym}&interval=${t}&limit=1000&endTime=${end}`)).json();
    if(sym===symbol&&t===tf&&g===CHGEN){if(!Array.isArray(d)||!d.length)noMore=true;else{const older=d.map(toBar).filter(b=>b.time<candles[0].time),n=older.length;if(!n){noMore=true;loadingMore=false;return false;}const range=chart.timeScale().getVisibleLogicalRange();
        candles=older.concat(candles);series.setData(candles);volume.setData(candles.map(volBar));calcInd(true);
        if(range)chart.timeScale().setVisibleLogicalRange({from:range.from+n,to:range.to+n});if(ruler){ruler.a.l+=n;ruler.b.l+=n;}ok=n>=1000;if(n<1000)noMore=true;}}}catch(e){}
  loadingMore=false;return ok;}
async function loadAllHistory(){const t=tf,sym=symbol;for(let k=0;k<8&&t===tf&&sym===symbol;k++){if(!(await loadOlder()))break;}}
chart.timeScale().subscribeVisibleLogicalRangeChange(async r=>{
  if(!r||r.from>20||loadingMore||noMore||!candles.length||mode==='a') return;
  if(r.from<20){await loadOlder();return;}
  loadingMore=true;
  const sym=symbol,t=tf,g=CHGEN,end=(candles[0].time-TZ)*1000-1;
  try{
    const d=await (await fetch(`${KLU(sym)}?symbol=${sym}&interval=${t}&limit=1000&endTime=${end}`)).json();
    if(sym===symbol&&t===tf&&g===CHGEN){
      const older=Array.isArray(d)?d.map(toBar).filter(b=>b.time<candles[0].time):[], n=older.length;
      if(!n) noMore=true;
      else{
        const range=chart.timeScale().getVisibleLogicalRange();
        candles=older.concat(candles);
        series.setData(candles); volume.setData(candles.map(volBar)); calcInd(true);
        if(range) chart.timeScale().setVisibleLogicalRange({from:range.from+n,to:range.to+n});
        if(ruler){ruler.a.l+=n;ruler.b.l+=n;}
      }
    }
  }catch(e){}
  loadingMore=false;
});

/* ---------- temporalidades ---------- */
function renderTfs(){const IAm=mode==='ia',st=IAm?{sh:iaFamState('sh'),tr:iaFamState('tr')}:null;const h=TFS.filter(([v])=>TF_MODE[mode].includes(v)).map(([v,l])=>{let c='',t='';if(IAm){const f=TF_SH.includes(v)?'sh':'tr',z=st[f];c=' tfia tfia-'+f+(z.c?' tfia-'+z.c:'');t=` title="${f==='sh'?'SHOOTER':'TRADING'} de la IA: ${z.txt}"`;}return `<button class="btn${v===tf?' on':''}${c}" data-tf="${v}"${t}>${l}</button>`;}).join('');$('tfs').innerHTML=h;const f=$('fsTfs');if(f)f.innerHTML=h;try{tfBtns();}catch(e){}}
renderTfs();
function tfMark(){['tfs','fsTfs'].forEach(id=>{const el=$(id);if(el)[...el.children].forEach(x=>x.classList.toggle('on',x.dataset.tf===tf));});try{tfBtns();}catch(e){}}
$('tfs').onclick=$('fsTfs').onclick=e=>{const b=e.target.closest('[data-tf]');if(!b)return;e.stopPropagation();try{$('tfPop').hidden=true;$('fsTfPop').hidden=true;}catch(_){}if(b.dataset.tf===tf)return;tf=b.dataset.tf;tfMark();loadChart();};

/* ---------- herramientas ---------- */
const hints={cursor:'Rueda: zoom · Arrastrar: mover · Doble clic en una línea: borrarla',
  ruler:'Toca un punto y arrastra para medir · Esc para salir',
  hline:'Clic en el gráfico para colocar una línea horizontal (después tocala y arrastrala para moverla)',
  tline:'Línea de tendencia: tocá el inicio, arrastrá y soltá en el final (o tocá dos puntos)',
  erase:'Tocá la línea que querés borrar · Esc para cancelar'};
function setTool(t){
  tool=t;
  document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  if($('hint'))$('hint').textContent=hints[t]; // el aviso ya no está en la página: antes esto cortaba setTool y el gráfico no se trababa al dibujarif($('ersTip')){$('ersTip').hidden=t!=='erase';$('ersTip').firstChild.textContent='🧽 Tocá la línea que querés borrar';$('ersAll').hidden=(hlines[symbol]||[]).length+((typeof TLN!=='undefined'&&TLN[symbol])||[]).length<2;}
  chart.applyOptions({handleScroll:{pressedMouseMove:t==='cursor',horzTouchDrag:t==='cursor',vertTouchDrag:t==='cursor'}});
  $('chart').style.touchAction=t==='cursor'?'':'none';
  $('chart').style.cursor=t==='cursor'?'':'crosshair';
  if(t!=='ruler'&&ruler&&ruler.phase===1) ruler=null;
  if(t!=='tline'&&typeof TLnew!=='undefined'&&TLnew){TLnew=null;ovReq();}
  if(t!=='cursor'&&typeof SEL!=='undefined'&&SEL)selSet(null);
  try{const on=(t==='tline'||t==='hline'||t==='ruler')&&coarse();if(on&&!PTR.on)ptrReset();PTR.on=on;PTR.f=null;if(on)ptrAplicar();else{SNAPPT=null;ovReq();}}catch(_){}
}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
/* regla: tocar y arrastrar (como TradingView); también funciona con dos toques */
let rDrag=null,noClick=0;const chartEl=$('chart');
{let d0=null;chartEl.parentElement.addEventListener('pointerdown',e=>{d0={x:e.clientX,y:e.clientY,t:Date.now()};},true);
  chartEl.parentElement.addEventListener('pointerup',e=>{if(!d0)return;const ok=Math.hypot(e.clientX-d0.x,e.clientY-d0.y)<8&&Date.now()-d0.t<500;d0=null;if(!ok||e.target.closest('button,a,input,select,#drwBar,.fsbar,#sovChip,.mes-tip'))return;try{if(typeof PTR!=='undefined'&&PTR.on)return;}catch(_){}mesTip(e);},true);}
const ptLP=e=>{const r=chartEl.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,p=series.coordinateToPrice(y),l=chart.timeScale().coordinateToLogical(x);return p==null||l==null?null:{l,p,x,y};};
chartEl.addEventListener('pointerdown',e=>{
  if(tool!=='ruler'||e.pointerType==='touch'||e.button>0||e.target.closest('.fsbar,.fsind,.fs-exit'))return;
  const pt=ptLP(e);if(!pt)return;e.preventDefault();e.stopPropagation();
  if(ruler&&ruler.phase===1&&!rDrag){ruler.b={l:pt.l,p:pt.p};ruler.phase=2;noClick=performance.now()+500;setTool('cursor');return;}
  ruler={phase:1,a:{l:pt.l,p:pt.p},b:{l:pt.l,p:pt.p}};rDrag={x:pt.x,y:pt.y,id:e.pointerId,moved:false};
  try{chartEl.setPointerCapture(e.pointerId)}catch(_){}
},true);
chartEl.addEventListener('pointermove',e=>{if(!rDrag||e.pointerId!==rDrag.id)return;const pt=ptLP(e);if(!pt)return;e.preventDefault();e.stopPropagation();
  if(Math.hypot(pt.x-rDrag.x,pt.y-rDrag.y)>6)rDrag.moved=true;ruler.b={l:pt.l,p:pt.p};},true);
const rEnd=e=>{if(!rDrag||e.pointerId!==rDrag.id)return;e.stopPropagation();const mv=rDrag.moved;rDrag=null;
  try{chartEl.releasePointerCapture(e.pointerId)}catch(_){}noClick=performance.now()+500;
  if(mv){ruler.phase=2;setTool('cursor');}};
chartEl.addEventListener('pointerup',rEnd,true);chartEl.addEventListener('pointercancel',rEnd,true);
/* regla en celular: tocar un extremo, arrastrar el dedo y soltar en el otro extremo */
let tDrag=null;
const tPt=t=>{const r=chartEl.getBoundingClientRect(),x=t.clientX-r.left,y=t.clientY-r.top,p=series.coordinateToPrice(y),l=chart.timeScale().coordinateToLogical(x);return p==null||l==null?null:{l,p,x,y};};
chartEl.addEventListener('touchstart',e=>{
  if(tool!=='ruler'||e.touches.length!==1||e.target.closest('.fsbar,.fsind,.fs-exit'))return;
  const pt=tPt(e.touches[0]);if(!pt)return;e.preventDefault();e.stopPropagation();
  ruler={phase:1,a:{l:pt.l,p:pt.p},b:{l:pt.l,p:pt.p}};tDrag={x:pt.x,y:pt.y,moved:false};
},{capture:true,passive:false});
chartEl.addEventListener('touchmove',e=>{
  if(!tDrag)return;e.preventDefault();e.stopPropagation();const pt=tPt(e.touches[0]);if(!pt)return;
  if(Math.hypot(pt.x-tDrag.x,pt.y-tDrag.y)>6)tDrag.moved=true;ruler.b={l:pt.l,p:pt.p};
},{capture:true,passive:false});
const tEnd=e=>{if(!tDrag)return;e.preventDefault();e.stopPropagation();const mv=tDrag.moved;tDrag=null;noClick=performance.now()+600;
  if(mv){ruler.phase=2;setTool('cursor');}else ruler=null;};
chartEl.addEventListener('touchend',tEnd,{capture:true,passive:false});chartEl.addEventListener('touchcancel',tEnd,{capture:true,passive:false});


chart.subscribeClick(p=>{
  if(!p.point||performance.now()<noClick) return;
  const price=series.coordinateToPrice(p.point.y);
  const l=chart.timeScale().coordinateToLogical(p.point.x);
  if(price==null||l==null) return;
  if(tool==='erase'){ eraseAt(p.point.y,p.point.x); return; }
  if(tool==='hline'){ const q=snapAt(p.point.x,p.point.y); addLine(q?q.p:price); setTool('cursor'); selSet({k:'h',i:(hlines[symbol]||[]).length-1}); }
  else if(tool==='cursor'&&SEL&&!hitAt(p.point.x,p.point.y)) selSet(null);
  else if(tool==='ruler'){}
  else if(ruler&&ruler.phase===2) ruler=null;
});
chart.subscribeCrosshairMove(p=>{
  if(tool==='ruler'&&ruler&&ruler.phase===1&&p.point){
    const price=series.coordinateToPrice(p.point.y), l=chart.timeScale().coordinateToLogical(p.point.x);
    if(price!=null&&l!=null) ruler.b={l,p:price};
  }
});
chart.subscribeDblClick(p=>{
  if(!p.point) return;
  const arr=hlines[symbol]||[];
  const i=arr.findIndex(h=>Math.abs(series.priceToCoordinate(h.price)-p.point.y)<6);
  if(i>-1){series.removePriceLine(arr[i].line);arr.splice(i,1);saveLines();}
});

/* líneas horizontales */
function addLine(price,save=true){
  const line=series.createPriceLine({price,color:'#1a6bff',lineWidth:1,lineStyle:LightweightCharts.LineStyle.Solid,axisLabelVisible:true,title:''});
  (hlines[symbol]=hlines[symbol]||[]).push({price,line});
  if(save) saveLines();
}
function saveLines(){try{const o={};for(const s in hlines)o[s]=hlines[s].map(h=>h.price);localStorage.setItem('cv_lines',JSON.stringify(o));localStorage.setItem('cv_lines_t',String(Date.now()));}catch(e){}cloudSave(true);}
function restoreLines(){
  for(const s in hlines) hlines[s].forEach(h=>{try{series.removePriceLine(h.line)}catch(e){}});
  let saved={};try{saved=JSON.parse(localStorage.getItem('cv_lines')||'{}')}catch(e){}
  hlines={};(saved[symbol]||[]).forEach(p=>addLine(p,false));try{SEL=null;DRG=null;const b=$('drwBar');if(b)b.hidden=true;}catch(_){}
  for(const s in saved) if(s!==symbol) hlines[s]=saved[s].map(p=>({price:p,line:null}));
}
$('clear').onclick=()=>setTool(tool==='erase'?'cursor':'erase');
function eraseAt(y,x){if(x!=null){const h=hitAt(x,y);if(h&&h.k==='t'){tls().splice(h.i,1);saveTL();selSet(null);setTool('cursor');ovReq();return;}}
  const arr=hlines[symbol]||[];let bi=-1,bd=1e9;
  arr.forEach((h,i)=>{const yy=series.priceToCoordinate(h.price);if(yy!=null&&Math.abs(yy-y)<bd){bd=Math.abs(yy-y);bi=i;}});
  const tol=matchMedia('(pointer:coarse)').matches?24:12;
  if(bi>-1&&bd<=tol){try{series.removePriceLine(arr[bi].line)}catch(e){}arr.splice(bi,1);saveLines();setTool('cursor');return;}
  if(ruler){ruler=null;setTool('cursor');return;}
  $('ersTip').firstChild.textContent=arr.length?'No hay una línea ahí: tocá justo sobre la línea':'No hay líneas en esta moneda';}
$('ersX').onclick=e=>{e.stopPropagation();setTool('cursor');};
$('ersAll').onclick=e=>{e.stopPropagation();(hlines[symbol]||[]).forEach(h=>h.line&&series.removePriceLine(h.line));hlines[symbol]=[];TLN[symbol]=[];saveTL();selSet(null);ruler=null;saveLines();setTool('cursor');};
$('fit').onclick=fitView;
/* ---------- dibujos (octubre 2026, como TradingView): línea de tendencia, mover líneas tocándolas, imán a las velas y precios en el eje ----------
   · Tendencia: tocá el inicio, arrastrá y soltá en el final (o dos toques). Se guarda por moneda con fecha y precio de cada punta.
   · Tocá una línea (horizontal o de tendencia) y arrastrala: se mueve. En la de tendencia, si agarrás una punta se mueve esa punta.
   · Imán 🧲: al mover o colocar, se pega al máximo, mínimo, apertura o cierre de la vela más cercana.
   · Cada punta marca su precio en el eje derecho (y la regla, además, la fecha de cada punta abajo). */
let TLN={},SEL=null,DRG=null,TLnew=null,MAG=true;
try{TLN=JSON.parse(localStorage.getItem('cv_tl')||'{}')||{};MAG=localStorage.getItem('cv_mag')!=='0';}catch(e){}
const coarse=()=>matchMedia('(pointer:coarse)').matches,dTol=()=>coarse()?22:9;
function tToL(t){const n=candles.length;if(!n)return null;const s=tfSeconds();if(t<=candles[0].time)return (t-candles[0].time)/s;if(t>=candles[n-1].time)return n-1+(t-candles[n-1].time)/s;
  let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(candles[m].time<=t)lo=m;else hi=m;}return lo+(t-candles[lo].time)/((candles[hi].time-candles[lo].time)||1);}
function lToT(l){const n=candles.length,s=tfSeconds();if(!n)return 0;if(l<=0)return candles[0].time+l*s;if(l>=n-1)return candles[n-1].time+(l-(n-1))*s;const i=Math.floor(l);return candles[i].time+(l-i)*(candles[i+1].time-candles[i].time);}
const ptXY=q=>{const l=tToL(q.t);if(l==null)return null;const x=chart.timeScale().logicalToCoordinate(l),y=series.priceToCoordinate(q.p);return x==null||y==null?null:{x,y};};
/* imán (27/11/2026, como el "imán fuerte" de TradingView): antes miraba solo la vela que quedaba justo debajo del dedo y solo en vertical,
   así que si no apuntabas exacto no agarraba la punta. Ahora busca en las velas vecinas (radio de ~40 px con el dedo, ~22 px con mouse)
   el MÁXIMO o MÍNIMO más cercano en distancia real (x e y); apertura y cierre también valen pero con menos prioridad.
   Si no hay ninguna punta cerca, el punto queda libre. Mientras dibujás, un círculo marca dónde se va a pegar. */
var SNAPPT=null;
function snapAt(x,y,mag=MAG){const ts=chart.timeScale();let l=ts.coordinateToLogical(x),p=series.coordinateToPrice(y);if(l==null||p==null)return null;
  if(mag&&candles.length){const R=coarse()?40:22,x0=ts.logicalToCoordinate(Math.round(l)),x1=ts.logicalToCoordinate(Math.round(l)+1),bw=Math.max(1,Math.abs((x1??(x0||0)+6)-(x0||0))),k=Math.min(30,Math.ceil(R/bw)+1);
    let best=null,bd=1e9;const c0=Math.round(l);
    for(let i=Math.max(0,c0-k);i<=Math.min(candles.length-1,c0+k);i++){const b=candles[i],xx=ts.logicalToCoordinate(i);if(xx==null||Math.abs(xx-x)>R)continue;
      /* las puntas que son máximo o mínimo de su zona (más alta/baja que 2 velas a cada lado) tienen prioridad: es donde se apoyan las líneas */
      const piv=(f,cmp)=>{for(let q=1;q<=2;q++){const A=candles[i-q],Z=candles[i+q];if((A&&!cmp(b[f],A[f]))||(Z&&!cmp(b[f],Z[f])))return false;}return true;};
      const yh=series.priceToCoordinate(b.high),yl=series.priceToCoordinate(b.low),dentro=yh!=null&&yl!=null&&y>=yh&&y<=yl;
      for(const [v,w] of [[b.high,piv('high',(u,v)=>u>=v)?.65:1],[b.low,piv('low',(u,v)=>u<=v)?.65:1],[b.open,dentro?1.5:9],[b.close,dentro?1.5:9]]){const yy=series.priceToCoordinate(v);if(yy==null)continue;const d=Math.hypot(xx-x,yy-y)*w;if(d<bd){bd=d;best={i,v};}}}
    if(best&&bd<=R){p=best.v;l=best.i;}}
  return {t:lToT(l),p,l,x:ts.logicalToCoordinate(l),y:series.priceToCoordinate(p)};}
const tls=()=>TLN[symbol]||(TLN[symbol]=[]);
function saveTL(){try{localStorage.setItem('cv_tl',JSON.stringify(TLN));localStorage.setItem('cv_lines_t',String(Date.now()));}catch(e){}try{cloudSave(true);}catch(_){}}
const segD=(px,py,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy;let k=L?((px-a.x)*dx+(py-a.y)*dy)/L:0;k=Math.max(0,Math.min(1,k));return Math.hypot(px-(a.x+k*dx),py-(a.y+k*dy));};
/* qué dibujo hay bajo el dedo o el mouse */
function hitAt(x,y){const tol=dTol();let best=null,bd=1e9;
  tls().forEach((L,i)=>{const a=ptXY(L.a),b=ptXY(L.b);if(!a||!b)return;const da=Math.hypot(x-a.x,y-a.y),db=Math.hypot(x-b.x,y-b.y),ds=segD(x,y,a,b);
    if(da<=tol&&da<bd){bd=da-1;best={k:'t',i,part:'a'};}if(db<=tol&&db<bd){bd=db-1;best={k:'t',i,part:'b'};}if(ds<=tol&&ds<bd){bd=ds;best={k:'t',i,part:'all'};}});
  (hlines[symbol]||[]).forEach((h,i)=>{const yy=series.priceToCoordinate(h.price);if(yy==null)return;const d=Math.abs(yy-y);if(d<=tol&&d<bd){bd=d;best={k:'h',i};}});
  return best;}
function hlStyle(){(hlines[symbol]||[]).forEach((h,i)=>{try{h.line&&h.line.applyOptions({lineWidth:SEL&&SEL.k==='h'&&SEL.i===i?2:1,color:SEL&&SEL.k==='h'&&SEL.i===i?'#64b5f6':'#1a6bff'});}catch(_){}});}
function selSet(s){SEL=s;hlStyle();const b=$('drwBar');if(b)b.hidden=!SEL;ovReq();}
function selDel(){if(!SEL)return;if(SEL.k==='t'){tls().splice(SEL.i,1);saveTL();}else{const arr=hlines[symbol]||[],h=arr[SEL.i];if(h){try{series.removePriceLine(h.line)}catch(_){}arr.splice(SEL.i,1);saveLines();}}selSet(null);}
const scrollLock=on=>{try{chart.applyOptions({handleScroll:on?false:{mouseWheel:true,pressedMouseMove:tool==='cursor',horzTouchDrag:tool==='cursor',vertTouchDrag:tool==='cursor'},handleScale:on?false:true});}catch(_){}};
/* arrastre: empieza, se mueve, termina */
function drgStart(h,x,y){const p0=snapAt(x,y,false);if(!p0)return false;DRG={h,x0:x,y0:y,l0:p0.l,p0:p0.p,moved:false};
  if(h.k==='t'){const L=tls()[h.i];DRG.o={a:{...L.a},b:{...L.b}};}else DRG.o=(hlines[symbol]||[])[h.i].price;
  selSet({k:h.k,i:h.i});scrollLock(true);return true;}
function drgMove(x,y){if(!DRG)return;if(Math.hypot(x-DRG.x0,y-DRG.y0)>3)DRG.moved=true;const h=DRG.h;
  if(h.k==='h'){const q=snapAt(x,y);if(!q)return;const H=(hlines[symbol]||[])[h.i];if(!H)return;H.price=q.p;try{H.line.applyOptions({price:q.p});}catch(_){}}
  else{const L=tls()[h.i];if(!L)return;if(h.part==='all'){const q=snapAt(x,y,false);if(!q)return;const dl=q.l-DRG.l0,dp=q.p-DRG.p0;
      L.a={t:lToT(tToL(DRG.o.a.t)+dl),p:DRG.o.a.p+dp};L.b={t:lToT(tToL(DRG.o.b.t)+dl),p:DRG.o.b.p+dp};}
    else{const q=snapAt(x,y);if(q)L[h.part]={t:q.t,p:q.p};}}
  ovReq();}
function drgEnd(){if(!DRG)return;const h=DRG.h;DRG=null;scrollLock(false);if(h.k==='h')saveLines();else saveTL();noClick=performance.now()+400;ovReq();}
/* crear una línea de tendencia */
function tlStart(x,y){const q=snapAt(x,y);if(!q)return;if(TLnew&&TLnew.wait){TLnew.b={t:q.t,p:q.p};tlDone();return;}TLnew={a:{t:q.t,p:q.p},b:{t:q.t,p:q.p},x0:x,y0:y,moved:false};scrollLock(true);ovReq();}
function tlMove(x,y){if(!TLnew)return;if(Math.hypot(x-TLnew.x0,y-TLnew.y0)>6)TLnew.moved=true;const q=snapAt(x,y);if(q){TLnew.b={t:q.t,p:q.p};SNAPPT=MAG&&q.x!=null&&q.y!=null?{x:q.x,y:q.y}:null;}ovReq();}
function tlUp(){SNAPPT=null;if(!TLnew)return;if(TLnew.moved||TLnew.wait)tlDone();else{TLnew.wait=true;scrollLock(false);}}
function tlDone(){const L={a:TLnew.a,b:TLnew.b};TLnew=null;scrollLock(false);noClick=performance.now()+500;if(Math.abs(L.a.t-L.b.t)<1&&Math.abs(L.a.p-L.b.p)<1e-12){ovReq();return;}
  tls().push(L);saveTL();setTool('cursor');selSet({k:'t',i:tls().length-1});}
/* eventos: mouse (pointer) y dedo (touch), antes que el gráfico */
const evXY=e=>{const r=chartEl.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
const offChart=e=>e.target.closest('.fsbar,.fsind,.fs-exit,#drwBar,.legend button');
chartEl.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.button>0||offChart(e))return;const {x,y}=evXY(e);
  if(tool==='tline'){e.preventDefault();e.stopPropagation();tlStart(x,y);try{chartEl.setPointerCapture(e.pointerId)}catch(_){}return;}
  if(tool!=='cursor')return;const h=hitAt(x,y);if(!h){if(SEL)selSet(null);return;}e.preventDefault();e.stopPropagation();if(drgStart(h,x,y))try{chartEl.setPointerCapture(e.pointerId)}catch(_){}},true);
chartEl.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const {x,y}=evXY(e);
  if(DRG){e.preventDefault();e.stopPropagation();drgMove(x,y);return;}if(TLnew){tlMove(x,y);return;}
  if(tool==='cursor'){const h=hitAt(x,y);chartEl.style.cursor=h?(h.k==='h'?'ns-resize':h.part==='all'?'move':'pointer'):'';}},true);
const pUp=e=>{if(e.pointerType==='touch')return;try{chartEl.releasePointerCapture(e.pointerId)}catch(_){}if(DRG){e.stopPropagation();drgEnd();}else if(TLnew)tlUp();};
chartEl.addEventListener('pointerup',pUp,true);chartEl.addEventListener('pointercancel',pUp,true);
/* en el celular (octubre 2026): una línea solo se arrastra si antes la tocaste para elegirla. Pasar el dedo mueve el gráfico como siempre,
   aunque pase por encima de una línea; un toque corto la elige (o suelta la elegida si tocás en otro lado). */
let tapC=null;
const hitSel=(x,y)=>{if(!SEL)return null;const h=hitAt(x,y);if(h&&h.k===SEL.k&&h.i===SEL.i)return h;
  if(SEL.k==='t'){const L=tls()[SEL.i];if(!L)return null;const a=ptXY(L.a),b=ptXY(L.b),tol=dTol()+6;if(!a||!b)return null;
    if(Math.hypot(x-a.x,y-a.y)<=tol)return {k:'t',i:SEL.i,part:'a'};if(Math.hypot(x-b.x,y-b.y)<=tol)return {k:'t',i:SEL.i,part:'b'};if(segD(x,y,a,b)<=tol)return {k:'t',i:SEL.i,part:'all'};}
  else{const H=(hlines[symbol]||[])[SEL.i],yy=H&&series.priceToCoordinate(H.price);if(yy!=null&&Math.abs(yy-y)<=dTol()+6)return {k:'h',i:SEL.i};}return null;};
chartEl.addEventListener('touchstart',e=>{tapC=null;if(e.touches.length!==1||offChart(e))return;const {x,y}=evXY(e.touches[0]);
  if(tool==='tline'){e.preventDefault();e.stopPropagation();tlStart(x,y);return;}
  if(tool!=='cursor')return;const hs=hitSel(x,y);if(hs){e.preventDefault();e.stopPropagation();drgStart(hs,x,y);return;}
  tapC={x,y,t:performance.now()};},{capture:true,passive:false});
chartEl.addEventListener('touchmove',e=>{if(tapC&&e.touches[0]){const {x,y}=evXY(e.touches[0]);if(Math.hypot(x-tapC.x,y-tapC.y)>8)tapC=null;}
  if(!DRG&&!TLnew)return;e.preventDefault();e.stopPropagation();const {x,y}=evXY(e.touches[0]);if(DRG)drgMove(x,y);else tlMove(x,y);},{capture:true,passive:false});
const tUp=e=>{if(DRG){e.preventDefault();e.stopPropagation();drgEnd();return;}if(TLnew){e.preventDefault();e.stopPropagation();tlUp();return;}
  const c=tapC;tapC=null;if(!c||tool!=='cursor'||performance.now()-c.t>450)return;const h=hitAt(c.x,c.y);
  if(h){selSet({k:h.k,i:h.i});noClick=performance.now()+400;}else if(SEL)selSet(null);};
chartEl.addEventListener('touchend',tUp,{capture:true,passive:false});chartEl.addEventListener('touchcancel',tUp,{capture:true,passive:false});
/* diciembre 2026 · PUNTERO COMO TRADINGVIEW (solo con el dedo y solo con las herramientas de dibujo: línea, horizontal y regla).
   El dedo no apunta donde toca: mueve una cruz como un touchpad, así el dedo nunca tapa el punto. Un toque corto fija el punto donde está la cruz
   (con el imán, en la punta de vela más cercana). La cruz muestra su precio en el eje de la derecha y su fecha abajo. */
var PTR={on:false,x:0,y:0,f:null};
const ptrDib=()=>tool==='tline'||tool==='hline'||tool==='ruler';
const ptrArea=()=>{const W=chartEl.clientWidth-(chart.priceScale('right').width()||0),pH=chartEl.clientHeight-(chart.timeScale().height()||0);let b=0;try{b=paneG().block||0;}catch(_){}return {W,H:pH*(1-b)};};
function ptrReset(){const {W,H}=ptrArea();PTR.x=W*.55;PTR.y=H*.45;}
function ptrQ(){return snapAt(PTR.x,PTR.y)||snapAt(PTR.x,PTR.y,false);}
function ptrAplicar(){const q=ptrQ();if(!q)return;if(TLnew&&TLnew.wait){TLnew.b={t:q.t,p:q.p};}if(tool==='ruler'&&ruler&&ruler.phase===1)ruler.b={l:q.l,p:q.p};
  SNAPPT=MAG&&q.x!=null&&q.y!=null?{x:q.x,y:q.y}:null;ovReq();}
function ptrToque(){const q=ptrQ();if(!q)return;noClick=performance.now()+500;
  if(tool==='hline'){addLine(q.p);setTool('cursor');selSet({k:'h',i:(hlines[symbol]||[]).length-1});return;}
  if(tool==='tline'){if(TLnew&&TLnew.wait){TLnew.b={t:q.t,p:q.p};tlDone();}else{TLnew={a:{t:q.t,p:q.p},b:{t:q.t,p:q.p},x0:PTR.x,y0:PTR.y,moved:false,wait:true};ovReq();}return;}
  if(tool==='ruler'){if(ruler&&ruler.phase===1){ruler.b={l:q.l,p:q.p};ruler.phase=2;setTool('cursor');}else ruler={phase:1,a:{l:q.l,p:q.p},b:{l:q.l,p:q.p}};ovReq();}}
{const host=chartEl.parentElement||chartEl,act=e=>PTR.on&&ptrDib()&&!e.target.closest('button,a,input,select,#drwBar,.fsbar,.fs-exit');
  host.addEventListener('touchstart',e=>{if(!act(e))return;if(e.touches.length!==1){PTR.f=null;return;}e.preventDefault();e.stopPropagation();const t=e.touches[0];PTR.f={x:t.clientX,y:t.clientY,cx:PTR.x,cy:PTR.y,moved:false,t:performance.now()};},{capture:true,passive:false});
  host.addEventListener('touchmove',e=>{if(!act(e)||!PTR.f)return;e.preventDefault();e.stopPropagation();const t=e.touches[0],dx=t.clientX-PTR.f.x,dy=t.clientY-PTR.f.y;if(Math.hypot(dx,dy)>6)PTR.f.moved=true;
    const {W,H}=ptrArea();PTR.x=Math.max(2,Math.min(W-2,PTR.f.cx+dx));PTR.y=Math.max(2,Math.min(H-2,PTR.f.cy+dy));ptrAplicar();},{capture:true,passive:false});
  const fin=e=>{if(!act(e)||!PTR.f)return;e.preventDefault();e.stopPropagation();const f=PTR.f;PTR.f=null;if(!f.moved&&performance.now()-f.t<500)ptrToque();ovReq();};
  host.addEventListener('touchend',fin,{capture:true,passive:false});host.addEventListener('touchcancel',e=>{PTR.f=null;},{capture:true,passive:true});}
function ptrDraw(c){if(!PTR.on||!ptrDib())return;const {W,H}=ptrArea(),q=ptrQ(),x=PTR.x,y=PTR.y;c.save();c.strokeStyle='rgba(220,225,235,.75)';c.lineWidth=1;c.setLineDash([4,4]);
  c.beginPath();c.moveTo(0,y+.5);c.lineTo(W,y+.5);c.moveTo(x+.5,0);c.lineTo(x+.5,H);c.stroke();c.setLineDash([]);
  c.fillStyle='#fff';c.beginPath();c.arc(x,y,3.5,0,7);c.fill();c.strokeStyle='#1a6bff';c.lineWidth=2;c.stroke();c.restore();
  const pr=series.coordinateToPrice(y);if(pr!=null)tagP(c,y,pr,'#2a2e39');if(q&&q.t)tagT(c,x,q.t,'#2a2e39');
  const msg=tool==='ruler'?(ruler&&ruler.phase===1?'Mové la cruz y tocá para terminar la medición':'Arrastrá el dedo para mover la cruz · tocá para empezar a medir'):tool==='tline'?(TLnew&&TLnew.wait?'Mové la cruz y tocá para el segundo punto':'Arrastrá el dedo para mover la cruz · tocá para el primer punto'):'Arrastrá el dedo para mover la cruz · tocá para poner la línea';
  c.save();c.font='600 11.5px system-ui,sans-serif';const tw=c.measureText(msg).width+16,bx=Math.max(4,(W-tw)/2);c.fillStyle='rgba(20,24,34,.88)';c.fillRect(bx,6,tw,22);c.fillStyle='#e6e8ee';c.textAlign='center';c.textBaseline='middle';c.fillText(msg,bx+tw/2,17);c.restore();}
chart.subscribeCrosshairMove(p=>{if(TLnew&&TLnew.wait&&p.point){const q=snapAt(p.point.x,p.point.y);if(q){TLnew.b={t:q.t,p:q.p};ovReq();}}
  const dib=tool==='tline'||tool==='hline'||tool==='ruler';const n=dib&&MAG&&p.point?snapAt(p.point.x,p.point.y):null;const prev=SNAPPT;SNAPPT=n&&n.x!=null&&n.y!=null?{x:n.x,y:n.y}:null;if(prev||SNAPPT)ovReq();});
/* barra del dibujo elegido: borrar o soltar */
{const b=document.createElement('div');b.id='drwBar';b.hidden=true;b.innerHTML='<button type="button" data-d="del" title="Borrar este dibujo">🗑 Borrar</button><button type="button" data-d="x" title="Soltar">✕</button>';
  chartEl.appendChild(b);b.onclick=e=>{e.stopPropagation();const d=e.target.closest('[data-d]');if(!d)return;if(d.dataset.d==='del')selDel();else selSet(null);};
  ['pointerdown','touchstart'].forEach(ev=>b.addEventListener(ev,e=>e.stopPropagation(),{passive:true}));}
function magRender(){document.querySelectorAll('[data-mag]').forEach(b=>{b.classList.toggle('on',MAG);b.title=MAG?'Imán activado: las líneas se pegan a las velas':'Imán desactivado';});}
document.addEventListener('click',e=>{const b=e.target.closest('[data-mag]');if(!b)return;MAG=!MAG;try{localStorage.setItem('cv_mag',MAG?'1':'0')}catch(_){}magRender();});
/* etiquetas en los ejes */
function tagP(c,y,p,bg){const ps=chart.priceScale('right').width();if(!ps||y==null)return;const W=chartEl.clientWidth,H=chartEl.clientHeight-chart.timeScale().height();if(y<0||y>H)return;
  c.font='600 11px system-ui,sans-serif';c.fillStyle=bg;c.fillRect(W-ps,y-9,ps,18);c.fillStyle='#fff';c.textAlign='left';c.textBaseline='middle';c.fillText(fp(p),W-ps+4,y);}
function tagT(c,x,t,bg){const th=chart.timeScale().height();if(!th||x==null)return;const W=chartEl.clientWidth-chart.priceScale('right').width(),H=chartEl.clientHeight;if(x<0||x>W)return;
  const s=new Date(t*1000).toLocaleString('es-AR',{timeZone:'UTC',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
  c.font='600 11px system-ui,sans-serif';const tw=c.measureText(s).width+12,bx=Math.max(0,Math.min(W-tw,x-tw/2));c.fillStyle=bg;c.fillRect(bx,H-th,tw,th);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.fillText(s,bx+tw/2,H-th/2);}
function drawDrawings(c){try{ptrDraw(c);}catch(_){}if(SNAPPT&&MAG&&(tool==='tline'||tool==='hline'||tool==='ruler')){c.save();c.strokeStyle='#ffca28';c.lineWidth=2;c.beginPath();c.arc(SNAPPT.x,SNAPPT.y,6,0,7);c.stroke();c.fillStyle='rgba(255,202,40,.35)';c.fill();c.restore();}
  const all=tls().map((L,i)=>[L,i]);if(TLnew)all.push([TLnew,-1]);
  for(const [L,i] of all){const a=ptXY(L.a),b=ptXY(L.b);if(!a||!b)continue;const sel=(SEL&&SEL.k==='t'&&SEL.i===i)||i<0,col=sel?'#64b5f6':'#1a6bff';
    c.strokeStyle=col;c.lineWidth=sel?2.5:1.6;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
    for(const q of [a,b]){c.beginPath();c.arc(q.x,q.y,sel?(coarse()?7:5):3,0,Math.PI*2);c.fillStyle=sel?'#0b1220':col;c.fill();c.lineWidth=2;c.strokeStyle=col;c.stroke();}
    tagP(c,a.y,L.a.p,col);tagP(c,b.y,L.b.p,col);if(sel){tagT(c,a.x,L.a.t,col);tagT(c,b.x,L.b.t,col);}}
  if(SEL&&SEL.k==='h'){const H=(hlines[symbol]||[])[SEL.i];if(H){const y=series.priceToCoordinate(H.price),W=chartEl.clientWidth-chart.priceScale('right').width();if(y!=null){c.beginPath();c.arc(W/2,y,coarse()?7:5,0,Math.PI*2);c.fillStyle='#0b1220';c.fill();c.lineWidth=2;c.strokeStyle='#64b5f6';c.stroke();}}}}

/* pantalla completa */
function setFs(on){document.body.classList.toggle('fs-on',on);$('fsExit').hidden=!on;if(!on)$('fsInd').hidden=true;if(on){tfMark();$('fsLog').classList.toggle('on',$('logBtn').classList.contains('on'));fsOhlcLast();const t=$('fsTfs').querySelector('.on');if(t)t.scrollIntoView({inline:'center',block:'nearest'});}}
$('fsClear').onclick=()=>$('clear').click();
$('semBtn').onclick=e=>{e.stopPropagation();semToggle();};
$('fsLog').onclick=e=>{e.stopPropagation();$('logBtn').click();$('fsLog').classList.toggle('on',$('logBtn').classList.contains('on'));};
$('fsFit').onclick=e=>{e.stopPropagation();$('fit').click();};
/* como en TradingView: botón » para volver a la última vela cuando te moviste hacia atrás, y precios O/H/L/C de la vela bajo el cursor */
$('fsLive').onclick=e=>{e.stopPropagation();chart.timeScale().scrollToRealTime();};
chart.timeScale().subscribeVisibleLogicalRangeChange(r=>{const b=$('fsLive');if(!b||!r)return;let n=0;try{n=series.data().length}catch(_){}b.hidden=!(n&&r.to<n-3);});
function fsOhlcSet(b,prev){const el=$('fsOhlc');if(!el)return;if(!b||b.open==null){el.innerHTML='';return;}const d=x=>(+x).toFixed(dec(b.close)),ch=prev&&prev.close?(b.close/prev.close-1)*100:(b.close/b.open-1)*100,col=ch>=0?'#20b26c':'#ef454a';
  el.innerHTML=`<span class="fsym">${(symbol||'').replace(/USDT$/,'')}<small>${/USDT$/.test(symbol||'')?'/USDT':''}</small></span>A <b>${d(b.open)}</b> M <b>${d(b.high)}</b> m <b>${d(b.low)}</b> C <b style="color:${col}">${d(b.close)}</b> <span style="color:${col}">${ch>=0?'+':''}${ch.toFixed(2)}%</span>`;}
function fsOhlcLast(){let a=[];try{a=series.data()}catch(_){}fsOhlcSet(a[a.length-1],a[a.length-2]);}
let fsHov=false;setInterval(()=>{if(!fsHov&&document.body.classList.contains('fs-on'))fsOhlcLast();},1000);
chart.subscribeCrosshairMove(p=>{if(!document.body.classList.contains('fs-on'))return;const b=p&&p.seriesData&&p.seriesData.get(series);fsHov=!!b;if(!b){fsOhlcLast();return;}
  let a=[];try{a=series.data()}catch(_){}const i=p.logical!=null?Math.round(p.logical):-1;fsOhlcSet(b,i>0?a[i-1]:null);});
$('fsIndBtn').onclick=e=>{e.stopPropagation();$('fsInd').hidden=!$('fsInd').hidden;};
$('fs').onclick=async()=>{
  if(document.body.classList.contains('fs-on')){$('fsExit').click();return;}
  const el=$('chartWrap');setFs(true);
  /* octubre 2026: en pantallas táctiles no se usa la pantalla completa del navegador (muestra un aviso abajo que tapa la temporalidad y el buscador);
     el gráfico ocupa toda la pantalla igual, con la barra propia de la página */
  if(!matchMedia('(pointer:coarse)').matches){try{if(el.requestFullscreen)await el.requestFullscreen();else if(el.webkitRequestFullscreen)el.webkitRequestFullscreen();}catch(e){}}
  try{screen.orientation.unlock()}catch(e){} // se queda en vertical; gira solo si el celular tiene la rotación automática activada
};
$('fsExit').onclick=()=>{try{if(document.fullscreenElement)document.exitFullscreen();}catch(e){}try{screen.orientation.unlock()}catch(e){}setFs(false);};
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('fs-on')){try{screen.orientation.unlock()}catch(e){}setFs(false);}});

/* atajos */
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT') return;
  const k=e.key.toLowerCase();
  if(k==='escape'){ruler=null;TLnew=null;selSet(null);setTool('cursor');}
  else if(k==='r') setTool('ruler');
  else if(k==='h') setTool('hline');
  else if(k==='t') setTool('tline');
  else if((k==='delete'||k==='backspace')&&SEL) selDel();
  else if(k==='f') $('fs').click();
});

/* ---------- dibujo de la regla ---------- */
const cv=$('overlay'), ctx=cv.getContext('2d');
function tfSeconds(){const n=parseInt(tf),u=tf.slice(-1);return n*({m:60,h:3600,d:86400,w:604800,M:2592000}[u]);}
function dur(s){const d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
  return [d&&d+'d',h&&h+'h',m&&m+'m'].filter(Boolean).join(' ')||'0m';}
/* octubre 2026 · rendimiento: el dibujo de encima del gráfico (indicadores propios, regla) ya no se rehace en cada cuadro (60 veces por
   segundo), solo cuando algo cambió: zoom o desplazamiento, cursor, datos nuevos, tamaño, o como mucho una vez por segundo. */
let ovDirty=true,ovLast=0;const ovReq=()=>{ovDirty=true;};
function draw(){const now=performance.now();if(!ovDirty&&now-ovLast<1000||document.hidden||!chartVis()){requestAnimationFrame(draw);return;} // en otra pestaña no se dibujaovDirty=false;ovLast=now;
  const w=$('chart').clientWidth,h=$('chart').clientHeight,dpr=devicePixelRatio||1;
  if(cv.width!==w*dpr||cv.height!==h*dpr){cv.width=w*dpr;cv.height=h*dpr;cv.style.width=w+'px';cv.style.height=h+'px';}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  try{drawInd(ctx,w,h);}catch(e){console.error(e);}
  try{if(HALV)drawHalving(ctx,w,h);}catch(e){}
  try{drawDrawings(ctx);}catch(e){}
  if(ruler){
    const ts=chart.timeScale();
    const x1=ts.logicalToCoordinate(ruler.a.l),x2=ts.logicalToCoordinate(ruler.b.l);
    const y1=series.priceToCoordinate(ruler.a.p),y2=series.priceToCoordinate(ruler.b.p);
    if(x1!=null&&x2!=null&&y1!=null&&y2!=null){
      const up=ruler.b.p>=ruler.a.p, col=up?'38,166,154':'239,83,80';
      ctx.fillStyle=`rgba(${col},.18)`;ctx.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));
      ctx.strokeStyle=`rgb(${col})`;ctx.lineWidth=1.5;
      const mx=(x1+x2)/2,my=(y1+y2)/2;
      arrow(mx,y1,mx,y2);arrow(x1,my,x2,my);
      const dp=ruler.b.p-ruler.a.p,pct=dp/ruler.a.p*100,bars=Math.round(ruler.b.l-ruler.a.l);
      const lines=[`${dp>=0?'+':'−'}${fp(Math.abs(dp))} (${fpct(pct)})`,`${bars} velas, ${dur(Math.abs(bars)*tfSeconds())}`];
      ctx.font='600 12px system-ui,sans-serif';
      const bw=Math.max(...lines.map(s=>ctx.measureText(s).width))+20,bh=44;
      let bx=mx-bw/2,by=up?Math.min(y1,y2)-bh-8:Math.max(y1,y2)+8;
      bx=Math.max(4,Math.min(w-bw-4,bx));by=Math.max(4,Math.min(h-bh-4,by));
      ctx.fillStyle=`rgb(${col})`;rr(bx,by,bw,bh,6);ctx.fill();
      ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(lines[0],bx+bw/2,by+14);ctx.font='12px system-ui,sans-serif';ctx.fillText(lines[1],bx+bw/2,by+31);
      /* octubre 2026: cada punta de la regla marca su precio en el eje derecho y su fecha abajo (como TradingView) */
      for(const [x,y] of [[x1,y1],[x2,y2]]){ctx.beginPath();ctx.arc(x,y,3.5,0,Math.PI*2);ctx.fillStyle=`rgb(${col})`;ctx.fill();}
      tagP(ctx,y1,ruler.a.p,'#1a6bff');tagP(ctx,y2,ruler.b.p,'#1a6bff');tagT(ctx,x1,lToT(ruler.a.l),'#1a6bff');tagT(ctx,x2,lToT(ruler.b.l),'#1a6bff');
    }
  }
  requestAnimationFrame(draw);
}
function arrow(x1,y1,x2,y2){
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  const a=Math.atan2(y2-y1,x2-x1);if(Math.hypot(x2-x1,y2-y1)<10)return;
  ctx.beginPath();ctx.moveTo(x2,y2);ctx.lineTo(x2-7*Math.cos(a-.5),y2-7*Math.sin(a-.5));
  ctx.moveTo(x2,y2);ctx.lineTo(x2-7*Math.cos(a+.5),y2-7*Math.sin(a+.5));ctx.stroke();
}
try{chart.timeScale().subscribeVisibleLogicalRangeChange(ovReq);chart.subscribeCrosshairMove(ovReq);chart.timeScale().subscribeSizeChange&&chart.timeScale().subscribeSizeChange(ovReq);}catch(e){}
['pointerdown','pointermove','wheel','touchmove'].forEach(ev=>$('chart').addEventListener(ev,ovReq,{passive:true}));addEventListener('resize',ovReq);
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
try{magRender();}catch(_){}
requestAnimationFrame(draw);

/* ---------- lista y buscador ---------- */
async function loadTickers(){
  /* rapidez: muestra al instante los precios de la última visita (se reemplazan en 1 o 2 s) */
  try{const c=JSON.parse(localStorage.getItem('cv_tk')||'null');if(c&&Date.now()-c.t<3*864e5&&!Object.keys(tickers).length){for(const [s,c1,p,h,l,q,f] of c.d)tickers[s]={s,c:c1,p,h,l,q,...(f?{fut:true}:{})};renderList();updateTop();}}catch(e){}
  try{
    const d=await (await fetch(`${API}/ticker/24hr`)).json();
    d.filter(t=>t.symbol.endsWith('USDT')&&+t.quoteVolume>0&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.symbol))
     .forEach(t=>tickers[t.symbol]={s:t.symbol,c:+t.lastPrice,p:+t.priceChangePercent,h:+t.highPrice,l:+t.lowPrice,q:+t.quoteVolume});
  }catch(e){$('list').innerHTML='<div style="padding:16px;color:var(--mut)">No se pudo conectar con Binance.</div>';return;}
  renderList();updateTop();connectTickers();loadFutOnly();setInterval(loadFutOnly,15000);loadBybit();setInterval(loadBybit,6e4);
  setTimeout(tkSave,20000);setInterval(tkSave,5*6e4);
}
function tkSave(){try{const L=Object.values(tickers).filter(t=>!t.kind).sort((a,b)=>b.q-a.q).slice(0,700).map(t=>[t.s,t.c,t.p,t.h,t.l,Math.round(t.q),t.fut?1:0]);if(L.length>50)localStorage.setItem('cv_tk',JSON.stringify({t:Date.now(),d:L}));}catch(e){}}
/* suma las monedas que están solo en futuros perpetuos (USDT) y actualiza su precio cada 15 s */
async function loadFutOnly(){try{const d=await getJ('https://fapi.binance.com/fapi/v1/ticker/24hr');let add=false;
  for(const t of d){const s=t.symbol;if(!/^[A-Z0-9]+USDT$/.test(s)||!(+t.quoteVolume>0))continue;const o=tickers[s];
    if(o&&!o.fut)continue;if(!o)add=true;tickers[s]={s,c:+t.lastPrice,p:+t.priceChangePercent,h:+t.highPrice,l:+t.lowPrice,q:+t.quoteVolume,fut:true};}
  if(add&&mode!=='a')renderList();}catch(e){}}
function renderList(){
  const q=$('q').value.trim().toUpperCase();
  let arr=LISTF==='by'?Object.values(tickers).filter(t=>t.by):Object.values(mode==='a'?STK:tickers).filter(t=>t.kind!=='ETF');
  if(q) arr=arr.filter(t=>t.s.replace('USDT','').includes(q)||(t.n&&String(t.n).toUpperCase().includes(q))).sort((a,b)=>(b.s.startsWith(q)-a.s.startsWith(q))||b.q-a.q);
  else arr.sort((a,b)=>b.q-a.q);
  if(favOnly) arr=arr.filter(t=>favs.has(t.s));
  LISTALL=arr.length;arr=arr.slice(0,q?Math.min(400,LISTN):LISTN);
  const rf=favOnly&&typeof lstRsi==='function',rtf=(typeof LSTTF!=='undefined'&&LSTTF.fav)||'1d';$('list').classList.toggle('wr',rf);$('lhead').classList.toggle('wr',rf);
  $('lhead').innerHTML=`<span>Par</span><span>Precio</span><span>24h</span>${rf?`<span>RSI ${rtf==='1w'?'1 sem':rtf}</span>`:''}`;
  $('list').innerHTML=arr.map(t=>`<div class="row${t.s===symbol?' active':''}" data-s="${t.s}">
    <span><i class="star${favs.has(t.s)?' on':''}" data-star="${t.s}" title="Favorita">★</i>${icoHTML(t.s)}<b>${t.n||t.s.replace('USDT','')}</b>${nomDe(t.s)?`<em class="row-nm">${esc(nomDe(t.s))}</em>`:''}<small>${t.kind?' '+(t.ex||'NYSE')+(t.kind==='BONO'?' bono':t.kind==='LETRA'?' letra':t.kind==='ON'?' ON':''):t.by?' · Bybit '+(t.by==='ETF'?'ETF':'acción'):t.fut?'/USDT · perp':'/USDT'}</small></span>
    <span data-c>${fp(t.c,t.s)}</span><span data-p class="${t.p>=0?'up':'dn'}">${fpct(t.p)}</span>${rf?(v=>v==null?'<span class="rsx xs mut">…</span>':`<span class="rsx xs" style="background:${rsiColor(v)}" title="RSI 14 de ${rtf} (se cambia en el menú ☰ › Mis listas › Favoritos)">${Math.round(v)}</span>`)(lstRsi(t.s,rtf)):''}</div>`).join('')
    ||`<div style="padding:16px;color:var(--mut)">${favOnly?'Toca la ★ de una moneda para agregarla a tus favoritas.':'Sin resultados'}</div>`;
  ROWS=new Map();for(const r of $('list').children)if(r.dataset.s)ROWS.set(r.dataset.s,r);
}
/* rendimiento (octubre 2026): la lista muestra 150 y suma de a 200 al llegar al final (antes dibujaba 1.500 filas y las actualizaba todas
   cada segundo); los precios se pintan como mucho una vez por segundo y solo si la lista se ve */
var LISTN=150,LISTALL=0,ROWS=new Map(),ROWQ=new Map(),rowRaf=0;
let rowScT=0;$('list').addEventListener('scroll',()=>{const l=$('list');if(LISTN<LISTALL&&l.scrollTop+l.clientHeight>l.scrollHeight-400){LISTN+=200;const st=l.scrollTop;renderList();l.scrollTop=st;}
  clearTimeout(rowScT);rowScT=setTimeout(()=>{for(const r of l.querySelectorAll('.row[data-st]')){const t=tickers[r.dataset.s];delete r.dataset.st;if(!t)continue;r.querySelector('[data-c]').textContent=fp(t.c,t.s);const p=r.querySelector('[data-p]');p.textContent=fpct(t.p);p.className=t.p>=0?'up':'dn';}},120);},{passive:true});
function rowFlush(){rowRaf=0;const l=$('list');if(!l||!l.offsetParent||document.hidden){ROWQ.clear();return;}
  const top=l.scrollTop,bot=top+l.clientHeight,W=[];
  for(const [s,up] of ROWQ){const row=ROWS.get(s),t=tickers[s];if(!row||!t)continue;const y=row.offsetTop;W.push([row,t,up,y+row.offsetHeight>top&&y<bot]);} // primero se lee, después se escribe (sin recalcular a cada fila)
  for(const [row,t,up,v] of W){if(!v){row.dataset.st=1;continue;}const c=row.querySelector('[data-c]'),p=row.querySelector('[data-p]'); // las que no se ven se actualizan al aparecer
    c.textContent=fp(t.c,t.s);p.textContent=fpct(t.p);p.className=t.p>=0?'up':'dn';
    c.className=up?'tk-up':'tk-dn';} // el precio se pinta del color del último movimiento (sin animación: es mucho más liviano)
  ROWQ.clear();}
let qTimer;
$('q').oninput=()=>{
  renderList();clearTimeout(qTimer);
  // al escribir, abre en vivo la moneda que coincide (o la primera de la lista)
  qTimer=setTimeout(()=>{
    const q=$('q').value.trim().toUpperCase();if(!q)return;
    const s=(mode==='a'?(STK[q]&&q):(tickers[q+'USDT']&&q+'USDT'))||($('list').querySelector('.row')||{}).dataset?.s;
    if(s&&s!==symbol)select(s);
  },500);
};
$('q').onkeydown=e=>{if(e.key==='Enter'){const r=$('list').querySelector('.row');if(r)select(r.dataset.s);}};
$('list').onclick=e=>{const st=e.target.closest('[data-star]');if(st){const s=st.dataset.star;favs.has(s)?favs.delete(s):favs.add(s);saveFavs();renderList();return;}const r=e.target.closest('.row');if(r)select(r.dataset.s);};
$('ltabs').onclick=e=>{const b=e.target.closest('[data-f]');if(!b)return;favOnly=b.dataset.f==='fav';LISTF=b.dataset.f;if(LISTF==='by'&&!BYSET)loadBybit();[...$('ltabs').children].forEach(x=>x.classList.toggle('on',x===b));renderList();};
function select(s){if(isBy(s)&&mode==='a'){LSYM.c=s;applyMode('medio');return;}if(mode==='a')try{bxWant([s]);}catch(e){}
  symbol=s;document.querySelectorAll('.row').forEach(r=>r.classList.toggle('active',r.dataset.s===s));
  updateTop();loadChart();try{icoHead();datShow();}catch(e){}try{mesLoadCoin(s);mesRender();}catch(e){}
}
function updateTop(){
  const t=tickers[symbol];if(!t)return;
  $('sym').textContent=t.kind?(t.n||symbol)+' · '+(t.ex||'NYSE')+(t.kind==='BONO'?' · bono':t.kind==='LETRA'?' · letra':t.kind==='ON'?' · obligación negociable':'')+' · '+(t.cur||'USD'):(t.by?(t.n||symbol)+'/USDT · '+t.by+' · Bybit 24 h':symbol.replace('USDT','')+(t.fut?'/USDT · futuros perpetuos':'/USDT'));
  $('px').textContent=fp(t.c,symbol);$('px').className='px '+(t.p>=0?'up':'dn');
  {const e=$('pxCh');if(e){e.textContent=(t.p>=0?'▲ ':'▼ ')+fpct(t.p).replace(/^[+-]/,'');e.className='px-ch '+(t.p>=0?'up':'dn');e.title=t.kind?'Cambio del día':'Cambio en 24 h';}const n=$('symNm');if(n)n.textContent=nomDe(symbol)||'';}
  $('s-ch').textContent=fpct(t.p);$('s-ch').className=t.p>=0?'up':'dn';
  $('s-hi').textContent=fp(t.h,symbol);$('s-lo').textContent=fp(t.l,symbol);$('s-vol').textContent=fv(t.q);
  document.title=`${fp(t.c,symbol)} ${symbol.replace('USDT','')} · CRIPTO-LIVE`;
}
function connectTickers(){
  const ws=new WebSocket(`${WS}/ws/!miniTicker@arr`);
  ws.onopen=()=>$('live').classList.remove('off');
  ws.onclose=()=>{$('live').classList.add('off');setTimeout(connectTickers,3000);};
  ws.onmessage=e=>{
    for(const m of JSON.parse(e.data)){
      const t=tickers[m.s];if(!t)continue;
      const old=t.c;t.c=+m.c;t.h=+m.h;t.l=+m.l;t.q=+m.q;t.p=(+m.c-+m.o)/+m.o*100;
      if(old!==t.c&&ROWS.has(m.s)){ROWQ.set(m.s,t.c>old);
      }
    }
    if(ROWQ.size&&!rowRaf)rowRaf=setTimeout(()=>requestAnimationFrame(rowFlush),300);
    updateTop();
  };
}

$('liqView').value=liqOpts.view;$('liqView').onchange=e=>{liqOpts.view=e.target.value;saveLiqOpts();hmKey='';};
$('liqSide').value=liqOpts.side;$('liqSens').value=liqOpts.sens;
$('liqSide').onchange=e=>{liqOpts.side=e.target.value;saveLiqOpts();hmKey='';};
$('liqSens').oninput=e=>{liqOpts.sens=+e.target.value;saveLiqOpts();hmKey='';};

/* ---------- cuenta con Google y sincronización ---------- */
const FIREBASE_CONFIG={apiKey:"AIzaSyCbK7FDwl1eZ27JdWbJrjK9nxcFhKFPchU",authDomain:"cripto-live.firebaseapp.com",projectId:"cripto-live",storageBucket:"cripto-live.firebasestorage.app",messagingSenderId:"285654931397",appId:"1:285654931397:web:67421ee243d02dba6e1dac"};
let LISTF='all';let favs=new Set(),favOnly=false,fbUser=null,fbDb=null,cloudTimer=null,cloudReady=false;
try{favs=new Set(JSON.parse(localStorage.getItem('cv_favs')||'[]'))}catch(e){}
function saveFavs(){try{localStorage.setItem('cv_favs',JSON.stringify([...favs]))}catch(e){}cloudSave();}
function readLocalLines(){try{return JSON.parse(localStorage.getItem('cv_lines')||'{}')}catch(e){return {}}}
function cloudSave(now){if(!fbUser||!fbDb||!cloudReady)return;clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>{cloudTimer=null;if(!fbUser||!cloudReady)return; // salió de la cuenta mientras esperaba
  fbDb.collection('users').doc(fbUser.uid).set({...cloudPilData(),...cloudViewData(),lines:readLocalLines(),tl:(typeof TLN!=='undefined'?TLN:{}),linesT:+(localStorage.getItem('cv_lines_t')||0),favs:[...favs],lists:(typeof LSTS!=='undefined'?LSTS:[]),pasmio:(typeof PASMIO!=='undefined'?PASMIO:[]),ops:(typeof OPS!=='undefined'?OPS.slice(-300):[]),alr:(typeof ALR!=='undefined'&&ALR?ALR:[]),cu:(typeof CU!=='undefined'?CU:null),updated:Date.now()},{merge:true}).catch(e=>console.warn('No se pudo guardar en la nube',e));},now===true?0:800);}
const GICON='<svg viewBox="0 0 48 48" width="14" height="14"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.1 1.4-4.9 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>';
/* ---------- 👑 administración, prueba gratis y planes (octubre 2026) ----------
   cuentas/{uid}: perfil e ingresos · bloqueos/{uid}: sin acceso · subs/{uid}: {plan, desde, hasta} (14 días gratis al entrar por primera vez)
   pagos/{red_txid}: pagos informados por los usuarios (pendiente → ok / rechazado) · config/pagos: direcciones de cobro · config/acceso: {cobro, soloCuentas}
   privado/telegram: enlace del grupo (solo lo leen las cuentas activas). Las reglas de Firestore (ADM_RULES) hacen que todo esto valga de verdad. */
const ADMIN_EMAIL=window.CFG_ADMIN||'',ACC_BOT=/[?&]bot=/.test(location.search);
const isAdmin=()=>!!(fbUser&&fbUser.email===ADMIN_EMAIL&&fbUser.emailVerified);
const PRUEBA_D=14,PLANES=[{id:'1m',nm:'Mensual',usd:5,d:30,sub:'30 días'},{id:'3m',nm:'3 meses',usd:13,d:90,sub:'90 días · ahorrás 2 USDT'},{id:'6m',nm:'6 meses',usd:24,d:180,sub:'180 días · ahorrás 6 USDT'}];
const USDT_TRC='TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',USDT_BEP='0x55d398326f99059ff775485246999027b3197955';
const EXCH=[['Binance','https://www.binance.com/es/my/wallet/account/main/withdrawal/crypto/USDT'],['Bybit','https://www.bybit.com/user/assets/withdraw'],['BingX','https://bingx.com/es-es/assets/withdraw/'],['OKX','https://www.okx.com/es-es/balance/withdrawal'],['Bitget','https://www.bitget.com/es/asset/withdraw'],['KuCoin','https://www.kucoin.com/es/assets/withdraw']];
var ACC_CFG={soloCuentas:false,cobro:true},ACC_AUTH=false,ADM={open:false,L:null,U:null,B:new Map(),S:new Map(),P:[],err:null,ask:null,tab:'c',chk:{}};
var SUBERR=false,SUB=null,SUBOK=false,PAYCFG={},TGLINK=null,MYPAY=[],PAYUI={open:false,plan:null,red:null,msg:null},SUBUNS=null,PAYUNS=null;
const ADM_RULES=`rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signed() { return request.auth != null; }
    function admin() { return signed() && request.auth.token.email == '${ADMIN_EMAIL}' && request.auth.token.email_verified == true; }
    function bloqueado() { return signed() && exists(/databases/$(database)/documents/bloqueos/$(request.auth.uid)); }
    function activo() { return signed() && exists(/databases/$(database)/documents/subs/$(request.auth.uid)) && get(/databases/$(database)/documents/subs/$(request.auth.uid)).data.hasta > request.time.toMillis(); }
    match /users/{uid} {
      allow read: if admin() || (signed() && request.auth.uid == uid && !bloqueado());
      allow write: if signed() && request.auth.uid == uid && !bloqueado();
    }
    match /cuentas/{uid} {
      allow read: if admin() || (signed() && request.auth.uid == uid);
      allow write: if signed() && request.auth.uid == uid;
    }
    match /bloqueos/{uid} {
      allow read: if admin() || (signed() && request.auth.uid == uid);
      allow write: if admin();
    }
    match /config/{doc} {
      allow read: if true;
      allow write: if admin();
    }
    match /subs/{uid} {
      allow read: if admin() || (signed() && request.auth.uid == uid);
      allow create: if admin() || (signed() && request.auth.uid == uid && request.resource.data.plan == 'prueba' && request.resource.data.hasta <= request.time.toMillis() + 1209900000);
      allow update, delete: if admin();
    }
    match /pagos/{id} {
      allow read: if admin() || (signed() && resource.data.uid == request.auth.uid);
      allow create: if signed() && !bloqueado() && request.resource.data.uid == request.auth.uid && request.resource.data.estado == 'pendiente';
      allow update, delete: if admin();
    }
    match /privado/{doc} {
      allow read: if admin() || (activo() && !bloqueado());
      allow write: if admin();
    }
  }
}`;
/* diciembre 2026 · PANEL DEL CREADOR 📊 Bots (solo administrador): backtest de cada bot con las reglas actuales (6 meses, 1, 2 y 4 años),
   lo que hacen en vivo (7 días, 30 días, todo), las versiones en práctica, la IA y el total. El backtest lo recalcula el workflow
   panel-bots.yml cuando cambia el código de un bot o de la IA y todos los lunes; lo "en vivo" se calcula acá con los datos del momento. */
var PANB={d:null,bit:null,t:0,busy:0};
function panSt(L,HT){const n=L.length;if(!n)return {n:0};let s=0,pk=0,dd=0,rc=0,rm=0,w=0;for(const v of L){s+=v;pk=Math.max(pk,s);dd=Math.min(dd,s-pk);if(v>0){w++;rc=0;}else{rc++;rm=Math.max(rm,rc);}}const o={n,gana:100*w/n,total:s,por_op:s/n,peor_caida:dd,peor_racha:rm};if(HT&&HT.length===n){const h=HT.map(x=>+x||0);o.obj=[1,2,3].map(k=>h.filter(x=>x>=k).length);}return o;}
async function panLoad(){if(PANB.busy||Date.now()-PANB.t<6e4)return;PANB.busy=1;const R='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/',q='?t='+Math.floor(Date.now()/6e4);
  try{PANB.d=await getJ(R+'panel-bots.json'+q);}catch(e){PANB.d=PANB.d||{err:1};}
  try{PANB.bit=await getJ(R+'bitacora.json'+q);}catch(e){}
  try{if(!IABOT&&typeof iaBotLoad==='function')await iaBotLoad();}catch(e){}
  PANB.t=Date.now();PANB.busy=0;if(ADM.open&&ADM.tab==='b')admRender();}
function admBotsHTML(){panLoad();const D=PANB.d,NOM={medio:'TRADING',tx:'TRADING X',x:'SHOOTER'},now=Date.now(),WL={'7 días':7,'30 días':30,'todo':1e5};
  const n1=v=>v==null||!isFinite(v)?'—':(+v).toLocaleString('es-AR',{maximumFractionDigits:1}),sg=v=>v==null||!isFinite(v)?'—':(v>=0?'+':'')+n1(v);
  const cell=(o,u)=>!o||!o.n?`<td class="mut">${o&&o.falta?'sin datos':'—'}</td>`:`<td><b class="${o.total>=0?'up':'dn'}">${sg(o.total)}${u}</b><small>${o.n} ops · gana ${n1(o.gana)} %</small><small>peor caída ${sg(o.peor_caida)}${u} · racha ${o.peor_racha}</small>${o.obj?`<small class="pan-obj" title="Cuántas operaciones llegaron al objetivo 1, 2 y 3">🎯 obj 1·2·3: ${o.obj.join(' · ')}</small><small class="pan-obj">(${o.obj.map(x=>Math.round(100*x/o.n)).join(' · ')} %)</small>`:''}</td>`;
  const tab=(tit,cols,rows,u)=>`<div class="pan-b"><div class="pan-h">${tit}</div><div class="pan-w"><table class="pan-t"><tr><th></th>${cols.map(c=>`<th>${c}</th>`).join('')}</tr>${rows.map(([n,V])=>`<tr><th>${n}</th>${cols.map(c=>cell(V[c],u)).join('')}</tr>`).join('')}</table></div></div>`;
  let h='';
  /* backtest */
  if(D&&D.bt&&D.bt.bots){const C=['6 meses','1 año','2 años','4 años'];h+=tab(`📈 Backtest con las reglas actuales <small class="mut">(USD · calculado ${admDate(D.bt.upd)})</small>`,C,[...Object.entries(D.bt.bots).map(([m,o])=>[o.nombre,o.ventanas]),['Todos los bots',D.bt.todos||{}]],' USD');}
  else h+=`<div class="pan-b"><div class="pan-h">📈 Backtest</div><div class="mut">${D&&D.err?'No se pudo leer el panel.':D?'Calculando el backtest de 4 años (tarda unas horas la primera vez).':'Cargando…'}</div></div>`;
  /* en vivo, bot 24 h (calculado acá) */
  const B=PANB.bit&&PANB.bit.ops?PANB.bit.ops.filter(o=>o.out&&o.out.pct!=null).sort((a,b)=>a.out.t-b.out.t):null;
  if(B){const rows=['medio','tx','x'].map(m=>[NOM[m],Object.fromEntries(Object.entries(WL).map(([k,d])=>[k,(F=>panSt(F.map(o=>o.out.pct),F.map(o=>o.out.hit)))(B.filter(o=>o.m===m&&o.out.t>=now-d*864e5))]))]);
    rows.push(['Todos',Object.fromEntries(Object.entries(WL).map(([k,d])=>[k,(F=>panSt(F.map(o=>o.out.pct),F.map(o=>o.out.hit)))(B.filter(o=>o.out.t>=now-d*864e5))]))]);
    const ab=PANB.bit.ops.filter(o=>!o.out).length,ul=B.length?B[B.length-1].t:null;
    h+=tab(`🟢 En vivo · bot 24 h <small class="mut">(% del margen sumado · ${ab} abiertas · última señal ${ul?admDate(ul):'—'})</small>`,Object.keys(WL),rows,' %');}
  /* versiones */
  if(D&&D.versiones&&Object.keys(D.versiones).length){h+=`<div class="pan-b"><div class="pan-h">🧪 Versiones en práctica <small class="mut">(% del margen sumado)</small></div>${Object.entries(D.versiones).map(([m,V])=>`<div class="pan-v"><b>${NOM[m]||m.toUpperCase()}</b>${V.map(v=>`<div class="pan-vr${v.actual?' on':''}"><span>v${v.v}${v.actual?' · actual':''}</span><span class="${(v.total||0)>=0?'up':'dn'}">${v.n?sg(v.total)+' %':'—'}</span><small>${v.n||0} ops${v.n?` · gana ${n1(v.gana)} %`:''}${v.obj?` · 🎯 obj 1/2/3: ${v.obj.join(' / ')}`:''}</small><small class="mut">${esc(v.txt||'')}</small></div>`).join('')}</div>`).join('')}</div>`;}
  /* vigía: ¿el bot en vivo coincide con su prueba con historia? (panel-bots.js, todos los días) */
  if(D&&D.vigia&&D.vigia.bots){const V=D.vigia;h+=`<div class="pan-b"><div class="pan-h">🛰️ Vigía · vivo vs prueba (últimos ${V.dias} días) ${V.alarma&&V.alarma.length?'<span class="dn">⚠️ '+V.alarma.length+' aviso'+(V.alarma.length>1?'s':'')+'</span>':'<span class="up">✓ coinciden</span>'}</div>
    <div class="pan-w"><table class="pan-t"><tr><th></th><th>Prueba</th><th>Vivo</th><th>Coinciden</th><th></th></tr>${Object.values(V.bots).map(b=>`<tr><th>${esc(b.nombre)}</th><td>${b.prueba}</td><td>${b.vivo}</td><td>${b.coinciden}</td><td>${b.alarma?'<span class="dn">⚠️ '+esc(b.alarma)+'</span>':'<span class="up">ok</span>'}</td></tr>`).join('')}</table></div>
    ${Object.values(V.bots).filter(b=>b.solo_prueba.length||b.solo_vivo.length).map(b=>`<small class="mut" style="display:block;margin-top:4px"><b>${esc(b.nombre)}</b>${b.solo_prueba.length?' · solo en la prueba: '+b.solo_prueba.map(esc).join(', '):''}${b.solo_vivo.length?' · solo en vivo: '+b.solo_vivo.map(esc).join(', '):''}</small>`).join('')}
    <small class="mut" style="display:block;margin-top:4px">Si difieren mucho, el bot en vivo no está haciendo lo que dice su prueba (reglas distintas, caídas, filtros). Actualizado ${admDate(V.upd)}.</small></div>`;}
  /* IA */
  const IO=(typeof IABOT!=='undefined'&&IABOT&&IABOT.ops)?IABOT.ops.filter(o=>o.st!=='open'):null;
  if(IO){const rows=[];for(const f of ['sh','tr'])for(const pr of [0,1]){const M=IO.filter(o=>o.f===f&&!!o.pr===!!pr).sort((a,b)=>(a.closeT||a.t)-(b.closeT||b.t));rows.push([(f==='sh'?'IA SHOOTER':'IA TRADING')+(pr?' (práctica)':' (real)'),Object.fromEntries(Object.entries(WL).map(([k,d])=>[k,(F=>panSt(F.map(o=>o.pnl||0),F.map(o=>o.hit)))(M.filter(o=>(o.closeT||o.t)>=now-d*864e5))]))]);}
    h+=tab('🧠 IA en vivo <small class="mut">(USD)</small>',Object.keys(WL),rows,' USD');}
  if(D&&D.ia&&(D.ia.bt_tr||D.ia.bt_sh)){h+=`<div class="pan-b"><div class="pan-h">🧠 IA · prueba con datos que no vio</div>${['bt_tr','bt_sh'].filter(k=>D.ia[k]).map(k=>{const x=D.ia[k],P=x.propias;return `<div class="pan-vr"><span><b>${x.nombre}</b> ${x.apta?'<span class="up">apta</span>':'<span class="dn">no apta todavía</span>'}</span><small>Acierto base ${n1(x.base)} % → sus mejores 20 % ${n1(x.top20)} % · AUC ${x.auc??'—'}${P?` · sus propias entradas: ${P.n} ops, gana ${n1(P.gana)} %, ${sg(P.pct)} % por op (bots ${sg(P.bot_pct)} %)`:''}</small></div>`;}).join('')}</div>`;}
  /* general */
  if(B&&IO){const T=Object.fromEntries(Object.entries(WL).map(([k,d])=>[k,{b:(F=>panSt(F.map(o=>o.out.pct),F.map(o=>o.out.hit)))(B.filter(o=>o.out.t>=now-d*864e5)),i:(F=>panSt(F.map(o=>o.pnl||0),F.map(o=>o.hit)))(IO.filter(o=>!o.pr&&(o.closeT||o.t)>=now-d*864e5))}]));
    h+=`<div class="pan-b"><div class="pan-h">🌐 General de la app</div><div class="pan-w"><table class="pan-t"><tr><th></th>${Object.keys(WL).map(c=>`<th>${c}</th>`).join('')}</tr><tr><th>Bots (señales)</th>${Object.values(T).map(x=>cell(x.b,' %')).join('')}</tr><tr><th>IA real</th>${Object.values(T).map(x=>cell(x.i,' USD')).join('')}</tr></table></div></div>`;}
  return `<div class="pan">${h}<div class="mut adm-note">El backtest se recalcula solo cuando cambia el código de un bot o de la IA, y todos los lunes${D&&D.upd?` (último: ${admDate(D.upd)})`:''}. Lo "en vivo" se calcula al abrir esta pestaña. Solo vos ves esta pestaña${typeof DKEY!=='undefined'&&DKEY?'; el archivo está cifrado':'; ojo: mientras no actives la clave de los datos, el archivo en GitHub es público'}.</div></div>`;}
function admDkHTML(){const x=ADM.dk;return `<div class="adm-dk"><b>🔐 Clave de los datos</b><small>Cifra las señales, la bitácora, la IA y las planillas en GitHub para que nadie las lea sin pagar. Va en dos lugares: acá (Firebase) y en GitHub como secreto <b>DATOS_KEY</b>.</small>
  ${x&&x.k&&x.ver?`<div class="adm-dk-k"><code>${esc(x.k)}</code><button type="button" data-dk="copiar">Copiar</button></div><small>Huella: <b>${x.h||'…'}</b>. Cargala en GitHub: <b>tu repositorio → Settings → Secrets and variables → Actions → New repository secret</b>, nombre <b>DATOS_KEY</b>, valor: la clave de arriba. No la compartas con nadie.</small>`:''}
  <div><button type="button" data-dk="ver">Ver la clave actual</button> <button type="button" data-dk="crear">Crear clave nueva</button></div></div>`;}
function keepIn(el,html){const a=document.activeElement,keep={};el.querySelectorAll('input[id],input[data-cf],input[data-tg],input[data-rtx]').forEach(i=>{if(i.type!=='radio'&&i.type!=='checkbox')keep[i.id||i.dataset.cf||(i.dataset.tg?'tg':'')||'r'+i.dataset.rtx]=[i.value,i===a,i.selectionStart];});
  el.innerHTML=html;for(const k in keep){const i=el.querySelector('#'+CSS.escape(k))||el.querySelector(`[data-cf="${k}"]`)||(k==='tg'?el.querySelector('[data-tg]'):null)||(k[0]==='r'?el.querySelector(`[data-rtx="${k.slice(1)}"]`):null);
    if(i&&keep[k][0]&&i.value!==keep[k][0]&&document.activeElement!==i){i.value=keep[k][0];}if(i&&keep[k][1]){i.focus();try{i.setSelectionRange(keep[k][2],keep[k][2]);}catch(_){}}}}
function accDisp(){const u=navigator.userAgent;return (/iPhone|iPad/.test(u)?'iPhone/iPad':/Android/.test(u)?'Android':/Windows/.test(u)?'Windows':/Mac OS/.test(u)?'Mac':/Linux/.test(u)?'Linux':'otro')+' · '+(/Edg\//.test(u)?'Edge':/OPR\//.test(u)?'Opera':/Chrome\//.test(u)?'Chrome':/Firefox\//.test(u)?'Firefox':/Safari\//.test(u)?'Safari':'navegador');}
/* al entrar: si la cuenta está bloqueada devuelve true; si no, anota el ingreso (uno nuevo cada 30 min como mínimo) */
var BLOQUNS=null;
/* bloqueo en vivo: si lo bloqueás con la página abierta se tapa al instante; si lo desbloqueás, se recarga y entra normal */
function bloqWatch(u){try{if(BLOQUNS)BLOQUNS();}catch(_){}BLOQUNS=null;
  try{BLOQUNS=fbDb.collection('bloqueos').doc(u.uid).onSnapshot(b=>{let f=null;try{f=localStorage.getItem('cv_bloq')}catch(_){}
    if(b.exists&&!f){try{localStorage.setItem('cv_bloq',u.email||'1')}catch(_){}accGate();}
    else if(!b.exists&&f){try{localStorage.removeItem('cv_bloq')}catch(_){}location.reload();}},()=>{});}catch(e){}}
async function accLogin(u){let bl=false;
  try{bl=(await fbDb.collection('bloqueos').doc(u.uid).get()).exists;}catch(e){}
  bloqWatch(u);
  if(bl){try{localStorage.setItem('cv_bloq',u.email||'1')}catch(_){}accGate();return true;}
  try{localStorage.removeItem('cv_bloq')}catch(_){}
  try{const ref=fbDb.collection('cuentas').doc(u.uid),s=await ref.get(),d=s.exists?s.data():{},now=Date.now(),ing=Array.isArray(d.ingresos)?d.ingresos:[],nw=!ing.length||now-ing[ing.length-1]>30*6e4;
    await ref.set({uid:u.uid,email:u.email||'',nombre:u.displayName||'',foto:u.photoURL||'',alta:d.alta||now,ultimo:now,visitas:(d.visitas||0)+(nw?1:0),ingresos:nw?ing.concat(now).slice(-40):ing,disp:accDisp()},{merge:true});}catch(e){}
  try{const c=await fbDb.collection('cuentas').doc(u.uid).get();MYREF=c.exists&&c.data().reembolso||null;}catch(_){}
  subWatch(u);return false;}
/* suscripción: la primera vez arranca la prueba de 14 días; se escucha en vivo (cuando el pago se confirma, se activa sola) */
function subWatch(u){try{if(SUBUNS)SUBUNS();if(PAYUNS)PAYUNS();}catch(_){}SUB=null;SUBOK=false;MYPAY=[];
  try{SUBUNS=fbDb.collection('subs').doc(u.uid).onSnapshot(async s=>{if(!s.exists){const now=Date.now();try{await fbDb.collection('subs').doc(u.uid).set({plan:'prueba',desde:now,hasta:now+PRUEBA_D*864e5-6e5,email:u.email||''});}catch(e){SUBERR=true;SUBOK=true;accGate();subBadge();}return;}
      SUB=s.data();SUBOK=true;accGate();subBadge();tgLoad();if(PAYUI.open)payRender();},()=>{SUBERR=true;SUBOK=true;accGate();subBadge();});}catch(e){SUBERR=true;SUBOK=true;}
  try{PAYUNS=fbDb.collection('pagos').where('uid','==',u.uid).onSnapshot(s=>{MYPAY=s.docs.map(d=>Object.assign({id:d.id},d.data())).sort((a,b)=>b.t-a.t);if(PAYUI.open)payRender();accGate();},()=>{});}catch(e){}}
const subActive=()=>isAdmin()||SUBERR||!!(SUB&&SUB.hasta>Date.now()); // SUBERR: sin las reglas nuevas en Firebase no se puede leer la suscripción → la página sigue abierta
const subDays=()=>SUB?Math.max(0,Math.ceil((SUB.hasta-Date.now())/864e5)):0;
async function tgLoad(){if(!fbUser||!subActive())return;try{const d=await fbDb.collection('privado').doc('telegram').get();TGLINK=d.exists&&d.data().link||null;}catch(e){TGLINK=null;}
  document.querySelectorAll('a.tg-ch,a.rmt-ch').forEach(a=>{if(TGLINK)a.href=TGLINK;});}
/* insignia arriba: días de prueba o vencimiento del plan */
/* arriba, al lado de la cuenta: cuenta regresiva en días; el último día, reloj HH:MM:SS. Faltando 2 días, un aviso de 5 s para renovar (cada 3 h) */
var SUBTICK=null,SUBTICKMS=0,SUBREMT=0;
function subBadge(){let b=$('subBadge');const show=fbUser&&!isAdmin()&&SUB&&ACC_CFG.cobro!==false&&!SUBERR&&!SUB.devolver;
  const tick=ms=>{if(SUBTICKMS===ms)return;clearInterval(SUBTICK);SUBTICK=ms?setInterval(subBadge,ms):null;SUBTICKMS=ms;};
  if(!show){if(b)b.remove();tick(0);return;}
  if(!b){b=document.createElement('button');b.type='button';b.id='subBadge';b.className='acct-btn sub-b';b.onclick=()=>payOpen();const a=$('acct');if(a)a.parentNode.insertBefore(b,a);else return;}
  const ms=SUB.hasta-Date.now(),pr=SUB.plan==='prueba',act=ms>0,last=act&&ms<=864e5;
  b.classList.toggle('warn',act&&ms<=2*864e5);b.classList.toggle('last',last);
  if(!act)b.textContent='⭐ Suscribirme';
  else if(!last){const d=Math.ceil(ms/864e5);b.textContent=`${pr?'🎁':'⭐'} ${d} ${d===1?'día':'días'}`;}
  else{const t=Math.floor(ms/1000),z=n=>String(n).padStart(2,'0');b.textContent=`⏳ ${z(Math.floor(t/3600))}:${z(Math.floor(t%3600/60))}:${z(t%60)}`;}
  b.title=!act?'Tu acceso venció: tocá para elegir un plan':(pr?'Prueba gratis':'Tu plan')+' vence el '+new Date(SUB.hasta).toLocaleString('es-AR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+' · tocá para ver los planes';
  tick(act?(last?1000:30000):0);subRemind(b,ms,pr);}
function subRemind(b,ms,pr){if(!(ms>0&&ms<=2*864e5)||Date.now()-SUBREMT<3*36e5||document.hidden)return;SUBREMT=Date.now();
  let t=$('subTip');if(!t){t=document.createElement('button');t.type='button';t.id='subTip';document.body.appendChild(t);t.onclick=()=>{t.classList.remove('on');payOpen();};}
  const r=b.getBoundingClientRect(),q=ms>864e5?'2 días':ms>36e5?'menos de 24 h':'menos de 1 hora';
  t.style.top=Math.round(r.bottom+8)+'px';t.style.right=Math.max(8,Math.round(innerWidth-r.right))+'px';
  t.innerHTML=pr?`⏰ Tu prueba gratis termina en <b>${q}</b>. Tocá acá para elegir un plan y seguir.`:`⏰ Tu plan vence en <b>${q}</b>. ¿Querés renovar o pasar a otro plan? Tocá acá.`;
  t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('on'),5000);}
/* pantalla que tapa la página: bloqueada · hay que entrar · la prueba o el plan terminó */
function accGate(){if(ACC_BOT)return;let el=$('accGate');let bl=null;try{bl=localStorage.getItem('cv_bloq')}catch(_){}
  const cobro=ACC_CFG.cobro!==false,kind=bl?'bloq':(ACC_AUTH&&!fbUser&&(cobro||ACC_CFG.soloCuentas))?'login':(fbUser&&cobro&&SUBOK&&!subActive())?'pagar':null;
  if(!kind){if(el)el.remove();document.body.classList.remove('gate-on');return;}
  if(!el){el=document.createElement('div');el.id='accGate';document.body.appendChild(el);el.onclick=gateClick;el.oninput=gateClick;}
  document.body.classList.add('gate-on');
  if(kind==='bloq'){el.innerHTML=`<div class="gate-c"><div class="gate-i">🔒</div><h2>Tu cuenta no tiene acceso</h2><p>El dueño de la página bloqueó el acceso${bl!=='1'?` de <b>${esc(bl)}</b>`:''}. Si creés que es un error, hablá con él.</p>${fbUser?'<button type="button" class="g-btn" data-g="out">Salir de la cuenta</button>':`<button type="button" class="g-btn" data-g="in">${GICON} Volver a entrar</button><p class="mut" style="font-size:12px;margin-top:10px">Si ya te habilitaron, entrá de nuevo con tu cuenta.</p>`}</div>`;return;}
  const feats=`<ul class="lp-f"><li><b>📈 TRADING, 🎯 SHOOTER y 🏛 ACCIONES</b><span>Señales con entrada, objetivos y stop, buscadas las 24 h por el bot.</span></li><li><b>🧠 IA que practica sola</b><span>Te dice cuándo conviene seguirla con un semáforo.</span></li><li><b>📲 Grupo de Telegram</b><span>Las señales te llegan al celular aunque tengas la página cerrada.</span></li><li><b>🔄 Trade del ciclo y 🧭 Pilotear</b><span>El ciclo del halving y seguimiento de tus propias operaciones.</span></li></ul>`;
  if(kind==='login'){el.innerHTML=`<div class="lp"><div class="lp-brand"><span class="dot"></span>CRIPTO-LIVE</div><h1>Señales de cripto y acciones, las 24 horas</h1><p class="lp-sub">Entrá con tu cuenta de Google y usá todo <b>gratis durante ${PRUEBA_D} días</b>. Sin tarjeta.</p>
      <button type="button" class="g-btn big" data-g="in">${GICON} Entrar con Google · ${PRUEBA_D} días gratis</button>${feats}${planCards(false)}${payNote()}</div>`;return;}
  if(el.dataset.k!=='pagar'||!el.querySelector('.pay')){el.dataset.k='pagar';}
  if(SUB&&SUB.devolver){keepIn(el,`<div class="lp"><div class="lp-brand"><span class="dot"></span>CRIPTO-LIVE</div><h1>Tu acceso fue cancelado</h1>${refundHTML()}<p class="lp-out"><button type="button" class="lnk" data-g="out">Salir de la cuenta (${esc(fbUser.email||'')})</button></p></div>`);return;}
  keepIn(el,`<div class="lp"><div class="lp-brand"><span class="dot"></span>CRIPTO-LIVE</div><h1>${SUB&&SUB.plan==='prueba'?'Terminó tu prueba gratis':'Tu plan venció'}</h1><p class="lp-sub">Elegí un plan para seguir usando la página, las señales y el grupo de Telegram.</p>${payInner()}<p class="lp-out"><button type="button" class="lnk" data-g="out">Salir de la cuenta (${esc(fbUser.email||'')})</button></p></div>`);}
var MYREF=null;
function refundHTML(){const v=SUB.devolver,r=MYREF;
  if(v.listo)return `<p class="lp-sub">El dueño de la página te devolvió <b>${v.usd} USDT</b>${v.tx?` (comprobante: <span class="mono">${esc(v.tx)}</span>)`:''}. Gracias por haber usado CRIPTO-LIVE.</p>`;
  return `<p class="lp-sub">El dueño de la página canceló tu plan y te va a <b>devolver ${v.usd} USDT</b>. Indicá dónde querés recibirlos:</p>
    <div class="pay"><div class="pay-r ref">${[['BPAY','Binance Pay ID'],['TRC20','Dirección USDT · TRON (TRC20)'],['BEP20','Dirección USDT · BNB Smart Chain (BEP20)']].map(([k,n])=>`<label><input type="radio" name="refRed" value="${k}" ${(r&&r.red||'BPAY')===k?'checked':''}> ${n}</label>`).join('')}</div>
    <div class="pay-tx"><input id="refDir" type="text" autocomplete="off" spellcheck="false" placeholder="Tu Pay ID o tu dirección de depósito" value="${esc(r&&r.dir||'')}"><button type="button" class="g-btn" data-ref="1">Guardar</button></div>
    ${r&&r.dir?`<p class="pay-m">✓ Guardado: ${r.red==='BPAY'?'Binance Pay ID':r.red} <span class="mono">${esc(r.dir)}</span>. Te avisamos acá cuando se envíe.</p>`:''}
    <p class="pay-w">⚠️ Usá la dirección de <b>depósito</b> de tu exchange para USDT en esa misma red (no la dirección desde la que pagaste).</p></div>`;}
function gateClick(e){if(e.type==='input')return payInput(e);const rb=e.target.closest('[data-ref]');if(rb){const red=(document.querySelector('input[name="refRed"]:checked')||{}).value||'BPAY',dir=(($('refDir')||{}).value||'').trim();
    if(dir.length>=5){MYREF={red,dir,t:Date.now()};fbDb.collection('cuentas').doc(fbUser.uid).set({reembolso:MYREF},{merge:true}).then(()=>accGate()).catch(()=>{});}return;}
  const b=e.target.closest('[data-g],[data-pp],[data-pr],[data-cp],[data-paid]');if(!b)return;const g=b.dataset.g;
  if(g==='out'){firebase.auth().signOut();return;}if(g==='in'){const a=$('acctBtn');if(a)a.click();return;}payClick(e);}
const planCards=sel=>`<div class="lp-pl">${PLANES.map(p=>`<${sel?'button type="button" data-pp="'+p.id+'"':'div'} class="lp-p${PAYUI.plan===p.id?' on':''}${p.id==='3m'?' pop':''}">${p.id==='3m'?'<i>Más elegido</i>':''}<b>${p.nm}</b><span class="lp-usd">${p.usd} <small>USDT</small></span><small>${p.sub}</small></${sel?'button':'div'}>`).join('')}</div>`;
const payNote=()=>`<p class="lp-note">Los pagos son <b>solo en USDT por exchange</b> (Binance, Bybit, BingX, OKX, Bitget, KuCoin…), con transferencia directa a la cuenta de Binance del dueño. Cuando la transferencia se confirma, el plan se activa en tu cuenta. Las señales son informativas y no son consejo financiero.</p>`;
/* ---------- pagar: plan → forma de pago → código de la transferencia ---------- */
function payOpen(){PAYUI.open=true;payRender();}
function payClose(){PAYUI.open=false;payRender();}
function payRender(){let el=$('payBox');if(!PAYUI.open||!fbUser){if(el)el.remove();if(!$('accGate'))document.body.classList.remove('adm-on');return;}
  if(!el){el=document.createElement('div');el.id='payBox';document.body.appendChild(el);el.onclick=e=>{if(e.target.closest('[data-px]'))return payClose();payClick(e);};el.oninput=payInput;}
  document.body.classList.add('adm-on');
  const st=SUB?(subActive()?`${SUB.plan==='prueba'?'🎁 Prueba gratis':'⭐ Plan '+((PLANES.find(p=>p.id===SUB.plan)||{}).nm||'')}: te quedan <b>${subDays()} días</b> (hasta ${new Date(SUB.hasta).toLocaleDateString('es-AR')}). Si pagás ahora, los días se suman.`:'Tu acceso venció.'):'';
  keepIn(el,`<div class="adm-in"><div class="adm-hd"><button type="button" data-px="1">← Volver</button><b>⭐ Planes</b><span></span></div><p class="mut" style="font-size:13px">${st}</p>${payInner()}</div>`);}
function payInner(){const P=PLANES.find(p=>p.id===PAYUI.plan),C=PAYCFG||{},R=[];
  if(C.payId)R.push(['BPAY','Binance Pay','Gratis e instantáneo, entre cuentas de Binance']);if(C.trc20)R.push(['TRC20','USDT · red TRON (TRC20)','Desde cualquier exchange · comisión ~1 USDT']);if(C.bep20)R.push(['BEP20','USDT · red BNB Smart Chain (BEP20)','Desde cualquier exchange · comisión baja']);
  let h=`<div class="pay"><div class="pay-st">1 · Elegí tu plan</div>${planCards(true)}`;
  if(P){h+=`<div class="pay-st">2 · Elegí cómo pagar</div>`;
    if(!R.length)h+=`<div class="adm-warn">Todavía no hay formas de pago cargadas. Escribile al dueño de la página.</div>`;
    else h+=`<div class="pay-r">${R.map(([k,n,s])=>`<button type="button" data-pr="${k}" class="${PAYUI.red===k?'on':''}"><b>${n}</b><small>${s}</small></button>`).join('')}</div>`;
    const red=R.find(r=>r[0]===PAYUI.red);
    if(red){const k=red[0],dest=k==='BPAY'?C.payId:k==='TRC20'?C.trc20:C.bep20;
      h+=`<div class="pay-st">3 · Transferí exactamente <b>${P.usd} USDT</b></div><div class="pay-d">
        <div class="pay-row"><span>Monto</span><b>${P.usd} USDT</b><button type="button" data-cp="${P.usd}">Copiar</button></div>
        <div class="pay-row"><span>${k==='BPAY'?'Binance Pay ID':'Dirección'}</span><b class="mono">${esc(dest)}</b><button type="button" data-cp="${esc(dest)}">Copiar</button></div>
        ${k==='BPAY'?'':`<div class="pay-row"><span>Red</span><b>${k==='TRC20'?'TRON (TRC20)':'BNB Smart Chain (BEP20)'}</b></div>`}
        <p class="pay-w">${k==='BPAY'?'En la app de Binance: <b>Pagar → Enviar → Pay ID</b>, pegá el ID y el monto. Después copiá el <b>número de orden</b> del pago.':`⚠️ Elegí <b>la misma red</b> al retirar (${k==='TRC20'?'TRC20 / TRON':'BEP20 / BSC'}). Si usás otra red, los fondos se pierden. Si el exchange te cobra comisión, sumala para que lleguen ${P.usd} USDT.`}</p>
        <div class="pay-ex">${(k==='BPAY'?EXCH.slice(0,1):EXCH).map(([n,u])=>`<a href="${u}" target="_blank" rel="noopener">Abrir ${n}</a>`).join('')}</div></div>
        <div class="pay-st">4 · Pegá el ${k==='BPAY'?'número de orden de Binance Pay':'código de la transacción (TxID / hash)'}</div>
        <div class="pay-tx"><input id="payTx" type="text" autocomplete="off" spellcheck="false" placeholder="${k==='BPAY'?'Número de orden':k==='TRC20'?'64 letras y números':'0x… (66 caracteres)'}"><button type="button" class="g-btn" data-paid="1">Ya pagué</button></div>
        ${PAYUI.msg?`<p class="pay-m">${PAYUI.msg}</p>`:''}<p class="mut" style="font-size:12px">El TxID aparece en el historial de retiros de tu exchange. ${k==='BPAY'?'Los pagos por Binance Pay los confirma el dueño a mano (suele ser rápido).':'Se comprueba en la red y, cuando se confirma, el plan se activa solo.'}</p>`;}}
  if(MYPAY.length)h+=`<div class="pay-st">Tus pagos</div>${MYPAY.slice(0,6).map(p=>`<div class="pay-h ${p.estado}"><span>${new Date(p.t).toLocaleDateString('es-AR')}</span><b>${(PLANES.find(x=>x.id===p.plan)||{}).nm||p.plan} · ${p.monto} USDT</b><span>${p.estado==='ok'?'✓ Activado':p.estado==='rechazado'?'✕ Rechazado'+(p.nota?': '+esc(p.nota):''):'⏳ Verificando…'}</span></div>`).join('')}`;
  return h+payNote()+'</div>';}
function payInput(e){}
async function payClick(e){const b=e.target.closest('[data-pp],[data-pr],[data-cp],[data-paid]');if(!b)return;const d=b.dataset;
  if(d.pp){PAYUI.plan=d.pp;PAYUI.msg=null;}else if(d.pr){PAYUI.red=d.pr;PAYUI.msg=null;}
  else if(d.cp!=null){try{await navigator.clipboard.writeText(d.cp);b.textContent='✓';setTimeout(()=>{b.textContent='Copiar';},1500);}catch(_){}return;}
  else if(d.paid){const inp=(b.closest('.pay')||document).querySelector('#payTx'),tx=(inp&&inp.value||'').trim(),P=PLANES.find(p=>p.id===PAYUI.plan),k=PAYUI.red;
    const ok=k==='BPAY'?/^[0-9A-Za-z]{6,40}$/.test(tx):k==='TRC20'?/^[0-9a-fA-F]{64}$/.test(tx):/^0x[0-9a-fA-F]{64}$/.test(tx);
    if(!P||!k)return;if(!ok){PAYUI.msg='⚠️ Ese código no tiene el formato esperado. Revisalo y pegalo completo.';}
    else{const id=(k+'_'+tx).toLowerCase();try{await fbDb.collection('pagos').doc(id).set({uid:fbUser.uid,email:fbUser.email||'',plan:P.id,monto:P.usd,dias:P.d,red:k,txid:tx,t:Date.now(),estado:'pendiente'});PAYUI.msg='✓ Recibido. Estamos verificando la transferencia: cuando se confirme, tu plan se activa solo.';}
      catch(er){PAYUI.msg=er&&er.code==='permission-denied'?'⚠️ Ese código ya fue informado antes. Si es un error, escribile al dueño.':'⚠️ No se pudo enviar ('+esc(er.code||er.message)+'). Probá de nuevo.';}}}
  if(PAYUI.open)payRender();if($('accGate'))accGate();}
/* ---------- comprobación en la red (la usan el panel y el bot de pagos) ---------- */
async function chainCheck(p){try{
  if(p.red==='TRC20'){const j=await (await fetch('https://apilist.tronscanapi.com/api/transaction-info?hash='+encodeURIComponent(p.txid))).json();
    if(!j||!j.hash)return {ok:false,msg:'No se encontró en la red TRON'};if(j.contractRet!=='SUCCESS')return {ok:false,msg:'La transacción falló'};
    const tr=(j.trc20TransferInfo||[]).find(x=>x.contract_address===USDT_TRC&&x.to_address===PAYCFG.trc20);if(!tr)return {ok:false,msg:'No es un envío de USDT a tu dirección'};
    const m=+tr.amount_str/Math.pow(10,+tr.decimals||6);return {ok:m>=p.monto*.98,monto:m,conf:!!j.confirmed,msg:`${m} USDT${j.confirmed?'':' (todavía sin confirmar)'}`};}
  if(p.red==='BEP20'){const r=await (await fetch('https://bsc-dataseed.binance.org/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_getTransactionReceipt',params:[p.txid]})})).json(),x=r&&r.result;
    if(!x)return {ok:false,msg:'No se encontró en BNB Smart Chain'};if(x.status!=='0x1')return {ok:false,msg:'La transacción falló'};
    const to='0x'+String(PAYCFG.bep20||'').toLowerCase().replace(/^0x/,'').padStart(64,'0'),lg=(x.logs||[]).find(l=>l.address.toLowerCase()===USDT_BEP&&l.topics[0]==='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'&&l.topics[2].toLowerCase()===to);
    if(!lg)return {ok:false,msg:'No es un envío de USDT a tu dirección'};const m=Number(BigInt(lg.data))/1e18;return {ok:m>=p.monto*.98,monto:m,conf:true,msg:m+' USDT'};}
  return {ok:null,msg:'Binance Pay: revisalo en tu app de Binance (Pagar → Historial)'};}catch(e){return {ok:null,msg:'No se pudo consultar la red: '+e.message};}}
async function subGrant(uid,dias,plan,email){const ref=fbDb.collection('subs').doc(uid),s=await ref.get(),d=s.exists?s.data():{},base=Math.max(Date.now(),d.hasta||0);
  await ref.set({plan,desde:d.desde||Date.now(),hasta:base+dias*864e5,email:email||d.email||'',upd:Date.now(),devolver:firebase.firestore.FieldValue?firebase.firestore.FieldValue.delete():null},{merge:true});}
/* ---------- panel de administración ---------- */
const admAgo=t=>{if(!t)return '—';const m=(Date.now()-t)/6e4;return m<2?'recién':m<60?`hace ${Math.round(m)} min`:m<1440?`hace ${Math.round(m/60)} h`:`hace ${Math.round(m/1440)} d`;};
const admDate=t=>t?new Date(t).toLocaleString('es-AR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
async function admLoad(){ADM.err=null;admRender();
  try{const [c,b,s,p]=await Promise.all([fbDb.collection('cuentas').get(),fbDb.collection('bloqueos').get(),fbDb.collection('subs').get(),fbDb.collection('pagos').get()]);
    ADM.L=c.docs.map(d=>d.data());ADM.B=new Map(b.docs.map(d=>[d.id,d.data()]));ADM.S=new Map(s.docs.map(d=>[d.id,d.data()]));ADM.P=p.docs.map(d=>Object.assign({id:d.id},d.data())).sort((a,b)=>b.t-a.t);}catch(e){ADM.err=e.code||e.message;}
  try{const u=await fbDb.collection('users').get();ADM.U=u.docs.map(d=>({uid:d.id,updated:(d.data()||{}).updated||0}));}catch(e){ADM.U=null;}
  try{const t=await fbDb.collection('privado').doc('telegram').get();TGLINK=t.exists&&t.data().link||'';}catch(e){}
  admRender();}
function admOpen(){if(!isAdmin())return;ADM.open=true;document.body.classList.add('adm-on');admLoad();}
function admClose(){ADM.open=false;document.body.classList.remove('adm-on');admRender();}
function admRender(){let el=$('admBox');if(!ADM.open){if(el)el.remove();return;}
  if(!el){el=document.createElement('div');el.id='admBox';document.body.appendChild(el);el.onclick=admClick;el.onchange=admClick;}
  const now=Date.now(),L=(ADM.L||[]).slice().sort((a,b)=>(b.ultimo||0)-(a.ultimo||0)),known=new Set(L.map(x=>x.uid));
  const old=(ADM.U||[]).filter(x=>!known.has(x.uid)).sort((a,b)=>b.updated-a.updated);
  const n24=L.filter(x=>now-(x.ultimo||0)<864e5).length,pend=ADM.P.filter(p=>p.estado==='pendiente'),pagos=[...ADM.S.values()].filter(s=>s.plan!=='prueba'&&s.hasta>now).length,prue=[...ADM.S.values()].filter(s=>s.plan==='prueba'&&s.hasta>now).length;
  const subTxt=uid=>{const s=ADM.S.get(uid);if(!s)return '<span class="adm-tag">sin plan</span>';const d=Math.ceil((s.hasta-now)/864e5);return s.hasta<=now?`<span class="adm-tag r">${s.plan==='prueba'?'prueba vencida':'plan vencido'}</span>`:`<span class="adm-tag ${s.plan==='prueba'?'':'g'}">${s.plan==='prueba'?'prueba':'plan '+((PLANES.find(p=>p.id===s.plan)||{}).nm||s.plan)} · ${d} d</span>`;};
  const row=x=>{const bl=ADM.B.has(x.uid),me=x.email===ADMIN_EMAIL,ask=ADM.ask===x.uid;
    return `<div class="adm-r${bl?' bl':''}">${x.foto?`<img src="${esc(x.foto)}" alt="" referrerpolicy="no-referrer">`:'<span class="adm-av">👤</span>'}<div class="adm-who"><b>${esc(x.nombre||x.email||'Sin nombre')}${me?' <span class="adm-tag">vos</span>':' '+subTxt(x.uid)}${bl?' <span class="adm-tag r">bloqueada</span>':''}</b><small>${esc(x.email||x.uid)}</small>
      <small>Último ingreso <b>${admAgo(x.ultimo)}</b> (${admDate(x.ultimo)}) · ${x.visitas||0} ingresos · alta ${admDate(x.alta)}${x.disp?' · '+esc(x.disp):''}</small>
      ${me?'':`<div class="adm-g"><span>Dar acceso:</span>${PLANES.map(p=>`<button type="button" data-gr="${esc(x.uid)}" data-gd="${p.d}" data-gp="${p.id}">+${p.nm.toLowerCase()}</button>`).join('')}<button type="button" data-gr="${esc(x.uid)}" data-gd="0" data-gp="fin">Quitar</button></div>`}</div>
      ${me||!ADM.P.some(p=>p.uid===x.uid&&p.estado==='ok')?'':ADM.ask==='dv'+x.uid?`<button type="button" class="r" data-dv="${esc(x.uid)}">¿Seguro? Sacar y devolver</button>`:`<button type="button" data-ask="dv${esc(x.uid)}">Sacar y devolver</button>`}
      ${me?'':bl?`<button type="button" data-ub="${esc(x.uid)}">Desbloquear</button>`:ask?`<button type="button" class="r" data-bk="${esc(x.uid)}">¿Seguro? Bloquear</button>`:`<button type="button" data-ask="${esc(x.uid)}">Bloquear</button>`}</div>`;};
  const refs=[...new Set(ADM.P.filter(p=>p.estado==='devolver').map(p=>p.uid))].map(uid=>{const x=(ADM.L||[]).find(y=>y.uid===uid)||{},s=ADM.S.get(uid)||{},v=s.devolver||{},r=x.reembolso;
    return `<div class="adm-r pay-a devolver"><div class="adm-who"><b>💸 Devolver ${v.usd||'?'} USDT a ${esc(x.email||uid)}</b><small>Pagó ${v.usd} USDT${v.prop!=null?` · proporcional a los días que le quedaban: ${v.prop} USDT`:''}. Enviáselo desde tu Binance y marcalo como devuelto.</small>
      ${r&&r.dir?`<div class="pay-row"><span>${r.red==='BPAY'?'Binance Pay ID':'Red '+r.red}</span><b class="mono">${esc(r.dir)}</b><button type="button" data-cpy="${esc(r.dir)}">Copiar</button></div>`:'<small>⏳ Esperando que cargue dónde recibir el dinero (lo ve al entrar a la página).</small>'}
      <div class="adm-f"><input data-rtx="${esc(uid)}" placeholder="Comprobante del envío (opcional)"></div></div><div class="adm-pb"><button type="button" class="g" data-dvok="${esc(uid)}">Marcar como devuelto</button></div></div>`;}).join('');
  const prow=p=>{const c=ADM.chk[p.id];return `<div class="adm-r pay-a ${p.estado}"><div class="adm-who"><b>${esc(p.email||p.uid)} · ${(PLANES.find(x=>x.id===p.plan)||{}).nm||p.plan} · ${p.monto} USDT</b><small>${admDate(p.t)} · ${p.red==='BPAY'?'Binance Pay':p.red} · <span class="mono">${esc(p.txid)}</span></small>
      <small>${p.estado==='ok'?'✓ Activado'+(p.auto?' automáticamente':''):p.estado==='devolver'?'💸 A devolver':p.estado==='devuelto'?'↩️ Devuelto':p.estado==='rechazado'?'✕ Rechazado'+(p.nota?': '+esc(p.nota):''):'⏳ Pendiente'}${c?` · Red: <b class="${c.ok?'up':c.ok===false?'dn':''}">${esc(c.msg)}</b>`:''}</small></div>
      ${p.estado==='pendiente'?`<div class="adm-pb">${p.red!=='BPAY'?`<button type="button" data-ck="${esc(p.id)}">Verificar en la red</button>`:''}<button type="button" class="g" data-ok="${esc(p.id)}">Activar</button><button type="button" data-no="${esc(p.id)}">Rechazar</button></div>`:''}</div>`;};
  const ev=[];for(const x of L)for(const t of (x.ingresos||[]))ev.push([t,x]);ev.sort((a,b)=>b[0]-a[0]);
  const bad=ADM.err?`<div class="adm-warn"><b>Hay que actualizar las reglas de seguridad en Firebase</b> (${esc(ADM.err)}). Las reglas nuevas suman las suscripciones y los pagos.<ol><li>Entrá a Firebase → cripto-live → Firestore → <b>Reglas</b>.</li><li>Borrá lo que hay, pegá estas reglas y tocá <b>Publicar</b>.</li><li>Volvé acá y tocá Actualizar.</li></ol><button type="button" data-copy="1">📋 Copiar las reglas</button><pre>${esc(ADM_RULES)}</pre></div>`:'';
  const C=PAYCFG||{};
  const cfg=`<div class="adm-cfg"><label class="adm-sw"><input type="checkbox" data-cobro="1" ${ACC_CFG.cobro!==false?'checked':''}> <span><b>Cobrar por la página</b><small>Activado: cada cuenta nueva tiene ${PRUEBA_D} días gratis y después tiene que pagar un plan. Desactivado: la página es gratis para todos.</small></span></label>
    <label class="adm-sw"><input type="checkbox" data-solo="1" ${ACC_CFG.soloCuentas?'checked':''}> <span><b>Solo con cuenta</b><small>Nadie puede ver la página sin entrar con Google (con el cobro activado ya es así).</small></span></label>
    <div class="adm-f"><label>Binance Pay ID<input data-cf="payId" value="${esc(C.payId||'')}" placeholder="Ej. 123456789" inputmode="numeric"></label>
    <label>Dirección USDT · TRON (TRC20)<input data-cf="trc20" value="${esc(C.trc20||'')}" placeholder="T…" spellcheck="false"></label>
    <label>Dirección USDT · BNB Smart Chain (BEP20)<input data-cf="bep20" value="${esc(C.bep20||'')}" placeholder="0x…" spellcheck="false"></label>
    <label>Enlace del grupo de Telegram (solo lo ven las cuentas activas)<input data-tg="1" value="${esc(TGLINK||'')}" placeholder="https://t.me/+…" spellcheck="false"></label>
    <button type="button" class="g" data-save="1">Guardar</button>${ADM.saved?'<span class="up"> ✓ Guardado</span>':''}</div>
    ${admDkHTML()}
    <p class="mut" style="font-size:12px;line-height:1.5">Las direcciones las sacás de tu Binance: <b>Billetera → Depositar → USDT</b>, eligiendo la red TRC20 o BEP20. El Pay ID está en <b>Pagar → tu perfil</b>. Los pagos por red se pueden verificar solos (ver "Verificar en la red"); los de Binance Pay los confirmás vos mirando el historial de Binance Pay.</p></div>`;
  const H=`<div class="adm-in"><div class="adm-hd"><button type="button" class="adm-x" data-x="1">← Volver</button><b>👑 Administración</b><button type="button" data-ref="1">↻ Actualizar</button></div>
    ${bad}
    <div class="adm-k"><div><b>${L.length}</b><small>cuentas</small></div><div><b>${n24}</b><small>entraron hoy</small></div><div><b>${pagos}</b><small>con plan pago</small></div><div><b>${prue}</b><small>en prueba</small></div><div class="${pend.length?'warn':''}"><b>${pend.length}</b><small>pagos pendientes</small></div><div><b>${ADM.B.size}</b><small>bloqueadas</small></div></div>
    <div class="int-p adm-t"><button type="button" data-tab="c" class="${ADM.tab==='c'?'on':''}">👥 Cuentas</button><button type="button" data-tab="p" class="${ADM.tab==='p'?'on':''}">💳 Pagos${pend.length?' ('+pend.length+')':''}</button><button type="button" data-tab="i" class="${ADM.tab==='i'?'on':''}">🕓 Ingresos</button><button type="button" data-tab="k" class="${ADM.tab==='k'?'on':''}">⚙️ Cobros</button><button type="button" data-tab="b" class="${ADM.tab==='b'?'on':''}">📊 Bots</button></div>
    ${ADM.L==null&&!ADM.err?'<div class="mut">Cargando…</div>':ADM.tab==='c'?(L.map(row).join('')||'<div class="mut">Todavía no entró nadie desde que existe el registro.</div>')
      +(old.length?`<div class="adm-sub">Cuentas anteriores al registro (${old.length}): aparecen con nombre cuando vuelvan a entrar</div>`+old.map(x=>row({uid:x.uid,email:'',nombre:'Cuenta sin perfil todavía',ultimo:x.updated,visitas:0})).join(''):'')
      :ADM.tab==='p'?(refs+(ADM.P.map(prow).join('')||'<div class="mut">Todavía no hay pagos informados.</div>'))
      :ADM.tab==='k'?cfg
      :ADM.tab==='b'?admBotsHTML()
      :(ev.slice(0,80).map(([t,x])=>`<div class="adm-e"><span>${admDate(t)}</span><b>${esc(x.nombre||x.email)}</b><small>${esc(x.email||'')}</small></div>`).join('')||'<div class="mut">Sin ingresos todavía.</div>')}
    <div class="mut adm-note">Se anota un ingreso cada vez que alguien abre la página con su cuenta (como mucho uno cada 30 min). Al bloquear, la cuenta ve un cartel de "sin acceso" y Firebase le niega sus datos. "Dar acceso" suma días al plan de esa cuenta sin cobrar (regalos o pagos que confirmaste a mano).</div></div>`;keepIn(el,H);}
async function admClick(e){const b=e.target.closest('button,input');if(!b)return;const d=b.dataset;
  if(b.tagName==='INPUT'&&b.type!=='checkbox')return; // tocar una casilla de texto no redibuja el panel (antes se cerraba el teclado y no dejaba escribir)if(e.type==='change'&&!(d.cobro||d.solo))return;if(e.type==='click'&&(d.cobro||d.solo)&&b.tagName==='INPUT')return;
  if(d.x){admClose();return;}if(d.ref){admLoad();return;}if(d.tab){ADM.tab=d.tab;ADM.saved=false;admRender();return;}
  if(d.copy){try{await navigator.clipboard.writeText(ADM_RULES);b.textContent='✓ Copiadas';}catch(_){b.textContent='Seleccioná el texto de abajo y copialo';}return;}
  if(d.ask){ADM.ask=d.ask;admRender();return;}
  if(d.dk){try{if(d.dk==='crear'){if(ADM.dk&&ADM.dk.k&&!confirm('Ya hay una clave. Si creás otra, hasta que la cargues en GitHub la página no va a poder leer los datos nuevos. ¿Seguro?'))return;
        const raw=crypto.getRandomValues(new Uint8Array(32)),k=btoa(String.fromCharCode(...raw));await fbDb.collection('privado').doc('datos').set({k,t:Date.now()});ADM.dk={k,ver:true};}
      else if(d.dk==='ver'){const x=await fbDb.collection('privado').doc('datos').get();ADM.dk=x.exists?Object.assign({ver:true},x.data()):{};}
      else if(d.dk==='copiar'){await navigator.clipboard.writeText(ADM.dk.k);b.textContent='✓ Copiada';return;}
      ADM.dk.h=ADM.dk.k?[...new Uint8Array(await crypto.subtle.digest('SHA-256',b64u8(ADM.dk.k)))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,8):null;DKEY=null;DKEYP=null;}catch(e){alert('No se pudo: '+e.message);}admRender();return;}
  try{
    if(d.bk){const x=(ADM.L||[]).find(y=>y.uid===d.bk)||{};await fbDb.collection('bloqueos').doc(d.bk).set({email:x.email||'',nombre:x.nombre||'',t:Date.now()});ADM.B.set(d.bk,{});ADM.ask=null;}
    else if(d.ub){await fbDb.collection('bloqueos').doc(d.ub).delete();ADM.B.delete(d.ub);}
    else if(d.solo){await fbDb.collection('config').doc('acceso').set({soloCuentas:b.checked,t:Date.now()},{merge:true});return;}
    else if(d.cobro){await fbDb.collection('config').doc('acceso').set({cobro:b.checked,t:Date.now()},{merge:true});return;}
    else if(d.save){const el=$('admBox'),v=k=>(el.querySelector(`[data-cf="${k}"]`).value||'').trim(),tg=(el.querySelector('[data-tg]').value||'').trim();
      await fbDb.collection('config').doc('pagos').set({payId:v('payId'),trc20:v('trc20'),bep20:v('bep20'),t:Date.now()},{merge:true});await fbDb.collection('privado').doc('telegram').set({link:tg,t:Date.now()});TGLINK=tg;ADM.saved=true;}
    else if(d.gr){const x=(ADM.L||[]).find(y=>y.uid===d.gr)||{};if(d.gp==='fin')await fbDb.collection('subs').doc(d.gr).set({hasta:Date.now()-1000,plan:(ADM.S.get(d.gr)||{}).plan||'prueba',upd:Date.now()},{merge:true});else await subGrant(d.gr,+d.gd,d.gp,x.email);await admLoad();return;}
    else if(d.dv){const P=ADM.P.filter(p=>p.uid===d.dv&&p.estado==='ok'),s=ADM.S.get(d.dv)||{},tot=P.reduce((a,p)=>a+(+p.monto||0),0),days=P.reduce((a,p)=>a+(+p.dias||30),0),rem=Math.max(0,(s.hasta-Date.now())/864e5);
      await fbDb.collection('subs').doc(d.dv).set({hasta:Date.now()-1000,devolver:{usd:tot,prop:+(tot*Math.min(1,rem/(days||1))).toFixed(2),t:Date.now(),listo:false},upd:Date.now()},{merge:true});
      for(const p of P)await fbDb.collection('pagos').doc(p.id).set({estado:'devolver',okT:Date.now()},{merge:true});ADM.ask=null;ADM.tab='p';await admLoad();return;}
    else if(d.dvok){const tx=((($('admBox')||document).querySelector(`[data-rtx="${d.dvok}"]`)||{}).value||'').trim(),s=ADM.S.get(d.dvok)||{};
      await fbDb.collection('subs').doc(d.dvok).set({devolver:Object.assign({},s.devolver||{},{listo:true,tx,okT:Date.now()})},{merge:true});
      for(const p of ADM.P.filter(p=>p.uid===d.dvok&&p.estado==='devolver'))await fbDb.collection('pagos').doc(p.id).set({estado:'devuelto',devTx:tx,okT:Date.now()},{merge:true});await admLoad();return;}
    else if(d.cpy!=null){try{await navigator.clipboard.writeText(d.cpy);b.textContent='✓';}catch(_){}return;}
    else if(d.ck){const p=ADM.P.find(x=>x.id===d.ck);ADM.chk[d.ck]={msg:'consultando…'};admRender();ADM.chk[d.ck]=await chainCheck(p);}
    else if(d.ok){const p=ADM.P.find(x=>x.id===d.ok);await subGrant(p.uid,p.dias||(PLANES.find(x=>x.id===p.plan)||{}).d||30,p.plan,p.email);await fbDb.collection('pagos').doc(p.id).set({estado:'ok',okT:Date.now()},{merge:true});await admLoad();return;}
    else if(d.no){await fbDb.collection('pagos').doc(d.no).set({estado:'rechazado',nota:'no se encontró el pago',okT:Date.now()},{merge:true});await admLoad();return;}
  }catch(er){ADM.err=er.code||er.message;}
  admRender();}
function renderAcct(msg){const el=$('acct');
  if(!FIREBASE_CONFIG||!window.firebase){el.innerHTML='';return;}
  if(fbUser){el.innerHTML=`${isAdmin()?'<button class="acct-btn adm-btn" id="admBtn" title="Panel de administración (solo tu cuenta)">👑</button>':''}<button class="acct-btn" id="acctBtn" title="${(fbUser.email||'').replace(/[<>"]/g,'')} · tocar para salir">${fbUser.photoURL?`<img src="${fbUser.photoURL}" alt="" referrerpolicy="no-referrer">`:''}Salir</button>`;
    $('acctBtn').onclick=()=>firebase.auth().signOut();if($('admBtn'))$('admBtn').onclick=admOpen;subBadge();}
  else{el.innerHTML=`<button class="acct-btn" id="acctBtn" title="${msg||'Guarda tus líneas y favoritas en tu cuenta'}">${GICON}Entrar</button>`;
    $('acctBtn').onclick=async()=>{const pr=new firebase.auth.GoogleAuthProvider();
      try{await firebase.auth().signInWithPopup(pr);}
      catch(e){if(e&&e.code==='auth/popup-blocked'){firebase.auth().signInWithRedirect(pr);}
        else if(e&&e.code!=='auth/popup-closed-by-user'&&e.code!=='auth/cancelled-popup-request'){renderAcct('No se pudo entrar: '+(e.code||e.message));}}};}
}
/* rapidez (noviembre 2026): Firebase (cuentas y nube, ~400 KB) ya no frena la primera pantalla: se baja apenas la página se muestra */
const FB_JS=[["firebase-app-compat.js", "sha384-AQ3POAMqIhwS81FrUH95ekxqBZHeP5tG2JfEL3+7GuTtfRLWnrRh32UxwzM+//A9"], ["firebase-auth-compat.js", "sha384-TnlRYaR4JYz/lpaGuaiU61PjNberSA4vjLjtF+oRC/IkohkJqnWxw5EmDSOt1vA1"], ["firebase-firestore-compat.js", "sha384-qn4Jh88HhJA8dplNQyGjOh9OGI4izVhrfj/qIFgaKcdgOE06pXqIKGlsCILZcLAC"]];
function fbLoad(){return FB_JS.reduce((p,[f,i])=>p.then(()=>new Promise((ok,ko)=>{const sc=document.createElement('script');sc.src='https://www.gstatic.com/firebasejs/10.12.2/'+f;sc.integrity=i;sc.crossOrigin='anonymous';sc.onload=ok;sc.onerror=ko;document.head.appendChild(sc);})),Promise.resolve());}
function initCloud(){
  if(FIREBASE_CONFIG&&!window.firebase){fbLoad().then(initCloud).catch(()=>renderAcct());return;}
  if(!FIREBASE_CONFIG||!window.firebase){renderAcct();return;}
  try{firebase.initializeApp(FIREBASE_CONFIG);fbDb=firebase.firestore();}catch(e){console.warn(e);return;}
  try{fbDb.collection('config').doc('acceso').onSnapshot(s=>{ACC_CFG=Object.assign({soloCuentas:false,cobro:true},s.data()||{});accGate();subBadge();if(ADM.open)admRender();},()=>{});}catch(e){}
  try{fbDb.collection('config').doc('pagos').onSnapshot(s=>{PAYCFG=s.data()||{};if(PAYUI.open)payRender();if($('accGate'))accGate();if(ADM.open)admRender();},()=>{});}catch(e){}
  firebase.auth().onAuthStateChanged(async u=>{fbUser=u;cloudReady=false;ACC_AUTH=true;renderAcct();if(!u){if(ADM.open)admClose();try{if(SUBUNS)SUBUNS();if(PAYUNS)PAYUNS();if(BLOQUNS)BLOQUNS();}catch(_){}BLOQUNS=null;SUB=null;SUBOK=false;MYPAY=[];TGLINK=null;PAYUI.open=false;payRender();subBadge();accGate();if(window.__unsubLines){window.__unsubLines();window.__unsubLines=null;}return;}
    if(await accLogin(u))return; // cuenta bloqueada: no se cargan sus datos
    accGate();
    try{const snap=await fbDb.collection('users').doc(u.uid).get(),d=snap.exists?snap.data():{};
      const local=readLocalLines(),lt=+(localStorage.getItem('cv_lines_t')||0);let merged;
      if(!d.linesT){merged={...local};for(const s in (d.lines||{}))merged[s]=[...new Set([...(d.lines[s]||[]),...(local[s]||[])])];}else merged=lt>d.linesT?local:(d.lines||{});
      try{localStorage.setItem('cv_lines',JSON.stringify(merged));localStorage.setItem('cv_lines_t',String(Math.max(lt,d.linesT||0)||Date.now()));}catch(e){}
      try{applyCloudPil(d);}catch(e){}try{applyCloudView(d,true);}catch(e){}
      (d.favs||[]).forEach(f=>favs.add(f));if(Array.isArray(d.pasmio)&&d.pasmio.length&&typeof PASMIO!=='undefined'&&!PASMIO.length){PASMIO=d.pasmio;try{localStorage.setItem('cv_pasmio',JSON.stringify(PASMIO));}catch(e){}}if(Array.isArray(d.lists)&&typeof lstMerge==='function')lstMerge(d.lists);if(Array.isArray(d.ops))mergeOps(d.ops);if(Array.isArray(d.alr))mergeAlr(d.alr);if(d.cu&&typeof d.cu==='object'){CU=normCu(d.cu);try{localStorage.setItem('cv_custom',JSON.stringify(CU))}catch(e){}if(mode==='p'){setNames();if(candles.length)calcInd(true);renderChips();}}try{localStorage.setItem('cv_favs',JSON.stringify([...favs]))}catch(e){}
    }catch(e){console.warn('No se pudo leer la nube',e);}
    cloudReady=true;restoreLines();renderList();cloudSave();
    try{if(window.__unsubLines)window.__unsubLines();window.__unsubLines=fbDb.collection('users').doc(u.uid).onSnapshot(s=>{if(s.metadata.hasPendingWrites)return;const d=s.data()||{},lt=+(localStorage.getItem('cv_lines_t')||0);
      if(d.linesT&&d.linesT>lt){try{localStorage.setItem('cv_lines',JSON.stringify(d.lines||{}));localStorage.setItem('cv_lines_t',String(d.linesT));if(d.tl){TLN=d.tl;localStorage.setItem('cv_tl',JSON.stringify(TLN));}}catch(e){}restoreLines();ovReq();}try{applyCloudPil(d);}catch(e){}try{applyCloudView(d,false);}catch(e){}});}catch(e){}});
}
loadTickers();window.__viewHold=true;{let v=null;try{v=JSON.parse(localStorage.getItem('cv_view')||'null')}catch(e){}
  if(v&&v.m&&v.m!=='a'&&MODES[v.m]){if(v.sym)symbol=v.sym;window.__bootTf=v.tf;applyMode(v.m);}else applyMode('medio');}setTimeout(initCloud,0);setTimeout(()=>{window.__bootOK=1;},8000);setInterval(()=>{if(chartVis())renderLegend();},1500); // la leyenda solo se redibuja si el gráfico se ve

/* ---------- noticias globales (cripto, macro, regulación, geopolítica) ---------- */
const NEWS={items:[],fng:null,upd:0};
const FEEDS=[['CoinDesk','https://www.coindesk.com/arc/outboundfeeds/rss/'],['Cointelegraph','https://cointelegraph.com/rss'],
 ['Google News','https://news.google.com/rss/search?q=bitcoin+OR+crypto+OR+stablecoin+when:1d&hl=en-US&gl=US&ceid=US:en'],
 ['Google News','https://news.google.com/rss/search?q=%22federal+reserve%22+OR+inflation+OR+CPI+OR+tariffs+OR+SEC+OR+recession+when:1d&hl=en-US&gl=US&ceid=US:en'],
 ['CNBC','https://www.cnbc.com/id/100003114/device/rss/rss.html']];
const CATS=[['Macro','#42a5f5',2,/\b(fed|fomc|powell|rate (hike|cut)s?|interest rates?|inflation|cpi|ppi|payrolls?|jobs report|unemployment|recession|gdp|treasur(y|ies)|yields?|dollar|ecb|boj|stimulus|shutdown|debt ceiling|central bank)\b/i],
 ['Regulación','#ab47bc',2,/\b(sec|cftc|regulat\w*|lawsuits?|sues?|ban(s|ned)?|etfs?|bill|senate|congress|legislation|lawmakers?|tax(es)?|custody|approv\w*)\b/i],
 ['Geopolítica','#ef454a',1.5,/\b(war|attacks?|sanctions?|conflict|missiles?|military|israel|iran|russia|ukraine|china|taiwan|tariffs?|trade war)\b/i],
 ['Mercado','#26c6da',1.5,/\b(stocks?|shares|equit(y|ies)|earnings|merval|byma|wall street|nasdaq|s&p|dow jones|ipo|dividends?|guidance|buybacks?|downgrades?|upgrades?|analysts?)\b/i],
 ['Cripto','#f7c548',1,/\b(bitcoin|btc|ethereum|ether|eth|crypto\w*|stablecoins?|blockchain|binance|coinbase|tether|usdt|solana|xrp|defi|liquidat\w*|whales?|microstrategy|blackrock)\b/i]];
const POS=/\b(approv\w*|inflows?|rall(y|ies|ied)|surg\w*|soar\w*|jump\w*|gains?|record high|all-time high|adopt\w*|rate cuts?|cuts? rates|eas(e|es|ing)|dovish|bullish|buys?|bought|accumulat\w*|partnership|rebound\w*|recover\w*|upgrade\w*|clarity|green light|wins?|optimis\w*|reserve|higher)\b/ig;
const NEG=/\b(hack\w*|exploit\w*|attack\w*|lawsuits?|sues?|sued|bans?|banned|crackdown|reject\w*|delay\w*|outflows?|crash\w*|plung\w*|tumbl\w*|drops?|dropped|falls?|fell|slump\w*|sell-?offs?|liquidations?|rate hikes?|hikes?|hawkish|recession|war|sanctions?|tariffs?|fraud|bankrupt\w*|collaps\w*|warns?|warning|fears?|bearish|vulnerab\w*|investigat\w*|probes?|shutdown|default\w*|lower|losses?|panic|risks?)\b/ig;
function scoreNews(title){let imp=0;const tags=[];for(const [n,c,w,re] of CATS)if(re.test(title)){imp+=w;tags.push([n,c]);}
  const p=(title.match(POS)||[]).length,ng=(title.match(NEG)||[]).length;if(/\b(breaking|urgent|record|historic|emergency)\b/i.test(title))imp+=1;
  return {imp,tags,sent:clamp((p-ng)/2)};}
let newsBusy=false;
async function loadNews(){
  if(newsBusy)return;newsBusy=true;const all=[],mk=mode==='a';
  for(const [src,url] of (mk?FEEDS_A:FEEDS)){
    try{const j=await getJ('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(url),10000);
      for(const it of (j.items||[])){let title=(it.title||'').trim(),source=src;const m=title.match(/^(.*) - ([^-]{2,40})$/);if(src==='Google News'&&m){title=m[1];source=m[2];}
        const t=Date.parse(String(it.pubDate||'').replace(' ','T')+'Z');const link=/^https?:\/\//.test(it.link||'')?it.link:'';
        if(!title||isNaN(t))continue;all.push({title,source,link,t,...scoreNews(title)});}}catch(e){}
    await new Promise(r=>setTimeout(r,700));}
  const fg=await safe(getJ('https://api.alternative.me/fng/?limit=1'));
  if(fg&&fg.data&&fg.data[0]){const L={'Extreme Fear':'miedo extremo','Fear':'miedo','Neutral':'neutral','Greed':'codicia','Extreme Greed':'codicia extrema'};
    NEWS.fng={v:+fg.data[0].value,lab:L[fg.data[0].value_classification]||fg.data[0].value_classification};}
  if((mode==='a')!==mk){newsBusy=false;setTimeout(loadNews,100);return;}
  if(all.length){const seen=new Set();
    NEWS.items=all.filter(n=>{const k=n.title.replace(/ - [^-]{2,40}$/,'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,60);if(seen.has(k))return false;seen.add(k);return true;}).sort((a,b)=>b.t-a.t);NEWS.upd=Date.now();}
  newsBusy=false;renderNews();renderLegend();
}
function newsFactors(){
  const out=[],now=Date.now();
  if(NEWS.items.length){let sw=0,ss=0,pos=0,neg=0;
    for(const n of NEWS.items){const age=(now-n.t)/36e5;if(age>12||age<-1||n.imp<1)continue;const w=n.imp*Math.exp(-Math.max(0,age)/6);sw+=w;ss+=w*n.sent;if(n.sent>0)pos++;else if(n.sent<0)neg++;}
    if(sw>0)out.push({k:'news',name:'Noticias globales (12 h)',w:1.2,s:clamp(ss/sw*1.5),txt:`${pos} positivas · ${neg} negativas`,mk:true});}
  if(NEWS.fng&&mode!=='a'){const v=NEWS.fng.v;out.push({k:'fng',name:'Miedo y codicia (contrario)',w:.5,s:clamp(-(v-50)/40),txt:`${v}/100 · ${NEWS.fng.lab}`,mk:true});}
  return out;
}
function ago(t){const m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<60?`hace ${m} min`:m<1440?`hace ${Math.round(m/60)} h`:`hace ${Math.round(m/1440)} d`;}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* las 5 noticias más relevantes: se renuevan cada 8 h; una muy relevante reemplaza a la menos relevante */
const TOPN=5,TOP_MS=8*36e5;
let NTOP={items:[],since:0};try{const s=JSON.parse(localStorage.getItem('cv_newstop')||'null');if(s&&Array.isArray(s.items))NTOP=s;}catch(e){}
const relOf=n=>n.imp+Math.abs(n.sent)+((Date.now()-n.t)<3*36e5?1:0);
const nKey=n=>n.title.replace(/ - [^-]{2,40}$/,'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,60);
function updateNewsTop(){
  const now=Date.now(),pool=NEWS.items.filter(n=>n.imp>=1&&now-n.t<24*36e5).map(n=>({...n,rel:relOf(n)}));
  if(!pool.length)return;
  if(!NTOP.items.length||now-NTOP.since>=TOP_MS){
    const recent=pool.filter(n=>now-n.t<TOP_MS),src=recent.length>=TOPN?recent:pool;
    NTOP={items:src.sort((a,b)=>b.rel-a.rel||b.t-a.t).slice(0,TOPN),since:now};
  }else{
    const have=new Set(NTOP.items.map(nKey));
    for(const c of pool.filter(n=>!have.has(nKey(n))&&n.t>NTOP.since-36e5).sort((a,b)=>b.rel-a.rel)){
      const worst=NTOP.items.reduce((a,b)=>a.rel<=b.rel?a:b);
      if(NTOP.items.length<TOPN){NTOP.items.push(c);have.add(nKey(c));}
      else if(c.imp>=4&&c.rel>=worst.rel+1.5){NTOP.items.splice(NTOP.items.indexOf(worst),1,{...c,hot:true});have.add(nKey(c));}
    }
  }
  try{localStorage.setItem('cv_newstop',JSON.stringify(NTOP))}catch(e){}
}
function renderNews(){
  updateNewsTop();
  const list=NTOP.items.slice().sort((a,b)=>b.rel-a.rel);
  const next=NTOP.since?new Date(NTOP.since+TOP_MS).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}):'';
  $('newsUpd').textContent=NEWS.upd?`· próximo cambio ${next}`:'· cargando…';
  $('newsList').innerHTML=list.map(n=>{const c=n.sent>0?'up':n.sent<0?'dn':'neu',lab=n.sent>0?'▲ Alcista':n.sent<0?'▼ Bajista':'● Neutral',imp=n.imp>=4?'alto':n.imp>=2?'medio':'bajo';
    const ttl=n.link&&/^https?:\/\//i.test(n.link)?`<a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a>`:`<span>${esc(n.title)}</span>`;
    return `<div class="nw"><span class="nt">${ago(n.t)}</span><span class="ntags">${n.tags.map(([t,col])=>`<i style="color:${col};border-color:${col}66">${t}</i>`).join('')}</span>${ttl}<span class="nsrc">${n.hot?'<b class="dn">NUEVA · </b>':''}${esc(n.source)} · impacto ${imp}</span><span class="vp ${c}">${lab}</span></div>`;}).join('')
    ||`<div class="mut">${NEWS.upd?'No hay noticias relevantes en este momento.':'Cargando noticias…'}</div>`;
}
loadNews();setInterval(loadNews,5*60e3);setInterval(renderNews,60e3);

/* ---------- señales de entrada (LONG / SHORT) ----------
   Escanea varias monedas con los mismos cálculos de la página. Una señal solo aparece si:
   la mayoría de indicadores apunta al mismo lado, la temporalidad mayor acompaña,
   la moneda tiene volatilidad para recorrer el movimiento mínimo y el riesgo/beneficio es ≥ 1,4.
   La señal se mantiene hasta que se pierde la oportunidad; luego queda 30 s y se quita. */
const SIGCFG={
  medio:{name:'TRADING',tf:'4h',htf:'1d',min:.0125,maxAtr:.017,H:18,every:180e3,uni:'top',n:400,thr:.5,maxAge:36e5*24},
  x:{name:'SHOOTER',tf:'15m',htf:'1h',min:.016,maxAtr:.027,H:12,every:120e3,uni:'top',n:30,thr:.5,maxAge:36e5*3}};
SIGCFG.p={...SIGCFG.medio,name:'PERSONALIZADO'};
SIGCFG.tx={...SIGCFG.medio,name:'TRADING X'};
SIGCFG.a={name:'ACCIONES',tf:'1d',htf:'1w',min:.05,maxAtr:.08,H:15,every:600e3,uni:'stk',n:30,thr:.5,maxAge:3*864e5};
const SAFE=['BTC','ETH','SOL','BNB','XRP','DOGE','ADA','AVAX','LINK','LTC','TRX','DOT'].map(s=>s+'USDT');
const STABLE=/^(USDC|FDUSD|TUSD|USDP|DAI|BUSD|EUR|USDE|USD1|PYUSD|XUSD|AEUR|EURI|BFUSD|USDS|RLUSD|USDF|FRAX|USDG)USDT$/;
let SIG={medio:[],tx:[],x:[],p:[],a:[]},scanBusy=false,lastScan={medio:0,tx:0,x:0,p:0,a:0};
try{const s=JSON.parse(localStorage.getItem('cv_sig')||'null');if(s&&Array.isArray(s.medio)&&Array.isArray(s.x)){SIG=s;SIG.medio=SIG.medio.filter(x=>x.srv);SIG.x=SIG.x.filter(x=>x.srv);}}catch(e){} // octubre 2026: TRADING y SHOOTER solo del bot 24 h
if(!Array.isArray(SIG.p))SIG.p=[];if(!Array.isArray(SIG.a))SIG.a=[];if(!Array.isArray(SIG.tx))SIG.tx=[];SIG.tx=SIG.tx.filter(x=>x.srv);for(const k of ['medio','tx','x','p','a'])SIG[k]=SIG[k].filter(x=>['t-pb','sh-r','sh-c','sh-k','cu','a-mom','a-rev','c-mom','c-pb','c-reb','c-rup','c-rsi2','tp-r55','tp-u80','tp-x'].includes(x.setup)); // descarta señales de versiones anteriores
const saveSig=()=>{try{localStorage.setItem('cv_sig',JSON.stringify(SIG))}catch(e){}};
function withCandles(cs,fn){const prev=candles;candles=cs;try{return fn();}finally{candles=prev;}}
function universe(m){const cfg=SIGCFG[m];if(m==='a')return stkUniverse();
  if(cfg.uni==='safe')return SAFE.filter(s=>tickers[s]);
  /* todas las líquidas menos las impredecibles: sin estables ni tokens apalancados, con volumen real y sin pumps/dumps de ±25 % en 24 h
     (la volatilidad excesiva se descarta después con el ATR de cada regla) */
  /* octubre 2026 (14 variantes probadas en un año): TRADING y TRADING+ miran todas las cripto con más de 10 M USD de volumen; SHOOTER, las 30 con más volumen.
     Las de menos volumen son las impredecibles: sumarlas empeoró todos los modos. Siguen afuera las que se movieron ±25 % en 24 h. */
  const L=Object.values(tickers).filter(t=>!t.fut&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>UNI_MINVOL&&Math.abs(t.p||0)<25).sort((a,b)=>b.q-a.q);
  if(m==='x'&&SH7.set)return L.filter(t=>SH7.set.has(t.s)&&(t.p||0)>-10).slice(0,cfg.n).map(t=>t.s);
  return L.slice(0,cfg.n).map(t=>t.s);}
/* octubre 2026 · SHOOTER v8: la lista de monedas era la del volumen del momento y una moneda que se desploma entra a "las 30 con más volumen"
   por el pánico: el bot compraba su rebote y seguía cayendo. Diagnóstico de 1 año: con la lista del momento 82,7 % ganadas y +2,6 % por operación;
   usando solo monedas que están entre las 30 con más volumen PROMEDIO de los últimos 7 días y que no cayeron más de 10 % en 24 h:
   84,8 % y +3,7 % (mejor en las dos mitades del año). Las que cayeron más de 10 % en 24 h daban 50 % ganadas y −30 % por operación. */
var SH7={set:null,t:0,busy:false};
async function sh7Load(){if(SH7.busy||Date.now()-SH7.t<36e5&&SH7.set)return;SH7.busy=true;
  try{const L=Object.values(tickers).filter(t=>!t.fut&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>UNI_MINVOL).sort((a,b)=>b.q-a.q).slice(0,70),avg=[];
    for(const t of L){try{const k=await getJ(`${API}/klines?symbol=${t.s}&interval=1d&limit=8`);const c=k.slice(0,-1).slice(-7);if(c.length>=5)avg.push([t.s,c.reduce((a,x)=>a+ +x[7],0)/c.length]);}catch(e){}await new Promise(r=>setTimeout(r,40));}
    if(avg.length>=30){SH7.set=new Set(avg.sort((a,b)=>b[1]-a[1]).slice(0,30).map(x=>x[0]));SH7.t=Date.now();}}finally{SH7.busy=false;}}
/* filtro opcional de monedas en modo "locura" (rango promedio de 1 h de la semana): en la prueba del año no mejoró nada, queda apagado (WILD_MAX=0) */
const UNI_MINVOL=1e7,WILD_MAX=0,WILDC={};
async function wildOK(s,hc){if(!WILD_MAX)return true;const c=WILDC[s];if(!hc&&c&&Date.now()-c.t<36e5)return c.ok;
  try{const b=(hc&&hc.length>=169?hc:await kl(s,'1h',170)).slice(0,-1).slice(-168);if(b.length<100)return true;const v=b.reduce((a,x)=>a+(x.high-x.low)/x.close,0)/b.length*100;WILDC[s]={t:Date.now(),ok:v<=WILD_MAX,v};return v<=WILD_MAX;}catch(e){return true;}}
const kl=(s,t,n)=>getJ(`${KLU(s)}?symbol=${s}&interval=${t}&limit=${n}`).then(d=>d.map(toBar));
function evalCoin(m,cs,hc){
  return withCandles(cs,()=>{
    const i=cs.length-1,c=cs[i].close,v=[],cl=closes();const add=(w,s,txt)=>v.push({w,s:clamp(s),txt});
    const atr=wilder(trArr(),14)[i];
    if(m==='medio'){
      const st=calcST(10,3);add(1.2,st.dir[i],st.dir[i]===1?'Supertrend alcista':'Supertrend bajista');
      const I=calcIchi(),a=I.a[i],b=I.b[i];if(a!=null&&b!=null){const top=Math.max(a,b),bot=Math.min(a,b);add(1,c>top?1:c<bot?-1:0,c>top?'sobre la nube Ichimoku':c<bot?'bajo la nube Ichimoku':'dentro de la nube');}
      const M=calcMACD(),mm=M.macd[i],ms=M.sig[i],h=M.hist[i],hp=M.hist[i-1];if(mm!=null&&ms!=null)add(1,(mm>ms?.7:-.7)+(h>hp?.3:-.3),mm>ms?'MACD alcista':'MACD bajista');
      const r=calcRSI(14)[i];if(r!=null)add(.8,r>75?-.3:r<25?.3:(r-50)/15,'RSI '+r.toFixed(0));
      const A=calcADX(),ax=A.adx[i];if(ax!=null)add(1,((A.pdi[i]-A.mdi[i])/((A.pdi[i]+A.mdi[i])||1))*2*Math.min(1,ax/25),'ADX '+ax.toFixed(0)+(A.pdi[i]>A.mdi[i]?' compradores':' vendedores'));
      const e2=emaArr(cl,200)[i];if(e2!=null)add(1,c>e2?.8:-.8,c>e2?'sobre la EMA 200':'bajo la EMA 200');
    }else{
      const ef=emaArr(cl,9),es=emaArr(cl,21);if(ef[i]!=null&&es[i]!=null)add(1.1,(ef[i]>es[i]?.6:-.6)+(c>ef[i]?.4:-.4),ef[i]>es[i]?'EMA 9 sobre 21':'EMA 9 bajo 21');
      const V=calcVWAP();if(V.v[i]!=null){const z=(c-V.v[i])/((V.u1[i]-V.v[i])||1);add(1,z*.6,c>V.v[i]?'sobre el VWAP':'bajo el VWAP');if(Math.abs(z)>2.2)add(.6,-Math.sign(z),'muy estirado del VWAP');}
      const st=calcST(10,2);add(1.1,st.dir[i],st.dir[i]===1?'Supertrend alcista':'Supertrend bajista');
      const r=calcRSI(7)[i];if(r!=null)add(.7,r>80?-.4:r<20?.4:(r-50)/20,'RSI '+r.toFixed(0));
      const S=calcStochRSI(),k=S.k[i],d=S.d[i];if(k!=null&&d!=null){let s=k>d?.5:-.5;if(k<20&&k>d)s=1;if(k>80&&k<d)s=-1;add(.8,s,'Stoch RSI '+k.toFixed(0));}
      const s=flowScore(cs,i,20);add(1,s,s>0?'compradores agresivos':'vendedores agresivos');
    }
    let sw=0,ss=0;for(const x of v){sw+=x.w;ss+=x.w*x.s;}const score=sw?ss/sw:0;
    let htf=0;const hcl=hc.map(b=>b.close),he=emaArr(hcl,21),hi=hc.length-1;
    if(he[hi]!=null&&he[hi-3]!=null)htf=(hcl[hi]>he[hi]?.5:-.5)+(he[hi]>he[hi-3]?.5:-.5);
    const look=m==='medio'?60:48;let hh=-Infinity,ll=Infinity;for(let j=Math.max(0,i-look);j<i;j++){hh=Math.max(hh,cs[j].high);ll=Math.min(ll,cs[j].low);}
    const reasons=v.filter(x=>Math.sign(x.s)===Math.sign(score)&&Math.abs(x.s)>.2).sort((a,b)=>b.w*Math.abs(b.s)-a.w*Math.abs(a.s)).slice(0,4).map(x=>x.txt);
    const adx=calcADX().adx[i];
    return {score,htf,atr,c,hh,ll,reasons,adx};
  });
}
function buildSignal(m,sym,e){
  const cfg=SIGCFG[m],dir=e.score>0?1:-1,c=e.c,atrP=e.atr/c;
  if(!(atrP>0)||atrP>cfg.maxAtr||Math.abs(e.score)<cfg.thr)return null;
  if(Math.sign(e.htf)!==dir)return null;
  const reach=atrP*Math.sqrt(cfg.H)*1.3;if(reach<cfg.min)return null;
  const slD=Math.max(1.2*atrP,cfg.min*.35),t1=Math.max(cfg.min,slD*1.6);if(t1>reach)return null;
  const tp0=c*(1+dir*t1*.5),tp1=c*(1+dir*t1),tp2=c*(1+dir*Math.max(t1*1.6,reach*.9)),sl=c*(1-dir*slD);
  const obst=dir>0?(e.hh>c*1.002&&e.hh<tp1):(e.ll<c*.998&&e.ll>tp1);
  const nf=newsFactors().find(f=>f.k==='news'),news=nf?nf.s:0;
  const conf=Math.round(clamp(55+40*Math.min(1,(Math.abs(e.score)-cfg.thr)/(1-cfg.thr))+8*Math.min(1,Math.abs(e.htf))-(obst?12:0)+5*news*dir,0,97));
  if(conf<70)return null;
  const zone=c*Math.min(cfg.min*.15,atrP*.5);
  const reasons=e.reasons.slice();if(Math.abs(e.htf)>=1)reasons.push(`temporalidad ${TFS.find(x=>x[0]===cfg.htf)[1]} a favor`);
  if(news*dir>.2)reasons.push('noticias a favor');if(obst)reasons.push(`obstáculo en ${fp(dir>0?e.hh:e.ll)}`);
  return {sym,m,dir,tf:cfg.tf,entry:c,zl:c-zone,zh:c+zone,tp0,tp1,tp2,sl,conf,reasons,t:Date.now(),state:'live'};
}
/* señales fijadas por el usuario: quedan primeras y no se quitan solas hasta desfijarlas */
var LLHIDE=new Set();try{LLHIDE=new Set(JSON.parse(localStorage.getItem('cv_llhide')||'[]'));}catch(e){}
var PINS=new Set();try{PINS=new Set(JSON.parse(localStorage.getItem('cv_pins')||'[]'));}catch(e){}
const savePins=()=>{try{localStorage.setItem('cv_pins',JSON.stringify([...PINS]))}catch(e){}};
function lose(sg,why,win){if(sg.state!=='live')return;sg.state='lost';sg.why=why;sg.win=!!win;sg.lostAt=Date.now();}

/* ===== estrategia v2 (calibrada con backtest sobre datos reales de Binance) =====
   TRADING (4H): sigue la tendencia, pero solo si el ADX confirma (≥25 tendencia fuerte; <20 se acepta con menos peso;
     20–25 se descarta porque en el backtest acertó solo el 42–43 %).
   SHOOTER (5m): en 1–30 min la tendencia NO funcionó (45 %); lo que sí funcionó es la reversión a la media:
     precio fuera de la banda de Bollinger (20,2) con RSI 7 extremo → se opera el rebote.
   "Acierto histórico" = % de veces que, en el backtest, el precio llegó al objetivo 1 antes de moverse lo mismo en contra.
   Se mezcla con tus propias operaciones simuladas a medida que se acumulan. */
const CAL={medio:{'t-pb':{p:86,p3:30,n:73,usd:37.4,txt:'retroceso dentro de la tendencia con volumen bajo'}},
           x:{'sh-r':{p:71,p3:17,n:70,usd:1.8,txt:'rebote desde el extremo (RSI 7 ≤ 25 / ≥ 75) con la tendencia de 15m y BTC a favor'},'sh-c':{p:77,p3:27,n:275,usd:2.1,txt:'rebote tras una caída fuerte (−3 % en 1 h) con la tendencia de 1 h a favor'}}};
/* octubre 2026 · MEDIDAS NUEVAS v2 (TRADING y SHOOTER): apalancamiento, stop y objetivos elegidos juntos para tener más aciertos
   sin ganar menos. Stop = 3 × ATR con tope en el 80 % de la distancia a la liquidación; objetivos 0,5 / 1 / 1,5 × stop.
   Backtest 6 meses con datos de Binance, mismas entradas, con salvavidas y comisiones (0,05 % por lado):
   TRADING × 20 (stop máx. 3,6 %): 245 operaciones · 75 % al objetivo 1 · +8.767 USD (+35,8 por op., factor 1,44)
     página vieja × 15 (+1,25 / +2,5 / +3,75 %, stop 5 %): 274 · 84 % · +4.096 USD (+14,9 por op., factor 1,31)
   SHOOTER × 10 (stop máx. 7,6 %): 187 operaciones · 66 % al objetivo 1 · +350 USD (+1,9 por op., factor 1,22)
     SIN SALVAVIDAS desde octubre 2026: con o sin él ganaba lo mismo (+2,2 % del margen por op.) pero las pérdidas grandes eran más grandes
     (peor operación −110 % del margen con salvavidas, −74 % sin él). Sin salvavidas: 65 % al objetivo 1.
     página vieja × 18 (+1,6 / +3,2 / +4,8 %, stop 4 %): 194 · 71 % · −327 USD (−1,7 por op., factor 0,87)
   usd = resultado promedio por operación en el backtest.
   TRADING v3 (octubre 2026): × 10 y solo a favor de BTC (4h vs EMA 50). Backtest 6 meses: 0,8 señales/día · 81 % al objetivo 1 ·
   +10 % del margen por operación · errores −40 % · peor racha −2,1 márgenes (a × 10 sin filtro: 75 %, +5,4 %, −45 %, −5,6 márgenes).
   TRADING+ suma las señales que faltan.
   SHOOTER v3: RSI 7 ≤ 25 / ≥ 75 (antes 35 / 65) y solo a favor de BTC (1h vs EMA 50). Backtest 6 meses: 0,4 señales/día · 71 % al objetivo 1 ·
   +3,6 % del margen por operación (antes +2,6 %) · peor racha −2,8 márgenes (antes −5,0) · primeros 5 meses +3,4 % (antes −0,1 %).
   Una pre-señal (avisar cuando el RSI está entre 25 y 35) se descartó: solo 1 de cada 4 señales pasa antes por esa zona y 78 % de las pre-señales no se confirman. */
var PLUSG={a:3,r:.35,lev:10,max:.076,cut:.5,label:'350 USD × 7 · stop 3 × ATR · sin salvavidas · aviso de salida si se da vuelta'};
/* octubre 2026 v7: TRADING objetivos 0,75 × stop (antes 0,5) y no entra si el precio se alejó más de 8 % de la EMA 200 · SHOOTER stop 4 ATR y objetivos 0,25 × stop, solo sobre la EMA 200 */
const NEWG={medio:{a:3,r:.75,max:.036},x:{a:4,r:.25,max:.05},tx:{a:3,r:.4,max:.036}},NEWG_SET={'t-pb':1,'tp-r55':1,'tp-u80':1,'sh-r':1,'sh-c':1};
const MINCERT={medio:62,tx:62,x:56,p:0,a:30},MINCERT_SET={'tp-x':60};CAL.a={'a-mom':{p:92,p3:60,n:62,txt:'impulso con volumen fuerte (acciones argentinas)'},'a-rev':{p:79,p3:33,n:58,txt:'agotamiento tras sobrecompra (acciones argentinas)'},'c-mom':{p:51,p3:20,n:786,usd:12.5,txt:'impulso con tendencia semanal y el S&P 500 a favor'},'c-pb':{p:57,p3:23,n:122,usd:16.5,txt:'retroceso dentro de la tendencia con volumen bajo y el S&P 500 a favor'},'c-reb':{p:44,g:44,p3:0,n:2147,usd:25,txt:'rebote tras una caída moderada (sin desplome ni subida histórica), con el S&P 500 sobre su media de 200 días'},'c-rup':{p:43,g:43,p3:1,n:2946,usd:31,txt:'ruptura de máximos de 20 días con volumen, en tendencia alcista y con el S&P 500 sobre su media de 200 días'},'c-rsi2':{p:36,g:52,p3:3,n:5183,usd:19.9,txt:'caída corta (RSI 2 bajo) dentro de una tendencia alcista'},'c-rsi':{p:58,g:58,p3:5,n:1203,usd:25,txt:'RSI diario en 25 o menos: la planilla marca sobreventa (objetivos más cerca, plazo 21 días)'}};CAL.p={cu:{p:50,n:0,txt:'tus ajustes personalizados (sin calibrar)'}};
function calCert(m,setup){
  const c=CAL[m][setup];if(!c)return null;
  const mine=(typeof OPS!=='undefined'?OPS:[]).filter(o=>o.m===m&&o.setup===setup&&o.state!=='open');
  const w=mine.filter(o=>o.hit>0).length,n=mine.length,k=Math.min(c.n,60);
  return {p:Math.round((c.p/100*k+w)/(k+n)*100),n:c.n+n,mine:n};
}
/* tendencia de la temporalidad mayor, solo con velas cerradas */
function htfTrend(hc){const h=hc.slice(0,-1),cl=h.map(b=>b.close),e=emaArr(cl,21),i=h.length-1;if(i<4||e[i]==null||e[i-3]==null)return 0;return (cl[i]>e[i]?.5:-.5)+(e[i]>e[i-3]?.5:-.5);}
function lastBarStats(cc,i){let fl=0,vv=0,vs=0;for(let j=i-2;j<=i;j++){fl+=barDelta(cc[j]);vv+=cc[j].v;}for(let j=Math.max(0,i-19);j<=i;j++)vs+=cc[j].v;
  const b=cc[i];return {flow:vv?fl/vv:0,vr:b.v/((vs/Math.min(i+1,20))||1),body:(b.close-b.open)/((b.high-b.low)||1)};}
/* SHOOTER v6 (5m) · prioridad: tocar los 3 objetivos. 50 USD × 18 · stop/liquidación al 4 % (−36 USD).
   Objetivos +1,6 / +3,2 / +4,8 % (0,4 / 0,8 / 1,2 veces el stop), plazo 4 h. × 18 es el máximo con el que el stop salta antes
   que la liquidación real del exchange (≈ 5 %). Regla: rebote desde el extremo de Bollinger (z ≥ 2 y RSI 7 ≤ 35 / ≥ 65)
   con la tendencia de 15m a favor, en monedas con ATR de 5m entre 1,33 % y 2,67 %.
   Backtest 30 días × 60 criptos (con salvavidas): objetivo 1 el 80 %, los 3 objetivos el 37 %, +12,6 % del margen por operación. */
/* SHOOTER v4 (octubre 2026) · velas de 15 y 30 minutos, solo LONG. Rebote tras una caída fuerte:
   cayó 3 % o más en la última hora, la vela cerró bajo la banda inferior de Bollinger (z ≤ −1,8) con RSI 7 ≤ 35 y la tendencia de 1 h sigue a favor.
   Stop 3 × ATR con tope del 5 % (con × 15 la liquidación está a ~6 %), objetivos 0,35 / 0,7 / 1,05 × stop, plazo 12 h. Las 30 cripto con más volumen.
   Un año entero: 1,5 señales por día, objetivo 1 el 75 %, +2,4 % del margen por operación, +3,7 % por día. En 3 minutos los primeros 8 meses daban pérdida. */
function evalShooter(cs,hc,mins=15){
  const cc=cs.slice(0,-1),back=Math.round(60/mins);
  return withCandles(cc,()=>{
    const i=cc.length-1,cl=closes(),c=cs[cs.length-1].close,cb=cc[i].close,atr=wilder(trArr(),14)[i],atrP=atr/cb;
    const [bm,bs]=smaStd(cl,20),r7=calcRSI(7)[i],adx=calcADX().adx[i],z=bs[i]?(cb-bm[i])/bs[i]:0;
    const h=hc.slice(0,-1),he=emaArr(h.map(b=>b.close),50),hk=h.length-1,up1h=hk>=0&&he[hk]!=null&&h[hk].close>he[hk];
    const drop=i>=back?(cb/cc[i-back].close-1)*100:0;
    const out={keep:true,score:0,dir:0,c,atr,adx,htf:up1h?1:-1,mid:bm[i],reasons:[],setup:null};
    if(r7==null||!(atrP>0))return out; // el stop se recorta al 5 % si 3 ATR es más (así se probó)
    if(!(z<=-1.8&&r7<=35&&drop<=-3&&up1h))return out;
    const e200=emaArr(cl,200)[i];if(!(e200!=null&&cb>e200))return out; // v7: solo con el precio sobre la EMA 200
    out.dir=1;out.score=1;out.setup='sh-c';
    out.reasons.push('cayó '+Math.abs(drop).toFixed(1)+' % en la última hora (velas de '+mins+' min)','cerró bajo la banda inferior de Bollinger','RSI 7 en '+r7.toFixed(0)+' (sobreventa)','la tendencia de 1 h sigue a favor','precio sobre la EMA 200 (tendencia de fondo alcista)','la moneda no está en modo impredecible');
    return out;
  });
}
/* TRADING v6 (4H) · prioridad: tocar los 3 objetivos. 350 USD × 15 · stop/liquidación al 5 % (−262,50 USD).
   Objetivos +1,25 / +2,5 / +3,75 %, plazo 7 días. × 15 es el máximo con el que el stop salta antes que la liquidación real (≈ 6,2 %).
   Regla: retroceso dentro de la tendencia (Supertrend 10,3 + EMA 21/50 + EMA 200 alineadas, RSI 14 bajo 50 en long / sobre 50 en short),
   volumen bajo en el retroceso y ATR de 4H entre 1 % y 1,67 %.
   Backtest ~11 meses × 60 criptos (con salvavidas): objetivo 1 el 87 %, los 3 objetivos el 36 %, +6,5 % del margen por operación. */
/* octubre 2026 · CICLO DEL HALVING: TRADING solo da SHORTS en la fase de caída del ciclo de BTC (del máximo del ciclo hasta ~400 días después).
   4 años de simulación: los shorts en las fases de subida (2022-11 → 2025-10) daban −3,9 % y −7,2 % del margen por operación con 55–59 % ganadas;
   en la caída, +13,5 % y 72 %. Sin ellos: 64 → 69 % ganadas y +3.884 → +6.597 USD en 4 años (mejoró en las dos mitades). Los longs no cambian. */
var CYC_TOPS = ['2013-12-04', '2017-12-17', '2021-11-10', '2025-10-06'].map(d => Date.parse(d + 'T00:00:00Z')); var cycFall = t => CYC_TOPS.some(a => t >= a && t < a + 400 * 864e5);
function evalTrading(cs,hc){
  const cc=cs.slice(0,-1);
  return withCandles(cc,()=>{
    const i=cc.length-1,cl=closes(),c=cs[cs.length-1].close,cb=cc[i].close,atr=wilder(trArr(),14)[i],atrP=atr/cb;
    const st=calcST(10,3).dir[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i],adx=calcADX().adx[i],r14=calcRSI(14)[i],htf=htfTrend(hc),L=lastBarStats(cc,i);
    const out={keep:true,score:0,dir:0,c,atr,adx,htf,reasons:[],setup:null};
    if(e200==null||r14==null)return out;
    const dir=st===1&&e21>e50&&cb>e200?1:st===-1&&e21<e50&&cb<e200?-1:0;
    if(!dir||!(dir>0?r14<50:r14>50)||L.vr>=1||!(atrP>.01&&atrP<=.05/3))return out;
    if(dir<0&&!cycFall(Date.now()))return out; // shorts solo en la fase de caída del ciclo del halving
    /* octubre 2026: el retroceso tiene que frenar al menos media ATR antes de la EMA 50 (1 año, 55 monedas: objetivo 1 del 79 al 84 %, ganancia por operación de +7,5 a +13 % del margen) */
    const d50=dir*(cb-e50)/atr;if(!(d50>=.5))return out;
    if(dir*(cb/e200-1)*100>8)return out; // v7: el precio no se alejó más de 8 % de la EMA 200
    out.setup='t-pb';out.dir=dir;out.score=dir;
    out.reasons.push('tendencia alineada (Supertrend, EMA 21/50/200)','retroceso: RSI 14 en '+r14.toFixed(0),'el retroceso frenó antes de la EMA 50 ('+d50.toFixed(1)+' ATR)','a '+(dir*(cb/e200-1)*100).toFixed(1)+' % de la EMA 200 (el movimiento no está estirado)','volumen bajo en el retroceso','volatilidad justa para el stop');
    if(Math.sign(htf)===dir)out.reasons.push('tendencia diaria a favor');
    return out;
  });
}
async function futData(m,syms){
  const out={};const all=await safe(getJ(`${FAPI}/fapi/v1/premiumIndex`));
  if(Array.isArray(all))for(const x of all)out[x.symbol]={fund:+x.lastFundingRate};
  for(const s of syms){if(!out[s])continue;
    const t=await safe(getJ(`${FAPI}/futures/data/takerlongshortRatio?symbol=${s}&period=${m==='x'?'5m':'1h'}&limit=3`));
    if(Array.isArray(t)&&t.length)out[s].taker=t.reduce((a,x)=>a+ +x.buySellRatio,0)/t.length;}
  return out;
}
/* ACCIONES v2 (octubre 2026): mercado a favor (SPY sobre su EMA 50), dos reglas (impulso c-mom y retroceso c-pb) y
   stop 2 × ATR diario (máx. 9,6 % con × 8) con objetivos 1 / 2 / 3 × stop. Backtest 6 años, 68 acciones de NYSE, comisión 0,1 %:
   6,4 señales/mes · 57 % al objetivo 1 · +3,3 % del margen por operación (factor 1,25) · último año +1,8 %.
   Antes (solo c-mom, stop 7 %, objetivos +1,75 / 3,5 / 5,25 %): 7,1/mes · 78 % · −0,4 % por operación · último año −1,0 %. */
/* ACCIONES v3 (octubre 2026, probado con 224 acciones de NYSE, 6 años): solo impulso con el S&P 500 a favor,
   stop 3 × ATR diario (máx. 9,6 %), objetivos 1 / 2 / 3 × stop, sin salvavidas.
   Primeros 5 años: 673 operaciones · 51 % al objetivo 1 · +2,4 % del margen por operación (factor 1,15).
   Último año: 113 operaciones · 47 % · +2,8 % (factor 1,11). Con el retroceso y stop 2 × ATR daba −0,8 % el último año. */
/* ACCIONES v4 (octubre 2026): antes de dar la señal se mira la historia de la acción.
   Rebote tras una caída moderada: bajó 10 % o más en los últimos 6 meses (120 ruedas), no se desplomó más de 35 % bajo
   su máximo del año (eso suele seguir cayendo) y no viene de una subida histórica (100 % o más sobre su mínimo del año).
   Entra con una vela alcista fuerte. Stop 3 × ATR diario (máx. 9,6 %), objetivos 0,5 / 1 / 1,5 × stop, sin salvavidas.
   Probado en 61 acciones de NYSE con CEDEAR, 2020–2026 (comisión 0,1 %, una señal por acción cada 15 días):
   objetivo 1 el 75,5 % · +10,4 % del margen por operación · ningún año en pérdida · último año 70 % y +7,9 %.
   La regla anterior (impulso con tendencia semanal y S&P 500 a favor) daba 47,8 % y +1,7 %, con 4 años en pérdida. */
/* ACCIONES v5 (octubre 2026, 356 acciones de EE. UU. con velas diarias completas de Yahoo, 6 años; elegido con los primeros 4 y medido en los últimos 2):
   tres reglas (rebote tras caída de 6 meses, ruptura de máximos de 20 días con volumen, RSI 2 bajo en tendencia alcista), stop 4 × ATR diario
   (tope 15 %), objetivos 1 / 2 / 3 × stop y apalancamiento hasta × 8 (menos si el stop queda cerca de la liquidación).
   Prueba: 5,2 señales por día, 52 % ganadas, +4,55 % del margen por operación (+119 USD por día con 500 USD); antes 1,9 por día y +31 USD. */
/* ACCIONES v6 (octubre 2026, misma base de 356 acciones y 6 años; prioridad: ganancia por operación y poca pérdida por operación).
   Dos reglas (rebote tras caída de 6 meses y ruptura de 20 días con volumen) y solo con el S&P 500 sobre su media de 200 días; el RSI 2 sale.
   Stop 2,5 × ATR diario (tope 15 %), objetivos 3 / 6 / 9 × stop (1/3 en cada uno, stop a la entrada tras el 1), hasta × 8, plazo 30 ruedas.
   Prueba (últimos 2 años): +8,04 % del margen por operación (v5 +4,56 %), pérdida media −53 % (v5 −58 %), factor 1,26 (v5 1,16),
   +123 USD por día (v5 +119), 3,1 señales por día (v5 5,2) y 43 % ganadas (v5 52 %). */
/* v6 de menor riesgo (elegida): mismo stop y objetivos, pero el apalancamiento se ajusta a cada acción para que tocar el stop cueste
   siempre ~40 % del margen (× 0,4 / stop, tope × 20; el stop siempre antes de la liquidación). Prueba: +5,17 % por operación,
   pérdida media −37 % (−185 USD), peor operación −42 %, factor 1,24, +79 USD por día, 3,1 señales por día, 43 % ganadas. */
const STKG={a:2.5,r:3,max:.15,L:20,risk:.4};
/* ACCIONES v7 (octubre 2026): regla c-rsi, RSI 14 diario en 25 o menos (la planilla de RSI marca sobreventa) con gestión corta: objetivos 1 / 2 / 3 × stop y plazo 21 días.
   Prueba de 4 años en 357 acciones, junto a las reglas de antes: 115 señales por mes (antes 94), 47 % ganadas (44 %), total +15 % y último año +31 %, peor racha −3.823 USD (−5.005). */
const STKG_RSI={r:1,age:21*864e5,max:25};const stkAge=o=>o&&o.setup==='c-rsi'?STKG_RSI.age:SIM[o.m].maxAge;
const stkLev=sl=>Math.max(1,Math.min(STKG.L,Math.floor(STKG.risk/sl),Math.floor(.8/sl)));
const smaArrS=(v,p)=>{const o=Array(v.length).fill(null);let s=0;for(let i=0;i<v.length;i++){s+=v[i];if(i>=p)s-=v[i-p];if(i>=p-1)o[i]=s/p;}return o;};
/* indicadores de las reglas (dentro de withCandles) y la regla que se cumple en la vela i */
function stkPrepX(b){const cl=b.map(x=>x.close);return {e200:emaArr(cl,200),s200:smaArrS(cl,200),r2:calcRSI(2),vav:smaArrS(b.map(x=>x.v||0),20)};}
function stkSetupAt(b,i,X){const x=b[i],L=lastBarStats(b,i);
  if(L.body>.5&&stkRebote(stkHistory(b,i)))return 'c-reb';
  if(i>=21&&X.e200[i]!=null&&x.close>X.e200[i]&&X.vav[i]&&x.v>1.5*X.vav[i]){let h=0;for(let j=i-20;j<i;j++)h=Math.max(h,b[j].high);if(x.close>h)return 'c-rup';}
  // c-rsi2 quitado en v6 (octubre 2026): con objetivos lejos bajaba la ganancia por operación
  return null;}
function stkHistory(cc,i){let h=0,l=1e18;for(let j=Math.max(0,i-251);j<=i;j++){h=Math.max(h,cc[j].high);l=Math.min(l,cc[j].low);}
  const c=cc[i].close;return {r6:i>=120?(c/cc[i-120].close-1)*100:null,fromHi:(c/h-1)*100,fromLo:(c/l-1)*100};}
const stkRebote=H=>H.r6!=null&&H.r6<=-10&&H.fromHi>-35&&H.fromLo<100;
const TGTS={'t-pb':[.0125,.025,.0375],'sh-r':[.016,.032,.048],'a-mom':[.0175,.035,.0525],'c-mom':[.0175,.035,.0525],'a-rev':[.028,.056,.084]};
function buildSignalV2(m,sym,e,fd){
  const cfg=SIGCFG[m],c=e.c,atrP=e.atr/c;if(!(atrP>0)||(atrP>cfg.maxAtr&&!(e.setup==='tp-x'&&atrP<=.03)))return null;
  const dir=e.dir,setup=e.setup;if(!dir||!setup||!CAL[m][setup])return null;
  const S=SIM[m],T=TGTS[setup]||(m==='p'?TGTS['t-pb']:null);let tp0,tp1,tp2,sl;
  if(setup==='tp-x'&&(!window.__btcDir||window.__btcDir!==dir))return null; // TRADING+ solo a favor de BTC
  if(m==='medio'&&NEWG_SET[setup]&&(!window.__btcDir||window.__btcDir!==dir))return null; // TRADING solo a favor de BTC
  /* octubre 2026 · TRADING v6: solo si la tendencia de BTC tiene fuerza (ADX de 4 h ≥ 24). 4 años con costos reales, elegido con la 1ª mitad y medido en la 2ª:
     1ª mitad −0,9 → +7,5 % del margen por operación; 2ª mitad +14,8 → +20,9 % y 75,7 → 80,2 % ganadas, con el 80 % de las señales */
  if(m==='medio'&&NEWG_SET[setup]&&window.__btcAdx!=null&&window.__btcAdx<24)return null;
  if(setup==='c-reb'||setup==='c-rup'||setup==='c-rsi2'||setup==='c-mom'||setup==='c-pb'||setup==='c-rsi'){const slD=Math.min(STKG.max,Math.max(.004,STKG.a*atrP)),rr=setup==='c-rsi'?STKG_RSI.r:STKG.r;[tp0,tp1,tp2]=[1,2,3].map(k=>c*(1+dir*k*rr*slD));sl=c*(1-dir*slD);}
  else if(setup==='tp-x'){const slD=Math.min(PLUSG.max,PLUSG.a*atrP);[tp0,tp1,tp2]=[1,2,3].map(k=>c*(1+dir*k*PLUSG.r*slD));sl=c*(1-dir*slD);}
  else if(NEWG[m]&&NEWG_SET[setup]){const G=NEWG[m],slD=Math.min(G.max,Math.max(.004,G.a*atrP));[tp0,tp1,tp2]=[1,2,3].map(k=>c*(1+dir*k*G.r*slD));sl=c*(1-dir*slD);}
  else if(T){const liqD=S.maxLoss/(S.margin*S.lev);[tp0,tp1,tp2]=T.map(x=>c*(1+dir*x));sl=c*(1-dir*liqD);}
  else{const reach=atrP*Math.sqrt(cfg.H)*1.3;if(reach<cfg.min)return null;
    const slD=Math.min(Math.max(1.2*atrP,cfg.min*.35),.045),t1=Math.max(cfg.min,slD*1.6);if(t1>reach)return null;
    tp0=c*(1+dir*t1*.5);tp1=c*(1+dir*t1);tp2=c*(1+dir*Math.max(t1*1.6,reach*.9));sl=c*(1-dir*slD);}
  const cal=calCert(m,setup);let conf=cal.p;const reasons=e.reasons.slice(0,4);
  if(m==='medio'&&window.__btcDir){if(window.__btcDir===dir){conf+=2;reasons.push('BTC a favor');}else{conf-=5;reasons.push('BTC en contra: algo menos confiable');}}
  const f=fd&&fd[sym];
  if(f){if(f.taker!=null){if(dir*(f.taker-1)>.05){conf+=2;reasons.push('futuros: compras/ventas a favor');}else if(dir*(f.taker-1)<-.05){conf-=3;reasons.push('futuros: flujo en contra');}}
    if(f.fund!=null){if(dir>0&&f.fund>.0005){conf-=2;reasons.push('funding alto: muchos longs');}else if(dir<0&&f.fund<-.0003){conf-=2;reasons.push('funding negativo: muchos shorts');}else if(dir*f.fund<0){conf+=1;reasons.push('funding a favor');}}}
  const nf=newsFactors().find(x=>x.k==='news');if(nf&&nf.s*dir>.3){conf+=1;reasons.push('noticias a favor');}else if(nf&&nf.s*dir<-.3)conf-=2;
  if(m==='p')conf=e.str;conf=Math.round(clamp(conf,1,99));if(conf<(MINCERT_SET[setup]??MINCERT[m]))return null;
  const zone=c*Math.min(cfg.min*.15,atrP*.5);
  return {sym,m,dir,tf:cfg.tf,entry:c,zl:c-zone,zh:c+zone,tp0,tp1,tp2,sl,conf,setup,reasons,lev:setup==='tp-x'?PLUSG.lev:undefined,
    calTxt:m==='p'?'Señal con tus ajustes · sin calibrar con datos históricos · NO RECOMENDABLE':`llegó al objetivo 1 en el ${cal.p} % y a los 3 objetivos en el ${CAL[m][setup].p3??'—'} % de ${cal.n} casos${CAL[m][setup].usd!=null?` · promedio ${intMoney(CAL[m][setup].usd)} por operación`:''} (${CAL[m][setup].yr?'último año, recalculado cada día':'backtest con salvavidas y comisiones'}) · ${CAL[m][setup].txt}`,t:Date.now(),state:'live'};
}
/* octubre 2026: TRADING y SHOOTER salen solo del bot 24 h (senales.json). Antes cada navegador también buscaba por su cuenta, a distinta hora y con
   su propio historial, y por eso un dispositivo mostraba 6 señales y otro 2. Ahora todas las cuentas y dispositivos ven exactamente las mismas. */
/* ACCIONES también (octubre 2026): las busca un navegador del bot cada 30 min, las 24 h (herramientas/acciones-bot.js abre esta misma página con
   ?bot=acciones, así usa exactamente las mismas reglas, noticias incluidas) y las publica en datos/acciones.json. */
const ACCBOT=/[?&]bot=acciones/.test(location.search);
const BOTSRC=m=>m==='medio'||m==='tx'||m==='x'||(m==='a'&&!ACCBOT);var SRVCHK=0,ACCCHK=0,ACCOPS=null,SRVEST=null;
async function scanSignals(mm){
  if(BOTSRC(mm||mode)){lastScan[mm||mode]=Date.now();try{await ((mm||mode)==='a'?accImport():srvImport());}catch(e){}renderSignals();return;}
  if(scanBusy||((mm||mode)==='a'?!stkReady:!Object.keys(tickers).length))return;
  const m=mm||(mode==='ia'?'medio':mode),cfg=SIGCFG[m];scanBusy=true;lastScan[m]=Date.now();renderSignals();
  try{
    const fresh=[],U=universe(m),fd=m==='a'?null:await safe(futData(m,U));
    if(m==='a'){try{const j=await getJ(`${D912}/historical/usa_stocks/SPY`,20000),c=j.prices.map(Number).filter(x=>x>0).slice(-200),e=emaArr(c,50);window.__spyUp=c.at(-1)>e.at(-1)?1:-1;const c2=j.prices.map(Number).filter(x=>x>0);if(c2.length>=200){const m2=c2.slice(-200).reduce((a,x)=>a+x,0)/200;window.__spy200=c2.at(-1)>m2?1:-1;}}catch(e){}}
    if(m==='x'){try{await sh7Load();}catch(e){}const bk=await safe(kl('BTCUSDT','1h',80));if(bk&&bk.length>60){const cl=bk.slice(0,-1).map(b=>b.close),e=emaArr(cl,50);window.__btcDir1h=cl.at(-1)>e.at(-1)?1:-1;}}
    if(m==='x'){const b4=await safe(kl('BTCUSDT','4h',300));if(b4&&b4.length>210){const cl=b4.slice(0,-1).map(b=>b.close),e2=emaArr(cl,200);if(cl.at(-1)<e2.at(-1)){scanBusy=false;renderSignals();return;}}} // SHOOTER v9: solo con BTC sobre su EMA 200 de 4 h
    if(m==='medio'||m==='p'){const bk=await safe(kl('BTCUSDT','4h',300));if(bk&&bk.length>60){const cc=bk.slice(0,-1),cl=cc.map(b=>b.close),e=emaArr(cl,50);window.__btcDir=cl.at(-1)>e.at(-1)?1:-1;try{window.__btcAdx=withCandles(cc,()=>calcADX(14).adx).at(-1);}catch(_){}}}
    for(const s of U){
      if(m==='a'&&OPS.some(o=>o.m==='a'&&o.sym===s&&Date.now()-o.t<15*864e5))continue; // ACCIONES: una señal por acción cada 15 días (como en la prueba)
      try{let cs,hc,e,tf30=false;
        if(m==='x'){let c30;[cs,c30,hc]=await Promise.all([kl(s,'15m',300),kl(s,'30m',300),kl(s,'1h',200)]);if(cs.length<150||hc.length<60)continue;
          e=evalShooter(cs,hc,15);if(!e.dir){const e2=evalShooter(c30,hc,30);if(e2.dir){e=e2;tf30=true;}}if(e.dir&&!(await wildOK(s,hc)))e.dir=0;}
        else{[cs,hc]=m==='a'?await stkKl(s):await Promise.all([kl(s,cfg.tf,300),kl(s,cfg.htf,120)]);if(cs.length<150||hc.length<30)continue;
          e=m==='p'?evalCustom(cs,hc):m==='a'?evalStock(s,cs,hc):evalTrading(cs,hc);if(m==='medio'&&e.dir&&!(await wildOK(s)))e.dir=0;}
        const ex=SIG[m].find(x=>x.sym===s&&x.state==='live');
        if(!ex&&(m==='medio'||m==='tx'||m==='x')&&OPS.some(o=>o.m===m&&o.sym===s&&(o.state==='open'||Date.now()-o.t<(m==='x'?36e5:24*36e5))))continue; // una operación por moneda a la vez y espera entre señales (como en la simulación)
        if(ex){ex.score=e.score;if(!e.keep&&(Math.sign(e.score)!==ex.dir||Math.abs(e.score)<.2))lose(ex,'los indicadores ya no confirman la dirección');}
        else{const sg=buildSignalV2(m,s,e,fd);if(sg){if(tf30)sg.tf='30m';fresh.push(sg);}}
      }catch(err){}
      await new Promise(r=>setTimeout(r,m==='x'?60:120));
    }
    const live=SIG[m].filter(x=>x.state==='live'&&!x.plus);fresh.sort((a,b)=>b.conf-a.conf);
    for(const f of fresh){
      if(live.length<MAXSIG){addSig(m,f);live.push(f);}
      else{const worst=live.reduce((a,b)=>a.conf<b.conf?a:b);if(f.conf>worst.conf+5){lose(worst,'reemplazada por una señal con más certeza');live.splice(live.indexOf(worst),1,f);addSig(m,f);}}
    }
    saveSig();
  }finally{scanBusy=false;renderSignals();}
}
const MAXSIG=4;
function checkSignals(){
  const now=Date.now();let ch=false;
  for(const m of ['medio','x','p','a'])for(const sg of SIG[m]){
    if(sg.state!=='live')continue;const t=tickers[sg.sym];if(!t)continue;const p=t.c,d=sg.dir;
    if(d*(p-sg.tp1)>=0){lose(sg,'llegó al objetivo 1, ya no hay recorrido para entrar',true);ch=true;}
    else if(d*(sg.sl-p)>=0){lose(sg,'tocó el stop, la señal se invalidó');ch=true;}
    else if(d*(p-sg.entry)>Math.abs(sg.tp1-sg.entry)*.35){lose(sg,'el precio ya se alejó de la zona de entrada');ch=true;}
    else if(now-sg.t>SIGCFG[m].maxAge){lose(sg,'pasó demasiado tiempo sin moverse');ch=true;}
  }
  for(const m of ['medio','x','p','a']){const n=SIG[m].length;SIG[m]=SIG[m].filter(s=>s.state==='live'||now-s.lostAt<30e3);if(SIG[m].length!==n)ch=true;}
  if(ch)saveSig();renderSignals();
}
const SIGCARD_MS=36e5;var SIGHIDE=new Set();try{SIGHIDE=new Set(JSON.parse(localStorage.getItem('cv_sighide')||'[]'));}catch(e){}
/* ---------- 📷 PILOTEAR DESDE UNA CAPTURA DE BINANCE (noviembre 2026) ----------
   Lee la captura de "Posiciones" de Binance Futuros en el celular (con Tesseract, todo dentro del navegador: la imagen no se sube a ningún lado),
   arma cada operación (moneda, LONG/SHORT, X, aislado/cruzado, entrada, margen) y la compara con lo que ya pilotea:
   nueva → se agrega · ya está pero cambió (entrada promediada, X, o margen que le sumaste) → se actualiza · igual → no se toca.
   El margen extra se calcula: margen que muestra Binance − (cantidad × entrada ÷ X). Si una tarjeta quedó cortada en la captura, avisa y no la usa. */
/*OCRPARSE*/function ocrParse(text){
  const L=String(text||'').split(/\n+/).map(x=>x.replace(/[®©@]/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  const nums=l=>(l.replace(/(\d),(\d{3})/g,'$1$2').match(/[-−]?\d+(?:\.\d+)?%?/g)||[]).map(x=>({v:parseFloat(x.replace('−','-')),pc:/%$/.test(x)}));
  const nextNums=(i,k)=>{for(let j=i+1;j<Math.min(L.length,i+3);j++){const n=nums(L[j]);if(n.length>=k)return n;}return null;};
  const out=[];let c=null;const nu=()=>{c={raw:[]};out.push(c);};
  for(let i=0;i<L.length;i++){const l=L[i];
    const h=l.match(/([A-Z0-9]{2,20})USDT\b/);
    if(h&&/(aislad|cruzad|isolat|cross)/i.test(l)){nu();c.sym=h[1]+'USDT';c.mt=/(cruzad|cross)/i.test(l)?'cruzado':'aislado';const x=l.match(/(\d{1,3})\s*[xX]\b/);if(x)c.lev=+x[1];
      if(/^\W{0,2}S\W/.test(l)||/\b(short|vender|venta)\b/i.test(l))c.side=-1;else if(/^\W{0,2}B\W/.test(l)||/\b(long|comprar|compra)\b/i.test(l))c.side=1;continue;}
    /* otro formato (Binance TradFi / app nueva): "Long Aislado 6x > | -6.0249(-7.71%)" con el símbolo en la línea de arriba */
    if(/\b(long|short)\b/i.test(l)&&/(aislad|cruzad|isolat|cross)/i.test(l)&&!/USDT\b/.test(l)){nu();c.ex='bingx';c.side=/short/i.test(l)?-1:1;c.mt=/(cruzad|cross)/i.test(l)?'cruzado':'aislado';const x=l.match(/(\d{1,3})\s*[xX]\b/);if(x)c.lev=+x[1];
      const pv=l.replace(/\d{1,3}\s*[xX]\b/,' ').replace(/\(\s*-\s+/g,'(-');const nn=nums(pv.slice(pv.search(/[|>]/)+1>0?pv.search(/[|>]/)+1:0));const a=nn.filter(x=>!x.pc),b=nn.find(x=>x.pc);if(a.length)c.pnl=a[0].v;if(b)c.roi=b.v;
      const prev=(L[i-1]||'').match(/^\W*([A-Z][A-Z0-9.]{1,11})\b/);if(prev&&!/^(PNL|USDT|LONG|SHORT)$/.test(prev[1]))c.sym=prev[1];continue;}
    {const m=l.match(/(posici[oó]n|position|cantidad|qty)\s*\(\s*([A-Z0-9.]{2,12})\s*\)/i);if(m&&/marg/i.test(l)){const n=nextNums(i,2);if(!c||c.qraw!=null||c.size!=null)nu();if(!c.sym)c.sym=m[2].toUpperCase();if(n){const a=n.filter(x=>!x.pc);if(a.length>=2){c.qraw=Math.abs(a[0].v);c.margin=a[1].v;}const b=n.find(x=>x.pc);if(b)c.ratio=b.v;}continue;}}
    if(/pnl/i.test(l)&&/roi/i.test(l)){const n=nextNums(i,2);if(!c||c.pnl!=null)nu();if(n){const a=n.filter(x=>!x.pc),b=n.find(x=>x.pc);if(a.length)c.pnl=a[0].v;if(b)c.roi=b.v;}continue;}
    if(/(tama|size)/i.test(l)&&/marg/i.test(l)){const n=nextNums(i,2);if(!c||c.size!=null)nu();if(n){const a=n.filter(x=>!x.pc);if(a.length>=2){c.size=Math.abs(a[0].v);c.margin=a[1].v;}const b=n.find(x=>x.pc);if(b)c.ratio=b.v;}continue;}
    if(/(entrada|entry)/i.test(l)&&/(marca|mark)/i.test(l)){const n=nextNums(i,2);if(!c||c.entry!=null)nu();if(n){const a=n.filter(x=>!x.pc);if(a.length>=2){c.entry=a[0].v;c.mark=a[1].v;if(a[2])c.liq=a[2].v;}}continue;}}
  for(const c of out){delete c.raw;if(c.qraw>0&&c.mark>0&&!(c.size>0))c.size=c.qraw*c.mark;c.ok=c.entry>0&&c.mark>0&&c.size>0&&c.margin>0;if(!c.ok)continue;
    const qty=c.size/c.mark;c.qty=qty;
    c.dir=c.pnl!=null&&Math.abs(c.mark-c.entry)/c.entry>1e-4&&c.pnl!==0?(Math.sign(c.pnl)===Math.sign(c.mark-c.entry)?1:-1):(c.side||1);
    if(!c.lev&&c.pnl&&c.roi)c.lev=Math.max(1,Math.round(c.size*Math.abs(c.roi)/100/Math.abs(c.pnl)));
    if(!c.lev)c.lev=Math.max(1,Math.round(qty*c.entry/c.margin));
    c.base=+(qty*c.entry/c.lev).toFixed(2);const ex=c.margin-c.base;c.extra=ex>Math.max(1,c.base*.03)?+ex.toFixed(2):0;c.mg=c.extra?c.base:c.margin;}
  return out;}/*OCRPARSE*/
var PIO={busy:false,items:[]};
async function ocrLib(){if(window.Tesseract)return;await new Promise((ok,ko)=>{const sc=document.createElement('script');sc.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';sc.onload=ok;sc.onerror=ko;document.head.appendChild(sc);});}
async function pilImgRead(files){files=[...files].slice(0,10);const out=$('pilImgOut');if(PIO.busy||!files.length)return;PIO.busy=true;try{PILMK.t=0;pilMarks();}catch(e){}out.innerHTML='<div class="pio">📷 Leyendo… (la primera vez baja el lector, unos segundos)</div>';
  try{await ocrLib();let k=0;const w=await Tesseract.createWorker('eng',1,{logger:m=>{if(m.status==='recognizing text'&&m.progress!=null)out.innerHTML=`<div class="pio">📷 Leyendo ${files.length>1?`la captura ${k+1} de ${files.length}`:'la captura'}… ${Math.round(m.progress*100)} %</div>`;}});
    let P=[];for(k=0;k<files.length;k++){const {data}=await w.recognize(files[k]);P=P.concat(ocrParse(data.text));}await w.terminate();
    /* la misma tarjeta puede salir en dos capturas (si se superponen): queda una sola, la completa */
    const U=[];for(const c of P){const same=U.find(u=>u.ok&&c.ok&&u.entry===c.entry&&u.size===c.size&&u.margin===c.margin);if(same){if(!same.sym&&c.sym)Object.assign(same,{sym:c.sym,mt:c.mt||same.mt});continue;}
      if(!c.ok&&c.sym&&P.some(o=>o.ok&&o.sym===c.sym))continue;U.push(c);}
    for(let k2=0;k2<20&&!(PILMK.m&&Object.keys(PILMK.m).length);k2++)await new Promise(z=>setTimeout(z,250));pioBuild(U);}
  catch(e){out.innerHTML=`<div class="pio">No se pudo leer la imagen (${esc(String(e&&e.message||e).slice(0,80))}). Probá con otra captura.</div>`;}
  finally{PIO.busy=false;}}
/* perpetuo de Binance para un símbolo (BTC, NVDA, YPF…): con precio de marca de Futuros, aunque la lista esté mostrando acciones */
function pioPerp(s){s=String(s).toUpperCase();const k=/USDT$/.test(s)?s:s+'USDT';return (PILMK.m&&PILMK.m[k])||(tickers[k]&&!tickers[k].kind)?k:null;}
function pioPx(s){return (PILMK.m&&PILMK.m[s])||(tickers[s]&&tickers[s].c)||null;}
function pioBuild(P){const items=[];
  for(const c of P){if(!c.ok){items.push({k:'cut',c});continue;}
    const pp=c.sym?pioPerp(c.sym):null;let sym=pp||(c.sym&&/USDT$/.test(c.sym)&&tickers[c.sym]?c.sym:c.sym&&!/USDT$/.test(c.sym)&&typeof STK!=='undefined'&&STK[c.sym]?c.sym:null),cands=[];c.mk=sym&&!/USDT$/.test(sym)?'a':'c';
    if(!sym){cands=Object.keys(tickers).filter(s=>{const v=pioPx(s);return v&&Math.abs(v/c.mark-1)<.004;}).sort((a,b)=>Math.abs(pioPx(a)/c.mark-1)-Math.abs(pioPx(b)/c.mark-1)).slice(0,6);
      const open=cands.filter(s=>PIL.some(p=>!p.closed&&p.sym===s&&p.dir===c.dir));if(open.length===1)sym=open[0];else if(cands.length===1)sym=cands[0];}
    const p=sym?PIL.find(x=>!x.closed&&x.dir===c.dir&&(x.sym===sym||x.sym===sym.replace(/USDT$/,'')||x.sym+'USDT'===sym)):null;
    if(!sym){items.push({k:'pick',c,cands,on:true});continue;}
    if(!p){items.push({k:'new',c,sym,on:true,guess:!c.sym});continue;}
    const ch=[];if(Math.abs(p.entry/c.entry-1)>5e-4)ch.push(`entrada ${fp(p.entry)} → ${fp(c.entry)}`);if(p.lev!==c.lev)ch.push(`${p.lev}x → ${c.lev}x`);
    if(Math.abs((p.margin||0)-c.mg)>=.01)ch.push(`margen ${p.margin} → ${c.mg} USD`);if(c.liq>0&&Math.abs((p.bnLiq||pilLiqPx(p))/c.liq-1)>1e-4)ch.push(`liquidación ${fpL(p.bnLiq||pilLiqPx(p))} → ${fp(c.liq)}`);if(!p.qty||Math.abs(p.qty/c.qty-1)>1e-4)ch.push(`cantidad exacta ${(+c.qty.toPrecision(6)).toLocaleString('es-AR')}`);if(Math.abs((p.extra||0)-c.extra)>=.01)ch.push(`margen que sumaste ${p.extra||0} → ${c.extra} USD`);
    if(c.mt&&p.mt!==c.mt)ch.push(`${p.mt||'aislado'} → ${c.mt}`);
    items.push(ch.length?{k:'upd',c,sym,p,ch,on:true,guess:!c.sym}:{k:'same',c,sym,p});}
  PIO.items=items;pioRender();}
function pioRender(){const out=$('pilImgOut'),I=PIO.items;if(!I.length){out.innerHTML='<div class="pio">No encontré operaciones en la captura. Tiene que ser la pantalla de <b>Posiciones</b> de Futuros, con las tarjetas completas.</div>';return;}
  const nm=s=>s?s.replace('USDT',''):'?',dd=c=>`${c.dir>0?'LONG':'SHORT'} ${c.lev}x ${c.mt||'aislado'} · entrada ${fp(c.entry)} · margen ${c.margin} USD${c.liq?` · liquidación ${fp(c.liq)}`:''}`;
  const rows=I.map((x,i)=>{const c=x.c;
    if(x.k==='cut')return `<div class="pio-r"><span>⚠️</span><div>Una operación quedó cortada en la captura${c.sym?` (<b>${nm(c.sym)}</b>)`:''} y no se pudo leer completa.<small>Sacá otra captura donde se vea entera (entrada, marca, tamaño y margen).</small></div></div>`;
    if(x.k==='same')return `<div class="pio-r"><span>✓</span><div><b>${nm(x.sym)}</b> ya está igual en Pilotear.<small>${dd(c)}</small></div></div>`;
    const cb=`<input type="checkbox" data-pio="${i}"${x.on?' checked':''}>`;
    if(x.k==='pick')return `<div class="pio-r">${cb}<div>Operación sin nombre en la captura (arriba de todo, cortada).<small>${dd(c)} · precio de marca ${fp(c.mark)}</small><select data-pios="${i}"><option value="">¿Qué moneda es?</option>${x.cands.map(s=>`<option value="${s}">${nm(s)} (ahora ${fp(pioPx(s))})</option>`).join('')}</select></div></div>`;
    if(x.k==='new')return `<div class="pio-r">${cb}<div>🆕 <b>${nm(x.sym)}</b> nueva: se agrega a Pilotear${x.guess?' <small>(moneda deducida por el precio)</small>':''}.<small>${dd(c)}${c.extra?` · incluye ${c.extra} USD que sumaste`:''}</small></div></div>`;
    return `<div class="pio-r">${cb}<div>✏️ <b>${nm(x.sym)}</b> se actualiza${x.guess?' <small>(moneda deducida por el precio)</small>':''}:<small>${x.ch.join(' · ')}</small></div></div>`;}).join('');
  const n=I.filter(x=>x.on&&(x.k==='new'||x.k==='upd'||(x.k==='pick'&&x.sym))).length;
  out.innerHTML=`<div class="pio"><b>📷 Lo que leí en la captura</b>${rows}<div class="pio-b"><button type="button" class="ok" data-pioa="1"${n?'':' disabled'}>Aplicar (${n})</button><button type="button" class="no" data-pioa="0">Cancelar</button></div>
    <small class="mut">Revisá antes de aplicar: la lectura de la imagen puede equivocarse en algún número.</small></div>`;}
/* la captura no dice cuándo abriste: se estima con la última vela (1 h, hasta 41 días; si no, diaria) que pasó por el precio de entrada.
   Con eso el "RSI ini" es el de ese momento y no el de cuando importaste. */
async function pioEstT(sym,entry){for(const [tf,n] of [['1h',1000],['1d',1000]]){try{const b=await kl(sym,tf,n);for(let i=b.length-1;i>=0;i--)if(b[i].low<=entry&&entry<=b[i].high)return (+b[i].t)+(tf==='1h'?18e5:432e5);}catch(e){}}return null;}
(function pilToPerp(k0){setTimeout(()=>{for(const p of PIL)if(p.qty>0&&!p.bn&&!p.src&&!p.closed&&(p.mk==='a'||(typeof STK!=='undefined'&&STK[bxBase(p.sym)])||(Object.keys(tickers).length>200&&!(tickers[p.sym]&&!tickers[p.sym].fut&&!tickers[p.sym].kind))))p.src='bingx';if(!(PILMK.m&&Object.keys(PILMK.m).length)){try{pilMarks();}catch(e){}if(k0<8)pilToPerp(k0+1);return;}let ch=0;for(const p of PIL)if(p.mk==='a'&&p.qty>0&&!p.bn&&!p.closed){const k=pioPerp(p.sym);if(k){p.sym=k;p.mk='c';p.a=null;p.plan=null;p.tEst=2;for(const r of Object.keys(RSIE))if(r.startsWith('pil'+p.id+'|'))delete RSIE[r];setTimeout(()=>pilFixT(p),(ch++)*400);}}if(ch){savePil();pilRender();pilTick();}},k0?5000:4000);})(0);
setTimeout(()=>{let i=0;for(const p of PIL)if(p.qty>0&&!p.bn&&!p.tEst&&!p.closed&&(p.mk||'c')==='c'){p.tEst=2;setTimeout(()=>pilFixT(p),(i++)*400);}},6000);
async function pilFixT(p){const t=await pioEstT(p.sym,p.entry);if(t&&t<Date.now()){p.t=Math.min(t,Date.now()-6e4);p.tEst=1;for(const k of Object.keys(RSIE))if(k.startsWith('pil'+p.id+'|'))delete RSIE[k];savePil();pilRender();}}
function pioApply(){let add=0,upd=0;const fix=[];for(const x of PIO.items){if(!x.on)continue;const c=x.c;
    if(x.k==='pick'){if(!x.sym)continue;const p=PIL.find(y=>!y.closed&&y.sym===x.sym&&y.dir===c.dir);if(p){x.k='upd';x.p=p;}else x.k='new';}
    if(x.k==='new'){if(PIL.filter(p=>!p.bn&&!p.closed).length>=20)continue;PIL.push({id:x.sym+'-'+Date.now()+'-'+add,src:c.ex||null,bxRef:null,sym:x.sym,mk:/USDT$/.test(x.sym)?'c':'a',tf:'4h',tEst:1,mt:c.mt||'aislado',cuenta:0,extra:c.extra,open:true,dir:c.dir,entry:c.entry,lev:c.lev,margin:c.mg,qty:+c.qty.toPrecision(10),bnLiq:c.liq>0?c.liq:null,t:Date.now(),state:null,ll:null,closed:false});add++;}
    else if(x.k==='upd'){Object.assign(x.p,{src:c.ex||x.p.src||null,sym:x.sym,mk:/USDT$/.test(x.sym)?'c':'a',entry:c.entry,lev:c.lev,margin:c.mg,extra:c.extra,mt:c.mt||x.p.mt||'aislado',qty:+c.qty.toPrecision(10),bnLiq:c.liq>0?c.liq:null,ll:null,a:null,plan:null});if(x.p.closed&&x.p.state==='liq'){x.p.closed=false;x.p.state=null;}if(x.p.tEst)fix.push(x.p);upd++;}}
  for(const p of PIL)if(p.src==='bingx'&&!p.closed&&p.t>Date.now()-6e4||PIO.items.some(x=>x.p===p&&x.c&&x.c.ex)){const it=PIO.items.find(x=>(x.p===p||x.sym===p.sym)&&x.c&&x.c.mark),v=pilPxBase(p);if(it&&v)p.bxRef={mark:it.c.mark,src:v,t:Date.now()};}
  savePil();pilRender();pilTick();PIO.items=[];$('pilImgOut').innerHTML=`<div class="pio">Listo: ${add} nueva${add===1?'':'s'} y ${upd} actualizada${upd===1?'':'s'}. La hora en que abriste cada una se estima por el precio de entrada (para el RSI ini).</div>`;
  for(const p of PIL)if(p.tEst===1&&!p.closed&&(p.mk||'c')==='c')fix.push(p);[...new Set(fix)].forEach((p,i)=>{p.tEst=2;setTimeout(()=>pilFixT(p),i*400);});}
$('pilImgBtn').onclick=()=>$('pilImgIn').click();
$('pilImgIn').onchange=e=>{const f=e.target.files;if(f&&f.length)pilImgRead(f);e.target.value='';};
$('pilImgOut').addEventListener('change',e=>{const t=e.target;if(t.dataset.pio!=null){PIO.items[+t.dataset.pio].on=t.checked;pioRender();}else if(t.dataset.pios!=null){const x=PIO.items[+t.dataset.pios];x.sym=t.value||null;pioRender();}});
$('pilImgOut').addEventListener('click',e=>{const b=e.target.closest('[data-pioa]');if(!b)return;if(b.dataset.pioa==='1')pioApply();else{PIO.items=[];$('pilImgOut').innerHTML='';}});
/* ---------- 💸 INGRESOS PASIVOS (noviembre 2026) ----------
   Ranking de dónde rinde más la plata sin hacer nada, ordenado por cuánto ganás por cada $1.000.000 en un mes.
   Datos en vivo de ArgentinaDatos (api.argentinadatos.com, se lee desde el navegador): plazos fijos de cada banco (TNA a 30 días, BCRA),
   fondos money market que usan las billeteras y bancos (rendimiento de los últimos días), Letras del Tesoro (LECAP, tasa mensual al vencimiento),
   inflación del último mes y rendimientos en dólares/cripto. Las cuentas remuneradas que no publican datos abiertos (Naranja X, Personal Pay, Claro Pay,
   Lemon, Reba) van con la última tasa publicada por iProUP y su fecha. */
var PAS={t:0,d:null,busy:false};
/* dónde ir a poner la plata (sitio oficial) */
const PAS_URL=[[/plazo fijo uva/i,'https://www.bna.com.ar'],[/naci[oó]n/i,'https://www.bna.com.ar'],[/galicia|fima/i,'https://www.galicia.ar'],[/santander|super ahorro/i,'https://www.santander.com.ar'],[/bbva|fba/i,'https://www.bbva.com.ar'],[/macro|pionero/i,'https://www.macro.com.ar'],
  [/icbc|industrial and commercial|alpha/i,'https://www.icbc.com.ar'],[/cuenta dni|provincia|1822/i,'https://www.bancoprovincia.com.ar'],[/credicoop/i,'https://www.bancocredicoop.coop'],[/patagonia/i,'https://www.bancopatagonia.com.ar'],[/supervielle/i,'https://www.supervielle.com.ar'],
  [/ciudad/i,'https://www.bancociudad.com.ar'],[/hipotecario/i,'https://www.hipotecario.com.ar'],[/brubank/i,'https://www.brubank.com'],[/ual[aá]/i,'https://www.uala.com.ar'],[/cocos/i,'https://cocos.capital'],[/reba/i,'https://www.reba.com.ar'],
  [/bica/i,'https://www.bancobica.com.ar'],[/meridian/i,'https://www.bancomeridian.com'],[/mariva/i,'https://www.mariva.com.ar'],[/del sol/i,'https://www.bancodelsol.com'],
  [/mercado (pago|fondo)/i,'https://www.mercadopago.com.ar'],[/naranja/i,'https://www.naranjax.com'],[/carrefour/i,'https://www.bancodeservicios.com.ar'],[/montemar/i,'https://www.google.com/search?q=Montemar+Pay+cuenta+remunerada'],[/personal pay/i,'https://www.personalpay.com.ar'],[/claro pay/i,'https://www.claropay.com.ar'],[/lemon/i,'https://www.lemon.me'],[/balanz/i,'https://balanz.com'],
  [/nexo/i,'https://nexo.com'],[/belo/i,'https://www.belo.app'],[/ripio/i,'https://www.ripio.com'],[/letsbit/i,'https://letsbit.io'],[/fiwind/i,'https://fiwind.io'],[/satoshitango/i,'https://www.satoshitango.com'],[/astropay/i,'https://www.astropay.com']];
/* página para hacer el plazo fijo online (la que enlaza el comparador del BCRA); si la API no la trae */
const PAS_PF=[[/bica/i,'https://plazofijo.bancobica.com.ar']];
const pasPF=e=>{for(const [re,u] of PAS_PF)if(re.test(e))return u;return '';};
const PAS_BCRA='https://www.bcra.gob.ar/plazos-fijos-online/';
const pasUrl=n=>{for(const [re,u] of PAS_URL)if(re.test(n))return u;return 'https://www.google.com/search?q='+encodeURIComponent(n+' Argentina');};
const PAS_QUE={pf:'Plazo fijo: dejás los pesos 30 días a una tasa fija y al vencer te devuelven todo más el interés. Lo ofrece una entidad financiera regulada por el BCRA (banco o compañía financiera) y está cubierto por el seguro de depósitos (SEDESA) hasta su tope. Se hace desde el home banking o la app.',
  fci:'Fondo común de inversión (FCI) "money market", regulado por la CNV: junta la plata de muchos ahorristas y la pone en plazos fijos y cauciones. Rinde todos los días y se retira al instante desde la app. No es un banco ni un plazo fijo: no tiene seguro de depósitos, pero el riesgo es muy bajo.',
  cta:'Cuenta remunerada de una billetera virtual: una empresa de pagos (no es un banco) supervisada por el BCRA. El saldo rinde todos los días, por lo general invirtiéndolo en un fondo money market, y se usa cuando quieras. No tiene seguro de depósitos y la tasa la cambia la empresa.',
  lecap:'LECAP (Letra Capitalizable del Tesoro): un bono corto en pesos que emite el Estado Nacional. Comprás hoy más barato y al vencer cobrás el valor completo: esa diferencia es la ganancia, fija si la tenés hasta el final. Se compra en un broker (ALyC) con cuenta comitente, por ejemplo Cocos, Balanz, IOL o el broker de tu banco.',
  uva:'Plazo fijo UVA: tu plata se ajusta por inflación (UVA) y además paga una tasa chica fija (alrededor de 1 % anual). Hay que dejarla mínimo 90 días; algunos bancos permiten sacarla antes ("precancelable") ganando menos. Está cubierto por el seguro de depósitos. Si la inflación baja, rinde menos: acá se estima con la del último mes.',
  cripto:'Rendimiento en dólares digitales (stablecoins como USDT o USDC): la plataforma presta tus dólares y te paga interés. La ganancia es en dólares, depende de que la plataforma cumpla y no hay seguro de depósitos ni respaldo del BCRA.'};
const PAS_LINKS={lecap:[['Cocos','https://cocos.capital'],['IOL','https://www.invertironline.com'],['Balanz','https://balanz.com']]};
const PAS_FCI=[['Mercado Pago','Mercado Fondo - Clase A','Cuenta (fondo Mercado Fondo) · se retira al instante'],['Ualá','Ualintec Ahorro Pesos - Clase A','Cuenta remunerada (fondo Ualintec) · al instante'],
  ['Banco Galicia','Fima Premium - Clase A','Fondo Fima Premium desde la app · al instante'],['Banco Nación','Pellegrini Renta Pesos - Clase A','Fondo Pellegrini desde la app · al instante'],
  ['Banco Provincia / Cuenta DNI','1822 Raices Ahorro Pesos - Clase A','Fondo 1822 Raíces · al instante'],['Cocos','Cocos Ahorro - Clase A','Fondo Cocos Ahorro · al instante'],['Balanz','Balanz Capital Money Market - Clase A','Fondo money market · al instante'],
  ['Banco Santander','Super Ahorro $ - Clase A','Fondo Super Ahorro $ · al instante'],['BBVA','FBA Renta Pesos - Clase A','Fondo FBA Renta Pesos · al instante'],['Banco Macro','Pionero Pesos - Clase A','Fondo Pionero Pesos · al instante'],['ICBC','Alpha Pesos - Clase A','Fondo Alpha Pesos · al instante']];
/* las que no salen en los datos abiertos: última tasa publicada (iProUP) */
const PAS_CTA=[['Personal Pay','Cuenta remunerada',19.1,0],['Claro Pay','Cuenta remunerada',19,0],['Lemon','Cuenta remunerada en pesos',20.8,0],['Reba','Cuenta remunerada (desde $30.000)',21,1e6]];
const PAS_CTA_F='3/11/2026 (iProUP)';
const PAS_BCO=/^(BANCO DE LA NACION|BANCO DE GALICIA|BANCO SANTANDER|BANCO BBVA|BANCO MACRO|BANCO DE LA PROVINCIA DE BUENOS AIRES|INDUSTRIAL AND COMMERCIAL|BANCO CREDICOOP|BANCO PATAGONIA|BANCO SUPERVIELLE|BANCO CIUDAD|BRUBANK|UALA|Cocos|BANCO HIPOTECARIO)/i;
const pasNom=e=>String(e).replace(/ S\.A\.U?\.?| COMPAÑ[IÍ]A FINANCIERA| Y BUENOS AIRES/gi,'').replace(/^BANCO DE LA /i,'Banco ').replace(/^BANCO /i,'Banco ').toLowerCase().replace(/(^|\s)\S/g,c=>c.toUpperCase()).replace('Industrial And Commercial Bank Of China (argentina)','ICBC').replace('Bbva','BBVA').replace('Uala','Ualá');
try{const c=JSON.parse(localStorage.getItem('cv_pas')||'null');if(c&&c.d&&Date.now()-c.t<5*864e5){PAS.d=c.d;PAS.old=c.t;}}catch(e){}
async function pasLoad(force){const ok=PAS.d&&PAS.d.pf&&PAS.d.fu&&PAS.d.le&&PAS.d.ot&&!PAS.old;if(PAS.busy||(!force&&ok&&Date.now()-PAS.t<30*6e4))return;PAS.busy=true;
  const B='https://api.argentinadatos.com/v1/finanzas/',g=async u=>{for(let k=0;k<3;k++){try{const j=await getJ(B+u,25000);if(j)return j;}catch(e){}await new Promise(z=>setTimeout(z,1500*(k+1)));}return null;};
  const K=['pf','fu','fp','le','inf','re','ot'],U=['tasas/plazoFijo','fci/mercadoDinero/ultimo','fci/mercadoDinero/penultimo','letras','indices/inflacion','rendimientos','fci/otros/ultimo'];
  try{const V=await Promise.all(U.map(g));const d=Object.assign({},PAS.d||{});let n=0;K.forEach((k,i)=>{if(V[i]){d[k]=V[i];n++;}});PAS.d=d;
    if(n===K.length){PAS.t=Date.now();PAS.old=0;try{localStorage.setItem('cv_pas',JSON.stringify({t:PAS.t,d}));}catch(e){}}else setTimeout(()=>pasLoad(true),20000);}catch(e){}
  PAS.busy=false;pasRender();}
function pasRender(){const el=$('pasBody');if(!el)return;const D=PAS.d;if(!D){el.innerHTML='<div class="mut">Cargando tasas…</div>';return;}
  const falta=['pf','fu','le','ot'].filter(k=>!D[k]).length;
  const M=+$('pasMonto').value||1e6,R=[],m30=tna=>Math.pow(1+tna/365,30)-1;
  /* plazos fijos: el mejor de todos y los bancos conocidos */
  const pf=(D.pf||[]).map(x=>({e:x.entidad,t:Math.max(x.tnaClientes||0,x.tnaNoClientes||0),u:/^https?:\/\//.test(x.enlace||'')?x.enlace:''})).filter(x=>x.t>0).sort((a,b)=>b.t-a.t);
  const pfSel=pf.slice(0,3).concat(pf.filter(x=>PAS_BCO.test(x.e))).filter((x,i,a)=>a.findIndex(y=>y.e===x.e)===i);
  for(const x of pfSel)R.push({ty:'pf',n:pasNom(x.e),go:x.u||pasPF(x.e),q:'Plazo fijo a 30 días',k:0,tna:x.t*100,m:x.t*30/365,f:'BCRA, hoy',nota:'Tasa fija garantizada por 30 días. Depósitos cubiertos por el seguro de depósitos (SEDESA) hasta el tope vigente.'});
  /* fondos money market de billeteras y bancos (rendimiento del último día hábil, anualizado) */
  const fu=D.fu||[],fp=D.fp||[];for(const [n,f,q] of PAS_FCI){const re2=new RegExp('^'+f.split(' - ')[0].replace(/[$.*+?()[\]]/g,'\\$&'),'i'),a=fu.filter(x=>re2.test(x.fondo)&&/clase a/i.test(x.fondo))[0]||fu.find(x=>re2.test(x.fondo));if(!a)continue;
    const b=fp.find(x=>x.fondo===a.fondo);if(!b||!(b.vcp>0)||a.fecha===b.fecha)continue;const d=Math.max(1,(new Date(a.fecha)-new Date(b.fecha))/864e5),r=a.vcp/b.vcp-1;if(!(r>0)||r>.01)continue;
    const tna=r/d*365;R.push({ty:'fci',fondo:a.fondo,n,q,k:1,tna:tna*100,m:Math.pow(1+r/d,30)-1,f:'fondo, '+new Date(a.fecha+'T12:00').toLocaleDateString('es-AR',{day:'numeric',month:'numeric'}),nota:'Fondo money market: rinde todos los días y la sacás cuando quieras. No es plazo fijo: no está garantizado, pero invierte en plazos fijos y cauciones de muy bajo riesgo. Varía día a día.'});}
  /* cuentas remuneradas en vivo, con su tope: lo que pasa del tope no rinde (o rinde menos) */
  const OT=(D.ot||[]).filter(x=>x.tna>0&&Date.now()-new Date(x.fecha)<45*864e5&&!/jur[ií]dicas/i.test((x.condiciones||'')+' '+(x.condicionesCorto||''))&&x.fondo!=='CRESIUM'&&!(x.plazoMinDias>0));const usados=new Set();
  const nomOT={BELO:'Belo',BNA:'Banco Nación (cuenta sueldo)','CARREFOUR BANCO':'Banco Carrefour',FIWIND:'Fiwind','MONTEMAR PAY':'Montemar Pay','NARANJA X':'Naranja X',SUPERVIELLE:'Supervielle (plan sueldo)','SUPERVIELLE HIT IOL':'Supervielle Hit IOL',UALA:'Ualá','UALA PLUS 1':'Ualá Plus (nivel 1)','UALA PLUS 2':'Ualá Plus (nivel 2)'};
  const bica=OT.filter(x=>/^BICA CUENTA POSITIVA/.test(x.fondo)).sort((a,b)=>(a.tope||9e15)-(b.tope||9e15));
  if(bica.length){const T=bica.map(x=>[x.tope||Infinity,x.tna]);R.push({ty:'cta',n:'Banco Bica · Cuenta Positiva',q:'Caja de ahorro remunerada por tramos: '+bica.map(x=>`${(x.tna*100).toFixed(0)} % ${x.condicionesCorto||''}`).join(' · '),k:1,tiers:T,f:'hoy'});}
  const fiB=((D.re||[]).find(e=>e.entidad==='fiwind')||{rendimientos:[]}).rendimientos.find(r=>r.moneda==='ARS');
  for(const x of OT){if(/^BICA/.test(x.fondo))continue;const n=nomOT[x.fondo]||pasNom(x.fondo);usados.add(n.split(' ')[0].toLowerCase());
    const above=x.fondo==='FIWIND'&&fiB?fiB.apy/100:0,T=x.tope>0?[[x.tope,x.tna],[Infinity,above]]:[[Infinity,x.tna]];
    R.push({ty:'cta',n,q:'Cuenta remunerada'+(x.condiciones?' · '+x.condiciones.replace(/\s+/g,' ').slice(0,90):''),k:1,tiers:T,tope:x.tope||0,f:'hoy'});}
  for(const [n,q,t,tope] of PAS_CTA)if(!usados.has(n.split(' ')[0].toLowerCase()))R.push({ty:'cta',n,q,k:1,tiers:tope?[[tope,t/100],[Infinity,0]]:[[Infinity,t/100]],tope,f:PAS_CTA_F});
  /* noviembre 2026: TODAS las Letras y bonos a tasa fija en pesos (LECAP, BONCAP, BONTE): cuanto más largo, más suele pagar, pero hay que dejarla hasta que vence */
  const L=((D.le&&D.le.letras)||[]).filter(x=>x.temPorcentaje>0&&x.temPorcentaje<6&&/^[STX]\d|^T[A-Z]\d|^TY/.test(x.ticker)).sort((a,b)=>new Date(a.fechaVencimiento)-new Date(b.fechaVencimiento));
  for(const x of L){const dias=Math.round((new Date(x.fechaVencimiento)-Date.now())/864e5);if(dias<5)continue;const tipo=/^S/.test(x.ticker)?'LECAP':/^TY/.test(x.ticker)?'BONTE (bono a tasa fija)':'BONCAP';
    R.push({ty:'lecap',n:(tipo==='LECAP'?'Letra del Tesoro ':'Bono del Tesoro ')+x.ticker,q:`${tipo} · vence ${new Date(x.fechaVencimiento+'T12:00').toLocaleDateString('es-AR')} (${dias} días)`,k:1,tna:x.tnaPorcentaje>0&&x.tnaPorcentaje<60?x.tnaPorcentaje:x.temPorcentaje*12,m:x.temPorcentaje/100,lock:dias,venc:x.fechaVencimiento,f:'mercado, hoy',nota:''});}
  /* plazo fijo UVA (ajusta por inflación): mínimo 90 días; se estima con la inflación del último mes publicado */
  {const inf0=(D.inf||[]).slice(-1)[0];if(inf0){const mU=inf0.valor/100+.01/12;R.push({ty:'uva',n:'Plazo fijo UVA (Nación, Provincia, Galicia, Santander…)',q:'Ajusta por inflación + ~1 % anual · estimado con la inflación del último mes ('+String(inf0.valor).replace('.',',')+' %)',k:0,tna:mU*12*100,m:mU,lock:90,f:'BCRA, estimado',est:1});}}
  /* dólares y cripto (más riesgo, opcional) */
  if($('pasCripto').checked)for(const e of (D.re||[]))for(const r of e.rendimientos||[]){if(!/^(USDT|USDC|USD)$/.test(r.moneda)||!(r.apy>0)||Date.now()-new Date(r.fecha)>30*864e5)continue;
    R.push({ty:'cripto',n:e.entidad.replace(/^\w/,c=>c.toUpperCase()),q:`Rendimiento en ${r.moneda} · neto estimado después de Ganancias (15 %)`,k:2,tna:r.apy,m:(Math.pow(1+r.apy/100,30/365)-1)*.85,usd:1,f:new Date(r.fecha+'T12:00').toLocaleDateString('es-AR',{day:'numeric',month:'numeric'}),nota:'En dólares/cripto: la ganancia es en esa moneda, no cubre si el dólar baja y depende de que la plataforma pague (no hay seguro de depósitos).'});}
  for(const x of R){x.id=x.ty+'|'+x.n+(x.fondo?'|'+x.fondo:'');if(!x.tiers)x.r=x.m;}
  for(const x of R)if(x.tiers){let left=M,prev=0,g=0;for(const [hasta,t] of x.tiers){const sl=Math.max(0,Math.min(left,hasta-prev));g+=sl*m30(t);left-=sl;prev=hasta;if(left<=0)break;}x.m=g/M;x.tna=(x.tiers[0][1]||0)*100;
    const fin=x.tiers.filter(([h])=>h<Infinity);if(fin.length){const pp=v=>'$'+Math.round(v).toLocaleString('es-AR'),last=x.tiers[x.tiers.length-1][1];
      x.topeTxt=fin.length>1?`Tope por tramos: ${x.tiers.map(([h,t],i)=>`${(t*100).toFixed(0)} % ${i?'desde '+pp(x.tiers[i-1][0]):'hasta '+pp(h)}`).join(' · ')}`:`Tope ${pp(fin[0][0])}: lo que pasa de ahí ${last>0?'rinde solo '+(last*100).toFixed(1).replace('.',',')+' %':'no rinde nada'}`;x.over=M>fin[0][0];}}
  R.sort((a,b)=>b.m-a.m);PAS.all=R.slice();const TOT=R.length;if(!PAS.more)R.splice(5);const inf=(D.inf||[]).slice(-1)[0],infM=inf?inf.valor/100:null,$f=v=>(v<0?'−$':'$')+Math.abs(Math.round(v)).toLocaleString('es-AR');
  const K=['🟢 garantizado','🟡 muy bajo riesgo','🔴 con riesgo'];
  el.innerHTML=pasMioHTML()+(falta||PAS.old?`<div class="pas-tope" style="margin-bottom:6px">${falta?'⏳ Faltan datos de plazos fijos, fondos o Letras: reintentando…':'Mostrando los datos guardados de '+new Date(PAS.old).toLocaleDateString('es-AR')+' mientras llegan los de hoy.'}</div>`:'')+`<div class="mut" style="font-size:12px;margin-bottom:6px">${PAS.more?`Las ${TOT} opciones, de la que más rinde a la que menos.`:`Las 5 mejores de ${TOT} opciones de hoy.`} Tocá <b>Ir a…</b> para abrir el sitio oficial y <b>¿Qué es?</b> para saber qué estás contratando.</div><table><tr><th>Dónde</th><th>Tasa anual</th><th>Ganás en 1 mes</th></tr>${R.map((x,i)=>`<tr><td><span class="pas-n">${i+1}. ${esc(x.n)}</span><span class="pas-k k${x.k}">${K[x.k]}</span><small>${esc(x.q)}${x.usd?' · en dólares':''} · ${esc(x.f)}</small>
      ${x.lock>=45?`<div class="pas-lock">🔒 Para este rendimiento hay que congelar la plata mínimo ${x.lock>=60?Math.round(x.lock/30.4)+' meses':x.lock+' días'}${x.venc?` (hasta el ${new Date(x.venc+'T12:00').toLocaleDateString('es-AR')})`:''}${x.est?' · estimado':''}</div>`:''}
      <div class="${x.topeTxt?'pas-tope':'pas-sin'}">${x.topeTxt?`⛔ ${esc(x.topeTxt)}${x.over?' — con tu monto ya lo pasás':''}`:'✓ Sin tope'}</div>
      <div class="pas-go">${(x.ty==='pf'?(x.go?[['hacer el plazo fijo en '+x.n.replace(/^Banco /,''),x.go]]:[[x.n.replace(/^Banco /,''),pasUrl(x.n)]]).concat([['BCRA (comparador)',PAS_BCRA]]):PAS_LINKS[x.ty]||[[x.ty==='lecap'?'Broker':x.n.replace(/^Banco /,''),pasUrl(x.fondo?x.n+' '+x.fondo:x.n)]]).map(([t,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener">Ir a ${esc(t)} ↗</a>`).join('')}</div>
      <details class="pas-q"><summary>¿Qué es?</summary>${esc(PAS_QUE[x.ty]||'')}${x.fondo?` <b>Fondo:</b> ${esc(x.fondo)}.`:''}</details></td>
    <td>${x.tna.toFixed(1).replace('.',',')} %<small>${(x.m*100).toFixed(2).replace('.',',')} % al mes${x.over?' sobre tu monto':''}</small></td><td><b class="g">${x.usd?'≈ ':''}${$f(M*x.m)}</b>${infM!=null&&!x.usd?`<small>${x.m>infM?'le gana':'pierde'} a la inflación (${$f(M*(x.m-infM))})</small>`:''}</td></tr>`).join('')}</table>
    ${TOT<=5?'':PAS.more?`<button type="button" class="pas-more" data-pm="0">Ver solo las 5 mejores ▲</button>`:`<button type="button" class="pas-more" data-pm="1">Seguir viendo: las ${TOT} opciones ▼</button>`}
    <div class="pas-nota">Ganancia en un mes por cada ${$f(M)}, antes de impuestos. ${inf?`Inflación del último mes publicado: <b>${inf.valor.toString().replace('.',',')} %</b> (${$f(M*infM)} por cada ${$f(M)}): lo que rinde menos que eso, en realidad pierde poder de compra. `:''}
    🟢 plazo fijo: tasa fija garantizada y con seguro de depósitos · 🟡 fondos, cuentas remuneradas y Letras: muy bajo riesgo pero la tasa cambia · 🔴 dólares/cripto: depende de la plataforma.
    <b>Impuestos:</b> plazo fijo y cuentas remuneradas en pesos están exentos de Ganancias para personas; fondos y Letras en pesos, en general también. Lo de dólares/cripto (y cualquier plataforma del exterior) paga Ganancias —acá se descuenta un 15 % estimado— y suma para Bienes Personales: consultá a un contador para tu caso.
    No existe ganancia 100 % segura: esto es información, no una recomendación. Fuentes: BCRA y CNV vía ArgentinaDatos, cuentas remuneradas según ${PAS_CTA_F}.</div>`;
  const best=R[0];$('pasSub').textContent=best?`· la mejor hoy: ${best.n} (${$f(M*best.m)} por mes)`:'';}
/* abre Ciclo con Ingresos pasivos arriba de todo: se reacomoda varias veces porque lo de arriba termina de cargar después y empuja la sección; si tocás o deslizás la pantalla, deja de moverla */
$('pasDrw').onclick=()=>{drawer(false);setView('cic');pasLoad();let yo=false;const st=()=>{yo=true;};['touchstart','wheel','keydown'].forEach(ev=>addEventListener(ev,st,{once:true,passive:true}));
  const go=()=>{if(yo)return;const b=$('pasBox');if(b)try{b.scrollIntoView({block:'start'});}catch(e){}};[80,350,800,1500,2500,4000].forEach(t=>setTimeout(go,t));setTimeout(()=>['touchstart','wheel','keydown'].forEach(ev=>removeEventListener(ev,st)),4100);};
$('pasMonto').onchange=pasRender;$('pasCripto').onchange=pasRender;
setInterval(()=>{if(document.body.dataset.v==='cic'||innerWidth>800)pasLoad();},6e4);setTimeout(()=>{if(document.body.dataset.v==='cic'||innerWidth>800)pasLoad();},5000);

/* ---------- 🗓️ MESES QUE SUELEN SUBIR O BAJAR (diciembre 2026) ----------
   Rendimiento de cada mes de cada año (Yahoo Finance): Cripto = BTC desde octubre de 2014; Acciones = S&P 500 desde 1985.
   Verde: subió en el 65 % de los años o más. Rojo: bajó en más de la mitad de los años y la mediana es negativa. Blanco: lo demás.
   Datos fijos hasta noviembre de 2026; se actualizan rehaciendo herramientas/investigacion-meses-cal.js */
var MES_D=(n=>({"c":{"y0":2014,"v":[[n,n,n,n,n,n,n,n,n,-12.6,11.7,-15.3],[-32.1,16.9,-3.9,-3.3,-2.5,14.3,8.2,-19.2,2.6,33.1,20.1,14.1],[-14.4,18.7,-4.8,7.6,18.5,26.7,-7.2,-7.9,6,15,6.4,29.2],[0.7,21.6,-9.2,25.8,69.6,8.5,15.9,63.6,-7.8,49.1,58.2,38.3],[-27.8,1.7,-32.9,32.5,-18.9,-14.5,21.5,-9.5,-5.9,-4.6,-36.4,-6.8],[-7.6,11.5,6.5,30.3,60.2,26.2,-6.8,-4.5,-13.9,10.9,-17.7,-5],[30,-8,-25.1,34.5,9.3,-3.4,23.9,3.2,-7.7,27.8,42.4,47.8],[14.2,36.3,30.5,-2,-35.4,-6.1,18.8,13.3,-7.2,40,-7,-18.8],[-16.9,12.2,5.4,-17.2,-15.7,-37.8,18,-14.1,-3.1,5.5,-16.2,-3.6],[39.8,0,23,2.8,-7,12,-4.1,-11.3,4,28.6,8.8,12.1],[0.8,43.7,16.6,-15,11.3,-7.1,3.1,-8.7,7.4,10.9,37.4,-3.1],[9.6,-17.6,-2.2,14.1,11.1,2.4,8,-6.5,5.4,-3.9,-17.5,-3.2],[-10.2,-14.8,1.8,11.8,-3.6,-20.4,7.3,25.1,6.4,-7.3,-23.1,n]]},"a":{"y0":1985,"v":[[n,0.9,-0.3,-0.5,5.4,1.2,-0.5,-1.2,-3.5,4.3,6.5,4.5],[0.2,7.1,5.3,-1.4,5,1.4,-5.9,7.1,-8.5,5.5,2.1,-2.8],[13.2,3.7,2.6,-1.1,0.6,4.8,4.8,3.5,-2.4,-21.8,-8.5,7.3],[4,4.2,-3.3,0.9,0.3,4.3,-0.5,-3.9,4,2.6,-1.9,1.5],[7.1,-2.9,2.1,5,3.5,-0.8,8.8,1.6,-0.7,-2.5,1.7,2.1],[-6.9,0.9,2.4,-2.7,9.2,-0.9,-0.5,-9.4,-5.1,-0.7,6,2.5],[4.2,6.7,2.2,0,3.9,-4.8,4.5,2,-1.9,1.2,-4.4,11.2],[-2,1,-2.2,2.8,0.1,-1.7,3.9,-2.4,0.9,0.2,3,1],[0.7,1,1.9,-2.5,2.3,0.1,-0.5,3.4,-1,1.9,-1.3,1],[3.3,-3,-4.6,1.2,1.2,-2.7,3.1,3.8,-2.7,2.1,-4,1.2],[2.4,3.6,2.7,2.8,3.6,2.1,3.2,0,4,-0.5,4.1,1.7],[3.3,0.7,0.8,1.3,2.3,0.2,-4.6,1.9,5.4,2.6,7.3,-2.2],[6.1,0.6,-4.3,5.8,5.9,4.3,7.8,-5.7,5.3,-3.4,4.5,1.6],[1,7,5,0.9,-1.9,3.9,-1.2,-14.6,6.2,8,5.9,5.6],[4.1,-3.2,3.9,3.8,-2.5,5.4,-3.2,-0.6,-2.9,6.3,1.9,5.8],[-5.1,-2,9.7,-3.1,-2.2,2.4,-1.6,6.1,-5.3,-0.5,-8,0.4],[3.5,-9.2,-6.4,7.7,0.5,-2.5,-1.1,-6.4,-8.2,1.8,7.5,0.8],[-1.6,-2.1,3.7,-6.1,-0.9,-7.2,-7.9,0.5,-11,8.6,5.7,-6],[-2.7,-1.7,0.8,8.1,5.1,1.1,1.6,1.8,-1.2,5.5,0.7,5.1],[1.7,1.2,-1.6,-1.7,1.2,1.8,-3.4,0.2,0.9,1.4,3.9,3.2],[-2.5,1.9,-1.9,-2,3,0,3.6,-1.1,0.7,-1.8,3.5,-0.1],[2.5,0,1.1,1.2,-3.1,0,0.5,2.1,2.5,3.2,1.6,1.3],[1.4,-2.2,1,4.3,3.3,-1.8,-3.2,1.3,3.6,1.5,-4.4,-0.9],[-6.1,-3.5,-0.6,4.8,1.1,-8.6,-1,1.2,-9.1,-16.9,-7.5,0.8],[-8.6,-11,8.5,9.4,5.3,0,7.4,3.4,3.6,-2,5.7,1.8],[-3.7,2.9,5.9,1.5,-8.2,-5.4,6.9,-4.7,8.8,3.7,-0.2,6.5],[2.3,3.2,-0.1,2.8,-1.4,-1.8,-2.1,-5.7,-7.2,10.8,-0.5,0.9],[4.4,4.1,3.1,-0.7,-6.3,4,1.3,2,2.4,-2,0.3,0.7],[5,1.1,3.6,1.8,2.1,-1.5,4.9,-3.1,3,4.5,2.8,2.4],[-3.6,4.3,0.7,0.6,2.1,1.9,-1.5,3.8,-1.6,2.3,2.5,-0.4],[-3.1,5.5,-1.7,0.9,1,-2.1,2,-6.3,-2.6,8.3,0.1,-1.8],[-5.1,-0.4,6.6,0.3,1.5,0.1,3.6,-0.1,-0.1,-1.9,3.4,1.8],[1.8,3.7,0,0.9,1.2,0.5,1.9,0.1,1.9,2.2,2.8,1],[5.6,-3.9,-2.7,0.3,2.2,0.5,3.6,3,0.4,-6.9,1.8,-9.2],[7.9,3,1.8,3.9,-6.6,6.9,1.3,-1.8,1.7,2,3.4,2.9],[-0.2,-8.4,-12.5,12.7,4.5,1.8,5.5,7,-3.9,-2.8,10.8,3.7],[-1.1,2.6,4.2,5.2,0.5,2.2,2.3,2.9,-4.8,6.9,-0.8,4.4],[-5.3,-3.1,3.6,-8.8,0,-8.4,9.1,-4.2,-9.3,8,5.4,-5.9],[6.2,-2.6,3.5,1.5,0.2,6.5,3.1,-1.8,-4.9,-2.2,8.9,4.4],[1.6,5.2,3.1,-4.2,4.8,3.5,1.1,2.3,2,-1,5.7,-2.5],[2.7,-1.4,-5.8,-0.8,6.2,5,2.2,1.9,3.5,2.3,0.1,-0.1],[1.4,-0.9,-5.1,10.4,5.1,-1.1,-0.1,2.6,-0.5,-0.9,-3.1,n]]}}))(null),MES_N=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
/* el día 1 de cada mes una tarea automática recalcula meses/base.json (y las acciones); si no se puede leer, quedan los datos de arriba */
getJ0('meses/base.json?m='+new Date().toISOString().slice(0,7),15000).then(j=>{if(j&&j.c&&j.a&&j.c.v&&j.a.v){MES_D={c:j.c,a:j.a};MES_D.upd=j.upd;try{mesRender();}catch(e){}}}).catch(()=>{});
var MES={k:'c',sel:null};try{const o=JSON.parse(localStorage.getItem('cv_mes')||'{}');if(['a','c','m'].includes(o.k))MES.k=o.k;}catch(e){}
/* pulido (diciembre 2026): cada mes se compara contra un mes cualquiera de ese mismo mercado (en acciones el 63 % de los meses sube; en BTC el 55 %),
   mezclando dos pruebas: cuántas veces más sube que lo normal y cuánto más se mueve su mediana. Puntaje ≥ 1,2: fuerte; ≥ 0,6: suave; si no, neutral.
   Además, cada moneda con 3 años o más en Binance usa su propia historia (velas mensuales), no la de BTC. */
const MES_CO={};let MES_CUR=null; // historia mensual por moneda: {y0,v,n,t}
const mesMed=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n?(n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2):0;};
function mesStatsD(D){const all=[];D.v.forEach(r=>r.forEach(x=>{if(x!=null)all.push(x);}));const base=all.length?all.filter(x=>x>0).length/all.length:.5,md=mesMed(all),mad=1.4826*mesMed(all.map(x=>Math.abs(x-md)))||1;
  return MES_N.map((_,m)=>{const L=[];D.v.forEach((r,i)=>{if(r[m]!=null)L.push({y:D.y0+i,r:r[m]});});const R=L.map(x=>x.r),n=R.length,up=R.filter(x=>x>0).length,pc=n?up/n:0,med=mesMed(R);
    const z1=n?(pc-base)/Math.sqrt(Math.max(.01,base*(1-base))/n):0,z2=n?(med-md)/(1.2533*mad/Math.sqrt(n)):0,sc=n>=3?(z1+z2)/2:0;
    const cl=sc>=.6?'v':sc<=-.6?'r':'b',f=Math.abs(sc)>=1.2,avg=n?R.reduce((a,b)=>a+b,0)/n:0,best=L.reduce((a,b)=>!a||b.r>a.r?b:a,null),worst=L.reduce((a,b)=>!a||b.r<a.r?b:a,null);
    return {L,up,n,pc,med,sc,cl,f,avg,best,worst,base};});}
/* historia propia de cada acción (carpeta meses/, 3.086 acciones y ETF de EE. UU. y CEDEAR; Yahoo Finance desde 1985 o desde que cotiza; se baja una sola vez y solo al mirar una acción) */
var MES_AC={},MES_ACB={};
/* repartida en un archivo por letra (meses/A.json…), así se baja solo la letra de la acción que mirás (~50 KB) */
async function mesLoadAcc(ak){const c=/^[A-Z]/.test(ak)?ak[0]:'0';if(MES_ACB[c])return;MES_ACB[c]=1;try{const j=await getJ0('meses/'+c+'.json?m='+new Date().toISOString().slice(0,7),20000);const o=MES_AC;
  for(const [k,[y0,str]] of Object.entries(j.s||{})){const L=str.split(','),v=[];for(let i=0;i<L.length;i+=12)v.push(MES_N.map((_,m)=>L[i+m]===''||L[i+m]==null?null:+L[i+m]));o[k]={y0,v,n:L.filter(x=>x!=='').length,s:k};}
  mesRender();}catch(e){MES_ACB[c]=0;}}
const MES_MIN=12; // con menos de 3 años igual se usa la historia propia, con aviso
const mesAccKey=()=>{if(isBy(symbol))return (tickers[symbol]&&tickers[symbol].n||byRaw(symbol).replace(/USDT$/,'')).toUpperCase();if(mode==='a')return String(symbol||'').toUpperCase();return null;};
function mesCurD(){const ak=mesAccKey();if(ak){if(!MES_AC[ak])mesLoadAcc(ak);const D=MES_AC[ak]||(/[CD]$/.test(ak)?MES_AC[ak.slice(0,-1)]:null); /* CEDEAR en dólares (AAPLC/AAPLD) = misma acción */return D&&D.n>=MES_MIN?D:null;}if(symbol==='BTCUSDT')return null;const D=MES_CO[symbol];return D&&D.n>=MES_MIN?D:null;}
function mesSrc(k){if(k==='m'){const D=mesCurD();if(D)return D;}return MES_D[k==='a'?'a':'c'];}
function mesStats(k){if(k==='a'||k==='c')return mesStatsD(MES_D[k]);const D=mesSrc(k);return mesStatsD(D);}
/* para el gráfico: la moneda que estás mirando si tiene historia propia; si no, BTC (cripto) o S&P 500 (acciones y Bybit) */
function mesStatsChart(){const D=mesCurD();if(D)return mesStatsD(D);return mesStatsD(mode==='a'||isBy(symbol)?MES_D.a:MES_D.c);}
async function mesLoadCoin(sym){if(!sym||mode==='a'||isBy(sym)||sym==='BTCUSDT'||MES_CO[sym]!==undefined)return;MES_CO[sym]=null;
  try{const d=await getJ0(`${KLU(sym)}?symbol=${sym}&interval=1M&limit=200`,15000);const v={};for(const b of d){const t=new Date(+b[0]),o=+b[1],c=+b[4];if(o>0)v[t.getUTCFullYear()*12+t.getUTCMonth()]=+((c/o-1)*100).toFixed(1);}
    const now=new Date(),cur=now.getUTCFullYear()*12+now.getUTCMonth();delete v[cur]; // el mes en curso no está completo
    const ks=Object.keys(v).map(Number).sort((a,b)=>a-b);if(!ks.length)return;const y0=Math.floor(ks[0]/12),y1=Math.floor(ks[ks.length-1]/12),D={y0,v:[],n:ks.length,s:sym};
    for(let y=y0;y<=y1;y++)D.v.push(MES_N.map((_,m)=>v[y*12+m]??null));MES_CO[sym]=D;if(sym===symbol){MES_CUR=sym;mesRender();}}catch(e){}}
function mesEmo(x){return x.cl==='v'?(x.f?'🟢':'🟩'):x.cl==='r'?(x.f?'🔴':'🟥'):'⚪';}
function mesTxt(x){return x.cl==='v'?(x.f?'suele subir (fuerte)':'tiende a subir'):x.cl==='r'?(x.f?'suele bajar (fuerte)':'tiende a bajar'):'sin tendencia clara';}
function mesRender(){const el=$('mesBody');if(!el)return;if(mode!=='a'&&!isBy(symbol)&&symbol!=='BTCUSDT')mesLoadCoin(symbol);const CD=mesCurD();MES_CUR=CD?(mesAccKey()||symbol):null;
  const okM=!!CD;if(MES.k==='m'&&!okM)MES.k=mesAccKey()?'a':'c';
  const S=mesStats(MES.k),hoy=new Date().getMonth(),D=mesSrc(MES.k),y1=D.y0+D.v.length-1,fp1=v=>(v>0?'+':'')+v.toFixed(1).replace('.',',')+' %',nm=MES.k==='a'?'S&P 500':MES.k==='m'?String(MES_CUR).replace('USDT',''):'Bitcoin';
  let h=`<div class="mes-tab"><button type="button" data-mk="c" class="${MES.k==='c'?'on':''}">₿ Bitcoin</button><button type="button" data-mk="a" class="${MES.k==='a'?'on':''}">📈 S&amp;P 500</button>${okM?`<button type="button" data-mk="m" class="${MES.k==='m'?'on':''}">🔎 ${esc(String(MES_CUR).replace('USDT',''))} (en el gráfico)</button>`:''}</div>`;
  h+=`<div class="mut" style="font-size:12px;margin-bottom:8px">${nm}, ${D.y0}–${y1} · cada mes: en cuántos años subió y su mediana. El color compara contra un mes cualquiera de ${nm} (sube el ${Math.round(S[0].base*100)} % de los meses). Tocá un mes para ver cada año.</div><div class="mes-g">`;
  h+=S.map((x,m)=>`<button type="button" class="mes-d ${x.cl}${x.f?' f':''}${m===hoy?' hoy':''}${MES.sel===m?' sel':''}" data-mm="${m}"><b>${MES_N[m].slice(0,3)}</b><i>${mesEmo(x)}</i><small>${x.up}/${x.n} años</small><small>${fp1(x.med)}</small></button>`).join('')+'</div>';
  if(MES.sel!=null){const x=S[MES.sel],r3=x.L.slice(-3);h+=`<div class="mes-e"><b>${MES_N[MES.sel]}</b> · ${mesEmo(x)} ${mesTxt(x)}<br>Subió ${x.up} de ${x.n} años (${Math.round(x.pc*100)} %, lo normal es ${Math.round(x.base*100)} %) · mediana ${fp1(x.med)} · promedio ${fp1(x.avg)}<br>
    Mejor: ${x.best?x.best.y+' '+fp1(x.best.r):'—'} · Peor: ${x.worst?x.worst.y+' '+fp1(x.worst.r):'—'} · Últimos 3: ${r3.map(o=>`<span style="color:${o.r>0?'#20b26c':'#ef454a'}">${fp1(o.r)}</span>`).join(', ')||'—'}
    <div class="mes-y">${x.L.slice().reverse().map(o=>`<span class="${o.r>0?'p':'n'}">${o.y}<br>${fp1(o.r)}</span>`).join('')}</div></div>`;}
  if(MES.k==='m'&&D.n<36)h+=`<div style="font-size:12px;margin-top:8px;color:#f0b90b">⚠️ ${esc(String(MES_CUR).replace('USDT',''))} tiene solo ${D.n} meses de historia: los colores pueden cambiar mucho con cada año nuevo.</div>`;
  h+=`<div class="mut" style="font-size:11.5px;margin-top:8px">🟢 suele subir · 🟩 tiende a subir · ⚪ sin tendencia · 🟥 tiende a bajar · 🔴 suele bajar. <b>Suele</b> pesa más que <b>tiende</b>: suele = la diferencia con un mes normal es clara (en el gráfico ▲▲ / ▼▼, franja más marcada); tiende = hay diferencia pero puede ser casualidad (▲ / ▼, franja más tenue). Tocá la franja de un mes en el gráfico para ver su detalle. Es lo que pasó antes, no una señal: hasta el mejor mes falla 1 de cada 4 años.${MES.k==='c'||(MES.k==='m'&&!mesAccKey())?' Cripto tiene poca historia ('+(y1-D.y0+1)+' años).':''}</div>`;
  el.innerHTML=h;const t=mesStatsChart()[hoy];const sm=$('mesSum');if(sm){const cn=mesCurD()?String(mesAccKey()||symbol).replace('USDT',''):(mode==='a'||isBy(symbol)?'S&P 500':'BTC');sm.textContent='· '+MES_N[hoy].toLowerCase()+' en '+cn+' '+mesEmo(t)+' '+mesTxt(t);}}
$('mesBody').addEventListener('click',e=>{const k=e.target.closest('[data-mk]');if(k){MES.k=k.dataset.mk;MES.sel=null;try{localStorage.setItem('cv_mes',JSON.stringify({k:MES.k}));}catch(_){}mesRender();return;}
  const m=e.target.closest('[data-mm]');if(m){const v=+m.dataset.mm;MES.sel=MES.sel===v?null:v;mesRender();}});
mesRender();

/* ---------- 💵 DÓLAR HOY Y USDT EN PESOS (diciembre 2026) ----------
   Cotizaciones del dólar de DolarApi (dolarapi.com) y precio del USDT en pesos en cada exchange y P2P de CriptoYa (criptoya.com),
   con comisiones incluidas (totalBid / totalAsk) para la cantidad elegida. Las dos se leen desde el navegador (permiten CORS).
   Se descartan precios que se alejan más de 4 % de la mediana (avisos viejos o sin volumen). */
var USD={t:0,q:0,busy:false,dol:null,ex:null,err:null};
const USD_N={binancep2p:'Binance P2P',bingxp2p:'BingX P2P',mexcp2p:'MEXC P2P',coinexp2p:'CoinEx P2P',bybitp2p:'Bybit P2P',okexp2p:'OKX P2P',bitgetp2p:'Bitget P2P',kucoinp2p:'KuCoin P2P',huobip2p:'HTX P2P',lemoncash:'Lemon',belo:'Belo',ripio:'Ripio',ripioexchange:'Ripio Trade',satoshitango:'SatoshiTango',letsbit:'Let\'sBit',fiwind:'Fiwind',buenbit:'Buenbit',decrypto:'Decrypto',universalcoins:'Universal Coins',vitawallet:'Vita Wallet',tiendacrypto:'TiendaCrypto',saldo:'Saldo',astropay:'AstroPay',cocoscrypto:'Cocos Crypto',bitsoalpha:'Bitso',eluter:'Eluter',pluscrypto:'Plus Crypto',paydecep2p:'Paydece P2P',wallbit:'Wallbit',trubit:'Trubit',lnp2pbot:'lnp2pbot',bitso:'Bitso',cryptomkt:'CryptoMKT',binance:'Binance'};
const usdCant=()=>{const v=parseFloat(String($('usdCant').value||'').replace(/\./g,'').replace(',','.'));return v>0&&v<1e7?v:100;};
async function usdLoad(force){const q=usdCant();if(USD.busy||(!force&&USD.ex&&USD.q===q&&Date.now()-USD.t<5*6e4))return;USD.busy=true;
  const [d,x]=await Promise.all([getJ('https://dolarapi.com/v1/dolares',12000).catch(()=>null),getJ('https://criptoya.com/api/usdt/ars/'+encodeURIComponent(q),12000).catch(()=>null)]);
  if(Array.isArray(d)&&d.length)USD.dol=d;if(x&&typeof x==='object'&&Object.keys(x).length){USD.ex=x;USD.q=q;USD.t=Date.now();USD.err=null;}else USD.err='sin respuesta de CriptoYa';
  USD.busy=false;usdRender();}
function usdRender(){const el=$('usdBody');if(!el)return;const f0=v=>'$'+Math.round(v).toLocaleString('es-AR'),f2=v=>'$'+v.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
  let h='';const D=USD.dol;
  if(D){const g=c=>D.find(x=>x.casa===c),O=[['oficial','Oficial'],['blue','Blue'],['bolsa','MEP'],['contadoconliqui','CCL'],['cripto','Cripto'],['tarjeta','Tarjeta']];
    h+='<table><tr><th style="text-align:left">Dólar</th><th>Compra</th><th>Venta</th></tr>'+O.map(([c,n])=>{const x=g(c);return x?`<tr><td style="text-align:left">${n}</td><td>${x.compra?f2(x.compra):'—'}</td><td><b>${f2(x.venta)}</b></td></tr>`:'';}).join('')+'</table>';
    const mep=g('bolsa'),cr=g('cripto');if(mep&&cr&&mep.venta>0)h+=`<div class="mut" style="margin:6px 0 10px;font-size:12px">Brecha cripto vs MEP: <b>${((cr.compra/mep.venta-1)*100).toFixed(1).replace('.',',')} %</b> (cuánto más pagan por tu USDT que lo que cuesta el dólar MEP). Es una referencia, no incluye comisiones ni los tiempos de cada paso.</div>`;}
  const X=USD.ex,ven=$('usdLado').value!=='c';
  if(X){let L=Object.entries(X).map(([k,v])=>({k,n:USD_N[k]||k,p:ven?+v.totalBid:+v.totalAsk,cruz:+v.totalAsk>0&&+v.totalBid>+v.totalAsk,t:+v.time})).filter(o=>o.p>0);const cruz=L.filter(o=>o.cruz).length;L=L.filter(o=>!o.cruz); /* compra más alta que la venta: aviso viejo o raro */
    const S=L.map(o=>o.p).sort((a,b)=>a-b),med=S.length?S[S.length>>1]:0;const fuera=L.filter(o=>Math.abs(o.p/med-1)>.04).length;L=L.filter(o=>Math.abs(o.p/med-1)<=.04);
    L.sort((a,b)=>ven?b.p-a.p:a.p-b.p);const q=USD.q,best=L[0];
    h+=`<div class="mut" style="font-size:12px;margin-bottom:4px">${ven?'Lo que recibís por':'Lo que pagás por'} ${q.toLocaleString('es-AR')} USDT, con comisiones incluidas. Ordenado de ${ven?'más a menos pesos':'más barato a más caro'}.</div>`;
    h+='<table><tr><th style="text-align:left">Dónde</th><th>Por USDT</th><th>Total</th><th>Dif.</th></tr>'+L.slice(0,12).map((o,i)=>`<tr><td style="text-align:left">${i===0?'🥇 ':''}${esc(o.n)}</td><td>${f2(o.p)}</td><td><b${i===0?' class="g"':''}>${f0(o.p*q)}</b></td><td>${i?(ven?'−':'+')+f0(Math.abs(o.p-best.p)*q):'—'}</td></tr>`).join('')+'</table>';
    h+=`<div class="mut" style="font-size:11px;margin-top:6px">${fuera+cruz?'Ocultos por precio fuera de lugar: '+(fuera+cruz)+'. ':''}En los P2P el precio es el del mejor aviso y puede pedir un mínimo o un medio de pago puntual: confirmá antes de mandar. Fuente: CriptoYa y DolarApi.</div>`;}
  else if(!D)h='<div class="mut">'+(USD.err?'No se pudieron leer las cotizaciones ('+esc(USD.err)+'). Reintenta solo en 1 minuto.':'Cargando cotizaciones…')+'</div>';
  el.innerHTML=h;const s=$('usdSub');if(s)s.textContent=USD.t?'actualizado '+new Date(USD.t).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'}):'';}
{let tm=null;$('usdCant').addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(()=>usdLoad(true),700);});$('usdLado').addEventListener('change',usdRender);}
setInterval(()=>{if(document.body.dataset.v==='cic'||innerWidth>800)usdLoad();},6e4);setTimeout(()=>{if(document.body.dataset.v==='cic'||innerWidth>800)usdLoad();},5500);
/* lo que puso el usuario en cada opción: cuánto le tendría que rendir por mes (con topes y tramos) */
var PASMIO=[];try{PASMIO=JSON.parse(localStorage.getItem('cv_pasmio')||'[]')||[];}catch(e){}
function pasMioSave(){try{localStorage.setItem('cv_pasmio',JSON.stringify(PASMIO));}catch(e){}try{cloudSave();}catch(e){}}
function pasGain(x,amt){if(!x||!(amt>0))return 0;if(x.tiers){let left=amt,prev=0,g=0;for(const [h,t] of x.tiers){const sl=Math.max(0,Math.min(left,h-prev));g+=sl*(Math.pow(1+t/365,30)-1);left-=sl;prev=h;if(left<=0)break;}return g;}return amt*(x.r||0);}
function pasMioHTML(){const A=PAS.all||[],$f=v=>(v<0?'−$':'$')+Math.abs(Math.round(v)).toLocaleString('es-AR');let tot=0,tg=0;
  const rows=PASMIO.map((e,i)=>{const x=A.find(y=>y.id===e.id);const g=x?pasGain(x,e.monto):null;tot+=e.monto;if(g)tg+=g;
    const cap=x&&x.tiers&&x.tiers.find(([h])=>h<Infinity&&e.monto>h);
    return `<tr><td><b>${esc(e.n)}</b><small>${x?esc(x.q):'sin dato hoy'}${cap?` · <span style="color:#ef454a">pasaste el tope de ${$f(cap[0])}</span>`:''}</small></td><td>${$f(e.monto)}</td><td>${g!=null?`<b class="g">${$f(g)}</b><small>${(g/e.monto*100).toFixed(2).replace('.',',')} % al mes</small>`:'—'}</td><td><button type="button" class="lst-x" data-pmx="${i}" title="Quitar">✕</button></td></tr>`;}).join('');
  const opts=A.map(x=>`<option value="${esc(x.id)}">${esc(x.n)} — ${esc(x.q.split(' · ')[0])}</option>`).join('');
  return `<details class="pas-mio"${PASMIO.length?' open':''}><summary>📒 Lo que puse yo ${PASMIO.length?`· ${$f(tot)} → <b class="g">${$f(tg)} por mes</b>`:'(anotá cuánto pusiste en cada lugar)'}</summary>
    ${PASMIO.length?`<table><tr><th>Dónde</th><th>Puse</th><th>Me da por mes</th><th></th></tr>${rows}<tr><td><b>Total</b></td><td><b>${$f(tot)}</b></td><td><b class="g">${$f(tg)}</b><small>${$f(tg*12)} al año</small></td><td></td></tr></table>`:''}
    <div class="pas-add"><select id="pasMioSel">${opts}</select><input id="pasMioAmt" inputmode="numeric" placeholder="Monto, ej. 2.000.000"><button type="button" id="pasMioAdd">Agregar</button></div>
    <small class="mut">Se calcula con la tasa de hoy y los topes de cada lugar. Queda guardado en tu celular y en tu cuenta.</small></details>`;}
$('pasBody').addEventListener('click',e=>{const t=e.target;const pm=t.closest('[data-pm]');if(pm){PAS.more=pm.dataset.pm==='1';pasRender();if(!PAS.more)$('pasBox').scrollIntoView({block:'start'});return;}
  const x=t.closest('[data-pmx]');if(x){PASMIO.splice(+x.dataset.pmx,1);pasMioSave();pasRender();return;}
  if(t.id==='pasMioAdd'){const id=$('pasMioSel').value,amt=+String($('pasMioAmt').value).replace(/[^\d]/g,''),o=(PAS.all||[]).find(y=>y.id===id);if(!o||!(amt>0)){$('pasMioAmt').focus();return;}
    const ex=PASMIO.find(y=>y.id===id);if(ex)ex.monto+=amt;else PASMIO.push({id,n:o.n,monto:amt,t:Date.now()});pasMioSave();pasRender();}});
/* ---------- 📋 DATOS DEL ACTIVO e ÍCONOS (noviembre 2026) ----------
   Al elegir una moneda o acción, abajo de todo: un vistazo rápido (qué es, sector, cómo viene en el mes y el año, distancia al máximo, RSI)
   y la última noticia; con "Ver más", la descripción completa, la ficha (fundada, CEO, empleados, sede, web) y las noticias recientes en español.
   Fuentes, todas públicas y sin clave: CoinGecko (cripto), Wikidata y Wikipedia (empresas), Google News (noticias).
   Íconos chiquitos solo en la lista del buscador y en el activo elegido. */
var ICO={c:{},t:0};try{ICO=JSON.parse(localStorage.getItem('cv_ico')||'null')||ICO;}catch(e){}
const icoBase=s=>s.replace(/USDT$/,'').replace(/^1000000|^1000/,'');
function icoUrl(s){if(!s)return null;if(!/USDT$/.test(s))return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(s.replace('.','-'))}.png`;const c=ICO.c[icoBase(s)];return c?c[0]:null;}
function icoHTML(s){const u=icoUrl(s);return u?`<img class="ico" src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`:'';}
function icoHead(){const im=$('symIco');if(!im)return;const u=icoUrl(symbol);if(!u){im.hidden=true;im.removeAttribute('src');return;}if(im.getAttribute('src')!==u){im.hidden=false;im.onerror=()=>{im.hidden=true;};im.src=u;}}
/* nombre completo del activo, chiquito debajo del ticker (26/11/2026): cripto desde CoinGecko, acciones desde la lista de la SEC
   (nombres-acciones.json) y las de BYMA a mano */
var NOMS={};fetch('nombres-acciones.json').then(r=>r.ok?r.json():{}).then(j=>{NOMS=j||{};try{renderList();updateTop();}catch(e){}}).catch(()=>{});
function nomDe(s){if(!s)return '';if(/USDT$/.test(s)&&!(typeof STK!=='undefined'&&STK[s])){const c=ICO.c[icoBase(s)];return c&&c[2]||'';}
  const q=typeof STK!=='undefined'&&STK[s];if(q&&q.kind==='BONO')return 'Bono';if(q&&q.kind==='LETRA')return 'Letra del Tesoro';if(q&&q.kind==='ON')return 'Obligación negociable';
  return NOMS[s]||(typeof ETF_ES!=='undefined'&&ETF_ES[s]&&ETF_ES[s][0])||'';}
async function icoLoad(){const sinNom=Object.values(ICO.c).slice(0,5).some(x=>!x||x.length<3);if(!sinNom&&Date.now()-ICO.t<7*864e5&&Object.keys(ICO.c).length>50)return;
  try{const P=await Promise.all([1,2].map(p=>getJ(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=${p}`,15000).catch(()=>[])));const c={};
    for(const L of P)for(const x of (Array.isArray(L)?L:[])){const k=String(x.symbol||'').toUpperCase();if(k&&!c[k]&&x.image)c[k]=[String(x.image).replace('/large/','/small/'),x.id,x.name||''];}
    if(Object.keys(c).length>50){ICO={c,t:Date.now()};try{localStorage.setItem('cv_ico',JSON.stringify(ICO));}catch(e){}try{renderList();}catch(e){}icoHead();}}catch(e){}}
setTimeout(icoLoad,2500);
setInterval(()=>{if(symbol&&symbol!==DATCUR&&!document.hidden){try{icoHead();datShow();}catch(e){}}},3000);
var DAT={};try{DAT=JSON.parse(localStorage.getItem('cv_dat')||'{}')||{};}catch(e){}
function datSave(){const K=Object.keys(DAT);if(K.length>60)K.sort((a,b)=>(DAT[a].t||0)-(DAT[b].t||0)).slice(0,K.length-60).forEach(k=>delete DAT[k]);try{localStorage.setItem('cv_dat',JSON.stringify(DAT));}catch(e){}}
const ETF_ES={SPY:['SPDR S&P 500','Fondo que copia al S&P 500: las 500 empresas más grandes de EE. UU. Es la forma más simple de invertir en "todo el mercado" estadounidense.'],
  QQQ:['Invesco QQQ','Fondo que copia al Nasdaq 100: las 100 mayores empresas no financieras del Nasdaq, con mucho peso de tecnología (Apple, Microsoft, NVIDIA, Amazon…).'],
  DIA:['SPDR Dow Jones','Fondo que copia al Dow Jones: 30 grandes empresas tradicionales de EE. UU.'],IWM:['iShares Russell 2000','Fondo de 2.000 empresas chicas de EE. UU. Sube y baja más que el S&P 500 y suele moverse con las tasas de interés.'],
  EEM:['iShares mercados emergentes','Fondo de empresas de países emergentes (China, India, Taiwán, Brasil…).'],EWZ:['iShares Brasil','Fondo de las mayores empresas de Brasil (Petrobras, Vale, bancos).'],
  XLK:['Tecnología S&P 500','Fondo con las empresas de tecnología del S&P 500.'],XLF:['Finanzas S&P 500','Fondo con los bancos, aseguradoras y financieras del S&P 500.'],XLE:['Energía S&P 500','Fondo con las petroleras y empresas de energía del S&P 500.'],
  XLV:['Salud S&P 500','Fondo con las empresas de salud y farmacéuticas del S&P 500.'],XLI:['Industria S&P 500','Fondo con las industriales del S&P 500 (aviones, maquinaria, transporte).'],
  XLY:['Consumo cíclico S&P 500','Fondo con las empresas de consumo no esencial del S&P 500 (Amazon, Tesla, Home Depot…).'],XLP:['Consumo defensivo S&P 500','Fondo con las empresas de consumo básico del S&P 500 (supermercados, bebidas, higiene).'],
  XLB:['Materiales S&P 500','Fondo con las empresas de materiales del S&P 500 (químicas, minería, acero).'],XLU:['Servicios públicos S&P 500','Fondo con las eléctricas y servicios públicos del S&P 500.'],
  GLD:['SPDR Gold','Fondo que sigue el precio del oro físico.'],SLV:['iShares Silver','Fondo que sigue el precio de la plata física.'],TLT:['Bonos de EE. UU. a 20+ años','Fondo de bonos del Tesoro de EE. UU. a más de 20 años: sube cuando bajan las tasas de interés.'],
  ARKK:['ARK Innovation','Fondo de gestión activa de Cathie Wood en empresas de "innovación disruptiva" (Tesla, Coinbase, Roku…). Muy volátil.'],SMH:['VanEck semiconductores','Fondo de las mayores empresas de chips (NVIDIA, TSMC, Broadcom, AMD…).']};
const CAT_ES={'Smart Contract Platform':'Plataforma de contratos inteligentes','Layer 1 (L1)':'Capa 1 (L1)','Layer 2 (L2)':'Capa 2 (L2)','Meme':'Meme','Stablecoins':'Moneda estable','USD Stablecoin':'Moneda estable en dólares',
  'Decentralized Finance (DeFi)':'Finanzas descentralizadas (DeFi)','Exchange-based Tokens':'Token de un exchange','Centralized Exchange (CEX) Token':'Token de un exchange','Proof of Work (PoW)':'Prueba de trabajo (PoW)','Proof of Stake (PoS)':'Prueba de participación (PoS)',
  'Gaming (GameFi)':'Juegos (GameFi)','Artificial Intelligence (AI)':'Inteligencia artificial','Oracle':'Oráculo','Privacy Coins':'Moneda de privacidad','Payment Solutions':'Pagos','Decentralized Exchange (DEX)':'Exchange descentralizado (DEX)',
  'Real World Assets (RWA)':'Activos del mundo real (RWA)','Storage':'Almacenamiento','Infrastructure':'Infraestructura','Governance':'Gobernanza','Lending/Borrowing Protocols':'Préstamos','Liquid Staking':'Staking líquido','Metaverse':'Metaverso','NFT':'NFT'};
const catEs=L=>(L||[]).filter(x=>x&&!/ecosystem|portfolio|holdings|index|launchpad|alleged|binance|coinbase|made in|tokens? on/i.test(x)).map(x=>CAT_ES[x]||x);
const stripH=h=>String(h||'').replace(/<[^>]+>/g,'').replace(/\r?\n+/g,' ').replace(/\s+/g,' ').trim();
const sents=(t,n)=>{t=String(t||'');const out=[];let st=0;const re=/[.!?](\s+|$)/g;let m;while((m=re.exec(t))&&out.length<n){const end=m.index+1,w=(t.slice(st,end).match(/(\S+)[.!?]$/)||[])[1]||'',nx=t.slice(re.lastIndex,re.lastIndex+1);
    if(m[1]&&(w.length<=3||/^[a-z(]/.test(nx)))continue;out.push(t.slice(st,end).trim());st=re.lastIndex;}if(!out.length)return t.slice(0,300);return out.join(' ');};
async function wikiSum(title,lang){try{const j=await getJ(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g,'_'))}`,10000);if(j&&j.extract&&j.type!=='disambiguation')return {t:j.extract,u:j.content_urls&&j.content_urls.desktop&&j.content_urls.desktop.page,lang};}catch(e){}return null;}
async function datProfStock(s){if(ETF_ES[s])return {n:ETF_ES[s][0],tipo:'Fondo (ETF)',d:ETF_ES[s][1],src:'CRIPTO-LIVE'};
  const tk=s.replace('-','.'),q=`SELECT ?item ?itemLabel ?es ?en ?indLabel ?ctyLabel ?inc ?ceoLabel ?emp ?web ?hqLabel WHERE { ?item p:P414 ?st. ?st pq:P249 "${tk}". ?st ps:P414 ?ex. VALUES ?ex {wd:Q13677 wd:Q82059}
    OPTIONAL{?es schema:about ?item; schema:isPartOf <https://es.wikipedia.org/>} OPTIONAL{?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>}
    OPTIONAL{?item wdt:P452 ?ind} OPTIONAL{?item wdt:P17 ?cty} OPTIONAL{?item wdt:P571 ?inc} OPTIONAL{?item wdt:P169 ?ceo} OPTIONAL{?item wdt:P1128 ?emp} OPTIONAL{?item wdt:P856 ?web} OPTIONAL{?item wdt:P159 ?hq}
    SERVICE wikibase:label{bd:serviceParam wikibase:language "es,en".}} LIMIT 40`;
  const j=await getJ('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(q),15000);const B=(j&&j.results&&j.results.bindings)||[];if(!B.length)return null;
  const v=k=>{for(const b of B)if(b[k]&&b[k].value)return b[k].value;return null;},all=k=>[...new Set(B.map(b=>b[k]&&b[k].value).filter(Boolean))];
  const es=v('es'),en=v('en');let w=null;if(es)w=await wikiSum(decodeURIComponent(es.split('/wiki/')[1]),'es');if(!w&&en)w=await wikiSum(decodeURIComponent(en.split('/wiki/')[1]),'en');
  const emp=Math.max(0,...B.map(b=>b.emp?+b.emp.value:0));const inc=v('inc');
  return {n:v('itemLabel'),tipo:'Empresa',ind:all('indLabel').filter(x=>!/^Q\d+$/.test(x)).slice(0,3).join(', '),pais:v('ctyLabel'),fund:inc?inc.slice(0,4):null,ceo:(L=>L.length===1?L[0]:null)(all('ceoLabel').filter(x=>!/^Q\d+$/.test(x))),emp:emp||null,web:v('web'),sede:v('hqLabel'),
    d:w?w.t:null,dlang:w?w.lang:null,wu:w?w.u:null,src:'Wikidata y Wikipedia'};}
async function datProfCrypto(s){const b=icoBase(s);let id=ICO.c[b]&&ICO.c[b][1];
  if(!id){const j=await getJ('https://api.coingecko.com/api/v3/search?query='+encodeURIComponent(b),10000);const c=(j&&j.coins||[]).filter(x=>String(x.symbol).toUpperCase()===b).sort((a,b)=>(a.market_cap_rank||1e9)-(b.market_cap_rank||1e9))[0];if(c)id=c.id;}
  if(!id)return null;const j=await getJ(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}?localization=true&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`,15000);if(!j||!j.id)return null;
  const md=j.market_data||{},U=x=>x&&x.usd;let d=stripH(j.description&&j.description.es),dl='es',wu=null;
  if(d.length<60){const r=await getJ(`https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(j.name+' criptomoneda')}&srlimit=1&format=json&origin=*`,10000).catch(()=>null);const t=r&&r.query&&r.query.search&&r.query.search[0];
    const w=t?await wikiSum(t.title,'es'):null;if(w&&/cripto|blockchain|cadena de bloques|token|moneda digital/i.test(w.t)&&w.t.toLowerCase().includes(j.name.toLowerCase().split(' ')[0]))({t:d,u:wu}=w);else{d=stripH(j.description&&j.description.en);dl='en';}}
  return {n:j.name,tipo:'Criptomoneda',cats:catEs(j.categories).slice(0,4).join(', '),fund:j.genesis_date?j.genesis_date.slice(0,4):null,web:j.links&&j.links.homepage&&j.links.homepage.find(Boolean)||null,
    d,dlang:dl,wu,rank:j.market_cap_rank||md.market_cap_rank||null,mcap:U(md.market_cap),ath:U(md.ath),athP:U(md.ath_change_percentage),athD:U(md.ath_date),c30:md.price_change_percentage_30d,c1y:md.price_change_percentage_1y,
    circ:md.circulating_supply,max:md.max_supply,src:'CoinGecko'+(dl==='es'&&wu?' y Wikipedia':'')};}
var DATNERR='';
async function datRss(q){const url=`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=es-419&gl=AR&ceid=AR:es-419`;
  for(let k=0;k<3;k++){try{const j=await getJ('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(url),12000);if(j&&j.status==='ok')return j;DATNERR=(j&&j.message)||'sin respuesta';}catch(e){DATNERR=String(e&&e.message||e).slice(0,80);}await new Promise(z=>setTimeout(z,1500*(k+1)));}return null;}
/* noticias: primero las que junta el robot cada 3 h (rama activos); si ese activo no está, Google News por rss2json */
async function datNews(name,isC,tk,sym){try{const r=await fetch(`https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/activos/n/${encodeURIComponent(sym)}.json?t=${Math.floor(Date.now()/9e5)}`);
    if(r.ok){const j=await r.json();if(j&&Array.isArray(j.n))return j.n.map(x=>({t:x[0],f:x[1],d:x[2],u:x[3]}));}}catch(e){}
  let j=await datRss(isC?`"${name}" cripto when:14d`:`"${name}" acciones when:14d`);if(!j||!(j.items||[]).length)j=await datRss(`${name} when:14d`)||j;const out=[];
  for(const it of (j&&j.items||[])){let title=String(it.title||'').trim(),src='';const m=title.match(/^(.*) - ([^-]{2,60})$/);if(m){title=m[1];src=m[2];}const t=Date.parse(String(it.pubDate||'').replace(' ','T')+'Z');
    if(title&&!isNaN(t))out.push({t:title,f:src,d:t,u:/^https?:\/\//.test(it.link||'')?it.link:''});}
  return out.sort((a,b)=>b.d-a.d).slice(0,8);}
async function datStockPerf(s){try{const b=await stkHist(s);if(!b||b.length<30)return {};const c=b.map(x=>x.close),n=c.length-1,live=lstPx(s)||c[n],ago=k=>n-k>=0?c[n-k]:null,hi=Math.max(...c.slice(-252));
  return {c30:ago(21)?(live/ago(21)-1)*100:null,c1y:ago(250)?(live/ago(250)-1)*100:null,athP:(live/Math.max(hi,live)-1)*100,hiLbl:'máximo de 52 semanas'};}catch(e){return {};}}
var DATCUR=null;
async function datShow(){const s=symbol;if(!s||!$('datBody'))return;DATCUR=s;const isC=/USDT$/.test(s),D=DAT[s]=DAT[s]||{};
  $('datHead').textContent=`📋 Datos ${isC?'del activo':'de la empresa'} · ${s.replace('USDT','')}`;datPaint();
  try{if(!D.t||Date.now()-D.t>3*864e5){$('datSub').textContent=' · cargando…';let p=null;for(let k=0;k<2&&!p;k++){try{p=isC?await datProfCrypto(s):await datProfStock(s);}catch(e){}if(!p&&k===0)await new Promise(z=>setTimeout(z,2500));}
    if(p){D.p=p;D.t=Date.now();datSave();}else if(!D.p||D.p.none||D.p.err)D.p={none:1};}}catch(e){D.p=D.p||{err:1};}
  if(!isC)try{D.perf=await datStockPerf(s);}catch(e){}else try{await sigRsiLoad(s);}catch(e){}
  if(DATCUR!==s)return;datPaint();
  try{if(!D.n||Date.now()-D.nt>36e5){const nm=D.p&&D.p.n&&!D.p.none?D.p.n.replace(/,? (Inc|Corp|Corporation|Ltd|plc|S\.A\.|N\.V\.|Holdings?|Company|Co)\.?$/i,''):s.replace('USDT','');D.n=await datNews(nm,isC,s.replace('USDT',''),s);D.nt=Date.now();datSave();}}catch(e){}
  if(DATCUR!==s)return;$('datSub').textContent='';datPaint();}
function datPaint(){const s=DATCUR;if(!s)return;const isC=/USDT$/.test(s),D=DAT[s]||{},p=D.p||{},pf=isC?p:Object.assign({},D.perf||{});const nm=p.n||s.replace('USDT','');
  const rs=isC?(SIGRSI[s]&&SIGRSI[s].v['1d']):(RSIX.j?rsiLive(s).d:null),sec=!isC&&RSIX.j?Object.entries(RSIX.j.sectores).find(([,L])=>L.includes(s)):null;
  const pc=v=>v==null||!isFinite(v)?null:`<b class="${v>=0?'up':'dn'}">${v>=0?'+':''}${Math.abs(v)<10?v.toFixed(1):Math.round(v)} %</b>`;
  const big=v=>v>=1e12?(v/1e12).toFixed(2)+' billones':v>=1e9?(v/1e9).toFixed(1)+' mil millones':v>=1e6?(v/1e6).toFixed(0)+' millones':Math.round(v).toLocaleString('es-AR');
  const ch=[];ch.push(`<span class="ad-c">${isC?'🪙':'🏢'} ${esc(p.tipo||(isC?'Criptomoneda':'Acción'))}</span>`);
  if(sec)ch.push(`<span class="ad-c">${esc(sec[0])}</span>`);else if(p.cats)ch.push(`<span class="ad-c">${esc(p.cats.split(', ').slice(0,2).join(' · '))}</span>`);
  if(p.pais)ch.push(`<span class="ad-c">📍 ${esc(p.pais)}</span>`);if(p.rank)ch.push(`<span class="ad-c">Puesto <b>#${p.rank}</b> por tamaño</span>`);if(p.mcap)ch.push(`<span class="ad-c">Vale <b>${big(p.mcap)} USD</b></span>`);
  if(pc(pf.c30))ch.push(`<span class="ad-c">1 mes ${pc(pf.c30)}</span>`);if(pc(pf.c1y))ch.push(`<span class="ad-c">1 año ${pc(pf.c1y)}</span>`);
  if(pf.athP!=null&&isFinite(pf.athP))ch.push(`<span class="ad-c">${pf.athP>-1?'En su máximo':`<b class="dn">${Math.round(pf.athP)} %</b> desde su ${pf.hiLbl||'máximo histórico'}`}</span>`);
  if(rs!=null&&isFinite(rs))ch.push(`<span class="ad-c" style="background:${rsiColor(rs)};border-color:transparent">RSI diario <b>${Math.round(rs)}</b></span>`);
  /* resumen en una línea */
  const tr=[];if(pf.c1y!=null&&isFinite(pf.c1y))tr.push(Math.abs(pf.c1y)<1?'en el último año quedó igual':`en el último año ${pf.c1y>=0?'subió':'bajó'} ${Math.abs(Math.round(pf.c1y))} %`);if(pf.c30!=null&&isFinite(pf.c30))tr.push(Math.abs(pf.c30)<1?'en el último mes quedó igual':`en el último mes ${pf.c30>=0?'subió':'bajó'} ${Math.abs(pf.c30).toFixed(0)} %`);
  if(pf.athP!=null&&pf.athP<-1)tr.push(`está ${Math.abs(Math.round(pf.athP))} % debajo de su ${pf.hiLbl||'máximo histórico'}`);
  const rsT=rs==null?'':rs<=30?' El RSI diario está en sobreventa: viene muy castigada.':rs>=70?' El RSI diario está en sobrecompra: viene muy estirada.':'';
  const que=isC?`${esc(nm)} es una criptomoneda${p.cats?` (${esc(p.cats.split(', ')[0])})`:''}`:p.tipo==='Fondo (ETF)'?`${esc(nm)} es un fondo que cotiza en bolsa`:sec&&/Argentina/.test(sec[0])?`${esc(nm)} es una empresa argentina que cotiza en EE. UU.`:`${esc(nm)} es una empresa${sec?` del sector ${esc(sec[0])}`:''}${p.pais?` de ${esc(p.pais)}`:''}`;
  const res=`${que}${/\.$/.test(que)?'':'.'}${tr.length?' '+tr.join(', ').replace(/^./,c=>c.toUpperCase())+'.':''}${rsT}`;
  const N=D.n||[],ago=t=>{const h=(Date.now()-t)/36e5;return h<1?'hace minutos':h<24?`hace ${Math.round(h)} h`:`hace ${Math.round(h/24)} días`;},nl=x=>`${x.u?`<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a>`:esc(x.t)} <small>· ${esc(x.f||'')} · ${ago(x.d)}</small>`;
  const desc=p.d?(p.dlang==='en'?'<span class="ad-src">(en inglés)</span> ':'')+esc(sents(p.d,2)):p.none?'No encontré una descripción de este activo.':p.err?'No se pudo cargar la descripción (conexión). Se reintenta al volver a elegirlo.':'Cargando…';
  const F=[['Nombre',nm],['Fundada',p.fund],['Empleados',p.emp?(+p.emp).toLocaleString('es-AR'):null],['Sede',p.sede],['Rubro',p.ind||p.cats],['En circulación',p.circ?big(p.circ)+(p.max?` de ${big(p.max)} máximo`:''):null],
    ['Máximo histórico',p.ath?`${fp(p.ath)} USD${p.athD?' ('+new Date(p.athD).toLocaleDateString('es-AR',{month:'short',year:'numeric'})+')':''}`:null],['Web',p.web?`<a href="${esc(p.web)}" target="_blank" rel="noopener">${esc(p.web.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,''))}</a>`:null]].filter(x=>x[1]);
  $('datBody').innerHTML=`<div class="ad-chips">${ch.join('')}</div><p class="ad-res">${res}</p><p class="ad-desc">${desc}</p>
    ${N.length?`<div class="ad-last">📰 <b>Lo último:</b> ${nl(N[0])}</div>`:''}
    <details class="ad-more"${D.open?' open':''}><summary>Ver más ▾</summary>
      ${p.d&&sents(p.d,99).length>sents(p.d,2).length?`<div class="ad-full">${esc(p.d.length>2500?p.d.slice(0,2500)+'…':p.d)}${p.wu?` <a class="ad-src" href="${esc(p.wu)}" target="_blank" rel="noopener">Wikipedia</a>`:''}</div>`:''}
      ${F.length?`<div class="ad-ficha">${F.map(([k,v])=>`<span>${k}</span><span>${k==='Web'?v:esc(String(v))}</span>`).join('')}</div>`:''}
      ${N.length?`<div><b>📰 Noticias de los últimos 14 días</b><ul class="ad-news">${N.map(x=>`<li>${nl(x)}</li>`).join('')}</ul></div>`:`<div class="mut">${DATNERR&&!D.n?'No se pudieron cargar las noticias ('+esc(DATNERR)+').':'Sin noticias recientes en español.'}</div>`}
      <div class="ad-src">Fuentes: ${esc(p.src||'—')} · noticias de Google News. Es información general, no una recomendación de inversión.</div></details>`;
  const dd=$('datBody').querySelector('details');if(dd)dd.ontoggle=()=>{D.open=dd.open;};}
/* ---------- ⭐ MIS LISTAS (noviembre 2026) ----------
   En el menú lateral: Favoritos (las mismas ★ de la lista de monedas, cripto y acciones) y carpetas propias.
   Cada activo muestra su RSI 14 en la temporalidad elegida para la carpeta, con los colores de la planilla. Se guarda en el celular y en la cuenta. */
var LSTSR={},LSTALT={},LSTS=[],LSTTF={},LSTOPEN={},LSTNEW=false,LSTMSG={},LSTASK=null,LSTPEND=new Set(),lstRT=0;
try{LSTS=JSON.parse(localStorage.getItem('cv_lists')||'[]')||[];LSTTF=JSON.parse(localStorage.getItem('cv_liststf')||'{}')||{};}catch(e){}
const LST_TF=[['1h','1h','h'],['4h','4h','4h'],['1d','1d','d'],['1w','1 sem','w']];
function lstSave(){try{localStorage.setItem('cv_lists',JSON.stringify(LSTS));localStorage.setItem('cv_liststf',JSON.stringify(LSTTF));}catch(e){}try{cloudSave();}catch(e){}}
function lstMerge(L){let ch=false;for(const f of L){if(!f||!f.id||!Array.isArray(f.syms))continue;const o=LSTS.find(x=>x.id===f.id);
    if(!o){LSTS.push({id:f.id,name:String(f.name||'Carpeta').slice(0,40),syms:f.syms.slice(0,200)});ch=true;}else for(const x of f.syms)if(!o.syms.includes(x)){o.syms.push(x);ch=true;}}
  if(ch){try{localStorage.setItem('cv_lists',JSON.stringify(LSTS));}catch(e){}lstRender();}}
const lstIsC=s=>/USDT$/.test(s);
function lstFolders(){return [{id:'fav',name:'★ Favoritos',syms:[...favs]}].concat(LSTS);}
function lstRsi(s,tf){const t=LST_TF.find(x=>x[0]===tf)||LST_TF[2];
  if(!lstIsC(s)){if(!RSIX.j){if(!lstRsi.ld){lstRsi.ld=1;rsiLoad().then(()=>{lstRsi.ld=0;lstRender();if(favOnly)renderList();});}return null;}const v=rsiLive(s)[t[2]];if(v!=null)return v;
    /* 26/11/2026: acciones que no están en la planilla (HUT, OKLO, las de BYMA…) quedaban en "RSI …" para siempre. Ahora se calcula con sus
       velas diarias; si pediste 1 h o 4 h y no hay velas de esa temporalidad, se muestra el de 1 día y se avisa con "1D". */
    const r=LSTSR[s];if(!r&&!LSTPEND.has(s)){LSTPEND.add(s);rsiQ(()=>stkHist(s).then(b=>{const cl=b.map(x=>x.close),w=[];let wk=null;for(const x of b){const k=Math.floor((x.t/864e5+3)/7);if(k!==wk){w.push(x.close);wk=k;}else w[w.length-1]=x.close;}
      LSTSR[s]={d:cl.length>20?rsiArr(cl):null,w:w.length>20?rsiArr(w):null};}).catch(()=>{LSTSR[s]={d:null,w:null};}).finally(()=>{LSTPEND.delete(s);clearTimeout(lstRT);lstRT=setTimeout(()=>{lstRender();if(favOnly)renderList();},250);}));}
    if(!r)return null;if(tf==='1w')return r.w;if(tf==='1d')return r.d;LSTALT[s]=1;return r.d;}
  const c=SIGRSI[s];if((!c||Date.now()-c.t>18e4)&&!LSTPEND.has(s)){LSTPEND.add(s);rsiQ(()=>sigRsiLoad(s).finally(()=>{LSTPEND.delete(s);clearTimeout(lstRT);lstRT=setTimeout(()=>{lstRender();if(favOnly)renderList();},250);}));}
  return c&&c.v[tf]!=null?c.v[tf]:null;}
function lstPx(s){if(lstIsC(s))return tickers[s]&&tickers[s].c;const q=typeof STK!=='undefined'&&STK[s];if(q&&q.c>0)return q.c;const r=RSIX.j?rsiLive(s):{};return r.c||null;}
function lstFind(q){q=(q||'').trim().toUpperCase().replace(/\s+/g,'').replace(/\/USDT$/,'');if(!q)return null;
  if(tickers[q+'USDT'])return q+'USDT';if(/USDT$/.test(q)&&tickers[q])return q;
  if((typeof STK!=='undefined'&&STK[q])||(RSIX.j&&RSIX.j.d[q]))return q;return null;}
function lstRender(){const el=$('drwLists');if(!el)return;if(!$('drw').classList.contains('open')&&el.dataset.done)return;el.dataset.done=1;
  const ae=document.activeElement,keep=ae&&el.contains(ae)&&ae.tagName==='INPUT'?{k:ae.dataset.k,v:ae.value,ss:ae.selectionStart}:null;
  let h=LSTNEW?`<div class="lst-new"><input data-k="new" maxlength="40" placeholder="Nombre de la carpeta (ej.: Para comprar)" autocomplete="off"><button type="button" data-a="crear">Crear</button><button type="button" data-a="nocrear" style="background:var(--line)">✕</button></div>`:'';
  h+=lstFolders().map(f=>{const tf=LSTTF[f.id]||'1d',op=!!LSTOPEN[f.id];
    const rows=f.syms.map(s=>{const c=lstIsC(s),v=op?lstRsi(s,tf):null,p=op?lstPx(s):null;
      return `<div class="lst-r" data-go="${esc(s)}" title="Abrir ${esc(s.replace('USDT',''))} en el gráfico"><span><b>${esc(s.replace('USDT',''))}</b><small>${c?(tickers[s]&&tickers[s].fut?'cripto · perp':'cripto'):'acción'}</small></span><span class="lst-px">${p?fp(p,s):''}${(()=>{const q=c?tickers[s]&&tickers[s].p:(typeof STK!=='undefined'&&STK[s]?STK[s].p:null);return q==null||!isFinite(q)?'':`<small class="lst-ch ${q>=0?'up':'dn'}" title="${c?'Cambio en 24 h':'Cambio del día'}">${q>=0?'▲':'▼'} ${Math.abs(q).toFixed(2)} %</small>`;})()}</span>${v==null?`<span class="rsx xs mut">RSI …</span>`:`<span class="rsx xs" style="background:${rsiColor(v)}" title="RSI 14 de ${!c&&LSTALT[s]&&tf!=='1d'&&tf!=='1w'?'1 día (no hay velas de '+tf+' para esta acción)':tf}${!c&&tf==='1h'?' (horas de mercado)':''}">RSI ${Math.round(v)}${!c&&LSTALT[s]&&tf!=='1d'&&tf!=='1w'?'<sup>1D</sup>':''}</span>`}<button class="lst-x" type="button" data-rm="${esc(s)}" data-f="${f.id}" title="Quitar de la lista" aria-label="Quitar">✕</button></div>`;}).join('');
    return `<details class="alr-d lst-d" data-f="${f.id}"${op?' open':''}><summary><span class="lst-n">${esc(f.name)}</span> <span class="mut">${f.syms.length}</span>${f.id==='fav'?'':`<button class="lst-del${LSTASK===f.id?' ask':''}" type="button" data-delf="${f.id}" title="Borrar carpeta">${LSTASK===f.id?'¿Borrar? Sí':'🗑'}</button>`}</summary>
      <div class="lst-b"><div class="lst-tf"><span class="mut">RSI 14 de</span><select data-tf="${f.id}" aria-label="Temporalidad del RSI">${LST_TF.map(([k,l])=>`<option value="${k}"${k===tf?' selected':''}>${l}</option>`).join('')}</select></div>${rows||`<div class="lst-msg">${f.id==='fav'?'Vacía: agregá abajo o tocá la ★ en la lista de monedas y acciones.':'Vacía: agregá cripto o acciones abajo.'}</div>`}
      <div class="lst-add"><input data-k="add-${f.id}" placeholder="Buscar: BTC, SOL, AAPL…" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="button" data-add="${f.id}">Agregar</button></div><div class="lst-sug" data-sug="${f.id}"></div>${LSTMSG[f.id]?`<div class="lst-msg">${esc(LSTMSG[f.id])}</div>`:''}</div></details>`;}).join('');
  el.innerHTML=h;
  if(keep){const i=el.querySelector(`input[data-k="${keep.k}"]`);if(i){i.value=keep.v;i.focus();try{i.setSelectionRange(keep.ss,keep.ss);}catch(e){}}}
  else if(LSTNEW){const i=el.querySelector('input[data-k="new"]');if(i)i.focus();}}
function lstAdd(fid,inp,exact){const s=exact||(()=>{const L=lstCands(inp&&inp.value);return L.length?L[0].s:lstFind(inp&&inp.value);})();if(!s){LSTMSG[fid]=inp&&inp.value.trim()?`No encontré "${inp.value.trim()}". Escribí el código, por ejemplo BTC o AAPL.`:'';lstRender();return;}
  LSTMSG[fid]='';if(fid==='fav'){favs.add(s);saveFavs();try{renderList();}catch(e){}}else{const f=LSTS.find(x=>x.id===fid);if(f&&!f.syms.includes(s))f.syms.push(s);lstSave();}
  LSTOPEN[fid]=1;if(inp)inp.value='';lstRender();}
function lstCreate(){const i=document.querySelector('#drwLists input[data-k="new"]'),n=(i&&i.value||'').trim().slice(0,40);if(!n){if(i)i.focus();return;}
  const id='l'+Date.now().toString(36);LSTS.push({id,name:n,syms:[]});LSTOPEN[id]=1;LSTNEW=false;lstSave();lstRender();}
$('lstPlus').onclick=e=>{e.preventDefault();LSTNEW=!LSTNEW;lstRender();};
$('drwLists').addEventListener('click',e=>{const t=e.target;
  if(t.closest('select'))return;
  const dl=t.closest('[data-delf]');if(dl){e.preventDefault();const id=dl.dataset.delf;if(LSTASK===id){LSTS=LSTS.filter(x=>x.id!==id);LSTASK=null;lstSave();}else{LSTASK=id;setTimeout(()=>{if(LSTASK===id){LSTASK=null;lstRender();}},4000);}lstRender();return;}
  const a=t.closest('[data-a]');if(a){if(a.dataset.a==='crear')lstCreate();else{LSTNEW=false;lstRender();}return;}
  const pk=t.closest('[data-pick]');if(pk){const fid=pk.dataset.f,inp=document.querySelector(`#drwLists input[data-k="add-${fid}"]`);if(inp)inp.value=pk.dataset.pick;lstAdd(fid,inp,pk.dataset.pick);return;}
  const ad=t.closest('[data-add]');if(ad){lstAdd(ad.dataset.add,ad.parentNode.querySelector('input'));return;}
  const rm=t.closest('[data-rm]');if(rm){e.stopPropagation();const s=rm.dataset.rm,fid=rm.dataset.f;if(fid==='fav'){favs.delete(s);saveFavs();try{renderList();}catch(er){}}else{const f=LSTS.find(x=>x.id===fid);if(f)f.syms=f.syms.filter(x=>x!==s);lstSave();}lstRender();return;}
  const go=t.closest('[data-go]');if(go){const s=go.dataset.go,A=!lstIsC(s);drawer(false);if(typeof setView==='function')setView('main');if(A&&mode!=='a')applyMode('a');else if(!A&&mode==='a')applyMode('medio');
    setTimeout(()=>{try{if(symbol!==s)select(s);}catch(er){}},A?400:60);try{$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});}catch(er){}}});
$('drwLists').addEventListener('change',e=>{const sel=e.target.closest('select[data-tf]');if(!sel)return;LSTTF[sel.dataset.tf]=sel.value;lstSave();lstRender();if(sel.dataset.tf==='fav'&&favOnly)renderList();});
$('drwLists').addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('details[data-f]'))return;const id=d.dataset.f,o=d.open;if(!!LSTOPEN[id]===o)return;if(o)LSTOPEN[id]=1;else delete LSTOPEN[id];if(o)lstRender();},true);
$('drwLists').addEventListener('keydown',e=>{if(e.key!=='Enter')return;const i=e.target.closest('input');if(!i)return;e.preventDefault();if(i.dataset.k==='new')lstCreate();else lstAdd(i.dataset.k.slice(4),i);});
/* buscador vertical como el del inicio: cripto y acciones con tipo, precio y cambio del día */
function lstCands(q){q=(q||'').trim().toUpperCase().replace(/\s+/g,'').replace(/\/?USDT$/,'');if(!q)return [];const out=[],seen=new Set();
  for(const t of Object.values(tickers)){const b=t.s.replace('USDT','');if(!b.includes(q))continue;out.push({s:t.s,b,c:true,px:t.c,ch:t.p,q:t.q||0,fut:t.fut});seen.add(t.s);}
  const SK=new Set(Object.keys(typeof STK!=='undefined'?STK:{}).concat(RSIX.j?Object.keys(RSIX.j.d):[]));
  for(const k of SK){if(!k.includes(q)||seen.has(k))continue;const st=typeof STK!=='undefined'&&STK[k],r=RSIX.j?rsiLive(k):{};if(st&&st.kind==='ETF')continue;
    out.push({s:k,b:k,c:false,px:(st&&st.c>0?st.c:r.c)||null,ch:st&&isFinite(st.p)?st.p:r.chg,q:5e8,ex:st&&st.ex});}
  const sc=x=>(x.b===q?0:x.b.startsWith(q)?1:2);return out.sort((a,b)=>sc(a)-sc(b)||b.q-a.q).slice(0,8);}
function lstSug(inp){const fid=inp.dataset.k.slice(4),box=document.querySelector(`#drwLists .lst-sug[data-sug="${fid}"]`);if(!box)return;const L=lstCands(inp.value);
  box.innerHTML=L.map(x=>`<div class="row lst-sr" data-pick="${esc(x.s)}" data-f="${fid}"><span><b>${esc(x.b)}</b><small>${x.c?(x.fut?' cripto · perp':' cripto'):' acción · '+esc(x.ex||'EE. UU.')}</small></span><span>${x.px?(x.c?fp(x.px):x.px.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2})):''}</span><span class="${x.ch>=0?'up':'dn'}">${isFinite(x.ch)?fpct(x.ch):''}</span></div>`).join('')
    ||(inp.value.trim()?'<div class="lst-msg">Sin resultados</div>':'');}
$('drwLists').addEventListener('input',e=>{const i=e.target.closest('input[data-k^="add-"]');if(i)lstSug(i);});
$('drwLists').addEventListener('focusin',e=>{if(!RSIX.j)try{rsiLoad();}catch(er){}const i=e.target.closest('input[data-k^="add-"]');if(i&&i.value)lstSug(i);});
setInterval(()=>{if($('drw').classList.contains('open')&&!($('drwLists').contains(document.activeElement)&&document.activeElement.tagName==='INPUT'))lstRender();},15e3);
/* noviembre 2026: por qué el bot 24 h no da señales (lo publica el bot cada hora en senales.json) */
const BOTEST_TXT={sin_setup:'ninguna moneda armó el patrón de entrada',btc_contra:'la entrada iba en contra de BTC',btc_sin_fuerza:'BTC sin fuerza (ADX menor a 24)',dvol:'volatilidad (DVOL) fuera de rango',volatil:'moneda demasiado volátil para el stop',loca:'moneda con movimientos anormales',certeza:'acierto histórico debajo del mínimo',dvol_bajo:'mercado dormido (DVOL menor a 35)'};
function botEstHTML(m){const e=SRVEST&&SRVEST[m];if(!e||!e.t)return '';const ago=t=>{const d=(Date.now()-t)/36e5;return d<1?Math.max(1,Math.round(d*60))+' min':d<48?Math.round(d)+' h':Math.round(d/24)+' días';};
  const L=[];const last=e.ultima||null;
  if(e.pausa)L.push(`<b>⏸ En pausa.</b> ${esc(e.pausa)}.`);
  else{const dv=e.dvol;if(m!=='x'&&dv&&dv.v!=null){const bl=dv.v>55||(dv.v24!=null&&dv.v24<-10);L.push(`${bl?'🚫':'✓'} DVOL ${dv.v.toFixed(0)}${dv.v24!=null?` (${dv.v24>=0?'+':''}${dv.v24.toFixed(0)} % en 24 h)`:''}${bl?': bloquea las entradas (máximo 55 y que no caiga más de 10 % en 24 h)':''}`);}
    if(m!=='x'&&e.btc)L.push(`${e.btcAdx!=null&&e.btcAdx<24?'🚫':'✓'} BTC ${e.btc>0?'▲ alcista':'▼ bajista'}${e.btcAdx!=null?` · ADX ${e.btcAdx.toFixed(0)}`:''}: ${e.btcAdx!=null&&e.btcAdx<24?'sin fuerza, no se opera':`solo entra en ${e.btc>0?'LONG':'SHORT'}`}`);
    const K=Object.entries(e.no||{}).filter(([k])=>BOTEST_TXT[k]).sort((a,b)=>b[1]-a[1]).slice(0,3);
    if(K.length)L.push('Esta hora: '+K.map(([k,v])=>`${BOTEST_TXT[k]} (${v})`).join(' · '));}
  return `<div class="bot-est"><div class="be-h">🤖 Estado del bot ${SIGCFG[m].name} · revisado hace ${ago(e.t)}${last?` · última señal hace ${ago(last)}`:''}</div>${L.map(x=>`<div>${x}</div>`).join('')}</div>`;}
/* velocidad (diciembre 2026): en el celular la lista de señales se arma recién al abrir Señales (antes se armaba al cargar aunque no se viera) */
var SIG_PEND=false;const vistaOculta=v=>innerWidth<=800&&document.body.dataset.v!==v;
function renderSignals(){if(vistaOculta('sig')){SIG_PEND=true;return;}SIG_PEND=false;try{iaSigRender();}catch(e){}
  const m=mode==='ia'?'medio':mode,cfg=SIGCFG[m],now=Date.now();
  if(SIGV!=='ia')$('sigHead').textContent=`Señales ${cfg.name} · movimientos de ${(cfg.min*100).toLocaleString('es-ES')} % o más · ${(m==='x'||m==='medio'||m==='tx')?'todas las líquidas menos las impredecibles':m==='a'?'acciones de NYSE con CEDEAR (NASDAQ se ve pero no da señales: la regla no ganó ahí)':'las '+cfg.n+' con más volumen'}`;
  {const sw=document.querySelector('#sigBox .sig-warn');if(sw){if(!sw.dataset.def)sw.dataset.def=sw.innerHTML;sw.innerHTML=m==='p'?'<b class="dn">⚠ NO RECOMENDABLE.</b> En PERSONALIZADO las señales salen de tus propios ajustes de indicadores y no están calibradas con datos históricos: úsalas solo para probar.':m==='a'?'Señales probadas con 6 años de velas diarias de 356 acciones de EE. UU. (elegidas con los primeros 4 años y medidas en los últimos 2). El % es cuántas operaciones terminaron ganando: los objetivos están lejos (1, 2 y 3 veces el stop), así que el objetivo 1 se toca menos seguido, pero cada acierto paga más. Ninguna es segura: usá siempre el stop.':sw.dataset.def;}}
  if(BOTSRC(m)){const ck=m==='a'?ACCCHK:SRVCHK;$('sigScan').textContent=ck?`· bot 24 h · revisado ${new Date(ck).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}`:'· conectando con el bot 24 h…';}else
  $('sigScan').textContent=scanBusy?'· escaneando…':lastScan[m]?`· último escaneo ${new Date(lastScan[m]).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`:'· preparando…';
  const pinned=[];
  /* cada tarjeta se ve 1 hora desde que salió la señal (o hasta que la cierres con la X); la operación se sigue igual en Resultados */
  const vis=SIG[m].filter(s=>!SIGHIDE.has(s.op)&&now-(s.t||now)<SIGCARD_MS);
  const list=pinned.concat(vis.slice().sort((a,b)=>(a.state==='live'?0:1)-(b.state==='live'?0:1)||b.conf-a.conf).slice(0,Math.max(0,MAXSIG+4-pinned.length)));
  if(!list.length){$('sigList').innerHTML=`<div class="mut">${m==='p'?'Ahora ninguna moneda cumple tus ajustes con fuerza suficiente (termómetro de 80/100 o más, o de 20 o menos, a favor de la tendencia diaria).':`Ahora no hay ninguna entrada que cumpla el filtro (acierto histórico de ${MINCERT[m]} % o más).`} ${BOTSRC(m)?(m==='a'?'Las busca el bot 24 h cada 30 min (velas diarias: las nuevas salen con el cierre de Wall Street) y son las mismas en todas tus cuentas y dispositivos.':'Las busca el bot 24 h en cada vela y son las mismas en todas tus cuentas y dispositivos.'):`Se revisan las monedas cada ${Math.round(cfg.every/1000)} s.`}</div>${botEstHTML(m)}`;return;}
  $('sigList').innerHTML=list.map(s=>{const L=s.dir>0,pc=v=>fpct((v/s.entry-1)*100),p=tickers[s.sym]?.c,lost=s.state!=='live',op=OPS.find(x=>x.id===s.op);
    const pin=false;
    return `<div class="sig ${L?'long':'short'}${pin?' pin':''}${lost?' lost':''}${s.m==='p'?' nr':''}${s.plus?' plus':''}${op&&op.ll&&!LLHIDE.has(op.id)?' ll':''}" data-sym="${s.sym}" data-tf="${s.tf}" data-op="${s.op}" title="Abrir ${s.sym.replace('USDT','')} en el gráfico">
      <div class="sg-h"><span class="sg-dir">${L?'▲ LONG':'▼ SHORT'}</span><b>${s.sym.replace('USDT','')}</b><small>${s.m==='a'?' (USD)':'/USDT'} · ${TFS.find(x=>x[0]===s.tf)[1]}</small>${op&&typeof iaBtn==='function'?iaBtn(op):''}${s.m==='a'?(RSIX.j?rsiBx(rsiLive(s.sym).d,'RSI diario (planilla)'):(rsiLoad().then(()=>{if(mode==='a')renderSignals();}),'')):''}<span class="sg-conf">${s.m==='a'&&CAL.a[s.setup]&&CAL.a[s.setup].g?CAL.a[s.setup].g:s.conf} %<small>${s.m==='p'?'fuerza':s.m==='a'&&CAL.a[s.setup]&&CAL.a[s.setup].g?'ganadas hist.':'acierto hist.'}</small></span><button type="button" class="sg-x" data-sgx="${esc(s.op)}" title="Cerrar esta señal (la operación se sigue en Resultados)" aria-label="Cerrar">×</button></div>${s.plus?`<div class="sg-plus">🟨 TRADING+ · señal extra · ${esc((CAL.medio[s.setup]||{}).txt||'')}</div>`:''}${s.m==='p'?'<div class="sg-nr">⚠ NO RECOMENDABLE · señal con tus ajustes, sin calibrar</div>':''}${op&&op.ll&&!LLHIDE.has(op.id)?`<div class="sg-ll"><span>🛟 SALVAVIDAS activado: +${op.ll.margin+' USD'} (× ${SIM[op.m].lev}) en ${fp(op.ll.px)} · entrada promedio ${fp(op.ae)} · nuevo stop ${fp(op.fail)} (${pc(op.fail)}) · ${op.ll.why}</span><button type="button" class="ll-x" data-llx="${op.id}" aria-label="Cerrar aviso" title="Cerrar aviso">×</button></div>`:''}
      ${lost?`<div class="sg-lost">${s.win?'✓':'✕'} Oportunidad terminada: ${s.why}. ${pin?'Queda fijada hasta que la desfijes.':'Se quita en '+Math.max(0,Math.ceil((30e3-(now-s.lostAt))/1000))+' s.'}</div>`:''}
      ${opAdvice(op,s)}<div class="sg-g"><span>Entrar en ${L?'LONG':'SHORT'}</span><b>${fp(s.zl)} – ${fp(s.zh)}</b>
        <span>Precio actual</span><b>${p?`${fp(p)} (${pc(p)})`:'—'}</b>
        <span>RSI (planilla)</span><b class="sg-rsi">${sigRsiHTML(s.sym,s.m)}</b>
        ${s.tp0?`<span>Objetivo 1</span><b class="tgt">${fp(s.tp0)} (${pc(s.tp0)})</b>`:''}<span>Objetivo 2</span><b class="tgt">${fp(s.tp1)} (${pc(s.tp1)})</b>
        <span>Objetivo 3</span><b class="tgt">${fp(s.tp2)} (${pc(s.tp2)})</b>
        <span>${op&&op.ll?'Nuevo stop':'Stop'}</span><b class="stp">${fp(op&&op.ll?op.fail:s.sl)} (${pc(op&&op.ll?op.fail:s.sl)})</b>${llInfo(op,pc)}
        <span>Simulación</span><b class="sl2">${s.setup==='tp-x'?PLUSG.label:SIM[s.m].label}</b><span>Resultado ahora</span><b>${liveRes(s,p)}</b></div>
      <div class="sg-r">${s.reasons.map(r=>`<i>${esc(r)}</i>`).join('')}</div>
      <button type="button" class="sg-go">📈 Ver en el gráfico: entrada y objetivos</button><div class="sg-f">${ago(s.t)} · ${s.calTxt||'sigue activa mientras el precio esté cerca de la entrada'}${(window.AZAR||{})[s.m]?` · <b>al azar con el mismo stop y objetivos: ${AZAR[s.m].p} %</b>`:''}</div></div>`;}).join('');
}
$('sigList').onclick=e=>{const sx=e.target.closest('[data-sgx]');if(sx){e.stopPropagation();SIGHIDE.add(sx.dataset.sgx);try{localStorage.setItem('cv_sighide',JSON.stringify([...SIGHIDE].slice(-300)))}catch(_){}renderSignals();return;}const lx=e.target.closest('[data-llx]');if(lx){e.stopPropagation();LLHIDE.add(lx.dataset.llx);try{localStorage.setItem('cv_llhide',JSON.stringify([...LLHIDE].slice(-200)))}catch(_){}renderSignals();return;}const pk=e.target.closest('.sg-pin');if(pk){e.stopPropagation();const i=pk.querySelector('input');if(e.target!==i)return;
    if(i.checked)PINS.add(i.dataset.pin);else PINS.delete(i.dataset.pin);savePins();renderSignals();try{renderHist();}catch(_){}return;}
  const c=e.target.closest('.sig');if(!c)return;
  if(tf!==c.dataset.tf){tf=c.dataset.tf;tfMark();}
  select(c.dataset.sym);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});};
/* escanea el modo abierto; si los avisos están activos, también los otros modos */
setInterval(()=>{if(!window.__bootOK)return;const due=k=>Date.now()-lastScan[k]>SIGCFG[k].every;{const mm=mode==="ia"?"medio":mode;if(due(mm))return scanSignals(mm);}
  for(const k of ['medio','x','a'])if(k!==mode&&NTF.on&&NTF[k]&&due(k)){scanSignals(k);break;}},5000);
setInterval(checkSignals,2000);

/* ---------- operaciones simuladas e historial ----------
   Apalancamiento: el máximo con el que el stop salta antes que la liquidación real del exchange, con margen para mechas.
   TRADING: 350 USD × 20 (posición de 7.000 USD), stop/liquidación al 3 % en contra (−210 USD); el exchange liquidaría cerca del 4,5 %.
   SHOOTER: 50 USD × 25 (posición de 1.250 USD), stop/liquidación al 2,5 % en contra (−31,25 USD); el exchange liquidaría cerca del 3,5 %.
   ACCIONES: se mantiene × 10 porque los huecos de apertura pueden saltar el stop.
   Al tocar un objetivo, el stop pasa a la entrada: si el precio vuelve, se cierra con el último objetivo alcanzado. */
CAL.tx=Object.fromEntries(Object.entries(CAL.medio).map(([k,v])=>[k,Object.assign({},v,{p:88,p3:30,n:170})])); // TRADING X v2: velas de 4 h, 3 h y 12 h (último año 88 % al objetivo 1)
const SIM={medio:{margin:350,lev:10,maxLoss:126,maxAge:7*864e5,kl:'1h',klMs:36e5,label:'350 USD × 10 · stop 3 × ATR (máx. 3,6 % = −126 USD) · objetivos 0,75 / 1,5 / 2,25 × stop · salvavidas 175 USD · sale antes con ganancia si 5 de 8 señales se dan vuelta · no entra con el DVOL > 55 ni cayendo > 10 % en 24 h'},
           x:{margin:50,lev:15,maxLoss:38,maxAge:12*36e5,kl:'15m',klMs:9e5,label:'50 USD × 15 · stop 4 × ATR con tope 5 % (−37,5 USD) · objetivos 0,25 / 0,5 / 0,75 × stop · sin salvavidas · después del objetivo 1 sale antes si 6 de 8 señales se dan vuelta · no entra con el DVOL bajo 35'}};
SIM.p={...SIM.medio};
SIM.tx={...SIM.medio,label:'350 USD × 10 · stop 3 × ATR (máx. 3,6 %) · objetivos 0,4 / 0,8 / 1,2 × stop · salvavidas 175 USD · sale antes con ganancia si 5 de 8 señales se dan vuelta · no entra con el DVOL > 55 ni cayendo > 10 % en 24 h'};
SIM.a={margin:500,lev:8,maxLoss:400,maxAge:42*864e5,kl:'1d',klMs:864e5,label:'500 USD · apalancamiento según la acción (tocar el stop cuesta ~40 % del margen, tope × 20) · stop 2,5 × ATR diario · objetivos 3 / 6 / 9 × stop · solo con el S&P 500 sobre su media de 200 días · no entra la noche antes ni la del dato de inflación de EE.UU.'};
const TGT=['objetivo 1','objetivo 2','objetivo 3'];
let OPS=[];try{const s=JSON.parse(localStorage.getItem('cv_ops')||'[]');if(Array.isArray(s))OPS=s;}catch(e){}
/* operaciones descartadas al rehacer el historial con las reglas nuevas: no se vuelven a importar del servidor ni de la nube */
var OPS_DROP=new Set();try{OPS_DROP=new Set(JSON.parse(localStorage.getItem('cv_ops_drop')||'[]'));}catch(e){}
/* octubre 2026 · NO SE BORRA NADA: toda operación que sale de la lista (repetida, rehecha con reglas nuevas, vieja o por el tope de 400)
   se guarda acá tal como estaba. "📡 Mis señales en vivo → 🕓 Como pasó realmente" la sigue mostrando. */
var OPS_ARCH=[];try{OPS_ARCH=JSON.parse(localStorage.getItem('cv_ops_arch')||'[]');if(!Array.isArray(OPS_ARCH))OPS_ARCH=[];}catch(e){OPS_ARCH=[];}
function opsArch(o,why){try{if(!o||!o.id)return;const k=o.id+'|'+why;if(OPS_ARCH.some(x=>x.ak===k))return;const c=JSON.parse(JSON.stringify(o));delete c.reasons;delete c.llBusy;c.arch=why;c.ak=k;c.archT=Date.now();
  OPS_ARCH.push(c);if(OPS_ARCH.length>3000)OPS_ARCH=OPS_ARCH.slice(-3000);localStorage.setItem('cv_ops_arch',JSON.stringify(OPS_ARCH));}catch(e){}}
const saveOps=()=>{if(OPS.length>400){for(const o of OPS.slice(0,OPS.length-400))opsArch(o,'tope');OPS=OPS.slice(-400);}try{localStorage.setItem('cv_ops',JSON.stringify(OPS))}catch(e){}if(typeof cloudSave==='function')cloudSave();};
/* octubre 2026: las operaciones guardadas se pasan a las medidas actuales de la simulación (TRADING y TRADING+ 350 USD × 10,
   SHOOTER 50 USD × 15): ganancia y pérdida se escalan con el nuevo apalancamiento y el stop se recorta al tope nuevo (TRADING+ 7,6 %, SHOOTER 5 %).
   También se borran las repetidas (misma moneda, mismo modo y dirección, con menos de 10 minutos de diferencia). Se puede correr las veces que sea. */
function opsToCurrent(){let ch=false;const seen=[];
  for(const o of OPS){if(!(o.m==='medio'||o.m==='tx'||o.m==='x'))continue;const plus=o.setup==='tp-x',tgt=o.m==='x'?SIM.x.lev:plus?PLUSG.lev:SIM.medio.lev,mg=SIM[o.m].margin;
    const old=o.lev||(o.not?o.not/mg:SIM[o.m].lev);if(!(old>0)||Math.abs(old-tgt)<1e-9)continue;
    const k=tgt/old,cap=o.m==='x'?NEWG.x.max:plus?PLUSG.max:null;
    o.lev=tgt;o.not=(o.not||mg*old)*k;if(o.real!=null)o.real*=k;
    if(cap&&o.liqD>cap){o.liqD=cap;if(o.state==='open')o.fail=o.entry*(1-o.dir*cap);}
    o.loss=+(o.not*(o.liqD||cap||.03)).toFixed(2);
    if(o.state!=='open'&&typeof o.pnl==='number')o.pnl=Math.round(Math.max(-o.loss-o.not*.001,o.pnl*k)*100)/100;
    ch=true;}
  /* octubre 2026: además, como en la simulación, en TRADING y SHOOTER una operación por moneda a la vez y una espera entre señales (1 h SHOOTER, 24 h TRADING):
     si la página y el bot 24 h abrieron la misma moneda con minutos de diferencia, o se abrió otra con la anterior todavía en curso, la repetida se borra */
  const keep=[];for(const o of OPS.sort((a,b)=>a.t-b.t)){const cool=o.m==='x'?36e5:o.m==='medio'||o.m==='tx'?24*36e5:0;
    const d=keep.find(x=>x.m===o.m&&x.sym===o.sym&&(x.dir===o.dir&&Math.abs(x.t-o.t)<10*6e4||cool&&o.t>=x.t&&(o.t<x.t+cool||x.state==='open'||(x.closeAt&&o.t<x.closeAt))));
    if(d){opsArch(o,'repetida');OPS_DROP.add(o.id);ch=true;continue;}keep.push(o);}
  if(ch){OPS=keep;try{localStorage.setItem('cv_ops',JSON.stringify(OPS));localStorage.setItem('cv_ops_drop',JSON.stringify([...OPS_DROP].slice(-800)));}catch(e){}}
  return ch;}
function mergeOps(arr){const have=new Map(OPS.map(o=>[o.id,o]));for(const o of arr){if(OPS_DROP.has(o.id))continue;if(o.m==='a'&&o.t<1791218400000)continue;const h=have.get(o.id);if(!h){OPS.push(o);have.set(o.id,o);}else if(h.state==='open'&&o.state!=='open'&&!h.v7)Object.assign(h,o);}OPS.sort((a,b)=>a.t-b.t);try{localStorage.setItem('cv_ops',JSON.stringify(OPS))}catch(e){}try{opsToCurrent();}catch(e){}}
try{opsToCurrent();}catch(e){}
/* octubre 2026 v7: las operaciones ya hechas de TRADING y SHOOTER se rehacen con las reglas nuevas. Si con el filtro nuevo
   (TRADING: precio a menos de 8 % de la EMA 200 · SHOOTER: precio sobre la EMA 200) la señal no se hubiera tomado, se borra.
   Si se hubiera tomado, se vuelve a seguir vela a vela desde que abrió con el stop y los objetivos nuevos (y el salvavidas en TRADING):
   puede terminar antes, después o con otro resultado. Una sola vez por operación (queda marcada v7). */
let v7Busy=false;
async function opsToV7(){if(v7Busy)return;v7Busy=true;let ch=false;
  try{for(const o of OPS.filter(x=>(x.m==='medio'||x.m==='x')&&!x.v7&&NEWG_SET[x.setup]&&x.t)){
    try{const tf=o.m==='x'?(o.tf==='30m'?'30m':'15m'):'4h',ms=TF_MS[tf],raw=await getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${tf}&limit=300&endTime=${o.t}`);
      const cs=raw.map(toBar).filter(b=>b.t+ms<=o.t+6e4);if(cs.length<210){o.v7=1;ch=true;continue;}
      const X=withCandles(cs,()=>{const i=cs.length-1,cl=closes();return {e200:emaArr(cl,200)[i],atr:wilder(trArr(),14)[i],c:cl[i]};});
      const d=o.dir,keep=X.e200!=null&&(o.m==='x'?X.c>X.e200:d*(X.c/X.e200-1)*100<=8);
      if(!keep){opsArch(o,'v7');OPS_DROP.add(o.id);OPS=OPS.filter(x=>x!==o);if(SIG[o.m])SIG[o.m]=SIG[o.m].filter(x=>x.op!==o.id);ch=true;continue;}
      opsArch(o,'v7');const G=NEWG[o.m],c=SIM[o.m],e=o.entry,atrP=X.atr/X.c,slD=Math.min(G.max,Math.max(.004,G.a*atrP)),not=c.margin*c.lev,liqD=slD<=c.maxLoss/not+1e-9?slD:c.maxLoss/not;
      Object.assign(o,{tp0:e*(1+d*G.r*slD),tp1:e*(1+d*2*G.r*slD),tp2:e*(1+d*3*G.r*slD),fail:e*(1-d*liqD),liqD,not,lev:c.lev,loss:+(not*liqD).toFixed(2),llAt:o.m==='x'?null:e*(1-d*liqD*LLTH),llMargin:c.margin/2,
        state:'open',hit:0,real:0,ae:null,sz:null,ll:null,llNo:false,llPend:null,llTry:0,closeAt:null,px:null,why:null,pnl:null,cut:false,cutAt:null,last:o.t,v7:1});
      for(let from=o.t,g=0;g<8&&o.state==='open';g++){const k=await getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${c.kl}&startTime=${from}&limit=1000`);if(!k||!k.length)break;
        for(const b of k){const ts=+b[0];if(ts+c.klMs<o.t)continue;if(ts>Date.now())break;let r=stepOp(o,+b[2],+b[3],Math.max(ts,o.t));if(r==='ll'){await llResolve(o);r=stepOp(o,+b[2],+b[3],Math.max(ts,o.t));}if(r===true)break;}
        if(k.length<1000)break;from=+k[k.length-1][0]+c.klMs;}
      if(o.state==='open')o.last=Date.now();
      const sg=(SIG[o.m]||[]).find(x=>x.op===o.id);if(sg){if(o.state!=='open')SIG[o.m]=SIG[o.m].filter(x=>x!==sg);else Object.assign(sg,{tp0:o.tp0,tp1:o.tp1,tp2:o.tp2,sl:o.fail});}
      ch=true;}catch(e){}
    await new Promise(r=>setTimeout(r,120));}}
  finally{v7Busy=false;if(ch){try{localStorage.setItem('cv_ops_drop',JSON.stringify([...OPS_DROP].slice(-800)));}catch(e){}saveOps();try{saveSig();}catch(e){}try{renderSignals();renderHist();}catch(e){}}}}
setTimeout(()=>{try{opsToV7();}catch(e){}},8000);setTimeout(()=>{try{if(!vistaOculta('sig'))verLoad();}catch(e){}},6000);setInterval(()=>{try{if(HSRC==='live')verLoad();}catch(e){}},10*6e4);setInterval(()=>{if(OPS.some(x=>(x.m==='medio'||x.m==='x')&&!x.v7&&NEWG_SET[x.setup]))opsToV7();},120e3);
/* SALVAVIDAS: si el precio llega al 65 % del camino al stop sin tocar ningún objetivo y los datos siguen confirmando la señal,
   se suma media posición (la mitad del margen, mismas X). La entrada pasa a ser el promedio y el stop se recalcula a la misma
   distancia desde el promedio (lo máximo que permite el apalancamiento antes de la liquidación real). Una sola vez por señal.
   Confirmación: SHOOTER = tendencia de 15m a favor y RSI 7 todavía extremo · TRADING = precio todavía del lado correcto de la EMA 200
   · ACCIONES = precio todavía del lado correcto de la EMA 50. En el backtest mejoró el acierto y el resultado en los tres modos. */
const LLTH=.65;
const llMoney=(m,v)=>v.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' USD';
/* fila "Salvavidas si llega a…" para señales y operaciones abiertas que todavía no lo usaron */
function llInfo(o,pc){if(!o||!o.llAt||o.ll||o.state!=='open')return '';
  if(o.llNo)return `<span>Salvavidas</span><b class="mut">descartado: los datos ya no confirmaban la señal</b>`;
  const s=o.liqD||lossOf(o)/notOf(o);
  return `<span>🛟 Salvavidas si llega a</span><b class="llb">${fp(o.llAt)} (${pc(o.llAt)}) · pérdida en ese momento ≈ ${llMoney(o.m,notOf(o)*s*LLTH)} · suma ${llMoney(o.m,o.llMargin||SIM[o.m].margin/2)} (× ${SIM[o.m].lev}) si los datos confirman</b>`;}
function addSig(m,f){
  if(OPS.some(o=>o.m===m&&o.sym===f.sym&&o.dir===f.dir&&Math.abs(o.t-(f.t||Date.now()))<10*6e4))return; // ya está (otra pestaña o el servidor)
  SIG[m].push(f);try{sigPop(m,f);}catch(e){}const c=SIM[m],plus=f.setup==='tp-x',sd=f.sl?Math.abs(f.sl/f.entry-1):0,levA=m==='a'&&sd>0?stkLev(sd):null,not=c.margin*(plus?PLUSG.lev:levA||c.lev),liqD=sd>0&&(plus||m==='a'||sd<=c.maxLoss/not+1e-9)?sd:c.maxLoss/not,fail=f.entry*(1-f.dir*liqD);
  f.op=f.sym+'-'+f.t;
  OPS.push({id:f.op,m,setup:f.setup||null,tf:f.tf,sym:f.sym,dir:f.dir,entry:f.entry,tp0:f.tp0,tp1:f.tp1,tp2:f.tp2,fail,not,loss:+(not*liqD).toFixed(2),liqD,llAt:m==='x'||m==='a'||plus?null:f.entry*(1-f.dir*liqD*LLTH),llMargin:c.margin/2,lev:plus?PLUSG.lev:levA||c.lev,cutAt:plus?f.entry*(1-f.dir*liqD*PLUSG.cut):null,v7:1,conf:f.conf,reasons:(f.reasons||[]).slice(0,6),t:f.t,last:f.t,state:'open',hit:0,real:0});saveOps();
  if(typeof notifySig==='function')notifySig(m,f);
}
/* se cierra 1/3 de la posición en cada objetivo; tras el primero, el stop del resto pasa a la entrada (promedio si hubo salvavidas) */
const notOf=o=>o.not||SIM[o.m].margin*SIM[o.m].lev,lossOf=o=>o.loss||SIM[o.m].maxLoss,aeOf=o=>o.ae||o.entry,szOf=o=>o.sz||1;
function realOf(o){if(o.real!=null)return o.real;let r=0;const T=[o.tp0,o.tp1,o.tp2];for(let k=0;k<(o.hit||0);k++)r+=szOf(o)*notOf(o)/3*o.dir*(T[k]/aeOf(o)-1);return r;}
const pnlAt=(o,px)=>realOf(o)+(1-(o.hit||0)/3)*szOf(o)*notOf(o)*o.dir*(px/aeOf(o)-1);
function closeOp(o,state,px,ts,why,pnl){o.state=state;o.closeAt=ts;o.px=px;o.why=why;o.pnl=pnl!=null?pnl:state==='fail'?-lossOf(o):pnlAt(o,px);}
const lossTxt=o=>`−${lossOf(o).toLocaleString('es-ES',{maximumFractionDigits:2})} USD`;
function stepOp(o,hi,lo,ts){
  if(o.state!=='open'||o.llPend)return false;const d=o.dir,adv=d>0?lo:hi,fav=d>0?hi:lo,T=[o.tp0,o.tp1,o.tp2];o.hit=o.hit||0;
  if(!o.hit&&o.llAt&&!o.ll&&!o.llNo&&d*(adv-o.llAt)<=0){o.llPend=ts;return 'll';}
  if(!o.hit&&d*(adv-o.fail)<=0){closeOp(o,'fail',o.fail,ts,(o.ll?'con salvavidas · ':'')+'liquidada en '+lossTxt(o),-lossOf(o));return true;}
  if(o.hit>0&&d*(adv-aeOf(o))<=0){closeOp(o,'win',aeOf(o),ts,'llegó al '+TGT[o.hit-1]+' y el resto se cerró en la entrada',realOf(o));return true;}
  while(o.hit<3&&d*(fav-T[o.hit])>=0){o.real=realOf(o)+szOf(o)*notOf(o)/3*d*(T[o.hit]/aeOf(o)-1);o.hit++;}
  if(o.hit===3){closeOp(o,'win',o.tp2,ts,'llegó a los 3 objetivos',realOf(o));return true;}
  if(ts-o.t>(o.m==='a'?stkAge(o):SIM[o.m].maxAge)){const px=(lo+hi)/2,v=Math.max(-lossOf(o),pnlAt(o,px));
    closeOp(o,o.hit>0?'win':'exp',px,ts,o.hit>0?'llegó al '+TGT[o.hit-1]+' y venció el plazo':'venció el plazo sin llegar a un objetivo',v);return true;}
  return false;
}
/* ¿los datos siguen apoyando la señal? (solo velas cerradas antes del momento del salvavidas) */
function llOk(m,dir,cs,hc){return withCandles(cs,()=>{const i=cs.length-1,cl=closes(),c=cs[i].close;
  if(m==='x'){const r7=calcRSI(7)[i];return Math.sign(htfTrend(hc))===dir&&r7!=null&&(dir>0?r7<35:r7>65);}
  const e=emaArr(cl,m==='a'?50:200)[i];return e!=null&&(dir>0?c>e:c<e);});}
const llWhy=m=>m==='x'?'la tendencia de 15m sigue a favor y el RSI sigue en extremo':m==='a'?'el precio sigue del lado correcto de la EMA 50':'el precio sigue del lado correcto de la EMA 200';
async function llResolve(o){if(o.llBusy||!o.llPend)return;o.llBusy=true;
  try{const ts=o.llPend,cfg=SIGCFG[o.m],ms=TF_MS[cfg.tf]||36e5;let cs,hc;
    if(o.m==='a'){cs=(await stkHist(o.sym)).filter(b=>b.t+864e5<=ts).slice(-320);hc=aggBars(cs,'1w');}
    else{const [a,b]=await Promise.all([getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${cfg.tf}&limit=300&endTime=${ts}`),getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${cfg.htf}&limit=120&endTime=${ts}`)]);
      cs=a.map(toBar).filter(x=>x.t+ms<=ts);hc=b.map(toBar);}
    if(cs.length>=60&&llOk(o.m,o.dir,cs,hc))applyLL(o,ts);else o.llNo=true;
  }catch(e){o.llTry=(o.llTry||0)+1;if(o.llTry>=3)o.llNo=true;}
  finally{if(o.ll||o.llNo)o.llPend=null;o.llBusy=false;saveOps();renderSignals();renderHist();}}
function applyLL(o,ts){const d=o.dir,px=o.llAt,s=o.liqD||lossOf(o)/notOf(o);
  o.ae=(o.entry+.5*px)/1.5;o.sz=1.5;o.fail=o.ae*(1-d*s);o.loss=1.5*notOf(o)*s;o.ll={t:ts,px,why:llWhy(o.m),margin:o.llMargin||SIM[o.m].margin/2};
  const sg=(SIG[o.m]||[]).find(x=>x.op===o.id);if(sg){sg.ll=true;sg.sl=o.fail;saveSig();}
  notifyLL(o);}
function notifyLL(o){if(typeof NTF==='undefined'||!NTF[o.m]||!ntfAny())return;window.__skipRmt=!!(RMT.srv&&(o.m==='medio'||o.m==='tx'||o.m==='x'));
  const c=o.sym.replace('USDT',''),mg=o.ll.margin+' USD';
  notify(`🟡🛟 SALVAVIDAS · ${SIGCFG[o.m].name} ${o.dir>0?'▲ LONG':'▼ SHORT'} ${c}`,`Se suman ${mg} (× ${SIM[o.m].lev}) en ${fp(o.ll.px)}: ${o.ll.why}. Entrada promedio ${fp(o.ae)} · nuevo stop ${fp(o.fail)}.`,'ll-'+o.id,{sym:o.sym,tf:SIGCFG[o.m].tf,m:o.m});}
function liveOps(){let ch=false;const now=Date.now();for(const o of OPS){if(o.state!=='open')continue;if(o.llPend){llResolve(o);continue;}const t=tickers[o.sym];if(!t)continue;const r=stepOp(o,t.c,t.c,now);if(r==='ll')llResolve(o);else if(r)ch=true;o.last=now;}if(ch)saveOps();}
let syncBusy=false;
/* TRADING+ · aviso de salida temprana: si una vela de 1 h cierra a mitad de camino al stop sin haber tocado el objetivo 1,
   se avisa y se cierra ahí. En el backtest, 9 de cada 10 errores se cortaron así y perdieron en promedio un tercio menos. */
function cutCheck(o,close,tClose){if(o.state!=='open'||!o.cutAt||o.hit||tClose>Date.now()||tClose<=o.t)return false;
  if(o.dir*(close-o.cutAt)>0)return false;
  closeOp(o,'exp',close,tClose,'⚠️ aviso de salida: se dio vuelta y se cerró antes del stop',pnlAt(o,close));o.cut=true;
  try{if(typeof notify==='function'&&typeof ntfAny==='function'&&ntfAny()&&NTF.tplus){window.__skipRmt=false;const c0=o.sym.replace('USDT','');
    notify(`⚠️ TRADING+ ${c0}: SALÍ AHORA`,`Se dio vuelta: una vela de 1 h cerró en ${fp(close)}, a mitad de camino al stop. Cerrar acá evita llegar al stop (${fp(o.fail)}). Resultado ${fpct(100*o.pnl/(SIM[o.m].margin))} del margen.`,'cut-'+o.id,{sym:o.sym,tf:'1h',m:o.m});}}catch(e){}
  return true;}
async function syncOps(){
  if(syncBusy)return;syncBusy=true;let ch=false;
  try{for(const o of OPS.filter(x=>x.state==='open'&&!(x.m==='a'&&ACCOPS&&BOTSRC('a')))){ // ACCIONES: las sigue el bot 24 h
    const c=SIM[o.m];try{
      const d=o.m==='a'?await stkKlines(o.sym):await getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${c.kl}&startTime=${Math.max(o.t,o.last-c.klMs)}&limit=1000`);
      if(o.llPend)await llResolve(o);
      for(const k of d){const ts=+k[0];if(o.m==='a'?ts<=o.t:ts+c.klMs<o.t)continue;let r=stepOp(o,+k[2],+k[3],Math.max(ts,o.t));if(r==='ll'){await llResolve(o);if(o.llPend)break;r=stepOp(o,+k[2],+k[3],Math.max(ts,o.t));}if(r){ch=true;break;}
        if(cutCheck(o,+k[4],ts+c.klMs)){ch=true;break;}}
      if(o.state==='open'&&!o.llPend){o.last=Date.now();const lp=(tickers[o.sym]&&tickers[o.sym].c)||(d.length?+d[d.length-1][4]:o.entry);let r=stepOp(o,lp,lp,Date.now());if(r==='ll'){await llResolve(o);r=stepOp(o,lp,lp,Date.now());}if(r)ch=true;}
    }catch(e){}
    await new Promise(r=>setTimeout(r,150));}
  }finally{syncBusy=false;if(ch)saveOps();renderHist();}
}
const fusd2=v=>{const a=false;return (v>=0?'+':'−')+Math.abs(v).toLocaleString('es-ES',{minimumFractionDigits:a?0:2,maximumFractionDigits:a?0:2})+(a?' ARS':' USD');};
const fdate=t=>new Date(t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
/* resultado si hubieras entrado en el precio de la señal */
function liveRes(s,p){
  const o=OPS.find(x=>x.id===s.op);
  if(o&&o.state!=='open')return `<span class="${o.pnl>=0?'up':'dn'}">${fusd2(o.pnl)} · ${o.state==='fail'?'liquidada 0/3':'cerrada '+o.hit+'/3'}</span>`;
  if(!p)return '—';
  const v=o&&o.state==='open'?pnlAt(o,p):pnlAt({m:s.m,dir:s.dir,entry:s.entry},p),pct=s.dir*(p/s.entry-1)*100;
  return `<span class="${v>=0?'up':'dn'}">${fusd2(v)} (${fpct(pct)})</span>${o&&o.hit?` · ${o.hit}/3`:''}`;
}
var HOPEN=window.HOPEN||(window.HOPEN=new Set());
function opDetail(o){
  const p=tickers[o.sym]?.c,open=o.state==='open',L=o.dir>0,cfg=SIGCFG[o.m];
  const px=open?p:o.px,pnl=open?(p?pnlAt(o,p):0):o.pnl,pct=px?o.dir*(px/o.entry-1)*100:0;
  const st=open?`<span class="live">EN VIVO</span> <span class="up">Operación activa${o.hit?' · ya tocó el '+TGT[o.hit-1]:''}</span>`
    :o.state==='win'?`<span class="up">✓ Terminada · ganada (${o.hit}/3)</span>`:o.state==='fail'?`<span class="dn">✕ Terminada · liquidada (0/3)</span>`:`<span class="neu">• Terminada · ${esc(o.why||'cerrada')}</span>`;
  const T=[o.tp0,o.tp1,o.tp2],tg=(i,n)=>T[i]?`<span>${n}</span><b class="${o.hit>i?'up':''}">${fp(T[i])} (${fpct((T[i]/o.entry-1)*100)})${o.hit>i?' ✓':''}</b>`:'';
  return `<div class="hdet${o.ll?' ll':''}"><div class="st">${st}${o.ll?' <span class="llt">🛟 con salvavidas</span>':''}</div>${opAdvice(o,(SIG[o.m]||[]).find(x=>x.op===o.id))}<div class="g">
    <span>Modo</span><b>${cfg.name} · ${L?'▲ LONG':'▼ SHORT'} · ${o.sym.replace('USDT','')}/USDT</b>
    ${o.setup&&CAL[o.m][o.setup]?`<span>Tipo de señal</span><b>${CAL[o.m][o.setup].txt}</b>`:''}
    ${o.conf?`<span>${o.m==='p'?'Fuerza (sin calibrar)':'Acierto hist.'}</span><b>${o.conf} %</b>`:''}
    <span>Abierta</span><b>${fdate(o.t)}</b>${open?'':`<span>Cerrada</span><b>${fdate(o.closeAt)}</b>`}
    <span>Duración</span><b>${fdur((open?Date.now():o.closeAt)-o.t)}</b>
    <span>Entrada</span><b>${fp(o.entry)}</b><span>${open?'Precio actual':'Precio de cierre'}</span><b>${px?`${fp(px)} (${fpct((px/o.entry-1)*100)})`:'—'}</b>${tg(0,'Objetivo 1')}${tg(1,'Objetivo 2')}${tg(2,'Objetivo 3')}${o.ll?`<span>🛟 Salvavidas</span><b class="llb">+${o.ll.margin+' USD'} (× ${SIM[o.m].lev}) en ${fp(o.ll.px)} · ${fdate(o.ll.t)}</b><span>Entrada promedio</span><b>${fp(o.ae)}</b>`:''}
    <span>${o.ll?'Nuevo stop':'Stop / liquidación'}</span><b class="dn">${fp(o.fail)} (${fpct((o.fail/o.entry-1)*100)})</b>${llInfo(o,v=>fpct((v/o.entry-1)*100))}
    <span>Resultado</span><b class="${pnl>=0?'up':'dn'}">${fusd2(pnl)} (${fpct(pct)})</b>
    <span>Simulación</span><b>${o.setup==='tp-x'&&o.lev===PLUSG.lev?PLUSG.label:SIM[o.m].label}</b>${!open&&o.why?`<span>Motivo</span><b>${esc(o.why)}</b>`:''}
  </div>${o.reasons&&o.reasons.length?`<div class="rs">${o.reasons.map(r=>`<i>${esc(r)}</i>`).join('')}</div>`:''}
  <button class="go" data-op="${o.id}" data-go="${o.sym}" data-tf="${cfg.tf}" data-m="${o.m}">Ver en el gráfico</button></div>`;
}
function renderHist(){return renderRes();}
function renderHistOld(){
  const m=mode,c=SIM[m],now=new Date(),mStart=new Date(now.getFullYear(),now.getMonth(),1).getTime();
  const mine=OPS.filter(o=>o.m===m),month=mine.filter(o=>o.t>=mStart),closed=month.filter(o=>o.state!=='open');
  const wins=closed.filter(o=>o.pnl>0).length,eff=closed.length?Math.round(wins/closed.length*100):null,tot=closed.reduce((a,o)=>a+o.pnl,0);
  const open=month.filter(o=>o.state==='open');
  $('histSum').textContent=`${mine.filter(o=>o.state!=='open').length} terminadas · ${open.length} en curso`;
  $('simSum').textContent=eff==null?'sin operaciones cerradas este mes':`efectividad ${eff} % · ${fusd2(tot)}`;
  const resTxt=o=>{if(o.state==='open'){const p=tickers[o.sym]?.c,v=p?pnlAt(o,p):0;return `<span class="live">EN VIVO</span> <span class="${v>=0?'up':'dn'}">${fusd2(v)}</span> <span class="neu">· ${o.hit}/3 objetivos</span>`;}
    if(o.state==='win')return `<span class="up">✓ ${o.hit===3?'Llegó a los 3 objetivos':'Llegó al '+TGT[o.hit-1]} · ${o.hit}/3 · ${fusd2(o.pnl)}</span>`;
    if(o.state==='fail')return `<span class="dn">✕ Stop 0/3 · ${fusd2(o.pnl)}</span> <span class="neu">(${o.why})</span>`;
    return `<span class="${o.pnl>=0?'up':'dn'}">• ${o.why} · ${fusd2(o.pnl)}</span>`;};
  const rowH=o=>`<div class="hrow${o.ll?' ll':''}" data-op="${o.id}"><span class="ht">${fdate(o.t)}</span><span class="hd ${o.dir>0?'up':'dn'}">${o.dir>0?'▲ LONG':'▼ SHORT'}</span><b>${o.sym.replace('USDT','')}</b><span class="hr">${resTxt(o)} <span class="mut">${HOPEN.has(o.id)?'▴':'▾'}</span></span></div>${HOPEN.has(o.id)?opDetail(o):''}`;
  const hist=mine.slice().sort((a,b)=>(a.state==='open'?0:1)-(b.state==='open'?0:1)||b.t-a.t).slice(0,40);
  $('histList').innerHTML=hist.length?hist.map(rowH).join(''):'<div class="mut">Todavía no hay señales en el historial de este modo.</div>';
  $('simStats').innerHTML=`<div class="sst"><div><small>Efectividad del mes</small><b class="${eff==null?'':eff>=50?'up':'dn'}">${eff==null?'—':eff+' %'}</b></div><div><small>Resultado del mes</small><b class="${tot>=0?'up':'dn'}">${closed.length?fusd2(tot):'—'}</b></div><div><small>Ganadas / cerradas</small><b>${wins} / ${closed.length}</b></div><div><small>Simulación</small><b class="sl">${c.label}</b></div></div>`;
  const rowS=o=>{const p=o.state==='open'?(tickers[o.sym]?pnlAt(o,tickers[o.sym].c):0):o.pnl;
    return `<div class="srow${o.ll?' ll':''}"><span class="ht">${fdate(o.t)}</span><span class="hd ${o.dir>0?'up':'dn'}">${o.dir>0?'LONG':'SHORT'}</span><b>${o.sym.replace('USDT','')}</b><span class="mut">entrada ${fp(o.entry)}</span><span class="${o.state==='open'?'neu':o.pnl>0?'up':'dn'}">${o.state==='open'?'en curso':o.pnl>0?'ganada':'perdida'}</span><b class="${p>=0?'up':'dn'}">${fusd2(p)}</b></div>`;};
  $('simList').innerHTML=month.length?month.slice().sort((a,b)=>b.t-a.t).slice(0,30).map(rowS).join(''):'<div class="mut">Este mes todavía no hay operaciones simuladas en este modo.</div>';
}
/* rendimiento: lo que se redibuja solo cada pocos segundos se salta si esa sección no está en pantalla o la pestaña está oculta */
const VIS=new Set();const seen=id=>!document.hidden&&VIS.has(id);
try{const io=new IntersectionObserver(es=>{for(const e of es)e.isIntersecting?VIS.add(e.target.id):VIS.delete(e.target.id);},{rootMargin:'300px'});
  setTimeout(()=>['histBox','sigBox','intBox','obBox','lqBox','acuBox','cicBox','pilBox','newsBox','rsiBox','riskBox'].forEach(id=>{const el=$(id);if(el)io.observe(el);}),0);}catch(e){['histBox','sigBox','intBox','obBox','lqBox','acuBox'].forEach(id=>VIS.add(id));}
setInterval(liveOps,2000);setInterval(()=>{if(seen('histBox'))renderHist();},5000);setTimeout(syncOps,4000);setInterval(syncOps,180e3);
$('facMore').onclick=()=>{const f=$('factors');f.classList.toggle('open');$('facMore').textContent=f.classList.contains('open')?'Ver menos ▲':'Ver todos los factores ▼';};



/* ---------- app instalable (PWA) y avisos de señales ---------- */
const NTF={on:false,asked:false,medio:true,x:true};try{Object.assign(NTF,JSON.parse(localStorage.getItem('cv_ntf')||'{}'));}catch(e){}
const saveNtf=()=>{try{localStorage.setItem('cv_ntf',JSON.stringify(NTF))}catch(e){}};
const canNotify='Notification' in window;
const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
let swReg=null,instEvt=null;
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').then(r=>{swReg=r;}).catch(()=>{});
function appBar(html,btns){const old=document.querySelector('.appbar');if(old)old.remove();
  const d=document.createElement('div');d.className='appbar';d.innerHTML=html+'<div class="row"></div>';
  for(const [t,c,fn] of btns){const b=document.createElement('button');b.className=c;b.textContent=t;b.onclick=()=>{d.remove();fn();};d.lastChild.appendChild(b);}
  document.body.appendChild(d);}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();instEvt=e;$('instBtn').classList.remove('hide');});
addEventListener('appinstalled',()=>{instEvt=null;$('instBtn').classList.add('hide');});
if(isIOS&&!isStandalone())$('instBtn').classList.remove('hide');
$('instBtn').onclick=async()=>{
  if(instEvt){instEvt.prompt();try{await instEvt.userChoice;}catch(e){}instEvt=null;$('instBtn').classList.add('hide');}
  else if(isIOS)appBar('<b>Instalar en iPhone</b><span>En Safari toca Compartir (el cuadrado con la flecha) y luego «Agregar a pantalla de inicio». Después abre CRIPTO-LIVE desde el ícono.</span>',[['Entendido','pri',()=>{}]]);};
async function askNotif(){
  if(!canNotify){appBar('<b>Avisos no disponibles</b><span>'+(isIOS?'En iPhone primero instala la app en la pantalla de inicio y ábrela desde el ícono.':'Este navegador no permite notificaciones.')+'</span>',[['Entendido','pri',()=>{}]]);return;}
  let r='denied';try{r=await Notification.requestPermission();}catch(e){}
  NTF.on=r==='granted';NTF.asked=true;saveNtf();renderNtf();
  if(NTF.on)notify('Avisos activados','Te voy a avisar cuando aparezca una señal nueva de TRADING o SHOOTER.','cl-ok',null);
  else if(r==='denied')appBar('<b>Avisos bloqueados</b><span>Para activarlos, abre los permisos del sitio o de la app y permite las notificaciones.</span>',[['Entendido','pri',()=>{}]]);
}
async function notifyLocal(title,body,tag,data){
  try{const reg=swReg||(navigator.serviceWorker&&await navigator.serviceWorker.getRegistration());
    const o={body,tag:tag||undefined,icon:'icon-192.png',badge:'icon-192.png',data:data||{},vibrate:[120,60,120],renotify:!!tag};
    if(reg)await reg.showNotification(title,o);else new Notification(title,o);}catch(e){}
}
/* aviso de señal nueva arriba de la pantalla: dura 1 hora (desde que salió la señal) y se puede cerrar con la X */
const SIGPOP_MS=60*6e4;var SIGPOPS=[];try{SIGPOPS=JSON.parse(localStorage.getItem('cv_sigpops')||'[]').filter(x=>Date.now()-x.t<SIGPOP_MS);}catch(e){}
const saveSigPops=()=>{try{localStorage.setItem('cv_sigpops',JSON.stringify(SIGPOPS))}catch(e){}};
function sigPopRender(){let box=document.querySelector('.sigpops');const now=Date.now();SIGPOPS=SIGPOPS.filter(x=>now-x.t<SIGPOP_MS);
  if(!SIGPOPS.length){if(box)box.remove();return;}if(!box){box=document.createElement('div');box.className='sigpops';document.body.appendChild(box);
    box.onclick=e=>{const it=e.target.closest('.sigpop');if(!it)return;const id=it.dataset.id,x=SIGPOPS.find(y=>y.id===id);SIGPOPS=SIGPOPS.filter(y=>y.id!==id);saveSigPops();sigPopRender();
      if(!e.target.closest('.sp-x')&&x){if(x.m!==mode)applyMode(x.m);if(typeof setView==='function')setView('sig');renderSignals();const c=document.querySelector(`#sigList [data-op="${CSS.escape(id)}"]`);if(c)c.scrollIntoView({block:'center'});}};}
  box.innerHTML=SIGPOPS.slice(-4).reverse().map(x=>{const left=Math.max(1,Math.ceil((SIGPOP_MS-(now-x.t))/6e4));
    return `<div class="sigpop${x.dir>0?'':' short'}${x.plus?' plus':''}" data-id="${esc(x.id)}" title="Tocá para ver la señal"><div class="sp-b"><div class="sp-t">${x.plus?'🟨 TRADING+':esc(x.name)}: <span class="${x.dir>0?'up':'dn'}">${x.dir>0?'▲ LONG':'▼ SHORT'} ${esc(x.sym)}</span> · ${x.conf} %</div><div class="sp-s">${esc(x.txt)} · se oculta en ${left} min</div></div><button type="button" class="sp-x" aria-label="Cerrar aviso" title="Cerrar">×</button></div>`;}).join('');}
function sigPop(m,f){if(!f||!f.op||Date.now()-(f.t||0)>=SIGPOP_MS||SIGPOPS.some(x=>x.id===f.op))return;
  SIGPOPS.push({id:f.op,t:f.t||Date.now(),m,name:SIGCFG[m].name,plus:!!(f.plus||f.setup==='tp-x'),dir:f.dir,sym:f.sym.replace('USDT',''),conf:f.conf,txt:`Entrada ${fp(f.zl)} – ${fp(f.zh)} · Objetivo 1 ${fp(f.tp0||f.tp1)} · Stop ${fp(f.sl)}`});
  saveSigPops();sigPopRender();
  /* la notificación del sistema también se cierra a la media hora si la página sigue abierta */
  setTimeout(async()=>{try{const reg=swReg||(navigator.serviceWorker&&await navigator.serviceWorker.getRegistration());if(reg)(await reg.getNotifications({tag:f.op})).forEach(n=>n.close());}catch(e){}},Math.max(0,SIGPOP_MS-(Date.now()-(f.t||Date.now()))));}
setInterval(sigPopRender,6e4);setTimeout(sigPopRender,1500);
function notifySig(m,f){if(window.__importing)return;
  if(!NTF[m]||!ntfAny())return;
  window.__skipRmt=!!(RMT.srv&&(m==='medio'||m==='tx'||m==='x'));
  const L=f.dir>0,c=f.sym.replace('USDT','');
  notify(`${SIGCFG[m].name}: ${L?'▲ LONG':'▼ SHORT'} ${c}`,`Entrada ${fp(f.zl)} – ${fp(f.zh)} · Objetivo 1 ${fp(f.tp1)} · Stop ${fp(f.sl)}${m==='x'?'':` · Salvavidas en ${fp(f.entry+(f.sl-f.entry)*LLTH)}`} · acierto hist. ${f.conf} %`,f.op,{sym:f.sym,tf:f.tf,m});
}
function renderNtf(){
  const g=canNotify&&Notification.permission==='granted'&&NTF.on;
  $('ntfRow').innerHTML=g?`<span>🔔 Avisos:</span><button data-n="medio" class="${NTF.medio?'on':''}">TRADING ${NTF.medio?'✓':'✕'}</button><button data-n="x" class="${NTF.x?'on':''}">SHOOTER ${NTF.x?'✓':'✕'}</button><button data-n="off">Desactivar</button>`
    :`<button data-n="ask">🔔 Activar avisos de señales</button><span>Te avisa en el celu cuando aparezca una señal nueva.</span>`;
}
$('ntfRow').onclick=e=>{const b=e.target.closest('button');if(!b)return;const n=b.dataset.n;
  if(n==='ask')askNotif();else if(n==='off'){NTF.on=false;saveNtf();renderNtf();}else{NTF[n]=!NTF[n];saveNtf();renderNtf();}};
renderNtf();
/* al abrir la app, pide permiso una sola vez */
setTimeout(()=>{
  if(canNotify&&Notification.permission==='granted'&&!NTF.asked){NTF.on=true;NTF.asked=true;saveNtf();renderNtf();}
  else if(canNotify&&Notification.permission==='default'&&!NTF.asked)
    appBar('<b>¿Querés recibir avisos de señales?</b><span>CRIPTO-LIVE te manda una notificación cuando aparece una señal nueva de TRADING o SHOOTER.</span>',
      [['Ahora no','sec',()=>{NTF.asked=true;saveNtf();}],['Activar avisos','pri',askNotif]]);
},2500);
/* al tocar un aviso se abre la moneda de la señal */
function openFromNotif(d){if(!d||!d.sym)return;if(d.m&&d.m!==mode&&SIGCFG[d.m])applyMode(d.m);if(d.tf&&TF_MODE[mode].includes(d.tf)&&tf!==d.tf){tf=d.tf;renderTfs();}select(d.sym);}
try{$('pieY').textContent=new Date().getFullYear();}catch(e){}
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='open')openFromNotif(e.data);
  /* la página abrió al instante con la copia guardada y en segundo plano bajó una versión nueva: se ofrece recargar */
  if(e.data&&e.data.type==='nueva'){const b=$('updTop');if(b)b.classList.remove('hide');}});
/* 20/11/2026: el aviso de versión nueva ya no es un cartel flotante: es un botón chico arriba, al lado de la corona */
$('updTop').onclick=e=>{e.currentTarget.textContent='Actualizando…';location.reload();};
{const u=new URLSearchParams(location.search);if(u.get('sym'))setTimeout(()=>openFromNotif({sym:u.get('sym'),tf:u.get('tf'),m:u.get('m')}),1500);}

/* ---------- menú lateral, alertas de precio manuales e historial desplegable ---------- */
if(NTF.alert===undefined)NTF.alert=true;
var ALR=[];try{const a=JSON.parse(localStorage.getItem('cv_alr')||'[]');if(Array.isArray(a))ALR=a;}catch(e){}
const MAXALR=20;let alrForm=null,alrMsg=null;
const saveAlr=()=>{try{localStorage.setItem('cv_alr',JSON.stringify(ALR))}catch(e){}if(typeof cloudSave==='function')cloudSave();};
function mergeAlr(arr){const have=new Map(ALR.map(a=>[a.id,a]));for(const a of arr){const h=have.get(a.id);if(!h){ALR.push(a);have.set(a.id,a);}else if(a.done&&!h.done)Object.assign(h,a);}
  ALR.sort((a,b)=>a.t-b.t);if(ALR.length>MAXALR)ALR=ALR.slice(-MAXALR);try{localStorage.setItem('cv_alr',JSON.stringify(ALR))}catch(e){}}
const permOK=()=>canNotify&&Notification.permission==='granted';
const fdur=ms=>{const m=Math.max(0,Math.round(ms/6e4));return m<60?m+' min':m<1440?Math.floor(m/60)+' h '+(m%60)+' min':Math.floor(m/1440)+' d '+Math.floor(m%1440/60)+' h';};
function drawer(open){$('drw').classList.toggle('open',open);if(open){renderDrw();try{lstRender();}catch(e){}}}
$('hamb').onclick=()=>drawer(true);$('drwBg').onclick=$('drwX').onclick=()=>drawer(false);
addEventListener('keydown',e=>{if(e.key==='Escape'&&$('drw').classList.contains('open'))drawer(false);});
function renderDrw(){
  document.querySelectorAll('#drwModes .mcard').forEach(b=>b.classList.toggle('on',b.dataset.m===mode));
  const on=k=>ntfAny()&&NTF[k];
  $('drwNtf').innerHTML=(permOK()?'':`<button class="mcard" data-t="ask" style="text-align:center"><b>🔔 Permitir notificaciones</b><small>${canNotify?'Hace falta para que el celu te muestre los avisos':(isIOS?'En iPhone primero instala la app en la pantalla de inicio':'Este navegador no permite avisos')}</small></button>`)+
    [['medio','Señales TRADING','Avisa cuando aparece una señal de largo plazo'],['tx','Señales TRADING X','Avisa cuando aparece una señal de TRADING X (objetivos cortos)'],['x','Señales SHOOTER','Avisa cuando aparece una señal de 1 a 30 min'],['a','Señales ACCIONES','Avisa cuando aparece una señal de acciones de NYSE'],['alert','Alertas de precio','Avisa cuando un activo llega a tu precio']]
    .map(([k,t,d])=>`<div class="tg"><div>${t}<small>${d}</small></div><button class="tsw${on(k)?' on':''}" data-t="${k}" role="switch" aria-checked="${on(k)}" aria-label="${t}"></button></div>`).join('');
  renderAlrList();if(typeof rmtRender==='function')rmtRender();
}
$('drwNtf').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.t;
  if(k==='ask'){await askNotif();renderDrw();return;}
  if(ntfAny()&&NTF[k])NTF[k]=false;
  else{if(!permOK()&&!rmtOn()){await askNotif();if(!permOK()){renderDrw();return;}}if(permOK())NTF.on=true;NTF[k]=true;}
  saveNtf();renderNtf();renderDrw();};
$('drwModes').onclick=e=>{const b=e.target.closest('.mcard[data-m]');if(!b)return;if(b.dataset.m!==mode)applyMode(b.dataset.m);renderDrw();renderHist();setTimeout(()=>drawer(false),250);};
/* alertas de precio */
function parsePx(str,ref){let t=String(str||'').trim().replace(/\s|\$/g,'');if(!t)return NaN;
  if(t.includes(',')&&t.includes('.'))t=t.replace(/\./g,'').replace(',','.');
  else if(t.includes(','))t=t.replace(',','.');
  else if((t.match(/\./g)||[]).length>1)t=t.replace(/\./g,'');
  else if(/^\d{1,3}\.\d{3}$/.test(t)&&ref&&+t<ref/100)t=t.replace('.','');
  return +t;}
const symOf=v=>{let s=String(v||'').toUpperCase().replace(/\/?USDT$/,'').replace(/[^A-Z0-9]/g,'');if(typeof STK!=='undefined'&&STK[s]&&(mode==='a'||!tickers[s+'USDT']))return s;return s?s+'USDT':'';};
function renderAlrForm(){
  if(!alrForm){$('alrForm').innerHTML='';return;}
  const opts=(mode==='a'?Object.values(STK).sort((a,b)=>b.q-a.q).slice(0,300).map(x=>`<option value="${x.s}">`).join(''):'')+Object.keys(tickers).filter(s=>s.endsWith('USDT')).sort((a,b)=>(tickers[b].q||0)-(tickers[a].q||0)).slice(0,400).map(s=>`<option value="${s.replace('USDT','')}">`).join('');
  $('alrForm').innerHTML=`<div class="alr-f"><input id="alrSym" list="alrList" placeholder="Activo (BTC, ETH, SOL…)" autocomplete="off" autocapitalize="characters" value="${esc(alrForm.sym||'')}"><datalist id="alrList">${opts}</datalist>
    <input id="alrPx" type="text" inputmode="decimal" placeholder="Precio de la alerta (ej. 65000)" autocomplete="off" value="${esc(alrForm.px||'')}">
    <small class="mut" id="alrNow"></small><span class="err" id="alrErr"></span>
    <div class="row"><button class="sec" data-a="cancel">Cancelar</button><button class="pri" data-a="save">Guardar alerta</button></div></div>`;
  const upd=()=>{const s=symOf($('alrSym').value),t=tickers[s],v=parsePx($('alrPx').value,t&&t.c);
    $('alrNow').textContent=t?`${s.replace('USDT','')} ahora: ${fp(t.c,s)}`+(v>0?` · avisa cuando ${v>t.c?'suba':'baje'} a ${fp(v,s)} (${fpct((v/t.c-1)*100)})`:''):'';};
  $('alrSym').oninput=$('alrPx').oninput=upd;upd();
}
$('alrForm').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;
  if(b.dataset.a==='cancel'){alrForm=null;renderAlrForm();return;}
  const s=symOf($('alrSym').value),t=tickers[s],v=parsePx($('alrPx').value,t&&t.c);let err='';
  if(!t)err='No encontré ese activo. Escribe por ejemplo BTC, ETH o SOL.';
  else if(!(v>0))err='Pon un precio válido.';
  else if(ALR.length>=MAXALR)err=`Llegaste al tope de ${MAXALR} alertas. Borra alguna para crear otra.`;
  else if(Math.abs(v/t.c-1)<.0003)err='Ese precio es casi el actual: pon uno un poco más arriba o más abajo.';
  if(err){$('alrErr').textContent=err;return;}
  ALR.push({id:s+'-'+Date.now(),sym:s,price:v,dir:v>t.c?1:-1,from:t.c,t:Date.now(),done:false});saveAlr();
  alrForm=null;renderAlrForm();renderAlrList();
  alrMsg={t:Date.now(),s:(!permOK()||!NTF.on||!NTF.alert)?'Alerta guardada. Activa «Alertas de precio» arriba para que también te llegue al celu.':'Alerta guardada: te aviso cuando llegue.'};renderAlrList();};
function renderAlrList(){
  $('alrN').textContent=`${ALR.length}/${MAXALR}`;
  const act=ALR.filter(a=>!a.done),done=ALR.filter(a=>a.done).sort((a,b)=>b.hitAt-a.hitAt);
  $('alrBox').innerHTML=(alrMsg&&Date.now()-alrMsg.t<8000?`<small class="up">${alrMsg.s}</small>`:'')+(ALR.length?[...act,...done].map(a=>{const c=a.sym.replace('USDT',''),p=tickers[a.sym]?.c;
    return `<div class="alr${a.done?' done':''}"><div><b>${c}</b> ${a.dir>0?'sube a':'baja a'} <b>${fp(a.price)}</b></div><button class="del" data-del="${a.id}" title="Borrar alerta" aria-label="Borrar alerta">✕</button>
      <small>${a.done?`✓ Llegó el ${fdate(a.hitAt)} (${fp(a.hitPx)})`:p?`Ahora ${fp(p)} · falta ${fpct((a.price/p-1)*100)}`:'esperando precio…'}</small></div>`;}).join('')
    :'<small class="mut">No tienes alertas. Toca + para crear una: eliges el activo y el precio, y te aviso cuando llegue.</small>');
}
$('alrBox').onclick=e=>{const b=e.target.closest('[data-del]');if(!b)return;ALR=ALR.filter(a=>a.id!==b.dataset.del);saveAlr();renderAlrList();};
function openAlrForm(sym){$('alrD').open=true;const t=tickers[sym];alrForm={sym:sym?sym.replace('USDT',''):'',px:t?String(t.c):''};renderAlrForm();renderAlrList();setTimeout(()=>{const i=$(sym?'alrPx':'alrSym');if(i){i.focus();i.select&&i.select();}},260);}
$('alrPlus').onclick=e=>{e.preventDefault();e.stopPropagation();openAlrForm('');};
$('alertBtn').onclick=()=>{drawer(true);openAlrForm(symbol);};
function fireAlert(a,p){const c=a.sym.replace('USDT',''),msg=`${c} ${a.dir>0?'subió a':'bajó a'} ${fp(a.price)} · ahora ${fp(p)}`;
  try{navigator.vibrate&&navigator.vibrate([200,100,200]);}catch(e){}
  if(NTF.alert&&ntfAny())notify('🔔 Alerta de precio: '+c,msg,'alr-'+a.id,{sym:a.sym});
  appBar(`<b>🔔 Alerta de precio</b><span>${esc(msg)}</span>`,[['Cerrar','sec',()=>{}],['Ver gráfico','pri',()=>openFromNotif({sym:a.sym})]]);}
function checkAlerts(){let ch=false;
  for(const a of ALR){if(a.done)continue;const p=tickers[a.sym]?.c;if(!p)continue;
    if(a.dir>0?p>=a.price:p<=a.price){a.done=true;a.hitAt=Date.now();a.hitPx=p;ch=true;fireAlert(a,p);}}
  if(ch)saveAlr();if($('drw').classList.contains('open'))renderAlrList();}
setInterval(checkAlerts,1500);
/* historial: tocar una señal despliega sus datos */
$('histList').onclick=e=>{const hp=e.target.closest('[data-hpin]');
  if(hp){e.stopPropagation();const id=hp.dataset.hpin;PINS.has(id)?PINS.delete(id):PINS.add(id);savePins();renderHist();try{renderSignals();}catch(_){}return;}
  const g=e.target.closest('[data-go]');
  if(g){openFromNotif({sym:g.dataset.go,tf:g.dataset.tf,m:g.dataset.m});$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});return;}
  const r=e.target.closest('.hrow');if(!r)return;const id=r.dataset.op;HOPEN.has(id)?HOPEN.delete(id):HOPEN.add(id);renderHist();};

/* ---------- PERSONALIZADO: panel de ajustes y señales con tus valores ---------- */
const CU_LBL={ema:{len:['EMA rápida','EMA media','EMA lenta'],c:['EMA rápida','EMA media','EMA lenta']},supertrend:{len:['Periodo ATR'],mult:'Multiplicador',c:['Tendencia alcista','Tendencia bajista']},bollinger:{len:['Periodo'],mult:'Desviaciones',c:['Bandas']},ichimoku:{len:['Tenkan','Kijun','Senkou B'],c:['Tenkan','Kijun','Nube alcista','Nube bajista']},vwap:{c:['VWAP']},rsi:{len:['Periodo'],c:['RSI']},macd:{len:['Rápida','Lenta','Señal'],c:['MACD','Señal']},adx:{len:['Periodo'],c:['ADX','+DI','−DI']},stochrsi:{len:['RSI','Estocástico','%K','%D'],c:['%K','%D']},cvd:{c:['CVD']}};
const saveCu=()=>{try{localStorage.setItem('cv_custom',JSON.stringify(CU))}catch(e){}if(typeof cloudSave==='function')cloudSave();};
function applyCuStyles(){
  const D=window.__DEFCOL||(window.__DEFCOL=Object.fromEntries(Object.entries(IND).map(([k,v])=>[k,v.color])));
  const P=mode==='p';for(const k in D)IND[k].color=P&&CU[k]?CU[k].c[0]:D[k];
  const set=(s,col,w)=>{try{s.applyOptions({color:col,lineWidth:w});}catch(e){}};
  const c=(k,i,d)=>P?CU[k].c[i]:d,w=(k,d)=>P?CU[k].w:d;
  set(OS.rsi.rsi,c('rsi',0,'#b388ff'),w('rsi',1.5));
  set(OS.macd.macd,c('macd',0,'#1a6bff'),w('macd',1.5));set(OS.macd.sig,c('macd',1,'#ff9800'),w('macd',1.5));
  set(OS.stochrsi.k,c('stochrsi',0,'#26c6da'),w('stochrsi',1.5));set(OS.stochrsi.d,c('stochrsi',1,'#ff7043'),w('stochrsi',1));
  set(OS.cvd.cvd,c('cvd',0,'#ffd166'),w('cvd',1.5));
  set(OS.adx.adx,c('adx',0,'#e0e0e0'),w('adx',2));set(OS.adx.pdi,c('adx',1,'#20b26c'),w('adx',1));set(OS.adx.mdi,c('adx',2,'#ef454a'),w('adx',1));
}
let cuOpenK=new Set(['ema']);
function renderCu(){
  $('cuList').innerHTML=Object.keys(CU_DEF).map(k=>{const u=CU[k],L=CU_LBL[k];
    return `<details class="cu-i" data-k="${k}"${cuOpenK.has(k)?' open':''}><summary><i style="background:${u.c[0]}"></i><span class="cu-n">${IND[k].name}</span>${active.has(k)?'':'<small class="mut">(apagado)</small>'}</summary><div class="cu-b">
      ${u.len||u.mult!=null?`<div class="cu-t">Medidas</div><div class="cu-g">${(u.len||[]).map((v,i)=>`<label>${L.len[i]}<input type="number" inputmode="numeric" min="1" max="500" step="1" value="${v}" data-f="len" data-i="${i}"></label>`).join('')}${u.mult!=null?`<label>${L.mult}<input type="number" inputmode="decimal" min="0.1" max="10" step="0.1" value="${u.mult}" data-f="mult"></label>`:''}</div>`:''}
      <div class="cu-t">Colores</div><div class="cu-g">${u.c.map((v,i)=>`<label class="cu-c"><input type="color" value="${v}" data-f="c" data-i="${i}">${L.c[i]}</label>`).join('')}</div>
      <div class="cu-t">Grosor de línea</div><div class="cu-w">${[1,2,3,4].map(n=>`<button class="${u.w===n?'on':''}" data-f="w" data-v="${n}" aria-label="Grosor ${n}"><i style="height:${n}px"></i>${n}</button>`).join('')}</div>
    </div></details>`;}).join('');
}
function openCu(){if(mode!=='p')applyMode('p');renderCu();const el=$('cu');(document.fullscreenElement||document.body).appendChild(el);el.hidden=false;}
const closeCu=()=>{$('cu').hidden=true;};
$('cuX').onclick=$('cuBg').onclick=$('cuDone').onclick=closeCu;
$('cuReset').onclick=()=>{CU=normCu(null);saveCu();setNames();if(candles.length)calcInd(true);renderChips();renderCu();lastScan.p=0;};
document.addEventListener('click',e=>{const b=e.target.closest('#cuOpen,[data-cu]');if(!b)return;e.preventDefault();if($('drw').classList.contains('open'))drawer(false);openCu();});
$('cuList').addEventListener('toggle',e=>{const d=e.target;if(!d.classList||!d.classList.contains('cu-i'))return;d.open?cuOpenK.add(d.dataset.k):cuOpenK.delete(d.dataset.k);},true);
$('cuList').addEventListener('input',e=>{const t=e.target;if(t.dataset.f!=='c')return;const it=t.closest('.cu-i'),k=it.dataset.k;CU[k].c[+t.dataset.i]=t.value;
  if(+t.dataset.i===0)it.querySelector('summary i').style.background=t.value;applyCuStyles();renderChips();renderLegend();saveCu();});
$('cuList').addEventListener('change',e=>{const t=e.target,f=t.dataset.f;if(f!=='len'&&f!=='mult')return;const it=t.closest('.cu-i'),k=it.dataset.k,u=CU[k];
  if(f==='len'){let v=Math.round(+t.value);if(!(v>=1))v=1;if(v>500)v=500;u.len[+t.dataset.i]=v;t.value=v;}
  else{let v=+t.value;if(!(v>=.1))v=.1;if(v>10)v=10;u.mult=Math.round(v*10)/10;t.value=u.mult;}
  saveCu();setNames();if(candles.length)calcInd(true);renderChips();it.querySelector('.cu-n').textContent=IND[k].name;lastScan.p=0;});
$('cuList').addEventListener('click',e=>{const b=e.target.closest('[data-f=w]');if(!b)return;const it=b.closest('.cu-i'),k=it.dataset.k;CU[k].w=+b.dataset.v;
  it.querySelectorAll('.cu-w button').forEach(x=>x.classList.toggle('on',x===b));applyCuStyles();saveCu();});
/* señales de PERSONALIZADO: muy estrictas. Termómetro de tus indicadores 80/100 o más (20 o menos en short),
   al menos 3 de cada 4 indicadores a favor, tendencia diaria a favor y vela fuerte. Sin calibrar: NO RECOMENDABLE. */
function cuActive(){if(mode==='p')return active;let s=null;try{s=JSON.parse(localStorage.getItem('cv_ind4_p'))}catch(e){}return new Set(s||MODES.p.def);}
function evalCustom(cs,hc){
  const cc=cs.slice(0,-1);
  return withCandles(cc,()=>{
    const i=cc.length-1,cl=closes(),c=cs[cs.length-1].close,cb=cc[i].close,atr=wilder(trArr(),14)[i],pr=PRM.p,A=cuActive(),v=[];
    const add=(k,s)=>{if(s!=null&&!isNaN(s))v.push({k,s:clamp(s)});};
    if(A.has('supertrend'))add('supertrend',calcST(...pr.st).dir[i]);
    if(A.has('ema')){const f=emaArr(cl,pr.ema[0])[i],s=emaArr(cl,pr.ema[1])[i];if(f!=null&&s!=null)add('ema',(f>s?.6:-.6)+(cb>f?.4:-.4));}
    if(A.has('bollinger')){const [m,s]=smaStd(cl,pr.bbp);if(m[i]!=null)add('bollinger',(cb-m[i])/((pr.bb*s[i])||1));}
    if(A.has('ichimoku')){const I=calcIchi(...pr.ichi),a=I.a[i],b=I.b[i],t=I.t[i],k=I.k[i];if(a!=null&&b!=null){const top=Math.max(a,b),bot=Math.min(a,b);add('ichimoku',(cb>top?1:cb<bot?-1:0)*.75+(t!=null&&k!=null?(t>k?.3:-.3):0));}}
    if(A.has('vwap')){const V=calcVWAP(),m=V.v[i],u=V.u1[i];if(m!=null)add('vwap',(cb-m)/((u-m)||1)*.6);}
    if(A.has('rsi')){const r=calcRSI(pr.rsi)[i];if(r!=null)add('rsi',(r-50)/20);}
    if(A.has('macd')){const M=calcMACD(...pr.macd),m=M.macd[i],s=M.sig[i],h=M.hist[i],hp=M.hist[i-1];if(m!=null&&s!=null)add('macd',(m>s?.7:-.7)+(h!=null&&hp!=null?(h>hp?.3:-.3):0));}
    let adx=null;if(A.has('adx')){const D=calcADX(pr.adx);adx=D.adx[i];const p=D.pdi[i],m=D.mdi[i];if(adx!=null)add('adx',((p-m)/((p+m)||1))*2*Math.min(1,adx/25));}
    if(A.has('stochrsi')){const S=calcStochRSI(...pr.srsi),k=S.k[i],d=S.d[i];if(k!=null&&d!=null){let s=k>d?.5:-.5;if(k<20&&k>d)s=1;if(k>80&&k<d)s=-1;add('stochrsi',s);}}
    if(A.has('cvd')&&i>20)add('cvd',flowScore(cc,i,20));
    const htf=htfTrend(hc),out={keep:true,score:0,dir:0,c,atr,adx,htf,reasons:[],setup:null,str:0};
    if(v.length<3)return out;
    const avg=v.reduce((a,x)=>a+x.s,0)/v.length,sc=Math.round(50+50*avg),dir=sc>=80?1:sc<=20?-1:0;
    if(!dir)return out;
    const agree=v.filter(x=>x.s*dir>.15);if(agree.length/v.length<.75||Math.sign(htf)!==dir)return out;
    if(dir*lastBarStats(cc,i).body<.3)return out;
    out.dir=dir;out.score=dir;out.setup='cu';out.str=dir>0?sc:100-sc;
    out.reasons.push(`termómetro con tus ajustes: ${sc}/100`,`${agree.length} de ${v.length} indicadores a favor`,'tendencia diaria a favor','vela fuerte a favor');
    return out;
  });
}

/* =====================================================================
   ACCIONES: acciones argentinas (BYMA) y CEDEARs, en pesos.
   Datos de data912.com: cotizaciones de BYMA en vivo, historial diario y
   cadenas de opciones de EE. UU. (para CEDEARs y acciones con ADR).
   Sin velas intradía gratuitas: se opera en diario, semanal y mensual.
   ===================================================================== */
const D912='https://data912.com';
const STK={};let STKH={},stkReady=false,USQ=null,USQt=0,OPTC={},STKOPT=null,NEWS_CO={sym:null,items:[],t:0};
if(NTF.a===undefined)NTF.a=true;
let LSYM={c:'BTCUSDT',a:'JPM'};try{Object.assign(LSYM,JSON.parse(localStorage.getItem('cv_lsym')||'{}'))}catch(e){}
const ADR={GGAL:'GGAL',YPFD:'YPF',PAMP:'PAM',BMA:'BMA',BBAR:'BBAR',SUPV:'SUPV',CEPU:'CEPU',TGSU2:'TGS',TECO2:'TEO',EDN:'EDN',LOMA:'LOMA',CRES:'CRESY',IRSA:'IRS'};
const CO_NAME={YPFD:'YPF',GGAL:'Grupo Financiero Galicia',PAMP:'Pampa Energia',BMA:'Banco Macro',BBAR:'BBVA Argentina',SUPV:'Supervielle',CEPU:'Central Puerto',TGSU2:'Transportadora de Gas del Sur',TECO2:'Telecom Argentina',EDN:'Edenor',LOMA:'Loma Negra',CRES:'Cresud',IRSA:'IRSA',TXAR:'Ternium Argentina',ALUA:'Aluar',TRAN:'Transener',BYMA:'Bolsas y Mercados Argentinos',COME:'Sociedad Comercial del Plata',METR:'Metrogas',TGNO4:'Transportadora de Gas del Norte',CVH:'Cablevision Holding',MIRG:'Mirgor',VALO:'Grupo Financiero Valores',ECOG:'Ecogas'};
tickers=new Proxy(tickers,{get(t,k){return k in t?t[k]:(typeof k==='string'?STK[k]:undefined);}});
const NYSE=new Set(['JPM','BAC','WFC','C','GS','MS','AXP','BLK','SCHW','SPGI','MCO','BX','KKR','APO','COF','USB','PNC','TFC','MET','PRU','AIG','CB','PGR','TRV','MMC','AON','ICE','V','MA','BRK.B','XYZ','NU','BBVA','SAN','HSBC','ITUB','BBD','BMA','BBAR','SUPV','ORCL','CRM','IBM','ACN','NOW','SNOW','UBER','ANET','DELL','HPQ','HPE','TSM','SAP','SONY','INFY','SPOT','SE','PATH','U','NET','TWLO','PINS','SNAP','RBLX','GLOB','JNJ','LLY','UNH','MRK','ABBV','PFE','TMO','ABT','DHR','BMY','CVS','CI','ELV','HUM','MDT','SYK','BSX','ZTS','BDX','NVO','NVS','GSK','MCK','HCA','KO','PG','PM','MO','MCD','NKE','DIS','HD','LOW','TGT','CL','KMB','EL','GIS','HSY','STZ','BUD','DEO','UL','BTI','YUM','CMG','HLT','CCL','RCL','NCLH','F','GM','TM','HMC','STLA','RACE','NIO','XPEV','BABA','LVS','MGM','TJX','DG','BBY','KR','GE','GEV','CAT','DE','BA','LMT','RTX','NOC','GD','UPS','FDX','UNP','NSC','MMM','ETN','EMR','PH','ITW','WM','RSG','CARR','OTIS','JCI','DAL','LUV','URI','XOM','CVX','COP','OXY','SLB','HAL','EOG','PSX','MPC','VLO','KMI','WMB','OKE','PBR','YPF','VIST','PAM','TGS','CEPU','EDN','E','SHEL','BP','TTE','EQNR','FCX','NEM','B','AA','CLF','NUE','DOW','LYB','SHW','ECL','APD','VALE','RIO','BHP','SQM','SCCO','MT','NEE','DUK','SO','D','T','VZ','AMT','PLD','O','SPG','CCI','PSA','TEO','AMX','LOMA','CX','KOF','FMX','ASR','PAC','EC','CIB','BCH','TS','TX','IRS']);
/* acciones de NASDAQ con CEDEAR (TSLA, MELI, AAPL, NVDA…): antes no entraban porque la lista era solo de NYSE */
const NASDAQ=new Set(['AAPL','MSFT','NVDA','AMZN','GOOGL','GOOG','META','TSLA','MELI','NFLX','AMD','INTC','AVGO','QCOM','ADBE','CSCO','PYPL','COST','PEP','SBUX','TXN','AMAT','MU','ABNB','BKNG','MRNA','GILD','AMGN','ISRG','VRTX','REGN','MDLZ','PDD','BIDU','JD','NTES','ZM','DOCU','CRWD','PANW','ZS','DDOG','TEAM','WDAY','SHOP','COIN','MSTR','HOOD','PLTR','ARM','SMCI','LRCX','KLAC','ASML','MRVL','ADI','NXPI','ON','AAL','UAL','EBAY','EA','TTWO','ROKU','LCID','RIVN','CSX','MAR','CMCSA','CHTR','TMUS','SNPS','CDNS','INTU','ORLY','PAYX','ADP','FTNT','OKTA','ETSY','BIIB','ILMN','LULU','MNST','KDP','CTAS','FAST','VRSK','IDXX','DXCM','ALGN','EXPE','TRIP','PCAR','HON','ADSK','CPRT','CTSH','DLTR','EXC','KHC','LIN','MCHP','ODFL','ROST','TTD','WBD','XEL','AZN','SNY','GRAB','MDB','NTNX','AFRM','SOFI','UPST','DKNG','CELH','ENPH','FSLR','SEDG','RUN','PLUG','GLBE','NBIS','CRWV','RGTI','IONQ','QBTS','ACHR','JOBY','APP','AXON']);
const etOff=()=>{const d=new Date(),p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(d).map(x=>[x.type,x.value]));return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)-Math.floor(d.getTime()/6e4)*6e4;};
const artNow=()=>new Date(Date.now()+etOff()); // hora de Nueva York
const artDay=()=>artNow().toISOString().slice(0,10);
function mktOpen(){const d=artNow(),wd=d.getUTCDay(),m=d.getUTCHours()*60+d.getUTCMinutes();return wd>=1&&wd<=5&&m>=9*60+30&&m<=16*60+5;}
/* noviembre 2026: empresas argentinas en EE. UU. (ADR) que no estaban en las listas: se ven en el buscador y en la planilla (las señales siguen igual) */
const ARG_ADR={GGAL:'NASDAQ',CRESY:'NASDAQ',BIOX:'NASDAQ',CAAP:'NYSE',ARCO:'NYSE',AGRO:'NYSE'};
var STKMEP=0;const isBA=s=>/\.BA$/.test(String(s));
async function loadStocks(){
  const [U0,A0,C,BA,BB,BN,BC]=await Promise.all([safe(getJ(D912+'/live/usa_stocks',25000)),safe(getJ(D912+'/live/usa_adrs',20000)),safe(getJ(D912+'/live/arg_cedears',20000)),
    safe(getJ(D912+'/live/arg_stocks',20000)),safe(getJ(D912+'/live/arg_bonds',20000)),safe(getJ(D912+'/live/arg_notes',20000)),safe(getJ(D912+'/live/arg_corp',20000))]);if(!Array.isArray(U0))return;const U=U0.concat(Array.isArray(A0)?A0:[]);
  const cv={};if(Array.isArray(C))for(const x of C)if(x.v>0)cv[x.symbol]=+x.v;const day=artDay();
  /* se ven todas las acciones de EE. UU. que tienen CEDEAR (NYSE, NASDAQ y otras); las señales siguen solo en NYSE, donde se probaron */
  for(const x of U){const s=x.symbol;if(!(x.c>0)||!(NYSE.has(s)||NASDAQ.has(s)||cv[s]>0||s==='SPY'||ARG_ADR[s]))continue;
    const o=STK[s]||(STK[s]={s,kind:s==='SPY'?'ETF':'US',ex:NYSE.has(s)?'NYSE':NASDAQ.has(s)?'NASDAQ':ARG_ADR[s]||'EE. UU.'});if(o.day!==day){o.day=day;o.h=o.l=null;}
    o.c=o.c0=+x.c;o.p=o.p0=+x.pct_change||0;o.src24=null;o.sv=+x.v||0;o.v=cv[s]||1;o.q=o.sv*o.c;o.bid=+x.px_bid||0;o.ask=+x.px_ask||0;o.qb=+x.q_bid||0;o.qa=+x.q_ask||0;o.ops=+x.q_op||0;
    o.h=Math.max(o.h??o.c,o.c);o.l=Math.min(o.l??o.c,o.c);}
  /* BYMA (noviembre 2026): acciones del panel líder y general, bonos, letras y obligaciones negociables de la bolsa argentina.
     Se guardan con ".BA" al final (GGAL.BA) para no mezclarse con la misma empresa en EE. UU. (GGAL en NASDAQ).
     Acciones, bonos y letras: la especie en pesos. ONs: la especie en dólares (D), que es como se suelen mirar. */
  try{const ab=(BB||[]).find(x=>x.symbol==='AL30'),abd=(BB||[]).find(x=>x.symbol==='AL30D');const mep=ab&&abd&&abd.c>0?ab.c/abd.c:0;if(mep>100)STKMEP=mep;
    const add=(L,kind,cur,ok)=>{if(!Array.isArray(L))return;const all=new Set(L.map(x=>x.symbol));
      for(const x of L){const b=String(x.symbol);if(!(x.c>0)||!ok(b,all))continue;const k=b+'.BA',o=STK[k]||(STK[k]={s:k,n:b,kind,ex:'BYMA',cur});if(o.day!==day){o.day=day;o.h=o.l=null;}
        o.c=o.c0=+x.c;o.p=o.p0=+x.pct_change||0;o.src24=null;o.sv=+x.v||0;o.v=o.sv;const usd=cur==='USD'?o.c:o.c/(STKMEP||1450);o.q=o.sv*usd*(kind==='AR'?1:kind==='ON'?.01:.01);
        o.bid=+x.px_bid||0;o.ask=+x.px_ask||0;o.qb=+x.q_bid||0;o.qa=+x.q_ask||0;o.ops=+x.q_op||0;o.h=Math.max(o.h??o.c,o.c);o.l=Math.min(o.l??o.c,o.c);}};
    const pesos=(b,all)=>!(/[CD]$/.test(b)&&all.has(b.slice(0,-1)))&&!/\.D$/.test(b)&&!(/D$/.test(b)&&all.has(b.slice(0,-1)));
    add(BA,'AR','ARS',(b,all)=>!/\.D$/.test(b)&&!(/D$/.test(b)&&all.has(b.slice(0,-1))));
    add(BB,'BONO','ARS',pesos);add(BN,'LETRA','ARS',pesos);add(BC,'ON','USD',b=>/D$/.test(b));}catch(e){}
  stk24();
  if(Object.keys(STK).length)stkReady=true;
  if(mode==='a'){renderList();updateTop();stkLiveBar();try{rsiRender();}catch(e){}}
}
/* noviembre 2026 · ACCIONES fuera de horario: la bolsa cierra, pero BingX y Binance siguen operando sus contratos de acciones las 24 h
   (en BingX dice "Trading overnight"). Antes la página quedaba en el último precio de la bolsa y no coincidía con BingX.
   Ahora, con la bolsa cerrada, el precio sigue al contrato 24/7: primero BingX, si no responde Binance. Con la bolsa abierta, el de la bolsa. */
function stk24(){const cerrado=!mktOpen();let n=0;
  for(const s in STK){const o=STK[s];if(o.c0==null){o.c0=o.c;o.p0=o.p;}
    const bx=bxPx(s);let bn=cerrado&&o.kind==='US'?pilMark(s.replace('.','')+'USDT'):null;
    if(bn&&!(o.c0>0&&Math.abs(bn/o.c0-1)<.06))bn=null; /* el par de Binance con el mismo nombre puede ser una cripto (F, A, BIO…): solo vale si el precio es casi igual */
    const v=bx||bn;
    if(v>0&&o.c0>0&&Math.abs(v/o.c0-1)<.25){const prev=o.c0/(1+(o.p0||0)/100);o.c=v;o.p=(v/prev-1)*100;o.h=Math.max(o.h??v,v);o.l=Math.min(o.l??v,v);o.src24=bx?'BingX':'Binance';n++;}
    else if(o.src24){o.c=o.c0;o.p=o.p0;o.src24=null;}}
  const b=$('hdLive');if(b){const o=mode==='a'&&STK[symbol];b.textContent=o&&o.src24?(cerrado?'● 24 H · ':'● ')+o.src24:'● EN VIVO';b.title=o&&o.src24?'Precio del contrato de '+o.src24+(cerrado?' (opera las 24 h; la bolsa está cerrada)':'')+', el mismo que ves en esa app. Precio de la bolsa: '+o.c0:'';}
  return n;}
/* con la bolsa cerrada, refresca el precio 24 h cada 15 s mientras estés en ACCIONES */
setInterval(()=>{if(mode==='a')try{bxWant([symbol]);}catch(e){}if(mode!=='a'){stk24();return;}if(!mktOpen())try{pilMarks();}catch(e){}if(stk24()){renderList();updateTop();stkLiveBar();}},5000);
/* diciembre 2026: fuera de ACCIONES las cotizaciones de la bolsa (unos 140 KB por vez) se refrescan cada 10 min en vez de cada 2, y nada con la página en segundo plano */
(function poll(){setTimeout(async()=>{try{if(!document.hidden||mode==='a')await loadStocks();}catch(e){}poll();},mode==='a'?(mktOpen()?20000:120000):600000);})();
loadStocks();
const stkBar=r=>{const t=Date.parse(r.date+'T00:00:00Z'),v=+r.v||0;return {time:t/1000,t,open:+r.o,high:+r.h,low:+r.l,close:+r.c,v,tb:r.h>r.l?v*(r.c-r.l)/(r.h-r.l):v/2,date:r.date};};
/* historial en dólares: cierres diarios de NYSE; la forma de cada vela (apertura, máximo, mínimo y volumen) sale del CEDEAR
   del mismo día pasado a dólares. Las acciones sin CEDEAR se ven solo con cierres y no generan señales. */
async function stkHist(sym){const h=STKH[sym];if(h&&Date.now()-h.t<30*6e4)return h.b;
  if(isBA(sym)){const q=STK[sym]||{},base=sym.replace(/\.BA$/,''),E=q.kind==='AR'?['stocks']:q.kind==='ON'?['corp','bonds']:['bonds','notes'];let rows=null;
    for(const e of E){const j=await safe(getJ(`${D912}/historical/${e}/${base}`,20000));if(Array.isArray(j)&&j.length){rows=j;break;}}
    if(!rows){/* letras y algunas ONs no tienen historial publicado: se muestra solo la vela de hoy (así no queda el gráfico del activo anterior) */
      const c=q.c||0;if(!(c>0))throw new Error('sin historial en BYMA');const date=artDay(),t=Date.parse(date+'T00:00:00Z');
      setTimeout(()=>{const n=$('loading');if(n){n.textContent=`${base}: BYMA no publica su historial; se ve solo el precio de hoy`;n.style.display='flex';setTimeout(()=>n.style.display='none',3500);}},60);
      const b=[{time:t/1000,t,open:q.l||c,high:q.h||c,low:q.l||c,close:c,v:q.v||0,tb:(q.v||0)/2,date}];STKH[sym]={t:Date.now(),b,ced:true,src:'byma'};return b;}const b=[];for(const r of rows.slice(-1500)){const c=+r.c;if(!(c>0))continue;const t=Date.parse(r.date+'T00:00:00Z'),o=+r.o||c,hh=Math.max(+r.h||c,c,o),l=Math.min(+r.l||c,c,o),v=+r.v||0;
      b.push({time:t/1000,t,open:o,high:hh,low:l,close:c,v,tb:hh>l?v*(c-l)/(hh-l):v/2,date:r.date});}
    STKH[sym]={t:Date.now(),b,ced:true,src:'byma'};return b;}
  /* v5: velas diarias completas de Yahoo (las publica herramientas/intradia.js); sirven para todas las acciones, no solo las que tienen historial de CEDEAR */
  try{if(typeof stkIntraFile==='function'){const f=await stkIntraFile(sym);if(f&&f.d1&&f.d1.t&&f.d1.t.length>250){const d=f.d1,b=d.t.map((t,i)=>{const T=t*1000,date=new Date(T).toISOString().slice(0,10),tt=Date.parse(date+'T00:00:00Z'),v=d.v[i]||0;
        return {time:tt/1000,t:tt,open:d.o[i],high:d.h[i],low:d.l[i],close:d.c[i],v,tb:d.h[i]>d.l[i]?v*(d.c[i]-d.l[i])/(d.h[i]-d.l[i]):v/2,date};});STKH[sym]={t:Date.now(),b,ced:true,src:'yahoo'};return b;}}}catch(e){}
  const [u,ce]=await Promise.all([getJ(`${D912}/historical/usa_stocks/${sym}`,25000),safe(getJ(`${D912}/historical/cedears/${sym}`,20000))]);
  if(!u||!Array.isArray(u.dates)||!u.dates.length)throw new Error('sin datos');
  const cm=new Map(),vs=[];if(Array.isArray(ce))for(const r of ce)if(r&&r.c>0){cm.set(r.date,r);vs.push(+r.v||0);}
  vs.sort((a,b)=>a-b);const vMed=vs.length?(vs[vs.length>>1]||1):1,b=[],n=u.dates.length;let pc=null;
  for(let i=Math.max(0,n-1500);i<n;i++){const date=u.dates[i],c=+u.prices[i];if(!(c>0))continue;const t=Date.parse(date+'T00:00:00Z'),r=cm.get(date);let o,hh,l,v;
    if(r){const k=c/r.c;o=r.o*k;hh=Math.max(r.h*k,c,o);l=Math.min(r.l*k,c,o);v=+r.v||vMed;}else{o=pc??c;hh=Math.max(o,c);l=Math.min(o,c);v=vMed;}
    b.push({time:t/1000,t,open:o,high:hh,low:l,close:c,v,tb:hh>l?v*(c-l)/(hh-l):v/2,date});pc=c;}
  STKH[sym]={t:Date.now(),b,ced:cm.size>30};return b;}
/* agrega o actualiza la vela del día con el precio en vivo de BYMA */
function withLive(sym,b){
  const q=STK[sym];if(!q||!b.length)return b;const day=artDay(),last=b[b.length-1],d=artNow(),wd=d.getUTCDay(),m=d.getUTCHours()*60+d.getUTCMinutes();
  if(last.date===day){const x={...last,close:q.c,high:Math.max(last.high,q.c),low:Math.min(last.low,q.c)};if(q.v>last.v){x.v=q.v;x.tb=x.high>x.low?x.v*(x.close-x.low)/(x.high-x.low):x.v/2;}return b.slice(0,-1).concat(x);}
  if(wd>=1&&wd<=5&&m>=9*60+30&&q.v>0&&last.date<day){const o=last.close,h=Math.max(o,q.c,q.h||q.c),l=Math.min(o,q.c,q.l||q.c),t=Date.parse(day+'T00:00:00Z');
    return b.concat({time:t/1000,t,open:o,high:h,low:l,close:q.c,v:q.v,tb:h>l?q.v*(q.c-l)/(h-l):q.v/2,date:day,live:true});}
  return b;}
function aggBars(b,t){if(t==='1d')return b;const out=[];let cur=null,key=null;
  for(const x of b){const k=t==='1w'?Math.floor((x.t/864e5+3)/7):x.date.slice(0,7);
    if(k!==key){key=k;cur={...x};out.push(cur);}else{cur.high=Math.max(cur.high,x.high);cur.low=Math.min(cur.low,x.low);cur.close=x.close;cur.v+=x.v;cur.tb+=x.tb;}}
  return out;}
/* velas intradiarias de acciones: la base más chica que haya (1 min y 5 min en las principales, 15 min en todas) y de ahí se agrupa.
   Las publica cada 30 min herramientas/intradia.js en la rama intradia (comprimidas); acá se les suma el precio en vivo. */
const INTRA_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/intradia/';
const STK_INTRA=new Set(['1m','5m','15m','30m','1h','2h','4h']),INTRA_MS={'1m':6e4,'5m':3e5,'15m':9e5,'30m':18e5,'1h':36e5,'2h':72e5,'4h':144e5};var STKI={};
async function gunzipJson(r){const buf=await r.arrayBuffer();if(typeof DecompressionStream==='undefined')throw new Error('este navegador no puede abrir las velas comprimidas');
  return JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text());}
async function stkIntraFile(sym){const c=STKI[sym];if(c&&Date.now()-c.t<5*6e4)return c.f;
  const r=await fetch(INTRA_URL+'c/'+encodeURIComponent(sym)+'.json.gz?t='+Math.floor(Date.now()/3e5));if(!r.ok)throw new Error('sin velas intradiarias');
  const f=await gunzipJson(r);STKI[sym]={t:Date.now(),f};return f;}
const intraBars=j=>j.t.map((t,i)=>({time:t+TZ,t:t*1000,open:j.o[i],high:j.h[i],low:j.l[i],close:j.c[i],v:j.v[i],tb:j.h[i]>j.l[i]?j.v[i]*(j.c[i]-j.l[i])/(j.h[i]-j.l[i]):j.v[i]/2}));
/* elige la base: 1 min → m1, 5 min → m5, el resto → 15 min agrupadas. Si una acción no tiene la base pedida, usa la más chica que tenga. */
async function stkIntra(sym,t){const f=await stkIntraFile(sym),want=t==='1m'?'m1':t==='5m'?'m5':'m15',k=f[want]?want:(f.m15?'m15':null);if(!k)throw new Error('sin velas intradiarias');
  return {b:intraBars(f[k]),bms:{m1:6e4,m5:3e5,m15:9e5}[k],k};}
/* suma el precio en vivo a la vela en curso de la base (mercado abierto) */
function stkIntraLive(sym,b,bms){const q=STK[sym];bms=bms||9e5;if(!q||!q.c||!b.length||!(mktOpen()||q.src24))return b;const slot=Math.floor(Date.now()/bms)*bms,last=b.at(-1);
  if(last.t>=slot){const x={...last,close:q.c,high:Math.max(last.high,q.c),low:Math.min(last.low,q.c)};return b.slice(0,-1).concat(x);}
  /* datos viejos (la tarea de velas se atrasó): antes no dibujaba nada y el gráfico quedaba en el último precio viejo aunque el
     precio real ya se hubiera movido (NVDA, 23/11). Ahora agrega UNA vela con el precio de ahora, que arranca en el último cierre
     conocido, así se ve el movimiento; las velas del medio aparecen cuando la tarea las baja. */
  if(Date.now()-last.t>6*36e5&&!mktOpen())return b;
  return b.concat({time:slot/1000+TZ,t:slot,open:last.close,high:Math.max(last.close,q.c),low:Math.min(last.close,q.c),close:q.c,v:0,tb:0});}
function aggIntra(b,t,bms){const ms=INTRA_MS[t];if(!ms||ms<=(bms||9e5))return b;const out=[];let cur=null,key=null;
  for(const x of b){const k=Math.floor(x.t/ms);if(k!==key){key=k;cur={...x,time:Math.floor(k*ms/1000)+TZ,t:k*ms};out.push(cur);}else{cur.high=Math.max(cur.high,x.high);cur.low=Math.min(cur.low,x.low);cur.close=x.close;cur.v+=x.v;cur.tb+=x.tb;}}
  return out;}
/* ---------- 📊 PLANILLA DE RSI (ACCIONES) ----------
   RSI 14 de cada acción por sector, con el precio en vivo: el RSI diario se recalcula con el precio actual (sobre el estado de Wilder
   del cierre anterior que publica herramientas/intradia.js); el de 1 h sale de las velas de 30 min (se actualiza cada 30 min).
   Colores: verde = sobreventa (RSI bajo), negro = neutral, rojo = sobrecompra (RSI alto). Página 1: las principales de cada sector. */
var RSIX={j:null,t:0,pg:0,tf:'d'};try{RSIX.tf=localStorage.getItem('cv_rsi_tf')||'d';}catch(e){}if(!['h','4h','d','w','m'].includes(RSIX.tf))RSIX.tf='d';
async function rsiLoad(){if(RSIX.j&&Date.now()-RSIX.t<5*6e4)return;if(Date.now()-(RSIX.tl||0)<3e4)return;RSIX.tl=Date.now();try{const j=await getJ(INTRA_URL+'rsi.json?t='+Math.floor(Date.now()/3e5),20000);if(j&&j.d){RSIX.j=j;RSIX.t=Date.now();}}catch(e){}}
function rsiLive(s){const r=RSIX.j&&RSIX.j.d[s];if(!r)return {};const q=STK[s],c=q&&q.c>0?q.c:r[6];let d=r[0];
  if(c&&r[1]!=null&&r[2]!=null&&r[3]){const x=c-r[3],g=(r[1]*13+Math.max(x,0))/14,l=(r[2]*13+Math.max(-x,0))/14;d=l===0?100:100-100/(1+g/l);}
  const chg=q&&q.c>0&&isFinite(q.p)?q.p:(c&&r[3]?(c/r[3]-1)*100:r[5]),X=RSIX.j.x&&RSIX.j.x[s]||[];
  /* semanal: sobre el estado de Wilder de la semana anterior, con el precio en vivo (igual que el diario) */
  let w=X[5]!=null?X[5]:null;if(c&&X[6]!=null&&X[7]!=null&&X[8]){const y=c-X[8],g=(X[6]*13+Math.max(y,0))/14,l=(X[7]*13+Math.max(-y,0))/14;w=l===0?100:100-100/(1+g/l);}
  /* mensual (noviembre 2026): igual, sobre el estado del mes anterior */
  let mo=X[9]!=null?X[9]:null;if(c&&X[10]!=null&&X[11]!=null&&X[12]){const y=c-X[12],g=(X[10]*13+Math.max(y,0))/14,l=(X[11]*13+Math.max(-y,0))/14;mo=l===0?100:100-100/(1+g/l);}
  return {d,h:X[0]!=null?X[0]:r[4],'2h':X[1],'4h':X[2],'8h':X[3],'12h':X[4],w,m:mo,chg,c};}
const RSI_TFN={h:'de 1 h',"2h":'de 2 h',"4h":'de 4 h',"8h":'de 8 h (horas de mercado)',"12h":'de 12 h (horas de mercado)',d:'diario, con el precio en vivo',w:'semanal, con el precio en vivo',m:'mensual, con el precio en vivo'};
function rsiColor(v){if(v==null||!isFinite(v))return '#1a1d24';const t=Math.max(0,Math.min(1,Math.abs(v-50)/22)),k=Math.pow(t,1.1);
  const [r,g,b]=v<50?[0,200,83]:[229,57,53];return `rgb(${Math.round(12+(r-12)*k)},${Math.round(12+(g-12)*k)},${Math.round(14+(b-14)*k)})`;}
const RSI_K=8;
/* recuadro de RSI con el mismo color que la planilla (verde = sobreventa, rojo = sobrecompra) */
function rsiBx(v,tit){if(v==null||!isFinite(v))return '';return `<span class="rsx" style="background:${rsiColor(v)}" title="${esc(tit||'RSI 14')}">RSI ${iaD(Math.round(v*10)/10)}</span>`;}
/* RSI de la planilla en cada señal: varias temporalidades con los colores de la planilla. Cripto: velas de Binance (guardadas 3 min);
   acciones: la planilla de ACCIONES (con el precio en vivo) */
var SIGRSI={};const SIGRSI_TF={c:[['15m','15m'],['1h','1h'],['4h','4h'],['1d','1d'],['1w','1s']],a:[['h','1h'],['4h','4h'],['d','1d'],['w','1s']]};
function sigRsiHTML(sym,m){const A=m==='a',T=SIGRSI_TF[A?'a':'c'];let vals;
  if(A){if(!RSIX.j){rsiLoad().then(()=>{if(mode==='a')renderSignals();});return '…';}const x=rsiLive(sym);vals=T.map(([k])=>x[k]);}
  else{const c=SIGRSI[sym];if(!c||Date.now()-c.t>18e4)sigRsiLoad(sym);if(!c)return '…';vals=T.map(([k])=>c.v[k]);}
  return T.map(([k,l],i)=>{const v=vals[i];return v==null?'':`<span class="rsx sm" style="background:${rsiColor(v)}" title="RSI 14 de ${l}">${l} ${Math.round(v)}</span>`;}).join('');}
async function sigRsiLoad(sym){const c=SIGRSI[sym]=SIGRSI[sym]||{t:0,v:{}};if(c.busy)return;c.busy=true;
  try{await Promise.all(SIGRSI_TF.c.map(async([k])=>{try{const b=await kl(sym,k,120);c.v[k]=rsiArr(b.map(x=>x.close));}catch(e){}}));c.t=Date.now();}finally{c.busy=false;}try{renderSignals();}catch(e){}}
const RSI_PILTF={'1h':'h','4h':'4h','1d':'d','1w':'w'};
function pilRsi(p,a){if(p.mk==='a'){if(!RSIX.j)rsiLoad();else{const k=RSI_PILTF[pilTfOf(p)];if(k){const v=rsiLive(p.sym)[k];if(v!=null)return [v,'RSI 14 de '+PIL_TFN[pilTfOf(p)]+' (planilla)'];}}}
  return a&&a.rsi!=null?[a.rsi,'RSI 14 de '+(a.rsiTf||'')]:[null,''];}
/* ---------- 📊 PLANILLA DE RSI · CRIPTO (noviembre 2026) ----------
   Igual que la de ACCIONES pero para las criptos principales, agrupadas por tipo, en la temporalidad que elijas (RSI 14 con la vela en curso).
   Las velas se piden solo con la planilla a la vista, de a 6 por vez, y se guardan 3 minutos. Arriba, el índice de miedo y codicia (alternative.me). */
const RSICX_G={'Mayores':['BTC','ETH','BNB','SOL','XRP','ADA','TRX','TON'],'Capa 1 y 2':['AVAX','DOT','NEAR','APT','SUI','ARB','OP','ATOM','INJ','SEI','TIA','HBAR'],
  'DeFi':['LINK','UNI','AAVE','LDO','CRV','PENDLE','JUP','ENA','ONDO','MKR'],'Memes':['DOGE','SHIB','PEPE','WIF','BONK','FLOKI','TRUMP','PUMP'],'IA y datos':['FET','RENDER','TAO','WLD','AR','GRT','VIRTUAL'],'Pagos y otros':['LTC','BCH','XLM','ETC','FIL','ALGO','XMR','ZEC']};
var RSICX={tf:'4h',d:{},busy:false,fng:null,fngT:0};try{RSICX.tf=localStorage.getItem('cv_rsicx_tf')||'4h';}catch(e){}if(!['1h','4h','8h','12h','1d','1w','1M'].includes(RSICX.tf))RSICX.tf='4h';
const rsiArr=cl=>{let g=0,l=0,o=null;for(let i=1;i<cl.length;i++){const d=cl[i]-cl[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=14){g+=u;l+=w;if(i===14){g/=14;l/=14;o=l===0?100:100-100/(1+g/l);}}else{g=(g*13+u)/14;l=(l*13+w)/14;o=l===0?100:100-100/(1+g/l);}}return o;};
async function rsiCxLoad(){const tf=RSICX.tf,D=RSICX.d[tf]=RSICX.d[tf]||{t:0,v:{}};if(RSICX.busy||Date.now()-D.t<18e4)return;const box=$('rsiCx');if(!box||box.hidden||document.hidden)return;
  const r=box.getBoundingClientRect();if(r.bottom<-200||r.top>innerHeight+600)return;RSICX.busy=true;
  try{const L=Object.values(RSICX_G).flat().map(x=>x+'USDT').filter(s=>tickers[s]);if(L.length<10)return; /* todavía no llegaron los precios: se reintenta en el próximo minuto */let q=0;
    await Promise.all(Array.from({length:6},async()=>{while(q<L.length){const s=L[q++];try{const k=await kl(s,tf,120);const cl=k.map(b=>b.close);D.v[s]=[rsiArr(cl),cl.length>1?(cl.at(-1)/cl[cl.length-2]-1)*100:null,tf==='1d'?capLast(k):0];}catch(e){RSICX.err=(s+': '+(e&&e.message||e)).slice(0,120);RSICX.nerr=(RSICX.nerr||0)+1;}}}));
    /* si fallaron muchas (conexión), se guarda lo que llegó pero se reintenta en 30 s en vez de esperar 3 min */
    D.t=Object.keys(D.v).length>=L.length*.6?Date.now():Date.now()-15e4;try{rsiAlCheck('c',tf,Object.entries(D.v).map(([s,x])=>[s,x[0]]));}catch(e){}}finally{RSICX.busy=false;}rsiCxRender();try{riskRender();}catch(_){}}
async function fngLoad(){if(Date.now()-RSICX.fngT<30*6e4)return;RSICX.fngT=Date.now();try{const j=await getJ('https://api.alternative.me/fng/?limit=31');if(j&&Array.isArray(j.data))RSICX.fng=j.data.map(x=>[+x.value,x.value_classification]);}catch(e){}rsiCxRender();try{riskRender();}catch(_){}}
const FNG_ES={'Extreme Fear':'miedo extremo','Fear':'miedo','Neutral':'neutral','Greed':'codicia','Extreme Greed':'codicia extrema'};
/* orden de la planilla: 'fijo' (por defecto, cada activo en su lugar como antes) o 'rsi' (lo más verde arriba, lo más rojo abajo) */
let RSIORD=(()=>{try{return localStorage.getItem('cv_rsi_ord')==='rsi'?'rsi':'fijo';}catch(e){return 'fijo';}})();
const rsiOrdOn=()=>RSIORD==='rsi';
document.addEventListener('click',e=>{const b=e.target.closest('[data-rsiord]');if(!b)return;RSIORD=rsiOrdOn()?'fijo':'rsi';try{localStorage.setItem('cv_rsi_ord',RSIORD);}catch(x){}RSIX.pg=0;rsiRender();});
const fpc1=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(1).replace('.',',')+'\u00a0%';
/* ======== TORMENTA (diciembre 2026) ========
   Después de la caída del 3 y 4 de diciembre (BTC −22 % en 24 h). Investigación con BTC 1 h desde 2020 (herramientas/investigacion-crash.js):
   la primera caída fuerte casi no se puede anticipar (solo 9 % de las caídas tenían "tormenta" antes), pero una vez que empezó
   la siguiente pata sí: con TORMENTA (cayó ≥5 % en 24 h o ≥10 % en 3 días, y se mueve ≥1,8 veces lo normal) la chance de otra caída de 7 % o más
   en las 24 h siguientes fue 11,5 % contra 2,2 % normal (2024-2026, datos que no se usaron para elegir); de 10 % o más: 6,2 % contra 0,6 %.
   PRECAUCIÓN (una sola de esas condiciones): 7,1 %. Las alts cayeron 10 % o más en 24 h el 13,8 % de las veces con tormenta (3,1 % normal). */
const TORM_TXT={2:{c:11.5,c10:6.2,alt:13.8},1:{c:7.1,c10:2.9,alt:8.4},0:{c:2.2,c10:.6,alt:3.1}};
var TORM={lv:0,t:0,r24:0,r72:0,vol:1,busy:0};
function tormMed(a){const w=a.filter(x=>isFinite(x)).sort((x,y)=>x-y);return w.length?w[w.length>>1]:NaN;}
function tormNivel(B){const n=B.length;if(n<760)return null;const c=B.map(x=>x.close),A=[];let a=0;for(let i=1;i<n;i++){const tr=Math.max(B[i].high-B[i].low,Math.abs(B[i].high-B[i-1].close),Math.abs(B[i].low-B[i-1].close));a=i<=14?a+tr/14:(a*13+tr)/14;A[i]=i>=14?a:NaN;}
  const i=n-1,med=tormMed(A.slice(i-720,i)),vol=A[i]/med,r24=c[i]/c[i-24]-1,r72=c[i]/c[i-72]-1,d1=r24<=-.05,d3=r72<=-.10,v=vol>=1.8;
  return {lv:(d1&&v)||(d3&&v)||(d1&&d3)?2:d1||d3||v?1:0,r24,r72,vol};}
async function tormCalc(){if(TORM.busy)return;TORM.busy=1;try{const B=await kl('BTCUSDT','1h',800),r=tormNivel(B);if(r){Object.assign(TORM,r,{t:Date.now()});if(r.lv===2&&!TORM.aviso2)tormNotif();TORM.aviso2=r.lv===2;}}catch(e){}TORM.busy=0;tormRender();try{if(typeof pilRender==='function')pilRender();}catch(_){}}
function tormNotif(){try{const k='cv_torm_n',l=+(localStorage.getItem(k)||0);if(Date.now()-l<12*36e5)return;localStorage.setItem(k,Date.now());if(typeof notify==='function')notify('🌪️ Tormenta en cripto',`BTC ${fpc1(TORM.r24*100)} en 24 h y se mueve ${TORM.vol.toFixed(1).replace('.',',')} veces más que lo normal. Riesgo alto de otra caída fuerte: bajá apalancamiento.`);}catch(e){}}
function tormRender(){const el=$('tormBar');if(!el)return;const lv=TORM.lv,T=TORM_TXT[lv];let off=0;try{off=+(localStorage.getItem('cv_torm_off'+lv)||0);}catch(_){}
  if(!lv||Date.now()-off<6*36e5){el.hidden=true;return;}el.hidden=false;el.className='torm torm'+lv;
  const det=`BTC ${fpc1(TORM.r24*100)} en 24 h · ${fpc1(TORM.r72*100)} en 3 días · se mueve ${TORM.vol.toFixed(1).replace('.',',')} veces lo normal`;
  el.innerHTML=`<b>${lv===2?'🌪️ TORMENTA en cripto':'⚠️ Precaución en cripto'}</b><span>${det}</span><span>${lv===2?`Con esto, BTC cayó otro 7 % o más en las 24 h siguientes ${T.c.toLocaleString('es-AR')} % de las veces (normal ${TORM_TXT[0].c.toLocaleString('es-AR')} %) y las alts 10 % o más ${T.alt.toLocaleString('es-AR')} % (normal ${TORM_TXT[0].alt.toLocaleString('es-AR')} %).`:`Chance de otra caída de 7 % en 24 h: ${T.c.toLocaleString('es-AR')} % (normal ${TORM_TXT[0].c.toLocaleString('es-AR')} %).`} ${lv===2?'Bajá el apalancamiento, no compres con todo y usá stop. Las señales LONG de los bots salen marcadas.':'Cuidá el apalancamiento.'}</span><button type="button" class="torm-x" aria-label="Ocultar por 6 horas" title="Ocultar por 6 horas">✕</button>`;
  el.querySelector('.torm-x').onclick=()=>{try{localStorage.setItem('cv_torm_off'+lv,Date.now());}catch(_){}tormRender();};}
setTimeout(tormCalc,2500);setInterval(tormCalc,5*6e4);

/* PRUEBA DE ESTRÉS en Pilotear: qué pasaría con tu operación si se repite la peor caída (o suba, si estás en SHORT) de 24 h del último mes de esa misma moneda */
var PSTR={};
async function pilStressLoad(p){const k=p.sym+(p.mk==='a'?'a':'c'),o=PSTR[k];if(o&&(o.busy||Date.now()-o.t<36e5))return;PSTR[k]={busy:1,t:Date.now()};
  try{const a=p.mk==='a',B=a?await pilKl(p.sym,'1d','a',260):await kl(p.sym,'1h',720),w=a?1:24;let dn=0,up=0;
    for(let i=w;i<B.length;i++){let hi=-Infinity,lo=Infinity;for(let j=i-w;j<i;j++){hi=Math.max(hi,a?B[j].close:B[j].high);lo=Math.min(lo,a?B[j].close:B[j].low);}dn=Math.min(dn,B[i].low/hi-1);up=Math.max(up,B[i].high/lo-1);}
    PSTR[k]={t:Date.now(),dn,up,per:a?'1 día del último año':'24 h del último mes'};}catch(e){PSTR[k]={t:Date.now()-3e6};}try{pilRender();}catch(_){}}
function pilStressHTML(p,a){if(!a||!a.c)return '';const k=p.sym+(p.mk==='a'?'a':'c'),o=PSTR[k];if(!o||o.dn==null){pilStressLoad(p);return '';}
  const d=p.dir,mv=d>0?o.dn:o.up,px=a.c*(1+mv),avg=pilAvg(p),liq=a.liq,liqd=isFinite(liq)&&(d>0?px<=liq:px>=liq),res=d*(px/avg-1)*p.lev*100,nm=p.sym.replace('USDT','');
  const torm=p.mk!=='a'&&d>0&&TORM.lv===2?`<div class="pil-st r">🌪️ <b>Tormenta en cripto:</b> la chance de otra caída fuerte en las próximas 24 h es unas 5 veces más alta que lo normal. Si estás muy apalancado, considerá bajar el riesgo.</div>`:'';
  return torm+`<div class="pil-st${liqd?' r':res<-50?' y':''}">🧪 <b>Prueba de estrés:</b> si se repite la peor ${d>0?'caída':'suba'} de ${o.per} de ${nm} (${fpc1(mv*100)}), el precio iría a ${fp(px)} y ${liqd?'<b>te liquidaría</b>':`quedarías en ${fpc1(res)} del margen`}.${liqd&&p.lev>1?` Para aguantarla necesitarías apalancamiento × ${Math.max(1,Math.floor(.9/Math.abs(mv)))} o menos (o más margen).`:''}</div>`;}

/* PLANILLA DE RIESGO · cripto */
var RISK={t:0,d:{},busy:0};
async function riskLoad(){if(RISK.busy||Date.now()-RISK.t<10*6e4)return;RISK.busy=1;const L=[...new Set(Object.values(RSICX_G).flat())].map(x=>x+'USDT');
  for(let i=0;i<L.length;i+=6){await Promise.all(L.slice(i,i+6).map(async s=>{try{const B=await kl(s,'4h',200);if(B.length<120)return;const c=B.map(x=>x.close),n=B.length,A=[];let a=0;
      for(let k=1;k<n;k++){const tr=Math.max(B[k].high-B[k].low,Math.abs(B[k].high-B[k-1].close),Math.abs(B[k].low-B[k-1].close));a=k<=14?a+tr/14:(a*13+tr)/14;A[k]=k>=14?a:NaN;}
      let w=0;for(let k=6;k<n;k++){const hi=Math.max(...B.slice(k-6,k).map(x=>x.high));w=Math.min(w,B[k].low/hi-1);}
      const vol=A[n-1]/tormMed(A.slice(n-181,n-1)),r24=c[n-1]/c[n-7]-1,r72=c[n-1]/c[n-19]-1,lv=((r24<=-.05||r72<=-.10)&&vol>=1.8)||(r24<=-.05&&r72<=-.10)?2:r24<=-.05||r72<=-.10||vol>=1.8?1:0;
      RISK.d[s]={r24,r72,vol,w,lv};}catch(e){}}));if(seen('riskBox'))riskRender();}
  RISK.t=Date.now();RISK.busy=0;riskRender();}
function riskRender(){const box=$('riskBox');if(!box)return;box.hidden=!(mode==='medio'||mode==='tx'||mode==='x'||mode==='p'||mode==='ia');if(box.hidden)return;
  const E=Object.entries(RISK.d);if(!E.length){$('riskBody').innerHTML='<div class="mut">Cargando…</div>';riskLoad();return;}
  E.sort((a,b)=>b[1].lv-a[1].lv||a[1].r24-b[1].r24);const nT=E.filter(x=>x[1].lv===2).length,nP=E.filter(x=>x[1].lv===1).length;
  $('riskSub').textContent=`${nT} en tormenta · ${nP} en precaución · de ${E.length}`;
  const cl=v=>v<=-.05?'dn':v>=.05?'up':'';
  $('riskBody').innerHTML=`<div class="risk-t"><div class="risk-h"><span>Moneda</span><span>24 h</span><span>3 días</span><span>Volat.</span><span>Peor 24 h (mes)</span><span>Estado</span></div>${E.map(([s,o])=>`<button type="button" class="risk-r" data-risk="${s}"><b>${s.replace('USDT','')}</b><span class="${cl(o.r24)}">${fpc1(o.r24*100)}</span><span class="${cl(o.r72/2)}">${fpc1(o.r72*100)}</span><span class="${o.vol>=1.8?'dn':''}">× ${o.vol.toFixed(1).replace('.',',')}</span><span class="dn">${fpc1(o.w*100)}</span><span class="risk-l l${o.lv}">${o.lv===2?'🌪️ Tormenta':o.lv===1?'⚠️ Precaución':'Normal'}</span></button>`).join('')}</div>`;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-risk]');if(!b)return;try{if(mode==='a'||mode==='ia')applyMode('medio');select(b.dataset.risk);window.scrollTo({top:0,behavior:'smooth'});}catch(_){}});
setTimeout(()=>{riskRender();},4000);setInterval(()=>{if(seen('riskBox')){RISK.t=0;riskLoad();}},15*6e4);
function rsiCxRender(){document.querySelectorAll('[data-rsiord]').forEach(b=>b.classList.toggle('on',rsiOrdOn()));const box=$('rsiCx');if(!box)return;box.hidden=!(mode==='medio'||mode==='tx'||mode==='x'||mode==='p');if(box.hidden)return;
  box.querySelectorAll('[data-rsicx]').forEach(b=>b.classList.toggle('on',b.dataset.rsicx===RSICX.tf));
  const F=RSICX.fng;if(F&&F.length){const [v,c]=F[0],w=F[7]?F[7][0]:null;$('fngBox').innerHTML=`<span title="Índice de miedo y codicia del mercado cripto (alternative.me): 0 = miedo extremo, 100 = codicia extrema. Hace una semana: ${w??'—'}" style="background:${rsiColor(100-v)}">😱 Miedo y codicia <b>${v}</b> · ${FNG_ES[c]||c}${w!=null?` <small>(hace 7 días ${w})</small>`:''}</span>`;}
  const D=RSICX.d[RSICX.tf];if(!D||!D.t){$('rsiCxBody').innerHTML='<div class="mut">Cargando…</div>';rsiCxLoad();fngLoad();return;}
  if(!Object.keys(D.v).length){$('rsiCxBody').innerHTML='<div class="mut">Cargando los RSI…</div>';setTimeout(rsiCxLoad,1500);return;}
  const blocks=Object.entries(RSICX_G).map(([n,L])=>[n,L.map(x=>x+'USDT').filter(s=>D.v[s]).sort((a,b)=>rsiOrdOn()?rsiPri(D.v[a][0])-rsiPri(D.v[b][0]):0)]).sort((a,b)=>rsiOrdOn()?rsiPri(a[1][0]&&D.v[a[1][0]][0])-rsiPri(b[1][0]&&D.v[b[1][0]][0]):0).map(([n,L])=>{const rows=L.map(s=>{const [v,ch]=D.v[s],p=tickers[s]?.p;
      const cp=D.v[s][2];return `<tr data-rsics="${s}" title="Abrir ${s.replace('USDT','')} en el gráfico"><td>${s.replace('USDT','')}${cp?` <span class="cap-b${cp===1?' o':''}" title="${cp===2?'Capitulación en la vela diaria: en las pruebas, 73 % de las veces rebotó':'Capitulación formándose en la vela de hoy (se confirma al cierre)'}">🟩</span>`:''}</td><td style="background:${rsiColor(v)}">${v==null?'—':iaD(Math.round(v*10)/10)}</td><td class="${(p??0)>=0?'up':'dn'}">${p==null?'—':(p>=0?'▲ ':'▼ ')+iaD(Math.abs(Math.round(p*100)/100))+' %'}</td></tr>`;}).join('');
    if(!rows)return '';const ps=L.map(x=>tickers[x]?.p).filter(v=>v!=null&&isFinite(v)),avg=ps.length?ps.reduce((a,b)=>a+b,0)/ps.length:null;
    return `<div class="rsi-b"><div class="rsi-bh"><b>${esc(n)}</b>${avg!=null?`<span class="${avg>=0?'up':'dn'}">${avg>=0?'▲':'▼'} ${iaD(Math.abs(Math.round(avg*100)/100))} %</span>`:''}</div><table><tr><th></th><th>RSI</th><th>24 h</th></tr>${rows}</table></div>`;}).join('');
  if(RSICX.tf==='1d'&&!CAPV)capVivo().then(v=>{if(v)rsiCxRender();try{riskRender();}catch(_){}});
  const caps=RSICX.tf==='1d'?Object.entries(D.v).filter(([,x])=>x[2]).sort((a,b)=>b[1][2]-a[1][2]):[];
  $('rsiCxBody').innerHTML=(caps.length?`<div class="cap-hoy">🟩 <b>Capitulación</b> (73 % en las pruebas, sin comisiones y quizás inflado · ${capVivoTxt()}): ${caps.map(([s,x])=>`<a data-rsics="${s}">${s.replace('USDT','')}${x[2]===1?' <small>(formándose)</small>':''}</a>`).join(' · ')}</div>`:'')+`<div class="rsi-g">${blocks}</div><div class="rsi-leg"><span>Sobreventa</span><i></i><span>Sobrecompra</span><small>RSI 14 de ${({'1h':'1 h','4h':'4 h','8h':'8 h','12h':'12 h','1d':'1 día','1w':'1 semana','1M':'1 mes'})[RSICX.tf]} con la vela en curso · actualizado ${new Date(D.t).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})} · tocá una moneda para verla en el gráfico</small></div>`;}
document.addEventListener('click',e=>{const r=e.target.closest('[data-rsics]');if(r){if(mode==='a')applyMode('medio');select(r.dataset.rsics);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});return;}
  const t=e.target.closest('[data-rsicx]');if(t){RSICX.tf=t.dataset.rsicx;try{localStorage.setItem('cv_rsicx_tf',RSICX.tf);}catch(_){}rsiCxRender();try{riskRender();}catch(_){}rsiCxLoad();}});
setInterval(()=>{if(mode!=='a'){rsiCxRender();try{riskRender();}catch(_){}rsiCxLoad();fngLoad();}},6e4);setTimeout(()=>{rsiCxRender();try{riskRender();}catch(_){}rsiCxLoad();fngLoad();},6000);window.addEventListener('scroll',()=>{if(mode!=='a'&&!RSICX.busy)rsiCxLoad();},{passive:true});
/* 🔔 aviso de planilla: te avisa cuando una acción o cripto de la planilla baja a RSI 25 o menos en la temporalidad que estás mirando */
var RSIAL={c:false,a:false,seen:{}};try{Object.assign(RSIAL,JSON.parse(localStorage.getItem('cv_rsial')||'{}'));}catch(e){}
const rsiAlSave=()=>{try{localStorage.setItem('cv_rsial',JSON.stringify({c:RSIAL.c,a:RSIAL.a}));}catch(e){}};
function rsiAlPaint(){document.querySelectorAll('[data-rsial]').forEach(b=>{const on=RSIAL[b.dataset.rsial];b.classList.toggle('on',on);b.textContent=on?'🔔 Aviso RSI ≤ 25: activado':'🔕 Avisarme con RSI ≤ 25';});}
function rsiAlCheck(k,tf,vals){if(!RSIAL[k])return;const key=k+tf,S=RSIAL.seen[key]=RSIAL.seen[key]||{};const now=Date.now(),tfn={'15m':'15 min','1h':'1 h','4h':'4 h','1d':'1 día','1w':'1 semana',h:'1 h','2h':'2 h','8h':'8 h','12h':'12 h',d:'1 día',w:'1 semana',m:'1 mes','1M':'1 mes'}[tf]||tf;
  for(const [s,v] of vals){if(v==null)continue;if(v<=25){if(!S[s]||now-S[s]>12*36e5){if(S[s]!==undefined||RSIAL.armed&&RSIAL.armed[key])try{notify(`📊 Planilla de RSI · ${s.replace('USDT','')} en ${v.toFixed(1)}`,`RSI 14 de ${tfn} en zona de sobreventa (25 o menos). Revisalo antes de entrar: no es una señal.`,'rsial-'+key+s,{sym:s,tf:k==='a'?'1d':tf,m:k==='a'?'a':'medio'});}catch(e){}S[s]=now;}}else if(v>30)delete S[s];}
  RSIAL.armed=RSIAL.armed||{};RSIAL.armed[key]=true;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-rsial]');if(!b)return;const k=b.dataset.rsial;RSIAL[k]=!RSIAL[k];RSIAL.seen={};RSIAL.armed={};rsiAlSave();rsiAlPaint();if(RSIAL[k]&&typeof ntfAny==='function'&&!ntfAny()&&typeof askNotif==='function')askNotif();});
setTimeout(rsiAlPaint,3000);
/* noviembre 2026: orden de la planilla por oportunidad. Primero los más verdes (RSI ≤ 30, del más bajo), después los más rojos (≥ 65, del más alto),
   después 30–40, después 60–65 y al final los neutrales (40–60). La página 1 junta lo mejor de cada sector y las últimas quedan con los neutrales. */
const rsiPri=v=>v==null||!isFinite(v)?1e3:v<=30?v:v>=65?100+(100-v):v<=40?200+v:v>=60?300+(100-v):400+(10-Math.abs(v-50));
function rsiRender(){try{rsiCxRender();try{riskRender();}catch(_){}}catch(e){}const box=$('rsiBox');if(!box)return;box.hidden=mode!=='a';if(mode!=='a')return;const el=$('rsiBody');
  if(!RSIX.j){el.innerHTML='<div class="mut">Cargando la planilla… (se arma en GitHub cada 30 min con el mercado abierto)</div>';rsiLoad().then(()=>{if(RSIX.j)rsiRender();});return;}
  const S=Object.entries(RSIX.j.sectores).map(([n,L])=>[n,L.filter(s=>RSIX.j.d[s]).map(s=>[s,rsiPri(rsiLive(s)[RSIX.tf])]).sort((a,b)=>rsiOrdOn()?a[1]-b[1]:0).map(x=>x[0])]).filter(([,L])=>L.length);
  try{rsiAlCheck('a',RSIX.tf,[...new Set(S.flatMap(([,L])=>L))].map(s=>[s,rsiLive(s)[RSIX.tf]]));}catch(e){}
  const pages=Math.max(1,...S.map(([,L])=>1+Math.ceil(Math.max(0,L.length-RSI_K)/RSI_K)));RSIX.pg=Math.min(RSIX.pg,pages-1);const p=RSIX.pg;
  const blocks=S.map(([n,L])=>[n,L,rsiPri(rsiLive(L[p*RSI_K]||'')[RSIX.tf])]).filter(([,L])=>L.length>p*RSI_K).sort((a,b)=>rsiOrdOn()?a[2]-b[2]:0).map(([n,L])=>{const sl=L.slice(p*RSI_K,(p+1)*RSI_K);if(!sl.length)return '';const rows=sl.map(s=>{const x=rsiLive(s),v=x[RSIX.tf];
      return `<tr data-rsis="${s}" title="Abrir ${s} en el gráfico"><td>${s}</td><td style="background:${rsiColor(v)}">${v==null?'—':iaD(Math.round(v*10)/10)}</td><td class="${x.chg>=0?'up':'dn'}">${x.chg==null?'—':(x.chg>=0?'▲ ':'▼ ')+iaD(Math.abs(Math.round(x.chg*100)/100))+' %'}</td></tr>`;}).join('');
    const all=L.map(s=>rsiLive(s).chg).filter(v=>v!=null&&isFinite(v)),avg=all.length?all.reduce((a,b)=>a+b,0)/all.length:null;
    return `<div class="rsi-b"><div class="rsi-bh"><b>${esc(n)}</b>${avg!=null?`<span class="${avg>=0?'up':'dn'}">${avg>=0?'▲':'▼'} ${iaD(Math.abs(Math.round(avg*100)/100))} %</span>`:''}</div><table><tr><th></th><th>RSI</th><th>%</th></tr>${rows}</table></div>`;}).join('');
  const up=new Date(RSIX.j.upd);
  $('rsiPg').textContent=`${p===0?'Mejores':p===pages-1?'Neutrales':'Página '+(p+1)} · ${p+1} de ${pages}`;$('rsiPrev').disabled=p===0;$('rsiNext').disabled=p>=pages-1;
  el.innerHTML=`<div class="rsi-g">${blocks}</div><div class="rsi-leg"><span>Sobreventa</span><i></i><span>Sobrecompra</span><small>RSI ${RSI_TFN[RSIX.tf]||''}${/h$/.test(RSIX.tf)?' (velas de 15 min agrupadas, se actualiza cada 30 min)':''} · actualizado ${up.toLocaleString('es-AR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})} · tocá una acción para verla en el gráfico</small></div>`;
  box.querySelectorAll('[data-rsitf]').forEach(b=>b.classList.toggle('on',b.dataset.rsitf===RSIX.tf));}
document.addEventListener('click',e=>{const r=e.target.closest('[data-rsis]');if(r){select(r.dataset.rsis);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});return;}
  const t=e.target.closest('[data-rsitf]');if(t){RSIX.tf=t.dataset.rsitf;try{localStorage.setItem('cv_rsi_tf',RSIX.tf);}catch(_){}rsiRender();return;}
  if(e.target.closest('#rsiPrev')){RSIX.pg=Math.max(0,RSIX.pg-1);rsiRender();}else if(e.target.closest('#rsiNext')){RSIX.pg++;rsiRender();}});
setInterval(()=>{if(mode==='a'){rsiLoad().then(rsiRender);}},6e4);
/* ---------- botón "hay una actualización": aparece cuando se publica una versión nueva de la página ----------
   Compara el tamaño de la página que tenés abierta con la que está publicada ahora (o, si no se puede saber, con la del primer chequeo). */
/* 19/11/2026: este chequeo comparaba el TAMAÑO de la página; con la apertura instantánea (copia guardada) los tamaños ya no
   coincidían y el botón volvía a salir a los 2 segundos de actualizar. Ahora lo hace el service worker comparando el contenido
   (sw.js): acá solo se le pide que revise cada 3 minutos y al volver a la pestaña. */
const appVerCheck=()=>{try{const c=navigator.serviceWorker&&navigator.serviceWorker.controller;if(c)c.postMessage({type:'revisar'});}catch(e){}};
setTimeout(appVerCheck,8000);setInterval(appVerCheck,3*6e4);document.addEventListener('visibilitychange',()=>{if(!document.hidden)appVerCheck();});
let stkLoadId=0;
async function loadChartStk(){CHUSER=false;
  const id=++stkLoadId;$('loading').textContent='Cargando…';$('loading').style.display='flex';
  setNames();renderChips();
  if(klineWs){klineWs.onclose=null;klineWs.close();klineWs=null;}
  clearInterval(futTimer);closeLiqWs();FUT={none:true};LIQ=null;ruler=null;noMore=true;
  const sym=symbol,t=tf;
  try{const ba=isBA(sym),intra=STK_INTRA.has(t)&&!ba,I=intra?await stkIntra(sym,t):null,b=intra?I.b:await stkHist(sym);if(id!==stkLoadId||sym!==symbol||t!==tf)return;
    if(ba&&STK_INTRA.has(t))setTimeout(()=>{const n=$('loading');if(n){n.textContent=`${sym.replace('.BA','')}: BYMA solo publica velas diarias; se muestran las de 1 día`;n.style.display='flex';setTimeout(()=>n.style.display='none',3500);}},50);
    if(intra){STKI[sym].cur=I;if((t==='1m'&&I.k!=='m1')||(t==='5m'&&I.k!=='m5'))setTimeout(()=>{const n=$('loading');if(n){n.textContent=`${sym}: velas de ${t} solo en las principales; se muestran las de 15 min`;n.style.display='flex';setTimeout(()=>n.style.display='none',3500);}},50);}
    candles=intra?aggIntra(stkIntraLive(sym,b,I.bms),t,I.bms):aggBars(withLive(sym,b),isBA(sym)&&STK_INTRA.has(t)?'1d':t);if(candles.length)setPrecision(candles.at(-1).close);
    series.setData(candles);volume.setData(candles.map(volBar));stkLiqCompute();calcInd(true);fitView();chartKicks();restoreLines();setTimeout(()=>niRender(true),400);
    const q=STK[sym],lb=b.at(-1);if(q&&lb&&(lb.date===artDay()||!mktOpen())&&Math.abs(lb.close/q.c-1)<.02){q.h=Math.max(lb.date===artDay()?q.h||0:0,lb.high);q.l=Math.min(lb.date===artDay()?q.l||Infinity:Infinity,lb.low);}updateTop();
  }catch(e){if(id===stkLoadId)$('loading').textContent='No se pudo cargar el historial de '+sym;return;}
  $('loading').style.display='none';
  loadStkOptions(sym);loadCoNews(sym);if(!STKH.SPY)safe(stkHist('SPY'));
}
function stkLiveBar(){if(mode!=='a'||!candles.length)return;const intra=STK_INTRA.has(tf);if(intra?!(STKI[symbol]&&STKI[symbol].cur):!STKH[symbol])return;
  const I=intra?STKI[symbol].cur:null,b=intra?aggIntra(stkIntraLive(symbol,I.b,I.bms),tf,I.bms):aggBars(withLive(symbol,STKH[symbol].b),tf),last=b.at(-1),cl=candles.at(-1);
  if(b.length===candles.length&&last.time===cl.time){candles[candles.length-1]=last;series.update(last);volume.update(volBar(last));calcInd(false);}
  else if(b.length===candles.length+1&&last.time>cl.time){candles.push(last);series.update(last);volume.update(volBar(last));stkLiqCompute();calcInd(false);}}
/* zonas de liquidez para acciones (mismo modelo que el mapa de cripto, adaptado):
   en cada vela se abren posiciones compradoras y vendedoras (según dónde cerró la vela) y sus stops quedan
   a 1, 1,6 y 2,5 ATR; también se suman los stops debajo de mínimos y encima de máximos de swing.
   Cuando el precio pasa por un nivel, esos stops se ejecutan y la zona desaparece. */
function stkLiqCompute(){
  const n=candles.length;if(n<40){LIQ=null;return;}
  const ATR=wilder(trArr(),14),atr=ATR[n-1]||candles[n-1].close*.02,c=candles[n-1].close,step=atr*.25,B=new Map();
  const minA=Array(n+1).fill(Infinity),maxA=Array(n+1).fill(-Infinity);
  for(let i=n-1;i>=0;i--){minA[i]=Math.min(minA[i+1],candles[i].low);maxA[i]=Math.max(maxA[i+1],candles[i].high);}
  const put=(side,p,w,i)=>{const k=side+Math.round(p/step);let o=B.get(k);if(!o){o={side,p:Math.round(p/step)*step,w:0,i};B.set(k,o);}o.w+=w;o.i=Math.min(o.i,i);};
  for(let i=Math.max(15,n-250);i<n;i++){const b=candles[i],a=ATR[i]||atr,rec=Math.exp(-(n-1-i)/120),tb=b.tb??b.v/2,buy=tb*b.close*rec,sell=(b.v-tb)*b.close*rec;
    for(const [k,w] of [[1,.4],[1.6,.35],[2.5,.25]]){const ls=b.close-k*a,ss=b.close+k*a;if(minA[i+1]>ls)put('L',ls,buy*w,i);if(maxA[i+1]<ss)put('S',ss,sell*w,i);}
    if(i>=3&&i<n-3){let H=true,Lo=true;for(let j=i-3;j<=i+3;j++){if(j===i)continue;if(candles[j].high>=b.high)H=false;if(candles[j].low<=b.low)Lo=false;}
      if(H&&maxA[i+1]<b.high+.15*a)put('S',b.high+.15*a,b.v*b.close*rec,i);
      if(Lo&&minA[i+1]>b.low-.15*a)put('L',b.low-.15*a,b.v*b.close*rec,i);}}
  const bins=[...B.values()].filter(z=>Math.abs(z.p/c-1)<.3&&(z.side==='L'?z.p<c:z.p>c));
  const peaks=sd=>{const L=bins.filter(z=>z.side===sd).sort((x,y)=>y.w-x.w),out=[];for(const z of L){if(out.every(o=>Math.abs(o.p-z.p)>=atr))out.push(z);if(out.length>=4)break;}return out;};
  const longs=peaks('L'),shorts=peaks('S'),wL=bins.filter(z=>z.side==='L').reduce((x,z)=>x+z.w,0),wS=bins.filter(z=>z.side==='S').reduce((x,z)=>x+z.w,0);
  LIQ={stk:true,atr,step,zones:bins,peaks:[...longs,...shorts],cl:{wL,wS,tL:wL,tS:wS,longs:longs.map(z=>({p:z.p,usd:z.w})),shorts:shorts.map(z=>({p:z.p,usd:z.w}))}};
}
function drawStkLiq(ctx,o){if(!LIQ||!LIQ.stk)return;const {paneW,X,Y}=o,h=LIQ.step/2,max=Math.max(1,...LIQ.zones.map(z=>z.w));
  for(const z of LIQ.zones){const y1=Y(z.p+h),y2=Y(z.p-h);if(y1==null||y2==null)continue;const x0=X(z.i),xs=x0==null?0:Math.max(0,x0),r=z.w/max;if(r<.04)continue;
    ctx.fillStyle=liqCol(z.side,Math.sqrt(r),false,1);ctx.fillRect(xs,Math.min(y1,y2),Math.max(0,paneW-xs),Math.max(1,Math.abs(y2-y1)));}
  ctx.font='600 10px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='right';
  for(const sd of ['L','S']){const z=LIQ.peaks.find(x=>x.side===sd);if(!z)continue;const y=Y(z.p);if(y==null)continue;const t=sd==='L'?'Zona de liquidez longs':'Zona de liquidez shorts',tw=ctx.measureText(t).width;
    ctx.fillStyle='rgba(15,17,21,.75)';ctx.fillRect(paneW-tw-14,y-8,tw+8,16);ctx.fillStyle=sd==='L'?'#69f0ae':'#ff8a80';ctx.fillText(t,paneW-10,y);}
  if(STKOPT&&STKOPT.sym===symbol)for(const w of STKOPT.walls){const y=Y(w.p);if(y==null)continue;const top=STKOPT.walls.filter(x=>x.type===w.type).every(x=>x.oi<=w.oi);
    ctx.strokeStyle=w.type==='call'?'#ff9f43':'#4dd0e1';ctx.lineWidth=1.5;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(paneW,y);ctx.stroke();ctx.setLineDash([]);
    if(top){ctx.fillStyle=ctx.strokeStyle;ctx.textAlign='left';ctx.fillText(w.type==='call'?'Muro de calls':'Muro de puts',6,y-8);}}
}
/* opciones de EE. UU.: muros de interés abierto pasados a pesos con el precio del CEDEAR o de la acción */
async function usQuotes(){if(USQ&&Date.now()-USQt<10*6e4)return USQ;const [u,a]=await Promise.all([safe(getJ(D912+'/live/usa_stocks',25000)),safe(getJ(D912+'/live/usa_adrs',20000))]);
  USQ={};for(const x of [...(u||[]),...(a||[])])if(x.c>0)USQ[x.symbol]=+x.c;USQt=Date.now();return USQ;}
async function loadStkOptions(sym){
  const q=STK[sym];if(!q)return;const us=q.kind==='US'||q.kind==='CED'?sym:ADR[sym];if(!us){STKOPT={sym,none:true,walls:[]};renderLegend();return;}
  try{const U=await usQuotes(),up=U[us];if(!up){STKOPT={sym,none:true,walls:[]};renderLegend();return;}
    let ch=OPTC[us];if(!ch||Date.now()-ch.t>36e5){const [d,iv]=await Promise.all([getJ(`${D912}/eod/option_chain/${us}`,30000),safe(getJ(`${D912}/eod/volatilities/${us}`,15000))]);ch=OPTC[us]={t:Date.now(),d,iv};}
    if(sym!==symbol||mode!=='a')return;
    const today=artDay(),lim=new Date(Date.now()+45*864e5).toISOString().slice(0,10);
    const exps=[...new Set(ch.d.map(x=>x.opex))].filter(e=>e>=today).sort().filter((e,i)=>i===0||(i<3&&e<=lim));
    const byK={};let P=0,Cc=0;
    for(const x of ch.d){if(!exps.includes(x.opex))continue;const oi=+x.oi||0;if(!oi)continue;const o=byK[x.k]||(byK[x.k]={k:+x.k,put:0,call:0});o[x.type]+=oi;if(x.type==='put')P+=oi;else Cc+=oi;}
    const ratio=q.c/up,ks=Object.values(byK);
    const calls=ks.filter(o=>o.k>up).sort((a,b)=>b.call-a.call).slice(0,2),puts=ks.filter(o=>o.k<up).sort((a,b)=>b.put-a.put).slice(0,2);
    const walls=[...calls.map(o=>({type:'call',k:o.k,p:o.k*ratio,oi:o.call})),...puts.map(o=>({type:'put',k:o.k,p:o.k*ratio,oi:o.put}))].filter(w=>w.oi>0);
    const iv=ch.iv&&ch.iv.iv_s_term!=null?{v:+ch.iv.iv_s_term,p:+ch.iv.iv_s_term_percentile}:null;
    STKOPT={sym,us,up,ratio,pc:Cc?P/Cc:null,P,C:Cc,walls,exp:exps,iv};renderLegend();
  }catch(e){}}
/* noticias de la empresa */
async function loadCoNews(sym){if(NEWS_CO.sym===sym&&Date.now()-NEWS_CO.t<20*6e4)return;const q=STK[sym];
  const qs=q&&q.kind!=='AR'?`${sym} stock`:`"${CO_NAME[sym]||sym}" Argentina`;
  try{const url='https://news.google.com/rss/search?q='+encodeURIComponent(qs+' when:3d')+'&hl=en-US&gl=US&ceid=US:en';
    const j=await getJ('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(url),10000),items=[];
    for(const it of (j.items||[])){let title=(it.title||'').trim();const m=title.match(/^(.*) - ([^-]{2,40})$/);if(m)title=m[1];const t=Date.parse(String(it.pubDate||'').replace(' ','T')+'Z');if(!title||isNaN(t))continue;items.push({title,t,...scoreNews(title)});}
    if(symbol===sym){NEWS_CO={sym,items,t:Date.now()};renderLegend();}}catch(e){}}
/* factores del termómetro para acciones */
function stkPeers(kind){const P=Object.values(STK).filter(x=>x.kind===kind&&x.q>0);return {up:P.filter(x=>x.p>.3).length,dn:P.filter(x=>x.p<-.3).length};}
function coNewsFactor(sym){if(NEWS_CO.sym!==sym||!NEWS_CO.items.length)return null;let sw=0,ss=0,pos=0,neg=0;const now=Date.now();
  for(const n of NEWS_CO.items){const age=(now-n.t)/36e5;if(age>72||age<-1)continue;const w=Math.exp(-Math.max(0,age)/24);sw+=w;ss+=w*n.sent;if(n.sent>0)pos++;else if(n.sent<0)neg++;}
  return sw>0?{s:clamp(ss/sw*1.5),txt:`${pos} positivas · ${neg} negativas`}:null;}
function stkFactors(){const out=[],q=STK[symbol];if(!q||candles.length<25)return out;
  const add=(k,name,w,s,txt)=>out.push({k,name,w,s:clamp(s),txt,mk:true});
  const {up,dn}=stkPeers(q.kind);if(up+dn>5)add('breadth',q.kind==='US'?'Amplitud de las acciones de NYSE':q.kind==='CED'?'Amplitud de los CEDEARs':'Amplitud del panel de BYMA',1,(up-dn)/(up+dn)*1.5,`${up} suben · ${dn} bajan hoy`);
  const i=candles.length-1,b=candles[i];let sv=0;for(let j=i-20;j<i;j++)sv+=candles[j].v;const vr=b.v/((sv/20)||1);
  add('rvol','Volumen relativo',.75,Math.sign(b.close-b.open)*Math.min(1,Math.max(0,vr-1)),`${vr.toFixed(2)}× el promedio de 20 velas`);
  if(q.kind!=='AR'&&tf==='1d'&&symbol!=='SPY'&&STKH.SPY){const sb=STKH.SPY.b,n=20;if(sb.length>n&&i>n){const r1=b.close/candles[i-n].close-1,r2=sb.at(-1).close/sb.at(-1-n).close-1;
    add('rs','Fuerza relativa vs S&P 500',1,(r1-r2)/.06,`${fpct(r1*100)} vs ${fpct(r2*100)} en 20 ruedas`);}}
  if(STKOPT&&STKOPT.sym===symbol&&STKOPT.pc!=null)add('pc','Opciones put/call (contrario)',.75,(STKOPT.pc-.9)/.6,`put/call ${STKOPT.pc.toFixed(2)} en ${STKOPT.us}`);
  const cn=coNewsFactor(symbol);if(cn)add('conews','Noticias de la empresa (72 h)',1,cn.s,cn.txt);
  return out;}
function renderStkMarket(){const el=$('market'),q=STK[symbol];if(!q){el.innerHTML='<div class="mut">Cargando datos de BYMA…</div>';return;}
  const spr=q.bid&&q.ask?(q.ask/q.bid-1)*100:null,{up,dn}=stkPeers(q.kind),cl=LIQ&&LIQ.stk?LIQ.cl:null,o=STKOPT&&STKOPT.sym===symbol?STKOPT:null,tot=cl?cl.wL+cl.wS:0;
  el.innerHTML=`<div class="mh">${q.kind==='CED'?'CEDEAR':'Acción argentina'} en BYMA · pesos · ${mktOpen()?'<span class="up">● mercado abierto</span>':'<span class="mut">● mercado cerrado</span>'}</div>
    <div class="exr"><span>Compra</span><span class="mut">${fv(q.qb)} nominales</span><span class="up">${q.bid?fp(q.bid):'—'}</span></div>
    <div class="exr"><span>Venta</span><span class="mut">${fv(q.qa)} nominales</span><span class="dn">${q.ask?fp(q.ask):'—'}</span></div>
    <div class="exr"><span>Spread</span><span></span><span>${spr!=null?spr.toFixed(2)+' %':'—'}</span></div>
    <div class="exr"><span>Volumen</span><span class="mut">${fv(q.v)} nominales · ${fv(q.ops)} operaciones</span><span>$${fv(q.q)}</span></div>
    <div class="exr"><span>Amplitud</span><span class="exb"><i class="up" style="width:${up+dn?up/(up+dn)*100:0}%"></i></span><span>${up}▲ ${dn}▼</span></div>
    ${cl?`<div class="mh" style="margin-top:8px">Zonas de liquidez (stops sin ejecutar, ±30 %)</div>
      <div class="exr"><span class="up">Longs abajo</span><span class="mut">${cl.longs.slice(0,2).map(z=>fp(z.p)).join(' · ')||'—'}</span><span>${tot?Math.round(cl.wL/tot*100):0} %</span></div>
      <div class="exr"><span class="dn">Shorts arriba</span><span class="mut">${cl.shorts.slice(0,2).map(z=>fp(z.p)).join(' · ')||'—'}</span><span>${tot?Math.round(cl.wS/tot*100):0} %</span></div>`:''}
    ${o&&!o.none?`<div class="mh" style="margin-top:8px">Opciones de ${o.us} en EE. UU. · vencimientos ${o.exp.map(e=>e.slice(5)).join(', ')}</div>
      <div class="exr"><span>Put/Call</span><span class="mut">${fv(o.P)} puts · ${fv(o.C)} calls</span><span>${o.pc!=null?o.pc.toFixed(2):'—'}</span></div>
      ${o.walls.map(w=>`<div class="exr"><span class="${w.type==='call'?'dn':'up'}">${w.type==='call'?'Muro calls':'Muro puts'}</span><span class="mut">strike ${w.k} USD · ${fv(w.oi)} contratos</span><span>${fp(w.p)}</span></div>`).join('')}
      ${o.iv?`<div class="exr"><span>Volatilidad</span><span class="mut">implícita · percentil ${Math.round(o.iv.p*100)} del año</span><span>${(o.iv.v*100).toFixed(1)} %</span></div>`:''}`
      :`<div class="mut" style="margin-top:8px">${o&&o.none?'Sin opciones en EE. UU. para este activo: las zonas salen de los stops acumulados.':'Cargando opciones de EE. UU.…'}</div>`}`;
}
/* señales de ACCIONES (velas diarias). Backtest 2020–2026 en 35 activos de BYMA y validación en otros 26:
   - a-mom (acciones argentinas, LONG): vela fuerte (cuerpo >50 %), volumen ≥1,8× el promedio, MACD positivo y acelerando, ADX ≥25 → 57–62 %
   - a-rev (acciones argentinas, SHORT): RSI que venía de más de 65 y gira, vela bajista fuerte, MACD negativo y cayendo, ADX ≥30 → 59–64 %
   - c-mom (CEDEARs, LONG): vela fuerte cerrando en máximos, tendencia semanal alcista, ADX ≥30 → 63–66 %
   Acierto = llegar a +5 % antes de −5 % (la liquidación de la simulación) en 15 ruedas. Los shorts en CEDEARs no superaron el 58 %: no se usan.
   Además, el termómetro del activo (indicadores, amplitud del mercado y noticias) no puede estar en contra. */
/* ACCIONES v4: todas las acciones de NYSE que tienen CEDEAR (antes solo las 30 con más volumen: quedaban 18 con CEDEAR) */
/* v5: NYSE y NASDAQ (con las tres reglas y la gestión nueva ganaron en las dos bolsas) */
function stkUniverse(){return Object.values(STK).filter(x=>x.kind==='US'&&(NYSE.has(x.s)||NASDAQ.has(x.s))&&x.q>0&&x.c>0).sort((a,b)=>b.q-a.q).slice(0,130).map(x=>x.s);}
async function stkKl(sym){const b=withLive(sym,await stkHist(sym)).slice(-320);return [b,aggBars(b,'1w')];}
async function stkKlines(sym){const b=withLive(sym,await stkHist(sym));return b.slice(-60).map(x=>[x.t,x.open,x.high,x.low,x.close]);}
function stkClosed(cs){const d=artNow(),m=d.getUTCHours()*60+d.getUTCMinutes(),last=cs.at(-1);return last&&last.date===artDay()&&m<16*60+10?cs.slice(0,-1):cs;}
function stkScore(cc,q){const i=cc.length-1,cl=closes(),c=cc[i].close,v=[];const add=(s,w=1)=>{if(s!=null&&!isNaN(s))v.push([clamp(s),w]);};
  add(calcST(10,3).dir[i]);const e20=emaArr(cl,20)[i],e50=emaArr(cl,50)[i];if(e20!=null&&e50!=null)add((e20>e50?.6:-.6)+(c>e20?.4:-.4));
  const r=calcRSI(14)[i];if(r!=null)add((r-50)/20);
  const M=calcMACD(),m=M.macd[i],s=M.sig[i],h=M.hist[i],hp=M.hist[i-1];if(m!=null&&s!=null)add((m>s?.7:-.7)+(h!=null&&hp!=null?(h>hp?.3:-.3):0));
  const A=calcADX(14),a=A.adx[i];if(a!=null)add(((A.pdi[i]-A.mdi[i])/((A.pdi[i]+A.mdi[i])||1))*2*Math.min(1,a/25));
  add(flowScore(cc,i,20));
  const {up,dn}=stkPeers(q.kind);if(up+dn>5)add((up-dn)/(up+dn)*1.5);
  if(mode==='a'){const nf=newsFactors().find(x=>x.k==='news');if(nf)add(nf.s,1.2);}
  const cn=coNewsFactor(q.s);if(cn)add(cn.s);
  const sw=v.reduce((a,x)=>a+x[1],0);return sw?Math.round(50+50*v.reduce((a,x)=>a+x[0]*x[1],0)/sw):50;}
/* octubre 2026 · ACCIONES + calendario: no entrar la noche antes ni la noche del dato de inflación de EE.UU. (CPI, 8:30 de Nueva York).
   Probado con 1 año y con ~14 meses: más ganancia por operación (+64,5 → +71,9 USD con 300 × 10), pérdida promedio más chica y el mismo total.
   t = momento de la señal como en la simulación (vela diaria cerrada + 1 día). Solo acciones de EE.UU.; con otros datos (Fed, empleo) no mejoraba. */
const stkMacroBlock=t=>{try{return typeof MACRO!=='undefined'?MACRO.bloquea(t,24,12,['cpi']):null;}catch(e){return null;}};
function evalStock(sym,cs,hc){
  const q=STK[sym],cc=stkClosed(cs),out={keep:true,score:0,dir:0,c:q?q.c:cs.at(-1).close,atr:null,adx:null,htf:0,reasons:[],setup:null};
  if(!q||cc.length<210||(q.kind==='US'&&!(STKH[sym]&&STKH[sym].ced)))return out;
  return withCandles(cc,()=>{const i=cc.length-1,A=calcADX(14),adx=A.adx[i],M=calcMACD(),mh=M.hist[i],mh1=M.hist[i-1],R=calcRSI(14),r=R[i],r1=R[i-1],L=lastBarStats(cc,i);
    out.atr=wilder(trArr(),14)[i];out.adx=adx;out.htf=htfTrend(aggBars(cc,'1w'));
    if(adx==null||mh==null||mh1==null||r==null||r1==null)return out;
    let dir=0,setup=null;
    if(q.kind==='AR'){if(adx>=25&&L.body>.5&&L.vr>=1.8&&mh>0&&mh>mh1){dir=1;setup='a-mom';}
      else if(adx>=30&&L.body<-.5&&mh<0&&mh<mh1&&r1>65&&r<r1){dir=-1;setup='a-rev';}}
    else{const cl=closes(),st=calcST(10,3).dir[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i],mk=window.__spyUp;
      var SH=stkHistory(cc,i);const X=stkPrepX(cc),su0=stkSetupAt(cc,i,X),su=su0&&window.__spy200===1?su0:(r<=STKG_RSI.max?'c-rsi':null);if(su){const mb=stkMacroBlock(cc[i].t+864e5);if(mb)out.macro=mb;else{dir=1;setup=su;}}}
      /* retroceso (c-pb) quitado en octubre 2026: con 224 acciones perdía en todos los períodos (−3 % a −10 % por operación) */
    if(!dir)return out;
    const sc=stkScore(cc,q);if(!['c-reb','c-rup','c-rsi2','c-rsi'].includes(setup)&&dir*(sc-50)<0)return out; // en el rebote el termómetro suele estar bajista: no se usa
    out.dir=dir;out.score=dir;out.setup=setup;
    out.reasons.push(setup==='a-rev'?`RSI venía de ${r1.toFixed(0)} y gira`:setup==='a-mom'?`vela fuerte con ${L.vr.toFixed(1)}× de volumen`:setup==='c-pb'?`retroceso en tendencia: RSI 14 en ${r.toFixed(0)} con volumen bajo`:'vela fuerte cerrando en máximos',`ADX ${adx.toFixed(0)} · MACD ${dir>0?'acelerando':'cayendo'}`,`termómetro ${sc}/100 a favor`);
    if(setup==='c-rsi')out.reasons.splice(0,out.reasons.length,`RSI 14 diario en ${r.toFixed(0)}: la planilla marca sobreventa`,'objetivos más cerca (1, 2 y 3 × el stop) y plazo de 21 días');
    if(setup==='c-reb')out.reasons.splice(0,out.reasons.length,`viene de bajar ${Math.abs(SH.r6).toFixed(0)} % en 6 meses`,`está ${Math.abs(SH.fromHi).toFixed(0)} % bajo su máximo del año (no es un desplome)`,`${SH.fromLo.toFixed(0)} % sobre su mínimo del año (no viene de una subida histórica)`,'vela alcista fuerte: arranca el rebote');
    if(setup==='c-rup'){let h=0;for(let j=i-20;j<i;j++)h=Math.max(h,cc[j].high);out.reasons.splice(0,out.reasons.length,`cerró sobre el máximo de 20 días (${fp(h)})`,`volumen ${(cc[i].v/(smaArrS(cc.map(x=>x.v||0),20)[i]||1)).toFixed(1)} veces el promedio`,'precio sobre la EMA 200: tendencia de fondo alcista');}
    if(setup==='c-rsi2'){const r2=calcRSI(2)[i];out.reasons.splice(0,out.reasons.length,`RSI 2 en ${r2.toFixed(0)}: caída corta y fuerte`,'precio sobre la media de 200 días: tendencia de fondo alcista','suele rebotar en pocos días');}
    if(setup==='c-mom')out.reasons.push('tendencia semanal alcista');
    if(setup==='c-mom'||setup==='c-pb')out.reasons.push('S&P 500 sobre su promedio de 50 días');
    return out;});}
/* cambio entre criptomonedas y acciones */
const FEEDS_A=[['Google News','https://news.google.com/rss/search?q=NYSE+OR+%22Dow+Jones%22+OR+%22New+York+Stock+Exchange%22+when:1d&hl=en-US&gl=US&ceid=US:en'],
 ['Google News','https://news.google.com/rss/search?q=%22stock+market%22+OR+%22S%26P+500%22+OR+Nasdaq+OR+%22Wall+Street%22+OR+earnings+when:1d&hl=en-US&gl=US&ceid=US:en'],
 ['Google News','https://news.google.com/rss/search?q=%22federal+reserve%22+OR+inflation+OR+CPI+OR+tariffs+OR+recession+when:1d&hl=en-US&gl=US&ceid=US:en'],
 ['CNBC','https://www.cnbc.com/id/100003114/device/rss/rss.html']];
const STAT_LBL={c:['Cambio 24h','Máx 24h','Mín 24h','Volumen 24h (USDT)'],a:['Cambio del día','Máx del día','Mín del día','Volumen (USD)']};
function switchMarket(toA){
  if(toA){LSYM.c=symbol;symbol=STK[LSYM.a]&&STK[LSYM.a].kind==='US'?LSYM.a:(stkUniverse()[0]||'JPM');}else{LSYM.a=symbol;symbol=LSYM.c||'BTCUSDT';}
  try{localStorage.setItem('cv_lsym',JSON.stringify(LSYM))}catch(e){}
  $('q').value='';$('q').placeholder=toA?'Buscar acción (TSLA, MELI, JPM…)':'Buscar moneda (BTC, ETH, SOL…)';
  const hd=document.querySelector('aside .head span');if(hd)hd.textContent=toA?'Activo':'Par';
  ['s-ch','s-hi','s-lo','s-vol'].forEach((id,k)=>{const n=$(id)?.parentNode?.firstChild;if(n&&n.nodeType===3)n.nodeValue=STAT_LBL[toA?'a':'c'][k];});
  const lo=document.querySelector('.lopts');if(lo)lo.style.display=toA?'none':'';
  const md=$('market')?.parentNode?.querySelector('.dt')?.firstChild;if(md&&md.nodeType===3)md.nodeValue=toA?'Mercado, opciones y liquidez ':'Posiciones apalancadas\n          ';
  const nd=$('newsBox')?.querySelector('.dt')?.firstChild;if(nd&&nd.nodeType===3)nd.nodeValue=toA?'Las 5 noticias más relevantes para las acciones ':'Las 5 noticias globales más relevantes para las criptomonedas ';
  STKOPT=null;NEWS.items=[];NTOP={items:[],since:0};renderNews();setTimeout(loadNews,50);
  renderList();updateTop();
}
document.addEventListener('click',e=>{if(e.target.closest('#indTog'))$('inds').classList.toggle('open');});
/* ---------- ₿ HALVING: ciclos de 4 años de Bitcoin (indicador aparte) ----------
   Velas semanales. Línea en cada halving (y el próximo, estimado), y cada período dividido en zonas: verde de subida
   (del halving al máximo del ciclo y del piso al halving siguiente) y roja de caída (del máximo al piso).
   En BTC el máximo y el piso salen de sus propias velas; para el próximo ciclo se proyectan con el promedio de los anteriores
   (máximo ≈ 535 días después del halving, piso ≈ 370 días después del máximo). En otras monedas se dibujan las mismas zonas
   del ciclo de BTC solo si sus subidas y bajadas semanales copian a las de BTC (correlación 0,6 o más). */
var HALV=false,HVPREV=null,HVBTC=null,HVC={};try{HALV=localStorage.getItem('cv_halv')==='1';}catch(e){}
const HVD={h:['2012-11-28','2016-07-09','2020-05-11','2024-04-20'],next:'2028-04-15',top:['2013-12-04','2017-12-17','2021-11-10','2025-10-06'],bot:['2015-01-14','2018-12-15','2022-11-21'],rw:[50,25,12.5,6.25,3.125,1.5625]};
const hvMs=d=>Date.parse(d+'T00:00:00Z');
function hvLog(ms){const n=candles.length;if(!n)return null;const step=TF_MS[tf]||6048e5;if(ms<=candles[0].t)return (ms-candles[0].t)/step;if(ms>=candles[n-1].t)return n-1+(ms-candles[n-1].t)/step;
  let lo=0,hi=n-1;while(lo<hi){const m=(lo+hi+1)>>1;if(candles[m].t<=ms)lo=m;else hi=m-1;}return lo+(ms-candles[lo].t)/step;}
function hvCycle(){const isB=symbol==='BTCUSDT',D=864e5,now=Date.now(),H=HVD.h.map(hvMs),T=HVD.top.map(hvMs),B=HVD.bot.map(hvMs),c=candles;
  if(isB&&c.length)for(let i=0;i<H.length;i++){const w0=H[i],w1=H[i]+800*D;if(c[0].t>w0)continue;let mx=-1,mt=null;for(const b of c)if(b.t>=w0&&b.t<=w1&&b.high>mx){mx=b.high;mt=b.t;}if(mt)T[i]=mt;
    if(T[i]){let mn=1e18,bt=null;for(const b of c)if(b.t>=T[i]&&b.t<=T[i]+550*D&&b.low<mn){mn=b.low;bt=b.t;}if(bt&&(T[i]+550*D<now||i<B.length))B[i]=bt;else if(bt&&i===H.length-1)B[i]=null;}}
  const Hn=hvMs(HVD.next),lastT=T[T.length-1],bNow=B[3]&&B[3]+60*D<now?B[3]:null,bEst=lastT+370*D,Tn=Hn+535*D,Bn=Tn+370*D,Z=[];
  for(let i=0;i<4;i++){const nx=i<3?H[i+1]:Hn,bt=i<3?B[i]:(bNow||bEst);Z.push({a:H[i],b:T[i],c:'g'},{a:T[i],b:bt,c:'r',est:i===3&&!bNow},{a:bt,b:nx,c:'g',est:i===3});}
  Z.push({a:Hn,b:Tn,c:'g',est:true},{a:Tn,b:Bn,c:'r',est:true});
  return {Z,H:H.concat([Hn]),T,B,Tn,Bn,bEst:bNow?null:bEst};}
async function hvCorr(){const s=symbol;if(s==='BTCUSDT'||HVC[s]!=null)return;HVC[s]='…';
  try{if(!HVBTC)HVBTC=await kl('BTCUSDT','1w',1000);const a=await kl(s,'1w',1000),m=new Map(HVBTC.map(b=>[b.t,b.close])),x=[],y=[];
    for(let i=1;i<a.length;i++){const p0=m.get(a[i-1].t),p1=m.get(a[i].t);if(p0&&p1&&a[i-1].close>0){x.push(Math.log(a[i].close/a[i-1].close));y.push(Math.log(p1/p0));}}
    const n=x.length;if(n<52){HVC[s]=null;return;}const mx=x.reduce((u,v)=>u+v,0)/n,my=y.reduce((u,v)=>u+v,0)/n;let sxy=0,sxx=0,syy=0;for(let i=0;i<n;i++){sxy+=(x[i]-mx)*(y[i]-my);sxx+=(x[i]-mx)**2;syy+=(y[i]-my)**2;}
    HVC[s]=sxy/Math.sqrt(sxx*syy||1);}catch(e){HVC[s]=null;}ovReq();}
function drawHalving(ctx,w,h){if(mode==='a'||!candles.length)return;const ts=chart.timeScale(),X=ms=>{const l=hvLog(ms);if(l==null)return null;const f=Math.floor(l),a=ts.logicalToCoordinate(f),b=ts.logicalToCoordinate(f+1);return a==null||b==null?null:a+(b-a)*(l-f);},isB=symbol==='BTCUSDT';
  const r=isB?1:HVC[symbol];if(!isB&&r==null){hvCorr();}const follows=isB||(typeof r==='number'&&r>=.6),C=hvCycle(),top=34,pw=Math.min(w,ts.width()||w);
  ctx.save();ctx.font='600 11px system-ui,sans-serif';ctx.textBaseline='top';
  if(follows)for(const z of C.Z){if(!z.a||!z.b)continue;let x1=X(z.a),x2=X(z.b);if(x1==null||x2==null)continue;if(x2<0||x1>pw)continue;x1=Math.max(0,x1);x2=Math.min(pw,x2);
    ctx.fillStyle=z.c==='g'?(z.est?'rgba(38,166,154,.06)':'rgba(38,166,154,.12)'):(z.est?'rgba(239,83,80,.06)':'rgba(239,83,80,.13)');ctx.fillRect(x1,0,x2-x1,h);
    if(z.est){ctx.strokeStyle=z.c==='g'?'rgba(38,166,154,.35)':'rgba(239,83,80,.35)';ctx.setLineDash([4,4]);ctx.strokeRect(x1+.5,.5,x2-x1-1,h-1);ctx.setLineDash([]);}
    const zl=(z.c==='g'?'▲ subida':'▼ caída')+(z.est?' est.':'');if(x2-x1>ctx.measureText(zl).width+10){ctx.fillStyle=z.c==='g'?'#5fd3b8':'#ff8a87';ctx.fillText(zl,x1+4,h-34);}}
  C.H.forEach((t,i)=>{const x=X(t);if(x==null||x<-2||x>pw)return;const est=i===C.H.length-1;ctx.strokeStyle='#f7931a';ctx.lineWidth=1.5;ctx.setLineDash(est?[6,5]:[]);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.setLineDash([]);
    const y=new Date(t).getUTCFullYear(),lab=est?`Próximo halving ~${new Date(t).toLocaleDateString('es-ES',{month:'short',year:'numeric'})} (estimado) · ${HVD.rw[i+1]} BTC`:`Halving ${y} · ${HVD.rw[i]} → ${HVD.rw[i+1]} BTC`;
    const tw=ctx.measureText(lab).width+10,lx=x+3+tw>pw?x-3-tw:x+3;ctx.fillStyle='rgba(15,17,21,.85)';ctx.fillRect(lx,top+(i%2)*16,tw,15);ctx.fillStyle='#ffb74d';ctx.fillText(lab,lx+5,top+2+(i%2)*16);});
  if(follows){const mk=(t,txt,col)=>{const x=X(t);if(x==null||x<0||x>pw-60)return;ctx.fillStyle=col;ctx.fillText(txt,x+4,top+40);};C.T.forEach(t=>mk(t,'▲ máximo del ciclo','#5fd3b8'));C.B.forEach(t=>t&&mk(t,'▼ piso','#ff8a87'));
    if(C.bEst)mk(C.bEst,'▼ piso estimado','#ff8a87');mk(C.Tn,'▲ máximo estimado','#5fd3b8');mk(C.Bn,'▼ piso estimado','#ff8a87');}
  const info=isB?'₿ Ciclo del halving de Bitcoin · el máximo llegó 12–18 meses después de cada halving y el piso ~1 año después del máximo':follows?`₿ Ciclo de BTC aplicado a ${symbol.replace('USDT','')}: copia a BTC (correlación semanal ${r.toFixed(2).replace('.',',')})`:typeof r==='number'?`₿ ${symbol.replace('USDT','')} no copia bien a BTC (correlación ${r.toFixed(2).replace('.',',')}): se muestran solo los halvings`:'₿ Midiendo si esta moneda copia a BTC…';
  const iw=Math.min(w-20,ctx.measureText(info).width+14);ctx.fillStyle='rgba(15,17,21,.9)';ctx.fillRect(8,h-18,iw,16);ctx.fillStyle='#ffb74d';ctx.fillText(info,14,h-16);
  ctx.restore();}
function hvRange(){if(!candles.length)return;const l1=hvLog(hvMs('2030-12-01'));chart.timeScale().setVisibleLogicalRange({from:Math.max(-5,hvLog(hvMs('2016-01-01'))),to:l1});}
function setHalv(on){if(on&&mode==='a'){on=false;}if(on&&mode==='x'){applyMode('medio');}HALV=on;try{localStorage.setItem('cv_halv',on?'1':'0')}catch(e){}['halvBtn','fsHalvBtn'].forEach(id=>{const b=$(id);if(b)b.classList.toggle('on',on);});
  if(on){if(tf!=='1w'){HVPREV=tf;tf='1w';tfMark();loadChart();}else hvRange();if(symbol!=='BTCUSDT')hvCorr();}else if(HVPREV&&tf==='1w'){tf=HVPREV;HVPREV=null;tfMark();loadChart();}ovReq();}
$('halvBtn').onclick=()=>setHalv(!HALV);$('fsHalvBtn').onclick=e=>{e.stopPropagation();setHalv(!HALV);};
['halvBtn','fsHalvBtn'].forEach(id=>{const b=$(id);if(b)b.classList.toggle('on',HALV);});
/* barra de indicadores desplegable (se recuerda abierta o cerrada) */
function indOpen(on){document.body.classList.toggle('ind-open',on);$('inds').classList.toggle('open',on);try{localStorage.setItem('cv_indopen',on?'1':'0')}catch(e){}try{layout();}catch(e){}ovReq&&ovReq();}
try{indOpen(localStorage.getItem('cv_indopen')==='1');}catch(e){indOpen(false);}
$('indTop').onclick=()=>indOpen(!document.body.classList.contains('ind-open'));
/* la barra de herramientas va arriba, en el lugar donde estaban los modos (los modos pasan debajo del activo) */
try{$('tbSlot').replaceWith($('rail'));}catch(e){}
/* temporalidad al costado (y abajo en pantalla completa): un botón con la actual; al tocarlo se ven las demás */
const tfLbl=()=>{const x=TFS.find(t=>t[0]===tf);return x?x[1]:tf;};
function tfBtns(){['tfBtn','fsTfBtn'].forEach(id=>{const b=$(id);if(b)b.textContent=tfLbl();});}tfBtns();
$('tfBtn').onclick=e=>{e.stopPropagation();$('tfPop').hidden=!$('tfPop').hidden;$('fsTfPop').hidden=true;};
$('fsTfBtn').onclick=e=>{e.stopPropagation();$('fsTfPop').hidden=!$('fsTfPop').hidden;$('tfPop').hidden=true;};
document.addEventListener('click',e=>{if(!e.target.closest('.rtf')){$('tfPop').hidden=true;$('fsTfPop').hidden=true;}if(!e.target.closest('.fsq'))$('fsQr').hidden=true;});
/* buscador de activos en pantalla completa */
$('fsQ').oninput=()=>{const q=$('fsQ').value.trim().toUpperCase().replace(/USDT$/,''),r=$('fsQr');if(!q){r.hidden=true;return;}
  const L=Object.values(mode==='a'?STK:tickers).filter(t=>t.s&&t.s.replace('USDT','').includes(q)).sort((a,b)=>(b.s.replace('USDT','').startsWith(q)-a.s.replace('USDT','').startsWith(q))||(b.q||0)-(a.q||0)).slice(0,8);
  r.innerHTML=L.length?L.map(t=>`<button type="button" data-s="${t.s}"><b>${t.s.replace('USDT','')}</b><small>${fp(t.c,t.s)} · ${fpct(t.p||0)}</small></button>`).join(''):'<div class="mut" style="padding:8px">Sin resultados</div>';r.hidden=false;};
$('fsQ').onkeydown=e=>{if(e.key==='Enter'){const b=$('fsQr').querySelector('[data-s]');if(b)b.click();}};
$('fsQr').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;select(b.dataset.s);$('fsQ').value='';$('fsQr').hidden=true;$('fsQ').blur();};

/* ---------- línea de tendencia con todos los datos ----------
   Recorrido: media de Hull sobre el precio típico. Color de cada tramo: promedio de Supertrend, EMAs, RSI, MACD,
   ADX/DMI, flujo de órdenes y pendiente de la propia línea; en el tramo actual se mezcla con el termómetro
   (que además suma liquidaciones, futuros, opciones, amplitud y noticias).
   Rojo intenso = caída fuerte · rojo claro = bajista · blanco = neutral · verde claro = alcista · verde intenso = subida fuerte */
function wmaArr(v,p){const o=Array(v.length).fill(null),den=p*(p+1)/2;for(let i=p-1;i<v.length;i++){let s=0,ok=true;for(let j=0;j<p;j++){const x=v[i-j];if(x==null){ok=false;break;}s+=x*(p-j);}if(ok)o[i]=s/den;}return o;}
function hmaArr(v,p){const h=wmaArr(v,Math.max(2,Math.round(p/2))),f=wmaArr(v,p);return wmaArr(v.map((_,i)=>h[i]!=null&&f[i]!=null?2*h[i]-f[i]:null),Math.max(2,Math.round(Math.sqrt(p))));}
/* ---------- 📐 CANAL DE TENDENCIA (automático) ----------
   Ajusta una recta a los cierres (en escala logarítmica, para que funcione igual en monedas baratas y caras) y la desplaza hasta los
   máximos (techo) y los mínimos (piso) de ese tramo. Según la pendiente es alcista, bajista o lateral.
   · Toque y vuelta hacia adentro = rebote (▲ en el piso, ▼ en el techo).
   · Dos cierres seguidos afuera por más de 0,3 ATR = ruptura: el canal termina y empieza uno nuevo desde ahí.
   · Si sale y en 3 velas vuelve a entrar = falsa ruptura (○): el canal sigue igual.
   Es un dibujo para leer la estructura: no entra en las señales ni en el termómetro (todavía no está probado con el historial). */
function canalFit(cs,a,b){let n=0,sx=0,sy=0,sxx=0,sxy=0;for(let i=a;i<=b;i++){const y=Math.log(cs[i].close);n++;sx+=i;sy+=y;sxx+=i*i;sxy+=i*y;}
  const m=(n*sxy-sx*sy)/((n*sxx-sx*sx)||1),c=(sy-m*sx)/n,ru=[],rl=[];
  for(let i=a;i<=b;i++){ru.push(Math.log(cs[i].high)-(c+m*i));rl.push(Math.log(cs[i].low)-(c+m*i));}
  ru.sort((x,y)=>x-y);rl.sort((x,y)=>x-y);const q=(A,p)=>A[Math.min(A.length-1,Math.max(0,Math.round(p*(A.length-1))))];
  return {m,c,up:q(ru,.96),lo:q(rl,.04)};}
const canalAt=(F,i,w)=>Math.exp(F.c+F.m*i+(w>0?F.up:F.lo));
function calcCanal(){const cs=candles,n=cs.length;if(n<80)return null;const atr=wilder(trArr(),14),MIN=30,start=Math.max(0,n-420),seg=[],mk=[];
  let a=start;
  while(a<n-MIN){let b=a+MIN-1,F=canalFit(cs,a,b),out=0,brk=null;
    for(let i=b+1;i<n;i++){const c=cs[i].close,A=atr[i]||c*.01,u=canalAt(F,i,1),l=canalAt(F,i,-1),d=c>u+.3*A?1:c<l-.3*A?-1:0;
      if(d){if(out===d||out===0){out=d;
          if(i+1<n&&(cs[i+1].close>u+.3*A?1:cs[i+1].close<l-.3*A?-1:0)===d){ // dos cierres afuera: ¿vuelve en 3 velas?
            let back=false;for(let k=i+2;k<=Math.min(n-1,i+4);k++){const ck=cs[k].close;if(ck<canalAt(F,k,1)&&ck>canalAt(F,k,-1)){back=true;break;}}
            if(back){mk.push({i,t:'f',p:c});out=0;i+=2;continue;}
            brk={i,d};break;}}}
      else{out=0;if(cs[i].low<=l+.15*A&&c>l)mk.push({i,t:'p',p:cs[i].low});else if(cs[i].high>=u-.15*A&&c<u)mk.push({i,t:'t',p:cs[i].high});}
      if((i-a)%5===0)F=canalFit(cs,a,i);b=i;}
    const w=(F.up-F.lo),tot=F.m*(b-a),dir=tot>.6*w?1:tot<-.6*w?-1:0;seg.push({a,b:brk?brk.i:n-1,F,dir,brk});
    if(!brk)break;mk.push({i:brk.i,t:'r',d:brk.d,p:cs[brk.i].close});a=Math.max(a+MIN,brk.i-8);}
  const cur=seg.at(-1),last=n-1;if(!cur)return null;
  const rb=mk.filter(x=>x.i>=cur.a&&(x.t==='p'||x.t==='t')),pos=cur?(Math.log(cs[last].close)-(cur.F.c+cur.F.m*last)-cur.F.lo)/((cur.F.up-cur.F.lo)||1):.5;
  /* rebotes de un mismo toque cuentan una vez (velas seguidas) */
  const uniq=[];for(const x of rb)if(!uniq.length||x.i-uniq.at(-1).i>2||x.t!==uniq.at(-1).t)uniq.push(x);
  return {seg,mk:mk.filter((x,k,A)=>!(x.t==='p'||x.t==='t')||!A[k-1]||x.i-A[k-1].i>2||A[k-1].t!==x.t),cur,pos,reb:uniq.length,up:canalAt(cur.F,last,1),lo:canalAt(cur.F,last,-1)};}
const canalTxt=d=>d>0?'alcista':d<0?'bajista':'lateral',canalCol=d=>d>0?'#00e676':d<0?'#ff5252':'#b0bec5';
function drawCanal(ctx,X,Y,from,to){const K=C.canal;if(!K)return;const n=candles.length;ctx.save();
  const keep=K.seg.slice(-3),a0=keep[0].a;
  for(const S of keep){if(S.b<from-2||S.a>to+2)continue;const col=canalCol(S.dir),isCur=S===K.cur,end=isCur?n-1+10:S.b,pts=[];
    for(let i=Math.max(S.a,from-2);i<=Math.min(end,to+12);i++)pts.push([i,canalAt(S.F,i,1),canalAt(S.F,i,-1)]);if(pts.length<2)continue;
    const P=pts.map(([i,u,l])=>[X(i),Y(u),Y(l),i]).filter(p=>p[0]!=null&&p[1]!=null&&p[2]!=null);if(P.length<2)continue;
    ctx.globalAlpha=isCur?.10:.06;ctx.fillStyle=col;ctx.beginPath();P.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));for(let k=P.length-1;k>=0;k--)ctx.lineTo(P[k][0],P[k][2]);ctx.closePath();ctx.fill();
    ctx.globalAlpha=isCur?.95:.5;ctx.strokeStyle=col;ctx.lineWidth=isCur?2:1.3;
    for(const side of [1,2]){ctx.beginPath();let moved=false,proj=false;for(const p of P){const fut=p[3]>n-1;if(fut&&!proj){ctx.stroke();ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(prevX,prevY);proj=true;}
        if(!moved){ctx.moveTo(p[0],p[side]);moved=true;}else ctx.lineTo(p[0],p[side]);var prevX=p[0],prevY=p[side];}ctx.stroke();ctx.setLineDash([]);}
    /* línea media punteada */
    ctx.globalAlpha=isCur?.45:.25;ctx.setLineDash([2,4]);ctx.lineWidth=1;ctx.beginPath();P.forEach((p,k)=>{const ym=(p[1]+p[2])/2;k?ctx.lineTo(p[0],ym):ctx.moveTo(p[0],ym);});ctx.stroke();ctx.setLineDash([]);}
  ctx.globalAlpha=1;
  for(const x of K.mk){if(x.i<from||x.i>to||x.i<a0)continue;const px=X(x.i),py=Y(x.p);if(px==null||py==null)continue;
    if(x.t==='p'){ctx.fillStyle='#00e676';ctx.beginPath();ctx.moveTo(px,py+6);ctx.lineTo(px+5,py+14);ctx.lineTo(px-5,py+14);ctx.closePath();ctx.fill();}
    else if(x.t==='t'){ctx.fillStyle='#ff5252';ctx.beginPath();ctx.moveTo(px,py-6);ctx.lineTo(px+5,py-14);ctx.lineTo(px-5,py-14);ctx.closePath();ctx.fill();}
    else if(x.t==='f'){ctx.strokeStyle='#ffd54f';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(px,py,6,0,7);ctx.stroke();}
    else if(x.t==='r'){const c=x.d>0?'#00e676':'#ff5252';ctx.strokeStyle=c;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(px-6,py-6);ctx.lineTo(px+6,py+6);ctx.moveTo(px+6,py-6);ctx.lineTo(px-6,py+6);ctx.stroke();
      ctx.fillStyle=c;ctx.font='bold 10px system-ui,sans-serif';ctx.fillText(x.d>0?'ruptura ▲':'ruptura ▼',px+8,py+(x.d>0?-8:14));}}
  ctx.restore();}
function canalLegend(){const K=C.canal;if(!K)return '';const c=canalCol(K.cur.dir),z=K.pos>.8?'cerca del techo':K.pos<.2?'cerca del piso':'en el medio';
  return `<span style="color:${c}"><i style="background:${c}"></i>Canal de tendencia: <b>${canalTxt(K.cur.dir)}</b> · piso ${fp(K.lo)} · techo ${fp(K.up)} · ${z} · ${K.reb} rebote${K.reb===1?'':'s'}</span>`;}
function calcTrendLine(){
  const n=candles.length;if(n<60)return null;const pr=PRM[mode],cl=closes(),tp=candles.map(b=>(b.high+b.low+b.close)/3);
  const line=hmaArr(tp,mode==='x'?14:21),st=calcST(...pr.st).dir,ef=emaArr(cl,pr.ema[0]),es=emaArr(cl,pr.ema[1]),r=calcRSI(pr.rsi),M=calcMACD(...(pr.macd||[])),A=calcADX(pr.adx||14),atr=wilder(trArr(),14);
  const raw=Array(n).fill(null);
  for(let i=21;i<n;i++){const v=[],c=cl[i];
    if(st[i]!=null)v.push(st[i]);
    if(ef[i]!=null&&es[i]!=null)v.push((ef[i]>es[i]?.6:-.6)+(c>ef[i]?.4:-.4));
    if(r[i]!=null)v.push(clamp((r[i]-50)/20));
    const m=M.macd[i],sg=M.sig[i],h=M.hist[i],hp=M.hist[i-1];if(m!=null&&sg!=null)v.push((m>sg?.7:-.7)+(h!=null&&hp!=null?(h>hp?.3:-.3):0));
    const a=A.adx[i];if(a!=null)v.push(clamp(((A.pdi[i]-A.mdi[i])/((A.pdi[i]+A.mdi[i])||1))*2*Math.min(1,a/25)));
    v.push(clamp(flowScore(candles,i,20)));
    if(line[i]!=null&&line[i-3]!=null&&atr[i])v.push(clamp((line[i]-line[i-3])/(1.5*atr[i])));
    raw[i]=v.length>=4?v.reduce((x,y)=>x+y,0)/v.length:null;}
  const s=Array(n).fill(null);let prev=null;for(let i=0;i<n;i++){if(raw[i]==null)continue;prev=prev==null?raw[i]:prev+(raw[i]-prev)*.5;s[i]=prev;}
  return {line,s,atr:atr[n-1]};
}
const trendCol=s=>s>=.5?'#00e676':s>=.15?'#a5f3c4':s<=-.5?'#ff1744':s<=-.15?'#ff9e9e':'#eceff1';
const trendTxt=s=>s>=.5?'subida fuerte':s>=.15?'alcista':s<=-.5?'caída fuerte':s<=-.15?'bajista':'neutral';
var lastGauge=null;
function trendNow(){const T=C.trend;if(!T)return null;const v=T.s[T.s.length-1];if(v==null)return null;return lastGauge==null?v:(v+(lastGauge-50)/50)/2;}
/* color continuo: rojo intenso → rojo claro → blanco → verde claro → verde intenso */
const TR_ST=[[-1,[255,23,68]],[-.5,[255,23,68]],[-.15,[255,158,158]],[0,[236,239,241]],[.15,[165,243,196]],[.5,[0,230,118]],[1,[0,230,118]]];
/* diciembre 2026: los colores se guardan (redondeados a centésimos, la diferencia no se ve) en vez de recalcularlos 3 veces por tramo en cada dibujo */
const TRCC=new Map();function trendColC(s){const k=Math.round(clamp(s)*100);let c=TRCC.get(k);if(!c){c=trendColC0(k/100);TRCC.set(k,c);}return c;}
function trendColC0(s){s=clamp(s);for(let i=1;i<TR_ST.length;i++){const [x1,c1]=TR_ST[i],[x0,c0]=TR_ST[i-1];if(s<=x1){const t=(s-x0)/((x1-x0)||1);return `rgb(${c0.map((v,j)=>Math.round(v+(c1[j]-v)*t)).join(',')})`;}}return 'rgb(0,230,118)';}
/* lectura hacia adelante: dirección, fuerza (1, 2 o 3 flechas) y acuerdo de todos los factores */
var TFWD=null;
function trendFwd(fs){const s=trendNow();if(s==null){TFWD=null;return;}
  const dir=s>=.15?1:s<=-.15?-1:0;let lvl=0,agree=0,sig=false;
  if(dir){const vs=fs.filter(x=>Math.abs(x.s)>.15);agree=vs.length?vs.filter(x=>Math.sign(x.s)===dir).length/vs.length:0;
    lvl=Math.abs(s)>=.5?2:1;sig=(SIG[mode]||[]).some(g=>g.sym===symbol&&g.state==='live'&&g.dir===dir);
    if(lvl===2&&agree>=.7&&(sig||Math.abs(s)>=.7))lvl=3;}
  TFWD={s,dir,lvl,agree,sig};}
const fwdSym=F=>!F?'':F.dir===0?'●':(F.dir>0?'▲':'▼').repeat(F.lvl);
const fwdTxt=F=>!F?'':F.dir===0?'neutral':(F.dir>0?(F.lvl>=2?'subida fuerte':'subida'):(F.lvl>=2?'caída fuerte':'caída'))+(F.lvl===3?' · alta confianza':'');
function drawTrend(ctx,X,Y,from,to){const T=C.trend;if(!T)return;const n=T.line.length,now=trendNow();
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  // línea con color continuo y un leve brillo
  for(let i=Math.max(from,1);i<to&&i<n;i++){const a=T.line[i-1],b=T.line[i];if(a==null||b==null)continue;const x1=X(i-1),x2=X(i),y1=Y(a),y2=Y(b);if(x1==null||x2==null||y1==null||y2==null)continue;
    const s0=i-1>=n-2&&now!=null?now:T.s[i-1],s1=i>=n-2&&now!=null?now:T.s[i];if(s1==null)continue;
    const g=ctx.createLinearGradient(x1,0,x2,0);g.addColorStop(0,trendColC(s0??s1));g.addColorStop(1,trendColC(s1));
    /* velocidad (diciembre 2026): el brillo era una sombra difuminada por tramo (lo que más procesador gastaba al mover el gráfico);
       ahora es un trazo ancho y transparente debajo, que se ve casi igual */
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.globalAlpha=.2;ctx.strokeStyle=trendColC(s1);ctx.lineWidth=8;ctx.stroke();ctx.globalAlpha=1;
    ctx.strokeStyle=g;ctx.lineWidth=3.2;ctx.stroke();}
  ctx.shadowBlur=0;
  // proyección hacia adelante y marca en la punta
  const F=TFWD,p0=T.line[n-1];
  if(F&&p0!=null&&T.atr&&to>=n-1){const k=6,p3=T.line[n-4]??p0,slope=(p0-p3)/3,tgt=F.dir===0?p0:p0+F.s*2.2*T.atr*(F.lvl===3?1.3:1);
    const xs=X(n-1),xe=X(n-1+k),xm=X(n-1+k/2);
    if(xs!=null&&xe!=null&&xm!=null){const ys=Y(p0),ye=Y(tgt),ym=Y(p0+slope*k/2*.5+(tgt-p0)*.35);
      if(ys!=null&&ye!=null&&ym!=null){const col=trendColC(F.s);
        ctx.strokeStyle=col;ctx.lineWidth=2.4;ctx.setLineDash([6,5]);ctx.globalAlpha=.9;ctx.beginPath();ctx.moveTo(xs,ys);ctx.quadraticCurveTo(xm,ym,xe,ye);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
        const mx=xe+8;
        if(F.dir===0){ctx.fillStyle='#eceff1';ctx.strokeStyle='#000000';ctx.lineWidth=2;ctx.beginPath();ctx.arc(mx,ye,6,0,7);ctx.fill();ctx.stroke();}
        else{const up=F.dir>0,clr=up?'#00e676':'#ff1744',sz=8;ctx.fillStyle=clr;ctx.strokeStyle='#000000';ctx.lineWidth=1.5;ctx.shadowColor=clr;ctx.shadowBlur=8;
          for(let j=0;j<F.lvl;j++){const cy=ye+(up?-1:1)*(j*(sz+2));ctx.beginPath();
            if(up){ctx.moveTo(mx,cy-sz);ctx.lineTo(mx+sz,cy+sz*.4);ctx.lineTo(mx-sz,cy+sz*.4);}else{ctx.moveTo(mx,cy+sz);ctx.lineTo(mx+sz,cy-sz*.4);ctx.lineTo(mx-sz,cy-sz*.4);}
            ctx.closePath();ctx.fill();ctx.stroke();}
          ctx.shadowBlur=0;}
        const lab=fwdTxt(F),ly=F.dir>0?ye-(F.lvl*(10)+14):F.dir<0?ye+(F.lvl*10+14):ye-16;
        ctx.font='700 10px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';const tw=ctx.measureText(lab).width;
        const lx=Math.min(mx,(series.priceScale().width()?chart.timeScale().width():mx+tw)-tw/2-4);
        ctx.fillStyle='rgba(15,17,21,.8)';ctx.fillRect(lx-tw/2-4,ly-7,tw+8,14);ctx.fillStyle=F.dir===0?'#eceff1':F.dir>0?'#00e676':'#ff1744';ctx.fillText(lab,lx,ly);}}}
  ctx.restore();}

/* ---------- liquidaciones en tiempo real (Binance + OKX + Bybit) ---------- */
const LQX={ev:[],okv:{},px:{key:'',t:0,d:[]},chart:null,sL:null,sS:null,sP:null,lastR:0};
const lqBase=s=>String(s||'').toUpperCase().replace(/[-_](USDT|USDC|USD)(-SWAP)?$/,'').replace(/(USDT|USDC|BUSD)$/,'').replace(/^1000+/,'');
function lqAdd(e){if(!(e.usd>0)||!e.t)return;LQX.ev.push(e);if(LQX.ev.length>30000)LQX.ev.splice(0,LQX.ev.length-30000);}
function lqConn(){
  const bn=()=>{const w=new WebSocket('wss://fstream.binance.com/market/ws/!forceOrder@arr');
    w.onmessage=e=>{try{const o=JSON.parse(e.data).o;if(!o)return;const p=+o.ap||+o.p,q=+o.z||+o.q;lqAdd({t:+o.T,sym:lqBase(o.s),p,usd:p*q,side:o.S==='SELL'?'L':'S',ex:'Binance'});}catch(x){}};
    w.onclose=()=>setTimeout(bn,5000);};
  const ok=()=>{const w=new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
    w.onopen=()=>{w.send(JSON.stringify({op:'subscribe',args:[{channel:'liquidation-orders',instType:'SWAP'}]}));w._pi=setInterval(()=>{try{w.send('ping')}catch(x){}},25000);};
    w.onmessage=e=>{if(e.data==='pong')return;try{const d=JSON.parse(e.data);for(const x of d.data||[])for(const z of x.details||[])lqAdd(lqOkx(x.instId,z));}catch(x){}};
    w.onclose=()=>{clearInterval(w._pi);setTimeout(ok,5000);};};
  const by=()=>{const w=new WebSocket('wss://stream.bybit.com/v5/public/linear');
    w.onopen=()=>{const L=['BTC','ETH','SOL','XRP','DOGE','BNB','ADA','SUI','LINK','AVAX'].map(x=>'allLiquidation.'+x+'USDT');w.send(JSON.stringify({op:'subscribe',args:L}));w._pi=setInterval(()=>{try{w.send('{"op":"ping"}')}catch(x){}},20000);};
    w.onmessage=e=>{try{const d=JSON.parse(e.data);if(!String(d.topic||'').startsWith('allLiquidation'))return;for(const x of [].concat(d.data||[]))lqAdd({t:+x.T,sym:lqBase(x.s),p:+x.p,usd:+x.p*+x.v,side:x.S==='Buy'?'L':'S',ex:'Bybit'});}catch(x){}};
    w.onclose=()=>{clearInterval(w._pi);setTimeout(by,5000);};};
  bn();ok();by();
}
function lqOkx(instId,z){const iv=LQX.okv[instId],px=+z.bkPx,sz=+z.sz;let usd=null;
  if(iv)usd=iv.cc==='USD'?sz*iv.v:sz*iv.v*px;else usd=sz*px*(instId.startsWith('BTC')?.01:instId.startsWith('ETH')?.1:1);
  const side=z.posSide==='long'?'L':z.posSide==='short'?'S':(z.side==='sell'?'L':'S');return {t:+z.ts,sym:lqBase(instId),p:px,usd,side,ex:'OKX'};}
async function lqInit(){
  const ins=await safe(getJ('https://www.okx.com/api/v5/public/instruments?instType=SWAP',15000));
  if(ins&&ins.data)for(const x of ins.data)LQX.okv[x.instId]={v:+x.ctVal*(+x.ctMult||1),cc:x.ctValCcy};
  for(const f of ['BTC-USDT','ETH-USDT','SOL-USDT','XRP-USDT','DOGE-USDT']){const r=await safe(getJ(`https://www.okx.com/api/v5/public/liquidation-orders?instType=SWAP&state=filled&instFamily=${f}`,12000));
    if(r&&r.data)for(const x of r.data)for(const z of x.details||[])lqAdd(lqOkx(x.instId||f+'-SWAP',z));await new Promise(q=>setTimeout(q,250));}
  LQX.ev.sort((a,b)=>a.t-b.t);lqConn();renderLqx(true);
}
/* ---- mapa de calor de liquidaciones (estilo mapas profesionales): precio vertical, tiempo horizontal ----
   Cada celda = liquidez estimada a liquidar en ese precio en ese momento (modelo de interés abierto + volumen
   de Binance, Bybit, OKX y BingX). Verde = longs (debajo del precio) · Rojo = shorts (encima).
   Cuanto más liquidez junta, más intenso el color. Burbujas = liquidaciones reales que ocurrieron. */
const mkRamp=st=>{const out=[];for(let i=0;i<256;i++){const t=i/255;let j=0;while(j<st.length-2&&t>st[j+1][0])j++;const [t0,c0]=st[j],[t1,c1]=st[j+1],u=(t-t0)/((t1-t0)||1);out.push(c0.map((v,q)=>Math.round(v+(c1[q]-v)*Math.min(1,Math.max(0,u)))));}return out;};
const RAMP={L:mkRamp([[0,[14,34,26]],[.25,[6,92,52]],[.55,[0,170,88]],[.8,[0,230,118]],[1,[150,255,195]]]),
            S:mkRamp([[0,[38,14,20]],[.25,[110,16,36]],[.55,[200,22,52]],[.8,[255,23,68]],[1,[255,150,160]]])};
/* gráfico de liquidaciones fácil de leer: velas a la izquierda y, a la derecha, cuánto se liquidaría en cada precio
   (rojo = shorts arriba del precio, verde = longs abajo). Los niveles más fuertes se marcan como bandas sobre las velas.
   Se puede mover (arrastrar), hacer zoom (rueda / pellizco) y marcar líneas. */
let lqGeo=null,LV={key:'',span:0,r:0,auto:true,a:0,b:0},LT='move',LTP=null,lqRaf=0;
let LL={};try{LL=JSON.parse(localStorage.getItem('cv_lqlines')||'{}')||{};}catch(e){}
const saveLL=()=>{try{localStorage.setItem('cv_lqlines',JSON.stringify(LL))}catch(e){}};
const lqReq=()=>{if(!lqRaf)lqRaf=requestAnimationFrame(()=>{lqRaf=0;drawLqHeat();});};
const lqIdx=t=>{const n=candles.length;if(!n)return 0;const ms=TF_MS[tf]||36e5;if(t>=candles[n-1].t)return n-1+(t-candles[n-1].t)/ms;if(t<=candles[0].t)return (t-candles[0].t)/ms;
  let a=0,b=n-1;while(a<b){const m=(a+b+1)>>1;if(candles[m].t<=t)a=m;else b=m-1;}return a+(t-candles[a].t)/ms;};
const lqTime=x=>{const n=candles.length,ms=TF_MS[tf]||36e5,i=Math.floor(x);if(i>=n-1)return candles[n-1].t+(x-(n-1))*ms;if(i<0)return candles[0].t+x*ms;return candles[i].t+(x-i)*ms;};
function drawLqHeat(){
  const wrap=$('lqChart');if(!wrap)return;let cv=$('lqCanvas');
  if(!cv){wrap.innerHTML='<canvas id="lqCanvas"></canvas><div class="lqx-tip" id="lqTip" hidden></div>'+
    '<div class="lqx-tools"><button data-t="move" class="on" title="Mover y hacer zoom">✋</button><button data-t="h" title="Línea horizontal">─</button><button data-t="t" title="Línea de tendencia (2 toques)">╱</button><button data-t="clr" title="Borrar mis líneas de esta moneda">🗑</button><button data-t="rst" title="Volver a la vista inicial">↺</button></div>';
    cv=$('lqCanvas');lqHover(cv);
    wrap.querySelector('.lqx-tools').onclick=e=>{const b=e.target.closest('button');if(!b)return;const t=b.dataset.t;
      if(t==='clr'){delete LL[lqBase(symbol)];saveLL();}else if(t==='rst'){LV.key='';}else{LT=t;LTP=null;}
      wrap.querySelectorAll('.lqx-tools button').forEach(x=>x.classList.toggle('on',x.dataset.t===LT));wrap.classList.toggle('draw',LT!=='move');lqReq();};}
  const W=wrap.clientWidth,H=wrap.clientHeight;if(W<50||H<50)return;const dpr=Math.min(2,devicePixelRatio||1);
  if(cv.width!==Math.round(W*dpr)||cv.height!==Math.round(H*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cv.style.width=W+'px';cv.style.height=H+'px';}
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#000000';g.fillRect(0,0,W,H);
  const msg=t=>{g.fillStyle='#7c8394';g.font='13px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,W/2,H/2);lqGeo=null;};
  if(!LIQ||!LIQ.colL){msg(FUT&&FUT.none?'Esta moneda no tiene futuros: no hay liquidaciones que mapear.':'Calculando las liquidaciones…');return;}
  const n=Math.min(LIQ.n,candles.length);if(n<20){msg('Cargando velas…');return;}
  const padB=18,padT=20,axW=58,profW=Math.round(Math.max(96,Math.min(250,W*.3))),pw=W-axW-profW,ph=H-padB,xP=pw+axW,key=symbol+'|'+tf;
  if(LV.key!==key){const sp=Math.min(n,Math.max(25,Math.floor(pw/8)));LV={key,span:sp,r:sp*.04,auto:true,a:0,b:0};}
  LV.span=Math.max(15,Math.min(n+40,LV.span));LV.r=Math.max(-n+10,Math.min(LV.span*.8,LV.r));
  const x1=n-1+LV.r,x0=x1-LV.span,cw=pw/LV.span,X=i=>(i-x0)*cw,cp=candles[n-1].close;
  const vi0=Math.max(0,Math.floor(x0)),vi1=Math.min(n-1,Math.ceil(x1));
  if(LV.auto){let lo=cp*.94,hi=cp*1.06;for(let i=vi0;i<=vi1;i++){lo=Math.min(lo,candles[i].low);hi=Math.max(hi,candles[i].high);}LV.a=Math.log(lo*.99);LV.b=Math.log(hi*1.01);}
  const A=LV.a,B=LV.b,Y=p=>padT+(ph-padT)*(1-(Math.log(p)-A)/(B-A)),P=y=>Math.exp(B-((y-padT)/(ph-padT))*(B-A)),cy=Y(cp);
  // cuánto se liquidaría en cada nivel de precio (lo que queda pendiente ahora)
  const {colL,colS,step,lnLo,nb,bin}=LIQ,cL=colL[n-1],cS=colS[n-1],kTop=bin(P(padT)),kBot=bin(P(ph)),nbv=Math.max(1,kTop-kBot+1);
  const rows=Math.max(8,Math.min(nbv,Math.floor((ph-padT)/6),70)),rh=(ph-padT)/rows,RL=new Float64Array(rows),RS=new Float64Array(rows);
  for(let k=kBot;k<=kTop;k++){const pc=Math.exp(lnLo+(k+.5)*step),r=Math.floor((Y(pc)-padT)/rh);if(r<0||r>=rows)continue;if(pc>=cp)RS[r]+=cS[k];else RL[r]+=cL[k];}
  let mx=0;for(let r=0;r<rows;r++)mx=Math.max(mx,RL[r],RS[r]);
  const top=(arr,cnt)=>[...arr].map((v,r)=>[v,r]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,cnt);
  const tS=top(RS,3),tL=top(RL,3);
  // guías de precio
  g.strokeStyle='rgba(255,255,255,.05)';g.lineWidth=1;for(let j=1;j<5;j++){const y=padT+(ph-padT)*j/5;g.beginPath();g.moveTo(0,y);g.lineTo(pw,y);g.stroke();}
  // bandas de los niveles más fuertes sobre las velas
  g.font='600 11px system-ui,sans-serif';g.textBaseline='middle';
  const band=(r,v,isS,rank)=>{const y=padT+r*rh,col=isS?'255,23,68':'0,230,118',a=rank===0?.22:.12;g.fillStyle=`rgba(${col},${a})`;g.fillRect(0,y,pw,Math.max(3,rh));
    g.strokeStyle=`rgba(${col},${rank===0?.9:.5})`;g.setLineDash(rank===0?[]:[4,4]);g.beginPath();g.moveTo(0,y+rh/2);g.lineTo(W,y+rh/2);g.stroke();g.setLineDash([]);
    if(rank===0){const p=P(y+rh/2),t=`${isS?'▲':'▼'} ${fp(p)} (${fpct((p/cp-1)*100)}) · ${fusdS(v)} en ${isS?'shorts':'longs'}`,tw=g.measureText(t).width;
      g.fillStyle='rgba(15,17,21,.85)';g.fillRect(6,y+rh/2-9,tw+10,18);g.fillStyle=isS?'#ff8a80':'#69f0ae';g.textAlign='left';g.fillText(t,11,y+rh/2);}};
  tS.forEach(([v,r],i)=>band(r,v,true,i));tL.forEach(([v,r],i)=>band(r,v,false,i));
  // velas (neutras para no confundir con los colores de liquidación)
  const bw=Math.max(1,cw*.62);
  for(let i=vi0;i<=vi1;i++){const b=candles[i],x=X(i)+cw/2;if(x<-cw||x>pw+cw)continue;const up=b.close>=b.open,yo=Y(b.open),yc=Y(b.close);
    g.strokeStyle=up?'#f5f7fa':'#9aa0ae';g.lineWidth=1;g.beginPath();g.moveTo(Math.round(x)+.5,Y(b.high));g.lineTo(Math.round(x)+.5,Y(b.low));g.stroke();
    if(cw>=3){const yT=Math.min(yo,yc),hh=Math.max(1,Math.abs(yc-yo));g.fillStyle=up?'#f5f7fa':'#2a2f3a';g.fillRect(x-bw/2,yT,bw,hh);if(!up){g.strokeStyle='#9aa0ae';g.strokeRect(x-bw/2+.5,yT+.5,bw-1,Math.max(0,hh-1));}}}
  // liquidaciones reales recientes de esta moneda (puntos chicos)
  const base=lqBase(symbol),tA=lqTime(x0),evs=LQX.ev.filter(e=>e.sym===base&&e.t>=tA);let bm=0;for(const e of evs)bm=Math.max(bm,e.usd);
  for(const e of evs){const x=X(lqIdx(e.t)+.5),y=Y(e.p);if(x<0||x>pw||y<padT||y>ph)continue;g.beginPath();g.arc(x,y,2+6*Math.sqrt(e.usd/(bm||1)),0,7);g.fillStyle=e.side==='L'?'rgba(0,230,118,.75)':'rgba(255,23,68,.75)';g.fill();}
  // líneas del usuario
  const ls=LL[base]||[],tmp=LTP&&LTP.p2?[{type:'t',t1:LTP.t1,p1:LTP.p1,t2:LTP.t2,p2:LTP.p2,tmp:1}]:[];
  g.lineWidth=1.6;
  for(const L of ls.concat(tmp)){g.strokeStyle=L.tmp?'rgba(255,209,102,.6)':'#ffd166';g.fillStyle='#ffd166';
    if(L.type==='h'){const y=Y(L.p);if(y<padT||y>ph)continue;g.beginPath();g.moveTo(0,y);g.lineTo(pw,y);g.stroke();}
    else{const xa=X(lqIdx(L.t1)+.5),ya=Y(L.p1),xb=X(lqIdx(L.t2)+.5),yb=Y(L.p2);g.beginPath();g.moveTo(xa,ya);g.lineTo(xb,yb);g.stroke();for(const [x,y] of [[xa,ya],[xb,yb]]){g.beginPath();g.arc(x,y,3,0,7);g.fill();}}}
  if(LTP&&!LTP.p2){g.fillStyle='#ffd166';g.beginPath();g.arc(X(lqIdx(LTP.t1)+.5),Y(LTP.p1),4,0,7);g.fill();}
  // barras de liquidación (derecha)
  g.fillStyle='#000000';g.fillRect(pw,0,W-pw,H);g.fillStyle='#0c0c0e';g.fillRect(xP,padT,profW,ph-padT);
  if(mx>0)for(let r=0;r<rows;r++){const y=padT+r*rh,hh=Math.max(1,rh-1);
    if(RS[r]>0){const w=RS[r]/mx*(profW-6),k=.35+.65*RS[r]/mx;g.fillStyle=`rgba(255,23,68,${k})`;g.fillRect(xP,y,w,hh);}
    if(RL[r]>0){const w=RL[r]/mx*(profW-6),k=.35+.65*RL[r]/mx;g.fillStyle=`rgba(0,230,118,${k})`;g.fillRect(xP,y,w,hh);}}
  g.font='700 10px system-ui,sans-serif';g.textAlign='right';
  const labs=[];for(const [v,r] of [tS[0],tL[0],tS[1],tL[1],tS[2],tL[2]].filter(Boolean)){const y=padT+r*rh+rh/2;if(labs.some(q=>Math.abs(q-y)<13))continue;labs.push(y);const w=v/mx*(profW-6),t=fusdS(v);g.fillStyle='#f5f7fa';if(w>g.measureText(t).width+8)g.fillText(t,xP+w-4,y);else{g.textAlign='left';g.fillText(t,xP+w+4,y);g.textAlign='right';}}
  // precio actual
  g.strokeStyle='rgba(232,234,240,.8)';g.setLineDash([4,4]);g.lineWidth=1;g.beginPath();g.moveTo(0,cy);g.lineTo(W,cy);g.stroke();g.setLineDash([]);
  // ejes y títulos
  g.font='10px system-ui,sans-serif';g.fillStyle='#9aa0ae';g.textAlign='left';g.textBaseline='middle';
  for(let j=0;j<=5;j++){const y=padT+(ph-padT)*j/5;g.fillText(fp(P(y)),pw+4,Math.min(ph-6,Math.max(padT+6,y)));}
  for(const L of ls)if(L.type==='h'){const y=Y(L.p);if(y<padT||y>ph)continue;g.fillStyle='#ffd166';g.fillRect(pw+1,y-8,axW-2,16);g.fillStyle='#000000';g.font='700 10px system-ui,sans-serif';g.fillText(fp(L.p),pw+4,y);g.font='10px system-ui,sans-serif';}
  if(cy>=padT&&cy<=ph){g.fillStyle='#e8eaf0';g.fillRect(pw+1,cy-8,axW-2,16);g.fillStyle='#000000';g.font='700 10px system-ui,sans-serif';g.fillText(fp(cp),pw+4,cy);}
  g.font='600 10px system-ui,sans-serif';g.fillStyle='#ff8a80';g.textAlign='left';g.fillText('▲ shorts si sube',xP+2,9);g.fillStyle='#69f0ae';g.textAlign='left';g.fillText('▼ longs si baja',xP+2,ph+10);
  g.fillStyle='#9aa0ae';g.font='10px system-ui,sans-serif';g.textAlign='center';
  const intra=['1m','3m','5m','15m','30m','1h','2h','4h'].includes(tf),nL=Math.max(1,Math.min(5,Math.floor(pw/110))),p2=v=>String(v).padStart(2,'0');
  for(let j=0;j<nL;j++){const xi=x0+LV.span*(j+.5)/nL,dt=new Date(lqTime(xi)),lab=`${dt.getDate()}/${dt.getMonth()+1}`+(intra?` ${p2(dt.getHours())}:${p2(dt.getMinutes())}`:'');g.fillText(lab,X(xi),ph+10);}
  lqGeo={x0,cw,pw,ph,padT,P,n,X,xP,rows,rh,RL,RS,cp};
}
/* resumen en palabras: cuánto hay arriba y abajo y dónde está el nivel más fuerte */
function lqSummary(){const el=$('lqRead');if(!el)return;if(!LIQ||!LIQ.colL||!candles.length){el.innerHTML='';return;}
  const n=Math.min(LIQ.n,candles.length),cp=candles[n-1].close,cL=LIQ.colL[n-1],cS=LIQ.colS[n-1],{bin,lnLo,step}=LIQ,up=new Map(),dn=new Map();let tU=0,tD=0;
  for(let k=bin(cp*.92);k<=bin(cp*1.08);k++){const p=Math.exp(lnLo+(k+.5)*step),d=p/cp-1,b=Math.round(d/.005);
    if(d>=0){up.set(b,(up.get(b)||0)+cS[k]);if(d<=.08)tU+=cS[k];}else{dn.set(b,(dn.get(b)||0)+cL[k]);if(d>=-.08)tD+=cL[k];}}
  const best=m=>[...m.entries()].sort((a,b)=>b[1]-a[1])[0]||[0,0],[bu,vu]=best(up),[bd,vd]=best(dn),pu=cp*(1+bu*.005),pd=cp*(1+bd*.005);
  const rd=tU+tD<1?'Todavía no hay datos suficientes.':tU>tD*1.3?`Hay más liquidez <b class="dn">arriba</b>: el precio suele ir a buscarla, posible subida hacia ${fp(pu)}.`:tD>tU*1.3?`Hay más liquidez <b class="up">abajo</b>: posible barrida hacia ${fp(pd)} antes de seguir.`:'Liquidez pareja arriba y abajo: no hay un imán claro.';
  el.innerHTML=`<div class="lqr s"><small>▲ Si el precio SUBE (hasta +8 %)</small><b>${fusdS(tU)}</b><span>en shorts liquidados · nivel más fuerte <b>${fp(pu)}</b> (${fpct(bu*.5)}): ${fusdS(vu)}</span></div>
    <div class="lqr l"><small>▼ Si el precio BAJA (hasta −8 %)</small><b>${fusdS(tD)}</b><span>en longs liquidados · nivel más fuerte <b>${fp(pd)}</b> (${fpct(bd*.5)}): ${fusdS(vd)}</span></div>
    <div class="lqr r"><small>Lectura rápida</small><span>${rd} <i class="mut">No es garantía.</i></span></div>`;}
function lqHover(cv){const tip=$('lqTip'),wrap=$('lqChart'),pts=new Map();let drag=null,pinch=null,moved=false;
  const loc=e=>{const r=cv.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  const show=(x,y)=>{const G=lqGeo;if(!G||y<G.padT||y>G.ph||x<0){tip.hidden=true;return;}
    const p=G.P(y),r=Math.min(G.rows-1,Math.max(0,Math.floor((y-G.padT)/G.rh))),S=p>=G.cp,v=S?G.RS[r]:G.RL[r];
    tip.innerHTML=`<b>${fp(p)} <span class="mut">(${fpct((p/G.cp-1)*100)})</span></b><span class="${S?'dn':'up'}">Si ${S?'sube':'baja'} hasta acá se liquidan ≈ ${fusdS(v)} en ${S?'shorts':'longs'}</span>`;tip.hidden=false;
    tip.style.left=Math.max(4,Math.min(x+12,cv.clientWidth-200))+'px';tip.style.top=Math.max(4,Math.min(y+12,G.ph-50))+'px';};
  const zoomT=(f,x)=>{const G=lqGeo;if(!G)return;const xi=G.x0+x/G.cw,ns=Math.max(15,Math.min(G.n+40,LV.span*f)),nx0=xi-(x/G.pw)*ns;LV.span=ns;LV.r=nx0+ns-(G.n-1);};
  const zoomP=(f,y)=>{const G=lqGeo;if(!G)return;const lp=Math.log(G.P(y));LV.auto=false;LV.a=lp-(lp-LV.a)*f;LV.b=lp+(LV.b-lp)*f;};
  cv.addEventListener('wheel',e=>{if(!lqGeo)return;e.preventDefault();const {x,y}=loc(e),f=Math.exp(Math.max(-1,Math.min(1,e.deltaY*.0015)));
    if(x>lqGeo.pw||e.shiftKey)zoomP(f,y);else zoomT(f,x);tip.hidden=true;lqReq();},{passive:false});
  cv.addEventListener('dblclick',()=>{LV.key='';lqReq();});
  cv.addEventListener('pointerdown',e=>{const G=lqGeo;if(!G)return;const p=loc(e);pts.set(e.pointerId,p);moved=false;
    if(LT!=='move'&&pts.size===1&&p.x<=G.pw){const t=lqTime(G.x0+p.x/G.cw-.5),pr=G.P(p.y),b=lqBase(symbol);
      if(LT==='h'){(LL[b]=LL[b]||[]).push({type:'h',p:pr});if(LL[b].length>30)LL[b].shift();saveLL();LT='move';}
      else if(!LTP)LTP={t1:t,p1:pr};else{(LL[b]=LL[b]||[]).push({type:'t',t1:LTP.t1,p1:LTP.p1,t2:t,p2:pr});if(LL[b].length>30)LL[b].shift();saveLL();LTP=null;LT='move';}
      wrap.querySelectorAll('.lqx-tools button').forEach(x=>x.classList.toggle('on',x.dataset.t===LT));wrap.classList.toggle('draw',LT!=='move');lqReq();return;}
    try{cv.setPointerCapture(e.pointerId);}catch(_){}
    if(pts.size===2){const [a,b]=[...pts.values()];pinch={dx:Math.max(20,Math.abs(a.x-b.x)),dy:Math.max(20,Math.abs(a.y-b.y)),span:LV.span,r:LV.r,a:LV.a,b:LV.b,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};drag=null;}
    else drag={x:p.x,y:p.y,r:LV.r,a:LV.a,b:LV.b,axis:p.x>G.pw};});
  cv.addEventListener('pointermove',e=>{const G=lqGeo;if(!G)return;const p=loc(e);
    if(LTP&&LT==='t'){LTP.t2=lqTime(G.x0+Math.min(p.x,G.pw)/G.cw-.5);LTP.p2=G.P(p.y);lqReq();return;}
    if(!pts.has(e.pointerId)){if(e.pointerType==='mouse')show(p.x,p.y);return;}
    pts.set(e.pointerId,p);
    if(pinch&&pts.size>=2){const [a,b]=[...pts.values()],fx=pinch.dx/Math.max(20,Math.abs(a.x-b.x)),fy=pinch.dy/Math.max(20,Math.abs(a.y-b.y));
      LV.span=pinch.span;LV.r=pinch.r;zoomT(fx,Math.min(pinch.cx,G.pw));if(Math.abs(fy-1)>.15){LV.a=pinch.a;LV.b=pinch.b;zoomP(fy,pinch.cy);}moved=true;tip.hidden=true;lqReq();return;}
    if(!drag)return;const dx=p.x-drag.x,dy=p.y-drag.y;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;if(!moved)return;tip.hidden=true;
    if(drag.axis){LV.a=drag.a;LV.b=drag.b;zoomP(Math.exp(dy*.006),(G.ph+G.padT)/2);}
    else{LV.r=drag.r-dx/G.cw;if(Math.abs(dy)>2||!LV.auto){const s=dy/(G.ph-G.padT)*(drag.b-drag.a);LV.auto=false;LV.a=drag.a+s;LV.b=drag.b+s;}}
    lqReq();});
  const up=e=>{const p=pts.get(e.pointerId);pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size){if(!moved&&p&&e.pointerType!=='mouse'){show(p.x,p.y);setTimeout(()=>{tip.hidden=true;},2200);}drag=null;}};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('mouseleave',()=>{tip.hidden=true;});}
const fusdS=v=>'$'+(v>=1e9?(v/1e9).toFixed(2)+' B':v>=1e6?(v/1e6).toFixed(2)+' M':v>=1e3?(v/1e3).toFixed(1)+' K':v.toFixed(0));
async function renderLqx(force){
  {const ob=$('obBox');if(ob)ob.hidden=mode==='a';}
  const box=$('lqBox');if(!box)return;box.hidden=mode==='a';if(mode==='a')return;
  if(!force&&Date.now()-LQX.lastR<1800)return;LQX.lastR=Date.now();
  if(FUT&&!FUT.none&&candles.length&&(!LIQ||liqDirty)&&performance.now()-liqLast>1500)computeLiq();
  drawLqHeat();lqSummary();
  const win=+$('lqWin').value,scope=$('lqScope').value,base=scope==='sym'?lqBase(symbol):null,now=Date.now(),t0=now-win*6e4;
  const ev=LQX.ev.filter(e=>e.t>=t0&&(!base||e.sym===base));
  const tL=ev.filter(e=>e.side==='L').reduce((a,e)=>a+e.usd,0),tS=ev.filter(e=>e.side==='S').reduce((a,e)=>a+e.usd,0),tot=tL+tS;
  const e5=ev.filter(e=>e.t>=now-5*6e4),l5=e5.filter(e=>e.side==='L').reduce((a,e)=>a+e.usd,0),s5=e5.filter(e=>e.side==='S').reduce((a,e)=>a+e.usd,0);
  const big=ev.reduce((m,e)=>!m||e.usd>m.usd?e:m,null);
  const read=tot<1e3?'sin movimiento':tL>tS*1.5?'dominan longs liquidados: presión bajista':tS>tL*1.5?'dominan shorts liquidados: presión alcista':'equilibrado';
  $('lqSub').textContent=`· mapa de ${lqBase(symbol)} en ${TFS.find(x=>x[0]===tf)?.[1]||tf} · liquidaciones reales (${base?base:'todo el mercado'}, ${win>=60?win/60+' h':win+' min'}): ${read}`;
  $('lqSum').innerHTML=`<div>Longs liquidados<b class="up">${fusdS(tL)}</b></div><div>Shorts liquidados<b class="dn">${fusdS(tS)}</b></div>
    <div>Últimos 5 min<b><span class="up">${fusdS(l5)}</span> · <span class="dn">${fusdS(s5)}</span></b></div>
    <div>Mayor liquidación<b class="${big&&big.side==='L'?'up':'dn'}">${big?fusdS(big.usd)+' '+big.sym:'—'}</b><span class="lqx-bar"><i style="width:${tot?tL/tot*100:50}%;background:#00e676"></i><i style="width:${tot?tS/tot*100:50}%;background:#ff1744"></i></span></div>`;
  if(!base){const by=new Map();for(const e of ev){const o=by.get(e.sym)||{L:0,S:0};o[e.side]+=e.usd;by.set(e.sym,o);}
    const top=[...by.entries()].sort((a,b)=>(b[1].L+b[1].S)-(a[1].L+a[1].S)).slice(0,7);
    $('lqTop').innerHTML=top.map(([k,o])=>`<div class="lqx-row"><b>${esc(k)}</b><span class="lqx-bar" style="margin:0"><i style="width:${(o.L/(o.L+o.S))*100}%;background:#00e676"></i><i style="width:${(o.S/(o.L+o.S))*100}%;background:#ff1744"></i></span><span class="up">${fusdS(o.L)}</span><span class="dn">${fusdS(o.S)}</span></div>`).join('')||'<div class="mut">Sin liquidaciones en esta ventana.</div>';}
  else $('lqTop').innerHTML=`<div class="mut">Mostrando solo ${esc(base)}. Cambia a «Todo el mercado» para ver el ranking.</div>`;
  const minU=base?2e3:2e4,feed=ev.filter(e=>e.usd>=minU).slice(-10).reverse();
  $('lqFeed').innerHTML=feed.map(e=>`<div class="lqx-feed"><span class="mut">${new Date(e.t).toLocaleTimeString('es-ES')}</span><b>${esc(e.sym)}</b><span class="${e.side==='L'?'up':'dn'}">${e.side==='L'?'Long liquidado':'Short liquidado'} <span class="mut">${e.ex}</span></span><b class="${e.side==='L'?'up':'dn'}">${fusdS(e.usd)}</b></div>`).join('')||'<div class="mut">Esperando liquidaciones…</div>';
}
$('lqWin').onchange=$('lqScope').onchange=()=>renderLqx(true);
/* ---------- 📚 LIBRO DE ÓRDENES en vivo (Binance spot; futuros para las monedas que solo están ahí) ----------
   Escalera agrupada por precio, profundidad acumulada a ±2 %, desequilibrio a ±0,5 / 1 / 2 %, paredes grandes y diferencia compra/venta.
   Es información para mirar: no entra en las señales. El bot de Telegram guarda una foto por hora de las 30 con más volumen para medir si sirve. */
var OB={sym:null,d:null,t:0,busy:false,step:0,timer:null};
function obStepAuto(px){const raw=px*.0005,p=Math.pow(10,Math.floor(Math.log10(raw))),m=raw/p;return (m<2?1:m<5?2:5)*p;}
function obGroup(levels,step,side){const m=new Map();for(const [p,q] of levels){const k=side>0?Math.floor(+p/step)*step:Math.ceil(+p/step)*step;m.set(k,(m.get(k)||0)+ +q);}
  return [...m.entries()].sort((a,b)=>side>0?b[0]-a[0]:a[0]-b[0]);}
function obStats(d){const bb=+d.bids[0][0],ba=+d.asks[0][0],mid=(bb+ba)/2,within=(L,pc,s)=>L.reduce((a,[p,q])=>a+(s>0?(+p>=mid*(1-pc)):(+p<=mid*(1+pc)))*p*q,0);
  const imb=pc=>{const B=within(d.bids,pc,1),A=within(d.asks,pc,-1);return {B,A,i:(B-A)/((B+A)||1)};};
  return {bb,ba,mid,spr:(ba-bb)/mid*1e4,i05:imb(.005),i1:imb(.01),i2:imb(.02)};}
async function obLoad(){if(OB.busy||mode==='a'||document.hidden)return;const box=$('obBox');if(!box||box.hidden)return;const r=box.getBoundingClientRect();if(r.bottom<-200||r.top>innerHeight+400)return;
  OB.busy=true;const s=symbol,t=tickers[s];
  try{const d=await getJ(t&&t.fut?`${FAPI}/fapi/v1/depth?symbol=${s}&limit=1000`:`${API}/depth?symbol=${s}&limit=1000`);if(s!==symbol)return;if(!d||!d.bids||!d.bids.length)throw 0;
    if(OB.sym!==s){OB.sym=s;OB.step=0;}OB.d=d;OB.t=Date.now();obRender();}
  catch(e){const el=$('obBody');if(el&&!OB.d)el.innerHTML='<div class="mut">No se pudo leer el libro de órdenes de esta moneda.</div>';}finally{OB.busy=false;}}
function obRender(){const d=OB.d;if(!d)return;const S=obStats(d),step=OB.step||obStepAuto(S.mid),B=obGroup(d.bids,step,1).slice(0,14),A=obGroup(d.asks,step,-1).slice(0,14);
  const mx=Math.max(...B.map(x=>x[1]*x[0]),...A.map(x=>x[1]*x[0]),1);let cb=0,ca=0;
  const row=(p,q,side,cum)=>`<div class="ob-r ${side>0?'b':'a'}"><i style="width:${(q*p/mx*100).toFixed(1)}%"></i><span>${fp(p)}</span><span>${fmtUsd(q*p)}</span><span class="mut">${fmtUsd(cum)}</span></div>`;
  const asks=A.map(([p,q])=>{ca+=p*q;return [p,q,ca];}).reverse().map(([p,q,c])=>row(p,q,-1,c)).join(''),bids=B.map(([p,q])=>{cb+=p*q;return row(p,q,1,cb);}).join('');
  /* profundidad acumulada a ±2 % */
  const W=520,H=150,lo=S.mid*.98,hi=S.mid*1.02,X=p=>((p-lo)/(hi-lo)*W).toFixed(1);let sB=0,sA=0;const pb=[],pa=[];
  for(const [p,q] of d.bids){if(+p<lo)break;sB+=p*q;pb.push([+p,sB]);}for(const [p,q] of d.asks){if(+p>hi)break;sA+=p*q;pa.push([+p,sA]);}
  const top=Math.max(sB,sA,1),Y=v=>(H-v/top*(H-8)).toFixed(1),path=(L,start)=>L.length?`M${X(start)},${H} `+L.map(([p,v])=>`L${X(p)},${Y(v)}`).join(' ')+` L${X(L.at(-1)[0])},${H} Z`:'';
  /* paredes: los niveles más grandes a ±2 % */
  const walls=[...d.bids.filter(([p])=>+p>=lo).map(([p,q])=>[+p,p*q,1]),...d.asks.filter(([p])=>+p<=hi).map(([p,q])=>[+p,p*q,-1])].sort((a,b)=>b[1]-a[1]).slice(0,4);
  const ib=x=>`<b class="${x.i>.2?'up':x.i<-.2?'dn':''}">${x.i>=0?'+':''}${Math.round(x.i*100)} %</b>`,M=typeof IAM!=='undefined'&&IAM&&IAM.libro;
  $('obSub').textContent=`· ${symbol.replace('USDT','')} · agrupado cada ${fp(step)} · ${new Date(OB.t).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`;
  $('obBody').innerHTML=`<div class="lqx-sum"><div>Desequilibrio ±0,5 %${ib(S.i05)}<small>compras ${fmtUsd(S.i05.B)} · ventas ${fmtUsd(S.i05.A)}</small></div><div>Desequilibrio ±1 %${ib(S.i1)}<small>compras ${fmtUsd(S.i1.B)} · ventas ${fmtUsd(S.i1.A)}</small></div>
      <div>Desequilibrio ±2 %${ib(S.i2)}<small>compras ${fmtUsd(S.i2.B)} · ventas ${fmtUsd(S.i2.A)}</small></div><div>Diferencia compra/venta<b>${iaD(S.spr)} pb</b><small>${S.spr<2?'muy líquida':S.spr<10?'normal':'poca liquidez: cuidado con el deslizamiento'}</small></div></div>
    <div class="ob-g"><div class="ob-l"><div class="ob-r h"><span>Precio</span><span>Tamaño</span><span>Acumulado</span></div>${asks}<div class="ob-mid">${fp(S.mid)} <small>precio medio</small></div>${bids}</div>
      <div><svg class="ob-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${path(pb,S.mid)}" fill="rgba(38,166,154,.28)" stroke="#20b26c" stroke-width="1.2"/><path d="${path(pa,S.mid)}" fill="rgba(239,83,80,.25)" stroke="#ef454a" stroke-width="1.2"/><line x1="${X(S.mid)}" x2="${X(S.mid)}" y1="0" y2="${H}" stroke="#888" stroke-dasharray="3 3"/></svg>
        <div class="ob-ax"><span>${fp(lo)} (−2 %)</span><span>${fp(S.mid)}</span><span>${fp(hi)} (+2 %)</span></div>
        <div class="ob-w"><b>Paredes más grandes (±2 %)</b>${walls.map(([p,v,s])=>`<div><span class="${s>0?'up':'dn'}">${s>0?'compra':'venta'}</span> en ${fp(p)} <span class="mut">(${fpct((p/S.mid-1)*100)})</span> · ${fmtUsd(v)}</div>`).join('')}</div>
        <div class="ob-n">${S.i1.i>.2?'Hay más compradores esperando cerca del precio: suele frenar las caídas, pero las paredes se pueden retirar en segundos.':S.i1.i<-.2?'Hay más vendedores esperando cerca del precio: suele frenar las subidas, pero las paredes se pueden retirar en segundos.':'Compras y ventas bastante parejas cerca del precio.'}
          ${M&&M.n?` · Lo medido hasta ahora (${iaD(M.dias)} días, ${M.n} fotos): relación con el precio de la hora siguiente ${M.corr1!=null?iaD(M.corr1):'—'} (0 = no sirve).`:' · El bot guarda una foto por hora para medir si este dato anticipa el precio; todavía no se usa en las señales.'}</div></div></div>`;}
$('obStep').onchange=e=>{const v=e.target.value;OB.step=v==='auto'?0:(OB.d?obStepAuto(obStats(OB.d).mid)*+v:0);obRender();};
setInterval(obLoad,4000);
const lqBigSet=on=>{$('lqBox').classList.toggle('big',on);$('lqBig').hidden=on;document.body.style.overflow=on?'hidden':'';setTimeout(()=>renderLqx(true),60);};
$('lqBig').onclick=()=>lqBigSet(true);$('lqX').onclick=()=>lqBigSet(false);
addEventListener('keydown',e=>{if(e.key==='Escape'&&$('lqBox').classList.contains('big'))lqBigSet(false);});
/* el mapa de liquidaciones grande está oculto: no se descargan ni dibujan sus datos */
/* ---------- barra de accesos directos (celular) ---------- */
function mnavTarget(k){return k==='chart'?$('chartWrap'):k==='thermo'?($('g-svg')?.closest('.dcard')||$('dash')):k==='sig'?$('sigBox'):k==='cic'?$('cicBox'):$('pilBox');}
$('mnav').onclick=e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;if(g==='pil'&&mode==='a')applyMode('medio');
  if(g==='cic'){setView('cic');try{cicRender();acuRender(false);}catch(_){}return;}
  if(g==='sig'||g==='pil'){setView(g);if(g==='pil'&&typeof pilRender==='function')pilRender();return;}
  setView('main');const el=mnavTarget(g);if(el)setTimeout(()=>el.scrollIntoView({behavior:'smooth',block:'start'}),40);};
(function(){const io=new IntersectionObserver(()=>{let best=null,bd=1e9;for(const b of document.querySelectorAll('#mnav [data-go]')){const el=mnavTarget(b.dataset.go);if(!el)continue;const r=el.getBoundingClientRect(),d=Math.abs(r.top-60);if(r.bottom>80&&d<bd){bd=d;best=b;}}
  document.querySelectorAll('#mnav [data-go]').forEach(b=>b.classList.toggle('on',b===best));},{threshold:[0,.25,.5,.75,1]});
  ['chartWrap','dash','sigBox','pilBox','newsBox'].forEach(id=>{const el=$(id);if(el)io.observe(el);});})();

/* ---------- PILOTEAR: seguimiento de una operación propia ----------
   Cargás moneda, dirección, precio de entrada, X y margen. Cada 15 s se leen velas de 15m, 1h y 4h, soportes/resistencias
   (pivotes de 1h), las zonas de liquidez del mapa y la distancia a tu liquidación, y se da una indicación con aviso naranja.
   Reglas probadas con 90 días × 20 criptos (entradas al azar, × 10):
   · SALIR (perdiendo ≥ 20 % del camino a la liquidación, tendencia 15m/1h/4h en contra y ADX de 1h empujando en contra):
     acertó el 54 % y ahorró en promedio 6 % del margen frente a aguantar 24 h.
   · SALVAVIDAS (perdiendo ≥ 30 % del camino, 4h todavía a favor y precio sobre un soporte): volvió al precio promedio
     el 64 % de las veces en 48 h y liquidó el 18 % (sin filtro: 59 % y 21 %).
   · DAR VUELTA (tendencia muy en contra también en 4h): acertó el 51 %, +10,8 % del margen en promedio a 24 h.
   · Con ganancia, cerrar antes de tiempo salió peor que dejarla correr: se aconseja mover el stop a la entrada
     y cerrar solo si la tendencia gira. */
let PIL=[];try{PIL=JSON.parse(localStorage.getItem('cv_pil')||'[]')||[];}catch(e){}
const savePil=()=>{try{localStorage.setItem('cv_pil',JSON.stringify(PIL))}catch(e){}pilCloudMark();};
const PILD={};
/* noviembre 2026: si la operación vino de una captura de Binance, se usan la cantidad y la liquidación exactas que muestra Binance (p.qty, p.bnLiq) */
const pilQty=p=>(p.qty>0?p.qty:p.margin*p.lev/p.entry)+(p.ll?p.ll.margin*p.lev/p.ll.px:0);
const pilAvg=p=>p.qty>0?(p.qty*p.entry+(p.ll?p.ll.margin*p.lev:0))/pilQty(p):(p.margin+(p.ll?p.ll.margin:0))*p.lev/pilQty(p);
/* liquidación: margen aislado = el margen de la operación (más el que le sumaste); cruzado = además el saldo libre de la cuenta.
   Distancia hasta la liquidación = (margen que la sostiene ÷ tamaño de la posición) − margen de mantenimiento (0,5 %). */
const pilNotl=p=>p.qty>0?pilQty(p)*pilAvg(p):(p.margin+(p.ll?p.ll.margin:0))*p.lev;
const pilLiqD=p=>{if(p.bnLiq>0&&!p.ll){const a=pilAvg(p);return Math.max(.001,Math.abs(a-p.bnLiq)/a);}if(p.mt==='cruzado'&&!(p.cuenta>0))return Infinity;const m=p.margin+(p.ll?p.ll.margin:0)+(p.extra||0)+(p.mt==='cruzado'?p.cuenta:0);return Math.max(.001,m/pilNotl(p)-.005);};
const pilLiqPx=p=>{if(p.bnLiq>0&&!p.ll)return p.bnLiq;const L=pilLiqD(p);if(!isFinite(L))return p.dir>0?-Infinity:Infinity;const x=pilAvg(p)*(1-p.dir*L);return p.dir>0&&x<=0?-Infinity:x;};
const fpL=v=>isFinite(v)?fp(v):'sin liquidación a la vista';
const pilMoney=v=>(v>=0?'+':'−')+Math.abs(v).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' USD';
/* temporalidad de PILOTEAR (noviembre 2026): cada operación elige su temporalidad y se puede cambiar después. El análisis usa esa
   temporalidad (soportes, vela de aviso, RSI y ADX), la de abajo para el detalle y la de arriba para la tendencia de fondo y el stop. */
const PIL_TFS={c:['5m','15m','1h','4h','1d','1w'],a:['15m','1h','4h','1d','1w']},PIL_MS={'5m':3e5,'15m':9e5,'1h':36e5,'4h':144e5,'1d':864e5,'1w':6048e5},PIL_TFN={'5m':'5 min','15m':'15 min','1h':'1 h','4h':'4 h','1d':'1 día','1w':'1 semana'};
const pilTfOf=p=>{const L=PIL_TFS[p.mk==='a'?'a':'c'];return L.includes(p.tf)?p.tf:'4h';};
function pilLadder(mk,tf){const L=PIL_TFS[mk==='a'?'a':'c'],i=Math.max(0,L.indexOf(tf));return {lo:L[Math.max(0,i-1)],m:L[i],hi:L[Math.min(L.length-1,i+1)]};}
/* precio actual de una operación piloteada: cripto (Binance) o acción (data912) */
/* precio de una operación piloteada. Cripto: el precio de MARCA de futuros de Binance (el que usa Binance para tu resultado y tu liquidación),
   que se pide para todas las monedas en una sola consulta cada 15 s; si no llega, el precio spot. Acciones: data912. */
var PILMK={t:0,m:{},busy:false};
async function pilMarks(){if(PIL.some(p=>p.src==='bingx'&&!p.closed))bxLoad();if(PILMK.busy||Date.now()-PILMK.t<12e3)return;PILMK.busy=true;try{const j=await getJ(`${FAPI}/fapi/v1/premiumIndex`);if(Array.isArray(j)){const m={};for(const x of j){const v=+x.markPrice;if(v>0)m[x.symbol]=v;const f=+x.lastFundingRate;if(isFinite(f))PILFR[x.symbol]={t:Date.now(),v:f};}PILMK.m=m;PILMK.t=Date.now();}}catch(e){}finally{PILMK.busy=false;}}
const pilMark=s=>Date.now()-PILMK.t<9e4?PILMK.m[s]||null:null;
/* noviembre 2026 · BingX: las operaciones importadas de una captura de BingX siguen el precio de marca de BingX (sus contratos de acciones cotizan 24/7).
   Se lee la API pública de BingX desde el navegador; si no responde, se usa Binance o la bolsa como antes. */
var BXM={t:0,m:{},ts:{},map:null,busy:false,fail:0};
const bxBase=s=>String(s).toUpperCase().replace(/USDT$/,'');
/* 21/11/2026: las acciones se buscan solo entre los contratos de acciones de BingX (NCS…) y las cripto por su par: antes una acción
   con el mismo nombre que una cripto (F = Ford y la cripto F, A, H, W, BIO, BCH…) podía mostrar el precio de la cripto */
const bxKey=sym=>{const s=String(sym).toUpperCase();return (typeof STK!=='undefined'&&STK[sym])||!/USDT$/.test(s)?bxBase(s).replace(/[.\-]/g,''):s;};
function bxPx(sym){const k=BXM.map&&BXM.map[bxKey(sym)];if(!k||!(BXM.m[k]>0))return null;if(BXM.ts&&BXM.ts[k]&&Date.now()-BXM.ts[k]>18e4)return null;return BXM.m[k];}
/* BingX por WebSocket (noviembre 2026): la API normal de BingX no deja que una página la lea (bloqueo CORS), pero el WebSocket sí.
   Da el ÚLTIMO PRECIO de cada contrato, el mismo número grande que muestra la app (probado: NVDA → NCSKNVDA2USD-USDT, 158,13).
   Las acciones en BingX se llaman NCSK + ticker + 2USD; se prueban varios nombres y se queda con el que contesta. */
const BXWS={ws:null,want:new Set(),subs:new Set(),retry:0,ui:0};
const bxCands=s=>{const b=bxBase(s).replace(/[.\-]/g,'');return /USDT$/.test(String(s).toUpperCase())&&!STK[s]?[b+'-USDT']:[`NCSK${b}2USD-USDT`,`NCSI${b}2USD-USDT`,`NCS${b}2USD-USDT`,`NCSK${b}USD-USDT`];};
function bxWant(list){let nuevo=false;for(const s of list){if(!s||isBA(s))continue;for(const c of bxCands(s))if(!BXWS.want.has(c)){BXWS.want.add(c);nuevo=true;}}if(nuevo)bxWsGo();}
function bxWsSub(c){const w=BXWS.ws;if(!w||w.readyState!==1||BXWS.subs.has(c))return;BXWS.subs.add(c);try{w.send(JSON.stringify({id:'s'+BXWS.subs.size,reqType:'sub',dataType:c+'@lastPrice'}));}catch(e){}}
function bxWsGo(){if(typeof WebSocket==='undefined'||typeof DecompressionStream==='undefined')return;const w=BXWS.ws;if(w&&w.readyState<=1){if(w.readyState===1)BXWS.want.forEach(bxWsSub);return;}
  try{const ws=BXWS.ws=new WebSocket('wss://open-api-swap.bingx.com/swap-market');ws.binaryType='arraybuffer';BXWS.subs=new Set();
    ws.onopen=()=>{BXWS.retry=0;BXWS.want.forEach(bxWsSub);};
    ws.onmessage=async e=>{let t;try{t=typeof e.data==='string'?e.data:await new Response(new Blob([e.data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();}catch(x){return;}
      if(t==='Ping'){try{ws.send('Pong');}catch(x){}return;}let j;try{j=JSON.parse(t);}catch(x){return;}const d=j&&j.data;if(!d||!d.s||!(+d.c>0))return;
      const k=d.s,m=k.match(/^NCS[A-Z]?([A-Z0-9]+?)2?USD-USDT$/),base=m?m[1]:k.replace(/-USDT$/,'USDT');BXM.map=BXM.map||{};if(!BXM.map[base]||BXM.map[base]===k||!BXM.ts[BXM.map[base]])BXM.map[base]=k;
      BXM.m[k]=+d.c;(BXM.ts=BXM.ts||{})[k]=Date.now();BXM.t=Date.now();
      if(Date.now()-BXWS.ui>1500){BXWS.ui=Date.now();try{if(mode==='a'&&stk24()){updateTop();stkLiveBar();}}catch(x){}}};
    ws.onclose=()=>{BXWS.ws=null;if(BXWS.want.size&&BXWS.retry<20){BXWS.retry++;setTimeout(bxWsGo,Math.min(6e4,3e3*BXWS.retry));}};
    ws.onerror=()=>{try{ws.close();}catch(x){}};}catch(e){}}
async function bxLoad(){try{bxWant(PIL.filter(p=>!p.closed&&(p.src==='bingx'||p.mk==='a')).map(p=>p.sym));}catch(e){}if(BXM.busy||Date.now()-BXM.t<12e3||Date.now()-BXM.fail<3e5)return;BXM.busy=true;
  try{if(!BXM.map){const j=await getJ('https://open-api.bingx.com/openApi/swap/v2/quote/contracts',12000),L=(j&&j.data)||[],map={};
      for(const x of L){const sy=String(x.symbol||''),b=sy.split('-')[0],q=sy.split('-')[1]||'';if(!/USD/.test(q))continue;const m=b.match(/^NCS[A-Z]?([A-Z0-9]+?)2?USD$/);if(m){if(!map[m[1]])map[m[1]]=sy;}else if(q==='USDT'&&!map[b+'USDT'])map[b+'USDT']=sy;}
      if(Object.keys(map).length)BXM.map=map;else throw 0;}
    const j=await getJ('https://open-api.bingx.com/openApi/swap/v2/quote/premiumIndex',12000),L=(j&&j.data)||[],m={};for(const x of L){const v=+x.markPrice;if(v>0)m[x.symbol]=v;}
    if(Object.keys(m).length){BXM.m=m;BXM.t=Date.now();}else throw 0;}catch(e){BXM.fail=Date.now();}finally{BXM.busy=false;}}
const pilPxBase=p=>p.mk==='a'?(STK[p.sym]&&STK[p.sym].c||null):(pilMark(p.sym)||(tickers[p.sym]&&tickers[p.sym].c)||null);
/* si BingX no responde: mientras el precio de la bolsa siga igual que cuando importaste (mercado cerrado), se usa el precio de marca de la captura */
const pilPxOf=p=>{const b=p.src==='bingx'&&bxPx(p.sym);if(b)return b;const v=pilPxBase(p);if(p.bxRef&&v!=null&&Math.abs(v/p.bxRef.src-1)<1e-6)return p.bxRef.mark;return v;};
/* velas de un activo en una temporalidad (la última es la que está en curso, como en Binance) */
async function pilKl(s,tf,mk,n=260){if(mk!=='a')return kl(s,tf,n);
  if(tf==='1d'||tf==='1w'){const b=withLive(s,await stkHist(s));return (tf==='1w'?aggBars(b,'1w'):b).slice(-n);}
  const I=await stkIntra(s,tf),b=stkIntraLive(s,I.b,I.bms);return aggIntra(b,tf,I.bms).slice(-n);}
async function pilData(s,tf='1h',mk='c'){const key=s+'|'+tf+'|'+mk,D=PILD[key];if(D&&Date.now()-D.t<60e3)return D;const T=pilLadder(mk,tf);
  const [m15,h1,h4]=await Promise.all([pilKl(s,T.lo,mk),pilKl(s,T.m,mk),pilKl(s,T.hi,mk)]);
  const f=cs=>{const cc=cs.slice(0,-1);return withCandles(cc,()=>{const i=cc.length-1,cl=closes(),st=calcST(10,3).dir[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i],A=calcADX(14);
    return {tr:e200==null?0:((st||0)+Math.sign(e21-e50)+Math.sign(cl[i]-e200))/3,rsi:calcRSI(14)[i],adx:A.adx[i]||0,di:Math.sign((A.pdi[i]||0)-(A.mdi[i]||0)),atrP:wilder(trArr(),14)[i]/cl[i]};});};
  const cc=h1.slice(0,-1),n=cc.length,lows=[],highs=[];
  for(let i=Math.max(3,n-123);i<n-3;i++){let L=true,H=true;for(let j=1;j<=3;j++){if(cc[i].low>cc[i-j].low||cc[i].low>cc[i+j].low)L=false;if(cc[i].high<cc[i-j].high||cc[i].high<cc[i+j].high)H=false;}if(L)lows.push(cc[i].low);if(H)highs.push(cc[i].high);}
  /* semáforo de entrada (octubre 2026): 5 factores de 4h que en un año de datos subieron el acierto de entradas al azar */
  const q4=(()=>{const c4=h4.slice(0,-1);return withCandles(c4,()=>{const i=c4.length-1,cl=closes(),atr=wilder(trArr(),14)[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i];
    let f6=0,v6=0;for(let j=Math.max(0,i-5);j<=i;j++){f6+=barDelta(c4[j]);v6+=c4[j].v;}
    return {st:calcST(10,3).dir[i]||0,al:Math.sign(e21-e50),ab:e200==null?0:Math.sign(cl[i]-e200),d50:atr?(cl[i]-e50)/atr:0,fl6:v6?f6/v6:0,r24:i>=6?(cl[i]/cl[i-6]-1)*100:0};});})();
  /* el mercado de fondo: BTC para cripto, el S&P 500 (SPY) para acciones */
  try{const ref=mk==='a'?'SPY':'BTCUSDT',k='__ref'+mk;if(!window[k]||Date.now()-window[k].t>10*6e4){const bk=await pilKl(ref,mk==='a'?'1d':'4h',mk,80),bc=bk.slice(0,-1).map(b=>b.close),be=emaArr(bc,50);window[k]={t:Date.now(),d:bc.at(-1)>be.at(-1)?1:-1};}q4.btc=window[k].d;}catch(e){q4.btc=0;}
  return PILD[key]={t:Date.now(),f15:f(m15),f1:f(h1),f4:f(h4),q4,lows,highs,c1:n?cc[n-1].close:null,t1:n?(+cc[n-1].t)+PIL_MS[T.m]:0,L:{lo:PIL_TFN[T.lo],m:PIL_TFN[T.m],hi:PIL_TFN[T.hi]},mk};}
function pilSemaforo(D,d){const q=D.q4;if(!q)return null;
  const F=[[D.mk==='a'?'el S&P 500 a favor':'BTC a favor',q.btc===d],['tendencia alineada',q.st===d&&q.al===d&&q.ab===d],['lejos de la EMA 50',d*q.d50>=.5],['flujo (CVD) a favor',d*q.fl6>=0],[D.L&&D.L.hi!=='4 h'?'últimas 6 velas de '+D.L.hi+' a favor':'24 h a favor',d*q.r24>=0]],k=F.filter(x=>x[1]).length;
  const lab=k>=5?'🟢 entrada fuerte: en la prueba llegó al objetivo el 74 %':k>=3?`🟡 entrada media: en la prueba llegó al objetivo el ${k===4?'71':'68'} %`:'🔴 entrada floja: en la prueba llegó al objetivo el 64–67 %';
  return {k,lab,txt:`Semáforo de entrada ${k}/5 · ${lab} · `+F.map(x=>(x[1]?'✓ ':'✗ ')+x[0]).join(' · ')};}
/* análisis: devuelve el estado y los textos que se muestran */
/* octubre 2026 · PILOTEAR v2: stop recomendado (3 × ATR de 4h, como máximo el 80 % del camino a la liquidación) y
   aviso de salida si una vela de 1 h cierra a mitad de camino a ese stop. El salvavidas ya no se sugiere.
   Probado con ~4.500 operaciones al azar (30 criptos, 120 días, plazo 72 h) contra los consejos anteriores:
   × 10: pérdidas de más de la mitad del margen 3,3 % (antes 7,1 %) · liquidadas 0,3 % (antes 0,9 %) · resultado promedio +2,3 % (antes +3,0 %).
   × 20: pérdidas de más de la mitad 10,8 % (antes 17,7 %) · liquidadas 2,4 % (antes 7,7 %) · resultado promedio +3,3 % (antes +2,9 %).
   Sin el salvavidas el resultado fue igual o mejor y las pérdidas grandes, menores. */
/* ---------- 🛟 RESCATE (noviembre 2026) ----------
   Para una operación que va perdiendo: busca el soporte fuerte más cercano en contra (velas de 4 h, misma regla que el indicador Soportes),
   calcula cuánto margen hay que sumar para que la liquidación quede debajo de esa zona (con 1 ATR de 4 h de colchón para las mechas)
   y arma el plan: sumar margen, esperar el rebote, salir sin pérdida en la entrada o salir si una vela de 4 h cierra del otro lado.
   Prueba con 1 año de datos (herramientas/investigacion-rescate.js, 1.784 operaciones al azar que llegaron a −70 %, 30 criptos):
   cerrar en −70 % → −64 USD promedio de cada 100 · rescatar sumando margen → 40 % salió sin pérdida, pero −72 USD promedio
   (contando la plata agregada) y 48 % terminó liquidada · aguantar sin hacer nada → 72 % liquidada. Por eso: rescatar solo si el usuario lo
   elige sabiendo el riesgo, nunca como consejo por defecto; si no hay soporte fuerte o pide más plata que el margen, la respuesta es salir. */
var PRESC={};
function sopOf(c){const n=c.length;if(n<60)return null;const W=5,tr=[];for(let i=0;i<n;i++){const b=c[i],pc=i?c[i-1].close:b.open;tr.push(Math.max(b.high-b.low,Math.abs(b.high-pc),Math.abs(b.low-pc)));}
  const atr=[...tr.slice(-200)].sort((a,b)=>a-b)[Math.floor(Math.min(200,n)/2)],last=c[n-1].close,tol=Math.max(.5*atr,last*.0015);
  const P=[];for(let i=W;i<n-W;i++){let lo=true,hi=true;for(let j=i-W;j<=i+W;j++){if(j===i)continue;if(c[j].low<c[i].low)lo=false;if(c[j].high>c[i].high)hi=false;if(!lo&&!hi)break;}if(lo)P.push({p:c[i].low,i});if(hi)P.push({p:c[i].high,i});}
  P.sort((a,b)=>a.p-b.p);const G=[];for(const x of P){const g=G[G.length-1];if(g&&x.p-g.sum/g.m.length<=tol){g.m.push(x);g.sum+=x.p;}else G.push({m:[x],sum:x.p});}
  const L=[];for(const g of G){if(g.m.length<2)continue;const lv=g.sum/g.m.length,idx=[...new Set(g.m.map(x=>x.i))].sort((a,b)=>a-b);let tq=0,lastI=-99;for(const i of idx)if(i-lastI>=W){tq++;lastI=i;}if(tq<2)continue;
    let fq=0,qb=0,side=0;for(let i=idx[0];i<n;i++){const b=c[i],sd=b.close>lv+tol*.5?1:b.close<lv-tol*.5?-1:0;
      if(sd&&side&&sd!==side){let ok=true;for(let j=i+1;j<=Math.min(n-1,i+3);j++){if((c[j].close>lv?1:-1)!==sd){ok=false;break;}}if(ok)qb++;else fq++;}
      else if(side===1&&b.low<lv-tol*.5&&b.close>lv)fq++;else if(side===-1&&b.high>lv+tol*.5&&b.close<lv)fq++;if(sd)side=sd;}
    const rec=idx.filter(i=>i>n*.7).length,sc=tq+rec*.5+fq*.5-qb*1.5;if(sc<2.5)continue;L.push({p:lv,tq,fq,sc});}
  const mx=Math.max(1,...L.map(x=>x.sc));return {tol,atr,L:L.map(x=>Object.assign(x,{f:x.sc/mx}))};}
async function pilRescCalc(p){PRESC[p.id]={busy:1};pilRender();
  try{const b=p.mk==='a'?await pilKl(p.sym,'4h','a',800):await kl(p.sym,'4h',800),S=sopOf(b),c=pilPxOf(p)||b[b.length-1].close,d=p.dir,avg=pilAvg(p),q=pilQty(p),liq=pilLiqPx(p),mg=p.margin+(p.ll?p.ll.margin:0)+(p.extra||0),usd=d*(c-avg)*q;
    const cand=S?S.L.filter(l=>d*(c-l.p)>0&&d*(c-l.p)<=3*S.atr&&l.f>=.35).sort((a,b)=>b.f-a.f):[],sp=cand[0]||null;
    const zone=sp?sp.p-d*(S.tol*.5):null,floor=sp?sp.p-d*(S.tol*.5+S.atr):null,need=sp?Math.max(0,Math.ceil((Math.abs(avg-floor)/avg+.005)*q*avg-mg)):null;
    const safe=sp&&d*(floor-liq)>0;let v,why;
    if(usd>=0){v='ok';why='La operación no va perdiendo: no hace falta rescate.';}
    else if(!sp){v='salir';why='No hay un soporte fuerte cerca (a menos de 3 ATR de 4 h) que pueda frenar la caída. Sin un piso a la vista, sumar plata es tirarla.';}
    else if(safe){v='aguantar';why=`Tu liquidación (${fpL(liq)}) ya está más allá del soporte fuerte en ${fp(sp.p)} con su colchón: no hace falta sumar margen.`;}
    else if(need>mg){v='salir';why=`Para que la liquidación quede debajo del soporte habría que sumar ${need} USD, más que el margen que tenés (${mg.toFixed(0)} USD). No vale la pena.`;}
    else v='rescate';
    const newLiq=need?avg*(1-d*((mg+need)/(q*avg)-.005)):liq;
    const cl=b.map(x=>x.close),e21=IA._.ema(cl,21),r14=IA._.rsi(cl,14);let atr=0;for(let i=Math.max(1,b.length-15);i<b.length;i++)atr+=Math.max(b[i].high-b[i].low,Math.abs(b[i].high-b[i-1].close),Math.abs(b[i].low-b[i-1].close))/14;
    PRESC[p.id]={t:Date.now(),v,why,sp,S,zone,floor,need,extra:v==='rescate'?need:0,newLiq,c,avg,usd,mg,liq,q,e21:e21[e21.length-1],r14:r14[r14.length-1],atr:S&&S.atr||atr};}
  catch(e){PRESC[p.id]={err:1};}pilRender();}

/* ===== 🧠 IA COPILOTO de PILOTEAR (noviembre 2026) =====
   Mira cada operación pilotada y elige UNA de estas jugadas:
   · mantener / tomar ganancia (si vas ganando)
   · salvavidas 1: sumar margen, para que la liquidación quede del otro lado de un soporte fuerte
   · salvavidas 2: abrir una 2ª operación en el mismo activo, en la zona del soporte (baja el precio promedio y la liquidación)
   · retirarse: ya mismo, o esperando un rebote corto hasta un objetivo, con un stop antes de la liquidación
   Elige el salvavidas solo si hay un soporte fuerte cerca y la tendencia no está en contra. Entre los dos, el que cuesta menos plata
   (si la 2ª operación cuesta parecido, la prefiere porque además acerca el punto de salida sin pérdida).
   Además lleva una COPIA SIMULADA de tu operación donde aplica ella misma lo que recomienda, para medir si sus decisiones sirven. */
function iaCo2da(R,lev,d){if(!R||!R.sp||!(R.zone>0))return null;const q=R.q,avg=R.avg,mg=R.mg,z=R.zone;
  const test=m=>{const q2=m*lev/z,nq=q+q2,na=(avg*q+z*q2)/nq,nm=mg+m,L=na*(1-d*(nm/(nq*na)-.005));return {m,na,L,ok:d*(R.floor-L)>0};};
  let lo=1,hi=Math.max(5,mg*3);if(!test(hi).ok)return null;for(let k=0;k<30;k++){const mid=(lo+hi)/2;if(test(mid).ok)hi=mid;else lo=mid;}return test(Math.ceil(hi));}
function iaCoDecide(p,a){const R=PRESC[p.id],d=p.dir,L=d>0,c=a&&a.c;if(!a||!c)return null;const contra=['salir','vuelta','aviso'].includes(a.st);
  if(a.st==='liq')return{k:'liq',t:'💥 Liquidada (simulación).'};
  if(a.usd>=0){if(a.st==='asegurar')return{k:'tomar',t:'💰 Tomá ganancia: la tendencia está girando. Cerrá (o al menos la mitad) ahora.'};return{k:'mantener',t:'👍 Mantener: vas ganando y no hay nada en contra.'};}
  if(['peligro','stopplan'].includes(a.st))return{k:'salir',t:'🛑 Retirarse YA: '+(a.st==='peligro'?'estás muy cerca de la liquidación.':'el precio pasó el stop del plan.')};
  if(!R||R.busy||R.err)return{k:'calc',t:'🧠 Analizando soportes de 4 h…'};
  if(R.v==='aguantar'&&!contra)return{k:'mantener',t:`⏳ Aguantar sin sumar plata: tu liquidación ya está más allá del ${L?'soporte':'techo'} fuerte en ${fp(R.sp.p)}. Si una vela de 4 h cierra ${L?'debajo':'arriba'} de ${fp(R.zone)}, salí.`};
  if(R.v==='rescate'&&!contra){const s2=iaCo2da(R,p.lev,d);
    if(s2&&s2.m<=R.need*1.3)return{k:'segunda',m:s2.m,px:R.zone,na:s2.na,nl:s2.L,t:`🛟 Salvavidas: abrí una 2ª operación ${L?'LONG':'SHORT'} × ${p.lev} de <b>${s2.m} USD</b> con orden límite en <b>${fp(R.zone)}</b> (${L?'soporte':'techo'} fuerte). Tu precio promedio pasa a ${fp(s2.na)} y la liquidación a ${fp(s2.L)}, del otro lado del ${L?'soporte':'techo'}. Sumar margen costaría ${R.need} USD.`};
    return{k:'margen',m:R.need,nl:R.newLiq,t:`🛟 Salvavidas: sumá <b>${R.need} USD de margen</b>. La liquidación pasa a ${fp(R.newLiq)}, más allá del ${L?'soporte':'techo'} fuerte en ${fp(R.sp.p)}.${s2?` (Una 2ª operación costaría ${s2.m} USD.)`:''}`};}
  /* sin salvavidas que valga la pena: retirarse en el mejor momento */
  const liq=pilLiqPx(p),atr=R.atr||0,lejos=atr&&R.e21?d*(R.e21-c)/atr:0,sobre=L?R.r14<35:R.r14>65,stopX=isFinite(liq)?c-d*Math.abs(c-liq)*.5:null;
  if(lejos>1.5&&sobre&&stopX){let tgt=R.e21-d*.25*atr;const av=pilAvg(p);if(d*(tgt-av)>0)tgt=av; /* si el rebote llega a tu entrada, salís sin pérdida */return{k:'esperar',tgt,stopX,t:`🚪 Retirarse en el mejor momento: el precio se alejó mucho de golpe (RSI ${Math.round(R.r14)}), suele haber un rebote corto. Poné una orden de cierre en <b>${fp(tgt)}</b> y un stop en <b>${fp(stopX)}</b> (a mitad de camino a la liquidación). Lo que toque primero.`};}
  return{k:'salir',t:`🚪 Retirarse ahora: ${R.v==='salir'?R.why:'la tendencia va en contra en varias temporalidades y no conviene poner más plata.'} Cada vela que esperás suele costar más.`};}
/* copia simulada: arranca igual que tu operación y aplica las jugadas de la IA */
function iaSimLiq(x){const L=x.mg/(x.q*x.avg)-.005;return x.avg*(1-x.d*L);}
function iaSimPnl(x,c){return x.d*(c-x.avg)*x.q-.0005*x.q*(x.avg+c);}
function iaCoSim(p,a,dec){const c=a&&a.c;if(!c)return;let x=p.ias;
  if(!x){x=p.ias={t0:Date.now(),d:p.dir,avg:pilAvg(p),q:pilQty(p),mg:p.margin+(p.ll?p.ll.margin:0)+(p.extra||0),st:'open',acts:[],usado:0,pnl0:a.usd};}
  if(x.st!=='open')return;const log=t=>{x.acts.push({t:Date.now(),x:t});if(x.acts.length>12)x.acts.shift();},cerrar=(px,why)=>{x.st='closed';x.cpx=px;x.pnl=Math.max(-x.mg,iaSimPnl(x,px));x.ct=Date.now();log(why+' en '+fp(px));};
  if(x.d*(c-iaSimLiq(x))<=0){x.st='closed';x.cpx=c;x.pnl=-x.mg;x.ct=Date.now();log('💥 liquidada');return;}
  if(x.pend&&x.d*(c-x.pend.px)<=0){const q2=x.pend.m*p.lev/x.pend.px;x.avg=(x.avg*x.q+x.pend.px*q2)/(x.q+q2);x.q+=q2;x.mg+=x.pend.m;x.usado+=x.pend.m;log(`🛟 se llenó la 2ª operación (${x.pend.m} USD en ${fp(x.pend.px)})`);x.pend=null;}
  if(x.ex){if(x.d*(c-x.ex.tgt)>=0)return cerrar(c,'🚪 cerró en el rebote');if(x.d*(c-x.ex.stop)<=0)return cerrar(c,'🛑 cerró por stop');}
  if(p.closed)return cerrar(c,'cerró junto con tu operación');
  if(!dec)return;
  if(dec.k==='salir'||dec.k==='tomar')return cerrar(c,dec.k==='tomar'?'💰 tomó ganancia':'🚪 se retiró');
  if(dec.k==='margen'&&!x.marg&&!x.pend){x.mg+=dec.m;x.usado+=dec.m;x.marg=1;log(`🛟 sumó ${dec.m} USD de margen`);}
  if(dec.k==='segunda'&&!x.pend&&!x.seg&&!x.marg){x.pend={px:dec.px,m:dec.m};x.seg=1;log(`🛟 puso la 2ª operación (${dec.m} USD) en ${fp(dec.px)}`);}
  if(dec.k==='esperar'&&!x.ex){x.ex={tgt:dec.tgt,stop:dec.stopX};log(`🚪 orden de cierre en ${fp(dec.tgt)}, stop ${fp(dec.stopX)}`);}}
function iaCoRun(p){const a=p.a;if(!a||!a.c)return;
  if(!p.closed&&a.usd<0&&(!PRESC[p.id]||(!PRESC[p.id].busy&&Date.now()-(PRESC[p.id].t||0)>6e5)))pilRescCalc(p);
  const dec=p.closed?null:iaCoDecide(p,a);if(dec&&dec.k!=='calc'){if(p.iak!==dec.k){const prev=p.iak;p.iak=dec.k;
      if(prev&&ntfAny())notify(`🧠 IA copiloto · ${p.sym.replace('USDT','')}`,dec.t.replace(/<[^>]+>/g,''),'iaco-'+p.id,{pil:p.id});}}
  try{iaCoSim(p,a,dec&&dec.k!=='calc'?dec:null);}catch(e){}p.iad=dec;}
function iaCoHTML(p,a){const dec=p.iad,x=p.ias;if(!dec&&!x)return '';const c=a&&a.c;
  const sim=x?(()=>{const v=x.st==='open'&&c?iaSimPnl(x,c):x.pnl,yo=a?a.usd:null;return `<div class="iaco-s">Copia simulada de la IA: <b class="${v>=0?'up':'dn'}">${pilMoney(v)}</b>${x.usado?` (puso ${x.usado} USD más)`:''}${x.st==='closed'?' · cerrada':''} · tu operación: <b class="${yo>=0?'up':'dn'}">${yo==null?'—':pilMoney(yo)}</b>${x.acts.length?`<div class="iaco-l">${x.acts.slice(-4).map(z=>`<span>${new Date(z.t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · ${z.x}</span>`).join('')}</div>`:''}</div>`;})():'';
  const bt=dec&&dec.k==='segunda'&&!p.ll?`<button type="button" data-a="iaseg">Ya abrí la 2ª operación</button>`:dec&&dec.k==='margen'?`<button type="button" data-a="iamg">Ya sumé los ${dec.m} USD</button>`:'';
  return `<div class="iaco"><div class="iaco-t">🧠 Copiloto <small class="mut">(reglas · en prueba)</small></div><div class="iaco-n">No está probado con historia: mirá cómo le va a la copia simulada antes de hacerle caso con plata.</div>${dec?`<div>${dec.t}</div>`:''}${bt}${sim}</div>`;}
function pilRescHTML(p){const R=PRESC[p.id],L=p.dir>0;if(!R||R.busy)return '<div class="resc">🛟 Calculando el rescate (soportes de 4 h)…</div>';if(R.err)return '<div class="resc">No se pudo calcular (sin datos de velas). Probá de nuevo.</div>';
  const pd=x=>fpct((x/R.c-1)*100),bt=`<div class="rbt">📊 Prueba con 1 año de datos (1.784 operaciones que llegaron a −70 %): <b>cerrar</b> perdió en promedio 64 USD de cada 100 · <b>rescatar sumando margen</b> salió sin pérdida el 40 % de las veces, pero en promedio perdió 72 USD (contando lo agregado) y el 48 % igual terminó liquidada · <b>aguantar sin hacer nada</b>: 72 % liquidadas. El rescate es una apuesta al rebote, no una salida segura.</div>`;
  const sp=R.sp?`${L?'Soporte':'Resistencia'} fuerte en <b>${fp(R.sp.p)}</b> (${pd(R.sp.p)}, ${R.sp.tq} toques${R.sp.fq?`, ${R.sp.fq} falsos quiebres`:''})`:'';
  if(R.v==='ok')return `<div class="resc"><div class="rv">✅ ${R.why}</div></div>`;
  if(R.v==='salir')return `<div class="resc"><div class="rv">🛑 Conviene SALIR</div>${R.why}${sp?`<br>${sp}.`:''}<br>Pérdida si cerrás ahora: <b>${pilMoney(R.usd)}</b>.${bt}</div>`;
  const plan=R.v==='aguantar'?`<ol><li>No sumes plata: tu liquidación ya queda del otro lado del ${L?'soporte':'techo'}.</li><li>Esperá el rebote en la zona ${fp(R.zone)} – ${fp(R.sp.p)}.</li><li>Si vuelve a tu entrada (${fp(R.avg)}), salí sin pérdida.</li><li>Si una vela de 4 h <b>cierra ${L?'debajo':'arriba'} de ${fp(R.zone)}</b>, el ${L?'soporte':'techo'} no aguantó: salí.</li></ol>`
    :`<ol><li>Sumá <b>${R.need} USD de margen</b> a esta posición (en Binance: Margin ⊕), ahora o antes de que el precio llegue a ${fp(R.liq+(R.sp.p-R.liq)*.3)}.</li><li>La liquidación pasa de ${fpL(R.liq)} a <b>${fp(R.newLiq)}</b>, más allá del ${L?'soporte':'techo'} con colchón para mechas.</li><li>Esperá el rebote en la zona ${fp(R.zone)} – ${fp(R.sp.p)}. Si vuelve a tu entrada (${fp(R.avg)}), <b>salí sin pérdida</b>.</li><li>Si una vela de 4 h <b>cierra ${L?'debajo':'arriba'} de ${fp(R.zone)}</b>, salí: el ${L?'soporte':'techo'} se rompió y lo que queda es achicar la pérdida.</li></ol>
      Arriesgás en total <b>${(R.mg+R.need).toFixed(0)} USD</b> (los ${R.mg.toFixed(0)} de ahora + ${R.need}). Si cerrás ahora perdés ${pilMoney(R.usd)}.<br><button type="button" data-a="rescok">Ya sumé los ${R.need} USD</button>`;
  return `<div class="resc"><div class="rv">${R.v==='aguantar'?`🟡 Se puede aguantar hasta el ${L?'soporte':'techo'}`:'⚖️ Rescate posible, con riesgo'}</div>${sp}.${plan}${bt}</div>`;}
function pilPlan(p,D){if(!p.plan){const a4=(D&&D.f4&&D.f4.atrP)||.02,sl=Math.min(.8*pilLiqD(p),3*a4),e=pilAvg(p);
    p.plan={sl,stop:e*(1-p.dir*sl),cut:e*(1-p.dir*sl*.5)};}return p.plan;}
function pilAnalyze(p,D,c){
  /* el % sobre el margen inicial (cantidad × entrada ÷ X), como lo muestran Binance y las demás apps */
  const d=p.dir,avg=pilAvg(p),liq=pilLiqPx(p),L=pilLiqD(p),pf=d*(c/avg-1),usd=d*(c-avg)*pilQty(p),mg=p.qty>0?pilQty(p)*avg/p.lev:p.margin+(p.ll?p.ll.margin:0),atr=D.f1.atrP||.01;
  const fav=d*(.2*D.f15.tr+.4*D.f1.tr+.4*D.f4.tr),against=D.f1.adx>22&&D.f1.di===-d,lossF=pf<0?-pf/L:0,liqDist=d*(c-liq)/c;
  const sup=(d>0?D.lows.filter(x=>x<=c*1.002).sort((a,b)=>b-a):D.highs.filter(x=>x>=c*.998).sort((a,b)=>a-b))[0];
  const res=(d>0?D.highs.filter(x=>x>c).sort((a,b)=>a-b):D.lows.filter(x=>x<c).sort((a,b)=>b-a))[0];
  const supNear=sup!=null&&d*(c-sup)/c<=.7*atr;
  const z=symbol===p.sym&&LIQ&&LIQ.cl?LIQ.cl:null,zA=z?(d>0?z.longs:z.shorts)[0]:null,zF=z?(d>0?z.shorts:z.longs)[0]:null;
  const inval=sup!=null?sup*(1-d*.5*atr):null,exitAt=inval!=null&&d*(inval-liq)>0?inval:null;
  const r=[],why=[];const tdir=v=>v>.33?'a favor':v<-.33?'en contra':'neutral';
  const sem=pilSemaforo(D,d);if(sem)why.push(sem.txt);
  const LB=D.L||{lo:'15 min',m:'1 h',hi:'4 h'};why.push(`tendencia ${LB.lo} ${tdir(d*D.f15.tr)} · ${LB.m} ${tdir(d*D.f1.tr)} · ${LB.hi} ${tdir(d*D.f4.tr)}`,`RSI ${LB.m} ${D.f1.rsi!=null?D.f1.rsi.toFixed(0):'—'} · ADX ${LB.m} ${D.f1.adx.toFixed(0)}${D.f1.adx>22?(D.f1.di===d?' empujando a favor':' empujando en contra'):''}`);
  if(zA)why.push(`zona de liquidez de ${d>0?'longs':'shorts'} en ${fp(zA.p)} (${fpct((zA.p/c-1)*100)}): el precio puede ir a barrerla`);
  if(zF)why.push(`zona de liquidez de ${d>0?'shorts':'longs'} en ${fp(zF.p)} (${fpct((zF.p/c-1)*100)}): imán a favor`);
  const P=pilPlan(p,D),cutHit=D.c1!=null&&D.t1>p.t&&d*(D.c1-P.cut)<=0;
  let st,title,txt,act=true;
  if(d*(c-liq)<=0){st='liq';title='💥 LIQUIDADA (simulación)';txt=`El precio cruzó tu liquidación estimada en ${fpL(liq)}.`;}
  else if(pf<0&&liqDist<Math.max(.6*atr,.2*L)){st='peligro';title='🚨 SALÍ YA: estás muy cerca de la liquidación';txt=`Faltan ${fpct(liqDist*100).replace('+','')} para ${fpL(liq)}. Cerrar ahora evita perder todo el margen.`;}
  else if(pf<0&&d*(c-P.stop)<=0){st='stopplan';title='🛑 SALÍ: tocó el stop recomendado';txt=`El precio pasó ${fp(P.stop)}, el stop que marca la volatilidad de esta moneda. Cerrar acá evita llegar a la liquidación (${fpL(liq)}). Pérdida ahora ${pilMoney(usd)}.`;}
  else if(pf<0&&cutHit){st='aviso';title='⚠️ SALÍ AHORA: se dio vuelta';txt=`Una vela de ${LB.m} cerró en ${fp(D.c1)}, a mitad de camino a tu stop (${fp(P.stop)}). En las pruebas, salir acá redujo a la mitad las pérdidas grandes. Pérdida ahora ${pilMoney(usd)}.`;}
  else if(pf<0&&lossF>=.2&&fav<=-.34&&against){const flip=fav<=-.67&&d*D.f4.tr<0;st=flip?'vuelta':'salir';
    title=flip?'🔄 SALÍ y evaluá DAR VUELTA la operación':'⛔ SALÍ: el movimiento va en contra';
    txt=`La tendencia está en contra en varias temporalidades y el ADX empuja en contra. Pérdida ahora ${pilMoney(usd)}; si sigue, el próximo nivel es ${fpL(liq)} (liquidación).${flip?` Con la tendencia de ${LB.hi} también en contra, la operación contraria (${d>0?'SHORT':'LONG'}) tiene a favor el movimiento.`:''}`;}
  else if(false&&pf<0&&lossF>=.3&&!p.ll&&d*D.f4.tr>0&&supNear){ // salvavidas desactivado (octubre 2026): no mejoraba el resultadoconst add=p.margin/2,q2=add*p.lev/c,nq=pilQty(p)+q2,na=(mg+add)*p.lev/nq,nl=na*(1-d*L);st='salvavidas';
    title='🛟 POSIBLE REBOTE: podés poner un salvavidas';
    txt=`El precio está sobre ${d>0?'un soporte':'una resistencia'} (${fp(sup)}) y la tendencia de 4h sigue a favor. Si agregás ${pilMoney(add).replace('+','')} a × ${p.lev}, tu entrada promedio pasa a ${fp(na)} y la liquidación a ${fp(nl)}.${d*(sup-nl)>0?'':' Ojo: la nueva liquidación queda cerca del soporte.'}`;}
  else if(pf>0&&pf>=atr&&fav<=-.34){st='asegurar';title='💰 ASEGURÁ: la tendencia está girando';txt=`Vas ganando ${pilMoney(usd)}. Cerrá una parte o poné el stop en la entrada (${fp(avg)}).`;}
  else if(pf>0&&pf>=atr){st='stop';title='✅ DEJÁ CORRER: mové el stop a la entrada';txt=`Vas ganando ${pilMoney(usd)} y la tendencia acompaña. Con el stop en ${fp(avg)} ya no podés perder.${res!=null?` Próxima ${d>0?'resistencia':'soporte'}: ${fp(res)}.`:''}`;}
  else{st='mantener';act=false;title=pf>=0?'👍 MANTENER':'⏳ AGUANTAR por ahora';txt=pf>=0?`Vas ganando ${pilMoney(usd)}. Sin señales en contra.`:`Vas perdiendo ${pilMoney(usd).replace('−','')}, pero los datos no confirman un movimiento fuerte en contra. Te aviso si una vela de ${LB.m} cierra ${d>0?'por debajo de':'por encima de'} ${fp(P.cut)}; stop recomendado en ${fp(P.stop)}.`;}
  if(st==='mantener'&&pf>=0)txt+=` Stop recomendado en ${fp(P.stop)}.`;
  if(st==='mantener'&&pf<0)st='aguantar';if(PIL_ST[st])title=pilStNm(st);
  /* octubre 2026 · 2 OBJETIVOS DE SALIDA, se vaya ganando o perdiendo. Se arman con las herramientas de PILOTEAR: máximos y mínimos de 1 h
     (soportes/resistencias), la zona de liquidez a favor, la entrada (salir sin pérdida) y la volatilidad (ATR de 1 h). En rojo con la tendencia
     en contra, el objetivo 1 es el rebote más cercano para salir perdiendo lo menos posible; con la tendencia a favor se apunta más lejos. */
  const tg=(()=>{const q=pilQty(p),lv=[],add=(px,why)=>{if(px>0&&d*(px-c)/c>=.25*atr)lv.push({px,why});};
    (d>0?D.highs:D.lows).forEach(x=>add(x,d>0?'resistencia de '+LB.m:'soporte de '+LB.m));if(zF)add(zF.p,`zona de liquidez de ${d>0?'shorts':'longs'} (imán)`);if(pf<0)add(avg,'tu entrada: salir sin pérdida');
    lv.sort((a,b)=>d*(a.px-b.px));const L=[];for(const x of lv){if(!L.length||d*(x.px-L[L.length-1].px)/c>=.6*atr)L.push(x);if(L.length===2)break;}
    if(!L.length)L.push({px:c*(1+d*1.2*atr),why:'1,2 × el movimiento normal de '+LB.m});if(L.length<2)L.push({px:L[0].px*(1+d*1.2*atr),why:'siguiente tramo (1,2 × el movimiento normal de '+LB.m+')'});
    if(d*(L[0].px-liq)<=0)return null;const out=L.map(x=>{const u=d*(x.px-avg)*q;return {...x,u,pm:u/mg*100,mv:(x.px/c-1)*100};});
    const rec=fav<=-.34||against?0:1;out[rec].rec=true;
    return {L:out,txt:fav<=-.34?(pf<0?'La tendencia va en contra: conviene salir en el objetivo 1, en el primer rebote, para perder lo menos posible.':'La tendencia está girando: asegurá en el objetivo 1.'):fav>=.34?'La tendencia acompaña: podés apuntar al objetivo 2 (cerrá una parte en el 1).':'Tendencia neutral: cerrá la mitad en el objetivo 1 y el resto en el 2.'};})();
  return {st,title,txt,act,why,c,avg,liq,pf,usd,mg,sup,res,exitAt,tg,rsi:D.f1.rsi,rsiTf:(D.L||{}).m};}
const pilTgHTML=a=>!a||!a.tg?'':`<div class="pil-tg"><div class="pil-tgh">🎯 Objetivos de salida</div>${a.tg.L.map((x,i)=>`<div class="pil-tgr${x.rec?' rec':''}"><b>Objetivo ${i+1}${x.rec?' · recomendado':''}</b><span>${fp(x.px)} <small>(${fpct(x.mv)})</small></span><span class="${x.u>=0?'up':'dn'}">${pilMoney(x.u)} <small>(${x.pm>=0?'+':''}${x.pm.toFixed(0)} % del margen)</small></span><small class="mut">${esc(x.why)}</small></div>`).join('')}<div class="mut" style="font-size:11px">${esc(a.tg.txt)}</div></div>`;
function pilNotify(p,a){if(!a.act||!ntfAny())return;
  notify(`${a.title} · PILOTEAR ${p.sym.replace('USDT','')} ${p.dir>0?'LONG':'SHORT'} × ${p.lev}`,a.txt,'pil-'+p.id,{sym:p.sym,tf:pilTfOf(p),m:p.mk==='a'?'a':'medio'});}
let pilBusy=false;
async function pilTick(){if(pilBusy||!PIL.length)return;pilBusy=true;
  try{if(PIL.some(p=>p.mk!=='a'))await pilMarks();for(const p of PIL){const c=pilPxOf(p);if(!c)continue;
    /* una operación marcada como liquidada vuelve a pilotearse si el precio volvió del lado bueno de la liquidación (antes quedaba congelada) */
    if(p.closed){if(p.dir*(c-pilLiqPx(p))>0){p.closed=false;p.state=null;}else if(p.a)continue;}
    try{const D=await pilData(p.sym,pilTfOf(p),p.mk||'c'),a=pilAnalyze(p,D,c);a.t=Date.now();p.a=a;
      if(a.st!==p.state){p.state=a.st;p.stT=Date.now();pilNotify(p,a);if(a.st==='liq')p.closed=true;}}catch(e){}
    try{iaCoRun(p);}catch(e){}}
    savePil();pilRender();}finally{pilBusy=false;}}
function pilRender(){const box=$('pilBox');if(box)box.hidden=false;const cnt=$('pilCnt');if(cnt){const n=PIL.filter(p=>!p.closed&&p.a&&p.a.act).length;cnt.textContent=PIL.length?`(${PIL.length}${n?` · ${n} con aviso`:''})`:'';}
  const el=$('pilCards');if(!el)return;if(el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;if(typeof PILSW!=='undefined'&&PILSW.drag)return;
  if(!PIL.length){el.innerHTML='<div class="mut">Todavía no estás piloteando ninguna operación.</div>';return;}
  el.innerHTML=PIL.map(p=>{const a=p.a,L=p.dir>0,pc=v=>fpct((v/p.entry-1)*100);
    const pm=a?a.usd/a.mg*100:null,op=!!p.open;
    const bar=`<div class="pil-bar" data-a="tog" role="button" tabindex="0" aria-expanded="${op}"><span class="pil-ar">${op?'▾':'▸'}</span><b class="${L?'up':'dn'}">${L?'▲':'▼'}</b><b>${p.sym.replace('USDT','')}</b><span class="mut">× ${p.lev}${p.mt==='cruzado'?' · cruzado':''}</span><b class="pil-bp ${pm==null?'':pm>=0?'up':'dn'}">${pm==null?'…':(pm>=0?'+':'−')+Math.abs(pm).toFixed(1).replace('.',',')+' %'}${a?`<small>${a.usd>=0?'+':'−'}${Math.abs(a.usd).toLocaleString('es-ES',{maximumFractionDigits:Math.abs(a.usd)<10?2:0})} USD</small>`:''}</b><span class="pil-bs ${a&&a.act?'act':''}">${a?pilStNm(a.st):'analizando'}</span><button type="button" class="pil-bg" data-a="go" aria-label="Ver en el gráfico">📈</button></div>`+pilRsiHTML(p,a);
    if(!op)return pilSwWrap(p,`<div class="pil-c min${a&&a.act?' act':''}" data-id="${p.id}">${bar}</div>`);
    return pilSwWrap(p,`<div class="pil-c${a&&a.act?' act':''}" data-id="${p.id}">${bar}<div class="pil-h"><span class="mut">${p.bn?'<span class="bn-tag">Binance</span> ':''}${p.mk==='a'?'🏛 acción · ':''}${L?'LONG':'SHORT'} × ${p.lev} · margen ${p.margin} USD${p.extra?` + ${p.extra} USD que sumaste`:''}${p.ll?` + salvavidas ${p.ll.margin} USD`:''} · margen ${p.mt==='cruzado'?'cruzado'+(p.cuenta>0?` (saldo libre ${p.cuenta} USD)`:' (sin saldo cargado)'):'aislado'} · desde ${p.tEst===2?'~':''}${fdate(p.t)}${p.tEst===2?' (estimado por el precio de entrada)':''}</span></div>
      <div class="pil-tfs"><span>Temporalidad</span>${PIL_TFS[p.mk==='a'?'a':'c'].map(t=>`<button type="button" data-a="tf" data-tf="${t}" class="${pilTfOf(p)===t?'on':''}">${PIL_TFN[t]}</button>`).join('')}</div>
      ${a?`<div class="pil-s${a.act?'':' ok'}"><b>${a.title}</b>${a.txt}</div>
      <div class="pil-g"><span>Entrada</span><b>${fp(p.entry)}${p.ll?` · promedio ${fp(a.avg)}`:''}</b><span>${p.mk==='a'?'Precio ahora':pilMark(p.sym)?'Precio de marca (futuros)':'Precio ahora (spot)'}</span><b>${fp(a.c)}${a.t&&Date.now()-a.t>9e4?` <small class="dn">(de hace ${Math.round((Date.now()-a.t)/6e4)} min)</small>`:''}</b>
        <span>Resultado</span><b class="${a.usd>=0?'up':'dn'}">${pilMoney(a.usd)} (${fpct(a.usd/a.mg*100)} del margen)</b>
        ${p.lev>1?`<span>Liquidación estimada</span><b class="dn">${isFinite(a.liq)?`${fp(a.liq)} (${pc(a.liq)})`:p.mt==='cruzado'?'cruzado: depende del saldo de tu cuenta (cargalo en «Ajustar margen»)':'—'}</b>`:''}
        ${a.sup!=null?`<span>${L?'Soporte cercano':'Resistencia cercana'}</span><b>${fp(a.sup)}</b>`:''}${a.res!=null?`<span>${L?'Resistencia':'Soporte'} a favor</span><b>${fp(a.res)}</b>`:''}
        ${a.exitAt?`<span>Salí si toca</span><b class="dn">${fp(a.exitAt)}</b>`:''}</div>
      ${pilTgHTML(a)}${pilStressHTML(p,a)}${p.mk==='a'?'':pilCmpHTML(p,a)}<div class="pil-r">${a.why.map(w=>`<i>${esc(w)}</i>`).join('')}</div>`:'<div class="mut">Analizando…</div>'}
      ${p.closing?`<div class="pil-cl"><input data-x="ex" type="text" inputmode="decimal" autocomplete="off" placeholder="Precio de salida${a?' (ahora '+fp(a.c)+')':''}"><input data-x="nota" type="text" autocomplete="off" maxlength="200" placeholder="Nota: por qué entraste y por qué saliste (opcional)"><select data-x="plan"><option value="">¿Seguiste el plan?</option><option value="1">Sí, seguí el plan</option><option value="0">No, salí antes o me quedé de más</option></select><button data-a="save">Guardar en mi diario</button><button data-a="cancel">Cancelar</button></div>`:''}<div class="pil-a"><button data-a="go" class="pil-go">📈 Ver en el gráfico: mi entrada y objetivos</button>${!p.ll&&!p.closed?'<button data-a="ll">Ya agregué el salvavidas</button>':''}${p.closing?'':'<button data-a="close">Cerré la operación</button>'}<button data-a="adj">Ajustar con Binance</button>${p.closed?'':`<button data-a="resc" class="${p.resc?'on':''}">🛟 Rescate</button>`}<button data-a="del">Dejar de pilotear</button></div>${a?iaCoHTML(p,a):''}${p.resc&&!p.closed?pilRescHTML(p,a):''}
      ${p.adj?`<div class="pil-cl"><div class="mut" style="font-size:11.5px">Copiá los datos de Binance (Posiciones): precio de entrada, apalancamiento y margen. Si agregaste a la posición, poné el precio de entrada promedio y el margen total.</div><label>Precio de entrada${p.mk==='a'?'':' (el de Binance)'}<input data-x="entry" type="text" inputmode="decimal" value="${pilAvg(p)}"></label><label>Apalancamiento (X)<input data-x="lev" type="number" inputmode="numeric" min="1" max="125" value="${p.lev}"></label><label>Margen de la posición (USD)<input data-x="margin" type="number" inputmode="decimal" min="1" value="${p.margin+(p.ll?p.ll.margin:0)}"></label><label>Margen que le sumaste aparte (USD)<input data-x="extra" type="number" inputmode="decimal" min="0" value="${p.extra||0}"></label><label>Tipo de margen<select data-x="mt"><option value="aislado"${p.mt!=='cruzado'?' selected':''}>Aislado</option><option value="cruzado"${p.mt==='cruzado'?' selected':''}>Cruzado</option></select></label><label>Saldo libre de la cuenta (solo cruzado, USD)<input data-x="cuenta" type="number" inputmode="decimal" min="0" value="${p.cuenta||''}"></label><button data-a="adjok">Guardar</button><button data-a="adjno">Cancelar</button></div>`:''}</div>`);}).join('');}
/* avisos de PILOTEAR: el mismo ícono y el mismo nombre en la tarjeta, en la barra, en la notificación y en la ⓘ */
const PIL_ST={liq:['💥','LIQUIDADA','el precio pasó tu liquidación estimada (simulación).'],peligro:['🚨','SALÍ YA','estás muy cerca de la liquidación.'],stopplan:['🛑','SALÍ POR STOP','el precio pasó el stop recomendado.'],
  aviso:['⚠️','SALÍ AHORA','una vela cerró a mitad de camino al stop: se dio vuelta.'],vuelta:['🔄','SALÍ Y DALE VUELTA','además la tendencia de fondo se dio vuelta: la operación contraria tiene el movimiento a favor.'],salir:['⛔','SALÍ','el movimiento va en contra en varias temporalidades.'],
  aguantar:['⏳','AGUANTAR','vas perdiendo, pero los datos no confirman un movimiento fuerte en contra.'],mantener:['👍','MANTENER','vas ganando y no hay nada en contra.'],
  stop:['✅','DEJÁ CORRER','vas ganando y la tendencia acompaña: mové el stop a la entrada.'],asegurar:['💰','TOMÁ GANANCIA','vas ganando pero la tendencia está girando: cerrá una parte o poné el stop en la entrada.']};
const pilStNm=st=>PIL_ST[st]?PIL_ST[st][0]+' '+PIL_ST[st][1]:st;
(function(){const l=$('pilLegL');if(!l)return;const V=Object.values(PIL_ST),N=V.length-1;l.className='av-leg';l.innerHTML=V.map(([i,n,d],k)=>`<li style="--av:${Math.round(k/N*120)}">${i} <b>${n}</b>: ${d}</li>`).join('');})();
/* ---------- PILOTEAR v3: costos reales y datos de Binance ----------
   Antes: liquidación con un margen de mantenimiento fijo de 0,5 % y resultado sin comisiones ni funding.
   Ahora: margen de mantenimiento según la moneda (o el precio exacto de Binance si conectás tu clave de solo lectura),
   resultado con comisiones de entrada y salida (0,05 % cada una) y el funding acumulado, y el punto de equilibrio real. */
var PILFR={};const PIL_FEE=.0005;
const pilMMR=s=>s==='BTCUSDT'||s==='ETHUSDT'?.004:(Object.values(tickers).filter(t=>/USDT$/.test(t.s)).sort((a,b)=>b.q-a.q).slice(0,30).some(t=>t.s===s)?.0065:.01);
function pilFr(s){const f=PILFR[s];if(f&&Date.now()-f.t<10*6e4)return f.v;if(!f||!f.busy){PILFR[s]={t:f?f.t:0,v:f?f.v:null,busy:true};
    getJ(`${FAPI}/fapi/v1/premiumIndex?symbol=${s}`).then(j=>{const v=+(j&&j.lastFundingRate);PILFR[s]={t:Date.now(),v:isFinite(v)?v:null};pilRender();}).catch(()=>{PILFR[s]={t:Date.now(),v:null};});}return f?f.v:null;}
function pilCmpHTML(p,a){const mmr=pilMMR(p.sym),avg=pilAvg(p),liqN=p.bnLiq||(isFinite(pilLiqD(p))?avg*(1-p.dir*(pilLiqD(p)+.005-mmr)):NaN),notl=a.mg*p.lev,fees=notl*PIL_FEE*2,fr=pilFr(p.sym),n8=Math.floor((Date.now()-p.t)/(8*36e5)),fund=fr==null?0:-p.dir*fr*notl*n8;
  const net=a.usd-fees+fund,be=avg*(1+p.dir*(2*PIL_FEE+(fund<0?-fund/notl:0)));
  return `<details class="pil-cmp"><summary>Antes / ahora: costos reales${p.bn?' · datos de Binance':''}</summary><table><tr><th></th><th>Antes</th><th>Ahora</th></tr>
    <tr><td>Liquidación</td><td>${fpL(a.liq)}</td><td class="dn">${isFinite(liqN)?fp(liqN):'—'}<small>${p.bnLiq?'la que calcula Binance':`margen de mantenimiento ${iaD(mmr*100)} % para esta moneda (margen aislado)`}</small></td></tr>
    <tr><td>Resultado</td><td>${pilMoney(a.usd)}<small>sin costos</small></td><td class="${net>=0?'up':'dn'}">${pilMoney(net)}<small>con ${pilMoney(-fees).replace('−','−')} de comisiones${fr!=null?` y ${pilMoney(fund)} de funding`:''}</small></td></tr>
    <tr><td>Punto de equilibrio</td><td>${fp(avg)}</td><td>${fp(be)}<small>a partir de acá ganás de verdad</small></td></tr>
    <tr><td>Funding</td><td>—</td><td>${fr==null?'…':`${iaD(fr*100)} % cada 8 h<small>${fr*p.dir>0?'pagás vos':'cobrás vos'} · ${n8} cobros desde que entraste</small>`}</td></tr></table></details>`;}
/* ---------- tus datos de Binance: importar el historial (sin claves) o conectar una clave de SOLO LECTURA ----------
   La clave la creás y la pegás vos. Se usa solo para LEER desde fapi.binance.com, firmada en tu navegador; nunca se manda a otro lado.
   No pidas ni uses claves con permiso de operar o de retirar. */
var BN={k:'',s:'',rem:false,on:false,err:'',pos:[],inc:null,csv:null,off:0,busy:false};
try{const x=JSON.parse(localStorage.getItem('cv_bn')||'null');if(x&&x.k){BN.k=x.k;BN.s=x.s;BN.rem=true;}const c=JSON.parse(localStorage.getItem('cv_bn_csv')||'null');if(c)BN.csv=c;}catch(e){}
async function bnSign(q){const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(BN.s),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(q)))].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function bnGet(path,params){if(!BN.off){try{const t=await getJ(FAPI+'/fapi/v1/time');BN.off=t.serverTime-Date.now();}catch(e){}}
  const q=new URLSearchParams(Object.assign({},params||{},{timestamp:String(Date.now()+BN.off),recvWindow:'10000'})).toString();
  const r=await fetch(`${FAPI}${path}?${q}&signature=${await bnSign(q)}`,{headers:{'X-MBX-APIKEY':BN.k}});let j=null;try{j=await r.json();}catch(e){}
  if(!r.ok)throw new Error((j&&j.msg)||('error '+r.status));return j;}
async function bnPerms(){try{const q=new URLSearchParams({timestamp:String(Date.now()+(BN.off||0)),recvWindow:'10000'}).toString();
    const r=await fetch(`https://api.binance.com/sapi/v1/account/apiRestrictions?${q}&signature=${await bnSign(q)}`,{headers:{'X-MBX-APIKEY':BN.k}});if(!r.ok)return null;const j=await r.json();
    const bad=[j.enableWithdrawals&&'retirar',(j.enableSpotAndMarginTrading||j.enableMargin)&&'operar en spot o margen',j.enableFutures&&'operar futuros',(j.enableInternalTransfer||j.permitsUniversalTransfer)&&'transferir'].filter(Boolean);
    return {peligro:bad.length?bad.join(', '):null};}catch(e){return null;}}
async function bnSync(){if(!BN.k||!BN.s||BN.busy)return;BN.busy=true;
  try{const P=await bnGet('/fapi/v2/positionRisk');BN.pos=P.filter(x=>+x.positionAmt!==0);
    for(const x of BN.pos){const s=x.symbol,dir=+x.positionAmt>0?1:-1,lev=+x.leverage||1,entry=+x.entryPrice,qty=Math.abs(+x.positionAmt),mg=x.marginType==='isolated'&&+x.isolatedMargin>0?+x.isolatedMargin:qty*entry/lev;
      let p=PIL.find(y=>y.bn&&y.sym===s&&y.dir===dir&&!y.closed);if(!p&&pilBnOff().has('bn-'+s+'-'+dir))continue;
      if(!p){p={id:'bn-'+s+'-'+dir,sym:s,dir,entry,lev,margin:+mg.toFixed(2),t:Date.now(),state:null,ll:null,closed:false,bn:true};PIL.push(p);}else Object.assign(p,{entry,lev,margin:+mg.toFixed(2)});
      p.bnLiq=+x.liquidationPrice||null;p.bnPnl=+x.unRealizedProfit;p.bnMT=x.marginType;}
    {const off=pilBnOff();let ch=0;for(const k of [...off])if(!BN.pos.some(x=>'bn-'+x.symbol+'-'+(+x.positionAmt>0?1:-1)===k)){off.delete(k);ch=1;}if(ch)pilBnOff(off);}
    PIL=PIL.filter(p=>!(p.bn&&!p.closed&&!BN.pos.some(x=>x.symbol===p.sym&&(+x.positionAmt>0?1:-1)===p.dir)));
    if(!BN.inc||Date.now()-BN.inc.t>30*6e4){const I=await bnGet('/fapi/v1/income',{startTime:String(Date.now()-30*864e5),limit:'1000'});BN.inc={t:Date.now(),rows:I};}
    BN.err='';BN.on=true;savePil();pilTick();}
  catch(e){BN.on=false;BN.err=/Failed to fetch|NetworkError|Load failed/i.test(String(e.message))?'Tu navegador no dejó conectarse directo con Binance. Usá la importación del archivo (funciona igual).':'Binance respondió: '+e.message;}
  finally{BN.busy=false;bnRender();pilRender();}}
/* resumen de resultados: del historial de ingresos de Binance (30 días) o del archivo importado */
function bnSummary(){let R=null;
  if(BN.inc&&BN.inc.rows){const by={},s={pnl:0,fee:0,fund:0,n:0,w:0};for(const x of BN.inc.rows){const v=+x.income;if(x.incomeType==='REALIZED_PNL'){s.pnl+=v;s.n++;if(v>0)s.w++;by[x.symbol]=(by[x.symbol]||0)+v;}else if(x.incomeType==='COMMISSION')s.fee+=v;else if(x.incomeType==='FUNDING_FEE')s.fund+=v;}
    R={src:'Binance · últimos 30 días',...s,by};}
  else if(BN.csv)R={src:`archivo importado (${BN.csv.name})`,...BN.csv.s};
  if(!R)return '';const net=R.pnl+R.fee+R.fund,top=Object.entries(R.by||{}).sort((a,b)=>b[1]-a[1]);
  return `<div class="int-g"><div>Resultado realizado<b class="${R.pnl>=0?'up':'dn'}">${pilMoney(R.pnl)}</b><small>${R.n} cierres · ${R.n?Math.round(R.w/R.n*100):0} % ganadores</small></div>
    <div>Comisiones<b class="dn">${pilMoney(R.fee)}</b><small>lo que cobró Binance</small></div><div>Funding<b class="${R.fund>=0?'up':'dn'}">${pilMoney(R.fund)}</b><small>cobrado o pagado</small></div>
    <div>Neto<b class="${net>=0?'up':'dn'}">${pilMoney(net)}</b><small>${esc(R.src)}</small></div>
    ${top.length?`<div>Tu mejor moneda<b class="up">${top[0][0].replace('USDT','')}</b><small>${pilMoney(top[0][1])}</small></div><div>Tu peor moneda<b class="dn">${top.at(-1)[0].replace('USDT','')}</b><small>${pilMoney(top.at(-1)[1])}</small></div>`:''}</div>`;}
/* archivo CSV del historial de operaciones de futuros de Binance (en inglés o en español) */
function bnParseCsv(txt,name){const L=txt.replace(/\r/g,'').split('\n').filter(x=>x.trim());if(L.length<2)throw new Error('el archivo está vacío');
  const sp=l=>{const o=[];let c='',q=false;for(const ch of l){if(ch==='"')q=!q;else if((ch===','||ch===';')&&!q){o.push(c);c='';}else c+=ch;}o.push(c);return o.map(x=>x.trim());};
  const H=sp(L[0]).map(x=>x.toLowerCase()),col=re=>H.findIndex(h=>re.test(h));const iS=col(/symbol|par|s[ií]mbolo|contrato/),iR=col(/realiz/),iF=col(/fee|comisi/);
  if(iR<0)throw new Error('no encuentro la columna de beneficio realizado: exportá "Historial de operaciones" de Futuros');
  const s={pnl:0,fee:0,fund:0,n:0,w:0,by:{}},num=x=>parseFloat(String(x||'').replace(/[^0-9.\-eE]/g,''))||0;
  for(const l of L.slice(1)){const r=sp(l),v=num(r[iR]),sym=(r[iS]||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(v!==0){s.pnl+=v;s.n++;if(v>0)s.w++;s.by[sym]=(s.by[sym]||0)+v;}if(iF>=0)s.fee-=Math.abs(num(r[iF]));}
  return {name,t:Date.now(),s};}
function bnRender(){const el=$('bnBox');if(!el)return;if(el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  el.innerHTML=`<details class="bn"${BN.on||BN.csv?' open':''}><summary>🔗 Mis datos de Binance ${BN.on?`<span class="up">· conectado · ${BN.pos.length} posiciones</span>`:BN.csv?'<span class="mut">· historial importado</span>':''}</summary>
    <div class="bn-g"><div><b>1. Importar tu historial (sin claves, lo más seguro)</b><ol><li>En Binance: Órdenes → Futuros → Historial de operaciones.</li><li>Exportar → elegí el período → descargá el archivo.</li><li>Subilo acá:</li></ol><input type="file" id="bnCsv" accept=".csv,text/csv"></div>
      <div><b>2. Conectar con una clave de SOLO LECTURA</b><ol><li>En Binance: Perfil → Gestión de API → Crear API.</li><li>Dejá tildado <b>solo "Habilitar lectura"</b>. No tildes futuros, spot ni retiros.</li><li>Pegá la clave y el secreto acá.</li></ol>
        ${BN.k?`<div class="mut">Clave cargada (${esc(BN.k.slice(0,4))}…${esc(BN.k.slice(-4))}).</div><button type="button" id="bnSync">Actualizar ahora</button> <button type="button" id="bnOff">Desconectar y borrar la clave</button>`
          :`<input id="bnK" type="password" placeholder="API key" autocomplete="off"><input id="bnS" type="password" placeholder="Secret key" autocomplete="off"><label class="mut"><input type="checkbox" id="bnRem"> recordar en este navegador</label> <button type="button" id="bnGo">Conectar</button>`}
        <div class="mut">La clave queda solo en este navegador (si no tildás "recordar", se borra al cerrar la página) y se usa solo para leer desde Binance. Antes de usarla reviso sus permisos: si puede operar, transferir o retirar, no la acepto.</div></div></div>
    ${BN.err?`<div class="err">${esc(BN.err)}</div>`:''}${bnSummary()}</details>`;
  const go=$('bnGo');if(go)go.onclick=async()=>{const k=$('bnK').value.trim(),s=$('bnS').value.trim();if(!k||!s){BN.err='Pegá la clave y el secreto.';bnRender();return;}
    if(!/^[A-Za-z0-9]{20,128}$/.test(k)||!/^[A-Za-z0-9]{20,128}$/.test(s)){BN.err='La clave o el secreto no tienen el formato de Binance.';bnRender();return;}
    BN.k=k;BN.s=s;BN.rem=$('bnRem').checked;
    /* seguridad: antes de usarla se pregunta a Binance qué permisos tiene; si puede operar o retirar, no se usa ni se guarda */
    const P=await bnPerms();if(P&&P.peligro){BN.k=BN.s='';BN.err='Esa clave tiene permiso para '+P.peligro+'. Por seguridad no la uso ni la guardo: borrala en Binance y creá una con solo "Habilitar lectura".';bnRender();return;}
    BN.permOk=!!P;try{if(BN.rem)localStorage.setItem('cv_bn',JSON.stringify({k,s}));}catch(e){}bnSync();};
  const off=$('bnOff');if(off)off.onclick=()=>{BN.k=BN.s='';BN.on=false;BN.inc=null;BN.pos=[];try{localStorage.removeItem('cv_bn');}catch(e){}PIL=PIL.filter(p=>!p.bn);savePil();bnRender();pilRender();};
  const sy=$('bnSync');if(sy)sy.onclick=()=>{BN.inc=null;bnSync();};
  const f=$('bnCsv');if(f)f.onchange=async()=>{const file=f.files[0];if(!file)return;try{BN.csv=bnParseCsv(await file.text(),file.name);try{localStorage.setItem('cv_bn_csv',JSON.stringify(BN.csv));}catch(e){}BN.err='';}catch(e){BN.err='No pude leer el archivo: '+e.message;}bnRender();};}
setInterval(()=>{if(BN.k&&BN.s)bnSync();},6e4);setTimeout(()=>{bnRender();if(BN.k&&BN.s)bnSync();},3000);
let pilSel=0;
const pilMk=()=>($('pilMk')||{}).value==='a'?'a':'c';
const pilSymOf=v=>{const q=String(v||'').trim().toUpperCase().replace(/[\/\s]/g,'');if(pilMk()==='a')return STK[q]?q:(STK[q.replace(/USDT$/,'')]?q.replace(/USDT$/,''):'');const c=q.replace(/USDT$/,'');return tickers[c+'USDT']?c+'USDT':'';};
function pilMkSet(){const a=pilMk()==='a';$('pilQl').textContent=a?'Acción':'Moneda';$('pilSym').placeholder=a?'Buscar acción (AAPL, NVDA, SPY…)':'Buscar moneda (BTC, ETH, SOL…)';
  $('pilX').value=a?'1':($('pilX').value==='1'?'10':$('pilX').value);$('pilSym').value='';$('pilPx').placeholder='ej. '+(a?'190':'85000');}
function pilFill(){if(pilMk()==='a'){const q=$('pilSym').value.trim().toUpperCase();let arr=Object.values(STK).filter(x=>x.c>0&&x.s);
    if(q)arr=arr.filter(x=>x.s.includes(q)).sort((a,b)=>(b.s.startsWith(q)-a.s.startsWith(q))||(b.q||0)-(a.q||0));else arr.sort((a,b)=>(b.q||0)-(a.q||0));arr=arr.slice(0,60);if(pilSel>=arr.length)pilSel=0;
    $('pilList').innerHTML=arr.map((t,i)=>`<div class="row${i===pilSel?' sel':''}" data-s="${t.s}"><span><b>${t.s}</b><small>${t.ex?' '+t.ex:''}</small></span><span>${fp(t.c)}</span><span class="${(t.p||0)>=0?'up':'dn'}">${fpct(t.p||0)}</span></div>`).join('')||`<div style="padding:12px 16px;color:var(--mut)">${Object.keys(STK).length?'Sin resultados':'Cargando acciones…'}</div>`;return;}
  const q=$('pilSym').value.trim().toUpperCase().replace(/[\/\s]|USDT$/g,'');let arr=Object.values(tickers).filter(t=>t.s.endsWith('USDT'));
  if(q)arr=arr.filter(t=>t.s.replace('USDT','').includes(q)).sort((a,b)=>(b.s.startsWith(q)-a.s.startsWith(q))||b.q-a.q);else arr.sort((a,b)=>b.q-a.q);arr=arr.slice(0,60);if(pilSel>=arr.length)pilSel=0;
  $('pilList').innerHTML=arr.map((t,i)=>`<div class="row${i===pilSel?' sel':''}" data-s="${t.s}"><span><b>${t.s.replace('USDT','')}</b><small>/USDT</small></span><span>${fp(t.c)}</span><span class="${t.p>=0?'up':'dn'}">${fpct(t.p)}</span></div>`).join('')||'<div style="padding:12px 16px;color:var(--mut)">Sin resultados</div>';}
function pilDD(o){const d=$('pilDD');if(o){pilFill();d.hidden=false;}else d.hidden=true;}
function pilPick(s){$('pilSym').value=s.replace('USDT','');pilDD(false);$('pilSym').oninput&&$('pilSym').oninput({pick:1});$('pilPx').focus();}
function pilOpen(){const b=$('pilBox');b.hidden=false;pilFill();pilRender();b.scrollIntoView({behavior:'smooth',block:'start'});}
$('pilDrw').onclick=()=>{drawer(false);if(mode==='a'&&$('pilMk')){$('pilMk').value='a';pilMkSet();}setTimeout(pilOpen,260);};
$('pilMk').onchange=()=>{pilMkSet();pilSel=0;};$('pilMt').onchange=()=>{$('pilCtaL').hidden=$('pilMt').value!=='cruzado';};if(mode==='a'){$('pilMk').value='a';pilMkSet();}
$('pilInfo').onclick=()=>{const l=$('pilLeg'),o=l.hidden;l.hidden=!o;$('pilInfo').setAttribute('aria-expanded',String(o));};
$('pilSym').onfocus=()=>{pilSel=0;pilDD(true);};
$('pilSym').onblur=()=>setTimeout(()=>pilDD(false),200);
$('pilSym').oninput=e=>{const s=pilSymOf($('pilSym').value),c=s?(pilMk()==='a'?STK[s].c:tickers[s].c):null;$('pilPx').placeholder=c?'ahora '+fp(c):'ej. '+(pilMk()==='a'?'190':'85000');if(!(e&&e.pick)){pilSel=0;pilDD(true);}};
$('pilSym').onkeydown=e=>{const rows=$('pilList').querySelectorAll('.row');if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if($('pilDD').hidden){pilDD(true);return;}pilSel=Math.max(0,Math.min(rows.length-1,pilSel+(e.key==='ArrowDown'?1:-1)));rows.forEach((r,i)=>r.classList.toggle('sel',i===pilSel));rows[pilSel]&&rows[pilSel].scrollIntoView({block:'nearest'});}
  else if(e.key==='Enter'){e.preventDefault();const r=rows[pilSel]||rows[0];if(r&&!$('pilDD').hidden)pilPick(r.dataset.s);}else if(e.key==='Escape')pilDD(false);};
$('pilDD').onmousedown=e=>e.preventDefault();
$('pilList').onclick=e=>{const r=e.target.closest('.row');if(r)pilPick(r.dataset.s);};
$('pilGo').onclick=()=>{const mk=pilMk(),s=pilSymOf($('pilSym').value),t=s?(mk==='a'?STK[s]:tickers[s]):null,err=$('pilErr');err.textContent='';
  if(!t){err.textContent=mk==='a'?'Elegí una acción de la lista.':'Elegí una moneda de la lista (pares con USDT).';return;}
  const raw=$('pilPx').value.trim(),px=raw?parsePx(raw,t.c):t.c;if(!(px>0)){err.textContent='Escribí el precio en el que entraste.';return;}
  const X=Math.round(+$('pilX').value);if(!(X>=1&&X<=125)){err.textContent='El apalancamiento tiene que estar entre 1 y 125.';return;}
  if(PIL.filter(p=>!p.bn).length>=20){err.textContent='Máximo 20 operaciones a la vez: dejá de pilotear alguna.';return;}
  const mt=$('pilMt').value==='cruzado'?'cruzado':'aislado',p={id:s+'-'+Date.now(),sym:s,mk,tf:'4h',mt,cuenta:mt==='cruzado'?Math.max(0,+$('pilCta').value||0):0,extra:0,open:true,dir:+$('pilDir').value,entry:px,lev:X,margin:Math.max(1,+$('pilM').value||100),t:Date.now(),state:null,ll:null,closed:false};
  PIL.push(p);savePil();$('pilSym').value='';$('pilPx').value='';pilGoChart(p,false);pilRender();pilTick();};
/* lleva el gráfico al activo y a la temporalidad de la operación (cambia a ACCIONES o a cripto si hace falta) */
function pilGoChart(p,scroll=true){const a=p.mk==='a';if(a&&mode!=='a')applyMode('a');else if(!a&&mode==='a')applyMode('medio');
  setTimeout(()=>{try{if(symbol!==p.sym)select(p.sym);const t=pilTfOf(p);if(TF_MODE[mode]&&TF_MODE[mode].includes(t)&&tf!==t){tf=t;renderTfs();loadChart();}}catch(e){}},a?400:60);
  if(scroll)$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});}
/* ======== diciembre 2026 · MI CALENDARIO (Pilotear) ======== (la sección "Mi estrategia" se quitó el 7/12/2026 a pedido del usuario; está en el historial de git) */
const planT=()=>{try{localStorage.setItem('cv_plan_t',String(Date.now()));}catch(e){}if(typeof cloudSave==='function')cloudSave();};
/* Calendario: cada día con una regla. Por defecto (lo que pediste): lunes a jueves 🟢 long (evitar short; si short, poco margen); viernes a domingo 🔴 posibles caídas: no long y poca palanca.
   Dato (BTC 1 h 2020-2026, investigacion-crash.js): en fin de semana la chance de una caída de 7 % en 24 h fue 0,7 a 0,9 veces la de los días de semana, y las caídas fuertes empezaron más seguido jueves (29), miércoles y domingo (25) y lunes (28) que viernes (9). */
const CAL_R={long:{ic:'🟢',n:'Long',t:'Operar en long. Evitar short; si hacés short, con poco margen.'},cuid:{ic:'🔴',n:'Cuidado',t:'Más caídas: no abrir long y evitar mucha palanca.'},vol:{ic:'⚠️',n:'Volátil',t:'Se mueve mucho para los dos lados: poca palanca y stops más lejos.'},finde:{ic:'😴',n:'Poco volumen',t:'Mercado más fino: se mueve con menos plata. Poca palanca, no perseguir subas ni bajas.'},libre:{ic:'⚪',n:'Libre',t:'Sin regla especial.'},no:{ic:'⛔',n:'No operar',t:'No abrir operaciones.'},short:{ic:'🔻',n:'Short',t:'Preferir short; long solo con poco margen.'}};
/* Estadística por día (investigacion-dias.js, 7/12/2026): 30 criptos de Binance, velas de 1 h, día de Argentina. a4 = 4 años, a1 = último año.
   bs/cs = % de días que sube BTC / las 30; bp/cp = cambio promedio %; bc/cc = % de días con caída fuerte (BTC ≤ −3 %, alts ≤ −5 %); bu = % con suba fuerte de BTC; v = volumen comparado con su semana; r = rango del día de BTC %. */
const CAL_DATA={"0":{"a4":{"bs":55.98,"bp":0.19,"bc":5.74,"bu":8.13,"cs":48.27,"cp":-0.1,"cc":8.25,"v":0.72,"r":3.15},"a1":{"bs":59.62,"bp":0.29,"bc":3.85,"bu":3.85,"cs":50.83,"cp":0.16,"cc":3.97,"v":0.71,"r":3}},"1":{"a4":{"bs":50.48,"bp":0.45,"bc":7.21,"bu":15.87,"cs":49,"cp":0.2,"cc":9.68,"v":1.16,"r":4.13},"a1":{"bs":44.23,"bp":0.15,"bc":5.77,"bu":13.46,"cs":48.33,"cp":0.03,"cc":5.9,"v":1.11,"r":3.66}},"2":{"a4":{"bs":49.28,"bp":0.03,"bc":6.7,"bu":8.13,"cs":46.96,"cp":-0.01,"cc":9.04,"v":1.15,"r":3.73},"a1":{"bs":42.31,"bp":-0.16,"bc":3.85,"bu":5.77,"cs":46.22,"cp":0.09,"cc":5.58,"v":1.09,"r":3.34}},"3":{"a4":{"bs":53.11,"bp":0.4,"bc":7.66,"bu":14.35,"cs":47.57,"cp":0.38,"cc":8.76,"v":1.17,"r":4.1},"a1":{"bs":42.31,"bp":-0.29,"bc":5.77,"bu":7.69,"cs":35.32,"cp":-0.71,"cc":10.06,"v":1.13,"r":3.86}},"4":{"a4":{"bs":43.06,"bp":-0.46,"bc":11.48,"bu":6.7,"cs":43.23,"cp":-0.43,"cc":11.68,"v":1.14,"r":4.01},"a1":{"bs":40.38,"bp":-0.64,"bc":13.46,"bu":5.77,"cs":43.27,"cp":-0.51,"cc":11.54,"v":1.17,"r":4.11}},"5":{"a4":{"bs":49.76,"bp":0.07,"bc":9.57,"bu":9.57,"cs":53.56,"cp":0.48,"cc":9.69,"v":1.12,"r":3.91},"a1":{"bs":50,"bp":-0.26,"bc":9.62,"bu":9.62,"cs":47.82,"cp":0.42,"cc":8.65,"v":1.15,"r":4}},"6":{"a4":{"bs":55.98,"bp":0.02,"bc":1.91,"bu":0.96,"cs":48.01,"cp":-0.02,"cc":6.15,"v":0.55,"r":2},"a1":{"bs":53.85,"bp":-0.15,"bc":3.85,"bu":0,"cs":41.6,"cp":-0.46,"cc":6.86,"v":0.63,"r":2.48}}};
const CAL_DEF={0:'finde',1:'long',2:'libre',3:'vol',4:'cuid',5:'vol',6:'finde'};
var CALU={sem:Object.assign({},CAL_DEF),dias:{},nota:{},mes:null,sel:null,v:3};try{const c=JSON.parse(localStorage.getItem('cv_cal')||'null');if(c){CALU=Object.assign(CALU,c,{sem:Object.assign({},CALU.sem,c.sem||{})});if((c.v||1)<3){CALU.sem=Object.assign({},CAL_DEF);CALU.v=3;localStorage.setItem('cv_cal',JSON.stringify(CALU));planT();}}}catch(e){}
const calSave=()=>{try{localStorage.setItem('cv_cal',JSON.stringify(CALU));}catch(e){}planT();};
const calKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const calRegla=d=>CALU.dias[calKey(d)]||CALU.sem[d.getDay()]||'libre';
function calRender(){const el=$('calBody');if(!el)return;const n0=v=>(+v).toLocaleString('es-AR',{maximumFractionDigits:1}),sgn=v=>(v>=0?'+':'')+(+v).toLocaleString('es-AR',{maximumFractionDigits:2});const hoy=new Date(),base=CALU.mes?new Date(CALU.mes+'-01T12:00:00'):new Date(hoy.getFullYear(),hoy.getMonth(),1),y=base.getFullYear(),m=base.getMonth();
  const first=new Date(y,m,1),pad=(first.getDay()+6)%7,days=new Date(y,m+1,0).getDate(),DN=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'],sel=CALU.sel;
  let g='';for(let i=0;i<pad;i++)g+='<span></span>';for(let k=1;k<=days;k++){const d=new Date(y,m,k),r=CAL_R[calRegla(d)],key=calKey(d),own=!!CALU.dias[key];
    g+=`<button type="button" class="cal-d r-${calRegla(d)}${key===calKey(hoy)?' hoy':''}${key===sel?' sel':''}" data-cd="${key}" title="${r.n}${CALU.nota[key]?': '+esc(CALU.nota[key]):''}"><b>${k}</b><i>${r.ic}</i>${own?'<em>•</em>':''}${CALU.nota[key]?'<em>✎</em>':''}</button>`;}
  const sd=sel?new Date(sel+'T12:00:00'):null;
  el.innerHTML=`<div class="cal-nav"><button type="button" data-cm="-1">‹</button><b>${(t=>t[0].toUpperCase()+t.slice(1))(base.toLocaleDateString('es-AR',{month:'long',year:'numeric'}))}</b><button type="button" data-cm="1">›</button></div>
    <div class="cal-g">${DN.map(x=>`<span class="cal-h">${x}</span>`).join('')}${g}</div>
    ${sd?`<div class="cal-e"><b>${(t=>t[0].toUpperCase()+t.slice(1))(sd.toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'}))}</b><div class="cal-o">${Object.entries(CAL_R).map(([k,r])=>`<button type="button" data-cr="${k}" class="${calRegla(sd)===k?'on':''}">${r.ic} ${r.n}</button>`).join('')}<button type="button" data-cr="">↺ Como el día de semana</button></div><input id="calNota" type="text" placeholder="Nota para ese día (opcional)" value="${esc(CALU.nota[sel]||'')}"></div>`:'<div class="mut" style="font-size:12px">Tocá un día para cambiarle la regla o anotar algo.</div>'}
    <div class="pan-h" style="margin-top:10px">Regla de cada día de la semana</div><div class="cal-w">${[1,2,3,4,5,6,0].map(w=>`<label>${DN[(w+6)%7]}<select data-cw="${w}">${Object.entries(CAL_R).map(([k,r])=>`<option value="${k}"${CALU.sem[w]===k?' selected':''}>${r.ic} ${r.n}</option>`).join('')}</select></label>`).join('')}</div>
    <div class="cal-l">${Object.values(CAL_R).map(r=>`<div>${r.ic} <b>${r.n}:</b> ${r.t}</div>`).join('')}</div>
    <div class="pan-h" style="margin-top:12px">📊 Qué pasó cada día <small class="mut">(4 años · último año, día de Argentina)</small></div>
    <div class="pan-w"><table class="pan-t cal-t"><tr><th>Día</th><th>BTC sube</th><th>Caída fuerte BTC</th><th>Alts: cambio prom.</th><th>Volumen</th><th>Regla</th></tr>${[1,2,3,4,5,6,0].map(w=>{const A=CAL_DATA[w].a4,B=CAL_DATA[w].a1,c=v=>v<0?'dn':v>0?'up':'',r=CAL_R[CALU.sem[w]]||CAL_R.libre;return `<tr><th>${DN[(w+6)%7]}</th><td>${n0(A.bs)} · ${n0(B.bs)} %</td><td class="${B.bc>=9?'dn':''}">${n0(A.bc)} · ${n0(B.bc)} %</td><td><span class="${c(A.cp)}">${sgn(A.cp)}</span> · <span class="${c(B.cp)}">${sgn(B.cp)}</span> %</td><td class="${B.v<.85?'y':''}">${n0(B.v*100)} %</td><td>${r.ic}</td></tr>`;}).join('')}</table></div>
    <div class="mut" style="font-size:11.5px;margin-top:6px;line-height:1.5">• <b>El jueves es el peor día</b>: BTC subió solo el 43 % de los jueves (40 % el último año) y tuvo caídas fuertes el 11,5 % de las veces (13,5 % el último año), contra 6 a 7 % los otros días hábiles. Es la diferencia más clara. El último año, el <b>miércoles</b> también fue malo para las alts.<br>• <b>Sábado y domingo son los días de poco volumen</b> (55 a 80 % de lo normal): es el mercado "frágil" que decís. En BTC fueron los días más tranquilos y con menos caídas fuertes, pero el domingo fue el que más se movió por cada dólar operado. Las alts cayeron en promedio los sábados del último año.<br>• <b>El viernes se mueve fuerte para los dos lados</b> (en BTC, tantas caídas como subas fuertes; las alts subieron en promedio). <b>El lunes</b> tuvo más subas fuertes de BTC.<br>• <b>Horas</b>: lo que más se mueve es de <b>10 a 13 h</b> de Argentina (abre la bolsa de EE. UU.): el doble que de madrugada. Lo más tranquilo, de 1 a 8 h y de 16 a 21 h.<br>• Ojo: son promedios chicos al lado de lo que se mueve un día (1,5 a 2 % en BTC). Sirven para elegir con cuánta palanca entrar, no para adivinar la dirección.</div>`;
  el.onclick=e=>{const a=e.target.closest('[data-cm]'),b=e.target.closest('[data-cd]'),c=e.target.closest('[data-cr]');
    if(a){const nb=new Date(y,m+ +a.dataset.cm,1);CALU.mes=nb.getFullYear()+'-'+String(nb.getMonth()+1).padStart(2,'0');calSave();calRender();}
    if(b){CALU.sel=CALU.sel===b.dataset.cd?null:b.dataset.cd;calSave();calRender();}
    if(c&&CALU.sel){if(c.dataset.cr)CALU.dias[CALU.sel]=c.dataset.cr;else delete CALU.dias[CALU.sel];calSave();calRender();calHoy();}};
  el.querySelectorAll('[data-cw]').forEach(x=>x.onchange=()=>{CALU.sem[x.dataset.cw]=x.value;calSave();calRender();calHoy();});
  const n=$('calNota');if(n)n.onchange=()=>{const v=n.value.trim();if(v)CALU.nota[CALU.sel]=v;else delete CALU.nota[CALU.sel];calSave();calRender();};calHoy();}
function calHoy(){const d=new Date(),k=calRegla(d),r=CAL_R[k],el=$('calHoy');if(el)el.innerHTML=`<span>Hoy ${d.toLocaleDateString('es-AR',{weekday:'long'})}: <b>${r.ic} ${r.n}</b> · ${r.t}${CALU.nota[calKey(d)]?` · ✎ ${esc(CALU.nota[calKey(d)])}`:''}</span>`;
  const s=$('calSum');if(s)s.textContent=`· hoy ${r.ic} ${r.n}`;calCheck();}
/* aviso si la operación que vas a cargar no sigue la regla de hoy */
function calCheck(){const w=$('calWarn');if(!w||!$('pilDir'))return;const k=calRegla(new Date()),d=+$('pilDir').value,x=+$('pilX').value||1,mg=+$('pilM').value||0;let t='';
  if(k==='no')t='⛔ Tu calendario dice <b>no operar hoy</b>.';else if(k==='cuid'&&d>0)t='🔴 Tu calendario dice <b>no abrir long hoy</b> (posibles caídas).';else if(k==='cuid'&&x>5)t=`🔴 Tu calendario dice <b>evitar mucha palanca hoy</b>: estás en × ${x}.`;
  else if(k==='long'&&d<0)t=`🟢 Hoy tu regla es <b>long</b>. Si hacés short, que sea con poco margen${''}.`;
  else if(k==='short'&&d>0)t='🔻 Hoy tu regla es <b>short</b>: long solo con poco margen.';
  else if((k==='vol'||k==='finde')&&x>5)t=`${CAL_R[k].ic} Hoy es un día de <b>${CAL_R[k].n.toLowerCase()}</b>: estás en × ${x}, mejor poca palanca.`;
  w.hidden=!t;w.innerHTML=t;}
['pilDir','pilX','pilM'].forEach(id=>{const e=$(id);if(e)e.addEventListener('input',calCheck),e.addEventListener('change',calCheck);});
document.addEventListener('toggle',e=>{const t=e.target;if(!t||!t.open)return;if(t.id==='calBox')calRender();},true);
setTimeout(calHoy,1500);setInterval(calHoy,10*6e4);
/* diciembre 2026 · MODO FONDEO: las reglas con las que las empresas de fondeo (FTMO y otras) evalúan a un trader, aplicadas a tus operaciones de Pilotear.
   Por qué: la causa más común por la que se pierde una evaluación es pasar la pérdida máxima del día, y los que aprueban suelen arriesgar 0,5 a 1 % de la cuenta por operación.
   Se probó también como freno automático para los bots y la IA (herramientas: .inv/fondeo.py, diciembre 2026) y NO mejoró el resultado por operación:
   solo bajaba la cantidad de operaciones. Por eso es una herramienta para vos, no un cambio en los bots. */
const FOND_P={ftmo2:{n:'FTMO 2 fases',obj:10,dia:5,max:10},ftmo1:{n:'FTMO 1 fase',obj:10,dia:3,max:10},prop:{n:'Prudente (personal)',obj:0,dia:2,max:6}};
var FOND={cta:10000,p:'ftmo2',r:1,t0:new Date().setHours(0,0,0,0),j:[],ce:'',cs:'',cl:'10'};try{const f=JSON.parse(localStorage.getItem('cv_fond')||'null');if(f)FOND=Object.assign(FOND,f);}catch(e){}
function fondSave(){try{localStorage.setItem('cv_fond',JSON.stringify(FOND));}catch(e){}try{planT();}catch(e){}}
/* al borrar una operación de Pilotear se anota su último resultado como cerrado (si la deshacés, se quita) */
function fondCierre(p,quitar){if(!p||!p.a||p.a.usd==null)return;if(quitar){FOND.j=FOND.j.filter(x=>x.id!==p.id);}else FOND.j.push({id:p.id,t:Date.now(),usd:+p.a.usd,sym:p.sym});FOND.j=FOND.j.slice(-500);fondSave();try{fondRender();}catch(_){}}
function fondRender(){const el=$('fondBody');if(!el)return;if(el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  const P=FOND_P[FOND.p]||FOND_P.ftmo2,C=FOND.cta||10000,d0=new Date();d0.setHours(0,0,0,0);
  const open=PIL.filter(p=>!p.closed&&p.a&&p.a.usd!=null),abierto=open.reduce((a,p)=>a+p.a.usd,0),CJ=FOND.j.map(x=>({t:x.t,usd:x.usd})).concat((typeof JRN!=='undefined'?JRN:[]).filter(j=>j.t1&&j.pnl!=null).map(j=>({t:j.t1,usd:+j.pnl}))),hoyC=CJ.filter(x=>x.t>=d0.getTime()).reduce((a,x)=>a+x.usd,0),totC=CJ.filter(x=>x.t>=FOND.t0).reduce((a,x)=>a+x.usd,0);
  const hoy=hoyC+abierto,tot=totC+abierto,limD=C*P.dia/100,limM=C*P.max/100,obj=C*P.obj/100,uD=Math.max(0,-hoy)/limD,uM=Math.max(0,-tot)/limM;
  const bar=(u,lab)=>`<div class="fond-bar"><i style="width:${Math.min(100,u*100).toFixed(0)}%;background:${u>=1?'#ef454a':u>=.6?'#f0b90b':'#20b26c'}"></i></div><small class="mut">${lab}</small>`;
  const est=uD>=1||uM>=1?`<div class="pil-st r">🛑 <b>Pasaste el límite${uM>=1?' de pérdida máxima':' del día'}.</b> En una evaluación real estaría perdida. ${uM>=1?'Pará y revisá qué pasó antes de seguir.':'No abras nada más hasta mañana.'}</div>`:uD>=.6?`<div class="pil-st y">⚠️ Ya usaste el ${Math.round(uD*100)} % de la pérdida permitida del día. Es la regla que más evaluaciones hace perder: frená o achicá.</div>`:'';
  const rk=open.map(p=>{const a=p.a,st=a.exitAt||a.liq,avg=a.avg||p.entry;if(!isFinite(st)||!avg)return null;const loss=Math.max(0,-p.dir*(st/avg-1))*p.lev*p.margin,pc=loss/C*100;return {p,loss,pc,st};}).filter(Boolean);
  const rkH=rk.length?rk.map(x=>`<div class="fond-r ${x.pc>FOND.r*1.5?'dn':x.pc>FOND.r?'y':''}"><b>${esc(x.p.sym.replace('USDT',''))}</b><span>si toca ${x.p.a.exitAt?'tu salida':'la liquidación'} (${fp(x.st)}): −${fusdN(x.loss)} = ${x.pc.toFixed(1).replace('.',',')} % de la cuenta</span></div>`).join(''):'<div class="mut">Sin operaciones abiertas.</div>';
  const rTot=rk.reduce((a,x)=>a+x.pc,0);
  el.innerHTML=`<div class="fond-f"><label>Cuenta (USD)<input id="fondCta" type="text" inputmode="decimal" value="${C}"></label><label>Reglas<select id="fondP">${Object.entries(FOND_P).map(([k,v])=>`<option value="${k}"${k===FOND.p?' selected':''}>${v.n}</option>`).join('')}</select></label><label>Riesgo por operación (%)<input id="fondR" type="text" inputmode="decimal" value="${FOND.r}"></label></div>
    <div class="mut" style="font-size:11.5px;margin:4px 0 8px">${P.n}: ${P.obj?`objetivo +${P.obj} % · `:''}pérdida máxima del día −${P.dia} % · pérdida máxima total −${P.max} % de la cuenta.</div>
    ${est}
    <div class="fond-g"><div><span>Hoy</span><b class="${hoy>=0?'up':'dn'}">${hoy>=0?'+':'−'}${fusdN(Math.abs(hoy))}</b>${bar(uD,`límite del día −${fusdN(limD)}`)}</div>
      <div><span>Desde que empezaste</span><b class="${tot>=0?'up':'dn'}">${tot>=0?'+':'−'}${fusdN(Math.abs(tot))}</b>${bar(uM,`límite total −${fusdN(limM)}${obj?` · objetivo +${fusdN(obj)} (${Math.max(0,Math.round(tot/obj*100))} %)`:''}`)}</div></div>
    <div class="pan-h" style="margin-top:10px">Riesgo de cada operación abierta <small class="mut">(los que aprueban suelen arriesgar 0,5 a 1 % por operación)</small></div>${rkH}
    ${rk.length>1?`<div class="mut" style="font-size:12px">Si todas tocan su salida a la vez (como en una tormenta): −${rTot.toFixed(1).replace('.',',')} % de la cuenta${rTot>P.dia?` → <b class="dn">pasa el límite del día</b>`:''}.</div>`:''}
    <div class="pan-h" style="margin-top:10px">🧮 Calculadora de tamaño</div>
    <div class="fond-f"><label>Entrada<input id="fondE" type="text" inputmode="decimal" placeholder="ej. 45000" value="${esc(FOND.ce||'')}"></label><label>Stop<input id="fondS" type="text" inputmode="decimal" placeholder="ej. 44100" value="${esc(FOND.cs||'')}"></label><label>Apalancamiento<input id="fondL" type="text" inputmode="decimal" value="${esc(FOND.cl||'10')}"></label></div><div id="fondCalc" class="fond-c mut">Poné entrada y stop: te digo qué margen usar para arriesgar ${String(FOND.r).replace('.',',')} % de la cuenta (${fusdN(C*FOND.r/100)}).</div>
    <div class="mut" style="font-size:11px;margin-top:8px">El resultado suma lo abierto, lo que cerraste en Pilotear (Mi diario) y las operaciones que borraste con la 🗑 (se toma su último resultado). <button type="button" class="lnk" id="fondReset">Empezar de cero</button></div>`;
  const num=id=>{const v=String($(id).value).trim();return parseFloat(v.includes(',')?v.replace(/\./g,'').replace(',','.'):v);};
  const calc=()=>{const e=num('fondE'),s2=num('fondS'),l=num('fondL')||1;if(!(e>0&&s2>0)||e===s2){$('fondCalc').textContent=`Poné entrada y stop: te digo qué margen usar para arriesgar ${String(FOND.r).replace('.',',')} % de la cuenta (${fusdN(C*FOND.r/100)}).`;return;}
    const dist=Math.abs(e-s2)/e,riesgo=C*FOND.r/100,pos=riesgo/dist,mg=pos/l,liqD=1/l;
    $('fondCalc').innerHTML=`Posición de <b>${fusdN(pos)}</b> → con × ${l} usá <b>${fusdN(mg)}</b> de margen. Si toca el stop (${(dist*100).toFixed(2).replace('.',',')} %) perdés ${fusdN(riesgo)}.${dist>=liqD*.9?` <b class="dn">Ojo: con × ${l} te liquidan antes del stop; bajá el apalancamiento.</b>`:''}${pos>C*5?' <b class="dn">Es más de 5 veces tu cuenta: el stop está demasiado cerca.</b>':''}`;};
  ['fondE','fondS','fondL'].forEach(id=>$(id).oninput=()=>{FOND.ce=$('fondE').value;FOND.cs=$('fondS').value;FOND.cl=$('fondL').value;fondSave();calc();});calc();
  $('fondCta').onchange=()=>{const v=num('fondCta');if(v>0){FOND.cta=v;fondSave();fondRender();}};$('fondR').onchange=()=>{const v=num('fondR');if(v>0&&v<=20){FOND.r=v;fondSave();fondRender();}};
  $('fondP').onchange=()=>{FOND.p=$('fondP').value;fondSave();fondRender();};$('fondReset').onclick=()=>{FOND.t0=Date.now();FOND.j=[];fondSave();fondRender();};}
setInterval(()=>{try{if($('fondBox')&&$('fondBox').open)fondRender();}catch(_){}},15000);
document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='fondBox'&&e.target.open)fondRender();},true);
/* diciembre 2026 · deslizar hacia la izquierda una operación de Pilotear muestra la 🗑 para borrarla rápido (con "Deshacer" por si fue sin querer). */
var PILSW={id:null,drag:0,undo:null};
/* las operaciones que vienen de Binance y borrás no vuelven a aparecer mientras sigan abiertas en Binance */
function pilBnOff(set){try{if(set){localStorage.setItem('cv_pil_bnoff',JSON.stringify([...set]));return set;}return new Set(JSON.parse(localStorage.getItem('cv_pil_bnoff')||'[]'));}catch(e){return set||new Set();}}
function pilSwWrap(p,card){return `<div class="pil-sw${typeof PILSW!=='undefined'&&PILSW.id===p.id?' on':''}" data-sid="${p.id}"><button type="button" class="pil-trash" data-pdel="${p.id}" aria-label="Eliminar ${esc(p.sym.replace('USDT',''))} de Pilotear">🗑<small>Eliminar</small></button>${card}</div>`;}
(function(){const el=$('pilCards');if(!el)return;let st=null;const W=84;
  const setX=(w,x)=>{const c=w.querySelector('.pil-c');if(c)c.style.transform=x?`translateX(${x}px)`:'';};
  const closeAll=ex=>{el.querySelectorAll('.pil-sw.on').forEach(w=>{if(w!==ex)w.classList.remove('on');});if(!ex||!ex.classList.contains('on'))PILSW.id=ex&&ex.classList.contains('on')?ex.dataset.sid:null;};
  el.addEventListener('pointerdown',e=>{const w=e.target.closest('.pil-sw');if(!w||e.target.closest('.pil-trash')||e.target.closest('input,select,textarea'))return;st={w,x:e.clientX,y:e.clientY,b:w.classList.contains('on')?-W:0,lock:null,dx:0,id:e.pointerId};},{passive:true});
  el.addEventListener('pointermove',e=>{if(!st||e.pointerId!==st.id)return;const dx=e.clientX-st.x,dy=e.clientY-st.y;
    if(!st.lock){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;st.lock=Math.abs(dx)>Math.abs(dy)*1.2?'h':'v';if(st.lock==='h'){PILSW.drag=1;st.w.classList.add('drag');try{st.w.setPointerCapture(e.pointerId);}catch(_){}closeAll(st.w);}}
    if(st.lock!=='h')return;st.dx=dx;setX(st.w,Math.max(-W-30,Math.min(0,st.b+dx)));});
  const end=e=>{if(!st)return;const s0=st;st=null;if(s0.lock!=='h')return;const fin=s0.b+s0.dx,on=fin<-W/2;s0.w.classList.remove('drag');setX(s0.w,0);s0.w.classList.toggle('on',on);PILSW.id=on?s0.w.dataset.sid:(PILSW.id===s0.w.dataset.sid?null:PILSW.id);PILSW.drag=0;PILSW.noclick=Date.now();};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',e=>{if(st&&st.lock==='h'){st.dx=0;}end(e);});
  /* antes que el resto de los clics: borrar, o cerrar la 🗑 si se toca la tarjeta abierta */
  el.addEventListener('click',e=>{if(PILSW.noclick&&Date.now()-PILSW.noclick<350){e.stopImmediatePropagation();e.preventDefault();return;}
    const t=e.target.closest('[data-pdel]');if(t){e.stopImmediatePropagation();const id=t.dataset.pdel,k=PIL.findIndex(x=>x.id===id);if(k<0)return;const p=PIL[k];try{fondCierre(p);}catch(_){}PIL.splice(k,1);if(p.bn){const o=pilBnOff();o.add(p.id);pilBnOff(o);}PILSW.id=null;savePil();pilRender();pilUndo(p,k);return;}
    const w=e.target.closest('.pil-sw.on');if(w){e.stopImmediatePropagation();w.classList.remove('on');PILSW.id=null;}},true);
  document.addEventListener('pointerdown',e=>{if(PILSW.id&&!e.target.closest('#pilCards'))closeAll(null);},{passive:true});})();
function pilUndo(p,k){let u=$('pilUndo');if(!u){u=document.createElement('div');u.id='pilUndo';u.className='pil-undo';document.body.appendChild(u);}
  clearTimeout(PILSW.undo);u.innerHTML=`🗑 ${esc(p.sym.replace('USDT',''))} eliminada de Pilotear <button type="button">Deshacer</button>`;u.hidden=false;
  u.querySelector('button').onclick=()=>{try{fondCierre(p,true);}catch(_){}if(p.bn){const o=pilBnOff();o.delete(p.id);pilBnOff(o);}if(!PIL.some(x=>x.id===p.id)){PIL.splice(Math.min(k,PIL.length),0,p);savePil();pilRender();}u.hidden=true;};PILSW.undo=setTimeout(()=>{u.hidden=true;},6000);}
$('pilCards').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const id=b.closest('.pil-c').dataset.id,p=PIL.find(x=>x.id===id);if(!p)return;
  if(b.dataset.a==='go'){SFOC={pil:p.id};try{localStorage.setItem('cv_sfoc',JSON.stringify(SFOC))}catch(_){}SOV.key='';if(typeof setView==='function')setView('main');pilGoChart(p);setTimeout(()=>sovDraw(true),1200);}
  else if(b.dataset.a==='tog'){p.open=!p.open;savePil();pilRender();}
  else if(b.dataset.a==='adj'){p.adj=!p.adj;pilRender();}
  else if(b.dataset.a==='resc'){p.resc=!p.resc;if(p.resc)pilRescCalc(p);pilRender();}
  else if(b.dataset.a==='iaseg'){const d=p.iad;if(d&&d.k==='segunda'&&!p.ll){p.ll={margin:d.m,px:d.px};delete p.bnLiq;p.plan=null;p.a=null;savePil();pilRescCalc(p);pilTick();}pilRender();}
  else if(b.dataset.a==='iamg'){const d=p.iad;if(d&&d.k==='margen'){p.extra=+((p.extra||0)+d.m).toFixed(2);delete p.bnLiq;p.plan=null;p.a=null;savePil();pilRescCalc(p);pilTick();}pilRender();}
  else if(b.dataset.a==='rescok'){const R=PRESC[p.id];if(R&&R.extra>0){p.extra=+((p.extra||0)+R.extra).toFixed(2);delete p.bnLiq;p.plan=null;p.a=null;savePil();pilRescCalc(p);pilTick();}pilRender();}
  else if(b.dataset.a==='adjno'){p.adj=false;document.activeElement&&document.activeElement.blur();pilRender();}
  else if(b.dataset.a==='adjok'){const card=b.closest('.pil-c'),v=k=>(card.querySelector(`[data-x="${k}"]`)||{}).value,snap=JSON.stringify([p.entry,p.lev,p.margin,p.extra||0,p.mt]);{const en=parsePx(String(v('entry')||'').trim(),pilAvg(p)),lv=Math.round(+v('lev')),mg=+v('margin');if(en>0&&(Math.abs(en/pilAvg(p)-1)>1e-9||p.ll)){p.entry=en;p.ll=null;}if(lv>=1&&lv<=125)p.lev=lv;if(mg>0){p.margin=mg;p.ll=null;}}
    p.extra=Math.max(0,+v('extra')||0);p.mt=v('mt')==='cruzado'?'cruzado':'aislado';p.cuenta=p.mt==='cruzado'?Math.max(0,+v('cuenta')||0):0;
    if(!p.bn&&snap!==JSON.stringify([p.entry,p.lev,p.margin,p.extra||0,p.mt])){delete p.qty;delete p.bnLiq;}
    p.adj=false;p.plan=null;if(p.closed&&p.state==='liq'&&pilPxOf(p)&&p.dir*(pilPxOf(p)-pilLiqPx(p))>0){p.closed=false;p.state=null;}p.a=null;document.activeElement&&document.activeElement.blur();savePil();pilRender();pilTick();}
  else if(b.dataset.a==='tf'){p.tf=b.dataset.tf;p.plan=null;if(!p.closed)p.state=null;p.a=null;savePil();pilRender();pilTick();}
  else if(b.dataset.a==='ll'){const c=pilPxOf(p),t=c?{c}:null;if(t){p.ll={px:t.c,margin:p.margin/2,t:Date.now()};p.state=null;savePil();pilTick();}}
  else if(b.dataset.a==='close'){p.closing=true;pilRender();const i=document.querySelector(`.pil-c[data-id="${id}"] input`);if(i)i.focus();}
  else if(b.dataset.a==='cancel'){p.closing=false;document.activeElement&&document.activeElement.blur();pilRender();}
  else if(b.dataset.a==='save'){const c0=pilPxOf(p),t=c0?{c:c0}:null,card=b.closest('.pil-c'),inp=card.querySelector('input[data-x="ex"]'),nota=(card.querySelector('input[data-x="nota"]')||{}).value||'',plan=(card.querySelector('select[data-x="plan"]')||{}).value||'',raw=inp?inp.value.trim():'',ex=raw?parsePx(raw,t&&t.c):(t&&t.c);if(!(ex>0))return;
    const avg=pilAvg(p),mg=p.margin+(p.ll?p.ll.margin:0),pnl=p.dir*(ex-avg)*pilQty(p);JRN.push({sym:p.sym,dir:p.dir,lev:p.lev,margin:mg,entry:p.entry,avg,exit:ex,pnl,pct:pnl/mg*100,t0:p.t,t1:Date.now(),ll:!!p.ll,nota:nota.trim().slice(0,200),plan:plan===''?null:+plan});saveJrn();
    PIL=PIL.filter(x=>x.id!==id);savePil();if(inp)inp.blur();pilRender();jrnRender();}
  else if(b.dataset.a==='del'){PIL=PIL.filter(x=>x.id!==id);savePil();pilRender();}};
setInterval(pilTick,15000);setTimeout(()=>{pilRender();pilTick();},5000);

/* ---------- INTELIGENCIA DE MERCADO: registro en vivo, régimen, suben solas, órdenes grandes ---------- */
/* Línea de base "al azar": entradas en momentos y direcciones al azar, con el mismo stop, objetivos, plazo y filtro de volatilidad
   (octubre 2026, medidas nuevas: 6 meses, 47 monedas en 4H para TRADING y 30 en 5m para SHOOTER, con comisiones).
   p = % que llega al objetivo 1 · usd = resultado promedio por operación. Sirve para saber cuánto aporta la señal de verdad. */
var BT_USD={medio:35.1,x:1.8};/* resultado promedio por operación del modo en el backtest de 6 meses */
var AZAR={medio:{p:67,p3:null,n:3212,usd:-3.2},x:{p:62,p3:null,n:1228,usd:-.6}};AZAR.p=AZAR.medio;
let INT_T='reg',LEDP=30;try{INT_T=localStorage.getItem('cv_intT')||'reg';}catch(e){}if(INT_T==='led')INT_T='reg';
const intMoney=v=>{const a=false;return (v>=0?'+':'−')+Math.abs(v).toLocaleString('es-ES',{maximumFractionDigits:a?0:2,minimumFractionDigits:a?0:2})+(a?' ARS':' USD');};
const pc0=v=>v==null?'—':Math.round(v)+' %';
/* ---------- Resultados: último año simulado ----------
   TRADING, TRADING+ y SHOOTER salen de historial.json (herramientas/historial-anual.js, GitHub Actions, todos los días:
   365 días de velas reales de Binance con las reglas actuales; entra el día nuevo y sale el más viejo).
   ACCIONES se calcula acá con las velas diarias que ya usa la página. */
var HIST_A=null,histABusy=false,HSRC='sim',HSUB='all',HIST_OPS=null,HIST_OPS_U=0;
try{HSRC=localStorage.getItem('cv_hsrc')||'sim';HSUB='all';const c=JSON.parse(localStorage.getItem('cv_hist_a')||'null');if(c&&c.day===new Date().toISOString().slice(0,10)&&c.v===9)HIST_A=c.ops;}catch(e){}
const HKIND={7:'💰 salió antes: las señales se dieron vuelta en contra (ganancia asegurada)',1:'tocó el stop',2:'⚠️ aviso de salida: se dio vuelta y se cerró antes del stop',3:'el resto se cerró en la entrada',4:'llegó a los 3 objetivos',5:'venció el plazo'};
function histOps(){const j=window.HISTYR;if(!j||!Array.isArray(j.ops))return null;if(HIST_OPS&&HIST_OPS_U===j.upd)return HIST_OPS;
  HIST_OPS=j.ops.map(([m,setup,sym,t,dir,hit,kind,usd,ll,tEnd,e,sl,r,L])=>{const o={id:sym+'USDT-'+t,m,setup,sym:sym+'USDT',t,dir,hit,pnl:usd,ll:ll?{margin:SIM[m]?SIM[m].margin/2:0}:null,closeAt:tEnd||null,lite:1,hist:1,
    state:kind===0?'open':kind===1?'fail':kind===7?(usd>=0?'win':'exp'):hit>0?'win':'exp',why:kind===5&&hit>0?'llegó al objetivo '+hit+' y venció el plazo':kind===3?'llegó al objetivo '+hit+' y '+HKIND[3]:HKIND[kind]||''};
    /* octubre 2026: con la entrada y el stop de la simulación, las que siguen en curso muestran su resultado en vivo y el detalle trae entrada y stop */
    if(SIM[m]&&MG_DEF[m]&&SIM[m].margin!==MG_DEF[m]&&typeof o.pnl==='number')o.pnl=+(o.pnl*SIM[m].margin/MG_DEF[m]).toFixed(2);
    if(e>0&&sl>0&&r&&L&&SIM[m]){const nt=SIM[m].margin*L;Object.assign(o,{entry:e,tp0:e*(1+dir*r*sl),tp1:e*(1+dir*2*r*sl),tp2:e*(1+dir*3*r*sl),fail:e*(1-dir*sl),not:nt,lev:L,liqD:sl,loss:+(nt*sl).toFixed(2),lite:0});
      if(o.state==='open')o.pnl=null;}
    return o;});
  HIST_OPS_U=j.upd;return HIST_OPS;}
/* seguimiento igual que stepOp, con salvavidas, aviso de salida y comisión */
function histFollow(o,rb,resMs,maxAge,llConf,fee){const d=o.dir,T=[o.tp0,o.tp1,o.tp2];let ae=o.entry,sz=1,fail=o.fail,loss=o.loss,real=0,hit=0,llNo=!o.llAt;const now=Date.now();
  const pnlAt=px=>real+(1-hit/3)*sz*o.not*d*(px/ae-1);
  const close=(state,px,ts,why,pnl)=>{Object.assign(o,{state,px,closeAt:ts,why,hit,pnl:Math.round((pnl-o.not*sz*fee*2)*100)/100});if(o.ll)Object.assign(o,{ae,fail,loss});return o;};
  let j=0;while(j<rb.length&&rb[j].t<o.t)j++;
  for(;j<rb.length;j++){const b=rb[j],ts=Math.max(b.t,o.t),adv=d>0?b.low:b.high,fav=d>0?b.high:b.low;
    if(!hit&&o.llAt&&!o.ll&&!llNo&&d*(adv-o.llAt)<=0){if(llConf(ts,d)){const px=o.llAt;ae=(o.entry+.5*px)/1.5;sz=1.5;fail=ae*(1-d*o.liqD);loss=1.5*o.not*o.liqD;o.ll={t:ts,px,margin:o.llMargin};}else llNo=true;}
    if(!hit&&d*(adv-fail)<=0)return close('fail',fail,ts,(o.ll?'con salvavidas · ':'')+'tocó el stop',-loss);
    if(hit>0&&d*(adv-ae)<=0)return close('win',ae,ts,'llegó al objetivo '+hit+' y el resto se cerró en la entrada',real);
    while(hit<3&&d*(fav-T[hit])>=0){real+=sz*o.not/3*d*(T[hit]/ae-1);hit++;}
    if(hit===3)return close('win',T[2],ts,'llegó a los 3 objetivos',real);
    if(ts-o.t>maxAge){const px=(b.low+b.high)/2;return close(hit>0?'win':'exp',px,ts,hit>0?'llegó al objetivo '+hit+' y venció el plazo':'venció el plazo sin llegar a un objetivo',Math.max(-loss,pnlAt(px)));}
    if(o.cutAt&&!hit&&b.t+resMs<=now&&d*(b.close-o.cutAt)<=0){const r=close('exp',b.close,b.t+resMs,'⚠️ aviso de salida: se dio vuelta y se cerró antes del stop',pnlAt(b.close));r.cut=true;return r;}}
  o.state='open';o.hit=hit;o.real=real;if(o.ll)Object.assign(o,{ae,fail,loss,sz});return o;}
/* ACCIONES: último año con las reglas actuales (v6 de menor riesgo) */
async function histStocks(){if(histABusy)return;const U=stkUniverse();if(!U.length)return;histABusy=true;
  try{const NOW=Date.now(),FROM=NOW-365*864e5,D=864e5,ops=[];
    const j=await getJ(`${D912}/historical/usa_stocks/SPY`,25000),sp=j.dates.map((d,i)=>({t:Date.parse(d+'T00:00:00Z'),c:+j.prices[i]})).filter(x=>x.c>0),se=emaArr(sp.map(x=>x.c),50);
    const s2=smaArrS(sp.map(x=>x.c),200),spy200=t=>{let lo=0,hi=sp.length;while(lo<hi){const m=(lo+hi)>>1;if(sp[m].t+D<=t)lo=m+1;else hi=m;}const i=lo-1;return i>=0&&s2[i]!=null&&sp[i].c>s2[i];};
    const spyUp=t=>{let lo=0,hi=sp.length;while(lo<hi){const m=(lo+hi)>>1;if(sp[m].t+D<=t)lo=m+1;else hi=m;}const i=lo-1;return i>=0&&se[i]!=null?(sp[i].c>se[i]?1:-1):0;};
    for(const s of U){let b;try{b=await stkHist(s);}catch(e){continue;}if(!STKH[s]||!STKH[s].ced||b.length<260)continue;
      withCandles(b,()=>{const cl=closes(),n=b.length,A=calcADX(14).adx,M=calcMACD(),R=calcRSI(14),st=calcST(10,3).dir,e21=emaArr(cl,21),e50=emaArr(cl,50),e200=emaArr(cl,200),atr=wilder(trArr(),14);
        const llConf=(t,d)=>{let i=-1;for(let k=n-1;k>=0;k--)if(b[k].t+D<=t){i=k;break;}return i>=0&&e50[i]!=null&&(d>0?b[i].close>e50[i]:b[i].close<e50[i]);};
        let free=0;const X=stkPrepX(b);
        for(let i=210;i<n;i++){const t=b[i].t+D;if(t<FROM||t<free)continue;if(A[i]==null||M.hist[i]==null||M.hist[i-1]==null||R[i]==null)continue;
          const c=b[i].close,s0=stkSetupAt(b,i,X),setup=s0&&spy200(b[i].t+D)?s0:(R[i]<=STKG_RSI.max?'c-rsi':null);
          if(!setup)continue;
          if(stkMacroBlock(t))continue; // calendario: dato de inflación de EE.UU.
          const sl=Math.min(STKG.max,Math.max(.004,STKG.a*atr[i]/c)),lev=stkLev(sl),not=SIM.a.margin*lev,P=v=>+v.toPrecision(8),rr=setup==='c-rsi'?STKG_RSI.r:STKG.r;
          const o={id:s+'-'+t,m:'a',setup,sym:s,dir:1,entry:P(c),t,tp0:P(c*(1+rr*sl)),tp1:P(c*(1+2*rr*sl)),tp2:P(c*(1+3*rr*sl)),fail:P(c*(1-sl)),not,loss:Math.round(not*sl*100)/100,liqD:sl,llAt:null,llMargin:SIM.a.margin/2,lev,conf:CAL.a[setup].p,hist:1};
          histFollow(o,b,D,stkAge(o),llConf,.001);ops.push(o);free=o.state==='open'?Infinity:o.closeAt;}});
      await new Promise(r=>setTimeout(r,20));}
    ops.sort((a,b)=>a.t-b.t);HIST_A=ops;try{localStorage.setItem('cv_hist_a',JSON.stringify({day:new Date().toISOString().slice(0,10),v:9,ops}));}catch(e){}
  }catch(e){}finally{histABusy=false;if(typeof renderRes==='function')renderRes();}}
/* ---------- 📡 Mis señales en vivo: rehechas con las reglas de hoy (sin borrar nada) ----------
   🕓 Como pasó realmente: las operaciones tal cual se dieron (las de la página + las archivadas + la bitácora del bot 24 h).
   ↻ Con las reglas de hoy (por defecto): desde tu primera señal en vivo, cada día se toma lo que las reglas actuales hubieran hecho
   sobre las velas reales (la simulación diaria del último año): las señales que hoy no se tomarían salen, las que sí se vuelven a seguir
   con el stop y objetivos actuales, y se suman las que faltaban (buenas o malas). Desde la última actualización de la simulación
   siguen las señales en vivo, que ya usan las reglas actuales. Cuando cambien las reglas, se rehace sola. */
var LIVEV='real'; /* octubre 2026: lo que pasó de verdad. Antes se rehacía con las reglas de hoy y cada cambio de reglas (como TRADING v6) hacía 'desaparecer' señales reales */ var LIVEV_OLD='rec'; // octubre 2026: sin botones, siempre con las reglas de hoy (lo real sigue guardado y lo usa el calendario de versiones)
var BITOPS=null,bitPgT=0;
const BIT_WHY={1:'tocó el stop',4:'llegó a los 3 objetivos',5:'venció el plazo',6:'💰 salió antes: las señales se dieron vuelta en contra (ganancia asegurada)'};
async function bitPgLoad(){if(Date.now()-bitPgT<10*6e4)return;bitPgT=Date.now();
  try{const j=await getJ('https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/bitacora.json?t='+Math.floor(Date.now()/6e5));if(!j||!Array.isArray(j.ops))return;
    window.FRENO=j.freno||{};window.BITUPD=j.upd||0;BITOPS=j.ops.filter(r=>SIM[r.m]&&Array.isArray(r.tp)).map(r=>{const o=r.out,mg=SIM[r.m].margin;return {id:r.id,m:r.m,setup:r.setup,sym:r.sym,dir:r.dir,entry:r.entry,tp0:r.tp[0],tp1:r.tp[1],tp2:r.tp[2],fail:r.sl,t:r.t,v:r.v,bot:1,
      hit:o?o.hit:0,state:!o?'open':o.c===1?'fail':o.c===6?(o.pct>=0?'win':'exp'):o.hit>0?'win':'exp',pnl:o?Math.round(o.pct*mg)/100:null,closeAt:o?o.t:null,lite:o?0:1,
      why:o?(o.c===6?BIT_WHY[6]:o.c===3?'llegó al objetivo '+o.hit+' y el resto se cerró en la entrada':o.c===5&&o.hit?'llegó al objetivo '+o.hit+' y venció el plazo':BIT_WHY[o.c]||''):''};});
    {let ch=false;for(const b of BITOPS){if(b.state==='open')continue;const o=OPS.find(x=>x.id===b.id);if(o&&o.state==='open'){Object.assign(o,{state:b.state,hit:b.hit,pnl:b.pnl,closeAt:b.closeAt,why:b.why,px:null});ch=true;}}if(ch){try{saveOps();renderSignals();}catch(_){}}} // octubre 2026: lo que cerró el bot (salida anticipada incluida) se cierra igual acá
    if(HSRC==='live')renderRes(true);try{walRender();}catch(_){}}catch(e){}}
/* octubre 2026: TRADING y SHOOTER en vivo = la bitácora del bot (igual en todas las cuentas). Las que siguen abiertas usan el seguimiento de esta página
   (objetivos tocados y resultado en vivo) y, si no está, entrada, stop y apalancamiento de la bitácora para mostrar el resultado en vivo. */
/* octubre 2026: TRADING, SHOOTER y ACCIONES en vivo = lo que registra el bot 24 h (igual en todas las cuentas).
   Además se siguen mostrando, sin borrar nada, las operaciones que esta página había anotado por su cuenta ANTES de pasar al bot compartido
   (llevan 📱 porque son de esta cuenta o dispositivo). Desde el cambio ya no se agregan nuevas de ese tipo. */
const SHARED_T=Date.parse('2026-10-16T23:30:00+02:00'),SHARED_TOL={medio:8*36e5,tx:8*36e5,x:36e5,a:2*864e5};
function realOps(m){let S=null;
  if(m==='a'&&BOTSRC('a')&&ACCOPS)S=OPS.filter(o=>o.m==='a');
  else if(m!=='a'&&BOTSRC(m)&&Array.isArray(BITOPS)){const byId=new Map(OPS.map(o=>[o.id,o]));
    S=BITOPS.filter(o=>o.m===m&&o.setup!=='tp-x').map(b=>{if(b.state!=='open')return b;const l=byId.get(b.id);if(l&&!l.lite)return l;
      const lev=SIM[m].lev,not=SIM[m].margin*lev,liqD=b.fail&&b.entry?Math.abs(b.fail/b.entry-1):SIM[m].maxLoss/not;return Object.assign({},b,{lev,not,liqD,loss:+(not*liqD).toFixed(2),lite:0,real:0});});
    /* octubre 2026: el bot sube la bitácora cada 15 min y la página la relee cada 10: mientras tanto, las señales nuevas del bot que esta página
       ya está siguiendo se muestran igual (antes no aparecían en «Mis señales en vivo» hasta media hora después) */
    {const have=new Set(S.map(o=>o.id)),from=(window.BITUPD||0)-6*36e5;for(const o of OPS)if(o.m===m&&!have.has(o.id)&&o.t>=from&&o.t>=SHARED_T&&o.setup!=='tp-x')S.push(o);}}
  if(!S)return realOpsLegacy(m);
  let extra=[];if(m==='a'){try{extra=JSON.parse(localStorage.getItem('cv_ops_a_local')||'[]');}catch(_){}}
  const ids=new Set(S.map(o=>o.id)),tol=SHARED_TOL[m],L=S.slice();
  for(const o of realOpsLegacy(m,extra)){if(ids.has(o.id)||o.t>=SHARED_T)continue;if(S.some(x=>x.sym===o.sym&&x.dir===o.dir&&Math.abs(x.t-o.t)<tol))continue;L.push(Object.assign({},o,{loc:1}));}
  return L.sort((a,b)=>a.t-b.t);}
function realOpsLegacy(m,extra){const L=[],seen=new Set(),inOps=new Set(OPS.map(o=>o.id)),orig=new Map();
  for(const a of OPS_ARCH)if(a.arch==='v7'&&inOps.has(a.id)&&a.state!=='open'&&!orig.has(a.id))orig.set(a.id,a);
  const add=o=>{if(!o||o.m!==m||o.setup==='tp-x')return;const k=o.sym+o.dir+Math.round(o.t/6e5);if(seen.has(o.id)||seen.has(k))return;seen.add(o.id);seen.add(k);L.push(o);};
  for(const o of OPS)add(orig.get(o.id)||o);
  for(const a of OPS_ARCH)if(!(a.arch==='v7'&&inOps.has(a.id)))add(a);
  for(const o of extra||[])add(o);
  for(const b of BITOPS||[])add(b);
  return L.sort((a,b)=>a.t-b.t);}
const REC_TOL={medio:8*36e5,tx:8*36e5,x:36e5,a:2*864e5};
function recOps(m){const R=realOps(m),sim=m==='a'?HIST_A:histOps()&&histOps().filter(o=>o.m===m&&o.setup!=='tp-x');if(!sim)return null;
  const t0=R.length?R[0].t:Date.now()-30*864e5,cut=m==='a'?Infinity:(window.HISTYR&&HISTYR.upd)||Date.now(),A=sim.filter(o=>o.t>=t0&&o.t<cut);
  for(const o of R)if(o.t>=cut&&!o.arch&&!A.some(x=>x.sym===o.sym&&x.t<o.t&&(x.state==='open'||(x.closeAt&&o.t<x.closeAt))))A.push(o);
  const before=R.filter(o=>o.t<cut),tol=REC_TOL[m]||36e5,used=new Set();let keep=0;
  for(const o of before){const x=A.find(y=>y.hist&&!used.has(y)&&y.sym===o.sym&&y.dir===o.dir&&Math.abs(y.t-o.t)<=tol);if(x){used.add(x);keep++;}}
  REC_INFO[m]={t0,cut,n:before.length,keep,out:before.length-keep,add:A.filter(y=>y.hist).length-used.size,has:R.length>0};
  return A.sort((a,b)=>a.t-b.t);}
var REC_INFO={};
function ledOps(m){let L;if(HSRC==='sim'){if(m==='a'){if(!HIST_A&&!histABusy)setTimeout(histStocks,50);L=HIST_A||[];}else L=(histOps()||[]).filter(o=>o.m===m);}
  else{if(!BITOPS)bitPgLoad();if(LIVEV==='real')L=realOps(m);else{if(m==='a'&&!HIST_A&&!histABusy)setTimeout(histStocks,50);L=recOps(m)||realOps(m);}}
  if(m==='medio')L=L.filter(o=>o.setup!=='tp-x');return L;} // TRADING+ eliminado (octubre 2026): su historial ya no se cuenta
const ledLoading=m=>(HSRC==='sim'||LIVEV==='rec')&&(m==='a'?!HIST_A:!histOps());
/* detalle corto de una operación del historial simulado (no guarda precios) */
function histDet(o){const cfg=SIGCFG[o.m],c=(CAL[o.m]||{})[o.setup];
  return `<div class="hdet"><div class="g"><span>Modo</span><b>${o.setup==='tp-x'?'TRADING+':cfg.name} · ${o.dir>0?'▲ LONG':'▼ SHORT'} · ${o.sym.replace('USDT','')}/USDT</b>${c?`<span>Tipo de señal</span><b>${c.txt}</b>`:''}
    <span>Abierta</span><b>${fdate(o.t)}</b>${o.closeAt?`<span>Cerrada</span><b>${fdate(o.closeAt)}</b><span>Duración</span><b>${fdur(o.closeAt-o.t)}</b>`:''}
    <span>Objetivos tocados</span><b>${o.hit}/3</b>${o.ll?'<span>Salvavidas</span><b class="llb">🛟 sí</b>':''}<span>Resultado</span><b class="${o.pnl>=0?'up':'dn'}">${o.state==='open'?'en curso':fusd2(o.pnl)}</b>
    <span>Simulación</span><b>${o.setup==='tp-x'?PLUSG.label:SIM[o.m].label} · con comisiones</b></div></div>`;}
function ledStats(m,days){const t0=days?Date.now()-days*864e5:0,a=ledOps(m).filter(o=>o.t>=t0),cl=a.filter(o=>o.state!=='open'),n=cl.length;
  const g=cl.filter(o=>o.pnl>0).reduce((s,o)=>s+o.pnl,0),l=cl.filter(o=>o.pnl<=0).reduce((s,o)=>s+o.pnl,0);
  return {all:a.length,open:a.length-n,n,o1:n?cl.filter(o=>o.hit>=1).length/n*100:null,o3:n?cl.filter(o=>o.hit>=3).length/n*100:null,o2:n?cl.filter(o=>o.hit>=2).length/n*100:null,h1:cl.filter(o=>o.hit>=1).length,h2:cl.filter(o=>o.hit>=2).length,h3:cl.filter(o=>o.hit>=3).length,win:n?cl.filter(o=>o.pnl>0).length/n*100:null,
    liq:cl.filter(o=>o.state==='fail').length,ll:a.filter(o=>o.ll).length,llOk:cl.filter(o=>o.ll&&o.state!=='fail').length,g,l,net:g+l,pf:l<0?g/-l:null,avg:n?(g+l)/n:null,cl};}
function ledHTML(){const m=mode;if(VERSEL&&HSRC==='live'&&VERD){const h=verDetailHTML();if(h)return h;}if(HSRC==='sim'&&!LEDP)LEDP=365;if(HSRC!=='sim'&&LEDP===365)LEDP=0;const S=ledStats(m,LEDP),cal=m==='a'?CAL.a['c-reb']:m==='medio'&&HSUB==='plus'?CAL.medio['tp-x']:Object.values(CAL[m]||{})[0],az=m==='a'?null:AZAR[m];
  const per=(HSRC==='sim'?[[7,'7 días'],[30,'30 días'],[90,'90 días'],[365,'1 año']]:[[7,'7 días'],[30,'30 días'],[90,'90 días'],[0,'Todo']]).map(([d,t])=>`<button data-p="${d}" class="${LEDP===d?'on':''}">${t}</button>`).join('');
  const srcRow=`<div class="int-p"><button data-src="sim" class="${HSRC==='sim'?'on':''}">📅 Último año simulado</button><button data-src="live" class="${HSRC==='live'?'on':''}">📡 Mis señales en vivo</button></div>`;
  const lvRow='';
  if(ledLoading(m))return srcRow+lvRow+`<div class="int-v">⏳ ${m==='a'?'Calculando el último año de ACCIONES con las reglas actuales (unos segundos)…':'Cargando el último año simulado…'}</div>`;
  const simNote=HSRC==='sim'?`<div class="int-v mut" style="font-size:12px">📅 Simulación de los últimos 365 días con las reglas que usa hoy la página, sobre ${m==='a'?'velas diarias reales de NYSE (comisión 0,1 % por lado)':'velas reales de Binance con costos reales (comisión 0,05 %, deslizamiento según la liquidez y financiación de futuros)'}. Se recalcula todos los días: entra el día nuevo y sale el más viejo.${m!=='a'&&window.HISTYR?` Actualizado ${fdate(window.HISTYR.upd)}.`:''}${m==='a'?' No incluye el termómetro de noticias de las acciones.':''}</div>`:'';
  let verdict;if(!S.n)verdict='Todavía no hay operaciones cerradas en este período. Las señales se registran solas apenas aparecen.';
  else if(S.n<20)verdict=`Muestra chica (${S.n} cerradas): con menos de 20 el porcentaje puede moverse decenas de puntos por azar. Todavía no alcanza para sacar conclusiones.`;
  else if(az&&az.usd!=null&&S.avg!=null){const ed=S.avg-az.usd;
    verdict=(S.net>0&&ed>0?`Gana plata: ${intMoney(S.avg)} por operación, ${intMoney(ed)} más que entrar al azar con el mismo stop y objetivos (${intMoney(az.usd)}). `:S.net>0?`Gana ${intMoney(S.avg)} por operación, pero no más que entrar al azar (${intMoney(az.usd)}): la ganancia viene del mercado, no de la señal. `:`Pierde ${intMoney(S.avg)} por operación${ed>0?`, aunque menos que al azar (${intMoney(az.usd)})`:` y ni siquiera supera al azar (${intMoney(az.usd)})`}. `)
      +`Llega al objetivo 1 el ${Math.round(S.o1)} % (azar ${az.p} %). Lo que importa es la plata por operación, no el porcentaje: un objetivo cerca da mucho acierto pero poca ganancia.`;}
  else if(az)verdict=S.o1-az.p>=5?`En vivo llega al objetivo 1 ${Math.round(S.o1-az.p)} puntos más que operar al azar con el mismo stop y objetivos (${az.p} %): la señal aporta.`:S.o1-az.p>-5?`En vivo está en línea con el azar (${az.p} %): por ahora la señal no muestra ventaja clara.`:`En vivo está ${Math.round(az.p-S.o1)} puntos por debajo del azar (${az.p} %): algo no está funcionando.`;
  else verdict=`${S.n} operaciones cerradas.`;
  const RI=REC_INFO[m],recNote=HSRC==='live'?(LIVEV==='rec'?(RI&&RI.has?`<div class="int-v mut" style="font-size:12px">↻ Rehecho con las reglas de hoy desde tu primera señal (${fdate(RI.t0)}): de tus ${RI.n} señales hasta ${RI.cut===Infinity?'hoy':fdate(RI.cut)} se mantienen <b>${RI.keep}</b>, <b>${RI.out}</b> hoy no se hubieran tomado y se suman <b>${RI.add}</b> que las reglas de hoy sí hubieran dado (buenas o malas), seguidas vela a vela con el stop y los objetivos actuales${m==='a'?'':' (comisión 0,05 % por lado)'}.${RI.cut===Infinity?'':' Después siguen tus señales en vivo.'} Nada se borró: lo que pasó realmente queda guardado.</div>`:`<div class="int-v mut" style="font-size:12px">↻ Todavía no hay señales en vivo propias en este modo: se muestran las que hubieran dado las reglas de hoy en los últimos 30 días.</div>`)
    :`<div class="int-v mut" style="font-size:12px">🕓 Tal cual pasaron: las señales que dio el bot 24 h (las mismas en todas tus cuentas y dispositivos) y, con 📱, las que había anotado esta página antes de pasar al bot. Un cambio de reglas no borra ninguna.</div>`):'';
  const VA=HSRC==='sim'&&window.HISTYR&&HISTYR.validacion&&HISTYR.validacion[m],vS=x=>x&&x.p!=null?`<b class="${x.p<5?'up':x.p<20?'':'dn'}">${String(x.p).replace('.',',')} %</b>`:'—';
  const suerteNote=VA&&VA.anio&&VA.anio.p!=null?`<div class="int-v ${VA.anio.p<5?'':'mut'}" style="font-size:12px">🎲 <b>¿Puede ser suerte?</b> Se compararon sus ${VA.anio.n} señales con 3.000 grupos de entradas al azar con el mismo stop, objetivos y costos: el bot gana ${hxPct(VA.anio.pct_op)} del margen por operación y el azar ${hxPct(VA.anio.azar_op)}. Probabilidad de que sea suerte: ${vS(VA.anio)} en el año · ${vS(VA.mitad1)} en la 1ª mitad · ${vS(VA.mitad2)} en la 2ª. ${VA.anio.p<5&&(VA.mitad1.p==null||VA.mitad1.p<20)&&(VA.mitad2.p==null||VA.mitad2.p<20)?'Difícil que sea casualidad: la ventaja aparece en las dos mitades.':VA.anio.p<5?'En el año es difícil que sea casualidad, pero en una mitad la ventaja se achica: hay que vigilarla.':'Todavía no se puede descartar la suerte.'}</div>`:'';
  const FR=window.FRENO&&FRENO[m],frenoNote=FR?`<div class="int-v" style="border-left-color:#ef454a;background:rgba(239,83,80,.10)">🛑 <b>Freno:</b> las últimas ${FR.n} operaciones en vivo de la versión actual dan ${hxPct(FR.live)} del margen por operación y la simulación del último año ${hxPct(FR.sim)}. En vivo rinde bastante peor que lo simulado: conviene bajar el margen o pausar este modo hasta ver qué cambió.</div>`:'';
  return `${srcRow}${lvRow}${frenoNote}${simNote}${suerteNote}${recNote}<div class="int-p">${per}<span class="mut">Modo ${SIGCFG[m]?.name||m}${m==='medio'&&HSUB!=='all'?' · '+(HSUB==='plus'?'TRADING+':'solo TRADING'):''}</span></div>
    <div class="int-g"><div>Señales<b>${S.all}</b><small>${S.n} cerradas · ${S.open} en curso</small></div>
      <div>Llegó al objetivo 1<b>${pc0(S.o1)}</b><small>${S.h1} veces · backtest ${cal?cal.p+' %':'—'}${az?` · azar ${az.p} %`:''}</small></div>
      <div>Llegó al objetivo 2<b>${pc0(S.o2)}</b><small>${S.h2} veces de ${S.n} cerradas</small></div>
      <div>Llegó a los 3 objetivos<b>${pc0(S.o3)}</b><small>${S.h3} veces · backtest ${cal&&cal.p3!=null?cal.p3+' %':'—'}${az&&az.p3!=null?` · azar ${az.p3} %`:''}</small></div>
      <div>Tocaron el stop<b class="dn">${S.liq}</b><small>${S.n?Math.round(S.liq/S.n*100)+' % de las cerradas':'—'}</small></div>
      <div>Salvavidas<b style="color:#ffd600">${S.ll}</b><small>${S.llOk} salvaron la operación</small></div>
      <div>Ganado / perdido<b><span class="up">${intMoney(S.g)}</span></b><small class="dn">${intMoney(S.l)}</small></div>
      <div>Resultado neto<b class="${S.net>=0?'up':'dn'}">${intMoney(S.net)}</b><small>${S.avg!=null?intMoney(S.avg)+' por operación':'—'}</small></div>
      <div>Factor de ganancia<b>${S.pf!=null?S.pf.toFixed(2):'—'}</b><small>ganado ÷ perdido · más de 1 = gana</small></div>
      ${(()=>{if(m==='a')return '';if(!window.LEDBTC){if(!window.LEDBTCB){window.LEDBTCB=1;kl('BTCUSDT','1d',400).then(b=>{window.LEDBTC=b;renderRes(true);}).catch(()=>{});}return '';}const B=window.LEDBTC,d=LEDP||Math.max(1,Math.round((Date.now()-(S.cl.length?Math.min(...S.cl.map(o=>o.t)):Date.now()-30*864e5))/864e5)),p1=B[B.length-1].close,p0=(B[Math.max(0,B.length-1-d)]||B[0]).close,ch=(p1/p0-1)*100;
        return `<div>BTC en el mismo período<b class="${ch>=0?'up':'dn'}">${hxPct(ch)}</b><small>comprar y mantener, sin X · ${d} días</small></div>`;})()}
      <div>Ventaja sobre el azar<b class="${S.avg!=null&&az&&az.usd!=null?(S.avg-az.usd>=0?'up':'dn'):''}">${S.avg!=null&&az&&az.usd!=null?intMoney(S.avg-az.usd):'—'}</b><small>por operación · azar ${az&&az.usd!=null?intMoney(az.usd):'—'}${BT_USD[m]!=null?` · backtest ${intMoney(BT_USD[m])}`:''}</small></div></div>
    <div class="int-v">${verdict}</div>
    ${HSRC==='sim'&&(m==='medio'||m==='x')?supHTML(m):''}${HSRC==='live'?verHTML(m)+((m==='medio'||m==='tx'||m==='x')?verHTML('trd'):''):''}<div class="int-a"><button data-x="csv">Exportar CSV</button><button data-x="json">Exportar JSON</button></div>`;}
/* ---------- 📆 Calendario de versiones: cuándo empezó y terminó cada actualización y cómo le fue en vivo ----------
   Cuenta las operaciones reales (como pasaron, sin rehacer) abiertas mientras regía cada versión. Verde = ganó plata por operación con
   60 % o más ganadas · amarillo = ganó plata con menos acierto · rojo = perdió plata · gris = sin operaciones cerradas. */
const VERS={
  tx:[['v1','2026-10-22T04:00:00+02:00','mismas entradas que TRADING, objetivos 0,4 × stop, no entra con DVOL > 55 ni cayendo > 10 % en 24 h'],['v2','2026-10-31T04:00:00-03:00','+ también busca en velas de 3 h y de 12 h (casi el doble de señales)']],
  medio:[['v1','2026-10-07T12:53:00+02:00','tendencia alineada y retroceso; stop 3 ATR, objetivos 0,5 × stop'],['v2','2026-10-07T14:45:00+02:00','+ solo a favor de BTC'],['v3','2026-10-08T14:57:00+02:00','+ el retroceso frena antes de la EMA 50'],
    ['v4','2026-10-12T19:57:00+02:00','+ EMA 200 a menos de 8 %, objetivos 0,75 × stop, con salvavidas'],['v5','2026-10-13T23:57:00+02:00','+ shorts solo en la fase de caída del ciclo'],['v6','2026-10-17T00:30:00+02:00','+ solo si la tendencia de BTC tiene fuerza (ADX 4 h ≥ 24)'],['v7','2026-10-19T12:00:00+02:00','+ salida anticipada con 5 de 8 señales en contra y monedas desde 5 M de volumen'],['v8','2026-10-22T04:00:00+02:00','+ no entra con el DVOL > 55 ni con el DVOL cayendo > 10 % en 24 h']],
  x:[['v1','2026-10-07T12:53:00+02:00','5 min: Bollinger ±2 y RSI 7, LONG y SHORT'],['v2','2026-10-07T15:16:00+02:00','+ RSI 7 extremo y a favor de BTC'],['v3','2026-10-08T15:08:00+02:00','3 min: rebote tras caer 3 % en 1 h'],['v4','2026-10-08T17:02:00+02:00','15 y 30 min, las 30 con más volumen'],
    ['v5','2026-10-12T19:57:00+02:00','+ sobre la EMA 200, stop 4 ATR, objetivos 0,25 × stop'],['v6','2026-10-14T16:29:00+02:00','+ lista de 7 días y sin caídas de más de 10 % en 24 h'],['v7','2026-10-19T21:30:00+02:00','+ salida anticipada después del objetivo 1 con 6 de 8 señales en contra'],['v8','2026-10-22T02:00:00+02:00','+ no entra con el DVOL de Deribit bajo 35 (mercado dormido)'],['v9','2026-10-29T15:30:00-03:00','+ solo con BTC sobre su EMA 200 de 4 h (con BTC flojo, comprar caídas perdía)']],
  a:[['v1','2026-10-07T15:30:00+02:00','primera versión calibrada'],['v2','2026-10-07T20:18:00+02:00','solo impulso, stop 3 ATR'],['v3','2026-10-08T14:49:00+02:00','rebote tras caída moderada'],['v4','2026-10-12T07:20:00+02:00','tres reglas en diario, hasta × 8'],['v5','2026-10-12T17:42:00+02:00','menor riesgo: rebote y ruptura con el S&P 500 sobre su media de 200'],['v6','2026-10-22T02:00:00+02:00','+ no entra la noche antes ni la del dato de inflación de EE.UU.'],['v7','2026-10-31T12:00:00-03:00','+ regla nueva: RSI diario en 25 o menos (planilla de RSI), con objetivos más cerca y plazo de 21 días']],
  ia:[['v1','2026-10-08T23:01:00+02:00','entradas propias: opera sola donde ganó en la prueba'],['v2','2026-10-09T22:53:00+02:00','modelo de entradas con datos de futuros'],['v3','2026-10-13T21:07:00+02:00','opera con el stop y objetivos con los que aprende y elige por ganancia por operación'],
    ['v4','2026-10-13T21:27:00+02:00','solo si en la prueba gana 1 % del margen por operación'],['v5','2026-10-14T16:30:00+02:00','además 70 % de acierto en TRADING y 80 % en SHOOTER'],['v6','2026-10-16T06:10:00+02:00','piensa y practica las 24 h en el bot']]};
var VCOPEN=false;
/* ---------- 💼 BILLETERA SIMULADA ----------
   Sigue todas las señales reales de los bots (bitácora del bot 24 h: TRADING y SHOOTER de la versión actual) y las operaciones reales de la IA,
   poniendo en cada una un % fijo del capital de ese momento como margen (interés compuesto). Muestra la curva del capital y la peor caída,
   que es lo que de verdad dice si la app gana plata. El Trade del ciclo no entra: usa su propio margen con sumas. */
/* octubre 2026 v2: la billetera opera con su propia plata. Arranca con 11.000 USD (se puede cambiar) desde el momento en que se crea o se reinicia.
   Cada señal real de las secciones marcadas usa su margen (editable; por defecto el de siempre) y la plata se descuenta o se suma al cerrar.
   Mientras una operación está abierta su margen queda "en uso" y el saldo se mueve en vivo con su resultado. Si no alcanza la plata disponible, esa señal no se toma.
   Las versiones viejas (práctica) y las prácticas de la IA no tocan la billetera. */
const WAL_DEF={cap:11000,tr:1,tx:1,sh:1,a:1,ia:1,cic:1,mg:{medio:350,tx:350,x:50,a:500,iatr:350,iash:50,cic:200},lim:{dir:6,uso:60,dia:5}};
var WAL=JSON.parse(JSON.stringify(WAL_DEF));try{const w=JSON.parse(localStorage.getItem('cv_wal')||'null');if(w&&w.v===2)WAL=Object.assign(WAL,w,{mg:Object.assign({},WAL_DEF.mg,w.mg||{}),lim:Object.assign({},WAL_DEF.lim,w.lim||{})});}catch(e){}
if(WAL.v!==2){WAL.v=2;WAL.t0=Date.now();}
/* octubre 2026: que cuente también lo de los últimos días (una sola vez: arranca 11 días atrás si había arrancado después). Se puede cambiar en «Contar desde». */
if(!WAL.d11){WAL.d11=1;const d=new Date();d.setHours(0,0,0,0);const t11=d.getTime()-11*864e5;if(!(WAL.t0<=t11))WAL.t0=t11;}
const walSave=()=>{try{localStorage.setItem('cv_wal',JSON.stringify(WAL))}catch(e){}};walSave();
const walPx=s=>(tickers[s]&&tickers[s].c)||(typeof STK!=='undefined'&&STK&&STK[s]&&STK[s].c)||null;
/* todas las operaciones reales de las secciones marcadas, con su margen en la billetera, su resultado (cerradas) o su resultado en vivo (abiertas) */
function walOps(){const L=[],t0=WAL.t0||0,M=WAL.mg;
  if(WAL.tr||WAL.sh||WAL.tx)for(const o of BITOPS||[]){if(o.t<t0||!({medio:WAL.tr,tx:WAL.tx,x:WAL.sh})[o.m])continue;const mg0=SIM[o.m].margin,mg=M[o.m],k=mg/mg0,lev=SIM[o.m].lev;
    let u=null;if(o.state!=='open')u=o.pnl==null?null:o.pnl*k;else{const p=walPx(o.sym);if(p)u=Math.max(-mg,mg*lev*o.dir*(p/o.entry-1));}
    L.push({k:({medio:'TRADING',tx:'TRADING X',x:'SHOOTER'})[o.m],sym:o.sym,dir:o.dir,t:o.t,end:o.state==='open'?null:o.closeAt,mg,u});}
  if(WAL.a)for(const o of realOps('a')){if(o.t<t0)continue;const mg0=SIM.a.margin,mg=M.a,k=mg/mg0;let u=null;if(o.state!=='open')u=o.pnl==null?null:o.pnl*k;else{const p=walPx(o.sym);if(p)u=pnlAt(o,p)*k;}
    L.push({k:'ACCIONES',sym:o.sym,dir:o.dir,t:o.t,end:o.state==='open'?null:o.closeAt,mg,u});}
  if(WAL.ia&&IABOT)for(const x of IABOT.ops){if(x.pr||x.t<t0)continue;const mg=x.f==='tr'?M.iatr:M.iash,k=mg/x.mg;let u=null;if(x.st!=='open')u=x.pnl==null?null:x.pnl*k;else{const p=walPx(x.sym);if(p)u=iaOpLive(x,p)*k;}
    L.push({k:'IA',sym:x.sym,dir:x.dir,t:x.t,end:x.st==='open'?null:x.closeT,mg,u});}
  if(WAL.cic)for(const o of CICOPS||[]){if(o.t<t0)continue;const k=M.cic/CIC.m0,mg=o.marg*k;let u=null;if(o.state!=='open')u=(o.pnl||0)*k;else{const p=walPx(o.sym);if(p)u=(cicPnl(o,p)-o.qty*p*CIC.fee)*k;}
    L.push({k:'TRADE DEL CICLO',sym:o.sym,dir:o.dir,t:o.t,end:o.state==='open'?null:o.closeAt,mg,u,cic:1});}
  return L.sort((a,b)=>a.t-b.t);}
/* recorrido en orden: al abrir se reserva el margen (si alcanza la plata disponible), al cerrar vuelve con su resultado */
function walRun(){const L=walOps(),ev=[];for(const x of L){ev.push([x.t,0,x]);if(x.end)ev.push([x.end,1,x]);}ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  let cash=WAL.cap,peak=WAL.cap,dd=0,day=-1,day0=WAL.cap,dayPnl=0;const pts=[[WAL.t0,WAL.cap]],LM=WAL.lim||WAL_DEF.lim,act=[];
  /* noviembre 2026: el límite por dirección se cuenta aparte para cripto y para acciones (5 acciones LONG abiertas por semanas no tienen que frenar las señales de cripto, como pasaba con la IA) */
  /* límites de riesgo (octubre 2026): máximo de operaciones abiertas en la misma dirección (cinco LONG de distintas monedas son casi una sola apuesta a BTC),
     tope del capital en uso y pérdida máxima por día: si se llega, ese día no se toman señales nuevas */
  for(const [t,kind,x] of ev){const d=Math.floor((t-new Date().getTimezoneOffset()*6e4)/864e5);if(d!==day){day=d;dayPnl=0;day0=cash+act.reduce((a,y)=>a+y.mg,0);}
    if(!kind){const used=act.reduce((a,y)=>a+y.mg,0),eqNow=cash+used;
      if(cash<x.mg)x.skip='sin plata disponible';else if(act.filter(y=>y.dir===x.dir&&(y.k==='ACCIONES')===(x.k==='ACCIONES')).length>=LM.dir)x.skip=`ya hay ${LM.dir} ${x.dir>0?'LONG':'SHORT'} abiertas en ${x.k==='ACCIONES'?'acciones':'cripto'}`;
      else if(used+x.mg>eqNow*LM.uso/100)x.skip=`superaba el ${LM.uso} % del capital en uso`;else if(dayPnl<=-day0*LM.dia/100)x.skip=`límite de pérdida del día (${LM.dia} %)`;
      else{cash-=x.mg;x.in=1;act.push(x);}}
    else if(x.in){cash+=x.mg+(x.u||0);x.done=1;dayPnl+=x.u||0;const k=act.indexOf(x);if(k>=0)act.splice(k,1);const eq=cash+L.filter(y=>y.in&&!y.done&&y.t<=t).reduce((a,y)=>a+y.mg,0);peak=Math.max(peak,eq);dd=Math.min(dd,eq/peak-1);pts.push([t,eq]);}}
  const open=L.filter(x=>x.in&&!x.end),used=open.reduce((a,x)=>a+x.mg,0),live=open.reduce((a,x)=>a+(x.u||0),0),eq=cash+used+live;peak=Math.max(peak,eq);dd=Math.min(dd,eq/peak-1);pts.push([Date.now(),eq]);
  return {L,cash,used,live,eq,dd,pts,open};}
/* comprar y mantener BTC desde el mismo momento: si la billetera no le gana, los bots no están aportando */
var WALBTC=null;async function walBtc(){if(WALBTC&&WALBTC.t0===WAL.t0)return;try{const k=await getJ(`${KLU('BTCUSDT')}?symbol=BTCUSDT&interval=1h&startTime=${Math.floor(WAL.t0/36e5)*36e5}&limit=1`);if(k&&k[0])WALBTC={t0:WAL.t0,p0:+k[0][1]};}catch(e){}}
function walCsv(){const R=walRun(),q=v=>'"'+String(v).replace(/"/g,'""')+'"',f=t=>t?new Date(t).toLocaleString('es-ES'):'',n=v=>v==null?'':String(Math.round(v*100)/100).replace('.',',');
  const L=[['Reporte de la billetera simulada CRIPTO-LIVE'],['Desde',f(WAL.t0)],['Hasta',f(Date.now())],['Capital inicial',n(WAL.cap)],['Saldo total',n(R.eq)],['Resultado %',n((R.eq/WAL.cap-1)*100)],['Peor caída %',n(R.dd*100)],[],
    ['Abrió','Cerró','Sección','Moneda','Dirección','Margen USD','Resultado USD','Estado']];
  for(const x of R.L)L.push([f(x.t),f(x.end),x.k,x.sym.replace('USDT',''),x.dir>0?'LONG':'SHORT',n(x.mg),x.skip?'':n(x.u),x.skip?'no se tomó: '+x.skip:!x.end?'abierta':'cerrada']);
  const b=new Blob(['\ufeff'+L.map(r=>r.map(q).join(';')).join('\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='billetera-cripto-live-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function walRender(){const el=$('walBody');if(!el)return;if(!WALBTC||WALBTC.t0!==WAL.t0)walBtc().then(()=>{if(WALBTC)walRender();});if(!BITOPS)bitPgLoad();if(el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  const R=walRun(),res=R.eq/WAL.cap-1,up=res>=0,C=R.L.filter(x=>x.in&&x.done),n=C.length,w=C.filter(x=>(x.u||0)>0).length,sk=R.L.filter(x=>x.skip).length;
  $('walSum').textContent=`${R.eq.toLocaleString('es-ES',{maximumFractionDigits:0})} USD (${hxPct(res*100)})${R.open.length?' · '+R.open.length+' abiertas':''}`;
  let svg='';if(R.pts.length>1){const W=600,Hh=130,t0=R.pts[0][0],t1=R.pts[R.pts.length-1][0],vs=R.pts.map(p=>p[1]),lo=Math.min(...vs,WAL.cap),hi=Math.max(...vs,WAL.cap),X=t=>(t-t0)/((t1-t0)||1)*(W-8)+4,Y=v=>Hh-6-(v-lo)/((hi-lo)||1)*(Hh-12);
    svg=`<svg class="wal-g" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${Y(WAL.cap)}" y2="${Y(WAL.cap)}" stroke="#4a4f59" stroke-dasharray="4 4"/><polyline fill="none" stroke="${up?'#20b26c':'#ef454a'}" stroke-width="2.2" points="${R.pts.map(p=>X(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join(' ')}"/></svg>`;}
  const ck=(k,t)=>`<label class="wal-ck"><input type="checkbox" data-wk="${k}" ${WAL[k]?'checked':''}> ${t}</label>`,mi=(k,t)=>`<label class="wal-mi">${t}<input type="text" inputmode="decimal" data-wmg="${k}" value="${WAL.mg[k]}"></label>`,fu=v=>v.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' USD';
  el.innerHTML=`<div class="wal-top"><div class="wal-eq ${up?'up':'dn'}">${fu(R.eq)}</div><div class="mut">${hxPct(res*100)} desde ${WAL.cap.toLocaleString('es-ES')} USD · desde ${fdate(WAL.t0)}${R.open.length?' · <span class="live">EN VIVO</span>':''}</div></div>
    <div class="int-g"><div>Disponible<b>${fu(R.cash)}</b><small>para nuevas señales</small></div><div>En uso<b>${fu(R.used)}</b><small>margen de ${R.open.length} abiertas</small></div>
      <div>Abiertas ahora<b class="${R.live>=0?'up':'dn'}">${fusd2(R.live)}</b><small>resultado en vivo</small></div><div>Cerradas<b>${n}</b><small>${n?Math.round(w/n*100)+' % ganadas':'—'}${sk?' · '+sk+' sin plata':''}</small></div>
      <div>Peor caída<b class="dn">${hxPct(R.dd*100)}</b><small>desde el punto más alto</small></div>
      ${(()=>{const p=walPx('BTCUSDT');if(!WALBTC||!p)return '<div>Comprar y mantener BTC<b>—</b><small>calculando…</small></div>';const hv=WAL.cap*p/WALBTC.p0,df=R.eq-hv;return `<div>Si hubieras comprado BTC<b class="${hv>=WAL.cap?'up':'dn'}">${fu(hv)}</b><small>${hxPct((p/WALBTC.p0-1)*100)} · la billetera ${df>=0?'le gana':'pierde'} por ${fusd2(Math.abs(df)).replace(/^[+−]/,'')}</small></div>`;})()}
      ${(()=>{const S={};for(const x of R.L)if(x.skip&&x.skip!=='sin plata disponible')S[x.skip]=(S[x.skip]||0)+1;const k=Object.keys(S);return k.length?`<div>Frenadas por los límites<b>${k.reduce((a,y)=>a+S[y],0)}</b><small>${esc(k.map(y=>S[y]+' · '+y).join(' / '))}</small></div>`:'';})()}</div>
    ${(()=>{/* octubre 2026: cada modo por separado (solo las operaciones que tomó la billetera): abiertas, cerradas y resultado (% sobre el margen que usó y USD, con las abiertas en vivo) */
      const K=[['TRADING','tr'],['TRADING X','tx'],['SHOOTER','sh'],['ACCIONES','a'],['IA','ia'],['TRADE DEL CICLO','cic']].filter(([,w])=>WAL[w]);if(!K.length)return '';
      return `<div class="wal-modos"><b class="wal-mh">Por modo</b>${K.map(([k])=>{const X=R.L.filter(x=>x.k===k&&x.in),ab=X.filter(x=>!x.end).length,ce=X.length-ab,u=X.reduce((a,x)=>a+(x.u||0),0),mg=X.reduce((a,x)=>a+x.mg,0);
        return `<div class="wal-m"><span>${k}</span><small>${ab} abierta${ab===1?'':'s'} · ${ce} cerrada${ce===1?'':'s'}</small><b class="${u>=0?'up':'dn'}">${hxPct(mg?u/mg*100:0)} · ${fusd2(u)}</b></div>`;}).join('')}<div class="mut" style="font-size:11px">% sobre el margen que usó cada modo; incluye las abiertas en vivo.</div></div>`;})()}
    ${svg||'<div class="int-v">Todavía no hay operaciones desde que arrancó la billetera: se mueve sola con la primera señal de las secciones marcadas.</div>'}
    <div class="wal-st"><b>Invertir en:</b>${ck('tr','TRADING')}${ck('tx','TRADING X')}${ck('sh','SHOOTER')}${ck('a','ACCIONES')}${ck('ia','IA')}${ck('cic','Trade del ciclo')}</div>
    <details class="wal-cfg"><summary>⚙ Capital y margen de cada señal</summary><div class="wal-c"><label class="wal-mi">Capital inicial<input type="text" inputmode="decimal" data-wcap value="${WAL.cap}"></label><label class="wal-mi">Contar desde<input type="date" data-wt0 value="${(()=>{const d=new Date(WAL.t0);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');})()}" max="${new Date().toISOString().slice(0,10)}"></label>
      ${mi('medio','TRADING')}${mi('tx','TRADING X')}${mi('x','SHOOTER')}${mi('a','ACCIONES')}${mi('iatr','IA TRADING')}${mi('iash','IA SHOOTER')}${mi('cic','Trade del ciclo (inicial)')}</div>
      <div class="wal-c"><b style="width:100%;font-size:12px">Límites de riesgo</b><label class="wal-mi">Máx. abiertas en la misma dirección<input type="text" inputmode="numeric" data-wlim="dir" value="${(WAL.lim||WAL_DEF.lim).dir}"></label><label class="wal-mi">Máx. capital en uso (%)<input type="text" inputmode="numeric" data-wlim="uso" value="${(WAL.lim||WAL_DEF.lim).uso}"></label><label class="wal-mi">Pérdida máx. por día (%)<input type="text" inputmode="numeric" data-wlim="dia" value="${(WAL.lim||WAL_DEF.lim).dia}"></label></div>
      <div class="mut" style="font-size:11px">Margen en USD por señal, con la X de siempre de cada bot. Al cambiarlo, todas las señales de esa sección (las nuevas y las ya hechas, en Señales, Resultados, la simulación, la IA y el Trade del ciclo) pasan a ese margen: el resultado en USD se escala, los precios no cambian. En el Trade del ciclo las sumas crecen en la misma proporción. Los avisos de Telegram siguen con los márgenes de siempre. <button type="button" class="wal-rs" data-wdef="1">Volver a los márgenes de siempre</button> <button type="button" class="wal-rs" data-wreset="1">Reiniciar la billetera desde hoy</button></div></details><button type="button" class="wal-rs" data-wcsv="1">⬇ Descargar reporte (Excel / CSV)</button>
    ${R.L.length?`<div class="wal-l">${R.L.slice().reverse().slice(0,15).map(x=>`<div>${new Date(x.t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · ${x.k} <span class="${x.dir>0?'up':'dn'}">${x.dir>0?'▲':'▼'}</span> ${x.sym.replace('USDT','')} · ${x.mg.toLocaleString('es-ES',{maximumFractionDigits:0})} USD · ${x.skip?`<span class="mut">no se tomó: ${esc(x.skip)}</span>`:!x.end?`<span class="live">EN VIVO</span> <span class="${(x.u||0)>=0?'up':'dn'}">${x.u==null?'—':fusd2(x.u)}</span>`:`<span class="${(x.u||0)>=0?'up':'dn'}">${fusd2(x.u||0)}</span>`}</div>`).join('')}</div>`:''}
    <div class="mut" style="font-size:11px;margin-top:6px">Usa las señales reales de cada sección (bot 24 h, IA y Trade del ciclo del bot, ACCIONES de la página). Las versiones viejas y las prácticas de la IA no mueven la billetera.</div>`;}
$('walBox').addEventListener('change',e=>{const t=e.target,num=v=>+String(v).replace(/\./g,'').replace(',','.');
  if(t.dataset.wk){WAL[t.dataset.wk]=t.checked?1:0;}else if(t.dataset.wcap!=null){const v=num(t.value);if(v>0)WAL.cap=v;t.blur();}else if(t.dataset.wt0!=null){const v=Date.parse(t.value+'T00:00:00');if(v>0&&v<=Date.now())WAL.t0=v;t.blur();}else if(t.dataset.wlim){const v=num(t.value);if(v>0){WAL.lim=Object.assign({},WAL_DEF.lim,WAL.lim||{});WAL.lim[t.dataset.wlim]=v;}t.blur();}else if(t.dataset.wmg){const v=num(t.value);if(v>0){WAL.mg[t.dataset.wmg]=v;walSave();mgChanged();}t.blur();}walSave();walRender();});
$('walBox').addEventListener('click',e=>{if(e.target.closest('[data-wcsv]')){walCsv();return;}if(e.target.closest('[data-wdef]')){WAL.mg=Object.assign({},WAL_DEF.mg);walSave();mgChanged();walRender();}else if(e.target.closest('[data-wreset]')){WAL.t0=Date.now();walSave();walRender();}});
$('walBox').addEventListener('toggle',()=>{if($('walBox').open){bitPgLoad();try{iaBotLoad();cicLoad();}catch(_){}walRender();}});
setInterval(()=>{if($('walBox').open)walRender();else{try{const R=walRun();$('walSum').textContent=`${R.eq.toLocaleString('es-ES',{maximumFractionDigits:0})} USD (${hxPct((R.eq/WAL.cap-1)*100)})${R.open.length?' · '+R.open.length+' abiertas':''}`;}catch(_){}}},15e3);
setTimeout(()=>{bitPgLoad();},7000);
/* octubre 2026 · el margen de cada señal se puede cambiar en la billetera: todas las señales de esa sección (nuevas y ya hechas,
   en vivo, en Resultados y en la simulación) pasan a mostrarse con ese margen. El resultado en USD se escala; los precios no cambian. */
const MG_DEF={medio:350,tx:350,x:50,a:500,iatr:350,iash:50,cic:200};
function mgLabel(m,old,nw){const L=SIM[m];if(!L||!L.label)return;const f=v=>(+v).toLocaleString('es-ES',{maximumFractionDigits:2});
  L.label=L.label.replace(new RegExp('^'+f(old).replace('.','\\.')+' USD'),f(nw)+' USD').replace(/−[\d.,]+ USD/,'−'+f(L.maxLoss)+' USD').replace(/salvavidas [\d.,]+ USD/,'salvavidas '+f(nw/2)+' USD');}
function mgOp(o){const want=SIM[o.m]&&SIM[o.m].margin;if(!want||o.m==='p')return;const base=o.mgv||MG_DEF[o.m];if(!base||base===want)return;const k=want/base;
  for(const f of ['not','loss','pnl','real','llMargin'])if(typeof o[f]==='number')o[f]=o[f]*k;if(o.ll&&typeof o.ll.margin==='number')o.ll.margin*=k;o.mgv=want;}
function mgApply(){for(const m of ['medio','tx','x','a']){const want=+WAL.mg[m]||MG_DEF[m],cur=SIM[m].margin;if(want!==cur){const k=want/cur;SIM[m].margin=want;SIM[m].maxLoss*=k;mgLabel(m,cur,want);}}
  for(const o of OPS)mgOp(o);for(const o of OPS_ARCH)mgOp(o);if(Array.isArray(HIST_A))for(const o of HIST_A)mgOp(o);
  IAOP_CFG.tr.mg=+WAL.mg.iatr||350;IAOP_CFG.sh.mg=+WAL.mg.iash||50;for(const x of IAOPS)iaMgFix(x);
  CIC.m0=+WAL.mg.cic||200;CIC.add=100*CIC.m0/200;HIST_OPS=null;}
function iaMgFix(x){const c=IAOP_CFG[x.f];if(!c||!x.mg||x.mg===c.mg)return x;const k=c.mg/x.mg;if(typeof x.pnl==='number')x.pnl*=k;x.mg=c.mg;return x;}
function cicMgFix(o){const k=CIC.m0/(o.m0v||200);if(k===1)return o;for(const f of ['qty','cost','fees','fund','marg','pnl'])if(typeof o[f]==='number')o[f]*=k;o.m0v=CIC.m0;return o;}
function mgChanged(){mgApply();try{localStorage.setItem('cv_ops',JSON.stringify(OPS));localStorage.setItem('cv_ops_arch',JSON.stringify(OPS_ARCH));}catch(e){}saveIAOPS();
  bitPgT=0;bitPgLoad();try{cicLoad();iaBotLoad();}catch(e){}try{renderSignals();renderRes(true);cicRender();}catch(e){}}
/* ---------- 🧪 versiones en paralelo (datos/versiones.json, del bot 24 h) ----------
   Cada versión de TRADING y SHOOTER sigue dando señales en práctica las 24 h. Acá: cómo le va a cada una y, con la foto de los indicadores
   de cada señal, qué observación le suma más y cuál le arruina las señales (para quedarse con lo bueno y sacar lo malo). */
var VERD=null,verT=0,VEROPEN=new Set(),VERBOX=false,VERSEL=null,VEROPS=new Set(),TRDBT=null,trdbtT=0;
async function verLoad(){if(Date.now()-verT<5*6e4)return;verT=Date.now();try{const j=await getJ('https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/versiones.json?t='+Math.floor(Date.now()/6e4));if(j&&Array.isArray(j.ops)){VERD=j;if(HSRC==='live')renderRes(true);}}catch(e){}
  if(!TRDBT&&Date.now()-trdbtT>30*6e4){trdbtT=Date.now();try{const r=await fetch('herramientas/traders-bt.json?t='+Math.floor(Date.now()/36e5));if(r.ok){TRDBT=await r.json();if(HSRC==='live')renderRes(true);}}catch(e){}}}
const VER_F={adx_btc:'fuerza de la tendencia de BTC (ADX 4 h)',rsi14:'RSI 14',adx:'ADX (fuerza de la tendencia)',ema200_dist:'distancia a la EMA 200 (%)',ema50_atr:'distancia a la EMA 50 (en ATR)',volumen:'volumen relativo',atr_pct:'volatilidad (ATR %)',btc_a_favor:'BTC a favor',ciclo_a_favor:'fase del ciclo a favor',
  tendencia_diaria:'tendencia diaria a favor',hora:'hora (UTC)',rsi7:'RSI 7',bollinger_z:'distancia a la banda de Bollinger',caida_1h:'caída de la última hora (%)',tendencia_1h:'tendencia de 1 h a favor',cambio_24h:'cambio en 24 h (%)',cambio_20v:'movimiento de las últimas 20 velas a favor (%)',rsi2:'RSI 2'};
const VER_MG={medio:350,x:50,trd:300},VER_W0=5000,fusdN=v=>Math.round(v).toLocaleString('es-ES')+' USD';
/* cada indicador partido en dos (sí / no, o alto / bajo por la mediana). Se ordena por certeza: % de ganadas de ese grupo contra el de todo el bot */
function verGroups(C){const keys=new Set();C.forEach(o=>Object.keys(o.f||{}).forEach(k=>keys.add(k)));const G=[];
  for(const k of keys){const V=C.filter(o=>o.f&&o.f[k]!=null);if(V.length<6)continue;const vals=[...new Set(V.map(o=>o.f[k]))];if(vals.length<2)continue;
    if(vals.every(v=>v===0||v===1)){G.push([`${VER_F[k]||k}: sí`,V.filter(o=>o.f[k]===1)],[`${VER_F[k]||k}: no`,V.filter(o=>o.f[k]===0)]);}
    else{const srt=V.map(o=>o.f[k]).sort((a,b)=>a-b),med=srt[srt.length>>1],f=v=>(+v).toLocaleString('es-ES',{maximumFractionDigits:2});
      G.push([`${VER_F[k]||k} alto (≥ ${f(med)})`,V.filter(o=>o.f[k]>=med)],[`${VER_F[k]||k} bajo (< ${f(med)})`,V.filter(o=>o.f[k]<med)]);}}
  return G.filter(([,L])=>L.length>=3).map(([nm,L])=>{const n=L.length;return {nm,n,w:L.filter(o=>o.out.pct>0).length/n*100,avg:L.reduce((a,o)=>a+o.out.pct,0)/n};});}
/* lo mismo desde la prueba de 4 años de los bots de traders (herramientas/traders-bt.json) */
function verBtGroups(v){const B=TRDBT&&TRDBT.bots&&TRDBT.bots[v];if(!B||!B.grupos)return null;const f=x=>(+x).toLocaleString('es-ES',{maximumFractionDigits:2});
  return {w:B.años4.gana,n:B.años4.n,G:B.grupos.map(g=>({nm:`${VER_F[g.k]||g.k}${g.lado==='si'?': sí':g.lado==='no'?': no':g.lado==='alto'?` alto (≥ ${f(g.med)})`:` bajo (< ${f(g.med)})`}`,n:g.n,w:g.gana,usd:g.usd_op}))};}
/* aporta / entorpece: los que más suben y más bajan el % de ganadas */
function verSplit(G,w0){const S=G.filter(x=>x.w>w0+.5).sort((a,b)=>b.w-a.w||b.n-a.n),R=G.filter(x=>x.w<w0-.5).sort((a,b)=>a.w-b.w||b.n-a.n);return {S,R};}
const verLi=(x,usd)=>`<div class="ver-ir"><span>${esc(x.nm)}</span><span>${Math.round(x.w)} % ganadas · ${usd!=null?hxUsd(usd)+'/op':hxPct(x.avg)} · ${x.n} señ.</span></div>`;
function verAnBox(S,R,w0,lim,usdOf){const L=(a,ic,cl,t)=>a.length?`<div class="ver-ab ${cl}"><b>${ic} ${t}</b>${a.slice(0,lim).map(x=>verLi(x,usdOf?usdOf(x):null)).join('')}</div>`:'';
  return L(S,'✅','up','Aportan a la certeza')+L(R,'❌','dn','Cruzan o entorpecen');}
function verHTML(m){if(!(m==='medio'||m==='x'||m==='trd'))return '';if(!VERD){verLoad();return '';}if(m==='trd'&&!TRDBT)verLoad();const meta=(VERD.versiones||{})[m]||[],last=m==='trd'?-1:meta.length?meta[meta.length-1].v:0,mg=VER_MG[m];if(!meta.length)return '';
  const rows=meta.map(V=>{const L=VERD.ops.filter(o=>o.m===m&&o.v===V.v),C=L.filter(o=>o.out),n=C.length,open=L.length-n,w=n?C.filter(o=>o.out.pct>0).length/n*100:0,avg=n?C.reduce((a,o)=>a+o.out.pct,0)/n:0,usd=C.reduce((a,o)=>a+o.out.pct*mg/100,0);
    const cls=!n?'n':usd>0?'g':'r',op=VEROPEN.has(m+V.v);let an='';
    const G=n>=6?verGroups(C):[],{S,R}=verSplit(G,w);
    if(G.length)an=`<div class="ver-an">${verAnBox(S,R,w,2)}${n<20?'<div class="mut">Muestra chica: puede cambiar con más señales.</div>':''}</div>`;
    else{const B=m==='trd'?verBtGroups(V.v):null;
      if(B){const X=verSplit(B.G,B.w);an=`<div class="ver-an"><div class="mut">En vivo lleva ${n} cerradas (el análisis propio aparece con 6). Mientras tanto, lo de la prueba de 4 años (${B.n} señales):</div>${verAnBox(X.S,X.R,B.w,2,x=>x.usd)}</div>`;}
      else an=`<div class="ver-an mut">Qué le aporta y qué le entorpece aparece con 6 señales cerradas (lleva ${n}).</div>`;}
    const tit=m==='trd'?`${esc(V.nm)}`:`v${V.v}${V.v===last?' actual':''}`;
    return `<div class="ver-r ${cls}${V.v===last?' cur':''}" data-ver="${m+V.v}"><div class="ver-h"><b>${tit}</b><span class="ver-d">desde ${new Date(V.desde).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})}</span>
      <span class="ver-s">${n?`${n} cerradas${open?' · '+open+' en curso':''} · <b>${Math.round(w)} %</b> ganadas · <b class="${avg>=0?'up':'dn'}">${hxPct(avg)}</b> por op. · <span class="${usd>=0?'up':'dn'}">${fusd2(usd)}</span>`:open?open+' en curso':'sin señales todavía'}</span></div>
      <div class="ver-t">${m==='trd'?'<b>'+esc(V.quien||'')+'</b> · tocá para ver sus reglas':esc(V.txt)}</div>${an}${op?`<div class="ver-l">${L.slice().reverse().slice(0,15).map(o=>`<div>${new Date(o.t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})} · <span class="${o.dir>0?'up':'dn'}">${o.dir>0?'▲':'▼'}</span> ${o.sym.replace('USDT','')} ${o.tf||''} · ${o.out?`<span class="${o.out.pct>=0?'up':'dn'}">${hxPct(o.out.pct)}</span> · ${o.trail?'canal':o.out.hit+'/3'}`:'<span class="live">EN CURSO</span>'}</div>`).join('')}</div>`:''}</div>`;}).join('');
  const tt=m==='trd'?'🧑‍🏫 BOTS DE TRADERS famosos: en práctica 24 h':`🧪 ${m==='medio'?'TRADING':'SHOOTER'}: todas las versiones en práctica 24 h`;
  const txt=m==='trd'?`Estrategias públicas de traders conocidos, copiadas y probadas 4 años en cripto (300 USD por señal, cada una con su X). Todavía no mandan señales a Telegram. Recuadro verde: va ganando plata · rojo: va perdiendo. Tocá uno para ver su billetera de ${fusdN(VER_W0)}, su planilla y qué datos le suman o le restan.${VERD.pendientes?` · ${VERD.pendientes} órdenes esperando que el precio toque su nivel.`:''}`
    :`Mismo mercado y mismo margen para todas, sin salvavidas. A Telegram solo llegan las de la versión actual. Recuadro verde: va ganando plata · rojo: va perdiendo. Tocá una versión para ver su billetera de ${fusdN(VER_W0)}, su planilla y qué datos le suman o le restan.`;
  return `<details class="vcal ver"${VERBOX?' open':''}><summary>${tt} <span class="mut">desde ${fdate(m==='trd'&&meta[0]?Date.parse(meta[0].desde):VERD.desde||VERD.upd)}</span></summary>
    <div class="mut" style="font-size:11px;margin:4px 0 6px">${txt}</div>${rows}</details>`;}
/* billetera de cada versión / bot: arranca con 5.000 USD y cada señal usa su margen */
function verWallet(C,L,mg){const ch=C.slice().sort((a,b)=>a.out.t-b.out.t);let bal=VER_W0,pk=VER_W0,dd=0;const pts=[[0,VER_W0]];
  ch.forEach((o,k)=>{bal+=o.out.pct*mg/100;pk=Math.max(pk,bal);dd=Math.min(dd,bal/pk-1);pts.push([k+1,bal]);});
  const open=L.length-C.length,uso=open*mg,mn=Math.min(...pts.map(p=>p[1])),mx=Math.max(...pts.map(p=>p[1])),W=300,Hh=54,X=i=>pts.length>1?i/(pts.length-1)*W:0,Y=v=>mx>mn?Hh-4-(v-mn)/(mx-mn)*(Hh-8):Hh/2;
  const path=pts.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(p[1]).toFixed(1)).join(' ');
  return `<div class="ver-wal"><b>💼 Billetera simulada · arranca con ${fusdN(VER_W0)}</b>
    <div class="int-g"><div>Saldo<b class="${bal>=VER_W0?'up':'dn'}">${fusdN(bal)}</b><small>${hxPct((bal/VER_W0-1)*100)} desde el inicio</small></div>
      <div>En operaciones abiertas<b>${fusdN(uso)}</b><small>${open} abiertas · ${fusdN(mg)} de margen cada una</small></div>
      <div>Disponible<b>${fusdN(bal-uso)}</b><small>para nuevas señales</small></div>
      <div>Peor caída<b class="dn">${hxPct(dd*100)}</b><small>desde el saldo más alto</small></div></div>
    ${pts.length>2?`<svg class="ver-sp" viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${Y(VER_W0).toFixed(1)}" y2="${Y(VER_W0).toFixed(1)}" stroke="var(--line)" stroke-dasharray="3 3"/><path d="${path}" fill="none" stroke="${bal>=VER_W0?'#1e8e3e':'#c62828'}" stroke-width="2"/></svg>`:''}</div>`;}
/* pantalla de una versión o bot: billetera, planilla, qué le aporta y qué le entorpece, y todas sus operaciones */
function verDetailHTML(){const [m,vs]=[VERSEL.slice(0,VERSEL.search(/\d/)),+VERSEL.replace(/^\D+/,'')],meta=((VERD&&VERD.versiones||{})[m]||[]).find(x=>x.v===vs);if(!meta){VERSEL=null;return null;}
  const T=m==='trd',last=T?-1:Math.max(...VERD.versiones[m].map(x=>x.v)),mg=VER_MG[m]||(SIM[m]?SIM[m].margin:50),L=VERD.ops.filter(o=>o.m===m&&o.v===vs).sort((a,b)=>(a.out?1:0)-(b.out?1:0)||b.t-a.t),C=L.filter(o=>o.out),n=C.length,open=L.length-n;
  const u=o=>o.out.pct*mg/100,w=C.filter(o=>o.out.pct>0).length,g=C.filter(o=>o.out.pct>0).reduce((a,o)=>a+u(o),0),l=C.filter(o=>o.out.pct<=0).reduce((a,o)=>a+u(o),0),avg=n?C.reduce((a,o)=>a+o.out.pct,0)/n:0,o1=C.filter(o=>o.out.hit>=1).length,o3=C.filter(o=>o.out.hit>=3).length,st=C.filter(o=>o.out.c===1).length;
  const cls=!n?'n':g+l>0?'g':'r',nm=T?meta.nm:m==='medio'?'TRADING':'SHOOTER',G=n>=6?verGroups(C):[],w0=n?w/n*100:0,SP=verSplit(G,w0),B=T?verBtGroups(vs):null,BT=T&&TRDBT&&TRDBT.bots?TRDBT.bots[vs]:null;
  const why={1:'tocó el stop',3:'volvió a la entrada',4:'llegó a los 3 objetivos',5:'venció el plazo',6:'salida anticipada',7:'salió al romper el canal (Tortugas)'};
  const rows=L.map(o=>{const oid=o.id||(o.m+o.v+o.sym+o.t),op=VEROPS.has(oid),d=new Date(o.t),pc=o.out?o.out.pct:null;
    return `<div class="hrow h2" data-vop="${oid}"><span class="hdt"><span class="ht">${d.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})}</span></span><span class="hm"><span class="hh">${d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</span><span class="hd ${o.dir>0?'up':'dn'}">${o.dir>0?'▲ LONG':'▼ SHORT'}</span><b>${o.sym.replace('USDT','')}</b><span class="hk">${o.tf||''}${o.lev?' · ×'+o.lev:''}</span>${o.out?(o.out.c===1?'<span class="hs dn">✕ stop</span>':o.trail?'<span class="hk">canal</span>':`<span class="hk">${o.out.hit}/3</span>`):'<span class="hs"><span class="live">EN CURSO</span></span>'}</span><span class="hpu ${(pc||0)>=0?'up':'dn'}">${pc==null?'—':`<b>${hxPct(pc)}</b><small>${hxUsd(u(o))}</small>`}</span><span class="hia"></span></div>
    ${op?`<div class="hx"><div class="hx-box"><div class="hx-g">${o.entry?`<span>Entrada</span><b>${fp(o.entry)}</b>`:''}${o.tp?`<span>Objetivos</span><b>${o.tp.map(fp).join(' · ')}</b>`:''}${o.sl?`<span>${o.trail?'Stop (sigue al canal)':'Stop'}</span><b class="dn">${fp(o.sl)}</b>`:''}${o.lev?`<span>X</span><b>×${o.lev}</b>`:''}
      ${o.out?`<span>Cierre</span><b>${fdate(o.out.t)}${o.out.p?' en '+fp(o.out.p):''} · ${why[o.out.c]||''}</b>`:''}<span>Indicadores al entrar</span><b>${Object.entries(o.f||{}).filter(([,v])=>v!=null).map(([k,v])=>`${VER_F[k]||k}: ${v===1&&/a_favor|tendencia/.test(k)?'sí':v===0&&/a_favor|tendencia/.test(k)?'no':(+v).toLocaleString('es-ES',{maximumFractionDigits:2})}`).join(' · ')}</b></div>
      <button type="button" class="hx-go" data-go="${o.sym}" data-tf="${o.tf||''}" data-m="${m==='trd'?'medio':m}">Ver en el gráfico</button></div></div>`:''}`;}).join('');
  const bt=BT&&BT.años4&&BT.años4.n?`<div class="ver-bt"><b>📊 Prueba de 4 años con las mismas reglas</b> <span class="mut">(60 monedas, 300 USD por señal, con costos)</span>
      <div class="int-g"><div>Señales<b>${BT.años4.n}</b><small>${String(BT.años4.por_mes).replace('.',',')} por mes</small></div><div>Ganadas<b>${String(BT.años4.gana).replace('.',',')} %</b><small>último año: ${BT.año&&BT.año.n?String(BT.año.gana).replace('.',',')+' %':'—'}</small></div>
      <div>Por operación<b class="${BT.años4.usd_op>=0?'up':'dn'}">${hxUsd(BT.años4.usd_op)}</b><small>pérdida promedio ${hxUsd(BT.años4.perd_media)}</small></div><div>Total 4 años<b class="${BT.años4.usd>=0?'up':'dn'}">${fusd2(BT.años4.usd)}</b><small>mitades: ${fusd2(BT.mitad1.usd||0)} / ${fusd2(BT.mitad2.usd||0)}</small></div></div></div>`:'';
  const anLive=G.length?`<div class="mut" style="font-size:11px;margin:2px 0 6px">En vivo, ${n} cerradas. Cada indicador partido en dos (alto / bajo, sí / no) y comparado con el ${Math.round(w0)} % de ganadas de ${T?'este bot':'esta versión'}.${n<20?' Muestra chica: puede cambiar con más señales.':''}</div>${verAnBox(SP.S,SP.R,w0,99)}${!SP.S.length&&!SP.R.length?'<div class="mut">Por ahora ningún dato cambia el % de ganadas.</div>':''}`:`<div class="mut" style="font-size:12px">En vivo aparece con 6 señales cerradas (lleva ${n}).</div>`;
  const anBt=B?(()=>{const X=verSplit(B.G,B.w);return `<div class="mut" style="font-size:11px;margin:8px 0 6px">En la prueba de 4 años (${B.n} señales, ${String(B.w).replace('.',',')} % ganadas):</div>${verAnBox(X.S,X.R,B.w,8,x=>x.usd)}`;})():'';
  return `<div class="ver-det"><button type="button" class="ver-back" data-vback="1">← Volver a Resultados</button>
    <div class="ver-dh ${cls}"><b>${esc(nm)}${T?'':' v'+vs}${vs===last?' · actual':''}</b><span class="mut">${T&&meta.quien?esc(meta.quien)+' · ':''}desde ${new Date(meta.desde).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})} · en práctica 24 h${vs===last?' · también manda las señales a Telegram':''}</span></div>
    <div class="int-v mut" style="font-size:12px">${esc(meta.txt)}</div>
    ${verWallet(C,L,mg)}
    <div class="int-g"><div>Señales<b>${L.length}</b><small>${n} cerradas · ${open} en curso</small></div>
      <div>Ganadas<b class="${w/n>=.6?'up':''}">${n?Math.round(w/n*100)+' %':'—'}</b><small>${n?w+' de '+n:'todavía ninguna cerrada'}</small></div>
      ${T&&meta.k!=='sopa'&&/TORTUGAS/.test(meta.nm)?'':`<div>Llegó al objetivo 1<b>${n?Math.round(o1/n*100)+' %':'—'}</b><small>a los 3: ${n?Math.round(o3/n*100)+' %':'—'}</small></div>`}
      <div>Tocaron el stop<b class="dn">${st}</b><small>${n?Math.round(st/n*100)+' % de las cerradas':'—'}</small></div>
      <div>Ganado / perdido<b><span class="up">${fusd2(g)}</span></b><small class="dn">${fusd2(l)}</small></div>
      <div>Resultado neto<b class="${g+l>=0?'up':'dn'}">${fusd2(g+l)}</b><small>${n?hxPct(avg)+' del margen por operación':'—'}</small></div>
      <div>Factor de ganancia<b>${l<0?(g/-l).toFixed(2):'—'}</b><small>ganado ÷ perdido · más de 1 = gana</small></div></div>
    ${bt}
    <div class="ver-ind"><b>Qué datos le aportan certeza y cuáles la entorpecen</b>${anLive}${anBt}</div>
    <div class="ver-ot"><b>Operaciones</b> <span class="mut">tocá una para ver entrada, objetivos, stop e indicadores</span></div>${rows||'<div class="mut">Todavía no dio señales.</div>'}</div>`;}
function vcalStats(L){const n=L.length;if(!n)return {n:0};const net=L.reduce((a,o)=>a+(o.pnl||0),0),mg=L.reduce((a,o)=>a+(o.mg||hxMg(o)),0);return {n,win:L.filter(o=>(o.pnl||0)>0).length/n*100,avg:net/n,pct:mg?net/mg*100:0};}
const vcalCls=S=>!S.n?'n':S.avg>0&&S.win>=60?'g':S.avg>0?'y':'r';
function vcalHTML(){try{const now=Date.now(),rows=[['medio','TRADING'],['tx','TRADING X'],['x','SHOOTER'],['a','ACCIONES'],['ia','IA']],T0=Math.min(...Object.values(VERS).map(v=>Date.parse(v[0][1]))),D0=new Date(T0);D0.setHours(0,0,0,0);
    const a0=D0.getTime(),span=Math.max(864e5,now-a0),X=t=>Math.max(0,Math.min(100,(t-a0)/span*100)),days=Math.ceil(span/864e5),step=Math.max(1,Math.ceil(days/12));
    const ticks=Array.from({length:days},(_,k)=>a0+k*864e5).filter((_,k)=>k%step===0).map(t=>{const d=new Date(t);return `<span style="left:${X(t)}%">${d.getDate()}/${d.getMonth()+1}</span>`;}).join('');
    const fd=t=>{const d=new Date(t);return d.getDate()+'/'+(d.getMonth()+1)+' '+d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});};
    let bars='',list='';
    for(const [m,nm] of rows){const V=VERS[m],ops=m==='ia'?(typeof IAOPS!=='undefined'?IAOPS:[]).filter(x=>x.st!=='open').map(x=>({t:x.t,pnl:x.pnl,mg:x.mg||100})):realOps(m).filter(o=>o.state!=='open');
      let seg='';V.forEach(([v,d,txt],k)=>{const a=Date.parse(d),b=k+1<V.length?Date.parse(V[k+1][1]):now,S=vcalStats(ops.filter(o=>o.t>=a&&o.t<b)),c=vcalCls(S),w=X(b)-X(a),lab=S.n?Math.round(S.win)+' %':'—';
        seg+=`<div class="vc-s ${c}" style="left:${X(a)}%;width:${Math.max(.6,w)}%" title="${nm} ${v}: ${fd(a)} → ${k+1<V.length?fd(b):'hoy'} · ${S.n?S.n+' cerradas · '+Math.round(S.win)+' % ganadas · '+hxPct(S.pct)+' del margen por op.':'sin operaciones cerradas'}">${w>16?`<b>${esc(v)}</b>${lab}`:w>7?lab:''}</div>`;
        list+=`${k?'':`<tr class="vc-h"><td colspan="5">${nm}</td></tr>`}<tr class="${k+1<V.length?'':'cur'}"><td><b>${esc(v)}</b><small>${esc(txt)}</small></td><td>${fd(a)}<br>${k+1<V.length?'→ '+fd(b):'→ <b>vigente</b>'}</td><td>${S.n||'—'}</td><td class="vc-${c}">${S.n?Math.round(S.win)+' %':'—'}</td><td class="${S.n?(S.pct>=0?'up':'dn'):''}">${S.n?hxPct(S.pct):'—'}</td></tr>`;});
      bars+=`<div class="vc-r"><span class="vc-nm">${nm}</span><div class="vc-b">${seg}</div></div>`;}
    const sy=m=>{const L=(histOps()||[]).filter(o=>o.m===m&&o.state!=='open');const S=vcalStats(L);return S.n?`${m==='x'?'SHOOTER':'TRADING'} ${Math.round(S.win)} % ganadas y ${hxPct(S.pct)} por op.`:'';};
    const ref=[sy('medio'),sy('x')].filter(Boolean).join(' · ');
    return `<details class="vcal"${VCOPEN?' open':''}><summary>📆 Calendario de versiones <span class="mut">cómo le fue en vivo a cada actualización</span></summary>
      <div class="vc-t">${ticks}</div>${bars}
      <div class="vc-ley"><span><i class="vc-g">■</i> ganó plata y 60 % o más ganadas</span><span><i class="vc-y">■</i> ganó plata con menos acierto</span><span><i class="vc-r">■</i> perdió plata</span><span><i class="vc-n">■</i> sin cerradas</span><span>el % es de operaciones ganadas</span></div>
      <div class="vc-w"><table class="vc-tb"><tr><th>Versión</th><th>Período</th><th>Cerr.</th><th>Ganadas</th><th>Por op.</th></tr>${list}</table></div>
      <div class="mut" style="font-size:11px;margin-top:6px">Cuenta las operaciones reales de cada período, como pasaron (sin rehacer)${ref?`. Las reglas de hoy en el último año simulado: ${ref}`:''}. Por op. = % del margen con comisiones.</div></details>`;}catch(e){return '';}}
/* ---------- 🧪 suplementos en prueba: bots como están hoy contra bots con cada suplemento (no están activos) ---------- */
function supHTML(m){const S=window.HISTYR&&HISTYR.suplementos;if(!S||!S.anio)return '';const MS=m==='x'?['SHOOTER']:['TRADING'];
  const usdT=(G)=>MS.reduce((a,k)=>a+((G[k]&&G[k].total)||0),0),nT=G=>MS.reduce((a,k)=>a+((G[k]&&G[k].n)||0),0),agg=G=>{const n=nT(G);if(!n)return null;const w=MS.reduce((a,k)=>a+((G[k]&&G[k].n)?G[k].obj1*G[k].n:0),0)/n,u=usdT(G);return {n,dia:MS.reduce((a,k)=>a+((G[k]&&G[k].dia)||0),0),obj1:w,usd:u/n,total:u,peor:Math.min(...MS.map(k=>G[k]&&G[k].n?G[k].peor:0))};};
  const tbl=(rows,base)=>{const B=agg(base);return `<table class="sup-t"><tr><th></th><th>señales/día</th><th>objetivo 1</th><th>por op.</th><th>total</th><th>peor</th></tr>${rows.map(([nm,G,b])=>{const x=agg(G);if(!x)return '';const d=B?x.total-B.total:0;
    return `<tr class="${b?'base':''}"><td>${nm}</td><td>${iaD(x.dia)}</td><td>${iaD(x.obj1)} %</td><td>${fusd2(x.usd)}</td><td class="${b?'':d>0?'up':d<0?'dn':''}">${fusd2(x.total)}${b?'':`<small>${d>=0?'+':'−'}${Math.abs(Math.round(d))}</small>`}</td><td class="dn">${fusd2(x.peor)}</td></tr>`;}).join('')}</table>`;};
  const A=S.anio,P=S.prueba,cut=new Date(S.desde_prueba).toLocaleDateString('es-AR'),F=S.futuros;
  return `<details class="sup"><summary>🧪 Suplementos en prueba · bots de hoy contra bots con suplementos (no están activos)</summary>
    <div class="mut">Reglas fijas, medidas en todo el año:</div>${tbl([['Bots como están hoy',A.bots,1],['+ pausa por datos económicos (1 h antes a 2 h después)',A.calendario],['+ como mucho 3 abiertas en la misma dirección',A.limite3],['+ las dos',A.calendario_y_limite]],A.bots)}
    <div class="mut">Reglas que se eligen mirando los datos: elegidas antes del ${cut} y medidas solo después (lo que no vieron):</div>${tbl([['Bots como están hoy',P.bots,1],[`+ sin las horas flojas (UTC: ${MS.map(k=>(S.horas_malas_utc[k]||[]).map(h=>h+'–'+(h+4)).join(', ')||'ninguna').join(' / ')})`,P.horas],[`+ sin entrar con BTC muy agitado (${MS.map(k=>S.vol_max_percentil[k]==null?'sin corte':'hasta percentil '+Math.round(S.vol_max_percentil[k]*100)).join(' / ')})`,P.volatilidad],['+ pausa por datos económicos',P.calendario],['+ como mucho 3 en la misma dirección',P.limite3],['+ todo junto',P.todo]],P.bots)}
    ${F?`<div class="mut">Monedas de solo futuros perpetuos (prueba aparte):</div>${tbl([['Solo spot (como hoy)',F.solo_spot,1],['Solo las de futuros',F.solo_futuros],['Juntas',F.juntas]],F.solo_spot)}`:''}
    <div class="mut">Los números chicos en "total" son la diferencia contra los bots de hoy, en USD. Ninguno se activa sin que lo decidas.</div></details>`;}
function ledExport(kind){const S=ledStats(mode,LEDP),rows=S.cl.map(o=>({modo:o.m,moneda:o.sym,dir:o.dir>0?'LONG':'SHORT',abierta:new Date(o.t).toISOString(),cerrada:o.closeAt?new Date(o.closeAt).toISOString():'',entrada:o.entry,objetivos_tocados:o.hit,salvavidas:o.ll?'si':'no',estado:o.state,resultado:+(o.pnl||0).toFixed(2),motivo:o.why||''}));
  const txt=kind==='json'?JSON.stringify(rows,null,1):[Object.keys(rows[0]||{modo:1}).join(';'),...rows.map(r=>Object.values(r).map(v=>String(v).replace(/;/g,',')).join(';'))].join('\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:kind==='json'?'application/json':'text/csv'}));a.download=`registro-${mode}-${new Date().toISOString().slice(0,10)}.${kind}`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
/* régimen de mercado: dominancias (CoinGecko), amplitud y rotación (Binance 24 h) */
const REG={t:0,g:null,d:null};
async function regLoad(){if(Date.now()-REG.t<5*6e4&&REG.d)return;REG.t=Date.now();
  try{const g=(await getJ('https://api.coingecko.com/api/v3/global')).data,p=g.market_cap_percentage||{};REG.g={btcd:p.btc,ethd:p.eth,usd:(p.usdt||0)+(p.usdc||0),tot:g.total_market_cap.usd,ch:g.market_cap_change_percentage_24h_usd};}catch(e){}
  const L=Object.values(tickers).filter(t=>t.s.endsWith('USDT')&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>5e6).sort((a,b)=>b.q-a.q);
  const btc=tickers.BTCUSDT?.p||0,eth=tickers.ETHUSDT?.p||0,alts=L.filter(t=>t.s!=='BTCUSDT'&&t.s!=='ETHUSDT').slice(0,80);if(!alts.length)return;
  const avg=g=>g.length?g.reduce((s,t)=>s+t.p,0)/g.length:0;
  REG.d={btc,eth,beat:alts.filter(t=>t.p>btc).length/alts.length*100,up:alts.filter(t=>t.p>0).length/alts.length*100,large:avg(alts.slice(0,10)),mid:avg(alts.slice(10,35)),small:avg(alts.slice(35,80)),n:alts.length};}
function regHTML(){if(mode==='a')return '<div class="mut">El régimen de mercado es solo para cripto.</div>';const g=REG.g,d=REG.d;if(!d)return '<div class="mut">Calculando el régimen de mercado…</div>';
  const score=Math.round(Math.min(100,.5*d.beat+.2*d.up+(d.eth>d.btc?10:0)+(g?Math.max(0,Math.min(20,(62-g.btcd)*2)):10)));
  const st=score>=70?['🚀 Altseason en marcha','La mayoría de las altcoins le gana a BTC: el capital está saliendo de BTC hacia alts.']:score>=50?['📈 Alts ganando terreno','Buena parte de las alts supera a BTC, pero todavía no es amplio.']:score>=30?['⚖️ Neutral','El capital sigue concentrado; no hay confirmación amplia de altcoins.']:['🛡️ Dominio de BTC','Las alts pierden contra BTC: momento de cuidar el riesgo en altcoins.'];
  const G=[['BTC',d.btc],['ETH',d.eth],['Grandes',d.large],['Medianas',d.mid],['Chicas',d.small]],lead=G.slice().sort((a,b)=>b[1]-a[1])[0];
  const fng=typeof NEWS!=='undefined'&&NEWS.fng?NEWS.fng.v:null;
  return `<div class="int-g"><div>Probabilidad de altseason<b>${score}/100</b><small>${st[0]}</small></div>
      <div>Dominancia BTC<b>${g?g.btcd.toFixed(1)+' %':'—'}</b><small>ETH ${g?g.ethd.toFixed(1)+' %':'—'}</small></div>
      <div>Dominancia estables<b>${g?g.usd.toFixed(1)+' %':'—'}</b><small>si sube, el dinero se refugia</small></div>
      <div>Capitalización total<b>${g?'$'+(g.tot/1e12).toFixed(2)+' T':'—'}</b><small class="${g&&g.ch>=0?'up':'dn'}">${g?fpct(g.ch)+' 24 h':''}</small></div>
      <div>Alts que le ganan a BTC<b>${Math.round(d.beat)} %</b><small>${Math.round(d.up)} % en positivo (24 h)</small></div>
      ${fng!=null?`<div>Miedo y avaricia<b>${fng}</b><small>${fng>=75?'avaricia extrema':fng>=55?'avaricia':fng>45?'neutral':fng>25?'miedo':'miedo extremo'}</small></div>`:''}</div>
    <div class="int-v"><b>${st[0]}.</b> ${st[1]}</div>
    <table class="int-t"><tr><th>Rotación (24 h)</th>${G.map(x=>`<th>${x[0]}</th>`).join('')}</tr><tr><td class="mut">variación media</td>${G.map(x=>`<td class="${x[1]>=0?'up':'dn'}">${fpct(x[1])}${x===lead?' ★':''}</td>`).join('')}</tr></table>`;}
/* suben solas: monedas que suben con compradores propios aunque BTC y ETH no acompañen (velas de 1 h cerradas) */
const SOL={t:0,list:null,busy:false};
async function solLoad(){if(SOL.busy||Date.now()-SOL.t<5*6e4&&SOL.list)return;SOL.busy=true;SOL.t=Date.now();
  try{const L=Object.values(tickers).filter(t=>t.s.endsWith('USDT')&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>1e7).sort((a,b)=>b.q-a.q).slice(0,60).map(t=>t.s);
    if(!L.includes('BTCUSDT'))L.unshift('BTCUSDT');if(!L.includes('ETHUSDT'))L.unshift('ETHUSDT');
    const get=async s=>{const c=(await kl(s,'1h',26)).slice(0,-1),n=c.length;if(n<24)return null;const v4=c.slice(n-4).reduce((a,b)=>a+b.v,0)/4,v20=c.slice(n-24,n-4).reduce((a,b)=>a+b.v,0)/20;return {s,ch:c[n-1].close/c[n-5].close-1,vr:v20?v4/v20:1};};
    const R=[];for(let i=0;i<L.length;i+=6){const part=await Promise.all(L.slice(i,i+6).map(s=>get(s).catch(()=>null)));R.push(...part.filter(Boolean));}
    const b=R.find(x=>x.s==='BTCUSDT'),e=R.find(x=>x.s==='ETHUSDT');SOL.btc=b?b.ch:0;SOL.eth=e?e.ch:0;const ref=Math.max(SOL.btc,SOL.eth,0);
    SOL.list=R.filter(x=>x.s!=='BTCUSDT'&&x.s!=='ETHUSDT').map(x=>({...x,own:x.ch-ref})).filter(x=>x.ch>=.015&&x.own>=.015).sort((a,b)=>b.own-a.own).slice(0,10);}
  finally{SOL.busy=false;}}
function solHTML(){if(mode==='a')return '<div class="mut">Esta lectura es solo para cripto.</div>';if(!SOL.list)return '<div class="mut">Revisando las 60 monedas con más volumen…</div>';
  return `<div class="int-v">Últimas 4 h: BTC ${fpct(SOL.btc*100)} · ETH ${fpct(SOL.eth*100)}. ${Math.max(SOL.btc,SOL.eth)<=.003?'BTC y ETH no están subiendo: lo de abajo sube con compradores propios.':'BTC o ETH también suben: parte del movimiento puede ser arrastre.'}</div>
    ${SOL.list.length?`<table class="int-t"><tr><th>Moneda</th><th>Sube 4 h</th><th>Fuerza propia</th><th>Volumen</th><th></th></tr>${SOL.list.map(x=>`<tr><td><b>${x.s.replace('USDT','')}</b></td><td class="up">${fpct(x.ch*100)}</td><td class="up">${fpct(x.own*100)}</td><td>${x.vr.toFixed(1)}×${x.vr>=1.5?' 🔥':''}</td><td><button class="int-go" data-sym="${x.s}">Ver</button></td></tr>`).join('')}</table>`:'<div class="mut">Ahora ninguna moneda sube por su cuenta (al menos +1,5 % en 4 h y 1,5 % más que BTC y ETH).</div>'}`;}
/* órdenes grandes ejecutadas (futuros de Binance): quién cruza el spread con tamaño, en la moneda del gráfico */
const BIG={sym:null,ws:null,tr:[],mins:{},th:0};
function bigConn(){if(mode==='a')return;const s=symbol;if(BIG.sym===s&&BIG.ws&&BIG.ws.readyState<2)return;
  if(BIG.ws){const o=BIG.ws;BIG.ws=null;try{o.onclose=null;o.close();}catch(e){}}
  BIG.sym=s;BIG.tr=[];BIG.mins={};BIG.th=Math.max(2.5e4,Math.min(1e6,(tickers[s]?.q||1e8)*2e-5));
  try{const ws=new WebSocket(`wss://fstream.binance.com/market/ws/${s.toLowerCase()}@aggTrade`);BIG.ws=ws;
    ws.onmessage=e=>{const d=JSON.parse(e.data),usd=+d.p*+d.q,buy=!d.m,mi=Math.floor(d.T/6e4),b=BIG.mins[mi]||(BIG.mins[mi]={b:0,s:0,bb:0,bs:0});
      if(buy)b.b+=usd;else b.s+=usd;if(usd>=BIG.th){if(buy)b.bb+=usd;else b.bs+=usd;BIG.tr.unshift({t:d.T,p:+d.p,usd,buy});if(BIG.tr.length>30)BIG.tr.pop();}};
    ws.onclose=()=>{if(BIG.ws===ws){BIG.ws=null;setTimeout(()=>{if(INT_T==='big')bigConn();},5000);}};}catch(e){}}
function bigHTML(){if(mode==='a')return '<div class="mut">Las órdenes grandes son solo para cripto (futuros de Binance).</div>';
  const now=Math.floor(Date.now()/6e4);for(const k in BIG.mins)if(k<now-30)delete BIG.mins[k];
  let B=0,S=0,BB=0,BS=0;for(const k in BIG.mins)if(k>=now-15){const x=BIG.mins[k];B+=x.b;S+=x.s;BB+=x.bb;BS+=x.bs;}
  const imb=B+S?(B-S)/(B+S)*100:0,bimb=BB+BS?(BB-BS)/(BB+BS)*100:0,c=symbol.replace('USDT','');
  const read=BB+BS<BIG.th?'Todavía no hubo órdenes grandes en los últimos 15 min.':bimb>25?'Las ballenas están comprando con urgencia (pagan el precio de venta para entrar ya).':bimb<-25?'Las ballenas están vendiendo con urgencia (aceptan el precio de compra para salir ya).':'Las órdenes grandes están repartidas entre compras y ventas.';
  return `<div class="int-g"><div>Ballenas compran<b class="up">$${fnum(BB)}</b><small>órdenes de $${fnum(BIG.th)} o más</small></div><div>Ballenas venden<b class="dn">$${fnum(BS)}</b><small>${bimb>=0?'+':''}${Math.round(bimb)} % de desbalance</small></div></div>
    <div class="int-v">${read}</div>
    ${BIG.tr.length?`<table class="int-t"><tr><th>Hora</th><th>Lado</th><th>Precio</th><th>Monto</th></tr>${BIG.tr.slice(0,12).map(x=>`<tr><td class="mut">${new Date(x.t).toLocaleTimeString('es-ES')}</td><td class="${x.buy?'up':'dn'}">${x.buy?'Compra':'Venta'}</td><td>${fp(x.p)}</td><td><b class="${x.buy?'up':'dn'}">$${fnum(x.usd)}</b></td></tr>`).join('')}</table>`:`<div class="mut">Esperando órdenes de $${fnum(BIG.th)} o más en ${c}…</div>`}`;}
function intRender(){const box=$('intBox');if(!box)return;document.querySelectorAll('#intTabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===INT_T));
  if(box.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  const inf=$('intInfo');if(inf&&inf.dataset.t!==INT_T){inf.dataset.t=INT_T;inf.innerHTML=INT_INFO[INT_T]||'';}
  const el=$('intBody');el.innerHTML=INT_T==='led'?ledHTML():INT_T==='reg'?regHTML():INT_T==='sol'?solHTML():bigHTML();}
let intBusy=false;
async function intTick(){if(intBusy)return;intBusy=true;try{if(INT_T==='reg')await regLoad();else if(INT_T==='sol')await solLoad();else if(INT_T==='big')bigConn();}catch(e){}finally{intBusy=false;}intRender();}
$('intTabs').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;INT_T=b.dataset.t;try{localStorage.setItem('cv_intT',INT_T)}catch(e){}intRender();intTick();};
$('intBody').onclick=e=>{const p=e.target.closest('[data-p]');if(p){LEDP=+p.dataset.p;intRender();return;}
  const x=e.target.closest('[data-x]');if(x){ledExport(x.dataset.x);return;}
  const g=e.target.closest('[data-sym]');if(g){select(g.dataset.sym);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});}};
setInterval(()=>{if(seen('intBox'))intTick();},5000);setTimeout(intTick,4000);
/* ---------- MI DIARIO: operaciones reales que cerraste desde PILOTEAR ---------- */
let JRN=[];try{JRN=JSON.parse(localStorage.getItem('cv_jrn')||'[]')||[];}catch(e){}
const saveJrn=()=>{try{localStorage.setItem('cv_jrn',JSON.stringify(JRN));localStorage.setItem('cv_jrn_t',String(Date.now()))}catch(e){}if(typeof cloudSave==='function')cloudSave(true);};
let jrnDel=false;
function jrnRender(){const el=$('jrnBox');if(!el)return;if(!JRN.length){el.innerHTML='';return;}
  const n=JRN.length,w=JRN.filter(j=>j.pnl>0).length,g=JRN.filter(j=>j.pnl>0).reduce((s,j)=>s+j.pnl,0),l=JRN.filter(j=>j.pnl<=0).reduce((s,j)=>s+j.pnl,0);
  el.innerHTML=`<div class="dt" style="margin-top:4px"><span>📒 Mi diario de operaciones reales</span>${iBtn('jrn','Cómo funciona mi diario')}</div>${iBox('jrn')}
    <div class="int-g"><div>Operaciones<b>${n}</b><small>${JRN.filter(j=>j.ll).length} con salvavidas</small></div><div>Ganadas<b>${Math.round(w/n*100)} %</b><small>${w} de ${n}</small></div>
      <div>Resultado neto<b class="${g+l>=0?'up':'dn'}">${pilMoney(g+l)}</b><small><span class="up">${pilMoney(g)}</span> · <span class="dn">${pilMoney(l)}</span></small></div><div>Factor de ganancia<b>${l<0?(g/-l).toFixed(2):'—'}</b><small>más de 1 = gana</small></div></div>
    <table class="int-t"><tr><th>Cierre</th><th>Operación</th><th>Entrada → salida</th><th>Resultado</th></tr>${JRN.slice().reverse().slice(0,10).map(j=>`<tr><td class="mut">${fdate(j.t1)}</td><td><span class="${j.dir>0?'up':'dn'}">${j.dir>0?'LONG':'SHORT'}</span> ${j.sym.replace('USDT','')} × ${j.lev}${j.ll?' 🛟':''}</td><td>${fp(j.avg)} → ${fp(j.exit)}</td><td class="${j.pnl>=0?'up':'dn'}"><b>${pilMoney(j.pnl)}</b> (${fpct(j.pct)})</td></tr>${j.nota||j.plan!=null?`<tr class="jrn-n"><td colspan="4">${j.plan===1?'✅ siguió el plan':j.plan===0?'⚠️ no siguió el plan':''}${j.nota?(j.plan!=null?' · ':'')+'📝 '+esc(j.nota):''}</td></tr>`:''}`).join('')}</table>
    ${(()=>{const P=JRN.filter(j=>j.plan===1),N=JRN.filter(j=>j.plan===0),f=L=>L.length?`${Math.round(L.filter(j=>j.pnl>0).length/L.length*100)} % ganadas · ${pilMoney(L.reduce((a,j)=>a+j.pnl,0)/L.length)} por operación (${L.length})`:'—';return P.length+N.length>=3?`<div class="int-v" style="font-size:12px">📏 <b>Siguiendo el plan:</b> ${f(P)} · <b>sin seguirlo:</b> ${f(N)}. ${P.length&&N.length?(P.reduce((a,j)=>a+j.pnl,0)/P.length>N.reduce((a,j)=>a+j.pnl,0)/N.length?'Te va mejor cuando seguís el plan.':'Por ahora te va mejor cuando te salís del plan: revisá las notas.'):''}</div>`:'';})()}
    <div class="int-a"><button data-j="csv">Exportar</button><button data-j="del">${jrnDel?'¿Seguro? Tocá de nuevo para borrar':'Borrar diario'}</button></div>`;}
$('jrnBox').onclick=e=>{const b=e.target.closest('[data-j]');if(!b)return;
  if(b.dataset.j==='del'){if(jrnDel){JRN=[];saveJrn();jrnDel=false;}else{jrnDel=true;setTimeout(()=>{jrnDel=false;jrnRender();},4000);}jrnRender();}
  else{const txt=['cierre;moneda;direccion;x;margen;entrada;promedio;salida;resultado;porcentaje;salvavidas;siguio el plan;nota',...JRN.map(j=>[new Date(j.t1).toISOString(),j.sym,j.dir>0?'LONG':'SHORT',j.lev,j.margin,j.entry,j.avg,j.exit,j.pnl.toFixed(2),j.pct.toFixed(2),j.ll?'si':'no',j.plan===1?'si':j.plan===0?'no':'','"'+String(j.nota||'').replace(/"/g,'""')+'"'].join(';'))].join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'text/csv'}));a.download='mi-diario.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}};
setTimeout(jrnRender,3000);

/* ---------- botones de información (ⓘ) ---------- */
var INFO_OPEN=new Set();
function iBtn(k,lab){return `<button class="i-btn" data-i="${k}" type="button" aria-label="${lab||'Información'}" aria-expanded="${INFO_OPEN.has(k)}">ⓘ</button>`;}
function iBox(k){return `<div class="i-box" data-i="${k}"${INFO_OPEN.has(k)?'':' hidden'}>${INFO_TXT[k]||''}</div>`;}
var INFO_TXT={jrn:'<b>Mi diario</b><br>Guarda tus operaciones <b>reales</b>. En Pilotear, cuando cierres una operación tocá "Cerré la operación", poné el precio de salida (vacío = precio actual) y se guarda acá con el resultado según tu margen y X, incluido el salvavidas si lo usaste. Calcula tu % de operaciones ganadas, el resultado neto y el factor de ganancia (más de 1 = ganás más de lo que perdés). Se guarda solo en este navegador; "Exportar" baja un CSV.'};
var INT_INFO={
led:'<b>📊 Registro en vivo</b><br>Cada señal que aparece mientras la página está abierta se simula sola con su stop, sus 3 objetivos y el salvavidas, usando las velas reales que vinieron después. Acá ves el resultado real por período (7, 30, 90 días o todo): % que llegó al objetivo 1 y a los 3, liquidadas, salvavidas, dinero ganado y perdido y factor de ganancia. Se compara con el backtest y con <b>entrar al azar</b> con el mismo stop y objetivos: si en vivo no supera al azar, la señal no está aportando. Con menos de 20 operaciones cerradas el número todavía no es confiable. Se puede exportar en CSV o JSON.',
reg:'<b>🌐 Régimen de mercado</b><br>Dice si el dinero está yendo a BTC o a las altcoins. La <b>probabilidad de altseason</b> (0 a 100) combina cuántas alts le ganan a BTC en 24 h, cuántas están en positivo, si ETH le gana a BTC y la dominancia de BTC. La <b>dominancia de estables</b> sube cuando la gente se refugia en dólares. La tabla de <b>rotación</b> muestra la variación media por grupo (grandes = 10 alts con más volumen, medianas = las 25 siguientes, chicas = las 45 siguientes); ★ marca al que lidera. Sirve para elegir qué operar: en dominio de BTC conviene cuidar el riesgo en alts. Dominancias: CoinGecko.',
sol:'<b>🚀 Suben solas</b><br>Revisa las 60 monedas con más volumen cada 5 minutos y lista las que suben con compradores propios: al menos +1,5 % en las últimas 4 h y 1,5 % más que BTC y ETH. <b>Fuerza propia</b> = lo que sube por encima de BTC/ETH. <b>Volumen</b> compara las últimas 4 h con las 20 anteriores (🔥 = 1,5× o más: hay dinero nuevo entrando). "Ver" la abre en el gráfico. Si BTC cae fuerte casi todas caen con él, y una suba de una sola vela sin volumen suele devolverse. Es una lectura, no una señal calibrada.',
big:'<b>🐋 Órdenes grandes</b><br>Muestra operaciones ya ejecutadas en futuros de Binance para la moneda del gráfico (las órdenes del libro se pueden cancelar; estas no). "Compra agresiva" = alguien pagó el precio de venta para entrar ya; "venta agresiva" = aceptó el precio de compra para salir ya. Las <b>ballenas</b> son órdenes de al menos 0,002 % del volumen diario (mínimo 25 mil USD). El <b>desbalance</b> de los últimos 15 minutos dice quién tiene más urgencia: más de +25 % compran fuerte, menos de −25 % venden fuerte. Se cuenta desde que abriste esta pestaña. El flujo de <b>todas</b> las operaciones (no solo las grandes) es el indicador <b>CVD</b> del gráfico: si los dos coinciden, la lectura es más fuerte.'};
document.addEventListener('click',e=>{const b=e.target.closest('.i-btn');if(!b)return;e.preventDefault();const k=b.dataset.i;
  const box=b.closest('section,.dcard,#chartWrap,.jrn')?.querySelector(`.i-box[data-i="${k}"]`)||document.querySelector(`.i-box[data-i="${k}"]`);if(!box)return;
  const open=box.hidden;box.hidden=!open;b.setAttribute('aria-expanded',String(open));if(open)INFO_OPEN.add(k);else INFO_OPEN.delete(k);});

/* ---------- escala logarítmica ---------- */
let LOGS=true;try{LOGS=localStorage.getItem('cv_log')!=='0';}catch(e){}
/* LOG solo en el gráfico principal (velas y lo que va encima: EMAs, Bollinger, Supertrend…); los indicadores de abajo siempre en escala normal */
function applyLog(){series.priceScale().applyOptions({mode:LOGS?LightweightCharts.PriceScaleMode.Logarithmic:LightweightCharts.PriceScaleMode.Normal});for(const id of ['vol','rsi','stochrsi','macd','adx','cvd','kon']){try{chart.priceScale(id).applyOptions({mode:LightweightCharts.PriceScaleMode.Normal});}catch(e){}}$('logBtn').classList.toggle('on',LOGS);hmKey='';}
applyLog();$('logBtn').onclick=()=>{LOGS=!LOGS;try{localStorage.setItem('cv_log',LOGS?'1':'0')}catch(e){}applyLog();};
/* si cerrás o cambiás de pestaña, guarda en la nube lo que esté pendiente */
addEventListener('pagehide',()=>{if(cloudTimer)cloudSave(true);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&cloudTimer)cloudSave(true);});
/* ---------- avisos por Telegram y WhatsApp ---------- */
var RMT={tg:{token:'',chat:'',on:false},wa:{phone:'',key:'',on:false}};
try{const r=JSON.parse(localStorage.getItem('cv_rmt')||'null');if(r){Object.assign(RMT.tg,r.tg||{});Object.assign(RMT.wa,r.wa||{});}}catch(e){}
RMT.wa={phone:'',key:'',on:false};
const saveRmt=()=>{try{localStorage.setItem('cv_rmt',JSON.stringify(RMT))}catch(e){}};
function rmtOn(){return !!((RMT.tg.on&&RMT.tg.token&&RMT.tg.chat)||(RMT.wa.on&&RMT.wa.phone&&RMT.wa.key));}
function ntfAny(){return (NTF.on&&permOK())||rmtOn();}
function notify(title,body,tag,data){if(NTF.on&&permOK())notifyLocal(title,body,tag,data);if(tag!=='cl-ok'&&!window.__skipRmt)rmtSend(title,body,data);window.__skipRmt=false;}
async function rmtSend(title,body,data,force){
  const link=location.origin+location.pathname+(data&&data.sym?`?sym=${data.sym}${data.tf?'&tf='+data.tf:''}${data.m?'&m='+data.m:''}`:'');
  const txt=`${title}\n${body}\n${link}`,out={};
  if((force||RMT.tg.on)&&RMT.tg.token&&RMT.tg.chat){try{const r=await fetch(`https://api.telegram.org/bot${RMT.tg.token}/sendMessage`,{method:'POST',body:new URLSearchParams({chat_id:RMT.tg.chat,text:txt,disable_web_page_preview:'true'})});out.tg=(await r.json()).ok;}catch(e){out.tg=false;}}
  if((force||RMT.wa.on)&&RMT.wa.phone&&RMT.wa.key){try{await fetch(`https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(RMT.wa.phone.replace(/[^\d+]/g,''))}&text=${encodeURIComponent(txt)}&apikey=${encodeURIComponent(RMT.wa.key)}`,{mode:'no-cors'});out.wa=true;}catch(e){out.wa=false;}}
  return out;}
let rmtOpen=null,rmtMsg='';
function rmtRender(){const el=$('rmtBox');if(!el)return;const tg=RMT.tg,wa=RMT.wa,tOn=!!(tg.on&&tg.chat),wOn=!!(wa.on&&wa.key);
  el.innerHTML=`<a class="rmt-ch" href="https://t.me/criptolive_senales" target="_blank" rel="noopener"><b>📲 Canal de señales CRIPTO-LIVE</b><small>Unite y recibí las señales de TRADING y SHOOTER las 24 h, con la página cerrada. Sin configurar nada.</small></a><p class="rmt-n">Te llegan como mensaje los mismos avisos que activaste arriba: señales, salvavidas, Pilotear y alertas de precio. <b>Funciona mientras CRIPTO-LIVE esté abierto</b> en algún dispositivo (por ejemplo, la compu prendida con la página abierta, aunque esté minimizada).</p>
  <div class="tg"><div>✈️ Telegram<small>${tg.chat?(tOn?'Conectado':'Conectado · pausado'):'Sin conectar · tocá para configurar'}</small></div><button class="tsw${tOn?' on':''}" data-r="tg" role="switch" aria-checked="${tOn}" aria-label="Avisos por Telegram"></button></div>
  ${rmtOpen==='tg'?`<div class="rmt-f"><ol><li>En Telegram buscá <b>@BotFather</b>, mandale <b>/newbot</b> y elegí un nombre. Te da un <b>token</b> (algo como 123456789:AAH…).</li><li>Abrí el chat con tu bot nuevo y mandale cualquier mensaje, por ejemplo "hola".</li><li>Pegá el token acá y tocá Conectar.</li></ol><input id="rmtTok" type="text" autocomplete="off" spellcheck="false" placeholder="Token de tu bot" value="${esc(tg.token)}"><div class="rmt-a"><button data-r="cancel">Cancelar</button><button class="pri" data-r="tgGo">Conectar</button></div></div>`:''}
  ${rmtOpen==='wa'?`<div class="rmt-f"><ol><li>Seguí los pasos de <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noopener">CallMeBot</a> (servicio gratis): agendá su número y mandale por WhatsApp el mensaje que indica. Te responde con tu <b>apikey</b>.</li><li>Poné tu número con código de país y la apikey.</li></ol><input id="rmtPh" type="tel" autocomplete="off" placeholder="Tu número, ej. +5491122334455" value="${esc(wa.phone)}"><input id="rmtKey" type="text" autocomplete="off" spellcheck="false" placeholder="apikey de CallMeBot" value="${esc(wa.key)}"><div class="rmt-a"><button data-r="cancel">Cancelar</button><button class="pri" data-r="waGo">Conectar</button></div></div>`:''}
  ${tg.chat&&!rmtOpen?`<div class="rmt-f"><b>🖥️ Avisos 24 h con la página cerrada</b><br>Un servidor gratis de GitHub revisa TRADING y SHOOTER cada 5 minutos y te escribe por este mismo bot: señales nuevas, objetivos, zona de salvavidas y stop. Para activarlo, en GitHub abrí <a href="https://github.com/mauro-ezequiel/cripto-en-vivo/settings/secrets/actions/new" target="_blank" rel="noopener">Settings → Secrets → New repository secret</a> y creá dos:<ol><li>Nombre <b>TELEGRAM_TOKEN</b>, valor: el token de tu bot <button data-r="cpyT">Copiar token</button></li><li>Nombre <b>TELEGRAM_CHAT</b>, valor: <code>${esc(tg.chat)}</code> <button data-r="cpyC">Copiar</button></li></ol>Cuando el servidor arranque te llega "✅ CRIPTO-LIVE 24 h activo". Después activá esto para que la página no te repita las mismas señales:<div class="tg" style="border:0;padding:6px 0 0"><div>El servidor ya me avisa las señales<small>la página deja de mandar TRADING y SHOOTER por Telegram</small></div><button class="tsw${RMT.srv?' on':''}" data-r="srv" role="switch" aria-checked="${!!RMT.srv}" aria-label="El servidor ya avisa las señales"></button></div></div>`:''}
  ${rmtMsg?`<div class="rmt-m">${rmtMsg}</div>`:''}
  ${(tg.chat||wa.key)&&!rmtOpen?`<div class="rmt-a"><button data-r="test">Mandar mensaje de prueba</button>${tg.chat?'<button data-r="tgEdit">Cambiar Telegram</button>':''}</div>`:''}`;}
$('rmtBox').onclick=async e=>{const b=e.target.closest('[data-r]');if(!b)return;const r=b.dataset.r;
  if(r==='tg'){if(RMT.tg.chat){RMT.tg.on=!RMT.tg.on;saveRmt();rmtMsg='';}else{rmtOpen='tg';rmtMsg='';}}
  else if(r==='wa'){if(RMT.wa.key){RMT.wa.on=!RMT.wa.on;saveRmt();rmtMsg='';}else{rmtOpen='wa';rmtMsg='';}}
  else if(r==='srv'){RMT.srv=!RMT.srv;saveRmt();rmtMsg='';}
  else if(r==='cpyT'||r==='cpyC'){try{await navigator.clipboard.writeText(r==='cpyT'?RMT.tg.token:RMT.tg.chat);rmtMsg=r==='cpyT'?'Token copiado: pegalo como valor de TELEGRAM_TOKEN.':'Chat id copiado: pegalo como valor de TELEGRAM_CHAT.';}catch(e){rmtMsg='No se pudo copiar automáticamente.';}}
  else if(r==='cancel'){rmtOpen=null;rmtMsg='';}
  else if(r==='tgEdit'){rmtOpen='tg';rmtMsg='';}else if(r==='waEdit'){rmtOpen='wa';rmtMsg='';}
  else if(r==='tgGo'){const tok=($('rmtTok').value||'').trim();
    if(!/^\d{6,}:[\w-]{20,}$/.test(tok)){rmtMsg='Ese token no tiene el formato correcto. Copialo completo del mensaje de @BotFather.';rmtRender();return;}
    rmtMsg='Conectando…';rmtRender();
    try{const me=await (await fetch(`https://api.telegram.org/bot${tok}/getMe`)).json();
      if(!me.ok){rmtMsg='Telegram no reconoce ese token. Revisá que esté completo.';rmtRender();return;}
      const up=await (await fetch(`https://api.telegram.org/bot${tok}/getUpdates?limit=100`)).json();
      const msgs=(up.result||[]).map(u=>u.message||u.edited_message||u.channel_post||u.my_chat_member).filter(Boolean);const last=msgs.pop();
      if(!last||!last.chat){RMT.tg.token=tok;saveRmt();rmtMsg=`Token correcto (bot @${esc(me.result.username)}). Ahora abrí el chat con <b>@${esc(me.result.username)}</b> en Telegram, mandale "hola" y tocá Conectar otra vez.`;rmtRender();return;}
      RMT.tg={token:tok,chat:String(last.chat.id),on:true};saveRmt();rmtOpen=null;
      const ok=await rmtSend('✅ CRIPTO-LIVE conectado','A partir de ahora te llegan acá los avisos que tengas activados.',null,true);
      rmtMsg=ok.tg?'Listo: te mandé un mensaje de prueba por Telegram.':'Se conectó, pero no pude mandar el mensaje de prueba. Probá con "Mandar mensaje de prueba".';}
    catch(err){rmtMsg='No se pudo conectar con Telegram. Revisá tu conexión e intentá de nuevo.';}}
  else if(r==='waGo'){const ph=($('rmtPh').value||'').trim(),k=($('rmtKey').value||'').trim();
    if(!/^\+?\d{8,15}$/.test(ph.replace(/[\s-]/g,''))||!k){rmtMsg='Poné tu número con código de país (ej. +5491122334455) y la apikey que te mandó CallMeBot.';rmtRender();return;}
    RMT.wa={phone:ph.replace(/[\s-]/g,''),key:k,on:true};saveRmt();rmtOpen=null;
    await rmtSend('✅ CRIPTO-LIVE conectado','A partir de ahora te llegan acá los avisos que tengas activados.',null,true);
    rmtMsg='Te mandé un mensaje de prueba por WhatsApp. Si no te llega en 1 o 2 minutos, revisá el número y la apikey.';}
  else if(r==='test'){const ok=await rmtSend('🧪 Prueba de CRIPTO-LIVE','Así te van a llegar los avisos.',{sym:symbol},true);
    rmtMsg=[RMT.tg.chat?(ok.tg?'Telegram: enviado ✓':'Telegram: no se pudo enviar ✕'):'',RMT.wa.key?'WhatsApp: enviado (revisá tu celu)':''].filter(Boolean).join(' · ');}
  rmtRender();if(typeof renderDrw==='function'&&$('drw').classList.contains('open'))renderDrw();};
rmtRender();

/* ---------- resultados de las señales (un solo bloque) ---------- */
function renderRes(force){const m=mode;if(HSRC==='sim'&&!LEDP)LEDP=365;const S=ledStats(m,LEDP),t0=LEDP?Date.now()-LEDP*864e5:0;
  const mine=ledOps(m).filter(o=>o.t>=t0||o.state==='open'||PINS.has(String(o.id)));
  $('histSum').textContent=S.n?`${pc0(S.o1)} al objetivo 1 · ${intMoney(S.net)}${S.open?' · '+S.open+' en curso':''}`:(S.open?S.open+' en curso':'todavía sin operaciones cerradas');
  const rs=$('resStats');if(force===true||!rs.contains(document.activeElement)||document.activeElement.tagName==='BUTTON')rs.innerHTML=ledHTML();
  const resTxt=o=>{if(o.state==='open'&&o.lite)return `<span class="live">EN CURSO</span> <span class="neu">· ${o.hit}/3 objetivos</span>`;if(o.state==='open'){const p=tickers[o.sym]?.c,v=p?pnlAt(o,p):0;return `<span class="live">EN VIVO</span> <span class="${v>=0?'up':'dn'}">${fusd2(v)}</span> <span class="neu">· ${o.hit}/3 objetivos</span>`;}
    if(o.state==='win')return `<span class="up">✓ ${o.hit===3?'Llegó a los 3 objetivos':'Llegó al '+TGT[o.hit-1]} · ${fusd2(o.pnl)}</span>`;
    if(o.state==='fail')return `<span class="dn">✕ Stop · ${fusd2(o.pnl)}</span>`;
    return `<span class="${o.pnl>=0?'up':'dn'}">• ${esc(o.why||'cerrada')} · ${fusd2(o.pnl)}</span>`;};
  const row=hxRow;
  const isP=o=>PINS.has(String(o.id)),srt=(a,b)=>(a.state==='open'?0:1)-(b.state==='open'?0:1)||b.t-a.t;
  const L=mine.filter(isP).sort(srt).concat(mine.filter(o=>!isP(o)).sort(srt).slice(0,HSRC==='sim'?100:40));
  $('histList').innerHTML=VERSEL&&HSRC==='live'&&VERD?'':L.length?L.map(row).join(''):'<div class="mut">Todavía no hay señales en este período.</div>';
  for(const o of L)if(HOPEN.has(o.id))hxFill(o);}
/* fila y detalle de cada señal en Resultados (octubre 2026) */
const hxMg=o=>o.mg||(SIM[o.m]?SIM[o.m].margin:100)+(o.ll?o.ll.margin:0);
const hxLive=(o,p)=>o.ia?iaOpLive(o.ia,p):pnlAt(o,p);
/* operación propia de la IA con la misma forma que una del historial */
const iaAsOp=x=>({id:'ia-'+x.id,m:x.f==='sh'?'x':'medio',sym:x.sym,dir:x.dir,t:x.t,state:x.st==='open'?'open':x.st==='fail'?'fail':x.st==='win'?'win':'exp',hit:x.hit||0,pnl:x.pnl,why:x.why,entry:x.entry,lev:x.lev,mg:x.mg,ia:x,tf:x.tf,simLab:`${x.mg} USD × ${x.lev} · operación propia de la IA`});
/* RSI en cada fila de Resultados, como en Pilotear: el de cuando abrió la operación y el de ahora, en la temporalidad de la señal.
   El de inicio no cambia nunca, así que se guarda en este navegador; el de ahora se pide cada 3 min. Se piden de a 4 por vez. */
var RSIE={},RSIN={},RSIQ=[],rsiQBusy=0;try{RSIE=JSON.parse(localStorage.getItem('cv_rsie')||'{}')||{};}catch(e){}
const rowTf=o=>o.m==='a'?'1d':(o.tf||(SIGCFG[o.m]&&SIGCFG[o.m].tf)||'4h');
function rsiQ(fn){RSIQ.push(fn);rsiQRun();}
function rsiQRun(){while(rsiQBusy<4&&RSIQ.length){const fn=RSIQ.shift();rsiQBusy++;fn().catch(()=>{}).finally(()=>{rsiQBusy--;rsiQRun();});}}
function rowRsiPaint(o){const el=document.getElementById('hrs-'+o.id);if(el)el.innerHTML=rowRsiHTML(o,true);}
function rowRsiHTML(o,noload){const tf=rowTf(o),e=RSIE[o.id],nk=o.sym+'|'+tf,fin=o.state&&o.state!=='open'&&o.closeAt>o.t&&!o.pil,fk='f'+o.id,
    n=fin?RSIE[fk]:o.m==='a'?(RSIX.j?rsiLive(o.sym)[tf==='1d'?'d':tf]:null):(RSIN[nk]&&RSIN[nk].v);
  if(!noload){if(e==null&&!RSIE['_q'+o.id]){RSIE['_q'+o.id]=1;rsiQ(()=>rsiEntryLoad(o));}
    if(fin){if(n==null&&!RSIE['_q'+fk]){RSIE['_q'+fk]=1;rsiQ(()=>rsiEntryLoad(o,1));}}
    else if(o.m!=='a'&&(!RSIN[nk]||Date.now()-RSIN[nk].t>18e4)&&!(RSIN[nk]&&RSIN[nk].busy)){RSIN[nk]=Object.assign(RSIN[nk]||{},{busy:1});rsiQ(()=>rsiNowLoad(o.sym,tf,o));}}
  const T={ini:'cuando abrió la operación',ahora:'ahora',final:'cuando cerró la operación'};
  const ch=(v,l)=>v==null||!isFinite(v)?`<span class="rsx xs mut">${l} …</span>`:`<span class="rsx xs" style="background:${rsiColor(v)}" title="RSI 14 de ${tf} ${T[l]}">${l} ${Math.round(v)}</span>`;
  return '<span class="rsl">RSI:</span>'+ch(e,'ini')+ch(n,fin?'final':'ahora');}
/* RSI de inicio (fin=0: última vela cerrada antes de abrir) o final (fin=1: velas hasta el cierre, con el precio de cierre como último dato) */
async function rsiEntryLoad(o,fin){const tf=rowTf(o),key=fin?'f'+o.id:o.id;let v=null;
  try{
  if(fin){const ms=PIL_MS[tf]||864e5,at=o.closeAt;let b;
    if(o.m==='a')b=(await stkHist(o.sym)).filter(x=>x.t<=at);
    else{const d=await getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${tf}&limit=120&endTime=${at}`);b=d.map(toBar);}
    const cl=b.slice(-150).map(x=>x.close);if(cl.length>20){if(o.px>0)cl[cl.length-1]=o.px;v=rsiArr(cl);}}
  else if(o.pil&&o.m==='a'){const ms=PIL_MS[o.tf]||864e5,b=(await pilKl(o.sym,o.tf,'a',400)).filter(x=>(+x.t)+ms<=o.t);if(b.length>20)v=rsiArr(b.slice(-150).map(x=>x.close));}
  else if(o.m==='a'){const b=(await stkHist(o.sym)).filter(x=>x.t+864e5<=o.t);if(b.length>20)v=rsiArr(b.slice(-150).map(x=>x.close));}
  else{const d=await getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${tf}&limit=120&endTime=${o.t-1}`);const cl=d.map(toBar).slice(0,-1).map(x=>x.close);if(cl.length>20)v=rsiArr(cl);}
  }catch(e){v=null;}
  if(v==null)setTimeout(()=>delete RSIE['_q'+key],6e4);else delete RSIE['_q'+key];if(v!=null){RSIE[key]=+v.toFixed(1);const K=Object.keys(RSIE);if(K.length>1500)for(const k of K.slice(0,K.length-1500))delete RSIE[k];try{localStorage.setItem('cv_rsie',JSON.stringify(RSIE));}catch(e){}}if(o.pil){try{pilRender();}catch(e){}}else rowRsiPaint(o);}
/* Pilotear: el mismo cartel "RSI: ini … ahora …" en la temporalidad del piloteo (ini = RSI de la última vela cerrada antes de abrirlo) */
function pilRsiHTML(p,a){const tf=pilTfOf(p),o={id:'pil'+p.id+'|'+tf,sym:p.sym,t:p.t,m:p.mk==='a'?'a':'c',tf,pil:1},e=RSIE[o.id],n=pilRsi(p,a)[0];
  if(e==null&&!RSIE['_q'+o.id]){RSIE['_q'+o.id]=1;rsiQ(()=>rsiEntryLoad(o));}
  const ch=(v,l)=>v==null||!isFinite(v)?`<span class="rsx xs mut">${l} …</span>`:`<span class="rsx xs" style="background:${rsiColor(v)}" title="RSI 14 de ${PIL_TFN[tf]} ${l==='ini'?'cuando abriste el piloteo':'ahora'}">${l} ${Math.round(v)}</span>`;
  return `<div class="pil-rsr"><span class="rsl">RSI:</span>${ch(e,'ini')}${ch(n,'ahora')}</div>`;}
async function rsiNowLoad(sym,tf,o){const k=sym+'|'+tf;try{const b=await kl(sym,tf,120);RSIN[k]={t:Date.now(),v:rsiArr(b.map(x=>x.close))};}catch(e){RSIN[k]={t:Date.now()-15e4,v:RSIN[k]&&RSIN[k].v};}
  document.querySelectorAll('.hrsi').forEach(el=>{const id=el.id.slice(4),op=(window.__rowOps||{})[id];if(op&&op.sym===sym)el.innerHTML=rowRsiHTML(op,true);});}
function hxRow(o){(window.__rowOps=window.__rowOps||{})[o.id]=o;const pn=PINS.has(String(o.id)),v=hxVal(o),d=new Date(o.t),dd=d.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'}),hh=d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
  const stt=o.state==='open'?`<span class="live">${o.lite?'EN CURSO':'VIVO'}</span>`:o.state==='win'?'':o.state==='fail'?'<span class="dn">✕ stop</span>':`<span class="${(o.pnl||0)>=0?'up':'dn'}">• ${esc((o.why||'cerrada').replace(/^venció el plazo$/,'plazo'))}</span>`;
  return `<div class="hrow h2${o.ll?' ll':''}${pn?' pin':''}" data-op="${o.id}"><span class="hdt"><span class="ht">${dd}</span><button type="button" class="hpin${pn?' on':''}" data-hpin="${o.id}" aria-pressed="${pn}" aria-label="${pn?'Desfijar':'Fijar arriba'}" title="${pn?'Desfijar':'Fijar arriba de todo'}">📌</button></span><span class="hm"><span class="hh">${hh}</span><span class="hd ${o.dir>0?'up':'dn'}">${o.dir>0?'▲ LONG':'▼ SHORT'}</span><b>${o.sym.replace('USDT','')}</b>${HSRC==='live'&&o.hist?'<span class="hrc" title="Rehecha con las reglas de hoy (simulación sobre las velas reales)">↻</span>':''}${o.loc?'<span class="hrc" title="Anotada por esta página antes de pasar al bot compartido: solo está en esta cuenta o dispositivo">📱</span>':''}${stt?`<span class="hs">${stt}</span>`:''}${o.state==='fail'?'':`<span class="hk">${o.hit||0}/3</span>`}</span><span class="hrsi" id="hrs-${o.id}">${rowRsiHTML(o)}</span><span class="hpu ${v.usd>=0?'up':'dn'}">${v.ok?`<b>${hxPct(v.pct)}</b><small>${hxUsd(v.usd)}</small>`:'—'}</span><span class="hia">${o.ia?(()=>{try{return iaIco('ia',14)}catch(_){return ''}})():typeof iaBtn==='function'?iaBtn(o):''}</span></div>${HOPEN.has(o.id)?hxDetail(o):''}`;}
function hxVal(o){if(o.state==='open'){if(o.lite)return {ok:false,usd:0,pct:0};const p=tickers[o.sym]?.c;if(!p)return {ok:false,usd:0,pct:0};const u=hxLive(o,p);return {ok:true,usd:u,pct:u/hxMg(o)*100};}
  const u=o.pnl||0;return {ok:o.pnl!=null,usd:u,pct:u/hxMg(o)*100};}
const hxPct=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(1).replace('.',',')+' %',hxUsd=v=>(v>=0?'+':'−')+Math.round(Math.abs(v))+' USD';
const HXC={};
/* entrada y stop (y entrada promedio si hubo salvavidas) en el detalle de cada operación, en vivo o cerrada */
function hxLevels(o){const e=o.entry,st=o.ia?o.ia.stop:o.fail;if(!(e>0))return '';const pc=v=>` (${hxPct((v/e-1)*100)})`,ae=o.ae&&o.ll?o.ae:null;
  const T=(o.ia&&o.ia.tps)||[o.tp0,o.tp1,o.tp2],h=o.hit||0; // octubre 2026: cada objetivo con su precio y su % desde la entrada
  const tg=T.map((v,k)=>v>0?`<span>Objetivo ${k+1}</span><b class="up">${fp(v)}${pc(v)}${k<h?' · ✓ tocado':''}</b>`:'').join('');
  const now=o.state==='open'?((tickers[o.sym]&&tickers[o.sym].c)||null):null;
  return `<span>Entrada</span><b>${fp(e)}</b>${ae?`<span>Entrada promedio</span><b>${fp(ae)} · con salvavidas</b>`:''}${now?`<span>Precio actual</span><b>${fp(now)}${pc(now)}</b>`:''}${tg}${st>0?`<span>Stop</span><b class="dn">${fp(st)}${pc(st)}${(o.hit||0)>=1?' · tras el objetivo 1 pasó a la entrada':''}</b>`:''}`;}
/* RSI de la planilla en el momento en que entró la señal (velas que cerraron antes de la entrada) */
var HXRSI={};
const rsiChipsHTML=(T,v)=>T.map(([k,l])=>v[k]==null?'':`<span class="rsx sm" style="background:${rsiColor(v[k])}" title="RSI 14 de ${l}">${l} ${Math.round(v[k])}</span>`).join('')||'—';
function hxRsiHTML(o){const c=HXRSI[o.id];if(c&&c.v)return rsiChipsHTML(c.T,c.v);if(!c){HXRSI[o.id]={};hxRsiLoad(o);}return '…';}
async function hxRsiLoad(o){const A=o.m==='a',T=A?[['1d','1d'],['1w','1s']]:[['15m','15m'],['1h','1h'],['4h','4h'],['1d','1d'],['1w','1s']],v={};
  try{if(A){const b=(await stkHist(o.sym)).filter(x=>x.t+864e5<=o.t);v['1d']=rsiArr(b.slice(-150).map(x=>x.close));v['1w']=rsiArr(aggBars(b,'1w').slice(-120).map(x=>x.close));}
    else await Promise.all(T.map(async([k])=>{try{const d=await getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${k}&limit=120&endTime=${o.t-1}`);const cl=d.map(toBar).slice(0,-1).map(x=>x.close);if(cl.length>20)v[k]=rsiArr(cl);}catch(e){}}));}catch(e){}
  HXRSI[o.id]={T,v};const el=document.getElementById('hxr-'+o.id);if(el)el.innerHTML=rsiChipsHTML(T,v);}
function hxDetail(o){const c=HXC[o.id]||{},cfg=SIGCFG[o.m]||{name:o.m},v=hxVal(o),sim=o.simLab||(o.setup==='tp-x'&&o.lev===PLUSG.lev?PLUSG.label:(SIM[o.m]?SIM[o.m].label:''));
  return `<div class="hx"><div class="hx-box hx-live" id="hxl-${o.id}">${c.live||'<div class="mut">Cargando los datos del activo en tiempo real…</div>'}</div>
    <div class="hx-box hx-ent"><div id="hxe-${o.id}">${c.ent||'<div class="mut">Revisando si fue una buena entrada…</div>'}</div>
      <div class="hx-g"><span>Modo</span><b>${o.ia?'IA · ':''}${o.setup==='tp-x'?'TRADING+':cfg.name} · ${o.dir>0?'▲ LONG':'▼ SHORT'} · ${o.sym.replace('USDT','')}</b>
        <span>Inicio de la señal</span><b>${fdate(o.t)}</b><span>RSI al entrar</span><b class="sg-rsi" id="hxr-${o.id}">${hxRsiHTML(o)}</b>${o.state==='open'?`<span>RSI ahora</span><b class="sg-rsi">${sigRsiHTML(o.sym,o.m)}</b>`:''}${hxLevels(o)}<span>Objetivos</span><b>${o.hit||0}/3</b>
        <span>Resultado</span><b class="${v.usd>=0?'up':'dn'}">${v.ok?fusd2(v.usd)+' ('+hxPct(v.pct)+' del margen)':o.state==='open'?'en curso':'—'}</b>
        <span>Simulación</span><b>${sim}</b></div>
      <button type="button" class="hx-go" data-go="${o.sym}" data-tf="${o.tf||cfg.tf||''}" data-m="${o.m}">Ver en el gráfico</button></div></div>`;}
/* consejo en vivo con el plan propio de la señal (su stop y sus objetivos; el de la IA si es de la IA) y la tendencia de PILOTEAR */
function hxAdvice(o,D,c){const d=o.dir,x=o.ia,e=o.ae||o.entry,hit=o.hit||0,tps=x?x.tps:[o.tp0,o.tp1,o.tp2],stop0=x?x.stop:o.fail,stop=hit?e:stop0,usd=hxLive(o,c),u=fusd2(usd);
  const fav=d*(.2*D.f15.tr+.4*D.f1.tr+.4*D.f4.tr),against=D.f1.adx>22&&D.f1.di===-d,sd=Math.abs(e-stop0)||e*.01,toStop=d*(c-stop)/sd,nx=hit<3?tps[hit]:null,who=x?'de la IA':'de la señal';
  if(usd<0&&toStop<=.3)return {cls:'bad',title:'🚨 SALÍ YA: está muy cerca del stop',txt:`Faltan ${(Math.abs(c/stop-1)*100).toFixed(2).replace('.',',')} % para el stop ${who} (${fp(stop)}). Resultado ahora ${u}.`};
  if(usd<0&&fav<=-.34&&against)return {cls:'bad',title:'⛔ SALÍ: el movimiento va en contra',txt:`La tendencia está en contra en varias temporalidades y el ADX empuja en contra. Resultado ahora ${u}; stop ${who} en ${fp(stop)}.`};
  if(usd>0&&fav<=-.34)return {cls:'warn',title:'💰 ASEGURÁ: la tendencia está girando',txt:`Vas ganando ${u}. Cerrá una parte o subí el stop a la entrada (${fp(e)}).${nx?` Próximo objetivo: ${fp(nx)}.`:''}`};
  if(hit>=1)return {cls:'good',title:'✅ DEJÁ CORRER: el stop ya está en la entrada',txt:`Tocó ${hit}/3 objetivos y ya no puede perder. Resultado ahora ${u}.${nx?` Próximo objetivo: ${fp(nx)}.`:''}`};
  if(usd>=0)return {cls:'good',title:'👍 MANTENER',txt:`Vas ganando ${u}. Objetivo 1 en ${fp(tps[0])} · stop ${who} en ${fp(stop)}.`};
  return {cls:'warn',title:'⏳ AGUANTAR por ahora',txt:`Resultado ahora ${u}, pero los datos no confirman un movimiento fuerte en contra. Objetivo 1 en ${fp(tps[0])} · stop ${who} en ${fp(stop)}.`};}
/* 4h hasta un momento dado → mismos 5 factores del semáforo de PILOTEAR */
function hxQ4(c4){return withCandles(c4,()=>{const i=c4.length-1,cl=closes(),atr=wilder(trArr(),14)[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i];
  let f6=0,v6=0;for(let j=Math.max(0,i-5);j<=i;j++){f6+=barDelta(c4[j]);v6+=c4[j].v;}
  return {st:calcST(10,3).dir[i]||0,al:Math.sign(e21-e50),ab:e200==null?0:Math.sign(cl[i]-e200),d50:atr?(cl[i]-e50)/atr:0,fl6:v6?f6/v6:0,r24:i>=6?(cl[i]/cl[i-6]-1)*100:0};});}
const HXK={};const hxKl=(s,t)=>{const k=s+t,c=HXK[k];if(c&&Date.now()-c.t<10*6e4)return c.p;const p=kl(s,t,1000);HXK[k]={t:Date.now(),p};p.catch(()=>{delete HXK[k];});return p;};
async function hxFill(o){const c=HXC[o.id]=HXC[o.id]||{};if(c.busy)return;const now=Date.now();if(c.live&&c.ent&&now-(c.t||0)<30e3)return;c.busy=true;
  const put=(k,h)=>{c[k]=h;const el=$((k==='live'?'hxl-':'hxe-')+o.id);if(el)el.innerHTML=h;};
  try{if(o.m==='a'){put('live','<div class="hx-t">📡 Ahora en el mercado</div><div class="mut">Para acciones el análisis en vivo todavía no está disponible: mirá el gráfico y el termómetro.</div>');put('ent','<div class="mut">El semáforo de entrada es de cripto (velas de 4 h de Binance).</div>');return;}
    /* 1) datos en tiempo real (los de PILOTEAR) */
    try{const D=await pilData(o.sym),px=tickers[o.sym]?.c||D.c1,trend=a=>a.why.filter(x=>!/^Semáforo/.test(x)).map(x=>`<li>${esc(x)}</li>`).join('');
      if(o.state==='open'&&!o.lite&&px){const a=pilAnalyze({sym:o.sym,dir:o.dir,entry:px,lev:10,margin:100,t:now},D,px),A=hxAdvice(o,D,px);
        put('live',`<div class="hx-t ${A.cls}">${esc(A.title)}</div><div>${esc(A.txt)}</div><ul class="hx-w">${trend(a)}</ul>`);}
      else{const a=pilAnalyze({sym:o.sym,dir:o.dir,entry:px,lev:10,margin:100,t:now},D,px);
        put('live',`<div class="hx-t">📡 Ahora en el mercado${o.state==='open'?'':' · la señal ya terminó'}</div><div class="mut">${o.sym.replace('USDT','')} a ${fp(px)}. Así está para un ${o.dir>0?'LONG':'SHORT'}:</div><ul class="hx-w">${trend(a)}</ul>`);}}
    catch(e){put('live','<div class="mut">No se pudieron leer los datos en vivo de este activo.</div>');}
    /* 2) ¿fue una buena entrada? con las velas de 4 h que había al momento de la señal */
    try{const [h4,b4]=await Promise.all([hxKl(o.sym,'4h'),hxKl('BTCUSDT','4h')]),c4=h4.filter(b=>b.t+144e5<=o.t),cb=b4.filter(b=>b.t+144e5<=o.t);
      if(c4.length<60){put('ent','<div class="hx-sem">⚪ Sin datos de esa fecha</div><div class="hx-f">La señal es más vieja que las velas de 4 h que se pueden revisar (unos 5 meses).</div>');}
      else{const q=hxQ4(c4.slice(-260));q.btc=cb.length>60?(()=>{const bc=cb.slice(-120).map(b=>b.close),be=emaArr(bc,50);return bc.at(-1)>be.at(-1)?1:-1;})():0;const S=pilSemaforo({q4:q},o.dir);
        const lab=S.k>=5?'🟢 Buena entrada':S.k>=3?'🟡 Entrada media':'🔴 Entrada floja';
        put('ent',`<div class="hx-sem">${lab} · ${S.k}/5</div><div class="hx-f">${S.lab.replace(/^\S+\s/,'')}<br>${S.txt.split(' · ').slice(2).join(' · ')}</div>`);}}
    catch(e){put('ent','<div class="mut">No se pudo revisar la entrada.</div>');}
    c.t=Date.now();}finally{c.busy=false;}}
setInterval(()=>{try{if(!$('histList')||!HOPEN.size)return;for(const id of HOPEN){const el=$('hxl-'+id);if(!el)continue;const o=ledOps(mode).find(x=>String(x.id)===String(id));if(o&&o.state==='open'){HXC[id]&&(HXC[id].t=0);hxFill(o);}}}catch(e){}},30e3);
$('resStats').addEventListener('toggle',e=>{if(e.target.classList&&e.target.classList.contains('ver'))VERBOX=e.target.open;if(e.target.classList&&e.target.classList.contains('vcal'))VCOPEN=e.target.open;},true);
$('resStats').onclick=e=>{if(e.target.closest('[data-vback]')){VERSEL=null;renderRes(true);$('histBox').scrollIntoView({block:'start'});return;}
  const vo=e.target.closest('[data-vop]');if(vo){const k=vo.dataset.vop;if(VEROPS.has(k))VEROPS.delete(k);else VEROPS.add(k);renderRes(true);return;}
  const vg=e.target.closest('.ver-det [data-go]');if(vg){const g=vg.dataset;if(g.m&&g.m!==mode)applyMode(g.m);if(g.tf&&TF_MODE[mode].includes(g.tf)&&tf!==g.tf){tf=g.tf;try{tfMark();}catch(_){}}select(g.go);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});return;}
  const vr=e.target.closest('[data-ver]');if(vr&&!e.target.closest('summary')){VERSEL=vr.dataset.ver;VEROPS.clear();renderRes(true);$('histBox').scrollIntoView({block:'start'});return;}const lv=e.target.closest('[data-lv]');if(lv){LIVEV=lv.dataset.lv;try{localStorage.setItem('cv_livev',LIVEV)}catch(_){}renderRes(true);return;}const sr=e.target.closest('[data-src]');if(sr){HSRC=sr.dataset.src;try{localStorage.setItem('cv_hsrc',HSRC)}catch(_){}LEDP=HSRC==='sim'?365:30;renderRes(true);return;}
  const sb=e.target.closest('[data-sub]');if(sb){HSUB=sb.dataset.sub;try{localStorage.setItem('cv_hsub',HSUB)}catch(_){}renderRes(true);return;}
  const p=e.target.closest('[data-p]');if(p){LEDP=+p.dataset.p;renderRes(true);return;}const x=e.target.closest('[data-x]');if(x)ledExport(x.dataset.x);};
$('sigBell').onclick=()=>{drawer(true);setTimeout(()=>{const n=$('drwNtf');if(n)n.closest('section').scrollIntoView({block:'start'});},280);};
/* ---------- controles de las zonas de liquidación, debajo de los indicadores ---------- */
(function(){const lo=document.querySelector('.lopts');if(!lo)return;const row=document.createElement('div');row.className='liq-row';row.id='liqOptsRow';
  row.innerHTML='<span>Zonas de liquidación:</span>';row.appendChild(lo);$('inds').after(row);row.hidden=!active.has('liq')||!MODES[mode].inds.length;})();
/* ---------- celular: Señales y Pilotear se abren como pantallas desde el menú inferior ---------- */
const isMob=()=>matchMedia('(max-width:800px)').matches;
function setView(v){document.body.dataset.v=v;if(v==='cic'){try{pasLoad();}catch(e){}try{usdLoad();}catch(e){}if(CMC_PEND)setTimeout(()=>{try{cmcDraw();}catch(e){}},0);}if(v==='sig'&&SIG_PEND)setTimeout(()=>{try{renderSignals();}catch(e){}},0);if(v!=='main')window.scrollTo(0,0);document.querySelectorAll('#mnav [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===v));}
document.body.dataset.v='main';
(function(){const hook=(id,v)=>{const el=$(id);if(!el)return;const orig=el.scrollIntoView.bind(el);
    el.scrollIntoView=o=>{if(!isMob()){orig(o);return;}if(v==='main'){if(document.body.dataset.v!=='main'){setView('main');setTimeout(()=>orig(o),40);}else orig(o);}else setView(v);};};
  hook('chartWrap','main');hook('sigBox','sig');hook('pilBox','pil');})();
renderRes();

/* ---------- 🌱 ACUMULACIÓN (largo plazo) ----------
   Investigación (octubre 2026, herramientas/investigacion-acumular.js): comprar "muy abajo" funcionó en BTC, ETH y los índices de EE. UU.
   en el 100 % (o casi) de los casos a 2 años, pero en el resto de las cripto (incluidas las que se hundieron) solo el 45 % y en acciones
   sueltas varias nunca volvieron. Por eso solo están estos 6. Datos: velas semanales (Binance para cripto; Yahoo para índices, en la rama intradia). */
const ACU=[['BTCUSDT','Bitcoin','c'],['ETHUSDT','Ethereum','c'],['SPY','S&P 500 (SPY)','a'],['QQQ','Nasdaq 100 (QQQ)','a'],['DIA','Dow Jones (DIA)','a'],['IWM','Russell 2000 (IWM)','a']];
/* histórico de cada regla: [veces, resultado mediano a 2 años %, % de compras positivas a 2 años, cuánto más cayó después en el peor caso %] */
const ACU_H={BTCUSDT:{s:[15,307,100,-29],d:[45,291,98,-52],r:[5,216,100,-32]},ETHUSDT:{s:[22,162,100,-37],d:[68,150,93,-74],r:[3,194,100,-23]},
  SPY:{s:[26,37,100,-41],r:[5,103,100,-34]},QQQ:{s:[12,77,100,-32],r:[5,58,100,-29]},DIA:{s:[19,36,100,-37],r:[4,75,100,-30]},IWM:{s:[30,40,100,-46],r:[9,62,100,-39]}};
let ACUD={},ACUT=0,ACUST={};try{ACUST=JSON.parse(localStorage.getItem('cv_acum')||'{}')||{};}catch(e){}
function acuCalc(c,h,p,cr){if(!c||c.length<210)return null;const done=c.slice(0,-1),sma=done.slice(-200).reduce((a,v)=>a+v,0)/200,ath=Math.max(...h,p);
  let g=0,l=0;for(let i=1;i<done.length;i++){const d=done[i]-done[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=14){g+=u/14;l+=w/14;}else{g=(g*13+u)/14;l=(l*13+w)/14;}}
  const rsi=l?100-100/(1+g/l):100,dd=p/ath-1,dist=p/sma-1,why=[];
  if(dist<0)why.push('bajo la media de 200 semanas');if(rsi<30)why.push(`RSI semanal ${rsi.toFixed(0)}`);if(cr&&dd<=-.5)why.push(`${(dd*100).toFixed(0)} % desde el máximo`);
  const z=why.length?'g':dist<.1||rsi<40||(cr&&dd<=-.35)?'y':'w';return {p,sma,ath,rsi,dd,dist,z,why};}
async function acuLoad(){try{const out={};
  await Promise.all(ACU.filter(a=>a[2]==='c').map(async([s])=>{try{const w=await getJ(`${KLU(s)}?symbol=${s}&interval=1w&limit=1000`);out[s]={c:w.map(k=>+k[4]),h:w.map(k=>+k[2])};}catch(e){}}));
  try{const r=await fetch(INTRA_URL+'acum.json?t='+Math.floor(Date.now()/36e5));if(r.ok){const j=await r.json();for(const s in j.d||{})out[s]={c:j.d[s].c,h:j.d[s].h};}}catch(e){}
  ACUD=out;ACUT=Date.now();acuRender(true);}catch(e){}}
function acuRender(check){const el=$('acuList');if(!el)return;const f=v=>(v>=0?'+':'−')+Math.abs(v*100).toFixed(1).replace('.',',')+' %',ch=[];
  const cards=ACU.map(([s,nm,k])=>{const D=ACUD[s];if(!D)return `<div class="acu-c"><div class="acu-h"><b>${nm}</b></div><div class="mut">Sin datos todavía.</div></div>`;
    const live=k==='c'?tickers[s]&&tickers[s].c:STK&&STK[s]&&STK[s].c,p=live||D.c[D.c.length-1],A=acuCalc(D.c,D.h,p,k==='c');if(!A)return '';
    if(check&&ACUST[s]&&ACUST[s]!==A.z&&A.z==='g')ch.push([nm,A,s,k]);ACUST[s]=A.z;
    const H=ACU_H[s]||{},hi=(H.s&&A.dist<0?['bajo la media de 200 semanas',H.s]:H.r&&A.rsi<30?['con RSI semanal bajo 30',H.r]:H.d&&A.dd<=-.5?['con caída de 50 % o más',H.d]:H.s?['bajo la media de 200 semanas',H.s]:null);
    const lab={g:'🟢 Zona de acumulación',y:'🟡 Acercándose',w:'⚪ Precio normal'}[A.z];
    const W=A.why.join(' · '),txt=A.z==='g'?`${W.charAt(0).toUpperCase()+W.slice(1)}. Comprá de a partes (por ejemplo una vez por semana) mientras siga en verde, sin apalancamiento.`:A.z==='y'?`Cerca de la zona: la media de 200 semanas está en ${fp(A.sma)} (${f(A.sma/p-1)} desde acá). Preparate.`:`Esperar: la media de 200 semanas está en ${fp(A.sma)} (${f(A.sma/p-1)} desde acá).`;
    return `<div class="acu-c ${A.z}"><div class="acu-h"><b>${nm}</b><span class="px">${fp(p)}</span></div><div class="acu-z ${A.z}">${lab}</div>
      <div class="acu-m"><div>Desde el máximo<b class="${A.dd<-.3?'dn':''}">${f(A.dd)}</b></div><div>vs media 200 s.<b class="${A.dist<0?'up':''}">${f(A.dist)}</b></div><div>RSI semanal<b>${A.rsi.toFixed(0)}</b></div></div>
      <div class="acu-t">${esc(txt)}</div>${hi?`<div class="acu-hi">Histórico: ${hi[1][0]} veces ${hi[0]} → a 2 años ${hi[1][1]>=0?'+':''}${hi[1][1]} % (mediana), ${hi[1][2]} % de las compras en positivo; antes de subir llegó a caer hasta ${Math.abs(hi[1][3])} % más.</div>`:''}
      <button type="button" class="acu-go" data-acu="${s}" data-k="${k}">Ver en el gráfico</button></div>`;}).join('');
  el.innerHTML=cards;const ng=ACU.filter(([s])=>ACUST[s]==='g').length;$('acuSub').textContent=ng?`· ${ng} en zona de acumulación`:'· ninguno en zona de acumulación ahora';
  try{localStorage.setItem('cv_acum',JSON.stringify(ACUST));}catch(e){}
  for(const [nm,A,s,k] of ch)try{if(typeof notify==='function')notify(`🟢 ACUMULACIÓN · ${nm}`,`Entró en zona de acumulación a largo plazo (${A.why.join(' · ')}). Comprá de a partes y sin apalancamiento.`,'acu-'+s,{sym:s,m:k==='c'?'medio':'a'});}catch(e){}}
$('acuList').onclick=e=>{const b=e.target.closest('[data-acu]');if(!b)return;const s=b.dataset.acu,k=b.dataset.k;if(k==='a'&&mode!=='a')applyMode('a');else if(k==='c'&&mode==='a')applyMode('medio');
  if(TF_MODE[mode].includes('1w')&&tf!=='1w'){tf='1w';renderTfs();}select(s);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});};
setTimeout(acuLoad,3000);setInterval(()=>{if(Date.now()-ACUT>30*6e4)acuLoad();else if(seen('acuBox'))acuRender(false);},60e3);

/* ---------- 🔄 CICLO · halving (octubre 2026, EN PRUEBA) ----------
   Investigación (herramientas/investigacion-ciclo.js, 25 monedas 2017-2026, 4 rondas): lo único que llegó a ≥ 90 % ganadas en el aprendizaje (2017-2022)
   y en la prueba (2023-2026) sin ninguna liquidación fue: solo BTC y ETH · × 3 · LONG en subida y acumulación, SHORT en caída · entrada con el RSI diario
   bajo 35 / sobre 65 · sin entradas en los últimos 90 días de la fase · sumar 100 USD cada vez que la pérdida llega al 50 % del margen total (hasta 30) ·
   salir al +150 % del margen total · cerrar si la fase cambia. 23 operaciones, 23 ganadas, +1.085 USD por operación, peor +145 USD.
   Con × 5 o × 10, con otras monedas o sin el resguardo de la fase hubo liquidaciones de toda la reserva. */
const CIC={lev:3,m0:200,add:100,cap:30,tp:1.5,last:90,L:35,S:65,fee:.0005,fund:.0001/(8*36e5),syms:[['BTCUSDT','Bitcoin'],['ETHUSDT','Ethereum']]};
const CIC_HALV=['2012-11-28','2016-07-09','2020-05-11','2024-04-20','2028-04-15'].map(d=>Date.parse(d));
const CIC_BT=[["BTC","2018-04-25",-1,"cai",300,0,210],["BTC","2019-09-25",1,"acu",4800,30,218],["BTC","2020-09-04",1,"sub",300,0,63],["BTC","2021-04-24",1,"sub",3150,19,136],["BTC","2021-11-09",-1,"cai",300,0,182],["BTC","2022-11-10",1,"acu",300,0,98],["BTC","2023-03-10",1,"acu",300,0,35],["BTC","2023-08-18",1,"acu",300,0,108],["BTC","2024-05-02",1,"sub",450,1,194],["BTC","2025-02-25",1,"sub",332,1,224],["BTC","2025-10-07",-1,"cai",145,0,365],["ETH","2018-04-21",-1,"cai",1200,6,110],["ETH","2019-01-30",1,"acu",300,0,25],["ETH","2019-07-15",1,"acu",4800,30,207],["ETH","2021-05-24",1,"sub",450,1,76],["ETH","2021-10-30",-1,"cai",300,0,194],["ETH","2022-07-19",-1,"cai",179,3,101],["ETH","2022-11-10",1,"acu",300,0,84],["ETH","2023-03-10",1,"acu",300,0,271],["ETH","2024-07-05",1,"sub",1050,5,153],["ETH","2025-02-05",1,"sub",4800,30,95],["ETH","2025-06-23",1,"sub",300,0,24],["ETH","2026-01-07",-1,"cai",300,0,150]];
function cicFase(t){let k=0;for(let i=0;i<CIC_HALV.length;i++)if(CIC_HALV[i]<=t)k=i;const h=CIC_HALV[k],D=864e5,d=(t-h)/D;
  return d<535?{f:'subida',nm:'Subida',dir:1,ini:h,fin:h+535*D,h}:d<900?{f:'caida',nm:'Caída',dir:-1,ini:h+535*D,fin:h+900*D,h}:{f:'acumulacion',nm:'Acumulación',dir:1,ini:h+900*D,fin:CIC_HALV[k+1]||h+1440*D,h};}
/* 😨 índice de miedo y codicia (lo guarda el bot 24 h desde alternative.me, con historia desde 2018) y qué hizo BTC después según el estudio diario */
var FYG=null;async function fygLoad(){try{const j=await getJ('https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/fyg.json?t='+Math.floor(Date.now()/36e5));if(j&&j.actual){FYG=j;try{cicRender();}catch(_){}}}catch(e){}}
function fygHTML(){if(!FYG||!FYG.actual)return '';const v=FYG.actual.v,nm=v<25?'miedo extremo':v<45?'miedo':v<=55?'neutral':v<=75?'codicia':'codicia extrema',col=v<25?'#ff1744':v<45?'#ff9100':v<=55?'#9aa0ad':v<=75?'#66bb6a':'#00e676',g=(typeof IAM!=='undefined'&&IAM&&IAM.fyg&&IAM.fyg.grupos||[]).find(x=>v>=x.desde&&v<=x.hasta);
  return `<div class="fyg"><span class="fyg-v" style="--fc:${col}">${v}</span><div><b>Miedo y codicia: ${nm}</b><div class="mut">${g&&g.d90&&g.d90.n?`Desde 2018, con este nivel BTC estaba a 90 días ${g.d90.mediana>=0?'+':''}${String(g.d90.mediana).replace('.',',')} % (mediana) y en positivo el ${String(g.d90.positivas).replace('.',',')} % de las veces · a 30 días ${g.d30.mediana>=0?'+':''}${String(g.d30.mediana).replace('.',',')} %.`:'El miedo extremo suele aparecer cerca de los pisos y la codicia extrema cerca de los máximos.'}</div></div></div>`;}
setTimeout(fygLoad,4500);setInterval(fygLoad,3*36e5);
/* las operaciones son las del bot 24 h (datos/ciclo.json): entra, suma y sale solo, aunque la página esté cerrada */
var CICOPS=[],CICBOT=null;const CIC_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/ciclo.json';
/* intensidad del ciclo: −1 = rojo intenso (recién empezó la caída) … 0 = neutro … +1 = verde intenso (recién tocó el piso) */
function cicMeter(t){const D=864e5;let k=0;for(let i=0;i<CIC_HALV.length;i++)if(CIC_HALV[i]<=t)k=i;const h=CIC_HALV[k],d=(t-h)/D;
  if(d>=535&&d<900){const a=h+535*D,b=h+900*D;return {v:-(1-(t-a)/(b-a)),from:a,to:b,next:b};}
  const P=d<535?(CIC_HALV[k-1]||h-1440*D)+900*D:h+900*D,T=d<535?h+535*D:(CIC_HALV[k+1]||h+1440*D)+535*D;return {v:1-(t-P)/(T-P),from:P,to:T,next:T};}
const cicCol=v=>{const g=[58,63,74],c=v>=0?[0,230,118]:[255,23,68],x=Math.min(1,Math.abs(v));return `rgb(${g.map((q,i)=>Math.round(q+(c[i]-q)*x)).join(',')})`;};
function cicMeterHTML(M,fd){const v=Math.max(-1,Math.min(1,M.v)),col=cicCol(v),R=88,cx=110,cy=104,seg=[];
  const P=w=>{const f=Math.PI*(1+w)/2;return [cx+R*Math.cos(f),cy-R*Math.sin(f)];};
  for(let i=0;i<40;i++){const v0=1-i/20,v1=1-(i+1)/20,[x0,y0]=P(v0),[x1,y1]=P(v1);seg.push(`<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${cicCol((v0+v1)/2)}" stroke-width="16" fill="none"/>`);}
  const st=v<=-.66?['🔴 ACUMULACIÓN DE SHORT','Empezó la caída del ciclo: es el momento de abrir y sumar SHORT.']:v<=-.33?['🟥 AGUANTAR SHORT','La caída sigue: mantener los SHORT y dejar correr la ganancia.']:v<0?['🩷 TOMAR GANANCIA DE SHORT','Se acerca el piso del ciclo: cerrar los SHORT de a partes, no abrir nuevos.']
    :v>=.66?['🟢 ACUMULACIÓN DE LONG','Piso del ciclo: es el momento de abrir y sumar LONG.']:v>=.33?['🟩 AGUANTAR LONG','La subida avanza: mantener los LONG y dejar correr la ganancia.']:['🍏 TOMAR GANANCIA DE LONG','Se acerca el máximo del ciclo: cerrar los LONG de a partes, no abrir nuevos.'];
  const hot=Math.abs(v)>=.66,days=Math.max(0,Math.round((M.next-Date.now())/864e5));
  return `<div class="cic-m"><svg viewBox="0 0 220 122" class="cic-g${hot?' hot':''}" style="--cc:${col}" role="img" aria-label="Medidor del ciclo: ${st[0]}">${seg.join('')}
      <text x="18" y="120" class="cic-gl" fill="#00e676">LONG</text><text x="202" y="120" text-anchor="end" class="cic-gl" fill="#ff1744">SHORT</text>
      <g transform="rotate(${(-v*90).toFixed(1)} ${cx} ${cy})"><g><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy-R+4}" stroke="${col}" stroke-width="4" stroke-linecap="round"/></g></g><circle cx="${cx}" cy="${cy}" r="8" fill="${col}"/></svg>
    <div class="cic-mt" style="--cc:${col}"><div class="cic-mh">${st[0]}</div><div>${st[1]}</div><div class="mut">Intensidad ${Math.round(Math.abs(v)*100)} % · pasa a ${v<0?'<b style="color:#00e676">verde intenso</b> (piso)':'<b style="color:#ff1744">rojo intenso</b> (máximo)'} ≈ ${fd(M.next)}, en ${days} días.</div></div></div>`;}
/* diciembre 2026 · CICLOS DEL HALVING: en cada ciclo (de un halving al siguiente), la peor caída (máximo → mínimo posterior) y la mayor suba (mínimo → máximo posterior).
   Datos diarios de BTC en USD: Coin Metrics (cierres) hasta septiembre de 2014 y Yahoo (máximos y mínimos del día) desde ahí; herramientas/investigacion-halvings.js.
   El ciclo actual (desde el halving del 20/4/2024) se recalcula en vivo con las velas diarias de Binance. */
const HVTAB=[{"h":"2010-07-18","fin":"2012-11-28","caida":{"pct":-92.7,"de":"2011-06-08","dp":29.0299,"a":"2011-11-18","ap":2.10507,"dias":163},"suba":{"pct":57339,"de":"2010-07-25","dp":0.0505406,"a":"2011-06-08","ap":29.0299,"dias":318}},{"h":"2012-11-28","fin":"2016-07-09","caida":{"pct":-84.9,"de":"2013-12-04","dp":1134.93,"a":"2015-01-14","ap":171.51,"dias":406},"suba":{"pct":9103,"de":"2012-11-28","dp":12.3317,"a":"2013-12-04","ap":1134.93,"dias":371}},{"h":"2016-07-09","fin":"2020-05-11","caida":{"pct":-84.1,"de":"2017-12-17","dp":20089.0,"a":"2018-12-15","ap":3191.3,"dias":363},"suba":{"pct":3681,"de":"2016-08-02","dp":531.334,"a":"2017-12-17","ap":20089.0,"dias":502}},{"h":"2020-05-11","fin":"2024-04-20","caida":{"pct":-77.3,"de":"2021-11-10","dp":68789.6,"a":"2022-11-21","ap":15599.0,"dias":376},"suba":{"pct":781,"de":"2020-05-11","dp":8374.32,"a":"2024-03-14","ap":73750.1,"dias":1403}}];
var HVNOW=null;
async function hvTabLoad(){try{const B=await kl('BTCUSDT','1d',1000),a=Date.parse('2024-04-20T00:00:00Z'),L=B.filter(b=>b.t>=a);if(L.length<30)return;let mx=null,dd={pct:0},mn=null,ru={pct:0};
  for(const b of L){if(!mx||b.high>mx.p)mx={t:b.t,p:b.high};const v=(b.low/mx.p-1)*100;if(v<dd.pct)dd={pct:v,de:mx.t,dp:mx.p,a:b.t,ap:b.low};if(!mn||b.low<mn.p)mn={t:b.t,p:b.low};const u=(b.high/mn.p-1)*100;if(u>ru.pct)ru={pct:u,de:mn.t,dp:mn.p,a:b.t,ap:b.high};}
  HVNOW={h:'2024-04-20',fin:'2028-04-15',caida:dd,suba:ru,ult:L[L.length-1].close,vivo:1};hvTabRender();}catch(e){}}
function hvTabRender(){const el=$('cicHalv');if(!el)return;const M=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],fm=t=>{const d=new Date(typeof t==='number'?t:t+'T12:00:00Z');return M[d.getUTCMonth()]+' '+d.getUTCFullYear();},y=t=>new Date(t+'T12:00:00Z').getUTCFullYear();
  const px=v=>v<1?'$'+v.toLocaleString('es-AR',{maximumFractionDigits:2}):v<100?'$'+v.toLocaleString('es-AR',{maximumFractionDigits:1}):'$'+Math.round(v).toLocaleString('es-AR'),pc=v=>(v>=0?'+':'−')+Math.abs(Math.round(v)).toLocaleString('es-AR')+' %',dias=(a,b)=>Math.round(((typeof b==='number'?b:Date.parse(b+'T12:00:00Z'))-(typeof a==='number'?a:Date.parse(a+'T12:00:00Z')))/864e5);
  const L=HVTAB.concat([HVNOW||Object.assign({},HVTAB_NOW0)]),maxU=Math.log10(1+Math.max(...L.map(o=>o.suba.pct))/100);
  const row=(o,i)=>{const C=o.caida,S=o.suba,cur=i===L.length-1,pre=i===0;return `<div class="hv-c${cur?' cur':''}"><div class="hv-t"><b>${pre?'Antes del 1.er halving':y(o.h)+' → '+y(o.fin)}</b>${cur?'<span class="hv-tag">EN CURSO</span>':''}<small class="mut">${pre?'desde jul 2010 hasta el halving de nov 2012':'halving '+fm(o.h)+(cur?' · próximo ~'+fm(o.fin):' → '+fm(o.fin))}</small></div>
    <div class="hv-r"><div><span class="mut">📉 Peor caída</span><small>${fm(C.de)} → ${fm(C.a)} · ${dias(C.de,C.a)} días</small><small>${px(C.dp)} → ${px(C.ap)}</small></div><b class="dn">${pc(C.pct)}</b></div><div class="hv-b"><i class="r" style="width:${Math.min(100,-C.pct)}%"></i></div>
    <div class="hv-r"><div><span class="mut">📈 Mayor suba</span><small>${fm(S.de)} → ${fm(S.a)} · ${dias(S.de,S.a)} días</small><small>${px(S.dp)} → ${px(S.ap)}</small></div><b class="up">${pc(S.pct)}</b></div><div class="hv-b"><i class="g" style="width:${(Math.log10(1+S.pct/100)/maxU*100).toFixed(1)}%"></i></div></div>`;};
  el.innerHTML=`<div class="hv-h">₿ Ciclos del halving: peor caída y mayor suba</div>${L.map(row).join('')}
    <div class="hv-n"><b>¿Qué dicen estos números?</b> Cada ciclo cae un poco menos (−93 %, −85 %, −84 %, −77 % y ${pc(L[L.length-1].caida.pct)} en el actual) y sube mucho menos (+57.339 %, +9.103 %, +3.681 %, +781 % y ${pc(L[L.length-1].suba.pct)}). La caída actual está dentro de los rangos de los ciclos anteriores. <span class="mut">Ojo: son solo 4 ciclos completos; que haya pasado así no garantiza que se repita. Las barras de suba van en escala logarítmica.</span></div>
    <div class="mut" style="font-size:10.5px;margin-top:4px">Precios diarios en USD: cierres de Coin Metrics hasta sep 2014, máximos y mínimos de Yahoo desde ahí y de Binance en el ciclo actual${HVNOW?' (en vivo)':''}.</div>`;}
const HVTAB_NOW0={"h":"2024-04-20","fin":"2028-04-15","caida":{"pct":-67.6,"de":"2025-10-06","dp":126198,"a":"2026-12-05","ap":40863.9,"dias":425},"suba":{"pct":157,"de":"2024-08-05","dp":49121.2,"a":"2025-10-06","ap":126198,"dias":427}};
setTimeout(()=>{try{hvTabRender();}catch(_){}},1200);setTimeout(()=>{hvTabLoad();},4000);setInterval(()=>{if(seen('cicBox'))hvTabLoad();},30*6e4);
/* noviembre 2026 · GRÁFICO DEL CICLO como CoinMarketCap: línea verde por encima del precio de inicio del período y roja por debajo,
   con su sombra, el precio de inicio punteado, y períodos 1h · 24h · 7d · 30d · 90d · 1a · Todo. Tocá o arrastrá para ver el precio de cada momento. */
var CMC={s:'BTCUSDT',r:'90d',d:{},hov:null,ok:0};
const CMC_R={'1h':['1m',60],'24h':['15m',96],'7d':['1h',168],'30d':['4h',180],'90d':['4h',540],'1a':['1d',365],'Todo':['1w',1000]};
function cmcInit(){const el=$('cicChart');if(!el||CMC.ok)return;CMC.ok=1;
  el.innerHTML=`<div class="cmc-h"><div><div class="cmc-n" id="cmcN"></div><div class="cmc-p" id="cmcP">—</div><div class="mut cmc-t" id="cmcT"></div></div><span class="cmc-ch" id="cmcCh">—</span></div>
    <div class="cmc-s">${[['BTCUSDT','Bitcoin'],['ETHUSDT','Ethereum']].map(([k,n])=>`<button type="button" data-cmcs="${k}">${n}</button>`).join('')}</div>
    <div class="cmc-r">${Object.keys(CMC_R).map(k=>`<button type="button" data-cmcr="${k}">${k}</button>`).join('')}</div><div class="cmc-w"><canvas id="cmcC"></canvas></div>`;
  el.onclick=e=>{const a=e.target.closest('[data-cmcs]'),b=e.target.closest('[data-cmcr]');if(a){CMC.s=a.dataset.cmcs;cmcLoad();}if(b){CMC.r=b.dataset.cmcr;cmcLoad();}};
  const cv=$('cmcC'),mv=e=>{const r=cv.getBoundingClientRect();CMC.hov=(e.touches?e.touches[0].clientX:e.clientX)-r.left;cmcDraw();},out=()=>{CMC.hov=null;cmcDraw();};
  cv.addEventListener('pointermove',mv);cv.addEventListener('pointerdown',mv);cv.addEventListener('pointerleave',out);cv.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')out();});
  window.addEventListener('resize',()=>cmcDraw());cmcLoad();setInterval(()=>{if(seen('cicBox'))cmcLoad();},6e4);}
async function cmcLoad(){const k=CMC.s+CMC.r,[iv,n]=CMC_R[CMC.r],c=CMC.d[k];cmcDraw();if(c&&Date.now()-c.t<5e4)return;
  try{const b=await kl(CMC.s,iv,n);if(b&&b.length)CMC.d[k]={t:Date.now(),b};}catch(e){}cmcDraw();}
var CMC_PEND=false;function cmcDraw(){const cv=$('cmcC');if(!cv)return;if(vistaOculta('cic')){CMC_PEND=true;return;}CMC_PEND=false;document.querySelectorAll('[data-cmcs]').forEach(x=>x.classList.toggle('on',x.dataset.cmcs===CMC.s));document.querySelectorAll('[data-cmcr]').forEach(x=>x.classList.toggle('on',x.dataset.cmcr===CMC.r));
  $('cmcN').innerHTML=`${CMC.s==='BTCUSDT'?'Bitcoin':'Ethereum'} <span class="cmc-k">${CMC.s.replace('USDT','')}</span>`;
  const W=cv.parentElement.clientWidth||340,H=230,dpr=devicePixelRatio||1;cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';const x=cv.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);
  const D=CMC.d[CMC.s+CMC.r];if(!D){x.fillStyle='#9aa0ad';x.font='12px system-ui';x.fillText('Cargando…',10,20);return;}
  const P=D.b.map(b=>[b.t,b.close]),live=tickers[CMC.s]&&tickers[CMC.s].c;if(live)P.push([Date.now(),live]);const base=D.b[0].open||P[0][1];
  let lo=Math.min(base,...P.map(p=>p[1])),hi=Math.max(base,...P.map(p=>p[1]));const pad=(hi-lo)*.08||hi*.01;lo-=pad;hi+=pad;
  const L=6,Rr=66,T=8,B=22,pw=W-L-Rr,ph=H-T-B,t0=P[0][0],t1=P[P.length-1][0],X=t=>L+(t1>t0?(t-t0)/(t1-t0):0)*pw,Y=v=>T+(hi-v)/(hi-lo)*ph,yb=Y(base);
  /* grilla y precios a la derecha */
  const st=(()=>{const r=(hi-lo)/4,m=Math.pow(10,Math.floor(Math.log10(r))),k=[1,2,2.5,5,10].find(k=>k*m>=r)*m;return k;})();x.font='11px system-ui,sans-serif';x.textBaseline='middle';
  for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st){const y=Y(v);x.strokeStyle='rgba(255,255,255,.07)';x.lineWidth=1;x.beginPath();x.moveTo(L,y);x.lineTo(L+pw,y);x.stroke();x.fillStyle='#8a8f9c';x.textAlign='left';x.fillText(fmtN(v,v>=1000?0:dec(v)),L+pw+6,y);}
  const path=()=>{x.beginPath();P.forEach(([t,v],i)=>i?x.lineTo(X(t),Y(v)):x.moveTo(X(t),Y(v)));};
  for(const up of [1,0]){x.save();x.beginPath();up?x.rect(L,0,pw,yb):x.rect(L,yb,pw,H);x.clip();
    const g=x.createLinearGradient(0,up?T:yb,0,up?yb:T+ph);g.addColorStop(up?0:1,up?'rgba(22,199,132,.28)':'rgba(234,57,67,.28)');g.addColorStop(up?1:0,'rgba(0,0,0,0)');
    path();x.lineTo(X(t1),yb);x.lineTo(X(t0),yb);x.closePath();x.fillStyle=g;x.fill();path();x.strokeStyle=up?'#16c784':'#ea3943';x.lineWidth=1.6;x.lineJoin='round';x.stroke();x.restore();}
  x.setLineDash([2,3]);x.strokeStyle='rgba(255,255,255,.35)';x.beginPath();x.moveTo(L,yb);x.lineTo(L+pw,yb);x.stroke();x.setLineDash([]);
  const bt=fp(base,CMC.s),bw=x.measureText(bt).width+14;x.fillStyle='rgba(60,64,78,.95)';x.beginPath();x.roundRect?x.roundRect(L+4,yb-10,bw,20,10):x.rect(L+4,yb-10,bw,20);x.fill();x.fillStyle='#e6e8ee';x.textAlign='left';x.fillText(bt,L+11,yb);
  /* fechas abajo */
  const sh=CMC.r==='1h'||CMC.r==='24h',fmt=t=>{const d=new Date(t);return sh?d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}):CMC.r==='1a'||CMC.r==='Todo'?d.toLocaleDateString('es-ES',{month:'2-digit',year:'2-digit'}):d.getDate()+'/'+(d.getMonth()+1);};
  x.fillStyle='#8a8f9c';x.textAlign='center';x.textBaseline='alphabetic';const nl=W<380?4:6;for(let k=1;k<=nl;k++){const t=t0+(t1-t0)*k/(nl+1);x.fillText(fmt(t),X(t),H-6);}
  /* precio y cambio (o el del punto tocado) */
  let i=P.length-1;if(CMC.hov!=null){const tt=t0+(Math.max(L,Math.min(L+pw,CMC.hov))-L)/pw*(t1-t0);let bd=1e18;P.forEach(([t],k)=>{const d=Math.abs(t-tt);if(d<bd){bd=d;i=k;}});
    const px=X(P[i][0]),py=Y(P[i][1]);x.strokeStyle='rgba(255,255,255,.35)';x.beginPath();x.moveTo(px,T);x.lineTo(px,T+ph);x.stroke();x.fillStyle=P[i][1]>=base?'#16c784':'#ea3943';x.beginPath();x.arc(px,py,4,0,7);x.fill();}
  const v=P[i][1],ch=(v/base-1)*100,upc=ch>=0;$('cmcP').textContent='$'+fp(v,CMC.s);$('cmcP').className='cmc-p '+(upc?'up':'dn');
  $('cmcCh').textContent=(upc?'▲ ':'▼ ')+Math.abs(ch).toFixed(2)+'%';$('cmcCh').className='cmc-ch '+(upc?'g':'r');
  $('cmcT').textContent=CMC.hov!=null?new Date(P[i][0]).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):`cambio en ${CMC.r==='Todo'?'todo el historial':CMC.r} · desde ${fp(base,CMC.s)}`;}
var CICD={},CICT=0,cicBusy=false;
/* cuentas de la posición (igual que la investigación): pnl, precio de la próxima suma, del objetivo y de liquidación */
const cicPnl=(o,p)=>o.dir*(o.qty*p-o.cost)-o.fees-o.fund;
const cicAddPx=o=>o.dir>0?(o.cost+o.fees+o.fund-.5*o.marg)/o.qty:(o.cost-o.fees-o.fund+.5*o.marg)/o.qty;
const cicTgtPx=o=>o.dir>0?(CIC.tp*o.marg+o.cost+o.fees+o.fund)/(o.qty*(1-CIC.fee)):(o.cost-o.fees-o.fund-CIC.tp*o.marg)/(o.qty*(1+CIC.fee));
const cicLiqPx=o=>o.dir>0?(o.cost+o.fees+o.fund-o.marg)/o.qty:(o.cost-o.fees-o.fund+o.marg)/o.qty;
function cicNotify(o,title,body){try{if(typeof notify==='function'&&typeof NTF!=='undefined'&&NTF.on)notify('🔄 TRADE DEL CICLO · '+title,body,'cic-'+o.id+'-'+o.log.length,{sym:o.sym,tf:'1d',m:'medio'});}catch(e){}}
const cicRsi=c=>{let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=14){g+=u/14;l+=w/14;}else{g=(g*13+u)/14;l=(l*13+w)/14;}}return l?100-100/(1+g/l):100;};
async function cicLoad(){if(cicBusy)return;cicBusy=true;
  try{const now=Date.now();
    try{const j=await getJ(CIC_URL+'?t='+Math.floor(now/6e4));if(j&&Array.isArray(j.ops)){CICBOT=j;CICOPS=j.ops.map(cicMgFix);cicSeen();}}catch(e){}
    for(const [s] of CIC.syms){try{const d=await kl(s,'1d',400),done=d.filter(b=>b.t+864e5<=now);CICD[s]={rsi:CICBOT&&CICBOT.rsi&&CICBOT.rsi[s]!=null?CICBOT.rsi[s]:cicRsi(done.map(b=>b.close)),p:d.length?d[d.length-1].close:null};}catch(e){}}
    CICT=now;}catch(e){}finally{cicBusy=false;cicRender();}}
/* avisos en el navegador con lo que hizo el bot (entrada, sumas, salida) */
function cicSeen(){let M=null;try{M=JSON.parse(localStorage.getItem('cv_cic_seen')||'null');}catch(e){}const first=!M;M=M||{};
  for(const o of CICOPS){const n=(o.log||[]).length,k=M[o.id]||0;if(!first&&n>k)for(const e of o.log.slice(k)){const c=o.sym.replace('USDT','');
      if(e.k==='entrada')cicNotify(o,`${o.dir>0?'▲ LONG':'▼ SHORT'} ${c} en ${fp(e.px)}`,`200 USD × ${CIC.lev} · el bot sumará 100 USD si va en contra.`);
      else if(e.k==='suma')cicNotify(o,`➕ ${c}: suma de 100 USD en ${fp(e.px)}`,`Margen total ${o.marg} USD · entrada promedio ${fp(o.cost/o.qty)}.`);
      else cicNotify(o,`${(o.pnl||0)>=0?'✅':'🛑'} ${c} cerrada: ${fusd2(o.pnl||0)}`,o.state==='win'?'Llegó al objetivo (+150 % del margen total).':o.state==='fase'?'Cambió la fase del ciclo.':'Se usaron todas las sumas.');}
    M[o.id]=n;}
  try{localStorage.setItem('cv_cic_seen',JSON.stringify(M))}catch(e){}}
/* plan de las próximas sumas si el precio sigue en contra (cada una exactamente en su precio de disparo) */
function cicLadder(o,n){const x={...o},out=[];for(let k=0;k<n&&x.adds<CIC.cap;k++){const px=cicAddPx(x),q=CIC.add*CIC.lev/px;x.qty+=q;x.cost+=q*px;x.fees+=q*px*CIC.fee;x.marg+=CIC.add;x.adds++;out.push({k:x.adds,px,marg:x.marg,avg:x.cost/x.qty,tg:cicTgtPx(x)});}return out;}
function cicRender(){const el=$('cicList');if(!el)return;const now=Date.now(),F=cicFase(now),D0=864e5,pc=(v,e)=>{const x=(v/e-1)*100;return (x>=0?'+':'−')+Math.abs(x).toFixed(1).replace('.',',')+' %';},fd=t=>new Date(t).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'});
  /* medidor del ciclo (brújula): rojo intenso en el máximo → se apaga hasta el piso → verde intenso en el piso → se apaga hasta el próximo máximo */
  const late=F.fin-now<CIC.last*D0,M=cicMeter(now),mv=Math.max(-1,Math.min(1,M.v)),mlab=mv<=-.66?'🔴 Acumulación de SHORT':mv<=-.33?'🟥 Aguantar SHORT':mv<0?'🩷 Tomar ganancia de SHORT':mv>=.66?'🟢 Acumulación de LONG':mv>=.33?'🟩 Aguantar LONG':'🍏 Tomar ganancia de LONG';try{cmcInit();}catch(_){}
  $('cicFase').innerHTML=`<details class="cic-md"${window.CICMOPEN?' open':''}><summary>🧭 Medidor del ciclo · <b>${mlab}</b> <span class="mut">(tocá para ver)</span></summary>${cicMeterHTML(M,fd)}</details>`+fygHTML()+`<div class="cic-fl">Trade del ciclo: fase <b>${F.nm.toLowerCase()}</b> → solo <b class="${F.dir>0?'up':'dn'}">${F.dir>0?'LONG':'SHORT'}</b> · termina ${fd(F.fin)}${late?' · <b>últimos 90 días: no abre operaciones nuevas</b>':''}</div>`;
  el.innerHTML=CIC.syms.map(([s,nm])=>{const D=CICD[s]||{},p=(tickers[s]&&tickers[s].c)||D.p,o=CICOPS.find(x=>x.sym===s&&x.state==='open');
    if(o&&p){const u=cicPnl(o,p)-o.qty*p*CIC.fee,avg=o.cost/o.qty,ap=cicAddPx(o),tg=cicTgtPx(o),lad=cicLadder(o,5);
      return `<div class="acu-c cic-c op"><div class="acu-h"><b>${nm}</b><span class="px">${fp(p)}</span></div><div class="acu-z ${o.dir>0?'g':'w'}" style="color:${o.dir>0?'#20b26c':'#ef454a'}">${o.dir>0?'▲ LONG':'▼ SHORT'} abierta · ${fd(o.t)}</div>
        <div class="acu-m"><div>Resultado ahora<b class="${u>=0?'up':'dn'}">${fusd2(u)} (${hxPct(u/o.marg*100)})</b></div><div>Margen total<b>${o.marg} USD · ${o.adds}/${CIC.cap} sumas</b></div>
          <div>Entrada promedio<b>${fp(avg)}</b><small class="mut">inicial ${fp(o.e0)}</small></div><div>Objetivo (+150 %)<b class="up">${fp(tg)}</b><small class="mut">${pc(tg,p)} desde acá</small></div>
          <div>Próxima suma (+100 USD)<b class="dn">${o.adds<CIC.cap?fp(ap):'sin sumas'}</b><small class="mut">${o.adds<CIC.cap?pc(ap,p)+' desde acá':''}</small></div><div>Cierre por fase<b>${fd(cicFase(o.t).fin)}</b><small class="mut">si antes no llegó</small></div></div>
        ${lad.length?`<details><summary>Plan si sigue en contra: próximas ${lad.length} sumas</summary><table class="cic-lad"><tr><th>Suma</th><th>Precio</th><th>Margen</th><th>Entrada prom.</th><th>Objetivo</th></tr>${lad.map(x=>`<tr><td>${x.k}</td><td>${fp(x.px)}</td><td>${x.marg}</td><td>${fp(x.avg)}</td><td>${fp(x.tg)}</td></tr>`).join('')}</table></details>`:''}
        <button type="button" class="acu-go" data-cic="${s}">Ver en el gráfico</button></div>`;}
    const ok=D.rsi!=null&&(F.dir>0?D.rsi<CIC.L:D.rsi>CIC.S),cond=F.dir>0?`RSI diario bajo ${CIC.L}`:`RSI diario sobre ${CIC.S}`;
    let plan='';if(p){const q=CIC.m0*CIC.lev/p,o={dir:F.dir,qty:q,cost:q*p,fees:q*p*CIC.fee,fund:0,marg:CIC.m0,adds:0};plan=`Si entrara ahora en ${fp(p)}: objetivo ${fp(cicTgtPx(o))} (${pc(cicTgtPx(o),p)}) · primera suma en ${fp(cicAddPx(o))} (${pc(cicAddPx(o),p)}).`;}
    return `<div class="acu-c cic-c ${ok&&!late?'g':''}"><div class="acu-h"><b>${nm}</b><span class="px">${p?fp(p):'—'}</span></div>
      <div class="acu-z ${ok&&!late?'g':'w'}">${late?'⏸ Fin de fase: no abre nuevas':ok?`🟢 ENTRADA ${F.dir>0?'LONG':'SHORT'} AHORA`:`⚪ Esperando ${F.dir>0?'LONG':'SHORT'}`}</div>
      <div class="acu-m"><div>RSI diario (cerrado)<b>${D.rsi!=null?D.rsi.toFixed(0):'—'}</b></div><div>Entra con<b>${cond}</b></div></div>
      <div class="acu-t">${esc(plan)} El bot entra solo cuando se cumple.</div><button type="button" class="acu-go" data-cic="${s}">Ver en el gráfico</button></div>`;}).join('');
  const op=CICOPS.filter(x=>x.state==='open').length;$('cicSub').textContent=op?`· ${op} operación${op>1?'es':''} abierta${op>1?'s':''}`:`· fase ${F.nm.toLowerCase()}`;
  cicHistRender();}
var CICSRC='bot',CICOPEN=new Set();
const cicLive=o=>{if(o.state!=='open')return o.pnl||0;const p=tickers[o.sym]&&tickers[o.sym].c;return p?cicPnl(o,p)-o.qty*p*CIC.fee:null;};
const CIC_WHY={win:'✓ objetivo',fase:'cierre por fase',liq:'✕ liquidada'};
function cicRow(o){const d=new Date(o.t),u=cicLive(o),pc=u==null?null:u/o.marg*100,op=CICOPEN.has(o.id),avg=o.cost/o.qty,fdt=t=>new Date(t).toLocaleString('es-ES',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});
  const st=o.state==='open'?'<span class="live">EN CURSO</span>':`<span class="${(o.pnl||0)>=0?'up':'dn'}">${CIC_WHY[o.state]||o.state}</span>`;
  return `<div class="hrow h2" data-cop="${o.id}"><span class="hdt"><span class="ht">${d.toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})}</span></span><span class="hm"><span class="hh">${d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</span><span class="hd ${o.dir>0?'up':'dn'}">${o.dir>0?'▲ LONG':'▼ SHORT'}</span><b>${o.sym.replace('USDT','')}</b><span class="hs">${st}</span><span class="hk">${o.adds} suma${o.adds===1?'':'s'}</span></span><span class="hpu ${(u||0)>=0?'up':'dn'}">${u==null?'—':`<b>${hxPct(pc)}</b><small>${hxUsd(u)}</small>`}</span><span class="hia"></span></div>
  ${op?`<div class="hx"><div class="hx-box"><div class="hx-g"><span>Modo</span><b>Trade del ciclo · ${o.dir>0?'▲ LONG':'▼ SHORT'} · ${o.sym.replace('USDT','')} · × ${CIC.lev}</b><span>Abrió</span><b>${fdt(o.t)} · fase ${o.fase==='caida'?'caída':o.fase==='acumulacion'?'acumulación':'subida'} · RSI diario ${o.rsi!=null?Math.round(o.rsi):'—'}</b>
    <span>Entrada inicial</span><b>${fp(o.e0)}</b><span>Entrada promedio</span><b>${fp(avg)}</b><span>Margen total</span><b>${o.marg} USD · ${o.adds}/${CIC.cap} sumas</b>
    ${o.state==='open'?`<span>Objetivo (+150 %)</span><b class="up">${fp(cicTgtPx(o))}</b><span>Próxima suma</span><b class="dn">${o.adds<CIC.cap?fp(cicAddPx(o)):'no quedan'}</b>`:`<span>Cerró</span><b>${fdt(o.closeAt)} en ${fp(o.px)} · ${CIC_WHY[o.state]||o.state}</b>`}
    <span>Resultado</span><b class="${(u||0)>=0?'up':'dn'}">${u==null?'—':fusd2(u)+' ('+hxPct(pc)+' del margen)'}</b>
    ${o.adds?`<span>Sumas</span><b>${(o.log||[]).filter(e=>e.k==='suma').map(e=>new Date(e.t).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})+' en '+fp(e.px)).join(' · ')}</b>`:''}</div>
    <button type="button" class="hx-go acu-go" data-cic="${o.sym}">Ver en el gráfico</button></div></div>`:''}`;}
function cicHistRender(){const el=$('cicHist');if(!el)return;const kM=CIC.m0/200,B=CIC_BT.map(x=>[x[0],x[1],x[2],x[3],x[4]*kM,x[5],x[6]]),FN={sub:'subida',cai:'caída',acu:'acumulación'};
  const tabs=`<div class="int-p"><button data-cs="bot" class="${CICSRC==='bot'?'on':''}">🤖 Bot en vivo</button><button data-cs="hist" class="${CICSRC==='hist'?'on':''}">📅 Histórico 2018-2026</button></div>`;
  let body;
  if(CICSRC==='bot'){const L=CICOPS.slice().sort((a,b)=>(a.state==='open'?0:1)-(b.state==='open'?0:1)||b.t-a.t),C=L.filter(o=>o.state!=='open'),O=L.filter(o=>o.state==='open'),n=C.length;
    const net=C.reduce((a,o)=>a+(o.pnl||0),0),live=O.reduce((a,o)=>a+(cicLive(o)||0),0),win=C.filter(o=>(o.pnl||0)>0).length,peor=n?Math.min(...C.map(o=>o.pnl||0)):null,mg=O.reduce((a,o)=>a+o.marg,0);
    body=`<div class="int-g"><div>Operaciones<b>${L.length}</b><small>${n} cerradas · ${O.length} en curso</small></div><div>Ganadas<b class="up">${n?Math.round(win/n*100)+' %':'—'}</b><small>${n?win+' de '+n:'todavía ninguna cerrada'}</small></div>
      <div>Resultado neto<b class="${net>=0?'up':'dn'}">${n?fusd2(net):'—'}</b><small>${n?fusd2(net/n)+' por operación':'histórico +1085 USD por op.'}</small></div><div>En curso ahora<b class="${live>=0?'up':'dn'}">${O.length?fusd2(live):'—'}</b><small>sin cerrar</small></div>
      <div>Margen en uso<b>${mg} USD</b><small>reserva máx. 3200 USD por moneda</small></div><div>Peor operación<b class="${(peor||0)>=0?'up':'dn'}">${peor!=null?fusd2(peor):'—'}</b><small>histórico: ninguna en pérdida</small></div></div>
      ${L.length?L.map(cicRow).join(''):`<div class="int-v">El bot todavía no abrió operaciones. Entra solo cuando el RSI diario cierra ${cicFase(Date.now()).dir>0?'bajo '+CIC.L:'sobre '+CIC.S} (ahora BTC ${CICD.BTCUSDT&&CICD.BTCUSDT.rsi!=null?Math.round(CICD.BTCUSDT.rsi):'—'} · ETH ${CICD.ETHUSDT&&CICD.ETHUSDT.rsi!=null?Math.round(CICD.ETHUSDT.rsi):'—'}) y te avisa por Telegram al entrar, al sumar y al salir.${CICBOT?` Última revisión del bot: ${fdate(CICBOT.upd)}.`:''}</div>`}`;}
  else{const n=B.length,tot=B.reduce((a,x)=>a+x[4],0),win=B.filter(x=>x[4]>0).length,mx=Math.max(...B.map(x=>(200+100*x[5])*kM)),dias=B.reduce((a,x)=>a+x[6],0)/n,peor=Math.min(...B.map(x=>x[4]));
    body=`<div class="int-g"><div>Operaciones<b>${n}</b><small>BTC y ETH, 8 años</small></div><div>Ganadas<b class="up">${Math.round(win/n*100)} %</b><small>${win} de ${n}</small></div><div>Por operación<b class="up">${fusd2(tot/n)}</b><small>total ${fusd2(tot)}</small></div>
      <div>Peor operación<b class="up">${fusd2(peor)}</b><small>ninguna en pérdida</small></div><div>Margen máximo usado<b>${Math.round(mx)} USD</b><small>3 llegaron a las 30 sumas</small></div><div>Duración<b>${Math.round(dias)} días</b><small>promedio</small></div></div>
      ${B.slice().sort((a,b)=>b[1].localeCompare(a[1])).map(x=>`<div class="hrow h2"><span class="hdt"><span class="ht">${x[1].slice(2,4)}</span></span><span class="hm"><span class="hh">${x[1].split('-').reverse().join('/')}</span><span class="hd ${x[2]>0?'up':'dn'}">${x[2]>0?'▲ LONG':'▼ SHORT'}</span><b>${x[0]}</b><span class="hk">${FN[x[3]]} · ${x[5]} suma${x[5]===1?'':'s'} · ${x[6]} días</span></span><span class="hpu ${x[4]>=0?'up':'dn'}"><b>${hxPct(x[4]/((200+100*x[5])*kM)*100)}</b><small>${hxUsd(x[4])}</small></span><span class="hia"></span></div>`).join('')}
      <div class="mut" style="font-size:11px;margin-top:6px">Velas reales de Binance con comisión 0,05 % por lado y financiación 0,01 % cada 8 h. Aprendizaje 2018-2022: 13 de 13 ganadas, +1.283 USD por operación · prueba 2023-2026 (no se usó para elegir): 10 de 10, +828 USD. Son pocas operaciones (unas 3 por año).</div>`;}
  el.innerHTML=`<div class="cic-r"><div class="cic-rt">📊 Resultados del Trade del ciclo</div>${tabs}${body}</div>`;}
$('cicHist').onclick=e=>{const t=e.target.closest('[data-cs]');if(t){CICSRC=t.dataset.cs;cicHistRender();return;}const g=e.target.closest('[data-cic]');if(g){$('cicList').onclick({target:g});return;}const r=e.target.closest('[data-cop]');if(r){const id=r.dataset.cop;if(CICOPEN.has(id))CICOPEN.delete(id);else CICOPEN.add(id);cicHistRender();}};
$('cicBox').addEventListener('toggle',e=>{if(e.target.classList&&e.target.classList.contains('cic-h'))window.CICHOPEN=e.target.open;if(e.target.classList&&e.target.classList.contains('cic-md'))window.CICMOPEN=e.target.open;},true);
$('cicList').onclick=e=>{const b=e.target.closest('[data-cic]');if(!b)return;if(mode==='a')applyMode('medio');if(TF_MODE[mode].includes('1d')&&tf!=='1d'){tf='1d';renderTfs();}select(b.dataset.cic);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});};
setTimeout(cicLoad,4000);setInterval(()=>{if(Date.now()-CICT>10*6e4)cicLoad();else if(seen('cicBox'))cicRender();},30e3);

/* ---------- ACCIONES pasa a NYSE en dólares: se descartan operaciones y señales viejas de BYMA en pesos ---------- */
for(const o of OPS)if(o.m==='a'&&o.t<1791218400000)opsArch(o,'vieja');OPS=OPS.filter(o=>!(o.m==='a'&&o.t<1791218400000));try{localStorage.setItem('cv_ops',JSON.stringify(OPS))}catch(e){}
SIG.a=SIG.a.filter(x=>x.t>=1791218400000);saveSig();

/* ---------- buscador del inicio en el celular: se abre una lista del 40 % de la pantalla ---------- */
(function(){const A=document.querySelector('aside');if(!A)return;const close=()=>{A.classList.remove('open');};
  $('q').addEventListener('focus',()=>{if(isMob())A.classList.add('open');});
  document.addEventListener('pointerdown',e=>{if(A.classList.contains('open')&&!e.target.closest('aside'))close();});
  $('list').addEventListener('click',e=>{if(isMob()&&e.target.closest('.row')&&!e.target.closest('[data-star]')){close();$('q').blur();}});
  $('q').addEventListener('keydown',e=>{if(e.key==='Enter'&&isMob()){close();$('q').blur();}else if(e.key==='Escape'){close();$('q').blur();}});})();

/* ---------- Pilotear y Mi diario sincronizados en tu cuenta ---------- */
function pilCore(){try{return JSON.stringify(PIL.map(p=>[p.id,p.sym,p.dir,p.entry,p.lev,p.margin,p.ll?p.ll.margin:0,!!p.closed]));}catch(e){return '';}}
function pilCloudMark(){const c=pilCore();if(c===window.__pilC)return;window.__pilC=c;if(!window.__pilInit)return;try{localStorage.setItem('cv_pil_t',String(Date.now()))}catch(e){}if(typeof cloudSave==='function')cloudSave(true);}
function cloudPilData(){const cl=x=>JSON.parse(JSON.stringify(x||[]));let p=[],j=[];try{p=cl(PIL)}catch(e){}try{j=cl(JRN)}catch(e){}
  return {pil:p,pilT:+(localStorage.getItem('cv_pil_t')||0),jrn:j,jrnT:+(localStorage.getItem('cv_jrn_t')||0)};}
function applyCloudPil(d){if(!d)return;const pt=+(localStorage.getItem('cv_pil_t')||0),jt=+(localStorage.getItem('cv_jrn_t')||0);
  if(Array.isArray(d.pil)&&(d.pilT||0)>pt){PIL=d.pil;try{localStorage.setItem('cv_pil',JSON.stringify(PIL));localStorage.setItem('cv_pil_t',String(d.pilT));}catch(e){}window.__pilC=pilCore();if(typeof pilRender==='function')pilRender();if(typeof pilTick==='function')setTimeout(pilTick,300);}
  if(Array.isArray(d.jrn)&&(d.jrnT||0)>jt){JRN=d.jrn;try{localStorage.setItem('cv_jrn',JSON.stringify(JRN));localStorage.setItem('cv_jrn_t',String(d.jrnT));}catch(e){}if(typeof jrnRender==='function')jrnRender();}}
(function(){try{if(PIL.length&&!localStorage.getItem('cv_pil_t'))localStorage.setItem('cv_pil_t',String(Date.now()));if(JRN.length&&!localStorage.getItem('cv_jrn_t'))localStorage.setItem('cv_jrn_t',String(Date.now()));}catch(e){}
  window.__pilC=pilCore();window.__pilInit=true;})();
/* ---------- historial del último año: % de acierto recalculados cada día por el servidor (herramientas/historial-anual.js) ---------- */
const HIST_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/historial.json';
window.HISTYR=null;
async function histYrLoad(){try{const j=await fetchJD(HIST_URL+'?t='+Date.now(),{cache:'no-store'});if(!j||!j.cal)return;
  const minN=j.minN||20;let k=0;
  for(const m in j.cal)for(const s in j.cal[m]){const x=j.cal[m][s];if(!x||!(x.n>=minN)||!CAL[m]||!CAL[m][s])continue;Object.assign(CAL[m][s],{p:x.p,p3:x.p3,n:x.n,usd:x.usd,yr:true});k++;}
  for(const m in (j.azar||{})){const a=j.azar[m];if(a&&a.n>=50&&window.AZAR){AZAR[m]=Object.assign({p3:null},a);if(m==='medio')AZAR.p=AZAR.medio;}}
  window.HISTYR=j;HIST_OPS=null;try{renderRes();}catch(e){}
  if(k){try{renderSignals();}catch(e){}}}catch(e){}}
setTimeout(histYrLoad,2500);setInterval(histYrLoad,6*36e5);
/* ---------- señales del servidor 24 h: las que llegaron por Telegram también quedan en la página ---------- */
const SRV_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/senales.json';
async function srvImport(){try{const j=await fetchJD(SRV_URL+'?t='+Date.now(),{cache:'no-store'});if(!j||!Array.isArray(j.senales))return;let ch=false;SRVCHK=Date.now();if(j.estado)SRVEST=j.estado;
  for(const x of j.senales){const cfg=SIGCFG[x.m];if(!cfg||!x.sym||!x.t||!Array.isArray(x.tp))continue;const id=x.sym+'-'+x.t;if(OPS_DROP.has(id)||SIG[x.m].some(s=>s.op===id))continue; // octubre 2026: sin saltear por operaciones locales parecidas (por eso cada dispositivo mostraba distintas)
    const c=CAL[x.m]&&CAL[x.m][x.setup];
    const f={sym:x.sym,m:x.m,dir:x.dir,tf:cfg.tf,entry:x.entry,zl:x.zl,zh:x.zh,tp0:x.tp[0],tp1:x.tp[1],tp2:x.tp[2],sl:x.sl,conf:x.conf,setup:x.setup,reasons:(x.reasons||[]).slice(0,5).concat('📡 enviada por el servidor 24 h'),
      calTxt:`📡 señal del servidor 24 h (también llegó por Telegram)${c?` · llegó al objetivo 1 en el ${c.p} % de ${c.n} casos · ${c.txt}`:''}`,t:x.t,state:'live',srv:true};
    if(OPS.some(o=>o.id===id)){if(Date.now()-x.t<SIGCARD_MS){f.op=id;SIG[x.m].push(f);ch=true;}continue;} // la operación ya llegó por la cuenta: igual se muestra la tarjeta
    window.__importing=true;try{addSig(x.m,f);}finally{window.__importing=false;}
    if(Date.now()-x.t>cfg.maxAge)lose(f,'pasó el tiempo para entrar (llegó con la página cerrada)');
    ch=true;}
  if(ch){saveSig();renderSignals();renderHist();setTimeout(()=>{try{syncOps();}catch(e){}},800);}}catch(e){}}
setTimeout(srvImport,4000);setInterval(srvImport,120000);
/* ---------- accesos directos a TRADING, SHOOTER y ACCIONES dentro de Señales ---------- */
var SIGV='',IAF='sh';try{SIGV=localStorage.getItem('cv_sigv')==='ia'?'ia':'';IAF=localStorage.getItem('cv_iaf')==='tr'?'tr':'sh';}catch(e){}
function sigTabsRender(){const el=$('sigTabs');if(!el)return;let ni=0;try{ni=IAOPS.filter(x=>x.st==='open').length;}catch(_){}
  el.innerHTML=[['medio','📈 TRADING'],['tx','✅ TRADING X'],['x','🎯 SHOOTER'],['a','🏛 ACCIONES']].map(([m,l])=>{const n=(SIG[m]||[]).filter(s=>s.state==='live').length;return `<button type="button" data-m="${m}" class="${!SIGV&&mode===m?'on':''}">${l}${n?`<b>${n}</b>`:''}</button>`;}).join('')
    +`<button type="button" data-v="ia" class="ia-t${SIGV==='ia'?' on':''}" title="Señales propias de la IA">${(()=>{try{return iaIco('ia',16)}catch(_){return '🧠'}})()} IA${ni?`<b>${ni}</b>`:''}</button>`;
  const bx=$('sigBox');if(bx)bx.classList.toggle('iav',SIGV==='ia');}
function setSigV(v){SIGV=v;try{localStorage.setItem('cv_sigv',v)}catch(e){}sigTabsRender();try{iaSigRender();}catch(e){}if(!v)renderSignals();}
$('sigTabs').onclick=e=>{if(e.target.closest('[data-v="ia"]')){setSigV('ia');return;}const b=e.target.closest('[data-m]');if(!b)return;if(b.dataset.m===mode){if(SIGV)setSigV('');return;}SIGV='';try{localStorage.setItem('cv_sigv','')}catch(_){}applyMode(b.dataset.m);renderSignals();renderHist();sigTabsRender();};
{const _rs=renderSignals;renderSignals=function(){_rs.apply(this,arguments);sigTabsRender();};}
sigTabsRender();

/* ---------- qué hacer ahora con cada operación (aviso en la tarjeta) ---------- */
function advDur(ms){const h=ms/36e5;return h>=24?Math.round(h/24)+' d':h>=1?Math.round(h)+' h':Math.max(1,Math.ceil(ms/6e4))+' min';}
function opAdvice(o,sg){try{
  if(!o)return '';const d=o.dir,e=aeOf(o),T=[o.tp0,o.tp1,o.tp2],open=o.state==='open',p=open?tickers[o.sym]?.c:o.px;
  if(!T[0])return '';const dist=v=>(Math.abs(v/p-1)*100).toLocaleString('es-ES',{maximumFractionDigits:2})+' %',mv=d>0?'subí':'bajá';
  let c,t;
  if(!open){
    if(o.state==='fail'){c='bad';t=`🛑 <b>TOCÓ EL STOP</b> · Operación terminada en ${fp(o.fail)} (${fusd2(o.pnl)}).`;}
    else if(o.state==='exp'&&o.cut){c='bad';t=`⚠️ <b>SALIDA ANTICIPADA</b> · Se dio vuelta y se cerró antes del stop (${fusd2(o.pnl)}).`;}
    else if(o.state==='exp'){c='end';t=`⏱ <b>SALIR · VENCIÓ EL PLAZO</b> · No llegó a ningún objetivo: se cierra lo que quede (${fusd2(o.pnl)}).`;}
    else if(o.hit===3){c='ok';t=`🏁 <b>TERMINADA CON GANANCIA</b> · Llegó a los 3 objetivos (${fusd2(o.pnl)}).`;}
    else{c='ok';t=`🏁 <b>TERMINADA CON GANANCIA</b> · ${esc(o.why||'')} (${fusd2(o.pnl)}).`;}
  }else if(!p)return '';
  else if(o.cutAt&&!o.hit&&d*(p-e)<0){c='warn';t=`👀 <b>VIGILAR</b> · Si una vela de 1 h cierra ${d>0?'por debajo de':'por encima de'} ${fp(o.cutAt)} te aviso para salir antes del stop (${fp(o.fail)}).`;}
  else if(o.llPend){c='warn';t=`🛟 <b>ZONA DE SALVAVIDAS</b> · El precio llegó a ${fp(o.llAt)}. Revisando si los datos siguen a favor antes de sumar margen…`;}
  else if(o.hit>0){const nx=T[o.hit],back=d*(p-e)/Math.abs(T[0]-e);
    if(back<.35){c='warn';t=`👀 <b>CUIDADO, VUELVE A LA ENTRADA</b> · Si toca ${fp(e)} se cierra el resto sin pérdida. Lo cobrado en el objetivo ${o.hit} ya está asegurado.`;}
    else{c='ok';t=`✅ <b>DEJÁ CORRER</b> · Ya tocó el objetivo ${o.hit}: cerrá 1/3 y ${mv} el stop a la entrada (${fp(e)}), así lo que queda no puede perder. Mantené el resto hacia el objetivo ${o.hit+1}: ${fp(nx)} (a ${dist(nx)}).`;}
  }else{
    const stop=o.fail,r=d*(e-p)/Math.abs(e-stop),fr=d*(p-e)/Math.abs(T[0]-e),age=Date.now()-o.t,max=o.m==='a'?stkAge(o):SIM[o.m].maxAge,left=max-age;
    const live=sg&&sg.state==='live',inZ=live&&sg.zl!=null&&p>=Math.min(sg.zl,sg.zh)&&p<=Math.max(sg.zl,sg.zh),llOpen=o.llAt&&!o.ll&&!o.llNo;
    if(r>=.7){c='bad';t=`🛑 <b>CERCA DEL STOP</b> · Está a ${dist(stop)} del stop (${fp(stop)}). Si lo toca, salí sin dudar: no lo muevas en contra.`;}
    else if(llOpen&&r>=.4){c='warn';t=`⏳ <b>AGUANTAR: VA EN CONTRA</b> · Zona de salvavidas en ${fp(o.llAt)} (a ${dist(o.llAt)}): ahí se suma medio margen solo si los datos siguen a favor; si no, se respeta el stop en ${fp(stop)}.`;}
    else if(inZ){c='ok';t=`🎯 <b>BUEN MOMENTO PARA ENTRAR</b> · El precio está dentro de la zona de entrada. Stop en ${fp(stop)}, objetivo 1 en ${fp(T[0])} (a ${dist(T[0])}).`;}
    else if(r>.15){c='warn';t=`⏳ <b>AGUANTAR</b> · Va un poco en contra. Respetá el stop en ${fp(stop)} (a ${dist(stop)}).${!live?' Si todavía no entraste, no entres ahora.':''}`;}
    else if(fr>=.6){c='hold';t=`👍 <b>MANTENER · CASI EN EL OBJETIVO 1</b> · Falta ${dist(T[0])}. Al tocarlo cerrá 1/3 y ${mv} el stop a la entrada.`;}
    else{c='hold';t=`👍 <b>MANTENER</b> · ${fr>.05?'Va a favor':'Todavía sin avance'}. Objetivo 1 en ${fp(T[0])} (a ${dist(T[0])}), stop en ${fp(stop)}.${!live?' Si todavía no entraste, ya es tarde: esperá la próxima señal.':''}`;}
    if(left>0&&left<max*.2&&c!=='bad')t+=` ⏳ Quedan ${advDur(left)} de plazo: si no llega al objetivo 1, cerrá al vencer.`;
  }
  return `<div class="adv ${c}">${t}</div>`;}catch(err){return '';}}

/* ---------- la señal elegida en el gráfico: flecha de entrada, 3 objetivos gruesos, stop ---------- */
var SFOC=null;try{SFOC=JSON.parse(localStorage.getItem('cv_sfoc')||'null')}catch(e){}
var SOV={lines:[],key:''};
(function(){const w=$('chartWrap');if(!w||$('sovChip'))return;const c=document.createElement('div');c.id='sovChip';c.hidden=true;w.appendChild(c);
  c.addEventListener('click',e=>{e.stopPropagation();if(c.dataset.drag==='1'){c.dataset.drag='';return;}
    if(!e.target.closest('button')){c.classList.toggle('min');clearTimeout(c._t);sovFit(c);if(!c.classList.contains('min'))c._t=setTimeout(()=>c.classList.add('min'),5000);return;}
    SFOC=null;try{localStorage.removeItem('cv_sfoc')}catch(_){}sovClear();});
  /* diciembre 2026: el aviso de la operación ahora es un botón chico que flota sobre el gráfico (📍▲ / 📍▼). Tocándolo muestra el detalle y la ✕;
     se achica solo a los 5 s. Se puede arrastrar a cualquier lugar del gráfico y queda guardado ahí. */
  try{const q=JSON.parse(localStorage.getItem('cv_sovpos')||'null');if(q&&q.x>=0&&q.y>=0){c.style.left=(q.x*100)+'%';c.style.top=(q.y*100)+'%';}}catch(_){}
  let d=null;c.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=c.getBoundingClientRect();d={x:e.clientX,y:e.clientY,ox:e.clientX-r.left,oy:e.clientY-r.top,m:false};try{c.setPointerCapture(e.pointerId)}catch(_){}});
  c.addEventListener('pointermove',e=>{if(!d)return;if(!d.m&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;d.m=true;const W=w.getBoundingClientRect(),cw=c.offsetWidth,ch=c.offsetHeight;
    const x=Math.min(Math.max(0,e.clientX-W.left-d.ox),W.width-cw),y=Math.min(Math.max(0,e.clientY-W.top-d.oy),W.height-ch);c.style.left=(x/W.width*100)+'%';c.style.top=(y/W.height*100)+'%';e.preventDefault();e.stopPropagation();});
  const fin=e=>{if(!d)return;if(d.m){c.dataset.drag='1';const W=w.getBoundingClientRect(),r=c.getBoundingClientRect();try{localStorage.setItem('cv_sovpos',JSON.stringify({x:(r.left-W.left)/W.width,y:(r.top-W.top)/W.height}))}catch(_){}setTimeout(()=>{c.dataset.drag='';},350);}d=null;};
  c.addEventListener('pointerup',fin);c.addEventListener('pointercancel',fin);})();
function sovFit(c){const w=c.parentElement;if(!w||c.classList.contains('min'))return;const W=w.getBoundingClientRect(),r=c.getBoundingClientRect();if(r.right>W.right-4)c.style.left=Math.max(0,(W.width-r.width-4)/W.width*100)+'%';}
function sovSet(c,L,txt){c.classList.toggle('l',!!L);c.innerHTML=`<span class="sov-i ${L?'l':'s'}">📍${L?'▲':'▼'}</span><span class="sov-t">${txt}</span> <button type="button" title="Quitar del gráfico">✕</button>`;const nuevo=c.hidden||c.dataset.k!==txt;c.dataset.k=txt;c.hidden=false;
  if(nuevo){c.classList.remove('min');sovFit(c);clearTimeout(c._t);c._t=setTimeout(()=>c.classList.add('min'),4000);}}
function sovClear(){SOV.lines.forEach(l=>{try{series.removePriceLine(l)}catch(e){}});SOV.lines=[];try{series.setMarkers([])}catch(e){}SOV.key='';const c=$('sovChip');if(c)c.hidden=true;}
function sovIdx(ts){let k=-1;for(let i=0;i<candles.length;i++){const c=candles[i],ct=c.t!=null?c.t:(c.time-TZ)*1000;if(ct<=ts)k=i;else break;}return k;}
/* PILOTEAR (octubre 2026): mi operación en el gráfico: entrada (y promedio con salvavidas), los objetivos de salida que recomienda el análisis,
   el "salí si toca" y la liquidación estimada */
function sovPil(force){const p=PIL.find(x=>x.id===SFOC.pil);
  if(!p||p.sym!==symbol||!candles.length){if(SOV.key||SOV.lines.length)sovClear();return;}
  const a=p.a||{},tg=a.tg&&a.tg.L||[],key=['pil',p.id,!!p.ll,tg.map(x=>x.px.toPrecision(6)).join(','),a.exitAt||0,a.liq||0,tf,candles.length,candles[0].time].join('|');
  if(!force&&key===SOV.key)return;const first=!SOV.key||force;sovClear();SOV.key=key;
  const L=p.dir>0,LS=LightweightCharts.LineStyle,add=(price,color,w,style,title)=>{if(price>0)SOV.lines.push(series.createPriceLine({price,color,lineWidth:w,lineStyle:style,axisLabelVisible:true,title}));};
  tg.forEach((x,i)=>add(x.px,x.u>=0?'#00e676':'#ff9100',x.rec?4:2,LS.Solid,`OBJETIVO ${i+1}${x.rec?' · RECOMENDADO':''}${x.u>=0?'':' (salida en pérdida)'}`));
  add(p.entry,'#e0e3eb',1,LS.Dashed,'Mi entrada');
  if(p.ll)add(pilAvg(p),'#ffd600',1,LS.Dashed,'Entrada promedio');
  if(a.exitAt)add(a.exitAt,'#ff1744',2,LS.Dashed,'Salí si toca');
  if(a.liq)add(a.liq,'#ff1744',1,LS.Dotted,'Liquidación');
  const mk=[],i0=sovIdx(p.t),ti=i0<0?null:candles[i0].time;
  if(ti!=null)mk.push({time:ti,position:L?'belowBar':'aboveBar',color:L?'#00e676':'#ff1744',shape:L?'arrowUp':'arrowDown',text:`MI ENTRADA ${L?'LONG':'SHORT'} ${fp(p.entry)}`});
  if(p.ll&&p.ll.t){const k=sovIdx(p.ll.t);if(k>=0)mk.push({time:candles[k].time,position:L?'belowBar':'aboveBar',color:'#ffd600',shape:'circle',text:'🛟 Salvavidas'});}
  mk.sort((x,y)=>x.time-y.time);try{series.setMarkers(mk);}catch(err){}
  const c=$('sovChip');if(c){sovSet(c,L,`📍 Mi operación · ${L?'▲ LONG':'▼ SHORT'} ${p.sym.replace('USDT','')} × ${p.lev}${tg.length?'':' · <span class="mut">calculando objetivos…</span>'}`);}
  if(first){const ts=chart.timeScale(),r=ts.getVisibleLogicalRange();if(i0>=0&&r&&(i0<r.from+3||i0>r.to))ts.setVisibleLogicalRange({from:Math.max(0,i0-25),to:candles.length+8});}}
function sovDraw(force){if(SFOC&&SFOC.pil)return sovPil(force);
  const o=SFOC&&OPS.find(x=>x.id===SFOC.id);
  if(!o||o.sym!==symbol||!candles.length){if(SOV.key||SOV.lines.length)sovClear();return;}
  const key=[o.id,o.hit,o.state,o.fail,o.ae||0,!!o.ll,tf,candles.length,candles[0].time].join('|');
  if(!force&&key===SOV.key)return;const first=!SOV.key||force;sovClear();SOV.key=key;
  const d=o.dir,L=d>0,LS=LightweightCharts.LineStyle,e=aeOf(o),T=[o.tp0,o.tp1,o.tp2],open=o.state==='open';
  const add=(price,color,w,style,title)=>{if(price>0)SOV.lines.push(series.createPriceLine({price,color,lineWidth:w,lineStyle:style,axisLabelVisible:true,title}));};
  T.forEach((v,i)=>add(v,o.hit>i?'#b9f6ca':'#00e676',4,LS.Solid,`OBJETIVO ${i+1}${o.hit>i?' ✓':''}`));
  add(o.entry,'#e0e3eb',1,LS.Dashed,'Entrada');
  if(o.ll)add(e,'#ffd600',1,LS.Dashed,'Entrada promedio');
  add(o.hit>0&&open?e:o.fail,'#ff1744',2,LS.Dashed,o.hit>0&&open?'Stop (en la entrada)':'Stop');
  if(open&&!o.hit&&o.llAt&&!o.ll&&!o.llNo)add(o.llAt,'#ffd600',1,LS.Dotted,'Salvavidas');
  const mk=[],at=(ts)=>{const i=sovIdx(ts);return i<0?null:candles[i].time;},ti=at(o.t);
  if(ti!=null)mk.push({time:ti,position:L?'belowBar':'aboveBar',color:L?'#00e676':'#ff1744',shape:L?'arrowUp':'arrowDown',text:`ENTRADA ${L?'LONG':'SHORT'} ${fp(o.entry)}`});
  if(o.ll&&o.ll.t){const x=at(o.ll.t);if(x!=null)mk.push({time:x,position:L?'belowBar':'aboveBar',color:'#ffd600',shape:'circle',text:'🛟 Salvavidas'});}
  if(!open&&o.closeAt){const x=at(o.closeAt);if(x!=null)mk.push({time:x,position:L?'aboveBar':'belowBar',color:o.pnl>=0?'#00e676':'#ff1744',shape:'square',text:`SALIDA ${fusd2(o.pnl)}`});}
  mk.sort((a,b)=>a.time-b.time);try{series.setMarkers(mk);}catch(err){}
  const c=$('sovChip');if(c){sovSet(c,L,`📍 ${L?'▲ LONG':'▼ SHORT'} ${o.sym.replace('USDT','')} · ${SIGCFG[o.m]?.name||''} · ${fdate(o.t)}`);}
  if(first){const i=sovIdx(o.t),ts=chart.timeScale(),r=ts.getVisibleLogicalRange();
    if(i>=0&&r&&(i<r.from+3||i>r.to))ts.setVisibleLogicalRange({from:Math.max(0,i-25),to:candles.length+8});
    else if(i<0&&ti==null&&c)c.innerHTML+=' <span class="mut">(la entrada es anterior a las velas cargadas)</span>';}
}
document.addEventListener('click',e=>{if(e.target.closest('.sg-pin,.hpin'))return;const c=e.target.closest('#sigList .sig[data-op], #histList [data-op]');if(!c||!c.dataset.op)return;
  SFOC={id:c.dataset.op};try{localStorage.setItem('cv_sfoc',JSON.stringify(SFOC))}catch(_){}SOV.key='';setTimeout(()=>sovDraw(true),700);},true);
{const _rl=restoreLines;restoreLines=function(){_rl.apply(this,arguments);try{sovDraw(true);}catch(e){}};}
setInterval(()=>{try{sovDraw(false);}catch(e){}},3000);

/* ---------- la cuenta recuerda la última moneda vista y los indicadores elegidos ---------- */
function indUser(){try{const u=JSON.parse(localStorage.getItem('cv_ind_user')||'null');return Array.isArray(u)?u:null;}catch(e){return null;}}
function indUserSet(k,on){let u=indUser();if(!u)u=[...active];else{u=u.filter(x=>x!==k);if(on)u.push(k);}
  try{localStorage.setItem('cv_ind_user',JSON.stringify(u));localStorage.setItem('cv_ind_user_t',String(Date.now()));}catch(e){}
  if(typeof cloudSave==='function')cloudSave(true);}
function viewGet(){try{return JSON.parse(localStorage.getItem('cv_view')||'null');}catch(e){return null;}}
function viewSave(){if(window.__viewHold)return;const o=viewGet();if(o&&o.sym===symbol&&o.m===mode&&o.tf===tf)return;
  try{localStorage.setItem('cv_view',JSON.stringify({sym:symbol,m:mode,tf,t:Date.now()}));}catch(e){}
  if(typeof cloudSave==='function')cloudSave();}
function cloudViewData(){const o={},v=viewGet(),u=indUser();if(v)o.view=v;try{const t=+(localStorage.getItem('cv_plan_t')||0);if(t)o.plan={t,cal:{sem:CALU.sem,dias:CALU.dias,nota:CALU.nota,v:3},fond:{cta:FOND.cta,p:FOND.p,r:FOND.r,t0:FOND.t0,j:FOND.j}};}catch(e){}if(u){o.inds=u;o.indsT=+(localStorage.getItem('cv_ind_user_t')||0);}return o;}
function goView(v){if(!v||!v.sym||!MODES[v.m])return;window.__viewHold=true;
  try{if(v.m!==mode){if(v.m==='a')LSYM.a=v.sym;else{LSYM.c=v.sym;if(mode!=='a')symbol=v.sym;}window.__bootTf=v.tf;applyMode(v.m);if(symbol!==v.sym)select(v.sym);}
    else{if(v.tf&&TF_MS[v.tf]&&TF_MODE[mode].includes(v.tf))tf=v.tf;renderTfs();select(v.sym);}}
  finally{window.__viewHold=false;}
  try{localStorage.setItem('cv_view',JSON.stringify(v));}catch(e){}}
function applyCloudView(d,nav){
  try{const P=d.plan;if(P&&P.t>+(localStorage.getItem('cv_plan_t')||0)){if(P.cal){const sem=(P.cal.v||1)<3?CALU.sem:P.cal.sem;CALU=Object.assign(CALU,P.cal,{sem,v:3});}if(P.fond)FOND=Object.assign(FOND,P.fond);localStorage.setItem('cv_cal',JSON.stringify(CALU));localStorage.setItem('cv_fond',JSON.stringify(FOND));localStorage.setItem('cv_plan_t',String(P.t));calHoy();}}catch(e){}
  if(Array.isArray(d.inds)&&d.indsT>+(localStorage.getItem('cv_ind_user_t')||0)){
    try{localStorage.setItem('cv_ind_user',JSON.stringify(d.inds));localStorage.setItem('cv_ind_user_t',String(d.indsT));}catch(e){}
    const M=MODES[mode];active=new Set(d.inds.filter(k=>M.inds.includes(k)));renderChips();layout();if(candles.length)calcInd(true);}
  const v=d.view,l=viewGet();
  if(nav&&v&&v.sym&&v.t>((l&&l.t)||0)&&(!l||v.sym!==l.sym||v.m!==l.m||v.tf!==l.tf))goView(v);}
/* ACCIONES no se puede abrir antes de que cargue su código: se restaura acá */
{const v=viewGet();if(v&&v.m==='a'&&v.sym){LSYM.a=v.sym;window.__bootTf=v.tf;applyMode('a');if(symbol!==v.sym)select(v.sym);}}
window.__viewHold=false;
{const _lc=loadChart;loadChart=function(){try{viewSave();}catch(e){}return _lc.apply(this,arguments);};}

/* ---------- barra de monedas muy caras o muy baratas para su propio historial (velas diarias) ----------
   Universo: las de buen volumen (≥ 50 M USDT en 24 h), sin estables ni apalancadas, con más de 415 días de historia,
   sin pumps de ±25 % en el día y con volatilidad diaria (ATR 14) menor al 7 % (las impredecibles quedan afuera).
   "Historial" = dónde está hoy la distancia a la media de 50 días comparada con los últimos 365 días.
   Backtest (1.000 días, monedas grandes): BARATO (5 % más bajo del año + RSI ≤ 30) subió en 7 días en promedio +3,3 %
   y tocó +6 % antes que −6 % el 53 % de las veces (al azar 48 %). CARO solo no sirvió para shortear: siguió subiendo
   (−8 % en promedio para el short); con giro confirmado (perfora el mínimo del día anterior) el short acertó el 58 %. */
const VB={list:[],upd:0,busy:false};
function vbInfo(){const el=$('vbarInfo');if(el)el.innerHTML=`<b>Monedas muy caras o muy baratas para su propio historial</b> (velas diarias, último año). Solo monedas con buen volumen y que no sean impredecibles (volatilidad diaria menor al 7 %).<br>🟢 <b>Barato</b>: está en el 5 % más bajo de su año respecto a su media de 50 días y con RSI ≤ 30. En el backtest subió en 7 días en promedio un 3,3 % y llegó a +6 % antes que a −6 % el 53 % de las veces (al azar, 48 %).<br>🔴 <b>Caro para short</b>: estuvo en el 5 % más alto de su año con RSI ≥ 70 y ya perfora el mínimo del día anterior (giro confirmado): el short acertó el 58 %.<br>Borde rojo punteado: caro pero <b>todavía sube</b>. Shortear solo por estar caro perdió en el backtest (en cripto lo caro suele seguir subiendo), así que esperá el giro.<br>Si ninguna cumple, se muestran las principales sin color. Muestras chicas: es una ayuda para mirar, no una señal segura ni consejo financiero.`;}
async function vbScan(){if(VB.busy)return;VB.busy=true;try{
  const uni=Object.values(tickers).filter(t=>!t.kind&&/USDT$/.test(t.s)&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>5e7&&Math.abs(t.p||0)<25).sort((a,b)=>b.q-a.q).slice(0,40);
  if(!uni.length)return;const out=[];
  for(const t of uni){try{const d=await getJ(`${KLU(t.s)}?symbol=${t.s}&interval=1d&limit=420`);if(!Array.isArray(d)||d.length<416)continue;
    const c=d.map(x=>+x[4]),h=d.map(x=>+x[2]),l=d.map(x=>+x[3]),n=c.length,i=n-1,p=tickers[t.s]?.c||c[i];c[i]=p;
    const sma=k=>{let s=0;for(let j=k-49;j<=k;j++)s+=c[j];return s/50;},dev=k=>c[k]/sma(k)-1;
    const hist=[];for(let k=i-365;k<i;k++)hist.push(dev(k));const pr=v=>hist.filter(x=>x<v).length/hist.length;
    let g=0,lo=0;const rsi=[];for(let k=1;k<n;k++){const dd=c[k]-c[k-1],u=Math.max(dd,0),w=Math.max(-dd,0);if(k<=14){g+=u;lo+=w;if(k===14){g/=14;lo/=14;}}else{g=(g*13+u)/14;lo=(lo*13+w)/14;}rsi[k]=k>=14?100-100/(1+g/(lo||1e-12)):null;}
    let atr=0;for(let k=i-13;k<=i;k++)atr+=Math.max(h[k]-l[k],Math.abs(h[k]-c[k-1]),Math.abs(l[k]-c[k-1]))/c[k-1];atr/=14;if(atr>=.07)continue;
    const pNow=pr(dev(i)),pPrev=pr(dev(i-1)),rNow=rsi[i],rPrev=rsi[i-1];
    let st=null;
    if(pNow<=.05&&rNow<=30)st='cheap';
    else if(pPrev>=.95&&rPrev>=70&&p<l[i-1])st='exp';
    else if(pNow>=.95&&rNow>=70)st='warm';
    out.push({s:t.s,st,pct:pNow,rsi:rNow,chg:t.p,p,q:t.q});
  }catch(e){}}
  VB.list=out;VB.upd=Date.now();vbRender();
}finally{VB.busy=false;}}
function vbRender(){const el=$('vbar');if(!el)return;
  const hot=VB.list.filter(x=>x.st),show=hot.length?hot.sort((a,b)=>({exp:0,cheap:1,warm:2}[a.st]-{exp:0,cheap:1,warm:2}[b.st])):Object.values(tickers).filter(t=>!t.kind&&SAFE.includes(t.s)).sort((a,b)=>b.q-a.q).map(t=>({s:t.s,st:null,chg:t.p,p:t.c}));
  if(!show.length)return;
  const tm=typeof TORM!=='undefined'&&TORM.lv===2,lab={cheap:tm?'BARATO · 🌪️ tormenta':'BARATO · long',exp:'CARO · short',warm:'caro, todavía sube'};
  el.innerHTML=show.map(x=>{const tk=tickers[x.s],chg=tk?tk.p:x.chg;return `<button type="button" class="vb ${x.st||''}" data-s="${x.s}" title="${x.st?`En el ${Math.round(x.pct*100)} % de su año · RSI ${Math.round(x.rsi)}`:'Principal'}"><b>${x.s.replace('USDT','')} <span class="${chg>=0?'up':'dn'}" style="${x.st&&x.st!=='warm'?'color:#fff':''}">${chg!=null?fpct(+chg):''}</span></b><small>${x.st?lab[x.st]:fp(tk?tk.c:x.p,x.s)}</small></button>`;}).join('');}
$('vbar').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;if(mode==='a')applyMode('medio');select(b.dataset.s);if(typeof setView==='function'&&document.body.dataset.v!=='main')setView('main');};
vbInfo();setTimeout(()=>{vbRender();vbScan();},5000);setInterval(vbScan,30*6e4);setInterval(vbRender,15000);

/* ---------- señales del servidor: llegan a todos los dispositivos en ~30 s ----------
   Se consulta la API de GitHub con revalidación (ETag): si no cambió responde 304 y no gasta el límite de consultas. */
const SRV_API='https://api.github.com/repos/mauro-ezequiel/cripto-en-vivo/contents/senales.json?ref=datos';
let srvSeen=null,srvApiOff=0;
async function srvFetch(){if(Date.now()>srvApiOff){try{const r=await fetch(SRV_API,{headers:{Accept:'application/vnd.github.raw'},cache:'no-cache'});if(r.ok)return await datosDec(await r.json());if(r.status===403||r.status===429)srvApiOff=Date.now()+15*6e4;}catch(e){}}
  return await fetchJD(SRV_URL+'?t='+Date.now(),{cache:'no-store'});}
srvImport=async function(){try{const j=await srvFetch();if(!j||!Array.isArray(j.senales))return;let ch=false;SRVCHK=Date.now();if(j.estado)SRVEST=j.estado;const fresh=[];
  for(const x of j.senales){const cfg=SIGCFG[x.m];if(!cfg||!x.sym||!x.t||!Array.isArray(x.tp))continue;const id=x.sym+'-'+x.t;if(OPS_DROP.has(id)||SIG[x.m].some(s=>s.op===id))continue; // octubre 2026: sin saltear por operaciones locales parecidas (por eso cada dispositivo mostraba distintas)
    const c=CAL[x.m]&&CAL[x.m][x.setup];
    const f={sym:x.sym,m:x.m,dir:x.dir,tf:cfg.tf,entry:x.entry,zl:x.zl,zh:x.zh,tp0:x.tp[0],tp1:x.tp[1],tp2:x.tp[2],sl:x.sl,conf:x.conf,setup:x.setup,reasons:(x.reasons||[]).slice(0,5).concat('📡 enviada por el servidor 24 h'),
      calTxt:`📡 señal del servidor 24 h (también llegó por Telegram)${c?` · llegó al objetivo 1 en el ${c.p} % de ${c.n} casos · ${c.txt}`:''}`,t:x.t,state:'live',srv:true};
    if(OPS.some(o=>o.id===id)){if(Date.now()-x.t<SIGCARD_MS){f.op=id;SIG[x.m].push(f);ch=true;}continue;} // la operación ya llegó por la cuenta: igual se muestra la tarjeta
    window.__importing=true;try{addSig(x.m,f);}finally{window.__importing=false;}
    if(Date.now()-x.t>cfg.maxAge)lose(f,'pasó el tiempo para entrar (llegó con la página cerrada)');
    else if(srvSeen!==null&&Date.now()-x.t<30*6e4)fresh.push(f);
    ch=true;}
  srvSeen=true;
  if(ch){saveSig();renderSignals();renderHist();setTimeout(()=>{try{syncOps();}catch(e){}},800);}
  for(const f of fresh){try{notifySig(f.m,f);}catch(_){}} // octubre 2026: aviso en el celular de las señales nuevas del bot (antes las daba la búsqueda propia de la página)
  }catch(e){}};
const ACC_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/acciones.json';var ACCSEEN=new Set();try{ACCSEEN=new Set(JSON.parse(localStorage.getItem('cv_acc_seen')||'[]'));}catch(e){}
async function accImport(){if(ACCBOT)return;try{const j=await getJ(ACC_URL+'?t='+Math.floor(Date.now()/6e4));if(!j||!Array.isArray(j.ops)||!Array.isArray(j.senales))return;ACCCHK=Date.now();
    const ids=new Set(j.ops.map(o=>o.id)),loc=OPS.filter(o=>o.m==='a'&&!ids.has(o.id));
    if(loc.length){try{const old=JSON.parse(localStorage.getItem('cv_ops_a_local')||'[]'),k=new Set(old.map(x=>x.id));localStorage.setItem('cv_ops_a_local',JSON.stringify(old.concat(loc.filter(x=>!k.has(x.id)))));}catch(_){}} // las que eran solo de este dispositivo quedan guardadas aparte
    const sh=j.ops.map(o=>{const x=JSON.parse(JSON.stringify(o));delete x.mgv;mgOp(x);return x;});
    OPS=OPS.filter(o=>o.m!=='a').concat(sh).sort((a,b)=>a.t-b.t);ACCOPS=sh;saveOps();
    const first=!ACCSEEN.size,nw=[];SIG.a=j.senales.map(x=>Object.assign({},x));
    for(const f of SIG.a){if(!f.op||ACCSEEN.has(f.op))continue;ACCSEEN.add(f.op);if(!first&&f.state==='live'&&Date.now()-f.t<3*36e5)nw.push(f);}
    try{localStorage.setItem('cv_acc_seen',JSON.stringify([...ACCSEEN].slice(-500)));}catch(_){}
    saveSig();renderSignals();renderHist();try{walRender();}catch(_){}for(const f of nw){try{notifySig('a',f);}catch(_){}}}catch(e){}}
if(!ACCBOT){setTimeout(accImport,3000);setInterval(()=>{if(!document.hidden)accImport();},3*6e4);}
function srvToast(f){return;/* reemplazado por el aviso de arriba (sigPop) */document.querySelectorAll('.srv-toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='srv-toast';
  d.innerHTML=`📡 Nueva señal ${SIGCFG[f.m].name}: <b class="${f.dir>0?'up':'dn'}">${f.dir>0?'▲ LONG':'▼ SHORT'} ${f.sym.replace('USDT','')}</b> · tocá para verla`;
  d.onclick=()=>{d.remove();if(f.m!==mode)applyMode(f.m);if(typeof setView==='function')setView('sig');renderSignals();};document.body.appendChild(d);setTimeout(()=>d.remove(),20000);}
setInterval(()=>{if(!document.hidden)srvImport();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)srvImport();});

/* ---------- TRADING+ : señales extra de TRADING (recuadro amarillo oscuro) ----------
   Backtest 4H, ~290 días, 55 monedas líquidas, objetivo 1 a +1,25 %, stop al 5 %, sin salvavidas:
   regla actual de TRADING en ese período: 0,48 señales/día, 78 % al objetivo 1.
   tp-r55: misma tendencia alineada pero retroceso más suave (RSI 50–55 en long / 45–50 en short) y solo si ADX ≥ 25
           → 101 señales (0,35/día), 84 % al objetivo 1, 31 % a los 3 (primera mitad 86 %, segunda 83 %).
   tp-u80: la regla actual en las monedas 41–80 por volumen (la normal solo mira las 40 primeras)
           → 85 señales (0,29/día), 85 % al objetivo 1, 35 % a los 3 (primera mitad 75 %, segunda 90 %).
   Juntas suman ~0,64 señales/día: con las normales, unas 2,3 veces más señales de TRADING.
   Probé además ampliar el ATR, ATR bajo y volumen alto: daban 57–80 % o eran inestables, así que quedaron afuera. */
CAL.medio['tp-r55']={p:79,p3:24,n:42,usd:41.3,txt:'retroceso suave (RSI 50–55) con tendencia fuerte (ADX ≥ 25)'};
CAL.medio['tp-u80']={p:72,p3:40,n:25,usd:17.9,txt:'la regla de TRADING en monedas 41–80 por volumen'};
TGTS['tp-r55']=TGTS['t-pb'];TGTS['tp-u80']=TGTS['t-pb'];
const MAXPLUS=4;if(NTF.tplus===undefined)NTF.tplus=false;
function evalTradingPlus(cs,hc,rank){const cc=cs.slice(0,-1);
  return withCandles(cc,()=>{const i=cc.length-1,cl=closes(),c=cs[cs.length-1].close,cb=cc[i].close,atr=wilder(trArr(),14)[i],atrP=atr/cb;
    const st=calcST(10,3).dir[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i],adx=calcADX().adx[i],r14=calcRSI(14)[i],htf=htfTrend(hc),L=lastBarStats(cc,i);
    const out={keep:true,score:0,dir:0,c,atr,adx,htf,reasons:[],setup:null};
    if(e200==null||r14==null)return out;
    const dir=st===1&&e21>e50&&cb>e200?1:st===-1&&e21<e50&&cb<e200?-1:0;
    if(!dir||L.vr>=1||!(atrP>.01&&atrP<=.05/3))return out;
    const pull=dir>0?r14<50:r14>50,soft=dir>0?r14<55:r14>45;
    if(rank>=40&&pull){out.setup='tp-u80';out.reasons.push('tendencia alineada (Supertrend, EMA 21/50/200)','retroceso: RSI 14 en '+r14.toFixed(0),'volumen bajo en el retroceso','moneda fuera de las 40 con más volumen');}
    else if(rank<40&&soft&&!pull&&adx!=null&&adx>=25){out.setup='tp-r55';out.reasons.push('tendencia alineada y fuerte (ADX '+adx.toFixed(0)+')','retroceso suave: RSI 14 en '+r14.toFixed(0),'volumen bajo en el retroceso');}
    else return out;
    out.dir=dir;out.score=dir;if(Math.sign(htf)===dir)out.reasons.push('tendencia diaria a favor');
    return out;});}
let plusBusy=false,plusLast=0;
async function scanPlus(){return; // octubre 2026: apagado, las señales de TRADING salen solo del bot 24 h (TRADING+ no dio ninguna en el último año simulado)
  if(plusBusy||!Object.keys(tickers).length)return;plusBusy=true;plusLast=Date.now();
  try{const cfg=SIGCFG.medio,now=Date.now();
    const U=Object.values(tickers).filter(t=>!t.kind&&/USDT$/.test(t.s)&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>1e7&&Math.abs(t.p||0)<25).sort((a,b)=>b.q-a.q).slice(0,80).map(t=>t.s);
    const fresh=[];
    for(let r=0;r<U.length;r++){const s=U[r];
      if(SIG.medio.some(x=>x.sym===s&&x.state==='live'))continue;
      if(OPS.some(o=>o.m==='medio'&&o.sym===s&&now-o.t<24*36e5))continue;
      try{const [cs,hc]=await Promise.all([kl(s,cfg.tf,300),kl(s,cfg.htf,120)]);if(cs.length<250||hc.length<30)continue;
        const e=evalTradingPlus(cs,hc,r);if(!e.dir)continue;const sg=buildSignalV2('medio',s,e,null);if(sg){sg.plus=true;fresh.push(sg);}}catch(err){}
      await new Promise(z=>setTimeout(z,120));}
    const live=SIG.medio.filter(x=>x.state==='live'&&x.plus);fresh.sort((a,b)=>b.conf-a.conf);
    for(const f of fresh){if(live.length>=MAXPLUS)break;addSig('medio',f);live.push(f);}
    if(fresh.length)saveSig();
  }finally{plusBusy=false;renderSignals();}}
setInterval(()=>{if(!scanBusy&&Date.now()-plusLast>SIGCFG.medio.every&&(mode==='medio'||(NTF.on&&NTF.tplus)||rmtOn()&&NTF.tplus))scanPlus();},15000);
/* avisos propios de TRADING+ (botón nuevo); el servidor 24 h no las manda, así que el aviso a Telegram lo hace la página */
{const _ns=notifySig;notifySig=function(m,f){if(f&&f.plus){if(window.__importing||!NTF.tplus||!ntfAny())return;
  const L=f.dir>0,c=f.sym.replace('USDT','');window.__skipRmt=false;
  notify(`🟨 TRADING+: ${L?'▲ LONG':'▼ SHORT'} ${c}`,`Entrada ${fp(f.zl)} – ${fp(f.zh)} · Objetivos ${fp(f.tp0)} · ${fp(f.tp1)} · ${fp(f.tp2)} · Stop ${fp(f.sl)} · × ${PLUSG.lev} · aviso de salida si una vela de 1 h cierra en ${fp(f.entry+(f.sl-f.entry)*PLUSG.cut)} · acierto hist. ${f.conf} %`,f.op,{sym:f.sym,tf:f.tf,m:'medio'});return;}
  return _ns(m,f);};}
{const _st=sigTabsRender;sigTabsRender=function(){_st.apply(this,arguments);return; const el=$('sigTabs');if(!el||mode!=='medio')return;
  const n=SIG.medio.filter(s=>s.state==='live'&&s.plus).length,b=document.createElement('button');b.type='button';b.className='tp-ntf'+(NTF.tplus?' on':'');b.dataset.tp='1';
  b.title='Avisos de las señales extra TRADING+';b.innerHTML=`🟨 TRADING+ ${NTF.tplus?'🔔':'🔕'}${n?`<b>${n}</b>`:''}`;el.appendChild(b);};}
$('sigTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tp]');if(!b)return;e.stopPropagation();NTF.tplus=!NTF.tplus;saveNtf();
  if(NTF.tplus&&!ntfAny()&&typeof askNotif==='function')askNotif();sigTabsRender();},true);
sigTabsRender();setTimeout(()=>{if(mode==='medio')scanPlus();},20000);

/* ---------- octubre 2026 · v2: las 2 reglas extra pasan a TRADING normal y TRADING+ se amplía ----------
   Backtest limpio (4H, ~290 días, 54 monedas, objetivo 1 +1,25 %, stop 5 %, una señal cada 24 h por moneda):
   TRADING viejo (solo t-pb, 40 monedas): 0,91/día · 81,9 % al objetivo 1 · +2,8 % del margen por operación.
   TRADING nuevo (t-pb + tp-r55 + tp-u80): 1,43/día · 82,5 % · +4,1 %.
   TRADING+ (tp-x: tendencia alineada, ADX ≥ 25, RSI sin extremo <70 / >30, ATR 0,8–3 %): 10,4/día · 81,3 % · +2,5 %
   (primera mitad 83 %, segunda 80 %). Ninguna variante bajó a 75 %: hasta tomar todas las velas con tendencia
   alineada da 77 % (+0,7 %), porque con objetivo a 1,25 % y stop a 5 % el azar ya llega cerca del 75 %. */
CAL.medio['tp-x']={p:69,p3:20,n:472,usd:5.2,txt:'tendencia muy fuerte (ADX ≥ 35) con volumen bajo y BTC a favor · × 7 · aviso de salida si se da vuelta'};TGTS['tp-x']=TGTS['t-pb'];
/* octubre 2026 · TRADING+ v3: antes perdía (−1,6 % del margen por operación en 6 meses). Ahora: ADX ≥ 35 y volumen bajo,
   × 5, stop 3 × ATR, objetivos 0,35 / 0,7 / 1,05 × stop, sin salvavidas y con aviso de salida temprana.
   Backtest 6 meses (60 monedas, comisiones): ~2,7 señales/día · 68 % al objetivo 1 · +1,0 % del margen por operación (factor 1,16);
   primeros 5 meses +0,9 %, último mes +1,2 %. Los errores pierden en promedio −20 % del margen (sin aviso, −31 %).
   Ajuste: × 7 (punto medio entre la versión segura × 5 y la rentable × 20). Con stop 3 × ATR no hay tope por liquidación,
   así que señales y aciertos no cambian y todo escala × 1,4: +1,4 % por operación, errores −28 %, peor operación −63 %.
   Pulido: solo a favor de BTC (4h vs EMA 50). Backtest × 7: 2,6/día · 69 % al objetivo 1 · +1,5 % por operación (antes +0,8 %)
   · peor racha −5,7 márgenes (antes −8,9) · primeros 5 meses +1,4 % (antes +0,7 %) · último mes +1,8 % (antes +1,4 %). */
var MAXPLUS2=6,MAXCORE=6;
evalTradingPlus=function(cs,hc,rank){const cc=cs.slice(0,-1);
  return withCandles(cc,()=>{const i=cc.length-1,cl=closes(),c=cs[cs.length-1].close,cb=cc[i].close,atr=wilder(trArr(),14)[i],atrP=atr/cb;
    const st=calcST(10,3).dir[i],e21=emaArr(cl,21)[i],e50=emaArr(cl,50)[i],e200=emaArr(cl,200)[i],adx=calcADX().adx[i],r14=calcRSI(14)[i],htf=htfTrend(hc),L=lastBarStats(cc,i);
    const out={keep:true,score:0,dir:0,c,atr,adx,htf,reasons:[],setup:null,plus:false};
    if(e200==null||r14==null)return out;
    const dir=st===1&&e21>e50&&cb>e200?1:st===-1&&e21<e50&&cb<e200?-1:0;if(!dir)return out;
    if(dir*(cb/e200-1)*100>8)return out; // v7: el precio no se alejó más de 8 % de la EMA 200
    if(dir<0&&!cycFall(Date.now()))return out; // shorts solo en la fase de caída del ciclo del halving
    const rr=dir>0?r14:100-r14,core=L.vr<1&&atrP>.01&&atrP<=.05/3,d50=dir*(cb-e50)/atr;
    let fl6=0,v6=0;for(let j=i-5;j<=i;j++){fl6+=barDelta(cc[j]);v6+=cc[j].v;}fl6=v6?dir*fl6/v6:0;const r24=dir*(cb/cc[i-6].close-1)*100;
    if(core&&rank>=40&&rr<50&&d50<.5)return out; // retroceso demasiado hondo (octubre 2026)
    if(core&&rank>=40&&rr<50){out.setup='tp-u80';out.reasons.push('tendencia alineada (Supertrend, EMA 21/50/200)','retroceso: RSI 14 en '+r14.toFixed(0),'volumen bajo en el retroceso','moneda fuera de las 40 con más volumen');}
    else if(core&&rank<40&&rr>=50&&rr<55&&adx!=null&&adx>=25){out.setup='tp-r55';out.reasons.push('tendencia alineada y fuerte (ADX '+adx.toFixed(0)+')','retroceso suave: RSI 14 en '+r14.toFixed(0),'volumen bajo en el retroceso');}
    else if(!(core&&rank<40&&rr<50)&&rr<70&&adx!=null&&adx>=35&&L.vr<1&&atrP>.008&&atrP<=.03){
      /* octubre 2026: además ya tiene que venir moviéndose a favor (≥ 1 % en 24 h) con el flujo de órdenes (CVD de 6 velas) a favor.
         1 año, 55 monedas: objetivo 1 del 68 al 75 %, ganancia por operación de +1,9 a +4,9 % del margen; últimos 4 meses de −0,3 a +2,8 %. */
      return out; // octubre 2026: TRADING+ eliminado a pedido (ya no da señales). Quedan las reglas de TRADING (t-pb, tp-r55, tp-u80).
      out.setup='tp-x';out.plus=true;out.reasons.push('tendencia alineada y muy fuerte (ADX '+adx.toFixed(0)+')','ya se movió '+r24.toFixed(1)+' % a favor en 24 h','flujo de órdenes (CVD) a favor','RSI 14 en '+r14.toFixed(0)+' (sin extremo)','volumen bajo','volatilidad '+(atrP*100).toFixed(1)+' % por vela');}
    else return out;
    out.dir=dir;out.score=dir;if(Math.sign(htf)===dir)out.reasons.push('tendencia diaria a favor');
    return out;});};
scanPlus=async function(){if(plusBusy||!Object.keys(tickers).length)return;plusBusy=true;plusLast=Date.now();
  try{const cfg=SIGCFG.medio,now=Date.now();
    /* TRADING+ solo opera a favor de BTC (4h sobre/bajo su EMA 50): se actualiza acá por si TRADING no escaneó todavía */
    try{const bk=await kl('BTCUSDT','4h',300);if(bk&&bk.length>60){const cc=bk.slice(0,-1),cl=cc.map(b=>b.close),e=emaArr(cl,50);window.__btcDir=cl.at(-1)>e.at(-1)?1:-1;window.__btcT=now;try{window.__btcAdx=withCandles(cc,()=>calcADX(14).adx).at(-1);}catch(_){}}}catch(e){}
    const U=Object.values(tickers).filter(t=>!t.kind&&/USDT$/.test(t.s)&&!STABLE.test(t.s)&&!/(UP|DOWN|BULL|BEAR)USDT$/.test(t.s)&&t.q>UNI_MINVOL&&Math.abs(t.p||0)<25).sort((a,b)=>b.q-a.q).map(t=>t.s);
    const fresh=[];
    for(let r=0;r<U.length;r++){const s=U[r];
      if(SIG.medio.some(x=>x.sym===s&&x.state==='live'))continue;
      if(OPS.some(o=>o.m==='medio'&&o.sym===s&&now-o.t<24*36e5))continue;
      try{const [cs,hc]=await Promise.all([kl(s,cfg.tf,300),kl(s,cfg.htf,120)]);if(cs.length<250||hc.length<30)continue;
        const e=evalTradingPlus(cs,hc,r);if(!e.dir||!(await wildOK(s)))continue;const sg=buildSignalV2('medio',s,e,null);if(sg){sg.plus=!!e.plus;fresh.push(sg);}}catch(err){}
      await new Promise(z=>setTimeout(z,120));}
    fresh.sort((a,b)=>b.conf-a.conf);
    const liveC=SIG.medio.filter(x=>x.state==='live'&&!x.plus),liveP=SIG.medio.filter(x=>x.state==='live'&&x.plus);
    for(const f of fresh){const L=f.plus?liveP:liveC,cap=f.plus?MAXPLUS2:MAXCORE;if(L.length>=cap)continue;addSig('medio',f);L.push(f);}
    if(fresh.length)saveSig();
  }finally{plusBusy=false;renderSignals();}};

/* =====================================================================
   📚 MODO ENTRENAMIENTO · dinero ficticio, operaciones apalancadas con precios reales,
   lecciones de cada componente, ejercicios que se comprueban solos y un objetivo.
   ===================================================================== */
const TRN_START=500000;
const TRN_GOAL=550000,TRN_FLOOR=450000;
const TRN_FEE=.0004; // comisión por lado (como Binance futuros)
const TL={ // lecciones: t título, g grupo, b qué es, h cómo usarlo para entrar, x ejercicios
 intro:{g:'Primeros pasos',t:'🕯 Velas, long y short',b:'Cada vela resume un período (en 1H, una hora): apertura, cierre, máximo y mínimo. <b>Verde</b> = cerró más arriba de lo que abrió; <b>roja</b> = más abajo.<br><b>LONG</b>: ganás si el precio sube. <b>SHORT</b>: ganás si baja.',h:['Antes de entrar decidí dónde salís si te equivocás (stop) y dónde cobrás (objetivo).','Mirá primero una temporalidad grande (4H o 1D) para saber la dirección y después una chica (15m o 1H) para el momento de entrada.','No persigas velas gigantes: esperá el retroceso.'],x:['q_intro','e1']},
 lev:{g:'Primeros pasos',t:'⚖️ Apalancamiento y liquidación',b:'Con ×10 movés 10 veces tu margen: un 1 % a favor es +10 % del margen, pero cerca de un 10 % en contra te <b>liquidan</b> y perdés todo el margen. A más apalancamiento, más cerca está la liquidación.',h:['Usá apalancamientos bajos (×3 a ×10) mientras aprendés.','Tu stop tiene que estar siempre <b>antes</b> que el precio de liquidación.','En este simulador ves el precio de liquidación antes de abrir.'],x:['q_lev','e12']},
 risk:{g:'Primeros pasos',t:'🛡 Gestión de riesgo',b:'Lo que te mantiene en el juego no es acertar siempre sino perder poco cuando fallás. La regla clásica: arriesgar 1–2 % del saldo por operación.',h:['Riesgo = tamaño de la posición × distancia al stop. Ej.: saldo 500.000, riesgo 1 % = 5.000; con stop a 2 % la posición puede ser de 250.000 (margen 25.000 con ×10).','Escalá las ganancias: cerrá 1/3 en cada objetivo y pasá el stop a la entrada después del primero (así trabajan las señales).','Nunca muevas el stop en contra para "aguantar".'],x:['q_risk','e2','e3']},
 chart:{g:'Gráfico',t:'📈 Gráfico, temporalidades y herramientas',b:'Arriba elegís el modo y la temporalidad. Con <b>Regla</b> medís distancias y %, con <b>Línea</b> marcás precios (soportes, resistencias, tu entrada), <b>Borrar</b> quita la línea que tocás después y <b>LOG</b> pone la escala logarítmica.',h:['Marcá con Línea los máximos y mínimos recientes: son tus soportes y resistencias.','Entrá cerca de un soporte en long (o de una resistencia en short) y poné el stop un poco más allá.','Con la Regla medí si el objetivo está al menos tan lejos como el stop.'],x:['q_tf']},
 canal:{g:'Indicadores',t:'📐 Canal de tendencia',ind:'canal',b:'Dibuja solo un canal con techo y piso sobre el tramo actual: alcista (verde), bajista (rojo) o lateral (gris). ▲ verde = rebote en el piso, ▼ rojo = rebote en el techo, ○ amarillo = falsa ruptura (salió y volvió a entrar), ✕ = ruptura (dos cierres afuera): ahí empieza un canal nuevo.',h:['En un canal alcista, los rebotes en el piso son las zonas más sanas para comprar; en uno bajista, los del techo para vender.','Una ruptura con volumen suele cambiar la tendencia; si vuelve a entrar en 3 velas fue falsa.','Todavía no está probado con el historial: usalo para leer el gráfico, no como señal.']},
 trend:{g:'Indicadores',t:'📏 Línea de tendencia',ind:'trend',b:'Une los mínimos (tendencia alcista) o los máximos (bajista) usando todos los datos. Mientras el precio la respete, la tendencia sigue sana.',h:['En tendencia alcista, los toques a la línea son zonas para comprar.','Si el precio la rompe con fuerza y volumen, la tendencia puede estar terminando: no compres más.'],x:['q_trend']},
 psar:{g:'Indicadores',t:'⚫ Parabólico SAR',ind:'psar',b:'Puntos <b>debajo</b> del precio cuando la tendencia es alcista y <b>encima</b> cuando es bajista. Cuando el precio los toca, se dan vuelta (punto más grande). La configuración cambia sola según la temporalidad: es la que mejor resultado dio en 10 monedas grandes de Binance.',h:['En 1D, 4h y 2h usa una configuración lenta (0,005 con tope 0,05 o 0,1): menos vueltas falsas. En 1D ganó en 8 de 10 monedas en la prueba.','De 1m a 30m ninguna configuración ganó sola después de comisiones: usalo solo como stop que se va moviendo, no para entrar.','En 1h y semanal funciona mejor la clásica (0,02 / 0,2).','Como cualquier indicador de tendencia, en rango da vueltas falsas: combinalo con ADX.']},
 supertrend:{g:'Indicadores',t:'🟩 Supertrend',ind:'supertrend',b:'Línea que va <b>debajo</b> del precio cuando la tendencia es alcista y <b>encima</b> cuando es bajista. Cambia de lado cuando la tendencia se da vuelta.',h:['Usalo como filtro: solo long con Supertrend alcista, solo short con bajista.','La línea sirve como stop dinámico.','En mercados de rango da muchas señales falsas: combinalo con ADX.'],x:['e4','q_st']},
 ema:{g:'Indicadores',t:'〰️ Medias móviles (EMA)',ind:'ema',b:'Promedian el precio dando más peso a lo reciente. Las rápidas (9, 21) sobre las lentas (50, 200) = alcista. El precio sobre la EMA 200 = mercado alcista de fondo.',h:['En tendencia alcista, los retrocesos a la EMA 21 o 50 son zonas de entrada.','Cruce de la rápida sobre la lenta = posible inicio de tendencia (llega tarde, pero confirma).','Es la base de la regla de TRADING: EMA 21 > 50 y precio > EMA 200.'],x:['e5','q_ema']},
 bollinger:{g:'Indicadores',t:'🎚 Bandas de Bollinger',ind:'bollinger',b:'Media de 20 velas ± 2 desvíos. Contienen la mayor parte del movimiento. Bandas muy juntas = poca volatilidad (suele venir un movimiento fuerte).',h:['En tendencia alcista, un toque a la banda inferior es una oportunidad de compra (y al revés en bajista).','Ojo: en tendencias fuertes el precio "camina" por la banda; no shortees solo porque tocó la superior.','Es la base de SHOOTER: cierre fuera de la banda con RSI extremo y tendencia a favor.'],x:['e7','q_bb']},
 ichimoku:{g:'Indicadores',t:'☁️ Ichimoku',ind:'ichimoku',b:'La nube resume tendencia y soportes. Precio <b>sobre</b> la nube = alcista; <b>debajo</b> = bajista; <b>dentro</b> = indecisión.',h:['Buscá long cuando el precio está sobre la nube y retrocede hacia ella.','Una nube gruesa es un soporte fuerte; una fina se rompe fácil.'],x:['q_ichi']},
 vwap:{g:'Indicadores',t:'⚖️ VWAP diario',ind:'vwap',b:'Precio promedio del día ponderado por volumen: lo que pagó en promedio todo el mercado. Las bandas ±σ marcan extremos.',h:['Sobre el VWAP dominan los compradores; debajo, los vendedores.','Rebotes en el VWAP a favor de la tendencia son buenas entradas de corto plazo.','En las bandas ±2σ el precio está estirado: no entres a favor ahí.'],x:['q_vwap']},
 sop:{g:'Indicadores',t:'🧱 Soportes y resistencias fuertes',ind:'sop',b:'Estudia todas las velas de la temporalidad elegida y marca los niveles donde el precio llegó varias veces y se frenó: soportes (verde, debajo del precio) y resistencias (rojo, arriba). Cuenta los toques y los falsos quiebres (la mecha pasa pero la vela vuelve). Más grueso = más fuerte.',h:['Un soporte con muchos toques es buen lugar para buscar LONG; si se quiebra con cierre, suele volverse resistencia.','Poné el stop un poco más allá de la franja, no justo en la línea: los falsos quiebres barren esos stops.'],x:[]},
 vprofile:{g:'Indicadores',t:'📊 Perfil de volumen',ind:'vprofile',b:'Barras horizontales con el volumen operado en cada precio. El nivel con más volumen (POC) actúa como imán y soporte o resistencia.',h:['Zonas de mucho volumen frenan el precio: buenos lugares para entrar o tomar ganancia.','Zonas de poco volumen se atraviesan rápido: no pongas el stop en el medio de una.'],x:['q_vp']},
 smc:{g:'Indicadores',t:'🟪 Zonas Smart Money',ind:'smc',b:'FVG: huecos que dejó un movimiento muy rápido; el precio suele volver a llenarlos. Order block: la última vela en contra antes de un impulso fuerte; suele frenar al precio cuando vuelve.',h:['Verde / violeta = zona de compra (soporte). Rojo / naranja = zona de venta (resistencia).','Sirven para ubicar la entrada o el stop, no para entrar solas.'],x:[]},
 esc:{g:'Indicadores',t:'🪜 Escalones de probabilidad',ind:'esc',b:'Marca escalones arriba (verdes) y abajo (rojos) desde el cierre de la última vela (quedan fijos hasta que cierra la vela siguiente), con la probabilidad de que el precio LLEGUE a cada uno en las próximas 12 velas. Sale de la historia de esta misma moneda y temporalidad: por ejemplo "65 %" quiere decir que, en el pasado, el precio llegó hasta ahí 65 de cada 100 veces.',h:['Probado fuera de la muestra en 20 criptos: lo prometido se cumplió casi exacto en 15 min (error medio 0,6 puntos) y 1 h (1,1); en 4 h 1,3 y en 1 día 3,6 (ahí pesa más si el mercado viene en tendencia).','Dice hasta dónde suele llegar, NO que el precio vaya a frenar ahí: eso lo medimos con soportes, volumen y números redondos y no tiene ventaja.','Los dos lados se miran por separado: que el verde de 50 % y el rojo de 50 % sean igual de probables no dice cuál pasa primero.'],x:[]},
 cap:{g:'Indicadores',t:'🟩 Capitulación (rebote)',ind:'cap',b:'Indicador propio de CRIPTO-LIVE. Marca la vela DIARIA donde el pánico se agota: RSI 14 por debajo de 30, el precio muy por debajo de su promedio (Bollinger −1,5) y una mecha larga abajo (los compradores la levantaron desde el mínimo). Probado en 30 criptos de 2020 a 2026: 73 % de las veces el precio subió 1,5 ATR antes de bajar 1,5 ATR (lo normal es 50 %); en el peor año, 65 %. Ojo: salió de comparar unas 700 combinaciones, son solo 155 señales y no descuenta comisiones, así que en vivo probablemente acierte menos. Desde el 17/11/2026 se anota cada señal real para medirlo.',h:['Aparece poco: unas 2 o 3 veces por año en cada moneda. Funciona en vela de 1 día y en cripto; en 4 h o 12 h no sirve.','Las líneas punteadas son el objetivo (+1,5 ATR, verde) y el stop (−1,5 ATR, rojo). No acierta siempre: 1 de cada 4 sale mal, usá stop.'],x:[]},
 div:{g:'Indicadores',t:'🟨 Divergencias de RSI',ind:'div',b:'El precio hace un mínimo (o máximo) nuevo, pero el RSI no lo acompaña: el movimiento pierde fuerza y puede girar.',h:['div ▲ verde: la caída pierde fuerza (posible rebote).','div ▼ roja: la suba pierde fuerza. Aparecen 3 velas después del giro, para confirmarlo.'],x:[]},
 fib:{g:'Indicadores',t:'🌀 Fibonacci automático',ind:'fib',b:'Marca retrocesos de la última gran onda: 38,2 %, 50 % y 61,8 % son los más usados.',h:['En tendencia, esperá que el precio retroceda a 50–61,8 % y entrá a favor con el stop debajo del 78,6 %.','Si rompe el 78,6 %, la onda probablemente terminó.'],x:['q_fib']},
 liq:{g:'Indicadores',t:'🧲 Zonas de liquidación',ind:'liq',b:'Bandas donde se liquidarían muchos apalancados (verde = longs abajo, rojo = shorts arriba). El precio suele ir a buscarlas porque ahí hay órdenes forzadas.',h:['Usalas como <b>objetivo</b>: si hay una zona grande de shorts arriba, el precio tiene un imán hacia arriba.','No entres solo por una zona: confirmá la dirección con la tendencia.'],x:['q_liq']},
 rsi:{g:'Indicadores',t:'🔮 RSI (14)',ind:'rsi',b:'Mide la fuerza de las subas contra las bajas, de 0 a 100. Sobre 70 = sobrecompra; bajo 30 = sobreventa.',h:['En tendencia alcista, un RSI que baja a 40–50 marca un retroceso para comprar (así entra TRADING).','Sobrecompra no significa "shortear": en tendencias fuertes el RSI puede quedarse arriba mucho tiempo.','Divergencia: precio hace un máximo más alto y el RSI no = la suba se debilita.'],x:['e5','q_rsi']},
 macd:{g:'Indicadores',t:'📉 MACD',ind:'macd',b:'Diferencia entre dos medias (12 y 26) y su señal (9). El histograma muestra si el impulso crece o se apaga.',h:['MACD sobre la señal y el histograma creciendo = impulso alcista.','Los cruces que pasan debajo de cero y a favor de la tendencia son los más confiables.'],x:['e8','q_macd']},
 kon:{g:'Indicadores',t:'🔷 MACD Konkorde',ind:'kon',b:'Dos líneas: <b>azul</b> = tendencia (combina RSI, flujo de dinero y bandas) y <b>roja</b> = su media. Azul sobre roja = la fuerza va hacia arriba.',h:['Usalo como confirmación: entrá long cuando la azul cruza sobre la roja a favor de la tendencia.','Si la azul cae debajo de la roja estando en ganancia, considerá asegurar.'],x:['q_kon']},
 adx:{g:'Indicadores',t:'💪 ADX / DMI',ind:'adx',b:'ADX mide la <b>fuerza</b> de la tendencia (no la dirección): sobre 25 fuerte, bajo 20 rango. +DI sobre −DI = dominan los compradores.',h:['Operá a favor de la tendencia cuando ADX ≥ 25 (así filtra TRADING+).','Con ADX bajo 20 evitá las estrategias de tendencia: el precio va de lado.'],x:['e6','q_adx']},
 stochrsi:{g:'Indicadores',t:'⚡ Stoch RSI',ind:'stochrsi',b:'Un RSI del RSI: muy rápido. Cruces bajo 20 o sobre 80 marcan giros de corto plazo.',h:['Útil para afinar la entrada en SHOOTER: comprá cuando cruza hacia arriba desde menos de 20 en tendencia alcista.','Solo, da muchísimas señales falsas.'],x:['q_stoch']},
 cvd:{g:'Indicadores',t:'🌊 CVD (flujo de órdenes)',ind:'cvd',b:'Suma compras agresivas menos ventas agresivas del día. Muestra quién empuja de verdad.',h:['Precio sube y CVD sube = suba sana.','Precio sube y CVD baja = suba débil (divergencia): cuidado con los longs.'],x:['q_cvd']},
 gauge:{g:'Paneles',t:'🌡 Termómetro de tendencia',b:'Resume todos los factores en un número de 0 a 100: ≥ 70 alcista, ≤ 30 bajista, en el medio neutral.',h:['Operá a favor del termómetro: long con 70 o más, short con 30 o menos.','En la zona neutral (40–60) mejor esperar.'],x:['q_gauge']},
 fac:{g:'Paneles',t:'📋 Qué dice cada factor',b:'La tabla al lado del termómetro muestra cada indicador, si está a favor o en contra y su peso.',h:['Buscá que la mayoría coincida. Si los de más peso están en contra, no entres.','Mirá también noticias y "manos fuertes" en la tabla: pueden cambiar el panorama.'],x:['q_fac']},
 sig:{g:'Paneles',t:'🎯 Señales',b:'Cada tarjeta trae dirección, zona de entrada, 3 objetivos, stop, salvavidas y el % de acierto histórico.',h:['Entrá solo dentro de la zona de entrada; si el precio ya se fue, no la persigas.','Cerrá 1/3 en cada objetivo y pasá el stop a la entrada al tocar el primero.','El aviso de color de la tarjeta te dice qué hacer en cada momento.'],x:['e9','q_sig']},
 ll:{g:'Paneles',t:'🛟 Salvavidas',b:'Si el precio va en contra hasta la zona del salvavidas y los datos siguen a favor, se agrega medio margen: mejora la entrada promedio y aleja la liquidación.',h:['Solo usalo si los indicadores siguen confirmando la dirección.','Nunca agregues margen "por las dudas" sin un plan: es la forma más rápida de perder más.'],x:['q_ll']},
 pil:{g:'Paneles',t:'🧭 Pilotear',b:'Cargás una operación real tuya y cada 15 s la página te dice si mantener, asegurar, salir o poner un salvavidas.',h:['Cargá la operación apenas la abrís en el exchange.','Hacé caso a los avisos 🚨 y ⛔: son los que te evitan liquidaciones.'],x:['q_pil']},
 int:{g:'Paneles',t:'🧠 Inteligencia',b:'Registro en vivo de las señales, régimen de mercado (BTC o altcoins), monedas que suben y órdenes grandes (ballenas).',h:['Si el régimen dice "altseason", las alts suelen moverse más que BTC.','Órdenes grandes en una dirección confirman el movimiento.'],x:['q_int']},
 lq:{g:'Paneles',t:'🔥 Mapa de liquidaciones',b:'Muestra cuánto dinero se liquidaría en cada nivel de precio y las liquidaciones en vivo.',h:['Los niveles con mucho dinero son objetivos probables.','Una cascada de liquidaciones suele marcar el final de un movimiento brusco.'],x:['q_liq']},
 news:{g:'Paneles',t:'📰 Noticias',b:'Las noticias más relevantes de cripto, macro y regulación, con su efecto probable.',h:['Antes de un dato macro fuerte (tasa de la Fed, inflación) bajá el tamaño o no operes.','Una noticia muy negativa puede romper cualquier análisis técnico.'],x:['q_news']},
 vbar:{g:'Paneles',t:'🟢🔴 Barra caro / barato',b:'Debajo del buscador: monedas muy baratas (verde) o muy caras con giro confirmado (rojo) para su propio último año.',h:['Barato: posible rebote; buscá confirmación en el gráfico antes de entrar.','Caro con borde punteado: todavía sube, no lo shortees aún.'],x:['q_vbar']},
 'm-medio':{g:'Modos',t:'📈 Modo TRADING',b:'Operaciones de 4 horas a días. Señales de retroceso dentro de la tendencia (4H), stop según la volatilidad y objetivos proporcionales al stop.',h:['Ideal si no podés mirar la pantalla todo el día.','La simulación usa ×10 con un stop máximo de 3,6 % y solo opera a favor de BTC.'],x:['e5']},
 'm-x':{g:'Modos',t:'🎯 Modo SHOOTER',b:'Operaciones cortas de 5 min a 4 h. Rebotes desde los extremos de Bollinger con la tendencia de 15m a favor.',h:['Necesita estar atento: la señal dura poco.','Usá Stoch RSI y VWAP para afinar la entrada.'],x:['e7']},
 'm-a':{g:'Modos',t:'🏛 Modo ACCIONES',b:'Acciones de la Bolsa de Nueva York en dólares, con velas diarias.',h:['Los huecos de apertura pueden saltar el stop: usá menos apalancamiento.','Mirá las noticias de la empresa antes de entrar.'],x:['q_gauge']},
 'm-p':{g:'Modos',t:'🛠 Modo PERSONALIZADO',b:'Valores de TRADING con tus propios ajustes de indicadores. Las señales no están calibradas.',h:['Usalo para experimentar, no para operar en serio.','Probá tus ideas acá en el modo entrenamiento antes de usarlas con dinero real.'],x:['q_intro']}
};
const TQ={ // preguntas: q, o opciones, a correcta, w explicación
 q_intro:{q:'Abrís un SHORT en 100 y el precio baja a 95. ¿Qué pasa?',o:['Perdés','Ganás','No cambia nada'],a:1,w:'En short ganás cuando el precio baja.'},
 q_lev:{q:'Con ×20, ¿aproximadamente cuánto en contra te liquida?',o:['20 %','5 %','1 %'],a:1,w:'100 % / 20 = 5 %: con ×20 un 5 % en contra se come el margen.'},
 q_risk:{q:'Saldo 500.000, querés arriesgar 1 % con el stop a 2 %. ¿Tamaño de la posición?',o:['10.000','250.000','500.000'],a:1,w:'Riesgo 5.000 / 2 % = 250.000 de posición (con ×10, 25.000 de margen).'},
 q_tf:{q:'¿Para qué sirve mirar una temporalidad mayor (4H o 1D)?',o:['Para ver la dirección de fondo','Para entrar más rápido','No sirve'],a:0,w:'La grande marca la dirección; la chica, el momento de entrada.'},
 q_trend:{q:'El precio rompe con fuerza una línea de tendencia alcista. ¿Qué conviene?',o:['Comprar más','Dejar de comprar y proteger','Ignorarlo'],a:1,w:'La ruptura puede ser el fin de la tendencia: protegé y no compres más.'},
 q_st:{q:'El Supertrend está debajo del precio (verde). ¿Qué operaciones priorizás?',o:['Long','Short','Ninguna'],a:0,w:'Supertrend debajo = tendencia alcista: priorizá long.'},
 q_ema:{q:'EMA 21 sobre EMA 50 y precio sobre EMA 200 indica…',o:['Tendencia alcista','Tendencia bajista','Rango'],a:0,w:'Medias rápidas arriba y precio sobre la de 200 = alcista.'},
 q_bb:{q:'En plena tendencia alcista el precio toca la banda superior de Bollinger. ¿Conviene shortear?',o:['Sí, siempre','No por eso solo','Sí con ×50'],a:1,w:'En tendencias fuertes el precio camina por la banda: tocar la superior no alcanza para shortear.'},
 q_ichi:{q:'El precio está dentro de la nube de Ichimoku. Significa…',o:['Tendencia fuerte','Indecisión','Sobreventa'],a:1,w:'Dentro de la nube el mercado está indeciso: mejor esperar.'},
 q_vwap:{q:'El precio está sobre el VWAP del día. ¿Quién domina?',o:['Compradores','Vendedores','Nadie'],a:0,w:'Sobre el VWAP el promedio de los compradores del día está en ganancia: dominan ellos.'},
 q_vp:{q:'¿Dónde NO conviene poner el stop según el perfil de volumen?',o:['Detrás de una zona de mucho volumen','En medio de una zona de poco volumen','Lejos de la entrada'],a:1,w:'Las zonas de poco volumen se cruzan rápido: tu stop se toca fácil.'},
 q_fib:{q:'¿Qué retrocesos de Fibonacci se usan más para entrar a favor?',o:['0–10 %','50–61,8 %','150 %'],a:1,w:'Entre 50 y 61,8 % es la zona clásica de retroceso.'},
 q_liq:{q:'Hay una zona grande de liquidaciones de shorts arriba del precio. ¿Qué suele pasar?',o:['El precio tiende a ir a buscarla','El precio no puede subir','Nada'],a:0,w:'Las liquidaciones son órdenes forzadas: funcionan como imán.'},
 q_rsi:{q:'Tendencia alcista y el RSI baja a 45. ¿Qué indica?',o:['Retroceso para comprar','Hay que shortear','Sobrecompra'],a:0,w:'En tendencia alcista, RSI 40–50 marca el retroceso (así entra TRADING).'},
 q_macd:{q:'MACD sobre su señal y el histograma creciendo indica…',o:['Impulso alcista','Impulso bajista','Rango'],a:0,w:'El impulso alcista está ganando fuerza.'},
 q_kon:{q:'En Konkorde la línea azul cruza sobre la roja. ¿Qué indica?',o:['Fuerza compradora','Fuerza vendedora','Nada'],a:0,w:'Azul sobre roja = la tendencia empuja hacia arriba.'},
 q_adx:{q:'ADX en 15. ¿Qué tipo de mercado es?',o:['Tendencia fuerte','Rango / sin tendencia','Pánico'],a:1,w:'ADX bajo 20 = el precio va de lado.'},
 q_stoch:{q:'Stoch RSI cruza hacia arriba desde menos de 20 en tendencia alcista. ¿Qué es?',o:['Posible rebote de corto plazo','Señal de short','Nada'],a:0,w:'Es un giro de corto plazo a favor de la tendencia.'},
 q_cvd:{q:'El precio sube pero el CVD baja. ¿Qué pasa?',o:['Suba sana','Suba débil (divergencia)','No importa'],a:1,w:'Suben sin compras agresivas: la suba es débil.'},
 q_gauge:{q:'El termómetro marca 25. ¿Qué operaciones priorizás?',o:['Long','Short o esperar','Long con ×50'],a:1,w:'≤ 30 es bajista: short o esperar.'},
 q_fac:{q:'La mayoría de los factores están a favor pero los de más peso en contra. ¿Qué hacés?',o:['Entro con todo','Espero o reduzco','Entro al revés'],a:1,w:'Los factores de más peso mandan: mejor esperar.'},
 q_sig:{q:'Una señal tocó el objetivo 1. ¿Qué indica el plan?',o:['Cerrar todo','Cerrar 1/3 y pasar el stop a la entrada','Agregar margen'],a:1,w:'Así lo que queda no puede perder.'},
 q_ll:{q:'¿Cuándo se usa el salvavidas?',o:['Siempre que vaya en contra','Solo si los datos siguen a favor','Nunca'],a:1,w:'Solo si los indicadores siguen confirmando la dirección.'},
 q_pil:{q:'Pilotear te muestra 🚨 SALÍ YA. ¿Qué significa?',o:['Estás cerca de la liquidación','Vas ganando','Nada urgente'],a:0,w:'Estás muy cerca de la liquidación: salí.'},
 q_int:{q:'El régimen de mercado dice "altseason". ¿Qué suele pasar?',o:['Las alts se mueven más que BTC','BTC sube más','Todo baja'],a:0,w:'En altseason el dinero rota hacia las altcoins.'},
 q_news:{q:'Hoy sale el dato de inflación de EE. UU. ¿Qué conviene?',o:['Aumentar el apalancamiento','Bajar el tamaño o esperar','Da igual'],a:1,w:'Los datos macro provocan movimientos bruscos en cualquier dirección.'},
 q_vbar:{q:'Una moneda aparece "caro, todavía sube" (borde punteado). ¿Qué hacés?',o:['Short ya','Esperar el giro','Long con ×50'],a:1,w:'Shortear lo caro sin giro perdió en el backtest: esperá que perfore el mínimo del día anterior.'}
};
const TE={ // ejercicios de práctica: se comprueban solos al abrir (on:'open') o al cerrar (on:'close')
 e1:{t:'Abrí tu primera operación',d:'Elegí una moneda, LONG o SHORT, margen y apalancamiento, y abrí.',on:'open',ok:()=>true},
 e2:{t:'Siempre con stop',d:'Abrí una operación con stop loss.',on:'open',ok:p=>p.sl>0},
 e3:{t:'Arriesgá como máximo el 2 %',d:'Abrí con stop de forma que, si lo toca, pierdas 2 % del saldo o menos.',on:'open',ok:p=>p.sl>0&&trnRiskAt(p)<=.02*p.eq0},
 e4:{t:'A favor del Supertrend',d:'Abrí LONG con el Supertrend de 4H alcista o SHORT con el bajista.',on:'open',ok:(p,s)=>s&&s.st===p.dir},
 e5:{t:'Retroceso dentro de la tendencia',d:'Tendencia 4H alineada (EMA 21 sobre 50 y precio sobre EMA 200 para long; al revés para short) y RSI 14 en retroceso (bajo 50 en long, sobre 50 en short).',on:'open',ok:(p,s)=>s&&(p.dir>0?(s.e21>s.e50&&s.c>s.e200&&s.rsi<50):(s.e21<s.e50&&s.c<s.e200&&s.rsi>50))},
 e6:{t:'Solo con tendencia fuerte',d:'Abrí con ADX 4H de 25 o más y el DMI a favor (+DI arriba en long, −DI arriba en short).',on:'open',ok:(p,s)=>s&&s.adx>=25&&(p.dir>0?s.pdi>s.mdi:s.mdi>s.pdi)},
 e7:{t:'Rebote en la banda de Bollinger',d:'LONG cerca de la banda inferior (4H) con el precio sobre la EMA 200, o SHORT cerca de la superior con el precio debajo.',on:'open',ok:(p,s)=>s&&(p.dir>0?(s.pb<.2&&s.c>s.e200):(s.pb>.8&&s.c<s.e200))},
 e8:{t:'Impulso del MACD a favor',d:'Abrí con el histograma del MACD 4H a favor y creciendo.',on:'open',ok:(p,s)=>s&&p.dir*s.hist>0&&p.dir*(s.hist-s.histP)>0},
 e9:{t:'Seguí una señal',d:'Abrí una operación en la misma moneda y dirección que una señal activa (Señales).',on:'open',ok:p=>Object.values(SIG).some(a=>a.some(x=>x.state==='live'&&x.sym===p.sym&&x.dir===p.dir))},
 e10:{t:'Cerrá con ganancia',d:'Cerrá una operación en positivo (después de comisiones).',on:'close',ok:p=>p.pnl>0},
 e11:{t:'Cobrá con take profit',d:'Abrí con un objetivo (take profit) y dejá que se cierre solo al tocarlo.',on:'close',ok:p=>p.why==='tp'},
 e12:{t:'Apalancamiento prudente',d:'Abrí con ×5 o menos y con stop.',on:'open',ok:p=>p.lev<=5&&p.sl>0},
 e13:{t:'Short en tendencia bajista',d:'Abrí SHORT con Supertrend 4H bajista y el precio debajo de la EMA 200.',on:'open',ok:(p,s)=>s&&p.dir<0&&s.st===-1&&s.c<s.e200}
};
let TR=null;
function trnNew(){return {bal:TRN_START,pos:[],hist:[],done:{},quiz:{},start:Date.now(),peak:TRN_START,low:TRN_START,goal:0};}
try{TR=JSON.parse(localStorage.getItem('cv_train')||'null');}catch(e){}
if(!TR||typeof TR.bal!=='number')TR=trnNew();
function trnSave(cloud){try{localStorage.setItem('cv_train',JSON.stringify(TR));localStorage.setItem('cv_train_t',String(Date.now()));}catch(e){}if(cloud!==false&&typeof cloudSave==='function')cloudSave();}
const trn$=v=>Math.round(v).toLocaleString('es-ES')+' USD',trnS$=v=>(v>=0?'+':'−')+Math.abs(Math.round(v)).toLocaleString('es-ES')+' USD';
const trnPx=s=>tickers[s]&&!tickers[s].kind?tickers[s].c:null;
function trnLiq(p){return p.entry*(1-p.dir*(1/p.lev)*(1-.005));}
function trnUpnl(p,px){return p.notional*p.dir*(px/p.entry-1)-p.notional*TRN_FEE*2;}
function trnRiskAt(p){return p.sl?p.notional*Math.abs(p.sl/p.entry-1)+p.notional*TRN_FEE*2:p.margin;}
function trnEq(){let e=TR.bal;for(const p of TR.pos){const px=trnPx(p.sym)||p.entry;e+=p.margin+Math.max(-p.margin,trnUpnl(p,px));}return e;}
async function trnSnap(sym){try{const cs=await kl(sym,'4h',300);if(cs.length<210)return null;const cc=cs.slice(0,-1);
  return withCandles(cc,()=>{const i=cc.length-1,cl=closes(),A=calcADX(),M=calcMACD();let sm=0,sq=0;for(let j=i-19;j<=i;j++)sm+=cl[j];sm/=20;for(let j=i-19;j<=i;j++)sq+=(cl[j]-sm)**2;const sd=Math.sqrt(sq/20);
    return {c:cs[cs.length-1].close,st:calcST(10,3).dir[i],e21:emaArr(cl,21)[i],e50:emaArr(cl,50)[i],e200:emaArr(cl,200)[i],rsi:calcRSI(14)[i],adx:A.adx[i],pdi:A.pdi[i],mdi:A.mdi[i],hist:M.hist[i],histP:M.hist[i-1],pb:sd?(cl[i]-(sm-2*sd))/(4*sd):.5};});}catch(e){return null;}}
function trnCheck(on,p){const got=[];for(const [k,e] of Object.entries(TE)){if(TR.done[k]||e.on!==on)continue;let ok=false;try{ok=e.ok(p,p.snap);}catch(err){}if(ok){TR.done[k]=Date.now();got.push(e.t);}}
  if(got.length){trnToast('✅ Ejercicio completado: '+got.join(' · '));}return got;}
function trnToast(t){document.querySelectorAll('.trn-toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='trn-toast';d.innerHTML=t;document.body.appendChild(d);setTimeout(()=>d.remove(),6000);}
async function trnOpen(o){const px=trnPx(o.sym);if(!px)return 'Elegí una cripto válida (por ejemplo BTC).';
  if(!(o.margin>0))return 'Poné un margen mayor a 0.';if(o.margin>TR.bal)return 'No te alcanza el saldo disponible.';
  const notional=o.margin*o.lev,fee=notional*TRN_FEE;
  const p={id:'t'+Date.now(),sym:o.sym,dir:o.dir,entry:px,lev:o.lev,margin:o.margin,notional,t:Date.now(),eq0:trnEq()};
  if(o.slp>0)p.sl=px*(1-o.dir*o.slp/100);if(o.tpp>0)p.tp=px*(1+o.dir*o.tpp/100);
  if(p.sl&&o.dir*(p.sl-trnLiq(p))<=0)return 'Tu stop está más allá de la liquidación: acercalo o bajá el apalancamiento.';
  TR.bal-=o.margin;TR.pos.push(p);trnSave();trnRender();
  p.snap=await trnSnap(p.sym);trnCheck('open',p);trnSave();trnRender(true);return '';}
function trnClose(id,why,pxF){const i=TR.pos.findIndex(x=>x.id===id);if(i<0)return;const p=TR.pos[i],px=pxF||trnPx(p.sym)||p.entry;
  let pnl=why==='liq'?-p.margin:trnUpnl(p,px);pnl=Math.max(-p.margin,pnl);
  TR.bal+=p.margin+pnl;TR.pos.splice(i,1);const h={...p,px,pnl,why,closeAt:Date.now()};delete h.snap;TR.hist.unshift(h);TR.hist=TR.hist.slice(0,200);
  trnCheck('close',h);trnSave();trnRender(TRN_TAB==='op');
  const W={tp:'🎯 Take profit',sl:'🛑 Stop loss',liq:'💥 Liquidada',man:'Cerrada'};trnToast(`${W[why]||'Cerrada'} · ${p.sym.replace('USDT','')} ${trnS$(pnl)}`);}
function trnTick(){if(!TR.pos.length)return;let ch=false;
  for(const p of [...TR.pos]){const px=trnPx(p.sym);if(!px)continue;const d=p.dir;
    if(d*(px-trnLiq(p))<=0){trnClose(p.id,'liq',trnLiq(p));ch=true;continue;}
    if(p.sl&&d*(px-p.sl)<=0){trnClose(p.id,'sl',p.sl);ch=true;continue;}
    if(p.tp&&d*(px-p.tp)>=0){trnClose(p.id,'tp',p.tp);ch=true;continue;}}
  const eq=trnEq();if(eq>TR.peak)TR.peak=eq;if(eq<TR.low)TR.low=eq;
  if(!TR.goal&&eq>=TRN_GOAL){TR.goal=Date.now();trnToast('🏆 ¡Objetivo cumplido! Llegaste a '+trn$(TRN_GOAL));trnSave();}
  if(!$('trn').hidden||ch)trnRender(true);trnPill();}
setInterval(trnTick,1500);

/* ---------- interfaz ---------- */
let TRN_TAB='op',TRN_SYM='BTCUSDT',TRN_DIR=1,TRN_LES=null,TRN_Q=null;
(function(){const d=document.createElement('div');d.id='trn';d.hidden=true;d.innerHTML=`<div class="trn-h"><b>📚 Modo entrenamiento</b><span class="trn-eq" id="trnEq"></span><button type="button" class="trn-chart" id="trnChart" title="Ver el gráfico">📈 Gráfico</button><button type="button" class="drw-x" id="trnX" aria-label="Cerrar">✕</button></div><div class="trn-b" id="trnB"></div><nav class="trn-nav" id="trnNav"><button data-tt="op">💹<span>Operar</span></button><button data-tt="ex">🏋️<span>Ejercicios</span></button><button data-tt="le">📖<span>Aprender</span></button><button data-tt="go">🏆<span>Objetivo</span></button></nav>`;document.body.appendChild(d);
  const pill=document.createElement('button');pill.id='trnPill';pill.type='button';pill.hidden=true;document.body.appendChild(pill);pill.onclick=()=>trnShow();
  const pop=document.createElement('div');pop.id='tpop';pop.hidden=true;document.body.appendChild(pop);})();
function trnShow(tab,les){if(tab)TRN_TAB=tab;if(les){TRN_LES=les;}$('trn').hidden=false;$('trnPill').hidden=true;document.body.classList.add('trn-on');if(typeof drawer==='function')drawer(false);trnRender();
  if(les)setTimeout(()=>{const el=document.querySelector(`#trnB [data-les="${les}"]`);if(el)el.scrollIntoView({block:'start'});},50);}
function trnHide(){$('trn').hidden=true;document.body.classList.remove('trn-on');trnPill();}
function trnPill(){const p=$('trnPill');if(!p)return;const on=$('trn').hidden&&(TR.pos.length||window.__trnUsed);p.hidden=!on;if(on){const eq=trnEq();p.innerHTML=`📚 Entrenamiento · ${trn$(eq)}${TR.pos.length?` · ${TR.pos.length} abiertas`:''}`;}}
$('trnX').onclick=()=>{window.__trnUsed=false;trnHide();};
$('trnChart').onclick=()=>{window.__trnUsed=true;if(mode==='a')applyMode('medio');if(TRN_SYM&&symbol!==TRN_SYM&&tickers[TRN_SYM])select(TRN_SYM);trnHide();if(typeof setView==='function')setView('main');$('chartWrap').scrollIntoView({block:'start'});};
$('trnNav').onclick=e=>{const b=e.target.closest('[data-tt]');if(!b)return;TRN_TAB=b.dataset.tt;TRN_Q=null;trnRender();$('trnB').scrollTop=0;};
function trnRender(soft){const el=$('trnB');if(!el||$('trn').hidden)return;const eq=trnEq();
  $('trnEq').innerHTML=`<small>Patrimonio</small>${trn$(eq)} <span class="${eq>=TRN_START?'up':'dn'}">${trnS$(eq-TRN_START)}</span>`;
  document.querySelectorAll('#trnNav [data-tt]').forEach(b=>b.classList.toggle('on',b.dataset.tt===TRN_TAB));
  if(soft&&TRN_TAB==='op'){const box=$('trnPos');if(box)box.innerHTML=trnPosHTML();const tp=$('trnTip');if(tp)tp.innerHTML=trnTipHTML();trnPrev();return;}
  if(soft&&TRN_TAB!=='op'&&TRN_TAB!=='go')return;
  if(soft&&document.activeElement&&el.contains(document.activeElement))return;
  el.innerHTML=TRN_TAB==='op'?trnOpHTML():TRN_TAB==='ex'?trnExHTML():TRN_TAB==='le'?trnLeHTML():trnGoHTML();
  if(TRN_TAB==='op')trnPrev();}
function trnOpHTML(){const pend=Object.keys(TE).filter(k=>!TR.done[k]);const next=pend[0]?TE[pend[0]]:null;
  return `<div id="trnTip">${trnTipHTML()}</div>
  <div class="trn-card"><div class="trn-row"><label>Cripto<input id="trnSym" list="trnList" value="${TRN_SYM.replace('USDT','')}" autocomplete="off" placeholder="BTC, ETH, SOL…"></label><datalist id="trnList">${Object.values(tickers).filter(t=>!t.kind&&/USDT$/.test(t.s)&&!STABLE.test(t.s)).sort((a,b)=>b.q-a.q).slice(0,120).map(t=>`<option value="${t.s.replace('USDT','')}">`).join('')}</datalist><div class="trn-px" id="trnPx"></div></div>
  <div class="trn-dir"><button type="button" data-dir="1" class="${TRN_DIR>0?'on long':''}">▲ LONG<small>gana si sube</small></button><button type="button" data-dir="-1" class="${TRN_DIR<0?'on short':''}">▼ SHORT<small>gana si baja</small></button></div>
  <div class="trn-row"><label>Margen (USD)<input id="trnM" type="number" min="10" step="100" value="${Math.min(10000,Math.floor(TR.bal))}"></label><label>Apalancamiento <b id="trnLv">×5</b><input id="trnL" type="range" min="1" max="50" value="5"></label></div>
  <div class="trn-row"><label>Stop loss (% desde la entrada)<input id="trnSL" type="number" min="0" step="0.1" value="3" placeholder="vacío = sin stop"></label><label>Take profit (%)<input id="trnTP" type="number" min="0" step="0.1" value="3" placeholder="vacío = sin objetivo"></label></div>
  <div class="trn-prev" id="trnPrev"></div><div class="trn-err" id="trnErr"></div>
  <button type="button" class="trn-go" id="trnGo">Abrir operación</button>
  <div class="mut" style="font-size:11px;margin-top:6px">Disponible: ${trn$(TR.bal)} · comisión 0,04 % por lado · precios reales en vivo de Binance · dinero ficticio</div></div>
  <h4 class="trn-h4">Operaciones abiertas</h4><div id="trnPos">${trnPosHTML()}</div>
  <h4 class="trn-h4">Historial</h4>${TR.hist.length?TR.hist.slice(0,15).map(h=>`<div class="trn-hr"><span>${h.dir>0?'▲':'▼'} ${h.sym.replace('USDT','')} ×${h.lev}</span><span class="mut">${({tp:'objetivo',sl:'stop',liq:'liquidada',man:'manual'})[h.why]||''}</span><b class="${h.pnl>=0?'up':'dn'}">${trnS$(h.pnl)}</b></div>`).join(''):'<div class="mut">Todavía no cerraste operaciones.</div>'}`;}
function trnTipHTML(){const k=Object.keys(TE).find(k=>!TR.done[k]),n=k?TE[k]:null;return n?`<div class="trn-tip">🏋️ <b>Próximo ejercicio:</b> ${n.t}. <span class="mut">${n.d}</span></div>`:'<div class="trn-tip">🏆 Completaste todos los ejercicios de práctica. Ahora apuntá al objetivo: 550.000 USD sin bajar de 450.000.</div>';}
function trnPosHTML(){if(!TR.pos.length)return '<div class="mut">No tenés operaciones abiertas.</div>';
  return TR.pos.map(p=>{const px=trnPx(p.sym)||p.entry,u=Math.max(-p.margin,trnUpnl(p,px)),pc=u/p.margin*100,liq=trnLiq(p);
    return `<div class="trn-pos ${p.dir>0?'long':'short'}"><div class="trn-ph"><b>${p.dir>0?'▲ LONG':'▼ SHORT'} ${p.sym.replace('USDT','')}</b><span>×${p.lev} · margen ${trn$(p.margin)}</span><b class="${u>=0?'up':'dn'}">${trnS$(u)} (${pc>=0?'+':''}${pc.toFixed(1)} %)</b></div>
    <div class="trn-pg"><span>Entrada</span><b>${fp(p.entry)}</b><span>Ahora</span><b>${fp(px)}</b><span>Stop</span><b class="dn">${p.sl?fp(p.sl):'—'}</b><span>Objetivo</span><b class="up">${p.tp?fp(p.tp):'—'}</b><span>Liquidación</span><b style="color:#ff9800">${fp(liq)} (${(Math.abs(liq/px-1)*100).toFixed(1)} %)</b></div>
    <div class="trn-pa"><button type="button" data-cl="${p.id}">Cerrar ahora</button><button type="button" data-see="${p.sym}">Ver en el gráfico</button></div></div>`;}).join('');}
function trnPrev(){const el=$('trnPrev');if(!el)return;const sym=trnSymVal(),px=trnPx(sym),m=+($('trnM')||{}).value||0,l=+($('trnL')||{}).value||1,sl=+($('trnSL')||{}).value||0,tp=+($('trnTP')||{}).value||0;
  if($('trnLv'))$('trnLv').textContent='×'+l;const pe=$('trnPx');if(pe)pe.innerHTML=px?`<b>${fp(px)}</b><small class="${(tickers[sym].p||0)>=0?'up':'dn'}">${fpct(tickers[sym].p||0)} 24h</small>`:'<span class="mut">moneda no encontrada</span>';
  if(!px||!m){el.innerHTML='';return;}const p={entry:px,dir:TRN_DIR,lev:l,margin:m,notional:m*l};if(sl)p.sl=px*(1-TRN_DIR*sl/100);
  const liq=trnLiq(p),risk=trnRiskAt(p),eq=trnEq(),rp=risk/eq*100,win=tp?p.notional*tp/100-p.notional*TRN_FEE*2:null;
  el.innerHTML=`<span>Posición</span><b>${trn$(p.notional)}</b><span>Liquidación</span><b style="color:#ff9800">${fp(liq)} (a ${(100/l*.995).toFixed(1)} %)</b><span>Si toca el stop</span><b class="dn">${sl?'−'+trn$(risk)+' ('+rp.toFixed(1)+' % del saldo)':'perdés hasta todo el margen'}</b><span>Si toca el objetivo</span><b class="up">${win!=null?'+'+trn$(win):'—'}</b>${sl&&rp>2?'<div class="trn-warn">⚠ Estás arriesgando más del 2 % del saldo.</div>':''}${sl&&TRN_DIR*(p.sl-liq)<=0?'<div class="trn-warn">⚠ El stop está más allá de la liquidación.</div>':''}${!sl?'<div class="trn-warn">⚠ Sin stop: una mala racha te puede liquidar.</div>':''}`;}
function trnSymVal(){const v=(($('trnSym')||{}).value||'').trim().toUpperCase().replace(/[\/\s]|USDT$/g,'');return v?v+'USDT':TRN_SYM;}
function trnExHTML(){if(TRN_Q)return trnQuizHTML(TRN_Q);const n=Object.keys(TE).length+Object.keys(TQ).length,d=Object.keys(TR.done).length+Object.keys(TR.quiz).filter(k=>TR.quiz[k]).length;
  return `<div class="trn-tip">Completaste <b>${d}</b> de <b>${n}</b>. Los de práctica se comprueban solos cuando abrís o cerrás una operación en <b>Operar</b>; las preguntas se responden acá.</div>
  <h4 class="trn-h4">Práctica con operaciones</h4>${Object.entries(TE).map(([k,e])=>`<div class="trn-ex ${TR.done[k]?'ok':''}"><b>${TR.done[k]?'✅':'⬜'} ${e.t}</b><small>${e.d}</small>${TR.done[k]?'':`<button type="button" data-goop="${k}">Ir a operar</button>`}</div>`).join('')}
  <h4 class="trn-h4">Preguntas</h4>${Object.entries(TQ).map(([k,q])=>`<div class="trn-ex ${TR.quiz[k]?'ok':''}"><b>${TR.quiz[k]?'✅':'❔'} ${q.q}</b><button type="button" data-quiz="${k}">${TR.quiz[k]?'Repasar':'Responder'}</button></div>`).join('')}`;}
function trnQuizHTML(k){const q=TQ[k],a=window.__trnAns;return `<button type="button" class="trn-back" data-back="1">← Volver</button><div class="trn-card"><b style="font-size:15px">${q.q}</b><div class="trn-opts">${q.o.map((o,i)=>`<button type="button" data-ans="${i}" class="${a!=null?(i===q.a?'ok':i===a?'bad':''):''}">${o}</button>`).join('')}</div>${a!=null?`<div class="trn-tip">${a===q.a?'✅ ¡Correcto!':'❌ No.'} ${q.w}</div>`:''}${(()=>{const l=Object.keys(TL).find(x=>TL[x].x.includes(k));return l?`<button type="button" class="trn-link" data-les="${l}" data-open="1">📖 Ver la lección: ${TL[l].t}</button>`:'';})()}</div>`;}
function trnLeHTML(){const G={};for(const [k,l] of Object.entries(TL))(G[l.g]=G[l.g]||[]).push([k,l]);
  return Object.entries(G).map(([g,arr])=>`<h4 class="trn-h4">${g}</h4>${arr.map(([k,l])=>`<details class="trn-le" data-les="${k}" ${TRN_LES===k?'open':''}><summary>${l.t}${l.x.every(x=>TR.done[x]||TR.quiz[x])?' <span class="up">✓</span>':''}</summary><div><p>${l.b}</p><b>Cómo usarlo para entrar</b><ul>${l.h.map(x=>`<li>${x}</li>`).join('')}</ul><div class="trn-pa">${l.ind?`<button type="button" data-showind="${l.ind}">👁 Verlo en el gráfico</button>`:''}${l.x.map(x=>TE[x]?`<button type="button" data-goop="${x}">🏋️ ${TE[x].t}</button>`:`<button type="button" data-quiz="${x}">❔ Pregunta</button>`).join('')}</div></div></details>`).join('')}`).join('');}
function trnGoHTML(){const eq=trnEq(),pr=Math.max(0,Math.min(100,(eq-TRN_START)/(TRN_GOAL-TRN_START)*100)),cl=TR.hist,w=cl.filter(h=>h.pnl>0).length,ex=Object.keys(TR.done).length,qz=Object.keys(TR.quiz).filter(k=>TR.quiz[k]).length;
  const dd=TR.peak?((TR.peak-TR.low)/TR.peak*100):0,lvl=ex+qz>=30?'🥇 Avanzado':ex+qz>=15?'🥈 Intermedio':ex+qz>=5?'🥉 Aprendiz':'🌱 Principiante';
  return `<div class="trn-card"><b style="font-size:16px">🏆 Objetivo</b><p>Llegá a <b>${trn$(TRN_GOAL)}</b> (+10 %) sin que tu patrimonio baje de <b>${trn$(TRN_FLOOR)}</b>, completando los ejercicios. Es lo que haría un trader disciplinado: ganar despacio y no quemar la cuenta.</p>
  <div class="trn-bar"><i style="width:${pr}%"></i></div><div class="mut" style="font-size:12px">${trn$(eq)} de ${trn$(TRN_GOAL)} · ${TR.goal?'✅ cumplido el '+fdate(TR.goal):eq<TRN_FLOOR?'⚠ bajaste del piso: reiniciá y probá con menos riesgo':pr.toFixed(0)+' %'}</div></div>
  <div class="trn-stats"><div><small>Nivel</small><b>${lvl}</b></div><div><small>Ejercicios</small><b>${ex}/${Object.keys(TE).length}</b></div><div><small>Preguntas</small><b>${qz}/${Object.keys(TQ).length}</b></div><div><small>Operaciones cerradas</small><b>${cl.length}</b></div><div><small>Ganadas</small><b>${cl.length?Math.round(w/cl.length*100)+' %':'—'}</b></div><div><small>Caída máxima</small><b>${dd.toFixed(1)} %</b></div></div>
  <div class="trn-tip">💡 Consejo: primero leé <b>Aprender</b>, después hacé los ejercicios en orden. Cuando ganes de forma constante con riesgo de 1–2 % por operación, recién ahí pensá en dinero real.</div>
  <button type="button" class="trn-reset" id="trnReset">↺ Reiniciar con 500.000 USD</button>`;}
$('trnB').addEventListener('click',async e=>{const t=e.target;
  const dir=t.closest('[data-dir]');if(dir){TRN_DIR=+dir.dataset.dir;document.querySelectorAll('.trn-dir [data-dir]').forEach(b=>{const on=+b.dataset.dir===TRN_DIR;b.classList.toggle('on',on);b.classList.toggle('long',on&&TRN_DIR>0);b.classList.toggle('short',on&&TRN_DIR<0);});trnPrev();return;}
  if(t.closest('#trnGo')){TRN_SYM=trnSymVal();const err=await trnOpen({sym:TRN_SYM,dir:TRN_DIR,margin:+$('trnM').value,lev:+$('trnL').value,slp:+$('trnSL').value||0,tpp:+$('trnTP').value||0});if(err&&$('trnErr'))$('trnErr').textContent=err;return;}
  const cl=t.closest('[data-cl]');if(cl){trnClose(cl.dataset.cl,'man');return;}
  const see=t.closest('[data-see]');if(see){TRN_SYM=see.dataset.see;$('trnChart').click();return;}
  const go=t.closest('[data-goop]');if(go){TRN_TAB='op';TRN_Q=null;trnRender();trnToast('🏋️ '+TE[go.dataset.goop].t+': '+TE[go.dataset.goop].d);return;}
  const qz=t.closest('[data-quiz]');if(qz){TRN_TAB='ex';TRN_Q=qz.dataset.quiz;window.__trnAns=null;trnRender();$('trnB').scrollTop=0;return;}
  const an=t.closest('[data-ans]');if(an&&TRN_Q&&window.__trnAns==null){window.__trnAns=+an.dataset.ans;if(window.__trnAns===TQ[TRN_Q].a){TR.quiz[TRN_Q]=Date.now();trnSave();}trnRender();return;}
  if(t.closest('[data-back]')){TRN_Q=null;trnRender();return;}
  const lo=t.closest('[data-open][data-les]');if(lo){TRN_TAB='le';TRN_Q=null;TRN_LES=lo.dataset.les;trnRender();setTimeout(()=>{const x=document.querySelector(`#trnB details[data-les="${TRN_LES}"]`);if(x)x.scrollIntoView({block:'start'});},30);return;}
  const si=t.closest('[data-showind]');if(si){const k=si.dataset.showind;if(mode==='a')applyMode('medio');if(!MODES[mode].inds.includes(k))applyMode('medio');if(!active.has(k)){const b=document.querySelector(`#inds [data-ind="${k}"]`);if(b)b.click();}window.__trnUsed=true;trnHide();if(typeof setView==='function')setView('main');$('chartWrap').scrollIntoView({block:'start'});trnToast('👁 '+IND[k].name+' activado en el gráfico. Tocá "📚 Entrenamiento" abajo para volver.');return;}
  if(t.closest('#trnReset')){if(TR.pos.length&&!confirm('Tenés operaciones abiertas: se cierran y vuelve todo a 500.000 USD. ¿Seguir?'))return;const keep={done:TR.done,quiz:TR.quiz};TR=trnNew();TR.done=keep.done;TR.quiz=keep.quiz;trnSave();trnRender();return;}
});
$('trnB').addEventListener('input',e=>{if(e.target.closest('#trnSym,#trnM,#trnL,#trnSL,#trnTP'))trnPrev();});
$('trnB').addEventListener('change',e=>{if(e.target.id==='trnSym'){TRN_SYM=trnSymVal();trnPrev();}});
/* posiciones de entrenamiento dibujadas en el gráfico principal */
let TRNL={lines:[],key:''};
setInterval(()=>{try{const ps=TR.pos.filter(p=>p.sym===symbol),key=ps.map(p=>p.id+(p.sl||0)+(p.tp||0)).join('|')+symbol;if(key===TRNL.key)return;
  TRNL.lines.forEach(l=>{try{series.removePriceLine(l)}catch(e){}});TRNL.lines=[];TRNL.key=key;const LS=LightweightCharts.LineStyle;
  for(const p of ps){const add=(price,color,title,st)=>{if(price>0)TRNL.lines.push(series.createPriceLine({price,color,lineWidth:2,lineStyle:st,axisLabelVisible:true,title}));};
    add(p.entry,'#90caf9','📚 Entrada',LS.Solid);add(p.sl,'#ff1744','📚 Stop',LS.Dashed);add(p.tp,'#00e676','📚 Objetivo',LS.Dashed);add(trnLiq(p),'#ff9800','📚 Liquidación',LS.Dotted);}}catch(e){}},2500);

/* ---------- acceso desde la barra lateral ---------- */
{const pd=$('pilDrw');if(pd){const b=document.createElement('button');b.type='button';b.className='mcard trn-m';b.id='trnDrw';b.innerHTML='<b>📚 Modo entrenamiento</b><small>500.000 USD ficticios para operar con apalancamiento en tiempo real, lecciones de cada indicador, ejercicios y un objetivo</small>';pd.after(b);b.onclick=()=>trnShow();}}

/* ---------- "cómo usarlo" + acceso directo a entrenar desde cada ⓘ, cada indicador y cada modo ---------- */
const TRN_MAP={chart:'chart',fac:'fac',gauge:'gauge',int:'int',lq:'lq',news:'news',pos:'risk',sig:'sig',vbarInfo:'vbar'};
function trnPop(k){const l=TL[k];if(!l)return;const p=$('tpop');p.innerHTML=`<div class="tpop-c"><b>${l.t}</b><p>${l.b}</p><b>Cómo usarlo</b><ul>${l.h.map(x=>`<li>${x}</li>`).join('')}</ul><div class="trn-pa"><button type="button" class="pri" data-tgo="${k}">📚 Entrenar esto</button><button type="button" data-tx="1">Cerrar</button></div></div>`;p.hidden=false;}
$('tpop').onclick=e=>{const g=e.target.closest('[data-tgo]');if(g){$('tpop').hidden=true;trnShow('le',g.dataset.tgo);return;}if(e.target.closest('[data-tx]')||e.target.id==='tpop')$('tpop').hidden=true;};
document.addEventListener('click',e=>{const b=e.target.closest('.i-btn');if(!b)return;setTimeout(()=>{const k=b.dataset.i,box=b.closest('section,.dcard,#chartWrap,.jrn,aside')?.querySelector(`.i-box[data-i="${k}"]`)||document.querySelector(`.i-box[data-i="${k}"]`);if(!box||box.hidden)return;
  const les=k==='int'&&typeof INT_T!=='undefined'?({led:'int',reg:'int',sol:'int',big:'int'})[INT_T]||'int':TRN_MAP[k]||'intro';if(box.querySelector('.trn-lk'))return;
  const a=document.createElement('button');a.type='button';a.className='trn-lk';a.dataset.tgo=les;a.innerHTML='📚 Practicar esto en el modo entrenamiento';box.appendChild(a);},0);});
document.addEventListener('click',e=>{const a=e.target.closest('.trn-lk');if(a){e.preventDefault();trnShow('le',a.dataset.tgo);}});
{const pl=$('pilLeg');if(pl&&!pl.querySelector('.trn-lk')){const a=document.createElement('button');a.type='button';a.className='trn-lk';a.dataset.tgo='pil';a.textContent='📚 Practicar en el modo entrenamiento';pl.appendChild(a);}}
/* indicadores: una "i" dentro de cada chip */
{const _rc=renderChips;renderChips=function(){_rc.apply(this,arguments);document.querySelectorAll('#inds .chip[data-ind]').forEach(c=>{if(TL[c.dataset.ind]&&!c.querySelector('.chip-i')){const s=document.createElement('span');s.className='chip-i';s.dataset.ii=c.dataset.ind;s.textContent='i';s.title='Cómo usarlo';c.appendChild(s);}});};}
$('inds').addEventListener('click',e=>{const s=e.target.closest('.chip-i');if(!s)return;e.preventDefault();e.stopImmediatePropagation();trnPop(s.dataset.ii);},true);
renderChips();
/* modos del menú lateral */
document.querySelectorAll('#drwModes .mcard[data-m]').forEach(c=>{if(c.querySelector('.chip-i'))return;const s=document.createElement('span');s.className='chip-i mi';s.dataset.ii='m-'+c.dataset.m;s.textContent='i';s.title='Cómo usar este modo';c.appendChild(s);});
$('drwModes').addEventListener('click',e=>{const s=e.target.closest('.chip-i');if(!s)return;e.preventDefault();e.stopImmediatePropagation();trnPop(s.dataset.ii);},true);

/* ---------- nube: el entrenamiento se guarda en la cuenta ---------- */
{const _cv=cloudViewData;cloudViewData=function(){const o=_cv.apply(this,arguments);try{o.train=JSON.parse(JSON.stringify(TR,(k,v)=>k==='snap'?undefined:v));o.trainT=+(localStorage.getItem('cv_train_t')||0);}catch(e){}return o;};}
{const _ac=applyCloudView;applyCloudView=function(d,nav){_ac.apply(this,arguments);try{if(d.train&&typeof d.train.bal==='number'&&d.trainT>+(localStorage.getItem('cv_train_t')||0)){TR=d.train;TR.pos=TR.pos||[];TR.hist=TR.hist||[];TR.done=TR.done||{};TR.quiz=TR.quiz||{};try{localStorage.setItem('cv_train',JSON.stringify(TR));localStorage.setItem('cv_train_t',String(d.trainT));}catch(e){}trnRender();trnPill();}}catch(e){}};}
setInterval(()=>{if(TR.pos.length)trnSave(false);},30000);
trnPill();

/* =====================================================================
   🧠 IA · panel flotante. Lo que estudia cada día en GitHub (ia.json) lo usa acá en vivo:
   para cada operación abierta (señales de los bots y tus operaciones de PILOTEAR) calcula la probabilidad de que el precio
   siga a favor y decide MANTENER, ASEGURAR o SALIR, sin esperar a los objetivos fijos (y sin cerrar en el 3.º si sigue el impulso).
   ===================================================================== */
const IA_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/ia.json';
var IAM=null,IAOPEN=false,IAST={},IABUSY=false;try{IAST=JSON.parse(localStorage.getItem('cv_ia_st')||'{}')||{};}catch(e){}
const IARES={tr:{tf:'1h',ms:36e5},sh:{tf:'15m',ms:9e5}};
async function iaLoad(){try{const j=await fetchJD(IA_URL+'?t='+Date.now(),{cache:'no-store'});if(j&&j.ver)IAM=j;}catch(e){}if(IAOPEN)iaRender();try{iaSigRender();}catch(e){}}
const iaBars={};
async function iaKl(s,f){const k=s+f,c=iaBars[k];if(c&&Date.now()-c.t<6e4)return c.b;const b=await kl(s,IARES[f].tf,300);iaBars[k]={t:Date.now(),b};return b;}
let iaBtc={t:0,d:0};
async function iaBtcSide(){if(Date.now()-iaBtc.t<5*6e4)return iaBtc.d;try{const b=(await kl('BTCUSDT','1h',80)).slice(0,-1),e=IA._.ema(b.map(x=>x.close),50);iaBtc={t:Date.now(),d:b.at(-1).close>e.at(-1)?1:-1};}catch(e){}return iaBtc.d;}
/* q = {sym, fam ('tr' 1h · 'sh' 3m), dir, entry, sl (fracción), r (objetivos × stop), t (inicio), maxAge} */
async function iaEvalPos(q){const E=IAM&&IAM[q.fam]&&IAM[q.fam].exit;if(!E||!window.IA)return null;
  const R=IARES[q.fam],b=(await iaKl(q.sym,q.fam)).slice(0,-1);if(b.length<80)return null;
  const P=IA.prep(b),j=b.length-1,live=tickers[q.sym]&&tickers[q.sym].c,d=q.dir;let peak=q.entry,hits=0;
  for(const x of b){if(x.t+R.ms<=q.t)continue;peak=d>0?Math.max(peak,x.high):Math.min(peak,x.low);}
  if(live)peak=d>0?Math.max(peak,live):Math.min(peak,live);
  const tps=[1,2,3].map(k=>q.entry*(1+d*k*q.r*q.sl));while(hits<3&&d*(peak-tps[hits])>=0)hits++;
  const age=(b[j].t+R.ms-q.t)/q.maxAge,x=IA.exitX(P,j,{dir:d,entry:q.entry,sl:q.sl,peak,hits,age},await iaBtcSide());
  const p=IA.predict(E.model,x),why=IA.explain(E.model,x,IA.EXIT_F).slice(0,3),c=live||b[j].close,g=d*(c/q.entry-1)*100;
  const safe=hits>=2?tps[hits-2]:hits>=1?q.entry:q.entry*(1-d*q.sl),nb=b.filter(x=>x.t+R.ms>q.t).length,RG=(IAM[q.fam].reglas||{})[q.grp];
  let mode='plan',st,extra=null;
  if(E.activa){mode='ia';st=(E.variant==='C'||E.variant==='D')&&hits===0?'mantener':p<E.theta?(g>0?'asegurar':'salir'):hits>=3?(E.variant!=='D'||p>=(E.hold||.55)?'seguir':'asegurar'):'mantener';if(age>1.5)st=g>0?'asegurar':'salir';}
  else if(RG&&RG.activa){mode='regla';const K=RG.regla;st='mantener';
    if(K.noprog&&hits===0&&nb>=K.noprog)st=g>0?'asegurar':'salir';
    else if(hits>=3&&K.after3==='trail'){st='seguir';const pk=peak-d*K.k*(P.atr[j]||0);extra=d*(pk-safe)>0?pk:safe;}}
  else st=hits>=3?'plan3':'plan';
  return {p,st,mode,hits,g,why,theta:E.theta,safe:extra||safe,tps,age,RG};}
const IALAB={mantener:['👍','MANTENER'],seguir:['🚀','SEGUÍ ADENTRO'],asegurar:['💰','TOMÁ GANANCIA'],salir:['⛔','SALÍ ANTES DEL STOP'],plan:['📋','SEGUÍ EL PLAN DEL BOT'],plan3:['🏁','PLAN CUMPLIDO']};
function iaAdvTxt(a,q){const pp=Math.round(a.p*100),th=Math.round(a.theta*100),gg=(a.g>=0?'+':'')+iaN(a.g,2)+' % del precio';
  if(a.mode==='plan'){const nx=a.hits<3?a.tps[a.hits]:null;return a.st==='plan3'?`Llegó a los 3 objetivos. En las pruebas, quedarse más tiempo no le ganó a cerrar acá. Ganancia ${gg}.`
    :`Próximo objetivo en ${fp(nx)} · stop en ${fp(a.safe)} · ahora ${gg}. La IA todavía no le gana al bot en los meses de prueba, así que por ahora no cambia el plan (su estimación de seguir a favor: ${pp} %, sin valor suficiente).`;}
  if(a.mode==='regla'){const K=a.RG.regla;if(a.st==='seguir')return `Ya pasó el objetivo 3: en vez de cerrar, la IA sigue con un stop móvil a ${K.k} ATR del máximo (ahora en ${fp(a.safe)}). Así le fue mejor que al bot en los meses de prueba.`;
    if(a.st!=='mantener')return `No llegó al objetivo 1 en ${K.noprog} velas: en las pruebas, las que tardan tanto suelen terminar en el stop. Salí ahora (${gg}).`;
    return `Siguiendo la regla que mejor le fue (${gg}). Stop en ${fp(a.safe)}.`;}
  if(a.st==='seguir')return `Ya pasó el objetivo 3: el bot cerraría acá, pero la IA ve que el movimiento sigue (${pp} % de seguir a favor). Mantené con el stop de seguridad en ${fp(a.safe)} y salí cuando la IA avise.`;
  if(a.st==='mantener')return `Probabilidad de seguir a favor ${pp} % (la IA sale bajo ${th} %). Ganancia ahora ${gg}.${a.hits?` Stop de seguridad en ${fp(a.safe)}.`:''}`;
  if(a.st==='asegurar')return `La probabilidad de seguir a favor bajó a ${pp} % (umbral ${th} %): no esperes al próximo objetivo, cerrá ahora con ${gg}.`;
  return `La probabilidad de que se recupere es ${pp} % (umbral ${th} %): salir ahora (${gg}) suele perder menos que esperar al stop.`;}
function iaPositions(){const L=[];
  for(const o of OPS){if(o.state!=='open'||!(o.m==='medio'||o.m==='x'))continue;
    const plus=o.setup==='tp-x',r=o.m==='x'?NEWG.x.r:plus?PLUSG.r:(NEWG.medio.r);
    L.push({key:'op:'+o.id,grp:o.m==='x'?'SHOOTER':plus?'TRADING+':'TRADING',src:o.m==='x'?'SHOOTER':plus?'TRADING+':'TRADING',sym:o.sym,fam:o.m==='x'?'sh':'tr',dir:o.dir,entry:o.ae||o.entry,sl:o.liqD||.03,r,t:o.t,maxAge:SIM[o.m].maxAge,botHit:o.hit});}
  for(const p of PIL){if(p.closed)continue;const P=p.plan||{};L.push({key:'pil:'+p.id,grp:'TRADING',src:'PILOTEAR · tuya × '+p.lev,sym:p.sym,fam:'tr',dir:p.dir,entry:pilAvg(p),sl:P.sl||.03,r:.5,t:p.t,maxAge:7*864e5,mine:true});}
  return L;}
var IALIVE=[];
async function iaTick(force){if(IABUSY||!IAM||!window.IA)return;IABUSY=true;
  try{const L=iaPositions(),out=[];
    for(const q of L){try{const a=await iaEvalPos(q);if(!a)continue;out.push([q,a]);
        const prev=IAST[q.key];if(prev!==a.st){IAST[q.key]=a.st;
          if(prev&&a.mode!=='plan'&&(a.st==='asegurar'||a.st==='salir'||a.st==='seguir')&&typeof notify==='function'){const L2=IALAB[a.st];
            notify(`🧠 IA · ${L2[1]} · ${q.sym.replace('USDT','')} ${q.dir>0?'LONG':'SHORT'} (${q.src})`,iaAdvTxt(a,q),'ia-'+q.key,{sym:q.sym,tf:IARES[q.fam].tf,m:q.fam==='sh'?'x':'medio'});}}}catch(e){}}
    IALIVE=out;const keep=new Set(L.map(q=>q.key));for(const k in IAST)if(!keep.has(k))delete IAST[k];try{localStorage.setItem('cv_ia_st',JSON.stringify(IAST));}catch(e){}
  }finally{IABUSY=false;if(IAOPEN)iaRender();}}
/* puntaje de entrada de las señales vivas */
async function iaEntryScore(s){const f=s.m==='x'?'sh':'tr',E=IAM&&IAM[f]&&IAM[f].entry;if(!E||!window.IA)return null;
  const tf=s.m==='x'?(s.tf||'15m'):'4h',b=(await kl(s.sym,tf,300)).slice(0,-1);if(b.length<80)return null;const P=IA.prep(b),j=b.length-1;
  let btc=0;try{const bb=(await kl('BTCUSDT',tf,80)).slice(0,-1),e=IA._.ema(bb.map(x=>x.close),50);btc=bb.at(-1).close>e.at(-1)?1:-1;}catch(e){}
  const x=IA.entryX(P,j,s.dir,btc),p=IA.predict(E.model,x);return {p,lvl:p>=E.q[2]?'alto':p<=E.q[0]?'bajo':'medio',why:IA.explain(E.model,x,IA.ENTRY_F).slice(0,3)};}
var IASIG={};
async function iaSigTick(){if(!IAM)return;for(const m of ['medio','x'])for(const s of (SIG[m]||[]).filter(x=>x.state==='live')){if(IASIG[s.op])continue;try{IASIG[s.op]=await iaEntryScore({...s,m});}catch(e){}}if(IAOPEN)iaRender();}
const iaN=(v,n=1)=>(+v).toFixed(n).replace('.',','),iaPct=v=>(v>=0?'+':'')+iaN(v)+' %';
/* números con hasta 2 decimales (65,5 · 38,25), sin ceros de más */
const iaD=v=>v==null?'—':(+v).toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:2}),iaPct2=v=>(v>=0?'+':'')+iaD(v)+' %';
/* texto corto con "más" para seguir leyendo; recuerda cuáles abriste aunque la sección se redibuje */
var IAMOPEN=new Set();const iaHash=t=>{let h=0;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return 'k'+(h>>>0).toString(36);};
function iaMas(short,full){if(!full||full===short)return short;const k=iaHash(short),o=IAMOPEN.has(k);
  return `<span class="ia-mw"><span class="ia-s"${o?' hidden':''}>${short}</span><span class="ia-l"${o?'':' hidden'}>${full}</span> <button type="button" class="ia-mas" data-iamas="${k}">${o?'menos':'más'}</button></span>`;}
function iaCut(txt,n){txt=String(txt||'');n=n||70;if(txt.length<=n+10)return esc(txt);return iaMas(esc(txt.slice(0,n).replace(/[\s,;:.(]+\S*$/,''))+'…',esc(txt));}
const iaWhy=w=>w.map(([k,v])=>`${IA.NAMES[k]||k} ${v>=0?'↑':'↓'}`).join(' · ');
function iaImp(list){const top=(list||[]).filter(x=>x[1]>0).slice(0,8),mx=top.length?top[0][1]:1;
  return top.map(([k,v])=>`<div class="ia-bar"><span>${esc(IA.NAMES[k]||k)}</span><i style="width:${Math.max(4,Math.round(v/mx*100))}%"></i></div>`).join('')||'<div class="mut">Todavía sin datos.</div>';}
/* ---------- sección IA (pantalla propia, tonos azul oscuro) ---------- */
/* íconos de la IA: cerebro de circuitos (dos hemisferios con conexiones y nodos), en SVG para que se vea nítido en cualquier tamaño */
const IA_BR_L='M11.4 4.6C10.5 3.5 8.9 3.2 7.7 3.9 6.4 3.8 5.3 4.7 5.2 6 3.9 6.5 3.3 8 3.9 9.2 2.9 10 2.8 11.6 3.7 12.5 3.1 13.7 3.6 15.2 4.8 15.7 4.9 17.2 6.3 18.3 7.8 18 8.6 19.3 10.3 19.7 11.4 18.7Z',
  IA_BR_R='M12.6 4.6C13.5 3.5 15.1 3.2 16.3 3.9 17.6 3.8 18.7 4.7 18.8 6 20.1 6.5 20.7 8 20.1 9.2 21.1 10 21.2 11.6 20.3 12.5 20.9 13.7 20.4 15.2 19.2 15.7 19.1 17.2 17.7 18.3 16.2 18 15.4 19.3 13.7 19.7 12.6 18.7Z',
  IA_BR_C='M11.4 7.6H9.6L8.3 8.9M11.4 11.2H7.2M11.4 14.6H9.9L8.7 15.8M12.6 8.8H14.4L15.7 7.5M12.6 12.4H16.8M12.6 15.4H14.1L15.3 16.6',
  IA_BR_N=[[7.8,9.4],[6.4,11.2],[8.2,16.3],[16.2,7],[17.6,12.4],[15.8,17.1]];
/* ícono de la IA: cerebro de circuitos con degradado azul, halo de luz, rayos que giran y destellos flotando alrededor.
   En tamaños chicos se dibuja más simple para que se entienda. Cada ícono tiene sus propios degradados (ids únicos). */
var IAICN=0;
function iaIco(kind,sz){sz=sz||18;const n=++IAICN,big=sz>=20,C={ia:['#a8e6ff','#3b6cff','#5fb4ff','#e6f6ff'],live:['#a8e6ff','#3b6cff','#5fb4ff','#e6f6ff'],fin:['#ff9a9c','#c0262b','#2ecc71','#ffe3e3']}[kind]||['#a8e6ff','#3b6cff','#5fb4ff','#e6f6ff'];
  const ang=big?[0,30,60,90,120,150,180,210,240,270,300,330]:[45,135,225,315],rays=ang.map((d,i)=>{const r=d*Math.PI/180,r1=big?11.6:12.4,r2=(big?(i%2?14.2:15.4):14.6);
      return `<line x1="${(16+r1*Math.cos(r)).toFixed(2)}" y1="${(16+r1*Math.sin(r)).toFixed(2)}" x2="${(16+r2*Math.cos(r)).toFixed(2)}" y2="${(16+r2*Math.sin(r)).toFixed(2)}" stroke="url(#iy${n})" stroke-width="${big?(i%2?.7:1.05):.9}" stroke-linecap="round"/>`;}).join('');
  const sp=big?[[4.2,9],[27.6,7.4],[29,21],[5.4,24.6],[16,2.2],[22.5,28.8]].map(([x,y],i)=>`<circle class="iap" style="animation-delay:${(i*.45).toFixed(2)}s" cx="${x}" cy="${y}" r="${i%2?.75:1}" fill="${C[3]}"/>`).join(''):'';
  return `<svg class="iaico ${kind}${big?' big':''}" viewBox="0 0 32 32" width="${sz}" height="${sz}" aria-hidden="true"><defs>
    <radialGradient id="ih${n}"><stop offset="0" stop-color="${C[2]}" stop-opacity=".55"/><stop offset=".55" stop-color="${C[2]}" stop-opacity=".16"/><stop offset="1" stop-color="${C[2]}" stop-opacity="0"/></radialGradient>
    <linearGradient id="ib${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C[0]}"/><stop offset="1" stop-color="${C[1]}"/></linearGradient>
    <radialGradient id="iy${n}" gradientUnits="userSpaceOnUse" cx="16" cy="16" r="16"><stop offset=".68" stop-color="${C[2]}" stop-opacity="1"/><stop offset="1" stop-color="${C[2]}" stop-opacity="0"/></radialGradient></defs>
    <circle cx="16" cy="16" r="15.5" fill="url(#ih${n})"/><g class="iar">${rays}</g>${big?`<ellipse class="iao" cx="16" cy="16" rx="14.6" ry="4.6" fill="none" stroke="${C[2]}" stroke-opacity=".45" stroke-width=".55" transform="rotate(-24 16 16)"/>`:''}
    <g transform="translate(4 4)"><path d="${IA_BR_L}" fill="url(#ib${n})" fill-opacity=".28" stroke="url(#ib${n})" stroke-width="1.35" stroke-linejoin="round"/><path d="${IA_BR_R}" fill="url(#ib${n})" fill-opacity=".28" stroke="url(#ib${n})" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="${IA_BR_C}" fill="none" stroke="${C[0]}" stroke-width="1.05" stroke-linecap="round"/>${IA_BR_N.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.1" fill="${C[3]}"/>`).join('')}</g>${sp}
    ${kind==='live'?'<circle class="iaico-dot" cx="27" cy="5" r="3.4" fill="#2ecc71" stroke="#0a111e" stroke-width="1.2"/>':''}</svg>`;}
const IABRAIN=iaIco('ia',18).replace('class="iaico ia','class="iaico br ia');
const IAMODO=r=>r[0]==='x'?'SHOOTER':r[1]==='tp-x'?'TRADING+':'TRADING';
const iaRecs=()=>[...((IAM&&IAM.tr&&IAM.tr.exit&&IAM.tr.exit.ops)||[]),...((IAM&&IAM.sh&&IAM.sh.exit&&IAM.sh.exit.ops)||[])].sort((a,b)=>b[3]-a[3]);
var IAREC_M=null,IAREC_U=0;function iaRecFor(o){if(!IAM)return null;if(IAREC_U!==IAM.upd){IAREC_M=new Map(iaRecs().map(r=>[r[0]+'|'+r[2]+'|'+r[3],r]));IAREC_U=IAM.upd;}return IAREC_M.get(o.m+'|'+o.sym.replace('USDT','')+'|'+o.t)||null;}
const IAKIND={obj3:'cerró en el objetivo 3 como el bot',ia:'la IA decidió salir',stop:'tocó el stop',seguro:'tocó el stop de seguridad',plazo:'venció el plazo'};
const iaHrs=ms=>{const h=ms/36e5;return h<1?Math.round(h*60)+' min':h<48?iaN(h,h<10?1:0)+' h':iaN(h/24,1)+' días';};
function iaKpi(){const R=IAM&&IAM.resumen;if(!R)return '<div class="ia-mut">Todavía sin resumen.</div>';
  const cell=(x)=>!x||!x.n?'<td class="ia-mut">sin operaciones</td><td></td>':`<td><b>${iaN(x.bot_gana,0)} %</b><small>${iaPct(x.bot_pct)} por op.</small></td><td class="ia-c"><b>${iaN(x.ia_gana,0)} %</b><small>${iaPct(x.ia_pct)} por op.</small></td>`;
  return `<table class="ia-kpi"><thead><tr><th rowspan="2">Efectividad<br><small>operaciones ganadas</small></th><th colspan="2">Última semana</th><th colspan="2">Últimos 3 meses</th></tr>
    <tr><th>Bot</th><th class="ia-c">IA</th><th>Bot</th><th class="ia-c">IA</th></tr></thead><tbody>
    ${['TRADING','SHOOTER'].map(m=>`<tr><th>${m}<small>${(R['3meses'][m]||{}).n||0} op. en 3 meses</small></th>${cell(R.semana[m])}${cell(R['3meses'][m])}</tr>`).join('')}</tbody></table>
    <div class="ia-mut">${iaMas('Mismas señales para los dos.','Mismas señales para los dos: el bot sale en sus objetivos fijos; la IA decide sola cuándo salir. Cada 15 días la IA solo aprendió con operaciones que ya habían terminado antes. % del margen, con comisiones.')}</div>`;}
function iaBtn(o){if(!IAM||!(o.m==='medio'||o.m==='x'))return '';const open=o.state==='open';if(o.lite&&!iaRecFor(o))return '';
  return open?`<button type="button" class="iab" data-iacmp="${o.id}" title="Cómo va la IA contra el bot">${iaIco('ia',15)} IA</button>`
    :`<button type="button" class="iab fin" data-iacmp="${o.id}" title="Cómo le fue al bot y a la IA">${IABRAIN}</button>`;}
/* IA "en práctica" sobre una operación de la página (abierta o cerrada) */
async function iaShadowOp(o){const fam=o.m==='x'?'sh':'tr',E=IAM&&IAM[fam]&&IAM[fam].exit;if(!E||!window.IA)return null;
  const tf=o.m==='x'?(o.tf==='30m'?'30m':'15m'):'1h',ms=TF_MS[tf],st=o.t-260*ms;
  const [raw,braw]=await Promise.all([getJ(`${KLU(o.sym)}?symbol=${o.sym}&interval=${tf}&startTime=${Math.round(st)}&limit=1000`),getJ(`${API}/klines?symbol=BTCUSDT&interval=1h&startTime=${Math.round(o.t-80*36e5)}&limit=1000`)]);
  const now=Date.now(),b=raw.map(toBar).filter(x=>x.t+ms<=now),bb=braw.map(toBar).filter(x=>x.t+36e5<=now),be=IA._.ema(bb.map(x=>x.close),50);
  const btcAt=t=>{let lo=0,hi=bb.length;while(lo<hi){const m=(lo+hi)>>1;if(bb[m].t+36e5<=t)lo=m+1;else hi=m;}const i=lo-1;return i>=0&&be[i]!=null?(bb[i].close>be[i]?1:-1):0;};
  const j0=b.findIndex(x=>x.t>=o.t);if(j0<0)return {wait:true};
  const P=IA.prep(b),plus=o.setup==='tp-x',r=o.m==='x'?NEWG.x.r:plus?PLUSG.r:NEWG.medio.r,lev=o.lev||(plus?PLUSG.lev:SIM[o.m].lev);
  const sh=IA.shadow(P,j0,{dir:o.dir,entry:o.entry,sl:o.liqD||.03,r,maxAge:SIM[o.m].maxAge,t0:o.t,resMs:ms},E,btcAt);
  sh.pct=100*lev*(sh.frac-(sh.done?2*.0005:2*.0005));sh.tf=tf;sh.ms=ms;sh.E=E;return sh;}
const IAMG=o=>o.m==='x'?SIM.x.margin:SIM.medio.margin;
async function iaCmpOpen(id){let o=OPS.find(x=>x.id===id)||(histOps()||[]).find(x=>x.id===id),rec=null;
  if(id.startsWith('rec:')){rec=iaRecs()[+id.slice(4)];}else if(o&&o.lite)rec=iaRecFor(o);
  const box=$('iaCmp');box.hidden=false;const body=box.querySelector('.iac-b');body.innerHTML='<div class="ia-mut">Calculando cómo operó la IA…</div>';
  const T=(t)=>new Date(t).toLocaleString('es-AR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
  try{
    if(rec){const [m,setup,sym,t,bp,bh,ip,ih,k,kind,px,L,tf]=rec,mins=tf==='30m'?30:tf==='15m'?15:60,mode=IAMODO(rec);
      body.innerHTML=`<div class="iac-h">${sym} · ${mode} · ${T(t)}</div><div class="iac-g">
        <div class="iac-bot"><b>🤖 Bot</b><div class="big ${bp>=0?'up':'dn'}">${iaPct(bp)}</div><div>${bh}/3 objetivos</div><div class="ia-mut">sale en sus objetivos fijos</div></div>
        <div class="iac-ia"><b>${iaIco('ia',15)} IA</b><div class="big ${ip>=0?'up':'dn'}">${iaPct(ip)}</div><div>${ih}/3 objetivos tocados</div><div>${IAKIND[kind]||kind} a las ${iaHrs((k+1)*mins*6e4)} de entrar, en ${fp(px)}</div></div></div>
        <div class="iac-v ${ip>bp?'up':ip<bp?'dn':''}">${ip>bp+.05?`La IA hizo ${iaPct(ip-bp).replace('+','')} más que el bot`:ip<bp-.05?`El bot hizo ${iaPct(bp-ip).replace('+','')} más que la IA`:'Empataron'}</div>
        <div class="ia-mut">% del margen (${L === 15 ? '50 USD × 15' : '350 USD × '+L}), con comisiones. La IA de ese mes no conocía esta operación.</div>`;return;}
    if(!o){body.innerHTML='<div class="ia-mut">No encontré la operación.</div>';return;}
    if(o.lite){body.innerHTML=`<div class="iac-h">${o.sym.replace('USDT','')} · ${T(o.t)}</div><div class="ia-mut">Esta operación es de hace más de 3 meses: la IA la usó para aprender, así que compararla no sería justo. La comparación existe para las de los últimos 3 meses.</div>`;return;}
    const sh=await iaShadowOp(o);if(!sh||sh.wait){body.innerHTML='<div class="ia-mut">Todavía no cerró ninguna vela desde la entrada: la IA decide en cada cierre.</div>';return;}
    const mg=IAMG(o),open=o.state==='open',p=tickers[o.sym]&&tickers[o.sym].c,bp=open?(p?pnlAt(o,p)/mg*100:null):(o.pnl||0)/mg*100;
    const iaTxt=sh.done?`${IAKIND[sh.kind]||sh.kind} a las ${iaHrs(sh.t-o.t)} de entrar, en ${fp(sh.px)}`:`sigue adentro (probabilidad de seguir a favor ${Math.round((sh.p||0)*100)} %, sale bajo ${Math.round(sh.E.theta*100)} %) · stop de seguridad en ${fp(sh.stop)}`;
    const why=sh.x?IA.explain(sh.E.model,sh.x,IA.EXIT_F).slice(0,3):[];
    body.innerHTML=`<div class="iac-h">${o.sym.replace('USDT','')} · ${o.m==='x'?'SHOOTER':o.setup==='tp-x'?'TRADING+':'TRADING'} · ${o.dir>0?'▲ LONG':'▼ SHORT'} · ${T(o.t)}</div><div class="iac-g">
      <div class="iac-bot"><b>🤖 Bot</b><div class="big ${bp>=0?'up':'dn'}">${bp==null?'—':iaPct(bp)}</div><div>${o.hit||0}/3 objetivos</div><div class="ia-mut">${open?'en curso':esc(o.why||'cerrada')}</div></div>
      <div class="iac-ia"><b>${iaIco('ia',15)} IA ${sh.E.activa?'':'<small>(en práctica)</small>'}</b><div class="big ${sh.pct>=0?'up':'dn'}">${iaPct(sh.pct)}</div><div>${sh.hits}/3 objetivos tocados</div><div>${iaTxt}</div>${why.length?`<div class="ia-mut">Lo que más pesa: ${esc(iaWhy(why))}</div>`:''}</div></div>
      ${bp!=null&&(!open||sh.done)?`<div class="iac-v ${sh.pct>bp?'up':sh.pct<bp?'dn':''}">${sh.pct>bp+.05?`La IA va ${iaPct(sh.pct-bp).replace('+','')} arriba del bot`:sh.pct<bp-.05?`El bot va ${iaPct(bp-sh.pct).replace('+','')} arriba de la IA`:'Van parejos'}</div>`:''}
      <div class="ia-mut">% del margen, con comisiones. ${sh.E.activa?'':'La IA todavía no le gana al bot en los meses de prueba: esto es su práctica, no un consejo.'}</div>`;
  }catch(e){body.innerHTML='<div class="ia-mut">No pude bajar las velas para calcularlo. Probá de nuevo en un rato.</div>';}}
/* ---------- autoevaluación: objetivos que nunca terminan ---------- */
/* al llegar a un objetivo pasa al siguiente: 100 % = iguala a los bots, 125 % = les saca 25 % más, y así */
const IA_META=[100,125,150,200,300,500,750,1000,1500,2000];
const iaModoOf=r=>r[0]==='x'?'SHOOTER':r[1]==='tp-x'?'TRADING+':'TRADING';
function iaGoals(){const R=iaRecs().filter(r=>r[3]>=Date.now()-90*864e5),G=[],avg=a=>a.reduce((s,v)=>s+v,0)/(a.length||1),wr=a=>a.filter(v=>v>0).length/(a.length||1)*100;
  if(R.length>=5){const b=R.map(r=>r[4]),i=R.map(r=>r[6]),lb=b.filter(v=>v<0),li=i.filter(v=>v<0);
    G.push(['Gana más por operación que los bots',avg(i)>=avg(b),`${iaPct2(avg(i))} contra ${iaPct2(avg(b))}`]);
    G.push(['Gana tantas veces como los bots',wr(i)>=wr(b),`${iaD(wr(i))} % contra ${iaD(wr(b))} %`]);
    G.push(['Su peor operación pierde menos',Math.min(...i)>=Math.min(...b),`${iaPct2(Math.min(...i))} contra ${iaPct2(Math.min(...b))}`]);
    G.push(['Cuando pierde, pierde menos',avg(li)>=avg(lb),`${li.length?iaPct2(avg(li)):'—'} contra ${lb.length?iaPct2(avg(lb)):'—'} en promedio`]);
    const by={};for(const r of R)(by[iaModoOf(r)]=by[iaModoOf(r)]||[]).push(r);
    for(const [k,L] of Object.entries(by))if(L.length>=5){const a=avg(L.map(r=>r[6])),c=avg(L.map(r=>r[4]));G.push([`Le gana al bot en ${k}`,a>c,`${iaPct2(a)} contra ${iaPct2(c)} por operación`]);}}
  let pd=0;for(const [f,nm] of [['tr','TRADING'],['sh','SHOOTER']]){const p=IAM&&IAM[f]&&IAM[f].entry&&IAM[f].entry.test.propias;if(!p||!p.n)continue;const ok=p.pct>0&&p.pct>p.base_pct;if(ok)pd+=p.por_dia||0;
    G.push([`Encuentra sola entradas de ${nm} que ganan`,ok,iaMas(`${iaPct2(p.pct)} por operación`,`${iaPct2(p.pct)} por operación en la prueba (todas las entradas posibles: ${iaPct2(p.base_pct)})`)]);}
  G.push(['Da 3 o más entradas propias por día',pd>=3,`unas ${iaD(pd)} por día`]);
  const C=IAOPS.filter(x=>x.st!=='open');if(C.length>=5){const net=C.reduce((s,x)=>s+(x.pnl||0),0);G.push(['Sus operaciones en vivo ganan plata',net>0,`${fusd2(net)} en ${C.length} cerradas`]);}
  return G;}
function iaProg(){const P=IAM&&IAM.progreso;if(!P)return '';const v=P.valor,h=(P.hist||[]).filter(x=>x[1]!=null).slice(-30);
  const lv=v==null?0:IA_META.filter(g=>v>=g).length,prev=lv?IA_META[lv-1]:0,next=IA_META[lv]||null;
  const w=v==null?0:next?Math.max(2,Math.min(100,(v-prev)/(next-prev)*100)):100,col=v==null?'#3d6db3':lv?'#2e9d6a':v>=60?'#3d6db3':'#8a5a2b';
  const top=Math.max(150,...h.map(x=>x[1]),next||0);
  const pts=h.length>1?h.map((x,i)=>`${(i/(h.length-1)*100).toFixed(1)},${(28-Math.min(top,x[1])/top*26).toFixed(1)}`).join(' '):'';
  const G=iaGoals(),ok=G.filter(g=>g[1]).length,nxt=next===100?'igualar a los bots (100 %)':next?`sacar ${iaN(next/100,next%100?2:0)} veces la ganancia de los bots (${next} %)`:'superó todos los objetivos';
  return `<div class="ia-prog"><div class="ia-prog-t"><b>Progreso general de la IA</b><span><em id="iaPD" class="ia-pd"></em><b id="iaPN">${v==null?'sin datos':iaD(IAPL.shown!=null?IAPL.shown:v)+' %'}</b></span></div><div id="iaPL" class="ia-pl"></div>
    <div class="ia-lvl"><b>Nivel ${lv}</b> · <span>próximo objetivo: ${next?next+' %':'—'}</span>${v!=null&&next?` · faltan ${iaD(next-v)} puntos`:''}</div>
    <div class="ia-bar2"><i id="iaPB" style="width:${w}%;background:${col}"></i></div>
    <div class="ia-bar-l"><span>${prev} %</span><span id="iaPC">${v!=null?iaD(v)+' %':''}</span><span>${next?next+' %':'🏆'}</span></div>
    <div id="iaParts">${iaPartsHTML(P.partes)}</div>
    <div class="ia-metas">${IA_META.map((g,i)=>`<span class="${i<lv?'ok':i===lv?'cur':''}">${i<lv?'✓ ':''}${g} %</span>`).join('')}</div>
    <div class="ia-mut">${v==null?'Todavía no hay operaciones suficientes.':iaMas(`100 % = el nivel actual de los bots. En el último estudio diario: ${iaD(v)} %. Se mueve en vivo.`,`Compara la IA con los bots en todo, con las mismas señales de los últimos 3 meses: ganancia por operación (peso 35), cuánto pierde cuando pierde (25), su peor operación (10), cuántas gana (15) y cuántas señales buenas propias da por día (15). Cada parte es IA ÷ bots: 100 % = igual que los bots. La ganancia de los bots cuenta como mínimo +1 % por operación para que el número no se dispare. Objetivo actual: ${nxt}. Cuando llega a un objetivo no se detiene: pasa al siguiente.`)}</div>
    ${pts?`<svg class="ia-spark" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="#6f8fc4" stroke-width="1.5"/></svg><div class="ia-mut">Últimos ${h.length} estudios diarios.</div>`:''}
    ${G.length?`<div class="ia-goals"><div class="ia-prog-t"><b>Objetivos de calidad</b><span style="font-size:14px">${ok} de ${G.length}</span></div>${G.map(g=>`<div class="ia-goal ${g[1]?'ok':''}"><i>${g[1]?'✓':'✗'}</i><div>${esc(g[0])}<small>${g[2]}</small></div></div>`).join('')}
      <div class="ia-mut">${iaMas('Prioridad: eficiencia, pocas pérdidas, más señales.','Siempre en este orden: que cada operación sea eficiente, perder lo mínimo y, sin perder eso, dar la mayor cantidad de señales.')}</div></div>`:''}
    ${(P.notas||[]).map(n=>`<div class="ia-nota">• ${iaCut(n,60)}</div>`).join('')}</div>`;}
/* ---------- progreso EN VIVO: suma o resta puntos apenas termina una operación ----------
   Base: las comparaciones IA contra bot de los últimos 90 días del estudio diario. Encima, cada operación de los bots que se cerró
   después del estudio se compara en el momento (la IA "opera" la misma señal con sus reglas) y entra en la cuenta; las que siguen abiertas
   se muestran aparte como "en curso". Valor = ganancia de la IA ÷ ganancia de los bots × 100, con las mismas señales. */
var IAPL={c:{},log:[],shown:null,busy:false};
try{const x=JSON.parse(localStorage.getItem('cv_ia_live')||'null');if(x){IAPL.c=x.c||{};IAPL.log=x.log||[];}}catch(e){}
const iaplSave=()=>{try{const keep={};for(const [k,v] of Object.entries(IAPL.c))if(Date.now()-v.t<100*864e5)keep[k]=v;IAPL.c=keep;localStorage.setItem('cv_ia_live',JSON.stringify({c:keep,log:IAPL.log.slice(-40)}));}catch(e){}};
const iaplMg=o=>(SIM[o.m]&&SIM[o.m].margin)||350;
function iaplOps(){const up=IAM&&IAM.upd||0;return OPS.filter(o=>(o.m==='medio'||o.m==='x')&&!o.lite&&o.entry&&(o.state==='open'||(o.closeAt||o.t)>up));}
/* PROGRESO GENERAL (octubre 2026): 100 % = el nivel actual de los bots. Igual que puntaje() del estudio diario: cada parte es IA ÷ bots × 100
   (tope 300) con las mismas señales y se promedian con pesos: ganancia por operación 35, pierde menos 25, peor operación 10, % ganadas 15
   y señales buenas propias 15 (esta última viene del estudio diario). La ganancia de los bots cuenta como mínimo +1 % y las pérdidas como mínimo 1 %. */
const IA_PESOS=[['ganancia','Ganancia por operación',35],['perdida','Pierde menos cuando pierde',25],['peor','Peor operación',10],['gana','Operaciones ganadas',15],['senales','Señales buenas propias',15]];
function iaScore(B,I){if(B.length<5)return null;const cl=v=>Math.max(0,Math.min(300,v)),avg=a=>a.reduce((s,x)=>s+x,0)/a.length,lb=B.filter(x=>x<0),li=I.filter(x=>x<0),w=a=>a.filter(x=>x>0).length/a.length,mB=Math.min(...B),mI=Math.min(...I);
  const P={ganancia:[cl(100*avg(I)/Math.max(avg(B),1)),avg(I),avg(B)],perdida:[cl(100*Math.max(lb.length?-avg(lb):0,1)/Math.max(li.length?-avg(li):0,1)),li.length?avg(li):0,lb.length?avg(lb):0],
    peor:[cl(100*Math.max(-mB,1)/Math.max(-mI,1)),mI,mB],gana:[cl(100*w(I)/Math.max(w(B),.01)),w(I)*100,w(B)*100]};
  const sg=(IAM&&IAM.progreso&&IAM.progreso.partes||[]).find(x=>x.k==='senales');if(sg)P.senales=[sg.pct,sg.ia,sg.bot];
  let tw=0,sm=0;const partes=[];for(const [k,nombre,peso] of IA_PESOS)if(P[k]){tw+=peso;sm+=P[k][0]*peso;partes.push({k,nombre,peso,pct:P[k][0],ia:P[k][1],bot:P[k][2]});}
  return {valor:sm/tw,partes};}
function iaPartsHTML(partes){if(!partes||!partes.length)return '';const u=(k,v)=>k==='gana'?iaD(v)+' %':k==='senales'?iaD(v)+' por día':iaPct2(v);
  return `<div class="ia-parts">${partes.map(x=>`<div class="ia-part"><span>${esc(x.nombre)} <small style="display:inline;grid-column:auto">· peso ${x.peso}</small></span><b class="${x.pct>=100?'up':'dn'}">${iaD(x.pct)} %</b>
    <div class="pb"><i style="width:${Math.min(100,x.pct/3)}%;background:${x.pct>=100?'#2e9d6a':'#8a5a2b'}"></i><em></em></div><small>IA ${u(x.k,x.ia)} · bots ${u(x.k,x.bot)}</small></div>`).join('')}</div>`;}
function iaplCalc(){const now=Date.now(),R=iaRecs().filter(r=>r[3]>=now-90*864e5);let sb=R.reduce((a,r)=>a+r[4],0),si=R.reduce((a,r)=>a+r[6],0),n=R.length;const B=R.map(r=>r[4]),I=R.map(r=>r[6]),Bo=[],Io=[];
  const seen=new Set(R.map(r=>r[2]+'|'+Math.round(r[3]/36e5)));let ob=0,oi=0,no=0,nn=0;
  for(const o of iaplOps()){const x=IAPL.c[o.id];if(!x)continue;if(seen.has(o.sym.replace('USDT','')+'|'+Math.round(o.t/36e5)))continue;
    if(x.done){sb+=x.bot;si+=x.ia;n++;nn++;B.push(x.bot);I.push(x.ia);}else{ob+=x.bot;oi+=x.ia;no++;Bo.push(x.bot);Io.push(x.ia);}}
  const sc=iaScore(B,I),so=no?iaScore(B.concat(Bo),I.concat(Io)):null;
  return {v:sc?sc.valor:null,vo:so?so.valor:null,partes:sc?sc.partes:null,n,nn,no,sb,si};} /* octubre 2026: los bots cuentan como mínimo +1 % por operación (si ganan casi nada el número ya no se dispara) */
async function iaplTick(){if(IAPL.busy||!IAM||!window.IA)return;IAPL.busy=true;let ch=false;
  try{const before=iaplCalc().v,todo=iaplOps().filter(o=>{const x=IAPL.c[o.id];return !x||(!x.done&&Date.now()-x.t>2*6e4)||(x.done===false&&o.state!=='open');}).slice(0,4);
    for(const o of todo){let sh=null;try{sh=await iaShadowOp(o);}catch(e){}if(!sh||sh.wait)continue;const closed=o.state!=='open',p=tickers[o.sym]&&tickers[o.sym].c;
      const bot=closed?(o.pnl||0)/iaplMg(o)*100:(p?pnlAt(o,p)/iaplMg(o)*100:0),prev=IAPL.c[o.id];
      IAPL.c[o.id]={t:Date.now(),done:closed,bot:+bot.toFixed(2),ia:+sh.pct.toFixed(2),sym:o.sym.replace('USDT',''),m:o.m==='x'?'SHOOTER':o.setup==='tp-x'?'TRADING+':'TRADING'};ch=true;
      if(closed&&!(prev&&prev.done)){const after=iaplCalc().v;if(before!=null&&after!=null)IAPL.log.push({t:Date.now(),sym:IAPL.c[o.id].sym,m:IAPL.c[o.id].m,ia:IAPL.c[o.id].ia,bot:IAPL.c[o.id].bot,d:+(after-before).toFixed(2)});}}}
  finally{IAPL.busy=false;if(ch){iaplSave();iaplApply();}}}
/* número que cuenta hacia el valor nuevo y aviso de +/− puntos */
function iaplApply(){const el=$('iaPN');if(!el)return;const L=iaplCalc(),v=L.v!=null?L.v:IAM&&IAM.progreso&&IAM.progreso.valor;if(v==null)return;
  const from=IAPL.shown==null?v:IAPL.shown,d=v-from;IAPL.shown=v;
  if(Math.abs(d)>.004){const t0=performance.now(),dur=1400;const step=now=>{const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);el.textContent=iaD(from+d*e)+' %';if(k<1)requestAnimationFrame(step);};requestAnimationFrame(step);
    const bd=$('iaPD');if(bd){bd.textContent=(d>0?'+':'−')+iaD(Math.abs(d))+' puntos';bd.className='ia-pd '+(d>0?'up':'dn')+' show';setTimeout(()=>bd.classList.remove('show'),4000);}}
  else el.textContent=iaD(v)+' %';
  const lv=IA_META.filter(g=>v>=g).length,prev=lv?IA_META[lv-1]:0,next=IA_META[lv]||null,bar=$('iaPB');if(bar)bar.style.width=(next?Math.max(2,Math.min(100,(v-prev)/(next-prev)*100)):100)+'%';
  const cur=$('iaPC');if(cur)cur.textContent=iaD(v)+' %';const pp=$('iaParts');if(pp&&L.partes)pp.innerHTML=iaPartsHTML(L.partes);
  const lab=$('iaPL');if(lab){const lg=IAPL.log.slice(-4).reverse();lab.innerHTML=`<span class="ia-live"><i></i>EN VIVO</span> ${L.nn?`${L.nn} operación${L.nn>1?'es':''} nueva${L.nn>1?'s':''} desde el último estudio`:'esperando que cierre la próxima operación de los bots'}${L.no?` · ${L.no} en curso (con ellas: ${L.vo!=null?iaD(L.vo)+' %':'—'})`:''}
      ${lg.length?`<div class="ia-plog">${lg.map(x=>`<div><b class="${x.d>=0?'up':'dn'}">${x.d>=0?'+':'−'}${iaD(Math.abs(x.d))}</b> ${esc(x.sym)} ${esc(x.m)}: IA ${iaPct2(x.ia)} · bot ${iaPct2(x.bot)} <small>${new Date(x.t).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})}</small></div>`).join('')}</div>`:''}`;}}
setInterval(iaplTick,6e4);setTimeout(iaplTick,15000);setInterval(()=>{if(IAOPEN)iaplApply();},2e4);
/* ---------- cuánto le falta y qué la acelera ---------- */
const IAVAR={A:'decide sola con la posición entera',B:'asegura 1/3 en el objetivo 1 y después decide sola',C:'asegura 1/3 en el objetivo 1 y nunca corta antes (aguanta los retrocesos)',D:'parte del plan del bot y solo lo corrige cuando está segura'};
function iaEtaCorto(){const E=IAM&&IAM.estimado,full=esc(iaEtaTxt());if(!E||!E.ok)return iaMas('Sin datos suficientes todavía.',full);
  const sh=E.dias===0?'Ya los alcanzó en la prueba.':E.dias==null?(E.motivo==='no_predice'?'Sin plazo fijo: depende de mejorar el método, no del tiempo.':'Más historia casi no la mejora.'):`Estimado: ${iaDiasTxt(E.dias)}.`;return iaMas(sh,full);}
function iaDiasTxt(d){return d<45?`unos ${d} días`:d<540?`unos ${Math.round(d/30)} meses`:`unos ${iaN(d/365,1)} años`;}
/* ritmo real: cuánto sube el progreso por día en los estudios diarios (hace falta al menos una semana) */
function iaRitmo(){const P=IAM&&IAM.progreso,h=(P&&P.hist||[]).filter(x=>x[1]!=null&&x[0]>=Date.now()-45*864e5);if(h.length<5||h.at(-1)[0]-h[0][0]<7*864e5)return null;
  const xs=h.map(x=>(x[0]-h[0][0])/864e5),ys=h.map(x=>x[1]),mx=xs.reduce((a,b)=>a+b)/xs.length,my=ys.reduce((a,b)=>a+b)/ys.length;
  let a=0,b=0;xs.forEach((x,i)=>{a+=(x-mx)*(ys[i]-my);b+=(x-mx)**2;});const sl=b?a/b:0,v=P.valor;return {sl,dias:sl>.05&&v<100?Math.round((100-v)/sl):null};}
function iaEtaTxt(){const E=IAM&&IAM.estimado,M=IAM&&IAM.memoria;const R=iaRitmo(),rt=R?(R.dias?` Según cómo vengo mejorando en los estudios diarios (${R.sl>=0?'+':''}${iaN(R.sl,1)} puntos por día), serían ${iaDiasTxt(R.dias)}.`:` En los estudios diarios vengo ${R.sl>.05?'subiendo':R.sl<-.05?'bajando':'estable'} (${R.sl>=0?'+':''}${iaN(R.sl,1)} puntos por día).`):' Cuando tenga una semana de estudios diarios también te digo a qué ritmo vengo mejorando.';if(!E||!E.ok)return 'Todavía no tengo suficientes estudios para estimar cuánto me falta.'+rt;
  const v=IAM.progreso&&IAM.progreso.valor,pd=E.por_doble;
  if(E.dias===0)return `En la prueba ya saco lo mismo o más que los bots. ${v!=null&&v<100?`En los últimos 3 meses medidos día a día voy en ${iaN(v,0)} %: falta que se vea en vivo.`:''} Ahora voy por el próximo objetivo.${rt}`;
  if(E.dias==null&&E.motivo==='no_predice')return `No te puedo dar un plazo honesto en días. La parte que predice hacia dónde va el precio todavía no aprendió nada útil (precisión ${iaN(E.auc,2)}; 0,50 es como tirar una moneda), así que lo que sumo hasta ahora viene de cómo manejo la operación, no de adivinar. Con más días de datos esto casi no cambia: lo que me hace avanzar son los cambios en cómo aprendo.${rt}`;
  if(E.dias==null)return `Con lo que muestran los datos, sumar más historia casi no me mejora (${pd>=0?'+':''}${iaN(pd,1)} puntos cada vez que se duplican los datos). Esperar no alcanza: lo que me hace avanzar son los cambios en cómo aprendo.${rt}`;
  return `A este ritmo alcanzaría a los bots en ${iaDiasTxt(E.dias)}. Es una estimación: cada vez que se duplican mis datos subo unos ${iaN(pd,0)} puntos, y tengo ${iaN(E.meses_datos,0)} meses de historia${M&&M.dias?` (memoria de ${M.dias} días que crece uno por día)`:''}. Puede acortarse si una mejora en el método da un salto.${rt}`;}
function iaAcelHTML(){const E=IAM&&IAM.estimado,M=IAM&&IAM.memoria,V=f=>IAM&&IAM[f]&&IAM[f].exit&&IAM[f].exit.variant;
  const pts=E&&E.ok&&E.puntos||[],mx=Math.max(100,...pts.map(p=>p[1])),mn=Math.min(0,...pts.map(p=>p[1]));
  const bars=pts.length?`<div class="ia-curva">${pts.map(p=>`<div><i style="height:${Math.max(3,(p[1]-mn)/(mx-mn)*46)}px" class="${p[1]>=100?'ok':''}"></i><small>${iaN(p[0],0)} m</small><b>${iaD(p[1])} %</b></div>`).join('')}<div class="meta"><i style="height:${(100-mn)/(mx-mn)*46}px"></i><small>bots</small><b>100 %</b></div></div><div class="ia-mut">${iaMas('% de los bots según meses de datos.',`Cuánto saca de lo de los bots en la prueba según los meses de historia con que aprendió${E.motivo==='no_predice'?' (mientras no prediga, estas diferencias son ruido)':''}.`)}</div>`:'';
  const L=[[`Memoria acumulada${M&&M.dias?`: ${M.dias} días de historia`:''}`,'Guarda hasta 3 años de operaciones: cada día suma uno más. Sirve para medir si más historia la ayuda.'],
    ['Reaprende cada 15 días','Antes era cada mes: se adapta más rápido a cómo se mueve el mercado.'],
    ['Aprende del último año','El mercado cambia: lo de hace más de un año la confundía. Lo guarda en la memoria, pero para decidir usa lo reciente.'],
    [`Parte de lo que sabe el bot`,`Elige la manera de manejar la operación que rinde bien en 3 tramos de tiempo distintos, no la que tuvo suerte en uno. Si todavía no predice, solo corrige el plan del bot. Hoy: TRADING ${IAVAR[V('tr')]||'—'}; SHOOTER ${IAVAR[V('sh')]||'—'}.`],
    ['Umbral de entrada dinámico','Elige cuántas entradas propias tomar: la mayor cantidad que siga siendo eficiente, con las pérdidas pesando más.'],
    ['Opera sola en vivo',`Sus operaciones propias (${IAOPS.length}) muestran si lo que aprendió funciona fuera de la prueba.`]];
  return `<div class="ia-prog"><div class="ia-prog-t"><b>¿Cuánto le falta para alcanzar a los bots?</b></div><div class="ia-eta">${iaEtaCorto()}</div>${bars}
    <div class="ia-goals"><b>Lo que acelera su aprendizaje</b>${L.map(([a,b])=>`<div class="ia-goal ok"><i>⚡</i><div>${esc(a)}<small>${iaCut(b,48)}</small></div></div>`).join('')}</div></div>`;}
/* ---------- SEÑALES · sección IA: sus operaciones propias por modo y un semáforo de si conviene seguir sus consejos ----------
   Semáforo (se recalcula solo con cada estudio diario y con cada operación que cierra):
   · efectividad contra los bots en ese modo (ganancia de la IA ÷ ganancia del bot × 100 con las mismas señales, 90 días + en vivo): 100 % o más suma 2, 80–100 % suma 1
   · sus entradas propias ganaron en los meses que no vio: suma 1
   · sus operaciones propias en vivo (5 o más cerradas): ganando suma 1, perdiendo resta 1
   🟢 3 o más: conviene seguir sus consejos · 🟡 1 o 2: ni bien ni mal · 🔴 0 o menos: todavía no conviene. Con menos de 20 comparaciones queda en amarillo como máximo. */
function iaFamEff(f){const now=Date.now(),R=iaRecs().filter(r=>r[3]>=now-90*864e5&&(f==='sh'?r[0]==='x':r[0]!=='x'));let sb=R.reduce((a,r)=>a+r[4],0),si=R.reduce((a,r)=>a+r[6],0),n=R.length;
  const seen=new Set(R.map(r=>r[2]+'|'+Math.round(r[3]/36e5)));
  /* octubre 2026: ya no suma las comparaciones hechas en este dispositivo: el semáforo tiene que ser igual en todas las cuentas */
  return {eff:sb>0?100*si/sb:(si>0?999:null),n,sb:n?sb/n:0,si:n?si/n:0};}
function iaSemaforo(f){const B=IABOT&&IABOT.sem&&IABOT.sem[f];
  if(B&&B.c)return {c:B.c,sc:B.sc,why:B.why||[],E:iaFamEff(f),bot:1,lab:{g:'Conviene seguir sus consejos: sus operaciones cuentan',y:'Ni bien ni mal: solo practica, no usa la billetera',r:'Todavía no conviene: solo practica, no usa la billetera'}[B.c]};
  return iaSemaforoLocal(f);}
function iaSemaforoLocal(f){const E=iaFamEff(f),en=IAM&&IAM[f]&&IAM[f].entry,P=en&&en.test&&en.test.propias,F=en&&en.futuros,why=[];let sc=0;
  if(E.eff!=null){if(E.eff>=100){sc+=2;why.push(`le gana a los bots (${iaD(Math.min(E.eff,999))} %)`);}else if(E.eff>=80){sc+=1;why.push(`casi iguala a los bots (${iaD(E.eff)} %)`);}else why.push(`saca menos que los bots (${iaD(E.eff)} %)`);}
  const WM=f==='tr'?70:80,okP=(P&&P.pct>=1&&P.pct>P.base_pct&&(P.gana||P.obj1||0)>=WM)||(F&&F.usar&&F.test&&F.test.pct>=1&&(F.test.obj1||0)>=WM);if(okP){sc+=1;why.push('sus entradas propias ganaron en la prueba');}else why.push('sus entradas propias todavía no ganan en la prueba');
  const C=IAOPS.filter(x=>x.f===f&&x.st!=='open');if(C.length>=5){const net=C.reduce((a,x)=>a+(x.pnl||0),0);if(net>0){sc+=1;why.push(`en vivo va ganando (${fusd2(net)})`);}else{sc-=1;why.push(`en vivo va perdiendo (${fusd2(net)})`);}}
  let c=sc>=3?'g':sc>=1?'y':'r';if(E.n<20&&c==='g'){c='y';why.push('pocas comparaciones todavía');}
  return {c,sc,why,E,lab:{g:'Conviene seguir sus consejos',y:'Ni bien ni mal: usalo con cuidado',r:'Todavía no conviene'}[c]};}
function iaSigHTML(){if(!IAM)return '<div class="mut">Cargando la IA…</div>';
  const dot=c=>({g:'🟢',y:'🟡',r:'🔴'})[c],ft=`<div class="ia-ft">${[['sh','🎯 SHOOTER'],['tr','📈 TRADING']].map(([f,l])=>`<button type="button" data-iaf="${f}" class="${IAF===f?'on':''}">${l} ${dot(iaSemaforo(f).c)}</button>`).join('')}</div>`;
  return ft+[['sh','SHOOTER','15 y 30 min'],['tr','TRADING','4 h']].filter(([f])=>f===IAF).map(([f,nm,tf])=>{const S=iaSemaforo(f),L=IAOPS.filter(x=>x.f===f),st=iaOpsStats(L),open=L.filter(x=>x.st==='open').sort((a,b)=>b.t-a.t),done=L.filter(x=>x.st!=='open').sort((a,b)=>(b.closeT||b.t)-(a.closeT||a.t)).slice(0,5);
    const card=x=>{const p=tickers[x.sym]&&tickers[x.sym].c,v=p?iaOpLive(x,p):0,pc=t=>fpct((t/x.entry-1)*100);
      return `<div class="sig ${x.dir>0?'long':'short'} ia-own" data-sym="${x.sym}" data-tf="${x.tf}"><div class="sg-h"><span class="sg-dir">${x.dir>0?'▲ LONG':'▼ SHORT'}</span><b>${x.sym.replace('USDT','')}</b><small>/USDT · ${x.tf} · ${iaIco('ia',14)} propia de la IA</small><span class="sg-conf">${Math.round(x.p*100)} %<small>puntaje IA</small></span></div>
        <div class="sg-g"><span>Entrada</span><b>${fp(x.entry)}</b><span>Precio actual</span><b>${p?`${fp(p)} (${pc(p)})`:'—'}</b><span>Objetivo 1</span><b class="tgt">${fp(x.tps[0])} (${pc(x.tps[0])})</b><span>Objetivo 2</span><b class="tgt">${fp(x.tps[1])} (${pc(x.tps[1])})</b><span>Objetivo 3</span><b class="tgt">${fp(x.tps[2])} (${pc(x.tps[2])})</b>
          <span>Stop</span><b class="dn">${fp(x.hit?x.entry:x.stop)}${x.hit?' (en la entrada)':` (${pc(x.stop)})`}</b><span>Simulación</span><b>${x.mg} USD × ${x.lev}</b><span>Resultado ahora</span><b class="${v>=0?'up':'dn'}">${fusd2(v)} · ${x.hit}/3 objetivos</b></div>
        ${x.why0?`<div class="mut">Por qué entró: ${esc(x.why0)}</div>`:''}</div>`;};
    const rows=done.map(x=>`<div class="ia-sr"><span class="mut">${new Date(x.closeT||x.t).toLocaleString('es-AR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}</span><b>${x.sym.replace('USDT','')}${x.loc?' <span title="Abierta por esta página antes del bot compartido: solo está en esta cuenta o dispositivo">📱</span>':''}</b><span class="${x.dir>0?'up':'dn'}">${x.dir>0?'▲':'▼'}</span><span class="mut">${esc(x.why||'')}</span><b class="${x.pnl>=0?'up':'dn'}">${fusd2(x.pnl||0)}</b></div>`).join('');
    const why=S.why.join(' · ');
    return `<div class="ia-sm"><div class="ia-sm-h"><span class="ia-sem ${S.c}"><i></i></span><div><b>${iaIco('ia',16)} IA · ${nm}</b> <span class="mut">${tf}</span><div class="ia-sem-t ${S.c}">${S.lab}</div></div>
        <div class="ia-sm-e"><b>${S.E.eff==null?'—':S.E.eff>=999?'+∞':iaD(S.E.eff)+' %'}</b><small>efectividad contra los bots${S.E.n?` · ${S.E.n} comparaciones`:''}</small></div></div>
      <div class="mut ia-sm-w">${why}</div>
      ${iaLedHTML(f,L)}
      ${open.length?'':`<div class="mut">Ahora no tiene operaciones propias abiertas en ${nm}.${S.c==='r'?' Abre solas cuando sus entradas ganen en la prueba.':''}</div>`}
      ${L.length?`<div class="ia-rows">${(()=>{const A=L.map(iaAsOp),isP=o=>PINS.has(String(o.id)),srt=(a,b)=>(a.state==='open'?0:1)-(b.state==='open'?0:1)||b.t-a.t;return A.filter(isP).sort(srt).concat(A.filter(o=>!isP(o)).sort(srt).slice(0,40)).map(hxRow).join('');})()}</div>`:''}
      </div>`;}).join('')+`<div class="mut" style="font-size:11px">Simulación con ${IAOP_CFG[IAF].mg} USD × ${IAOP_CFG[IAF].lev}. Tocá una operación para ver sus datos en vivo y si fue una buena entrada. El semáforo se actualiza solo con cada estudio diario y con cada operación que cierra. No es un consejo de inversión.</div>`;}
/* el mismo cuadro de resultados que TRADING, SHOOTER y ACCIONES, con las operaciones propias de la IA */
var IALP=30;
function iaLedHTML(f,L0){const t0=IALP?Date.now()-IALP*864e5:0,L=L0.filter(x=>x.t>=t0||x.st==='open'),C=L.filter(x=>x.st!=='open'),n=C.length,o1=n?C.filter(x=>x.hit>=1).length/n*100:null,o3=n?C.filter(x=>x.hit>=3).length/n*100:null;
  const liq=C.filter(x=>x.st==='fail').length,g=C.filter(x=>x.pnl>0).reduce((a,x)=>a+x.pnl,0),l=C.filter(x=>x.pnl<0).reduce((a,x)=>a+x.pnl,0),net=g+l,avg=n?net/n:null,pf=l?g/-l:null;
  const E=IAM&&IAM[f]&&IAM[f].entry,PR=E&&E.test&&(E.futuros&&E.futuros.usar?E.futuros.test:E.test.propias),mg=IAOP_CFG[f].mg;
  const per=[[7,'7 días'],[30,'30 días'],[90,'90 días'],[0,'Todo']].map(([d,t])=>`<button data-iap="${d}" class="${IALP===d?'on':''}">${t}</button>`).join('');
  const bt=PR&&PR.pct!=null?PR.pct/100*mg:null,verdict=!n?'Todavía no hay operaciones propias cerradas en este período.':n<20?`Muestra chica (${n} cerradas): con menos de 20 el porcentaje puede moverse decenas de puntos por azar. Todavía no alcanza para sacar conclusiones.`
    :`${net>=0?'Gana':'Pierde'} ${intMoney(avg)} por operación${bt!=null?` (en la prueba ${intMoney(bt)})`:''}. Llega al objetivo 1 el ${Math.round(o1)} %${PR&&PR.obj1!=null?` (prueba ${PR.obj1} %)`:''}.`;
  return `<div class="int-p">${per}<span class="mut">IA · ${IAOP_CFG[f].nm}</span></div>
    <div class="int-g"><div>Señales<b>${L.length}</b><small>${n} cerradas · ${L.length-n} en curso</small></div>
      <div>Llegó al objetivo 1<b>${pc0(o1)}</b><small>prueba ${PR&&PR.obj1!=null?PR.obj1+' %':'—'}</small></div>
      <div>Llegó a los 3 objetivos<b>${pc0(o3)}</b><small>de las cerradas</small></div>
      <div>Tocaron el stop<b class="dn">${liq}</b><small>${n?Math.round(liq/n*100)+' % de las cerradas':'—'}</small></div>
      <div>Ganado / perdido<b><span class="up">${intMoney(g)}</span></b><small class="dn">${intMoney(l)}</small></div>
      <div>Resultado neto<b class="${net>=0?'up':'dn'}">${intMoney(net)}</b><small>${avg!=null?intMoney(avg)+' por operación':'—'}</small></div>
      <div>Factor de ganancia<b>${pf!=null?pf.toFixed(2):'—'}</b><small>ganado ÷ perdido · más de 1 = gana</small></div>
      <div>Contra la prueba<b class="${avg!=null&&bt!=null?(avg-bt>=0?'up':'dn'):''}">${avg!=null&&bt!=null?intMoney(avg-bt):'—'}</b><small>por operación · prueba ${bt!=null?intMoney(bt):'—'}</small></div></div>
    <div class="int-v">${verdict}</div>`;}
function iaSigRender(){const el=$('iaSig');if(!el)return;el.hidden=SIGV!=='ia';if(SIGV!=='ia')return;el.open=true;const b=el.querySelector('.ia-sb');if(b)b.innerHTML=iaSigHTML();
  $('sigHead').textContent='Señales de la IA · sus operaciones propias · el semáforo dice si conviene copiarlas';
  for(const x of IAOPS)if(HOPEN.has('ia-'+x.id))hxFill(iaAsOp(x));
  if(!el.dataset.h){el.dataset.h=1;el.addEventListener('click',e=>{const t=e.target.closest('[data-iaf]');if(t){IAF=t.dataset.iaf;try{localStorage.setItem('cv_iaf',IAF)}catch(_){}iaSigRender();return;}
    const ip=e.target.closest('[data-iap]');if(ip){IALP=+ip.dataset.iap;iaSigRender();return;}
    const hp=e.target.closest('[data-hpin]');if(hp){e.stopPropagation();const id=hp.dataset.hpin;PINS.has(id)?PINS.delete(id):PINS.add(id);savePins();iaSigRender();return;}
    const g=e.target.closest('[data-go]');if(g){openFromNotif({sym:g.dataset.go,tf:g.dataset.tf,m:g.dataset.m});$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});return;}
    const hr=e.target.closest('.hrow');if(hr){const id=hr.dataset.op;HOPEN.has(id)?HOPEN.delete(id):HOPEN.add(id);iaSigRender();return;}
    const c=e.target.closest('.sig[data-sym]');if(!c)return;const m=IAF==='sh'?'x':'medio';if(mode!==m)applyMode(m);if(c.dataset.tf&&TF_MODE[mode].includes(c.dataset.tf)&&tf!==c.dataset.tf){tf=c.dataset.tf;renderTfs();}select(c.dataset.sym);$('chartWrap').scrollIntoView({behavior:'smooth',block:'start'});});}
  const s=el.querySelector('.ia-sig-sum');if(s&&IAM){const a=iaSemaforo('sh'),t=iaSemaforo('tr'),dot=c=>({g:'🟢',y:'🟡',r:'🔴'})[c];s.textContent=`· SHOOTER ${dot(a.c)} · TRADING ${dot(t.c)}`;}}
setInterval(()=>{if(seen('sigBox'))iaSigRender();},3e4);
/* ---------- operaciones propias: la IA busca sola en todas las monedas y opera en simulación ---------- */
const IAOP_CFG={tr:{mg:350,lev:10,age:7*864e5,nm:'TRADING',cool:24*36e5,max:4},sh:{mg:50,lev:15,age:12*36e5,nm:'SHOOTER',cool:36e5,max:6}};
const IA_FEE=.0016; // comisiones y deslizamiento de entrada y salida (octubre 2026: antes solo comisión) // comisiones de entrada y salida sobre el tamaño de la posición
var IAIDEAS=[],IAOPS=[],IAIBUSY=false,IAIT=0,IATRK=false,IANTF=false,IAOF='all';
function iaOpFix(x){const c=IAOP_CFG[x.f]||IAOP_CFG.sh;x.mg=x.mg||c.mg;x.lev=x.lev||c.lev;x.age=x.age||c.age;x.hit=x.hit||0;
  if(x.real==null){x.real=0;for(let k=0;k<x.hit;k++)x.real+=x.dir*(x.tps[k]/x.entry-1)/3;}
  if(x.st!=='open'&&x.pnl==null){const r=x.res!=null?x.res:x.real;x.real=r;x.pnl=Math.max(-x.mg,x.mg*x.lev*(r-IA_FEE));x.closeT=x.closeT||x.t;}if(x.st!=='open'&&!x.why)x.why=x.st==='fail'?'Tocó el stop':x.hit>=3?'Llegó a los 3 objetivos':x.st==='exp'?'Se cumplió el tiempo máximo':`Tocó ${x.hit}/3 objetivos`;return x;}
try{IAOPS=JSON.parse(localStorage.getItem('cv_ia_ops')||'null');if(!Array.isArray(IAOPS))IAOPS=(JSON.parse(localStorage.getItem('cv_ia_ideas')||'[]')||[]);IAOPS=IAOPS.map(iaOpFix);IANTF=localStorage.getItem('cv_ia_ntf')==='1';}catch(e){IAOPS=[];}
/* octubre 2026 · IA 24 h: la IA opera y practica dentro del bot 24 h (datos/ia-ops.json). Sus operaciones reales se ven acá; las de práctica solo suman a la estadística */
var IABOT=null,IABOT_T=0;const IABOT_URL='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/ia-ops.json';
/* diciembre 2026: la página lee la copia liviana que publica el bot (ia-ops-web.json, menos de la mitad de peso); si todavía no existe, la completa */
const IABOT_WEB='https://raw.githubusercontent.com/mauro-ezequiel/cripto-en-vivo/datos/ia-ops-web.json';
/* noviembre 2026: el archivo pesa ~1,5 MB (2.000 operaciones de práctica + las reales): con 9 s en el celular a veces no llegaba y la billetera mostraba IA en 0.
   Ahora espera hasta 40 s, reintenta y, al llegar, vuelve a dibujar la billetera. */
var IABOT_BUSY=0;
async function iaBotLoad(){if(IABOT_BUSY||(IABOT&&Date.now()-IABOT_T<9e4))return;IABOT_BUSY=1;try{let j=null;for(let k=0;k<3&&!j;k++){const q='?t='+Math.floor(Date.now()/6e4);try{j=await getJ(IABOT_WEB+q,40000).catch(()=>getJ(IABOT_URL+q,40000));}catch(e){await new Promise(z=>setTimeout(z,2000));}}if(!j||!Array.isArray(j.ops))return;IABOT=j;IABOT_T=Date.now();
    const real=j.ops.filter(x=>!x.pr).map(x=>iaMgFix(iaOpFix(Object.assign({},x,{bot:1})))),ids=new Set(real.map(x=>x.id));
    try{const loc=IAOPS.filter(x=>!x.bot&&!ids.has(x.id));if(loc.length){const M=new Map(JSON.parse(localStorage.getItem('cv_ia_ops_local')||'[]').map(x=>[x.id,x]));for(const x of loc){const y=Object.assign({},x);delete y.loc;M.set(x.id,y);}localStorage.setItem('cv_ia_ops_local',JSON.stringify([...M.values()]));}}catch(_){}
    /* octubre 2026: las del bot 24 h (las mismas en todas las cuentas) + las que esta página había abierto antes del bot compartido (📱, sin borrar nada) */
    let st=[];try{st=JSON.parse(localStorage.getItem('cv_ia_ops_local')||'[]');}catch(_){}
    const loc=st.filter(x=>x&&!ids.has(x.id)&&x.t<SHARED_T&&!real.some(y=>y.sym===x.sym&&y.dir===x.dir&&Math.abs(y.t-x.t)<36e5)).map(x=>Object.assign(iaOpFix(x),{loc:1}));
    IAOPS=real.concat(loc).sort((a,b)=>a.t-b.t);saveIAOPS();if(IAOPEN)iaRender();try{iaSigRender();}catch(e){}try{if($('walBox')&&$('walBox').open)walRender();}catch(e){}}catch(e){}finally{IABOT_BUSY=0;}}
function iaPractica(){if(!IABOT)return '';const P=IABOT.ops.filter(x=>x.pr),R=IABOT.ops.filter(x=>!x.pr),f=L=>{const C=L.filter(x=>x.st!=='open'),n=C.length;return {n,open:L.length-n,w:n?C.filter(x=>x.pnl>0).length/n*100:null,avg:n?C.reduce((a,x)=>a+(x.pnl/x.mg*100),0)/n:null};};
  const p=f(P),r=f(R);
  return `<div class="ia-mut">🏋️ <b>Practica 24 h en el bot</b> (aunque la página esté cerrada): ${p.n} prácticas cerradas${p.open?` y ${p.open} en curso`:''}${p.n?` · ganó el ${Math.round(p.w)} % · ${iaPct2(p.avg)} del margen por operación`:''}. Operaciones reales del bot: ${r.n} cerradas${r.open?`, ${r.open} en curso`:''}${r.n?` · ${Math.round(r.w)} % ganadas`:''}. Cada día el estudio mide su acierto real y ajusta el umbral de entrada.</div>`;}
const saveIAOPS=()=>{try{localStorage.setItem('cv_ia_ops',JSON.stringify(IAOPS.slice(-300)))}catch(e){}};
const iaOpLive=(x,p)=>x.mg*x.lev*(x.real+x.dir*(p/x.entry-1)*(3-x.hit)/3-IA_FEE);
function iaNtf(title,body,x){if(!IANTF)return;try{notify('🧠 IA · '+title,body,'ia-'+x.id,{sym:x.sym,tf:x.tf});}catch(e){}}
const iaOpNm=x=>`${x.sym.replace('USDT','')} ${x.dir>0?'LONG':'SHORT'} (${(IAOP_CFG[x.f]||{}).nm||''} ${x.tf})`;
function iaOpClose(x,px,st,why,t){x.real+=x.dir*(px/x.entry-1)*(3-x.hit)/3;x.st=st;x.why=why;x.closeT=t||Date.now();x.closePx=px;x.res=x.real;
  x.pnl=Math.max(-x.mg,x.mg*x.lev*(x.real-IA_FEE));iaNtf(`${st==='fail'?'✕':'✓'} cerró ${iaOpNm(x)}`,`${why} · ${fusd2(x.pnl)} (${x.mg} USD × ${x.lev})`,x);}
/* una vela de 1 min: primero el stop (lo más prudente), después los objetivos. Tocado el objetivo 1, el stop pasa a la entrada */
function iaOpStep(x,k){if(x.st!=='open')return false;const d=x.dir,stop=x.hit?x.entry:x.stop;
  if(d>0?k.low<=stop:k.high>=stop){iaOpClose(x,stop,x.hit?'win':'fail',x.hit?`Tocó ${x.hit}/3 objetivos y salió en la entrada`:'Tocó el stop',k.t+6e4);return true;}
  let ch=false;while(x.hit<3&&(d>0?k.high>=x.tps[x.hit]:k.low<=x.tps[x.hit])){x.real+=d*(x.tps[x.hit]/x.entry-1)/3;x.hit++;ch=true;
    if(x.hit<3)iaNtf(`🎯 objetivo ${x.hit} en ${iaOpNm(x)}`,`Cerró 1/3 en ${fp(x.tps[x.hit-1])}${x.hit===1?' · el stop pasa a la entrada: ya no puede perder':''}`,x);}
  if(x.hit>=3){x.st='win';x.why='Llegó a los 3 objetivos';x.closeT=k.t+6e4;x.closePx=x.tps[2];x.res=x.real;x.pnl=x.mg*x.lev*(x.real-IA_FEE);iaNtf(`✓ 3 objetivos en ${iaOpNm(x)}`,`${fusd2(x.pnl)} (${x.mg} USD × ${x.lev})`,x);}
  return ch;}
/* seguimiento con velas de 1 minuto desde que abrió (aunque la página haya estado cerrada) */
async function iaOpsTrack(){if(IATRK)return;IATRK=true;let ch=false;
  try{for(const x of IAOPS){if(x.st!=='open'||x.bot)continue;let from=x.chk||x.t;
      for(let g=0;g<15&&x.st==='open';g++){let b=null;try{b=(await getJ(`${KLU(x.sym)}?symbol=${x.sym}&interval=1m&startTime=${from}&limit=1000`)).map(toBar);}catch(e){}
        if(!b){const p=tickers[x.sym]&&tickers[x.sym].c;if(p&&iaOpStep(x,{t:Date.now()-6e4,high:p,low:p,close:p}))ch=true;break;}
        const now=Date.now();let n=0;for(const k of b){if(k.t+6e4>now)break;if(k.t>=x.t+x.age)break;n++;if(iaOpStep(x,k))ch=true;from=k.t+6e4;if(x.st!=='open')break;}
        x.chk=from;ch=true;if(b.length<1000||!n)break;}
      if(x.st==='open'&&Date.now()>=x.t+x.age){const p=tickers[x.sym]&&tickers[x.sym].c||x.entry;iaOpClose(x,p,x.hit||x.dir*(p-x.entry)>0?'win':'exp','Se cumplió el tiempo máximo');ch=true;}}}
  finally{IATRK=false;if(ch){saveIAOPS();if(IAOPEN)iaRender();}}}
/* datos de futuros en vivo (los mismos 6 que estudia la IA): interés abierto 24 h y 1 h, flujo comprador/vendedor de la última hora,
   posición de los traders grandes, de los minoristas y el último funding. Los de dirección se multiplican por ella. */
var IAFX={};
async function iaFutRaw(s){const c=IAFX[s];if(c&&Date.now()-c.t<5*6e4)return c.v;const F='https://fapi.binance.com';
  try{const [oi,tk,tp,gl,pi]=await Promise.all([getJ(`${F}/futures/data/openInterestHist?symbol=${s}&period=5m&limit=289`),getJ(`${F}/futures/data/takerlongshortRatio?symbol=${s}&period=5m&limit=12`),
      getJ(`${F}/futures/data/topLongShortPositionRatio?symbol=${s}&period=5m&limit=1`),getJ(`${F}/futures/data/globalLongShortAccountRatio?symbol=${s}&period=5m&limit=1`),getJ(`${F}/fapi/v1/premiumIndex?symbol=${s}`)]);
    const L=v=>v>0?Math.log(v):0,o=oi.map(x=>+x.sumOpenInterestValue);if(o.length<200)throw 0;
    const v={oi24:o.at(-1)/o[0]-1,oi1:o.at(-1)/o[o.length-13]-1,tk:tk.reduce((a,x)=>a+L(+x.buySellRatio),0)/(tk.length||1),top:L(+tp[0].longShortRatio),ret:L(+gl[0].longShortRatio),f:+pi.lastFundingRate*1e4};
    IAFX[s]={t:Date.now(),v};return v;}catch(e){IAFX[s]={t:Date.now(),v:null};return null;}}
async function iaFutX(s,d){const v=await iaFutRaw(s);if(!v)return null;const x=[v.oi24,v.oi1,d*v.tk,d*v.top,d*v.ret,d*v.f];return x.every(isFinite)?x:null;}
async function iaIdeasScan(){if(IAIBUSY||!IAM||!window.IA)return;IAIBUSY=true;IAIT=Date.now();const out=[];
  try{const btcSide=async tf=>{try{const b=(await kl('BTCUSDT',tf,80)).slice(0,-1),e=IA._.ema(b.map(x=>x.close),50);return b.at(-1).close>e.at(-1)?1:-1;}catch(e){return 0;}};
    for(const [f,tfs,U,cap,r,ka] of [['tr',['4h'],universe('medio'),NEWG.medio.max,NEWG.medio.r,NEWG.medio.a],['sh',['15m','30m'],universe('x'),NEWG.x.max,NEWG.x.r,NEWG.x.a]]){ // octubre 2026: misma geometría con la que aprende (antes usaba la vieja: el stop y los objetivos no coincidían con su entrenamiento)
      const E=IAM[f]&&IAM[f].entry,PR=E&&E.test&&E.test.propias;
      /* octubre 2026: además de ganar ≥ 1 % por operación en la prueba, tiene que acertar al menos como los bots (TRADING 70 %, SHOOTER 80 % de ganadas) */
      const WMIN=f==='tr'?70:80,EF=E&&E.futuros&&E.futuros.usar&&E.futuros.test&&E.futuros.test.pct>=1&&(E.futuros.test.obj1||0)>=WMIN?E.futuros:null;
      /* octubre 2026: solo opera sola si en la prueba sus entradas ganaron al menos 1 % del margen por operación (antes alcanzaba con apenas > 0) */
      if(!E||E.thr==null||!PR||!((PR.pct>=1&&PR.pct>PR.base_pct&&(PR.gana||PR.obj1||0)>=WMIN)||EF))continue; // solo busca donde sus entradas propias ganaron en la prueba
      for(const tf of tfs){const bs=await btcSide(tf);
        for(const s of U){try{const b=(await kl(s,tf,300)).slice(0,-1);if(b.length<220)continue;const P=IA.prep(b),j=b.length-1,c=b[j].close;let d=0;
            if(f==='tr'){const st=P.st[j];if(st&&P.e200[j]!=null&&Math.sign(P.e21[j]-P.e50[j])===st&&Math.sign(c-P.e200[j])===st)d=st;if(d<0&&!cycFall(Date.now()))d=0;} // la IA tampoco abre shorts fuera de la fase de caída
            else{const z=P.bs[j]?(c-P.bm[j])/P.bs[j]:0;if(z<=-1.8&&P.r7[j]!=null&&P.r7[j]<=35)d=1;}
            if(!d)continue;const xv=IA.entryX(P,j,d,bs);let p,fx=null;
            if(EF){fx=await iaFutX(s,d);}if(fx){p=IA.predict(EF.model,xv.concat(fx));if(p<EF.thr)continue;}else{if(!(PR.pct>=1&&PR.pct>PR.base_pct&&(PR.gana||PR.obj1||0)>=WMIN))continue;p=IA.predict(E.model,xv);if(p<E.thr)continue;}
            const sl=Math.min(cap,Math.max(.004,ka*(P.atr[j]||0)/c));out.push({id:s+'-'+f+'-'+tf+'-'+b[j].t,f,tf,sym:s,dir:d,p,entry:c,sl,tps:[1,2,3].map(k=>c*(1+d*k*r*sl)),stop:c*(1-d*sl),t:b[j].t+TF_MS[tf],fut:!!fx,why:fx?IA.explain(EF.model,xv.concat(fx),IA.ENTRY_F.concat(['oi24','oi1','taker','top','retail','funding'])).slice(0,3):IA.explain(E.model,xv,IA.ENTRY_F).slice(0,3)});}catch(e){}
          await new Promise(z=>setTimeout(z,80));}}}
    IAIDEAS=out.sort((a,b)=>b.p-a.p).slice(0,10);
    saveIAOPS();return; // octubre 2026: solo el bot 24 h abre operaciones de la IA (así son iguales en todas las cuentas y dispositivos); la página muestra las ideas
    for(const x of IAIDEAS){const C=IAOP_CFG[x.f];if(Date.now()-x.t>TF_MS[x.tf])continue; // solo velas recién cerradas: precio de entrada real
      if(IAOPS.some(y=>y.sym===x.sym&&y.f===x.f&&(y.st==='open'||x.t-y.t<C.cool)))continue;
      if(IAOPS.filter(y=>y.f===x.f&&y.st==='open').length>=C.max)continue;
      const o=iaOpFix({id:x.id,f:x.f,tf:x.tf,sym:x.sym,dir:x.dir,p:x.p,entry:x.entry,sl:x.sl,tps:x.tps,stop:x.stop,t:x.t,hit:0,st:'open',why0:iaWhy(x.why)});IAOPS.push(o);
      iaNtf(`nueva operación ${iaOpNm(o)}`,`Entrada ${fp(o.entry)} · objetivo 1 ${fp(o.tps[0])} · stop ${fp(o.stop)} · puntaje ${Math.round(o.p*100)} % · ${o.mg} USD × ${o.lev}`,o);}
    saveIAOPS();}finally{IAIBUSY=false;if(IAOPEN)iaRender();}}
function iaOpsStats(L){const C=L.filter(x=>x.st!=='open'),g=C.filter(x=>x.pnl>0).reduce((s,x)=>s+x.pnl,0),l=C.filter(x=>x.pnl<0).reduce((s,x)=>s+x.pnl,0),n=C.length;
  return {all:L.length,n,open:L.length-n,o1:n?C.filter(x=>x.hit>=1).length/n*100:null,o3:n?C.filter(x=>x.hit>=3).length/n*100:null,stop:C.filter(x=>x.st==='fail').length,
    win:n?C.filter(x=>x.pnl>0).length/n*100:null,g,l,net:g+l,avg:n?(g+l)/n:null,pf:l<0?g/-l:null,worst:n?Math.min(...C.map(x=>x.pnl)):null,best:n?Math.max(...C.map(x=>x.pnl)):null};}
function iaOpsHTML(){const L=IAOPS.filter(x=>IAOF==='all'||x.f===IAOF),S=iaOpsStats(L),T=f=>IAM&&IAM[f]&&IAM[f].entry&&IAM[f].entry.test.propias;
  const d0=IAOPS.length?Math.min(...IAOPS.map(x=>x.t)):0;
  const res=x=>{if(x.st==='open'){const p=tickers[x.sym]&&tickers[x.sym].c,v=p?iaOpLive(x,p):0;return `<span class="live">EN VIVO</span> <span class="${v>=0?'up':'dn'}">${fusd2(v)}</span> <span class="ia-mut">· ${x.hit}/3</span>`;}
    return `<span class="${x.pnl>=0?'up':'dn'}">${x.st==='fail'?'✕':'✓'} ${esc(x.why||'')} · ${fusd2(x.pnl||0)}</span>`;};
  const rows=L.slice().sort((a,b)=>(a.st==='open'?0:1)-(b.st==='open'?0:1)||b.t-a.t).slice(0,60).map(x=>`<div class="ia-orow ${x.st}"><div><span class="ht">${new Date(x.t).toLocaleString('es-AR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}</span> <b>${x.sym.replace('USDT','')}</b> <span class="${x.dir>0?'up':'dn'}">${x.dir>0?'▲ LONG':'▼ SHORT'}</span> <small>${(IAOP_CFG[x.f]||{}).nm} · ${x.tf} · puntaje ${Math.round(x.p*100)} % · ${x.mg} USD × ${x.lev}</small></div>
      <div>${res(x)}</div><div class="ia-mut">${iaMas(`Entrada ${fp(x.entry)} · stop ${fp(x.hit?x.entry:x.stop)}`,`Entrada ${fp(x.entry)} · objetivos ${x.tps.map(fp).join(' / ')} · stop ${fp(x.hit?x.entry:x.stop)}${x.hit&&x.st==='open'?' (en la entrada)':''}${x.why0?` · por qué entró: ${esc(x.why0)}`:''}`)}</div></div>`).join('');
  const pr=[['tr','TRADING (4 h)'],['sh','SHOOTER (15 y 30 min)']].map(([f,nm])=>{const x=T(f);if(!x||!x.n)return '';const ok=x.pct>0&&x.pct>x.base_pct;
    return `<div class="ia-mut">${iaMas(`${nm}: ${iaD(x.obj1)} % al objetivo 1, ${iaPct2(x.pct)} por op. ${ok?'<b class="up">Opera.</b>':'<b>No opera.</b>'}`,`${nm}: en los meses que no vio, sus entradas llegaron al objetivo 1 el ${iaD(x.obj1)} % (todas las posibles: ${iaD(x.base_obj1)} %), ${iaPct2(x.pct)} por operación (todas: ${iaPct2(x.base_pct)}), unas ${iaD(x.por_dia)} por día${x.peor!=null?`, peor operación ${iaPct2(x.peor)}`:''}. ${ok?'<b class="up">Opera.</b>':'<b>No opera todavía: no ganaron plata.</b>'}`)}</div>`;}).join('');
  const ideas=iaPractica()+(IAIDEAS.length?`<div class="ia-mut">Mejores puntajes ahora: ${IAIDEAS.slice(0,5).map(x=>`${x.sym.replace('USDT','')} ${x.dir>0?'▲':'▼'} ${x.tf} (${Math.round(x.p*100)} %)`).join(' · ')}</div>`:`<div class="ia-mut">${IAIBUSY||!IAIT?'Buscando entradas…':iaMas('Sin entradas buenas ahora.','En la última búsqueda no encontró ninguna entrada con puntaje alto. Busca de nuevo cada 15 minutos.')}</div>`);
  return `<div class="ia-ops-h"><div class="ia-tabs">${[['all','Todas'],['tr','TRADING'],['sh','SHOOTER']].map(([k,t])=>`<button type="button" data-iaof="${k}" class="${IAOF===k?'on':''}">${t}</button>`).join('')}</div>
      <button type="button" class="iab ${IANTF?'on':''}" data-iantf="1">🔔 Avisos de la IA: ${IANTF?'activados':'desactivados'}</button></div>
    <div class="int-g ia-g"><div>Operaciones<b>${S.all}</b><small>${S.n} cerradas · ${S.open} en curso</small></div>
      <div>Llegó al objetivo 1<b>${pc0(S.o1)}</b><small>ganadas: ${pc0(S.win)}</small></div>
      <div>Llegó a los 3 objetivos<b>${pc0(S.o3)}</b><small>de las cerradas</small></div>
      <div>Tocaron el stop<b class="dn">${S.stop}</b><small>${S.n?Math.round(S.stop/S.n*100)+' % de las cerradas':'—'}</small></div>
      <div>Ganado / perdido<b><span class="up">${intMoney(S.g)}</span></b><small class="dn">${intMoney(S.l)}</small></div>
      <div>Resultado neto<b class="${S.net>=0?'up':'dn'}">${intMoney(S.net)}</b><small>${S.avg!=null?intMoney(S.avg)+' por operación':'—'}</small></div>
      <div>Factor de ganancia<b>${S.pf!=null?S.pf.toFixed(2):'—'}</b><small>ganado ÷ perdido · más de 1 = gana</small></div>
      <div>Mejor / peor<b class="up">${S.best!=null?intMoney(S.best):'—'}</b><small class="dn">${S.worst!=null?intMoney(S.worst):'—'}</small></div></div>
    <div class="ia-mut">${iaMas(`Simulación ${IAOP_CFG.tr.mg} × ${IAOP_CFG.tr.lev} y ${IAOP_CFG.sh.mg} × ${IAOP_CFG.sh.lev}.`,`Simulación: ${IAOP_CFG.tr.mg} USD × ${IAOP_CFG.tr.lev} en TRADING y ${IAOP_CFG.sh.mg} USD × ${IAOP_CFG.sh.lev} en SHOOTER, con comisiones. Cierra 1/3 en cada objetivo y, tocado el objetivo 1, el stop pasa a la entrada. Se sigue con velas de 1 minuto${d0?` · desde el ${new Date(d0).toLocaleDateString('es-AR')}`:''}.`)}</div>
    ${ideas}${pr}${(()=>{const F=IAM&&IAM.sh&&IAM.sh.entry&&IAM.sh.entry.futuros;if(!F||!F.test)return '';const x=F.test;
      return `<div class="ia-mut">${iaMas(`SHOOTER con datos de futuros: ${iaD(x.obj1)} % al objetivo 1, ${iaPct2(x.pct)} por op. ${F.usar?'<b class="up">Lo usa.</b>':'<b>No lo usa todavía.</b>'}`,`Modelo que además mira interés abierto, flujo comprador/vendedor, traders grandes, minoristas y funding. En los meses que no vio: objetivo 1 el ${iaD(x.obj1)} %, ${iaPct2(x.pct)} por operación (todas las posibles: ${iaPct2(x.base_pct)}), unas ${iaD(x.por_dia)} por día, precisión ${iaD(x.auc)}. ${F.usar?'Le ganó al modelo de siempre en la validación: lo usa en vivo.':'Todavía no le gana al de siempre en la validación.'}`)}</div>`;})()}
    <div class="ia-list ia-olist">${rows||`<div class="ia-mut" style="padding:8px">${iaMas('Todavía no abrió ninguna.','Todavía no abrió ninguna operación. Abre sola cuando una entrada supera su umbral, solo en los modos donde sus entradas ganaron en la prueba. La búsqueda corre mientras la página está abierta.')}</div>`}</div>
    <div class="ia-mut">${iaMas('Entradas propias, en práctica.','No son señales de los bots: la IA las encontró sola mirando todas las monedas. Es una simulación en práctica, no un consejo.')}</div>`;}
function iaOpsTxt(){const S=iaOpsStats(IAOPS);if(!S.all)return 'Todavía no abrí ninguna operación propia. Abro solas cuando una entrada supera mi umbral y solo en los modos donde mis entradas ganaron en la prueba (hoy: '+(['tr','sh'].filter(f=>{const p=IAM&&IAM[f]&&IAM[f].entry&&IAM[f].entry.test.propias;return p&&p.pct>0&&p.pct>p.base_pct;}).map(f=>IAOP_CFG[f].nm).join(' y ')||'ninguno')+').';
  const open=IAOPS.filter(x=>x.st==='open');
  return `Mis operaciones propias (simulación): ${S.all} en total, ${S.n} cerradas y ${S.open} en curso.${S.n?`\nLlegaron al objetivo 1 el ${Math.round(S.o1)} %, ganadas el ${Math.round(S.win)} %, ${S.stop} tocaron el stop. Resultado neto ${intMoney(S.net)} (${intMoney(S.avg)} por operación), factor de ganancia ${S.pf!=null?S.pf.toFixed(2):'—'}.`:''}`
    +(open.length?'\nAbiertas ahora:\n'+open.map(x=>{const p=tickers[x.sym]&&tickers[x.sym].c;return `${iaOpNm(x)} · entrada ${fp(x.entry)} · ${x.hit}/3 objetivos${p?` · ahora ${fusd2(iaOpLive(x,p))}`:''}`;}).join('\n'):'');}
/* ---------- noticias que mueven el mercado ---------- */
function iaNewsHTML(){const L=(NTOP&&NTOP.items&&NTOP.items.length?NTOP.items:NEWS.items.filter(n=>n.imp>=2)).slice(0,5),N=IAM&&IAM.noticias||{};
  const it=L.length?L.map(n=>`<div class="ia-news"><span class="${n.sent>0?'up':n.sent<0?'dn':'ia-mut'}">${n.sent>0?'▲':n.sent<0?'▼':'•'}</span> ${iaCut(n.title,70)} <small>${esc(n.source||'')} · ${ago(n.t)}</small></div>`).join(''):'<div class="ia-mut">Cargando noticias…</div>';
  const fac=(typeof newsFactors==='function'?newsFactors():[]).map(f=>`${f.name}: ${f.txt}`).join(' · ');
  return `${it}${fac?`<div class="ia-mut">${iaCut(fac,60)}</div>`:''}<div class="ia-mut">${N.corr!=null?iaMas(`Influencia medida: ${iaD(N.corr)}.`,`Con ${N.muestras} horas medidas, la relación entre el clima de las noticias y el movimiento de BTC en las 4 h siguientes es ${iaN(N.corr,2)} (0 = no influye, 1 = influye siempre).`):iaMas(`Midiendo noticias: ${iaD(N.dias||0)} días.`,`La IA guarda cada hora el clima de las noticias y el precio de BTC para medir si de verdad mueven el mercado (lleva ${iaN(N.dias||0,1)} días; necesita unas 2 semanas para la primera medición y meses para usarlas en sus decisiones).`)}</div>`;}
/* ---------- chat con la IA ---------- */
var IACHAT=[];try{IACHAT=JSON.parse(localStorage.getItem('cv_ia_chat')||'[]')||[];}catch(e){}
const saveChat=()=>{try{localStorage.setItem('cv_ia_chat',JSON.stringify(IACHAT.slice(-40)))}catch(e){}};
const IA_MODELS=[['claude-haiku-4-5-20251001','Claude Haiku 4.5 (rápido y barato)'],['claude-sonnet-5-5','Claude Sonnet 5.5 (más preciso)']];
const iaKey=()=>{try{return localStorage.getItem('cv_ia_key')||'';}catch(e){return '';}},iaModel=()=>{try{return localStorage.getItem('cv_ia_model')||IA_MODELS[0][0];}catch(e){return IA_MODELS[0][0];}};
function iaSymsIn(q){const up=q.toUpperCase();return [...new Set((up.match(/\b[A-Z0-9]{2,10}\b/g)||[]).filter(w=>tickers[w+'USDT']||(IAM&&(IAM.syms||[]).includes(w))))].slice(0,4);}
function iaContext(q){const R=IAM||{},syms=iaSymsIn(q),recs=iaRecs(),fmtRec=r=>`${new Date(r[3]).toISOString().slice(0,16).replace('T',' ')} ${r[2]} ${IAMODO(r)} ${r[0]==='x'?'LONG':''} · bot ${r[4]} % (${r[5]}/3 objetivos) · IA ${r[6]} % (${r[7]}/3, ${IAKIND[r[9]]||r[9]} tras ${r[8]+1} velas de ${r[0]==='x'?(r[12]||'15m'):'1 h'}, a ${r[10]})`;
  const mine=recs.filter(r=>syms.includes(r[2])).slice(0,12).map(fmtRec),last=recs.slice(0,12).map(fmtRec);
  const live=IALIVE.map(([q2,a])=>`${q2.sym} ${q2.dir>0?'LONG':'SHORT'} (${q2.src}): ${IALAB[a.st][1]} · probabilidad de seguir a favor ${Math.round(a.p*100)} % · ganancia ahora ${a.g.toFixed(2)} % del precio · objetivos ${a.hits}/3`);
  const ops=OPS.filter(o=>syms.includes(o.sym.replace('USDT',''))).slice(-8).map(o=>`${new Date(o.t).toISOString().slice(0,16)} ${o.sym} ${o.m==='x'?'SHOOTER':o.setup==='tp-x'?'TRADING+':'TRADING'} ${o.dir>0?'LONG':'SHORT'} entrada ${o.entry} estado ${o.state} objetivos ${o.hit||0}/3 ${o.why||''} resultado ${o.pnl!=null?o.pnl+' USD':'en curso'}`);
  const news=(NTOP&&NTOP.items||[]).slice(0,5).map(n=>`${n.title} (${n.sent>0?'positiva':n.sent<0?'negativa':'neutral'}, ${ago(n.t)})`);
  const px=syms.map(s=>tickers[s+'USDT']?`${s}: ${tickers[s+'USDT'].c} (${(tickers[s+'USDT'].p||0).toFixed(2)} % en 24 h)`:'').filter(Boolean);
  return `Sos la IA de CRIPTO-LIVE, una página argentina de señales de cripto y acciones. Respondé en español rioplatense (voseo), claro y corto, sin jerga innecesaria.
Reglas: usá solo los datos de abajo para hablar de resultados, no inventes números; si no tenés el dato, decilo. Explicá el porqué de cada salida con los datos (objetivos tocados, stop, probabilidad, indicadores). No des asesoramiento financiero personalizado ni prometas ganancias: aclará que es información para que la persona decida. Sé honesto: hoy la IA todavía no le gana a los bots en los meses de prueba.
CÓMO FUNCIONA: los bots dan señales con reglas fijas (TRADING 4 h: retroceso en tendencia con BTC a favor, 350 USD × 10; (TRADING+ fue eliminado en octubre 2026); SHOOTER 15 y 30 min: rebote tras caída de 3 % en 1 h con la tendencia de 1 h a favor, 50 USD × 15; ACCIONES: rebote tras caída de 6 meses o ruptura de 20 días con volumen, con el S&P 500 sobre su media de 200 días · stop 2,5 × ATR diario · objetivos 3 / 6 / 9 veces el stop · 500 USD con apalancamiento según la acción (tocar el stop cuesta ~40 % del margen)). Cierran 1/3 en cada objetivo y pasan el stop a la entrada tras el objetivo 1. La IA usa las mismas entradas pero decide sola cuándo salir: en cada cierre de vela calcula la probabilidad de que el precio avance 1,5 ATR a favor antes de retroceder 1,5 ATR; si baja del umbral sale; si sigue alta, mantiene aunque el bot haya cerrado. Stop de seguridad: entrada tras el objetivo 1, luego el objetivo anterior. Se reentrena cada día con el último año; cada mes solo aprendió con operaciones ya terminadas.
EFECTIVIDAD (operaciones ganadas y ganancia por operación en % del margen): ${JSON.stringify(R.resumen||{})}
ESTIMACIÓN PARA ALCANZAR A LOS BOTS: ${iaEtaTxt()}
AUTOEVALUACIÓN: progreso general ${R.progreso&&R.progreso.valor} % (100 % = nivel actual de los bots; junta ganancia por operación, pérdidas, peor operación, % ganadas y señales buenas propias: ${(R.progreso&&R.progreso.partes||[]).map(x=>x.nombre+' '+x.pct+' %').join(', ')}) (objetivos sucesivos: ${IA_META.join(', ')} %; cuando llega a uno sigue con el próximo). Objetivos de calidad: ${iaGoals().map(g=>(g[1]?'✓ ':'✗ ')+g[0]+' ('+g[2]+')').join('; ')}.
OPERACIONES PROPIAS DE LA IA: ${iaOpsTxt().replace(/\n/g,' · ')}
 ${(R.progreso&&R.progreso.notas||[]).join(' ')}
PRUEBA DE SALIDAS: TRADING/TRADING+ ${JSON.stringify(R.tr&&R.tr.exit&&R.tr.exit.test&&{bot:R.tr.exit.test.bot,ia:R.tr.exit.test.ia,auc:R.tr.exit.test.auc})} · SHOOTER ${JSON.stringify(R.sh&&R.sh.exit&&R.sh.exit.test&&{bot:R.sh.exit.test.bot,ia:R.sh.exit.test.ia,auc:R.sh.exit.test.auc})}
INDICADORES QUE MÁS PESAN PARA SALIR: ${(R.tr&&R.tr.exit&&R.tr.exit.imp||[]).slice(0,6).map(x=>IA.NAMES[x[0]]||x[0]).join(', ')}
ENTRADAS PROPIAS (prueba): TRADING ${JSON.stringify(R.tr&&R.tr.entry&&R.tr.entry.test.propias)} SHOOTER ${JSON.stringify(R.sh&&R.sh.entry&&R.sh.entry.test.propias)}
IDEAS PROPIAS AHORA: ${IAIDEAS.map(x=>`${x.sym} ${x.dir>0?'LONG':'SHORT'} ${x.tf} puntaje ${Math.round(x.p*100)} %`).join('; ')||'ninguna'}
OPERACIONES ABIERTAS Y QUÉ HARÍA LA IA: ${live.join(' | ')||'ninguna'}
${mine.length?'OPERACIONES TERMINADAS DE LAS MONEDAS PREGUNTADAS (simulación del año): '+mine.join(' | '):'ÚLTIMAS OPERACIONES TERMINADAS (simulación del año): '+last.join(' | ')}
${ops.length?'OPERACIONES GUARDADAS EN LA PÁGINA DE ESAS MONEDAS: '+ops.join(' | '):''}
${px.length?'PRECIOS AHORA: '+px.join(' · '):''}
NOTICIAS MÁS RELEVANTES AHORA: ${news.join(' | ')||'sin datos'} · ${(typeof newsFactors==='function'?newsFactors():[]).map(f=>f.name+': '+f.txt).join(' · ')}
HORA: ${new Date().toISOString()}`;}
function iaLocalAnswer(q){const syms=iaSymsIn(q),recs=iaRecs().filter(r=>syms.includes(r[2])).slice(0,3);
  if(recs.length)return recs.map(r=>`${r[2]} (${IAMODO(r)}, ${new Date(r[3]).toLocaleString('es-AR')}): el bot hizo ${iaPct(r[4])} con ${r[5]}/3 objetivos. La IA hizo ${iaPct(r[6])}: ${IAKIND[r[9]]||r[9]} a las ${r[8]+1} velas de ${r[0]==='x'?(r[12]||'15m'):'1 h'}, en ${fp(r[10])}${r[9]==='ia'?', porque su probabilidad de que siguiera a favor bajó del umbral':r[9]==='seguro'?', porque el precio volvió a su stop de seguridad después de tocar un objetivo':''}.`).join('\n\n')+'\n\nPara charlar de cualquier tema (noticias, por qué conviene o no una entrada, etc.) cargá tu clave de API abajo.';
  return 'Sin clave de API respondo con los datos de la página: escribí el nombre de una moneda (por ejemplo "¿por qué salió en BTC?"). Para preguntar cualquier cosa, cargá tu clave de API de Anthropic abajo: se guarda solo en este navegador.';}
/* ---------- chat sin clave: entiende preguntas y calcula la respuesta con los datos en vivo ---------- */
const IA_NOMBRES={bitcoin:'BTC',ethereum:'ETH',ether:'ETH',solana:'SOL',cardano:'ADA',ripple:'XRP',dogecoin:'DOGE',doge:'DOGE',litecoin:'LTC',polkadot:'DOT',chainlink:'LINK',avalanche:'AVAX',binance:'BNB',tron:'TRX',polygon:'POL',near:'NEAR',sui:'SUI',pepe:'PEPE',shiba:'SHIB',ton:'TON',aptos:'APT',arbitrum:'ARB',optimism:'OP',worldcoin:'WLD',ondo:'ONDO'};
const iaStrip=h=>String(h||'').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ');
const iaModoTxt={trading:'TRADING (4 h): busca un retroceso dentro de una tendencia alineada (Supertrend, EMA 21/50/200) con BTC a favor y volumen bajo; el retroceso tiene que frenar antes de la EMA 50. 350 USD × 10, stop 3 × ATR (máx. 3,6 %), objetivos 0,5 / 1 / 1,5 × stop.',
  'trading+':'TRADING+ fue eliminado en octubre 2026 (ya no da señales). Era (4 h): tendencia muy fuerte (ADX ≥ 35) que ya se movió 1 % a favor en 24 h con el flujo de órdenes a favor. 350 USD × 10, stop 3 × ATR (máx. 7,6 %), objetivos 0,35 / 0,7 / 1,05 × stop y aviso de salida si se da vuelta.',
  shooter:'SHOOTER (15 y 30 min): compra el rebote cuando una moneda cae 3 % en una hora, cierra bajo la banda inferior de Bollinger con RSI 7 en sobreventa y la tendencia de 1 h sigue a favor. 50 USD × 15, stop 3 × ATR (máx. 5 %), objetivos 0,35 / 0,7 / 1,05 × stop, plazo 12 h.',
  acciones:'ACCIONES (diario, v6): rebote tras caída de 6 meses o ruptura de 20 días con volumen, con el S&P 500 sobre su media de 200 días · stop 2,5 × ATR diario · objetivos 3 / 6 / 9 veces el stop · 500 USD con apalancamiento según la acción (tocar el stop cuesta ~40 % del margen).',
  pilotear:'PILOTEAR: cargás tu operación real y la página te sigue: stop sugerido de 3 × ATR, aviso si una vela de 1 h cierra a mitad de camino al stop, y un semáforo con 5 factores de la entrada.',
  salvavidas:'Salvavidas (solo TRADING): si el precio llega al 65 % del camino al stop sin tocar objetivos y los datos siguen confirmando, se suma medio margen para mejorar la entrada promedio.',
  ia:'La IA usa las mismas entradas que los bots pero decide sola cuándo salir: en cada cierre de vela estima la probabilidad de que el precio avance 1,5 ATR a favor antes de retroceder 1,5 ATR. Se reentrena cada día con el último año y solo cambia el plan del bot cuando le gana en meses que no usó para aprender.'};
async function iaAnalyze(sym){const s=sym+'USDT',t=tickers[s];if(!t)return `No encuentro ${sym} entre las monedas con USDT.`;
  const out=[`📊 ${sym} ahora: ${fp(t.c)} (${iaPct(t.p||0).replace(' %','')} % en 24 h).`];
  try{const [b4,b15]=await Promise.all([kl(s,'4h',300),kl(s,'15m',300)]);const c4=b4.slice(0,-1),P=IA.prep(c4),j=c4.length-1,c=c4[j].close;
    const st=P.st[j],al=Math.sign(P.e21[j]-P.e50[j]),ab=P.e200[j]!=null?Math.sign(c-P.e200[j]):0,r14=P.r14[j],adx=P.adx[j],d50=P.atr[j]?(c-P.e50[j])/P.atr[j]:0;
    const tend=st===al&&al===ab?(st>0?'alcista y alineada (Supertrend, EMA 21/50 y precio sobre la EMA 200)':'bajista y alineada (Supertrend, EMA 21/50 y precio bajo la EMA 200)'):'mezclada: los indicadores de tendencia no coinciden';
    out.push(`Tendencia de 4 h ${tend}. RSI 14 en ${r14!=null?r14.toFixed(0):'—'}${r14>70?' (sobrecompra)':r14<30?' (sobreventa)':''}, ADX ${adx!=null?adx.toFixed(0):'—'}${adx>=25?' (tendencia con fuerza)':' (sin mucha fuerza)'}, precio a ${iaN(Math.abs(d50),1)} ATR ${d50>=0?'sobre':'bajo'} la EMA 50.`);
    const E=IAM&&IAM.tr&&IAM.tr.entry;if(E&&st){let btc=0;try{const bb=(await kl('BTCUSDT','4h',80)).slice(0,-1),e=IA._.ema(bb.map(x=>x.close),50);btc=bb.at(-1).close>e.at(-1)?1:-1;}catch(e){}
      const p=IA.predict(E.model,IA.entryX(P,j,st,btc));out.push(`Puntaje de entrada de la IA para un ${st>0?'LONG':'SHORT'} en 4 h: ${Math.round(p*100)} % (${p>=E.thr?'alto: está entre sus mejores':p<=E.q[0]?'bajo':'medio'}). BTC está ${btc>0?'sobre':'bajo'} su EMA 50 de 4 h${btc===st?', a favor':', en contra'}.`);}
    const c15=b15.slice(0,-1),Q=IA.prep(c15),k=c15.length-1,z=Q.bs[k]?(c15[k].close-Q.bm[k])/Q.bs[k]:0,drop=(c15[k].close/c15[k-4].close-1)*100;
    out.push(`En 15 min: ${z<=-1.8?'está bajo la banda inferior de Bollinger':z>=1.8?'está sobre la banda superior de Bollinger':'dentro de las bandas de Bollinger'}, RSI 7 en ${Q.r7[k]!=null?Q.r7[k].toFixed(0):'—'}, ${iaPct(drop)} en la última hora.${drop<=-3&&z<=-1.8?' Es el tipo de caída que busca SHOOTER (falta que la tendencia de 1 h esté a favor).':''}`);
    try{const D=await pilData(s);for(const d of [1,-1]){const S=pilSemaforo(D,d);if(S&&(d===st||!st))out.push(`Semáforo para un ${d>0?'LONG':'SHORT'}: ${S.k}/5 · ${S.lab}.`);}}catch(e){}
  }catch(e){out.push('No pude bajar las velas para analizarla ahora.');}
  const sig=['medio','x'].flatMap(m=>(SIG[m]||[]).filter(x=>x.state==='live'&&x.sym===s).map(x=>[m,x]));
  out.push(sig.length?`Hay una señal viva: ${sig.map(([m,x])=>`${m==='x'?'SHOOTER':x.plus?'TRADING+':'TRADING'} ${x.dir>0?'LONG':'SHORT'} con ${x.conf} % de acierto histórico (entrada ${fp(x.zl)} – ${fp(x.zh)}, objetivo 1 ${fp(x.tp0||x.tp1)}, stop ${fp(x.sl)})`).join('; ')}.`:'Ningún bot tiene una señal viva en esta moneda: según sus reglas no es un buen momento para entrar.');
  const id=IAIDEAS.find(x=>x.sym===s);if(id)out.push(`💡 Además está entre las entradas que encontró la IA sola: ${id.dir>0?'LONG':'SHORT'} en ${id.tf}, entrada ${fp(id.entry)}, objetivo 1 ${fp(id.tps[0])}, stop ${fp(id.stop)}.`);
  out.push('Es información para que decidas vos, no un consejo de inversión.');return out.join('\n');}
function iaResumenTxt(){const R=IAM&&IAM.resumen,P=IAM&&IAM.progreso;if(!R)return 'Todavía no tengo el resumen de la comparación.';
  const l=['TRADING','SHOOTER'].map(m=>{const x=R['3meses'][m];return x&&x.n?`${m}: bot ${iaN(x.bot_gana,0)} % ganadas y ${iaPct(x.bot_pct)} por operación · IA ${iaN(x.ia_gana,0)} % y ${iaPct(x.ia_pct)}`:'';}).filter(Boolean);
  return `${P&&P.valor!=null?`Mi progreso general es ${iaN(P.valor,0)} % en los últimos 3 meses (100 % = el nivel de los bots).\n${(P.partes||[]).map(x=>'· '+x.nombre+': '+iaN(x.pct,0)+' %').join('\n')}\n`:''}${l.join('\n')}\n${(P&&P.notas||[]).join('\n')}`;}
function iaMisResultados(){const now=Date.now(),L=OPS.filter(o=>now-o.t<7*864e5&&o.state!=='open'&&(o.m==='medio'||o.m==='x'||o.m==='a'));if(!L.length)return 'En los últimos 7 días no se cerró ninguna operación en esta página.';
  const by={};for(const o of L){const k=o.m==='x'?'SHOOTER':o.m==='a'?'ACCIONES':o.setup==='tp-x'?'TRADING+':'TRADING';const b=by[k]=by[k]||{n:0,w:0,u:0};b.n++;if((o.pnl||0)>0)b.w++;b.u+=o.pnl||0;}
  const tot=L.reduce((a,o)=>a+(o.pnl||0),0);return `Últimos 7 días (simulación de la página): ${L.length} operaciones cerradas, resultado ${tot>=0?'+':''}${tot.toFixed(2).replace('.',',')} USD.\n`+Object.entries(by).map(([k,b])=>`${k}: ${b.n} operaciones, ${b.w} ganadas (${Math.round(b.w/b.n*100)} %), ${b.u>=0?'+':''}${b.u.toFixed(2).replace('.',',')} USD`).join('\n');}
function iaExplain(n){const T=typeof TL!=='undefined'?TL:{};
  for(const k of ['trading+','trading','shooter','acciones','pilotear','salvavidas','ia'])if(new RegExp('(^|[^a-z])'+k.replace('+','\\+')+(k==='trading'?'(?!\\+)':'')+'(?![a-z])').test(n))return iaModoTxt[k];
  let best=null;for(const [k,v] of Object.entries(T)){const words=iaNorm(iaStrip(v.t)).replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>=3);if(n.includes(k)||words.some(w=>n.includes(w))){best=v;break;}}
  return best?`${iaStrip(best.t)}: ${iaStrip(best.b)}${best.h?'\nCómo usarlo: '+best.h.map(iaStrip).join(' · '):''}`:null;}
/* preguntas sugeridas que cambian con lo que pasa ahora */
/* texto sin tildes ni signos: "¿Por qué saliste en BTC?" = "por que saliste en btc" */
const iaNorm=q=>q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[¿?¡!.,;:()"'`]/g,' ').replace(/\s+/g,' ').trim();
/* distancia entre palabras (cuántas letras cambian): así entiende "bitcon", "shoter", "notcias" */
function iaLev(a,b){if(a===b)return 0;if(Math.abs(a.length-b.length)>2)return 9;const d=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t;}}return d[b.length];}
const iaTol=w=>w.length>=8?2:w.length>=4?1:0;
/* ¿aparece alguna de estas palabras (o algo parecido)? las que terminan en * aceptan cualquier final */
function iaHas(n,words){const toks=n.split(' ');for(const w of words){if(w.includes(' ')){if(n.includes(w))return true;continue;}
    const pre=w.endsWith('*'),k=pre?w.slice(0,-1):w;for(const t of toks){if(pre?t.startsWith(k)||(t.length>=k.length-1&&[k.length-1,k.length,k.length+1].some(L=>iaLev(t.slice(0,L),k)<=iaTol(k))):t===k||iaLev(t,k)<=iaTol(k))return true;}}return false;}
const IA_STOP=new Set('uso usar pongo pone meto invierto stop objetivo objetivos apalancamiento margen riesgo cuanto cuanta abriste operacion operaciones tus vos conviene cual donde nivel niveles soporte resistencia liquidacion tamano posicion compara comparar versus capital tengo dolares usd usdt que por con los las del una hoy mas muy sin bot vos ves hay son como esta para entro tengo cual cuando donde algo todo todas bien mal buena bueno entrar salir sali gane gano perdi modo modos dame decime ahora esto ese esa eso tal vez dia dias hora horas semana mes meses ano entre sobre bajo alto alta baja precio long short subir bajar compra venta comprar vender senal senales moneda monedas cripto criptos crypto ganar perder'.split(' '));
function iaSymsIn2(q){const out=new Set(),n=iaNorm(q),toks=n.split(' ');
  const all=Object.values(tickers).filter(t=>/USDT$/.test(t.s)&&!STABLE.test(t.s)&&t.q>2e6).sort((a,b)=>b.q-a.q).map(t=>t.s.replace('USDT','').toLowerCase());
  for(const t of toks){if(t.length<2||IA_STOP.has(t))continue;
    if(IA_NOMBRES[t]){out.add(IA_NOMBRES[t]);continue;}
    if(t.length>=2&&tickers[t.toUpperCase()+'USDT']&&(t.length>=3||/[0-9]/.test(t)||q.includes(t.toUpperCase()))){out.add(t.toUpperCase());continue;}
    if(t.length>=5){const nm=Object.keys(IA_NOMBRES).find(k=>iaLev(t,k)<=iaTol(k));if(nm){out.add(IA_NOMBRES[nm]);continue;}}
    if(t.length>=4){const s=all.slice(0,150).find(x=>x.length>=3&&iaLev(t,x)===1);if(s)out.add(s.toUpperCase());}}
  return [...out].slice(0,3);}
async function iaBest(){const L=[];
  for(const m of ['medio','x'])for(const x of (SIG[m]||[]).filter(s=>s.state==='live'))L.push({k:3+x.conf/100,t:`${x.sym.replace('USDT','')} ${x.dir>0?'LONG':'SHORT'} en ${m==='x'?(x.tf||'15m')+' (SHOOTER)':'4 h ('+(x.plus?'TRADING+':'TRADING')+')'}: señal viva de un bot con ${x.conf} % de acierto histórico · entrada ${fp(x.zl)} – ${fp(x.zh)} · objetivo 1 ${fp(x.tp0||x.tp1)} · stop ${fp(x.sl)}`});
  if(!IAIT||Date.now()-IAIT>15*6e4)await iaIdeasScan();
  const pr=IAM&&IAM.sh&&IAM.sh.entry&&IAM.sh.entry.test.propias;
  for(const x of IAIDEAS)L.push({k:2+x.p,t:`${x.sym.replace('USDT','')} ${x.dir>0?'LONG':'SHORT'} en ${x.tf}: entrada que encontró la IA (puntaje ${Math.round(x.p*100)} %${pr?`; en la prueba, este tipo llegó al objetivo 1 el ${iaN(pr.obj1,0)} %`:''}) · entrada ${fp(x.entry)} · objetivo 1 ${fp(x.tps[0])} · stop ${fp(x.stop)}`});
  for(const x of (SIG.a||[]).filter(s=>s.state==='live'))L.push({k:2.5,t:`${x.sym} (acción) LONG en velas diarias: señal de ACCIONES con ${x.conf} % · objetivo 1 ${fp(x.tp0||x.tp1)} · stop ${fp(x.sl)}`});
  if(!L.length)return 'Ahora ninguna cripto cumple las reglas de los bots ni tiene un puntaje alto de la IA: lo mejor es esperar. Los bots revisan todo el tiempo y te avisan apenas aparezca una (TRADING en 4 h, SHOOTER en 15 y 30 min).';
  return 'Lo mejor para entrar ahora, ordenado de más a menos confiable:\n'+L.sort((a,b)=>b.k-a.k).slice(0,5).map((x,i)=>`${i+1}. ${x.t}`).join('\n')+'\nLas señales de los bots están probadas en un año; las de la IA todavía están en práctica. No es un consejo de inversión.';}
function iaEficiencia(){const j=window.HISTYR,R=IAM&&IAM.resumen;if(!j||!j.ops)return iaResumenTxt();const by={};
  for(const o of j.ops){if(o[6]===0)continue;const k=o[0]==='x'?'SHOOTER':o[1]==='tp-x'?'TRADING+':'TRADING';const b=by[k]=by[k]||{n:0,h:0,u:0};b.n++;if(o[5]>=1)b.h++;b.u+=o[7];}
  const mg={TRADING:350,'TRADING+':350,SHOOTER:50},tf={TRADING:'4 h','TRADING+':'4 h',SHOOTER:'15 y 30 min'};
  return 'Eficiencia de cada modo en el último año (simulación con Binance):\n'+Object.entries(by).map(([k,b])=>`${k} (${tf[k]}): llega al objetivo 1 el ${Math.round(b.h/b.n*100)} %, ${iaPct(b.u/b.n/mg[k]*100)} del margen por operación, ${iaN(b.n/365,1)} señales por día`).join('\n')+'\nACCIONES (diario): llega al objetivo 1 el 69 %, +5,9 % por operación, unas 8 por mes.'+(R?`\nLa IA en los últimos 3 meses: ${['TRADING','TRADING+','SHOOTER'].map(m=>R['3meses'][m]&&R['3meses'][m].n?`${m} ${iaN(R['3meses'][m].ia_gana,0)} % ganadas (${iaPct(R['3meses'][m].ia_pct)})`:'').filter(Boolean).join(' · ')}.`:'');}
/* niveles de una moneda con la misma geometría que usan los bots (stop 3 × ATR con tope, objetivos en fracciones del stop) */
async function iaGeo(sym){const s=sym+'USDT';if(!tickers[s])return null;
  const [b4,b15]=await Promise.all([kl(s,'4h',300),kl(s,'15m',300)]);const c4=b4.slice(0,-1),c15=b15.slice(0,-1),P=IA.prep(c4),Q=IA.prep(c15),j=c4.length-1,k=c15.length-1,px=tickers[s].c;
  const st=P.st[j]||1,mk=(atr,cap,r,d,a=3)=>{const sl=Math.min(cap,Math.max(.004,a*atr/px));return {d,sl,stop:px*(1-d*sl),tps:[1,2,3].map(n=>px*(1+d*n*r*sl))};};
  let p=null;const E=IAM&&IAM.tr&&IAM.tr.entry;if(E){try{p=IA.predict(E.model,IA.entryX(P,j,st,0));}catch(e){}}
  return {px,st,tr:mk(P.atr[j]||0,NEWG.medio.max,NEWG.medio.r,st),sh:mk(Q.atr[k]||0,NEWG.x.max,NEWG.x.r,1,NEWG.x.a),atr4:(P.atr[j]||0)/px,atr15:(Q.atr[k]||0)/px,r14:P.r14[j],adx:P.adx[j],p,
    al:st===Math.sign(P.e21[j]-P.e50[j])&&(P.e200[j]==null||st===Math.sign(px-P.e200[j]))};}
const iaLiqLev=sl=>Math.max(1,Math.floor(.8/sl)); // apalancamiento máximo para que la liquidación quede bien lejos del stop
async function iaLevTxt(sym,q){const cap=(q.match(/(?:^|[^x\w$])(\d[\d.,]*)(?!\s*x)(?!\s*%)/i)||[])[1],C0=cap?+cap.replace(/\.(?=\d{3}\b)/g,'').replace(',','.'):null,C=C0&&C0>=20?C0:null;
  const lines=['Cómo dimensionar la operación (lo que usa la página):','• TRADING: 350 USD × 10. SHOOTER: 50 USD × 15. ACCIONES: 500 USD con apalancamiento según la acción (tocar el stop cuesta ~40 % del margen, tope × 20).','• Regla de oro: que el stop esté antes que la liquidación. Con × 10 te liquidan con un movimiento de ~10 % en contra; con × 15, de ~6,5 %; con × 20, de ~5 %.','• Arriesgá 1 a 2 % de tu capital por operación: margen = capital × riesgo ÷ (distancia al stop × apalancamiento).'];
  if(sym){try{const g=await iaGeo(sym);if(g){lines.push(`\n${sym} ahora (${fp(g.px)}): se mueve ${iaN(g.atr4*100,1)} % por vela de 4 h y ${iaN(g.atr15*100,2)} % por vela de 15 min.`);
      lines.push(`• En 4 h el stop queda a ${iaN(g.tr.sl*100,1)} % → apalancamiento máximo sensato × ${Math.min(20,iaLiqLev(g.tr.sl))} (la página usa × 10).`);
      lines.push(`• En 15 min el stop queda a ${iaN(g.sh.sl*100,1)} % → máximo × ${Math.min(25,iaLiqLev(g.sh.sl))} (la página usa × 15).`);
      if(C){const r1=C*.01,r2=C*.02,lv=Math.min(10,iaLiqLev(g.tr.sl));lines.push(`• Con ${C} USD y riesgo de 1–2 %: en 4 h con × ${lv}, margen de ${iaN(r1/(g.tr.sl*lv),0)} a ${iaN(r2/(g.tr.sl*lv),0)} USD (si toca el stop perdés ${iaN(r1,0)} a ${iaN(r2,0)} USD).`);}}}catch(e){lines.push(`\nNo pude bajar las velas de ${sym} para calcular su volatilidad.`);}}
  else if(C)lines.push(`\nCon ${C} USD: arriesgando 1–2 % perdés como mucho ${iaN(C*.01,0)} a ${iaN(C*.02,0)} USD si toca el stop. Decime la moneda y te calculo el margen.`);
  lines.push('Es una guía general de manejo de riesgo, no un consejo de inversión.');return lines.join('\n');}
async function iaLevels(sym){const s=sym+'USDT',live=['medio','x'].flatMap(m=>(SIG[m]||[]).filter(x=>x.state==='live'&&x.sym===s).map(x=>({m,x})));
  const own=IAOPS.filter(x=>x.st==='open'&&x.sym===s),out=[];
  for(const {m,x} of live)out.push(`Señal viva de ${m==='x'?'SHOOTER':x.plus?'TRADING+':'TRADING'} (${x.dir>0?'LONG':'SHORT'}): entrada ${fp(x.zl)} – ${fp(x.zh)} · objetivo 1 ${fp(x.tp0||x.tp1)} · stop ${fp(x.sl)}.`);
  for(const x of own)out.push(`Mi operación propia ${iaOpNm(x)}: objetivos ${x.tps.map(fp).join(' / ')} · stop ${fp(x.hit?x.entry:x.stop)}.`);
  try{const g=await iaGeo(sym);if(!g)return `No encuentro ${sym} entre las monedas con USDT.`;const D=g.tr.d>0?'LONG':'SHORT';
    out.push(`Si entraras ahora a ${fp(g.px)} con las reglas de la página:`);
    out.push(`• 4 h (${D}, a favor del Supertrend${g.al?', tendencia alineada':', ojo: tendencia mezclada'}): stop ${fp(g.tr.stop)} (${iaN(g.tr.sl*100,1)} %) · objetivos ${g.tr.tps.map(fp).join(' / ')}.`);
    out.push(`• 15 min (LONG de rebote, como SHOOTER): stop ${fp(g.sh.stop)} (${iaN(g.sh.sl*100,1)} %) · objetivos ${g.sh.tps.map(fp).join(' / ')}.`);
    out.push('Manejo: cerrá 1/3 en cada objetivo y, al tocar el objetivo 1, pasá el stop a la entrada. El stop sale de 3 veces el ATR (lo que se mueve normalmente) con un tope, para no salir por ruido.');}catch(e){out.push('No pude bajar las velas para calcular los niveles.');}
  if(!live.length)out.push('Ahora no hay una señal de los bots en esta moneda: esto son niveles de referencia, no una señal.');
  return `🎯 ${sym}\n`+out.join('\n');}
async function iaCompare(syms){const G=await Promise.all(syms.slice(0,3).map(s=>iaGeo(s).catch(()=>null)));const L=[];
  syms.slice(0,3).forEach((s,i)=>{const g=G[i];if(!g){L.push(`${s}: sin datos.`);return;}
    const live=['medio','x'].some(m=>(SIG[m]||[]).some(x=>x.state==='live'&&x.sym===s+'USDT'));
    g.sc=(g.p||0)*100+(g.al?15:0)+(live?25:0)+(g.adx>=25?5:0)-(g.r14>75||g.r14<25?10:0);
    L.push(`${s}: ${g.st>0?'tendencia alcista':'tendencia bajista'} en 4 h${g.al?' y alineada':' pero mezclada'}, RSI ${g.r14!=null?g.r14.toFixed(0):'—'}, ADX ${g.adx!=null?g.adx.toFixed(0):'—'}, puntaje de la IA ${g.p!=null?Math.round(g.p*100)+' %':'—'}, volatilidad ${iaN(g.atr4*100,1)} % por vela${live?' · tiene señal viva de un bot':''}.`);});
  const ok=G.map((g,i)=>[g,syms[i]]).filter(x=>x[0]).sort((a,b)=>b[0].sc-a[0].sc);
  if(ok.length>1)L.push(`\nHoy se ve mejor ${ok[0][1]}${ok[0][0].sc-ok[1][0].sc<8?', aunque por poco':''}: ${ok[0][0].al?'tendencia más ordenada':'mejor puntaje'}${ok[0][0].atr4<ok[1][0].atr4?' y se mueve menos (stop más corto)':''}. No es un consejo de inversión.`);
  return '⚖️ Comparación\n'+L.join('\n');}
async function iaLocalAnswer2(q){const n=iaNorm(q),syms=iaSymsIn2(q),sym=syms[0];
  if(iaHas(n,['explica*','significa*','que es','que son','como funciona','para que sirve','que hace','definicion'])){const e=iaExplain(n);if(e)return e;}
  const why=iaHas(n,['por que','porque','motivo','razon','como fue']),out=iaHas(n,['sali*','cerr*','perdi*','gan*','stop','terminaste','termino']);
  if(sym&&why&&out){const r=iaLocalAnswer(sym);if(!/^Sin clave/.test(r))return r;
    const o=[...OPS].reverse().find(x=>x.sym===sym+'USDT'&&(x.m==='medio'||x.m==='x'));if(o){const sh=await iaShadowOp(o).catch(()=>null);return `${sym}: el bot ${o.state==='open'?'sigue en curso':'cerró'} (${o.hit||0}/3 objetivos${o.why?', '+o.why:''}). ${sh&&!sh.wait?`La IA ${sh.done?`${IAKIND[sh.kind]||sh.kind} a las ${iaHrs(sh.t-o.t)} de entrar (${iaPct(sh.pct)} del margen)`:`sigue adentro con ${Math.round((sh.p||0)*100)} % de probabilidad de seguir a favor`}.`:''}`;}
    return `No tengo operaciones de ${sym} en los últimos 3 meses.`;}
  if(iaHas(n,['tus operaciones','tus propias','operaciones propias','abriste','tus entradas','como te va','como te fue','te fue','tu simulacion']))return iaOpsTxt();
  if(iaHas(n,['apalanc*','cuanto pongo','cuanto invierto','cuanto meto','margen','tamano','liquid*','riesgo','gestion','x5','x10','x15','x20','x25','x50']))return iaLevTxt(sym,q);
  if(syms.length>=2&&iaHas(n,['compar*','vs','versus','cual','mejor','conviene','o']))return iaCompare(syms);
  if(sym&&iaHas(n,['stop','objetivo*','take profit','tp','donde salgo','donde pongo','nivel*','soporte*','resistencia*','target*']))return iaLevels(sym);
  if(sym&&iaHas(n,['hago','mantengo','mantener','cierro','cerrar','salgo','salir','aguanto','vendo','como va','como esta','que onda'])){const L=IALIVE.filter(([x])=>x.sym===sym+'USDT');
    if(L.length)return L.map(([x,a])=>`${sym} ${x.dir>0?'LONG':'SHORT'} (${x.src}): ${IALAB[a.st][0]} ${IALAB[a.st][1]}. ${iaAdvTxt(a,x)}\nLo que más pesa: ${iaWhy(a.why)}.`).join('\n\n');
    return (await iaAnalyze(sym))+'\n(No veo una operación abierta tuya ni de los bots en esta moneda; si la tenés, cargala en PILOTEAR y la sigo.)';}
  if(sym)return (await Promise.all(syms.slice(0,2).map(iaAnalyze))).join('\n\n');
  if(iaHas(n,['mejor*','buena','bueno','conviene','recomend*','oportunidad*','que compro','donde entro','cual entro','entrar ahora']))return iaBest();
  if(iaHas(n,['eficien*','efectividad','porcentaje*','acierto*','precision','rendimiento','estadistica*']))return iaEficiencia();
  if(iaHas(n,['cuanto falta','cuanto te falta','cuanto tard*','alcanzar*','alcanzas','cuando los','acelera*','mas rapido']))return iaEtaTxt();
  if(iaHas(n,['como vas','como venis','progreso','aprend*','contra los bots','contra el bot','le ganas','evaluacion']))return iaResumenTxt();
  if(iaHas(n,['noticia*','news','que pasa','mercado hoy','macro','fed','guerra','inflacion']))return iaStrip(iaNewsHTML().replace(/<\/div>/g,'\n'));
  if(iaHas(n,['idea*','que ves','encontraste','buscaste']))return (IAIDEAS.length?'Entradas que encontré sola ahora (en práctica):\n'+IAIDEAS.map(x=>`${x.sym.replace('USDT','')} ${x.dir>0?'LONG':'SHORT'} en ${x.tf} · puntaje ${Math.round(x.p*100)} % · entrada ${fp(x.entry)} · objetivo 1 ${fp(x.tps[0])} · stop ${fp(x.stop)}`).join('\n'):'Ahora no encuentro ninguna entrada con puntaje alto. Busco de nuevo cada 15 minutos.')+'\n\n'+iaOpsTxt();
  if(iaHas(n,['cuanto gane','cuanto perdi','mis resultados','resultado*','balance','esta semana','ganancias']))return iaMisResultados();
  if(iaHas(n,['senal*','alerta*'])){const L=['medio','x','a'].flatMap(m=>(SIG[m]||[]).filter(x=>x.state==='live').map(x=>`${x.sym.replace('USDT','')} ${x.dir>0?'LONG':'SHORT'} (${m==='x'?'SHOOTER':m==='a'?'ACCIONES':x.plus?'TRADING+':'TRADING'}, ${x.conf} %)`));return L.length?'Señales vivas ahora: '+L.join(' · '):'Ahora no hay señales vivas de los bots.';}
  if(iaHas(n,['temporalidad*','que modo','cual modo','mejor modo','velas']))return iaEficiencia()+'\n\nTemporalidad: TRADING usa velas de 4 h (operaciones de horas a días), SHOOTER de 15 y 30 min (horas), ACCIONES diarias (días a semanas).';
  if(iaHas(n,['indicador*','que sirve','que importa','que mira*'])){const f=L=>(L||[]).filter(x=>x[1]>0).slice(0,5).map(x=>IA.NAMES[x[0]]||x[0]).join(', ');return `Para salir a tiempo lo que más me sirve: ${f(IAM&&IAM.tr&&IAM.tr.exit&&IAM.tr.exit.imp)}.\nPara elegir entradas: ${f(IAM&&IAM.tr&&IAM.tr.entry&&IAM.tr.entry.imp)}.\nEn el análisis de un año, el que más ayudó a acertar fue la EMA 200 (que el precio esté lejos a favor), seguido por la pendiente de la EMA 50 y la tendencia alineada.`;}
  {const e=iaExplain(n);if(e)return e;}
  return 'No te entendí del todo. Probá, por ejemplo: "conviene entrar en XRP", "qué cripto está buena para entrar", "porcentaje de acierto de cada modo", "qué hago con ONDO", "por qué saliste en BTC", "cómo venís contra los bots", "qué noticias pesan", "cuánto gané esta semana" o "explicame el RSI", "cuánto apalancamiento uso en SOL", "dónde pongo el stop en ETH", "BTC o ETH cuál conviene", "qué operaciones abriste". No hace falta poner signos ni escribir perfecto.';}
function iaSuggest(){const out=['¿Qué cripto está buena para entrar y en qué temporalidad?'];
  for(const [q] of IALIVE.slice(0,1))out.push(`¿Qué hago con ${q.sym.replace('USDT','')}?`);
  const r=iaRecs()[0];if(r)out.push(`¿Por qué saliste en ${r[2]}?`);
  const big=Object.values(tickers).filter(t=>/USDT$/.test(t.s)&&t.q>2e7&&!STABLE.test(t.s));
  const mov=big.slice().sort((a,b)=>Math.abs(b.p||0)-Math.abs(a.p||0))[0];if(mov)out.push(`¿Conviene entrar en ${mov.s.replace('USDT','')}?`);
  const pick=big.sort((a,b)=>b.q-a.q).slice(0,25);if(pick.length){const x=pick[Math.floor(Date.now()/36e5)%pick.length];out.push(`¿Cómo ves ${x.s.replace('USDT','')}?`);}
  out.push('¿Qué porcentaje de acierto tiene cada modo?','¿Cómo venís contra los bots?','¿Cuánto te falta para alcanzar a los bots?','¿Qué noticias pesan hoy?');
  const exps=['el RSI','el Supertrend','el ADX','las bandas de Bollinger','el apalancamiento','el salvavidas'];out.push(`Explicame ${exps[Math.floor(Date.now()/6e5)%exps.length]}`);
  out.push('¿Qué operaciones abriste vos?');
  if(pick.length>1){const a=pick[Math.floor(Date.now()/9e5)%pick.length].s.replace('USDT',''),b=pick[(Math.floor(Date.now()/9e5)+3)%pick.length].s.replace('USDT','');if(a!==b)out.push(`¿${a} o ${b}, cuál conviene?`);
    const c=pick[(Math.floor(Date.now()/6e5)+1)%pick.length].s.replace('USDT','');out.push(`¿Cuánto apalancamiento uso en ${c}?`,`¿Dónde pongo el stop en ${c}?`);}
  if(IAIDEAS.length)out.push('¿Qué entradas encontraste sola?');out.push('¿Cuánto gané esta semana?');
  return [...new Set(out)].slice(0,12);}
async function iaAsk(q){IACHAT.push({r:'user',t:q,ts:Date.now()});saveChat();iaChatRender(true);
  const key=iaKey();let ans;
  if(!key){try{ans=await iaLocalAnswer2(q);}catch(e){ans=iaLocalAnswer(q);}}
  else{try{const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
        body:JSON.stringify({model:iaModel(),max_tokens:900,system:iaContext(q+' '+IACHAT.slice(-6).map(m=>m.t).join(' ')),messages:IACHAT.slice(-10).map(m=>({role:m.r,content:m.t}))})});
      const j=await r.json();ans=r.ok?(j.content||[]).map(c=>c.text||'').join('').trim():`No pude preguntarle a la IA (${(j.error&&j.error.message)||r.status}). Revisá la clave de API.`;}
    catch(e){ans='No pude conectarme con la IA. Probá de nuevo en un rato.';}}
  IACHAT.push({r:'assistant',t:ans||'…',ts:Date.now()});saveChat();iaChatRender(false);}
function iaChatRender(wait){const box=$('iaChatLog');if(!box)return;
  box.innerHTML=(IACHAT.length?IACHAT:[{r:'assistant',t:'Hola. Preguntame si conviene entrar en una moneda, qué hacer con una operación, por qué salí en alguna, cómo vengo contra los bots, qué noticias pesan o qué entradas veo. Tocá una de las sugerencias para empezar.'}]).map(m=>`<div class="iam ${m.r}">${esc(m.t).replace(/\n/g,'<br>')}</div>`).join('')+(wait?'<div class="iam assistant ia-mut">Pensando…</div>':'');
  box.scrollTop=box.scrollHeight;const sg=$('iaChatSug');if(sg)sg.innerHTML=iaSuggest().map(x=>`<button type="button" data-iasug="${esc(x)}">${esc(x)}</button>`).join('');}
function iaChatHTML(){const k=iaKey();return `<div class="ia-chat"><div id="iaChatLog"></div>
  <div id="iaChatSug" class="ia-sug"></div><form id="iaChatF" class="ia-chat-f"><input id="iaChatQ" type="text" placeholder="Preguntale a la IA… (ej.: ¿por qué saliste en BTC?)" autocomplete="off"><button type="submit">Enviar</button></form>
  <details class="ia-cfg"><summary>${k?'🔑 Clave cargada · cambiar modelo o clave':'🔑 Cargar clave de API para charlar de todo'}</summary>
    <div class="ia-mut">${iaMas('Opcional: tu clave de Anthropic.','El chat usa Claude con tu propia clave de API de Anthropic (se paga por uso en console.anthropic.com). La clave se guarda solo en este navegador y se manda únicamente a api.anthropic.com. Sin clave, la IA responde sola sobre operaciones, monedas, niveles y apalancamiento.')}</div>
    <input id="iaKeyIn" type="password" placeholder="sk-ant-…" autocomplete="off"> <select id="iaModelIn">${IA_MODELS.map(([v,l])=>`<option value="${v}"${v===iaModel()?' selected':''}>${l}</option>`).join('')}</select>
    <button type="button" id="iaKeySave">Guardar</button>${k?' <button type="button" id="iaKeyDel">Borrar clave</button>':''} <button type="button" id="iaChatClr">Borrar charla</button></details></div>`;}
function iaChatBind(){const f=$('iaChatF');if(!f)return;iaChatRender(false);
  const sg=$('iaChatSug');if(sg)sg.onclick=e=>{const b=e.target.closest('[data-iasug]');if(b)iaAsk(b.dataset.iasug);};
  f.onsubmit=e=>{e.preventDefault();const q=$('iaChatQ').value.trim();if(!q)return;$('iaChatQ').value='';iaAsk(q);};
  const sv=$('iaKeySave');if(sv)sv.onclick=()=>{const v=$('iaKeyIn').value.trim();try{if(v)localStorage.setItem('cv_ia_key',v);localStorage.setItem('cv_ia_model',$('iaModelIn').value);}catch(e){}iaChatMount();};
  const dl=$('iaKeyDel');if(dl)dl.onclick=()=>{try{localStorage.removeItem('cv_ia_key');}catch(e){}iaChatMount();};
  const cl=$('iaChatClr');if(cl)cl.onclick=()=>{IACHAT=[];saveChat();iaChatRender(false);};}
function iaRender(){const box=$('iaBody');if(!box)return;
  if(!IAM){box.innerHTML='<div class="ia-mut">Cargando lo que estudió la IA…</div>';return;}
  const d=new Date(IAM.upd);
  const open=OPS.filter(o=>o.state==='open'&&(o.m==='medio'||o.m==='x')).sort((a,b)=>b.t-a.t);
  const live=IALIVE.length?IALIVE.map(([q,a])=>{const L=IALAB[a.st],oid=q.key.startsWith('op:')?q.key.slice(3):null;return `<div class="ia-op ${a.st}"><div class="ia-h">${L[0]} <b>${L[1]}</b> · ${q.sym.replace('USDT','')} ${q.dir>0?'▲ LONG':'▼ SHORT'} <small>${esc(q.src)}${q.botHit!=null?` · bot: ${q.botHit}/3 objetivos`:''}</small>${oid?`<button type="button" class="iab" data-iacmp="${oid}">${iaIco('ia',15)} IA vs bot</button>`:''}</div><div>${iaCut(iaAdvTxt(a,q),80)}</div><div class="ia-mut">${iaCut('Lo que más pesa: '+iaWhy(a.why),50)}</div></div>`;}).join('')
    :`<div class="ia-mut">${open.length||PIL.some(p=>!p.closed)?'Analizando…':iaMas('No hay operaciones abiertas.','No hay operaciones abiertas. Cuando un bot dé una señal o cargues una en PILOTEAR, la IA la sigue acá.')}</div>`;
  const fam=[['tr','TRADING'],['sh','SHOOTER']].map(([f,nm])=>{const E=IAM[f]&&IAM[f].exit;if(!E)return '';const T=E.test;return `<div class="ia-card"><b>${nm}</b> · ${E.activa?'<span class="up">activa</span>':'<span class="ia-mut">en práctica</span>'}<div class="ia-mut">${iaMas(`IA ${iaPct2(T.ia.pct)} · bot ${iaPct2(T.bot.pct)} por op.`,`Prueba de ${T.n_test} operaciones que no usó para aprender: bot ${iaPct2(T.bot.pct)} · IA ${iaPct2(T.ia.pct)} por operación. Gana el ${iaD(T.ia.gana)} % de las veces (bot ${iaD(T.bot.gana)} %). Precisión para predecir ${iaD(T.auc)} (0,5 = azar). Manera de manejar: ${IAVAR[E.variant]||E.variant}. ${E.activa?'Le ganó al bot: decide en vivo.':'Todavía no le gana al bot por suficiente: en vivo manda el plan del bot.'}`)}</div></div>`;}).join('');
  IAPL.shown=null;box.innerHTML=`${iaKpi()}${iaProg()}${iaAcelHTML()}
    <div class="ia-mut">${iaMas(`Último estudio: ${d.toLocaleDateString('es-AR')} ${d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hour12:false})}.`,`Estudió por última vez el ${d.toLocaleDateString('es-AR')} a las ${d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hour12:false})}. Cada día suma el día nuevo y vuelve a aprender.`)}</div>
    <h4>${iaIco('ia',15)} Operaciones propias de la IA</h4>${iaOpsHTML()}
    <h4>Operaciones de los bots: la IA contra el bot</h4>${live}
    <h4>📰 Noticias que mueven el mercado</h4>${iaNewsHTML()}
    <h4>Estado de la IA</h4>${fam}
    <h4>Lo que aprendió que sirve</h4><div class="ia-two"><div><b>Para salir a tiempo</b>${iaImp(IAM.tr&&IAM.tr.exit&&IAM.tr.exit.imp)}</div><div><b>Para entrar (TRADING)</b>${iaImp(IAM.tr&&IAM.tr.entry&&IAM.tr.entry.imp)}</div></div>
    <div class="ia-mut" style="margin-top:10px">${iaMas('Cómo decide: probabilidad en cada vela.',`Cómo decide: en cada cierre de vela calcula la probabilidad de que el precio avance 1,5 ATR a favor antes de retroceder 1,5 ATR. Si baja del umbral, sale aunque no haya llegado al próximo objetivo; si sigue alta, mantiene aunque el bot ya haya cerrado en el objetivo 3. Usa un stop de seguridad: al tocar el objetivo 1 pasa a la entrada y después sube al objetivo anterior. Solo cambia el plan del bot cuando le gana en los meses que no usó para aprender. No es asesoramiento financiero.`)}</div>
    <h4>${iaIco('ia',15)} Todas las operaciones terminadas</h4>${iaDoneHTML()}`;iaplApply();}
/* todas las terminadas: las propias de la IA y las que hizo junto al bot (mismas señales, cada uno con su salida) */
var IADF='all';
function iaDoneHTML(){const R0=iaRecs(),own=IAOPS.filter(x=>x.st!=='open');
  const L=[...(IADF!=='bot'?own.map(x=>({t:x.closeT||x.t,k:'own',x})):[]),...(IADF!=='own'?R0.map((r,i)=>({t:r[3],k:'bot',r,i})):[])].sort((a,b)=>b.t-a.t).slice(0,200);
  const dt=t=>new Date(t).toLocaleString('es-AR',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
  const rows=L.map(e=>{if(e.k==='own'){const x=e.x,pc=x.pnl/x.mg*100;return `<div class="ia-drow own"><div class="a"><b>${x.sym.replace('USDT','')}</b> <span class="${x.dir>0?'up':'dn'}">${x.dir>0?'▲':'▼'}</span> <span class="ia-tag own">propia</span><small>${dt(e.t)} · ${(IAOP_CFG[x.f]||{}).nm} ${x.tf} · ${iaCut(x.why||'',26)}</small></div><div class="n"><span class="ia-c ${pc>=0?'up':'dn'}">${iaIco('ia',13)} ${iaPct2(pc)}</span><small class="${x.pnl>=0?'up':'dn'}">${fusd2(x.pnl)}</small></div></div>`;}
    const r=e.r;return `<div class="ia-drow"><div class="a"><b>${r[2]}</b> <span class="ia-tag">con el bot</span><small>${dt(e.t)} · ${IAMODO(r)}</small></div><div class="n"><span class="${r[4]>=0?'up':'dn'}">🤖 ${iaPct2(r[4])}</span><span class="ia-c ${r[6]>=0?'up':'dn'}">${iaIco('ia',13)} ${iaPct2(r[6])}</span></div><button type="button" class="iab fin" data-iacmp="rec:${e.i}" title="Cómo le fue al bot y a la IA">${IABRAIN}</button></div>`;}).join('');
  const ow=own.reduce((a,x)=>a+(x.pnl/x.mg*100),0),ia=R0.reduce((a,r)=>a+r[6],0),bt=R0.reduce((a,r)=>a+r[4],0);
  return `<div class="ia-tabs" style="margin-bottom:6px">${[['all',`Todas (${own.length+R0.length})`],['own',`Propias (${own.length})`],['bot',`Con el bot (${R0.length})`]].map(([k,t])=>`<button type="button" data-iadf="${k}" class="${IADF===k?'on':''}">${t}</button>`).join('')}</div>
    <div class="ia-mut">${iaMas(`Con el bot: IA ${iaPct2(R0.length?ia/R0.length:0)} · bot ${iaPct2(R0.length?bt/R0.length:0)} por op.${own.length?` · propias ${iaPct2(ow/own.length)}`:''}`,`Promedio por operación en % del margen, con comisiones. "Con el bot": las mismas señales del bot en los últimos 3 meses, cada uno con su manera de salir (la IA solo aprendió con lo que ya había pasado antes). "Propias": las que abrió sola en este navegador.`)}</div>
    <div class="ia-list ia-dlist">${rows||'<div class="ia-mut" style="padding:8px">Sin operaciones terminadas todavía.</div>'}</div>`;}
function iaChatMount(){const b=$('iaChatBox');if(!b)return;b.innerHTML='<h4>💬 Preguntale a la IA</h4>'+iaChatHTML();iaChatBind();}
function iaShow(on){IAOPEN=on;$('iaPanel').hidden=!on;$('iaTab').hidden=on;document.body.classList.toggle('ia-on',on);if(on){iaRender();iaChatMount();iaTick();iaSigTick();if(Date.now()-IAIT>10*6e4)iaIdeasScan();}}
(function iaInit(){const tab=document.createElement('button');tab.id='iaTab';tab.type='button';tab.innerHTML=iaIco('ia',26)+'<span>IA</span>';tab.title='IA: cómo opera contra los bots';tab.onclick=()=>iaShow(true);
  const pn=document.createElement('section');pn.id='iaPanel';pn.hidden=true;pn.innerHTML='<div class="ia-wrap"><div class="ia-top"><button type="button" class="ia-back">← Volver</button><b class="ia-ttl">'+iaIco('ia',22)+' IA de CRIPTO-LIVE</b></div><div id="iaChatBox"></div><div id="iaBody"></div></div>';
  const cm=document.createElement('div');cm.id='iaCmp';cm.hidden=true;cm.innerHTML='<div class="iac-box"><button type="button" class="iac-x" aria-label="Cerrar">×</button><div class="iac-b"></div></div>';
  document.body.appendChild(tab);document.body.appendChild(pn);document.body.appendChild(cm);
  pn.querySelector('.ia-back').onclick=()=>iaShow(false);cm.onclick=e=>{if(e.target===cm||e.target.closest('.iac-x'))cm.hidden=true;};
  document.addEventListener('click',e=>{const m=e.target.closest('[data-iamas]');if(!m)return;e.preventDefault();e.stopPropagation();const w=m.parentNode,l=w.querySelector('.ia-l'),sh=w.querySelector('.ia-s'),op=l.hidden;
    l.hidden=!op;sh.hidden=op;m.textContent=op?'menos':'más';if(op)IAMOPEN.add(m.dataset.iamas);else IAMOPEN.delete(m.dataset.iamas);},true);
  document.addEventListener('click',e=>{const t=e.target.closest('[data-iadf]');if(!t)return;e.preventDefault();IADF=t.dataset.iadf;iaRender();});
  document.addEventListener('click',e=>{const t=e.target.closest('[data-iaof],[data-iantf]');if(!t)return;e.preventDefault();
    if(t.dataset.iaof){IAOF=t.dataset.iaof;iaRender();return;}
    IANTF=!IANTF;try{localStorage.setItem('cv_ia_ntf',IANTF?'1':'0');}catch(e){}
    if(IANTF&&!ntfAny())askNotif();else if(IANTF)notify('🧠 Avisos de la IA activados','Te aviso cuando la IA abra una operación propia, toque un objetivo o cierre.','cl-ok',null);iaRender();});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-iacmp]');if(!b)return;e.preventDefault();e.stopPropagation();iaCmpOpen(b.dataset.iacmp);},true);
  iaLoad().then(()=>{iaTick();iaSigTick();try{renderRes();renderSignals();}catch(e){}});setInterval(iaLoad,3*36e5);setInterval(()=>iaTick(),2*6e4);setInterval(iaSigTick,5*6e4);setInterval(iaOpsTrack,6e4);setTimeout(iaOpsTrack,8000);setTimeout(iaBotLoad,5000);setInterval(iaBotLoad,5*6e4);try{mgApply();renderSignals();renderRes(true);cicRender();}catch(e){}setInterval(()=>{if(IAM)iaIdeasScan();},15*6e4);setTimeout(()=>{if(IAM)iaIdeasScan();},20000);})();
