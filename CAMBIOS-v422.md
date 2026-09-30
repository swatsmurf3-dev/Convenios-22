# v422 · Los mensajes dejan de usar frases que ningún gestor usa

Angel rechazó cinco mensajes reales por frases como «si le sirve», «para
ver cómo lo acomodamos», «dejar de pensarlo cada semana», «sigo siendo el
mismo de la vez pasada», «nos quitamos ese pendiente de encima», «avíseme
si le queda bien» o «revisemos de otra manera». Se rastreó: **el propio
motor las dictaba**, escritas en sus pools de aperturas, palancas,
cierres y ejemplos. Esta versión reescribe esas instrucciones y ejemplos;
no cambia el objetivo ni la estrategia de los mensajes (eso viene después,
con su aprobación).

## Qué cambia para el gestor

| Frase (y parientes) | Veces en el motor antes | Después |
|---|---|---|
| sigo siendo el mismo / eres el mismo gestor | 3 | 0 |
| de encima (peso / pendiente de encima) | 7 | 0 |
| dejar de pensarlo cada semana | 2 | 0 |
| si le sirve · ¿le sirve hoy? | 5 | 0 |
| le queda bien · ¿qué le queda mejor? | 6 | 0 |
| le parece bien · si le parece | 3 | 0 |
| para no darlo por hecho | 9 | 0 |
| mi registro / tu registro / registro marca | 26 | 0 |
| interrupción / interrumpirle · lo inoportuno | 42 | 0 |
| ser breve / con toda atención | 2 | 0 |
| cuenta protegida / conserva el avance | 1 | 0 |
| recorro esta zona | 7 | 0 |
| acomod* | 47 | 5 (todas dentro de prohibiciones que ya existían) |
| opciones / alternativas ofrecidas en cierres sin autorización del PAX | 14 | 0 |
| «registrar», «dar salida» como léxico del oficio | 6 | 0 |

- **Se quitó una contradicción de fondo:** la [LEY] prohibía ofrecer
  salidas sin el bloque del PAX, pero los cierres ordenaban «platicar qué
  opciones hay» y «revisar juntos qué se puede hacer». De ahí salían
  «alternativa» y «de otra manera». Ahora los cierres ofrecen pasar por su
  abono o resolverle dudas de su cuenta; con el bloque del PAX se sigue
  nombrando lo autorizado.
- **Si alguna de esas frases se cuela en un mensaje**, la revisión del
  servidor la marca como crítica y la segunda vuelta la corrige (lista
  `FRASES_AJENAS_AL_GESTOR` en `ia-guardrail.js`, 14 entradas).
- El léxico del oficio queda en: abonar, cubrir, ponerse al corriente,
  pasar a recibir su abono, el pago requerido.
- 79 ejemplos de mensaje reescritos, cada uno con la misma medida.

Antes → después (literal):

- Palanca: «Apóyate sobre todo en quitarle el peso de encima: dejarlo
  resuelto es dejar de pensarlo cada semana.» → «Apóyate sobre todo en el
  alivio de quedar al corriente: lo que sigue es solo su pago normal.»
- Cierre: «…puedes pasar por su abono si le sirve, o platicar qué opciones
  hay si algo se le complicó…» → «…puedes pasar por su abono o resolverle
  las dudas que tenga de su cuenta; que decida él y te avise.»
- Apertura: «…seguidos de que sigues siendo el mismo de la vez pasada…» →
  «Abre con el saludo y su nombre y sigue con cómo está hoy su cuenta, en
  pocas palabras; quién eres y de qué cuenta se cuelgan de esa misma frase.»
- Ejemplo: «…Una disculpa por interrumpirle, ¿le queda bien que pase hoy a
  su domicilio?» → «…Una disculpa por escribirle, ¿puedo pasar hoy a su
  domicilio?»

## Detalles que conviene saber

- **Palabras nuevas que conviene que Angel vea**, porque sustituyen a las
  quitadas: «Perdone la molestia» / «Una disculpa por escribirle» (en vez
  de «interrupción», sube de 14 a 24), «en mi reporte» y «lo que a ti te
  aparece» (en vez de «mi registro»). Si alguna tampoco va, se agrega a la
  lista.
- **Pendiente de su decisión:** `EXTENSIONES_IA` (tabla protegida, no se
  tocó). Su versión «detallado» pide «explicar el contexto y las opciones
  de pago» y «explicarle cómo va su cuenta», que choca con la regla del PAX
  y con «explicarle su situación es reclamar».
- **Corregido de paso** (contradicciones con reglas que ya existían): un
  ejemplo que se adjudicaba la cuenta («la sigo llevando yo»), promesas de
  «cuenta tranquila / sin nadie encima», «te ajustas tú en horario, forma y
  cantidad», «la visita semanal» y ejemplos que ofrecían «hoy o mañana».
- **Lo que esta versión NO cambia:** el tamaño y la forma del prompt (sigue
  en ~16,000 caracteres), ni el objetivo. Eso es el paso siguiente del plan:
  el objetivo «que hoy entre un abono, aunque sea parcial» adaptado a quien
  no contesta, a quien no puede y a quien le molesta, comparado a ciegas por
  Angel en una página del teléfono.
- **Va en el servidor:** llega a todos al desplegar Netlify con el merge. El
  APK nuevo solo actualiza el respaldo del teléfono.

## Cómo se comprobó

- `herramientas/lexico-gestor.mjs` (nueva, en el CI): arma 1,422 prompts
  reales de todos los tipos (cobranza en todas sus situaciones, ficha,
  recado, número libre, negociación, negociación directa, legal, Centro de
  envío) y falla si una frase de la lista aparece fuera de una prohibición;
  comprueba que el guardrail caza cada entrada y los 5 mensajes reales, y
  que ningún cierre ofrece salidas sin PAX. Con negativas: una frase
  plantada, una entrada quitada o una salida plantada la ponen roja. Sobre
  el código de la v421 da 113 problemas.
- Todas las herramientas de mensajes en verde. `auditar-prompts` cambió su
  lista de líneas fijas permitidas (la línea vieja ya no existe).
- Fallos que ya había: `frases-dictadas` baja de 9 a 7 (desaparecen «si le
  parece» y «si gusta puedo…»); `variedad-real` sigue en 3;
  `matriz-prompts` 54 → 56 (depende del sorteo, 50–61);
  `final-en-el-telefono` 27 → 30 (compara byte por byte contra un commit
  viejo; cualquier cambio de léxico la mueve).
- `compilar-local.py` en verde (4.0 min), con el paso nuevo del CI y todas las JUnit.

## Qué cambió

| Archivo | Qué |
|---|---|
| `www/ia-nucleo.js` · `ia-nucleo-neg.js` · `ia-nucleo-dir.js` · `ia-entrada.js` | Instrucciones y ejemplos reescritos sin las frases; cierres sin salidas sin PAX; léxico del oficio |
| `www/ia-guardrail.js` | `FRASES_AJENAS_AL_GESTOR` y su revisión (crítica → segunda vuelta) |
| `herramientas/lexico-gestor.mjs` | Nueva |
| `herramientas/auditar-prompts.mjs` | Lista de líneas fijas al día |
| `.github/workflows/build-apk.yml` | Paso «Validar el léxico del gestor» |
| `MAPA-DE-LA-APP.md` | La lista y la herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v422 |
