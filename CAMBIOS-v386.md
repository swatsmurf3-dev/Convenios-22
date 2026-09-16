# v386 — Notificación formal escalonada por días de atraso

## Qué cambia
Antes, `obtenerConsecuenciasIA('notificacion')` devolvía siempre la misma
lista completa (moratorios + buró + acciones legales + vencimiento
anticipado), sin importar si el cliente traía 3 días de atraso o 90.
Ahora la lista se arma según qué tan atrasado está, con tres niveles
verificados contra el contrato real de Banco Azteca (Credimax) que
subiste (`DOC-20260915-WA0064.pdf`):

| Nivel | Días de atraso | Qué puede mencionar el mensaje |
|---|---|---|
| **Bajo** | menos de 14 días | Solo que se generan intereses moratorios (sin cifra) |
| **Medio** | 14 a 44 días | + reporte a buró de crédito (Sociedades de Información Crediticia) + gastos de gestión/cobranza a su cargo |
| **Alto** | 45 días o más, **o sin dato** | + facultad del Banco de declarar vencimiento anticipado + posibilidad de acciones legales |

Nada de esto cita el contrato textualmente ni nombra cláusulas o
términos como "título ejecutivo" dentro del mensaje — eso ya lo prohíbe
el propio [FONDO] de la situación 'notificacion'. Las cláusulas solo
viven en los comentarios del código, como respaldo de por qué cada
frase es válida.

Sin dato de días de atraso, se cae al comportamiento de **alto**
(la lista completa) — igual que antes de este cambio. El escalón nunca
oculta algo por falta de información; solo lo recorta cuando el dato
confirma que el atraso es corto.

`'legal'` (el panel de respuesta a mensajes combativos, en
`ia-legal.js`/`ia-nucleo-legal.js`) **no se tocó** — sigue con su lista
fija de siempre, sin días de por medio.

## De dónde salen los dos cortes
- **14 días** — Cláusula SÉPTIMA (Consolidación): una disposición se
  consolida si no se liquida "antes del segundo día de pago pactado".
  Con cuota semanal, son dos semanas. Sale directo del contrato.
- **45 días** — no sale de una cláusula con número exacto (la Cláusula
  TRIGÉSIMA SEGUNDA permite vencimiento anticipado desde el primer pago
  faltante). Es una decisión operativa mía, para no anunciar
  vencimiento anticipado o acciones legales antes de mes y medio. **Si
  manejas otro punto de corte, es la única constante que hay que
  tocar.**

## Dónde se ajustan los umbrales
En `www/ia-nucleo.js`, justo arriba de `obtenerConsecuenciasIA`:
```js
export const UMBRAL_ATRASO_MEDIO_DIAS = 14;
export const UMBRAL_ATRASO_ALTO_DIAS  = 45;
```
Cambiar estos dos números re-calibra los tres niveles en las cuatro
pantallas a la vez (ficha, número libre, tanda, y su espejo en el
servidor) — no hay que tocar nada más.

## Archivos tocados
- `www/ia-nucleo.js` — la lógica nueva: `UMBRAL_ATRASO_MEDIO_DIAS`,
  `UMBRAL_ATRASO_ALTO_DIAS`, `nivelRiesgoAtrasoIA()`, y
  `obtenerConsecuenciasIA()` reescrita.
- `www/ia-mensajes.js` — la ficha: convierte `semanasEfectivas` a días
  antes de pasarlo.
- `www/ia-directos.js` — número libre: `diasEfectivos` ya está en días,
  viaja tal cual.
- `www/centro-envio.js` — la tanda: aquí no había ningún dato de
  atraso disponible por mensaje. Ahora lee `c.diasAtraso` (el campo que
  ya se guardaba al importar del Sistema/PAX pero que no usaba nadie) y
  también lo manda a `[DATOS_CLIENTE]`, igual que ya hacían la ficha y
  Directos.
- `netlify/functions/armar-prompt.mjs` — espejo del servidor de los dos
  puntos anteriores (ficha/libre/v2, y la tanda).

## Cómo probarlo
1. Un cliente con pocos días de atraso (o el campo de atraso vacío en
   la ficha) → genera "Notificación formal" → el mensaje solo debe
   poder aludir a intereses moratorios, nunca a buró ni vencimiento.
2. El mismo cliente con 20–30 días capturados → ya puede aparecer buró
   o gastos de cobranza, pero no vencimiento anticipado.
3. Con 50+ días → ya puede aparecer vencimiento anticipado / acciones
   legales.
4. Un cliente sin ningún dato de atraso capturado → debe comportarse
   igual que la v385 (lista completa), para confirmar que no se perdió
   cobertura en el caso "sin dato".
5. En la tanda (Centro de Envío): probar con un cliente importado que
   sí tenga `diasAtraso` en su registro y confirmar que el nivel
   coincide con el de la ficha para ese mismo cliente y atraso.

## Pendiente (no incluido aquí, fuera del alcance pedido)
`ia-nucleo-legal.js` tiene varias cláusulas marcadas
`(pendiente verificar)` en `CONTEXTO_LEGAL_CREDITO` — el módulo que usa
el panel de "respuesta legal" a mensajes combativos. Ahora que existe
el contrato firmado, esas anotaciones podrían resolverse contra el
mismo documento. Es un cambio aparte, en otro archivo, y no se tocó
aquí porque pediste enfocarte en el chip de Notificación formal.
