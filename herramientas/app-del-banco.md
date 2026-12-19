# La app del banco · lo que se ha visto (preliminar)

> **Preliminar.** Angel (4-dic-2026): «nada confirmado aún, hasta que puedas analizar todas las
> ventanas más tarde que empiece a trabajar». Sale de lo que grabó el Bluebird el 4-dic, de 3:36 a
> 9:50 de la mañana:
> - primero, las pruebas con la app en «Fuera de horario»;
> - luego, el arranque del día: se cargó la ruta y se revisó el cobro de dos clientes, sin cobrar
>   ni formalizar nada;
> - después, la primera mañana de trabajo: la revisión de campañas de unos 20 clientes y 4 visitas
>   registradas como «Cliente no estuvo».
>
> Lo que se describe es lo que se vio en la grabación. Lo que confirmó Angel lleva su nombre y la
> fecha; lo marcado «Por confirmar» es lo que se supone a partir de lo visto. El archivo de las 19:38
> (todo el 4-dic) ya trae dos abonos y una campaña formalizada: van en «El día completo». Todavía no
> se ha grabado cómo se crea un compromiso de pago. Hasta que se vea, no se programa nada sobre eso.

Lo que se aprende de la app del banco con «Lo que grabó el Bluebird» (v538, `registroPax`). Aquí
solo van pantallas, ids, textos fijos y cómo se comporta la app. **Ningún dato de clientes:** los
archivos de la grabación no van al repo (CLAUDE.md §10). Se abren con `herramientas/registro-pax.py`.

## De dónde sale

- App `com.bancoazteca.cobranzamovil`, versión `5088.0 NuevaExperiencia (1)`. El acceso dice
  «Versión 5088». Desde las 17:36 del 4-dic, `5090.0 NuevaExperiencia (1)` (abajo, en «Cargar la
  ruta»): la revisión de la v545 corrió en la 5090 con los mismos ids.
- Sus pantallas se anuncian con el título «SMIC».
- Lo grabó el lector v539 en el Bluebird. Hubo tres envíos el mismo día:
  - las pruebas de la madrugada, de 3:37 a 5:11: 6 partes, 76 pantallas, 124 eventos y 29 formas
    de pantalla;
  - el archivo de las 7:51, que trae todo el día hasta esa hora: 43 partes, 279 pantallas, 410
    eventos y 82 formas;
  - el de las 9:50, también con todo el día desde las 3:36: 106 partes, 956 pantallas, 1426
    eventos y 171 formas. Trae la revisión de campañas y las primeras visitas.
- El de las 14:20 (lectores v539, v542 desde las 11:57 y v543 desde las 14:08) trae todo el día:
  231 partes, 2342 pantallas, 3273 eventos y 384 formas. Al final, de 14:13 a 14:18, la primera
  vuelta de la revisión automática (abajo, en «Para qué serviría»).
- El de las 19:38 (lectores v539 a v545: v544 desde las 17:42 y v545 desde las 18:38) trae todo el
  día, de 3:36 a 19:34: 428 partes, 5718 pantallas, 8178 eventos y 692 formas. De 18:38 a 19:20, la
  vuelta de la revisión con el lector v545 (abajo, en «Para qué serviría»). Con los cobros, va aparte
  en «El día completo».

## Las pantallas que se vieron

Los nombres de pantalla van sin `com.bancoazteca.cobranzamovil.`; los ids, con `#`.

Las pantallas van en el orden del día:
1. el acceso;
2. el tablero;
3. cargar la ruta;
4. la ruta («Clientes de cobranza»);
5. la búsqueda («Cobrar a otro cliente»);
6. el cobro;
7. la misión (registrar una visita);
8. lo del menú.

Lo que hizo Angel con ellas en la mañana va aparte, en «Una mañana de trabajo».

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
- **La app vuelve a pedir la contraseña sola.** De 7:00 a 9:50 se tecleó unas 10 veces.
  - De 7:43 en adelante, las 6 veces fue en «Búsqueda de clientes», después de un minuto o más sin
    tocar el Bluebird: justo mientras Angel escoge en el celular al siguiente cliente.
  - En el cobro, la oferta y la misión hubo varios minutos sin tocar, y no la pidió.
  - Las de 7:22 a 7:34 fueron entre los errores de la ruta.
  - **Por confirmar:** si es porque se apaga la pantalla del Bluebird (la grabación no lo ve) o por
    un reloj de la app en esa pantalla. Una prueba sin costo: subir el tiempo de pantalla del
    Bluebird. Si al minuto la sigue pidiendo, es la app.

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
  - «Aceptar misión» (`#btnContinuar`) abre la misión de ese cliente (abajo, «La misión de
    cobranza»).
  - **Por confirmar:** que el cliente de la tarjeta es el primero del orden de visita. Antes de 5
    de las 7 misiones del 4-dic, Angel guardó un orden nuevo en «Clientes de cobranza», segundos
    antes de aceptarla.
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

  - Cada «Cliente no estuvo» sumó uno a «Total de visitas de cobranza» y a «Sin contacto»: de 0 a
    4 con las 4 visitas de la mañana. La misión que se dejó sin resultado no contó.
  - La pestaña Investigación no se abrió.
  - **Por confirmar:** en qué renglón cae cada uno de los demás resultados de «Relación de
    operaciones».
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
- **«Hay una nueva versión disponible · Versión: 5090»** (`AlertDialog`, con «ACEPTAR») salió tres
  veces de 16:12 a 16:16, al tocar «Solicitar tareas» o «Cargar Ruta» en el tablero, después de 1
  min o más de «Consultando información». Angel tocó «ACEPTAR» cada vez. A las 17:36 la PAX ya era
  la 5090.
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

- Abajo, «Ver mapa» (`#btnMapa`). Se abrió una vez, unos segundos: un mapa con un botón de
  ubicación (`#btnUbicacion`).
- El 4-dic traía 25 clientes, todos con dirección y con atraso.
- **No trae número de parada:** el orden es el de la lista.
- **El orden de visita se cambia** arrastrando la tarjeta y se guarda con «Guardar». Sale
  «Consultando información» y luego «Atención · Se actualizó correctamente el orden de visita. ·
  ACEPTAR» (`androidx.appcompat.app.AlertDialog`). Angel lo guardó 5 veces en la mañana, cada vez
  segundos antes de «Aceptar misión».
- Al abrirla salió un aviso: «Tienes 1 cliente en riesgo de pase · Solo cobrando el atraso evitas
  la penalización.» con «Entendido». Volvió a salir al abrirla más tarde.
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
- El número completo aparece en la caja sin que la grabación vea tecleo. Queda con guiones y con
  todos sus ceros (país-canal-sucursal-folio).
  - Lo pone «Mandar a la PAX» (Angel, 4-dic). El lector escribe el número de un jalón, y Android no
    avisa eso como tecleo.
  - Luego salen «Consultando información» y el cliente buscado. Así se vio funcionar «Mandar a la
    PAX» con la app del banco de verdad: el número quedó entero.
  - En la mañana del 4-dic, todas las búsquedas fueron así: ninguna se tecleó.
  - **Los guiones los pone la PAX** al escribirse el número, también de un jalón (v543, 14:13): el
    lector escribió los 16 dígitos solos y la caja quedó «01-01-…». **Salvo si la caja ya tenía
    esos mismos dígitos** (al buscar otra vez al mismo cliente): ahí se quedaron sin guiones y al
    buscar salió «Debes capturar un CU válido (Ej. 01-01-01234-1234).» con «ACEPTAR» (el aviso de
    siempre, `#message` y `#button1`). Con la caja vacía o con otro cliente, siempre los puso.
    Desde la v544 Conv·AU no reescribe el mismo número y nunca busca uno sin guiones
    (`PaxBluebird.aEscribir`).
