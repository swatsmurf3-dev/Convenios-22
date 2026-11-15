# v527 · Las funciones van al proyecto de Blaze (convenios-514814)

El primer despliegue de la v526 se detuvo antes de subir nada: «La cuenta de servicio es del proyecto
convenios-514814, no de ruta-angel». Angel: «Ese es el proyecto correcto, es el que tiene mi plan Blaze».

Las funciones no leen ni escriben la base de ningún gestor (reciben del teléfono todo lo que necesitan),
así que pueden vivir en un proyecto aparte. Las bases de los gestores (ruta-angel y las demás) no cambian.

Y Angel: «No usaré Gemini, aquí usaré OpenAI». En Firebase no hay llave de Gemini a propósito.

## Qué cambia para el gestor

- Nada a la vista. Con este APK, el teléfono llama a las funciones en `convenios-514814` y, si no
  contestan, a Netlify como siempre. El APK de la v526 apuntaba a ruta-angel: funciona, pero siempre por
  Netlify.
- **Firebase escribe con OpenAI tus mensajes de cobro** (el prompt maestro). Todo lo que necesita Gemini (los
  mensajes de los otros gestores, los recados, el comprobante, «Saber qué pasó», la notificación, leer las fotos)
  Firebase lo contesta con «esto lo escribe Netlify» y el teléfono lo repite solo en Netlify, que sigue con
  Gemini. Si OpenAI falla en Firebase, sale tu ejemplo del banco (ahí no hay Gemini para el respaldo).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `firebase/.firebaserc` | El proyecto: `convenios-514814` |
| `www/servidor-funciones.js` · `ServidorFunciones.kt` | `SITIO_FIREBASE` = `https://us-central1-convenios-514814.cloudfunctions.net` |
| `.github/workflows/deploy-firebase.yml` | El proyecto sale de `firebase/.firebaserc` (la revisión de la cuenta, el despliegue y la prueba en vivo): una sola línea que cambiar |
| `herramientas/servidor-funciones.mjs` | La prueba negativa ya no depende del nombre del proyecto; comprueba `respaldo: 'netlify'` en las dos funciones y en el teléfono |
| `netlify/functions/armar-prompt.mjs` | Sin `GEMINI_API_KEY` en Firebase: el cobro de OpenAI sigue (sin llamar a Gemini; si OpenAI falla, el banco); lo demás, 503 con `respaldo: 'netlify'` (`sinGeminiAqui`, `respuestaSinGemini`) |
| `netlify/functions/gemini-proxy.js` | En Firebase sin llave: 503 con `respaldo: 'netlify'` |
| `www/servidor-funciones.js` · `ServidorFunciones.kt` (+ JUnit) · `MensajeNativo.kt` · `EscaneoAltaNativo.kt` · `CentroEnvioNativo.kt` | `respaldo: 'netlify'` en el JSON de la función manda a Netlify; en Ajustes, «Netlify (respaldo: Firebase sin Gemini)» |
| `.github/workflows/deploy-firebase.yml` | Activa las APIs y agrega Firebase al proyecto si no lo tiene (lo encontró así: era de Google Cloud) |
| `firebase/funciones/index.js` · `armar-firebase.mjs` · `armar-prompt.mjs` · `CLAUDE.md` · `MAPA-DE-LA-APP.md` | Los comentarios dicen el proyecto |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v527 |

## Cómo se comprobó

- Despliegue real a `convenios-514814`: el workflow activó las APIs, le agregó Firebase al proyecto, creó
  `armar-prompt` y `gemini-proxy` y la prueba en vivo contestó (OPTIONS 204, POST 200).
- `armar-prompt` como en Firebase (K_SERVICE) sin llave de Gemini: Angel con OpenAI → llama solo a OpenAI (con
  una llave falsa, sale el banco; nunca a Gemini); otro gestor → 503 con `respaldo: 'netlify'` sin llamar a nadie.
  `gemini-proxy` → 503 con `respaldo: 'netlify'`.

- `servidor-funciones.mjs` (15) y `--negativo`: el proyecto de `.firebaserc` coincide con la dirección de
  JS y Kotlin.
- `compilar-local.py`.

Necesita APK nuevo.
