# v423 · El mensaje de cobranza de la ficha sale con el prompt del gestor

Después de 13 rondas a ciegas (`PLAN-MENSAJES.md`), Angel escribió su propio
mensaje en la ronda 11, aprobó las versiones con otras palabras de la 12 y
pidió «el prompt bien estructurado, few shots, ángulos, para que siempre sean
diferentes». Esta versión lo lleva a producción, detrás de un interruptor y
con el prompt de siempre completo debajo.

## Qué cambia para el gestor

En la ficha del cliente, con la situación **«Visita hoy»** o **«No sé si ya
pagó»**, el mensaje ahora sale así:

> Hola, buenos días, señor Francisco. Mi nombre es Angel Ubaldo, gestor de
> cobranza de Banco Azteca. Su cuenta (01-01-09300-1774740) tiene un atraso de
> $518. Hoy ando trabajando por su zona, si le es posible dar algún abono,
> aunque sea un parcial, con gusto paso a su domicilio a recibirlo, quedo al
> pendiente de su respuesta, que tenga excelente día!

- **La base es la suya y va igual siempre:**
  - su entrada, con el primer nombre y sin «¿cómo está?»;
  - «Mi nombre es …, gestor de cobranza de Banco Azteca», sin Controla Mx (decisión suya);
  - el número de cuenta con el atraso;
  - en seguimiento, «Si ya pagó, me manda su comprobante por favor.».
- **Lo demás cambia cada día**, con cinco ángulos escritos en su voz:
  - ando en la zona;
  - aunque sea un parcial;
  - le aviso antes de pasar;
  - gusto en saludarlo;
  - lo tengo en mi visita de hoy.
- **El cierre también rota entre tres de los suyos.** El mismo cliente recibe otro ángulo cada día y nunca el de sus dos últimos mensajes. La misma combinación vuelve hasta los 15 días.
- **No pregunta para cobrar:** ofrece pasar a su domicilio y el cliente decide.
- **Cambia según el cliente:**
  - al que **no contesta** (dos mensajes seguidos sin respuesta): «…le escribo otra vez por su crédito de Banco Azteca»;
  - al que **le molesta** (si en «detalles» dice que se molesta o no le gusta que le escriban): «…disculpe la molestia»;
  - al que **le cuesta pagar** (calidad «batallozo»): que un parcial también está bien.
- **El monto** es el que se captura del PAX, con la casilla encendida.
  - Sin monto capturado, no escribe el saldo del convenio como si fuera atraso: dice «Le escribo por su cuenta (…).».
- **Sigue con el prompt de siempre** en:
  - la notificación formal y las escenas de domicilio;
  - el recado a una referencia;
  - una «Alternativa a ofrecer» elegida;
  - la oferta del PAX, el pago sugerido y las líneas exactas;
  - la negociación, el número libre, lo legal y el Centro de envío.
- **Va en el servidor:** llega a todos al desplegar Netlify con el merge. El APK nuevo solo sube la versión.

### Detalles que conviene saber

- **En estos mensajes, los chips «Presión» y «Extensión» de la hoja no cambian nada.** Tampoco el de «Objetivo», que ya no se ve. El mensaje tiene siempre el largo y el tono de los que aprobó.
  - Si se elige una «Alternativa a ofrecer», un pago sugerido, una oferta del PAX o líneas exactas, se respeta y va el prompt de siempre.
- **El trato lo decide la misma regla de siempre** (`tratoIA`): «señor»/«señorita». Cuando no está segura, saluda solo con el nombre; por ejemplo «María», que también es de hombre en «José María».
- **En «No sé si ya pagó» el monto va apagado por omisión**, como antes. El mensaje dice «Le escribo por su cuenta (…).» y pide el comprobante.
- **La memoria guarda el ángulo** de cada mensaje (palancas `gestor:<ángulo>`). Así los dos siguientes a ese cliente usan otros.

### Si algo sale mal

`PROMPT_V3` en `netlify/functions/armar-prompt.mjs`: cambiar el `true` por
`false` y desplegar. Todo vuelve a salir por `armarCobranza`, que no se tocó.

## La revisión

- **Nueva revisión del prompt del gestor** (`vGestor` en `ia-guardrail.js`, crítica, dispara la segunda vuelta con el motivo). Comprueba:
  - que la base y el cierre salgan tal cual;
  - que esté lo que no puede faltar del ángulo;
  - que no pregunte para cobrar;
  - que no diga nada de la lista `NO_DECIR_GESTOR_IA`: lo que Angel fue tachando en las rondas (intereses, «ayudarle», «que me dé», «sector», «realizar», «la vuelta», «don Francisco», «deseo que…», «me comunico»…).
  - Solo corre cuando el servidor usa este prompt; el teléfono no la ve.
- **Una vuelta más para este prompt:** si la segunda también falla, hay una tercera con lo que falló la segunda.
  - Solo si cabe en el reloj de 8.5 s. Si no cabe, se salta sin aplazar nada y se entrega el mejor de los intentos.
  - El teléfono y los demás mensajes siguen con una sola corrección.
