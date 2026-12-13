# Archivos del banco → Firebase

Cómo se leen los archivos que baja el handheld del banco y qué campo del
cliente sale de cada columna. La app no los lee (el importador se retiró en
la v415): los procesa quien trabaja en el repo y escribe en Firebase **solo
con el OK de Angel**. Las reglas generales siguen en CLAUDE.md §10; esto es
el mapeo de columnas, comprobado el 6-oct-2026 contra lo que ya estaba en
`angel-2-94735` (no se dedujo de los nombres). Qué es cada tabla y cada columna, aunque no vaya a
Firebase: `tablas-del-banco.md` (8-dic, con las cifras cotejadas contra la PAX).

## Los tres archivos

Los tres son SQLite en Base64 dentro de un `.txt`. Se decodifican a un
archivo aparte y se abren en solo lectura (`?mode=ro`).

| Archivo | Qué es | Cómo se reconoce |
|---|---|---|
| `Backup.sqlite-NN.txt` | La cartera asignada al gestor (~200 clientes) | `ListaClientes`, `Cliente_CreditoCU`, `PedidoRefCU`, `RefPersoCobza` |
| `AdnPock7.sqlite-NN.txt` | **La ruta del día** (~25 clientes) con sus fichas completas | `TARutaDinamica` y `Cliente_CreditoCU` con el mismo número de filas |
| `MIC.sqlite-NN.txt` | La actividad del handheld: gestiones, abonos, tareas | `ClustersAsignados`, `Movtos_Cobranza`, `Retroalimentacion` |

`MIC.ClustersAsignados.fechaCarga` dice cuándo se cargó la ruta y
`clusterId`, de qué cluster es. Tiene que ser el mismo `fiClusterId` de
`AdnPock7.TARutaDinamica`. Si no coinciden, el AdnPock7 es de otro día.

## La llave

`numCliente` = `#` + `fiPaisCU`(2) `-` `fiCanalCU`(2) `-` `fiSucursalCU`(5)
`-` `fiFolioCU`(7), con ceros a la izquierda: `#01-01-08624-0084952`.
**Cada cartera tiene su historia.** La de García (`cobrador-5be5f`, 7-oct)
trae el `numCliente` en cinco formatos: `1-1-4802-61147` (con guiones, sin
ceros), `0139027205856` (todo junto: país 2, canal 2, sucursal 5 y el folio
sin ceros), `01-01-00259-0049368` (con ceros, sin `#`) y más. Para casar
con el banco se traducen todos a (país, canal, sucursal, folio) **sin
reescribirlos**; los clientes nuevos van en el formato de arriba. En la
misma cartera hay clientes repetidos con dos formatos (uno capturado por el
gestor, con zona; otro importado, sin zona): las cifras van a los dos y
`ordenRuta` solo al que tiene zona. `C-001`… son capturas a mano y no casan
con nada.

**El `#` va.** Sin él no casa ningún cliente (le pasó a
`referencias-banco.py` hasta el 6-oct). Algunas tablas escriben las columnas
en minúsculas (`fifolio` en `IndicadoresSimpliRoute`).

## Capa del banco (de `PedidoRefCU` y `Cliente_CreditoCU`)

`PedidoRefCU` trae **una fila por crédito**. Las columnas que terminan en
`CU` son del cliente y se repiten igual en cada fila.

