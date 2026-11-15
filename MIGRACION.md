# Migración a Kotlin · plan y estado

> Objetivo: que el APK deje de depender del WebView. Kotlin pinta **y**
> decide; los mensajes se arman en el servidor. Se actualiza en cada
> versión que mueva un paso.

## Decisiones tomadas (29-sep-2026)

- **Nadie usa la versión web.** Lo que solo existe para el navegador se
  puede retirar cuando la pantalla nativa que lo reemplaza ya no lo
  necesite como almacén.
- **Los mensajes con IA se arman en el servidor**, no en Kotlin. El motor
  (`ia-nucleo*.js`, `ia-guardrail.js`) ya corre en Netlify con los mismos
  archivos; es lo que más se ajusta (casi todas las versiones lo tocan) y
  así cada ajuste sigue siendo un despliegue y no un APK para seis gestores.
- **Los importadores de Excel y del MIC se retiraron** (v415). **Agrupar
  zonas se queda.**
- **Se compila aquí antes de subir**: `herramientas/preparar-android.sh` y
  `herramientas/compilar-local.py`.
- **Sin fase de campo (v417).** El dueño decidió pasar directo a Kotlin sin
  una versión intermedia de solo espejos. El espejo sigue corriendo, pero
  como **compuerta automática**: Kotlin toma una pantalla solo si su espejo
  ya confirmó en ese arranque que da idéntico, y la devuelve a JS ante la
  primera diferencia o si no tiene datos. Cobros y compromisos (que hoy
  nadie usa) se escriben desde Kotlin solo si su cálculo coincide con el de
  JS.

- **Sin WebView desde la v419.** Se pidió cerrar de una vez los pasos 4 a 8.
  Seguro principal: el respaldo automático al WebView (hasta el siguiente
  APK) si un arranque sin él termina en crash.

## El método (el mismo que ya funcionó con Hoy en v412–v413)

1. **Espejo.** Kotlin calcula lo mismo que JS, sin usarlo, y lo compara en
   el teléfono. El resultado sale en Ajustes → Permisos.
2. **Compuerta.** Kotlin toma el control solo cuando el espejo ya confirmó
   que da idéntico en esa sesión, y lo suelta ante la primera diferencia.
3. **Interruptor.** Una constante (`ABRIR_DIRECTO`, `USAR_…`) devuelve el
   camino anterior completo sin revertir nada.
4. **Retirar el JS** cuando el espejo lleve días en campo sin diferencias.

Cada paso deja algo que se puede probar en campo antes de seguir.

## Pasos

| # | Paso | Estado |
|---|---|---|
| 0 | Quitar lo muerto | **Hecho** (v415, v416) |
| 1 | Hoy lee sus datos de Firebase nativo | **Hecho** (v412–v413 abrir; v417 repintar), con compuerta |
| 2 | Cobro rápido y compromisos escriben desde Kotlin | **Hecho** (v417 si coincide con JS; v418 el cobro rápido y los botones de la ficha y de pendientes los decide Kotlin) |
| 3 | Cartera y ficha del cliente | **Hecho** (v417 abrir; v418 filtros, búsqueda, fotos, pendientes, botones y menú del cliente; v419 «Pendientes», editar y WhatsApp de la ficha) |
| 4 | Login nativo puro | **Hecho** (v419, `LoginNativo.PURO`): Kotlin sondea las 6 carteras, fija el gestor y abre LA sesión |
| 5 | Mensajes: Kotlin → servidor → texto final | **Hecho** (v419, `MensajeNativo.DESDE_KOTLIN`): la hoja Mensaje la lleva Kotlin; el servidor arma, revisa y devuelve también la memoria |
| 6 | Nuevo y editar cliente con GPS, cámara y mapa nativos | **Hecho** (v419, `FormularioNativo.ACTIVO`): osmdroid 6.1.18, GPS con LocationManager, escaneo del alta en Kotlin |
| 7 | Ajustes, avisos locales y Centro de envío | **Hecho** (avisos v417–v418; v419 `AjustesNativos.ACTIVO` y `CentroEnvioNativo.ACTIVO`) |
| 8 | Apagar el WebView | **Hecho** (v419, `ArranqueNativo.SIN_WEBVIEW`), con respaldo automático al WebView si un arranque sin él termina en crash |

### Cómo quedó después de la v419

- **El WebView ya no carga la app** (salvo el primer arranque de la v419, un
  gestor sin sesión nativa guardada, o el respaldo tras un crash: ver
  `ArranqueNativo`). La app de la v418 sigue entera debajo para esos casos y
  para el interruptor.
