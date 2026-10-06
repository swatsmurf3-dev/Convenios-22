// ─────────────────────────────────────────────────────────────────────
// gestor-real.mjs — el prompt del gestor (v424) con el modelo REAL, de punta
// a punta, en todos los chips de la hoja Mensaje.
//
// Arma cada caso como lo manda la hoja de Kotlin (el crudo de «Este cliente →
// Cobrar» o de «Un número libre → Cobrar»), lo pasa por el handler de
// armar-prompt.mjs en modo final —el mismo código de producción: arma, genera,
// revisa y corrige— y redirige las llamadas a Gemini al gemini-proxy de
// producción (no hay llave aquí). Las series simulan los días siguientes al
// mismo cliente con la memoria que la respuesta escribe, como la app.
//
// FUERA DEL CI a propósito: necesita red y gasta cuota (~1–3 llamadas por caso).
//
// Uso: node herramientas/gestor-real.mjs <salida.json> [--solo <texto>] [--series]
//      --solo visita        solo los casos cuyo nombre contiene «visita»
//      --series             además, 5 días seguidos a tres clientes (variedad)
// ─────────────────────────────────────────────────────────────────────
import { writeFileSync } from 'node:fs';
import { validarSalidaIA } from '../www/ia-guardrail.js';

process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'por-el-proxy';
delete process.env.CONVAU_PROMPT_V3;
// v457: los recados de aquí prueban al MODELO escribiéndolos (promptRecado); con
// el banco de recados encendido saldrían sin modelo.
process.env.CONVAU_RECADOS = 'apagado';
const { handler } = await import('../netlify/functions/armar-prompt.mjs');

const PROXY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) return fetchReal(url, init);
  const modelo = decodeURIComponent((u.match(/models\/([^:]+):/) || [])[1] || '');
  const cuerpo = { modelo, ...JSON.parse(init.body) };
  return fetchReal(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: init.signal });
};

