# Tablas del banco: qué es cada cosa

Qué trae cada tabla de los tres archivos del handheld y qué significa cada columna que importa.
`archivos-del-banco.md` dice qué campo del cliente sale de cada columna y cómo se escribe en Firebase;
aquí va todo lo demás. Se armó el 8-dic-2026 con los archivos `_23` de Angel (Backup, MIC y AdnPock7
del 7-dic). Las cifras se cotejaron, cliente por cliente y el mismo día, contra lo que el Bluebird
leyó en la PAX el 5 y el 7-dic. Los indicadores de riesgo y segmento de `Cliente_CreditoCU` y
«Backup: quién abona» se leyeron el 13-dic con 10 Backups, con fecha del dato del 16-nov al 12-dic.

**Aquí no va ningún dato de clientes:** solo tablas, columnas, códigos de catálogo y cuentas. Al
abrir los archivos se cuenta y se compara. Nunca se imprimen:
- nombres, ni números de cliente, de crédito o de empleado;
- teléfonos, domicilios ni coordenadas;
- CLABE, tarjetas ni cuentas de cargo;
- textos libres (`fcObservaciones`, `observaciones`, `fcObsUltGest`, `Eventos.extra`);
- llaves y contraseñas (`SeguridadLlaves`, `RegistroPassword`, los tokens de `Empleado`).

Qué tan seguro es cada significado:
- **PAX n/m**: igual a la cifra de la PAX del mismo cliente el mismo día, en n de m clientes. Los que
  no casan cambiaron durante el día: el Backup es de la mañana y la PAX se leyó después.
- **cuadra n/m**: una cuenta entre columnas que da igual fila por fila.
- **por cómo se porta**: lo dicen las cuentas de varios Backups (qué cambia de una foto a otra, con
  qué va cada valor). El banco no lo ha confirmado.
- **por el nombre**: lo dicen el nombre o los valores; no se comprobó.
- **no se sabe**.

## Para leerlos

- **El cliente:** la llave es (país, canal, sucursal, folio) `CU` (ver `archivos-del-banco.md`).
  Esos 16 dígitos son los que recibe la búsqueda de la PAX.
- **El crédito:** la llave es (`fiCanal`, `fiSucursal`, `fiNoPedido`): el canal y la sucursal donde
  se dio, que pueden no ser los del cliente. Por esa llave casan con `PedidoRefCU` las tablas de
  crédito: `AbonoDigital`, `DetallePedido`, `PedidoCreditoTarjeta`, `DomCredHipotecario` y
  `PedidosAguantame`.
- **La ficha vieja de tienda:** (`fiNgcioId`, `fiNoTienda` o `fiTienda`, `fiClienteId`,
  `fiDigitoVer`). Viene en varias tablas y no hace falta.
- **Valores vacíos:** la fecha `1901-01-01` es vacío; en los puntajes, `-99` y `-100` son «sin dato».
- **Montos:** en pesos con centavos, salvo `RelacionCob`, que va en centavos.
- **Días:** `fiDiaPago` va de 1 = domingo a 7 = sábado.
- **El número de la gerencia** es el de `Eventos.gerenciaId`. Se repite en `fiDiaRuta`, `fiTranNo`
  y `fiFactord4`: ahí no es un día ni una transacción.
- **El canal del número del cliente** (`fiCanalCU`) se lee en `AdnPock7.CatCanales`:

  | Canal | Qué es |
  |---|---|
  | 1 | Elektra |
  | 9 | Agencia de Credimax |
  | 10 | Gigante |
  | 11 | Milano |
  | 20 | BAZ Servicios Financieros |
  | 27 | Karele / Italika |
  | 33 | Bossa |
  | 39 | Presta Prenda |
  | 51 | Micronegocio |

- **El producto de cada crédito** (`fiUnidadNegocio`) se lee en `AdnPock7.CatProductoPedido`, por
  `FiUnidadNegocio`. En la cartera del 7-dic, los más comunes:

  | Código | Producto | Créditos |
  |---|---|---|
  | 52 | Tarjeta Azteca | 103 |
  | 4 | Préstamos personales | 88 |
  | 289 | Renovación de préstamo personal | 57 |
  | 0 | Comercio: electrónica, línea blanca y muebles | 41 |
  | 575 | Préstamo personal – Empleo | 41 |
  | 184 | Telefonía Credimax | 36 |
  | 34 | Motocicletas | 35 |
  | 83 | Préstamos personales menores | 28 |

  Además, 437 son reestructuras, y 450 y 458 son restituciones.
- **El nombre de la tienda** de casi todas las sucursales viene en `AdnPock7.Tienda_CR`.

## Las cifras de la PAX, columna por columna

| La PAX dice | Sale de | Seguro |
|---|---|---|
| Requerido | `PedidoRefCU.fnPagoReqCU`. Es igual a Σ `fnPagoReq` de los créditos vencidos y a `Cliente_CreditoCU.fnReqCredimax` | PAX 39/57 |
| Sugerido | `Cliente_CreditoCU.fnPagoSugerido` | PAX 39/57 |
| Atraso | `fnSaldoAtrasadoCU`, que es Σ `fnSaldoAtrasado` | PAX 39/57; en la pantalla de atraso, 37/44 |
| Moratorios | Σ `fnMoratorios` | PAX 40/57 |
| «Pago semanal», en la pantalla de atraso | Σ `fnAbonoPagoPunt`. Es el **pago puntual**, no el normal (`fnImportePrimerAbono`) | PAX 41/44 |
| Pagos atrasados | `fiPerAtrasoCU`. Es igual al mayor `fnPerAtraso` y a `Cliente_CreditoCU.fiSemAtr` | PAX 39/44 |
| Pago para liquidar | Casi Σ `fnPagando` | Exacto en 19/57. En los demás, la PAX da de 0 a 1.2 % más; parece el interés de los días que pasaron |
| «Cantidad recomendada: mayor a $X», en Otra cantidad | El 20 % del requerido, nunca menos de $50. Es `ParametroCobranza` 7261, «Porcentaje de cobranza» = 0.20 | PAX 712/716 lecturas |

