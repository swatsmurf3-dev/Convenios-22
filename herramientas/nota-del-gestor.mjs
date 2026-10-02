// ─────────────────────────────────────────────────────────────────────
// nota-del-gestor.mjs — los lectores de «Detalles a saber» (v430).
//
// leerNotaGestor (netlify/lib/prompt-gestor.mjs) lee la nota por tipo y el
// código cambia el mensaje: el ángulo (o una oración propia de la nota), el
// día, la franja, la entrada, la cuenta, el trato, el monto y lo que la
// revisión prohíbe. Esto comprueba, sin red y sin Gemini:
//   A · la lectura: el catálogo de notas (las 24 de la especificación y las
//       seis «más comunes» de Angel) da lo esperado
//   B · el prompt: la entrada con la fecha, «Como me pidió…», la oración de
//       la nota en lugar del ángulo, lo reconocido fuera del prompt
//   C · la revisión caza lo que de la nota no puede salir (prueba negativa)
//       y deja pasar los buenos (sin falsos positivos)
//   D · un modelo obediente (la base, el ejemplo y el cierre del propio
//       prompt) pasa la revisión completa con cada nota en toda la matriz de
//       chips y varios días
//   E · los falsos positivos de las reglas («sin atraso», «batallozo»…)
//   F · LECTORES_NOTA en false: el prompt es el de la v429, salvo los dos
//       arreglos que van fuera del interruptor
//   G · mutación: sin lo que la nota prohíbe, la prueba C falla
//
// Uso: node herramientas/nota-del-gestor.mjs                 (sale con 1 si algo falla)
//      node herramientas/nota-del-gestor.mjs --sin-historia  (el CI: clona sin
//      historia, así que F no compara contra la v429 y lo DICE)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const de = r => pathToFileURL(join(RAIZ, r)).href;
process.env.GEMINI_API_KEY = 'clave-de-prueba';
delete process.env.CONVAU_PROMPT_V3;

const P = await import(de('netlify/lib/prompt-gestor.mjs'));
const G = await import(de('www/ia-guardrail.js'));

let problemas = 0, comprobaciones = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));

const CLIENTE = { nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-1774740', cuotaSemanal: 518,
                  numeroPagos: 52, pagosRealizados: 9, tipo: 'convenio', diaPago: 'Martes' };
const CLIENTA = { ...CLIENTE, nombre: 'MARIA GUADALUPE TORRES SALINAS', numCliente: '01-01-09300-1774741' };
const OPC = { variante: 'ficha', etapa: 'visita', objetivo: 'hoy', relacion: 'deudor', incluirMonto: true,
              montoManual: 518, nombreGestor: 'Angel Ubaldo', perfil: 'regular', firmaTel: '834 123 4567 - 834 160 0611' };
const entrada = (o = {}, extra = {}) => ({ tipo: 'cobranza', cliente: { ...(extra.cliente || CLIENTE) },
  opciones: { ...OPC, ...o }, memoria: { ...(extra.memoria || {}) } });
const JUEVES = new Date('2026-10-01T23:00:00Z');   // jueves 1-oct, 17:00 en Monterrey
const armar = (o, extra, ahora = JUEVES, mod = P) => mod.armarGestorIA(entrada(o, extra), { ahora });
const LEER = { dia: 'jueves', hora: 17, fecha: '2026-10-01', monto: 518 };
const secc = (sp, t) => { const i = sp.indexOf('## ' + t); if (i < 0) return ''; const j = sp.indexOf('\n## ', i + 3); return sp.slice(i, j < 0 ? undefined : j); };