| Campo | Columna | Regla |
|---|---|---|
| `pagoRequerido` | `PedidoRefCU.fnPagoReqCU` | Ya es del cliente y se repite en cada crédito: no se suma `fnPagoReqCU`. Es la suma de `fnPagoReq` de sus créditos **vencidos** (`fiIndVencida` 1): 47 de 47 en el AdnPock7 del 9-oct. Un crédito no vencido no cuenta, aunque traiga `fnPagoReq`. Si viene en 0 con un crédito no vencido que sí trae cifra, el PAX **sí** enseña un requerido, pero no es exacto: el 9-oct el crédito decía $290 y el PAX $291. Se escribe el 0 del banco, se avisa con el nombre y el gestor captura la cifra del PAX; no se suma por cuenta propia. **En las cargas siguientes esa cifra del PAX se conserva** mientras el banco siga dando 0 con crédito no vencido, aunque su dato sea más nuevo (11-oct: $3,422 y $291) |
| `pagoSugerido` | `Cliente_CreditoCU.fnPagoSugerido` | Tal cual |
| `diasAtraso` | `PedidoRefCU.fdFecPrimRecAtr` | Fecha del dato − el `fdFecPrimRecAtr` **más antiguo** de sus créditos (CLAUDE.md §10) |
| `fechaUltAbono` | `PedidoRefCU.fdFechaUltAbonoCU` | AAAA-MM-DD. Si viene vacía, la `fdFechaUltAbono` más reciente de sus créditos |
| `importeUltAbono` | `PedidoRefCU.fnImporteUltAbono` | El mayor de los créditos cuya `fdFechaUltAbono` es esa fecha |
| `pagoFecha` | La fecha del dato (abajo) | **Va siempre junto con requerido, sugerido y atraso** |

**`pagoFecha` es la fecha de las cifras, y se escribe con ellas.** La hoja
Mensaje la compara con el último día de pago (`_msgReponerPagos` en
`www/index.html`): si es vieja, no rellena las cifras y avisa «Las cifras
guardadas son del … y ya cruzó el día de pago». Escribir cifras nuevas sin
mover `pagoFecha` las hace pasar por caducadas: el 6-oct quedaron así 33
clientes y se arreglaron el 7.

**El banco solo gana si su dato es más nuevo.** La app también escribe
requerido, sugerido y `pagoFecha` = hoy cuando el gestor captura las cifras
del PAX en la hoja Mensaje (`pagosAGuardarIA`). Por cliente: si la fecha
del dato es **mayor** que su `pagoFecha`, se escriben las cifras; si es
igual o menor, no se tocan. **v506:** el lector del Bluebird también escribe
requerido, sugerido y `pagoFecha` = hoy desde la ficha (`LecturaPax.aGuardar`);
con Atraso $0 deja `diasAtraso` en 0 y, si debe, deja los días que había con
`diasFecha` = la fecha de la que son. **Al escribir `diasAtraso`, se borra
`diasFecha`**: si se queda, la ficha diría que los días son de antes.
**v507:** con atraso, el Bluebird calcula los días (sugerido − requerido =
pago semanal; atraso ÷ pago semanal = pagos atrasados; con el día de pago) y
deja `diasCalculados` = true. **Al escribir `diasAtraso`, también se borra
`diasCalculados`.** Antes, si el cliente tiene `diasCalculados` y su
`pagoFecha` es la fecha del dato, **se comparan los días calculados con los
del banco y se le avisan a Angel las diferencias**: así se comprueba el
cálculo (un cliente con más de un crédito puede dar menos días). Con requerido
y atraso en $0 también marca `sinDeudaHasta` (como la ficha).
`sinDeudaHasta` (v458) lo escribe la ficha y
no se toca nunca.

**v536:** el Bluebird guarda además lo que leyó y no tiene campo propio. **La carga del banco no los toca nunca.**

- **`cifrasPax`:**
  - `f`: la fecha;
  - `r`: el requerido de esas cifras;
  - las que leyó de `atraso`, `moratorios`, `liquidar` y `semanal`.

  La ficha solo lo enseña si `f` es la fecha de las cifras (`fechaDato`, o `pagoFecha`) y `r` es el `pagoRequerido`
  de ahora. Si la carga escribe cifras nuevas, deja de verse solo.
- **`campanaPax`:**
  - `f`;
  - los planes de su campaña, `planes: [{n, t, i, s, p}]` (nombre, total, inicial, semanal, plazo);
  - o `sin: true` si la PAX dijo que no tiene planes de pago.

  La ficha lo enseña con su fecha y avisa a la semana.

- **El último abono no retrocede.** Si el banco trae una `fechaUltAbono`
  más vieja que la que ya tiene el cliente, no se tocan ni la fecha ni el
  importe.
