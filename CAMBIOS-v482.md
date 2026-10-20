# v482 · «Dónde pararme»: por cercanía y uno por uno

Angel pidió sugerencias para «Dónde pararme» (la ruta del banco) y eligió dos de las cuatro: «La siguiente
parada, la más cercana» (1) y «Marcar uno por uno en Ver nombres» (4). Con su ruta del 13 de octubre (29
clientes, 27 con punto), la cuenta de antes daba 8 lugares y, al tocar «Ya los gestioné», lo mandaba al
que alcanza a más aunque quedara lejos: unos 7.6 km en línea recta entre lugares; en orden de cercanía,
los mismos 8 en 4.7 km. La especificación está en `PLAN-GALA.md` §39; las decisiones pasan a §40.

## Qué cambia para el gestor

- **Todos los lugares del día a la vez.** Al abrir «Dónde pararme», el mapa enseña todos los lugares: el
  de ahorita como siempre (el área dorada y «Párate aquí»); los demás, con su área en dorado tenue y una
  etiqueta chica: «Lugar 2», «Lugar 3»… No traza calles.
- **El orden es el de la moto.** El primer lugar es el más cercano a donde estás (sin tu ubicación, el que
  alcanza a más) y cada siguiente, el más cercano al anterior. Los lugares son los mismos de antes; solo
  cambia el orden.
- **La tarjeta dice en cuál vas**: arriba, «LUGAR 1 DE 8» (en el último, «ÚLTIMO LUGAR»). Al tocar «Ya los
  gestioné» sale el más cercano y la cuenta baja: «LUGAR 1 DE 7».
- **No se reordena solo**: si te mueves o llegan datos nuevos, el lugar en que vas se queda.
- **Uno por uno en «Ver nombres».** Se ven todos los del lugar (antes, hasta 8; con más de 4, la lista
  tiene su propio scroll) y cada uno trae a la derecha **«Listo»**. Al que no gestionaste lo tocas y
  cambia a **«Se queda»** (en ámbar). El botón de abajo lo dice:
  - «Ya los gestioné» si son todos;
  - «Ya los gestioné (4 de 5)» si dejaste alguno;
  - «Dejar este lugar» si los dejaste todos.
- **Los que se quedan siguen pendientes**: entran en otro lugar si les queda cerca de otros; si no, su
  lugar va al final, para que no te mande otra vez al mismo sitio. El aviso de abajo dice «4 gestionados
  · 1 se queda», con su «Deshacer», que regresa todo.
- «Desde aquí» no cambia.

## También: el validador de la nota, roto en `main`

- `main` no compila el APK desde ayer (corridas 194 y 195): el paso «Validar los lectores de la nota
  (nota-del-gestor)» truena con `ERR_MODULE_NOT_FOUND`. No es la app ni esta versión: el PR #60 hizo que
  `netlify/lib/prompt-gestor.mjs` importe `./estrategias-cobranza.mjs`, y el validador copia ese archivo a
  otra carpeta para probarlo con el interruptor apagado; allá el «./» ya no encontraba el módulo.
- **Arreglo (una línea, en el validador):** la copia también apunta los `from './…'` a `netlify/lib`.
- Comprobado: sin el arreglo, el mismo error que en el CI; con él, 142 comprobaciones y 0 problemas. El
  resto de las validaciones de mensajes (que el CI ya ni corría) pasan.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PLAN_PARARME` en false: «Dónde pararme» de la v472 (un área a la vez, la siguiente la que alcanza a
  más, y «Ya los gestioné» marca a todos).
- Los demás, como en la v481.

## Cómo se comprobó

- JUnit:
  - `PuntosDeGestionTest` (3 pruebas nuevas): el plan tiene las mismas áreas que ir llamando a `mejor`; el
    orden sin ubicación (primero el que alcanza a más) y con el gestor junto a otro grupo; el lugar
    actual se queda primero y, si cambió, manda la cercanía; los dejados van al final, uno dejado dentro
    de un grupo no lo mueve, y si solo quedan dejados, salen;
  - `MapaRutaTest.losTextosDelPlan`: «Lugar 1 de 8», «Último lugar», «Lugar 2», el botón y el aviso según
    cuántos se marcan, sin textos vacíos.
- Se corrieron aquí antes de la compilación completa: `PuntosDeGestionTest` 10 y `MapaRutaTest` 6, en
  verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol (Paparazzi no dibuja Google Maps: se ven la
  tarjeta y «Párate aquí»):
  - `galaRutaDondePararme`: «LUGAR 1 DE 4» y «5 clientes»;
  - `galaRutaDondeSeQueda`: los nombres con «Listo» y la parada 3 en «Se queda», y «Ya los gestioné (4 de
    5)»;
  - `galaRutaDondeTrasDejar`: «4 gestionados · 1 se queda» y el lugar que sigue (las paradas 6 · 7 · 8).
- `herramientas/compilar-local.py` completo **en verde** en 8.8 min, sobre `main` con el PR #60: los 67 pasos
  que corre aquí (de los 73 del CI), hasta el APK y su verificación, con las 571 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo que marca
  ya estaba), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **El mapa real no se puede ver aquí**: Paparazzi no dibuja Google Maps. Las áreas tenues y las etiquetas
  «Lugar 2» se ven en el teléfono.
- El orden es de centro a centro en línea recta; por calles puede variar algo.
- No se ha probado en el teléfono. Lo primero: Hoy → Ruta → Mapa → «Dónde pararme», ver los lugares
  numerados, abrir «Ver nombres», dejar a uno en «Se queda» y tocar «Ya los gestioné (… de …)».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §39: la especificación; las decisiones pasan a §40, con las de esta versión |
| `native-plugins/nucleo/java/…/PuntosDeGestion.kt` | `plan`: las áreas de siempre en orden de cercanía, el actual primero y los dejados al final |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | Los textos: «Lugar 1 de 8», «Lugar 2», «Listo», «Se queda», el botón y el aviso |
| `native-plugins/nucleo/test/…/PuntosDeGestionTest.kt` · `MapaRutaTest.kt` | Las pruebas del plan y de los textos |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | Todos los lugares en el mapa, «LUGAR 1 DE 8», «Listo / Se queda» en cada nombre, el botón que dice cuántos marca, «Deshacer» que regresa al lugar y el encuadre del plan |
| `native-plugins/hoy/java/…/MarcaParate.kt` | La etiqueta tenue de los demás lugares |
| `native-plugins/gala/java/…/GalaEstado.kt` | Los que se quedan, guardados por el día |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `PLAN_PARARME` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las fotos de «Se queda» y de lo que sigue |
| `herramientas/nota-del-gestor.mjs` | La copia del prompt apunta sus `./…` a `netlify/lib` (roto en `main` desde el PR #60) |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El plan del día y el interruptor (39 nombres, 39 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v482 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
