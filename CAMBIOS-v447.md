# v447 · El Centro de envío de uno en uno

Lo pidió Angel: el panel del Centro de envío obliga a bajar mucho. Es el diseño aprobado en el
lienzo «Gala · orden». La especificación cerrada está en `PLAN-GALA.md` §19.

## Qué cambia para el gestor

Cuando el Centro está mandando:
- **Arriba, debajo de la cifra, está el cliente en turno con su mensaje.** Ya no hay que bajar a
  buscarlo.
- **El botón «Mandar a Fulano» está fijo abajo desde que abres el panel.** Antes aparecía solo al
  bajar. Después de abrir WhatsApp dice «Ya lo mandé · sigue Mengana», como siempre.
- La tarjeta del cliente se queda con **Guardar**, para corregir el mensaje. Su botón «Mandar» se
  quitó porque es el mismo de abajo.
- **Los que siguen se juntan en un renglón «Faltan 9»** con los primeros nombres («Ana · Beto y 7
  más»). Al tocarlo se despliega la cola; al tocarlo otra vez se pliega.
- Lo demás sigue abajo, en su orden de siempre:
  - clientes elegidos;
  - generar los que faltan;
  - cambiar la selección;
  - el resumen;
  - reiniciar.

Eligiendo clientes, en el resumen del día o sin nadie en turno, el Centro se ve como antes.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `CENTRO_UNO` en false: el Centro de envío como en la v446.
- Los demás, como en la v446.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.1 min,
  hasta el APK y su verificación. JUnit: 468 pruebas, 0 fallas, con `CentroUnoTest` (6 nuevas):
  - el orden;
  - el botón de mandar que se quita de la tarjeta;
  - la cuenta y los nombres de «Faltan»;
  - el desplegado;
  - que eligiendo no cambia nada.
- Fotos de Paparazzi del Centro, revisadas:
  - eligiendo;
  - mandando;
  - mandando abajo;
  - «Faltan» desplegado (foto nueva, `centroFaltanAbierto`).
- `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`,
  `include-pisa-id`, `sin-webview` y `balance-kotlin` en verde.

## Límites

- No se ha probado en un teléfono.
- El botón dice el nombre del cliente («Mandar a José Luis») y no «Mandar y seguir» como el lienzo:
  el nombre confirma a quién va antes de tocar.
- Qué se manda, a quién y en qué orden no cambia: el Centro decide igual que antes; solo cambia
  dónde se ve cada cosa.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §19: la especificación cerrada; Decisiones pasa a §20, con una nueva |
| `native-plugins/nucleo/java/…/CentroUno.kt` | **Nuevo.** Reacomoda el esquema del Centro mandando |
| `native-plugins/nucleo/test/…/CentroUnoTest.kt` | **Nuevo.** 6 pruebas |
| `native-plugins/ajustes/java/…/AjustesPanelSheet.kt` | Pasa el esquema por `CentroUno`; desplegar «Faltan» es local |
| `native-plugins/ajustes/java/…/AjustesCamposGala.kt` | El renglón «Faltan N» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `CENTRO_UNO` |
| `herramientas/fotos-paparazzi/AjustesFotos.kt` | Foto `centroFaltanAbierto` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `CentroUno` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v447 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
