package mx.controla.convau

import android.app.Activity
import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.util.TypedValue
import android.view.animation.PathInterpolator
import androidx.core.content.res.ResourcesCompat

/**
 * ═══════════════════════════════════════════════════════════════════
 * GALA — el diseño nuevo, pantalla por pantalla (v433)
 * ═══════════════════════════════════════════════════════════════════
 *
 * Lo aprobó Angel el 5-oct-2026 en Claude Design. El plan completo, qué
 * pantalla va en qué versión y por qué, está en PLAN-GALA.md.
 *
 * LOS INTERRUPTORES DE EMERGENCIA (CLAUDE.md §3) viven aquí, uno por
 * pantalla. En false, esa pantalla vuelve a ser la de la v432 sin revertir
 * nada: su layout y su código siguen completos y vivos debajo.
 *
 * Aquí también lo que todas las pantallas Gala comparten y no es un
 * recurso: las curvas de movimiento, las fuentes ya cargadas (con su
 * respaldo si una no carga) y el color de cada gestor.
 */
object Gala {

    /**
     * v433 · La barra de abajo vestida de Gala (píldora flotante de vidrio),
     * en TODAS las pantallas a la vez: una barra que cambia de forma al
     * cambiar de pestaña enseña a desconfiar de ella. false = la barra de
     * la v432 (ShellNav.vestirBarraGala no corre).
     */
    const val BARRA = true

    /**
     * v433 · Clientes (la pestaña que era «Cartera») en Gala: inicio con
     * recientes, mapa de joyas, «Para atender» y las listas agrupadas con
     * índice. false = la Cartera de la v432 entera (CarteraSheet sin
     * CarteraGala), mapa de relieve y renglón A–Z incluidos.
     */
    const val CLIENTES = true

    /**
     * v434 · Hoy en Gala: saludo, la cifra grande del día, la tarjeta de
     * avance, los atajos y las zonas de hoy; dentro, la zona («Por visitar
     * | Cobrados») y la ruta del banco. false = el tablero de panal de la
     * v432 entero (HoySheet sin HoyPantallaGala). PLAN-GALA.md §6.
     */
    const val HOY = true

    /**
     * v435 · La ficha del cliente en Gala: medallón, la tarjeta del número
     * con copiar, Llamar · Escribir · Cómo llegar, el cobro, datos,
     * convenio, pagos, mensajes de la semana, la nota, pendientes y fotos.
     * false = la ficha de tres pestañas de la v432 (ClienteSheet sin
     * FichaHojaGala). PLAN-GALA.md §7.
     */
    const val FICHA = true

    /**
     * v436 · Mensajes y Herramientas en Gala: las dos listas (son la misma
     * pantalla, AjustesSheet, y cambiar de pestaña la repinta en sitio: por
     * eso van juntas). Mensajes con el chip del horario y la tarjeta del
     * Centro de envío; Herramientas con la tarjeta del gestor y sus cifras.
     * La pestaña Ajustes pasa a llamarse «Herramientas». false = las listas
     * de la v432 (AjustesSheet sin AjustesGala). PLAN-GALA.md §8.
     */
    const val MENUS = true

    /**
     * v437 · Los paneles de Herramientas en Gala: TODOS los que abre una
     * fila de Mensajes o de Herramientas (zonas, plantillas, firma, avisos,
     * permisos, mi cuenta y el Centro de envío con su filtro de zonas). Son
     * la misma AjustesPanelSheet con el mismo esquema: cambia el dibujo
     * (AjustesCamposGala, aj_panel_gala.xml, Theme.ConvAU.Gala), no los
     * campos. false = los paneles de la v432 (AjustesCampos). PLAN-GALA.md §9.
     */
    const val PANELES = true

    /**
     * v438 · La hoja Mensaje en Gala: escribir (a quién, para qué, el
     * cliente, las secciones, Generar) y el mensaje listo (Enviar por
     * WhatsApp, Copiar, Guardar). La misma MensajeSheet con el mismo
     * contrato: cambia el dibujo (MensajeCamposGala, ms_mensaje_gala.xml,
     * Theme.ConvAU.Gala), no los campos. false = la hoja de la v432
     * (MensajeCampos). PLAN-GALA.md §10.
     */
    const val MENSAJE = true

    /**
     * v439 · Nuevo y editar cliente en Gala: la misma NuevoClienteSheet
     * (alta y edición) con sheet_nuevo_cliente_gala.xml (los mismos ids) y
     * lo que pinta en caliente por FormularioGala. Mismos campos, mismo
     * orden, mismo guardado. false = el formulario de la v432 (EditarClienteSheet,
     * el camino de JS, no cambia nunca). PLAN-GALA.md §11.
     */
    const val FORMULARIO = true

    /**
     * v440 · El acceso en Gala: el login nuevo (LoginSheet con
     * usarLoginNuevo) con lg_login_gala.xml (los mismos ids que lee
     * LoginAnimador) y el tema Gala. La autenticación no cambia. false = el
     * login de la v432 (lg_login.xml). El revelado del gestor no cambia.
     * PLAN-GALA.md §12.
     */
    const val ACCESO = true

    /**
     * v440 · Los pendientes en Gala: el panel de la campana y los
     * pendientes de un cliente (Compose) con la paleta y la letra Gala. Mismos
     * renglones y acciones. false = la paleta de la v432. PLAN-GALA.md §12.
     */
    const val PENDIENTES = true

    /**
     * v441 · El Modo Sol de Gala: con el Sol encendido, las pantallas Gala
     * pasan a papel, tinta y oro oscuro (values-night/colors_gala.xml para
     * los recursos, SolGala para los colores escritos en el código).
     * false = el Sol vuelve a no hacer nada, como en la v440: no se enciende
     * el modo noche de Android (modoNoche) y Gala se queda oscura.
     * PLAN-GALA.md §13.
     */
    const val SOL = true

    /**
     * v442 · En los renglones de Clientes, el último mensaje de la semana
     * con palabras (el globo y «hoy», «ayer», «jue») en vez de los siete
     * puntos, que solos no se entendían. La ficha conserva su semana con
     * los días y «Le escribiste: …». false = los siete puntos de la v433 y
     * las iniciales de los días en la cabecera de cada grupo.
     */
    const val MENSAJE_EN_TEXTO = true

    /**
     * v442 · El botón de WhatsApp a la derecha de cada renglón de Clientes:
     * abre la conversación sin pasar por la ficha (como el panel de la
     * Cartera de antes), con la misma puerta de horario y teléfono que la
     * hoja Mensaje. false = el renglón de la v433 (tocarlo abre la ficha).
     */
    const val WHATSAPP_EN_RENGLON = true

