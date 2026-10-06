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
// No lee nada del gestor ni de su teléfono: ni Firebase ni la memoria
// de mensajes. El historial de conversación, la memoria de variedad y
// el perfil de pago viven en el dispositivo y VIAJAN en la petición. En
// el camino de siempre llegan ya calculados; en el modo `crudo` (abajo)
// llegan tal cual y se calculan aquí, con el mismo módulo que el
// teléfono. Si un dato no viene, el bloque correspondiente simplemente
// no aparece, igual que en el teléfono.
//
// ─────────────────────────────────────────────────────────────────
// EL MODO CRUDO (v418): LA ENTRADA LA ARMA EL SERVIDOR
// ─────────────────────────────────────────────────────────────────
// Paso 5 de MIGRACION.md: que la hoja Mensaje (hoy JS, mañana Kotlin)
// mande solo datos crudos y reciba el texto final. Hasta la v417 el
// teléfono calculaba `opciones` y `memoria` —situación arbitrada,
// cifras, perfil, acuerdo, los bloques de memoria— y aquí se obedecía.
//
//   { crudo: { v: 1, tipo, cliente, clave, hoja, gestor, memoria, compromisos },
//     final?, solo_prompt?, modelo? }
//
// desdeCrudoIA (www/ia-entrada.js) arma con eso la entrada que el
// teléfono habría mandado, con el MISMO código que usa el teléfono, y a
// partir de ahí todo sigue igual: el armador, `final`, la receta de la
// revisión. Los tipos del crudo:
//   'cobranza'     la ficha del cliente → armarCobranza, como siempre
//   'negociacion'  la negociación de la hoja, con su plantilla v1 (el
//                  armador de aquí es el del panel v2: la v1 la arma
//                  ia-entrada.js tal como la arma el teléfono)
//   'libre'        el número libre de la hoja → libreIA, el prompt del
//                  teléfono (no el camino 'libre' de armarCobranza, que es
//                  el del panel v2 y difiere en «Saber qué pasó»)
// Las fechas del cliente (perfil de pago, acuerdo de los últimos 30
// días, el día de las cifras guardadas) se calculan en la zona que manda
// el teléfono y con su "ahora", no con el reloj de Lambda (UTC).
//
// herramientas/entrada-cruda.mjs comprueba que la entrada sale idéntica
// a la del teléfono, y neg-libre-servidor.mjs, los prompts de la
// negociación v1 y del número libre. Un crudo que no se entiende contesta
// 400 con el motivo y el teléfono arma el suyo: el respaldo de siempre.
//
// ── v419: LA HOJA DE KOTLIN PIDE AQUÍ, SIN JS ─────────────────────
// La hoja Mensaje de Kotlin (MensajeNativo.DESDE_KOTLIN) manda el crudo y
// no tiene ni el motor ni la memoria de JS. Por eso, desde la v419:
//   · dos tipos más: 'negociacionDirecta' (el número libre, negociar) y
//     'legal' (responder); ia-entrada.js arma con ellos la MISMA entrada
//     que mandaba el teléfono (espejo-mensaje.mjs, sección F);
//   · `validar` {refNombre, refContexto}: las dos preguntas del recado que
//     la hoja hacía antes de generar. Si una para, contesta {aviso} sin
//     llamar a Gemini (precondicionCrudoIA);
//   · `build`: el BUILD_IA del APK, para el renglón del diagnóstico;
//   · la respuesta trae además memoriaEscrita, clienteEscrito y
//     diagnostico (ver salidaDelCrudo, abajo). El teléfono los ignora.
// herramientas/memoria-escrita.mjs comprueba que la memoria, las cifras
// del cliente y el diagnóstico son los del teléfono.
//
// ─────────────────────────────────────────────────────────────────
// EL MODO FINAL (v417): EL TEXTO YA REVISADO, NO SOLO LA RESPUESTA CRUDA
// ─────────────────────────────────────────────────────────────────
// Hasta la v416 esta función devolvía lo que contestó Gemini y el
// teléfono hacía el resto: leerlo, pasarlo por ia-guardrail.js y, si
// había un fallo crítico, pedir la segunda vuelta. El paso 5 de
// MIGRACION.md decidió que el mensaje se arma en el servidor —Kotlin no
// va a llevar el motor—, así que la revisión tiene que poder correr
// AQUÍ. Y corre con el MISMO archivo: revisarYCorregirIA es la función
// real de ia-guardrail.js, no una copia. Lo único que se copia es lo que
// cada pantalla del teléfono le pasa (las opciones y la forma de la
// segunda vuelta), y eso está en recetaDelTelefono, abajo, con la línea
// del teléfono de la que sale cada cosa.
//
// SIN `final` NADA CAMBIA. Los APK instalados llaman sin él y reciben la
// respuesta de siempre, byte por byte. Lo comprueba
// herramientas/armar-final.mjs contra la versión anterior de este
// archivo, con Gemini simulado.
//
// ── LA PETICIÓN ──────────────────────────────────────────────────
//   { final: true,
//     tipo, cliente, opciones, memoria,   ← IGUAL que hoy, con los valores
//                                            ya resueltos como los manda el
//                                            teléfono (incluirMonto efectivo,
//                                            atraso efectivo, líneas…)
//     revision: { … } }                   ← solo lo que la revisión necesita
//                                            y hoy no viaja
//
//   `revision` tiene hoy UN campo:
//     montoManualFicha  (tipo 'negociacion') — el campo «monto manual» de
//        la ficha (ia-monto-manual). ia-negociacion.js lo suma a las
//        cifras autorizadas APARTE del saldo del panel y nunca lo mandó
//        al servidor. Si falta cuenta como vacío: un mensaje que escriba
//        esa cifra saldrá marcado como monto inventado.
//   Todo lo demás que usa la revisión del teléfono ya viaja en
//   `opciones` o en `cliente` (la tabla está en recetaDelTelefono).
//
//   `solo_prompt` y `tipo: 'escaneo'` mandan sobre `final`: no hay texto
//   que revisar. Los tipos 'directo' y la variante 'v2' de cobranza
//   contestan 400: ninguna pantalla del teléfono los usa, así que no hay
//   revisión que copiar (ver recetaDelTelefono).
//
// ── LA RESPUESTA (200) ───────────────────────────────────────────
// La de siempre —prompts, `modelo`, `gemini` con lo que contestó la
// primera vuelta— MÁS el bloque `final`:
//   final: {
//     ok            true si hay mensaje que mostrar
//     texto         el mensaje final, tal como lo dejaría el teléfono
//                   (en 'sms' con sus marcas ⚠️ [CORTADO…] y ⛔ [REVISAR…],
//                   que en la tanda son la única forma de verlo)
//     textoPrimero  lo que escribió la primera vuelta, antes de revisarlo.
//                   Es lo que el teléfono guarda en su memoria de variedad
//                   y de no-repetir: guarda ese, no el corregido
//     cortado       la primera vuelta se cortó por tokens (el teléfono avisa)
//     motivo        si ok es false, por qué no hay mensaje (el mismo texto
//                   que el teléfono pondría en su aviso de error)
//     revision      { ok, resumen, criticos, avisos, resultados } del texto
//                   entregado, tal cual lo devuelve validarSalidaIA
//     seRepitio, mejoro   como revisarYCorregirIA
//     pendiente     '' | 'correccion' (ver abajo)
//     correccion    el paquete para pedir la segunda vuelta aparte, o null
//     receta        qué pantalla del teléfono se copió ('ficha', 'libre',
//                   'negociacion', 'negociacionDirecta', 'legal', 'sms')
//     opcionesRevision  las opciones con las que se revisó (diagnóstico)
//     tiempos       { primeraMs, segundaMs, totalMs } (en la petición de
//                   corrección primeraMs es 0: ahí no hay primera vuelta)
//     segundaError  solo si la segunda vuelta falló y se entregó la primera
//   }
// Los errores ANTES de llamar a Gemini (405, 400, sin llave) son los de
// siempre y no traen `final`: el motivo está en `error.message`.
//
// ── EL TOPE DE 10 s: DOS PETICIONES CORTAS, NO UNA QUE SE CORTE ──
// El teléfono le da a la segunda vuelta su propio viaje. Aquí las dos
// tienen que caber en los mismos 8,5 s del reloj propio (ver
// llamarGemini). La segunda lleva el mismo prompt más el bloque de
// corrección, así que se espera que tarde lo que tardó la primera: se
// hace AQUÍ solo si lo que queda del presupuesto alcanza para eso más un
// segundo de margen. Si no alcanza —o si empezó y el reloj la cortó—, no
// se pierde nada: se devuelve el texto de la primera (revisado y marcado,
// igual que lo entregaría el teléfono si su segunda vuelta fallara) con
//     pendiente: 'correccion',  correccion: { … }
// y el cliente pide la segunda vuelta en OTRA petición, que tiene sus
// 8,5 s enteros —lo mismo que le da hoy gemini-proxy al teléfono—:
//     { final: true, correccion: <el paquete tal cual llegó> }
//   → 200 { modelo, final: { …el mismo bloque… } }
// Esa segunda petición no vuelve a aplazar: si también se queda sin
// tiempo, entrega la primera marcada, que es lo que hace el teléfono
// cuando su segunda vuelta no contesta. Una sola repetición, siempre.
//
// El paquete lleva el texto crudo de la primera, las opciones de la
// revisión y los prompts que la escribieron: la corrección se pide contra
// las instrucciones que produjeron el texto, no contra otras sorteadas de
// nuevo (el mismo arreglo que ya hace el teléfono con _srvSys/_srvUser).
// No abre nada que no estuviera abierto: gemini-proxy ya acepta cualquier
// prompt con la misma llave.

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
  extensionEfectivaIA, leerRespuestaIA } from '../../www/ia-nucleo.js';

