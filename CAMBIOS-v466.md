# v466 · El mensaje pide su pago, sin decir dónde andas ni «gestor asignado»

Angel (9-oct): «Necesito que modifiques un poco los mensajes, ya no pidas abono parcial, pide el
requerido, no menciones que ando en su zona o sector, cambia la forma de decirlo o dame opciones,
no digas que soy su gestor asignado solo di que soy gestor de cobranza».

De las formas que se le dieron para decir por qué le escribe, escogió dos: **«Seguimiento a su
cuenta»** y **«Revisando su cuenta»**. Que el mensaje ofrezca pasar a su domicilio a recibir el pago
se queda.

## Qué cambia para el gestor

### Lo que pide: su pago, con su monto

- El mensaje pide **su pago con su monto**: «dígame si hoy puede realizar su pago de *$1,250* y
  paso a su domicilio a recibirlo». El monto es el requerido o, si eligió «Sugerido», ese.
- Ya no pide un parcial ni deja la puerta abierta: nada de «algún abono», «alguna cantidad», «aunque
  sea un parcial», «lo que tenga a la mano», «qué posibilidad tiene» ni «no tiene que ser completo».
- **Si el gestor pide el parcial para ese mensaje, sí va:**
  - con el chip «💵 Abono parcial» («Alternativa a ofrecer»);
  - o con su nota, si dice «parcial», «una parte», «lo que pueda» o «lo que tenga».
  Lo que el gestor escoge manda: un chip que no hiciera nada sería un silencio.
- **Al que le cuesta pagar** (una nota como «se quedó sin trabajo»): trato amable y sin presionar,
  pero pide su pago. Hasta la v465 el código ofrecía el parcial solo por esa nota.
- Por chip de Presión:
  - Suave: «dígame si hoy puede realizar su pago de *$1,250*», sin prisa;
  - Media: al grano;
  - Alta: «Es importante que hoy quede su pago» (o «Necesito que…», «Le pido que…»).

### Por qué le escribe, sin decir dónde anda

- La razón para escribirle es una de las dos que escogió Angel, y cambia de un cliente a otro:
  - «Le escribo para darle seguimiento a su cuenta…»;
  - «Revisando su cuenta, vi que todavía me aparece con atraso…».
- Si hoy es su día de pago, eso también va (v464).
- Si la nota dice que él pidió que le escribieras, esa es la razón: «Como me pidió, le escribo…».
- **Ya no dice dónde anda el gestor:** ni zona, sector, colonia, recorrido, ruta ni rumbo; ni que
  está cerca ni «los domicilios que tengo».
- **Tampoco «gestor asignado»:** se presenta como «gestor de cobranza de Banco Azteca».
- Si la IA lo escribe igual, la revisión lo tacha **de fondo**:
  - le pide otra vuelta con la corrección: «no digas dónde andas…», «lo que pides es su pago
    completo, con su monto», «no digas que eres su gestor asignado…»;
  - si insiste en las tres vueltas, sale su ejemplo del banco, que tampoco lo dice.
- Las correcciones de siempre que mandaban a «ando por su zona» o a «un parcial» ya no lo sugieren.

### Sus 60 mensajes (los ejemplos y el banco de respaldo)

- Se reescribieron sus 60 (los mismos 60, mismo orden y mismos clientes de ejemplo): sin la zona,
  el sector ni el recorrido, y cada primer mensaje pidiendo su pago con su monto. Algunos ejemplos:
  - «Hoy voy a estar trabajando por su zona y, mientras revisaba los domicilios que tengo dentro
    del recorrido, vi que…» → «Revisando su cuenta *#…*, vi que…»;
  - «cuénteme cómo se encuentra el pendiente y vemos de qué manera podemos avanzar hoy» → «dígame
    si hoy puede realizar su pago de *$1,375* para pasar personalmente a recibirlo».
- Su voz se queda: el saludo, «realizar», «todavía me aparece», «mándeme su comprobante y lo
  reviso», la despedida.
- El texto de los 60 nuevos está en `herramientas/banco-angel-ejemplos-v466.md`; los de siempre,
  tal cual, en `herramientas/banco-angel-ejemplos.md`.

### Los otros caminos del cobro

