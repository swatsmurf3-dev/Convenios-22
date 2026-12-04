# La app del banco · lo que se ha visto (preliminar)

> **Nada de esto está confirmado.** Angel (4-dic-2026): «nada confirmado aún, hasta que puedas
> analizar todas las ventanas más tarde que empiece a trabajar». Todo sale de tres grabaciones de
> prueba del 4-dic, de 3:37 a 5:11 de la mañana, con la app del banco en «Fuera de horario», y de lo
> que dijo Angel. Se confirma o se corrige con la grabación de un día de trabajo. Hasta entonces no
> se programa nada sobre esto.

Lo que se aprende de la app del banco con «Lo que grabó el Bluebird» (v538, `registroPax`). Aquí
solo van pantallas, ids, textos fijos y cómo se comporta la app. **Ningún dato de clientes:** los
archivos de la grabación no van al repo (CLAUDE.md §10). Se abren con `herramientas/registro-pax.py`.

## De dónde sale

- App `com.bancoazteca.cobranzamovil`, versión `5088.0 NuevaExperiencia (1)`. El acceso dice
  «Versión 5088».
- Sus pantallas se anuncian con el título «SMIC».
- Lo grabó el lector v539 en el Bluebird. Se mandaron tres archivos de «Compartir» del mismo día,
  y el último trae todo: 6 partes, 76 pantallas, 124 eventos y 29 formas de pantalla.

## Las pantallas que se vieron

Los nombres de pantalla van sin `com.bancoazteca.cobranzamovil.`; los ids, con `#`.

### Acceso · `views.nuevacobranza.login.views.CCNuevoLoginActivity`

- Solo pide la contraseña: `#etContrasena`, marcada como contraseña. El usuario ya viene puesto.
- `#btnIniciarSesion` «Iniciar sesión» y `#tvVersion` «Versión 5088».
- **La grabación no guardó la contraseña** en ninguna de las tres pruebas: la caja sale vacía y lo
  tecleado en esa pantalla va sin detalle.
- Al entrar sale «Atención · Consultando información · Espere un momento...» unos 2.5 s, y luego
  el tablero.

### Tablero · `views.nuevaexperiencia.dashboard.views.CCDashboardActivity`

- Arriba, «Menú principal» (`#tvTitle`), `#ivMenu` (abre el menú) y `#ivGafete`.
- **Fuera de horario**, una tarjeta:
  - `#tvAlerta` «Fuera de horario»;
  - `#tvInstrucciones` «No es un horario laboral válido. En caso de error, revisa la fecha y hora
    del dispositivo»;
  - `#btnAccion` «Reintentar».

  Aun así funcionaron el menú, «Buscar cliente», «Relación de operaciones» y «Enviar operaciones
  pendientes».
- **«Efectivo por rendir»** (`#fcEfectivoAcumulado`):
  - `#tvUltimaActualizacion` «Actualizado hace N min»;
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

- Solo se abrieron «Relación de operaciones», «Enviar operaciones pendientes» y «Buscar cliente».

### «Enviar operaciones pendientes»

- «Consultando información» unos 10 s.
- Luego el aviso «Operaciones enviadas correctamente» (`#tvTitle`) con «Aceptar» (`#btnPositive`).
- **Por confirmar:** que la app guarda las operaciones sin red y las manda después.

### «Buscar cliente» del menú · `views.general.busqueda.views.CCBusquedaClienteActivity`

- **No es la búsqueda de todos los días.** Angel (4-dic): esta sirve para ver los pedidos y
  cosas así, y casi no la usa. La de diario solo aparece, o solo está activa, después de
  «Descargar ruta», y todavía no se ha grabado. Esa es la de la caja «Nombre o C.U.» donde escribe
  «Mandar a la PAX» (`PaxBluebird.esBusqueda`).
- Es una hoja de abajo: «¿Cómo quieres realizar tu búsqueda?» (`#tvBusquedaTitulo`) con dos pestañas
  (`#tabBusqueda`):
  - **«Por nombre»:** `#etPrimerApellido`, `#etSegundoApellido`, `#etNombres` y `#btnBuscarNombre`.
  - **«Por Cliente Único»:** «Número de cliente», «Ingresa los dígitos sin guiones», la caja
    `#etClienteUnico` (pista «Ej. 7847-8714-1012-34») y `#btnBuscarCU`.
- La caja de «Por Cliente Único» pone los guiones sola mientras se teclea: país, canal, sucursal y
  folio con sus ceros, como `01-01-08624-0084952`.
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
- Seguía enseñando las tareas del día anterior, el 3-dic.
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
- **Las tareas van numeradas.** Así se sabe cuáles faltan por ver.
- **Cada fila trae su fecha.** Sirve aunque se abra al día siguiente.

La especificación se escribe después de la grabación de un día de trabajo (CLAUDE.md §3).

## Lo que falta ver en un día de trabajo

- «Descargar ruta» y la lista de la ruta: si trae el número de parada, el número de cliente o las
  cifras.
- La búsqueda de diario, la que se activa con la ruta, usada con «Mandar a la PAX».
- Registrar visitas en el momento:
  - el catálogo de resultados;
  - el abono normal y el abono con campaña;
  - el compromiso de pago;
  - el ticket.
- En «Relación de operaciones», durante el día:
  - si enseña las tareas de hoy desde la primera;
  - si existe «ABONO» a secas, en ruta.
- Cómo se reparten los resultados en las categorías del tablero, y la pestaña «INVESTIGACIÓN».
- «Cobro a cliente».

## Para leer las grabaciones

- **El nombre de la ventana se queda pegado.** Al cerrarse «Consultando información», Android no
  vuelve a avisar de la pantalla de abajo. La grabación le sigue poniendo el nombre del aviso
  (`android.app.ProgressDialog`) aunque lo que trae ya sea la pantalla. Se reconoce por sus ids.
- **Al deslizar rápido se saltan filas.** La grabación guarda la pantalla cuando se detiene (como
  mucho cada 1.5 s); por eso se vieron 30 de las 34 tareas.
- **Los tiempos** salen de la hora de cada toque y de cada ventana. En la prueba:
  - entrar al tablero, unos 2.5 s;
  - «Enviar operaciones pendientes», unos 10 s;
  - abrir un cliente desde «Buscar cliente», unos 7 s;
  - abrir «Relación de operaciones», cerca de 1 s.