## Las cuentas que cuadran

**Por crédito** (las 555 filas de `PedidoRefCU`):

| Cuenta | Qué es | Cuadra |
|---|---|---|
| `fnPagoReq` = `fnSaldoAtrasado` + `fnMoratorios` | El requerido es lo atrasado más los moratorios | 555/555 |
| `fnSaldoActual2` = `fnSaldoActual` + `fnMoratorios` | El saldo con moratorios | 550/555 |
| `fnPagando` = `fnSaldoActual2` − `fnBonificacion` | Lo que liquida hoy, ya con el descuento por liquidar | 550/555 |
| `fnServAdic` = `fnSaldoActual` | La misma cifra, repetida | 550/555 |
| `fnSaldoOrig` = `fnMontocred` | Lo que se prestó | 521/555 |
| `fnBonifPagPunt` = `fnImportePrimerAbono` − `fnAbonoPagoPunt` | El pago semanal normal menos el puntual: el descuento por pagar a tiempo | 555/555 |
| `fnAtrasoConAS` = `fnPagoReq` | La misma cifra, repetida | 546/555 |
| `fiIndVencida` 1 | El crédito está vencido: los que tienen semanas de atraso | 533/555 |
| `fnSaldoAtrasado` ≈ `fnPerAtraso` × pago semanal | Las semanas atrasadas por lo que paga a la semana | 549/555 |
| `fnPagosReales` ≈ `fiNoPagos` × pago semanal | Lo que lleva pagado | 550/555 |

Los plazos van en semanas: `fiPlazo` 100, 154, 128… y `fiPeriodo` 1 = semanal (551/555).

**Por cliente:**

| Cuenta | Qué es | Cuadra |
|---|---|---|
| `fnSaldoActualCU` = Σ `fnSaldoActual` | El saldo de todos sus créditos | 197/199 |
| `fnImportePrimerAbonoCU` = Σ `fnImportePrimerAbono` | Su pago semanal normal | 197/199 |
| Sugerido = requerido + Σ `fnAbonoPagoPunt` | El requerido más un pago puntual de cada crédito | 187/199 |
| `fnCapPagoDisp` = `fnCapPagoTotal` − `fnCapPagoUtil` | Su capacidad de pago: la total, la que ya usa y la que le queda (puede ser negativa) | 199/199 |

## Backup: la cartera asignada

28 tablas: 25 con datos y 3 vacías (`PorcentajeGarantiaPlan`, `ProcesosFinado`, `TAMultigerencia`).
El del 7-dic traía 213 clientes, 199 con créditos, con datos del 2 al 7-dic según
`ListaClientes.fdFechaInsercion`.

**Clientes y créditos**

- **`ListaClientes`** (213): la lista asignada.
  - `fdFechaInsercion`: la fecha del dato (CLAUDE.md §10).
  - `fdFecUltGest` y `fiIdGestion`: la última gestión.
  - `fiStatusCte`: no se sabe.
- **`PedidoRefCU`** (555): un crédito por fila. Las columnas que terminan en `CU` son del cliente.
  Las cifras de la PAX y las cuentas están arriba. Además:
  - **El crédito:**
    - `fdFechaSurt` (cuándo se dio), `fnMontocred`, `fnEnganche`, `fiPlazo`, `fiNoPagos` (los pagos
      hechos) y `fdFechaPrimerAbono`.
  - **Su último abono:** `fdFechaUltAbono` y `fnImporteUltAbono`.
  - **Fechas de recibos:**
    - `fdFecPrimRecAtr`: el primer recibo atrasado. De ahí salen los días de atraso.
    - `fdFecProxRecFac`, por el nombre: el próximo recibo (del 1-nov al 16-dic).
    - `fdFechaUltVenc`, por el nombre: el último vencimiento (hasta 2030).
  - **Gestiones:**
    - `fiNumGest` y `fiNumGestSCob`, por el nombre: gestiones, y gestiones sin cobro.
    - `fiResUltGestion`: el código de la última gestión, con los mismos códigos que
      `HistorialGestiones.idGestion` (1 abono, 225 teléfono no confirmado, 209 sin contacto call
      center, 11 no puede pagar, 205 compromiso del call center…).
  - **Cargo automático:**
    - `fcCargoAutom` SI/NO: 46 créditos con SI.
    - `fcCtaCargoAut`: la cuenta. No se imprime.
  - **Por el nombre:**
    - `fiCteBuenFin` (29): compró en el Buen Fin.
    - `fnSobreprecio`: el costo del financiamiento.
    - `fnPContado` y `fnPCredito`: los precios de contado y de crédito (solo algunos).
  - **No se sabe:**
    - `fiStatusCob` (0, 3, 4, 6, 100), `fiInactividad` (0–9), `fiClasif` (0, 1, 2, 7) y
      `fiNoPromocion` (0 o 10).
    - `fnCredVarios`, `fnUltAbonoMora`, `fnSalContCre`, `fnPagosAIntereses`, `fiPerVencidos`,
      `fiPerCorrido` y `fnImporteUltPago`.
    - `fnIntereses`, que casi siempre es igual a los moratorios (34/57).
  - **Siempre en 0 o vacías:** las de IVA, las `…Itk`, `fnCuota`, `fnDevengado`, `fnReqxVencer` y
    otras.
