# v432 · El banco de Angel: sus 60 mensajes, sin IA

Angel (3 y 4-oct), después de rechazar tres propuestas de variedad («siempre comienza igual,
siempre tienen la misma cantidad de caracteres»), mandó 60 mensajes que sí le gustan:
30 primeros mensajes y 30 de seguimiento (`herramientas/banco-angel-ejemplos.md`, el archivo tal
cual). Pidió dos cambios sobre ellos: «agrega gestor de cobranza» y «el monto y su número de
cuenta sí ponlos en negritas».

## Qué cambia para el gestor

- En la ficha de cobranza, el mensaje sale de **sus 60 textos**, con los datos del cliente. No se
  llama a la IA: sale al instante y no gasta cuota de Netlify.
- Cada vez sale otro: al mismo cliente no se le repite uno hasta agotar los que tiene, y al
  regenerar sale otro (lo que se regenera y no se manda no cuenta como usado).
- **Seguimiento** (sus 30 segundos mensajes, sin presentación) solo si ese mismo día ya se le
  mandó un mensaje con esta cuenta, no contestó, pasaron al menos 20 minutos y no se le escribió
  de otro crédito a ese teléfono después. Si no, primer mensaje.
- Sus dos cambios:
  - La presentación dice «…, gestor de cobranza de Banco Azteca.» («Mi nombre es Angel Ubaldo,
    soy gestor de cobranza de Banco Azteca.» en el suyo que empieza así).
  - La cuenta y el monto van en negritas de WhatsApp: «*#01-01-08624-0071816*», «*$1,375 de
    atraso*». La despedida va normal.

### Cuándo sale del banco

Todo esto a la vez; si falta algo, el mensaje sale como en la v431:
- Ficha de cobranza, al deudor, «Visita hoy» o «No sé si ya pagó».
- Presión Suave o Media; Extensión Normal o Detallado.
- Con monto capturado y la casilla de cifras encendida.
- Sin nada en «Detalles a saber», sin oferta del PAX, sin pago sugerido, sin alternativa, sin
  líneas fijas, sin teléfono a incluir, sin promesa incumplida.
- Antes de las 19:00 (sus textos son del recorrido; de noche, la v431).

### Lo que la app cambia de sus textos (y nada más)

- Sus dos pedidos (arriba).
- Los datos del cliente: cuenta, monto, trato y nombre de pila; el nombre del gestor sale del
  teléfono (a García le sale García).
- «Buenas tardes» → «Buenos días» antes de las 12:00, y la despedida igual («una excelente
  tarde» → «un excelente día»).
- Las formas de género que él usa: localizarle/localizarla, buscarle/buscarla,
  contactarlo/contactarla.
- Los diez que escribió para la cuenta sin nombre llevan el nombre en el saludo cuando la app lo
  sabe con seguridad («Buenas tardes, señor Israel.»). «Hola, Judith, …» (nombre solo) va así a
  una señorita; a un señor, «Hola, señor Israel, …».
- Si el nombre no es seguro (dos órdenes con partícula, «MA. DE JESUS», un nombre de un solo
  género que no cuadra), salen solo los diez sin nombre, como él los escribió.

### Lo que se queda a propósito (sus textos mandan sobre reglas viejas)

Sus mensajes traen cosas que reglas anteriores no dejaban: dos salidas (comprobante si ya pagó,
abono si no), algunas preguntas («¿Cómo está?»), el monto dentro de una oración larga, y palabras
que la revisión tenía prohibidas (sector, realizar, acudir, cuenta con, movimiento, comunicarme).
Como son suyos, el banco no los corrige. La revisión del camino de la IA no cambia.

## Interruptor

`BANCO_ANGEL` en `netlify/lib/banco-angel.mjs`. Se apaga sin commit con `CONVAU_BANCO=apagado`
en las variables de Netlify (y volver a desplegar). Apagado, todo queda idéntico a la v431
(comprobado byte por byte en 175 casos).

## Cómo se comprobó

- `herramientas/banco-angel.mjs` (nueva, paso propio en el CI): 142 comprobaciones sin historia,
  144 con historia, 66 con el banco apagado; 0 problemas. Incluye:
  - **Fidelidad:** cada una de las 60 plantillas, llenada con el cliente de su ejemplo en la
    tarde, da su texto exacto con solo sus dos cambios (60/60).
  - Render de todas × señor/señorita/sin nombre × mañana/tarde: sin huecos sueltos, concordancia,
    cuenta y monto exactos, «gestor de cobranza», negritas cerradas, nunca «Controla».
  - Selección: 90 días con regeneraciones sin repetir antes de agotar; 50 clientes nuevos el mismo
    día; dos créditos en un teléfono; nombres inseguros.
  - Pruebas negativas plantadas (hueco suelto, «señorita» con «localizarle», repeticiones, la
    selección vieja) que salen rojo.
- Los 29 pasos node del CI en verde con el banco encendido y apagado.
- Tres rondas de revisión (fidelidad, ley y datos, variedad) y dos de arreglos; la última
  verificación, aprobada.
- Sin llamadas al modelo ni a Netlify.

## Límites

- Entre clientes seguidos del mismo día puede repetirse cómo empieza el mensaje (la memoria
  compartida guarda solo 3 aperturas); al mismo cliente no.
- Con muchos nombres dudosos el mensaje sale sin nombre (nunca con un nombre equivocado).
- «MA. ELENA LOPEZ» con trato reconocido sale «señorita Elena» (como en la v431).
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/banco-angel.mjs` | Nuevo: las 60 plantillas, render, selección, alcance, revisión del banco, interruptor |
| `netlify/functions/armar-prompt.mjs` | Modo final y solo_prompt: si el banco aplica, entrega su texto sin modelo (`modelo: 'banco'`), con try/catch al camino de la v431 |
| `netlify/lib/prompt-gestor.mjs` | Exporta `ahoraLocal` |
| `netlify.toml` | `banco-angel.mjs` en `included_files` |
| `herramientas/banco-angel.mjs` · `banco-angel-ejemplos.md` | La herramienta del CI y el archivo de Angel tal cual |
| `herramientas/entrada-cruda.mjs` · `prompt-gestor-prueba.mjs` | Prueban el camino del prompt con el banco apagado |
| `.github/workflows/build-apk.yml` | Paso propio del banco |
| `MAPA-DE-LA-APP.md` | Fila de `banco-angel.mjs` e interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v432 |

Llega con el despliegue de Netlify (magenta-chaja-f4a2b0) al hacer merge a `main`; no necesita
instalar el APK para los mensajes.
