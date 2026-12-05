# Plan del motor · el cobro que lee el caso y negocia

> Especificación cerrada, **por aprobar**. Todavía no hay nada programado.
>
> Angel, 4-dic-2026: «no quiero que se tomen solo de ejemplos, quiero un prompt, un motor, un generador». 5-dic: «Quiero
> rediseñar todo, quiero que sea inteligente, que detecte cuando puede ser el requerido o un abono, que detecte cuando es
> campaña y demás».
>
> Las reglas de CLAUDE.md §11 (legal y tono) mandan sobre todo lo de aquí. Lo que este plan les cambia, a propósito, está en
> §12.

## 1. Lo que se vio

### Tus mensajes del 4-dic (los escribiste con ChatGPT, fuera de la app)

Son 34 mensajes de la grabación del celular, uno por cliente. Las cifras se sacaron en el borrador de la sesión: los chats
nunca van al repo ni al servidor (CLAUDE.md §10).

| Qué | Cuántos |
|---|---|
| Pasan de 768 caracteres: WhatsApp corta en «… Leer más» y esconde el final, donde iban la pregunta y la visita | 33 de 34 (la mitad mide 911 o más) |
| Traen `**`: WhatsApp no lo entiende y enseña los asteriscos | 27 de 34 |
| Dicen «buen día» después de las 12:00 | los 13 de la tarde |
| Llevan una lista (✅, 🔹, guiones) | 26 de 34 |
| Llevan frases en MAYÚSCULAS | 30 de 34 |
| Emojis por mensaje | 9 a la mitad, hasta 12 |
| Le explican al cliente cómo aplicas la campaña («yo selecciono personalmente la campaña…») | 12 de 34 |
| Empiezan con «¡Buen día, …! 👋 Soy Ángel, gestor de cobranza de Banco Azteca» | 27 de 34 |
| Hablan de una campaña o de regularizar | 33 de 34 |
| Dan dos salidas: regularizar o liquidar | 5 |

- **Lo que sí funciona, y el motor lo conserva:** una razón real (la campaña y lo que se ahorra), la cifra que pides en
  negritas, ofrecer pasar a recibirlo y terminar con una pregunta concreta.
- **Lo que falla es sobre todo:**
  - la forma: el largo, los asteriscos y la misma plantilla en todos;
  - que nada se calcula ni se revisa.
- **Respuestas:** la grabación casi no vio respuestas, porque solo graba el chat si lo abres desde el botón de la app. No
  alcanza para decir qué mensaje contesta más.

### Lo que grabó el Bluebird de la PAX el 4-dic (todo el día)

Salen de la grabación de la app del banco de 3:36 a 19:38, abierta en el borrador de la sesión. Las pantallas y sus textos
están en `herramientas/app-del-banco.md`.

| Qué | Cuántos |
|---|---|
| Visitas registradas | 39. En 35 no había nadie («Cliente no estuvo») |
| Cobros | 3, en efectivo (abajo) |
| Clientes que se abrieron con su requerido | 136. 40 estaban en $0 |
| El requerido | Su atraso más sus moratorios, en las 137 lecturas |
| El sugerido | Su requerido más su pago semanal, con 51 de 53 clientes |
| Lo menos que acepta «Pago de otra cantidad» | El 20% de su requerido, redondeado hacia arriba, y nunca menos de $50, en las 92 lecturas |
| La regularización de un solo pago | Abajo de su requerido en 30 de 52 ofertas; arriba en 22 |
| La liquidación especial | De 49% a 96% de su «Pago para liquidar» (9 ofertas); siempre arriba de su requerido |
| «Por el momento no puedes recibir abonos de este cliente» | 76 clientes. 51 de ellos se abrieron bien a otra hora |

- **Los tres cobros:**
  - un abono abajo de su requerido, con un cliente cuya campaña quedaba arriba de su requerido;
  - una campaña que quedaba abajo de su requerido. La clienta recibió tu mensaje de la campaña temprano y en la mañana no
    estaba en su casa. En la tarde la encontraste en otro domicilio («Agregar domicilio alterno»);
  - un abono justo en lo menos que acepta la PAX: tecleaste su pago semanal y no lo aceptó («La cantidad debe ser igual o
    mayor a $…»).
