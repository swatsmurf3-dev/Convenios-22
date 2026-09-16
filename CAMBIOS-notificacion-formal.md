# Notificación formal — contrato real integrado (v386 + v387)

## v386 — Escalón por días de atraso

Antes, `obtenerConsecuenciasIA('notificacion')` devolvía siempre la
misma lista completa (moratorios + buró + acciones legales +
vencimiento anticipado), sin importar si el cliente traía 3 días de
atraso o 90. Ahora la lista se arma según qué tan atrasado está, con
tres niveles verificados contra el contrato real de Banco Azteca
(Credimax) que subiste (`DOC-20260915-WA0064.pdf`):

| Nivel | Días de atraso |
|---|---|
| **Bajo** | menos de 20 días |
| **Medio** | 20 a 44 días |
| **Alto** | 45 días o más, **o sin dato** |

Sin dato de días de atraso, se cae al comportamiento de **alto** (la
lista más amplia) — nunca se oculta algo por falta de información,
solo se recorta cuando el dato confirma que el atraso es corto.

`'legal'` (el panel de respuesta a mensajes combativos, en
`ia-legal.js`/`ia-nucleo-legal.js`) **no se tocó** — sigue con su lista
fija de siempre, sin días de por medio.

### De dónde salen los dos cortes
- **20 días** — la base es la Cláusula SÉPTIMA (Consolidación): una
  disposición se consolida si no se liquida "antes del segundo día de
  pago pactado", que con cuota semanal son 14 días. Angel pidió correr
  el corte a 20 (una semana de margen sobre esos 14): el número final
  es una decisión operativa suya sobre una base del contrato, no una
  cifra que el contrato fije en 20 exactos.
- **45 días** — no sale de una cláusula con número exacto (la Cláusula
  TRIGÉSIMA SEGUNDA permite vencimiento anticipado desde el primer pago
  faltante). Es una decisión operativa, para no anunciar vencimiento
  anticipado o acciones legales antes de mes y medio.

Ambos números están en `www/ia-nucleo.js`, justo arriba de
`obtenerConsecuenciasIA`:
```js
export const UMBRAL_ATRASO_MEDIO_DIAS = 20;
export const UMBRAL_ATRASO_ALTO_DIAS  = 45;
```
Cambiarlos re-calibra los tres niveles en las cuatro pantallas a la vez
(ficha, número libre, tanda, y su espejo en el servidor).

## v387 — Por qué siempre salía "moratorios" y "gastos de cobranza"

Con v386 ya funcionando, el problema que reportaste era real: dentro de
un mismo nivel, el modelo tenía permiso de usar buró, gastos de
cobranza, vencimiento anticipado o acciones legales, pero casi siempre
se quedaba con las dos frases de tono más plano y dejaba las demás sin
tocar. Que una frase esté "permitida" no la pone en el mensaje —el
modelo no exploraba el menú solo, convergía a lo más neutro—, y contra
quince hojas de contrato eso se siente exactamente como lo describiste:
como si solo usara dos palabras.

**La corrección no fue pedirle al modelo "usa más variedad".** Sin
memoria entre mensajes, esa instrucción no tiene con qué sostenerse de
una generación a la siguiente. La corrección fue la misma que ya usa
`obtenerSemillaVariabilidadIA` con los ángulos del mensaje: **sortear
en código, no en el modelo**, cuál hecho nuevo del nivel le toca a
cada mensaje, y entregárselo como obligatorio en vez de opcional.

### Qué cambia en la práctica
- **Nivel bajo** ganó una segunda frase siempre disponible —antes solo
  tenía una—: la **prelación de pagos** (Cláusula DÉCIMA CUARTA: los
  abonos cubren primero intereses y accesorios, y solo después bajan
  el capital). Es un hecho neutro, no sube el tono, y de paso explica
  por qué conviene abonar antes de que se acumule más.