- **Requerido negativo** (pagó de más) se escribe como viene; la lista de
  la ruta lo enseña como «Sin cifra».
- **Fecha sin importe no es pago.** Si el importe sale en 0, no se tocan
  `fechaUltAbono` ni `importeUltAbono`: se queda el último abono real. El
  banco a veces pone la fecha de una gestión con $0.
- **Fecha del dato:** en el Backup, `ListaClientes.fdFechaInsercion` del
  cliente (comprobado el 7-oct: entre el Backup del 6 y el del 7, las
  cifras de un cliente solo cambiaron cuando cambió su fecha de inserción;
  176 de 187 traían fecha y cifras iguales). El Backup no trae
  `DatosTelefonoCliente`: el teléfono de un cliente nuevo que solo viene ahí
  sale de `fcTelefono`/`fcTelCel`. En el AdnPock7 no hay `ListaClientes`: se usa la
  `fechaCarga` de `MIC.ClustersAsignados`.
- Un crédito nuevo (`fdFechaSurt` reciente) cambia de golpe requerido y
  atraso. No es un error: el cliente refinanció.

## La ruta del banco (de `AdnPock7.TARutaDinamica`)

| Campo | Columna |
|---|---|
| `ordenRuta` | `fiOrden` (coincide con `fiOrdenCustom`) |
| `rutaBloque` | Un número que sube en cada carga (1, 2, …) |

**Solo las filas del cluster de la carga más nueva.** Si en el día cargan
una segunda ruta, el AdnPock7 trae la nueva y restos de la anterior: el
6-oct a las 14:19 traía 25 filas del cluster 17 y una del 16 con
`fiOrden` vacío. La ruta es `fiClusterId` = el `clusterId` con la
`fechaCarga` más reciente de `MIC.ClustersAsignados`, y `fiOrden` no vacío.

Kotlin no filtra por bloque. Por eso, **en la misma escritura** que pone la
ruta nueva, se borran `ordenRuta` y `rutaBloque` de todos los que los
tenían y ya no van. Si no, se mezclan dos días (ver `_rutaListaAJson` en
`www/index.html`).

**La numeración es la del banco, aunque no empiece en 1.** El 9-oct la
ruta de García (cluster 12) venía del 2 al 26: el 1 lo ocupa un cluster
`999` con un solo cliente, el mismo en todos sus archivos y ya gestionado
(`fiStatus` 1). El `999` no es la ruta del día y no se carga. `ordenRuta`
sigue siendo `fiOrden`, para que el número coincida con el del PAX.

**Solo se crean los clientes de la ruta.** Un cliente del Backup que no
está en Firebase puede ser uno que el gestor borró a propósito (ya liquidó,
lo reasignaron): el 7-oct se crearon 4 de García fuera de la ruta y el 9
él ya había borrado a uno. Los de fuera de la ruta se enlistan y decide el
gestor.

## Cliente de la ruta que no existe en Firebase

Se crea como `tipo: 'ruta'` con lo mismo que traen los demás:

| Campo | De dónde |
|---|---|
| `nombre` | `fcNombre fcAPaterno fcAMaterno` de `Cliente_CreditoCU`, con la `n` entre mayúsculas → `Ñ` |
| `telefono` | El más reciente de `DatosTelefonoCliente.fiNoTel`; luego `fcTelefono` (con `fcCteLada` si trae 7); luego `fcTelCel` |
| `domicilio` | `fcCalle fcNoExterior fcNoInterior` |
| `domLat` / `domLng` | `fcLatitud` / `fcLongitud`. Si vienen en 0 no se ponen |
| `diaPago` | `fiDiaPago` (1 = Domingo … 7 = Sábado), con el nombre del día |
| `zona` | Ver abajo |
| `notas` | `Importado del respaldo del MIC (AAAA-MM-DD)` + salto + `Atraso en el banco: N periodo(s)` con `fiSemAtr` |
| Fijos | `cuotaSemanal 0`, `deudaTotal 0`, `pagoInicial 0`, `numeroPagos 1`, `pagosRealizados 0`; `fechaInicio` y `pagoFecha` = fecha del dato; `creadoEn` en ISO |

