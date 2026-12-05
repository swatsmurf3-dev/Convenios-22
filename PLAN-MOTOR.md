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
| Una regularización de un solo pago («Especial», «Legendaria», «inmediata») | **Campaña** | Lo que paga con la campaña |
| Una regularización y una liquidación de un solo pago | **Regularizar o liquidar** | La regularización. La liquidación va como segunda salida, en una oración, con lo que se ahorra frente a su liquidación normal |
| Solo una liquidación | **Sin campaña, con liquidación** | Lo que diga §3.2. La liquidación, como segunda salida |
| «Planes de pago 0 disponibles» o «sin planes» | **Sin campaña** (seguro) | Lo que diga §3.2 |
| Nada de hoy | **Sin campaña** (sin revisar) | Lo que diga §3.2. La línea gris dice «La campaña no se revisó hoy» |

- **La liquidación nunca es lo primero que se pide**, salvo que escojas tú el chip «✅ Liquidación». En todas las que se vieron el
  4-dic quedó arriba de su requerido (`herramientas/app-del-banco.md`).
- **Campaña arriba de su requerido con un cliente que ya dijo que no tiene el completo** (la señal fuerte de §3.2): el
  mensaje pide el abono y no menciona la campaña. Si la campaña queda abajo de su requerido, va la campaña: es lo más barato
  para ponerse al corriente.
- **Con campaña no hay puerta** (§3.2): la campaña es un solo pago y no se aplica a una parte.
- **Sin Bluebird** (García, Romero), o hasta el paso 2 (§10): la campaña sale de la caja «Oferta autorizada en PAX», como
  hoy. Ojo: la caja recuerda la oferta hasta 7 días (v450), y en ese tiempo la campaña puede cambiar. El paso 2 lo corrige
  con la fecha de lo que leyó el Bluebird.

### 3.2 Su pago, su pago con puerta o un abono

Va la primera fila que aplique:

| Señal | Lo que pide |
|---|---|
| Tocaste «💵 Abono parcial» o «Sugerido» | Eso: tus chips mandan |
| Tu nota dice que solo puede una parte («una parte», «lo que pueda», «no tiene completo», «abono») | **Un abono** |
| En su chat, en los últimos 14 días, dijo que no tiene el completo u ofreció una cantidad menor que su requerido | **Un abono**. Si dijo una sola cantidad, esa; si no, le preguntas con cuánto puede empezar hoy |
| Lleva 3 semanas o más de atraso (21 días; sin los días, su requerido es 3 veces su pago semanal o más) | **Su pago, con puerta** |
| Le ha costado pagar (la calidad que anotaste; si no anotaste, la que calcula la app) | **Su pago, con puerta** |
| Quedó de pagar un día que ya pasó (el compromiso que registraste) | **Su pago, con puerta** |
| Lo demás | **Su pago**: el requerido |

- **Su pago:** el requerido, con su cifra.
- **Su pago, con puerta:**
  - le pides su requerido;
  - si hoy no puede completo, que te diga qué sí puede y cuándo completa, para revisarlo contigo;
  - la puerta no es una oferta: no se presenta como un arreglo aprobado.
- **Un abono:**
  - le pides un abono hoy;
  - el requerido va como dato y la meta sigue siendo ponerse al corriente;
  - nunca lleva una cifra que no venga de los datos o de lo que él dijo;
  - nunca dice «el resto lo paga después» como un arreglo aprobado. Lo de la v529 sigue: sin confirmación no hay facilidad
    autorizada.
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
- **Ya pagó** (paso 3). Cualquiera de estas señales:
  - después de tu último mensaje, en su chat dijo que ya pagó o mandó una foto;
  - tu nota lo dice (eso ya funciona hoy);
  - tiene «Sin deuda» vigente (la pones tú, o el Bluebird cuando lee su requerido y su atraso en $0);
  - hay un cobro registrado, o un abono del banco, después de su último día de pago.

  El mensaje le agradece y le pide el comprobante si no lo mandó. No cobra.

### 3.4 Lo que ves

La línea gris de la hoja dice siempre qué detectó y por qué, en un renglón. Por ejemplo:

