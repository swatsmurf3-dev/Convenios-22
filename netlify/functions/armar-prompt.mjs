// netlify/functions/armar-prompt.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// Arma el prompt de cobranza del lado del servidor, importando el MISMO
// archivo que usa el teléfono: ../../www/ia-nucleo.js.
//
// No es una copia ni una reimplementación. Es literalmente el mismo
// módulo corriendo en otro lugar. Esa fue la decisión de fondo: dos
// versiones de las reglas legales de cobranza se desincronizan, y no es
// una posibilidad remota sino cuestión de tiempo. Compartiendo el
// archivo esa divergencia es imposible por construcción.
//
// ─────────────────────────────────────────────────────────────────
// PARA QUÉ SIRVE
// ─────────────────────────────────────────────────────────────────
// Es el primer paso real para sacar el motor de mensajes del WebView.
// Hoy las ~4,500 líneas de construcción de prompt viven en el teléfono;
// aquí empiezan a vivir en el servidor. Y trae un beneficio que se nota
// desde el primer día: corregir una redacción legal pasa a ser un
// despliegue de Netlify, no un APK que todos los gestores tienen que
// instalar.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ ES .mjs Y NO .js
// ─────────────────────────────────────────────────────────────────
// gemini-proxy.js es CommonJS (exports.handler) y ia-nucleo.js es un
// módulo ES. Un CommonJS no puede require() un módulo ES sin rodeos.
// Con la extensión .mjs no hay ambigüedad posible para el empaquetador:
// esto es un módulo ES y el import relativo se resuelve solo.
//
// ─────────────────────────────────────────────────────────────────
// LO QUE ESTA FUNCIÓN NO DECIDE
// ─────────────────────────────────────────────────────────────────
// No lee nada del gestor ni de su teléfono. El historial de
// conversación, la memoria de variedad y el perfil de pago viven en el
// dispositivo y VIAJAN en la petición, ya calculados. Aquí solo se
// arma texto con lo que llega — si un dato no viene, el bloque
// correspondiente simplemente no aparece, igual que en el teléfono.

import {
  SITUACIONES_V2, OBJETIVOS_V2, PRESIONES_V2, SOLUCIONES_IA, EXTENSIONES_IA,
  EXTENSIONES_V2,
  resolverSituacionV2, extensionDeV2, SIN_CONSECUENCIAS_V2, MODELOS_REDACCION,
  construirSystemPromptV2IA, construirBloqueAcuerdoIA, construirBloqueDatosIA,
  construirBloqueDatosRecadoIA, calcularSaldoConvenioIA,
  APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG, estiloAleatorioIA, bloqueHoyIA,
  ETAPAS_IA, TONOS_IA, obtenerEjemploFewShotIA, obtenerArgumentosIA,
  obtenerSemillaVariabilidadIA, construirSystemPromptSmsIA,
  obtenerConsecuenciasIA, obtenerBloqueAvanceIA, obtenerBloquePerfilIA,
  construirBloqueContextoIA, configGeneracionIA, cifraPermitidaIA, propuestaPermitidaIA,
  extensionEfectivaIA } from '../../www/ia-nucleo.js';

// El motor de negociación, en su propio archivo puro. Mismo trato que
// ia-nucleo.js: no es una copia, es el MISMO módulo que corre en el
// teléfono. Ver la cabecera de ia-nucleo-neg.js para por qué se separó.
import {
  RESPUESTAS_NEG2, EXTENSIONES_NEGOCIACION_IA,
  construirSystemPromptNegV2, construirBloqueDatosNegociacionIA,
  construirBloqueExcusaNegociacionIA, construirBloqueRamaResueltaNeg,
  construirBloqueMargenNeg, construirBloqueAlternativasNegociacionIA,
  obtenerEjemploFewShotNegociacionIA, obtenerBloquePerfilNegociacionIA,
  obtenerBloqueAvanceNegociacionIA, ESQUELETOS_NEG_IA,
} from '../../www/ia-nucleo-neg.js';

// Y el de Mensajes Directos, tercero de la familia. Mismo trato.
import {
  ESCENAS_DIR2, RESULTADOS_DIR2, MOTIVOS_DIR, ESQUELETOS_DIR, BLOQUE_REFERENCIA_DIR,
  construirSystemPromptDirV2, construirTurnosFewShotDir, construirBloqueDatosNegDir,
  obtenerAnguloDir, obtenerAlternativaDir, obtenerObjecionesDir, obtenerBeneficiosDir,
  APERTURAS_DIR_V2,
} from '../../www/ia-nucleo-dir.js';

// Y el asistente de respuesta legal. Es el que más gana con vivir en el
// servidor: el contexto del contrato y de la normativa se corrige con
// un despliegue en vez de con un APK.
import { construirPromptLegal } from '../../www/ia-nucleo-legal.js';

// Y los prompts de lectura por foto. Este es el único que NO llama a
// Gemini: devuelve solo el texto del prompt y el teléfono hace la
// llamada con la imagen. La foto no viaja hasta acá a propósito —
// mandarla por una función que se corta a los 10 segundos habría
// cambiado un problema por otro peor.
import { PROMPTS_ESCANEO } from '../../www/ia-nucleo-escaneo.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

const responder = (codigo, cuerpo) => ({
  statusCode: codigo,
  headers: CORS,
  body: JSON.stringify(cuerpo),
});

