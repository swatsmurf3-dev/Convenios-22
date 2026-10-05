# v437 · Los paneles de Herramientas en Gala (quinta pantalla)

Sigue el diseño «Gala» (Claude Design, 5-oct). Después de las dos listas de Mensajes y
Herramientas (v436), **todo lo que abren**: Gestionar zonas (con el agrupamiento por
cercanía), Plantillas de WhatsApp, Firma y contacto, Avisos, Permisos, Mi cuenta y el
**Centro de envío** con su filtro de zonas. Tablero «App-Zonas» del lienzo; la especificación
cerrada está en `PLAN-GALA.md` §9.

Todos son la misma pantalla pintando lo que manda la app, así que cambian juntos, con un solo
interruptor. **Ningún panel cambia de campos, de orden ni de acción**: lo que se guarda, lo
que pregunta antes y lo que hace cada botón es lo de siempre.

## Qué cambia para el gestor

- **Arriba**: el botón redondo para volver, el nombre de la sección de donde viene
  («CARTERA», «ESTE TELÉFONO», «TU CUENTA», «LA JORNADA», «CÓMO SE ESCRIBEN») y el título en
  grande con la cola en cursiva: «Gestionar *zonas*», «Centro *de envío*», «Mi *cuenta*».
- **Las cajas de texto** son de vidrio y el borde se pone en oro mientras escribes; el cursor
  también es de oro. En las plantillas, los datos para insertar (Nombre, Cuota, Día de
  pago…) son píldoras y «Restaurar» va junto a su plantilla.
- **Los botones**: el principal en oro (Agregar zona, Guardar, Cambiar contraseña,
  Generar…), los demás de vidrio y los que borran en rosa.
- **Las zonas** van juntas en un grupo, cada una con su **joya** (la inicial en el color de
  la zona, el mismo de Clientes) y su **bote** para borrarla, con la misma pregunta de antes.
- **Avisos**: cada aviso en su tarjeta con el interruptor en oro.
- **Permisos**: el diagnóstico en recuadros oscuros en letra de máquina.
- **El Centro de envío**: la cifra grande («0 /44 elegidos») con su barra en oro, la puerta
  «Zonas · Todas», la lista de pendientes con su casilla y el **dinero en la columna de la
  derecha**, los mensajes generados en tarjetas con su caja y sus botones (Mandar en oro), y
  el botón de mandar que aparece abajo al bajar por la lista.
- **El filtro de zonas** del Centro sube como hoja de vidrio: «FILTRA LA LISTA, NO ELIGE
  CLIENTES», cada colonia con su joya y cuántos pendientes trae, y «Ver 12 pendientes» en oro.
- **Los avisos de resultado** («Zona agregada», un error) salen arriba en una tarjeta del
  color de lo que pasó: verde salvia si salió, rosa si falló, ámbar si es un aviso.
- Las preguntas antes de borrar o cambiar algo son las de siempre, con los botones en oro.

### Lo que cambió respecto al diseño
- **Los mismos campos de siempre.** El lienzo de Zonas dibujaba una franja «Junta colonias
  vecinas» y un contador de letras que la app no tiene; se pintan los campos que arma la app
  (el agrupamiento por cercanía sigue en su botón de siempre).
- **El rótulo en oro** en todos los paneles (el lienzo de Zonas lo ponía en verde agua).

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PANELES` en false: los paneles de la v432 enteros (`AjustesCampos`, la barra de título,
  el filtro de zonas de antes y el tema de siempre). Su código y sus layouts siguen ahí.
- `MENUS`, `FICHA`, `HOY`, `CLIENTES` y `BARRA`, como en la v436.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  6.7 min, hasta el APK (21.8 MB) y su verificación. JUnit: 443 pruebas, 0 fallas.
- Validadores de fuera del CI en verde: `referencias-kotlin`, `referencias-xml`,
  `silencios`, `hilos`, `marco-que-crece`, `raiz-de-hoja`, `cierre-diferido`,
  `include-pisa-id`, `ciclo-de-vida` y `balance-kotlin`.
- `PanelesGalaTest` (JUnit, 3 pruebas nuevas): el rótulo de cada panel sale de la sección de
  su fila en las listas de siempre, uno que no está en ninguna dice «Herramientas» (nunca
  vacío), y el título se parte en su parte recta y su cola en cursiva (una palabra va
  entera; espacios de más y vacío no rompen).
- **Fotos con Paparazzi** (`AjustesFotos`): los siete paneles en Gala, más cuatro nuevas: el
  Centro mandando (la tarjeta del cliente en turno con su mensaje, Guardar y Mandar, y los
  siguientes con su dinero), el mismo más abajo con el botón de mandar en el relevo, el
  filtro de zonas encima del panel y la pregunta antes de borrar una zona. Las 81 fotos de
  todas las pantallas, comparadas con las de la v436: solo cambian los paneles (en las demás,
  diferencias de suavizado de letra, de menos de 10 % en unos cientos de puntos).

## Límites

- **Modo Sol**: igual que en la v436, Gala se ve igual con el Sol encendido (v441).
- Un tipo de campo nuevo se escribe en los dos renderizadores mientras viva el interruptor.
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §9: la especificación cerrada de los paneles en Gala; v437 hecha; decisiones nuevas (§10) |
| `native-plugins/nucleo/java/…/PanelesGala.kt` | Nuevo, puro: el rótulo de cada panel (la sección de su fila) y el título partido en recto y cursiva |
| `native-plugins/nucleo/test/…/PanelesGalaTest.kt` | Nuevo: 3 pruebas JUnit |
| `native-plugins/ajustes/java/…/AjustesCamposGala.kt` | Nuevo: los mismos tipos de campo que `AjustesCampos`, en Gala, con los mismos campos vivos |
| `native-plugins/ajustes/res/layout/aj_panel_gala.xml` · `aj_zonas_gala.xml` | Nuevos: el panel y el filtro de zonas en Gala |
| `native-plugins/ajustes/java/…/AjustesPanelSheet.kt` | Con `Gala.PANELES`: su tema, su layout, la cabecera (volver, rótulo, título) y `AjustesCamposGala`; la franja por el renderizador que toca. El camino de la v432, intacto |
| `native-plugins/ajustes/java/…/AjustesZonasSheet.kt` | Con `Gala.PANELES`: la hoja de vidrio, la joya de cada colonia y el botón en oro |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `PANELES` |
| `native-plugins/gala/res/values/temas_gala.xml` | Nuevo: `Theme.ConvAU.Gala` (el oro para cursor, selección, casillas y diálogos) |
| `native-plugins/gala/res/drawable/gala_ic_basura.xml` | Ícono nuevo: el bote para borrar una zona |
| `herramientas/fotos-paparazzi/AjustesFotos.kt` · `Base.kt` | Fotos del Centro mandando (arriba y con el relevo), del filtro de zonas y de la pregunta antes de borrar; el panel se monta con su tema; `fotoHoja` sobre cualquier Activity |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los paneles en Gala, `PanelesGala` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v437 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