    /**
     * v443 · En Hoy, WhatsApp en vez de llamar: el botón de cada cliente de
     * la zona abre WhatsApp (GalaWhatsApp) y la ruta del banco gana el mismo
     * botón en cada parada. Para llamar, desde la ficha. false = la zona con
     * el botón de llamar de la v434 y la ruta sin botón.
     */
    const val WHATSAPP_EN_HOY = true

    /**
     * v444 · Al abrir WhatsApp, preguntar SIEMPRE con cuál: WhatsApp o
     * WhatsApp Business (el selector del sistema con el enlace whatsapp://,
     * que solo atienden las dos apps de WhatsApp: no sale el navegador). Vale
     * para los botones de los renglones, «Enviar por WhatsApp» de la hoja
     * Mensaje y el Centro de envío. false = el enlace wa.me de antes, que abre
     * la app que el teléfono tenga elegida sin preguntar.
     */
    const val ELEGIR_WHATSAPP = true

    /**
     * v498 · El botón verde de WhatsApp (renglón de Clientes, Hoy y la ruta
     * del banco) cuenta como Escrito: Angel escribe él mismo el mensaje y
     * solo está unos segundos en WhatsApp («que marque como si le mandé
     * mensaje»). El renglón se apaga, entra a «Escritos hoy», descansa sus 3
     * días y al otro día sale el globo con el día; en la ficha, «Escrito en
     * WhatsApp». false = la marca gris «WhatsApp» de la v452, que no contaba
     * como hecho (un número sin WhatsApp quedaba como escrito).
     */
    const val WHATSAPP_ES_ESCRITO = true

    /**
     * v499 · El renglón de Clientes en tres líneas: el nombre; el número de
     * cliente completo, solo (la marca a su lado lo cortaba: «a veces no se
     * ve la información completa»); y la marca a la izquierda con lo del
     * banco a la derecha, en columna: «$1,250 · 23 días» y, si las cifras
     * tienen una semana o más, «hace 9 d» en ámbar (FichaConsulta.renglon).
     * En la ficha, «Del banco» dice de hace cuántos días son y, con una
     * semana o más, avisa en ámbar. false = el renglón de 64 dp de la v498
     * (la marca junto al número) y la fecha de la ficha sin su edad.
     */
    const val CIFRAS_EN_RENGLON = true

    /**
     * v500 · «Cifras nuevas» en la fila de filtros de Clientes (PLAN-GALA
     * §49): los clientes con cifras del banco de hoy, ayer o anteayer
     * (FichaConsulta.cifrasNuevas), por zona, y en cada renglón «Datos del
     * 8 nov · ayer». false = la fila de la v499, sin el filtro.
     */
    const val CIFRAS_NUEVAS = true

    /**
     * v445 · Lo que el gestor ya hizo hoy, en Clientes: las marcas Vista,
     * Escrito y WhatsApp con su hora en cada renglón (los escritos se
     * apagan), las pestañas «Todos · Por escribir · Escritos hoy», la cuenta
     * «4 de 15 escritos» de cada grupo y la tarjeta «Donde ibas» del inicio
     * con su «Seguir en la lista». Todo sale de MarcasHoy (nucleo, JUnit).
     * false = los renglones, los filtros y el inicio de la v444.
     */
    const val MARCAS_HOY = true

    /**
     * v446 · La hoja Mensaje sin scroll: lo que se elige con chips e
     * interruptores (qué mandar, situación, presión, cifras, afinar) se
     * junta en un renglón «Así va a salir» con «Cambiar»; lo que se teclea
     * sigue a la vista. Generar queda fijo abajo; con el mensaje listo, ahí
     * mismo va «Enviar por WhatsApp», y «Otra versión» y Copiar en la
     * tarjeta. false = la hoja de la v438, con todo en el desliz.
     */
    const val MENSAJE_CORTO = true

    /**
     * v447 · El Centro de envío de uno en uno: mandando, el cliente en turno
     * con su mensaje va arriba, el botón de mandar fijo abajo desde el
     * principio y los siguientes plegados en «Faltan N» (CentroUno, nucleo,
     * con JUnit; solo reacomoda el esquema). false = el Centro de la v437.
     */
    const val CENTRO_UNO = true

    /**
     * v448 · La intro «La ronda»: el ícono «El avance» cobra vida (línea de
     * luz, los 12 pagos que caen, el cierre con destello y vibración, la
     * palomita, «CONVENIOS» y la cámara que atraviesa el anillo). v449:
     * 4.6 s, más visual (polvo de oro, espiral, chispas y temblor, giro,
     * palomita dibujada, nombre letra por letra), completa en CADA arranque;
     * tocar la salta. Guion en nucleo/IntroRonda (JUnit). false = la intro
     * «Victoria Centro».
     */
    const val INTRO_RONDA = true

    /**
     * v450 · La hoja Mensaje rápida (sobre MENSAJE_CORTO): para Cobrar a un
     * cliente, una pantalla con la oferta de PAX (solo el monto; la frase ya
     * va puesta y se recuerda 7 días por cliente, OfertaRapida en nucleo) y
     * «Escribir mensaje», que sale como la última vez. Todo lo demás (a quién,
     * para qué, situación, cifras, detalles) queda detrás de «Cambiar».
     * false = la hoja corta de la v446.
     */
    const val MENSAJE_RAPIDO = true

    /**
     * v453 · La hoja Mensaje paso a paso (sobre MENSAJE_CORTO y
     * MENSAJE_RAPIDO): 1 Para qué → 2 Cómo va → 3 La oferta (solo el monto,
     * la de MENSAJE_RAPIDO) y los detalles → 4 Listo. Una pantalla por paso,
     * la barra de pasos arriba, Siguiente / Escribir mensaje / Enviar fijo
     * abajo y Atrás un paso. false = la hoja rápida de la v450.
     */
    const val MENSAJE_PASOS = true

    /**
     * v454 · Las marcas de hoy (MARCAS_HOY) también en Hoy: en cada cliente
     * por visitar de una zona y en cada parada de la ruta del banco, una
     * línea chica «Escrito 10:42», «Vista 10:47» o «WhatsApp 10:05». Las
     * mismas marcas que en Clientes (HoyMarcas). false = Hoy de la v453.
     */
    const val MARCAS_EN_HOY = true

    /**
     * v454 · En la pestaña «Escritos hoy» de Clientes, a los 20 minutos de
     * un mensaje su renglón dice «Toca seguimiento» con el reloj y deja de
     * verse apagado (MarcasHoy.tocaSeguimiento, nucleo, JUnit). Antes de los
     * 20 minutos y después de las 21:00, «Escrito 10:42» como siempre.
     * false = la marca sola.
     */
    const val TOCA_SEGUIMIENTO = true

