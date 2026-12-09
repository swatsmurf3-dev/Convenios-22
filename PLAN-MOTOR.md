# Plan del motor · el cobro que lee el caso y negocia

> Especificación cerrada. Programados: el paso 0 (v549) y el paso 1 (v554, `CAMBIOS-v554.md`), con su corrección: sin
> plantilla (v555, `CAMBIOS-v555.md`). Los pasos 2 y 3 siguen por hacer (§10).
>
> Angel, 4-dic-2026: «no quiero que se tomen solo de ejemplos, quiero un prompt, un motor, un generador». 5-dic: «Quiero
> rediseñar todo, quiero que sea inteligente, que detecte cuando puede ser el requerido o un abono, que detecte cuando
> es campaña y demás», y «Todo lo que necesitas saber y los enfoques que busco y quiero están en los mensajes que
> envié».
>
> Por eso la especificación sale de tus mensajes del 4-dic (§1):
> - cuándo ofreciste qué es el detector (§3);
> - cómo lo escribiste es el prompt (§4).
>
> Entran como reglas y cálculos, nunca como ejemplos.
>
> Las reglas de CLAUDE.md §11 (legal y tono) mandan sobre todo lo de aquí. Lo que este plan les cambia, a propósito,
> está en §12.

## 1. Lo que se vio

### Tus mensajes del 4-dic

Son 34 mensajes de la grabación del celular, uno por cliente. Los escribiste con ChatGPT, casi todos a los pocos minutos
de abrir al cliente en la PAX: sus cifras son las que leyó el Bluebird, y así se cruzaron.

Todo se hizo en el borrador de la sesión: los chats nunca van al repo ni al servidor (CLAUDE.md §10).

**Lo que hacen:**

| Qué | Cuántos, de 34 |
|---|---|
| Saludan con su nombre y 👋, y dicen quién eres («Soy Ángel, gestor de cobranza de Banco Azteca») y por qué le escribes | 34. Uno no lo traía y lo cambiaste por una versión que sí |
| Ofrecen una campaña de un solo pago | 31: 26 solas y 5 con la liquidación como segunda opción |
| La comparan con su requerido: «$… menos» si queda abajo, «por $… adicionales» si queda arriba | Las 26 solas: 16 abajo y 10 arriba. El sugerido no sale en ninguna |
| Dicen lo que consigue, con ✅: su cuenta queda al corriente y su siguiente pago semanal queda cubierto por adelantado | Las 31 |
| Dicen que es un solo pago | 29 |
| Dicen cómo la aplicas: tú seleccionas la campaña y registras su pago desde tu dispositivo de cobranza | 34. Sin campaña, que registras su pago |
| Ofrecen acudir a su domicilio a recibirlo | 30. Con dos opciones, solo 1 de 5 |
| Dan tu recomendación («mi recomendación es…», «considero…») | 14 |
| Terminan pidiéndole su decisión con una pregunta, casi siempre con su nombre, y 🤝 | 34 (🤝 en 32) |
| Miden | De 699 a 1,137 caracteres. La mitad pasa de 900 |
| Nunca dicen | Moratorios ni intereses, «mientras siga disponible», su día de pago, a qué hora o qué día, tienda, sucursal, depósito ni transferencia |

**Cuándo ofreciste qué** (con lo que leyó la PAX justo antes):
- **Una campaña abajo de su requerido:** siempre. Fueron 16 solas y 2 con la liquidación.
- **Una campaña arriba de su requerido:**
  - la ofreciste cuando lo de más era hasta una sexta parte de su requerido: 12 veces, de 4% a 16%;
  - con 17% y con 31% no la ofreciste. Le pediste su requerido con la puerta del abono;
  - a uno de esos dos le dijiste que no necesitaba tomar como referencia su sugerido.
- **La liquidación:**
  - solo junto a una regularización, como segunda opción y con el mismo peso;
  - cuando ahorraba de 19% a 51% de su «Pago para liquidar» (5 veces);
  - con 4%, 8% y 10% no la ofreciste (3). La de 10% era la única oferta de ese cliente.
- **Sin campaña:** fueron 3.
  - Los tres debían más de un pago: de 2.2 a 3.3 veces su pago semanal.
  - En los tres pediste su requerido como lo que realmente necesita cubrir.
  - En los tres dejaste abierta la puerta: si hoy no puede completo, que te proponga un abono «para revisar qué
    alternativa se puede gestionar», «sin comprometer condiciones que aún no estén autorizadas».
  - Uno le pregunta directo con cuánto puede comenzar.
- **Con un solo pago atrasado** (tu mensaje del 20-nov, a un cliente que debía casi exacto su pago semanal):
  - le pediste su requerido para hoy, «sin dejar que se junte con los siguientes», sin puerta;
  - te contestó a los tres minutos.

**Lo que pasó ese día** (según la PAX):
- de los 34, la campaña de uno se activó en la tarde;
- uno de los de la puerta dio un abono abajo de su requerido, dos horas después de tu mensaje;
- un cliente te había dicho que no podía pagar sino hasta una fecha que no había llegado. Abriste su chat y no le
  escribiste.

**Respuestas:** casi no se vieron, porque el celular solo graba el chat que abres desde el botón de la app.

