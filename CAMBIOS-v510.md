# v510 · El cobro con el prompt maestro, distinto entre clientes

Angel (14-nov), después de comparar la app con lo que le escribe ChatGPT: «no quiero ejemplos, quiero un prompt bien
diseñado». Al aprobar el prompt: «quiero que cada mensaje o al menos la mayoría tengan estructuras diferentes,
argumentos diferentes etc, en pocas palabras que la mayoría de los mensajes sean diferentes».

## Qué cambia para el gestor

- **«Cobrar» ya no imita tus 60 mensajes.** Lo escribe el prompt que aprobaste, con las cifras que calcula la app.
  Aplica en Visita hoy y en No sé si ya pagó, en la ficha y en «Un número libre», con Automático o Abono parcial, sin
  oferta o con una campaña de un solo pago.
- **Cada mensaje lleva, en el orden que toque:**
  - el saludo de la hora y quién eres (gestor de cobranza de Banco Azteca);
  - por qué le escribes hoy: la campaña, su día de pago, o «revisando su cuenta» / «darle seguimiento a su cuenta»;
  - las cifras;
  - **una sola pregunta** con el monto y el cuándo;
  - que pasas a su domicilio por el abono y a qué hora te puede recibir;
  - un cierre corto.
- **Con campaña** (lo que copias del PAX, como «Regularización Legendaria · Total $1,390»):
  - qué le cubre;
  - lo que normalmente pagaría (su sugerido) contra lo que paga con la campaña;
  - cuánto se ahorra: contra su sugerido, nunca contra el requerido;
  - si paga menos que su requerido, o apenas un poco más y le cubre también su siguiente pago;
  - que tú la activas desde tu equipo cuando pasas, «siempre que la campaña siga disponible».

  Con campaña no se pide comprobante. Si la campaña viene en semanas o no se puede leer, el mensaje sale como en la
  v509.
- **Sin campaña:** pide su pago requerido; el sugerido si tocaste su chip; con «Abono parcial», un abono de lo que
  pueda, sin cifra. El sugerido puede ir como dato («con su pago sugerido de $1,705 dejaría cubierto también su
  siguiente pago»).
- **No sé si ya pagó:** si ya pagó, que te mande su comprobante; si no, la petición.
- **De noche** (desde las 7 pm): «Buenas noches», y el pago y la visita son para mañana.
- **Si tu nota dice que no quiere que pases:** sin visita ni pregunta de la hora.
- **El segundo mensaje del día** al mismo cliente (20 minutos o más después del primero): corto y sin volver a
  presentarte.
- **Cada mensaje es distinto del anterior, aunque sea a otro cliente.** Cada uno lleva un plan:
  - cómo saluda y se presenta (5 formas);
  - el orden de las partes;
  - el argumento que más pesa;
  - el gancho;
  - cómo pide;
  - dónde va la visita;
  - con lista o sin ella;
  - cuántos emojis;
  - cómo cierra.

  En cada parte se escoge la opción que hace más tiempo no usas con ningún cliente. En las pruebas con el modelo real,
  32 mensajes seguidos dieron 32 planes distintos y de 23 a 26 primeras líneas distintas.
- **Emojis de una lista corta** (👋 🌟 💰 ✅ 🏠 📅 🤝 ⚠️), siempre al principio del renglón, y las cifras en negritas.
- **Si el modelo deja algo mal,** la revisión le pide que lo corrija (en las pruebas, 6 de cada 32). Si después de las
  vueltas queda solo algo de forma (por ejemplo, le faltó preguntar la hora), sale su texto con el aviso en la línea
  gris. Tu ejemplo del banco solo sale si el modelo no contesta o queda algo de fondo (una cifra que no se pide, una
  campaña o un descuento que no hay, decir dónde andas): igual que desde la v464.
- **Lo que no cambia:** el comprobante, «Saber qué pasó», la notificación, el recado, un plan o una liquidación del PAX
  y el cliente molesto siguen como en la v509.

### Lo que cambia respecto a tus reglas de antes

Es lo que dice el prompt que aprobaste:

- **La visita va siempre, con la pregunta de a qué hora te puede recibir.** Desde la v477 era una oferta con
  condición al final («Si requiere… puedo pasar a su domicilio»). Si prefieres la oferta, es un cambio de pocas líneas.
- **Ya no se usan tus 60 mensajes como modelo** en este cobro. Siguen en las demás formas y como respaldo.
- **Puede mencionar los moratorios y el historial crediticio** como consecuencia real. Nunca amenazas, ni desglose,
  ni los días de atraso, ni cuántos pagos debe.

## Cómo probarlo

1. **No hay que instalar nada.** El mensaje lo arma el servidor y cambia con el merge. El APK que sale del merge solo
   trae el número de versión.
2. Genera el mensaje de 4 o 5 clientes seguidos (uno con campaña, uno sin campaña, uno de No sé si ya pagó). Fíjate en
   tres cosas:
   - que las cifras sean las de la hoja;
   - que cada mensaje empiece y se arme distinto;
   - que la pregunta pida un solo monto.
3. En el diagnóstico de la hoja, la línea del ángulo dice «maestro» y el plan (por ejemplo `H3.E1.A4…`). Cuando no
   aplica, dice «PROMPT MAESTRO · no aplica: …» y sale como antes.

## Interruptores

En `netlify/lib/prompt-maestro.mjs`:
- `PROMPT_MAESTRO` (nuevo): en false, la v509 idéntica (el cobro con tus ejemplos y las reglas de la v464 a la v483).
  También se apaga con la variable `CONVAU_MAESTRO=apagado` en Netlify, sin desplegar código.

## Cómo se comprobó

