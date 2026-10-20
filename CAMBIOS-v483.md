# v483 · Los mensajes vuelven a los de la v481

Angel (20-oct): «Revisa los mensajes, los modifiqué y creo los empeoré :(».

Sí, empeoraron. Entre el 19 y el 20 de octubre entraron a `main` los «argumentos variados»
(`b482470`), «presión y notas de visita» (`1e26025`) y los «planes de gestión» del PR #60
(`estrategias-cobranza.mjs`). La evaluación que venía con el PR #60 ya lo decía: «todavía no
demuestra suficiente diversidad ni fidelidad para integrarse», y que el PR «debe permanecer en
borrador». Esta versión los retira: el motor de mensajes vuelve a la v481 (`4b158c5`).

## Qué cambia para el gestor

- **Vuelve tu estructura:** lo de su cuenta, las dos salidas (si ya pagó, su comprobante; si no,
  su pago con su monto), la oferta de pasar al final y tu despedida.
- **Se van las razones inventadas y las preguntas que dan por hecha la visita:** «para evitarle un
  traslado innecesario», «revisar lo ocurrido en la cuenta», «¿A qué hora me puede atender el día de
  hoy para su pago?».
- **Lo que sigue rotando, como en la v481:** tus ejemplos, la entrada, la razón para escribir, la
  oferta y la despedida.
- Es del servidor: llega cuando Netlify publique `main`. El APK nuevo solo trae la versión.

## Por qué empeoraron

### Lo que le decían al modelo

Con el caso de todos los días (Visita hoy · Media), el prompt de `main` le decía:

- «En esta versión no solicites comprobante ni desarrolles los dos caminos "si ya pagó / si no"».
- «No escribas el patrón de plantilla "su cuenta me aparece... si ya pagó... si no... puedo
  pasar" como lista mecánica. Convierte el cuerpo en una gestión conversacional concreta».
- «Después de la presentación, abre con UNA pregunta que pueda contestar sí o no… Luego da la
  cuenta y el importe».

Es decir: que no escribiera como tú. «Qué buscas» perdió «Si ya pagó, su comprobante · si no», se
quitó «primero lo de su cuenta y después lo que pides» y el largo bajó de 72–107 a 42–82 palabras.

Los interruptores que traía (`CONVAU_GESTIONES` y `CONVAU_ARGUMENTOS`) no alcanzaban para volver:
apagados, solo 2 de los 46 prompts de la matriz quedaban como en la v481. Seguían la sección «Qué
puedes afirmar», tres líneas nuevas en Suave («…según la acción del plan…») y prohibiciones nuevas
en la revisión.

### Lo que salió, con el modelo real: 20 mensajes, 26 llamadas

Los 10 casos de la ronda 1 (Francisco de lunes a viernes con su memoria, Suave y Alta, y «No sé si
ya pagó» con los tres tonos), con el código de la v481 y con el de `main`:

| Caso | `main` (con el PR #60) |
|---|---|
| Lunes, Media | «Le escribo para pedirle que me avise en cuanto realice su pago para revisar lo ocurrido en la cuenta…». Sin su pago de hoy con su monto ni el comprobante. |
| Martes, Media | «Le escribo para evitarle un traslado innecesario y atender personalmente su cuenta…». «Necesito que hoy me confirme la realización de este pago». |
| Jueves, Media | «Le pido que hoy pueda atender este pago». Sin monto en lo que pide ni comprobante. |
| Viernes, Media | «¿A qué hora me puede atender el día de hoy para su pago?», y al final, de todos modos, «puedo pasar». |
| «No sé si ya pagó», Suave | «Avíseme en cuanto realice su pago para poder revisarlo». Da por hecho que no ha pagado, sin comprobante ni monto; 62 palabras. |
| «No sé si ya pagó», Media | «Atender esto a tiempo le ayuda a evitar un traslado innecesario si desea recibir esa ayuda.» |
| «No sé si ya pagó», Alta | «¿A qué hora podría atenderme hoy para recibir su pago?» y «su abono de hoy». |

Con la v481, los 10 con tu estructura. Por ejemplo, el lunes: «…Le doy seguimiento a la cuenta
*#01-01-09300-1774740*, que todavía me aparece con un atraso de *$1,250*. Como hoy es su día de
pago, quería consultarlo directamente con usted. Si ya realizó su pago, envíeme el comprobante; si
todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Si tiene la disponibilidad de dar algún
abono, puedo pasar a su domicilio a recibirlo. ¡Que tenga buen día!».

## Qué se retiró

- `netlify/lib/estrategias-cobranza.mjs` (los planes de gestión) y, en `prompt-gestor.mjs`,
  `ejemplos-angel.mjs` y `armar-prompt.mjs`, todo lo que entró desde la v481: vuelven al contenido
  de `4b158c5`. `netlify.toml` deja de incluir el módulo.
- Las pruebas de esas capas (`argumentos-cobranza`, `variacion-cobranza`, `gestion-cobranza`,
  `regresion-variedad-cobranza` y `cobranza-chips-integral`) y el workflow que las corría
  (`.github/workflows/pruebas-cobranza.yml`).
- Las pruebas que el PR #60 había adaptado (`ejemplos-angel`, `tono-presion`, `cobro-v464`,
  `campana-v478` y `campana-v481`) vuelven a como estaban en la v481.

Se quedan, como registro o herramienta: `evaluaciones/`, `CAMBIOS-PR60.md` (con una nota de que se
retiró), `herramientas/evaluacion-real-cobranza.mjs` y `herramientas/cobranza-netlify-real.mjs`
(sondas manuales con el modelo real) y la regla de la v482 en `nota-del-gestor`, que no estorba. El
código retirado sigue en la historia de git (`ee17d9d`).

## Cómo se comprobó

- **Los prompts:** los 46 de la matriz de `cierre-v477` (tonos, situaciones, horas, extensiones,
  chips y notas), iguales a los de la v481 byte por byte (system, user, revisión y palancas).
- **El servidor completo, en simulado:** los 10 casos de la ronda 1, con la memoria de un día para
  otro, iguales a la v481 (texto, revisión, banco, arreglo y número de llamadas).
- **La memoria que dejó el PR #60** (`gestor-gestion:`, `gestor-argumento:` y el `.va` en
  `angel-ej:`): con ella, el prompt y la revisión salen iguales que sin ella, y esas marcas
  desaparecen en el siguiente mensaje.
