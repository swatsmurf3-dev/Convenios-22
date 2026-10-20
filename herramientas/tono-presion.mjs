// ─────────────────────────────────────────────────────────────────────
// tono-presion.mjs — v461: Presión (Suave / Media / Alta) cambia el tono del
// mensaje de cobro con los ejemplos de Angel, sin red.
//
// Angel (7-oct): «aunque cambie chip a suave media o alta, el tono jamás
// cambia, en lugar de variacion solo usa mis ejemplos». Sus 60 mensajes
// tienen un solo tono (el consultivo) y la v460 le pedía al modelo «su misma
// manera y su misma idea»: Suave y Media daban el mismo prompt salvo una
// línea. Desde la v461 (TONO_POR_PRESION en netlify/lib/prompt-gestor.mjs)
// los ejemplos dan la voz y el chip el tono. Esto comprueba:
//   A · el prompt: con cada chip, «## El tono de este mensaje» después de los
//       ejemplos y antes de «Además» y «Formato», con el chip que manda (o
//       «Como pide tu nota» con el tono de la nota y sin Alta); sin «su misma
//       manera y su misma idea»; «Qué buscas» según el chip (Suave sin «hoy»,
//       Media su abono de hoy, Alta «Que hoy quede su abono»); Media y Alta
//       sin «di por qué le escribes antes de pasar» en Detallado ni «menos
//       oraciones» con Detallado; Suave sin «pregunta abierta» cuando lo que
//       pide es otra cosa (sugerido, PAX, la nota); Suave, Media y Alta dan
//       secciones de tono distintas en toda la matriz
//   B · el orden: en 40 clientes, cada chip usa al menos dos órdenes y solo
//       los suyos («pregunta» solo Suave, «directo» solo Media y Alta); al que
//       le molesta, nunca «pregunta»; con la nota que no deja decir que anda
//       en su visita («se quedó sin trabajo»), nunca «paso» (salvo Alta: ahí
//       manda el chip, como en la v460); en el
//       seguimiento y con «como me pidió», ninguno
//   C · los ejemplos: con Media, ninguno con salida («cualquiera de esas
//       opciones está bien») ni duda («quizá ya realizó algún pago») fuera de
//       «No sé si ya pagó»; con Suave sí salen (el filtro es solo de Media);
//       con los ejemplos que quedan (Media 12, Alta 8), la rotación al mismo
//       cliente sin dos seguidas iguales y cada vuelta sin repetir
//   D · la revisión mide el tono: un mensaje neutro pasa Suave y Media y cae
//       en Alta; con «Es importante que hoy quede su abono», pasa Media y Alta
//       y cae en Suave; con «quizá ya realizó algún pago» o «no quisiera
//       llegar dando por hecho», pasa Suave y cae en Media y Alta; con «No sé
//       si ya pagó», la duda pasa en Media
//   E · el interruptor: con CONVAU_TONO=apagado, nada del tono y la v460
//       byte por byte (con la historia de git, sin --sin-historia) en la
//       matriz de chips, extensiones, situaciones, notas y gestores
//   G · lo que encontró la prueba real (r3): el largo en palabras por chip y
//       extensión (y la revisión que lo exige), «Saber qué pasó» y la
//       notificación por chip, el chip de la hoja cruda (Alta en «No sé si ya
//       pagó», el número libre), el sugerido primero, lo que va tal cual pegado
//       tras «;» con minúscula (la consecuencia de Alta)
//   F · lo que encontró la revisión de 60 prompts (r2): el orden no choca con
//       «No sé si ya pagó», el sugerido, el PAX, Corto ni la entrada que ya
//       pregunta; Detallado con Media sin lo que el tono prohíbe; Alta sin
//       firmeza al que le molesta o le cuesta pagar, con la frase rotada y
//       «antes de pasar»; Suave sin «cuándo» con día fijo y sin «qué
//       posibilidad» en la corrección; «No necesito que…» no es urgencia
// y pruebas negativas que TIENEN que salir rojo: la v460 (el commit de antes)
// da secciones de tono iguales (no tiene) y Suave y Media casi iguales; sin
// la regla del tono en la revisión, la duda pasa en Media.
//
// Uso: node herramientas/tono-presion.mjs [--sin-historia]   (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;