/**
 * Arma los dos prompts a partir de lo que mandó el teléfono.
 *
 * Está fuera del handler a propósito: así se puede probar sin simular
 * una petición HTTP, que es como se verificó que produce lo mismo que
 * el camino del dispositivo.
 */
export function armarCobranza(entrada) {
  const cliente = entrada.cliente || {};
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};

  // LAS DOS PANTALLAS QUE ESCRIBEN AL CLIENTE COMPARTEN ESTE CAMINO.
  //
  //   'ficha' — el mensaje desde la ficha del cliente. La solución sale
  //             del catálogo SOLUCIONES_IA que el gestor elige aparte.
  //   'v2'    — el panel de envío. Ahí no hay catálogo de soluciones: la
  //             instrucción sale del OBJETIVO.
  //
  // Se distinguen con un campo explícito y no adivinando por los datos
  // que llegan: confundir días con semanas multiplica por siete el
  // atraso que el modelo le describe al cliente, y eso sale en un
  // mensaje real.
  // 'libre' = número fuera de la cartera. Comparte TODO con 'ficha'
  // salvo que puede no traer número de cuenta: sinCuenta se lo dice al
  // constructor para que no pida un dato inexistente.
  const variante = o.variante === 'v2' ? 'v2'
                 : o.variante === 'libre' ? 'libre'
                 : 'ficha';

  // Los topes de la situación se aplican AQUÍ, con el mismo árbitro que
  // usa el teléfono. Antes no se aplicaban: el teléfono mandaba la
  // extensión y el objetivo en crudo y el servidor los usaba tal cual,
  // así que Notificación + Corto salía corta pese a que el panel decía
  // "extensión↑largo". Ver resolverSituacionV2 en ia-nucleo.js.
  const arb = resolverSituacionV2({
    etapa: o.etapa, objetivo: o.objetivo, presion: o.tono, extension: o.extension,
  });
  const sit = arb.sit;
  const pres = PRESIONES_V2.find(x => x.v === arb.presionEf) || PRESIONES_V2[1];
  const obj = OBJETIVOS_V2.find(x => x.v === arb.objetivoEf) || OBJETIVOS_V2[0];
  const sol = SOLUCIONES_IA.find(x => x.v === o.solucion) || SOLUCIONES_IA[0];

  // La solución: catálogo propio en 'ficha', derivada del objetivo en 'v2'.
  const solucionObj = variante === 'v2'
    ? { v: 'obj-' + obj.v, l: obj.l, instr: obj.solInstr }
    : sol;

  // Longitud: las líneas exactas ganan sobre la extensión, igual que en
  // el teléfono. Cada variante tiene su propio catálogo de extensiones.
  const lineas = Number(o.lineas) > 0 ? Math.round(Number(o.lineas)) : 0;
  const catExt = variante === 'v2' ? EXTENSIONES_V2 : EXTENSIONES_IA;   // 'libre' comparte catálogo con 'ficha'
  const extPorDefecto = variante === 'v2' ? EXTENSIONES_V2[1] : EXTENSIONES_IA[1];
  // ── EL PISO DE EXTENSIÓN NO SE APLICABA FUERA DE 'v2' ────────────
  // `arb.extensionEf` solo se usaba en la variante 'v2'. 'ficha' y 'libre'
  // —las DOS que manda la pantalla nativa— pasaban la extensión cruda, así
  // que Notificación formal + Corto seguía saliendo corta por este camino
  // aunque el árbitro ya hubiera dicho 'largo'.
  //
  // extensionDeV2 hace la traducción entre los dos nombres del mismo
  // escalón: el árbitro habla en 'largo' y EXTENSIONES_IA en 'detallado'.
  const ext = extensionDeV2(catExt, arb.extensionEf) || extPorDefecto;
  const extensionInstr = lineas
    ? `El mensaje debe tener exactamente ${lineas} línea${lineas === 1 ? '' : 's'} (ni más ni menos).`
    : `El mensaje debe tener ${ext ? ext.instr : '4 a 6 líneas'}.`;
  // ── EL FALLO QUE HACÍA QUE "LARGO" NUNCA FUERA LARGO ───────────────
  // Esta bandera NO se pasaba. Quedaba en false por defecto, así que el
  // constructor elegía esqueleto de cuatro partes y ejemplo de cuatro
  // líneas mientras la instrucción pedía de siete a diez. Y como este
  // camino —el servidor— es el normal y el teléfono solo el respaldo,
  // era lo que salía en producción: el teléfono sí la mandaba, así que
  // el largo únicamente funcionaba cuando Netlify fallaba.
  //
  // Hoy el constructor además deduce el nivel del propio texto de la
  // instrucción, así que esto es cinturón sobre tirantes. Se manda
  // igual: el que un olvido ya no rompa nada no es razón para repetirlo.
  const esLargo = lineas
    ? lineas >= 7
    : !!ext && (ext.v === 'largo' || ext.v === 'detallado');

  // Cifras. El monto manual manda sobre el calculado: es lo que el
  // gestor leyó en PAX, y PAX es la autoridad.
  const cuotaNum = Math.round(cliente.cuotaSemanal || 0);
  const montoManual = Number(o.montoManual) > 0 ? Math.round(Number(o.montoManual)) : 0;
  const saldoNum = montoManual > 0 ? montoManual : calcularSaldoConvenioIA(cliente);
  // v359: el pago sugerido llega YA RESUELTO desde el teléfono — en 0
  // cuando el chip está en 'requerido'. Decidirlo aquí otra vez sería la
  // segunda copia de la regla, y la que se queda atrás. Si no llega
  // —APK viejo— degrada a 0 y el prompt sale exactamente como salía.
  const montoPropuesto = (Number(o.montoPropuesto) > 0 && propuestaPermitidaIA(sit.v))
    ? Math.round(Number(o.montoPropuesto)) : 0;
  // La cifra la decide la etapa, no el chip. Ver cifraPermitidaIA en
  // ia-nucleo.js: fuera de la notificación formal el monto viaja en la
  // captura del PAX que el gestor adjunta, no en el texto.
  const incluirMonto = !!o.incluirMonto && cifraPermitidaIA(sit.v);
  // El atraso no aplica donde la situación no afirma el impago. Las dos
  // pantallas trazan esa línea en distinto lugar y AQUÍ SE RESPETA CADA
  // UNA en vez de unificarlas:
  //
  //   'ficha' excluye solo 'seguimiento'.
  //   'v2'    excluye lo que su propia situación marca con diasOk:false
  //           — que además de 'seguimiento' incluye 'promesa'.
  //
  // Unificarlas bajo diasOk se veía más limpio y era un cambio de
  // conducta encubierto: los mensajes de promesa incumplida desde la
  // ficha habrían dejado de decir el atraso, sin que nadie lo pidiera y
  // sin aparecer en ninguna pantalla.
  //
  // ── LA UNIDAD ES SIEMPRE DÍAS (v389) ──────────────────────────────
  // Hasta v388 'ficha' era la excepción: mandaba semanas, tecleadas a
  // mano, mientras 'v2' y 'libre' ya mandaban días —lo que el gestor
  // lee directo de la pantalla del PAX, según decía el propio
  // comentario que tenían esas dos—. No había una razón de negocio
  // para la diferencia, solo que 'ficha' nunca se actualizó. Con
  // clientes de ruta ahora trayendo `diasAtraso` del banco (ver
  // 7-los-archivos-del-MIC.md), esa pantalla se quedaba con el campo
  // vacío: no hay "semanas" que convertirle a un cliente de ruta, que
  // no tiene calendario de cuotas.
  //
  // La unidad ya NO se decide por variante — las tres son días — pero
  // se deja la constante (no un literal repetido) porque el aviso de
  // construirBloqueDatosIA sigue aplicando: "confundir días con
  // semanas infla el atraso percibido ~7x". Si el día de mañana una
  // pantalla nueva vuelve a mandar semanas, este es el único lugar que
  // hay que tocar, y con un nombre que lo diga.
  const unidadAtraso = 'dias';
  // v406: `sinDias` (Saber qué pasó) apaga los días en las tres variantes: su dato es el monto.
  const aplicaAtraso = !sit.sinDias && (variante === 'v2' ? sit.diasOk !== false : o.etapa !== 'seguimiento');
  const atraso = (aplicaAtraso && Number(o.atraso) > 0)
    ? Math.round(Number(o.atraso)) : 0;

  // La presión gobierna si el mensaje puede advertir algo. Cuando no
  // puede, se DECLARA la ausencia en vez de dejar el hueco: la
  // instrucción de "último aviso" remite a la lista de consecuencias, y
  // sin este bloque el modelo recibiría dos órdenes contrarias.
  // v386: obtenerConsecuenciasIA escalona 'notificacion'/'ultima' por días
  // de atraso (ver ia-nucleo.js). `atraso` y `unidadAtraso` ya están
  // resueltos arriba; la función solo entiende días, así que se convierte
  // aquí — mismo criterio que ya usa construirBloqueDatosIA para la
  // etiqueta del campo.
  const diasParaRiesgo = unidadAtraso==='dias' ? atraso : atraso*7;
  const bloqueConsecuencias = pres.consecOn
    ? obtenerConsecuenciasIA(sit.consec, diasParaRiesgo)
    : SIN_CONSECUENCIAS_V2;

  // El texto y el aislamiento salen de ia-nucleo.js, no de aquí. Este era
  // el sitio donde la nota del gestor —que en Directos puede venir del OCR
  // del PAX— entraba cruda al prompt por el camino NORMAL, mientras el
  // respaldo del teléfono sí la aislaba.
  const bloqueContexto = construirBloqueContextoIA(o.contexto);


  // ── EL ACUERDO PREVIO ────────────────────────────────────────────
  // Viaja YA RESUELTO desde el teléfono, igual que el perfil de pago:
  // el servidor no lee /compromisos, y decidir aquí qué acuerdo cuenta
  // sería una segunda copia de esa regla esperando a desincronizarse.
  //
  // Y tiene que estar: el teléfono y el servidor arman EL MISMO prompt.
  // Si aquí faltara, el mismo cliente recibiría un mensaje distinto
  // según por dónde se generó, sin que nadie lo notara — el camino del
  // servidor es el normal y el del teléfono solo el respaldo.
  const ac = o.acuerdo;
  const bloqueAcuerdo = (incluirMonto && ac && ac.fechaTxt)
    ? construirBloqueAcuerdoIA({ fechaTxt: String(ac.fechaTxt), montoTxt: String(ac.montoTxt || '') })
    : '';

  const systemPrompt = construirSystemPromptV2IA({
    // Del árbitro y no a mano: así llegan también formulasPermitidas
    // (sin ella se le prohibía "Atentamente" al mismo documento que
    // firma con "Atentamente") y la voz de documento.
    etapaObj: arb.etapaObj,
    tonoObj: { v: 'presion-' + pres.v, l: pres.l, instr: pres.tono },
    solucionObj,
    extensionInstr,
    horaLimiteLinea: String(o.horaLimite || ''),
    nombreGestor: String(o.nombreGestor || ''),
    firmaTelLinea: String(o.firmaTel || ''),
    incluirMonto,
    // El perfil se calcula en el teléfono (necesita el historial de
    // pagos) y viaja ya resuelto. null es respuesta válida: un cliente
    // de ruta no tiene perfil. perfilOff lo declara la situación: en un
    // documento formal el perfil ablanda el registro y lo desarma.
    perfilPago: arb.perfilOff ? null : (o.perfil == null ? null : o.perfil),
    bloqueConsecuencias,
    bloqueAvance: obtenerBloqueAvanceIA(cliente, incluirMonto),
    bloqueNoRepetir: String(mem.noRepetir || ''),
    // La memoria del cliente viaja en `memoria`: el servidor no tiene
    // localStorage y no puede saber qué se le escribió antes a esta persona.
    // Si no llegan —APK viejo—, degradan a vacío y el prompt sale como salía.
    bloqueMisMensajes: String(mem.misMensajes || ''),
    palancasGastadas: Array.isArray(mem.palancasGastadas) ? mem.palancasGastadas : [],
    bloqueContexto,
    // Texto crudo: el bloque lo arma el constructor, que es quien sabe
    // si el mensaje es corto, si es documento y si puede afirmar el adeudo.
    oferta: String(o.oferta || ''),
    montoPropuesto,
    bloqueAcuerdo,
    bloqueVariedad: String(mem.variedad || ''),
    cierreInstr: obj.cierre,
    esLargo,
    relacion: String(o.relacion || 'deudor'),
    // v325: quién RECIBE el recado. Si no llegara —APK viejo— degrada a
    // vacío y el constructor mantiene su regla de "no sabes su nombre",
    // que es exactamente lo que hacía antes. Ningún camino se rompe por
    // no mandarlo; lo que se rompía era mandarlo solo por el teléfono.
    nombreRef: String(o.nombreRef || ''),
    // v327: los detalles del recado, en crudo. Los clasifica el mismo
    // ia-nucleo.js que corre en el teléfono —este archivo lo importa por
    // included_files— así que las señales salen idénticas por los dos
    // caminos. Clasificar en el teléfono y mandar el resultado sería la
    // segunda copia de la regla, y la que se queda atrás.
    //
    // Si no llega —APK viejo— degrada a vacío y el recado sale como
    // salía. Ningún camino se rompe por no mandarlo.
    notaRecado: String(o.notaRecado || ''),
    sinCuenta: !!o.sinCuenta || !String((cliente && cliente.numCliente) || '').trim(),
  });

  // ── EL RECADO A UNA REFERENCIA NO RECIBE EL EXPEDIENTE ─────────
  // El systemPrompt ya salió por la salida temprana de
  // construirSystemPromptV2IA; el userPrompt tiene que salir por la
  // suya o el servidor mandaría el número de cuenta y el monto por un
  // camino que el teléfono ya cerró. Los dos lados, o ninguno.
  const userPrompt = String(o.relacion || 'deudor') === 'referencia'
    ? construirBloqueDatosRecadoIA(cliente, String(o.firmaTel || ''),
        String(o.nombreGestor || ''), String(o.nombreRef || ''))
    : construirBloqueDatosIA(
        cliente, cuotaNum, saldoNum, String(o.telefono || ''),
        String(o.nombreGestor || ''), incluirMonto, atraso, unidadAtraso,
        montoPropuesto
      );

  // Las palancas que ESTE prompt acabó usando. El teléfono las guarda como
  // gastadas para que la siguiente vuelta se apoye en otras: sin devolverlas,
  // la rotación solo tendría memoria cuando el servidor falla y contesta el
  // respaldo, que es al revés de como se usa.
  return { systemPrompt, userPrompt,
           palancas: construirSystemPromptV2IA.ultimasPalancas || [] };
}


