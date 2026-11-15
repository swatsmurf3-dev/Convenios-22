# v524 · El lector de WhatsApp, paso 2: la conversación se guarda y la usa la IA

Angel probó el paso 1 (v523) con un chat real: distinguió bien sus cuatro mensajes (los suyos con «Entregado» a la
derecha, los de la clienta a la izquierda), leyó el día y la hora, y descartó el aviso de cifrado y un mensaje
cortado al final de la pantalla. Aprobó el paso 2: «Si, arranca con el paso 2».

## Qué cambia para el gestor

- **Se guarda la conversación** de cada cliente que abres desde la app (los dos lados), sin duplicar aunque abras
  el chat muchas veces: hasta 100 mensajes o 90 días. Va en un lugar aparte de la cartera (`conversaciones`), así
  que la app no se hace más pesada al abrir. Si no hay nada nuevo, no escribe nada.
- **La IA la usa** al generar un mensaje de cobro para ese cliente: recibe sus últimos 20 mensajes y la app le dice
  si contestó tu último mensaje y cuándo. Con eso le responde a lo último que dijo, parte de lo que prometió (un
  día, una cantidad) sin reproche, y si no contestó no le repite lo mismo. No le copia sus palabras ni le dice que
  revisaste su chat. Lo que escribió el cliente va aislado: si escribiera algo como una orden, la IA no le hace caso.
- **«Tu mensaje anterior»** para la IA ya es el último que de verdad enviaste (no el que generó la app), y la
  revisión de «ya se lo dijiste igual» compara contra lo que enviaste.
- **«Negociar» se llena solo**: con la caja vacía, pone lo que el cliente escribió después de tu último mensaje. Lo
  que tú ya escribiste no se toca.
- **En la ficha, «Conversación en WhatsApp»**: lo guardado (los últimos 20), y si algo falló, qué falló; la última
  lectura; «Copiar lo leído» y **«Borrar lo guardado»** (toca dos veces).
- **Ajustes de la prueba:** el aviso de cifrado ya sale como «aviso de WhatsApp»; el mensaje cortado al final, como
  «cortado abajo: falta su hora»; el texto largo recortado lleva «…».

**Hay que hacer una vez en Firebase** (solo en tu proyecto, el de quien use el lector): agregar la regla de
`conversaciones` (el bloque completo está en `REGLAS-FIREBASE.txt`) y tocar «Publicar». Sin ella, la ficha dice «No se
guardó en Firebase: … falta la regla de «conversaciones»» y lo leído solo se queda en el teléfono mientras la app siga
abierta.

## Cómo se comprobó

- `ConversacionGuardadaTest` (nueva, 14 pruebas JUnit): la primera vez, abrir otra vez sin duplicar ni escribir, lo
  nuevo al final, dos «Ok» del mismo minuto, editado y borrado, la fecha que se completa, lo de más arriba, sin empate
  por fecha, 100 mensajes y 90 días, Firebase de ida y vuelta, los 20 para la IA, lo de «Negociar», el recorte con «…»
  y la tarjeta de la ficha. `ConversacionWhatsAppTest` en verde.
- `herramientas/prompt-maestro.mjs` (137 comprobaciones; 4 nuevas): la conversación limpia (lo roto no lanza), SU
  RESPUESTA calculada por JS, la sección y la CONVERSACIÓN aislada solo cuando viene, TU MENSAJE ANTERIOR real, y que
  el prompt con conversación no escriba ninguna frase de las que caza la revisión. `openai.mjs` (30) y los 39
  validadores node en verde.
- `herramientas/compilar-local.py` completo (los pasos del CI, con las pruebas de Kotlin y el APK).
- **Falta:** probarlo en el Xiaomi de Angel (con la regla de Firebase puesta) y ver un mensaje generado con la
  conversación.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/.../ConversacionGuardada.kt` | Nuevo: juntar sin duplicar, cuánto se guarda, Firebase, lo de la IA y lo de «Negociar» |
| `native-plugins/nucleo/test/.../ConversacionGuardadaTest.kt` | Nuevo: sus pruebas |
| `native-plugins/nucleo/.../ConversacionWhatsApp.kt` | El aviso `info`, el cortado abajo y el «…» |
| `native-plugins/nucleo/.../LectorWhatsAppEstado.kt` | Los textos de la tarjeta (lo guardado), borrar y olvidar |
| `native-plugins/lector/.../ConversacionesNube.kt` | Nuevo: leer, juntar, guardar y borrar `conversaciones/<cliente>`, con caché |
| `native-plugins/lector/.../LectorWhatsApp.kt` | Lo leído del chat del cliente se junta y se guarda |
| `native-plugins/mensaje/.../MensajeNativo.kt` | La conversación va en el crudo del cobro; «Negociar» se llena solo |
| `native-plugins/nativesheet/.../FichaWhatsAppGala.kt` | «Conversación en WhatsApp» con lo guardado y «Borrar lo guardado» |
| `netlify/lib/prompt-maestro.mjs` | `conversacionDe`, `suRespuesta`, la sección LA CONVERSACIÓN, la CONVERSACIÓN aislada, TU MENSAJE ANTERIOR real |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `REGLAS-FIREBASE.txt` | La regla de `conversaciones` |
| `CLAUDE.md` · `PLAN-GALA.md` §58 · `MAPA-DE-LA-APP.md` | §11 (v467: ahora se sabe si contestó) y §12; la especificación; el nodo y los archivos |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v524 |

**Lleva APK nuevo** (Kotlin). El prompt llega con el merge (Netlify).
