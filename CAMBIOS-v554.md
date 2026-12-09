# v554 · El motor del cobro: cada caso con su prompt

Angel (9-dic), con una campaña que escribió la v531: «No funciona, se supone que debería ser los mensajes como en mis
conversaciones que analizaste, bien detallados, explicados las campañas, visuales y debía ser un prompt para diferentes
mensajes. Pero solo es una plantilla».

Es el paso 1 de `PLAN-MOTOR.md`: todo en el servidor (Firebase y Netlify), sin APK.

## Qué pasaba

- **El caso lo decidían los chips.** La campaña entraba si la caja de la oferta traía una; el abono, solo con el chip
  «💵 Abono parcial» o la nota. Nada miraba si la campaña convenía, cuántos pagos debía o lo que él dijo en su chat.
- **La campaña de la v531 no escribía como tus mensajes del 4-dic:**
  - solo párrafos, sin la lista ✅ ni la cifra en su línea;
  - el ahorro contra el sugerido, «mientras siga disponible» y por qué sale en menos (moratorios, intereses);
  - y la misma explicación con las mismas partes en cada cliente: por eso se veía como plantilla.
- **Se perdía sin avisar** (PLAN-MOTOR §1):
  - tus «Líneas exactas»: el prompt maestro no las usaba;
  - con «Incluir cifras» apagado se colaban el sugerido guardado y el último abono;
  - el número libre no recordaba sus estrategias: las buscaba y las guardaba en la memoria de la ficha.

## Qué cambia para el gestor

**1. JS detecta el caso, y la línea gris dice cuál y por qué.**
Pasa en el cobro al deudor del prompt maestro: Visita hoy y «No sé si ya pagó», en la ficha y en el número libre, con
Automático o Abono parcial. Los casos, en este orden:
- **Compromiso:** tiene un compromiso de pago pendiente que todavía no llega. El mensaje lo confirma; si es otro día, no
  le pide el pago hoy. La campaña no va.
- **Campaña** (la de la caja de la oferta):
  - abajo de su requerido, siempre;
  - arriba, solo hasta una sexta parte de su requerido (16% sí, 17% no), como la ofreciste el 4-dic;
  - si pasa de ahí, no va: su pago, con puerta.
- **Su sugerido:** solo si lo escoges tú con el chip.
- **Un abono:** con el chip «💵 Abono parcial», tu nota («solo puede una parte», «no le alcanza») o lo que él dijo en su
  chat de los últimos 14 días («no tengo el completo», «le puedo dar 400»). Nunca abajo de lo que acepta la PAX en
  «Pago de otra cantidad»: el 20% de su requerido, hacia arriba, y nunca menos de $50 (calculado).
- **Su pago, con puerta:** debe más de un pago (su requerido pasa de 1.5 veces su semanal; sin su semanal, 8 días o más).
  Pide su requerido y le deja abierto que te proponga una cantidad si hoy no puede completo, para revisarla. No es un
  arreglo aprobado.
- **Su pago:** debe un solo pago. Pide su requerido.

En la línea gris, por ejemplo (cifras inventadas):
- «caso: Campaña de $990 (de la caja de la oferta): $190 menos que su requerido · pide $990»
- «caso: Campaña de $1,240 (de la caja de la oferta): $70 más que su requerido (5%) · pide $1,240»
- «caso: La campaña de $900 pasa de su requerido ($700) por 29%: no va · Su pago, con puerta: debe 2.8 pagos · pide $700»
- «caso: Un abono: en su chat el 2 de diciembre ofreció $400 · pide $400»
- «caso: Compromiso del viernes 12 de diciembre ($600), pendiente: lo confirma · no pide pago hoy»

Si no estás de acuerdo, cambias el chip o la nota y vuelves a escribir: tus chips y tu nota mandan.

