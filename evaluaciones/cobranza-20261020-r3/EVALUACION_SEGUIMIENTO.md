# Seguimiento de la calidad de mensajes: PR #60

**Resultado: mejoró la variedad observable y se corrigieron los fallos de repetición relajada, plazos inventados y oración pegada del sugerido. La revisión editorial todavía tiene observaciones; el PR permanece en borrador.**

Esta continuación produjo **134 respuestas reales** de `gemini-3.5-flash-lite`: dos comparaciones de 62 y una prueba dirigida de 10. No hubo errores HTTP ni respuestas del banco. Los resultados anteriores se conservan: no se presenta una prueba fallida como aprobada.

## Qué código se probó

| Ejecución | Código del preview | Alcance |
|---|---|---|
| Intermedia, r2 | `52f6dd0cc41010d302b9e30a5ee57bf5be83a77a` | 62 respuestas; mostró el ciclo de cuatro planes y defectos del sugerido. |
| Comparación completa, r3 | `d8150ed63bdd74b3a2f40f42fecf51f40cc974ed` | 62 respuestas; cinco planes distintos por serie; detectó un sugerido mal separado. |
| Corrección dirigida, r4 | `2c2af5ed76f4b97f6f2c6e528e1fa8e836460c46` | 10 respuestas nuevas; el sugerido del preview pasó en las cinco versiones. |

- Producción: `https://magenta-chaja-f4a2b0.netlify.app`.
- Preview: `https://deploy-preview-60--magenta-chaja-f4a2b0.netlify.app`.
- Los despliegues del preview indicados tuvieron estado exitoso de Netlify. La API de producción no informa su SHA; no se atribuye una identidad exacta a ese despliegue.
- Datos exclusivamente ficticios: tres clientes, importes de $1,250/$740, $820 y $2,300; seis controles dirigidos. Se enviaron los mismos datos por pares a producción y preview, aplicando la memoria devuelta entre versiones.
- Cinco versiones para Normal, Detallado, Sugerido, otra clienta con Suave y otro cliente con Alta. Los controles cubrieron veto de visita, cifras ocultas, pago reportado, pago incierto con Alta, diálogo y campaña.
- No se envió WhatsApp, no se escribió Firebase y no se probó la interfaz del APK.

## Resultado de las comprobaciones

| Comprobación | Resultado observado |
|---|---|
| Rotación del cuerpo | Cinco IDs distintos en las cinco versiones de cada serie de r3; la regresión exige seis distintos usando la memoria acotada real. |
| Repetición aceptada como aviso | No se observó en los previews de r2, r3 ni r4. Las secuencias libres repetidas ahora sobreviven como fallo a la revisión relajada. |
| Plazos registrados inventados de la primera evaluación | No reaparecieron en las muestras nuevas; las regresiones rechazan esas afirmaciones incluso al relajar la revisión. |
| Importes | Se conservaron los importes del contrato en todas las series verificadas. El sugerido fue $740 y no se sustituyó por $1,250. |
| Cifras ocultas y veto de visita | Sin importes monetarios y sin ofrecimiento domiciliario, respectivamente, en los controles. |
| Pago reportado | Se pidió comprobante sin volver a pedir dinero. |
| Sugerido independiente | r3 detectó 1/5 textos del preview como no aprobado. Después de precisar la corrección, r4 produjo 5/5 aprobados con la oración independiente y el mismo importe. |

No se usan los IDs o `revisionOk` como sustitutos de leer el mensaje. En r3 hubo 30/31 aprobados en el preview; la salida del sugerido defectuosa se devolvió marcada porque ese caso no tenía banco. Esa evidencia sigue en los JSON. En r4 hubo 5/5 aprobados en el preview, uno con el aviso genérico de cierre; no se ocultó ese aviso.

## Diferencia en el desarrollo

Para un mismo cliente, las versiones de Normal de r3 empezaron por acciones diferentes:

> ¿A qué hora me puede recibir hoy para atender su pago…?

> Revisé la cuenta… y en este momento me aparece con un atraso…

> ¿Le es posible realizar hoy su pago…?

> Le escribo para evitarle un traslado…

La quinta verificó si el pago ya estaba hecho. No son cinco hechos nuevos: son gestiones diferentes sobre los mismos datos. El día de pago, una oferta o una promesa auténtica siguen limitando lo que puede variar.

## Coincidencia textual y longitud

Se conserva el método de la primera evaluación: cuerpo sin identidad ni literales obligatorios, normalización de nombres, cifras y puntuación; media Jaccard sobre los diez pares de cada serie de cinco. Menor coincidencia de palabras no acredita por sí sola mayor calidad.

