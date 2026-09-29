# v419 · La app sin WebView: login, formularios, Ajustes, Centro de envío y la hoja Mensaje pasan a Kotlin

La última tanda de la migración (ver `MIGRACION.md`, pasos 4 a 8). Con esta
versión la app **arranca sin cargar el WebView**: la intro, la sesión, Hoy,
Cartera, la ficha, los formularios, Ajustes, el Centro de envío y la hoja
Mensaje los resuelve Kotlin; los mensajes con IA los arma el servidor.

La app de la v418 sigue entera debajo, con dos seguros:

- **Interruptor** `ArranqueNativo.SIN_WEBVIEW`: en false, el WebView carga
  como siempre y cada pieza nativa trabaja con JS de testigo.
- **Respaldo automático**: si un arranque sin WebView termina en un crash,
  el siguiente arranque vuelve al WebView, y así se queda hasta que se
  instale otro APK. Ajustes → Permisos dice por qué. No hay menú ni
  ajuste escondido.

## Qué cambia para el gestor

| Pieza | Antes (v418) | Ahora |
|---|---|---|
| **Arranque** | El WebView cargaba index.html, JS abría la sesión y pedía Hoy | Kotlin enseña la intro, abre la sesión guardada (o el login) y abre Hoy en cuanto tiene la cartera; mientras, «Cargando tu cartera…» |
| **Login** | JS probaba el correo contra las 6 carteras y abría su sesión | Lo hace Kotlin, con los mismos topes, desempate y textos. «Olvidé mi clave» ahora dice su resultado en la hoja |
| **Cambiar de gestor / cerrar sesión** | JS recargaba el WebView | Kotlin suelta la cartera anterior, cierra las pantallas y vuelve al login sin recargar |
| **Nuevo y editar cliente** | La hoja era nativa pero guardaba JS | Kotlin guarda (con cola sin señal), sube las fotos, usa el GPS y un **mapa nativo** para elegir el domicilio. Editar usa la misma hoja que Nuevo |
| **Ajustes** | La lista y cada panel los armaba JS | Todo lo arma y lo hace Kotlin: zonas (y agrupar), plantillas, firma, avisos, mi cuenta, permisos, modo sol |
| **Centro de envío** | Lo manejaba `centro-envio.js` | Lo maneja Kotlin: la cartera del día, la tanda de mensajes con el servidor y el envío uno por uno. **El avance guardado de hoy se conserva** |
| **Hoja Mensaje** | La pintaba Kotlin, pero cada toque y la petición pasaban por JS | Kotlin pide el mensaje al servidor y guarda la memoria. El turno se guarda solo si WhatsApp de verdad se abrió; se ven el aviso de «se cortó» y el resultado de «Guardar» |
| **Escanear en Nuevo cliente** | JS mandaba la foto a Gemini | Lo hace Kotlin, con reintento con foto más chica si se agota el tiempo |
| **Botón «Pendientes» de la ficha** | Pasaba por JS | Abre al instante desde Kotlin |
| **«Ruta de hoy»** | La lista la armaba JS | La arma Kotlin |
| **Una ficha que no abre** | No decía nada | Dice por qué |

## Detalles que conviene saber

- **El primer arranque de la v419 va con WebView.** En él, JS copia a
  Kotlin lo que guardaba en el teléfono (firma del gestor, gestor activo,
  avisos, avance del Centro de envío) y la memoria de los mensajes. Del
  segundo arranque en adelante, sin WebView. Así nadie pierde su firma.
- **Un gestor sin sesión nativa guardada** (entró con su contraseña por
  última vez antes de la v355) sigue con WebView, que tiene su sesión
  viva, en vez de pedirle la contraseña en la calle. La próxima vez que
  entre con su contraseña queda la sesión nativa y el WebView se apaga
  solo. Permisos lo dice.
- **Si se pierde la sesión del SDK Web** con la nativa viva, y el WebView
  vuelve por el respaldo, se pide la contraseña una vez.
- **Hay que desplegar Netlify con la v419.** Netlify se despliega solo al
  llegar a `main`. Con un servidor viejo, la negociación directa y la
  respuesta legal contestan 400 (Kotlin lo enseña como aviso) y un recado
  que JS habría detenido saldría generado, porque el servidor viejo no
  conoce `validar`.
