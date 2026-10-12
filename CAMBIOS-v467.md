# v467 · «No contesta» sale solo de tu nota

Angel preguntó cómo registra la app los intentos. Revisando eso salió esto: la app trataba como «no
contesta» a casi todos sus clientes desde el segundo mensaje del mes. Se le propuso que eso saliera
solo de su nota y contestó: «Sí, mételo en la v467».

## Qué cambia para el gestor

### Hasta la v466

- Si en los últimos 30 días le habías mandado **2 o más mensajes** desde la hoja a ese número, la app
  trataba al cliente como «no contesta».
- Pero la app casi nunca se entera de que el cliente contestó. Solo lo sabe cuando usas **Negociar**
  y pegas lo que te dijo. Si le contestas directo en WhatsApp, para la app sigue sin respuesta.
- Como les escribes cada semana, desde el segundo mensaje del mes casi todos tus clientes quedaban
  como «no contesta», aunque te contestaran y pagaran. Con eso:
  - a la IA se le decía «No contestó tus últimos mensajes: no se lo reclames ni los cuentes; que sea
    fácil contestarte», y no era cierto;
  - se perdía lo que tu nota dice de su buen trato («siempre cumple», «muy amable»);
  - se perdía «Como me pidió, le escribo…» si tu nota dice que él pidió que le escribieras;
  - al que batalla para pagar se le trataba como «no contesta» en lugar de «le cuesta pagar»;
  - «🗣️ Saber qué pasó» abría con «le escribo de nuevo por su crédito».

### Desde la v467

- **«No contesta» sale solo de tu nota:** «no contestó», «no contestó los de ayer», «lleva 3 sin
  abrir», «no me contestó la última vez».
- Si la nota trae el día («no contestó el lunes»), el mensaje puede decirlo una vez: «le escribí el
  lunes…», sin reclamárselo.
- Sin eso en la nota, el mensaje sale normal, con el buen trato y «Como me pidió» cuando tu nota los
  trae.

### Lo que no cambia

- **El segundo mensaje del día:** si hoy ya le mandaste el primero con su cuenta y pasaron 20 minutos
  o más, sale como tus «Segundos mensajes» («Solo vuelvo a escribirle porque hace un momento le dejé
  mensaje…»). Con menos de 20 minutos sale como primero.
- **Los intentos de Hoy y de la ficha** (los 3 días de descanso, «Último intento: …», el historial)
  son otra cosa y siguen igual.
- **La memoria de mensajes** sigue igual: la IA la usa para no repetirse. También sigue contando los
  mensajes sin respuesta, por si hay que apagar la v467.

### Cómo llega

- **Es del servidor:** llega cuando Netlify publique `main`. El APK nuevo solo trae la versión
  (`BUILD_IA` y `CACHE`).
- **Interruptor:** `CONVAU_NOCONTESTA=apagado` (o `NO_CONTESTA_DE_LA_NOTA` en `false`) deja la v466
  tal cual. Comprobado: la v466 byte por byte en 42 prompts.

## Cómo se comprobó

### La prueba nueva: `herramientas/no-contesta-v467.mjs` (en el CI)

26 comprobaciones sin errores (28 con la historia de git):

- **A · la regla:**
  - con 2, 3 o 12 mensajes «sin respuesta» en la memoria, el cliente es «normal», en la ficha y en
    el número libre;
  - con la nota («no contestó los de ayer», «lleva 3 sin abrir», «No me contestó la última vez»),
    «no contesta», con o sin memoria;
  - «se molesta cuando le escribo» sigue ganando, y el que batalla para pagar es «le cuesta pagar».
- **B · el prompt con sus ejemplos** (18 prompts por el servidor: Suave, Media y Alta; Visita y «No
  sé si ya pagó»; 2, 3 y 12 en la memoria):
  - ningún «No contestó…» ni «que sea fácil contestarte»;
  - el prompt, el user y la revisión son los mismos, byte por byte, que sin el conteo de la memoria
    (y el mismo caso dos veces da lo mismo: no hay azar que tape la comparación).
- **C · la nota sí lo dice:** «no contestó los de ayer» → «Le escribiste ayer: puedes decirlo una
  vez…»; «No me contestó la última vez» → «No contestó tus últimos mensajes…».
- **D · lo que la memoria tapaba:** con 2 en la memoria, «Lo que sabes de él…» (la nota «siempre
  cumple, es buen cliente») y «Como me pidió, le escribo…» (la nota «Me pidió contactarla hoy») se
  quedan.