- **Líneas exactas y la nota que deja sin ejemplos** (el prompt de la v459):
  - salen los ángulos de la zona («Ando en la zona», «Le aviso antes de pasar», «Lo tengo en mi
    visita de hoy») y, salvo que el gestor lo pida, los del parcial;
  - entran las dos razones de Angel como ángulos: «Le doy seguimiento a su cuenta» y «Revisando su
    cuenta»;
  - los ejemplos que quedan piden «hacer su pago» y, con «Sugerido», «su pago de $300».
- **La notificación formal** pide su pago: «Quedo a sus órdenes para recibir su pago de $1,250…» en
  lugar de «la cantidad con la que va a regularizar».

### Las plantillas de WhatsApp de la hoja

- Bienvenida, Recordatorio, Vencido y Gracias ahora firman **«Angel | Gestor de cobranza»** (antes
  «Gestor asignado»), igual en la hoja nativa y en la web.
- **Si alguna vez personalizaste una** (Ajustes → Plantillas de WhatsApp), esa conserva tu texto:
  tócale «Restaurar» o cámbiale la firma a mano.

### Lo que todavía dice «Gestor asignado» (no es de esta versión)

- La firma «Controla Mx | Gestor asignado» de la **respuesta legal**.
- La firma de los prompts de **respaldo del teléfono**, que solo se usan si el servidor no contesta.
- La firma vive en unos 18 archivos y 8 pruebas: va en su propia versión, para no mezclarla con
  esta.

### Cómo llega

- **Los mensajes son del servidor:** llegan cuando Netlify publique `main`.
- **Las plantillas sí piden APK nuevo:** cambiaron en Kotlin y en `index.html`.
- **Interruptor:** `CONVAU_REQUERIDO=apagado` (o `PIDE_REQUERIDO` en `false`) deja la v465 tal cual:
  sus 60 de siempre, «ando por su zona», el parcial. Lo comprobado: apagado da la v465 byte por byte
  en 51 prompts.

## Cómo se comprobó

### La prueba nueva: `herramientas/requerido-v466.mjs` (en el CI)

39 comprobaciones sin errores (41 con la historia de git):

- **A · sus 60 nuevos:** los mismos 60 (id, tipo y cliente de ejemplo). Ninguno dice dónde anda,
  pide un parcial ni dice «asignado». Los 30 primeros piden su pago con su monto. Negativa: con las
  mismas reglas, sus 60 de siempre caen (la zona en 58, el parcial en 47).
- **B · el prompt con sus ejemplos** (312 prompts):
  - ninguna instrucción dice «andas por su zona» ni «tu ruta»;
  - la razón es una de las dos y salen las dos;
  - «Qué buscas» pide «su pago de *$1,250*»;
  - la revisión trae la zona (en todo el texto), «asignado» y el parcial como de fondo, y las
    correcciones nuevas.
- **C · el parcial:**
  - con «💵 Abono parcial» o la nota «puede dar una parte», sí; con «se quedó sin trabajo», no;
  - `sinParcialV466` nunca deja «realizar», que el prompt de la v459 no deja.
- **D · la revisión:**
  - un mensaje como los nuevos pasa;
  - 10 frases plantadas (zona, sector, recorrido, cerca, «domicilios que tengo asignados»,
    «gestor asignado», algún abono, parcial, qué posibilidad, lo que tenga) son críticas;
  - la revisión relajada (la que deja pasar lo de forma) tampoco las deja;
  - negativa: sin las reglas de la v466, las 10 pasaban;
  - lo de siempre que se parece y no es el parcial pasa: «si tiene a la mano su comprobante»,
    «aunque sea por aquí me avisa», «su pago completo»;
  - «Saber qué pasó» también tacha dónde anda y «asignado»;
  - «por su rumbo» ya no se cambia por «por su zona».
- **E · el prompt de la v459:**
  - sin los ángulos de la zona ni del parcial, con las dos razones;
  - por el handler (Líneas exactas, «no quiere que pase a su casa», Sugerido), ningún ejemplo con la
    zona, el parcial ni «asignado»;
  - «su pago de $300» en el ejemplo;
  - con «me pidió que le escribiera», ninguna de las dos razones.