- **`Cliente_CreditoCU`** (215): la ficha del cliente. 199 traen cifras. Los otros 16 vienen casi
  vacíos (`fiTipoCobCte` 2), y 14 de ellos no tienen créditos en `PedidoRefCU`.
  - Nombre, domicilio, teléfonos, coordenadas, CLABE y el empleado: no se imprimen. Teléfono y
    coordenadas, en `archivos-del-banco.md`.
  - **Cifras:** `fnPagoSugerido`, `fnReqCredimax` (= requerido) y `fiSemAtr` (= pagos atrasados).
    Las tres son PAX.
  - `fiDiaPago`: su día de pago.
  - **Su última gestión:**
    - `fcResUltGest` y `fdFecUltGest`: el resultado, en texto. El 7-dic: CLIENTE NO ESTUVO 95, SE
      CAMBIO DE DOMICILIO 51, ABONO 16, TELÉFONO NO CONFIRMADO 11, SE NIEGA A PAGAR 10…
    - `fcObsUltGest`: el texto libre. No se imprime.
  - **Capacidad de pago:** `fnCapPagoTotal`, `fnCapPagoUtil` y `fnCapPagoDisp` (cuadra 199/199).
  - **Esta semana:**
    - `fiCteAbonoSemanaAct` 1: su último abono es de esta semana (15/15).
    - `fiCteGestSemanaAct` 1: lo gestionaron esta semana (60/63).
  - `fnReqTDCCredimax`: el pago para no generar intereses (PNGI) de su tarjeta. Solo en los 2 que
    tienen `PedidoCreditoTarjeta`.
  - **Orden y gerencia:** `fiOrder` es igual a `fiOrdenTodos`; `fiDiaRuta` es la gerencia, no un día.
  - **Por el nombre:**
    - `fiPromesaConvenioAct` (2 con 2) y `fiConvenioVencido` (1).
    - `fiExisteBazDig` (164 de 215): tiene la app de Banco Azteca.
  - **Riesgo y segmento**, por cómo se porta. Son 10 Backups del 16-nov al 12-dic; 139 clientes
    salen en los dos meses, con 16 días de distancia de mediana y hasta 32. Cuánto predice cada uno
    está en «Backup: quién abona».
    - `fcNivelRiesgo` (G1, G2, G3, G11 a G19, vacío): **un grupo fijo, no el atraso.**
      - En los 139 no cambió en ninguno. En esos mismos, `fiSemAtr` cambió en 91.
      - G1, G2 y G3 andan en 15 a 17 días de atraso, con el mismo cumplimiento.
      - Ordena el trabajo de cobranza:
        - abonaron con gestor en las últimas 8 semanas: G1 36%, G2 39%, G3 65%;
        - tienen un «no puede pagar» o un «se niega» en 26 semanas: G1 49%, G2 55%, G3 73%.
      - Vacío: créditos nuevos y chicos (30% con `fiCreditoInmediato`), los que menos cumplen.
    - `fiGporgoSubSeg` (S1 a S8, 0 o vacío): **fijo, el tamaño del cliente dentro de su grupo.**
      - Son dos familias, S1 a S4 y S5 a S8 (casi todos G1).
      - En cada una, la mediana de `fnSegmentacionCte` baja del primero al cuarto: S1 136 mil → S4
        23 mil; S5 138 mil → S8 19 mil. Los rangos se enciman.
      - El 0 son casi los mismos clientes chicos y nuevos sin `fcNivelRiesgo`.
    - `fcNivelLeal` (Bronce, Plata, Oro, vacío): **fijo, el cliente valioso.**
      - Mediana de `fnSegmentacionCte`: Bronce 54 mil, Plata 83 mil, Oro 167 mil.
      - Solo 27 de 329 la tienen en diciembre.
    - `fcetiquetascore` (COB/101, COB/216…, GRMEX): **una calificación que se recalcula seguido.**
      - Cambió en 144 de 299 pares de fotos seguidas; en 101 de esos cambiaron también los pagos
        atrasados.
      - Los números no son una escala: COB/1xx y COB/2xx se portan igual.
      - GRMEX: 1 pago atrasado y abonan sin gestor.
    - `fnSegmentacionCte`: el tamaño del cliente. Va con la suma de sus créditos (r = 0.58) y con su
      capacidad de pago (r = 0.59).
    - `fnMaturityCte` (0 a 1): el avance del crédito (r = 0.78 el 7-dic, 0.86 en diciembre).
    - `fiFocoAlFraude` (son pocos):
      - 2: créditos que casi no han avanzado (2%) y casi no abonan;
      - 1: unos 19 «no estuvo» en 8 semanas.
    - `fiCreditoInmediato` 1: créditos chicos y nuevos, casi todos sin `fcNivelRiesgo`. Por el
      nombre, el producto.
  - **No se sabe:** `fiCriterios35` (−1, 0, 1), `fiRezonifica` (60), `fiProductoRescate` (7) y
    `fcmarca` (NA2, IA1…).
  - **Siempre en 0 o vacías:** las laborales, de score, de cartas y de lealtad, entre otras.
