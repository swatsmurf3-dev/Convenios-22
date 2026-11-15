# v527 · Las funciones van al proyecto de Blaze (convenios-514814)

El primer despliegue de la v526 se detuvo antes de subir nada: «La cuenta de servicio es del proyecto
convenios-514814, no de ruta-angel». Angel: «Ese es el proyecto correcto, es el que tiene mi plan Blaze».

Las funciones no leen ni escriben la base de ningún gestor (reciben del teléfono todo lo que necesitan),
así que pueden vivir en un proyecto aparte. Las bases de los gestores (ruta-angel y las demás) no cambian.

## Qué cambia para el gestor

- Nada a la vista. Con este APK, el teléfono llama a las funciones en `convenios-514814` y, si no
  contestan, a Netlify como siempre. El APK de la v526 apuntaba a ruta-angel: funciona, pero siempre por
  Netlify.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `firebase/.firebaserc` | El proyecto: `convenios-514814` |
| `www/servidor-funciones.js` · `ServidorFunciones.kt` | `SITIO_FIREBASE` = `https://us-central1-convenios-514814.cloudfunctions.net` |
| `.github/workflows/deploy-firebase.yml` | El proyecto sale de `firebase/.firebaserc` (la revisión de la cuenta, el despliegue y la prueba en vivo): una sola línea que cambiar |
| `herramientas/servidor-funciones.mjs` | La prueba negativa ya no depende del nombre del proyecto |
| `firebase/funciones/index.js` · `armar-firebase.mjs` · `armar-prompt.mjs` · `CLAUDE.md` · `MAPA-DE-LA-APP.md` | Los comentarios dicen el proyecto |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v527 |

## Cómo se comprobó

- `servidor-funciones.mjs` (15) y `--negativo`: el proyecto de `.firebaserc` coincide con la dirección de
  JS y Kotlin.
- `compilar-local.py`.

Necesita APK nuevo.
