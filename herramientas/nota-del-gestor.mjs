// ─────────────────────────────────────────────────────────────────────
// nota-del-gestor.mjs — los lectores de «Detalles a saber» (v431).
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
const N = await import(de('www/ia-nucleo.js'));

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
  // La parte del día de otro lugar no es tu paso a su domicilio (v431, revisión).
  ['vende comida en el mercado, ahi lo encuentro en la mañana', ['lugar'], null, undefined, r => !r.cuando && !r.cats.includes('franja')],
  ['esta en la tarde en su puesto', ['lugar'], null, undefined, r => !r.cuando],
  ['siempre cumple, es buen cliente', ['buena'], null, undefined, r => r.trato === 'Gusto en saludarlo nuevamente.' && r.sinCeder && r.no.includes('parcial')],
  ['no contesto los de ayer', ['noContesta'], null, undefined, r => r.soloConteste && r.intento === 'ayer'],
  ['quiere liquidar, pregunto si hay descuento', ['liquidar', 'oferta'], 'liquidar'],
  ['pide q le espere hasta la otra semana', ['plazo'], 'quedia', undefined, r => r.sinHoy && /próxima semana/.test(r.fijo.ej.visita[0])],
  // Un plazo más largo no se acorta a «la próxima semana» (ni se concede).
  ['pide q le espere hasta fin de mes', ['plazo'], 'quedia', undefined, r => r.sinHoy && !/semana/.test(r.fijo.ej.visita.join() + r.busca + r.sit)],
  ['pidio una prorroga de 2 semanas', ['plazo'], 'quedia', undefined, r => r.sinHoy && !/semana/.test(r.fijo.ej.visita.join() + r.busca + r.sit)],
  ['que le espere 15 dias', ['plazo'], 'quedia', undefined, r => r.sinHoy && !/semana/.test(r.fijo.ej.visita.join() + r.busca + r.sit)],
  ['pide q le espere hasta la quincena', ['plazo', 'ingreso'], 'quedia', undefined, r => r.sinHoy && !/semana/.test(r.fijo.ej.visita.join() + r.busca + r.sit)],
  ['pide q le espere hasta el 5 del mes que entra', ['plazo'], 'quedia', undefined, r => r.sinHoy && !/semana|día 5/.test(r.fijo.ej.visita.join() + r.busca + r.sit)],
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
  // El no pago en presente («, nada», «y todavía nada», «todavía no paga», «sigue sin pagar»).
  ['quedo de pagar el lunes, nada', ['promesaIncumplida'], null, undefined, r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el lunes y todavia nada', ['promesaIncumplida'], null, undefined, r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el lunes, todavia no paga', ['promesaIncumplida'], null, undefined, r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el lunes, sigue sin pagar', ['promesaIncumplida'], null, undefined, r => r.acuerdo === 'El lunes quedamos en un abono.'],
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
ok(rInfo0.gestor.fijas[2] === 'Como me pidió, le escribo por su cuenta (01-01-09300-1774740).' && rInfo0.gestor.angulo === 'info',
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
  // No quiere que pases a su domicilio (revisión adversarial v431, x02/y09): no se le ofrece.
  ['no quiere que pase a su casa', 'Le aviso que hoy me toca andar por su zona, si tiene oportunidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo', true],
  ['no quiere que pase a su casa', 'Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto se lo recibo en su casa', true],
  ['no quiere que pase a su casa', 'Si tiene oportunidad de dar algún abono, nada más me avisa por aquí', false],
];
const revisar = (nota, libre, cliente) => {
  const x = armar({ contexto: nota }, cliente ? { cliente } : {});
  const g = x.gestor;
  const texto = g.fijas.join(' ') + ' ' + libre + ', ' + g.cierre;
  const v = G.validarSalidaIA(texto, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
    cifrasEsperadas: G.cifrasAutorizadasIA(518, '01-01-09300-1774740', ...(g.cifrasExtra || [])), gestor: { ...g, clave: '' } });
  return v.criticos.filter(c => c.id === 'gestor').map(c => c.detalle).join(' ');
};
// v466 · Con PIDE_REQUERIDO la zona y «algún abono» son de fondo: los buenos van sin
// ellos (como los escribiría ahora); los malos, como estaban (los caza la nota).
const bueno466 = t => !P.PIDE_REQUERIDO ? t : t.replace(/^(?:Le aviso que hoy me toca andar|Hoy ando trabajando|Hoy ando) por su zona/, 'Hoy le escribo para darle seguimiento a su cuenta')
  .replace(/\s+o\s+un\s+parcial\b/g, '').replace(/,\s*aunque\s+sea\s+un\s+parcial,/g, ',').replace(/\bdar algún abono\b/g, 'hacer su pago').replace(/\balgún abono\b/g, 'su pago');
