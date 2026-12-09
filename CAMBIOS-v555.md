# v555 · El motor sin plantilla: cada mensaje para su cliente

Angel (9-dic), con los mensajes de la v554: «Todos los mensajes son iguales, pedí que no quería una plantilla».

Todo es del servidor (Firebase y Netlify): no hace falta APK.

## Qué pasaba

- **El prompt de la v554 era una plantilla.** Daba el orden de tus mensajes del 4-dic como pasos numerados («Lo que no
  cambia es el orden»), con el emoji de cada paso, y el modelo lo seguía al pie de la letra:
  - sin campaña, el mismo orden de emojis (👋 💰 📌 🏠 🤝) en 5 o 6 de cada 10 mensajes;
  - los mismos dos primeros renglones («Buen día, señor … / Soy Angel Ubaldo, gestor de cobranza de Banco Azteca, …»)
    en 6 de 6 campañas y en 8 de 10 sin campaña;
  - cada mensaje de campaña repetía, en la mediana, del 35% al 42% de los grupos de cuatro palabras de los tres
    anteriores (hasta 52%). Los tuyos del 4-dic, medidos igual: 21%.
- **Enseñarle lo que ya había escrito lo empeoraba.** La primera versión de la v555 le daba sus últimos mensajes para
  que no se repitiera. Con el modelo real, del cliente 9 en adelante salieron con la misma forma y otras cifras: a la
  vista eran ejemplos, y los copiaba.

## Qué cambia para el gestor

**1. Cada mensaje se arma para su cliente.** El prompt ya no tiene orden ni emojis fijos.
- **Lo que tiene que quedar claro**, por caso y sin orden. Solo dos cosas tienen lugar fijo:
  - al principio, el saludo con tu presentación;
  - arriba, la cifra (WhatsApp esconde lo demás tras «Leer más»).
- **Cómo se ve:** lo visual de tus mensajes, como recursos que el modelo escoge para cada cliente (no todos, ni siempre
  los mismos):
  - el renglón que destaca la cifra;
  - los subtítulos en negritas;
  - la comparación en renglones (con campaña);
  - ✅ con MAYÚSCULAS;
  - el renglón que resume o recomienda;
  - la pregunta en negritas.
- **Los emojis son de una paleta**, sin lugar fijo para ninguno:
  - los de tus mensajes del 4-dic: 👋 🌷 💰 🔥 📊 🔹 🟢 ✅ ✨ 📌 🎯 🏠 🤝;
  - algunos de su tipo: ☀️ 💵 💡 📲 🗓️ 🙌.
- **La ESTRATEGIA planea también la forma:** cómo abre, en qué orden van las partes, cómo muestra la cifra, qué va en
  lista y qué emojis.

**2. El modelo no ve lo que escribió a otros clientes; el código sí.** Así escribía tu ChatGPT: cada mensaje en un chat
nuevo.
- La memoria guarda los últimos 8 mensajes del motor (`mt`), sin el nombre del cliente ni sus cifras.
- La revisión mide qué parte del mensaje nuevo ya salió en uno de los 3 más recientes del mismo grupo (con campaña o
  sin ella).
  - No cuenta lo que se repite por fuerza: quién eres, cómo se aplica, lo que consigue, el saludo de la hora y los
    nombres de las cosas (pago requerido, campaña de regularización).
- Si repite el 30% o más, pide otra vuelta y le cita sus propios renglones repetidos, sin enseñarle el otro mensaje.
  - Es de forma: si no alcanza, sale con aviso, no el banco (la v464).
  - Tus mensajes del 4-dic, medidos igual: mediana 13%, y solo uno de 33 llega al 30%.

**3. Lo que la libertad descompuso, ya arreglado.** Lo encontraron las rondas con el modelo real:
- **La PAX ya no se nombra en lo que ve el modelo:** se la decía al cliente («autorizada hoy en la PAX»). Si sale, la
  revisión la marca.
- **La ESTRATEGIA nunca llega al cliente.** La limpieza la quita aunque traiga algo delante en su renglón; si se cuela,
  la revisión lo trata como de fondo.
- **Del cliente dice solo lo que se le dio:** le suponía cosas («como sé que anda ocupada»).
- **Tu presentación va completa**, con tu nombre y tu puesto («gestor de cobranza de Banco Azteca»). Solo la oración que
  los lleva cambia: con libertad total quitaba «de cobranza».
- **De noche el día lo pone JS:** la puerta dice «si mañana no puede» y la campaña va sin «hoy». Antes decía «hoy» en 6
  de 8 mensajes para mañana.
