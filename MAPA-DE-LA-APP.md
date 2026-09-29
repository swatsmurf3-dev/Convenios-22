# Mapa de la app · Convenios

> Para ubicarse rápido en el código. Complementa a `CLAUDE.md` (las
> reglas); esto dice **dónde está cada cosa y cómo se conecta**.
> Levantado sobre la v414 y actualizado en la v415. Los números de línea son aproximados: busca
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
  Firebase RTDB (un proyecto         Netlify (netlify/): arma prompts, llama a
  por gestor)                        Gemini con la key, y manda avisos por WhatsApp
```

- El APK lleva `www/` dentro (`webDir: "www"`, sin `server.url`). **Desplegar
  Netlify no actualiza el teléfono**: solo la web y las funciones.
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
| 6 | `showView` / `navegarA` (~4211, ~7607) | Navegación. Kotlin emite `navegar` y JS decide qué pantalla abrir |

Cambiar de gestor recarga el WebView, pero **primero cierra toda pantalla
nativa** (`_cerrarTodoLoNativo`): el proceso Android sigue vivo.

---

## 3. Datos en Firebase (por proyecto de gestor)

| Nodo | Qué guarda | Quién lo usa |
|---|---|---|
| `clientes/{key}` | El cliente (campos abajo) | Toda la app; servidor lo lee para el aviso |
| `zonas/{key}` | Nombres de zona | Selectores, Ajustes → Zonas |
| `plantillasMensajes` (+ `/personalizadas`) | Plantillas de WhatsApp | Ajustes, modal de WhatsApp |
| `compromisos/{key}` | Promesas de pago y notas con fecha; `avisadoWa` lo escribe el servidor | `compromisos.js`, campana, Netlify |
| `fotosClientes/{id}` · `fotosMini/{id}` | Fotos aparte para no bajarlas con la cartera | `fotos-cliente.js` |
| `importRecibo` | Recibo de la última importación (el importador se retiró en v415) | Nadie |
| `rutas/{fecha}` | Rutas de días pasados (la pantalla de ruta se retiró en v187) | Solo lectura: Ajustes → Historial de rutas (ver §11) |

Reglas: `REGLAS-FIREBASE.txt` (todo exige `auth != null`).

**Campos del cliente**: `numCliente`, `nombre`, `telefono`/`telefonos`,
`tipo` (`''` convenio · `'ruta'`), `deudaTotal`, `pagoInicial`, `numeroPagos`,
`cuotaSemanal`, `diaPago`, `fechaInicio` (AAAA-MM-DD), `pagosRealizados`,
`historialPagos[]` (`fecha` en D/M/AAAA), `zona` (+ `zonaOriginal` al agrupar),
`domicilio`, `domLat`/`domLng`, `notas`, `calidadPagoManual`, `liquidadoManual`,
banderas de foto, y la capa del banco (MIC): `pagoRequerido`, `pagoSugerido`,
`diasAtraso`, `fechaUltAbono`, `importeUltAbono`, `fechaDato`.

El **estado** (`activo`/`vencido`/`liquidado`/`ruta`) no se guarda: lo
calculan `estadoCliente()` y `pagoIdx()` (~3566). Ver `CLAUDE.md` §10.

---

## 4. `www/index.html` por secciones

Unas 12 000 líneas en un solo `<script type="module">` (2511–12273) más
CSS (616–1455). Busca estos rótulos (`// ── NOMBRE ──`):

