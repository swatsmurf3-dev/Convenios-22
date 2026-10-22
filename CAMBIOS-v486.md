# v486 · «Dónde pararme» con los 150 m

Angel pidió revisar si «Dónde pararme» asegura los 150 m y, con la revisión en la mano: «Amplialo a 150mts».
Hasta la v485 la cuenta usaba 135 m, para dejar 15 m al error del GPS del teléfono. La especificación está
en `PLAN-GALA.md` §42; las decisiones pasan a §43.

## Lo que salió de la revisión (antes del cambio)

- Con el código de la app, en 3,000 rutas inventadas (casi 37 mil lugares, 94 millones de mediciones) y
  en dos rutas reales: desde «Párate aquí», las orillas del área dorada y puntos al azar de dentro, el
  cliente más lejano quedó a 135.06 m con la cuenta del banco. Ninguna medición pasó de 150 m.
- La cuenta de la app es la del banco: en 26 gestiones donde la de la app y la de Android (Vincenty) se
  separan 3 m o más, el banco coincide con la de la app en las 26 y con la de Android en ninguna.

## Qué cambia para el gestor

- **«Dónde pararme» cuenta con 150 m.** Los lugares pueden juntar clientes un poco más lejanos entre sí
  (dos casas hasta a casi 300 m, antes 270).
- **Lo que se pierde es el margen del GPS.** En la orilla del área dorada, si el GPS se va unos metros, el
  banco puede medir más de 150. Por eso, en «Ver nombres», los que quedan a más de 135 m de «Párate aquí»
  dicen **«orilla»** debajo de su distancia, en ámbar («a 140 m» / «orilla»), como en «Desde aquí».
- Lo seguro es registrar en **«Párate aquí»** (el centro del área), no en la orilla. Con «Desde aquí» se
  confirma en el momento: mide desde donde estás y avisa si el GPS trae más de ±30 m.
- **En tus rutas reales cambia poco**: la del 13 de octubre sigue en 6 lugares (pasa un cliente de un lugar
  a otro y el recorrido entre lugares baja de 5.0 a 4.4 km) y la otra, de 25 clientes, queda igual (7). En
  las 3,000 rutas inventadas salen un 10 % menos de lugares.
- No cambian «Párate aquí», el orden del plan, «Listo / Se queda», «Desde aquí» ni «Cerca de mí».

## Por qué 149.5 y no 150

Con 150 justos, la orilla del área quedaba hasta a 150.05 m con la cuenta del banco, y a 150.3 m en una
ruta con Victoria y Jaumave juntas (el plano de la cuenta se estira unos decímetros). Con 149.5, a 149.55
y 149.81. Medio metro no cambia a quién se alcanza y deja todo abajo de 150.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PARARME_150` en false: la cuenta con 135 m de la v485, sin «orilla».
- Los demás, como en la v485.

## Cómo se comprobó

- JUnit:
  - `PuntosDeGestionTest.aCientoCincuenta` (nueva): con 149.5 m, dos clientes a 290 m entran en un lugar
    (con 135, no) y a 300 m no; con más radio, el mejor lugar alcanza a los mismos o a más;
  - `PuntosDeGestionTest.elAreaEnteraCumple` (nueva): en rutas inventadas, el centro, los vértices del
    contorno y puntos sobre sus orillas quedan a la distancia de la cuenta (más 0.1 m) o menos de cada
    cliente, con 135 m y con 149.5 m. Antes solo se probaba el centro;
  - `MapaRutaTest.laOrillaConLosCientoCincuenta` (nueva): «a 142 m» con «orilla» debajo; «a 135 m», sin.
- Se corrieron aquí antes de la compilación completa: `PuntosDeGestionTest` 12, `MapaRutaTest` 10 y
  `DesdeAquiTest` 7, en verde.
- Fuera del repo, con el código de la app y 149.5 m: 3,000 rutas inventadas, 300 con Victoria y Jaumave y
  las dos reales: nada arriba de 150 m con la cuenta del banco (máximo 149.81 m).
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `galaRutaDondeOrilla` (nueva): dos casas a 280 m en un lugar, «a 140 m» con «orilla» en ámbar;
  - las de «Dónde pararme» de antes, iguales (en esa ruta de prueba nadie pasa de 135 m).
- `herramientas/compilar-local.py` completo **en verde** en 8.5 min: los 67 pasos que corre aquí (de los 73
  del CI), hasta el APK y su verificación, con las 577 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo mismo que
  marcaba antes), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **El GPS no lo controla la app.** Sin los 15 m, quien registre en la orilla del área depende de que el
  GPS no se vaya; «Párate aquí» y «Desde aquí» son la manera de no depender de eso.
- Si moviste a mano el punto de un cliente, el banco sigue midiendo contra su domicilio.
- No se ha probado en el teléfono. Lo primero: «Dónde pararme», «Ver nombres» y ver si algún nombre dice
  «orilla»; si sí, registrar desde «Párate aquí» y confirmar con «Desde aquí».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §42: la especificación; las decisiones pasan a §43, con las de esta versión |
| `native-plugins/nucleo/java/…/PuntosDeGestion.kt` | `RADIO_150_M` = 149.5 |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | `aMetrosConOrilla`: «a 142 m» con «orilla» debajo |
| `native-plugins/nucleo/test/…/PuntosDeGestionTest.kt` · `MapaRutaTest.kt` | Los 150 m, el área entera y la orilla |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | «Dónde pararme» con `radioPararme()` y «orilla» en «Ver nombres» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `PARARME_150` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | La foto de la orilla |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los 150 m y el interruptor (42 nombres, 42 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v486 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