- **Con el modelo real:** la comparación de arriba (20 mensajes, 26 llamadas). Como los prompts son
  los de la v481 byte por byte, lo de la v481 es lo que dará la v483.
- **Los 37 pasos node del CI dan rc=0.** Con `CONVAU_CIERRE=apagado`, 35: `campana-v478` y
  `campana-v481` fallan igual en la v481 y en `main` (comparan con el cierre encendido; en el CI
  corren encendidas).
- **`compilar-local.py` en verde:** 10,6 min, con las pruebas de Kotlin, los pasos `cierre-v477`,
  `campana-v478` y `campana-v481`, y el APK. `pasos-del-ci.py` en verde (67 bloques run) y
  `node --check` en el JS que cambió.
- **Con la historia de git, comparada con `main`:**
  - vuelven a pasar `tono-presion`, `cobro-v464`, `requerido-v466`, `no-contesta-v467` y
    `cierre-v477`, que en `main` fallaban: el PR #60 rompía «apagado = la versión anterior byte por
    byte» de la v460, la v461, la v465, la v466 y la v467 (en Suave, sobre todo);
  - `armar-final` en verde;
  - las seis preexistentes (`banco-angel`, `ejemplos-angel`, `recados-banco`, `nota-del-gestor`,
    `entrada-cruda` y `neg-libre-servidor`) fallan en los mismos casos que en la v467; en `main`,
    cuatro fallaban distinto.

## Límites y lo que no trae

- **Si lo que buscabas era más variedad**, eso queda pendiente y va aparte, sin tocar tu estructura:
  hoy ya rotan tus ejemplos, la entrada, la razón, la oferta y la despedida.
- Lo de «No sé si ya pagó» con Alta y la nota «no quiere que pases» («Sin presionar» en lo que busca)
  sigue como antes (`CAMBIOS-v477.md`).

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` · `netlify/lib/ejemplos-angel.mjs` · `netlify/functions/armar-prompt.mjs` · `netlify.toml` | Vuelven a la v481 (`4b158c5`) |
| `netlify/lib/estrategias-cobranza.mjs` | Se retira |
| `herramientas/argumentos-cobranza.mjs` · `variacion-cobranza.mjs` · `gestion-cobranza.mjs` · `regresion-variedad-cobranza.mjs` · `cobranza-chips-integral.mjs` · `.github/workflows/pruebas-cobranza.yml` | Se retiran |
| `herramientas/ejemplos-angel.mjs` · `tono-presion.mjs` · `cobro-v464.mjs` · `campana-v478.mjs` · `campana-v481.mjs` | Vuelven a la v481 |
| `herramientas/nota-del-gestor.mjs` | Comentario: la regla de la v482 se queda |
| `CAMBIOS-PR60.md` | Nota: se retiró en la v483 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla «Su estructura es su voz, no una plantilla», el mapa y el plan |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v483 |