- **Con el WebView encendido** cada pieza nativa toma el control y JS queda
  de testigo (espejos, su memoria, su localStorage). Ninguna pantalla lo
  espera.
- **Lo que sigue en JS, a propósito:** el motor de mensajes, en el servidor
  (`ia-*.js` en Netlify, con los mismos archivos de `www/`).
- **Qué vigila que nada vuelva a depender de JS:** `herramientas/sin-webview.mjs`
  (en el CI): cada oyente de eventos de `www/` tiene que ser de testigo o
  tener su dueño nativo demostrado en el Kotlin.
- **Con el WebView apagado no hay camino de JS al que volver:** apagar el
  interruptor de una pieza exige apagar también `SIN_WEBVIEW`.

### Lo que falta decidir

- **Retirar el JS de las pantallas** (paso 4 del método): cuando la v419
  lleve días en campo sin respaldos por crash. Hasta entonces la app de la
  v418 es el respaldo.
- **Si la app deja Capacitor** y pasa a Android puro: los plugins son clases
  de Kotlin y siguen cargando por el puente; el WebView en blanco cuesta poco.
- **`CLAUDE.md` §1 («JS calcula, Kotlin presenta»)** ya no describe la app:
  lo decide Angel.

### Paso 5 · Mensajes vía servidor

- **Hecho en la v418:** módulo puro `www/ia-entrada.js` que usan el
  teléfono y el servidor; `armar-prompt` modo `crudo`; negociación y número
  libre de la hoja al servidor con la plantilla v1 intacta; la memoria de
  mensajes en `MemoriaIA` (SharedPreferences).
- **Hecho en la v417:** `armar-prompt` devuelve el texto final (modo
  `final`: guardrail y segunda vuelta en el servidor, con corrección en una
  segunda petición si no alcanzan los 10 s) y el teléfono lo usa en la
  ficha, la negociación directa, la respuesta legal y el Centro de envío.
- **Hecho en la v419:** la hoja Mensaje (Kotlin, `MensajeNativo`) arma el
  `crudo` de los cinco tipos (cobranza, negociación, número libre,
  negociación directa y legal), lee `MemoriaIA` y el servidor devuelve la
  memoria escrita (`www/ia-salida.js`), las cifras del cliente y el
  diagnóstico; Kotlin solo los guarda.
- **Riesgo:** el tope de 10 s de Netlify (plan gratuito) con generación +
  segunda vuelta. Si no alcanza, la segunda vuelta va en otra petición.
- Se pierde el «respaldo del teléfono» cuando Netlify no contesta; con la
  llave de Gemini en Netlify, sin Netlify tampoco había mensaje.

### Paso 8 · Apagar el WebView (v419)

`ArranqueNativo` (shell/), enganchado en `MainActivity` justo después de
`super.onCreate`: cambia la carga de index.html por una página en blanco y
sigue en Kotlin (intro → `LoginNativo.alArrancar` → Hoy al tener la cartera
nativa). Las compuertas de espejo se abren sin JS; `Traza.emitir` ni intenta
avisar a JS (lo anota como `sinJs/…`). El primer `<script>` de index.html
se detiene si la página llegara a cargarse (`window.ConvauArranque`).

Va con WebView: el primer arranque de la v419 (copia a Kotlin lo de
localStorage y la memoria), un gestor con cartera pero sin sesión nativa
guardada, y el arranque siguiente a un crash sin WebView (hasta otro APK).
Permisos dice cuál fue.

## El diseño Gala (v433 en adelante)