- «Campaña de $820 (leída hoy) · pide $820 · ahorra $310 frente a su sugerido»
- «Sin campaña (no se revisó hoy) · su pago con puerta: lleva 4 semanas»
- «Un abono: en su chat del 2 de diciembre ofreció $400»

Si no estás de acuerdo, cambias el chip y vuelves a escribir: tus chips mandan. «🤖 Automático» (la solución que ya viene
escogida) quiere decir que decide el motor. Los demás siguen igual: presión, extensión, la visita y tu nota. Además:
- tus «Líneas exactas» van tal cual;
- con «Incluir cifras» apagado no va ninguna cifra tuya ni del banco. Lo autorizado en la PAX (la campaña) sí va, como hoy.

No hay chips nuevos ni menús.

## 4. El prompt

Uno solo, sin ejemplos. Sale de los prompts que ya escriben sin ejemplos (el negociador de la v529, la v530 y la campaña de
la v531). Lleva estas partes:

1. **Quién eres y qué buscas:** el pago, o por lo menos una respuesta útil que lo acerque.
2. **LOS HECHOS:** los de siempre y solo los del caso (campaña, liquidación o abono). Con los de dos casos juntos, el modelo
   los mezclaba (v531).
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
- con «regularizar o liquidar», lo que se pide es la regularización, la liquidación va con su cifra de hoy y hay una sola
  pregunta;
- «liquida su crédito», solo con una liquidación leída hoy;
- con «dice que ya pagó», no se cobra.

**De forma nuevas:** más de 768 caracteres, MAYÚSCULAS y etiquetas.

## 7. Lo que manda el teléfono (APK, paso 2)

Lo que leyó el Bluebird (`campanaPax` y `cifrasPax`) viaja al servidor de mensajes:
- son cifras y nombres de plan, con su fecha;
- nunca la promoción ni el nombre de cliente que dice el plan.

También viaja lo que dijo la revisión automática de hoy cuando el cliente **ya tiene un plan de pago**: con plan, el mensaje
no ofrece campaña y la línea gris lo dice. Hoy ese dato se pierde al día siguiente y nunca llega al generador.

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
| 0 | La caja de la oferta solo toma una regularización, con el mismo criterio que la lista de campañas. Si solo se leyó la liquidación, no la toca. Con su prueba JUnit (solo liquidación, y la liquidación leída antes que la regularización) | APK chico, antes que todo: hoy puede salir un mensaje con la cifra equivocada |
| 1 | El detector (§3.2, y §3.3 salvo «Ya pagó») y el prompt del motor con lo que ya recibe el servidor. La campaña sale de la caja de la oferta. Entran la forma (§5), la línea gris con el caso y lo que hoy se pierde sin avisar (§1) | Servidor, sin APK |
| 2 | Viaja la lectura del Bluebird: la campaña solo de hoy, «sin campaña» seguro, la liquidación y «regularizar o liquidar» | APK |
| 3 | Pasan al motor «dice que ya pagó», el comprobante, «Saber qué pasó», la notificación, «Plan de pago», «Reestructura» y el cliente molesto. Tus 60 salen de los prompts | Servidor |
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
- **El tope de 768 caracteres.**
- **Regla nueva, ya escrita en §11 con este plan:** los chats grabados no son ejemplos.

## 13. Lo que apruebas

1. El paso 0: corregir ya la caja de la oferta.
2. Las señales del abono y de la puerta (§3.2), con sus cortes: 3 semanas de atraso y 14 días de chat.
3. La campaña solo con lo que leyó el Bluebird hoy (sin Bluebird, la caja de la oferta).
4. La liquidación como segunda salida, nunca lo primero.
5. Que la lectura del Bluebird viaje al servidor (§7).
6. El tope de 768 caracteres.
7. El banco como último respaldo, marcado en la línea gris.
8. Los pasos, en ese orden.

## 14. Lo que necesito que me confirmes

Son hechos de la PAX, no opciones:

1. **¿La «Liquidacion Especial» se aplica igual que la regularización?** Es decir: la seleccionas en tu equipo al recibir el
   pago, en un solo pago, y la recibes tú (nunca en tienda ni sucursal).
2. **¿Con la liquidación especial el crédito queda liquidado del todo?**

Hasta que lo confirmes, el motor no dice cómo se aplica la liquidación: solo su cifra de hoy y lo que se ahorra.
