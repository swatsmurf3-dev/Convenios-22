# v468 · El cierre ofrece pasar, no lo anuncia

Angel, al ver los mensajes de la v467 (11-oct): «Están mejor ya, pero lo único que no quiero es que
siempre o que diga "paso personalmente a su domicilio", prefiero cierres como, si requiere o está en
su disponibilidad dar algún abono puedo pasar a su domicilio si lo necesita, que tenga buen día!».

## Qué cambia para el gestor

### Hasta la v467

- En cada mensaje, la visita iba pegada a lo que pides: «…dígame si hoy puede realizar su pago de
  *$1,250* para pasar a su domicilio a recibirlo», «…y paso personalmente a su domicilio a
  recibirlo». Con Alta: «…y hoy paso directamente a su domicilio a recibirlo».
- Salía de dos lados:
  - de tus 60: al quitarles la zona en la v466, la visita quedó pegada a lo que piden;
  - del prompt: «Qué buscas» pedía «pasar a su domicilio a recibirlo» y, con Alta, daba de
    ejemplo «Hoy paso a su domicilio a recibir su pago».
- En los 10 mensajes reales de la ronda 1 (la v467): los 10 con la visita dentro de lo que pide, 2
  con «personalmente» y ninguno como oferta. 9 cerraban con «Que tenga un excelente día.».

### Desde la v468

- **Lo que pides termina en su pago:** «…dígame si hoy puede realizar su pago de *$1,250*.».
- **La visita va una sola vez, al final y antes de la despedida, como oferta con condición.** Va
  tal cual, con tus palabras. JS escoge una de cinco:
  - «Si requiere o está en su disponibilidad dar algún abono, puedo pasar a su domicilio si lo
    necesita.» (la tuya del 11 de octubre);
  - «Si tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo.»;
  - «Si tiene oportunidad de dar un abono, puedo pasar a su domicilio por él.»;
  - «Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio y recibir algún
    abono.»;
  - «De acuerdo con lo que me diga, puedo pasar a su domicilio para avanzar con algún abono.».

  Las otras cuatro salen de tus mensajes: dos de las rondas 11 y 12 (sin la zona ni «o un
  parcial») y dos de tus 60 (p19 y p10).
- **Con Alta, el pago sugerido, lo autorizado del PAX o una alternativa**, la oferta no dice «algún
  abono», porque ahí pides su pago o lo autorizado. Una de tres:
  - «Si lo necesita, puedo pasar a su domicilio a recibirlo.»;
  - «Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio a recibirlo.»;
  - «De acuerdo con lo que me diga, puedo pasar a su domicilio a recibirlo.».
- **No se repite con el mismo cliente:** no sale la oferta de sus últimos cuatro mensajes. Cinco
  días seguidos, cinco ofertas distintas. Si regeneras, sale otra: la que salió cuenta como usada
  aunque no la mandes.
- **La despedida también rota:** «¡Que tenga buen día!» (la tuya, la que más sale: unas 4 de cada
  10), «Que tenga un muy buen día.» y «Que tenga un excelente día.», con sus formas de la tarde y la
  noche. No repite la del último mensaje que le generaste ni la del último que generaste para
  cualquier cliente.

Un ejemplo real, el mismo cliente el lunes (Visita hoy · Media):

- **v467:** «…si todavía no, dígame si hoy puede quedar al corriente con su pago de *$1,250* para
  pasar a su domicilio a recibirlo. Que tenga un excelente día.»
- **v468:** «…si todavía no, dígame si hoy puede quedar al corriente con su pago de *$1,250*. Si
  tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo. ¡Que tenga
  buen día!»

### Cuándo no va la oferta

- **Tu nota dice cuándo pasas** («el viernes paso por su casa», «solo está en la tarde») **o lo que
  buscas con tu paso:** manda tu nota, como en la v467.
- **Tu nota dice que no quiere que pases:** sin oferta, y la revisión no deja ofrecerla.
  - Ahora también se reconoce dicho como orden: «no lo visites», «no vayas a su casa», «no pases a
    cobrarle», «ya no pasar». «No pases hoy» sigue siendo cuándo, no si.
  - El lector de la nota es el mismo para todos los gestores: con esas notas, los mensajes de los
    demás también dejan de ofrecer pasar.
  - Con «no quiere que pase a su domicilio», la IA ahora escribe con tus ejemplos. En la v467 todos
    traían la visita, ninguno quedaba y salía el prompt viejo (v459).