- **`RelacionCob`** (213): una fila por cliente.
  - Trae el nombre, la colonia, el CP, `fiZonaGeo`, `fiCuadrante`, `fiTipoRuta` y `fiDiaRuta` (la
    gerencia).
  - `fiNumPedidos` siempre es 1.
  - `fnSaldo` y `fnPagoReq` van **en centavos y son de uno solo de sus créditos**. El saldo casa
    con uno de ellos en 198/199, y el mismo crédito da los dos en 179/199.
  - No sirve para el requerido del cliente.
- **`DetallePedido`** (708): la mercancía de cada crédito, por la llave del crédito.
  - `fcProdDesc` y `fiCantidad`.
  - `fnPrecAFinanciar`, `fnPrcUnit`, `fnSobrePrecio` y `fnPdctoDescto`.
  - El departamento.
- **`PedidosAguantame`** (45): une un crédito con el que reemplazó, por `fiNoPedido` y
  `fiNoPedidoAnt` (y sus `…Ant`).
  - `fcDescTipoProducto`: RENOVACIONES 12, REESTRUCTURAS 11, RESTITUCION 9, RESTITUCION DE MOTO 8 y
    AGUANTAME MAS 5.
  - Trae el precio y el producto.
- **`PedidoCreditoTarjeta`** (2): las tarjetas de crédito.
  - `fnSaldoMin`, `fnPagoMin` y `fnPagoPNGI` (= `fnReqTDCCredimax`).
  - Las fechas: el corte y el límite de pago.
  - `fnCredAutorizada`, `fnCredUtilizada` y `fnCredDisponible`.
  - El número de tarjeta (`fcNumTar`) no se imprime.
- **`GarantiasClientes`** (68): artículos de garantía, con modelo, serie, antigüedad, costo inicial y
  final, depreciación, departamento y marca.
- **`DetallePlanPago`** (8): los planes ya registrados (`archivos-del-banco.md`, «Campañas y
  ofertas»). Los 5 con `fiStatus` 0 eran los convenios del 2 al 4-dic.
  - Su `fnTotalAPagar` es el `GestionesHist.montoConvenio` del MIC (los 5).
  - En uno se comparó con la PAX del 4-dic: su inicial era la «Inicial» y el «Total» de la
    regularización especial.

**Domicilios y ruta**

- **`DomiciliosCertificados`** (500, de 160 clientes): domicilios certificados.
  - **Los datos:**
    - Dirección, coordenadas y `fcReferencia`.
    - `fiIdOrigen` (4, 3, 19, 8, 22…), `fiTipoVivienda`, `fdFechaCertif` y `fiEstatuCert` (0 o 1).
    - El cluster: `fcCluster`, `fiContCluster` y sus fechas.
  - **El horario en que se le encuentra, por día de la semana**:
    - `fcDescCorta<Día>`: MATUTINO (9 a 13), VESPERTINO (13 a 17), NOCTURNO (17 a 21), VESP Y NOCT,
      TODO EL DIA o NINGUNO.
    - `fcDescLarga<Día>`: las horas. «23:59 - 23:59» es ninguno.
    - El 7-dic, solo 34 de los 160 clientes traían algún horario (95 de los 500 domicilios). Los
      demás dicen NINGUNO o nada.
    - Por el nombre; no se ha comparado con campo.
- **`MultiDomicilios`** (412, de 193 clientes): los domicilios del cliente. **También viene en el
  Backup**, con toda la cartera asignada, y no solo en el AdnPock7.
  - Las reglas (el origen 15, los TESTPUSH) están en `archivos-del-banco.md`.
  - El 7-dic: de 1 a 8 domicilios por cliente (63 con uno, 82 con dos). 110 de los 199 traían uno de
    origen 15, nunca más de uno, con referencias (114 de 115) y calles de los lados (90).
  - Los TESTPUSH eran los orígenes 19, 22, 9, 20 y 23 (67 domicilios), todos.
  - Los 69 de los clientes de la ruta eran iguales en el AdnPock7: la misma coordenada y el mismo
    origen.
  - La coordenada de `Cliente_CreditoCU` caía, a menos de 30 m, en el de origen 15 en 91 de 110; en
    un TESTPUSH en 6, y en otro domicilio en 13.
  - Además trae `fiZonaGeo`, `fiIdCuadrilla`, `fiIdLugar`, `fiStatus` (mitad en 0, mitad en 1) y
    `fiTipoDato`.
  - `fcH3`, por el nombre: la celda hexagonal H3 del mapa.
  - `fiFactord1` a `fiFactord6`: no se sabe; −100 y −99 son sin dato.
