# v481 · La campaña en su propio mensaje

Angel, el 18-oct, con el mensaje que la app le hizo a Jorge (Automático, Normal, Visita hoy, Suave) y
el folleto del banco «Planes de pago extraordinarios»:

- Del saludo: «Eso de saludarlo y saber cómo está o similar no me gusta».
- Del mensaje: «Es el mismo mensaje».
- Del comprobante: «es incoherente ya que si ya hizo su pago y le pido su ticket pues yo ya no puedo
  aplicar la campaña».
- De la activación: «cámbialo a algo más suave por ejemplo "el pago puede hacerlo conmigo como gestor
  de cobranza" o similar».
- Del folleto: «Solo no tomes en cuenta la vigencia».

## Qué cambia para el gestor

### Con una campaña

Una campaña es lo que copias del PAX con «campaña» o «regulariza».

**En cualquier Extensión, sin comprobante.** El mensaje ya no le pide el comprobante ni le dice «quizá
ya pagó». Tampoco con «No sé si ya pagó». Con Alta, también en Corto, lo que pide es su pago de la
campaña, no su atraso.

**En Normal y Detallado, el mensaje se arma alrededor de la campaña, en párrafos:**

1. La entrada.
2. Por qué le escribes: la campaña autorizada para su cuenta.
3. Su atraso, como dato.
4. Lo que paga junto a lo que pagaría normalmente, sin restarlas:
   - si lo que copiaste dice que cubre su próximo pago, contra su sugerido. Por ejemplo: «normalmente
     serían *$584*; con la campaña, todo eso queda cubierto con *$368*»;
   - si no, contra su atraso.
5. Por qué sale en menos, tal cual, en una de tres oraciones que rotan. Por ejemplo: «Es menos porque,
   en un solo pago, el banco le quita los intereses moratorios y la mayor parte de los intereses que se
   acumularon por el atraso.»
   - Lleva palabras, no porcentajes: el 80 % del folleto es de los intereses que no ha pagado, no de
     su deuda.
   - No lleva la vigencia.
   - Si lo que copiaste habla de plazos, no va: el porqué es de un solo pago.
6. La activación, en suave y tal cual, en una de tres oraciones que rotan:
   - «Esta campaña se activa a través de un gestor: el pago puede hacerlo conmigo como gestor de
     cobranza.»
   - «La campaña se aplica a través de un gestor de cobranza, y el pago lo puede hacer conmigo.»
   - «Para que se le aplique la campaña, el pago puede hacerlo conmigo como su gestor de cobranza.»
7. La oferta de pasar a su domicilio y la despedida.

**En Detallado, además:** que es en una sola exhibición y, con 30 días o más, «Mientras no se ponga al
corriente, se siguen generando intereses moratorios.».

### En todos los mensajes: sin «cómo está»

- **Suave ya no pide preguntarle cómo está.** Antes el chip mandaba «pregúntale cómo se encuentra o
  cómo le ha ido», y de ahí salía «Quería saludarlo primero para saber cómo ha estado».
- **La entrada «¿Cómo está?» ya no sale,** y tampoco va en tus ejemplos que se le enseñan al modelo.
- **Lo tuyo sobre la cuenta se queda:** «cómo está la situación», «cómo se encuentra su cuenta».
- **Se queda «Gusto en saludarlo nuevamente»**, la cortesía que aprobaste en la ronda 9.
- **«Saber qué pasó» no cambia.** Ahí la pregunta es el mensaje entero, y sus ángulos son de todos los
  gestores. Si también lo quieres fuera, va aparte.

### Si el modelo no obedece

- **El comprobante con la campaña, y el «¿cómo está?»:** la revisión los marca y el código quita la
  oración, si no trae cifras ni nada que tenga que salir.
- **Una cola pegada al porqué o a la activación** («…por el atraso, logrando que…»): el código la
  recorta.
- **Si falta el porqué:** el código lo pone antes de la activación.
- **Los párrafos se conservan** al arreglar.

## Interruptores

- `CAMPANA_V481` en `false`, o `CONVAU_CAMPANA481=apagado`, deja la v478 tal cual: la campaña después
  del comprobante. Va sobre la v478.