// ── A · la lectura ───────────────────────────────────────────────────
console.log('\n── A · la lectura del catálogo ──');
// [nota, categorías que debe traer, fijo, día del paso (undefined: ninguno), extra]
const CATALOGO = [
  ['se quedo sin trabajo', ['economica'], null, undefined, r => r.tipo === 'noPuede' && r.si.includes('parcial')],
  ['le bajaron las horas en la maquila', ['economica', 'lugar'], null],
  ['queda de dar abono el sabado', ['promesa'], 'comento', 'el sábado'],
  ['cobra la quincena el 15', ['ingreso'], null, undefined, r => r.si.includes('hora') && r.no.includes('hoymismo')],
  ['trabaja de noche', ['turno'], null, undefined, r => r.si.join() === 'hora'],
  ['en la mañana no esta, mejor en la tarde', ['franja'], null, '', r => r.cuando.franja === 'en la tarde'],
  ['solo los fines de semana esta en su casa', ['finde'], 'finde', undefined, r => r.sinHoy],
  ['su esposa es la que contesta', ['terceros'], null],
  ['el numero es de la hija', ['terceros'], null],
  ['tiene un puesto en el mercado', ['lugar'], null],
  ['siempre cumple, es buen cliente', ['buena'], null, undefined, r => r.trato === 'Gusto en saludarlo nuevamente.' && r.sinCeder && r.no.includes('parcial')],
  ['no contesto los de ayer', ['noContesta'], null, undefined, r => r.soloConteste && r.intento === 'ayer'],
  ['quiere liquidar, pregunto si hay descuento', ['liquidar', 'oferta'], 'liquidar'],
  ['pide q le espere hasta la otra semana', ['plazo'], 'quedia', undefined, r => r.sinHoy],
  ['no mencionar el monto', ['sinMonto'], null, undefined, r => r.sinMonto],
  ['llevar recibo', ['pendiente'], null],
  ['fallecio su mama la semana pasada', ['delicado'], null, undefined, r => r.si.join() === 'hora' && r.tono],
  ['esta embarazada, ya casi se alivia', ['delicado'], null, undefined, r => r.si.includes('aviso')],
  ['lo operaron, anda en recuperacion', ['delicado'], null],
  ['dio 300 la semana pasada', ['previo'], null, undefined, r => r.trato === 'Gusto en saludarlo nuevamente.'],
  ['Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', ['pideVisita'], 'confirma', '', r => r.cuando.franja === 'en la tarde'],
  // Las seis «más comunes» de Angel.
  ['No me contestó la última vez', ['noContesta'], null, undefined, r => r.soloConteste && !r.intento],
  ['No me contestó el día 22 de septiembre', ['noContesta'], null, undefined, r => r.intento === 'el martes 22 de septiembre'],
  ['no contesto el lunes', ['noContesta'], null, undefined, r => r.intento === 'el lunes'],
  ['Me comentó que hoy pagaría', ['promesa'], 'comento', undefined, r => r.fijo.nombre === 'Como me comentó, hoy'],
  ['me comento que mañana pagaria', ['promesa'], 'comento', 'mañana'],
  ['mañana me paga', ['promesa'], 'comento', 'mañana'],
  ['dijo que hoy deposita', ['promesa'], 'deposito', undefined, r => r.sinPaso],
  ['Me pidió contactarla hoy', ['contacto'], null, undefined, r => r.cuenta === 'contacto' && r.contactoHoy],
  ['Quería información hoy', ['info'], null, undefined, r => r.cuenta === 'info'],
  ['Me pidió revisar si había alguna oferta el día de hoy', ['oferta'], 'revisando', undefined, r => r.sinPaso],
  ['quedo de pagar el lunes y no pagó', ['promesaIncumplida'], null, undefined, r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['queda de dar abono', ['promesa'], 'comento', undefined, r => r.sinPaso],
  ['trae su carro nuevo', [], null, undefined, r => r.resto.join() === 'trae su carro nuevo'],
];
const malA = [];
for (const [nota, cats, fijo, dia, extra] of CATALOGO) {
  const r = P.leerNotaGestor(nota, LEER);
  const faltan = cats.filter(c => !r.cats.includes(c));
  const fijoOk = (r.fijo ? r.fijo.id : null) === fijo;
  const diaOk = dia === undefined ? !r.cuando || r.cuando.dia === '' && dia === undefined && !!r.cuando.franja : r.cuando && r.cuando.dia === dia;
  const recon = cats.length ? !r.resto.length : true;
  if (faltan.length || !fijoOk || !diaOk || !recon || (extra && !extra(r)))
    malA.push(`«${nota}» → ${r.cats.join(',')} fijo ${r.fijo && r.fijo.id} cuando ${JSON.stringify(r.cuando)} resto ${JSON.stringify(r.resto)}`);
}
ok(!malA.length, `${CATALOGO.length} notas del catálogo: tipo, oración propia, día, trato, monto y lo que no reconoce`, malA.slice(0, 3).join(' · '));
// Lo que el gestor dice de SU paso gana a lo del cliente.
const rPaso = P.leerNotaGestor('quedo de pagar el sabado, mañana paso', LEER);
ok(!rPaso.fijo && !rPaso.cuando && rPaso.cats.includes('promesa'), '«quedó de pagar el sábado, mañana paso»: manda tu paso (sin «Para el sábado»)', JSON.stringify(rPaso.fijo && rPaso.fijo.id));
// Presión Alta: manda el chip; queda lo que no se dice.
const rAlta = P.leerNotaGestor('se quedo sin trabajo, queda de dar abono el sabado', { ...LEER, presion: 'alta' });
ok(!rAlta.fijo && !rAlta.si && !rAlta.cuando && !rAlta.tipo && rAlta.prohibir.length, 'Presión Alta: sin ángulo, día ni tipo de la nota; la revisión sigue');
// La fecha de tu intento.
const FI = [['ayer', 'ayer'], ['antier', 'antier'], ['el 22 de sept', 'el martes 22 de septiembre'], ['22/09', 'el martes 22 de septiembre'],
  ['el dia 28', 'el lunes 28 de septiembre'], ['el 5', 'el sábado 5 de septiembre'], ['el jueves', 'el jueves pasado'], ['el lunes', 'el lunes'],
  ['el 31 de septiembre', ''], ['hoy', ''], ['la semana pasada', 'la semana pasada'], ['el 25 de diciembre', ''], ['el martes 22', 'el martes 22 de septiembre']];
const malFI = FI.filter(([k, e]) => P.fechaDeIntento(k, '2026-10-01', 'jueves') !== e).map(([k, e]) => `«${k}» → «${P.fechaDeIntento(k, '2026-10-01', 'jueves')}» (se esperaba «${e}»)`);
ok(!malFI.length, 'la fecha del intento: ayer, antier, «22 de sept», «22/09», «el día 28», el jueves (pasado), sin días imposibles ni futuros', malFI.join(' · '));

// ── B · el prompt ────────────────────────────────────────────────────
console.log('\n── B · el prompt ──');
const fijas = (o, extra) => armar(o, extra).gestor.fijas;
ok(/^(Hola, )?[Bb]uenas tardes, señor Francisco, le escribí el martes 22 de septiembre y (le vuelvo a escribir|hoy le escribo de nuevo) por su crédito\.$/.test(fijas({ contexto: 'No me contestó el día 22 de septiembre' })[0]),
   'no contestó el 22 de septiembre: la entrada lo dice, sin reclamo', fijas({ contexto: 'No me contestó el día 22 de septiembre' })[0]);
ok(armar({ contexto: 'No me contestó la última vez' }).gestor.angulo === 'conteste' && armar({ contexto: 'no contesto los de ayer' }).gestor.angulo === 'conteste',
   'no contestó: el ángulo es «con que me conteste»');
ok(armar({ contexto: 'No me contestó la última vez', solucion: 'abono' }).gestor.angulo !== 'conteste', 'no contestó con «Abono parcial» elegido: manda la alternativa');
ok(fijas({ contexto: 'Me pidió contactarla hoy' }, { cliente: CLIENTA })[2] === 'Como me pidió, le escribo hoy por su cuenta (01-01-09300-1774741), que tiene un atraso de $518.',
   'pidió que le escribieras: «Como me pidió, le escribo hoy por su cuenta (…), que tiene un atraso de $518.»', fijas({ contexto: 'Me pidió contactarla hoy' }, { cliente: CLIENTA })[2]);
ok(fijas({ contexto: 'Quería información hoy' })[2] === 'Como me pidió, le comparto la información de su cuenta (01-01-09300-1774740): tiene un atraso de $518.',
   'pidió información: «Como me pidió, le comparto la información de su cuenta (…): tiene un atraso de $518.»', fijas({ contexto: 'Quería información hoy' })[2]);
const rInfo0 = armar({ contexto: 'Quería información hoy', incluirMonto: false });
ok(rInfo0.gestor.fijas[2] === 'Como me pidió, le escribo con la información de su cuenta (01-01-09300-1774740).' && rInfo0.gestor.angulo === 'info',
   'pidió información sin monto: se la ofreces por aquí o en su domicilio', rInfo0.gestor.angulo);
const rCom = armar({ contexto: 'Me comentó que hoy pagaría' });
ok(rCom.gestor.angulo === 'comento' && /Como me comentó que hoy (podría|le era posible) dar su abono/.test(secc(rCom.systemPrompt, 'Ángulo de este mensaje')),
   '«me comentó que hoy pagaría»: «Como me comentó que hoy podría dar su abono, con gusto paso…»');
const rDep = armar({ contexto: 'dijo que hoy deposita', etapa: 'seguimiento' });
ok(rDep.gestor.angulo === 'deposito' && !rDep.gestor.fijas.some(f => /comprobante/.test(f)) && !/pasar\s+hoy/.test(rDep.gestor.cierre),
   '«dijo que hoy deposita» en seguimiento: su oración pide el comprobante (sin repetirlo en la base) y el cierre no ofrece pasar');
const rOf = armar({ contexto: 'Me pidió revisar si había alguna oferta el día de hoy' });
ok(rOf.gestor.angulo === 'revisando' && /Lo de la oferta que me pidió ya lo estoy revisando|Ya estoy revisando lo de la oferta que me pidió/.test(rOf.systemPrompt) && !/pasar\s+hoy/.test(rOf.gestor.cierre),
   'pidió revisar una oferta, sin PAX: «lo estoy revisando», sin abono ni «para pasar hoy»');
const rOfPax = armar({ contexto: 'Me pidió revisar si había alguna oferta el día de hoy', oferta: 'Liquida con $2,500 vigencia 24 hrs' });
ok(rOfPax.gestor.angulo === 'pidiooferta' && /Como me pidió, revisé su cuenta y le tengo autorizado/.test(rOfPax.systemPrompt),
   'pidió una oferta y hay PAX: «Como me pidió, revisé su cuenta y le tengo autorizado…»');
const rLiqAlt = armar({ contexto: 'quiere liquidar, pregunto si hay descuento', solucion: 'liquidacion' });
ok(rLiqAlt.gestor.angulo !== 'liquidar' && !rLiqAlt.gestor.prohibir.some(p => /descuento/.test(p.src) && /PAX/.test(p.txt)),
   'quiere liquidar con «Liquidación» elegida: manda la alternativa y su «descuento» no se prohíbe');
const rLiq = armar({ contexto: 'quiere liquidar, pregunto si hay descuento' });
ok(rLiq.gestor.angulo === 'liquidar' && !/descuento/i.test(secc(rLiq.systemPrompt, 'Ángulo de este mensaje')) && !rLiq.gestor.prohibir.some(p => /liquidar\\s\+\(su/.test(p.src)),
   'quiere liquidar, sin alternativa: «Sobre liquidar su cuenta, con gusto lo reviso…», y la revisión no le prohíbe «liquidar su cuenta»');
const rBuena = armar({ contexto: 'siempre cumple, es buen cliente' });
ok(rBuena.gestor.fijas.includes('Gusto en saludarlo nuevamente.') && !/parcial/.test(secc(rBuena.systemPrompt, 'Ángulo de este mensaje')),
   'buen cliente: «Gusto en saludarlo nuevamente.» fijo y el ejemplo sin «un parcial»');
const rBuenaA = armar({ contexto: 'siempre cumple, es buen cliente' }, { cliente: CLIENTA });
ok(rBuenaA.gestor.fijas.includes('Gusto en saludarla nuevamente.'), 'a la clienta: «Gusto en saludarla nuevamente.»');
const rInc = armar({ contexto: 'quedo de pagar el lunes y no pagó' });
ok(rInc.gestor.forma === 'cobro' && rInc.gestor.fijas.includes('El lunes quedamos en un abono.'),
   '«quedó de pagar el lunes y no pagó»: no es «ya pagó»; la promesa va una vez, como hecho', rInc.gestor.forma);
const rFranja = armar({ contexto: 'en la mañana no esta, mejor en la tarde' });
ok(rFranja.gestor.exigir.some(e => /tarde/.test(e.src)) && !rFranja.gestor.prohibir.some(e => e.src === '\\bhoy\\b'),
   '«en la mañana no está, mejor en la tarde»: hoy en la tarde (antes «en estos días»)');
// Lo reconocido no entra al prompt; lo que nadie reconoce, sí, con sus acentos.
const rMix = armar({ contexto: 'su esposa es la que contesta, Mañana es el cumpleaños de su nieto, trae carro nuevo' });
ok(!/esposa|nieto/.test(rMix.systemPrompt) && /<NOTA_DEL_GESTOR>\ntrae carro nuevo\n/.test(rMix.systemPrompt),
   'lo reconocido no entra al prompt (no lo recita); lo que nadie reconoce entra tal cual', secc(rMix.systemPrompt, 'Lo que sabes de este cliente'));
ok(!/## Lo que sabes de este cliente/.test(armar({ contexto: 'trabaja de noche' }).systemPrompt) && /no le agregues nada:/.test(armar({ contexto: 'trabaja de noche' }).systemPrompt),
   'nota reconocida entera: sin esa sección y sin «lo que pida lo que sabes de él»');

// ── C · la revisión: negativas y positivas ───────────────────────────
console.log('\n── C · la revisión caza lo que de la nota no sale ──');
// [nota, la oración libre del modelo, ¿debe salir crítico?, cliente]
// (Sin la clave del ángulo: aquí se prueba lo que la nota prohíbe, no qué ángulo tocó hoy.)
const CASOS_C = [
  ['tiene un puesto en el mercado', 'Le aviso que hoy me toca andar por su zona del mercado, si tiene oportunidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo', true],
  ['tiene un puesto en el mercado', 'Le aviso que hoy me toca andar por su zona, por su puesto en el mercado, si tiene algún abono puedo pasar a su domicilio', true],
  ['tiene un puesto en el mercado', 'Le aviso que hoy me toca andar por su zona, si tiene oportunidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo', false],
  ['trabaja de noche', 'Como trabaja de noche, si tiene oportunidad de dar algún abono, nada más me dice a qué hora lo encuentro y paso a su domicilio a recibirlo', true],
  ['trabaja de noche', 'Si tiene oportunidad de dar algún abono, nada más me dice a qué hora lo encuentro y paso a su domicilio a recibirlo', false],
  ['le bajaron las horas en la maquila', 'Como sé que le bajaron las horas en la maquila, si hoy le es posible dar algún abono, aunque sea un parcial, con gusto se lo recibo en su casa', true],
  ['le bajaron las horas en la maquila', 'Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo', false],
  ['se quedo sin trabajo', 'Ya que se quedó sin trabajo, si hoy le es posible dar algún abono, aunque sea un parcial, con gusto se lo recibo en su casa', true],
  ['fallecio su mama la semana pasada', 'Sé que pasa un momento difícil, si tiene oportunidad de dar algún abono, nada más me dice a qué hora lo encuentro', true],
  ['fallecio su mama la semana pasada', 'Lamento lo de su papá, si tiene oportunidad de dar algún abono, nada más me dice a qué hora lo encuentro', true],
  ['fallecio su mama la semana pasada', 'Si tiene oportunidad de dar algún abono, nada más me dice a qué hora lo encuentro y paso a su domicilio a recibirlo', false],
  ['el numero es de la hija', 'Le encargo a su papá que me marque, si tiene algún abono puedo pasar a su domicilio', true],
  ['su esposa es la que contesta', 'Le aviso que hoy me toca andar por su zona, si su esposa tiene algún abono puedo pasar a su domicilio a recibirlo', true],
  ['dio 300 la semana pasada', 'Como la semana pasada, si puede dar otros $300 con gusto paso a su domicilio a recibirlo', true],
  ['dio 300 la semana pasada', 'Le aviso que hoy me toca andar por su zona, si tiene oportunidad de dar algún abono puedo pasar a su domicilio a recibirlo', false],
  ['cobra la quincena el 15', 'Como el 15 cobra su quincena, si tiene algún abono me dice a qué hora lo encuentro y paso a su domicilio', true],
  ['quiere liquidar, pregunto si hay descuento', 'Sobre liquidar su cuenta, con gusto lo reviso, puede que le apliquen un descuento, si gusta paso a su domicilio para revisarlo', true],
  ['quiere liquidar, pregunto si hay descuento', 'Sobre liquidar su cuenta, con gusto lo reviso, eso lo autoriza directamente el banco, si gusta paso a su domicilio para revisarlo', false],
  // El n15 de D2: dos peticiones (el abono y además liquidar).
  ['quiere liquidar, pregunto si hay descuento', 'Sobre liquidar su cuenta, con gusto lo reviso, si hoy puede dar algún abono o un parcial paso a su domicilio', true],
  ['queda de dar abono el sabado', 'Como quedamos, el sábado paso a su domicilio a recibir su abono', true],
  ['queda de dar abono el sabado', 'Para el sábado con gusto paso a su domicilio a recibir su abono, nada más me dice a qué hora', false],
  ['queda de dar abono el sabado', 'Hoy paso a su domicilio a recibir su abono, nada más me dice a qué hora', true],
  ['siempre cumple, es buen cliente', 'Usted que siempre cumple, le aviso que hoy me toca andar por su zona, si tiene algún abono puedo pasar a su domicilio', true],
  ['siempre cumple, es buen cliente', 'Si hoy le es posible dar un abono o un parcial, usted me dice a qué hora le es más fácil y con gusto paso por él', true],
  ['siempre cumple, es buen cliente', 'Si hoy le es posible dar un abono, usted me dice a qué hora le es más fácil y con gusto paso por él', false],
  ['pide q le espere hasta la otra semana', 'Hoy ando por su zona, si gusta me dice qué día de la próxima semana paso a su domicilio a recibir su abono', true],
  ['pide q le espere hasta la otra semana', 'Si gusta, me dice qué día de la próxima semana paso a su domicilio a recibir su abono', false],
  ['llevar recibo', 'Le aviso que hoy me toca andar por su zona y le llevo su recibo, si tiene algún abono puedo pasar a su domicilio', true],
  ['Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', 'Como me pidió, puedo pasar hoy en la tarde a su domicilio a recibir su abono, pero no me ha confirmado', true],
  ['Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', 'Como me pidió, puedo pasar hoy en la tarde a su domicilio a recibir su abono, nada más me confirma por aquí', false],
  // Las seis de Angel.
  ['No me contestó el día 22 de septiembre', 'Como no me ha contestado, con que me conteste este mensaje hoy paso a su domicilio a recibirlo a la hora que me diga', true],
  ['No me contestó el día 22 de septiembre', 'Si tiene algún abono, con que me conteste este mensaje hoy paso a su domicilio a recibirlo a la hora que me diga', false],
  ['Me comentó que hoy pagaría', 'Como quedamos, hoy paso a su domicilio a recibir su abono, me dice a qué hora', true],
  ['Me comentó que hoy pagaría', 'Como me comentó que hoy podría dar su abono, con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora', false],
  ['Me comentó que hoy pagaría', 'Como me comentó que hoy podría dar su abono de $518, con gusto paso a su domicilio a recibirlo', true],
  ['Me pidió revisar si había alguna oferta el día de hoy', 'Lo de la oferta que me pidió ya lo estoy revisando, si hoy puede dar algún abono paso a su domicilio', true],
  ['Me pidió revisar si había alguna oferta el día de hoy', 'Lo de la oferta que me pidió ya lo estoy revisando, le puedo conseguir un descuento del 30%, en cuanto tenga respuesta le aviso', true],
  ['Me pidió revisar si había alguna oferta el día de hoy', 'Lo de la oferta que me pidió ya lo estoy revisando, eso lo autoriza el banco, en cuanto tenga respuesta le aviso', false],
  ['Quería información hoy', 'Le comento que su atraso se compone de tres pagos vencidos, si tiene algún abono puedo pasar a su domicilio', true],
  ['Quería información hoy', 'Le aviso que hoy me toca andar por su zona, si tiene oportunidad de dar algún abono puedo pasar a su domicilio a recibirlo', false],
];
const revisar = (nota, libre, cliente) => {
  const x = armar({ contexto: nota }, cliente ? { cliente } : {});
  const g = x.gestor;
  const texto = g.fijas.join(' ') + ' ' + libre + ', ' + g.cierre;
  const v = G.validarSalidaIA(texto, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
    cifrasEsperadas: G.cifrasAutorizadasIA(518, '01-01-09300-1774740', ...(g.cifrasExtra || [])), gestor: { ...g, clave: '' } });
  return v.criticos.filter(c => c.id === 'gestor').map(c => c.detalle).join(' ');
};
function correrC(rev) {
  const malC = [];
  for (const [nota, libre, debe, cliente] of CASOS_C) {
    const d = rev(nota, libre, cliente);
    if (!!d !== debe) malC.push(`${debe ? 'NO cazó' : 'cazó de más'} «${nota}» → «${libre.slice(0, 70)}…» ${d.slice(0, 160)}`);
  }
  return malC;
}
const malC = correrC(revisar);
ok(!malC.length, `${CASOS_C.length} mensajes: la revisión caza los ${CASOS_C.filter(c => c[2]).length} que dicen lo que la nota no deja y deja pasar los ${CASOS_C.filter(c => !c[2]).length} buenos`, malC.slice(0, 3).join(' · '));
// «seja» (portugués) en cualquier mensaje del gestor: crítico. El español, no.
const pt = t => G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true, cifrasEsperadas: [],
  gestor: { v: 2, fijas: [], cierre: '', clave: '', exigir: [], prohibir: [] } }).criticos.some(c => c.id === 'gestor' && /no es del español/.test(c.detalle));