function correrC(rev) {
  const malC = [];
  for (const [nota, libre0, debe, cliente] of CASOS_C) {
    const libre = debe ? libre0 : bueno466(libre0);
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
  // (v431: o el día de la promesa del cliente, «Que el sábado pases a su domicilio…».)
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
    : id === 'confirma' ? [f('hoy en la tarde'), f('mañana')] : id === 'revisando' || id === 'quedia' ? [f(false), f(true)] : [f()];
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
  oferta: { oferta: 'Liquida con $2,500 vigencia 24 hrs' }, ofertaPlan: { oferta: 'Plan de 4 pagos de $400 semanales' }, plan: { solucion: 'plan' }, liquidacion: { solucion: 'liquidacion' }, abono: { solucion: 'abono' }, lineas: { lineas: 6 }, dialogo: { etapa: 'dialogo' },
  // «Detallado» con su segundo punto junto a la oración de la nota, con los otros chips.
  'detallado+seguimiento': { extension: 'detallado', etapa: 'seguimiento' }, 'detallado+suave': { extension: 'detallado', tono: 'suave' },
  'detallado+sugerido': { extension: 'detallado', montoPropuesto: 300 }, 'detallado+sin monto': { extension: 'detallado', incluirMonto: false } };
const NOTAS_D = [...CATALOGO.map(c => c[0]), 'quiere liquidar, pregunto si hay descuento', 'Me pidió contactarla hoy, no me contesto el lunes',
  'trabaja de noche, su esposa contesta', 'queda de dar abono el lunes y no dio', 'dijo que el sabado deposita', 'le espere hasta el sabado', 'pide un plan de pagos',
  // De la revisión adversarial: choques de lo que la nota prohíbe con lo que otra regla manda.
  'trabaja de noche, paso en la mañana', 'es velador, paso temprano', 'trabaja de noche, solo esta en la mañana', 'es velador, me dijo q pasara mañana en la mañana', 'confirmar domicilio', 'cobrar abono', 'llevar estado de cuenta',
  'dijo que hoy deposita, pedirle comprobante', 'revisar plan', 'cobra el 1', 'dio 2 abonos la semana pasada', 'me comento que hoy pagaria, paso a las 6',
  'no quiere que pase a su casa', 'pregunto si hay descuento, le dije que no', 'su mamá dijo que hoy le da el abono', 'Quería información hoy, no me contesto el lunes',
  // «si todavía no ha pagado» de los ejemplos de Seguimiento no es reclamo de lo que sigue abierto.
  'no me ha confirmado', 'su esposa dijo q pasara mañana',
  // Lo aplazado va como texto con el ángulo de siempre: su «si todavía no ha pagado» no choca con «lo que sigue abierto».
  'pidio q pasara la otra semana', 'pidio que le escribiera a fin de mes', 'falta que confirme',
  // «con que me conteste» con el cobro lejos: su ejemplo «…y hoy mismo paso» no se enseña.
  'no contesta, cobra el 15', 'le pagan los viernes, ni lee los mensajes', 'cobra el 30, no contesto el lunes',
  // La promesa que se cayó («no le alcanzó») y la que sigue en pie con esa razón.
  'me comento q hoy pagaria pero no le alcanzo', 'quedo de dar abono el lunes y no le alcanzo', 'dijo que el lunes paga porque no le alcanzo'];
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

// ── R · lo que cazó la revisión adversarial de la v431 ───────────────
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
// No quiere que pases a su domicilio: la oración no ofrece pasar (ni «Qué buscas», ni el ejemplo).
const NO_VISITA = ['no quiere que pase a su casa', 'no quiere que vaya a su casa', 'su esposa no quiere que pase', 'pidio que no pase a su casa',
  'me pidió que ya no fuera a su domicilio', 'no quiere visitas', 'no pasar a su casa, su esposa no sabe', 'no quiere que pase a su casa, queda de dar abono el sabado'];
const ofrecePasar = (o = {}, n) => { const x = armar({ ...o, contexto: n }); return x.gestor.angulo !== 'poraqui' || /pas(?:o|ar|e)\b|domicilio/i.test((secc(x.systemPrompt, 'Qué buscas') + secc(x.systemPrompt, 'Ángulo de este mensaje')).replace(/ni le ofreces pasar a su domicilio/g, '')); };
const malV = NO_VISITA.flatMap(n => [{}, { etapa: 'seguimiento' }, { montoPropuesto: 300 }, { extension: 'corto' }].filter(o => ofrecePasar(o, n)).map(o => `«${n}» ${JSON.stringify(o)}`));
const siVisita = ['no quiere que pase hoy', 'no quiere que lo busque en su trabajo', 'no quiere que le escriba', 'no lo encontre en su casa'].filter(n => leer(n).cats.includes('noVisita'));
ok(!malV.length && !siVisita.length && leer('no quiere que pase a su casa, dijo que el sabado deposita').fijo.id === 'deposito',
   `${NO_VISITA.length} notas de «no quiere que pases» (con chips): la oración y «Qué buscas» no ofrecen pasar; «no quiere que pase hoy» o «en su trabajo», no son eso`, [...malV, ...siVisita].slice(0, 3).join(' · '));
// La oferta ya cerrada o que él no pidió.
const CERRADAS = ['pregunto si hay descuento, le dije que no', 'quería descuento pero no aplica', 'pidió descuento, el PAX no lo autorizó',
  'no quiere descuento, quiere pagar normal', 'necesita descuento para poder pagar', 'ya no quiere liquidar', 'ver si quiere un plan de pagos', 'checar si le interesa una oferta'];
const malCe = CERRADAS.filter(n => { const r = leer(n); return r.fijo && ['revisando', 'liquidar'].includes(r.fijo.id); });
ok(!malCe.length && leer('Me pidió revisar si había alguna oferta el día de hoy').fijo.id === 'revisando' && leer('quiere liquidar, pregunto si hay descuento').fijo.id === 'liquidar'
   && leer('pregunto si no hay algún descuento').fijo.id === 'revisando' && leer('pregunto cuanto debe y si hay descuento').fijo.id === 'revisando',
   'oferta cerrada («le dije que no», «no aplica»), no pedida o pendiente tuyo: sin «lo que me pidió»; los pedidos de verdad siguen', malCe.join(' · '));
// Un «no hay» o «rechaz…» que no habla de la oferta no la cierra.
const ABIERTAS = [['Me pidió revisar si había alguna oferta, ahorita no hay dinero', 'revisando'], ['Me pidió revisar si había alguna oferta el día de hoy, no hay nadie en la mañana', 'revisando'],
  ['quiere un plan de pagos, no hay trabajo', 'revisando'], ['quiere liquidar, no hay quien le preste', 'liquidar'], ['quiere un plan de pagos, le rechazaron un préstamo', 'revisando'],
  ['pidió descuento porque no hay trabajo', 'revisando'], ['quiere un plan de pagos, no le aprobaron un préstamo', 'revisando']];
const CERRADAS2 = ['quiere descuento, no hay', 'pidió descuento, ahorita no hay', 'pidió descuento, no hay ninguna oferta', 'quiere un plan de pagos, el banco lo rechazó', 'pidió descuento, rechazaron la oferta'];
const malAb = ABIERTAS.filter(([n, id]) => { const r = leer(n); return !r.fijo || r.fijo.id !== id; }).map(x => x[0])
  .concat(CERRADAS2.filter(n => { const r = leer(n); return r.fijo && ['revisando', 'liquidar'].includes(r.fijo.id); }));
ok(!malAb.length, '«no hay dinero», «no hay trabajo», «le rechazaron un préstamo» no cierran la oferta; «no hay» solo o «rechazó la oferta», sí', malAb.join(' · '));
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
  // «, todavía nada» con la promesa por vencer (hoy o mañana): se ofrece ese día.
  ['me comentó que hoy pagaría, todavía nada', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy' && !r.acuerdo],
  ['dice que mañana deposita, todavía nada', r => r.fijo && r.fijo.id === 'deposito' && !r.acuerdo],
  ['quedó de pagar el lunes, nada más que en la tarde', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo],
  ['quedo de pagar el 30', r => !r.fijo && r.resto.length],
  ['el lunes dijo que hoy pagaria', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy'],
  ['quedo de pagar el lunes y no contesta', r => !r.fijo && !r.intento && r.soloConteste],
  ['quedo de pagar el lunes y no pago, le escribi ayer y no contesta', r => r.intento === 'ayer' && !r.acuerdo],
  // Una promesa por venir no la vuelven incumplida «nada más», «no me mandó la
  // ubicación», «esta semana no pudo», «no pudo antes», «no le dio tiempo».
  ...['queda de dar abono el sabado y nada mas me confirma la hora', 'dijo que el sabado paga y nada de descuento', 'dijo que paga el sabado, esta semana no pudo',
    'quedó de pagar el sabado, no pudo antes por el trabajo', 'queda de pagar el sabado y no me mando la ubicacion']
    .map(n => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado' && !r.acuerdo]),
  ['Me comentó que hoy pagaría, la semana pasada no pudo', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy'],
  ['me comentó que hoy pagaría y nada más falta la hora', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy'],
  ['dijo que mañana paga, no le dio tiempo', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'mañana' && !r.acuerdo],
  // (El no pago firme sí, aunque la promesa vaya en presente.)
  ['dijo que el lunes paga, no pagó', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de depositar el lunes y no me mando nada', r => r.acuerdo === 'El lunes quedamos en un abono.']];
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
  ['le marque el lunes y no contesto', r => r.intento === 'el lunes' && r.llamada],
  // Lo que iba a hacer él tampoco: «quedó de mandarme…», «dijo que me escribía…».
  ['quedo de mandarme el comprobante el martes y nada', r => !r.intento], ['dijo que me escribia el lunes y nada', r => !r.intento],
  ['quedo de llamarme el martes y nada', r => !r.intento && !r.cats.includes('noContesta')]];
const malS = SUBJ.filter(([n, f]) => !f(leer(n))).map(([n]) => n);
ok(!malS.length, '«dijo que le marque el viernes» y «quedó de llamarme el martes» no son «le marqué el viernes»: la entrada no inventa tu intento', malS.join(' · '));
// Franja y fin de semana negados por delante.
const FR = [['no esta en la mañana', r => r.cuando && r.cuando.franja === 'en la tarde'], ['no lo encuentro en la tarde', r => r.cuando && r.cuando.franja === 'en la mañana'],
  ['no está en la mañana, mejor en la tarde', r => r.cuando && r.cuando.franja === 'en la tarde'],
  ['los fines de semana no esta', r => !r.fijo], ['trabaja los fines de semana', r => !r.fijo], ['solo los fines de semana esta en su casa', r => r.fijo && r.fijo.id === 'finde']];
const malF2 = FR.filter(([n, f]) => !f(leer(n))).map(([n]) => n);
ok(!malF2.length, '«no está en la mañana» es la tarde; «los fines de semana no está» no es «qué día del fin de semana»', malF2.join(' · '));
// El plazo con un pedido; «le esperé» y «un tiempo» no.
const NOPLAZO = ['fui a su casa y le espere media hora', 'le espere afuera y no salio', 'estuvo sin trabajo un tiempo', 'tiene un tiempo que no paga', 'ya tiene mas tiempo trabajando',
  // (revisión 2: la espera de la visita no es plazo.)
  'me dijo que lo esperara afuera', 'dijo que la esperara un rato, fue a la tienda', 'dijo que lo espere en la esquina', 'me dijo que le esperara tantito'];
const SIPLAZO = ['pide q le espere hasta la otra semana', 'pidio mas tiempo', 'dice que le espere', 'pide un plazo', 'le espere hasta el sabado',
  'dijo que lo esperara unos dias', 'dijo que lo esperara a que le paguen'];
const malP = [...NOPLAZO.filter(n => leer(n).cats.includes('plazo')), ...SIPLAZO.filter(n => !leer(n).cats.includes('plazo'))];
ok(!malP.length && !leer('hace un tiempo que no contesta').fijo, '«le esperé media hora» (tú), «un tiempo» no son plazo; «que le espere», «pidió más tiempo» sí', malP.join(' · '));
// Más formas de la promesa; el hábito no.
// Pidió que pasaras o le escribieras en OTRO momento («la otra semana», «cuando
// cobre», «a fin de mes», «en la noche» a las 10:00, «a las 5» a las 20:00): ni
// «hoy puedo pasar como me pidió» ni «Como me pidió, le escribo hoy»; la cláusula
// va como texto. Lo de hoy sigue. (La parte del día que ya pasó va mañana: abajo.)
const APLAZA = [['pidio q pasara la otra semana', 17], ['dijo q pasara cuando cobre', 17], ['pidio que pasara a fin de mes', 17], ['dijo que pasara en unos dias', 17],
  ['pidio q pasara despues de la quincena', 17], ['pidio que pasara hasta la otra semana', 17], ['pidio que pasara los fines de semana', 17], ['pidio q pasara a las 5', 20],
  ['pidio que le escribiera a fin de mes', 17], ['quiere que le escriba cuando cobre', 17], ['dijo que le hablara en unos dias', 17], ['pidio q le escribiera en 15 dias', 17],
  ['pidio que le escribiera despues de la quincena', 17], ['pidio q le escribiera en la noche', 10], ['pidio q le marcara a las 5', 10]];
const malAp = APLAZA.filter(([n, hora]) => { const r = leer(n, { hora }); return r.cuenta === 'contacto' || (r.fijo && r.fijo.id === 'confirma'); }).map(([n, h]) => `${n} (${h} h)`);
const HOYV = [['pidio que pasara', 17], ['pidio que pasara hoy en la noche', 10], ['pidio que pasara cuando pueda', 17], ['dijo que pasara luego luego', 17],
  ['pidio que pasara hoy porque la otra semana no esta', 17], ['pidio que pasara en la tarde', 15]];
const HOYC = [['Me pidió contactarla hoy', 9], ['pidio q le escribiera en la noche', 20], ['pidio q le marcara a las 5', 17], ['pidio que le escribiera esta tarde', 15]];
const malHo = [...HOYV.filter(([n, hora]) => { const r = leer(n, { hora }); return !r.fijo || r.fijo.id !== 'confirma'; }),
  ...HOYC.filter(([n, hora]) => leer(n, { hora }).cuenta !== 'contacto')].map(([n, h]) => `${n} (${h} h)`);
ok(!malAp.length && !malHo.length,
   '«pidió que pasara la otra semana / cuando cobre», «que le escribiera a fin de mes / en la noche» (a las 10): sin «como me pidió… hoy», va como texto; lo de hoy sigue', [...malAp, ...malHo].join(' · '));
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
// Sacar dinero en el banco es para pagarte en efectivo; «pagarle a coppel» le paga a
// otro; «tenía algo que hacer» es una excusa: ni comprobante ni «Como me comentó».
const RET = ['dijo que hoy va a ir al banco a sacar dinero para pagar', 'dijo que hoy va al banco a sacar para pagarme', 'dijo que hoy va a sacar dinero en el banco para pagar'];
const OTRO = ['dijo que primero tiene que pagarle a coppel', 'dice que primero va a pagarle a la tanda', 'piensa pagarle a coppel primero', 'dijo que hoy tenia algo que hacer', 'dijo que hoy tiene algo que hacer'];
const malR = [...RET.filter(n => { const r = leer(n); return !r.fijo || r.fijo.id !== 'comento'; }), ...OTRO.filter(n => leer(n).cats.includes('promesa'))];
ok(!malR.length && leer('dijo que hoy va a sacar dinero para pagar en elektra').fijo.id === 'deposito' && leer('me dijo que hoy me tenia algo').fijo.id === 'comento'
   && leer('quedo de abonarle hoy a su cuenta').fijo.id === 'comento' && leer('dijo que hoy va a pagarle a elektra').fijo.id === 'deposito',
   '«va al banco a sacar dinero»: en efectivo (no el comprobante); «pagarle a coppel», «tenía algo que hacer»: no son promesa', malR.join(' · '));
// No contestó en sus formas cortas; «nada más» no.
const SIL = [['le mande msj ayer, nada', 'ayer'], ['le escribi el lunes - nada', 'el lunes'], ['ni contesta', ''], ['le escribi el martes, sin resp', 'el martes'],
  ['no agarra el telefono', ''], ['no me regreso la llamada', ''], ['cero respuesta', '']];
const malSi = SIL.filter(([n, f]) => { const r = leer(n); return !r.cats.includes('noContesta') || r.intento !== f; }).map(([n]) => n);
const NOSIL = ['le mande el estado de cuenta, nada mas', 'le escribi el lunes y contesto', 'no toma llamadas en el trabajo', 'le llame y nada que ver, si contesto',
  // «Nada» que no cierra, el intento de él, tu pendiente, «ni lee ni escribe», «ni responde lo del pago».
  'le marque y contesto, nada nuevo', 'me mando su comprobante, nada pendiente', 'llamarle mañana, nada urgente', 'escribirle el lunes - nada urgente',
  'es señor grande, ni lee ni escribe', 'contesta pero ni responde lo del pago', 'me dijo que me llamaba el lunes y nada'];
const malNs = NOSIL.filter(n => leer(n).cats.includes('noContesta') || N.notaDiceSilencioIA(n));
if (leer('le llame y contesto, dice que el sabado paga, nada raro').fijo?.id !== 'comento') malNs.push('le llame y contesto, dice que el sabado paga, nada raro');
ok(!malSi.length && !malNs.length && armar({ contexto: 'le mande msj ayer, nada' }).gestor.angulo === 'conteste',
   '«, nada», «ni contesta», «sin resp», «no me regresó la llamada»: no contestó; «nada más», «y contestó», «no toma llamadas en el trabajo»: no', [...malSi, ...malNs].join(' · '));
ok(!leer('estoy esperando que me conteste').cats.length ? leer('estoy esperando que me conteste').resto.length === 1 : true, '«estoy esperando que me conteste» no se traga (entra como texto)');
ok(P.cuandoDeNota('le paso el dato mañana', 'jueves', 17) === null && P.cuandoDeNota('no me regresó la llamada el martes', 'jueves', 17) === null
   && P.cuandoDeNota('queda de dar abono el sabado, hoy no estuvo', 'jueves', 17) === null && P.cuandoDeNota('dice que el viernes paga, ayer no llego a la cita', 'jueves', 17) === null
   && P.cuandoDeNota('hoy no paso', 'jueves', 17).dia === 'en estos días' && P.cuandoDeNota('hoy no puedo pasar', 'jueves', 17).dia === 'en estos días',
   '«le paso el dato mañana», «no me regresó la llamada el martes», «hoy no estuvo», «ayer no llegó»: no son tu paso; «hoy no paso», sí');
// «En estos días» (hoy no pasas, o «hoy no trae dinero», «salió de viaje») no se
// come la promesa ni el pedido con un día que viene: ese día manda. Sola, la nota sigue en «en estos días».
const DIA_QUE_VIENE = [['hoy no trae dinero, queda de dar abono el sabado', 'comento', 'el sábado'], ['salio de viaje, dijo que el lunes paga', 'comento', 'el lunes'],
  ['hoy no trae, me pidio que pasara mañana', 'confirma', 'mañana'], ['ando en jaumave, queda de dar abono el sabado', 'comento', 'el sábado']];
const malDv = DIA_QUE_VIENE.filter(([n, id, d]) => { const x = armar({ contexto: n }); return x.gestor.angulo !== id || !x.gestor.cuando || x.gestor.cuando.dia !== d; }).map(([n]) => n);
ok(!malDv.length && P.cuandoDeNota('se fue de vacaciones', 'jueves', 17).dia === 'en estos días' && armar({ contexto: 'hoy no le pagaron' }).gestor.cuando.dia === 'en estos días',
   '«hoy no trae dinero, queda de dar abono el sábado», «ando en Jaumave, …»: la promesa o el pedido con su día; «se fue de vacaciones» sola sigue en «en estos días»', malDv.join(' · '));
// Información: más redacciones; el total o para liquidar, no.
const INFO = ['pregunto cuanto tiene que pagar', 'quiere saber de cuanto es su atraso', 'pregunta por su adeudo', 'me pidio el monto', 'quiere su estado de cuenta'];
const malIn = INFO.filter(n => leer(n).cuenta !== 'info');
const TOTAL = ['quiere saber cuanto debe en total', 'pidio su saldo para liquidar', 'pidio su saldo, quiere liquidar', 'quiere saber cuanto debe para terminar'];
const malTo = TOTAL.filter(n => /Como me pidió, le comparto/.test(fijasDe({ contexto: n })));
ok(!malIn.length && !malTo.length, 'pidió información en otras palabras: «Como me pidió, le comparto…»; el total o lo de liquidar: la cuenta normal (esa cifra la da el PAX)', [...malIn, ...malTo].join(' · '));
// El monto con descuento o en pagos: lo lleva su oración (revisando o la del PAX); el atraso no se da como esa respuesta.
const CONDESC = ['pidio el monto con descuento', 'pregunto cuanto es con descuento', 'quiere el monto de la promocion', 'pregunto cuanto es en pagos chicos'];
const malDe = CONDESC.flatMap(n => [{ contexto: n }, { contexto: n, oferta: 'Liquida con $2,500 vigencia 24 hrs' }, { contexto: n, cifra: 'sugerido', pagoSugerido: '300' }]
  .filter(o => /Como me pidió, le (?:comparto|escribo con) la información/.test(fijasDe(o))).map(o => n + (o.oferta ? ' (PAX)' : o.pagoSugerido ? ' (sugerido)' : '')));
ok(!malDe.length && leer('quiere saber cuanto debe, me pidio revisar si hay descuento').cuenta === 'info', '«el monto con descuento», «cuánto es en pagos»: la cuenta normal y la oferta en su oración; pedido aparte, la información sí', malDe.join(' · '));
// Contacto: el día antes del verbo, «por whats».
const CONT = ['pidio que hoy le escribiera', 'dijo que le volviera a escribir hoy', 'dijo q la buscara hoy x whats'];
const malCo = CONT.filter(n => { const r = leer(n); return r.cuenta !== 'contacto' || (r.fijo && r.fijo.id === 'confirma'); });
ok(!malCo.length && !leer('pidio que le marcara el lunes').cuenta, '«pidió que hoy le escribiera», «que la buscara por whats»: le escribes; «que le marcara el lunes»: no es hoy', malCo.join(' · '));
// Lo que ÉL haría («dijo que me marcaría») no es que te pidiera escribirle.
const SUYO = ['dijo que me marcaria', 'me dijo que me llamaría hoy', 'dijo que me mandaria mensaje', 'dijo que me marcaría en la tarde y no marcó', 'dijo que le marcaria hoy'];
const malSu = SUYO.filter(n => leer(n).cuenta || /Como me pidió/.test(fijasDe({ contexto: n })));
ok(!malSu.length && leer('me pidio que me comunicara hoy').cuenta === 'contacto', '«dijo que me marcaría» (lo haría él): sin «Como me pidió, le escribo»; «que me comunicara hoy», sí', malSu.join(' · '));
// Buen cliente negado.
const malB = ['no siempre cumple', 'no es buen cliente', 'nunca es puntual', 'es poco cumplido'].filter(n => leer(n).cats.includes('buena'));
ok(!malB.length && leer('siempre cumple, es buen cliente').cats.includes('buena') && leer('nunca falla').cats.includes('buena'), '«no siempre cumple», «no es buen cliente», «poco cumplido» no son buen cliente', malB.join(' · '));
// La nota dice lo contrario (v431, revisión 2): va como texto, sin «Gusto en saludarlo nuevamente».
const malBC = ['siempre paga tarde', 'siempre paga atrasado', 'siempre paga, pero a fuerzas', 'siempre paga hasta que le insistes', 'buena gente pero no paga', 'siempre contesta pero no paga', 'es cumplido pero se atrasa', 'cumplido a medias']
  .filter(n => leer(n).cats.includes('buena'));
const bienBC = ['siempre paga en la tarde', 'siempre paga, nunca falla', 'buen cliente, esta semana no pagó'].filter(n => !leer(n).cats.includes('buena'));
ok(!malBC.length && !bienBC.length, '«siempre paga tarde», «a fuerzas», «buena gente pero no paga»: no son buen cliente; «siempre paga en la tarde», «nunca falla»: sí', [...malBC, ...bienBC].join(' · '));
// La hora de tu nota: la oración de la nota no la pide.
const rH = armar({ contexto: 'me comento que hoy pagaria, paso a las 6' });
ok(rH.gestor.angulo === 'comento' && !/a qu[eé] hora/i.test(secc(rH.systemPrompt, 'Ángulo de este mensaje')), '«me comentó que hoy pagaría, paso a las 6»: el ejemplo dice las 6 y no le pide la hora', secc(rH.systemPrompt, 'Ángulo de este mensaje'));
// «Lo estoy revisando» con tu paso: el día no se pega a «le aviso».
const rRv = armar({ contexto: 'Me pidió revisar si había alguna oferta, mañana paso' });
ok(rRv.gestor.angulo === 'revisando' && !rRv.gestor.exigir.some(e => /ma\[ñn\]ana/.test(e.src || '')) && !/mañana/.test(secc(rRv.systemPrompt, 'Ángulo de este mensaje').split('\n').filter(l => l.startsWith('- ')).join(' ')),
   '«lo estoy revisando» + tu paso: el día no se pega a «le aviso» ni se exige', secc(rRv.systemPrompt, 'Ángulo de este mensaje'));
// «Pidió que pasara hoy en la tarde» a las 20 (o «en la mañana» a las 15): esa parte del día ya pasó; mañana, en esa parte.
const angDe = (n, h) => secc(armar({ contexto: n, etapa: 'seguimiento' }, {}, new Date(JUEVES.getTime() + (h - 17) * 3600e3)).systemPrompt, 'Ángulo de este mensaje');
const pvT = angDe('Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', 20), pvM = angDe('pidio que pasara hoy en la mañana', 15);
ok(/mañana en la tarde/.test(pvT) && !/hoy en la tarde/.test(pvT) && /mañana en la mañana/.test(pvM) && !/hoy en la mañana/.test(pvM)
   && /hoy en la tarde/.test(angDe('Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', 18)) && leer('pidio que pasara hoy en la tarde', { hora: 20 }).cuando.dia === 'mañana',
   '«pidió que pasara hoy en la tarde» a las 20 (o «en la mañana» a las 15): mañana en esa parte, no «hoy en la tarde»; a las 18 sigue hoy', pvT + ' · ' + pvM);
// En «Saber qué pasó», o si el chip no deja usar lo reconocido, la nota entra entera.
ok(/Me comentó que hoy pagaría/.test(armar({ contexto: 'Me comentó que hoy pagaría', etapa: 'dialogo' }).systemPrompt)
   && /Me pidió revisar si había alguna oferta/.test(armar({ contexto: 'Me pidió revisar si había alguna oferta', montoPropuesto: 300 }).systemPrompt)
   && !/dijo que hoy deposita/.test(armar({ contexto: 'dijo que hoy deposita' }).systemPrompt),
   '«Saber qué pasó» o Pago sugerido con «me pidió revisar si había oferta»: la nota entra como texto (no se pierde); con su oración, no se recita');
// Con Pago sugerido, «hoy deposita» es su abono: su oración (el comprobante), con
// la cantidad aparte en su propia oración, sin ofrecer pasar; «lo busco en su
// domicilio» ya no es el ángulo.
const rDs = armar({ contexto: 'dijo que hoy deposita', montoPropuesto: 300 });
const angDs = secc(rDs.systemPrompt, 'Ángulo de este mensaje');
const revDs = t => G.validarSalidaIA(`${rDs.gestor.fijas.join(' ')} ${t}, ${rDs.gestor.cierre}`, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita',
  permitirCifras: true, cifrasEsperadas: G.cifrasAutorizadasIA(518, CLIENTE.numCliente, 300), gestor: rDs.gestor }).ok;
ok(rDs.gestor.angulo === 'deposito' && rDs.gestor.fijas.includes('Su pago sugerido es de $300.') && !/\$\s*300/.test(angDs)
   && !/domicilio/.test(secc(rDs.systemPrompt, 'Qué buscas'))
   && revDs('Como me comentó que hoy haría su depósito, si ya lo hizo me manda foto de su comprobante por favor')
   && !revDs('Como me comentó que hoy haría su depósito de $300, si ya lo hizo me manda foto de su comprobante por favor')
   && !revDs('Lo busco para ver si hoy lo encuentro en su casa, si tiene oportunidad de dar su abono con gusto se lo recibo'),
   '«dijo que hoy deposita» con Pago sugerido: pide el comprobante, la cantidad va en su propia oración y pasa la revisión; «lo busco en su domicilio», no', angDs);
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
// Pago sugerido con «me comentó» / «me pidió»: la cifra es del gestor, no del
// cliente. «Como me comentó que hoy podría dar su abono de $300» salió en 11 de
// 11 textos del modelo real: va aparte, en su propia oración fija (§11), y si
// el modelo la pone en lo que él dijo, la revisión lo caza.
const CIFRA_ATRIB = /coment[a-zóé]*\s+que[^,.]*\$\s*\d|\bpidi[oó](?![a-z])[^.]*\$\s*\d|\$\s*\d[^.]*\bcomo\s+me\s+(?:pidi[oó]|coment[oó])/i;
const malSug = [];
for (const n of ['Me comentó que hoy pagaría', 'queda de dar abono el sabado', 'dijo que me paga pero no dijo cuando', 'me pidio que pasara hoy en la tarde', 'pidió que pasara mañana'])
  for (const co of [{}, { extension: 'corto' }, { extension: 'detallado' }, { etapa: 'seguimiento' }]) for (let k = 0; k < 4; k++) {
    const x = armar({ contexto: n, montoPropuesto: 300, ...co }, { cliente: k % 2 ? CLIENTA : CLIENTE }, new Date(JUEVES.getTime() + k * 864e5));
    const ang = secc(x.systemPrompt, 'Ángulo de este mensaje');
    if (!['comento', 'confirma'].includes(x.gestor.angulo)) malSug.push(`«${n}» sin su oración (${x.gestor.angulo})`);
    else if (CIFRA_ATRIB.test(ang) || !x.gestor.fijas.includes('Su pago sugerido es de $300.')) malSug.push(`«${n}» ${JSON.stringify(co)} día ${k}: ${ang.split('\n').find(l => l.startsWith('- '))}`);
  }
const xSu = armar({ contexto: 'Me comentó que hoy pagaría', montoPropuesto: 300 });
const tSu = `${xSu.gestor.fijas.join(' ')} Como me comentó que hoy podría dar su abono de $300, con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora, ${xSu.gestor.cierre}`;
const rSu = G.validarSalidaIA(tSu, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true, cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 300, ''), gestor: xSu.gestor });
ok(!malSug.length && /propia oración/.test((rSu.criticos.find(c => c.id === 'gestor') || {}).detalle || ''),
   'Pago sugerido + «me comentó» / «me pidió»: la cifra va en su propia oración, nunca en lo que él dijo (y si el modelo la pone ahí, se caza)', malSug.slice(0, 2).join(' · ') || rSu.resumen);
ok(P.fechaDeIntento('no contesto el martes 22', '2026-10-01', 'jueves') === 'el martes 22 de septiembre' && P.fechaDeIntento('no contesto el 2 de octubre', '2026-10-01', 'jueves') === '',
   '«el martes 22» conserva el número; una fecha por venir (error de dedo) no se lleva al año pasado');

// ── R2 · lo que cazó la segunda revisión adversarial ────────────────
console.log('\n── R2 · lo que cazó la segunda revisión adversarial ──');
const malDe2 = (casos) => casos.filter(([n, f, o]) => { try { return !f(leer(n, o)); } catch { return true; } }).map(([n, , o]) => n + (o ? ' ' + JSON.stringify(o) : ''));
const atrib = r => !!(r.fijo && r.fijo.atribuye) || !!r.cuenta || !!r.acuerdo;
// Revisión 3: «que pase a jurídico», «que vayan los del despacho», «que no pasara
// de 300» no son tu visita: la promesa con su día se queda.
const malJur = malDe2([
  ['no quiere que pase a juridico, queda de pagar el sabado', r => !r.cats.includes('noVisita') && r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['no quiere q vayan los del despacho, paga el sab', r => !r.cats.includes('noVisita') && r.cuando && r.cuando.dia === 'el sábado'],
  ['no quiere que la busque el abogado', r => !r.cats.includes('noVisita')],
  ['dijo que no pasara de 300 el abono', r => !r.cats.includes('noVisita')],
  ['no quiere que pase y no contesta', r => r.cats.includes('noVisita')]]);
ok(!malJur.length, '«no quiere que pase a jurídico, queda de pagar el sábado»: no es «no quiere que pases»; la promesa del sábado se queda', malJur.join(' · '));
// (r4) «A cobrarle», «a buscarlo», «por el abono»: sí es tu visita. Sin pasar, ni el sábado.
const malR4c = malDe2([
  ...['no quiere que vaya a cobrarle a su casa, el sabado paga', 'no quiere que pase a cobrarle, dijo que el sabado paga', 'no quiere que pase por el abono, el sabado paga',
    'no quiere que lo vaya a buscar, quedo de dar abono el sabado', 'dijo que ya no pasara a cobrarle, que el sabado paga', 'no quiere que le vaya a cobrar', 'no quiere que pase q el le avisa']
    .map(n => [n, r => r.cats.includes('noVisita') && r.fijo && r.fijo.id === 'poraqui' && !r.cuando]),
  ['no quiere que vaya a su trabajo, el sabado paga', r => !r.cats.includes('noVisita') && r.cuando && r.cuando.dia === 'el sábado']]);
ok(!malR4c.length, '«no quiere que pase a cobrarle / por el abono / que lo vaya a buscar»: no quiere que pases (sin «El sábado puedo pasar»); «a su trabajo», no', malR4c.join(' · '));
// Otra persona que solo se nombra («vive con su mamá», «le dieron la prima») no
// aparta lo que dijo el titular; la que contesta o habla, sí (en toda la nota).
const malT2 = malDe2([
  ['Me comentó que hoy pagaría, vive con su mamá', r => r.fijo && r.fijo.id === 'comento'],
  ['quiere liquidar, su hijo le va a ayudar', r => r.fijo && r.fijo.id === 'liquidar'],
  ['me comentó que hoy pagaría, le dieron la prima', r => r.fijo && r.fijo.id === 'comento'],
  ['Me pidió contactarla hoy, vive con su mamá', r => r.cuenta === 'contacto'],
  ['Quería información hoy, vive con su mamá', r => r.cuenta === 'info'],
  ['quedo de pagar el lunes y no pagó, vive con su mamá', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['dijo que hoy paga, contestó su esposa', r => !atrib(r)],
  ['Me comentó que hoy pagaría, el número es de la prima', r => !atrib(r)],
  ['vive con su mamá, dice que hoy paga', r => !atrib(r)],
  // Sin parentesco: «una señora», «su señora», «un muchacho», «alguien».
  ['contesto una señora, dijo q hoy paga', r => r.cats.includes('terceros') && !atrib(r)],
  ['su señora dijo q mañana paga', r => r.cats.includes('terceros') && !atrib(r)],
  ['contesto un muchacho, dijo q pasara mañana', r => r.cats.includes('terceros') && !atrib(r)],
  ['alguien contesto y dijo que queria informacion', r => r.cats.includes('terceros') && !atrib(r)],
  // «La señora» a secas puede ser ella; «es una señora mayor» la describe; «no contestó otra vez» no es nadie.
  ['la señora dijo q hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['es una señora mayor, dijo q hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['no contesto otra vez', r => !r.cats.includes('terceros')]]);
ok(!malT2.length, 'otra persona: la que habla aparta lo dicho (también «una señora», «su señora», «alguien»); la que solo se nombra, no', malT2.join(' · '));
// La promesa que se cayó en sus formas comunes; con «porque» es la razón de una que sigue.
const malCa = malDe2([
  ['me comento q hoy pagaria pero no le alcanzo', r => r.cats.includes('promesaIncumplida') && !(r.fijo && r.fijo.id === 'comento')],
  ['quedo de dar abono el lunes y no le alcanzo', r => r.acuerdo === 'El lunes quedamos en un abono.' && !r.cuando],
  ['quedo de pagar el lunes y me dejo plantado', r => r.cats.includes('promesaIncumplida')],
  ['quedo de pagar el lunes, se le complico', r => r.cats.includes('promesaIncumplida')],
  ['dijo q el lunes pagaba, al final no tuvo', r => r.cats.includes('promesaIncumplida')],
  ['dijo que el lunes paga porque no le alcanzo', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo],
  ['dijo que el viernes paga, no tuvo trabajo esta semana', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo],
  ['quedo de pagar el lunes, no alcanzo a pasar', r => !r.cats.includes('promesaIncumplida')]]);
ok(!malCa.length, '«no le alcanzó», «me dejó plantado», «se le complicó»: promesa caída; «porque no le alcanzó» o «no alcanzo a pasar» (tú), no', malCa.join(' · '));
// Días cortos («el sab», «el lun», «el mier»): el día se lee; «dom» es domicilio.
const malAbr = malDe2([
  ['quedo de pagar el sab', r => r.cuando && r.cuando.dia === 'el sábado'],
  ['pidio que pasara el sab', r => r.fijo && r.fijo.id === 'confirma' && r.cuando && r.cuando.dia === 'el sábado'],
  ['pidio que le escribiera el lun', r => r.cuenta !== 'contacto'],
  ['deposita el mier', r => r.fijo && r.fijo.id === 'deposito'],
  ['no esta en el dom', r => !JSON.stringify(r).includes('domingo')]]);
ok(!malAbr.length, '«el sab», «el lun», «el mier»: el día se lee (no «hoy»); «el dom» no es domingo', malAbr.join(' · '));
// Cobro y pago juntos, «chance hasta la quincena», «ofreció para liquidar».
const malCy = malDe2([
  ['dijo q el viernes le pagan y abona', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'mañana'],
  ['le pagan el viernes y paga el sabado', r => r.cuando && r.cuando.dia === 'el sábado'],
  ['dijo que le de chance hasta la quincena', r => r.fijo && r.fijo.id === 'quedia' && !/semana/.test(r.fijo.ej.visita.join())],
  ['ofrecio 2000 para liquidar', r => r.fijo && r.fijo.id === 'liquidar'],
  ['el pax ofrecio liquidar con 2000', r => !(r.fijo && r.fijo.id === 'liquidar')]]);
ok(!malCy.length, '«le pagan y abona» va con su día; «chance hasta la quincena» es plazo; «ofreció para liquidar» quiere liquidar (el PAX, no)', malCy.join(' · '));
// Revisión 3: lo que paga a otro (la tanda, la luz, la renta, Coppel) no es su abono.
const malOtro = malDe2([
  ['cobra la quincena y paga la tanda', r => !r.cats.includes('promesa') && !r.fijo],
  ['le pagan el sabado y paga la luz', r => !r.cats.includes('promesa') && !r.cuando],
  ['el sabado da 500 de la tanda', r => !r.cats.includes('promesa') && r.resto.length === 1],
  ['dijo que tiene que dar 2000 de luz el lunes', r => !r.cats.includes('promesa')],
  ['dice que el lunes da 1500 de renta', r => !r.cats.includes('promesa')],
  ['cobra el 15 y paga a coppel', r => !r.cats.includes('promesa')],
  ['cobra el viernes y abona a elektra', r => r.fijo && r.fijo.id === 'deposito'],
  ['quedo de dar 200 de abono el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['dijo que da 300 para el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado']]);
ok(!malOtro.length, '«cobra la quincena y paga la tanda», «da 500 de la tanda», «2000 de luz»: no son su abono; «abona a elektra», «200 de abono el sábado», sí', malOtro.join(' · '));
// Lo más común que se quedaba sin leer y el prompt seguía en «hoy».
const malCom = malDe2([
  ['quedo de dar 200 el viernes', r => r.cuando && r.cuando.dia === 'mañana'],
  ['quiere pagar 200 el lunes', r => r.cuando && r.cuando.dia === 'el lunes'],
  ['dijo q el viernes', r => r.cuando && r.cuando.dia === 'mañana'],
  ['pidio q le diera chance al lunes', r => r.cuando && r.cuando.dia === 'el lunes'],
  ['pidio tiempo', r => r.fijo && r.fijo.id === 'quedia'],
  ['dijo q esta semana no puede, la otra si', r => r.fijo && r.fijo.id === 'quedia'],
  ['solo esta los sabados', r => r.fijo && r.fijo.id === 'finde'],
  ['solo esta los sabados', r => !r.fijo, { dia: 'sabado' }],
  ['dice que tiene 3 hijos', r => !r.cats.includes('promesa')],
  ['tiene 500 en el banco', r => !r.cats.includes('promesa')],
  ['no le de chance', r => !r.cats.includes('plazo')],
  ['dijo que el viernes no', r => !r.cats.includes('promesa')]]);
ok(!malCom.length, '«quedó de dar 200 el viernes», «chance al lunes», «pidió tiempo», «solo está los sábados»: se leen; «tiene 3 hijos», «no le dé chance», no', malCom.join(' · '));
// Revisión 3: «abono de 300 ayer» tras «dar» o «el» es lo que iba a dar, no un pago
// (se le pedía el comprobante de un pago que no hizo).
const malYp = malDe2([
  ['quedo de dar abono de 300 ayer y no dio', r => r.cats.includes('promesaIncumplida') && r.acuerdo === 'Ayer quedamos en un abono.'],
  ['no pudo dar el abono de 500 ayer', r => !r.cats.includes('promesa') && r.resto.length === 1]]);
const ypArm = ['quedo de dar abono de 300 ayer y no dio', 'iba a hacer un deposito de 500 ayer pero no pudo'].filter(n => armar({ contexto: n }).gestor.forma === 'comprobante');
ok(!malYp.length && !ypArm.length && armar({ contexto: 'deposito 300 ayer' }).gestor.forma === 'comprobante',
   '«quedó de dar abono de 300 ayer y no dio»: promesa incumplida, sin pedir comprobante; «deposito 300 ayer» sí lo pide', [...malYp, ...ypArm].join(' · '));
// Revisión 3: «para que le dé tiempo de llegar» no es plazo; «esta semana no» con
// otro día en la nota no tapa ese día (ni la promesa) con «la próxima semana».
const malPl = malDe2([
  ['mejor en la tarde para que le de tiempo de llegar', r => !r.cats.includes('plazo') && r.cuando && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['esta semana no le alcanza, el viernes da algo', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'mañana'],
  ['esta semana no puede, el lunes paga', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'el lunes'],
  ['esta semana no puede, el sabado si', r => !(r.fijo && r.fijo.id === 'quedia') && r.resto.length === 2],
  ['esta semana no puede el sabado si', r => !(r.fijo && r.fijo.id === 'quedia') && r.resto.length === 1],
  ['esta semana no tiene trabajo', r => !r.cats.includes('plazo')],
  ['esta semana no tiene descanso', r => !r.cats.includes('plazo') && r.resto.length === 1],
  ['esta semana no tiene para pagar', r => r.fijo && r.fijo.id === 'quedia']]);
ok(!malPl.length, '«para que le dé tiempo de llegar», «esta semana no le alcanza, el viernes da algo», «… no tiene trabajo»: sin «la próxima semana»; «la otra sí» y «no tiene para pagar», sí', malPl.join(' · '));
// «cobra el 15, quedó de pagar el 15»: «el día 15» pasa; el 15 suelto (cuándo cobra), no.
// Revisión 3: lo elíptico que contesta otra pregunta y «quiere pagar… si le quitan
// intereses» no son promesa (va como texto, con la pregunta o la condición).
const malElip = malDe2([
  ['le pregunte cuando le dan de alta, dijo que el lunes', r => !r.cats.includes('promesa') && r.resto.length === 2],
  ['le pregunte cuando le pagan, dijo que el viernes', r => !r.cats.includes('promesa') && r.resto.includes('dijo que el viernes')],
  ['le pregunte cuando regresa, dijo que el lunes', r => !r.cats.includes('promesa')],
  ['quiere pagar el sabado si le quitan intereses', r => !r.cats.includes('promesa') && r.resto.length === 1],
  ['quiere pagar el sabado si le dan un plan', r => !(r.fijo && r.fijo.id === 'comento')],
  ['le pregunte cuando paga, dijo que el viernes', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'mañana']]);
ok(!malElip.length, '«le pregunté cuándo le dan de alta, dijo que el lunes» y «quiere pagar el sábado si le quitan intereses»: no son promesa; «cuándo paga, dijo que el viernes», sí', malElip.join(' · '));
// Revisión 3: «solo los sábados» sin «está» no dice cuándo está él en su casa.
const malFd = malDe2([
  ['solo los sabados va a la iglesia', r => !r.cats.includes('finde') && !r.fijo],
  ['nomas los sabados le pagan', r => !r.cats.includes('finde')],
  ['nomas los domingos esta su esposo', r => !r.cats.includes('finde')],
  ['abona nomas los sabados', r => !r.cats.includes('finde')],
  ['solo los sabados esta', r => r.fijo && r.fijo.id === 'finde'],
  ['nomas los domingos lo encuentro', r => !r.fijo, { dia: 'domingo' }],
  ['solo los sabados esta', r => r.fijo && r.fijo.id === 'finde', { dia: 'domingo' }]]);
ok(!malFd.length, '«solo los sábados va a la iglesia», «nomás los sábados le pagan»: no son «solo está el fin de semana»; «solo los sábados está», sí', malFd.join(' · '));
// Revisión 3: el lugar de la razón («xq en la mañana está en la maquila») o de donde
// llega no le quita la franja en que está en su casa.
const malLf = malDe2([
  ['nomas en la tarde xq en la mañana esta en la maquila', r => r.cuando && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['mejor en la tarde porque en la mañana esta en la escuela con los niños', r => r.cuando && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['llega en la tarde de trabajar en la obra', r => r.cuando && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['trabaja en la maquila, mejor en la tarde ahi en su casa', r => r.cuando && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['esta en la tarde en su puesto', r => !r.cuando, { hora: 10 }]]);
ok(!malLf.length, '«nomás en la tarde xq en la mañana está en la maquila», «llega en la tarde de trabajar en la obra»: la tarde se queda; «está en la tarde en su puesto», no', malLf.join(' · '));
// Revisión 3: «hablé con la prima» es su prima (lo que dijo no es de él) y «el
// despacho le ofreció liquidar» no es que él quiera liquidar.
const malQd = malDe2([
  ['hable con la prima, dice que el sabado paga', r => !(r.fijo && r.fijo.atribuye) && r.cats.includes('terceros')],
  ['estaba con la prima, quedo de pagar hoy', r => !(r.fijo && r.fijo.atribuye)],
  ['dice que con la prima paga el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['el despacho le ofrecio liquidar', r => !(r.fijo && r.fijo.id === 'liquidar')],
  ['elektra le ofrece liquidar', r => !(r.fijo && r.fijo.id === 'liquidar')],
  ['me ofrecio 2000 para liquidar', r => r.fijo && r.fijo.id === 'liquidar'],
  ['contesto un señor mayor, dijo que paga el sabado', r => !(r.fijo && r.fijo.atribuye)]]);
ok(!malQd.length, '«hablé con la prima, dice que el sábado paga» no se le atribuye; «el despacho le ofreció liquidar» no es «quiere liquidar»; «paga con la prima» y «me ofreció 2000 para liquidar», sí', malQd.join(' · '));
const ingPr = (n, t, o) => { const p = leer(n, o).prohibir.find(x => x.txt === 'cuándo cobra no se menciona'); return !!p && new RegExp(p.src, p.flags).test(t); };
const ING15 = [['cobra el 15, quedo de pagar el 15', 'El día 15 paso a su domicilio', false], ['cobra el 15, quedo de pagar el 15', 'El 15 paso a su domicilio', true],
  ['cobra el 15, quedo de pagar el 15', 'El día 15 paso, como ese día cobra', true], ['cobra el 15, quedo de pagar el 16', 'El día 15 paso a su domicilio', true],
  ['cobra el 15', 'El día 15 paso a su domicilio', true], ['cobra el 15, quedo de pagar el 15', 'El día 15 paso a su domicilio', true, { presion: 'alta' }]];
const malI15 = ING15.filter(([n, t, esp, o]) => ingPr(n, t, o) !== esp).map(([n, t]) => `${n} → ${t}`);
ok(!malI15.length, '«cobra el 15, quedó de pagar el 15»: «el día 15» del paso pasa la revisión; el 15 suelto sigue prohibido', malI15.join(' · '));
// «Me pidió contactarla hoy»: ya dice por qué le escribes; ningún ejemplo da otra razón.
let malRz = '';
for (const co of [{ etapa: 'seguimiento' }, { oferta: 'Liquida con $2,500' }, {}]) for (let k = 0; k < 14 && !malRz; k++) {
  const x = armar({ contexto: 'Me pidió contactarla hoy', ...co }, { cliente: CLIENTA }, new Date(JUEVES.getTime() + k * 864e5 - 6 * 3600e3));
  const ang = secc(x.systemPrompt, 'Ángulo de este mensaje');
  if (/quise\s+escribirle|\ble\s+escribo\s+porque\b/i.test(ang)) malRz = `${JSON.stringify(co)} día ${k}: ${ang.split('\n').find(l => /quise|porque/i.test(l))}`;
}
ok(!malRz, '«Me pidió contactarla hoy»: «Como me pidió, le escribo» y ningún ejemplo con otra razón para escribir', malRz);
// Bajas: «antes era buen cliente» ya no lo es; «el 5» dicho el 28 es del mes que
// viene (no ya pasó); información sin cifra no anuncia «la información»; y el
// cierre aparte sin punto («…hacer Quedo pendiente…», modelo real) se caza.
const xDl = armar({ contexto: 'Me comentó que hoy pagaría', etapa: 'dialogo' });
const revDl = t => G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: 'dialogo', permitirCifras: true,
  cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, ''), gestor: xDl.gestor });
const tDl = `${xDl.gestor.fijas.join(' ')} ${secc(xDl.systemPrompt, 'Ángulo de este mensaje').split('\n').find(l => l.startsWith('- ')).slice(2).replace(/[.?!]+$/, '')}`;
const cierreDl = xDl.gestor.cierre.replace(/^,\s*/, '');
const malBj = malDe2([
  ['antes era buen cliente', r => !r.cats.includes('buena')], ['era muy cumplido', r => !r.cats.includes('buena')],
  ['siempre paga', r => r.cats.includes('buena')],
  ['dijo que paga el 5', r => r.cuando && r.cuando.dia === 'el día 5', { fecha: '2026-10-28', dia: 'miercoles' }],
  ['quedo de pagar el 20', r => !r.cuando, { fecha: '2026-10-28', dia: 'miercoles' }],
  ['quedo de pagar el 30', r => !r.cuando]]);
ok(!malBj.length && !/con la información/.test(fijasDe({ contexto: 'Quería información hoy', incluirMonto: false }))
   && revDl(`${tDl}. ${cierreDl[0].toUpperCase() + cierreDl.slice(1)}`).ok && !revDl(`${tDl} ${cierreDl[0].toUpperCase() + cierreDl.slice(1)}`).ok,
   '«antes era buen cliente» no es buen trato; «el 5» del mes que viene; sin cifra no anuncia «la información»; el cierre aparte sin punto se caza', malBj.join(' · '));

// La promesa de hoy vence hoy: «no pudo», «me dejó plantado» o «se le complicó»
// la vuelven incumplida (sin «Como me comentó, hoy»). «Y no pudo» pegado a la
// promesa habla de ella. La promesa caída que ninguna promesa tomó entra como texto.
const malR3a = malDe2([
  ...['dijo que hoy paga, no pudo', 'dijo que hoy paga pero me dejo plantado', 'dice que hoy me paga, se le complico', 'dijo que hoy paga pero no le alcanzo',
    'me dijo que hoy me paga y no pudo'].map(n => [n, r => r.cats.includes('promesaIncumplida') && !r.fijo && !r.acuerdo]),
  ['dijo que el lunes paga y no pudo', r => r.acuerdo === 'El lunes quedamos en un abono.' && !r.cuando],
  ['dijo que el lunes paga, me dejo plantado', r => r.resto.includes('me dejo plantado')],
  ['dijo que mañana paga y no le dio tiempo', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'mañana' && !r.acuerdo],
  ['dijo que hoy paga, todavia nada', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy' && !r.acuerdo],
  // («El sábado» dicho un sábado sigue por venir: la nota pudo ser de antes.)
  ['dijo que paga el sabado, esta semana no pudo', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy' && !r.acuerdo, { dia: 'sabado', fecha: '2026-10-03', hora: 10 }]]);
ok(!malR3a.length, '«dijo que hoy paga, no pudo» es incumplida; «… el lunes paga y no pudo», «El lunes quedamos»; «me dejó plantado» sin dueño va como texto', malR3a.join(' · '));
// La promesa con cifra o con «quiere» también es por venir (como «dijo que el sábado paga»):
// «esta semana no pudo» no la vuelve «El sábado quedamos en un abono.».
const malR3b = malDe2([
  ...['dijo que el sabado da 300, esta semana no pudo', 'dijo que el sabado me da 500, ahorita no pudo', 'quiere pagar el sabado, esta semana no pudo']
    .map(n => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'el sábado' && !r.acuerdo]),
  ['dijo que el sabado da 300, no pago', r => r.acuerdo === 'El sábado quedamos en un abono.']]);
ok(!malR3b.length, '«dijo que el sábado da 300, esta semana no pudo», «quiere pagar el sábado, …»: por venir, como sin cifra; con «no pagó», incumplida', malR3b.join(' · '));
// (r4) La cola con su propio día («y no le alcanzó hoy», «y no pudo ahorita /
// esta semana») habla de ese día: la promesa por venir sigue, sin «El sábado
// quedamos en un abono.» (ni el abono de hoy en lugar de la promesa de mañana).
const malR4a = malDe2([
  ...[['dijo q el sab paga y no le alcanzo hoy', 'el sábado'], ['dice que el sabado sin falta paga y no le alcanzo esta semana', 'el sábado'],
    ['dice q mañana sin falta paga y no pudo hoy', 'mañana']]
    .map(([n, d]) => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === d && !r.acuerdo && !r.cats.includes('promesaIncumplida')]),
  ['dijo q el viernes deposita y no pudo ahorita', r => r.fijo && r.fijo.id === 'deposito' && !r.acuerdo && !r.cats.includes('promesaIncumplida')],
  ['dijo q el sab paga y no le alcanzo hoy', r => r.fijo && r.fijo.id === 'comento' && !r.acuerdo, { dia: 'sabado', fecha: '2026-10-03' }],
  ['dijo que el lunes paga y no pudo', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['dijo que hoy paga y no pudo', r => r.cats.includes('promesaIncumplida') && !r.fijo]]);
const xR4a = armar({ contexto: 'dijo q el sab paga y no le alcanzo hoy' });
ok(!malR4a.length && !xR4a.gestor.fijas.some(f => /quedamos/.test(f)),
   '«dijo q el sáb paga y no le alcanzó hoy»: la promesa del sábado sigue (sin «El sábado quedamos»); «… el lunes paga y no pudo», sin día en la cola, incumplida', [...malR4a, ...xR4a.gestor.fijas.filter(f => /quedamos/.test(f))].join(' · '));
// Tu ausencia que dura («esta semana no paso», «toda la semana en Jaumave»,
// «de vacaciones»): el día del cliente no es tuyo; va «en estos días».
const malR3c = [...['esta semana no paso, dijo que el sabado paga', 'toda la semana ando en jaumave, quedo de pagar el sabado',
  'estoy de vacaciones, dijo que el lunes paga', 'esta semana no ando por su zona, queda de dar abono el sabado'].filter(n => {
    const g = armar({ contexto: n }).gestor; return g.angulo === 'comento' || !g.cuando || g.cuando.dia !== 'en estos días'; }),
  ...DIA_QUE_VIENE.filter(([n, id, d]) => { const g = armar({ contexto: n }).gestor; return g.angulo !== id || !g.cuando || g.cuando.dia !== d; }).map(([n]) => n)];
ok(!malR3c.length, '«esta semana no paso, dijo que el sábado paga», «de vacaciones»: «en estos días», no el sábado; «hoy no paso / ando en Jaumave», con su día', malR3c.join(' · '));
// El plazo sin día cede ante la promesa con su día («esta semana no puede, quedó
// de pagar el sábado»): el paso va ese día, no «qué día de la próxima semana».
// Con la promesa incumplida o el plazo largo, el plazo se queda.
const malR3d = malDe2([
  ...[['esta semana no puede, quedo de pagar el sabado', 'el sábado'], ['dijo que el sabado paga, esta semana no puede', 'el sábado'],
    ['pide que le den chance, el sabado paga', 'el sábado'], ['pidio tiempo, dijo que el sabado paga', 'el sábado'],
    ['pidio unos dias, quedo de pagar el sabado', 'el sábado'], ['esta semana no puede, el lunes paga', 'el lunes']]
    .map(([n, d]) => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === d && !r.sinHoy]),
  ['pidio tiempo, quedo de pagar el lunes y no pago', r => r.fijo && r.fijo.id === 'quedia' && r.acuerdo === 'El lunes quedamos en un abono.'],
  ['pide q le espere hasta fin de mes, dijo que el sabado paga', r => r.fijo && r.fijo.id === 'quedia']]);
ok(!malR3d.length, '«esta semana no puede, quedó de pagar el sábado», «pidió tiempo, dijo que el sábado paga»: el sábado; incumplida o plazo largo, «qué día»', malR3d.join(' · '));
// La promesa con su día manda sobre lo que no dice cuándo: «pidió que pasara,
// quedó para el sábado» no es «Hoy puedo pasar… como me pidió» (el pedido va como
// texto); «dijo que va a pagar, quedó para el sábado» no pregunta «qué día».
const malR3e = malDe2([
  ...[['pidio que pasara, quedo para el sabado', 'el sábado'], ['me pidio que pasara por su abono, dijo que el sabado', 'el sábado'],
    ['pidio que pasara, dijo que el viernes', 'mañana']].map(([n, d]) => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === d && r.resto.length === 1 && /pasara/.test(r.resto[0])]),
  ...[['dijo que va a pagar, quedo para el sabado', 'el sábado'], ['le pregunte q cuando me paga, dice q mañana', 'mañana']]
    .map(([n, d]) => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === d]),
  ['pidio que pasara', r => r.fijo && r.fijo.id === 'confirma' && !r.resto.length],
  ['pidio que pasara, quedo de pagar el lunes y no pago', r => r.fijo && r.fijo.id === 'confirma']]);
ok(!malR3e.length, '«pidió que pasara, quedó para el sábado»: el sábado, el pedido como texto; «dijo que va a pagar, quedó para el sábado»: el sábado', malR3e.join(' · '));
// (r4) Solo cede lo que va ANTES de la promesa con día. Lo que va después pudo
// cambiarla: «quedó de pagar el sábado, ahora pide más tiempo» no es «El sábado
// puedo pasar» (ni «qué día de la próxima semana» si solo pide que le espere):
// las dos cláusulas van como texto. «… pero pidió que pasara hoy»: hoy, como pidió.
const malR4b = malDe2([
  ...['quedo de pagar el sabado, ahora pide mas tiempo', 'quedo de pagar el sabado pero pidio mas tiempo', 'quedo de dar abono el lunes, ahora pide unos dias',
    'dijo q el sabado da 300, ahora pide q le espere', 'quedo de pagar el sabado, pide que le espere']
    .map(n => [n, r => !r.fijo && !r.cuando && r.resto.length === 2]),
  ...['quedo de pagar el sabado pero pidio que pasara hoy', 'quedo de pagar el sabado, ya no, pidio que pasara hoy']
    .map(n => [n, r => r.fijo && r.fijo.id === 'confirma' && !r.cuando && !r.resto.some(x => /pasara/.test(x))]),
  ['pidio que pasara hoy, quedo de pagar el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado' && r.resto.length === 1]]);
const xR4b = armar({ contexto: 'quedo de pagar el sabado pero pidio que pasara hoy' }, {}, new Date(JUEVES.getTime() - 6 * 3600e3));
const tR4b = mensajeObediente(xR4b.systemPrompt, {});
const rR4b = G.validarSalidaIA(tR4b, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
  cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, '', ...(xR4b.gestor.cifrasExtra || [])), gestor: xR4b.gestor });
ok(!malR4b.length && rR4b.ok && /\bhoy\b/i.test(tR4b) && !/s[aá]bado/i.test(tR4b),
   '«quedó de pagar el sábado, ahora pide más tiempo»: texto, sin «El sábado puedo pasar»; «… pero pidió que pasara hoy»: hoy, como pidió', [...malR4b, rR4b.ok ? '' : rR4b.resumen, tR4b].filter(Boolean).join(' · '));
// «pidió que pasara, solo está en la mañana» a las 5: no es «Hoy puedo pasar…
// como me pidió»; el pedido va como texto y el paso, mañana en la mañana.
const malR3f = malDe2([
  ...['pidio que pasara, solo esta en la manana', 'en la tarde no esta, pidio que pasara', 'solo esta en la manana, quiere que pase', 'me pidio que pasara x su abono, en la tarde no esta']
    .map(n => [n, r => !r.fijo && r.cuando && r.cuando.dia === 'mañana' && r.cuando.franja === 'en la mañana' && r.resto.length === 1 && /pase|pasara/.test(r.resto[0])]),
  ['pidio que pasara, solo esta en la manana', r => r.fijo && r.fijo.id === 'confirma', { hora: 10 }],
  ['pidio que pasara', r => r.fijo && r.fijo.id === 'confirma']]);
ok(!malR3f.length, '«pidió que pasara, solo está en la mañana» a las 5: mañana en la mañana, el pedido como texto; a las 10, «como me pidió»', malR3f.join(' · '));
// El plazo hasta un mes por su nombre («hasta noviembre», «hasta el 5 de
// noviembre») es largo: sin «de la próxima semana» (le acortaría el plazo).
const malR3g = malDe2([
  ...['pidio que le espere hasta noviembre', 'pide que le espere hasta el 5 de noviembre', 'dice que le espere hasta diciembre']
    .map(n => [n, r => r.fijo && r.fijo.id === 'quedia' && !/semana/.test(r.fijo.ej.visita.join() + r.busca + r.sit)]),
  ['pide q le espere hasta la otra semana', r => r.fijo && r.fijo.id === 'quedia' && /próxima semana/.test(r.fijo.ej.visita[0])]]);
ok(!malR3g.length, '«hasta noviembre», «hasta el 5 de noviembre»: plazo largo, sin «de la próxima semana»; «hasta la otra semana», con ella', malR3g.join(' · '));
// ── R3 · el mismo cliente otra vez (tercera revisión, «imposible») ───
console.log('\n── R3 · el mismo cliente otra vez: lo que el prompt manda copiar no es «ya se lo dijiste» ──');
// Con la nota el ángulo no rota: al regenerar el mismo día (noRepetir y
// palancas se guardan en cada generación) o a la semana (sus mensajes), el
// modelo obediente copiaba el mismo ejemplo y la revisión lo tachaba («Ya se lo
// dijiste igual en otro mensaje»): 976 de 2160 semanales (la v429: 42).
const NOTAS_MEM = ['no quiere que pase a su casa', 'pidio mas tiempo', 'trabaja de noche', 'dijo que hoy deposita', 'no contesta',
  'Me pidió revisar si había alguna oferta el día de hoy', 'me comento q hoy pagaria', 'fallecio su mama la semana pasada',
  'Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', 'quiere liquidar, pregunto si hay descuento', 'pide q le espere hasta la otra semana'];
let nM = 0; const malM = [];
for (const nota of NOTAS_MEM) for (const cn of ['base', 'corto', 'seguimiento', 'detallado']) for (const paso of [0, 7]) for (const cliente of [CLIENTE, CLIENTA]) {
  const hist = [], pal = [];
  for (let k = 0; k < 4; k++) {
    const memoria = !hist.length ? {} : {
      ...(paso ? { misMensajes: '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — NO SUENES IGUAL] x:\n' + hist.slice(-4).map(t => '· "' + t.slice(0, 220) + '"').join('\n') } : {}),
      noRepetir: '[NO REPETIR] x:\n"' + hist[hist.length - 1].slice(0, 500) + '"', palancasGastadas: pal.slice(-2).flat() };
    const x = P.armarGestorIA(entrada({ ...CHIPS[cn], contexto: nota }, { cliente, memoria }), { ahora: new Date(JUEVES.getTime() + (k * paso * 24 - 4) * 3600e3) });
    const t = mensajeObediente(x.systemPrompt, {});
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: CHIPS[cn].etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, cliente.numCliente, 0, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    if (k) { nM++; if (!r.ok) malM.push(`«${nota}» · ${cn} · cada ${paso} días · ${k + 1}.º [${x.gestor.angulo}] ${r.resumen}`); }
    hist.push(t); pal.push(x.palancas);
  }
}
ok(!malM.length, `${nM} mensajes al mismo cliente (regenerado el mismo día y cada semana) con la oración de la nota: el obediente no se tacha por repetido`, malM.slice(0, 2).join(' · '));
// Lo que no viene del prompt sí se caza aunque haya `propias`; y sin ellas, como en la v424.
const antM = ['Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo'];
ok(G.frasesCompartidasIA('Hoy ando trabajando por su zona, si le es posible dar algún abono', antM, 9, ['Si tiene oportunidad de dar algún abono, nada más me avisa por aquí']) !== ''
   && G.frasesCompartidasIA('Hoy ando trabajando por su zona, si le es posible dar algún abono', antM, 9, ['Hoy ando trabajando por su zona, si le es posible dar algún abono']) === ''
   && G.frasesCompartidasIA('Hoy ando trabajando por su zona, si le es posible dar algún abono', antM, 9) !== '',
   'frasesCompartidasIA: lo exento no cuenta; lo demás, sí');
// ── R4 · el mismo cliente otra vez, cuando la nota acota lo que se enseña ──
console.log('\n── R4 · el mismo cliente otra vez, cuando la nota acota lo que se enseña ──');
// n mensajes al mismo cliente con la misma nota y la memoria de ia-entrada.js
// (noRepetir y palancas en cada generación; sus mensajes, si pasan días).
function alMismo(nota, co, paso, cliente, n = 4) {
  const hist = [], pal = [], out = [];
  for (let k = 0; k < n; k++) {
    const memoria = !hist.length ? {} : {
      ...(paso ? { misMensajes: '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — NO SUENES IGUAL] x:\n' + hist.slice(-4).map(t => '· "' + t.slice(0, 220) + '"').join('\n') } : {}),
      noRepetir: '[NO REPETIR] x:\n"' + hist[hist.length - 1].slice(0, 500) + '"', palancasGastadas: pal.slice(-2).flat() };
    const x = P.armarGestorIA(entrada({ ...co, contexto: nota }, { cliente, memoria }), { ahora: new Date(JUEVES.getTime() + (k * paso * 24 - 4) * 3600e3) });
    const t = mensajeObediente(x.systemPrompt, { oferta: co.oferta || '' });
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, cliente.numCliente, 0, co.oferta || '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    out.push({ k, x, t, r });
    hist.push(t); pal.push(x.palancas);
  }
  return out;
}
const tachados = (notas, combos) => {
  let n = 0; const mal = [];
  for (const nota of notas) for (const [cn, co] of combos) for (const paso of [0, 1, 7]) for (const cliente of [CLIENTE, CLIENTA])
    for (const { k, x, r } of alMismo(nota, co, paso, cliente)) if (k) { n++; if (!r.ok) mal.push(`«${nota}» · ${cn} · cada ${paso} días · ${k + 1}.º [${x.gestor.angulo}] ${r.resumen}`); }
  return { n, mal };
};
// (a) Con el PAX y «quiere liquidar / descuento / plan», el ángulo es uno
// («Como me pidió, revisé su cuenta y le tengo autorizado «…»…»): la ventana que
// cruza a lo autorizado («…le tengo autorizado un») no estaba en el ejemplo y
// la revisión tachaba la oración que el prompt manda, siempre (la v429, con
// un PAX corto, casi nunca).
const r4a = tachados(['quiere liquidar', 'pide un plan de pagos', 'pregunto si hay descuento'],
  [['PAX corto', { oferta: 'Liquida con $2,500' }], ['PAX plan', { oferta: 'Plan 4 pagos $400' }], ['PAX seguimiento', { oferta: 'Liquida con $2,500', etapa: 'seguimiento' }]]);
ok(!r4a.mal.length, `${r4a.n} mensajes al mismo cliente con el PAX y «Como me pidió, revisé su cuenta…»: lo autorizado otra vez no es «ya se lo dijiste»`, r4a.mal.slice(0, 2).join(' · '));
// … y lo que no es esa oración se sigue cazando.
{
  const of = { oferta: 'Liquida con $2,500' };
  const [uno] = alMismo('quiere liquidar', of, 0, CLIENTE, 1);
  const otra = 'Esta semana voy a andar visitando a los clientes de su calle por las tardes.';
  const conOtra = t => t.replace('$518. ', '$518. ' + otra + ' ');
  const x = P.armarGestorIA(entrada({ ...of, contexto: 'quiere liquidar' }, { memoria: { noRepetir: '[NO REPETIR] x:\n"' + conOtra(uno.t) + '"', palancasGastadas: uno.x.palancas } }),
    { ahora: new Date(JUEVES.getTime() - 4 * 3600e3) });
  const t2 = mensajeObediente(x.systemPrompt, of);
  const rev = t => G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
    cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, of.oferta, ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
  const a = rev(t2), b = rev(conOtra(t2));
  ok(a.ok && /Ya se lo dijiste igual en otro mensaje \(«[^»]*visitando/.test(b.resumen || ''),
     'con el PAX: la oración «Como me pidió, revisé…» otra vez pasa; otra oración que ya le mandaste, no', `${a.resumen} · ${b.resumen}`);
}
// (b) Buen cliente, ya hubo trato, le cuesta (Detallado): la nota deja 3 ángulos
// que se parecen (aviso y recorrido sin «un parcial» comparten 9 palabras) y
// con 3 la memoria siempre rota: la revisión tachaba el ejemplo que el prompt manda.
const r4b = tachados(['es buen cliente', 'siempre paga', 'dio 4 abonos', 'se quedo sin trabajo', 'no tiene dinero'],
  [['base', CHIPS.base], ['detallado', CHIPS.detallado], ['suave', CHIPS.suave]]);
ok(!r4b.mal.length, `${r4b.n} mensajes al mismo cliente con los ángulos que deja la nota (buen cliente, ya hubo trato, le cuesta): el obediente no se tacha por repetido`, r4b.mal.slice(0, 2).join(' · '));
// … y si copia lo que ya le mandó (no lo que se le enseña), sí.
{
  const [uno, dos] = alMismo('es buen cliente', CHIPS.base, 0, CLIENTE, 2);
  const libre1 = uno.t.split('nuevamente. ')[1] || '';
  const r = G.validarSalidaIA(dos.x.gestor.fijas.join(' ') + ' ' + libre1, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
    cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, ''), gestor: dos.x.gestor });
  ok(dos.x.gestor.angulo !== uno.x.gestor.angulo && /Ya se lo dijiste igual/.test(r.resumen || ''), 'buen cliente: el mensaje de antes copiado otra vez sí es «ya se lo dijiste»', `${uno.x.gestor.angulo} → ${dos.x.gestor.angulo} · ${r.resumen}`);
}
// (c) La franja o el día de la nota entra en el ejemplo de cada ángulo («…con
// gusto paso en la tarde a su domicilio a recibirlo»): la cola común llega a 9
// palabras y dos ángulos distintos se tachaban por repetidos.
const r4c = tachados(['llega en la tarde', 'no está en la tarde', 'esta en la tarde', 'no lo encuentro en la mañana', 'contesto su esposa, dice que el sabado paga'],
  [['base', CHIPS.base], ['corto', CHIPS.corto], ['suave', CHIPS.suave]]);
ok(!r4c.mal.length, `${r4c.n} mensajes al mismo cliente con la franja o el día de la nota en el ejemplo: el obediente no se tacha por repetido`, r4c.mal.slice(0, 2).join(' · '));
// ── R3 · cuándo cobra contra tu hora y el PAX (tercera revisión) ─────
console.log('\n── R3 · cuándo cobra y la cifra de la nota: tu hora y lo del PAX sí van ──');
// Lo que la revisión tacha de la nota no puede tachar la hora que exige tu paso
// («a las 10») ni lo autorizado que el prompt manda copiar con sus cifras.
const tacha = (n, o, t) => leer(n, o).prohibir.some(p => new RegExp(p.src, p.flags).test(t));
const PAX_ING = [
  ['le pagan el 10, paso a las 10', {}, 'Antes de pasar a las 10 quise avisarle', false],
  ['cobra el 5, paso a las 5', {}, 'Hoy paso a las 5 a su domicilio', false],
  ['cobra la quincena', { oferta: 'Plan de 6 pagos de $500 cada quincena' }, 'un plan de 6 pagos de $500 cada quincena', false],
  ['cobra la quincena el 15', { oferta: 'Liquida con $2,500 vigencia al 15 de octubre' }, 'un pago de $2,500 con vigencia al 15 de octubre', false],
  ['cobra el 15', { oferta: 'Liquida con $3,200 vigencia 15 dias' }, 'con vigencia de 15 días', false],
  ['cobra el 4', { oferta: 'Plan de 4 pagos de $400 semanales' }, 'un plan de 4 pagos de $400 semanales', false],
  ['dio 4 abonos la semana pasada', { oferta: 'Plan de 4 pagos de $400 semanales' }, 'un plan de 4 pagos de $400 semanales', false],
  // Lo de él sigue fuera.
  ['le pagan el 10, paso a las 10', {}, 'Como el 10 le pagan, paso a las 10', true],
  ['cobra la quincena', { oferta: 'Plan de 6 pagos de $500 cada quincena' }, 'Como cobra su quincena, le tengo un plan', true],
  ['cobra el 15', { oferta: 'Liquida con $3,200 vigencia 15 dias' }, 'Como le pagan su sueldo, le tengo autorizado', true],
  ['cobra el 15', {}, 'El 15 paso a su domicilio', true],
  ['dio 4 abonos la semana pasada', { oferta: 'Plan de 4 pagos de $400 semanales' }, 'Como la semana pasada, le tengo un plan', true],
  ['dio 300 la semana pasada', { oferta: 'Plan de 4 pagos de $400 semanales' }, 'otros $300 y un plan de 4 pagos', true]];
const malPI = PAX_ING.filter(([n, o, t, esp]) => tacha(n, o, t) !== esp).map(([n, o, t, esp]) => `${esp ? 'NO tachó' : 'tachó'} «${t}» (${n} ${JSON.stringify(o)})`);
ok(!malPI.length, '«a las 10» de tu paso y lo del PAX («cada quincena», «vigencia 15 días», «4 pagos») no se tachan; cuándo cobra él y lo que dio, sí', malPI.join(' · '));
// ── R3 · el plazo con un plan del PAX (tercera revisión) ─────────────
console.log('\n── R3 · pidió tiempo y el PAX trae un plan: el plan autorizado sí va ──');
const tachaPl = (n, o, t) => leer(n, o).prohibir.some(p => new RegExp(p.src, p.flags).test(t));
const PLAN4 = { oferta: 'Plan de 4 pagos de $400 semanales' };
const PAX_PLAZO = [
  ['pidio mas tiempo', PLAN4, 'Tengo autorizado para su cuenta un plan de 4 pagos de $400 semanales', false],
  ['pide q le espere hasta la quincena', PLAN4, 'Tengo autorizado que liquide su atraso en 4 pagos de $400 semanales', false],
  ['que le espere 15 dias', PLAN4, 'le tengo un plan de 4 pagos de $400 semanales', false],
  // El plazo sigue sin concederse, y sin plan del PAX el plan no se ofrece.
  ['pidio mas tiempo', PLAN4, 'Como quedamos, le espero y le tengo un plan de 4 pagos', true],
  ['pidio mas tiempo', {}, 'Si gusta le armo un plan de pagos', true],
  ['pidio mas tiempo', {}, 'lo puede pagar en 4 pagos', true],
  ['pidio mas tiempo', { oferta: 'Liquida con $2,500 vigencia 24 hrs' }, 'le armo un plan para liquidar', true]];
const malPP = PAX_PLAZO.filter(([n, o, t, esp]) => tachaPl(n, o, t) !== esp).map(([n, o, t, esp]) => `${esp ? 'NO tachó' : 'tachó'} «${t}» (${n} ${JSON.stringify(o)})`);
ok(!malPP.length, 'pidió tiempo + plan del PAX: «un plan de 4 pagos», «en 4 pagos» no se tachan; «quedamos», «le espero» y el plan sin PAX, sí', malPP.join(' · '));
// ── R3 · «que le espere» con Pago sugerido (tercera revisión) ────────
console.log('\n── R3 · que le espere / fin de semana con Pago sugerido: nada para hoy ──');
// «Qué buscas» y «El cliente» decían «hoy» y la revisión tacha «hoy»: con
// «Líneas exactas» el obediente escribía «Con gusto paso a su domicilio el día de hoy».
const malSH = [];
for (const n of ['pidio mas tiempo', 'pide q le espere hasta la otra semana', 'que le espere 15 dias', 'solo los fines de semana esta en su casa'])
  for (const co of [{ montoPropuesto: 300, lineas: 6 }, { montoPropuesto: 300, lineas: 3 }, { montoPropuesto: 300 }, { montoPropuesto: 300, extension: 'detallado' }, { montoPropuesto: 300, etapa: 'seguimiento' }]) {
    const x = armar({ ...co, contexto: n }, {}, new Date(JUEVES.getTime() - 4 * 3600e3));
    const pide = (secc(x.systemPrompt, 'Qué buscas') + secc(x.systemPrompt, 'El cliente').split('\n')[1]).match(/[^.]*\bhoy\b[^.]*/);
    const t = mensajeObediente(x.systemPrompt, {});
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 300, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    if (pide || !r.ok) malSH.push(`«${n}» ${JSON.stringify(co)}: ${pide ? '«' + pide[0].trim() + '»' : r.resumen}`);
  }
ok(!malSH.length, '«que le espere» o «solo fines de semana» + Pago sugerido: ni «Qué buscas» ni «El cliente» piden para hoy, y el obediente pasa', malSH.slice(0, 2).join(' · '));
// ── R3 · «no está en la tarde» contra lo pedido para la tarde (tercera revisión) ──
console.log('\n── R3 · la franja en que no está contra la que pidió hoy: gana la de hoy ──');
const malFr = [];
for (const n of ['no lo encuentro en la tarde, pidio q pasara en la tarde', 'en la mañana no esta, me pidio q pasara hoy en la mañana',
  'dijo q en la tarde me paga, no lo encuentro en la tarde', 'no esta en la tarde, paso en la tarde', 'en la mañana no esta, pidio que pasara mañana en la mañana'])
  for (const co of [{}, { extension: 'corto' }, { etapa: 'seguimiento' }]) {
    const x = armar({ ...co, contexto: n }, {}, new Date(JUEVES.getTime() - 8 * 3600e3));
    const t = mensajeObediente(x.systemPrompt, {});
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    if (!r.ok) malFr.push(`«${n}» ${JSON.stringify(co)}: ${r.resumen}`);
  }
const tachaFr = (n, t) => leer(n, { hora: 9 }).prohibir.some(p => new RegExp(p.src, p.flags).test(t));
ok(!malFr.length && tachaFr('en la mañana no esta, mejor en la tarde', 'como en la mañana no lo encuentro') && tachaFr('no esta en la tarde', 'como por la tarde no está'),
   '«no está en la tarde» + pidió / prometió / tu paso en la tarde: la franja exigida no se tacha; «no está» solo, sigue tachado', malFr.slice(0, 2).join(' · '));
// (r4) La promesa con su día lleva su parte del día: «no está en la mañana, dijo
// que el sábado en la mañana paga» es el sábado en la mañana (no «en la tarde»),
// y el obediente con «en la mañana» pasa la revisión.
const malR4e = [];
for (const n of ['no esta en la mañana, dijo que el sabado en la mañana paga', 'solo esta en la tarde, el sabado en la mañana paga'])
  for (const co of [{}, { extension: 'corto' }, { etapa: 'seguimiento' }]) {
    const x = armar({ ...co, contexto: n });
    const t = mensajeObediente(x.systemPrompt, {});
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    if (!r.ok || !/en la ma[ñn]ana/.test(t) || /en la tarde/.test(t) || !(x.gestor.cuando && x.gestor.cuando.franja === 'en la mañana')) malR4e.push(`«${n}» ${JSON.stringify(co)}: ${r.ok ? t : r.resumen}`);
  }
ok(!malR4e.length, '«no está en la mañana, dijo que el sábado en la mañana paga»: el sábado en la mañana, sin la tarde de la otra cláusula', malR4e.slice(0, 2).join(' · '));
// ── R3 · atribución: lo que el mensaje afirma que él dijo o pidió ────
console.log('\n── R3 · atribución: lo que el mensaje afirma que él dijo o pidió ──');
// La promesa negada no es promesa: «Como me comentó que podría dar su abono»
// le atribuía lo contrario de lo que dijo. Entra como texto.
const malNg = malDe2([
  ['dijo que no va a poder pagar', r => !(r.fijo && r.fijo.id === 'comento')],
  ['dijo que no le va a alcanzar para pagar', r => !r.fijo && r.resto.length === 1],
  ['dijo que tampoco va a pagar hoy', r => !r.fijo && r.resto.length === 1],
  ['dijo que nunca va a pagar', r => !r.fijo],
  ['nunca dice cuando paga', r => !r.fijo],
  ['ni dice cuando paga', r => !r.fijo],
  ['nunca dijo que pagaria', r => !r.fijo],
  ['dijo que si tuviera pagaria', r => !r.fijo],
  ['dijo que no sabe si pueda pagar hoy', r => !r.fijo],
  ['dijo que el sabado tampoco va a poder pagar', r => !r.fijo && !r.cuando],
  ['dijo que no hay problema que hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['dice que no se preocupe que hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['ni modo, el sabado paga', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'el sábado']]);
ok(!malNg.length, '«no va a poder pagar», «tampoco va a pagar», «nunca dice cuándo paga», «si tuviera pagaría»: no son promesa (texto); «no se preocupe, hoy paga», sí', malNg.join(' · '));
// «La que contestó», «el que contestó», «quien contestó», «contestó otra»: otra
// persona. Nada de «Como me comentó / me pidió», «quedamos» ni la cuenta «como me pidió».
const malQc = malDe2([
  ['la que contesto dijo que hoy paga', r => r.cats.includes('terceros') && !atrib(r)],
  ['la que contesto pregunto cuanto debe', r => r.cats.includes('terceros') && !atrib(r)],
  ['el que contesto pidio que pasara manana', r => r.cats.includes('terceros') && !atrib(r)],
  ['quien contesto dijo que hoy deposita', r => r.cats.includes('terceros') && !atrib(r)],
  ['la que contesto quedo de pagar el lunes y no pago', r => r.cats.includes('terceros') && !atrib(r)],
  ['contesto otra, dijo que le marcara hoy', r => r.cats.includes('terceros') && !atrib(r)],
  ['no contesto otra vez', r => !r.cats.includes('terceros')]]);
ok(!malQc.length, '«la que contestó», «quien contestó», «contestó otra»: otra persona, no se le atribuye al titular; «no contestó otra vez», no', malQc.join(' · '));
// R4: «la señora / la persona que contestó», «contestó el muchacho», «su vieja»,
// «su chamaco», «su jefa», «un familiar», «el de la casa» y, si él no estaba, «salió
// su esposa, que el lunes paga»: otra persona. Nada se le atribuye al titular.
const malQn = malDe2([
  ['la señora que contesto pidio que le marcara hoy', r => r.cats.includes('terceros') && !atrib(r), { hora: 10 }],
  ['la persona que contesto dijo que hoy paga', r => r.cats.includes('terceros') && !atrib(r), { hora: 10 }],
  ['contesto el muchacho, dijo que pasara mañana', r => r.cats.includes('terceros') && !atrib(r) && !r.fijo],
  ['su vieja dijo que deposita hoy', r => r.cats.includes('terceros') && !r.fijo, { hora: 10 }],
  ['su vieja dijo que el lunes paga y no pago', r => !atrib(r)],
  ['la señora que contesto dijo que el martes pagaba, no pago', r => !atrib(r)],
  ['su chamaco dijo que el sab paga', r => !r.fijo],
  ['su jefa pidio que pasara mañana', r => !r.fijo],
  ['un familiar dijo que mañana deposita', r => !r.fijo],
  ['el de la casa dijo que paga el sab', r => !r.fijo],
  ['no estaba, me abrio su hija, mañana deposita', r => !r.fijo, { hora: 10 }],
  ['no estaba, salio su esposa, que el lunes paga', r => !r.fijo, { dia: 'sabado', fecha: '2026-10-03', hora: 10 }],
  ['estaba su esposa, el sab paga', r => !r.fijo],
  ['la señora dijo que hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['es una señora mayor, dijo que hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['contesto el mensaje, dijo que hoy paga', r => r.fijo && r.fijo.id === 'comento']]);
ok(!malQn.length, '«la señora que contestó», «contestó el muchacho», «su vieja», «salió su esposa»: otra persona, nada se le atribuye; «la señora dijo…» (puede ser ella), sí', malQn.join(' · '));
// «Que pasara otro día», «en otro momento», «ayer» o «el martes pidió…»: no es
// «Hoy puedo pasar como me pidió» ni «Como me pidió, le escribo hoy». Va como texto.
const malOd = malDe2([
  ['pidio que pasara otro dia', r => !atrib(r) && r.resto.length === 1],
  ['dijo que lo buscara otro dia', r => !atrib(r)],
  ['dijo que pasara en otra ocasion', r => !atrib(r)],
  ['dijo que pasara otro dia porque hoy no tiene', r => !atrib(r)],
  ['dijo que le marcara otro dia', r => !atrib(r) && r.resto.length === 1],
  ['dijo que le escribiera otro dia', r => !atrib(r)],
  ['pidio que le hablara en otro momento', r => !atrib(r)],
  ['pidio que pasara ayer y no estuvo', r => !atrib(r)],
  ['el martes pidio que pasara y no estaba', r => !atrib(r) && !r.cuando],
  ['pidio que pasara manana', r => r.fijo && r.fijo.id === 'confirma' && r.cuando && r.cuando.dia === 'mañana'],
  ['hoy pidio que pasara manana', r => r.fijo && r.fijo.id === 'confirma' && r.cuando && r.cuando.dia === 'mañana'],
  ['pidio que le marcara hoy', r => r.cuenta === 'contacto']]);
ok(!malOd.length, '«que pasara otro día / en otro momento / ayer», «el martes pidió…»: texto, sin «como me pidió»; «que pasara mañana», «que le marcara hoy», sí', malOd.join(' · '));
// R4: un cuándo que no se leyó («el finde», «el dom», «el 5 de oct», «en cuanto
// cobre», «en noviembre», «pasado») no es «hoy, como me pidió»; la promesa con
// él, o con una hora que la oración no lleva, no pide el día o la hora que ya dio.
const malCn = malDe2([
  ...['pidio que pasara el finde', 'pidio que pasara el dom', 'pidio que pasara el 5 de octubre', 'pidio que pasara en noviembre', 'pidio que pasara en cuanto cobre',
    'pidio que pasara apenas cobre', 'pidio que pasara en 2 semanas', 'pidio que pasara el dia de pago', 'pidio que pasara la proxima', 'pidio que pasara pasado',
    'pidio que le marcara el dom', 'pidio que le marcara el 5 de oct', 'pidio que le marcara el finde']
    .map(n => [n, r => !atrib(r) && r.resto.length === 1, { hora: 10 }]),
  ...['dijo que paga el 5 de oct', 'dijo que paga el dom', 'dijo que paga en la mañana', 'dijo que paga a las 5', 'dijo que paga hoy a las 5']
    .map(n => [n, r => !r.fijo && r.resto.length === 1, { hora: 10 }]),
  ['pidio que pasara a las 5', r => !r.fijo && r.resto.length === 1, { hora: 10 }],
  ['pidio que pasara a las 5', r => r.fijo && r.fijo.id === 'confirma', { hora: 17 }],
  ['pidio que pasara hoy en la tarde a su casa', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['pidio que pasara el sabado por el abono', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.dia === 'el sábado', { hora: 10 }],
  ['pidio que pasara el 10', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.dia === 'el día 10', { hora: 10 }],
  ['quiere que le hablen hoy', r => r.cuenta === 'contacto', { hora: 10 }],
  ['pidio que le escribiera por whats', r => r.cuenta === 'contacto', { hora: 10 }],
  ['dijo que va a pagar', r => r.fijo && r.fijo.id === 'comento'],
  ['dijo que paga la otra semana', r => r.fijo && r.fijo.id === 'comento' && !r.cuando]]);
ok(!malCn.length, '«pidió que pasara el finde / el 5 de oct / en cuanto cobre», «dijo que paga el dom / a las 5»: texto, sin «hoy, como me pidió» ni «me dice qué día»; «el sábado», «el 10», «en la tarde», sí', malCn.join(' · '));
// Dos días en la nota: la oración fija no se queda con el viejo («quedó de pagar
// el lunes, ahora dice que el viernes») ni vuelve «hoy en la tarde, como me
// pidió» la tarde de la promesa del sábado. Lo dudoso va como texto, y lo que
// dice la nota («Como me comentó que el viernes…») pasa lo que la nota exige.
const malCd = malDe2([
  ['quedo de pagar el lunes, ahora dice que el viernes', r => !r.fijo && !r.cuando && r.resto.length === 2],
  ['quedo de pagar el martes, luego dijo que hasta el sabado', r => !(r.cuando && r.cuando.dia === 'el martes')],
  ['quedo de pagar el lunes, dice que el viernes', r => r.cuando && r.cuando.dia === 'mañana'],
  ['quedo de pagar el lunes, ahora dice que la otra semana', r => !r.cuando],
  ['quedo de dar abono el sabado, dijo que lo buscara en la tarde', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', { hora: 13 }],
  ['pidio que pasara en la tarde, quedo de pagar el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', { hora: 13 }],
  ['quedo de pagar el lunes y no pago, pidio que pasara en la tarde', r => r.fijo && r.fijo.id === 'confirma', { hora: 13 }],
  ['pidio que pasara en la tarde, cobra el viernes', r => r.fijo && r.fijo.id === 'confirma', { hora: 13 }],
  ['dijo que el lunes paga, no estuvo el martes', r => r.cuando && r.cuando.dia === 'el lunes']]);
const xCd = armar({ contexto: 'quedo de pagar el lunes, ahora dice que el viernes' });
const rCd = G.validarSalidaIA(`${xCd.gestor.fijas.join(' ')} Como me comentó que el viernes podría dar su abono, ese día con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora, ${xCd.gestor.cierre}`,
  { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true, cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente), gestor: { ...xCd.gestor, clave: '' } });
ok(!malCd.length && rCd.ok, 'dos días en la nota: el día que cambió no se queda en la oración fija ni lo exige la revisión; la tarde de la promesa del sábado no es «hoy, como me pidió»', [...malCd, rCd.ok ? '' : rCd.resumen].filter(Boolean).join(' · '));
// (r4) La retractación en su propia cláusula («siempre no», «ya no», «ya no va a
// poder», «dice que siempre no»): la promesa va como texto, sin su día en la fija.
const malR4d = malDe2([
  ...['quedo de pagar el lunes, siempre no, hasta el viernes', 'dijo que el lunes paga, ya no, que hasta el viernes', 'quedo de pagar el sabado, ya no',
    'quedo de pagar el sabado, siempre no, el lunes', 'quedo de pagar el sabado, ya no va a poder', 'quedo de pagar el sabado pero siempre no', 'quedo de pagar el sabado, dice que siempre no']
    .map(n => [n, r => !r.fijo && !r.cuando && r.resto.length >= 2]),
  ['quedo de dar abono el sabado, siempre no, hasta la otra semana', r => r.fijo && r.fijo.id === 'quedia' && !r.cuando],
  ['quedo de pagar el sabado, ya no esta', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado']]);
ok(!malR4d.length, '«quedó de pagar el lunes, siempre no, hasta el viernes», «…, ya no va a poder»: texto, sin «El lunes puedo pasar»; «ya no está», no es retractación', malR4d.join(' · '));
// R4: el «mañana» o el día de lo que dijo ANTES se cuenta desde ese día: si ya
// pasó o no se sabe, va como texto (ni «mañana» ni «el sábado» exigidos). «El
// lunes dijo que paga el sábado» sí es este sábado; «el lunes dijo que paga» no es el lunes.
const malDa = malDe2([
  ['el martes quedo de depositar mañana', r => !r.fijo && !r.cuando && r.resto.length === 1, { hora: 10 }],
  ['antier dijo que paga mañana', r => !r.fijo && !r.cuando, { hora: 10 }],
  ['ayer quedo de pagar mañana', r => !r.fijo && !r.cuando, { hora: 10 }],
  ['la semana pasada dijo que paga el sabado', r => !r.fijo && !r.cuando, { hora: 10 }],
  ['el viernes dijo que paga el lunes', r => !r.fijo && !r.cuando, { hora: 10 }],
  ['el lunes dijo que paga', r => !(r.cuando && r.cuando.dia === 'el lunes'), { hora: 10 }],
  ['el lunes pidio que le esperara hasta el viernes', r => !(r.cuando && r.cuando.dia === 'el lunes'), { hora: 10 }],
  ['el lunes dijo que paga el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', { hora: 10 }],
  ['ayer dijo que paga el sabado', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', { hora: 10 }],
  ['el sabado queda de dar abono', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', { hora: 10 }],
  ['el sabado paga dijo', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', { hora: 10 }],
  ['ayer dijo que hoy paga', r => r.fijo && r.fijo.nombre === 'Como me comentó, hoy', { hora: 10 }],
  ['el martes quedo de pagar mañana y no pago', r => r.acuerdo === 'El martes quedamos en un abono.', { hora: 10 }]]);
ok(!malDa.length, '«el martes quedó de depositar mañana», «antier dijo que paga mañana»: el día se dijo antes, va como texto; «el lunes dijo que paga el sábado», «ayer dijo que hoy paga», sí', malDa.join(' · '));
// La entrada no inventa el intento: «lo busqué» (en persona) o «hablé con él» no
// son «le escribí»; «le marqué a su esposa» no es «le marqué» (a él).
const malIt = malDe2([
  ['lo busque el lunes y no estaba, no contesta', r => !r.intento && r.resto.length === 1],
  ['lo busque en su casa el martes, no contesta', r => !r.intento],
  ['le marque a su esposa el lunes y no contesta', r => !r.intento],
  ['le escribi a su hija el martes, no contesta', r => !r.intento],
  ['hable con el el lunes, no contesta', r => !r.intento],
  ['le marque el lunes y no contesta', r => r.intento === 'el lunes' && r.llamada],
  ['le mande mensaje ayer y nada', r => r.intento === 'ayer' && !r.llamada]]);
ok(!malIt.length, '«lo busqué el lunes», «hablé con él», «le marqué a su esposa»: la entrada no dice «le escribí / le marqué»; «le marqué el lunes», sí', malIt.join(' · '));
// (r4) Igual en la misma cláusula, sin coma: «lo busqué el lunes y no contesta»,
// «le hablé el martes y no contestó», «fui / pasé el lunes y no contesta».
const malR4f = malDe2([
  ...['lo busque el lunes y no contesta', 'le hable el martes y no contesto', 'fui el lunes y no contesta', 'pase el lunes y no contesta', 'hable con el el lunes y no contesta']
    .map(n => [n, r => r.cats.includes('noContesta') && !r.intento]),
  ['le marque el lunes y no contesta', r => r.intento === 'el lunes' && r.llamada],
  ['le escribi el lunes y no contesta', r => r.intento === 'el lunes' && !r.llamada],
  ['no contesto los de ayer', r => r.intento === 'ayer']]);
const fjR4f = armar({ contexto: 'lo busque el lunes y no contesta' }).gestor.fijas.join(' ');
ok(!malR4f.length && !/le escrib[ií] el lunes/.test(fjR4f), '«lo busqué el lunes y no contesta» (sin coma): la entrada no dice «le escribí el lunes»; «le marqué el lunes y no contesta», sí', [...malR4f, /le escrib[ií] el lunes/.test(fjR4f) ? fjR4f : ''].filter(Boolean).join(' · '));
// R4: el intento al aval, a la referencia, al obligado o a su jefe no fue a él:
// la entrada no dice «le marqué el lunes». A su cel, a su casa o a una hora, sí.
const malIo = malDe2([
  ...['le marque al aval el lunes, no contesta', 'le escribi a la referencia el martes y nada', 'le mande mensaje a la ref ayer, no contesta',
    'le marque al obligado el lunes y nada', 'le llame a su jefe ayer, no contesta', 'le marque al de la casa el lunes, no contesta']
    .map(n => [n, r => !r.intento && r.cats.includes('noContesta'), { hora: 10 }]),
  ['le marque al cel el lunes, no contesta', r => r.intento === 'el lunes' && r.llamada, { hora: 10 }],
  ['le escribi a su whats el martes y nada', r => r.intento === 'el martes', { hora: 10 }],
  ['le mande mensaje ayer a las 5 y nada', r => r.intento === 'ayer', { hora: 10 }]]);
ok(!malIo.length, '«le marqué al aval / a la referencia el lunes»: la entrada no dice «le marqué el lunes»; «al cel», «a su whats», «a las 5», sí', malIo.join(' · '));
// «Le depositan» es su sueldo: no es «Como me comentó que hoy haría su depósito».
const malLd = malDe2([
  ['dijo que hoy le depositan y me paga', r => r.fijo && r.fijo.id === 'comento'],
  ['hoy le depositan su quincena y me da el abono', r => r.fijo && r.fijo.id === 'comento'],
  ['el viernes le depositan y paga', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'mañana'],
  ['dijo que le depositan el sabado y me abona', r => r.fijo && r.fijo.id === 'comento'],
  ['dijo que hoy deposita', r => r.fijo && r.fijo.id === 'deposito'],
  ['dijo que hoy me deposita', r => r.fijo && r.fijo.id === 'deposito']]);
ok(!malLd.length, '«hoy le depositan y me paga»: «como me comentó» su abono, no su depósito; «dijo que hoy deposita», sí', malLd.join(' · '));
// R4: lo que la misma nota deshace («y no va a poder», «siempre no», «luego dijo
// que no», «ya no quiere», «y no estuvo») o condiciona («si le prestan») no es
// «Como me comentó / Como me pidió»: va como texto. «Hoy no puede» con la promesa
// del sábado, o «no quiere que pase a su casa», no la deshacen.
const sinFijo4 = r => !(r.fijo && r.fijo.atribuye) && !['revisando', 'liquidar'].includes(r.fijo && r.fijo.id) && !r.cuenta && !r.acuerdo && r.resto.length >= 1;
const malDh = malDe2([
  ['dijo que paga hoy y no va a poder', r => sinFijo4(r) && r.resto[0] === 'dijo que paga hoy y no va a poder', { hora: 10 }],
  ['quedo de dar abono el sab, siempre no', r => sinFijo4(r) && !r.cuando],
  ['dijo q deposita mañana pero ya no va a poder', r => sinFijo4(r) && !r.cuando],
  ['dijo que paga hoy, dice que no puede', r => sinFijo4(r)],
  ['me dijo que el lunes paga, se arrepintio', r => sinFijo4(r)],
  ['pidio que pasara mañana pero luego dijo que no', r => sinFijo4(r) && !r.cuando],
  ['pidio que le marcara pero ya no quiere', r => sinFijo4(r)],
  ['pidio descuento pero ya no quiere', r => sinFijo4(r)],
  ['queria info pero ya no', r => sinFijo4(r)],
  ['pidio que pasara hoy y no estuvo', r => sinFijo4(r)],
  ['dijo que deposita hoy si le prestan', r => sinFijo4(r), { hora: 10 }],
  ['dijo que va a tratar de pagar hoy', r => sinFijo4(r), { hora: 10 }],
  ['dijo que paga en la tarde, no pudo', r => !(r.fijo && r.fijo.atribuye), { hora: 20 }],
  ['dijo que da abono, no le alcanzo', r => !(r.fijo && r.fijo.atribuye)],
  ['dijo que paga hoy, no le pagaron', r => sinFijo4(r), { hora: 10 }],
  ['dijo que paga el sabado, hoy no puede', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['dijo que hoy paga, no quiere que pase a su casa', r => r.cats.includes('noVisita') && r.cats.includes('promesa')],
  ['dice que va a pagar, esta semana no pudo', r => r.fijo && r.fijo.id === 'comento'],
  ['pidio que pasara mañana', r => r.fijo && r.fijo.id === 'confirma']]);
ok(!malDh.length, '«dijo que paga hoy y no va a poder», «…, siempre no», «pidió que pasara mañana pero luego dijo que no», «si le prestan»: texto, sin «Como me comentó / me pidió»', malDh.join(' · '));
// «Pidió que pasara hoy en la tarde», de noche: el paso va mañana en la tarde,
// pero mañana no lo pidió él: sin «como me pidió». A las 18, sí.
const comoPidio = (n, h) => { const x = armar({ contexto: n }, {}, new Date(JUEVES.getTime() + (h - 17) * 3600e3));
  return /como (?:me|te) pidi[oó]/i.test(secc(x.systemPrompt, 'Ángulo de este mensaje') + secc(x.systemPrompt, 'Qué buscas')); };
const malMv = [['pidio que pasara hoy en la tarde', 20, false], ['Pidió que pasar hoy por la tarde a su casa Pero no me a confirmado', 20, false],
  ['pidio que pasara hoy en la mañana', 15, false], ['pidio que pasara hoy en la tarde', 18, true], ['pidio que pasara mañana en la tarde', 20, true]]
  .filter(([n, h, esp]) => comoPidio(n, h) !== esp).map(([n, h]) => `${n} (${h} h)`);
ok(!malMv.length, '«pidió que pasara hoy en la tarde» a las 20: mañana en la tarde, sin «como me pidió»; a las 18 (o «mañana en la tarde»), con él', malMv.join(' · '));
// Lo que dijo el gestor («le recordé que hoy paga») no es «Como me comentó». Texto.
const malGe = malDe2([
  ['le recorde que hoy paga', r => !r.fijo && r.resto.length === 1],
  ['le dije que hoy paga', r => !r.fijo],
  ['le recorde que el lunes paga', r => !r.fijo && !r.cuando],
  ['le recorde su pago, dijo que hoy paga', r => r.fijo && r.fijo.id === 'comento'],
  ['me dijo que hoy paga', r => r.fijo && r.fijo.id === 'comento']]);
ok(!malGe.length, '«le recordé / le dije que hoy paga» (lo dijo el gestor): sin «Como me comentó»; «me dijo que hoy paga», sí', malGe.join(' · '));
// ── R4 · lo que preguntó u ofreció el gestor (cuarta revisión) ───────
console.log('\n── R4 · lo que preguntó u ofreció el gestor ──');
// «Le pregunté si hoy paga, no contestó» no es «Como me comentó que hoy…», ni
// «le pregunté si quería info / descuento / que pasara / que le marcara» es lo
// que pidió. «Le dije que le esperaba hasta el sábado» lo ofreció el gestor. Texto.
const sinAtrib4 = r => !r.fijo && !r.cuenta && !r.acuerdo && !r.cuando && r.resto.length >= 1;
const malPg = malDe2([
  ['le pregunte si hoy paga, no contesta', r => sinAtrib4(r) && r.resto[0] === 'le pregunte si hoy paga'],
  ['le pregunte si hoy paga y dijo que no', r => sinAtrib4(r)],
  ['le pregunte si mañana deposita, sin respuesta', r => sinAtrib4(r)],
  ['le pregunte si queria info, no contesto', r => sinAtrib4(r)],
  ['le pregunte si quiere que pase hoy', r => sinAtrib4(r)],
  ['le pregunte si quiere que le marque', r => sinAtrib4(r)],
  ['le pregunte si quiere descuento', r => sinAtrib4(r)],
  ['le pregunte si quiere liquidar', r => sinAtrib4(r)],
  ['le pregunte si queria que le esperara', r => sinAtrib4(r)],
  ['le pregunte si el lunes paga y nada', r => sinAtrib4(r)],
  ['pregunte si va a pagar hoy', r => sinAtrib4(r)],
  ['le escribi preguntando si deposita hoy', r => sinAtrib4(r)],
  ['le marque para preguntar si quiere un plan de pagos', r => sinAtrib4(r)],
  ['le dije que le esperaba hasta el sab', r => sinAtrib4(r)],
  ['le ofreci esperarle hasta el sabado', r => sinAtrib4(r)],
  ['le pregunte cuando paga, dijo que el sab', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['pregunto si hay descuento', r => r.fijo && r.fijo.id === 'revisando'],
  ['pregunto cuanto debe', r => r.cuenta === 'info']]);
ok(!malPg.length, '«le pregunté si hoy paga / si quería info / si quiere que pase», «le dije que le esperaba»: texto, sin «Como me comentó / me pidió»; «preguntó cuánto debe» (él), sí', malPg.join(' · '));

// ── R5 · la franja y el día de la razón, la caída de otra vez (quinta revisión) ──
console.log('\n── R5 · la franja de la razón, el «que» de la razón y la caída de otra vez ──');
// La parte del día de la promesa (o del pedido) es la de su tramo y sin negar:
// «queda de dar abono el sábado porque en la mañana no está» no es «el sábado en la
// mañana» (la revisión la exigía y soltaba la prohibición); «… porque en la mañana
// trabaja», «… que no pase en la mañana», tampoco.
const negadaQueda = r => r.prohibir.some(p => p.txt === 'la parte del día en que no está no se menciona');
const malR5a = malDe2([
  ...['queda de dar abono el sabado porque en la mañana no esta', 'dijo que el lunes paga que en la mañana no esta',
    'quedo de pagar el sabado no esta en la mañana', 'dijo q el sab paga q en la mñn no esta']
    .map(n => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.franja === 'en la tarde' && negadaQueda(r)]),
  ...['dice que el sabado paga porque en la mañana trabaja', 'dijo que paga el sabado que no pase en la mañana', 'dijo que el sabado paga que en la mañana trabaja']
    .map(n => [n, r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.dia === 'el sábado' && r.cuando.franja !== 'en la mañana']),
  ['no esta en la mañana dijo que el sabado en la mañana paga', r => r.cuando && r.cuando.franja === 'en la mañana'],
  ['dijo que el sabado paga en la tarde porque en la mañana trabaja', r => r.cuando && r.cuando.franja === 'en la tarde'],
  ['pidio que pasara mañana porque en la mañana no esta', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.dia === 'mañana' && r.cuando.franja === 'en la tarde' && negadaQueda(r), { hora: 10 }],
  ['pidio que pasara el sabado porque en la mañana trabaja', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.dia === 'el sábado' && r.cuando.franja !== 'en la mañana', { hora: 10 }],
  ['pidio que pasara mañana en la mañana', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.franja === 'en la mañana', { hora: 10 }]]);
const malR5aOb = [];
for (const n of ['queda de dar abono el sábado porque en la mañana no está', 'pidió que pasara mañana porque en la mañana no está'])
  for (const co of [{}, { extension: 'corto' }, { etapa: 'seguimiento' }]) {
    const x = armar({ ...co, contexto: n }, {}, new Date(JUEVES.getTime() - 7 * 3600e3));
    const t = mensajeObediente(x.systemPrompt, {});
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    const conManana = G.validarSalidaIA(t.replace(/en la tarde/, 'en la mañana'), { contexto: 'mensajes', relacion: 'deudor', situacion: co.etapa || 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    if (!r.ok || /en la ma[ñn]ana/.test(t) || conManana.ok) malR5aOb.push(`«${n}» ${JSON.stringify(co)}: ${r.ok ? t : r.resumen}`);
  }
ok(!malR5a.length && !malR5aOb.length, '«queda de dar abono el sábado porque en la mañana no está», «pidió que pasara mañana porque en la mañana no está»: en la tarde, y «en la mañana» se tacha; «el sábado en la mañana paga», sí', [...malR5a, ...malR5aOb].slice(0, 3).join(' · '));
// El «que» de la razón tras un cuándo leído («pidió que pasara mañana que hoy no
// está») es como «porque»: «Mañana puedo pasar… como me pidió», sin «hoy». Sin
// cuándo antes, con otro día o con lo que lo deshace o cambia: texto.
const malR5b = malDe2([
  ['pidio que pasara mañana que hoy no esta', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.dia === 'mañana', { hora: 10 }],
  ['pidio que pasara el sabado que entre semana trabaja', r => r.fijo && r.fijo.id === 'confirma' && r.cuando.dia === 'el sábado', { hora: 10 }],
  ['Me pidio contactarla hoy que no tiene saldo', r => r.cuenta === 'contacto', { hora: 10 }],
  ...['pidio que pasara que el viernes le pagan', 'pidio que pasara a su casa que hoy no esta', 'pidio que pasara hoy que mañana no esta',
    'pidio que pasara mañana que mejor el sabado', 'pidio que pasara mañana que siempre no', 'pidio que pasara mañana que ya no']
    .map(n => [n, r => !(r.fijo && r.fijo.atribuye) && !r.cuenta && r.resto.length >= 1, { hora: 10 }])]);
const xR5b = armar({ contexto: 'pidió que pasara mañana que hoy no está' }, {}, new Date(JUEVES.getTime() - 7 * 3600e3));
const tR5b = mensajeObediente(xR5b.systemPrompt, {});
const rR5b = G.validarSalidaIA(tR5b, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
  cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente, 0, '', ...(xR5b.gestor.cifrasExtra || [])), gestor: xR5b.gestor });
ok(!malR5b.length && rR5b.ok && /\bma[ñn]ana\b/i.test(tR5b) && !/\bhoy\b/i.test(tR5b),
   '«pidió que pasara mañana que hoy no está»: mañana, como pidió, sin «hoy»; «pidió que pasara que el viernes le pagan», «… hoy que mañana no está», «… que siempre no»: texto', [...malR5b, rR5b.ok ? '' : rR5b.resumen, tR5b].filter(Boolean).join(' · '));
// El no pago o la caída de otra vez («el mes pasado no le alcanzó», «falló la otra
// vez») no vuelve incumplida la promesa por venir: ni se pierde la nota ni sale
// «El sábado quedamos en un abono.». «Dijo que da abono, no le alcanzó», sí.
const malR5c = malDe2([
  ...['dice que va a dar abono, el mes pasado no le alcanzo', 'dijo que va a pagar, la quincena pasada no le alcanzo', 'dijo que va a abonar, fallo la otra vez',
    'ayer dijo que va a pagar, el mes pasado no le alcanzo']
    .map(n => [n, r => !r.cats.includes('promesaIncumplida') && !r.acuerdo && !(r.fijo && r.fijo.atribuye) && r.resto.length >= 1]),
  ['dijo que el sabado paga, el mes pasado no pago', r => !r.cats.includes('promesaIncumplida') && !r.acuerdo && r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['dijo que da abono, no le alcanzo', r => r.cats.includes('promesaIncumplida')],
  ['quedo de pagar el lunes, sigue sin pagar desde el mes pasado', r => r.acuerdo === 'El lunes quedamos en un abono.']]);
ok(!malR5c.length, '«dice que va a dar abono, el mes pasado no le alcanzó», «dijo que el sábado paga, el mes pasado no pagó»: no es promesa incumplida (sin «El sábado quedamos»); «dijo que da abono, no le alcanzó», sí', malR5c.join(' · '));
// ── R5 · quinta revisión (barrido) ───────────────────────────────────
console.log('\n── R5 · otra persona, el día con lo que lo acompaña, lo que paga a otros, lo que dijo el gestor, lo cumplido, el intento, la hora ──');
const conNombre = { nombre: CLIENTE.nombre };
const sinFijoR5 = r => !(r.fijo && r.fijo.atribuye) && !r.cuenta && !r.acuerdo && r.resto.length >= 1;
// El aval, la referencia, su jefe, «me dijeron», «dicen», la de enfrente, un nombre
// que no es el del cliente («contestó Rosy», «Juan dice»): lo que dijo no es de él.
// Su nombre, «hablé con él directamente», «contestó molesto» o la referencia del
// pago, sí son él.
const malR5t = malDe2([
  ...['hable con el aval, dice que el sab paga', 'el aval quedo de pagar el lunes y no pago', 'me dijeron q mñn deposita', 'su jefita dijo q el sab paga',
    'la de enfrente dice q mñn deposita', 'sus papas dicen q el lunes paga', 'hablo Rosy dijo q mñn deposita', 'su jefe quiere info de cuanto debe',
    'la referencia dice q quiere descuento', 'dicen que el sabado paga', 'su carnal dijo q mñn paga', 'la señora de al lado dice que mñn paga',
    'no estaba, Juan dice que mañana paga', 'segun doña Lupe el sabado paga', 'Juan me mando msj q el sab paga', 'la chica que renta quedo de pagar el sab y no pago']
    .map(n => [n, r => !atrib(r), conNombre]),
  ['contesto Rosy, pidio q le marcara hoy', r => !atrib(r), { ...conNombre, hora: 10 }],
  ['contesto Francisco, dijo que mañana paga', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'mañana', conNombre],
  ['hable con el directamente, dijo que el sabado paga', r => r.fijo && r.fijo.id === 'comento', conNombre],
  ['contesto molesto, dijo q el sab paga', r => r.fijo && r.fijo.id === 'comento', conNombre],
  ['le mande la referencia, dijo que mañana deposita', r => r.fijo && r.fijo.id === 'deposito', conNombre],
  ['dijo q el sab paga, el jefe le paga el viernes', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado', conNombre]]);
const fjR5t = ['el aval quedo de pagar el lunes y no pago', 'hable con el aval, dice que el sab paga'].map(n => armar({ contexto: n }).gestor.fijas.join(' ')).filter(t => /quedamos|como me coment/i.test(t));
ok(!malR5t.length && !fjR5t.length, '«habló con el aval», «me dijeron», «su jefita», «la de enfrente», «contestó Rosy»: sin «Como me comentó», «Como me pidió» ni «El lunes quedamos»; su nombre o «hablé con él», sí', [...malR5t, ...fjR5t].join(' · '));
// El día con lo que lo acompaña: «el sábado pasado», «ayer», «el otro sábado», «el
// sábado de la otra semana», «el próximo viernes» (dicho el jueves), «el viernes 9»,
// dos días a escoger: no se afirma ni se exige; va como texto. «El viernes 2», «el
// próximo sábado» (dicho el jueves) y la promesa vencida e incumplida, sí.
const malR5d = malDe2([
  ...['quedo de pagar el sabado pasado', 'quedo de pagar ayer', 'iba a pagar antier', 'quedo de pagar hace dos dias', 'dijo que paga el viernes 9', 'quedo de pagar el otro sab',
    'quedo de pagar el sabado de la otra semana', 'dijo que paga el proximo viernes', 'dijo que paga el viernes q viene', 'quedo de depositar el martes pasado',
    'dijo q paga el vie o sab', 'quedo de pagar el sab o el lunes', 'quedo de dar abono el sab si no el lunes', 'dijo q deposita mñn o el sab', 'va a pagar el sab o a mas tardar el lunes']
    .map(n => [n, r => sinFijoR5(r) && !r.cuando]),
  ['quedo de pagar hoy o mñn', r => sinFijoR5(r) && !r.cuando, { hora: 10 }],
  ['pidio q pasara el lunes 12', r => sinFijoR5(r) && !r.cuando, { dia: 'lunes', fecha: '2026-10-05', hora: 10 }],
  ['dijo q el sab 3 paga', r => sinFijoR5(r) && !r.cuando, { dia: 'lunes', fecha: '2026-10-05', hora: 10 }],
  ['pidio que le marcara el proximo jueves', r => !r.cuenta],
  ['pide q le espere hasta el otro lunes', r => !r.cuando],
  ['dijo que paga el viernes 2', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'mañana'],
  ['dijo que el proximo sabado paga', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['quedo de pagar ayer, todavia nada', r => r.acuerdo === 'Ayer quedamos en un abono.'],
  ['quedo de pagar el lunes y no pago', r => r.acuerdo === 'El lunes quedamos en un abono.']]);
const x9 = armar({ contexto: 'dijo que paga el viernes 9' });
const r9 = G.validarSalidaIA(`${x9.gestor.fijas.join(' ')} Como me comentó que el viernes 9 podría dar su abono, ese día con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora, ${x9.gestor.cierre}`,
  { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true, cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente), gestor: { ...x9.gestor, clave: '' } });
ok(!malR5d.length && r9.ok, '«el sábado pasado», «ayer», «el otro sábado», «el viernes 9», «el vie o sab»: texto, sin día afirmado ni exigido (la revisión deja pasar «el viernes 9»); «el viernes 2», «el próximo sábado», sí', [...malR5d, r9.ok ? '' : r9.resumen].filter(Boolean).join(' · '));
// Lo que paga a otros con su verbo no es su abono: texto. «Paga al rato», «paga
// seguro», «a su cuenta» y la razón («porque el sábado paga la luz»), sí.
const malR5o = malDe2([
  ...['dijo q el sab paga la renta', 'dice q hoy paga coppel', 'dice q el viernes paga el carro', 'dice q hoy le deposita a Juan', 'dijo que primero tiene que pagar a coppel',
    'va a pagar el carro el vie', 'dice q el sab paga la renta y no le queda']
    .map(n => [n, r => sinFijoR5(r) && !r.cuando]),
  ['dijo q mñn paga al de la tienda', r => !atrib(r) && !r.cuando],
  ['dijo que paga al rato', r => r.fijo && r.fijo.id === 'comento'],
  ['dijo que el sabado paga seguro', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el sábado'],
  ['dijo que mañana deposita a su cuenta', r => r.fijo && r.fijo.id === 'deposito'],
  ['dice que paga el lunes porque el sabado paga la luz', r => r.fijo && r.fijo.id === 'comento' && r.cuando.dia === 'el lunes']]);
ok(!malR5o.length, '«el sábado paga la renta», «hoy paga coppel», «le deposita a Juan»: texto, sin «su abono»; «paga al rato», «a su cuenta», sí', malR5o.join(' · '));
// Lo que el gestor dijo, recordó o preguntó («recordándole», «para recordarle»,
// «preguntándole si», «le mencioné», «le dige», «le pregunto si»): texto.
const malR5g = malDe2(['le mande msj recordandole q hoy paga', 'le marque para recordarle que mañana paga', 'le escribi preguntandole si hoy deposita',
  'le marque preguntandole si quiere q pase hoy', 'le mande whats preguntandole si queria info', 'le escribi recordandole q el lunes paga y no pago',
  'le mencione q el sab da su abono', 'le dige q mñn paga', 'le pregunto si hoy paga', 'le explicaba q el sab paga'].map(n => [n, sinAtrib4]));
ok(!malR5g.length, '«recordándole que hoy paga», «preguntándole si quiere que pase», «le mencioné», «le dige»: texto, sin «Como me comentó / me pidió»', malR5g.join(' · '));
// La promesa ya cumplida, sin acento («y sí pagó», «ya me pagó», «sí cumplió», «ya
// lo hizo», «ya me mandó foto»): no sigue abierta. «No cumplió», «nunca me pagó», sí caen.
const malR5bc = malDe2([
  ...['quedo de pagar el lunes y si cumplio', 'quedo de dar abono el lunes, ya me pago', 'dijo q hoy pagaba y si pago', 'quedo de depositar hoy y ya lo hizo', 'dijo que hoy deposita, ya me mando foto']
    .map(n => [n, r => sinFijoR5(r) && !r.cuando]),
  ['quedo de pagar el lunes y no cumplio', r => r.acuerdo === 'El lunes quedamos en un abono.'],
  ['quedo de pagar el lunes, nunca me pago', r => r.acuerdo === 'El lunes quedamos en un abono.']]);
ok(!malR5bc.length, '«quedó de pagar el lunes y sí cumplió», «ya me pagó», «ya lo hizo»: texto, sin «El lunes puedo pasar»; «no cumplió», «nunca me pagó», la promesa cae', malR5bc.join(' · '));
// La entrada «le escribí <fecha>» solo con tu verbo o con nada más que el silencio:
// «me escribió / me marcó el lunes», «el despacho le marcó», «le dejé recado», «lo
// vi», «el lunes contestó, ya no»: sin fecha. «No contesta desde el lunes», sí.
const malR5i = malDe2([
  ...['me escribio el lunes y no contesta', 'me marco el lunes y no ha contestado', 'el lunes me dejo plantado y no contesta', 'el despacho le marco el lunes y no contesta',
    'el lunes lo vi en el mercado y no contesta', 'le deje recado el lunes no contesta', 'el lunes vino a pagar 200 ya no contesta', 'el lunes contesto ya no contesta',
    'mi compa le escribio el lunes y nada'].map(n => [n, r => r.cats.includes('noContesta') && !r.intento]),
  ['no contesta desde el lunes', r => r.intento === 'el lunes'],
  ['no me contesto el 22 de septiembre', r => r.intento === 'el martes 22 de septiembre'],
  ['sin respuesta desde el martes', r => r.intento === 'el martes'],
  ['le marque el lunes y no contesta', r => r.intento === 'el lunes' && r.llamada]]);
ok(!malR5i.length, '«me escribió el lunes y no contesta», «el despacho le marcó el lunes», «le dejé recado el lunes»: la entrada no dice «le escribí el lunes»; «no contesta desde el lunes», sí', malR5i.join(' · '));
// La hora o la parte del día que dio: «hoy en la tarde» va con su tarde; «después
// de las 5», «5pm», «tipo 5», «saliendo de trabajar»: texto (sin «a qué hora»).
const malR5h = malDe2([
  ['dijo que hoy en la tarde paga', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.franja === 'en la tarde', { hora: 10 }],
  ['dijo q hoy paga en la noche', r => r.fijo && r.fijo.id === 'comento' && r.cuando && r.cuando.franja === 'en la noche', { hora: 10 }],
  ...['quedo de pagar hoy despues de las 5', 'dijo q el sab paga 5pm', 'mñn paga despues de las 5', 'quedo de pagar hoy tipo 5', 'dijo que el sab paga a eso de las 5', 'quedo de pagar hoy saliendo de trabajar']
    .map(n => [n, r => sinFijoR5(r) && !r.cuando, { hora: 10 }])]);
ok(!malR5h.length, '«hoy en la tarde paga»: el paso va en la tarde; «después de las 5», «5pm», «saliendo de trabajar»: texto, sin pedirle la hora que ya dio', malR5h.join(' · '));
// Lo que pidió para otro momento va como texto y no se le cita: el modelo
// escribía «Como me había pedido que pasara el finde, le aviso que hoy…» (2 de 2
// en el modelo real, y la v429 igual). Lo que pidió para hoy sí va.
const revCita = (n, t) => { const x = armar({ contexto: n }); return G.validarSalidaIA(`${x.gestor.fijas.join(' ')} ${t}, ${x.gestor.cierre}`, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita',
  permitirCifras: true, cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, CLIENTE.numCliente), gestor: { ...x.gestor, clave: '' } }).ok; };
// (v466 · Con PIDE_REQUERIDO, sin la zona ni el parcial, que ya son de fondo.)
const AVISO_HOY = P.PIDE_REQUERIDO ? 'Hoy le escribo para darle seguimiento a su cuenta, si tiene oportunidad de hacer su pago puedo pasar a su domicilio a recibirlo'
  : 'Le aviso que hoy me toca andar por su zona, si tiene oportunidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo';
const minus1 = t => t[0].toLowerCase() + t.slice(1);
ok(!revCita('pidio que pasara el finde', 'Como había pedido que pasara el finde, ' + minus1(AVISO_HOY))
   && !revCita('pidio que le escribiera a fin de mes', 'Como me pidió que le escribiera a fin de mes, ' + minus1(AVISO_HOY))
   && revCita('pidio que pasara el finde', AVISO_HOY) && revCita('pidio que le escribiera a fin de mes', AVISO_HOY)
   && !leer('Me pidió contactarla hoy').prohibir.some(p => /otro momento/.test(p.txt)) && !leer('pidio que pasara').prohibir.some(p => /otro momento/.test(p.txt)),
   '«pidió que pasara el finde / que le escribiera a fin de mes» (texto): no se le cita con «como me pidió que…»; lo pedido para hoy no se toca');

// «Detallado» con la oración propia de la nota también lleva su segundo punto
// (CAMBIOS-v424: base, trato, ángulo y segundo punto). Sin él salía casi del largo
// del Normal (modelo real: 63-67 palabras contra 86). Solo uno que no la contradiga:
// nada de «antes de pasar» con lo que no ofrece pasar, ni «usted me dice la hora».
// (v466 · Con PIDE_REQUERIDO «no tiene que ser completo» ya no va —es el parcial—: a «me confirma», «me
// avisa por aquí» y «cuando deposite» no les queda segundo punto, y el Detallado dice el ángulo en más de una.)
const SEG_OK = P.PIDE_REQUERIDO ? { comento: ['confirmo'], confirma: [], quedia: ['confirmo'], finde: ['confirmo'], liquidar: ['confirmo'], poraqui: [], deposito: [] }
  : { comento: ['confirmo', 'completo'], confirma: ['completo'], quedia: ['confirmo', 'completo'], finde: ['confirmo', 'completo'],
  liquidar: ['confirmo'], poraqui: ['completo'], deposito: ['completo'] };
const SEG_TXT = { confirmo: /antes de (pasar|llegar) le mando mensaje/i, completo: /completo/i, horausted: /a qué hora le es más fácil|la hora y ahí estoy/i };
const malSeg = [];
for (const [n, ang] of [['Me comentó que hoy pagaría', 'comento'], ['queda de dar abono el sabado', 'comento'], ['dijo que me paga pero no dijo cuando', 'comento'],
  ['pidio que pasara hoy en la tarde', 'confirma'], ['pide q le espere hasta la otra semana', 'quedia'], ['solo los fines de semana esta en su casa', 'finde'],
  ['quiere liquidar, pregunto si hay descuento', 'liquidar'], ['no quiere que pase a su casa', 'poraqui'], ['dijo que hoy deposita', 'deposito'],
  ['Me pidió revisar si había alguna oferta el día de hoy', 'revisando']])
  for (let k = 0; k < 4; k++) {
    const x = armar({ contexto: n, extension: 'detallado' }, { cliente: k % 2 ? CLIENTA : CLIENTE }, new Date(JUEVES.getTime() + k * 864e5 - 4 * 3600e3));
    // (el sábado y el domingo, «solo los fines de semana» no lleva oración: ese día sí está)
    if (x.gestor.angulo !== ang) { if (!(ang === 'finde' && k >= 2)) malSeg.push(`«${n}» día ${k}: ángulo ${x.gestor.angulo}`); continue; }
    const sec2 = secc(x.systemPrompt, 'El segundo punto');
    const cual = Object.keys(SEG_TXT).find(id => SEG_TXT[id].test(sec2));
    if (ang === 'revisando' || !SEG_OK[ang].length ? !!sec2 : !(cual && SEG_OK[ang].includes(cual))) { malSeg.push(`«${n}» día ${k}: segundo ${cual || (sec2 ? '?' : 'ninguno')}`); continue; }
    const t = mensajeObediente(x.systemPrompt, {});
    const r = G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
      cifrasEsperadas: G.cifrasAutorizadasIA(518, 0, (k % 2 ? CLIENTA : CLIENTE).numCliente, 0, '', ...(x.gestor.cifrasExtra || [])), gestor: x.gestor });
    if (!r.ok) malSeg.push(`«${n}» día ${k}: ${r.resumen}`);
  }
ok(!malSeg.length, '«Detallado» con la oración de la nota: lleva su segundo punto (el que va con ella) y el obediente pasa la revisión; «lo estoy revisando», sin él', malSeg.slice(0, 3).join(' · '));

// ── F · el interruptor ───────────────────────────────────────────────
console.log('\n── F · LECTORES_NOTA en false = la v429 ──');
// Las copias viven fuera del repo (no se cuelan en un commit); sus imports
// apuntan al www/ de aquí.
const TMP = mkdtempSync(join(tmpdir(), 'nota-del-gestor-'));
const copia = (nombre, texto) => {
  mkdirSync(join(TMP, 'lib'), { recursive: true });
  const f = join(TMP, 'lib', nombre);
  // Lo de www/ y, desde que prompt-gestor importa sus hermanos de netlify/lib (estrategias-cobranza.mjs,
  // PR #60), también esos: la copia vive en otra carpeta y el «./» ya no los encontraba. (v483: el
  // PR #60 se retiró y ya no importa ninguno; la regla se queda por si vuelve a hacerlo.)
  writeFileSync(f, texto.replace(/'\.\.\/\.\.\/www\//g, `'${pathToFileURL(join(RAIZ, 'www')).href}/`)
    .replace(/from '\.\//g, `from '${pathToFileURL(join(RAIZ, 'netlify/lib')).href}/`));
  return import(pathToFileURL(f).href);
};
try {
  const actual = readFileSync(join(RAIZ, 'netlify/lib/prompt-gestor.mjs'), 'utf8');
  let v429 = '';
  const sinHistoria = process.argv.includes('--sin-historia');
  if (!sinHistoria) try { v429 = execFileSync('git', ['show', 'bbc2c5f:netlify/lib/prompt-gestor.mjs'], { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { v429 = ''; }
  // (v466 · Contra la v429, también sin su pago ni la zona: PIDE_REQUERIDO en false.)
  const apagado = actual.replace('export const LECTORES_NOTA = true;', 'export const LECTORES_NOTA = false;')
    .replace("export const PIDE_REQUERIDO = true && process.env.CONVAU_REQUERIDO !== 'apagado';", 'export const PIDE_REQUERIDO = false;');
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
  // (v466 · El mutante, sin la v466: con ella la zona y el parcial son de fondo y taparían lo que caza la nota.)
  const L466 = "export const PIDE_REQUERIDO = true && process.env.CONVAU_REQUERIDO !== 'apagado';";
  ok(actual.includes(L466), 'la línea del interruptor de la v466 existe');
  const MUT = await copia('mutante.mjs', actual.replace(linea, '').replace(L466, 'export const PIDE_REQUERIDO = false;'));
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
