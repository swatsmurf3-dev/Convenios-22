# Evaluación real de mensajes de Conv·AU

**Veredicto: mejora parcial; el PR #60 todavía no demuestra suficiente diversidad ni fidelidad para integrarse.**

Se obtuvieron **42 respuestas de `gemini-3.5-flash-lite`**, 21 por entorno, sin errores HTTP ni respuestas del banco. Se revisó el texto final que recibiría el gestor. Que el servidor marcara una revisión como aprobada no significó que el mensaje fuera bueno: varias salidas mantuvieron observaciones o añadieron afirmaciones que los datos no acreditaban.

## Ejecución y alcance

- Inicio: `2026-10-20T05:40:44.732Z`; fin: `2026-10-20T05:41:36.928Z` (19 de octubre por la noche en Ciudad de México).
- Producción: `https://magenta-chaja-f4a2b0.netlify.app`.
- Preview: `https://deploy-preview-60--magenta-chaja-f4a2b0.netlify.app`, PR #60, código evaluado `4144062b57619d77d7471fb8c3ea31b07056385e`.
- La referencia de `main` consultada era `1e2602583a9c7d7ad69b790a8e73326bb81ad647`. La API de producción no devuelve su SHA; esta comparación identifica la URL y la respuesta observada, sin dar por verificada la identidad exacta de su despliegue.
- Los dos sitios recibieron los mismos datos ficticios por pares. Se usó el contrato `crudo` del APK y se aplicó `memoriaEscrita` entre versiones. Regenerar no se trató como un envío.
- Cinco versiones por entorno para Normal, Detallado y Pago sugerido; una por entorno para seis casos sensibles. Un solo cliente ficticio, requerido $1,250 y sugerido $740.
- No se envió WhatsApp ni se escribió Firebase. Tampoco se probó la interfaz de la APK.
- **Límite de reloj:** el fixture suministró una hora de gestor fija, pero la redacción tomó la franja nocturna actual del servidor en ambos sitios. Las respuestas hablaron de mañana. La prueba sirve para comparar el texto en esa franja; no acredita la corrección del calendario ni otras horas del día.

## Lo que sí mejoró

1. En Normal, producción solicitó comprobante en **5/5** versiones; el preview en **0/5**. Se comprobó que el nuevo plan puede eliminar ese recorrido.
2. En Detallado, producción solicitó comprobante en **5/5**; el preview en **2/5**, coherente con las versiones centradas en verificar.
3. El preview utilizó cuatro IDs de plan en cada serie de cinco y conservó los tres recientes. No volvió al ciclo corto que provocaba la memoria anterior.
4. En las muestras revisadas se conservaron $1,250 y $740 según el caso. Con cifras ocultas no apareció dinero. Con veto de visita no se ofreció domicilio. Al reportar pago se pidió comprobante y no dinero.

## Diversidad del cuerpo

Se eliminaron identificación, despedida y literales obligatorios con `cuerpoParaCalcoIA`; se normalizaron nombres, cifras y puntuación. Cada promedio compara los diez pares posibles dentro de las cinco versiones del mismo entorno y escenario. Menor Jaccard indica menos coincidencia textual, no necesariamente mejor argumento.

| Caso | Jaccard de palabras, producción | Preview | Lectura de esta muestra |
|---|---:|---:|---|
| Normal | 0.452 | 0.486 | El preview comparte más vocabulario. |
| Detallado | 0.439 | 0.349 | Comparte menos palabras, pero aparecen relleno y afirmaciones no acreditadas. |
| Sugerido | 0.379 | 0.443 | El preview comparte más vocabulario y conserva el mismo recorrido. |

| Caso | Jaccard de secuencias de cinco palabras, producción | Preview |
|---|---:|---:|
| Normal | 0.053 | 0.124 |
| Detallado | 0.032 | 0.060 |
| Sugerido | 0.031 | 0.052 |

No hubo cuerpos normalizados exactamente idénticos dentro de esas series, pero las secuencias de palabras se repitieron más en el preview en los tres escenarios. Cuatro IDs diferentes no produjeron cuatro argumentos claramente diferentes: predominó cuenta pendiente → confirmar pago de mañana → ofrecimiento domiciliario.

## Problemas observados

### 1. Se detecta la repetición, pero el texto se entrega de todos modos

En `normal/preview/2` el diagnóstico incluyó:

