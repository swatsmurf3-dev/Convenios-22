# v450 · La hoja Mensaje rápida: la oferta con solo el monto y un botón

Lo pidió Angel: la hoja Mensaje seguía con muchos pasos para mandar muchos mensajes. Y en la oferta
escribe siempre la misma frase, «Hoy regulariza con (monto) y con eso cubre tu atraso al día de hoy
y tu próximo pago semanal también queda cubierto»; lo único que cambia es el monto. Es el diseño
aprobado en el lienzo «Gala · paso a paso», sección 4. La especificación cerrada está en
`PLAN-GALA.md` §22.

## Qué cambia para el gestor

Para **Cobrar a un cliente**, todo en una pantalla:
- **Oferta de PAX: solo el monto.**
  - Si la dejas vacía, el mensaje va sin oferta.
  - La frase ya va puesta y se ve debajo con el monto. Ya no la escribes.
- **Se recuerda 7 días por cliente.** Si a ese cliente ya le pusiste oferta, el monto viene puesto con
  su fecha («la de ayer, lunes 5»). Solo lo cambias si PAX dice otro. Si la borras, ya no se
  recuerda.
- **«Escribir mensaje»,** fijo abajo, sale como la última vez (por ejemplo «Visita hoy · Media ·
  Deudor»).
- **«Cambiar»** abre todo lo demás:
  - este cliente o un número libre;
  - Cobrar, Negociar o Responder;
  - situación, presión, cifras, detalles y afinar.
- Sin oferta son **2 toques**: «Escribir mensaje» y «Enviar por WhatsApp».
- Negociar, Responder y el número libre siguen con la hoja de la v446.

El monto siempre lo pones tú: lo autoriza PAX y la app no lo calcula.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MENSAJE_RAPIDO` en false: la hoja de la v449 también para Cobrar, con la oferta como texto.
- Los demás, como en la v449.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.4 min,
  hasta el APK y su verificación. JUnit: 475 pruebas, 0 fallas, con `OfertaRapidaTest` (4 nuevas):
  - la frase con el monto;
  - leer el monto de vuelta (y no tocar una oferta escrita a mano);
  - recordarla 7 días;
  - de cuándo es.
- Fotos de Paparazzi de la hoja, revisadas:
  - sin oferta;
  - con la oferta recordada (foto nueva, `hojaRapidaConOferta`);
  - con «Cambiar» abierto;
  - el mensaje listo;
  - con un aviso;
  - número libre;
  - responder;
  - generando.
- `conexiones-mensaje`: el extra nuevo `clienteClave` lo pone solo la hoja de Kotlin y se registró
  como interno, igual que `deKotlin`. En verde, igual que `hoja-mensaje-bandera`, `sol-gala`,
  `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`, `sin-webview` y
  `balance-kotlin`.

## Límites

- No se ha probado en un teléfono.
- **La oferta recordada vive en el teléfono:** otro teléfono no la ve.
- Si en «Cambiar» escribes otra oferta a mano (no la frase), la caja del monto no la pisa. El mensaje
  usa la que escribiste.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §22: la especificación cerrada; Decisiones pasa a §23, con dos nuevas |
| `native-plugins/nucleo/java/…/OfertaRapida.kt` | **Nuevo.** La frase con el monto, leerlo de vuelta, recordarla 7 días, de cuándo es |
| `native-plugins/nucleo/test/…/OfertaRapidaTest.kt` | **Nuevo.** 4 pruebas |
| `native-plugins/mensaje/java/…/MensajeSheet.kt` | La hoja rápida: la caja del monto, la frase en el campo de la oferta, lo escondido detrás de «Cambiar», «Escribir mensaje» |
| `native-plugins/mensaje/res/layout/ms_mensaje_gala.xml` | El bloque «Oferta de PAX» |
| `native-plugins/mensaje/java/…/MensajeNativo.kt` | Manda la clave del cliente a la hoja (`EXTRA_CLIENTE`) |
| `native-plugins/gala/java/…/GalaEstado.kt` | Guarda y lee la oferta recordada por cliente |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MENSAJE_RAPIDO` |
| `herramientas/conexiones-mensaje.py` | `clienteClave` como extra interno de la hoja de Kotlin |
| `herramientas/fotos-paparazzi/MensajesFotos.kt` | Foto `hojaRapidaConOferta` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `OfertaRapida`, la hoja rápida y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v450 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