- `SIN_COMO_ESTA_V481` en `false`, o `CONVAU_COMOESTA=apagado`, regresa el «cómo está». También se
  apaga con `CONVAU_REQUERIDO`, `CONVAU_CIERRE` o `CONVAU_CAMPANA` apagados.
- **Con los dos apagados, la v480 byte por byte** en los 15 prompts de la matriz de `campana-v481`
  (system, user, revisión y palancas), comparada con `03bbf6b`.

## Cómo llega

Es del servidor (`netlify/lib/`): llega cuando Netlify publique `main`, con el merge. El APK nuevo
solo trae la versión (`BUILD_IA` y `CACHE`).

## Cómo se comprobó

### Con el modelo real: 9 casos, los 9 pasan

Se corrió en modo final, con el código de producción y Gemini por el `gemini-proxy` de producción, como
`gestor-real.mjs`. Ninguno pide comprobante ni pregunta «cómo está». Todos van en párrafos, con el
porqué y la activación tal cual.

| Caso | Resultado | Palabras |
|---|---|---|
| Jorge, Suave, Normal, de noche | pasa a la primera | 145 |
| Jorge, Media, Normal | pasa a la primera | 137 |
| Jorge, Alta, Normal | pasa a la primera; pide «que hoy quede su pago de la campaña» | 161 |
| Jorge, Suave, Detallado | pasa a la primera | 142 |
| Jorge, Suave, Corto | pasa en la 2ª vuelta: la 1ª copió lo del PAX | 82 |
| Jorge, «No sé si ya pagó», Media | pasa a la primera, sin comprobante | 142 |
| Susana (36 días), Media, Detallado | pasa a la primera, con los moratorios | 160 |
| Margarita (campaña casi igual a su atraso) | pasa a la primera, contra su sugerido ($1,720) | 134 |
| Jorge sin oferta, Suave | pasa en la 2ª vuelta; sin «cómo está» y con su comprobante, como antes | 100 |

**Una primera ronda encontró dos cosas, ya arregladas:**

- **El modelo le pegó «logrando que su cuenta quede al corriente» al porqué**, así que el porqué ya no
  salía tal cual y la revisión lo tumbaba de fondo.
  - Ahora «y su cuenta queda al corriente» va con las cifras.
  - El código recorta esa cola.
- **El arreglo aplanaba los párrafos** en uno solo. Ahora, con la campaña, los conserva.

El de Jorge de noche quedó así:

> Hola, señor Jorge. Buenas noches. Le escribe Angel Ubaldo, gestor de cobranza de Banco Azteca.
>
> Le escribo porque quería comentarle sobre la campaña de regularización que tengo autorizada en este
> momento para su cuenta *#01-33-09546-2061198*.
>
> En mi seguimiento, su cuenta todavía me aparece con un atraso de *$429*. Para ponerse al corriente y
> dejar cubierto su pago de la próxima semana, normalmente serían *$584*; con la campaña, todo eso
> queda cubierto con *$368* y su cuenta queda al corriente.
>
> Es menos porque, en un solo pago, el banco le quita los intereses moratorios y la mayor parte de los
> intereses que se acumularon por el atraso. Para que se le aplique la campaña, el pago puede hacerlo
> conmigo como su gestor de cobranza.
>
> Dependiendo de lo que me confirme, mañana puedo organizarme para pasar a su domicilio a recibirlo.
>
> Que tenga una muy buena noche.

### La prueba nueva: `herramientas/campana-v481.mjs` (en el CI)

41 comprobaciones, 0 problemas. Con `CONVAU_CAMPANA481=apagado`, 5 de 5.

- **Lo que escoge JS:**
  - con Jorge compara contra su sugerido; sin «próximo pago», contra su atraso;
  - sin porqué con plazos;
  - Detallado con 30 días lleva los moratorios;
  - en diez mensajes no repite el último porqué ni la última activación;
  - la activación no dice «tiene que ser».
- **El prompt:**
  - sin comprobante ni «cómo está»;
  - la razón, el orden, las cifras y los párrafos;
  - «No sé si ya pagó»;
  - Corto con Alta;
  - sin oferta, como estaba;
  - ninguna entrada «¿Cómo está?» en 120.
- **La revisión y el arreglo:**
  - el mensaje de Jorge pasa y el arreglo no lo toca;
  - negativas: el comprobante, el «cómo está», la cola del porqué, sin el porqué y «se ahorra»;
  - el arreglo quita, recorta o pone, y entonces pasa.
