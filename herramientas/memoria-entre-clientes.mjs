// herramientas/memoria-entre-clientes.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ VIGILA
// ─────────────────────────────────────────────────────────────────
// La memoria de FÓRMULAS QUEMADAS: lo único que evita que dos mensajes
// seguidos a clientes DISTINTOS abran y cierren igual. Con cuarenta o
// sesenta mensajes por jornada es la memoria que más pesa, y es la única
// que no dependía de tocar «Enviar» — se escribe al generar.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ EXISTE ESTE ARCHIVO
// ─────────────────────────────────────────────────────────────────
// Estuvo rota meses y ninguna herramienta lo vio, porque todas miran los
// POOLS y ésta vive en `ia-mensajes.js`, del lado del teléfono.
//
// El fallo: `variedadRegistrarIA` partía el mensaje por SALTOS DE LÍNEA
// y buscaba la última línea saltándose las que dicen «Controla Mx»
// —puesto para ignorar la firma—. Cuando la cadencia pasó a «UN SOLO
// PÁRRAFO, sin líneas en blanco», el mensaje entero se volvió UNA línea
// que contiene «Controla Mx»: la última se saltaba siempre y `v.c`
// quedaba vacía para siempre. La petición final, que es lo más
// repetitivo del mensaje, nunca estuvo en la lista de prohibidas.
//
// Es la clase de fallo que este proyecto ya tiene documentada: una
// función que seguía compilando y corriendo después de que cambiara la
// FORMA del dato que consume. No la caza leer el código; la caza pasarle
// un mensaje real.
//
// ─────────────────────────────────────────────────────────────────
// CÓMO LO PRUEBA
// ─────────────────────────────────────────────────────────────────
// Extrae las funciones REALES de `www/ia-mensajes.js` y las corre con
// mensajes de un solo párrafo, que es lo que produce la app hoy. No
// reimplementa nada: una copia aquí se desincronizaría y volveríamos a
// tener un validador que aprueba código muerto.

import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RAIZ, 'www/ia-mensajes.js'), 'utf8');

let fallos = 0;
const mal = m => { console.log('  ✗ ' + m); fallos++; };
const bien = m => console.log('  ✓ ' + m);

// ── Extracción de las funciones reales ──────────────────────────────
// El corte va al cierre de la función NOMBRADA, no al primer `\n}` que
// aparezca: entre VAR_VENTANA_IA y variedadRegistrarIA hay otra función
// entera (variedadNormalizarIA), y cortar en el primero se llevaba media
// pieza sin avisar — el arnés compilaba y el export salía indefinido.
function desdeHastaFin(desde, funcion) {
  const i = SRC.indexOf(desde);
  const f = SRC.indexOf(funcion, i);
  if (i < 0 || f < 0) return null;
  const j = SRC.indexOf('\n}', f);
  return j < 0 ? null : SRC.slice(i, j + 2);
}
// El ancla es la FUNCIÓN, no la constante que la acompaña hoy. Anclar en
// `VAR_VENTANA_IA` hacía que sobre una versión anterior —donde esa
// constante no existe— el validador dijera «no encontré las funciones»
// en vez de decir cuál es el fallo. Un mensaje de error que apunta al
// sitio equivocado cuesta más que uno que se calla.
// La constante viaja aparte: `variedadRegistrarIA` la usa y el arnés se
// quedaba sin ella al anclar en la función. Si no está (versión
// anterior), se define un valor cualquiera y la comprobación de la
// ventana falla más abajo, que es donde debe fallar.
const _vent = (SRC.match(/const VAR_VENTANA_IA\s*=\s*\d+;/) || ['const VAR_VENTANA_IA = 6;'])[0] + '\n';
const _norm = SRC.includes('function variedadNormalizarIA')
  ? desdeHastaFin('function variedadNormalizarIA', 'function variedadNormalizarIA') + '\n'
  : 'function variedadNormalizarIA(t){ return String(t); }\n';
const bloqueA = _vent + _norm + desdeHastaFin('function variedadRegistrarIA', 'function variedadRegistrarIA');
const bloqueB = desdeHastaFin('function bloqueVariedadIA', 'function bloqueVariedadIA');
if (!bloqueA || !bloqueB) {
  console.log('  ✗ no se encontraron variedadRegistrarIA / bloqueVariedadIA en ia-mensajes.js');
  console.log('\n════ PROBLEMAS: 1 ════');
  process.exit(1);
}
const arnes = `
let _db={};
const localStorage={getItem:k=>_db[k]||null,setItem:(k,v)=>{_db[k]=v;}};
const window={};
function variedadLeerIA(tool){try{return JSON.parse(localStorage.getItem('iaVar:'+tool))||{a:[],c:[]};}catch(e){return{a:[],c:[]};}}
${bloqueA}
${bloqueB}
export { variedadRegistrarIA, bloqueVariedadIA, variedadLeerIA, variedadNormalizarIA };
`;
const tmp = path.join('/tmp', 'memoria-entre-clientes-' + process.pid + '.mjs');
fs.writeFileSync(tmp, arnes, 'utf8');
const V = await import(tmp);
fs.unlinkSync(tmp);

