# La app del banco · lo que se ha visto (preliminar)

> **Preliminar.** Angel (4-dic-2026): «nada confirmado aún, hasta que puedas analizar todas las
> ventanas más tarde que empiece a trabajar». Sale de lo que grabó el Bluebird el 4-dic, de 3:36 a
> 7:51 de la mañana:
> - primero, las pruebas con la app en «Fuera de horario»;
> - luego, el arranque del día: se cargó la ruta y se revisó el cobro de dos clientes, sin cobrar
>   ni formalizar nada.
>
> Lo que se describe es lo que se vio en la grabación. Lo que confirmó Angel lleva su nombre y la
> fecha; lo marcado «Por confirmar» es lo que se supone a partir de lo visto. Todavía no se ha
> grabado cómo se registra una visita: se confirma o se corrige con la grabación de un día de
> trabajo. Hasta entonces no se programa nada sobre esto.

Lo que se aprende de la app del banco con «Lo que grabó el Bluebird» (v538, `registroPax`). Aquí
solo van pantallas, ids, textos fijos y cómo se comporta la app. **Ningún dato de clientes:** los
archivos de la grabación no van al repo (CLAUDE.md §10). Se abren con `herramientas/registro-pax.py`.

## De dónde sale

- App `com.bancoazteca.cobranzamovil`, versión `5088.0 NuevaExperiencia (1)`. El acceso dice
  «Versión 5088».
- Sus pantallas se anuncian con el título «SMIC».
- Lo grabó el lector v539 en el Bluebird. Hubo dos envíos el mismo día:
  - las pruebas de la madrugada, de 3:37 a 5:11: 6 partes, 76 pantallas, 124 eventos y 29 formas
    de pantalla;
  - el archivo de las 7:51, que trae todo el día hasta esa hora: 43 partes, 279 pantallas, 410
    eventos y 82 formas.

## Las pantallas que se vieron

Los nombres de pantalla van sin `com.bancoazteca.cobranzamovil.`; los ids, con `#`.

Las pantallas van en el orden del día:
1. el acceso;
2. el tablero;
3. cargar la ruta;
4. la ruta («Clientes de cobranza»);
5. la búsqueda («Cobrar a otro cliente»);
6. el cobro;
7. lo del menú.

### Acceso · `views.nuevacobranza.login.views.CCNuevoLoginActivity`

- Título «Inicio». Solo pide la contraseña («Inicio de sesión», «Contraseña»): la caja
  `#etContrasena`, marcada como contraseña. El usuario ya viene puesto.
- `#btnIniciarSesion` «Iniciar sesión» y `#tvVersion` «Versión 5088».
- **La grabación nunca guardó la contraseña:** la caja sale vacía, y lo tecleado en esa pantalla
  va sin detalle.
- Si la contraseña está mal, sale «Atención · La contraseña no coincide · ACEPTAR»
  (`androidx.appcompat.app.AlertDialog`).
- Al entrar sale «Atención · Consultando información · Espere un momento...» de 1 a 5 s, y luego el
  tablero.
- `#ivMenu` abre un menú sin entrar («Menú», `androidx.activity.ComponentDialog`):
  - cuatro botones: «Llamar a C4», «Restablecer», «Honestel» y «Reasignar»;
  - «Acciones»: «Cambiar Contraseña», «Enviar bitácora», «Enviar operaciones pendientes», «Borrar
    respaldos» y «Borrar copia respaldo».

  «Enviar operaciones pendientes» funcionó desde ahí, sin entrar (6:45 y 7:33).
- **La app vuelve a pedir la contraseña sola.** De 6:05 a 7:44 lo hizo 4 veces, al salir del
  tablero o de la búsqueda, aparte de las 2 veces que se abrió desde el ícono. A veces no se tocó
  nada antes. Puede ser al apagarse la pantalla del Bluebird, que la grabación no ve.

### Tablero · `views.nuevaexperiencia.dashboard.views.CCDashboardActivity`