// ── La matriz (también en un proceso aparte, para el interruptor) ─────
const TONOS = ['suave', 'media', 'alta'];
const ENT = { tipo: 'cobranza', cliente: { nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-1774740', cuotaSemanal: 518, numeroPagos: 52, pagosRealizados: 9, tipo: 'convenio', diaPago: 'Sábado' },
              opciones: { variante: 'ficha', etapa: 'visita', objetivo: 'hoy', relacion: 'deudor', incluirMonto: true, montoManual: 1375, nombreGestor: 'Angel Ubaldo', perfil: 'regular', tono: 'media', extension: 'normal' }, memoria: {} };
const entradaCon = (o = {}, c = {}) => ({ ...ENT, cliente: { ...ENT.cliente, ...c }, opciones: { ...ENT.opciones, ...o }, memoria: {} });
const TARDE = new Date('2026-10-01T21:00:00Z');   // jueves 15:00 en Monterrey
const NOCHE = new Date('2026-10-02T02:30:00Z');   // jueves 20:30
const MANANA = new Date('2026-10-01T15:00:00Z');  // jueves 9:00
// Los casos: lo que cambia el prompt además del chip.
const CASOS = [
  { id: 'normal' },
  { id: 'corto', o: { extension: 'corto' } },
  { id: 'detallado', o: { extension: 'detallado' } },
  { id: 'nosabe', o: { etapa: 'seguimiento' } },
  { id: 'nosabe-det', o: { etapa: 'seguimiento', extension: 'detallado' } },
  { id: 'noche', ahora: NOCHE },
  { id: 'manana', ahora: MANANA },
  { id: 'sugerido', o: { montoPropuesto: 600 } },
  { id: 'oferta', o: { oferta: 'Liquida con $3,500 en una sola exhibición' } },
  { id: 'parcial', o: { solucion: 'abono' } },
  { id: 'batallozo', o: { perfil: 'batallozo' } },
  { id: 'molesto', o: { contexto: 'le molesta que le escriban seguido' } },
  { id: 'delicado', o: { contexto: 'su mamá está en el hospital' } },
  { id: 'buena', o: { contexto: 'siempre cumple, buen cliente' } },
  { id: 'otrodia', o: { contexto: 'el viernes paso por su zona' } },
  { id: 'nobusco', o: { contexto: 'se quedó sin trabajo' } },
  { id: 'deposita', o: { contexto: 'deposita el viernes' } },
  { id: 'sinmonto', o: { incluirMonto: false, montoManual: 0 } },
  { id: 'sinnombre', c: { nombre: 'RAMIREZ' } },
  { id: 'senora', c: { nombre: 'MARIA GUADALUPE TORRES REYNA' } },
  { id: 'garcia', o: { nombreGestor: 'Luis García' } },
  { id: 'telefono', o: { telefono: '834 160 0611' } },
];

async function cargar(raiz) {
  return {
    P: await import(de(raiz, 'netlify/lib/prompt-gestor.mjs')),
    E: await import(de(raiz, 'netlify/lib/ejemplos-angel.mjs')),
    G: await import(de(raiz, 'www/ia-guardrail.js')),
    AP: await import(de(raiz, 'netlify/functions/armar-prompt.mjs')),
  };
}
function armar(M, caso, tono, extra = {}) {
  const e = entradaCon({ ...(caso.o || {}), tono, ...(extra.o || {}) }, { ...(caso.c || {}), ...(extra.c || {}) });
  const ahora = caso.ahora || TARDE;
  return { e, ahora, pr: M.E.armarGestorConEjemplos(e, { ahora }) };
}

if (process.argv[2] === '--matriz') {
  // Cada caso × chip, como JSON por renglón (el system, el user y la revisión).
  const M = await cargar(process.argv[3]);
  for (const caso of CASOS) for (const tono of TONOS) {
    const { pr } = armar(M, caso, tono);
    process.stdout.write(JSON.stringify({ id: caso.id + '/' + tono, sys: pr && pr.systemPrompt, user: pr && pr.userPrompt, gestor: pr && pr.gestor }) + '\n');
  }
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ── Lo común ──────────────────────────────────────────────────────────
const sinHistoria = process.argv.includes('--sin-historia');
const M = await cargar(RAIZ);
const { P, E, G, AP } = M;
let comprobaciones = 0, problemas = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);
const seccion = (sys, titulo) => { const m = String(sys || '').match(new RegExp('## ' + titulo.replace(/[()]/g, '\\$&') + '\\n([^]*?)(?=\\n\\n## |\\n*$)')); return m ? m[1] : ''; };
const SEC_TONO = 'El tono de este mensaje (manda sobre los ejemplos)';
const ETIQUETA = { suave: 'Presión suave:', media: 'Presión media:', alta: 'Presión alta:' };

console.log('tono-presion · v461 (TONO_POR_PRESION ' + (P.TONO_POR_PRESION ? 'encendido' : 'apagado') + ')');
if (!P.TONO_POR_PRESION) console.log('· El tono está apagado en este proceso (CONVAU_TONO=apagado o el interruptor en false): solo se prueba el interruptor (E).');

// ── A · EL PROMPT ──────────────────────────────────────────────────────
if (P.TONO_POR_PRESION) {
  console.log('\nA · el prompt con cada chip');
  const fallas = { orden: [], etiqueta: [], misma: [], busca: [], detallado: [], menos: [], abierta: [], iguales: [], gestor: [] };
  let n = 0;
  for (const caso of CASOS) {
    const secs = {};
    for (const tono of TONOS) {
      const { pr } = armar(M, caso, tono);
      if (!pr || !pr.gestor || pr.gestor.forma !== 'angel') { fallas.gestor.push(caso.id + '/' + tono + ': no salió con los ejemplos'); continue; }
      n++;
      const sys = pr.systemPrompt, g = pr.gestor;
      const iT = sys.indexOf('## ' + SEC_TONO), iE = sys.indexOf('## Así se les escribe'), iA = sys.indexOf('## Además'), iF = sys.indexOf('## Formato');
      if (!(iT > iE && iE >= 0 && iT < iF && (iA < 0 || iT < iA))) fallas.orden.push(caso.id + '/' + tono);
      const sec = seccion(sys, SEC_TONO);
      secs[tono] = sec;
      const esperado = g.tonoAngel;
      const porNota = esperado === 'suave' && tono !== 'suave' && tono !== 'alta';
      if (!TONOS.includes(esperado) || !sec.startsWith('- ' + (porNota ? 'Como pide tu nota:' : ETIQUETA[esperado]))) fallas.etiqueta.push(`${caso.id}/${tono}: tono ${esperado}, «${sec.slice(0, 40)}»`);
      if (!['nosabe', 'nosabe-det'].includes(caso.id) && esperado !== tono && !(porNota && /delicado|buena/.test(caso.id))) fallas.etiqueta.push(`${caso.id}/${tono}: el chip no mandó (${esperado})`);
      if (/su misma manera y su misma idea/.test(sys)) fallas.misma.push(caso.id + '/' + tono);
      const busca = seccion(sys, 'Qué buscas');
      // v466 · Con PIDE_REQUERIDO lo que pide es su pago, con su monto, como sus 60
      // nuevos («dígame si hoy puede realizar su pago de *$1,250*»): Suave lo pide
      // sin urgencia, Media al grano y Alta «Que hoy quede su pago de *$…*».
      if (caso.id === 'normal' && (P.PIDE_REQUERIDO
        ? (tono === 'suave' && !/que hoy realice su pago de \*\$[\d,]+\*/.test(busca)) || (tono === 'media' && !/su pago de \*\$[\d,]+\* hoy/.test(busca)) || (tono === 'alta' && !/^Que hoy quede su pago de \*\$[\d,]+\*/.test(busca))
        : (tono === 'suave' && /\bhoy\b/.test(busca)) || (tono === 'media' && !/su abono hoy/.test(busca)) || (tono === 'alta' && !/^Que hoy quede su abono/.test(busca))))
        fallas.busca.push(`${tono}: «${busca.slice(0, 70)}»`);
      if (esperado !== 'suave' && /di por qué le escribes antes de pasar/.test(sys)) fallas.detallado.push(caso.id + '/' + tono);
      if (/Más completo que ellos/.test(sys) && /oraciones menos que los ejemplos/.test(sys)) fallas.menos.push(caso.id + '/' + tono);
      if (['sugerido', 'oferta', 'deposita'].includes(caso.id) && /pregunta abierta/.test(sec)) fallas.abierta.push(caso.id + '/' + tono);
    }
    // (Con el tono de la nota, Suave y Media escriben igual: es la nota la que manda.)
    const pares = /delicado|buena/.test(caso.id) ? [['suave', 'alta'], ['media', 'alta']] : /nosabe/.test(caso.id) ? [['suave', 'media']] : [['suave', 'media'], ['suave', 'alta'], ['media', 'alta']];
    for (const [a, b] of pares) if (secs[a] != null && secs[a] === secs[b]) fallas.iguales.push(`${caso.id}: ${a} = ${b}`);
  }
  ok(!fallas.gestor.length, `los ${CASOS.length} casos × 3 chips salen con los ejemplos de Angel (${n} prompts)`, fallas.gestor.join(' | '));
  ok(!fallas.orden.length, '«## El tono de este mensaje» va después de los ejemplos y antes de «Además» y «Formato»', fallas.orden.join(' '));
  ok(!fallas.etiqueta.length, 'el tono es el del chip (o «Como pide tu nota» con el tono de la nota y sin Alta) y la revisión lo sabe (gestor.tonoAngel)', fallas.etiqueta.slice(0, 6).join(' | '));
  ok(!fallas.misma.length, 'ningún prompt dice «su misma manera y su misma idea» (lo de la v460)', fallas.misma.join(' '));
  ok(!fallas.busca.length, P.PIDE_REQUERIDO ? '«Qué buscas» (v466): Suave «que hoy realice su pago de *$…*», Media «su pago de *$…* hoy», Alta «Que hoy quede su pago de *$…*»'
    : '«Qué buscas»: Suave sin «hoy», Media «su abono hoy», Alta «Que hoy quede su abono»', fallas.busca.join(' | '));
  ok(!fallas.detallado.length, 'Detallado con Media o Alta no pide «di por qué le escribes antes de pasar»', fallas.detallado.join(' '));
  ok(!fallas.menos.length, 'Detallado nunca pide a la vez «más completo» y «oraciones menos»', fallas.menos.join(' '));
  ok(!fallas.abierta.length, 'con el sugerido, el PAX o lo que pide la nota, Suave no manda «pregunta abierta»', fallas.abierta.join(' '));
  ok(!fallas.iguales.length, 'Suave, Media y Alta dan secciones de tono distintas en toda la matriz', fallas.iguales.join(' | '));
}

// ── B · EL ORDEN ───────────────────────────────────────────────────────
if (P.TONO_POR_PRESION) {
  console.log('\nB · el orden del primer mensaje (lo escoge JS)');
  const NOMBRES = ['FRANCISCO JAVIER RAMIREZ LUNA', 'MARIA GUADALUPE TORRES REYNA', 'JUAN CARLOS PEREZ GOMEZ', 'ANA LAURA MARTINEZ SOTO', 'JOSE LUIS HERNANDEZ CRUZ'];
  const usados = { suave: {}, media: {}, alta: {} };
  const fuera = [];
  for (let i = 0; i < 40; i++) {
    const c = { nombre: NOMBRES[i % NOMBRES.length], numCliente: `01-01-09300-${String(1774740 + i * 37).padStart(7, '0')}` };
    for (const tono of TONOS) {
      const { pr } = armar(M, { id: 'b' }, tono, { c });
      const id = pr.gestor.ordenAngel;
      usados[tono][id] = (usados[tono][id] || 0) + 1;
      if (pr.gestor.planGestion && !id) {
        if (!/## Plan de gestión específico/.test(pr.systemPrompt)) fuera.push(`${i}/${tono}: falta el plan libre`);
        continue;
      }
      const o = P.ORDENES_ANGEL.find(x => x.id === id);
      if (!o || !o.tonos.includes(tono) || !/\n- Después de la entrada, [^\n]+/.test(seccion(pr.systemPrompt, SEC_TONO))) fuera.push(`${i}/${tono}: ${id}`);
    }
  }
  const resumen = TONOS.map(t => t + ' ' + Object.entries(usados[t]).map(([k, v]) => k + '×' + v).join(',')).join(' · ');
  // (v481 · Sin «cómo está» —SIN_COMO_ESTA_V481— Suave ya no tiene el orden «pregunta»: con el
  // requerido y sin día fijo le queda uno, «dato».)
  const minOrdenes = t => (usados[t][''] === 40 || P.SIN_COMO_ESTA_V481 && t === 'suave' ? 1 : 2);
  ok(!fuera.length && TONOS.every(t => Object.keys(usados[t]).length >= minOrdenes(t)) && !(P.SIN_COMO_ESTA_V481 && usados.suave.pregunta),
     `en 40 clientes el cuerpo sigue el plan libre o el orden propio del caso, conservando cada tono (${resumen})`, fuera.slice(0, 5).join(' | '));
  ok(!usados.media.pregunta && !usados.alta.pregunta && !usados.suave.directo, '«pregunta» solo con Suave; «directo» solo con Media y Alta');
  const mol = [], nob = [];
  for (let i = 0; i < 20; i++) {
    const c = { numCliente: `01-01-09300-${String(1774740 + i * 41).padStart(7, '0')}` };
    const a = armar(M, { id: 'molesto', o: { contexto: 'le molesta que le escriban seguido', tono: 'suave' } }, 'suave', { c }).pr;
    if (a.gestor.ordenAngel === 'pregunta' || /Pregúntale cómo se encuentra/.test(a.systemPrompt)) mol.push(i);
    // (Con Alta manda el chip, como en la v460: la nota no quita «andas por su zona».)
    for (const tono of ['suave', 'media']) {
      const b = armar(M, { id: 'nobusco', o: { contexto: 'se quedó sin trabajo' } }, tono, { c }).pr;
      if (b.gestor.ordenAngel === 'paso') nob.push(i + '/' + tono);
    }
  }
  ok(!mol.length, 'al que le molesta que le escriban (Suave): ni el orden «pregunta» ni «Pregúntale cómo se encuentra»', mol.join(' '));
  ok(!nob.length, 'con la nota que no deja decir que anda en su visita («se quedó sin trabajo»), Suave y Media: nunca el orden «paso» (con Alta manda el chip, como en la v460)', nob.join(' '));
  const seg = P.tonoDelMensaje({ presion: 'media', tipo: 'normal' }, { seg: true, semilla: 'x' });
  const pid = P.tonoDelMensaje({ presion: 'media', tipo: 'normal' }, { comoPidio: 'contacto', semilla: 'x' });
  ok(seg && !seg.orden && pid && !pid.orden, 'en el seguimiento y con «como me pidió» (va al empezar lo tuyo): ningún orden');
}

// ── C · LOS EJEMPLOS ───────────────────────────────────────────────────
if (P.TONO_POR_PRESION) {
  console.log('\nC · los ejemplos que se enseñan con cada chip');
  const conMal = { media: [], suaveDuda: 0, nosabeDuda: 0 };
  for (let i = 0; i < 30; i++) {
    const c = { numCliente: `01-01-09300-${String(1774740 + i * 53).padStart(7, '0')}` };
    const m = armar(M, { id: 'c' }, 'media', { c }).pr;
    for (const t of m.gestor.textosEjemplo) if (E.SALIDA_RX.test(t) || E.DUDA_RX.test(t)) conMal.media.push(i + ':' + m.gestor.ejemplos.join('.'));
    const s = armar(M, { id: 'c' }, 'suave', { c }).pr;
    if (s.gestor.textosEjemplo.some(t => E.DUDA_RX.test(t))) conMal.suaveDuda++;
    const ns = armar(M, { id: 'c', o: { etapa: 'seguimiento' } }, 'media', { c }).pr;
    if (ns.gestor.textosEjemplo.some(t => E.DUDA_RX.test(t))) conMal.nosabeDuda++;
  }
  ok(!conMal.media.length, 'con Media (30 clientes), ningún ejemplo con salida ni duda del atraso', [...new Set(conMal.media)].slice(0, 5).join(' '));
  ok(conMal.suaveDuda > 0 && conMal.nosabeDuda > 0, `con Suave, y con Media en «No sé si ya pagó», sí salen (el filtro es solo de Media): ${conMal.suaveDuda} y ${conMal.nosabeDuda} de 30`);
  // La rotación con menos ejemplos (Media 12 primeros mensajes, Alta 8): al
  // mismo cliente, cada vuelta sin repetir y nunca dos generaciones seguidas
  // con el mismo (la palanca 'angel-ej:' de la anterior, como en el teléfono).
  for (const tono of ['media', 'alta']) {
    const X = new RegExp(P.EXPLICA_TONO_SRC, 'i');
    const pool = (await import(de(RAIZ, 'netlify/lib/banco-angel.mjs'))).PLANTILLAS.filter(p => p.tipo === 'primer' && !X.test(p.t) && !E.SALIDA_RX.test(p.t) && !E.DUDA_RX.test(p.t) && (tono !== 'alta' || !E.POSIBILIDAD_RX.test(p.t)));
    // (Al señor no se le enseñan los de la señorita si quedan suficientes: los
    // que le sirven son los distintos que salen.)
    let pal = [];
    const gens = [];
    for (let i = 0; i < 12; i++) {
      const e = { ...entradaCon({ tono }), memoria: { palancasGastadas: pal } };
      const pr = E.armarGestorConEjemplos(e, { ahora: TARDE });
      gens.push(pr.gestor.ejemplos);
      pal = pr.palancas;
    }
    const usados = new Set(gens.flat());
    const porVuelta = Math.floor(usados.size / 3);
    const seguidas = gens.slice(1).map((g, i) => g.filter(x => gens[i].includes(x))).filter(x => x.length);
    const vueltas = [];
    for (let v = 0; v + porVuelta <= gens.length; v += porVuelta) { const ids = gens.slice(v, v + porVuelta).flat(); if (new Set(ids).size !== ids.length) vueltas.push(v + 1); }
    ok(usados.size >= 6 && usados.size <= pool.length && [...usados].every(id => pool.some(p => p.id === id)) && !seguidas.length && !vueltas.length,
      `${tono}: ${gens.length} generaciones al mismo cliente con ${usados.size} de los ${pool.length} ejemplos de su tono, sin dos seguidas con el mismo y cada vuelta de ${porVuelta} sin repetir`,
      `seguidas ${JSON.stringify(seguidas)} · vueltas que repiten ${vueltas.join(' ')}`);
  }
}

// ── D · LA REVISIÓN MIDE EL TONO ───────────────────────────────────────
function opcionesDe(entrada, gestor) {
  const receta = AP.recetaDelTelefono(entrada);
  const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
  return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
           lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
}
const criticos = gr => gr.criticos.map(r => r.id + ': ' + r.detalle.slice(0, 200)).join(' | ');
/** Un mensaje para el cliente del prompt: su entrada, su cuenta y su monto, lo que pide, `extra` y la despedida. */
// (r3: con oraciones neutras hasta el largo que pide el prompt, «Largo: de X a Y palabras».)
const RELLENO = ['Con lo que me diga me organizo para pasar a su domicilio.', 'Por aquí mismo me puede contestar cuando lo vea.',
  'Así sé cómo organizar el resto de mi día.', 'Con eso su cuenta queda bien registrada.', 'Ando revisando las cuentas que tengo pendientes.',
  'Con su respuesta dejo anotado lo que corresponde.', 'En cuanto me conteste lo reviso con calma.'];
const palabras = t => String(t || '').split(/\s+/).filter(Boolean).length;
function mensaje(pr, extra = '', { sinRelleno = false } = {}) {
  const ent = (pr.systemPrompt.match(/Empieza así, tal cual \([^)]*\): «([^»]+)»/) || [])[1] || 'Buenas tardes. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.';
  // (La cuenta y el monto, los del prompt: «Su cuenta, con # y en negritas: *…*», «Su atraso, en negritas: *…*».)
  const cuenta = (pr.systemPrompt.match(/Su cuenta, con # y en negritas: \*([^*]+)\*/) || [])[1] || '#01-01-09300-1774740';
  const monto = (pr.systemPrompt.match(/Su atraso, en negritas: \*([^*]+)\*/) || [])[1] || '$1,375';
  // (v466 · Con PIDE_REQUERIDO pide su pago, con su monto: «con qué abono puede» es de fondo.)
  const pide = P.PIDE_REQUERIDO ? `dígame si puede realizar su pago de *${monto}*` : 'dígame con qué abono puede';
  const cuerpo = `Su cuenta *${cuenta}* todavía me aparece con *${monto}* de atraso. Si ya realizó su pago, mándeme su comprobante para revisarlo; si no, ${pide} y paso a su domicilio a recibirlo.`;
  const min = Number((pr.systemPrompt.match(/Largo: de (\d+) a \d+ palabras/) || [])[1] || 0);
  // v464 · Su día de pago, si el caso lo pide (DIA_DE_PAGO_ANGEL en prompt-gestor.mjs).
  const dp = /\n- Hoy es su día de pago \(/.test(pr.systemPrompt) ? 'Hoy es su día de pago.'
    : ((pr.systemPrompt.match(/\n- Su día de pago fue el (\S+): dilo/) || []).slice(1).map(x => `Su día de pago fue el ${x}.`)[0] || '');
  const partes = [ent, dp, cuerpo, extra];
  // (v477 · Con la oferta de pasar al final, tal cual: también cuenta en el largo.)
  const oferta = (pr.gestor && pr.gestor.cierreAngel && pr.gestor.cierreAngel.oferta) || '';
  for (let i = 0; !sinRelleno && i < RELLENO.length && palabras(partes.join(' ')) + palabras(oferta) + 5 < min + 3; i++) partes.push(RELLENO[i]);
  // v477 · Como lo escribiría el modelo: sin la visita en lo que pide y con la oferta antes de la despedida.
  return P.conCierreV477([...partes, 'Que tenga una excelente tarde.'].filter(Boolean).join(' '), pr.gestor && pr.gestor.cierreAngel);
}
if (P.TONO_POR_PRESION) {
  console.log('\nD · la revisión mide el tono');
  const prs = Object.fromEntries(TONOS.map(t => [t, armar(M, { id: 'd' }, t)]));
  const rev = (tono, extra, pr0 = prs[tono]) => G.validarSalidaIA(mensaje(pr0.pr, extra), opcionesDe(pr0.e, pr0.pr.gestor));
  const tonoCae = (gr, chip) => gr.criticos.some(r => r.id === 'gestor' && new RegExp(ETIQUETA[chip].replace(':', '')).test(r.detalle));
  const CASOS_D = [
    { id: 'neutro', extra: '', pasa: ['suave', 'media'], cae: ['alta'] },
    { id: 'firme', extra: 'Es importante que hoy quede su abono.', pasa: ['media', 'alta'], cae: ['suave'] },
    { id: 'duda', extra: 'Quizá ya realizó algún pago y todavía no se refleja.', pasa: ['suave'], cae: ['media', 'alta'] },
    { id: 'explica', extra: (P.CIERRE_V477 ? 'No quisiera llegar dando por hecho que sigue pendiente.' : 'No quisiera llegar a su domicilio dando por hecho que sigue pendiente.'), pasa: ['suave'], cae: ['media', 'alta'] },
  ];
  for (const k of CASOS_D) {
    const pasan = k.pasa.map(t => [t, rev(t, k.extra)]);
    ok(pasan.every(([, gr]) => gr.ok), `${k.id}: pasa con ${k.pasa.join(' y ')}`, pasan.filter(([, gr]) => !gr.ok).map(([t, gr]) => t + ': ' + criticos(gr)).join(' || '));
    const caen = k.cae.map(t => [t, rev(t, k.extra)]);
    negativa(caen.every(([t, gr]) => !gr.ok && tonoCae(gr, t)), `${k.id}: cae con ${k.cae.join(' y ')}, por el tono`, caen.filter(([t, gr]) => gr.ok || !tonoCae(gr, t)).map(([t, gr]) => t + ': ' + (gr.ok ? 'pasó' : criticos(gr))).join(' || '));
  }
  // «No sé si ya pagó»: la duda es la premisa (Media la deja; lo que explica, no).
  const ns = armar(M, { id: 'nosabe', o: { etapa: 'seguimiento' } }, 'media');
  const grNs = G.validarSalidaIA(mensaje(ns.pr, 'Quizá ya realizó algún pago y todavía no se refleja.'), opcionesDe(ns.e, ns.pr.gestor));
  ok(grNs.ok, '«No sé si ya pagó» con Media: «quizá ya realizó algún pago» pasa (es la premisa)', criticos(grNs));
  const grNs2 = G.validarSalidaIA(mensaje(ns.pr, (P.CIERRE_V477 ? 'No quisiera llegar dando por hecho que sigue pendiente.' : 'No quisiera llegar a su domicilio dando por hecho que sigue pendiente.')), opcionesDe(ns.e, ns.pr.gestor));
  negativa(!grNs2.ok && tonoCae(grNs2, 'media'), '«No sé si ya pagó» con Media: «no quisiera llegar dando por hecho» cae', criticos(grNs2));
  // Negativa: sin la regla del tono en la revisión, la duda pasa en Media (es la regla la que la caza).
  const g0 = { ...prs.media.pr.gestor, prohibir: prs.media.pr.gestor.prohibir.filter(x => !/^Presión media/.test(x.txt || '')) };
  const gr0 = G.validarSalidaIA(mensaje(prs.media.pr, 'Quizá ya realizó algún pago y todavía no se refleja.'), opcionesDe(prs.media.e, g0));
  negativa(gr0.ok, 'sin la regla del tono en la revisión, la duda pasaría en Media (la regla es la que la caza)', criticos(gr0));
  // Al que le molesta, Alta no exige la firmeza (breve, respetuoso y sin insistir).
  const mo = armar(M, { id: 'molesto', o: { contexto: 'le molesta que le escriban seguido' } }, 'alta');
  ok(!mo.pr.gestor.exigir.some(x => /^Presión alta/.test(x.txt || '')), 'al que le molesta que le escriban, Alta no exige «es importante que…»');
}

// ── F · LO QUE ENCONTRÓ LA REVISIÓN DE LOS PROMPTS (r2) ────────────────
// Un revisor leyó 60 prompts (20 casos × 3 chips) buscando instrucciones que
// chocan; cada hallazgo confirmado queda aquí.
if (P.TONO_POR_PRESION) {
  console.log('\nF · lo que encontró la revisión de los prompts (r2)');
  const clientes = Array.from({ length: 24 }, (_, i) => ({ numCliente: `01-01-09300-${String(1774740 + i * 61).padStart(7, '0')}` }));
  const todos = (caso, tono) => clientes.map(c => armar(M, caso, tono, { c }).pr);
  const ordenes = prs => [...new Set(prs.map(p => p.gestor.ordenAngel))];
  const tonoDe = p => seccion(p.systemPrompt, SEC_TONO);
  // 1-3 · «No sé si ya pagó»: ni «directo» (el comprobante va primero) ni «paso» (no hay «andas por su zona»).
  const ns = [...todos({ id: 'ns', o: { etapa: 'seguimiento' } }, 'media'), ...todos({ id: 'ns', o: { etapa: 'seguimiento' } }, 'suave')];
  ok(!ordenes(ns).some(o => o === 'directo' || o === 'paso'), '«No sé si ya pagó»: nunca el orden «directo» ni «paso»', ordenes(ns).join(' '));
  // 2 · Con el sugerido o el PAX (en su propia oración): nunca «directo».
  const fij = [...todos({ id: 'sug', o: { montoPropuesto: 600 } }, 'alta'), ...todos({ id: 'of', o: { oferta: 'Liquida con $3,500 en una sola exhibición' } }, 'media')];
  ok(!ordenes(fij).includes('directo'), 'con el sugerido o lo autorizado (en su propia oración): nunca «directo»', ordenes(fij).join(' '));
  // 4 · Detallado con Media: nada que choque con «sin explicar» ni con «sin decir que a lo mejor ya pagó».
  const dm = armar(M, { id: 'dm', o: { extension: 'detallado' } }, 'media').pr.systemPrompt;
  // (v477 · Con la oferta de pasar al final, sin «a qué hora le encuentras»: la visita va en la oferta.)
  ok(!/puede que todavía no se refleje|antes de pasar le confirmas/.test(dm) &&
    (/desarrolla únicamente lo que el plan y los datos permiten/.test(dm) || (P.CIERRE_V477 ? /dile que, en cuanto te mande su comprobante, lo revisas/ : /dile que te diga a qué hora le encuentras/).test(dm)),
    'Detallado con Media desarrolla el plan o la verificación pertinente, sin instrucciones contradictorias');
  // 5-6 · Al que le molesta o le cuesta pagar, Alta no pide ni exige la firmeza.
  const sinFirme = ['le molesta que le escriban seguido', ''].map((ctx, i) => armar(M, { id: 'sf', o: i ? { perfil: 'batallozo' } : { contexto: ctx } }, 'alta').pr);
  ok(sinFirme.every(p => !/Que se note que tiene que quedar/.test(p.systemPrompt) && !p.gestor.exigir.some(x => /^Presión alta/.test(x.txt || ''))),
    'al que le molesta o le cuesta pagar (Alta): ni la línea de la firmeza ni su exigencia');
  // 7 · La corrección de Suave no le sugiere «qué posibilidad tiene» (lo copiaba en el 68 %).
  const sv = armar(M, { id: 'sv' }, 'suave').pr;
  ok(sv.gestor.prohibir.some(x => /^Presión suave/.test(x.txt || '')) && !sv.gestor.prohibir.some(x => /^Presión suave/.test(x.txt || '') && /posibilidad/.test(x.txt)), 'la corrección de Suave no dice «qué posibilidad tiene»');
  // 8 · Corto y al que le molesta (Suave): sin «Pregúntale…» y sin «paso» ni «pregunta».
  const br = [...todos({ id: 'br', o: { extension: 'corto' } }, 'suave'), ...todos({ id: 'mo', o: { contexto: 'le molesta que le escriban seguido' } }, 'suave')];
  ok(br.every(p => !/Pregúntale cómo se encuentra/.test(tonoDe(p))) && !ordenes(br).some(o => o === 'paso' || o === 'pregunta'), 'Corto y al que le molesta (Suave): sin «Pregúntale…» y sin los órdenes «paso» y «pregunta»', ordenes(br).join(' '));
  // 9 · Alta: «sin explicarle por qué le escribes ANTES DE PASAR» (el que pidió que le escribieran sí lo dice).
  const pidio = armar(M, { id: 'pi', o: { contexto: 'me pidió que le escribiera hoy' } }, 'alta').pr.systemPrompt;
  ok(/sin explicarle por qué le escribes antes de pasar|conserva la firmeza y la petición de pago/.test(seccion(pidio, SEC_TONO)) && !/por qué le escribes\.$/m.test(seccion(pidio, SEC_TONO)),
    'Alta conserva su firmeza sin contradecir el plan o «Como me pidió, le escribo…»');
  // 10 · Con día fijo (la nota, la noche), Suave no pregunta «cuándo».
  const fijo = [armar(M, { id: 'od', o: { contexto: 'el viernes paso por su zona' } }, 'suave').pr, armar(M, { id: 'no', ahora: NOCHE }, 'suave').pr];
  ok(fijo.every(p => !/y cuándo/.test(tonoDe(p)) && !/con qué abono puede y cuándo/.test(p.systemPrompt)), 'con el día de tu paso fijo (nota o noche), Suave no pide «cuándo»');
  // 11 · La firmeza de Alta rota (con una sola, salía calcada) y la revisión cita la que tocó.
  const al = todos({ id: 'al' }, 'alta');
  const firmes = new Set(al.map(p => (tonoDe(p).match(/Que se note que tiene que quedar: «([^»]+)»/) || [])[1]));
  ok(firmes.size >= 2 && !firmes.has(undefined) && al.every(p => { const f = (tonoDe(p).match(/«([^»]+)»/) || [])[1]; return p.gestor.exigir.some(x => /^Presión alta/.test(x.txt || '') && x.txt.includes(f)); }),
    `Alta: la frase de la firmeza rota (${[...firmes].join(' · ')}) y la revisión cita la que tocó`);
  // 12 · Si la entrada ya pregunta cómo está, ni «Pregúntale…» ni el orden «pregunta».
  const conPreg = todos({ id: 'pq' }, 'suave').filter(p => /Empieza así, tal cual \([^)]*\): «[^»]*¿/.test(p.systemPrompt));
  // (v481 · Sin «cómo está»: ninguna entrada lo pregunta y Suave tampoco.)
  if (P.SIN_COMO_ESTA_V481) {
    const su = todos({ id: 'pq' }, 'suave');
    ok(!conPreg.length && su.every(p => !/Pregúntale cómo se encuentra/.test(tonoDe(p)) && /No le preguntes cómo está/.test(tonoDe(p)) && p.gestor.ordenAngel !== 'pregunta'),
      `sin «cómo está» (v481): ninguna entrada lo pregunta (${conPreg.length} de ${clientes.length}) y Suave dice que no lo pregunte`);
  } else ok(conPreg.length > 0 && conPreg.every(p => !/Pregúntale cómo se encuentra/.test(tonoDe(p)) && p.gestor.ordenAngel !== 'pregunta'),
    `si la entrada ya pregunta cómo está (${conPreg.length} de ${clientes.length}), Suave no lo pregunta otra vez`);
  // «No necesito que me dé una respuesta» (s22, de Suave) no es urgencia; con Alta tampoco cuenta como firmeza.
  const prS = armar(M, { id: 's22' }, 'suave'), prA = armar(M, { id: 's22' }, 'alta');
  const grS = G.validarSalidaIA(mensaje(prS.pr, 'No necesito que me dé una respuesta larga.'), opcionesDe(prS.e, prS.pr.gestor));
  const grA = G.validarSalidaIA(mensaje(prA.pr, 'No necesito que me dé una respuesta larga.'), opcionesDe(prA.e, prA.pr.gestor));
  ok(grS.ok, '«No necesito que…» pasa con Suave (no es urgencia)', criticos(grS));
  negativa(!grA.ok && grA.criticos.some(r => /Presión alta: que se note/.test(r.detalle)), '«No necesito que…» no cuenta como la firmeza de Alta', criticos(grA));
  // El primer mensaje con orden no dice «después le das…, como en los ejemplos» (el orden va abajo).
  const conOrden = todos({ id: 'co', o: {montoPropuesto:600} }, 'media').filter(p => p.gestor.ordenAngel || p.gestor.planGestion);
  ok(conOrden.length && conOrden.every(p => /le das su cuenta \(en el orden de abajo\)/.test(p.systemPrompt) && !/después le das su cuenta/.test(p.systemPrompt)), 'con el sugerido, «El cliente» respeta el orden del plan o del caso');
}

// ── G · LA PRUEBA REAL (r3): EL LARGO, «SABER QUÉ PASÓ», LA NOTIFICACIÓN Y EL CHIP CRUDO ──
// La corrida con el modelo real (36 mensajes) encontró: Corto del largo de
// Normal (o más largo); «Saber qué pasó» casi igual con los tres chips; los
// renglones de la notificación iguales; Alta en «No sé si ya pagó» como Media
// (el chip llega encajado: se lee de la hoja cruda); el sugerido a media oración.
if (P.TONO_POR_PRESION) {
  console.log('\nG · lo que encontró la prueba real (r3)');
  const largoDe = pr => (pr.systemPrompt.match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  // El largo: Corto < Normal < Detallado con cada chip, en el prompt y en la revisión.
  const escalones = [];
  for (const tono of TONOS) {
    const prs = ['corto', 'normal', 'detallado'].map(x => armar(M, { id: 'l', o: { extension: x } }, tono).pr);
    const L = prs.map(largoDe);
    const minimos = prs.every(p => p.gestor.planGestion) ? L[1][0] === L[2][0] : L[0][0] < L[1][0] && L[1][0] < L[2][0];
    // (Los rangos se tocan —el modelo no escribe al número—, pero cada escalón empieza y acaba más arriba que el anterior.)
    if (!(L.every(l => l.length === 2) && minimos && L[0][1] < L[1][1] && L[1][1] < L[2][1])) escalones.push(tono + ' ' + JSON.stringify(L));
  }
  ok(!escalones.length, 'cada extensión permite más desarrollo; con plan, Detallado no fuerza un mínimo mayor que Normal', escalones.join(' | '));
  const prL = armar(M, { id: 'l', o: { extension: 'corto' } }, 'media');
  const [mn, mx] = largoDe(prL.pr);
  const largoMal = G.validarSalidaIA(mensaje(prL.pr, RELLENO.join(' ') + ' ' + RELLENO.join(' ')), opcionesDe(prL.e, prL.pr.gestor));
  negativa(!largoMal.ok && largoMal.criticos.some(r => /Largo: pasa de \d+ palabras/.test(r.detalle)), `Corto con Media (${mn}–${mx} palabras): un mensaje de Normal largo cae por el largo`, criticos(largoMal));
  const prN = armar(M, { id: 'l' }, 'suave');
  const cortoMal = G.validarSalidaIA(mensaje(prN.pr, '', { sinRelleno: true }), opcionesDe(prN.e, prN.pr.gestor));
  if (prN.pr.gestor.planGestion) ok(!cortoMal.criticos.some(r => /el largo:/.test(r.detalle)), 'Normal completo puede ser breve cuando el caso no aporta más hechos', criticos(cortoMal));
  else negativa(!cortoMal.ok && cortoMal.criticos.some(r => /el largo: de \d+ a \d+ palabras \(quedó más corto\)/.test(r.detalle)), 'Normal con Suave: se conserva el mínimo heredado sin planes', criticos(cortoMal));
  // «Saber qué pasó»: el ángulo y el cierre de la presión elegida.
  const dlg = Object.fromEntries(TONOS.map(t => [t, armar(M, { id: 'dlg', o: { etapa: 'dialogo' } }, t).pr]));
  ok(TONOS.every(t => P.ANGULOS_DIALOGO_POR_PRESION[t].some(a => a.id === dlg[t].gestor.angulo)) && /te conteste hoy/.test(dlg.alta.systemPrompt) && /el día de hoy|respuesta hoy/.test(dlg.alta.gestor.cierre || ''),
    `«Saber qué pasó»: cada chip con sus ángulos (${TONOS.map(t => dlg[t].gestor.angulo).join(' · ')}) y, con Alta, que conteste hoy`);
  // La notificación: la primera y la última oración y los renglones por presión.
  const doc = Object.fromEntries(TONOS.map(t => [t, armar(M, { id: 'doc', o: { etapa: 'notificacion', atraso: 45 } }, t).pr]));
  ok(/presenta un atraso de 45 días, por \$1,375\./.test(doc.suave.systemPrompt) && !/vencido y exigible/.test(doc.suave.systemPrompt)
     && /vencido y exigible/.test(doc.media.systemPrompt) && /indispensable|Requiero su respuesta/.test(doc.alta.systemPrompt) && !/indispensable|Requiero/.test(doc.media.systemPrompt)
     && !/con gusto se la aclaro|Para cualquier aclaración/.test(doc.alta.systemPrompt),
    'la notificación: Suave «presenta un atraso» sin «vencido y exigible»; Media como siempre; Alta «indispensable» o «requiero» y sin «con gusto se la aclaro»');
  // El chip crudo: con Alta en «No sé si ya pagó», el teléfono manda `tono` encajado (Media); el de la hoja cruda manda.
  const eNs = entradaCon({ etapa: 'seguimiento', tono: 'media' });
  const conCrudo = E.armarGestorConEjemplos(eNs, { ahora: TARDE, crudo: { tipo: 'cobranza', hoja: { tono: 'alta' } } });
  const sinCrudo = E.armarGestorConEjemplos(eNs, { ahora: TARDE });
  ok(conCrudo.gestor.tonoAngel === 'alta' && /No das por hecho que no ha pagado/.test(conCrudo.systemPrompt) && sinCrudo.gestor.tonoAngel === 'media',
    '«No sé si ya pagó» con Alta: el chip de la hoja cruda manda (firme sin dar por hecho que no pagó); sin crudo, el encajado');
  const eLib = { ...entradaCon({ variante: 'libre', etapa: 'dialogo', tono: 'media' }) };
  const libAlta = E.armarGestorConEjemplos(eLib, { ahora: TARDE, crudo: { tipo: 'libre', hoja: { presion: 'alta' } } });
  ok(libAlta && /te conteste hoy/.test(libAlta.systemPrompt), '«Un número libre» → «Saber qué pasó» con Alta: el chip de su hoja cruda (presion) manda');
  // La consecuencia de Alta pegada tras «;» con minúscula (como la escribía el modelo): vale, y «intereses» no cuenta como suyo.
  // (La consecuencia rota por cliente y día —un día de cada tres ninguna—: el primer cliente que la trae.)
  let prC = null, lit = '';
  for (let i = 0; i < 12 && !lit; i++) {
    prC = armar(M, { id: 'cs', o: { atraso: 30 } }, 'alta', { c: { numCliente: `01-01-09300-${String(1774740 + i * 7).padStart(7, '0')}` } });
    lit = (prC.pr.gestor.literales || []).find(x => /Mientras no se ponga/.test(x)) || '';
  }
  if (lit) {
    const pegada = mensaje(prC.pr, 'Es importante que hoy quede su abono; ' + G.literalEnMinusculaIA(lit) + '.');
    const grP = G.validarSalidaIA(pegada, opcionesDe(prC.e, prC.pr.gestor));
    ok(prC.pr.gestor.literalFlexible === true && grP.ok, 'Alta: la consecuencia pegada tras «;» con minúscula pasa (y «intereses» no se tacha)', criticos(grP));
    const mayus = mensaje(prC.pr, 'Es importante que hoy quede su abono, ' + lit.replace(/\.$/, '') + ', y paso hoy.');
    negativa(!G.validarSalidaIA(mayus, opcionesDe(prC.e, prC.pr.gestor)).ok, 'a media oración con mayúscula («…, Mientras no se ponga…, y paso») no pasa');
    negativa(!G.validarSalidaIA(pegada, opcionesDe(prC.e, { ...prC.pr.gestor, literalFlexible: false })).ok, 'sin literalFlexible (la v460), la pegada no pasaba');
  } else mal('Alta con 30 días: sin la consecuencia tal cual para probar');
  // El sugerido va primero en «Qué buscas», en su propia oración.
  const sg = armar(M, { id: 'sg', o: { montoPropuesto: 600 } }, 'media').pr.systemPrompt;
  ok(/## Qué buscas\nSu pago sugerido, en su propia oración/.test(sg) && !/si no, su pago sugerido/.test(sg), 'con el sugerido, «Qué buscas» lo pone primero y en su propia oración (no «si no, su pago sugerido»)');
}

// ── E · EL INTERRUPTOR ─────────────────────────────────────────────────
console.log('\nE · el interruptor (CONVAU_TONO=apagado) y la v460');
function matrizEn(raiz, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--matriz', raiz], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').map(l => JSON.parse(l)) };
}
{
  // (v464: con lo que vino después también apagado —el día de pago y lo que
  // arregla el código—, que la v460 no tiene; v466: y su pago, sin la zona.)
  const apa = matrizEn(RAIZ, { CONVAU_TONO: 'apagado', CONVAU_DIAPAGO: 'apagado', CONVAU_REPARAR: 'apagado', CONVAU_REQUERIDO: 'apagado' });
  if (apa.error) mal('no se pudo correr la matriz apagada: ' + apa.error);
  else {
    ok(apa.filas.length === CASOS.length * 3 && apa.filas.every(f => f.sys && !/El tono de este mensaje|tonoAngel|ordenAngel/.test(f.sys + JSON.stringify(f.gestor))),
      `apagado: ningún prompt trae el tono ni la revisión lo sabe (${apa.filas.length} casos)`);
    if (sinHistoria) console.log('  · apagado = v460 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
    else {
      try {
        // El commit de antes del tono (el que agregó TONO_POR_PRESION, menos uno; si aún no está en la historia, HEAD).
        const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '-S', 'TONO_POR_PRESION', '--', 'netlify/lib/prompt-gestor.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
        const base = agrego ? agrego + '^' : 'HEAD';
        const dir = mkdtempSync(join(tmpdir(), 'v460-'));
        execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${base}" netlify www | tar -x -C "${dir}"`]);
        const v460 = matrizEn(dir, {});
        rmSync(dir, { recursive: true, force: true });
        if (v460.error) mal('no se pudo correr la matriz en la v460: ' + v460.error);
        else {
          const dif = apa.filas.filter((f, i) => JSON.stringify(f) !== JSON.stringify(v460.filas[i])).map(f => f.id);
          const baseCorto = execFileSync('git', ['-C', RAIZ, 'rev-parse', '--short', base], { encoding: 'utf8' }).trim();
          ok(dif.length === 0 && v460.filas.length === apa.filas.length, `apagado = la v460 (${baseCorto}) byte por byte en los ${apa.filas.length} casos (system, user y revisión)`, dif.join(' '));
          // Negativas sobre la v460: lo que Angel reportó.
          const sec = f => seccion(f.sys, SEC_TONO);
          negativa(v460.filas.every(f => !sec(f)), 'la v460 no tiene «El tono de este mensaje» (A saldría rojo sobre ella)');
          const lineasDistintas = (a, b) => { const A = String(a).split('\n'), B = new Set(String(b).split('\n')); return A.filter(x => !B.has(x)).length; };
          const sm = CASOS.filter(k => k.id === 'normal').map(k => {
            const s = v460.filas.find(f => f.id === k.id + '/suave'), m = v460.filas.find(f => f.id === k.id + '/media');
            const sx = s.sys.replace(/Ejemplo \d+:\n.*\n/g, ''), mx = m.sys.replace(/Ejemplo \d+:\n.*\n/g, '');
            return lineasDistintas(sx, mx);
          })[0];
          negativa(sm <= 1, `en la v460, Suave y Media daban el mismo prompt salvo ${sm} línea (sin contar los ejemplos): el reporte de Angel`);
        }
      } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = v460'); }
    }
  }
  if (P.TONO_POR_PRESION) {
    const enc = matrizEn(RAIZ, {});
    if (enc.error) mal('no se pudo correr la matriz encendida: ' + enc.error);
    else {
      const lineasDistintas = (a, b) => { const A = String(a).replace(/Ejemplo \d+:\n.*\n/g, '').split('\n'), B = new Set(String(b).replace(/Ejemplo \d+:\n.*\n/g, '').split('\n')); return A.filter(x => !B.has(x)).length; };
      const s = enc.filas.find(f => f.id === 'normal/suave'), m = enc.filas.find(f => f.id === 'normal/media');
      const k = lineasDistintas(s.sys, m.sys);
      ok(k >= 4, `encendido: Suave y Media difieren en ${k} líneas del prompt (sin contar los ejemplos)`);
    }
  }
}

console.log(`\n${comprobaciones} comprobaciones · ${problemas} problemas`);
process.exit(problemas ? 1 : 0);

