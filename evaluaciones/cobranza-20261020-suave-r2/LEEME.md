# Suave · segunda prueba, con hallazgos pendientes

Código probado: `e758f9596d128a9b1dd4facf3a1b07376d576b8f`. Base fija: `07299d43f9276293c83c7648d9065287a3b42e95`.

Se conservaron **52 respuestas reales de Gemini**, 26 por entorno, sin errores HTTP ni respaldo. Solo clientes ficticios; no se envió WhatsApp ni se escribió Firebase.

Esta tanda mejoró la petición del caso `suave_normal/3`: pasó de preguntar por revisar la cuenta a consultar si puede cubrir los $820. El preview no usó fórmulas de «invitarle». La duplicación de «hoy» dentro de una oración apareció en una salida del preview, frente a cinco en la base. Este indicador es acotado y no evalúa por sí solo la naturalidad.

La revisión del preview aprobó 25/26. `suave_sugerido/2` quedó con un crítico por «le queda bien»: el plan sugería una fórmula que el validador prohibía. Además, `suave_sugerido/1` y `/5` informaron el importe u ofrecieron una visita sin pedir claramente realizar el pago. Los avisos de cierre y copia se conservan en el JSON.

Se corrigieron esas instrucciones contradictorias y se agregó una comprobación de la acción de pago para los planes que la requieren, incluida la ayuda para evitar traslados. La evaluación del código final se conserva en `../cobranza-20261020-suave-r3/`. Esta prueba intermedia no se presenta como aprobada en su totalidad.
