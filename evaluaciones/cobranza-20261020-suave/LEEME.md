# Suave · primera prueba de pulido

Código probado: `05af55a8e24ed277fa6204888228a530e59490c6`. Base anterior fija: `07299d43f9276293c83c7648d9065287a3b42e95`.

Esta prueba se conserva como evidencia intermedia. No es la evaluación del ajuste final.

## Evidencia disponible

`resultados.json` conserva **50 textos**: 25 por entorno. Son 49 respuestas de Gemini y una de respaldo en la base anterior, sin errores HTTP registrados. El resumen emitido al terminar contabilizó 52 respuestas; los dos textos del caso `suave_pago_reportado` no quedaron en el archivo de resultados. No se cuentan como respuestas auditables ni se reconstruyen a partir de ese resumen.

Los textos proceden de clientes ficticios. No se envió WhatsApp ni se escribió Firebase. Se comparó el despliegue anterior inmutable con el preview del PR #60.

## Hallazgos que motivaron otra corrección

- `suave_normal/preview/3`: la petición pasó a «ver si ya pudo revisar lo de la cuenta» y perdió la acción de realizar el pago.
- `suave_corto/preview/4`: persistió «hoy … hoy» en una pregunta tras la reparación; se entregó con aviso de forma.
- Aparecieron fórmulas como «invitarla a realizar» y «le invito», más formales de lo buscado.
- Algunos planes de ayuda para evitar traslados no enlazaron claramente la ayuda con el pago solicitado.
- Persisten avisos generales de cierre y una copia de ejemplo en el control sin visita; no se presentan las salidas como perfectas por tener `revisionOk`.

La siguiente corrección conserva la petición de pago, pide un trato cordial sin fórmulas de invitación comercial y reformula el tramo completo cuando falla Suave. Se mantiene el presupuesto de reparación y la política existente de entregar los problemas de forma con aviso cuando no se corrigen. Los resultados finales se guardan en `../cobranza-20261020-suave-r2/`.