- Cada resultado (`#cvInfoCliente`, en `#rvClientes`) trae:
  - la foto (`#civCliente`) y el nombre, nombre primero (`#tvNombreCliente`);
  - «CU: …» sin ningún cero de relleno (`#tvCU`, como `1-1-8624-84952`);
  - «RFC: …», o «RFC: S/I» si no hay (`#tvRFC`);
  - `#ivDetalleVisita`.
- Al tocar un resultado sale «Consultando información» unos 3 s, y luego el cobro.
- **Los avisos que salieron en vez del cliente:**

  | Aviso | Cuántas veces |
  |---|---|
  | «Por el momento no puedes recibir abonos de este cliente» | 11, con 6 clientes, ninguno de la ruta de hoy. Sale de 3 a 5 s después de tocar el resultado. Angel los volvió a intentar: a uno, 4 veces |
  | «No se encontro información con los datos porporcionados» (así escrito) | 1 |
  | «No se cuenta con cobertura para realizar la operación» (archivo de la noche) | 4: tres seguidas con un cliente, a mano (15:14), y una en la revisión (18:59), con un cliente al que antes le salió dos veces el de los abonos. Sale de 1 a 7 s después de tocar el resultado. Con el de la revisión, al seguir, abrió |

  «Lo sentimos! El cliente no pertenece a tu portafolio.» salió una vez, pero no al tocar un resultado: salió al tocar
  «Planes de pago 0 disponibles» (abajo, «Pago de otra cantidad»).

  El de la cobertura tiene la misma forma que los demás (`AlertDialog` «Atención», `#message` y
  `#button1` «ACEPTAR»). La revisión de la v545 no lo conocía y se detuvo. **Desde la v546** lo
  reintenta como el de los abonos (abajo), y los dos cuentan juntos para los 4 reintentos; si no
  abre, se detiene con lo que dijo la PAX en vez de pasar al siguiente, que fallaría igual.
  **Por confirmar:** si es la señal del Bluebird.

  **Por confirmar:** por qué no se pueden recibir abonos de esos clientes.

  En el archivo de las 14:20, el aviso salió con 15 clientes en la mañana, casi siempre de 3 a
  5 s después de tocar el resultado (29 avisos, de 2.9 a 5.1 s). Angel volvió a tocar el
  resultado 1 o 2 s después (de 0.9 a 3 s):
  - con 2 de ellos, al tercer intento abrió el cobro y llegó a la oferta;
  - con otros 2, al cuarto o quinto intento salió «no pertenece a tu portafolio».
  - Una vez salió con un cliente que la revisión acababa de abrir dos veces en 3 min, cuya
    oferta se calculó las dos veces.
  Desde la v545 la revisión lo reintenta como Angel, ahí mismo: «ACEPTAR», 1 s en «Búsqueda de
  clientes» y otra vez su resultado, hasta 4 veces (la v543 y la v544 lo intentaban una vez más,
  al final de la vuelta).

  **Casi siempre es pasajero** (vuelta de la v545, archivo de la noche, 18:38 a 19:20): de 89
  visitas, a 53 les salió el aviso; 34 abrieron al reintentarlo ahí mismo, casi todas después de
  1 a 4 avisos, y 19 no abrieron en los 5 intentos. A 12 de esos 19 la revisión los volvió a mandar
  al final de la vuelta que siguió a «Seguir» (los que la PAX no dejaba abrir van al final), de 22
  a 36 min después: abrieron 9.

### El cobro · `views.nuevaexperiencia.host.views.CCHostActivity`

Es una sola ventana para varias pantallas, que se distinguen por `#tvMainTitle`. El 4-dic se
recorrió con unos 20 clientes, sin cobrar ni formalizar nada.

**Los botones se anuncian «editables».** Android da con la bandera «se escribe» casi todos los
botones de la PAX, aunque su clase es Button: `#btnContinuar`, `#btnCancelar`, `#btnNegative`,
`#btnPositive`, `#btnFormalizar`, `#btnCalcular`, `#btnSiguienteOpcion` y `#buttonPagar`. Un toque
largo en «Continuar» abrió «Autocompletar», como en una caja de texto. No lo son: `#button1` de los
avisos ni los renglones (`#clOpcionPlan`, `#tvSiguienteOpcion`, `#cvInfoCliente`). Las cajas de
verdad son de la clase EditText: `#tvBusqueda`, `#etMontoAbono`, `#etPagoInicial` y `#etContrasena`.
Por eso la revisión de la v543 no tocaba «Continuar» (abajo).

Al abrir un cliente, en vez del pago sugerido pueden salir otras tres pantallas:
- **«Campaña especial»** (se vio con un cliente):
  - «Súper descuento · Informa el gran descuento»;
  - «Tenemos una oferta por tiempo limitado para pagar mucho menos y liberarse del atraso.
    ¡Aprovéchalo hoy!»;
  - «Conocer el descuento» (`#btnContinuar`) e «Ir a pago sugerido» (`#btnCancelar`). Angel tocó
    «Ir a pago sugerido».
- **«Plan de pago»**, con un cliente que ya tiene un plan: «Pago requerido plan», «Atraso plan»,
  «Pago Semanal Plan», «Cobrar», «Ir a Pago de otra cantidad» y «Pago para liquidar». Angel
  regresó a la búsqueda de inmediato.
- **«Pago Comprometido»** (archivo de la noche, un cliente: a mano a las 16:39 y en la revisión de
  las 19:01), con un cliente que tiene un compromiso de pago para hoy:
  - `#tvInstrucciones` «Di: Te visito por el compromiso que acordamos hoy.»;
  - `#tvTitle` «Pago Comprometido» con su cifra (`#tvMontoPago`), «Fecha» «Hoy» y «Hora» con la
    hora del compromiso (`#tvFecha`, `#tvHora`);
  - «Cobrar» (`#buttonPagar`);
  - abajo, `#tvPagoSugerido` «Pago sugerido · Cobra $…» y `#tvFinalizarCredito` «Pago para
    liquidar $…».
  - A las 16:39 Angel regresó. A las 19:06 tocó «Pago sugerido», que abrió el «Pago sugerido» de
    siempre, y luego «Pago requerido · Cobra $…». De regreso, con «atrás», «Pago sugerido» volvió a
    «Pago Comprometido» y este a la búsqueda.
  - La revisión de la v545 no la conocía y se detuvo. **Desde la v546** toca «Pago sugerido»,
    como Angel, y sigue.