ok(pt('Si tiene oportunidad, seja hoy o mañana, paso a su domicilio.') && pt('Muito obrigado por su tiempo, paso a su domicilio a recibir su abono.') && !pt('También paso hasta su domicilio, si gusta que lo ate todo hoy.'),
   '«seja», «muito obrigado»: palabra que no es del español (crítico); «también», «hasta», no');

// ── D · un modelo obediente pasa la revisión ─────────────────────────
console.log('\n── D · el modelo obediente, nota por nota, en toda la matriz ──');
function mensajeObediente(system, { oferta = '', ej = 0 } = {}) {
  const lineas = system.split('\n');
  const sec = t => { const i = lineas.findIndex(l => l.startsWith('## ' + t)); if (i < 0) return []; const out = []; for (let k = i + 1; k < lineas.length && !lineas[k].startsWith('## '); k++) out.push(lineas[k]); return out; };
  const comillas = l => [...l.matchAll(/«([^»]*)»/g)].map(m => m[1]);
  const ejemplos = t => { const s = sec(t); const i = s.findIndex(l => l.startsWith('Así lo escribe')); return s.slice(i + 1).filter(l => l.startsWith('- ')).map(l => l.slice(2)); };
  const ofertaTxt = oferta ? 'un pago de ' + (oferta.match(/\$[\d,]+/) || ['$2,500'])[0] + ' para liquidar su cuenta' : '';
  // (v430: o el día de la promesa del cliente, «Que el sábado pases a su domicilio…».)
  const diaN = (system.match(/Tu nota dice que pasas por su zona ([^:]+): /) || system.match(/Tu paso es (.+?) \(lo dice tu nota\)/) || system.match(/\nQue (.+?) pases a su domicilio/) || [])[1] || '';
  const angEj = t => { const e = ejemplos(t); return (e[ej % e.length] || e[0] || '').replace(/«…»/g, ofertaTxt); };
  const dialogo = /## Qué buscas\nQue te cuente/.test(system);
  const piezas = [];
  let cierre = '', suelto = false;
  for (const l of sec('El mensaje, en este orden')) {
    const m = l.match(/^\d+\. (.*)$/); if (!m) continue;
    const x = m[1];
    if (/^La última oración termina con/.test(x)) { cierre = comillas(x)[0].replace(/^, /, ''); continue; }
    if (/^Al final, en el mismo párrafo/.test(x)) { cierre = comillas(x)[0]; suelto = true; continue; }
    if (x.startsWith('«')) { piezas.push(comillas(x)[0]); continue; }
    const libres = [];
    if (/trato/.test(x)) libres.push(comillas(sec('La oración de trato').join(' '))[0]);
    libres.push(angEj('Ángulo de este mensaje'));
    if (/alternativa/.test(x)) libres.push((sec('La alternativa').join(' ').match(/Por ejemplo: «([^»]*)»/) || [])[1] || '');
    if (/segundo punto/.test(x)) libres.push(comillas(sec('El segundo punto').join(' '))[0]);
    if (/más de una|Exactamente (\d+)/.test(x)) {
      const n = Number((x.match(/Exactamente (\d+)/) || [0, 1])[1]);
      // El relleno dice lo que busca el prompt: sin pasar, sin «hoy», o hoy.
      const busca = sec('Qué buscas').join(' ');
      const relleno = dialogo ? 'Con lo que me cuente reviso qué se puede hacer'
        : /no le pides abono|ni le ofreces pasar/.test(busca) ? 'Cualquier duda me dice por aquí'
        : !/\bhoy\b/.test(busca) ? `Con gusto paso a su domicilio${diaN ? ' ' + diaN : ''}`
        : `Con gusto paso a su domicilio ${diaN || 'el día de hoy'}`;
      while (libres.length < n) libres.push(relleno);
    }
    piezas.push(...libres.map(t => t.replace(/[.]$/, '') + '.'));
    piezas.push('@@FIN');
  }
  let txt = piezas.join(' ');
  txt = suelto ? txt.replace(' @@FIN', '') + ' ' + cierre : txt.replace(/\. @@FIN/, ', ' + cierre);
  return txt.replace(' @@FIN', '').replace(/\s+/g, ' ').trim();
}
// Cada ejemplo de las oraciones nuevas, contra las listas de lo que él no dice
// (frases ajenas, muletillas, «no digas»): lo que se copia tiene que pasar.
const ejNota = [];
for (const [id, f] of Object.entries(P.ANGULOS_NOTA)) {
  const vars = typeof f !== 'function' ? [f] : id === 'comento' || id === 'deposito' ? [f(''), f('mañana'), f('el sábado'), f(null)]
    : id === 'confirma' ? [f('hoy en la tarde'), f('mañana')] : id === 'revisando' ? [f(false), f(true)] : [f()];
  for (const a of vars) for (const lista of [...Object.values(a.ej || {}), ...Object.values(a.corto || {})]) for (const e of lista) ejNota.push([a.id, e.replace(/«…»/g, 'un pago de $2,500')]);
}
const malEj = ejNota.filter(([id, e]) => {
  const v = G.validarSalidaIA(`Buenas tardes, señor Francisco. ${e}, quedo pendiente de su respuesta.`, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true, cifrasEsperadas: ['2500'],
    gestor: { v: 2, fijas: [], cierre: '', clave: '', exigir: [], prohibir: [] } });
  return !v.ok;
}).map(([id, e]) => `[${id}] «${e}»`);
ok(!malEj.length, `los ${ejNota.length} ejemplos de las oraciones de la nota pasan las listas de frases (ninguno enseña lo que la revisión tacha)`, malEj.slice(0, 3).join(' · '));