**2. Se escribe como tus mensajes del 4-dic.** Un solo prompt, sin ejemplos ni frases para copiar, en su orden:
1. el saludo con su nombre y 👋, en su línea; quién eres y por qué le escribes;
2. la cifra en su línea, en negritas, con 💰 (con campaña, 💰 o 🔥);
3. con campaña, la diferencia con su requerido («$190 menos» o «$70 adicionales»), lo que consigue con ✅ (su cuenta al
   corriente y su siguiente pago semanal cubierto por adelantado) y por qué le conviene con 📌 o 🎯; sin campaña, por qué
   le conviene, y la puerta si va;
4. cómo se aplica (tú registras su pago desde tu dispositivo; con campaña, también la seleccionas) y tu visita con 🏠;
5. tu recomendación, si la hay;
6. una sola pregunta sobre lo que pide, con su nombre y 🤝, sin preguntar la hora ni el día.

Las palabras, la razón, la recomendación y la pregunta las escribe el modelo para cada cliente. Detallado mide como tus
mensajes (unos 900 caracteres); el tope es 1,200, con la cifra en los primeros 768 (WhatsApp esconde lo demás tras «Leer
más»).

**3. Con campaña, lo que dicen tus mensajes.** Se compara con su requerido, no con el sugerido. Sin «mientras siga
disponible» y sin explicar por qué sale en menos. El pago lo recibes tú: nunca en tienda, sucursal, depósito ni
transferencia.

**4. Sin campaña, el sugerido no se ofrece.** Si el modelo lo nombra, es solo para que sepa que no lo necesita.

**5. Lo que se perdía, ya no.**
- Tus «Líneas exactas» mandan sobre la Extensión. Si salen otras, la revisión lo anota como calidad.
- Con «Incluir cifras» apagado no va ninguna cifra tuya ni del banco: tampoco el sugerido guardado, el último abono ni
  los pagos en números. La campaña de la PAX sí va.
- El número libre recuerda sus estrategias en su propia memoria (`iaVar:dir`).

**6. Sin APK.** Entra al servidor con el merge (`deploy-firebase.yml` y Netlify). El APK que sale del merge trae lo
mismo, pero el teléfono no cambia: con el APK de antes ya escribe el motor.

## Interruptor

| Interruptor | Dónde | En `apagado` |
|---|---|---|
| `MOTOR` (`CONVAU_MOTOR=apagado`) | Servidor: variable de GitHub (Firebase, y correr `deploy-firebase.yml`) y variable de Netlify | La v531 y la v530 tal cual: el caso lo deciden los chips, la campaña con `SISTEMA_CAMPANA` y sin campaña el negociador. Comprobado byte por byte contra la versión de antes |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `netlify/lib/motor.mjs` (nuevo) | Puro, sin imports del servidor. `detectarCaso`: el caso, lo que se pide y la línea gris, con los cortes del 4-dic en `CORTES` (sexta parte, 1.5 veces su semanal, 8 días, 20% y $50, 14 días del chat). Las señales del abono: `notaDiceParte`, `chatDiceParte`, `cantidadesDe`. `compromisoPendiente` y `seguidosSinRespuesta` (dónde va con él). `sistemaMotor`: el prompt (LOS HECHOS del caso, EL CASO, la ESTRATEGIA, CÓMO LO ESCRIBES, LOS CHIPS, LA FORMA, LA CONVERSACIÓN, LO YA USADO). `bloqueDatosMotor`, `cifrasMotor` y `otrasMotor`: los DATOS y las cifras que la revisión deja pasar |
| `netlify/lib/prompt-maestro.mjs` | Con el motor: `datosDelMotor` (EL CASO en los DATOS; sin cifras con «Incluir cifras» apagado), `dondeVaMotor`, sin PLAN de JS, `gestor.maestro` con lo que revisa el motor (`motor`, `caso`, `tipoCaso`, `diferencia`, `signo`, `minimo`, `ofrecio`, `lineas`), `limpiarMotor` (la forma de WhatsApp) y la memoria: `variedadDelMotor` guarda la estrategia en la clave de su pantalla y la apertura sin el saludo ni la presentación (`aperturaDelMotor`) |
| `www/ia-guardrail.js` | `vGestorMaestro` con `g.maestro.motor`. Obligatorias: con campaña, la diferencia con su signo, el pago en persona y cómo se aplica; sin campaña, que su siguiente pago no queda cubierto y que el sugerido no se ofrece. De forma (con aviso tras las vueltas): 1,200 caracteres, etiquetas, la cifra después de los 768, «siga disponible», moratorios o intereses. Calidad: pregunta el momento, falta la diferencia, lo que consigue o la puerta, las líneas pedidas y Detallado corto |
| `www/ia-salida.js` | El renglón `caso:` en el diagnóstico y en la línea del número libre; la ESTRATEGIA «(motor)» |
| `netlify/functions/armar-prompt.mjs` | Escribe la memoria del motor con `variedadDelMotor` |