| Rótulo | Línea | Funciones clave |
|---|---|---|
| SELECCIÓN DE GESTOR · MARCA | 2528 | `GESTORES`, `_fijarGestor`, `cambiarDeGestor`, `_cerrarTodoLoNativo` |
| INTRO DE ARRANQUE | 2812 | `_cerrarIntro`, `_esperarRevelado` |
| HELPERS · CALIDAD DE PAGO | 3549 | `fmt`, `estadoCliente`, `pagoIdx`, `getList`, `getHist`, `calidadPago` |
| CACHÉ LOCAL DE LA CARTERA | 3657 | `_guardarCacheCartera`, `_leerCacheCartera` |
| AUTH STATE · LOGIN | 3736 | `onAuthStateChanged`, `doLogin`, `doLogout`, `_abrirLoginNativoAlArrancar` |
| VISTA HOY | 4305 | `renderHoy` 🔒, `cobroRapido`, `_agruparZona` |
| DASHBOARD · CLIENTES | 4679 · 5041 | `renderDash`, `renderClientes` 🔒, `cli2*` |
| MAPAS | 4794 | Leaflet: `abrirSelectorMapa`, `obtenerUbicacionActualDirecta` |
| Puentes a Firebase para módulos | 5590 | `_gemFirebasePush/Update`, `_gemRuta*` 🔒, `_fotoSet/_fotoGet/_fotoFicha` |
| GUARDAR · ELIMINAR · MODAL | 5955 | `guardarCliente` 🔒, `limpiarForm` 🔒, `actualizarCamposPago` 🔒, `openModal` (ficha) |
| Piloto nativo (ficha, nuevo, editar) | 6152 · 7179 | `_prepararListenersHojaNativa`, `abrirNuevoCliente`, `_fechaDeCalendario` |
| CALENDARIO · WHATSAPP MODAL | 6805 · 6995 | `renderCalendar`, `openWaModal` |
| Puente a los módulos IA | 7061 | expone a `window` lo que los `.js` de IA necesitan |
| AVISO · `alert` reemplazado | 7633 | `_aviso`, `window.alert`, `_confirmar`, telón (`subirTelon`) |
| HOY NATIVA (contrato) | ~7805 | `_hoyContratoNativo`, `_hoyZonasAJson`, `_hoyBoletoAJson`, `_abrirHoyNativaSiCorresponde` |
| AGENDA (fusionada en Hoy) | ~8360 | `_agendaContratoNativo` |
| MENSAJE NATIVA | ~8575 | `_msgCampos` (esquema), `_msgValidar`, `_msgGenerar`, `_msgAbrirNativa` |
| AJUSTES NATIVA | ~9834 | `_ajElementos`, `_ajCampos*` (un esquema por panel), `_ajAccion` |
| Espejos Firebase JS↔nativo | 9947 | `_fbHuellaCliente` (FNV-1a, igual que Kotlin), `_fbCompararCalculo` |
| CARTERA NATIVA | 11537 | `_clienteCarteraAJson`, `_grupoZonaAJson`, `_abrirCarteraNativaSiCorresponde` |
| RUTA (mapa/lista) · SW · INIT | 11966–12273 | registro del service worker |

🔒 = función protegida (`CLAUDE.md` §2).

---

## 5. Módulos JS aparte (`www/`)

Todos son módulos ES cargados al final de `index.html`. Leen `window.DB` y
los puentes `window._gem*`. No pueden importar de `index.html`.

| Archivo | Qué hace |
|---|---|
| `ia-nucleo.js` | **Núcleo puro** del motor de cobranza: pools, tonos, etapas, `MODELO_IA` (la única línea con el modelo), perfiles de generación. Sin DOM: lo importa también Netlify |
| `ia-nucleo-neg.js` · `-dir.js` · `-legal.js` · `-escaneo.js` | Núcleos puros de negociación, directos, respuesta legal (`CONTEXTO_LEGAL_CREDITO`) y prompts de lectura por foto |
| `ia-guardrail.js` | Revisa la salida de la IA sin llamar a ningún modelo; `revisarYCorregirIA` (2ª vuelta), `aislarContenidoNoConfiable` |
| `ia-mensajes.js` | Generador de cobranza. `BUILD_IA`, `SITIO_FUNCIONES` (cobros2), pide el prompt al servidor y cae al del teléfono |
| `ia-negociacion.js` · `ia-directos.js` · `ia-legal.js` | Generadores de negociación, mensajes directos (con escaneo PAX/SRCyC/WhatsApp) y respuesta legal |
| `ia-shared.js` · `ia-campos.js` · `ia-imagen.js` | Segunda vuelta común; almacén de lo tecleado (sobrevive re-render); compresión de foto antes de la red |
| `centro-envio.js` | Envío en serie a la cartera del día (avance en localStorage) |
| `compromisos.js` | Promesas y notas con fecha; llama a `aviso-ahora` al guardar algo de hoy |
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
5. Sale por `abrirWhatsAppTexto` (la única puerta, con el aviso de horario).

---

## 6. Netlify (`netlify/`)

Dos sitios publican este repo: **cobros2** (el que usa la app para las
funciones) y **magenta-chaja-f4a2b0** (el del marcador de `aviso-prueba`).

| Función | Qué hace |
|---|---|
| `armar-prompt.mjs` | Arma el prompt (6 tipos + `escaneo`) con los núcleos de `www/` y llama a Gemini. `solo_prompt` para diagnóstico |
| `gemini-proxy.js` | Reenvía a Gemini poniendo la key. No decide nada |
| `aviso-pendientes.mjs` | Cron cada hora (`netlify.toml`): compromisos de hoy no avisados → WhatsApp |
| `aviso-ahora.mjs` | Igual, disparado por la app al guardar |
| `aviso-prueba.mjs` | Manda el aviso ya (lleva `AVISO_TOKEN`) |
| `aviso-diario.mjs` | Versión anterior, reemplazada por `aviso-pendientes` |
| `lib/repartir.mjs` · `callmebot.mjs` · `firebase-lectura.mjs` · `texto-aviso.mjs` | Reparto, envío por CallMeBot, lectura REST de Firebase como el gestor, texto del aviso |