- Arriba: «Menú principal» (`#tvTitle`), `#ivMenu`, que abre el menú, y `#ivGafete`.
- **La primera tarjeta** (`#flCardsClientes`) cambia con el momento del día:

  | Cuándo | Qué dice | Botón |
  |---|---|---|
  | Antes de las 7 | «Fuera de horario» · «No es un horario laboral válido. En caso de error, revisa la fecha y hora del dispositivo» | «Reintentar» |
  | Desde las 7, sin ruta | «Carga de ruta necesaria» · «Es necesario cargar ruta para que puedas continuar con tus misiones.» | «Cargar Ruta» |
  | Con la ruta | «Misión de cobranza», con un cliente (abajo) | «Aceptar misión» |

  - Las dos primeras usan los mismos ids: `#tvAlerta`, `#tvInstrucciones` y `#btnAccion`.
  - «Fuera de horario» salió por última vez a las 6:56, y a las 7:01 ya no. **Por confirmar:** que
    el horario de la app empieza a las 7:00.
  - Con «Fuera de horario» funcionaron el menú, «Buscar cliente», «Relación de operaciones» y
    «Enviar operaciones pendientes».
- **«Misión de cobranza»** (`#cardGenerica`, `#tvTitulo`) trae:
  - la foto (`#civFoto`), el nombre en mayúsculas (`#tvNombre`) y el tipo de crédito
    (`#tvTipoCredito`, como «Credimax»);
  - `#tvFechaUltimoPago` «Último pago: $… el D Mmm AAAA»;
  - «Pagos atrasados», «Días de atraso» y «Pago requerido», con sus cifras en
    `#tvPagosAtrasadoTotal`, `#tvDiasAtrasoTotal` y `#tvPagoRequeridoTotal`;
  - «Aceptar misión» (`#btnContinuar`). No se tocó.
- **«Efectivo por rendir»** (`#fcEfectivoAcumulado`):
  - `#tvUltimaActualizacion` «Actualizado hace N min»;
  - `#tvTotal`, lo que trae el gestor («$0»);
  - `#tvFaltantePorRendir` «No tienes efectivo pendiente por rendir.».
- **«Visitas realizadas en el día»** (`#fcProgreso`): el total y dos pestañas, «COBRANZA» e
  «INVESTIGACIÓN» (`#tabLayout`, `#viewPager`). La de Cobranza es una tabla:

  | Renglón | Id de la cifra |
  |---|---|
  | Total de visitas de cobranza | `#tvTotalClientesGestionados` |
  | Abonos | `#tvTotalAbonos` |
  | Compromisos de pago | `#tvTotalCompromisos` |
  | Planes de pago | `#tvTotalPlanesPago` |
  | Negativa de pago | `#tvTotalNegativaPago` |
  | Sin contacto | `#tvTotalGestionesSinContacto` |

  La pestaña Investigación no se abrió. **Por confirmar:** que esas categorías agrupan los
  resultados que salen en «Relación de operaciones», y cuál va en cuál.
- **«Cobrar a otro cliente»** (`#flOtroPortafolios`) solo sale con la ruta cargada.
  - «Busca por nombre o C.U.» es un texto, no una caja.
  - «Buscar» (`#btnContinuar`) abre «Búsqueda de clientes».
- **El botón flotante** `#fabFiltroClientes` abre «Clientes de cobranza».

### Cargar la ruta

- Se carga con «Cargar Ruta» de la tarjeta o con «Descargar ruta» del menú.
- Sale «Consultando información» un momento, y luego el tablero dice «Cargando misiones · Espera un
  momento...» (`#textViewTitle`, `#textViewInstrucciones`).
- **De 7:01 a 7:23 falló 8 veces:** 6 con «Cargar Ruta» y 2 con «Descargar ruta».
  - De 4 a 10 s después de tocar, salía «Error al descargar ruta · No fue posible validar la
    asignación del equipo.» con «Aceptar».
