# v485 · «Ya lo gestioné» de uno en uno

Angel, con la v484 instalada (20-oct): «Funciona, al selecionar de uno en uno también quisiera poder
marcarlos que ya los gestione». En el mapa de la ruta, al tocar una parada salía su tarjeta (el renglón,
«Cómo llegar» y «Ficha»), pero para marcarla como gestionada había que ir a «Dónde pararme» o a «Desde
aquí». La especificación está en `PLAN-GALA.md` §41; las decisiones pasan a §42.

## Qué cambia para el gestor

- **«Ya lo gestioné» en la tarjeta de la parada.** Al tocar un punto del mapa, su tarjeta trae abajo, a
  todo lo ancho, «Ya lo gestioné» (con palomita, en dorado), donde cae el pulgar.
- **Al tocarlo**, ese cliente cuenta como gestionado (el mismo de «Dónde pararme» y «Desde aquí»), la
  tarjeta se cierra y su punto se va del mapa. El botón de abajo suma uno («1 gestionado · 2 sin
  ubicación»).
- **El aviso de abajo** dice cuál fue, «Parada 3 · gestionado», con su **«Deshacer»**, que lo regresa al
  mapa con su tarjeta abierta.
- «Cómo llegar» y «Ficha» siguen en la tarjeta, arriba del botón nuevo y del mismo ancho. «Cómo llegar»
  pasa a vidrio: el dorado es para «Ya lo gestioné», como en la tarjeta de «Dónde pararme».
- Igual que antes, marcarlo no es un intento de contacto: no cambia Hoy, la ficha ni la regla de los 3
  días, y en la lista de la ruta sigue saliendo.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `GESTIONAR_UNO` en false: la tarjeta de la v484 («Cómo llegar» en dorado y «Ficha», sin «Ya lo
  gestioné»).
- Los demás, como en la v484.

## Cómo se comprobó

- JUnit, `MapaRutaTest.losTextosDeUnoEnUno` (nueva): el botón, lo que lee TalkBack (con los gestionados
  fuera del mapa y sin ellos) y el aviso «Parada 7 · gestionado», sin textos vacíos.
- Se corrió aquí antes de la compilación completa: `MapaRutaTest`, en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `galaRutaMapa`: la tarjeta de la parada 3 con «Cómo llegar» y «Ficha» arriba y «Ya lo gestioné» abajo;
  - `galaRutaMapaTrasGestionarUno` (nueva): después de tocarlo, la tarjeta cerrada, «Parada 3 · gestionado»
    con «Deshacer» y «1 gestionado · 2 sin ubicación».
- `herramientas/compilar-local.py` completo **en verde** en 8.2 min: los 67 pasos que corre aquí (de los 73
  del CI), hasta el APK y su verificación, con las 574 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo mismo que
  marcaba antes), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **El mapa real no se puede ver aquí** (Paparazzi no dibuja Google Maps): que el punto se vaya se ve en
  el teléfono.
- Con la tarjeta abierta, el mapa se ve un renglón más chico (48 dp): es el botón nuevo.
- No se ha probado en el teléfono. Lo primero: Hoy → Ruta → Mapa, tocar una parada, «Ya lo gestioné»: el
  punto se va y abajo sale «Parada N · gestionado»; luego «Deshacer»: regresa con su tarjeta.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §41: la especificación; las decisiones pasan a §42, con la de esta versión |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | `YA_LO_GESTIONE`, `leerYaLoGestione` y `avisoUno` |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` | La prueba de los textos |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | «Ya lo gestioné» en la tarjeta de la parada (`yaLoGestione`) y el «Deshacer» que la regresa con su tarjeta |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `GESTIONAR_UNO` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | La foto de después de tocarlo |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | «Ya lo gestioné» de uno en uno y el interruptor (41 nombres, 41 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v485 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
