# Evaluación intermedia: segunda corrección

**Esta ejecución no corresponde al código final del PR.** Se conserva para mostrar los fallos que motivaron la corrección adicional.

- Código del preview: `52f6dd0cc41010d302b9e30a5ee57bf5be83a77a`.
- Ejecución: `2026-10-20T08:11:08.345Z` a `2026-10-20T08:12:19.143Z`.
- 62 respuestas reales de Gemini, 31 por entorno; tres clientes ficticios. Sin errores HTTP ni respaldo del banco.
- Cinco versiones por entorno para Normal, Detallado, Sugerido, otra clienta con Suave y otro cliente con Alta; seis controles dirigidos por entorno.
- Contrato real `crudo`, memoria aplicada entre versiones. Sin enviar WhatsApp ni escribir Firebase.

## Resultado

Las aperturas ya cambiaron de función: pedir horario, solicitar pago directamente, confirmar disponibilidad, verificar un pago o evitar un traslado. No se observaron los plazos registrados inventados de la primera evaluación ni avisos de repetición aceptados en el preview. Los importes y los controles de cifras ocultas y veto de visita se conservaron.

| Serie | Jaccard de palabras, producción | Preview |
|---|---:|---:|
| normal | 0.442 | 0.311 |
| detallado | 0.393 | 0.384 |
| sugerido | 0.420 | 0.290 |
| suave_otra_clienta | 0.424 | 0.432 |
| alta_otro_cliente | 0.400 | 0.517 |

Menor coincidencia textual no demuestra por sí sola una gestión mejor. Suave y Alta no mejoraron ese indicador en esta muestra. Las cinco versiones solo usaron cuatro planes: el selector terminaba repitiendo ese ciclo pese a disponer de más planes compatibles.

## Defectos detectados y corregidos después

- `sugerido/preview/2`: la oración literal apareció pegada a «así que Su pago sugerido…». La revisión no exigía un límite de oración.
- `sugerido/preview/5`: apareció «que realicé su pago», con acento incorrecto en una petición. Otras versiones usaron «realicemos lo correspondiente».
- `normal/preview/1`: apareció «me reciba su pago», confundiendo quién realiza y quién recibe el pago.
- `detallado/preview/3`: llamó «saldo de la cuenta» al importe solicitado. Ese dato no acreditaba un saldo total.
- Persistieron redundancias: `detallado/preview/5` explicó dos veces que confirmar permite coordinar la recepción. En Alta se repitió la exigencia de pago dentro de un mismo mensaje.
- Una salida de Suave se entregó con aviso por «facilitarle». La métrica automática no sustituye revisar la voz ni la gramática.

La corrección siguiente separa la oración del sugerido, distingue el pago solicitado del saldo total en el cobro ordinario, aclara los roles y recorre todos los planes compatibles antes de volver al primero. La evidencia final se guarda en `../cobranza-20261020-r3/`.

## Límites

Datos ficticios y una sola ejecución. El reloj enviado fue el real; el servidor seleccionó el saludo de mañana durante esta prueba de madrugada. No se acredita con ello la corrección del calendario ni de todos los horarios. La identidad exacta del despliegue de producción no viene en la API. El preview se comprobó contra el estado exitoso de Netlify del commit indicado.

- [Respuestas completas](resultados.json)
- [Resumen de métricas](resumen.json)