// El guardrail, para el modo final. Ya viajaba (ia-nucleo.js lo importa
// y está en included_files); ahora además lo usa este archivo directo.
// Son las funciones REALES: revisarYCorregirIA hace el recorte de la
// firma, la validación, la segunda vuelta y la elección del mejor de los
// dos exactamente como en el teléfono, porque es el mismo código.
import { revisarYCorregirIA, cifrasAutorizadasIA } from '../../www/ia-guardrail.js';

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

// La entrada desde los datos crudos (modo `crudo`, v418). Es el mismo
// archivo que usa el teléfono, así que tiene que viajar: ver
// included_files en netlify.toml.
import { desdeCrudoIA } from '../../www/ia-entrada.js';

// Lo que deja una generación (v419): la memoria que escribe el teléfono y
// la línea de diagnóstico, con las MISMAS funciones que usa el teléfono.
// En el modo crudo se devuelven para que la hoja de Kotlin solo las
// guarde y las pinte. Tiene que viajar: ver included_files en netlify.toml.
import { memoriaDeTrabajoIA, escriturasDeGenerarIA, baseDiagnosticoIA, diagnosticoIA } from '../../www/ia-salida.js';

// Y los prompts de lectura por foto. Este es el único que NO llama a
// Gemini: devuelve solo el texto del prompt y el teléfono hace la
// llamada con la imagen. La foto no viaja hasta acá a propósito —
// mandarla por una función que se corta a los 10 segundos habría
// cambiado un problema por otro peor.
import { PROMPTS_ESCANEO } from '../../www/ia-nucleo-escaneo.js';

// ── EL PROMPT DEL GESTOR (v423) ──────────────────────────────────────
// El mensaje de cobranza de la ficha, escrito como Angel (PLAN-MENSAJES.md,
// 13 rondas a ciegas). Aplica solo a la ficha, al deudor, en «Visita hoy» o
// «No sé si ya pagó», sin alternativa elegida, oferta del PAX, pago sugerido
// ni líneas exactas (casoGestorIA); lo demás sigue con armarCobranza.
//
// INTERRUPTOR DE EMERGENCIA (CLAUDE.md §3): en false, todo mensaje vuelve a
// salir por armarCobranza, que sigue aquí completo y sin tocar. Se decide en
// el handler y no dentro de armarCobranza a propósito: las pruebas que
// importan armarCobranza siguen probando el prompt de siempre.
import { armarGestorIA } from '../lib/prompt-gestor.mjs';
// El interruptor es el `true`. CONVAU_PROMPT_V3=apagado solo lo ponen las
// pruebas que comparan el servidor contra el prompt del teléfono
// (armar-final, memoria-escrita y final-en-el-telefono), que es el de siempre.
const PROMPT_V3 = true && process.env.CONVAU_PROMPT_V3 !== 'apagado';

// ── EL BANCO DE ANGEL (v432) ─────────────────────────────────────────
// Sus 60 mensajes, tal cual, con los datos del cliente (netlify/lib/
// banco-angel.mjs). Cuando aplica (ficha, deudor, visita o «No sé si ya
// pagó», Suave o Media, Normal o Detallado, con monto y sin nota, oferta,
// sugerido, alternativa, líneas, teléfono ni promesa, antes de las 19:00: ver
// bancoAplica), el modo final entrega su texto SIN llamar a Gemini (modelo
// 'banco') y solo_prompt lo enseña como «BANCO · id». Si algo lanza, sigue el
// camino de la v431 entero y el error va en el diagnóstico.
// INTERRUPTOR: BANCO_ANGEL en banco-angel.mjs (CONVAU_BANCO=apagado lo apaga
// para las herramientas). Con PROMPT_V3 apagado tampoco hay banco.
import { BANCO_ANGEL, armarBancoAngel, variedadSinNombreBanco, PALANCA_BANCO_YA } from '../lib/banco-angel.mjs';

