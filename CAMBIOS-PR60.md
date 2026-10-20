# PR #60 · Correcciones de variedad en cobranza

> **Se retiró en la v483.** Angel (20-oct): «Revisa los mensajes, los modifiqué y creo los empeoré».
> El motor de mensajes volvió a la v481; este archivo queda como registro. Ver `CAMBIOS-v483.md`.

El generador podía eliminar las peticiones del mensaje anterior antes de compararlas, imponer dos órdenes contradictorios al cuerpo y volver a pedir comprobante desde las instrucciones de Detallado. Además, el selector evitaba tres planes anteriores mientras la memoria de la aplicación solo conservaba dos vueltas.

## Comportamiento corregido

- Las cláusulas de comprobante y pago siguen disponibles para detectar repetición. El saludo, la presentación, la despedida y la oferta domiciliaria fija mantienen su tratamiento propio.
- La generación recibe la redacción anterior también al pedir otra versión de un primer contacto. Se aclara que puede ser un borrador, sin atribuir envío ni respuesta.
- El plan define el orden del cuerpo libre y el tono conserva su firmeza. Ofertas, sugeridos, acuerdos, fechas y situaciones con secuencia propia mantienen sus restricciones.
- Una sola decisión del plan gobierna si corresponde pedir comprobante. Detallado y los apoyos del argumento respetan esa decisión.
- La palanca `gestor-gestion:` acumula los tres planes recientes. Lee el formato anterior y el acumulado sin duplicar el solapamiento de dos vueltas. No cambia el formato general de memoria de la app ni las rutas de negociación o recados.
- Las ofertas de regularización también se excluyen del plan libre cuando requieren la secuencia de campaña.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Comparación del cuerpo, referencia al borrador, prioridad del plan y Detallado coherente. |
| `netlify/lib/estrategias-cobranza.mjs` | Historial acumulado, decisión de comprobante y exclusión de campañas. |
| `herramientas/regresion-variedad-cobranza.mjs` | Reproducciones con el ensamblador y almacenamiento reales, incluidos contratos de importes y veto de visita. |
| `herramientas/tono-presion.mjs` | Comprueba la firmeza con orden libre y conserva controles de los órdenes específicos. |
| `herramientas/ejemplos-angel.mjs` | Comprueba la conservación de las peticiones anteriores y la nueva referencia neutral a borradores. |
| `herramientas/campana-v478.mjs` y `herramientas/campana-v481.mjs` | Aíslan los interruptores de la comparación histórica y comprueban que el caso sin oferta respete su decisión de comprobante. |
| `herramientas/cobranza-netlify-real.mjs` | Cinco generaciones con memoria acotada y borrador anterior; exige Gemini real y revisión aprobada, rechaza cuerpos normalizados idénticos y reporta similitud del cuerpo. |
| `.github/workflows/pruebas-cobranza.yml` | Ejecuta las regresiones en PRs; amplía las rutas vigiladas. El sondeo manual acepta URL de preview y su fallo ya no se ignora. |

## Validación

Las nuevas regresiones detectaron fallos antes de corregir el código. Se comprobó la rotación mediante `palancasConVueltaIA` y `palancasDesdeIA`, con doce generaciones por combinación de tono y extensión.

Pasaron localmente las matrices de 1,080 combinaciones de chips, 1,575 combinaciones de argumentos y 1,440 planes; también las pruebas de presión, requerido, ejemplos, integridad de cifras, cierre y reparación. Las regresiones del cuerpo y contratos se comprueban además con `CONVAU_GESTIONES=apagado`.

No se modificó `www/` ni Kotlin. Este ajuste de servidor no constituye una nueva versión del APK. El interruptor `CONVAU_GESTIONES=apagado` desactiva los planes; las correcciones del comparador de mensajes anteriores permanecen.

## Primera evaluación real y segunda corrección

La primera comparación produjo 42 respuestas reales y mostró una mejora parcial. Los textos y los bloqueos están en `evaluaciones/cobranza-20261020/EVALUACION_REAL.md`; no se sustituye esa evidencia.

La segunda corrección responde a esos hallazgos:

- Las secuencias de nueve palabras del cuerpo anterior se conservan como restricciones que la reparación no rebaja a avisos. Se exentan los datos y literales obligatorios. La corrección pide reconstruir el cuerpo completo y conserva el presupuesto máximo de tres intentos y 8.5 segundos.
- Se impide atribuir plazos registrados o promesas que no están documentados. El día semanal de pago se distingue de un acuerdo. Los acuerdos literales y las ofertas con vigencia explícita mantienen su tratamiento.
- Cada plan indica una apertura y una secuencia concreta. La oración literal del sugerido permanece, pero su posición no fuerza al resto del cuerpo. El plan de continuidad se reserva para seguimientos. La selección retoma el ciclo después del último plan para recorrer todos los compatibles; no se limita a reutilizar siempre cuatro.
- El comprobante deja de ser automático por seleccionar un monto sugerido. Se mantiene cuando lo exige el caso, la nota, Alta o el plan de verificación.
- Detallado permite más desarrollo sin elevar el mínimo de Normal. El largo toma en cuenta las oraciones obligatorias y el día de pago; no exige dos apoyos cuando no hay información para ellos.
- Las regresiones nuevas fallan sobre el código anterior y pasan con la corrección. Las pruebas históricas se actualizan para comprobar las cifras y condiciones sin exigir el orden y el relleno retirados; el simulador usa una redacción propia al corregir un calco.

