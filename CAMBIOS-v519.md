# v519 · Sin campaña: negociar su pago, no anunciar

Angel (14-nov), con la v518: «Los mensajes de campaña sí mejoran, pero los que no son de campaña no cumplen con el
objetivo, parecen propaganda; en los que no tienen campaña no es el objetivo, sino negociar o conseguir un abono».

Por qué pasaba: sin campaña, el prompt usaba el mismo plan que con campaña. Salían ganchos de anuncio («🌟 ¡Póngase
al corriente de una vez!», «¿Le conviene…?», «oportunidad»), signos de exclamación y una petición que solo pedía el
monto, sin abrir la puerta a negociar.

## Qué cambia para el gestor

Solo en los mensajes **sin campaña** (con campaña queda igual). Todo como instrucciones, sin ejemplos:

- **El objetivo es negociar su pago** (sección nueva del prompt, LO QUE BUSCAS): un gestor que le da seguimiento a su
  cuenta y busca dejar acordado su pago; no un anuncio ni una oferta.
- **Pide su monto y abre la negociación:** después de la pregunta de pago, en una frase aparte: si no le alcanza para
  todo, cuánto puede dar ese día y cuándo completa, para dejarlo acordado. Va como hecho (en el prompt y en los
  datos), no como frase: con la frase escrita, los 8 de la prueba la calcaban igual; con solo la instrucción, a 5 de
  8 se les olvidaba. La revisión dice qué falta sin dictarle la frase (la corrección la copiaba). Con el chip «Abono
  parcial» sigue como antes: un abono de lo que pueda, sin cifra.
- **Entrada de gestor, no gancho:** la primera línea va directa, con su nombre y la razón de escribir, que buscas
  dejar acordado su pago o que le escribes para ver cómo resuelven su pago. Los ganchos de anuncio (la pregunta de lo
  que le conviene, la exclamación con el beneficio, la frase de oportunidad) quedan solo para la campaña.
- **Sin 🌟 ni signos de exclamación.** Los emojis siguen en lo importante: 💰 el monto, 🏠 la visita y la hora.
- **Un cierre más de negociación:** «que con lo que le diga, lo dejan acordado».
- **La revisión lo exige** (de forma: tras las vueltas, sale con aviso): sin campaña se corrige un mensaje con signos
  de exclamación, con «oportunidad», «aprovechar» o «beneficio», o que no abra la negociación.
- **Cambia una regla de la v466** («no un parcial salvo que el gestor lo pida»): ahora, sin campaña, el prompt
  maestro siempre abre la puerta a negociar un abono. Anotado en CLAUDE.md §11.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 125 comprobaciones; las nuevas:
  - sin campaña, sin abrir la negociación, con exclamaciones o con «oportunidad», se marca;
  - con «Abono parcial» no se exige la frase de negociar;
  - con campaña siguen las exclamaciones y la oportunidad, sin negociación;
  - de noche, la frase de negociar con «hoy» se marca (va con el CUÁNDO);
  - el prompt sin campaña no dice «campaña», ni «ahorro», ni 🌟.
- `herramientas/openai.mjs` (30) y los 39 validadores node del CI en verde.
- **Con OpenAI de verdad** (`gpt-6-luna`), en la vista previa del PR, 8 sin campaña con clientes inventados, la
  última versión: todos pasan la revisión, 1 con segunda vuelta (por «le contacto para»), de 2.2 a 4.7 s; ninguno con
  exclamaciones, «oportunidad» ni 🌟; los 8 abren la negociación, con otras palabras cada uno (dar, aportar, abonar;
  completar, cubrir, lo restante), aunque la estructura todavía se parece.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | Sin campaña: la sección LO QUE BUSCAS (negociar) y su dato, la entrada directa (G5 a G7; G1, G2 y G4 solo con campaña), sin 🌟 ni exclamaciones, el cierre C3 de negociación y la revisión final |
| `www/ia-guardrail.js` | Sin campaña: sin exclamaciones ni palabras de anuncio, y la negociación abierta |
| `herramientas/prompt-maestro.mjs` · `herramientas/openai.mjs` | Sus pruebas y los mensajes de muestra |
| `CLAUDE.md` | §11: sin campaña, negociar su pago (cambia la regla de la v466 para el maestro) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v519 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