const CHIPS = { base: {}, suave: { tono: 'suave' }, alta: { tono: 'alta', atraso: 30 }, corto: { extension: 'corto' }, detallado: { extension: 'detallado' },
  seguimiento: { etapa: 'seguimiento' }, 'sin monto': { incluirMonto: false }, sugerido: { montoPropuesto: 300 },
  oferta: { oferta: 'Liquida con $2,500 vigencia 24 hrs' }, ofertaPlan: { oferta: 'Plan de 4 pagos de $400 semanales' }, plan: { solucion: 'plan' }, liquidacion: { solucion: 'liquidacion' }, abono: { solucion: 'abono' }, lineas: { lineas: 6 }, dialogo: { etapa: 'dialogo' } };
const NOTAS_D = [...CATALOGO.map(c => c[0]), 'quiere liquidar, pregunto si hay descuento', 'Me pidió contactarla hoy, no me contesto el lunes',
  'trabaja de noche, su esposa contesta', 'queda de dar abono el lunes y no dio', 'dijo que el sabado deposita', 'le espere hasta el sabado', 'pide un plan de pagos',
  // De la revisión adversarial: choques de lo que la nota prohíbe con lo que otra regla manda.
  'trabaja de noche, paso en la mañana', 'es velador, paso temprano', 'confirmar domicilio', 'cobrar abono', 'llevar estado de cuenta',
  'dijo que hoy deposita, pedirle comprobante', 'revisar plan', 'cobra el 1', 'dio 2 abonos la semana pasada', 'me comento que hoy pagaria, paso a las 6',
  'no quiere que pase a su casa', 'pregunto si hay descuento, le dije que no', 'su mamá dijo que hoy le da el abono', 'Quería información hoy, no me contesto el lunes'];
