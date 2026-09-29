# v416 · Fuera la ruta de cobro y los restos que nadie alcanzaba

Segundo paso de la limpieza antes de la migración a Kotlin. No cambia
nada de lo que el gestor ve: todo lo que se quita ya no tenía forma de
abrirse desde el APK.

## 1 · La ruta de cobro y su historial

La pantalla de Ruta se retiró en la v187, pero el código seguía en
`index.html`: armar la ruta por cercanía, el selector de zona, la lista y
el mapa de la ruta, el cobro desde la ruta, marcar visitado, y el
historial de rutas. Nada lo alcanzaba ya:

- el botón «Iniciar ruta» no existe en el HTML;
- Hoy dejó de emitir `iniciarRuta` en la v178;
- el historial ya no tenía fila en Ajustes ni opción en el menú de Hoy.

Se borraron unas 1 100 líneas: las funciones de la ruta, su estado, el
panel del historial (nativo y HTML), el selector de zona, su CSS, y los
tres envoltorios de Firebase que estaban protegidos (`_gemRutaSet`,
`_gemRutaParadaUpdate`, `_gemRutaListen`), con autorización. También
salieron `_gemFirebasePush` y `_gemFirebaseUpdate`, que ya no usaba nadie.

**Lo que se queda y no es de esa ruta:**

- El **tipo de cliente «Ruta»** (`tipo:'ruta'`, `toggleLiquidadoRuta`).
- La **lista de ruta del banco** en Hoy (`_rutaListaAJson`, `ordenRuta`).
- Los datos viejos del nodo `rutas/` en Firebase, que nada lee.

## 2 · Los puentes a pantallas que ya no existen

JS todavía buscaba `RutaSheetPlugin` y `AgendaSheetPlugin`, que no están en
`native-plugins/`: esas ramas nunca corrían en el APK. Se borraron, junto
con los oyentes de Hoy `hoyVerMes` y `hoyHistorialRutas`, que Hoy ya no
emite. `_agendaCargaPorDow` se queda: la usa la franja de 14 días de Hoy.

## 3 · Un endpoint abierto que mandaba WhatsApp

`netlify/functions/aviso-diario.mjs` ya no estaba programado (lo reemplazó
`aviso-pendientes`), pero seguía publicado como URL **sin token**:
cualquiera que la conociera podía mandar un WhatsApp a todos los gestores.
Se borró, junto con `avisarATodos()` de `callmebot.mjs`, que solo usaba
ella. `aviso-prueba` sí lleva token y se queda.

## 4 · La bitácora del espejo, por gestor

`_fbBitacoraLeer` preguntaba por `gestorActivo`, que no existe (el gestor
vive en `GESTOR_ACTIVO`), así que todo se guardaba bajo `sin-gestor`. Ahora
va por gestor. Lo ya acumulado lo hereda el primer gestor que abre tras
actualizar, para no perder los días ni las operaciones que llevaba el
espejo (Ajustes → Permisos).

## 5 · Otros restos

- `NativeScreenGate.kt` y `LoginFragment.kt` (el primer login, el que
  crasheaba): borrados. El CI los seguía excluyendo; la exclusión se queda
  como guarda.
- `SMS_PROXY_URL` en `centro-envio.js`: la URL de un Worker inactivo.
- La cabecera de `HoySheetPlugin.kt` documentaba `iniciarRuta`.

## Cómo se comprobó

- `compilar-local.py`: los pasos de `build-apk.yml` en verde, con las
  pruebas JUnit y el APK verificado.
- Batería de `herramientas/`: mismos resultados que la v415 (los tres
  fallos conocidos, sin cambios).
- ESLint `no-undef` contra la v415: ningún nombre sin definir nuevo. Los
  borrados se hicieron con el parser de JavaScript, declaración por
  declaración, y cada referencia colgante se corrigió a mano.
- `node --check` de todo el JS, incluidos los `<script>` de `index.html`.
- La app abierta en Chromium: el módulo carga completo hasta el login, y el
  aviso de la mañana se sigue programando.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/index.html` | fuera la ruta, el historial, los puentes a Ruta y Agenda y su HTML y CSS · bitácora del espejo por gestor · ~1 100 líneas menos |
| `www/centro-envio.js` | fuera `SMS_PROXY_URL` |
| `www/sw.js` · `www/ia-mensajes.js` | `CACHE` y `BUILD_IA` → v416 |
| `netlify/functions/aviso-diario.mjs` | **borrado** (endpoint abierto) |
| `netlify/lib/callmebot.mjs` | fuera `avisarATodos()` |
| `native-plugins/login/…/NativeScreenGate.kt` · `LoginFragment.kt` | **borrados** |
| `native-plugins/hoy/…/HoySheetPlugin.kt` | cabecera sin `iniciarRuta` |
| `.github/workflows/build-apk.yml` | comentarios de la exclusión del login viejo |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | `_gemRuta*` fuera de las protegidas · mapa al día |
| `herramientas/preparar-android.sh` | **nuevo** · instala Java 17 y el SDK de Android para `compilar-local.py` |
| `MIGRACION.md` | **nuevo** · el plan de la migración a Kotlin, sus decisiones y en qué paso va |
