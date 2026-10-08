# v461 · Cada chip cambia el mensaje (Presión y Extensión)

Angel (7-oct):
- «Los mensajes literalmente son los mismos de mis ejemplos siempre, aunque cambie chip a suave media
  o alta, el tono jamás cambia, en lugar de variacion solo usa mis ejemplos y no es lo que quiero».
- Después: «Quiero que te asegures que cada chip cumpla su función que si uso el tono suave pues el
  tono sea suave, medio o alto, cambiando la presión y forma del mensaje, de la misma forma que cada
  chip cumpla su función».

Por qué salía así:
- **La v460 no llegó a producción.** Netlify construyó `main` con la v460: la sirve
  `main--magenta-chaja-f4a2b0.netlify.app`. Pero no la publicó en `magenta-chaja-f4a2b0.netlify.app`,
  que es la que usa el teléfono.
  - Ahí sigue el código de antes: Suave y Media salen del banco, es decir, sus 60 mensajes tal cual
    y sin IA.
  - Lo comprobó `solo_prompt`: producción da «BANCO · p29».
- **Aun publicada, la v460 no cambiaba el tono.** Sus 60 mensajes tienen un solo tono, el
  consultivo, y el prompt pedía «su misma manera y su misma idea». Suave y Media daban el mismo prompt
  salvo una línea.
- **Tres combinaciones no hacían nada.** El árbitro de la situación encaja la presión:
  - «No sé si ya pagó» con Alta escribía como Media;
  - «Saber qué pasó» con Alta escribía como Media;
  - la «Notificación formal» con Suave escribía como Media.
  - El teléfono manda el chip ya encajado, así que el prompt nunca veía el que tocó el gestor.
- **Extensión casi no cambiaba el largo.** El prompt lo pedía en oraciones («de 3 a 4») y el modelo
  no las cuenta. En la prueba real, con Media, Corto salió de 64 palabras, igual que Normal; con Alta,
  Corto salió más largo que Normal.

## Qué cambia para el gestor

- **Presión, en «Visita hoy» y «Un número libre»:**
  - **Suave:** como sus ejemplos o más cálido. Pregunta cómo está y pide sin prisa: que el cliente le
    diga qué puede y cuándo. Nunca «es importante que», «necesito que» ni «sin falta».
  - **Media:** su voz, al grano. Va de la cuenta a lo que pide: el comprobante si ya pagó o su abono
    de hoy, pasando a su domicilio. No explica por qué escribe antes de pasar ni dice que a lo mejor
    ya pagó.
  - **Alta:** firme y con respeto. «Es importante que hoy quede su abono», «Necesito que hoy…» o «Le
    pido que hoy…» (la frase rota), «hoy mismo paso a su domicilio» y la consecuencia real cuando
    toca. Al que le molesta que le escriban o le cuesta pagar no se le exige la firmeza.
- **«No sé si ya pagó» con Alta ya es Alta.** Es firme sin dar por hecho que no pagó: «Es importante
  que hoy mismo quede resuelto lo de su pago», con su comprobante si ya pagó o su abono de hoy si no.
- **«Saber qué pasó»:**
  - Suave pregunta cómo ha estado.
  - Media hace la pregunta llana.
  - Alta pide que conteste hoy («Su respuesta la necesito hoy»), sin pedirle dinero, hora ni visita.
- **Notificación formal:**
  - **Suave:** «presenta un atraso de 45 días, por $1,460», sin consecuencias y «Le agradeceré
    comunicarse conmigo».
  - **Media:** como siempre, «vencido y exigible» y «Le solicito su respuesta el día de hoy».
  - **Alta:** la consecuencia, «Es necesario que su cuenta quede regularizada el día de hoy» y
    «Requiero su respuesta el día de hoy, sin falta». Ya no lleva «con gusto se la aclaro».
- **Extensión, en palabras.** El largo depende de los dos chips y la revisión lo exige, con un 10 % de
  holgura:

  | | Corto | Normal | Detallado |
  |---|---|---|---|
  | Suave | 50–80 | 85–125 | 115–165 |
  | Media · Alta | 35–60 | 55–90 | 85–130 |

  Es el primer mensaje, contando el saludo y la despedida. Lo que va tal cual se suma: el sugerido,
  el teléfono, la consecuencia. El seguimiento es más corto.
- **Sus ejemplos dan la voz, no el tono:** cómo saluda, cómo se presenta, sus palabras y cómo se
  despide. Con Media y Alta, la IA solo ve los ejemplos que van con ese tono: Media 12 de los 30
  primeros mensajes, Alta 8. Con Suave ve los 30.