- **Con el modelo real** (`herramientas/maestro-real.mjs`, fuera del CI): una jornada de 16 clientes inventados por el
  gemini-proxy de producción, dos vueltas seguidas (32 mensajes), con la memoria pasando de uno a otro como en la app.
  Las 32 respuestas pasan por el mismo código que en producción.

  | Corrida | Limpios | Corregidos | Marcados | Banco | Planes distintos | Primeras líneas distintas | Mediana | Máximo |
  |---|---|---|---|---|---|---|---|---|
  | 1 (16 mensajes) | 6 | 9 | 1 | 0 | 16 de 16 | 11 de 16 | 2.0 s | 3.7 s |
  | 3 | 19 | 12 | 1 | 0 | 32 de 32 | 25 de 32 | 1.5 s | 4.4 s |
  | 9 | 27 | 5 | 0 | 0 | 32 de 32 | 23 de 32 | 1.3 s | 2.4 s |
  | 10 | 26 | 6 | 0 | 0 | 32 de 32 | 23 de 32 | 1.3 s | 2.8 s |
  | 11 | 26 | 6 | 0 | 0 | 32 de 32 | 24 de 32 | 1.2 s | 2.8 s |
  | 12 (la final) | 25 | 7 | 0 | 0 | 32 de 32 | 23 de 32 | 1.2 s | 3.0 s |

  Las cifras salieron bien en todas. En la 11 y la 12, ningún texto entregado trae algo de la lista de lo que no va.
- **Lo que salió en esas corridas y cómo quedó:**
  - el modelo copiaba los códigos del plan («C1 Muchas gracias»): ahora el plan va en palabras;
  - inventaba una campaña donde no había: ahora el prompt sin campaña no habla de campañas;
  - copiaba al mensaje lo que leía en el prompt: «pasas», «la activas desde tu equipo», «¿a qué hora puedo
    recibirle?», «usted solo PAGA CON LA CAMPAÑA $399». Ahora el prompt habla en primera persona y los datos se leen
    bien si se copian;
  - pedía dos cifras distintas: ahora el gancho es un dato y la revisión lo tacha;
  - «Quedo a sus órdenes», «Recuerde que», los emojis a media frase, los renglones repetidos y las negritas de
    Markdown («**$1,367**») los arregla el código, sin otra vuelta;
  - deseaba «excelente tarde» a las 11: ahora la despedida va con la hora;
  - con un caso real de la captura de ChatGPT escribió «gestor de cobranza de Banco Azteca en Ciudad Victoria», copiado
    de la primera línea del prompt: la ciudad ya no va en el prompt (hay clientes en Jaumave).
- **Lo que todavía hace el modelo** (de aviso, no de corrección):
  - en Normal, a veces se queda corto (de 66 a 82 palabras contra 110–160);
  - a veces ofrece el sugerido como opción («si prefiere…»), aunque la pregunta pide un solo monto.
- **Validador nuevo en el CI:** `herramientas/prompt-maestro.mjs`, con 102 comprobaciones. Revisa:
  - los datos que calcula JS;
  - el plan: en 20 clientes seguidos ningún plan se repite y cada parte da la vuelta completa antes de repetir;
  - el prompt: no escribe ninguna frase de las que caza la revisión;
  - la limpieza;
  - la revisión, con 24 negativas;
  - el recorrido por armar-prompt con el modelo simulado, también lo de forma contra lo de fondo;
  - el interruptor: apagado es la v509 byte por byte, con la historia de git.

  Rompiendo a propósito tres cosas, el validador sale rojo en cada una: el netlify.toml sin el módulo, la limpieza
  desconectada y el plan sin rotación.
- **Nueve validadores del motor de la v509** (ejemplos-angel, banco-angel, cobro-v464, requerido-v466,
  no-contesta-v467, cierre-v477, campana-v478, campana-v481, prompt-gestor-prueba) ahora prueban ese motor con
  `CONVAU_MAESTRO=apagado`, y siguen en verde.
- Los 38 validadores node del CI en verde, `node --check` de 125 archivos e importación de todos los módulos de `www/`
  y de Netlify.
- `herramientas/compilar-local.py` completo **en verde** (7.4 min), porque cambió el workflow: los pasos del CI que corren
  aquí, con el paso nuevo, hasta el APK y su verificación. Después de los últimos ajustes de JS, los 38 validadores
  otra vez en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | Nuevo: el prompt, los datos que calcula JS, el plan que rota, la limpieza y lo de forma tras las vueltas |
| `netlify/functions/armar-prompt.mjs` | El maestro primero en el cobro al deudor; la corrección con su intento y el mismo PLAN; la limpieza antes de revisar; la memoria con el plan; el motivo cuando no aplica |
| `www/ia-guardrail.js` | `vGestorMaestro` (crítico, con su modo relajado) y `vGestorMaestroForma` (aviso); `PALABRAS_MAESTRO` exportado |
| `netlify.toml` | `included_files` con `netlify/lib/prompt-maestro.mjs` |
| `herramientas/prompt-maestro.mjs` | Nuevo: el validador del CI |
| `herramientas/maestro-real.mjs` | Nuevo: la jornada con el modelo real (fuera del CI) |
| `herramientas/{banco-angel,campana-v478,campana-v481,cierre-v477,cobro-v464,ejemplos-angel,no-contesta-v467,prompt-gestor-prueba,requerido-v466}.mjs` | Prueban el motor de la v509 con el maestro apagado |
| `.github/workflows/build-apk.yml` | El paso «Validar el prompt maestro del cobro» |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | La regla del prompt maestro (§11), el módulo, el interruptor y sus pruebas |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v510 |

Esta versión **no necesita APK nuevo**: el cambio es del servidor y llega con el merge (Netlify). El APK que sale del
merge trae los mismos archivos de `www/` con la versión nueva.
