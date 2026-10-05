# v443 · Hoy: WhatsApp en la zona y en la ruta del banco

Lo pidió Angel al ver la v442: en la ruta del banco faltaba el botón de WhatsApp, y el de la
zona de Hoy era para llamar. Se le preguntó si quería los dos y eligió **solo WhatsApp**. La
especificación cerrada está en `PLAN-GALA.md` §15.

## Qué cambia para el gestor

- **La zona de Hoy:** el botón redondo de cada cliente ahora abre WhatsApp en vez de
  llamar. Es el mismo botón verde que en Clientes, del mismo tamaño que el de antes. Para
  llamar, desde la ficha.
- **La ruta del banco:** cada parada tiene el mismo botón de WhatsApp a la derecha. Tocar el
  resto de la parada sigue abriendo la ficha.
- Igual que en Clientes:
  - Sin teléfono de 10 dígitos, el botón sale punteado y tocarlo dice por qué.
  - Fuera de 8:00 a 21:00 avisa; si se toca otra vez el mismo cliente, abre.
  - Abre la conversación vacía. Para un mensaje armado sigue «Escribir» en la ficha.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `WHATSAPP_EN_HOY` en false: la zona con el botón de llamar de la v434 y la ruta sin botón.
- Los demás, como en la v442.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 6.2 min,
  hasta el APK y su verificación. JUnit: 453 pruebas, 0 fallas.
- Validadores de fuera del CI en verde (`sol-gala`, `sin-webview`, referencias, `silencios`,
  `hilos`, `raiz-de-hoja`, `marco-que-crece`, `include-pisa-id`, `balance-kotlin`).
- JUnit: `HoyGalaTest` comprueba que la parada trae su teléfono, y vacío cuando no tiene. La
  puerta de WhatsApp sigue probada en `ClientesGalaTest`.
- Fotos con Paparazzi de la zona y de la ruta del banco, normal y con el Sol. Las de Clientes
  salen idénticas a las de la v442 aunque el botón pasó a una pieza compartida.

## Límites

- No se ha probado en un teléfono.
- Desde Hoy ya no se llama con un toque: hay que entrar a la ficha.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §15: la especificación cerrada; v443 hecha; una decisión nueva (§16) |
| `native-plugins/gala/java/…/GalaWhatsApp.kt` | Nuevo: el botón de WhatsApp de los renglones (cómo se ve y qué abre), para Clientes y Hoy |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `WHATSAPP_EN_HOY` |
| `native-plugins/nucleo/java/…/HoyGala.kt` | La parada trae su teléfono |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | La puerta de WhatsApp también con teléfono y clave sueltos |
| `native-plugins/nucleo/test/…/HoyGalaTest.kt` | El teléfono de la parada |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | La zona con WhatsApp en vez de llamar; el botón en cada parada |
| `native-plugins/hoy/res/layout/hy_gala_parada.xml` | El botón de la parada (`hgpWhats`), oculto de entrada |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` · `CarteraGala.kt` | Usan `GalaWhatsApp` (se ve igual) |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El botón compartido y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v443 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