- **Las viñetas se vuelven 🔹** (no ✅, que es lo que consigue): la revisión general las marca como formato de
  documento. También se quitan los asteriscos sueltos («cubrir * *$557* *.»).
- **Con la nota de que no quiere visitas:**
  - la visita no va en la lista de lo que tiene que quedar claro (el modelo se lo decía: «sin necesidad de visitas a su
    domicilio»);
  - si la nombra, la corrección le cita el renglón.
- **Las cifras rotas.** En las rondas 1 a 5, 7 de 160 mensajes salieron con la cifra rota («$\mathbf{687}$», «${557»,
  «$,2662», «$_2,662», «$_687_», «}$,367», «ó$687») y la revisión los dejaba pasar: la lista de cifras autorizadas
  parte la oferta en pedazos («367» de «$1,367») y nada miraba el «$». Ahora:
  - la limpieza la deja «$687» cuando los dígitos son los de una cifra de su cuenta;
  - si no («$,367» por «$1,367»), no se adivina: la revisión la marca, de fondo, igual que algo pegado delante
    («ó$687»);
  - con el motor, cada cifra con «$» tiene que ser una de las que se le dieron, completa. En la última ronda cazó una
    inventada («Son $3,792») y la corrección la quitó.
- **Lo que el modelo le decía al código.** Un mensaje salió limpio con «(Nota: el código exige el formato exacto del
  monto proporcionado)» y «Disculpe, lo escribo de nuevo sin marcas…». La revisión ahora lo marca de fondo: notas sobre
  el código o el formato, correcciones de lo que acaba de escribir y los nombres de las secciones del prompt.
- **Cuántos pagos debe, también en palabras** («un atraso de más de un pago», «debe dos pagos»): de fondo, como los días
  de atraso. «Lleva 10 pagos de su crédito» es su avance y pasa.
- **«Le escribo desde mi teléfono»** (10 de 160): lo copiaba del rol del prompt («Le escribes por WhatsApp, desde tu
  teléfono»). Ya no lo dice.
- **Falsos positivos de la revisión, que la v555 hacía salir más:**
  - «el buen paso que lleva» no es la visita;
  - «¿Qué decisión toma?» y «estas 10 semanas» no son tuteo;
  - «dos emojis juntos» es en el mismo renglón: con la forma del motor salía en 16 a 25 de cada 32 mensajes, siempre
    por un emoji al final de un renglón y otro al principio del siguiente;
  - «no usa nada del contexto» no reconocía «sus 10 de 52 pagos» ni «ha mantenido un buen ritmo»: 18 de los 24 que
    marcó en la ronda 5 sí lo usaban.

**4. Sin APK.** Entra al servidor con el merge (`deploy-firebase.yml` y Netlify). `BUILD_IA` y `CACHE` suben a v555,
como en cada entrega, pero el teléfono no cambia: con el APK de antes ya escribe así.

## Interruptor

| Interruptor | Dónde | En `apagado` |
|---|---|---|
| `MOTOR` (`CONVAU_MOTOR=apagado`) | Servidor: variable de GitHub (Firebase, y correr `deploy-firebase.yml`) y variable de Netlify | La v531 y la v530 tal cual, como en la v554. Comprobado byte por byte contra la versión de antes del motor |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `netlify/lib/motor.mjs` | Arma el prompt nuevo: <br>• `loQueQuedaClaro`: por caso, sin orden; la presentación con el puesto completo; la visita solo si va. <br>• `comoSeVe` y `PALETA_MOTOR`. <br>• La «forma:» en la ESTRATEGIA. <br>• LO YA USADO, sin enseñarle los mensajes. <br>• Sin PAX y sin «desde tu teléfono». <br>• El día de la puerta y de la campaña (`diaDe`, `campanaPorque`). <br>• Una línea de LOS HECHOS: de él, solo lo que se le dio |
| `netlify/lib/prompt-maestro.mjs` | <br>• `armarMaestro`: con el motor, ni sus mensajes anteriores ni FRASES YA USADAS van al modelo. <br>• `mensajesRecientesDe` los pasa a la revisión (`g.maestro.recientes`). <br>• `variedadDelMotor` guarda el mensaje en `mt` (`textoParaMemoriaMotor`). <br>• `limpiarMotor`: la paleta, el emoji dentro de las negritas, las partes de la ESTRATEGIA (en su renglón o con algo delante), las viñetas a 🔹 y los asteriscos sueltos. <br>• `pesosMotor`: la cifra de su cuenta escrita como fórmula o con marcas pegadas al «$» queda «$687». <br>• `detectarCaso` recibe `cuandoManana` |
| `www/ia-guardrail.js` | <br>• `parecidoMotor` y `MOTOR_PARECIDO` (30%). <br>• La PAX (de forma) y la ESTRATEGIA colada (de fondo). <br>• De fondo: la cifra rota (`CIFRA_ROTA_MAESTRO_RX`); con el motor, la cifra con «$» que no está en `cifrasExtra`; lo que le dice al código y la corrección de lo que acaba de escribir (`AL_CODIGO_MAESTRO_RX`, `SECCION_PROMPT_MAESTRO_RX`); cuántos pagos debe, en palabras (`DIAS_ATRASO_MAESTRO_RX`). <br>• La visita sin «el buen paso» y con la cita del renglón. <br>• El tuteo sin «decisión toma» ni «estas» delante de un número o de un plural. <br>• La pregunta en negritas al final ya no cuenta como mensaje cortado. <br>• Calidad: «dos emojis juntos» en el mismo renglón; «usa el contexto» con su avance y cómo ha pagado |
| `netlify/functions/armar-prompt.mjs` | Le pasa a la memoria el nombre del cliente, para quitarlo del mensaje guardado |

