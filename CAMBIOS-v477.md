# v477 · El cierre ofrece pasar, no lo anuncia

Angel, al ver los mensajes de la v467 (11-oct): «Están mejor ya, pero lo único que no quiero es que
siempre o que diga "paso personalmente a su domicilio", prefiero cierres como, si requiere o está en
su disponibilidad dar algún abono puedo pasar a su domicilio si lo necesita, que tenga buen día!».

Se trabajó como v468 (PR #46, con la r2 y la r3), pero mientras seguía abierta entraron a `main` la
v469 a la v476 (Clientes, los mapas y los mapas para García; ninguna toca los mensajes): esta es la
**v477**. Se renumeró a v476 y, mientras corrían sus pruebas, ese número lo tomó «Los mapas, también
para García» (PR #54). El 13-oct Angel mandó uno de los que le sigue dando la v467, con «con gusto
paso personalmente a su domicilio a recibirlo. Que tenga un excelente día.»: «Me está generando
este tipo de mensajes siempre. Y no quiero eso». Y al merge: «Si».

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

### Desde la v477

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
- **El día de tu paso va en la oferta.** Si tu nota dice cuándo pasas («el viernes paso por su
  casa», «solo está en la tarde»), la oferta lo lleva: «De acuerdo con lo que me diga, el viernes
  puedo pasar a su domicilio para avanzar con algún abono.». De noche, sin nota, con «mañana».
- **La despedida también rota, con oferta o sin ella:** «¡Que tenga buen día!» (la tuya, la que más
  sale: unas 4 de cada 10), «Que tenga un muy buen día.» y «Que tenga un excelente día.», con sus
  formas de la tarde y la noche. No repite la del último mensaje que le generaste ni la del último
  que generaste para cualquier cliente.
- **Ya no sale el aviso «⚠️ Se pidieron 3 a 5 oraciones tuyas y trae 6».** Desde la v461 el largo
  se pide en palabras, pero la revisión seguía contando oraciones, incluidas las dos de la entrada:
  en Corto avisaba casi siempre. Ahora el largo solo lo revisa la cuenta de palabras.

Un ejemplo real, el mismo cliente el lunes (Visita hoy · Media):

- **v467:** «…si todavía no, dígame si hoy puede quedar al corriente con su pago de *$1,250* para
  pasar a su domicilio a recibirlo. Que tenga un excelente día.»
- **v477:** «…si todavía no, dígame si hoy puede quedar al corriente con su pago de *$1,250*. Si
  tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a recibirlo. ¡Que tenga
  buen día!»

### Cuándo no va la oferta

- **Tu nota trae su propia oración sobre tu paso o lo que buscas con él** (por ejemplo, «pidió que
  pasara el sábado»): manda tu nota, como en la v467, y la despedida es la que escoge JS.
- **Tu nota dice que no quiere que pases:** sin oferta (con la despedida que escoge JS), y la
  revisión no deja ofrecerla.
  - **r3 · También con Alta, «Abono parcial» o lo autorizado** (Angel, 12-oct: «Hazlo»). Hasta la r2
    ahí mandaba el chip y la oferta salía aunque tu nota dijera que no quiere que pases (en la v467,
    «hoy paso a su domicilio»). Del chip se queda lo demás: Alta sigue firme, el parcial sigue
    permitido y lo autorizado va igual. Solo se va la visita, y la IA lee «Tu nota dice que no
    quiere que pases a su domicilio: no le ofreces pasar ni le dices que tendrías que ir.». La
    revisión no la deja, tampoco con otras palabras («ir a su casa», «visitarlo»).
  - **r3 · Y sin chip, ya no queda la visita en ninguna parte del prompt.** La r2 la dejaba en tres
    lugares aunque tu nota dijera que no quiere que pases: de noche («si le dices que pasas a su
    domicilio, que sea mañana»), en Detallado («dile que te diga a qué hora le encuentras») y con
    el pago sugerido, donde «Qué buscas» pedía «pasar a su domicilio a recibirlo» mientras
    «Además» decía «ni le ofreces pasar a su domicilio».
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
- Tus 60 sin la visita quedan en `herramientas/banco-angel-ejemplos-v477.md`. Solo se quitó la
  visita. Las cinco que preguntaban por tu paso («dígame a qué hora puedo pasar hoy a su
  domicilio…», «Necesito saber si paso por su domicilio o si ya quedó atendida la cuenta») ahora
  piden su pago.

### Cómo llega

- **Es del servidor:** llega cuando Netlify publique `main`, con el merge. El APK nuevo solo trae
  la versión (`BUILD_IA` y `CACHE`).
- **Interruptor:** `CONVAU_CIERRE=apagado` (o `CIERRE_V477` en `false`) deja la v467 tal cual.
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

| | v467 (ronda 1) | v477, 1.ª | v477, 2.ª |
|---|---|---|---|
| La oferta tal cual, al final | 0 de 10 | 10 de 10 | 10 de 10 |
| La visita en otra parte | 10 de 10 | 0 | 0 |
| «personalmente» con la visita | 2 | 0 | 0 |
| Ofertas distintas de lunes a viernes | — | 5 de 5 | 5 de 5 |
| Despedida | 9 «excelente día», 1 «muy buen día» | 8 «¡Que tenga buen día!», 2 «muy buen día» | igual |
| Al banco | 0 | 0 | 0 |
| Llamadas | 12 | 17 | 16 |

- En la 2.ª corrida también se guardó el primer borrador: los 10 ya traían la oferta tal cual y
  ninguna otra visita. Las vueltas de más no fueron por la v477.
- Las dos corridas son de antes de los últimos ajustes (la línea de la hora, la nota como orden, la
  marca que se arrastra y la capa sobre la v466). Esos ajustes no tocan estos 10 casos: van sin
  nota y todos llevan oferta.
- La IA usó palabras que no son tuyas: «saldo vencido» (2), «liquidarlo», «ticket» y «aplicarlo» en
  la 1.ª; «aplicarlo» en la 2.ª. No son de esta versión y van aparte.

### Con el modelo real, después de tu pregunta: 28 mensajes, 41 llamadas

Angel: «¿Y funciona con los demás chips? Detallado, normal, etc. Y en el campo "Detalles a saber" no
está funcionando también si escribo algo ahí». El mismo cliente, el jueves 8 a las 11:00, sin
memoria: Corto y Detallado con Suave, Media y Alta, y siete notas («siempre cumple, es buen
cliente», «trabaja de noche», «quedó de dar abono de 500 el lunes y no cumplió», «el viernes paso
por su casa», «no lo visites, él te marca», «tiene un negocio de tacos en la esquina de su casa»,
«cobra los viernes»).

- **La 1.ª corrida (13 mensajes, 22 llamadas)** encontró tres cosas:
  - con «el viernes paso por su casa» volvía lo viejo: «…su pago de *$1,250* para pasar a su
    domicilio a recibirlo. Que tenga un excelente día.» (la r1 dejaba esa nota como la v467);
  - sin oferta («el viernes…», «no lo visites») la despedida no rotaba: «Que tenga un excelente
    día.»;
  - en Corto, el aviso «⚠️ Se pidieron 3 a 5 oraciones tuyas y trae 6» en los cuatro.

  Lo demás ya estaba bien: la oferta tal cual en los 6 de Corto y Detallado y en las notas que la
  llevan, y ninguna otra visita.
- **La 2.ª corrida, ya con el arreglo (15 mensajes, 19 llamadas)**, con «solo está en la tarde» y
  uno de noche de más:
  - «el viernes»: «…dígame si el viernes puede realizar su pago de *$1,250*. De acuerdo con lo que
    me diga, el viernes puedo pasar a su domicilio para avanzar con algún abono. ¡Que tenga buen
    día!»;
  - «en la tarde» y, de noche, «mañana» en la oferta, con «¡Que tenga buena noche!»;
  - «no lo visites»: sin oferta y con «¡Que tenga buen día!»;
  - ningún aviso de oraciones; la oferta en los 13 que la llevan, ninguna otra visita y ninguno al
    banco.
- En las dos casi todos llevan la misma oferta: es el mismo cliente, el mismo día y sin memoria.
  Con días o clientes distintos rota (la prueba de arriba y la del CI).

### Con el modelo real, después de «Hazlo» (r3): 18 mensajes, 29 llamadas

El mismo cliente, el jueves 8, sin memoria. Primero tres casos a las 11:00, dos veces cada uno y en
dos rondas: Alta con «no quiere que pase a su casa», «Abono parcial» con «no lo visites» y lo
autorizado («Liquida con $3,500 en una sola exhibición») con «no quiere que pase a su domicilio».

- **La 1.ª ronda (6 mensajes, 8 llamadas):** ninguno ofrece pasar, los 6 cierran con «¡Que tenga
  buen día!» y la revisión no les marca nada. Pero con lo autorizado, el primer intento de la IA
  usó tu nota para presionar las dos veces: «Dígame cómo prefiere atenderlo hoy para que no tengamos
  que pasar a su domicilio.» y «…para que evitemos que tenga que pasar a su domicilio.». La
  revisión lo paró (es de fondo) y la segunda vuelta salió limpia, pero costaba una llamada más.
- **Por eso, con esos chips, la IA ahora lee en «Además»:** «Tu nota dice que no quiere que pases a
  su domicilio: no le ofreces pasar ni le dices que tendrías que ir.». Sin chip no va: ahí ya va la
  línea de tu nota («No le pones hora ni le ofreces pasar a su domicilio»).
- **La 2.ª ronda, ya con esa línea (6 mensajes, 7 llamadas):** lo autorizado, limpio al primer
  intento las dos veces; ninguno ofrece pasar ni lo menciona, todos con «¡Que tenga buen día!» y
  sin marcas. La llamada de más fue de «Abono parcial»: la IA escribió «abono parcial», que no es
  palabra tuya (regla de la v466), no por la visita.
- Alta, por ejemplo: «…Le pido que hoy quede su pago de *$1,250*. Si ya lo realizó, envíeme el
  comprobante para confirmarlo; mientras no se ponga al corriente, se siguen generando intereses
  moratorios. ¡Que tenga buen día!». En la r2 llevaba «Si lo necesita, puedo pasar a su domicilio a
  recibirlo.».
- **La 3.ª ronda, la nota sin chip donde la r2 dejaba la visita (6 mensajes, 14 llamadas):** de
  noche, en Detallado y con el pago sugerido de *$600*, dos veces cada uno. Ninguno menciona la
  visita, ni en el primer intento; de noche pide para «mañana» y cierra con «¡Que tenga buena
  noche!». Las vueltas de más fueron por el largo («quedó más corto»: en Detallado, 67 y 71
  palabras de 100 a 145), una cifra que no salió tal cual y un calco de tus ejemplos; la banda de
  largo es la misma que en la r2.

### Con el modelo real, el caso que mandó Angel el 13-oct: 3 mensajes, 5 llamadas

Guadalupe, «No sé si ya pagó» con Suave, Detallado y lo autorizado («Regulariza hoy con $1,628»),
el martes 13 a las 10:00; su día de pago fue el domingo.

- **La v467 (la que está en uso)** lo repite: «…si me dice que hoy mismo puede hacerlo, con mucho
  gusto paso personalmente a su domicilio a recibirlo para dejarlo atendido. Que tenga un excelente
  día.». Sale de su prompt: «Qué buscas» pide «pasar a su domicilio a recibirlo».
- **La v477**, dos veces: «…le comento que tengo autorizado para su cuenta regularizar hoy con
  $1,628. Si lo necesita, puedo pasar a su domicilio a recibirlo. ¡Que tenga buen día!».
- La frase de su mensaje «con ese monto queda cubierto su atraso al día de hoy junto con su próximo
  pago semanal» no salió en ninguno de los tres con ese autorizado. Si venía en lo que capturó como
  autorizado, la IA lo repite.

### La prueba nueva: `herramientas/cierre-v477.mjs` (en el CI)

86 comprobaciones sin errores con la r3 (88 con la historia de git; 77 y 79 en la r2), 9 con el
interruptor apagado:

- **A · el cierre que escoge JS:**
  - las cinco ofertas y las tres firmes, todas con condición y sin «personalmente» ni «hoy»;
  - cinco días seguidos, cinco ofertas distintas;
  - ni la oferta de sus últimos cuatro mensajes ni la despedida del último (por la marca o, sin
    ella, por el texto);
  - 30 clientes el mismo día: salen las cinco y ninguna más de 12 veces;
  - r2: sin oferta, la despedida igual rota y las ofertas que ya salieron siguen en la marca; el
    día va delante de «puedo».
- **B · cuándo va:**
  - Media sin nota, sí; Alta y el sugerido, la firme (también Alta en «No sé si ya pagó»);
  - la nota que dice cuándo pasas, sí, con ese día (r2); buen cliente, promesa, horario y «cobra los
    viernes», sí;
  - la nota que niega tu visita como orden, no; «no pases hoy», «no pasar de 300 el abono» y «no ir
    a jurídico» no son eso;
  - r3: «no quiere que pase a su domicilio» con Alta, «Abono parcial» o lo autorizado, no.
- **C · el prompt por el servidor, en 46 casos:** Suave, Media y Alta; Visita y «No sé si ya pagó»;
  mañana, tarde y noche; Corto y Detallado; sugerido, PAX, plan, abono, teléfono, nueve notas (r3:
  y «no quiere que pases» con Alta, «Abono parcial», lo autorizado, de noche, en Detallado y con el
  sugerido), Negociar y la notificación.
  - La oferta va en los 36 que la llevan y en ninguno de los 10 que no.
  - r3: con Alta, «Abono parcial» o lo autorizado y «no quiere que pases», nada de la visita (fuera
    de tus ejemplos y de la nota misma), la línea «no le ofreces pasar ni le dices que tendrías que
    ir» en «Además» y la revisión no deja ofrecer pasar (de fondo). Sin chip esa línea no va: va la
    del lector.
  - r3: con «no quiere que pases», con chip o sin él (8 casos), nada del prompt le pide la visita.
  - r2: la nota que dice cuándo pasas y la noche, con su día en la oferta; sin oferta, la despedida
    de JS en el Formato, la revisión y la marca; sin el conteo de oraciones.
  - Nada de la visita en «Qué buscas», en Alta, en Suave ni en Detallado.
  - La oferta tal cual en «Además» y en lo que va tal cual; la despedida de JS en el Formato.
  - Tus ejemplos sin la visita.
  - La marca viaja y se arrastra en los mensajes sin oferta.
- **D · la revisión:**
  - el mensaje que obedece pasa;
  - la visita en otra parte es de forma;
  - sin la oferta no pasa;
  - «algún abono» dentro de la oferta no es el parcial; fuera, sí (negativa);
  - r2: con «el viernes paso por su casa», el mensaje que obedece pasa;
  - r3: Alta con «no quiere que pase a su domicilio»: el que obedece pasa; con «paso personalmente a
    su domicilio», no, tampoco relajada (es de fondo), ni dicho de otro modo («…que no tenga que ir
    a su casa», «…no tengo que visitarlo»); «que no deje que pase más tiempo» sí pasa.
- **E · el arreglo, con tres mensajes reales de la v467:**
  - quita la visita de lo que pide y pone la oferta antes de la despedida;
  - la oferta dicha con otras palabras sale entera (negativa: cortándole la cola quedaba «Si tiene
    la disponibilidad de dar algún abono.» suelto);
  - la visita que trae el monto no se corta;
  - r2: sin oferta, pone la despedida de JS (si falta o es de otra hora) y ninguna oferta.
- **F · el banco y tus 60:**
  - los mismos 60, ninguno con la visita, y solo se quitó la visita;
  - el banco pone la oferta antes de su despedida y la rota.
- **G · lo ya mandado:** va sin la oferta ni la visita (r2: también con su día), así que «Ya se lo
  dijiste igual» no la puede cambiar.
- **H · el interruptor:**
  - apagado, A a G salen rojo (35);
  - apagado, la revisión vuelve a contar oraciones (negativa);
  - donde no aplica, solo cambian tus ejemplos;
  - el lector apagado no reconocía las órdenes;
  - con la v466 apagada no hay oferta;
  - r3: apagado, Alta con «no quiere que pase a su domicilio» vuelve a pedir «hoy paso a su
    domicilio» (negativa);
  - con la historia, apagado = la v467 (`99e285a`) byte por byte en los 46 prompts.

Con el código de la r2, la prueba da 7 en rojo: las de la r3.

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
- **Con la ronda 3, después de tu pregunta:** la nota que dice cuándo pasas, la despedida sin oferta
  y el aviso de oraciones (arriba).
- **r3 · Con lo autorizado y «no quiere que pase a su domicilio»,** la IA usaba tu nota para
  presionar («…para que no tengamos que pasar a su domicilio»). Ahora lee la línea de «Además»
  (arriba).
- **r3 · Con esa nota, sin chip, la r2 dejaba la visita en tres lugares del prompt** (de noche, en
  Detallado y con el sugerido), y la revisión no atrapaba «ir a su casa» ni «visitarlo» con chip.
  Las dos cosas, arregladas.
- **Las capas de los interruptores:** apagar la v466 ya no daba la v465, porque la v477 seguía
  encima. Ahora va sobre la v466 y se apaga con ella.

### Las pruebas que ya había

Seis esperaban la forma de la v467. Se adaptaron sin cambiar lo que prueban:

- `banco-angel`: con la v477, tus 60 se comparan con `banco-angel-ejemplos-v477.md`.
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

Con la v477 (con `main` hasta su v476, «Los mapas, también para García»):

- **Los 35 pasos node dan rc=0 encendida** (la prueba nueva, 86/0; `ejemplos-angel`, 273/0) **y con
  `CONVAU_CIERRE=apagado`** (la prueba nueva, 9/0).
- **`compilar-local.py` en verde:** 8,5 min, con las pruebas de Kotlin (las de los mapas de esa
  v476 incluidas), el paso `cierre-v477` y el APK.
- `pasos-del-ci.py` en verde (65 bloques run) y `node --check` en el JS que cambió.
- `cierre-v477` espera antes de salir en sus dos procesos hijo, como las demás desde esa v476.

Con `main` hasta la v475 (antes de que la v476 de `main` entrara):

- **Los 35 pasos node dan rc=0 encendida** (la prueba nueva, 86/0; `ejemplos-angel`, 273/0) **y con
  `CONVAU_CIERRE=apagado`** (la prueba nueva, 9/0).
- **`compilar-local.py` en verde:** 10,3 min, con las pruebas de Kotlin, el paso `cierre-v477` y el
  APK, sobre el árbol con `main`.
- `pasos-del-ci.py` en verde (65 bloques run), el YAML se lee bien y `node --check` en todo el JS
  que cambió.

Con la r3:

- **Los 35 pasos node dan rc=0 con la v477 encendida** (la prueba nueva, 86/0; `ejemplos-angel`,
  273/0) **y con `CONVAU_CIERRE=apagado`** (la prueba nueva, 9/0; `ejemplos-angel`, 273/0).
- `node --check` en todo el JS que cambió.

Con la r2:

- **Los 35 pasos node dan rc=0 con la v477 encendida** (la prueba nueva, 77/0). En la corrida,
  `ejemplos-angel` salió rojo en dos comprobaciones que esperaban la r1 (la nota con su día aún sin
  oferta). Se adaptaron y, corrida otra vez, da 273/0.
- **Con `CONVAU_CIERRE=apagado`, los 35 dan rc=0** (la prueba nueva, apagada, 8/0; `ejemplos-angel`
  ya con lo adaptado).
- `node --check` en todo el JS que cambió.

En la r1:

- Los 35 pasos node dieron rc=0 encendida (la prueba nueva, 68/0) y con `CONVAU_CIERRE=apagado`
  (la prueba nueva, apagada, prueba solo el interruptor: 7/0).
- `pasos-del-ci.py` en verde (63 bloques run) y el YAML se lee bien. La r2 no toca el workflow.
- `node --check` en todo el JS que cambió (los de `www/` como `.mjs`), y `armar-prompt` importa.
- **`compilar-local.py` en verde:** 8,2 min, con las pruebas de Kotlin, el paso nuevo y el APK,
  sobre los mismos archivos del commit. La r2 no toca Kotlin, XML ni el workflow.

### Con la historia de git (fuera del CI)

- `cierre-v477` 88/0 con la r3, con `main` hasta la v475 y con `main` hasta su v476 (79/0 en la r2,
  70/0 en la r1):
  apagado = la v467 (`99e285a`) byte por byte en los 46 prompts (system, user, revisión y palancas).
  La v467 la busca por el interruptor (`CONVAU_CIERRE`): por `CIERRE_V477` encontraría el commit
  del renombre.
- `requerido-v466` 41/0: apagado = la v465 byte por byte en 51 prompts. Se había roto: con la v466
  apagada la v477 seguía encima. Por eso ahora va sobre ella.
- `no-contesta-v467` 28/0, `tono-presion` 59/0, `cobro-v464` 57/0 y `armar-final` 301/0 (en la
  r1, la r2, la r3 y las dos corridas con `main`).
- **Preexistentes, no de esta versión:** fallan igual, en los mismos casos, que en la v467 (en la
  r1, la r2, la r3 y las dos corridas con `main`):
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
- **En «No sé si ya pagó» con Alta y tu nota «no quiere que pases»** manda tu nota entera, como
  desde antes de la v477: sin oferta, pero «Qué buscas» dice «Sin presionar: que te avise por aquí»
  aunque el tono diga Alta. Ahí la situación encaja la presión a Media y el lector de la nota ve
  esa. No es de esta versión (la v467 hacía lo mismo); si lo quieres firme, va aparte.
- **Qué oferta salió se guarda en el teléfono**, con las demás marcas del cliente. Si esa memoria se
  borra, JS mira el texto de sus últimos mensajes. Como el teléfono guarda solo los primeros 600
  caracteres y la oferta va al final, puede repetirse una vez.

## Lo que no trae

- **El Centro de envío** sigue con el generador viejo, que habla de la zona y firma «Controla Mx |
  Gestor asignado». Se había dicho que iba con este cambio; queda para una entrega siguiente.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptor `CIERRE_V477` (sobre `PIDE_REQUERIDO`). Las ofertas, las despedidas y su rotación (`elegirCierreV477`, palanca `angel-cierre:`), y cuándo va (`cierreDelCasoV477`). En `promptAngel`, lo que pide sin la visita y la oferta tal cual al final. La revisión y el arreglo (`sinVisitaModeloV477`, `ponerOfertaV477`). Lo ya mandado sin la oferta. El lector reconoce «no lo visites» (`L_NO_VISITA_V477`). r2: el día de tu paso en la oferta (`ofertaConDiaV477`), la despedida sin oferta y, con el tono, sin el conteo de oraciones. r3: «no quiere que pases» manda con cualquier chip (`cierreDelCasoV477`; en `promptAngel`, sin la visita, la línea en «Además» y la revisión de fondo) y, sin chip, sin la visita de noche, en Detallado y con el sugerido |
| `netlify/lib/ejemplos-angel.mjs` | Escoge el cierre con la memoria del cliente y lo pasa al prompt (r2: la despedida siempre; la oferta, cuando va) |
| `netlify/lib/banco-angel.mjs` | Tus 60 sin la visita (`PLANTILLAS_V477`) y la oferta antes de su despedida |
| `netlify/functions/armar-prompt.mjs` | Arrastra la palanca `angel-cierre:` en los mensajes sin oferta |
| `herramientas/cierre-v477.mjs` | Nueva (en el CI); r3: seis casos de la matriz y sus comprobaciones |
| `herramientas/banco-angel-ejemplos-v477.md` | Nuevo: tus 60 sin la visita |
| `herramientas/banco-angel.mjs` · `requerido-v466.mjs` · `tono-presion.mjs` · `cobro-v464.mjs` · `ejemplos-angel.mjs` · `no-contesta-v467.mjs` | Esperan la forma de la v477, y la v467 con el interruptor apagado |
| `.github/workflows/build-apk.yml` | Paso `cierre-v477` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v477 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla nueva, el mapa y el plan (r3: la nota manda con cualquier chip) |
