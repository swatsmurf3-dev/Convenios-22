# v535 · La app se actualiza sola

Angel (4-dic): «que la misma aplicación se actualice cuando haya una nueva versión sin tener que estar descargando y
descargando el APK». Y luego: «hazlo, pero sin que la app mande notificación».

## Qué cambia para el gestor

- **Ya no se baja el APK de GitHub.** Al abrir la app, Hoy revisa si hay versión nueva. Al volver a Hoy lo revisa
  otra vez, como mucho cada 30 min. Si la hay, la baja sin interrumpir y en Hoy sale un renglón:
  - mientras baja: «Versión nueva v536 · bajando 45%»
  - cuando termina: «Versión nueva v536 lista · Actualizar»
- **Tocas «Actualizar» y Android la instala encima.** La app se cierra unos segundos; la vuelves a abrir y ya es la
  nueva. Los datos no se tocan.
- **La primera vez en cada equipo,** Android pide permitir que Convenios instale apps. La app te lleva directo a
  «Permitir de esta fuente»; lo activas, regresas y la instalación sigue sola. También puede pedir que confirmes
  «Actualizar». En Android 12 o más, de ahí en adelante puede ya no preguntar (si el equipo lo respeta).
- **Ninguna notificación.** Solo ese renglón de Hoy, y solo cuando hay versión nueva.
- **Si algo falla al bajar o al instalar,** el renglón lo dice con el dato y se toca para reintentar. Por ejemplo:
  - «No se pudo bajar v536 (HTTP 403) · Tocar para reintentar»
  - «No se pudo instalar v536 (falta espacio en el teléfono · código 6) · Tocar para reintentar»
  - Si cancelas la confirmación de Android, el renglón vuelve a «Actualizar».
- **Si falla la revisión** (sin internet, sin sesión, el servidor), Hoy no enseña nada. Se ve en Ajustes → Permisos,
  en «Actualización de la app», junto con la versión instalada.
- **La Bluebird:** el renglón sale al abrir Convenios en la Bluebird. Cuando el lector cambie de versión, la ficha del
  celular dirá «abre Convenios en el Bluebird y toca «Actualizar» en Hoy». Antes decía «instálale el APK nuevo».

**Esta v535 se instala a mano una última vez, en el celular y en la Bluebird.** La v534 no sabe actualizarse sola.
La primera actualización desde el renglón será la v536.

## Lo que hay que hacer una vez en GitHub

El repo es privado: sus releases solo se bajan con una llave. Esa llave vive en el servidor, nunca en el APK.

1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
   - Repository access: **Only select repositories** → `Convenios-22`.
   - Permissions → Repository permissions → **Contents: Read-only**. Nada más.
   - La vigencia más larga que permita.
2. En el repo: Settings → Secrets and variables → Actions → New repository secret:
   - nombre `CONVAU_GITHUB_LECTURA`;
   - valor: el token.
3. Actions → «Desplegar funciones a Firebase» → Run workflow.

Mientras falte el token o cuando venza, la app no se actualiza. En Ajustes → Permisos, «Actualización de la app» dice
que falta `CONVAU_GITHUB_LECTURA` o que GitHub ya no lo acepta.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| CI (`build-apk.yml`) | A cada APK le pone `versionCode` = la corrida, la misma del release `vN`, y `versionName` = la versión de la app (`v535`, de `www/sw.js`). Hasta la v534 todos salían con versionCode 1. El release dice «Versión de la app: v535». Declara los permisos de instalar |
| Firebase, `app-version` | Revisa que pregunte un equipo con sesión de gestor: verifica su token contra el proyecto de ese gestor. Lee el último release con el token de solo lectura y contesta el número, la versión, el tamaño, la huella SHA-256 (del `.sha256.txt` del release) y un enlace de descarga que vence en minutos. El APK no queda público |
| La app (`ActualizarApp`) | Pregunta al abrir y al volver a Hoy: como mucho cada 30 min, o a los 5 min si la revisión falló. Baja el APK directo de GitHub calculando la huella; si no es la publicada, no lo usa. Al tocar, lo escribe en el instalador de Android (`PackageInstaller`) comprobando la huella otra vez |
| Interruptor `Gala.ACTUALIZAR` | false = como en la v534: no pregunta, no baja y Hoy no enseña el renglón |