- **Nivel medio**: cada mensaje sortea entre buró y gastos de cobranza,
  y el que sale sorteado es obligatorio, no opcional — ya no dependen
  de que el modelo decida usarlo.
- **Nivel alto** (o sin dato) ganó una tercera opción nueva: el
  **turno a gestión de cobranza externa, judicial o extrajudicial**
  (Cláusula VIGÉSIMA SEXTA inciso a — el Banco puede compartir la
  cuenta con quien preste ese servicio). Ahora sortea entre 5 hechos
  distintos (buró, gastos, vencimiento anticipado, acciones legales,
  turno a gestión externa) y el sorteado es obligatorio.

Verificado con una corrida de prueba: en 8 generaciones seguidas a 60
días de atraso, la frase obligatoria salió distinta varias veces
(buró, vencimiento anticipado, turno a gestión externa) — antes de
v387 habría sido la misma combinación las 8 veces.

Nada de esto cita el contrato textualmente ni nombra cláusulas o
términos como "título ejecutivo" dentro del mensaje — eso lo sigue
prohibiendo el propio [FONDO] de la situación 'notificacion'. Las
cláusulas solo viven en los comentarios del código, como respaldo de
por qué cada frase es válida.

`'legal'` sigue sin cambios — no participa del sorteo, mantiene su
lista fija de siempre.

## Archivos tocados (v386 + v387, mismos archivos en ambas versiones)
- `www/ia-nucleo.js` — la lógica: `UMBRAL_ATRASO_MEDIO_DIAS`,
  `UMBRAL_ATRASO_ALTO_DIAS`, `nivelRiesgoAtrasoIA()`, y
  `obtenerConsecuenciasIA()` reescrita (v387 le agregó el sorteo).
- `www/ia-mensajes.js` — la ficha: convierte `semanasEfectivas` a días
  antes de pasarlo.
- `www/ia-directos.js` — número libre: `diasEfectivos` ya está en días,
  viaja tal cual.
- `www/centro-envio.js` — la tanda: no había ningún dato de atraso
  disponible por mensaje. Ahora lee `c.diasAtraso` (el campo que ya se
  guardaba al importar del Sistema/PAX pero que no usaba nadie) y
  también lo manda a `[DATOS_CLIENTE]`, igual que ya hacían la ficha y
  Directos.
- `netlify/functions/armar-prompt.mjs` — espejo del servidor de los dos
  puntos anteriores (ficha/libre/v2, y la tanda).

## Cómo probarlo
1. Cliente con pocos días de atraso (o el campo vacío en la ficha) →
   "Notificación formal" → el mensaje solo debe poder aludir a
   moratorios o prelación de pagos, nunca a buró ni vencimiento.
2. El mismo cliente con 25–40 días capturados, generado varias veces
   seguidas → debe alternar entre mencionar buró una vez y gastos de
   cobranza otra vez — ya no debe salir siempre lo mismo.
3. Con 50+ días, generado varias veces seguidas → debe alternar entre
   vencimiento anticipado, acciones legales, buró, gastos de cobranza
   y turno a gestión externa.
4. Cliente sin ningún dato de atraso capturado → se comporta como
   "alto" (con sorteo entre las 5 opciones), nunca se queda sin nada
   por falta de dato.
5. En la tanda (Centro de Envío): un cliente importado con
   `diasAtraso` en su registro debe dar el mismo nivel que si se
   capturara ese mismo número en la ficha.

## Pendiente (no incluido aquí, fuera del alcance pedido)
`ia-nucleo-legal.js` tiene varias cláusulas marcadas
`(pendiente verificar)` en `CONTEXTO_LEGAL_CREDITO` — el módulo que usa
el panel de "respuesta legal" a mensajes combativos. Ahora que existe
el contrato firmado, esas anotaciones podrían resolverse contra el
mismo documento. Es un cambio aparte, en otro archivo, y no se tocó
aquí porque pediste enfocarte en el chip de Notificación formal.