**Lo que es de ChatGPT, no tuyo, y el motor no lo copia:**
- `**` en 27 de 34: WhatsApp no lo entiende y enseña los asteriscos;
- etiquetas como `<text …>` en 13. Casi todas las borraste a mano antes de enviar.

### Lo que grabó el Bluebird de la PAX el 4-dic (todo el día)

Salen de la grabación de la app del banco de 3:36 a 19:34, abierta en el borrador de la sesión. Las pantallas y sus
textos están en `herramientas/app-del-banco.md`.

| Qué | Cuántos |
|---|---|
| Visitas registradas | 39. En 35 no había nadie («Cliente no estuvo») |
| Cobros | 3, en efectivo (abajo) |
| Clientes que se abrieron con su requerido | 136. 40 estaban en $0 |
| El requerido | Su atraso más sus moratorios, en las 137 lecturas |
| El sugerido | Su requerido más su pago semanal, con 51 de 53 clientes |
| Lo menos que acepta «Pago de otra cantidad» | El 20% de su requerido, redondeado hacia arriba, y nunca menos de $50, en las 92 lecturas |
| La regularización de un solo pago | Abajo de su requerido en 30 de 52 ofertas; arriba en 22 |
| Lo que cubre esa regularización («Inicial» más «Promoción») | Por lo menos su sugerido, en las 52: por eso su siguiente pago semanal queda cubierto |
| La liquidación especial | De 49% a 96% de su «Pago para liquidar» (9 ofertas); siempre arriba de su requerido |
| «Por el momento no puedes recibir abonos de este cliente» | 76 clientes. 51 de ellos se abrieron bien a otra hora |

- **Los tres cobros:**
  - un abono abajo de su requerido. Dos horas antes le habías escrito su requerido con la puerta del abono. Su campaña
    pasaba de su requerido por 31% y no la ofreciste;
  - una campaña que quedaba abajo de su requerido. La clienta recibió tu mensaje de la campaña temprano y en la mañana
    no estaba en su casa. En la tarde la encontraste en otro domicilio («Agregar domicilio alterno»);
  - un abono justo en lo menos que acepta la PAX: tecleaste su pago semanal y no lo aceptó («La cantidad debe ser igual
    o mayor a $…»).
- **La campaña se activa en persona:**
  - «Formalizar plan» pide la firma del cliente en tu equipo;
  - luego dice «Para activar el plan cobra el pago inicial en efectivo»;
  - al final sale «Regularizacion Especial activado».
- **La liquidación normal** («Pago para liquidar») abre una guía: «Solo puedes cobrar $14,500 en efectivo · Si no es
  posible, crea un Compromiso de pago · Comparte los canales de pago».
- **La PAX también arma un plan en semanas:** «Calcular otra oferta», con pago inicial y pago semanal.
- **«Riesgo de pase»:**
  - la PAX lo marca en la misión del cliente; el 4-dic, uno con 43 días de atraso;
  - en la ruta avisa «Solo cobrando el atraso evitas la penalización»;
  - tus mensajes no lo usan, y el motor tampoco (§14).

Lo que eso le cambia al plan está en §3, §4, §6, §7 y §10.

### El motor de hoy (v531)

- **El caso lo decides tú con los chips:**
  - la campaña solo entra si la caja «Oferta autorizada en PAX» trae una de un solo pago;
  - el abono, solo con el chip «💵 Abono parcial» o con tu nota.
- **La campaña de la v531 no escribe como tus mensajes:**
  - compara el ahorro con el sugerido;
  - pide decir «mientras siga disponible» y preguntar a qué hora lo recibe;
  - prohíbe listas, títulos y emojis en el saludo.

  Lo que cambia está en §12.
- **Varias cosas todavía se escriben con ejemplos tuyos:** justo lo que no quieres.
  - Con tus 60 mensajes (el motor de la v509): la liquidación, «regularizar o liquidar», una oferta que no es campaña de
    un solo pago, los chips «📅 Plan de pago», «✅ Liquidación» y «🔄 Reestructura», y el cliente molesto.
  - Con ángulos y pedazos de tus ejemplos (el camino de la v459): el comprobante («ya pagó»), «🗣️ Saber qué pasó» y
    «📑 Notificación formal».
- **La señal del pago en partes (v530) la decide el modelo:** el código no la ve, no la prueba y no la enseña.
- **Un error hasta la v548: la caja podía tomar una liquidación como si fuera regularización.**
  - Lo que lee el Bluebird llenaba la caja con el primer plan de un solo pago, sin mirar su nombre
    (`LecturaPax.ofertaDeLaCampana`).
  - Con un cliente que solo tiene liquidación, la revisión automática abre ese plan, y la caja decía «Hoy regulariza con
    $<la liquidación>…». El mensaje la tomaba como campaña de regularización.
  - La lista de campañas sí lo distingue: ahí sale «Solo liquidación».
  - Lo corrigió la v549 (el paso 0, §10).
- **Lo que hoy se pierde sin avisar** (el motor lo corrige en el paso 1):
  - tus «Líneas exactas»: el prompt maestro no las usa;
  - «Incluir cifras» apagado: igual se cuelan el sugerido guardado y el último abono;
  - el número libre no recuerda sus estrategias: las busca y las guarda en la memoria de la ficha.

## 2. El motor en una línea