    /**
     * v455 · Hoy por contacto, no por cobro (HoyContacto, nucleo, JUnit):
     * la cifra grande es a cuántos puedes contactar hoy; el anillo, los
     * contactados de la ruta del banco; las zonas, «Ya puedes contactar»
     * (los que ya descansaron 3 días desde su último intento) con «Por
     * contactar» y «Revisados hoy»; al final, «Convenios de hoy» con su
     * cobro. Los intentos se guardan 30 días (Contacto, GalaEstado).
     * false = Hoy por cobro de la v454.
     */
    const val HOY_CONTACTO = true

    /**
     * v456 · La ficha para consultar (FichaConsulta, nucleo, JUnit): después
     * de los datos, «Contacto» (el último mensaje con su texto, cuántos este
     * mes y cuándo puedes volver a escribirle), «Del banco» con la fecha de
     * los datos y «Lo que sabes»; en lugar de los siete días de mensajes, el
     * historial de contacto de 30 días; las referencias para localizarlo,
     * con «Recado»; «Compartir» arriba, junto a Editar, con todo eso.
     * false = la ficha de la v455.
     */
    const val FICHA_CONSULTA = true

    /**
     * v456 · Lo que se escribe en «Detalles a saber» al mandar un mensaje se
     * guarda en el cliente (`sabes`, con su fecha) y vuelve solo a la hoja
     * Mensaje 7 días. false = se olvida al cerrar la app, como en la v455.
     */
    const val SABES = true

    /**
     * v458 · «Sin deuda» (SinDeuda, nucleo, JUnit): desde la ficha se marca
     * que el cliente no debe y dura hasta su próximo día de pago
     * (`sinDeudaHasta` en Firebase). Su renglón sale en turquesa con
     * «SIN DEUDA · hasta mié 14» (GalaSinDeuda) en Clientes y en la ruta;
     * sale de «Por escribir» y de «Ya puedes contactar». false = como la v457.
     */
    const val SIN_DEUDA = true

    /**
     * v462 · Hoy por contacto se calcula en su propio hilo (HoyPantallaGala):
     * con 1000+ clientes trababa la pantalla en cada repintado (al volver de
     * una ficha, con cada cambio de la cartera). Mientras calcula se queda lo
     * que ya se veía. false = en el hilo de la pantalla, como en la v461.
     */
    const val HOY_EN_FONDO = true

    /**
     * v462 · Una zona de Hoy enseña 40 clientes y abajo «Ver 40 más · quedan
     * N»: una zona de cientos ya no infla cientos de renglones de golpe.
     * false = todos de una vez, como en la v461.
     */
    const val ZONA_EN_PARTES = true

    /**
     * v463 · Sin sesión nativa, el aviso de Hoy lleva «Entrar con tu
     * contraseña» (SesionDialogo, SesionDesdeHoy en nucleo, JUnit): abre solo
     * la sesión nativa del gestor activo, sin cambiar de gestor ni borrar la
     * memoria de los mensajes. false = el aviso de la v462, que manda a
     * «Cambiar de gestor» y dice lo que cuesta.
     */
    const val SESION_DESDE_HOY = true

    /**
     * v465 · Los intentos de contacto (escrito, WhatsApp, vista, recado) se
     * guardan también en Firebase, en `intentosContacto` (ContactoCompartido,
     * nucleo, JUnit; IntentosCompartidos): todos los teléfonos del gestor ven
     * lo mismo en Hoy, la ficha y las marcas de hoy, y la regla de los 3 días
     * vale entre teléfonos. Necesita su regla en Firebase (REGLAS-FIREBASE.txt).
     * false = cada teléfono con lo suyo, como en la v464.
     */
    const val INTENTOS_COMPARTIDOS = true

    /**
     * v469 · Los filtros de Clientes, por contacto (ClientesGala.Filtro, nucleo,
     * JUnit): una fila de botones con su número, uno a la vez: Todos · Para
     * volver a escribir · Pagan hoy · Escritos hoy · Sin deuda · Convenios.
     * «Para atender» cambia «Vencidos» por «Para volver a escribir» y «Sin
     * mensaje» por «Pagan hoy». false = los filtros de la v467 (Estado,
     * Mensajes, la ✕ y las pestañas de hoy).
     */
    const val FILTROS_CONTACTO = true

    /**
     * v470 · El mapa de la ruta del banco (MapaRuta, nucleo, JUnit): «Lista |
     * Mapa» en la ruta, con la vista normal de Google, cada parada con su
     * número, tu ubicación y la tarjeta con WhatsApp, «Cómo llegar» y «Ficha».
     * Solo para Angel y García (MapaRuta.GESTORES, v476). false = la ruta de la v469.
     */
    const val MAPA_RUTA = true

    /**
     * v470 · «Dónde pararme» en el mapa de la ruta (PuntosDeGestion, nucleo,
     * JUnit): el área desde donde más clientes quedan a 150 m o menos de
     * su casa (v471), una tras otra al marcarlos. false = el mapa sin el botón.
     */
    const val DONDE_PARARME = true

    /**
     * v473 · «Cerca de mí» (Cercanos, nucleo, JUnit): el atajo «Cerca» en
     * Hoy abre el mapa de la ruta centrado en el gestor, con los clientes de
     * su cartera a 1 km o menos. Solo Angel y García (MapaRuta.permitido) y con
     * MAPA_RUTA encendido. false = Hoy sin el atajo, como en la v472.
     */
    const val CERCA_DE_MI = true

    /**
     * v474 · Las zonas en el mapa de Google (ZonasPrecisas, nucleo, JUnit):
     * en Clientes → Zonas → «Mapa», cada zona dibujada desde las casas de sus
     * clientes (la raya entre dos zonas pasa justo entre sus clientes; uno con
     * la zona equivocada sale como isla). Solo Angel y García (MapaRuta.permitido),
     * con la llave y los servicios de Google; si no, el mosaico. false = el
     * mosaico de la v473 para todos.
     */
    const val ZONAS_EN_MAPA = true

    /**
     * v475 · «Desde aquí» (DesdeAqui, nucleo, JUnit): en el mapa de la ruta del
     * banco, debajo de «Dónde pararme», las paradas pendientes a 150 m o menos
     * de donde está el gestor ahora, con su círculo y «Ya los gestioné»; se
     * vuelve a contar al caminar. Solo Angel y García (MapaRuta.permitido) y con
     * MAPA_RUTA encendido. false = el mapa de la v474, sin el botón.
     */
    const val DESDE_AQUI = true

    /**
     * v479 · «Escribirle mañana» (EscribirManana, nucleo, JUnit): en la ficha,
     * debajo de «Sin deuda», el botón fucsia que aparta al cliente para
     * escribirle al día siguiente (`escribirManana` en Firebase); al otro día,
     * «Para escribir hoy» en Clientes (la tarjeta de «Para atender» y el filtro
     * «Escribir hoy») y un renglón en Hoy. PLAN-GALA.md §38. false = ni el
     * botón, ni el renglón, ni la tarjeta, ni el filtro; las marcas guardadas se
     * quedan sin efecto.
     */
    const val ESCRIBIR_MANANA = true