- **A las 7:34 sí bajó**, en unos 2.5 min: «Ruta descargada · Estás listo para iniciar ruta.» con
  «Aceptar».
  - Angel (4-dic): estuvo fallando y se lo solucionaron desde la empresa.
- Los avisos nuevos son `androidx.activity.ComponentDialog`, con `#tvTitle`, `#tvMsg` y
  `#btnPositive`. Así salen:
  - el error de la ruta y «Ruta descargada»;
  - el del riesgo de pase;
  - «Calculando la oferta».

### «Clientes de cobranza» · la ruta

- Es un panel sobre el tablero: la ventana sigue siendo el tablero.
- Arriba, `#tvMainTitle` «Clientes de cobranza», `#ivAtras` y `#ivMenu`.
- Una tarjeta por cliente en `#recycler_view`:

  | Id | Qué trae |
  |---|---|
  | `#ivClientPhoto` | La foto |
  | `#tvName` | El nombre, nombre primero, en mayúsculas y minúsculas |
  | `#tvCU` | El número con guiones: país, canal y sucursal con sus ceros, y el folio sin los ceros de la izquierda |
  | `#tvDireccion` | La dirección: «C.» y la calle, «Ext:», a veces «Int:», y «CP:» |
  | `#tvAtraso` | Los días de atraso; el rótulo dice «Dias atraso», sin acento |
  | `#tvRequerido` | El pago requerido |
  | `#ivDrag` | «Drag Icon»: se arrastra para cambiar el orden |

- Abajo, «Ver mapa» (`#btnMapa`). No se tocó.
- El 4-dic traía 25 clientes y la grabación vio 20, todos con dirección y con atraso.
- **No trae número de parada:** el orden es el de la lista, y se puede cambiar.
- Al abrirla la primera vez salió un aviso: «Tienes 1 cliente en riesgo de pase · Solo cobrando el
  atraso evitas la penalización.» con «Entendido».
  - Angel (4-dic): las cuentas en riesgo de pase son las de muchos días de atraso que están por
    pasar al departamento de vencida.
  - **Por confirmar:** de quién es la penalización.

### «Búsqueda de clientes» · `views.nuevacobranza.abonootrosclientes.resultados.views.CCAbonoOtrosPortafoliosActivity`

**Es la búsqueda de todos los días, la de «Mandar a la PAX».**
- Se abre desde «Cobrar a otro cliente» → «Buscar».
- Solo aparece con la ruta cargada, como dijo Angel.

Lo que trae:
- Arriba, `#tvMainTitle` «Búsqueda de clientes», `#btnAtras` y `#btnMenu`.
- La caja `#tvBusqueda`, con la pista «Nombre o C.U.».
  - Coincide con lo que busca Conv·AU: `PaxBluebird.esBusqueda` reconoce la pantalla por el título
    y por la pista, y `elegirCaja` escoge la caja por la pista.
- Dos veces, el número completo apareció en la caja sin que la grabación viera tecleo. Quedó con
  guiones y con todos sus ceros (país-canal-sucursal-folio).
  - Lo puso «Mandar a la PAX» (Angel, 4-dic). El lector escribe el número de un jalón, y Android no
    avisa eso como tecleo.
  - Luego salieron «Consultando información» y el cliente buscado. Así se vio funcionar «Mandar a la
    PAX» con la app del banco de verdad: el número quedó entero.
- Cada resultado (`#cvInfoCliente`, en `#rvClientes`) trae:
  - la foto (`#civCliente`) y el nombre, nombre primero (`#tvNombreCliente`);
  - «CU: …» sin ningún cero de relleno (`#tvCU`, como `1-1-8624-84952`);
  - «RFC: …», o «RFC: S/I» si no hay (`#tvRFC`);
  - `#ivDetalleVisita`.
- Al tocar un resultado sale «Consultando información» unos 3 s, y luego el cobro.

### El cobro · `views.nuevaexperiencia.host.views.CCHostActivity`

