// netlify/lib/banco-angel.mjs — el banco de Angel (v432).
//
// «Mensajes completamente diferentes pero con la misma idea.» Angel rechazó
// tres caminos (la gramática con sus frases, la IA escribiendo libre y un banco
// escrito por Claude: «siempre comienza igual, siempre tienen la misma cantidad
// de caracteres») y mandó 60 mensajes que SÍ le gustan (4-oct): 30 primeros
// mensajes a tres clientes y 30 de seguimiento. Aquí están TAL CUAL, como
// plantillas: solo cambian los datos del cliente. El texto original, intacto,
// vive en herramientas/banco-angel-ejemplos.md y la prueba de fidelidad
// (herramientas/banco-angel.mjs) lo compara palabra por palabra.
//
// LOS DOS CAMBIOS QUE PIDIÓ SOBRE SUS TEXTOS (los únicos de redacción):
//   1. «Agrega gestor de cobranza»: en cada primer mensaje la presentación dice
//      «…, gestor de cobranza de Banco Azteca.» («Mi nombre es …, soy gestor de
//      cobranza de Banco Azteca.»). Los de seguimiento no se presentan.
//   2. «El monto y su número de cuenta sí ponlos en negritas»: la cuenta y el
//      monto van en negritas de WhatsApp (*…*), con el tramo que él marcó en su
//      archivo («*#01-01-08624-0071816*», «*$1,375 de atraso*»). Lo demás, en
//      texto plano (sus otros ** —la despedida— se quitan).
//
// LO QUE SE ADAPTA AL CLIENTE (además de sus datos, la hora y el género):
//   · Las diez que escribió para la cuenta sin nombre (p03, p06, p09, p12,
//     p15, p18, p21, p24, p27, p30), a un cliente con nombre seguro, llevan su
//     trato y su nombre pegados al saludo, como las demás: «Buenas tardes,
//     señor Israel.», «Hola, buenas tardes, señor Israel.», «Hola, ¿qué tal?
//     Buenas tardes, señor Israel.» (sin trato, el nombre solo). Solo cambia
//     el saludo; sin nombre seguro salen como él las escribió.
//   · p08 y p20 («Hola, Judith, buenas tardes.»): él lo escribió así a una
//     señorita; a un señor va con su trato («Hola, señor Israel, buenas
//     tardes.»).
//
// LOS HUECOS (ninguno escribe una palabra que él no haya escrito):
//   {Saludo} {saludo}  «Buenos días / Buenas tardes» según la hora (todos sus
//                      ejemplos son de la tarde; de noche no hay banco, abajo).
//   {adios}            su despedida en la franja: la que escribió con «tarde»
//                      dice «día» en la mañana; la que escribió con «día» (en
//                      la tarde) sigue con «día». Así sus 60 salen idénticos
//                      en la tarde.
//   {tn}               trato + nombre de pila («señor Juan Humberto»):
//                      nombrePilaIA y tratoIA, como el prompt del gestor
//                      (casoGestorIA).
//   {nom}              p08 y p20: el nombre solo («Hola, Judith, …»), como él lo
//                      escribió a la señorita; al señor, con su trato.
//   {aQuien}           las diez de la cuenta sin nombre: «, señor Israel» (o
//                      «, Guadalupe» sin trato) pegado al saludo; vacío sin
//                      nombre seguro. El único hueco que puede quedar vacío.
//                      Sin nombre seguro, solo las de la cuenta sin nombre. Sin
//                      trato reconocido, cuentan como sin nombre un nombre de
//                      UNA palabra («GARCIA»: puede ser un apellido y saldría
//                      solo) y uno con abreviatura («MA. DE JESUS LOPEZ» o
//                      «MA.DE JESUS LOPEZ» dan la pila «Jesus»: «Hola, Jesus,
//                      …» a una clienta). Con trato o sin él, uno cuya pila
//                      puede ser apellido (nombreInseguro: «DEL ANGEL
//                      HERNANDEZ MARIA» daba «señor Angel»).
//   {yo} {yoPila}      el nombre del gestor del crudo, completo y de pila. Nunca
//                      «Angel» fijo: García y Romero usan el mismo APK.
//   {cuenta} {monto}   «#01-01-08624-0071816» y «$1,375».
//   {g:…}              lo que concuerda con el cliente: localizarle/localizarla,
//                      buscarle/buscarla, contactarlo/contactarla. Sin trato
//                      seguro, la forma con «le» que él usó sin saber a quién
//                      escribía («buscarle», «localizarle»); «contactarlo» no
//                      tiene forma neutra suya y esa plantilla no sale.
//
// LAS ETIQUETAS: primer mensaje / seguimiento; con nombre / sin nombre; la
// franja («ya estoy por terminar» (s11) y «Antes de terminar mi recorrido de
// hoy… antes de retirarme de la zona» (s30, que él tituló «Último seguimiento
// del recorrido»), solo en la tarde; «estoy por comenzar mi recorrido» (p07),
// «estoy por salir hacia la zona» (p14) y «estoy por comenzar las visitas»
// (p21) él los escribió en la tarde: salen a cualquier hora) y «hace un
// momento / hace rato» (solo si el anterior se mandó hoy y hace poco: 90
// minutos «hace un momento», 4 horas «hace rato»; el cliente ve la hora de
// cada mensaje en WhatsApp).
//
// DE NOCHE NO HAY BANCO (de las 19:00 en adelante): sus 60 textos son del
// recorrido de la tarde («Hoy voy a estar trabajando por su zona», «Sigo
// trabajando por la zona», «antes de llegar»). De noche dirían algo falso; sale
// la v431 tal cual. (Pregunta para Angel: si escribe de noche, que mande unos.)
//
// LO QUE TRAEN Y CHOCA CON REGLAS VIEJAS (él los escogió: mandan sus ejemplos y
// no se «arreglan»): el monto va dentro de una oración larga; dan dos salidas
// (el comprobante si ya pagó, el abono si no); algunos preguntan («¿Cómo
// está?»); y usan palabras que las listas NO_DECIR_* de www/ia-guardrail.js
// prohíben al modelo (sector, realizar, acudir, cuenta con, movimiento,
// sistema, comunicarme, apoyar, cubierto, asignados, acomodando, «Sé que
// quizá…»). Por eso el texto del banco no pasa por vGestor: lo revisa
// verificarTextoBanco (abajo), que comprueba lo que el código puso.
//
// CUÁNDO SE USA (bancoAplica): la ficha de cobranza, al deudor, en «Visita
// hoy» o «No sé si ya pagó», Presión Suave o Media, Extensión Normal o
// Detallado, con el monto capturado y la casilla de cifras encendida, sin nota
// en «Detalles a saber», sin oferta del PAX, sin pago sugerido, sin
// alternativa, sin líneas exactas, sin teléfono a incluir, sin promesa
// incumplida que decir, con nombre del gestor y número de cuenta, antes de las
// 19:00. Todo lo demás sigue por el camino de la v431 tal cual. Y solo en el
// modo final de armar-prompt (más solo_prompt, que lo enseña como «BANCO · id»).
//
// CÓMO ESCOGE (JS calcula, CLAUDE.md §1; determinista con la memoria):
//   · Seguimiento (decidirTipo) solo si HOY, desde que el cliente contestó por
//     última vez, ya se le mandó un mensaje con ESTA cuenta (su historial, con
//     fecha; la cuenta completa, traeLaCuenta), y además:
//       - después de ese mensaje el mismo teléfono solo recibió sus
//         seguimientos del banco: ni OTRA cuenta ni ningún otro mensaje sin
//         esta cuenta (la v431 al otro crédito sin escribir su cuenta). El
//         historial va por teléfono; el seguimiento no dice la cuenta ni el
//         monto y se leería como del otro crédito: si no, primer mensaje;
//       - pasaron al menos SEGUIMIENTO_DESDE_MIN (20) minutos desde ese mensaje:
//         el turno se guarda al abrir WhatsApp, no al enviar; si el gestor
//         regresa sin enviar y vuelve a generar, sale otro primer mensaje (con
//         presentación, cuenta y monto), no un seguimiento a nada.
//     Si no, primer mensaje. «Hace un momento / hace rato» cuenta desde el
//     último mensaje a ese teléfono, que entonces es de este crédito.
//   · Sin repetir hasta agotar: 'banco-ya:' guarda la vuelta (cabe en la ronda
//     de palancas más reciente, que es la que viaja; formato en leerVuelta).
//     Sale siempre de lo que le falta recibir; al final de la vuelta, si solo
//     falta la que acaba de generar y no mandó (regeneró), en su lugar sale
//     una que ya recibió y que no es reciente, ni de sus últimas, ni
//     descartada (la que falta sigue pendiente); solo si no hay ninguna, la
//     misma. Los mensajes por el modelo la arrastran (armar-prompt la
//     copia a sus palancas: guardan dos rondas y dos mensajes por el modelo la
//     sacaban). Si aun así falta (memoria vieja o borrada), se rehace con lo
//     que de verdad se le mandó (su historial, 30 días).
//   · Regenerar no gasta la vuelta: la que sale queda pendiente ('+p07@hora');
//     la siguiente vez, si el historial del teléfono la tiene después de esa
//     hora (con la cuenta de este cliente si es primer mensaje), cuenta como
//     recibida; si no, como descartada ('~p07': se evita al volver a generar
//     hasta que mande algo o cambie el día) y no cuenta. Sin historial (sin el
//     crudo) cuenta como recibida, que es lo seguro.
//   · De la vuelta, nunca una que ese cliente recibió en sus últimos mensajes
//     (las palancas 'banco:', su último generado y sus mensajes enviados,
//     reconocidos por su huella), ni una de las VENTANA_VUELTA (10; con pocas
//     plantillas, la mitad) últimas que recibió: al agotar la vuelta, la nueva
//     no empieza con lo que acaba de recibir (la anterior se guarda en orden,
//     '-p07'). Ni la última que salió a otro cliente (la apertura de la
//     memoria de variedad 'ficha', que es de todos los clientes) si queda otra
//     en la vuelta (nunca la vacía antes de agotar).
//   · Entre las que quedan, un arranque (saludo + presentación) distinto al de
//     lo último que recibió ESE cliente y a los tres últimos de la memoria de
//     variedad (de todos), si se puede. Con ESE cliente se compara además la
//     primera frase (lo que ve arriba en WhatsApp: «Buenas tardes, señor
//     Israel.» dos veces seguidas es «siempre comienza igual» aunque luego
//     diga «Soy…» o «Le habla…»). Si a una misma primera frase le quedan en la
//     vuelta más de la mitad de las pendientes (contando las que sirven a
//     cualquier hora), sale ya, aunque la haya usado otro cliente hace poco:
//     aplazarla la amontonaba al final de la vuelta (el mismo cliente recibía
//     tres o cuatro seguidos con la misma apertura). Lo que ve ese cliente
//     manda sobre lo que ve el gestor entre clientes. Si cabe justo en la
//     mitad (con nombre seguro, «Buenas tardes, señor X.» es la mitad de sus
//     primeros mensajes), la mitad de los clientes la toma ya y la otra mitad
//     después (faseDe, por su semilla): si no, toda la cartera la recibía la
//     misma semana. Con ese grupo, lo que ven otros clientes solo filtra si
//     deja al menos MIN_FORZADO (3): casi todo el grupo arranca igual y el
//     filtro dejaba solo p07 y p11 (p07 a 12 de 50 clientes nuevos el mismo
//     día). El orden lo da una semilla del cliente, el día y el tipo (la id va
//     primero en el hash: así el reparto es parejo).
//
// LA MEMORIA ENTRE CLIENTES: p08 y p20 a una señorita («Hola, Judith, …») y
// las diez de la cuenta sin nombre a un cliente sin trato («Buenas tardes,
// Guadalupe.») llevan el nombre solo, que variedadNormalizarIA no cambia por
// NOMBRE; y con un nombre de pila de tres palabras («señorita Maria de
// Lourdes») la normalización solo cambia las dos primeras y deja «NOMBRE
// Lourdes».
// armar-prompt pasa la memoria de variedad que escribe el banco por
// variedadSinNombreBanco (abajo) para que el nombre de este cliente no viaje
// al prompt de otro.
//
// INTERRUPTOR (CLAUDE.md §3): BANCO_ANGEL en false = la v431 idéntica.
// CONVAU_BANCO=apagado lo apaga solo para las herramientas (el paso del CI
// corre también con él apagado). Depende además de PROMPT_V3 (armar-prompt):
// con el prompt de siempre no hay banco.

import { casoGestorIA, nombreParaSaludarIA, ahoraLocal, PIDE_REQUERIDO,
         CIERRE_V477, sinVisitaV477, cierreDelCasoV477, elegirCierreV477, leerPalancaCierreV477, palancaCierreDeV477, PALANCA_CIERRE_V477,
         SEGUIMIENTO_V493, DIAS_SEGUIMIENTO_V493, diasDelHiloV493, diaDelMensajeV493, conDiaDelHiloV493, MISMO_DIA_V493_RX, NO_CONTESTO_V493_SRC,
         SIN_PLAZO_V494, sinPlazoV494 } from './prompt-gestor.mjs';
import { variedadNormalizarIA, variedadConTextoIA, claveHistorialDeIA, turnosDesdeIA, turnosVigentesIA } from '../../www/ia-entrada.js';
import { tratoIA } from '../../www/ia-nucleo.js';

export const BANCO_ANGEL = true && process.env.CONVAU_BANCO !== 'apagado';

// Las palancas que deja en la memoria (iaPalancas:<clave>). 'banco:p07' es la
// que salió; 'banco-ya:-p20.p03.p12.s05.~p09.+p07@lq3k2' la vuelta de los dos
// tipos (leerVuelta).
export const PALANCA_BANCO = 'banco:';
export const PALANCA_BANCO_YA = 'banco-ya:';