// ── EL BANCO DE RECADOS (v457) ───────────────────────────────────────
// El recado a una referencia, de un banco de plantillas con la voz de Angel
// (netlify/lib/recados-banco.mjs) en lugar del modelo. Cuando aplica (un
// recado de la ficha o del número libre, con nombre del gestor y una
// plantilla de su modo que pase la revisión), el modo final entrega su texto
// SIN llamar a Gemini (modelo 'banco-recado') y solo_prompt lo enseña como
// «BANCO · id». Si no aplica o algo lanza, el recado lo escribe el modelo
// como en la v456 —con el nombre de la referencia limpio en su entrada fija
// («señorita Andrea» o sin nombre: entradaParaElModelo)— y el motivo o el
// error va en el diagnóstico.
// INTERRUPTOR: RECADOS_BANCO en recados-banco.mjs (CONVAU_RECADOS=apagado lo
// apaga para las herramientas): apagado, la v456 idéntica. Con PROMPT_V3
// apagado tampoco hay banco de recados.
// El freno de la nota del recado (frenoDelRecado) también va aquí: en «Un
// número libre» no había ninguno, y unas frases comunes («dijo que no le
// volviera a escribir», «me bloqueó») no las reconocía ni la ficha.
import { RECADOS_BANCO, armarRecadoBanco, entradaParaElModelo, variedadSinNombresRecado, frenoDelRecado, PALANCA_RECADO_YA } from '../lib/recados-banco.mjs';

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
 *
 * EL MODO FINAL SÍ PUEDE HACER DOS LLAMADAS en una invocación —la
 * primera y la segunda vuelta del guardrail—, pero nunca pasándose del
 * mismo reloj: la segunda recibe en `relojMs` solo lo que queda de los
 * 8,5 s, y si no le alcanza se pide en otra invocación (ver la cabecera
 * y responderFinal). Sin `relojMs` el reloj es el de siempre.
 */
// Un solo número para el reloj propio y para el presupuesto del modo
// final: si uno cambiara sin el otro, la segunda vuelta calcularía lo que
// le queda contra un tope que ya no es el de la función.
const RELOJ_GEMINI_MS = 8500;

async function llamarGemini(systemPrompt, contenidos, apiKey, modeloPedido, tipo, relojMs) {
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
  const RELOJ_MS = relojMs > 0 ? relojMs : RELOJ_GEMINI_MS;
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
        // Solo lo lee el modo final, para distinguir "se acabó el tiempo"
        // (se pide aparte) de "Gemini contestó con error" (se entrega la
        // primera, como el teléfono). El camino de siempre no lo manda.
        abortado: true,
      };
    }
    return { json: { error: { message: String(e) } }, modelo };
  }
}


// ═════════════════════════════════════════════════════════════════
// EL MODO FINAL — LA REVISIÓN DEL TELÉFONO, CORRIENDO AQUÍ
// ═════════════════════════════════════════════════════════════════

// Cuánto margen se le pide a la segunda vuelta por encima de lo que
// tardó la primera para intentarla en la misma invocación. Lleva el
// mismo prompt más el bloque de corrección: tardar parecido es lo
// esperable, y un segundo de holgura cubre armar la respuesta y la red.
const MARGEN_SEGUNDA_MS = 1000;

// La forma de la segunda vuelta en cada pantalla del teléfono. No es
// igual en las seis, y no por descuido de aquí: es lo que cada una le
// pasa a segundaVueltaIA (ia-shared.js).
//   tipoGeneracion  el `tipo` de configGeneracionIA que usa esa pantalla
//   rolUsuario      el turno del usuario lleva role:'user' (solo Directos)
//   correccionEn    dónde va el bloque de corrección: al final del prompt
//                   de sistema, o —respuesta legal, que no tiene sistema—
//                   pegado al texto del usuario
const SEGUNDA_VUELTA_POR_RECETA = {
  ficha:              { tipoGeneracion: 'cobranza',           rolUsuario: false, correccionEn: 'sistema' },
  libre:              { tipoGeneracion: 'cobranza',           rolUsuario: true,  correccionEn: 'sistema' },
  negociacion:        { tipoGeneracion: 'negociacion',        rolUsuario: false, correccionEn: 'sistema' },
  negociacionDirecta: { tipoGeneracion: 'negociacionDirecta', rolUsuario: false, correccionEn: 'sistema' },
  legal:              { tipoGeneracion: 'legal',              rolUsuario: false, correccionEn: 'usuario' },
  sms:                { tipoGeneracion: 'sms',                rolUsuario: false, correccionEn: 'sistema' },
};

// Los campos numéricos del teléfono salen de campoNum (ia-campos.js):
// entero positivo o 0. Aquí llegan ya así; Number() solo evita que un
// "12" en texto se compare como cadena.
const numPositivo = v => (Number(v) > 0 ? Number(v) : 0);

/**
 * LAS OPCIONES DEL GUARDRAIL, PANTALLA POR PANTALLA — copiadas del teléfono.
 *
 * Cada pantalla llama a revisarYCorregirIA con opciones distintas, y la
 * diferencia importa: el contexto decide qué fórmulas están prohibidas y
 * si la firma es un crítico; las cifras autorizadas deciden qué número
 * cuenta como inventado. Revisar un mensaje de Directos con las opciones
 * de la ficha lo reprobaría por cosas que el teléfono deja pasar, y al
 * revés.
 *
 * Aquí se aplican LAS FÓRMULAS DEL TELÉFONO a lo que viaja en la
 * petición. Cada variable del teléfono tiene su campo, y el teléfono lo
 * manda ya resuelto, así que con un cuerpo como el suyo las opciones
 * salen idénticas (herramientas/armar-final.mjs lo comprueba llamando al
 * guardrail real con las opciones armadas como en el teléfono):
 *
 *  'ficha'  (tipo cobranza, variante ficha/omisión) · ia-mensajes.js, generarMensajeIA
 *     _iaRelacion→relacion · _iaEtapa→etapa · incluirMontoEfectivo→incluirMonto
 *     _iaOferta→oferta · lineasCustom→lineas · montoManual→montoManual
 *     diasEfectivos→atraso · montoPropuesto→montoPropuesto · _acuerdo→acuerdo
 *     telefono→telefono · firmaTelLinea→firmaTel · c→cliente
 *  'libre'  (tipo cobranza, variante libre) · ia-directos.js, generarMensajeDirecto
 *     V2D.relacion→relacion · montoManual→montoManual · diasEfectivos→atraso
 *     _cuentaD→cliente.numCliente · _ofertaD→oferta · telefono · firmaTel
 *     (sin situación ni líneas esperadas: el teléfono no las pasa aquí)
 *  'negociacion' · ia-negociacion.js, generarMensajeNegociacionIA (panel v2,
 *     el único que pasa por el servidor)
 *     incluirMontoEfectivoNeg→incluirMonto · saldoNum→montoManual
 *     V2N.ofertaPax→ofertaPax · montoManualNeg→revision.montoManualFicha (NUEVO)
 *  'negociacionDirecta' · ia-directos.js, generarNegociacionDirecto
 *     incluirMonto→incluirMonto (sin lista de cifras: el teléfono no la da)
 *  'legal' · ia-legal.js · siempre { contexto:'legal', permitirCifras:true }
 *  'sms' · centro-envio.js, _smsGenerarUnoIA · todo sale del cliente y la etapa
 *
 * LO QUE NO SE COPIA:
 *  · tipo 'directo' y variante 'v2': ninguna pantalla los manda (Directos
 *    pasó a 'cobranza'+'libre' en la v253 y 'v2' no la llama nadie), así
 *    que no hay revisión del teléfono que copiar. Inventarle una sería
 *    una regla nueva sin dueño; se contesta 400 y se dice.
 *
 * @returns {{nombre:string, opciones:object} | {error:string}}
 */
