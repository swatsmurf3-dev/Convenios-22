# Plan Gala · el diseño nuevo, en la app

> Especificación cerrada (CLAUDE.md §3) para llevar a Kotlin el diseño
> «Gala» que Angel aprobó el 5-oct-2026 en Claude Design. Se actualiza en
> cada versión que mueva un paso, igual que `MIGRACION.md`.
>
> Referencia visual: el lienzo «Gala» (artifact privado de Angel,
> `https://claude.ai/artifact/1uRe6DQNmqzWic9NB7sr1x`, página «app»).
> Cada pantalla de abajo cita su tablero del lienzo.

---

## 1. Qué es Gala

Fondo casi negro y cálido (`#0B0B0D`), tarjetas de vidrio (blanco al 4.5 %
con borde al 9 %), oro como único acento, joyas de color por zona y tres
letras libres (OFL):

| Letra | Para qué | Archivo |
|---|---|---|
| Instrument Serif | Títulos y cifras grandes (lo que se lee de lejos) | `gala_serif`, `gala_serif_italica` |
| Instrument Sans 400–700 | Nombres, botones y texto | `gala_sans`, `gala_sans_media`, `gala_sans_semi`, `gala_sans_negrita` |
| Geist Mono 400–500 | Números de cliente y teléfonos (lo que se dicta) | `gala_mono`, `gala_mono_media` |

Movimiento con las curvas de Material 3: entrada *emphasized decelerate*
(.05, .7, .1, 1), salida *emphasized accelerate* (.3, 0, .8, .15), toque
*standard* (.2, 0, 0, 1) con escala .96, y resorte (.34, 1.56, .64, 1) solo
en lo que «llega» (avisos, la burbuja del índice). Con las animaciones del
teléfono apagadas, Android pone las duraciones en cero solo.

Estados del cliente en Gala (mismas etiquetas de siempre, tonos para fondo
oscuro): al corriente oro `#D9C08A` sin etiqueta · vencido rosa `#F0B8B8`
`VENCIDO` · ruta acero `#9DB8E8` `RUTA` sin monto · cobrado hoy salvia
`#9CCFAF` `COBRADO`.

## 2. Cómo se lleva a Kotlin (las reglas)

1. **Pantalla por pantalla, cada una detrás de su interruptor** en
   `native-plugins/gala/java/.../Gala.kt`. La pantalla de antes queda
   completa y viva debajo: el interruptor en `false` la devuelve sin
   revertir nada (CLAUDE.md §3).
2. **Los recursos de antes no se tocan.** `cau_*` se referencia directo en
   358 XML y 178 Kotlin: un `ThemeOverlay` no los puede cambiar (ver el
   comentario de `tema/values-night/colors_convau.xml`). Gala trae recursos
   propios con prefijo `gala_` / `TextAppearance.Gala.*`.
3. **Misma Activity, mismo contrato.** Cada pantalla Gala vive dentro de la
   Activity de siempre (sin pasos nuevos de manifiesto) y recibe los mismos
   JSON. Lo que cambia es el layout y la clase que lo pinta.
4. **Lo que decide qué cliente va en qué lista es cálculo puro** en
   `nucleo/` con JUnit (CLAUDE.md §1). La geometría y el dibujo (joyas,
   vidrio, mapa, puntos) y el estado de presentación (vista elegida,
   recientes) se quedan en la pantalla.
5. **Ninguna función que pinta texto deja un hueco** (CLAUDE.md §8).

## 3. Piezas compartidas · `native-plugins/gala/`

| Pieza | Qué es |
|---|---|
| `res/font/*.ttf` | Las 8 fuentes estáticas (bajadas de Google Fonts, OFL, licencia en `res/font/LICENCIA-OFL.txt`). Van en el repo: el CI ya no depende de la red para ellas y no hay que instanciar variables (API 23–25 no eligen peso) |
| `res/values/colors_gala.xml` | Paleta Gala |
| `res/values/type_gala.xml` | `TextAppearance.Gala.*` (título, sección, nombre, texto, rótulo, número…) |
| `res/drawable/gala_*.xml` | Vidrio, campo de búsqueda, botón oro, anillo, íconos de línea |
| `res/animator/gala_toque.xml` | La escala .96 al tocar (`stateListAnimator`) |
| `Gala.kt` | Interruptores, fuentes y colores resueltos, color del gestor |
| `GalaJoyas.kt` | Un color fijo por nombre de zona (paleta joya de 38 tonos) |
| `GalaVistas.kt` | Fondo de pantalla, vidrio de grupo, puntos de la semana, flujo, entradas animadas |
| `ClientesRecientes.kt` | Los últimos 8 clientes cuya ficha se abrió, por gestor (estado de presentación) |

El CI copia `res/font` de cualquier pieza (paso «Copiar todas las piezas
nativas»): antes solo copiaba XML.

## 4. Versiones