const GESTOR = { nombre: 'Angel Ubaldo', telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey' };
const PERSONAS = [
  { nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-1774740', diaPago: 'Sábado' },
  { nombre: 'KENIA JUDITH RUVALCABA HERNANDEZ', numCliente: '01-01-09302-1774742', diaPago: 'Viernes' },
  { nombre: 'ROSA ELENA MARTINEZ PEREZ', numCliente: '01-01-09304-1774744', diaPago: 'Lunes' },
  { nombre: 'JOSE LUIS HERNANDEZ CRUZ', numCliente: '01-01-09306-1774746', diaPago: 'Jueves' },
  { nombre: 'ANA KAREN LOPEZ GARZA', numCliente: '01-01-09308-1774748', diaPago: 'Miércoles' },
  { nombre: 'JORGE ALBERTO YANEZ ESPINOZA', numCliente: '01-01-09310-1774750', diaPago: 'Martes' },
  { nombre: 'MARIA GUADALUPE TORRES SALAS', numCliente: '01-01-09312-1774752', diaPago: 'Domingo' },
  { nombre: 'JUAN CARLOS MENDOZA RIOS', numCliente: '01-01-09314-1774754', diaPago: 'Sábado' },
];
const MONTOS = [518, 685, 350, 1250, 760, 2056, 4380, 1540];

// La hoja de «Este cliente → Cobrar» como la manda Kotlin (MensajeCrudo.hoja).
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor',
  cifra: 'requerido', contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '', atraso: '', pagoSugerido: '',
  refTel: '', refNombre: '', refContexto: '' };
// Y la de «Un número libre → Cobrar».
const HOJA_LIBRE = { nombre: 'Juan Carlos Mendoza', telefono: '8341234567', detalle: '', lineas: '', monto: '', dias: '', cuenta: '', oferta: '',
  escena: 'visita', resultado: 'hoy', presion: 'media', relacion: 'deudor', solucion: 'auto', extension: 'normal' };

// Cada caso: nombre, la hoja (lo que cambia), la persona, la hora (Monterrey) y si es del número libre.
const C = (nombre, hoja, k = 0, extra = {}) => ({ nombre, hoja, k, ...extra });
const CASOS = [
  // Visita hoy
  C('visita · media', {}, 0), C('visita · media', {}, 1), C('visita · media · tarde', {}, 2, { hora: 16 }),
  C('visita · suave', { tono: 'suave' }, 3), C('visita · suave', { tono: 'suave' }, 4),
  C('visita · alta · 30 días', { tono: 'alta', atraso: '30' }, 5), C('visita · alta · 8 días', { tono: 'alta', atraso: '8' }, 6), C('visita · alta · 60 días', { tono: 'alta', atraso: '60' }, 7),
  C('visita · corto', { extension: 'corto' }, 0), C('visita · corto', { extension: 'corto' }, 2),
  C('visita · detallado', { extension: 'detallado' }, 1), C('visita · detallado', { extension: 'detallado' }, 3), C('visita · detallado · suave', { extension: 'detallado', tono: 'suave' }, 4),
  C('visita · líneas 6', { lineas: '6' }, 5),
  C('visita · sugerido', { cifra: 'sugerido', pagoSugerido: '300' }, 6), C('visita · sugerido', { cifra: 'sugerido', pagoSugerido: '450' }, 7),
  C('visita · oferta', { oferta: 'Liquida con $2,500, vigencia 24 hrs' }, 0), C('visita · oferta foto', { oferta: 'Plan Convenio: inicial $500, $150 semanales por 12 semanas, total a pagar $2,300' }, 1),
  C('visita · plan', { solucion: 'plan' }, 2), C('visita · liquidación', { solucion: 'liquidacion' }, 3), C('visita · reestructura', { solucion: 'reestructura' }, 4), C('visita · abono', { solucion: 'abono' }, 5),
  C('visita · sin cifras', { monto: false }, 6), C('visita · días sin monto', { monto: false, atraso: '120' }, 7),
  C('visita · teléfono', { telContacto: '834 160 0611' }, 0),
  C('visita · nota cualquiera', { contexto: 'cobra los viernes, trabaja en el mercado' }, 1),
  C('visita · le molesta', { contexto: 'se molesta cuando le escribo' }, 2), C('visita · le molesta · corto', { contexto: 'no le gusta que le manden mensajes', extension: 'corto' }, 3),
  C('visita · no contesta', { contexto: 'no contesto los de ayer' }, 4), C('visita · no contesta', { contexto: 'lleva 3 sin abrir' }, 5),
  C('visita · le cuesta', {}, 6, { perfil: 'batallozo' }), C('visita · le cuesta · detallado', { extension: 'detallado' }, 7, { perfil: 'batallozo' }),
  C('visita · ya pagó', { contexto: 'dice q ya pago el sabado' }, 0),
  // No sé si ya pagó (la casilla de cifras viene apagada por omisión)
  C('seguimiento', { etapa: 'seguimiento', monto: false }, 1), C('seguimiento', { etapa: 'seguimiento', monto: false }, 2), C('seguimiento · noche', { etapa: 'seguimiento', monto: false }, 3, { hora: 20 }),
  C('seguimiento · con monto', { etapa: 'seguimiento' }, 4), C('seguimiento · suave', { etapa: 'seguimiento', monto: false, tono: 'suave' }, 5),
  C('seguimiento · corto', { etapa: 'seguimiento', monto: false, extension: 'corto' }, 6), C('seguimiento · detallado', { etapa: 'seguimiento', monto: false, extension: 'detallado' }, 7),
  C('seguimiento · sugerido', { etapa: 'seguimiento', cifra: 'sugerido', pagoSugerido: '350' }, 0), C('seguimiento · oferta', { etapa: 'seguimiento', oferta: 'Liquida con $3,100' }, 1),
  C('seguimiento · no contesta', { etapa: 'seguimiento', monto: false, contexto: 'no contesta' }, 2), C('seguimiento · le molesta', { etapa: 'seguimiento', monto: false, contexto: 'se enoja si le escribo' }, 3),
  C('seguimiento · plan', { etapa: 'seguimiento', monto: false, solucion: 'plan' }, 4), C('seguimiento · teléfono', { etapa: 'seguimiento', monto: false, telContacto: '834 160 0611' }, 5),
  C('seguimiento · ya pagó', { etapa: 'seguimiento', monto: false, contexto: 'ya deposito, dice que manda el comprobante' }, 6),
  // Saber qué pasó
  C('diálogo', { etapa: 'dialogo' }, 0), C('diálogo', { etapa: 'dialogo' }, 1), C('diálogo', { etapa: 'dialogo' }, 2),
  C('diálogo · suave', { etapa: 'dialogo', tono: 'suave' }, 3), C('diálogo · corto', { etapa: 'dialogo', extension: 'corto' }, 4), C('diálogo · detallado', { etapa: 'dialogo', extension: 'detallado' }, 5),
  C('diálogo · le molesta', { etapa: 'dialogo', contexto: 'se molesta' }, 6), C('diálogo · sin cifras', { etapa: 'dialogo', monto: false }, 7),
  // Notificación formal
  C('notificación', { etapa: 'notificacion', atraso: '35' }, 0), C('notificación', { etapa: 'notificacion', atraso: '12' }, 1),
  C('notificación · alta · 50 días', { etapa: 'notificacion', tono: 'alta', atraso: '50' }, 2), C('notificación · alta · 25 días', { etapa: 'notificacion', tono: 'alta', atraso: '25' }, 3),
  C('notificación · corto', { etapa: 'notificacion', extension: 'corto' }, 4), C('notificación · detallado', { etapa: 'notificacion', extension: 'detallado', atraso: '40' }, 5),
  C('notificación · oferta', { etapa: 'notificacion', oferta: 'Liquida con $2,800' }, 6), C('notificación · plan', { etapa: 'notificacion', solucion: 'plan' }, 7),
  C('notificación · sin cifras', { etapa: 'notificacion', monto: false }, 0), C('notificación · líneas 5', { etapa: 'notificacion', lineas: '5' }, 1),
  // Recado a una referencia
  C('recado', { relacion: 'referencia', refTel: '8341112233', refNombre: 'Marisol' }, 0), C('recado', { relacion: 'referencia', refTel: '8341112233' }, 1),
  C('recado · detallado', { relacion: 'referencia', refTel: '8341112233', extension: 'detallado' }, 2),
  C('recado · no lo trata', { relacion: 'referencia', refTel: '8341112233', refContexto: 'dice que no lo conoce' }, 3),
  C('recado · quedó de avisarle', { relacion: 'referencia', refTel: '8341112233', refContexto: 'quedo de avisarle' }, 4),
  C('recado · número muerto', { relacion: 'referencia', refTel: '8341112233', refContexto: 'su numero esta fuera de servicio' }, 5),
  // Número libre
  C('libre · visita', {}, 0, { libre: { monto: '600' } }), C('libre · visita sin nada', {}, 1, { libre: {} }),
  C('libre · seguimiento', {}, 2, { libre: { escena: 'seguimiento', monto: '480', cuenta: '01-01-09320-1774760' } }),
  C('libre · diálogo', {}, 3, { libre: { escena: 'dialogo', monto: '900' } }),
  C('libre · notificación', {}, 4, { libre: { escena: 'notificacion', monto: '1500', cuenta: '01-01-09321-1774761', dias: '40' } }),
  C('libre · corto', {}, 5, { libre: { extension: 'corto', monto: '700' } }), C('libre · detallado · alta', {}, 6, { libre: { extension: 'detallado', presion: 'alta', monto: '700', dias: '30' } }),
  C('libre · referencia', {}, 7, { libre: { relacion: 'referencia', nombre: 'Juan Carlos Mendoza Rios' } }),
  C('libre · oferta', {}, 0, { libre: { oferta: 'Liquida con $1,900', monto: '800' } }),
];

const SERIES = process.argv.includes('--series');
const iSolo = process.argv.indexOf('--solo');
const SOLO = iSolo > 0 ? process.argv[iSolo + 1] : '';
const iHilos = process.argv.indexOf('--hilos');
// Una a la vez: la hora del servidor se fija cambiando Date, que es global.
const HILOS = iHilos > 0 ? Number(process.argv[iHilos + 1]) : 1;

function crudoDe(caso, { dia = 0, memoria = {} } = {}) {
  const p = PERSONAS[caso.k % PERSONAS.length];
  const hora = caso.hora || 9 + (caso.k % 3) * 2;
  // Monterrey es UTC−6 todo el año.
  const ahora = Date.parse('2026-10-01T06:10:00Z') + hora * 3600e3 + dia * 864e5;
  const gestor = { ...GESTOR, ahora };
  if (caso.libre) {
    return { v: 1, tipo: 'libre', hoja: { ...HOJA_LIBRE, ...caso.libre }, gestor, memoria };
  }
  const monto = MONTOS[caso.k % MONTOS.length];
  const cliente = { ...p, cuotaSemanal: monto, numeroPagos: 52, pagosRealizados: 9 + caso.k, tipo: '', fechaInicio: '2026-01-05',
                    // Sin calidad, la app los calcula «batallozo» (meses de atraso) y todos saldrían como «le cuesta».
                    calidadPagoManual: caso.perfil || 'buena', telefono: '834555000' + caso.k };
  const hoja = { ...HOJA, montoManual: String(monto), ...caso.hoja };
  return { v: 1, tipo: 'cobranza', cliente, clave: 'k' + caso.k, hoja, gestor, memoria, compromisos: {} };
}

async function correr(caso, opts = {}) {
  const crudo = crudoDe(caso, opts);
  const realDate = Date;
  const t0 = realDate.now();
  // La hora del servidor = la del caso (los prompts usan la hora del servidor).
  const fijo = crudo.gestor.ahora;
  globalThis.Date = class extends realDate { constructor(...a) { super(...(a.length ? a : [fijo + (realDate.now() - t0)])); } static now() { return fijo + (realDate.now() - t0); } };
  let r;
  try {
    r = JSON.parse((await handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, final: true }) })).body);
  } finally { globalThis.Date = realDate; }
  const f = r.final || {};
  return {
    caso: caso.nombre, k: caso.k, dia: opts.dia || 0, forma: r.gestor && r.gestor.forma, angulo: r.gestor && r.gestor.angulo, cierre: r.gestor && r.gestor.cierre,
    conGestor: !!r.gestor, texto: f.texto || '', primero: f.textoPrimero || '', ok: !!(f.revision && f.revision.ok),
    criticos: f.revision ? f.revision.criticos.map(x => x.id + ': ' + x.detalle) : [r.error && r.error.message || r.aviso || 'sin revisión'],
    avisos: f.revision ? f.revision.avisos.map(x => x.id + ': ' + x.detalle) : [],
    vueltas: f.seRepitio ? (f.mejoro ? 'corregido' : 'marcado') : 'limpio', ms: f.tiempos ? f.tiempos.totalMs : 0,
    // Por qué no pasó la primera vuelta (lo que el prompt tiene que enseñar mejor).
    primeraFallo: f.seRepitio && f.textoPrimero && f.opcionesRevision ? validarSalidaIA(f.textoPrimero, f.opcionesRevision).criticos.map(x => x.id + ': ' + x.detalle) : [],
    largoPrompt: (r.systemPrompt || '').length, memoriaEscrita: r.memoriaEscrita || {},
  };
}