export function recetaDelTelefono(entrada) {
  const c = (entrada.cliente && typeof entrada.cliente === 'object') ? entrada.cliente : {};
  const o = entrada.opciones || {};
  const rev = (entrada.revision && typeof entrada.revision === 'object') ? entrada.revision : {};

  if (entrada.tipo === 'directo') {
    return { error: "El modo final no sabe revisar el tipo 'directo': ninguna pantalla del teléfono lo usa (Mensajes Directos manda tipo 'cobranza' con variante 'libre' desde la v253), así que no hay revisión que copiar. Pide con variante 'libre' o sin `final`." };
  }

  if (entrada.tipo === 'negociacion') {
    return { nombre: 'negociacion', opciones: {
      contexto: 'negociacion',
      permitirCifras: !!o.incluirMonto,
      // Mismo orden que ia-negociacion.js: el orden decide cuál es "el
      // monto" que vMontoUsado busca y cómo sale la lista en el detalle.
      cifrasEsperadas: cifrasAutorizadasIA(numPositivo(o.montoManual), Math.round(c.cuotaSemanal || 0),
                                           numPositivo(rev.montoManualFicha), o.ofertaPax,
                                           c.numCliente, c.pagosRealizados, c.numeroPagos),
    } };
  }

  if (entrada.tipo === 'negociacionDirecta') {
    // Sin cifrasEsperadas A PROPÓSITO: el teléfono no las pasa, y con
    // monto el guardrail lo marca como aviso ("sin lista de cifras
    // autorizadas"). Agregarlas aquí sería una revisión más estricta que
    // la del teléfono, o sea otra regla.
    return { nombre: 'negociacionDirecta', opciones: {
      contexto: 'negociacion', permitirCifras: !!o.incluirMonto,
    } };
  }

  if (entrada.tipo === 'legal') {
    return { nombre: 'legal', opciones: { contexto: 'legal', permitirCifras: true } };
  }

  if (entrada.tipo === 'sms') {
    // Lo mismo que calcula armarSms, porque es lo mismo que calcula
    // centro-envio.js: la etapa decide si hay monto y el saldo sale del
    // convenio del propio cliente.
    const etapaObj = ETAPAS_IA.find(e => e.v === o.etapa) || ETAPAS_IA[0];
    return { nombre: 'sms', opciones: {
      contexto: 'mensajes', permitirCifras: etapaObj.montoDefault,
      cifrasEsperadas: cifrasAutorizadasIA(calcularSaldoConvenioIA(c), Math.round(c.cuotaSemanal || 0),
                                           c.numCliente, c.pagosRealizados, c.numeroPagos),
    } };
  }

  // Cobranza —y todo tipo desconocido, que armarCobranza atiende igual—.
  if (o.variante === 'v2') {
    return { error: "El modo final no sabe revisar la variante 'v2' de cobranza: ninguna pantalla del teléfono la manda, así que no hay revisión que copiar. Pide con variante 'ficha' o 'libre', o sin `final`." };
  }

  const esRecado = o.relacion === 'referencia';
  // En un recado las ÚNICAS cifras admitidas son los teléfonos de
  // contacto (las dos pantallas lo hacen igual).
  const cifrasRecado = cifrasAutorizadasIA(o.firmaTel, o.telefono);
  const montoManual = numPositivo(o.montoManual);
  const dias = numPositivo(o.atraso);

  if (o.variante === 'libre') {
    // _ofertaD y _cuentaD llegan recortados desde el teléfono; recortar
    // otra vez no cambia nada y protege de un cliente que no lo haga.
    const oferta = String(o.oferta || '').trim();
    return { nombre: 'libre', opciones: {
      contexto: 'directos', relacion: o.relacion,
      permitirCifras: esRecado ? cifrasRecado.length > 0 : (montoManual > 0 || !!oferta),
      notaOferta: esRecado ? '' : oferta,
      cifrasEsperadas: esRecado ? cifrasRecado
        : cifrasAutorizadasIA(montoManual, dias, String(c.numCliente || '').trim(), oferta),
    } };
  }

  // 'ficha' (o sin variante, que armarCobranza también trata como ficha).
  const saldoNum = montoManual > 0 ? montoManual : calcularSaldoConvenioIA(c);
  return { nombre: 'ficha', opciones: {
    contexto: 'mensajes', relacion: o.relacion, situacion: o.etapa,
    permitirCifras: esRecado ? cifrasRecado.length > 0
                             : (!!o.incluirMonto || !!String(o.oferta || '').trim()),
    notaOferta: esRecado ? '' : o.oferta,
    lineasEsperadas: numPositivo(o.lineas),
    // El orden es el de ia-mensajes.js, cifra por cifra.
    cifrasEsperadas: esRecado ? cifrasRecado
      : cifrasAutorizadasIA(saldoNum, Math.round(c.cuotaSemanal || 0), montoManual, dias, c.numCliente,
                            numPositivo(o.montoPropuesto), o.acuerdo && o.acuerdo.monto,
                            c.pagosRealizados, c.numeroPagos, o.oferta),
  } };
}

/**
 * Lee la PRIMERA vuelta como la lee la pantalla del teléfono.
 *
 * Cinco pantallas usan leerRespuestaIA. El Centro de envío no: lee a
 * mano, dice "Respuesta vacía." y, como en la tanda no hay aviso por
 * mensaje, marca el corte DENTRO del texto — y esa marca entra al
 * guardrail con todo lo demás. Se copia tal cual, marca incluida.
 */