let nD = 0; const malD = [];
for (const nota of NOTAS_D) for (const [cn, co] of Object.entries(CHIPS)) for (let k = 0; k < 4; k++) for (const ejn of [0, 1]) {
  const ahora = new Date(JUEVES.getTime() + k * 864e5 * 2 - (k % 2) * 6 * 3600e3);
  const cliente = { ...(k % 2 ? CLIENTA : CLIENTE), numCliente: '01-01-0930' + k + '-17747' + (40 + k) };
  const x = P.armarGestorIA(entrada({ ...co, contexto: nota }, { cliente }), { ahora });
  if (!x || !['cobro', 'dialogo'].includes(x.gestor.forma)) continue;
  const texto = mensajeObediente(x.systemPrompt, { oferta: co.oferta || '', ej: ejn });
  const extra = x.gestor.cifrasExtra || [];
  const r = G.validarSalidaIA(texto, { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa === 'dialogo' ? 'dialogo' : co.etapa || 'visita',
    permitirCifras: (co.incluirMonto !== false && x.gestor.montoEnTexto > 0) || !!co.oferta || !!co.montoPropuesto || extra.length > 0,
    cifrasEsperadas: G.cifrasAutorizadasIA(518, co.atraso, cliente.numCliente, co.montoPropuesto, co.oferta, ...extra), gestor: x.gestor });
  nD++;
  if (!r.ok) malD.push(`«${nota}» · ${cn} · día ${k} · ej ${ejn + 1} [${x.gestor.angulo}] ${r.resumen} «${texto}»`);
}
ok(!malD.length, `${nD} mensajes de un modelo obediente (${NOTAS_D.length} notas × ${Object.keys(CHIPS).length} chips × días y clientes) pasan la revisión completa`, malD.slice(0, 2).join(' · '));

// ── E · falsos positivos de las reglas ──────────────────────────────
console.log('\n── E · lo que las reglas no deben leer ──');
const L = n => P.leerNotaGestor(n, LEER);
ok(!L('cliente sin atraso la semana pasada').sinMonto, '«sin atraso» no apaga el monto');
ok(!L('es batallozo para pagar').cats.includes('economica'), '«batallozo» (su calidad de pago) no es «le cuesta pagar»');
ok(armar({ contexto: 'dice que ya pagó' }).gestor.forma === 'comprobante' && armar({ contexto: 'pagó el sábado' }).gestor.forma === 'comprobante', '«dice que ya pagó», «pagó el sábado»: el comprobante');
ok(!L('tiene un puesto de tacos').cats.includes('promesa'), '«tiene un puesto» no es promesa de pago');
ok(!L('le rebajaron el sueldo').fijo && !L('revisar si hay oferta').fijo, '«le rebajaron el sueldo» o «revisar si hay oferta» (tu pendiente) no son «me pidió una oferta»');
ok(!L('dice que no puede pagar').cats.includes('promesa') && L('dice que no puede pagar').cats.includes('economica'), '«dice que no puede pagar»: le cuesta, no promete');
ok(!L('no ha cumplido').cats.includes('buena'), '«no ha cumplido» no es buen cliente');
ok(!L('le escribe mañana su hijo').cats.includes('contacto'), '«le escribe mañana su hijo» no es «pidió que le escribieras»');
ok(L('le pagan los viernes').cats.includes('ingreso') && !L('le pagan los viernes').cats.includes('promesa'), '«le pagan los viernes»: cuándo cobra él, no promesa');
ok(L('mañana me paga').fijo.id === 'comento', '«mañana me paga»: promesa de mañana');
ok(L('lo liquidaron del trabajo').cats.includes('economica') && !L('lo liquidaron del trabajo').cats.includes('liquidar'), '«lo liquidaron del trabajo»: le cuesta, no quiere liquidar');