Variables de entorno: `GEMINI_API_KEY`, `AVISO_TOKEN`, y por gestor
`FB_<ID>_EMAIL`, `FB_<ID>_PASSWORD`, `CMB_<ID>_PHONE`, `CMB_<ID>_KEY`
(`<ID>` es el id en mayúsculas: `ANGEL`, `JOSUE`, `ANGELDOS`…).

---

## 7. Pantallas nativas (`native-plugins/`)

Patrón común: JS llama `mostrarX(json)` → Activity/hoja pinta → al tocar,
`emitirEvento` → JS resuelve → `actualizarX(json)`. El CI copia **todos**
los `.kt` y `res/` salvo `NativeScreenGate.kt` y `LoginFragment.kt` (diseño
viejo del login, solo referencia).

| Carpeta | Plugin (`Capacitor.Plugins.X`) | JS → Kotlin | Kotlin → JS (eventos) |
|---|---|---|---|
| `shell/` | `ShellPlugin` · `ShellNav` · `Traza` | `activarMenuNativo`, `confirmar`, `elegirOpcion`, `modoSol`, `marcarPestana`, `leerTraza` | `navegar`, `telon` |
| `hoy/` | `HoySheetPlugin` (+ `HoySheet`, `HoyAdapter`, panal) | `mostrarHoy`, `actualizarHoy`, `marcarSinConexion`, `cerrarHoy` | `hoyDia`, `hoySemana`, `hoyVerMes`, `hoyPideDatos`, `verFichaCliente`, `cobrarCliente`, `verVencidos`, `hoyCerrada`… |
| `cartera/` | `CarteraSheetPlugin` (+ `MapaZonasView` Voronoi) | `mostrarCartera`, `actualizarCartera`, `cerrarCartera` | `carteraPideDatos`, `verFichaCliente`… |
| `mensaje/` | `MensajeSheetPlugin` (+ `MensajeCampos` por esquema) | `mostrarMensaje`, `actualizarMensaje`, `cerrarMensaje` | `msgGenerar`, `msgEnviar`, `msgGuardar`, `msgCombo`, `msgFoto`, `msgCerrada` |
| `ajustes/` | `AjustesSheetPlugin` (+ `AjustesCampos` por esquema) | `mostrarAjustes`, `mostrarPanel`, `actualizarPanel`, `avisar` | `ajFila`, `ajAccion`, `ajVolver`, `ajCerrada`, `ajPanelCerrado` |
| `nativesheet/` | `NativeSheet` (ficha, nuevo, editar, cámara) | `mostrarCliente`, `mostrarNuevoCliente`, `mostrarEditarCliente`, `mostrarDuplicados` | `accionCliente`, `guardarEdicionCliente`, `continuarNuevoCliente`… |
| `login/` | `LoginSheetPlugin`, `IntroPlugin`, `CrashReporter` | `mostrarLogin`, `cerrarLogin`, `mostrarIntro` | `loginExitoso`, `loginCancelado`, `introTerminada` |
| `campana/` · `panel/` | `Campana` (+ hojas en **Compose**) | `setPendientes`, `abrirPanel`, `abrirPendientesCliente` | `campanaTocada`, `panelAccion` (los escucha `compromisos.js`) |
| `firebase/` | `FirebaseNativePlugin` | `activarGestor`, `iniciarSesion`, `diagnostico`, `huellas` | — |
| `nucleo/` | (sin plugin) `Cartera.kt`, `HoyContrato.kt`, `Voronoi.kt`, `EspejoArbol.kt` | cálculo puro con **pruebas JUnit** en `nucleo/test/` | — |
| `tema/` | colores y tipografía Material 3 (`values`, `values-night`) | — | — |

### La migración nativa, en curso

- **Espejos**: Kotlin arma lo mismo que JS y lo compara sin usarlo. Resultado
  en Ajustes → Permisos. `HoyContrato.kt` es el port de `_hoyContratoNativo`;
  `EspejoHoy.kt` compara; `_fbHuellaCliente` (JS) = huella de `FirebaseNativeBridge`.
- **HoyDirecto** (v413): la barra abre Hoy desde Kotlin sin esperar a JS, solo
  si el espejo ya confirmó que da idéntico en esta sesión.
- Si cambias la lógica de Hoy en JS, **cambia también `HoyContrato.kt`** o el
  espejo cierra la compuerta (y `herramientas/espejo-hoy.mjs` lo detecta).

---

## 8. Cosas duplicadas a propósito (hay que cambiarlas juntas)

