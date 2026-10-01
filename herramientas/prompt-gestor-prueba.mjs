// ─────────────────────────────────────────────────────────────────────
// prompt-gestor-prueba.mjs — el prompt del gestor (v423) en producción.
//
// netlify/lib/prompt-gestor.mjs arma el mensaje de cobranza de la ficha como
// lo escribe Angel (PLAN-MENSAJES.md) y armar-prompt.mjs lo usa detrás de
// PROMPT_V3. Esto comprueba, sin red y sin Gemini:
//   A · cuándo aplica y cuándo sigue el prompt de siempre (y por el handler)
//   B · la base que se copia: entrada por tipo, nombre, trato, monto, número
//   C · la variedad: otro ángulo cada día, nunca los de sus últimos mensajes,
//       la combinación ángulo+cierre no vuelve antes de 15 días
//   D · el tipo de cliente desde los datos (molesto, no contesta, le cuesta)
//   E · la revisión (vGestor): pasa lo bueno y caza cada fallo plantado; el
//       teléfono, que no manda opciones.gestor, no la corre
//   F · el modo final: Gemini simulado escribe mal, la segunda vuelta lleva
//       el motivo y el texto final es el corregido
//
// Uso: node herramientas/prompt-gestor-prueba.mjs      (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const de = r => pathToFileURL(join(RAIZ, r)).href;
process.env.GEMINI_API_KEY = 'clave-de-prueba';
delete process.env.CONVAU_PROMPT_V3;

const P = await import(de('netlify/lib/prompt-gestor.mjs'));
const G = await import(de('www/ia-guardrail.js'));
const E = await import(de('www/ia-entrada.js'));
const { handler } = await import(de('netlify/functions/armar-prompt.mjs'));

let problemas = 0, comprobaciones = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));

const CLIENTE = { nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-1774740', cuotaSemanal: 518,
                  numeroPagos: 52, pagosRealizados: 9, tipo: 'convenio', diaPago: 'Sábado' };
const OPC = { variante: 'ficha', etapa: 'visita', objetivo: 'hoy', relacion: 'deudor', incluirMonto: true,
              montoManual: 518, nombreGestor: 'Angel Ubaldo', perfil: 'regular' };
const entrada = (o = {}, extra = {}) => ({ tipo: 'cobranza', cliente: { ...CLIENTE, ...(extra.cliente || {}) },
  opciones: { ...OPC, ...o }, memoria: { ...(extra.memoria || {}) } });
const AHORA = new Date('2026-10-01T15:00:00Z');   // 9:00 en Monterrey

