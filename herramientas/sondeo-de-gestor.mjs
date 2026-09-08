// Espejo del sondeo: se comprueba la LOGICA, no la red.
const GESTORES = [
  {id:'angel',   config:{apiKey:'K-ANGEL'}},
  {id:'garcia',  config:{apiKey:'K-GARCIA'}},
  {id:'romero',  config:{apiKey:'K-ROMERO'}},
  {id:'camacho', config:{apiKey:'K-CAMACHO'}},
  {id:'josue',   config:{apiKey:'K-JOSUE'}},
];
let CUENTAS = {};      // apiKey -> {correo, pass}
let RED = true;
let peticiones = [];

// Proyectos que NUNCA contestan. El espejo del fetch se queda colgado
// para ellos, igual que el de verdad cuando el servidor no responde.
let MUDOS = new Set();
const TOPE_PETICION = 40;   // el de verdad son 8000 ms

async function fetchFalso(url, opts, signal){
  const key = url.split('key=')[1];
  peticiones.push(key);
  if(!RED) throw new Error('sin red');
  if(MUDOS.has(key)){
    return new Promise((_, revienta) => {
      if(signal) signal.addEventListener('abort', () => revienta(new Error('AbortError')));
    });
  }
  const b = JSON.parse(opts.body);
  const c = CUENTAS[key];
  return { ok: !!(c && c.correo===b.email && c.pass===b.password) };
}

async function sondear(ids, correo, pass){
  const cuales = GESTORES.filter(g => ids.includes(g.id) && g.config && g.config.apiKey);
  const partes = await Promise.all(cuales.map(async g => {
    // RELOJ PROPIO POR PETICION — sin esto, UNA que no conteste cuelga
    // el Promise.all entero y el fallo sale mudo.
    const freno = new AbortController();
    const reloj = setTimeout(() => freno.abort(), TOPE_PETICION);
    try{
      const r = await fetchFalso('x?key='+g.config.apiKey, {body:JSON.stringify({email:correo,password:pass})}, freno.signal);
      return {id:g.id, acepto:r.ok, hubloRed:true};
    }catch(e){ return {id:g.id, acepto:false, hubloRed:false}; }
    finally{ clearTimeout(reloj); }
  }));
  return { aceptaron: partes.filter(x=>x.acepto).map(x=>x.id), hubloRed: partes.some(x=>x.hubloRed) };
}

async function entrar(correo, pass, ultimo){
  peticiones = [];
  let res = {aceptaron:[], hubloRed:true};
  if(ultimo && GESTORES.some(g=>g.id===ultimo)) res = await sondear([ultimo], correo, pass);
  if(!res.aceptaron.length) res = await sondear(GESTORES.map(g=>g.id), correo, pass);
  if(!res.aceptaron.length) return {error: res.hubloRed?'credencial':'sin red', n:peticiones.length};
  return {ids:res.aceptaron, n:peticiones.length};
}

// ── EL DESEMPATE SE PINTA DONDE SE VE ──────────────────────────────
//
// El selector de cartera vive DENTRO del WebView, y la hoja nativa de
// login lo cubre entero. Pintarlo sin cerrar la hoja antes deja al
// gestor esperando un toque que no puede dar: la promesa no se resuelve
// nunca, #login-error sigue vacio, y 15 s despues la hoja dice "Tardo
// demasiado" sin decir por que. Este espejo fija el ORDEN.
let acciones = [];
function desempatarFalso(ids, elige){
  acciones.push('cerrarLogin');
  acciones.push('pintarSelector');
  return new Promise(r => setTimeout(() => r(elige), 0));
}

async function entrarCompleto(correo, pass, ultimo, elige){
  peticiones = []; acciones = [];
  let res = {aceptaron:[], hubloRed:true};
  if(ultimo && GESTORES.some(g=>g.id===ultimo)) res = await sondear([ultimo], correo, pass);
  if(!res.aceptaron.length) res = await sondear(GESTORES.map(g=>g.id), correo, pass);
  if(!res.aceptaron.length) return {error: res.hubloRed?'credencial':'sin red', acciones};
  const id = res.aceptaron.length === 1 ? res.aceptaron[0] : await desempatarFalso(res.aceptaron, elige);
  return {id, acciones};
}

function afirmar(nombre, real, esperado){
  const ok = JSON.stringify(real)===JSON.stringify(esperado);
  console.log((ok?'  ✓ ':'  ✗ ') + nombre + (ok?'':`\n      salió ${JSON.stringify(real)}\n      debía ${JSON.stringify(esperado)}`));
  if(!ok) process.exitCode = 1;
}

CUENTAS = {
  'K-ANGEL':  {correo:'angel@x.com',   pass:'1234'},
  'K-GARCIA': {correo:'angel@x.com',   pass:'1234'},   // el correo repetido de Angel
  'K-ROMERO': {correo:'romero@x.com',  pass:'abcd'},
  'K-JOSUE':  {correo:'josue@x.com',   pass:'zzzz'},
};

console.log('\nSONDEO DE GESTOR\n');
afirmar('Josue sin memoria: abanico de 5, gana uno',
  await entrar('josue@x.com','zzzz',null), {ids:['josue'], n:5});
afirmar('Josue recordado: UNA sola peticion',
  await entrar('josue@x.com','zzzz','josue'), {ids:['josue'], n:1});
afirmar('recordado equivocado: 1 fallida + abanico de 5',
  await entrar('romero@x.com','abcd','josue'), {ids:['romero'], n:6});
afirmar('Angel: contestan dos, hay que desempatar',
  await entrar('angel@x.com','1234',null), {ids:['angel','garcia'], n:5});
afirmar('Angel recordado en garcia: una peticion, sin empate',
  await entrar('angel@x.com','1234','garcia'), {ids:['garcia'], n:1});
afirmar('contrasena mal: dice credencial',
  await entrar('josue@x.com','mala',null), {error:'credencial', n:5});
afirmar('gestor sin cuenta creada: dice credencial',
  await entrar('camacho@x.com','x',null), {error:'credencial', n:5});

// ── UN PROYECTO QUE NO CONTESTA NO PUEDE COLGAR A LOS CINCO ────────
MUDOS = new Set(['K-ROMERO']);
afirmar('un proyecto mudo no cuelga el sondeo: los demas contestan',
  await entrar('josue@x.com','zzzz',null), {ids:['josue'], n:5});
MUDOS = new Set(['K-ANGEL','K-GARCIA','K-ROMERO','K-CAMACHO','K-JOSUE']);
afirmar('todos mudos: dice sin red, NO que la contrasena este mal',
  await entrar('josue@x.com','zzzz',null), {error:'sin red', n:5});
MUDOS = new Set();

// ── ORDEN DEL DESEMPATE ───────────────────────────────────────────
afirmar('una sola cartera: ni se cierra la hoja ni se pinta selector',
  await entrarCompleto('josue@x.com','zzzz',null,'josue'), {id:'josue', acciones:[]});
afirmar('empate: se CIERRA la hoja antes de pintar el selector',
  await entrarCompleto('angel@x.com','1234',null,'angel'),
  {id:'angel', acciones:['cerrarLogin','pintarSelector']});

RED = false;
afirmar('sin red: NO dice que la contrasena este mal',
  await entrar('josue@x.com','zzzz',null), {error:'sin red', n:5});
console.log('');
