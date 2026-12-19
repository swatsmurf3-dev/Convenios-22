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
| `GalaEstado.kt` | Los últimos 8 clientes cuya ficha se abrió, por gestor, y la vista de zonas elegida (estado de presentación) |

El CI copia `res/font` de cualquier pieza (paso «Copiar todas las piezas
nativas»): antes solo copiaba XML.

## 4. Versiones

| v | Pantalla (tablero del lienzo) | Interruptor | Estado |
|---|---|---|---|
| 433 | Base Gala · barra inferior · **Clientes** (App-Clientes, -García, -AZ, -Zona) | `BARRA`, `CLIENTES` | **Hecha** |
| 434 | Hoy: tablero, zona y ruta del banco (App-Hoy, App-Zona, App-Ruta) | `HOY` | **Hecha** |
| 435 | Ficha del cliente (App-Ficha) | `FICHA` | **Hecha** |
| 436 | Mensajes y Herramientas: las dos listas (App-Mensajes, App-Herramientas) | `MENUS` | **Hecha** |
| 437 | Los paneles de Herramientas: zonas, avisos, permisos, cuenta, plantillas, firma y Centro de envío (App-Zonas) | `PANELES` | **Hecha** |
| 438 | La hoja Mensaje: escribir y mensaje listo (App-Escribir, App-Mensaje) | `MENSAJE` | **Hecha** |
| 439 | Nuevo y editar cliente (App-Nuevo) | `FORMULARIO` | **Hecha** |
| 440 | Acceso y pendientes (App-Acceso, App-Pendientes) | `ACCESO`, `PENDIENTES` | **Hecha** |
| 441 | Modo Sol Gala (App-Sol), cuando todo esté en Gala | `SOL` | **Hecha** |
| 442 | Clientes: el último mensaje con palabras y WhatsApp en el renglón (lo pidió Angel al ver la v441) | `MENSAJE_EN_TEXTO`, `WHATSAPP_EN_RENGLON` | **Hecha** |
| 443 | Hoy: WhatsApp en vez de llamar en la zona, y en cada parada de la ruta del banco (lo pidió Angel) | `WHATSAPP_EN_HOY` | **Hecha** |
| 444 | Elegir entre WhatsApp y WhatsApp Business al abrir (lo pidió Angel) | `ELEGIR_WHATSAPP` | **Hecha** |

**Modo Sol hasta la v440.** Gala se veía igual con el Modo Sol encendido.
Es lo mismo que pasa con el resto de la app: `tema/values-night/` no llega
al APK (el CI copia `tema/values/` y la copia genérica solo mira `res/`), así
que el Modo Sol nunca cambió los colores `cau_*` desde la v382. Se descubrió
al preparar la v433; no se corrige porque encendería una paleta que nadie ha
visto en campo. La v441 trae el Sol de Gala (§13).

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

## 6. v434 en detalle · Hoy (`Gala.HOY`)

La misma `HoySheet`, el mismo contrato (`cabecera`, `secciones`, `vacio`,
`textoMas`, `rutaJson`), la misma `HoyNavegacion`, `HoyDirecto` y su
compuerta. Con `Gala.HOY`, `HoySheet` infla `hy_hoy_gala.xml` y la pinta
`HoyPantallaGala`; con `false`, el tablero de panal de la v432 entero.

Tres niveles en la misma pantalla, como hoy (estado de presentación):
**tablero → zona** y **tablero → ruta del banco**. Atrás (botón o el del
teléfono) regresa al tablero; en el tablero, atrás pregunta «¿Salir de
Convenios?» como siempre (v426).

### 6.1 Tablero (App-Hoy)

Todo se desplaza; de arriba abajo:

1. **Cabecera**: anillo con la inicial del gestor (su color) · «Buenos
   días, Angel» (5:00–11:59 días, 12:00–18:59 tardes, si no noches) · la
   conexión: «Conectado» con punto salvia, o «Sin conexión · ves lo
   guardado en el teléfono» con punto ámbar (`.info/connected` de
   `FirebaseNativeBridge`, se repinta cuando cambia) · la **campana** (46 dp,
   vidrio) con el conteo de pendientes en una insignia oro; abre el panel
   de Pendientes. Con `Gala.HOY` la pantalla es `CampanaNav.Propia`: no
   lleva la campana flotante.
2. «LUNES · 5 DE OCTUBRE» (de la cabecera) · «Hoy te esperan» · **N**
   (serif 116, cuenta de 0 a N al abrir) · «clientes» (cursiva oro). N =
   los clientes cuyo día de pago es hoy: por cobrar + cobrados + de ruta
   (los vencidos de otros días no). Si N no cabe a lo ancho (letra grande
   del teléfono), baja de tamaño.
3. **Tarjeta de avance**: anillo «6 DE 18» (cobrados de N) y renglones:
   Cobrados (salvia) · Por cobrar (oro) · De ruta (acero, solo si hay) ·
   Vencidos de otros días (rosa, solo si hay; al tocarlo abre Clientes →
   Vencidos, lo mismo que «Ver los vencidos» de antes).
4. **Atajos**: Ruta (con su número; solo si llegó ruta del banco) · Nuevo
   (el formulario de siempre) · Escribir (pestaña Mensajes) · Buscar
   (Clientes con el buscador abierto).
5. **Zonas de hoy** y «N zonas»: renglones en un grupo de vidrio: joya con
   la inicial, nombre, «N clientes», barra de avance (cobrados de la zona,
   en su color) y a la derecha cuántos faltan con «POR VER», o «✓ LISTA»
   (el renglón al 50 %). Orden: primero las que tienen pendientes, A–Z;
   luego las listas, A–Z; «Sin zona» al final de su grupo. Las zonas solo
   llevan clientes de hoy: los 5 vencidos de otros días que el tablero de
   antes metía en sus zonas quedan en su renglón de la tarjeta (en
   Clientes salen todos, agrupados por zona).
6. **Día vacío** (el `vacio` del contrato): su título y su detalle en vez
   de la cifra, sin tarjeta ni zonas. Sin clientes hoy pero con vencidos:
   «Hoy no hay cobros del día» y la tarjeta con solo el renglón de
   vencidos.

### 6.2 Zona (App-Zona)

← · «Lunes · día de pago» · «● ZONA» en el color de la zona · el nombre
(serif 50, hasta dos renglones) · «4/5 POR VISITAR» · el selector
**Por visitar · N | Cobrados · N** (el oro se desliza) · renglones:
iniciales en la joya de la zona, nombre, **número de cliente** (mono),
domicilio con su pin (o «Sin domicilio»), etiquetas RUTA y SIN TEL., y el
botón de llamar en oro (punteado y apagado sin teléfono). En Cobrados: ✓
salvia, nombre, número y «Cobrado hoy · $250». Tocar el renglón abre la
ficha. Cada pestaña vacía dice por qué. Los clientes van A–Z.

### 6.3 Ruta del banco (App-Ruta)

← · «RUTA DEL BANCO» · «14 paradas, *en orden*» · tres cifras: paradas ·
con cifra · sin cifra · la línea de paradas con su número de orden, el
nombre, la cifra a la derecha (o «Sin cifra»), el número de cliente,
«zona · N días» y «pago requerido» (o «el banco no la mandó»). Tocar abre
la ficha. **Sin «visitadas» ni «Siguiente parada»**: la app no guarda qué
parada se visitó, y un avance inventado engaña.

### 6.4 Datos