/**
 * Arma los dos prompts del PANEL DE NEGOCIACIÓN (v2).
 *
 * Es otro mensaje, no una variante del de cobranza: postura de aliado,
 * cero consecuencias, y un triaje A/B/C que decide qué está prohibido
 * decir. Por eso tiene su propia función y su propio módulo.
 *
 * Lo que NO se decide aquí, igual que en cobranza: el perfil de pago y
 * las dos memorias (anti-repetición y variedad) se calculan en el
 * teléfono, que es el único que tiene el historial, y viajan ya
 * resueltos. Si no vienen, el bloque simplemente no aparece.
 */
export function armarNegociacion(entrada) {
  const cliente = entrada.cliente || {};
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};

  const chip = RESPUESTAS_NEG2.find(x => x.v === o.respuesta) || RESPUESTAS_NEG2[0];
  const extO = EXTENSIONES_NEGOCIACION_IA.find(e => e.v === o.extension) || EXTENSIONES_NEGOCIACION_IA[1];
  const extensionInstr = `El mensaje debe tener ${extO.instr}.`;

  const cuotaNum = Math.round(cliente.cuotaSemanal || 0);
  // El saldo llega ya resuelto por fuente (app / PAX / sin): esa
  // decisión mira el tipo de cliente y lo que el gestor tecleó, y vive
  // en el teléfono. Aquí no se recalcula para no contradecirla.
  const saldoNum = Number(o.montoManual) > 0 ? Math.round(Number(o.montoManual)) : 0;
  const incluirMonto = !!o.incluirMonto && saldoNum > 0;

  const detalle = String(o.detalle || '').trim();
  const bloqueSituacion = chip.rama
    ? construirBloqueRamaResueltaNeg(chip, detalle)
    : (detalle ? construirBloqueExcusaNegociacionIA(detalle) : '');

  // Caso A (afirma que ya pagó): no se ofrece nada. Pedirle un pago
  // sería exigirle que pague dos veces.
  const bloqueSalida = chip.rama === 'A'
    ? ''
    : construirBloqueMargenNeg(o.margen, o.ofertaPax);

  const systemPrompt = construirSystemPromptNegV2({
    bloqueSituacion,
    bloqueSalida,
    perfilPago: o.perfil == null ? null : o.perfil,
    bloqueAvance: obtenerBloqueAvanceNegociacionIA(cliente, incluirMonto),
    bloqueNoRepetir: String(mem.noRepetir || ''),
    bloqueVariedad: String(mem.variedad || ''),
    esqueleto: ESQUELETOS_NEG_IA[Math.floor(Math.random() * ESQUELETOS_NEG_IA.length)],
    estiloApertura: estiloAleatorioIA(APERTURAS_ESTILO_NEG),
    estiloCierre: estiloAleatorioIA(CIERRES_ESTILO_NEG),
    extensionInstr,
    incluirMonto,
    rama: chip.rama,
    bloqueFewShot: obtenerEjemploFewShotNegociacionIA(chip.rama === 'A' ? 'A' : (chip.rama ? 'BC' : undefined), extensionInstr),
  });

  const userPrompt = construirBloqueDatosNegociacionIA(cliente, cuotaNum, saldoNum, incluirMonto);

  return { systemPrompt, userPrompt };
}