// ═════════════════════════════════════════════════════════════════
// LAS 60 PLANTILLAS (en el orden de su archivo)
// ═════════════════════════════════════════════════════════════════
//   id      p01–p30 primeros mensajes · s01–s30 seguimiento (su número)
//   nombre  'trato' ({tn}) · 'nombre' ({nom}) · 'sin' (sirve a todos; con
//           nombre seguro, {aQuien} lo pone en el saludo)
//   adios   la despedida que escribió: excelente|muybuen - dia|tarde
//   franja  'tarde' (solo en esa franja) · hoy: dice «hace un momento / hace
//           rato» (los minutos que
//           aguanta desde el mensaje anterior) · ej: el cliente de su ejemplo
//           (jh Juan Humberto, ju Judith, sn la cuenta sin nombre)
export const PLANTILLAS_V465 = [
  { id: 'p01', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'jh',
    t: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Hoy voy a estar trabajando por su zona y, mientras revisaba los domicilios que tengo dentro del recorrido, vi que su cuenta *{cuenta}* todavía me aparece con *{monto} de atraso*. Antes de acercarme preferí escribirle personalmente porque no quisiera llegar dando por hecho que sigue pendiente; quizá ya realizó algún pago y todavía no se refleja. Si ese es el caso, puede mandarme su comprobante y lo reviso con usted, y si todavía no ha podido atenderlo, cuénteme cómo se encuentra el pendiente y vemos de qué manera podemos avanzar hoy. Que tenga {adios}.' },
  { id: 'p02', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'ju',
    t: 'Hola, {tn}, {saludo}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy acomodando mi recorrido de hoy y antes de pasar por su sector quise {g:localizar} porque su cuenta *{cuenta}* todavía me aparece con *{monto} pendientes*. No quiero simplemente llegar a su domicilio sin saber cómo está la situación, por eso quería preguntarle directamente si ya tuvo oportunidad de realizar el pago o si todavía sigue pendiente. Si ya lo hizo, puede enviarme una foto del comprobante para revisarlo, y si aún no ha sido posible, dígame cómo se encuentra para saber si podemos avanzar con alguna cantidad y así organizar mi visita. Que tenga {adios}.' },
  { id: 'p03', tipo: 'primer', nombre: 'sin', adios: 'muybuen-tarde', ej: 'sn',
    t: '{Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Hoy me corresponde trabajar por su zona y, al revisar los pendientes que tengo para el recorrido, encontré su cuenta *{cuenta}*, donde actualmente me aparece un atraso de *{monto}*. Quise comunicarme antes de acudir porque puede ser que ya haya realizado algún movimiento y simplemente todavía no lo tenga actualizado; si ya pagó, mándeme su comprobante y con gusto lo reviso. Y si continúa pendiente, no quiero hacer una suposición sobre la cantidad que pueda tener disponible, así que dígame cómo se encuentra y, si cuenta con algún abono, puedo acercarme personalmente cuando esté por su domicilio. Que tenga {adios}.' },
  { id: 'p04', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'jh',
    t: 'Hola, {saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Antes de seguir con mi recorrido quería consultarle directamente por su cuenta *{cuenta}*, porque todavía me aparece un atraso de *{monto}*. Hoy voy a estar trabajando por su zona y preferí preguntarle primero cómo vamos, en lugar de pasar sin haber podido hablar con usted. Si ya realizó algún pago, envíeme el comprobante y lo revisamos; si todavía no ha sido posible, dígame qué posibilidad tiene en este momento y vemos si puedo acercarme a su domicilio para recibir algún abono. Que tenga {adios}.' },
  { id: 'p05', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'ju',
    t: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Le escribo porque hoy voy a estar cerca de su domicilio y, al revisar mi ruta, vi que todavía tengo pendiente darle seguimiento a la cuenta *{cuenta}*, que me aparece con *{monto} de atraso*. Quise avisarle con tiempo para saber cómo se encuentra ese pago y no llegar de manera inesperada; si ya tuvo oportunidad de realizarlo, puede mandarme el comprobante y lo verificamos. Si todavía no ha podido, dígame cómo está el pendiente y qué posibilidad tiene hoy, porque dependiendo de lo que me confirme puedo organizarme para pasar personalmente. Que tenga {adios}.' },
  { id: 'p06', tipo: 'primer', nombre: 'sin', adios: 'muybuen-dia', ej: 'sn',
    t: 'Hola, ¿qué tal? {Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Ando haciendo recorrido por su sector y quería ponerme en contacto con usted porque tengo pendiente revisar la cuenta *{cuenta}*, que en este momento me aparece con *{monto} de atraso*. Antes de llegar quise preguntarle directamente si ya pudo realizar algún pago, porque a veces uno ya hizo el movimiento y todavía no aparece actualizado; si ese fuera el caso, con el comprobante lo podemos revisar. Si aún continúa pendiente, cuénteme cómo está la situación y, si tiene alguna cantidad que pueda abonar, puedo pasar con usted cuando esté por la zona. Que tenga {adios}.' },
  { id: 'p07', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'jh',
    t: '{Saludo}, {tn}. Le habla {yo}, gestor de cobranza de Banco Azteca. Estoy por comenzar mi recorrido y antes de considerar su domicilio dentro de las visitas de hoy quería confirmar cómo vamos con su cuenta *{cuenta}*, que todavía me aparece con *{monto} de atraso*. No quiero asumir que el pago sigue pendiente sin antes preguntarle, porque puede que ya haya realizado algún abono. Si ya lo hizo, mándeme el comprobante y lo reviso; y si todavía no, dígame qué posibilidad tiene hoy para que yo sepa si puedo acercarme y atender el pendiente directamente con usted. Que tenga {adios}.' },
  { id: 'p08', tipo: 'primer', nombre: 'nombre', adios: 'excelente-dia', ej: 'ju',
    t: 'Hola, {nom}, {saludo}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy revisando los domicilios que voy a visitar durante el día y quise escribirle antes de pasar por su sector porque su cuenta *{cuenta}* todavía me aparece con *{monto}*. Más que nada quería saber cómo vamos con eso y darle oportunidad de decirme si ya pudo realizar el pago. Si ya está cubierto, mándeme el comprobante y lo revisamos para no dejarlo como pendiente; si todavía no ha podido, dígame cómo se encuentra y si tiene alguna posibilidad de hacer un abono hoy, para ver si alcanzo a pasar con usted. Que tenga {adios}.' },
  { id: 'p09', tipo: 'primer', nombre: 'sin', adios: 'muybuen-tarde', ej: 'sn',
    t: '{Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Hoy estaré trabajando por su zona y antes de seguir con el recorrido quise ponerme en contacto por la cuenta *{cuenta}*, donde me aparece un atraso de *{monto}*. Preferí escribirle primero porque quizá ya tuvo oportunidad de hacer el pago y todavía no se refleja en el sistema; si es así, con que me envíe su comprobante lo revisamos. Si sigue pendiente, tampoco quiero asumir qué cantidad tiene disponible, así que dígame cómo está la situación y, si cuenta con algún abono, puedo acercarme personalmente para recibirlo cuando esté por su domicilio. Que tenga {adios}.' },
  { id: 'p10', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'jh',
    t: 'Hola, {saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Quería aprovechar que hoy me encuentro trabajando por su zona para preguntarle directamente por el pendiente de la cuenta *{cuenta}*, que actualmente me aparece con *{monto} de atraso*. Antes de pasar preferí saber cómo está la situación con usted, porque puede que ya haya realizado algún pago o que todavía no haya podido hacerlo. Si ya pagó, envíeme el comprobante y lo reviso; si continúa pendiente, cuénteme con qué posibilidad cuenta hoy y, de acuerdo con lo que me diga, puedo pasar a su domicilio para avanzar con algún abono. Que tenga {adios}.' },
  { id: 'p11', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'ju',
    t: '{Saludo}, {tn}. ¿Cómo está? Soy {yo}, gestor de cobranza de Banco Azteca. Le escribo porque hoy tengo recorrido por su zona y, al revisar mis pendientes, todavía me aparece su cuenta *{cuenta}* con *{monto} de atraso*. Quise preguntarle personalmente cómo vamos antes de acudir a su domicilio, porque no quiero llegar suponiendo que no ha realizado nada. Si ya tuvo oportunidad de pagar, puede mandarme el comprobante y lo revisamos; si aún no, dígame cómo se encuentra el pendiente y si tiene alguna cantidad disponible para avanzar hoy, para saber si puedo pasar cuando esté cerca. Que tenga {adios}.' },
  { id: 'p12', tipo: 'primer', nombre: 'sin', adios: 'muybuen-dia', ej: 'sn',
    t: 'Hola, {saludo}{aQuien}. Mi nombre es {yo}, soy gestor de cobranza de Banco Azteca. Me estoy poniendo en contacto porque hoy voy a trabajar por su zona y tengo dentro del recorrido la cuenta *{cuenta}*, que me aparece con *{monto} pendientes*. Antes de acudir quería confirmar directamente con usted si ya realizó algún pago o si todavía no ha podido atenderlo. Si ya está pagado, puede enviarme el comprobante para revisarlo y evitar que quede pendiente por falta de actualización; si todavía no, dígame cómo está la situación y si existe alguna cantidad con la que pueda avanzar hoy para que yo pueda pasar personalmente. Que tenga {adios}.' },
  { id: 'p13', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'jh',
    t: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Ando haciendo mi recorrido por el sector y quise {g:localizar} porque la cuenta *{cuenta}* todavía me aparece con *{monto} de atraso*. No quisiera llegar a su domicilio sin antes saber cómo vamos; por eso prefiero preguntarle directamente si ya realizó algún pago, si tiene comprobante que podamos revisar o si todavía sigue pendiente. Cualquiera de esas opciones está bien, solamente necesito saber cómo está actualmente para organizar mi recorrido y, en caso de que pueda apoyar con un abono, acercarme personalmente. Que tenga {adios}.' },
  { id: 'p14', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'ju',
    t: 'Hola, {tn}. {Saludo}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy por salir hacia la zona donde tengo que trabajar hoy y quise escribirle antes porque su cuenta *{cuenta}* todavía aparece con un pendiente de *{monto}*. ¿Ya tuvo oportunidad de revisar lo del pago? Se lo pregunto porque antes de pasar prefiero saber si ya quedó atendido o si todavía está en proceso. Si ya realizó algún depósito, puede enviarme su comprobante y con gusto lo reviso; si no ha sido posible, dígame qué posibilidad tiene hoy y vemos si puedo acercarme por algún abono. Que tenga {adios}.' },
  { id: 'p15', tipo: 'primer', nombre: 'sin', adios: 'muybuen-tarde', ej: 'sn',
    t: '{Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Quería avisarle que hoy estaré trabajando por su sector y aprovechar para revisar con usted el pendiente de la cuenta *{cuenta}*, que todavía me aparece por *{monto}*. Antes de pasar quise saber si ya pudo realizar el pago, porque quizá la cuenta ya cambió y simplemente todavía no se actualiza del lado que estoy revisando. Si ya pagó, mándeme el comprobante y lo verifico; si sigue pendiente, cuénteme cómo se encuentra y, si tiene algún monto disponible, puedo pasar por su domicilio para atenderlo directamente con usted. Que tenga {adios}.' },
  { id: 'p16', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'jh',
    t: 'Hola, {saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy dando seguimiento a los domicilios que tengo asignados para hoy y antes de acercarme quería consultar con usted lo de la cuenta *{cuenta}*, porque todavía me aparece un atraso de *{monto}*. No sé si ya tuvo oportunidad de realizar algún pago, por eso preferí preguntarle en lugar de asumir que continúa igual. Si ya hizo algún movimiento, envíeme el comprobante y lo revisamos; si todavía no, dígame cómo está el pendiente y si tiene posibilidad de avanzar con alguna cantidad hoy, para saber si paso personalmente. Que tenga {adios}.' },
  { id: 'p17', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'ju',
    t: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Hoy voy a estar trabajando cerca de su domicilio y antes de llegar quise comunicarme porque vi que la cuenta *{cuenta}* todavía me aparece con *{monto} de atraso*. Quería preguntarle cómo vamos y si ya logró realizar algún pago. Si ya quedó, puede mandarme el comprobante y lo reviso para confirmar que esté todo correcto; si aún no, no quisiera hacerle una pregunta suponiendo qué cantidad tiene disponible, así que dígame cómo se encuentra el pendiente y vemos qué podemos hacer hoy. Que tenga {adios}.' },
  { id: 'p18', tipo: 'primer', nombre: 'sin', adios: 'muybuen-dia', ej: 'sn',
    t: 'Hola, {saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Estoy por su zona durante el día y, antes de continuar con mi recorrido, quería ponerme en contacto por la cuenta *{cuenta}*, que actualmente me aparece con *{monto} de atraso*. Quise {g:buscar} primero porque no quisiera llegar sin saber si ya tuvo oportunidad de realizar el pago. Si ya lo hizo, envíeme el comprobante y lo revisamos; y si todavía no ha sido posible, dígame si tiene alguna cantidad disponible para que, cuando esté cerca, pueda pasar a recibir el abono y dejar atendido lo que sea posible. Que tenga {adios}.' },
  { id: 'p19', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'jh',
    t: '{Saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Le escribo porque hoy estaré recorriendo su sector y quise saber directamente con usted cómo se encuentra el pendiente de la cuenta *{cuenta}*, donde todavía me aparecen *{monto} de atraso*. Si usted ya realizó algún pago, puede enviarme el comprobante y lo revisamos juntos; si todavía no ha podido, también está bien, solamente necesito saber cómo está el asunto actualmente para no llegar sin haberlo consultado. Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio y recibir algún abono. Que tenga {adios}.' },
  { id: 'p20', tipo: 'primer', nombre: 'nombre', adios: 'excelente-dia', ej: 'ju',
    t: 'Hola, {nom}, {saludo}. Soy {yo}, gestor de cobranza de Banco Azteca. Estoy revisando mi recorrido y antes de continuar quería preguntarle por su cuenta *{cuenta}*, que todavía me aparece con *{monto} pendientes*. Puede que ya haya tenido oportunidad de atenderla y simplemente yo todavía no tenga reflejado el movimiento, por eso quise consultarlo directamente con usted. Si ya pagó, mándeme su comprobante y lo reviso; si aún no, cuénteme cómo se encuentra y qué posibilidad tiene hoy, porque si cuenta con algún abono puedo acercarme personalmente cuando esté por su zona. Que tenga {adios}.' },
  { id: 'p21', tipo: 'primer', nombre: 'sin', adios: 'muybuen-tarde', ej: 'sn',
    t: '{Saludo}{aQuien}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy por comenzar las visitas que tengo programadas en su zona y antes de hacerlo quise revisar con usted la cuenta *{cuenta}*, que me aparece con *{monto} de atraso*. Prefiero preguntarle primero si ya pudo realizar el pago o si todavía está pendiente, porque así puedo organizar mejor mi recorrido y no acudir sin saber cómo se encuentra la situación. Si ya pagó, envíeme el comprobante y lo verificamos; si no, dígame si tiene algún monto disponible para apoyar hoy y puedo pasar personalmente por el domicilio. Que tenga {adios}.' },
  { id: 'p22', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'jh',
    t: 'Hola, {saludo}, {tn}. Le escribe {yo}, gestor de cobranza de Banco Azteca. Quería ponerme en contacto antes de pasar por su zona porque tengo pendiente revisar la cuenta *{cuenta}*, que me sigue apareciendo con *{monto} de atraso*. Me gustaría saber cómo vamos antes de tomar en cuenta su domicilio dentro del recorrido; si ya realizó algún pago, puede mandarme el comprobante y lo revisamos, y si todavía no, dígame cómo está actualmente el pendiente y si tiene alguna cantidad que pueda abonar. Con eso yo sé cómo organizarme y puedo acercarme cuando corresponda. Que tenga {adios}.' },
  { id: 'p23', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'ju',
    t: '{Saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. ¿Cómo va su día? Le escribo porque hoy estoy trabajando por su zona y al revisar mis pendientes vi nuevamente la cuenta *{cuenta}*, con *{monto} de atraso*. Quise preguntarle antes de pasar si ya pudo revisar lo del pago, porque no quiero asumir que continúa pendiente sin darle oportunidad de comentarme. Si ya lo realizó, mándeme el comprobante y lo verificamos; si todavía no, dígame cómo se encuentra la situación y si tiene alguna posibilidad de hacer un abono para saber si paso con usted. Que tenga {adios}.' },
  { id: 'p24', tipo: 'primer', nombre: 'sin', adios: 'muybuen-dia', ej: 'sn',
    t: 'Hola, {saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Hoy me toca recorrer su sector y quise escribirle antes porque en mi revisión aparece todavía pendiente la cuenta *{cuenta}*, con *{monto} de atraso*. Quería saber si ya tuvo oportunidad de atender ese pago o si aún sigue pendiente. Si ya quedó cubierto, envíeme el comprobante y lo reviso para confirmar que todo esté correcto; si no, cuénteme con qué posibilidad cuenta hoy y, si tiene algún abono disponible, puedo pasar personalmente cuando esté por su domicilio. Que tenga {adios}.' },
  { id: 'p25', tipo: 'primer', nombre: 'trato', adios: 'excelente-tarde', ej: 'jh',
    t: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Antes de seguir con mi recorrido quise comunicarme con usted porque todavía tengo pendiente darle seguimiento a la cuenta *{cuenta}*, donde aparece un atraso de *{monto}*. Puede que ya haya realizado un pago y simplemente falte actualizarlo, o quizá todavía no haya podido hacerlo; por eso prefiero que me diga usted cómo vamos. Si ya pagó, con el comprobante lo revisamos, y si continúa pendiente, dígame qué posibilidad tiene hoy para saber si puedo acercarme y recibir algún abono. Que tenga {adios}.' },
  { id: 'p26', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'ju',
    t: 'Hola, {tn}. {Saludo}. Soy {yo}, gestor de cobranza de Banco Azteca. Estoy organizando las visitas que todavía me faltan por realizar y antes de pasar por su zona quería confirmar cómo se encuentra su cuenta *{cuenta}*, que me aparece con *{monto} pendientes*. No quisiera llegar sin avisarle ni asumir que no ha podido pagar; si ya realizó algún depósito, puede enviarme el comprobante y con eso lo revisamos. Si sigue pendiente, dígame qué posibilidad tiene en este momento y veo si puedo pasar con usted para recibir un abono. Que tenga {adios}.' },
  { id: 'p27', tipo: 'primer', nombre: 'sin', adios: 'excelente-tarde', ej: 'sn',
    t: '{Saludo}{aQuien}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Le escribo porque hoy voy a estar por su zona y quiero dejar bien organizado el recorrido antes de continuar. En la cuenta *{cuenta}* todavía me aparece un atraso de *{monto}*, así que quería preguntarle directamente si ya pudo realizar algún pago. Si ya está hecho, mándeme el comprobante y lo revisamos; si no ha sido posible, dígame cómo se encuentra el pendiente y si cuenta con alguna cantidad para abonar, porque todavía estoy cerca y podría acercarme personalmente. Que tenga {adios}.' },
  { id: 'p28', tipo: 'primer', nombre: 'trato', adios: 'excelente-dia', ej: 'jh',
    t: 'Hola, {saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy por su sector y quise {g:localizar} antes de acercarme porque la cuenta *{cuenta}* todavía me aparece con *{monto} de atraso*. Quisiera saber si ya tuvo oportunidad de hacer algún pago o si sigue pendiente; si ya lo hizo, envíeme el comprobante y con gusto lo reviso. Si todavía no ha podido atenderlo, dígame cómo está el pendiente actualmente y vemos si podemos avanzar con alguna cantidad hoy. De esa manera sé si contemplar su domicilio dentro de las visitas que me faltan. Que tenga {adios}.' },
  { id: 'p29', tipo: 'primer', nombre: 'trato', adios: 'muybuen-tarde', ej: 'ju',
    t: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Me estoy comunicando porque hoy estaré trabajando por su sector y antes de llegar quise saber cómo vamos con su cuenta *{cuenta}*, que actualmente me aparece con *{monto} de atraso*. Prefiero preguntarle directamente porque a veces el pago ya se hizo y simplemente todavía no se refleja del lado que estamos revisando. Si ya pagó, envíeme el comprobante y lo verificamos; si aún no ha sido posible, dígame qué posibilidad tiene hoy y, si cuenta con algún abono, puedo acercarme personalmente a su domicilio. Que tenga {adios}.' },
  { id: 'p30', tipo: 'primer', nombre: 'sin', adios: 'excelente-dia', ej: 'sn',
    t: 'Hola, {saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Antes de continuar con el recorrido de hoy quise comunicarme con usted por la cuenta *{cuenta}*, que todavía me aparece con *{monto} de atraso*. Quería saber primero cómo se encuentra ese pendiente y si ya tuvo oportunidad de realizar algún pago. Si ya lo hizo, puede mandarme su comprobante para revisarlo; si todavía no, dígame cómo está la situación y si tiene alguna cantidad disponible para avanzar, porque voy a seguir cerca de su zona y puedo pasar personalmente si es posible. Que tenga {adios}.' },
  { id: 's01', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', hoy: 90, ej: 'jh',
    t: 'Hola, {saludo}. Solo vuelvo a escribirle porque hace un momento le dejé mensaje y todavía no he logrado confirmar cómo vamos con el pendiente de su cuenta. Sigo trabajando por la zona y antes de continuar con los demás domicilios quería saber si ya tuvo oportunidad de realizar algún pago o si todavía sigue pendiente. Si ya lo hizo, puede mandarme el comprobante y lo reviso con gusto; si aún no, dígame cómo se encuentra la situación para saber si todavía puedo pasar con usted hoy. Que tenga {adios}.' },
  { id: 's02', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Retomo el mensaje anterior porque todavía estoy por su sector y quería saber si alcanzó a revisarlo. No he podido confirmar si la cuenta ya tuvo algún movimiento o si continúa pendiente, y prefiero preguntarle directamente antes de seguir con mi recorrido. Si ya realizó el pago, envíeme el comprobante y lo verificamos; si todavía no, cuénteme cómo está el pendiente y vemos si existe posibilidad de avanzar hoy. Que tenga {adios}.' },
  { id: 's03', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', hoy: 90, ej: 'jh',
    t: 'Hola, ¿cómo está? {Saludo}. Le vuelvo a escribir porque no quisiera terminar mi recorrido sin antes saber cómo quedó lo que le comenté hace un momento. Si ya tuvo oportunidad de realizar el pago, puede mandarme el comprobante y yo lo reviso; si todavía no ha podido, no hay problema, solamente necesito saber cómo se encuentra para saber si puedo acercarme a su domicilio y atender algún abono. Que tenga {adios}.' },
  { id: 's04', tipo: 'seguimiento', nombre: 'sin', adios: 'muybuen-dia', ej: 'jh',
    t: '{Saludo}. Todavía me encuentro trabajando por su zona y por eso quería confirmar con usted antes de acercarme. No he logrado saber si ya quedó realizado el pago de la cuenta o si continúa pendiente, y necesito organizar los domicilios que todavía tengo por visitar. Si ya pagó, mándeme su comprobante y lo reviso; si no, dígame si tiene alguna cantidad disponible para abonar y así sé si paso con usted. Que tenga {adios}.' },
  { id: 's05', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. ¿Pudo revisar lo del pago que le comenté? Sigo por la zona y quise volver a {g:localizar} porque todavía no sé si ya quedó atendido el pendiente. Si ya realizó algún movimiento, envíeme el comprobante y lo verificamos; y si todavía no ha podido, dígame cómo se encuentra y qué posibilidad tiene hoy para que, si corresponde, pueda pasar personalmente antes de continuar con mi recorrido. Que tenga {adios}.' },
  { id: 's06', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Solo quería darle continuidad al mensaje anterior y saber cómo vamos. No quiero estarle escribiendo de más, pero como todavía estoy trabajando por el sector necesito confirmar si el pago ya se realizó o si sigue pendiente. Si ya lo hizo, con el comprobante puedo revisarlo; si todavía no, dígame cómo está el asunto y vemos si hoy podemos avanzar con alguna cantidad. Que tenga {adios}.' },
  { id: 's07', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Vuelvo a comunicarme porque quería confirmar si por casualidad ya pudo realizar el pago que tenía pendiente. En caso de que sí, mándeme por favor el comprobante para revisarlo y evitar que la cuenta se quede pendiente únicamente porque todavía no se actualiza. Si todavía no ha podido, también puede decirme cómo se encuentra y vemos qué posibilidad hay de avanzar hoy. Que tenga {adios}.' },
  { id: 's08', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Quería preguntarle si ya tuvo oportunidad de revisar mi mensaje anterior. Si todavía no ha sido posible cubrir el pendiente, no quiero hacerle suponer una cantidad específica; dígame con qué posibilidad cuenta en este momento y, como sigo trabajando por su zona, puedo organizarme para pasar personalmente por algún abono. Si ya realizó el pago, mándeme el comprobante y lo revisamos. Que tenga {adios}.' },
  { id: 's09', tipo: 'seguimiento', nombre: 'sin', adios: 'muybuen-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Solo paso nuevamente por aquí para no dejar pendiente la comunicación de hoy. Sé que quizá todavía no había tenido oportunidad de responderme, por eso quería confirmar antes de terminar mi recorrido si ya pudo atender el pago o si continúa pendiente. Con el comprobante puedo revisar si ya quedó cubierto, y si todavía no, dígame cómo se encuentra para saber si alcanzo a pasar con usted. Que tenga {adios}.' },
  { id: 's10', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. ¿Me ayuda confirmándome por favor cómo vamos con el pago? Todavía estoy trabajando por su sector y necesito saber si paso por su domicilio o si ya quedó atendida la cuenta. Si ya realizó algún pago, mándeme el comprobante y lo verificamos; si sigue pendiente, dígame si cuenta con algún abono disponible para saber cómo organizar mi recorrido. Que tenga {adios}.' },
  { id: 's11', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', franja: 'tarde', ej: 'jh',
    t: 'Hola, {saludo}. Ya estoy por terminar la parte del recorrido que tengo en su zona y antes de retirarme quería volver a comunicarme con usted. Todavía no he podido confirmar si el pendiente de la cuenta ya quedó atendido o si continúa pendiente. Si ya pagó, envíeme su comprobante y lo reviso; si todavía no, todavía puedo acercarme si cuenta con alguna cantidad para abonar. Que tenga {adios}.' },
  { id: 's12', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Le vuelvo a escribir porque quería darle seguimiento personalmente y no dejar el tema a medias. No sé si ya tuvo oportunidad de revisar lo que le comenté, por eso prefiero preguntarle directamente cómo vamos antes de seguir con mi ruta. Si ya realizó el pago, mándeme el comprobante y lo revisamos; si todavía no, cuénteme cómo está la situación y vemos qué podemos hacer hoy. Que tenga {adios}.' },
  { id: 's13', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. ¿Me puede ayudar solamente confirmándome cómo quedó lo del pago? Con eso sé cómo continuar con mi recorrido. Si ya fue realizado, puede enviarme el comprobante y lo reviso; y si todavía está pendiente, dígame para saber si debo pasar por su domicilio y revisar algún abono. No quiero hacerle perder tiempo, solamente necesito confirmar cómo estamos. Que tenga {adios}.' },
  { id: 's14', tipo: 'seguimiento', nombre: 'sin', adios: 'muybuen-dia', ej: 'jh',
    t: '{Saludo}. Quería volver a revisar con usted lo que quedó pendiente porque a veces el pago ya se realizó y todavía no se alcanza a reflejar. Si usted ya tuvo oportunidad de hacerlo, mándeme el comprobante y con gusto lo verifico para saber que está todo bien. Si todavía no ha podido, dígame cómo se encuentra el pendiente y si tiene alguna posibilidad de avanzar hoy para saber si paso personalmente. Que tenga {adios}.' },
  { id: 's15', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Solo retomo el mensaje anterior para confirmar si podemos atender hoy el pendiente que le comenté. No quiero repetirle toda la información, solamente saber si ya pudo realizar algún pago o si sigue pendiente. Si ya quedó, envíeme el comprobante y lo revisamos; si aún no, como todavía estoy por la zona puedo acercarme por un abono si cuenta con alguna cantidad disponible. Que tenga {adios}.' },
  { id: 's16', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', hoy: 240, ej: 'jh',
    t: '{Saludo}. ¿Cómo vamos? Quería saber si ya pudo avanzar con lo que le comenté hace rato. Todavía estoy trabajando por el sector y, dependiendo de lo que me confirme, puedo pasar por su domicilio antes de retirarme de la zona. Si ya pagó, mándeme el comprobante para revisarlo y, si todavía no, dígame cómo se encuentra el pendiente para saber si podemos avanzar con alguna cantidad. Que tenga {adios}.' },
  { id: 's17', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'sn',
    t: 'Hola, {saludo}. Solo quería confirmar si ya pudo atender el pendiente de *{monto}* que le comenté anteriormente. Como todavía sigo por su sector, quería saber si debo pasar por su domicilio o si ya quedó realizado el pago. Si ya lo hizo, envíeme el comprobante y lo reviso; si todavía no, dígame qué posibilidad tiene hoy para que pueda organizarme y, si es posible, pasar por algún abono. Que tenga {adios}.' },
  { id: 's18', tipo: 'seguimiento', nombre: 'trato', adios: 'excelente-dia', ej: 'ju',
    t: '{Saludo}, {tn}. Le vuelvo a escribir porque todavía no he logrado confirmar cómo quedó el pendiente de *{monto}*. No quiero suponer que sigue igual si quizá ya tuvo oportunidad de pagar, así que preferí preguntarle nuevamente. Si ya lo realizó, mándeme su comprobante y lo verificamos; si todavía no, dígame cómo se encuentra y si tiene alguna cantidad disponible para avanzar, porque todavía estoy trabajando por su zona. Que tenga {adios}.' },
  { id: 's19', tipo: 'seguimiento', nombre: 'trato', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}, {tn}. Solo retomo el mensaje que le envié porque todavía tengo pendiente confirmar lo de su cuenta, donde aparecen *{monto} de atraso*. Quería saber si ya tuvo oportunidad de realizar algún pago; si es así, envíeme el comprobante y lo reviso. Y si todavía no ha podido atenderlo, dígame cómo se encuentra el pendiente y si cuenta con alguna posibilidad de hacer un abono hoy, para saber si paso personalmente antes de terminar mi recorrido. Que tenga {adios}.' },
  { id: 's20', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Todavía estoy cerca y antes de retirarme de este sector quise volver a comunicarme con usted. No he podido confirmar si la cuenta ya tuvo algún movimiento o si continúa pendiente, así que quería darle oportunidad de decirme cómo vamos. Si ya pagó, con su comprobante lo revisamos; si todavía no, dígame si cuenta con alguna cantidad disponible y puedo acercarme antes de continuar con el resto de mi recorrido. Que tenga {adios}.' },
  { id: 's21', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Como le comenté anteriormente, sigo trabajando por su zona y antes de acercarme quería confirmar con usted cómo vamos con el pendiente y si se encuentra disponible para atenderme. Si ya realizó el pago, puede enviarme el comprobante y lo revisamos; si todavía no ha sido posible, dígame si cuenta con algún abono y así sé si paso personalmente por su domicilio. Que tenga {adios}.' },
  { id: 's22', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Vuelvo a escribirle porque quizá todavía no cuenta con todo lo del pendiente y quería saber cómo se encuentra la situación. No necesito que me dé una respuesta sobre algo que no tenga disponible; simplemente dígame con qué posibilidad cuenta hoy y, como sigo trabajando por la zona, puedo organizarme para pasar por el abono que sea posible. Si ya realizó algún pago, envíeme el comprobante para revisarlo. Que tenga {adios}.' },
  { id: 's23', tipo: 'seguimiento', nombre: 'sin', adios: 'muybuen-tarde', ej: 'jh',
    t: 'Hola, {saludo}. ¿Pudo revisar lo que le comenté? Todavía ando haciendo recorrido por la zona y quería saber cómo vamos antes de seguir avanzando. Si ya quedó realizado el pago, mándeme el comprobante y lo verificamos; si todavía está pendiente, cuénteme qué posibilidad tiene hoy y veo si alcanzo a pasar por su domicilio. Que tenga {adios}.' },
  { id: 's24', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Le vuelvo a escribir porque estoy terminando de organizar los domicilios que todavía necesito atender hoy y su cuenta sigue dentro de los pendientes que estoy revisando. Antes de pasar quería confirmar directamente con usted si ya realizó algún pago. Si ya está hecho, mándeme el comprobante y lo verificamos; si todavía no, dígame cómo se encuentra el pendiente y, si cuenta con alguna cantidad para abonar, todavía puedo acercarme personalmente. Que tenga {adios}.' },
  { id: 's25', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Solo quería darle continuidad al mensaje anterior y saber cómo vamos. Entiendo que quizá no haya tenido oportunidad de responderme todavía, por eso vuelvo a preguntarle antes de terminar mi recorrido. Si ya realizó el pago, envíeme el comprobante y lo reviso; si sigue pendiente, dígame cómo está la situación y vemos si hoy podemos avanzar con alguna cantidad. Que tenga {adios}.' },
  { id: 's26', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. ¿Ya pudo revisar lo del pago? Le pregunto porque todavía me encuentro trabajando por su zona y necesito organizar las visitas que me faltan. Si ya lo realizó, puede mandarme el comprobante para revisarlo; si todavía no, cuénteme cómo está el pendiente y si tiene posibilidad de apoyar hoy, para saber si paso personalmente antes de continuar con mi recorrido. Que tenga {adios}.' },
  { id: 's27', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Solo vuelvo a escribirle para confirmar si podemos atender hoy el pendiente que le comenté anteriormente. Si ya quedó realizado, envíeme el comprobante y lo revisamos; si todavía no ha sido posible, sigo por la zona y puedo acercarme por algún abono de acuerdo con lo que tenga disponible. Con que me confirme cómo vamos me ayuda para saber cómo organizarme. Que tenga {adios}.' },
  { id: 's28', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', ej: 'jh',
    t: '{Saludo}. Quizá no había tenido oportunidad de contestarme, por eso quise volver a {g:contactar} antes de terminar mi recorrido. Quería saber si ya pudo realizar algún pago o si todavía podemos contar con un abono. Si ya quedó cubierto, mándeme el comprobante y lo reviso; si sigue pendiente, dígame cómo se encuentra la situación y veo si todavía alcanzo a pasar personalmente por su domicilio. Que tenga {adios}.' },
  { id: 's29', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-tarde', ej: 'jh',
    t: 'Hola, {saludo}. Le escribo nuevamente porque sigo dando seguimiento a su cuenta y todavía estoy trabajando por la zona. Quería confirmar si ya tuvo oportunidad de realizar el pago o si continúa pendiente, porque no quisiera que después quedara como si no hubiera podido {g:localizar}. Si ya pagó, puede enviarme el comprobante para revisarlo y dejarlo identificado; si todavía no, dígame cómo está el pendiente y si cuenta con alguna cantidad para avanzar hoy, para saber si paso personalmente. Que tenga {adios}.' },
  { id: 's30', tipo: 'seguimiento', nombre: 'sin', adios: 'excelente-dia', franja: 'tarde', ej: 'jh',
    t: '{Saludo}. Antes de terminar mi recorrido de hoy quería volver a comunicarme con usted porque todavía no he podido confirmar cómo quedó el pendiente de su cuenta. Si ya tuvo oportunidad de realizar el pago, envíeme el comprobante y con gusto lo reviso; si todavía no ha sido posible, dígame cómo se encuentra y si cuenta con alguna cantidad para abonar, porque todavía tengo posibilidad de acercarme por su domicilio antes de retirarme de la zona. Que tenga {adios}.' },
];

// ═════════════════════════════════════════════════════════════════
// v466 · SUS 60, SIN LA ZONA NI EL PARCIAL Y PIDIENDO SU PAGO
// ═════════════════════════════════════════════════════════════════
// Angel (9-oct): «ya no pidas abono parcial, pide el requerido, no menciones
// que ando en su zona o sector, cambia la forma de decirlo o dame opciones, no
// digas que soy su gestor asignado». De las cuatro formas que se le dieron
// escogió dos para decir por qué le escribe: «Le escribo para darle
// seguimiento a su cuenta…» y «Revisando su cuenta…, todavía me aparece…»
// (sus 60 las alternan con otras palabras; su día de pago sigue en la v464).
// Lo que cambió en cada uno, y nada más:
//   · sin zona, sector, recorrido, ruta, «cerca», «los domicilios que tengo
//     asignados», «antes de pasar / acercarme / acudir / llegar» ni «organizar
//     mi recorrido»: en su lugar, una de las dos razones;
//   · lo que pide es su pago, con su monto («dígame si hoy puede realizar su
//     pago de *$1,375*», «…cubrir…», «…ponerse al corriente con…», «¿me
//     confirma si hoy puede realizar el pago de…?», «dígame a qué hora puedo
//     pasar hoy a recibir su pago de…»): ni «alguna cantidad», ni «algún
//     abono», ni «qué posibilidad tiene», ni «lo que sea posible»; los
//     seguimientos, sin el monto, «su pago»;
//   · ofrecer pasar a su domicilio a recibirlo se queda (estaba en las cuatro
//     formas que vio);
//   · lo demás es suyo tal cual: el saludo, la presentación, «quizá ya realizó
//     su pago y todavía no se refleja», el comprobante, «realizar», «dígame»,
//     la despedida. Mismos ids, tipo, nombre, despedida, cliente y franja.
// El texto, con sus nombres de ejemplo, vive en
// herramientas/banco-angel-ejemplos-v466.md (la prueba de fidelidad lo compara);
// el de la v432 sigue en herramientas/banco-angel-ejemplos.md.
// INTERRUPTOR: PIDE_REQUERIDO en false (prompt-gestor.mjs, o
// CONVAU_REQUERIDO=apagado) = los de la v465.
const TEXTOS_V466 = {
  p01: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Revisando su cuenta *{cuenta}*, vi que todavía me aparece con *{monto} de atraso*. Preferí escribirle personalmente porque no quisiera dar por hecho que sigue pendiente; quizá ya realizó su pago y todavía no se refleja. Si ese es el caso, puede mandarme su comprobante y lo reviso con usted, y si todavía no ha podido atenderlo, dígame si hoy puede realizar su pago de *{monto}* para pasar personalmente a recibirlo. Que tenga {adios}.',
  p02: 'Hola, {tn}, {saludo}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Le escribo para darle seguimiento a su cuenta *{cuenta}*, que todavía me aparece con *{monto} pendientes*. No quiero asumir cómo está la situación, por eso quería preguntarle directamente si ya tuvo oportunidad de realizar el pago o si todavía sigue pendiente. Si ya lo hizo, puede enviarme una foto del comprobante para revisarlo, y si aún no ha sido posible, dígame si hoy puede cubrir su pago de *{monto}* para pasar a su domicilio a recibirlo. Que tenga {adios}.',
  p03: '{Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Al revisar mis pendientes encontré su cuenta *{cuenta}*, donde actualmente me aparece un atraso de *{monto}*. Quise comunicarme con usted porque puede ser que ya haya realizado algún movimiento y simplemente todavía no lo tenga actualizado; si ya pagó, mándeme su comprobante y con gusto lo reviso. Y si continúa pendiente, dígame si hoy puede realizar su pago de *{monto}* y paso personalmente a su domicilio a recibirlo. Que tenga {adios}.',
  p04: 'Hola, {saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Estoy dando seguimiento a su cuenta *{cuenta}* y quería consultarle directamente, porque todavía me aparece un atraso de *{monto}*. Preferí preguntarle primero cómo vamos, en lugar de dar por hecho cualquier cosa sin haber hablado con usted. Si ya realizó su pago, envíeme el comprobante y lo revisamos; si todavía no ha sido posible, dígame si hoy le es posible realizar su pago de *{monto}* y paso personalmente a su domicilio a recibirlo. Que tenga {adios}.',
  p05: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Le escribo porque tengo pendiente darle seguimiento a la cuenta *{cuenta}*, que me aparece con *{monto} de atraso*. Quise preguntarle con tiempo para saber cómo se encuentra ese pago; si ya tuvo oportunidad de realizarlo, puede mandarme el comprobante y lo verificamos. Si todavía no ha podido, dígame si hoy puede ponerse al corriente con su pago de *{monto}*, porque dependiendo de lo que me confirme puedo organizarme para pasar personalmente a recibirlo. Que tenga {adios}.',
  p06: 'Hola, ¿qué tal? {Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Quería ponerme en contacto con usted porque estuve revisando la cuenta *{cuenta}*, que en este momento me aparece con *{monto} de atraso*. Quise preguntarle directamente si ya pudo realizar su pago, porque a veces uno ya hizo el movimiento y todavía no aparece actualizado; si ese fuera el caso, con el comprobante lo podemos revisar. Si aún continúa pendiente, dígame si hoy puede cubrir su pago de *{monto}* y paso con usted a recibirlo. Que tenga {adios}.',
  p07: '{Saludo}, {tn}. Le habla {yo}, gestor de cobranza de Banco Azteca. Quería confirmar cómo vamos con su cuenta *{cuenta}*, a la que le estoy dando seguimiento porque todavía me aparece con *{monto} de atraso*. No quiero asumir que el pago sigue pendiente sin antes preguntarle, porque puede que ya lo haya realizado. Si ya lo hizo, mándeme el comprobante y lo reviso; y si todavía no, ¿me confirma si hoy puede realizar el pago de *{monto}*? Con gusto paso a recibirlo y atiendo el pendiente directamente con usted. Que tenga {adios}.',
  p08: 'Hola, {nom}, {saludo}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estoy revisando mis pendientes del día y quise escribirle porque su cuenta *{cuenta}* todavía me aparece con *{monto}*. Más que nada quería saber cómo vamos con eso y darle oportunidad de decirme si ya pudo realizar el pago. Si ya está cubierto, mándeme el comprobante y lo revisamos para no dejarlo como pendiente; si todavía no ha podido, dígame si hoy puede realizar su pago de *{monto}* para pasar con usted a recibirlo. Que tenga {adios}.',
  p09: '{Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Quise ponerme en contacto para dar seguimiento a la cuenta *{cuenta}*, donde me aparece un atraso de *{monto}*. Preferí escribirle primero porque quizá ya tuvo oportunidad de hacer el pago y todavía no se refleja en el sistema; si es así, con que me envíe su comprobante lo revisamos. Si sigue pendiente, dígame si hoy puede pagar los *{monto}* y puedo pasar personalmente a su domicilio para recibirlos. Que tenga {adios}.',
  p10: 'Hola, {saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Estuve revisando el pendiente de la cuenta *{cuenta}*, que actualmente me aparece con *{monto} de atraso*, y quería preguntarle directamente por él. Preferí saber primero cómo está la situación con usted, porque puede que ya haya realizado su pago o que todavía no haya podido hacerlo. Si ya pagó, envíeme el comprobante y lo reviso; si continúa pendiente, dígame a qué hora puedo pasar hoy a su domicilio a recibir su pago de *{monto}*. Que tenga {adios}.',
  p11: '{Saludo}, {tn}. ¿Cómo está? Soy {yo}, gestor de cobranza de Banco Azteca. Le escribo porque, al revisar mis pendientes, todavía me aparece su cuenta *{cuenta}* con *{monto} de atraso*. Quise preguntarle personalmente cómo vamos, porque no quiero quedarme suponiendo que no ha realizado nada; a veces el pago ya está hecho y simplemente todavía no se refleja. Si ya tuvo oportunidad de pagar, puede mandarme el comprobante y lo revisamos; si aún no, dígame si hoy puede cubrir su pago de *{monto}* para saber si paso a recibirlo. Que tenga {adios}.',
  p12: 'Hola, {saludo}{aQuien}. Mi nombre es {yo}, soy gestor de cobranza de Banco Azteca. Me estoy poniendo en contacto para darle seguimiento a la cuenta *{cuenta}*, que me aparece con *{monto} pendientes*. Quería confirmar directamente con usted si ya realizó su pago o si todavía no ha podido atenderlo. Si ya está pagado, puede enviarme el comprobante para revisarlo y evitar que quede pendiente por falta de actualización; si todavía no, dígame si hoy puede dejar cubierto su pago de *{monto}* para que yo pueda pasar personalmente a recibirlo. Que tenga {adios}.',
  p13: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Hoy revisé su cuenta *{cuenta}* y todavía me aparece con *{monto} de atraso*, por eso quise {g:localizar}. Prefiero preguntarle directamente si ya realizó su pago, si tiene comprobante que podamos revisar o si todavía sigue pendiente, porque puede que ya lo haya hecho y todavía no se refleje del lado que estoy revisando. Cualquiera de esas opciones está bien, solamente necesito saber cómo está actualmente y, si hoy puede realizar su pago de *{monto}*, paso personalmente a recibirlo. Que tenga {adios}.',
  p14: 'Hola, {tn}. {Saludo}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Le escribo por el seguimiento de su cuenta *{cuenta}*, que todavía aparece con un pendiente de *{monto}*. ¿Ya tuvo oportunidad de revisar lo del pago? Se lo pregunto porque prefiero saber si ya quedó atendido o si todavía está en proceso. Si ya realizó algún depósito, puede enviarme su comprobante y con gusto lo reviso; si no ha sido posible, dígame si hoy puede cubrir su pago de *{monto}* y paso a recibirlo. Que tenga {adios}.',
  p15: '{Saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Quería revisar con usted el pendiente de la cuenta *{cuenta}*, que todavía me aparece por *{monto}*. Quise saber si ya pudo realizar el pago, porque quizá la cuenta ya cambió y simplemente todavía no se actualiza del lado que estoy revisando. Si ya pagó, mándeme el comprobante y lo verifico; si sigue pendiente, dígame si hoy puede quedar al corriente con su pago de *{monto}* y paso por su domicilio para atenderlo directamente con usted. Que tenga {adios}.',
  p16: 'Hola, {saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Le doy seguimiento a la cuenta *{cuenta}* y quería consultarlo con usted, porque todavía me aparece un atraso de *{monto}*. No sé si ya tuvo oportunidad de realizar su pago, por eso preferí preguntarle en lugar de asumir que continúa igual. Si ya hizo algún movimiento, envíeme el comprobante y lo revisamos; si todavía no, dígame si hoy puede quedar al corriente con su pago de *{monto}* para saber si paso personalmente a recibirlo. Que tenga {adios}.',
  p17: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Quise comunicarme porque, revisando la cuenta *{cuenta}*, vi que todavía me aparece con *{monto} de atraso*. Quería preguntarle cómo vamos y si ya logró realizar su pago, porque a veces el pago ya está hecho y todavía no se refleja. Si ya quedó, puede mandarme el comprobante y lo reviso para confirmar que esté todo correcto; si aún no, dígame si hoy puede cubrir su pago de *{monto}* y con gusto paso a su domicilio a recibirlo. Que tenga {adios}.',
  p18: 'Hola, {saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Quería ponerme en contacto para el seguimiento de la cuenta *{cuenta}*, que actualmente me aparece con *{monto} de atraso*. Quise {g:buscar} primero porque no quisiera asumir si ya tuvo oportunidad de realizar el pago. Si ya lo hizo, envíeme el comprobante y lo revisamos; y si todavía no ha sido posible, dígame si hoy le es posible realizar su pago de *{monto}* para pasar a recibirlo y dejar atendido el pendiente. Que tenga {adios}.',
  p19: '{Saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Le escribo porque estuve revisando el pendiente de la cuenta *{cuenta}*, donde todavía me aparecen *{monto} de atraso*, y quise saber directamente con usted cómo se encuentra. Si usted ya realizó su pago, puede enviarme el comprobante y lo revisamos juntos; si todavía no ha podido, solamente necesito saber cómo está el asunto actualmente. Dígame si hoy puede realizar su pago de *{monto}* y puedo organizarme para pasar a su domicilio a recibirlo. Que tenga {adios}.',
  p20: 'Hola, {nom}, {saludo}. Soy {yo}, gestor de cobranza de Banco Azteca. Estoy revisando su cuenta *{cuenta}*, que todavía me aparece con *{monto} pendientes*, y quería preguntarle por ella. Puede que ya haya tenido oportunidad de atenderla y simplemente yo todavía no tenga reflejado el movimiento, por eso quise consultarlo directamente con usted. Si ya pagó, mándeme su comprobante y lo reviso; si aún no, dígame si hoy puede pagar los *{monto}* y con gusto paso personalmente a recibirlos. Que tenga {adios}.',
  p21: '{Saludo}{aQuien}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Quise revisar con usted la cuenta *{cuenta}*, que en mi seguimiento me aparece con *{monto} de atraso*. Prefiero preguntarle primero si ya pudo realizar el pago o si todavía está pendiente, porque así sé cómo se encuentra la situación. Si ya pagó, envíeme el comprobante y lo verificamos; si no, dígame si hoy puede dejar cubierto su pago de *{monto}* y puedo pasar personalmente por el domicilio a recibirlo. Que tenga {adios}.',
  p22: 'Hola, {saludo}, {tn}. Le escribe {yo}, gestor de cobranza de Banco Azteca. Tengo pendiente revisar con usted la cuenta *{cuenta}*, que me sigue apareciendo con *{monto} de atraso*. Me gustaría saber cómo vamos antes de dar por hecho que sigue pendiente; si ya realizó su pago, puede mandarme el comprobante y lo revisamos, y si todavía no, ¿me confirma si hoy puede realizar el pago de *{monto}*? Con eso yo sé cómo organizarme y paso a su domicilio a recibirlo. Que tenga {adios}.',
  p23: '{Saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. ¿Cómo va su día? Le escribo porque, revisando la cuenta *{cuenta}*, vi que todavía tiene *{monto} de atraso*. Quise preguntarle si ya pudo revisar lo del pago, porque no quiero asumir que continúa pendiente sin darle oportunidad de comentarme. Si ya lo realizó, mándeme el comprobante y lo verificamos; si todavía no, dígame si hoy puede realizar su pago de *{monto}* para saber si paso con usted a recibirlo. Que tenga {adios}.',
  p24: 'Hola, {saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Quise escribirle porque en mi revisión aparece todavía pendiente la cuenta *{cuenta}*, con *{monto} de atraso*. Quería saber si ya tuvo oportunidad de atender ese pago o si aún sigue pendiente, porque prefiero preguntarle directamente antes de dar por hecho que sigue igual. Si ya quedó cubierto, envíeme el comprobante y lo reviso para confirmar que todo esté correcto; si no, dígame a qué hora puedo pasar hoy a su domicilio a recibir su pago de *{monto}*. Que tenga {adios}.',
  p25: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Quise comunicarme con usted porque todavía tengo pendiente darle seguimiento a la cuenta *{cuenta}*, donde aparece un atraso de *{monto}*. Puede que ya haya realizado su pago y simplemente falte actualizarlo, o quizá todavía no haya podido hacerlo; por eso prefiero que me diga usted cómo vamos. Si ya pagó, con el comprobante lo revisamos, y si continúa pendiente, dígame si hoy puede ponerse al corriente con su pago de *{monto}* para pasar a recibirlo. Que tenga {adios}.',
  p26: 'Hola, {tn}. {Saludo}. Soy {yo}, gestor de cobranza de Banco Azteca. Estoy dando seguimiento a mis pendientes y quería confirmar cómo se encuentra su cuenta *{cuenta}*, que me aparece con *{monto} pendientes*. Prefiero preguntarle a usted directamente cómo vamos, porque no quisiera asumir que no ha podido pagar; si ya realizó algún depósito, puede enviarme el comprobante y con eso lo revisamos. Si sigue pendiente, dígame si hoy puede cubrir su pago de *{monto}* y paso con usted a recibirlo, así lo dejamos atendido. Que tenga {adios}.',
  p27: '{Saludo}{aQuien}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Quiero darle seguimiento a su pendiente antes de que termine el día. En la cuenta *{cuenta}* todavía me aparece un atraso de *{monto}*, así que quería preguntarle directamente si ya pudo realizar su pago. Si ya está hecho, mándeme el comprobante y lo revisamos; si no ha sido posible, dígame si hoy le es posible realizar su pago de *{monto}*, porque con gusto podría pasar personalmente a recibirlo. Que tenga {adios}.',
  p28: 'Hola, {saludo}, {tn}. Soy {yoPila}, gestor de cobranza de Banco Azteca. Quise {g:localizar} porque, al revisar la cuenta *{cuenta}*, todavía me aparece con *{monto} de atraso*. Quisiera saber si ya tuvo oportunidad de hacer su pago o si sigue pendiente, porque puede que ya lo haya hecho y todavía no se refleje; si ya lo hizo, envíeme el comprobante y con gusto lo reviso. Si todavía no ha podido atenderlo, dígame si hoy puede pagar los *{monto}*. De esa manera sé si paso a su domicilio a recibirlos. Que tenga {adios}.',
  p29: '{Saludo}, {tn}. Soy {yo}, gestor de cobranza de Banco Azteca. Me estoy comunicando para dar seguimiento a su cuenta *{cuenta}*, que actualmente me aparece con *{monto} de atraso*, y quise saber cómo vamos. Prefiero preguntarle directamente porque a veces el pago ya se hizo y simplemente todavía no se refleja del lado que estamos revisando. Si ya pagó, envíeme el comprobante y lo verificamos; si aún no ha sido posible, dígame si hoy puede realizar su pago de *{monto}* y puedo pasar personalmente a su domicilio a recibirlo. Que tenga {adios}.',
  p30: 'Hola, {saludo}{aQuien}. Soy {yo}, gestor de cobranza de Banco Azteca. Revisé la cuenta *{cuenta}*, que todavía me aparece con *{monto} de atraso*, y quise comunicarme con usted. Quería saber primero cómo se encuentra ese pendiente y si ya tuvo oportunidad de realizar su pago, porque puede que ya lo haya resuelto y yo todavía no lo tenga reflejado. Si ya lo hizo, puede mandarme su comprobante para revisarlo; si todavía no, dígame si hoy puede dejar cubierto su pago de *{monto}* y paso personalmente a recibirlo. Que tenga {adios}.',
  s01: 'Hola, {saludo}. Solo vuelvo a escribirle porque hace un momento le dejé mensaje y todavía no he logrado confirmar cómo vamos con el pendiente de su cuenta. Quería saber si ya tuvo oportunidad de realizar su pago o si todavía sigue pendiente. Si ya lo hizo, puede mandarme el comprobante y lo reviso con gusto; si aún no, dígame si hoy puede realizar su pago para pasar con usted a recibirlo. Que tenga {adios}.',
  s02: '{Saludo}. Retomo el mensaje anterior para darle seguimiento y saber si alcanzó a revisarlo. No he podido confirmar si la cuenta ya tuvo algún movimiento o si continúa pendiente, y prefiero preguntarle directamente. Si ya realizó el pago, envíeme el comprobante y lo verificamos; si todavía no, dígame si hoy puede cubrir su pago y paso a recibirlo. Que tenga {adios}.',
  s03: 'Hola, ¿cómo está? {Saludo}. Le vuelvo a escribir porque quería saber cómo quedó lo que le comenté hace un momento. Si ya tuvo oportunidad de realizar el pago, puede mandarme el comprobante y yo lo reviso; si todavía no ha podido, solamente necesito saber si hoy puede realizarlo para pasar a su domicilio a recibirlo. Que tenga {adios}.',
  s04: '{Saludo}. Le escribo otra vez porque quería confirmar con usted cómo va su pago. No he logrado saber si ya quedó realizado el pago de la cuenta o si continúa pendiente. Si ya pagó, mándeme su comprobante y lo reviso; si no, dígame si hoy puede ponerse al corriente y así sé si paso con usted a recibir su pago. Que tenga {adios}.',
  s05: 'Hola, {saludo}. ¿Pudo revisar lo del pago que le comenté? Quise volver a {g:localizar} porque todavía no sé si ya quedó atendido el pendiente. Si ya realizó algún movimiento, envíeme el comprobante y lo verificamos; y si todavía no ha podido, dígame si hoy puede realizar su pago para pasar personalmente a recibirlo. Que tenga {adios}.',
  s06: '{Saludo}. Solo quería darle continuidad al mensaje anterior y saber cómo vamos. No quiero estarle escribiendo de más, pero necesito confirmar si el pago ya se realizó o si sigue pendiente. Si ya lo hizo, con el comprobante puedo revisarlo; si todavía no, dígame si hoy puede cubrir su pago y paso a recibirlo. Que tenga {adios}.',
  s07: 'Hola, {saludo}. Vuelvo a comunicarme porque quería confirmar si por casualidad ya pudo realizar el pago que tenía pendiente. En caso de que sí, mándeme por favor el comprobante para revisarlo y evitar que la cuenta se quede pendiente únicamente porque todavía no se actualiza. Si todavía no ha podido, ¿me confirma si hoy puede realizarlo? Con gusto paso a recibirlo. Que tenga {adios}.',
  s08: '{Saludo}. Quería preguntarle si ya tuvo oportunidad de revisar mi mensaje anterior. Si todavía no ha sido posible cubrir el pendiente, dígame si hoy puede realizar su pago y puedo organizarme para pasar personalmente a recibirlo. Si ya realizó el pago, mándeme el comprobante y lo revisamos. Que tenga {adios}.',
  s09: 'Hola, {saludo}. Solo paso nuevamente por aquí para no dejar pendiente la comunicación de hoy. Sé que quizá todavía no había tenido oportunidad de responderme, por eso quería confirmar si ya pudo atender el pago o si continúa pendiente. Con el comprobante puedo revisar si ya quedó cubierto, y si todavía no, dígame si hoy puede realizar su pago para saber si paso con usted a recibirlo. Que tenga {adios}.',
  s10: '{Saludo}. ¿Me ayuda confirmándome por favor cómo vamos con el pago? Necesito saber si paso por su domicilio o si ya quedó atendida la cuenta. Si ya realizó su pago, mándeme el comprobante y lo verificamos; si sigue pendiente, dígame si hoy puede cubrirlo para pasar a recibirlo. Que tenga {adios}.',
  s11: 'Hola, {saludo}. Ya casi termino el día y quería volver a comunicarme con usted. Todavía no he podido confirmar si el pendiente de la cuenta ya quedó atendido o si continúa pendiente. Si ya pagó, envíeme su comprobante y lo reviso; si todavía no, dígame si hoy puede realizar su pago y todavía alcanzo a pasar a recibirlo. Que tenga {adios}.',
  s12: '{Saludo}. Le vuelvo a escribir porque quería darle seguimiento personalmente y no dejar el tema a medias. No sé si ya tuvo oportunidad de revisar lo que le comenté, por eso prefiero preguntarle directamente cómo vamos. Si ya realizó el pago, mándeme el comprobante y lo revisamos; si todavía no, dígame si hoy puede quedar al corriente y paso a recibir su pago. Que tenga {adios}.',
  s13: 'Hola, {saludo}. ¿Me puede ayudar solamente confirmándome cómo quedó lo del pago? Con eso sé cómo darle seguimiento. Si ya fue realizado, puede enviarme el comprobante y lo reviso; y si todavía está pendiente, dígame si hoy puede realizar su pago para pasar por su domicilio a recibirlo. No quiero hacerle perder tiempo, solamente necesito confirmar cómo estamos. Que tenga {adios}.',
  s14: '{Saludo}. Quería volver a revisar con usted lo que quedó pendiente porque a veces el pago ya se realizó y todavía no se alcanza a reflejar. Si usted ya tuvo oportunidad de hacerlo, mándeme el comprobante y con gusto lo verifico para saber que está todo bien. Si todavía no ha podido, dígame si hoy puede realizar su pago para saber si paso personalmente a recibirlo. Que tenga {adios}.',
  s15: 'Hola, {saludo}. Solo retomo el mensaje anterior para confirmar si podemos atender hoy el pendiente que le comenté. No quiero repetirle toda la información, solamente saber si ya pudo realizar su pago o si sigue pendiente. Si ya quedó, envíeme el comprobante y lo revisamos; si aún no, dígame si hoy puede cubrirlo y paso a recibir su pago. Que tenga {adios}.',
  s16: '{Saludo}. ¿Cómo vamos? Quería saber si ya pudo atender lo que le comenté hace rato. Dependiendo de lo que me confirme, puedo pasar por su domicilio a recibir su pago. Si ya pagó, mándeme el comprobante para revisarlo y, si todavía no, dígame si hoy puede realizarlo para organizarme. Que tenga {adios}.',
  s17: 'Hola, {saludo}. Solo quería confirmar si ya pudo atender el pendiente de *{monto}* que le comenté anteriormente. Quería saber si debo pasar por su domicilio o si ya quedó realizado el pago. Si ya lo hizo, envíeme el comprobante y lo reviso; si todavía no, dígame si hoy puede cubrir los *{monto}* para que pueda organizarme y pasar a recibirlos. Que tenga {adios}.',
  s18: '{Saludo}, {tn}. Le vuelvo a escribir porque todavía no he logrado confirmar cómo quedó el pendiente de *{monto}*. No quiero suponer que sigue igual si quizá ya tuvo oportunidad de pagar, así que preferí preguntarle nuevamente. Si ya lo realizó, mándeme su comprobante y lo verificamos; si todavía no, dígame si hoy puede realizar ese pago y paso con usted a recibirlo. Que tenga {adios}.',
  s19: 'Hola, {saludo}, {tn}. Solo retomo el mensaje que le envié porque todavía tengo pendiente confirmar lo de su cuenta, donde aparecen *{monto} de atraso*. Quería saber si ya tuvo oportunidad de realizar su pago; si es así, envíeme el comprobante y lo reviso. Y si todavía no ha podido atenderlo, dígame si hoy puede cubrir su pago de *{monto}*, para saber si paso personalmente a recibirlo. Que tenga {adios}.',
  s20: '{Saludo}. Quise volver a comunicarme con usted para darle seguimiento a su cuenta. No he podido confirmar si ya tuvo algún movimiento o si continúa pendiente, así que quería darle oportunidad de decirme cómo vamos. Si ya pagó, con su comprobante lo revisamos; si todavía no, dígame si hoy puede realizar su pago y paso a recibirlo. Que tenga {adios}.',
  s21: 'Hola, {saludo}. Como le comenté anteriormente, quería confirmar con usted cómo vamos con el pendiente y si se encuentra disponible para atenderme. Si ya realizó el pago, puede enviarme el comprobante y lo revisamos; si todavía no ha sido posible, dígame si hoy puede realizar su pago y así sé si paso personalmente por su domicilio a recibirlo. Que tenga {adios}.',
  s22: '{Saludo}. Vuelvo a escribirle porque quería saber cómo se encuentra la situación de su pago. Prefiero preguntarle directamente para no dejarlo pendiente. Si ya lo realizó, envíeme el comprobante para revisarlo; si todavía no, dígame si hoy puede cubrir su pago completo y puedo organizarme para pasar a recibirlo. Que tenga {adios}.',
  s23: 'Hola, {saludo}. ¿Pudo revisar lo que le comenté? Quería saber cómo vamos con su pago. Si ya quedó realizado, mándeme el comprobante y lo verificamos; si todavía está pendiente, dígame si hoy puede realizarlo y veo a qué hora paso por su domicilio a recibirlo. Que tenga {adios}.',
  s24: '{Saludo}. Le vuelvo a escribir porque su cuenta sigue dentro de los pendientes que estoy revisando. Quería confirmar directamente con usted si ya realizó su pago. Si ya está hecho, mándeme el comprobante y lo verificamos; si todavía no, dígame si hoy puede cubrir su pago y todavía puedo pasar personalmente a recibirlo. Que tenga {adios}.',
  s25: 'Hola, {saludo}. Solo quería darle continuidad al mensaje anterior y saber cómo vamos. Entiendo que quizá no haya tenido oportunidad de responderme todavía, por eso vuelvo a preguntarle. Si ya realizó el pago, envíeme el comprobante y lo reviso; si sigue pendiente, dígame si hoy puede realizar su pago y paso a recibirlo. Que tenga {adios}.',
  s26: '{Saludo}. ¿Ya pudo revisar lo del pago? Le pregunto porque necesito darle seguimiento a su cuenta hoy. Si ya lo realizó, puede mandarme el comprobante para revisarlo; si todavía no, dígame si hoy puede realizar su pago, para saber si paso personalmente a recibirlo. Que tenga {adios}.',
  s27: 'Hola, {saludo}. Solo vuelvo a escribirle para confirmar si podemos atender hoy el pendiente que le comenté anteriormente. Si ya quedó realizado, envíeme el comprobante y lo revisamos; si todavía no ha sido posible, dígame si hoy puede cubrir su pago y puedo pasar a recibirlo. Con que me confirme cómo vamos me ayuda para saber cómo organizarme. Que tenga {adios}.',
  s28: '{Saludo}. Quizá no había tenido oportunidad de contestarme, por eso quise volver a {g:contactar}. Quería saber si ya pudo realizar su pago o si todavía sigue pendiente. Si ya quedó cubierto, mándeme el comprobante y lo reviso; si sigue pendiente, dígame si hoy puede realizarlo y veo si todavía alcanzo a pasar personalmente por su domicilio a recibirlo. Que tenga {adios}.',
  s29: 'Hola, {saludo}. Le escribo nuevamente porque sigo dando seguimiento a su cuenta. Quería confirmar si ya tuvo oportunidad de realizar el pago o si continúa pendiente, porque no quisiera que después quedara como si no hubiera podido {g:localizar}. Si ya pagó, puede enviarme el comprobante para revisarlo y dejarlo identificado; si todavía no, dígame si hoy puede cubrir su pago, para saber si paso personalmente a recibirlo. Que tenga {adios}.',
  s30: '{Saludo}. Antes de terminar el día quería volver a comunicarme con usted porque todavía no he podido confirmar cómo quedó el pendiente de su cuenta. Si ya tuvo oportunidad de realizar el pago, envíeme el comprobante y con gusto lo reviso; si todavía no ha sido posible, dígame si hoy puede realizar su pago, porque todavía alcanzo a pasar por su domicilio a recibirlo. Que tenga {adios}.',
};
export const PLANTILLAS_V466 = PLANTILLAS_V465.map(p => ({ ...p, t: TEXTOS_V466[p.id] }));
// v477 · Sus 60 sin la visita pegada a lo que pide («…y paso personalmente a su
// domicilio a recibirlo»): lo que pide termina en su pago y la visita va en la
// oferta, al final (CIERRE_V477 en prompt-gestor.mjs; el banco la pone al
// armar: armarBancoAngel). Lo demás, tal cual. El texto de cada uno vive en
// herramientas/banco-angel-ejemplos-v477.md (cierre-v477.mjs lo compara).
export const PLANTILLAS_V477 = PLANTILLAS_V466.map(p => ({ ...p, t: sinVisitaV477(p.t, { sus60: true }) }));
// v494 · Sus 60 sin dejar abierto otro día: lo que pide, como petición para hoy
// («le pido de favor que hoy realice su pago de *{monto}*», no «dígame si hoy
// puede…») y sin lo que da por buena cualquier respuesta (sinPlazoV494 en
// prompt-gestor.mjs). La oferta de pasar, la de la v494 (OFERTAS_V494). El texto
// de cada uno vive en herramientas/banco-angel-ejemplos-v494.md (sin-plazo-v494.mjs
// lo compara).
export const PLANTILLAS_V494 = PLANTILLAS_V477.map(p => ({ ...p, t: sinPlazoV494(p.t) }));
export const PLANTILLAS = PIDE_REQUERIDO ? (CIERRE_V477 ? (SIN_PLAZO_V494 ? PLANTILLAS_V494 : PLANTILLAS_V477) : PLANTILLAS_V466) : PLANTILLAS_V465;

// Los clientes de sus ejemplos (la prueba de fidelidad los usa; todos en la tarde).
export const CLIENTES_DE_EJEMPLO = {
  jh: { nombre: 'Juan Humberto', trato: 'señor', cuenta: '#01-01-08624-0071816', monto: 1375 },
  ju: { nombre: 'Judith', trato: 'señorita', cuenta: '#01-01-09305-2910652', monto: 709 },
  sn: { nombre: '', trato: '', cuenta: '#01-09-08806-0013352', monto: 514 },
};

// ═════════════════════════════════════════════════════════════════
// EL RENDER
// ═════════════════════════════════════════════════════════════════
// Sin 'noche': de noche no hay banco (bancoAplica). Si algo llegara a pedirla,
// renderPlantilla lanza y armar-prompt sigue por la v431.
const SALUDOS = { manana: 'buenos días', tarde: 'buenas tardes' };
const ADIOS = {
  'excelente-dia': { manana: 'un excelente día', tarde: 'un excelente día' },
  'excelente-tarde': { manana: 'un excelente día', tarde: 'una excelente tarde' },
  'muybuen-dia': { manana: 'un muy buen día', tarde: 'un muy buen día' },
  'muybuen-tarde': { manana: 'un muy buen día', tarde: 'una muy buena tarde' },
};
// m: señor · f: señorita/señora · n: sin trato seguro (null = esa plantilla no sale).
export const GENERO = {
  localizar: { m: 'localizarle', f: 'localizarla', n: 'localizarle' },
  buscar: { m: 'buscarle', f: 'buscarla', n: 'buscarle' },
  contactar: { m: 'contactarlo', f: 'contactarla', n: null },
};

const mayus = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const escRx = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Como dinero() de prompt-gestor.mjs (formatearMontoIA): «$1,375».
export const dineroBanco = n => '$' + Math.round(Number(n)).toLocaleString('es-MX');
/** La franja de la hora (los mismos cortes que el saludo del prompt del gestor). */
export const franjaDeHora = h => (h < 12 ? 'manana' : h < 19 ? 'tarde' : 'noche');
/** El género del trato: 'm', 'f' o 'n' (sin trato seguro). */
export const generoDeTrato = t => (t === 'señor' ? 'm' : /^señor(a|ita)$/.test(t || '') ? 'f' : 'n');

/** La cuenta como la escribe Angel: «#01-01-08624-0071816» (16 dígitos); si no, tal cual. */
export function cuentaComoAngel(num) {
  const s = String(num || '').trim();
  const d = s.replace(/\D/g, '');
  if (d.length === 16) return `#${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4, 9)}-${d.slice(9)}`;
  return s;
}

/**
 * Por qué esta plantilla NO puede salir con estos datos ('' si sí puede).
 *   d: { franja, hora, trato, nombre, yo, yoPila, cuenta, monto, anteriorHoy,
 *        minutos (desde el último mensaje mandado a ese número) }
 */
export function noDisponible(p, d) {
  if (p.nombre === 'trato' && !(d.trato && d.nombre)) return 'necesita trato y nombre';
  if (p.nombre === 'nombre' && !d.nombre) return 'necesita nombre';
  if (p.franja && p.franja !== d.franja) return 'solo en la ' + (p.franja === 'manana' ? 'mañana' : p.franja);
  if (p.hoy && !(d.anteriorHoy && Number(d.minutos) <= p.hoy)) {
    return `dice «hace un momento / hace rato» y el anterior fue ${d.anteriorHoy && isFinite(Number(d.minutos)) ? 'hace ' + Math.round(Number(d.minutos)) + ' min' : 'otro día'} (aguanta ${p.hoy})`;
  }
  if (/\{(yo|yoPila)\}/.test(p.t) && !d.yo) return 'sin nombre del gestor';
  if (p.t.includes('{cuenta}') && !d.cuenta) return 'sin cuenta';
  if (p.t.includes('{monto}') && !(Number(d.monto) > 0)) return 'sin monto';
  const g = generoDeTrato(d.trato);
  for (const m of p.t.matchAll(/\{g:(\w+)\}/g)) if (!GENERO[m[1]] || !GENERO[m[1]][g]) return 'sin forma ' + (g === 'n' ? 'neutra' : g) + ' de ' + m[1];
  return '';
}

/** El texto de la plantilla con los datos. Lanza si un hueco no se puede llenar. */
export function renderPlantilla(p, d) {
  const g = generoDeTrato(d.trato);
  const saludo = SALUDOS[d.franja];
  if (!saludo) throw new Error('franja desconocida: ' + d.franja);
  const texto = p.t.replace(/\{(\w+)(?::(\w+))?\}/g, (m, k, x) => {
    let v;
    switch (k) {
      case 'Saludo': v = mayus(saludo); break;
      case 'saludo': v = saludo; break;
      case 'adios': v = (ADIOS[p.adios] || {})[d.franja]; break;
      case 'tn': v = d.trato && d.nombre ? `${d.trato} ${d.nombre}` : ''; break;
      // p08 y p20: el nombre solo, como él lo escribió a la señorita; al señor, con su trato.
      case 'nom': v = d.nombre ? (g === 'm' ? `${d.trato} ${d.nombre}` : d.nombre) : ''; break;
      // Las diez de la cuenta sin nombre: a quien tiene nombre seguro, su trato y
      // su nombre pegados al saludo («Buenas tardes, señor Israel.»); sin trato,
      // el nombre solo («Buenas tardes, Guadalupe.»); sin nombre seguro, nada:
      // como él las escribió. El único hueco que puede quedar vacío.
      case 'aQuien': return d.nombre ? ', ' + (d.trato ? `${d.trato} ${d.nombre}` : d.nombre) : '';
      case 'yo': v = d.yo; break;
      case 'yoPila': v = d.yoPila || d.yo; break;
      case 'cuenta': v = d.cuenta; break;
      case 'monto': v = Number(d.monto) > 0 ? dineroBanco(d.monto) : ''; break;
      case 'g': v = GENERO[x] && GENERO[x][g]; break;
      default: v = '';
    }
    if (!v) throw new Error(`${p.id}: el hueco ${m} quedó vacío`);
    return v;
  });
  return texto;
}

// ═════════════════════════════════════════════════════════════════
// LA REVISIÓN DEL BANCO (en lugar de vGestor: comprueba lo que puso el código)
// ═════════════════════════════════════════════════════════════════
const FORMAS_M = /\b(localizarla|buscarla|contactarla)\b/;
const FORMAS_F = /\b(localizarle|buscarle|contactarlo)\b/;
const NEGRITAS_RX = /\*([^*\s](?:[^*]*[^*\s])?)\*/g;
/**
 * Lo que está mal en un texto del banco ([] si nada). La usan el servidor (si
 * algo sale, no se entrega: sigue el camino de la v431) y el CI.
 *   d: los datos con los que se armó · tipo: 'primer' | 'seguimiento'
 */
export function verificarTextoBanco(texto, d, tipo) {
  const t = String(texto || '');
  const mal = [];
  if (!t.trim()) return ['texto vacío'];
  if (/[{}]/.test(t)) mal.push('hueco suelto: ' + (t.match(/.{0,15}[{}].{0,15}/) || [''])[0]);
  if (/\*\*/.test(t)) mal.push('doble asterisco');
  if (/controla/i.test(t)) mal.push('dice «Controla»');
  if (/undefined|null|NaN/.test(t)) mal.push('valor sin dato');
  if (/\s{2,}|\s[,.]/.test(t)) mal.push('espacio de más');
  const cuenta = String(d.cuenta || '');
  const monto = Number(d.monto) > 0 ? dineroBanco(d.monto) : '';
  // Las negritas: solo la cuenta y el monto, y ellos nunca fuera de una.
  const spans = [...t.matchAll(NEGRITAS_RX)].map(m => m[1]);
  const sueltos = (t.replace(NEGRITAS_RX, '').match(/\*/g) || []).length;
  if (sueltos) mal.push('asterisco suelto');
  for (const s of spans) if (!(cuenta && s.includes(cuenta)) && !(monto && s.startsWith(monto))) mal.push('negritas en algo que no es la cuenta ni el monto: «' + s + '»');
  const fuera = t.replace(NEGRITAS_RX, '');
  if (cuenta && fuera.includes(cuenta)) mal.push('la cuenta fuera de negritas');
  if (monto && fuera.includes(monto)) mal.push('el monto fuera de negritas');
  // Solo las cifras del caso.
  let sinCifras = t;
  if (cuenta) sinCifras = sinCifras.split(cuenta).join('');
  if (monto) sinCifras = sinCifras.split(monto).join('');
  if (/\d/.test(sinCifras)) mal.push('cifra que no es del caso: ' + (sinCifras.match(/\S*\d\S*/) || [''])[0]);
  if (tipo === 'primer') {
    if (!cuenta || !spans.some(s => s === cuenta)) mal.push('falta la cuenta exacta en negritas');
    if (!monto || !spans.some(s => s.startsWith(monto))) mal.push('falta el monto exacto en negritas');
    const pres = t.match(/(?:Soy|Le habla|Le escribe|Mi nombre es) ([^,.]+), (?:soy )?gestor de cobranza de Banco Azteca\./);
    if (!pres) mal.push('falta «gestor de cobranza de Banco Azteca» en la presentación');
    else if (pres[1] !== d.yo && pres[1] !== (d.yoPila || d.yo)) mal.push('el gestor no es el del crudo: «' + pres[1] + '»');
  } else if (d.otroDia) {
    // v493 · El seguimiento de otro día se presenta (seguimientoDeOtroDiaV493).
    const pres = t.match(/(?:Soy|Le habla|Le escribe|Mi nombre es) ([^,.]+), (?:soy )?gestor de cobranza de Banco Azteca\./);
    if (!pres) mal.push('falta «gestor de cobranza de Banco Azteca» en la presentación');
    else if (pres[1] !== d.yo && pres[1] !== (d.yoPila || d.yo)) mal.push('el gestor no es el del crudo: «' + pres[1] + '»');
  } else if (/gestor de cobranza/.test(t)) mal.push('el seguimiento no se presenta');
  // «Angel» fuera del nombre del cliente (José Ángel, Miguel Ángel son clientes comunes).
  const sinCliente = d.nombre ? t.split(d.nombre).join(' ') : t;
  if (d.yo && !/[aá]ngel/i.test(d.yo) && /(^|[^\wÁÉÍÓÚáéíóúÑñ])[AÁ]ngel\b/.test(sinCliente)) mal.push('dice «Angel» y el gestor es ' + d.yo);
  // El saludo y la despedida de la franja.
  const saludo = SALUDOS[d.franja] || '';
  const saludos = t.match(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/gi) || [];
  if (!saludos.length) mal.push('sin saludo');
  for (const s of saludos) if (s.toLowerCase() !== saludo) mal.push('saludo de otra hora: «' + s + '»');
  const adios = t.match(/Que tenga (?:un|una) (?:excelente|muy buen[oa]?) (día|tarde|noche)\.$/);
  if (!adios) mal.push('sin su despedida al final');
  else if ((d.franja === 'manana' && adios[1] !== 'día') || (d.franja === 'tarde' && adios[1] === 'noche') || !SALUDOS[d.franja]) mal.push('despedida de otra hora: «' + adios[0] + '»');
  // La concordancia con el cliente.
  const g = generoDeTrato(d.trato);
  if (g === 'f' && FORMAS_F.test(t)) mal.push('«' + t.match(FORMAS_F)[1] + '» con ' + d.trato);
  if (g === 'm' && FORMAS_M.test(t)) mal.push('«' + t.match(FORMAS_M)[1] + '» con señor');
  if (g === 'n' && (FORMAS_M.test(t) || /\bcontactarlo\b/.test(t))) mal.push('forma con género sin trato seguro: «' + (t.match(FORMAS_M) || t.match(/contactarlo/))[0] + '»');
  const tratos = t.match(/\bseñor(?:a|ita)?\b/g) || [];
  for (const x of tratos) if (x !== d.trato) mal.push('trato «' + x + '» con ' + (d.trato || 'cliente sin trato'));
  if (d.trato && d.nombre && tratos.length && !t.includes(`${d.trato} ${d.nombre}`)) mal.push('el trato sin su nombre');
  if (!d.nombre && /^Hola, (?!buen|¿)[^,.]+, buen/i.test(t)) mal.push('nombre sin nombre seguro');
  // Con nombre seguro, todo primer mensaje lo saluda por su nombre (también las
  // diez de la cuenta sin nombre); al señor, siempre con su trato («Hola,
  // Judith, …» él lo escribió a una señorita).
  if ((tipo === 'primer' || d.otroDia) && d.nombre) {
    const i = t.search(/(?:Soy|Le habla|Le escribe|Mi nombre es) /);
    const abre = i > 0 ? t.slice(0, i) : '';
    if (!abre.includes(d.nombre)) mal.push('con nombre seguro, el saludo sin su nombre');
    else if (g === 'm' && !abre.includes('señor ' + d.nombre)) mal.push('al señor, su nombre sin su trato');
  }
  return mal;
}

// ═════════════════════════════════════════════════════════════════
// RECONOCER UNA PLANTILLA EN UN TEXTO (huella) Y SU ARRANQUE
// ═════════════════════════════════════════════════════════════════
// La huella: el primer pedazo de su CUERPO (lo que sigue al saludo y a la
// presentación, sin huecos ni asteriscos) que no está en ninguna otra
// plantilla. Va lo más adelante posible: los mensajes enviados viajan
// recortados a 220 caracteres.
const literal = t => t.replace(/\*/g, '');
function inicioDelCuerpo(t) {
  const i = t.indexOf('Banco Azteca. ');
  if (i >= 0) return i + 'Banco Azteca. '.length;
  const s = t.search(/\{[Ss]aludo\}/);
  const m = /[.?!] /g; m.lastIndex = Math.max(0, s);
  return m.exec(t) ? m.lastIndex : 0;
}
let _huellas = null;
export function huellasBanco() {
  if (_huellas) return _huellas;
  const otras = PLANTILLAS.map(p => literal(p.t));
  const h = {};
  PLANTILLAS.forEach((p, i) => {
    const t = literal(p.t);
    // El cuerpo en pedazos sin huecos; dentro de cada uno, por palabras.
    const partes = t.slice(inicioDelCuerpo(t)).split(/\{[^}]+\}/);
    let mejor = '';
    for (const parte of partes) {
      const palabras = parte.split(/(?<=\s)/);
      for (let a = 0; a < palabras.length && !mejor; a++) {
        let s = '';
        for (let b = a; b < palabras.length; b++) {
          s += palabras[b];
          const x = s.trim();
          if (x.length < 24 || x.split(/\s+/).length < 4) continue;
          if (otras.every((o, j) => j === i || !o.includes(x))) { mejor = x; break; }
          if (x.length > 120) break;
        }
      }
      if (mejor) break;
    }
    h[p.id] = mejor;
  });
  _huellas = h;
  return h;
}
/** La plantilla que escribió este texto ('' si no es del banco o no se reconoce). */
export function idDeTexto(texto) {
  const t = literal(String(texto || ''));
  if (!t) return '';
  const h = huellasBanco();
  for (const p of PLANTILLAS) if (h[p.id] && t.includes(h[p.id])) return p.id;
  return '';
}

// El esqueleto de una apertura: lo que no depende del cliente ni de la hora.
// Se aplica igual a lo guardado en la memoria de variedad (ya normalizado por
// variedadNormalizarIA, recortado a 110 caracteres) y a una plantilla armada.
function esqueleto(texto, d) {
  let s = variedadNormalizarIA(literal(String(texto || '')));
  s = s.replace(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/gi, 'SALUDO');
  for (const n of [d.yo, d.yoPila].filter(Boolean).sort((a, b) => b.length - a.length)) s = s.split(n).join('YO');
  // El nombre de ESTE cliente también sin trato («Buenas tardes, Guadalupe.»,
  // «Hola, Judith, …»): variedadNormalizarIA solo cambia lo que va detrás de
  // señor/señora/señorita. Lo guardado de otros ya llega con NOMBRE
  // (variedadSinNombreBanco).
  if (d.nombre) s = s.replace(new RegExp('(?<![\\p{L}\\p{N}])' + escRx(d.nombre) + '(?![\\p{L}\\p{N}])', 'gu'), 'NOMBRE');
  s = s.replace(/^Hola, (?!SALUDO|¿)[^,.;:?¿]+, SALUDO/, 'Hola, NOMBRE, SALUDO');
  // El trato es del cliente, no de la plantilla: «señor Israel», «señorita
  // Judith» y «Judith» solo arrancan igual (p08 a la señorita, «Hola, Judith,
  // buenas tardes. Soy…», es p02 sin el trato).
  s = s.replace(/\bseñor(?:a|ita)? NOMBRE\b/g, 'NOMBRE');
  // Un nombre de pila de tres palabras o más: la normalización cambia las dos
  // primeras («señorita NOMBRE Lourdes»); el resto también es del cliente.
  s = s.replace(/\bNOMBRE(?: (?:de|del|la|las|los|[A-ZÁÉÍÓÚÑ][\p{L}]*))+(?=[,.])/gu, 'NOMBRE');
  return s;
}
// Lo guardado viene recortado a 110: sin su última palabra (puede estar partida).
function esqueletoGuardado(apertura, d) {
  const s = esqueleto(apertura, d);
  return String(apertura || '').length >= 105 ? s.replace(/\s*\S*$/, '') : s;
}
/**
 * El arranque: saludo y presentación (o, sin presentación, el saludo y tres
 * palabras). El saludo suelto («Buenas tardes.» como frase sola) no cuenta:
 * variedadConTextoIA guarda solo frases de más de 12 caracteres, así que
 * «Buenos días.» (12) no llega a la memoria y «Buenas tardes.» sí; sin esto,
 * el mismo arranque se leía distinto en la mañana y en la tarde.
 */
export function arranqueDe(texto, d) {
  const s = esqueleto(texto, d);
  const i = s.indexOf('Banco Azteca.');
  if (i >= 0 && i < 200) return s.slice(0, i + 'Banco Azteca.'.length).replace(/(^|[.?!] )SALUDO\. /, '$1');
  const m = s.match(/^.*?SALUDO[^.?!]*[.?!](?:\s+\S+){0,3}/);
  return (m ? m[0] : s.slice(0, 40)).trim();
}
/** La primera frase del esqueleto: lo que el cliente ve arriba en WhatsApp. */
export function primeraFraseDe(texto, d) {
  return esqueleto(texto, d).split(/(?<=[.?!])\s+/)[0];
}
// Dos esqueletos recortados son del mismo texto si uno empieza como el otro.
const prefijoComun = (a, b) => !!a && !!b && (a.startsWith(b) || b.startsWith(a));

// ═════════════════════════════════════════════════════════════════
// LA MEMORIA QUE MANDA EL TELÉFONO
// ═════════════════════════════════════════════════════════════════
// La vuelta viaja en la palanca 'banco-ya:' (cabe en la ronda más reciente y
// los mensajes por el modelo la arrastran), en el orden en que salieron:
//   p07          la recibió en esta vuelta (el historial lo confirmó)
//   -p07         la recibió en la vuelta anterior: solo el orden (las
//                VENTANA_VUELTA últimas no abren la vuelta nueva)
//   ~p07         se generó y no se mandó (regeneró): no gasta la vuelta; se
//                evita al volver a generar hasta que mande algo o cambie el día
//   +p07@lq3k2   la última generada, sin confirmar: minutos desde 1970 en base
//                36. La siguiente vez se mira el historial: si se mandó pasa a
//                «p07»; si no, a «~p07».
// Una memoria de antes (solo ids) se lee como «recibidas en esta vuelta».
export const VENTANA_VUELTA = 10;
// El reloj del teléfono (el turno) y el del servidor (la generación) pueden
// no coincidir: un turno hasta 15 minutos antes de generarla cuenta.
const HOLGURA_MANDADA_MS = 15 * 60e3;
/** Las entradas de la vuelta: [{ id, k: 'v' | 'a' | 'd' | 'p', t }] (k: vuelta, anterior, descartada, pendiente). */
export function leerVuelta(lista) {
  const out = [];
  for (const x of (Array.isArray(lista) ? lista : String(lista || '').split('.'))) {
    const m = String(x).match(/^([-~+]?)([ps]\d\d)(?:@([0-9a-z]+))?$/);
    if (!m) continue;
    const k = m[1] === '-' ? 'a' : m[1] === '~' ? 'd' : m[1] === '+' ? 'p' : 'v';
    out.push(k === 'p' ? { id: m[2], k, t: parseInt(m[3] || '0', 36) * 60e3 } : { id: m[2], k });
  }
  return out;
}
/** Las entradas como se guardan en la palanca. */
export function escribirVuelta(ents) {
  return ents.map(e => (e.k === 'a' ? '-' : e.k === 'd' ? '~' : e.k === 'p' ? '+' : '') + e.id + (e.k === 'p' ? '@' + Math.floor(Number(e.t) / 60e3).toString(36) : ''));
}
const delTipo = (id, tipo) => (id[0] === 'p') === (tipo === 'primer');

/**
 * ¿Se mandó la plantilla que quedó pendiente? Un turno del gestor en el
 * historial de ese teléfono, guardado después de generarla (con la holgura del
 * reloj), que la huella reconoce como ella y, si es primer mensaje, con la
 * cuenta de ESTE cliente (el historial va por teléfono: el otro crédito pudo
 * recibir la misma plantilla). Un seguimiento no dice la cuenta: si el otro
 * crédito recibió la misma, cuenta como mandada (gastar una de más es lo seguro).
 */
export function pendienteMandada(pend, mios, cuenta) {
  return (Array.isArray(mios) ? mios : []).some(x => x && Number(x.fecha) >= pend.t - HOLGURA_MANDADA_MS && idDeTexto(x.texto) === pend.id
    && (pend.id[0] === 's' || traeLaCuenta(x.texto, cuenta)));
}

/**
 * Lo que el banco necesita de la memoria. Con el crudo (la hoja de Kotlin), el
 * historial trae los mensajes enviados con su fecha; sin él, solo los bloques
 * de la entrada (sin fechas: nunca es seguimiento, y la que quedó pendiente
 * cuenta como mandada, que es lo seguro).
 *   cuenta: la de este cliente (para reconocer su mensaje en el historial del teléfono)
 */
export function memoriaDelBanco(entrada, crudo, ahoraMs, cuenta = '') {
  const mem = (entrada && entrada.memoria) || {};
  const pals = (Array.isArray(mem.palancasGastadas) ? mem.palancasGastadas : []).filter(p => typeof p === 'string');
  // La ronda más reciente va al final (palancasDesdeIA las aplana en orden).
  let ya = null;
  for (const p of pals) if (p.startsWith(PALANCA_BANCO_YA)) ya = p.slice(PALANCA_BANCO_YA.length);
  const idsPalancas = pals.filter(p => p.startsWith(PALANCA_BANCO)).map(p => p.slice(PALANCA_BANCO.length));
  const previo = (String(mem.noRepetir || '').match(/\n"([\s\S]*)"\s*$/) || [])[1] || '';
  let enviados = [...String(mem.misMensajes || '').matchAll(/^· "(.*)"$/gm)].map(m => m[1]);
  // Las aperturas de los últimos mensajes a TODOS los clientes (iaVar:ficha), la más reciente primero.
  const aperturas = [];
  let en = false;
  for (const l of String(mem.variedad || '').split('\n')) {
    if (/^Aperturas recientes/.test(l)) { en = true; continue; }
    if (/^Cierres recientes/.test(l)) { en = false; continue; }
    const m = en && l.match(/^· "(.*)"$/);
    if (m) aperturas.push(m[1]);
  }
  // El historial con fechas (solo en el crudo).
  let ultimo = null, todos = enviados, mios = [], conHistorial = false;
  const desdeCliente = [];   // los mensajes del gestor desde que el cliente contestó por última vez
  if (crudo && crudo.memoria && typeof crudo.memoria === 'object') {
    const k = 'iaHistorial:' + claveHistorialDeIA(crudo.cliente, crudo.clave);
    // La hoja manda la llave aunque esté vacía (null): entonces se sabe que no hay nada mandado.
    conHistorial = Object.prototype.hasOwnProperty.call(crudo.memoria, k);
    const crudos = turnosDesdeIA(typeof crudo.memoria[k] === 'string' ? crudo.memoria[k] : null);
    const turnos = Array.isArray(crudos) ? turnosVigentesIA(crudos, ahoraMs) : [];
    mios = turnos.filter(t => t && t.quien === 'gestor' && t.texto);
    if (mios.length) { enviados = mios.slice(-4).map(t => String(t.texto)); todos = mios.map(t => String(t.texto)); }
    ultimo = turnos.length ? turnos[turnos.length - 1] : null;
    for (let i = turnos.length - 1; i >= 0 && turnos[i] && turnos[i].quien !== 'cliente'; i--) if (turnos[i].quien === 'gestor') desdeCliente.unshift(turnos[i]);
  }
  // Sin vuelta en las palancas (memoria vieja o borrada), se rehace con lo que
  // de verdad se le mandó, en su orden (la última vez que salió cada una).
  let ents;
  const vueltaRehecha = ya == null;
  if (vueltaRehecha) {
    const ids = todos.map(idDeTexto).filter(Boolean);
    ents = ids.filter((id, i) => ids.lastIndexOf(id) === i).map(id => ({ id, k: 'v' }));
  } else ents = leerVuelta(ya);
  // Regenerar no gasta la vuelta: la que quedó pendiente se confirma con el historial.
  let confirmada = '', soltada = '';
  const pend = ents.filter(e => e.k === 'p').pop();
  ents = ents.filter(e => e.k !== 'p');
  if (pend) {
    if (!conHistorial || pendienteMandada(pend, mios, cuenta)) {
      // Se mandó: pasa al final de la vuelta y las descartadas ya no se evitan.
      confirmada = pend.id;
      ents = ents.filter(e => e.id !== pend.id && e.k !== 'd');
      ents.push({ id: pend.id, k: 'v' });
    } else {
      soltada = pend.id;
      // Generada otro día: lo de ese día ya no se evita (sí lo que acaba de ver: recientes).
      const otroDia = !(pend.t > 0) || ahoraLocal(new Date(pend.t)).fecha !== ahoraLocal(new Date(ahoraMs)).fecha;
      if (otroDia) ents = ents.filter(e => e.k !== 'd');
      else if (!ents.some(e => e.k === 'd' && e.id === pend.id)) ents.push({ id: pend.id, k: 'd' });
    }
  }
  return { ciclo: escribirVuelta(ents), vueltaRehecha: vueltaRehecha && ents.length > 0, confirmada, soltada,
           idsPalancas, previo, enviados, aperturas, ultimo, desdeCliente };
}

/**
 * ¿Este texto trae esta cuenta? (con o sin guiones ni asteriscos: lo pudo
 * escribir la v431). Cuentas completas, igual que traeOtraCuenta: las cifras
 * de cada número del texto contra las de la cuenta, exactas. Antes se juntaban
 * TODAS las cifras del texto y se buscaba la cuenta dentro: con
 * «01-01-08624-00718160» (la del otro crédito) frente a «#01-01-08624-0071816»
 * daban true las dos (esta cuenta y otra cuenta a la vez). Una cuenta corta (de
 * menos de CIFRAS_DE_CUENTA cifras: no la reconoce cuentasEnTexto) se busca
 * tal cual.
 */
export function traeLaCuenta(texto, cuenta) {
  const t = String(texto || ''), c = String(cuenta || '');
  if (!c) return false;
  const dc = c.replace(/\D/g, '');
  if (dc.length >= CIFRAS_DE_CUENTA) return cuentasEnTexto(t).includes(dc);
  return literal(t).includes(c);
}

// Una cuenta escrita como sea: cifras con un guion, un punto o un espacio entre
// grupos («#01-01-08624-0071816», «0101086240071816», «01-01-08624-00718160»
// (2-2-5-8), «0101-0862-4007-1816», 20 cifras seguidas…): la del banco, la de
// la v431, la del gestor a mano. Es cuenta si junta al menos CIFRAS_DE_CUENTA
// cifras: un teléfono tiene 10 (12 o 13 con el 52 y el 1), un monto o una
// fecha, menos.
export const CIFRAS_DE_CUENTA = 14;
const NUMERO_EN_TEXTO = /\d(?:[  .‐-―-]?\d)*/g;
/** Las cuentas (solo sus cifras) que trae un texto. */
export function cuentasEnTexto(texto) {
  return (literal(String(texto || '')).match(NUMERO_EN_TEXTO) || []).map(x => x.replace(/\D/g, '')).filter(d => d.length >= CIFRAS_DE_CUENTA);
}
/**
 * ¿Este texto trae una cuenta que NO es esta? (el otro crédito del mismo
 * teléfono). Se comparan solo las cifras y exactas: la misma cuenta escrita con
 * otras cifras (con o sin un prefijo) cuenta como otra, y lo que sigue es un
 * primer mensaje con su cuenta y su monto, que es lo seguro.
 */
export function traeOtraCuenta(texto, cuenta) {
  const dc = String(cuenta || '').replace(/\D/g, '');
  return cuentasEnTexto(texto).some(d => d !== dc);
}

// Los minutos que tienen que pasar desde el mensaje con esta cuenta para que
// el siguiente sea seguimiento. El historial guarda el turno al abrir WhatsApp,
// no al enviar: a los 2 minutos lo más probable es que el gestor regresó sin
// enviar (el número no tiene WhatsApp, quería corregir algo) y vuelve a pedir
// el mensaje; un seguimiento sin presentación, sin cuenta y sin monto le
// llegaría a un cliente que no recibió nada.
export const SEGUIMIENTO_DESDE_MIN = 20;

/**
 * ¿Primer mensaje o seguimiento? Puro: { tipo, anteriorHoy, minutos, porque }.
 * Seguimiento solo si hoy ya se le mandó esta cuenta, después de ese mensaje
 * el teléfono solo recibió sus seguimientos del banco y pasaron `tope` minutos.
 *   desdeCliente  los mensajes del gestor a ese teléfono desde que el cliente
 *                 contestó por última vez (memoriaDelBanco), con fecha
 *   minutos       desde el último mensaje a ese teléfono (lo que el cliente ve
 *                 en WhatsApp), solo si es seguimiento; si no, Infinity
 *   tambienSeguimiento  (v460) turno => true si ese turno sin cuenta también
 *                 es un seguimiento de este crédito (el que escribió el modelo
 *                 con los ejemplos de Angel: no tiene la huella del banco).
 *                 Sin él, como en la v432.
 */
export function decidirTipo({ desdeCliente, cuenta, fecha, ahoraMs, tope = SEGUIMIENTO_DESDE_MIN, tambienSeguimiento = null }) {
  const deHoy = t => t && Number(t.fecha) > 0 && ahoraLocal(new Date(Number(t.fecha))).fecha === fecha;
  const hoy = (Array.isArray(desdeCliente) ? desdeCliente : []).filter(deHoy);
  let i = -1;
  for (let k = hoy.length - 1; k >= 0; k--) if (traeLaCuenta(hoy[k].texto, cuenta)) { i = k; break; }
  const primer = porque => ({ tipo: 'primer', anteriorHoy: false, minutos: Infinity, porque });
  // Si el primero lo escribió la v431 en otro formato y no trae la cuenta, sale
  // primer mensaje, que es lo seguro.
  if (i < 0) return primer('primer mensaje del día con esta cuenta');
  const desdeCuenta = Math.max(0, (ahoraMs - Number(hoy[i].fecha)) / 60000);
  if (hoy.slice(i + 1).some(t => traeOtraCuenta(t.texto, cuenta))) {
    return primer(`hoy ya se le mandó esta cuenta, hace ${Math.round(desdeCuenta)} min, pero después el mismo teléfono recibió otra cuenta: primer mensaje con la suya`);
  }
  // Después del último mensaje con esta cuenta solo caben sus seguimientos del
  // banco (que no dicen la cuenta) o textos con esta cuenta. Cualquier otro
  // turno del gestor sin esta cuenta (la v431 al otro crédito del mismo
  // teléfono sin escribir su cuenta: «Paso hoy por su abono de $709») deja el
  // seguimiento debajo de un mensaje que no es de este crédito: primer mensaje.
  if (hoy.slice(i + 1).some(t => !(idDeTexto(t.texto)[0] === 's' || traeLaCuenta(t.texto, cuenta) || (typeof tambienSeguimiento === 'function' && tambienSeguimiento(t))))) {
    return primer(`hoy ya se le mandó esta cuenta, hace ${Math.round(desdeCuenta)} min, pero después el mismo teléfono recibió otro mensaje que no es su seguimiento: primer mensaje con la suya`);
  }
  if (desdeCuenta < tope) {
    return primer(`hoy ya se le mandó esta cuenta, pero hace ${Math.round(desdeCuenta)} min; el seguimiento, desde los ${tope}: quizá no se envió`);
  }
  const minutos = Math.max(0, (ahoraMs - Number(hoy[hoy.length - 1].fecha)) / 60000);
  return { tipo: 'seguimiento', anteriorHoy: true, minutos,
           porque: `hoy ya se le mandó esta cuenta, hace ${Math.round(desdeCuenta)} min, y no ha contestado; el último a ese teléfono, hace ${Math.round(minutos)} min` };
}

// ── v493 · EL SEGUIMIENTO DE OTRO DÍA (SEGUIMIENTO_V493, prompt-gestor.mjs) ──
/**
 * El día del último pago (AAAA-MM-DD), o '': el último abono del banco con su
 * importe (fechaUltAbono con importeUltAbono: la fecha sola no es pago,
 * CLAUDE.md §10) o el último cobro registrado (historialPagos, D/M/AAAA). Lo
 * que se le escribió ese día o antes ya no cuenta para el seguimiento: pagó
 * algo después.
 */
export function diaDelUltimoPagoV493(cliente) {
  const c = cliente && typeof cliente === 'object' ? cliente : {};
  const iso = x => {
    const t = String(x == null ? '' : x).trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
    return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
  };
  const fechas = [];
  if (Number(String(c.importeUltAbono == null ? '' : c.importeUltAbono).replace(/[$,\s]/g, '')) > 0) fechas.push(iso(c.fechaUltAbono));
  const hist = Array.isArray(c.historialPagos) ? c.historialPagos : Object.values(c.historialPagos || {});
  for (const x of hist) if (x && typeof x === 'object') fechas.push(iso(x.fecha));
  return fechas.filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f)).sort().pop() || '';
}

/**
 * v493 · ¿Primer mensaje, seguimiento del mismo día o seguimiento de otro día?
 * Puro: { tipo, anteriorHoy, minutos, porque, otroDia }. Con SEGUIMIENTO_V493
 * apagado, decidirTipo tal cual.
 *   · Si hoy ya hay un mensaje con esta cuenta, manda la regla del mismo día
 *     (decidirTipo: el seguimiento a los `tope` minutos; antes, primer mensaje).
 *   · Si no, el hilo: los mensajes del gestor desde que el cliente contestó por
 *     última vez (desdeCliente), de los últimos DIAS_SEGUIMIENTO_V493 días,
 *     después del día de su último pago (`pagoDia`) y sin los de hace menos de
 *     `tope` minutos (el turno se guarda al abrir WhatsApp: quizá no se mandó).
 *     De él cuenta el tramo final de este crédito: los que traen esta cuenta,
 *     sus seguimientos del banco (la huella) y los del modelo
 *     (`tambienSeguimiento`, los sellos). Otra cuenta u otro mensaje lo corta.
 *     Sin uno con esta cuenta en el tramo: primer mensaje.
 *   · Si el último del tramo es de hoy: seguimiento del mismo día (con sus
 *     minutos: «hace un momento / hace rato»). Si es de otro día: seguimiento
 *     de otro día, otroDia { fechas, dias, ultimo, n } (diasDelHiloV493).
 */
export function decidirTipoV493({ desdeCliente, cuenta, fecha, ahoraMs, tope = SEGUIMIENTO_DESDE_MIN, tambienSeguimiento = null, pagoDia = '' }) {
  const base = decidirTipo({ desdeCliente, cuenta, fecha, ahoraMs, tope, tambienSeguimiento });
  if (!SEGUIMIENTO_V493) return base;
  const fechaDe = t => ahoraLocal(new Date(Number(t.fecha))).fecha;
  const lista = (Array.isArray(desdeCliente) ? desdeCliente : []).filter(t => t && Number(t.fecha) > 0);
  if (base.tipo === 'seguimiento' || lista.some(t => fechaDe(t) === fecha && traeLaCuenta(t.texto, cuenta))) return base;
  const desde = ahoraMs - DIAS_SEGUIMIENTO_V493 * 864e5;
  const hilo = lista.filter(t => Number(t.fecha) >= desde && ahoraMs - Number(t.fecha) >= tope * 60e3 && (!pagoDia || fechaDe(t) > pagoDia));
  const suyo = t => !traeOtraCuenta(t.texto, cuenta) && (idDeTexto(t.texto)[0] === 's' || (typeof tambienSeguimiento === 'function' && !!tambienSeguimiento(t)));
  let k = hilo.length;
  while (k > 0 && (traeLaCuenta(hilo[k - 1].texto, cuenta) || suyo(hilo[k - 1]))) k--;
  const tramo = hilo.slice(k);
  if (!tramo.some(t => traeLaCuenta(t.texto, cuenta))) return base;
  const ultimo = tramo[tramo.length - 1];
  const minutos = Math.max(0, (ahoraMs - Number(ultimo.fecha)) / 60000);
  if (fechaDe(ultimo) === fecha) {
    return { tipo: 'seguimiento', anteriorHoy: true, minutos,
             porque: `hoy ya le escribió el seguimiento de este crédito, hace ${Math.round(minutos)} min, y no ha contestado` };
  }
  const fechas = [...new Set(tramo.map(fechaDe))].filter(f => f < fecha).sort();
  const otroDia = { fechas, dias: diasDelHiloV493(fechas, fecha), ultimo: diaDelMensajeV493(fechaDe(ultimo), fecha), n: fechas.length };
  return { tipo: 'seguimiento', anteriorHoy: false, minutos: Infinity, otroDia,
           porque: `ya le escribió por esta cuenta ${otroDia.dias} (el último, ${otroDia.ultimo}), sin pago ni respuesta después: seguimiento de otro día` };
}

// FNV-1a (la semilla del orden).
export function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
/**
 * El paso del cliente (0 o 1) para el grupo que cabe justo en la mitad. Un bit
 * de en medio del hash: el último de FNV-1a es solo la paridad de los
 * caracteres, y cuentas seguidas («…08600-0071000», «…08601-0071001») salían
 * todas al mismo paso.
 */
export const faseDe = semilla => (fnv('fase|' + String(semilla)) >>> 13) & 1;
/**
 * La que va primero entre estas ids con esta semilla. La id va ANTES de la
 * semilla: FNV-1a casi no mezcla los últimos caracteres, y con la id al final
 * (todas las llaves con el mismo `semilla|fecha|tipo|` delante) unas cuantas
 * plantillas salían primero mucho más que las demás (p30 el 14% de las veces,
 * donde lo parejo es 3.7%). La herramienta del CI mide el reparto.
 */
export function primeraPorSemilla(ids, s) {
  return ids.slice().sort((a, b) => (fnv(a + '|' + s) - fnv(b + '|' + s)) || (a < b ? -1 : 1))[0];
}

// Con el grupo forzado (4a), el filtro de arranques de otros clientes solo se
// aplica si deja al menos estas candidatas (4c).
export const MIN_FORZADO = 3;
/**
 * La plantilla que sale. Pura y determinista: los mismos datos y la misma
 * memoria dan la misma. Devuelve { plantilla, tipo, ciclo (el nuevo), diag }.
 *   d   datos del render (con franja y anteriorHoy)
 *   m   memoriaDelBanco(...)
 *   tipo 'primer' | 'seguimiento' · semilla · fecha
 *   ahoraMs  la hora de la generación (va en la pendiente, '+p07@…')
 *   minForzado, sustituta  solo para las pruebas negativas (con 1 y false,
 *            la selección de la ronda anterior)
 */
export function elegirPlantilla({ d, m, tipo, semilla, fecha, ahoraMs = 0, minForzado = MIN_FORZADO, sustituta = true, excluir = null }) {
  // (v493 · `excluir`: las que no sirven en el seguimiento de otro día.)
  const disp = PLANTILLAS.filter(p => p.tipo === tipo && !noDisponible(p, d) && !(excluir && excluir(p)));
  if (!disp.length) throw new Error(`ninguna plantilla de ${tipo} sirve para este cliente`);
  const armado = new Map(disp.map(p => [p.id, renderPlantilla(p, d)]));
  // La apertura que cada una dejaría en la memoria de variedad (la misma
  // función que la escribe): así se compara con lo guardado de igual a igual.
  const apertura = new Map(disp.map(p => { const v = variedadConTextoIA({ a: [], c: [] }, armado.get(p.id)); return [p.id, (v && v.a[0]) || '']; }));
  // La vuelta (memoriaDelBanco ya confirmó o soltó la pendiente; una «+…» que
  // llegue aquí sin pasar por ella cuenta como recibida, que es lo seguro).
  const ents = leerVuelta(m.ciclo).map(e => (e.k === 'p' ? { id: e.id, k: 'v' } : e));
  const yaSet = new Set(ents.filter(e => e.k === 'v').map(e => e.id));
  const descartadas = new Set(ents.filter(e => e.k === 'd').map(e => e.id));
  // Las VENTANA_VUELTA últimas que recibió (de esta vuelta y de la anterior, en
  // su orden); con pocas plantillas, la mitad: si no, el orden quedaría fijo.
  const ventana = Math.min(VENTANA_VUELTA, Math.floor(disp.length / 2));
  const orden = ents.filter(e => (e.k === 'v' || e.k === 'a') && delTipo(e.id, tipo)).map(e => e.id);
  const ultimas = new Set(ventana > 0 ? orden.slice(-ventana) : []);
  // 1 · Sin repetir hasta agotar (la vuelta es de este tipo): siempre de lo que
  //     le falta recibir; agotada, empieza otra.
  const pendientes = disp.filter(p => !yaSet.has(p.id));
  const reinicio = !pendientes.length;
  const vuelta = reinicio ? disp : pendientes;
  // 2 · De la vuelta, por capas: nunca lo que acaba de ver o recibir (las
  //     palancas 'banco:', su último generado y sus mensajes enviados), ni una
  //     de las últimas que recibió (así la vuelta nueva no empieza con lo que
  //     acaba de recibir), ni una que generó y no mandó (regenerar da otra);
  //     si no queda, se suelta primero la descartada, luego la ventana, luego
  //     lo reciente salvo la última que vio. Al final de la vuelta, si solo
  //     falta la que acaba de ver, sale otra vez: otra sería repetirle una que
  //     ya recibió.
  const recientes = new Set([...m.idsPalancas, idDeTexto(m.previo), ...m.enviados.map(idDeTexto)].filter(Boolean));
  const elUltimo = m.idsPalancas[m.idsPalancas.length - 1] || idDeTexto(m.previo) || '';
  const capas = [
    vuelta.filter(p => !recientes.has(p.id) && !ultimas.has(p.id) && !descartadas.has(p.id)),
    vuelta.filter(p => !recientes.has(p.id) && !ultimas.has(p.id)),
    vuelta.filter(p => !recientes.has(p.id)),
    vuelta.filter(p => p.id !== elUltimo),
    vuelta,
  ];
  const capa = capas.findIndex(c => c.length);
  let pool = capas[capa];
  // 2b · Al final de la vuelta, si solo queda la que acaba de generar y no
  //      mandó (la soltada), regenerar daba el MISMO texto. En su lugar, una
  //      que ya recibió y que no es reciente, ni de sus últimas (la ventana),
  //      ni descartada; la que falta sigue pendiente para la próxima. Solo si
  //      no hay ninguna, la misma.
  let sustituida = '', sinOtra = false;
  if (sustituta && capa === capas.length - 1 && !reinicio && pool.length === 1 && m.soltada && pool[0].id === m.soltada) {
    const otras = disp.filter(p => yaSet.has(p.id) && !recientes.has(p.id) && !ultimas.has(p.id) && !descartadas.has(p.id));
    if (otras.length) { pool = otras; sustituida = m.soltada; } else sinOtra = true;
  }
  // 3 · La última que salió a otro cliente: la que pudo escribir la apertura más reciente.
  const ap0 = m.aperturas[0] ? esqueletoGuardado(m.aperturas[0], d) : '';
  const deOtro = ap0 ? pool.filter(p => prefijoComun(esqueletoGuardado(apertura.get(p.id), d), ap0)).map(p => p.id) : [];
  // 4 · Otro arranque que lo último que recibió ESTE cliente (su previo y su
  //     último enviado) y que los tres últimos de la memoria de variedad (de
  //     todos: con 40–60 clientes al día son de otros); si no se puede, que el
  //     último de todos; si tampoco, al menos distinto al de este cliente.
  //     Lo guardado en la memoria de variedad se compara con la apertura de
  //     cada una (la misma función la escribe: en la mañana «Buenos días.» se
  //     queda fuera por corto); lo que recibió el cliente, con su texto entero.
  //     Con ESTE cliente cuenta además la primera frase (lo que ve arriba en
  //     WhatsApp): «Buenas tardes, señor Israel. Soy…» y «Buenas tardes, señor
  //     Israel. ¿Cómo está? Soy…» empiezan igual para él.
  const guardados = m.aperturas.slice(0, 3).map(a => arranqueDe(a, d));
  const delCliente = [m.previo, m.enviados[m.enviados.length - 1]].filter(Boolean);
  const delClienteArr = delCliente.map(t => arranqueDe(t, d));
  const delClienteFrase = delCliente.map(t => primeraFraseDe(t, d));
  const arr = p => arranqueDe(apertura.get(p.id), d);
  const arrTexto = p => arranqueDe(armado.get(p.id), d);
  const fraseTexto = p => primeraFraseDe(armado.get(p.id), d);
  const chocaCliente = p => delClienteArr.some(g => prefijoComun(arrTexto(p), g)) || delClienteFrase.includes(fraseTexto(p));
  //  4a · El grupo que ya no cabe: si a una misma primera frase le quedan en la
  //       vuelta más de la mitad de las pendientes, sale hoy (si no es la que
  //       acaba de recibir este cliente). Aplazarla —casi siempre hay una de
  //       esas entre los tres últimos de otros clientes— la amontonaba al final
  //       de la vuelta: tres o cuatro mensajes seguidos al mismo cliente con la
  //       misma apertura. Se cuentan solo las que sirven a cualquier hora (las
  //       de «estoy por comenzar», «ya estoy por terminar» y «hace un
  //       momento» van y vienen con la hora y desarmaban la cuenta).
  //       Con nombre seguro, la mitad de sus primeros mensajes abre igual
  //       («Buenas tardes, señor Israel.»: las suyas con trato más las diez de la
  //       cuenta sin nombre, que ahora lo nombran): ese grupo cabe justo en la
  //       mitad y cada cliente lo alterna. Si todos lo alternaran al mismo paso
  //       (la cartera empieza el mismo día), una semana todos lo recibirían y
  //       la otra nadie: el gestor vería la misma apertura cliente tras
  //       cliente. Por eso, con el grupo justo en la mitad, la mitad de los
  //       clientes (por su semilla) lo toma ya y la otra mitad después.
  const grupos = new Map();
  const contables = pool.filter(x => !x.franja && !x.hoy);
  for (const x of contables) grupos.set(fraseTexto(x), (grupos.get(fraseTexto(x)) || 0) + 1);
  const mitad = Math.ceil((contables.length - 1) / 2);
  const candidatos = contables.length > 1 ? [...grupos].filter(([g]) => !delClienteFrase.includes(g)).sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1)) : [];
  const forzado = candidatos.find(([, n]) => n > mitad)
    || (faseDe(semilla) ? candidatos.find(([, n]) => n === mitad && n >= 2) : null) || null;
  //  4b · La última que salió a otro cliente sale de lo que QUEDA de la vuelta
  //       (y del grupo que ya no cabe) y nunca la vacía: quitada antes, si era
  //       la única pendiente del cliente, la vuelta se reiniciaba antes de
  //       agotar (salía una ya mandada y la pendiente se perdía). Si era lo
  //       único del grupo que ya no cabe, se deja el grupo para otro día: el
  //       gestor vería dos mensajes iguales seguidos.
  const delGrupo = forzado ? pool.filter(x => fraseTexto(x) === forzado[0]) : pool;
  const sinOtroGrupo = delGrupo.filter(p => !deOtro.includes(p.id));
  const sinOtro = pool.filter(p => !deOtro.includes(p.id));
  pool = sinOtroGrupo.length ? sinOtroGrupo : sinOtro.length ? sinOtro : delGrupo;
  //  4c · Con el grupo forzado, lo que ven OTROS clientes solo filtra si deja
  //       al menos minForzado (3) candidatas. En ese grupo casi todas arrancan
  //       igual («Buenas tardes, señor X. Soy…»), y con eso entre los tres
  //       últimos de la memoria de variedad solo quedaban p07 («Le habla…») y
  //       p11 («¿Cómo está?»): con 50 clientes nuevos el mismo día, p07 salía
  //       12 veces. Entonces se baja a lo que ve ESE cliente (distintoC).
  const distinto3 = pool.filter(p => !chocaCliente(p) && !guardados.some(g => prefijoComun(arr(p), g)));
  const distinto1 = pool.filter(p => !chocaCliente(p) && !prefijoComun(arr(p), guardados[0]));
  const distintoC = pool.filter(p => !chocaCliente(p));
  const minimo = forzado ? Math.max(1, Number(minForzado) || 1) : 1;
  const nivel = distinto3.length >= minimo ? 3 : distinto1.length >= minimo ? 1 : distintoC.length ? 'cliente' : 0;
  if (nivel === 3) pool = distinto3;
  else if (nivel === 1) pool = distinto1;
  else if (nivel === 'cliente') pool = distintoC;
  // 5 · El orden: una semilla del cliente, el día y el tipo (primeraPorSemilla).
  const primera = primeraPorSemilla(pool.map(x => x.id), `${semilla}|${fecha}|${tipo}`);
  const p = pool.find(x => x.id === primera);
  // 6 · La vuelta nueva: al reiniciar, la de este tipo pasa a «la anterior»
  //     (solo el orden; se guardan sus VENTANA_VUELTA últimas) y la que sale
  //     queda pendiente hasta que el historial diga si se mandó.
  let nueva = ents.map(e => (reinicio && e.k === 'v' && delTipo(e.id, tipo) ? { id: e.id, k: 'a' } : e));
  const anteriores = nueva.filter(e => e.k === 'a' && delTipo(e.id, tipo));
  const sobran = new Set(anteriores.slice(0, Math.max(0, anteriores.length - VENTANA_VUELTA)));
  nueva = nueva.filter(e => !sobran.has(e));
  nueva.push({ id: p.id, k: 'p', t: Number(ahoraMs) || 0 });
  const ciclo = escribirVuelta(nueva);
  return {
    plantilla: p, texto: armado.get(p.id), ciclo,
    diag: { disponibles: disp.length, recientes: [...recientes], deOtroCliente: deOtro, enVuelta: disp.filter(x => yaSet.has(x.id)).length,
            reinicio, vueltaRehecha: !!m.vueltaRehecha, arranqueDistinto: nivel, grupoForzado: !!forzado,
            capa, ventana: [...ultimas], descartadas: [...descartadas], confirmada: m.confirmada || '', soltada: m.soltada || '',
            // sustituta: la soltada que se cambió por una ya recibida (2b) · repiteSoltada:
            // sale otra vez la que acaba de ver (sinAlternativa: porque no había otra)
            sustituta: sustituida, repiteSoltada: !!m.soltada && p.id === m.soltada, sinAlternativa: sinOtra },
  };
}

// ═════════════════════════════════════════════════════════════════
// CUÁNDO APLICA Y EL MENSAJE
// ═════════════════════════════════════════════════════════════════
/**
 * ¿Este nombre, SIN trato reconocido, es dudoso para escribirlo solo? Una sola
 * palabra («GARCIA», quizá un apellido) o una abreviatura («MA.», «MA», «J.»,
 * «FCO.»: lo que queda después no es como le dicen). Toda palabra con punto es
 * abreviatura, también pegada a la siguiente («MA.DE JESUS LOPEZ» daba la pila
 * «Jesus»: el punto no partía la palabra). Las partículas («DE», «DEL», «LA»,
 * «LOS») no son abreviaturas.
 */
export function nombreDudoso(nombre) {
  const palabras = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  if (palabras.length <= 1) return true;
  return palabras.some(w => w.includes('.') || /^(MA|J|M)$/i.test(w));
}

// Las partículas de un apellido («DEL ANGEL», «DE LA CRUZ», «SAN JUAN»): lo
// que va detrás es apellido, aunque sea también un nombre de pila.
const PARTICULAS_NOMBRE = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'san', 'santa', 'santo', 'van', 'von', 'mac', 'mc']);
const sinAcentosNombre = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// El género de UNA palabra como nombre de pila: el de tratoIA (que calla con
// los ambiguos), y «María» sola, de mujer (como casoGestorIA).
const generoDePalabra = w => { const t = tratoIA(w); return t ? generoDeTrato(t) : (sinAcentosNombre(w) === 'maria' ? 'f' : 'n'); };

/**
 * ¿La pila que sale de este nombre puede ser un apellido? (con trato o sin
 * él; '' si es segura, o el porqué). En la cartera el nombre viene en dos
 * órdenes (nombre-apellido y apellido-nombre) y nombrePilaIA toma el bloque de
 * nombres de pila más largo: «DEL ANGEL HERNANDEZ MARIA» y «DEL ANGEL CRUZ
 * JUANA» daban «señor Angel» (Del Ángel es apellido; ella es María, Juana).
 * Inseguro si:
 *   · la pila sale de una palabra precedida por una partícula («DEL ANGEL»,
 *     «SAN JUAN», «DE JESUS»): es apellido;
 *   · la última palabra (en apellido-nombre, la pila) es un nombre de pila del
 *     otro género que el trato y no es parte del saludo («… MARIA» con
 *     «señor Angel»);
 *   · el nombre trae un nombre de pila de mujer y otro de hombre que se
 *     contradicen («ANGEL MARTHA LOPEZ»: uno de los dos es apellido). Los que
 *     sirven a los dos («María» en «José María») no cuentan.
 *   nombre: el completo, como viene · saludo: el de casoGestorIA · trato: el suyo
 */
export function nombreInseguro(nombre, saludo, trato) {
  // Partido también por el punto («MA.DE JESUS»: «MA», «DE», «JESUS»).
  const palabras = String(nombre || '').split(/[\s.]+/).filter(Boolean);
  const norm = palabras.map(sinAcentosNombre);
  const sal = String(saludo || '').split(/\s+/).filter(Boolean).map(sinAcentosNombre);
  if (!sal.length || !norm.length) return '';
  // Donde aparece el saludo entero en el nombre.
  const lugares = [];
  for (let i = 0; i + sal.length <= norm.length; i++) if (sal.every((w, k) => norm[i + k] === w)) lugares.push(i);
  const trasParticula = lugares.find(i => i > 0 && PARTICULAS_NOMBRE.has(norm[i - 1]));
  if (trasParticula !== undefined) return `«${palabras[trasParticula]}» va detrás de «${palabras[trasParticula - 1]}»: es apellido`;
  const g = generoDeTrato(trato);
  const ult = norm.length - 1;
  const enSaludo = lugares.some(i => ult >= i && ult < i + sal.length);
  if (g !== 'n' && !enSaludo && palabras.length > 1) {
    const gu = generoDePalabra(palabras[ult]);
    if (gu !== 'n' && gu !== g) return `la última palabra, «${palabras[ult]}», es nombre de ${gu === 'f' ? 'mujer' : 'hombre'} y el trato es «${trato}»`;
  }
  const generos = palabras.map(w => (tratoIA(w) ? generoDeTrato(tratoIA(w)) : 'n'));
  const f = generos.indexOf('f'), m = generos.indexOf('m');
  if (f >= 0 && m >= 0) return `«${palabras[f]}» es nombre de mujer y «${palabras[m]}» de hombre`;
  return '';
}

/**
 * ¿El banco escribe este mensaje? { caso, d } si sí; { motivo } si no (el
 * motivo es para las herramientas: la respuesta de la v431 no lo lleva).
 */
export function bancoAplica(entrada, { ahora } = {}) {
  const e = entrada || {};
  if (e.tipo && e.tipo !== 'cobranza') return { motivo: 'no es cobranza' };
  const o = e.opciones || {};
  const c = casoGestorIA(e, { ahora });
  if (!c) return { motivo: 'fuera del prompt del gestor' };
  if (c.origen !== 'ficha') return { motivo: 'número libre' };
  if (c.forma !== 'cobro') return { motivo: 'forma ' + c.forma };
  if (c.situacion !== 'visita' && c.situacion !== 'seguimiento') return { motivo: 'situación ' + c.situacion };
  if (c.presion !== 'suave' && c.presion !== 'media') return { motivo: 'presión ' + c.presion };
  if (c.extension !== 'normal' && c.extension !== 'detallado') return { motivo: 'extensión ' + c.extension };
  if (!(Number(c.monto) > 0)) return { motivo: 'sin monto capturado o con la casilla de cifras apagada' };
  if (c.nota) return { motivo: 'con nota en «Detalles a saber»' };
  if (c.oferta) return { motivo: 'con oferta del PAX' };
  if (c.sugerido > 0 || Number(o.montoPropuesto) > 0) return { motivo: 'con pago sugerido' };
  if (c.solucion !== 'auto') return { motivo: 'con alternativa' };
  if (c.frases > 0) return { motivo: 'con líneas exactas' };
  if (c.telefono) return { motivo: 'con teléfono a incluir' };
  if (c.acuerdo) return { motivo: 'con promesa incumplida (la dice la v431)' };
  const yo = String(o.nombreGestor || '').trim().replace(/\s+/g, ' ');
  if (!yo) return { motivo: 'sin nombre del gestor' };
  const cuenta = cuentaComoAngel(c.numCliente);
  if (!cuenta) return { motivo: 'sin número de cuenta' };
  // De noche, la v431: sus textos son del recorrido de la tarde (ver arriba).
  const fechaAhora = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  if (franjaDeHora(ahoraLocal(fechaAhora).hora) === 'noche') return { motivo: 'de noche (de las 19:00 en adelante): sus 60 textos son del recorrido de la tarde' };
  // Sin nombre seguro (solo las diez de la cuenta sin nombre, como él las
  // escribió): sin trato reconocido, un nombre de una sola palabra (puede ser
  // un apellido: «GARCIA») o con abreviatura («MA. DE JESUS LOPEZ» da la pila
  // «Jesus» y p08/p20 dirían «Hola, Jesus, …» a una clienta); con trato o sin
  // él, una pila que puede ser apellido (nombreInseguro: «DEL ANGEL HERNANDEZ
  // MARIA» daba «señor Angel»).
  const inseguro = nombreInseguro(c.nombre, c.saludo, c.trato);
  const nombre = !inseguro && (c.trato || !nombreDudoso(c.nombre)) ? (c.saludo || '') : '';
  return { caso: c, d: { trato: nombre ? (c.trato || '') : '', nombre, yo, yoPila: nombreParaSaludarIA(yo) || yo, cuenta, monto: c.monto },
           nombreInseguro: inseguro };
}

/**
 * El mensaje del banco, o null si no aplica. Lanza si algo sale mal (armar-prompt
 * lo atrapa y sigue el camino de la v431 con el error en el diagnóstico).
 *   crudo: el de la hoja de Kotlin (trae el historial con fechas), o null.
 *   tambienSeguimiento: (v460) el de decidirTipo: el seguimiento que escribió
 *     el modelo con los ejemplos de Angel (seguimientoDelModelo en
 *     ejemplos-angel.mjs; armar-prompt lo pasa con el interruptor encendido,
 *     cuando este banco es el respaldo). Sin él, como en la v432.
 *   hilo: (v493) el seguimiento de otro día (decidirTipoV493), como los
 *     ejemplos: armar-prompt lo pide cuando este banco es su respaldo. Sin él
 *     (el banco primero, sin los ejemplos), como en la v492.
 */
export function armarBancoAngel(entrada, { ahora, crudo, tambienSeguimiento = null, hilo = false } = {}) {
  if (!BANCO_ANGEL) return null;
  const ap = bancoAplica(entrada, { ahora });
  if (!ap.caso) return null;
  const fechaAhora = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  const ahoraMs = fechaAhora.getTime();
  const { hora, fecha } = ahoraLocal(fechaAhora);
  const m = memoriaDelBanco(entrada, crudo, ahoraMs, ap.d.cuenta);
  const conSeg = typeof tambienSeguimiento === 'function' ? { tambienSeguimiento } : {};
  // v493 · Con el hilo de otros días (decidirTipoV493), lo mismo que los ejemplos.
  const dt = SEGUIMIENTO_V493 && hilo
    ? decidirTipoV493({ desdeCliente: m.desdeCliente, cuenta: ap.d.cuenta, fecha, ahoraMs, ...conSeg, pagoDia: diaDelUltimoPagoV493(crudo && crudo.cliente) })
    : decidirTipo({ desdeCliente: m.desdeCliente, cuenta: ap.d.cuenta, fecha, ahoraMs, ...conSeg });
  const { tipo, anteriorHoy, minutos } = dt;
  const otro = dt.otroDia || null;
  // (v493 · En el de otro día también sirven los que dicen «hace un momento / hace
  // rato»: llevan el día del anterior. No, los que solo sirven el mismo día ni los
  // que dan por hecho que no contestó.)
  const d = { ...ap.d, franja: franjaDeHora(hora), hora, anteriorHoy: otro ? true : anteriorHoy, minutos: otro ? 0 : minutos, ...(otro ? { otroDia: otro } : {}) };
  const el = elegirPlantilla({ d, m, tipo, semilla: ap.caso.semilla || ap.d.cuenta, fecha, ahoraMs, ...(otro ? { excluir: excluirDeOtroDiaV493 } : {}) });
  // v477 · La oferta de pasar, antes de su despedida (la despedida es la suya
  // de la plantilla), sin repetir la de sus últimos mensajes.
  let texto = otro ? seguimientoDeOtroDiaV493(el.texto, d) : el.texto, cierre = null;
  const sinOferta = texto;
  const cc = PIDE_REQUERIDO && CIERRE_V477 ? cierreDelCasoV477(ap.caso) : { aplica: false };
  if (cc.aplica) {
    cierre = elegirCierreV477({ firme: cc.firme, franja: d.franja, semilla: ap.caso.semilla || ap.d.cuenta, fecha, tipo,
                                usadas: leerPalancaCierreV477(palancaCierreDeV477(((entrada && entrada.memoria) || {}).palancasGastadas)),
                                anteriores: (m.desdeCliente || []).map(x => String((x && x.texto) || '')) });
    texto = texto.replace(/\s(Que tenga [^.]*\.)$/, (x, q) => ` ${cierre.oferta} ${q}`);
    if (texto === sinOferta) throw new Error(`${el.plantilla.id}: no se pudo poner la oferta antes de la despedida`);
  }
  const mal = verificarTextoBanco(texto, d, tipo);
  if (mal.length) throw new Error(`${el.plantilla.id}: ${mal.join(' · ')}`);
  const id = el.plantilla.id;
  return {
    id, tipo, texto, nombreCliente: d.nombre,
    palancas: [PALANCA_BANCO + id, PALANCA_BANCO_YA + el.ciclo.join('.'), ...(cierre ? [PALANCA_CIERRE_V477 + cierre.palanca] : [])],
    revision: { ok: true, criticos: [], avisos: [], resultados: [],
                resumen: `✅ Banco de Angel (${id}): su texto con los datos del cliente, sin modelo.` },
    diag: { id, tipo, franja: d.franja, porque: dt.porque, nombreInseguro: ap.nombreInseguro || '', ...el.diag, ...(cierre ? { cierre: cierre.o } : {}),
            ...(otro ? { otroDia: otro.dias } : {}) },
  };
}

// v493 · Las que no sirven en el seguimiento de otro día: las que solo sirven el
// mismo día (s09, s11, s30) y las que dan por hecho que no contestó (s25, s28).
const NO_CONTESTO_V493_RX = new RegExp(NO_CONTESTO_V493_SRC, 'iu');
export const excluirDeOtroDiaV493 = p => MISMO_DIA_V493_RX.test(p.t) || NO_CONTESTO_V493_RX.test(p.t);
/**
 * v493 · Su seguimiento como seguimiento de otro día: el día del anterior en lugar
 * de «hace un momento / hace rato»; después del saludo (con su nombre si lo tiene
 * seguro y la plantilla no lo trae), su presentación de los primeros mensajes; y
 * su monto en lo que pide («dígame si hoy puede realizar / cubrir su pago (completo)
 * de *$1,250*»), si lo pide así. El cuerpo es el suyo: la huella sigue y el mensaje
 * que sigue lo reconoce (idDeTexto). Lanza si no encuentra el saludo.
 */
export function seguimientoDeOtroDiaV493(texto, d) {
  let t = conDiaDelHiloV493(String(texto || ''), d.otroDia && d.otroDia.ultimo);
  const s = t.search(/\bbuen[oa]s\s+(?:d[ií]as|tardes|noches)\b/i);
  const rx = /[.?!](?= )/g;
  rx.lastIndex = Math.max(0, s);
  const m = s < 0 ? null : rx.exec(t);
  if (!m) throw new Error('el seguimiento de otro día: no se encontró el fin del saludo');
  let saludo = t.slice(0, m.index);
  const tn = d.nombre ? (d.trato ? `${d.trato} ${d.nombre}` : d.nombre) : '';
  if (tn && !saludo.includes(d.nombre)) saludo += ', ' + tn;
  t = `${saludo}${t[m.index]} Soy ${d.yo}, gestor de cobranza de Banco Azteca. ${t.slice(m.index + 2)}`;
  // (v494 · También como petición: «le pido de favor que hoy realice / cubra su pago».)
  if (Number(d.monto) > 0) t = t.replace(/\b(?:d[ií]game\s+si\s+(?:hoy\s+)?puede\s+(?:realizar|cubrir)|le\s+pido\s+de\s+favor\s+que\s+hoy\s+(?:realice|cubra))\s+su\s+pago(?:\s+completo)?\b(?!\s+de\s+\*)/, x => `${x} de *${dineroBanco(d.monto)}*`);
  return t;
}

/**
 * La memoria que escribe el servidor después del banco, sin el nombre de este
 * cliente en la memoria de variedad de TODOS ('iaVar:ficha'). p08 y p20 abren
 * «Hola, Israel, buenas tardes.», y variedadNormalizarIA solo cambia por NOMBRE
 * lo que va detrás de señor/señora/señorita: el nombre viajaría en [FÓRMULAS
 * QUEMADAS] al prompt de otro cliente (la clase de fallo de la v421). El banco
 * sabe el nombre exacto que puso: lo cambia por NOMBRE y nada más.
 */
export function variedadSinNombreBanco(memoriaEscrita, nombre) {
  const k = 'iaVar:ficha';
  if (!memoriaEscrita || !nombre || typeof memoriaEscrita[k] !== 'string') return memoriaEscrita;
  try {
    const v = JSON.parse(memoriaEscrita[k]);
    if (!v || typeof v !== 'object') return memoriaEscrita;
    const esc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp('(?<![\\p{L}\\p{N}])' + esc(nombre) + '(?![\\p{L}\\p{N}])', 'gu');
    // Con trato, variedadNormalizarIA ya cambió las dos primeras palabras por
    // NOMBRE («señorita NOMBRE Lourdes»): el resto del nombre también se va.
    const resto = String(nombre).trim().split(/\s+/).slice(2).join(' ');
    const rxResto = resto ? new RegExp('NOMBRE ' + esc(resto) + '(?![\\p{L}\\p{N}])', 'gu') : null;
    const quitar = x => (typeof x === 'string' ? (rxResto ? x.replace(rxResto, 'NOMBRE') : x).replace(rx, 'NOMBRE') : x);
    const limpia = { ...v, a: Array.isArray(v.a) ? v.a.map(quitar) : v.a, c: Array.isArray(v.c) ? v.c.map(quitar) : v.c };
    const nuevo = JSON.stringify(limpia);
    return nuevo === JSON.stringify(v) ? memoriaEscrita : { ...memoriaEscrita, [k]: nuevo };
  } catch (e) { return memoriaEscrita; }
}
