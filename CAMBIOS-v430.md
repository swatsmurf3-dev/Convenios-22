# v430 · La app llama al sitio de Netlify magenta-chaja-f4a2b0

Angel: «Cambia la url de netlify, ahora es https://magenta-chaja-f4a2b0.netlify.app/».

## Qué cambia para el gestor

- **Los mensajes vuelven a salir del servidor.** La app llamaba a `cobros2.netlify.app`, que hoy contesta «usage_exceeded»: el plan de Netlify se quedó sin uso.
  - Ese sitio llevaba días sin publicar: la v422 y la v423 tardaron en llegar.
  - Ahora, sin respuesta, el teléfono cae a su motor sin avisar. Solo lo delata la línea de diagnóstico bajo el mensaje, que dice «teléfono» en vez de «servidor».
- **Con el APK v430, todo va a `magenta-chaja-f4a2b0.netlify.app`:**
  - los mensajes (armar-prompt);
  - las lecturas por foto (gemini-proxy);
  - el aviso inmediato de la campana (aviso-ahora).
- **Hay que instalar el APK nuevo.** La dirección viaja dentro del APK: desplegar Netlify no la cambia en el teléfono.

### Lo que se comprobó en el sitio nuevo antes de cambiar

Desde aquí, el 3 de octubre:

| Qué | magenta-chaja-f4a2b0 | cobros2 |
|---|---|---|
| `gemini-proxy` con el modelo de la app (`gemini-3.5-flash-lite`) | Contesta con texto: la llave de Gemini está puesta | `usage_exceeded` |
| `armar-prompt` en modo crudo (el que usa la hoja de Kotlin) | Lo entiende | — |
| El prompt del gestor (ficha, «Visita hoy») | Sale el de `main` | — |
| `aviso-ahora` | HTTP 200 | — |

### Detalles que conviene saber

- **No se borra `cobros2`.** Los gestores que todavía no instalen la v430 lo siguen llamando.
  - Un sitio sin uso del plan revive al cambiar de periodo; uno borrado no vuelve.
  - Hasta entonces, a esos gestores los mensajes les salen del teléfono.
- **Es la quinta mudanza** (`jade-toffee`, `magenta-chaja`, `conveniosuva`, `cobros2` y otra vez `magenta-chaja`). La historia está en el comentario de `SITIO_FUNCIONES` en `www/ia-mensajes.js`.

## Cómo se comprobó

- **Las 25 herramientas de JS del CI, en verde.**
  - `espejo-pendientes` compara la dirección de Kotlin con la de `ia-mensajes.js` y llama a `…/aviso-ahora` en la nueva.
- **`compilar-local.py` en verde (5.4 min):** los mismos pasos que el CI, con las pruebas de Kotlin y la compilación del APK.
- **`node --check`** en `ia-mensajes.js`.

## Qué cambió

| Archivo | Qué |
|---|---|
| `www/ia-mensajes.js` | `SITIO_FUNCIONES` → `https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions`; la historia de los sitios; `BUILD_IA` → v430 |
| `native-plugins/campana/…/PendientesDirectos.kt` | `SITIO_FUNCIONES` igual (de ahí lo toman `MensajeNativo` y `CentroEnvioNativo`) |
| `herramientas/espejo-pendientes.mjs` | La dirección que espera |
| `herramientas/comparar-prompts.mjs` · `gestor-real.mjs` · `www/eval-motor.mjs` | El proxy de las pruebas con el modelo real |
| `MAPA-DE-LA-APP.md` | Qué sitio usa la app y por qué |
| `www/sw.js` | `CACHE` → v430 |
