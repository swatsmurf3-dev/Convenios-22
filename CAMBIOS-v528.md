# v528 · Negociador, no aviso: sin estructura fija y con la salida de una parte hoy

Angel (15-nov), con el diagnóstico de un mensaje real (60 días, sin contestar hace 26): «que GPT-6 funcione como un
negociador de cobranza experimentado, no como un generador de avisos de pago». Decidió:
- «Quitar todo lo fijo»: el saludo, la presentación, cuántos emojis, el rango de palabras y la razón rotada.
- «Podemos manejar el abonar parcialmente y concretar el resto en los días posteriores».
- «Probar low y decidir».

## Qué cambia para el gestor

- **Sin campaña, el mensaje negocia.** Antes de escribir, el modelo decide tres cosas:
  - **En qué punto está la relación.** Si el cliente te contestó hace poco, sigue lo que dijo. Si no contesta desde
    hace más de una semana, lo primero es que vuelva a contestar: retoma el contacto sin reproche. Si es el primer
    mensaje, que te ubique.
  - **Con qué argumento lo mueve a pagar.** Tiene que ser una razón que el cliente aceptaría; si no la hay, va una
    propuesta directa.
  - **Cómo se lo propone.** Las tres decisiones salen en la línea ESTRATEGIA del diagnóstico.
- **Pide el completo y puede ofrecer la salida autorizada:** una parte hoy y el resto en un día de los siguientes, con
  la cantidad y el día que diga el cliente. La IA no los pone.
- **Ya no sale igual en todos:**
  - No hay saludo ni presentación de plantilla.
  - Ya no rota «le doy seguimiento a su cuenta» ni «estuve revisando su cuenta».
  - Ya no hay número de emojis ni rango de palabras.
  - Sin campaña, ninguna línea fija con su emoji (antes iban siempre 📌 la razón y 💰 la pregunta).
- **La revisión** ya no cuenta emojis ni palabras y ya no marca la salida parcial. Corrige estos errores del mensaje de
  Andrea:
  - «le impida recibir el abono» (es el cliente quien paga y tú quien lo recibe);
  - «¿a qué hora le recibe?»;
  - decirle lo que no le pides («sin agregar el pago semanal»);
  - frases que suenan a instrucción interna («cómo proceder», «atender el pendiente»).

  Son de forma: se corrigen sin mandar el banco.

## low o none (la prueba)

Con el mismo prompt nuevo, el mismo lote de 8 clientes inventados. Tres tienen conversación: uno contestó hace 2 días,
otro lleva 26 días sin contestar y otro 9 días.

| | Tiempo | Lo que se vio |
|---|---|---|
| none (hoy) | 2.1 a 6.5 s | Lee el contexto: retoma el contacto, usa «le pagan los viernes» y ofrece la salida parcial |
| low | 4.4 a 9.2 s | Casi lo mismo; la línea ESTRATEGIA un poco más razonada |

**Decisión: seguir con none** (Angel: «Sí»). «low» tarda entre 2 y 3 s más y no cambia el mensaje lo suficiente para
eso, ni para pedir un APK que espere más. Las funciones `prueba-armar` y `prueba-none` se retiraron en este mismo
merge: al desplegar con `--force`, Firebase las borra.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs` (142 comprobaciones):
  - sin H ni M en el plan;
  - sin rango de palabras ni razón de JS;
  - CÓMO SE VE sin campaña;
  - la salida parcial pasa;
  - las cuatro frases nuevas se marcan (prueba negativa).
- Los 40 validadores node pasan.
- Lotes reales con OpenAI en Firebase contra `prueba-none` y `prueba-armar`, desplegadas solas (la del teléfono no se
  tocó).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | CÓMO NEGOCIAS (relación, argumento, propuesta, salida autorizada); sin H ni M; sin palabras; sin razón rotada; CÓMO SE VE sin campaña; ESTRATEGIA más completa; recuperar el contacto en LA CONVERSACIÓN |
| `www/ia-guardrail.js` | Sin contar emojis ni palabras; sin marcar la salida parcial; la línea del monto con emoji solo con campaña; cuatro marcas nuevas |
| `netlify/functions/armar-prompt.mjs` | `CONVAU_RELOJ_MS` (de 5 a 25 s; sin ella, 8,5 s) |
| `firebase/funciones/index.js` | `prueba-armar` (low, 14 s) y `prueba-none` para comparar; retiradas al decidir |
| `.github/workflows/deploy-firebase.yml` | «solo» al correrlo a mano: despliega una función sin tocar las del teléfono |
| `herramientas/armar-firebase.mjs` | Pasa `CONVAU_RELOJ_MS` y las de prueba |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | §11 (v528) y el mapa |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v528 |

No necesita APK nuevo: el prompt y la revisión corren en el servidor y llegan con el merge (Firebase se despliega solo).
