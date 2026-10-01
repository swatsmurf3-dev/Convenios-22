# v424 · El prompt del gestor en todos los chips: ángulos distintos, un ejemplo suyo por pieza y cada extensión

Angel pidió (1-oct): «quiero mensajes diferentes, ángulos diferentes, few shots etc, quiero una buena
variación, para que los mensajes no sean iguales, asegúrate que funcionen con cada chip y con su
situación, también con cada extensión».

Lo que había en la v423:

- **Los cinco ángulos decían lo mismo.** Todos eran «ando en la zona + algún abono o un parcial + paso a su domicilio».
  - En la ronda 13, «a su domicilio a recibirlo» salió en 21 de 24 mensajes.
  - «disponibilidad de dar algún abono o un parcial» salió en 17 de 24.
- **Suave y Media daban el mismo prompt.**
- **Solo cubría Visita hoy y No sé si ya pagó, en Normal.** Todo lo demás seguía con el prompt viejo: Corto, Detallado, Alta, Sugerido, oferta, alternativa, notificación, «Saber qué pasó», referencia y «ya pagó». Ese prompt:
  - dice «Controla Mx»;
  - pregunta para cobrar;
  - marcaba como cifra inventada el teléfono de «Teléfonos a incluir».

## Qué cambia para el gestor

**Todos los chips de «Este cliente → Cobrar» y de «Un número libre → Cobrar» salen ahora con el prompt
del gestor**, con su base (su entrada, «Mi nombre es …, gestor de cobranza de Banco Azteca», la cuenta)
y su forma de ofrecer, sin Controla Mx en ningún mensaje.

**Cada día, otro mensaje.** Con el número del cliente y el día, el código escoge:

- **El ángulo**, que es la razón para escribirle hoy:
  - **Visita hoy:** ando en la zona · aunque sea un parcial · le aviso antes de pasar · lo tengo en mi visita · usted me dice la hora · lo busco en su domicilio · lo que tenga a la mano. Además, tres que dependen del caso:
    - «hoy es su día de pago», solo si lo es;
    - «que hoy quede su abono», en Presión Alta;
    - «con que me conteste», al que no contesta.
  - **No sé si ya pagó:** los mismos, en condicional, más «su día de pago fue el …».
- **El ejemplo de ese ángulo.** Son frases suyas o escritas en su forma.
- **El cierre**, entre seis suyos.
- **La forma de la entrada.**

Lo de sus dos últimos mensajes no se repite. Dos clientes del mismo día casi nunca reciben la misma
combinación. Con la ruta semanal, el mismo cliente tampoco cae en el mismo ángulo cada semana.

Así salieron con el modelo real (ronda de prueba 4, sin tocar nada):

> **Visita hoy · Media** — Buenos días, señor Francisco. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta (01-01-09300-1774740) tiene un atraso de $518. Hoy ando recorriendo su zona, si tiene oportunidad de dar algún abono con gusto paso a su domicilio a recibirlo, quedo pendiente de su respuesta, que tenga buen día!

> **Detallado** — Hola, buenos días, señorita Kenia. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta (01-01-09302-1774742) tiene un atraso de $685. Gusto en saludarla nuevamente. Le aviso con tiempo que hoy voy a andar por su zona, si tiene oportunidad de dar un abono puedo pasar a su domicilio por él. Nada más me dice a qué hora le es más fácil y a esa hora paso. Quedo al pendiente de su respuesta, que tenga excelente día!

> **Pago sugerido** — Buenos días, señorita Maria Guadalupe. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo por su cuenta (01-01-09312-1774752). Si tiene oportunidad de dar su abono de $300, nada más me dice a qué hora la encuentro y paso a su domicilio a recibirlo, quedo al pendiente de su respuesta para pasar hoy.

> **No sé si ya pagó** — Hola, buenos días, señorita Kenia. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo por su cuenta (01-01-09302-1774742). Si ya hizo su pago, me manda foto de su comprobante por favor. Le aviso que hoy voy a andar por su zona, si todavía no ha pagado y tiene oportunidad de dar un abono, con gusto paso a su domicilio a recibirlo, quedo al pendiente, que tenga buen día.

> **Saber qué pasó** — Buenos días, señor Francisco. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta (01-01-09300-1774740) tiene un atraso de $518. Prefiero preguntarle a usted qué pasó con sus pagos, si gusta me platica por aquí. Quedo pendiente de su respuesta, que tenga un excelente día!!