- **Negociar y la notificación formal** no cambian.
- Si tu nota dice su horario o que cobra otro día («trabaja de noche», «cobra los viernes»), la
  oferta sí va. La IA le pide qué día o a qué hora le queda mejor, sin repetir la visita.

### El banco de respaldo

- Si la IA no contesta, sale tu banco: tus 60 sin la visita pegada a lo que piden y con la oferta
  antes de tu despedida. Su despedida es la de tu plantilla («Que tenga un excelente día.» o «Que
  tenga un muy buen día.»): esa no rota.
- Tus 60 sin la visita quedan en `herramientas/banco-angel-ejemplos-v468.md`. Solo se quitó la
  visita. Las cinco que preguntaban por tu paso («dígame a qué hora puedo pasar hoy a su
  domicilio…», «Necesito saber si paso por su domicilio o si ya quedó atendida la cuenta») ahora
  piden su pago.

### Cómo llega

- **Es del servidor:** llega cuando Netlify publique `main`, con el merge. El APK nuevo solo trae
  la versión (`BUILD_IA` y `CACHE`).
- **Interruptor:** `CONVAU_CIERRE=apagado` (o `CIERRE_V468` en `false`) deja la v467 tal cual.
  Comprobado: la v467 byte por byte en 40 prompts.
- **Va sobre la v466:** con `CONVAU_REQUERIDO=apagado` también se apaga, y apagar la v466 sigue
  dando la v465.

## Cómo se comprobó

### Con el modelo real: 20 mensajes, 33 llamadas

Los 10 casos de la ronda 1, dos veces, por el generador de la rama y el proxy de producción:

- el mismo cliente de lunes a viernes (5 a 9 de octubre, 11:00), Visita hoy con Media, con la
  memoria como la escribe el teléfono;
- el lunes, con Suave y con Alta;
- el miércoles, «No sé si ya pagó» con Suave, Media y Alta.

| | v467 (ronda 1) | v468, 1.ª | v468, 2.ª |
|---|---|---|---|
| La oferta tal cual, al final | 0 de 10 | 10 de 10 | 10 de 10 |
| La visita en otra parte | 10 de 10 | 0 | 0 |
| «personalmente» con la visita | 2 | 0 | 0 |
| Ofertas distintas de lunes a viernes | — | 5 de 5 | 5 de 5 |
| Despedida | 9 «excelente día», 1 «muy buen día» | 8 «¡Que tenga buen día!», 2 «muy buen día» | igual |
| Al banco | 0 | 0 | 0 |
| Llamadas | 12 | 17 | 16 |

- En la 2.ª corrida también se guardó el primer borrador: los 10 ya traían la oferta tal cual y
  ninguna otra visita. Las vueltas de más no fueron por la v468.
- Las dos corridas son de antes de los últimos ajustes (la línea de la hora, la nota como orden, la
  marca que se arrastra y la capa sobre la v466). Esos ajustes no tocan estos 10 casos: van sin
  nota y todos llevan oferta.
- La IA usó palabras que no son tuyas: «saldo vencido» (2), «liquidarlo», «ticket» y «aplicarlo» en
  la 1.ª; «aplicarlo» en la 2.ª. No son de esta versión y van aparte.

### La prueba nueva: `herramientas/cierre-v468.mjs` (en el CI)

68 comprobaciones sin errores (70 con la historia de git):

- **A · el cierre que escoge JS:**
  - las cinco ofertas y las tres firmes, todas con condición y sin «personalmente» ni «hoy»;
  - cinco días seguidos, cinco ofertas distintas;
  - ni la oferta de sus últimos cuatro mensajes ni la despedida del último (por la marca o, sin
    ella, por el texto);
  - 30 clientes el mismo día: salen las cinco y ninguna más de 12 veces.
- **B · cuándo va:**
  - Media sin nota, sí; Alta y el sugerido, la firme (también Alta en «No sé si ya pagó»);
  - la nota que dice cuándo pasas, no; buen cliente, promesa, horario y «cobra los viernes», sí;
  - la nota que niega tu visita como orden, no; «no pases hoy», «no pasar de 300 el abono» y «no ir
    a jurídico» no son eso.