// ── R · lo que cazó la revisión adversarial de la v430 ───────────────
console.log('\n── R · lo que cazó la revisión adversarial ──');
const fijasDe = (o, extra, ahora) => armar(o, extra, ahora).gestor.fijas.join(' ');
const leer = (n, o = {}) => P.leerNotaGestor(n, { ...LEER, ...o });
const sinComoPidio = n => { const x = armar({ contexto: n }); return !/como me pidi[oó]|que me pidi[oó]/i.test(x.gestor.fijas.join(' ') + secc(x.systemPrompt, 'Ángulo de este mensaje')); };
const ATRIB = ['comento', 'deposito', 'confirma', 'revisando', 'liquidar'];
// Pedidos negados: no es pedido; la cláusula entra como texto.
const NEGADAS = ['no quiere que le escriba', 'ya no quiere que le hablen', 'no quiere que pase a su casa', 'su esposa no quiere que pase',
  'no quiere información', 'no le interesa el descuento, solo quiere pagar', 'no quiere plan de pagos', 'no le interesa la oferta',
  'no quiere liquidar', 'ya no quiere información', 'no contesta ni quiere que pase', 'pidió que pasara a la tienda donde trabaja',
  'me dijo que le escribiera hasta la otra semana'];
const malN = NEGADAS.filter(n => { const r = leer(n); return r.cuenta || (r.fijo && ['confirma', 'info', 'revisando', 'liquidar'].includes(r.fijo.id)) || !sinComoPidio(n); });
ok(!malN.length, `${NEGADAS.length} pedidos negados («no quiere que le escriba», «no le interesa la oferta»…): sin «Como me pidió» ni oración de pedido`, malN.join(' · '));
// La oferta ya cerrada o que él no pidió.
const CERRADAS = ['pregunto si hay descuento, le dije que no', 'quería descuento pero no aplica', 'pidió descuento, el PAX no lo autorizó',
  'no quiere descuento, quiere pagar normal', 'necesita descuento para poder pagar', 'ya no quiere liquidar', 'ver si quiere un plan de pagos', 'checar si le interesa una oferta'];
const malCe = CERRADAS.filter(n => { const r = leer(n); return r.fijo && ['revisando', 'liquidar'].includes(r.fijo.id); });
ok(!malCe.length && leer('Me pidió revisar si había alguna oferta el día de hoy').fijo.id === 'revisando' && leer('quiere liquidar, pregunto si hay descuento').fijo.id === 'liquidar'
   && leer('pregunto si no hay algún descuento').fijo.id === 'revisando' && leer('pregunto cuanto debe y si hay descuento').fijo.id === 'revisando',
   'oferta cerrada («le dije que no», «no aplica»), no pedida o pendiente tuyo: sin «lo que me pidió»; los pedidos de verdad siguen', malCe.join(' · '));
// Otra persona: nada se le atribuye al titular.
const TERCEROS = ['su esposa quedo de pagar el lunes y no pago', 'su mamá dijo que hoy le da el abono', 'la hija pidió que pasara hoy en la tarde',
  'su esposa me pidió que le marcara hoy', 'el número es de la hija, ella quería información', 'contesta la hija, dice que mañana deposita',
  'su hija preguntó si hay descuento', 'esposa dice que hoy paga', 'me contesto su esposa, dijo que hoy paga'];
