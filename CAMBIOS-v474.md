# v474 · Las zonas en el mapa

Angel preguntó: «Ahora para cambiar el mapa de cartera, teniendo este Google maps, ¿puede ser más precisa
las zonas y sus divisiones?». Se le mandó la comparación con los 215 clientes del Backup: con el mosaico,
17 de los 166 clientes de la ciudad quedaban dibujados fuera de su zona; con las zonas desde cada cliente,
ninguno. Respondió «Sí hazlo y cuando acabes haz merge». La especificación está en `PLAN-GALA.md` §36; las
decisiones pasan a §37, con cuatro nuevas.

## Qué cambia para el gestor

Todo esto sale **solo en tus cuentas** (Angel y Angel Pruebas), con la llave del mapa.

- En **Clientes → Zonas → «Mapa»**, en lugar del mosaico, **el mapa de Google** con tus zonas encima.
- Cada zona se dibuja **desde las casas de sus clientes**: a cada cliente le toca el pedazo de mapa más
  cerca de él que de cualquier otro cliente, hasta 350 m. Los pedazos de una misma zona se juntan.
  - La **raya entre dos zonas** pasa justo entre sus clientes. Por fuera, la zona termina a 350 m de su
    último cliente.
  - Un cliente con la **zona equivocada** sale como una isla de su color dentro de la otra zona. Una zona
    con clientes en dos lugares sale en dos pedazos.
  - Cada zona lleva su color de siempre, a media transparencia y con su raya más oscura: debajo se ven las
    calles.
- Cada zona lleva su **etiqueta**: un punto de su color, su nombre y cuántos clientes tiene (el mismo
  número de la lista).
  - Si dos se enciman, una se corre arriba o abajo. La que se sale por un lado se corre hacia adentro.
  - La que no cabe no sale, y aparece al acercar.
- **Tocar una zona o su etiqueta abre su lista**, como antes.
- **Moverse y acercar**: arrastras para moverte y acercas con dos dedos. Mientras tocas el mapa, la página
  no se desliza.
- Abre encuadrado en la ciudad. Después se queda donde lo dejaste.
- **Abajo, las fichas** de siempre, con:
  - las zonas lejanas, a más de 10 km, como Jaumave (siguen en el mapa, pero fuera del encuadre);
  - las zonas sin ningún cliente con ubicación;
  - «Sin zona», al final.
  - El rótulo dice qué hay: «Fuera de la ciudad», «Sin ubicar en el mapa» o «Fuera de la ciudad y sin
    ubicar».
- El mapa mide 5 de alto por 4 de ancho, como la maqueta. Nunca pasa de 6 décimos de la pantalla: siempre
  queda página para deslizar.
- **Sin llave, sin los servicios de Google o si algo falla**: el mosaico de siempre. Los demás gestores
  también ven el mosaico.
