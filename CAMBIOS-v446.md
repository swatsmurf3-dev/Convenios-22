# v446 · La hoja Mensaje sin scroll

Lo pidió Angel: la hoja Mensaje tiene muchas opciones y hay que bajar mucho para llegar a
Generar. Es el diseño aprobado en el lienzo «Gala · orden». La especificación cerrada está en
`PLAN-GALA.md` §18.

## Qué cambia para el gestor

- **Lo que ya está elegido cabe en un renglón: «Así va a salir».** Por ejemplo: «Escribir con IA ·
  Visita hoy · Media · Deudor». Con **«Cambiar»** se abren las mismas opciones de siempre; con
  **«Listo»** se vuelven a juntar.
- **Lo que se escribe a mano sigue a la vista:** detalles a saber, lo que contestó el cliente, el
  nombre y el teléfono del número libre, las cifras.
- **«Generar mensaje» queda fijo abajo,** siempre a la vista, sin bajar.
- **Con el mensaje listo:**
  - el mensaje arriba;
  - **«Otra versión»** y **Copiar** lado a lado;
  - **«Enviar por WhatsApp» fijo abajo**.
  - «Otra versión» genera otro mensaje con las mismas opciones.
- Con el teclado abierto para escribir en un campo, los botones de abajo se esconden para dejar
  espacio. Editando el mensaje con el lápiz, «Enviar» se queda.
- Si falta un dato que está detrás de «Cambiar», las opciones se abren solas y el aviso sale junto
  al campo.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MENSAJE_CORTO` en false: la hoja Mensaje como en la v445, con todo en el desliz.
- Los demás, como en la v445.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.2 min,
  hasta el APK y su verificación. JUnit: 462 pruebas, 0 fallas.
- Fotos de Paparazzi de la hoja, revisadas una por una:
  - de un cliente;
  - con «Cambiar» abierto (foto nueva, `hojaCambiar`);
  - con el mensaje listo;
  - generando;
  - con un aviso junto a su campo;
  - número libre;
  - responder.
- `conexiones-mensaje`, `hoja-mensaje-bandera`, `sol-gala`, `referencias-kotlin`,
  `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`, `sin-webview` y `balance-kotlin`
  en verde.

## Límites

- No se ha probado en un teléfono. En particular, que los botones se escondan con el teclado solo
  se ve en un teléfono.
- Lo que se genera, se valida y se envía no cambia: los botones son los mismos, solo cambian de
  lugar.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §18: la especificación cerrada; Decisiones pasa a §19, con una nueva |
| `native-plugins/mensaje/java/…/MensajeSheet.kt` | El renglón «Así va a salir» y «Cambiar», Generar y Enviar fijos abajo, «Otra versión», esconder lo de abajo con el teclado |
| `native-plugins/mensaje/java/…/MensajeCamposGala.kt` | Cada campo en su caja, marcada de elección o de captura; el resumen de lo elegido por sección |
| `native-plugins/mensaje/java/…/MensajeCampos.kt` | `SeccionViva.resumenEleccion` (vacío en el camino de siempre) |
| `native-plugins/mensaje/res/layout/ms_mensaje_gala.xml` | El renglón, la fila «Otra versión · Copiar» y lo fijo abajo (`msBarra`) |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MENSAJE_CORTO` |
| `herramientas/fotos-paparazzi/MensajesFotos.kt` | Foto `hojaCambiar` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La hoja corta y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v446 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
