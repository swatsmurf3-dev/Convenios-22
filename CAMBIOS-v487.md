# v487 · El último abono en la ficha

Angel (22-oct): «En las fichas de los clientes puedes poner también el último día que pago el cliente, así
los de mi ruta de día a día puedo ver cuándo fue que abono». El último abono ya llegaba con los archivos
del banco (`fechaUltAbono` e `importeUltAbono`), pero ninguna pantalla lo enseñaba. La especificación está
en `PLAN-GALA.md` §43; las decisiones pasan a §44.

## Qué cambia para el gestor

- En la ficha, en la tarjeta **«Del banco»**, debajo de requerido, sugerido y días de atraso, un renglón
  nuevo: **«Último abono: $500, el mié 15 oct (hace 7 días)»** («(hoy)» y «(ayer)» cuando toca).
- Siempre con su importe: la fecha sola no es pago (el banco a veces pone la de una gestión con $0). Si el
  banco no trae un abono con importe: «Sin abonos en los datos del banco».
- Si un cliente solo tiene el abono, sin cifras, la tarjeta sale con ese renglón.
- Es lo que trajo la última carga de los archivos del banco: el abono de hoy sale cuando se cargan los
  archivos nuevos.
- No cambian la fecha de arriba («datos del 3 oct», la de las cifras), «Compartir» ni los convenios (sus
  pagos ya salen en su historial).

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ULTIMO_ABONO` en false: la tarjeta «Del banco» de la v486, sin el último abono.
- Los demás, como en la v486.

## Cómo se comprobó

- JUnit, `FichaConsultaTest.ultimoAbono` (nueva): «hace 7 días», «(ayer)», «(hoy)» y una fecha de otro
  mes; la fecha sin importe o con 0 no es abono; AAAA-MM-DD y D/M/AAAA; una fecha que aún no llega va sin
  «hace»; la tarjeta con solo el abono; sin la hora, `banco` queda como antes (lo usa «Compartir»).
- Se corrió aquí antes de la compilación completa: `FichaConsultaTest`, en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol: `fichaGalaConsultaHistorial` (la tarjeta «Del
  banco» con «Último abono: $500, el … (hace 3 días)»).
- `herramientas/compilar-local.py` completo **en verde** en 7.3 min: los 67 pasos que corre aquí (de los 73
  del CI), hasta el APK y su verificación, con las 578 pruebas JUnit (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo mismo que
  marcaba antes), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- El abono es el de los archivos del banco: el de hoy no sale hasta la siguiente carga.
- No se ha probado en el teléfono. Lo primero: abrir la ficha de un cliente de la ruta y bajar a «Del
  banco».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §43: la especificación; las decisiones pasan a §44, con la de esta versión |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `ultimoAbono` y `SIN_ABONO`; `banco` con `ahora` trae el abono |
| `native-plugins/nucleo/test/…/FichaConsultaTest.kt` | La prueba del último abono |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | El renglón del último abono en «Del banco» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `ULTIMO_ABONO` |
| `herramientas/fotos-paparazzi/HojasFotos.kt` | El cliente de la foto trae su último abono |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El último abono y el interruptor (43 nombres, 43 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v487 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