    /**
     * v482 · «Dónde pararme» con el plan del día (PLAN-GALA §39): todos los
     * lugares a la vez, en orden de cercanía (la siguiente, la más cercana), y
     * «Se queda» en cada nombre para no marcar a todos. false = la v472: un
     * área a la vez, la siguiente la que alcanza a más, y «Ya los gestioné»
     * marca a todos.
     */
    const val PLAN_PARARME = true

    /**
     * v484 · Los gestionados del día ya no salen en el mapa de la ruta
     * (PLAN-GALA §40): ni en las paradas, ni en «Dónde pararme», ni en «Desde
     * aquí»; abajo dice cuántos son, y siguen en la lista. false = la v482:
     * tenues en «Dónde pararme» y en «Desde aquí», y con su color en las
     * paradas.
     */
    const val OCULTAR_GESTIONADOS = true

    /**
     * v485 · «Ya lo gestioné» en la tarjeta de la parada del mapa de la ruta
     * (PLAN-GALA §41): marca a ese cliente solo, con «Deshacer». false = la
     * tarjeta de la v484: «Cómo llegar» en dorado y «Ficha».
     */
    const val GESTIONAR_UNO = true

    /**
     * v486 · «Dónde pararme» con los 150 m del banco (PuntosDeGestion.RADIO_150_M,
     * PLAN-GALA §42) y «orilla» en «Ver nombres» para los que quedan a más de
     * 135 m del centro. false = la cuenta con 135 m de la v485, sin «orilla».
     */
    const val PARARME_150 = true

    /**
     * v487 · En la ficha para consultar, «Del banco» trae el último abono
     * (`fechaUltAbono` con `importeUltAbono`, PLAN-GALA §43): «Último abono:
     * $500, el mié 15 oct (hace 7 días)». false = la tarjeta de la v486.
     */
    const val ULTIMO_ABONO = true

    /**
     * v488 · En «Dónde pararme», tocar otro lugar (su etiqueta, su área o el
     * número de uno de sus clientes) lo vuelve «Párate aquí» sin terminar el
     * actual, y los demás se ordenan desde él (PuntosDeGestion.elegir,
     * PLAN-GALA §44). false = la v487: tocar los demás lugares no hace nada.
     */
    const val ELEGIR_LUGAR = true

    /**
     * v489 · «Mandar a la PAX»: en la tarjeta del número de la ficha, el
     * celular hace de teclado Bluetooth de la PAX y le escribe solo los
     * números del cliente y Enter (TecladoPax, TecladoBluetooth, FichaPaxGala;
     * PLAN-GALA §45). false = la ficha de la v488, sin el botón.
     */
    const val MANDAR_PAX = true

    /**
     * v492 · «Mandar a la PAX» se queda conectado entre un envío y otro (y
     * después de vincular la PAX): el siguiente se escribe sin esperar la
     * conexión (TecladoBluetooth, Modo.LISTA; PLAN-GALA §45). false = se
     * desconecta después de cada envío, como en la v491.
     */
    const val PAX_CONECTADA = true

    /**
     * v493 · «Mandar a la PAX» teclea más despacio y borra el campo sin Ctrl+A ni
     * Fin (retrocesos y supr a los dos lados): una PAX nueva (Bluebird SP60,
     * Android 12) se comía teclas y dejaba el número viejo, así que el Enter abría
     * ese cliente. false = el ritmo y el borrado de la v492. PLAN-GALA §45.
     */
    const val PAX_LENTO = true

    /**
     * v494 · «Mandar a la PAX» regresa el foco al campo antes de borrar (un 0, una
     * pausa y luego los retrocesos): la Bluebird SP60 deja el foco en la lista de
     * resultados después de buscar, y ahí los retrocesos no borraban; el número
     * nuevo se pegaba al viejo o el Enter abría el cliente de la lista. false = el
     * borrado de la v493. PLAN-GALA §45.
     */
    const val PAX_FOCO = true

    /**
     * v501 · «Mandar a la PAX» con pausas que dejan pasar lo que va en camino
     * (TecladoPax.pasosMandar): las pausas son un reporte vacío cada 100 ms, los
     * números van a 50 ms por reporte y cada envío empieza despertando la
     * conexión, también con la PAX ya conectada. Con la v497, después de varios
     * clientes llegaban números incompletos o solo dos. false = el ritmo de la
     * v497 (todos los reportes a 30 ms). PLAN-GALA §45.
     */
    const val PAX_PAUSADO = true

    /**
     * v502 · «Mandar a la PAX» espera a que salga el teclado de la PAX: 2 s
     * después del primer número y 0.5 s antes del Enter
     * (TecladoPax.pasosMandarConTeclado). En el video de Angel el teclado de la
     * PAX aparecía a medio número y los números de ese momento se perdían.
     * false = el envío de la v501. Va sobre PAX_PAUSADO: con ese en false,
     * tampoco aplica. PLAN-GALA §45.
     */
    const val PAX_ESPERA_TECLADO = true

    /**
     * v503 · El lector de la app del banco: Conv·AU, instalada también en el
     * Bluebird y prendida en su Accesibilidad, lee Pago sugerido, Pago requerido
     * y los planes de campaña (LectorBanco) y lo manda a la ficha del cliente en
     * el celular, debajo de la tarjeta del número, con «Leer de la PAX»
     * (FichaLecturaGala; LecturaPax, LecturaPaxNube). En la v503 solo se ve: no se
     * guarda en el cliente. false = el lector no hace nada aunque esté prendido y
     * la ficha queda como en la v502. PLAN-GALA §50.
     */
    const val LECTOR_BANCO = true

    /**
     * v504 · «Generar resumen» en la ficha, junto a «Leer de la PAX»: copia al
     * portapapeles el nombre, el número de cliente, los días de atraso, el
     * sugerido, el requerido y la campaña si la hay (ResumenCliente,
     * FichaLecturaGala). false = la ficha sin el botón, como en la v503.
     * PLAN-GALA §51.
     */
    const val RESUMEN_FICHA = true

    /**
     * v550 · «Generar resumen» con el prompt de Angel para ChatGPT: arriba su
     * prompt tal cual, un renglón en blanco, «Ficha del cliente:» y el resumen
     * de siempre (ResumenCliente.paraChatGpt). Solo en sus cuentas, angel y
     * angeldos (ResumenCliente.GESTORES_CON_PROMPT); los demás gestores copian
     * el resumen de la v504. false = el resumen de la v504 para todos.
     * PLAN-GALA §51.
     */
    const val RESUMEN_CON_PROMPT = true