> **Recado a una referencia** — Hola, buenos días, Marisol. Mi nombre es Angel Ubaldo, le escribo de Banco Azteca. Quería pedirle de favor que, si tiene modo, le avise al señor Francisco Ramirez que se comunique conmigo a este número, y si no tiene manera, no se preocupe, muchas gracias, que tenga buen día!

### Cada chip de la hoja

| Chip | Ahora |
|---|---|
| Situación «Visita hoy» | La base y una oración desde el ángulo del día, con su cierre |
| Situación «No sé si ya pagó» | La base, «Si ya pagó, me manda su comprobante…» (3 formas), y el ángulo en condicional («si aún no ha pagado…»). Con cifras: «me aparece con un atraso de $X» (no afirma que no pagó) |
| Situación «Saber qué pasó» | La base y una pregunta abierta, directa o indirecta («Prefiero preguntarle a usted qué pasó con sus pagos, si gusta me platica por aquí»). Sin abono, hora ni visita. Sin días |
| Situación «Notificación formal» | Documento: título (3 formas), «C. Nombre», «Presente.», el renglón del adeudo con monto y días, renglones desde ángulos distintos, la petición del día, y la firma **de Angel, sin Controla Mx** («Atentamente, / Angel Ubaldo / Gestor de cobranza de Banco Azteca / Tel. …») |
| Presión «Suave» | Agrega una oración de trato («Gusto en saludarlo nuevamente.», «Es un gusto saludarlo por este medio.») |
| Presión «Media» | Su mensaje: una oración con comas y el cierre pegado |
| Presión «Alta» | Firme, con UNA consecuencia real como frase fija: moratorios, o buró desde 20 días, o ninguna (y el ángulo «que hoy quede su abono»). Sin amenazas. En la notificación, la del nivel de atraso (moratorios, buró, vencimiento anticipado) |
| Extensión «Corto» | Entrada y presentación en una frase, la cuenta y una oración breve con el cierre |
| Extensión «Normal» | La base y una oración desde el ángulo |
| Extensión «Detallado» | La base, trato, ángulo y un segundo punto (no tiene que ser completo · le aviso antes de llegar · usted me dice la hora) |
| Líneas exactas | Ese número de oraciones (en la notificación, de renglones de cuerpo) |
| Incluir cifras apagado | «Le escribo por su cuenta (…).» Sin ninguna cifra |
| Cifra «Requerido» | «Su cuenta (…) tiene un atraso de $X.» Solo el monto del PAX: el saldo del convenio nunca se escribe como atraso |
| Cifra «Sugerido» | La cantidad va en la oración («su abono de $300») y nunca «aunque sea un parcial» (no se cede). El atraso no sale |
| Días de atraso | Sin monto: «Su cuenta (…) tiene N días de atraso.» Ya no falla con 100 días o más |
| Oferta del PAX | Lo autorizado, con las cifras tal cual (también «$2,500» con coma) y sin calcular nada. En la notificación, el plazo de 24 horas (o el que diga la nota) |
| Alternativa «Abono parcial» | El ángulo es de parcial |
| Alternativa «Plan» / «Liquidación» / «Reestructura» | Una oración sin cifras: «también se puede revisar un plan de pagos, eso lo autoriza directamente el banco» · «puedo revisar si le aplica algún descuento» · «puedo pedir que se revisen las condiciones de su crédito». Sin alternativa elegida, el mensaje no ofrece planes ni descuentos |
| ¿Quién es? «Referencia» | Recado sin decir crédito, cuenta, pago ni cobranza. Se presenta «de Banco Azteca». Modos según «Detalles del recado»: favor · no lo trata (solo agradece) · quedó de avisarle · su número ya no funciona |
| Detalles a saber | Aislado, como evidencia. «No contestó» → otra entrada y el ángulo «con que me conteste». «Se molesta» → «disculpe la molestia», sin «lo busco» ni «gusto en saludarlo». **«Ya pagó» → pide solo la foto del comprobante** (antes iba al prompt viejo) |
| Teléfonos a incluir | «Si gusta, también me puede marcar al …», con el cierre aparte. Ya no falla con las cifras apagadas |
| Promesa incumplida | «El martes 23 de septiembre quedamos en un abono de $300.» (sin el monto si las cifras están apagadas) |
| Un número libre | Los mismos chips. Si no hay cuenta, «Le escribo por su crédito.». Su teléfono es el del destinatario: no se escribe |