- **C · el prompt por el servidor, en 40 casos:** Suave, Media y Alta; Visita y «No sé si ya pagó»;
  mañana, tarde y noche; Corto y Detallado; sugerido, PAX, plan, abono, teléfono, nueve notas,
  Negociar y la notificación.
  - La oferta va en los 34 que la llevan y en ninguno de los 6 que no.
  - Nada de la visita en «Qué buscas», en Alta, en Suave ni en Detallado.
  - La oferta tal cual en «Además» y en lo que va tal cual; la despedida de JS en el Formato.
  - Tus ejemplos sin la visita.
  - La marca viaja y se arrastra en los mensajes sin oferta.
- **D · la revisión:**
  - el mensaje que obedece pasa;
  - la visita en otra parte es de forma;
  - sin la oferta no pasa;
  - «algún abono» dentro de la oferta no es el parcial; fuera, sí (negativa).
- **E · el arreglo, con tres mensajes reales de la v467:**
  - quita la visita de lo que pide y pone la oferta antes de la despedida;
  - la oferta dicha con otras palabras sale entera (negativa: cortándole la cola quedaba «Si tiene
    la disponibilidad de dar algún abono.» suelto);
  - la visita que trae el monto no se corta.
- **F · el banco y tus 60:**
  - los mismos 60, ninguno con la visita, y solo se quitó la visita;
  - el banco pone la oferta antes de su despedida y la rota.
- **G · lo ya mandado:** va sin la oferta ni la visita, así que «Ya se lo dijiste igual» no la puede
  cambiar.
- **H · el interruptor:**
  - apagado, A a G salen rojo (27);
  - donde no aplica, solo cambian tus ejemplos;
  - el lector apagado no reconocía las órdenes;
  - con la v466 apagada no hay oferta;
  - con la historia, apagado = la v467 (`99e285a`) byte por byte en los 40 prompts.

### Lo que la prueba encontró

- **«Trabaja de noche», «cobra los viernes», buen cliente, promesa incumplida:** sus lectores
  agregan «que te diga a qué hora le encuentras y pasas a su domicilio». Un primer intento les
  quitaba la oferta. Ahora la llevan y esa línea pide solo el día o la hora («Que te diga qué día o
  a qué hora le queda mejor.»).
- **Alta en «No sé si ya pagó»:** la situación lo encaja a Media; la oferta firme la decide el chip
  que tocaste.
- **La oferta dicha con otras palabras por la IA:** cortarle la cola dejaba media oración suelta.
  Ahora sale entera y queda la tal cual.
- **La nota que niega tu visita como orden** («no lo visites») no se reconocía, y la oferta se la
  habría puesto. Ahora se reconoce, detrás del interruptor.
- **La marca de las ofertas se perdía** tras dos mensajes sin oferta (la bolsa guarda dos rondas).
  Ahora se arrastra, como la de tus ejemplos.
- **Las capas de los interruptores:** apagar la v466 ya no daba la v465, porque la v468 seguía
  encima. Ahora va sobre la v466 y se apaga con ella.

### Las pruebas que ya había

Seis esperaban la forma de la v467. Se adaptaron sin cambiar lo que prueban:

- `banco-angel`: con la v468, tus 60 se comparan con `banco-angel-ejemplos-v468.md`.
- `requerido-v466`: el mensaje que obedece lleva la oferta, y «su pago completo» va sin la visita.
- `tono-presion`:
  - el mensaje que obedece lleva la oferta, y cuenta en el largo;
  - «no quisiera llegar dando por hecho» va sin «a su domicilio»;
  - Detallado con Media pide «en cuanto te mande su comprobante, lo revisas».
- `cobro-v464`: el mensaje que obedece lleva la oferta; «la visita va una sola vez» también es de
  forma.
- `ejemplos-angel`:
  - los textos de siempre llevan la oferta como la pondría el código;
  - Corto cuenta una oración tal cual más;
  - Alta va sin «Hoy paso a su domicilio»;
  - la línea nueva de la hora.