- **La campaña se activa en persona:**
  - «Formalizar plan» pide la firma del cliente en tu equipo;
  - luego dice «Para activar el plan cobra el pago inicial en efectivo»;
  - al final sale «Regularizacion Especial activado».
- **La liquidación normal** («Pago para liquidar») abre una guía: «Solo puedes cobrar $14,500 en efectivo · Si no es posible,
  crea un Compromiso de pago · Comparte los canales de pago».
- **La PAX también arma un plan en semanas:** «Calcular otra oferta», con pago inicial y pago semanal.
- **«Riesgo de pase»:**
  - la PAX lo marca en la misión del cliente; el 4-dic, uno con 43 días de atraso;
  - en la ruta avisa «Solo cobrando el atraso evitas la penalización».

Lo que eso le cambia al plan está en §3, §4, §6, §7, §10 y §14.

### El motor de hoy (v531)

- **El caso lo decides tú con los chips:**
  - la campaña solo entra si la caja «Oferta autorizada en PAX» trae una de un solo pago;
  - el abono, solo con el chip «💵 Abono parcial» o con tu nota.
- **Varias cosas todavía se escriben con ejemplos tuyos:** justo lo que no quieres.
  - Con tus 60 mensajes (el motor de la v509): la liquidación, «regularizar o liquidar», una oferta que no es campaña de un
    solo pago, los chips «📅 Plan de pago», «✅ Liquidación» y «🔄 Reestructura», y el cliente molesto.
  - Con ángulos y pedazos de tus ejemplos (el camino de la v459): el comprobante («ya pagó»), «🗣️ Saber qué pasó» y
    «📑 Notificación formal».
- **La señal del pago en partes (v530) la decide el modelo:** el código no la ve, no la prueba y no la enseña.
- **No hay tope de largo:** con Detallado puede pasar de 768.
- **Un error de hoy: la caja puede tomar una liquidación como si fuera regularización.**
  - Lo que lee el Bluebird llena la caja con el primer plan de un solo pago, sin mirar su nombre
    (`LecturaPax.ofertaDeLaCampana`).
  - Con un cliente que solo tiene liquidación, la revisión automática abre ese plan, y la caja dice «Hoy regulariza con
    $<la liquidación>…». El mensaje la toma como campaña de regularización.
  - La lista de campañas sí lo distingue: ahí sale «Solo liquidación».
  - Se corrige en el paso 0 (§10).
- **Lo que hoy se pierde sin avisar** (el motor lo corrige en el paso 1):
  - tus «Líneas exactas»: el prompt maestro no las usa;
  - «Incluir cifras» apagado: igual se cuelan el sugerido guardado y el último abono;
  - el número libre no recuerda sus estrategias: las busca y las guarda en la memoria de la ficha.

## 2. El motor en una línea

**JS lee el caso y decide qué se pide. El modelo decide cómo negociarlo y lo escribe. El código revisa los hechos y la
forma.**

- Ningún ejemplo en el prompt, de nadie.
- **Tus chats grabados nunca entran al prompt.** Sirven para ver qué falla y medir qué contesta. Lo que se aprende de ellos
  entra al motor como regla o como cálculo.

## 3. Cómo detecta el caso (lo calcula JS, nunca la IA)

### 3.1 Lo que tiene su cuenta en la PAX

**Solo cuenta lo que leyó el Bluebird hoy**, como en la lista de campañas (v542). Una campaña de otro día ya puede ser otra:
en tus chats, a un cliente le cambió la cifra de un día a otro.