/**
 * Arma el prompt de MENSAJES DIRECTOS (panel v2).
 *
 * Es el único de los cuatro que no devuelve `userPrompt`: manda
 * `contents`, una conversación de varios turnos con los ejemplos
 * few-shot. Por eso el handler distingue las dos formas — recortarlo a
 * un solo turno le quitaría al modelo justamente lo que le enseña el
 * registro.
 *
 * Las dos memorias (historial de la conversación y mensajes ya
 * enviados) viven en el teléfono, atadas al número, y viajan resueltas.
 */
export function armarDirecto(entrada) {
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};
  const nombre = String(o.nombre || '').trim();
  const nombreGestor = String(o.nombreGestor || '').trim();

  const esc = ESCENAS_DIR2.find(x => x.v === o.escena) || ESCENAS_DIR2[0];
  const res = RESULTADOS_DIR2.find(x => x.v === o.resultado) || RESULTADOS_DIR2[0];
  // v377 · EL CHIP DE PRESIÓN ESTABA MUERTO EN ESTE CAMINO.
  // ia-directos.js lo manda como `tono` (su línea 1118: `tono:V2D.presion`),
  // igual que armarCobranza, que ya lo traduce en su línea 138. Aquí se
  // leía `o.presion`, que el teléfono nunca envía: caía siempre en el
  // respaldo PRESIONES_V2[1] = 'media'. Y 'media' trae consecOn:true,
  // así que elegir 'suave' —el default, puesto justamente para que NO
  // advirtiera nada— salía del servidor advirtiendo. El respaldo local
  // del teléfono sí lo leía bien, de ahí que los dos caminos dieran
  // mensajes distintos.
  const pres = PRESIONES_V2.find(x => x.v === (o.tono || o.presion)) || PRESIONES_V2[1];
  const motivoObj = { v: 'escena-' + esc.v, l: esc.l, instr: esc.instr };
  const tonoObj = { v: 'presion-' + pres.v, l: pres.l, instr: pres.tono };

  // El resultado gobierna si hay oferta de dinero. 'conteste' y
  // 'agendar' no la tienen: pedir cantidad ahí espanta a la persona, y
  // esa decisión ya estaba tomada en el teléfono.
  let solucionObj, alternativaInstr;
  if (o.resultado === 'pago') {
    solucionObj = SOLUCIONES_IA.find(x => x.v === 'abono') || SOLUCIONES_IA[0];
    alternativaInstr = obtenerAlternativaDir('abono') || solucionObj.instr;
  } else {
    solucionObj = SOLUCIONES_IA[0];
    alternativaInstr = '';
  }

  const ext = EXTENSIONES_IA.find(e => e.v === o.extension);
  const extensionInstr = `El mensaje debe tener ${ext ? ext.instr : '4 a 6 líneas'}.`;

  const monto = Number(o.monto) > 0 ? Math.round(Number(o.monto)) : 0;
  const dias = Number(o.dias) > 0 ? Math.round(Number(o.dias)) : 0;
  const datosPax = [];
  if (monto) datosPax.push('monto_en_atraso: ' + monto);
  if (dias) datosPax.push('dias_de_atraso: ' + dias);

  const bloqueConsecuencias = pres.consecOn ? obtenerConsecuenciasIA('seguimiento') : '';

  const systemPrompt = construirSystemPromptDirV2({
    nombre, nombreGestor,
    firmaTelLinea: String(o.firmaTel || ''),
    escenaInstr: motivoObj.instr,
    bloqueDestinatario: o.relacion === 'referencia' ? BLOQUE_REFERENCIA_DIR : '',
    detalle: String(o.detalle || '').trim(),
    bloqueDatosPax: datosPax.length ? ('[DATOS DEL PAX]\n' + datosPax.join('\n')) : '',
    cierreResultado: res.cierre,
    presionTono: tonoObj.instr,
    bloqueConsecuencias,
    extensionInstr,
    esqueleto: ESQUELETOS_DIR[Math.floor(Math.random() * ESQUELETOS_DIR.length)],
    estiloApertura: estiloAleatorioIA(APERTURAS_DIR_V2),
    bloqueVariedad: String(mem.variedad || ''),
    bloqueNoRepetir: String(mem.noRepetir || ''),
    bloqueHistorial: String(mem.historial || ''),
    bloqueMisMensajes: String(mem.misMensajes || ''),
    objetivo: o.resultado,
    anguloDir: obtenerAnguloDir(),
    bloqueObjeciones: obtenerObjecionesDir(o.resultado),
    bloqueBeneficios: obtenerBeneficiosDir(!!bloqueConsecuencias),
  });

  // El turno del usuario, en el mismo formato que los ejemplos, para
  // que el modelo continúe el patrón.
  const extLabel = (EXTENSIONES_IA.find(e => e.v === o.extension) || {}).l || 'normal';
  const altLabel = (SOLUCIONES_IA.find(s2 => s2.v === (o.resultado === 'pago' ? 'abono' : 'auto')) || {}).l || 'automático';
  const resumenCaso = `Genera el mensaje. (motivo: ${motivoObj.l.replace(/^[^\s]+\s/, '')}; tono ${tonoObj.v}; extensión: ${extLabel}; alternativa: ${String(altLabel).replace(/^[^\s]+\s/, '')}; cliente: ${nombre}${nombreGestor ? '; gestor: ' + nombreGestor : ''})`;

  return { systemPrompt, contents: construirTurnosFewShotDir(resumenCaso), alternativaInstr };
}