- **F · la notificación:** «su pago de $1,250» con los tres tonos.
- **G · las plantillas:** las cuatro firman «{gestor} | Gestor de cobranza» y son idénticas en
  `index.html`, `MensajeHoja.kt` y `AjustesContrato.kt`. Negativa: con «Gestor asignado», rojo.
- **H · el interruptor:** apagado no tiene nada de la v466 y usa sus 60 de siempre; con la historia
  de git, apagado = la v465 (`7e277ac`) byte por byte en 51 prompts.
- Corrida sobre la v465 limpia, la prueba sale en rojo (G y H), como debe.

### Las pruebas que ya había

Ajustadas para que, con la v466, esperen su pago y no la zona; apagadas siguen esperando lo de la
v465:

- `banco-angel`;
- `cobro-v464`: su modelo simulado dice «le escribo para darle seguimiento» y pide su pago;
- `ejemplos-angel`:
  - el relleno contra el calco decía «organizar mi recorrido»;
  - «sector» ya no cuenta entre sus palabras;
  - p02 ya no trae «acomod»;
- `nota-del-gestor`: los 15 mensajes buenos, sin la zona ni «algún abono»;
- `prompt-gestor-prueba`;
- `tono-presion`: «Qué buscas» de Suave pide «que hoy realice su pago de *$…*».

Las comparaciones contra versiones viejas apagan también la v466.

`espejo-mensaje` regeneró `MensajeHojaTest.kt` (la firma de las plantillas cambió la huella de la
hoja de JS).

### Lo que la prueba nueva encontró, y se arregló

- Con la nota «buen cliente», «Qué buscas» decía «Que hoy dé su abono» sin monto (lo que escribe el
  lector de la nota). Ahora dice «su pago de *$…*» (`conSuPagoV466`).
- En el prompt de la v459, «Que hoy realice su pago»: «realizar» es palabra prohibida en ese camino
  y el modelo la copiaría. Ahora es «haga su pago».

### Lo que encontraron las pruebas al adaptarlas, y se arregló

- El chip «💵 Abono parcial» no hacía nada con la v466: ahora sí pide el parcial.
- Los ejemplos de los ángulos de parcial traían «Hoy ando trabajando por su zona».
- Los ejemplos de las oraciones fijas que salen de la nota («nada más me avisa por aquí si tiene
  oportunidad de dar algún abono») traían «algún abono».
- Con Pago sugerido, la cantidad no entraba en los ejemplos que ya decían «su pago».
- Al prompt de la v459 le quedaban solo dos ángulos: el mismo cliente recibía casi el mismo mensaje.
  Por eso entran las dos razones de Angel como ángulos.
- La regla de «asignado» corregía con «no digas dónde andas»: ahora tiene su propia corrección.
- La regla del parcial tachaba «si tiene a la mano su comprobante» y «aunque sea por aquí me
  avisa»: ahora «a la mano», «a su alcance» y «aunque sea» solo cuentan como parcial («lo que
  tenga a la mano», «aunque sea algo»).
- «Saber qué pasó» no tenía la regla de dónde anda ni la de «asignado»: ahora sí.

### Los pasos del CI

- **Los 33 pasos node del CI dan rc=0**, encendido y con `CONVAU_REQUERIDO=apagado`.
- `pasos-del-ci.py` en verde (61 bloques run) y el YAML se lee bien.
- `compilar-local.py` en verde: 10,3 min, con las pruebas de Kotlin (199 s) y el APK.
- `node --check` en todo el JS (y los `<script>` de `index.html`), los módulos importados, y
  `balance-kotlin.py` en los cuatro `.kt` que cambiaron.

### Con la historia de git (fuera del CI)

- `requerido-v466` 41/0 y `tono-presion` 59/0.
- `cobro-v464` y `armar-final` en verde.
- **Preexistentes, no de esta versión:** fallan igual (los mismos casos) en la v465 limpia:
  - `banco-angel` contra la v431 (2);
  - `ejemplos-angel` contra la v459 (1);
  - `recados-banco` contra la anterior al banco de recados (2);
  - `nota-del-gestor` contra la v429 (1);
  - `entrada-cruda` (9) y `neg-libre-servidor` (10) contra `5da6a4f`.

  El CI las salta con `--sin-historia`.