| Lo que leyó hoy | Caso | Lo que pide el mensaje |
|---|---|---|
| Una regularización de un solo pago («Especial», «Legendaria», «inmediata») que no pasa de su requerido | **Campaña** | Lo que paga con la campaña |
| Esa regularización y una liquidación de un solo pago | **Regularizar o liquidar** | La regularización. La liquidación va como segunda salida, en una oración, con lo que se ahorra frente a su liquidación normal |
| Una regularización que pasa de su requerido | **Sin campaña** | Lo que diga §3.2. La línea gris dice que la campaña pasa de su requerido. Si hay liquidación, va como segunda salida |
| Solo una liquidación | **Sin campaña, con liquidación** | Lo que diga §3.2. La liquidación, como segunda salida |
| Ya tiene un plan de pago (la PAX abre «Plan de pago») | **Con plan** | Su pago del plan («Pago requerido plan»). Sin campaña |
| «Planes de pago 0 disponibles» o «sin planes» | **Sin campaña** (seguro) | Lo que diga §3.2 |
| Nada de hoy | **Sin campaña** (sin revisar) | Lo que diga §3.2. La línea gris dice «La campaña no se revisó hoy» |

- **Una campaña que pasa de su requerido no se ofrece:**
  - es tu criterio de la lista de campañas (PLAN-GALA §67: beneficiosa es la que queda abajo de su requerido);
  - el 4-dic pasó en 22 de 52 ofertas. Con un cliente así cobraste un abono, no la campaña;
  - si quieres ofrecerla igual, lo dices en tu nota: la nota manda.
- **Si la campaña queda abajo de su requerido, va la campaña**, aunque haya señal de abono (§3.2): es lo más barato para
  ponerse al corriente.
- **La liquidación nunca es lo primero que se pide**, salvo que escojas tú el chip «✅ Liquidación». El 4-dic quedó arriba de
  su requerido en todas (`herramientas/app-del-banco.md`). Hasta que confirmes el tope de efectivo (§14), una liquidación de
  más de $14,500 no va como segunda salida.
- **Con campaña no hay puerta** (§3.2): la campaña es un solo pago y no se aplica a una parte.
- **Con campaña, el pago es en persona y en efectivo:** él firma en tu equipo y le cobras el pago inicial en efectivo. Lo
  dice la PAX al formalizar. Va en LOS HECHOS DE LA CAMPAÑA, y la obligatoria de la v531 (nunca en tienda, sucursal ni
  depósito) suma la transferencia (§6).
- **Sin Bluebird** (García, Romero), o hasta el paso 2 (§10): la campaña sale de la caja «Oferta autorizada en PAX», como
  hoy, con la misma regla contra su requerido. Ojo: la caja recuerda la oferta hasta 7 días (v450), y en ese tiempo la
  campaña puede cambiar. El paso 2 lo corrige con la fecha de lo que leyó el Bluebird.

### 3.2 Su pago, su pago con puerta o un abono

Va la primera fila que aplique:

| Señal | Lo que pide |
|---|---|
| Tocaste «💵 Abono parcial» o «Sugerido» | Eso: tus chips mandan |
| Tu nota dice que solo puede una parte («una parte», «lo que pueda», «no tiene completo», «abono») | **Un abono** |
| En su chat, en los últimos 14 días, dijo que no tiene el completo u ofreció una cantidad menor que su requerido | **Un abono**. Si dijo una sola cantidad, esa; si no, le preguntas con cuánto puede empezar hoy |
| Lleva 3 semanas o más de atraso (21 días; sin los días, su requerido es 3.5 veces su pago semanal o más) | **Su pago, con puerta** |
| Le ha costado pagar (la calidad que anotaste; si no anotaste, la que calcula la app) | **Su pago, con puerta** |
| Quedó de pagar un día que ya pasó (el compromiso que registraste) | **Su pago, con puerta** |
| Lo demás | **Su pago**: el requerido |

- **Por qué 3.5 veces:** el 4-dic, con 4 pagos atrasados (de 21 a 27 días) el requerido fue de 3.5 a 4.6 veces su pago
  semanal, y con 3 pagos atrasados (de 14 a 22 días), de 1.2 a 3.6. Con 3 veces, la puerta empezaba a las 2 semanas. Con
  3.5, el 4-dic la habrían llevado 24 de los 55 clientes con atraso.
- **Su pago:** el requerido, con su cifra.
- **Su pago, con puerta:**
  - le pides su requerido;
  - si hoy no puede completo, que te diga qué sí puede y cuándo completa, para revisarlo contigo;
  - la puerta no es una oferta: no se presenta como un arreglo aprobado;
  - tiene dónde aterrizar: la PAX arma un plan en semanas («Calcular otra oferta»). El mensaje no lo describe ni pone cifras
    de plan (§11).