/**
 * Arma el prompt de NEGOCIACIÓN DIRECTA — la respuesta a lo que
 * contestó un contacto que no está en la base.
 *
 * Reusa el system prompt de negociación completo, con dos diferencias
 * que vienen del hecho de no haber cliente registrado: sin perfil de
 * pago (no hay historial que calibrar), sin bloque de avance (no hay
 * pagos que argumentar), y el triaje A/B/C lo resuelve el modelo porque
 * no hay chips que lo fijen.
 */
export function armarNegociacionDirecta(entrada) {
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};
  const nombre = String(o.nombre || '').trim();
  const dijo = String(o.dijo || '').trim();

  const extO = EXTENSIONES_NEGOCIACION_IA.find(e => e.v === o.extension) || EXTENSIONES_NEGOCIACION_IA[0];
  const monto = Number(o.monto) > 0 ? Number(o.monto) : 0;
  const incluirMonto = !!o.incluirMonto && monto > 0;

  const systemPrompt = construirSystemPromptNegV2({
    bloqueSituacion: construirBloqueExcusaNegociacionIA(dijo),
    bloqueSalida: construirBloqueAlternativasNegociacionIA(),
    perfilPago: '',
    bloqueAvance: '',
    bloqueNoRepetir: String(mem.noRepetir || ''),
    bloqueVariedad: String(mem.variedad || ''),
    esqueleto: ESQUELETOS_NEG_IA[Math.floor(Math.random() * ESQUELETOS_NEG_IA.length)],
    estiloApertura: estiloAleatorioIA(APERTURAS_ESTILO_NEG),
    estiloCierre: estiloAleatorioIA(CIERRES_ESTILO_NEG),
    extensionInstr: `El mensaje debe tener ${extO.instr}.`,
    incluirMonto,
    rama: null,
    bloqueFewShot: obtenerEjemploFewShotNegociacionIA(),
    bloqueHistorial: String(mem.historial || ''),
    bloqueHoy: bloqueHoyIA(),
  });

  return { systemPrompt, userPrompt: construirBloqueDatosNegDir(nombre, monto, incluirMonto) };
}