Más la capa del banco y la ruta, como arriba.

**Parada sin pedidos.** A veces una parada de la ruta trae su ficha en
`Cliente_CreditoCU` pero ninguna fila en `PedidoRefCU` ni en `RelacionCob`,
y `fiDiaPago` en 0 (9-oct: una de 23). Se crea igual, con su orden y **sin
cifras** —la ruta la enseña como «Sin cifra»— y la nota lo dice: «En la
ruta del banco sin pedidos ni cifras en el archivo». Si no se crea, la ruta
queda con un hueco en la numeración.

## La zona: colonia y luego grupo

La zona de trabajo **no** es la colonia del banco tal cual. Las colonias se
juntaron en grupos con Ajustes → Zonas (`www/agrupar-zonas.js`: mínimo 10
clientes por grupo, máximo 1500 m de diámetro, el grupo se llama como su
colonia más grande). El grupo **reescribió `zona`** y no dejó rastro de la
colonia en Firebase. Para un cliente nuevo:

1. **La colonia sale de `Cliente_CreditoCU.fcColonia`**, no de
   `RelacionCob.fcColonia`. A veces difieren: el 6-oct un cliente decía
   TAMATAN en `RelacionCob` y SIMON TORRES en su ficha, y la ficha es la que
   coincide con la zona de los demás clientes. Tampoco se usa `fiZonaGeo`:
   no es la colonia.
2. Se normaliza: mayúsculas, sin acentos, sin prefijos (`AMPLIACION`,
   `FRACC`, `COL`, `EJ`, `BARR`…).
3. Se busca esa colonia entre los clientes que **ya están** en Firebase
   (con el Backup a la mano: su `fcColonia` contra su `zona`). Si casi todos
   están en un grupo, el nuevo va a ese grupo. Si la colonia es la que da
   nombre a una zona, va a esa zona. **Si hay empate** entre zonas, decide
   la distancia del cliente al centro de cada zona empatada (`metros` y
   `centrosDeZona` de `agrupar-zonas.js`), y solo entre esas: la zona más
   cercana de toda la cartera no cuenta si su colonia no tiene precedente
   ahí. En carteras con zonas encimadas (García: radios de más de 4 km) la
   distancia sola engaña.
4. Si la colonia no tiene precedente, se corre `proponerGrupos` de
   `www/agrupar-zonas.js` en node, con la cartera y el nuevo en su colonia, y
   se ve a qué grupo lo manda. Si no cae en ninguno (está lejos de todo), se
   queda con su colonia como zona propia **y se avisa**. Nunca se inventa
   un nombre ni se deja en "Sin zona" a alguien que trae colonia.

## Teléfono de los clientes que ya existen

`DatosTelefonoCliente` (la tabla con `fdFechaUltimaAct`) **solo viene en el
AdnPock7**: el Backup trae nada más el fijo y el celular de la ficha. Por eso
la cartera importada desde Backups quedó con el número de la ficha y no con
el más reciente. Angel probó los números el 13-oct: **el bueno es el más
reciente de esa tabla.**

En cada carga, a las paradas que ya existen: si el número más reciente de la
tabla no es su `telefono`, se cambia, y el anterior queda en `notas`
(«Tel. anterior: 834 … (cambiado al del banco el …)»). No se toca si el
gestor lo cambió en la app desde la carga anterior. El 13-oct, con 24
AdnPock7 de Angel (19-sep a 12-oct, 416 de 726 clientes con ruta): 392 ya
tenían el más nuevo y 16 se cambiaron. El AdnPock7 de otro gestor (se ve en
`fcEmpNumRutas`) no se usa para esta cartera.

**Teléfono vacío o `0000000000`** (la cartera de García tenía 344): se llena
con el más reciente de la tabla si el cliente salió en alguna ruta; si no,
con el de su ficha del Backup (fijo con lada, o celular). No lleva nota
porque no había número. 13-oct, García: 34 por la tabla, 23 por la ficha.

