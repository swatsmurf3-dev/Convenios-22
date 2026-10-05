# v441 · El Modo Sol de Gala (la última del plan)

Sigue el diseño «Gala» (Claude Design, 5-oct). Con todas las pantallas ya en Gala (v433–v440),
el **Modo Sol** por fin hace algo: con el Sol encendido, Gala pasa de su fondo casi negro a
**papel, tinta y oro oscuro** (tablero «App-Sol»), para leer la pantalla a mediodía en la
calle. La especificación cerrada está en `PLAN-GALA.md` §13.

**Nada de lo que hace cada pantalla cambia**: mismos renglones, mismo orden, mismas acciones.
Solo el color.

## Qué cambia para el gestor

- **Herramientas → Modo Sol → Encender**: Hoy, Clientes (con el mapa), la ficha, Mensajes,
  Herramientas y sus paneles, la hoja Mensaje, el alta y la edición, el acceso y los
  pendientes se ven en papel claro (`#FFFDF8`) con letra casi negra (`#15120D`) y el oro
  oscuro (`#7A5A1E`) en los botones, los montos y lo elegido.
- Los estados conservan su color y su texto, en su versión sobre papel: **cobrado** verde,
  **vencido** rosa oscuro, **ruta** azul, lo que falta en ámbar.
- **Las joyas de las zonas** y el punto de cada gestor se oscurecen lo justo para leerse
  sobre papel (5:1 o más), cada una con su mismo matiz: «Centro» sigue siendo «Centro».
- Las barras del teléfono (la hora, la batería) salen en oscuro sobre el papel.
- **Apagarlo** devuelve Gala oscura, como siempre.

### Lo que todavía no cambia con el Sol
Lo que no es Gala sigue oscuro: los diálogos de registrar cobro y de posible duplicado, la
pregunta antes de borrar una zona, la intro, la campana de Mensajes, la cámara y el mapa para
elegir el punto.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `SOL` en false: el Modo Sol no enciende el modo noche de Android y Gala se queda oscura,
  como en la v440 (donde el Sol no cambiaba ningún color visible).
- Los demás (`ACCESO`, `PENDIENTES`, `FORMULARIO`, `MENSAJE`, `PANELES`, `MENUS`, `FICHA`,
  `HOY`, `CLIENTES`, `BARRA`), como en la v440. Con uno de ellos apagado, esa pantalla vuelve
  a la v432 y el Sol no la cambia.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  5.7 min, hasta el APK y su verificación. JUnit: 451 pruebas, 0 fallas (8 nuevas en
  `SolGalaTest`: cada tono de la paleta con su pareja, el vidrio con la misma opacidad, las
  superficies a papel, las sombras más leves, todo lo que se lee a 5:1 o más, las joyas y los
  gestores oscurecidos con su matiz).
- **Validador nuevo, `herramientas/sol-gala.py`** (fuera del CI): cada `gala_*` trae su
  versión Sol y es la que da la regla; ningún color escrito en el código Gala queda sin pasar
  por `Gala.tono`; ninguno que salió de un recurso pasa dos veces (la regla no es idempotente);
  ninguna joya se pide sin su contexto. Con `--prueba`, la prueba negativa confirma que cada
  revisión falla sobre código roto. Encontró en el camino la joya de las zonas de Hoy, que se
  pedía sin contexto y salía pálida sobre el papel.
- Validadores de fuera del CI en verde (`sin-webview`, referencias, `silencios`, `hilos`,
  `raiz-de-hoja`, `marco-que-crece`, `cierre-diferido`, `include-pisa-id`, `ciclo-de-vida`,
  `balance-kotlin`).
- **Fotos con Paparazzi y el Sol encendido de TODAS las pantallas**: a las de Hoy, Clientes y
  las hojas se agregan Herramientas (con los siete paneles y el Centro de envío), Mensajes (la
  pestaña y la hoja Mensaje en todos sus estados) y los pendientes: 54 fotos con el Sol, de
  107 en total. Las fotos sin el Sol, comparadas con las de la v440: idénticas salvo la hora
  del chip de Mensajes, el texto de diagnóstico de Permisos (depende de qué pruebas corrieron
  antes en el mismo proceso) y de 2 a 13 píxeles de suavizado en tres de Clientes.
- El arnés de fotos tumbaba al azar el filtro de zonas cuando corría dos veces en el mismo
  proceso (con y sin Sol): ahora se toma una vez por corrida (`AjustesFotos.kt`).

## Límites

- Lo que no es Gala sigue oscuro con el Sol (arriba).
- La paleta Sol sale de una regla con prueba y de la de colores del lienzo; **no se ha visto en
  un teléfono ni al sol**. Si algo no se lee en la calle, `Gala.SOL` en false la quita entera.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §13: la especificación cerrada del Modo Sol de Gala; v441 hecha; dos decisiones nuevas (§14) |
| `native-plugins/nucleo/java/…/SolGala.kt` | Nuevo: la regla del Sol (pareja de cada tono, superficies a papel, oscurecer hasta 5:1), Kotlin puro |
| `native-plugins/nucleo/test/…/SolGalaTest.kt` | Nuevo: 8 pruebas |
| `native-plugins/gala/res/values-night/colors_gala.xml` | Nuevo: los 49 colores Gala sobre papel, con los mismos nombres (escrito por `sol-gala.py` con la regla) |
| `native-plugins/gala/res/values-night/temas_gala.xml` | Nuevo: el tema Gala con los íconos de la barra de estado oscuros y la de navegación en tinta |
| `native-plugins/gala/res/values/colors_gala.xml` | Doce colores con nombre para lo que estaba escrito en los XML (la caja, la casilla, la agarradera, la onda del oro, el número, la sombra del texto…) |
| `native-plugins/gala/res/drawable/gala_*.xml` | Los íconos de línea en `@color/gala_tinta` y los fondos con los colores con nombre |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `SOL`; `modoNoche`, `esSol`, `tono` y `barrasDelSistema`; el color del gestor pide su contexto |
| `native-plugins/gala/java/…/GalaJoyas.kt` · `GalaVistas.kt` | La joya con su contexto (`color(ctx, zona)`); el fondo, el vidrio, el grupo y la semana con `Gala.tono` |
| `native-plugins/*/java/…/*Gala*.kt` · `MensajeSheet.kt` · `AjustesPanelSheet.kt` · `AjustesZonasSheet.kt` · `MapaZonasView.kt` | Cada color escrito en el código Gala por `Gala.tono`; las tres pestañas ponen los íconos de las barras con `Gala.barrasDelSistema`; el mapa sin sombra de texto con el Sol |
| `native-plugins/mensaje/res/layout/ms_mensaje_gala.xml` · `nativesheet/res/layout/sheet_cliente_gala.xml` | Sus colores escritos, por los colores con nombre |
| `native-plugins/shell/java/…/ArranqueNativo.kt` · `ShellPlugin.kt` · `ajustes/…/AjustesNativos.kt` | El modo noche del Sol por `Gala.modoNoche` (con `SOL` apagado, no se enciende) |
| `herramientas/sol-gala.py` | Nuevo validador, con prueba negativa |
| `herramientas/fotos-paparazzi/ModoSolFotos.kt` · `AjustesFotos.kt` · `MensajesFotos.kt` · `PendientesFotos.kt` | Herramientas, Mensajes y los pendientes también con el Sol; el filtro de zonas, una vez por corrida |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El Sol de Gala, el interruptor y el validador |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v441 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