    /**
     * v506 · Lo que lee el Bluebird se guarda en el cliente: el requerido, el
     * sugerido y la fecha de hoy (`pagoFecha`), y los días de atraso en 0 si el
     * banco dice Atraso $0 (LecturaPax.aGuardar, FichaLecturaGala). «Del banco» se
     * repinta solo (FichaHojaGala). false = solo se ve, como en la v505.
     * PLAN-GALA §53.
     */
    const val GUARDAR_LECTURA = true

    /**
     * v514 · El total de la campaña de un solo pago que lee el Bluebird llena solo la caja «Oferta
     * autorizada en PAX» de la hoja Mensaje de ese cliente (la oferta recordada, v450), y «sin
     * planes de pago» la quita (LecturaPax.ofertaDeLaCampana). false = la caja solo se llena a
     * mano, como en la v513.
     */
    const val OFERTA_DE_LECTURA = true

    /**
     * v549 · Con OFERTA_DE_LECTURA, la caja de la oferta solo toma una regularización de un solo pago,
     * con el mismo criterio y el mismo monto que la lista de campañas (LecturaPax.ofertaDeLaCampana,
     * CampanasZona.regularizacion): la caja dice «Hoy regulariza con…» y una liquidación ahí era una
     * cifra equivocada en el mensaje. Si solo se leyó la liquidación, la caja no se toca, salvo que
     * tenga justo esa cifra, que la dejó una versión anterior: esa se quita (LecturaPax.ofertaAQuitar).
     * PLAN-MOTOR.md §10, paso 0. false = como en la v548: el primer plan de un solo pago que se leyó,
     * sin mirar su nombre (LecturaPax.ofertaDelPrimerPlan).
     */
    const val OFERTA_SOLO_REGULARIZACION = true

    /**
     * v507 · Con atraso, los días de atraso se calculan con lo que lee el
     * Bluebird (sugerido − requerido = pago semanal; atraso ÷ pago semanal =
     * pagos atrasados) y el día de pago (LecturaPax.diasCalculados). false = como
     * en la v506: se quedan los de antes diciendo de qué fecha son. PLAN-GALA §54.
     */
    const val DIAS_CALCULADOS = true

    /**
     * v507 · Con requerido $0 y atraso $0 en el Bluebird, el cliente queda «Sin
     * deuda» hasta su próximo día de pago, como cuando lo marca el gestor al
     * revisar la PAX; si debe, la marca se quita (LecturaPax.aGuardar). false =
     * «Sin deuda» solo a mano, como en la v506. PLAN-GALA §54.
     */
    const val SIN_DEUDA_SOLO = true

    /**
     * v508 · «Mandar a la PAX» por el Bluebird: con un lector que lo sabe hacer,
     * el número viaja por Firebase y el Bluebird lo escribe completo en
     * «Búsqueda de clientes» y le da buscar (PaxBluebird, LectorBanco,
     * FichaPaxGala). Sin respuesta, el teclado Bluetooth si ya está listo.
     * false = solo el teclado Bluetooth, como en la v507. PLAN-GALA §55.
     */
    const val PAX_POR_BLUEBIRD = true

    /**
     * v533 · «Pegar en la PAX»: en cualquier app del celular, al seleccionar un texto, el menú de
     * Android (y «Compartir») trae «Pegar en la PAX» (PegarPaxActivity); el texto viaja por Firebase y
     * el lector del Bluebird lo pone en la caja que tenga el cursor en la app del banco: reemplaza lo
     * seleccionado o lo inserta en el cursor (PegarPax, LectorBanco). false = la opción sigue en el
     * menú (la declara el manifest) pero solo dice que está apagada, y el Bluebird no pega nada.
     */
    const val PEGAR_EN_PAX = true

    /**
     * v534 · «Mandar a la PAX» ya no pide tocar dos veces. Con un equipo recién despertado, Firebase
     * esperaba su turno para reconectar (hasta 30 s) y el celular se rendía a los 8. Ahora la
     * conexión se reconecta en el acto (FirebaseNativeBridge.reconectar): en el celular al tocar el
     * botón, y en el Bluebird al prenderse la pantalla (LectorBanco). Sin el teclado listo, el
     * celular sigue esperando hasta PaxBluebird.ESPERA_TOTAL_MS, y al final dice si el número no
     * salió del celular o si el Bluebird no lo tomó. false = como en la v533: nadie reconecta, a
     * los 8 s se rinde y el pedido se quita.
     */
    const val PAX_RECONECTAR = true

    /**
     * v536 · «Pegar en la PAX» a la primera, con la receta de la v534 (PAX_RECONECTAR): al tocarlo,
     * si Firebase está desconectado se reconecta ya; si a los 4 s no confirma el pedido y dice estar
     * conectado, la conexión se quedó colgada y también se reconecta; a los 8 s sin respuesta del
     * Bluebird el aviso dice «Sigo esperando…» y espera hasta PegarPax.ESPERA_TOTAL_MS; al final dice
     * si el texto no salió del celular o si el Bluebird no lo tomó (PegarPax, PegarPaxActivity).
     * false = como en la v535: nadie reconecta y a los 8 s se rinde.
     */
    const val PEGAR_RECONECTAR = true

    /**
     * v536 · Lo que lee el Bluebird se guarda aunque la ficha no esté a la vista (pantalla apagada,
     * ficha cerrada, el celular en WhatsApp). Al tocar «Leer de la PAX» o «Mandar a la PAX», el
     * celular escucha esa sesión (GuardarLectura) y guarda lo que el Bluebird suba en sus primeros
     * LecturaPax.FONDO_MS y cuadre (LecturaPax.juntarEnFondo); abrir la ficha de otro cliente lo
     * detiene. Lo de una sesión se escribe una vez por pantalla nueva: si después el gestor cambia
     * las cifras a mano, lo suyo se queda. false = como en la v535: solo con la ficha a la vista, y
     * cada repintado escribe lo que cambió.
     */
    const val GUARDAR_EN_FONDO = true

    /**
     * v536 · La tarjeta «Del banco»: lo guardado del banco se ve en la ficha, en la caja del Bluebird
     * (debajo de la tarjeta del número), también fuera de la lectura: las cifras, las demás que leyó
     * el Bluebird (atraso, moratorios, liquidar, pago semanal) y la campaña con su fecha
     * (TarjetaBanco, FichaLecturaGala). «Del banco» ya no sale más abajo: una tarjeta en lugar de dos.
     * Para eso lo leído guarda también `cifrasPax` y `campanaPax` en el cliente (LecturaPax.aGuardar),
     * que no viajan al servidor de mensajes. false = como en la v535: la caja solo durante la lectura,
     * «Del banco» abajo y sin guardar la campaña.
     */
    const val TARJETA_DEL_BANCO = true