// ── A ───────────────────────────────────────────────────────────────
console.log('\n── A · cuándo aplica ──');
ok(!!P.armarGestorIA(entrada(), { ahora: AHORA }), 'ficha · deudor · visita · que pague hoy → prompt del gestor');
ok(!!P.armarGestorIA(entrada({ etapa: 'seguimiento' }), { ahora: AHORA }), 'seguimiento → prompt del gestor');
ok(!!P.armarGestorIA(entrada({ solucion: 'auto' }), { ahora: AHORA }), 'con la alternativa en automático → prompt del gestor');
for (const [o, qué] of [[{ etapa: 'notificacion' }, 'notificación formal'], [{ solucion: 'plan' }, 'una «Alternativa a ofrecer» elegida'],
                        [{ relacion: 'referencia' }, 'recado a una referencia'], [{ variante: 'libre' }, 'número libre'],
                        [{ variante: 'v2' }, 'panel v2'], [{ oferta: 'Liquida con $3,000' }, 'oferta del PAX'],
                        [{ montoPropuesto: 300 }, 'pago sugerido'], [{ lineas: 5 }, 'líneas exactas']]) {
  ok(P.armarGestorIA(entrada(o), { ahora: AHORA }) === null, qué + ' → el prompt de siempre');
}
ok(P.armarGestorIA({ ...entrada(), tipo: 'negociacion' }) === null, 'otro tipo (negociación) → no aplica');
for (const [o, qué] of [[{ tono: 'alta' }, 'Presión «Alta»'], [{ extension: 'corto' }, 'Extensión «Corto»'], [{ extension: 'detallado' }, 'Extensión «Detallado»'],
                        [{ contexto: 'dice q ya pago el sabado' }, 'la nota dice que ya pagó'], [{ contexto: 'ya deposito, mando el comprobante' }, 'la nota dice que ya depositó']]) {
  ok(P.armarGestorIA(entrada(o), { ahora: AHORA }) === null, qué + ' → el prompt de siempre');
}
for (const [o, qué] of [[{ tono: 'suave' }, 'Presión «Suave»'], [{ tono: 'media' }, 'Presión «Media»'], [{ extension: 'normal' }, 'Extensión «Normal»'],
                        [{ contexto: 'cobra los viernes' }, 'una nota cualquiera'], [{ contexto: 'quedo de pagar el viernes' }, '«quedó de pagar el viernes» (no es «ya pagó»)']]) {
  ok(!!P.armarGestorIA(entrada(o), { ahora: AHORA }), qué + ' → prompt del gestor');
}
const pedir = async body => JSON.parse((await handler({ httpMethod: 'POST', body: JSON.stringify(body) })).body);
const sp1 = await pedir({ ...entrada(), solo_prompt: true });
ok(!!sp1.gestor && /## Ángulo de este mensaje/.test(sp1.systemPrompt), 'por el handler: ficha de visita sale con el prompt del gestor');
ok(Array.isArray(sp1.palancas) && sp1.palancas.length === 1 && sp1.palancas[0].startsWith('gestor:'), 'devuelve su palanca «gestor:<ángulo>» para la memoria');
const sp2 = await pedir({ ...entrada({ etapa: 'notificacion' }), solo_prompt: true });
ok(!sp2.gestor && !/## Ángulo de este mensaje/.test(sp2.systemPrompt), 'por el handler: la notificación sale con el de siempre');

// ── B ───────────────────────────────────────────────────────────────
console.log('\n── B · la base ──');
const fijas = (o, extra, tipoForzado) => {
  const e = entrada(o, extra);
  const c = P.casoGestorIA(e);
  if (tipoForzado) c.tipo = tipoForzado;
  return P.promptGestor(c, { gestor: 'Angel Ubaldo', ahora: AHORA }).fijas;
};
const f1 = fijas();
ok(f1[0] === 'Hola, buenos días, señor Francisco.', 'entrada: «Hola, buenos días, señor Francisco.» (primer nombre)', f1[0]);
ok(f1[1] === 'Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca.', 'presentación sin Controla Mx', f1[1]);
ok(f1[2] === 'Su cuenta (01-01-09300-1774740) tiene un atraso de $518.', 'cuenta y atraso', f1[2]);
ok(f1.length === 3, 'ruta de hoy: sin la frase del comprobante');
ok(fijas({ etapa: 'seguimiento' })[3] === 'Si ya pagó, me manda su comprobante por favor.', 'seguimiento: agrega el comprobante');
ok(fijas({}, {}, 'noContesta')[0] === 'Buenos días, señor Francisco, le escribo otra vez por su crédito de Banco Azteca.', 'no contesta: «le escribo otra vez por su crédito de Banco Azteca»');
ok(fijas({}, {}, 'molesto')[0] === 'Buenos días, señor Francisco, disculpe la molestia.', 'le molesta: «disculpe la molestia»');
ok(fijas({ incluirMonto: false })[2] === 'Le escribo por su cuenta (01-01-09300-1774740).', 'casilla del monto apagada: sin monto');
ok(fijas({ montoManual: 0 })[2] === 'Le escribo por su cuenta (01-01-09300-1774740).', 'sin monto del PAX: no escribe el saldo del convenio como atraso');
ok(fijas({ incluirMonto: false }, {}, 'noContesta')[2] === 'Es por su cuenta (01-01-09300-1774740).', 'no contesta sin monto: no repite «le escribo»');
ok(fijas({}, { cliente: { nombre: 'XYZ QWERTY' } })[0] === 'Hola, buenos días.', 'nombre que no se sabe separar: saluda sin nombre ni trato', fijas({}, { cliente: { nombre: 'XYZ QWERTY' } })[0]);
// El trato lo decide tratoIA (ia-nucleo.js) y calla si no está seguro: «María»
// también es de hombre (José María). El nombre sale como viene en la cartera.
ok(fijas({}, { cliente: { nombre: 'MARIA GUADALUPE TORRES SALAS' } })[0] === 'Hola, buenos días, Maria Guadalupe.',
   'compuesto que se dice junto: «Maria Guadalupe», sin trato si tratoIA no está seguro', fijas({}, { cliente: { nombre: 'MARIA GUADALUPE TORRES SALAS' } })[0]);
ok(fijas({}, { cliente: { nombre: 'KENIA JUDITH RUVALCABA HERNANDEZ' } })[0] === 'Hola, buenos días, señorita Kenia.',
   'clienta: «señorita Kenia» (el trato de Angel)', fijas({}, { cliente: { nombre: 'KENIA JUDITH RUVALCABA HERNANDEZ' } })[0]);
for (const [pila, esperado] of [['Francisco Javier', 'Francisco'], ['José Luis', 'José Luis'], ['Juan Carlos', 'Juan Carlos'],
                                ['María de Lourdes', 'María de Lourdes'], ['Kenia Judith', 'Kenia'], ['Rosa', 'Rosa']]) {
  ok(P.nombreParaSaludarIA(pila) === esperado, `nombre para saludar: «${pila}» → «${esperado}»`, P.nombreParaSaludarIA(pila));
}
ok(fijas({ incluirMonto: false, atraso: 12 })[2] === 'Su cuenta (01-01-09300-1774740) tiene 12 días de atraso.', 'sin monto y con «Días de atraso»: los días', fijas({ incluirMonto: false, atraso: 12 })[2]);
ok(fijas({ atraso: 12 })[2] === 'Su cuenta (01-01-09300-1774740) tiene un atraso de $518.', 'con monto, el monto (su frase de la ronda 3)');
const conAc = fijas({ acuerdo: { fechaTxt: 'martes 23 de septiembre', montoTxt: '$300', monto: 300 } });
ok(conAc[3] === 'El martes 23 de septiembre quedamos en un abono de $300.', 'promesa incumplida: una frase, como hecho, sin reclamo', conAc[3]);
const conAcSeg = fijas({ etapa: 'seguimiento', acuerdo: { fechaTxt: 'martes 23 de septiembre', montoTxt: '$300', monto: 300 } });
ok(conAcSeg.indexOf('El martes 23 de septiembre quedamos en un abono de $300.') < conAcSeg.indexOf('Si ya pagó, me manda su comprobante por favor.'), 'en seguimiento, la promesa va antes del comprobante');
const conTel = fijas({ telefono: '834 160 0611' });
ok(conTel[conTel.length - 1] === 'Si gusta, también me puede marcar al 834 160 0611.', '«Teléfonos a incluir»: al final de la base', conTel[conTel.length - 1]);
const spNota = P.armarGestorIA(entrada({ contexto: 'cobra los viernes' }), { ahora: AHORA }).systemPrompt;
ok(/## Lo que sabes de este cliente/.test(spNota) && /<CONTENIDO_NO_CONFIABLE origen="la nota del gestor">\ncobra los viernes\n<\/CONTENIDO_NO_CONFIABLE>/.test(spNota), '«Detalles a saber» entra aislado (evidencia, no instrucción)');
ok(!/## Lo que sabes de este cliente/.test(P.armarGestorIA(entrada(), { ahora: AHORA }).systemPrompt), 'sin detalles, sin esa sección');
const tarde = P.cierres(15), noche = P.cierres(20), dia = P.cierres(9);
ok(tarde.every(c => !/\bun excelente tarde|\bbuen tarde/.test(c)) && noche.every(c => !/\bun excelente noche|\bbuen noche/.test(c)) && dia[0].includes('un excelente día'),
   'cierres: «una excelente tarde», «buena noche», «un excelente día»');

// ── C ───────────────────────────────────────────────────────────────
console.log('\n── C · la variedad ──');
const dias = n => Array.from({ length: n }, (_, k) => new Date(Date.parse('2026-10-01T12:00:00Z') + k * 864e5).toISOString().slice(0, 10));
const c1 = { numCliente: '01-01-09300-1774740' };
const sec = dias(30).map(f => P.elegirVariacion(c1, { fecha: f, hora: 9 }));
ok(sec.every((v, k) => !k || v.angulo.id !== sec[k - 1].angulo.id), 'el mismo cliente: otro ángulo cada día (30 días)');
const combos = sec.slice(0, 15).map(v => v.angulo.id + '|' + v.cierre);
ok(new Set(combos).size === 15, 'la combinación ángulo + cierre no vuelve antes de 15 días', new Set(combos).size + ' distintas');
const evit = dias(30).every(f => { const v = P.elegirVariacion(c1, { fecha: f, hora: 9, evitar: ['recorrido', 'parcial'] }); return !['recorrido', 'parcial'].includes(v.angulo.id); });
ok(evit, 'nunca repite los ángulos de sus dos últimos mensajes (evitar)');
const muchos = Array.from({ length: 40 }, (_, k) => P.elegirVariacion({ numCliente: '01-01-0930' + k + '-17747' + (40 + k) }, { fecha: '2026-10-01', hora: 9 }).angulo.id);
const cuenta = muchos.reduce((a, x) => (a[x] = (a[x] || 0) + 1, a), {});
ok(Object.keys(cuenta).length === P.ANGULOS.length && Math.max(...Object.values(cuenta)) <= 16, 'clientes distintos el mismo día se reparten entre los cinco ángulos', JSON.stringify(cuenta));
const mem = { palancasGastadas: ['reciprocidad', 'gestor:recorrido', 'gestor:aviso'] };
const conMem = dias(10).map(f => P.armarGestorIA(entrada({}, { memoria: mem }), { ahora: new Date(f + 'T15:00:00Z') }).gestor.angulo);
ok(conMem.every(a => a !== 'recorrido' && a !== 'aviso'), 'por la memoria: las palancas «gestor:…» guardadas se evitan', conMem.join(','));
const anteriores = '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — NO SUENES IGUAL] x:\n· "Hola, buenos días, señor Francisco. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta (01-01-09300-1774740) tiene un atraso de $518. Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo, quedo al pendiente de su respuesta, que tenga excelente día!"';
const spAnt = P.armarGestorIA(entrada({}, { memoria: { misMensajes: anteriores } }), { ahora: AHORA }).systemPrompt;
ok(/## Lo que ya le mandaste/.test(spAnt) && /- Hoy ando trabajando por su zona/.test(spAnt) && !/- Hola, buenos días, señor Francisco\. Mi nombre/.test(spAnt),
   'sus mensajes anteriores entran sin la base (solo la oración libre)');

// ── D ───────────────────────────────────────────────────────────────
console.log('\n── D · el tipo de cliente ──');
ok(P.casoGestorIA(entrada()).tipo === 'normal', 'sin señales → contesta normal');
ok(P.casoGestorIA(entrada({ contexto: 'Se molesta cuando le escribo' })).tipo === 'molesto', '«detalles» con «se molesta» → le molesta');
ok(P.casoGestorIA(entrada({ contexto: 'no le gusta que le mande mensajes' })).tipo === 'molesto', '«no le gusta que le mande mensajes» → le molesta');
ok(P.casoGestorIA(entrada({}, { memoria: { sinRespuesta: 2 } })).tipo === 'noContesta', 'dos mensajes seguidos sin respuesta → no contesta');
ok(P.casoGestorIA(entrada({}, { memoria: { sinRespuesta: 1 } })).tipo === 'normal', 'uno sin respuesta todavía no');
ok(P.casoGestorIA(entrada({ perfil: 'batallozo' })).tipo === 'noPuede', 'calidad de pago «batallozo» → le cuesta pagar');
ok(P.casoGestorIA(entrada({ contexto: 'no contesto los de ayer' })).tipo === 'noContesta', '«no contestó los de ayer» en detalles → no contesta (la ayuda del campo lo promete)');
ok(P.casoGestorIA(entrada({ contexto: 'lleva 3 sin abrir' })).tipo === 'noContesta', '«lleva 3 sin abrir» → no contesta');
const T = (q, h) => ({ quien: q, texto: 'x', fecha: h });
ok(E.sinRespuestaDesdeIA([T('gestor', 1), T('cliente', 2), T('gestor', 3), T('gestor', 4)]) === 2, 'sinRespuestaDesdeIA: cuenta los del gestor desde la última respuesta');
ok(E.sinRespuestaDesdeIA([T('gestor', 1), T('cliente', 2)]) === 0 && E.sinRespuestaDesdeIA([]) === 0, 'sinRespuestaDesdeIA: con respuesta al final o sin historial, 0');

// ── E ───────────────────────────────────────────────────────────────
console.log('\n── E · la revisión (vGestor) ──');
const armado = P.armarGestorIA(entrada(), { ahora: AHORA });
const g = armado.gestor;
const base = g.fijas.join(' ');
const libreBueno = {
  recorrido: 'Actualmente me encuentro recorriendo la zona, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo',
  parcial: 'Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo',
  aviso: 'Hoy voy a pasar por su zona y quise avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y paso a su domicilio a recibirlo',
  saludo: 'Es un gusto saludarlo de nuevo, hoy ando por su zona y si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo',
  programado: 'Hoy tengo programado pasar por su zona, si tiene oportunidad de dar un abono o un parcial, con gusto paso a su domicilio a recibirlo',
}[g.angulo];
const bueno = `${base} ${libreBueno}, ${g.cierre}`;
const opcRev = { contexto: 'mensajes', relacion: 'deudor', situacion: 'visita', permitirCifras: true,
                 cifrasEsperadas: G.cifrasAutorizadasIA(518, 518, 518, 0, CLIENTE.numCliente), gestor: g };
const rev = t => G.validarSalidaIA(t, opcRev);
const r0 = rev(bueno);
ok(r0.ok && !r0.criticos.length, 'un mensaje como los que aprobó pasa sin críticos', r0.resumen);
ok(!r0.avisos.some(a => a.id === 'cierre'), '«quedo pendiente de su respuesta» ya cuenta como cierre que pide respuesta');
const plantados = [
  ['sin la entrada', bueno.replace(g.fijas[0], 'Hola.'), /tal cual/],
  ['con la presentación cambiada', bueno.replace('gestor de cobranza de Banco Azteca', 'de Controla Mx'), /tal cual/],
  ['sin el cierre', bueno.replace(g.cierre, 'saludos!'), /termina con/],
  ['con pregunta para cobrar', bueno.replace(', ' + g.cierre, ', ¿cree que hoy pueda abonar algo? ' + g.cierre), /preguntes/],
  ['sin lo del ángulo', `${base} Hoy puedo pasar a su domicilio a recibir su abono, ${g.cierre}`, /ángulo/],
  ['con «sector»', bueno.replace('su domicilio', 'su domicilio en su sector'), /sector/],
  ['con intereses inventados', bueno.replace('a recibirlo', 'a recibirlo para que no le cobren intereses'), /intereses/],
  ['con «ayudarle»', bueno.replace('a recibirlo', 'a recibirlo para ayudarle'), /ayudarle/],
];
for (const [qué, texto, rx] of plantados) {
  const r = rev(texto);
  const c = r.criticos.find(x => x.id === 'gestor');
  ok(!!c && rx.test(c.detalle), 'caza el mensaje ' + qué, c ? c.detalle : r.resumen);
}
const tel = G.validarSalidaIA(plantados[4][1], { ...opcRev, gestor: undefined });
ok(!tel.criticos.some(x => x.id === 'gestor'), 'sin opciones.gestor (el teléfono) la revisión no corre');
ok(!G.FRASES_AJENAS_AL_GESTOR.some(f => f.rx.test('Ando recorriendo la zona y le escribo.')), '«ando recorriendo la zona» ya no es frase prohibida (es de él)');

// ── F ───────────────────────────────────────────────────────────────
console.log('\n── F · el modo final con Gemini simulado ──');
const gem = texto => ({ candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], usageMetadata: {} });
const llamadas = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const b = JSON.parse(init.body);
  llamadas.push(b);
  const sistema = b.systemInstruction?.parts?.[0]?.text || '';
  const f = sistema.match(/^\d+\. «([^»]+)»$/gm).map(x => x.replace(/^\d+\. «|»$/g, ''));
  const cierre = (sistema.match(/termina con: «([^»]+)»/) || [])[1];
  const ang = (sistema.match(/## Ángulo de este mensaje: (.+)/) || [])[1];
  const a = P.ANGULOS.find(x => x.nombre === ang);
  // Primera vuelta: con pregunta. Segunda: como en los ejemplos.
  const texto = llamadas.length === 1
    ? `${f.join(' ')} ¿Cree que hoy pueda abonar algo? ${cierre}`
    : `${f.join(' ')} ${a.ejemplos[0]}, ${cierre}`;
  return new Response(JSON.stringify(gem(texto)), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const fin = await pedir({ ...entrada(), final: true });
globalThis.fetch = fetchReal;
ok(llamadas.length === 2, 'la primera vuelta con pregunta dispara la segunda', llamadas.length + ' llamadas');
ok(llamadas.length === 2 && /preguntes/.test(llamadas[1].systemInstruction.parts[0].text), 'la segunda vuelta lleva el motivo de vGestor');
ok(fin.final && fin.final.ok && !/[¿?]/.test(fin.final.texto) && fin.final.revision && fin.final.revision.ok, 'el texto final es el corregido y pasa la revisión', fin.final && fin.final.texto);
ok(fin.final && fin.final.opcionesRevision && fin.final.opcionesRevision.gestor && fin.final.opcionesRevision.gestor.angulo === fin.gestor.angulo,
   'la revisión recibió lo que pidió el prompt (opciones.gestor)');

// Con teléfono y promesa incumplida en la base, la revisión no los toma por cifras inventadas.
const llamadasT = [];
globalThis.fetch = async (url, init) => {
  const b = JSON.parse(init.body);
  llamadasT.push(b);
  const sistema = b.systemInstruction?.parts?.[0]?.text || '';
  const f = sistema.match(/^\d+\. «([^»]+)»$/gm).map(x => x.replace(/^\d+\. «|»$/g, ''));
  const cierre = (sistema.match(/termina con: «([^»]+)»/) || [])[1];
  const a = P.ANGULOS.find(x => x.nombre === (sistema.match(/## Ángulo de este mensaje: (.+)/) || [])[1]);
  return new Response(JSON.stringify(gem(`${f.join(' ')} ${a.ejemplos[0]}, ${cierre}`)), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const finT = await pedir({ ...entrada({ telefono: '834 160 0611', acuerdo: { fechaTxt: 'martes 23 de septiembre', montoTxt: '$300', monto: 300 } }), final: true });
globalThis.fetch = fetchReal;
ok(llamadasT.length === 1 && finT.final.ok && finT.final.revision.ok && /834 160 0611/.test(finT.final.texto) && /\$300/.test(finT.final.texto),
   'con teléfono y promesa en la base: pasa a la primera, sin «cifra que no se le dio»', finT.final && finT.final.revision && finT.final.revision.resumen);

// La tercera vuelta (solo el prompt del gestor): primera y segunda mal, tercera bien.
const llamadas3 = [];
globalThis.fetch = async (url, init) => {
  const b = JSON.parse(init.body);
  llamadas3.push(b);
  const sistema = b.systemInstruction?.parts?.[0]?.text || '';
  const f = sistema.match(/^\d+\. «([^»]+)»$/gm).map(x => x.replace(/^\d+\. «|»$/g, ''));
  const cierre = (sistema.match(/termina con: «([^»]+)»/) || [])[1];
  const a = P.ANGULOS.find(x => x.nombre === (sistema.match(/## Ángulo de este mensaje: (.+)/) || [])[1]);
  const texto = llamadas3.length < 3
    ? `${f.join(' ')} Hoy paso por su sector a recibir su abono, ${cierre}`
    : `${f.join(' ')} ${a.ejemplos[0]}, ${cierre}`;
  return new Response(JSON.stringify(gem(texto)), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const fin3 = await pedir({ ...entrada(), final: true });
globalThis.fetch = fetchReal;
ok(llamadas3.length === 3 && fin3.final.ok && fin3.final.revision.ok, 'si la segunda también falla, una tercera vuelta (solo este prompt) y sale limpio', llamadas3.length + ' llamadas');
// El teléfono (sin opciones.gestor) sigue con una sola corrección.
let vueltas = 0;
await G.revisarYCorregirIA(plantados[5][1], { ...opcRev, gestor: undefined }, async () => { vueltas++; return plantados[5][1]; });
let vueltasG = 0;
await G.revisarYCorregirIA(plantados[5][1], opcRev, async () => { vueltasG++; return plantados[5][1]; });
ok(vueltasG === 2, 'con opciones.gestor: hasta dos correcciones', vueltasG);
const tel2 = await G.revisarYCorregirIA('Hola, ¿paso por su abono?', { contexto: 'mensajes' }, async () => { vueltas++; return 'Hola, ¿paso hoy por su abono?'; });
ok(vueltas <= 1, 'sin opciones.gestor: una sola corrección, como siempre', vueltas);

console.log(`\n════ comprobaciones: ${comprobaciones} · PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