- **`DomiciliosFrecuentes`** (1): un domicilio frecuente, con su prioridad.
- **`TARutaDinamica`** (200): **los clusters de toda la cartera**, no solo la ruta del día.
  - `fiClusterId` es el cluster; `fiOrden` y `fiOrdenCustom`, el orden dentro de él.
  - `fcEmpNumVirtual`: 9 «rutas virtuales» que mezclan clusters; no se sabe qué son.
    `fcEmpNumRutas`: el gestor, que no se imprime.
  - **Cada cluster es la ruta de un día**, a veces con parte de otro:
    - el MIC da el 9 el 2-dic, el 16 el 3-dic y el 8 el 4-dic, con partes del 2 y del 13;
    - el AdnPock7 del 7-dic es el 0 y el 1 del Backup, con el mismo orden (31 de 32). El otro es el
      cluster 999, una tarea dinámica que se pone al final.
  - El 7-dic había 10 clusters:
    - el 0 y el 1, Jaumave (14 y 17);
    - el 2, 48 clientes con dos órdenes de 1 a 24: dos recorridos de 24, con los centros a 1 km;
    - los demás, de 1 a 31 clientes.
  - Los de Victoria eran compactos: en cada uno, la mitad de los clientes estaba a menos de 0.5 km del
    centro (en el 13, a 1.1 km).
  - Van por distancia, no por colonia: 5 colonias de Victoria quedaban partidas entre dos o tres
    clusters.
  - El orden del banco, contra ir siempre al más cercano:
    - en los compactos es casi igual: el 13, 5.4 km contra 4.7; el 14, 4.1 contra 3.9;
    - en el 1 de Jaumave no: 63 km contra 36, por un cliente a unos 18 km del pueblo que el orden pone
      a la mitad.
  - Con el MIC: el cluster de la gestión (`GestionesHist.clusterId`) es el de esta tabla en 91 de
    122 gestiones.
  - `fiStatus` 1 (89): no se sabe del todo. Los clusters 8, 9 y 16, gestionados del 2 al 4-dic, están
    casi completos en 1, pero el 2 tuvo 18 gestiones esos días y está todo en 0, con orden nuevo.
- **`TAEmpleadoRuta`** (1): la geometría de la ruta del gestor, con tiempo y distancia en 0.
- **`IndicadoresSimpliRoute`** (199): por el nombre, lo que alimenta al ordenador de rutas.
  - `fiprioridad` (0, 3, 4, 5): no sigue el atraso.
  - `fiintensidad`.
  - `finumgestiones`: no es la cuenta de `HistorialGestiones` en ningún periodo.
  - `fitipocampania` (0 o 1): **no dice quién tiene campaña**. 68 % de los que la PAX enseñó con
    campaña lo traen en 1, y 68 % de los que no.

**Historia y gestiones**

- **`HistorialGestiones`** (5,272, de abr-2021 al 6-dic): cada gestión.
  - `fdFechaGestion`.
  - `idGestion` y `fcGestion`: el código y su texto. Los más comunes:

    | Código | Gestión | Veces |
    |---|---|---|
    | 3 | CLIENTE NO ESTUVO | 2,060 |
    | 1 | ABONO | 1,194 |
    | 7 | SE CAMBIO DE DOMICILIO | 655 |
    | 225 | TELÉFONO NO CONFIRMADO | 258 |
    | 11 | CLIENTE NO PUEDE PAGAR | 257 |
    | 105 | SE NIEGA A PAGAR | 237 |
    | 50 | INFO. INCORRECTA/INCOMPLETA | 223 |
    | 209 | SIN CONTACTO CALL CENTER | 118 |
    | 305 | BLASTER AGENCIA | 58 |
    | 205 | COMPROMISO DE PAGO CALL CENTER | 43 |
    | 301 | SMS CALL CENTER | 33 |
    | 38 | COMPROMISO DE PAGO | 27 |
    | 304 | SMS AGENCIA | 21 |

    Los 2xx vienen con `fiMedio` 2 (contact center). Los 30x (SMS y blaster) y los 50x vienen con
    `fiMedio` 1, aunque algunos digan «call center» o «CC».
  - `idAccion` y `fcAccion`: la acción.
  - `fiMedio`: 1 GESTOR DE COBRANZA (4,820) o 2 CONTACT CENTER (452).
  - `fiSemanas` es **la semana del año de la gestión** (ISO, 5,272/5,272), no semanas de atraso.
  - `fnMontoPo` y `fdFechaPo`: el monto y la fecha de la promesa. Solo vienen en los compromisos
    de pago (205: 17, 38: 7).
  - `fcNumEmpleado`, `fcNombreEmpleado` y `fcObservaciones`: no se imprimen.
  - Los abonos a gestor (`idGestion` 1 con `fiMedio` 1) son el campo `abonosGestor` de la app
    (v555): quién te abona y quién abona seguido con otros gestores. Lo arma
    `herramientas/abonos-gestor.py`; las reglas, en `herramientas/archivos-del-banco.md`.
- **`CatVisitaCobro`** (22) y **`Accion_Gestion`** (86): los tipos de visita del handheld y sus
  acciones. Algunos que importan:

  | Visita | Acciones |
  |---|---|
  | 1 ABONO | cliente, obligado solidario o tercero |
  | 3 CLIENTE NO ESTUVO | vecino, nadie, familiar o compañero de trabajo |
  | 11 CLIENTE NO PUEDE PAGAR | 4 RE-ESTRUCTURA, 5 LIQUIDACION o 10 REGULARIZACION (los convenios van aquí) |
  | 38 COMPROMISO DE PAGO | dónde pagará: 3 sucursal, 4 cobranza en casa, 12 tienda de autoservicio o 13 app Banco Azteca |
  | 57 CLIENTE SIN APP DIGITAL | con descarga exitosa o sin ella |
  | 105 SE NIEGA A PAGAR | no reconoce la compra, aclaración, queja, «nunca va a pagar», sin capacidad de pago, «cobra en un día diferente al pago», mercancía dañada o no acepta RMD |
  | 113 REPROGRAMACION DE PAGOS | normal o especial |

- **`ProcesosFinadoStatus`** (21): el catálogo de estados del trámite de un cliente finado: pendiente,
  autorizado, rechazado o cancelado, por la mesa o por la DOZ.