- `no-contesta-v467`: con la historia, la comparación con la v466 también apaga el cierre, como las
  pruebas anteriores hacen con las versiones de encima.

### Los pasos del CI

- **Los 35 pasos node dan rc=0 con la v468 encendida** (con la prueba nueva, 68/0).
- **Con `CONVAU_CIERRE=apagado`, los 35 también dan rc=0.** La prueba nueva, apagada, prueba solo
  el interruptor (7/0).
- `pasos-del-ci.py` en verde (63 bloques run) y el YAML se lee bien.
- `node --check` en todo el JS que cambió (los de `www/` como `.mjs`), y `armar-prompt` importa.
- **`compilar-local.py` en verde:** 8,2 min, con las pruebas de Kotlin, el paso nuevo y el APK,
  sobre los mismos archivos del commit.

### Con la historia de git (fuera del CI)

- `cierre-v468` 70/0: apagado = la v467 (`99e285a`) byte por byte en los 40 prompts (system, user,
  revisión y palancas).
- `requerido-v466` 41/0: apagado = la v465 byte por byte en 51 prompts. Se había roto: con la v466
  apagada la v468 seguía encima. Por eso ahora va sobre ella.
- `no-contesta-v467` 28/0, `tono-presion` 59/0, `cobro-v464` 57/0 y `armar-final` en verde.
- **Preexistentes, no de esta versión:** fallan igual, en los mismos casos, que en la v467:
  - `banco-angel` contra la v431 (2);
  - `ejemplos-angel` contra la v459 (1);
  - `recados-banco` contra la anterior al banco de recados (2);
  - `nota-del-gestor` contra la v429 (1);
  - `entrada-cruda` (9) y `neg-libre-servidor` (10) contra `5da6a4f`.

  El CI las salta con `--sin-historia`.

## Límites

- **Las ofertas son frases fijas** (cinco y tres): van tal cual para que la IA no las deforme. Si
  quieres otra o cambiar alguna, se agrega a la lista.
- **El banco usa la despedida de tu plantilla**, no la que rota.
- **Con Alta o «Abono parcial», manda el chip, como ya pasaba:** si tu nota dice que no quiere que
  pases, la oferta va igual. En la v467 esos mismos casos llevaban «hoy paso a su domicilio».
- **Qué oferta salió se guarda en el teléfono**, con las demás marcas del cliente. Si esa memoria se
  borra, JS mira el texto de sus últimos mensajes. Como el teléfono guarda solo los primeros 600
  caracteres y la oferta va al final, puede repetirse una vez.

## Lo que no trae

- **El Centro de envío** sigue con el generador viejo, que habla de la zona y firma «Controla Mx |
  Gestor asignado». Se había dicho que iba en la v468; pasa a la v469.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptor `CIERRE_V468` (sobre `PIDE_REQUERIDO`). Las ofertas, las despedidas y su rotación (`elegirCierreV468`, palanca `angel-cierre:`), y cuándo va (`cierreDelCasoV468`). En `promptAngel`, lo que pide sin la visita y la oferta tal cual al final. La revisión y el arreglo (`sinVisitaModeloV468`, `ponerOfertaV468`). Lo ya mandado sin la oferta. El lector reconoce «no lo visites» (`L_NO_VISITA_V468`) |
| `netlify/lib/ejemplos-angel.mjs` | Escoge el cierre con la memoria del cliente y lo pasa al prompt |
| `netlify/lib/banco-angel.mjs` | Tus 60 sin la visita (`PLANTILLAS_V468`) y la oferta antes de su despedida |
| `netlify/functions/armar-prompt.mjs` | Arrastra la palanca `angel-cierre:` en los mensajes sin oferta |
| `herramientas/cierre-v468.mjs` | Nueva (en el CI) |
| `herramientas/banco-angel-ejemplos-v468.md` | Nuevo: tus 60 sin la visita |
| `herramientas/banco-angel.mjs` · `requerido-v466.mjs` · `tono-presion.mjs` · `cobro-v464.mjs` · `ejemplos-angel.mjs` · `no-contesta-v467.mjs` | Esperan la forma de la v468, y la v467 con el interruptor apagado |
| `.github/workflows/build-apk.yml` | Paso `cierre-v468` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v468 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla nueva, el mapa y el plan |
