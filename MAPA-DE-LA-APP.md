# Mapa de la app · Convenios

> Para ubicarse rápido en el código. Complementa a `CLAUDE.md` (las
> reglas); esto dice **dónde está cada cosa y cómo se conecta**.
> Levantado sobre la v414 y actualizado en la v433. Los números de línea son aproximados: busca
> por el nombre de la función.

---

## 1. Las cuatro capas

```
  Kotlin (native-plugins/)          pantallas nativas: pintan y avisan qué se tocó
        ▲  métodos del plugin            │  eventos (notifyListeners)
        │  (JSON ya resuelto)            ▼
  JS en el WebView (www/)           TODA la lógica: Firebase, fechas, dinero, prompts
        │                                │
        ▼ SDK Web de Firebase            ▼ fetch
  Firebase RTDB (un proyecto         Funciones (netlify/): arman prompts y llaman a
  por gestor)                        Gemini/OpenAI con la key. v526: corren en Firebase
                                     (convenios-514814) y Netlify queda de respaldo
```

- **Desde la v419 la app arranca SIN WebView** (`ArranqueNativo`, §2): Kotlin
  pinta Y decide, lee y escribe Firebase con el SDK nativo, y el servidor arma
  los mensajes. El diagrama de arriba sigue valiendo para cuando el WebView
  carga (primer arranque de la v419, gestor sin sesión nativa, respaldo tras
  un crash o `SIN_WEBVIEW` en false): ahí JS queda de testigo.
- El APK lleva `www/` dentro (`webDir: "www"`, sin `server.url`). **Desplegar
  las funciones (Firebase o Netlify) no actualiza el teléfono**: solo el servidor.
- Firebase también tiene una segunda conexión **nativa** en paralelo
  (`FirebaseNativeBridge.kt`), por ahora solo para diagnóstico y espejos.

---

## 2. Arranque y sesión (`www/index.html`)

| Paso | Dónde | Qué pasa |
|---|---|---|
| 1 | `<head>`, líneas 9–600 | Tema oscuro, respaldos de login (`_revelarLoginHTML`, `abrirLoginNativoOWeb`), `_traza`, `abrirWhatsAppTexto` (con aviso de horario 8–21), puentes a plugins de Capacitor (GPS, cámara, atrás, atajos, compartir, notificaciones) |
| 2 | `GESTORES` (~2559) | Los 6 gestores con su `firebaseConfig`. `USAR_SELECTOR_DE_GESTOR = false` |
| 3 | `_entrarSinSelector` / `_sondearGestores` (~3008) | Login sin selector: prueba correo+contraseña por REST contra **todos** los proyectos en paralelo (8 s por petición) y se queda con el que acepta |
| 4 | `initializeApp(_gsel.config)` (~3290) | Firebase Web del gestor; `FirebaseNativePlugin.activarGestor` en paralelo |
| 5 | `onAuthStateChanged` (~3730) | Con sesión: caché local → `onValue` de `clientes`, `zonas`, `plantillasMensajes`, `compromisos`; abre Hoy nativa. Sin sesión: suelta todo y abre el login nativo |
| 6 | `showView` / `navegarA` (~4211, ~7607) | Navegación. Con WebView, Kotlin emite `navegar` y JS decide qué pantalla abrir (sin WebView no se emite: ver abajo) |

Cambiar de gestor recarga el WebView, pero **primero cierra toda pantalla
nativa** (`_cerrarTodoLoNativo`): el proceso Android sigue vivo.

### Sin WebView (v419) — `native-plugins/shell/ArranqueNativo.kt`

| Paso | Dónde | Qué pasa |
|---|---|---|
| 1 | `MainActivity.onCreate` (lo engancha `build-apk.yml`) | Tras `super.onCreate` (plugins ya cargados), `ArranqueNativo.alCrearMain` decide el modo |
| 2 | `alCrearMain` | Con WebView si: `SIN_WEBVIEW` en false, respaldo por crash (hasta otro APK), crash por reportar, sin pieza de sesión, PrefsNativas o MemoriaIA sin copiar (primer arranque), o gestor sin sesión nativa guardada. Si no: página en blanco + `window.ConvauArranque` (candado) |
| 3 | intro | `IntroSheet` sobre MainActivity; tope de 9 s (v448: «La ronda»; v449: 4.6 s en cada arranque) |
| 4 | sesión | `LoginNativo.alArrancar`: sesión nativa guardada → entra; si no, la hoja de login |
| 5 | Hoy | `ArranqueNativo.entrar` → `HoyDirecto.intentar` en cuanto hay cartera nativa (mientras, «Cargando tu cartera…»). El oyente «arranqueNativo» de clientes solo abre Hoy mientras `esperandoCartera` (v427): FirebaseNativeBridge no suelta oyentes, y antes cada cambio de clientes (enviar un mensaje, un cobro) abría Hoy encima |
| — | atajos del ícono | Android los lanza con CLEAR_TASK: MainActivity nueva, `alCrearMain` lee el atajo y `abrirHoy` lo aplica 600 ms después de abrir Hoy. Un convau:// con la app viva: `alNuevoIntent` lo deja pendiente y se aplica sobre Hoy reabierta (v425) |
| — | salir | MainActivity al frente sin pantallas, con sesión y SIN intent previo → se cierra la app (desde la v426 la salida normal es el Continuar de Hoy, que cierra todo con `finishAffinity`) |
| — | atrás (v426) | Como lo hacía JS (`App.backButton`): en Cartera (atrás fuera del modo zona y la flecha ←), Mensajes y Ajustes, `ShellNav.atrasAHoy` mueve la barra a Hoy (el mismo camino que un toque); en Hoy, sin zona abierta, `HoySheet.preguntarSalir` («¿Salir de Convenios?», Continuar/Cancelar; Continuar → `finishAffinity`, como `App.exitApp`). Solo sin WebView |
| — | volver por el ícono o un aviso (v425) | MainActivity es singleTask (plantilla de Capacitor): Android cierra lo de encima y le da onNewIntent (`alNuevoIntent` → `llegoIntent`). Su onResume no cierra: `volverAHoy` lanza Hoy desde MainActivity, esperando el onDestroy de toda HoySheet sin destruir (`HoySheet.hayInstancia`); la vuelta la suelta una HoySheet al frente. Cada MainActivity nueva empieza de cero (`reiniciarParaMainNueva`), salvo la recreada por configuración (`mainRelanzada`); `fueraDeSesion` reinicia la cuenta de Hoy. Vuelve a Hoy, no a la pantalla exacta (eso solo desde Recientes) |
| — | pantalla restaurada sin MainActivity | `relanzarSiRestauradaSinApp`: se relanza la app |
| — | barra de abajo | Sin `navegar` a JS (v420): abre el atajo de cada pestaña (`registrarAbrirSinEsperar`); si no abre, la que sale se queda y lo dice. Sin telón. `Traza.explicar` dice «dependía del WebView» en vez de «Ciérrala y vuelve a abrirla» |

---

## 3. Datos en Firebase (por proyecto de gestor)

| Nodo | Qué guarda | Quién lo usa |
|---|---|---|
| `clientes/{key}` | El cliente (campos abajo) | Toda la app |
| `zonas/{key}` | Nombres de zona | Selectores, Ajustes → Zonas |
| `plantillasMensajes` (+ `/personalizadas`) | Plantillas de WhatsApp | Ajustes, modal de WhatsApp |
| `compromisos/{key}` | Promesas de pago y notas con fecha; `avisadoWa` lo escribía el aviso por WhatsApp (retirado en la v526) | `compromisos.js`, campana |
| `fotosClientes/{id}` · `fotosMini/{id}` | Fotos aparte para no bajarlas con la cartera | `fotos-cliente.js` |
| `importRecibo` | Recibo de la última importación (el importador se retiró en v415) | Nadie |
| `rutas/{fecha}` | Rutas de días pasados (la pantalla de ruta se retiró en v187) | Nadie: el historial se retiró en la v416 |
| `intentosContacto/{clienteId}/{ms}_{tipo}` | v465 · Los intentos de contacto (escrito, WhatsApp, vista, recado) de todos los teléfonos del gestor, 30 días: `{t, ms, d}` | Solo Kotlin: `IntentosCompartidos` (gala) los sube y los lee; `ContactoCompartido` (nucleo) decide qué. Necesita su regla |
| `lecturaPax/{sesion, pantallas/<clave>, lector, visto, teclear, tecleado}` | v503 · Lo que el lector del Bluebird leyó de la app del banco: `sesion` {c: cliente, ms} la escribe el celular al tocar «Leer de la PAX» o «Mandar a la PAX»; `pantallas/<clave>` {p, c, pn…pa, t, ms} una por pantalla (sugerido, requerido, atraso) y una por plan de campaña; `lector` {ms, pk, b, ev, lec, ua, un, up, us}, el latido del lector (v505: su versión y lo último que vio, sin texto); `visto` {ms, pk, t, n, p} (v505), la última pantalla con cifras que no reconoció, tal cual; `teclear` {id, n, ms} (v508) el pedido de «Mandar a la PAX» que escribe el celular y quita al recibir la respuesta, y `tecleado` {id, ok, b, k, m, ms} la respuesta del Bluebird (`PaxBluebird`). Las horas son del servidor | Solo Kotlin: `LectorBanco` y `LecturaPaxNube` (lector) lo escriben; `FichaLecturaGala` (nativesheet) lo lee; `LecturaPax` (nucleo) decide qué. Necesita su regla en Firebase |
| `conversaciones/<cliente>` | v524 · Lo que el lector de WhatsApp leyó del chat de cada cliente: `{v, ms, m: [{c, t, h, f, e, b, tp}]}` (c: del cliente; t: texto; h: HH:MM; f: AAAA-MM-DD; e: editado; b: borrado; tp: audio, foto…), hasta 100 mensajes o 90 días. Aparte de `clientes`: no baja con la cartera | Solo Kotlin: `ConversacionesNube` (lector) lo lee y escribe; `MensajeNativo` lo manda al servidor (`crudo.conversacion`); `FichaWhatsAppGala` lo enseña y lo borra. Necesita su regla en Firebase |

Reglas: `REGLAS-FIREBASE.txt` (todo exige `auth != null`).

**Campos del cliente**: `numCliente`, `nombre`, `telefono`/`telefonos`,
`tipo` (`''` convenio · `'ruta'`), `deudaTotal`, `pagoInicial`, `numeroPagos`,
`cuotaSemanal`, `diaPago`, `fechaInicio` (AAAA-MM-DD), `pagosRealizados`,
`historialPagos[]` (`fecha` en D/M/AAAA), `zona` (+ `zonaOriginal` al agrupar),
`domicilio`, `domLat`/`domLng`, `notas`, `calidadPagoManual`, `liquidadoManual`,
banderas de foto, y la capa del banco (MIC): `pagoRequerido`, `pagoSugerido`,
`diasAtraso`, `fechaUltAbono`, `importeUltAbono`, `fechaDato`. **v456:**
`sabes` ([{texto, fecha D/M/AAAA, ms}], lo de «Detalles a saber»; lo escribe
la hoja Mensaje al enviar) y `referencias` ([{nombre, telefono}]; NO lo escribe
la app: llega con los archivos del banco, `herramientas/referencias-banco.py`).
La capa del banco, `ordenRuta`/`rutaBloque` y los clientes de ruta nuevos
tampoco: columna por columna en `herramientas/archivos-del-banco.md`.
Ninguno de los dos viaja al servidor de mensajes (`FichaConsulta.SOLO_EN_EL_TELEFONO`). **v506:** lo que lee el Bluebird también escribe la capa del banco desde la ficha del celular (`LecturaPax.aGuardar`, `FichaLecturaGala`): `pagoRequerido`, `pagoSugerido` y `pagoFecha` = hoy; `diasAtraso` en 0 si el banco dice Atraso $0, o lo quita si debe y no tenía días; quita `fechaDato`; y `diasFecha` (AAAA-MM-DD, nuevo) dice de qué fecha son los días que se quedaron (lo enseñan «Del banco» y el resumen, `FichaConsulta.fechaDias`). **v507:** con atraso, `diasAtraso` calculado (`LecturaPax.diasCalculados`: sugerido − requerido = pago semanal; atraso ÷ pago semanal = pagos atrasados; con `diaPago`) y `diasCalculados` = true (nuevo; «Del banco» lo dice); con requerido y atraso en $0, `sinDeudaHasta` (como la ficha) y, si debe, lo quita. **v458:** `sinDeudaHasta` (D/M/AAAA; «Sin deuda» hasta su próximo día de pago, lo escribe la ficha, `SinDeuda`). **v479:** `escribirManana` (`{el: D/M/AAAA, ms}`; «Escribirle mañana»: el día en que toca escribirle y cuándo lo apartó; lo escribe la ficha con `update` y lo borran «Quitar» y «Quitar a todos los de hoy», `EscribirManana`; ya le escribió = un escrito o un WhatsApp después de `ms`; **v480**: sale de una vez y se queda hasta quitarlo, aunque ya le haya escrito, `EscribirManana.HASTA_QUITARLO`). **v470–v471:** el mapa de la ruta y «Dónde pararme» (`MapaRuta`) usan `domLat`/`domLng`, el punto de la casa: a los clientes de la ruta se lo pone la carga desde `Cliente_CreditoCU` (no pisa uno que ya exista), y vale para los 150 m porque el banco mide contra el domicilio del cliente más cercano a la gestión, y ese es uno de ellos. El `latBanco`/`lngBanco` que leía la v470 nadie lo escribía; se quitó en la v471.

El **estado** (`activo`/`vencido`/`liquidado`/`ruta`) no se guarda: lo
calculan `estadoCliente()` y `pagoIdx()` (~3566). Ver `CLAUDE.md` §10.

---

## 4. `www/index.html` por secciones

Unas 11 000 líneas en un solo `<script type="module">` (2571–11666) más
CSS (747–1543). Busca estos rótulos (`// ── NOMBRE ──`):

| Rótulo | Línea | Funciones clave |
|---|---|---|
| SELECCIÓN DE GESTOR · MARCA | 2588 | `GESTORES`, `_fijarGestor`, `cambiarDeGestor`, `_cerrarTodoLoNativo` |
| INTRO DE ARRANQUE | 2872 | `_cerrarIntro`, `_esperarRevelado` |
| HELPERS · CALIDAD DE PAGO | 3611 | `fmt`, `estadoCliente`, `pagoIdx`, `getList`, `getHist`, `calidadPago` |
| CACHÉ LOCAL DE LA CARTERA | 3723 | `_guardarCacheCartera`, `_leerCacheCartera` |
| AUTH STATE · LOGIN | 3802 | `onAuthStateChanged`, `doLogin`, `doLogout`, `_abrirLoginNativoAlArrancar` |
| VISTA HOY | 4358 | `renderHoy` 🔒, `cobroRapido`, `_agruparZona` |
| DASHBOARD · CLIENTES | 4734 · 5096 | `renderDash`, `renderClientes` 🔒, `cli2*` |
| MAPAS | 4849 | Leaflet: `abrirSelectorMapa`, `obtenerUbicacionActualDirecta` |
| Puentes a Firebase para módulos | 5644 | `_fotoSet/_fotoGet/_fotoFicha`, `_fotoMini*` |
| GUARDAR · ELIMINAR · MODAL | 5862 | `guardarCliente` 🔒, `limpiarForm` 🔒, `actualizarCamposPago` 🔒, `openModal` (ficha) |
| Piloto nativo (ficha, nuevo, editar) | 6059 · 7100 | `_prepararListenersHojaNativa`, `abrirNuevoCliente`, `_fechaDeCalendario` |
| CALENDARIO · WHATSAPP MODAL | 6726 · 6916 | `renderCalendar`, `openWaModal` |
| Puente a los módulos IA | 6982 | expone a `window` lo que los `.js` de IA necesitan |
| AVISO · `alert` reemplazado | 7302 | `_aviso`, `window.alert`, `_confirmar`, telón (`subirTelon`) |
| HOY NATIVA (contrato) | ~7474 | `_hoyContratoNativo`, `_hoyZonasAJson`, `_hoyBoletoAJson`, `_abrirHoyNativaSiCorresponde` |
| Franja de 14 días de Hoy | ~8020 | `_agendaCargaPorDow` (queda de la Agenda, fusionada en Hoy) |
| MENSAJE NATIVA | ~8058 | `_msgCampos` (esquema), `_msgValidar`, `_msgGenerar`, `_msgAbrirNativa` |
| AJUSTES NATIVA | ~9328 | `_ajElementos`, `_ajCampos*` (un esquema por panel), `_ajAccion` |
| Espejos Firebase JS↔nativo | 9440 | `_fbHuellaCliente` (FNV-1a, igual que Kotlin), `_fbCompararCalculo` |
| CARTERA NATIVA | 11206 | `_clienteCarteraAJson`, `_grupoZonaAJson`, `_abrirCarteraNativaSiCorresponde` |
| SERVICE WORKER · INIT | 11636–11666 | registro del service worker |