**JS lee el caso y decide qué se pide. El modelo decide cómo negociarlo y lo escribe. El código revisa los hechos y la
forma.**

- Ningún ejemplo en el prompt, de nadie.
- **Lo que buscas ya está en tus mensajes del 4-dic.** El motor hace lo que hacen (§3 y §4), con sus propias palabras y
  sin copiarlos.
- **Tus chats grabados nunca entran al prompt.** Sirven para ver qué falla y medir qué contesta. Lo que se aprende de
  ellos entra al motor como regla o como cálculo.

## 3. Cómo detecta el caso (lo calcula JS, nunca la IA)

### 3.1 Lo que tiene su cuenta en la PAX

**Solo cuenta lo que leyó el Bluebird hoy**, como en la lista de campañas (v542). Una campaña de otro día ya puede ser
otra: en tus chats, a un cliente le cambió la cifra de un día a otro.

| Lo que leyó hoy | Caso | Lo que pide el mensaje |
|---|---|---|
| Una regularización de un solo pago («Especial», «Legendaria», «inmediata»). Debe quedar abajo de su requerido, o arriba hasta una sexta parte de él | **Campaña** | Lo que paga con la campaña |
| Esa regularización y una liquidación de un solo pago que ahorra 15% o más de su «Pago para liquidar» | **Regularizar o liquidar** | Las dos, cada una con su cifra. Él escoge |
| Una regularización que pasa de su requerido por más de una sexta parte | **Sin campaña** | Lo que diga §3.2. La línea gris dice cuánto pasa |
| Una liquidación sin regularización, o una que ahorra menos de 15% | La liquidación no va | Lo que diga la otra fila que aplique |
| Ya tiene un plan de pago (la PAX abre «Plan de pago») | **Con plan** | Su pago del plan («Pago requerido plan»). Sin campaña |
| «Planes de pago 0 disponibles» o «sin planes» | **Sin campaña** (seguro) | Lo que diga §3.2 |
| Nada de hoy | **Sin campaña** (sin revisar) | Lo que diga §3.2. La línea gris dice «La campaña no se revisó hoy» |

- **La sexta parte es tu corte del 4-dic:**
  - con lo de más hasta 16% de su requerido ofreciste la campaña (12 veces); con 17% y con 31%, no;
  - arriba de su requerido, la campaña se dice como la dijiste tú: «por $… adicionales», y con eso su siguiente pago
    semanal queda cubierto;
  - la lista de campañas no cambia: sigue marcando como beneficiosa la que queda abajo de su requerido (PLAN-GALA §67).
- **«Su siguiente pago semanal queda cubierto» es un hecho, no una promesa.** El 4-dic, lo que cubre cada regularización
  de un solo pago («Inicial» más «Promoción») llegó por lo menos a su sugerido (su requerido más su pago semanal), en
  las 52 ofertas.
- **El 15% de la liquidación también es tu corte del 4-dic:** la ofreciste cuando ahorraba de 19% a 51%, y no con 4%, 8%
  ni 10%.
- **La liquidación nunca va sola ni primero**, salvo que escojas tú el chip «✅ Liquidación». Tampoco va una de más de
  $14,500 (§14).
- **Con campaña no hay puerta** (§3.2): es «un solo pago, sin parcialidades», como lo dices tú.
- **Con campaña, el pago es en persona:**
  - tú seleccionas la campaña y registras su pago desde tu dispositivo;
  - al formalizar, la PAX pide su firma y cobrar el pago inicial en efectivo;
  - el mensaje lo dice como tú: tú la aplicas, y puedes ir a su domicilio a recibirlo;
  - nunca en tienda, sucursal, depósito ni transferencia: la obligatoria de la v531 suma la transferencia (§6);
  - «en efectivo» no hace falta decirlo: tus mensajes no lo dicen.
- **Sin Bluebird** (García, Romero), o hasta el paso 2 (§10):
  - la campaña sale de la caja «Oferta autorizada en PAX», como hoy, con el mismo corte de la sexta parte;
  - ojo: la caja recuerda la oferta hasta 7 días (v450), y en ese tiempo la campaña puede cambiar;
  - el paso 2 lo corrige con la fecha de lo que leyó el Bluebird.

### 3.2 Su pago, su pago con puerta o un abono

Aplica cuando no hay campaña que ofrecer. Va la primera fila que aplique:

| Señal | Lo que pide |
|---|---|
| Tocaste «💵 Abono parcial» o «Sugerido» | Eso: tus chips mandan |
| Tu nota dice que solo puede una parte («una parte», «lo que pueda», «no tiene completo», «abono») | **Un abono** |
| En su chat, en los últimos 14 días, dijo que no tiene el completo u ofreció una cantidad menor que su requerido | **Un abono**. Si dijo una sola cantidad, esa; si no, le preguntas con cuánto puede empezar hoy |
| Debe más de un pago: su requerido pasa de 1.5 veces su pago semanal (sin su semanal, 8 días o más de atraso) | **Su pago, con puerta** |
| Lo demás: debe un solo pago | **Su pago**: el requerido |

- **Por qué más de un pago:**
  - tus tres mensajes sin campaña del 4-dic debían de 2.2 a 3.3 veces su pago semanal, y los tres llevan la puerta;
  - el del 20-nov, con un solo pago, no la lleva;
  - con el corte de la versión anterior de este plan (3.5 veces), ninguno de los tres la habría llevado.