## Coordenadas fuera de la región

Antes de escribir, buscar clientes con `domLat`/`domLng` fuera de Victoria
y Jaumave (latitud 22.5–24.5, longitud −100 a −98.5). Salen de convertir
la dirección escrita en coordenadas («Argentina mz89» cayó en Argentina) y
arrastran el centro de su zona: el 9-oct el de Adolfo López Mateos de
García quedaba a 216 km. Si el banco trae una coordenada del cliente
dentro de la región (la del domicilio de origen 15, ver abajo), se pone esa; si no, se **borran** las
coordenadas (un punto imposible es peor que ninguno). Nunca `0.0`.
El 9-oct: 2 corregidas con las del banco y 12 borradas, con el OK de Angel.

**De dónde sale la ubicación: `MultiDomicilios` (AdnPock7), no la ficha.** El Backup del 7-dic
también la trae, con toda la cartera asignada (412 domicilios de 193 clientes; 110 con origen 15).
Los 69 domicilios de los clientes de la ruta eran iguales en los dos archivos (coordenada y origen).
El banco guarda varios domicilios por cliente (`fcCalle`, `fcNumeroExt`,
`fcColonia`, `fcReferencias`, `fcLatitud`/`fcLongitud`, `fiOrigenUbicacion`,
`fdFechaInsert`, calles de los lados `fcCalleFrontal`/`Izquierda`/`Derecha`).
La coordenada de `Cliente_CreditoCU` **salta entre esos domicilios** de un
archivo a otro, incluidos registros de prueba, así que no sirve para decidir.
- Se toma el de **`fiOrigenUbicacion` = 15**: es el que trae referencias y
  calles de los lados (se ve levantado en campo; el significado oficial de
  los códigos no se conoce). Si hay varios, el de `fdFechaInsert` más reciente.
- **Nunca uno con `fcReferencias` = «TESTPUSH»** (orígenes 19, 22 y 23; el 7-dic, también 9 y 20):
  son de prueba y a veces traen otra calle («Calle Alvaro PErez y PErez 179»
  contra el real «Alfonso Pérez 483, casa azul enfrente del kínder»).
- Sin domicilio de origen 15, la coordenada no se toca.

Error del 13-oct: con la regla anterior («la ficha la movió más de 100 m»)
se cambiaron 12 coordenadas de Angel. Revisadas contra `MultiDomicilios`,
6 habían ido a otro domicilio o a uno de prueba y se regresaron; 3 quedaron
bien; en 3 la ubicación ya era la de campo pero el texto de la app venía de
un TESTPUSH o de otra dirección, y se cambió el texto (con el OK de Angel).

**Las paradas de la ruta sin coordenada se llenan** con la del domicilio de
origen 15 (el mapa de Hoy → ruta del banco las lee de `domLat`/`domLng`):
solo si están vacías, nunca 0, nunca fuera de la región; si el banco no
trae, se queda vacía y se avisa. 12-oct, García: 10 llenadas (con la ficha,
antes de esta regla).

**Una coordenada que ya existe se cambia** solo si está a más de 100 m del
domicilio de origen 15 más reciente, el gestor no la cambió en la app desde
la carga anterior y **la calle es la misma** que la del texto de la app. La
anterior queda en `notas` («Ubicación anterior: lat, lng (cambiada a la del
banco el …, N m)»). Menos de 100 m no se toca: «Dónde pararme» usa 150 m.
Si la calle es otra, se mira a qué domicilio del banco corresponde el pin
de la app (a menos de 30 m):
- **Es un TESTPUSH** → se cambian coordenada y texto al de origen 15 (el
  importador tomó un registro de prueba). 13-oct, Angel: 13.
- **Es otro domicilio real** (orígenes 3, 4, 6, 8, 13: sin referencias) →
  no se toca; puede ser que se cambió o que es su trabajo. Lo decide el
  gestor. 13-oct, Angel: 20 que se quedaron como estaban.

