# v411 · Repone la v410 · despierta el WebView al navegar · reloj del viaje

## 0 · Por qué existe esta entrega

La v410 (23-sep) corregía las «ventanas muertas», pero **nunca llegó al
repositorio**: el zip de `main` del 28-sep seguía en v409, sin
`CERRAR_AL_VENCER`, `soltarSinCerrar` ni `_msgLatir`. Todo lo que se probó
después en el teléfono se probó sin la corrección.

Esta entrega la repone **tal cual** sobre la v409 y le suma dos piezas del
problema de fondo.

## 1 · La v410, repuesta

Ver el detalle en la historia de la v410. En corto:

- **Hoy ya no se cierra sola.** Con la app al frente, si a los 1,2 s no llegó
  la pantalla destino, la que sale **se queda**: se suelta el cierre y el menú
  vuelve a marcar su pestaña. Antes se le hacía `finish()` mientras se usaba,
  quedaba `fin=true`, Android reanudaba MainActivity debajo y toda ficha se
  rechazaba. Interruptor: `CERRAR_AL_VENCER` en `ShellNav.kt` (`true` = lo de
  antes).
- **Mensaje no se queda en «Generando…».** La bandera `_msgAbierta` se repone
  con cualquier evento de la hoja; un rechazo suelto del puente ya no la apaga.
- **Traza JS** impresa en el diagnóstico, debajo de la de Kotlin.
- **`armar-prompt.mjs`** se rinde sola a los 8,5 s con un 504 legible.

## 2 · Despertar el WebView antes de hablarle (nuevo)

El WebView solo se despertaba en `onActivityResumed`. Al abrir una pantalla
nativa, Android reanuda la nueva **antes** de detener MainActivity: si el
WebView se duerme en ese `onStop`, queda dormido justo cuando se toca la barra.
Ahora el menú llama a `despertarWebView()` antes de `emitirNavegar`. Llamarlo
de más no cuesta nada.

## 3 · El reloj del viaje (nuevo)

Un toque en la barra viaja Kotlin → JS → Kotlin. Si tarda más de 1,2 s, el
reloj de cierre vence sin que llegue nadie: esa es la raíz. Ahora se mide:

```
nav/viaje — cartera · toque→JS 340 ms · armado 820 ms     (Traza JS)
ShellNav.viaje — cartera: llegó CarteraSheet en 1450 ms   (Traza Kotlin)
```

- **toque→JS** alto: el WebView estaba dormido.
- **armado** alto: JS tarda en armar el contrato de la pantalla.
- **total** alto con los dos tramos bajos: es Android arrancando la pantalla.

`armado` mide la parte síncrona de `showView`; si la pantalla se pide después
de algo asíncrono, esa espera cae en la diferencia del total.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/shell/.../ShellNav.kt` | v410 + `despertarWebView()` antes de emitir + reloj del viaje |
| `native-plugins/shell/.../ShellPlugin.kt` | `navegar` lleva la hora del toque (`t`) |
| `www/index.html` | v410 (`_msgLatir` y compañía, Traza JS) + `navegarA(tab, tToque)` |
| `netlify/functions/armar-prompt.mjs` | reloj de 8,5 s (v410) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v411 |
| `herramientas/espejo-cierre-diferido.mjs` | rama de la v410 · 50 comprobaciones |
| `herramientas/hoja-mensaje-bandera.mjs` | repuesta · contra la v409 falla 7, contra esta 14/14 |
| `herramientas/reloj-armar-prompt.mjs` | repuesta · la v409 se cuelga, esta 15/15 |
| `herramientas/viaje-navegacion.mjs` | **nueva** · ejecuta el `navegarA` real y lee el Kotlin · 14/14 |

`build-apk.yml` **no cambió**.

## Qué buscar en el teléfono

1. `BUILD_IA` tiene que decir **v411**. Si dice otra cosa, el APK no es este.
2. Ya no deben salir `ficha.mostrar.rechazada` en racha.
3. Tras navegar un rato, copiar el diagnóstico y buscar `ShellNav.viaje` y
   `nav/viaje`. Si los totales quedan bajo 1,2 s, el reloj ya casi nunca vence.
   Si no, los tramos dicen dónde está el tiempo.