- **No hace**: no usa los límites oficiales de las colonias, no cambia la zona de nadie y no tiene ajustes.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ZONAS_EN_MAPA` en false: el mosaico de la v473 para todos.
- Los demás, como en la v473.

## Cómo se comprobó

- JUnit, `ZonasPrecisasTest` (11 pruebas):
  - la mediatriz entre dos zonas y la zona de un punto tocado;
  - la celda llega a 350 m;
  - entre dos de la misma zona no hay raya;
  - la isla;
  - la zona lejana queda fuera del encuadre;
  - el recuadro del resumen es el de las celdas;
  - dos cargas con los mismos clientes son iguales (un pago registrado no recalcula);
  - quién entra (sin zona, sin punto, punto en 0, coordenadas en texto);
  - dónde va cada etiqueta;
  - vacío y rótulos;
  - 700 clientes en poco tiempo.
- Se corrieron aquí antes de la compilación completa: 11 de 11 en verde. Las celdas de 700 clientes
  tardaron 33 ms en esta máquina.
- La prueba de las etiquetas falló una vez, y con razón: correrlas media etiqueta no alcanzaba para
  separar dos a la misma altura. Ahora se corren una etiqueta completa.
- Fotos de Paparazzi nuevas, revisadas en normal y en Modo Sol. Paparazzi no dibuja Google Maps: la foto
  pinta las zonas solas sobre el tono del mapa, con casas inventadas.
  - `zonasEnElMapa`: 11 zonas con sus rayas, una isla de Centro dentro de Mainero y las 11 etiquetas sin
    encimarse; la más larga, «Vamos Tamaulipas Poniente», corrida hacia adentro.
  - `zonasEnElMapa_fichas`: «Fuera de la ciudad y sin ubicar», con Jaumave · 18, Hidalgo Oriente · 23 y
    Sin zona · 5.
  - En la primera versión de la foto, con solo esconder las etiquetas que se encimaban, salían 6 de 11.
    Por eso ahora se corren antes de esconderse.
- `herramientas/compilar-local.py` completo **en verde** en 6.9 min: los 64 pasos que corre aquí (de los
  70 del CI), hasta el APK y su verificación, con las 545 pruebas JUnit (43 clases). La primera corrida
  falló porque los archivos nuevos todavía no estaban en git (`compilar-local` usa `git ls-files`): se
  agregaron y la segunda salió en verde.
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes`,
  `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **El mapa real no se puede ver aquí**: Paparazzi no dibuja Google Maps. Las fotos enseñan el dibujo de
  las zonas, las etiquetas y las fichas; el mapa de debajo se ve en el teléfono.
- **La precisión es la de las coordenadas** de los clientes (`domLat`/`domLng`, las de
  `Cliente_CreditoCU` que pone la carga). Un cliente sin coordenada no se dibuja. Una zona sin ninguna va
  a las fichas.
- **Las celdas se calculan en su hilo**: al abrir, las etiquetas pueden salir un momento antes que los
  colores.
- El mapa de Google va dentro de una página que se desliza. Al pasar por debajo del buscador puede
  cortarse en seco en vez de desvanecerse como lo demás.
- No se ha probado en el teléfono. Lo primero: Clientes → Zonas → «Mapa», y revisar:
  - que salgan los colores de las zonas;
  - moverse y acercar;
  - tocar una zona.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §36: la especificación (con las etiquetas, el tamaño y los dos tiempos); §37: cuatro decisiones nuevas |
| `native-plugins/nucleo/java/…/ZonasPrecisas.kt` | **Nuevo.** Quién entra, la celda de cada cliente y sus rayas, las zonas con su etiqueta, en la ciudad o lejos, el recuadro, la zona de un punto, dónde va cada etiqueta y el rótulo de las fichas |
| `native-plugins/nucleo/test/…/ZonasPrecisasTest.kt` | **Nuevo** |
| `native-plugins/nucleo/java/…/CarteraContrato.kt` | `claveZona` pasa a `internal`: la usa `ZonasPrecisas` |
| `native-plugins/cartera/java/…/ZonasDibujo.kt` | **Nuevo.** Las celdas y las rayas con Canvas, y la etiqueta |
| `native-plugins/cartera/java/…/ZonasTeselas.kt` | **Nuevo.** Las zonas como capa de teselas del mapa de Google |
| `native-plugins/cartera/java/…/ZonasMapaGala.kt` | **Nuevo.** El MapView, la capa, las etiquetas, el toque, el encuadre, el ciclo de vida, las celdas en su hilo y la foto sin mapa |
| `native-plugins/cartera/java/…/ZonasMapaMarco.kt` | **Nuevo.** El alto (5 por 4, hasta 6 décimos de la pantalla) y el arrastre que la página no se roba |
| `native-plugins/cartera/java/…/CarteraGala.kt` | El mapa de Google o el mosaico; las fichas con su rótulo; el ciclo de vida del mapa |
| `native-plugins/cartera/java/…/CarteraSheet.kt` | onStart, onResume, onPause, onStop y onLowMemory llegan al mapa |
| `native-plugins/cartera/res/layout/cr_cartera_gala.xml` | `crgMapaGoogle`, encima del mosaico |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `ZONAS_EN_MAPA` |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` · `Base.kt` | La foto `zonasEnElMapa`; cada prueba empieza con el mosaico |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Las zonas en el mapa, `ZonasPrecisas` y el interruptor (36 nombres, 36 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v474 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