- **`RefPersoCobza`** (508): las referencias personales (`herramientas/referencias-banco.py`).

**El gestor**

- **`Empleado`** (1): el gestor y su día.
  - `fiRutaDia`, `fiTotal`, `fiVisitados` y `fiRestoPortafolio`, por el nombre: las cuentas de la
    ruta del día. El 7-dic, `fiTotal` era 31, los clientes de la ruta.
  - `fdFechaCargaRuta`.
  - `fcluster`: su perfil, por el nombre.
  - Cuota y cobrado del día (`fnCuotaDia`, `fnCobradoDia`…): vienen en 0.
  - Trae dos tokens del handheld: **nunca se imprimen**.
- **`DatosEmpleadoSingleton`** (1): puesto, días de antigüedad y `fcClasificacion`.
  `fcClasificacion` es un JSON con `idMina` e `idMinero`, que se leen en los catálogos `CatTipoMina`
  (Diamante, Oro, Plata, Bronce, Carbón) y `CatTipoMinero` (de Experto a Bajo desempeño).
- **`EmpleadoEmpresa`** (10): las empresas de cobranza tercerizada (Controla Mx entre ellas), con su
  comisión.
- **`ParametroCobranza`** (2):
  - 7261 «Porcentaje de cobranza» = 0.20: el mínimo de Otra cantidad (arriba).
  - 7271: una lista de códigos Alnova válidos para la tercerización.
- **`ListaCatalogos`** (8): cuándo se cargó cada catálogo.

## Backup: quién abona

Lo que predice que un cliente abone, con 10 Backups del 16-nov al 12-dic (636 clientes).

- «Abonó» es `fdFechaUltAbono` con `fnImporteUltAbono` mayor que 0 (CLAUDE.md §10).
- Se tomó la primera foto de cada cliente y la siguiente con 14 días o más de distancia: 94
  clientes con cifras, 18 días de mediana.

| En la primera foto | Clientes | Abonó después | Llegó a 6 o más pagos atrasados (de los que tenían menos) |
|---|---|---|---|
| Último abono hace 14 días o menos | 49 | 82% | 15% |
| Último abono de 15 a 30 días | 31 | 39% | 23% |
| Último abono hace más de 30 días | 13 | 23% | 8 de 11 |
| 2 a 5 pagos atrasados, con abono en 14 días | 39 | 77% | 18% |
| 2 a 5 pagos atrasados, sin abono en 14 días | 43 | 33% | 37% |

- **El último abono separa más que cualquier indicador del banco.**
  - Por `fcNivelRiesgo`, abonó después: G3 80% (15 clientes), G2 64% (11), G1 62% (29), vacío 42%
    (33).
  - G, S y lealtad no cambian (arriba).
- **Con 7 días o más de distancia** (172 clientes, 12 días de mediana) sale el mismo orden:
  - por el último abono, 60%, 29% y 12%;
  - con 2 a 5 pagos atrasados, 55% con abono contra 24% sin él.
- **Abonar no es ponerse al corriente:** de 103 clientes, 1 llegó a `fiSemAtr` 0.
- **No hay corte en 6 pagos atrasados.** Con la foto más reciente de noviembre, abonaron en los 14
  días anteriores:

  | Pagos atrasados | Abonó |
  |---|---|
  | 1 | 90% |
  | 2 | 59% |
  | 3 a 5 | 32% |
  | 6 | 24% |
  | 7 o más | 13% |

- **Pista del pase** («riesgo de pase» en `app-del-banco.md`):
  - De los que terminaron noviembre con 7 o más pagos atrasados, 3 de 30 salieron en los Backups de
    diciembre. De los demás tramos, de 26 a 38%.
  - Que un cliente no salga también depende de qué se descargó.
- **Cuántos caen en cada grupo** (foto más reciente de cada mes: 421 clientes en noviembre, 309 en
  diciembre):
  - 2 a 5 pagos atrasados con abono en 14 días: 34–35%;
  - de 1 a 5 pagos atrasados, sin abono en 30 días: 13%;
  - 6 o más: 12%.

## MIC: lo que hizo el gestor en el handheld

26 tablas: 13 con datos y 13 vacías. En el del 7-dic, los movimientos y las gestiones eran del 2 al
4-dic (los abonos de `AbonoClienteSRC` y el GPS, desde fines de octubre), más la carga de la ruta del
7-dic a las 7:34.

- **`ClustersAsignados`** (2) y **`TAClusterRuta`** (2): los clusters cargados (`fechaCarga`), su vuelta
  y si se terminaron. Tienen que ser los del AdnPock7 (`archivos-del-banco.md`).
- **`Movtos_Cobranza`** (218): cada movimiento registrado del 2 al 4-dic.
  - `fiVisitaId`:
    - 1 ABONO (41);
    - 3 CLIENTE NO ESTUVO (69);
    - 50 información incorrecta (22);
    - 11 convenio (3);
    - 100 (83): sin monto, sin crédito (`fiNoPedido` 0) y de clientes que no son de la cartera,
      con `fiNoSolicitud` 1. No se sabe qué es.
  - `fiAccionGestion`, `fdFecGest`, `fiImporte` y `fiImpConvenio`.
  - Cómo estaba el crédito en ese momento: saldo, atrasado, moratorios, pago semanal, pago puntual,
    semanas y días de atraso.
  - `fiCapturoAudio` 1 (80): se grabó audio.
  - `fiGestionEn150` 1 (213 de 218), por el nombre: la gestión se hizo a menos de 150 m.
  - `fnPagando` y `fnBonificacion`, en los abonos: lo que liquidaba y el descuento por liquidar en
    ese momento (`fnPagando` + `fnBonificacion` = `fiSaldoActual`, cuadra 41/41). No es de campaña.
  - No se sabe: `fiTipoCobranza` (0 o 2), `fiIdSubgestion`, `fiStatusRendBT` (4 o 5) y `fnMoneda1`.
  - `fcObservacion`: no se imprime.
