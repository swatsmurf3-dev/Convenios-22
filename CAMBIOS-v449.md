# v449 · La intro «La ronda», más visual y en cada arranque

Lo pidió Angel al probar la v448: quiere la intro más visual, con más golpe y un poco más larga.
También notó que solo salía la primera vez del día: las demás veces duraba 0.8 s y parecía que la
app entraba directo a la cartera. La especificación cerrada está en `PLAN-GALA.md` §21.

## Qué cambia para el gestor

- **La intro sale completa cada vez que la app se cierra por completo y se vuelve a abrir.** Al
  volver de otra app (WhatsApp, PAX) no sale.
- **Dura 4.6 s y tiene más que ver:**
  1. Motas de oro que flotan hacia el centro.
  2. Se juntan en una chispa que suelta una línea de luz. Vibra corto.
  3. Los 12 pagos llegan girando en espiral con su estela. Da un golpecito de vibración cada vez que
     uno encaja.
  4. Al cerrarse el anillo: destello, onda de luz, chispas que salen disparadas y la pantalla
     tiembla. Vibra fuerte.
  5. El anillo da una vuelta completa con un brillo y rayos de luz detrás.
  6. La palomita se dibuja sola.
  7. «CONVENIOS» cae letra por letra, y abajo aparece «COBRANZA DE CAMPO».
  8. La cámara se mete por el centro del anillo y entra la app.
- **Tocar la salta siempre.**

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `INTRO_RONDA` en false: la intro «Victoria Centro» de antes.
- Los demás, como en la v448.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.8 min,
  hasta el APK y su verificación. JUnit: 471 pruebas, 0 fallas. `IntroRondaTest` se rehízo:
  - cada parte cabe en su tiempo;
  - los 12 golpecitos van en orden y con ritmo.
- **La intro en fotos, cuadro por cuadro** (Paparazzi, de `introRonda_ronda_250ms` a `_4250ms`),
  revisadas: motas, chispa con línea, espiral con estela, anillo completo con chispas, rayos, palomita,
  nombre y vuelo.
  - En la primera vuelta las motas, la chispa y el vuelo salían corridos hacia una esquina: el centro
    del anillo se tomaba de la ventana. Se corrigió midiendo dentro de la propia pantalla.
- `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`,
  `include-pisa-id`, `ciclo-de-vida`, `sin-webview` y `balance-kotlin` en verde.

## Límites

- No se ha probado en un teléfono.
- Si el teléfono tiene apagada la vibración al tocar, la intro no vibra.
- Con las animaciones apagadas en el teléfono (accesibilidad), la intro sale quieta 0.6 s.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §21: la especificación; Decisiones pasa a §22, con la de la intro corregida |
| `native-plugins/nucleo/java/…/IntroRonda.kt` | El guion nuevo de 4.6 s; sin intro corta |
| `native-plugins/nucleo/test/…/IntroRondaTest.kt` | 3 pruebas del guion nuevo |
| `native-plugins/login/java/…/RondaAnimador.kt` | El movimiento nuevo: polvo, espiral, golpecitos, temblor, giro, rayos, palomita, letras, vuelo |
| `native-plugins/login/java/…/RondaAnillo.kt` | El anillo con espiral, estela, brillo y la palomita que se dibuja |
| `native-plugins/login/java/…/RondaPolvo.kt` | **Nuevo.** Las motas, la chispa y las chispas del cierre |
| `native-plugins/login/res/layout/lg_intro_ronda.xml` | La pantalla de la intro con el polvo, los rayos y el nombre por letras |
| `native-plugins/login/java/…/IntroSheet.kt` | La completa en cada arranque |
| `native-plugins/gala/java/…/GalaEstado.kt` | Se quita lo de «la primera del día» |
| `native-plugins/gala/java/…/Gala.kt` | La descripción del interruptor |
| `herramientas/fotos-paparazzi/HojasFotos.kt` | Los cuadros de la intro nueva |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La intro nueva |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v449 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