🔒 = función protegida (`CLAUDE.md` §2).

---

## 5. Módulos JS aparte (`www/`)

Todos son módulos ES cargados al final de `index.html`. Leen `window.DB` y
los puentes `window._gem*`. No pueden importar de `index.html`.

| Archivo | Qué hace |
|---|---|
| `ia-nucleo.js` | **Núcleo puro** del motor de cobranza: pools, tonos, etapas, `MODELO_IA` (la única línea con el modelo), perfiles de generación. Sin DOM: lo importa también Netlify |
| `ia-nucleo-neg.js` · `-dir.js` · `-legal.js` · `-escaneo.js` | Núcleos puros de negociación, directos, respuesta legal (`CONTEXTO_LEGAL_CREDITO`) y prompts de lectura por foto |
| `ia-guardrail.js` | Revisa la salida de la IA sin llamar a ningún modelo; `revisarYCorregirIA` (2ª vuelta), `aislarContenidoNoConfiable`. v422: `FRASES_AJENAS_AL_GESTOR` (las frases que Angel marcó; si salen, son críticas y piden la 2ª vuelta). v423/v424: `vGestor` y `NO_DECIR_GESTOR_IA` / `NO_DECIR_DOC_IA` (lo que revisa el prompt del gestor), `vGestorLargo` (aviso del largo) y la firma de la notificación sin Controla Mx. v431: «palabra que no es del español», el punto que falta antes del cierre aparte, y `frasesCompartidasIA` con exentas (lo que el prompt manda copiar, `revision.propias`, no cuenta como «ya se lo dijiste») |
| `ia-mensajes.js` | Generador de cobranza. `BUILD_IA`, `SITIO_FUNCIONES` (magenta-chaja-f4a2b0 desde la v430), pide el prompt al servidor y cae al del teléfono |
| `ia-negociacion.js` · `ia-directos.js` · `ia-legal.js` | Generadores de negociación, mensajes directos (con escaneo PAX/SRCyC/WhatsApp) y respuesta legal |
| `ia-shared.js` · `ia-campos.js` · `ia-imagen.js` | Segunda vuelta común; almacén de lo tecleado (sobrevive re-render); compresión de foto antes de la red |
| `ia-entrada.js` · `ia-salida.js` · `ia-memoria.js` | Módulos puros que usan teléfono y servidor: la entrada desde los datos crudos (v418) y lo que se escribe en la memoria y el diagnóstico (v419); la memoria en `MemoriaIA` |
| `prefs-nativas.js` | (v419) copia a `PrefsNativas` las claves de localStorage que Kotlin lee, sin tocar index.html. Primer `<script>` después del candado |
| `centro-envio.js` | Envío en serie a la cartera del día (avance en localStorage) |
| `compromisos.js` | Promesas y notas con fecha (v526: ya no llama a `aviso-ahora`; los avisos por WhatsApp se retiraron) |
| `servidor-funciones.js` | (v526) Dónde viven las funciones: `SITIO_FIREBASE` primero y `SITIO_NETLIFY` de respaldo (`fetchFunciones`, `pasarAlRespaldo`, interruptor `USAR_FIREBASE`). Sin dependencias; lo importan ia-mensajes (re-exporta `SITIO_FUNCIONES`), ia-shared y centro-envio |
| `fotos-cliente.js` | Fotos de persona/domicilio (30–90 KB) |
| `agrupar-zonas.js` · `zonas-grupos.js` | Agrupa colonias en zonas de trabajo con coordenadas medidas (cálculo puro) · su puente con Firebase y el panel de Ajustes → Zonas |
| `eval-motor.mjs` · `auditoria-legal.mjs` | Bancos de prueba en node (no se cargan en la app) |
| `sw.js` | Service worker; `CACHE = 'convau-vNNN'` |
| `native.css` | Ajustes del APK (notch, splash) |

### Cómo sale un mensaje

1. La pantalla Mensaje (Kotlin) manda la combinación elegida → `_msgGenerar` en JS.
2. El generador arma la **entrada** (cliente, historial, variedad) y la manda a
   `armar-prompt` en Netlify, que usa **los mismos** `ia-nucleo*.js` y llama a Gemini.
3. Si el servidor no contesta, el teléfono arma el prompt él mismo y va por
   `gemini-proxy`. La línea de diagnóstico dice `servidor` o `teléfono`.
4. `ia-guardrail.js` revisa el texto; si falla, pide una 2ª vuelta.
   - **v424:** «Este cliente → Cobrar» y «Un número libre → Cobrar», en todos sus chips, salen
     del **prompt del gestor** (`netlify/lib/prompt-gestor.mjs`). Su revisión (`vGestor`) tiene
     una 3ª vuelta si cabe en el reloj. Si el servidor no contesta, el teléfono sigue armando el
     prompt de siempre.
   - **v432:** la ficha que cabe en el **banco de Angel** (`netlify/lib/banco-angel.mjs`: deudor,
     visita o «No sé si ya pagó», Suave o Media, Normal o Detallado, con monto y sin nota, oferta,
     sugerido, alternativa, líneas, teléfono ni promesa, antes de las 19:00) sale de sus 60 mensajes,
     con los datos del cliente y **sin llamar al modelo** (modelo `banco`; diagnóstico y palancas con
     el id). Lo demás (y la noche), como en la v431.
   - **v457:** el **recado a una referencia** sale del **banco de recados**
     (`netlify/lib/recados-banco.mjs`, 31 recados con sus giros, sin nada del crédito) **sin llamar
     al modelo** (modelo `banco-recado`). La referencia con trato y pila o sin nombre; el cliente
     completo y en su orden. Frena (aviso, sin recado) si pidió que no le escriban, tras el cierre,
     si no contestó y ya recibió uno, o tras el seguimiento de «quedó de avisarle».
5. Sale por `abrirWhatsAppTexto` (la única puerta, con el aviso de horario).

---

## 6. Las funciones del servidor (`netlify/`, y desde la v526 `firebase/`)

**v526 · Firebase primero, Netlify de respaldo.** armar-prompt y gemini-proxy
corren en Firebase (proyecto `convenios-514814`, Cloud Functions 2ª gen,
`us-central1`): Netlify cobraba 15 créditos por despliegue. El código es el
mismo: `firebase/funciones/index.js` solo traduce la petición de Firebase al
`event` de Netlify y llama al handler de `netlify/functions/`.
`herramientas/armar-firebase.mjs` arma `firebase/armado/` (ignorada en git)
con esos archivos, `netlify/lib/` y los `www/` de `included_files`, y el
workflow `deploy-firebase.yml` la sube con cada push a `main` que toque el
servidor (llaves y variables: secretos y variables de GitHub, al `.env` del
armado). El teléfono llama a `SITIO_FIREBASE` y solo si Firebase no está
(404, 401/403, sin conexión, 502–504 sin el JSON de la función) repite la
petición en Netlify: `www/servidor-funciones.js` (`fetchFunciones`, lo usan
`fetchConTope`, `segundaVueltaIA` y centro-envio) y `ServidorFunciones.kt`
(nucleo; lo usan MensajeNativo, EscaneoAltaNativo y CentroEnvioNativo; lo
último en Ajustes → Permisos, `servidor`). Interruptor `USAR_FIREBASE` en los
dos. En Firebase el diagnóstico termina con «servidor: Firebase». **v527:** Firebase
no tiene Gemini (solo OpenAI): lo que necesita Gemini contesta 503 con
`respaldo: 'netlify'` (`sinGeminiAqui`/`respuestaSinGemini` en armar-prompt;
gemini-proxy igual) y el teléfono lo repite en Netlify. Validador:
`servidor-funciones.mjs` (CI, con prueba negativa).

Dos sitios publican este repo: **magenta-chaja-f4a2b0** (el que usa la app
para las funciones desde la v430, y el del marcador de `aviso-prueba`) y
**cobros2** (el de la v383 a la v429; contesta «usage_exceeded» desde el
3-oct: sin uso del plan de Netlify. No se borra: los APK viejos lo llaman).
La historia de los sitios está en el comentario de `SITIO_FUNCIONES`
(`www/ia-mensajes.js`).