- **Más variedad.** El orden del primer mensaje lo escoge la app y cambia en cada generación:
  primero la cuenta, primero dónde anda o cuándo pasa, o cuenta y petición juntas.
- **El pago sugerido va en su propia oración** («Su pago sugerido es de $600.»). Antes salía a media
  oración y quedaba marcado.
- **La nota manda sobre el chip, salvo con Alta.** Si dice algo delicado o que es buen cliente,
  Suave y Media escriben como Suave. Así era en la v459.
- **Nada cambia** en los recados a referencias, el comprobante, las «Líneas exactas», ni en lo que
  hacen las cuatro alternativas, el teléfono y las cifras (ya funcionaban).

## Para que llegue

Es solo servidor: llega con el despliegue de Netlify (magenta-chaja-f4a2b0) y **no hace falta instalar
el APK**. El APK nuevo trae `BUILD_IA` y `CACHE`, y la copia de `ia-guardrail.js` del teléfono.

Pero Netlify tiene que **publicar** `main` en producción, y con la v460 no lo hizo. En Netlify → sitio
magenta-chaja-f4a2b0 → Deploys:
- si arriba dice que la publicación automática está detenida, «Start auto publishing»;
- si el deploy de `main` más reciente no está publicado, abrirlo y «Publish deploy».

## Interruptor

`TONO_POR_PRESION` en `netlify/lib/prompt-gestor.mjs`. Se apaga sin commit con `CONVAU_TONO=apagado`
en las variables de Netlify (y volver a desplegar). Apagado, el prompt queda igual que en la v460, byte
por byte en 66 casos.

## Decisiones

- **Sus ejemplos son Suave.** Los 60 tienen el tono consultivo; Media y Alta toman de ellos solo la
  voz.
- **El tono va después de los ejemplos**, en su propia sección («manda sobre los ejemplos»):
  posicional y concreto (CLAUDE.md §11).
- **El chip se lee de la hoja cruda** (`tono` en la ficha, `presion` en el número libre), porque la
  entrada ya viene encajada. El árbitro no cambia: lo siguen usando el respaldo del teléfono y la v459.
- **«No sé si ya pagó» con Alta no da por hecho que no pagó.** Lo que tiene que quedar hoy es su
  respuesta: el comprobante o el abono. Sin consecuencias.
- **El largo va en palabras**, calibrado con sus mensajes (los primeros, de 94 a 114; los
  seguimientos, de 61 a 92) y con lo que el modelo logra. La holgura del 10 % es para no caer al banco
  por cinco palabras.
- **Lo que va tal cual también vale pegado tras «;» o «,» con minúscula.** En la prueba real el
  modelo escribía así la consecuencia de Alta. La revisión no la reconocía, tachaba «intereses» y la
  corrección lo cambiaba por «cargos». A media oración con mayúscula sigue sin valer.
- **Sin «qué posibilidad tiene» escrito en el prompt.** Con esa frase en el prompt, el modelo la
  copiaba en el 68 % de los mensajes; él la usa en el 15 %.
- `CLAUDE.md` §11 anota la regla: «Presión cambia el tono».

## Cómo se comprobó

- **Con el modelo real, 64 mensajes** (36 + 16 + 9 + 3) por el handler local y el gemini-proxy de
  producción, uno por combinación de chips:
  - **Presión en «Visita hoy»** (3 clientes, con y sin nombre):
    - Suave: 110–123 palabras, pregunta cómo está, sin urgencia.
    - Media: 60–74, al grano.
    - Alta: 63–83, con «Le pido / Es importante que hoy quede su abono», «hoy mismo paso» y la
      consecuencia.
  - **Extensión** (mismo cliente, después del arreglo):
    - Suave: 78 → 123 → 134 palabras.
    - Media: 62 → 74 → 89.
    - Alta: 74 → 78 → 86.
  - **«No sé si ya pagó»:** los tres distintos; Alta, «Es importante que hoy mismo quede resuelto lo
    de su pago».
  - **Notificación y «Saber qué pasó»:** los tres chips distintos (arriba).
  - **Alternativas, sugerido, sin cifras, teléfono y regenerar:** cada una sale. Regenerar da otro
    texto con otra entrada.
  - **Ninguno cae al banco en la última ronda.** En las anteriores cayeron dos, uno por el largo y uno
    por «checar» (una palabra que ya vetaba la v460).