- **Va en el servidor.** Llega a todos al desplegar Netlify con el merge. El APK nuevo solo sube la versión y lleva `ia-guardrail.js` e `ia-entrada.js` para el respaldo del teléfono, que sigue armando el prompt de siempre.

### Si algo sale mal

- `PROMPT_V3` en `netlify/functions/armar-prompt.mjs` en `false`: todo vuelve al prompt de siempre (`armarCobranza`, sin tocar).
- `AMPLIADO` en `netlify/lib/prompt-gestor.mjs` en `false`: el prompt del gestor vuelve al alcance de la v423.
- `EN_LIBRE` en `false`: el número libre vuelve a su prompt de siempre.

## La revisión (vGestor v2, en `ia-guardrail.js`)

- La base y el cierre tal cual. El cierre vale pegado o aparte, con mayúscula.
- Lo que no puede faltar del ángulo.
- Lo que exige cada chip:
  - la cantidad sugerida;
  - las cifras de la oferta;
  - la alternativa;
  - la pregunta de «Saber qué pasó»;
  - la foto del comprobante.
- Lo que cada forma prohíbe:
  - sugerido o oferta que ceden la cantidad;
  - pedir abono o visita en «Saber qué pasó» o en «ya pagó»;
  - pedirle al recado datos del cliente o insinuarle un asunto;
  - planes o descuentos sin alternativa ni PAX.
- Preguntas solo en «Saber qué pasó» y en el recado.
- Puntuación rota («completo., quedo…»).
- **Copiar una oración de sus mensajes anteriores.** Antes se le enseñaban al modelo y los copiaba: la serie de «Saber qué pasó» empezaba igual cinco días seguidos. Ahora solo los ve la revisión.
- La firma de la notificación es la suya (`vFirma` acepta `opciones.gestor.firma`), y el documento tiene su propia lista (`NO_DECIR_DOC_IA`):
  - lenguaje de autoridad o juicio;
  - contar el atraso en periodos;
  - «el sistema»;
  - tercera persona («un servidor»).
- Lo que salió en las pruebas reales y ahora se caza:
  - «Ahorita» y los diminutivos. «Ahorita» ahora sí se nombra en el prompt: el modelo lo escribía solo.
  - «para que no se le junte».
  - «retirarlo», «cubierto».
  - giros de escrito («si cuenta con», «existe la posibilidad», «incluso», «bien recibido»).
  - «abono parcial» (él dice «algún abono o un parcial»).
  - «usted decide».
  - «por su rumbo».
  - «Andoy» y «Andando», ahora con la corrección concreta («escribe «Hoy ando por su zona»»).
- Regex que no casaban: «que me dé» y «Andaré» (`\b` después de «é»), «Podemos» con mayúscula, «a mi cargo» tomado como «cargos».
- **`cifrasAutorizadasIA`: «$2,500» cuenta entero.** Antes se partía en «2» y «500», y una oferta del PAX de mil pesos o más salía como cifra inventada, también con el prompt de siempre.

## Cómo se comprobó

- **`herramientas/prompt-gestor-prueba.mjs` (en el CI), 168 comprobaciones sin red**, en verde:
  - cuándo aplica y con qué forma cada chip, también por el handler y el número libre;
  - la base de las cinco formas;
  - la variedad: 30 días por situación con la memoria; nunca el ángulo de sus dos últimos; todos los ángulos visitados; 40 clientes el mismo día repartidos; Suave ≠ Media ≠ Alta y Corto ≠ Normal ≠ Detallado;
  - el tipo de cliente y el modo del recado;
  - la revisión, con fallos plantados en cada forma;
  - el modo final con Gemini simulado: segunda y tercera vuelta, teléfono y días sin cifras, número libre, notificación;
  - **2,260 mensajes de un modelo obediente** (5 situaciones × 24 chips × 10 días × 2 ejemplos) que pasan la revisión completa.
- **Con el modelo real, de punta a punta** (`herramientas/gestor-real.mjs`, nueva, fuera del CI). Usa el handler de producción en modo final y Gemini por el proxy de producción. Son 95 mensajes por ronda en todos los chips, más tres series de cinco días seguidos al mismo cliente.

  | Ronda | Limpios | Corregidos | Marcados | Mediana | Máximo |
  |---|---|---|---|---|---|
  | 1 | 60 | 31 | 4 | 1.0 s | 3.1 s |
  | 3 | 72 | 21 | 2 | 1.0 s | 3.1 s |
  | 4 | **87** | **8** | **0** | 0.9 s | 2.6 s |

