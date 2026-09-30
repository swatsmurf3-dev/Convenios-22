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
// Corre las funciones REALES con mensajes de un solo párrafo, que es lo
// que produce la app hoy. No reimplementa nada: una copia aquí se
// desincronizaría y volveríamos a tener un validador que aprueba código
// muerto.
//
// v418: el corte en frases, la normalización, la ventana y el bloque se
// mudaron a `www/ia-entrada.js` (los usa también el servidor). Se
// importan de ahí; de `ia-mensajes.js` se comprueba que sus envolturas
// —leer y guardar en la memoria— sigan llamándolas.
//
// v419: guardar se mudó a `www/ia-salida.js` (registrarVariedadIA): se
// comprueba que ia-mensajes.js delegue en ella y que ella siga calculando
// con variedadConTextoIA.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = fs.readFileSync(path.join(RAIZ, 'www/ia-mensajes.js'), 'utf8');

let fallos = 0;
const mal = m => { console.log('  ✗ ' + m); fallos++; };
const bien = m => console.log('  ✓ ' + m);

const E = await import(pathToFileURL(path.join(RAIZ, 'www/ia-entrada.js')).href);
if (!E.variedadConTextoIA || !E.bloqueVariedadDesdeIA || !E.variedadDesdeIA) {
  console.log('  ✗ no se encontraron variedadConTextoIA / bloqueVariedadDesdeIA / variedadDesdeIA en ia-entrada.js');
  console.log('\n════ PROBLEMAS: 1 ════');
  process.exit(1);
}
// Las envolturas del teléfono, como en ia-mensajes.js: leer, calcular con
// ia-entrada.js y guardar. Aquí la memoria es un objeto.
const _db = {};
const V = {
  variedadLeerIA: tool => E.variedadDesdeIA(Object.prototype.hasOwnProperty.call(_db, 'iaVar:' + tool) ? _db['iaVar:' + tool] : null),
  variedadRegistrarIA: (tool, texto) => {
    const v = E.variedadConTextoIA(V.variedadLeerIA(tool), texto);
    if (v) _db['iaVar:' + tool] = JSON.stringify(v);
  },
  bloqueVariedadIA: tool => E.bloqueVariedadDesdeIA(V.variedadLeerIA(tool)),
};
const colapsa = t => t.replace(/\s+/g, ' ');
// v419: el cuerpo de variedadRegistrarIA se mudó a ia-salida.js
// (registrarVariedadIA, sin cambios: el servidor escribe lo mismo para la
// hoja de Kotlin). ia-mensajes.js tiene que seguir llamándolo, y
// ia-salida.js tiene que seguir calculando con variedadConTextoIA.
const SALIDA = fs.readFileSync(path.join(RAIZ, 'www/ia-salida.js'), 'utf8');
for (const [archivo, src, que, ancla] of [
  ['ia-mensajes.js', SRC, 'variedadRegistrarIA delega en registrarVariedadIA', 'registrarVariedadIA(memoriaIA, tool, texto, _trazaMemIA);'],
  ['ia-salida.js', SALIDA, 'registrarVariedadIA calcula con variedadConTextoIA', 'const v = variedadConTextoIA(variedadDesdeIA(m.leer(claveMemoriaIA.variedad(tool))), texto);'],
  ['ia-mensajes.js', SRC, 'bloqueVariedadIA arma con bloqueVariedadDesdeIA', 'return bloqueVariedadDesdeIA(variedadLeerIA(tool));'],
  ['ia-mensajes.js', SRC, 'variedadLeerIA lee con variedadDesdeIA', 'return variedadDesdeIA(memoriaIA.leer(claveMemoriaIA.variedad(tool)));'],
]) {
  if (!colapsa(src).includes(colapsa(ancla))) mal(archivo + ': ' + que + ' — ya no dice «' + ancla + '»');
}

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

const TRATO_CON_NOMBRE = /(señor|señora|señorita)\s+(?!NOMBRE)[A-ZÁÉÍÓÚÑ]/i;
const nombres = [...v.a, ...v.c].filter(x => TRATO_CON_NOMBRE.test(x));
if (nombres.length) mal(nombres.length + ' entrada(s) llevan el nombre real de otro cliente');
else bien('los nombres de otros clientes salen normalizados');

// v421 · «SEÑORA» TAMBIÉN. Hasta la v420 el trato solo se normalizaba con
// «señor» y «señorita» (la regex exigía espacio tras «señor»), así que el
// nombre de las clientas tratadas de «señora» se guardaba tal cual y salía
// en [FÓRMULAS QUEMADAS] de los mensajes a OTROS clientes. Es la memoria
// del teléfono y la que el servidor escribe para la hoja de Kotlin.
{
  const tool = 'prueba-senora';
  V.variedadRegistrarIA(tool, 'Buenas tardes señora Rosa María (01-01-07604-44859523), le escribe Angel Ubaldo de Controla Mx por su cuenta de Banco Azteca. ¿Me confirma si hoy paso por su abono de $500? Quedo a sus órdenes.');
  V.variedadRegistrarIA(tool, 'Buenos días Señora Kenia, soy Angel Ubaldo de Controla Mx; su crédito es de Banco Azteca. Le escribo por el atraso de su cuenta. ¿A qué hora la encuentro hoy?');
  const vs = V.variedadLeerIA(tool);
  const conNombre = [...vs.a, ...vs.c].filter(x => TRATO_CON_NOMBRE.test(x));
  if (conNombre.length) mal('«señora» + nombre real en la memoria: ' + JSON.stringify(conNombre[0]).slice(0, 120));
  else if (!vs.a.some(x => /señora NOMBRE/i.test(x))) mal('la apertura con «señora» no quedó normalizada como «señora NOMBRE»: ' + JSON.stringify(vs.a).slice(0, 160));
  else bien('«señora» también sale como «señora NOMBRE» (v421)');
}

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
const ventana = Number(E.VAR_VENTANA_IA) || 0;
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