1. **«Pago sugerido»** (`#includeSugerido`):
   - la cifra (`#tvMontoPago`) y, debajo, «Atraso» y «Moratorios» (`#tvAtraso`, `#tvMoratorios`).
     Aquí `#tvAtraso` es dinero; en la ruta, el mismo id son los días. **Desde la v552**, con «Atraso
     $0» (o «$0.00») la revisión lee esta pantalla y regresa sin abrir los planes (Angel, 9-dic: «si
     su atraso es 0 que no vaya hasta planes»);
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
   - De 20 clientes, 17 tenían 2 planes, 1 tenía uno y 2, ninguno («Planes de pago 0
     disponibles»). Con 0, Angel ya no abre la lista, así que la PAX no llega al aviso «El cliente
     no tiene planes de pago disponibles», que hasta la v541 era lo único que «Leer de la PAX»
     reconocía como «sin planes» (`LecturaPax`, `Pantalla.SIN_PLANES`). **Desde la v542**
     (`Gala.LISTA_CAMPANAS`), «Pago de otra cantidad» con «Planes de pago 0 disponibles» también es
     «sin planes»; con 1 o más, esa pantalla no se guarda.
   - Una vez Angel sí tocó «Planes de pago 0 disponibles»: salió «Consultando información» y luego
     «Lo sentimos! El cliente no pertenece a tu portafolio.» (`ComponentDialog`, con «Cancelar» y
     «Reintentar»). Al cerrarlo volvió a «Pago de otra cantidad», todavía con 0.
   - **Desde la v552** la revisión también lo toca (Angel, 9-dic: «si dice 0 campañas necesito que
     aún así presione el botón»), después de leer la pantalla. Con «no pertenece a tu portafolio»
     toca «Cancelar» y el celular borra al cliente de la cartera; con «El cliente no tiene planes de
     pago disponibles», «Cancelar» y «sin campaña»; si la PAX no hace nada, «sin campaña».
     Los ids del aviso «no tiene planes de pago disponibles» se confirmaron con la grabación del
     8-dic (app 5090): es el mismo `ComponentDialog` que «no pertenece» (`#ivIcn`, `#tvTitle`
     «Atención», `#tvMsg` con el mensaje, `#btnNegative` «Cancelar» y `#btnPositive` «Reintentar»).
   - **Qué sale al tocar el 0** (grabación del 8-dic: 15 veces del 4 al 8-dic, 13 a mano y 2 de la
     revisión v552): siempre «Consultando información» primero. Luego, como 1.5 s después del
     toque, uno de los dos avisos (14 veces), o «Planes de pago» con la lista vacía y sin ningún
     aviso (1 vez, con la revisión; se quedó así 20 s). Con el mismo cliente, a los pocos segundos,
     salió «no pertenece»: la PAX no siempre contesta lo mismo.
   - **Al cerrar el aviso con «Cancelar»**, la PAX vuelve a «Pago de otra cantidad», o abre «Planes
     de pago» con la lista vacía (6 de las 14 veces con aviso). Esa pantalla no se va sola: Angel le
     daba «atrás».
   - **La v552 se trababa en esa lista vacía** (Angel, 9-dic: «No funciona, se traba»): no la
     conocía y se detenía, después de tocar el 0 y al regresar después de «Cancelar» (con
     «no pertenece», sin borrar al cliente). **Desde la v553** la reconoce (punto 4).
   - **Otros avisos en el mismo diálogo** (grabación del 4 al 17-dic, app 5090 y 5091): al tocar
     «Planes de pago N disponibles», después de «Consultando información», la PAX también contesta
     con otros mensajes, en el mismo `ComponentDialog` (`#tvTitle` «Atención», `#tvMsg`,
     `#btnNegative` «Cancelar» y `#btnPositive` «Reintentar»):
     - «Lo sentimos! El cliente tiene saldos inconsistentes, favor de levantar una aclaración»
       (9, 13 y 15-dic);
     - «Durante el día se recibieron abonos del cliente. Por tal motivo no se puede ofrecer una
       alternativa de pago hoy, pero si se pueden seguir recibiendo pagos.» (7, 9 y 14-dic; el 7,
       con 2 planes);
     - «Lo sentimos! El cliente tiene diferentes día de pago en sus pedidos.» (9-dic);
     - «Lo sentimos! El cliente esta anclado con plan activo.» (13-dic);
     - «Lo sentimos! No es posible generar plan de pago, ya que el cliente ya tuvo una
       reestructura.» (13-dic).

     Al cerrarlo con «Cancelar» pasa lo mismo que con los otros dos: vuelve a «Pago de otra
     cantidad» o abre la lista vacía. En toda la grabación nadie tocó «Reintentar».
   - **La v553 se detenía en ellos** (Angel, 17-dic: «La aplicación se sigue deteniendo al
     comprobar campañas porque sigue sin detectar diferentes ventanas»): las 11 veces que la
     revisión se detuvo en «una pantalla que no conozco» (9 y 13-dic) fue uno de estos, siempre
     tras tocar el 0. Con «Seguir» volvía al mismo cliente y se detenía otra vez. **Desde la v556**
     la revisión reconoce el diálogo por su forma, diga lo que diga (`RecorridoPax.AVISO_PAX`):
     toca «Cancelar» y regresa. Tras el 0 queda «sin campaña»; con planes o en otro paso, «sin
     oferta» con lo que dijo la PAX. «no pertenece» y «no tiene planes» siguen como estaban.
   - **Los demás diálogos** de la app (`ComponentDialog`, con `#tvTitle` y `#tvMsg`) traen otros
     botones, y la revisión no los toma por este (si uno sale en la revisión, se detiene sin tocar
     nada). En la grabación del 4 al 17-dic:
     - «Cancelar» y «Confirmar»: «¿Cambiar lugar de visita?» (9-dic);
     - solo «Aceptar»: «Ruta descargada», «Error al descargar ruta» y «Error al enviar
       operaciones»;
     - «Ahorita no» y «Sí, vamos»: «Error al descargar ruta» (15-dic);
     - solo «Ingresar otros montos»: «No hay ofertas para estos montos» (7-dic);
     - solo «Entendido»: «¡Gracias por el apoyo!», «Tienes N clientes en riesgo de pase» y «No
       tienes conexión a internet». «¡Gracias por el apoyo!» trae el nombre de una persona en el
       mensaje.
4. **«Planes de pago», la lista**:
   - «Es hora de ofrecer planes» (`#tvOfrecerPlanes`);
   - entre comillas, lo que el banco sugiere decir: «“No te preocupes, tengo soluciones para ti. Se
     trata de planes de pago para ayudarte con la deuda”»;
   - «Planes para el cliente» y los planes, en `#rvOpcionesPlanes` (`#clOpcionPlan`,
     `#tvNombrePlan`). El primero dice «El mejor plan» (`#tvMejoprPlan`, así escrito).
   - **La lista vacía** (grabación del 8-dic, app 5090): la misma pantalla, con `#rvOpcionesPlanes`
     sin ningún `#clOpcionPlan` (mide 0 de alto y Android la da no visible) y «Continuar» apagado.
     Sale después de tocar «Planes de pago 0 disponibles» (punto 3). **Desde la v553** la revisión
     la reconoce (`RecorridoPax.PLANES_VACIA`) y no toca nada en ella: si sale tras tocar el 0 y
     se queda 1.5 s, es «sin campaña» y le da «atrás»; de regreso, «atrás» también ahí. Con 1 o
     más planes, si la lista viene vacía, se detiene y lo dice.
   - Los nombres van sin acentos. De 18 clientes con lista, 16 tenían «Regularizacion Especial» y
     «Liquidacion Especial»; 1, solo «Liquidacion Especial»; y 1, «Regularizacion Legendaria» y
     «Liquidacion Legendaria». «Leer de la PAX» no depende del nombre del plan.
   - **El orden cambia según el cliente** (Angel, 4-dic: «a veces intercalan posiciones»): primero
     va el que la PAX marca «El mejor plan», y a veces es la liquidación. En el archivo de las 14:20,
     de 22 clientes con lista, con 12 iba primero la regularización y con 10 la liquidación. No se vio
     que cambiara con el mismo cliente (17 se abrieron más de una vez). Salieron también
     «Liquidacion Inmediata» y «Regularizacion inmediata».
     - Por eso la revisión escoge el plan por su nombre, nunca por su lugar
       (`RecorridoPax.planAElegir`: el primero que empieza con «Regularizacion»; si no hay, el que
       haya). A las 14:15 tocó «Regularizacion inmediata», que estaba segunda.
     - La lista de campañas tampoco depende del lugar (`CampanasZona`): con solo la liquidación,
       dice «Solo liquidación».
     - La caja de la oferta tampoco, desde la v549 (`LecturaPax.ofertaDeLaCampana`): toma la
       regularización con el criterio de la lista; con solo la liquidación, no se llena.
     - A mano, algunas veces también se abrió la liquidación después de la regularización. La
       revisión lee solo la regularización.
   - «Continuar».