Es una sola ventana para varias pantallas, que se distinguen por `#tvMainTitle`. Se recorrió con dos
clientes, sin cobrar ni formalizar nada.

1. **«Pago sugerido»** (`#includeSugerido`):
   - la cifra (`#tvMontoPago`) y, debajo, «Atraso» y «Moratorios» (`#tvAtraso`, `#tvMoratorios`);
   - «Cobrar» (`#buttonPagar`);
   - abajo, `#tvSiguienteOpcion` «Pago requerido · Cobra $…» y `#tvFinalizarCredito` «Pago para
     liquidar $…»;
   - un botón flotante sin texto, `#ivCorresponsalias`. No se tocó.
2. **«Pago requerido»** (`#includePagoRequerido`): igual, salvo que `#tvSiguienteOpcion` dice «Ir a
   Pago de otra cantidad».
3. **«Pago de otra cantidad»**:
   - `#tvInstrucciones` «Informa que la cantidad debe ser igual o mayor $…»;
   - «Ingresa una cantidad» y `#tvMontoPagoRestriccion` «Cantidad recomendada: mayor a $…»;
   - la caja `#etMontoAbono` y `#tvMontoPago` «Cantidad recomendada $…»;
   - «Cobrar» (`#btnContinuar`);
   - abajo, «Planes de pago · N disponibles» y «Pago para liquidar · Cobra $…».
4. **«Planes de pago», la lista**:
   - «Es hora de ofrecer planes» (`#tvOfrecerPlanes`);
   - entre comillas, lo que el banco sugiere decir: «“No te preocupes, tengo soluciones para ti. Se
     trata de planes de pago para ayudarte con la deuda”»;
   - «Planes para el cliente» y los planes, en `#rvOpcionesPlanes` (`#clOpcionPlan`,
     `#tvNombrePlan`). El primero dice «El mejor plan» (`#tvMejoprPlan`, así escrito).
   - Se vieron «Regularizacion Especial» y «Liquidacion Especial», así, sin acentos. Un cliente
     tenía los dos; el otro, solo el de liquidación.
   - «Continuar».
5. **«Planes de pago», el atraso**:
   - «Explica el problema del atraso» (`#tvExplicaProblema`);
   - «Pagos atrasados», «Saldo atrasado», «Moratorios» y «Pago semanal», con sus cifras;
   - «Pago sugerido para hoy» (`#tvPagoNecesario`);
   - `#tvMensajeSituacionCliente` «Para que la deuda no siga creciendo, hoy necesita cubrir $… en un
     solo pago.»;
   - «Continuar». Luego sale el aviso «Calculando la oferta · Espera un momento.», como 1 s.
6. **«Planes de pago», la oferta** (`#flContentPlanes`): una tarjeta por página en `#rvPlazos`
   (`#clInfoPlan`).
   - «El mejor plan para …» con el nombre del cliente (`#tvMejorPLan`), y el plan (`#tvNombrePlan`).
   - Lo que promete (`#tvDescripcion`, `#tvDescripcion2`):
     - Regularización: «Más tiempo para pagar · y con pagos semanales más pequeños»;
     - Liquidación: «Ahorra más · Paga más rápido y con menos dinero».
   - «Inicial», «Semanal» y «Promoción» (`#tvInicialValor`, `#tvSemanalValor`, `#tvPromocionValor`).
   - «Plazo» (`#tvSemanasPlazo`): las dos decían «0 semanas».
   - «Total a pagar con el plan» (`#tvTotalPlan`).
   - «Formalizar plan» (`#btnFormalizar`). No se tocó.
   - `#layoutDots` marcaba dos páginas, y la grabación vio la primera.
   - Abajo, «Calcular otra oferta» (`#tvCalcularOferta`). No se abrió. Abre una calculadora con:
     - «Pago inicial» y «Pago semanal» (`#etPagoInicial`, `#etPagoSemanal`), cada uno con «De $…
       hasta $…»;
     - «Calcular» (`#btnCalcular`).
   - Con Regularización estaba también «Siguiente opción» (`#btnSiguienteOpcion`).