| Archivo de esta segunda corrección | Finalidad |
|---|---|
| `netlify/lib/estrategias-cobranza.mjs` | Apertura y desarrollo por plan, selección compatible y comprobante. |
| `netlify/lib/prompt-gestor.mjs` | Restricciones de variedad y fidelidad, longitud según material, prioridad del plan. |
| `netlify/functions/armar-prompt.mjs` | Reconstrucción del cuerpo cuando la corrección detecta repetición. |
| `herramientas/regresion-variedad-cobranza.mjs` | Casos observados de repetición relajada y plazos inventados, además de controles válidos. |
| `herramientas/tono-presion.mjs`, `herramientas/ejemplos-angel.mjs`, `herramientas/cobro-v464.mjs` | Verificación de tono, datos, reparación y extensión con las reglas actuales. |
| `herramientas/evaluacion-real-cobranza.mjs` | Comparación reproducible de tres clientes ficticios, cinco series y seis casos dirigidos. |

La comparación intermedia (`52f6dd0`) produjo 62 respuestas reales sin respaldo. Mostró aperturas diferentes y ningún plazo inventado de los detectados antes, pero permitió una oración de sugerido mal pegada, una etiqueta de saldo ambigua y errores de redacción. La corrección adicional exige la oración independiente del sugerido, distingue el pago requerido del saldo total y aclara quién realiza o recibe el pago. La corrección del acento de «que realicé su pago» conserva el sentido de la petición.

La comparación completa posterior tuvo 62 respuestas y cinco planes distintos por serie. Detectó un sugerido mal separado; se precisó su corrección y se obtuvieron otras diez respuestas reales, con 5/5 versiones del preview aprobadas y la oración separada. El seguimiento suma 134 respuestas reales. Evidencia y límites: [EVALUACION_SEGUIMIENTO.md](evaluaciones/cobranza-20261020-r3/EVALUACION_SEGUIMIENTO.md). Un `revisionOk` o un ID de plan diferente no bastan para afirmar que mejoró la variedad. La actualización se mantiene en el PR; no fusiona ni publica en producción.

## Pulido del tono Suave

Suave añadía una pregunta genérica sobre pagar hoy a planes que ya pedían un horario, un aviso o una confirmación. En Detallado, algunos apoyos empujaban a justificar la respuesta con frases administrativas.

- El matiz de Suave adapta cada plan a una petición cordial, conservando su acción y el importe completo.
- Se evita añadir otra pregunta de disponibilidad cuando el plan ya tiene una petición. Detallado no obliga a explicar para qué sirve la respuesta.
- Se revisa la duplicación de «hoy» dentro de una misma oración y las justificaciones de estatus o seguimiento adecuado. Los literales obligatorios conservan sus exenciones.
- El día, la nota, el acuerdo, el sugerido y el veto de visita mantienen sus restricciones. No se agregan plazos, parcialidades ni saludos personales que el gestor descartó.
- Pasaron 36 regresiones con planes y 18 sin ellos. Las nuevas reproducciones fallan en `07299d4` y pasan con el pulido. La comparación de 66 casos encontró 24 cambios, todos en tono efectivo Suave; los otros 42 quedaron idénticos. Con `CONVAU_TONO=apagado`, los 66 quedaron idénticos.

La primera prueba real mostró una petición diluida («revisar la cuenta» en lugar de pedir el pago), fórmulas como «invitarla a realizar» y una repetición de «hoy» que persistió tras reparar. Se conservaron sus textos y se ajustaron el desarrollo y la corrección específica de Suave. La acción de pago no se rebaja a un aviso de estilo; las preferencias de redacción mantienen la política vigente de reparación. El recolector guarda el archivo de forma atómica y comprueba el conteo final. Una segunda tanda de 52 respuestas reales detectó dos versiones de sugerido sin petición y un «le queda bien» que el propio validador prohibía: se exige la acción de pago en los planes de sugerido que la requieren y se elimina esa contradicción de la pauta de horario. La comprobación acepta expresiones habituales como «el pago que le solicito» y «dejar cubierto su pago». El modelo simulado también conserva la petición al reescribir el sugerido, en vez de quedarse solo con el dato de la cuenta.

La evaluación real de este pulido se compara con el despliegue fijo de `07299d4`, conserva textos completos y usa únicamente clientes ficticios. No se fusiona el PR ni se publica en producción.

El control completo posterior conservó 52 respuestas reales. Una versión de sugerido prometió dejar la cuenta al corriente: se agregó una restricción de fondo contra esa regularización no autorizada y se repite la serie de sugerido. Los avisos de forma restantes se documentan; no se presentan como corregidos por tener revisión aprobada.

La primera repetición de sugerido tuvo 4/5 versiones del preview aprobadas y ninguna promesa de dejar al corriente. La salida restante sí pidió el pago mediante «realizando», pero la comprobación de acción no reconocía ese gerundio. Se amplían las formas válidas con una reproducción de esa salida, sin rebajar el importe ni aceptar que la visita sustituya pedir el pago.

El último control conserva diez respuestas reales y 5/5 versiones del preview aprobadas, sin respaldo. La comparación completa anterior conserva otras 52 respuestas. Se documentan los avisos y los límites de naturalidad, incluida una referencia condicional a ponerse al corriente. Informe y textos: [EVALUACION_SUAVE.md](evaluaciones/cobranza-20261020-suave-r5/EVALUACION_SUAVE.md). No se modificó producción.
