# v453 · La hoja Mensaje paso a paso con la oferta rápida

Lo pidió Angel después de probar la v450: quiere el paso a paso del lienzo «Gala · paso a paso», con
la oferta rápida (solo el monto) en el paso de la oferta, para cambiar el precio cuando el cliente la
tiene. La especificación cerrada está en `PLAN-GALA.md` §25.

## Qué cambia para el gestor

- **Escribir un mensaje va en 4 pasos, una pantalla cada uno,** con la barra de pasos arriba:
  1. **¿Para qué?**
     - Este cliente o un número libre.
     - Cobrar, Negociar o Responder. Al tocar uno, ya avanza.
  2. **¿Cómo va?**
     - Qué mandar, situación, presión y quién es. Viene puesto como la última vez.
     - Con un número libre, también el nombre y el teléfono.
  3. **¿Tiene oferta?**
     - La oferta de PAX con solo el monto: tu frase ya va puesta, y si a ese cliente ya le pusiste
       oferta en los últimos 7 días, el monto viene puesto.
     - Debajo, los detalles a saber, y Cifras y Afinar plegadas.
  4. **Listo para enviar.** El mensaje, «Otra versión» y «Copiar».
- **Abajo, siempre a la mano:**
  - «Siguiente» en los pasos 1 y 2;
  - «Escribir mensaje» en el 3;
  - «Enviar por WhatsApp» en el 4.
- **«Atrás»** regresa un paso sin borrar nada. Desde el paso 1, cierra.
- Si falta un dato, te lleva al paso donde está, con el aviso junto al campo.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MENSAJE_PASOS` en false: la hoja rápida de la v450, en una pantalla.
- Los demás, como en la v452.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.5 min,
  hasta el APK y su verificación. JUnit: 475 pruebas, 0 fallas.
- Fotos de Paparazzi, revisadas:
  - los cuatro pasos (fotos nuevas: `pasoDos` y `pasoTresConOferta`, con la oferta recordada de
    $1,955);
  - un aviso, que lleva al paso 3;
  - número libre;
  - responder;
  - generando.
- **Error encontrado en las fotos:** al saltar al paso del aviso, el botón seguía diciendo
  «Siguiente». Se corrigió.
- `conexiones-mensaje`, `hoja-mensaje-bandera`, `sol-gala`, `referencias-kotlin`,
  `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`, `include-pisa-id`, `sin-webview` y
  `balance-kotlin` en verde.

## Límites

- No se ha probado en un teléfono.
- Si el cliente ya tenía un mensaje escrito de antes, la hoja abre en el paso 4 con ese mensaje.
  «Atrás» regresa a los pasos.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/mensaje/java/…/MensajeSheet.kt` | Los pasos: qué se ve en cada uno, la barra, el título, Siguiente / Escribir / Enviar, Atrás un paso, el aviso que lleva a su paso |
| `native-plugins/mensaje/res/layout/ms_mensaje_gala.xml` | La barra de pasos (`msPasos`) |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MENSAJE_PASOS` |
| `herramientas/fotos-paparazzi/MensajesFotos.kt` | Fotos `pasoDos` y `pasoTresConOferta` |
| `PLAN-GALA.md` · `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La especificación, el mapa y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v453 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
