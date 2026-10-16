# v478 · La campaña explicada

Angel, el 16-oct, después de los mensajes de campaña que armó a mano con Claude (Susana, Carlos,
José Guadalupe y Virginia): «Explicas bien esos mensajes de oferta, lo haces mejor que mi
generador». A la propuesta: «Si me gustaría pero no quisiera que todas las ofertas salieran ahora
igual a ese mensaje». Y a las dos preguntas («se activa con un gestor», ¿en todas las ofertas o
solo en campañas?, y ¿el reparto por Extensión?): «Solo en campañas, y sí, así por extensión».

## Qué cambia para el gestor

### Hasta la v477

- **Lo que copias del PAX iba en UNA oración.** Por ejemplo: «Le tengo autorizada una oferta para su
  cuenta: …».
- **El prompt no dejaba explicarlo.** No podía decir qué le conviene ni que se activa contigo, y
  tampoco poner las cifras una junto a otra.

### Desde la v478

**Solo con campañas.** Lo que copias del PAX tiene que decir «campaña» o «regulariza» («Hoy
regulariza con $2,943…», «Campaña de regularización…»). Cualquier otra oferta, como «Liquida con
$3,500 en una sola exhibición», sale igual que en la v477.

**Cuánto se explica lo decide la Extensión:**

| Extensión | Qué sale con una campaña |
|---|---|
| Corto | Como la v477: una oración con lo autorizado |
| Normal | Dos o tres oraciones: lo que paga con ella, qué le cubre y que se activa a través de un gestor |
| Detallado | Lo de Normal, más las cifras una junto a otra y lo que gana, en una de cuatro formas |

**Qué le cubre** sale solo de lo que copiaste. Si no lo dice, el mensaje solo dice que con eso su
cuenta queda al corriente.

**Que se activa a través de un gestor** va tal cual, en una de tres oraciones. Se escoge la que no
salió en su último mensaje:

- «Esta campaña no se aplica sola: para activarla tiene que ser a través de un gestor.»
- «La campaña solo se activa a través de un gestor, que es quien la registra en su cuenta.»
- «Para que se le aplique la campaña, tiene que ser a través de un gestor.»

**En Detallado, para que no salgan todos iguales:**

- **La forma rota.** No repite la de los últimos dos mensajes a ese cliente. Son cuatro:
  - abre con la campaña;
  - por preguntas («qué es, cuánto sería, qué le cubre, cómo se activa»);
  - texto corrido (primero cómo está su cuenta y luego la campaña como la salida);
  - abre con su día de pago (solo si hoy es su día de pago).
- **Las cifras van una junto a otra, sin restarlas:** su atraso y lo de la campaña. Por ejemplo:
  «su atraso, *$6,229*, y con la campaña, *$2,943*».
  - Si la campaña es casi igual a su atraso (Margarita: $1,384 contra $1,385), no compara contra él
    y compara contra su pago sugerido ($1,720).
  - Si tampoco hay sugerido, no compara.
- **Lo que gana depende de su atraso:**
  - con 30 días o más, va tal cual «Mientras no se ponga al corriente, se siguen generando intereses
    moratorios.» (con Alta, si ya va la consecuencia de los moratorios, no se repite);
  - con menos, que su cuenta queda al corriente.
- **La Presión sigue cambiando el tono:** Suave invita, Media va al grano y Alta es firme.
  - Con Alta, lo que pide es su pago de la campaña («que hoy quede su pago de la campaña, *$2,943*»),
    no su atraso.
  - Si Alta ya dice su consecuencia (los moratorios o el buró), la de la campaña no se suma.

**El pago sugerido para comparar** sale del que tiene guardado el cliente: el que capturaste en la
hoja o el de la carga del banco, si es de los últimos 7 días. Es el mismo que la hoja ya te llena
sola.

**Sigue prohibido, y la revisión lo marca de fondo:**

- decir cuánto se ahorra, porcentajes, «la mitad» o «la diferencia»;
- escribir una resta (la cifra no cuadra con ninguna del caso);
- inventar fechas, plazos o condiciones;
- el buró;
- decir dónde andas o «gestor asignado».

**Si el modelo olvida la oración de la activación,** el código la pone antes de la oferta de pasar
a su domicilio.

### Cómo llega

- **Es del servidor:** llega cuando Netlify publique `main`, con el merge. El APK nuevo solo trae la
  versión (`BUILD_IA` y `CACHE`).
- **Interruptor:** `CONVAU_CAMPANA=apagado` (o `CAMPANA_V478` en `false`) deja la v477 tal cual.
  Comprobado en toda la matriz de la prueba: nada de la campaña en ningún prompt.
- **Va sobre la v477:** con `CONVAU_CIERRE=apagado` también se apaga.

## Cómo se comprobó

### Con el modelo real: 6 casos, 13 mensajes

Se corrió en modo final, con el código de producción, redirigiendo las llamadas a Gemini al
`gemini-proxy` de producción, como hace `gestor-real.mjs`. Los casos fueron Susana (36 días, $6,229
de atraso, campaña de $2,943) en Normal Media y en Detallado Suave, Media y Alta, y Margarita (27
días, $1,385, campaña de $1,384, sugerido $1,720) en Detallado Media y Normal Suave.