- **Ya no son señales la calidad de pago ni el compromiso vencido:** tus mensajes no las usan, y casi siempre van con
  deber más de un pago.
- **Su pago:** el requerido, con su cifra, para hoy.
- **Su pago, con puerta** (lo que hacen tus tres mensajes):
  - le pides su requerido como lo que realmente necesita cubrir;
  - si viene su sugerido, puedes decirle que no necesita tomarlo como referencia, como hiciste el 4-dic. Nunca se le
    ofrece;
  - si hoy no puede completo, que te proponga un abono para revisar qué se puede gestionar, sin comprometer nada que no
    esté autorizado;
  - la pregunta pide su decisión: qué le resulta viable, o con cuánto puede comenzar;
  - la puerta no es una oferta: no se presenta como un arreglo aprobado;
  - tiene dónde aterrizar: la PAX arma un plan en semanas («Calcular otra oferta»). El mensaje no lo describe ni pone
    cifras de plan (§11).
- **Un abono:**
  - le pides un abono hoy;
  - el requerido va como dato y la meta sigue siendo ponerse al corriente;
  - nunca lleva una cifra que no venga de los datos o de lo que él dijo;
  - nunca dice «el resto lo paga después» como un arreglo aprobado. Lo de la v529 sigue: sin confirmación no hay
    facilidad autorizada.
- **Lo menos que acepta la PAX:**
  - un abono nunca se pide abajo de lo que acepta «Pago de otra cantidad»: el 20% de su requerido, redondeado hacia
    arriba, y nunca menos de $50;
  - JS lo calcula hasta el paso 2; desde ahí manda el que leyó el Bluebird;
  - si él ofreció menos, el mensaje le pide por lo menos esa cifra, como dato;
  - en la primera petición no va: haría que pida poco.
- **El sugerido** solo se pide si lo escoges tú.

### 3.3 Dónde va con él (su chat, tus compromisos y sus pagos)

JS calcula los hechos. Lo que significan lo razona el modelo en su ESTRATEGIA.

- **Primer contacto:** no hay chat ni mensajes tuyos guardados.
- **No contesta:** cuántos mensajes tuyos seguidos van sin respuesta, y desde cuándo.
- **Contestó** tu último mensaje, y cuándo.
- **Te escribió y no le has contestado.**
- **Segundo mensaje de hoy:** 20 minutos después del primero, como hoy.
- **Tiene un compromiso que no ha llegado** (lo registraste para un día que todavía no pasa): el mensaje lo confirma y
  no le pide el pago para hoy. Es lo que hiciste el 4-dic con el cliente que solo podía pagar más adelante. Hoy el
  generador solo ve los compromisos que ya no se cumplieron.
  - La PAX también guarda compromisos: al abrir al cliente sale «Pago Comprometido», con pago, fecha y hora.
  - El 4-dic salió con «Pago: $0», así que leerlo necesita otra grabación. No entra en este plan.
- **Ya pagó** (paso 3). Cualquiera de estas señales:
  - después de tu último mensaje, en su chat dijo que ya pagó o mandó una foto;
  - tu nota lo dice (eso ya funciona hoy);
  - hay un cobro registrado, o un abono del banco, después de su último día de pago.

  El mensaje le agradece y le pide el comprobante si no lo mandó. No cobra.
- **Va al corriente** (paso 3): tiene «Sin deuda» vigente, sin ninguna señal de pago reciente. «Sin deuda» la pones tú,
  o el Bluebird cuando lee su requerido y su atraso en $0.
  - El mensaje no cobra ni pide comprobante, y la línea gris lo dice.
  - El 4-dic, 40 de los 136 clientes que se abrieron en la PAX estaban en $0: no se puede suponer que todos acababan de
    pagar.

### 3.4 Lo que ves

La línea gris de la hoja dice siempre qué detectó y por qué, en un renglón. Por ejemplo (cifras inventadas):

- «Campaña de $760 (leída hoy): $95 menos que su requerido · pide $760»
- «Campaña de $1,240 (leída hoy): $70 más que su requerido (6%) · pide $1,240»
- «La campaña de $900 pasa de su requerido ($700) por 29%: no va · su pago, con puerta: debe 2.4 pagos»
- «Regularizar con $640 o liquidar con $2,500 (ahorra 40%) · él escoge»
- «La liquidación de $5,200 ahorra 6%: no va»
- «Un abono: en su chat del 2 de diciembre ofreció $400 · lo menos que acepta la PAX: $140 (calculado)»

Si no estás de acuerdo, cambias el chip y vuelves a escribir: tus chips mandan. «🤖 Automático» (la solución que ya viene
escogida) quiere decir que decide el motor. Los demás siguen igual: presión, extensión, la visita y tu nota. Además:
- tus «Líneas exactas» van tal cual;
- con «Incluir cifras» apagado no va ninguna cifra tuya ni del banco. Lo autorizado en la PAX (la campaña) sí va, como
  hoy.

No hay chips nuevos ni menús.

## 4. El prompt

Uno solo, sin ejemplos ni frases para copiar. Sale de los prompts que ya escriben sin ejemplos (el negociador de la
v529, la v530 y la campaña de la v531), y escribe lo que hacen tus mensajes. Lleva estas partes:

