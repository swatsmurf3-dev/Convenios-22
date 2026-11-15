# v521 · Sin campaña: cada mensaje con su intención

Angel (15-nov), con la v519: «Cada mensaje debe tener una intención comercial de cobranza claramente definida…
identificar qué acción concreta busca conseguir, desarrollar un argumento económico o práctico que justifique esa
acción, anticipar las dificultades pertinentes sin asumirlas y conducir al cliente hacia una decisión verificable.»
«La información de la cuenta es materia prima para negociar… Cada cantidad mencionada debe cumplir una función
persuasiva o aclaratoria.» «No debe existir una estructura fija de saludo, saldo, beneficio, pregunta y despedida.»
«La persuasión debe ser humana y respetuosa, sin inventar urgencias, promociones, consecuencias, compromisos o
facilidades que no estén confirmadas.» «Usa los emojis pero en lugares clave para centrar su atención.»

Por qué hacía falta: sin campaña, el mensaje era un reporte de saldo (saludo, cifras, pregunta, despedida). Pedía
el monto con un «¿me confirma si puede…?» de sí o no, preguntaba aparte la hora y, con la frase de negociar de la
v519 («si no le alcanza…, cuánto puede dar»), daba por hecho que no podía y preguntaba otra vez.

## Qué cambia para el gestor

Solo en los mensajes **sin campaña** del prompt maestro (con campaña queda igual). Sin ejemplos ni frases para
copiar:

- **Cada mensaje persigue una intención** que escoge JS con los datos del cliente. Le llega al modelo como cuatro
  hechos con las cifras ya puestas: la acción que busca, el argumento (económico o práctico y real), la dificultad
  que podría tener (sin suponerla) y la decisión que le pide.
  - La de su situación manda: **segundo mensaje de hoy** → ponerle hora al pago; **Abono parcial** → un abono para
    empezar; **No sé si ya pagó** → confirmar (el comprobante, sin dudar de él) o resolver; **un acuerdo que no se
    cumplió** → retomarlo, sin reproche.
  - Si no, rotan las que le aplican (la menos usada entre todos los clientes, como el resto del plan): **cerrar su
    pago en su día** (su día de pago, poco atraso), **adelantar su siguiente semana** (cuando se pide el sugerido:
    deja cubierto el siguiente pago), **frenar lo que se acumula** (15 días o más, o presión alta: moratorios e
    historial, lo real) y **dejarlo al corriente**.
- **Cada cifra tiene función:** lo que pide o el argumento. La que no sirve a ninguna de las dos no va.
- **Una sola pregunta, la de la decisión:** el monto, el cuándo y la hora en que lo recibe, en la misma pregunta. Se
  contesta con un momento, no con un sí o un no: dos momentos para escoger, una hora que propone el gestor para que
  la confirme o cambie, o a qué hora tiene listo el monto. La visita va dentro de esa pregunta.
- **La dificultad no se supone:** ni «si no le alcanza», ni ofrecerle de entrada una parte, ni preguntar cuánto
  puede dar (salvo con el chip de Abono parcial, que es lo que se pide). La puerta queda abierta en el cierre.
- **Sin estructura fija:** órdenes nuevos para sin campaña (lo que busca acordar primero, el argumento primero, o
  la razón y el argumento juntos) y la entrada directa de gestor.
- **Emojis en lo clave:** 💰 la decisión, 📌 el argumento (nuevo), 🏠 la visita si va aparte, 🤝 el cierre; ninguno
  en el saludo (si el modelo lo pone, el código lo quita).
- **La revisión lo exige** (de forma: tras las vueltas, sale con aviso): se corrige un mensaje con más de una
  pregunta o que da por hecho que no puede pagar. Ya no exige la frase de negociar de la v519.
- **El diagnóstico ya no engaña:** con el prompt maestro muestra la ESTRATEGIA (la intención, por qué se escogió y el
  plan en palabras) en lugar del SORTEO del motor de la v509 («sin ángulo: extensión corta lo omite», «palancas —»),
  y el chip de extensión dice la que se usó (ya no «detallado → largo SOBRESCRITO»). En el número libre, la línea
  lleva la intención al final.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 134 comprobaciones; las nuevas o cambiadas:
  - la intención por caso (segundo → ponerle hora, abono → un abono, no sé si ya pagó → confirmar, si no rota; con
    campaña no hay) y viaja con su porqué para el diagnóstico;
  - sin campaña no salen las peticiones de sí o no, la visita aparte, «lo que más pesa» ni los órdenes de la campaña;
  - dos preguntas, «si no le alcanza… cuánto puede dar» y «al menos una parte hoy y el resto después», se marcan; con
    Abono parcial, preguntar cuánto puede dar sí va; con campaña, otra pregunta y las exclamaciones sí van;
  - la decisión con dos momentos, con una hora propuesta o con «a qué hora» pasa;
  - el 👋 del saludo se quita sin campaña;
  - el diagnóstico del maestro: la ESTRATEGIA, sin SORTEO ni «SOBRESCRITO».
- `herramientas/openai.mjs` (30) y los 39 validadores node del CI en verde.
- **Con OpenAI de verdad** (`gpt-6-luna`), en la vista previa del PR, con clientes inventados y de noche (para
  mañana):
  - **8 sin campaña:** todos pasan la revisión, de 1.9 a 4.7 s; los 8 con una sola pregunta (la decisión con monto,
    cuándo y hora: dos momentos, una hora propuesta o «a qué hora tiene listo»), ninguno supone que no puede pagar,
    ninguno con exclamaciones ni emoji en el saludo. En la primera tanda el argumento salía calcado en tres (iba como
    oración en la intención); como hechos, cada uno lo dice distinto.
  - **8 con campaña:** igual que antes, todos pasan (uno con segunda vuelta, por el emoji del monto).
  - **Se encontró y arregló un error de antes:** de noche, la revisión marcaba «hoy es su día de pago» como un pago
    de hoy y el modelo lo «corregía» a «mañana domingo es su día de pago», que es falso. Ahora esa frase no cuenta
    (con su prueba).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | La dimensión I (la intención) con `situacionIntencion` e `intencionDelPlan`; sin campaña: E7 a E9, P5 a P7, sin A ni V; la sección LO QUE BUSCAS: UN ACUERDO DE PAGO, la decisión como única pregunta, los emojis (📌, ninguno en el saludo); fuera el dato de la negociación de la v519; `gestor.maestro` lleva la intención y el plan en palabras |
| `www/ia-guardrail.js` | Sin campaña: una sola pregunta y la dificultad no se supone (en lugar de exigir la negociación); la hora acepta dos momentos o una hora propuesta; las etiquetas del plan con I; de noche, «hoy es su día de pago» ya no se marca como pago de hoy |
| `www/ia-salida.js` | El diagnóstico del maestro: la ESTRATEGIA y la extensión que usó; la intención en la línea del número libre |
| `herramientas/prompt-maestro.mjs` · `herramientas/openai.mjs` | Sus pruebas y los mensajes de muestra |
| `CLAUDE.md` | §11: la intención de la v521 (retira la frase de negociar de la v519) |
| `MAPA-DE-LA-APP.md` | La intención y el diagnóstico en `lib/prompt-maestro.mjs` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v521 |

No necesita APK nuevo: el prompt, la revisión y el diagnóstico corren en el servidor y llegan con el merge (Netlify).
