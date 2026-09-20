# v406 · nueva situación «🗣️ Saber qué pasó»

**Qué es.** Un mensaje cuya meta no es cobrar hoy sino que el cliente cuente qué pasó.
Nace de tres versiones que Angel dictó (apertura de diálogo · evitar acumulado · corta y directa).

**Por qué es una SITUACIÓN y no un objetivo.** El chip de objetivo se retiró en v312 porque no cambiaba
ni un renglón del prompt, y «Que responda» en v297 por lo mismo. La situación sí manda: trae premisa,
pools y cierre propios. Los chips salen de tablas JS: no hay Kotlin que compilar.

## Qué cambió
| Archivo | Cambio |
|---|---|
| `www/ia-nucleo.js` | Bloque «SABER QUÉ PASÓ» (premisa, voz, cierre, 8 pools, 28 ejemplos en 3 bandas), entrada `dialogo` en `SITUACIONES_V2`, rama `esDialogo` en `construirSystemPromptV2IA`, `propuestaPermitidaIA`, `obtenerPeticionIA` |
| `www/ia-guardrail.js` | Opción `situacion`: solo con `'dialogo'` se relaja «mi trabajo es…». `vCierre` reconoce «platíqueme», «cuénteme», «hágame saber»… |
| `www/ia-mensajes.js` | Pasa `situacion` al guardrail · `sinDias` · etiqueta de plantillas guardadas · `BUILD_IA` |
| `netlify/functions/armar-prompt.mjs` | `sinDias` apaga los días en las tres variantes |
| `herramientas/dialogo.mjs` | **Nuevo.** Vigila el contrato, los pools, los 28 ejemplos, el relajo exacto del guardrail y 3 456 prompts armados |
| `herramientas/{barrido-de-chips,coherencia-chips,identidad-varia,presupuesto-del-mensaje}.mjs` | Incluyen `dialogo` |
| `.github/workflows/build-apk.yml` | Paso nuevo: `node herramientas/dialogo.mjs .` (**cambió: va aparte**) |
| `www/sw.js` | `CACHE` → `convau-v406` |

## Lo que se relaja, y SOLO en esta situación
- Habla de sí mismo en primera persona (lo que busca, lo que le toca como gestor).
- Dice EN GENERAL que verá qué opciones presentarle. Nunca nombra una, ni cifra, ni plazo.
- Puede hablar de evitar que el atraso siga acumulándose (una palanca que rota entre 9 ángulos).
- Formato por chip: Corto = 2 bloques · Normal y Detallado = 3 bloques.

## Lo que NO entra
Oferta del PAX, pago sugerido y el chip «Alternativa a ofrecer»: los tres piden cerrar con una cantidad.
Para comunicar una oferta se usa Visita o Notificación. Los días de atraso tampoco se dicen.

## Interruptor de emergencia
`DIALOGO_ACTIVO = false` (en `ia-nucleo.js`) retira el chip y el constructor deja de tomar la rama.

## Comprobado
- Prueba diferencial con azar congelado: 1 296 prompts de visita, seguimiento y notificación,
  **byte a byte iguales** a los de la v405.
- Los fallos que ya traía la v405 (`matriz-prompts` en negociación, `frases-dictadas` 5,
  `variedad-real` 3) siguen igual; no se sumó ninguno.
- Sin verificar (solo se ve en el teléfono): que el chip nuevo pinte bien en la pantalla nativa.

## Trampa para la próxima
Si se añade un verbo a `PETICIONES_DIALOGO_IA`, tiene que entrar también en `vCierre`
(`ia-guardrail.js`), o el mensaje se pagará dos veces.