5. **«Planes de pago», el atraso**:
   - «Explica el problema del atraso» (`#tvExplicaProblema`);
   - «Pagos atrasados», «Saldo atrasado», «Moratorios» y «Pago semanal», con sus cifras;
   - «Pago sugerido para hoy» (`#tvPagoNecesario`);
   - `#tvMensajeSituacionCliente` «Para que la deuda no siga creciendo, hoy necesita cubrir $… en un
     solo pago.»;
   - «Continuar». Luego sale el aviso «Calculando la oferta · Espera un momento.», como 1 s.
   - **En vez de la oferta pueden salir dos avisos** (archivo de la noche), con la forma de siempre
     (`AlertDialog` «Atención», `#message` y `#button1` «ACEPTAR»):
     - «No se puedieron consultar los plazos para el plan. Valida tu conexion a internet.» (así
       escrito). Salió una vez, a mano (16:30): con «ACEPTAR» quedó otra vez el atraso, y otro
       «Continuar» sí calculó la oferta. **Desde la v546** la revisión hace lo mismo, hasta 4
       veces; si no sale, se detiene con lo que dijo la PAX.
     - «El pago semanal debe de estar dentro del rango permitido». Salió con un cliente las 4
       veces que se le pidió la oferta (19:20 a 19:29; la ventana se anunció 5 veces). Con
       «ACEPTAR» queda la oferta vacía (abajo). **Desde la v546** la revisión regresa y lo anota
       «sin oferta» con lo que dijo la PAX (cuenta como revisado) y sigue con el siguiente.
       **Por confirmar:** si es por la cifra que propone la PAX: la calculadora de la oferta vacía
       trae los dos rangos.
6. **«Planes de pago», la oferta** (`#flContentPlanes`): una tarjeta por página en `#rvPlazos`
   (`#clInfoPlan`).
   - «El mejor plan para …» con el nombre del cliente (`#tvMejorPLan`), y el plan (`#tvNombrePlan`).
   - Lo que promete (`#tvDescripcion`, `#tvDescripcion2`):
     - Regularización: «Más tiempo para pagar · y con pagos semanales más pequeños»;
     - Liquidación: «Ahorra más · Paga más rápido y con menos dinero».
   - «Inicial», «Semanal» y «Promoción» (`#tvInicialValor`, `#tvSemanalValor`, `#tvPromocionValor`).
   - «Plazo» (`#tvSemanasPlazo`): en la primera página, siempre «0 semanas».
   - «Total a pagar con el plan» (`#tvTotalPlan`).
   - «Formalizar plan» (`#btnFormalizar`). No se tocó.
   - `#layoutDots` marca dos páginas. La segunda se vio una vez, deslizando `#rvPlazos`: la misma
     regularización en semanas, con «Semanal» mayor que $0, un plazo en semanas e «Inicial» menor
     que el total.
   - Abajo, «Calcular otra oferta» (`#tvCalcularOferta`). Se abrió una vez, y Angel salió sin
     calcular. Es una calculadora (`#clCalculadora`) con:
     - «Pago inicial» y «Pago semanal» (`#etPagoInicial`, `#etPagoSemanal`), cada uno con «De $…
       hasta $…» (`#tvRangoInicial`, `#tvRangoSemanal`);
     - «Calcular» (`#btnCalcular`), «Plazo» y «Total a pagar con el plan».
   - Con Regularización estaba también «Siguiente opción» (`#btnSiguienteOpcion`).
   - **La oferta vacía**, después del aviso del rango permitido: «Planes de pago» con `#rvPlazos`
     sin ninguna tarjeta (ni `#clInfoPlan`, ni «Inicial», ni «Formalizar plan»), `#layoutDots`,
     «Calcular otra oferta», «Siguiente opción» y la calculadora (`#clCalculadora`,
     `#bsCalculadora`, «Calcular otra oferta» en `#tvHeaderCalculadora`): «Pago inicial» y «Pago
     semanal» con sus cajas y «De $… hasta $…», y «Calcular». Angel regresó con «atrás» al atraso.
     La calculadora también viene en la oferta de siempre: la revisión reconoce la vacía porque no
     trae «Inicial» ni «Formalizar plan» (`RecorridoPax`, `OFERTA_VACIA`).

**Angel (4-dic):**
- «Regularizacion Especial» es la campaña que él copia de la PAX (CLAUDE.md §11).
- Lo que el cliente paga con ella es la cifra de «Inicial», no la de «Promoción».

Lo demás, con las ofertas que se vieron el 4-dic (18 clientes):
- En la primera página, «Inicial» siempre fue igual a «Total a pagar con el plan» y «Semanal»
  venía en $0.
- «0 semanas» cuadra con que se paga en una sola vez. En los archivos del banco, el plan recién
  registrado sale sin plazo: `fiPlazo` 0 en `DetallePlanPago` (`archivos-del-banco.md`, «Campañas y
  ofertas»).
- En «Regularizacion Especial», «Promoción» fue el pago sugerido menos «Inicial» en 13 de 16
  ofertas: lo que se ahorra. Así la toma «Leer de la PAX», que no la guarda desde la v503
  (`LecturaPax`, CLAUDE.md §11). En las de liquidación no cuadró nunca.
- **Contra el pago requerido:** el «Inicial» de «Regularizacion Especial» quedó abajo del
  requerido en 11 de 16 ofertas (ninguna igual); el de «Regularizacion Legendaria», también abajo.
  El de las de liquidación quedó siempre arriba.
- «Leer de la PAX» espera las mismas etiquetas que salen en la grabación: «Pago sugerido», «Pago
  requerido», «Pago para liquidar», «Explica el problema del atraso», «Pago sugerido para hoy» y,
  en la oferta, «El mejor plan para», «Inicial», «Semanal», «Promoción», «Plazo» y «Total a pagar
  con el plan».

### La misión de cobranza · registrar una visita

Va en la misma ventana del cobro (`CCHostActivity`). Arriba, cinco pasos (`#tvTitulo`): «Prepárate»,
«En ruta», «Localiza», «Contacta» y «Cobra».