    /**
     * v536 · La cartera se arma fuera del hilo de la pantalla (FirebaseNativeBridge). Con cada cambio
     * de `clientes/` —un cobro, un mensaje, lo que guarda el Bluebird, otro teléfono— se volvían a
     * armar los 300+ clientes tres veces (Hoy, la cruda y el resumen del espejo) más sus huellas,
     * todo en el hilo que dibuja: la pantalla se trababa mientras tanto. Ahora se arman en un hilo
     * propio (si llegan varias lecturas seguidas, solo la más nueva), y en el de la pantalla solo
     * quedan la entrega y los repintados de siempre. Las huellas y el resumen, que solo pide el
     * diagnóstico (y JS con WebView), se calculan cuando se piden. Cuánto tarda cada parte sale en
     * Ajustes → Permisos. false = como en la v535: todo en el hilo de la pantalla, en cada cambio.
     */
    const val CARTERA_EN_FONDO = true

    /**
     * v537 · Lo demás de cada cambio de `clientes/`, también fuera del hilo de la pantalla. Lo que
     * todavía se calculaba ahí: los avisos de las 8:00 y las 20:00 (AvisosNativos) recorrían la
     * cartera entera en la entrega, y Clientes, abierto, leía su JSON de grupos (300+ clientes, dos
     * veces) en el hilo que dibuja. Ahora los avisos se deciden en su hilo (si llegan varias
     * lecturas seguidas, solo la más nueva) y Clientes lee los grupos en el hilo de su repintado: a
     * la pantalla solo llega lo ya leído. Hoy, los compromisos, los pendientes, la agenda y el Centro
     * de envío ya calculaban en su hilo. Cuánto tarda cada parte sale en Ajustes → Permisos, junto a
     * la lectura de clientes. false = como en la v536.
     */
    const val CAMBIOS_EN_FONDO = true

    /**
     * v537 · La batería sin restricciones (GalaBateria, BateriaApp). Con restricciones, Android puede
     * cerrar la app en segundo plano y al volver arranca de cero. La app la pide UNA vez, sola, al
     * abrir Hoy (el diálogo de Android, un toque), y en Ajustes, debajo de Permisos, la fila «Batería
     * sin restricciones» dice cómo está y, si sigue restringida, trae «Quitar restricción». false =
     * como en la v536: ni la petición ni la fila (el permiso del manifest no hace nada solo).
     */
    const val PEDIR_BATERIA = true

    /**
     * v538 · El Bluebird graba la app del banco para entenderla (GrabadoraPax, GrabadoraBluebird,
     * GrabadoPaxNube): cada pantalla con todos sus datos tal cual, las ventanas y lo que hace el
     * gestor (toques, lo que escribe, lo que elige y lo que desliza), con la hora. Nunca lo escrito
     * en contraseñas o NIP; de una tarjeta, solo los últimos 4. Solo lee: no toca la app del banco.
     * Va comprimido a `registroPax` (su propia regla en Firebase), se queda 30 días y nunca sale al
     * servidor de mensajes. En el celular, Ajustes → «Lo que grabó el Bluebird» con «Compartir».
     * false = como en la v537: el lector no pide los avisos de toques ni graba, y no hay fila.
     */
    const val GRABAR_PAX = true

    /**
     * v540 · «Compartir» deja una copia de los archivos en Descargas › Convenios (Android 10 en
     * adelante, sin pedir permiso) y comparte esa copia: cualquier app la abre y un explorador de
     * archivos encuentra dónde quedó. Cada «Compartir» reemplaza la copia anterior. Un aviso sobre
     * el menú dice dónde quedó. false = como en la v539: se comparte desde la caché de la app y no
     * queda copia (el tipo del archivo corregido en el menú se queda igual).
     */
    const val COPIA_DESCARGAS = true

    /**
     * v535 · La app se actualiza sola (ActualizarApp, Actualizacion). Al abrir Hoy (y al volver,
     * como mucho cada 30 min) pregunta a app-version de Firebase por el último APK; si es más
     * nuevo, lo baja, comprueba su huella y Hoy enseña «Versión nueva v535 lista · Actualizar».
     * Al tocarlo, el instalador de Android lo pone encima. Sin notificaciones. false = como en la
     * v534: la app no pregunta ni baja nada y Hoy no enseña el renglón.
     */
    const val ACTUALIZAR = true

    /**
     * v540 · Abrir la app otra vez pregunta si hay versión nueva en ese momento (Angel: «que revise
     * cada que reinicio la app»). En el Bluebird el lector del banco mantiene vivo el proceso: cerrar
     * la app y abrirla no ponía en cero el reloj de los 30 min, y la versión nueva tardaba en salir.
     * Al volver del fondo sigue el tope de 30 min. false = como en la v539: siempre los 30 min.
     */
    const val REVISAR_AL_ABRIR = true

    /**
     * v509 · Los clientes con las cifras al día en oro: el renglón teñido con su
     * barra a la izquierda, la joya con palomita y «ACTUALIZADO · hasta mié 18»,
     * hasta su próximo día de pago (Actualizado); los «Sin deuda», igual en
     * turquesa; y arriba de la lista, «12 de 30 actualizados» (CarteraGala,
     * CarteraGalaAdapter, GalaActualizado). false = como en la v508: las
     * iniciales de siempre y «Sin deuda» con su contorno. PLAN-GALA §56.
     */
    const val ACTUALIZADOS = true

    /**
     * v520 · Quién no tiene WhatsApp, por la agenda del teléfono (AgendaWhatsApp,
     * AgendaContactos), sin leer la pantalla de WhatsApp: cada cliente con
     * teléfono se guarda en la agenda local como «Nombre (Conv·AU)» (con una
     * marca invisible), y el que WhatsApp no reconoce sale en rojo con «SIN
     * WHATSAPP» en Clientes y en la ficha (GalaSinWhatsApp), por encima del oro y
     * del turquesa. El permiso de contactos se pide una vez, en Clientes; en
     * Ajustes, «Quitar mis clientes de la agenda» con su estado. false = la app
     * nunca toca la agenda ni pide el permiso, y no sale ninguna marca, como en
     * la v519.
     */
    const val AGENDA_WHATSAPP = true

    /**
     * v523 · El lector de los chats con tus clientes (LectorWhatsApp, otro servicio de
     * accesibilidad que se prende a mano en el celular): el botón de WhatsApp de un
     * cliente (GalaWhatsApp, la hoja Mensaje al enviar) deja anotado su chat por 10
     * minutos (LectorWhatsAppEstado) y el lector lee lo que está en la pantalla de ese
     * chat, sin tocar nada; de otro chat no guarda nada. Paso 1: lo leído solo se ve en
     * la ficha («Lo que leyó en WhatsApp (prueba)», FichaWhatsAppGala, con «Copiar lo
     * leído»); no va a Firebase ni a la IA. false = el lector no hace nada aunque esté
     * prendido y la ficha queda como en la v522. PLAN-GALA §57.
     */
    const val LECTOR_WHATSAPP = true

