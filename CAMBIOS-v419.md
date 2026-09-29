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
- **El escaneo del alta** (leer la foto con Gemini en Nuevo cliente) …
- **Exportar a Excel** del Centro de envío solo existía en la versión
  HTML; el panel nativo nunca lo tuvo y no se agregó.
- **osmdroid 6.1.18** es la librería nueva del mapa (paso propio del CI).
  Ya no saca versiones; la última es la 6.1.20.

## Cómo se comprobó

(se completa al integrar la hoja Mensaje)

## Interruptores nuevos

| Constante | Archivo | Qué regresa |
|---|---|---|
| `ArranqueNativo.SIN_WEBVIEW` | `shell/` | El WebView carga como en la v418 |
| `LoginNativo.PURO` | `login/` | El login por JS (con WebView) |
| `FormularioNativo.ACTIVO` | `nativesheet/` | Los formularios guardan por JS |
| `AjustesNativos.ACTIVO` | `ajustes/` | Ajustes armado por JS |
| `CentroEnvioNativo.ACTIVO` | `ajustes/` | Centro de envío por JS |
| `AccionesFicha.PENDIENTES_NATIVOS` | `nativesheet/` | «Pendientes» de la ficha por JS |

Con el WebView apagado no hay camino de JS al que volver: apagar el
interruptor de una pieza exige apagar también `SIN_WEBVIEW`.
