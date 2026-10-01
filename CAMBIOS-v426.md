# v426 · «Atrás» como en las pestañas: a Hoy, y en Hoy pregunta antes de salir

Arreglo sobre la v425. Angel lo reportó en campo con el diagnóstico ya sin
WebView: «cuando doy “atrás” se cierra la app». La traza lo confirmaba:
`arranque.salir — MainActivity al frente sin pantallas: se cierra la app ×6`.
En la última, la pantalla de arriba era Cartera.

## Qué cambia para el gestor

| Antes (v419 a v425, sin WebView) | Ahora |
|---|---|
| «Atrás» en Cartera, Mensajes o Ajustes cerraba la app, y al abrirla otra vez salía la intro | Regresa a Hoy, igual que tocar «Hoy» en la barra |
| «Atrás» en Hoy cerraba la app sin preguntar | Pregunta «¿Salir de Convenios?» (Continuar / Cancelar) |

Lo que no cambia:
- **Cartera en modo zona:** atrás vuelve primero al mosaico.
- **Hoy con una zona abierta:** atrás vuelve primero al tablero.
- **Ficha, Mensaje y paneles que se abren encima:** atrás los cierra y regresa a la pantalla de abajo.
- **Con WebView (primer arranque o respaldo):** todo queda como antes.

## Por qué pasaba

Hasta la v418, «atrás» lo manejaba JS (`www/index.html`, `App.backButton`), con tres pasos decididos:
1. cierra lo que esté encima;
2. **si no estás en Hoy, regresa a Hoy**, «como cualquier app con pestañas»;
3. **ya en Hoy sin nada abierto, pregunta «¿Salir de Convenios?»**.

Desde la v419 la app arranca sin WebView y nadie hacía los pasos 2 y 3:
- «atrás» en Cartera o Ajustes cerraba esa pantalla;
- `MainActivity` quedaba sola;
- `ArranqueNativo` lo tomaba por «salió de Hoy» y cerraba la app.

## El arreglo

- `ShellNav.atrasAHoy`: en Cartera, Mensajes y Ajustes mueve la barra a Hoy. Mover la selección por código dispara el mismo listener que un dedo, así que Hoy se abre (o se repinta) y la pantalla de antes se cierra cuando Hoy ya está encima, con el cierre diferido de siempre. Si Hoy no puede abrir, la barra ya lo dice en pantalla y te quedas donde estabas.
- `HoySheet.preguntarSalir`: el mismo diálogo de `window._confirmar` («¿Salir de Convenios?», Continuar / Cancelar). Continuar cierra Hoy, y `ArranqueNativo` cierra la app como antes.
- **Interruptor:** `ATRAS_COMO_PESTANAS` en `native-plugins/shell/java/mx/controla/convau/ShellNav.kt`. En `false` vuelve exactamente la v425.

## Cómo se comprobó

- **`sin-webview.mjs`**: una comprobación nueva, sobre el Kotlin sin comentarios, con cinco pruebas negativas. Cada una quita una pieza y sale en rojo:
  - atrás en Cartera sin ir a Hoy;
  - atrás en Ajustes sin ir a Hoy;
  - Hoy saliendo sin preguntar;
  - ir a Hoy sin mover la barra;
  - hacerlo también con WebView.

  Con el Kotlin de la v425 marca ✗. Son 22 comprobaciones y 22 negativas.
- `balance-kotlin.py`: 109 archivos sin problemas.

### Pruebas en el teléfono

1. Cartera → atrás: Hoy. Ajustes → atrás: Hoy. Mensajes → atrás: Hoy.
2. Cartera en una zona → atrás: el mosaico; atrás otra vez: Hoy.
3. Hoy → atrás: «¿Salir de Convenios?». Cancelar: sigues en Hoy. Continuar: la app se cierra.
4. Hoy con una zona abierta → atrás: el tablero (no pregunta).
5. Una ficha abierta → atrás: se cierra la ficha.
6. En Ajustes → Permisos, la traza dice `ShellNav.atras — CarteraSheet → Hoy (como tocar Hoy en la barra)` y, al salir, `hoy.atras — salir confirmado`.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/shell/java/mx/controla/convau/ShellNav.kt` | `ATRAS_COMO_PESTANAS` y `atrasAHoy` |
| `native-plugins/cartera/java/mx/controla/convau/CarteraSheet.kt` | Atrás (fuera del modo zona) → `atrasAHoy` |
| `native-plugins/ajustes/java/mx/controla/convau/AjustesSheet.kt` | Atrás (Ajustes y Mensajes) → `atrasAHoy` |
| `native-plugins/hoy/java/mx/controla/convau/HoySheet.kt` | Atrás sin zona abierta → `preguntarSalir` |
| `herramientas/sin-webview.mjs` | La comprobación de la v426 y sus negativas |
| `MAPA-DE-LA-APP.md` | Salir, atrás y el interruptor nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v426 |