- **Sin respaldo del teléfono para los mensajes:** si `armar-prompt` no
  contesta, el mensaje no sale y se dice el motivo (en la hoja y en el
  Centro de envío). Era lo previsto en `MIGRACION.md`.
- **El escaneo del alta** lo hace `EscaneoAltaNativo`: reduce la foto a
  1400 px, pide el prompt al servidor (si no contesta, usa el del APK), la
  manda por `gemini-proxy` y, si se agota el tiempo, reintenta con 1000 px.
  Lo que lee Gemini pasa por `EscaneoAlta.normalizar`, espejo de
  `_analizarImagenAlta`.
- **Si Android restaura una pantalla sin la app** (el proceso murió con Hoy,
  Cartera o Ajustes abiertos), esa pantalla relanza la app desde el
  principio en vez de quedar huérfana sin sesión ni plugins.
- **Candado en `index.html`:** su primer `<script>` pregunta si el WebView
  está apagado y, si lo está, detiene la página. Si algo la llegara a
  cargar, JS no escribe en Firebase a espaldas de Kotlin.
- **Exportar a Excel** del Centro de envío solo existía en la versión
  HTML; el panel nativo nunca lo tuvo y no se agregó.
- **osmdroid 6.1.18** es la librería nueva del mapa (paso propio del CI).
  Ya no saca versiones; la última es la 6.1.20. El GPS es
  `LocationManager` (sin Play Services): bajo techo puede tardar más.
- **Pruebas grandes:** las JUnit generadas de Ajustes y Centro de envío
  pesan hasta 342 KB. Compilan bien.

## Cómo se construyó

1. **La base:** `PrefsNativas` (lo que JS guardaba en `localStorage`, ahora
   del lado nativo, con copia la primera vez) y `ArranqueNativo` (decide en
   `MainActivity` si el WebView carga o se apaga).
2. **Cuatro piezas en paralelo**, cada una comprobada contra el JS real:

| Pieza | Kotlin / servidor | Comprobación |
|---|---|---|
| Login | `LoginNativo.kt`, `LoginReglas.kt` | `espejo-login.mjs`: 22 · JUnit `LoginReglasTest` 29 |
| Formularios | `FormularioNativo.kt`, `MapaSelectorSheet.kt`, `UbicacionNativa.kt`, `FormularioCliente.kt`, `UbicacionReglas.kt` | `espejo-formularios.mjs`: 36 (en dos husos horarios) · JUnit `FormularioClienteTest` 36 |
| Ajustes y Centro de envío | `AjustesNativos.kt`, `CentroEnvioNativo.kt`, `DiagnosticoNativo.kt`, `AjustesContrato.kt`, `CentroEnvio.kt`, `AgruparZonas.kt`, `JsonPuro.kt` | `espejo-ajustes.mjs`: 17 (4 mutaciones en Kotlin, 1 en JS) · JUnit 14 + 20 + 13 |
| Hoja Mensaje | `MensajeNativo.kt`, `WwwDelApk.kt`, `MensajeHoja.kt`, `MensajeCrudo.kt`, `JsonJs.kt`, `www/ia-salida.js` | `espejo-mensaje.mjs`: 2 500 casos (9 983 operaciones; 5 mutaciones en Kotlin y 3 en JS) · `memoria-escrita.mjs`: memoria 5 × 120/120, diagnóstico 438/438, prompt a Gemini 92/92 y 120/120 · JUnit `MensajeHojaTest` 7 |

3. **Apagar el WebView** (`ArranqueNativo`, integración):

| Pieza | Kotlin | Comprobación |
|---|---|---|
| «Ruta de hoy» sin JS | `RutaBanco.kt` | `espejo-ruta-banco.mjs`: 4 000 carteras (37 081 renglones), 4 mutaciones · JUnit `RutaBancoTest` 7 |
| Escaneo del alta | `EscaneoAlta.kt`, `EscaneoAltaNativo.kt` | `espejo-escaneo-alta.mjs`: 6 000 lecturas, 4 mutaciones · JUnit `EscaneoAltaTest` 44 |
| Que nada quede esperando a JS | `ArranqueNativo.kt`, compuertas, `Traza`, 7 pantallas | `sin-webview.mjs`: 18 — los 59 oyentes de `www/` clasificados (38 con dueño nativo demostrado en Kotlin, 21 de testigo), enganche de `MainActivity`, respaldo, lo que dice Permisos, candado, 6 compuertas, enganches entre piezas; 6 pruebas negativas |