- **Un abono:**
  - le pides un abono hoy;
  - el requerido va como dato y la meta sigue siendo ponerse al corriente;
  - nunca lleva una cifra que no venga de los datos o de lo que él dijo;
  - nunca dice «el resto lo paga después» como un arreglo aprobado. Lo de la v529 sigue: sin confirmación no hay facilidad
    autorizada.
- **Lo menos que acepta la PAX:**
  - un abono nunca se pide abajo de lo que acepta «Pago de otra cantidad»: el 20% de su requerido, redondeado hacia arriba,
    y nunca menos de $50;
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
- **Tiene un compromiso que no ha llegado** (lo registraste para un día que todavía no pasa): el mensaje lo confirma y no
  le pide el pago para hoy. Hoy el generador solo ve los compromisos que ya no se cumplieron.
  - La PAX también guarda compromisos: al abrir al cliente sale «Pago Comprometido», con pago, fecha y hora.
  - El 4-dic salió con «Pago: $0», así que leerlo necesita otra grabación. No entra en este plan.
- **Ya pagó** (paso 3). Cualquiera de estas señales:
  - después de tu último mensaje, en su chat dijo que ya pagó o mandó una foto;
  - tu nota lo dice (eso ya funciona hoy);
  - hay un cobro registrado, o un abono del banco, después de su último día de pago.

  El mensaje le agradece y le pide el comprobante si no lo mandó. No cobra.
- **Va al corriente** (paso 3): tiene «Sin deuda» vigente, sin ninguna señal de pago reciente. «Sin deuda» la pones tú, o
  el Bluebird cuando lee su requerido y su atraso en $0.
  - El mensaje no cobra ni pide comprobante, y la línea gris lo dice.
  - El 4-dic, 40 de los 136 clientes que se abrieron en la PAX estaban en $0: no se puede suponer que todos acababan de
    pagar.

### 3.4 Lo que ves

La línea gris de la hoja dice siempre qué detectó y por qué, en un renglón. Por ejemplo:

- «Campaña de $820 (leída hoy) · pide $820 · ahorra $310 frente a su sugerido»
- «La campaña de $900 pasa de su requerido ($700): no se ofrece · su pago»
- «Sin campaña (no se revisó hoy) · su pago con puerta: lleva 4 semanas»
- «Un abono: en su chat del 2 de diciembre ofreció $400 · lo menos que acepta la PAX: $140 (calculado)»

Si no estás de acuerdo, cambias el chip y vuelves a escribir: tus chips mandan. «🤖 Automático» (la solución que ya viene
escogida) quiere decir que decide el motor. Los demás siguen igual: presión, extensión, la visita y tu nota. Además:
- tus «Líneas exactas» van tal cual;
- con «Incluir cifras» apagado no va ninguna cifra tuya ni del banco. Lo autorizado en la PAX (la campaña) sí va, como hoy.

No hay chips nuevos ni menús.

## 4. El prompt

Uno solo, sin ejemplos. Sale de los prompts que ya escriben sin ejemplos (el negociador de la v529, la v530 y la campaña de
la v531). Lleva estas partes:

1. **Quién eres y qué buscas:** el pago, o por lo menos una respuesta útil que lo acerque.
   - La más útil suele ser cuándo y dónde lo encuentras: el 4-dic, en 35 de 39 visitas no había nadie, y la campaña del día
     se cobró en otro domicilio.
   - Por eso la visita pregunta a qué hora puede recibirte, en su domicilio o donde él diga. Un lugar que da él cumple §11:
     lo aporta el deudor.
2. **LOS HECHOS:** los de siempre y solo los del caso. Con los de dos casos juntos, el modelo los mezclaba (v531).
   - Con campaña: que es en persona y en efectivo.
   - Con abono: lo menos que acepta la PAX.
   - Con liquidación: su cifra de hoy y lo que se ahorra.
3. **EL CASO** (nuevo): lo que pide, por qué (la señal de §3) y dónde va la conversación.
4. **PIENSA:** la línea ESTRATEGIA (cliente | objeción | razón | respuesta). El código la quita y la guarda en la memoria
   para que el siguiente cliente reciba otra.
