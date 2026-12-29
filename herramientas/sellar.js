/* Pone en index.html la "huella" de app.js, app.css y config.js (?v=…): el celular baja la versión nueva apenas cambia y, si no, usa la guardada.
   Lo corre solo .github/workflows/sellar.yml en cada cambio; también se puede correr a mano: node herramientas/sellar.js */
const fs = require('fs'), path = require('path'), crypto = require('crypto'), R = path.join(__dirname, '..');
let h = fs.readFileSync(path.join(R, 'index.html'), 'utf8'); const o = h;
for (const f of ['app.js', 'app.css', 'config.js']) { const v = crypto.createHash('sha1').update(fs.readFileSync(path.join(R, f))).digest('hex').slice(0, 10);
  h = h.replace(new RegExp('"' + f.replace('.', '\\.') + '(\\?v=[0-9a-f]+)?"', 'g'), '"' + f + '?v=' + v + '"'); }
if (h !== o) { fs.writeFileSync(path.join(R, 'index.html'), h); console.log('huellas actualizadas'); } else console.log('sin cambios');