> Ya se lo dijiste igual en otro mensaje («si mañana le es posible realizar el pago correspondiente»).

En `sugerido/preview/4` volvió a ocurrir con «si ya realizó su depósito le pido que me…». En ambos casos el reparador rebajó el problema a una observación de forma. El servidor terminó con `revisionOk: true`.

La corrección del comparador funciona, pero la política final todavía acepta el defecto que «Otra versión» intenta resolver. Ambos entornos tuvieron 7/21 mensajes con avisos y 3/21 entregados tras relajar observaciones; en el preview dos de esos avisos incluyeron repetición de un mensaje anterior.

### 2. Detallado añade contexto inexistente

En `detallado/preview/2` apareció:

> …corresponde al día que tenemos acreditado para resolver esta situación pendiente en el sistema sin generar más contratiempos con su crédito.

En `detallado/preview/3`:

> …el cual corresponde al plazo que tenemos registrado para solucionar el adeudo actual sin mayores complicaciones en su registro.

El caso tenía monto, atraso y día de pago; **no tenía ese plazo ni un compromiso acordado**. La palabra «compromiso» también apareció de manera ambigua en otras versiones. Estas salidas pasaron la revisión del servidor.

### 3. La voz sigue siendo burocrática en varias versiones

El preview escribió «registro por atender», «revisemos este compromiso», «actualizar su expediente» y «coordinar el registro de este periodo en el sistema». Son frases que agregan volumen sin aclarar qué necesita responder el cliente. Algunas además describen procedimientos internos que la entrada no acredita.

En Detallado, la longitud media fue casi igual: 96.8 palabras en producción y 95.2 en preview. La diferencia no fue un desarrollo consistentemente más útil.

### 4. Pago sugerido conserva la cifra pero no demuestra otro argumento

Las cinco versiones del preview mantuvieron los $740. También mantuvieron casi siempre el mismo desarrollo: registro de la cuenta → pago sugerido → comprobante si pagó → pago de mañana si no → recepción a domicilio. Cambiaron los IDs y las expresiones, pero la diferencia útil para el gestor fue limitada.

### 5. Los casos sensibles son controles iniciales

| Caso dirigido | Observación en las dos muestras |
|---|---|
| Veto de visita + Alta | Sin ofrecimiento domiciliario; el preview resultó más imperativo («asegúrese de efectuar su pago»). |
| Cifras ocultas | Sin importes monetarios; conservaron 12 días de atraso. |
| Pago reportado | Solicitud de comprobante sin nuevo cobro; misma salida en ambos sitios. |
| Pago incierto + Alta | Conservó los dos caminos; el preview añadió una referencia imprecisa al «pasado lunes». |
| Saber qué pasó | Pregunta sobre lo ocurrido sin exigir pago; misma salida en ambos sitios. |
| Campaña | Conservó $900 y $1,250 y la estructura de campaña. La explicación de moratorios/intereses procede de reglas fijas del motor, no de condiciones adicionales en la oferta del fixture; su autorización debe comprobarse por separado. |

Una muestra por caso sensible no demuestra compatibilidad completa ni sustituye la matriz offline.

## Ajustes necesarios antes de integrar

1. Cuando se pide otra versión, la repetición detectada no debe contarse como una generación diversa aprobada. Separar ese resultado de una corrección meramente cosmética y aplicar una regeneración acotada con otro desarrollo admisible.
2. Hacer que el plan controle el desarrollo observable del cuerpo. Eliminar instrucciones y ejemplos que lo vuelven a llevar al mismo recorrido. Si los datos solo permiten uno o dos argumentos válidos, reconocer ese límite en lugar de rellenar.
3. Permitir «plazo registrado» o «quedamos» solo con un acuerdo verificable. Distinguir un dato de día de pago de una promesa o una fecha límite acordada.
4. Ajustar Detallado al material disponible: una longitud mínima rígida está favoreciendo frases administrativas y contexto inventado.
5. Repetir la comparación tras esos ajustes, con varios clientes ficticios, distintas horas y revisión humana de cuerpos completos.

Esta evaluación no modifica el motor ni autoriza un merge. El PR debe permanecer en borrador hasta demostrar una mejora útil con mensajes reales.

## Evidencia

- [Resultados completos y mensajes finales](resultados.json)
- [Resumen numérico](resumen.json)
- [Script reproducible](../../herramientas/evaluacion-real-cobranza.mjs)