El 4-dic se aceptaron 7 misiones:
- 4 terminaron en «Cliente no estuvo» con «Nadie» (8:51, 9:09, 9:22 y 9:34);
- la primera se dejó en «Cliente no contactado», sin escoger motivo;
- la segunda se recorrió hasta el cobro y se dejó. Ese cliente volvió a salir en la última, que
  seguía abierta al acabar la grabación.

1. **«Resumen del cliente»**:
   - el cliente: `#tvName`, `#tvCU`, `#tvUltPago`, `#tvRequerido`, `#tvDiasAtraso`, `#tvTipoCasa`
     y `#tvOrigen`;
   - el lugar: «Dirección», «Fachada», «Referencias», «Ver otros lugares» (`#tvMasLugares`),
     `#tvTipoContacto`, la distancia (`#tvDistancia`) y el tiempo (`#tvTiempo`);
   - «Ver expediente» (`#btnExpediente`) e «Iniciar Viaje» (`#btnIniciarViaje`).
2. **«Expediente del cliente»** (`views.nuevaexperiencia.expediente.views.CCExpedienteActivity`),
   con «Ver expediente». Tiene cuatro pestañas; entre ellas, «Pedidos» y «Gestiones». Trae:
   - «Detalles del atraso»: pagos atrasados, días, saldo atrasado, moratorios y el total;
   - «Detalle de pagos»: la periodicidad, el pago semanal, el pago en sucursal, «Capacidad de pago»
     y «Próxima fecha de pago»;
   - «Detalle del préstamo»: el saldo total y «Saldo para liquidar»;
   - los documentos, como «Comprobante de domicilio», y los pedidos, como «Celulares y computo».
3. **«En ruta»**, con «Iniciar Viaje»:
   - primero, «Elige un GPS»: «Mapa en la Pax» (`#rbBancoAzteca`), Google Maps (`#rbGoogleMaps`) o
     Waze (`#rbWaze`), y «Continuar»;
   - luego, el mapa «Misión de cobranza»: minutos, hora de llegada y kilómetros; el cliente
     (`#tvClienteNombre`, `#tvClienteCU`, `#tvClienteTelefono`); «Dirección», «Referencias» y
     «Fachada»; «Volver a centrar», «Ayuda» (`#btnProblema`) y «Llegué» (`#btnLlegue`).
4. **Lejos del domicilio**, al tocar «Llegué» (se vio una vez):
   - «Ubicación incorrecta · Detectamos que te encuentras lejos del domicilio de …. · Selecciona
     una opción», con «Continuar visita» (`#rbContinuar`) y «Agregar domicilio alterno»
     (`#rbAgregarDomicilio`);
   - con «Continuar visita»: «Para ganar debes cobrar · Tu gestión esta fuera de 150 mts · logra la
     cobranza para que te cuente», con «Cancelar» y «Continuar».
5. **«Confirmación de domicilio»**: «Verifica que sea el lugar indicado. Si los datos no coinciden,
   actualízalos.», con «Continuar» y «Reportar domicilio».
6. **«Contacto con …»**, con el nombre del cliente en el título:
   - «Asegúrate de estar con la persona correcta y muéstrale tu gafete al saludar.»;
   - el nombre (`#tvNombreCliente`) y **el número del cliente** (`#tvClienteUnico`);
   - «Datos de contacto», «Iniciar cobranza» (`#btnIniciarCobranza`) y «Sin contacto o
     aclaración» (`#btnNoContacto`);
   - al entrar, un aviso: «Toca la puerta y contacta · Si nadie abre, usa los datos de contacto o
     pregunta a los vecinos.», con «Entendido».

   5 de las 7 veces, «Aceptar misión» abrió directo aquí, sin «Resumen del cliente»; en una de
   ellas, después del aviso pasó a «En ruta». **Por confirmar:** de qué depende.
7. **«Iniciar cobranza»** pregunta «¿Estás con el cliente?»: «Sí, estoy con el cliente» o «Es un
   familiar o tercero», con «Regresar» y «Continuar». Luego viene el paso «Cobra», que es el cobro
   de arriba, desde «Pago sugerido».
8. **«Sin contacto o aclaración»** pregunta «¿Qué está pasando?»: «Cliente no contactado»
   (`#rbNoContactado`) o «El cliente solicita una aclaracion» (`#rbSolicitaAclaracion`).
9. **«Cliente no contactado»**: «Elige el motivo por el cual no hubo contacto». Los motivos son
   «Cliente no estuvo» (`#rbClienteNoEstuvo`), «Cambió de domicilio» (`#rbCambioDomicilio`),
   «Cliente finado» (`#rbClienteFinado`) y «Nunca vivió ahí» (`#rbNuncaVivioAhi`), con «Continuar».
10. **«Cliente no estuvo»** pregunta «¿Quien recibe?»: «Vecino», «Nadie», «Familiar» o «Compañero
    de trabajo», con «Continuar».
11. **«Resultado de visita»**, con «Grabar reseña», que abre **«Tu bloc de notas»**:
    - «Este es tu espacio para registrar todo lo que observaste del cliente.» y «¿Qué nota quieres
      agregar?»;
    - dos pestañas: «Texto», con la caja `#etComentarios` (la pista es de la app: «Ej. María es
      amable y la encuentras después de las 9 de la tarde.»), y «Audio», con `#tvTimer` y
      `#btnMainAction`;
    - «Finalizar».

    La nota no es obligatoria: 3 de las 4 veces, Angel tocó «Finalizar» sin escribir nada. La otra
    pasó a «Audio» y tocó dos veces `#btnMainAction`, con 5 s entre uno y otro.
12. Sale «Consultando información» de 3 a 4 s; luego, «¡Gracias por el apoyo! · Tu participación
    mejorará las notas que podrás consultar de …. · Entendido», y el tablero.

Para «Cliente no estuvo», de «Sin contacto o aclaración» a «¡Gracias por el apoyo!» son 8 toques y
de 20 a 50 s. Con «Aceptar misión», el aviso y, cuando sale, el viaje, son de 10 a 15 toques.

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

## Una mañana de trabajo (4-dic)

De 7:42 a 9:44, Angel alternó dos cosas: revisar campañas en la PAX y registrar visitas.

### Revisar campañas

Angel (4-dic): «voy checando de uno por uno si tienen campañas que sean beneficiosas y así puedo
conseguir un abono y les mando mensaje».

- Abrió 26 clientes desde la búsqueda, todos con «Mandar a la PAX». De ellos, 15 eran de la ruta
  de hoy. Llegó a la oferta de 18, entre ellos los 15 de la ruta.
- Con cada uno hace lo mismo: tocar el resultado → «Pago requerido · Cobra $…» → «Ir a Pago de
  otra cantidad» → «Planes de pago · N disponibles» → el plan → «Continuar» dos veces →
  «Calculando la oferta» → la oferta. Son 7 toques y unos 12 s.
- Para volver a la búsqueda son 4 o 5 «atrás». Uno pasa otra vez por «Consultando información», que
  vuelve a cargar la lista de planes.
- A veces compara la regularización con la liquidación del mismo cliente: «Calculando la oferta»
  salió 20 veces.
- Cuando va seguido, revisa un cliente cada 1.5 a 2 min. A veces pasan de 4 a 6 min entre uno y
  otro. **Por confirmar:** si es cuando escribe el mensaje.
