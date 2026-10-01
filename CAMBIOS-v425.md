# v425 · Volver por el ícono ya no cierra la app

Arreglo sobre la v424. Angel lo reportó en campo: «al minimizar la
aplicación y volverla abrir, se minimiza automáticamente, debo cerrarla por
completo para volver a abrirla».

## Qué cambia para el gestor

| Antes (v419 a v424) | Ahora |
|---|---|
| Inicio y luego el ícono: la app se cerraba sola | Vuelve a Hoy, sin intro |
| Después de eso, cada vez que la abría se volvía a cerrar a media intro, hasta matarla desde Recientes | Abre normal: intro, sesión y Hoy |
| Tocar el aviso de las 8:00/20:00 o un aviso de compromiso con la app minimizada la cerraba (y el panel del compromiso no salía) | Vuelve a Hoy y, con el aviso de compromiso, el panel sale encima |
| Un atajo largo del ícono (Nuevo cliente, Clientes) con la app viva también la cerraba a media intro | Intro → Hoy → el destino del atajo |
| Cerrar sesión o cambiar de gestor y salir mientras decía «Cargando tu cartera…» la cerraba al volver | Se queda esperando y abre Hoy cuando llega la cartera |

Lo que no cambia:
- **«Atrás» desde Hoy sigue cerrando la app**, como cualquier app al salir de su primera pantalla.
- **Desde Recientes se vuelve a la pantalla exacta** (Cartera con su filtro, Mensaje con su borrador). Por el ícono o por un aviso se vuelve a **Hoy**: Android ya cerró la pantalla de encima antes de que la app se entere (ver «Por qué pasaba»).

## Por qué pasaba

Eran dos fallos encadenados en `ArranqueNativo.kt`. Los dos vienen de la v419, la primera que arranca sin WebView.

1. **`MainActivity` es `singleTask`.** Así viene en la plantilla de Capacitor 6.2 y el workflow no lo cambia. Hoy, Cartera, Mensaje y Ajustes son pantallas aparte en la misma tarea, encima de ella. Con la app viva, el ícono, un aviso o un enlace `convau://` hacen que **Android cierre todo lo que hay encima de `MainActivity`** y le entregue el intent (`onNewIntent`). Sin WebView, `MainActivity` es solo el fondo. La app la encontraba sola, con sesión, y lo tomaba por «salió de Hoy con atrás»: `finish()`. Las dos secuencias son idénticas salvo por ese `onNewIntent`, y nadie lo miraba.
2. **El estado del arranque sobrevivía a `MainActivity`.** El proceso sigue vivo después del `finish()`. La `MainActivity` que nacía después heredaba `dentro` y `hoyAbierta` de la anterior, así que a los 350 ms, en plena intro, volvía a cumplir la regla de salida y se cerraba otra vez. Por eso solo se arreglaba matando la app.

## El arreglo

- Cuando llega un intent, `alNuevoIntent` lo marca (`llegoIntent`). El `onResume` de `MainActivity` lee y borra esa marca antes de cualquier otra cosa. Con marca no se cierra la app: **se vuelve a abrir Hoy** (`volverAHoy`), lanzada siempre desde `MainActivity`.
- Mientras quede una Hoy sin destruir, aunque ya se esté cerrando, se espera a su `onDestroy` (`HoySheet.hayInstancia`). Pasa en Android 11 o con un aviso tocado con Hoy a la vista. Si no se esperara:
  - `HoyDirecto.intentar` repintaría la que se está cerrando y no abriría nada;
  - o la Hoy nueva saldría filtrada por la búsqueda anterior con la caja vacía, porque esa búsqueda la limpia el `onDestroy` de la vieja. A los 3 s sin Hoy, la traza deja el estado completo y la pantalla dice «Volviendo a Hoy… Android todavía no termina de cerrar la anterior». Nunca se cierra la app y nunca hay bucle: si Hoy no abre, se reintenta una sola vez a los 900 ms y luego se dice el motivo en pantalla.
- La vuelta pendiente solo se suelta cuando **una HoySheet se reanuda**, que es el hecho y no la intención. Así, el siguiente «atrás» desde Hoy vuelve a cerrar la app.
- Cada `MainActivity` nueva empieza de cero (`reiniciarParaMainNueva`). Esto también descarta el `onNewIntent` que Capacitor dispara al crearla (`BridgeActivity.load`), que no es una vuelta. La que Android recrea por un cambio de configuración conserva el estado (`mainRelanzada`): si cambia el tamaño de letra con la app minimizada, «atrás» desde Hoy sigue cerrando la app.
- Al empezar la vuelta, el fondo dice «Volviendo a Hoy…». Antes podía verse el último texto de espera, como «Revisa la señal» o un fallo anterior.
- `fueraDeSesion` también pone en cero la cuenta de Hoy del gestor anterior.
- Un `convau://` con la app viva espera a que Hoy esté abierta y se aplica 600 ms después, como en frío. Antes caía sobre la pantalla que Android estaba cerrando.

### Si algo sale mal

`REABRIR_AL_VOLVER` en `native-plugins/shell/java/mx/controla/convau/ArranqueNativo.kt` en `false`: exactamente la v424, con el fallo incluido.

## Cómo se comprobó

