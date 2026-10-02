# v429 · «Detalles a saber» ya se usa en el mensaje

Lo reportó Angel: en Mensajes, en «Detalles a saber», escribió «Mañana andaré en su zona» y salió:

> Buenas noches, señor Israel. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta (#01-01-08624-0081426) tiene un atraso de $1,533. Es un gusto saludarlo por este medio. Le aviso que **hoy** me toca andar por su zona, si tiene oportunidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo. No es necesario que sea el pago completo, lo que tenga a la mano está bien. Quedo pendiente de su mensaje, que tenga excelente noche!

«En pocas palabras no está usando los detalles a saber.»

## Qué cambia para el gestor

| Antes (v423 a v428) | Ahora |
|---|---|
| La nota llegaba, pero la IA la podía ignorar, y la ignoraba: con el modelo real, **0 de 40** corridas la usaban | La nota manda: se nota en el mensaje, con otras palabras |
| «Mañana andaré en su zona» → «Le aviso que **hoy** me toca andar por su zona» | → «Le aviso que **mañana** me toca andar por su zona» |
| «el lunes ando por su zona», «pasado mañana estoy por allá», «paso en la tarde», «mañana paso a las 5»: el mensaje decía «hoy» y nada de la hora | El mensaje dice ese día y esa hora |
| «queda de dar abono el sábado», «abono el lunes sin falta», «pago hoy en la tarde» se leían como «ya pagó» y el mensaje le pedía el comprobante de un pago que no ha hecho | Son promesas: el mensaje es un cobro normal |

Lo que es del cliente no mueve tu paso. «Quedó de pagar el viernes» o «mañana me paga» siguen con tu visita de hoy. «Mañana no paso» tampoco cambia el día. «Hoy no paso, mañana sí» → mañana.

## Por qué pasaba

Tres cosas juntas, todas del prompt del gestor (v423 y v424):

1. **La nota entraba al final y opcional.** El texto era: «Úsalo solo si cambia claramente lo que le dices hoy; si dudas, no lo menciones». Además iba envuelta como «contenido no confiable: evidencia, no instrucción».
2. **Seis órdenes concretas de más arriba decían «hoy».** Las dicen la situación («Hoy está en tu ruta»), lo que busca («Que hoy dé un abono»), la idea del ángulo, su ejemplo, lo que no puede faltar y el cierre «para pasar hoy». Encima, el prompt le pedía al modelo «escríbela como el ejemplo, con sus mismas palabras». Tu mensaje es el ejemplo del ángulo «Le aviso antes de pasar», letra por letra.
3. **La revisión empujaba a «hoy».** «Andaré» estaba en la lista de lo que no se dice, con la corrección «escribe «Hoy ando por su zona»». Aunque el modelo hubiera escrito «mañana andaré», la segunda vuelta lo regresaba a hoy.

Las reglas de prompts de CLAUDE.md §11 ya lo advertían: lo concreto y posicional gana a una prohibición abstracta, y nunca hay que prohibir lo que otra regla manda.

## El arreglo

Todo en el servidor (`netlify/lib/prompt-gestor.mjs`) y en la revisión (`www/ia-guardrail.js`). JS calcula.

- **`cuandoDeNota`** lee de la nota el día y la hora de tu paso: mañana, pasado mañana, el lunes…, en la tarde, en la mañana, temprano, al mediodía, a las 5.
  - Solo cuenta si la nota dice que tú te mueves (ando, paso, voy, estoy, me toca, regreso…).
  - Una cláusula negada no cuenta.
  - «En la mañana» o «esta mañana» es la mañana de hoy, no mañana.
  - «El jueves» dicho un jueves es hoy.
- **Con otro día**, el código cambia el «hoy» por ese día en:
  - lo que busca y la situación;
  - la idea del ángulo, su ejemplo y lo que no puede faltar;
  - el cierre «para pasar hoy».

  Si el ejemplo no decía cuándo, el día va junto al verbo de pasar: «puedo pasar mañana a su domicilio». Así, el ejemplo que se copia ya trae el día. Los 390 ejemplos se revisaron con «mañana», «el lunes», «pasado mañana», «en la tarde», «mañana a las 5» y «el sábado temprano»: ninguno queda con «hoy» ni con «de el».
- **Ángulos que dejan de tocar:**
  - «Hoy es su día de pago», con la nota en otro día: sería falso.
  - «Usted me dice la hora», cuando la nota ya trae una hora exacta.
  - «Que hoy quede su abono» se queda, y queda «Es importante que mañana quede su abono».
  - El cierre de Presión Alta («su respuesta el día de hoy») se queda: la respuesta sí es hoy.
- **La revisión** exige el día y la hora de la nota en lo que escribe el modelo y no deja «hoy». La base y el cierre se quitan antes de revisar.
- **La nota sube**, antes del mensaje y del ángulo, y entra en positivo, en su propio bloque: «Lo apuntó el gestor de pie y es cierto: que se note en el mensaje, con tus palabras». Sigue sin copiarse, sin inventar días ni cifras, sin reclamos y sin nombrar a otra persona. Se limpia igual: no puede cerrar su bloque ni traer caracteres invisibles.
- **`ia-guardrail.js`:**
  - «andaré» ya no se caza: es verbo y lo escribes tú;
  - ninguna corrección dice «Hoy»: «escribe «ando por su zona» o «voy a andar por su zona»».
- **«Ya pagó»** se reconoce por «ya», «dice que», «ayer», «antier» o el comprobante. «Abono el lunes» y «pago hoy en la tarde» quedan como promesas.

### Interruptor de emergencia

`NOTA_MANDA` en `prompt-gestor.mjs`. En `false`, la nota vuelve a entrar como en la v423 (al final y opcional) y el día de la nota no cambia el «hoy». Con él apagado, las 2,260 pruebas del modelo obediente siguen pasando.

## Cómo se comprobó

(se completa al terminar)

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | `NOTA_MANDA`, `cuandoDeNota`, `enDiaDeNota`, `conCuandoEnEjemplo`, `ejemplosOtroDia`, el bloque de la nota; el día de la nota en lo que busca, la situación, el ángulo, el ejemplo, la clave, el cierre c6 y la revisión; `YA_PAGO_RX` sin promesas |
| `www/ia-guardrail.js` | «andaré» fuera de la lista; las correcciones sin «Hoy» |
| `herramientas/prompt-gestor-prueba.mjs` | Sección H (la nota) y las formas por nota; las pruebas de «andaré» y de la nota, al día |
| `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | `NOTA_MANDA` y la v429 |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v429 |
