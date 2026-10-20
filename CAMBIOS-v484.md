# v484 · Los gestionados ya no salen en el mapa

Angel, con la v482 instalada (20-oct): «En el mapa de ruta actualmente cuando ponga que ya gestione a un
cliente puedes hacer que desaparezca solamente del mapa, para no confundirme y organizarme mejor». Hasta
ahora, los que marcaba con «Ya los gestioné» salían tenues en «Dónde pararme» y en «Desde aquí», y en las
paradas con su color de siempre, revueltos con los que faltan. La especificación está en `PLAN-GALA.md`
§40; las decisiones pasan a §41.

## Qué cambia para el gestor

- **Desaparecen del mapa.** Al tocar «Ya los gestioné» (en «Dónde pararme» o en «Desde aquí»), esos
  clientes ya no salen en el mapa de la ruta: ni en las paradas, ni en «Dónde pararme», ni en «Desde
  aquí». En el mapa queda solo lo que te falta.
- **Solo del mapa.** En la lista de la ruta, en Hoy, en la ficha y en Clientes siguen igual. «Cerca de mí»
  tampoco cambia (es la cartera a 1 km, no la ruta).
- **Abajo dice cuántos son.** En las paradas, el botón que decía «2 paradas sin ubicación» dice también
  los gestionados: «5 gestionados ya no salen», o «5 gestionados · 2 sin ubicación». Al tocarlo pasas a
  la lista, donde están todos.
- **Si ya gestionaste a todos los que tienen ubicación**, en medio del mapa: «Ya gestionaste todas las
  paradas con ubicación. Siguen en la lista.»
- Las paradas que quedan conservan su número (el de la lista), y al abrir el mapa el encuadre junta solo
  esas.
- **«Deshacer»** los regresa al mapa, como antes. Al día siguiente vuelven todos.
- Los que solo tienen marca de hoy (escrito, WhatsApp, vista) siguen saliendo, tenues, como antes: abrir
  la ficha o escribirle no es haberlo gestionado. Los que dejaste en «Se queda» siguen pendientes y se ven.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `OCULTAR_GESTIONADOS` en false: la v482 (tenues en «Dónde pararme» y en «Desde aquí», y con su color en
  las paradas).
- Los demás, como en la v483.

## Cómo se comprobó

- JUnit, `MapaRutaTest` (2 pruebas nuevas):
  - `losGestionadosNoSalen`: con el interruptor, los gestionados no salen; el que tiene dos paradas cuenta
    una vez, el que no tiene punto sigue contando como sin ubicación y uno que no es de la ruta de hoy no
    cuenta; sin el interruptor, salen todos, como en la v482; con todos gestionados no queda ninguno;
  - `losTextosDeLosQueNoSalen`: «8 gestionados ya no salen», «8 gestionados · 2 sin ubicación», lo que lee
    TalkBack y el aviso de todas gestionadas, sin textos vacíos; sin gestionados, el texto de antes.
- Se corrió aquí antes de la compilación completa: `MapaRutaTest`, 8 pruebas en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol. Paparazzi no dibuja Google Maps: se ven el botón
  de abajo y el aviso, no los puntos (qué puntos salen lo prueba JUnit).
  - `galaRutaMapaGestionados`: «Ya los gestioné» en «Dónde pararme» y, de vuelta en las paradas,
    «5 gestionados · 2 sin ubicación»;
  - `galaRutaMapaTodasGestionadas`: el aviso en medio del mapa y «12 gestionados · 2 sin ubicación»;
  - `galaRutaMapa`, la de antes: sigue diciendo «2 paradas sin ubicación».
- `herramientas/compilar-local.py` completo **en verde** en 10.2 min: los 67 pasos que corre aquí (de los 73
  del CI), hasta el APK y su verificación, con las 573 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo mismo que
  marcaba antes del cambio), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **El mapa real no se puede ver aquí**: que los puntos se vayan se ve en el teléfono.
- Al que marcaste por error lo regresa «Deshacer», en ese momento; después ya no sale en el mapa hasta el
  día siguiente (sigue en la lista). Era igual en «Dónde pararme» desde la v470: ahí ya no entraba en la
  cuenta.
- No se ha probado en el teléfono. Lo primero: Hoy → Ruta → Mapa → «Dónde pararme» → «Ya los gestioné» y
  luego «Ver paradas»: esos puntos ya no están y abajo dice cuántos son.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §40: la especificación; las decisiones pasan a §41, con las de esta versión |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | `enMapa`: qué paradas salen en el mapa y cuántas no; el texto de abajo, lo que lee TalkBack y el aviso de todas gestionadas |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` | Las pruebas de `enMapa` y de los textos |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | Las paradas, «Dónde pararme» y «Desde aquí» sin los gestionados; el botón de abajo, el aviso y el encuadre |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `OCULTAR_GESTIONADOS` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las dos fotos nuevas |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los gestionados fuera del mapa y el interruptor (40 nombres, 40 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v484 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