**Lo que limpia el código, siempre igual y sin otra vuelta** (`limpiarMotor`):
- la ESTRATEGIA y las etiquetas como `<text>`;
- `**` → `*`;
- las viñetas → ✅;
- los emojis que no son los del prompt o que sobran.

**Lo que arregla** (la ronda con el modelo real):
- un 👋 o un 🤝 a media línea cierra su renglón;
- 💰 🔥 📌 🎯 🏠 tras un punto, y ✅ antes de una mayúscula, abren el suyo;
- la pregunta del final sin su «?»;
- la cifra sin $ o con un signo de más («*687*», «?$399», «${379}»).

## Cómo se comprobó

**`herramientas/motor-casos.mjs`: 117 comprobaciones, todo bien.** Va al CI en su propio paso, después del de OpenAI,
con `--sin-historia` (116: sin la comparación con git).
- **A · el detector:** cada fila y los cortes en sus bordes (16% y 17%, 1.5 veces su semanal, 7 y 8 días, el 20% y los
  $50).
- **B · las señales:** la nota, el chat de 14 días, las cantidades sin horas, fechas ni teléfonos.
- **C · el prompt por el handler:** cada caso con sus hechos, sin frases para copiar ni lo que caza la revisión.
- **D · la limpieza:** cada arreglo de la ronda real.
- **E · la revisión:** con sus negativas.
- **F · el recorrido por armar-prompt con el modelo simulado:**
  - la memoria (`iaVar:dir` en el número libre, la apertura sin saludo);
  - la línea gris;
  - la corrección;
  - lo de forma que queda tras las vueltas;
  - la tienda como fondo.
- **G · el interruptor:** apagado, los prompts y lo entregado son byte por byte los de la versión de antes, con la
  historia de git.

**Prueba negativa:** sin el arreglo de la memoria, falla la de la apertura. Cada arreglo de la limpieza tiene su prueba
con el texto roto que dio la ronda real.

**Ronda con el modelo real:** 4 jornadas de 16 clientes inventados (nunca reales). Por el gemini-proxy de producción,
con `gemini-3.5-flash-lite` (`herramientas/maestro-real.mjs`):

| Ronda | Limpios | Corregidos | Banco | Mediana | Máx | Qué se arregló después |
|---|---|---|---|---|---|---|
| 1 | 14 | 1 (+1 marcado) | 0 | 1,378 ms | 3,766 ms | El 👋 a media línea pegaba el saludo con la presentación; faltaba el «?» antes del 🤝; cifras sin $ o con basura; la razón que daba el prompt salía copiada en 11 de 16, y también «la pregunta de su decisión» y «en su lugar» |
| 2 | 14 | 2 | 0 | 1,509 ms | 2,769 ms | «?$399» y «${$2,662}»; lo del sugerido («no necesita tomarlo como referencia», como lo daba el prompt) en 5 de 10 sin campaña: tú lo dijiste en 1 de 3 |
| 3 | 15 | 1 | 0 | 1,411 ms | 3,886 ms | El sugerido, en ninguno; «Lo que pides» del prompt copiado una vez, de tú |
| 4 | 12 | 4 | 0 | 1,620 ms | 3,658 ms | Las 4 correcciones, del modelo: razones inventadas para la visita (2), la visita con la nota que no la quiere, y el comprobante que faltó |

- Desde la ronda 2: el saludo en su línea, la lista ✅ con campaña y la pregunta con su «?» (y 🤝 casi siempre); desde
  la 3, ninguna cifra con basura. En las 4: la cifra en negritas, 0 banco y todo debajo de los 8,5 s.