- No llegan a la oferta los de 0 planes, el que ya tenía un plan («Plan de pago») y los de «Por el
  momento no puedes recibir abonos de este cliente».
- La PAX le pide la contraseña mientras escoge en el celular al siguiente cliente (arriba, en
  «Acceso»).

### Registrar visitas

- 4 visitas «Cliente no estuvo» con «Nadie» (arriba, «La misión de cobranza»).
- Antes de cada misión, cambió el orden de visita en «Clientes de cobranza» y lo guardó.
- Durante las misiones la PAX no pidió la contraseña.

## Para qué serviría (ideas, sin especificar)

**Revisar campañas de corrido.** Lo que ya se sabe:
- «Mandar a la PAX» ya pone el número sin teclear, y «Leer de la PAX» ya lee la oferta.
- «Leer de la PAX» todavía no distingue dos casos: el cliente que ya tiene un plan («Plan de pago»)
  y el que no se puede cobrar («Por el momento no puedes recibir abonos de este cliente»). Los 0
  planes de «Pago de otra cantidad» ya los lee desde la v542.
- Para decir cuál es beneficiosa hay un dato: el «Inicial» de «Regularizacion Especial» quedó abajo
  del requerido en 11 de 16 ofertas. **Angel aprobó el criterio** (abajo de su requerido): es la
  especificación de PLAN-GALA §67, y su paso 1 (la lista de campañas de la zona) salió en la v542.
  Desde la v548, dentro de cada grupo manda el % abajo de su sugerido (Angel: «entre mayor % debajo
  del sugerido es mejor»).
- Con el siguiente cliente ya escogido, no pasaría el minuto sin tocar el Bluebird en el que la PAX
  pide la contraseña.
- **Desde la v543 el Bluebird las revisa solo** (paso 2 de §67, `RecorridoPax`). Reconoce cada
  pantalla por el id de sus vistas y su texto, los mismos de arriba: el resultado con su `#tvCU`
  (sin ceros de relleno), `#tvSiguienteOpcion` en «Pago sugerido» y «Pago requerido», el renglón
  «Planes de pago · N disponibles», `#clOpcionPlan` con su `#tvNombrePlan`, `#btnContinuar` en la
  lista y en el atraso, `#btnCancelar` («Ir a pago sugerido») en «Campaña especial» y los botones
  de los avisos. Ahí ya distingue «Plan de pago» y «Por el momento no puedes recibir abonos…»
  (`con_plan` y `bloqueado`); «Leer de la PAX» sigue sin distinguirlos. Si la app del banco cambia
  un id o un texto, la revisión se detiene en ese paso y lo dice: hace falta una grabación nueva
  para ajustarla.
- **La primera vuelta (archivo de las 14:20, lector v543)**:
  - Salieron bien:
    - uno que no se encontró (aviso «No se encontro información»);
    - tres de 0 planes: buscar, abrir, «Pago requerido», «Ir a Pago de otra cantidad» y de
      regreso, en unos 13 s cada uno (de 12.7 a 13.9 s; el que no se encontró, en 2 s).
  - Entre uno y otro, el Bluebird se quedaba quieto en «Búsqueda de clientes» de 16 a 28 s: el
    celular mandaba uno cada 30 s. Desde la v545 manda el siguiente en cuanto contesta el
    anterior.
  - Con el primero que tenía planes, la revisión escogió «Regularizacion inmediata» y no tocó
    «Continuar»: es el botón «editable» de arriba. Angel siguió a mano hasta la oferta.
  - Con «Seguir» salió el mismo cliente, y su número ya estaba en la caja: «Debes capturar un CU
    válido» (arriba, en «Búsqueda de clientes»).
  - Al escoger el plan no cambia nada en la pantalla, ni con el toque de Angel: en la mañana tocó
    «Continuar» de 0.1 a 0.9 s después, 36 veces.
  - Las dos fallas se corrigen en la v544.
- **La vuelta de la v545 (archivo de la noche, 18:38 a 19:20, PAX 5090)**:
  - 89 visitas a 77 clientes: 54 sin planes, 13 con su oferta, 1 con plan, 19 que la PAX no dejó
    abrir en 5 intentos y 2 en los que se detuvo.
  - Entre un cliente y el siguiente, de 2 a 3 s (con la v543, de 16 a 28 s). Uno sin planes que
    abrió al primer toque tardó de 10.7 a 14.7 s; uno con oferta, de 20.6 a 24.3 s. Con los
    reintentos del aviso de los abonos, hasta 35 s.
  - A las 18:45 Angel dejó la vuelta a medio cliente para registrar una visita en la PAX; al volver
    al tablero, la vuelta buscó otra vez a ese cliente y siguió.
  - La PAX pidió la contraseña dos veces, las dos con Angel en el tablero: a las 18:45, en esa
    visita, y a las 19:05, con la vuelta detenida. Mientras la vuelta corría sola no la pidió.
  - Los reintentos del aviso de los abonos están arriba, en «Búsqueda de clientes».
  - Se detuvo 3 veces, las 3 en pantallas que no conocía: el aviso de la cobertura (18:59),
    «Pago Comprometido» (19:01) y el aviso del rango permitido (19:20). Con el de los plazos, que
    salió a mano a las 16:30, son las cuatro que atiende la v546 (arriba, cada una en su pantalla).

**Anotar sola la visita que se registra en la PAX.** La misión trae el número del cliente:
- «Contacto con …» (`#tvClienteUnico`) y «Resumen del cliente» (`#tvCU`);
- el resultado está en lo que se escoge («Cliente no contactado», «Cliente no estuvo», «Nadie»…), y
  termina con «¡Gracias por el apoyo!»;
- así, «Cliente no estuvo» → gestionado, con su hora, sin casar por nombre.

**Leer «Relación de operaciones».** Sirve para lo que no pasa por la misión y para el abono, que
todavía no se ha visto en la misión:
- un abono → cobrado, con su importe;
- el par abono + «CLIENTE NO PUEDE PAGAR» → abono con campaña de regularización, y la campaña
  aplicada ese día;
- «CLIENTE NO ESTUVO» → gestionado, con su hora.

Lo que ya se sabe que pesa en su diseño:
- **La fila trae el nombre y no el número.** Habría que casar por nombre, en cualquier orden. Si
  no hay exactamente un cliente que coincida, no se adivina: se dice cuál no se pudo casar.
- **La ruta sí trae el número** («Clientes de cobranza»), aunque con el folio sin sus ceros.
- **Las tareas van numeradas.** Así se sabe cuáles faltan por ver.
- **Cada fila trae su fecha.** Sirve aunque se abra al día siguiente.

Cada especificación se escribe aparte, cuando Angel la pida (CLAUDE.md §3). La de anotar visitas,
además, después de ver un abono y un compromiso.

## El día completo (archivo de las 19:38)

Trae todo el 4-dic, de 3:36 a 19:34: 428 partes, 5718 pantallas, 8178 eventos y 692 formas de
pantalla, con los lectores de la v539 a la v545 (arriba, en «De dónde sale»). En la tarde, la app del
banco pasó de la versión 5088 a la 5090: el acceso ya decía «Versión 5090» a las 16:18.

### El día en cifras