1. **Quién eres y qué buscas:**
   - eres {GESTOR}, gestor de cobranza de Banco Azteca;
   - buscas su decisión sobre lo que el caso pide: aprovechar la campaña, escoger entre las dos, hacer su pago, o
     proponerte un abono.
2. **LOS HECHOS**, solo los del caso: con los de dos casos juntos, el modelo los mezclaba (v531). Las cifras y las
   diferencias las calcula JS.
   - **Campaña:**
     - lo que paga, su requerido y la diferencia («$… menos» o «$… adicionales»);
     - su cuenta queda al corriente y su siguiente pago semanal queda cubierto por adelantado;
     - es un solo pago, sin parcialidades;
     - tú seleccionas la campaña y registras su pago desde tu dispositivo de cobranza;
     - puedes acudir a su domicilio a recibirlo.
   - **Regularizar o liquidar:** lo de la campaña, y de la liquidación:
     - su cifra, su «Pago para liquidar» (lo que normalmente le cuesta liquidar) y la diferencia;
     - con ella liquida su crédito por completo;
     - las dos se aplican igual: un solo pago, y tú registras la que escoja.
   - **Su pago y su pago con puerta:** su requerido y, si viene, su sugerido, solo para decirle que no lo necesita.
   - **Un abono:** su requerido como dato y lo menos que acepta la PAX.
3. **EL CASO** (nuevo): lo que pide, por qué (la señal de §3) y dónde va la conversación (§3.3).
4. **PIENSA:** la línea ESTRATEGIA (cliente | objeción | razón | respuesta | forma). El código la quita y guarda en
   la memoria la razón, no la forma. Desde la v555 también planea la forma: cómo abre, en qué orden van las partes,
   cómo muestra la cifra, qué va en lista y qué emojis.
5. **Desde la v555, sin plantilla** (Angel, 9-dic: «Todos los mensajes son iguales, pedí que no quería una plantilla»).
   El orden de abajo, con el emoji de cada paso, era la v554, y salían iguales. Ahora son dos partes:
   - **LO QUE TIENE QUE QUEDAR CLARO**, por caso y sin orden. Solo dos cosas tienen lugar: el saludo con tu
     presentación, al principio, y la cifra, arriba (WhatsApp esconde lo demás tras «Leer más»).
   - **CÓMO SE VE:** lo visual de tus mensajes como recursos que el modelo escoge para cada cliente, no todos ni
     siempre los mismos: el renglón que destaca la cifra, los subtítulos en negritas, la comparación en renglones
     (con campaña), ✅ con MAYÚSCULAS, el renglón que resume o recomienda, y la pregunta en negritas. Los emojis
     son de una paleta (los de tus mensajes y algunos de su tipo), sin lugar fijo para ninguno.

   Lo que corrigió la ronda real de la v555, para que la libertad no contradiga a la revisión:
   - la presentación lleva tu nombre y tu puesto completos («gestor de cobranza de Banco Azteca»); solo la oración
     que los lleva cambia;
   - el día lo pone JS: de noche, la puerta dice «si mañana no puede» y la campaña va sin «hoy»;
   - la visita está en la lista solo si va: con la nota que no la quiere, el modelo se lo decía al cliente;
   - ningún renglón empieza con «Lo que pides» (lo copiaba como rótulo, de tú).
   - el rol ya no dice «desde tu teléfono» (lo copiaba: «Le escribo desde mi teléfono», en 10 de 160).

   **Lo que fue la v554 (CÓMO LO ESCRIBES), en este orden:**
   1. El saludo que va con la hora (JS se la da), con su nombre y 👋. Luego, quién eres y por qué le escribes, en una
      oración: con campaña, la que encontraste para su cuenta; sin campaña, ayudarle a resolverlo con lo que realmente
      necesita cubrir.
   2. Lo que pides, solo en su línea y en negritas, con 💰 (con campaña también puede ser 🔥).
   3. Con campaña: la diferencia con su requerido; lo que consigue, con ✅; y por qué le conviene a él, en una oración
      con 📌 o 🎯.
   4. Cómo se aplica (tú lo registras desde tu dispositivo) y tu visita a su domicilio para recibirlo, con 🏠. Con las
      dos opciones, la visita puede no ir.
   5. Tu recomendación, si la tienes para él.
   6. La pregunta de su decisión, con su nombre, y 🤝. No pregunta a qué hora ni qué día: eso se acuerda cuando conteste.

   - El orden es el de tus mensajes.
   - El modelo decide para cada cliente:
     - las palabras;
     - si la diferencia va en lista o en una oración;
     - qué va en mayúsculas y qué se subraya.
   - Sin campaña:
     - nada de anuncio, exclamaciones ni «oportunidad» (v519);
     - la puerta va con 📌.
6. **LOS CHIPS:**
   - presión, visita y tu nota, como hoy;
   - la extensión:
     - Detallado es el largo de tus mensajes (unos 900 caracteres);
     - Normal, las mismas partes más cortas;
     - Corto, lo que pides, lo que consigue y la pregunta.