`fdFechaInsert` **no es la fecha de captura**: el banco la renueva al bajar
los datos (el mismo `fcIdDomicilio` sale con fechas distintas en dos
archivos). No sirve para decir cuál domicilio es más nuevo.

**El domicilio de texto no se cambia en automático.** `fcCalle` viene
cortado a 25 letras, a veces sin número o con «UNDEF»; el más nuevo del
banco no siempre es mejor que el de la app. Se enseña la lista al gestor;
si lo cambia, el anterior queda en `notas` («Domicilio anterior: …»).
Excepción: si el pin de la app ya está en el domicilio de origen 15 y el
texto es otro, se pone el texto de ese domicilio (calle y número; si no
trae número, se le agrega la colonia; «Unnamed Road» se quita). 13-oct,
Angel: 11, con su OK.

## Referencias

`herramientas/referencias-banco.py` (tabla `RefPersoCobza`). Las reglas
están en su encabezado. Solo se escribe `clientes/<k>/referencias`, que no
viaja al servidor de mensajes (CLAUDE.md §11).

## Campañas y ofertas

- **Los montos de las campañas y ofertas no vienen** en los archivos: las tablas de
  planes y promociones (`CatPlanesActivos`, `PromocionesCte`, `PlanesPagoDetalle`,
  `PromesaPago`…) llegan vacías. La oferta se captura a mano desde la PAX. (No
  confundir `PlanesPagoDetalle` con `DetallePlanPago`, que sí trae datos: abajo.)
- **`AdnPock7.MarcasPlanes`** (`regularizacion`, `liquidacion`, `reestructura`,
  `planesDisponibles`, una fila por cliente) **son las campañas que el gestor ya
  aplicó**, no las que tiene disponibles (Angel, 23-oct). Solo trae clientes de la
  ruta. El 13-oct: 17 filas de 29 clientes de la ruta, 5 con regularización y 4 con
  liquidación (esos 4 también con regularización). La app no las lee.
  `planesDisponibles` es el número que la PAX enseña en «Planes de pago N disponibles»: casó en 13
  de 14 clientes el 7-dic. Dice cuántos planes hay, no cuáles ni sus montos.
- **Los planes ya registrados están en `Backup.DetallePlanPago`**, una fila por cliente
  (en el `AdnPock7`, el de la ruta). `fcDescripcion` `REGULARIZACION` (`fiTipoPlan` 2)
  o `LIQUIDACION` (5). Por `fiStatus` hay dos clases:
  - **0 · recién registrados, sin plazo:** el total (`fnTotalAPagar`) y la fecha
    (`fdFechaInicio`, `fdFechaProxPago`); `fiPlazo` 0, `fdFechaFin` `1901-01-01`, sin
    pagos ni bonificación.
  - **1 y 3 · en semanas:** `fiPlazo`, `fnAbonoSemanal`,
    `fnBonificacion{Capital,Interes,Moratorios,Total}`, `fnPagosAcumulados`,
    `fnMontoRestantePlan` (= total − acumulado), `fdFechaProxPago` y `fdFechaFin`.
  - `fcOrigen`: `iPad`, `REGIONAL` o `CALLCENTER`.
  - El 13-oct había 13 en la cartera (11 de regularización y 2 de liquidación): 9 sin
    plazo, con fecha del 11 al 18-oct, y 4 en semanas, que empezaron en agosto y
    septiembre. Solo 1 estaba en la ruta: uno en semanas, con todas las marcas de
    `MarcasPlanes` en 0.
- **La gestión del convenio sale en el MIC.** `GestionesHist.montoConvenio` y
  `Movtos_Cobranza.fiImpConvenio` son el `fnTotalAPagar` del plan, con `idVisita` 11 e
  `idAccion` igual al `fiTipoPlan`. En el catálogo `Accion_Gestion`, 11/5 es
  `LIQUIDACION` y 11/10 es `REGULARIZACION`; el 11/2, que es el que se usa, no viene en
  el catálogo. Del 7 al 13-oct hubo 10 gestiones de 8 clientes, los 8 con un plan sin
  plazo y ninguno de la ruta.