- **El prompt ya no nombra las rarezas que caza la revisión** («andoy», «Andando», «don», diminutivos…). Nombrarlas se las enseñaba al modelo: en la prueba de punta a punta escribió «Andoy recorriendo su zona». La revisión las sigue cazando.
- **Se quitó «ando recorriendo la zona» de las frases prohibidas.** No salió de sus quejas sino de una lectura mía de la ronda 1, y él mismo escribe «me encuentro recorriendo la zona».
- **«Quedo pendiente de su respuesta» ya cuenta como cierre que pide respuesta.** El aviso «La última línea no pide nada concreto» salía en 16 de 24 mensajes de su estilo.

## Cómo se comprobó

- **`herramientas/prompt-gestor-prueba.mjs` (nueva, en el CI), 68 comprobaciones sin red:**
  - cuándo aplica y cuándo no, también por el handler;
  - la base por tipo, el nombre, el trato, el monto y el número;
  - la variedad: 30 días sin repetir ángulo seguido, 15 combinaciones distintas, los ángulos de la memoria evitados y 40 clientes repartidos;
  - el tipo de cliente;
  - `vGestor` con 8 fallos plantados que tiene que cazar, más un mensaje como los aprobados que pasa limpio;
  - el modo final con Gemini simulado: la primera vuelta pregunta, la segunda lleva el motivo y el texto final pasa;
  - la tercera vuelta (primera y segunda mal, tercera bien); sin `opciones.gestor`, una sola corrección.
- **De punta a punta con el modelo real:** el handler en modo final, con las llamadas a Gemini por el proxy de producción, arma, genera, revisa y corrige.
  - Primera prueba, 18 mensajes: 14 limpios, 2 corregidos y 2 que seguían marcados.
  - Con la tercera vuelta y el prompt sin rarezas, 24 mensajes de otros días: 18 limpios, 6 corregidos y 0 marcados.
- **Con el modelo real** (`comparar-prompts.mjs --gestor`, 24 mensajes, el mismo código de producción):
  - ~1 s de mediana y 3 s el más lento;
  - 4 necesitaron segunda vuelta;
  - uno siguió marcado («Andando por su zona…»): en producción queda señalado en el diagnóstico y se vuelve a generar.
- **`armar-final`, `memoria-escrita` y `final-en-el-telefono` comparan el servidor contra el teléfono.** Ahora corren con el interruptor apagado (`CONVAU_PROMPT_V3=apagado`), porque el teléfono arma el prompt de siempre. En verde, y `final-en-el-telefono` en sus 30 de siempre.
- **`lexico-gestor`** ya no exige que se cace «ando recorriendo la zona».
- **Las 24 herramientas del CI de JS, en verde.** De otras 24 herramientas de mensajes, comparadas contra el código anterior, 22 quedan igual. `invariantes` mejora de 1 fallo a 0. `reloj-armar-prompt` queda en verde, porque el mensaje de usuario del prompt nuevo pasa de 20 letras.
- **Fallos que ya había:** `frases-dictadas`, `matriz-prompts`, `variedad-real`, `final-en-el-telefono` (30).
- **`node --check`** en todo el JS y los módulos cargados de verdad.
- **`compilar-local.py`** en verde (4.3 min), con el paso nuevo del CI y todas las JUnit.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Nuevo: el prompt (secciones, 5 ángulos con ejemplos, cierres), la rotación, cuándo aplica y con qué datos (`casoGestorIA`, `armarGestorIA`) |
| `netlify/functions/armar-prompt.mjs` | `PROMPT_V3` y el prompt del gestor antes del armador de siempre; la revisión final recibe `opciones.gestor`; la vuelta `extra` solo si cabe en el reloj |
| `www/ia-guardrail.js` | `NO_DECIR_GESTOR_IA` y `vGestor`; la tercera vuelta con `opciones.gestor`; fuera «ando recorriendo la zona»; «quedo pendiente» en el cierre |
| `www/ia-entrada.js` | `sinRespuestaDesdeIA` y `memoria.sinRespuesta` (solo si hay mensajes sin respuesta) |
| `netlify.toml` | `netlify/lib/prompt-gestor.mjs` en `included_files` |
| `herramientas/prompt-gestor-prueba.mjs` | Nueva |
| `herramientas/prompt-gestor.mjs` | Reexporta el de producción para las rondas |
| `herramientas/armar-final.mjs` · `memoria-escrita.mjs` · `final-en-el-telefono.mjs` | Corren con el interruptor apagado |
| `herramientas/lexico-gestor.mjs` | Sin «ando recorriendo la zona» |
| `.github/workflows/build-apk.yml` | Paso «Validar el prompt del gestor» |
| `PLAN-MENSAJES.md` · `MAPA-DE-LA-APP.md` | El paso a producción y el módulo nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v423 |