**Angel (4-dic):**
- «Regularizacion Especial» es la campaña que él copia de la PAX (CLAUDE.md §11).
- Lo que el cliente paga con ella es la cifra de «Inicial», no la de «Promoción».

Lo demás:
- En las dos ofertas, «Inicial» era igual a «Total a pagar con el plan» y «Semanal» venía en $0.
- «0 semanas» cuadra con que se paga en una sola vez. En los archivos del banco, el plan recién
  registrado sale sin plazo: `fiPlazo` 0 en `DetallePlanPago` (`archivos-del-banco.md`, «Campañas y
  ofertas»).
- En la de Regularización, «Promoción» era justo el pago sugerido menos «Inicial»: lo que se ahorra.
  Así la toma «Leer de la PAX», que no la guarda desde la v503 (`LecturaPax`, CLAUDE.md §11). En la
  de Liquidación no cuadró ni con el sugerido ni con el pago para liquidar.
- «Leer de la PAX» espera las mismas etiquetas que salen en la grabación: «Pago sugerido», «Pago
  requerido», «Pago para liquidar», «Explica el problema del atraso», «Pago sugerido para hoy» y,
  en la oferta, «El mejor plan para», «Inicial», «Semanal», «Promoción», «Plazo» y «Total a pagar
  con el plan».

### Menú · `androidx.drawerlayout.widget.DrawerLayout` (`#menuLateral`)

- Arriba, el gestor: `#tvNombreGestor` y `#tvPuesto` «Gestor de Investigación y Cartera».
- Cuatro botones: «Llamar a C4» (`#clC4`), «Cobro a cliente» (`#clCobroCliente`), «Honestel»
  (`#clHonestel`) y «Asistente» (`#clAsistente`).
- «Acciones»:

  | Opción | Id |
  |---|---|
  | Descargar ruta | `#includeDescargarRuta` |
  | Iniciar hora de comida | `#includeIniciarHoraComida` |
  | Relación de operaciones | `#includeRelacionOperaciones` |
  | Enviar operaciones pendientes | `#includeRendirRuta` |
  | Buscar cliente | `#includeBuscarCliente` |
  | Centros de acopio | `#includeCentroAcopio` |
  | Cambiar Contraseña | `#includeCambiarContrasenia` |
  | Enviar bitácora | `#includeBitacora` |
  | Cerrar sesión | `#llCerrarSesion` |

- Solo se abrieron «Descargar ruta», «Relación de operaciones», «Enviar operaciones pendientes» y
  «Buscar cliente».

### «Enviar operaciones pendientes»

- Sale «Consultando información» de 4 a 12 s.
- Luego, el aviso «Operaciones enviadas correctamente» (`#tvTitle`) con «Aceptar» (`#btnPositive`).
- También está en el menú del acceso.
- **Por confirmar:** que la app guarda las operaciones sin red y las manda después.

### «Buscar cliente» del menú · `views.general.busqueda.views.CCBusquedaClienteActivity`

- **No es la búsqueda de todos los días.** Esa es «Búsqueda de clientes», arriba. Angel (4-dic):
  esta sirve para ver los pedidos y cosas así, y casi no la usa.
- Es una hoja de abajo: «¿Cómo quieres realizar tu búsqueda?» (`#tvBusquedaTitulo`) con dos pestañas
  (`#tabBusqueda`):
  - **«Por nombre»:** `#etPrimerApellido`, `#etSegundoApellido`, `#etNombres` y `#btnBuscarNombre`.
  - **«Por Cliente Único»:** «Número de cliente», «Ingresa los dígitos sin guiones», la caja
    `#etClienteUnico` (pista «Ej. 7847-8714-1012-34») y `#btnBuscarCU`.
- La caja de «Por Cliente Único» pone sola los guiones mientras se teclea: país, canal, sucursal y
  folio, con sus ceros, como `01-01-08624-0084952`.