## Cómo se comprobó

**`herramientas/motor-casos.mjs`: 177 comprobaciones, todo bien** (176 en el CI, con `--sin-historia`). Lo nuevo:
- **La memoria:** los mensajes anteriores no van al modelo (ni al sistema ni a los DATOS); la revisión recibe los 3 más
  recientes del mismo grupo; el número libre usa `iaVar:dir`.
- **El prompt:**
  - sin la PAX ni «desde tu teléfono»;
  - la forma en la ESTRATEGIA;
  - el día de la puerta y de la campaña de noche;
  - la presentación completa;
  - sin «Lo que pides» como rótulo (el modelo lo copiaba, de tú);
  - la visita fuera de la lista con la nota que no la quiere.
- **La limpieza:**
  - la ESTRATEGIA con algo delante y sus partes en su renglón;
  - las viñetas a 🔹 y los asteriscos sueltos;
  - las formas de la cifra rota que salieron con el modelo real («$\mathbf{…}$», «$_…», «$_…_», «$,…», «${…») y la
    cifra sin comas quedan «$1,367»; la que no es de su cuenta no se adivina.
- **La revisión, con sus negativas:**
  - el parecido, con la cita de los renglones;
  - la ESTRATEGIA colada, también con la revisión relajada;
  - la PAX;
  - la visita: «paso a recibirlo», «puedo pasar» y «sin requerir visitas…», con la cita;
  - el tuteo: «toma en cuenta», «tomas» y «si estas de acuerdo» siguen marcados;
  - la nota para el código, «lo escribo de nuevo», «… no, es *$1,000*» y «LOS HECHOS»;
  - la cifra rota («ó$1,000», «$,000») y, con el motor, «$400», que la revisión general aceptaba como pedazo de
    «$1,400»;
  - «un atraso de más de un pago» y «debe dos pagos». «Lleva 10 pagos de su crédito», «un pago pendiente» y «en un
    solo pago» pasan;
  - las tres de fondo siguen con la revisión relajada;
  - de calidad: «dos emojis juntos» entre renglones ya no; en el mismo renglón, sí; «sus 10 de 52 pagos» y «ha
    mantenido un buen ritmo» usan el contexto.
- **El recorrido con el modelo simulado:** el mismo mensaje dos veces. La corrección le cita sus renglones y la segunda
  vuelta, distinta, pasa; si sigue igual, sale con aviso, no el banco.

**Prueba negativa:** cada arreglo tiene su prueba y, con el código de antes, falla. Se comprobó arreglo por arreglo,
devolviendo el código viejo (la última tanda: 12 fallan sin los arreglos de las cifras, del código y del atraso).

**Los 160 mensajes de las rondas 1 a 5, otra vez por la revisión nueva** (con el modelo simulado, que devuelve su primer
intento): los dos rotos que la limpieza no puede arreglar («}$,367» y el de la nota para el código) piden otra vuelta;
los otros cinco los arregla la limpieza; ningún mensaje bueno sale marcado por lo nuevo.