- **`Movtos_CobranzaAPI`** (10): abonos mandados por la API, con las mismas columnas (la misma cuenta
  del descuento: 10/10).
- **`AbonoClienteSRC`** (48): abonos del 29-oct al 4-dic, con el saldo, el atrasado, los moratorios y
  los pagos semanal y puntual de ese momento.
- **`GestionesHist`** (122): las visitas del 2 al 4-dic.
  - `idVisita` e `idAccion`, y `fechaInicio` y `fechaFin`.
  - `montoCobrado`, `montoConvenio` (el `fnTotalAPagar` del plan) y `pagoRequerido`.
  - `tiempoGestion` (de 0 a 23), `distanciaGestion`, `clusterId` y `fdFechaCita`.
  - Las coordenadas y `observaciones`: no se imprimen.
- **`TATareasDinamicas`** (14): tareas que le asignaron al gestor. Cuándo se asignaron, se cargaron y
  se confirmaron; si se gestionaron; el proceso y quién las asignó (no se imprime).
- **`NavegacionFlujoCobranzaCliente`** (20): los clientes que se abrieron en el handheld el 7-dic,
  entre las 7:49 y las 8:06.
- **`NavegacionCobranza`** (63): un JSON de secciones por cliente, del 7-dic. No se sabe qué es.
- **`PuntosGPS`** (106) y **`Eventos`** (7): el recorrido y los eventos del handheld, con
  coordenadas. No se imprimen.
- **`HHParametro`** (5): parámetros del handheld, todos en 0.
- **`SeguridadLlaves`** (2): llaves. **Nunca se imprimen.**
- **Vacías el 7-dic:** `Retroalimentacion`, `NotasCliente`, `PlanesPagoOffline`, `Recomendaciones`,
  `InteligenciaColectiva`, `TARevisitas` y otras 7.

## AdnPock7: la ruta del día, originación y catálogos

412 tablas: 109 con datos y 303 vacías. Lo de la ruta (32 clientes el 7-dic: clusters 0, 1 y 999)
viene con la misma forma que en el Backup:
- `Cliente_CreditoCU` (32), `PedidoRefCU` (72), `RelacionCob`, `TARutaDinamica` e
  `IndicadoresSimpliRoute`;
- `MultiDomicilios`, `DomiciliosCertificados` y `HistorialGestiones` (562);
- `DetallePedido`, `PedidosAguantame`, `RefPersoCobza` y `GarantiasClientes`.

**Solo en el AdnPock7, de los clientes de la ruta**

- **`DatosTelefonoCliente`** (62): sus teléfonos, con la fecha. El bueno es el más reciente
  (`archivos-del-banco.md`).
- **`MarcasPlanes`** (31):
  - `regularizacion`, `liquidacion` y `reestructura`: Angel dijo el 23-oct que son las campañas
    que el gestor ya aplicó.
  - `planesDisponibles` es **el número que la PAX enseña en «Planes de pago N disponibles»**: casó
    en 13 de 14 el 7-dic. Es la cuenta de planes, no cuáles son ni sus montos.
- **`MarcasClienteUnico`** (31): `fnAdicional12`, todo en 0.
- **`AgendaCobranza`** (8): compromisos de pago.
  - La visita: 38 del gestor o 205 del call center.
  - La acción: dónde va a pagar.
  - `fiMontoPrometido` (en 3), `fcAsunto` y las fechas.
- **`AbonoDigital`** (49): pagos digitales de los créditos de la ruta (los 49 son de ella; 2024: 4,
  2025: 16, 2026: 29), con `fnAbono` y `fdRegistro`.
- **`HistorialDirecciones`** (33): domicilios anteriores. No se imprimen.
- **`TrabajoCliente`** (31): dónde trabaja y su ingreso. No se imprime.
- **`RastreabilidadCliente`** (4): lugares donde se le puede encontrar (catálogo
  `CatRastreabilidad`: vivienda, obligado solidario, negocio, trabajo, gimnasio, escuela, mercado,
  tianguis, iglesia…), con coordenadas y notas que no se imprimen.
- **`Clientes_CreditoMoto`** (6): créditos de moto, con un celular que no se imprime.
- **`TASpei`** (15): CLABE para pagar. **No se imprimen.**
- **Sin datos de verdad:**
  - `CteAdicional` y `GarantiasCU` (31 cada una): todo vacío.
  - `DomCredHipotecario` (72): la llave del crédito y lo demás vacío.
  - `Cobranza` (1): un crédito con todo en 0.

**Originación de crédito** (una solicitud, con datos de una persona: no se imprimen)

- La solicitud y la persona: `SOLICITUD`, `CONYUGE`, `OTROS_INGRESOS_CLIENTE` y
  `REFERENCIAS_PERSONALES`.
- La investigación: `DatosNuevaInvestigacion`, `CredInvestigacion`, `TACRCredInvestigacion`,
  `TACRMarcasSolicitud`, `TACRCredDecScoreFisco` y `RelacionInv`.
