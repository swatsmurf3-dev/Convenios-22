# v435 · La ficha del cliente en Gala (tercera pantalla)

Sigue el diseño «Gala» (Claude Design, 5-oct). Después de Clientes (v433) y Hoy (v434), la
**ficha del cliente**: la que se abre al tocar a alguien en Hoy, en Clientes, en la ruta o
en los pendientes. Tablero «App-Ficha» del lienzo; la especificación cerrada está en
`PLAN-GALA.md` §7.

## Qué cambia para el gestor

La ficha se abre a todo lo alto, con el fondo Gala, y corre de arriba abajo:

- **← y Editar** arriba. Arrastrarla hacia abajo también la cierra, como siempre.
- **El medallón**: las iniciales en un anillo de oro que gira despacio (con foto de la
  persona, la foto). Debajo, **el nombre** en grande y los **chips**: la zona con su color,
  «Paga los martes» y el estado cuando no está al corriente («Vencido · 7 semanas» en rosa,
  «Liquidado», «Ruta», «No contactable»).
- **La tarjeta del número de cliente**: el número grande, en letra de máquina, y un botón
  para **copiarlo** («Número copiado»). Si no tiene número, lo dice.
- **Llamar** (oro) · **Escribir** (la hoja de mensaje, como el WhatsApp de antes) · **Cómo
  llegar** (el mapa). Sin teléfono, Llamar y Escribir salen apagados y punteados; sin
  domicilio, Cómo llegar.
- **Registrar cobro · $250**, cuando se puede cobrar: el mismo diálogo de monto y nota.
- **Datos**: teléfono (834 620 0498), domicilio, día de pago con el próximo pago y desde
  cuándo es cliente (o «En ruta desde»).
- **Convenio** (no en ruta): «11 de 26 pagos · 42 %» con su barra, cuota, saldo, deuda
  total, pago inicial y, si hay, el **atraso** en rosa.
- **Pagos** (no en ruta): los últimos 5 con lo abonado arriba y «Ver los 11 pagos».
- **Mensajes recientes**: los últimos siete días con una palomita de oro los días que le
  escribiste, y «Le escribiste: jueves y hoy» (lo mismo que los puntos de Clientes).
- **Tu nota**, en grande y en cursiva.
- **Pendientes** (si hay): lo que prometió, con su fecha.
- **Fotos** de la persona y del domicilio; sin foto, «Agregar foto…» abre Editar.
- **Pendientes** (con su número) · **Compartir** · **No contactar** (o Reactivar).
- En ruta: «Sin cifras registradas · **Agregar convenio**» (abre Editar).
- **Eliminar cliente**, al final, con la misma pregunta de siempre.

### Lo que cambió respecto al diseño
- **El cobro, el convenio y los pagos se quedan.** El tablero del lienzo era de un cliente
  sin cifras; un convenio necesita su cobro, su saldo y su historial a la vista.
- **El nombre entero en serif**, sin partirlo en cursiva: el nombre llega en los dos órdenes
  y la app no sabe dónde empiezan los apellidos.
- **Sin «✓ Pin»** junto al domicilio: la ficha no recibe si tiene ubicación guardada.
- «Le escribiste: jueves y hoy» en vez de «2 veces… La última fue ayer: Recordatorio de
  visita»: la app sabe qué días se escribió, no qué tipo de mensaje fue.
- El aviso «Número copiado» sale abajo, para no tapar el medallón.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `FICHA` en false: la ficha de tres pestañas de la v432 entera (Resumen, Convenio,
  Historial y las seis acciones fijas). Su layout y su código siguen en `ClienteSheet`.
- `HOY`, `CLIENTES` y `BARRA`, como en la v434.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  6.1 min, hasta el APK (21.7 MB) y su verificación. JUnit: 434 pruebas, 0 fallas.
- `FichaGalaTest` (JUnit, 10 pruebas nuevas): «Paga los…» en plural (sábados, domingos),
  los chips de estado (con atraso manda el rosa, «No contactable» aparte), el teléfono en
  grupos de 3-3-4, los datos que no están no dejan renglón (y la zona original del no
  contactable), el plazo y su barra, las cifras del convenio (sin atraso no hay renglón de
  atraso; el «—» de la ruta no sale), el texto del cobro, los pagos a la vista (5 y «Ver los
  N pagos»; montos raros no rompen), los días de la semana y el número.
- Validadores del CI y de fuera en verde (`sin-webview` con sus 37 negativas, `marco-que-
  crece`, `raiz-de-hoja`, `cierre-diferido`, referencias, balance, silencios, hilos).
- **Fotos con Paparazzi** (`HojasFotos`): la ficha al corriente, vencida y de ruta, el
  convenio y los pagos, la semana y la nota, el final de la ficha (al corriente y de ruta) y
  el aviso de número copiado. Se corrigieron en el camino: el «\n» que salía escrito en las
  fotos vacías, la fila de botones de abajo que cortaba «No contactar» y bajaba de su sitio
  (alineada por línea base con un FrameLayout) y el aviso que tapaba el medallón.

## Límites

- **Modo Sol**: igual que en la v434, Gala se ve igual con el Sol encendido (v440).
- En Android 13 o más, al copiar el número el sistema también avisa con su propio recuadro.
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §7: la especificación cerrada de la ficha en Gala; v435 hecha; decisiones nuevas |
| `native-plugins/nucleo/java/…/FichaGala.kt` | Nuevo, puro: chips, datos, cifras del convenio, pagos a la vista, teléfono en grupos, días de la semana y textos |
| `native-plugins/nucleo/test/…/FichaGalaTest.kt` | Nuevo: 10 pruebas JUnit |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` · `FichaGalaPiezas.kt` | Nuevos: la ficha en Gala y su dibujo (anillo del medallón, su fondo, guilloché) |
| `native-plugins/nativesheet/res/layout/sheet_cliente_gala.xml` · `sheet_gala_*.xml` | Nuevos: la ficha y sus renglones (dato, cifra, pago, pendiente) |
| `native-plugins/nativesheet/java/…/ClienteSheet.kt` | Con `Gala.FICHA` infla la ficha Gala y le pasa el Bundle (también al completar en sitio); a todo lo alto; las acciones por el camino de siempre; el cobro y eliminar con los diálogos de siempre. La ficha de la v432, intacta |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `FICHA` |
| `native-plugins/gala/java/…/GalaVistas.kt` | `GalaFlujo.centrado`: renglones centrados (los chips de la ficha) |
| `native-plugins/gala/res/drawable/gala_ic_*.xml` | 7 íconos nuevos: copiar, cómo llegar, persona, casa, compartir, no contactar, reloj |
| `herramientas/fotos-paparazzi/HojasFotos.kt` · `Base.kt` | Las fotos de la ficha en Gala (5 casos nuevos) y `fotoHoja` con un paso antes de la foto |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La ficha en Gala, `FichaGala` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v435 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