- **Cinco lectores independientes y un juez adversarial** leyeron el código y la fuente de Android (AOSP 10 a 15). Uno rastreó la secuencia; otro, el estado que sobrevive; otro, todas las entradas (ícono, atajos, avisos, `convau://`, cerrar sesión); otro, la plataforma, y otro, cómo reabrir Hoy. Confirmaron los dos fallos con cita de archivo y línea, y descartaron cambiar el `launchMode`, por lo que se dice en «Lo que queda pendiente».
- **Revisión adversarial del diff**, con tres lentes (ciclo de vida, Kotlin, reglas del proyecto) y un escéptico por hallazgo. Salieron 6 hallazgos: 5 confirmados (dos eran el mismo) y 1 refutado. Los cuatro distintos se corrigieron en esta misma versión:
  - la búsqueda pegada en la Hoy nueva;
  - «atrás» después de un cambio de configuración;
  - el texto viejo del fondo;
  - un validador que no cubría la decisión central.
- **`sin-webview.mjs`**: una comprobación nueva que lee el Kotlin sin comentarios, con nueve pruebas negativas. Cada una quita una pieza y sale en rojo:
  - el reinicio de la MainActivity nueva;
  - leer la marca antes de la salida temprana;
  - decidir volver en vez de cerrar;
  - lanzar `volverAHoy`;
  - retomar la vuelta en el `onDestroy` de la vieja;
  - soltar la vuelta solo con Hoy al frente;
  - esperar a una Hoy sin destruir;
  - la recreación por configuración;
  - un arreglo dejado en un comentario.

  Con el Kotlin de la v424 marca ✗. Con el interruptor en `false` pasa y lo dice («comportamiento de la v424»), para que apagar la emergencia no ponga el CI en rojo. Son 21 comprobaciones y 17 negativas.
- **`compilar-local.py` en verde**, antes y después de los arreglos de la revisión (5.3 y 3.7 min): los 60 pasos del CI, con todas las JUnit, el APK y su verificación de integridad. Además, `:app:compileDebugKotlin` compila con `REABRIR_AL_VOLVER` en `false`: el camino de la v424 sigue vivo debajo.
- **Sin verificar (solo en el teléfono):** que el launcher de Angel entregue el ícono como intent (el reporte dice que sí), y cuánto tarda en reaparecer Hoy con 300+ clientes.

### Pruebas en el teléfono

1. Hoy → Inicio → ícono: vuelve a Hoy. Tres veces seguidas sin matar la app.
2. Lo mismo desde Cartera, desde Mensaje (después de ir a WhatsApp) y con una ficha abierta: vuelve a Hoy.
3. «Atrás» desde Hoy cierra la app. Luego, ícono tres veces: intro → Hoy, y no se cierra a media intro.
4. Cartera → Inicio → Recientes → la tarjeta: vuelve a Cartera tal cual.
5. Atajos largos del ícono (Nuevo cliente, Clientes), con la app minimizada y con la app cerrada con «atrás».
6. Aviso de compromiso con la app minimizada: Hoy con el panel encima. Atrás → Hoy; atrás → sale.
7. Con una búsqueda escrita en Hoy, bajar la cortina y tocar un aviso: Hoy vuelve completa, sin el filtro.
8. Con la app minimizada, cambiar el tamaño de letra de Android, volver por Recientes y dar «atrás» en Hoy: la app se cierra, sin repetir la intro.
9. En Ajustes → Permisos, la traza dice `arranque.volver — … Hoy lanzada otra vez` y `Hoy otra vez al frente`, y ningún `arranque.salir` en los casos 1, 2 y 6.

## Lo que queda pendiente (no entra en este paso)

- **Volver a la pantalla exacta por el ícono.** Habría que cambiar el `launchMode` de `MainActivity` con un parche del manifest en `build-apk.yml`. No hay interruptor booleano posible. Con un atajo o en Android 12 y 13 puede nacer una segunda `MainActivity` (dos puentes de Capacitor). Y no arregla ni los atajos (CLEAR_TASK) ni el aviso de compromiso (CLEAR_TOP explícito).
- **Lo encontró la revisión y ya estaba desde la v419:**
  - «atrás» en Hoy antes de 1,5 s desde que abrió deja el fondo con su texto;
  - el oyente `arranqueNativo` de clientes nunca se quita;
  - si la sesión se cae con Hoy al frente y se vuelve por el ícono, el login se pierde con Hoy.

  No es lo reportado y no se mezcla aquí.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/shell/java/mx/controla/convau/ArranqueNativo.kt` | `REABRIR_AL_VOLVER`; `llegoIntent`, `reabrirPendiente`, `vueltas`, `refMainAlFrente`; `reiniciarParaMainNueva` al crear cada MainActivity (no a la recreada por configuración: `mainRelanzada`); `alNuevoIntent` marca el intent y deja el atajo pendiente; `fueraDeSesion` pone en cero la cuenta de Hoy; `seguirMain` vuelve a Hoy en vez de cerrar cuando hubo intent; `volverAHoy` y `topeVuelta` |
| `native-plugins/hoy/java/mx/controla/convau/HoySheet.kt` | `hayInstancia()`: queda una Hoy sin destruir, aunque se esté cerrando |
| `herramientas/sin-webview.mjs` | La comprobación de la v425, sobre el Kotlin sin comentarios, y sus nueve negativas |
| `MAPA-DE-LA-APP.md` | Atajos, salir y volver por el ícono; el interruptor nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v425 |