- `DatosBancaDigital` y `EvaluacionSERC`.
- Sus cuestionarios:
  - `Cuestionario_Pregunta` y `Cuestionario_Respuesta`: ingreso, gasto, empleo…
  - `CredDifCatPreg`, `CredDifPreg` y `CredDifResp`.
  - `CATPREGUNTARG` y `CATRESPTARG`: lo que se le pregunta a las referencias sobre el solicitante,
    por nivel de riesgo.

**El gestor y la agencia**

- `Empleado`, `EmpleadoEmpresa` y `ParametroCobranza`: como en el Backup.
- `DetallesEmpresaCobranza` (1), `CatEmpresa` y `CatEmpresaExterna`: la agencia y su comisión.
- `Conceptos` (2): moneda y la rendición: 30 min y 200 m.
- `RegistroPassword` (2): **nunca se imprime.**

**Catálogos** (unos 60; los que sirven)

- **De códigos que salen en otras tablas:**
  - `CatProductoPedido` (450) y `CatCanales` (100): arriba.
  - `CatVisitaCobro` y `Accion_Gestion`: como en el Backup.
  - `Tienda_CR` (72): las tiendas por canal y sucursal.
  - `CatPedidoStatus`: pendiente de surtir, surtido, cancelado, en servicio…
- **`CatPregRegularizacion`** (45): **el cuestionario de regularización del handheld**, con sus
  respuestas.
  - Por qué no ha podido pagar: gastos extraordinarios, nuevos gastos fijos, no le han pagado una
    deuda, reducción de ingreso, desempleo o sobreendeudamiento, cada una con su detalle.
  - Si ya pagó esos gastos.
  - «¿Podría pagar el Pago Requerido de $ … en 1 ó 2 exhibiciones?»
  - Dónde quiere pagar: en tienda o en su casa.
  - En cuánto tiempo termina esos gastos.
  - Cuánto puede pagar a la semana.

  Las respuestas de los clientes no vienen.
- **`EncuestaUberOperacionCobza`** (154): agrupa cada visita y acción en un resultado:
  - NEGATIVA DE PAGO, SIN COBRO, RMD, COBRO, COMPROMISO DE PAGO y PLAN DE PAGO;
  - en grupos G1 a G4.

  Por el nombre, RMD es recoger mercancía (la visita 9 es RECOGER MERCANCIA).
- **`CatAccionesActivacion`** (8): cómo terminó activar la app del banco del cliente (sin wifi, no
  llegó el código, prefiere después…).
- **`CatTipoClabe`** (150): de qué producto es cada tipo de CLABE.
- **`PuntosDeCobro`** (23): puntos donde se puede pagar (Waldos, Telecom, Soriana y tiendas), con una
  distancia en km. No trae cliente.
- **`CteProductoCuenta`** (17): productos de cuenta (Guardadito, débito, nómina…). No trae cliente.
- **`CatTipoMina`** y **`CatTipoMinero`**: los niveles del gestor (ver `DatosEmpleadoSingleton`).
- **`CatCondiciones`**, **`CatMotivoRechazo`** y **`PFMotivoRechazo`**: condiciones y rechazos de
  originación.
- **Los demás:** motos (2,501), marcas, garantías, giros, oficios, parentescos, estados y las de
  Alnova.

## Lo que traen y no llega a Firebase

La app no lee los archivos, y la carga de `archivos-del-banco.md` no toma esto:
- **El horario en que se encuentra a cada cliente**, en `DomiciliosCertificados` (solo 34 de 160).
- **Los domicilios de toda la cartera**, en `Backup.MultiDomicilios`, con sus coordenadas de origen 15.
- **Los clusters de toda la cartera**, en `Backup.TARutaDinamica`.
- **El producto de cada crédito**, con `CatProductoPedido`.
- **Su capacidad de pago**: `fnCapPagoDisp`.
- **Los indicadores de riesgo y segmento** (`fcNivelRiesgo`, `fiGporgoSubSeg`, `fcNivelLeal`,
  `fcetiquetascore`): no hacen falta, porque el último abono separa más («Backup: quién abona»).
- **Qué crédito reemplazó a cuál**, en `PedidosAguantame`.
- **De los clientes de la ruta:**
  - los compromisos de pago, en `AgendaCobranza`;
  - los pagos digitales, en `AbonoDigital`;
  - cuántos planes tiene disponibles, en `MarcasPlanes.planesDisponibles`.

## Lo que no se sabe todavía

- **Qué campaña tiene cada cliente y sus montos.** No vienen en ningún archivo:
  - las tablas de planes y promociones llegan vacías;
  - `fitipocampania` no la distingue;
  - `planesDisponibles` solo da cuántos planes hay, y solo de la ruta.
- **La visita 100 del MIC**, con 83 filas sin monto.
- **`fiStatus` de `TARutaDinamica`.**
- **Qué calcula el banco con `fcNivelRiesgo`, `fiGporgoSubSeg` y `fcetiquetascore`.** Se sabe cómo
  se portan, no qué miden. Tampoco `fiCriterios35`, `fiRezonifica`, `fiProductoRescate` ni `fcmarca`.
- **`fiStatusCob`, `fiInactividad`, `fiClasif` y `fiNoPromocion` de `PedidoRefCU`.**
- **`fiprioridad`, `fiintensidad` y `finumgestiones` de `IndicadoresSimpliRoute`.**
- **`fiFactord1` a `fiFactord6` de `MultiDomicilios`.**
- **`NavegacionCobranza`.**
