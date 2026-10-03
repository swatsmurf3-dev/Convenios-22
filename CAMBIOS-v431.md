# v431 · Plantillas sin $0 (García) y «Detalles a saber» con buen contexto

Dos cosas en esta versión:
- **El arreglo del $0 de García** (abajo, primero), que necesita APK.
- **Los lectores de la nota** («Detalles a saber» con buen contexto), que era la v430 de esta
  rama. La v430 de `main` se la quedó el cambio al sitio de Netlify magenta-chaja-f4a2b0 (PR #12),
  así que esto pasó a ser la v431. Es lo mismo que Angel ya probó; solo cambió el número.

---

## 1 · Las plantillas ya no salen con $0

Angel, 3-oct: «revisa porque los mensajes del gestor García cuando pone una cantidad al generar el
mensaje sale $0».

### Qué pasaba

- En la hoja Mensaje, «Qué mandar» tiene «Escribir con IA» y cuatro plantillas: Recordatorio,
  Vencido, Gracias y Bienvenida.
- Con una plantilla, «Generar» no lee lo tecleado en «Cifras del mensaje»: cambia `{cuota}` por la
  cuota semanal del cliente y `{saldoPend}` por pagos pendientes × cuota.
- Los clientes de ruta (la cartera que viene del banco) no traen cuota semanal. Por eso salía
  «Monto a pagar: $0», «Saldo pendiente total: $0» o «Hemos recibido su pago de $0», aunque
  García hubiera escrito 1,533 en «Pago requerido». Con la cuota guardada como texto («1,500») salía
  «$NaN».
- La plantilla elegida se queda puesta al abrir otro cliente: basta tocar «Recordatorio» una vez
  para que todos los siguientes salgan igual y con $0.
- A Angel no le pasaba porque genera con «Escribir con IA» o con convenios que sí tienen cuota.

### Qué cambia

- **Convenio con cuota:** la plantilla sale como siempre.
- **Cliente sin cuota:** `{cuota}` lleva la cantidad que el gestor escribió en «Cifras del
  mensaje»: el pago sugerido si el chip está en Sugerido, y si no, el pago requerido.
- **Sin cantidad escrita**, o una plantilla con `{saldoPend}` a un cliente sin cuota o sin número
  de pagos: no se arma el texto. La hoja dice por qué y qué hacer («Escribe la cantidad en Cifras
  del mensaje (Pago requerido) o usa Escribir con IA»). Nunca «$0».
- Las plantillas guardadas a mano (Ajustes → Plantillas de WhatsApp, `pers:`) se mandan tal cual,
  como siempre.
- Igual en la hoja de Kotlin (`MensajeHoja.kt`: `textoPlantilla`, `montoDeHoja`,
  `avisoPlantillaSinCifra`, `generar`) y en su gemela de JS (`index.html`: `_msgTextoPlantilla`,
  `_msgMontoDeHoja`, `_msgAvisoPlantillaSinCifra`, `_msgGenerar`). No toca funciones protegidas.

### Lo que no cambia (a propósito)

- La plantilla sigue quedándose elegida al abrir otro cliente. Ya no da $0, pero sigue así.
- La plantilla del Centro de envío también pone `{cuota}` del cliente; con clientes de ruta sale
  «$0». Ahí no hay campo para escribir la cantidad, así que queda pendiente de decidir qué poner.
- «Gracias» a un cliente de ruta dice «Llevamos 0 de 0 pagos».

### Cómo se comprobó

- `herramientas/plantilla-sin-cero.mjs` (nueva, en el CI junto a `espejo-mensaje`). Corre las
  funciones reales de `index.html` en 1,120 combinaciones y comprueba cuatro cosas:
  - la cantidad escrita aparece;
  - sin cantidad hay aviso;
  - el convenio sale como antes;
  - ningún texto lleva $0.
  Compara los avisos con los de Kotlin y planta el código de la v430 como negativo. Sobre el código
  anterior sale **rojo** («Monto a pagar: $0» y 540 casos más); con el arreglo, verde.
- `PlantillaSinCeroTest.kt` (JUnit, nueva) y `MensajeHojaTest.kt` regenerado: el caso 44
  («Pago requerido» 760 + Recordatorio) daba «$0» y ahora lleva la cantidad.
- Se reprodujo antes del arreglo compilando el Kotlin real: cliente de ruta + «Pago requerido»
  1533 + Recordatorio → «Monto a pagar: $0».
- Sobre la rama ya unida con `main`:
  - los 28 pasos node del CI en verde, `plantilla-sin-cero` incluido;
  - `node --check` en los 6 `<script>` de `index.html`;
  - `pasos-del-ci.py`, el YAML parseado y `balance-kotlin.py`;
  - `compilar-local.py`: todo en verde en 4.9 min, JUnit y APK verificado.

---

## 2 · «Detalles a saber» con buen contexto

Lo pidió Angel después de la v429:

> «Quiero que el texto o dato que ingresé en ese apartado lo use con buen contexto, no solo con esa situación.»

> «Faltan los más comunes: no me contestó la última vez, no me contestó el día 22 de septiembre o otra fecha, me comentó que hoy pagaría, me pidió contactarla hoy, quería información hoy, me pidió revisar si había alguna oferta el día de hoy…»

En la v429 la nota ya entraba arriba y en positivo, pero el modelo copiaba el ejemplo del ángulo y la nota casi no cambiaba nada: con «trabaja de noche» o «queda de dar abono el sábado» el mensaje salía igual que sin nota.

## Qué cambia para el gestor

El código lee la nota por tipo y cambia lo que el modelo copia. Puede cambiar la entrada, la oración de la cuenta, el ángulo (o pone una oración propia de la nota en su lugar), el día, la franja y el trato. También cambia lo que la revisión no deja decir.

### Las seis notas más comunes

Textos reales del modelo (jueves 1-oct, 17:00, Presión Media, Normal):

| Si escribes | El mensaje |
|---|---|
| «No me contestó la última vez» | «Buenas tardes, señor Israel, le vuelvo a escribir por su crédito de Banco Azteca. … Si tiene algún abono, con que me conteste este mensaje hoy paso a su domicilio a recibirlo a la hora que me diga…» |
| «No me contestó el día 22 de septiembre» | «Hola, buenas tardes, señor Israel, le escribí el martes 22 de septiembre y hoy le escribo de nuevo por su crédito. … con que me conteste este mensaje…» |
| «le marqué el lunes y no contestó» | «…le marqué el lunes y le escribo por su crédito.» |
| «Me comentó que hoy pagaría» | «Como me comentó que hoy podría dar su abono, con gusto paso a su domicilio a recibirlo, nada más me dice a qué hora» |
| «dijo que hoy deposita» o «va a pagar a Elektra» | «Como me comentó que hoy haría su depósito, si ya lo hizo me manda foto de su comprobante por favor» |
| «Me pidió contactarla hoy» | «Como me pidió, le escribo hoy por su cuenta (…), que tiene un atraso de $1,533.» |
| «Quería información hoy» | «Como me pidió, le comparto la información de su cuenta (…): tiene un atraso de $1,533.» Sin el monto: «Con gusto le paso el monto de su atraso, nada más me dice si por aquí o en su domicilio». |
| «Me pidió revisar si había alguna oferta» | Sin oferta del PAX: «Lo de la oferta que me pidió ya lo estoy revisando, eso lo autoriza el banco, en cuanto tenga respuesta le aviso» (ese día no le pide abono). Con la oferta del PAX: «Como me pidió, revisé su cuenta y le tengo autorizado…» |

### Los demás tipos de nota

| Si escribes | El mensaje |
|---|---|
| «queda de dar abono el sábado», «mañana me paga» | «Para el sábado con gusto paso a su domicilio a recibir su abono, nada más me dice a qué hora». Ya no le pide el abono para hoy. |
| «quedó de pagar el lunes y no pagó» | La promesa va una vez, como hecho: «El lunes quedamos en un abono.» Ya no se lee como «ya pagó» (antes le pedía el comprobante de un pago que no hizo). |
| «pide que le espere hasta la otra semana» | «Si gusta, me dice qué día de la próxima semana paso a su domicilio a recibir su abono» |
| «solo los fines de semana está en su casa» (entre semana) | «…nada más me dice qué día del fin de semana lo encuentro y paso a su domicilio a recibirlo» |
| «en la mañana no está, mejor en la tarde» o «no está en la mañana» | «…puedo pasar en la tarde a su domicilio a recibirlo». Antes salía «paso en estos días». |
| «Pidió que pasara hoy en la tarde, no me ha confirmado» | «Como me pidió, puedo pasar hoy en la tarde a su domicilio a recibir su abono, nada más me confirma por aquí» |
| «quiere liquidar, preguntó si hay descuento» | «Sobre liquidar su cuenta, con gusto lo reviso, eso lo autoriza directamente el banco, si gusta paso a su domicilio para revisarlo». Nunca un descuento ni una cifra. |
| «siempre cumple, es buen cliente», «dio 300 la semana pasada» | «Gusto en saludarlo nuevamente.» Sin «o un parcial» al buen cliente. La cifra de la nota nunca se usa. |
| «se quedó sin trabajo», «le bajaron las horas» | El ángulo cede («aunque sea un parcial»). Nunca se le dice lo que le pasa. |
| «falleció su mamá», «lo operaron», «está embarazada» | Sin prisa: él dice la hora. Nunca se menciona. |
| «trabaja de noche», «cobra la quincena el 15» | Él dice la hora. Ni su horario ni cuándo cobra se mencionan. |
| «su esposa es la que contesta», «tiene un puesto en el mercado» | No se nombra a la esposa ni el mercado: el abono se recibe en su domicilio. |
| «no mencionar el monto» | La cuenta va sin la cifra. |
| «llevar recibo» | Es un pendiente tuyo: no se le dice. |
| «quedó de dar 200 el viernes», «quiere pagar 200 el lunes», «dijo q el viernes», «quedó de pagar el sab» | La promesa con su día: «Para el sábado con gusto paso…». Los días cortos («sab», «vie», «mier», «lun») se leen; «dom» no, porque también es «domicilio». |
| «le pagan el viernes y abona» | «Para mañana con gusto paso…» (el día del cobro es el del abono). |
| «no le alcanzó», «me dejó plantado», «se le complicó», «quedó de pagar el lunes, todavía no paga» | La promesa se cayó: «El lunes quedamos en un abono.» y lo de hoy. Con «porque no le alcanzó» es la razón de una promesa que sigue en pie. |
| «pidió chance al lunes», «pidió tiempo», «esta semana no puede» | El plazo: «Para el lunes…» o «Si gusta, me dice qué día de la próxima semana paso…». |
| «hasta fin de mes», «una prórroga de 2 semanas», «hasta la quincena» | «Si gusta, me dice qué día paso a su domicilio…», sin «de la próxima semana»: no le acorta el plazo. |
| «solo está los sábados» | «…me dice qué día del fin de semana lo encuentro…». Si hoy es sábado, el mensaje es para hoy. |
| «pidió que pasara en la mañana», escrito en la tarde | «Mañana en la mañana puedo pasar a su domicilio a recibir su abono, nada más me confirma por aquí». Sin «como me pidió»: lo pidió para hoy. Lo mismo con «hoy en la tarde» escrito de noche. |
| «pidió que pasara la otra semana / cuando cobre», «que le escribiera a fin de mes» | Ya no sale «Como me pidió… hoy»: entra como texto. |
| «no quiere que pase a su casa» | «Si tiene oportunidad de dar algún abono, nada más me avisa por aquí». Nunca le ofrece pasar. |
| «depositó 300 ayer» (sin acento) | Ya pagó: «Para revisar su pago, nada más me manda la foto de su comprobante…». |
| «hoy no trae dinero, queda de dar abono el sábado» | El sábado (antes la promesa se perdía en «en estos días»). |
| «ofreció 2000 para liquidar» | «Sobre liquidar su cuenta, con gusto lo reviso, eso lo autoriza directamente el banco…». La cifra nunca se usa. |
| «siempre paga tarde», «buena gente pero no paga», «antes era buen cliente» | Ya no es buen cliente: sin «Gusto en saludarlo nuevamente». |
| «dijo que hoy paga, no pudo», «… pero me dejó plantado» | La promesa de hoy se cayó: ya no sale «Como me comentó que hoy…». |
| «quedó de pagar el lunes, ahora dice que el viernes» | Gana el día nuevo; el viejo no se exige. |
| «esta semana no puede, quedó de pagar el sábado» | El sábado (antes «qué día de la próxima semana»). |
| «pidió que le espere hasta noviembre» | «…me dice qué día paso…», sin «la próxima semana». |
| Pago sugerido con «pidió más tiempo» o «solo fines de semana» | El prompt ya no pide nada «para hoy». |
| «pidió más tiempo» con un plan del PAX | El plan autorizado se puede escribir («un plan de 4 pagos…»). |

### La Extensión con la nota

«Detallado» con la oración de la nota también lleva su segundo punto, como se aprobó en la v424 (base, trato, ángulo y segundo punto). Antes de este arreglo, con nota salía casi del largo de «Normal». Lo notó Angel en campo.

- **El segundo punto que va con cada oración.** Ninguno contradice la nota ni pide otra cosa:
  - «Como me comentó», el plazo y el fin de semana: «Antes de pasar le mando mensaje para confirmar que esté en su domicilio.» o «No es necesario que sea el pago completo, lo que tenga a la mano está bien.»
  - «Como me pidió… nada más me confirma», el depósito y «me avisa por aquí»: el del pago completo.
  - Liquidar: el de «antes de pasar le mando mensaje».
  - «Lo estoy revisando» y «le paso el monto»: ninguno, porque ese día el mensaje no pide nada.
- **Promedio de palabras en el modelo real** (Corto / Normal / Detallado):

| Nota | v429 | v431 antes | v431 ahora |
|---|---|---|---|
| sin nota | 49 / 63 / 86 | 49 / 63 / 86 | 49 / 63 / 86 |
| «Me comentó que hoy pagaría» | 53 / 63 / 86 | 54 / 60 / 67 | 54 / 60 / 83 |
| «queda de dar abono el sábado» | 49 / 63 / 86 | 50 / 56 / 63 | 50 / 56 / 79 |
| «dijo que hoy deposita» | 49 / 63 / 86 | 49 / 56 / 63 | 49 / 56 / 79 |
| «pidió que pasara hoy en la tarde» | 49 / 63 / 86 | — | 48 / 58 / 81 |
| «solo los fines de semana está» | 49 / 63 / 86 | — | 51 / 62 / 85 |
| «Me pidió revisar si había alguna oferta» | 58 / 63 / 86 | 56 / 58 / 65 | 56 / 58 / 65 |

«Normal» con nota queda algo más corto que sin nota, porque la oración de la nota es más corta que la del ángulo. Sigue siendo una oración, como manda «Normal».

### Lo que no hace, a propósito

- **No le atribuye al cliente lo que dijo otra persona.** Con «su mamá dijo que hoy le da el abono», «contestó su esposa, dijo que hoy paga», «contestó una señora», «su señora dijo…» o «alguien contestó…» no dice «Como me comentó…». El día sí se usa. Si la otra persona solo se nombra («Me comentó que hoy pagaría, vive con su mamá»), lo que dijo el cliente sí se usa.
- **Con Pago sugerido, la cifra no se le atribuye.** Nunca «Como me comentó que hoy podría dar su abono de $300»: la cifra va en su propia oración, «Su pago sugerido es de $300.», y la revisión caza si el modelo la mete en lo que él dijo.
- **No confunde lo que él haría con un pedido.** «Dijo que me marcaría» no es «Como me pidió, le escribo».
- **La parte del día de otro lugar no es tu paso.** «Vende en el mercado, ahí lo encuentro en la mañana» no se vuelve «paso en la mañana a su domicilio».
- **«Que lo esperara afuera / un rato» no es un plazo.**
- **Lo que dijo el gestor no es lo que comentó el cliente.** «Le recordé que hoy paga» no da «Como me comentó…».
- **Una promesa negada no es promesa.** «Dijo que no va a poder pagar», «tampoco va a pagar», «si tuviera pagaría» entran como texto.
- **«La que contestó», «quien contestó», «contestó otra»** son otra persona: no se le atribuye al titular.
- **Lo que pidió para otro día** («que pasara otro día», «ayer pidió que…») no sale como «Hoy puedo pasar… como me pidió».
- **Tu intento solo si fue mensaje o llamada a él.** «Lo busqué el lunes», «hablé con él» o «le marqué a su esposa» no dan «le escribí el lunes».
- **Lo que paga a otros no es su abono:** «cobra la quincena y paga la tanda», «da 2000 de luz».
- **«Le depositan» (su sueldo) no es su depósito.**
- **Tu ausencia de la semana manda:** «esta semana no paso, dijo que el sábado paga» sigue en «en estos días».
- **«Como me pidió… hoy» solo si se entendió el cuándo.** «Pidió que pasara el finde / en cuanto cobre / el 5 de oct» o «que le marcara el dom» entran como texto; solo un cuándo que se leyó (hoy, mañana, el sábado, el 10, en la tarde) da la oración.
- **Lo que preguntaste u ofreciste tú no es lo que él dijo:** «le pregunté si hoy paga», «le pregunté si quería info», «le dije que le esperaba».
- **La promesa que la misma nota deshace o condiciona va como texto:** «dijo que paga hoy y no va a poder», «…, siempre no», «…si le prestan», «pidió que pasara mañana pero luego dijo que no».
- **El día de lo que dijo antes no se cuenta desde hoy:** «el martes quedó de depositar mañana» o «antier dijo que paga mañana» van como texto.
- **El intento a otra persona no es a él:** «le marqué al aval el lunes» no da «le marqué el lunes».
- **Lo pedido después manda:** «quedó de pagar el sábado, pero pidió que pasara hoy» da «Hoy puedo pasar… como me pidió»; «…, ahora pide más tiempo» va como texto.
- **El mismo cliente, otro mensaje:** la oración de la nota ya no choca con «Ya se lo dijiste igual en otro mensaje» (antes, desde el segundo mensaje con la misma nota, la revisión la tachaba).
- **No invierte un pedido negado.** «No quiere que le escriba» o «no le interesa la oferta» no salen como «Como me pidió…»: entran como texto, como en la v429. «No quiere que pase a su casa» tiene su oración (arriba).
- **No promete una oferta que ya se negó.** Con «preguntó por descuento, le dije que no» o «no aplica», nada de «lo estoy revisando».
- **No inventa tu intento.** Con «dijo que le marque el viernes», la entrada no dice «le marqué el viernes».
- **Con Presión Alta manda el chip.** El ángulo y el día de la nota no cambian el mensaje; lo que no se dice sigue sin decirse.
- **Con Pago sugerido, la oferta del PAX o «Abono parcial» manda el chip.** Si el chip no deja usar la oración de la nota, la nota entra como texto, como en la v429.
- **Lo que ningún lector reconoce entra como en la v429.** Ejemplo: «trae carro nuevo».

### Cambia una regla de la v429

En la v429, lo que decía el cliente («quedó de pagar el viernes») no movía tu paso. Ahora sí: «Para el viernes con gusto paso…». Lo que tú dices de tu paso («mañana paso») sigue ganando.

## El arreglo

Todo en el servidor (`netlify/lib/prompt-gestor.mjs`), salvo tres piezas que también usa el teléfono (`www/`). JS calcula.

- **`leerNotaGestor`** parte la nota en cláusulas y la lee sin acentos, con una regla por tipo. Devuelve:
  - el tipo de nota;
  - los ángulos que prefiere o quita;
  - una oración propia (`ANGULOS_NOTA`: comento, deposito, confirma, liquidar, revisando, quedia, finde, info, pidioOferta, poraqui);
  - el día y la franja;
  - la entrada («le escribí…»);
  - la oración de la cuenta («Como me pidió…»);
  - el trato;
  - lo que la revisión prohíbe.
- **Precisión primero.** Lo que afirma algo del cliente («Como me comentó…», «Como me pidió…», «… quedamos en un abono.», «le escribí el martes…») sale solo con formas seguras:
  - un cuándo que se leyó;
  - la cláusula sin otra persona, sin lo que dijo el gestor y sin lo que la deshace o la condiciona;
  - un día sin «pasado», «otro» o dos días juntos.
  - Lo dudoso entra como texto, como en la v429.
- **Lo reconocido ya no entra al prompt**, así que el modelo no lo puede recitar. Solo entra lo que nadie reconoció.
  - Excepción: en «Saber qué pasó», o cuando el chip no deja usar lo reconocido, la nota entra entera.
- **La revisión** (`vGestor`) recibe lo que la nota prohíbe:
  - terceros, lugares y lo delicado;
  - su horario y la cifra de la nota;
  - el descuento y el reclamo («como quedamos»);
  - tus pendientes;
  - citar lo que pidió para otro momento.
- **Un choque se resuelve a favor de lo que otra regla manda**, nunca prohibiéndolo:
  - la franja de tu paso;
  - «su domicilio» del ángulo;
  - el «hoy mismo» de Presión Alta;
  - la cifra del Pago sugerido o del PAX;
  - el plan elegido o el del PAX;
  - «qué pasó con sus pagos»;
  - el «día N» de la promesa con el cobro el mismo día.
- **El mismo cliente, otro mensaje.** Lo que el prompt manda copiar (la oración de la nota) no cuenta como «Ya se lo dijiste igual». `frasesCompartidasIA` recibe esas frases como exentas, y lo demás se sigue revisando.
- **`fechaDeIntento`** lee cuándo le escribiste:
  - «ayer», «el lunes», «el 22 de septiembre», «22/09», «el martes 22»;
  - calcula el día de la semana;
  - una fecha imposible o futura no se dice;
  - solo con tu verbo (escribí, marqué…) o con nada más que el silencio. Con «lo busqué», «le marqué al aval» o «me marcó» no hay fecha.
- **Interruptor `LECTORES_NOTA`.** En `false` la nota entra entera, como en la v429. Con 3,555 armados, el prompt queda idéntico al de la v429 byte por byte, salvo los arreglos que van fuera del interruptor.

### Arreglos fuera del interruptor

- **«no pagó», «no me pagó», «nunca pagó», «tampoco pagó»** ya no son «ya pagó» (`YA_PAGO_RX`, `YA_PAGO_ACENTO_RX`).
- **«deposito 300 ayer» sin acento sí es «ya pagó».** «Quedó de dar abono de 300 ayer y no dio», no.
- **El lector de tu paso (`cuandoDeNota`)**: estas notas ya no se leen como «hoy no paso»:
  - «en la mañana no está», «hoy no estuvo», «ayer no llegó», «nunca pagó»;
  - «le paso el dato», «estoy esperando que conteste», «no me regresó la llamada».
- **«No contestó» en sus formas cortas** (`www/ia-nucleo.js`, `notaDiceSilencioIA`): «le mandé msj ayer, nada», «ni contesta», «sin resp», «cero respuesta», «no agarra el teléfono», «no me regresó la llamada».
  - No cuentan «nada más», «nada que ver», «y contestó», «ni lee ni escribe» ni «no toma llamadas en el trabajo».
- **Revisiones nuevas (`www/ia-guardrail.js`)**:
  - «Palabra que no es del español». El modelo escribió «seja» en el prototipo y en la matriz; la revisión lo cazó y la segunda vuelta lo corrigió.
  - Falta el punto antes del cierre aparte. «…qué se puede hacer Quedo pendiente…» salió así del modelo real y pasaba.

## Cómo se comprobó

- **`herramientas/nota-del-gestor.mjs` (nueva, paso propio del CI):** 142 comprobaciones, 0 problemas (141 con `--sin-historia`, que es como corre en el CI).
  - La lectura del catálogo de 45 notas y la de la fecha del intento.
  - El prompt de las seis notas de Angel.
  - 43 mensajes que la revisión tiene que cazar o dejar pasar.
  - Los ejemplos de las oraciones nuevas contra las listas de frases de Angel. Aquí se cazaron «le acomoda» y «le queda bien», que se cambiaron.
  - Un modelo obediente con 79 notas × 19 chips (con «Detallado» junto a seguimiento, suave, Pago sugerido y sin monto) en varios días y clientes: 12,008 mensajes pasan la revisión completa.
  - El mismo cliente varias veces (regenerado el mismo día y días después, con la memoria): 1,230 mensajes, y el obediente no se tacha por repetido.
  - Los falsos positivos de las reglas.
  - El interruptor apagado da la v429 byte por byte.
  - Mutación: sin lo que la nota prohíbe, la prueba de la revisión falla.
  - Cada fallo que encontró la revisión adversarial tiene su prueba, y cada ronda se probó contra el código de antes: fallan 25, 25, 30, 16 y 11 comprobaciones.
- **`herramientas/prompt-gestor-prueba.mjs`:** 199 comprobaciones, 0 problemas. Se reescribieron 5 que cambian a propósito y se agregaron 2:
  - «no contestó» con fecha;
  - la nota reconocida ya no entra;
  - la promesa sí mueve el paso;
  - «su esposa» ya no entra al prompt;
  - «ya pagó» con cifra.
- **`herramientas/contexto-de-campo.mjs`:** 0 problemas.
- **Todas las herramientas de `herramientas/`:** fallan las mismas que ya fallaban en `main`, con los mismos fallos:
  - `entrada-cruda`, `espejo-cartera-contrato`, `final-en-el-telefono`, `frases-dictadas`, `matriz-prompts`, `neg-libre-servidor` y `variedad-real` (aleatoria);
  - `espejo-agrupar-zonas` y `hoja-mensaje-bandera`, que no aceptan una carpeta como argumento.
- **Modelo real** (por el proxy de producción, modo final, con el código final): 184 casos, 2 corridas cada uno.
  - Las 24 notas del catálogo y las seis de Angel en varios chips: Corto, Detallado, Suave, Alta, seguimiento, diálogo, clienta, oferta del PAX, Liquidación elegida y Pago sugerido.
  - Otros días y horas: viernes 11:00, sábado, un día 15, el 28 y 20:00.
  - Los casos de las cinco revisiones adversariales.
  - Resultado: **365 de 368 pasan la revisión**; 27 necesitaron segunda vuelta (lo copiado del PAX, «ayudarle», una oración pegada a la de la cuenta, citar lo pedido para otro momento, el punto antes del cierre).
  - Los 3 que no pasaron salen marcados al gestor, como siempre: dos por «giros de escrito» («por lo que», «le sirve a su crédito») y uno por escribir «quinientos pesos» en letra con un PAX de prueba. Son clases de la revisión que ya existían; la otra corrida de esos mismos casos pasó.
  - Se leyeron los textos de los casos nuevos de cada ronda y de las seis notas de Angel: ninguno le atribuye al cliente algo que no dijo.
- **Revisión adversarial**, cinco rondas. Cada hallazgo tuvo un escéptico que intentaba refutarlo ejecutando el código y que probaba el arreglo en una copia.
  - Hallazgos reales por ronda: 27, 28, 28, 15 y 11. Todos se arreglaron, con su prueba.
  - Las rondas 3 a 5 buscaron sobre todo lo que rompía juntar los arreglos anteriores, más barridos de miles de notas generadas con plantillas.
  - Lo que no se arregló, por diseño o por no ser real, está en «Límites».
- **`compilar-local.py`:** todos los pasos en verde (4.8 min) y el APK compilado.

## Límites

- **No entiende cualquier frase.** Reconoce los tipos de arriba en las formas comunes. Una forma nueva necesita su regla y su prueba. Lo que no reconoce entra como texto, como en la v429.
- **Cada ronda de revisión encontró menos, pero ninguna encontró cero** (27, 28, 28, 15 y 11 hallazgos reales). Con el criterio de precisión, lo que falte debería caer del lado de «entra como texto» y no de una afirmación falsa. Si en campo sale una oración que el cliente no dijo, el interruptor `LECTORES_NOTA` regresa todo a la v429.
- **Las reglas no se han corrido sobre notas reales de Firebase.** Se probaron con unas 2,000 redacciones escritas a mano o generadas con plantillas.
- **La nota no tiene fecha.** «Quedó de pagar el sábado» sin «no pagó» se lee como el sábado que viene.
- **Ambigüedades sin acentos.** «Le esperé» (tú) y «que le espere» (él) se separan por el «que». Las formas sueltas caen del lado seguro (como texto).
- **«La señora» a secas** puede ser la clienta: no se trata como otra persona. Con un cliente hombre, «contestó la señora» todavía se le puede atribuir.
- **«Banco Azteca» dos veces** en la entrada de «no contestó» («…por su crédito de Banco Azteca. … gestor de cobranza de Banco Azteca.») viene así desde la v429 y no se tocó.
- **Lo que entra como texto lo usa el modelo**, como en la v429, y a veces lo cita mal. Ejemplo del modelo real: con «el sábado paga la renta» (no es su abono, va como texto) escribió «Como hoy paga la renta, le aviso…». La revisión ya no deja citar lo que pidió para otro momento; lo demás depende del modelo.
- **«Saber qué pasó» no tiene oraciones propias de la nota.** La nota entra entera y el modelo decide.
- **Despliegue:**
  - El mensaje cambia en cuanto se publique Netlify.
  - Las revisiones nuevas (portugués, el punto antes del cierre, las frases exentas) y las formas cortas de «no contestó» también corren en el teléfono, y ahí necesitan el APK nuevo.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Sección «LOS LECTORES DE LA NOTA · v431»: `LECTORES_NOTA`, `leerNotaGestor`, `ANGULOS_NOTA`, `fechaDeIntento`, `diaDeClausula` y `horaDeClausula`. Su uso en `angulosCobro`, `elegirVariacion`, `promptGestor`, `promptChat` (entrada con la fecha, «Como me pidió…», «Su pago sugerido es de…», trato fijo, la oración de la nota, lo que entra de la nota, lo que se prohíbe, las frases exentas de la memoria) y `casoGestorIA` («no mencionar el monto», «le cuesta»). Fuera del interruptor: `NIEGA_NOTA_RX`, `MOV_NOTA_RX`, `YA_PAGO_RX` y `YA_PAGO_ACENTO_RX`. `gestor.notaLeida` para el diagnóstico. |
| `www/ia-guardrail.js` | `NO_DECIR_GESTOR_IA`: palabra que no es del español. `vGestor`: el punto antes del cierre aparte. `frasesCompartidasIA` con frases exentas (`revision.propias`). |
| `www/ia-nucleo.js` | `_RX_SILENCIO_CTX`: formas cortas de «no contestó». |
| `herramientas/nota-del-gestor.mjs` | Nueva: la prueba de los lectores (sin red, con prueba negativa y mutación). |
| `herramientas/prompt-gestor-prueba.mjs` | 5 comprobaciones que cambian a propósito y 2 nuevas («ya pagó» con cifra). |
| `herramientas/contexto-de-campo.mjs` | Las formas cortas de «no contestó» que sí y que no. |
| `.github/workflows/build-apk.yml` | Paso propio: «Validar los lectores de la nota (nota-del-gestor)», con `--sin-historia`. |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v431. |
| `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | Los lectores, el criterio, el interruptor, la revisión y la herramienta nueva. |