- `herramientas/tono-presion.mjs` (nueva, con paso propio en el CI): 59 comprobaciones, 0 problemas.
  - **El prompt:** 22 casos × 3 chips.
  - **El orden** en 40 clientes.
  - **Los ejemplos** por chip y su rotación.
  - **La revisión mide el tono.**
  - **Lo que encontró la revisión de 60 prompts (r2), con 13 comprobaciones.** Las 13 salen en rojo
    sobre el código de antes del arreglo.
  - **Lo que encontró la prueba real (r3):**
    - el largo sube de Corto a Detallado con cada chip;
    - un Normal largo cae en Corto, y un Corto cae en Normal;
    - «Saber qué pasó» y la notificación cambian por chip;
    - el chip de la hoja cruda manda, también en el número libre;
    - el sugerido va primero;
    - la consecuencia pegada tras «;» pasa, y a media oración con mayúscula no.
  - **Interruptor:** apagado es la v460 byte por byte.
- `herramientas/ejemplos-angel.mjs`: 270/0.
  - La mecánica de la v460 se prueba con Suave, que enseña los 30.
  - El largo lo prueba `tono-presion`. Aquí el modelo simulado cumple el largo que pide el prompt.
- `herramientas/prompt-gestor-prueba.mjs`: 206/0, encendido y apagado. Su modelo obediente dice
  «hoy» en «Saber qué pasó» con Alta, y la rotación de ese ángulo va por chip.
- `herramientas/entrada-cruda.mjs`: con el crudo, los prompts son los mismos que con el cuerpo de siempre (516 casos). Aparte quedan los 62 con la presión encajada: 44 difieren a propósito, porque el crudo trae el chip.
- Los pasos node del CI dan rc=0 con el tono encendido y apagado (`CONVAU_TONO=apagado`).

## Límites

- **Con Alta, Corto, Normal y Detallado difieren poco** (74, 78 y 86 palabras). Un mensaje firme
  tiende a ser corto; la revisión acepta ese rango por la holgura.
- **Media y Alta ven menos ejemplos**: 12 y 8 primeros mensajes, de los que al señor le sirven 9 y 7.
- **Con Alta manda el chip, también sobre una nota delicada** (como en la v460) y se exige la
  firmeza. Si Angel prefiere que ahí no, es una condición.
- **Preexistentes, sin tocar** (salen igual con el interruptor apagado):
  - «Abono parcial» con Alta pide «que un parcial también está bien», pero Alta prohíbe «también
    está bien».
  - La nota de buen cliente: «Que hoy dé su abono» contra «No le pidas que sea hoy».
  - Las «Líneas exactas» van con el prompt de la v459, y la cuenta sale sin guiones.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | `TONO_POR_PRESION`, `TONOS_ANGEL`, `ORDENES_ANGEL`, `FIRMES_ANGEL` y `FIRMES_NOSABE_ANGEL`, `EXPLICA_TONO_SRC`, `LARGOS_ANGEL`, `largoDelMensaje`, `holguraDelLargo` y `tonoDelMensaje`. `promptAngel`: «Qué buscas» por chip (el sugerido primero), el cierre de los ejemplos, «## El tono de este mensaje» con el orden y el largo, y la revisión del tono y del largo. El chip crudo (`presionChip`) en el caso. «Saber qué pasó» y la notificación por chip: `ANGULOS_DIALOGO_POR_PRESION`, `ANGULOS_DOC_POR_PRESION`, el cierre de Alta, la primera y la última oración del documento |
| `netlify/lib/ejemplos-angel.mjs` | Los ejemplos por tono (Media sin salida, duda ni explicación; Alta sin explicación). El chip de la hoja cruda a `armarGestorIA` |
| `www/ia-guardrail.js` | `literalPresenteIA` y `literalEnMinusculaIA`: lo que va tal cual, también tras «;» con minúscula (con `literalFlexible`, que pone el tono del chip) |
| `netlify/functions/armar-prompt.mjs` | La línea del diagnóstico dice el tono y el orden |
| `herramientas/tono-presion.mjs` | Nueva: la herramienta del CI |
| `herramientas/ejemplos-angel.mjs` | La mecánica con Suave, los textos v461, el obediente con el largo y la firmeza, y el largo fuera de las pruebas de otras reglas |
| `herramientas/prompt-gestor-prueba.mjs` | El obediente con Alta en «Saber qué pasó», y la rotación de ese ángulo por chip |
| `herramientas/entrada-cruda.mjs` | Los casos con la presión encajada se cuentan aparte: con el crudo difieren a propósito (trae el chip que tocó el gestor); los demás, idénticos como siempre |
| `.github/workflows/build-apk.yml` | Paso propio «Validar que Presion cambia el tono» |
| `CLAUDE.md` | §11: «Presión cambia el tono» |
| `MAPA-DE-LA-APP.md` | El tono en la fila de `ejemplos-angel.mjs`, el interruptor y la herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v461 |