    /**
     * v541 · El lector de WhatsApp también graba el chat del cliente para analizarlo (GrabadoraWhatsApp,
     * GrabadoraWhatsAppCelular, GrabadoWhatsApp): como la grabación del Bluebird, cada pantalla con sus
     * datos tal cual y lo que hace el gestor (lo que escribe o pega, lo que toca), pero solo del chat que
     * la app abrió con el botón de WhatsApp de un cliente (10 minutos), en WhatsApp o en Business, y
     * solo mientras el título es el de ese cliente. Se guarda en el celular (no en Firebase) 30 días;
     * Ajustes → «Chats grabados de WhatsApp» con «Compartir». Nunca va al servidor de mensajes.
     * Necesita LECTOR_WHATSAPP. false = como en la v540: el lector no pide toques ni texto, no graba
     * y no hay fila. PLAN-GALA §66.
     */
    const val GRABAR_WHATSAPP = true

    /**
     * v542 · La lista de campañas de la zona (CampanasZona, CampanasGala): en la lista de una zona,
     * el botón «Campañas» abre una hoja con los clientes que deben, en grupos (abajo de su requerido,
     * con campaña, sin campaña y sin revisar hoy), con lo que leyó el Bluebird hoy al abrir sus planes
     * con «Mandar a la PAX». Solo con el lector del Bluebird (PaxBluebird.hayLector). Y el Bluebird lee
     * «Pago de otra cantidad» con «Planes de pago 0 disponibles» como «sin campaña» (LecturaPax).
     * false = como en la v541: sin el botón, y el Bluebird no reconoce esa pantalla. PLAN-GALA §67.
     */
    const val LISTA_CAMPANAS = true

    /**
     * v543 · El Bluebird revisa las campañas solo (RevisionCampanas, RecorridoPax): en la hoja
     * «Campañas», «Revisar los 18 que faltan» manda al Bluebird un cliente a la vez (uno cada 30 s como
     * mínimo); el lector lo busca por su número en la PAX, toca el resultado con su C.U. y abre Pago
     * sugerido, Pago requerido, Pago de otra cantidad, los planes y la oferta, lee cada pantalla y
     * regresa a «Búsqueda de clientes» con el «atrás» de Android. Solo toca lo de su lista
     * (RecorridoPax.permitido): nunca cobra, formaliza ni escribe cantidades o la contraseña. Lo leído
     * se guarda en el cliente como siempre (GuardarLectura); lo que no cabe, en el celular ese día
     * (GalaEstado), para «No se pudo revisar». Mientras revisa, la ficha no empieza otra lectura.
     * Necesita el lector v556 en el Bluebird (RecorridoPax.DESDE_VERSION; v544: toca los botones de la
     * PAX que Android da «editables» y no busca un número sin guiones; v545: reintenta ahí mismo el aviso
     * «no puedes recibir abonos»; v546: sigue por «Pago Comprometido» y los avisos de cobertura, de rango
     * y de plazos; v552: toca «Planes de pago 0 disponibles» y, con «Atraso $0», no abre los planes; v553:
     * no se traba en «Planes de pago» con la lista vacía; v556: no se detiene en los avisos de la PAX que
     * no conoce, como «saldos inconsistentes») y
     * LISTA_CAMPANAS. v545: el siguiente cliente sale en cuanto contesta el anterior
     * (RevisionCampanas.MIN_POR_CLIENTE_MS). v552: con «no pertenece a tu portafolio», el celular lo borra
     * de la cartera (RevisionCampanas.BORRAR_NO_PORTAFOLIO).
     * false = la hoja del paso 1, sin «Revisar»; el Bluebird contesta «La revisión está apagada en este
     * APK» y no toca nada. PLAN-GALA §67.
     */
    const val REVISAR_CAMPANAS = true

    /**
     * v547 · «Campañas» también en «Todos los clientes» (Angel, 4-dic: «que las campañas también pueda
     * checarlas en general de todos y no solo de una zona»): el mismo botón abre la hoja con los que deben
     * de toda la cartera, de cualquier zona (CampanasZona.TODOS), con los mismos grupos, y «Revisar los N
     * que faltan» le manda al Bluebird a todos los que faltan, vencidos primero y de la A a la Z. Lo que
     * contestó el Bluebird es por cliente: sale igual en la hoja de todos y en la de su zona. Necesita
     * LISTA_CAMPANAS (y REVISAR_CAMPANAS para la vuelta). false = solo en la lista de una zona, como la
     * v546. PLAN-GALA §67.
     */
    const val CAMPANAS_TODOS = true

    /**
     * v551 · El % de su campaña en el renglón de la lista de una zona (Angel, 7-dic: «también cuando los revise
     * por zona, debajo diga cuánto % de descuento es que tienen» y «la lista normal de la zona»): una línea en
     * oro debajo de las demás, «Campaña: 57 % abajo de su sugerido», con la misma cuenta que la hoja «Campañas»
     * (CampanasZona.enLista: la regularización de un solo pago que leyó el Bluebird hoy, contra su sugerido de
     * hoy). Sin un % que decir, el renglón queda como estaba. Si no cabe, «Campaña: 57 % abajo». Solo en la
     * lista de una zona (CampanasZona.conPorcentaje) y, como lo del banco, sin «Sin deuda» vigente ni
     * liquidados. false = el renglón de la v550. PLAN-GALA §67.
     */
    const val CAMPANA_EN_LISTA = true

    /**
     * v555 · Quién abona con gestor (Angel, 12-dic: «necesito identificar eso, los clientes que más abonan a
     * gestores o a mí, ya que eso para mí es lo potencial» y «ubicarlos con facilidad al recorrer los
     * clientes»). Con el dato que escribe la carga del banco (`abonosGestor`, AbonosGestor):
     *  · la insignia «$» en la joya, en todas las listas: salvia sólida (te abona seguido), aro salvia (te
     *    abonó una vez) o secundario sólida (abona seguido con otros gestores);
     *  · en la lista de una zona y las que van por zona, el renglón nuevo: el pago requerido arriba en
     *    serif, los días de atraso debajo y, a la derecha de la tercera línea, «Te abonó 2 de 5 veces»,
     *    «Abonó 5 veces con gestor», «Abonó $300 hace 9 días» o «Cifras de hace 8 días»;
     *  · el filtro «Abonan con gestor», junto a «Todos».
     * Sin el dato, ni insignia ni nivel (el filtro sale en 0); el renglón nuevo sí. El renglón nuevo necesita
     * CIFRAS_EN_RENGLON (la tercera línea). false = el renglón, la joya y la fila de filtros de la v554, tal
     * cual. PLAN-GALA §68.
     */
    const val ABONOS_EN_LISTA = true

