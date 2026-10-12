# v472 · «Párate aquí»: dónde pararse, a la vista

Angel probó la v471 en la ruta: «Dónde pararme» le decía «9 clientes» con sus nombres, «pero no sé en
qué lugar o punto se refiere, yo necesito saber qué punto debo estar». La especificación corregida está
en `PLAN-GALA.md` §34.

## Por qué no se veía

- **El área quedaba detrás de la tarjeta.** El mapa se encuadraba como si se viera entero, y el espacio
  libre se medía con la tarjeta anterior, no con la nueva.
- **La tarjeta tapaba media pantalla**: seis nombres, «y 3 más» y los botones.
- **El punto era un círculo con el número de clientes**, igual a los de las paradas. Un área de 9
  clientes y la parada 9 se veían idénticas.
- Con la letra grande del teléfono, «Cómo llegar» salía cortado («Cómo lle…»).

## Qué cambia para el gestor

- **La marca «Párate aquí»** en el mapa: una etiqueta dorada con texto sobre un palito que termina en el
  punto exacto. Alrededor queda el área dorada; desde cualquier parte de ella también alcanzas a todos.
- **El área se encuadra en lo que se ve del mapa**, entre el título de arriba y la tarjeta de abajo, ya
  no detrás de la tarjeta.
- **La tarjeta va compacta**:
  - «9 clientes»;
  - «Ve a «Párate aquí» o a cualquier parte del área dorada: quedas a 150 m o menos de los 9.»;
  - los números de parada en una línea, «Paradas 5 · 6 · 7 …», los mismos de los puntos del mapa.
- **Los nombres, al tocar esa línea** («Ver nombres»): cada uno con a cuántos metros del punto queda,
  hasta 8. «Ocultar nombres» los cierra. Al abrirlos o cerrarlos el mapa se vuelve a acomodar.
- «Cómo llegar» y «Ya los gestioné» tienen el mismo ancho y achican la letra antes de cortarse.
- En «Dónde pararme» ya no sale el botón «N paradas sin ubicación»: lo dice la tarjeta y le quitaba
  mapa. En «paradas» sigue igual.
- **«Cómo llegar» te lleva a «Párate aquí»** con Google Maps, como antes.

## Interruptores

En `Gala.kt`, `MAPA_RUTA` y `DONDE_PARARME` siguen como en la v471. No hay interruptor nuevo: lo de antes
era el error, y `DONDE_PARARME` en false quita el botón entero.

## Cómo se comprobó

- JUnit, `MapaRutaTest`: los textos nuevos («Párate aquí», «Paradas 5 · 6 · 10», «Ver nombres» y
  «Ocultar nombres») y que ninguno quede vacío.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `galaRutaDondePararme`: la tarjeta compacta («Paradas 1 · 2 · 3 · 4 · 5 · Ver nombres») y la marca
    «Párate aquí» en medio de lo que se ve del mapa, a la vista;
  - `galaRutaDondeNombres` (**nueva**): con los nombres abiertos, la marca sigue a la vista;
  - `galaRutaDondeSiguiente`: «3 clientes», «Paradas 6 · 7 · 8» y «5 gestionados · Deshacer»;
  - `galaRutaMapa`, `galaRuta`, `galaRutaMarcas` y `galaRutaSinDeuda`: sin cambios (en «paradas» sigue el
    botón «2 paradas sin ubicación»).
- `herramientas/compilar-local.py` completo **en verde** en 7.3 min: los 64 pasos que corre aquí (de los
  70 del CI), hasta el APK y su verificación, con las 527 pruebas JUnit (41 clases). El APK trae
  `MarcaParate`.
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos` y `ciclo-de-vida`.

## Límites

- **El encuadre real no se puede ver aquí.** Paparazzi no dibuja Google Maps. En las fotos, la marca
  «Párate aquí» se pone en medio de lo que se ve del mapa, para revisar que ese espacio exista y no quede
  tapado. Que Google respete el espacio libre al encuadrar se comprueba en el teléfono.
- No se ha probado en el teléfono. Lo primero: Ruta del banco → Mapa → «Dónde pararme».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/hoy/java/…/MarcaParate.kt` | **Nuevo.** El dibujo de la marca «Párate aquí» y dónde cae el punto |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | La marca en el punto; el área más visible; la tarjeta compacta con «Ver nombres»; el espacio libre sigue a las capas de arriba y abajo, y el encuadre va después de medir la tarjeta; botones del mismo ancho que se achican; sin «N paradas sin ubicación» en «Dónde pararme» |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | Los textos «Párate aquí», «Paradas 5 · 6 · 7», «Ver nombres» y el nuevo de la tarjeta |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` | Las pruebas de esos textos |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | La foto con los nombres abiertos |
| `PLAN-GALA.md` | §34: la marca, la tarjeta y lo que se ve; §35: la decisión de la v472 |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La marca, la tarjeta compacta y el encuadre |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v472 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