Android solo instala encima un APK firmado con la misma llave. Todos se firman con el keystore del repo, como siempre.

## Cómo se comprobó

- **`ActualizacionTest`** (JUnit, 7 pruebas):
  - leer la respuesta de la función y sus errores (sin número, sin huella, sin enlace https);
  - nueva solo si el APK es mayor (la v534 instalada es 1);
  - cuándo volver a preguntar; nunca a media descarga o instalación;
  - el texto del renglón en cada estado, ninguno vacío;
  - lo que dice el instalador: cancelar no es un fallo, y cada fallo lleva su código;
  - la huella.
- **`LecturaPaxTest`:** el aviso de la Bluebird de otra versión, para una de la v535 o posterior y para una anterior.
- **`herramientas/actualizacion.mjs`** (paso nuevo del CI, con prueba negativa). La función, con un GitHub y una
  sesión de mentiras:
  - casos que no dan enlace: sin sesión (401), proyecto ajeno (403, sin llamar a GitHub), sin la llave (503),
    token vencido, release sin APK o sin huella;
  - todo bien (200);
  - la llave nunca sale de `api.github.com` ni va en la respuesta;
  - sus proyectos son los mismos de `FirebaseNativeBridge` y de `index.html`;
  - el CI escribe la marca de versión que ella lee;
  - Kotlin la llama con su nombre.
- **El armado de Firebase** (`armar-firebase.mjs`, `npm install`): `index.js` exporta `app-version`. Con la librería
  real de Firebase, una sesión falsificada se rechaza (401).
- **`herramientas/compilar-local.py`:** los mismos pasos que el CI. Todo en verde: el APK compila y pasan las 701
  pruebas de Kotlin sin fallas (694 antes, más las 7 de `ActualizacionTest`). `aapt` confirma en el APK
  `versionName='v535'` y los dos permisos de instalar (en local la corrida es 0 y el versionCode queda en 1).
- **`servidor-funciones.mjs`, `pasos-del-ci.py`, `balance-kotlin.py`, `silencios.py`** y el YAML de los dos workflows.

Lo que solo se ve en los equipos: pasar de la v535 a la v536 desde el renglón.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `firebase/funciones/actualizacion.mjs` | Nuevo: la función `app-version` |
| `firebase/funciones/index.js` | Exporta `app-version` |
| `herramientas/armar-firebase.mjs` | Copia la función nueva; `CONVAU_GITHUB_LECTURA` viaja al `.env` |
| `.github/workflows/deploy-firebase.yml` | Pasa el secreto, prueba que la función carga y, ya desplegada, que sin sesión conteste 401 |
| `.github/workflows/build-apk.yml` | Permisos de instalar; versionCode y versionName; «Versión de la app» en el release; el paso del validador |
| `herramientas/actualizacion.mjs` | Nuevo: el validador |
| `native-plugins/nucleo/java/…/Actualizacion.kt` | Nuevo: lo que se decide (JUnit) |
| `native-plugins/nucleo/test/…/ActualizacionTest.kt` | Nuevo: sus 7 pruebas |
| `native-plugins/gala/java/…/ActualizarApp.kt` | Nuevo: preguntar, bajar e instalar |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `ACTUALIZAR` |
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | `tokenDeSesion`: el token de la sesión nativa para el servidor |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` · `hoy/res/layout/hy_hoy_gala.xml` | El renglón `hygActualizar`; revisar al abrir y al volver |
| `native-plugins/ajustes/java/…/DiagnosticoNativo.kt` | «Actualización de la app» en el diagnóstico |
| `native-plugins/nucleo/java/…/LecturaPax.kt` · `test/…/LecturaPaxTest.kt` | La Bluebird de la v535 o posterior: «toca «Actualizar» en Hoy» |
| `PLAN-GALA.md` | §60 |
| `MAPA-DE-LA-APP.md` | La función, el módulo, la pieza de gala, el interruptor y el validador |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v535 |