- `Backup.HistorialGestiones` (desde 2021): `fcAccion` `LIQUIDACION` en 23 gestiones
  de 7 clientes, ninguna con `REGULARIZACION`; 53 `fcObservaciones` las mencionan.
- `AdnPock7.CatPregRegularizacion` son las 12 preguntas del cuestionario de
  regularización del handheld: por qué no ha podido pagar, si puede pagar el
  requerido en 1 o 2 exhibiciones, dónde y cuánto por semana. Las respuestas no
  vienen.
- `IndicadoresSimpliRoute.fitipocampania` (0/1) **no dice quién tiene campaña**: el 7-dic la
  traían en 1 el 68 % de los que la PAX enseñó con campaña y el 68 % de los que no.
- `Movtos_Cobranza.fnBonificacion` no es de campaña: es el descuento por liquidar en ese momento
  (`fnPagando` + `fnBonificacion` = `fiSaldoActual`, 41 de 41), como en `PedidoRefCU`.

## Abonos a gestor (de `HistorialGestiones`, v555)

`clientes/<k>/abonosGestor = {f, dias: {"AAAA-MM-DD": 1|0}}`: los días con abono a gestor
de las últimas 12 semanas. La app lo lee para la insignia «$», el renglón de la zona y el
filtro «Abonan con gestor» (PLAN-GALA.md §68); nunca lo escribe. Lo arma
`herramientas/abonos-gestor.py`:

- `idGestion` 1 (ABONO) con `fiMedio` 1 (gestor de cobranza), por `fdFechaGestion`.
- 1 si lo registró el dueño del handheld del Backup (`fcNumEmpleado` = `Empleado.fcEmpNo`);
  0 si fue otro gestor. Un día con dos abonos va una vez, en 1 si alguno fue suyo.
- `f` es la fecha del dato (la más reciente de `ListaClientes.fdFechaInsercion`). Solo
  van los 84 días que terminan ahí.
- **Se juntan con los días que ya estaban** (los Backups pierden alrededor del 2.5 % de
  las filas viejas): un día queda en 1 si alguno lo dice. Si no queda ningún día, el campo
  se quita (`null`).
- Varios Backups se juntan, pero del mismo handheld: «tuyo» es del dueño del Backup. Con
  dos dueños distintos, la herramienta se detiene.
- La llave se casa como siempre (arriba): cada formato del `numCliente` a (país, canal,
  sucursal, folio), y un repetido lo recibe en las dos llaves.
- Sin números de empleado ni importes, y no viaja al servidor de mensajes.

```
python3 -I herramientas/abonos-gestor.py --resumen Backup.sqlite-NN.txt …          # solo cuentas
python3 -I herramientas/abonos-gestor.py --clientes clientes.json --salida /fuera/del/repo/abonos.json Backup.sqlite-NN.txt …
```

Solo imprime cuentas: cuántos casan, los tres niveles y cuántas rutas cambian. El PATCH
trae las llaves y se queda fuera del repo; se manda con los pasos de abajo. Con los Backups
del 16-nov al 12-dic, al 11-dic: 7 te abonan seguido, 20 te abonaron una vez y 26 abonan
seguido con otros gestores, de 329 clientes de diciembre.

## Antes de escribir

1. Bajar `clientes` completo y guardarlo: es la copia para revertir. Si
   hay una copia de la escritura anterior, compararlas: lo que cambió en
   medio lo hizo el gestor en la app (clientes borrados, cifras capturadas)
   y no se pisa.
2. Enseñar a Angel cuántos casan, cuántos son nuevos y qué cambia.
3. Con su OK, volver a leer y comparar contra la copia. Si algo cambió
   mientras tanto, no se escribe.
4. Un solo `PATCH` multi-ruta sobre `clientes` (es atómico).
5. Leer de vuelta: órdenes 1…N sin huecos, ningún campo cambiado fuera de
   los previstos.