function leerPrimeraVuelta(receta, json) {
  if (json && json.error) {
    return { texto: '', cortado: false, motivo: json.error.message || 'Error de la API.' };
  }
  if (receta === 'sms') {
    try {
      let texto = (json.candidates?.[0]?.content?.parts || [])
        .filter(pt => !pt.thought && pt.text).map(pt => pt.text).join('').trim();
      texto = texto.replace(/^["'“]|["'”]$/g, '').trim();
      if (!texto) return { texto: '', cortado: false, motivo: 'Respuesta vacía.' };
      const cortado = json.candidates?.[0]?.finishReason === 'MAX_TOKENS';
      if (cortado) texto = '⚠️ [CORTADO — revisar antes de enviar] ' + texto;
      return { texto, cortado, motivo: '' };
    } catch (e) {
      return { texto: '', cortado: false, motivo: String((e && e.message) || e) };
    }
  }
  const r = leerRespuestaIA(json);
  return { texto: r.texto, cortado: r.cortado, motivo: r.texto ? '' : r.motivo };
}

/**
 * Lee la SEGUNDA vuelta como segundaVueltaIA (ia-shared.js): con error o
 * sin texto devuelve null, y el guardrail entiende null como "quédate con
 * la primera, marcada". ia-shared.js no se puede importar aquí —arrastra
 * ia-mensajes.js, que toca window al cargarse—, por eso la copia; la ancla
 * herramientas/armar-final.mjs.
 */
function leerSegundaVuelta(json) {
  try {
    if (json.error) return null;
    const t = (json.candidates?.[0]?.content?.parts || [])
      .filter(p => !p.thought && p.text).map(p => p.text).join('').trim();
    return t ? t.replace(/^["'“]|["'”]$/g, '').trim() : null;
  } catch (e) {
    return null;
  }
}

/**
 * Lo que la pantalla le mandaría a segundaVueltaIA, con los prompts que
 * escribieron el texto. El bloque de corrección va detrás del prompt de
 * sistema; si no hay sistema, segundaVueltaIA no lo pone en ningún lado,
 * y respuesta legal —que no tiene— lo pega ella misma al texto del
 * usuario.
 */
function cuerpoSegundaVuelta(receta, systemPrompt, userPrompt, bloqueCorreccion) {
  const d = SEGUNDA_VUELTA_POR_RECETA[receta];
  if (d.correccionEn === 'usuario') {
    return { sistema: '', contenidos: [{ parts: [{ text: userPrompt + bloqueCorreccion }] }] };
  }
  const turno = d.rolUsuario
    ? { role: 'user', parts: [{ text: userPrompt }] }
    : { parts: [{ text: userPrompt }] };
  return { sistema: systemPrompt ? systemPrompt + bloqueCorreccion : '', contenidos: [turno] };
}

/**
 * Revisa el texto con revisarYCorregirIA —la del teléfono— y arma el
 * bloque `final`.
 *
 * `aparte` dice si esta invocación ES la segunda petición (la de
 * `correccion`): ahí la segunda vuelta tiene el reloj entero y ya no se
 * aplaza. Si no, solo se intenta con lo que queda del presupuesto, y
 * cuando no alcanza —o el reloj la corta— se devuelve la primera con el
 * paquete para pedirla aparte.
 *
 * Aplazar se hace devolviendo null desde `regenerar`: para
 * revisarYCorregirIA es "no se pudo", así que entrega la primera ya
 * recortada, validada y con su diagnóstico — exactamente lo que el
 * teléfono mostraría si su segunda vuelta fallara. Lo único que cambia es
 * que aquí se sabe que falta una vuelta y se dice.
 */
async function revisarComoElTelefono({ receta, opciones, textoCrudo, cortado, systemPrompt, userPrompt,
                                       apiKey, modelo, t0, primeraMs, aparte }) {
  let aplazada = false, segundaError = '', segundaMs = 0;

  // `extra` (v423): la tercera vuelta del prompt del gestor. Solo si cabe en
  // lo que queda del reloj —en los dos modos: aparte también corre contra la
  // Lambda de 10 s— y, si no cabe, se salta sin aplazar la corrección.
  let ultimaMs = primeraMs;
  const regenerar = async (bloqueCorreccion, { extra = false } = {}) => {
    let reloj = RELOJ_GEMINI_MS;
    if (extra) {
      const queda = RELOJ_GEMINI_MS - (Date.now() - t0);
      if (queda < ultimaMs + MARGEN_SEGUNDA_MS) return null;
      reloj = queda;
    } else if (!aparte) {
      const queda = RELOJ_GEMINI_MS - (Date.now() - t0);
      if (queda < primeraMs + MARGEN_SEGUNDA_MS) { aplazada = true; return null; }
      reloj = queda;
    }
    const { sistema, contenidos } = cuerpoSegundaVuelta(receta, systemPrompt, userPrompt, bloqueCorreccion);
    const t1 = Date.now();
    const r = await llamarGemini(sistema, contenidos, apiKey, modelo,
                                 SEGUNDA_VUELTA_POR_RECETA[receta].tipoGeneracion, reloj);
    ultimaMs = Date.now() - t1;
    segundaMs += ultimaMs;
    if (r.abortado && extra) return null;
    if (r.abortado && !aparte) { aplazada = true; return null; }
    const texto = leerSegundaVuelta(r.json);
    if (texto == null) {
      segundaError = (r.json && r.json.error && r.json.error.message) || 'La segunda vuelta no devolvió texto.';
    }
    return texto;
  };

  const rev = await revisarYCorregirIA(textoCrudo, opciones, regenerar);

  // En la tanda no hay línea de diagnóstico por cliente: el teléfono
  // antepone la marca al propio texto para que sea imposible no verla.
  let texto = rev.texto;
  if (receta === 'sms' && !rev.gr.ok) {
    texto = '⛔ [REVISAR — ' + rev.gr.criticos.map(x => x.id).join(', ') + '] ' + texto;
  }

  return {
    ok: true,
    texto,
    textoPrimero: textoCrudo,
    cortado: !!cortado,
    motivo: '',
    revision: rev.gr,
    seRepitio: aplazada ? false : rev.seRepitio,
    mejoro: aplazada ? false : rev.mejoro,
    pendiente: aplazada ? 'correccion' : '',
    correccion: aplazada
      ? { v: 1, receta, textoCrudo, cortado: !!cortado, opciones, modelo,
          systemPrompt: systemPrompt || '', userPrompt: userPrompt || '' }
      : null,
    receta,
    opcionesRevision: opciones,
    tiempos: { primeraMs, segundaMs, totalMs: Date.now() - t0 },
    ...(segundaError ? { segundaError } : {}),
  };
}

// ═════════════════════════════════════════════════════════════════
// LO QUE DEJA LA GENERACIÓN, EN EL MODO CRUDO (v419)
// ═════════════════════════════════════════════════════════════════
// La hoja de Kotlin no tiene el motor ni la memoria de JS: lo que el
// teléfono escribiría en la memoria y lo que pintaría de diagnóstico se lo
// dice esto, con las funciones de ia-salida.js (las mismas del teléfono).
// Solo en el modo crudo, y solo campos NUEVOS en la respuesta: el teléfono
// los ignora y sigue escribiendo su memoria él mismo.
//
//   memoriaEscrita  {clave: texto | null} en el orden del teléfono: la
//                   purga del historial, el turno del cliente, la ficha del
//                   número, las palancas del prompt que se mandó y, si hubo
//                   texto, el previo y la variedad (ver escriturasDeGenerarIA)
//   clienteEscrito  las cifras que la ficha guarda en el cliente, o null
//   diagnostico     el bloque de la ficha o la línea de las demás ('' sin texto)
//
// La memoria sale de la que vino en el crudo (memoriaDeTrabajoIA): el
// crudo de Kotlin trae también las claves que solo se leen para escribir
// (clavesParaEscribirIA).
function salidaDelCrudo(dc, prompts, json, final, modelo) {
  const c = dc.crudo || {};
  const d = dc.d || {};
  const g = (c.gestor && typeof c.gestor === 'object') ? c.gestor : {};
  // El "ahora" del teléfono, igual que relojEnZonaIA.
  const ahoraMs = (g.ahora == null || !isFinite(Number(g.ahora))) ? Date.now() : Number(g.ahora);
  const m = memoriaDeTrabajoIA(c.memoria);
  const geminiOk = !!(json && !json.error);
  const texto = geminiOk ? (leerRespuestaIA(json).texto || '') : '';
  let turnos = 0, memoriaEscrita = {}, memoriaError = '';
  try {
    turnos = escriturasDeGenerarIA({
      tipo: c.tipo, hoja: (c.hoja && typeof c.hoja === 'object') ? c.hoja : {}, clave: c.clave, calc: d.calc,
      m, ahora: () => ahoraMs, geminiOk, palancas: prompts && prompts.palancas, texto,
    });
    memoriaEscrita = m.cambios;
  } catch (e) {
    // Lo mismo que en el teléfono: una memoria rota (un historial que no es
    // lista) hace lanzar a la lectura. No se escribe nada y se dice.
    memoriaError = String((e && e.message) || e);
  }
  const base = baseDiagnosticoIA({ tipo: c.tipo, hoja: c.hoja, calc: d.calc, prompts, build: c.build, turnos });
  return {
    base,
    extras: {
      memoriaEscrita, clienteEscrito: d.clienteEscrito || null,
      diagnostico: diagnosticoIA(base, final, modelo),
      ...(memoriaError ? { memoriaError } : {}),
    },
  };
}

/**
 * v432 · Lo que se responde con el banco de Angel: la forma de siempre (un
 * `gemini` con su texto, para que la memoria y el diagnóstico se escriban
 * igual que con el modelo) y `modelo: 'banco'`. Los prompts son el id de la
 * plantilla («BANCO · p07») y sus palancas ('banco:p07', 'banco-ya:…').
 */
function promptsDelBanco(banco) {
  return { systemPrompt: 'BANCO · ' + banco.id, userPrompt: banco.texto, palancas: banco.palancas, banco: banco.diag };
}
function responderBanco(receta, banco, t0, delCrudo) {
  const texto = banco.texto;
  const modelo = 'banco';
  const json = { candidates: [{ content: { role: 'model', parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: modelo };
  const p = promptsDelBanco(banco);
  const final = {
    ok: true, texto, textoPrimero: texto, cortado: false, motivo: '',
    revision: banco.revision, seRepitio: false, mejoro: false, pendiente: '', correccion: null,
    receta: receta.nombre, opcionesRevision: receta.opciones,
    tiempos: { primeraMs: 0, segundaMs: 0, totalMs: Date.now() - t0 },
    banco: banco.diag,
  };
  if (!delCrudo) return responder(200, { ...p, modelo, gemini: json, final });
  const sc = salidaDelCrudo(delCrudo, p, json, final, modelo);
  // p08 y p20 abren con el nombre solo («Hola, Israel, …»): que no quede en la
  // memoria de variedad, que es de TODOS los clientes.
  sc.extras.memoriaEscrita = variedadSinNombreBanco(sc.extras.memoriaEscrita, banco.nombreCliente);
  // El diagnóstico dice de dónde salió (sin prompt no hay ángulo que leer).
  if (sc.extras.diagnostico) {
    sc.extras.diagnostico = sc.extras.diagnostico.replace(/^  ángulo: .*$/m, `  ángulo:   banco · ${banco.id} (${banco.tipo === 'seguimiento' ? 'seguimiento' : 'primer mensaje'}, texto de Angel, sin modelo)`);
  }
  return responder(200, { ...p, modelo, gemini: json, final, ...sc.extras });
}

/**
 * v457 · Lo mismo para el banco de recados (el gemelo de responderBanco): la
 * forma de siempre, `modelo: 'banco-recado'`, los prompts «BANCO · id» y sus
 * palancas ('recado:id', 'recado-ya:…'), y su diagnóstico en `recado`.
 */
function promptsDelRecado(recado) {
  return { systemPrompt: 'BANCO · ' + recado.id, userPrompt: recado.texto, palancas: recado.palancas, recado: recado.diag };
}
function responderRecadoBanco(receta, recado, t0, delCrudo) {
  const texto = recado.texto;
  const modelo = 'banco-recado';
  const json = { candidates: [{ content: { role: 'model', parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: modelo };
  const p = promptsDelRecado(recado);
  const final = {
    ok: true, texto, textoPrimero: texto, cortado: false, motivo: '',
    revision: recado.revision, seRepitio: false, mejoro: false, pendiente: '', correccion: null,
    receta: receta.nombre, opcionesRevision: receta.opciones,
    tiempos: { primeraMs: 0, segundaMs: 0, totalMs: Date.now() - t0 },
    recado: recado.diag,
  };
  if (!delCrudo) return responder(200, { ...p, modelo, gemini: json, final });
  const sc = salidaDelCrudo(delCrudo, p, json, final, modelo);
  // El cliente y la referencia van con su nombre: que no queden en la memoria
  // de variedad de TODOS los recados ('iaVar:recado').
  sc.extras.memoriaEscrita = variedadSinNombresRecado(sc.extras.memoriaEscrita, recado.nombres, recado.yoNombres);
  if (sc.extras.diagnostico) {
    sc.extras.diagnostico = sc.extras.diagnostico.replace(/^  ángulo: .*$/m, `  ángulo:   banco de recados · ${recado.id} (${recado.modo}, ${recado.largo}, sin modelo)`);
  }
  return responder(200, { ...p, modelo, gemini: json, final, ...sc.extras });
}

/** Primera petición del modo final: arma, genera y revisa. */
async function responderFinal(entrada, prompts, apiKey, t0, delCrudo, banco = null, bancoError = '', recado = null, recadoAviso = '') {
  const receta = recetaDelTelefono(entrada);
  if (receta.error) return responder(400, { error: { message: receta.error } });
  // v432: el banco de Angel, sin modelo.
  if (banco) return responderBanco(receta, banco, t0, delCrudo);
  // v457: el banco de recados, sin modelo.
  if (recado) return responderRecadoBanco(receta, recado, t0, delCrudo);
  // v423: con el prompt del gestor, la revisión sabe lo que se le pidió
  // (vGestor en ia-guardrail.js). Viaja en las opciones, así que también en
  // el paquete de la segunda vuelta si se pide aparte.
  if (prompts.gestor && (receta.nombre === 'ficha' || receta.nombre === 'libre')) {
    const extra = Array.isArray(prompts.gestor.cifrasExtra) ? prompts.gestor.cifrasExtra : [];
    receta.opciones = { ...receta.opciones, gestor: prompts.gestor,
      cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra],
      // v424: las cifras que la base escribe (el teléfono, los días, la firma
      // del documento) son del código, no del modelo: se autorizan aunque la
      // casilla de cifras esté apagada. Las demás siguen prohibidas.
      ...(extra.length ? { permitirCifras: true } : {}),
      // El largo lo revisa vGestor en oraciones (o renglones del documento):
      // «Líneas exactas» ya no se cuenta en saltos de línea.
      ...(Number(prompts.gestor.v) >= 2 ? { lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa } : {}) };
  }

  // La primera vuelta es EXACTAMENTE la llamada de siempre.
  const contenidos = prompts.contents || [{ parts: [{ text: prompts.userPrompt }] }];
  const tG = Date.now();
  const { json, modelo } = await llamarGemini(prompts.systemPrompt, contenidos, apiKey, entrada.modelo, entrada.tipo || 'cobranza');
  const primeraMs = Date.now() - tG;

  const lectura = leerPrimeraVuelta(receta.nombre, json);
  let final;
  if (!lectura.texto) {
    // Sin texto no hay nada que revisar: el teléfono aquí lanza el error
    // con este mismo motivo y el gestor lo ve en su aviso.
    final = {
      ok: false, texto: '', textoPrimero: '', cortado: false, motivo: lectura.motivo,
      revision: null, seRepitio: false, mejoro: false, pendiente: '', correccion: null,
      receta: receta.nombre, opcionesRevision: receta.opciones,
      tiempos: { primeraMs, segundaMs: 0, totalMs: Date.now() - t0 },
    };
  } else {
    final = await revisarComoElTelefono({
      receta: receta.nombre, opciones: receta.opciones,
      textoCrudo: lectura.texto, cortado: lectura.cortado,
      systemPrompt: prompts.systemPrompt, userPrompt: prompts.userPrompt,
      apiKey, modelo, t0, primeraMs, aparte: false,
    });
  }
  // Lo de siempre (prompts, modelo, gemini) más el bloque final: un
  // cliente que solo entienda la respuesta vieja la sigue entendiendo.
  // v432: el banco lanzó y salió este camino; se dice.
  if (bancoError) final.banco = { error: bancoError };
  if (recadoAviso) final.recado = { aviso: recadoAviso };
  if (!delCrudo) return responder(200, { ...prompts, modelo, gemini: json, final });
  // v419: con el crudo, lo que deja la generación. Si la segunda vuelta se
  // pide aparte, el paquete lleva la base del diagnóstico para rearmarlo.
  const sc = salidaDelCrudo(delCrudo, prompts, json, final, modelo);
  if (final.correccion) final.correccion.diag = sc.base;
  if (bancoError) sc.extras.diagnostico = (sc.extras.diagnostico ? sc.extras.diagnostico + '\n\n' : '') + 'BANCO DE ANGEL\n  falló: ' + bancoError + '\n  salió por el camino de la v431';
  // v457: el recado salió por el modelo; se dice por qué.
  if (recadoAviso) sc.extras.diagnostico = (sc.extras.diagnostico ? sc.extras.diagnostico + '\n\n' : '') + 'BANCO DE RECADOS\n  ' + recadoAviso + '\n  salió por el modelo (el camino de la v456)';
  return responder(200, { ...prompts, modelo, gemini: json, final, ...sc.extras });
}

/**
 * ¿El paquete de `correccion` es el que devolvió el servidor? Se
 * comprueba la forma, no la procedencia: quien lo manda solo puede
 * estropear la revisión de su propio mensaje, y gemini-proxy ya acepta
 * cualquier prompt. Devuelve qué tiene mal, o '' si se puede usar.
 */
function problemaDelPaquete(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'no es un objeto';
  if (p.v !== 1) return 'versión desconocida (' + String(p.v) + ')';
  if (!Object.prototype.hasOwnProperty.call(SEGUNDA_VUELTA_POR_RECETA, p.receta)) return 'receta desconocida (' + String(p.receta) + ')';
  if (typeof p.textoCrudo !== 'string' || !p.textoCrudo.trim()) return 'falta el texto de la primera vuelta';
  if (!p.opciones || typeof p.opciones !== 'object' || Array.isArray(p.opciones)) return 'faltan las opciones de la revisión';
  if (typeof p.systemPrompt !== 'string') return 'falta el prompt de sistema';
  if (typeof p.userPrompt !== 'string' || !p.userPrompt) return 'falta el prompt del usuario';
  // El modelo va dentro de la URL de Gemini: solo un nombre, nada más.
  if (p.modelo != null && !/^[\w.-]+$/.test(String(p.modelo))) return 'el modelo no es un nombre válido (' + String(p.modelo) + ')';
  return '';
}

/** Segunda petición del modo final: solo la segunda vuelta, con el reloj entero. */
async function responderCorreccion(paquete, t0) {
  const problema = problemaDelPaquete(paquete);
  if (problema) {
    return responder(400, { error: { message: 'No se pudo usar el paquete de corrección: ' + problema + '. Se manda tal cual lo devolvió el servidor en final.correccion.' } });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return responder(500, { error: { message: 'Falta configurar GEMINI_API_KEY en las variables de entorno de Netlify.' } });
  }
  const modelo = paquete.modelo || MODELOS_REDACCION[0];
  const final = await revisarComoElTelefono({
    receta: paquete.receta, opciones: paquete.opciones,
    textoCrudo: paquete.textoCrudo, cortado: paquete.cortado,
    systemPrompt: paquete.systemPrompt, userPrompt: paquete.userPrompt,
    apiKey, modelo, t0, primeraMs: 0, aparte: true,
  });
  // v419: si el paquete lo pidió la hoja de Kotlin, trae la base del
  // diagnóstico: se rearma con el texto nuevo. El teléfono no la manda.
  if (paquete.diag && typeof paquete.diag === 'object') {
    return responder(200, { modelo, final, diagnostico: diagnosticoIA(paquete.diag, final, modelo) });
  }
  return responder(200, { modelo, final });
}

export const handler = async (event) => {
  // Solo lo usa el modo final, para repartir los 8,5 s entre las dos
  // vueltas. El camino de siempre no lo lee.
  const t0 = Date.now();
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

  // La segunda petición del modo final no trae cliente: trae el paquete
  // que devolvió la primera. Va antes de la comprobación del cliente, y
  // solo con `final: true` — sin él, esto no existe.
  if (entrada && entrada.final === true && entrada.correccion !== undefined) {
    return await responderCorreccion(entrada.correccion, t0);
  }

  // El modo crudo: la entrada se arma aquí y la petición sigue como si
  // el teléfono la hubiera mandado ya armada. En 'negociacion' y 'libre'
  // también salen los prompts (los del teléfono, no los del panel v2).
  let promptsDelCrudo = null;
  let delCrudo = null;   // v419: el crudo y lo que calculó su entrada
  if (entrada && entrada.crudo !== undefined) {
    let d;
    try {
      d = desdeCrudoIA(entrada.crudo);
    } catch (e) {
      return responder(400, { error: { message: 'No se pudo armar la entrada desde los datos crudos: ' + (e && e.message ? e.message : 'error desconocido') } });
    }
    // v419: las dos preguntas del recado que la hoja hacía antes de
    // generar. Si una para, se dice y NO se llama a Gemini (ni se escribe).
    if (d.aviso) return responder(200, { aviso: d.aviso });
    delCrudo = { crudo: entrada.crudo, d };
    entrada = { ...d.entrada, final: entrada.final, solo_prompt: entrada.solo_prompt, modelo: entrada.modelo };
    promptsDelCrudo = d.prompts;
    // v457 · El freno de la nota del recado, también en «Un número libre» y con
    // las frases que leerNotaRecadoIA no reconoce, y el freno por referencia
    // (lo que ese teléfono ya recibió: un cierre, un recado que no contestó, el
    // seguimiento de «quedó de avisarle»): el mismo aviso, sin Gemini y sin
    // memoria. Con el interruptor apagado, '' (la v456).
    const freno = frenoDelRecado(entrada, { crudo: delCrudo.crudo });
    if (freno) return responder(200, { aviso: freno });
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
    // v423: el prompt del gestor va primero cuando aplica (armarGestorIA
    // devuelve null si no); si no, el armador de siempre. v424: también antes
    // que los prompts del crudo del número libre (los de negociación no
    // aplican: su entrada no es de cobranza).
    // v457: en un recado, el prompt del modelo lee el nombre de la referencia
    // limpio (entradaParaElModelo; apagado o fuera del recado, la misma entrada).
    prompts = (PROMPT_V3 && armarGestorIA(entradaParaElModelo(entrada))) || promptsDelCrudo || armador(entrada);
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

  // v432 · El banco de Angel: solo en el modo final y en solo_prompt. Si
  // lanza, el camino de la v431 sigue entero y el error viaja.
  let banco = null, bancoError = '';
  if (BANCO_ANGEL && PROMPT_V3 && (entrada.final === true || entrada.solo_prompt)) {
    try {
      banco = armarBancoAngel(entrada, { crudo: delCrudo ? delCrudo.crudo : null });
    } catch (e) {
      banco = null;
      bancoError = String((e && e.message) || e || 'error desconocido');
    }
  }
  // v432 · La vuelta del banco ('banco-ya:') sobrevive a los mensajes por el
  // modelo: las palancas guardan dos rondas y dos generaciones por el modelo
  // (de noche, con nota, Alta, Corto…) la sacaban; el historial que la rehace
  // solo dura 30 días. Se copia a las palancas de este prompt (el prompt no
  // cambia: armarGestorIA solo lee las 'gestor:' y 'gestor-cierre:').
  if (BANCO_ANGEL && !banco && prompts && Array.isArray(prompts.palancas)) {
    const pals = (entrada.memoria && Array.isArray(entrada.memoria.palancasGastadas)) ? entrada.memoria.palancasGastadas : [];
    const ya = pals.filter(x => typeof x === 'string' && x.startsWith(PALANCA_BANCO_YA)).pop();
    if (ya && !prompts.palancas.includes(ya)) prompts = { ...prompts, palancas: [...prompts.palancas, ya] };
  }

  // v457 · El banco de recados: como el de Angel, solo en el modo final y en
  // solo_prompt. Si no aplica (el motivo) o lanza (el error), el recado lo
  // escribe el modelo y lo dice el diagnóstico.
  let recado = null, recadoAviso = '';
  if (RECADOS_BANCO && PROMPT_V3 && !banco && (entrada.final === true || entrada.solo_prompt)) {
    const porque = {};
    try {
      recado = armarRecadoBanco(entrada, { crudo: delCrudo ? delCrudo.crudo : null, porque });
      if (!recado && porque.motivo && !porque.noEsRecado) recadoAviso = 'no aplica: ' + porque.motivo;
    } catch (e) {
      recado = null;
      recadoAviso = 'falló: ' + String((e && e.message) || e || 'error desconocido');
    }
    // El freno por referencia sin el crudo (con él ya paró arriba): no hay
    // recado, tampoco del modelo.
    if (!recado && porque.freno) return responder(200, { aviso: porque.freno });
  }
  // v457 · El estado del banco de recados ('recado-ya:') sobrevive a los
  // recados por el modelo, igual que la vuelta del banco de Angel: la bolsa
  // 'recado' guarda dos rondas. Solo llega en la bolsa 'recado' (un recado).
  if (RECADOS_BANCO && !recado && prompts && Array.isArray(prompts.palancas)) {
    const pals = (entrada.memoria && Array.isArray(entrada.memoria.palancasGastadas)) ? entrada.memoria.palancasGastadas : [];
    const ya = pals.filter(x => typeof x === 'string' && x.startsWith(PALANCA_RECADO_YA)).pop();
    if (ya && !prompts.palancas.includes(ya)) prompts = { ...prompts, palancas: [...prompts.palancas, ya] };
  }

  // solo_prompt: para diagnóstico y para comparar contra lo que arma el
  // teléfono, sin gastar cuota de Gemini. (v432: con el banco, «BANCO · id»;
  // v457: con el banco de recados, igual.)
  if (entrada.solo_prompt) {
    if (banco) return responder(200, { ...promptsDelBanco(banco), modelo: 'banco' });
    if (recado) return responder(200, { ...promptsDelRecado(recado), modelo: 'banco-recado' });
    const conAvisos = { ...prompts, ...(bancoError ? { banco: { error: bancoError } } : {}), ...(recadoAviso ? { recado: { aviso: recadoAviso } } : {}) };
    return responder(200, bancoError || recadoAviso ? conAvisos : prompts);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return responder(500, {
      error: { message: 'Falta configurar GEMINI_API_KEY en las variables de entorno de Netlify.' },
      ...prompts,
    });
  }

  // El modo final se desvía AQUÍ y no antes: todo lo de arriba (errores,
  // escaneo, solo_prompt, la llave) le aplica igual que al de siempre.
  if (entrada.final === true) return await responderFinal(entrada, prompts, apiKey, t0, delCrudo, banco, bancoError, recado, recadoAviso);

  // Mensajes Directos manda una conversación de varios turnos; los otros
  // tres, un solo bloque de datos. Se respeta la forma que traiga cada uno.
  const contenidos = prompts.contents || [{ parts: [{ text: prompts.userPrompt }] }];
  // El mismo `tipo` que eligió el armador elige el perfil de generación.
  // Si no viene, es 'cobranza' — igual que arriba con ARMADORES.
  const { json, modelo } = await llamarGemini(prompts.systemPrompt, contenidos, apiKey, entrada.modelo, entrada.tipo || 'cobranza');

  // Los prompts viajan de vuelta SIEMPRE, con o sin error: la línea de
  // diagnóstico de la app los muestra, y sin ellos se perdería la única
  // forma de ver qué se le mandó de verdad al modelo.
  if (delCrudo) return responder(200, { ...prompts, modelo, gemini: json, ...salidaDelCrudo(delCrudo, prompts, json, null, modelo).extras });
  return responder(200, { ...prompts, modelo, gemini: json });
};