/**
 * Arma el prompt de RESPUESTA LEGAL.
 *
 * Único de los cuatro que no separa system de usuario: es un solo
 * bloque de texto, tal como lo armaba el teléfono. Por eso devuelve
 * `prompt`, y el handler lo acomoda como un turno de usuario sin
 * systemInstruction — cambiarle la forma aquí cambiaría el resultado.
 */
export function armarLegal(entrada) {
  const o = entrada.opciones || {};
  const prompt = construirPromptLegal({
    mensajeCliente: String(o.mensajeCliente || '').trim(),
    tonoInstr: String(o.tonoInstr || ''),
    extensionInstr: String(o.extensionInstr || ''),
    firmaTelLinea: String(o.firmaTelLinea || ''),
  });
  return { prompt, userPrompt: prompt, systemPrompt: '' };
}


/**
 * Arma el prompt del CENTRO DE ENVÍO — los mensajes en tanda.
 *
 * Sexto y último. Es el que manda a varios clientes de un jalón, así
 * que dejarlo fuera habría significado que una corrección legal
 * aplicada a los otros cinco no llega justo al que más mensajes manda.
 *
 * El saldo se calcula aquí porque viene del convenio del propio cliente
 * y la función tiene el objeto completo; el resto del panel viaja en
 * `opciones`.
 */
