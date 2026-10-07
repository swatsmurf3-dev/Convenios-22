# v460 · La IA escribe con los ejemplos de Angel; los bancos quedan de respaldo

Angel (7-oct): «Pero porque sin IA? eran ejemplos para mejorar el prompt.» Sus 60 mensajes (v432) y
los 31 recados (v457) se habían vuelto bancos de texto fijo, sin IA. Lo que quería: que la IA
escriba guiada por ellos. «Si, hazlo y los recados también.» Autorizó hasta 100 mensajes de prueba
con el modelo real.

## Qué cambia para el gestor

- **La IA vuelve a escribir los mensajes al cliente** (ficha y número libre), con 3 de sus
  mensajes como ejemplo (4 en Detallado). Son distintos cada vez, del tipo que toca (primer mensaje
  o seguimiento) y escritos para otros clientes, para que no los copie. Sale un mensaje nuevo con
  su manera: saludo, «gestor de cobranza de Banco Azteca», la cuenta y el monto en negritas, las
  dos salidas (comprobante o abono) y «Que tenga …» aparte.
- **Ahora también con oferta, nota, de noche, en Corto, con Presión Alta y en el número libre.**
  Lo del caso va después de los ejemplos: la frase de la oferta con su monto, el día de la nota y
  la consecuencia de Alta.
- **Los recados también los escribe la IA**, con 3–4 de los 31 recados del mismo caso. Siguen sus
  reglas: dice que su número aparece como referencia, una sola petición, sin salida, sin «no hace
  falta que me responda». Los frenos (pidió que no, después del cierre…) siguen igual, antes de
  todo.
- **Si la IA falla, sale uno de sus mensajes** (el banco), en vez de un error. Pasa si no contesta,
  si no hay cuota, si tarda o si la revisión no pasa. El motivo queda en el diagnóstico.

## Interruptor

`IA_CON_EJEMPLOS` en `netlify/lib/ejemplos-angel.mjs`. Se apaga sin commit con
`CONVAU_EJEMPLOS=apagado` en las variables de Netlify (y volver a desplegar). Apagado, todo queda
como en la v459 (bancos primero), byte por byte.

## Cómo se comprobó

- **Con el modelo real, 100 mensajes** (los autorizados), en dos fases, con el código nuevo y el
  proxy de producción.
  - Fase 1: 60 mensajes (40 al cliente y 20 recados), 83 llamadas.
  - Fase 2: 40 mensajes, 71 llamadas, sin ningún 429 ni error.
  - Respaldo: 1 de 60 en la fase 1. En la fase 2, 5 de 36 por correcciones que no decían qué
    cambiar; tras arreglarlo, los casos repetidos salieron del modelo.
  - Variedad: pares de mensajes con 8 palabras seguidas iguales, 13 % (los 60 de Angel entre sí:
    12.9 %). 13 formas de abrir. Ningún ejemplo repetido en una serie de 5 días al mismo cliente.
  - Tiempo: mediana 1.1 s por mensaje y máximo 4.2 s.
  - Detalle y los 100 textos fuera del repo, en el scratchpad de la sesión (real1.md, real2.md).
- **Sin red:** `herramientas/ejemplos-angel.mjs` (nueva, paso propio en el CI), 270 comprobaciones
  encendido y 142 apagado, 0 problemas. Revisa:
  - ejemplos por tipo y caso, y la rotación;
  - la revisión nueva, con un modelo «obediente» y negativas plantadas: datos de un ejemplo,
    «Angel» en un mensaje de García, sin cuenta o monto, calco, despedida pegada;
  - el respaldo en el handler (429, HTML 5xx, vacía, bloqueada, aborto a 8.5 s, revisión que no
    pasa, sin tiempo), siempre en menos de 10 s;
  - que con el interruptor apagado todo sea igual a la v459.
- Los 30 pasos node del CI dan rc=0 encendido y con `CONVAU_EJEMPLOS=apagado`. `pasos-del-ci.py`
  está limpio y el YAML parsea.
- Revisión adversarial en tres lentes (mecánica, revisión y ley, calidad del prompt) y dos
  lecturas de los textos reales («como Angel» y por datos y ley), con sus arreglos.

## Límites

- **Copia de un ejemplo.** En 1 de cada 4 mensajes, la primera vuelta copia casi entero uno de los
  ejemplos. La revisión lo detecta (calco ≥40 %) y pide reescribirlo con palabras sencillas; eso
  cuesta 1 o 2 llamadas más. El arreglo de la corrección se comprobó con pocos casos reales.
- **Palabras de oficina.** Alguna reescritura puede salir más formal («efectuó», «saldo vencido»).
  La corrección ya pide «palabras de todos los días, como en WhatsApp».
- **El respaldo JS del teléfono** (solo APKs sin la hoja nativa) usa la copia de `ia-guardrail.js`
  del APK hasta el siguiente.
- **Corto** puede salir con más oraciones que las pedidas (aviso, no error).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/ejemplos-angel.mjs` | Nuevo: interruptor, elección y render de los ejemplos, rotación (`angel-ej:`) |
| `netlify/lib/prompt-gestor.mjs` | `promptAngel` y `promptRecadoAngel` (sin fijas, cierres, ÁNGULOS ni ejemplos de Claude); `armarGestorIA` con ejemplos; la base de Angel reconocida en lo ya mandado |
| `www/ia-guardrail.js` | `vGestorAngel`, `NO_DECIR_ANGEL_IA` (sin las palabras que él usa), calco, la corrección cita lo que casó; la lista y la revisión de siempre no cambian |
| `netlify/functions/armar-prompt.mjs` | El modelo primero y el banco de respaldo (cobro y recado), `res.ok`, reloj, palancas, diagnóstico «respaldo · id · porque …», 2ª vuelta de calco |
| `netlify/lib/banco-angel.mjs` · `recados-banco.mjs` | `decidirTipo` reconoce el seguimiento del modelo; el plan del recado y los frenos con la IA |
| `netlify.toml` | `ejemplos-angel.mjs` en `included_files` |
| `herramientas/ejemplos-angel.mjs` | Nueva: la herramienta del CI |
| `herramientas/banco-angel.mjs` · `recados-banco.mjs` · `prompt-gestor-prueba.mjs` | Prueban lo de la v459 con `CONVAU_EJEMPLOS=apagado`; prompt-gestor-prueba con una sección de la forma nueva |
| `.github/workflows/build-apk.yml` | Paso propio «ejemplos-angel» |
| `CLAUDE.md` | §11: excepción de su voz (dos salidas, monto en la oración, sus palabras) |
| `MAPA-DE-LA-APP.md` | Filas del módulo, la herramienta y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v460 |

Llega con el despliegue de Netlify al hacer merge a `main`; no hace falta instalar el APK.
