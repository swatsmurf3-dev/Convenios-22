# v420 · Sin WebView, la barra de abajo ya no avisa en falso

Arreglo sobre la v419, sacado del diagnóstico de Permisos de Angel
(arranque «Sin WebView · dentro»).

## Qué cambia para el gestor

| Antes (v419) | Ahora |
|---|---|
| Cada toque de la barra (Hoy, Cartera, Mensajes, Ajustes) enseñaba «No se pudo cambiar de pantalla. La app no estaba lista para esa acción. Ciérrala y vuelve a abrirla», aunque la pantalla sí abría | La pantalla abre sin aviso |
| Si una pantalla de la barra no se podía abrir sin WebView, la de antes se cerraba igual | La de antes se queda, la barra no se mueve y dice «No se pudo abrir Hoy. El motivo quedó en la traza (Ajustes → Permisos)» |
| Cualquier aviso de «no llegó» que quedara sin WebView decía «Ciérrala y vuelve a abrirla» | Dice la causa: «Esa parte todavía dependía del WebView, que en esta versión va apagado» |

## Por qué pasaba

Al tocar una pestaña, la barra avisaba primero a JS (`navegar`) y después
abría la pantalla por su cuenta (`abrirSinEsperar`). Sin WebView nadie oye
el aviso, y la barra lo tomaba como falla y lo decía. La traza lo enseñaba:
`navegar — No se pudo cambiar de pantalla… ×8` junto a cada
`ShellNav.viaje — …: llegó CarteraSheet`.

## Detalles

- Sin WebView ya no se sube ni se baja el telón: no hay WebView que tapar.
  La traza deja de llenarse de `sinJs/telon`.
- Hoy y Cartera anotan en la traza por qué no abrieron sin WebView
  (`hoy.directo — no abrió sin WebView: …`).
- El reloj del viaje de la barra se detiene cuando la pantalla ya estaba
  abierta y solo se repintó (Ajustes ↔ Mensajes). Antes se lo cobraba a la
  siguiente pantalla: «ajustes: llegó AjustesPanelSheet en 2359 ms» era un
  panel abierto después, no un viaje lento.
- Con WebView (primer arranque, respaldo o interruptor) todo sigue como en
  la v419.

## Cómo se comprobó

- `sin-webview.mjs`: dos comprobaciones nuevas (la barra no avisa a JS sin
  WebView y, si no abre, lo dice sin cerrar la que sale; `Traza.explicar`
  dice la causa) con su prueba negativa cada una. Plantar el código de la
  v419 las pone rojas. 20 comprobaciones, 8 negativas.
- `espejo-hoy`, `espejo-cartera-contrato`, `viaje-navegacion` y
  `espejo-cierre-diferido` (revisan el orden aviso → cierre → atajo de la
  barra) en verde.
- `compilar-local.py` en verde (5.1 min), con todas las JUnit.
- Batería de `herramientas/`: solo los fallos que ya había.
- **Sin verificar (solo en el teléfono):** tocar la barra sin WebView.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/shell/ShellNav.kt` | Sin WebView la barra no emite `navegar`; si el atajo no abre, lo dice y la que sale se queda. `nombreDeTab`. El reloj del viaje se detiene al repintar en sitio |
| `native-plugins/shell/ShellPlugin.kt` | `emitirTelon` no hace nada sin WebView |
| `native-plugins/shell/Traza.kt` | `explicar`: sin WebView, `SIN_WEBVIEW_TEXTO` |
| `native-plugins/hoy/HoyDirecto.kt` · `cartera/CarteraDirecto.kt` | Sin WebView, el motivo de no abrir va a la traza |
| `herramientas/sin-webview.mjs` | Las dos comprobaciones nuevas con sus negativas |
| `MAPA-DE-LA-APP.md` | La barra sin WebView |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v420 |
