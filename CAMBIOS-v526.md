# v526 · Las funciones se mudan a Firebase (Netlify de respaldo) y se retiran los avisos por WhatsApp

Angel: «Lo que me duele son los créditos que a cada rato terminan en Netlify»; «Los avisos de cada hora
quítalos, no los necesito, haz todos los cambios de una vez».

En su cuenta, Netlify estaba en el plan gratis (300 créditos al mes, con tope duro: al acabarse se pausa
el sitio). Cada despliegue a producción cuesta 15 créditos y en noviembre iban 28 merges a `main`
(≈ 420 créditos); el uso de la app (318 llamadas de armar-prompt en un día de pruebas) son ≈ 3 al día.
En Firebase desplegar no se cobra y ese uso cabe en el nivel gratis de Blaze.

## Qué cambia para el gestor

- **Nada a la vista.** Los mensajes salen igual: mismo prompt, misma revisión, mismo banco. Lo que cambia
  es dónde corre el servidor: primero Firebase y, si Firebase no contesta, Netlify como hasta hoy.
- Cuando el mensaje lo escribió Firebase, el diagnóstico termina con **«servidor: Firebase»**. Si no dice
  eso, lo escribió Netlify (el respaldo). En Ajustes → Permisos, la hoja Mensaje dice en `servidor` qué
  pasó la última vez («Firebase · HTTP 200» o «Netlify (respaldo: Firebase HTTP 404)»).
- **Ya no llega el aviso por WhatsApp** de los compromisos de hoy (el de cada hora, el que llegaba al
  guardar y la prueba). Las notificaciones del teléfono de los compromisos siguen igual.

## Lo que hace Angel una sola vez (sin esto la app sigue con Netlify, sin fallar)

1. **Firebase, proyecto `ruta-angel` → pasar a Blaze** (ya está) y poner una alerta de presupuesto
   de $5 (Google Cloud → Facturación → Presupuestos y alertas). La alerta avisa; no corta.
2. **Google Cloud → IAM y administración → Cuentas de servicio** (proyecto `ruta-angel`): crear una
   llamada `despliegue-github`, con el rol **Propietario**, y en su pestaña Claves → Agregar clave → JSON.
   Se descarga un archivo.
3. **GitHub → el repo → Settings → Secrets and variables → Actions:**
   - Secretos: `FIREBASE_CUENTA_SERVICIO` (el contenido completo del JSON), `OPENAI_API_KEY`,
     `GEMINI_API_KEY`.
   - Variable (o secreto): `CONVAU_OPENAI_MODELO`, con el mismo valor que en Netlify. Las otras tres
     traen su valor por omisión en el workflow (`CONVAU_MODELO=openai`, `CONVAU_OPENAI_SOLO=angel`,
     `CONVAU_OPENAI_ESFUERZO=none`); si se ponen en GitHub, mandan las de GitHub.
4. **GitHub → Actions → «Desplegar funciones a Firebase» → Run workflow.** Si sale en verde, el último
   paso ya probó que armar-prompt contesta en Firebase.

Las llaves solo van de su teléfono a GitHub. El workflow las pone en la función y borra el archivo al
terminar; ningún paso las imprime.

## Cómo funciona

- `firebase/funciones/index.js` traduce la petición de Firebase al `event` de Netlify y llama al MISMO
  handler de `netlify/functions/`. No hay una segunda copia de la lógica.
- `herramientas/armar-firebase.mjs` arma `firebase/armado/` (no se sube al repo) con esos archivos,
  `netlify/lib/` y los `www/` de `included_files` (de `netlify.toml`: una sola lista).
- `deploy-firebase.yml` corre con cada push a `main` que toque el servidor, y a mano. Antes de subir revisa
  la cuenta de servicio y que las funciones carguen; después prueba armar-prompt en vivo.
- El teléfono (JS: `www/servidor-funciones.js`; Kotlin: `ServidorFunciones.kt`) llama a Firebase y repite
  en Netlify solo si Firebase no está: 404 (todavía no se despliega), 401/403, sin conexión, o 502–504 sin
  el JSON de la función. Un error de la función (la cuota, una llave) no se repite: diría lo mismo. Un tope
  vencido tampoco. Interruptor `USAR_FIREBASE` (en `false`, todo a Netlify como en la v525).
- El reloj propio de armar-prompt sigue en 8,5 s. Firebase permite 60 s, pero la hoja del teléfono
  espera 15 s y el respaldo es Netlify (10 s). Subirlo para que quepa el esfuerzo `low` de OpenAI es otra
  decisión: el gestor esperaría más en la calle.