Del tablero al final del día:
- 39 visitas de cobranza. En 35 no había nadie («Cliente no estuvo»).
- 3 en «Abonos» (uno, con campaña), 1 en «Planes de pago», 0 compromisos y 0 negativas.
- «Efectivo por rendir» terminó en la suma de los tres cobros. «Te falta $… para ir a rendir» cuenta
  hasta $10,000.

De los clientes que se abrieron en el cobro:
- **El requerido** es «Atraso» más «Moratorios», en las 137 lecturas.
- **El sugerido** es el requerido más el pago semanal, con 51 de 53 clientes. Con los otros 2, menos.
- 40 de 136 tenían el requerido en $0.
- **Lo menos que acepta «Pago de otra cantidad»** («Informa que la cantidad debe ser igual o mayor
  $…») es el 20% del requerido, redondeado hacia arriba, y nunca menos de $50, en las 92 lecturas.
  - Con menos, `#tvMontoPago` dice «La cantidad debe ser igual o mayor a $…».
  - Una vez Angel tecleó el pago semanal del cliente, abajo de ese mínimo, y tuvo que subirlo.
- **«Regularizacion Especial»:**
  - «Inicial» más «Promoción» fue el sugerido en 38 de 52 ofertas, y nunca quedó abajo de él en
    las de un solo pago: lo que cubre la campaña llega por lo menos a su sugerido;
  - «Inicial» quedó abajo del requerido en 30 de 52 y arriba en 22.
- **«Liquidacion Especial»:** «Inicial» fue de 49% a 96% de su «Pago para liquidar» (9 ofertas).
  «Promoción» no es esa diferencia.
- **«El mejor plan»:** primero la regularización con 39 clientes, primero la liquidación con 20.
- La oferta del plan que no va primero dice «Plan para diferir el atraso en pagos» en vez de «El
  mejor plan para …», aunque sea la liquidación.
- La segunda página de la oferta es la misma regularización en semanas: se vio una, en 16 semanas.

### Cobrar · el abono

Se vio dos veces: una desde la misión y una desde «Cobrar a otro cliente». Desde «Pago de otra
cantidad», con la cifra en `#etMontoAbono`, «Cobrar» lleva a:
1. **«Forma de pago»:**
   - «Cantidad a pagar» (`#tvTotalAbonoFormaPago`);
   - «Pago en efectivo» (`#rbPagoEfectivo`) o «Pago con tarjeta» (`#rbPagoTarjeta`);
   - «Persona que realiza el pago»: «Cliente», «Obligado Solidario (os)» o «Responsable De Pagos
     (tercero)»;
   - «Ver acuerdo de recolección» (`#tvDocumento`) y «Cobrar» (`#btnCobrar`).

   Con el cliente de fuera de la ruta, al tocar «Cobrar» salió la leyenda «Yo … Autorizo a la
   empresa Asesores Controla MX SA de CV a realizar la recolección de mi pago por $… para que sea
   trasladado a la sucursal de Banco Azteca.» (`#tvwLeyendaAbnTerceros`), con los términos
   (`#tvwTerminos`), «Cancelar» y «Continuar». Luego, la firma del cliente.
2. **«Firma del cliente»** (`views.nuevacobranza.firma.views.CCNuevaFirmaActivity`): «Limpiar» y
   «Aceptar». En el abono solo salió con el cliente de fuera de la ruta; desde la misión, «Cobrar»
   pasó directo a la confirmación.
3. **«Confirmación de pago»:** «Asegura el cobro · Ingresa los últimos cuatro dígitos de tu número de
   empleado:», en cuatro cajas (`#etDigito1` a `#etDigito4`), con «Borrar» y «Continuar».
4. **«Confirmación del abono»:**
   - «Por favor, confirma que la información del cliente y monto por cobrar sean correctos antes de
     continuar con el grabado del abono:»;
   - el nombre, el número con guiones y todos sus ceros (`#tvCU`) y «Monto a cobrar»;
   - «Grabar abono».
5. **El ticket** (`views.nuevacobranza.ticketabono.CCTicketAbonoActivity`):
   - «Cobro realizado» (`#tvTitlePagoConfirmado`);
   - «Dile a … que también puede realizar un abono a sus pedidos credimax»;
   - «Imprimir ticket» y «Continuar».
6. **Los canales:** «Dile los canales de pago para estar al día fácil y rápido.»: «1. App Banco
   Azteca» (con el QR del ticket), «2. Sucursales Banco Azteca» y «3. Tiendas de autoservicio».
7. **«Gestión guardada · La gestión se guardó correctamente»**, con «Grabar reseña»: el bloc de notas
   de la misión, y «¡Gracias por el apoyo!». El audio «debe durar de 5 a 60 seg.».

### Formalizar la campaña

Se vio una vez, con «Regularizacion Especial», desde la misión:
1. «Formalizar plan» → «Firma del cliente».
2. «Confirmación de pago»:
   - «Para activar el plan cobra el pago inicial en efectivo.»;
   - «Pago inicial $…», «Plan» y el nombre del plan (`#tvTipoCartera`, `#tvTipoPago`);
   - el cliente y su número;
   - «Validación del cobro» con los cuatro dígitos, y «Cobrar».
3. «Confirmación del abono» y «Grabar abono», como el abono.
4. «Regularizacion Especial activado» (`#tvTitlePagoConfirmado`). Lo demás, como el abono.

Lo que dejó:
- En «Relación de operaciones», «ABONO» con su importe y, en el mismo minuto, «CLIENTE NO PUEDE
  PAGAR» con $0. Es el par que contó Angel (arriba, en «Lo que se vio»), ahora visto con la campaña.
- En el tablero, 1 en «Abonos» y 1 en «Planes de pago».
- El abono de fuera de la ruta quedó como «ABONO FUERA DE RUTA».

La tarjeta de la liquidación también trae «Formalizar plan». No se vio cobrar una.

### Pantallas que no se habían visto

- **«Logra el Pago sugerido.»** Sale al aceptar la misión, antes de «Contacto con …»:
  - «Saluda asi:"Buen día, vengo a darte una mano con el atraso en tus pagos"»;
  - «Beneficios para …»: «Recupera el control de su cuenta.», «Gana un descuento de $…» (de $5 a
    $47 el 4-dic) y «Cubre el atraso y el siguiente pago.»;
  - con un cliente, en vez del descuento: «Regresa a su pago semanal normal» y «Mantiene un buen
    historial crediticio».

  **Por confirmar:** de dónde sale el descuento. No es el moratorio.
- **«Valida la huella en tu visita»**, después de «Sí, estoy con el cliente»:
  - «Solo al obtenerla se activan todas las alternativas de cobro»;
  - «También: • Certificas el lugar de visita. • Desbloqueas el compromiso»;
  - un diálogo para convencer al cliente, con su nombre (`#tvConsejos`);
  - «Continuar» y «Continuar sin huella» (`#btnSinHuella`).
- **«Guía de Liquidación»**, al tocar «Pago para liquidar»:
  - «Lee las recomendaciones para cobrar la liquidación.»;
  - «● Solo puedes cobrar $14,500 en efectivo», «● Si no es posible, crea un Compromiso de pago» y
    «● Comparte los canales de pago»;
  - «Ir a liquidación» y «Regresar a la cobranza».
