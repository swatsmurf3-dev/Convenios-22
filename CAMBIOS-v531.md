# v531 · La campaña negociada: sin plantilla y con los hechos que confirmó Angel

Angel (15-nov), después de comparar con su «motor único» hecho en ChatGPT, confirmó dos hechos:
- «El requerido cubre el atraso y deja al corriente».
- «La activación es cuando selecciono la campaña en mi dispositivo y registro el abono; de eso se trata, las campañas
  no cobran los moratorios, etc.».

## Qué cambia para el gestor

El mensaje con campaña ya no sale con la plantilla de la v516. Antes llevaba:
- un gancho («¡Le tengo una oportunidad para pagar menos!»);
- cada línea importante con su emoji;
- un orden fijo de emojis;
- el orden, la petición y el cierre que escogía JS.

Ahora se arma como el negociador:
- **LOS HECHOS DE LA CAMPAÑA** (los revisa el código):
  - lo que paga, en un solo pago, y qué le cubre;
  - el ahorro frente a su sugerido (va siempre);
  - lo que paga de menos o de más que su requerido (opcional, solo si le dice algo que el ahorro no);
  - por qué sale en menos;
  - cómo se aplica: al recibir su pago seleccionas la campaña en tu equipo y registras el abono, y ahí mismo queda
    aplicada, en un solo paso, mientras siga disponible;
  - sin comprobante;
  - el pago lo recibes tú, **nunca en tienda, sucursal ni depósito**.
- **La ESTRATEGIA** antes del mensaje: cliente | objeción | razón | respuesta (con Detallado, también los párrafos). La
  objeción va solo si él la dijo o su caso la respalda; si no, «ninguna conocida». Viene de la propuesta de Angel: no
  suponer que no tiene dinero, que lo olvidó o que no le interesa.
- **Los chips** con su sentido. Sin visita: no se menciona su domicilio y se le pregunta cuándo te puede entregar el pago.
- **La forma** la decide el modelo: párrafos cortos, lo que paga y el ahorro en negritas, emojis opcionales.

## Cómo se comprobó (OpenAI real en Firebase, con la función de prueba aparte, contra producción v530)

Los casos de la propuesta de Angel:
- **Alicia:** campaña de $735, menor que su requerido de $838.
- **Martín:** campaña de $1,054, mayor que su requerido de $941.
- **Juan Carlos:** monto manual de $4,130 con un abono reciente de $726.

Además, cuatro de campaña:
- nota «le pagan los viernes» y «¿cuánto debo?» en el chat;
- Corto y Alta;
- nota «no quiere que pase, paga en tienda»;
- «no sé si ya pagó».

Y Andrea como control sin campaña.

| | v530 (producción) | v531 |
|---|---|---|
| Alicia | «¡Le tengo una oportunidad para pagar menos!», 💰 en la petición, 5 párrafos | Saludo y presentación; lo que paga y el ahorro frente a los $1,078; por qué sale en menos; cómo se aplica; la pregunta. 4 párrafos |
| Héctor (paga en tienda) | «¿Podría realizar *$990* hoy en tienda…?» (en tienda la campaña no se aplica), 9 párrafos y «¡Con la campaña también…!» | «Como suele pagar en tienda, quería aclararle que para aplicar esta campaña necesito recibirlo y registrarlo yo» |
| Cifras | Requerido, sugerido, semanal, ahorro y de menos, todas | Lo que paga, el sugerido y el ahorro |
| ESTRATEGIA | No venía | Viene en todos |
| Tiempo | 2.7 a 6.5 s | 3.2 a 4.6 s (Héctor 6.1 s) |

Lo que se arregló al ver la primera vuelta:
1. Metía todas las cifras: el «Además» quedó opcional y no se pide una lista de condiciones.
2. Con el chat de ayer no se presentaba: ahora se presenta aunque ya hayan hablado.
3. «Hoy en tienda»: hecho nuevo, más una revisión obligatoria que solo marca cuando se *propone* pagar en tienda.
4. Dos falsos positivos de la revisión: «en un solo paso» contaba como visita y «los $1,976 sugeridos» no contaba como
   el sugerido.
5. La línea ESTRATEGIA repetía las cifras y tardaba: ahora va breve.

Lo que queda:
- Los mensajes con campaña se parecen entre sí en el orden: los hechos, cómo se aplica, la pregunta. En producción las
  FRASES YA USADAS y las estrategias de la memoria empujan a variar; en la prueba no iban.
- «Le parece» y «acomodar» siguen saliendo como «Calidad:» (ruido del diagnóstico).

Pruebas automáticas:
- `herramientas/prompt-maestro.mjs`: 167 comprobaciones. Las de la campaña de la v530 siguen corriendo sobre esa
  versión, con el interruptor apagado. Hay negativas de «un solo paso», «sugeridos», la tienda y la mezcla de
  estrategias.
- `openai.mjs` (30) y los 40 validadores node pasan.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | `SISTEMA_CAMPANA` e interruptor `CAMPANA_NEGOCIADA`; `sistemaMaestro` lo usa con campaña; con campaña negociada el PLAN es solo el formato y se ven las estrategias de campaña; la activación de los DATOS como la dijo Angel; `MARCA_CAMPANA` en `estrategiaParaMemoria` y `variedadConPlan`; `gestor.maestro.negociada` |
| `netlify/functions/armar-prompt.mjs` | Pasa si es campaña a la memoria de estrategias |
| `www/ia-guardrail.js` | La activación acepta seleccionar, aplicar y registrar; con campaña, proponer el pago en tienda, sucursal o depósito es obligatoria; «un solo paso» no es visita; «sugeridos» es el sugerido; la calidad de la ESTRATEGIA también con campaña |
| `firebase/funciones/index.js` | `prueba-none`, puesta para medir y quitada |
| `herramientas/prompt-maestro.mjs` | Sus pruebas (las de la v530, sobre esa versión con el interruptor apagado) |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | §11 (v531) y el mapa |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v531 |

No necesita APK nuevo: el prompt y la revisión corren en el servidor y llegan con el merge (Firebase se despliega solo).