async function enLotes(items, n, fn) {
  const out = new Array(items.length); let k = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (k < items.length) { const j = k++; out[j] = await fn(items[j], j); } }));
  return out;
}

const lista = CASOS.filter(c => !SOLO || c.nombre.includes(SOLO));
const res = await enLotes(lista, HILOS, async (c) => {
  for (let i = 0; i < 2; i++) {
    try { const x = await correr(c); if (x.texto || i) return x; } catch (e) { if (i) return { caso: c.nombre, error: String(e && e.message || e) }; }
  }
});

// Series: el mismo cliente cinco días seguidos, con la memoria que escribe cada respuesta.
const series = [];
if (SERIES) {
  for (const base of [C('serie · visita', {}, 0), C('serie · seguimiento', { etapa: 'seguimiento', monto: false }, 2), C('serie · diálogo', { etapa: 'dialogo' }, 4)]) {
    let memoria = {};
    for (let dia = 0; dia < 5; dia++) {
      const x = await correr(base, { dia, memoria });
      series.push(x);
      for (const [k, v] of Object.entries(x.memoriaEscrita || {})) { if (v == null) delete memoria[k]; else memoria[k] = v; }
      // Lo que la app agrega al enviar: el turno del gestor en el historial.
      const kh = 'iaHistorial:tel:' + ('834555000' + base.k).slice(-10);
      const turnos = memoria[kh] ? JSON.parse(memoria[kh]) : [];
      turnos.push({ quien: 'gestor', texto: x.texto, fecha: crudoDe(base, { dia }).gestor.ahora });
      memoria[kh] = JSON.stringify(turnos);
    }
  }
}