- `concurrency 1` (una petición por instancia, como en Netlify), 1 GiB, `maxInstances 10` (tope de gasto).

## Cómo se comprobó

- **Emulador de Firebase** (firebase-tools 15.33.0) con el armado: carga `armar-prompt` y `gemini-proxy`;
  el preflight contesta 204 con CORS; sin llave, el error con su formato; un prompt de escaneo completo; un
  lote de 8 clientes de cobranza arma el prompt maestro entero (sin llaves no escribe: es lo esperado).
  Así se encontró que un export llamado `'armar-prompt'` no lo encuentra el runtime: va como grupo
  (`armar.prompt`).
- La dirección de Firebase hoy contesta **404** (aún no hay funciones): es justo el caso que manda a Netlify.
- `herramientas/servidor-funciones.mjs` (nuevo, en el CI): mismas direcciones e interruptor en JS y Kotlin,
  la misma regla del respaldo que `ServidorFuncionesTest.kt`, el proyecto de `.firebaserc`, lo que exporta
  `index.js`, ninguna llamada al servidor sin respaldo, y `fetchFunciones` de verdad (404 y sin conexión →
  Netlify; 200, 429 de la función y tope vencido → no). `--negativo`: cada rotura se detecta.
- `ServidorFuncionesTest.kt` (JUnit): la dirección de respaldo, cuándo se pasa y cuándo no, lo anotado.
- Los 39 validadores node en verde (`espejo-pendientes` y `gestores-de-acuerdo` ajustados a que ya no hay
  timbre ni listas del servidor; `espejo-pendientes` conserva su fallo conocido de «Permisos», que ya
  estaba en la v525). `openai.mjs` (30), `prompt-maestro.mjs`.
- `compilar-local.py`: los mismos pasos que el CI, con Kotlin.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `firebase/firebase.json` · `.firebaserc` · `funciones/index.js` · `funciones/package.json` | Nuevos: las funciones en Firebase sobre los handlers de Netlify |
| `herramientas/armar-firebase.mjs` | Nuevo: arma `firebase/armado/` (y su `.env` en el CI) |
| `.github/workflows/deploy-firebase.yml` | Nuevo: despliega a Firebase y prueba en vivo |
| `.github/workflows/build-apk.yml` | Paso «Validar el servidor de funciones» |
| `www/servidor-funciones.js` | Nuevo: `SITIO_FIREBASE`, `SITIO_NETLIFY`, `fetchFunciones`, `pasarAlRespaldo`, `USAR_FIREBASE` |
| `www/ia-mensajes.js` · `ia-shared.js` · `centro-envio.js` · `sw.js` | Las llamadas al servidor pasan por `fetchFunciones`; `SITIO_FUNCIONES` viene de `servidor-funciones.js`; el módulo en la caché; `BUILD_IA` y `CACHE` a v526 |
| `native-plugins/nucleo/.../ServidorFunciones.kt` · `test/.../ServidorFuncionesTest.kt` | Nuevos: lo mismo en Kotlin, con JUnit |
| `MensajeNativo.kt` · `EscaneoAltaNativo.kt` · `CentroEnvioNativo.kt` | `post` prueba Firebase y repite en Netlify si no está; `servidor` en Ajustes → Permisos |
| `netlify/functions/armar-prompt.mjs` · `gemini-proxy.js` · `netlify/lib/openai.mjs` | «servidor: Firebase» al final del diagnóstico en Firebase; los avisos de llave faltante dicen dónde ponerla |
| `netlify/functions/aviso-*.mjs` · `netlify/lib/{callmebot,firebase-lectura,texto-aviso,repartir}.mjs` | Borrados (avisos por WhatsApp) |
| `netlify.toml` | Sin el reloj de cada hora ni esas librerías en `included_files` |
| `www/compromisos.js` · `PendientesDirectos.kt` | Sin el timbre de `aviso-ahora` |
| `herramientas/espejo-pendientes.mjs` · `gestores-de-acuerdo.mjs` | Comprueban que el timbre y las listas del servidor no regresen |
| `herramientas/servidor-funciones.mjs` | Nuevo validador |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` · `.gitignore` | §0, §4, §9, §14; el mapa; `firebase/armado/` ignorada |

Necesita APK nuevo (JS y Kotlin). En Netlify se pueden quitar las variables del aviso (`CMB_*`, `FB_*`,
`AVISO_TOKEN`); las demás se quedan para el respaldo.