| Función | Qué hace |
|---|---|
| `armar-prompt.mjs` | Arma el prompt (6 tipos + `escaneo`) con los núcleos de `www/` y llama a Gemini. `solo_prompt` para diagnóstico. v423: la ficha en visita y seguimiento sale con el prompt del gestor (`netlify/lib/prompt-gestor.mjs`, interruptor `PROMPT_V3`). v424: todos los chips de la ficha y del número libre (este, antes que los prompts de su crudo). v429: «Detalles a saber» manda (el día y la hora del paso que dice la nota, interruptor `NOTA_MANDA`). v431: los lectores de la nota (`leerNotaGestor`, interruptor `LECTORES_NOTA`) leen la nota por tipo y el código cambia el ángulo, la entrada, la cuenta, el día y lo que la revisión prohíbe. v432: el banco de Angel (`lib/banco-angel.mjs`, interruptor `BANCO_ANGEL`): en el modo final, la ficha que cabe en su alcance sale de sus 60 mensajes sin llamar a Gemini (`modelo: 'banco'`); `solo_prompt` lo enseña como «BANCO · id»; cuando no sale del banco, copia la vuelta del banco (`banco-ya:`) a las palancas del prompt para que no se pierda. v460: con `IA_CON_EJEMPLOS` el modelo escribe primero (con los ejemplos de Angel) y los bancos solo son respaldo; `solo_prompt` da el prompt del modelo y `respaldo:{id}`. v457: el freno del recado (`frenoDelRecado`) antes de todo y el banco de recados (`lib/recados-banco.mjs`, interruptor `RECADOS_BANCO`) junto al de Angel (`modelo: 'banco-recado'`, «BANCO · id»; arrastra `recado-ya:`). v510: el cobro al deudor sale primero con el **prompt maestro** (`lib/prompt-maestro.mjs`, interruptor `PROMPT_MAESTRO`), sin ejemplos; si no aplica o lanza, con los ejemplos de Angel (la v509) y el motivo en el diagnóstico («PROMPT MAESTRO»); la vuelta de corrección ve su intento y el mismo PLAN; `limpiarMaestro` acomoda el texto antes de revisarlo y la memoria de todos guarda el plan (`variedadConPlan`). v511: `llamarRedaccion` decide quién escribe: el cobro del prompt maestro, OpenAI si está prendido en Netlify (`lib/openai.mjs`), y si falla, Gemini con lo que queda del reloj («OPENAI» en el diagnóstico); todo lo demás, Gemini |
| `lib/prompt-gestor.mjs` | (v423, v424) El prompt del gestor: cinco formas (cobro, «Saber qué pasó», notificación, recado, comprobante), ángulos con un ejemplo suyo por pieza, cierres y entradas que rotan por cliente y día. Interruptores `AMPLIADO` y `EN_LIBRE`. v466 (`PIDE_REQUERIDO`): en el camino de la v459 (Líneas exactas, la nota que deja sin ejemplos) salen los ángulos de la zona; entran las dos razones de Angel como ángulos (`ANGULOS_V466`: `seguimientocta`, `revisandocta`); los ejemplos y lo que busca la nota piden su pago (`sinParcialV466`, `conSuPagoV466`, `sinZonaV466`); la notificación pide su pago. v467 (`NO_CONTESTA_DE_LA_NOTA`, en `casoGestorIA`): «no contesta» sale solo de la nota (`notaDiceSilencioIA`); el conteo de la memoria (`memoria.sinRespuesta`, que ia-entrada.js sigue mandando) ya no lo hace. v477 (`CIERRE_V477`): el cierre ofrece pasar, no lo anuncia: en `promptAngel` lo que pide termina en su pago («Qué buscas», Alta, Suave y Detallado sin la visita) y, en «Además», la oferta tal cual antes de la despedida (`OFERTAS_V477` con «algún abono», `FIRMES_V477` sin él con Alta, sugerido, PAX o alternativa), que escoge `elegirCierreV477` (semilla del cliente y el día, sin repetir la de sus últimos cuatro mensajes: palanca `angel-cierre:` y el texto de sus mensajes) con la despedida (`DESPEDIDAS_V477`, con «¡Que tenga buen día!»); `cierreDelCasoV477` la quita si su oración o lo que busca habla de tu paso (y el lector reconoce «no quiere que pases» también como orden: `L_NO_VISITA_V477`, «no lo visites»); r2: con la nota que dice cuándo pasas, o de noche, la oferta lleva ese día delante de «puedo» (`ofertaConDiaV477`), la despedida de JS va también sin oferta (`elegirCierreV477` con `sinOferta`) y, con el tono (el largo en palabras), la revisión ya no cuenta oraciones (`libres`); r3: la nota que dice que no quiere que pases manda con cualquier chip (`cierreDelCasoV477`; en `promptAngel`, `noPasarNota` deja el prompt sin la visita, también de noche, en Detallado y con el sugerido, y, con Alta, lo autorizado o «Abono parcial», donde el lector no lo dice, `noPasarChip` pone en «Además» «no le ofreces pasar ni le dices que tendrías que ir» y lo prohíbe de fondo, con `VISITA_V477_SRC` más «su casa» y «visit…»); la revisión exige la oferta (tal cual) y marca de forma la visita en otra parte (`VISITA_V477_SRC`); `repararTextoAngel` la quita (`sinVisitaModeloV477`) y pone la oferta (`ponerOfertaV477`); lo ya mandado (`anterioresDesdeIA`) va sin la oferta; armar-prompt arrastra la palanca `angel-cierre:` en los mensajes sin oferta, como `angel-ej:` v478 (`CAMPANA_V478`): la campaña explicada: con lo autorizado del PAX que dice «campaña» o «regulariza» (`esCampanaV478`) y sin Corto, `elegirCampanaV478` (semilla del cliente y el día; palanca `angel-campana:`, que armar-prompt arrastra) escoge la activación tal cual (`ACTIVA_V478`, «…a través de un gestor», sin repetir la última) y, en Detallado, la forma (`FORMAS_V478`, sin repetir las de sus dos últimos), las cifras juntas (su atraso, o su pago sugerido del cliente de los últimos 7 días —`sugeridoBanco`, en `cifrasExtra`— si la campaña es casi igual a su atraso; sin compararlo en el seguimiento) y lo que gana (de 30 días o más, `RIESGO_V478` tal cual; si no, al corriente); en `promptAngel` va en lugar de la oración de lo autorizado, con más largo; la revisión prohíbe calcular el ahorro (`AHORRO_V478_SRC`, de fondo) y exige la activación (lo que va tal cual); `repararTextoAngel` la pone antes de la oferta de pasar. v481 (`CAMPANA_V481`, sobre la v478): la campaña en su propio mensaje: con campaña (`esCampanaV481`), en cualquier Extensión, sin comprobante ni «quizá ya pagó» («Qué buscas» es que la aproveche; «No sé si ya pagó» no cambia el mensaje; Alta pide lo de la campaña también en Corto); en Normal y Detallado `elegirCampanaV481` escoge el porqué (`PORQUE_V481`, tal cual, sin él si lo autorizado habla de plazos: `PLAZOS_V481_RX`) y la activación en suave (`ACTIVA_V481`, «el pago puede hacerlo conmigo como gestor de cobranza»), sin repetir los últimos (palanca `angel-campana:`), y compara contra su sugerido si lo autorizado cubre su próximo pago (`CUBRE_PROXIMO_V481_RX`) o contra su atraso; en `promptAngel` la razón de escribir es la campaña, el orden `campana`, el formato en párrafos y sus ejemplos sin sus oraciones del comprobante (`ejemploSinV481`); la revisión marca de forma el comprobante (`COMPROBANTE_V481_SRC`) y `repararTextoAngel` quita su oración (`quitarOracionesV481`, `g.quitarAngel`), recorta la cola pegada al porqué o a la activación, pone el porqué si falta y conserva los párrafos (`sinVisitaModeloV477` con `parrafos`). `SIN_COMO_ESTA_V481`: sin «cómo está»: el tono Suave ya no lo pide, sin el orden `pregunta` ni la entrada «¿Cómo está?» (ejemplos-angel.mjs), sus ejemplos sin su «¿Cómo está?»; la revisión lo marca de forma (`COMO_ESTA_V481_SRC`: solo el de la persona, no «cómo está la situación») y el arreglo lo quita. «Saber qué pasó» no cambia; v483: se retiraron los «planes de gestión» y los «argumentos» del PR #60 (`estrategias-cobranza.mjs`, `CONVAU_GESTIONES`, `CONVAU_ARGUMENTOS`): el motor volvió a la v481, byte por byte en los prompts |
| `lib/banco-angel.mjs` | (v432) El banco de Angel: sus 60 mensajes del 4-oct (30 primeros, 30 de seguimiento) como plantillas con huecos (saludo y despedida de la hora, trato y nombre, gestor del crudo, cuenta y monto en negritas, género). Con nombre seguro, las diez que escribió para la cuenta sin nombre lo nombran en el saludo (`{aQuien}`) y p08/p20 («Hola, Judith, …») van al señor con su trato (`{nom}`). Escoge sin repetir hasta agotar (la vuelta, `banco-ya:` en las palancas, la arrastra también el camino del modelo; si falta, se rehace con el historial): la que sale queda pendiente y solo cuenta si el historial del teléfono dice que se mandó (regenerar no gasta la vuelta); nunca lo que ese cliente recibió hace poco ni una de sus 10 últimas (la vuelta nueva no empieza con lo que acaba de recibir), ni lo último que salió a otro cliente; con otra primera frase y otro arranque que lo último de ese cliente (el grupo que ya no cabe en la vuelta sale antes; el que cabe justo en la mitad, la mitad de los clientes lo toma ya, `faseDe`). Seguimiento (`decidirTipo`) solo si hoy ya se le mandó esta cuenta (completa: `traeLaCuenta`), no contestó, después ese teléfono solo recibió sus seguimientos del banco (ni otra cuenta, escrita como sea: `traeOtraCuenta`, ni un mensaje sin esta cuenta) y pasaron `SEGUIMIENTO_DESDE_MIN` (20) minutos. Al final de la vuelta, regenerar no repite el mismo texto: sale una ya recibida que no sea reciente. Con el grupo forzado, el filtro de arranques de otros clientes solo si deja `MIN_FORZADO` (3). Sin trato, un nombre de una palabra o con abreviatura («MA. DE JESUS», «MA.DE JESUS») cuenta como sin nombre; con trato o sin él, también uno cuya pila puede ser apellido (`nombreInseguro`: «DEL ANGEL HERNANDEZ MARIA»). De noche, la v431. Quita el nombre del cliente (y el resto de uno de tres palabras) de la memoria de variedad que escribe (`variedadSinNombreBanco`). Su texto original: `herramientas/banco-angel-ejemplos.md`. v466: con `PIDE_REQUERIDO` salen sus 60 reescritos (`PLANTILLAS_V466`, mismos ids, tipos y clientes de ejemplo; texto en `herramientas/banco-angel-ejemplos-v466.md`): sin la zona, el sector, el recorrido ni el parcial, y cada primer mensaje pide su pago con su monto; los de siempre quedan en `PLANTILLAS_V465`. v477: con `CIERRE_V477` salen sus 60 de la v466 sin la visita pegada a lo que pide (`PLANTILLAS_V477`, `sinVisitaV477`; texto en `herramientas/banco-angel-ejemplos-v477.md`) y `armarBancoAngel` pone la oferta antes de su despedida (`elegirCierreV477`, palanca `angel-cierre:`) |
| `lib/recados-banco.mjs` | (v457) El banco de recados a referencias: 31 plantillas (favor 16, teléfono muerto 5, quedó de avisarle 5, cierre 5; normal y corto) con huecos `{Saludo}` `{aRef}` `{tnRef}` `{cli}` `{yo}` `{yoPila}` `{adios}`. La referencia: limpia (`revisarNombreRefIA`, «Referencia sin nombre»), trato y pila solo si es seguro (en el orden del archivo del banco la pila abre el nombre; nunca apellidos) — `nombreRefParaSaludo`. El cliente: `clienteAnteTercero` (trato + pila + primer apellido con partículas, o el nombre completo en el orden en que se dice). Modo de `leerNotaRecadoIA` + `leerNotaDelRecado` (frases de más); el texto de la nota nunca entra. Selección (`elegirRecado`): semilla = teléfono de la referencia, sin repetir al teléfono hasta agotar, distinta de otras referencias del mismo cliente hoy y de lo último que salió, la menos usada hoy, regenerar no gasta (estado en la palanca `recado-ya:`). Revisión `verificarRecado` (vRecado + `VETOS_RECADO`). Frenos `frenoDelRecado` / `frenoPorReferencia`. Interruptor `RECADOS_BANCO` (`CONVAU_RECADOS=apagado`) |
| `lib/ejemplos-angel.mjs` | (v460) La IA escribe con los ejemplos de Angel. Interruptor `IA_CON_EJEMPLOS` (`CONVAU_EJEMPLOS=apagado` = la v459, bancos primero). En la forma 'cobro' (ficha y número libre) `promptAngel` (prompt-gestor.mjs) lleva 3 de sus 60 (4 en Detallado) renderizados con SU cliente de ejemplo, del tipo que toca (primer/seguimiento; también el seguimiento escrito por el modelo), filtrados por el caso y rotando sin repetir por cliente (palanca `angel-ej:`); el recado, `promptRecadoAngel` con 3–4 de los 31 recados del mismo modo. Revisión `vGestorAngel` (ia-guardrail.js: sin fijas ni cierre literal; exige saludo de la hora, presentación con el gestor real, cuenta y monto exactos en el primero, «Que tenga …»; `NO_DECIR_ANGEL_IA` sin las palabras que él usa; calco ≥40 % de un ejemplo es crítico). v461: Presión cambia el tono (`TONO_POR_PRESION` en prompt-gestor.mjs, `CONVAU_TONO=apagado` = la v460): los ejemplos dan la voz y «## El tono de este mensaje» (después de ellos) el tono del chip (`TONOS_ANGEL`: Suave el suyo o más cálido, Media al grano, Alta firme; con el tono de la nota y sin Alta, Suave), el orden del primer mensaje lo escoge JS (`ORDENES_ANGEL`), Media y Alta enseñan solo los ejemplos que van con su tono (`EXPLICA_TONO_SRC`, duda, salida) y la revisión mide el tono. v461 r3: el chip se lee de la hoja cruda (`presionChip`: el árbitro encaja «No sé si ya pagó» y «Saber qué pasó» con Alta y la notificación con Suave), «Saber qué pasó» y la notificación cambian por chip (`ANGULOS_DIALOGO_POR_PRESION`, `ANGULOS_DOC_POR_PRESION`), y la Extensión va en palabras por chip (`LARGOS_ANGEL`, con 10 % de holgura en la revisión). Los bancos (banco-angel, recados-banco) quedan de RESPALDO: solo si la IA no da texto (HTTP, 429, tiempo, vacía, bloqueada) o la revisión no pasa tras las vueltas, con el motivo en `final.banco.respaldo` y el diagnóstico. v464 (cobro, no el recado): `arregloPrimeroAngel` (prompt-gestor.mjs, interruptor `REPARAR_ANGEL`) va en lugar de la 2ª vuelta del modelo cuando el arreglo deja limpio el primer texto; y antes del banco, `repararAngelIA` (con todas las vueltas: `intentos` de `revisarYCorregirIA`; los dos los llama `revisarComoElTelefono` en armar-prompt.mjs) arregla lo cosmético (`repararTextoAngel`: «checar» → «revisar», «de inmediato» fuera, la puntuación, el saludo y la despedida de la hora…) y, si solo queda lo de forma (reglas con `forma: true` y `vGestorAngel` con `relajado`: el largo, el tono, sus palabras, lo ya mandado, el calco), entrega el de la IA con el aviso `gestor_forma`; lo de fondo sigue yendo al banco (`final.reparo`, «ARREGLOS DEL CÓDIGO» en el diagnóstico). v464: su día de pago (`DIA_DE_PAGO_ANGEL`, `c.hoyEsDiaPago`): la visita de hoy y «No sé si ya pagó» (hoy o «fue el lunes») lo dicen y la revisión lo exige. v466 (`PIDE_REQUERIDO` en prompt-gestor.mjs, `CONVAU_REQUERIDO=apagado` = la v465): sus 60 reescritos sin dónde anda ni el parcial (`PLANTILLAS_V466` en banco-angel.mjs; su texto en `herramientas/banco-angel-ejemplos-v466.md`); la razón para escribir es una de las dos que escogió (`RAZONES_ANGEL`: «darle seguimiento a su cuenta», «revisando su cuenta», rotada por JS); lo que pide es su pago con su monto; la revisión tacha de fondo la zona (`ZONA_V466_SRC`, en todo el texto), «asignado» (`ASIGNADO_V466_SRC`) y el parcial (`PARCIAL_V466_SRC`), salvo que el gestor lo pida (`parcialPedidoV466`: el chip «💵 Abono parcial» o su nota), y las correcciones ya no mandan a la zona ni al parcial (`CAMBIOS_V466`) |
| `lib/prompt-maestro.mjs` | (v510) **El prompt maestro del cobro** (Angel: «no quiero ejemplos, quiero un prompt bien diseñado»; «que la mayoría de los mensajes sean diferentes»). Interruptor `PROMPT_MAESTRO` (`CONVAU_MAESTRO=apagado` = la v509, también en Netlify). Aplica a la forma 'cobro' al deudor (Visita hoy y No sé si ya pagó, ficha y número libre) con Automático o Abono parcial, sin oferta o con una campaña de un solo pago que se lea (`campanaDeOferta`); lo demás (comprobante, «Saber qué pasó», la notificación, el recado, un plan o liquidación de la PAX, el cliente molesto) sigue con la v509. El modelo no ve ejemplos: `SISTEMA_MAESTRO` fijo (qué lograr, qué lleva siempre, qué nunca, cómo se escribe), y `sistemaMaestro` deja solo la sección que toca (con campaña o sin ella: con las dos las mezclaba). **JS calcula** (`datosMaestro`, `bloqueDatos`): el semanal (sugerido − requerido), el ahorro (sugerido − campaña), lo que paga de menos o de más contra su requerido, el monto que se pide (la campaña, el sugerido del chip, el requerido; con «Abono parcial», sin cifra), el saludo por la hora, «mañana» desde las 19:00, la razón (la campaña, su día de pago o una de las dos de Angel), el comprobante, la visita (la nota «no quiere que pases») y el segundo mensaje del día (`SEGUNDO_DESDE_MIN`, 20 min). **La variedad**: el PLAN (`DIMENSIONES`: saludo y presentación, orden, lo que más pesa, gancho, petición, dónde va la visita, lista, emojis y cierre) escoge en cada dimensión la opción menos usada entre TODOS los clientes (`elegirPlan`, memoria `iaVar:ficha` campo `pm`, `VENTANA_PLANES` 40) y va en palabras (`lineaPlan`; los códigos se copiaban). `limpiarMaestro`: los emojis a principio de renglón y del plan, sin etiquetas, sin renglones repetidos, sin «a sus órdenes» ni «Recuerde que», y el punto final. Su revisión: `vGestorMaestro` y `vGestorMaestroForma` en ia-guardrail.js. v521: sin campaña, la **intención** (dimensión I del PLAN, `situacionIntencion`, `intencionDelPlan`): acción, argumento, dificultad sin suponerla y la decisión como única pregunta; el diagnóstico (`baseDiagnosticoIA`) muestra la ESTRATEGIA (intención y plan) en lugar del SORTEO de la v509. v522: sin campaña ya no hay intención ni orden de JS: `contextoCliente` (el CONTEXTO DEL CLIENTE de los datos), CÓMO NEGOCIAS en el prompt y la línea «ESTRATEGIA:» del modelo, que `limpiarMaestro` quita del texto y deja en `gestor.maestro.estrategia` (diagnóstico) y `variedadConPlan` en la memoria (`es`, `VENTANA_ESTRATEGIAS` 8, `estrategiasRecientesDe`). v528: sin las dimensiones H (saludo) ni M (emojis), sin rango de palabras ni razón rotada; sin campaña, CÓMO NEGOCIAS con la relación, el argumento y la salida autorizada (una parte hoy y el resto en un día que dice él), y CÓMO SE VE en lugar del esqueleto de líneas (QUE LLAME LA ATENCIÓN y DÓNDE VAN LOS EMOJIS siguen con campaña) |
| `lib/openai.mjs` | (v511) **OpenAI escribe el cobro del prompt maestro** (Angel pagó la API para afinar los mensajes). Interruptor de código `USAR_OPENAI`; prendido solo con las tres variables de Netlify: `OPENAI_API_KEY`, `CONVAU_OPENAI_MODELO` (del catálogo de la cuenta, sin uno por omisión) y `CONVAU_MODELO=openai`; opcional `CONVAU_OPENAI_ESFUERZO` (reasoning_effort) y `CONVAU_OPENAI_SOLO` (los gestores que escriben con OpenAI, por comas; `openaiParaGestor`: el nombre trae esas palabras, sin acentos; los demás, Gemini, con «no aplica a…» en el diagnóstico). `llamarOpenAI` (chat/completions, sin temperature ni top_p, con su reloj y res.ok antes del cuerpo) devuelve la respuesta con la forma de la de Gemini (`aFormaGemini`: texto, MAX_TOKENS, negativa, tokens), así el resto de armar-prompt no cambia; `motivoOpenAI` dice por qué no sirvió |
| `gemini-proxy.js` | Reenvía a Gemini poniendo la key. No decide nada |
| ~~`aviso-pendientes` · `aviso-ahora` · `aviso-prueba` · `lib/repartir` · `callmebot` · `firebase-lectura` · `texto-aviso`~~ | Retirados en la v526 (Angel: «no los necesito»): el aviso por WhatsApp de los compromisos de hoy (reloj de cada hora, timbre al guardar y prueba). Las notificaciones del teléfono (`avisos/`) siguen |

Variables de entorno: `GEMINI_API_KEY`, `AVISO_TOKEN`, y por gestor
`FB_<ID>_EMAIL`, `FB_<ID>_PASSWORD`, `CMB_<ID>_PHONE`, `CMB_<ID>_KEY`
(`<ID>` es el id en mayúsculas: `ANGEL`, `JOSUE`, `ANGELDOS`…).

---

## 7. Pantallas nativas (`native-plugins/`)

Patrón común: JS llama `mostrarX(json)` → Activity/hoja pinta → al tocar,
`emitirEvento` → JS resuelve → `actualizarX(json)`. El CI copia **todos**
los `.kt` y `res/` de `native-plugins/*/`.