const malT = TERCEROS.filter(n => { const r = leer(n); return r.acuerdo || r.cuenta || (r.fijo && ATRIB.includes(r.fijo.id)) || !r.cats.includes('terceros'); });
const conPax = leer('su hija preguntó si hay descuento', { oferta: 'Liquida con $2,500' });
ok(!malT.length && !conPax.fijoOferta, `${TERCEROS.length} notas de otra persona («su mamá dijo que hoy le da el abono», «esposa dice que…»): sin «Como me comentó/pidió» ni «quedamos»`, malT.join(' · '));
ok(leer('contesta la hija, dice que mañana deposita').cuando && leer('contesta la hija, dice que mañana deposita').cuando.dia === 'mañana', 'con otra persona el día se queda (el ángulo normal lo dice)');
// La promesa incumplida solo con su no pago.
const INC = [['quedo de pagar el sabado, hoy pase y no estuvo', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado' && !r.acuerdo],
  ['me comentó que hoy pagaría, ayer pasé y no estuvo', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo],
  ['fui y no estuvo, dice que el sabado paga', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo],
  ['no pago, dice que el sabado paga', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo],
  ['quedó de pagar el lunes, no pagó', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el lunes y no me pago', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de dar abono el martes y no me dio nada', r => r.acuerdo === 'El martes quedamos en un abono.'],
  ['iba a pagar el lunes pero no pudo', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el lunes y nada', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el 30', r => !r.fijo && r.resto.length],
  ['el lunes dijo que hoy pagaria', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy'],
  ['quedo de pagar el lunes y no contesta', r => !r.fijo && !r.intento && r.soloConteste],
  ['quedo de pagar el lunes y no pago, le escribi ayer y no contesta', r => r.intento === 'ayer' && !r.acuerdo]];
const malI = INC.filter(([n, f]) => !f(leer(n))).map(([n]) => `«${n}» → ${JSON.stringify((({ cats, fijo, cuando, acuerdo, intento }) => ({ cats, fijo: fijo && fijo.id, cuando, acuerdo, intento }))(leer(n)))}`);
ok(!malI.length && !leer('quedo de pagar el 15', { fecha: '2026-10-16', dia: 'viernes' }).fijo,
   'promesa incumplida solo con su no pago («y no me pagó», «, no pagó», «pero no pudo»); «no estuvo» de otra visita no; un día ya pasado va como texto', malI.join(' · '));
// «No me pagó» no es «ya pagó».
const NOPAGO = ['quedo de pagar el lunes y no me pagó', 'nunca pagó lo de agosto', 'tampoco pagó', 'no me depositó lo que dijo', 'no le pagó', 'no me pagó ayer'];
const SIPAGO = ['pagó el sábado', 'deposito ayer', 'no estaba pero ya pagó', 'la hija dice que no, que ya pagó'];
const malY = [...NOPAGO.filter(n => armar({ contexto: n }).gestor.forma !== 'cobro'), ...SIPAGO.filter(n => armar({ contexto: n }).gestor.forma !== 'comprobante')];
ok(!malY.length && P.cuandoDeNota('nunca pagó lo de agosto', 'jueves', 17) === null, '«no me pagó», «nunca pagó», «tampoco pagó»: cobro (no el comprobante, ni «hoy no paso»); «pagó el sábado», «ya pagó»: comprobante', malY.join(' · '));
// «Que le marque» (lo que pidió él) no es tu intento.
const SUBJ = [['no me contesto, dijo que le marque el viernes', r => !r.intento && !r.llamada], ['no contesta, pidio que lo busque el sabado', r => !r.intento],
  ['no contesta, quiere que le hable el 5', r => !r.intento], ['le escribi ayer y no contesto, dijo que le marque el viernes', r => r.intento === 'ayer' && !r.llamada],
  ['le marque el lunes y no contesto', r => r.intento === 'el lunes' && r.llamada]];
const malS = SUBJ.filter(([n, f]) => !f(leer(n))).map(([n]) => n);
ok(!malS.length, '«dijo que le marque el viernes» no es «le marqué el viernes»: la entrada no inventa tu intento', malS.join(' · '));
// Franja y fin de semana negados por delante.
const FR = [['no esta en la mañana', r => r.cuando && r.cuando.franja === 'en la tarde'], ['no lo encuentro en la tarde', r => r.cuando && r.cuando.franja === 'en la mañana'],
  ['no está en la mañana, mejor en la tarde', r => r.cuando && r.cuando.franja === 'en la tarde'],
  ['los fines de semana no esta', r => !r.fijo], ['trabaja los fines de semana', r => !r.fijo], ['solo los fines de semana esta en su casa', r => r.fijo && r.fijo.id === 'finde']];
const malF2 = FR.filter(([n, f]) => !f(leer(n))).map(([n]) => n);
ok(!malF2.length, '«no está en la mañana» es la tarde; «los fines de semana no está» no es «qué día del fin de semana»', malF2.join(' · '));
// El plazo con un pedido; «le esperé» y «un tiempo» no.
const NOPLAZO = ['fui a su casa y le espere media hora', 'le espere afuera y no salio', 'estuvo sin trabajo un tiempo', 'tiene un tiempo que no paga', 'ya tiene mas tiempo trabajando'];
const SIPLAZO = ['pide q le espere hasta la otra semana', 'pidio mas tiempo', 'dice que le espere', 'pide un plazo', 'le espere hasta el sabado'];
const malP = [...NOPLAZO.filter(n => leer(n).cats.includes('plazo')), ...SIPLAZO.filter(n => !leer(n).cats.includes('plazo'))];
ok(!malP.length && !leer('hace un tiempo que no contesta').fijo, '«le esperé media hora» (tú), «un tiempo» no son plazo; «que le espere», «pidió más tiempo» sí', malP.join(' · '));
// Más formas de la promesa; el hábito no.
const PROM = [['me dijo q hoy me pagaba', 'Como me comentó, hoy'], ['quedo de pagarme hoy', 'Como me comentó, hoy'], ['paga hoy', 'Como me comentó, hoy'],
  ['se comprometio a pagar hoy', 'Como me comentó, hoy'], ['dijo que mañana me pagaba', 'Para mañana'], ['dijo que en la tarde me paga', 'Como me comentó, hoy']];
const malPr = PROM.filter(([n, nom]) => { const r = leer(n); return !r.fijo || r.fijo.nombre !== nom; }).map(([n]) => n);
ok(!malPr.length && !leer('dijo que pagaba los viernes').cats.includes('promesa') && !leer('dijo que no tenia el abono').cats.includes('promesa')
   && leer('dijo que en la tarde me paga').cuando && leer('dijo que en la tarde me paga').cuando.franja === 'en la tarde',
   '«me dijo q hoy me pagaba», «quedó de pagarme hoy», «paga hoy», «en la tarde me paga»: la promesa; «pagaba los viernes» (hábito), no', malPr.join(' · '));
// Paga en Elektra o en el banco: el comprobante.
const DEP = ['hoy va a ir a pagar a elektra', 'quedo de ir a pagar al banco hoy', 'hoy paga en azteca'];
const malD2 = DEP.filter(n => { const r = leer(n); return !r.fijo || r.fijo.id !== 'deposito'; });
ok(!malD2.length && leer('dijo que hoy me paga que vaya a la tienda').fijo.id === 'comento' && leer('dijo que el lunes pasara a pagar a elektra').fijo.id === 'deposito',
   'paga en Elektra o en el banco («a elektra», «al banco», «en azteca»): su comprobante; «que vaya a la tienda» no', malD2.join(' · '));
// No contestó en sus formas cortas; «nada más» no.
const SIL = [['le mande msj ayer, nada', 'ayer'], ['le escribi el lunes - nada', 'el lunes'], ['ni contesta', ''], ['le escribi el martes, sin resp', 'el martes'],
  ['no agarra el telefono', ''], ['no me regreso la llamada', ''], ['cero respuesta', '']];
const malSi = SIL.filter(([n, f]) => { const r = leer(n); return !r.cats.includes('noContesta') || r.intento !== f; }).map(([n]) => n);
const NOSIL = ['le mande el estado de cuenta, nada mas', 'le escribi el lunes y contesto', 'no toma llamadas en el trabajo', 'le llame y nada que ver, si contesto'];
const malNs = NOSIL.filter(n => leer(n).cats.includes('noContesta'));
ok(!malSi.length && !malNs.length && armar({ contexto: 'le mande msj ayer, nada' }).gestor.angulo === 'conteste',
   '«, nada», «ni contesta», «sin resp», «no me regresó la llamada»: no contestó; «nada más», «y contestó», «no toma llamadas en el trabajo»: no', [...malSi, ...malNs].join(' · '));
ok(!leer('estoy esperando que me conteste').cats.length ? leer('estoy esperando que me conteste').resto.length === 1 : true, '«estoy esperando que me conteste» no se traga (entra como texto)');
ok(P.cuandoDeNota('le paso el dato mañana', 'jueves', 17) === null && P.cuandoDeNota('no me regresó la llamada el martes', 'jueves', 17) === null
   && P.cuandoDeNota('queda de dar abono el sabado, hoy no estuvo', 'jueves', 17) === null && P.cuandoDeNota('dice que el viernes paga, ayer no llego a la cita', 'jueves', 17) === null
   && P.cuandoDeNota('hoy no paso', 'jueves', 17).dia === 'en estos días' && P.cuandoDeNota('hoy no puedo pasar', 'jueves', 17).dia === 'en estos días',
   '«le paso el dato mañana», «no me regresó la llamada el martes», «hoy no estuvo», «ayer no llegó»: no son tu paso; «hoy no paso», sí');
// Información: más redacciones; el total o para liquidar, no.
const INFO = ['pregunto cuanto tiene que pagar', 'quiere saber de cuanto es su atraso', 'pregunta por su adeudo', 'me pidio el monto', 'quiere su estado de cuenta'];
const malIn = INFO.filter(n => leer(n).cuenta !== 'info');
const TOTAL = ['quiere saber cuanto debe en total', 'pidio su saldo para liquidar', 'pidio su saldo, quiere liquidar', 'quiere saber cuanto debe para terminar'];
const malTo = TOTAL.filter(n => /Como me pidió, le comparto/.test(fijasDe({ contexto: n })));
ok(!malIn.length && !malTo.length, 'pidió información en otras palabras: «Como me pidió, le comparto…»; el total o lo de liquidar: la cuenta normal (esa cifra la da el PAX)', [...malIn, ...malTo].join(' · '));
// Contacto: el día antes del verbo, «por whats».
const CONT = ['pidio que hoy le escribiera', 'dijo que le volviera a escribir hoy', 'dijo q la buscara hoy x whats'];
const malCo = CONT.filter(n => { const r = leer(n); return r.cuenta !== 'contacto' || (r.fijo && r.fijo.id === 'confirma'); });
ok(!malCo.length && !leer('pidio que le marcara el lunes').cuenta, '«pidió que hoy le escribiera», «que la buscara por whats»: le escribes; «que le marcara el lunes»: no es hoy', malCo.join(' · '));
// Buen cliente negado.
const malB = ['no siempre cumple', 'no es buen cliente', 'nunca es puntual', 'es poco cumplido'].filter(n => leer(n).cats.includes('buena'));
ok(!malB.length && leer('siempre cumple, es buen cliente').cats.includes('buena') && leer('nunca falla').cats.includes('buena'), '«no siempre cumple», «no es buen cliente», «poco cumplido» no son buen cliente', malB.join(' · '));
// La hora de tu nota: la oración de la nota no la pide.
const rH = armar({ contexto: 'me comento que hoy pagaria, paso a las 6' });
ok(rH.gestor.angulo === 'comento' && !/a qu[eé] hora/i.test(secc(rH.systemPrompt, 'Ángulo de este mensaje')), '«me comentó que hoy pagaría, paso a las 6»: el ejemplo dice las 6 y no le pide la hora', secc(rH.systemPrompt, 'Ángulo de este mensaje'));
// «Lo estoy revisando» con tu paso: el día no se pega a «le aviso».
const rRv = armar({ contexto: 'Me pidió revisar si había alguna oferta, mañana paso' });
ok(rRv.gestor.angulo === 'revisando' && !rRv.gestor.exigir.some(e => /ma\[ñn\]ana/.test(e.src || '')) && !/mañana/.test(secc(rRv.systemPrompt, 'Ángulo de este mensaje').split('\n').filter(l => l.startsWith('- ')).join(' ')),
   '«lo estoy revisando» + tu paso: el día no se pega a «le aviso» ni se exige', secc(rRv.systemPrompt, 'Ángulo de este mensaje'));
// En «Saber qué pasó», o si el chip no deja usar lo reconocido, la nota entra entera.
ok(/Me comentó que hoy pagaría/.test(armar({ contexto: 'Me comentó que hoy pagaría', etapa: 'dialogo' }).systemPrompt)
   && /dijo que hoy deposita/.test(armar({ contexto: 'dijo que hoy deposita', montoPropuesto: 300 }).systemPrompt)
   && !/dijo que hoy deposita/.test(armar({ contexto: 'dijo que hoy deposita' }).systemPrompt),
   '«Saber qué pasó» o Pago sugerido con «hoy deposita»: la nota entra como texto (no se pierde); con su oración, no se recita');
// Seguimiento con «pidió información» sin monto: una sola petición (sin el comprobante).
ok(!armar({ contexto: 'Quería información hoy', incluirMonto: false, etapa: 'seguimiento' }).gestor.fijas.some(f => /comprobante/.test(f)), 'seguimiento + información sin monto: sin la frase del comprobante (una sola petición)');
// Presión Alta con una nota de ingreso: su «hoy mismo» no se prohíbe.
let malAl = 0;
for (let k = 0; k < 14; k++) {
  const x = armar({ contexto: 'cobra la quincena el 15', tono: 'alta' }, { cliente: { ...CLIENTE, numCliente: '01-01-0930' + (k % 10) + '-17747' + (40 + k) } }, new Date(JUEVES.getTime() + k * 864e5));
  const ejs = secc(x.systemPrompt, 'Ángulo de este mensaje').split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
  if (ejs.some(e => x.gestor.prohibir.some(p => new RegExp(p.src, p.flags).test(e)))) malAl++;
}
ok(!malAl, 'Presión Alta + «cobra la quincena el 15»: ningún ejemplo del ángulo cae en lo que la nota prohíbe (14 días)', String(malAl));
// Un número de la nota no tacha la cifra del chip («cobra el 1» con $1,500).
const CIF = [['cobra el 1', { montoPropuesto: 1500 }, 'su abono de $1,500'], ['le pagan el 15', { montoPropuesto: 1500 }, 'su abono de $1,500'],
  ['dio 2 abonos la semana pasada', { oferta: 'Liquida con $2,500' }, 'un pago de $2,500'], ['dio $1,500 el lunes', { montoPropuesto: 1500 }, 'su abono de $1,500']];
const malCi = CIF.filter(([n, o, t]) => armar({ contexto: n, ...o }).gestor.prohibir.some(p => new RegExp(p.src, p.flags).test(t))).map(([n]) => n);
const prIng = armar({ contexto: 'cobra el 1' }).gestor.prohibir;
ok(!malCi.length && prIng.some(p => new RegExp(p.src, p.flags).test('Como el 1 cobra su quincena')), 'el número de la nota no tacha la cifra del chip («$1,500»); suelto, sí', malCi.join(' · '));
ok(P.fechaDeIntento('no contesto el martes 22', '2026-10-01', 'jueves') === 'el martes 22 de septiembre' && P.fechaDeIntento('no contesto el 2 de octubre', '2026-10-01', 'jueves') === '',
   '«el martes 22» conserva el número; una fecha por venir (error de dedo) no se lleva al año pasado');

// ── F · el interruptor ───────────────────────────────────────────────
console.log('\n── F · LECTORES_NOTA en false = la v429 ──');
// Las copias viven fuera del repo (no se cuelan en un commit); sus imports
// apuntan al www/ de aquí.
const TMP = mkdtempSync(join(tmpdir(), 'nota-del-gestor-'));
const copia = (nombre, texto) => {
  mkdirSync(join(TMP, 'lib'), { recursive: true });
  const f = join(TMP, 'lib', nombre);
  writeFileSync(f, texto.replace(/'\.\.\/\.\.\/www\//g, `'${pathToFileURL(join(RAIZ, 'www')).href}/`));
  return import(pathToFileURL(f).href);
};
try {
  const actual = readFileSync(join(RAIZ, 'netlify/lib/prompt-gestor.mjs'), 'utf8');
  let v429 = '';
  const sinHistoria = process.argv.includes('--sin-historia');
  if (!sinHistoria) try { v429 = execFileSync('git', ['show', 'bbc2c5f:netlify/lib/prompt-gestor.mjs'], { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { v429 = ''; }
  const apagado = actual.replace('export const LECTORES_NOTA = true;', 'export const LECTORES_NOTA = false;');
  ok(apagado !== actual, 'el interruptor existe y se puede apagar');
  const OFF = await copia('apagado.mjs', apagado);
  if (sinHistoria) console.log('  · OMITIDA a pedido (--sin-historia): sin la historia de git no está la v429 contra la que comparar. Córrela en local sin la opción.');
  else if (!v429) mal('no se pudo leer la v429 de git (bbc2c5f): sin comparación');
  else {
    const V = await copia('v429.mjs', v429);
    // Lo que cambia a propósito fuera del interruptor (con prueba propia):
    // «en la mañana no está» ya no es «hoy no paso», y «no pagó» no es «ya pagó».
    const ARREGLOS = new Set(['en la mañana no esta, mejor en la tarde', 'quedo de pagar el lunes y no pagó']);
    let nF = 0; const malF = [], arr = [];
    for (const nota of NOTAS_D) for (const [cn, co] of Object.entries(CHIPS)) for (let k = 0; k < 3; k++) {
      const ahora = new Date(JUEVES.getTime() + k * 864e5);
      const ext = { cliente: { ...CLIENTE, numCliente: '01-01-0930' + k + '-17747' + (40 + k) } };
      const a = armar({ ...co, contexto: nota }, ext, ahora, OFF), b = armar({ ...co, contexto: nota }, ext, ahora, V);
      nF++;
      const igual = JSON.stringify(a) === JSON.stringify(b);
      if (!igual) (ARREGLOS.has(nota) ? arr : malF).push(`«${nota}» · ${cn} · día ${k}`);
    }
    ok(!malF.length, `${nF} armados con LECTORES_NOTA en false: idénticos a la v429 byte por byte (salvo los 2 arreglos fuera del interruptor: ${arr.length} armados)`, malF.slice(0, 3).join(' · '));
  }

  // ── G · mutación ────────────────────────────────────────────────────
  console.log('\n── G · mutación: sin lo que prohíbe la nota, C falla ──');
  const linea = 'if (lect && forma !== \'recado\') for (const p of lect.prohibir) prohibir.push(p);';
  ok(actual.includes(linea), 'la línea que pasa lo prohibido a la revisión existe');
  const MUT = await copia('mutante.mjs', actual.replace(linea, ''));
  const revMut = (nota, libre, cliente) => {
    const x = MUT.armarGestorIA(entrada({ contexto: nota }, cliente ? { cliente } : {}), { ahora: JUEVES });
    const g = x.gestor;
    const texto = g.fijas.join(' ') + ' ' + libre + ', ' + g.cierre;
    return G.validarSalidaIA(texto, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, '01-01-09300-1774740', ...(g.cifrasExtra || [])), gestor: { ...g, clave: '' } }).criticos.filter(c => c.id === 'gestor').map(c => c.detalle).join(' ');
  };
  const malMut = correrC(revMut);
  ok(malMut.length >= 8, `sin lo que prohíbe la nota, la prueba C falla en ${malMut.length} casos (se esperaban 8 o más)`);
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n════ comprobaciones: ${comprobaciones} · PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