| Qué | Dónde | Lo vigila |
|---|---|---|
| Un gestor | `index.html` `GESTORES` · `FirebaseNativeBridge.kt` `CONFIGS` · `LoginSheet.kt` (3 tablas) · `netlify/lib/callmebot.mjs` · `firebase-lectura.mjs` · `texto-aviso.mjs` + variables de Netlify | `gestores-de-acuerdo.mjs` (CI) |
| Contrato de Hoy | `_hoyContratoNativo` (JS) · `HoyContrato.kt` | `espejo-hoy.mjs`, `HoyContratoTest.kt` |
| Cálculos de Cartera | JS · `nucleo/Cartera.kt` | `espejo-cartera.mjs`, `CarteraTest.kt` |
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
| `ABRIR_DIRECTO` | `HoyDirecto.kt` | `true` |
| `ACTIVO` | `EspejoHoy.kt` | `true` |
| `CERRAR_AL_VENCER` | `ShellNav.kt` | `false` |

---

## 10. Herramientas (`herramientas/`)

Se corren desde la raíz del repo. La mayoría: `node herramientas/X.mjs .`
o `python3 herramientas/X.py`. Algunas van sin argumento; mira cómo las
llama `build-apk.yml`.

**`compilar-local.py`** corre aquí los pasos de `build-apk.yml` (pruebas
JUnit, validaciones, compilación y verificación del APK) sin subir nada.
Necesita Java 17 y el SDK de Android (ver su cabecera); en esta sesión
están en `/usr/lib/jvm/java-17-openjdk-amd64` y `/opt/android-sdk`. Tarda
unos 4 minutos con la caché de Gradle llena.

- **En el CI** (si fallan, no hay APK): las de Kotlin/XML
  (`balance-kotlin`, `override-en-clase`, `miembros-fuera`, `referencias-xml`,
  `ciclo-de-vida`, `vistas-de-textura`, `raiz-de-hoja`, `include-pisa-id`,
  `marco-que-crece`, `cierre-diferido`), `gestores-de-acuerdo`,
  `sondeo-de-gestor`, `oyentes-de-hoja`, las del generador (`ejemplos-vs-ley`,
  `barrido-de-chips`, `coherencia-chips`, `presupuesto-del-mensaje`, `dialogo`,
  `identidad-varia`, `memoria-entre-clientes`, `cifra-del-mensaje`), `espejo-agrupar-zonas`,
  `claves-de-campo`, `espejo-tono-cortes`, y las pruebas JUnit.
- **Fuera del CI**: los espejos (`espejo-hoy`, `espejo-cartera`,
  `espejo-voronoi`, `espejo-cierre-diferido`), `ficha-fechas`,
  `viaje-navegacion`, `reloj-armar-prompt`, `hoja-mensaje-bandera`,
  `importar-www`, `pasos-del-ci` y las de calidad del texto.

**Estado en la v415** (corrida completa): todo en verde salvo tres fallos
conocidos. `matriz-prompts` (50–61 según el sorteo, siempre en negociación) y
`variedad-real` (3) siguen como en la v406; `frases-dictadas` da **9** (en
la v406 eran 5).

---

## 11. Restos históricos (no confundir con código vivo)

- `NativeScreenGate.kt`, `LoginFragment.kt`: primer diseño del login; el CI no los compila.
- `RutaSheetPlugin` y `AgendaSheetPlugin`: JS todavía los busca (`_rutaEsNativa`, `_agendaEsNativa`), pero ya no existen en `native-plugins/`, así que esas ramas dan `false` y no corren en el APK. Agenda se fusionó en Hoy. Muchos comentarios de Kotlin citan `RutaSheetPlugin` como modelo del patrón.
- **Ruta de cobro e historial de rutas**: el código (`iniciarRutaNativa`, `_construirRuta`, `_gemRutaSet`, `marcarVisitado`, `_ajCamposRutas`, `hrAbrir`…) sigue en `index.html`, pero nada lo alcanza. El botón `btn-iniciar-ruta` ya no existe en el HTML, Hoy dejó de escuchar `iniciarRuta` (v178/v187) y el historial ya no tiene fila en Ajustes ni opción en Hoy. La cabecera de `HoySheetPlugin.kt` todavía documenta `iniciarRuta`. Se retira en la v416.
- `gestorActivo` en `_fbBitacoraLeer` (~10171) nunca está definido (el gestor vive en `GESTOR_ACTIVO`), así que la bitácora del espejo se guarda siempre bajo `sin-gestor`.
- `SMS_PROXY_URL` en `centro-envio.js`: inactivo.
- `aviso-diario.mjs`: reemplazado por `aviso-pendientes.mjs`.
- `README.md` menciona `jade-toffee-d2238c.netlify.app` y el nombre Conv·AU: son de antes.
