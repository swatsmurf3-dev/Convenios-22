# v452 · Abrir WhatsApp ya no cuenta como escrito

Lo vio Angel: abrió con el botón verde el WhatsApp de un cliente cuyo número no está registrado en
WhatsApp, y el cliente quedó como si le hubiera escrito. Desde la v445 abrir WhatsApp contaba como
escrito; antes de la v445 no marcaba nada. La especificación está en `PLAN-GALA.md` §24.

## Qué cambia para el gestor

- **Abrir WhatsApp con el botón verde ya no cuenta como escrito.**
  - El renglón dice «WhatsApp 10:05» en gris, como «Vista»: solo te avisa que lo abriste.
  - No se apaga, no pasa a «Escritos hoy» y no suma en «N de M escritos».
- **«Escrito» sale solo cuando mandas el mensaje** desde la hoja Mensaje o el Centro de envío, como
  antes.

## Cómo se comprobó

- `MarcasHoyTest`: WhatsApp ya no cuenta como hecho.
- `herramientas/compilar-local.py` completo, junto con la v453: todo en verde, 475 pruebas JUnit sin fallas.

## Límites

- No se ha probado en un teléfono.
- Lo que ya se marcó hoy como WhatsApp con la versión anterior se ve en gris en cuanto se instala esta.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | Solo «Escrito» cuenta como hecho |
| `native-plugins/nucleo/test/…/MarcasHoyTest.kt` | La prueba nueva |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` · `CarteraGala.kt` | «WhatsApp» en gris |
| `PLAN-GALA.md` · `MIGRACION.md` | §24 y la línea de la v452 |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v452 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