## Fallos de JS encontrados, sin corregir (anotados en el código)

Kotlin los reproduce cuando el espejo lo exige; si no, se dice abajo.

- **Hoja Mensaje:** con los `<input>` viejos en el DOM, la hoja enseña (y
  manda) lo tecleado para el cliente anterior (30 de 2 500 casos).
  «Responder» con el teléfono guardado como número no hace nada ni avisa.
  Leer bien la foto de la oferta apaga «Incluir cifras». La oferta y los
  detalles pasan de un cliente al siguiente. Los generadores no revisan
  `res.ok`.
- **Mensajes:** el número libre limpia el formulario y guarda el turno
  aunque WhatsApp no se abra (Kotlin ya no: solo si se abrió). El teléfono
  giraba dos veces las palancas (173 de 600 casos).
- **Cambiar de gestor** borra `gestorActivo` antes del siguiente login: la
  firma no se guarda en su bolsa ni se borra (el que entra la hereda si no
  tiene bolsa) y la memoria de los mensajes no se limpia, aunque el diálogo
  lo promete. El avance de envío (`smsProgreso_`) tampoco se borra.
- **Login:** el vigilante de 12 s no detenía `doLogin` (Kotlin sí suelta el
  intento). «Olvidé mi clave» desde la hoja nativa era mudo (Kotlin ya
  dice el resultado).
- **Formularios:** sin fecha, el alta toma la de hoy **en UTC** (después de
  las 18:00 en Victoria el convenio empieza mañana). Una deuda guardada
  como texto «5,000» pasa a 5 al editar. Un cliente sin nombre sale como
  «posible duplicado» de cualquier alta. No se reproducen: un teléfono que
  no es texto hacía que el alta no se guardara nunca, y guardar una edición
  con las fotos sin cargar las borraba.
- **Centro de envío:** si el panel se reabre mientras la IA contesta, ese
  mensaje se pierde. Un historial con huecos o una zona numérica hacen
  fallar a JS (a Kotlin no).

## Cómo se comprobó el conjunto

- `compilar-local.py` sobre lo integrado (con el WebView apagado, las
  compuertas abiertas, el escaneo, el relanzado y el candado): los pasos de
  `build-apk.yml` en verde, con todas las JUnit.
- Batería de `herramientas/`: solo los fallos conocidos (`matriz-prompts`,
  `variedad-real`, `frases-dictadas`, `final-en-el-telefono`, y
  `espejo-agrupar-zonas` y `hoja-mensaje-bandera` cuando se les pasa `.`,
  que no es como las corre el CI). Dos herramientas que no corren en el CI se habían roto al integrar y ya
  están en verde: `espejo-ajustes` (buscaba `CONTACTO_IA_PREFIJO` en
  `ia-mensajes.js`; se mudó a `ia-salida.js`) y `espejo-pendientes` (la
  hoja Mensaje puso su resumen después de «pendientes» en el diagnóstico;
  «pendientes» vuelve a ir al último).
- **Sin verificar (solo en el teléfono):** todo lo nativo en uso real, y
  sobre todo el arranque sin WebView, el mapa, el GPS y las fotos.

## Interruptores nuevos

| Constante | Archivo | Qué regresa |
|---|---|---|
| `ArranqueNativo.SIN_WEBVIEW` | `shell/` | El WebView carga como en la v418 |
| `LoginNativo.PURO` | `login/` | El login por JS (con WebView) |
| `FormularioNativo.ACTIVO` | `nativesheet/` | Los formularios guardan por JS |
| `EscaneoAltaNativo.ACTIVO` | `nativesheet/` | El escaneo del alta por JS |
| `AjustesNativos.ACTIVO` | `ajustes/` | Ajustes armado por JS |
| `CentroEnvioNativo.ACTIVO` | `ajustes/` | Centro de envío por JS |
| `MensajeNativo.DESDE_KOTLIN` | `mensaje/` | La hoja Mensaje pinta lo de JS y le devuelve cada toque |
| `AccionesFicha.PENDIENTES_NATIVOS` | `nativesheet/` | «Pendientes» de la ficha por JS |