- **Lo que el modelo chico todavía repite** (es calidad, no pide otra vuelta):
  - «le escribo para revisar el estado de su crédito» en 7 de 10 sin campaña;
  - «¿Le parece bien…?» en 3 a 5 de 16;
  - casi no usa el contexto del cliente.
- «Planes distintos» no aplica: el motor no tiene PLAN.
- «Aperturas distintas» mide el primer renglón: el saludo, que el motor deja fijo a propósito. Subió de 5 a 11 en la
  ronda 4 porque el modelo saludó con «don …», que la herramienta no cambia por NOMBRE. No es que variara más.

**Los demás validadores:**
- Los 44 de JS que llama `build-apk.yml`, en verde con el código final.
- Pasan `pasos-del-ci.py` y `node --check`.
- `openai.mjs` y `prompt-maestro.mjs` prueban la v531 con el motor apagado (`CONVAU_MOTOR=apagado` en su cabecera).
- `entrada-cruda.mjs` cuenta aparte los casos con compromiso pendiente: con el motor, sus prompts difieren a propósito.

**`herramientas/compilar-local.py`: todo en verde en 7.5 min.**
- Los 90 pasos del workflow, hasta el APK firmado.
- «Verificar integridad del APK» pasó.
- El motor y su paso del CI ya iban. Después solo se tocaron el JS del motor, la revisión, su prueba y la
  documentación; los 44 validadores y `motor-casos.mjs` volvieron a pasar con eso.

**Lo que no se pudo probar aquí: OpenAI**, que es quien escribe en producción para tus cuentas. Aquí no hay llave (401).
Con el merge, en tu teléfono:
1. abre un cliente con campaña en la caja de la oferta y uno sin campaña que deba más de un pago;
2. escribe con Automático y mira la línea gris: «caso: …»;
3. si un mensaje no te gusta, manda la captura con su línea gris. Si algo sale mal de fondo, `CONVAU_MOTOR=apagado`
   regresa a la v531 sin APK.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/motor.mjs` | Nuevo: el detector, las señales, el prompt del motor y sus DATOS; interruptor `MOTOR` |
| `netlify/lib/prompt-maestro.mjs` | `datosDelMotor`, `dondeVaMotor`; sin PLAN con el motor; `gestor.maestro` del motor; `limpiarMotor` y `pesosMotor`; `sinFormulasMaestro({ motor })`; `estrategiasRecientesDe` con su clave; `variedadDelMotor` y `aperturaDelMotor` |
| `netlify/functions/armar-prompt.mjs` | La memoria del motor (`variedadDelMotor`, con el texto entregado) |
| `www/ia-guardrail.js` | La revisión del motor (obligatorias, forma y calidad), `MOTOR_MAX_CARACTERES` y `MOTOR_VISIBLE`; ningún emoji al final cuenta como mensaje cortado |
| `www/ia-salida.js` | `caso:` en el diagnóstico y en la línea del número libre |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v554 |
| `netlify.toml` | `motor.mjs` en `included_files` |
| `herramientas/armar-firebase.mjs` · `.github/workflows/deploy-firebase.yml` | La variable `CONVAU_MOTOR` llega a Firebase |
| `herramientas/motor-casos.mjs` | Nuevo: las 117 comprobaciones y `--matriz` |
| `.github/workflows/build-apk.yml` | Paso «Validar el motor del cobro (motor-casos)» |
| `herramientas/openai.mjs` · `herramientas/prompt-maestro.mjs` | Prueban la v531 con `CONVAU_MOTOR=apagado` |
| `herramientas/entrada-cruda.mjs` | Los casos con compromiso pendiente, aparte (`porCompromiso`) |
| `PLAN-MOTOR.md` | El paso 1, hecho; el encabezado |
| `MAPA-DE-LA-APP.md` | `lib/motor.mjs`, cómo sale un mensaje, su validador y su interruptor |
| `CLAUDE.md` | §11: el motor; §9: `CONVAU_MOTOR` |
| `CAMBIOS-v554.md` | Este archivo |