7. **LA FORMA** (§5).
8. **Lo ya escrito a otros clientes no se le enseña** (v555). La v555 primero se los enseñó enteros, como TUS ÚLTIMOS
   MENSAJES, y en la ronda real los copió: del cliente 9 en adelante salieron con la misma forma y otras cifras. A la
   vista eran ejemplos. Tampoco van sus frases (FRASES YA USADAS). Sin verlos, el modelo escribe cada mensaje desde su
   caso, como tu ChatGPT, que escribía cada uno en un chat nuevo. La memoria `mt` los guarda (§6).

Los datos van en el bloque DATOS, como hoy. La conversación y tu nota van aisladas. La PAX no se nombra en lo que ve
el modelo (v555): la copiaba al cliente («autorizada hoy en la PAX»).

## 5. La forma de WhatsApp (la revisa el código)

- **Negritas con un asterisco de cada lado.** Si sale `**`, el código lo cambia (ya lo hace).
- **Sin etiquetas** como `<text …>` o `<badge>`: el código las quita.
- **Hasta 1,200 caracteres.** El más largo de los tuyos midió 1,137.
  - WhatsApp esconde tras «Leer más» lo que pasa de unos 768.
  - Por eso lo que pides y su cifra van arriba, como en tus mensajes, y la revisión lo comprueba.
- **Sí van la lista con ✅, la cifra sola en su línea y las mayúsculas en lo que consigue:** son tu forma. Los emojis son
  los de la paleta, sin lugar fijo (v555; la v554 ponía cada uno en su lugar), al principio o al final de su renglón.
  Las viñetas («-», «•», «*», «1.») se vuelven 🔹 (v555; la v554 las volvía ✅, que es lo que consigue): la revisión
  general las marca como formato de documento. Los asteriscos sueltos («cubrir * *$557* *.») se quitan.