Con el WebView apagado no hay camino de JS al que volver: apagar el
interruptor de una pieza exige apagar también `SIN_WEBVIEW`.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/shell/ArranqueNativo.kt` | Nuevo de verdad (era un esbozo): decide y apaga el WebView, intro, sesión, Hoy, atajos, respaldo |
| `native-plugins/shell/Traza.kt` · `ShellNav.kt` · `ShellPlugin.kt` | Sin WebView no se avisa a JS · `hayOtraPantallaViva` · atajos con la app abierta |
| `native-plugins/prefs/` | Plugin nuevo `PrefsNativas` |
| `native-plugins/login/` | `LoginNativo.kt` nuevo; el plugin llena `ArranqueNativo.sesion` y los enganches de Mi cuenta |
| `native-plugins/nativesheet/` | `FormularioNativo`, `MapaSelectorSheet` (+ layout), `UbicacionNativa`, `EscaneoAltaNativo`; `NuevoClienteSheet` escanea en Kotlin; `AccionesFicha` abre Pendientes, Editar y WhatsApp sin JS |
| `native-plugins/ajustes/` | `AjustesNativos`, `CentroEnvioNativo`, `DiagnosticoNativo` |
| `native-plugins/mensaje/` | `MensajeNativo`, `WwwDelApk`; el plugin engancha el mensaje libre de Ajustes |
| `native-plugins/nucleo/` | Cálculo puro con su JUnit: `LoginReglas`, `FormularioCliente`, `UbicacionReglas`, `AjustesContrato`, `CentroEnvio`, `AgruparZonas`, `MensajeHoja`, `MensajeCrudo`, `JsonJs`, `JsonPuro`, `RutaBanco`, `EscaneoAlta` |
| `native-plugins/hoy/` · `cartera/` · `campana/` · `firebase/` | Las compuertas del espejo se abren sin JS; Hoy y Cartera se pintan solos; «Ruta de hoy» de `RutaBanco`; diagnóstico con el arranque |
| 7 pantallas (`HoySheet`, `CarteraSheet`, `AjustesSheet`, `AjustesPanelSheet`, `MensajeSheet`, `PanelPendientesSheet`, `PendientesClienteSheet`) | Relanzan la app si Android las restaura solas |
| `www/index.html` | Candado; `prefs-nativas.js`; `_abrirFichaDesdeNativo` (una ficha que no abre lo dice) |
| `www/prefs-nativas.js` · `www/ia-salida.js` | Nuevos: copia a Kotlin de `localStorage` · la memoria y el diagnóstico que escribe el servidor |
| `www/ia-mensajes.js` · `ia-nucleo-escaneo.js` · `compromisos.js` | `BUILD_IA`; `ALTA_SCAN_PROMPT` se muda al núcleo para que el servidor lo sirva; `pendientesYaAbiertos` |
| `www/sw.js` | `CACHE` → v419, más `prefs-nativas.js` e `ia-salida.js` |
| `netlify/` · `netlify.toml` | `armar-prompt` escribe la memoria (`ia-salida.js`) y sirve el prompt del alta; `ia-salida.js` en `included_files` |
| `.github/workflows/build-apk.yml` | `ArranqueNativo.alCrearMain` en `MainActivity`; pasos nuevos: osmdroid, espejo-mensaje, memoria-escrita, sin-webview (con los espejos de la ruta y el escaneo) |
| `herramientas/` | Nuevas: `sin-webview`, `espejo-login`, `espejo-formularios`, `espejo-ajustes`, `espejo-mensaje`, `memoria-escrita`, `espejo-ruta-banco`, `espejo-escaneo-alta`. Al día: `espejo-ficha`, `espejo-ficha-acciones`, `gestores-de-acuerdo` (orden de CONFIGS), `sondeo-de-gestor` (lee los gestores de index.html), `memoria-entre-clientes` |
| `MIGRACION.md` · `MAPA-DE-LA-APP.md` | Pasos 4 a 8 hechos; el mapa sin WebView |
