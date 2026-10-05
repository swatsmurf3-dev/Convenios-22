# v444 · Elegir entre WhatsApp y WhatsApp Business

Lo pidió Angel al ver la v443: la app no le dejaba elegir entre WhatsApp y WhatsApp Business.
Abría el enlace `wa.me`, y Android lo mandaba sin preguntar a la app que el teléfono tuviera
elegida. La especificación cerrada está en `PLAN-GALA.md` §16.

## Qué cambia para el gestor

- **Cada vez que la app abre WhatsApp, el teléfono pregunta con cuál: WhatsApp o WhatsApp
  Business.** No sale el navegador en la lista. No recuerda la elección: pregunta cada vez.
- Vale en todos lados donde se abre WhatsApp:
  - el botón verde de los renglones de Clientes, la zona de Hoy y la ruta del banco;
  - «Enviar por WhatsApp» de la hoja Mensaje (con el mensaje ya escrito);
  - el Centro de envío.
- Con una sola app de WhatsApp instalada, el selector la muestra sola: un toque más.
- La regla del horario (8:00 a 21:00) y la del teléfono de 10 dígitos no cambian. El selector
  sale solo cuando se puede abrir.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ELEGIR_WHATSAPP` en false: el enlace `wa.me` de antes, sin preguntar.
- Los demás, como en la v443.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 6.2 min,
  hasta el APK y su verificación. JUnit: 453 pruebas, 0 fallas.
- `conexiones-mensaje`, `hoja-mensaje-bandera`, `silencios`, `hilos`, `sin-webview`,
  `referencias-kotlin`, `balance-kotlin` y `sol-gala` en verde.
- **El selector solo se puede ver en un teléfono:** las fotos de Paparazzi no abren otras
  apps. No cambia nada visible dentro de la app.

## Límites

- No se ha probado en un teléfono.
- Si el selector no se puede abrir (raro), se abre con el enlace `wa.me` de antes.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §16: la especificación cerrada; v444 hecha; una decisión nueva (§17) |
| `native-plugins/gala/java/…/GalaWhatsApp.kt` | `abrirEn`: abre WhatsApp con el selector (`whatsapp://`), o con `wa.me` si no se puede |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `ELEGIR_WHATSAPP` |
| `native-plugins/mensaje/java/…/MensajeNativo.kt` | «Enviar por WhatsApp» por `GalaWhatsApp.abrirEn` |
| `native-plugins/ajustes/java/…/CentroEnvioNativo.kt` · `AjustesSheetPlugin.kt` | El Centro de envío por `GalaWhatsApp.abrirEn` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La elección y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v444 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