- **La cifra va como cifra** (v555): «$\mathbf{687}$», «$_2,662», «$,2662» o «${557» se vuelven «$687» si los dígitos
  son los de una cifra de su cuenta. Si no («$,367» por «$1,367»), no se adivina: la revisión la marca.
- **Lo de forma no manda el banco** (v464): se corrige en la segunda vuelta o sale con aviso.

## 6. La revisión

Sigue en dos niveles, como la v529:

- **Obligatorias:** piden la corrección.
- **Calidad:** va al diagnóstico como «Calidad:» y no pide otra vuelta.

**Obligatorias nuevas:**
- con campaña:
  - la diferencia con su requerido es la que calculó JS;
  - nunca en tienda, sucursal, depósito ni transferencia (se suma a la v531);
- «su siguiente pago semanal queda cubierto» va solo con una regularización;
- «liquida su crédito» va solo con una liquidación leída hoy;
- con «regularizar o liquidar», van las dos con su cifra y su diferencia, y una sola pregunta para escoger;
- con un abono:
  - ninguna cifra que no venga de los datos o de lo que él dijo;
  - nada de pago en partes presentado como aprobado;
  - nunca abajo de lo que acepta la PAX;
- sin campaña, el sugerido no se ofrece;
- con «dice que ya pagó», no se cobra.

**De forma nuevas:**
- más de 1,200 caracteres;
- etiquetas;
- la cifra que pides después de los primeros 768.

**De calidad nuevas:**
- pregunta a qué hora o qué día;
- falta lo que consigue (con campaña) o la puerta (con puerta).

**v555:**
- **De forma: que no repita sus últimos mensajes.** La memoria `mt` guarda los 8 últimos que escribió el motor, de
  todos los clientes, sin el nombre ni las cifras. La revisión mide qué parte de los grupos de cuatro palabras del
  nuevo ya salió en uno de los 3 más recientes del mismo grupo (con campaña o sin ella).
  - No cuenta lo que se repite por fuerza: quién eres, cómo se aplica, lo que consigue, el saludo de la hora y los
    nombres de las cosas (pago requerido, campaña de regularización).
  - Desde el 30% pide otra vuelta y le cita sus propios renglones repetidos, sin enseñarle el otro mensaje.
  - Tus mensajes del 4-dic, medidos igual contra los tres anteriores: mediana 13% y uno de 33 en 30% o más.
- **De forma: la PAX** nombrada al cliente.
- **Obligatoria: la ESTRATEGIA que se cuela al mensaje.** El cliente la leería. La limpieza ya la quita aunque traiga
  algo delante en su renglón.
- **Falsos positivos que la v555 hacía salir más:**
  - «el buen paso que lleva» no es la visita;
  - «¿Qué decisión toma?» y «estas 10 semanas» no son tuteo.
- **Con la nota que no quiere visitas, la corrección le cita el renglón que la nombra.** Sin la cita lo decía con
  otras palabras y salía marcado.
- **Obligatorias: lo que salió limpio y no debía** (la ronda real del 9-dic):
  - la cifra rota: un «$» sin la cifra pegada («$,367») o algo pegado delante («ó$687»). Salían limpias porque la
    lista de cifras autorizadas parte la oferta en pedazos («367» de «$1,367») y nada miraba el «$»;
  - con el motor, cada cifra con «$» es una de las que dio (`cifrasMotor`), completa: «$367» ya no pasa;
  - lo que le dice al código o la corrección de lo que acaba de escribir («(Nota: el código exige…)», «lo escribo de
    nuevo», «… no, es *$687*», los nombres de las secciones del prompt);
  - cuántos pagos debe, en palabras («un atraso de más de un pago», «debe dos pagos»). «Lleva 10 pagos de su
    crédito» es su avance y pasa.
- **Calidad, sin ruido:** «dos emojis juntos» solo en el mismo renglón (con la forma del motor salía en 16 a 25 de
  cada 32: un emoji al final de un renglón y otro al principio del siguiente); «usa el contexto» reconoce su avance y
  cómo ha pagado como los escribe el motor («sus 10 de 52 pagos», «ha mantenido un buen ritmo»).

## 7. Lo que manda el teléfono (APK, paso 2)

Lo que leyó el Bluebird (`campanaPax` y `cifrasPax`) viaja al servidor de mensajes:
- son cifras y nombres de plan, con su fecha;
- con la liquidación, también su «Pago para liquidar»: sin él no se sabe cuánto ahorra;
- nunca la promoción ni el nombre de cliente que dice el plan.

`cifrasPax` gana lo menos que acepta «Pago de otra cantidad» («Informa que la cantidad debe ser igual o mayor $…»). La
revisión automática ya pasa por esa pantalla con cada cliente que tiene planes.

También viaja lo que dijo la revisión automática de hoy cuando el cliente **ya tiene un plan de pago**, con su «Pago
requerido plan». Con plan, el mensaje pide ese pago, no ofrece campaña y la línea gris lo dice. Hoy ese dato se pierde
al día siguiente y nunca llega al generador.

Lo que no viaja: «Por el momento no puedes recibir abonos de este cliente». El 4-dic, 51 de los 76 clientes que lo
dieron se abrieron bien a otra hora: no dice nada seguro del cliente.

En la v536 no viajó porque para esa versión pediste «No quiero nada del generador de mensajes». No era una regla de §11.
Ahora el generador es lo que se rediseña: por eso es el punto 6 de lo que queda decidido (§13). Lo que sí es de §11
sigue sin viajar: lo guardado de «Detalles a saber» (`sabes`) y las referencias.

## 8. Lo que pasa con los caminos de ejemplos

| Hoy | Con el motor |
|---|---|
| Cobro sin oferta o con campaña (el prompt maestro, v531) | El motor (paso 1) |
| Liquidación y «regularizar o liquidar» (v509, con tus 60) | El motor (paso 2) |
| «Plan de pago», «Reestructura» y el cliente molesto (v509, con tus 60) | El motor (paso 3) |
| El comprobante, «Saber qué pasó» y la notificación (v459, ángulos con pedazos de tus ejemplos) | El motor (paso 3) |
| Tus 60 mensajes (`ejemplos-angel.mjs`) y los ejemplos de los ángulos | Salen de todos los prompts de cobro en el paso 3 |
| El banco (respaldo cuando la IA no contesta o falla algo de fondo) | Se queda como último respaldo, y la línea gris dice que es el respaldo y por qué salió. Hoy casi nunca aplica: solo sin nota, sin oferta, con Suave o Media y antes de las 19:00, entre otras condiciones |
| El recado a referencias y lo legal | Fuera de este plan: no son cobro (§11) |
| «Negociar» (lo que pegas de su respuesta), el número libre con «Negociar» y el Centro de envío | Fuera de este plan. Con el chat grabado, el cobro ya contesta a lo que él dijo. Se deciden después del paso 3, con lo medido |

## 9. Interruptores

| Interruptor | Qué apaga |
|---|---|
| `MOTOR` (servidor: `CONVAU_MOTOR=apagado` en Firebase y en Netlify, sin APK) | Todo vuelve a la v531 y a la v509 tal cual |
| `Gala.MOTOR_PAX` (teléfono) | La lectura del Bluebird deja de viajar: el servidor recibe lo mismo que hoy |

## 10. Los pasos

Cada paso deja algo que se puede probar antes de seguir.

| Paso | Qué entra | Necesita |
|---|---|---|
| 0 (hecho: v549) | La caja de la oferta solo toma una regularización, con el mismo criterio que la lista de campañas. Si solo se leyó la liquidación, no la toca, salvo que tenga justo esa cifra: la dejó una versión anterior y se quita. Con su prueba JUnit: solo liquidación; la liquidación leída antes que la regularización; y los nombres sin internet («Regularización Especial Offline», con acento, que salieron el 4-dic) | APK chico, antes que todo: podía salir un mensaje con la cifra equivocada |
| 1 (hecho: v554) | El detector (§3.2, y §3.3 salvo «Ya pagó» y «Va al corriente») y el prompt del motor (§4) con lo que ya recibe el servidor. La campaña sale de la caja de la oferta, con el corte de la sexta parte. Lo menos que acepta la PAX, calculado. Entran la forma (§5), la línea gris con el caso y lo que hoy se pierde sin avisar (§1) | Servidor, sin APK |
| 2 | Viaja la lectura del Bluebird: la campaña solo de hoy, «sin campaña» seguro, «regularizar o liquidar» con el corte de 15%, lo menos que acepta la PAX y el pago del plan | APK |
| 3 | Pasan al motor «dice que ya pagó», «va al corriente», el comprobante, «Saber qué pasó», la notificación, «Plan de pago», «Reestructura» y el cliente molesto. Tus 60 salen de los prompts | Servidor |
| 4 (solo si lo quieres) | Que la revisión automática del Bluebird también abra la liquidación (hoy solo abre la regularización) | APK. Cambia lo que puede tocar el Bluebird: va con su propia aprobación |

## 11. Cómo se comprueba

- **Pruebas del detector** (`herramientas/motor-casos.mjs`):
  - cada fila de §3;
  - los cortes del 4-dic en sus bordes: 16% y 17% de su requerido, 10% y 19% de la liquidación, y 1.5 veces su semanal;
  - pruebas negativas.
- **Una ronda con el modelo real**, con casos inventados (nunca de clientes reales). Se mide:
  - las obligatorias;
  - que salga lo de tus mensajes (§4): quién eres, la diferencia con su requerido, lo que consigue, cómo se aplica, la
    visita y la pregunta de su decisión;
  - la forma y los 1,200 caracteres;
  - el tiempo contra los 8,5 s.
- **En la calle:** con los chats que grabe el celular, cuántos contestan por caso (campaña, abono, su pago). Solo
  cifras: los chats no salen del borrador de la sesión.

## 12. Lo que cambia de CLAUDE.md §11

Tus mensajes del 4-dic mandan sobre estas reglas de antes, solo en el motor. Con el interruptor apagado, todo queda como
está.

- **La campaña se compara con su requerido** («$… menos» o «$… adicionales»).
  - Lo que gana frente a su sugerido se dice como lo dices tú: su siguiente pago semanal queda cubierto por adelantado.
  - La v516 y la v531 decían el ahorro siempre contra el sugerido.
- **Una campaña que pasa de su requerido va solo hasta una sexta parte de él.** La v531 la ofrecía siempre.
- **No se dice por qué sale en menos** (moratorios e intereses: v481 y v531).
- **No se dice «mientras siga disponible»** (v510, v516 y v531). Tus mensajes no lo dicen: la campaña es la leída hoy, y
  la línea gris dice de cuándo es.
- **La pregunta pide su decisión, no el cuándo**, y se puede contestar con un sí. Cambia lo de la v510, la v522 y el
  «CUÁNDO» de la v531.
- **La visita ofrece acudir a su domicilio a recibirlo, sin preguntar la hora** (v510). La versión anterior de este plan
  preguntaba cuándo y dónde: se retira.
- **Tu forma:**
  - los emojis de tus mensajes, también en el saludo (la v522 no los quería ahí), sin lugar fijo (v555);
  - la cifra sola en su línea, ✅ con lo que consigue, y mayúsculas en él (la v531 no quería listas ni títulos);
  - hasta 1,200 caracteres, con lo que pides arriba.
- **La liquidación va con la regularización, como segunda opción con el mismo peso**, si ahorra 15% o más.
- **El abono lo decide el motor** (§3.2).
  - Para el motor se retira «el parcial solo con el chip o la nota» (v466 y v529).
  - La puerta va desde más de un pago, y no es una facilidad autorizada.
- **Sin campaña, el sugerido no se ofrece.** La v531 dejaba decir, como información, que con él cubría su siguiente
  pago. Si se menciona, es para decirle que no lo necesita.
- **Con campaña, el pago es en persona:** la obligatoria de la v531 suma la transferencia.
- **Ya escrito en §11 con este plan:** los chats grabados no son ejemplos, y lo que hacen tus mensajes es la
  especificación del motor.

## 13. Lo que queda decidido

Todo sale de tus mensajes; no queda nada por preguntarte. En orden:

1. **El paso 0:** que la caja de la oferta solo tome una regularización. Hecho en la v549.
2. **La campaña:** abajo de su requerido, siempre; arriba, hasta una sexta parte.
3. **La liquidación:** junto a la regularización, como segunda opción, si ahorra 15% o más. Nunca sola, nunca primero y
   nunca de más de $14,500.
4. **Su pago o un abono:**
   - con un solo pago atrasado, su pago;
   - con más, su pago con la puerta del abono;
   - un abono, con tu chip, tu nota o lo que dijo en su chat.
5. **Cómo se escribe:** lo que hacen tus mensajes (§4 y §5).
6. **Que la lectura del Bluebird viaje al servidor** (§7).
7. **El banco como último respaldo**, marcado en la línea gris.
8. **Los pasos, en ese orden** (§10).

Tus chips y tu nota siguen mandando en cada mensaje.

## 14. Lo que contestaron tus mensajes

Eran las preguntas de la versión anterior:

1. **La «Liquidacion Especial» se aplica como la regularización.**
   - Es un solo pago: tú seleccionas la campaña que él escoja y registras su pago desde tu dispositivo. Lo dicen tus 5
     mensajes de dos opciones.
   - Ninguno habla de la firma, y el mensaje tampoco.
2. **Liquida su crédito por completo:** tus mensajes dicen «liquidar su crédito», «crédito totalmente liquidado» y
   «terminar su compromiso de pago».
3. **El tope de $14,500:**
   - ninguno de tus mensajes lo menciona, y tus liquidaciones fueron de $2,016 a $3,127;
   - el motor no ofrece una de más de $14,500: la guía de la liquidación normal solo deja cobrar $14,500 en efectivo, y
     tú la recibes en persona;
   - el mensaje no habla del tope.
4. **El riesgo de pase:** ninguno de tus mensajes lo usa, ni los moratorios ni las consecuencias. El motor no lo usa.
