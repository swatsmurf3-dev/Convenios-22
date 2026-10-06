# v451 · La hoja rápida al volver a abrirla

Lo vio Angel con la v450: al abrir un mensaje, la hoja salía con todo a la vista («Para qué» y las
secciones), como antes. La causa: Android reutiliza la misma pantalla de mensaje y se quedaba con
«Cambiar» abierto desde la vez anterior. La especificación está en `PLAN-GALA.md` §23.

## Qué cambia para el gestor

- **Cada vez que abres un mensaje:**
  - «Cambiar» empieza cerrado;
  - la oferta es la de ese cliente;
  - la hoja está hasta arriba.
- Si la hoja cambia de cliente estando abierta, «Cambiar» también se cierra.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 6.1 min.
- Foto nueva `hojaReabierta`: con «Cambiar» abierto, se abre la hoja otra vez y sale la hoja rápida.
- `silencios`, `hilos`, `referencias-kotlin`, `conexiones-mensaje` y `hoja-mensaje-bandera` en
  verde.

## Límites

- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/mensaje/java/…/MensajeSheet.kt` | Al abrir otra vez (`onNewIntent`) y al cambiar de cliente, «Cambiar» se cierra y la oferta se vuelve a llenar |
| `herramientas/fotos-paparazzi/MensajesFotos.kt` | Foto `hojaReabierta` |
| `PLAN-GALA.md` · `MIGRACION.md` | §23 y la línea de la v451 |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v451 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
