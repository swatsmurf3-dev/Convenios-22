# v462 · Hoy aguanta carteras grandes y avisa cuando falta la sesión nativa

Lo vio García (8-oct) con la misma cuenta en dos teléfonos: en uno Hoy decía «Hoy puedes contactar a
1049» y en el Honor X8 decía «25», y el Honor X8 se trababa mucho. La especificación está en
`PLAN-GALA.md` §30.

## Por qué pasaba

- **Los 25 del Honor X8.** Hoy por contacto cuenta con la cartera que lee la parte nativa de la app.
  Esa lectura necesita la sesión nativa. Un teléfono que entró con la contraseña desde el WebView no
  la tiene (CAMBIOS-v459), y entonces:
  - la app sigue con el WebView, que es más lento;
  - la cartera nativa nunca llega;
  - Hoy contaba solo las paradas de la ruta del banco (las 25) como si fueran toda la cartera.
- **Los 1049 del otro teléfono** sí son su cartera: ese teléfono tiene la sesión nativa. Todavía no
  hay intentos guardados, así que casi todos salen «por contactar». Eso es lo esperado.
- **Lo que trababa:**
  - con 1000+ clientes, el cálculo de a quién contactar corría en el hilo de la pantalla;
  - se repetía con cada repintado: al volver de una ficha y con cada cambio de la cartera;
  - cada zona inflaba todos sus renglones de una vez.

## Qué cambia para el gestor

- **Sin la cartera nativa, Hoy ya no inventa la cifra.** Sale el día por cobro, que sí llega, y debajo
  de la cifra, en ámbar, la causa y qué hacer:
  - sin sesión nativa: «Este teléfono no tiene la sesión nativa: Hoy no ve toda tu cartera y la app va
    más lenta. Para arreglarlo: Herramientas → Cambiar de gestor, entra con tu contraseña y vuelve a abrir
    la app. En este teléfono se borra la memoria de los mensajes.»;
  - con sesión, mientras llega la cartera: «Todavía no llega tu cartera a este teléfono. En cuanto
    llegue, Hoy cuenta a quién puedes contactar.»
  - En cuanto llega la cartera, Hoy se rearma solo.
- **Hoy ya no se traba al volver de una ficha.** La cuenta de a quién contactar se hace aparte. Mientras
  tanto se queda lo que ya veías, y se actualiza al terminar.
- **Una zona enseña 40 clientes.** Abajo sale «Ver 40 más · quedan 260» (o «Ver los 12 que quedan»).
  Al abrir otra zona o cambiar de pestaña vuelve a los primeros 40.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `HOY_EN_FONDO` en false: el cálculo vuelve al hilo de la pantalla, como en la v461.
- `ZONA_EN_PARTES` en false: cada zona con todos sus renglones de una vez, como en la v461.
- El aviso no lleva interruptor propio: el camino anterior era el error (contar solo la ruta).
  `HOY_CONTACTO` en false sigue regresando a Hoy por cobro entero.

## Cómo se comprobó

- JUnit: `HoyContactoTest.avisoSinCartera` (nueva). Distingue la causa: sin sesión dice qué hacer y
  lo que cuesta; con sesión no pide la contraseña. Las 7 pruebas de `HoyContactoTest` y las de `HoyGalaTest` en verde.
- Fotos de Paparazzi nuevas, revisadas en normal y en Modo Sol:
  - `galaSinCartera`: «Hoy te esperan 55 clientes» con el aviso en ámbar debajo;
  - `galaZonaVerMas`: con el tope en 8, cuenta 8 renglones y el botón; después de tocarlo, 16 y el
    botón; la foto enseña «Ver 8 más · quedan 23».
- Las 15 fotos de Hoy de antes, revisadas en la hoja de contacto: sin cambios a la vista.
- `herramientas/compilar-local.py` completo, con el texto final del aviso: los 59 pasos que corre aquí
  (de los 65 del CI; los otros 6 los cubre el entorno) **en verde** en 6.6 min, hasta el APK y su
  verificación, con todas las pruebas JUnit.
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `sin-webview`,
  `hoja-mensaje-bandera` y `balance-kotlin`.

## Límites

- **Arreglar un teléfono sin sesión nativa cuesta la memoria de los mensajes de ese teléfono.** El único
  camino es «Cambiar de gestor» y volver a entrar. Al volver a entrar se borran la memoria de los
  mensajes y el avance del Centro de envío, aunque entre el mismo gestor (`LoginReglas.PREFIJOS_CARTERA`).
  - Los clientes no se tocan.
  - Los intentos y las marcas desde la v455 tampoco: viven en otro almacén.
  - El aviso lo dice antes de mandarlo ahí.
  - Un botón que solo abra la sesión nativa, sin cambiar de gestor ni borrar nada, no se hizo: es otra
    función y toca el login.
- No se ha probado en un teléfono. La medida de cuánto tarda el cálculo con 1049 clientes en el Honor
  X8 la da el teléfono, no las fotos.
- **La primera vez que se abre Hoy** en cada arranque, el cálculo se hace en el momento: no hay nada
  que enseñar mientras tanto. Las siguientes ya no traban.
- Con carteras de 1000+ y sin intentos guardados, la cifra grande es casi toda la cartera. Es lo que
  dice la regla de los 3 días; esta versión no la cambia.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §30: la especificación; Decisiones pasa a §31, con una decisión nueva |
| `native-plugins/nucleo/java/…/HoyContacto.kt` | `avisoSinCartera`: el aviso según haya o no sesión nativa |
| `native-plugins/nucleo/java/…/HoyGala.kt` | `Dia.aviso`: el aviso debajo de la cifra |
| `native-plugins/nucleo/test/…/HoyContactoTest.kt` | Una prueba nueva |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | Sin cartera nativa, el día por cobro con el aviso; se rearma al llegar la cartera; el cálculo en su hilo; las zonas de 40 en 40 con «Ver más» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `HOY_EN_FONDO` y `ZONA_EN_PARTES` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las fotos nuevas; Hoy por contacto en el hilo de la pantalla para las fotos |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los interruptores y lo que cambió en Hoy |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v462 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