- **E · el segundo mensaje del día:** con el primero de hace 30 min, segundo mensaje; con el de hace
  10, primero.
- **F · el interruptor:**
  - con `CONVAU_NOCONTESTA=apagado`, A, B y D salen rojo (9 comprobaciones): la memoria vuelve a
    hacer «no contesta»;
  - en la matriz (42 prompts), apagado vuelve «No contestó tus últimos mensajes» en los 9 con 2, 3 o
    12 en la memoria;
  - encendido no cambia nada en los 15 donde no aplica (sin memoria, contestó, la nota ya lo dice,
    el segundo mensaje del día) y cambia en los 21 donde aplicaba;
  - con la historia de git, apagado = la v466 (`717cf4d`) byte por byte en los 42.
- **Sobre la v466 limpia, la prueba sale rojo:** F (1) y, forzando A, B y D, 9.

### Lo que la prueba encontró

- **«🗣️ Saber qué pasó» también cambia.** Con 2 en la memoria, la v466 le decía a la IA «No contestó
  tus últimos mensajes» y abría con «le escribo de nuevo por su crédito». Ahora dice «Contesta normal»
  y abre con el saludo.
- **La notificación formal** solo cambia en la revisión: el tipo de cliente que lleva anotado.

### Las pruebas que ya había

- `prompt-gestor-prueba`: los dos casos de la memoria (la ficha y el número libre) esperan «normal»
  con la v467 y «no contesta» apagada. 206 comprobaciones, encendido y apagado.

### Los pasos del CI

- **Los 33 pasos node de siempre dan rc=0 con la v467 encendida**, y la prueba nueva da 26/0.
- **Con `CONVAU_NOCONTESTA=apagado`, los 34 (con la nueva) dan rc=0.**
- `pasos-del-ci.py` en verde (62 bloques run) y el YAML se lee bien.
- `node --check` en todo el JS que cambió (los de `www/` como `.mjs`), y `armar-prompt` importa.
- **`compilar-local.py` en verde:** 8,4 min, con las pruebas de Kotlin (125 s), el paso nuevo y el
  APK.
  - Un primer intento se detuvo en el paso nuevo («Cannot find module»): se corrió antes del commit
    y `compilar-local` copia solo lo que git conoce (`git ls-files`).
  - Hasta ahí todo había pasado, también las pruebas de Kotlin.

### Con la historia de git (fuera del CI)

- `no-contesta-v467` 28/0: apagado = la v466 byte por byte.
- `requerido-v466` 41/0 y `tono-presion` 59/0.
- `cobro-v464` y `armar-final` en verde.
- **Preexistentes, no de esta versión:** fallan igual, en los mismos casos, que en la v466:
  - `banco-angel` contra la v431 (2);
  - `ejemplos-angel` contra la v459 (1);
  - `recados-banco` contra la anterior al banco de recados (2);
  - `nota-del-gestor` contra la v429 (1);
  - `entrada-cruda` (9) y `neg-libre-servidor` (10) contra `5da6a4f`.

  El CI las salta con `--sin-historia`.

## Lo que no se probó

- **Con el modelo real, nada:** los 50 mensajes autorizados ya se usaron. El cambio quita una línea
  del prompt («No contestó…») y devuelve las dos que la memoria tapaba (el buen trato y «Como me
  pidió»). Todo lo demás es igual byte por byte, comprobado.

## Límites

- **Si de verdad no contesta y tu nota no lo dice, el mensaje sale normal.** Para que lo trate como
  «no contesta», ponlo en la nota: «no contestó», «no contestó el lunes», «lleva 3 sin abrir».
- **El segundo mensaje del día sigue suponiendo que no contestó.** Si te contestó, lo normal es que
  uses Negociar o le respondas tú, así que casi no falla.

## Lo que no trae

- **Los tonos nuevos de Media y Alta** esperan a que Angel escoja las formas.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptor `NO_CONTESTA_DE_LA_NOTA`; en `casoGestorIA`, «no contesta» solo de la nota (`notaDiceSilencioIA`), ya no de `memoria.sinRespuesta` |
| `www/ia-entrada.js` | Solo el comentario de `sinRespuesta`: sigue viajando, para el interruptor apagado |
| `herramientas/no-contesta-v467.mjs` | Nueva (en el CI) |
| `herramientas/prompt-gestor-prueba.mjs` | Espera la v467 encendida y la v466 apagada |
| `.github/workflows/build-apk.yml` | Paso `no-contesta-v467` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v467 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla nueva, el mapa y el plan |