**Rondas con el modelo real.** Clientes inventados (nunca reales), por el gemini-proxy de producción con
`gemini-3.5-flash-lite` (`herramientas/maestro-real.mjs`). La memoria pasa de un cliente al siguiente, como en una
jornada.

| Ronda | Limpios | Corregidos | Con aviso | Marcados | Banco | Mediana | Máx | Qué salió (y se arregló después) |
|---|---|---|---|---|---|---|---|---|
| A (16) | 8 | 5 | 3 | 0 | 0 | 2,713 ms | 4,325 ms | Veía sus últimos mensajes y los copiaba (sin campaña, hasta 55%): se quitaron del prompt |
| B (16) | 11 | 5 | 0 | 0 | 0 | 1,461 ms | 4,098 ms | «en la PAX» al cliente (de 5 a 6 por ronda en A, B y C); la pregunta en negritas al final contaba como mensaje cortado (2) |
| C (16) | 12 | 3 | 0 | 1 | 0 | 1,566 ms | 3,838 ms | Lo mismo que en B (era el mismo código) y la ESTRATEGIA con algo delante llegó al mensaje (1) |
| 1 (32) | 21 | 7 | 1 | 3 | 0 | 1,501 ms | 4,240 ms | «hoy» en 3 de 4 de noche; la presentación sin «de cobranza» (4); «¿Qué decisión toma?» como tuteo; le supuso algo al cliente |
| 2 (32) | 23 | 7 | 0 | 2 | 0 | 1,544 ms | 4,627 ms | «el buen paso que lleva» contado como visita (los 2 marcados); una cifra rota entregada como limpia («}$,367») |
| 3 (32) | 24 | 7 | 0 | 1 | 0 | 1,446 ms | 4,060 ms | Viñetas marcadas como formato de documento (10 de 144 en las rondas de la v555); «lo que pides es:» copiado; la visita, sin la cita |
| 4 (32) | 27 | 5 | 0 | 0 | 0 | 1,452 ms | 4,028 ms | «estas 10 semanas» como tuteo; «* *$557* *»; dos cifras rotas entregadas como limpias |
| 5 (32) | 29 | 3 | 0 | 0 | 0 | 1,487 ms | 3,882 ms | Cuatro cifras rotas entregadas como limpias, una con la nota para el código y «un atraso de más de un pago»; «Le escribo desde mi teléfono» (10 de 160 en las rondas 1 a 5); los avisos falsos de emojis y de contexto |
| 6 (32) | 26 | 6 | 0 | 0 | 0 | 1,501 ms | 2,904 ms | Con el código final, nada nuevo. Las 6 correcciones: «quién eres» (2), una razón inventada para la visita (2), el parecido (1) y la cifra inventada «$3,792» con «liquidar» (1) |

Con aviso: algo de forma quedó tras las vueltas y salió el de la IA con aviso. Marcado: algo de fondo quedó tras las
vueltas. En el teléfono, lo de fondo no se entrega marcado si hay banco (la v464).

**La variedad**, cada mensaje contra los 3 anteriores de su grupo (las rondas 5 y 6; la 6, con el código final):

| | Tus mensajes del 4-dic | La v554 (4 rondas de 16) | La v555 (rondas 5 y 6) |
|---|---|---|---|
| Lo que repite de todo el texto (mediana) | 21% | campaña 35–42%; sin campaña 21–30% | campaña 20% y 23%; sin campaña 17% y 16% |
| Lo que repite sin contar lo que se repite por fuerza (lo que mide la revisión) | 13% (máx 36%) | campaña 6–24%; sin campaña 9–18% | campaña 8% y 13%; sin campaña 9% y 10% (máx 29%) |
| Órdenes de emojis distintos | 19 de 34 | el más común, en 5 o 6 de 10 sin campaña | campaña 12 y 11 de 12; sin campaña 20 de 20 |
| Primeros renglones distintos | 21 de 34 (el más común, en 5) | 1–3 de 6 y 2–4 de 10 | campaña 11 y 7 de 12 (el más común, en 2 y en 4); sin campaña 17 y 18 de 20 |

- Sin contar lo que se repite por fuerza, la v554 repetía poco. Lo que se repetía era la forma (el orden, los emojis,
  los primeros renglones) y las oraciones de los hechos: por eso todos se veían iguales.
- El primer renglón que más se repite con campaña es el más sencillo: el saludo y «Soy Angel Ubaldo, gestor de cobranza
  de Banco Azteca.». Los tuyos también abren así 5 de 34.