| Serie | Ronda | Jaccard, producción | Preview | Palabras medias, producción → preview |
|---|---|---:|---:|---:|
| Normal | r3 | 0.435 | 0.321 | 80.2 → 63.8 |
| Detallado | r3 | 0.394 | 0.348 | 105.4 → 78.8 |
| Sugerido | r4 | 0.383 | 0.206 | 106.4 → 70.8 |
| Suave, otra clienta | r3 | 0.401 | 0.417 | 106.0 → 72.0 |
| Alta, otro cliente | r3 | 0.410 | 0.354 | 108.0 → 84.0 |

En esta muestra, cuatro series redujeron coincidencia de vocabulario; Suave no. Las secuencias de cinco palabras tampoco mejoraron en todas las series: los valores completos están en los resúmenes. Detallado fue más corto porque dejó de perseguir un mínimo superior al de Normal. Su calidad depende del contenido, no de la longitud.

## Correcciones incorporadas

1. Restricciones de repetición del cuerpo que no se convierten en un aviso cosmético. La regeneración por repetición reconstruye el cuerpo, dentro del presupuesto existente de intentos y tiempo.
2. Apertura y secuencia concreta por plan. El ciclo retoma después del último plan, recorriendo los compatibles sin cambiar el formato de memoria del APK.
3. El requerido o sugerido conserva su identidad; en el cobro ordinario no se trata como saldo total o liquidación autorizada. El día semanal se distingue de una promesa o plazo registrado.
4. Detallado permite explicar más cuando hay material; no requiere inventar dos apoyos ni rellenar con registros y procedimientos.
5. La oración del sugerido conserva sus límites. Si el modelo la pega a una condicional, la corrección le pide reordenar ese tramo completo. La prueba dirigida observó la reparación real del defecto.
6. La corrección de «que realicé su pago» se limita a verbos de petición y conserva relatos en pasado. El cliente realiza el pago y el gestor puede recibirlo y revisarlo.

## Observaciones que permanecen

- Algunas versiones repiten la utilidad de confirmar o la exigencia de pago. En Suave apareció «hoy… hoy» dentro de una pregunta.
- En `sugerido/preview/4` de r4 quedó «registrar su estatus correctamente»: sigue siendo un giro de oficina que aporta poco al cliente.
- En Alta una salida de r3 se entregó con aviso por «aportación». Es un defecto de voz, distinto de aprobar repetición o inventar un plazo.
- Las campañas conservan explicaciones de intereses y moratorios de las reglas de negocio existentes. Esta prueba no valida por sí sola la autorización comercial de esas explicaciones.

**Recomendación:** la mejora de estructura está demostrada en esta muestra; conviene revisar la naturalidad de los textos antes de integrar. No se declara que todas las combinaciones o clientes estén resueltos.

## Verificación técnica y límites

Pasaron 29 regresiones con planes y 13 sin ellos; matrices de 1,080 combinaciones de chips, 1,575 argumentos y 1,440 planes; presión (56), requerido (39), ejemplos (273), reparación (54), cierres (86), campañas (47 y 40), integridad de cifras y sintaxis. Las regresiones de los defectos observados fallaron al ejecutar el código anterior `e009be5`.

Una ejecución pequeña no demuestra significancia estadística ni cubre todos los clientes y horarios. El reloj enviado fue el real; el servidor seleccionó saludo de mañana durante esta prueba de madrugada. No se acredita la corrección del calendario o de los horarios por este resultado. Las comprobaciones de importes y límites no sustituyen la revisión de afirmaciones semánticas completas.

Las modificaciones son de servidor y herramientas. No cambió `www/` ni Kotlin; no se generó un APK ni se fusionó el PR.

## Evidencia reproducible

- [Resultados completos de r3](resultados.json)
- [Resumen de r3](resumen.json)
- [Corrección dirigida del sugerido: r4](../cobranza-20261020-r4-sugerido/resultados.json)
- [Resumen de r4](../cobranza-20261020-r4-sugerido/resumen.json)
- [Evaluación intermedia: r2](../cobranza-20261020-r2/EVALUACION_INTERMEDIA.md)
- [Conteos consolidados](analisis-seguimiento.json)
- [Script de evaluación](../../herramientas/evaluacion-real-cobranza.mjs)

Para repetir solo el control del sugerido: `CONVAU_EVAL_CASOS=sugerido CONVAU_EVAL_SALIDA=evaluaciones/nueva-prueba node herramientas/evaluacion-real-cobranza.mjs --gemini`.
