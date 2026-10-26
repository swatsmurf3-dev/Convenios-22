# v493 · El seguimiento de otro día

Angel (24-oct): «Los mensajes ya llegan a un punto en el que le mandé 3 veces a un mismo cliente, ¿tienes
alguna idea de hacer mi generador más inteligente?». La idea que aprobó («Si»): del segundo mensaje en
adelante, un seguimiento que retoma lo que ya le mandó, no otro primer mensaje.

(Se hizo como la v489, en el PR #68. Mientras, `main` usó la v489 a la v492 para «Mandar a la PAX», así que
pasó a ser la v493. Lo de la PAX no toca los mensajes.)

## Qué cambia para el gestor

- **El 1.º sigue igual.**
- **El 2.º y los siguientes** (otro día, por el mismo crédito, sin que haya pagado ni contestado después)
  son su seguimiento:
  - se presenta, porque es otro día (la entrada del primer mensaje: «Hola, señor Francisco, buenos días.
    Le habla Angel Ubaldo, gestor de cobranza de Banco Azteca.»);
  - retoma su mensaje con su día. La forma la escoge JS entre las suyas, sin repetir la de sus dos
    últimos mensajes: «Le escribí el lunes…», «Le vuelvo a escribir por lo que le comenté el jueves…»,
    «Quería darle continuidad al mensaje que le mandé ayer…», «¿Pudo revisar lo que le comenté el
    lunes?», «Como le comenté el lunes…», «Retomo el mensaje que le mandé el lunes…»;
  - no le repite la cuenta ni le vuelve a explicar;
  - pide su pago con su monto;
  - si ese día es su día de pago, también lo dice.
- **Tu estructura se queda** (v483): su comprobante si ya pagó, su pago con su monto si no, la oferta de pasar
  y tu despedida. Los chips mandan igual: Suave, Media, Alta, «No sé si ya pagó», la nota, el sugerido, lo
  autorizado y Corto o Detallado.
- **Nunca dice que no te contestó** (v467): solo que le escribiste.
- **Vuelve a un primer mensaje** si pasa cualquiera de estas cosas:
  - pagó algo después (el último abono del banco con su importe, o un cobro registrado);
  - te contestó y lo pegaste en Negociar;
  - a ese teléfono le llegó otra cuenta u otro mensaje que no es de este crédito;
  - pasaron más de 14 días.
- **Con la campaña, primer mensaje:** va en su propio mensaje (v481).
- **Si la IA no contesta**, el banco de respaldo escribe lo mismo con tus seguimientos.
- Es del servidor: llega cuando Netlify publique `main`. El APK nuevo solo trae la versión.

Así salieron con el modelo real los cuatro mensajes a Francisco (Visita hoy · Media; la memoria como la
escribe el teléfono):

- **Lunes 5 (1.º):** «Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le
  doy seguimiento a la cuenta *#01-01-09300-1774740*, en la que todavía me aparece un atraso de *$1,250*. Como
  hoy es su día de pago, dígame si ya realizó su depósito y envíeme el comprobante, o si hoy puede quedar al
  corriente con su pago de *$1,250*. Si tiene la disponibilidad de dar algún abono, puedo pasar a su domicilio a
  recibirlo. ¡Que tenga buen día!»
- **Jueves 8 (2.º):** «Hola, señor Francisco, buenos días. Le habla Angel Ubaldo, gestor de cobranza de Banco
  Azteca. Le escribí el lunes para darle seguimiento a su cuenta y hoy vuelvo a comunicarme para ver si ya pudo
  realizar su pago. Si ya lo hizo, envíeme el comprobante; si todavía no, dígame si hoy puede cubrir su pago de
  *$1,250*. Dependiendo de lo que me confirme, puedo organizarme para pasar a su domicilio y recibir algún
  abono. Que tenga un excelente día.»
- **Domingo 11 (3.º):** «Hola, ¿qué tal? Buenos días, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de
  Banco Azteca. Le vuelvo a escribir por lo que le comenté el jueves para darle seguimiento a su cuenta. Si ya
  realizó su pago, por favor mándeme el comprobante; si todavía no, dígame si hoy puede cubrir los *$1,250*. Si
  requiere o está en su disponibilidad dar algún abono, puedo pasar a su domicilio si lo necesita. ¡Que tenga
  buen día!»
- **Lunes 12 (4.º, su día de pago):** «Buenos días, señor Francisco. Le escribe Angel Ubaldo, gestor de cobranza
  de Banco Azteca. Quería darle continuidad al mensaje que le mandé ayer y comentarle que hoy es su día de pago.
  En este momento me aparece pendiente su pago de *$1,250*. Si ya lo realizó, mandeme el comprobante para
  revisarlo; si todavía no, dígame si hoy puede cubrirlo. Si tiene oportunidad de dar un abono, puedo pasar a su
  domicilio por él. Que tenga un excelente día.»

