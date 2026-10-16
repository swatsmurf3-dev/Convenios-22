# v480 · Los de mañana, también de noche

Angel instaló la v479 y apartó clientes en la noche: «Ya los estoy añadiendo y no veo la lista». Lo que
se aparta de noche es para el día siguiente, y el renglón de Hoy solo salía con apartados de hoy: en la
noche, que es cuando se apartan, Hoy no enseñaba nada. Los apartados sí estaban en Clientes (la tarjeta
«Para mañana» de «Para atender» y el grupo «PARA MAÑANA» del filtro «Escribir hoy»), pero había que
saber dónde. La especificación (`PLAN-GALA.md` §38) y la decisión (§39) se actualizaron.

## Qué cambia para el gestor

- **En Hoy, de noche**: si no te falta nadie de hoy y ya apartaste para mañana, el renglón sale y dice
  **«Para mañana · los que apartaste para el viernes 16»** con cuántos llevas. Al tocarlo, la lista con
  el grupo «PARA MAÑANA».
- **Si todavía te falta alguno de hoy** y ya apartaste para mañana: el renglón sigue con lo de hoy
  («Para escribir hoy · 5 DE 6») y abajo dice **«y 6 para mañana»**.
- **En Clientes · «Para atender»**, lo mismo: la tarjeta «Para mañana» también sale cuando ya les
  escribiste a todos los de hoy, y con pendientes de hoy dice «y 6 para mañana».
- En la lista, si ya les escribiste a todos los de hoy: «Ya les escribiste a todos · 6 para mañana».
- No cambia: el número del filtro sigue siendo el de hoy («Escribir hoy 0» en la noche); al abrirlo, la
  lista dice «Nadie para hoy · 6 para mañana» y los enseña en su grupo.

## Interruptores

Ninguno nuevo. `Gala.ESCRIBIR_MANANA` en false apaga todo «Escribirle mañana», como en la v479.

## Cómo se comprobó

- JUnit:
  - `EscribirMananaTest.deNoche` (nueva): con pendientes de hoy y de mañana; solo de mañana; todos
    los de hoy escritos con de mañana; y todos escritos sin nada de mañana;
  - `hoyYLaTarjeta` y `ningunTextoVacio` (con los textos de noche);
  - `HoyContactoTest.paraEscribirHoy`: con solo los de mañana ya hay renglón; sin nadie apartado, no.
- Se corrieron aquí antes de la compilación completa: `EscribirMananaTest` 11, `HoyContactoTest` 8,
  `ClientesGalaTest` 33, todas en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `HoyFotos_galaContactoEscribirNoche`: solo apartados para mañana, «Para mañana · 6»;
  - `HoyFotos_galaContactoEscribir`: «Para escribir hoy · y 2 para mañana · 5 DE 6»;
  - `CarteraFotos_escribirHoyNocheInicio`: la tarjeta «6 · Para mañana»;
  - `CarteraFotos_filtroEscribirHoyNoche`: «Nadie para hoy · 6 para mañana» y el grupo «PARA MAÑANA».
- `herramientas/compilar-local.py` completo **en verde** en 8.0 min: los 66 pasos que corre aquí (de los 72
  del CI), hasta el APK y su verificación, con las 565 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo que marca ya estaba),
  `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/EscribirManana.kt` | `renglon` (el renglón de Hoy, con lo de hoy o lo de mañana); «y 6 para mañana» en el renglón, la tarjeta y la lista; la tarjeta «Para mañana» también con todo lo de hoy escrito |
| `native-plugins/nucleo/java/…/HoyContacto.kt` | El renglón también con solo los de mañana |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | El renglón toma título, línea, cifra y «DE» de `EscribirManana.renglon` |
| `native-plugins/nucleo/test/…/EscribirMananaTest.kt` · `HoyContactoTest.kt` | Las pruebas de noche |
| `herramientas/fotos-paparazzi/Base.kt` · `CarteraFotos.kt` · `HoyFotos.kt` | Las fotos de noche (`ponerApartadosDeNoche`) |
| `PLAN-GALA.md` · `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Hoy y Clientes de noche |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v480 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
