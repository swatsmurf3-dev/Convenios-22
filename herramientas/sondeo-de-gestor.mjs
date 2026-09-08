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

async function fetchFalso(url, opts){
  const key = url.split('key=')[1];
  peticiones.push(key);
  if(!RED) throw new Error('sin red');
  const b = JSON.parse(opts.body);
  const c = CUENTAS[key];
  return { ok: !!(c && c.correo===b.email && c.pass===b.password) };
}

async function sondear(ids, correo, pass){
  const cuales = GESTORES.filter(g => ids.includes(g.id) && g.config && g.config.apiKey);
  const partes = await Promise.all(cuales.map(async g => {
    try{
      const r = await fetchFalso('x?key='+g.config.apiKey, {body:JSON.stringify({email:correo,password:pass})});
      return {id:g.id, acepto:r.ok, hubloRed:true};
    }catch(e){ return {id:g.id, acepto:false, hubloRed:false}; }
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
RED = false;
afirmar('sin red: NO dice que la contrasena este mal',
  await entrar('josue@x.com','zzzz',null), {error:'sin red', n:5});
console.log('');