    /**
     * v558 · «Ocultar datos sensibles» en Ajustes (Angel: «una opción a activar/desactivar para que oculte
     * completamente datos sensibles de los clientes, es decir su requerido, sugerido etc que solo quede su
     * nombre, número de teléfono, número de cliente y dirección»). Es de la app de Ubaldo: en Convenios se
     * queda en false y no hay ni la fila en Ajustes; marcas/ubaldo/marca.json lo pone en true al vestirla.
     * Qué sale y qué no, Privado (nucleo, JUnit); si el gestor la encendió, GalaEstado.privado(ctx).
     */
    const val PRIVACIDAD = false

    // ── MOVIMIENTO (las curvas de Material 3, las del lienzo) ─────────

    /** Lo que entra: «emphasized decelerate». */
    fun curvaEntrada() = PathInterpolator(0.05f, 0.7f, 0.1f, 1f)

    /** Lo que sale: «emphasized accelerate». */
    fun curvaSalida() = PathInterpolator(0.3f, 0f, 0.8f, 0.15f)

    /** Lo que responde a un toque: «standard». */
    fun curvaToque() = PathInterpolator(0.2f, 0f, 0f, 1f)

    /**
     * Lo que LLEGA (una burbuja, un botón que aparece): se pasa un poco y
     * vuelve. Solo ahí: en todo lo demás el rebote distrae.
     */
    fun curvaResorte() = PathInterpolator(0.34f, 1.56f, 0.64f, 1f)

    // ── MEDIDAS ───────────────────────────────────────────────────────

    fun dp(ctx: Context, v: Float): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, ctx.resources.displayMetrics).toInt()

    fun dpF(ctx: Context, v: Float): Float =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, ctx.resources.displayMetrics)

    fun sp(ctx: Context, v: Float): Float =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, ctx.resources.displayMetrics)

    // ── LETRA ─────────────────────────────────────────────────────────

    /**
     * Una fuente de res/font, o la del sistema si no carga. Nunca lanza:
     * una fuente que no carga deja la pantalla con otra letra, no la
     * tumba. Se guarda la primera vez que se pide.
     */
    private val fuentes = HashMap<Int, Typeface>()

    fun fuente(ctx: Context, id: Int, respaldo: Typeface = Typeface.DEFAULT): Typeface {
        fuentes[id]?.let { return it }
        val t = try {
            ResourcesCompat.getFont(ctx, id)
        } catch (err: Throwable) {
            Traza.anota("Gala.fuente", err)
            null
        } ?: respaldo
        fuentes[id] = t
        return t
    }

    fun serif(ctx: Context) = fuente(ctx, R.font.gala_serif, Typeface.SERIF)
    fun serifItalica(ctx: Context) = fuente(ctx, R.font.gala_serif_italica, Typeface.create(Typeface.SERIF, Typeface.ITALIC))
    fun sans(ctx: Context) = fuente(ctx, R.font.gala_sans)
    fun sansMedia(ctx: Context) = fuente(ctx, R.font.gala_sans_media)
    fun sansSemi(ctx: Context) = fuente(ctx, R.font.gala_sans_semi, Typeface.DEFAULT_BOLD)
    fun sansNegrita(ctx: Context) = fuente(ctx, R.font.gala_sans_negrita, Typeface.DEFAULT_BOLD)
    fun mono(ctx: Context) = fuente(ctx, R.font.gala_mono_media, Typeface.MONOSPACE)

    // ── COLOR ─────────────────────────────────────────────────────────

    /**
     * El modo noche de Android que pide el Modo Sol (el Sol ES el modo
     * noche, ver tema/values-night/colors_convau.xml). Lo usan los tres
     * sitios que lo aplican (ArranqueNativo, AjustesNativos, ShellPlugin):
     * con SOL apagado el Sol no enciende nada.
     */
    fun modoNoche(solEncendido: Boolean): Int =
        if (solEncendido && SOL) androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_YES
        else androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_NO

    /** ¿Esta pantalla se está pintando con el Sol? (la configuración de SU contexto). */
    fun esSol(ctx: Context): Boolean =
        SOL && (ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    /**
     * Un color ESCRITO EN EL CÓDIGO, en su versión Sol si toca (SolGala).
     * Solo para literales: un color que salió de un recurso ya viene en
     * su versión, y pasarlo otra vez lo estropea (SolGala no es
     * idempotente). herramientas/sol-gala.py lo vigila.
     */
    fun tono(ctx: Context, argb: Int): Int = if (esSol(ctx)) SolGala.tono(argb) else argb

    /** Un color escrito en el código como Long (0xFF…), en su versión Sol si toca. */
    fun tono(ctx: Context, argb: Long): Int = tono(ctx, argb.toInt())

    /**
     * Los íconos de la barra de estado y de la de navegación: oscuros sobre
     * el papel del Sol, claros sobre el fondo de siempre. Quien pinta las
     * barras del sistema del color del fondo llama esto después.
     */
    fun barrasDelSistema(act: Activity) {
        try {
            val claro = esSol(act)
            val c = androidx.core.view.WindowInsetsControllerCompat(act.window, act.window.decorView)
            c.isAppearanceLightStatusBars = claro
            c.isAppearanceLightNavigationBars = claro
            // Antes de la API 26 los íconos de navegación no se oscurecen:
            // con el Sol la barra va en tinta, como en el tema (values-night).
            if (claro && android.os.Build.VERSION.SDK_INT < 26) {
                act.window.navigationBarColor = androidx.core.content.ContextCompat.getColor(act, R.color.gala_tinta)
            }
        } catch (err: Throwable) {
            Traza.anota("Gala.barrasDelSistema", err)
        }
    }

    /** El mismo color con otra opacidad (0–255). */
    fun conAlfa(color: Int, alfa: Int): Int =
        Color.argb(alfa.coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))

    /**
     * El color de cada gestor: el punto junto a «Cartera de …». Es solo
     * una señal de en qué cartera estás (Angel índigo, García ciruela,
     * Romero óxido, CLAUDE.md §0) y siempre va junto al nombre. Un gestor
     * que no está aquí sale en oro: nunca falta el punto.
     */
    fun colorGestor(ctx: Context, id: String): Int = when (id) {
        "angel", "angeldos" -> tono(ctx, 0xFF9AA5FF)
        "garcia" -> tono(ctx, 0xFFD49BD1)
        "romero" -> tono(ctx, 0xFFE0A27E)
        else -> tono(ctx, 0xFFD9C08A)
    }
}