- **Los interruptores:**
  - apagados, nada de la v481;
  - encendidos, cambian los de campaña y el de Suave;
  - Media y Alta sin campaña quedan iguales, salvo la regla del «cómo está»;
  - apagados = v480 byte por byte.

### Las pruebas que ya había

- **Se adaptaron cuatro:**
  - `campana-v478`: corre con la v481 apagada; 47/0;
  - `cobro-v464`: la regla nueva del «cómo está» también es de forma; 57/0;
  - `tono-presion`: Suave ya no tiene el orden «pregunta» ni la entrada que pregunta; 59/0;
  - `ejemplos-angel`: «Qué buscas» de la campaña y las entradas con «Hola», que ahora pesan más.
- **De los 37 pasos node del CI, en esta máquina fallan 6, y fallan igual en `main` sin la v481:**
  `banco-angel`, `entrada-cruda`, `neg-libre-servidor`, `nota-del-gestor`, `recados-banco` y
  `ejemplos-angel` (su «apagado = la v459»).
  - Todos son comparaciones «apagado = una versión vieja byte por byte».
  - Dos de ellas (`nota-del-gestor` y `banco-angel`) siguen fallando con el reloj puesto en el 16-oct, así
    que no parece la fecha. En `entrada-cruda`, `neg-libre-servidor` y `recados-banco` el número de
    fallas es el mismo con y sin la v481 (9, 10 y 2).
  - El CI de `main` del 16-oct pasó, así que es de esta máquina. Hay que ver el CI del merge.
- **`pasos-del-ci.py` en verde** (67 bloques run), el YAML se lee bien y `node --check` pasa en el JS
  que cambió.
- **No toca Kotlin, XML ni dependencias:** no hizo falta `compilar-local.py`.

## Límites

- **El porqué describe la campaña del folleto** (Hogar y Conectividad: en un solo pago, sin moratorios
  y con la mayor parte de los intereses perdonada). Si el banco saca otra con otras condiciones, se
  cambia en `PORQUE_V481`.
- **«Regulariza» sigue contando como campaña**, como en la v478.
- **Con el modelo real, pocos casos:** 9, no una matriz completa.
- **El sugerido se compara si está en la hoja** (la hoja lo llena sola si es de su último corte), como
  en la v478.

## Qué cambió

| Archivo | Qué |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptores `CAMPANA_V481` (sobre `CAMPANA_V478`) y `SIN_COMO_ESTA_V481`. `esCampanaV481`, `ACTIVA_V481`, `PORQUE_V481`, `PLAZOS_V481_RX`, `CUBRE_PROXIMO_V481_RX`, `COMPROBANTE_V481_SRC`, `COMO_ESTA_V481_SRC`, `elegirCampanaV481`, `ejemploSinV481` y `quitarOracionesV481`. En `promptAngel`: sin comprobante con la campaña («Qué buscas», `noSabe`, Alta, Detallado), la razón, el orden `campana`, las cifras con lo que gana, el porqué y la activación tal cual, los párrafos y sus ejemplos sin el comprobante; Alta pide lo de la campaña también en Corto; Suave sin «cómo está» y sin el orden `pregunta`; el largo de la campaña. La revisión: el comprobante y el «cómo está», de forma. `repararTextoAngel`: quita esas oraciones, recorta la cola de lo que va tal cual, pone el porqué y conserva los párrafos (`sinVisitaModeloV477` con `parrafos`) |
| `netlify/lib/ejemplos-angel.mjs` | Sin la entrada «¿Cómo está?» (`SIN_COMO_ESTA_V481`) |
| `herramientas/campana-v481.mjs` | Nueva (en el CI) |
| `herramientas/campana-v478.mjs` | Corre con la v481 apagada |
| `herramientas/cobro-v464.mjs` · `tono-presion.mjs` · `ejemplos-angel.mjs` | Adaptadas a la v481 |
| `.github/workflows/build-apk.yml` | Paso `campana-v481` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a la v481 |
| `CLAUDE.md` §11 · `MAPA-DE-LA-APP.md` | Las dos reglas nuevas; el generador, los interruptores y la prueba |