- Los resultados van en `#rvClientes`. Cada uno trae el nombre, el número sin ceros
  (`1-1-8624-84952`) y «RFC: …».
- Al tocar un resultado sale «Consultando información» unos 7 s, y luego el historial.

### Historial del cliente · `views.general.historial.historialcliente.views.CCHistorialClienteActivity`

- La tarjeta del cliente (`#cvCliente`):
  - foto;
  - nombre (`#tvNombre`) y número (`#tvCU`);
  - «Cliente no conocido por:» (`#tvClienteDesde`); en la prueba decía «1 Ene 1901», que es la
    fecha vacía del banco.
- «Ver historial del cliente» (`#btnVerHistorial`).
- «Pedidos y solicitudes»:
  - cuántos pedidos y «Acumulado $…» (`#tvPedidosCantidad`, `#tvPedidosAcumulado`);
  - cuántas solicitudes y la última (`#tvSolicitudesUltima`, «No se encontraron solicitudes»).
- «Dirección registrada» (`#tvDireccion`). En la prueba decía «No se encontraron datos de la
  dirección».
- «Detalle del Historial» tiene dos pestañas, «Solicitudes» y «Pedidos». Cada pedido dice «Pedido:
  N · Fecha de surtido · Finalizado» (`#recyclerViewPedidos`).
- El detalle de un pedido («Detalle del pedido») trae:
  - la categoría, como «Préstamos personales menores»;
  - «Periodicidad» («Semanal»), «Número de pedido» y «Fecha de surtimiento»;
  - «Importe venta original», «Pago puntual», «Pago tardío» y «Acumulado»;
  - «Productos del pedido» (`#recyclerViewProductos`).

### «Relación de operaciones» · `views.general.relope.views.CCRelopeActivity`

Es la pantalla que serviría para que Conv·AU anote sola lo que se registra en la PAX. Ver
«Para qué serviría» abajo.

- Título «Resumen de operaciones» (`#tvMainTitle`). Debajo, «Consulta el resumen de las gestiones
  que llevas en el día:».
- **Una fila por tarea**, en `#rvGestionesRelope`:

  | Id | Qué trae |
  |---|---|
  | `#tvFolio` · `#tvNoFolio` | «Tarea» y su número, del 1 en adelante |
  | `#tvHora` | La hora, «12:54 PM» |
  | `#tvFecha` | La fecha, «03/12/2026» (DD/MM/AAAA, con ceros) |
  | `#tvNombre` | El cliente, en mayúsculas, nombre primero, con espacios al final |
  | `#tvGestion` | El resultado |
  | `#tvImporte` | El importe; «$0» si no hubo dinero |
  | `#ivFotoCU` · `#ivStatus` · `#viewTriangulo` | Una foto y un ícono de estado; su leyenda va en `#btnSimbologia` (no se abrió) |

  **La fila no trae el número de cliente.**
- Abajo (`#clCobrado`):
  - «Total cobrado:» en efectivo (`#tvEfectivoValor`);
  - «Tarjeta:», lo cobrado con tarjeta (`#tvTarjetaValor`);
  - «Total cobrado:» (`#tvTotalValor`);
  - el botón «Generar resumen» (`#btnResumen`).
- Al tocar una fila o «Generar resumen» sale «Consultando información», y luego una vista previa en
  PDF (`#pdfViewer`) con «Imprimir» (`#button_vista_previa_imprimir`). **El PDF no trae texto para
  el lector.**

**Lo que se vio**, abierta el 4-dic a las 5 de la mañana:
- Seguía enseñando las tareas del día anterior, el 3-dic, y a las 6:01 todavía.
- Había 34 tareas y la grabación alcanzó a ver 30.
- Resultados vistos: «CLIENTE NO ESTUVO», «CLIENTE NO PUEDE PAGAR» y «ABONO FUERA DE RUTA».
- El «Total cobrado» era justo la suma de los abonos.
- Cada abono venía con un «CLIENTE NO PUEDE PAGAR» del mismo cliente, en el mismo minuto, con $0.