const todos = [...res, ...series].filter(Boolean);
for (const x of todos) { delete x.memoriaEscrita; }
const salida = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'gestor-real.json';
writeFileSync(salida, JSON.stringify({ generado: new Date().toISOString(), casos: todos }, null, 2));
const limpios = todos.filter(x => x.vueltas === 'limpio' && x.ok).length;
const corregidos = todos.filter(x => x.vueltas === 'corregido').length;
const marcados = todos.filter(x => !x.ok).length;
const ms = todos.map(x => x.ms || 0).sort((a, b) => a - b);
for (const x of todos) {
  console.log(`\n── ${x.caso} (k${x.k}${x.dia ? ' d' + x.dia : ''}) · ${x.forma}:${x.angulo} · ${x.vueltas} · ${x.ms} ms`);
  console.log(x.texto);
  if (x.primeraFallo && x.primeraFallo.length) console.log('  ↺ primera: ' + x.primeraFallo.join(' | ') + '\n    «' + x.primero + '»');
  if (!x.ok) console.log('  ⛔ ' + x.criticos.join(' | '));
  if (x.avisos.length) console.log('  ⚠️ ' + x.avisos.join(' | '));
}
console.log(`\n════ ${todos.length} mensajes · limpios ${limpios} · corregidos ${corregidos} · marcados ${marcados} · mediana ${ms[Math.floor(ms.length / 2)]} ms · máx ${ms[ms.length - 1]} ms ════`);