5. **CÓMO NEGOCIAS y LOS CHIPS** (presión, extensión, visita), como hoy.
6. **LA FORMA** (§5).

Los datos van en el bloque DATOS, como hoy. La conversación y tu nota van aisladas.

## 5. La forma de WhatsApp (la revisa el código)

- **Tope de 768 caracteres**, contados como los cuenta WhatsApp (los asteriscos cuentan). Corto, Normal y Detallado caben:
  Detallado desarrolla más en el mismo espacio.
- **Negritas con un asterisco de cada lado.** Si sale `**`, el código lo cambia (ya lo hace).
- **Sin listas, sin títulos, sin MAYÚSCULAS y sin etiquetas** como `<text>`.
- **El saludo por la hora lo pone JS:** nunca «buen día» después de las 12:00.
- **Al cliente se le explica lo que gana él**, no tus reglas internas.
- **Lo de forma no manda el banco** (v464): se corrige en la segunda vuelta o sale con aviso.

## 6. La revisión

Sigue en dos niveles, como la v529:

- **Obligatorias:** piden la corrección.
- **Calidad:** va al diagnóstico como «Calidad:» y no pide otra vuelta.

**Obligatorias nuevas:**
- con un abono, ninguna cifra que no venga de los datos o de lo que él dijo, y nada de pago en partes presentado como
  aprobado;
- un abono abajo de lo que acepta la PAX;
- con campaña, tampoco transferencia: se suma a lo de la v531 (nunca en tienda, sucursal ni depósito);
- con «regularizar o liquidar», lo que se pide es la regularización, la liquidación va con su cifra de hoy y hay una sola
  pregunta;
- «liquida su crédito», solo con una liquidación leída hoy;
- con «dice que ya pagó», no se cobra.

**De forma nuevas:** más de 768 caracteres, MAYÚSCULAS y etiquetas.

## 7. Lo que manda el teléfono (APK, paso 2)

Lo que leyó el Bluebird (`campanaPax` y `cifrasPax`) viaja al servidor de mensajes:
- son cifras y nombres de plan, con su fecha;
- nunca la promoción ni el nombre de cliente que dice el plan.

`cifrasPax` gana lo menos que acepta «Pago de otra cantidad» («Informa que la cantidad debe ser igual o mayor $…»). La
revisión automática ya pasa por esa pantalla con cada cliente que tiene planes.

También viaja lo que dijo la revisión automática de hoy cuando el cliente **ya tiene un plan de pago**, con su «Pago
requerido plan». Con plan, el mensaje pide ese pago, no ofrece campaña y la línea gris lo dice. Hoy ese dato se pierde al
día siguiente y nunca llega al generador.

Lo que no viaja: «Por el momento no puedes recibir abonos de este cliente». El 4-dic, 51 de los 76 clientes que lo dieron
se abrieron bien a otra hora: no dice nada seguro del cliente.

En la v536 no viajó porque para esa versión pediste «No quiero nada del generador de mensajes». No era una regla de §11.
Ahora el generador es lo que se rediseña: por eso es el punto 5 de lo que apruebas (§13). Lo que sí es de §11 sigue sin
viajar: lo guardado de «Detalles a saber» (`sabes`) y las referencias.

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
| 0 | La caja de la oferta solo toma una regularización, con el mismo criterio que la lista de campañas. Si solo se leyó la liquidación, no la toca. Con su prueba JUnit: solo liquidación; la liquidación leída antes que la regularización; y los nombres sin internet («Regularización Especial Offline», con acento, que salieron el 4-dic) | APK chico, antes que todo: hoy puede salir un mensaje con la cifra equivocada |
| 1 | El detector (§3.2, y §3.3 salvo «Ya pagó» y «Va al corriente») y el prompt del motor con lo que ya recibe el servidor. La campaña sale de la caja de la oferta, con la regla contra su requerido. Lo menos que acepta la PAX, calculado. Entran la forma (§5), la línea gris con el caso y lo que hoy se pierde sin avisar (§1) | Servidor, sin APK |
| 2 | Viaja la lectura del Bluebird: la campaña solo de hoy, «sin campaña» seguro, la liquidación, «regularizar o liquidar», lo menos que acepta la PAX y el pago del plan | APK |
| 3 | Pasan al motor «dice que ya pagó», «va al corriente», el comprobante, «Saber qué pasó», la notificación, «Plan de pago», «Reestructura» y el cliente molesto. Tus 60 salen de los prompts | Servidor |
| 4 (solo si lo quieres) | Que la revisión automática del Bluebird también abra la liquidación (hoy solo abre la regularización) | APK. Cambia lo que puede tocar el Bluebird: va con su propia aprobación |

