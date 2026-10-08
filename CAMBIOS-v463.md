# v463 · Entrar con tu contraseña desde Hoy, sin cambiar de gestor ni borrar nada

Sigue a la v462. En el Honor X8 de García falta la sesión nativa, y el único camino para abrirla era
«Cambiar de gestor». Al volver a entrar, ese camino borra la memoria de los mensajes del teléfono,
aunque entre el mismo gestor. Angel también se quedó sin sesión nativa el 7-oct (v459), así que no es
un caso raro. La especificación está en `PLAN-GALA.md` §31.

## Qué cambia para el gestor

- **En el aviso de Hoy sin sesión nativa sale el botón «Entrar con tu contraseña».** El aviso ahora
  dice: «Este teléfono no tiene la sesión nativa: Hoy no ve toda tu cartera y la app va más lenta.
  Entra con tu contraseña para abrirla; no se borra nada.»
- **El botón abre la ventana «Abrir la sesión de este teléfono»** con Correo y Contraseña.
  - Explica que solo se abre la sesión de ese teléfono: no cambias de gestor ni se borra nada.
  - Es oscura con el oro, como Hoy, y clara en Modo Sol.
- **Al tocar Entrar:**
  - si falta un dato, lo dice («Escribe tu correo.», «Escribe tu contraseña.»);
  - si entra, se cierra y sale «Listo: este teléfono ya tiene su sesión. Cierra la app y ábrela otra
    vez para que vaya más rápida.»;
  - después, Hoy espera la cartera y en cuanto llega cuenta a quién puedes contactar;
  - si no entra, la ventana se queda abierta con el porqué: contraseña incorrecta para esa cartera, sin
    conexión, demasiados intentos o, si es otra cosa, el código;
  - si Firebase no contesta en 20 segundos, lo dice y puedes volver a tocar Entrar.
- **No se toca nada más:** ni el gestor, ni la memoria de los mensajes, ni el avance del Centro de
  envío. La contraseña no se guarda.

**Para García:** con este APK ya no hace falta «Cambiar de gestor». En Hoy toca «Entrar con tu
contraseña», escribe su correo y su contraseña, y luego cierra y vuelve a abrir la app.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `SESION_DESDE_HOY` en false: el aviso de la v462, que manda a «Cambiar de gestor» y dice lo que
  cuesta, sin el botón.
- Los demás, como en la v462.

## Cómo se comprobó

- JUnit: `SesionDesdeHoyTest` (3 pruebas nuevas):
  - qué falta antes de intentar;
  - por qué falló, que nunca sale vacío;
  - el aviso con y sin el botón.
- `HoyContactoTest` (7) y `HoyGalaTest` (19) siguen en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `galaSinCartera`: el aviso con el botón debajo;
  - `galaSesionDialogo` (nueva): la ventana encima de Hoy. La prueba revisa además que el botón esté a
    la vista sin sesión nativa.
  - La primera versión de la ventana salía blanca con el oro claro encima. Por eso lleva su propio tema,
    `Theme.GalaDialogo`.
- Las demás fotos de Hoy, revisadas en la hoja de contacto: sin cambios a la vista.
- `herramientas/compilar-local.py` completo, con el código final: los 59 pasos que corre aquí (de los 65
  del CI; los otros 6 los cubre el entorno) **en verde** en 7.7 min, hasta el APK y su verificación,
  con todas las pruebas JUnit.
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `sin-webview`,
  `hoja-mensaje-bandera` y `balance-kotlin`.
- Revisado a mano en el código:
  - la caja de contraseña no usa `setSingleLine()`, que la dejaría ver escrita;
  - cada intento quita solo su propio tope de 20 s.

## Límites

- **No se ha probado en un teléfono.** Lo que no alcanzan las fotos es la respuesta real de Firebase.
  - Por dentro es lo mismo que el login hace en paralelo desde la v355: `signInWithEmailAndPassword` del
    SDK nativo.
  - Va por la llamada que contesta, `FirebaseNativeBridge.iniciarSesion`, la que usa el login nativo
    con gestor fijo.
- La ventana pide también el correo: el teléfono no lo guarda, y sin la sesión nativa no se sabe.
- El WebView se apaga hasta el siguiente arranque: por eso el aviso dice que cierres y vuelvas a abrir.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §31: la especificación; Decisiones pasa a §32, con una decisión nueva |
| `native-plugins/nucleo/java/…/SesionDesdeHoy.kt` | **Nuevo.** Los textos, qué falta y por qué falló |
| `native-plugins/nucleo/test/…/SesionDesdeHoyTest.kt` | **Nuevo** |
| `native-plugins/nucleo/java/…/HoyContacto.kt` | `avisoSinCartera(…, conBoton)`: el aviso que no manda a «Cambiar de gestor» |
| `native-plugins/nucleo/java/…/HoyGala.kt` | `Dia.avisoBoton`: el botón debajo del aviso |
| `native-plugins/hoy/java/…/SesionDialogo.kt` | **Nuevo.** La ventana: correo, contraseña, Entrar y la sesión nativa |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | El botón en el aviso; Hoy se rearma al abrir la sesión |
| `native-plugins/hoy/res/layout/hy_hoy_gala.xml` | `hygSesion`, el botón (oculto si no hace falta) |
| `native-plugins/gala/res/values/temas_gala.xml` · `values-night/temas_gala.xml` | `Theme.GalaDialogo`: la ventana oscura con oro; clara en Modo Sol |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `SESION_DESDE_HOY` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | La foto de la ventana |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `SesionDesdeHoy`, `SesionDialogo`, el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v463 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