| v | Pantalla (tablero del lienzo) | Interruptor | Estado |
|---|---|---|---|
| 433 | Base Gala · barra inferior · **Clientes** (App-Clientes, -García, -AZ, -Zona) | `BARRA`, `CLIENTES` | **Hecha** |
| 434 | Hoy: tablero, zona y ruta del banco (App-Hoy, App-Zona, App-Ruta) | `HOY` | pendiente |
| 435 | Ficha del cliente (App-Ficha) | `FICHA` | pendiente |
| 436 | Mensajes: menú, escribir y mensaje listo (App-Mensajes, App-Escribir, App-Mensaje) | `MENSAJES` | pendiente |
| 437 | Herramientas: Ajustes, paneles y zonas (App-Herramientas, App-Zonas) | `HERRAMIENTAS` | pendiente |
| 438 | Nuevo y editar cliente (App-Nuevo) | `FORMULARIO` | pendiente |
| 439 | Acceso y pendientes (App-Acceso, App-Pendientes) | `ACCESO`, `PENDIENTES` | pendiente |
| 440 | Modo Sol Gala (App-Sol), cuando todo esté en Gala | — | pendiente |

**Modo Sol mientras tanto.** Gala se ve igual con el Modo Sol encendido. Es
lo mismo que pasa hoy con el resto de la app: `tema/values-night/` no llega
al APK (el CI copia `tema/values/` y la copia genérica solo mira `res/`), así
que el Modo Sol nunca cambió los colores `cau_*` desde la v382. Se descubrió
al preparar la v433; no se corrige aquí porque encendería una paleta que
nadie ha visto en campo. La v440 trae el Sol de Gala (papel `#FFFDF8`, tinta
`#15120D`, oro `#7A5A1E`, joyas oscurecidas hasta 5:1).

## 5. v433 en detalle

### 5.1 Barra inferior (`Gala.BARRA`)

La misma `BottomNavigationView` de `sh_nav.xml` (mismos ids, mismo
`ShellNav.instalar`), vestida por código al instalarse: píldora flotante de
66 dp con 16 dp a los lados y 18 dp abajo, vidrio oscuro con borde, la
pestaña actual con fondo oro al 14 % y letra oro, íconos de línea de 1.5 dp
y Instrument Sans 11.5 sp. Las etiquetas dicen lo que dice cada pantalla:
**Hoy · Clientes · Mensajes · Ajustes** («Clientes» solo con
`Gala.CLIENTES`; «Ajustes» pasa a «Herramientas» en la v437). Se viste en
todas las pantallas a la vez para que la barra no cambie al cambiar de
pestaña.

### 5.2 Clientes · inicio (App-Clientes)

De arriba abajo, fijo arriba lo que no se desplaza:

1. **Cabecera fija**: «Clientes» (serif 48) · punto del color del gestor y
   «Cartera de Angel · 620 clientes» · botón redondo «Nuevo cliente» (anillo
   oro, 46 dp) · buscador de vidrio de 52 dp: «Buscar entre 620 clientes».
   Escribir abre la lista «Todos» ya filtrada (como la v428).
2. **Vistos hace poco**: tarjetas de 172×62 con la joya de su zona, nombre
   corto y zona; tocar abre la ficha. Sin recientes, la sección no sale.
3. **Zonas** (serif 27) con su cuenta y el selector **Mapa | Lista** (se
   recuerda la última elección en este teléfono).
   - *Mapa*: el mismo `MapaZonasView` (Voronoi desde los datos, mismas
     posiciones, mismo toque con vuelo) dibujado en Gala: cada manzana con
     la joya de su zona al 24 % sobre `#121214`, borde de la joya, nombre en
     Instrument Sans y cuántos clientes tiene en serif oro; las manzanas
     chicas, su inicial. Debajo: «Toca una zona para abrirla. El número es
     cuántos clientes tiene.»
   - **Sin ubicar en el mapa**: las zonas sin posición y «Sin zona» (que no
     es un lugar), como botones con su joya y su cuenta. «Sin zona» con
     anillo punteado ámbar.
   - *Lista*: rejilla de 2 columnas con todas las zonas (joya, nombre en dos
     renglones, cuenta) y «Sin zona» al final.
4. **Para atender** (2×2, 108 dp): **Vencidos** (agrupados por zona) ·
   **Sin mensaje** (en los últimos 7 días) · **Con pendiente** (el conteo de
   la campana; abre el panel de Pendientes) · **Por completar** (sin
   teléfono o sin zona).
5. **Todos de la A a la Z**: tarjeta con borde oro, «N clientes · con
   índice de letras».

La campana flotante no se cuelga en esta pantalla: taparía el botón de
nuevo cliente y su conteo ya está en «Con pendiente».

### 5.3 Clientes · listas (App-Clientes-AZ, -Zona)

Cabecera: ← (46 dp) · joya de la zona si es una zona · título serif 27 ·
subtítulo con la cuenta. Buscador con su texto según la lista. Dos botones
que ciclan y una ✕ cuando filtran:

- **ESTADO**: Todos → Vencidos → Activos → Liquidados → Ruta (va al filtro
  `estado` del contrato; «Ruta» ya es un estado calculado, CLAUDE.md §10).
- **MENSAJES · 7 DÍAS**: Todos → Sin mensaje → Con mensaje.

