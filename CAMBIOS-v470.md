# v470 · El mapa de la ruta del banco y «Dónde pararme»

Angel pidió el mapa de Google con la vista normal («esa vista es perfecta»), por ahora en la ruta del
banco y solo para él, sin trazar recorrido. Y que le dijera dónde pararse: «para que nuestra gestión
cuente debemos estar a 150 mts o menos del punto del cliente […] me calcule la mejor posición donde pueda
gestionar a la mayor cantidad posible de clientes, una vez que los gestione, me marque otro punto». Dijo:
«Si hazlo y cuando acabes haz merge». La especificación está en `PLAN-GALA.md` §34.

## Qué cambia para el gestor

Todo esto sale **solo en tus cuentas** (Angel y Angel Pruebas). Los demás gestores ven la ruta como en
la v469.

### El mapa de la ruta

- En Hoy → Ruta del banco, arriba a la derecha: **«Lista | Mapa»**. Recuerda la última que usaste.
- La vista normal de Google, con cada parada como un punto con su número de la ruta.
  - Las que ya tienen marca de hoy (escrito, WhatsApp, vista) se ven tenues.
  - Las de «Sin deuda» llevan el aro turquesa, como en la lista.
- **Tu ubicación** (el punto azul) y un botón para centrar el mapa en ti. La primera vez que abres el
  mapa te pide el permiso de ubicación; si lo niegas, el mapa sigue y dice que no puede mostrar dónde
  estás.
- Al abrir, el mapa se acomoda para que quepan todas las paradas.
- **Al tocar una parada**, abajo sale su tarjeta: el mismo renglón de la lista (número, nombre, colonia,
  días, cifra, marca de hoy y WhatsApp) con **«Cómo llegar»**, que abre Google Maps con el camino hasta
  la casa, y **«Ficha»**. Tocar el mapa o «atrás» la cierra.
- **«N paradas sin ubicación»**, abajo: las que no tienen punto. Al tocarlo pasas a la lista.
- No traza recorrido, no cambia el orden de las paradas y no navega dentro de la app.

### «Dónde pararme»

- Un botón en el mapa. Te marca **el área desde donde más clientes pendientes de la ruta quedan a 150 m o
  menos** del punto del banco, con su número en el centro.
- Se calcula con **135 m**: el GPS del teléfono se va 10 o 15 m y así no te quedas fuera por poco.
- La tarjeta dice «5 clientes», «Desde cualquier lugar del área quedas a 150 m o menos de los 5.» y
  quiénes son: número de parada, nombre y a cuántos metros del centro del área («a 72 m»).
  - **«Cómo llegar»** te lleva al centro del área.
  - **«Ya los gestioné»** los quita de la cuenta y te marca la siguiente área. Abajo queda «5
    gestionados · Deshacer» unos segundos, por si fue un toque de más.
- Si dos áreas empatan, primero la más cercana a ti; sin tu ubicación, la que deja más margen.
- Al final quedan los sueltos (ninguno a menos de 270 m de otro), cada uno en su punto. Cuando ya no
  falta nadie: «Ya no quedan clientes por alcanzar en la ruta.»
- Los que no tienen el punto del banco no entran en la cuenta, y la tarjeta dice cuántos son.
- Lo que marcas como gestionado vale solo ese día y solo para «Dónde pararme»: no cambia Hoy, la ficha
  ni la regla de los 3 días.
- **«Ver paradas»** te regresa a las paradas.

### Lo que dicen tus archivos del banco (solo conteos)

- El banco mide la distancia **en línea recta, en metros**, entre donde registras la gestión y el punto
  del cliente: en el MIC, su distancia coincide con esta cuenta en 166 de 166 gestiones.
- De esas 166, **63 quedaron a más de 150 m**.
- El punto del cliente es el domicilio de `MultiDomicilios`: coincide en 155 de 155; si tiene varios, es
  el de `fiScore` más alto, 70 de 70. El de `Cliente_CreditoCU` difiere en 26 de 156.
  - **Corregido en la v471:** el `fiScore` viene en 0 en todos los domicilios; con varios, el banco toma
    el más cercano a la gestión. Ver `CAMBIOS-v471.md`.

## Lo que falta para que salgan los puntos

> **v471:** ya no falta nada: «Dónde pararme» usa el punto de la casa (`domLat`/`domLng`), el que ya
> carga la ruta. Ver `CAMBIOS-v471.md`.

- **El punto del banco lo carga tu otra sesión con la ruta**, en `latBanco`/`lngBanco`. La app no lo
  escribe y no toca tu `domLat`/`domLng`.
  - Ya le mandé el primer mensaje, pero la corrección (el campo aparte y el `fiScore`) la bloqueó el
    sistema de permisos: pégasela tú. Es el mensaje que te dejé al pedirte el OK de esta versión.
  - Mientras no esté, en el mapa salen solo los clientes con `domLat`/`domLng`, y «Dónde pararme» dice
    cuántos no tienen el punto del banco.
