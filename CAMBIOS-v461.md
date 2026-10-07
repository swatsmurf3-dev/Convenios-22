# v461 · Presión cambia el tono

Angel (7-oct): «Los mensajes literalmente son los mismos de mis ejemplos siempre, aunque cambie chip
a suave media o alta, el tono jamás cambia, en lugar de variacion solo usa mis ejemplos y no es lo
que quiero».

Por qué salía así:
- **La v460 no llegó a producción.** Netlify construyó `main` con la v460: la sirve
  `main--magenta-chaja-f4a2b0.netlify.app`. Pero no la publicó en `magenta-chaja-f4a2b0.netlify.app`,
  que es la que usa el teléfono.
  - Ahí sigue el código de antes: Suave y Media salen del banco, es decir, sus 60 mensajes tal cual
    y sin IA.
  - Alta sale con el prompt de la v459.
  - Lo comprobó `solo_prompt`, que no llama al modelo: producción da «BANCO · p29»; la rama `main`,
    el prompt de la v460.
- **Aun publicada, la v460 no cambiaba el tono.** Sus 60 mensajes tienen un solo tono, el
  consultivo: «no quisiera llegar dando por hecho…», «quizá ya realizó algún pago», «dígame qué
  posibilidad tiene».
  - El prompt le pedía al modelo «su misma manera y su misma idea».
  - Con Suave solo agregaba «Tono cálido»; con Media, nada; con Alta, la consecuencia.
  - Suave y Media daban el mismo prompt salvo una línea, sin contar los ejemplos. La herramienta
    nueva lo deja como prueba negativa.

## Qué cambia para el gestor

- **Cada chip suena distinto:**
  - **Suave:** como sus ejemplos o más cálido. Le pregunta cómo está y pide sin prisa, con una
    pregunta abierta: que el cliente le diga qué puede y cuándo. Nunca «es importante que», «necesito
    que» ni «sin falta».
  - **Media:** su voz, al grano. Después de lo de la cuenta va a lo que pide: el comprobante si ya
    pagó y, si no, su abono de hoy, pasando a su domicilio. No explica por qué escribe antes de pasar
    ni dice que a lo mejor ya pagó. Una o dos oraciones menos que sus ejemplos.
  - **Alta:** firme y con respeto. «Es importante que hoy quede su abono», «Necesito que hoy…» o «Le
    pido que hoy…» (la app rota la frase), sin rodeos, más la consecuencia real si la escogió. Al que
    le molesta que le escriban o le cuesta pagar no se le exige la firmeza.
- **Sus ejemplos dan la voz, no el tono:** cómo saluda, cómo se presenta, sus palabras y cómo se
  despide. El modelo ya no copia «su misma idea».
- **Más variedad entre mensajes.** El orden del primer mensaje lo escoge la app y cambia en cada
  generación:
  - primero la cuenta;
  - primero dónde anda o cuándo pasa (con día fijo, solo cuándo pasa);
  - con Suave, primero cómo ha estado;
  - con Media y Alta, la cuenta y lo que pide en una sola oración.
  - Cada orden va solo donde no choca: en «No sé si ya pagó» el comprobante va primero, y en Corto
    no cabe todo. Con el sugerido o lo autorizado, eso va en su propia oración. Si la entrada ya
    pregunta cómo está, no se pregunta otra vez.
- **Con Media y Alta, la IA ve solo los ejemplos que van con ese tono.** Quedan fuera los que dudan
  del atraso, dejan salida o explican por qué escribe antes de pasar. Media ve 12 de los 30 primeros
  mensajes; Alta, 8. Con Suave ve los 30.
- **«No sé si ya pagó»:** la duda es la premisa, así que Media sí puede decir que quizá ya pagó.
  Explicar por qué escribe antes de pasar sigue fuera.
- **La nota manda sobre el chip, salvo con Alta.** Si la nota dice algo delicado (hospital,
  fallecimiento…) o que es buen cliente, Suave y Media escriben como Suave («Como pide tu nota»). Así
  era en la v459.