export function armarSms(entrada) {
  const cliente = entrada.cliente || {};
  const o = entrada.opciones || {};

  const etapaObj = ETAPAS_IA.find(e => e.v === o.etapa) || ETAPAS_IA[0];
  const tonoObj = TONOS_IA.find(t => t.v === o.tono) || TONOS_IA[0];
  // La notificación formal no cabe en 2 a 3 líneas: su formato obligatorio
  // (título, "C. Nombre", "Presente.", firma) ya se lleva cuatro renglones
  // antes de decir nada. El panel v2 lo declara con extensionMin; la tanda
  // no tenía árbitro, y pedía corto enseñando un documento de doce líneas.
  // La notificación es un documento de doce renglones: cualquier extensión
  // por debajo de 'detallado' pide menos líneas de las que su propio
  // formato obligatorio consume, y el ejemplo que se le enseña —el
  // documento entero— desmiente la instrucción. Se sube el piso, igual
  // que hace extensionMin en el panel v2.
  const _extPedida = extensionEfectivaIA(o.etapa, o.extension);
  const ext = EXTENSIONES_IA.find(e => e.v === _extPedida) || EXTENSIONES_IA[0];

  const cuotaNum = Math.round(cliente.cuotaSemanal || 0);
  const saldoNum = calcularSaldoConvenioIA(cliente);
  // La etapa manda sobre las cifras: 'seguimiento' y 'ultima' no
  // afirman el impago, así que tampoco reciben el monto.
  const incluirMonto = etapaObj.montoDefault;
  // v386: mismo criterio que su espejo en centro-envio.js. La tanda no
  // tiene campo de atraso por gestor; la única fuente es lo que trajo la
  // importación del cliente. 'seguimiento' queda fuera por no afirmar
  // el impago.
  const diasAtrasoTanda = (o.etapa!=='seguimiento' && Number(cliente.diasAtraso)>0)
    ? Math.round(Number(cliente.diasAtraso)) : 0;

  const systemPrompt = construirSystemPromptSmsIA({
    etapaObj, tonoObj,
    extensionInstr: `El mensaje debe tener ${ext.instr}.`,
    angulo: obtenerSemillaVariabilidadIA(o.etapa),
    nombreGestor: String(o.nombreGestor || ''),
    firmaTelLinea: String(o.firmaTel || ''),
    bloqueConsecuencias: obtenerConsecuenciasIA(o.etapa, diasAtrasoTanda),
    bloqueArgumentos: obtenerArgumentosIA(),
    // El segundo argumento faltaba. El teléfono sí lo mandaba
    // (centro-envio.js), pero el servidor contesta PRIMERO y el teléfono
    // es solo respaldo — así que en operación normal "detallado" seguía
    // recibiendo el ejemplo corto, que es justo lo que se creía haber
    // corregido. La instrucción de longitud sí llegaba; el patrón de
    // referencia no.
    // Con extensionInstr el ejemplo cae dentro del rango pedido. Sin él se
    // sorteaba a ciegas y podía enseñar siete párrafos para un mensaje de dos.
    bloqueFewShot: obtenerEjemploFewShotIA(o.etapa, _extPedida === 'detallado', `El mensaje debe tener ${ext.instr}.`),
  });

  const userPrompt = construirBloqueDatosIA(
    cliente, cuotaNum, saldoNum, '', String(o.nombreGestor || ''), incluirMonto,
    diasAtrasoTanda, 'dias'
  );
  return { systemPrompt, userPrompt };
}

/**
 * Llama a Gemini con UN SOLO modelo por invocación.
 *
 * POR QUÉ UNO Y NO LA CASCADA: las funciones de Netlify se cortan a los
 * 10 segundos. Dos llamadas a Gemini en la misma invocación —el rápido
 * devuelve 429 por cuota y se reintenta con el otro— pueden sumar más
 * de eso, y entonces la función muere sin devolver nada. Con un solo
 * intento, la invocación se mantiene bien por debajo del tope.
 *
 * La cascada no se perdió: si este modelo falla, se devuelve el error y
 * el teléfono reintenta con el siguiente por su cuenta, que es como
 * funcionaba antes de que esto existiera. Los reintentos son baratos
 * allá y caros aquí.
 *
 * El modelo se puede fijar desde la petición para poder probar otro sin
 * desplegar; si no viene, se usa el rápido.
 */