- **La llave** viene del secreto `MAPS_API_KEY` de GitHub, que ya pusiste. El log del CI dice «llave del
  mapa: puesta en el manifest» o «no llegó». Sin llave, en lugar del mapa sale «Falta la llave del mapa
  (MAPS_API_KEY en GitHub).»

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MAPA_RUTA` en false: la ruta de la v469, sin «Lista | Mapa».
- `DONDE_PARARME` en false: el mapa sin el botón.
- Los demás, como en la v469.

## Cómo se comprobó

- JUnit:
  - `MapaRutaTest`, 5 pruebas: quién lo ve; qué punto vale (texto, 0, NaN, fuera de Tamaulipas); el de la
    casa y el del banco; el enlace de «Cómo llegar»; los textos, ninguno vacío.
  - `PuntosDeGestionTest`, 7 pruebas: la distancia; vacío y uno; dos a 250 m (una área) y a 300 m (dos);
    un grupo de 5 y uno suelto, en ese orden al ir marcando; el empate con y sin tu ubicación; en fila y
    dos en la misma casa; y contra una búsqueda a lo bruto en una cuadrícula de 5 m en 12 rutas al azar:
    ningún lugar alcanza a más que el área elegida, y el área deja a cada cliente a 135 m o menos.
- Fotos de Paparazzi nuevas, revisadas en normal y en Modo Sol (Paparazzi no dibuja Google Maps: el
  mapa sale de un solo tono):
  - `galaRutaMapa`: la tarjeta de la parada 3 con «Cómo llegar» y «Ficha», y «2 paradas sin ubicación»;
  - `galaRutaDondePararme`: «5 clientes» con su distancia al centro y «2 clientes sin el punto del banco»;
  - `galaRutaDondeSiguiente`: después de «Ya los gestioné», «3 clientes» y «5 gestionados · Deshacer».
- `galaRuta`, `galaRutaMarcas` y `galaRutaSinDeuda`: la lista, ahora con «Lista | Mapa».
- `herramientas/compilar-local.py` completo: los 64 pasos que corre aquí (de los 70 del CI; los otros 6
  los cubre el entorno) **en verde** en 7.8 min, hasta el APK y su verificación, con las 527 pruebas
  JUnit (41 clases). El APK trae el `MapView` de Google y `HoyRutaMapa`. Sin secretos aquí, el paso de la
  llave dice «no llegó», como debe.
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `sin-webview`,
  `hoja-mensaje-bandera`, `pasos-del-ci` y `balance-kotlin`.

## Límites

- **No se ha probado en un teléfono ni con tu llave:** aquí no hay ni una ni otra. Lo primero es abrir
  Ruta del banco → Mapa.
  - Si dice «Falta la llave del mapa», el secreto no llegó a la compilación.
  - Si el mapa sale gris con el logo de Google, la llave no está habilitada para «Maps SDK for Android»
    o su restricción no coincide: paquete `mx.controla.convau` y SHA-1
    `D3:D0:90:D3:E1:38:CE:08:04:F8:B5:60:C7:79:83:63:68:62:89:D5`. Eso se revisa en Google Cloud.
- **Los puntos dependen de la carga de la ruta** (`latBanco`/`lngBanco`). Si el banco cambia un domicilio,
  se actualiza con la siguiente carga.
- **El GPS del teléfono puede irse más de 15 m** en calles cerradas o con árboles: si el banco no te
  cuenta una gestión, acércate un poco más al centro del área.
- **Solo para Angel**: abrirlo a otro gestor es agregar su cuenta a `MapaRuta.GESTORES`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §34: la especificación (subida antes, para revisarla); las decisiones pasan a §35, con tres nuevas |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | **Nuevo.** Quién lo ve, qué punto vale, el de la casa y el del banco, «Cómo llegar», los textos |
| `native-plugins/nucleo/java/…/PuntosDeGestion.kt` | **Nuevo.** «Dónde pararme»: la mejor área con 135 m y la distancia del banco |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` · `PuntosDeGestionTest.kt` | **Nuevos** |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | **Nuevo.** El mapa, los marcadores, las dos tarjetas, la ubicación y «Deshacer» |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | «Lista \| Mapa», el renglón de la parada aparte (lo usa también la tarjeta), el ciclo de vida del mapa |
| `native-plugins/hoy/java/…/HoySheet.kt` | onStart, onStop y onLowMemory llegan al mapa |
| `native-plugins/hoy/res/layout/hy_hoy_gala.xml` | El selector en la lista y la capa del mapa (`hygRutaMapa`) |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `MAPA_RUTA` y `DONDE_PARARME` |
| `native-plugins/gala/java/…/GalaEstado.kt` | La vista elegida y los gestionados del día |
| `native-plugins/gala/res/drawable/gala_ic_yo.xml` | **Nuevo.** El ícono de «centrarme» |
| `.github/workflows/build-apk.yml` | Dos pasos: Google Maps 19.2.0 y la llave en el manifest (sin imprimirla) |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las tres fotos nuevas y cómo abre la ruta |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El mapa, los campos `latBanco`/`lngBanco`, la regla y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v470 |

Esta versión **necesita APK nuevo** (es Kotlin y una librería nueva): llega con el merge a `main`.