- **Nada cambia** en los recados a referencias, el comprobante, la notificación formal, «Saber qué
  pasó» ni las «Líneas exactas».

## Para que llegue

Es solo servidor: llega con el despliegue de Netlify (magenta-chaja-f4a2b0) y **no hace falta instalar
el APK**. El APK nuevo solo sube `BUILD_IA` y `CACHE`.

Pero Netlify tiene que **publicar** `main` en producción, y con la v460 no lo hizo. En Netlify → sitio
magenta-chaja-f4a2b0 → Deploys:
- si arriba dice que la publicación automática está detenida, «Start auto publishing»;
- si el deploy de `main` más reciente no está publicado, abrirlo y «Publish deploy».

## Interruptor

`TONO_POR_PRESION` en `netlify/lib/prompt-gestor.mjs`. Se apaga sin commit con `CONVAU_TONO=apagado`
en las variables de Netlify (y volver a desplegar). Apagado, todo queda igual que en la v460, byte por
byte en 66 casos.

## Decisiones

- **Sus ejemplos son Suave.** Los 60 tienen el tono consultivo. Media y Alta toman de ellos solo la
  voz.
- **El tono va después de los ejemplos**, en su propia sección («manda sobre los ejemplos»):
  posicional y concreto (CLAUDE.md §11).
- **Sin «qué posibilidad tiene» escrito en el prompt.** Con esa frase en el prompt, el modelo la
  copiaba en el 68 % de los mensajes; él la usa en el 15 %. Suave lo pide con otras palabras.
- **La revisión mide el tono**, no solo el prompt:
  - Suave rechaza la urgencia.
  - Media rechaza la duda (fuera de «No sé si ya pagó») y las explicaciones de sus ejemplos.
  - Alta rechaza las explicaciones y exige la firmeza, salvo con el que se molesta.
  - Cada rechazo dice qué casó, para que la segunda vuelta sepa qué cambiar.
- **El orden lo escoge JS** (JS calcula, CLAUDE.md §1) a partir de los ejemplos que vio y del
  cliente. No va en el seguimiento ni cuando pidió que le escribiera, porque eso va al empezar. Con
  la nota que no deja decir que anda en su visita, tampoco va «primero dónde anda» (salvo Alta, donde
  manda el chip, como en la v460).
- **Con Alta en «No sé si ya pagó» sale Media**, como antes: esa situación no lleva Presión Alta
  (`resolverSituacionV2` la encaja).
- `CLAUDE.md` §11 anota la regla: «Presión cambia el tono».

## Cómo se comprobó

- `herramientas/tono-presion.mjs` (nueva, con paso propio en el CI): 48 comprobaciones, 0 problemas.
  - **El prompt:** 22 casos × 3 chips. El tono sale después de los ejemplos y es el del chip o el de
    la nota. «Qué buscas» cambia con el chip. Ningún «su misma idea». No se contradicen Detallado ni
    lo que pide la nota, el sugerido o el PAX. Las tres secciones de tono son distintas en toda la
    matriz.
  - **El orden:** en 40 clientes, cada chip usa al menos dos órdenes y solo los suyos. «Pregunta»
    nunca va al que se molesta y «primero dónde anda» nunca va con la nota que lo impide. Sin orden en
    el seguimiento.
  - **Los ejemplos:** con Media, ninguno con duda ni salida en 30 clientes; con Suave sí salen. La
    rotación de Media y Alta al mismo cliente no da dos seguidas iguales y no repite dentro de una
    vuelta.
  - **La revisión:**
    - Un mensaje neutro pasa Suave y Media y cae en Alta.
    - Con «Es importante que hoy quede su abono», cae en Suave.
    - Con «quizá ya realizó algún pago» o «no quisiera llegar dando por hecho», pasa Suave y cae en
      Media y Alta.
    - En «No sé si ya pagó», la duda pasa en Media.
  - **Lo que encontró la revisión de los prompts (r2):** un revisor leyó 60 prompts (20 casos × 3
    chips) buscando instrucciones que chocan. Cada hallazgo confirmado tiene su comprobación (13), y
    las 13 salen en rojo sobre el código de antes del arreglo:
    - el orden contra «No sé si ya pagó», el sugerido, el PAX, Corto y la entrada que ya pregunta;
    - Detallado con Media pedía «puede que todavía no se refleje», lo que el tono prohíbe;
    - Alta exigía firmeza al que le molesta o le cuesta pagar;
    - la frase de la firmeza era una sola y se iba a calcar;
    - Suave pedía «cuándo» con el día ya fijo, y su corrección sugería «qué posibilidad tiene»;
    - «No necesito que…» (s22) contaba como urgencia.
  - **Interruptor:** apagado es la v460 byte por byte en 66 casos (system, user y revisión).
  - **Negativas:**
    - La v460 no tiene la sección del tono, y en ella Suave y Media difieren en una sola línea.
    - Sin la regla del tono, la duda pasaría en Media.
    - Encendido, Suave y Media difieren en 6 líneas.