## Prueba con el modelo real (los 3 mensajes que quedaban de los 50 autorizados)

El handler local de la v466 arma, revisa y corrige; solo la llamada a Gemini sale, por el
`gemini-proxy` de producción. Viernes 9-oct, 11:00.

- **R1 · Visita, Media** (1 llamada, ✅ sin observaciones): «Le escribo para darle seguimiento a
  su cuenta *#01-01-09300-1774740*, en la que todavía me aparece un atraso de *$1,250*. Por favor,
  dígame si ya pudo realizar su pago para que me mande su comprobante, o si hoy le es posible
  cubrirlo para pasar personalmente a su domicilio a recibirlo.»
- **R2 · Suave, nota «se quedó sin trabajo»** (1 llamada, ✅): «¿Cómo se encuentra el día de hoy?
  Le escribo para darle seguimiento a la cuenta *#…*, que todavía me aparece con un atraso de
  *$1,250*. … Si todavía no ha podido, dígame cuándo podría realizar su pago de *$1,250* para
  organizarme y pasar personalmente a recibirlo.» Trato amable y sin el parcial.
- **R3 · «No sé si ya pagó», Alta** (2 llamadas, ✅): «Como su día de pago fue el lunes y en este
  momento me aparece un adeudo en la cuenta *#…*, necesito que hoy mismo quede resuelto lo de su
  pago. … confírmeme si hoy puede realizar su pago de *$1,250* para pasar directamente a su domicilio
  a recibirlo.»

Ninguno dijo dónde anda, pidió un parcial ni dijo «asignado». Ninguno salió del banco. Con estos
se terminan los 50 mensajes autorizados: una prueba más grande necesita su visto bueno.

## Límites

- **Detallado con tres notas pierde su segundo punto.** Con las notas «me confirma», «me avisa por
  aquí» y «cuando deposite», en el prompt de la v459, el único segundo punto era «no tiene que ser
  completo», que ya es el parcial. Ahí el Detallado dice el ángulo en más de una oración.
- **Las plantillas personalizadas no se tocan** (ver arriba).
- **La firma de la respuesta legal y del respaldo del teléfono** sigue con «Gestor asignado» (ver
  arriba).

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptor `PIDE_REQUERIDO`; las reglas de fondo `ZONA_V466_SRC`, `PARCIAL_V466_SRC` y `ASIGNADO_V466_SRC`; las correcciones `CAMBIOS_V466`; `RAZONES_ANGEL` y `razonV466`; `parcialPedidoV466`, `sinParcialV466`, `conSuPagoV466` y `sinZonaV466`; los ángulos `ANGULOS_V466` y `siDeLaNotaV466`; `promptAngel` (la razón, lo que busca, Alta, Formato y la revisión); el prompt de la v459 (ángulos, oraciones de la nota, lo que busca, el sugerido en el ejemplo); la notificación; `repararTextoAngel` sin «por su rumbo» → «por su zona» |
| `netlify/lib/banco-angel.mjs` | `PLANTILLAS_V466` (sus 60 nuevos) y `PLANTILLAS_V465`; `PLANTILLAS` escoge con el interruptor |
| `www/ia-guardrail.js` | La revisión usa las correcciones del prompt (`cambiosNoDecir`) en lugar de las de siempre |
| `www/index.html` · `MensajeHoja.kt` · `AjustesContrato.kt` | Las plantillas firman «{gestor} \| Gestor de cobranza» |
| `AjustesContratoTest.kt` · `MensajeHojaTest.kt` | Con la firma nueva (el segundo, regenerado por `espejo-mensaje`) |
| `herramientas/requerido-v466.mjs` | Nueva (en el CI) |
| `herramientas/banco-angel-ejemplos-v466.md` | El texto de sus 60 nuevos |
| `herramientas/banco-angel.mjs` · `cobro-v464.mjs` · `ejemplos-angel.mjs` · `nota-del-gestor.mjs` · `prompt-gestor-prueba.mjs` · `tono-presion.mjs` · `recados-banco.mjs` | Esperan lo de la v466 encendida y lo de la v465 apagada; las comparaciones con versiones viejas apagan la v466 |
| `.github/workflows/build-apk.yml` | Paso `requerido-v466` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v466 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla nueva, el mapa y el plan |
