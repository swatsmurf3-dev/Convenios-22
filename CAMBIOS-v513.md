# v513 · Lo que el prompt manda decir ya no cuenta como «repetido»

Angel (14-nov) mandó el diagnóstico de un mensaje real con OpenAI: «2ª vuelta: sí, SIN éxito». La revisión marcó
«Ya se lo dijiste igual en otro mensaje («angel ubaldo gestor de cobranza de banco azteca hoy»)». Esa presentación
es justo la que el prompt maestro manda decir: la corrección no la podía cambiar, gastaba una segunda vuelta (tiempo
y tokens de OpenAI) y el mensaje salía con el aviso. CLAUDE.md §11: nunca prohibir lo que otra regla manda.

## Qué cambia para el gestor

- La revisión de «ya se lo dijiste igual» ya no cuenta lo que el prompt manda decir con esas palabras:
  - tu nombre y «gestor de cobranza de Banco Azteca»;
  - «paso personalmente a su domicilio a recibir el abono», «la activo desde mi equipo», «siempre que la campaña
    siga disponible»;
  - «al ser en un solo pago, no se le cobran los moratorios y se le perdona la mayor parte de los intereses»;
  - «¿a qué hora me puede recibir?».
- Lo demás sigue igual: si repite con otras palabras lo que ya le dijiste a ese cliente (9 palabras seguidas), se
  corrige como antes.
- Menos segundas vueltas: los mensajes salen más rápido y gastan menos.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 104 comprobaciones, 2 nuevas:
  - dos mensajes de campaña distintos que comparten la presentación seguida de «Hoy…» y las frases fijas: pasa
    (quitando la exención, sale en rojo con el mismo «angel ubaldo gestor de cobranza…» de producción);
  - repetir lo que no es fijo, aunque lleve frases fijas: se sigue marcando.
- Los 39 validadores node del CI en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/ia-guardrail.js` | `FIJAS_MAESTRO_RX` y `sinFijasMaestro`: lo que el prompt manda decir (y el nombre del gestor) fuera de la comparación con los mensajes anteriores |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v513 |

No necesita APK nuevo: la revisión del mensaje corre en el servidor (Netlify) y llega con el merge.
