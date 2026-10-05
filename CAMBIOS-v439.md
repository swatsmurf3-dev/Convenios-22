# v439 · Nuevo y editar cliente en Gala (séptima pantalla)

Sigue el diseño «Gala» (Claude Design, 5-oct). Después de la hoja Mensaje (v438), el
**formulario del cliente**: el alta (el botón «+» de Clientes o «Nuevo» de Hoy) y la
edición (Editar en la ficha), que son la misma hoja. Tablero «App-Nuevo» del lienzo; la
especificación cerrada está en `PLAN-GALA.md` §11.

**Ningún campo cambia, ni su orden, ni lo que se guarda.** El guardado, la cámara, el GPS,
el mapa y el escaneo son los de siempre.

## Qué cambia para el gestor

- La hoja sube con el **fondo de vidrio oscuro** y la agarradera; arriba, «ALTA DE CLIENTE»
  (o «FICHA DEL CLIENTE» al editar) y el título en grande: **Nuevo cliente** o **Editar
  cliente**.
- **Las secciones** con su título en serif, sin el número delante: Datos del cliente ·
  Condiciones del convenio · Zona y notas · Ubicación · Fotos · Escaneo.
- **Los campos** con su rótulo espaciado («NÚMERO DE CLIENTE») y cajas de vidrio más
  altas (52dp) que se marcan en oro al escribir; el cursor también es de oro. El día de pago,
  la zona y la fecha, igual.
- **Convenio · Ruta**: el elegido en oro.
- **Ubicación**: «Obtener ubicación actual», «Elegir en mapa» y el botón del mapa son de
  vidrio con su ícono de línea (sin emoji).
- **Fotos**: los dos cuadros con el ícono de la persona y de la casa; «Cámara» en vidrio.
- **Escanear convenio, PAX o Sistema Regional** con el ícono de la cámara; al revisar lo
  leído, **Aplicar** en oro y Descartar en vidrio.
- **Guardar cliente** (o Guardar cambios) en oro, más alto; Cancelar en texto tenue.

### Lo que cambió respecto al diseño
- **El orden de siempre.** El lienzo ponía «Leer de una foto» arriba y juntaba día, zona y
  domicilio en «Cuándo y dónde»; aquí los campos siguen en su orden, con su sección.
- **El día de pago sigue como desplegable** y la zona como campo que sugiere y deja
  escribir una nueva (el lienzo las dibujaba como píldoras).

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `FORMULARIO` en false: el formulario de la v432 entero (su layout y los colores de
  siempre). `EditarClienteSheet`, el camino de JS, no cambia en ningún caso.
- `MENSAJE`, `PANELES`, `MENUS`, `FICHA`, `HOY`, `CLIENTES` y `BARRA`, como en la v438.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  5.5 min, hasta el APK (21.8 MB) y su verificación. JUnit: 443 pruebas, 0 fallas.
- Validadores de fuera del CI en verde: `sin-webview`, `referencias-kotlin`,
  `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`, `raiz-de-hoja` (que sigue
  revisando el formulario), `cierre-diferido`, `include-pisa-id`, `ciclo-de-vida` y
  `balance-kotlin`.
- **Fotos con Paparazzi** (`HojasFotos`): el alta arriba y, nueva, abajo (ubicación, fotos,
  escaneo y Guardar), y la edición. Se corrigieron en el camino: «Obtener ubicación actual»,
  que salía con la letra oscura del botón verde de antes sobre el vidrio, y el rótulo de la
  edición, que decía «Alta de cliente». Las 86 fotos de todas las pantallas, comparadas con
  las de la v438: 75 idénticas; solo cambian las del formulario (y la hora del chip de
  Mensajes).
- El layout Gala tiene los mismos ids, en el mismo orden y con los mismos tipos de vista que
  el de la v432 (más el rótulo nuevo); se comprobó al generarlo.

## Límites

- **Modo Sol**: igual que en la v438, Gala se ve igual con el Sol encendido (v441).
- La cámara propia y el selector de mapa que abre el formulario siguen como estaban.
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §11: la especificación cerrada del formulario en Gala; v439 hecha; una decisión nueva (§12) |
| `native-plugins/nativesheet/res/layout/sheet_nuevo_cliente_gala.xml` | Nuevo: el formulario en Gala, con los mismos ids y tipos que `sheet_nuevo_cliente.xml` (más el rótulo de la cabecera) |
| `native-plugins/nativesheet/res/layout/gala_item_spinner.xml` | Nuevo: el renglón de los desplegables en Gala |
| `native-plugins/nativesheet/java/…/FormularioGala.kt` | Nuevo: elige los recursos de lo que la hoja pinta en caliente; en la v432 devuelve los de siempre |
| `native-plugins/nativesheet/java/…/NuevoClienteSheet.kt` | El layout Gala con `Gala.FORMULARIO` (escrito en `onCreateView`, donde lo revisa `raiz-de-hoja`); el renglón de los desplegables, el tipo, la revisión del escaneo, la galería y los colores de la fecha por `FormularioGala`; el contenedor de la hoja transparente en Gala; el rótulo al editar |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `FORMULARIO` |
| `native-plugins/gala/res/values/estilos_formulario_gala.xml` | Nuevo: los estilos del formulario en Gala (sección, rótulo, caja) |
| `native-plugins/gala/res/drawable/gala_bg_*.xml` | Nuevos: la caja de texto, el botón de oro y el de vidrio, la tarjeta, el fondo de la hoja y su agarradera |
| `herramientas/fotos-paparazzi/HojasFotos.kt` | La foto del final del alta |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El formulario en Gala y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v439 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