No es un paso de la migración: es la cara nueva de las pantallas que ya son
nativas. Se lleva pantalla por pantalla, cada una con su interruptor en
`native-plugins/gala/java/.../Gala.kt` y la pantalla de antes viva debajo.
El plan, el orden y lo que hace cada versión: `PLAN-GALA.md`. v433: la barra
de abajo y Clientes. v434: Hoy (tablero, zona y ruta del banco). v435: la ficha
del cliente. v436: las listas de Mensajes y Herramientas (la pestaña Ajustes). v437:
los paneles que abren esas listas (zonas, plantillas, firma, avisos, permisos, mi
cuenta y el Centro de envío). v438: la hoja Mensaje (escribir y el mensaje listo). v439: nuevo y editar cliente. v440: el acceso y los pendientes. v441: el Modo Sol de Gala (papel, tinta y oro oscuro). v442: en Clientes, el último mensaje con palabras y WhatsApp en el renglón. v443: en Hoy, WhatsApp en vez de llamar en la zona y en cada parada de la ruta del banco. v444: al abrir WhatsApp se elige entre WhatsApp y WhatsApp Business. v445: en Clientes, «Donde ibas», las marcas de hoy (vista, escrito, WhatsApp) y las pestañas «Por escribir · Escritos hoy». v446: la hoja Mensaje sin scroll («Así va a salir» con «Cambiar», Generar y Enviar fijos abajo). v447: el Centro de envío de uno en uno (el turno arriba, mandar fijo abajo, «Faltan N»). v448: el ícono «El avance», la intro «La ronda» y «Convenios» en el acceso. v449: la intro de 4.6 s, más visual, en cada arranque. v450: la hoja Mensaje rápida (la oferta de PAX con solo el monto, recordada 7 días, y «Escribir mensaje»). v451: la hoja rápida vuelve a salir al abrir otro mensaje. v452: abrir WhatsApp ya no cuenta como escrito. v453: la hoja Mensaje paso a paso con la oferta rápida. v454: las marcas de hoy también en Hoy (zona y ruta del banco) y «Toca seguimiento» en «Escritos hoy». v455: Hoy por contacto (la ruta del banco arriba, «Ya puedes contactar» por zona, la regla de los 3 días). v456: la ficha para consultar (contacto, del banco con su fecha, lo que sabes, historial, referencias con recado, compartir arriba). v458: «Sin deuda» en turquesa hasta su próximo día de pago. v462: Hoy aguanta carteras grandes (el cálculo por contacto en su hilo, las zonas de 40 en 40) y, sin la cartera nativa, avisa en vez de contar solo la ruta. v463: en ese aviso, «Entrar con tu contraseña» abre la sesión nativa sin cambiar de gestor ni borrar la memoria de los mensajes. v465: los intentos de contacto se comparten entre los teléfonos del gestor por Firebase (`intentosContacto`, nodo nuevo con su regla; solo Kotlin). v469: en Clientes, los filtros por contacto (una fila de botones con su número: para volver a escribir, pagan hoy, escritos hoy, sin deuda, convenios) en lugar de «Estado», «Mensajes · 7 días» y las pestañas; la regla en `ClientesGala`, con JUnit. v470: la ruta del banco en el mapa de Google (vista normal, solo para Angel) y «Dónde pararme» (el área desde donde más clientes quedan a 150 m de su punto); la regla en `MapaRuta` y `PuntosDeGestion`, con JUnit. v471: «Dónde pararme» usa el punto de la casa (`domLat`/`domLng`, el de `Cliente_CreditoCU` que pone la carga de la ruta), sin el punto del banco aparte. v472: en «Dónde pararme», la marca «Párate aquí» en el punto, la tarjeta compacta y el área encuadrada en lo que se ve del mapa (antes quedaba detrás de la tarjeta). v473: «Cerca de mí», el atajo «Cerca» de Hoy con los clientes de la cartera a 1 km o menos en el mismo mapa; la regla en `Cercanos`, con JUnit. v474: en Clientes, las zonas en el mapa de Google (solo para Angel), cada una dibujada desde las casas de sus clientes: la raya entre dos zonas pasa justo entre sus clientes y el que tiene la zona equivocada sale como isla; la geometría en `ZonasPrecisas`, con JUnit. v475: «Desde aquí» en el mapa de la ruta del banco, las paradas pendientes a 150 m o menos de donde está el gestor, que se vuelven a contar al caminar; la regla en `DesdeAqui`, con JUnit. v476: los mapas (la ruta, «Dónde pararme», «Desde aquí», «Cerca de mí» y las zonas de Clientes) también para García: `garcia` en `MapaRuta.GESTORES`. v479: «Escribirle mañana», el botón de la ficha que aparta a un cliente para escribirle al día siguiente (el cuaderno de la noche), con su renglón en Hoy, su tarjeta en «Para atender» y el filtro «Escribir hoy» con «Quitar a todos los de hoy»; quién va hoy, quién se quedó de antes y quién ya está escrito, en `EscribirManana`, con JUnit. v480: los apartados salen de una vez y se quedan hasta que el gestor los quite (`EscribirManana.HASTA_QUITARLO`). v482: «Dónde pararme» con el plan del día, los lugares en orden de cercanía y «Se queda» por cliente; el orden en `PuntosDeGestion.plan`, con JUnit. v484: los gestionados del día ya no salen en el mapa de la ruta (siguen en la lista); quién sale, en `MapaRuta.enMapa`, con JUnit. v485: «Ya lo gestioné» en la tarjeta de la parada del mapa, para marcar a uno solo. v486: «Dónde pararme» calcula con los 150 m del banco (149.5 m) y dice «orilla» a los de más de 135 m del centro; el área entera (no solo el centro) probada con JUnit. v487: en la ficha, «Del banco» trae el último abono (fecha con su importe y hace cuántos días). v488: en «Dónde pararme», tocar otro lugar (su etiqueta, su área o el número de uno de sus clientes) lo vuelve «Párate aquí» sin terminar el actual; el lugar elegido y el resto del plan desde él, en `PuntosDeGestion.elegir`, y qué se tocó, en `MapaRuta.lugarTocado`, con JUnit. v489: «Mandar a la PAX», en la ficha el celular hace de teclado Bluetooth de la PAX y le escribe solo los números del número de cliente y Enter (la primera vez, vincularla desde el panel de la ficha; un paso nuevo del CI declara los permisos de Bluetooth); qué se escribe, las teclas y los textos, en `TecladoPax`, con JUnit. v490: la PAX vinculada ya se queda recordada (en `GalaEstado`; `PrefsNativas` la descartaba), el cable virtual que avisa Android ya no cuenta como conexión y la primera vez el panel dice en qué paso se quedó; el validador `claves-prefs` cuida que ninguna clave de Kotlin se pierda en `PrefsNativas`. v491: «Mandar a la PAX» borra el campo antes de escribir (el número de la búsqueda anterior se quedaba en la PAX); las teclas, en `TecladoPax.reportesMandar`, con JUnit. v492: «Mandar a la PAX» se queda conectado de una ficha a otra (`TecladoPaxSesion`, un teclado para toda la app) y el siguiente envío ya no espera la conexión; se suelta con la pantalla apagada o a los 10 minutos sin mandar (`TecladoPax.INACTIVIDAD_MS`). v493: «Mandar a la PAX» tolera una PAX que se come teclas (una Bluebird SP60 con Android 12): teclea más despacio y borra el campo con retrocesos y supr a los dos lados, sin Ctrl+A ni Fin (`Gala.PAX_LENTO`). v494: antes de borrar, un 0 regresa el foco al campo (la Bluebird lo deja en la lista de resultados y ahí los retrocesos no borraban; `Gala.PAX_FOCO`). v495: 40 supr además de los 40 retrocesos, porque al darle el foco la Bluebird deja el cursor al principio de la caja. v496: una pausa antes del primer número y otra después de él, porque con la caja vacía se perdía la tecla que le seguía al primero. v497: ya funciona; más rápido (30 ms por tecla, 30 hacia cada lado al borrar), con las pausas que lo arreglaron iguales: unos 6.5 s por envío. v498: el botón verde de WhatsApp cuenta como escrito (Angel escribe él mismo el mensaje): el renglón se apaga, entra a «Escritos hoy», descansa sus 3 días y al otro día sale el globo con el día; en la ficha, «Escrito en WhatsApp» (`Gala.WHATSAPP_ES_ESCRITO`; la regla en `Contacto`, `ClientesGala` y `FichaConsulta`, con JUnit). v499: el renglón de Clientes en tres líneas: el número de cliente completo, solo (la marca a su lado lo cortaba), y abajo la marca a la izquierda y lo del banco a la derecha («$1,250 · 23 días», con «hace 9 d» en ámbar si las cifras tienen una semana o más); en la ficha, «Del banco» dice de hace cuántos días son y avisa con una semana o más (`Gala.CIFRAS_EN_RENGLON`; la regla en `FichaConsulta.renglon` y `edadCifras`, con JUnit). v500: en Clientes, el filtro «Cifras nuevas» al final de la fila: los clientes con cifras del banco de hoy, ayer o anteayer, por zona, y en cada renglón «Datos del 8 nov · ayer» (`Gala.CIFRAS_NUEVAS`; la regla en `FichaConsulta.cifrasNuevas` y `ClientesGala.Filtro.CIFRAS_NUEVAS`, con JUnit). v501: «Mandar a la PAX» ya no pierde números después de varios clientes: cada reporte lleva su espera, las pausas son latidos que dejan pasar lo que va en camino, los números van a 50 ms y cada envío despierta la conexión, también con la PAX ya conectada (`Gala.PAX_PAUSADO`; `TecladoPax.pasosMandar`, con JUnit). v502: «Mandar a la PAX» espera 2 s después del primer número a que salga el teclado en pantalla de la PAX (aparecía a medio número y se comía los que llegaban; lo mostró el video de Angel) y 0.5 s antes del Enter (`Gala.PAX_ESPERA_TECLADO`; `TecladoPax.pasosMandarConTeclado`, con JUnit). v503: el lector de la app del banco: Conv·AU, instalada también en el Bluebird y prendida en su Accesibilidad, lee Pago sugerido, Pago requerido y los planes de campaña y lo manda por Firebase (`lecturaPax`) a la ficha del celular, debajo de la tarjeta del número, con «Leer de la PAX» (o «Mandar a la PAX»); se junta entre pantallas y en esta versión solo se ve, no se guarda en el cliente (`Gala.LECTOR_BANCO`; `LecturaPax`, con JUnit; `LectorBanco` y `LecturaPaxNube` en la carpeta nueva `lector/`; `FichaLecturaGala`). v504: «Generar resumen» en la ficha, junto a «Leer de la PAX»: copia al portapapeles el nombre, el número de cliente, los días de atraso, el sugerido, el requerido y la campaña solo si la hay; lo que acaba de leer el Bluebird manda (`Gala.RESUMEN_FICHA`; `ResumenCliente`, con JUnit). v505: el lector reconoce más formas de pantalla (la barra con 4 de 5 pasos o sin ella con las etiquetas del banco, textos juntos), lee la pantalla ya armada y en la ventana de la app que avisó, sube cuando cambia y no por tiempo, y la ficha dice por qué no llega nada: la versión del Bluebird, lo último que vio o la pantalla con cifras que no reconoció (`LecturaPax`, con JUnit; `LectorBanco`; `Gala.LECTOR_BANCO`, el mismo). v506: lo que lee el Bluebird se guarda en el cliente desde la ficha —requerido, sugerido y `pagoFecha` de hoy; los días de atraso en 0 con Atraso $0— y «Del banco» se repinta solo; el aviso «no tiene planes de pago» es «sin campaña» (`Gala.GUARDAR_LECTURA`; `LecturaPax.aGuardar` y `FichaConsulta.fechaDias`, con JUnit; `FichaLecturaGala`, `FichaHojaGala`). v507: con atraso, los días de atraso se calculan con lo del Bluebird y el día de pago, y con requerido y atraso en $0 el cliente queda «Sin deuda» hasta su día de pago (`Gala.DIAS_CALCULADOS`, `Gala.SIN_DEUDA_SOLO`; `LecturaPax.diasCalculados` y `aGuardar`, con JUnit). v508: «Mandar a la PAX» por el Bluebird: el número viaja por Firebase y el lector lo escribe completo en «Búsqueda de clientes» y le da buscar; sin respuesta, el teclado Bluetooth de respaldo (`Gala.PAX_POR_BLUEBIRD`; `PaxBluebird`, con JUnit; `LectorBanco`, `LecturaPaxNube`, `FichaPaxGala`). v509: en Clientes, los clientes con las cifras al día en oro (el renglón teñido con su barra, la joya con palomita y «ACTUALIZADO · hasta mié 18») hasta su próximo día de pago, los «Sin deuda» igual en turquesa y arriba de la lista «12 de 30 actualizados» (`Gala.ACTUALIZADOS`; `Actualizado`, con JUnit; `CarteraGalaAdapter`, `CarteraGala`, `GalaActualizado`). v514: el total de la campaña de un solo pago que lee el Bluebird llena la caja de oferta de la hoja Mensaje (la oferta recordada del cliente) y «sin planes de pago» la quita (`Gala.OFERTA_DE_LECTURA`; `LecturaPax.ofertaDeLaCampana`, con JUnit; `FichaLecturaGala.anotarCampana`). v515: los días de atraso salen de los «Pagos atrasados» del banco cuando el Bluebird leyó «Explica el problema del atraso» y, si no, la cuenta va al más cercano (no hacia arriba) (`LecturaPax.pagosDelBanco` y `diasCalculados`, con JUnit). v517: en su día de pago, el pago de hoy ya cuenta como atrasado, como lo cuenta el banco (`LecturaPax.diasCalculados`, con JUnit). v520: la app sabe sola qué clientes no tienen WhatsApp, por la agenda del teléfono y sin leer la pantalla de WhatsApp: guarda a cada cliente con teléfono en la agenda local como «Nombre (Conv·AU)», con una marca invisible, y el que WhatsApp no reconoce a los 15 minutos, con su tanda ya revisada, sale en rojo con «SIN WHATSAPP» en Clientes y en la ficha; el permiso de contactos se pide una vez en Clientes (un paso nuevo del CI lo declara) y en Ajustes, «Quitar mis clientes de la agenda» con su estado (`Gala.AGENDA_WHATSAPP`; la regla en `AgendaWhatsApp`, con JUnit; `AgendaContactos`, `GalaSinWhatsApp`).

## Lo que no se migra

- El motor de mensajes (se queda en el servidor, en JS).
- Las funciones de Netlify y el aviso por WhatsApp.
