# v480 · Apartados de una vez, hasta que los quites

Angel instaló la v479 y apartó clientes en la noche: «Ya los estoy añadiendo y no veo la lista». Lo que se
apartaba de noche era para el día siguiente y, en la noche, Hoy no lo enseñaba. Luego pidió: «Que salgan
siempre no al día siguiente, hasta que yo los borre». La especificación (`PLAN-GALA.md` §38) y la decisión
(§39) se actualizaron.

## Qué cambia para el gestor

- **Salen de una vez**: en cuanto tocas «Escribirle mañana» en la ficha, el cliente sale en «Para escribir
  hoy»: el renglón de Hoy, la tarjeta de «Para atender» y el filtro «Escribir hoy». Ya no hay que esperar
  al día siguiente.
- **Se quedan hasta que tú los quites**:
  - uno por uno, con «Quitar» en su ficha;
  - todos juntos, con **«Quitar a todos»** al final de la lista (antes «Quitar a todos los de hoy»), que
    pregunta antes: «¿Quitar a los 6 de la lista?».
- **Escribirles no los saca**:
  - cuentan en «ya les escribiste» («Te faltan 4 de 6»);
  - su renglón lo dice: el de hoy con su marca («WhatsApp 10:32») y apagado, como tachado en el
    cuaderno; el de días antes, «Descansa hasta…»;
  - su ficha sigue diciendo «Para escribirle … · Quitar».
- Ya no salen «DE AYER», el grupo «PARA MAÑANA» ni la línea «Ya les escribiste a 3 · están en «Escritos
  hoy»»: todos van en la misma lista, por zona.
- El número del filtro («Escribir hoy 8») cuenta a todos los de la lista.

## Interruptores

En `native-plugins/nucleo/java/mx/controla/convau/EscribirManana.kt`:
- `HASTA_QUITARLO` en false: la v479 (salen el día que les toca, se van al escribirles, los de antes con
  «DE AYER» y «PARA MAÑANA» al final), y de noche el renglón de Hoy dice «Para mañana».
- `Gala.ESCRIBIR_MANANA` en false apaga todo «Escribirle mañana», como en la v479.

## Cómo se comprobó

- JUnit. Los dos caminos tienen sus pruebas (las funciones reciben `hasta`):
  - `EscribirMananaTest.hastaQuitarlo` (nueva): apartado de noche para mañana ya va en la lista; el de
    antes, sin etiqueta; el ya escrito sigue en la lista y cuenta como escrito; la vista, el recado y lo
    de antes de apartarlo no cuentan; las cuentas; «Quitar a todos» y su pregunta;
  - `ClientesGalaTest.escribirHoyHastaQuitarlo` (nueva): todos los apartados por zona, también el ya
    escrito, sin «DE AYER» ni «PARA MAÑANA», y el botón «Quitar a todos»;
  - `HoyContactoTest.paraEscribirHoy`: el renglón cuenta a todos desde que se apartan;
  - las de la v479 (`dondeVa`, `escritosDeHoy`, `lasCuentas`, `laLista`, `ClientesGalaTest.escribirHoy`)
    siguen, con `HASTA_QUITARLO` en false, y `deNoche` prueba el renglón de noche de ese camino.
- Se corrieron aquí antes de la compilación completa: `EscribirMananaTest` 12, `ClientesGalaTest` 34,
  `HoyContactoTest` 8, `MarcasHoyTest` 12, todas en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `HoyFotos_galaContactoEscribirNoche`: apartados esta noche, ya en Hoy: «Para escribir hoy · 6 DE 6»;
  - `CarteraFotos_filtroEscribirHoy` y `…Abajo`: los 8 apartados por zona («Te faltan 7 de 8»), con
    «Apartado anoche», «Apartado hoy» y «Descansa hasta…», y al final «Quitar a todos»;
  - `CarteraFotos_escribirHoyInicio`: la tarjeta «7 de 8 · Para escribir hoy · ya le escribiste a 1».
- `herramientas/compilar-local.py` completo **en verde** en 7.4 min: los 66 pasos que corre aquí (de los 72
  del CI), hasta el APK y su verificación, con las 567 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo que marca ya estaba),
  `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- En las fotos, a quien se le escribió «hoy» sale con «Descansa hasta…» y no con su marca de hoy: las
  fotos tienen la fecha fija del 5 de octubre y la marca de hoy se compara con el reloj de verdad. En el
  teléfono sale su marca («WhatsApp 10:32») con el renglón apagado.
- No se ha probado en el teléfono. Lo primero: apartar a uno en la ficha y verlo de una vez en Hoy y en
  «Escribir hoy»; escribirle y ver que se queda; «Quitar a todos».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/EscribirManana.kt` | `HASTA_QUITARLO`; `cuando`, `escritoHoy`, `estado` y `resumen` con `hasta`; `Estado.enLista`; «Quitar a todos» y su pregunta; `renglon` y los textos de noche del camino de la v479 |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | El filtro deja pasar a los de la lista (`enLista`); `Criterios.hastaQuitarlo`; sin la línea de los escritos y con «Quitar a todos» |
| `native-plugins/nucleo/java/…/HoyContacto.kt` | El renglón con cualquier apartado |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | El renglón toma sus textos de `EscribirManana.renglon` |
| `native-plugins/cartera/java/…/CarteraGala.kt` | «Quitar a todos» quita a todos los de la lista |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | La ficha sigue «apartado» mientras esté en la lista, aunque ya le haya escrito |
| `native-plugins/nucleo/test/…/EscribirMananaTest.kt` · `ClientesGalaTest.kt` · `HoyContactoTest.kt` | Las pruebas de los dos caminos |
| `herramientas/fotos-paparazzi/Base.kt` · `CarteraFotos.kt` · `HoyFotos.kt` | Las fotos de noche (`ponerApartadosDeNoche`) |
| `PLAN-GALA.md` · `MAPA-DE-LA-APP.md` · `MIGRACION.md` | «Hasta que los quites» y el interruptor `HASTA_QUITARLO` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v480 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