async function llamarGemini(systemPrompt, contenidos, apiKey, modeloPedido, tipo) {
  // El servidor solo hace redacción: los escaneos y las extracciones no
  // pasan por aquí. Así que su omisión es el modelo grande, no el Lite.
  const modelo = modeloPedido || MODELOS_REDACCION[0];

  // ─────────────────────────────────────────────────────────────────
  // EL RELOJ PROPIO (23-sep-2026) — el mismo de gemini-proxy.js
  // ─────────────────────────────────────────────────────────────────
  // Netlify corta la función a los 10 s (plan gratuito) y, cuando lo
  // hace, no corre ningún catch: al teléfono le llega la página de
  // error de Lambda, no un JSON. Con 8,5 s la función se rinde ELLA
  // MISMA y devuelve el error con la forma de siempre. El reloj se
  // apaga DESPUÉS de res.json(): cubre también un cuerpo a medias.
  const RELOJ_MS = 8500;
  const ctrl = new AbortController();
  const reloj = setTimeout(() => ctrl.abort(), RELOJ_MS);
  try {
    // ── LOS SEIS GENERADORES NO USAN LOS MISMOS PARÁMETROS ──────────
    // Aquí había UNA configuración para los seis, y cinco de ellos la
    // querían igual. El sexto no: el asistente legal pide MEDIUM de
    // pensamiento y 0.7 de temperatura porque razona sobre normativa en
    // vez de redactar. Como este camino es el normal, ese perfil no se
    // aplicaba nunca en operación.
    //
    // La tabla vive en ia-nucleo.js y el teléfono llama a la MISMA
    // función con el mismo `tipo`: no pueden separarse.
    const genCfg = configGeneracionIA(tipo, modelo);

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Respuesta legal manda todo en un solo bloque, sin
          // systemInstruction. Ponerle uno vacío cambiaría el resultado.
          ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
          contents: contenidos,
          generationConfig: genCfg,
        }),
        signal: ctrl.signal,
      }
    );
    const json = await res.json();
    clearTimeout(reloj);
    return { json, modelo };
  } catch (e) {
    clearTimeout(reloj);
    // El aborto propio se nombra aparte: no es "no se pudo contactar a
    // Gemini", es "no contestó a tiempo". Y el consejo es el de un
    // mensaje de texto: aquí no hay imagen que achicar.
    const abortado = (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || ''))));
    if (abortado) {
      return {
        json: {
          error: {
            code: 504,
            message: 'Gemini tardó más de ' + (RELOJ_MS / 1000) + ' s en contestar y el servidor corta a los 10. Toca Generar otra vez.',
          },
        },
        modelo,
      };
    }
    return { json: { error: { message: String(e) } }, modelo };
  }
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') {
    return responder(405, { error: { message: 'Método no permitido.' } });
  }

  let entrada;
  try {
    entrada = JSON.parse(event.body || '{}');
  } catch (e) {
    return responder(400, { error: { message: 'El cuerpo no es JSON válido.' } });
  }

  if (!entrada.cliente || typeof entrada.cliente !== 'object') {
    return responder(400, { error: { message: 'Falta el cliente.' } });
  }

  // Qué mensaje se está armando. 'cobranza' es el de siempre y sigue
  // siendo el valor por omisión: un APK viejo que no manda `tipo` tiene
  // que seguir funcionando igual después de desplegar esto.
  const ARMADORES = {
    cobranza: armarCobranza,
    negociacion: armarNegociacion,
    directo: armarDirecto,
    negociacionDirecta: armarNegociacionDirecta,
    legal: armarLegal,
    sms: armarSms,
  };
  const armador = ARMADORES[entrada.tipo] || armarCobranza;

  let prompts;
  try {
    prompts = armador(entrada);
  } catch (e) {
    // Un fallo aquí NO debe dejar al gestor sin mensaje: el teléfono
    // conserva su propio camino y puede armarlo él mismo. Por eso se
    // devuelve el motivo en claro, para que el lado JS decida.
    return responder(500, { error: { message: 'No se pudo armar el prompt: ' + (e && e.message ? e.message : 'error desconocido') } });
  }

  // Lectura por foto: se devuelve el texto y ya. No hay llamada a
  // Gemini desde aquí porque la imagen se quedó en el teléfono.
  if (entrada.tipo === 'escaneo') {
    const texto = PROMPTS_ESCANEO[entrada.cual];
    if (!texto) {
      return responder(400, { error: { message: 'Prompt de escaneo desconocido: ' + entrada.cual } });
    }
    return responder(200, { prompt: texto, cual: entrada.cual });
  }

  // solo_prompt: para diagnóstico y para comparar contra lo que arma el
  // teléfono, sin gastar cuota de Gemini.
  if (entrada.solo_prompt) return responder(200, prompts);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return responder(500, {
      error: { message: 'Falta configurar GEMINI_API_KEY en las variables de entorno de Netlify.' },
      ...prompts,
    });
  }

  // Mensajes Directos manda una conversación de varios turnos; los otros
  // tres, un solo bloque de datos. Se respeta la forma que traiga cada uno.
  const contenidos = prompts.contents || [{ parts: [{ text: prompts.userPrompt }] }];
  // El mismo `tipo` que eligió el armador elige el perfil de generación.
  // Si no viene, es 'cobranza' — igual que arriba con ARMADORES.
  const { json, modelo } = await llamarGemini(prompts.systemPrompt, contenidos, apiKey, entrada.modelo, entrada.tipo || 'cobranza');

  // Los prompts viajan de vuelta SIEMPRE, con o sin error: la línea de
  // diagnóstico de la app los muestra, y sin ellos se perdería la única
  // forma de ver qué se le mandó de verdad al modelo.
  return responder(200, { ...prompts, modelo, gemini: json });
};
