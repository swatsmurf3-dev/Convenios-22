# v426 · «Atrás» como en las pestañas: a Hoy, y en Hoy pregunta antes de salir

Arreglo sobre la v425. Angel lo reportó en campo con el diagnóstico ya sin
WebView: «cuando doy “atrás” se cierra la app». La traza lo confirmaba:
`arranque.salir — MainActivity al frente sin pantallas: se cierra la app ×6`.
En la última, la pantalla de arriba era Cartera.

## Qué cambia para el gestor

| Antes (v419 a v425, sin WebView) | Ahora |
|---|---|
| «Atrás» en Cartera, Mensajes o Ajustes cerraba la app, y al abrirla otra vez salía la intro | Regresa a Hoy, igual que tocar «Hoy» en la barra |
| La flecha ← de arriba en Cartera también cerraba la app | Regresa a Hoy |
| «Atrás» en Hoy cerraba la app sin preguntar | Pregunta «¿Salir de Convenios?» (Continuar / Cancelar). Continuar cierra la app entera |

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

- `ShellNav.atrasAHoy`: en Cartera (el atrás del sistema y la flecha ←), Mensajes y Ajustes mueve la barra a Hoy. Mover la selección por código dispara el mismo listener que un dedo, así que Hoy se abre (o se repinta) y la pantalla de antes se cierra cuando Hoy ya está encima, con el cierre diferido de siempre. Si Hoy no puede abrir, la barra ya lo dice en pantalla y te quedas donde estabas.
- `HoySheet.preguntarSalir`: el mismo diálogo de `window._confirmar` («¿Salir de Convenios?», Continuar / Cancelar). Continuar cierra la app entera (`finishAffinity`), como hacía `App.exitApp()`: Hoy, `MainActivity` y cualquier pantalla que hubiera quedado debajo.
- **Interruptor:** `ATRAS_COMO_PESTANAS` en `native-plugins/shell/java/mx/controla/convau/ShellNav.kt`. En `false` vuelve exactamente la v425.

## Cómo se comprobó

- **Revisión adversarial del diff**, con tres lentes (navegación, Kotlin, reglas) y un escéptico por hallazgo. Salieron 9 hallazgos: 5 confirmados y 4 refutados. Lo confirmado se corrigió aquí:
  - la flecha ← de Cartera seguía cerrando la app;
  - Continuar podía dejar a la vista una pantalla de debajo en vez de salir;
  - tres huecos del validador: el callback de Ajustes sin registrar o apagado pasaba en verde, el código en un comentario de bloque contaba como arreglo, y las comprobaciones de ShellNav no se limitaban al cuerpo de `atrasAHoy`.
- **`sin-webview.mjs`**: una comprobación nueva, sobre el Kotlin sin comentarios, con diez pruebas negativas. Cada una quita una pieza y sale en rojo:
  - el atrás y la flecha de Cartera sin ir a Hoy;
  - el atrás de Ajustes sin ir a Hoy, apagado o sin registrar;
  - Hoy saliendo sin preguntar;
  - Continuar que solo cierra Hoy;
  - ir a Hoy sin mover la barra;
  - hacerlo también con WebView;
  - el arreglo en un comentario de bloque.

  Con el Kotlin de la v425 marca ✗. Con el interruptor en `false` pasa y lo dice. Son 22 comprobaciones y 27 negativas.
- **`compilar-local.py` en verde**, antes y después de los arreglos de la revisión (6.3 y 4.2 min): los pasos del CI, con todas las JUnit, el APK y su verificación de integridad. `:app:compileDebugKotlin` compila también con `ATRAS_COMO_PESTANAS` en `false`.
- `balance-kotlin.py`: 109 archivos sin problemas.

### Pruebas en el teléfono

1. Cartera → atrás: Hoy. Cartera → la flecha ←: Hoy. Ajustes → atrás: Hoy. Mensajes → atrás: Hoy.
2. Cartera en una zona → atrás: el mosaico; atrás otra vez: Hoy.
3. Hoy → atrás: «¿Salir de Convenios?». Cancelar: sigues en Hoy. Continuar: la app se cierra.
4. Hoy con una zona abierta → atrás: el tablero (no pregunta).
5. Una ficha abierta → atrás: se cierra la ficha.
6. En Ajustes → Permisos, la traza dice `ShellNav.atras — CarteraSheet → Hoy (como tocar Hoy en la barra)` y, al salir, `hoy.atras — salir confirmado`.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/shell/java/mx/controla/convau/ShellNav.kt` | `ATRAS_COMO_PESTANAS` y `atrasAHoy` |
| `native-plugins/cartera/java/mx/controla/convau/CarteraSheet.kt` | Atrás (fuera del modo zona) y la flecha ← → `atrasAHoy` |
| `native-plugins/ajustes/java/mx/controla/convau/AjustesSheet.kt` | Atrás (Ajustes y Mensajes) → `atrasAHoy` |
| `native-plugins/hoy/java/mx/controla/convau/HoySheet.kt` | Atrás sin zona abierta → `preguntarSalir`; Continuar → `finishAffinity` |
| `herramientas/sin-webview.mjs` | La comprobación de la v426 y sus negativas |
| `MAPA-DE-LA-APP.md` | Salir, atrás y el interruptor nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v426 |
