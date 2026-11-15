# v525 · Una palabra ya no manda el banco; la conversación vieja se dice vieja

Dos cosas que salieron al probar la v524 en producción (15-nov).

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

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs` (140 comprobaciones; 3 nuevas): una palabra de la revisión general sale de la
  IA con su aviso; con algo de fondo además, sigue sin pasar; la conversación de hace más de una semana se dice
  vieja. Las nuevas fallan con el código de la v524 (prueba negativa) y pasan con el de ahora.
- `openai.mjs` (30) y los 39 validadores node en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | `repararMaestroIA`: frases ajenas, muletillas y fórmulas como forma; `suRespuesta` dice si la conversación es vieja; la regla en LA CONVERSACIÓN |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` | §11 (v464): esas palabras también son de forma en el prompt maestro |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v525 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