- **Variedad, medida en los mensajes de cobro de la ronda 4 (61):**
  - «a su domicilio a recibirlo» sale en 17 (en la ronda 13 de la v423: 21 de 24);
  - «algún abono o un parcial» en 10;
  - los pares que comparten 8 palabras seguidas bajaron de 58 % a 26 %.
  - Cada serie cambia de ángulo los cinco días.
- **Revisión adversarial.** Cuatro jueces independientes leyeron los 95 mensajes de la ronda 3: voz de Angel, ley, variedad y fidelidad a cada chip. Una síntesis verificó cada hallazgo contra el texto. Lo que se corrigió con eso:
  - la frase «le cuesta pagar» metía «un parcial» en la oferta y en «Saber qué pasó»;
  - el recado decía «a el señor» e invertía quién quedó de avisar;
  - la notificación hablaba de «el sistema» y repetía el mismo renglón;
  - con 7 ángulos y la ruta semanal, el mismo cliente se quedaba en 3 ángulos;
  - «María» salía sin trato y en masculino («lo busco» a una mujer);
  - el prompt le enseñaba «y él decide».
- **Herramientas del CI, todas en verde.** `neg-libre-servidor` ahora corre con el interruptor apagado, como `armar-final` y `memoria-escrita`, porque compara contra el prompt del teléfono.
- **Fallos que ya había, iguales:** `matriz-prompts`, `variedad-real`, `frases-dictadas`, `final-en-el-telefono` (30).
- `node --check` en todo el JS tocado y los módulos cargados de verdad.

## Para decidir con Angel

- **Las frases nuevas no las ha votado.** Las suyas y las aprobadas se marcan en el código: ronda 11, 12, 9, 8 y 3. Las demás son de su misma forma: la mayoría de los ángulos de aviso, hora, busco, día de pago y «que hoy quede», más «Saber qué pasó», la notificación y el recado. Conviene una ronda 14 de «¿Cuál mandarías?» con estos mensajes.
- **El plazo de la oferta en la notificación:** 24 horas si la nota no dice otro. Es la regla que dio en agosto. Confirmar que toda autorización del PAX dura eso.
- **«Me aparece con un atraso de $X» en «No sé si ya pagó» con cifras.** Él aprobó «tiene un atraso» en la ronda 9, pero la regla de esa situación es no afirmar que no pagó.
- **«María» como primer nombre ahora es «señorita».** Antes no llevaba trato, por «José María».
- **Sigue pendiente con el supervisor** (PLAN-MENSAJES.md): «paso a recibirle su abono» frente a la disposición cuarta, fracción VII g).

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Reescrito: cinco formas, ángulos y ejemplos por situación, extensión, presión y chip; selección por cliente y día con mezcla de hash, paso por cliente y corrimiento semanal; cierres; anteriores a la revisión; interruptores `AMPLIADO` y `EN_LIBRE` |
| `netlify/functions/armar-prompt.mjs` | El número libre pasa primero por el prompt del gestor; la revisión de `ficha` y `libre` recibe `opciones.gestor`, autoriza las cifras de la base y deja el largo a vGestor |
| `www/ia-guardrail.js` | vGestor v2, `vGestorLargo`, `NO_DECIR_DOC_IA`, `frasesCompartidasIA`, firma del documento, `vMontoUsado` con la cifra real, `vCierre` con «me marque / se comunique», `cifrasAutorizadasIA` con coma de miles, entradas y regex de `NO_DECIR_GESTOR_IA` |
| `www/ia-entrada.js` | El número libre manda `memoria.sinRespuesta` (solo si hay mensajes sin respuesta) |
| `herramientas/prompt-gestor-prueba.mjs` | Ampliada (168 comprobaciones, la matriz obediente) |
| `herramientas/gestor-real.mjs` | Nueva: todos los chips con el modelo real |
| `herramientas/neg-libre-servidor.mjs` | Corre con `CONVAU_PROMPT_V3=apagado` |
| `herramientas/comparar-prompts.mjs` | El cierre se compara sin importar la mayúscula |
| `PLAN-MENSAJES.md` · `MAPA-DE-LA-APP.md` | La v424 y el alcance nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v424 |
