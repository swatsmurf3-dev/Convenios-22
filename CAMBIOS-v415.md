# v415 · Fuera los importadores, y los avisos del día vuelven a sonar

Primer paso de la limpieza antes de la migración a Kotlin: se retira lo
que ya no se usa. Además se corrigió un fallo que tenía mudos los dos
avisos locales del día.

## 1 · Los avisos de la mañana y de la noche no se programaban

El aviso de las 8:00 (cobros de mañana y vencidos) y el de las 20:00
(clientes de hoy sin visitar) **nunca se programaban**, aunque estuvieran
encendidos en Ajustes → Avisos.

**Causa.** Los dos usan `title: MARCA`. `MARCA` es una constante del
`<script type="module">` de `index.html`, y lo que se declara dentro de un
módulo no es global: el primer `<script>` clásico, donde viven las
notificaciones, no la ve. Cada intento lanzaba `ReferenceError`, el `try`
se lo tragaba y solo quedaba un `console.warn` que nadie lee en el
teléfono. Venía así desde que la marca se centralizó (ya estaba en la v342).

Lo mismo le pasaba a **Compartir** cuando se llamaba sin título: el error
se confundía con "el gestor cerró el menú sin elegir".

**Corrección.** Una línea: `window.MARCA = MARCA;` junto a la constante.

**Cómo se comprobó.** Se abrió la app en Chromium simulando el plugin de
notificaciones y se llamó a `programarResumenManana(3, 1)`:

| | Resultado |
|---|---|
| v414 | nada programado · `ReferenceError: MARCA is not defined` |
| v415 | aviso programado con el título «Convenios» |

## 2 · Se retiran los dos importadores

Ninguno se usaba. Se van el **importador de Excel** (listado semanal) y el
del **respaldo del MIC** (`.txt` del handheld), con todo lo que los
sostenía:

- `www/import-clientes.js`, `www/import-mic.js`, `www/lector-sqlite.js`.
- El panel «Importar clientes (Excel)» de Ajustes (unas 580 líneas de
  `index.html`) y la opción del mismo nombre en el menú de Cartera.
- El selector de archivos nativo de `AjustesPanelSheet.kt`, que solo usaba
  el importador, y el evento `impArchivoLeido`.
- El evento `accionCartera`: su única acción era abrir el importador.
- El paso del CI «Validar el lector de SQLite y el importador del MIC» y
  sus herramientas (`lector-sqlite.mjs`, `importar-mic.mjs`,
  `humo-importador-mic.mjs`, `pruebas-mic/`).
- «Importar clientes desde Excel» deja de contar como operación pendiente
  del espejo de Firebase (Ajustes → Permisos).

**Lo que se queda:**

- **Agrupar zonas** (Ajustes → Zonas) vivía dentro de `import-clientes.js`.
  Se movió sin cambios a `www/zonas-grupos.js`.
- **Pago requerido y pago sugerido** se siguen guardando desde la pantalla
  Mensaje al teclear las cifras del PAX.
- **Los días de atraso** ya no se actualizan solos (solo los escribía el
  importador); quedan los que se teclean o lee el escaneo del PAX.
- **La lista de ruta del banco** en Hoy no dependía del importador: usa
  `ordenRuta`, que se escribe fuera de la app.
- **SheetJS** sigue en el APK: el Centro de envío lo usa para exportar los
  enlaces de WhatsApp.
- El nodo `importRecibo` de Firebase queda con lo último que se importó;
  nadie lo lee ya.

## 3 · Compilar aquí antes de subir

`herramientas/compilar-local.py` ejecuta los pasos de `build-apk.yml` en
orden sobre una copia del repo: pruebas de Kotlin, validaciones, compilación
y verificación del APK. No es una segunda receta: lee el workflow. Así se
sabe si Kotlin compila antes de gastar una corrida del CI.

## Cómo se comprobó

- `compilar-local.py`: los pasos de `build-apk.yml` en verde, con las
  pruebas JUnit y el APK verificado.
- Batería de `herramientas/`: mismos resultados que la v414. Los tres fallos
  conocidos (`matriz-prompts`, `variedad-real`, `frases-dictadas`) no
  cambian.
- `node --check` de todo el JS, incluidos los `<script>` de `index.html`.
- Nombres sin definir (ESLint `no-undef`) contra la v414: ninguno nuevo.
- La app abierta en Chromium con un gestor elegido: el módulo carga
  completo hasta el login y `agrupar zonas` sigue disponible.
- **Sin verificar (solo en el teléfono):** que el aviso de la mañana llegue
  a las 8:00 y el de la noche a las 20:00.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/index.html` | `window.MARCA` · fuera el panel Importar, sus acciones y oyentes · puentes `CREF` y `nombreSimilar` retirados · carga `zonas-grupos.js` |
| `www/zonas-grupos.js` | **nuevo** · agrupar zonas, sacado de `import-clientes.js` |
| `www/import-clientes.js` · `import-mic.js` · `lector-sqlite.js` | **borrados** |
| `www/agrupar-zonas.js` | comentario: el puente vive en `zonas-grupos.js` |
| `www/sw.js` · `www/ia-mensajes.js` | `CACHE` y `BUILD_IA` → v415 |
| `native-plugins/ajustes/…/AjustesPanelSheet.kt` | fuera el selector de archivos |
| `native-plugins/cartera/…/CarteraSheet.kt` · `res/menu/cr_menu_cartera.xml` | fuera «Importar clientes (Excel)» |
| `.github/workflows/build-apk.yml` | fuera el paso del importador del MIC |
| `herramientas/` | fuera las 3 herramientas del MIC y `pruebas-mic/` · **nueva** `compilar-local.py` |

## Siguiente (v416)

La ruta de cobro, el historial de rutas y los puentes a `RutaSheetPlugin` y
`AgendaSheetPlugin`: ya no los alcanza ninguna pantalla. Tres de sus
funciones (`_gemRutaSet`, `_gemRutaParadaUpdate`, `_gemRutaListen`) están en
la lista de protegidas de `CLAUDE.md`, así que esperan autorización.
