# v421 · Se corrigen los fallos heredados de JS

Durante la migración (v417–v419), Kotlin copió **a propósito** los fallos
de JS para que los espejos dieran idéntico. Con la app ya sin WebView, esta
versión los corrige todos: cada uno igual en JS, en Kotlin y, donde toca,
en el servidor, para que con WebView (primer arranque, respaldo) los dos
caminos sigan diciendo lo mismo. Son los de las listas «Fallos de JS
encontrados» de `CAMBIOS-v417.md`, `v418` y `v419`.

## Qué cambia para el gestor

**Formularios y cobro**

| Antes | Ahora |
|---|---|
| Un alta sin fecha después de las 18:00 empezaba **mañana** (fecha en UTC) | Empieza hoy (fecha local) |
| Una deuda guardada como «5,000» se volvía 5 al editar, y la hoja la rechazaba | Se lee 5000 |
| Un cliente sin nombre salía como «posible duplicado» de cualquier alta | Ya no |
| Un día de pago escrito distinto («Miercoles», «lunes») se volvía «Lunes» al editar | Se reconoce; si de verdad no casa, se conserva |
| Cobro rápido a un cliente sin cuota: «Error al guardar» | «No se registró: no tiene cuota semanal guardada. Registra el cobro desde su ficha, con el monto.» |
| Cobro a un nombre raro: «Error al guardar» con el cobro guardado, o «¡$304 cobrado a !» | Dice lo correcto, recortado; sin nombre, «¡$X cobrado!» |
| Un pago con nota y monto distinto quedaba «nota · » | «nota · Abono parcial» / «nota · Pago extra» |
| **Un historial con un pago borrado a la mitad** hacía fallar la ficha, el cobro, la calidad de pago, el Centro de envío y los avisos del día | Todo lo lee sin el hueco; el siguiente cobro lo guarda ya compactado |

**Ficha, login y Centro de envío**

| Antes | Ahora |
|---|---|
| No contactable / reactivar con nombre numérico guardaban pero decían «No se pudo» | Dicen que sí («12345 → No contactable») |
| Compartir escribía «undefined» o «Saldo pendiente: Liquidado» sin saldo | Sin «undefined» |
| **Cambiar de gestor** no guardaba ni limpiaba la firma, ni la memoria de mensajes, ni el avance de envío (el nuevo podía heredar la firma del otro) | Se hace lo que promete el diálogo; sin WebView, el Centro de envío también olvida la cartera anterior |
| Centro de envío: si se reabría mientras la IA contestaba, ese mensaje se perdía | Llega |

**Hoy, Cartera, avisos y pendientes**

| Antes | Ahora |
|---|---|
| El aviso de las 8:00 decía «Mañana: N cobros» aunque sonara ese mismo día | Habla del día en que suena: «Hoy: N cobros programados…» |
| La búsqueda de Cartera y la de Hoy no funcionaban si algún cliente no tenía número o lo tenía guardado como número | Funcionan |
| El filtro «Convenio» no enseñaba los convenios dados de alta por el formulario (tipo vacío) | Todo lo que no es ruta |
| Con la app abierta de un día para otro, Hoy seguía en el día anterior | Pasa al nuevo día (si se estaba viendo «hoy») |
| La cabecera de otro día tenía la fecha de hoy; el vacío decía «Nada programado para hoy» en cualquier día | Fecha y texto del día que se ve («Nada programado para el martes 29») |
| Un compromiso con fecha rara dejaba la campana vieja; un monto no numérico, «pagar hoy · .» | La fecha se ve como está guardada; el aviso va sin « · » |

**Mensajes**

