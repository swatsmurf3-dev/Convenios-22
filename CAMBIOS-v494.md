# v494 · Lo que pide no deja abierto otro día

Angel (26-oct): «Hay que modificar un poco los mensajes, recibí comentarios de compañeros que tal vez en la
forma que se dicen, les dejo apertura a darles algún plazo o a tener algún acuerdo conmigo de pagar otro día».

(Va en el mismo PR #68, encima de la v493, como la v466 y la v467 en el PR #45.)

## Qué cambia para el gestor

- **Lo que pide es una petición para hoy, no una pregunta.**
  - Antes: «dígame si hoy puede realizar su pago de *$1,250*».
  - Ahora: «le pido de favor que hoy realice su pago de *$1,250*».

  Es una sola petición, con su monto. Según el caso:
  - **De noche:** «mañana».
  - **Si la nota dice cuándo pasas** («el viernes paso por su casa»): ese día, «le pido de favor que el viernes
    realice su pago…».
  - **Con Alta:** la suya, sin pregunta: «es importante que hoy quede su pago de *$1,250*».
  - **Con el sugerido o lo autorizado:** «le pido de favor que hoy lo realice».
  - **Con la campaña:** «le pido de favor que hoy realice su pago de la campaña, *$1,628*».

  Las dos salidas se quedan (v483): si ya pagó, su comprobante; si no, la petición.
- **La oferta de pasar ya no deja nada a su disponibilidad.** Va una de estas cuatro. JS la rota sin repetir la
  de su último mensaje, también con Alta, el sugerido o lo autorizado:
  - «Si le queda más fácil, puedo pasar a su domicilio a recibirlo.»
  - «Si se le complica ir a pagar, puedo pasar a su domicilio a recibirlo.»
  - «Si así lo prefiere, puedo pasar por él a su domicilio.»
  - «Si le resulta más cómodo, puedo pasar a recibirlo a su domicilio.»

  Salen las de la v477: «Si requiere o está en su disponibilidad dar algún abono…», «Si tiene la
  disponibilidad de dar algún abono…», «Si tiene oportunidad de dar un abono…», «Dependiendo de lo que me
  confirme…», «De acuerdo con lo que me diga…» y «Si lo necesita…». Con el día de la nota o de noche, la
  oferta lo lleva como antes: «…, el viernes puedo pasar…».
- **Sale lo que da por buena cualquier respuesta:**
  - «Cualquiera de esas opciones está bien», «no hay problema», «también está bien»;
  - «solamente necesito saber cómo está…», «con que me confirme cómo vamos» y «para organizarme».
- **Si la IA lo pregunta de todos modos** («dígame si hoy puede…», «¿me confirma si…?»), el código cambia la
  pregunta por la petición sin gastar otra vuelta. Lo que el código no arregla («qué día puede», «cuando pueda»,
  «dependiendo de lo que me confirme», «su disponibilidad») lo marca la revisión y le pide otra vuelta. Es de
  forma:
  - si insiste, se entrega con el aviso en la línea gris;
  - no cae al banco por esto.
- **El banco de respaldo** escribe sus 60 con la petición (`herramientas/banco-angel-ejemplos-v494.md`).
- **Sigue igual:**
  - **El chip «💵 Abono parcial»:** lo escogiste tú para ese mensaje, así que no lleva la regla ni el arreglo
    y el parcial se queda («Si no tiene el total, aunque sea un parcial está bien»).
  - **La oración propia de la nota** («lo estoy revisando… hoy no le pides abono»).
  - «Saber qué pasó», Negociar y los recados.
  - **Lo que pregunta si ya pagó** («Dígame si ya realizó su pago», «quería saber si ya pudo realizarlo»): no
    abre otro día.
  - **La nota «no quiere que pases»:** no hay oferta.
- Es del servidor: llega cuando Netlify publique `main`. El APK nuevo trae `BUILD_IA`, `CACHE` y la misma
  `ia-guardrail.js`.

Así salieron con el modelo real. Es Francisco con Visita hoy · Media, y la memoria como la escribe el teléfono.

- **Lunes 5 (1.º):** «Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Como
  hoy es su día de pago, le doy seguimiento a la cuenta *#01-01-09300-1774740*, donde todavía me aparece un
  atraso de *$1,250*. Si ya realizó su pago, envíeme el comprobante; si todavía no, le pido de favor que hoy
  realice su pago de *$1,250*. Si así lo prefiere, puedo pasar por él a su domicilio. ¡Que tenga buen día!»
  - En la v493: «…Como hoy es su día de pago, dígame si ya realizó su depósito y envíeme el comprobante, o si
    hoy puede quedar al corriente con su pago de *$1,250*. Si tiene la disponibilidad de dar algún abono, puedo
    pasar a su domicilio a recibirlo. ¡Que tenga buen día!»
- **Jueves 8 (2.º):** «Hola, señor Francisco, buenos días. Le habla Angel Ubaldo, gestor de cobranza de Banco
  Azteca. Le escribí el lunes para darle seguimiento a su cuenta, donde todavía me aparece un atraso. Si ya
  realizó su pago, envíeme el comprobante; si todavía no, le pido de favor que hoy realice su pago de *$1,250*.
  Si se le complica ir a pagar, puedo pasar a su domicilio a recibirlo. Que tenga un excelente día.»
  - En la v493: «…si todavía no, dígame si hoy puede cubrir su pago de *$1,250*. Dependiendo de lo que me
    confirme, puedo organizarme para pasar a su domicilio y recibir algún abono. Que tenga un excelente día.»
- **Jueves, Alta:** «…Si ya realizó su pago, envíeme el comprobante para revisarlo; si todavía no, es importante
  que hoy quede su pago de *$1,250*. Es urgente que hoy quede cubierto este saldo, ya que, mientras no se ponga al
  corriente, se siguen generando intereses moratorios. Si se le complica ir a pagar, puedo pasar a su domicilio a
  recibirlo. Que tenga una excelente tarde.»
- **Jueves, con la nota «el viernes paso por su casa»:** «…si todavía no, le pido de favor que el viernes realice
  su pago de *$1,250*. Si se le complica ir a pagar, el viernes puedo pasar a su domicilio a recibirlo. Que tenga
  una excelente tarde.»
- **Jueves de noche (1.º):** «…Si ya realizó su pago, envíeme el comprobante; si no, le pido de favor que mañana
  realice su pago de *$1,250*. Si así lo prefiere, mañana puedo pasar por él a su domicilio. ¡Que tenga buena
  noche!»
- **Campaña, Corto:** «…Para este caso, el banco me autorizó una campaña de regularización, así que le pido de
  favor que hoy realice su pago de la campaña, *$1,628*. Si así lo prefiere, puedo pasar por él a su domicilio.
  ¡Que tenga buen día!»
  - En la v493: «…Dígame si hoy puede realizar ese pago. Si lo necesita, puedo pasar a su domicilio a
    recibirlo.»
- **Con «Abono parcial»:** «…si todavía no ha podido, le pido de favor que hoy realice su pago de *$1,250*. Si no
  tiene el total, aunque sea un parcial está bien…»

## Por qué pasaba

- **Sus 60 ejemplos lo pedían como pregunta:**
  - 55 con «dígame si hoy puede…»;
  - tres con «¿me confirma si hoy puede…?»;
  - s03 con «solamente necesito saber si hoy puede realizarlo»;
  - p13 con «…y si hoy puede realizar su pago».

  La IA escribe imitándolos (v460), así que preguntaba igual. Y a «¿puede hoy?» se contesta «hoy no, el
  viernes».
- **La oferta de pasar de la v477** (de tus palabras del 11-oct) lo dejaba a lo que él dijera: «Si requiere o
  está en su disponibilidad dar algún abono…», «Dependiendo de lo que me confirme, puedo organizarme…». «Algún
  abono» abre un parcial; «su disponibilidad» y «lo que me confirme», otro día.
- **Cuatro de sus ejemplos daban por buena cualquier respuesta** (p13 «Cualquiera de esas opciones está bien»;
  p19, s13 y s27 «solamente necesito saber / confirmar cómo…», «con que me confirme cómo vamos»). Además, s16
  terminaba en «para organizarme».

## Lo que cambia por dentro

- **Sus 60** (`sinPlazoV494` en prompt-gestor.mjs; `PLANTILLAS_V494` en banco-angel.mjs):
  - la pregunta pasa a petición con el verbo en su modo («realizar» → «realice», «cubrir» → «cubra»,
    «ponerse al corriente» → «se ponga al corriente»);
  - su «lo» va delante («realizarlo» → «lo realice»), su día se queda y el «?» pasa a punto;
  - p13 y p19 piden su pago, s13 y s27 van sin la frase del final y s16 sin «para organizarme»;
  - lo demás, tal cual. El texto de cada uno está en `herramientas/banco-angel-ejemplos-v494.md`.
- **El prompt** (`promptAngel`):
  - lleva «Lo que pides va como petición, no como pregunta: «le pido de favor que hoy realice su pago de
    *$1,250*». No le preguntas si puede ni qué día, ni le dices que cualquier respuesta está bien.»;
  - con Alta, va sin la frase entre comillas (Alta trae la suya);
  - la oferta de pasar sale de `OFERTAS_V494` (`elegirCierreV477`).
- **La revisión** (de forma): `PLAZO_V494_SRC` marca:
  - la pregunta, «qué día / cuándo puede» y «cuando pueda»;
  - «dependiendo de lo que me confirme / diga» y «su disponibilidad»;
  - lo que da por buena cualquier respuesta, salvo junto a su comprobante o a que ya pagó («Si ya pagó, no hay
    problema, mándeme el comprobante» es una de sus dos salidas y no abre otro día).

  Lo que hace el código:
  - cambia la pregunta por la petición, con el día de la petición (`pideHoyV494`, en `repararTextoAngel`);
  - quita la oración que da por buena cualquier respuesta (`quitarAngel`), nunca la de su comprobante. Si lo
    que da por buena va en esa oración tras un «;», la oración se queda y va a otra vuelta.
- **Con Alta**, «es necesario / indispensable que hoy quede…» también cuenta como firmeza.
- **El calco** (12 palabras seguidas de un ejemplo): «le pido de favor que» no cuenta, porque ahora lo traen
  los 60.
- **El aviso «La última línea no pide nada concreto»** (`vCierre`, ia-guardrail.js) reconoce «le pido», «le
  encargo», «compártame» y «me envíe».
- **El banco de respaldo** (`seguimientoDeOtroDiaV493`): en el seguimiento de otro día, el monto también va en
  la petición («…que hoy realice su pago de *$1,250*»).

## Límites y lo que no trae

- **La revisión conoce las formas de preguntar** que salieron en las pruebas y en sus 60. Una forma nueva puede
  pasar; si ves una, se agrega.
- **Con la campaña en párrafos, 2 de 4 traen el aviso «La última línea no pide nada concreto»**, porque la última
  línea es la de pasar a su domicilio. Viene de antes: con la v494 apagada también salió en 2 de 4. Es solo el
  aviso de la línea gris.
- **El banco de respaldo todavía trae su «¿Cómo está?»** en s03 y p11. Viene de antes y queda sin tocar.
- **«No sé si ya pagó» con Alta y la nota «no quiere que pases»** sigue como antes (`CAMBIOS-v477.md`).

## Cómo se comprobó

- **Con el modelo real: 47 mensajes, 67 llamadas.**
  - **Tres rondas de los mismos 13 casos:**
    - Francisco el lunes 5, el jueves 8 y el domingo 11, con la memoria de un mensaje para otro;
    - el jueves con Suave, Alta, «No sé si ya pagó», la nota del viernes y lo autorizado;
    - primer mensaje con Suave, Alta, «Abono parcial», de noche y el sugerido.

    Lo que salió en cada ronda:
    - **1.ª (16 llamadas):** ninguno preguntaba si podía ni dejaba abierto otro día, pero había dos avisos:
      - 7 de 13 traían el aviso del calco: «le pido de favor que» venía en los ejemplos y contaba como copia →
        se quita de la comparación;
      - 3 traían «La última línea no pide nada concreto» → `vCierre` reconoce la petición.
    - **2.ª (17 llamadas):** Alta salió con «Es indispensable que hoy quede cubierto…» y el aviso de firmeza →
      ya cuenta como firmeza.
    - **3.ª (20 llamadas):** los de arriba. 12 de 13 sin observaciones. El otro trae el aviso del calco en la
      frase del comprobante, que ya venía en sus ejemplos («Si ya lo realizó, envíeme el comprobante para
      revisarlo; si todavía no») y la v494 no toca. Ninguno pregunta si puede, ninguno deja abierto otro día y
      ninguno cae al banco.
  - **La campaña** (Corto, Normal, Detallado y Alta):
    - con la v494, 4 mensajes y 8 llamadas: los 4 con la petición para hoy;
    - apagada, 4 mensajes y 6 llamadas: uno preguntaba «Dígame si hoy puede realizar ese pago» y dos no pedían
      nada.
- **`herramientas/sin-plazo-v494.mjs` (nueva, en el CI): 61/0, y 63/0 con la historia de git.** Prueba:
  - sus 60: ninguno pregunta, una sola petición, el mismo monto y solo cambia esa oración;
  - las ofertas: cuatro, con su condición; no repiten la del último mensaje y llevan el día de la nota o de noche;
  - el prompt en una matriz de 17 casos;
  - la revisión y lo que arregla el código, con negativas: lo que no es la pregunta no se marca, y «no hay
    problema» junto a su comprobante ni se marca ni se quita;
  - el banco, «Saber qué pasó» igual y el interruptor.

  Apagado, A a E dan 23 rojas. Con la historia de git, apagado = la versión anterior (512bc37, la v493) byte por
  byte en los 17 prompts.
- **Los 39 pasos node del CI: 39/0 encendido y 39/0 con `CONVAU_PLAZO=apagado`.**
- **Pruebas adaptadas a la petición:** `banco-angel`, `ejemplos-angel`, `tono-presion`, `cobro-v464` y
  `requerido-v466`.
  - `cierre-v477`, `seguimiento-v493` y `campana-v481` prueban su versión con `CONVAU_PLAZO=apagado`, como las
    demás pruebas de una versión.
- **`pasos-del-ci.py`:** los 70 bloques corren (28 de Python) y el YAML se lee bien. **`node --check`** en los
  JS tocados.
- **`compilar-local.py`: todo en verde en 8.9 min.** Las pruebas de Kotlin, los pasos del CI (el nuevo incluido) y
  el APK.
- **Las 14 pruebas que el CI corre con `--sin-historia`, con la historia de git:**
  - **8 pasan:** las 7 de la v493 y `sin-plazo-v494`.
  - **Las otras 6 fallan igual que en la v488**, caso por caso: `nota-del-gestor`, `banco-angel`,
    `recados-banco`, `ejemplos-angel`, `entrada-cruda` y `neg-libre-servidor`. Se comparan con versiones viejas
    (`CAMBIOS-v493.md`) y el CI no las corre así.

## Interruptor

`CONVAU_PLAZO=apagado` (o `SIN_PLAZO_V494` en `false`) deja la v493 byte por byte. Va sobre la v477: con
`CONVAU_CIERRE=apagado` también se apaga.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | `SIN_PLAZO_V494`, `OFERTAS_V494`, `pideHoyV494`, `sinPlazoV494`, las reglas de la revisión (`PLAZO_V494_SRC`, `QUITAR_PLAZO_V494_SRC`), la línea del prompt, el arreglo en `repararTextoAngel` y la firmeza de Alta |
| `netlify/lib/banco-angel.mjs` | `PLANTILLAS_V494` y el monto en la petición del seguimiento de otro día |
| `www/ia-guardrail.js` | `vCierre` reconoce «le pido», «le encargo», «compártame» y «me envíe» |
| `herramientas/sin-plazo-v494.mjs` | Nueva, en el CI |
| `herramientas/banco-angel-ejemplos-v494.md` | Sus 60 con la petición |
| `herramientas/banco-angel.mjs` · `ejemplos-angel.mjs` · `tono-presion.mjs` · `cobro-v464.mjs` · `requerido-v466.mjs` | Aceptan la petición |
| `herramientas/cierre-v477.mjs` · `seguimiento-v493.mjs` · `campana-v481.mjs` | Prueban su versión con `CONVAU_PLAZO=apagado` |
| `.github/workflows/build-apk.yml` | El paso `sin-plazo-v494` |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla, el mapa y el plan |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v494 |