## 11. Cómo se comprueba

- **Pruebas del detector** (`herramientas/motor-casos.mjs`): cada fila de §3, con sus bordes y con pruebas negativas.
- **Una ronda con el modelo real**, con casos inventados (nunca de clientes reales). Se mide:
  - las obligatorias;
  - la forma y los 768 caracteres;
  - el tiempo contra los 8,5 s.
- **En la calle:** con los chats que grabe el celular, cuántos contestan por caso (campaña, abono, su pago). Solo cifras: los
  chats no salen del borrador de la sesión.

## 12. Lo que cambia de CLAUDE.md §11

- **El abono lo decide el motor** con las señales de §3.2. Para el motor, se retira «el parcial solo con el chip o la nota»
  (v466 y v529). La puerta no es una facilidad autorizada.
- **Una campaña que pasa de su requerido no se ofrece**, salvo tu nota. La v531 la ofrecía y decía lo de más.
- **Con campaña, en persona y en efectivo:** la obligatoria de la v531 suma la transferencia.
- **La visita pregunta cuándo y dónde lo encuentras:** su domicilio o el lugar que él diga. La oferta de pasar «a su
  domicilio» (v477) era solo el domicilio.
- **El tope de 768 caracteres.**
- **Regla nueva, ya escrita en §11 con este plan:** los chats grabados no son ejemplos.

## 13. Lo que apruebas

1. El paso 0: corregir ya la caja de la oferta.
2. Las señales del abono y de la puerta (§3.2), con sus cortes: 3 semanas de atraso (3.5 veces su semanal, sin los días),
   14 días de chat y lo menos que acepta la PAX.
3. La campaña solo con lo que leyó el Bluebird hoy (sin Bluebird, la caja de la oferta), y solo si no pasa de su requerido.
4. La liquidación como segunda salida, nunca lo primero.
5. Que la lectura del Bluebird viaje al servidor (§7).
6. La visita: cuándo y dónde lo encuentras, en su domicilio o donde él diga (§4).
7. El tope de 768 caracteres.
8. El banco como último respaldo, marcado en la línea gris.
9. Los pasos, en ese orden.

## 14. Lo que necesito que me confirmes

Son hechos de la PAX, no opciones:

1. **¿La «Liquidacion Especial» se cobra igual que la regularización?**
   - La regularización ya se vio el 4-dic: «Formalizar plan», la firma del cliente en tu equipo y el pago inicial en
     efectivo, contigo.
   - La tarjeta de la liquidación trae el mismo «Formalizar plan», pero no se vio cobrar una.
2. **¿Con la liquidación especial el crédito queda liquidado del todo?**
3. **¿El tope de $14,500 en efectivo vale también para la liquidación especial?** Lo dice la guía de la liquidación normal.
   ¿O vale para cualquier cobro?
4. **«Riesgo de pase»:**
   - ¿qué le pasa al cliente cuando su cuenta pasa (lo que el mensaje le puede decir como consecuencia real)?
   - ¿desde cuántos días?
   - la penalización que dice la PAX, ¿es tuya o de él?

   Con eso, el riesgo de pase entraría como señal: su atraso completo, sin puerta. La PAX lo pide así: «Solo cobrando el
   atraso evitas la penalización». Además, el Bluebird tendría que leerlo: hoy solo sale en la tarjeta de la misión, con el
   nombre y sin el número del cliente. Hasta que lo confirmes, el motor no lo usa.

Hasta que lo confirmes, el motor no dice cómo se aplica la liquidación: solo su cifra de hoy y lo que se ahorra.