| Antes | Ahora |
|---|---|
| La memoria de variedad escondía el nombre tras «señor/señorita» pero no tras «señora» | También «señora» |
| El número libre ponía días de atraso en «Saber qué pasó»; la ficha no | Ninguno (la situación lleva `sinDias` desde la v406) |
| Con WebView, la hoja podía enseñar y mandar lo tecleado para el cliente anterior | Ya no |
| «Responder» con el teléfono guardado como número no hacía nada | Manda |
| Leer bien la foto de la oferta apagaba «Incluir cifras» | Ya no |
| La oferta y los detalles pasaban de un cliente al siguiente | Son de cada cliente |
| El turno se guardaba y el número libre se limpiaba aunque WhatsApp no se abriera | Solo si se abrió |
| Los interruptores de cifras enseñaban un valor y el mensaje salía con otro | Enseñan el que se usa |
| Las palancas del mensaje giraban dos veces | Una vez, las que se usaron |
| Los generadores de JS no revisaban `res.ok` | Lo revisan (CLAUDE.md §9) |

## Detalles que conviene saber

- **Hay que desplegar Netlify** (se despliega solo al llegar a `main`): la
  «señora», los días de «Saber qué pasó» y la memoria de las palancas viven
  en `ia-entrada.js`/`ia-salida.js`. Con el servidor viejo, el APK nuevo
  funciona igual que la v420 en esas tres cosas; no hay errores 400.
- **Funciones protegidas tocadas, con su razón escrita** (`// v421:` en la
  línea): `guardarCliente` (una línea: la fecha local del alta) y
  `renderHoy` (cinco líneas: el hueco del historial, la búsqueda y el día
  del aviso de las 8:00). `limpiarForm`, `actualizarCamposPago` y
  `renderClientes` no se tocaron.
- **Lo que se dejó como estaba, a propósito:**
  - Un convenio sin `fechaInicio` sigue contando como «activo»; decidir otra
    cosa cambiaría lo que ve el gestor.
  - Cobro con cuota `''` o `0` guarda $0 como antes; «sin cuota» es solo
    cuando falta el dato.
  - Los títulos «Por cobrar hoy», «Rutas de hoy» dicen «hoy» en otro día (la
    franja de días está oculta; en la práctica solo se ve hoy).
  - La fecha del formulario HTML (`limpiarForm`, `valueAsDate`) y el día
    vacío del modal HTML de editar: solo se ven en el navegador.
  - Si WhatsApp no está instalado, JS ya guardó el turno; Kotlin no.
- **Añadidos que salieron al corregir** (hermanos del mismo fallo):
  `CentroEnvioNativo.olvidarCartera()` al cambiar de gestor sin WebView, y
  compartir sin «Saldo pendiente: Liquidado».

## Cómo se construyó

Tres frentes en paralelo, cada uno corrigiendo en todos los lados y
regenerando sus JUnit con su herramienta espejo; al juntarlos, la
corrección completa del historial con hueco (`getHist` y sus copias).

| Frente | Qué tocó | Comprobación |
|---|---|---|
| Formularios, login, cobro, ficha, Centro | `FormularioCliente`, `LoginReglas`, `CobroRapido`, `Escrituras`, `FichaAcciones`, `CentroEnvio(Nativo)`, `NuevoClienteSheet`, `EditarClienteSheet`, `LoginNativo`, `LoginSheet`, `CobroNativo` · `index.html`, `fotos-cliente.js`, `centro-envio.js` | `espejo-formularios`, `espejo-login`, `espejo-cobro-rapido`, `espejo-escrituras`, `espejo-ficha-acciones`, `espejo-ajustes`; negativas que plantan lo de antes (`fechaUtc`, `montoSinLimpiar`, `nombreVacioParecido`, `previoSinUltimo`, `avisoComoAntes`, `cobraSinCuota`…) |
| Hoy, Cartera, avisos, pendientes | `HoyContrato`, `CarteraContrato`, `PendientesContrato`, `AvisosContrato`, `SeguimientoDeEstado`, `HoyNavegacion`, `HoySheet` · `index.html`, `compromisos.js` | `espejo-hoy` 236, `espejo-cartera-contrato` 235, `espejo-pendientes` 111, `espejo-avisos` 105; negativas `fechaCompletaDeHoy`, `busquedaLanza`, `tituloSiempreHoy`, `sinCambioDeDia`, `tipoSoloConvenio`, `MUT.v420` |
| Mensajes | `MensajeHoja`, `MensajeCrudo`, `MensajeNativo` · `ia-entrada`, `ia-salida`, `ia-campos`, `ia-mensajes`, `ia-negociacion`, `ia-directos`, `ia-legal`, `ia-shared`, `index.html` | `espejo-mensaje` (sección D estricta, H nueva), `memoria-escrita` (sin excepción de palancas), `neg-libre-servidor`, `memoria-entre-clientes`, `memoria-nativa`, `dialogo`; `MensajeHojaTest` 13 |
| Historial sin huecos (integración) | `getHist`, `_getHistIA`, `Escrituras.historial`, `FichaContrato.historial` | `espejo-escrituras` (153 historiales con hueco; negativa con el `getHist` de la v420), `espejo-cobro-rapido` (negativa `huecoComoAntes`; 0 cobros rechazados), `espejo-avisos` y `espejo-ajustes` (sus negativas plantan también el `getHist` viejo), `entrada-cruda` |

