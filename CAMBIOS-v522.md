# v522 · Sin campaña: la estrategia la decide el modelo con el contexto real

Angel (15-nov), con la v521 en producción: «Vuelven a parecer plantillas… siempre es "con este pago evita que se
sigan acumulando moratorios y ayuda a mantener su buen historial"», y al proponerle otros argumentos fijos: «No
quiero esos argumentos, son los mismos argumentos viejos». Lo que pidió:

> «Negociación inteligente basada en el contexto real de cada cliente, no únicamente en los beneficios de su
> cuenta… Si existen datos relevantes, como pagos anteriores, saldo pendiente, avance del crédito o una alternativa
> de pago realmente disponible, el modelo puede aprovecharlos… Pero no quiero que mencione esos datos solamente por
> tenerlos… Sin depender de descuentos, moratorios, historial o línea de crédito… La inteligencia debe estar en cómo
> negocia… Quiero que GPT-6 tenga libertad para razonar y redactar como un gestor experimentado, no que JavaScript
> le imponga frases, argumentos o estructuras repetitivas.»

Por qué la v521 salía como plantilla: JS le daba al modelo la intención con sus argumentos ya escritos (al
corriente, moratorios, historial y línea de crédito), siempre los mismos, y el modelo los decía todos.

## Qué cambia para el gestor

Solo en los mensajes **sin campaña** del prompt maestro (con campaña queda igual):

- **JS ya no impone** la intención, el argumento, el orden de las partes, cómo pide ni cómo cierra. Solo rotan el
  saludo y la cantidad de emojis.
- **El contexto real del cliente** va en los datos (CONTEXTO DEL CLIENTE), para que el modelo use solo lo que le
  sirva: su día de pago, su último abono (el más nuevo entre el del banco y el registrado en la app; sin importe no
  es pago), cuántos pagos te ha entregado, el avance de su convenio, cómo ha pagado (si lo anotaste) y el atraso
  (solo para razonar: no se menciona). Lo que falta no va.
- **CÓMO NEGOCIAS** en el prompt, sin frases para copiar: pensar qué lo movería a pagar, empezando por **tu nota**
  (lo que más vale); escoger una estrategia (económica, práctica, de ordenar sus pagos o de cerrar el pendiente) y
  una táctica de negociador; un dato entra solo si es la razón de lo que propone («si lo quitas y convence igual,
  sobra»); plantear el monto con sentido, explorar sin suponer que no puede y cerrar con un acuerdo concreto (una
  sola pregunta). Nada armado sobre moratorios, historial ni línea de crédito; nada inventado; la visita es solo el
  hecho, sin explicarle por qué le conviene.
- **La estrategia que escogió el modelo** va en una línea «ESTRATEGIA:» antes del mensaje: el código la quita (el
  cliente no la ve), la muestra en el diagnóstico con el contexto que se le dio, y la guarda en la memoria de todos
  para que el siguiente cliente reciba una distinta (ESTRATEGIAS QUE YA USASTE).
- **El 📌** va en la razón de la propuesta, nunca en un dato suelto de su cuenta.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 133 comprobaciones; las nuevas o cambiadas:
  - sin campaña el plan solo rota el saludo y los emojis;
  - el contexto: el último abono más nuevo (banco o app; sin monto no es pago), los pagos registrados, el avance del
    convenio y cómo ha pagado; la ruta sin abono con importe no inventa nada;
  - sin campaña van el CONTEXTO DEL CLIENTE, CÓMO NEGOCIAS y la línea ESTRATEGIA; con campaña no;
  - la línea ESTRATEGIA se quita del mensaje, sale en el diagnóstico y queda en la memoria (`es`); el siguiente
    cliente ve las estrategias recientes;
  - el prompt no escribe frases que caza la revisión (ni «pasas»).
- `herramientas/openai.mjs` (30) y los 39 validadores node del CI en verde.
- **Con OpenAI de verdad** (`gpt-6-luna`, `CONVAU_OPENAI_ESFUERZO=none`), en la vista previa, 8 clientes inventados
  con contexto distinto (de noche): todos con su estrategia; la nota se usa («trabaja de noche» → por la tarde); el
  avance con sentido («ya lleva 49 de 52 pagos»); ninguno armado sobre moratorios, historial o línea. Todavía se
  parecían entre sí («antes de su día de pago» en 5 de 8) y 1 no pasó la revisión. Se probó también con
  `CONVAU_OPENAI_ESFUERZO=low` (solo en las vistas previas): **no cabe en el reloj** — en 7 de 8 OpenAI «no contestó a
  tiempo» y escribió Gemini (de 7 a 10 s); el único de OpenAI tardó 5.5 s. El esfuerzo se queda en `none`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | Sin campaña: fuera la intención de la v521 y los órdenes, peticiones, entradas y cierres propios; `contextoCliente` y el CONTEXTO DEL CLIENTE en los datos; CÓMO NEGOCIAS; la línea ESTRATEGIA (la quita `limpiarMaestro`); las estrategias recientes en la memoria (`es`) y en el prompt |
| `netlify/functions/armar-prompt.mjs` | La memoria guarda la estrategia del modelo (`variedadConPlan`) |
| `www/ia-salida.js` | El diagnóstico: la estrategia del modelo y el contexto que se le dio |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | §11 y el mapa: la estrategia la decide el modelo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v522 |

No necesita APK nuevo: corre en el servidor y llega con el merge (Netlify).