| Dato | De dónde | Quién decide |
|---|---|---|
| Todo lo del día | `HoyContrato` (sin cambios) → `HoySheet.Datos` | `HoyContrato` |
| N, cifras de la tarjeta, zonas de hoy y su orden, listas de la zona, paradas, saludo y textos | `HoyGala` (nuevo, `nucleo/`, JUnit) | `HoyGala` |
| Número de cliente y nombre sin el orden | La cartera nativa por `clienteId` (el boleto no los trae aparte: `meta` lleva «#número» y el nombre de la ruta lleva «7 · ») | `HoyGala` (búsqueda) |
| Conexión | `FirebaseNativeBridge` (`.info/connected`) | — |
| Pendientes | `CampanaNav.conteo()` | `PendientesContrato` |

### 6.5 Lo que no cambia

`HoyContrato`, su espejo y sus pruebas; `HoyDirecto`, `HoyNavegacion` y
la compuerta; `RutaBanco`; `HoySheet` con `Gala.HOY = false`. El texto
«Ver los N vencidos restantes en Cartera» sigue en el contrato (tiene
espejo con JS); Gala no lo enseña: lo reemplaza el renglón de vencidos.

### 6.6 Cómo se comprueba

`HoyGalaTest` (JUnit): N y cifras, zonas fusionadas y su orden, listas A–Z
de la zona, paradas con y sin cifra, saludo por hora, fecha sin año, día
vacío y textos nunca vacíos. Fotos de Paparazzi: tablero arriba y abajo,
zona (por visitar y cobrados), ruta del banco, día vacío y día sin cobros
con vencidos. `compilar-local.py` completo.

## 7. v435 en detalle · Ficha del cliente (`Gala.FICHA`)

La misma `ClienteSheet` (hoja de abajo, abierta por `ShellNav.mostrarUnaSola`
desde Hoy, Clientes o JS), el mismo Bundle (`FichaContrato` / `datosFicha`),
las mismas acciones (`onAccion` → `AccionesFicha` o JS) y el mismo
«completar en sitio» (v417). Con `Gala.FICHA` infla
`sheet_cliente_gala.xml` y la pinta `FichaHojaGala`; con `false`, la ficha de
tres pestañas de la v432 entera. La hoja se abre a todo lo alto (como hoy,
sin quedarse a la mitad), con el fondo Gala y las esquinas de arriba
redondeadas; arrastrarla hacia abajo la cierra, como siempre.

De arriba abajo (todo se desplaza; tablero App-Ficha del lienzo):

1. **←** (cierra la ficha) · **Editar** (el formulario de siempre).
2. **Medallón** de 104 dp: anillo de oro que gira despacio y las iniciales en
   serif 42; con foto de la persona, la foto. **El nombre** (serif 36,
   centrado, hasta tres renglones). **Chips**: la zona con el punto de su
   joya · «Paga los lunes» · el estado cuando no es «al corriente»:
   «Vencido · 3 semanas» (rosa), «Liquidado» (salvia), «Ruta» (acero) y
   «No contactable» (ámbar). El color nunca va solo: el chip dice su estado.
3. **Tarjeta NÚMERO DE CLIENTE**: oro oscuro con guilloché, el número en mono
   25 (baja de tamaño si no cabe) y el botón de copiar → «Número copiado».
   Sin número: «Sin número de cliente» y sin botón.
4. **Llamar** (oro; punteado y apagado sin teléfono) · **Escribir** (la hoja
   Mensaje; apagado sin teléfono, como el WhatsApp de antes) · **Cómo
   llegar** (Maps; apagado sin domicilio).
5. **Registrar cobro · $350** (solo si se puede cobrar): el diálogo de
   siempre, con la cuota puesta.
6. **Datos**: Teléfono (en grupos de 3-3-4 si tiene 10 dígitos) · Domicilio
   (y «Zona original: …» si es no contactable) · Día de pago («Lunes» y
   «Próximo pago: lun 12 oct») · Cliente desde (o «En ruta desde»). Un dato
   que no está no deja renglón.
7. **Convenio** (no en ruta): el plazo «12 de 30 pagos · 40 %» con su barra
   de oro, y Cuota semanal · Saldo pendiente · Deuda total · Pago inicial ·
   Atraso «3 semanas · $1,050» (rosa, solo si hay).
8. **Pagos** (no en ruta): los últimos 5 (fecha, nota y monto) con lo
   abonado arriba y «Ver los N pagos»; sin pagos, «Sin pagos registrados».
9. **Mensajes recientes** (últimos 7 días): siete círculos con el día (oro
   con palomita los días que se le escribió; el de hoy, en negrita) y «Le
   escribiste: jueves y hoy» (`ClientesGala.textoSemana`, lo mismo que los
   puntos de Clientes).
10. **Tu nota** (si hay): comillas de oro y la nota en serif cursiva.
11. **Pendientes** (si hay): los compromisos y notas con fecha, como en el
    Resumen de antes: en la puerta sirve leer qué prometió.
12. **Fotos**: persona y domicilio. Con foto, la foto; sin foto, el recuadro
    punteado «Agregar foto…» (abre Editar, donde se toman).
13. **Pendientes** (con su número) · **Compartir** · **No contactar** (rosa)
    o **Reactivar**.
14. En ruta: «Sin cifras registradas · **Agregar convenio**» (abre Editar).
15. **Eliminar cliente** (texto rosa, con la pregunta de siempre).

**Datos.** Todo lo del cliente sale del Bundle de siempre; las fotos, de las
mismas propiedades; la semana de mensajes, de `MemoriaIA` y del Centro de
envío como en Clientes. Lo que decide qué se enseña (chips, textos de día y
de cobro, renglones del convenio, pagos visibles, teléfono en grupos,
días de la semana) va en `FichaGala` (puro, `nucleo/`, JUnit); la hoja solo
pinta y avisa.

**Lo que no cambia:** `FichaContrato` y su espejo, `AccionesFicha`,
`FichaDirecta`, `FichaCompleta`, el diálogo de cobro y el de eliminar, y la
ficha de tres pestañas con `Gala.FICHA = false`.

**Cómo se comprueba:** `FichaGalaTest` (JUnit) y fotos de Paparazzi de la
ficha al corriente, vencida y de ruta (arriba y abajo), y el aviso de número
copiado.

## 8. v436 en detalle · Mensajes y Herramientas (`Gala.MENUS`)

Las dos pestañas son la MISMA `AjustesSheet` (la lista de filas que arma
`AjustesContrato` y atiende `AjustesNativos`), y pasar de una a otra repinta
la misma pantalla: por eso las dos cambian juntas, con un solo interruptor.
Con `Gala.MENUS`, `AjustesSheet` infla `aj_ajustes_gala.xml` y la pinta
`AjustesGala`; con `false`, la lista de la v432. Los paneles que abren las
filas (zonas, avisos, plantillas…) siguen como están hasta la v437, y la
hoja Mensaje hasta la v438. Ninguna fila cambia de lugar ni de acción: el
contrato es el de siempre.

**Las dos:** rótulo y título (serif 48); cada sección, su rótulo; las filas
en grupos de vidrio con su ícono en un cuadro de color, título, subtítulo y
a la derecha la flecha (si abre algo) o el botón de la fila (Vaciar,
Encender/Apagar), con la misma pregunta de siempre cuando la lleva.

**Mensajes (App-Mensajes):** «LUNES · 5 DE OCTUBRE» y el chip del horario
de contacto: «11:20 · en horario» (salvia) o «22:10 · fuera de horario»
(ámbar), con el horario legal de 8:00 a 21:00 (CLAUDE.md §11). La fila del
**Centro de envío** es una tarjeta grande: el avance de hoy («Avance de
hoy: 6 de 18 enviados»), **«12 por enviar»** en serif, una marca por
cliente de la cola (oro las enviadas), «SIGUE: Martha Patricia Castillo ·
Echeverría» y el botón **Seguir enviando**. Sin envío empezado hoy: el
subtítulo de siempre y **Empezar**. Todo abre el Centro de envío, como la
fila.

**Herramientas (App-Herramientas):** la pestaña se llama «Herramientas»
(rótulo «AJUSTES», para quien la busque con el nombre de antes; la barra de
abajo también cambia). Arriba, la tarjeta del gestor: su inicial en el
anillo de oro, el nombre, «Cartera de Angel» y la conexión (como en Hoy); y
tres cifras: **clientes** (la cartera), **zonas** (las de Gestionar zonas)
y **para hoy** (los mismos que «Hoy te esperan»).

**Datos:**

| Dato | De dónde | Quién decide |
|---|---|---|
| Filas, secciones, botones y preguntas | `AjustesContrato` (sin cambios) | `AjustesContrato` |
| Horario, avance del Centro (cuántos, cuál sigue), cifras del gestor, textos | `MenusGala` (nuevo, `nucleo/`, JUnit): el avance de `smsProgreso_<hoy>` (el de `CentroEnvio.subtituloFila`), los nombres por clave en la cartera nativa; «para hoy» con `HoyGala` | `MenusGala` |
| Conexión | `FirebaseNativeBridge` | — |

**Cómo se comprueba:** `MenusGalaTest` (horario en sus bordes, avance con
y sin envío, el que sigue, cifras y textos nunca vacíos); fotos de
Paparazzi de Mensajes (con avance y sin él) y de Herramientas.

## 9. v437 en detalle · Los paneles de Herramientas (`Gala.PANELES`)

Todo panel que abre una fila de Mensajes o de Herramientas es la MISMA
Activity (`AjustesPanelSheet`) pintando el esquema que arma
`AjustesContrato` (o `CentroEnvio`) con el renderizador `AjustesCampos`:
Gestionar zonas (y su agrupamiento por cercanía), Plantillas de WhatsApp,
Firma y contacto, Avisos, Permisos (con el diagnóstico), Mi cuenta y el
Centro de envío (con el filtro de zonas, `AjustesZonasSheet`). Por eso
cambian juntos, con un solo interruptor, y **ningún panel cambia de campos,
de orden ni de acción**: el esquema es el de siempre.

Con `Gala.PANELES`, `AjustesPanelSheet` infla `aj_panel_gala.xml` y pinta
con `AjustesCamposGala`, un renderizador hermano que entiende **los mismos
tipos de campo** y devuelve los mismos campos vivos (lo capturado viaja
igual). Con `false`, `aj_panel.xml` y `AjustesCampos` de la v432,
intactos.

**La cabecera (App-Zonas):** el botón redondo de volver (46dp, vidrio),
el rótulo de la sección donde está su fila («CARTERA», «ESTE TELÉFONO»,
«TU CUENTA», «LA JORNADA», «CÓMO SE ESCRIBEN»; se busca en las mismas
listas de `AjustesContrato`, así que sigue a la fila si un día cambia de
sección) y el título en serif 44 con la cola en cursiva: «Gestionar
*zonas*», «Plantillas *de WhatsApp*», «Firma *y contacto*», «Centro *de
envío*»; una sola palabra va entera («Avisos»). Sin barra de abajo, como
ahora: un panel es una tarea.

**Los campos, uno por uno:**

| Tipo | En Gala |
|---|---|
| `nota` | Texto tenue, 14 |
| rótulo y ayuda de un campo | Rótulo espaciado 10.5 («NUEVA ZONA») y la ayuda tenue |
| `texto` | Caja de vidrio de 52dp, radio 16, borde que se vuelve oro al escribir; chips de variable como píldoras; «Restaurar» en oro claro |
| `boton` | `primario`: oro, 56dp, radio 18 · `secundario`: vidrio · `peligro`: borde y texto rosa |
| `switch` | Tarjeta de vidrio, el interruptor en oro |
| `chips` (zonas) | Un grupo de vidrio: cada zona con su joya (la inicial en el color de la zona, el mismo de Clientes) y el bote de basura de 46dp |
| `dato` · `dato grande` | Renglón de vidrio · la cifra en serif grande con su total y la barra de avance en oro |
| `mono` | Recuadro oscuro en letra de máquina |
| `filas` | Grupo de vidrio, título, subtítulo y el dinero en serif a la derecha |
| `opciones` | Píldoras: la elegida en oro |
| `zonas` (Centro) | Renglón de vidrio «Zonas · Todas ›» |
| `casillas` | Grupo de vidrio con la casilla en oro y el dinero en serif |
| `mensajes` | Tarjeta de vidrio por cliente, su caja de texto y sus botones (Mandar en oro) |
| `relevo` | El botón de mandar abajo, en oro, sobre un degradado del fondo |
| La franja de resultado | Tarjeta de vidrio arriba; el texto en salvia (listo), rosa (error) o ámbar (aviso) |

El filtro de zonas del Centro (`AjustesZonasSheet`) pasa a hoja Gala:
fondo de vidrio oscuro, la casilla en oro, la joya de cada colonia y
«Aplicar» en oro. Las preguntas antes de una acción son los mismos
diálogos de siempre (el tema del panel los pinta en oro).

**Datos:**

| Dato | De dónde | Quién decide |
|---|---|---|
| Campos, orden, acciones, preguntas, franja | `AjustesContrato` · `CentroEnvio` (sin cambios) | ellos |
| Rótulo de cada panel y el título partido en recto y cursiva | `PanelesGala` (nuevo, `nucleo/`, JUnit) | `PanelesGala` |
| Color de la joya de una zona | `GalaJoyas` (el de Clientes) | — |

**Cómo se comprueba:** `PanelesGalaTest` (rótulo de cada panel y uno
desconocido nunca vacío; títulos de una, dos y más palabras, espacios de
más, vacío); fotos de Paparazzi de los siete paneles (las que ya existen
en `AjustesFotos` salen en Gala), del Centro mandando (con el relevo), del
filtro de zonas y de la pregunta antes de borrar.

## 10. v438 en detalle · La hoja Mensaje (`Gala.MENSAJE`)

La hoja Mensaje es UNA Activity (`MensajeSheet`) que pinta el contrato de
`MensajeHoja` (o de JS): a quién, para qué, el cliente, las secciones de
campos (Qué mandar · Cómo se escribe · Cifras · Afinar), Generar, el
mensaje que llega y Enviar/Copiar/Guardar. Los tableros «App-Escribir» y
«App-Mensaje» del lienzo son esa misma pantalla antes y después de
generar, así que van juntos con un solo interruptor. **Ningún campo
cambia, ni su orden, ni lo que hace cada botón**: el esquema es el de
siempre, y el mensaje se sigue generando, editando, copiando y enviando
por el mismo camino.

Con `Gala.MENSAJE`, `MensajeSheet` infla `ms_mensaje_gala.xml` (los mismos
ids que `ms_mensaje.xml`) con el tema `Theme.ConvAU.Gala`, y las secciones
las pinta `MensajeCamposGala`, hermano de `MensajeCampos` (los mismos tipos
de campo y los mismos campos vivos). Con `false`, la hoja de la v432
entera.

**Arriba (App-Escribir):** el botón redondo de volver y, a la derecha, el
chip del horario de contacto («11:20 · horario permitido», el de
Mensajes, `MenusGala.horario`); el rótulo «MENSAJES» y «Escribir *un
mensaje*» en serif.

**A quién y para qué:** controles segmentados, como en el lienzo: «A
quién» en vidrio (el elegido, vidrio más claro) y «PARA QUÉ» con el
elegido en oro. Entre los dos, la tarjeta del cliente: su joya con las
iniciales, el nombre y el detalle de siempre (número · convenio o ruta ·
teléfono).

**Las secciones:** tarjetas de vidrio que se pliegan como siempre; el
título en serif, el resumen de lo puesto cuando está plegada, la píldora
«2 datos» en ámbar y una flecha que gira. Dentro:

| Tipo | En Gala |
|---|---|
| `chips` | Píldoras que envuelven: la elegida en oro con su palomita (el color nunca va solo) |
| `switch` | El interruptor en oro, con su ayuda |
| `numero` | Caja de vidrio con la cifra en serif |
| `texto` | Caja de vidrio, borde de oro al escribir; «Escanear plan de pago (PAX)» con la cámara en ámbar |

**Generar:** el botón de oro a todo lo ancho; generando, se queda en oro
tenue con la barra en movimiento dentro (puede tardar 40 s). El aviso de
validación sale junto a su campo (como siempre) en una tarjeta ámbar.

**Mensaje listo (App-Mensaje):** la tarjeta de vidrio con «MENSAJE LISTO»,
el lápiz para corregir, el mensaje en letra de 17 y, debajo, **Enviar por
WhatsApp** en oro, **Copiar** en vidrio y «Guardar como plantilla» cuando
aplica.

**Lo que no se copia del lienzo:** la semana de mensajes dentro de la
hoja (el contrato no trae al cliente por su clave), la situación y la
presión como tarjetas con ícono y barras (son chips del esquema: mandan
los pools de JS, no la pantalla), «Otra versión» como botón aparte (es
Generar otra vez) y la pantalla de «Quedó en su semana» (al enviar se
abre WhatsApp, como siempre).

**Datos:** todo sale del contrato de siempre (`MensajeHoja.contrato`); el
horario, de `MenusGala`; las iniciales, de `HoyContrato.iniciales`. Nada
nuevo que calcular: no hay archivo puro nuevo.

**Cómo se comprueba:** fotos de Paparazzi de la hoja escribiendo (cliente
y número libre), con el mensaje listo, generando y con un aviso junto a
su campo; `compilar-local.py` completo.

## 11. v439 en detalle · Nuevo y editar cliente (`Gala.FORMULARIO`)

Alta y edición son la MISMA hoja (`NuevoClienteSheet`; al editar,
`FormularioNativo` le pone «Editar cliente» y quita el número), así que van
juntas con un solo interruptor. **Ningún campo cambia, ni su orden, ni lo
que se guarda**: `guardarCliente` y `limpiarForm` (CLAUDE.md §2) no se
tocan, ni `FormularioCliente`, ni la cámara, el GPS o el escaneo.

Con `Gala.FORMULARIO`, `NuevoClienteSheet` infla
`sheet_nuevo_cliente_gala.xml` (los mismos ids que `sheet_nuevo_cliente.xml`)
y lo que el código pinta en tiempo de ejecución (el tipo Convenio/Ruta, la
revisión del escaneo, los colores de la fecha y de los avisos) sale de
`FormularioGala`, que con el interruptor apagado devuelve exactamente los
recursos de la v432. `EditarClienteSheet` (el camino de JS) no cambia.

**La hoja (App-Nuevo):** fondo de vidrio oscuro con la agarradera; el
rótulo «ALTA DE CLIENTE» y el título en serif («Nuevo cliente» o «Editar
cliente», el que ponga la app) con su explicación; las secciones con su
título en serif (Datos del cliente · Condiciones del convenio · Zona y
notas · Ubicación · Fotos · Escaneo), sin el número delante.

| Pieza | En Gala |
|---|---|
| Rótulo de cada campo | Espaciado 10.5 («NÚMERO DE CLIENTE») |
| Cajas de texto, día de pago, zona, fecha | Vidrio de 52dp, radio 16, borde en oro al escribir |
| Tipo (Convenio · Ruta) | Segmentado: el elegido en oro |
| Resumen del convenio | Tarjeta de vidrio con el texto en tinta |
| Obtener ubicación · Elegir en mapa · ver en mapa | Botones de vidrio con su ícono de línea (sin emoji) |
| Fotos | Los dos cuadros con el ícono de persona y de casa; «Cámara» en vidrio |
| Escanear | Botón de vidrio con la cámara; la revisión con Aplicar en oro |
| Guardar cliente | Oro, 56dp; Cancelar en texto tenue |

**Datos:** nada nuevo que calcular; `FormularioGala` solo elige
recursos (fondos, colores, el renglón del desplegable).

**Cómo se comprueba:** fotos de Paparazzi del alta (arriba y abajo) y de
la edición; `compilar-local.py` completo.

## 12. v440 en detalle · Acceso y pendientes (`Gala.ACCESO`, `Gala.PENDIENTES`)

**Acceso (App-Acceso).** El login nuevo (`LoginSheet` con
`usarLoginNuevo`) infla `lg_login_gala.xml` con el tema Gala: los mismos
ids y tipos que `lg_login.xml`, en el mismo orden, porque `LoginSheet` y
`LoginAnimador` (la entrada escalonada, el destello de Entrar, el revelado)
los buscan por id. La marca «C · Conv·AU · COBRANZA DE CAMPO», el rótulo en
oro («Acceso de gestores», o «Cartera de Angel» cuando ya se sabe), «Inicia
tu *jornada*» en serif, las cajas de vidrio, «Recordar equipo» con su
casilla de oro, «Olvidé mi clave» en oro claro, Entrar en oro y el pie
«Servidor en línea». El horizonte de barras queda oculto. **La
autenticación, el desempate de carteras, el cambio de gestor y el revelado
no cambian** (el revelado conserva su dibujo).

**Pendientes (App-Pendientes).** El panel de la campana y los pendientes
de un cliente son Compose y toman su paleta y su letra de un solo lugar al
principio de cada pantalla: con `Gala.PENDIENTES` ese lugar entrega los
colores y la letra Gala (fondo, vidrio, tinta, oro, salvia para «Cumplió»,
rosa para «Se pasó», serif para los títulos). **Mismos renglones, mismo
orden y mismas acciones.**

**Lo que no se copia del lienzo:** el texto de bienvenida del acceso («Tu
cartera, en orden…») y, en los pendientes, la cabecera grande con «Anotar»
y las píldoras de filtro: no existen en la app.

**Cómo se comprueba:** fotos de Paparazzi del acceso, del panel del día y
de los pendientes de un cliente; `compilar-local.py` completo.

## 13. v441 en detalle · El Modo Sol de Gala (`Gala.SOL`)

**Qué es (App-Sol).** Con el Modo Sol encendido (Herramientas → Modo Sol),
las pantallas Gala pasan a **papel `#FFFDF8`, tinta `#15120D` y oro oscuro
`#7A5A1E`**: lo que se lee a mediodía en la calle. Mismo dibujo, mismos
renglones, mismas acciones; solo cambia el color.

**Cómo.** El Sol ya es el modo noche de Android (`AppCompatDelegate`,
ver `tema/values-night/colors_convau.xml`):
1. **Los recursos** (`@color/gala_*`) cambian solos con
   `gala/res/values-night/colors_gala.xml`, con los MISMOS nombres. La
   copia genérica del CI ya copia `res/values-night`.
2. **Los colores escritos en el código** (el vidrio al 4 %, los velos de
   oro, las joyas de las zonas, el color del gestor…) pasan por
   `Gala.tono(ctx, …)`, que con el Sol los cambia con `SolGala.tono`
   (puro, `nucleo/`, JUnit).
3. **Los que estaban en los XML** (íconos, cajas, la agarradera) pasan a
   recursos con nombre: los íconos de línea, de `#F3EFE6` a
   `@color/gala_tinta`.
4. **Las barras del sistema**: íconos oscuros sobre el papel
   (`Gala.barrasDelSistema` en las tres pestañas que pintan las barras;
   `values-night/temas_gala.xml` con `windowLightStatusBar` en las hojas).
   La barra de navegación va en tinta antes de la API 26 (sus íconos no se
   oscurecen ahí).

**La regla de `SolGala.tono`**, en orden: (1) los tonos de la paleta tienen
su pareja escrita a mano (tinta → tinta, oro → oro oscuro, salvia
`#1E7A45`, ámbar `#8A5A12`, rosa `#A33A48`, acero `#2F5E9E`, lila
`#5B4A9E`), y el blanco translúcido (el vidrio) pasa a tinta translúcida;
(2) el negro de las sombras se queda, a un tercio de su opacidad; (3) una
superficie oscura (luminancia < 3 %) pasa a papel entonado de oro; (4) un
tono claro que no llega a **5:1** sobre papel (las joyas, el gestor) se
oscurece conservando su matiz hasta llegar; (5) lo demás se queda. La
opacidad no cambia. `values-night/colors_gala.xml` sale de la misma regla
(`herramientas/sol-gala.py --escribir`), salvo el papel exacto y las
sombras de texto (sin sombra sobre papel).

**Lo que no cambia con el Sol:** lo que no es Gala sigue oscuro (los
diálogos de cobro y de posible duplicado, la confirmación de borrar una
zona, la intro, la campana de Mensajes, la cámara y el mapa de elegir
punto). Con un interruptor de pantalla apagado, esa pantalla vuelve a la
v432 y el Sol no la cambia (como antes).

**Interruptor.** `Gala.SOL` en false: el Sol no enciende el modo noche
(`Gala.modoNoche`, usado por los tres sitios que lo aplicaban) y Gala se
queda oscura. Es lo que el gestor veía en la v440 (el Sol no cambiaba
ningún color visible).

**Datos:** nada del negocio; `SolGala` es dibujo con prueba (contraste y
opacidad).

**Cómo se comprueba:** `SolGalaTest` (8 pruebas); `herramientas/sol-gala.py`
(cada `gala_*` con su versión Sol según la regla, ningún color suelto en el
código Gala, ningún recurso pasado dos veces por `Gala.tono`, ninguna joya
sin contexto; con prueba negativa); fotos de Paparazzi de TODAS las
pantallas con el Sol (`*ModoSolFotos`, ahora también Herramientas, Mensajes
y pendientes) y las de siempre sin cambios; `compilar-local.py` completo.

## 14. v442 en detalle · Clientes: mensajes con palabras y WhatsApp en el renglón

Lo pidió Angel al ver la v441: los siete puntos de cada renglón «no sé qué
significan», y la Cartera de antes dejaba ir a WhatsApp sin abrir la ficha.

**El último mensaje con palabras (`Gala.MENSAJE_EN_TEXTO`).** Junto al
número de cliente, en vez de los siete puntos: el globo de mensaje en oro y
el día del último mensaje de la semana, **«hoy» · «ayer» · «jue»**. Sin
mensaje en 7 días no se pinta nada (la frase completa, «Sin mensajes en 7
días» o «Le escribiste: jueves y hoy», sigue en lo que lee TalkBack). Corto
a propósito: con el botón nuevo, «Mensaje hoy» no cabía sin recortar el
número de cliente, que es lo que más se busca. La guía de días de la
cabecera de cada grupo (M M J V S D L) se oculta: sin puntos no guía nada.
La ficha conserva su semana con los días y «Le escribiste: …».

**WhatsApp en el renglón (`Gala.WHATSAPP_EN_RENGLON`).** A la derecha de
cada renglón, un botón redondo de vidrio verde salvia con el globo y el
auricular (48 dp de ancho y todo el alto del renglón). Abre la conversación
de WhatsApp con el cliente, vacía, **sin pasar por la ficha**, como el panel
de la Cartera de la v432. Pasa por la MISMA puerta que la hoja Mensaje
(`MensajeCrudo.puertaWhatsApp`): sin teléfono de 10 dígitos el botón sale
punteado y tocarlo dice por qué; fuera de 8:00–21:00 (CONDUSEF) avisa y
abre solo si se vuelve a tocar el mismo cliente. Tocar el resto del
renglón sigue abriendo la ficha.

**Datos:** `ClientesGala.diaDelUltimoMensaje` y `ClientesGala.puertaWhatsApp`
(puros, con JUnit). El renglón solo pinta.

**Lo que se pierde:** el nombre se recorta unos caracteres antes en las
listas con zona (el botón ocupa 52 dp). El número de cliente no.

**Cómo se comprueba:** `ClientesGalaTest` (el día del último mensaje, la
puerta con y sin teléfono, dentro y fuera de horario); fotos de Clientes con
y sin el Sol; `compilar-local.py` completo.

## 15. v443 en detalle · Hoy: WhatsApp en la zona y en la ruta (`Gala.WHATSAPP_EN_HOY`)

Lo pidió Angel al ver la v442: en la ruta del banco faltaba el botón, y el
de la zona de Hoy era para llamar. Se le preguntó si quería los dos y
eligió **solo WhatsApp**.

- **La zona de Hoy:** el botón redondo de cada cliente (el de llamar, en
  oro) pasa a ser el de WhatsApp: el mismo de Clientes, vidrio verde salvia
  con el globo y el auricular, del mismo tamaño que el de antes. Para
  llamar, desde la ficha.
- **La ruta del banco:** cada parada gana el mismo botón a la derecha.
  Tocar el resto de la parada sigue abriendo la ficha.
- **Una sola pieza** (`GalaWhatsApp`, en `gala/`) viste el botón y abre
  WhatsApp en las tres pantallas; Clientes la usa también (se ve igual que
  en la v442). La puerta es la de siempre: `ClientesGala.puertaWhatsApp`
  (10 dígitos; fuera de 8:00–21:00 avisa y abre al segundo toque del mismo
  cliente), ahora también con teléfono y clave sueltos.

**Datos:** la parada trae su teléfono (`HoyGala.Parada.telefono`, la misma
regla que el de la zona: vacío si no tiene dígitos), con JUnit.

**Cómo se comprueba:** `HoyGalaTest` (el teléfono de la parada);
fotos de la zona y la ruta con y sin el Sol, y las de Clientes idénticas a
las de la v442; `compilar-local.py` completo.

## 16. v444 en detalle · Elegir WhatsApp o WhatsApp Business (`Gala.ELEGIR_WHATSAPP`)

Lo pidió Angel al ver la v443: la app no le deja elegir entre WhatsApp y
WhatsApp Business. Abría `https://wa.me/…`, y Android lo manda sin
preguntar a la app que el teléfono tenga elegida.

- **Cada vez que se abre WhatsApp, Android pregunta con cuál:** el selector
  del sistema («Abrir con») con el enlace `whatsapp://send?phone=…`, que
  solo atienden las dos apps de WhatsApp (no aparece el navegador). El
  selector del sistema no tiene «Siempre»: pregunta cada vez, que es lo
  pedido.
- **Dónde:** los botones de WhatsApp de los renglones (Clientes, la zona de
  Hoy y la ruta del banco), «Enviar por WhatsApp» de la hoja Mensaje y el
  Centro de envío (el nativo y el que pide JS). Todos pasan por
  `GalaWhatsApp.abrirEn`.
- **Si el selector no se puede abrir**, cae al enlace `wa.me` de antes. Con
  una sola app de WhatsApp instalada, el selector la muestra sola (un
  toque más).
- La puerta (10 dígitos, horario de 8:00 a 21:00) no cambia: el selector
  sale solo cuando la puerta deja abrir.

**Datos:** nada nuevo; es cómo se abre la app.

**Cómo se comprueba:** `compilar-local.py` completo; `conexiones-mensaje`,
`hoja-mensaje-bandera`, `silencios` y `sin-webview` en verde. **El selector
solo se ve en un teléfono:** Paparazzi no abre otras apps.

## 17. v445 en detalle · Clientes: donde ibas, las marcas de hoy y las pestañas (`Gala.MARCAS_HOY`)

Lo pidió Angel: en Clientes le cuesta ver a quién ya le escribió, y a
veces abre una ficha solo para revisar en la PAX si el cliente tiene deuda
(si no tiene, no le escribe); si la app se cierra por descuido, ya no sabe
dónde iba. Diseño aprobado en el lienzo «Gala · orden» (Lista-Seguir,
Lista-Escritos); sin marcas extra de «sin WhatsApp» ni «sin deuda» (lo
decidió Angel).

- **Tres marcas por cliente y por día, con su hora** (`nucleo/MarcasHoy`,
  con JUnit), en lugar del día del último mensaje cuando hay alguna:
  - **Escrito 10:42** (palomita, oro): se mandó un mensaje desde la hoja
    Mensaje o el Centro de envío. También cuenta lo que ya estaba en la
    memoria de mensajes de hoy (con su hora) y el Centro de envío de hoy
    (sin hora: «Escrito»).
  - **WhatsApp 10:05** (su ícono, salvia): se abrió su conversación con
    el botón verde. La app sabe que la abrió, no qué mandó.
  - **Vista 10:47** (ojo, tenue): se abrió su ficha.
  - Manda escrito > WhatsApp > vista. Escrito y WhatsApp cuentan como
    «hecho»: lo de adentro del renglón se apaga (no el vidrio) y sale de
    «Por escribir». La vista no apaga: verla no es terminarla.
- **Las pestañas «Todos · Por escribir · Escritos hoy»**, con su cuenta,
  debajo del filtro de Estado en todas las listas. Se combinan con el
  Estado y la búsqueda. «Mensajes · 7 días» deja de verse (las pestañas
  dicen lo mismo de hoy); si quedó puesto desde «Sin mensaje» de Para
  atender, se ve para poder quitarlo. La ✕ también regresa a «Todos».
- **La cabecera de cada grupo dice «15 clientes · 4 de 15 escritos»** en
  el mismo renglón (no gasta alto); sin ninguno escrito, como antes.
- **«Donde ibas»**, arriba en el inicio de Clientes: la última ficha (o
  WhatsApp) que se abrió HOY desde una lista, con lo que se hizo y la
  hora («Viste su ficha 10:47 · sin mensaje»), el siguiente de esa lista
  que no tiene ninguna marca («Sigue») y el botón **«Seguir en la lista»**,
  que reabre la misma lista con su Estado y su pestaña, bajada hasta ese
  cliente y con su renglón marcado en oro («Aquí ibas»). Tocar a
  cualquiera de los dos abre su ficha; abrir al siguiente mueve ahí el
  lugar. Sin lugar de hoy, la tarjeta no sale.
- **Sin «Escribirle» en la tarjeta** (el lienzo lo traía): la ficha ya
  tiene Escribir y el renglón su WhatsApp; un botón más era otra entrada a
  lo mismo.

**Datos:** solo en el teléfono, en `convau_gala` (GalaEstado), por gestor:
`marcas:<gestor>:<D/M/AAAA>` (las marcas de hoy; las de otros días se
borran al anotar) y `lugar:<gestor>` (vale solo el día en que se guardó).
Nada sube a Firebase.

**Cómo se comprueba:** `MarcasHoyTest` (9 pruebas) y `ClientesGalaTest`;
fotos de Paparazzi `dondeIbas`, `seguirEnLaLista` y `porEscribir`, en
oscuro y en Sol; `compilar-local.py` completo; `sol-gala`, `referencias-*`,
`silencios`, `hilos` en verde.

## 18. v446 en detalle · La hoja Mensaje sin scroll (`Gala.MENSAJE_CORTO`)

Lo pidió Angel: la hoja Mensaje tiene muchas opciones y hay que bajar mucho
para llegar a Generar. Diseño aprobado en el lienzo «Gala · orden»
(Mensaje-Corto, Mensaje-Listo).

- **«Así va a salir»:** lo que se elige con chips e interruptores (qué
  mandar, situación, presión, a quién, cifras, afinar) se junta en un
  renglón con lo puesto («Escribir con IA · Visita hoy · Media · Deudor…») y
  el botón **«Cambiar»**. Al tocarlo se abren las mismas secciones de la
  v438, tal cual; «Listo» las vuelve a juntar.
- **Lo que se teclea sigue a la vista** (detalles a saber, la respuesta del
  cliente, nombre y teléfono del número libre, las cifras): son campos de
  captura y esconderlos obligaría a buscarlos. Cada sección conserva su
  plegado de siempre («Cifras del mensaje» nace plegada).
- **Generar queda fijo abajo,** siempre a la vista, con su barra de espera
  dentro.
- **Con el mensaje listo:** el mensaje arriba, «Otra versión» (genera otra
  con lo mismo) y Copiar lado a lado en la tarjeta, y **«Enviar por
  WhatsApp» fijo abajo**. Mientras se genera otra versión o se cambian las
  opciones, abajo vuelve Generar.
- **Con el teclado arriba** para un campo, lo fijo de abajo se esconde (le
  quitaría la mitad del espacio). Editando el mensaje se queda: ahí se toca
  Enviar.
- Un aviso de validación que señala a un campo escondido abre «Cambiar»
  solo.
- Generar, Enviar y Copiar no se duplican: se mueven a su lugar con sus
  ids, y lo que se genera, se valida y se envía es lo mismo de la v438.

**Datos:** nada nuevo.

**Cómo se comprueba:** fotos de Paparazzi de la hoja (cliente, «Cambiar»
abierto, mensaje listo, generando, con aviso, número libre y responder);
`conexiones-mensaje`, `hoja-mensaje-bandera` y `compilar-local.py` completo.

## 19. v447 en detalle · El Centro de envío de uno en uno (`Gala.CENTRO_UNO`)

Lo pidió Angel: el panel del Centro de envío obliga a bajar mucho. Diseño
aprobado en el lienzo «Gala · orden» (Centro-Uno). Solo cambia el ORDEN y el
dibujo: el esquema lo sigue armando `CentroEnvio` (el espejo de
centro-envio.js, sin tocar) y `nucleo/CentroUno` (con JUnit) lo reacomoda
cuando el Centro está mandando y hay alguien en turno.

- **Arriba,** la cifra («3 /6 enviados hoy») y, justo debajo, **el cliente
  en turno con su mensaje**; luego los que necesitan tu mano.
- **El botón de mandar va fijo abajo desde el principio** (el relevo de la
  v437, que antes salía al bajar), con su texto de siempre: «Mandar a
  Fulano» o «Ya lo mandé · sigue Mengana». La tarjeta se queda con
  Guardar (corregir el mensaje); su «Mandar» se quita porque es el mismo.
- **«Siguientes», «En la cola» y «Ruta de hoy» se pliegan en un renglón
  «Faltan N»** con los dos primeros nombres («Ana · Beto y 7 más»). Tocarlo
  despliega la cola debajo; otra vez, la pliega. No va a quien lleva el
  panel: es solo dibujo.
- **Lo demás queda abajo, en su orden:** clientes elegidos, sin mensaje y
  Generar, Cambiar la selección, el resumen y Reiniciar.
- Eligiendo clientes, en el resumen o sin nadie en turno, el panel no
  cambia.
- El botón dice el nombre del cliente y no «Mandar y seguir» (el lienzo):
  el nombre confirma a quién va antes de tocar.

**Datos:** nada nuevo.

**Cómo se comprueba:** `CentroUnoTest` (6 pruebas); fotos de Paparazzi
del Centro (eligiendo, mandando, abajo y «Faltan» desplegado);
`compilar-local.py` completo.

## 20. v448 en detalle · El ícono, la intro «La ronda» y «Convenios» en el acceso (`Gala.INTRO_RONDA`)

Lo pidió Angel: el ícono y la intro no van con el diseño nuevo, y «Conv·AU»
son sus iniciales; la app es de varios gestores y debe ser universal. Para
la intro: «algo llamativo y que impacte». Diseño aprobado en el lienzo
«Gala · ícono e intro» (ícono A «El avance», intro «La ronda»).

- **El ícono «El avance»:** un anillo de 12 pagos que se llena de oro (9
  en oro, el 10.º encendido, 2 por llenar) con la palomita del convenio
  cumplido, sobre el negro de Gala. Sin letras ni iniciales. Ícono
  adaptable (fondo con la luz de oro arriba a la derecha y el anillo
  dentro de la zona segura), la silueta para los íconos temáticos de
  Android 13 y los compuestos (cuadrado redondeado y redondo) para
  Android 7. Los genera `herramientas/icono-avance.py`. Debajo del ícono
  sigue diciendo «Convenios» (el nombre que ya tiene la app).
- **La intro «La ronda»** (el guion en `nucleo/IntroRonda`, con JUnit; el
  movimiento en `RondaAnimador` y el anillo en `RondaAnillo`):
  1. 0.00 s: negro; una línea de luz de oro corta la pantalla (vibra corto).
  2. 0.35 s: los 12 pagos caen y encajan, uno cada 60 ms.
  3. 1.20 s: el anillo se cierra con destello y una onda de luz (vibra
     fuerte).
  4. 1.40 s: entra la palomita de golpe, con un rebote.
  5. 1.70 s: «CONVENIOS» con las letras separadas que se juntan, «COBRANZA
     DE CAMPO» debajo y un brillo que recorre el oro.
  6. 2.30 s: la cámara atraviesa el anillo; a los 2.8 s se usa la app.
  - **2.8 s la primera vez del día** (en ese teléfono); las demás veces,
    **0.8 s** (caen los pagos, se cierra el anillo y entra). Tocar la
    salta siempre.
  - Las vibraciones son las del toque del sistema: sin permiso nuevo y
    respetan si el teléfono las tiene apagadas.
  - Con las animaciones apagadas en el teléfono (accesibilidad): el anillo
    completo y el nombre, quietos, 0.6 s.
- **El acceso dice «Convenios · Cobranza de campo»** con el anillo en vez
  de la «C»; el pie, «Convenios 2.4» (o «Convenios · talón N»). También el
  aviso de que la app se cerró dice «Convenios».

**Interruptor:** `Gala.INTRO_RONDA` en false vuelve a «Victoria Centro».
El ícono es un recurso y no se apaga con una constante: el de antes quedó
entero en `resources/android-icons-v447/`; para regresar, se copia encima
de `resources/android-icons/`.

**Datos:** solo en el teléfono, `intro:dia` en `convau_gala` (el día de la
última intro completa).

**Cómo se comprueba:** `IntroRondaTest` (3 pruebas); la intro en fotos de
Paparazzi cuadro por cuadro (`introRonda_ronda_100ms` … `_2500ms`), en
oscuro y en Sol; el acceso; las capas del ícono revisadas; `compilar-local.py`
completo.

## 21. v449 en detalle · La intro «La ronda», más visual y en cada arranque

Lo pidió Angel al probar la v448: la quiere más visual, con más golpe y un
poco más larga; y notó que solo salía la primera vez del día (las demás
duraba 0.8 s y parecía que entraba directo a la cartera). Debe salir
completa cada vez que la app se cierra por completo y se vuelve a abrir;
no al volver de otra app. Guion aprobado en el lienzo «Gala · paso a paso».

- **4.6 s, en cada arranque** (`IntroRonda.alArrancar`). Ya no hay intro
  corta ni se anota el día. Volver de otra app no la muestra: la pantalla
  principal no se vuelve a crear.
- **El guion** (`nucleo/IntroRonda`, con JUnit):
  1. 0.0 s: motas de oro flotan hacia el centro (`RondaPolvo`).
  2. 0.5 s: se juntan en una chispa de la que sale la línea de luz; vibra
     corto.
  3. 0.9 s: los 12 pagos llegan en espiral con dos estelas, uno cada 80 ms,
     con un golpecito de vibración al encajar cada uno.
  4. 2.0 s: el anillo se cierra con destello, onda de luz, chispas
     disparadas y un temblor de la pantalla; vibra fuerte.
  5. 2.4 s: el anillo da una vuelta completa, un brillo lo recorre y detrás
     giran rayos de luz.
  6. 2.9 s: la palomita se dibuja sola de un trazo y se enciende.
  7. 3.3 s: «CONVENIOS» cae letra por letra, cada una con un destello;
     luego «COBRANZA DE CAMPO».
  8. 4.0 s: la cámara se mete por el centro del anillo; a los 4.6 s se usa
     la app.
- Tocar la salta siempre. Con las animaciones apagadas en el teléfono,
  quieta 0.6 s.

**Datos:** se deja de usar `intro:dia` (la llave se queda sin leer).

**Cómo se comprueba:** `IntroRondaTest` (3 pruebas: cada parte cabe en su
tiempo, los 12 golpecitos van en orden y con ritmo); la intro cuadro por
cuadro en Paparazzi (`introRonda_ronda_250ms` … `_4250ms`);
`compilar-local.py` completo.

## 22. v450 en detalle · La hoja Mensaje rápida: la oferta con solo el monto y un botón (`Gala.MENSAJE_RAPIDO`)

Lo pidió Angel: la hoja Mensaje seguía con muchos pasos para mandar
muchos mensajes, y en la oferta siempre escribe la misma frase («Hoy
regulariza con (monto) y con eso cubre tu atraso al día de hoy y tu
próximo pago semanal también queda cubierto»); lo único que cambia es el
monto. No todos los clientes tienen oferta. Diseño aprobado en el lienzo
«Gala · paso a paso», sección 4 (después de descartar el paso a paso de 4
pantallas y las recetas: «sigo sintiendo que son muchos pasos»).

- **Para Cobrar a un cliente, una pantalla:** el cliente, la **oferta de
  PAX** y el renglón «Así va a salir». Abajo, fijo, **«Escribir mensaje»**,
  que sale como la última vez.
- **La oferta de PAX es solo el monto** (`nucleo/OfertaRapida`, con JUnit).
  Vacío = sin oferta. La frase va puesta: la hoja la escribe en el campo
  «Oferta autorizada en PAX» de siempre, que es lo que viaja al generar.
  Debajo de la caja se ve la frase con el monto. El monto lo teclea el
  gestor (CLAUDE.md §11: la IA nunca calcula montos de oferta).
- **Se recuerda 7 días por cliente:** si a ese cliente ya se le puso
  oferta, el monto viene puesto con su fecha («la de ayer, lunes 5»).
  Vaciar la caja y escribir = ya no tiene, se olvida.
- **«Cambiar»** abre todo lo demás, como en la v446: a quién (este cliente
  o un número libre), para qué (Cobrar, Negociar, Responder), situación,
  presión, cifras, detalles y afinar. Una oferta escrita a mano ahí no la
  pisa la caja.
- Negociar, Responder y el número libre siguen con la hoja corta de la
  v446.
- Un aviso que señala a un campo escondido abre «Cambiar» solo (como en la
  v446).

**Datos:** solo en el teléfono, `ofertas:<gestor>` en `convau_gala`:
cliente → monto y cuándo (se tiran las de más de 7 días al escribir).

**Cómo se comprueba:** `OfertaRapidaTest` (4 pruebas); fotos de la hoja
(sin oferta, con la recordada, «Cambiar», listo, aviso, número libre,
responder, generando); `conexiones-mensaje` (con `clienteClave` como extra
interno), `hoja-mensaje-bandera` y `compilar-local.py` completo.

## 23. v451 · La hoja rápida al volver a abrirla

Lo vio Angel con la v450: al abrir un mensaje, la hoja salía con todo a la
vista («Para qué» y las secciones), como antes. Causa: Android reusa la
misma pantalla de mensaje (singleTop) y se quedaba con «Cambiar» abierto
de la vez anterior (y con la oferta del cliente anterior en la caja).

- Abrir la hoja otra vez es empezar de nuevo: «Cambiar» cerrado, la oferta
  se vuelve a llenar para ese cliente y la hoja arriba.
- Si la hoja cambia de cliente estando abierta, «Cambiar» se cierra.

**Cómo se comprueba:** foto `hojaReabierta` (Cambiar abierto, abrir otra
vez: sale la hoja rápida); `compilar-local.py` completo.

## 24. v452 · Abrir WhatsApp ya no cuenta como escrito

Lo vio Angel: abrió con el botón verde el WhatsApp de un cliente cuyo número
no está en WhatsApp, y el cliente quedó como si le hubiera escrito
(apagado, en «Escritos hoy»). Desde la v445 la marca «WhatsApp» contaba
como hecho; antes de la v445 el botón verde no marcaba nada.

- La marca «WhatsApp 10:05» se queda como aviso, en gris como «Vista»: no
  apaga el renglón, no cuenta en «Escritos hoy» ni en «N de M escritos».
- «Escrito» sigue igual que antes de la v445: solo cuando el mensaje se
  manda desde la hoja Mensaje o el Centro de envío.

**Cómo se comprueba:** `MarcasHoyTest` (WhatsApp ya no es hecho);
`compilar-local.py` completo.

**v498:** el botón verde vuelve a contar como escrito, con `Gala.WHATSAPP_ES_ESCRITO`: Angel escribe él
mismo el mensaje (§47).

## 25. v453 en detalle · La hoja Mensaje paso a paso con la oferta rápida (`Gala.MENSAJE_PASOS`)

Lo pidió Angel después de probar la v450: quiere el paso a paso del lienzo
«Gala · paso a paso» (sección 1), con la oferta rápida (solo el monto) en
el paso de la oferta, para cambiar el precio cuando el cliente la tiene.

- **Cuatro pasos, una pantalla cada uno**, con la barra de pasos arriba
  («Paso 2 de 4») y el título del paso:
  1. **¿Para qué?**: este cliente o un número libre; Cobrar, Negociar o
     Responder. Elegir para qué ya avanza.
  2. **¿Cómo va?**: qué mandar, situación, presión y quién es (con un
     número libre, también nombre y teléfono; en Negociar y Responder, lo
     que contestó el cliente). Viene puesto como la última vez.
  3. **¿Tiene oferta?** (Cobrar a un cliente; si no, «Los detalles»): la
     oferta de PAX con solo el monto (la de la v450, recordada 7 días),
     los detalles a saber, y Cifras y Afinar plegadas.
  4. **Listo para enviar**: el mensaje, «Otra versión» y Copiar.
- **Abajo, fijo:** «Siguiente» en los pasos 1 y 2, «Escribir mensaje» en
  el 3 y «Enviar por WhatsApp» en el 4.
- **Atrás** (la flecha o el del teléfono) regresa un paso; desde el 1,
  cierra. Regresar no borra nada.
- Un aviso que señala a un campo lleva al paso donde está ese campo.
- Las secciones y los campos son los mismos de siempre (cada campo en su
  caja, v446): solo cambia cuáles se ven en cada paso. Lo que se genera,
  se valida y se envía no cambia.

**Datos:** nada nuevo.

**Cómo se comprueba:** fotos de los cuatro pasos (`hojaDeClienteVencido`,
`pasoDos`, `pasoTresConOferta`, `hojaConMensaje`), el aviso, el número
libre, responder y generando; `conexiones-mensaje`, `hoja-mensaje-bandera`
y `compilar-local.py` completo.

## 26. v454 · Las marcas de hoy en Hoy y «Toca seguimiento» (`Gala.MARCAS_EN_HOY`, `Gala.TOCA_SEGUIMIENTO`)

Lo eligió Angel de las ideas sacadas de cómo usa la app (la C): saber a quién
ya le escribió también en Hoy, que es donde trabaja la zona, y ver en
«Escritos hoy» a quién ya le toca el seguimiento.

- **Hoy, dentro de una zona** («Por visitar») **y en la ruta del banco:**
  debajo de cada cliente o parada, una línea chica con la marca de hoy, la
  misma que en Clientes: «✓ Escrito 10:42» en oro, «WhatsApp 10:05» y «Vista
  10:47» en gris. Sin marca, no hay línea (no gasta alto). No apaga el
  renglón: en Hoy lo terminado es lo cobrado.
- Al volver de una ficha o de WhatsApp, la zona o la ruta abierta se
  repinta para que salga la marca nueva.
- **«Escritos hoy» en Clientes:** a los 20 minutos de un mensaje (los del
  banco de Angel, `SEGUIMIENTO_DESDE_MIN`), el renglón dice **«Toca
  seguimiento»** con el reloj y deja de verse apagado. Antes de los 20
  minutos, «Escrito 10:42» como siempre. Corto a propósito: va junto al
  número de cliente. TalkBack lee «Escrito 10:42, toca seguimiento».
- No sale si el envío no tiene hora (el Centro de envío de antes), si es de
  otro día, si el seguimiento cae a las 21:00 o después, ni después de las
  21:00 (CONDUSEF).
- **La app no sabe si el cliente contestó** (WhatsApp no lo deja leer): por
  eso dice que toca, no que no contestó.
- Al volver a Clientes con «Escritos hoy» abierta, la lista se repinta
  aunque no haya marcas nuevas: la hora avanzó.

**Datos:** nada nuevo. Lo mismo que ya leía Clientes: `GalaEstado`
(marcas), `MemoriaIA` (`iaHistorial`) y el avance del Centro de envío.

**Cómo se comprueba:** `MarcasHoyTest` (`seguimientoCuandoToca`,
`lineaDelRenglon`); fotos `galaZonaMarcas`, `galaRutaMarcas` y
`escritosHoy`; `compilar-local.py` completo.

## 27. v455 · Hoy por contacto y los intentos de contacto (`Gala.HOY_CONTACTO`)

Lo pidió Angel: casi nunca registra un cobro. Usa la app como su directorio y para saber a quién ya
contactó y a quién puede contactar. Hoy deja de contar cobros. Es el lienzo «Gala · contacto»,
sección 1.

**Los intentos de contacto** (`Contacto`, nucleo; `GalaEstado.intentos`, por gestor, 30 días):
- Escrito (un mensaje enviado; es lo único que cuenta como «contactado»), WhatsApp abierto, ficha vista
  y recado a una referencia (con su nombre).
- Se anotan donde ya se anotaban las marcas de hoy, más el recado.
- `ContactoLector` les suma los mensajes de la memoria de mensajes (`iaHistorial`) y los días del Centro
  de envío, para que cuenten los de antes de la v455.

**La regla de los 3 días:**
- El cliente descansa 3 días desde su último escrito, WhatsApp o recado, y vuelve al cuarto (escrito el
  lunes 5 → el jueves 8).
- La ficha vista no lo pone a descansar (consultar es lo que más hace); solo lo saca de los pendientes de
  ese día.
- La app no sabe si el cliente contestó: el descanso cuenta desde el último intento.
- Sin ajustes: es una constante (`Contacto.DIAS_DESCANSO`).

**Hoy** (`HoyContacto`, nucleo; arma el mismo `HoyGala.Dia`):
- **La cifra grande:** «Hoy puedes contactar a N clientes»: las paradas de la ruta del banco sin revisar
  hoy y los que ya descansaron.
- **El anillo:** los contactados de la ruta del banco («1 de 14»). Sin ruta, los contactados de hoy.
- **Los renglones:**
  - «Ruta: contactados»;
  - «Te faltan de la ruta» (abre la ruta);
  - «Revisadas sin mensaje».
- **«Ya puedes contactar», por zona:** «N faltan» en cada una.
  - Dentro, «Por contactar»: primero los que nunca tuvieron intento, luego el más viejo, con «Sin
    intentos» o «Último intento: miércoles 30 (hace 6 días)».
  - Y «Revisados hoy»: apagados, con su marca («✓ Escrito 10:42», «WhatsApp 10:05 · sin mensaje»).
  - Una zona se termina (se apaga y baja) cuando no le queda nadie por contactar.
- **Quedan fuera de las zonas:**
  - los liquidados;
  - los «no contactar»;
  - los que no tienen teléfono;
  - las paradas de la ruta (ya van arriba).
- **Al final, «Convenios de hoy»:** los convenios con día de pago hoy, con su cobro, como en la v434
  (Por visitar · Cobrados). No se repiten en las zonas.
- Al volver de una ficha o de WhatsApp, Hoy se rearma: el cliente pasa a «Revisados hoy».

**Datos:** `intentos:<gestor>` en el teléfono (`convau_gala`). Nada nuevo en Firebase.

**Cómo se comprueba:**
- `ContactoTest` y `HoyContactoTest`;
- fotos `galaContactoTablero`, `galaContactoAbajo`, `galaContactoZona`, `galaContactoRevisados` y
  `galaConveniosDeHoy`;
- `compilar-local.py` completo.

## 28. v456 · La ficha para consultar (`Gala.FICHA_CONSULTA`, `Gala.SABES`)

Lo pidió Angel: la app es su directorio. Es el lienzo «Gala · contacto», sección 2, más «Compartir»
(lo pidió al aprobarlo).

**La ficha** (`FichaConsulta`, nucleo; la pinta `FichaConsultaVista` dentro de la ficha Gala, sin mover
lo de antes):
- **Arriba, junto a Editar: «Compartir».** Ya existía abajo, junto a Pendientes y No contactar, y no se
  veía. El texto lleva:
  - quién es, teléfono, domicilio y zona;
  - lo del banco con su fecha;
  - la nota;
  - lo que se sabe (3);
  - las referencias.
- **Después de los datos:**
  - **Contacto:** el último mensaje con su texto (2 renglones), «Este mes: 3 mensajes · 1 recado» y
    «Puedes volver a escribirle el jueves 8» (la regla de los 3 días).
  - **Del banco:** pago requerido, sugerido y días de atraso, con «datos del 3 oct» (`fechaDato` si
    llegó con el archivo del banco; si no, `pagoFecha`, cuando se capturaron; si no, «sin fecha»).
  - **Lo que sabes:** lo escrito en «Detalles a saber», con su fecha (5).
- **En lugar de «Mensajes recientes» (los siete días): «Historial de contacto»**, 30 días: escritos y
  recados en oro, WhatsApp y vistas en gris.
- **Referencias, «para localizarlo»:** nombre, teléfono, copiar y «Recado».
  - «Recado» cierra la ficha y abre la hoja Mensaje con «Referencia» y el nombre y teléfono puestos.
  - El recado no habla del crédito (CLAUDE.md §11, actualizado con la razón de Angel).
  - Una referencia sin 10 dígitos no tiene recado.
- **Cobro:** sigue solo en los convenios. En los de ruta, «Sin cifras registradas» pasa a «Sin
  convenio · Agregar convenio» (las cifras del banco ya salen arriba).

**Lo que sabes** (`Gala.SABES`):
- Al mandar un mensaje, lo de «Detalles a saber» se guarda en el cliente (`sabes`, los últimos 10;
  no se repite el mismo texto).
- Vuelve solo a la hoja Mensaje durante 7 días si el campo está vacío.

**Las referencias:**
- Las trae el banco (`RefPersoCobza`); la app no las escribe.
- `herramientas/referencias-banco.py` arma `{numCliente: [{nombre, telefono}]}` desde los archivos,
  para que quien procesa la ruta las cargue en `clientes/<k>/referencias`.
- `sabes` y `referencias` no viajan al servidor de mensajes.

**Cómo se comprueba:**
- `FichaConsultaTest`;
- fotos `fichaGalaConsultaArriba`, `fichaGalaConsulta` y `fichaGalaConsultaHistorial`;
- `compilar-local.py` completo.

## 29. v458 · Sin deuda hasta su día de pago (`Gala.SIN_DEUDA`)

Lo pidió Angel: revisa en la PAX a los que les escribió hace días y, si no deben, no tiene caso volver a
revisarlos hasta que tengan deuda. Pidió un color que se note.

- **En la ficha**, debajo de Llamar · Escribir · Cómo llegar: **«Sin deuda (lo revisé en la PAX)»**,
  con borde turquesa.
  - Al tocarlo: turquesa sólido, «Sin deuda hasta el miércoles 14 · Quitar». Tocarlo otra vez lo quita.
- **Dura hasta su próximo día de pago** (`SinDeuda`, nucleo). Marcado el mismo día de pago, hasta el de
  la semana siguiente; sin día de pago, 7 días. **Ese día vuelve solo a la normalidad.**
- **Turquesa intenso `#1ED3C6`** (`GalaSinDeuda`): el único de ese tono en la app.
  - En Clientes, el renglón se tiñe y lleva la etiqueta sólida «SIN DEUDA · hasta mié 14» con letra
    oscura, en lugar de la marca de hoy. No se apaga.
  - En la ruta del banco, la etiqueta en la parada.
  - En Modo Sol, `Gala.tono` lo oscurece hasta que se lea y la letra pasa a clara.
- **Sale de «Por escribir»** (Clientes) **y de «Ya puedes contactar»** (Hoy).
  - Una parada sin deuda cuenta como revisada: no está en «Te faltan».
  - Sigue en Todos, en turquesa.

**Dato:** `sinDeudaHasta` en el cliente (Firebase), D/M/AAAA. Lo escribe la ficha; quitarlo lo borra.

**Cómo se comprueba:**
- `SinDeudaTest` y `HoyContactoTest.sinDeudaFueraDePorContactar`;
- fotos `CarteraFotos.sinDeuda`, `fichaGalaSinDeuda`, `fichaGalaSinDeudaSinMarcar` y `galaRutaSinDeuda`;
- `compilar-local.py` completo.

## 30. v462 · Hoy con carteras grandes y sin sesión nativa (`Gala.HOY_EN_FONDO`, `Gala.ZONA_EN_PARTES`)

Lo vio García (8-oct) con la misma cuenta en dos teléfonos: en uno Hoy decía «Hoy puedes contactar a
1049» y en el Honor X8 «25», y el Honor X8 se trababa.

**Por qué:**
- Hoy por contacto cuenta con la cartera que lee Kotlin (`FirebaseNativeBridge.clientesCrudos`). Sin
  sesión nativa esa lectura nunca empieza: la app sigue con el WebView (más lenta) y la cartera es
  `null`. Hoy contaba solo las paradas de la ruta del banco (las 25) como si fueran todo.
- Con sesión nativa y 1000+ clientes, el cálculo corría en el hilo de la pantalla con cada repintado
  (al volver de una ficha, con cada cambio de la cartera) y cada zona inflaba todos sus renglones.

**Qué cambia:**
- **Sin la cartera nativa, Hoy no inventa la cifra.** Sale el día por cobro, que sí llega por JS, y
  debajo de la cifra, en ámbar, la causa y qué hacer (`HoyContacto.avisoSinCartera`, nucleo, JUnit):
  - sin sesión nativa: «Este teléfono no tiene la sesión nativa: Hoy no ve toda tu cartera y la app va
    más lenta. Para arreglarlo: Herramientas → Cambiar de gestor, entra con tu contraseña y vuelve a abrir
    la app. En este teléfono se borra la memoria de los mensajes.»;
  - con sesión, mientras llega: «Todavía no llega tu cartera a este teléfono. En cuanto llegue, Hoy
    cuenta a quién puedes contactar.»
  - En cuanto llega la cartera (`alCambiarNodo("clientes", "hoyGala")`), Hoy se rearma solo.
- **El cálculo en su hilo** (`HOY_EN_FONDO`): mientras calcula se queda lo que ya se veía; solo el
  último cálculo se pinta. La primera vez, sin nada que enseñar, se calcula en el momento; al volver a
  abrir Hoy se enseña de una vez el último que se pintó (del mismo gestor y del mismo día) mientras se
  calcula el nuevo.
- **Las zonas de 40 en 40** (`ZONA_EN_PARTES`): abajo, «Ver 40 más · quedan 260» (o «Ver los 12 que
  quedan»), de 48 dp o más. Al abrir otra zona o cambiar de pestaña vuelve a los primeros 40.

**Cómo se comprueba:**
- `HoyContactoTest.avisoSinCartera`;
- fotos `galaSinCartera` (normal y Modo Sol) y `galaZonaVerMas`, que además cuenta los renglones antes y
  después de tocar «Ver más»;
- `compilar-local.py` completo.

## 31. v463 · Entrar con tu contraseña desde Hoy, sin cambiar de gestor (`Gala.SESION_DESDE_HOY`)

En la v462 el aviso mandaba a «Cambiar de gestor». Al volver a entrar, ese camino borra la memoria de
los mensajes del teléfono aunque entre el mismo gestor. Angel también se quedó sin sesión nativa el
7-oct (v459): no es un caso raro.

- **El aviso sin sesión nativa** dice: «Este teléfono no tiene la sesión nativa: Hoy no ve toda tu
  cartera y la app va más lenta. Entra con tu contraseña para abrirla; no se borra nada.» Debajo va el
  botón **«Entrar con tu contraseña»**: de vidrio, en oro, de 52 dp.
- **La ventana «Abrir la sesión de este teléfono»** (`SesionDialogo`):
  - el texto «Escribe el correo y la contraseña con que entras a la app. Solo se abre la sesión de este
    teléfono: no cambias de gestor ni se borra nada.»;
  - las cajas Correo y Contraseña, y los botones Cancelar · Entrar.
  - Tema propio `Theme.GalaDialogo`: oscura con el oro; en el Modo Sol, clara con el oro oscuro. Con el
    tema de la Activity salía blanca con el oro claro encima.
- **Entrar:**
  - Si falta un dato, lo dice en la ventana («Escribe tu correo.»).
  - Si no, «Entrando…» y `FirebaseNativeBridge.iniciarSesion` con el gestor activo: la misma sesión que
    el login abre en paralelo.
  - Bien: se cierra la ventana y sale el aviso «Listo: este teléfono ya tiene su sesión. Cierra la app y
    ábrela otra vez para que vaya más rápida.» Hoy se rearma: ya no hay botón y espera la cartera, que
    llega con las escuchas nuevas.
  - Mal: la ventana se queda abierta con el porqué (`SesionDesdeHoy.textoFallo`, con el código si no se
    conoce la causa). Si Firebase no contesta en 20 s, lo dice y se puede volver a tocar Entrar.
- **No toca nada más:**
  - ni `gestorActivo`, ni la memoria de los mensajes, ni el Centro de envío, ni JS;
  - la contraseña no se guarda ni va a la traza.

**Cómo se comprueba:**
- `SesionDesdeHoyTest`: qué falta, por qué falló, el aviso con y sin botón;
- fotos `galaSinCartera` (el aviso con el botón) y `galaSesionDialogo` (la ventana), en normal y en
  Modo Sol;
- `compilar-local.py` completo.

## 32. v465 · Los intentos de contacto, compartidos entre los teléfonos del gestor (`Gala.INTENTOS_COMPARTIDOS`)

García usa dos teléfonos con la misma cuenta (8-oct): Hoy decía 1029 en uno y 995 en el otro. Cada
teléfono guardaba sus propios intentos (escrito, WhatsApp, vista, recado: `GalaEstado`), así que la
regla de los 3 días no lo protegía entre teléfonos. Angel pidió guardarlos en Firebase.

**Dónde.** Un nodo nuevo en la base de cada gestor, fuera de `clientes`:
```
intentosContacto/<clienteId>/<ms>_<tipo> = { t: "e" | "w" | "v" | "r", ms: <número>, d: "<detalle>" }
```
- `d` solo en el recado (el nombre de la referencia).
- La clave sale del intento: el mismo intento escrito dos veces cae en el mismo lugar.
- Fuera de `clientes` a propósito: cada escritura ahí hace releer la cartera entera en todos los
  teléfonos (y la ficha se abre a cada rato).

**La regla de Firebase.** Las reglas solo dejan los nodos que nombran (`REGLAS-FIREBASE.txt`): hay que
agregar `intentosContacto` en el proyecto de cada gestor. Sin ella:
- la app sigue como en la v464, cada teléfono con lo suyo;
- el diagnóstico (Herramientas → Permisos) dice «intentos compartidos ⚠️ … falta la regla
  intentosContacto en Firebase (REGLAS-FIREBASE.txt)»;
- no se intenta escribir: un permiso negado no se repite en cada intento;
- con la regla ya publicada hay que cerrar y volver a abrir la app: Firebase cancela la escucha de un
  nodo sin permiso y no la reintenta.

**Qué hace la app:**
- **Al anotar un intento** (`GalaEstado.anotarIntento`): se guarda en el teléfono como siempre y se
  sube, si hay sesión nativa.
- **Al leer el nodo** (al abrir la app y con cada cambio): lo de este teléfono de los últimos 30 días
  que no está arriba se sube. Así el primer arranque con la v465 sube lo que cada teléfono ya tenía.
  - Arriba se borra lo de más de 30 días y lo que pase de 60 por cliente.
  - Corre en su propio hilo, una vez a la vez.
- **Lo que se lee** son los intentos de este teléfono más los de arriba; uno igual en el mismo minuto
  cuenta una vez (`ContactoCompartido`, nucleo, JUnit). Lo usan:
  - Hoy por contacto: a quién puedes contactar, la ruta, los revisados;
  - la ficha: el contacto y el historial de 30 días;
  - las marcas de hoy de Clientes y de Hoy («Escrito 10:42», «Escritos hoy»).
- **Hoy se repinta solo** cuando llega un intento de otro teléfono, en su hilo como en la v462.
  Clientes lo toma al volver a la pestaña.
- **En la ficha**, si el último escrito no tiene su texto en este teléfono (salió del otro), dice
  «Último mensaje · ayer, 10:42» y abajo «El texto de ese mensaje no está en este teléfono.». Antes
  enseñaba uno más viejo como si fuera el último.

**Lo que no se comparte:** la memoria de los mensajes (los textos) y lo de antes de la v455 que solo
vive en la memoria o en el Centro de envío.

**Interruptor:** `INTENTOS_COMPARTIDOS` en false = como en la v464: ni lee ni escribe el nodo.

**Cómo se comprueba:**
- `ContactoCompartidoTest`: la clave y el valor, leer el nodo (con basura), unir sin repetir, qué subir
  y qué borrar (30 días, tope de 60), y la escritura de un intento nuevo;
- `MarcasHoyTest`: la marca de hoy desde los intentos, y unir dos marcas;
- `FichaConsultaTest`: el último escrito sin texto en este teléfono;
- fotos: Hoy y la ficha con intentos de otro teléfono;
- `compilar-local.py` completo.

## 33. v469 · Los filtros de Clientes, por contacto (`Gala.FILTROS_CONTACTO`)

Lo pidió Angel (12-oct): los filtros de Clientes «no coinciden con lo que hay actualmente».
- «Estado» (Vencidos, Activos, Liquidados, Ruta) es de cuando la app cobraba convenios. Un cliente de
  ruta del banco nunca sale «Vencido», y casi toda la cartera es de ruta.
- «Por escribir» es casi la cartera entera.
- En «Para atender», «Vencidos» sale en casi cero y «Sin mensaje · 7 días» es casi todos.
- Lo que sí hace no tenía filtro: buscar a quién le escribió hace días para revisarlo en la PAX y volver
  a escribirle.

Eligió la propuesta A.

**La fila de filtros.** En las listas (Todos y una zona) hay una fila de botones con su número, uno a la
vez: un toque filtra y el buscador busca dentro. Reemplaza el botón «Estado», «Mensajes · 7 días», la ✕
y las pestañas «Todos · Por escribir · Escritos hoy».

| Botón | Quiénes | Cómo se agrupan |
|---|---|---|
| **Todos** | La lista entera | Como antes: A–Z con letras; en una zona, vencidos arriba |
| **Para volver a escribir** | Ya les escribiste (escrito, WhatsApp o recado: lo que junta ContactoLector, con la memoria de mensajes) y ya pasaron sus 3 días. Con teléfono, sin «Sin deuda», sin «No contactar» y sin liquidar | Por zona. Cada renglón dice «Hace 7 días» (TalkBack lee «Último intento: lunes 5 (hace 7 días)») |
| **Pagan hoy** | Su día de pago es hoy. Sin liquidar | Por zona |
| **Escritos hoy** | Con mensaje hoy, en todos sus teléfonos (v465) | A–Z, con su seguimiento (v454) |
| **Sin deuda** | Marcados «Sin deuda», vigentes (v458) | A–Z, en turquesa |
| **Convenios** | Los que no son de ruta del banco | Vencidos arriba y los demás A–Z, con su etiqueta |

- Los números cuentan cada cliente una vez, en la lista abierta (toda la cartera o la zona), sin la
  búsqueda: no cambian mientras escribes.
- «Por completar» no lleva la fila: es una lista de tarea (sin teléfono o sin zona).
- La fila se desliza de lado si no cabe. Cada botón mide 48 dp de alto y dice su nombre y su número.

**«Para atender»** (el inicio de Clientes):
- «Vencidos» pasa a **«Para volver a escribir»** (reloj, «ya pasaron sus 3 días»);
- «Sin mensaje · 7 días» pasa a **«Pagan hoy»** (calendario, «es su día de pago»);
- «Pendientes» y «Por completar» se quedan.
- Cada tarjeta abre Todos con su filtro puesto.

**«Donde ibas»** recuerda también el filtro (MarcasHoy.Lugar.filtro).

**De dónde sale cada cosa** (ClientesGala, nucleo, JUnit, decide; CarteraGala junta los datos):
- los intentos de cada cliente, con los de los otros teléfonos (ContactoLector);
- `diaPago`, `tipo`, `noContactable` y `sinDeudaHasta` de la cartera cruda;
- las marcas de hoy (Semanas).
- Lo pesado (los intentos de 1000+ clientes) se calcula una vez por cambio de datos, no con cada toque.

**Interruptor:** `FILTROS_CONTACTO` en false = los filtros de la v467 (Estado, Mensajes, la ✕, las
pestañas y el «Para atender» de antes).

**Cómo se comprueba:**
- `ClientesGalaTest`: quiénes deja cada filtro, los números (sin repetir el eco), quién es para volver
  a escribir y quién paga hoy, cómo se agrupa, los títulos y los textos de la lista vacía;
- `MarcasHoyTest`: el lugar guarda el filtro;
- fotos de Clientes con cada filtro y el nuevo «Para atender», en normal y en Modo Sol;
- `compilar-local.py` completo.

## 34. v470 · El mapa de la ruta del banco y «Dónde pararme» (`Gala.MAPA_RUTA`, `Gala.DONDE_PARARME`)

Lo pidió Angel (12-oct): el mapa de Google con la vista normal («esa vista es perfecta»), por ahora en
la ruta del banco y solo para él, sin trazar recorrido. Y que le diga dónde pararse: «para que nuestra
gestión cuente debemos estar a 150 mts o menos del punto del cliente […] me calcule la mejor posición
donde pueda gestionar a la mayor cantidad posible de clientes, una vez que los gestione, me marque otro
punto».

Lo que dicen sus archivos del banco (MIC, tabla `Retroalimentacion`, solo conteos):
- el banco mide en línea recta, en metros, de donde se registra la gestión al punto del cliente: su
  `fiDistanciaEntrePuntos` coincide con la cuenta en 166 de 166;
- ese punto es un domicilio de `MultiDomicilios` (155 de 155, por `fcIdDomicilio`); con varios, **el
  más cercano a donde se registra la gestión**: 66 de 67, y la otra por 1 m (también en las 24 que
  quedaron a más de 150 m). El `fiScore` viene en 0 en todos los domicilios: el «de `fiScore` más alto,
  70 de 70» que decía la v470 salía así solo porque todos valen 0 (corregido en la v471);
- el punto de `Cliente_CreditoCU` siempre es uno de esos domicilios (25 de 25 en el ADN, 197 de 198 en
  el Backup). Con un solo domicilio es el que mide el banco (75 de 75); con varios, a 150 m de él la
  gestión siempre cuenta. Difiere del medido en 26 de 156 porque el banco tomó otro domicilio, más
  cercano a la gestión;
- de esas 166 gestiones, 63 quedaron a más de 150 m.

*(14-oct, con los archivos del 13-oct, al revisar si «Desde aquí» medía mal.)* Angel recordaba ver en la
PAX a dos clientes a 160 m y a 180 m, y en recorrido es más distancia. Lo que dicen los archivos:
- **La distancia de la gestión es la línea recta, exacta.** `fiDistanciaEntrePuntos` (Retroalimentación)
  y `distanciaGestion` (GestionesHist) son la recta en una esfera de 6 371 km entre el punto de la
  gestión y el del domicilio, **sin decimales** (se cortan, no se redondean): 569 de 569 al metro, en
  las dos semanas. Con la fórmula de Android (WGS84) no cuadra; por calles saldría más larga y no sale
  en ninguna. De esos dos, el banco guardó 127 m y 123 m, contra el mismo punto que usa la app.
- **La PAX dibuja la ruta por calles** (`TAEmpleadoRuta.fcGeometry`: polilínea comprimida, 178 puntos y
  6.96 km, pasa a metros de las casas de la ruta). Por eso marca más que la app; esa cifra no es la que
  guarda la gestión.
- **150 m es lo que cuenta; a 200 m la PAX solo avisa «estás lejos»** (Angel). El 200 está en
  `Conceptos.fiDistanciaRend` (la fila de México; `fiTiempoRend` = 30). Entre 151 y 200 m la PAX no
  avisa y la gestión no cuenta: 26 de 327 gestiones del 28-sep al 13-oct.
- Ninguna tabla marca si una gestión contó. En 39 gestiones de abono o «no puede pagar» (54 registros)
  el banco guardó el domicilio en `0.0, 0.0` (`fcIdDomicilio` 0) y midió unos 10 939 km: nunca en un «no
  estuvo».

**Solo para Angel.** «Lista | Mapa» sale con el gestor `angel` o `angeldos` (`MapaRuta.permitido`). Los
demás ven la ruta como en la v469. *(v476: también `garcia`; ver §46.)*

**El punto de cada cliente: el de su casa** (`domLat`/`domLng`; v471, en la v470 eran dos):
- A los clientes de la ruta se lo pone la carga desde `Cliente_CreditoCU` (no pisa uno que ya exista);
  el gestor lo corrige con el selector del formulario. Angel (12-oct): «Usa las cliente_credito, es lo
  mismo, es la dirección de su casa».
- Lo usan el punto en el mapa, «Cómo llegar» y «Dónde pararme». Un cliente sin punto no entra en la
  cuenta, y se dice cuántos son.
- La v470 leía para «Dónde pararme» un punto del banco aparte (`latBanco`/`lngBanco`) que nadie
  escribía: los 25 de la ruta salían «sin el punto del banco». Se quitó.
- Un punto vale si es número, no es 0 y cae en Tamaulipas (lat 22.2 a 27.7, lng −100.2 a −97.1). Lo
  demás es «sin ubicación».

**El mapa.**
- En la ruta del banco, arriba de las paradas, «Lista | Mapa», como el de Zonas en Clientes. Recuerda
  el último (estado de presentación).
- Google Maps SDK for Android, vista normal, sin map ID: $0 sin tope. La llave llega del secreto
  `MAPS_API_KEY` de GitHub al manifest en el CI. Sin llave, en lugar del mapa: «Falta la llave del mapa
  (MAPS_API_KEY en GitHub).»
- Cada parada es un punto con su número de la ruta. Con marca de hoy (escrito, WhatsApp, vista), tenue;
  con «Sin deuda», en turquesa, como en la lista. *(v484: los de «Ya los gestioné» ya no salen,
  §40.)*
- Al abrir, el encuadre junta todas las paradas con punto.
- Tu ubicación (el punto azul) y un botón para centrarte. El permiso se pide ahí (CLAUDE.md §7). Negado:
  «Sin permiso de ubicación: el mapa no puede mostrar dónde estás.», y el mapa sigue.
- Al tocar una parada, una tarjeta abajo: número, nombre, colonia, pago requerido y la marca de hoy, con
  WhatsApp, «Cómo llegar» (abre Google Maps hasta el punto) y «Ficha».
- «N paradas sin ubicación» abajo del mapa; al tocarlo, pasa a Lista.
- No traza recorrido, no reordena las paradas y no navega dentro de la app.

**«Dónde pararme».**
- Un botón en el mapa. Busca el área desde donde más clientes pendientes de la ruta quedan a 150 m o
  menos de su casa.
- Se calcula con 135 m: el GPS del teléfono se va 10 o 15 m y así no se queda fuera por poco. *(v486: con
  150 m, a pedido de Angel; §42.)*
- El área es la intersección de los círculos de 135 m de esos clientes: desde cualquier lugar dentro se
  alcanza a todos. Se pinta en dorado y su centro lleva la marca **«Párate aquí»**: una etiqueta con
  texto sobre un palito que termina en el punto (v472; en la v470 era un círculo con el número de
  clientes, igual a los de las paradas). «Cómo llegar» lleva a ese punto.
- La tarjeta va compacta (v472): cuántos son («9 clientes»); «Ve a «Párate aquí» o a cualquier parte del
  área dorada: quedas a 150 m o menos de los 9.»; los números de parada en una línea («Paradas 5 · 6 ·
  7», los mismos de los puntos del mapa) y, al tocarla, los nombres con a cuántos metros del punto quedan
  (hasta 8). Botones «Cómo llegar» y «Ya los gestioné», del mismo ancho, que achican la letra antes de
  cortarse.
- Al tocar «Ya los gestioné» salen de la cuenta y aparece la siguiente área; «Deshacer» unos segundos,
  por si fue un toque de más.
- **Lo que se ve (v472):** el mapa se encuadra entre el velo de arriba y lo de abajo (botones y
  tarjeta), después de medir la tarjeta. En la v470 el encuadre usaba el mapa entero y el relleno salía
  de la tarjeta anterior: el área quedaba detrás de la tarjeta (Angel, 12-oct: «no sé en qué lugar o
  punto se refiere»).
- Empate: la más cercana a ti; sin tu ubicación, la que deja más margen.
- Al final quedan los sueltos (ninguno a menos de 270 m de otro): cada uno es su propia área, en su
  punto.
- Los «ya gestionados» se guardan en el teléfono solo por el día. No son intentos de contacto: no
  cambian Hoy, la ficha ni la regla de los 3 días.
- La cuenta (`PuntosDeGestion`, nucleo): se prueban como centro cada cliente y, por cada par a menos de
  270 m, los dos centros del círculo de 135 m que pasa por ambos; gana el que más alcanza. Es exacta y no
  usa servicios de Google: $0.

**De dónde sale cada cosa:**
- las paradas: la ruta del banco de Hoy (`RutaBanco`/`HoyGala`, como hoy);
- los puntos: la cartera cruda (`domLat`, `domLng`);
- las marcas de hoy y «Sin deuda»: como en la lista.

**Piezas:**
- nucleo: `MapaRuta` (quién lo ve, punto válido, el de la casa, el enlace de «Cómo llegar»,
  los textos) y `PuntosDeGestion` (la cuenta), con JUnit;
- hoy: la vista del mapa en la ruta (MapView con el ciclo de vida de HoySheet), los marcadores dibujados
  con Canvas y las dos tarjetas;
- CI: un paso propio para Google Maps (versión con margen) y otro que pone la llave en el manifest (dice
  si llegó; nunca la imprime).

**Interruptores:** `MAPA_RUTA` en false = la ruta de la v469; `DONDE_PARARME` en false = el mapa sin el
botón.

**Cómo se comprueba:**
- `MapaRutaTest`: quién lo ve; puntos válidos e inválidos (texto, 0, NaN, fuera de Tamaulipas); que el
  punto es el de la casa, sin el del banco aparte (v471); el enlace; los textos;
- `PuntosDeGestionTest`: vacío; uno; dos a 250 m (una área) y a 300 m (dos); un grupo de 5 con uno lejos;
  el orden al ir marcando; el empate; que el área deje a cada cliente a 135 m o menos. La distancia es la
  del banco: comprobada fuera del repo contra los 166 casos del MIC (en la prueba, casos inventados);
- fotos: el marco, la tarjeta de la parada y la de «Dónde pararme», cerrada y con los nombres (Paparazzi
  no dibuja Google Maps: el mapa sale vacío, y en su lugar la foto pone la marca «Párate aquí» en medio de
  lo que se ve, para revisar que no quede tapada);
- `compilar-local.py` completo y `pasos-del-ci.py`.

## 35. v473 · «Cerca de mí» (`Gala.CERCA_DE_MI`)

Lo pidió Angel (12-oct), sobre la propuesta: «Sí hazlo y cuando acabes haz merge». Es la tercera de las
funciones de mapa que eligió («quién está cerca de mí»). Según la sesión que carga la ruta, los 711
clientes de su cartera ya tienen coordenada (`domLat`/`domLng`).

**Dónde y quién.** Un atajo **«Cerca»** en el tablero de Hoy, después de «Ruta». Sale solo para
`angel` y `angeldos` (`MapaRuta.permitido`; desde la v476 también `garcia`), con el interruptor encendido.
Los demás gestores ven Hoy como en la v472.

**Qué ve.** El mismo mapa de Google de la ruta (vista normal, sin map ID), centrado en él:
- los clientes a **1 km o menos** de donde está, hasta **30** (los más cercanos), cada uno con un número
  por cercanía (1 = el más cercano);
- el aro del número con el color del estado, siempre con su letrero en la lista (CLAUDE.md §12):
  - naranja `#FF7845`: convenio al corriente;
  - rojo `#FF4D4D`: convenio vencido;
  - azul `#4A9EFF`: del banco (con la capa del MIC) o de tipo ruta;
- un círculo tenue de 1 km alrededor de donde buscó, y su punto azul (el del SDK).

**Abajo, la tarjeta**, compacta como la de «Dónde pararme»:
- «18 clientes a menos de 1 km» (si hay más de 30: «Los 30 más cercanos de 45, a menos de 1 km»);
- los 3 más cercanos, uno por renglón: número, nombre, distancia («a 120 m») y la cifra con su letrero
  debajo. Son tres datos (CLAUDE.md §12);
- «Ver los 18» abre la lista completa, con su propio scroll y alto tope; «Ocultar» la cierra. Al abrir o
  cerrar, el mapa se vuelve a encuadrar en lo que se ve.

**La cifra y el letrero de cada renglón:**
- convenio (tipo convenio con plan, `numeroPagos` > 0):
  - vencido: la cuota semanal y «VENCIDO»;
  - al corriente: la cuota semanal y «PAGA HOY», «paga el lunes» (su `diaPago`) o, sin día, «al
    corriente»;
- del banco (sin plan de convenio y con `pagoRequerido` > 0 o `diasAtraso`): el pago requerido y «pago
  requerido», o «sin cifra» si el banco no la mandó. En la tarjeta del cliente, «Zona · 137 días», como
  en la ruta;
- tipo ruta, sin capa del banco: sin cifra y «RUTA» (CLAUDE.md §10: ruta no trae monto);
- lo demás: sin cifra y «sin cifra».

**Al tocar un renglón o un punto**, la tarjeta del cliente: el mismo renglón de la ruta (número, nombre,
número de cliente, «a 120 m · Zona · 137 días», cifra y letrero, WhatsApp), con «Cómo llegar» (Google
Maps hasta su casa) y «Ficha». Tocar el mapa o «atrás» regresa a la lista.

**Quiénes entran.** Toda la cartera con punto (`MapaRuta.casa`), menos:
- los liquidados (`estadoCliente`);
- los cobrados hoy (un pago de hoy en `historialPagos`, D/M/AAAA);
- los de «Sin deuda» vigente (`SinDeuda.vigente`);
- los no contactables (`esNoContactable`): a esos no se les visita.

**Cuándo se busca.** Al abrir y cada vez que toca el botón de centrarse: con su ubicación de ese
momento. No se reacomoda solo al caminar, para que la lista no cambie en la mano. Si llega una carga
nueva de Firebase, se vuelve a buscar desde el mismo punto (un cobro de hoy lo saca de la lista).

**Sin nadie, o sin ubicación** (ninguna rama sin texto, CLAUDE.md §8):
- nadie a 1 km: «Nadie de tu cartera a menos de 1 km.» y «El más cercano: Nombre, a 2.4 km.», con su punto
  y su tarjeta;
- ningún cliente con punto: «Ningún cliente de tu cartera tiene ubicación todavía.»;
- sin ubicación todavía: «Buscando dónde estás…», y se busca en cuanto llega;
- sin permiso: el aviso de siempre del mapa y «Sin tu ubicación no se puede saber quién está cerca.».

**La distancia** es la del banco (`PuntosDeGestion.metros`), redondeada a 10 m; desde 1 km, en km con un
decimal («a 2.4 km»).

**Lo que no hace:** no avisa al pasar cerca de nadie (§12: avisos sin pedirlos); no traza recorrido; no
tiene ajustes de distancia ni de quiénes entran; no cambia Hoy, la ruta ni «Dónde pararme».

**Piezas:**
- nucleo: `Cercanos` (quién entra, el orden, la cifra, el letrero, el tono y los textos), con JUnit;
- hoy: el atajo y `Nivel.CERCA` en `HoyPantallaGala`; el modo «cerca» de `HoyRutaMapa` (sin «Lista |
  Mapa» ni «Dónde pararme»), con el mismo mapa, ubicación, relleno y encuadre.

**Interruptor:** `CERCA_DE_MI` en false = Hoy sin el atajo, como en la v472.

**Cómo se comprueba:**
- `CercanosTest`: la distancia y su texto; quién entra y quién no; el orden y el desempate; el radio y
  el tope; el más cercano cuando no hay nadie; la cifra, el letrero y el tono de cada caso; textos sin
  vacíos;
- fotos: el tablero con «Cerca»; la lista cerrada y abierta; la tarjeta de un cliente; nadie a 1 km
  (Paparazzi no dibuja Google Maps);
- `compilar-local.py` completo.

## 36. v474 · Las zonas en el mapa (`Gala.ZONAS_EN_MAPA`)

Lo pidió Angel (12-oct): «para cambiar el mapa de cartera, teniendo este Google Maps, ¿puede ser más
precisa las zonas y sus divisiones?». Sobre la comparación (los 215 clientes del Backup), dijo «Sí hazlo y
cuando acabes haz merge».

**Por qué el mosaico no es preciso.** `MapaZonasView` reparte el plano con UN punto por zona (su centro):
la raya entre dos zonas es la mitad del camino entre centros, no tiene que ver con dónde viven los
clientes. En la comparación, 17 de 166 clientes quedaban dibujados fuera de su zona.

**Qué cambia.** En Clientes → Zonas → «Mapa», en lugar del mosaico, el mapa de Google (vista normal, sin
map ID) con cada zona dibujada desde las casas de sus clientes:
- a cada cliente le toca el pedazo de mapa más cerca de él que de cualquier otro cliente, hasta **350 m**;
- los pedazos de los clientes de una misma zona se juntan; la **raya entre dos zonas** pasa justo entre
  sus clientes, y por fuera la zona termina a 350 m de su último cliente;
- un cliente con la zona equivocada sale como una **isla** de su color dentro de la otra zona; una zona con
  clientes en dos lugares, en dos pedazos;
- el color de cada zona es el de siempre (`GalaJoyas`), a media transparencia, con su raya más oscura;
- cada zona lleva su etiqueta: un punto de su color, su nombre y cuántos clientes tiene (el total de la
  cartera, el mismo de la lista), en el cliente más cercano al centro de la zona (cae dentro de ella);
- las etiquetas no se enciman: de la zona con más clientes a la de menos, cada una va centrada, una
  etiqueta arriba o una abajo (la primera que no pise a otra); la que se sale por un lado se corre hacia
  adentro; la que no cabe en ningún lado no sale y aparece al acercar (se acomodan cada vez que el mapa
  se detiene).

**Tocar.** Una zona (o su etiqueta) abre su lista, como el mosaico. El punto tocado es de la zona de su
cliente más cercano si está a 350 m o menos (la misma regla del dibujo). Se mueve arrastrando y se
acerca con dos dedos; mientras se toca el mapa, la página no se desliza.

**El tamaño.** El alto sale del ancho: 5 de alto por 4 de ancho (la maqueta aprobada), y nunca más de 6
décimos de la pantalla, para que siempre quede página que tocar arriba o abajo del mapa. El encuadre, una
vez al abrir: la ciudad; después el mapa se queda donde lo dejó el gestor.

**Lo de abajo del mapa.** Las fichas de siempre, con:
- las zonas lejanas (su centro a más de **10 km** del centro de la cartera, como Jaumave): siguen en el
  mapa, pero el encuadre es el de la ciudad;
- las zonas sin ningún cliente con punto;
- «Sin zona», al final (no es un lugar: no se dibuja).
El rótulo dice lo que hay: «Fuera de la ciudad», «Sin ubicar en el mapa» o los dos.

**Quién lo ve.** Angel y Angel Pruebas (`MapaRuta.permitido`; desde la v476 también García), con la llave
del mapa. Sin llave o sin los servicios de Google, el mosaico de siempre. Los demás gestores, el mosaico.

**Precisión.** Tan precisa como las coordenadas de los clientes (`domLat`/`domLng`, las de
`Cliente_CreditoCU` que pone la carga). No usa los límites oficiales de las colonias.

**Cómo se dibuja.**
- nucleo · `ZonasPrecisas` (Kotlin puro, JUnit):
  - la celda de cada cliente: un círculo de 350 m (polígono inscrito) recortado por la mediatriz con cada
    vecino a menos de 700 m;
  - cada lado sabe si es raya de zona (vecino de otra zona o el borde de afuera);
  - las zonas (cuántos, etiqueta, en la ciudad o lejos), el recuadro de la ciudad y la zona de un punto;
  - dónde va cada etiqueta (`acomodar`): centrada, arriba, abajo, corrida en la orilla o escondida.
- dos tiempos: el resumen (zonas, etiquetas, toque, encuadre y fichas) sale al momento; las celdas, que
  con 700 clientes ya pesan, en su hilo. Una carga nueva con los mismos clientes, zonas, puntos y colores
  (un pago registrado) no recalcula nada.
- cartera:
  - `ZonasDibujo` pinta las celdas y las rayas con Canvas;
  - `ZonasTeselas` lo sirve al mapa como capa de teselas, nítida en cualquier acercamiento;
  - `ZonasMapaGala` lleva el mapa, las etiquetas, el toque y el ciclo de vida;
  - `ZonasMapaMarco` da el alto y no deja que la página se robe el arrastre.
- si algo falla (crear el mapa, cargarlo, calcular las celdas), queda en la Traza y va el mosaico.

**Interruptor:** `ZONAS_EN_MAPA` en false = el mosaico de la v473.

**Cómo se comprueba:**
- `ZonasPrecisasTest`: la mediatriz entre dos zonas y la zona de un punto; el radio de la celda; qué lados
  son raya; la isla; la zona lejana y el recuadro de la ciudad; el recuadro del resumen es el de las
  celdas; dos cargas con los mismos clientes son iguales; qué clientes entran; dónde va cada etiqueta;
  vacío;
- foto de Clientes con las zonas dibujadas (Paparazzi no dibuja Google Maps: la foto pinta el dibujo de
  las zonas solo, con una isla y una zona lejana en las fichas), en normal y en Modo Sol;
- `compilar-local.py` completo.

## 37. v475 · «Desde aquí» (`Gala.DESDE_AQUI`)

Lo pidió Angel (12-oct), con las zonas en el mapa ya probadas: «una opción más en la ruta del banco
parecida a la de dónde pararme para gestionar, también una que me marque los clientes a 150 mts pero de
mi ubicación actual». Sobre la propuesta dijo «Sí hazlo y cuando acabes haz merge».

**Qué es.** «Dónde pararme» dice a dónde ir para alcanzar a más clientes de la ruta. «Desde aquí» dice a
quién alcanza **desde donde está parado ahora**: las paradas de la ruta cuya casa queda a **150 m o
menos** de su ubicación de este momento, las que puede gestionar sin moverse (el banco mide contra el
domicilio, como en «Dónde pararme»).

**Dónde.** Un botón «Desde aquí» en el mapa de la ruta del banco, en su propio renglón debajo de «Dónde
pararme» (los dos con «centrarme» a la derecha no caben en un teléfono de 360 dp). Solo para quien ve el
mapa (`MapaRuta.permitido`: Angel y, desde la v476, García). Dentro de «Desde aquí» (y de «Dónde pararme») queda un solo botón,
«Ver paradas», para volver.

**Qué entra.** Las paradas de hoy sin «Ya los gestioné», con punto (`MapaRuta.casa`), una vez cada
cliente: las mismas que cuenta «Dónde pararme».

**El mapa.**
- un círculo de 150 m alrededor del gestor (su punto azul en medio);
- las paradas dentro, en dorado (como el área de «Dónde pararme»);
- las demás, tenues; si no hay nadie dentro, la más cercana con su color normal. *(v484: las gestionadas ya no
  salen, §40.)*
- Se encuadra al entrar (el círculo y los de dentro) y al tocar «centrarme». Al caminar, el círculo y
  las marcas se mueven con él; el mapa no se mueve solo.

**La tarjeta** (como la de «Dónde pararme»):
- «3 clientes desde aquí» y «Estás a 150 m o menos de su casa.»;
- los números de parada en una línea y «Ver nombres», con la distancia de cada casa a él («a 120 m»); las
  de más de 135 m dicen «a 142 m · orilla» (los 15 m de margen para el GPS con que calcula «Dónde
  pararme»): conviene acercarse un poco;
- «Ya los gestioné» marca a los de dentro (con su «Deshacer», el mismo de «Dónde pararme») y salen de la
  cuenta;
- si su ubicación tiene más de ±30 m de error: «Tu ubicación tiene ±45 m: en la orilla de los 150 m el
  banco podría medir distinto.»;
- los que no tienen punto: «N clientes sin ubicación: no entran en la cuenta» (el mismo aviso).
- Nadie dentro: «Nadie desde aquí», «Nadie de la ruta a 150 m de ti. La más cercana: parada 7, a 240 m.»
  y «Cómo llegar» a esa casa.
- Todos gestionados: «Listo» y «Ya no quedan clientes por alcanzar en la ruta.», con «Ver paradas».
- Sin ubicación todavía: «Buscando dónde estás…». Sin permiso: «Sin tu ubicación no se puede saber a quién
  alcanzas.» y «Buscar dónde estoy», que lo pide.

**Se actualiza al caminar**: con cada ubicación nueva (cada 5 s o 5 m, lo que ya escucha el mapa) se
vuelve a contar y se repinta. Con una carga nueva de la ruta, también.

**Cómo se dibuja.**
- nucleo · `DesdeAqui` (Kotlin puro, JUnit): quién queda a 150 m o menos (más cercano primero), la más
  cercana de fuera, el aviso de la precisión y los textos.
- hoy · `HoyRutaMapa`, modo `AQUI`: el botón, el círculo, las marcas, la tarjeta y la actualización.

**Interruptor:** `DESDE_AQUI` en false = el mapa de la v474, sin el botón.

**Cómo se comprueba:**
- `DesdeAquiTest`: el radio (150 m dentro, 151 fuera), el orden, la más cercana de fuera, sin pendientes,
  la orilla (135 m no, 136 sí), la precisión (30 m no avisa, 31 sí) y los textos sin vacíos;
- fotos del mapa de la ruta con los dos botones, «Desde aquí» con tres dentro, con los nombres y el aviso
  de la precisión, y sin nadie dentro, en normal y en Modo Sol;
- `compilar-local.py` completo.

## 38. v479 · «Escribirle mañana» (`Gala.ESCRIBIR_MANANA`)

Lo pidió Angel (16-oct): «una opción dentro de las tarjetas de los clientes así como la de "no tiene
deuda" pero una que sea para que marque esos clientes y los ponga en otro apartado para mandarles
mensajes al día siguiente […] cuando termino mi turno, en casa checo los clientes potenciales […] y
normalmente lo hago en un cuaderno». Vio la maqueta y dijo «Sí, hazlo». Eligió:
- el nombre «Escribirle mañana», y la lista «Para escribir hoy»;
- que los que no alcanzó se queden para el otro día, con un botón para quitar a todos;
- un renglón también en Hoy.

**El dato.** `escribirManana` en el cliente (Firebase): `{ el: "16/10/2026", ms: <número> }`.
- `el`: el día en que toca escribirle, D/M/AAAA sin ceros (CLAUDE.md §10).
- `ms`: cuándo lo apartó. Sirve para saber si ya le escribió **después** de apartarlo.
- Lo escribe la ficha con `update` (lo demás del cliente no se toca); «Quitar» lo borra. Las ediciones del
  cliente (formulario nativo y JS) también son `update`: no lo pisan.
- Se ve en todos los teléfonos del gestor. García lo tiene igual, en su base.

**El día.** Apartado a las 5 de la mañana o después, es para el día siguiente; de madrugada (antes de las
5), para ese mismo día (`EscribirManana.HORA_DE_CORTE`).

**Dónde va cada uno** (`EscribirManana.cuando`, nucleo, JUnit). Nada se guarda: se calcula.
- **Ya le escribiste**: un escrito o un WhatsApp (los intentos de `ContactoLector`) con hora igual o
  posterior a `ms`. Sale de todo; la marca se queda en Firebase sin efecto hasta que se aparte otra vez.
  La vista y el recado no cuentan: abrir la ficha o escribirle a una referencia no es escribirle a él.
- **Para hoy**: `el` es hoy.
- **De antes**: `el` ya pasó y no le escribió. Se queda en la lista con «DE AYER» (o «DEL LUN 13») hasta
  que le escriba o lo quite.
- **Para mañana**: `el` todavía no llega.
- Una marca que no se entiende no cuenta (no tumba la lista).

**La ficha.** Debajo de «Sin deuda» (sin ese interruptor, debajo de Llamar · Escribir · Cómo llegar).
- Sin apartar (o ya escrito): **«Escribirle mañana»**, con borde fucsia, el ícono del separador y 52 dp.
- Apartado: fucsia sólido con letra oscura: «Para escribirle mañana, jueves 16 · Quitar» (hoy: «Para
  escribirle hoy · Quitar»; de antes: «Para escribirle desde el martes 14 · Quitar»).
- Un toque aparta o quita, con el aviso «Apartado para escribirle mañana, jueves 16» o «Ya no está
  apartado». Si Firebase no lo acepta, «No se pudo guardar: …» con la causa.
- **Fucsia `#EC7FE6`** (`GalaEscribir`): ningún otro estado de la app usa ese tono. En Modo Sol,
  `Gala.tono` lo oscurece hasta que se lea. El color nunca va solo: siempre con su texto.

**Hoy.** Un renglón debajo del anillo, encima de los atajos, solo en Hoy por contacto (con la cartera
nativa) y solo si hoy tiene apartados (escritos o no):
- el separador en un círculo, «Para escribir hoy» y «los que apartaste» (si ya les escribió a todos, «ya
  les escribiste a todos»);
- a la derecha, en fucsia, cuántos faltan y «DE 8»;
- al tocarlo, Clientes con el filtro «Escribir hoy» (`CarteraGala.filtroAlAbrir`).
- No cambia la cifra grande ni las zonas: los apartados siguen donde estaban.
- Con `HASTA_QUITARLO` en false (la v479), de noche: si no falta nadie de hoy y hay apartados para
  mañana, el renglón dice «Para mañana · los que apartaste para el viernes 16»; con pendientes de hoy,
  abajo «y 6 para mañana» (`EscribirManana.renglon`).

**v480 · Hasta que los quites (`EscribirManana.HASTA_QUITARLO`).** Angel apartó de noche y no vio la
lista; luego pidió: «Que salgan siempre no al día siguiente, hasta que yo los borre». Desde la v480:
- al apartarlo sale **de una vez** en «Para escribir hoy» (Hoy, «Para atender» y el filtro), sin esperar
  al día siguiente;
- **se queda hasta que lo quite**: «Quitar» en su ficha o «Quitar a todos» al final de la lista (antes
  «Quitar a todos los de hoy»), que pregunta «¿Quitar a los 6 de la lista?»;
- **escribirle no lo saca**: cuenta en «ya les escribiste» («Te faltan 4 de 6») y su renglón lo dice (la
  marca de hoy, «WhatsApp 10:32», con el renglón apagado; de días antes, «Descansa hasta…»). Su ficha
  sigue «Para escribirle … · Quitar»;
- ya no hay «DE AYER», «PARA MAÑANA» ni la línea «Ya les escribiste a 3 · están en «Escritos hoy»».
- El número del filtro cuenta a todos los de la lista. El dato no cambia (`{el, ms}`): `el` se sigue
  guardando y lo dice la ficha.
- `HASTA_QUITARLO` en false = la v479 (al día siguiente; se van al escribirles), con lo de noche de arriba.

**Clientes · «Para atender».** Una tarjeta a lo ancho, encima de las cuatro de siempre, con el borde y la
cifra en fucsia:
- con apartados para hoy: «5 de 8 · Para escribir hoy · los que apartaste» (si ya les escribió a
  alguno, «ya les escribiste a 3»);
- sin nada para hoy y con apartados para mañana: «6 · Para mañana · los que apartaste para el jueves 16»;
  con `HASTA_QUITARLO` en false, también si ya les escribió a todos los de hoy, y con pendientes de hoy,
  abajo «y 6 para mañana» (con `HASTA_QUITARLO`, la v480, no hay «para mañana»: ya están en la lista);
- sin nada: «0 · Para escribir hoy · apártalos desde su ficha».
- Al tocarla, la lista con el filtro «Escribir hoy».

**El filtro «Escribir hoy».** En la fila de filtros, después de «Todos», con su número (los que faltan
hoy, contando los de antes). La lista:
- los de hoy y los de antes, **por zona**, como «Para volver a escribir»;
- cada renglón con su WhatsApp de siempre y una línea: «Apartado hoy», «Apartado anoche» (ayer desde las
  6 de la tarde), «Apartado ayer» o «Apartado el martes 14». Si todavía no pasan sus 3 días, en su lugar
  y en ámbar: «Descansa hasta el viernes 17» (sigue en la lista: él decide);
- los de antes llevan la etiqueta fucsia «DE AYER» o «DEL LUN 13»;
- debajo, «Ya les escribiste a 3 · están en «Escritos hoy»» (si hay);
- el botón **«Quitar a todos los de hoy»** (borde rosa, el bote, 52 dp), si falta alguno. Pregunta antes:
  «¿Quitar a los 5 de hoy de la lista?» · «Solo salen de esta lista. No se borra nada de los clientes, y
  puedes volver a apartarlos.» · Cancelar / Quitar. Quita la marca de los que faltan (una sola escritura a
  `clientes`) y avisa «Quitaste a 5 de la lista»;
- al final, el grupo **«PARA MAÑANA»** con los que apartó para el día siguiente (A–Z): en la noche ve su
  lista antes de dormir. El botón no los toca.
- Título «Para escribir hoy»; debajo, «Te faltan 5 de 8 · por zona» («Ya les escribiste a los 8»; sin
  nada para hoy, «Nadie para hoy»).
- Vacía: «Nadie apartado» · «Aquí salen los que apartas con «Escribirle mañana» en su ficha.»
- Buscando, como los demás filtros: A–Z, sin el botón.

**No hace:** no avisa ni manda mensajes solo; no cambia «Sin deuda», la regla de los 3 días, Hoy por
contacto ni la ruta; no pone etiqueta en las otras listas.

**Interruptor:** `ESCRIBIR_MANANA` en false = ni el botón, ni el renglón de Hoy, ni la tarjeta, ni el
filtro. Las marcas guardadas se quedan en Firebase sin efecto.

**Cómo se comprueba:**
- `EscribirMananaTest`: el día (antes y después de las 5, fin de mes y de año), leer la marca, dónde va
  cada uno (escrito y WhatsApp después de apartarlo; vista, recado y lo de antes de apartarlo no
  cuentan), las cuentas, los textos y que ninguno salga vacío;
- `ClientesGalaTest`: quién deja el filtro, el número, los grupos (zonas, «PARA MAÑANA»), la etiqueta, el
  pie con el botón y los textos vacíos;
- `HoyContactoTest`: el renglón de Hoy;
- fotos de la ficha (sin apartar y apartado), de Hoy, de «Para atender» y de la lista, en normal y en Modo
  Sol;
- `compilar-local.py` completo.

## 39. v482 · «Dónde pararme»: por cercanía y uno por uno

Angel pidió sugerencias para «Dónde pararme» y eligió dos (20-oct). Con su ruta del 13-oct (29 clientes,
27 con punto), la cuenta de la v470 da 8 lugares (13, 4, 3, 3 y cuatro de 1), y al tocar «Ya los
gestioné» lo mandaba al que alcanza a más, aunque quedara lejos: unos 7.6 km en línea recta entre
lugares; en orden de cercanía, los mismos 8 en 4.7 km.

**1 · El plan del día, por cercanía** (`PuntosDeGestion.plan`, nucleo, JUnit).
- Los lugares son los de siempre: cada uno, el área desde donde más clientes de los que quedan están a
  135 m o menos (§34). Solo cambia el orden.
- El primero, el más cercano a donde estás; sin tu ubicación, el que alcanza a más. Cada siguiente, el
  más cercano al anterior (de centro a centro). No traza calles ni líneas.
- En el mapa se ven todos a la vez: el actual como hasta ahora (área dorada y «Párate aquí»); los demás,
  con su área en dorado tenue y una etiqueta chica, oscura, con «Lugar 2», «Lugar 3»… en el orden (no un
  círculo con número: se confundiría con las paradas). Tocarlas no hace nada.
- La tarjeta lleva arriba, en letras chicas, «LUGAR 1 DE 8» (en el último, «ÚLTIMO LUGAR»); lo demás como
  en la v472.
- Al abrir, el encuadre junta todos los lugares (se ve el plan); después de «Ya los gestioné», el lugar
  actual.
- Al tocar «Ya los gestioné», el siguiente es el más cercano a donde estás (sin ubicación, al lugar que
  terminaste) y la cuenta baja: «LUGAR 1 DE 7».
- **No se reordena solo.** Con datos nuevos o al moverte, el lugar actual se queda mientras sus clientes
  sigan pendientes; el orden solo cambia al marcar.

**4 · Marcar uno por uno** (en «Ver nombres»).
- Se ven todos los del lugar (antes, hasta 8); con más de 4, la lista lleva su propio scroll, con tope
  del 40 % de la pantalla (como «Ver los 18» de «Cerca de mí»), para que el mapa se siga viendo.
- Cada nombre lleva a la derecha un botón de 48 dp: «Listo» (palomita, dorado), que es lo que hace
  «Ya los gestioné» con él; al tocarlo cambia a «Se queda» (reloj, ámbar): ese cliente no se marca. Otro
  toque lo regresa. («Listo» y no «Gestionado»: con la palabra larga, el nombre casi no se veía.)
- El botón de abajo dice lo que va a hacer: «Ya los gestioné» (todos), «Ya los gestioné (8 de 9)» (si
  dejaste alguno) o «Dejar este lugar» (si los dejaste todos: no marca a nadie).
- **Los que se quedan siguen pendientes**: entran en otro lugar si les queda cerca de otros; si no, su
  lugar va al final del plan. Un lugar hecho solo de clientes que dejaste no vuelve a salir primero.
  Los que dejaste se guardan en el teléfono solo por el día, como los gestionados (`GalaEstado`).
- El aviso de abajo: «8 gestionados», «8 gestionados · 1 se queda» o «Lo dejaste para el final», con su
  «Deshacer», que regresa todo (los marcados y los que se quedaron).
- Al cambiar de lugar, todos vuelven a «Listo».
- «Desde aquí» no cambia: su «Ya los gestioné» marca a todos los de dentro del círculo.

**No hace:** no traza recorrido, no cuenta minutos ni kilómetros, no usa otros domicilios del cliente
(la sugerencia 2 no se pidió) y no cambia la cuenta de cada área (135 m, la del banco).

**Interruptor:** `Gala.PLAN_PARARME` en false = «Dónde pararme» de la v472: un área a la vez, la
siguiente la que alcanza a más, y «Ya los gestioné» marca a todos.

**Cómo se comprueba:**
- `PuntosDeGestionTest`: el plan tiene las mismas áreas que llamar a `mejor` una y otra vez; el orden
  por cercanía (desde el gestor y sin ubicación); el actual se queda primero; los que se dejaron van al
  final; cada área deja a sus clientes a 135 m o menos;
- `MapaRutaTest`: «LUGAR 1 DE 8», «ÚLTIMO LUGAR», «Lugar 2», el botón y el aviso según cuántos se marcan,
  sin textos vacíos;
- fotos: la tarjeta con «LUGAR 1 DE 8», los nombres con «Listo» y uno en «Se queda», y el botón
  «Ya los gestioné (8 de 9)»; en normal y en Modo Sol;
- `compilar-local.py` completo.

## 40. v484 · Los gestionados ya no salen en el mapa (`Gala.OCULTAR_GESTIONADOS`)

Angel (20-oct): «En el mapa de ruta actualmente cuando ponga que ya gestione a un cliente puedes hacer que
desaparezca solamente del mapa, para no confundirme y organizarme mejor». Hasta la v482, los de «Ya los
gestioné» salían tenues en «Dónde pararme» y en «Desde aquí», y en las paradas con su color de siempre,
revueltos con los que faltan.

**Quiénes.** Los que marcaste hoy con «Ya los gestioné»: en «Dónde pararme» (los que tenían «Listo») o en
«Desde aquí». Los que solo tienen marca de hoy (escrito, WhatsApp, vista) siguen como antes, tenues: abrir
la ficha o escribirle no es haberlo gestionado. Los que dejaste en «Se queda» siguen pendientes y se ven.

**Dónde desaparecen:** en todo el mapa de la ruta: las paradas, «Dónde pararme» y «Desde aquí». Se van al
tocar «Ya los gestioné» y regresan con su «Deshacer». Al día siguiente vuelven todos (los gestionados son
solo del día, §34).

**Solo del mapa.** La lista de la ruta, Hoy, la ficha y Clientes no cambian: ahí siguen todos. «Cerca de
mí» tampoco (es la cartera a 1 km, no la ruta).

**Lo que se ve:**
- Los que quedan, con su número de siempre: los números no se recorren, son los de la lista.
- Abajo, en las paradas, el mismo botón de «2 paradas sin ubicación» dice también cuántos ya no salen:
  «8 gestionados ya no salen», o «8 gestionados · 2 sin ubicación» si también faltan puntos. Al tocarlo
  pasa a la lista, donde están todos.
- Si ya gestionaste a todos los que tienen ubicación, en medio del mapa: «Ya gestionaste todas las paradas
  con ubicación. Siguen en la lista.»
- Al abrir, el encuadre junta las paradas que quedan (si no queda ninguna, todas las que tienen punto).
- En «Dónde pararme» y «Desde aquí» la tarjeta no cambia: el aviso de «Ya los gestioné» («8 gestionados»,
  con «Deshacer») ya dice cuántos se fueron.

**No hace:** no agrega un botón para volver a verlos ni para desmarcar a uno (eso es «Deshacer», al
momento); no cambia la cuenta de «Dónde pararme» ni la de «Desde aquí», que ya los dejaban fuera.

**Interruptor:** `Gala.OCULTAR_GESTIONADOS` en false = la v482: tenues en «Dónde pararme» y en «Desde
aquí», y con su color en las paradas.

**Cómo se comprueba:**
- `MapaRutaTest`: `enMapa` deja fuera a los gestionados solo con el interruptor, los cuenta una vez cada
  cliente y cuenta las paradas sin punto como antes; los textos de abajo y el de todas gestionadas, sin
  textos vacíos;
- fotos: las paradas con «8 gestionados · 2 sin ubicación» y con todas gestionadas; en normal y en Modo
  Sol (Paparazzi no dibuja Google Maps: se ven el botón de abajo y el aviso);
- `compilar-local.py` completo.

## 41. v485 · «Ya lo gestioné» de uno en uno (`Gala.GESTIONAR_UNO`)

Angel, con la v484 (20-oct): «Funciona, al seleccionar de uno en uno también quisiera poder marcarlos que
ya los gestioné». En el mapa de la ruta, al tocar una parada sale su tarjeta (el renglón, «Cómo llegar» y
«Ficha»), pero para marcarla había que ir a «Dónde pararme» o a «Desde aquí».

**El botón.** En la tarjeta de la parada, abajo y a todo lo ancho: «Ya lo gestioné» (palomita, dorado),
48 dp, donde cae el pulgar. «Cómo llegar» y «Ficha» siguen arriba, del mismo ancho; el dorado pasa a «Ya lo
gestioné», como en la tarjeta de «Dónde pararme» («Cómo llegar» en vidrio y «Ya los gestioné» en dorado).

**Al tocarlo:**
- ese cliente cuenta como gestionado hoy (el mismo de «Dónde pararme» y «Desde aquí»: sale de sus
  cuentas);
- la tarjeta se cierra y su punto se va del mapa (§40); el botón de abajo suma uno («6 gestionados · 2 sin
  ubicación»);
- el aviso de abajo: «Parada 7 · gestionado», con «Deshacer», que lo regresa al mapa con su tarjeta
  abierta.

**No hace:** no es un intento de contacto (no cambia Hoy, la ficha ni la regla de los 3 días); no agrega
nada a «Desde aquí» ni a «Cerca de mí»; no quita «Ficha» (también se abre tocando el renglón, como en la
lista).

**Interruptor:** `Gala.GESTIONAR_UNO` en false = la tarjeta de la v484 («Cómo llegar» en dorado y
«Ficha»).

**Cómo se comprueba:**
- `MapaRutaTest`: el botón, lo que lee TalkBack (con y sin los gestionados fuera del mapa) y el aviso, sin
  textos vacíos;
- fotos: la tarjeta de la parada con «Ya lo gestioné»; después de tocarlo, la tarjeta cerrada, «Parada 3 ·
  gestionado» con «Deshacer» y «1 gestionado · 2 sin ubicación»; en normal y en Modo Sol;
- `compilar-local.py` completo.

## 42. v486 · «Dónde pararme» con los 150 m (`Gala.PARARME_150`)

Angel (22-oct), después de revisar si «Dónde pararme» asegura los 150 m: «Amplialo a 150mts». Hasta la v485
la cuenta usaba 135 m, para dejar 15 m al error del GPS del teléfono. Revisado con el código de la app
(3,000 rutas inventadas y dos rutas reales): desde cualquier punto del área dorada, los clientes del lugar
quedaban a 135.06 m o menos con la cuenta del banco. Y la cuenta es la del banco: en 26 gestiones donde
la de la app y la de Android (Vincenty) se separan 3 m o más, el banco coincide con la de la app en las 26.

**La cuenta.** Con 149.5 m: los 150 del banco, medio metro abajo. Con 150 justos, la orilla del área
quedaba hasta a 150.05 m con la cuenta del banco, y a 150.3 m en una ruta con Victoria y Jaumave juntas
(el plano de la cuenta se estira unos decímetros); con 149.5, a 149.55 y 149.81. Medio metro no cambia a
quién alcanza. Las áreas salen un poco más grandes: en 3,000 rutas inventadas, un 10 % menos de lugares;
en las dos rutas reales de Angel, los mismos 6 y 7 lugares (en la del 13-oct pasa un cliente de un lugar
a otro y el recorrido entre lugares baja de 5.0 a 4.4 km).

**Lo que se pierde: el margen del GPS.** En la orilla del área dorada, un GPS que se vaya unos metros deja
al cliente fuera de los 150 m. Por eso:
- en «Ver nombres», los que quedan a más de 135 m de «Párate aquí» llevan «orilla» debajo de su distancia,
  en ámbar («a 142 m» / «orilla»), como en «Desde aquí» (la palabra va siempre: el color nunca solo);
- lo seguro es pararse en «Párate aquí» y no en la orilla del área; con «Desde aquí» se confirma en el
  momento (mide desde donde estás y avisa si el GPS trae más de ±30 m).

**No cambia:** «Párate aquí» (el centro del área), el orden del plan, «Listo / Se queda», «Desde aquí» (ya
contaba con 150 m) ni «Cerca de mí». El texto de la tarjeta ya decía «quedas a 150 m o menos».

**Interruptor:** `Gala.PARARME_150` en false = la cuenta con 135 m de la v485, sin «orilla».

**Cómo se comprueba:**
- `PuntosDeGestionTest`: con 149.5 m, dos clientes a 290 m entran en un solo lugar y a 300 m no; en rutas
  inventadas, el centro, los vértices del contorno y puntos sobre sus orillas quedan a la distancia de la
  cuenta (más 0.1 m) o menos de cada cliente, con 135 m y con 149.5 m;
- `MapaRutaTest`: «a 142 m» con «orilla» debajo, «a 135 m» sin ella;
- fuera del repo: las 3,000 rutas inventadas, las reales y rutas de Victoria con Jaumave, con 149.5 m:
  nada arriba de 150 m;
- fotos de «Dónde pararme» con los nombres; `compilar-local.py`.

## 43. v487 · El último abono en la ficha (`Gala.ULTIMO_ABONO`)

Angel (22-oct): «En las fichas de los clientes puedes poner también el último día que pago el cliente,
así los de mi ruta de día a día puedo ver cuándo fue que abono». El último abono ya llega con los
archivos del banco (`fechaUltAbono` AAAA-MM-DD e `importeUltAbono`, `herramientas/archivos-del-banco.md`),
pero ninguna pantalla lo enseñaba.

**Dónde.** En la ficha para consultar (§28), dentro de la tarjeta «Del banco», debajo de requerido,
sugerido y días de atraso (ya son tres datos en ese renglón): un renglón propio.

**Qué dice.** «Último abono: $500, el mié 15 oct (hace 7 días)»; «(hoy)» y «(ayer)» cuando toca. La fecha
siempre con su importe: la fecha sola no es pago (CLAUDE.md §10); con importe 0 o sin él, no hay abono.
Con lo del banco pero sin abono: «Sin abonos en los datos del banco» (nunca un renglón vacío, §8). Si el
cliente solo tiene el abono (sin cifras), la tarjeta sale con ese renglón.

**No cambia:** la fecha de arriba («datos del 3 oct», la de las cifras), «Compartir» ni la ficha de los
convenios (sus pagos ya salen en su historial). No escribe nada: solo lee lo que trae la carga del banco.

**Interruptor:** `Gala.ULTIMO_ABONO` en false = la tarjeta «Del banco» de la v486.

**Cómo se comprueba:**
- `FichaConsultaTest`: el texto con hoy, ayer y hace N días; la fecha sin importe (o con 0) no es abono;
  AAAA-MM-DD y D/M/AAAA; la tarjeta con solo el abono; sin la hora (`banco` sin `ahora`), como antes;
- foto de la ficha con «Último abono»; `compilar-local.py`.

## 44. v488 · Elegir el lugar en «Dónde pararme» (`Gala.ELEGIR_LUGAR`)

Angel (23-oct): «La opción de "párate aquí" me muestra ya todos los puntos para visualizar o organizarme
mejor pero me gustaría también que me dejara seleccionar qué punto quiero, ya que no me deja seleccionar
a menos que termine de gestionar los clientes de ese punto». Hasta la v487, tocar «Lugar 2», «Lugar 3»…
no hacía nada (§39): el único camino a otro lugar era marcar el actual.

**Qué se toca.** En «Dónde pararme», cualquier cosa de otro lugar:
- su etiqueta («Lugar 3»);
- su área en dorado tenue;
- el número de uno de sus clientes.

Tocar lo del lugar actual no hace nada, como hasta ahora.

**Qué pasa.**
- Ese lugar pasa a ser el actual tal cual se veía (los mismos clientes, la misma área): área dorada,
  «Párate aquí» y su tarjeta («LUGAR 1 DE 8», sus paradas, «Cómo llegar», «Ya los gestioné»). El mapa se
  acerca a él, como después de marcar.
- Los demás se vuelven a ordenar desde él: «Lugar 2» es el más cercano al que elegiste, y cada siguiente
  el más cercano al anterior (§39). El que era el actual queda como uno más, tenue y con su número:
  tocarlo lo regresa.
- Vibra al tocar, como los demás toques del mapa.
- Si «Ver nombres» estaba abierto, se cierra, y los «Se queda» vuelven a «Listo» (como al cambiar de
  lugar, §39).

**Se queda elegido** con datos nuevos y al moverte (el plan no se reordena solo, §39), hasta que:
- marcas «Ya los gestioné»: el siguiente es el más cercano a donde estás, como hasta ahora;
- eliges otro lugar;
- sales con «Ver paradas» o cierras el mapa;
- usas «Deshacer»: regresa el lugar que marcaste, como hasta ahora.

Si ya no queda ninguno de sus clientes pendiente (llegó otra ruta), vuelve el plan de siempre.

**La cuenta** (`PuntosDeGestion.elegir`, nucleo, JUnit): el elegido va primero con sus clientes que sigan
pendientes, en el área de ellos (la intersección de sus círculos, con su centro); los demás son el plan de
siempre de los que quedan (§39), empezando por el más cercano al elegido. El elegido no se agranda con
clientes de otros lugares: es el que viste. No cambia el radio ni cómo se arma cada área.

**Qué lugar se tocó** (`MapaRuta.lugarTocado`, nucleo, JUnit): la etiqueta y el área de cada lugar llevan
la marca del lugar (sus clientes); el número de una parada, su cliente. Una marca que ya no es de ningún
lugar (el plan cambió entre que se vio y se tocó) no hace nada.

**El tamaño:** la etiqueta tenue sube a 48 dp de alto con aire transparente arriba (CLAUDE.md §7); se ve
igual. El área tenue y los números de sus clientes también se tocan.

**TalkBack:** la etiqueta lee «Lugar 3 · 2 clientes. Tócalo para ir ahí primero».

**No hace:** no cambia los lugares (los mismos grupos), no guarda la elección para otro día, no agrega
botones, listas ni menús. Las paradas, «Desde aquí» y «Cerca» no cambian. Con `Gala.PLAN_PARARME` en false
no hay otros lugares que tocar.

**Interruptor:** `Gala.ELEGIR_LUGAR` en false = la v487: tocar los demás lugares no hace nada.

**Cómo se comprueba:**
- `PuntosDeGestionTest.elegir`: el elegido va primero con los mismos clientes, el mismo centro y el mismo
  contorno; el resto es el plan de los que quedan, empezando por el más cercano al elegido; con algunos de
  sus clientes ya marcados, el lugar con los que quedan; sin ninguno, el plan de siempre; cada área deja a
  sus clientes a la distancia de la cuenta o menos;
- `MapaRutaTest.lugarTocado`: la etiqueta, el área y el número de un cliente dan su lugar; la marca de
  otro plan, «Párate aquí» y un cliente sin lugar no dan ninguno; lo que lee TalkBack, sin textos vacíos;
- foto: «Dónde pararme» después de tocar el número de la parada 7 (el lugar de la otra cuadra, con su
  tarjeta); en normal y en Modo Sol;
- `compilar-local.py`.

## 45. v489 · «Mandar a la PAX» (`Gala.MANDAR_PAX`)

Angel (25-oct): «¿Crees que sea posible conectar mi celular y la PAX? Esto con el fin de en el celular
copiar el número de cliente y en la PAX pegarlo». Probó con una app de teclado Bluetooth: la PAX deja
vincular y lo que se teclea entra en su campo. Pidió «solo números, y que sí le dé Enter».

**Cómo funciona.** El celular se vuelve un teclado Bluetooth para la PAX (el perfil de teclado de
Android, `BluetoothHidDevice`, desde Android 9). En la PAX no se instala nada: Android ya sabe usar
teclados.

**El botón.** En la ficha, dentro de la tarjeta del número, debajo del número: «Mandar a la PAX», dorado,
con el ícono de teclado, de 48 dp de alto. Sale si el cliente tiene número y el celular tiene Android 9
o más. El botón de copiar se queda.

**Qué escribe.** Solo los números del número de cliente («01-01-09364-1709437» → «0101093641709437») y
Enter (`TecladoPax.digitos`, `TecladoPax.teclas`). Sin letras ni guiones: el guion sale distinto según
el teclado que tenga configurado la PAX.

**v491 · Antes de los números, borra el campo** (Angel, 25-oct, con un video de la PAX: «para buscar a otro
tengo que borrar el número de cliente anterior y poner uno nuevo, ¿eso no hace la app?»). En la «Búsqueda
de clientes» de la PAX se queda el número de la búsqueda anterior y lo nuevo saldría pegado al viejo.
Ahora lo primero que se manda es Ctrl+A y Retroceso (seleccionar todo y borrarlo) y, por si la app de la
PAX no entiende Ctrl+A, Fin y 25 retrocesos (más que el número más largo con guiones). En un campo vacío
los retrocesos no hacen nada. Todo el envío del número más largo tarda menos de 3.5 s
(`TecladoPax.reportesMandar`). Borra lo que tenga el campo donde esté el cursor: se usa con la búsqueda
abierta, como hasta ahora. Sin guiones, confirmado: con la v490, la búsqueda de la PAX de Angel (A910)
encontró al cliente con solo los números.

**La primera vez** (y cuando la PAX recordada ya no está vinculada), dentro de la ficha sube el panel
«Conectar con la PAX»:
1. «Hacer visible»: Android pregunta si deja ver el celular 2 minutos.
2. En la PAX: Ajustes → Bluetooth → Vincular dispositivo nuevo → el nombre del celular. Si ya sale entre
   los vinculados (Angel ya lo vinculó con la app de teclado que probó), se toca ahí.
3. Aceptar el código en las dos pantallas.

Abajo dice «Esperando a la PAX… quedan 1:52». En cuanto la PAX se conecta, la recuerda en el teléfono (su
dirección y su nombre), cierra el panel y avisa «Listo: la PAX quedó vinculada («A920Pro»). Abre el campo
en la PAX y toca «Mandar a la PAX».». **Ahí no escribe:** la PAX sigue en sus ajustes de Bluetooth y un
Enter tocaría lo que tenga enfocado. Si se acaban los 2 minutos: «Ya no está visible: toca «Hacer visible»
otra vez»; el teclado sigue esperando mientras el panel esté abierto (una PAX ya vinculada todavía puede
conectarse). «Cancelar» o Atrás cierran el panel y sueltan el Bluetooth; la ficha se queda.

**Los demás días.** Con el campo de la PAX abierto, el botón se conecta a la PAX recordada, escribe los
números y da Enter. Mientras tanto el botón dice «Mandando a la PAX…»; al terminar, abajo: «Listo:
0101093641709437 en la PAX». (Hasta la v491 se desconectaba medio segundo después.)

**v492 · Entre un envío y otro, el teclado se queda conectado** (Angel, 25-oct: «cada que presiono mandar
a pax, manda la solicitud? Por eso tarda un poco, ¿hay forma de que se mantenga conectado?»; y «con la
aplicación que probé el teclado nunca se cerró en la pax»). Hasta la v491 el celular dejaba de ser
teclado al terminar cada envío, por si la PAX escondía su teclado en pantalla con un teclado conectado; la
de Angel no lo esconde. Ahora, después de escribir (y la primera vez, después de vincular), el teclado
sigue registrado y conectado a la PAX, de una ficha a otra, y el siguiente envío se escribe en el acto: sin
registrar el teclado, sin conectar y sin la espera de 0.4 s (unos 2 s el número más largo, casi todo el
borrado del campo). El teclado es uno para toda la app (`TecladoPaxSesion`), no de cada ficha; la ficha que
se ve recibe lo que cuenta. Se suelta:
- con la pantalla apagada o la app en segundo plano: Android suelta solo el teclado de una app que no está
  al frente;
- a los 10 minutos sin mandar (`TecladoPax.INACTIVIDAD_MS`);
- con «Cancelar» o Atrás en el panel, si la ficha se cierra con el panel abierto, o si algo falla.

Si la PAX se apagó o se alejó, el siguiente envío la vuelve a conectar (con los 8 s para contestar de
siempre). Después de soltarse, el siguiente envío tarda como antes. Si el envío termina con la ficha ya
cerrada, el número llega a la PAX pero no hay aviso. Interruptor: `Gala.PAX_CONECTADA` en false = se
desconecta después de cada envío y de vincular, como en la v491.

**v493 · Más tolerante con una PAX que se come teclas** (Angel, 5-nov: cambió de PAX, ahora una Bluebird
SP60 con Android 12; «en lugar de borrar presiona enter o entra a ese cliente viejo, también a veces se
traba y no manda el número completo, lo manda a medias»). Dos cosas, la misma causa: esa PAX procesa las
teclas más despacio y, al ritmo de antes, se le caían. Al caerse las del número, llegaba a medias; al
caerse las del borrado, el número viejo se quedaba y el Enter abría ese cliente. Ahora, con
`Gala.PAX_LENTO`: (1) se teclea más despacio (`TecladoPax.PAUSA_TECLA_LENTA_MS`, y
`ANTES_DE_ESCRIBIR_LENTO_MS` antes de la primera tecla) para que no se le caigan; (2) el borrado ya no usa
Ctrl+A ni Fin —que esa PAX no respetaba—, sino retrocesos y supr hacia los dos lados
(`TecladoPax.reportesBorrarRobusto`), que borran el campo caiga donde caiga el cursor. Es más lento por
cliente, pero llega completo y limpio. Interruptor: `Gala.PAX_LENTO` en false = el ritmo y el borrado de la
v492. El ritmo exacto se afina con la PAX en la mano (aquí no hay Bluetooth).

**v494 · Antes de borrar, el foco vuelve al campo** (Angel, 5-nov, con la v493 instalada: «Sigue haciendo lo
mismo, o entra al cliente o escribe el número enseguida del anterior»; y con Gboard en lugar del teclado de
fábrica, igual). El paso lento no lo arregló, así que
no eran solo teclas perdidas. Que el número nuevo saliera **pegado al final** del viejo dice que los
retrocesos no le llegaban al campo: después de buscar, la Bluebird deja el foco en la **lista de
resultados**. Ahí los retrocesos no borran nada, los números regresan al campo (con el cursor al final) y el
Enter, si cae en la lista, abre al cliente que estaba ahí. La PAX anterior dejaba el foco en el campo. Ahora,
con `Gala.PAX_FOCO`, lo primero que se manda es un **0** (`TecladoPax.TOMAR_FOCO`): como cualquier número,
vuelve al campo y deja el cursor al final. Van **dos** (`CEROS_FOCO`), cada uno con una pausa corta de
reportes vacíos, porque esa PAX se come las primeras teclas: en la foto de Angel (con Gboard) faltaba el «01»
del principio y el número siguiente se había pegado al final (33 caracteres en la caja). Luego **50
retrocesos** (`RETROCESOS_FOCO`: lo pegado de envíos fallidos, los 0 y el número viejo) y 10 supr por si el
cursor quedó en medio; después los números y Enter (`reportesMandarConFoco`). Sin Ctrl+A ni Fin, y sin flechas ni Tab: a
ciegas podrían mover el foco a la flecha de atrás y el Enter regresaría de pantalla. El paso lento de la v493
se queda. Interruptor: `Gala.PAX_FOCO` en false = el borrado de la v493.

**v495 · Borrar hacia los dos lados, con el cursor donde quede** (Angel, 5-nov, con la v494: «Quedó peor,
borra los primeros números y luego escribe de nuevo»). Los 0 sí trajeron el foco: ahora las teclas de borrar
le llegan a la caja. Pero al darle el foco, la Bluebird deja el **cursor al principio**: los 0 se escribían
al principio, los retrocesos (que borran hacia atrás) solo se llevaban esos 0, los 10 supr de la v494 (que
borran hacia adelante) se comían el principio del número viejo, y el número nuevo quedaba al frente de lo
que sobraba. Ahora van tantos supr como retrocesos, **40 y 40** (`SUPR_FOCO`, `RETROCESOS_FOCO`): con el
cursor al final borran los retrocesos; al principio, los supr; en medio, los dos. Alcanzan para la caja de
la foto (33 caracteres) y los 0. La prueba lo simula con el cursor en cada lugar de la caja. Cada envío
tarda unos 10 s con el número más largo.

**v496 · Una pausa después del primer número** (Angel, 5-nov, con la v495: «Sigue fallando», con foto). El
borrado ya funcionó: no quedó nada del número anterior. Pero el cliente 0101002590029558 llegó como
`00-10-02590-029558`: faltaba **solo el segundo dígito**. En la foto de la v493 también faltaban los que
seguían al primero. Con la caja vacía, al llegar el primer número la app del banco se pone a trabajar (empieza
a buscar, pone los guiones) y la tecla que llega en ese momento se pierde; las demás entran bien. Ahora, entre
el borrado y el primer número van 10 reportes vacíos (`PAUSA_ANTES_DE_NUMEROS`, unos 0.4 s) y, después del
primer número, 15 (`PAUSA_PRIMER_NUMERO`, unos 0.6 s), lo que tarda alguien que teclea a mano. Unos 10.5 s por
envío con un número de 16 dígitos; se acorta cuando se confirme que funciona.

**v497 · Más rápido, sin tocar las pausas que lo arreglaron** (Angel, 5-nov, con la v496: «Funciona, puedes
hacerlo un poco más rápido»). Cada tecla pasa de 40 a 30 ms (`PAUSA_TECLA_LENTA_MS`): lo que se perdía era lo
que seguía al primer número, no las teclas a media escritura. Las pausas largas se cuentan en reportes vacíos,
así que se subieron para durar lo mismo que en la v496: 13 después de cada 0 y antes de los números (unos
0.4 s) y 20 después del primer número (unos 0.6 s). El borrado baja de 40 a 30 hacia cada lado: alcanza para un
número con guiones (19) y los 0 esté donde esté el cursor; los 40 eran para lo que se pegaba cuando el borrado
no llegaba a la caja, y eso ya no pasa. Unos 6.5 s por envío con un número de 16 dígitos (antes casi 10).

**v501 · Pausas que dejan pasar lo que va en camino** (Angel, 12-nov, con la v497: «Sigue fallando mucho el
mandar a Pax, después de varios clientes, pone números incompletos, o a veces solo 2 números»). Con la v496 (40 ms
por reporte) había dicho «Funciona»; la v497 bajó a 30 ms y desde entonces se pierden números a media escritura,
sobre todo con la PAX ya conectada desde el envío anterior. `sendReport()` da true cuando Android forma el reporte,
no cuando le llega a la PAX: si la conexión va más lenta que el envío (ya conectada y quieta un rato, Android la
pone en ahorro y tarda en volver), los reportes se amontonan y, al llenarse la fila, Android los tira sin avisar.
Se pierden de corrido: por eso a veces llegan solo dos. Hasta la v497 las pausas eran reportes vacíos al mismo paso
que las teclas, así que la fila no se vaciaba antes de los números; y con la PAX ya conectada se empezaba en el
acto, sin la espera de la primera conexión. Ahora cada reporte lleva su espera (`TecladoPax.pasosMandar`):
- **las pausas son latidos**: un reporte vacío cada 100 ms (`LATIDO_MS`), con la misma duración que en la v497
  (0.4 s tras cada 0 y antes de los números, 0.6 s tras el primer número). Lo que va en camino alcanza a llegar,
  la conexión no se duerme y, si se perdió el «soltar» de una tecla, el siguiente latido la suelta antes de que la
  PAX la repita (a los 500 ms);
- **los números y el Enter van a 50 ms por reporte** (`PAUSA_NUMERO_MS`), como teclea una persona rápida; el
  borrado sigue a 30 ms (ahí nunca faltó nada y sobran teclas);
- **cada envío empieza despertando la conexión**: 0.6 s de latidos (`LATIDOS_DESPERTAR`), también con la PAX ya
  conectada;
- **después del Enter, tres latidos** (`LATIDOS_AL_FINAL`): si se perdió su «soltar», la PAX no repite el Enter.
Las teclas son las mismas de la v497, en el mismo orden. Unos 8 s por envío con un número de 16 dígitos (antes
6.5). Interruptor: `Gala.PAX_PAUSADO` en false = el ritmo de la v497.

**v502 · Esperar a que salga el teclado de la PAX** (Angel, 12-nov, con la v501: «Sigue fallando, pone números
incompletos, primero escribe siempre dos 00 los borra y luego escribe a veces bien a veces incompleto», con un
video de la PAX). Lo de la v501 no era la causa: en el video la app del banco sale negra (no deja grabarse),
pero se ve el teclado en pantalla de la PAX. Al empezar cada envío está **escondido** (la búsqueda anterior lo
esconde) y **aparece a medio número**, como 1.5 s antes de la consulta; las dos veces que consultó, «No se encontró
información con los datos proporcionados». Al aparecer, la PAX vuelve a conectar la caja con su teclado y acomoda
la pantalla, y los números que llegan en ese momento se pierden. Si el teclado ya estaba en pantalla (el gestor
tocó la caja antes), no pasa nada: por eso «a veces bien» y «después de varios clientes». Lo hace aparecer el
primer número en la caja vacía (v496: ahí «la app se pone a trabajar»; los 00 llegan con el número viejo todavía
en la caja). Ahora (`TecladoPax.pasosMandarConTeclado`), después del primer número se esperan **2 s**
(`LATIDOS_TECLADO`; la v501 esperaba 0.6) y antes del Enter **0.5 s** (`LATIDOS_ANTES_DE_ENTER`). Las teclas y lo
demás, como en la v501. Unos 10 s por envío con un número de 16 dígitos. Interruptor: `Gala.PAX_ESPERA_TECLADO`
en false = el envío de la v501.

**Cuando no se puede**, un aviso con la causa (CLAUDE.md §8), con el ícono de alerta y más tiempo en
pantalla que los de «listo»:
- Bluetooth apagado: Android pide prenderlo; si no se prende, «Prende el Bluetooth de tu celular para
  mandar a la PAX».
- Sin el permiso «Dispositivos cercanos» (Android 12 o más; se pide en la hoja, CLAUDE.md §7): «Sin el
  permiso de «Dispositivos cercanos» no se puede mandar a la PAX».
- El celular no trae el perfil de teclado: «Tu celular no trae el perfil de teclado Bluetooth: no puede
  mandar a la PAX».
- La PAX no contesta en 8 s: «No se conectó con la PAX en 8 s. Revisa que tenga el Bluetooth prendido y
  esté cerca».
- Falla al escribir: «No se pudo escribir en la PAX (tecla 5 de 17 · paso: escribir)», con el paso en
  que se quedó.
- Otra app sigue registrada como teclado (Android deja una a la vez): «No se pudo mandar a la PAX (Android
  no dejó registrar el teclado; solo una app a la vez puede ser teclado Bluetooth · paso: registrar)».

Con el panel abierto, lo que no se pudo sale en su renglón de estado (rosa, con la alerta) y «Hacer
visible» vuelve a quedar activo.

**Permisos.** `BLUETOOTH` y `BLUETOOTH_ADMIN` hasta Android 11; `BLUETOOTH_CONNECT` y `BLUETOOTH_ADVERTISE`
desde Android 12 (el grupo «Dispositivos cercanos»). Un paso nuevo del CI los declara en el manifest
(CLAUDE.md §6: los permisos no se mezclan solos).

**No hace:** no lee nada de la PAX ni de la app del banco, no escribe en Firebase, no se conecta solo y no
cambia de PAX en automático (para otra PAX: desvincular la anterior en el Bluetooth del celular; el botón
vuelve a abrir el panel).

**Interruptor:** `Gala.MANDAR_PAX` en false = la ficha de la v488, sin el botón.

**v490 · Arreglo (Angel, 25-oct: «Una y otra vez me pide hacer visible»).** Su captura traía, encima del
panel otra vez abierto, «Listo: la PAX quedó vinculada («A910-1494029728»)». Dos fallas:
1. **La PAX no se quedaba recordada.** Se guardaba en `PrefsNativas`, que solo acepta sus claves de JS y
   descarta las demás sin avisar. Ahora va en `GalaEstado` (su propio archivo, sin el gestor en la clave:
   el vínculo es del teléfono), con `commit()`; si no se guarda, el panel lo dice en rosa («No se pudo
   guardar la PAX en este celular (paso: guardar)»). El validador nuevo `herramientas/claves-prefs.py`
   (con prueba negativa, en el CI) revisa toda clave que Kotlin lee o escribe en `PrefsNativas`.
2. **El «cable virtual» no es una conexión.** Al registrarse, Android dice qué host tiene un cable virtual
   con el celular (la PAX, desde la app de teclado que probó Angel). La v489 lo tomaba como conectado: daba
   «Listo» sin conexión y, al mandar, la primera tecla habría fallado. Ahora: al mandar, siempre se pide la
   conexión; la primera vez, a ese host se le pide la conexión desde el celular y se recuerda solo si se
   conecta de verdad.

Además, la primera vez:
- Después de vincularse se le dan 3 s a la PAX para conectar el teclado sola; si no lo hizo, se pide desde
  el celular (la v489 lo pedía en el acto y las dos conexiones podían chocar).
- Debajo de la cuenta va **lo último que pasó**: «El teclado quedó listo en tu celular», «Conectando con
  «A910-…»…», ««A910-…» se vinculó: conectando el teclado…», ««A910-…» no se conectó como teclado» o «Se
  soltó el teclado al salir de la app». Al acabarse la cuenta: «Ya no está visible: toca «Hacer visible»
  otra vez» y «Lo último: …», para saber en qué paso se quedó (CLAUDE.md §8).

**Cómo se comprueba:**
- `TecladoPaxTest`: los números de cualquier forma del número de cliente; las teclas (0 a 9 y Enter) y
  sus reportes (apretar y soltar, 8 bytes); el descriptor del teclado; que el envío entero tarde menos de
  3.5 s recién conectada la PAX y menos de 2.5 s ya conectada (v492); la cuenta de «quedan»; los textos,
  sin vacíos;
- fotos: la ficha con el botón, el panel esperando (v490: también con lo último que pasó) y con la PAX que
  ya no está vinculada, y los avisos de listo, vinculada y sin conexión; en normal y en Modo Sol;
- v490: `fichaGalaPaxRecordada` recorre el camino que falló: la ficha recibe la PAX conectada, la guarda y
  `PaxBluetooth.recordada` la encuentra; `claves-prefs.py --prueba` falla sobre el código de la v489;
- `compilar-local.py`, con el paso nuevo del CI (`pasos-del-ci.py`);
- en el teléfono: vincular, mandar con el campo de la PAX abierto y, v492, que la PAX siga con su teclado
  en pantalla con el del celular conectado y que el segundo envío seguido salga sin esperar la conexión.

## 46. Decisiones y por qué

- **Renglón → ficha.** El diseño lo pide así y la ficha ya tiene todas las
  acciones; el panel en el renglón obligaba a dos toques para lo mismo.
  (v442: Angel pidió de vuelta WhatsApp sin abrir la ficha. Va como un
  botón propio en el renglón, no como el panel desplegable: un toque, y el
  resto del renglón sigue abriendo la ficha.)
- **Sin el resumen de seis cifras** en Clientes Gala: casi nunca se captura
  deuda (lo dijo Angel) y «Para atender» dice lo que sí se hace.
- **El tipo entra al ciclo de Estado como «Ruta».** Dos botones con tres
  ejes no caben; el filtro de tipo sigue en el contrato.
- **«Sin zona» fuera del mapa**: no es un lugar; en el mapa se comía una
  manzana que el dedo confundía con una colonia.
- **Fuentes en el repo** y no bajadas en el CI: desde el entorno de Claude
  Code GitHub no deja bajarlas (y las fotos de Paparazzi salían con una fuente del sistema),
  y Google Fonts da los pesos estáticos que API 23 sí sabe usar.
- **Hoy: «Cobrados» y no «Atendidos».** Lo único que la app sabe de una
  visita es si quedó un pago; «atendido» prometería algo que no se guarda.
- **Hoy: los vencidos de otros días fuera de las zonas.** El tablero de
  antes metía los primeros 5 (por orden de Firebase) en sus zonas; en Gala
  van todos a su renglón y de ahí a Clientes → Vencidos, agrupados por zona.
- **Ruta del banco sin avance.** No hay dato de qué parada se visitó.
  (v454: cada parada sí lleva su marca de hoy, Escrito o Vista, porque ese
  dato existe desde la v445; sigue sin decir «visitada».)
- **v454 · «Toca seguimiento» y no «Seguimiento 11:02».** La línea va junto
  al número de cliente; la hora del seguimiento lo dejaba en «01…». Antes
  de los 20 minutos basta la hora del escrito.
- **Ficha: el cobro, los pagos y el convenio se quedan.** El tablero del
  lienzo era de un cliente sin cifras; un convenio necesita su cobro, su
  saldo y su historial a la vista. Van con la misma letra y el mismo vidrio.
- **Ficha: el nombre entero en serif, sin partirlo en cursiva.** El lienzo
  ponía los apellidos en cursiva, pero el nombre llega en los dos órdenes
  (CLAUDE.md §10) y la app no sabe dónde empiezan los apellidos.
- **Mensajes y Herramientas, juntas.** Son la misma pantalla (cambiar de
  pestaña la repinta en sitio); con dos interruptores, cambiar de pestaña
  tendría que cambiar de layout en caliente.
- **Las versiones se re-planearon en la v436**: los paneles (v437) y la hoja
  Mensaje (v438) van aparte de las listas; cada uno es su propia pantalla.
- **Paneles: un renderizador hermano y no una «piel» dentro de
  AjustesCampos.** Meter el oro en cada rama de AjustesCampos habría tocado
  los casi 1,400 renglones del camino que hoy funciona; con un hermano
  (`AjustesCamposGala`) el de la v432 queda idéntico debajo del
  interruptor, como pide la regla del interruptor de emergencia. El precio
  es que un tipo de campo nuevo se escribe en los dos mientras viva el
  interruptor.
- **Paneles con su propio tema (`Theme.ConvAU.Gala`).** El cursor, la
  selección, las casillas y los botones de los diálogos los dibuja el
  sistema con el color del tema: sin él, salían en el naranja de la v432
  encima del oro. Solo cambia la marca y el fondo; todo lo demás se hereda.
- **La hoja Mensaje con un renderizador hermano, como los paneles.**
  `MensajeCamposGala` reparte con las MISMAS reglas que `MensajeCampos`
  (`seccionDe`, `ABIERTAS_DE_ENTRADA` y `traeDato` pasaron de privadas a
  internas, sin cambiar) y devuelve las mismas secciones vivas: la
  validación, el plegado al llegar el mensaje y lo que viaja al generar no
  distinguen cuál pintó.
- **El formulario con un layout gemelo y un elector de recursos, no con un
  renderizador.** El alta no se pinta por esquema: son vistas fijas en un
  layout. Por eso basta un layout Gala con los mismos ids y tipos (y en el
  mismo orden) y `FormularioGala` para lo que el código pinta en caliente,
  que con el interruptor apagado devuelve los mismos recursos de la v432.

- **Los pendientes por paleta, no por pantalla nueva.** Ya eran Compose con
  la paleta en un solo lugar: cambiarla detrás del interruptor los lleva a
  Gala sin tocar un renglón de su lógica.
- **El Sol de Gala con la carpeta values-night y una regla, no con una
  paleta Sol escrita color por color.** Los colores escritos en el código
  son casi 200 (velos, bordes, joyas); escribir a mano su pareja era
  garantizar que alguno se quedara oscuro. Una regla con prueba (contraste
  5:1, opacidad igual) y un validador que no deja un color suelto los
  cubre todos, incluidos los que se agreguen.
- **El interruptor del Sol apaga el modo noche, no los colores.** Un
  recurso no se apaga con una constante: con `Gala.SOL` en false el Sol no
  enciende el modo noche y values-night no se lee. Lo único que se pierde
  son los valores por defecto oscuros de Material con el Sol encendido,
  que no se veían (toda la app pinta sus colores a mano).
- **Clientes: el día del último mensaje y no los siete puntos.** Los puntos
  daban el ritmo de la semana, pero un punto relleno no dice «le escribí»:
  Angel no lo entendía, y lo ve todos los días. El día con su globo sí se
  lee. El ritmo completo sigue en la ficha.
- **Hoy: WhatsApp en vez de llamar, por decisión de Angel.** Se le ofreció
  dejar los dos botones; eligió solo WhatsApp. Llamar sigue en la ficha.
- **Preguntar cada vez y no recordar la elección.** Recordar exigiría un
  ajuste escondido para cambiarla (CLAUDE.md §3); Angel usa las dos apps.
- **Marcas en el teléfono y no en Firebase.** Son del día y de un solo
  teléfono; subirlas obligaría a soltar y escuchar un nodo más al cambiar
  de gestor (CLAUDE.md §7), para algo que a medianoche ya no sirve.
- **«WhatsApp» como marca propia y no como «Escrito».** La app solo sabe
  que abrió la conversación; llamarlo escrito prometería algo que no se sabe.
  (v452: por lo mismo ya no cuenta como hecho: el número puede ni tener
  WhatsApp. v498: vuelve a contar, como «Escrito en WhatsApp»: Angel ya
  escribe él mismo el mensaje y lo pidió así, §47.)
- **Hoja Mensaje: se esconde lo que se elige, no lo que se teclea.** Los
  chips siempre traen valor y se pueden resumir en palabras; un campo de
  texto vacío no dice nada en un resumen y hay que verlo para llenarlo.
- **Centro de uno en uno reacomodando el esquema, no cambiándolo.** El
  esquema del Centro es espejo de centro-envio.js con su prueba; moverlo
  obligaría a cambiar los dos y su espejo. Reacomodar lo ya armado es
  presentación, con su propia prueba, y con el interruptor apagado el
  esquema llega intacto.
- **La intro completa en cada arranque (v449; en la v448 era una vez al
  día).** Angel la quiere ver cada vez que abre la app desde cero; quien
  tenga prisa la salta con un toque.
- **El ícono de antes guardado en una carpeta y no detrás de una
  constante.** Un recurso no se apaga con un booleano; la carpeta es el
  camino anterior completo y vivo.
- **La oferta como un monto y no como texto.** Angel siempre manda la
  misma frase; pedir solo el número quita lo que se repite, y la frase
  sigue entrando por el campo de siempre: el generador no cambia.
- **Recordar la oferta 7 días con su fecha a la vista.** Una oferta de PAX
  dura días, no meses; mostrar de cuándo es evita mandar una vieja sin
  darse cuenta.
- **El paso a paso decide qué campos se ven, no qué campos hay.** Las
  secciones de la hoja siguen armándose igual; cada paso enseña las cajas
  que le tocan. Con el interruptor apagado vuelve la hoja rápida de la v450
  sin cambiar nada más.
- **v462 · Sin la cartera nativa, Hoy por cobro con un aviso, no «Hoy puedes contactar a» con las
  paradas.** Una cifra que parece cierta y no lo es cuesta más que un aviso. No lleva interruptor propio:
  el camino anterior era el error; `HOY_CONTACTO` en false sigue regresando a Hoy por cobro entero.
- **v462 · El aviso dice lo que cuesta arreglarlo.** El único camino a la sesión nativa es «Cambiar de
  gestor», y al volver a entrar se borra la memoria de los mensajes de ese teléfono aunque entre el mismo
  gestor. Mandar ahí sin decirlo cambia un problema por otro.
- **v463 · Abrir la sesión nativa sin pasar por el login.** El login fija el gestor y, si viene de
  «Cambiar de gestor», borra la memoria de los mensajes. Para un teléfono que ya tiene su gestor solo
  falta la sesión del SDK nativo: se abre con la misma llamada que el login hace en paralelo. Va en el
  aviso de Hoy porque ahí se ve el problema.
- **v465 · Los intentos en su propio nodo, con su regla.** Dentro de `clientes` no hacía falta tocar
  las reglas, pero cada vista de ficha habría hecho releer la cartera entera en todos los teléfonos, y
  la cartera habría crecido con 30 días de intentos. Un nodo aparte cuesta una regla por proyecto, una
  vez.
- **v465 · Se comparten los intentos, no los textos.** La regla de los 3 días y Hoy solo necesitan
  cuándo y qué fue. La memoria de mensajes guarda conversaciones enteras: subirla es otro tamaño y otra
  decisión.
- **v469 · Filtros de un toque con su número, no un botón que rota.** Con seis opciones, rotar obliga a
  tocar hasta cinco veces y no deja ver cuántos hay en cada una. La fila cuesta el mismo alto que las
  pestañas que reemplaza.
- **v469 · Sin filtro por días de atraso.** En el archivo del banco de Angel (215 créditos), el 73 %
  trae hasta 30 días y el 20 % de 31 a 90: casi todos caerían en el mismo.
- **v470 · Sin recorrido.** Angel lo descartó (12-oct). Por calles necesitaría Routes, que cobra, y una
  llave en el servidor; la navegación ya la da Google Maps con «Cómo llegar».
- **v470 · El punto del banco en su propio campo (`latBanco`/`lngBanco`).** Los 150 m se miden contra
  el punto del banco; el del gestor sirve para llegar a la casa. Si fueran el mismo campo, corregir uno
  rompería el otro. La v471 lo deshizo: ver abajo.
- **v470 · 135 m y no 150.** El GPS del teléfono se va 10 o 15 m; con el margen, el área sigue contando. *(v486: Angel pidió los 150 m; ver abajo.)*
- **v471 · Un solo punto, el de la casa.** Angel: «es lo mismo, es la dirección de su casa». El banco
  mide contra el domicilio más cercano a la gestión, y el de `Cliente_CreditoCU` (el que la carga de la
  ruta pone en `domLat`/`domLng`) siempre es uno de ellos: a 150 m de él la gestión cuenta. El campo
  aparte nadie lo escribía. Lo que se acepta: si el gestor mueve el punto de un cliente, «Dónde pararme»
  usa el suyo.
- **v472 · El punto donde pararse lleva texto.** El círculo con el número de clientes era igual al de una
  parada: un área de 9 clientes y la parada 9 se veían idénticas. «Párate aquí» no se confunde y dice qué
  hacer.
- **v473 · «Cerca de mí» se busca al abrir y al centrarse, no al caminar.** Una lista que se reordena
  sola mientras uno camina se toca mal con una mano: el renglón que ibas a tocar se mueve.
- **v473 · Los no contactables no salen cerca.** «Cerca» es para ir a ver; a quien no se le contacta no
  se le visita.
- **v474 · Las zonas se dibujan desde cada cliente, no desde su centro.** Con un punto por zona, la raya es
  la mitad del camino entre centros y deja clientes fuera de su zona (17 de 166 en la comparación). Con la
  celda de cada cliente, ninguno queda fuera y el que tiene la zona equivocada se ve como isla.
- **v474 · 350 m alrededor de cada cliente.** Lo bastante para que una zona se lea como zona y no como
  puntos sueltos, y lo bastante poco para que no se coma terreno vacío ni el cerro.
- **v474 · Las zonas por teselas y no por polígonos de Google.** Con 700 clientes serían cientos de
  polígonos y miles de rayas sueltas; las teselas se dibujan con Canvas, salen nítidas a cualquier
  acercamiento y el mismo dibujo sirve para la foto de Paparazzi.
- **v476 · Los mapas, también para García.** Lo pidió Angel: «por ahora mejor activa también los mapas a
  García». Todos (la ruta con «Dónde pararme» y «Desde aquí», «Cerca de mí» y las zonas de Clientes) los
  decide `MapaRuta.permitido`: se agregó `garcia` a `MapaRuta.GESTORES` y nada más. Con sus clientes sin
  coordenadas, cada mapa lo dice (o, en Clientes, queda el mosaico): no hay pantalla vacía.
- **v475 · «Desde aquí» cuenta desde donde está, no desde el mejor punto.** «Dónde pararme» ya dice a
  dónde ir; lo que faltaba era saber a quién se alcanza sin moverse. Se actualiza al caminar porque la
  pregunta es «¿y desde aquí?», pero el mapa no se mueve solo: si siguiera al gestor no se podría mirar
  otra parte.
- **v475 · Un renglón para cada botón.** «Dónde pararme», «Desde aquí» y «centrarme» suman unos 360 dp:
  no caben en un teléfono de 360 dp. Con «Desde aquí» en su propio renglón, apagar el interruptor deja el
  mapa idéntico al de la v474.
- **v474 · Una etiqueta que no cabe se corre, y si no, se esconde.** Encimadas no se leen ninguna. En la
  foto, con solo esconder salían 6 de 11; corriéndolas una etiqueta arriba o abajo, las 11. Se corren
  moviendo el punto de la marca (no su ancla, que en Google Maps va de 0 a 1 y solo alcanza media
  etiqueta): lo que se toca sigue siendo la pastilla.
- **v479 · «Desde aquí» se queda en línea recta.** Angel creyó que medía mal porque la PAX marca más
  (dibuja la ruta por calles). La distancia que guarda la gestión es la recta al punto de la casa, exacta
  al metro en 569 de 569 (§34): con el recorrido, la app escondería clientes que sí cuentan.
- **v479 · La marca guarda cuándo se apartó, no solo el día.** Sin la hora, un mensaje de esa misma
  noche (después de apartarlo) no lo sacaría de la lista del día siguiente, y uno de esa mañana sí.
- **v479 · Los que no alcanzó se quedan, con un botón para quitar a todos.** Lo eligió Angel: así no se
  pierde a nadie del cuaderno, y vaciar la lista es un toque con confirmación.
- **v479 · Solo el escrito y el WhatsApp lo sacan de la lista.** Abrir la ficha es consultar, y el recado
  es para una referencia: ninguno es escribirle a él.
- **v479 · Fucsia.** El lila ya es «Pendientes» en la misma pantalla y el turquesa es «Sin deuda».
- **v479 · «Para mañana» al final de la misma lista, y el botón no lo toca.** En la noche se revisa la
  lista del día siguiente en el mismo lugar; «Quitar a todos» es para los que se quedaron de hoy.
- **v480 · Hasta que los quite, no al día siguiente.** Se aparta en la noche, en casa: una lista que solo
  salía al día siguiente parecía que no guardaba nada, y una que se vacía sola al escribirles no es el
  cuaderno. Lo pidió Angel: salen de una vez y se quedan hasta que él los quite. Que ya le escribió se
  ve en el renglón y en las cuentas, no sacándolo.
- **v482 · Las mismas áreas, en orden de cercanía.** La cuenta de cada área no cambia (la que más alcanza
  de los que quedan); solo el orden. Mandar primero al lugar más grande hacía cruzar la ciudad en moto:
  con la ruta del 13-oct, 7.6 km entre lugares en línea recta contra 4.7 km en orden de cercanía. Todos
  los lugares se ven a la vez, numerados, sin trazar calles (Angel no quiere recorrido).
- **v482 · «Se queda» y no marcar uno por uno desde cero.** Casi siempre se gestiona a todos los del lugar:
  marcar cada uno sería un toque por cliente. Con «Listo» puesto en todos, el que no se pudo se toca una
  vez y el botón dice «(8 de 9)». Si se dejan todos, el mismo botón es «Dejar este lugar».
- **v482 · Un lugar de dejados va al final.** Si no, el plan lo volvía a mandar al mismo sitio (es el más
  cercano). Se recuerdan por el día, como los gestionados; «Deshacer» los regresa.
- **v482 · El plan no se reordena solo.** Recalcular con cada ubicación movería el número del lugar en la
  moto; solo cambia al marcar (o con «Deshacer»).
- **v484 · Los gestionados desaparecen del mapa, no se atenúan.** Tenues seguían ocupando el mapa, y en
  las paradas ni se distinguían de los que faltan. Lo pidió Angel: en el mapa, solo lo que le falta. Siguen
  en la lista: el mapa es para moverse; la lista, para consultar.
- **v484 · Sin botón para volver a verlos.** Sería una opción más que nadie encuentra (CLAUDE.md §3): la
  lista ya los tiene, el botón de abajo dice cuántos son y «Deshacer» corrige el toque de más.
- **v485 · «Ya lo gestioné» abajo, a todo lo ancho, sin quitar nada.** Con tres botones en un renglón, en
  un teléfono de 360 dp se cortaban las palabras; quitar «Ficha» habría movido algo que no se pidió. Abajo
  queda donde cae el pulgar. El dorado es suyo porque es lo que cambia algo, como en «Dónde pararme».
- **v486 · 150 m, con «orilla» en lugar del margen.** Lo pidió Angel: más clientes por lugar. Sin los 15 m,
  la app ya no puede prometer que el GPS no lo deje fuera en la orilla del área; lo dice donde se ve, con
  la palabra de «Desde aquí», y «Párate aquí» sigue siendo el centro (el lugar con más margen).
- **v486 · 149.5 y no 150.** Con 150 justos, la orilla del área quedaba hasta a 150.05 m con la cuenta del
  banco (150.3 m en una ruta con Victoria y Jaumave, donde el plano de la cuenta se estira). Medio metro
  no cambia a quién se alcanza y deja todo abajo de 150.
- **v487 · El último abono con su importe y hace cuántos días.** La fecha sola no es pago (el banco a
  veces pone la de una gestión con $0); «hace 7 días» es lo que se lee de un vistazo en la ruta, y el día
  de la semana ayuda a cuadrarlo con su día de pago.
- **v488 · Se toca lo que se ve, sin lista de lugares.** Los lugares ya están en el mapa con su número;
  una lista en la tarjeta gastaría el alto que el mapa necesita (CLAUDE.md §12). Vale la etiqueta, el área
  o el número de un cliente: el dedo no tiene que atinarle a una pastilla chica bajo el sol.
- **v488 · El elegido es el que viste.** No se agranda con clientes de otros lugares ni se vuelve a armar:
  si elegiste «Lugar 3» por sus 2 clientes, al llegar están esos 2. Los demás se reordenan desde él porque
  el plan es de cercanía (§39).
- **v488 · Elegido hasta marcar.** Como el plan no se reordena solo (v482), la elección tampoco se pierde
  con datos nuevos ni con el GPS; solo cambia al marcar, al elegir otro, con «Deshacer» o al salir.
- **v489 · El celular como teclado y no una app en la PAX.** La PAX es del banco: no se le instala nada.
  Un teclado Bluetooth es lo que cualquier Android acepta sin preguntar más; Angel lo probó con una app y
  entró en el campo. (La otra idea, un código en pantalla para que la PAX lo escanee, no se hizo.)
- **v489 · Solo números y Enter.** Lo pidió Angel. Los números salen igual con cualquier teclado que
  tenga configurado la PAX; el guion no.
- **v489 · Suelta el perfil después de cada envío.** Mientras hay un teclado conectado, Android esconde el
  teclado en pantalla; si el celular se quedara conectado, la PAX no podría escribir sola. **Cambió en la
  v492** (abajo): la PAX de Angel no lo esconde.
- **v489 · Se vincula dentro de la ficha, la primera vez.** Donde se necesita y cuando se necesita; nada en
  un menú de ajustes (CLAUDE.md §3).
- **v489 · La primera vez no escribe.** Al conectarse por primera vez, la PAX está en sus ajustes de
  Bluetooth, no en el campo: los números no tendrían dónde caer y el Enter tocaría lo que esté enfocado. Se
  recuerda la PAX y se dice qué sigue; cuesta un toque más, una sola vez.
- **v491 · Se borra con Ctrl+A y además con retrocesos.** Ctrl+A borra todo de una vez donde Android lo
  entiende (los campos de texto normales); los retrocesos desde el final cubren una app que no lo entienda.
  No se toca la pantalla para entrar al campo: a ciegas, un toque en el lugar equivocado puede confirmar algo
  en la app del banco.
- **v490 · La PAX en `GalaEstado` y no en `PrefsNativas`.** `PrefsNativas` es la copia de lo que JS guardaba
  en localStorage y solo acepta sus claves; agregar `paxDireccion` a sus listas la habría mandado también a
  JS, que nunca la usa. `GalaEstado` ya es el lugar de lo que solo recuerda Kotlin (lo dice su cabecera).
- **v490 · El cable virtual se comprueba conectando.** Es el mejor indicio de cuál es la PAX (la que ya
  usaba la app de teclado), pero no prueba que acepte el teclado: se recuerda solo si se conecta.
- **v489 · Cada envío es su propia sesión, con número.** Android avisa tarde que soltó el teclado anterior
  y, si ya se registró otro, ese aviso le cae al nuevo (y lo deja sin llamadas). Cada sesión ignora lo que
  llegue de otra y entre una y otra pasan 0.8 s (`TecladoPax.ENTRE_SESIONES_MS`).
- **v492 · Se queda conectado: la PAX de Angel no esconde su teclado.** Con la app de teclado que probó,
  «el teclado nunca se cerró en la pax». Lo que pesaba en la v489 (que la PAX no pudiera escribir sola) no
  pasa con su PAX, y conectarse en cada envío costaba unos segundos cada vez.
- **v492 · Un teclado para toda la app.** Si viviera en la ficha, cerrarla lo soltaría y el siguiente
  cliente esperaría la conexión otra vez. Vive en `TecladoPaxSesion`; la ficha que se ve se apunta para
  recibir lo que cuenta y se quita al dejar de verse.
- **v492 · Se suelta a los 10 minutos sin mandar.** No se queda conectado todo el día por si acaso: 10
  minutos cubren pasar de un cliente a otro con la pantalla prendida, y con la pantalla apagada Android lo
  suelta antes.
- **v509 · «Actualizado» es la fecha de las cifras, no un campo nuevo.** `pagoFecha` ya es la fecha de las cifras
  para el Bluebird, la hoja Mensaje y la carga del banco (v506). Con un campo «revisado» aparte, una carga del banco
  con cifras de hoy no contaría y el renglón diría algo distinto de «Del banco».
- **v509 · Se apaga en su día de pago, con la regla de la hoja Mensaje.** Ese día cambia la cifra (Angel). Es el mismo
  corte con que la hoja Mensaje deja de reponer las cifras guardadas: un renglón en oro nunca tiene cifras que la hoja
  dé por caducadas (sin día de pago, la marca se apaga un día antes que la hoja, nunca después).
- **v509 · La etiqueta se acorta antes que recortar.** Con las cifras al lado, «ACTUALIZADO · hasta mié 18» no cabe en
  la mayoría de los teléfonos; «ACTUALIZADO» sí, aun en 360 dp. Las cifras son lo que se mira y el día se apaga solo.
- **v509 · El contador va arriba de la lista, no en cada grupo.** En la cabecera del grupo no cabe sin gastar alto, y
  en una zona el número que sirve es el de toda la zona (§56).
- **v508 · El número lo escribe el Bluebird, no el teclado.** Las fotos de Angel mostraron por qué se perdían dígitos:
  al primero, la app del banco cambia al teclado de números. Poner el número completo de una vez en la caja no pasa
  por ese cambio, y el Bluebird puede revisar que quedó entero antes de buscar. El teclado se queda de respaldo.
- **v508 · El lector escribe solo en la caja de búsqueda.** Angel quería que el lector tocara para revisar cliente
  por cliente; se dejó para después. Esto es lo mínimo: lo mismo que hacía el teclado, solo en «Búsqueda de clientes»,
  que él tiene abierta; si la pantalla es otra, no escribe y lo dice. Un cobro pide su número de usuario.
- **v508 · Sin respuesta, el teclado solo si ya está listo.** No se abre el panel de la primera vez porque el Bluebird
  no contestó: se dice por qué (internet o el lector apagado).
- **v507 · Los días de atraso se calculan con lo del banco, no se suman.** Angel (13-nov): que no se actualicen «es un
  error grande», y no salen en ninguna pantalla del Bluebird. El sugerido es el requerido más el pago de la semana, y
  con el atraso eso da los pagos atrasados: las dos cifras cuadraron exacto con el «Pago semanal $368» y los «Pagos
  atrasados 3» que enseña el banco. Sumarle días a los de antes supondría que no pagó nada; esto sale de lo que dice
  la PAX hoy. Se comprueba con la siguiente carga del banco (`herramientas/archivos-del-banco.md`).
- **v507 · «Sin deuda» con lo mismo que lo marca el gestor.** Él lo marca al ver en la PAX que no debe: requerido
  $0 y atraso $0 es eso. Si la PAX dice que debe, la marca se quita: lo que está mal es la marca.
- **v506 · Se guarda solo, sin otro botón.** Tocar «Leer de la PAX» en la ficha ya dice de qué cliente es; un botón
  más sería otro paso de pie y con prisa. Lo de antes de tocar no cuenta (v503) y una lectura igual no escribe nada.
- **v506 · Los mismos campos que la carga del banco y la hoja Mensaje.** `pagoFecha` es la fecha de las cifras para
  los tres; un campo aparte para el Bluebird obligaría a cada pantalla que enseña cifras a decidir cuál manda.
- **v506 · Los días de atraso no se calculan.** El «Atraso» del Bluebird es dinero. Con $0 los días son 0 (es un
  hecho); si debe, los días que había se quedan diciendo de qué fecha son, y si no había, se quitan. Sumarle los días
  pasados supondría que no pagó nada (CLAUDE.md §10: nunca inventar).
- **v506 · La campaña espera a verse leída de verdad.** Un plan mal leído guardado en el cliente se quedaría ahí:
  primero un cliente con campaña y «Copiar lo leído».
- **v505 · Que la ficha diga por qué, sin pedirle a Angel que lo averigüe.** La v503 se quedó en «Esperando» sin
  dar razón y cada intento en campo cuesta. La ficha dice qué vio el Bluebird (la versión del lector, lo último que
  vio, la pantalla con cifras que no reconoció) para que el siguiente intento ya traiga la causa. Pedirle capturas
  con TalkBack o herramientas de desarrollo en el Bluebird no le sirve: con TalkBack batalló hasta para apagarlo.
- **v505 · La barra sigue siendo la firma, pero no la única.** Cuatro de los cinco pasos como palabras sueltas, o
  las etiquetas que solo trae el banco al principio de su texto. Un chat no se lee: las apps de mensajería no se leen
  nunca y una burbuja no empieza con «Moratorios». Para quedarse con la app sigue haciendo falta la barra.
- **v505 · De lo que no reconoce, solo salen las pantallas con cifras.** Para revisarlas hace falta el texto tal
  cual; las del domicilio o los teléfonos no tienen nada que leer y no salen del Bluebird aunque traigan la barra.
  Solo la última: `visto` se sobrescribe.
- **v505 · Se sube cuando cambia, nunca por tiempo.** Volver a subir cada 30 s le podía dar al cliente nuevo la
  pantalla del anterior que seguía a la vista. Si ya estaba en la pantalla, la ficha lo dice y pide salir y entrar.
- **v505 · La app del banco se aprende cada vez que se prende el lector.** Recordarla para siempre ahorraba
  buscarla al arrancar, pero si el banco cambia su app el lector se quedaba sordo sin decirlo.
- **v505 · Sin interruptor nuevo.** Corrige el lector de la v503, que en el Bluebird no leía: dejar vivo el camino
  anterior no es respaldo de nada. `Gala.LECTOR_BANCO` sigue apagando todo.
- **v504 · El resumen va al portapapeles, no al menú de Compartir.** Lo pidió así («directamente al portapapeles») y
  «Compartir» ya existe con otro texto (teléfono, domicilio, notas, referencias). Un toque y un aviso.
- **v504 · Lo más nuevo manda.** Si el Bluebird acaba de leer el sugerido o el requerido de este cliente, esas
  cifras van en el resumen; la campaña también. Lo que el gestor no tiene a la mano dice «sin dato».
- **v504 · Junto a «Leer de la PAX», en el mismo renglón.** Lo escaso es el alto (§12): dos botones del mismo tamaño
  debajo de la tarjeta, sin una fila nueva.
- **v503 · El lector va en Conv·AU, instalada también en el Bluebird, y no en una app aparte.** Android solo deja
  leer apps del mismo equipo; con el mismo APK no hay otro proyecto que compilar ni otra instalación que aprender.
  El gestor sigue usando su celular; el Bluebird solo lee.
- **v503 · Accesibilidad y no fotos, captura ni control remoto.** La app del banco sale negra en capturas, grabación
  y control remoto (`FLAG_SECURE`); con fotos Angel tendría que «tome y tome». La accesibilidad lee el texto. El
  riesgo de que la app del banco la detecte se prueba con la v503, que no guarda nada.
- **v503 · La firma es la barra de pasos.** Las cinco etiquetas («Prepárate» … «Cobra») juntas no salen en un chat
  ni en otra app: sin ellas no se lee nada, y con ellas se reconoce la app del banco sin preguntarle a Angel cuál es.
- **v503 · Las cifras de una ficha se juntan desde que se toca en ella.** Ninguna pantalla trae el número de
  cliente; lo de antes de tocar no se toma aunque parezca del mismo (puede ser del anterior). Si ya estaba en la
  pantalla, abrirla otra vez es más seguro que adivinar.
- **v503 · Una entrada por pantalla, no una lectura que se pisa.** Así ir y volver entre pantallas no borra lo que
  ya llegó, y con dos planes de campaña se ven los dos.
- **v503 · Primero ver, después guardar.** La lectura se arma con las fotos; hasta verla con la app del banco de
  verdad no se guarda en el cliente («Copiar lo leído» trae el texto tal cual si algo sale mal).
- **v502 · Esperar al teclado de la PAX y no teclear todo más lento.** El video mostró el momento: el teclado
  de la PAX aparece a medio número. Una espera larga en ese punto basta; el resto del número sigue al paso de la
  v501. No se le pide a Angel que toque la caja antes ni que cambie ajustes de la PAX: tiene que salir solo.
- **v502 · La espera va después del primer número, sin un número de sacrificio.** El primer número es el que
  hace salir el teclado y siempre ha llegado (la foto de la v496); escribir uno de más y borrarlo agregaría otra
  caja vacía y otro momento en que la app se pone a trabajar.
- **v501 · Más despacio donde se perdía y pausas que no llenan la fila, no un acuse de recibo.** El perfil de
  teclado de Android no dice si un reporte llegó (sendReport da true al formarlo). Se pensó en usar Bloq Mayús
  como acuse (la PAX contesta prendiendo su luz), pero depende de que la PAX la mande y no hay cómo probarlo
  aquí. El ritmo sí tiene evidencia: a 40 ms llegaba (v496) y a 30 se perdía (v497). Los números van a 50 ms; el
  borrado se queda a 30 ms y con sus 30 teclas por lado, porque ahí nunca faltó nada.
- **v501 · Despertar también con la PAX ya conectada.** Hasta la v497, el primer envío esperaba 0.8 s tras
  conectarse y los siguientes empezaban en el acto: justo los que fallaban «después de varios clientes».
- **v499 · El número de cliente, solo en su línea.** Medido con las fuentes de la app, el número (159 dp) y
  la marca «Escrito 10:42» con su ícono (unos 94 dp) no caben juntos en la columna de texto de ningún teléfono
  común (190 dp en uno de 360 dp, 223 dp en uno de 393 dp): el número se cortaba en casi todos los renglones con
  marca, y con la v498 hay más. Por eso la marca baja a una tercera línea y el renglón crece de 64 a unos 78 dp
  solo cuando tiene algo que poner ahí.
- **v499 · Lo del banco a la derecha y sin recortarse; la marca se recorta.** El dinero va a la derecha y en
  columna (CLAUDE.md §12). Si no caben las dos cosas en la tercera línea (cifras viejas con su aviso y una marca
  larga), se recorta la marca: el renglón apagado y el filtro «Escritos hoy» ya dicen que se le escribió; lo que
  Angel pidió ver sin abrir la ficha son las cifras.
- **v499 · «hace 9 d» y no la fecha.** Angel preguntó si las cifras son «recientes o de al menos 1 semana»: la
  edad lo contesta sin sacar la cuenta. La fecha completa sigue en la ficha («datos del 13 oct · hace 9 días»).
- **v499 · Sin cifras con «Sin deuda» vigente ni en liquidados.** Lo del banco es de antes de que el gestor lo
  revisara en la PAX o de que liquidara: enseñarlo junto a «Sin deuda» se contradice.
- **v498 · El botón verde cuenta como escrito, sin medir el tiempo en WhatsApp.** Se propuso contarlo solo
  si el gestor tardaba 20 s o más en regresar (para no repetir lo de la v452, el número sin WhatsApp), pero
  Angel solo está unos segundos en WhatsApp: «desde que presiono el botón de WhatsApp directo, que marque como
  si le mandé mensaje». Un número sin WhatsApp vuelve a quedar como escrito; es el costo aceptado.
  `Gala.WHATSAPP_ES_ESCRITO` regresa a lo de la v452.
- **v498 · Escrito con su detalle, no una marca nueva.** Todo lo que ya cuenta un escrito (apagar el renglón,
  «Escritos hoy», los 3 días, «Este mes», los otros teléfonos) lo cuenta sin tocarlo. El detalle
  `Contacto.DE_WHATSAPP` solo cambia lo que dice el historial y la nota del último mensaje (la app no tiene su
  texto) y deja que el globo con el día lo tome de los intentos, porque no hay texto en la memoria.
- **v497 · Se acorta lo que no arregló nada.** De lo que se fue agregando, lo que arregló la falla fueron los 0
  con su pausa, borrar hacia los dos lados y la pausa tras el primer número. Esas se quedan con su duración;
  se acortan el paso entre teclas y la cantidad de teclas para borrar.
- **v496 · Pausa después del primer número, no más lento todo.** En las fotos solo se perdía lo que seguía al
  primer número; el resto del número llegaba completo al mismo ritmo. Una pausa en ese punto arregla lo que
  falla sin alargar cada tecla.
- **v495 · Tantos supr como retrocesos, sin Inicio ni Fin.** No sabemos dónde deja el cursor la caja (la
  Bluebird, al principio; otra PAX, quizá al final) y Fin no se ha visto funcionar en esa caja: borrar 40
  hacia cada lado la limpia esté donde esté. Cuesta unos segundos por envío; se puede acortar cuando se
  confirme que funciona.
- **v494 · El foco se trae con un número, no con flechas ni Tab.** Que los números del envío se pegaran al
  número viejo prueba que un número sí regresa al campo en esa PAX. Las flechas o Tab mueven el foco según
  cómo esté armada la pantalla, que no vemos: podrían dejarlo en la flecha de atrás, y el Enter cambiaría de
  pantalla. El 0 que se agrega se borra con lo demás.
- **v493 · Despacio y borrando a los dos lados para la PAX nueva.** Una Bluebird SP60 (Android 12) se comía
  teclas al ritmo de la PAX vieja: el número llegaba a medias y el borrado (Ctrl+A/Fin) se perdía, así que
  el Enter abría el cliente viejo. Teclear más lento evita que se caigan; borrar con retrocesos y supr a los
  dos lados no depende de Ctrl+A ni Fin, que esa PAX no respeta. Se prefirió la fiabilidad a la velocidad, con
  `Gala.PAX_LENTO` para volver a lo de la v492. El valor de la pausa se afina con la PAX real: aquí no hay
  Bluetooth que probar.
- **v492 · Sin notificación fija.** Android suelta el teclado de una app que no está al frente; las apps
  de teclado lo evitan con un servicio con notificación fija. Esta versión no lo trae: primero se
  comprueba en la PAX que el teclado de esta app, conectado, no estorba. Angel (26-oct) no quiere que
  aguante con la pantalla apagada ni que se conecte solo al abrir la app: se queda así.

## 47. v498 · El botón verde de WhatsApp cuenta como escrito (`Gala.WHATSAPP_ES_ESCRITO`)

Angel (6-nov): «últimamente yo escribo el mensaje, así que solo presiono el botón de WhatsApp directo en la
ficha, así no aparece que le escribí»; y luego: «En WhatsApp solo estoy unos segundos, así que desde que
presiono el botón de WhatsApp directo, que marque como si le mandé mensaje».

Desde la v452 el botón verde dejaba la marca gris «WhatsApp 10:05», que no contaba como hecho (§24).

- **El botón verde anota Escrito** (`GalaWhatsApp.abrir`), en cuanto WhatsApp abre: el renglón de Clientes,
  la zona de Hoy y cada parada de la ruta del banco, que pasan todos por ahí. En el renglón, «Escrito 10:42»
  en oro con la palomita, como un mensaje de la hoja; el renglón se apaga, sale de «Por escribir» y entra a
  «Escritos hoy».
- **Como intento, un ESCRITO con el detalle `Contacto.DE_WHATSAPP`**: cuenta para los 3 días de descanso,
  «Para volver a escribir», «Este mes» y los otros teléfonos del gestor (el detalle viaja en
  `intentosContacto`).
- **En la ficha**, el historial dice «Escrito en WhatsApp 10:42». Si es el último mensaje, «Último mensaje ·
  hoy, 10:42» con la nota «Lo escribiste en WhatsApp: la app no guarda su texto.» (`FichaConsulta.notaSinTexto`)
  en lugar de «El texto de ese mensaje no está en este teléfono».
- **Al otro día**, el globo con el día («ayer», «jue») del renglón de Clientes también sale para estos
  escritos: no dejan texto en la memoria de mensajes, así que salen de los intentos
  (`ClientesGala.semanaDeWhatsApp`).
- **No cambia:** la hoja Mensaje y el Centro de envío siguen anotando Escrito como antes; la memoria del
  generador de mensajes solo guarda los textos que arma la app (no sabe qué escribió el gestor en WhatsApp).
- **Interruptor:** `Gala.WHATSAPP_ES_ESCRITO = false` regresa a la marca gris de la v452.

**Cómo se comprueba:** `ContactoTest.elEscritoDelBotonVerdeCuentaComoEscrito`,
`FichaConsultaTest.elUltimoEscritoEnWhatsAppLoDice`, `ClientesGalaTest.laSemanaDeLosEscritosEnWhatsApp`;
`compilar-local.py` completo.

## 48. v499 · Lo del banco en el renglón de Clientes (`Gala.CIFRAS_EN_RENGLON`)

Angel (6-nov): «Que me recomiendas en la app para saber mejor a qué cliente ya le escribí o ver más rápidamente
cuánto tenía de atraso y sus días de atraso si las cifras son recientes o de al menos 1 semana». Con la v498
instalada: «Lo quería en general y a veces no se ve la información completa» (en Clientes).

**El renglón de Clientes, en tres líneas** (`cr_gala_fila.xml`, `CarteraGalaAdapter`):
1. El nombre, con su etiqueta o su zona, como antes.
2. El número de cliente, solo y completo. Antes la marca («Escrito 10:42», «Hace 4 días», «Descansa hasta…»)
   iba a su lado y lo cortaba (§46).
3. A la izquierda, la marca (la misma vista, `crgfMensaje`, que el adaptador pasa a `crgfNotaCaja`); se
   recorta con «…» si no cabe. A la derecha, en columna, lo del banco (`crgfCifras`): «$1,250 · 23 días».
   Si las cifras tienen 7 días o más, sigue « · hace 9 d» en ámbar; sin fecha, « · sin fecha» en ámbar.
   Nunca se recorta.

- La tercera línea solo sale si tiene marca o cifras; sin ninguna, el renglón mide 64 dp como antes. Con ella,
  unos 78 dp.
- Las cifras salen de la cartera cruda, la misma que lee la ficha: `pagoRequerido` y `diasAtraso`; su fecha,
  `fechaDato` o `pagoFecha`, como en «Del banco» (`FichaConsulta.renglon`). Sin requerido ni días (o solo con el
  sugerido), no hay cifras. Vale para todos los clientes que las tengan, de ruta o de convenio.
- Con «Sin deuda» vigente o liquidado, sin cifras.
- TalkBack lee «pago requerido $1,250, 23 días de atraso, cifras de hace 9 días».

**En la ficha, «Del banco»** (`FichaConsultaVista`): la fecha con su edad, «datos del 13 oct · hace 9 días»
(«· hoy», «· ayer»; `FichaConsulta.fechaConEdad`). Con 7 días o más, al final de la tarjeta y en ámbar: «Ya
tienen una semana o más: revísalas en la PAX.» (`FichaConsulta.avisoCifras`).

**Interruptor:** `Gala.CIFRAS_EN_RENGLON = false` regresa al renglón de 64 dp de la v498 (la marca junto al
número) y a la fecha de la ficha sin su edad.

**Cómo se comprueba:** `FichaConsultaTest.laEdadDeLasCifras` y `lasCifrasEnElRenglon`; `FichaConsultaTest`
del último abono, que ahora usa el mismo cálculo de días; `compilar-local.py` completo.

## 49. v500 · «Cifras nuevas» en Clientes (`Gala.CIFRAS_NUEVAS`)

Angel (9-nov), después de que se cargaron en su app las cifras del 8-nov de 324 clientes desde la lista impresa
«Iniciales Sem 46»: «¿Hay forma para ver o saber qué clientes son los actualizados en la app?» y luego «Puedes
hacer ese filtro en la app pero que también esté separado por zonas». Aceptó la propuesta: «Sí, hazlo así».

**El filtro** (`ClientesGala.Filtro.CIFRAS_NUEVAS`, al final de la fila: Todos · Escribir hoy · Para volver a
escribir · Pagan hoy · Escritos hoy · Sin deuda · Convenios · **Cifras nuevas**), con su número como los demás.

- **Quién sale:** los clientes con cifras del banco de hoy, ayer o anteayer
  (`FichaConsulta.cifrasNuevas`, `CIFRAS_NUEVAS_DIAS = 2`). La fecha es la misma que la de «Del banco» y la del
  renglón: `fechaDato` o `pagoFecha`. Solo cuentan los que el renglón enseña con cifras (pago requerido o días
  de atraso); sin fecha, no, porque no se sabe si son nuevas. Como en el renglón (§48), sin «Sin deuda» vigente
  ni liquidados. Se recorre solo: mañana salen los de mañana, ayer y anteayer.
- **Cómo se ve:** por zona, A–Z y «Sin zona» al final, con el número de cada zona (como «Para volver a escribir»,
  «Pagan hoy» y «Escribir hoy»). Buscando, todos juntos A–Z, como los demás filtros.
- **El renglón:** en la tercera línea, a la izquierda y con el reloj, de cuándo son: «Datos del 8 nov · ayer»
  (`FichaConsulta.notaCifrasNuevas`); a la derecha, lo del banco de §48. TalkBack: «Cifras del banco: datos del
  8 nov · ayer».
- **Vacía:** «Nadie con cifras nuevas» · «Aquí salen los clientes con cifras del banco de hoy, ayer o anteayer.»

**Por qué «los últimos 3 días» y no «los del PDF»:** un filtro de una carga se queda viejo al otro día. Así
siempre dice a quién le llegó cifra nueva, venga de la ruta, del Backup o de una lista como la del 8-nov, sin que
el gestor configure nada (CLAUDE.md §3).

**Interruptor:** `Gala.CIFRAS_NUEVAS = false` quita el botón de la fila; la lista queda como en la v499.

**Cómo se comprueba:** `FichaConsultaTest.lasCifrasNuevas` (hoy, ayer y anteayer sí; hace 3 días no;
`fechaDato` manda; sin fecha o sin cifras, no; la nota) y `ClientesGalaTest.cifrasNuevas` (al final de la fila,
su número, por zona con «Sin zona» al final, buscando y vacía); `compilar-local.py` completo.


## 50. v503 · El lector de la app del banco: «Leer de la PAX» (`Gala.LECTOR_BANCO`)

Angel (13-nov): teclear lo que dice la PAX «es muy tardado» y tampoco quiere «estar tome y tome fotos». La PAX ahora
es una **Bluebird SP60** (Android 12) a la que sí le puede instalar apps. Pidió: «una opción dentro de la ficha del
cliente así como la de mandar a Pax, así sabrá que las cifras son de ese cliente»; «instalarle la app en la Bluebird
pero la que estaré usando es en mi celular»; «son varias pantallas a escanear, para que no haya fallas al escanear
entre una y otra pantalla»; y que con campaña «también guarde la información». La app del banco no deja capturar
su pantalla (`FLAG_SECURE`: sale negra en grabaciones, capturas y control remoto), pero un servicio de accesibilidad
lee el **texto**, no la imagen.

**Dos equipos, una app.** El mismo APK de Conv·AU va en los dos:
- **En el Bluebird**, el **lector** (`LectorBanco`, carpeta `native-plugins/lector/`): un servicio de accesibilidad
  que se prende una vez en Ajustes → Accesibilidad → «Conv·AU · lector del banco». Se queda leyendo solo, aunque la
  app no esté abierta y aunque se reinicie el equipo. Conv·AU tiene que haber entrado una vez con el usuario del
  gestor: el lector usa esa sesión nativa (`PrefsNativas.gestorActivo` → `FirebaseNativeBridge.activarGestor`).
- **En el celular**, la ficha del cliente: «Leer de la PAX» debajo de la tarjeta del número y, debajo, lo leído.
  En el celular el lector también viene en el APK, pero apagado: no hace nada.

**Qué lee.** Solo pantallas con la barra de pasos de la app del banco («Prepárate · En ruta · Localiza · Contacta ·
Cobra», `LecturaPax.PASOS`) o, desde la v505, con las etiquetas que solo trae el banco (§52); lo demás no se lee,
venga de la app que venga, y las de mensajería no se leen nunca. Mientras no sabe cuál es la app del banco mira las
pantallas de cualquier app cuando terminan de armarse y las suelta en el acto si no son del banco; la primera vez
que la reconoce por la barra se queda con esa app (`packageNames`) hasta que el lector se apague, y Android ya no le
avisa de ninguna otra. **Solo lee, nunca toca.** Las cuatro pantallas de las fotos:

| Pantalla | Qué sale de ella |
|---|---|
| Pago sugerido | sugerido, atraso, moratorios, requerido («Pago requerido Cobra $971»), pago para liquidar |
| Pago requerido | requerido, atraso, moratorios, pago para liquidar |
| Planes de pago · «Explica el problema del atraso» (con campaña) | saldo atrasado (atraso), moratorios, pago semanal, «Pago sugerido para hoy» |
| Planes de pago · «El mejor plan para …» (con campaña) | el nombre del plan, inicial, semanal, plazo, total a pagar con el plan; para quién es |

No se toman: la **promoción** (lo que se ahorra; §11 de CLAUDE.md: nunca en los mensajes; se lee solo para no
desacomodar las columnas) ni **«Pagos atrasados»** (los mensajes van en días, no en periodos). El nombre del plan
solo sirve para avisar en ámbar si no coincide con el cliente («Ojo: el plan dice «…», no parece este cliente»).

**Cada etiqueta con su cifra, sin depender del orden** en que Android da los textos: con la caja de cada texto en
pantalla, la cifra a la derecha en el mismo renglón o justo debajo en la misma columna; gana la más cercana y cada
cifra se usa una vez (así el título de arriba no le roba la cifra a la etiqueta verde). Sin cajas, en orden: cada
cifra a la etiqueta más vieja que la espera (`LecturaPax.leer`).

**De quién son las cifras.** Ninguna de las cuatro pantallas trae el número de cliente. Tocar «Leer de la PAX» en la
ficha (o «Mandar a la PAX», que lo hace solo al empezar el envío) escribe `lecturaPax/sesion` = {cliente, hora del
servidor}; lo que el Bluebird lea desde ese momento es de ese cliente. Lo de antes de tocar no cuenta (puede ser del
anterior): si ya estabas en la pantalla, se abre otra vez en el Bluebird. La lectura dura 15 minutos o hasta que se
toque en otro cliente.

**Varias pantallas sin fallas entre una y otra.** Cada pantalla se guarda aparte en
`lecturaPax/pantallas/<clave>` (una por pantalla y una por plan, con la hora del servidor) y el celular junta las
que llegaron desde que empezó la sesión: la más nueva de cada cifra gana y nada se borra al ir y volver
(`LecturaPax.juntar`). Las dos horas son del servidor (`ServerValue.TIMESTAMP`): se comparan aunque los relojes de
los dos equipos no coincidan. La misma pantalla con lo mismo no se vuelve a subir mientras siga a la vista, salvo
que se vuelva a abrir (en la v503 se volvía a subir cada 30 s; §52).

**Lo que se ve en la ficha** (`FichaLecturaGala`): «Leer de la PAX» (borde de oro, 48 dp) y, con una sesión de este
cliente, el bloque: «DEL BLUEBIRD · 12:09»; las cifras, tres por renglón («Requerido $971 · Sugerido $1,339» /
«Atraso $948 · Moratorios $23» / «Liquidar $12,461 · Pago semanal $368»); la campaña («Campaña · Regularizacion
Legendaria» / «Total $1,033 · Inicial $1,033 · 0 semanas»); qué pantallas llegaron; y «Copiar lo leído» (el texto
tal cual, para revisar la prueba). Si falta la regla de Firebase o el Bluebird nunca dio señales, lo dice
(`LecturaPax.estado`); desde la v505, mientras no llega nada, también dice por qué (§52).

**En la v503 solo se ve: no se guarda en el cliente.** Es la prueba de que la app del banco no bloquea el lector y
de que lee bien cada pantalla. Una versión siguiente guarda (requerido y sugerido donde los guarda hoy la hoja Mensaje, y la
campaña en el cliente, como pidió Angel) cuando la prueba salga bien.

**El nodo** `lecturaPax` necesita su regla en Firebase (`REGLAS-FIREBASE.txt`); solo hace falta en el proyecto del
gestor que use el Bluebird. **Interruptor:** `Gala.LECTOR_BANCO` en false = el lector no hace nada aunque esté
prendido y la ficha queda como en la v502.

**Cómo se comprueba:** `LecturaPaxTest` (las cuatro pantallas con los textos de las fotos, en columnas y en
renglones; con las cajas de las fotos y en cualquier orden; sin la barra no se lee; las cantidades; la promoción no
se guarda; juntar solo lo de la sesión de ese cliente, la más nueva gana; lo que se sube se lee igual; los textos de
la ficha y el nombre del plan en los dos órdenes); `compilar-local.py` completo. En el Bluebird: que la app del
banco abra con el lector prendido y que la ficha muestre lo que se ve en la pantalla del banco.

## 51. v504 · «Generar resumen» en la ficha (`Gala.RESUMEN_FICHA`)

Angel (13-nov): «en cada ficha de cliente una opción que diga generar resumen, para que me copie o genere un texto
directamente al portapapeles con el nombre del cliente, número del cliente (el número de la cuenta no de teléfono),
días de atraso, sugerido, requerido y la información de la campaña (si tiene la información solamente)».

**Dónde:** debajo de la tarjeta del número, junto a «Leer de la PAX» y del mismo tamaño (borde de oro, 48 dp). Sin
«Leer de la PAX» (cliente sin número o `LECTOR_BANCO` apagado), va solo y a lo ancho. Al tocarlo, el texto queda en
el portapapeles y la ficha avisa «Resumen copiado: pégalo donde lo necesites.».

**El texto** (`ResumenCliente.texto`), en el orden que lo pidió y un dato por renglón:

```
JUAN CARLOS MENDEZ ORTIZ
Número de cliente: #01-00-01234-0000001
Días de atraso: 23
Pago sugerido: $1,339
Pago requerido: $971
Campaña: Regularizacion Legendaria · Total $1,033 · Inicial $1,033 · 0 semanas
```

**De dónde sale cada dato:**
- Nombre y número: el cliente; el número como sale en la tarjeta (el de la cuenta, nunca el teléfono).
- Días de atraso: `diasAtraso` (los archivos del banco).
- Sugerido y requerido: lo que el Bluebird acaba de leer para este cliente (§50), si lo hay, porque es lo más nuevo;
  si no, `pagoSugerido` y `pagoRequerido` del cliente.
- **Campaña, solo si hay:** los planes que leyó el Bluebird para este cliente (sin el que dice otro nombre), un
  renglón por plan, sin la promoción; si no, la oferta de la PAX anotada en la hoja de Cobrar en los últimos 7 días
  («Campaña: regulariza con $1,033 (oferta de la PAX, la de ayer, lunes 10)»). Sin ninguna, no hay renglón.
- Lo que falta de los demás datos dice «sin dato»: el renglón no desaparece.

**Interruptor:** `Gala.RESUMEN_FICHA` en false = la ficha sin el botón, como en la v503.

**Cómo se comprueba:** `ResumenClienteTest` (el orden y el formato; el número y no el teléfono; «sin dato»; cero días
sí es un dato; lo del Bluebird manda sobre lo del cliente; la campaña solo si hay, la del Bluebird antes que la
oferta, el plan con otro nombre no entra); `compilar-local.py` completo.

**v550 · Con el prompt de Angel para ChatGPT (`Gala.RESUMEN_CON_PROMPT`).** Angel quería «una opción como la de generar
resumen, que mande todos esos datos … y un prompt o instrucciones para el mensaje»: pegarlo en un chat nuevo de ChatGPT
por cliente, y que el siguiente cliente reemplace al anterior. Probó dos prompts con la ficha de arriba. Con el suyo,
lo que salió fue «mucho mejor, más visual más atractivo». Contra un prompt más largo dijo: «Mejor este, haz merge cuando
acabes» (7-dic). Desde la v550, en sus cuentas, el botón copia:

```
<su prompt, tal cual: ResumenCliente.PROMPT>

Ficha del cliente:
<el resumen de arriba, sin cambiarle un renglón>
```

- **Es su texto:** no se corrige con las reglas del generador de la app (CLAUDE.md §11). Su regla 4 le pide a ChatGPT
  hacer la resta entre el requerido y la campaña; se le dijo dos veces que en la app las cifras las calcula la app, y
  lo dejó así. ChatGPT no pasa por la revisión de la app: las cifras se revisan antes de mandar el mensaje.
- **Solo en sus cuentas** (`angel` y `angeldos`, `ResumenCliente.GESTORES_CON_PROMPT`), porque el prompt dice «Ángel».
  Los demás gestores copian el resumen de la v504, como antes.
- Al copiar avisa «Resumen copiado con tu prompt: pégalo en un chat nuevo de ChatGPT.» y TalkBack lee que el botón
  copia el prompt. El botón sigue diciendo «Generar resumen».
- **Interruptor:** `Gala.RESUMEN_CON_PROMPT` en false = el resumen de la v504 para todos.
- **Cómo se comprueba:** `ResumenClienteTest.conElPromptParaChatGpt` (el prompt letra por letra, sus 11 reglas en orden,
  el renglón en blanco, «Ficha del cliente:» y el resumen igual que sin prompt) y `elPromptSoloEnLasCuentasDeAngel`.

## 52. v505 · El lector dice qué ve el Bluebird (`Gala.LECTOR_BANCO`)

Angel (13-nov), con la v503 y la v504 instaladas en los dos equipos: en el celular «presione leer pax Pero no sucede
nada»; la ficha se quedaba en «Del Bluebird · Esperando». El latido sí llegaba (el lector estaba prendido y con la
sesión del gestor), pero ninguna pantalla del banco se reconocía, y la ficha no tenía cómo decir por qué.

**Reconoce más formas de pantalla** (`LecturaPax`):
- La barra de pasos se busca como palabras sueltas en cualquier texto, también si vienen juntas en uno solo, y
  bastan 4 de los 5 pasos (`PASOS_FIRMA`): uno puede venir cortado o escrito distinto. La v503 pedía los cinco, cada
  uno como texto aparte y exacto.
- Sin la barra, también: si salen las etiquetas que solo trae la app del banco, cada una al principio de su texto
  («Moratorios» con «Pago sugerido», «Pago requerido» o «Saldo atrasado»; «Explica el problema del atraso»; «Total a
  pagar con el plan»). Las apps de mensajería no se leen nunca (`NO_SE_LEEN`). Para quedarse con la app del banco
  sigue haciendo falta la barra (`esLaAppDelBanco`).
- La pantalla se reconoce por frases en todo lo que se ve, aunque vengan juntas con otros textos.
- La etiqueta y su cifra en el mismo texto, de los dos lados: «Pago sugerido $1,339» en dos renglones, «Atraso
  $948 Moratorios $23», «$948 Atraso», «Plazo 0 semanas». Los dos renglones juntos en un texto (las etiquetas y
  luego sus cifras: «Atraso, Moratorios, $948, $23»), en orden: cada cifra a la etiqueta más vieja que la espera;
  a una etiqueta sin su cifra no le toca la de la siguiente. Las etiquetas son palabras sueltas: «pagos semanales»
  no es «Semanal».

**Lee la pantalla ya armada** (`LectorBanco`): 400 ms sin avisos, sin pasar de 1.5 s desde el primero
(`MAX_ESPERA_MS`; una pantalla que no deja de moverse también se lee). La v503 tiraba los avisos seguidos mientras
no conocía la app y podía quedarse con la pantalla a medio cargar. Lee primero lo que se ve y, si así no la
reconoce, todo lo de la pantalla, también lo que la app marca como no importante (`flagIncludeNotImportantViews`).

**La ventana de una app que avisó:** la activa si es de una de ellas; si no, la ventana de app (no la del sistema ni
el teclado) de una que avisó (`flagRetrieveInteractiveWindows`). Un aviso de la barra del sistema (el reloj) ya no
hace leer esa barra en lugar del banco.

**Sube cuando cambia lo que se ve o se vuelve a abrir la pantalla, nunca por tiempo.** La v503 volvía a subir la
misma pantalla cada 30 s: si la del cliente anterior seguía a la vista cuando se tocaba «Leer de la PAX» en otro, se
le daba al nuevo. «Se abrió» cuenta por app: una notificación del sistema no vuelve a subir lo del banco.

**La app del banco se aprende cada vez que se prende el lector** (la v503 la recordaba para siempre): si el banco
cambia su app, apagar y prender el lector la vuelve a buscar.

**La ficha dice por qué no llega nada** (`LecturaPax.estado`), en este orden:
1. Falta la regla de Firebase (como en la v503).
2. «Leído: …» si ya llegó algo (como en la v503).
3. El Bluebird no ha mandado nada (como en la v503).
4. «En el Bluebird está la v503 de Conv·AU: instálale el APK nuevo para que lea.» El latido trae la versión del
   lector (`BUILD_LECTOR`).
5. «El Bluebird ve la app del banco pero no reconoció la pantalla (12:09). Toca «Copiar lo leído» y mándalo para
   revisarlo.» Una pantalla con cifras que no reconoció llega tal cual a `lecturaPax/visto` y entra en «Copiar lo
   leído».
6. «El Bluebird sigue en «Pago sugerido», que leyó a las 12:09, antes de que tocaras «Leer de la PAX». Si es de este
   cliente, sal de esa pantalla y vuelve a entrar.» Solo si lo último que leyó es esa pantalla y fue en los 10
   minutos antes de empezar (`ANTES_MS`).
7. Si no, «Esperando…» y lo último que vio: «Lo último que vio el Bluebird (12:09): <app> · 42 textos · 5 de 5
   pasos de la barra · reconoció «Pago sugerido».», o que Android no le ha avisado de ninguna pantalla (apagarlo y
   prenderlo en Accesibilidad).

Los avisos 4, 5 y 6 van en ámbar (`estadoEsAviso`).

**El latido** (`lecturaPax/lector`, cada 15 s como mucho y con cada subida): la versión del lector, cuántos avisos
de pantalla y cuántas lecturas lleva y, de la última pantalla, la app, cuántos textos, cuántos pasos de la barra y
si la reconoció. Sin el texto de la pantalla.

**Qué sale del Bluebird.** Lo de las pantallas reconocidas, como en la v503. De las que no reconoce, solo las que
traen etiquetas de cifras (`pareceDelBanco`), y solo la última: las del domicilio o los teléfonos no salen nunca,
aunque traigan la barra de pasos.

**Hace falta el APK nuevo en los dos equipos**: en el Bluebird lee el lector nuevo; en el celular la ficha dice lo
nuevo. Si el Bluebird se queda con la v503, la ficha lo dice (aviso 4).

**Interruptor:** el mismo `Gala.LECTOR_BANCO` (§46: corrige la v503, que no leía).

**Cómo se comprueba:** `LecturaPaxTest`, 12 pruebas: dos nuevas (`losTextosJuntos` y `elLectorCuentaLoQueVe`),
`reconoceLasPantallas` con la barra incompleta y sin barra, y el estado con la nueva firma; `compilar-local.py`
completo. En el Bluebird: lo dice la ficha.

## 53. v506 · Lo que lee el Bluebird se guarda en el cliente (`Gala.GUARDAR_LECTURA`)

Angel (13-nov), con la v505: «Ya detecta Pero no actualiza las cifras en la app». El Bluebird ya leía Pago sugerido y
Pago requerido de la app del banco (lo mandó con «Copiar lo leído»: sugerido $242, requerido $0, atraso $0,
moratorios $0, para liquidar $8,400), pero lo leído solo se veía en la caja «Del Bluebird».

**Qué se guarda** (`LecturaPax.aGuardar`; lo escribe `FichaLecturaGala` en `clientes/<k>` con `update`):
- el requerido y el sugerido leídos, con `pagoFecha` = hoy: la fecha de las cifras, como la escriben la carga del
  banco y la hoja Mensaje (`herramientas/archivos-del-banco.md`). Así los toman la hoja Mensaje (`reponerPagos`),
  «Del banco», el renglón de Clientes, «Cifras nuevas» y el resumen;
- los días de atraso, que el Bluebird no trae (su «Atraso» es dinero): con Atraso $0, `diasAtraso` = 0 (va al
  corriente); si debe y el cliente tenía días, se quedan y `diasFecha` dice de qué fecha son; si debe y no tenía días
  (o tenía 0), se quitan: debe, pero no se sabe cuántos;
- `fechaDato` (de cargas viejas) se quita: manda sobre `pagoFecha` y dejaría la fecha vieja.

Hacen falta el requerido y el sugerido de la misma sesión, y la pantalla Pago sugerido trae los dos. Si falta uno, el
estado dice «Para guardarlo en el cliente, abre también Pago sugerido en el Bluebird.». Solo se escribe lo que cambió:
otra lectura igual no escribe nada.

**Quién lo escribe:** el celular, desde la ficha del cliente de la sesión (la que tocó «Leer de la PAX» o «Mandar a
la PAX»), cada vez que se pinta la caja. El Bluebird nunca escribe en el cliente. Si la ficha se cierra antes de que
llegue lo leído, se guarda al volver a abrirla dentro de los 15 minutos de la sesión.

**Lo que se ve:**
- el estado: «Leído: Pago sugerido · Pago requerido. Guardado en el cliente.»; o qué falta; o «No se pudo guardar en
  el cliente (…)», en ámbar;
- «Del banco» se repinta solo con las cifras y la fecha nuevas: `FichaHojaGala` escucha la cartera mientras la ficha
  se ve y repinta si cambió ese cliente. Si los días de atraso son de antes: «Los días de atraso son del 4 nov: el
  Bluebird no los trae.» (`FichaConsulta.fechaDias`);
- el resumen, en ese caso: «Días de atraso: 23 (del 4 nov)».

**Sin campaña.** El aviso de la app del banco «Lo sentimos! El cliente no tiene planes de pago disponibles» es la
pantalla «Sin planes de pago» (`LecturaPax.Pantalla.SIN_PLANES`). Ya no sale como no reconocida, y la caja dice «Sin
campaña: el banco dice que no tiene planes de pago.».

**La campaña todavía no se guarda en el cliente:** las pantallas de los planes no se han visto leídas de la app real.
Se ve en la caja y entra en el resumen mientras dura la sesión, como en la v505.

**La app del banco real** (`com.bancoazteca.cobranzamovil`) no deja ver su barra de pasos a la accesibilidad (de la
barra solo sale el «Cobra» de «Pago requerido Cobra $0»): la reconoce `firmaSinBarra`. Por eso la v503 nunca leía, y
por eso el lector no aprende la app (`esLaAppDelBanco` pide la barra): sigue mirando las pantallas de cualquier app
menos los chats.

**APK nuevo en los dos equipos:** el celular guarda; el Bluebird reconoce el aviso de «sin planes» (`BUILD_LECTOR`
pasa a v506: si el Bluebird se queda con la v505, la ficha lo dice mientras no llegue nada).

**Interruptor:** `Gala.GUARDAR_LECTURA` en false = solo se ve, como en la v505.

**Cómo se comprueba:** `LecturaPaxTest`, 14 pruebas, dos nuevas: `laAppDelBancoDeVerdad`, con lo que leyó el Bluebird
de la app real, y `loLeidoSeGuardaEnElCliente`, cada caso de lo que se escribe. También `FichaConsultaTest.losDiasDeAntes`,
`ResumenClienteTest.losDiasDeAntes` y `compilar-local.py` completo.

## 54. v507 · Días de atraso calculados y «Sin deuda» solo (`Gala.DIAS_CALCULADOS`, `Gala.SIN_DEUDA_SOLO`)

Angel (13-nov), con la v506: «actualmente también los días de atraso no se actualizan y eso es un error grande». En
ninguna pantalla del Bluebird salen los días, y hay clientes sin campaña. Le gustaron dos de las ideas de después de
la v506: «Sin deuda» automático y la campaña completa (esa espera a ver una campaña leída de verdad).

**Los días de atraso** (`LecturaPax.diasCalculados`), con la pantalla Pago sugerido (la tienen todos, con campaña o
sin ella) y el día de pago del cliente (`diaPago`, de los archivos del banco):
- pago semanal = sugerido − requerido: el sugerido es el requerido más el pago de la semana. Con el cliente de las
  fotos, $1,339 − $971 = $368, el «Pago semanal $368» que enseña el banco;
- pagos atrasados = atraso ÷ pago semanal, hacia arriba (un abono parcial va al pago más viejo): $948 ÷ $368 = 2.6
  → 3, los «Pagos atrasados 3» del banco;
- el pago más viejo sin pagar = el último día de pago antes de hoy (el de hoy todavía no está atrasado), 7 días antes
  por cada pago atrasado de más;
- días de atraso = de ese día a hoy, como el banco (la fecha del dato − el primer recibo atrasado, CLAUDE.md §10).
  Si paga los miércoles y debe 3 pagos, el viernes 13 son 16 días (desde el miércoles 28 de octubre).

Con atraso $0, 0 (como en la v506). No se calcula sin día de pago, sin las tres cifras o con un pago semanal que no
cuadra (0 o menos, o más de 156 pagos): entonces queda lo de la v506 (los días de antes con su fecha) y el estado
dice «Sin día de pago: los días de atraso no se pudieron calcular.». Un cliente con más de un crédito puede dar
menos días que el banco, que cuenta el más atrasado.

Se guardan en `diasAtraso` con `diasCalculados` = true. «Del banco» dice «Días de atraso calculados con el atraso y
el pago semanal que leyó el Bluebird.», y el estado de la caja «Guardado en el cliente. 16 días de atraso,
calculados.». La hoja Mensaje, el renglón de Clientes y el resumen los toman como cualquier día de atraso.

**Se comprueba con la siguiente carga del banco:** si un cliente tiene `diasCalculados` y su `pagoFecha` es la fecha
del dato, se comparan los días calculados con los del banco y se le avisan a Angel las diferencias
(`herramientas/archivos-del-banco.md`). Al escribir `diasAtraso`, la carga borra `diasCalculados` y `diasFecha`.

**«Sin deuda» solo** (`LecturaPax.aGuardar`, `Gala.SIN_DEUDA_SOLO`): con requerido $0 y atraso $0, si no está
marcado, `sinDeudaHasta` = su próximo día de pago (`SinDeuda.hasta`), lo mismo que marca el gestor al revisar la PAX
(§29). Sale de «Para volver a escribir» y la ficha dice «Sin deuda hasta el miércoles 18 · Quitar». Si debe y estaba
marcado, la marca se quita. Una marca ya vencida no se toca. El estado: «Guardado en el cliente. Sin deuda hasta el
miércoles 18.».

**APK nuevo solo en el celular:** el lector del Bluebird no cambió (`BUILD_LECTOR` sigue en v506).

**Interruptores:** `Gala.DIAS_CALCULADOS` en false = los días de antes con su fecha, como en la v506;
`Gala.SIN_DEUDA_SOLO` en false = «Sin deuda» solo a mano.

**Cómo se comprueba:** `LecturaPaxTest.losDiasCalculadosYSinDeuda` (el cliente de las fotos, el día de pago, un pago
justo y uno y un poco, los que no se pueden calcular, lo que se guarda, «Sin deuda» al corriente, ya marcado, con
deuda y vencida, y los interruptores); `FichaConsultaTest.losDiasDeAntes` (la nota de los calculados);
`compilar-local.py` completo.

## 55. v508 · «Mandar a la PAX» por el Bluebird (`Gala.PAX_POR_BLUEBIRD`)

Angel (14-nov): con el teclado Bluetooth, «Mandar a la PAX» «a veces no pone el número correcto o entero… y es un poco
lento a veces». Sus fotos de «Búsqueda de clientes» en el Bluebird lo explican: una caja «Nombre o C.U.» y, al primer
dígito, la app del banco cambia al teclado de números; en ese cambio se perdían teclas (lo mismo que se vio en la
v502).

**Cómo va** (`PaxBluebird`, `LectorBanco`, `LecturaPaxNube`, `FichaPaxGala`):
1. «Mandar a la PAX» en la ficha escribe `lecturaPax/teclear` = {id, n (los dígitos), ms} y empieza la lectura de ese
   cliente, como antes.
2. El lector del Bluebird lo recibe (escucha el mismo nodo) y, solo si la pantalla del frente es «Búsqueda de
   clientes» de la app del banco, pone el número completo en la caja «Nombre o C.U.» (`ACTION_SET_TEXT`), revisa que
   quedó entero (si no, lo vuelve a poner una vez) y le da buscar (`ACTION_IME_ENTER`, Android 11 o más).
3. A los 1.8 s mira si la pantalla cambió (salió el cliente o la lista) y contesta en `lecturaPax/tecleado`: «La PAX
   tiene el número completo y ya buscó al cliente.» o, si la pantalla no cambió, «… toca buscar en el Bluebird.».
4. La ficha lo dice y quita el pedido.

**Si algo falla:**
- **Otra pantalla u otra app en el Bluebird:** no escribe nada y dice cuál abrir.
- **La caja no está o no acepta el número:** va con el teclado Bluetooth, si ya está listo (permisos, Bluetooth
  prendido y la PAX vinculada).
- **Sin respuesta en 8 s** (sin internet, lector apagado u otra versión): la ficha quita el pedido, para que el
  Bluebird no lo escriba tarde, y va con el teclado si está listo. Si no, dice que revise internet y el lector. Nunca
  abre el panel de la primera vez por eso.

**Solo con un lector que lo sabe hacer:** el latido trae la versión del lector (`BUILD_LECTOR` pasa a v508). Con un
lector de antes, o sin Bluebird (otros gestores), el botón va directo con el teclado, sin esperar a nadie. Un pedido
de más de un minuto antes del último latido ya no se atiende (`VIGENCIA_MS`).

**El lector solo escribe ahí:** la descripción de Accesibilidad lo dice («escribe ese número en «Búsqueda de
clientes» y le da buscar; no toca nada más»). No navega por la app del banco: revisar cliente por cliente tocando se
dejó para después.

**APK nuevo en los dos equipos:** el celular pide y el Bluebird escribe.

**Interruptor:** `Gala.PAX_POR_BLUEBIRD` en false = solo el teclado Bluetooth, como en la v507.

**Cómo se comprueba:** `PaxBluebirdTest` (nueva, 5 pruebas: el pedido y la respuesta viajan igual; solo un pedido de
ahora; solo con un lector que sabe; «Búsqueda de clientes» y su caja con los textos de las fotos, que el número quedó
entero, que ya buscó; los textos); `compilar-local.py` completo. En el Bluebird: lo dice la ficha.

## 56. v509 · Los clientes actualizados, en oro (`Gala.ACTUALIZADOS`)

Angel (14-nov): «al actualizar los clientes automáticamente, no sé a cuál ya actualicé… es algo difícil identificar»;
«necesito algo más visual para identificar rápido» y «que se reinicie igualmente en su día de pago, ya que ahí es
cuando obviamente debería cambiar la cifra». Aprobó la maqueta del renglón en oro («Sí me gusta»).

**Qué es actualizado** (`Actualizado`): las cifras del cliente (requerido, sugerido, días) son de su último día de
pago o de después. La fecha es la de «Del banco» (`FichaConsulta.fechaCifras`: `fechaDato` de cargas viejas; si no,
`pagoFecha`, que escriben junto con las cifras el Bluebird, la hoja Mensaje y la carga del banco). Dura hasta su
próximo día de pago contado desde esa fecha (`SinDeuda.hasta`): ese día se apaga sola, como «Sin deuda».
- Con día de pago es la misma regla con que la hoja Mensaje deja de reponer las cifras guardadas
  (`MensajeHoja.ultimoCorteISO`).
- Sin día de pago, 7 días (la hoja Mensaje les da uno más: la marca se apaga un día antes, nunca después).
- Una fecha futura cuenta como de hoy. Un liquidado no se marca: sus cifras no se enseñan.

**Cómo se ve el renglón** (`CarteraGalaAdapter`, `GalaActualizado`, `GalaGrupo`):
- El vidrio teñido de oro (17 %) con una barra de oro de 5 dp a la izquierda, del mismo corte del vidrio (las esquinas
  del grupo se respetan).
- La joya: la palomita sobre oro (`gala_ic_actualizado`, más gruesa) en lugar de las iniciales.
- La tercera línea: «ACTUALIZADO · hasta mié 18» en una etiqueta sólida a la izquierda y lo del banco a la derecha,
  como siempre. Si no cabe junto a las cifras, «ACTUALIZADO» (medido al pintar). Con las fuentes de la app la etiqueta
  completa mide 173 dp y «$1,250 · 23 días» 83: en un teléfono de 393 dp la línea tiene 223, así que con cifras casi
  siempre sale la corta; ni la etiqueta ni las cifras se recortan.
- Lo que ya iba en la tercera línea manda sobre la etiqueta: «Sin deuda», la marca de hoy (Escrito, WhatsApp, Vista)
  y la nota de «Para volver a escribir». El renglón sigue en oro. Escrito sigue apagando lo de adentro, no el tinte ni
  la barra. La etiqueta sí gana al día del último mensaje.
- **«Sin deuda»**, igual en su turquesa: tinte (13 %), barra y palomita turquesa; su etiqueta no cambia. Ya no lleva el
  contorno de la v458: ahora el tinte va en el vidrio.
- TalkBack: «actualizado hasta el miércoles 18», aunque la etiqueta no salga.

**El contador** (`CarteraGala.pintarActualizados`, `crgListaActualizados`): arriba de la lista, a la derecha de la
cuenta («30 clientes»), «12 de 30 actualizados» en oro con la palomita. Cuenta los actualizados y los «Sin deuda»,
sin los liquidados y cada cliente una vez (`Actualizado.contar`). No sale buscando ni sin ninguno. Si no cabe sin
recortar la cuenta, «12 actualizados» o «12».

**Por qué arriba y no en la cabecera de cada grupo, como en la maqueta:** ahí no cabe. La cabecera ya dice «30
clientes · 4 de 30 escritos» y no puede crecer de alto (CLAUDE.md §12). Medido con las fuentes de la app, en 393 dp hay
334 dp, y título, cuenta y contador piden unos 400. Además, en una zona los grupos son VENCIDOS y LOS DEMÁS: el número
que sirve es el de toda la zona, y es el que sale arriba.

**Interruptor:** `Gala.ACTUALIZADOS` en false = como en la v508: las iniciales de siempre, sin oro ni contador, y «Sin
deuda» con su contorno.

**Cómo se comprueba:** `ActualizadoTest` (nueva, 6 pruebas): hasta su día de pago, también cruzando el mes; sin día de
pago, 7 días; la fecha de las cifras, futura y rota; la misma regla que la hoja Mensaje, día por día con los siete días
de pago; el contador y su cuenta; los días de «Sin deuda». `SinDeudaTest` y `FichaConsultaTest` en verde, y
`compilar-local.py` completo.

## 57. v523 · El lector de WhatsApp, paso 1 (`Gala.LECTOR_WHATSAPP`)

Angel (15-nov) reabrió lo que §12 tenía descartado: que la app sepa lo que contestó cada cliente, con un lector de
pantalla como el de la Bluebird. Preguntó si distinguiría bien quién es él y quién el cliente, y cuánto guardaría.
Especificación aprobada («Si»):

- **El servicio** `LectorWhatsApp` (lector), aparte de `LectorBanco`: «Conv·AU · WhatsApp» en Ajustes → Accesibilidad
  del celular. Solo `com.whatsapp` y `com.whatsapp.w4b` (`lector_whatsapp.xml`). Solo lee: sin acciones ni gestos.
- **Cuándo lee:** solo si la app acaba de abrir el chat de un cliente. `GalaWhatsApp.abrirEn(…, clave)` deja anotado
  en `LectorWhatsAppEstado` el cliente, su nombre (de la cartera nativa) y su número por 10 minutos: el botón verde
  de los renglones (Clientes, Hoy, la ruta) y «Enviar» de la hoja Mensaje (a un cliente, nunca a una referencia).
  El Centro de envío y el WhatsApp que se abre desde el HTML no lo arman (no traen la clave del cliente).
- **De quién es el chat:** el título de WhatsApp contra el nombre de la agenda («Nombre (Conv·AU)», v520), el nombre
  solo, el nombre cortado con «…» (6 letras o más) o el número. Si no cuadra, solo se guarda que no cuadró y el
  título, sin mensajes ni pantalla.
- **Quién escribió** (`ConversacionWhatsApp.leer`): la burbuja (texto, hora y palomitas) más pegada a la derecha y
  con estado (enviado, entregado, leído) es tuya; a la izquierda y sin estado, del cliente; si no coinciden, se
  descarta con su razón. La hora de cada burbuja; el día por la etiqueta de encima (HOY, AYER, el día de la semana,
  la fecha); sin etiqueta, «fecha no segura». Editados («Editado»), borrados, audios, fotos y demás como marca;
  el aviso de cifrado y lo que va de lado a lado, fuera; la caja de escribir no cuenta; 300 caracteres por mensaje.
- **Paso 1 (esta versión): solo enseña.** Lo leído se queda en la memoria del teléfono; la ficha lo pinta en «Lo que
  leyó en WhatsApp (prueba)» (`FichaWhatsAppGala`, debajo de lo del Bluebird) con «Tú»/«Cliente», día y hora, y lo
  descartado; «Copiar lo leído» lo copia con la pantalla tal cual (id, texto, descripción y caja de cada nodo) para
  revisar con el WhatsApp real de Angel cómo lo ve el lector. Sin lectura de ese cliente, la tarjeta no se ve.
- **Paso 2 (siguiente):** guardar en `conversaciones/<cliente>` (aparte de la cartera), los dos lados, hasta 100
  mensajes o 90 días, sin duplicar (empatar la secuencia), y dárselo a la IA (los últimos 15 a 20, aislados, con
  los hechos de JS: si contestó y desde cuándo).

**Interruptor:** `Gala.LECTOR_WHATSAPP` en false = el lector no hace nada aunque esté prendido y la ficha queda como
en la v522.

**Cómo se comprueba:** `ConversacionWhatsAppTest` (nueva, 12 pruebas): las horas, los días de las etiquetas, quién
escribió con su día y hora, el descarte cuando las dos señales no coinciden, un mensaje largo de cada lado, la fecha
que no se inventa, editado, borrado, audio, el aviso de cifrado y lo que no tiene hora, el recorte y la caja de
escribir, si el chat es del cliente, los 10 minutos, que de otro chat no se guarda nada y los renglones de la ficha.
`compilar-local.py` completo y el paso del CI «Declarar el lector de WhatsApp en el manifest».


## 58. v524 · El lector de WhatsApp, paso 2: se guarda y lo usa la IA (`Gala.LECTOR_WHATSAPP`)

Angel probó el paso 1 con un chat real (cuatro mensajes, bien distinguidos; descartó el aviso de cifrado y un mensaje
cortado abajo) y aprobó el paso 2.

- **Ajustes del paso 1:** el aviso con id `info` cuenta como aviso de WhatsApp; el mensaje cortado por la caja de
  escribir se descarta como «cortado abajo: falta su hora»; el texto recortado a 300 lleva «…».
- **Guardar** (`ConversacionesNube`, `ConversacionGuardada`): `conversaciones/<cliente>` = `{v, ms, m: [{c, t, h, f, e,
  b, tp}]}`, aparte de `clientes` (la cartera no lo baja), con su regla en Firebase (REGLAS-FIREBASE.txt). Lo que lee
  el lector se empata como secuencia con lo guardado: lo de siempre (abre el chat y ve lo último), lo de más arriba
  (subió en el chat), y sin empate por fecha o al final lo que no esté. Dos «Ok» del mismo minuto siguen siendo dos;
  un editado cambia su texto, un borrado se marca, una fecha que faltaba se completa. Hasta 100 mensajes y nada con
  fecha de hace más de 90 días. Sin nada nuevo no se escribe. Solo se escribe sobre una lectura buena de Firebase: si
  no se pudo leer (sin señal, sin la regla), lo nuevo queda en el teléfono y no se pisa lo de allá.
- **La IA** (`MensajeNativo.conConversacion`, `conversacionDe` y `suRespuesta` en prompt-maestro.mjs): el cobro a un
  cliente lleva `crudo.conversacion` con los últimos 20 (espera a Firebase hasta 2.5 s; con caché, al instante). El
  prompt maestro, solo si viene: la sección LA CONVERSACIÓN (responder a lo último que dijo, partir de lo que dijo que
  paga, no repetirle tu último si no contestó, no copiarle sus palabras ni decir que revisaste su chat, la fecha no
  segura); en los DATOS, «Su respuesta» (contestó o no tu último mensaje y cuándo: lo calcula JS) y la CONVERSACIÓN
  aislada como contenido no confiable. TU MENSAJE ANTERIOR es el último que de verdad enviaste, y los tres últimos
  cuentan para «ya se lo dijiste igual». En el diagnóstico, «Conversación: N mensajes · …».
- **«Negociar»** (`MensajeNativo.llenarNegociar`): con la caja vacía, lo que el cliente escribió después de tu último
  mensaje (`ConversacionGuardada.loQueContesto`); lo que ya escribió el gestor no se toca.
- **La ficha** (`FichaWhatsAppGala`): «Conversación en WhatsApp» con lo guardado (los últimos 20), el problema si no se
  pudo leer o guardar, y la última lectura; «Copiar lo leído» (si la última fue de su chat) y «Borrar lo guardado»
  (dos toques). Sin nada guardado ni leído de ese cliente, la tarjeta no sale (un problema solo no la saca: los
  gestores que no usan el lector la verían en todas las fichas).

**Interruptor:** `Gala.LECTOR_WHATSAPP` en false = ni lee, ni guarda, ni manda la conversación; la ficha, la hoja y el
prompt quedan como en la v522.

**Cómo se comprueba:** `ConversacionGuardadaTest` (nueva, 14 pruebas): la primera vez, abrir otra vez sin duplicar ni
escribir, lo nuevo al final, dos «Ok» del mismo minuto, editado y borrado, la fecha que se completa, lo de más arriba,
sin empate por fecha, 100 y 90 días, Firebase de ida y vuelta (lista o mapa de índices, lo roto se salta), los 20 para
la IA, lo que va a «Negociar», el recorte con «…» y la tarjeta de la ficha. `ConversacionWhatsAppTest` en verde.
`herramientas/prompt-maestro.mjs` (137): la conversación limpia, SU RESPUESTA, la sección y la CONVERSACIÓN aislada solo
con ella, TU MENSAJE ANTERIOR real y que el prompt con conversación no escriba frases que caza la revisión.
`compilar-local.py` completo.

## 59. v534 · «Mandar a la PAX» a la primera (`Gala.PAX_RECONECTAR`)

Angel (3-dic), con la foto de la ficha: «a veces sale esto ["El Bluebird no contestó. Revisa que tenga internet y el
lector prendido en Accesibilidad."] y no manda los datos, cuando la PAX está conectada a internet; debo mandar o
volver a presionar para que funcione». En la misma foto: «Lo último que vio el Bluebird (19:22)» a las 20:02.

**Por qué pasaba:** el pedido viaja por Firebase (§55) y el SDK nativo reconecta solo, pero a su turno: 1 s tras la
primera falla y 1.3 veces más cada vez, hasta 30 s, con un azar de 0.7 (`RetryHelper` de firebase-database 22.0.1, el
del BOM 34.9.0; se leyó del propio SDK). No vigila la red. Un equipo dormido —el Bluebird con la pantalla apagada entre
cliente y cliente, el celular en la bolsa— acumula fallas, y al despertar el siguiente intento podía tardar entre 9 y
30 s. El celular se rendía a los 8 y quitaba el pedido; para la segunda vez la conexión ya estaba arriba.

**Cómo va ahora** (`FirebaseNativeBridge.reconectar`, `PaxBluebird`, `FichaPaxGala`, `LectorBanco`):
- **Reconectar ya:** `goOffline()` + `goOnline()` cierra la conexión (también una colgada) y deja el reintento en
  cero (`PersistentConnectionImpl.interrupt` llama a `signalSuccess`): reconecta en el acto. Lo escrito sigue en la
  cola del disco y las escuchas se quedan. Nunca dos en menos de 10 s: no corta un intento recién empezado, y entre una y
  otra el SDK reintenta solo y seguido (su espera quedó en cero).
- **En el Bluebird,** al prenderse la pantalla o desbloquearse (`SCREEN_ON`, `USER_PRESENT`): si Firebase está
  desconectado, se reconecta ya; manda el latido y, si a los `CONFIRMAR_MS` (4 s) Firebase no lo confirmó diciendo
  estar conectado, esa conexión se quedó colgada y se reconecta. Con la pantalla en uso, un aviso de pantalla revisa la
  conexión cada 10 s como mucho (se fue la red y volvió). De paso, el latido al despertar hace que la ficha vea la hora
  real del Bluebird en «Lo último que vio».
- **En el celular,** al tocar: desconectado, se reconecta ya y el pedido sale al conectar. A los 4 s sin confirmación
  y «conectado», se reconecta. A los 8 s, con el teclado Bluetooth listo, va con él como antes; sin él, el pedido se
  queda y la ficha dice «Sigo esperando…» (si el número ya salió del celular y la hora del último aviso del Bluebird).
  A los `ESPERA_TOTAL_MS` (30 s, menos que la vigencia de un minuto) se rinde y dice dónde se quedó: «El número no
  salió de tu celular…: revisa tu señal» o «El número salió, pero el Bluebird no lo tomó… (lo último que supe de él:
  19:22)». Si Firebase rechaza el pedido, se dice en el acto con su motivo.

**APK nuevo en los dos equipos:** `BUILD_LECTOR` pasa a v534 y la ficha avisa si el Bluebird sigue con la anterior.
Solo con el celular nuevo ya mejora (reconecta su lado y espera más); el Bluebird nuevo reconecta el suyo al despertar.

**«Pegar en la PAX»** (v533) gana la mitad del Bluebird sin cambiar nada; su espera en el celular sigue en 8 s.

**Interruptor:** `Gala.PAX_RECONECTAR` en false = como en la v533: nadie reconecta, a los 8 s se rinde y el pedido se
quita.

**Cómo se comprueba:** `PaxBluebirdTest` (3 pruebas nuevas, 8 en total): cuándo reconectar (al empezar, solo
desconectado; sin confirmar, solo si dice estar conectado), qué hacer a los 8 s (teclado, seguir o rendirse con el
interruptor apagado), los tiempos en orden y por debajo de la vigencia, y los textos de la espera con la hora del
Bluebird. `compilar-local.py` completo. En los equipos: tocar «Mandar a la PAX» con el Bluebird recién despertado.

**Y el plan gris** (Angel, 3-dic, con fotos): el mismo «Regularizacion Especial» a veces sale con el encabezado gris,
y la ficha decía «plan sin nombre». El lector no ve el color: lee el texto. El gris dice «Plan para diferir el atraso en
pagos» en lugar de «El mejor plan para (cliente)», y el nombre se buscaba solo debajo de este. `LecturaPax` reconoce
los dos encabezados (`esEncabezadoDelPlan`). Para quién es, solo del verde, así que el gris no da el aviso de otro
cliente. La clave del gris lleva lo que dice su encabezado (`plan_regularizacion_especial_diferir_el_atras`) para no
pisar a un verde con el mismo nombre. `LecturaPaxTest.leeElPlanDeEncabezadoGris`, con las cifras de la foto.

## 60. v535 · La app se actualiza sola (`Gala.ACTUALIZAR`)

Angel (4-dic): «que la misma aplicación se actualice cuando haya una nueva versión sin tener que estar descargando y
descargando el APK»; «hazlo, pero sin que la app mande notificación».

- **El CI** le pone a cada APK su número: `versionCode` = la corrida (la misma del tag `vN` del release) y
  `versionName` = la versión de la app (la de `CACHE` en `www/sw.js`). Hasta la v534 todos salían con versionCode 1.
  El release lleva «Versión de la app: v535». Declara `REQUEST_INSTALL_PACKAGES` y
  `UPDATE_PACKAGES_WITHOUT_USER_ACTION` (paso «Declarar el permiso de instalar la versión nueva»).
- **El servidor:** la función `app-version` de Firebase (`firebase/funciones/actualizacion.mjs`, solo de Firebase).
  Verifica el token de la sesión del gestor contra su proyecto (la lista es la de `FirebaseNativeBridge.CONFIGS`),
  lee el último release del repo privado con `CONVAU_GITHUB_LECTURA` (token de GitHub de solo lectura, en los
  secretos del repo; nunca en el APK) y contesta el build, la versión, el tamaño, la huella SHA-256 del `.sha256.txt`
  y el enlace firmado del APK, que vence en minutos. La descarga sale directo de GitHub.
- **La app** (`ActualizarApp`, gala; lo que se decide en `Actualizacion`, nucleo): al abrir Hoy y al volver (como
  mucho cada 30 min; 5 min tras un fallo) pregunta. Si hay una más nueva, la baja a `filesDir/actualizacion`
  calculando la huella. Hoy enseña un renglón: «Versión nueva v535 · bajando 45%» y luego «Versión nueva v535 lista ·
  Actualizar». Al tocarlo: si Android todavía no deja instalar a Convenios, abre «Permitir de esta fuente» y al
  volver sigue sola. Si ya deja, escribe el APK en una sesión de `PackageInstaller` (comprobando la huella otra vez)
  y Android lo pone encima. La primera vez Android pregunta; en Android 12 o más puede dejar de preguntar.
  **Ninguna notificación:** solo el renglón de Hoy. Los fallos de la descarga o de la instalación salen en el renglón
  con su dato («No se pudo bajar v535 (HTTP 403) · Tocar para reintentar»). Los de la revisión no estorban en Hoy:
  van al diagnóstico (Ajustes → Permisos, «Actualización de la app»).
- **El Bluebird:** el renglón sale al abrir Convenios ahí. Cuando el lector del Bluebird es de otra versión y ya es
  de la v535 o posterior, la ficha dice «abre Convenios en el Bluebird y toca «Actualizar» en Hoy».

**Una vez a mano:** la v535 se instala con el APK, en el celular y en el Bluebird. De ahí en adelante, con el renglón.

**Interruptor:** `Gala.ACTUALIZAR` en false = como en la v534: no pregunta ni baja nada y Hoy no enseña el renglón.

**Cómo se comprueba:** `ActualizacionTest` (7 pruebas): leer la respuesta y sus errores, nueva solo si el APK es mayor,
cuándo volver a preguntar, el renglón en cada estado, lo que dice el instalador (cancelar no es fallo) y la huella.
`herramientas/actualizacion.mjs` (CI, con prueba negativa): la función con un GitHub y una sesión de mentiras (sin
sesión, proyecto ajeno, sin llave, token vencido, release sin APK o sin huella, todo bien; la llave nunca sale de
api.github.com ni va en la respuesta), las listas de proyectos iguales a las de Kotlin e `index.html`, la marca del
release y el nombre de la función en Kotlin. `compilar-local.py` completo. Lo que solo se ve en los equipos: pasar
de la v535 a la siguiente.

## 61. v536 · Lo del Bluebird se guarda y se ve en la ficha, y la app más ágil (`Gala.TARJETA_DEL_BANCO`, `Gala.GUARDAR_EN_FONDO`, `Gala.PEGAR_RECONECTAR`, `Gala.CARTERA_EN_FONDO`, `ArranqueNativo.VOLVER_DONDE_IBA`)

Angel (4-dic): «por ahora no quiero cosas nuevas, pero me gustaría saber sugerencias tuyas de cómo hacer aún más ágil
lo que ya hace la app»; «No quiero nada del generador de mensajes… Dame cosas diferentes»; «Haz todos esos arreglos y
otra cosa que ocupo». Lo que ocupa, con la foto de la caja «DEL BLUEBIRD · 20:42»: no sabe si lo leído se guarda,
porque ningún apartado de la ficha lo enseña (la campaña, por ejemplo), y otro apartado la saturaría.

- **La tarjeta «Del banco», una sola** (`TarjetaBanco`, nucleo; `FichaLecturaGala`). La caja del Bluebird, debajo de
  la tarjeta del número, se queda también fuera de la lectura con lo guardado:
  - el rótulo «Del banco · 4 dic · hoy»;
  - las cifras en columnas;
  - las demás que leyó el Bluebird;
  - la campaña con su fecha;
  - la nota, el último abono y el aviso ámbar (cifras viejas o campaña de una semana).

  El «Del banco» de `FichaConsultaVista` ya no sale (`bancoArriba`): una tarjeta en lugar de dos. Durante la lectura,
  la caja es la de siempre más el último abono. La lectura guarda también `cifrasPax` y `campanaPax` en el cliente
  (`LecturaPax.aGuardar` con `extras`). No viajan al servidor de mensajes (`FichaConsulta.SOLO_EN_EL_TELEFONO`).
  `cifrasPax` solo se enseña si su fecha y su requerido son los de las cifras de ahora.
- **Guardar sin la ficha a la vista** (`GuardarLectura`, lector). Al tocar «Leer de la PAX» o «Mandar a la PAX», el
  celular escucha esa sesión y guarda lo de sus primeros `LecturaPax.FONDO_MS` (5 min) que cuadra
  (`juntarEnFondo`: se corta en la primera cifra compartida distinta de la ya vista). Lo detienen:
  - abrir la ficha de otro cliente;
  - una sesión de otro cliente;
  - una hora.

  La ficha y el fondo comparten la marca (`MarcaGuardado`): cada pantalla se escribe una vez y lo que el gestor
  corrige a mano se queda.
- **«Pegar en la PAX» a la primera** (`PegarPax`, `PegarPaxActivity`), con la receta de §59:
  - reconectar al tocar si está desconectado, y a los 4 s sin confirmación;
  - a los 8 s, «Sigo esperando…» hasta los 30 s;
  - al final, dónde se quedó el texto.
- **Volver donde ibas** (`ArranqueNativo`). Si Android mató la app en segundo plano, la app relanzada se salta la intro.
  Si la pantalla restaurada traía la ficha de un cliente (`ClienteSheet` la anota al autocerrarse), la vuelve a abrir
  sobre Hoy.
- **La cartera fuera del hilo de la pantalla** (`FirebaseNativeBridge`). Un hilo propio arma `clientesHoy` y
  `clientesCrudos` de la foto más nueva. La entrega y los repintados siguen en el hilo principal. Huellas y resumen
  del espejo se calculan al pedirlos. La medición sale en Ajustes → Permisos («Lectura de clientes»).

**El Bluebird no necesita la v536:** `BUILD_LECTOR` sigue en v534.

**Interruptores:** cada uno en false deja su parte como en la v535 (ver `CAMBIOS-v536.md`).

**Cómo se comprueba:**
- `TarjetaBancoTest` (5 pruebas nuevas);
- `LecturaPaxTest` (`loDemasTambienSeGuarda`, `enFondoSoloLoDeEseCliente`);
- `PegarPaxTest` (`laEsperaLargaYCuandoRendirse`, `losAvisosDeLaEspera`);
- `compilar-local.py` completo.

En los equipos:
- leer con la ficha cerrada;
- volver tras un cierre de Android («Sin procesos en segundo plano» en Opciones de desarrollador);
- el número de «Lectura de clientes».

## 62. v537 · El APK de versión final, la batería sin restricciones y menos trabajo en la pantalla (`VERSION_FINAL`, `Gala.PEDIR_BATERIA`, `Gala.CAMBIOS_EN_FONDO`)

Angel (4-dic), después de la v536: «¿Qué más recomendaciones puedes darme para agilizar lo que ya hace la aplicación?».
De las tres recomendaciones: «Hazlas todas de una vez».

- **El APK de versión final** (`build-apk.yml`, paso «Versión final del APK (v537)», interruptor `VERSION_FINAL`).
  Hasta la v536 el CI publicaba el APK de depuración (`assembleDebug`), y a una app de depuración Android no le aplica
  sus optimizaciones: ART ignora su código compilado y todo corre por el intérprete y el JIT de depuración. Ahora sale
  de `assembleRelease`:
  - la misma app, firmada con la misma llave (`keystore/debug.keystore`): se instala encima y la actualización
    automática (§60) sigue igual;
  - sin R8 (no se recorta ni se renombra código) y sin lintVital;
  - las pruebas corren en `testReleaseUnitTest`: Kotlin se compila una sola vez;
  - «Verificar integridad del APK» detiene la publicación si la firma no es la del keystore o si salió de depuración.
- **La batería sin restricciones** (`BateriaApp`, nucleo; `GalaBateria`, gala). Con restricciones de batería, Android
  puede cerrar la app en segundo plano y al volver arranca de cero (§61 la regresa a la ficha, pero ese arranque
  tarda):
  - la app la pide UNA vez, sola, al abrir Hoy (`HoyPantallaGala.alReanudar`, a los 1.5 s), con el diálogo de Android;
  - en Ajustes, debajo de Permisos, la fila «Batería sin restricciones» dice cómo está y, si sigue restringida, trae
    «Quitar restricción» (el diálogo; si no, la lista de optimización; si no, la ficha de la app). En Xiaomi, además,
    el consejo del candado en Recientes;
  - el permiso lo declara el paso «Declarar el permiso de batería en el manifest».
- **Menos trabajo en la pantalla con cada cambio de la cartera** (`Gala.CAMBIOS_EN_FONDO`). Lo que §61 dejó en el hilo
  principal y todavía calculaba:
  - los avisos de las 8:00 y las 20:00 (`AvisosNativos`) recorrían la cartera entera en la entrega: ahora se deciden
    en su hilo, una vez aunque lleguen varias lecturas;
  - Clientes abierto leía su JSON de grupos en el hilo que dibuja: ahora lo lee el hilo de su repintado y al principal
    solo llega lo leído (`CarteraSheet.aplicarLeido`);
  - Hoy, los compromisos, los pendientes, la agenda y el Centro de envío ya calculaban en su hilo;
  - en Ajustes → Permisos, debajo de «Lectura de clientes»: «Avisos con cada lectura» y «Clientes con cada cambio».

**El Bluebird** no necesita la v537 (`BUILD_LECTOR` sigue en v534). Si se instala ahí, también corre la versión final
y, si se abre Hoy, pide la batería una vez, como en el celular.

**Interruptores:** cada uno en false deja su parte como en la v536 (ver `CAMBIOS-v537.md`).

**Cómo se comprueba:**
- `BateriaAppTest` (4 pruebas nuevas);
- `compilar-local.py` completo: las pruebas sobre la versión final, `aapt2` sin `application-debuggable` y la misma
  huella de firma que la v536 (`apksigner`).

En los equipos:
- que la app se sienta más rápida, sobre todo al abrir y después de la primera noche cargando;
- el diálogo de la batería al abrir Hoy, una vez, y la fila de Ajustes;
- las tres líneas de Ajustes → Permisos.

## 63. v538 · El Bluebird graba la app del banco (`Gala.GRABAR_PAX`)

Angel (4-dic): «que analice en qué ventana estoy, qué información hay… todo lo que hago en la aplicación del banco para
que así en un futuro puedas sugerir mejores ideas», y también los datos de los clientes: «es como los archivos que te
mando… lo ideal es que analice a detalle lo más posible para que sepas qué hay, cómo se usa y dónde está». Lo acordado:
grabar todo de la app del banco, salvo contraseñas y NIP (y de una tarjeta, todo menos los últimos 4), en un nodo aparte,
30 días, con «Compartir» en Ajustes para mandarlo.

- **Qué graba el lector** (`LectorBanco`, `GrabadoraBluebird`; lo decide `GrabadoraPax`, nucleo). Solo de la app del
  banco (la que reconoció por su barra de pasos, recordada en `GalaEstado.paxPaquete`):
  - cada pantalla, cada vez que cambia: todos sus nodos (hasta 3,000) con su clase, su id, su texto, su descripción, su
    pista, su caja y cómo se comportan. La forma de la pantalla (su esqueleto) va una vez al día; cada pantalla lleva
    sus textos, lo que cambia (marcado, elegido, foco, desactivado) y las cajas que se movieron. Igual a la anterior, no
    se graba;
  - las ventanas que se abren, con su nombre de Android;
  - lo que hace el gestor, con la hora: toques (y largos), lo que escribe, lo que elige y lo que desliza (uno por
    segundo de cada lista). Son avisos que el lector pide al prenderse y que van solo a la grabadora: lo de leer
    (`textos`, el reconocimiento, «Mandar a la PAX», «Pegar en la PAX») no cambia;
  - la versión de la app del banco (paso «Declarar la app del banco para leer su versión (v538)»; si Android no la deja
    ver, «sin dato»).
- **Lo que no se graba:** lo escrito en una caja de contraseña (su texto ni sale de `LectorBanco`) y, en una pantalla con
  contraseña o con un teclado de NIP (los diez dígitos para tocar, en tres columnas o en una fila), lo tecleado (va como
  #) y el detalle de cada toque, también del que llega antes de que se lea la pantalla del teclado: lo que hace el gestor
  espera a la pantalla siguiente para saberlo. De un número de tarjeta (13 a 19 dígitos, de 2 a 6 al inicio, Luhn, en un
  bloque o en grupos de 4 o 4-6-5), solo los últimos 4. El número de cliente y la CLABE no son tarjeta.
- **Dónde va:** `registroPax`, con su propia regla en Firebase (no dentro de `lecturaPax`: el celular la baja entera).
  Los renglones (JSON) se juntan en partes de unos 200,000 caracteres o de un minuto, comprimidas con gzip en Base64, en un
  solo update con la cuenta del día. Topes del día: 10,000 pantallas o 15 MB comprimidos. El Bluebird borra lo de más de
  30 días una vez al día. Nunca va al servidor de mensajes.
- **En el celular:** Ajustes, debajo de Permisos, «Lo que grabó el Bluebird» (`GrabadoPaxNube`): días, pantallas, megas y
  lo último, o qué falta (la regla, actualizar el Bluebird, que todavía no llega nada). «Compartir» junta las partes en
  .txt de hasta 20 millones de caracteres y abre el menú de Android. Solo sale con un Bluebird con el lector.
- **Para leerlo:** `herramientas/registro-pax.py` abre los .txt: los renglones, las pantallas armadas con su esqueleto y
  lo que hizo el gestor entre una y otra, y un resumen. Lo que sale trae datos de clientes: no va al repo (CLAUDE.md §10).

**El Bluebird sí necesita la v538** (`BUILD_LECTOR` pasa a v538; hasta entonces la ficha y la fila piden actualizarlo).

**Interruptor:** `Gala.GRABAR_PAX` en false deja todo como en la v537.

**Cómo se comprueba:**
- `GrabadoraPaxTest` (22 pruebas nuevas);
- de punta a punta: lo que escribe el Kotlin real lo abre `registro-pax.py`, con acentos y Ñ;
- `compilar-local.py` completo y `aapt2` con la consulta de la app del banco en el manifest.

En los equipos: la regla en Firebase, el Bluebird actualizado, unas pantallas de la app del banco y la fila de Ajustes
del celular con «Compartir».

## 64. v539 · El Bluebird graba desde la primera pantalla

Angel (4-dic, con la v538 recién instalada en el Bluebird): «han pasado varios minutos y no ha registrado nada».

- **Por qué:** en la v538 la grabadora solo grababa la app que el lector ya había reconocido. El lector la reconoce en una
  pantalla de pago de un cliente (Pago sugerido, Pago requerido, Explica el atraso, Plan de campaña o «no tiene planes de
  pago», con la barra de pasos). Recién instalada no había ninguna recordada (`GalaEstado.paxPaquete` vacío), así que no
  grababa nada hasta que se abría una de esas pantallas, aunque se usara la app del banco.
- **Qué cambia:** la grabadora ya sabe cuál es la app del banco (`GrabadoraPax.PAQUETE_BANCO`, la misma del paso del
  `<queries>` del CI) y la graba desde su primera pantalla (`GrabadoraPax.paqueteInicial`: la recordada o, si ninguna,
  esa). Si el banco cambiara de app, el lector la reconoce en su primera pantalla de pago y se graba esa, como antes.
- **El primer latido:** `GrabadoraBluebird.estado` arranca con la grabación en cero, así que el latido de prender el
  lector ya lleva `gr`. Sin eso, hasta el latido siguiente la fila del celular decía que esa versión no graba.
- `BUILD_LECTOR` a v539: el Bluebird necesita esta versión.

**Interruptor:** el mismo `Gala.GRABAR_PAX`. **Cómo se comprueba:** `GrabadoraPaxTest` (23 pruebas; la nueva: sin app
recordada se graba la del banco desde la primera pantalla y la fila de recién prendido dice «listo para grabar») y
`compilar-local.py` completo.

## 65. v540 · «Compartir» con copia en Descargas y la versión nueva al abrir la app (`Gala.COPIA_DESCARGAS`, `Gala.REVISAR_AL_ABRIR`)

Angel (4-dic), con la fila «Lo que grabó el Bluebird» ya con su botón: MT Manager ofrecía «localizar su ubicación» y no
hacía nada, WhatsApp se abría y se quedaba cargando, y «Compartir con Claude» daba error. Y después: «añade la revisión
de las actualizaciones, que revise cada que reinicio la app».

- **El tipo del archivo:** el menú de compartir anunciaba el archivo como `text/plain` en el intent y como
  `text/uri-list` en el ClipData (`ClipData.newRawUri`). El ClipData ahora lleva el mismo `text/plain`. No se sabe si eso
  era lo que trababa a WhatsApp y a Claude: por eso va también la copia.
- **La copia en Descargas › Convenios** (`Gala.COPIA_DESCARGAS`): los .txt se copian con MediaStore (Android 10 en
  adelante, sin permiso; antes se borra la copia anterior, y Android solo deja borrar las de la app) y el menú comparte
  esa copia. Así una app que no abre el archivo desde el menú lo adjunta desde la carpeta, y un explorador como MT
  Manager encuentra dónde quedó (con la Uri de la caché no podía: la caché de la app es privada). Si con la copia el menú
  no abre, va la de la caché. Un aviso flotante sobre el menú dice «Quedó una copia en Descargas › Convenios
  (N archivos).» o por qué no quedó (en qué paso y el dato).
- **La versión nueva al abrir la app** (`Gala.REVISAR_AL_ABRIR`): Hoy preguntaba como mucho cada 30 min con un reloj en
  memoria. En el Bluebird el lector del banco mantiene vivo el proceso: cerrar la app y abrirla no lo ponía en cero, y la
  versión nueva tardaba hasta media hora en salir. Ahora, al nacer una MainActivity (abrir la app otra vez; la recreada
  por configuración no cuenta), `ArranqueNativo.alCrearMain` avisa a `ActualizarApp.alAbrirLaApp` y la siguiente revisión
  de Hoy no espera (`Actualizacion.tocaRevisar` con `abrioLaApp`). Nunca a media descarga ni instalación. Al volver del
  fondo sigue el tope de 30 min.
- `BUILD_LECTOR` se queda en v539: el lector no cambia.

**Cómo se comprueba:** `GrabadoraPaxTest` (24 pruebas; la nueva: el aviso de la copia, que el nombre y el tipo casen, la
carpeta y el prefijo con que se borra la anterior), `ActualizacionTest` (la nueva: al abrir la app otra vez pregunta
aunque falten minutos, también tras un fallo, y nunca a media descarga o instalación) y `compilar-local.py` completo.

## 66. v541 · El celular graba los chats con tus clientes (`Gala.GRABAR_WHATSAPP`)

Angel (4-dic): «quiero que hagas un lector como el que se implementó para analizar la aplicación del banco pero ahora
también WhatsApp, no toda la aplicación de WhatsApp, sino las conversaciones con los clientes, se puede activar cuando
presione el icono de WhatsApp del cliente». Hoy sus mensajes los escribe con ChatGPT, no con el generador de la app: esto
es para analizar lo que manda y cómo contestan los clientes, y mejorar el generador. Y: «la grabadora debe detectar el
WhatsApp normal y el WhatsApp Business ya que uso los dos».

- **Qué graba** (`LectorWhatsApp`, `GrabadoraWhatsAppCelular`; lo decide `GrabadoraPax` con `GrabadoraWhatsApp`, nucleo):
  lo mismo que el Bluebird de la app del banco —cada pantalla con todos sus nodos (hasta 3,000), las ventanas y lo que hace
  el gestor: toques, lo que escribe o pega, lo que elige y lo que desliza—, pero solo del chat del cliente: el que la app
  abrió con su botón de WhatsApp (`LectorWhatsAppEstado`, 10 min), en WhatsApp o en Business
  (`ConversacionWhatsApp.PAQUETES`), y solo mientras el título es el de ese cliente (la misma revisión de lo que se lee,
  `visto.coincide`). Nada de otro chat, la lista de chats, los estados ni una referencia. Solo lee.
- **La puerta** (`GrabadoraWhatsApp.Puerta`): lo que hace el gestor llega antes de saber en qué pantalla quedó; espera a la
  pantalla siguiente, con el número de su ventana de Android. Si esa pantalla es el chat del cliente, sale lo de esa misma
  ventana; si no (otro chat, un menú, otra app, pasaron los 10 min), se olvida. Lo escrito seguido en la misma caja queda en
  lo último. Cada vez que empieza a grabarse un chat (otro cliente, otra ventana o volvió después de salir) va antes un
  renglón «c»: la app, su clave en Conv·AU, su nombre y el título del chat.
- **Lo que se lee no cambia:** el mismo recorrido de la pantalla junta además los nodos para la grabadora (en cuanto deja de
  leerse, ya no vuelve a leerse nada; la grabadora sigue bajando), y los avisos de toques, texto y elegir que el lector pide
  al prenderse solo van a la grabadora.
- **Dónde va:** en el celular, no en Firebase (lo graba y lo comparte el mismo teléfono): `filesDir/registro-whatsapp/`, por
  día las partes (el mismo formato que `registroPax`: renglones JSON en partes de unos 200,000 caracteres o un minuto, gzip
  en Base64) y su cuenta; `info.json` con la versión de Conv·AU y la de cada WhatsApp (paso «Declarar WhatsApp para leer su
  versión (v541)»). Los mismos topes del día que el banco. 30 días. Nunca va al servidor de mensajes ni al repo.
- **En Ajustes:** «Chats grabados de WhatsApp» (`GrabadoWhatsApp`), debajo de Permisos: días, chats, pantallas, tamaño y lo
  último; «Listo para grabar» si no hay nada todavía; si Android apagó «Conv·AU · WhatsApp», lo dice (también al volver de
  Accesibilidad). Solo sale si el lector se prendió alguna vez en ese teléfono (`GalaEstado.lectorWhatsAppUsado`).
  «Compartir» saca primero lo que la grabadora tenga juntado y luego hace lo mismo que el del Bluebird (`GrabadoPaxNube`,
  ahora con el prefijo, el asunto y el título de cada uno): .txt `registro-whatsapp-*`, su copia en Descargas › Convenios
  (reemplaza solo la anterior de los chats) y el menú de Android.
- **Para leerlo:** `herramientas/registro-pax.py` abre también estos archivos: el renglón «c» en `pantallas.txt` y cuántas
  veces se grabó cada chat en `resumen.txt` (carpeta `registro-whatsapp/` por omisión).
- `BUILD_LECTOR` se queda en v539: el Bluebird no cambia.

**Interruptor:** `Gala.GRABAR_WHATSAPP` en false deja el lector de WhatsApp como en la v540 (solo lee) y Ajustes sin la fila.

**Cómo se comprueba:** `GrabadoraWhatsAppTest` (11 pruebas nuevas: solo el chat del cliente, lo de otra ventana, otro
cliente u otra ventana empieza otro chat, lo escrito seguido, el tope de los avisos, los dos WhatsApp, el renglón «c», la
cuenta del día, la fila, ningún texto vacío y el encabezado; el del banco sale igual), de punta a punta con
`registro-pax.py` y `compilar-local.py` completo con los dos paquetes en el `<queries>` del manifest.

## 67. Revisar campañas de corrido · especificación aprobada (`Gala.LISTA_CAMPANAS`, `Gala.REVISAR_CAMPANAS`, `Gala.CAMPANAS_TODOS`, `Gala.CAMPANA_EN_LISTA`)

Angel (4-dic): «voy checando de uno por uno si tienen campañas que sean beneficiosas y así puedo conseguir un abono y
les mando mensaje». Lo hace a mano en la PAX: 7 toques y unos 12 s hasta la oferta, 4 o 5 «atrás» para volver, de 1.5 a
2 min por cliente (la grabación del 4-dic: `herramientas/app-del-banco.md`, «Una mañana de trabajo»). Pidió «Hazlo
automático» y aprobó el criterio («si me parece bien ese criterio»). Es lo que §55 dejó para después: «revisar cliente
por cliente tocando». Esto es la especificación (CLAUDE.md §3).

**Especificación aprobada** (Angel, 4-dic: «Si al terminar haz merge»). **El paso 1 salió en la v542**
(`CAMBIOS-v542.md`). Lo que se agregó al hacerlo, para que ningún renglón quede sin decir nada (CLAUDE.md §8):
- en «Con campaña», tres textos para casos que aquí no se nombraban: «Sin su requerido de hoy» (el Bluebird no leyó hoy
  sus cifras), «Su regularización se leyó en semanas» y «Sin regularización de un solo pago»;
- arriba, mientras falte alguien por revisar: «Se llena sola cuando abres en la PAX los planes de cada cliente con
  «Mandar a la PAX»».

El paso 2 iba a esperar a que Angel probara la lista con su trabajo de siempre; Angel preguntó «¿No hace los toques
automáticamente?» (4-dic) y se adelantó. **El paso 2 salió en la v543** (`CAMBIOS-v543.md`). Lo que se agregó o se
precisó al hacerlo:
- **«Campaña especial»** sale en la línea del cliente («Revisa a mano su «Campaña especial»») en lugar de su línea de
  siempre, para no pasar de tres datos por renglón (CLAUDE.md §12); TalkBack dice las dos.
- **El nombre del plan no se compara** con el del cliente al guardar lo que leyó la revisión (`RevisionCampanas.deSuCU`):
  de quién es lo dice su C.U. Así no se pierde un plan porque el banco escribe el nombre distinto.
- **Si no se pudo mandar el pedido**, la revisión se detiene con el motivo tal cual: «No le pude mandar el cliente al
  Bluebird: sin sesión nativa.» (CLAUDE.md §8: no se supone que fue la conexión).
- **La hoja de otra zona**, mientras revisa: «El Bluebird está revisando otra zona (7 de 18).», con «Detener».
- **Sin lector** (un gestor sin Bluebird), la hoja queda como la del paso 1: ni botón ni aviso.
- **Si Android cierra la app**, la vuelta se pierde y la hoja vuelve a ofrecer «Revisar los N que faltan»: es lo mismo que
  «Seguir», porque lo revisado ya quedó guardado.
- **Las esperas del celular** (30 s entre clientes, 3 s desde la v545; 2 min sin respuesta) cuentan con el reloj que se
  para cuando el celular duerme: dormido no recibe nada y no es culpa del Bluebird.
- **«Mandar a la PAX» y «Pegar en la PAX» dicen «ocupado»** durante toda la vuelta (hasta 60 s después del último pedido),
  no solo mientras abre a un cliente: entre cliente y cliente la PAX tiene que seguir en «Búsqueda de clientes».
- **Un toque que no está en la lista** se dice por el id de la vista, nunca por su texto (puede traer un nombre o una
  cifra).
- **La descripción de Accesibilidad** dice «Cuando tocas «Revisar» en la hoja «Campañas» de tu celular» (el botón dice
  «Revisar los N que faltan», no «Revisar campañas»).

**La v544 corrige dos fallas de la primera prueba** (Angel, 4-dic: «Falla a veces», con la grabación del lector v543;
`CAMBIOS-v544.md`):
- **Se detenía en «Planes de pago» con todo cliente que tenía planes.** Android da «editables» los botones de la PAX
  (`#btnContinuar`, `#btnCancelar`, `#btnNegative`…, clase Button) y la v543 no tocaba nada editable: después de escoger
  el plan no tocaba «Continuar». Los de 0 planes sí salían. Ahora lo que no se toca es la caja de texto de verdad
  (`RecorridoPax.esCaja`: editable y sin clase de botón; sin clase, se toma por caja). La lista cerrada no cambia.
- **«Debes capturar un CU válido» al revisar otra vez al mismo cliente** (tras «Seguir»): la PAX no les pone los guiones
  a los mismos dígitos que ya tenía la caja. Ahora, con el mismo número y sus guiones no se escribe nada y solo se busca;
  con los mismos dígitos sin guiones, se vacía antes; y nunca se busca un número sin guiones (`PaxBluebird.aEscribir`,
  `CajaPax`, también para «Mandar a la PAX»). Si aun así sale el aviso, la revisión se detiene y dice qué pasó
  (`RecorridoPax.CU_INVALIDO`); su «ACEPTAR» no está en la lista.
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v544: con un Bluebird en la v543, la hoja pide el APK nuevo.

**La v545 va más rápido y reintenta el aviso de abonos** (Angel, 4-dic: «Que sea mucho menos tiempo en la búsqueda entre
cliente y cliente y si aparece el anuncio o texto de no se puede recibir abonos, que reintente unas 4 veces»;
`CAMBIOS-v545.md`):
- **El siguiente cliente sale en cuanto contesta el anterior** (`RevisionCampanas.MIN_POR_CLIENTE_MS`: de 30 s a 3 s, que
  solo cuentan si el Bluebird acaba antes). En la grabación de la v543 el Bluebird acabó a los de 0 planes en unos 13 s y
  se quedaba el resto del medio minuto en «Búsqueda de clientes». Cambia lo que Angel aceptó al aprobar (una consulta cada
  30 s): ahora van seguidas, al paso del Bluebird.
- **El aviso «Por el momento no puedes recibir abonos» se reintenta ahí mismo**, como lo hacía Angel: «ACEPTAR», 1 s en
  «Búsqueda de clientes» y otra vez su resultado (`RecorridoPax.Paso.OTRA_VEZ`), hasta 4 veces
  (`RecorridoPax.REINTENTOS_BLOQUEO`; 0 = la v544). Si abre, sigue hasta la oferta; si sale «no pertenece a tu
  portafolio», es eso; si no, «La PAX no deja recibirle abonos por el momento: lo intenté 5 veces.». Ya no se manda otra
  vez al final de la vuelta (`RevisionCampanas.BLOQUEADOS_AL_FINAL`: true = la v543). La lista de lo que se toca no cambia:
  el «ACEPTAR» del aviso y el resultado con su C.U. ya estaban.
- **La pantalla del Bluebird no se apaga con un cliente a medias:** la ventana que la deja prendida se quitaba 60 s
  después del pedido, y con 5 intentos y luego sus planes un cliente se acerca al minuto (cada aviso salió de 2.9 a 5.1 s
  después del toque).
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v545: un Bluebird en la v544 no reintenta, y el celular ya no los
  deja para el final; la hoja pide el APK nuevo.

**La v546 sigue por cuatro pantallas que la detenían** (grabación del 4-dic con el lector v545, app del banco 5090: 89
visitas a 77 clientes, 2–3 s entre uno y otro; `CAMBIOS-v546.md`):
- **«Pago Comprometido»** (el cliente tiene un compromiso de pago): sale en lugar de Pago sugerido. La revisión se detuvo
  ahí, y a mano salió igual cada vez que se abrió a ese cliente. Ahora toca «Pago sugerido Cobra $…» (`#tvPagoSugerido`),
  como Angel, y sigue como siempre; nunca «Cobrar» ni «Pago para liquidar». De regreso, «atrás» también ahí.
- **«No se cuenta con cobertura para realizar la operación»** al abrirlo: como el aviso de abonos, «ACEPTAR» y otra vez su
  resultado, en los mismos 4 reintentos. Si el último es este, regresa a «Búsqueda de clientes» y se detiene con lo que
  dijo la PAX: si es la señal, el siguiente tampoco abriría. En la grabación, a los 90 s abrió con «Seguir».
- **«El pago semanal debe de estar dentro del rango permitido»** al calcular la oferta (las 4 veces que se le pidió a un
  cliente: una la revisión y tres a mano): «ACEPTAR», regresa (por la oferta vacía que deja la PAX, `OFERTA_VACIA`) y
  termina `sin_oferta` con lo que dijo la PAX. Va a «No se pudo revisar», cuenta como revisado ese día y la vuelta sigue.
- **«No se puedieron consultar los plazos para el plan»** al calcular la oferta (una vez, a mano): como Angel, «ACEPTAR» y
  otra vez «Continuar», hasta 4 veces; si sigue, regresa y se detiene con lo que dijo la PAX.
- La lista cerrada gana dos cosas: `#tvPagoSugerido` en «Pago Comprometido» y el «ACEPTAR» de esos tres avisos.
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v546: un Bluebird en la v545 se detendría igual; la hoja pide el
  APK nuevo.

**La v547 las revisa también de todos los clientes** (Angel, 4-dic: «que las campañas también pueda checarlas en general
de todos y no solo de una zona»; `Gala.CAMPANAS_TODOS`, `CAMBIOS-v547.md`):
- **«Campañas» también en «Todos los clientes»**, con las mismas condiciones que en una zona (sin buscar y con el lector del
  Bluebird) y ya con la cartera completa: sin ella, la hoja diría que nadie debe. Nunca en «Por completar».
- **La misma hoja, con los que deben de toda la cartera**: de cualquier zona, una vez cada uno (sin liquidados ni el eco
  de un No contactable), con los mismos grupos, criterio y resumen. Título «Campañas · Todos los clientes»; sin nadie que
  deba, «No hay clientes que deban.». La clave de la hoja y de su vuelta es `CampanasZona.TODOS`, que no es la de
  ninguna zona ni la de «Sin zona».
- **«Revisar los N que faltan»** manda a todos los que faltan, vencidos primero y de la A a la Z, ya sin zonas; los que la
  PAX no dejaba abrir, al final, como en una zona. En la vuelta de la grabación del 4-dic, la mitad de los clientes tomó
  menos de 24 s y abrió 89 en 54 min, con sus tres paradas: con 300 que falten, son de 2 a 3 horas. «Detener» y «Seguir»
  funcionan igual, y lo revisado ese día ya no se vuelve a mandar.
- **Lo que contestó el Bluebird es por cliente**: sale igual en la hoja de todos y en la de su zona.
- **Una vuelta a la vez**, como antes. Mientras corre la de todos, la hoja de una zona dice «El Bluebird está revisando a
  todos los clientes (7 de 287).» con «Detener»; mientras corre la de una zona, la de todos dice «El Bluebird está
  revisando una zona (7 de 18).».
- **La hoja no rehace sus renglones si nada cambió** (`CampanasGala.hojaDibujada`): con todos son cientos, y durante la
  vuelta la cartera llega varias veces por cliente. La ayuda de arriba se decide en cada pintada, para que vuelva al
  detenerse.
- Solo cambia el celular: el Bluebird sigue con el lector v546 (`BUILD_LECTOR` no sube).

**La v548 ordena por el % abajo de su sugerido** (Angel, 5-dic: «me gustaría que se ordenaran o el criterio sea que el
entre mayor % debajo del sugerido es mejor»; `CampanasZona.POR_PORCENTAJE`, `CAMBIOS-v548.md`):
- **En «Abajo de su requerido» y en «Con campaña», primero el de mayor % abajo de su sugerido**, aunque otro baje más
  pesos. Su línea dice ese %: «57 % abajo de su sugerido» (en lugar de «$350 abajo de su requerido» y de «Ahorra $1,150
  de su sugerido»).
- **El %, contra su sugerido** (lo que ahorra / su sugerido, como siempre: nunca contra el requerido), con el entero de
  abajo: 57.5 % es «57 %», nunca más de lo que baja. Si baja algo, nunca «0 %»; nunca «100 %», siempre paga algo. Para
  ordenar se usa sin redondear.
- **Los grupos se quedan como estaban:** abajo de su requerido, el cliente paga menos de lo que pagaría para ponerse al
  corriente, y eso sigue arriba. Uno de «Con campaña» paga al menos su requerido, así que su % no pasa de lo que su
  sugerido le gana a su requerido: para llegar a 50 %, su sugerido tendría que ser el doble de su requerido.
- **Sin su sugerido de hoy, o si la campaña no baja de él,** la línea de antes y al final de su grupo, en el orden de la
  lista.
- El resumen sigue contando los de abajo de su requerido. Solo cambia el celular.

**La v551 pone el % en la lista normal de la zona** (Angel, 7-dic, con la captura de la hoja de todos: «también cuando
los revise por zona, debajo diga cuánto % de descuento es que tienen»; la hoja de una zona ya lo decía desde la v548, y
aclaró «la lista normal de la zona»; `Gala.CAMPANA_EN_LISTA`, `CAMBIOS-v551.md`):
- **Una línea más en el renglón de la lista de una zona**, debajo de todo y en oro: «Campaña: 57 % abajo de su
  sugerido». El nombre, el número y la línea de la marca y lo del banco no se mueven. Si no cabe (teléfono angosto o
  letra grande), «Campaña: 57 % abajo»: el % nunca se recorta. TalkBack la lee después de lo del banco.
- **La misma cuenta que la hoja** (`CampanasZona.enLista`, con `leido`, `regularizacion`, `abajoDelSugerido` y
  `porcentaje`), y solo cuando la hoja diría un %: su regularización de un solo pago leída hoy, contra su sugerido de
  hoy, que baja de él. Sin eso, el renglón como antes; mañana la línea se va hasta que se revise otra vez. Lleva
  «Campaña:» porque fuera de la hoja el % podría leerse como el de su requerido.
- **Solo en la lista de una zona** (`CampanasZona.conPorcentaje`): en «Todos los clientes» y «Por completar», el renglón
  queda igual. Como lo del banco, sin «Sin deuda» vigente ni liquidados. Con «Campaña especial» va el % de la
  regularización, que sí se leyó; la hoja sigue diciendo que la revises a mano.
- Solo cambia el celular.

**La v552 toca los 0 planes, borra a los que no son tuyos y salta a los que no deben** (Angel, 9-dic: «si dice 0
campañas necesito que aún así presione el botón, si sale un anuncio que diga que el cliente ya no forma parte de mi
cartera necesito que lo borre mi app, ya que no sería cliente mío ya y si su atraso es 0 que no vaya hasta planes, que
siga con el próximo cliente»; `RecorridoPax.TOCAR_CERO_PLANES`, `RecorridoPax.AL_CORRIENTE_SIN_PLANES`,
`RevisionCampanas.BORRAR_NO_PORTAFOLIO`, `CAMBIOS-v552.md`):
- **«Planes de pago 0 disponibles» también se toca**, después de leer la pantalla (con 0 ya es «sin campaña» y así se
  guarda). Lo que salga:
  - «no pertenece a tu portafolio» (así salió el 4-dic cuando Angel lo tocó): «Cancelar» y `no_portafolio`;
  - el aviso «no tiene planes de pago disponibles» (el mismo diálogo, con «Cancelar» y «Reintentar»): «Cancelar» y
    `sin_planes`. Sus ids no estaban en ninguna grabación: se tomaron los de «no pertenece» (v553: la grabación del 8-dic
    lo confirmó);
  - la lista de planes: sigue como siempre;
  - nada (se toca otra vez a los 6 s y la PAX sigue igual): `sin_planes`, de regreso.
- **Con «Atraso $0» en Pago sugerido** (`#tvAtraso`, «$0» o «$0.00») no se abren sus planes: se lee Pago sugerido (sus
  cifras se guardan en el cliente), de regreso, y queda `al_corriente`. En la hoja va a «Sin campaña» con «Su atraso está
  en $0: no abrí sus planes» y cuenta como revisado. Sin cifra que leer, o con centavos («$0.40»), sigue hasta los planes.
- **«No pertenece a tu portafolio», en cualquier paso, lo borra el celular de la cartera** con lo mismo que «Eliminar
  cliente» (`AccionesFicha.borrarCliente`: `clientes/<k>` y luego sus fotos), sin preguntar. En la hoja queda en «No se
  pudo revisar» con «La PAX dice que no pertenece a tu portafolio: lo borré de tu cartera.», cuenta como revisado y ya no
  abre ficha. Si no se pudo borrar, la línea dice por qué y sigue como «no pertenece». No se puede deshacer: para
  recuperarlo hay que darlo de alta otra vez.
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v552: un Bluebird en la v551 no toca los 0 planes y abre los
  planes de los que no deben; la hoja pide el APK nuevo. APK nuevo en los dos equipos.

**La v553 ya no se traba en «Planes de pago» vacía** (Angel, 9-dic: «No funciona, se traba», con la grabación del
Bluebird del 8-dic, lector v552, app del banco 5090; `RecorridoPax.RECONOCER_PLANES_VACIA`, `CAMBIOS-v553.md`):
- **Lo que pasó.** Tras tocar «Planes de pago 0 disponibles», la PAX abrió «Planes de pago» con la lista vacía
  (`#rvOpcionesPlanes` sin ningún `#clOpcionPlan`, «Continuar» apagado), sin ningún aviso. La revisión no conocía esa
  pantalla y se detuvo («La PAX quedó en «Planes de pago» en el paso «abrir los planes».»). Con «Seguir», el mismo
  cliente dio «no pertenece»: «Cancelar» y la misma lista vacía, y se detuvo de regreso, sin borrarlo.
- **En la grabación** se tocó el 0 15 veces (13 a mano, 2 la revisión): en 14 salió uno de los dos avisos y en 1 la
  lista vacía (se quedó así 20 s). Al cerrar el aviso con «Cancelar», en 6 de las 14 salió la lista vacía. No se va
  sola: Angel le daba «atrás».
- **Ahora tiene nombre** (`Pantalla.PLANES_VACIA`). Tras tocar el 0, si se queda `ESTABLE_MS` (la lista o un aviso pueden
  llegar tarde y mandan ellos), es `sin_planes` y «atrás», sin tocar nada ni leerla (el 0 ya se leyó). De regreso,
  «atrás» también ahí (`SE_REGRESA`), y «no pertenece» termina `no_portafolio`: el celular lo borra. Con 1 o más planes
  y la lista vacía (la PAX dijo que tenía) se sigue deteniendo, con su nombre. En ella no se toca nada.
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v553: con un Bluebird en la v552, la hoja pide el APK nuevo.
  Solo cambia el Bluebird, pero es el mismo APK en los dos equipos.

**La v556 ya no se detiene en los avisos de la PAX que no conocía** (Angel, 17-dic: «La aplicación se sigue deteniendo al
comprobar campañas porque sigue sin detectar diferentes ventanas», con la grabación del Bluebird del 4 al 17-dic, lector
v553, app del banco 5090 y 5091; `RecorridoPax.RECONOCER_AVISOS_PAX`, `CAMBIOS-v556.md`):
- **Lo que pasó.** Las 11 veces que la revisión se detuvo en «una pantalla que no conozco» (9 y 13-dic) fue el diálogo de
  «no pertenece» y de «no tiene planes» (`#tvTitle` «Atención», `#tvMsg`, «Cancelar» y «Reintentar») con otro mensaje:
  «saldos inconsistentes, favor de levantar una aclaración», «Durante el día se recibieron abonos del cliente…»,
  «diferentes día de pago en sus pedidos», «anclado con plan activo» y «ya tuvo una reestructura». Las 11, tras tocar
  «Planes de pago 0 disponibles». Con «Seguir» volvía al mismo cliente y se detenía otra vez.
- **Ahora el diálogo se reconoce por su forma**, diga lo que diga (`Pantalla.AVISO_PAX`: `#tvMsg` con texto,
  `#btnNegative` «Cancelar» y `#btnPositive` «Reintentar»), después de «no pertenece» y de «no tiene planes», que siguen
  como estaban. Toca «Cancelar» (nunca «Reintentar») y regresa. Tras tocar el 0 (ya se leyó) es `sin_planes`, como el
  de «no tiene planes»; con planes o en cualquier otro paso, `sin_oferta` con el paso y lo que dijo la PAX («La PAX no me
  dejó abrir los planes: dijo «…».»): cuenta como revisado y la hoja lo enseña en «No se pudo revisar». La vuelta sigue
  con el siguiente. Las dos claves ya las conoce el celular.
- Un diálogo con otros botones («¿Cambiar lugar de visita?»: «Cancelar» y «Confirmar») no es este: ahí se sigue
  deteniendo.
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v556: con un Bluebird en la v553, la hoja pide el APK nuevo.

**El criterio.** La campaña es **buena** si el «Inicial» de su regularización (lo que paga con ella, Angel 4-dic) queda
**abajo de su pago requerido**: con menos de lo que pagaría para ponerse al corriente, se pone al corriente.
- Cuenta el plan «Regularizacion …» («Especial» o «Legendaria») de un solo pago: la primera página de la oferta, con
  «Semanal» en $0 y «0 semanas». La liquidación queda fuera del criterio (su «Inicial» quedó siempre arriba del
  requerido).
- Igual o arriba del requerido: tiene campaña, pero no buena.
- El requerido y el sugerido son los que leyó el Bluebird ese mismo día. Nunca los de la carga del banco ni los que
  escribió el gestor.
- Lo que ahorra se cuenta contra su **sugerido** (sugerido − «Inicial»: así salió «Promoción» en 13 de 16 ofertas), nunca
  contra el requerido (CLAUDE.md §11).
- En la grabación, 11 de 16 regularizaciones especiales quedaron abajo del requerido.
- Lo calcula Kotlin puro (`CampanasZona`, nucleo, JUnit). La IA no interviene: los montos de oferta los da la PAX
  (CLAUDE.md §11).

### Paso 1 · v542 · La lista de campañas de la zona (`Gala.LISTA_CAMPANAS`)

Todavía sin tocar nada en la PAX: la lista se llena con lo que el Bluebird ya lee cuando Angel abre los planes con
«Mandar a la PAX», como hoy. Así se prueban el criterio y la lista con su forma de trabajar antes de automatizar.

- **Dónde:** en la lista de una zona (Clientes), un botón de texto «Campañas» a la derecha del título, en el renglón de
  «Volver» (48 dp: la cabecera no crece, §12). Solo si el lector del Bluebird ya dio señales (`PaxBluebird.hayLector`):
  los gestores sin Bluebird no lo ven. Buscando, no sale. «12 de 30 actualizados» sigue con su regla (la forma más
  completa que quepa), ahora con menos ancho.
- **Abre una hoja** (`CampanasGala`, con `yaEstaAbierta()` como las demás): «Campañas · Centro», «12 de 30 revisados hoy ·
  4 abajo de su requerido» y los clientes de la zona que deben (sin liquidados ni repetidos), en grupos:
  1. **ABAJO DE SU REQUERIDO**, de la diferencia más grande a la más chica: el nombre; a la derecha, el «Inicial» (lo que
     pagaría); debajo, «$350 abajo de su requerido». (v548: del mayor % abajo de su sugerido al menor, con «57 % abajo de
     su sugerido» debajo.)
  2. **CON CAMPAÑA**, de lo que ahorra más a lo que ahorra menos: el nombre; a la derecha, el «Inicial»; debajo, «Ahorra
     $1,100 de su sugerido» o, si no se puede saber, «Arriba de su requerido» («Solo liquidación» si no hay
     regularización). (v548: igual que el primero, por el %.)
  3. **SIN CAMPAÑA**: «El banco no tiene planes para él».
  4. **NO SE PUDO REVISAR** (llega con el paso 2): el motivo.
  5. **SIN REVISAR HOY**: «Falta abrir sus planes en la PAX».
  Tres datos por renglón como máximo, el dinero en su columna (Barlow Condensed) y el color nunca solo. Los de ruta, que
  en Conv·AU no traen monto, llevan las cifras de la PAX; sin lectura no hay monto: va el texto.
- **Tocar un renglón** abre la ficha del cliente encima de la hoja; al cerrarla, vuelve la hoja. En la ficha ya están las
  cifras y la campaña (`TarjetaBanco`), y la hoja Mensaje trae la campaña en «Oferta autorizada en PAX»
  (`Gala.OFERTA_DE_LECTURA`): de ahí manda su mensaje, como hoy.
- **De dónde sale:** de lo mismo que enseña la ficha: `clientes/<k>/campanaPax` con `f` de hoy (sus planes, o «sin») y
  `pagoRequerido`/`pagoSugerido` con `pagoFecha` de hoy (los escribe `GuardarLectura`). Lo de otro día no cuenta: va a
  «Sin revisar hoy».
- **Lo nuevo que lee el Bluebird** (`LecturaPax`): «Pago de otra cantidad» con «Planes de pago 0 disponibles» es «sin
  campaña» (`Pantalla.SIN_PLANES`). Hoy solo se reconoce el aviso «no tiene planes de pago», al que Angel nunca llega: con
  0 ya no abre la lista. Con 1 o más, esa pantalla no se guarda. `BUILD_LECTOR` pasa a v542.

**Interruptor:** `Gala.LISTA_CAMPANAS` en false = sin el botón «Campañas», y el Bluebird lee como en la v541.

**Cómo se comprueba:** `CampanasZonaTest` (nueva): el criterio (abajo, igual y arriba; «Legendaria»; la liquidación
nunca; un plan en semanas no cuenta), el ahorro contra el sugerido y nunca contra el requerido, el orden de cada grupo,
solo lo de hoy, los de ruta sin monto, tres datos por renglón y ningún texto vacío (CLAUDE.md §8). `LecturaPaxTest`: «Pago
de otra cantidad» con 0 y con 2 disponibles, con los textos de la grabación y sin datos de clientes.
`compilar-local.py` completo. Con Angel: una mañana de su trabajo de siempre, y la lista al final.

### Paso 2 · v543 · El Bluebird las revisa solo (`Gala.REVISAR_CAMPANAS`)

**Lo que hace Angel:**
1. En el Bluebird deja abierta «Búsqueda de clientes».
2. En la hoja «Campañas» toca **«Revisar los 18 que faltan»**: los de la zona sin revisar hoy, primero los vencidos y en
   el orden de la lista. Entran los de la ruta de hoy: el 4-dic se encontraron igual buscándolos por número (15 de 26). No
   reabre el descarte de la v492 («Mandar a la PAX» desde la ruta del banco), que era para buscar a mano.
3. Ve «Revisando 7 de 18 · <nombre>», con «Detener»; los renglones se acomodan conforme llegan. Mientras, puede usar el
   celular. Si Android cierra la app, la revisión se detiene y «Seguir» continúa con los que faltan.

**Un cliente a la vez, y lo manda el celular**, como «Mandar a la PAX» (`RevisionCampanas` en el celular, con
`LecturaPaxNube`):
- El celular escribe, en una sola escritura, `lecturaPax/sesion` = {c, ms} (la lectura de ese cliente, como hoy) y
  `lecturaPax/revisar` = {id, c, n (los dígitos), ms}. Si Firebase no está conectado, reconecta ya (lo de la v534). Un
  pedido de más de un minuto antes del último latido ya no se atiende (como `PaxBluebird.VIGENCIA_MS`).
- El Bluebird contesta en `lecturaPax/revisado` = {id, fin, esp, paso, m, ms}:
  - `fin`: `oferta`, `sin_planes`, `con_plan` (ya tiene un plan), `bloqueado` («Por el momento no puedes recibir abonos de
    este cliente»), `no_portafolio`, `no_encontrado`, `al_corriente` (v552) o `detenido`;
  - `esp`: si salió «Campaña especial»;
  - `paso`: el último paso, que va en todo error (CLAUDE.md §8);
  - `m`: lo que se le dice al gestor.
- Lo leído llega por `lecturaPax/pantallas/<clave>`, como siempre. Con la respuesta, el celular lo guarda en el cliente
  con lo mismo de hoy (`LecturaPax.juntarEnFondo` → `GuardarLectura.guardar` y `anotarCampana`): el Bluebird nunca
  escribe en el cliente. Luego manda el siguiente.
- Lo que no cabe en el cliente se queda en el celular, solo ese día (`GalaEstado`), para «No se pudo revisar»: `con_plan`,
  `bloqueado`, `no_portafolio`, `no_encontrado`, `sin_oferta` (v546), `borrado` (v552), `detenido` y lo que no se pudo
  guardar (con su motivo). v552: `al_corriente` también se queda ahí, pero va a «Sin campaña». `con_plan`,
  `no_portafolio`, `no_encontrado`, `sin_oferta`, `al_corriente` y `borrado` cuentan como revisados hoy; los demás, no. Los que
  no tienen número de cliente no entran a la vuelta y van ahí con «Sin número de cliente».
- Los `bloqueado` se intentan otra vez al final de la vuelta (Angel los volvía a intentar; uno abrió a la tercera). Si
  sigue: «La PAX no deja cobrarle hoy». **v545:** el Bluebird los reintenta ahí mismo, hasta 4 veces, y ya no se mandan
  al final; «La PAX no deja cobrarle hoy» queda para el que ya salió bloqueado en otra vuelta de ese día.
- Un cliente cada 30 s como mínimo (`MIN_POR_CLIENTE_MS`), aunque el Bluebird acabe antes: más cerca del paso de una
  persona (Angel va a uno cada 1.5–2 min). Se calculan unos 20 s de toques por cliente: 30 clientes en unos 15 min.
  **v545:** el siguiente sale en cuanto contesta el anterior (3 s como mínimo de un pedido al otro).
- Sin respuesta en 2 min, se detiene: «El Bluebird no contestó en 2 min con <nombre> (lo último que supe de él: 9:12)».
- **Mientras revisa, la ficha no empieza otra lectura:** «Mandar a la PAX» y «Leer de la PAX» dicen «El Bluebird está
  revisando campañas (7 de 18): detén la revisión en la hoja «Campañas»». Si no, la sesión de otro cliente se llevaría lo
  que lee el Bluebird del que está revisando.

**El recorrido en el Bluebird** (`RecorridoBluebird`, llamado desde `LectorBanco`; qué pantalla es y qué se toca lo decide
`RecorridoPax`, nucleo, JUnit). Por el id de cada vista de la app del banco (el lector los pide desde la v538 para la
grabadora; el recorrido los pide también con ella apagada) y, además, por su texto:
1. **Búsqueda de clientes:** pone el número y le da buscar (lo de «Mandar a la PAX»). En los resultados toca el único cuyo
   «CU: …» es el de ese cliente (`#tvCU` va sin ceros de relleno: los 20 dígitos en 2-2-5-7, cada parte sin sus ceros).
   Ninguno, o más de uno: `no_encontrado`, sin tocar. Así se sabe de quién es lo que sigue, y el nombre de la oferta no
   hace falta (en la grabación, las 16 ofertas con nombre eran del cliente tocado y 8 venían sin nombre).
2. **«Consultando información»** (unos 3 s): espera. En vez del cobro puede salir:
   - el aviso de bloqueo, o «No se encontro información…»: toca «ACEPTAR» → `bloqueado` o `no_encontrado` (v545: tras
     el «ACEPTAR» del bloqueo, 1 s en «Búsqueda de clientes» y otra vez su resultado, hasta 4 veces);
   - «no pertenece a tu portafolio»: toca «Cancelar» (nunca «Reintentar») → `no_portafolio`. En la grabación no salió
     aquí: salió al tocar «Planes de pago 0 disponibles», que el recorrido no toca (paso 5; v552: ahora sí). Se reconoce
     en cualquier paso. v552: el celular lo borra de la cartera;
   - «Campaña especial»: toca «Ir a pago sugerido» (`#btnCancelar`, lo que hizo Angel) y sigue, nunca «Conocer el
     descuento». Queda marcado (`esp`) para que Angel la vea a mano;
   - «Plan de pago» (ya tiene un plan): `con_plan`;
   - v546 · «Pago Comprometido»: toca «Pago sugerido Cobra $…» (`#tvPagoSugerido`) y sigue en Pago sugerido;
   - v546 · «No se cuenta con cobertura…»: como el de bloqueo, en los mismos reintentos; si sigue, se detiene.
3. **Pago sugerido:** lo lee y toca «Pago requerido · Cobra $…» (`#tvSiguienteOpcion`). v552: con «Atraso $0», lo lee
   y regresa sin abrir los planes → `al_corriente`.
4. **Pago requerido:** lo lee y toca «Ir a Pago de otra cantidad» (`#tvSiguienteOpcion`).
5. **Pago de otra cantidad:** lee «Planes de pago · N disponibles». Con 0: `sin_planes` (lo guarda el paso 1). Si no, toca
   ese renglón. v552: con 0 también lo toca (ver «La v552», arriba). v553: si abre la lista vacía, `sin_planes` y de
   regreso (ver «La v553»). v556: si sale otro aviso en el diálogo de «no pertenece», «Cancelar» y de regreso: con 0,
   `sin_planes`; con planes, `sin_oferta` con lo que dijo (ver «La v556»).
6. **Planes de pago, la lista:** toca el plan «Regularizacion …» (`#clOpcionPlan` con su `#tvNombrePlan`); si no hay, el
   primero. Luego «Continuar» (`#btnContinuar`).
7. **Explica el problema del atraso:** lo lee y toca «Continuar».
8. **«Calculando la oferta»** (como 1 s): espera. **La oferta:** la lee, espera a que se suba y queda `oferta`. v546: con
   el aviso de rango, «ACEPTAR» y `sin_oferta`; con el de plazos, «ACEPTAR» y otra vez «Continuar» (hasta 4 veces).
9. **De regreso:** el «atrás» de Android (`GLOBAL_ACTION_BACK`), uno por pantalla y esperando a que cambie, hasta
   «Búsqueda de clientes» (8 como máximo; nunca en «Búsqueda de clientes»). Ahí contesta.
- Cada pantalla con cifras se lee antes de tocar la siguiente (el mismo `leer()` de siempre), sin depender de la espera de
  400 ms.
- La segunda página de la oferta (en semanas), la liquidación y «Calcular otra oferta» no se abren.

**Lo único que toca** (`RecorridoPax.permitido` exige la pantalla, el id y el texto): el resultado con su C.U.,
`#tvSiguienteOpcion` en Pago sugerido y Pago requerido, «Planes de pago · N disponibles» (v552: también con 0),
`#clOpcionPlan`, «Continuar» en la lista y en el atraso, «ACEPTAR» del bloqueo y de «No se encontro información»,
«Cancelar» de «no pertenece» (v552: y del aviso «no tiene planes de pago disponibles»; v556: y de cualquier aviso en ese
diálogo, con «Cancelar» y «Reintentar»), «Ir a pago sugerido» de «Campaña
especial» y el «atrás» de Android. **Nunca:** «Cobrar» (`#buttonPagar`, y `#btnContinuar` en «Pago
de otra cantidad», que ahí dice «Cobrar»), «Formalizar plan», «Calcular otra oferta», «Siguiente opción», «Conocer el
descuento», «Reintentar», «Pago para liquidar», el tablero, la misión, el menú, la caja de la contraseña ni ninguna
cantidad. Un toque que no está en la lista no se hace aunque el código lo pida: se detiene y lo dice.

**Se detiene sin tocar nada más** (`detenido`, con el paso y lo que vio):
- si sale una pantalla que no es la que sigue (otra del banco, otra app, el tablero): «La PAX quedó en «Tablero» en el paso
  «abrir los planes»»;
- si una pantalla no llega en 15 s, o no cambia tras tocar (se toca otra vez, una sola, a los 6 s);
- si pide la contraseña: «La PAX pidió la contraseña. Escríbela, deja abierta «Búsqueda de clientes» y toca «Seguir»». El
  recorrido nunca la escribe;
- con «Detener» en el celular (quita `revisar`): el Bluebird ya no toca nada y deja la PAX donde está;
- con un pedido de «Mandar a la PAX» o «Pegar en la PAX» a media revisión (de otro teléfono, por ejemplo): no lo atiende y
  contesta «El Bluebird está revisando campañas: detén la revisión en la hoja «Campañas»».
Si la app del banco cambia (hoy es la versión 5088), se detiene en el primer paso que no reconoce y lo dice: nunca toca a
ciegas.

**La pantalla del Bluebird, prendida** mientras revisa: una ventana de accesibilidad de 1 px que no se puede tocar, con
`FLAG_KEEP_SCREEN_ON` (`TYPE_ACCESSIBILITY_OVERLAY`: sin permiso nuevo). Se quita al terminar, al detenerse o 60 s
después del último pedido (v545: nunca con un cliente a medias). Los toques de la accesibilidad no pasan por la pantalla
táctil, y puede que la PAX no los cuente como actividad: si por eso pide la contraseña a media vuelta, se verá en la
primera prueba y se detiene como arriba.

**Solo con un lector que lo sabe hacer:** `BUILD_LECTOR` pasa a v543 (`RecorridoPax.DESDE_VERSION`). Con uno de antes, la
hoja lo dice en lugar del botón: «Para que el Bluebird las revise solo, instálale el APK nuevo (tiene la v542)».

**La descripción de Accesibilidad** cambia (Android la enseña al prenderlo): «… Cuando tocas «Revisar campañas» en tu
celular, abre uno por uno a esos clientes en la app del banco hasta la oferta y regresa; nunca cobra, formaliza ni escribe
cantidades. No lee los chats. Préndelo solo en el Bluebird.»

**APK nuevo en los dos equipos.** La regla de `lecturaPax` en Firebase ya cubre `revisar` y `revisado`. Sin permiso,
Activity ni librería nueva: el CI no cambia.

**Interruptor:** `Gala.REVISAR_CAMPANAS` en false = la hoja del paso 1, sin «Revisar»; el Bluebird contesta «La revisión
está apagada en este APK» y no toca nada.

**Cómo se comprueba:** `RecorridoPaxTest` (nueva): cada pantalla con los textos e ids de la grabación (escritos a mano,
sin datos de clientes); el C.U. (con ceros, otro folio, otra sucursal, dos resultados); `permitido` con pruebas negativas
(«Cobrar» en cada pantalla aunque el id sea `#btnContinuar`, «Formalizar plan», «Calcular otra oferta», «Conocer el
descuento», «Reintentar»); qué plan escoge; qué hace en cada paso; el regreso que para en «Búsqueda de clientes»; las
esperas; el pedido y la respuesta; ningún texto vacío. `compilar-local.py` completo. En el Bluebird, con Angel mirando:
primero una zona chica, y la lista contra lo que él vea en la PAX.

**Lo que no hace:** cobrar, formalizar, registrar visitas, escribir cantidades o la contraseña, mandar mensajes (los manda
Angel desde la ficha), abrir la segunda página de la oferta ni decidir por él: la lista solo ordena.

**Lo que acepta Angel al aprobarla:**
- Cada cliente abierto es una consulta a los servidores del banco («Consultando información», «Calculando la oferta»),
  una cada 30 s (v545: seguidas, al paso del Bluebird, como lo pidió Angel; con el aviso de abonos, hasta 5 veces el
  mismo cliente). El 4-dic, unas 20 consultas de oferta no movieron los contadores del tablero (solo las visitas), pero el
  banco puede ver esas consultas.
- La PAX es la herramienta de su empleador: si sus reglas no permiten automatizarla, eso lo decide él.
- Una actualización de la app del banco puede cambiar sus ids o sus textos: la revisión se detiene y lo dice hasta que se
  ajuste con una grabación nueva.

Al entregar cada paso: su `CAMBIOS-vNNN.md`, MAPA-DE-LA-APP.md (el nodo `lecturaPax`, la hoja) y esta sección con
«Especificación aprobada».

## 68. v555 · Quién abona con gestor · especificación aprobada (`Gala.ABONOS_EN_LISTA`)

Angel (12-dic): «necesito identificar eso, los clientes que más abonan a gestores o a mí, ya que eso para mí es lo
potencial y necesario diferenciar o ubicarlos con facilidad al recorrer los clientes»; «que revises bien la lógica de
como va a ser para identificar esos clientes que abonan mucho a gestores y los que me han abonado a mí muchas veces o
pocas». Con las dos maquetas finales (la lista de una zona y el filtro), 13-dic: «Hazlo y haz las modificaciones
necesarias, al terminar haz merge». Esto es la especificación (CLAUDE.md §3); salió en la v555 (`CAMBIOS-v555.md`).

**El dato.** `clientes/<k>/abonosGestor = {f: "2026-12-11", dias: {"2026-12-06": 1, "2026-11-28": 0}}`.
- Lo escribe solo la carga del banco, con el OK de Angel (`herramientas/abonos-gestor.py`, `archivos-del-banco.md`). La
  app nunca lo escribe.
- Sale de `HistorialGestiones` del Backup: `idGestion` 1 (ABONO) con `fiMedio` 1 (gestor de cobranza).
- 1 = lo registró el dueño del handheld de ese Backup (`fcNumEmpleado` = `Empleado.fcEmpNo`): «te abonó». 0 = otro
  gestor. Sin números de empleado ni importes.
- Un día con dos abonos cuenta una vez, y es 1 si alguno fue tuyo (13 casos en los Backups).
- Cada carga junta sus días con los del campo que ya estaba, dentro de las 12 semanas: los Backups pierden alrededor del
  2.5 % de las filas viejas. Lo que sale de la ventana se cae.
- No viaja al servidor de mensajes (`FichaConsulta.SOLO_EN_EL_TELEFONO`).

**Los niveles** (`AbonosGestor.de`), contados en el teléfono contra hoy, en los últimos 84 días (hoy incluido):

| Nivel | Regla | Insignia | Texto |
|---|---|---|---|
| Te abona seguido | 2 días o más contigo | «$» en salvia sólida | «Te abonó 3 veces» · «Te abonó 2 de 5 veces» |
| Te abonó una vez | 1 día contigo | «$» con aro salvia | «Te abonó 1 vez» · «Te abonó 1 de 4 veces» |
| Seguido con gestor | Ninguno contigo, 3 días o más y el último hace 28 días o menos | «$» en secundario sólida | «Abonó 5 veces con gestor» |

- Probados hacia adelante con los 10 Backups del 16-nov al 12-dic (cuatro cortes, del 11-oct al 20-nov, y lo que pasó
  en los 14 días siguientes). Abonaron con gestor 50 %, 33 % y 45 %, contra 12 % del resto. Contigo, 22 %, 8 % y 3 %,
  contra 1 %.
- En la cartera de diciembre (329 clientes, al 11-dic): 7, 20 y 26.
- Por días y no por semanas: 34 de 255 clientes tienen más días que semanas con abono, y el texto dice «veces».
- La ventana se mueve sola cada día: un cliente sube o baja de nivel sin otra carga.

**El renglón nuevo**, solo en las listas sin la zona en la primera línea (la de una zona y las que van por zona: los
filtros de «Todos» y los vencidos). Necesita `Gala.CIFRAS_EN_RENGLON`:
- Primera línea: el nombre y, a la derecha, el pago requerido en serif de 20 sp (`crgfRequerido`). Va por su línea base.
- Segunda: el número y, a la derecha, los días de atraso en 12.5 sp (`crgfDias`, secundario).
- Tercera: a la izquierda, lo de siempre (SIN WHATSAPP, SIN DEUDA, la marca de hoy, la nota del filtro, ACTUALIZADO o
  el día del último mensaje). A la derecha (`crgfCifras`, `AbonosGestor.derecha`), en este orden:
  1. las cifras viejas: «Cifras de hace 8 días» (ámbar), o «Cifras sin fecha»: el requerido de arriba puede no ser el
     de hoy;
  2. su nivel: «Te abonó 2 de 5 veces» (salvia, semi), «Abonó 5 veces» (tinta, semi) «con gestor» (secundario);
  3. su último abono del banco: «Abonó $300 hace 9 días» (tenue), en rosa con más de 30 días;
  4. nada.
- Cada texto tiene su forma corta («Te abonó 2 veces», «Abonó 5 veces», «Abonó hace 9 d», «Cifras de hace 8 d»). Va la
  larga si cabe junto a lo de la izquierda en su forma más corta («ACTUALIZADO» sin su día). Lo de la derecha nunca se
  recorta; luego, «ACTUALIZADO · hasta mié 18» si aún cabe.
- Con «Sin deuda» vigente o liquidado: ni requerido, ni días, ni lo de la derecha (como lo del banco desde la v499).
- La línea de la campaña (v551) sigue debajo.
- En las demás listas («Todos» de la A a la Z, CONVENIOS en «Todos», «Por completar»), el renglón de la v554 con la
  insignia.

**La insignia «$»** (`crgfInsignia`, en `crgfJoyaCaja`):
- Abajo a la derecha de la joya, por fuera (19 dp y un aro de 2 dp del color del renglón ya resuelto, con el tinte de su
  marca si lleva).
- En todas las listas, con nivel y sin liquidar. También sobre la palomita de ACTUALIZADO o de «Sin deuda».
- El color nunca va solo: el texto de la derecha lo dice en el renglón nuevo, y TalkBack siempre.

**El filtro «Abonan con gestor»** (`ClientesGala.Filtro.ABONAN`, junto a «Todos»):
- Deja a los que tienen nivel, sin liquidados.
- En una zona, dos grupos: «TE ABONAN» (te abona seguido y te abonó una vez) y «CON OTROS GESTORES», con «N clientes · en
  12 semanas».
- En «Todos», por zona. Dentro de cada grupo o zona, más días contigo primero, luego más días en total; el A–Z desempata.
- Buscando, de la A a la Z como los demás filtros.
- Vacío: «Nadie abona con gestor» y de dónde sale.

**TalkBack** lee su nivel («te abonó 2 de 5 veces en 12 semanas») y, si es lo que se ve, su último abono.

**Sin el dato** (antes de la primera carga), ni insignia ni nivel, y el filtro sale en 0. El renglón nuevo sí, con el
requerido arriba y el último abono a la derecha.

**Interruptor:** `Gala.ABONOS_EN_LISTA` en false = el renglón, la joya y la fila de filtros de la v554 tal cual. Un filtro
«Abonan con gestor» guardado (Seguir en la lista) abre «Todos».

**Lo que no hace:** escribir el campo, decir montos de los abonos a otros gestores ni quién fue, ni cambiar el generador de
mensajes.