// ── Mensajes de UN SOLO PÁRRAFO, que es lo que produce la app ───────
// Son mensajes reales del 8-sep, a tres clientes distintos.
const MENSAJES = [
  'Buenas noches señorita Araceli (01-01-07604-44859523). Le ofrezco una disculpa por interrumpirla a estas horas, soy Angel Ubaldo, gestor de cobranza de Controla Mx para Banco Azteca. Mi registro marca un atraso de $456, y como ya conozco su caso le sugiero que hoy mismo le demos salida abonando lo que tenga a la mano. ¿Me confirma a qué hora paso por su domicilio a recoger el abono? Quedo a sus órdenes.',
  'Buenas noches señor German (01-01-00259-54691), le escribo por el pago atrasado de su crédito; soy Angel Ubaldo, gestor en Controla Mx, y la cuenta corresponde a Banco Azteca. Mi registro marca un saldo pendiente de $261. Confírmeme si hoy me puede recibir un momento por favor.',
  'Buenas noches señorita Kenia (01-01-09305-1774743). Soy Angel Ubaldo, gestor en Controla Mx para la cobranza de Banco Azteca. El registro me marca $1,250 en atraso. ¿Le parecería bien que nos acomodemos a lo que usted pueda aportar en este día?',
];

console.log('── la memoria se llena con mensajes de un párrafo ──');
for (const m of MENSAJES) V.variedadRegistrarIA('ficha', m);
const v = V.variedadLeerIA('ficha');

if (!v.a.length) mal('no se guardó ninguna APERTURA — el partido del mensaje dejó de funcionar');
else bien('aperturas guardadas: ' + v.a.length + '/' + MENSAJES.length);

// Éste es EL fallo que motivó el archivo. Si vuelve a salir 0, es que
// alguien cambió la forma del mensaje y esta función se quedó atrás.
if (!v.c.length) mal('no se guardó ningún CIERRE — es el fallo de la v357: el filtro de la firma se come el párrafo entero');
else bien('cierres guardados: ' + v.c.length + '/' + MENSAJES.length);

console.log('\n── lo guardado es la FÓRMULA, no la instancia ──');
const fuga = [...v.a, ...v.c].filter(x => /\d{4,}/.test(x) || /\$\s?\d/.test(x));
if (fuga.length) mal(fuga.length + ' entrada(s) llevan dentro un número de cuenta o un monto sin normalizar');
else bien('ni cuentas ni montos sin normalizar en la lista');

const nombres = [...v.a, ...v.c].filter(x => /(señor|señorita)\s+(?!NOMBRE)[A-ZÁÉÍÓÚÑ]/.test(x));
if (nombres.length) mal(nombres.length + ' entrada(s) llevan el nombre real de otro cliente');
else bien('los nombres de otros clientes salen normalizados');

console.log('\n── no prohíbe lo que otra regla manda ──');
// Desde la v357 el saludo, la identificación y la cortesía son
// obligatorios en el 100% de los mensajes. Si entran aquí como fórmula
// prohibida, el prompt se pelea consigo mismo.
const cortesia = v.c.filter(x => /^(quedo|estoy)\s+a sus [oó]rdenes/i.test(x));
if (cortesia.length) mal('la cortesía de cierre entró en la lista de prohibidas, y es obligatoria');
else bien('la cortesía de cierre queda fuera de la lista');

const soloSaludo = v.a.filter(x => x.length < 45);
if (soloSaludo.length) mal(soloSaludo.length + ' apertura(s) son tan cortas que prohíben el saludo, que es obligatorio: ' + JSON.stringify(soloSaludo[0]));
else bien('ninguna apertura guardada se queda en el saludo a secas');

console.log('\n── el bloque que llega al prompt ──');
const bloque = V.bloqueVariedadIA('ficha');
if (!/Aperturas recientes/.test(bloque)) mal('el bloque no trae la sección de aperturas');
else if (!/Cierres recientes/.test(bloque)) mal('el bloque no trae la sección de cierres');
else bien('el bloque trae las dos secciones (' + bloque.split('\n').length + ' renglones)');

// ESTE UMBRAL SE QUEDO ATRAS Y TUMBABA EL BUILD. Pedia 8 o mas porque
// la ventana "tenia que dar para una jornada". En v381 esa premisa se
// revirtio A PROPOSITO y con medicion: [FORMULAS QUEMADAS] con la
// ventana llena pesaba ~6,500 caracteres (27% del prompt) y no se vacia
// nunca, asi que del decimo mensaje en adelante estaban quemadas las
// veinte formas naturales de abrir y cerrar. La ventana bajo de 10 a 3.
// El validador no bajo con ella: v382 no compilaba por este renglon.
//
// Lo que sigue vigilando es que EXISTA y no se quede en cero o en uno:
// su oficio real es que dos mensajes SEGUIDOS no salgan calcados.
const m = SRC.match(/const VAR_VENTANA_IA\s*=\s*(\d+)/);
const ventana = m ? Number(m[1]) : 0;
if (ventana < 2) mal('la ventana es de ' + ventana + ' entradas: no evita ni dos mensajes seguidos calcados');
else bien('ventana de ' + ventana + ' entradas');

// Y el recado tiene su propio cajón: si comparte con la ficha, un
// mensaje a una referencia contamina la memoria del deudor.
V.variedadRegistrarIA('recado', 'Buenas tardes señor Rafael, le marco de parte de Controla Mx para pedirle un favor. ¿Podría darle un recado a Kenia?');
const vr = V.variedadLeerIA('recado');
const vf = V.variedadLeerIA('ficha');
if (vr.a.some(x => vf.a.includes(x))) mal('el cajón del recado y el de la ficha se están mezclando');
else bien('recado y ficha guardan en cajones separados');

console.log('\n════ PROBLEMAS: ' + fallos + ' ════');
if (fallos) process.exit(1);