- `herramientas/ejemplos-angel.mjs`: 270/0. La mecánica de la v460 (rotación, reparto, calco, su
  vocabulario, respaldo) ahora se prueba con Suave, que enseña los 30 ejemplos. La matriz de chips va
  con los tres. El obediente agrega la firmeza que pide Alta.
- Los pasos node del CI dan rc=0 con el tono encendido y apagado (`CONVAU_TONO=apagado`).
- Sin llamadas al modelo. **No se probó con Gemini real**: los 100 mensajes autorizados se gastaron
  en la v460.

## Límites

- **Sin prueba con el modelo real.** Hace falta ver mensajes de verdad con los tres chips.
- **Media y Alta ven menos ejemplos**: 12 y 8 primeros mensajes, de los que al señor le sirven 9 y 7.
  La variedad de la voz baja; la del orden y el tono sube.
- **La nota delicada o de buen cliente hace Suave a Media.** Si Angel quiere que Media mande también
  ahí, es una línea (`tonoDelMensaje`).
- **Con Alta manda el chip, también sobre una nota delicada** (como en la v460). Eso incluye «su mamá
  está en el hospital» o «se quedó sin trabajo». Ahora además se exige la firmeza; si Angel prefiere
  que ahí no, es una condición.
- **Preexistentes, sin tocar** (salen igual con el interruptor apagado):
  - «Abono parcial» con Alta: pide «que un parcial también está bien», pero Alta prohíbe «también
    está bien».
  - La nota de buen cliente: «Que hoy dé su abono» contra «No le pidas que sea hoy».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | `TONO_POR_PRESION`, `TONOS_ANGEL`, `ORDENES_ANGEL`, `EXPLICA_TONO_SRC` y `tonoDelMensaje`. En `promptAngel`: «Qué buscas» por chip, el cierre de los ejemplos («de ellos toma su voz»), la sección «## El tono de este mensaje», el Detallado de Media y Alta, el largo de Media y Alta, la revisión por tono, y `tonoAngel`/`ordenAngel` para el diagnóstico |
| `netlify/lib/ejemplos-angel.mjs` | Con Media, sin los ejemplos con salida o duda; con Media y Alta, sin los que explican por qué escribe antes de pasar |
| `netlify/functions/armar-prompt.mjs` | La línea del diagnóstico dice el tono y el orden |
| `herramientas/tono-presion.mjs` | Nueva: la herramienta del CI |
| `herramientas/ejemplos-angel.mjs` | La mecánica con Suave cuando el tono está encendido, los textos v461 y la firmeza de Alta en el obediente |
| `.github/workflows/build-apk.yml` | Paso propio «Validar que Presion cambia el tono» |
| `CLAUDE.md` | §11: «Presión cambia el tono» |
| `MAPA-DE-LA-APP.md` | El tono en la fila de `ejemplos-angel.mjs`, el interruptor y la herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v461 |
