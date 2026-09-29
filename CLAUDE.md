# Convenios (Conv·AU) — guía para Claude

App de cobranza en campo para gestores. Es una web (`www/`) que se publica en
Netlify y además se empaqueta como APK de Android con Capacitor 6, con varias
pantallas nativas en Kotlin (`native-plugins/`).

## Cómo se trabaja en este proyecto

- Quien lo mantiene trabaja **desde el celular**, sin computadora. Explica en español, claro y
  sin jerga innecesaria. Los pasos que le toque hacer a mano (Firebase, Netlify,
  GitHub) van numerados y concretos.
- Todo el código, comentarios y notas del proyecto están en **español**.
  Mantén ese idioma y el estilo de comentarios largos que explican el *por qué*.
- A veces trae una versión nueva como zip (`Convenios-22-vNNN.zip`) con la raíz
  del repo dentro. Para aplicarla: reemplazar los archivos rastreados por los
  del zip, revisar el `git status` (sobre todo si hay archivos borrados) y
  hacer commit con el mensaje `convau-vNNN`.

## Versiones

Cada versión nueva lleva, siempre juntos:

1. `www/ia-mensajes.js` → `const BUILD_IA = 'build <día>-<mes>-<letra> · vNNN · <resumen> · ...'`
2. `www/sw.js` → `const CACHE = 'convau-vNNN';` (si no cambia, los teléfonos
   siguen con la versión vieja en caché)
3. Un `CAMBIOS-vNNN.md` en la raíz con: qué cambia para el gestor, cómo se
   comprobó, y una tabla «Qué cambió» archivo por archivo. Usa los anteriores
   como modelo.
4. Commit con el mensaje `convau-vNNN`.

El número del APK en Releases (`vN`) es el número de corrida del workflow, no
el de la versión de la app.

## Estructura

| Ruta | Qué es |
|---|---|
| `www/` | La app web completa. `index.html` es el archivo principal (muy grande) |
| `www/ia-*.js` | Generadores de mensajes con Gemini, núcleo de prompts y guardrail |
| `native-plugins/<pantalla>/` | Kotlin y recursos de cada pantalla nativa (`java/`, `res/`, `test/`) |
| `native-plugins/nucleo/` | Lógica Kotlin pura con pruebas unitarias (`test/`) |
| `netlify/functions/` | Funciones de Netlify (`armar-prompt.mjs`, aviso por WhatsApp, etc.) |
| `netlify/lib/` | Módulos compartidos de las funciones |
| `herramientas/` | Comprobaciones propias (`.mjs` con Node, `.py` con Python) |
| `.github/workflows/build-apk.yml` | Compila el APK en GitHub y lo publica en Releases |
| `resources/` | Íconos, splash y atajos de Android |
| `REGLAS-FIREBASE*.txt` | Reglas de seguridad de Firebase para pegar en la consola |

La carpeta `android/` **no existe ni debe subirse**: el workflow la genera en
cada compilación con `npx cap add android` y luego le copia lo de
`native-plugins/`, que tiene un bucle que copia todos los `.kt`.

## Compilación (CI)

- El workflow «Compilar APK» corre **solo con push a `main`** o a mano desde
  Actions. No corre en pull requests.
- Antes de compilar ejecuta las pruebas de Kotlin (`testDebugUnitTest`) y
  varias herramientas de `herramientas/`. Si una falla, no hay APK.
- Si el workflow falla, lee el registro de la corrida, busca la causa real y
  corrígela. No desactives ni te saltes pruebas.
- Al editar `build-apk.yml`, pasa `python3 herramientas/pasos-del-ci.py`: una
  línea de más en un bloque `run:` ya ha tumbado compilaciones enteras.

## Antes de subir un cambio

- `node --check` de cada `.js` / `.mjs` que tocaste.
- Ejecuta las herramientas relacionadas con lo que cambiaste (mira en
  `build-apk.yml` cómo las llama el CI; la mayoría son
  `node herramientas/<nombre>.mjs .` o `python3 herramientas/<nombre>.py`).
- Si cambias una lógica que tiene espejo nativo (`herramientas/espejo-*.mjs`),
  el JS y el Kotlin deben seguir dando lo mismo.
- Cuidado con las fechas: una fecha `AAAA-MM-DD` es un día del calendario en
  hora de México, no un instante UTC (ver `CAMBIOS-v414.md`).

## Netlify

- Publica el contenido de `www/`. Las funciones están en `netlify/functions`.
- `netlify.toml` lista en `included_files` los módulos de `www/` que usa
  `armar-prompt.mjs`. Si agregas un import nuevo ahí, añádelo a esa lista: si
  falta, los generadores caen al respaldo del teléfono sin avisar.
- Cada PR genera una vista previa de Netlify para probar antes del merge.

## Seguridad

- Nunca subas credenciales: `.env`, contraseñas o llaves van en las variables
  de entorno de Netlify, no en el repo (`.gitignore` ya bloquea `*.env`).
- `keystore/debug.keystore` es la firma de depuración fija, a propósito, para
  que cada APK se instale encima del anterior sin borrar datos. No la cambies.

## Git

- La rama principal es `main`. Trabaja en una rama y pásala a `main` con un PR,
  salvo que se pida otra cosa.
- Al pasar a `main` se compila un APK nuevo, así que avísale cuando lo hagas.