## Por qué pasaba

Hasta la v492 el seguimiento solo existía el mismo día, 20 minutos después del primero. Cada día que le
escribía a un cliente salía un primer mensaje desde cero: la presentación, la cuenta, el atraso, la
explicación, «si ya pagó / si no», la oferta y la despedida, con otras palabras. Lo que ya le había mandado sí
se guardaba (cada mensaje enviado, 30 días), pero solo servía para que no copiara frases ni repitiera la
oferta. En la prueba del 20 de octubre, con el modelo real y el código que sigue en producción, a Francisco:

- lunes: «Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le doy seguimiento a la cuenta
  *#01-01-09300-1774740*, que todavía me aparece con un atraso de *$1,250*…»;
- jueves: «Le habla Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo para darle seguimiento a la
  cuenta *#01-01-09300-1774740*, en la que todavía me aparece un atraso de *$1,250*…».

## Cómo lo decide JS (`decidirTipoV493`, banco-angel.mjs)

1. **Si hoy ya hay un mensaje con esta cuenta, manda la regla del mismo día** (sin cambios): su seguimiento a
   los 20 minutos; antes, primer mensaje.
2. **Si no, arma el hilo.** Son los mensajes que le mandaste a ese teléfono desde que contestó por última vez,
   con estos límites:
   - solo los de los últimos 14 días;
   - solo los de después del día de su último pago (`diaDelUltimoPagoV493`);
   - sin los de hace menos de 20 minutos, que quizá no se mandaron.
3. **Del hilo cuenta el tramo final de este crédito:**
   - los mensajes que traen su cuenta;
   - sus seguimientos del banco (los reconoce su huella);
   - los seguimientos del modelo (los reconocen los sellos de sus generaciones).

   Otra cuenta u otro mensaje en medio lo corta. Si en el tramo no hay ninguno con su cuenta, primer mensaje.
4. **Si el último del tramo es de hoy**, es el seguimiento del mismo día, con sus minutos. **Si es de otro
   día**, es el seguimiento de otro día, con sus días:
   - ayer: «ayer»;
   - de 2 a 6 días: «el jueves»;
   - de 7 en adelante: «el lunes 5»;
   - tres días o más en el tramo: «estos días».

## Lo que cambia por dentro

- **Sus ejemplos** (ejemplos-angel.mjs):
  - Son sus seguimientos, y «hace un momento / hace rato» pasa a ser el día del anterior (s01, s03, s16).
  - Quedan fuera los que solo sirven el mismo día (s09 «la comunicación de hoy», s11 «ya casi termino el día»
    y s30 «antes de terminar el día») y los que dan por hecho que no contestó (s25 y s28). Quedan 25 de 30.
  - La entrada es la del primer mensaje.
- **El prompt** (`promptAngel`):
  - Lleva «Ya le escribiste el lunes por su pago…» con la forma de retomarlo que escogió JS, y sin la línea de
    la cuenta.
  - Lleva «Lo que pides lleva su monto, en negritas: *$1,250*.» y «## Lo que le escribiste el lunes» (con «ni
    le vuelvas a dar su cuenta y su atraso»).
  - Las negritas van solo en el monto.
  - El largo es el del seguimiento más 10 palabras (la presentación). Media Normal queda en 67–97, contra 72–107
    del primer mensaje.
- **La revisión** (de forma, se arregla con otra vuelta):
  - exige la presentación, su monto y que retome su mensaje (`RETOMA_V493_SRC`);
  - marca su cuenta otra vez.
- **La revisión** (de fondo, no se entrega marcado si hay banco):
  - que no contestó (`NO_CONTESTO_V493_SRC`);
  - «hace un momento», «hoy le escribí» (`HACE_RATO_V493_SRC`).
- **El banco de respaldo** (`seguimientoDeOtroDiaV493`):
  - es su seguimiento con tu presentación y su nombre después del saludo, el día del anterior y su monto en lo
    que pide («…cubrir su pago de *$1,250*»);
  - su huella no cambia, así que el mensaje que sigue lo reconoce;
  - solo cuando es el respaldo de los ejemplos (`hilo`): con el banco primero (sin los ejemplos), como en la
    v492.
- **El diagnóstico** dice «(seguimiento de otro día: el lunes)».

## Límites y lo que no trae

- **El Centro de envío no guarda el texto**, así que lo que mandas desde ahí no cuenta en el hilo. Esos clientes
  siguen como hoy.
- **Si te contestó por WhatsApp y no lo pegaste, la app no lo sabe.** Escríbelo en «Detalles a saber», como hoy.
- **Lo que sabes de él («siempre cumple»)** no se repite en el seguimiento, como en el del mismo día.
- **«No sé si ya pagó» con Alta y la nota «no quiere que pases»** sigue como antes (`CAMBIOS-v477.md`).
- **El banco de respaldo todavía trae su «¿Cómo está?»** en s03 y p11 (viene de antes: la v481 solo lo quitó de
  lo que escribe la IA). s03 también sirve en el seguimiento de otro día. Queda para otra versión.

