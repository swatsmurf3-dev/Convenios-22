# Suave · control de sugerido tras bloquear la regularización

Código probado: `66093d7c78b4b3c0d6b1b363b12753705086c1eb`. Base fija: `07299d43f9276293c83c7648d9065287a3b42e95`.

Se conservaron diez respuestas reales de Gemini, cinco por entorno, sin errores HTTP ni respaldo. No apareció la promesa de dejar la cuenta al corriente en el preview. La revisión aprobó **4/5**.

La salida `preview/1` sí pidió el pago con «realizando este monto», pero la comprobación nueva de la acción no reconocía el gerundio; además quedó «saldo pendiente», que la revisión también marcó. Se conserva el fallo y se amplían las formas válidas de la acción mediante una reproducción concreta. La visita y el dato del importe siguen siendo insuficientes por sí solos.

El último control y el informe final se guardan en `../cobranza-20261020-suave-r5/`. Este control dirigido no representa toda la matriz de mensajes.
