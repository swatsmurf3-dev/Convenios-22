# v455 · Hoy por contacto

Lo pidió Angel. Casi nunca registra un cobro: usa la app como su directorio de clientes y para saber a
quién ya contactó y a quién puede contactar. Por eso Hoy deja de contar cobros y cuenta contacto. Es el
lienzo «Gala · contacto», sección 1. La especificación está en `PLAN-GALA.md` §27.

## Qué cambia para el gestor

- **Arriba: «Hoy puedes contactar a N clientes».** Cuenta las paradas de la ruta del banco que todavía
  no revisas hoy y los clientes que ya descansaron.
- **El anillo es de la ruta del banco:** contactados de las paradas («1 de 14»). Solo cuenta un mensaje
  enviado. Abajo:
  - «Te faltan de la ruta» (tócalo y abre la ruta);
  - «Revisadas sin mensaje».
- **«Ya puedes contactar», por zona.** Cada zona dice cuántos le faltan.
  - **Por contactar:** primero los que nunca tuvieron intento, luego los que llevan más tiempo. Cada uno
    dice «Sin intentos» o «Último intento: miércoles 30 (hace 6 días)».
  - **Revisados hoy:** apagados, con su marca («✓ Escrito 10:42», «WhatsApp 10:05 · sin mensaje»,
    «Vista 11:10 · sin mensaje»).
  - Cuando ya no le queda nadie por contactar, la zona se apaga y baja.
- **Cada cuándo vuelve un cliente:** descansa **3 días** desde tu último mensaje, WhatsApp abierto o
  recado, y vuelve al cuarto día (le escribiste el lunes 5 → vuelve el jueves 8).
  - Ver su ficha no lo pone a descansar: solo lo pasa a «Revisados hoy».
  - Abrir su WhatsApp sí, aunque el número no tenga WhatsApp. Así no se queda atorado.
- **No salen en las zonas:**
  - los liquidados;
  - los marcados «no contactar»;
  - los que no tienen teléfono;
  - las paradas de la ruta (ya van arriba).
- **Al final, «Convenios de hoy»:** tus convenios con día de pago hoy, con su cobro como antes (Por
  visitar · Cobrados).
- Al volver de una ficha o de WhatsApp, Hoy se acomoda solo.
- **La app guarda tus intentos 30 días** en el teléfono. También cuenta los mensajes que ya mandaste
  antes de esta versión.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `HOY_CONTACTO` en false: Hoy por cobro, como en la v454.
- Los demás, como en la v454.

## Cómo se comprobó

- JUnit:
  - `ContactoTest` (7 pruebas nuevas): guardar y purgar a los 30 días, la regla de los 3 días, hoy
    contactado y revisado, la memoria de mensajes y el Centro, los textos y el historial;
  - `HoyContactoTest` (5 pruebas nuevas): la ruta arriba y las zonas por contactar, quién se queda fuera,
    los convenios de hoy, la marca de los revisados y el día sin pendientes;
  - `HoyGalaTest` sigue en verde.
- Fotos de Paparazzi nuevas, revisadas: `galaContactoTablero`, `galaContactoAbajo`,
  `galaContactoZona`, `galaContactoRevisados` y `galaConveniosDeHoy`.
  - En la primera vuelta la etiqueta de las zonas decía «POR CON» (no cabía): ahora dice «FALTAN».
  - Los revisados salían sin su marca cuando solo había intentos guardados: ahora la marca sale de los
    intentos.
- `herramientas/compilar-local.py` completo, junto con la v456: los 62 pasos del CI **en verde** en
  5.7 min. Los validadores, también en verde (los detalles, en `CAMBIOS-v456.md`).

## Límites

- No se ha probado en un teléfono.
- Los intentos viven en el teléfono, como las marcas: otro teléfono no los ve.
- La lista de la ruta del banco no la arma la app. Si un día no llega la nueva, arriba sale la de ayer.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §27: la especificación; Decisiones pasa a §28 |
| `native-plugins/nucleo/java/…/Contacto.kt` | **Nuevo.** Los intentos, la regla de los 3 días, los textos y el historial |
| `native-plugins/nucleo/java/…/HoyContacto.kt` | **Nuevo.** Hoy por contacto: la ruta, las zonas por contactar y los convenios de hoy |
| `native-plugins/nucleo/java/…/HoyGala.kt` | El día y la zona por contacto: nota del cliente, el anillo, el título de las zonas y sus textos |
| `native-plugins/nucleo/test/…/ContactoTest.kt` · `HoyContactoTest.kt` | **Nuevos** |
| `native-plugins/gala/java/…/ContactoLector.kt` | **Nuevo.** Junta los intentos de todas sus fuentes |
| `native-plugins/gala/java/…/GalaEstado.kt` | Guarda los intentos (30 días); cada marca es también un intento |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `HOY_CONTACTO` |
| `native-plugins/mensaje/java/…/MensajeNativo.kt` | El recado a una referencia queda como intento del cliente |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | Pinta Hoy por contacto, se rearma al volver, «Te faltan» abre la ruta |
| `native-plugins/hoy/res/layout/hy_hoy_gala.xml` | El título de las zonas con id (`hygZonasTitulo`) |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las fotos de Hoy por contacto |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `Contacto`, `HoyContacto`, `ContactoLector` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v455 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