## Cómo se comprobó

- **Con el modelo real: 30 mensajes, 45 llamadas.** Tres rondas de los mismos 10 casos:
  - Francisco el lunes 5, el jueves 8, el domingo 11 y el lunes 12, con la memoria de un mensaje para otro;
  - el jueves con Suave, Alta, «No sé si ya pagó», la nota «el viernes paso por su casa», lo autorizado y
    Corto.

  Lo que salió en cada ronda:
  - **1.ª (20 llamadas):** los nueve seguimientos retomaban su mensaje con su día. Cuatro repetían su cuenta y
    «todavía me aparece un atraso de…», copiados de «Lo que le escribiste» → r2.
  - **2.ª (12 llamadas):** ninguno repitió la cuenta, pero los nueve empezaban «Retomo el mensaje que le mandé
    el lunes», la frase entre comillas del prompt → r3.
  - **3.ª (13 llamadas):** los de arriba. Ninguno repite la cuenta, la forma de retomar cambia de un mensaje
    al siguiente, todos piden su pago con su monto, ninguno dice que no contestó y ninguno al banco.
- **`herramientas/seguimiento-v493.mjs` (nueva, en el CI): 85/0, y 87/0 con la historia de git.** Prueba cuándo,
  los días, los ejemplos que sirven, la forma de retomarlo, el prompt en una matriz de 26 casos, la revisión, el
  banco con sus 25 seguimientos, lo de antes igual byte por byte y el interruptor. Lleva negativas que salen rojo
  con la versión anterior.
  - Apagado, A a E dan 36 rojas y el jueves vuelve el primer mensaje.
  - Con la historia de git, apagado = la versión anterior byte por byte en los 26 prompts, también con el
    historial (system, user, revisión, palancas y respaldo). Es la 88b35eb, la v488: la v489 a la v492 no
    tocan los mensajes.
- **Los 38 pasos node del CI: 38/0 encendido y 38/0 con `CONVAU_SEGUIMIENTO=apagado`.**
- **Dos pruebas adaptadas:**
  - `no-contesta-v467`: «Lo que sabes de él…» se queda con un abono el miércoles (sin él, el jueves ya es su
    seguimiento).
  - `banco-angel` no cambia: el banco primero sigue como antes.
- **`pasos-del-ci.py`:** los 68 bloques corren (27 de Python) y el YAML se lee bien. **`node --check`** en
  los JS tocados.
- **`compilar-local.py`: todo en verde en 11.6 min.** Las pruebas de Kotlin, los pasos del CI (el nuevo incluido)
  y el APK.
- **Las 13 pruebas que el CI corre con `--sin-historia`, con la historia de git:**
  - **7 pasan:** `armar-final`, `tono-presion`, `cobro-v464`, `requerido-v466`, `no-contesta-v467`,
    `cierre-v477` y `seguimiento-v493`.
  - **6 fallan igual en la v488**, con los mismos casos, al compararse con versiones viejas: `nota-del-gestor`
    (1, contra la v429), `banco-angel` (2, contra la v431), `recados-banco` (2), `ejemplos-angel` (1, contra
    la v459), `entrada-cruda` (9) y `neg-libre-servidor` (10, las dos contra 5da6a4f).
  - Vienen de antes: `nota-del-gestor` y `recados-banco` ya fallaban así en la v477. El CI no las corre.
    Quedan fuera de esta versión.

## Interruptor

`CONVAU_SEGUIMIENTO=apagado` (o `SEGUIMIENTO_V493` en `false`) deja la v492 byte por byte: otro día, otra vez
un primer mensaje. Va sobre la v477: con `CONVAU_CIERRE=apagado` también se apaga.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | `SEGUIMIENTO_V493`, los días en texto, las formas de retomarlo (`RETOMAS_V493`, `elegirRetomaV493`), las reglas de la revisión y el seguimiento de otro día en `promptAngel` y `armarGestorIA` |
| `netlify/lib/banco-angel.mjs` | `decidirTipoV493`, `diaDelUltimoPagoV493`, `seguimientoDeOtroDiaV493`, `excluirDeOtroDiaV493`; `armarBancoAngel` con `hilo` |
| `netlify/lib/ejemplos-angel.mjs` | La decisión con el hilo, sus seguimientos con el día del anterior y la entrada del primer mensaje |
| `netlify/functions/armar-prompt.mjs` | El banco de respaldo con `hilo` y el diagnóstico «seguimiento de otro día» |
| `herramientas/seguimiento-v493.mjs` | Nueva, en el CI |
| `herramientas/no-contesta-v467.mjs` | El caso del buen trato con un abono en medio |
| `.github/workflows/build-apk.yml` | El paso `seguimiento-v493` |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` | La regla, el mapa y el plan |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v493 |