**Angel (4-dic) sobre ese par:** la app del banco lo pone sola cuando se registra un abono con
campaña de regularización, no con un abono normal, y él no sabe por qué.
- Posible razón: el convenio va como una gestión aparte del dinero. En el MIC ya salía así, con el
  total del plan (`archivos-del-banco.md`, «Campañas y ofertas»).
- **Sin confirmar.**

## Para qué serviría (idea, sin especificar)

Que Conv·AU anote sola lo que el gestor registra en la PAX, leyendo «Relación de operaciones»:
- un abono → cobrado, con su importe;
- el par abono + «CLIENTE NO PUEDE PAGAR» → abono con campaña de regularización, y la campaña
  aplicada ese día;
- «CLIENTE NO ESTUVO» → gestionado, con su hora.

Lo que ya se sabe que pesa en el diseño:
- **La fila trae el nombre y no el número.** Habría que casar por nombre, en cualquier orden. Si
  no hay exactamente un cliente que coincida, no se adivina: se dice cuál no se pudo casar.
- **La ruta sí trae el número** («Clientes de cobranza»), aunque con el folio sin sus ceros.
- **Las tareas van numeradas.** Así se sabe cuáles faltan por ver.
- **Cada fila trae su fecha.** Sirve aunque se abra al día siguiente.

La especificación se escribe después de la grabación de un día de trabajo (CLAUDE.md §3).

## Lo que falta ver en un día de trabajo

- Registrar visitas en el momento:
  - qué hace «Aceptar misión»;
  - el catálogo de resultados;
  - el abono normal («Cobrar») y el abono con campaña («Formalizar plan»);
  - el compromiso de pago;
  - el ticket.
- La segunda página de la oferta, «Calcular otra oferta», «Siguiente opción», el botón flotante
  del cobro (`#ivCorresponsalias`) y «Pago para liquidar».
- «Ver mapa» y cambiar el orden de la ruta.
- En «Relación de operaciones», durante el día:
  - si enseña las tareas de hoy desde la primera;
  - si existe «ABONO» a secas, en ruta.
- Cómo se reparten los resultados en las categorías del tablero, y la pestaña «INVESTIGACIÓN».
- «Cobro a cliente».

## Para leer las grabaciones

- **El nombre de la ventana se queda pegado.** Al cerrarse «Consultando información», Android no
  vuelve a avisar de la pantalla de abajo.
  - La grabación le sigue poniendo el nombre del aviso (`android.app.ProgressDialog`), aunque lo
    que trae ya sea la pantalla.
  - Al volver de una ventana pasa al revés: «Búsqueda de clientes» salió dos veces con el nombre del
    cobro (`CCHostActivity`).
  - Se reconoce por sus ids y por `#tvMainTitle`.
- **Al deslizar rápido se saltan filas.** La grabación guarda la pantalla cuando se detiene, como
  mucho cada 1.5 s. Por eso se vieron 30 de las 34 tareas y 20 de los 25 clientes de la ruta.
- **Un texto puesto de un jalón no sale como escrito.** Por ejemplo, el número que pone «Mandar a la
  PAX» no deja renglón «x»: solo se ve en la pantalla siguiente, ya en la caja.
- **Los tiempos** salen de la hora de cada toque y de cada ventana:

  | Qué | Cuánto |
  |---|---|
  | Entrar al tablero | De 1 a 5 s |
  | «Enviar operaciones pendientes» | De 4 a 12 s |
  | Cargar la ruta | El error, de 4 a 10 s; cuando bajó, unos 2.5 min |
  | Abrir un cliente desde «Búsqueda de clientes» | Unos 3 s |
  | Abrir un cliente desde «Buscar cliente» del menú | Unos 7 s |
  | Abrir «Relación de operaciones» | Cerca de 1 s |