Cada corrección tiene una comprobación que sale roja con el código de la
v420.

## Cómo se comprobó el conjunto

- Las herramientas de los tres frentes, corridas otra vez sobre lo
  integrado: en verde.
- `compilar-local.py` en verde (5.6 min), con todas las JUnit. Una primera
  corrida falló en `FichaAccionesTest`: su herramienta tenía su propia copia
  del historial que todavía rechazaba el hueco; se corrigió y se regeneró.
- Batería de `herramientas/`: los fallos que ya había (`matriz-prompts`,
  `variedad-real`, `frases-dictadas`, `final-en-el-telefono`, y
  `espejo-agrupar-zonas`/`hoja-mensaje-bandera` con `.`) y dos nuevos **a
  propósito**, fuera del CI: `entrada-cruda` y `neg-libre-servidor` en su
  modo «con historia» comparan contra el teléfono de la v417 y ya no pueden
  dar idéntico. Se revisó el primer caso distinto: la hoja trae
  «$800» tecleado y la v417 mandaba `montoManual: 0` porque leía la caja
  vieja (vacía) del DOM; la v421 manda 800 (el fallo 3 de los mensajes). En
  el CI corren con `--sin-historia` y dan verde. En la v420 las dos daban
  verde también con historia.
- Validadores de Python (`balance-kotlin`, `referencias-*`, `silencios`,
  `hilos`, `conexiones-mensaje`…): en verde.
- **Sin verificar (solo en el teléfono):** todo en uso real.

## Qué cambió

| Archivo | Qué |
|---|---|
| `www/index.html` | `guardarCliente` (fecha local), edición y duplicados, cobro, acciones de la ficha, login (vigilante), `getHist`, `renderHoy`/`_hoyContratoNativo` (hueco, búsqueda, cambio de día, fecha y título), filtros de Cartera, avisos del día, `abrirWhatsAppTexto` y la hoja MENSAJE NATIVA |
| `www/fotos-cliente.js` · `centro-envio.js` · `compromisos.js` | Fotos sin cargar y foto quitada · mensaje al reabrir, huecos, zona numérica · fecha y monto raros |
| `www/ia-*.js` | Memoria de variedad, días de «Saber qué pasó», campos por cliente, `res.ok`, turno solo si WhatsApp abrió, palancas una vez, `_getHistIA` sin huecos |
| `native-plugins/nucleo/*.kt` | Las mismas correcciones en el cálculo puro, con sus JUnit regeneradas (`FormularioClienteTest`, `LoginReglasTest`, `CobroRapidoTest`, `EscriturasTest`, `FichaAccionesTest`, `CentroEnvioTest`, `AjustesContratoTest`, `HoyNavegacionTest`, `CarteraContratoTest`, `PendientesContratoTest`, `AvisosContratoTest`, `MensajeHojaTest`) |
| `native-plugins/{hoy,login,nativesheet,ajustes,mensaje}/` | Cambio de día en Hoy, cambiar de gestor, día de pago al editar, foto quitada, olvidar la cartera del Centro, hoja Mensaje |
| `herramientas/` | Los espejos afirman lo correcto y plantan lo de antes como negativa |
| `MAPA-DE-LA-APP.md` | Copias vigiladas del historial sin huecos |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v421 |