- **Primera ronda:** los 6 pasaron la revisión, sin banco. Todos explicaron la campaña, pusieron la
  activación tal cual y no calcularon el ahorro. Margarita, en Detallado, salió «En lugar de su pago
  sugerido de *$1,720*, hoy puede regularizarse con la cantidad de *$1,384*…». Se encontraron tres
  cosas, que se arreglaron:
  - **Detallado salía de 117 a 149 palabras** contra un largo pedido de 171 a 216, y se entregaba con
    el aviso de largo. Ahora el largo cuenta lo que va tal cual y lo autorizado, sin más: en Media,
    Normal pide de 100 a 135 y Detallado de 131 a 176.
  - **Alta decía dos consecuencias:** los moratorios de la campaña y el buró de Alta. Ahora, con la
    consecuencia de Alta, la de la campaña no va.
  - **Alta pedía su atraso después de ofrecer la campaña:** «…regulariza con *$2,943*… le pido que hoy
    quede su pago de *$6,229*». Ahora Alta pide su pago de la campaña.
- **Segunda ronda, los mismos 6:** los 6 pasaron sin el aviso de largo, de 112 a 163 palabras. Alta
  ya no repetía la consecuencia.
- **Tercera, Alta:** «Le pido que hoy quede su pago de la campaña, *$2,943*.»

### La prueba nueva: `herramientas/campana-v478.mjs` (en el CI)

47 comprobaciones, 0 problemas:

- **Lo que escoge JS:**
  - solo hay campaña cuando lo copiado la dice y no va en Corto;
  - Normal no lleva forma ni comparación;
  - Detallado lleva la forma, las cifras juntas y lo que gana según su atraso;
  - el caso de Margarita compara contra su sugerido;
  - en diez mensajes seguidos al mismo cliente no se repite la forma de sus dos últimos ni la
    activación del último, y salen 3 o más formas;
  - la forma de su día de pago solo sale si hoy es su día de pago.
- **El prompt en una matriz** (Corto, Normal y Detallado × Suave, Media y Alta, más la oferta que no
  es campaña, sin monto, «No sé si ya pagó», poco atraso y sin oferta):
  - Corto y la oferta que no es campaña, como la v477;
  - lo de cada Extensión;
  - el largo crece con la Extensión (en Media: 65–90 · 100–135 · 131–176 palabras);
  - con Alta, pide lo de la campaña y no su atraso (en Corto, como la v477);
  - la palanca `angel-campana:` sigue la cadena y se arrastra en los mensajes sin campaña.
- **La revisión:**
  - el mensaje que obedece pasa;
  - negativas que salen rojo: «se ahorra», «la mitad», la resta escrita ($3,286) y el mensaje sin la
    activación;
  - el arreglo pone la activación antes de la oferta de pasar y entonces pasa.
- **El interruptor:**
  - con `CONVAU_CAMPANA=apagado`, nada de la campaña en ningún prompt;
  - encendido, cambian solo los 9 prompts de campaña en Normal y Detallado; los demás quedan iguales
    byte por byte.

### Las pruebas que ya había

- **Los 36 pasos node del CI dan rc=0 encendida y con `CONVAU_CAMPANA=apagado`.** La prueba nueva
  da 47/0 encendida y 3/0 apagada.
- **`ejemplos-angel` daba 1 rojo:** su caso K1 usa la oferta «Hoy regulariza con $1,210…», que
  ahora es campaña. Se adaptó: con la v478, espera la campaña explicada; apagada, la oración de la
  v459. Ahora da 273/0.
- **`pasos-del-ci.py` en verde** (66 bloques run), el YAML se lee bien y `node --check` pasa en el
  JS que cambió.
- **`compilar-local.py` no llegó al APK:** dos corridas se cortaron en el paso 45 («Preparar y
  ejecutar las pruebas de Kotlin»). Gradle no pudo bajar sus dependencias: Maven Central contestó
  «429 Too Many Requests». La v478 no toca Kotlin, XML ni dependencias, y los pasos node que van
  después se corrieron aparte (arriba). El CI de `main` lo compila al hacer el merge.

## Límites

- **Con el modelo real, pocos casos:** 13 mensajes en 6 casos (arriba), no una matriz completa.
- **«Regulariza» cuenta como campaña.** Tus ofertas «hoy regulariza con $X y con eso cubre su
  atraso…» ahora se explican en Normal y en Detallado. Si quieres la oración de antes, usa Corto.
- **El último abono no llega al generador.** No está en los datos del cliente que viajan, así que
  el mensaje no puede reconocer «vi que el 4 de octubre abonó». Si lo quieres, va aparte.
- **El sugerido solo se compara si está en la hoja** (capturado o de la carga del banco de los
  últimos 7 días). Sin él, la campaña casi igual a su atraso no compara.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptor `CAMPANA_V478` (sobre `CIERRE_V477`). `esCampanaV478`, `ACTIVA_V478`, `FORMAS_V478`, `RIESGO_V478`, `AHORRO_V478_SRC`, `elegirCampanaV478` y la palanca `angel-campana:`. `casoGestorIA` lee el sugerido del cliente (`sugeridoBanco`) y la palanca. En `promptAngel`, la campaña en lugar de la oración de lo autorizado, el largo y la revisión (el ahorro prohibido; las cifras de la campaña y del sugerido fuera de los montos de los ejemplos). `armarGestorIA` agrega la cifra del sugerido a `cifrasExtra` y la palanca. `repararTextoAngel` pone la activación |
| `netlify/functions/armar-prompt.mjs` | Arrastra la palanca `angel-campana:` en los mensajes sin campaña |
| `herramientas/campana-v478.mjs` | Nueva (en el CI) |
| `herramientas/ejemplos-angel.mjs` | K1: con la v478, la campaña explicada |
| `.github/workflows/build-apk.yml` | Paso `campana-v478` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v478 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` | La regla nueva; el generador, el interruptor y la prueba |