| Carpeta | Plugin (`Capacitor.Plugins.X`) | JS → Kotlin | Kotlin → JS (eventos) |
|---|---|---|---|
| `shell/` | `ShellPlugin` · `ShellNav` · `Traza` | `activarMenuNativo`, `confirmar`, `elegirOpcion`, `modoSol`, `marcarPestana`, `leerTraza` | `navegar`, `telon` |
| `hoy/` | `HoySheetPlugin` (+ `HoySheet`, `HoyAdapter`, panal; **v434: Hoy en Gala**, `HoyPantallaGala` + `HoyGalaPiezas` + `hy_hoy_gala.xml` dentro de la misma `HoySheet`: tablero, zona y ruta del banco; **v454**: `HoyMarcas`, la marca de hoy en cada cliente de la zona y en cada parada; **v455**: Hoy por contacto, `HoyContacto` en nucleo y `ContactoLector` en gala; **v462**: el cálculo por contacto en su hilo, las zonas de 40 en 40 con «Ver más» y, sin la cartera nativa, el día por cobro con el aviso de `HoyContacto.avisoSinCartera`; **v463**: en ese aviso, «Entrar con tu contraseña» (`SesionDialogo`, con `SesionDesdeHoy` en nucleo) abre la sesión nativa sin cambiar de gestor; **v470**: `HoyRutaMapa`, la ruta del banco en el mapa de Google (Maps SDK, vista normal, sin map ID) con «Lista | Mapa», la tarjeta de la parada y «Dónde pararme», solo para Angel (desde la **v476** también García: `MapaRuta.GESTORES`) (**v472**: la marca «Párate aquí», `MarcaParate`, la tarjeta compacta y el encuadre en lo que se ve; **v473**: «Cerca de mí», el atajo «Cerca» del tablero abre el mismo mapa en modo «cerca» con los clientes de la cartera a 1 km o menos, `Nivel.CERCA`; **v482**: «Dónde pararme» con el plan del día, `PuntosDeGestion.plan`: todos los lugares a la vez (el actual con «Párate aquí», los demás tenues con «Lugar 2», `MarcaParate` tenue), la siguiente la más cercana y «Listo / Se queda» en cada nombre, con los dejados del día en `GalaEstado.dejadosRuta`; **v484**: los gestionados del día ya no salen en el mapa de la ruta (`MapaRuta.enMapa`, `Gala.OCULTAR_GESTIONADOS`) y el botón de abajo dice cuántos son; **v485**: la tarjeta de la parada trae «Ya lo gestioné» para marcar a uno solo (`Gala.GESTIONAR_UNO`); **v486**: «Dónde pararme» calcula con los 150 m (`Gala.PARARME_150`) y «Ver nombres» dice «orilla» a los de más de 135 m del centro; **v488**: en «Dónde pararme», tocar otro lugar (su etiqueta, su área tenue o el número de uno de sus clientes) lo vuelve «Párate aquí» sin terminar el actual y los demás se ordenan desde él (`PuntosDeGestion.elegir`, `MapaRuta.lugarTocado`, `Gala.ELEGIR_LUGAR`); **v475**: «Desde aquí», en su renglón debajo de «Dónde pararme» (`hygRutaMapaAqui`), el modo `AQUI` con las paradas pendientes a 150 m o menos de donde está el gestor, su círculo y «Ya los gestioné», que se vuelve a contar con cada ubicación nueva); **v479**: en Hoy por contacto, el renglón «Para escribir hoy» (`hygEscribir`, encima de los atajos; el resumen es `HoyGala.Dia.escribir`, de `HoyContacto`) abre Clientes con el filtro «Escribir hoy» (`CarteraGala.filtroAlAbrir`); **v480**: los apartados salen en el renglón en cuanto se apartan y se quedan hasta quitarlos (`EscribirManana.HASTA_QUITARLO`); el MapView sigue el ciclo de vida de `HoySheet` (onStart/onStop/onLowMemory) y la llave llega del secreto `MAPS_API_KEY` al manifest en el CI) | `mostrarHoy`, `actualizarHoy`, `marcarSinConexion`, `cerrarHoy` | `hoyDia`, `hoySemana`, `hoyVerMes`, `hoyPideDatos`, `verFichaCliente`, `cobrarCliente`, `verVencidos`, `hoyCerrada`… |
| `cartera/` | `CarteraSheetPlugin` (+ `MapaZonasView` Voronoi; v428: el renglón «Todos los clientes · A–Z» encima del mapa y su lista, en `CarteraSheet`; **v433: Clientes en Gala**, `CarteraGala` + `CarteraGalaAdapter` + `cr_cartera_gala.xml` dentro de la misma `CarteraSheet`, y el mapa con `gala = true`; **v442**: en cada renglón, el día del último mensaje y el botón de WhatsApp directo, que pasa por `ClientesGala.puertaWhatsApp`; **v445**: «Donde ibas» en el inicio, las marcas de hoy en los renglones y las pestañas «Todos · Por escribir · Escritos hoy»; **v469**: la fila de filtros por contacto (`crgChips`: Todos · Para volver a escribir · Pagan hoy · Escritos hoy · Sin deuda · Convenios, cada uno con su número) en lugar del botón «Estado», «Mensajes · 7 días», la ✕ y las pestañas; en «Para atender», «Para volver a escribir» y «Pagan hoy» en lugar de «Vencidos» y «Sin mensaje»; los intentos de cada cliente los lee `ContactoLector`; **v474**: las zonas en el mapa de Google, solo para Angel (v476: y García): en Zonas → «Mapa», `ZonasMapaGala` (el MapView, las etiquetas y el toque) dentro de `ZonasMapaMarco` (`crgMapaGoogle`, encima de `MapaZonasView`), con cada zona dibujada desde las casas de sus clientes por `ZonasDibujo` como capa de teselas (`ZonasTeselas`); sin llave, sin servicios de Google o si algo falla, el mosaico; el MapView sigue el ciclo de vida de `CarteraSheet` (onStart/onResume/onPause/onStop/onLowMemory); **v479**: «Escribirle mañana» en Clientes: el filtro «Escribir hoy» después de «Todos» (por zona, con «DE AYER» a los de antes y la línea «Apartado anoche» o «Descansa hasta…»), los pies de la lista (`ClientesGala.Item.Pie` → `PieVista`: «Ya les escribiste a 3» y «Quitar a todos los de hoy», que pregunta y borra todas las marcas en una sola escritura a `clientes`), el grupo «PARA MAÑANA» al final y, en «Para atender», la tarjeta fucsia «Para escribir hoy» (`crgAtEscribir`); **v480**: todos los apartados en la lista desde que se apartan, también los ya escritos, sin «DE AYER» ni «PARA MAÑANA», y «Quitar a todos» los quita a todos; **v509**: los clientes con las cifras al día en oro —el vidrio teñido con su barra (`GalaPiezas.renglon` con marca, `GalaGrupo`), la joya con palomita y «ACTUALIZADO · hasta mié 18» (`GalaActualizado`)—, los «Sin deuda» igual en turquesa, y a la derecha de la cuenta de la lista «12 de 30 actualizados» (`crgListaActualizados`, `CarteraGala.pintarActualizados`); quién va, `Actualizado`; **v520**: el cliente sin WhatsApp en rojo —el vidrio teñido con su barra (`GalaSinWhatsApp`), «SIN WHATSAPP» en la tercera línea y el botón de WhatsApp en rojo—, por encima del oro y del turquesa; lo lee de `AgendaContactos.sinWhatsApp`; la primera vez en el teléfono, Clientes pide el permiso de contactos (`CarteraGala.montar` registra la pregunta y `alVolver` la lanza)) | `mostrarCartera`, `actualizarCartera`, `cerrarCartera` | `carteraPideDatos`, `verFichaCliente`… |
| `mensaje/` | `MensajeSheetPlugin` (+ `MensajeCampos` por esquema; **v438: la hoja Mensaje en Gala**, `MensajeCamposGala` + `ms_mensaje_gala.xml` + `Theme.ConvAU.Gala` dentro de la misma `MensajeSheet`; **v446**: «Así va a salir» con «Cambiar», Generar y «Enviar por WhatsApp» fijos abajo, «Otra versión»; **v450**: la hoja rápida para Cobrar, con la oferta de PAX como solo el monto, recordada 7 días, y «Escribir mensaje»; **v453**: el paso a paso, Para qué → Cómo va → La oferta → Listo, con la barra de pasos) | `mostrarMensaje`, `actualizarMensaje`, `cerrarMensaje` | `msgGenerar`, `msgEnviar`, `msgGuardar`, `msgCombo`, `msgFoto`, `msgCerrada` |
| `ajustes/` | `AjustesSheetPlugin` (+ `AjustesCampos` por esquema; **v436: Mensajes y Herramientas en Gala**, `AjustesGala` + `aj_ajustes_gala.xml` + `aj_gala_fila.xml` dentro de la misma `AjustesSheet`: las dos listas, la tarjeta del Centro de envío y la del gestor; **v437: los paneles en Gala**, `AjustesCamposGala` + `aj_panel_gala.xml` + `aj_zonas_gala.xml` + `Theme.ConvAU.Gala` dentro de la misma `AjustesPanelSheet` y `AjustesZonasSheet`; **v447**: el Centro de envío de uno en uno, `CentroUno` reacomoda su esquema; **v520**: en «Este teléfono», debajo de Permisos, «Quitar mis clientes de la agenda» con su estado (`AgendaWhatsApp.fila`; la agrega `AjustesNativos.elementos`, no `AjustesContrato`, que es el espejo de JS) y sus botones «Permitir», «Quitar» (con su pregunta) y «Volver a guardar»; el permiso de contactos lo pide `AjustesSheet.pedirPermisos`) | `mostrarAjustes`, `mostrarPanel`, `actualizarPanel`, `avisar` | `ajFila`, `ajAccion`, `ajVolver`, `ajCerrada`, `ajPanelCerrado` |
| `nativesheet/` | `NativeSheet` (ficha, nuevo, editar, cámara; **v435: la ficha en Gala**, `FichaHojaGala` + `FichaGalaPiezas` + `sheet_cliente_gala.xml` dentro de la misma `ClienteSheet`; **v439: nuevo y editar cliente en Gala**, `sheet_nuevo_cliente_gala.xml` + `FormularioGala` dentro de la misma `NuevoClienteSheet`; **v479**: en la ficha de consulta (`FichaConsultaVista`), el botón «Escribirle mañana» debajo de «Sin deuda»: borde fucsia sin apartar, fucsia sólido apartado, con «Quitar»; **v489**: «Mandar a la PAX» en la tarjeta del número de la ficha Gala: `FichaPaxGala` (el botón, el panel «Conectar con la PAX» y los avisos), `TecladoBluetooth` (el celular como teclado Bluetooth, `BluetoothHidDevice`; **v492**: se queda conectado entre un envío y otro y es uno para toda la app, `TecladoPaxSesion`, que le pasa lo que cuenta a la ficha que se ve; se suelta con la pantalla apagada, a los 10 minutos sin mandar o al cancelar el panel; **v493**: con `Gala.PAX_LENTO`, paso lento y borrado a los dos lados para una PAX que se come teclas; **v494**: con `Gala.PAX_FOCO`, un 0 regresa el foco al campo antes de borrar, porque la Bluebird lo deja en la lista de resultados; **v501**: con `Gala.PAX_PAUSADO`, cada reporte lleva su espera, `TecladoPax.pasosMandar`: las pausas son latidos de 100 ms, los números van a 50 ms y cada envío despierta la conexión, también ya conectada, porque Android tira sin avisar los reportes que no caben en su fila; **v503**: «Leer de la PAX» debajo de la tarjeta del número, `FichaLecturaGala` (el botón y lo que el lector del Bluebird leyó de la app del banco para este cliente, juntado entre pantallas, con la campaña y «Copiar lo leído»; v506: lo guarda en el cliente y `FichaHojaGala` repinta «Del banco»; «Mandar a la PAX» también empieza la lectura, `FichaPaxGala.alMandar`; **v504**: a su lado «Generar resumen», que copia al portapapeles el nombre, el número de cliente, los días de atraso, el sugerido, el requerido y la campaña si la hay, `ResumenCliente`); **v502**: con `Gala.PAX_ESPERA_TECLADO`, `TecladoPax.pasosMandarConTeclado`: 2 s después del primer número, porque el teclado en pantalla de la PAX aparece ahí y se comía los números que llegaban, y 0.5 s antes del Enter) y `PaxBluetooth` (permisos, Bluetooth prendido, la PAX recordada; **v490**: en `GalaEstado.pax`, `paxDireccion` y `paxNombre`, porque `PrefsNativas` descartaba esas claves; el cable virtual ya no cuenta como conexión y la primera vez el panel dice lo último que pasó; **v491**: antes de los números borra el campo con Ctrl+A, Retroceso, Fin y 25 retrocesos, `TecladoPax.reportesMandar`); el permiso «Dispositivos cercanos» y los pedidos de Bluetooth los lanza `ClienteSheet`; **v520**: sin WhatsApp, el renglón del teléfono en rojo con «SIN WHATSAPP» debajo del número y el botón «Escribir» en rojo, en `FichaHojaGala`) | `mostrarCliente`, `mostrarNuevoCliente`, `mostrarEditarCliente`, `mostrarDuplicados` | `accionCliente`, `guardarEdicionCliente`, `continuarNuevoCliente`… |
| `login/` | `LoginSheetPlugin`, `IntroPlugin`, `CrashReporter` (**v440: el acceso en Gala**, `lg_login_gala.xml` dentro de la misma `LoginSheet`; **v448**: la intro «La ronda», `lg_intro_ronda.xml` + `RondaAnimador` + `RondaAnillo` (+ `RondaPolvo`, v449) en la misma `IntroSheet`, y el acceso dice «Convenios» con la marca `gala_marca_anillo`) | `mostrarLogin`, `cerrarLogin`, `mostrarIntro` | `loginExitoso`, `loginCancelado`, `introTerminada` |
| `campana/` · `panel/` | `Campana` (+ hojas en **Compose**; **v440: los pendientes en Gala**, la paleta y la letra Gala con `Gala.PENDIENTES`) | `setPendientes`, `abrirPanel`, `abrirPendientesCliente` | `campanaTocada`, `panelAccion` (los escucha `compromisos.js`) |
| `firebase/` | `FirebaseNativePlugin` (+ `Espejos`, `EspejosDesdeJs`, `EscrituraNativa`) | `activarGestor`, `iniciarSesion`, `diagnostico`, `huellas`, `espejo`, `escribir`, `confirmacion` | — |
| `avisos/` | `AvisosPlugin` (+ `AvisosNativos`, `AvisosCompromisos`, `AvisoAlarma`, `AvisosReinicio`) | `configurar`, `estado` | `avisosTomados` |
| `memoria/` | `MemoriaIAPlugin` (+ `MemoriaIA`, SharedPreferences) | la memoria de los mensajes | `memoriaCambio` (v419) |
| `prefs/` | `PrefsNativasPlugin` (+ `PrefsNativas`) | (v419) `leerTodo`, `escribir` | `prefsCambio` |
| `nucleo/` | (sin plugin) `Cartera.kt`, `HoyContrato.kt`, `CarteraContrato.kt`, `CarteraTodos.kt` (v428), `ClientesGala.kt` (v433), `MarcasHoy.kt` (v445), `Contacto.kt` y `HoyContacto.kt` (v455), `FichaConsulta.kt` (v456), `SinDeuda.kt` (v458), `SesionDesdeHoy.kt` (v463), `ContactoCompartido.kt` (v465), `MapaRuta.kt` y `PuntosDeGestion.kt` (v470), `Cercanos.kt` (v473), `ZonasPrecisas.kt` (v474), `DesdeAqui.kt` (v475), `EscribirManana.kt` (v479), `TecladoPax.kt` (v489), `LecturaPax.kt` (v503), `ResumenCliente.kt` (v504), `CentroUno.kt` (v447), `IntroRonda.kt` (v448), `OfertaRapida.kt` (v450), `HoyGala.kt` (v434), `FichaGala.kt` (v435), `MenusGala.kt` (v436), `PanelesGala.kt` (v437), `FichaContrato.kt`, `FichaTurnos.kt`, `Escrituras.kt`, `AvisosContrato.kt`, `Voronoi.kt`, `EspejoArbol.kt`; v419: `RutaBanco`, `LoginReglas`, `FormularioCliente`, `UbicacionReglas`, `EscaneoAlta`, `MensajeHoja`, `MensajeCrudo`, `JsonJs`, `AgruparZonas`, `CentroEnvio`, `AjustesContrato`, `JsonPuro`; v503–v509: `LecturaPax`, `ResumenCliente`, `PaxBluebird`, `Actualizado`; v520: `AgendaWhatsApp` | cálculo puro con **pruebas JUnit** en `nucleo/test/` | — |
| `tema/` | colores y tipografía Material 3 (`values`, `values-night`). **Ojo:** `tema/values-night/` no llega al APK (el CI solo copia `tema/values/`): el Modo Sol no cambia los colores `cau_*` desde la v382 (ver PLAN-GALA.md §4). Desde la v441 sí cambia los de Gala: `gala/res/values-night/` sí llega (PLAN-GALA.md §13) | — | — |
| `gala/` | (v433, sin plugin) **el diseño Gala**: fuentes en `res/font` (en el repo, OFL: `LICENCIA-FUENTES.txt`), `colors_gala.xml`, `type_gala.xml` (`TextAppearance.Gala.*`), íconos de línea `gala_ic_*`, el toque `animator/gala_toque`; `Gala.kt` (interruptores, curvas, fuentes), `GalaJoyas` (color por zona; desde la v434 Hoy y Clientes registran la misma lista, la de la cartera nativa cruda), `GalaVistas` (fondo, vidrio, semana, flujo, movimiento), `GalaBarra` (la barra de abajo vestida), `GalaEstado` (recientes y vista elegida; v445: las marcas de hoy y el lugar de «Donde ibas»; v450: la oferta de PAX recordada por cliente; v465: cada intento se sube y las marcas de hoy juntan las de los otros teléfonos), `IntentosCompartidos` (v465: los intentos de contacto en Firebase, `intentosContacto`: sube, reconcilia y entrega los de los otros teléfonos a `ContactoLector` y a las marcas), `GalaWhatsApp` (v443: el botón de WhatsApp de los renglones de Clientes, la zona de Hoy y la ruta del banco, con la puerta de `ClientesGala.puertaWhatsApp`; v498: abrirlo anota Escrito, con `Gala.WHATSAPP_ES_ESCRITO`; v444: `abrirEn` abre WhatsApp preguntando si con WhatsApp o WhatsApp Business, también para la hoja Mensaje y el Centro de envío), `GalaEscribir` (v479: el fucsia de «Escribirle mañana», que ningún otro estado usa, sus fondos y el ícono pegado al texto; el ícono es `gala_ic_separador`), `AgendaContactos` (v520: la agenda del teléfono y WhatsApp —lee los contactos de las cuentas `com.whatsapp` y `com.whatsapp.w4b`, guarda a los clientes en la cuenta local como «Nombre (Conv·AU)» con la marca `vnd.android.cursor.item/vnd.mx.controla.convau.cliente`, en tandas de 25 con `applyBatch`, en su hilo; revisa con cada lectura de `clientes`, al volver a Clientes y al conceder el permiso; lo recordado, por gestor en `GalaEstado.agenda`; lo instala `AjustesNativos.instalar`), `GalaSinWhatsApp` (v520: el rojo de «Sin WhatsApp», el #FF4D4D de «Vencido», y su etiqueta). **v441 · el Modo Sol de Gala**: `values-night/colors_gala.xml` y `values-night/temas_gala.xml` (papel, tinta y oro oscuro, los mismos nombres) y `Gala.tono` para los colores escritos en el código (la regla vive en `nucleo/SolGala.kt`, con JUnit; `herramientas/sol-gala.py` vigila que ninguno quede suelto). Plan y versiones: `PLAN-GALA.md` | — | — |
| `lector/` | (v503, sin plugin) **el lector de la app del banco**, para el Bluebird: `LectorBanco` (servicio de accesibilidad; se prende en Ajustes → Accesibilidad → «Conv·AU · lector del banco»; lee la ventana de la app que avisó cuando la pantalla termina de armarse, solo pantallas del banco —la barra de pasos o sus etiquetas— y nunca chats; al reconocer la barra se queda con esa app hasta que se apague; sube cuando cambia lo que se ve o se vuelve a abrir; v505: cuenta lo que ve en su latido y sube tal cual la pantalla con cifras que no reconoce; solo lee, nunca toca, salvo v508: escribe el número de «Mandar a la PAX» en la caja «Nombre o C.U.» de «Búsqueda de clientes» y le da buscar, solo en esa pantalla), `LecturaPaxNube` (el nodo `lecturaPax`: la sesión que escribe el celular, lo que sube el Bluebird, su latido y lo visto; en el Bluebird activa la sesión nativa del gestor que entró a la app), `res/xml/lector_banco.xml` y `res/values/strings_lector.xml`. Lo declara en el manifest el paso «Declarar el lector del banco en el manifest». v523 · **el lector de WhatsApp**, para el celular: `LectorWhatsApp` (otro servicio de accesibilidad, «Conv·AU · WhatsApp», solo `com.whatsapp` y `com.whatsapp.w4b`; lee solo el chat que la app acaba de abrir —`LectorWhatsAppEstado.vigente`, lo arma `GalaWhatsApp.abrirEn` con la clave del cliente— y nunca toca), `res/xml/lector_whatsapp.xml` y `res/values/strings_lector_whatsapp.xml`; lo declara «Declarar el lector de WhatsApp en el manifest». Lo leído lo enseña `FichaWhatsAppGala` (nativesheet). v524 · `ConversacionesNube` (el nodo `conversaciones/<cliente>`: leer, juntar sin duplicar con `ConversacionGuardada`, guardar y borrar, con caché; sin una lectura buena no escribe) | — | — |

### Las piezas de la v419 (quién hace qué sin JS)

| Pieza | Archivos | Interruptor |
|---|---|---|
| Arranque sin WebView | `shell/ArranqueNativo.kt` (+ enganche en MainActivity y candado en index.html) | `SIN_WEBVIEW` |
| Login | `login/LoginNativo.kt`, `nucleo/LoginReglas.kt`; eventos nuevos `sesionNativa`, `sesionCerrada`, `gestorCambiado` | `LoginNativo.PURO` |
| Formularios | `nativesheet/FormularioNativo.kt`, `MapaSelectorSheet.kt` (osmdroid), `UbicacionNativa.kt`, `EscaneoAltaNativo.kt`; `nucleo/FormularioCliente.kt`, `UbicacionReglas.kt`, `EscaneoAlta.kt` | `FormularioNativo.ACTIVO`, `EscaneoAltaNativo.ACTIVO` |
| Ajustes y Centro de envío | `ajustes/AjustesNativos.kt`, `CentroEnvioNativo.kt`, `DiagnosticoNativo.kt`; `nucleo/AjustesContrato.kt`, `CentroEnvio.kt`, `AgruparZonas.kt` | `AjustesNativos.ACTIVO`, `CentroEnvioNativo.ACTIVO` (v459: sin sesión nativa y con WebView, Zonas y Plantillas los arma y guarda JS: `panelDeJs`) |
| Hoja Mensaje | `mensaje/MensajeNativo.kt`, `WwwDelApk.kt`; `nucleo/MensajeHoja.kt`, `MensajeCrudo.kt`; servidor `www/ia-salida.js` | `MensajeNativo.DESDE_KOTLIN` |
| Ficha: «Pendientes», editar, WhatsApp | `AccionesFicha.kt` → `PendientesDirectos`, `FormularioNativo`, `MensajeNativo` | `PENDIENTES_NATIVOS`, `FormularioNativo.ACTIVO`, `MensajeNativo.DESDE_KOTLIN` |
| Ruta del banco | `nucleo/RutaBanco.kt` (con JS se compara, sin JS se pinta) | — |

Enganches entre piezas (se llenan al cargar cada plugin): `ArranqueNativo.sesion`
(LoginSheetPlugin), `ArranqueNativo.abrirNuevoCliente` (NativeSheetPlugin),
`AjustesNativos.cambiarMiContrasena` / `correoDeLaSesion` / `cambiarDeGestor`
(LoginSheetPlugin) y `AjustesNativos.abrirMensajeLibre` (MensajeSheetPlugin).

### La migración nativa (ver `MIGRACION.md`)

- **Espejos** (`firebase/Espejos.kt`): Kotlin arma lo mismo que JS y lo
  compara. Los de la v417 comparten contador, hilo y reporte; JS manda los
  que no pasan por una pantalla con `window._espejoNativo(nombre, entrada,
  resultado)` → `EspejosDesdeJs`. Todo sale en Ajustes → Permisos.
- **Compuertas** (v413 Hoy; v417 Cartera y ficha): Kotlin abre o repinta una
  pantalla solo si su espejo ya confirmó en este arranque que da idéntico.
  `HoyDirecto`, `CarteraDirecto` y `FichaDirecta` las aplican;
  `ShellNav.registrarAbrirSinEsperar(tab, fn)` es el registro por pestaña.
- **Repintado nativo** (v417): `FirebaseNativeBridge.onDataChange` llama, en
  este orden y cada uno en su try, a Hoy, Cartera y los avisos.
- **Escrituras** (v417): cobros y compromisos pasan por
  `_escribirNativoOWeb` → `FirebaseNativePlugin.escribir`; Kotlin escribe
  solo si su cálculo es idéntico al de JS, si no, el Web SDK.
- **La ficha** que abre Kotlin lleva un turno; JS la completa en sitio
  (fotos y pendientes) con `openModal(k, fichaDirecta)`.
- **Avisos** (v417): Kotlin los toma solo con la cartera nativa leída; si
  no, JS los programa como antes. Los de compromisos, igual (v418).
- **Los demás nodos** (v418): `FirebaseNativeBridge.nodo()` da
  compromisos, plantillas, zonas y miniaturas; `alCambiarNodo(nodo, quien)`
  engancha una pieza sin tocar el puente; `leerUnaVez` pide rutas sueltas.
- **v418:** la ficha pone sus fotos y pendientes y resuelve sus botones
  (`FichaCompleta`, `AccionesFicha`); campana y pendientes (`PendientesDirectos`);
  navegación de Hoy, filtros de Cartera y cobro rápido (`HoyNavegacion`,
  `CarteraNavegacion`, `CobroNativo`); el servidor arma la entrada de los
  mensajes (`ia-entrada.js`, modo `crudo`).
- Si cambias en JS cualquier lógica con port (tabla de abajo), **cambia
  también el Kotlin** o su espejo cierra la compuerta — y su herramienta lo
  detecta antes.

---

## 8. Cosas duplicadas a propósito (hay que cambiarlas juntas)

| Qué | Dónde | Lo vigila |
|---|---|---|
| Un gestor | `index.html` `GESTORES` · `FirebaseNativeBridge.kt` `CONFIGS` (**en el orden de GESTORES**: decide el desempate nativo) · `LoginSheet.kt` (3 tablas) · `AjustesContrato.NOMBRE_GESTOR` (v526: las tres listas del servidor se fueron con el aviso por WhatsApp) | `gestores-de-acuerdo.mjs` (CI) |
| Contrato de Hoy | `_hoyContratoNativo` (JS) · `HoyContrato.kt` | `espejo-hoy.mjs`, `HoyContratoTest.kt` |
| Cálculos de Cartera | JS · `nucleo/Cartera.kt` | `espejo-cartera.mjs`, `CarteraTest.kt` |
| Contrato de Cartera | `_kpisCarteraAJson`, `_grupo*AJson`, `_mapa*` (JS) · `CarteraContrato.kt` | `espejo-cartera-contrato.mjs`, `CarteraContratoTest.kt` |
| Ficha | `openModal` → `datosFicha` (JS) · `FichaContrato.kt` | `espejo-ficha.mjs`, `FichaContratoTest.kt`, `FichaTurnosTest.kt` |
| Escrituras | `cobroRapido`, `togglePago`, `registrarPago`, `compromisos.js` · `Escrituras.kt` | `espejo-escrituras.mjs`, `EscriturasTest.kt` |
| Historial sin huecos (v421) | `getHist` (index.html) · `_getHistIA` (ia-entrada.js) · `Escrituras.historial` y `FichaContrato.historial` (Kotlin) | `espejo-escrituras.mjs` (con la negativa del `getHist` de la v420), `entrada-cruda.mjs` |
| Avisos del día | `renderHoy` + `programarResumenManana/RecordatorioNoche` · `AvisosContrato.kt` | `espejo-avisos.mjs`, `AvisosContratoTest.kt` |
| Revisión de mensajes | cada generador del teléfono · `armar-prompt.mjs` (modo final) | `armar-final.mjs` (CI), `final-en-el-telefono.mjs` |
| Léxico del gestor (v422) | `FRASES_AJENAS_AL_GESTOR` (ia-guardrail.js) · todos los pools, ejemplos y cierres del motor | `lexico-gestor.mjs` (CI): 1,422 prompts reales sin esas frases fuera de una prohibición, el guardrail las caza, ningún cierre ofrece salidas sin PAX |
| Plan de mensajes | **`netlify/lib/prompt-gestor.mjs`** (v423; v424: todos los chips de la ficha y del número libre, detrás de `PROMPT_V3` de armar-prompt.mjs; revisión `vGestor` en ia-guardrail.js; v429: la nota del gestor con `cuandoDeNota`, `enDiaDeNota` y `conCuandoEnEjemplo`; v431: los lectores de la nota, `leerNotaGestor`, `ANGULOS_NOTA` y `fechaDeIntento`) · `herramientas/prompt-gestor.mjs` (lo reexporta) · `herramientas/prompt-v3.mjs` (las rondas anteriores) · banco de casos | `prompt-gestor-prueba.mjs` y `nota-del-gestor.mjs` (v431) (CI, sin red), `gestor-real.mjs` y `comparar-prompts.mjs` (fuera del CI: usan el modelo real) y la página «¿Cuál mandarías?»; ver `PLAN-MENSAJES.md` |
| Banco de Angel (v432) | `PLANTILLAS` de `netlify/lib/banco-angel.mjs` · su texto original, tal cual, en `herramientas/banco-angel-ejemplos.md` (v466: con `PIDE_REQUERIDO`, `PLANTILLAS_V466` contra `herramientas/banco-angel-ejemplos-v466.md`) | `banco-angel.mjs` (CI): cada plantilla reproduce su texto con sus dos cambios (gestor de cobranza, negritas en cuenta y monto) y ningún otro |
| Banco de recados (v457) | `PLANTILLAS_RECADO` de `netlify/lib/recados-banco.mjs` (Angel no los ha votado: cada texto se cambia en su renglón) | `recados-banco.mjs` (CI): render, nombres, notas, frenos, selección por el handler, apagado = v456, negativas |
| La IA con los ejemplos de Angel (v460) | `netlify/lib/ejemplos-angel.mjs` · `promptAngel`/`promptRecadoAngel` en prompt-gestor.mjs · `vGestorAngel` en ia-guardrail.js | `ejemplos-angel.mjs` (CI): ejemplos por tipo y caso, rotación, revisión v3 con negativas, respaldo en el handler, apagado = v459 (la mecánica con Suave desde la v461) · `tono-presion.mjs` (CI, v461): el tono de cada chip en el prompt y en la revisión, el orden, los ejemplos por tono, apagado = v460 · `cobro-v464.mjs` (CI, v464): lo que arregla el código, forma contra fondo, el handler con el banco de respaldo (Gemini simulado), el día de pago y los interruptores (apagados = v461) · `requerido-v466.mjs` (CI, v466): sus 60 nuevos, el prompt con sus ejemplos y el de la v459 sin la zona ni el parcial, la revisión (de fondo), el parcial solo si lo pide el gestor, la notificación, las plantillas de la hoja (JS y Kotlin) y el interruptor (apagado = v465) · `no-contesta-v467.mjs` (CI, v467): «no contesta» solo de la nota, el prompt igual byte por byte que sin el conteo de la memoria, el buen trato y «Como me pidió» que se quedan, el segundo mensaje del día sin cambios y el interruptor (apagado = v466) · `cierre-v477.mjs` (CI, v477): el cierre que escoge JS y su rotación (y la marca que se arrastra), cuándo va (también la nota que niega tu visita como orden, y con cualquier chip: r3), el prompt en una matriz de chips, la revisión, el arreglo con mensajes reales, el banco y sus 60 sin la visita, lo ya mandado y el interruptor (apagado = v467) · `campana-v478.mjs` (CI, v478): lo que escoge JS (solo con campaña y sin Corto, la forma y la activación que no se repiten, las cifras juntas y el caso de la campaña casi igual a su atraso), el prompt por Extensión, la revisión (negativas: el ahorro, «la mitad», la resta, sin la activación) y el arreglo, y el interruptor (apagado = v477 en toda la matriz) · `campana-v481.mjs` (CI, v481): lo que escoge JS (la comparación contra el sugerido o el atraso, sin porqué con plazos, el porqué y la activación que no se repiten), el prompt (sin comprobante ni «cómo está», la razón, el orden, las cifras, los párrafos, «No sé si ya pagó», Corto con Alta, sin oferta como estaba, ninguna entrada «¿Cómo está?»), la revisión y el arreglo (negativas: el comprobante, el «cómo está», la cola del porqué, sin el porqué, el ahorro) y los interruptores (apagados = v480 byte por byte, con la historia de git) |
| El prompt maestro del cobro (v510) | `netlify/lib/prompt-maestro.mjs` · `vGestorMaestro` y `vGestorMaestroForma` en ia-guardrail.js | `prompt-maestro.mjs` (CI): los datos que calcula JS, el plan que rota (ningún plan se repite en una jornada; cada dimensión da la vuelta completa), el prompt sin las frases que caza la revisión, la limpieza, la revisión con sus negativas, el recorrido por armar-prompt con el modelo simulado y el interruptor (apagado = v509 byte por byte, con la historia de git) · `maestro-real.mjs` (fuera del CI: una jornada de 16 clientes inventados con el modelo real por el gemini-proxy de producción; mide planes y primeras líneas distintas, correcciones, respaldo y tiempos). Los pasos de la v460 a la v481 prueban el motor de la v509 con el maestro apagado |
| OpenAI en el cobro (v511) | `netlify/lib/openai.mjs` · `llamarRedaccion` en armar-prompt.mjs | `openai.mjs` (CI, sin red): lo que se le manda, cómo se lee, la misma revisión y corrección, el paso a Gemini (429, HTML, tiempo, vacía) con su diagnóstico, lo que sigue con Gemini, el filtro de gestor (`CONVAU_OPENAI_SOLO`), el interruptor y ninguna llave en el repo · `maestro-real.mjs --openai <modelo>` (fuera del CI: la jornada con OpenAI de verdad, con tokens) · `openai-modelos.mjs` (fuera del CI: los modelos de la cuenta) |
| Entrada de los mensajes | `www/ia-entrada.js` (teléfono y servidor) · copias de `calidadPago` (index.html) y `acuerdoIncumplidoIA` (compromisos.js) | `entrada-cruda.mjs` (CI), `neg-libre-servidor.mjs` |
| Pendientes y campana | `compromisos.js` (`_itemPanel`, `_datosFicha`, avisos) · `PendientesContrato.kt`, `AvisosCompromisos.kt` (v526: sin timbre) | `espejo-pendientes.mjs`, `PendientesContratoTest.kt` |
| Dónde viven las funciones (v526: Firebase primero, Netlify de respaldo; las direcciones, el interruptor `USAR_FIREBASE` y cuándo se pasa al respaldo) | `www/servidor-funciones.js` · `ServidorFunciones.kt` (nucleo) · `firebase/.firebaserc` · lo que exporta `firebase/funciones/index.js` | `servidor-funciones.mjs` (CI, con `--negativo`), `ServidorFuncionesTest.kt` |
| Ficha: fotos, pendientes, botones y menú | `_fichaPendientes`, `_fotoFicha`, `accionCliente`, `_abrirMenuCliente` · `FichaCompleta.kt`, `AccionesFicha.kt` | `espejo-ficha-acciones.mjs`, `FichaAccionesTest.kt` |
| Navegación de Hoy y filtros de Cartera | `_hoyContratoNativo` con día/búsqueda · `_listaFiltradaCartera` · `HoyContrato.armarEn`, `CarteraContrato` | `espejo-hoy.mjs`, `espejo-cartera-contrato.mjs` |
| Búsqueda de Cartera (v428: por palabras, sin acentos y por teléfono) | `_BUSQUEDA_POR_PALABRAS`, `_normalBusquedaCartera`, `_telefonoDeBusquedaCartera`, `_coincideBusquedaCartera` (index.html) · `CarteraContrato.BUSQUEDA_POR_PALABRAS`, `normalBusqueda`, `telefonoDeBusqueda`, `coincideBusqueda`. **Los dos interruptores valen igual** | `sin-webview.mjs` (CI: los dos interruptores), `espejo-cartera-contrato.mjs`, `CarteraContratoTest.kt` |
| «Todos los clientes · A–Z» (orden, renglón, título, conteo, lista vacía) | `CarteraTodos.kt` · su transcripción en `espejo-cartera-todos.mjs` (no tiene gemelo en index.html: sin WebView solo lo pinta Kotlin) | `espejo-cartera-todos.mjs`, `CarteraTodosTest.kt` |
| Listas de Clientes en Gala (grupos, letras, «Por completar», semana de mensajes, textos; v469: los filtros por contacto, quién es para volver a escribir y quién paga hoy, los números de la fila, `Filtro`, `Criterios`, `cuentaFiltros`, `notaVolver`; v500: `Filtro.CIFRAS_NUEVAS`, por zona) | `ClientesGala.kt` (sin gemelo en JS; ordena con `CarteraTodos.ordenar`; la clave del historial es `MensajeCrudo.claveHistorial` y el avance del Centro, `CentroEnvio.PREFIJO_AVANCE`) | `ClientesGalaTest.kt` |
| «Sin deuda» hasta su próximo día de pago (el turquesa lo pinta `GalaSinDeuda`) | `SinDeuda.kt` | `SinDeudaTest.kt` |
| La ficha para consultar: lo del banco con su fecha (v487: y el último abono, `fechaUltAbono` con `importeUltAbono`: «Último abono: $500, el mié 15 oct (hace 7 días)», `FichaConsulta.ultimoAbono`; v506: de qué fecha son los días de atraso si son de antes que las cifras, `FichaConsulta.fechaDias`), lo que sabes, referencias, último mensaje, compartir | `FichaConsulta.kt` (la pinta `FichaConsultaVista` en nativesheet) | `FichaConsultaTest.kt` |
| Intentos de contacto (30 días) y la regla de los 3 días; Hoy por contacto | `Contacto.kt`, `HoyContacto.kt` (sin gemelo en JS; los intentos los guarda `GalaEstado` en el teléfono) | `ContactoTest.kt`, `HoyContactoTest.kt` |
| Abrir la sesión nativa desde el aviso de Hoy (v463: qué falta, por qué falló, los textos de la ventana) | `SesionDesdeHoy.kt` (sin gemelo en JS; la ventana es `SesionDialogo` en hoy) | `SesionDesdeHoyTest.kt` |
| Los intentos de contacto compartidos en Firebase (v465: la clave y el valor, leer el nodo, unir sin repetir, qué subir y qué borrar); las marcas de hoy desde los intentos (`MarcasHoy.deIntentos`); el último escrito sin texto en la ficha (`FichaConsulta.ultimoSinTexto`; v498: si fue con el botón verde, `notaSinTexto` lo dice); v499: la edad de las cifras del banco (`FichaConsulta.edadCifras`, `fechaConEdad`, `avisoCifras`) y lo del banco en el renglón de Clientes (`FichaConsulta.renglon`); v500: quién va en «Cifras nuevas» y su nota (`FichaConsulta.cifrasNuevas`, `notaCifrasNuevas`) | `ContactoCompartido.kt` (sin gemelo en JS: JS no lee el nodo) | `ContactoCompartidoTest.kt`, `MarcasHoyTest.kt`, `FichaConsultaTest.kt` |
| El mapa de la ruta del banco (v470: quién lo ve, qué punto vale, el de la casa —el único desde la v471—, «Cómo llegar», los textos) y «Dónde pararme» (el área desde donde más clientes quedan a 150 m o menos de su casa, calculada con 135 m; desde la v486, con `RADIO_150_M` = 149.5 m y «orilla» para los de más de 135 m del centro; la distancia es la del banco; v488: el lugar que toca el gestor va primero tal cual, `PuntosDeGestion.elegir`, y qué lugar se tocó, `MapaRuta.lugarTocado`) | `MapaRuta.kt`, `PuntosDeGestion.kt` (sin gemelo en JS; lo pinta `HoyRutaMapa` en hoy) | `MapaRutaTest.kt`, `PuntosDeGestionTest.kt` |
| «Dónde pararme» por cercanía (v482: el plan del día —las mismas áreas, el primero el más cercano al gestor, cada siguiente el más cercano al anterior, el actual que se queda y los dejados al final—, «LUGAR 1 DE 8», «Listo / Se queda» y el botón según cuántos se marcan) | `PuntosDeGestion.plan` y los textos en `MapaRuta` (lo pinta `HoyRutaMapa`; los dejados del día, `GalaEstado.dejadosRuta`) | `PuntosDeGestionTest.kt`, `MapaRutaTest.kt` |
| Los gestionados ya no salen en el mapa de la ruta (v484: ni en las paradas, ni en «Dónde pararme», ni en «Desde aquí»; abajo, «8 gestionados · 2 sin ubicación»; con todas gestionadas, el aviso en medio del mapa; siguen en la lista) | `MapaRuta.enMapa`, `noSalen`, `leerNoSalen` y `todasGestionadas` (lo pinta `HoyRutaMapa`) | `MapaRutaTest.kt` |
| «Ya lo gestioné» de uno en uno (v485: en la tarjeta de la parada, abajo y a todo lo ancho; el aviso «Parada 7 · gestionado» con «Deshacer», que la regresa con su tarjeta) | `MapaRuta.YA_LO_GESTIONE`, `leerYaLoGestione` y `avisoUno` (lo pinta `HoyRutaMapa.yaLoGestione`; los gestionados del día, `GalaEstado.gestionadosRuta`) | `MapaRutaTest.kt` |
| «Cerca de mí» (v473: quién entra —sin liquidados, cobrados hoy, «Sin deuda» ni no contactables—, la distancia del banco, el orden por cercanía, 1 km y tope de 30, el más cercano si no hay nadie, la cifra, el letrero y el tono de cada cliente, los textos) | `Cercanos.kt` (sin gemelo en JS; lo pinta `HoyRutaMapa` en hoy, modo «cerca») | `CercanosTest.kt` |
| «Desde aquí» (v475: las paradas pendientes a 150 m o menos del gestor, la más cercana primero, la más cercana de fuera, la orilla —más de 135 m, el margen del GPS (hasta la v485, también la cuenta de «Dónde pararme»)—, el aviso de la ubicación imprecisa —más de ±30 m— y los textos) | `DesdeAqui.kt` (sin gemelo en JS; lo pinta `HoyRutaMapa` en hoy, modo `AQUI`; quién es pendiente lo arma `HoyRutaMapa.pendientesConPunto`, el mismo de «Dónde pararme») | `DesdeAquiTest.kt` |
| «Mandar a la PAX» (v489: qué se escribe —solo los números del número de cliente y Enter—, las teclas y sus reportes de teclado, el descriptor, los tiempos y los textos del botón, el panel y los avisos; v492: cuánto se queda conectado sin mandar, `INACTIVIDAD_MS`; v493: el paso lento `PAUSA_TECLA_LENTA_MS`/`ANTES_DE_ESCRIBIR_LENTO_MS` y el borrado a los dos lados `reportesBorrarRobusto` con `SUPR`, para la Bluebird SP60; v494: `TOMAR_FOCO`, el 0 que regresa el foco al campo antes de borrar, `reportesMandarConFoco`; v495: 40 supr y 40 retrocesos, porque la Bluebird deja el cursor al principio; v496: `PAUSA_ANTES_DE_NUMEROS` y `PAUSA_PRIMER_NUMERO`, porque se perdía la tecla que seguía al primer número; v497: más rápido, 30 ms por tecla y 30 hacia cada lado al borrar, con las pausas largas iguales; v501: `pasosMandar`, cada reporte con su espera —latidos en las pausas, `PAUSA_NUMERO_MS` en los números, `LATIDOS_DESPERTAR` al empezar y `LATIDOS_AL_FINAL` tras el Enter—, `pasosParejos`, `duracionMs`, `teclaEn`/`teclasEn`; v502: `pasosMandarConTeclado`, `LATIDOS_TECLADO` después del primer número y `LATIDOS_ANTES_DE_ENTER`) | `TecladoPax.kt` (sin gemelo en JS; el Bluetooth es `TecladoBluetooth`, uno para toda la app en `TecladoPaxSesion`, y lo pinta `FichaPaxGala`, en nativesheet) | `TecladoPaxTest.kt` |
| «Mandar a la PAX» por el Bluebird (v508: el pedido y la respuesta en `lecturaPax`, si el lector lo sabe hacer, reconocer «Búsqueda de clientes» y elegir la caja «Nombre o C.U.», que el número quedó entero, que ya buscó, cuándo un pedido ya es de antes y los textos) | `PaxBluebird.kt` (sin gemelo en JS; lo escribe en el Bluebird `LectorBanco`, en lector, y lo pide `FichaPaxGala`, en nativesheet, con `LecturaPaxNube`) | `PaxBluebirdTest.kt` |
| Los clientes actualizados (v509: sus cifras son de su último día de pago o de después, hasta su próximo día de pago o 7 días sin él, con la fecha de «Del banco» y la misma regla que la hoja Mensaje; el contador sin liquidados y cada cliente una vez, y sus textos) | `Actualizado.kt` (sin gemelo en JS; lo pinta `CarteraGalaAdapter` con `GalaActualizado` y lo cuenta `CarteraGala`, en cartera; la fecha, `FichaConsulta.fechaCifras`; los días, `SinDeuda.hasta`, `hastaCorto` y `hastaLargo`) | `ActualizadoTest.kt` |
| Quién no tiene WhatsApp (v520: los números —los 10 últimos, del JID de WhatsApp con 521 o 52, del campo `telefono` con uno o dos—, leer la agenda —los contactos de WhatsApp, los del gestor y los de la app con su marca—, qué escribir —crear, cambiar el número, adoptar o borrar el repetido, sin duplicar un número que ya está en la agenda del gestor—, decidir —con WhatsApp, sin WhatsApp a los 15 minutos con su tanda revisada, pendiente; sin ningún contacto de WhatsApp, nadie; dos teléfonos—, quitar solo los marcados de la cartera, lo guardado y los textos de la fila de Ajustes) | `AgendaWhatsApp.kt` (sin gemelo en JS; lo lee y escribe en la agenda `AgendaContactos`, en gala; lo pintan `CarteraGalaAdapter` y `FichaHojaGala` con `GalaSinWhatsApp`; la fila, `AjustesNativos`) | `AgendaWhatsAppTest.kt` |
| La conversación guardada (v524: juntar lo leído con lo guardado como secuencia —dos «Ok» siguen siendo dos—, editados, borrados, fechas que se completan, 100 mensajes o 90 días, Firebase de ida y vuelta, los 20 para la IA, lo que va a «Negociar» y la tarjeta de la ficha) | `ConversacionGuardada.kt` (sin gemelo en JS; la IA la lee `conversacionDe` y `suRespuesta` en prompt-maestro.mjs) | `ConversacionGuardadaTest.kt` |
| El lector de WhatsApp (v523: quién escribió por el lado de la burbuja y las palomitas, la hora, el día por la etiqueta de WhatsApp, editados, borrados, audios y avisos, si el chat es del cliente, el chat esperado por 10 minutos y los textos de la ficha) | `ConversacionWhatsApp.kt` y `LectorWhatsAppEstado.kt` (sin gemelo en JS; lee `LectorWhatsApp`, en lector; lo arma `GalaWhatsApp`; lo pinta `FichaWhatsAppGala`, en nativesheet) | `ConversacionWhatsAppTest.kt` |
| «Leer de la PAX» (v503: qué pantalla de la app del banco es —la barra de pasos como firma—, cada etiqueta con su cifra por las cajas de pantalla o en orden, el plan de campaña sin la promoción, la clave de cada pantalla, juntar lo de la sesión de ese cliente con la hora del servidor, los textos de la ficha y el nombre del plan contra el del cliente; v505: la barra con 4 de 5 pasos o las etiquetas del banco sin ella, textos juntos, el latido y lo visto, y por qué no llega nada; v506: el aviso «no tiene planes de pago», qué se guarda en el cliente —`aGuardar`— y sus textos; v507: los días de atraso calculados —`diasCalculados`—, «Sin deuda» solo y `textoGuardado`) | `LecturaPax.kt` (sin gemelo en JS; el Bluebird es `LectorBanco` y el nodo `LecturaPaxNube`, en lector; lo pinta `FichaLecturaGala`, en nativesheet) | `LecturaPaxTest.kt` |
| «Generar resumen» (v504: el texto para el portapapeles —nombre, número de cliente, días de atraso, sugerido, requerido y campaña solo si la hay—, lo del Bluebird antes que lo del cliente, la campaña leída antes que la oferta de la PAX anotada, «sin dato» en lo que falta) | `ResumenCliente.kt` (sin gemelo en JS; lo copia `FichaLecturaGala`, en nativesheet) | `ResumenClienteTest.kt` |
| «Escribirle mañana» (v479: el día —antes de las 5 de la mañana, ese mismo día—, leer la marca, dónde va cada uno —hoy, de antes, mañana o ya escrito: un escrito o WhatsApp después de apartarlo—, las cuentas, la etiqueta «DE AYER», «Descansa hasta…» y los textos de la ficha, Hoy, «Para atender» y la lista) | `EscribirManana.kt` (sin gemelo en JS; lo pintan `FichaConsultaVista`, `HoyPantallaGala` y `CarteraGala`; quién deja el filtro y los pies, `ClientesGala`; el renglón de Hoy, `HoyContacto`) | `EscribirMananaTest.kt`, `ClientesGalaTest.kt`, `HoyContactoTest.kt` |
| Las zonas en el mapa (v474: quién entra —con zona y con punto—, la celda de cada cliente —350 m recortados por la mediatriz con cada vecino— y qué lados son raya, las zonas con su etiqueta, en la ciudad o lejos —a más de 10 km de la mediana—, el recuadro de la ciudad, la zona de un punto tocado, dónde va cada etiqueta sin encimarse, el rótulo de las fichas) | `ZonasPrecisas.kt` (geometría, CLAUDE.md §1 excepción 2; sin gemelo en JS; lo pintan `ZonasDibujo` y `ZonasMapaGala` en cartera) | `ZonasPrecisasTest.kt` |
| Marcas de hoy en Clientes (vista, escrito, WhatsApp con su hora; «Donde ibas» y el siguiente, desde la v469 con su filtro de la fila; las pestañas); v454: también en Hoy, y «Toca seguimiento» en «Escritos hoy» (la línea la pinta `GalaMarca`); v498: el botón verde de WhatsApp anota Escrito con `Contacto.DE_WHATSAPP` (`Gala.WHATSAPP_ES_ESCRITO`) y el globo con el día lo toma de los intentos (`ClientesGala.semanaDeWhatsApp`) | `MarcasHoy.kt` (sin gemelo en JS; lo guarda `GalaEstado` en el teléfono) | `MarcasHoyTest.kt` |
| El Centro de envío de uno en uno (el turno arriba, el relevo fijo, «Faltan N») | `CentroUno.kt` (reacomoda el esquema de `CentroEnvio`; sin gemelo en JS) | `CentroUnoTest.kt` |
| El guion de la intro «La ronda» (los tiempos de cada parte) | `IntroRonda.kt` (sin gemelo en JS; lo dibuja `RondaAnimador`) | `IntroRondaTest.kt` |
| La oferta de PAX con solo el monto (la frase, leer el monto de vuelta, recordarla 7 días) | `OfertaRapida.kt` (sin gemelo en JS; lo guarda `GalaEstado`) | `OfertaRapidaTest.kt` |
| Hoy en Gala (la cifra del día, la tarjeta, zonas de hoy y su orden, pestañas de la zona, paradas, saludo, textos) | `HoyGala.kt` (sin gemelo en JS: lee el contrato de `HoyContrato` y la lista de `RutaBanco`; número y nombre por `clienteId` en la cartera nativa) | `HoyGalaTest.kt` |
| La ficha en Gala (chips, datos, cifras del convenio, pagos a la vista, teléfono en grupos, días de la semana, textos) | `FichaGala.kt` (sin gemelo en JS: lee el Bundle de siempre, el de `FichaContrato`) | `FichaGalaTest.kt` |
| Mensajes y Herramientas en Gala (horario de contacto, avance del Centro de envío y el que sigue, cifras del gestor, textos) | `MenusGala.kt` (sin gemelo en JS: las filas siguen saliendo de `AjustesContrato`; el avance es el `smsProgreso_<hoy>` de `CentroEnvio`) | `MenusGalaTest.kt` |
| Los paneles en Gala (rótulo de la cabecera y el título partido en recto y cursiva) | `PanelesGala.kt` (sin gemelo en JS: el rótulo sale de las secciones de `AjustesContrato`; los campos, del esquema de siempre) | `PanelesGalaTest.kt` |
| Cobro rápido | `cobroRapido` · `CobroRapido.kt` | `espejo-cobro-rapido.mjs`, `CobroRapidoTest.kt` |
| Ruta del banco | `_rutaListaAJson` · `RutaBanco.kt` | `espejo-ruta-banco.mjs` (CI), `RutaBancoTest.kt` |
| Login (sondeo, desempate, fijar gestor, textos) | `_entrarSinSelector`, `_fijarGestor`, `recuperarContrasena`, `_ajPasswordCambiar` · `LoginReglas.kt` | `espejo-login.mjs`, `LoginReglasTest.kt`, `sondeo-de-gestor.mjs` |
| Alta y edición de cliente | `guardarCliente` 🔒, `guardarEdicion`, duplicados, resumen, fotos · `FormularioCliente.kt`, `UbicacionReglas.kt` | `espejo-formularios.mjs`, `FormularioClienteTest.kt` |
| Lectura de la foto del alta | `_analizarImagenAlta` · `EscaneoAlta.kt` (el prompt, uno solo, en `ia-nucleo-escaneo.js`) | `espejo-escaneo-alta.mjs` (CI), `EscaneoAltaTest.kt` |
| Hoja Mensaje (esquema, reglas, validación, plantillas, crudo) | sección «MENSAJE NATIVA» y generadores · `MensajeHoja.kt`, `MensajeCrudo.kt` | `espejo-mensaje.mjs` (CI), `MensajeHojaTest.kt`, `memoria-escrita.mjs` (CI); v431: `plantilla-sin-cero.mjs` (CI) y `PlantillaSinCeroTest.kt` (una plantilla sin cuota lleva la cantidad escrita o avisa, nunca «$0») |
| Ajustes, Centro de envío y agrupar zonas | «AJUSTES NATIVA», `centro-envio.js`, `agrupar-zonas.js` · `AjustesContrato.kt`, `CentroEnvio.kt`, `AgruparZonas.kt` | `espejo-ajustes.mjs`, sus tres `*Test.kt` |
| Claves de localStorage que lee Kotlin | `www/prefs-nativas.js` · `PrefsNativas.EXACTAS/PREFIJOS` | — (cambiarlas juntas) |
| Qué oyentes de JS tienen dueño nativo | `addListener` de `www/` · la tabla de `sin-webview.mjs` | `sin-webview.mjs` (CI) |
| Formato de dinero | `fmt()` · `CarteraFormato.kt` | — |
| Módulos que usa `armar-prompt` | imports · `included_files` de `netlify.toml` | nadie: se revisa a mano |
| Versión | `BUILD_IA` (`ia-mensajes.js`) · `CACHE` (`sw.js`) | — |

---

## 9. Interruptores de emergencia

| Constante | Archivo | Hoy |
|---|---|---|
| `USAR_SELECTOR_DE_GESTOR` | `index.html` | `false` (login sin selector) |
| `MOSTRAR_FOTO_OFERTA` | `index.html` | `true` |
| `FIRMA_EN_CHAT` · `CIFRA_EN_CHAT` · `DIALOGO_ACTIVO` | `ia-nucleo.js` | `false` · `true` · `true` |
| `USAR_CAMERAX` | `NuevoClienteSheet.kt` | `true` |
| `MODO_PANAL`, `MODO_PANAL_ZONAS`, `MODO_TABLERO`, `MODO_LISTA_RUTA_MIC` | `HoyAdapter.kt` | `true` |
| `ABRIR_DIRECTO` · `REPINTAR_NATIVO` | `HoyDirecto.kt` | `true` · `true` |
| `CARTERA_DIRECTO` · `REPINTAR_NATIVO` | `CarteraDirecto.kt` | `true` · `true` |
| `FICHA_DIRECTA` | `FichaDirecta.kt` | `true` |
| `ESCRIBIR_NATIVO` | `Escrituras.kt` y `index.html` | `true` |
| `ACTIVO` (avisos nativos) | `AvisosNativos.kt` | `true` |
| `MENSAJE_FINAL_SERVIDOR` | `ia-mensajes.js` | `true` |
| `PROMPT_V3` | `netlify/functions/armar-prompt.mjs` | `true` (en `false`, todo vuelve al prompt de siempre) |
| `AMPLIADO` · `EN_LIBRE` | `netlify/lib/prompt-gestor.mjs` | `true` · `true` (v424: en `false`, el alcance de la v423 · el número libre con su prompt de siempre) |
| `NOTA_MANDA` | `netlify/lib/prompt-gestor.mjs` | `true` (v429: en `false`, «Detalles a saber» vuelve al final y opcional, y el día de la nota no cambia el «hoy») |
| `LECTORES_NOTA` | `netlify/lib/prompt-gestor.mjs` | `true` (v431: en `false`, la nota entra entera como en la v429, sin lectores; el prompt queda idéntico al de la v429) |
| `BANCO_ANGEL` | `netlify/lib/banco-angel.mjs` | `true` (v432: en `false`, la v431 idéntica: todo mensaje vuelve al prompt del gestor y al modelo. `CONVAU_BANCO=apagado` lo apaga solo para las herramientas) |
| `RECADOS_BANCO` | `netlify/lib/recados-banco.mjs` | `true` (v457: en `false`, la v456 idéntica: el recado vuelve al modelo con el nombre de la referencia tal cual, sin los frenos nuevos. `CONVAU_RECADOS=apagado` lo apaga, también en Netlify) |
| `IA_CON_EJEMPLOS` | `netlify/lib/ejemplos-angel.mjs` | `true` (v460: en `false`, la v459 idéntica: bancos primero. `CONVAU_EJEMPLOS=apagado` lo apaga, también en Netlify) |
| `TONO_POR_PRESION` | `netlify/lib/prompt-gestor.mjs` | `true` (v461: en `false`, la v460 idéntica: el tono de sus ejemplos con cualquier chip. `CONVAU_TONO=apagado` lo apaga, también en Netlify) |
| `REPARAR_ANGEL` | `netlify/lib/prompt-gestor.mjs` | `true` (v464: en `false`, la v461 idéntica: con el banco de respaldo, lo que no pasa la revisión tras las vueltas sale como su ejemplo del banco. `CONVAU_REPARAR=apagado` lo apaga, también en Netlify) |
| `DIA_DE_PAGO_ANGEL` | `netlify/lib/prompt-gestor.mjs` | `true` (v464: en `false`, la v461 idéntica: el mensaje no dice su día de pago. `CONVAU_DIAPAGO=apagado` lo apaga, también en Netlify) |
| `PIDE_REQUERIDO` | `netlify/lib/prompt-gestor.mjs` | `true` (v466: en `false`, la v465 idéntica: sus 60 de siempre, «ando por su zona», el parcial. `CONVAU_REQUERIDO=apagado` lo apaga, también en Netlify) |
| `NO_CONTESTA_DE_LA_NOTA` | `netlify/lib/prompt-gestor.mjs` | `true` (v467: en `false`, la v466 idéntica: dos mensajes del gestor seguidos en la memoria de ese número ya son «no contesta». `CONVAU_NOCONTESTA=apagado` lo apaga, también en Netlify) |
| `CIERRE_V477` | `netlify/lib/prompt-gestor.mjs` | `true` (v477: en `false`, la v467 idéntica: lo que pide lleva la visita («…y paso a su domicilio a recibirlo»), sin oferta al final y con «Que tenga un excelente día». `CONVAU_CIERRE=apagado` lo apaga, también en Netlify. Va sobre la v466: con `PIDE_REQUERIDO` apagado también se apaga, y apagar la v466 sigue siendo la v465) |
| `CAMPANA_V478` | `netlify/lib/prompt-gestor.mjs` | `true` (v478: en `false`, la v477 idéntica: lo autorizado del PAX en una oración, también con campaña. `CONVAU_CAMPANA=apagado` lo apaga, también en Netlify. Va sobre la v477: con `CIERRE_V477` apagado también se apaga) |
| `CAMPANA_V481` | `netlify/lib/prompt-gestor.mjs` | `true` (v481: en `false`, la v478 idéntica: la campaña después del comprobante. `CONVAU_CAMPANA481=apagado` lo apaga, también en Netlify. Va sobre la v478) |
| `SIN_COMO_ESTA_V481` | `netlify/lib/prompt-gestor.mjs` | `true` (v481: en `false`, Suave vuelve a pedir «cómo está» y la entrada «¿Cómo está?» regresa. `CONVAU_COMOESTA=apagado` lo apaga; también con `CONVAU_REQUERIDO`, `CONVAU_CIERRE` o `CONVAU_CAMPANA` apagados) |
| `PROMPT_MAESTRO` | `netlify/lib/prompt-maestro.mjs` | `true` (v510: en `false`, la v509 idéntica: el cobro al deudor con los ejemplos de Angel y sus reglas de la v466 a la v483. `CONVAU_MAESTRO=apagado` lo apaga, también en Netlify) |
| `USAR_OPENAI` | `netlify/lib/openai.mjs` | `true` (v511: en `false`, la v510 idéntica aunque las variables estén puestas. Sin `CONVAU_MODELO=openai`, `OPENAI_API_KEY` o `CONVAU_OPENAI_MODELO` en Netlify, también Gemini) |
| `MENSAJE_CRUDO_SERVIDOR` · `MEMORIA_NATIVA` | `ia-mensajes.js` | `true` · `true` |
| `FOTOS_Y_PENDIENTES_DIRECTOS` · `ACCIONES_NATIVAS` | `FichaCompleta.kt` · `AccionesFicha.kt` | `true` |
| `DIRECTO` · `ACCIONES_NATIVAS` | `PendientesDirectos.kt` | `true` |
| `ACTIVO` | `EspejoPendientes.kt`, `AvisosCompromisos.kt` | `true` |
| `NAVEGAR_DIRECTO` · `COBRO_NATIVO` | `HoyNavegacion.kt` · `CobroNativo.kt` | `true` |
| `FILTROS_DIRECTOS` | `CarteraNavegacion.kt` | `true` |
| `LISTA_TODOS` · `ABRIR_LISTA_AL_ESCRIBIR` | `CarteraSheet.kt` | `true` · `true` (v428: false = sin el renglón ni la lista A–Z · escribir en el mapa solo enciende colonias, como en la v427). Solo cuentan con `Gala.CLIENTES` en false |
| `BARRA` · `CLIENTES` · `HOY` · `FICHA` · `MENUS` · `PANELES` · `MENSAJE` · `FORMULARIO` · `ACCESO` · `PENDIENTES` · `SOL` · `MENSAJE_EN_TEXTO` · `WHATSAPP_EN_RENGLON` · `WHATSAPP_EN_HOY` · `ELEGIR_WHATSAPP` · `MARCAS_HOY` · `MENSAJE_CORTO` · `CENTRO_UNO` · `INTRO_RONDA` · `MENSAJE_RAPIDO` · `MENSAJE_PASOS` · `MARCAS_EN_HOY` · `TOCA_SEGUIMIENTO` · `HOY_CONTACTO` · `FICHA_CONSULTA` · `SABES` · `SIN_DEUDA` · `HOY_EN_FONDO` · `ZONA_EN_PARTES` · `SESION_DESDE_HOY` · `INTENTOS_COMPARTIDOS` · `FILTROS_CONTACTO` · `MAPA_RUTA` · `DONDE_PARARME` · `CERCA_DE_MI` · `ZONAS_EN_MAPA` · `DESDE_AQUI` · `ESCRIBIR_MANANA` · `PLAN_PARARME` · `OCULTAR_GESTIONADOS` · `GESTIONAR_UNO` · `PARARME_150` · `ULTIMO_ABONO` · `ELEGIR_LUGAR` · `MANDAR_PAX` · `PAX_CONECTADA` · `PAX_LENTO` · `PAX_FOCO` · `WHATSAPP_ES_ESCRITO` · `CIFRAS_EN_RENGLON` · `CIFRAS_NUEVAS` · `PAX_PAUSADO` · `PAX_ESPERA_TECLADO` · `LECTOR_BANCO` · `RESUMEN_FICHA` · `GUARDAR_LECTURA` · `DIAS_CALCULADOS` · `SIN_DEUDA_SOLO` · `PAX_POR_BLUEBIRD` · `ACTUALIZADOS` · `OFERTA_DE_LECTURA` · `AGENDA_WHATSAPP` | `gala/…/Gala.kt` | `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` · `true` (v433: false = la barra de abajo de la v432 · la Cartera de la v432 entera; v434: false = el tablero de panal de la v432; v435: false = la ficha de tres pestañas; v436: false = las listas de Mensajes y Ajustes de la v432, y la pestaña vuelve a llamarse «Ajustes»; v437: false = los paneles de la v432 con `AjustesCampos`; v438: false = la hoja Mensaje de la v432 con `MensajeCampos`; v439: false = el formulario de alta y edición de la v432; v440: false = el login de la v432 · la paleta de la v432 en los pendientes; v441: false = el Modo Sol no enciende el modo noche y Gala se queda oscura; v442: false = los siete puntos de la semana en los renglones de Clientes · el renglón sin el botón de WhatsApp; v443: false = la zona de Hoy con el botón de llamar y la ruta sin botón; v444: false = WhatsApp se abre con wa.me sin preguntar con cuál app; v445: false = Clientes sin «Donde ibas», sin marcas de hoy ni pestañas; v446: false = la hoja Mensaje de la v438, todo en el desliz; v447: false = el Centro de envío de la v437; v448: false = la intro «Victoria Centro»; el ícono de antes está en `resources/android-icons-v447/`; v450: false = la hoja corta de la v446 también para Cobrar; v453: false = la hoja rápida de la v450, sin pasos; v454: false = Hoy sin las marcas de hoy · «Escritos hoy» con la marca sola; v455: false = Hoy por cobro de la v454; v456: false = la ficha de la v455 · «Detalles a saber» se olvida al cerrar la app; v458: false = sin el botón «Sin deuda» ni el turquesa; v462: false = Hoy por contacto en el hilo de la pantalla · cada zona con todos sus renglones de una vez; v463: false = el aviso sin sesión nativa de la v462, sin el botón; v465: false = cada teléfono con sus intentos, sin leer ni escribir `intentosContacto`; v469: false = los filtros de la v467: «Estado», «Mensajes · 7 días», la ✕, las pestañas y el «Para atender» de antes; v470: false = la ruta de la v469, sin «Lista · `true` · `true` · `true` · `true` | Mapa» · el mapa sin «Dónde pararme»; v473: false = Hoy sin el atajo «Cerca»; v474: false = el mosaico de zonas de la v473 para todos; v475: false = el mapa de la ruta sin «Desde aquí»; v479: false = sin «Escribirle mañana»: ni el botón de la ficha, ni el renglón de Hoy, ni la tarjeta de «Para atender», ni el filtro; las marcas se quedan en Firebase sin efecto; v482: false = «Dónde pararme» de la v472, un área a la vez y «Ya los gestioné» marca a todos; v484: false = los gestionados tenues en «Dónde pararme» y «Desde aquí», y con su color en las paradas, como en la v482; v485: false = la tarjeta de la parada de la v484, sin «Ya lo gestioné»; v486: false = «Dónde pararme» con 135 m, sin «orilla»; v487: false = «Del banco» en la ficha sin el último abono; v488: false = tocar los demás lugares de «Dónde pararme» no hace nada; v489: false = la ficha de la v488, sin «Mandar a la PAX»; v492: false = «Mandar a la PAX» se desconecta después de cada envío, como en la v491; v493: false = el ritmo y el borrado de la v492, sin el paso lento ni el borrado a los dos lados para la PAX nueva; v494: false = el borrado de la v493, sin traer antes el foco al campo con un 0; v498: false = el botón verde de WhatsApp deja la marca gris «WhatsApp» de la v452, que no cuenta como escrito; v499: false = el renglón de Clientes de 64 dp de la v498 (la marca junto al número) y la fecha de «Del banco» sin su edad; v500: false = la fila de filtros de la v499, sin «Cifras nuevas»; v501: false = el ritmo de «Mandar a la PAX» de la v497, todos los reportes a 30 ms y las pausas con reportes vacíos a ese paso; v502: false = el envío de «Mandar a la PAX» de la v501, sin esperar al teclado de la PAX después del primer número ni antes del Enter; v503: false = el lector del Bluebird no hace nada aunque esté prendido en Accesibilidad y la ficha queda sin «Leer de la PAX», como en la v502; v504: false = la ficha sin «Generar resumen», como en la v503; v506: false = lo que lee el Bluebird solo se ve, como en la v505; v507: `DIAS_CALCULADOS` false = los días de antes con su fecha, como en la v506, y `SIN_DEUDA_SOLO` false = «Sin deuda» solo a mano; v508: false = «Mandar a la PAX» solo con el teclado Bluetooth, como en la v507; v509: false = Clientes sin el oro de los actualizados ni el contador, y «Sin deuda» con su contorno, como en la v508; v514: false = la caja de oferta de la hoja Mensaje solo se llena a mano, como en la v513; v520: false = la app nunca toca la agenda ni pide el permiso de contactos, y no sale ninguna marca «SIN WHATSAPP», como en la v519) |
| `BUSQUEDA_POR_PALABRAS` | `CarteraContrato.kt` y `_BUSQUEDA_POR_PALABRAS` en `index.html` | `true` (v428; false = la búsqueda de la v421 a la v427. Se apagan los dos juntos) |
| `HASTA_QUITARLO` | `EscribirManana.kt` | `true` (v480: los apartados salen de una vez y se quedan hasta quitarlos, aunque ya les haya escrito; false = la v479: salen el día que les toca, se van al escribirles y los de antes llevan «DE AYER») |
| `ACTIVO` de cada espejo | `EspejoCartera.kt`, `EspejoFicha.kt`, `Escrituras.kt`, `AvisosContrato.kt` | `true` |
| `ACTIVO` | `EspejoHoy.kt` | `true` |
| `CERRAR_AL_VENCER` | `ShellNav.kt` | `false` |
| `SIN_WEBVIEW` | `ArranqueNativo.kt` | `true` (con el WebView apagado, apagar el interruptor de otra pieza exige apagar este) |
| `REABRIR_AL_VOLVER` | `ArranqueNativo.kt` | `true` (false = v424: volver por el ícono o un aviso cierra la app) |
| `ATRAS_COMO_PESTANAS` | `ShellNav.kt` | `true` (false = v425: sin WebView, atrás en Cartera, Mensajes o Ajustes cierra la app y en Hoy sale sin preguntar) |
| `PURO` | `LoginNativo.kt` | `true` |
| `ACTIVO` | `FormularioNativo.kt`, `EscaneoAltaNativo.kt` | `true` |
| `ACTIVO` | `AjustesNativos.kt`, `CentroEnvioNativo.kt` | `true` |
| `DESDE_KOTLIN` | `MensajeNativo.kt` | `true` |
| `PENDIENTES_NATIVOS` | `AccionesFicha.kt` | `true` |

---

## 10. Herramientas (`herramientas/`)

Se corren desde la raíz del repo. La mayoría: `node herramientas/X.mjs .`
o `python3 herramientas/X.py`. Algunas van sin argumento; mira cómo las
llama `build-apk.yml`.

**`compilar-local.py`** corre aquí los pasos de `build-apk.yml` (pruebas
JUnit, validaciones, compilación y verificación del APK) sin subir nada.
Necesita Java 17 y el SDK de Android: `bash herramientas/preparar-android.sh`
los instala si faltan (unos 2 minutos). La compilación tarda unos 3–4
minutos con la caché de Gradle llena.

**`fotos-paparazzi.py`** toma una foto de cada pantalla nativa con
Paparazzi (Hoy en Gala —tablero, zona, cobrados, ruta del banco, día vacío—, la ficha en Gala —arriba, convenio, semana y nota, el final, ruta, número copiado—, Clientes en Gala —inicio, listas, zona, vacía—, Mensajes y Herramientas en Gala —con avance del Centro de envío y sin él—, los paneles en Gala —los siete, el Centro mandando, el filtro de zonas y la pregunta antes de borrar—, la hoja Mensaje en Gala —escribiendo, con aviso, generando y con el mensaje listo—, el alta y la edición en Gala —arriba y abajo—, ficha, nuevo/editar,
login, intro, pendientes, diálogos; normal y Modo Sol —desde la v441 también Herramientas, Mensajes y pendientes con el Sol—) sin teléfono ni
Firebase. Arma el proyecto con `compilar-local.py`, le agrega Paparazzi
solo a esa copia (Gradle 8.7) y corre las pruebas de
`herramientas/fotos-paparazzi/`: `Montaje.kt` llama al `onCreate` real de
cada Activity y `CarteraDePrueba.kt` alimenta los contratos de `nucleo/`
con una cartera inventada a escala real. Fuera del CI; unos 2 minutos.

**`icono-avance.py`** (v448) genera el ícono «El avance» en
`resources/android-icons/` (capas adaptables, silueta temática y los
compuestos de Android 7). Fuera del CI: los PNG van en el repo. El ícono de
antes quedó en `resources/android-icons-v447/`.

- **En el CI** (si fallan, no hay APK): las de Kotlin/XML
  (`balance-kotlin`, `override-en-clase`, `miembros-fuera`, `referencias-xml`,
  `ciclo-de-vida`, `vistas-de-textura`, `raiz-de-hoja`, `include-pisa-id`,
  `marco-que-crece`, `cierre-diferido`, `claves-prefs` (v490: toda clave que Kotlin lee o escribe en
  `PrefsNativas` está en sus listas; si no, se pierde callada)), `gestores-de-acuerdo`,
  `sondeo-de-gestor`, `oyentes-de-hoja`, las del generador (`ejemplos-vs-ley`,
  `barrido-de-chips`, `coherencia-chips`, `presupuesto-del-mensaje`, `dialogo`,
  `identidad-varia`, `memoria-entre-clientes`, `cifra-del-mensaje`), `espejo-agrupar-zonas`,
  `claves-de-campo`, `espejo-tono-cortes`, `armar-final` (con
  `--sin-historia`), `entrada-cruda` (v418), `memoria-escrita` y
  `espejo-mensaje` (v419), `plantilla-sin-cero` (v431), `sin-webview`, `espejo-ruta-banco` y
  `espejo-escaneo-alta` (v419), `lexico-gestor` (v422), `prompt-gestor-prueba` (v423,
  ampliada en la v424; desde la v432 corre con el banco apagado por dentro), `nota-del-gestor` (v431, con `--sin-historia`),
  `banco-angel` (v432, con `--sin-historia`), `recados-banco` (v457, con `--sin-historia`), `ejemplos-angel` (v460, con `--sin-historia`), `tono-presion` (v461, con `--sin-historia`), `cobro-v464` (v464, con `--sin-historia`), `requerido-v466` (v466, con `--sin-historia`), `no-contesta-v467` (v467, con `--sin-historia`), `cierre-v477` (v477, con `--sin-historia`),
  `neg-libre-servidor` y `memoria-nativa`, y las pruebas JUnit.
- **Fuera del CI**: los espejos (`espejo-hoy`, `espejo-cartera`,
  `espejo-cartera-contrato`, `espejo-cartera-todos` (v428), `espejo-ficha`, `espejo-escrituras`,
  `espejo-avisos`, `espejo-voronoi`, `espejo-cierre-diferido`, y de la v418
  `espejo-ficha-acciones`, `espejo-pendientes`, `espejo-cobro-rapido`,
  de la v419 `espejo-login`,
  `espejo-formularios`, `espejo-ajustes`),
  `gestor-real` (v424: el prompt del gestor con el modelo real, en todos los chips),
  `final-en-el-telefono` (compara contra la última versión de `www/` sin
  `MENSAJE_FINAL_SERVIDOR`: tras fusionar ramas en paralelo esa referencia
  ya no es justa), `ficha-fechas`,
  `entrada-cruda` y `neg-libre-servidor` **con historia** (con `.` y sin
  `--sin-historia`: comparan contra el teléfono de la v417, `5da6a4f`;
  desde la v421 difieren a propósito — la hoja toma el monto y la
  referencia tecleados del almacén y no de las cajas viejas del DOM, «Saber
  qué pasó» calla los días, «señora» y las palancas una sola vez. En el CI
  corren con `--sin-historia` y dan verde),
  `viaje-navegacion`, `reloj-armar-prompt`, `hoja-mensaje-bandera`,
  `importar-www`, `pasos-del-ci`, `sol-gala` (v441: cada color Gala con su versión
  Sol, ninguno suelto en el código; con `--prueba`) y las de calidad del texto.

**Estado en la v418** (corrida completa): todo en verde salvo tres fallos
conocidos. `matriz-prompts` (50–61 según el sorteo, siempre en negociación) y
`variedad-real` (3) siguen como en la v406; `frases-dictadas` da **9** (en
la v406 eran 5).

**Desde la v428** `espejo-cartera-contrato` da **4 fallos conocidos**:
`fechaJs("0007-13-01")` en las 4 zonas horarias. Y cuenta aparte, en verde,
otra diferencia de antes (`k_conocidaV427`): el total o el orden de zonas
(«0»/«10») con ecos de No contactables, en ~1 de 1,500 carteras. Las dos ya
estaban en la v427; las escondía el azar de ciclo corto que la v428 arregló en
los dos espejos de Cartera. Los otros 9 espejos siguen con ese azar (ver
`CAMBIOS-v428.md`, Pendiente). No confundirlos con regresiones.

---

## 11. Restos históricos (no confundir con código vivo)

- Muchos comentarios de Kotlin citan `RutaSheetPlugin` como modelo del patrón de pantalla; esa pantalla ya no existe (v187) y su puente JS se borró en la v416.
- El calendario HTML (`renderCalendar`, `view-calendario`) y las demás vistas HTML (`renderDash`, `renderClientes`, `renderHoy`) solo se ven en el navegador, que ya nadie usa. `renderHoy` no se puede borrar entera: el panel de Avisos la llama para calcular las notificaciones.
- El nodo `importRecibo` y el nodo `rutas` de Firebase guardan datos viejos que nada lee.
- `README.md` menciona `jade-toffee-d2238c.netlify.app` y el nombre Conv·AU: son de antes.
