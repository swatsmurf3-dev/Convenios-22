// Espejo del sondeo: se comprueba la LOGICA, no la red.
import { readFileSync } from 'node:fs';
const RAIZ = new URL('..', import.meta.url).pathname;
const html = readFileSync(RAIZ + 'www/index.html', 'utf8');
const kt = readFileSync(RAIZ + 'native-plugins/nucleo/java/mx/controla/convau/LoginReglas.kt', 'utf8');

// LOS GESTORES SALEN DE index.html (v419). La lista escrita a mano aquí
// se quedó en cinco cuando ya eran seis: el abanico que se comprobaba no
// era el de la app. Las llaves son de mentira; los ids y el orden, los de
// GESTORES.
const IDS = [...((html.match(/const GESTORES = \[([\s\S]*?)\n\];/) || [, ''])[1]).matchAll(/\bid:\s*'([a-z]+)'/g)].map(m => m[1]);
const GESTORES = IDS.map(id => ({ id, config: { apiKey: 'K-' + id.toUpperCase() } }));
const N = IDS.length;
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
afirmar(`Josue sin memoria: abanico de ${N}, gana uno`,
  await entrar('josue@x.com','zzzz',null), {ids:['josue'], n:N});
afirmar('Josue recordado: UNA sola peticion',
  await entrar('josue@x.com','zzzz','josue'), {ids:['josue'], n:1});
afirmar(`recordado equivocado: 1 fallida + abanico de ${N}`,
  await entrar('romero@x.com','abcd','josue'), {ids:['romero'], n:N + 1});
afirmar('Angel: contestan dos, hay que desempatar',
  await entrar('angel@x.com','1234',null), {ids:['angel','garcia'], n:N});
afirmar('Angel recordado en garcia: una peticion, sin empate',
  await entrar('angel@x.com','1234','garcia'), {ids:['garcia'], n:1});
afirmar('contrasena mal: dice credencial',
  await entrar('josue@x.com','mala',null), {error:'credencial', n:N});
afirmar('gestor sin cuenta creada: dice credencial',
  await entrar('camacho@x.com','x',null), {error:'credencial', n:N});

// ── UN PROYECTO QUE NO CONTESTA NO PUEDE COLGAR A LOS CINCO ────────
MUDOS = new Set(['K-ROMERO']);
afirmar('un proyecto mudo no cuelga el sondeo: los demas contestan',
  await entrar('josue@x.com','zzzz',null), {ids:['josue'], n:N});
MUDOS = new Set(GESTORES.map(g => g.config.apiKey));
afirmar('todos mudos: dice sin red, NO que la contrasena este mal',
  await entrar('josue@x.com','zzzz',null), {error:'sin red', n:N});
MUDOS = new Set();

// ── ORDEN DEL DESEMPATE ───────────────────────────────────────────
afirmar('una sola cartera: ni se cierra la hoja ni se pinta selector',
  await entrarCompleto('josue@x.com','zzzz',null,'josue'), {id:'josue', acciones:[]});
afirmar('empate: se CIERRA la hoja antes de pintar el selector',
  await entrarCompleto('angel@x.com','1234',null,'angel'),
  {id:'angel', acciones:['cerrarLogin','pintarSelector']});

RED = false;
afirmar('sin red: NO dice que la contrasena este mal',
  await entrar('josue@x.com','zzzz',null), {error:'sin red', n:N});
RED = true;

// ── EL PORT DE KOTLIN (v419, LoginNativo.PURO) ─────────────────────
// Con el login nativo el sondeo lo hace Kotlin (nucleo/LoginReglas.kt).
// La lógica la prueban LoginReglasTest (en el CI) y espejo-login.mjs, que
// corre el doLogin REAL. Aquí va lo que se rompe callado si se cambia en
// JS y no en Kotlin: la URL, los topes y los textos. Y el desempate NO
// cierra la hoja en Kotlin: pregunta encima de ella (un diálogo nativo).
const url = (html.match(/await fetch\(\s*'([^']+)' \+ g\.config\.apiKey/) || [])[1];
afirmar('Kotlin pregunta a la misma URL que JS', !!url && kt.includes('"' + url + '" + apiKey'), true);
afirmar('mismo tope por petición (8 s)', [/setTimeout\(\(\) => freno\.abort\(\), 8000\)/.test(html), /TOPE_PETICION_MS = 8000L/.test(kt)], [true, true]);
afirmar('mismos vigilantes (12 s preguntando, 8 s abriendo la sesión)',
  [/_vigilarPaso\('preguntando a las carteras', 12000\)/.test(html), /VIGILA_SONDEO_MS = 12000L/.test(kt), /_vigilarPaso\('abriendo la sesion de Firebase', 8000\)/.test(html), /VIGILA_SESION_MS = 8000L/.test(kt)], [true, true, true, true]);
afirmar('mismos textos de credencial y sin red',
  ['Correo o contrasena incorrectos.', 'Sin conexion. No se pudo verificar la cuenta.'].map(t => html.includes("'" + t + "'") && kt.includes('"' + t + '"')), [true, true]);
afirmar('Kotlin: primero ultimoGestor, luego el abanico; «hubo red» si contestó alguna',
  [/primeraRonda\(ultimo: String\?, gestores: List<Gestor>\): List<String>\? =\s*if \(!ultimo\.isNullOrEmpty\(\) && gestores\.any \{ it\.id == ultimo \}\) listOf\(ultimo\) else null/.test(kt),
   /partes\.any \{ it\.hubloRed \}/.test(kt)], [true, true]);
console.log('');