- **«Pago Comprometido»**, en vez de «Pago sugerido», con un cliente que tiene compromiso:
  - «Di: Te visito por el compromiso que acordamos hoy.»;
  - «Pago:», «Fecha», «Hora», «Cobrar», «Pago sugerido · Cobra $…» y «Pago para liquidar».

  Salió 12 veces con «Pago: $0», y a veces con «Fecha: Hoy · Hora: 12:00 AM». **Por confirmar:** de
  dónde sale ese compromiso. El tablero decía 0 compromisos.
- **«Misión especial: Riesgo de pase»:** la tarjeta de la misión en el tablero, con «En riesgo de
  pase» (`#tvAlertaClienteRiesgo`). El 4-dic, un cliente con 43 días de atraso.
  - La tarjeta trae el nombre, no el número.
  - En la tarde, el aviso de la ruta pasó a «Tienes 2 clientes en riesgo de pase».
- **«Agregar domicilio alterno»**, desde «Ubicación incorrecta»:
  - la dirección ya viene llena (calle, número, código postal, colonia, municipio y estado), con un
    tipo como «Domicilio de recreación», referencias y audio;
  - luego, «¡Domicilio agregado!» y «Confirmación de domicilio».

  Así se cobró la campaña: la clienta no estaba en su casa en la mañana.
- **«Detalle de la visita»**, desde «Tus visitas realizadas hoy»:
  - el número sin ceros (`#tvCuCliente`), el resultado y «Acción» («Nadie»);
  - «Gestor», «Comentarios» y «Visita hecha el … a las …»;
  - «Iniciar cobranza», que vuelve a abrir la misión.

  Los comentarios salieron así: «No Hubo Atención Durante La Visita Domiciliaria. Posteriormente Se
  Intentó Establecer Contacto Por Llamada, Pero No Se Obtuvo Respuesta.» **Por confirmar:** si es lo
  que la app saca del audio del bloc de notas.
- **«Campaña especial»** salió con 3 clientes:
  - su `#tvNombrePlan` dice «Informa el gran descuento»;
  - los tres tenían una regularización de 23% a 28% abajo de su requerido;
  - «Conocer el descuento» no se tocó.
- **«Plan de pago»** (4 clientes): «Pago requerido plan» igual a «Pago Semanal Plan», y «Atraso plan»
  en $0.
- **Sin internet** (9 avisos «No tienes conexión a internet», desde las 16:50), la lista de planes
  dice «Regularización Especial Offline» y «Liquidación Especial Offline», con acento.
  `LecturaPax.normal` quita los acentos, así que la revisión las reconoce (y, desde la v549, la caja de
  la oferta).

### «Por el momento no puedes recibir abonos de este cliente»

Salió 191 veces, con 76 clientes. 51 de ellos se abrieron bien a otra hora: casi siempre es
pasajero.

### Para el lector

- **Quedaron grabados los cuatro dígitos del número de empleado** de «Confirmación de pago»: sus
  cajas no son de contraseña. Sirven para confirmar el cobro, como un NIP.
  - **Por decidir (Angel):** que el lector no los grabe, como las contraseñas.
  - Mientras tanto, el archivo de la grabación los trae.

## Cuándo cambian las cifras (lecturas del 4 al 7-dic)

La revisión de campañas volvió a leer a 118 clientes otro día, de 1 a 3 días después: 120 parejas de
lecturas con las cifras completas. De 20 parejas se sabe el día de pago, por el Backup del 7-dic
(`fiDiaPago`). Lo de abajo sale de esas parejas: son pocos casos, y la próxima grabación lo confirma
o lo corrige.

- **Su día de pago, entra ese pago al precio puntual.** Los 4 que se leyeron el mismo día de pago
  (los 4 pagan en lunes) subieron el pago puntual exacto: `fnAbonoPagoPunt`, el sugerido menos el
  requerido.
- **Al día siguiente, sube al precio normal.**
  - Los 8 que se leyeron después de su día de pago subieron el pago normal exacto
    (`fnImportePrimerAbono`).
  - Uno que pagaba en viernes se leyó ese viernes y otra vez el lunes: subió solo la diferencia entre
    los dos.
  - La diferencia fue de $8 a $40.
  - Otro que pagaba en domingo subió dos pagos normales. Otro bajó: pagó.
- **La víspera de su día de pago, le suben los moratorios** (de $10 a $140), sin que cambie el
  atraso. Los casos claros:
  - uno que paga en domingo se leyó viernes, sábado y lunes: de viernes a sábado subieron solo los
    moratorios; de sábado a lunes, solo el atraso (un pago normal);
  - dos que pagan en sábado, leídos viernes y lunes, subieron el atraso y no los moratorios.
  - **Por confirmar:** que siempre es la víspera.
- **Las demás lecturas cuadran con eso.** De viernes a sábado, 4 subieron el puntual exacto y 1 el
  normal: es lo que se espera de los que pagan en sábado, leídos ese día. De viernes a lunes subieron
  el normal 25 y el puntual 9.
- **Pagar baja las cifras cualquier día.** Bajaron 20 de las 120 parejas.
- **Sin explicar:**
  - uno que paga en viernes subió un tercio de su pago de viernes a lunes;
  - de los que no se sabe el día de pago, algunos subieron partes de un pago o varios pagos.
- **El día de pago se concentra en el fin de semana.** En el Backup del 7-dic, de 197 asignados con
  día de pago: domingo 76, sábado 51, viernes 29, lunes 15, jueves 12, miércoles 10 y martes 4.
- **La lista «Clientes de cobranza»** (arriba) trae el requerido de cada cliente de la ruta.
  - Fue igual al de su cobro a esa hora en 43 de 48 lecturas; en las otras 5, el cobro ya traía menos.
  - No trae el sugerido ni los planes.
- **La «Próxima fecha de pago» del expediente** cayó en su día de pago del Backup en los 3 clientes en
  que se abrió.
- **Lo que esto dice de la app:** la marca «ACTUALIZADO» (`Actualizado`) y la hoja Mensaje
  (`_msgUltimoCorteISO`) dan por buenas las cifras desde su día de pago hasta el siguiente. Según lo
  de arriba:
  - la lectura del mismo día de pago cambia al día siguiente;
  - todas cambian la víspera del siguiente día de pago.
  - **Por decidir (Angel).**

## Lo que falta ver en un día de trabajo

- Formalizar una liquidación, y lo que imprime el ticket (la grabación no ve el PDF).
- Crear un compromiso de pago, y la negativa de pago.
- «El cliente solicita una aclaracion» y «Continuar sin huella».
- «Conocer el descuento» de «Campaña especial».
- «Siguiente opción» y el botón flotante del cobro (`#ivCorresponsalias`).
- En qué renglón del tablero caen los demás resultados, y la pestaña «INVESTIGACIÓN».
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
  mucho cada 1.5 s. Por eso el archivo de las 7:51 vio 30 de las 34 tareas y 20 de los 25 clientes
  de la ruta.
- **Hay títulos con el nombre del cliente:** «Contacto con …», «El mejor plan para …» y
  «¡Gracias por el apoyo!». Al analizar se reconocen por su principio, sin copiarlos.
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
  | «Calculando la oferta» | Cerca de 1 s |
  | De tocar un resultado a ver la oferta | Unos 12 s, 7 toques |
  | Revisar campañas, cliente tras cliente | De 1.5 a 2 min cada uno |
  | Registrar «Cliente no estuvo», desde «Sin contacto o aclaración» | De 20 a 50 s, 8 toques |
