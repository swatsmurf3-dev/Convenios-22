# v525 · Una palabra ya no manda el banco; la conversación vieja se dice vieja; el contexto también con campaña

Lo que salió al probar la v524 en producción (15-nov) y la revisión que pidió Angel: «revisa y asegura que el
contexto de la información proporcionada en el cliente se use correctamente, ya sea en campaña o normal».

## Qué cambia para el gestor

- **Por una palabra ya no sale tu ejemplo del banco.** Con OpenAI escribiendo, 4 de 5 mensajes de prueba salieron
  del banco (p27) en lugar de la IA: su primer texto traía «acomodar» o «quedo a sus órdenes» y ya no había tiempo
  para la segunda vuelta. La regla de la v464 dice que por algo de forma («una palabra…») sale el de la IA con un
  aviso, pero esas palabras las caza la revisión general (frases ajenas, muletillas, fórmulas gastadas) y se
  trataban como de fondo. Ahora, en el prompt maestro, son de forma: sale el de la IA con el aviso de qué quedó. Lo
  de fondo (una cifra que no es, una campaña que no hay, dónde andas…) sigue mandando el banco.
- **La conversación vieja se dice vieja.** Con Dante, la conversación era de hace 25 días y el mensaje dijo «como
  me comentó hace unos días»; además, él dijo que pagaba «el sábado» de esa semana y eso ya pasó. Ahora «Su
  respuesta» dice «lo último que se dijeron fue hace 25 días: no es reciente», y el prompt pide no decir «hace unos
  días» y, si dijo que pagaba un día que ya pasó, retomarlo sin reproche y dejar uno nuevo en concreto.
- **Con campaña, el contexto del cliente ya llega completo.** Revisado caso por caso (un cliente inventado con nota,
  conversación, último abono, avance y cómo ha pagado):
  - Sin campaña todo llegaba bien.
  - Con campaña **se perdía la sección de la conversación** (iba en un lugar del prompt que la rama de campaña
    recorta): la conversación llegaba en los datos, pero sin las instrucciones de cómo usarla. Ahora va después de
    escoger la rama, en los dos casos.
  - Con campaña **no llegaba el CONTEXTO DEL CLIENTE** (su día de pago, último abono, pagos registrados, avance, cómo
    ha pagado, el atraso para razonar). Ahora llega «para hablarle a él: usa solo lo que apoye la campaña», con una
    regla en la sección de la campaña: el contexto, la conversación y la nota sirven para que la campaña sea más suya,
    pero nunca cambian las cifras ni quitan lo que va siempre.
  - «Su día de pago» sale en minúsculas («lunes», no «Lunes»).

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs` (141 comprobaciones; 5 nuevas o cambiadas): una palabra de la revisión general
  sale de la IA con su aviso; con algo de fondo además, sigue sin pasar; la conversación de hace más de una semana se
  dice vieja; el CONTEXTO DEL CLIENTE va en los dos casos; con campaña llega la sección LA CONVERSACIÓN (y el prompt
  con campaña y conversación no escribe frases que caza la revisión). Las nuevas fallan con el código anterior
  (prueba negativa) y pasan con el de ahora.
- Con OpenAI de verdad, en la vista previa del PR (sin campaña): 4 de 4 los escribió OpenAI, de 4 a 5 s, ninguno del
  banco (en producción, 4 de 5 salían del banco).
- `openai.mjs` (30) y los 39 validadores node en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | `repararMaestroIA`: frases ajenas, muletillas y fórmulas como forma; `suRespuesta` dice si la conversación es vieja; la regla en LA CONVERSACIÓN; LA CONVERSACIÓN también con campaña; el CONTEXTO DEL CLIENTE en los dos casos (con su regla f) en la campaña); el día de pago en minúsculas |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` | §11 (v464): esas palabras también son de forma en el prompt maestro |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v525 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