| Lista | Grupos | Índice A–Z |
|---|---|---|
| Todos | Por letra (serif 27), «#» para lo que no empieza con letra, «Sin nombre» al final | Sí, con más de 5 letras y sin búsqueda |
| Todos con Vencidos y sin búsqueda | Por zona (joya + nombre), zonas A–Z, «Sin zona» al final | No |
| Una zona | VENCIDOS y luego LOS DEMÁS · A–Z (o DE LA A A LA Z si no hay vencidos) | No |
| Por completar | SIN TELÉFONO (menos de 10 dígitos) y SIN ZONA | No |

Renglón de 64 dp en grupos de vidrio redondeados: iniciales en la joya de
su zona · nombre (Sans 15 semi) · etiqueta VENCIDO/LIQUIDADO en las listas
por zona · la zona a la derecha en las demás · **número de cliente** (Mono
13.5, el dato que más se busca) · la semana de mensajes: siete puntos, el
último es hoy (con anillo), rellenos los días que se le escribió. Tocar el
renglón **abre la ficha** (en Gala la ficha trae llamar y WhatsApp; el panel
que se abría en el renglón queda en la pantalla de antes). El «eco» de un No
contactable sale al 55 %, como siempre.

La cabecera del grupo se queda pegada arriba y la siguiente la empuja. El
índice salta a la letra y enseña una burbuja con ella. Lista vacía: tarjeta
punteada que dice qué la dejó vacía (la búsqueda, o los filtros), con el dato.

Atrás (botón o el del sistema) vuelve al inicio y quita filtros y búsqueda;
en el inicio, atrás va a Hoy como siempre (`ShellNav.atrasAHoy`).

### 5.4 Datos

| Dato | De dónde | Quién decide |
|---|---|---|
| Zonas, clientes, estado, vencidos | El contrato de siempre (`CarteraContrato.armar` → `CarteraSheet.Datos`) | `CarteraContrato` (sin cambios) |
| Filtro de estado y búsqueda | `CarteraNavegacion.cambioFiltro` (el de siempre) | `CarteraContrato` |
| Grupos, orden, letras, títulos, vacíos, conteos de «Para atender», filtro de mensajes | `ClientesGala` (nuevo, `nucleo/`, JUnit) | `ClientesGala` |
| Semana de mensajes | `iaHistorial:<clave>` de `MemoriaIA` (turnos del gestor, la clave de `MensajeCrudo.claveHistorial`) **y** `smsProgreso_<D/M/AAAA>` de `PrefsNativas` (los enviados del Centro de envío), por día local | `ClientesGala` |
| Con pendiente | `CampanaNav` (el mismo conteo de la campana) | `PendientesContrato` (sin cambios) |
| Vistos hace poco | `ClientesRecientes` (lo anota `ShellNav.fichaDirecta` al abrir una ficha desde Hoy o Clientes) | estado de presentación |
| Joya de la zona | `GalaJoyas` (hash del nombre sobre 38 tonos) | dibujo |

En el inicio no hay filtros: al volver se quitan. Abrir «Vencidos» pone
`estado = vencido`; «Ver los vencidos» desde Hoy abre esa misma lista.

### 5.5 Lo que no cambia

- El contrato de Cartera, sus espejos, la búsqueda por palabras
  (`BUSQUEDA_POR_PALABRAS`), `CarteraDirecto`, `CarteraNavegacion` y la
  compuerta.
- `CarteraSheet` con `Gala.CLIENTES = false`: idéntica a la v432 (mapa de
  relieve, renglón A–Z, colonias con panel, resumen de seis cifras).
- Las demás pantallas (salvo la barra).

### 5.6 Cómo se comprueba

- `ClientesGalaTest` (JUnit, en el CI): grupos y orden de cada lista, letras
  (Ñ, acentos, «#», «Sin nombre»), filtro de mensajes, semana desde el
  historial y desde el Centro de envío (bordes de día y zona horaria),
  conteos, títulos y vacíos nunca vacíos.
- Fotos con Paparazzi (`herramientas/fotos-paparazzi.py`): inicio con mapa,
  inicio con lista de zonas, Todos A–Z, Vencidos por zona, la zona más
  grande, Por completar y una búsqueda sin resultados.
- `compilar-local.py` completo antes de subir.

## 6. Decisiones y por qué

- **Renglón → ficha.** El diseño lo pide así y la ficha ya tiene todas las
  acciones; el panel en el renglón obligaba a dos toques para lo mismo.
- **Sin el resumen de seis cifras** en Clientes Gala: casi nunca se captura
  deuda (lo dijo Angel) y «Para atender» dice lo que sí se hace.
- **El tipo entra al ciclo de Estado como «Ruta».** Dos botones con tres
  ejes no caben; el filtro de tipo sigue en el contrato.
- **«Sin zona» fuera del mapa**: no es un lugar; en el mapa se comía una
  manzana que el dedo confundía con una colonia.
- **Fuentes en el repo** y no bajadas en el CI: desde el entorno de Claude
  Code GitHub no deja bajarlas (y las fotos de Paparazzi salían con una fuente del sistema),
  y Google Fonts da los pesos estáticos que API 23 sí sabe usar.