- La revisión del parecido es una red de seguridad. En la ronda A, cuando el modelo veía sus mensajes, dejó 3 con aviso.
  Desde que no los ve, la pidió una vez en 224 mensajes (en la ronda 6), y la segunda vuelta pasó: la variedad sale del
  prompt.
- En las rondas 2 a 6: ningún «hoy» entregado en los de noche (uno en un primer intento de la 3, corregido), ninguna
  presentación incompleta entregada, ninguna PAX y ninguna ESTRATEGIA colada. Todo quedó por debajo de los 8.5 s (el
  más lento, 4.6 s) y nada salió al banco.
- **Lo que el modelo chico todavía repite** (es calidad, no pide otra vuelta):
  - termina con «¿Le parece…?» (12 de 32 en la ronda 6) o «¿Me confirma…?» (10 de 32). «¿Le parece bien…?» es la que
    marcaste en la v422 y sale en la línea gris; la tuya es «¿le parece si…?» (6 de 34). No se le prohíbe en el
    prompt: nombrarla hace que la copie (la v384);
  - casi no usa el contexto del cliente: la nota sale en 19 de 32 (en la 5 eran 24, y 18 de ellos sí lo usaban). Es lo
    que manda la v522: un dato entra solo si es la razón de lo que propone.

**Los demás validadores:**
- Los 44 de JS que llama `build-apk.yml` pasan con el código final.
- `node --check` pasa en todo lo que cambió.

**`herramientas/compilar-local.py`: todo en verde en 6.9 min.**
- Los 90 pasos del workflow, hasta el APK firmado, con «Verificar integridad del APK».
- No se tocó Kotlin, XML ni el workflow. Después solo cambiaron el JS del motor, la revisión, su prueba y la
  documentación, y los 44 validadores y `motor-casos.mjs` volvieron a pasar con eso.

**Lo que no se pudo probar aquí: OpenAI**, que es quien escribe en producción para tus cuentas. Aquí no hay llave. Con
el merge, en tu teléfono:
1. escribe a varios clientes seguidos, con campaña y sin campaña, con Automático;
2. compara los mensajes: cambian la entrada, el orden, cómo se muestra la cifra, los emojis y la pregunta;
3. si algo sale mal, manda la captura con su línea gris. Si es de fondo, `CONVAU_MOTOR=apagado` regresa a la v531 sin
   APK.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/motor.mjs` | El prompt sin plantilla: `loQueQuedaClaro`, `comoSeVe`, `PALETA_MOTOR`, la «forma:» en la ESTRATEGIA, LO YA USADO sin los mensajes, sin la PAX ni «desde tu teléfono», el día de JS (`diaDe`, `campanaPorque`), la presentación con el puesto completo y la visita en la lista solo si va |
| `netlify/lib/prompt-maestro.mjs` | Sin los mensajes anteriores ni FRASES YA USADAS para el motor; la memoria `mt` (`textoParaMemoriaMotor`, `mensajesRecientesDe`, `VENTANA_MENSAJES_MOTOR`, `MENSAJES_MOTOR_VISTOS`); `limpiarMotor` con la paleta, las viñetas a 🔹 y sin asteriscos sueltos; `pesosMotor` arregla la cifra de su cuenta escrita como fórmula o con marcas; `detectarCaso` con `cuandoManana` |
| `netlify/functions/armar-prompt.mjs` | El nombre del cliente a `variedadDelMotor` |
| `www/ia-guardrail.js` | `parecidoMotor` y `MOTOR_PARECIDO`; la PAX, la ESTRATEGIA colada, la visita (sin «el buen paso», con la cita), el tuteo («decisión toma», «estas» antes de un número o de un plural) y la pregunta en negritas al final; de fondo, la cifra rota, la cifra con «$» que no dio el motor, lo que le dice al código y cuántos pagos debe en palabras; de calidad, «dos emojis juntos» en el mismo renglón y «usa el contexto» |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v555 |
| `herramientas/motor-casos.mjs` | 177 comprobaciones (eran 117), con las negativas de cada arreglo |
| `PLAN-MOTOR.md` | §4 sin plantilla (la v554 queda como historia), §5 la paleta, las viñetas y la cifra, §6 el parecido y lo que se corrigió |
| `MAPA-DE-LA-APP.md` | Cómo sale un mensaje (v555), `lib/motor.mjs`, `lib/prompt-maestro.mjs`, `ia-guardrail.js` y el validador del motor |
| `CLAUDE.md` | §11: el motor sin plantilla |
| `CAMBIOS-v555.md` | Este archivo |
