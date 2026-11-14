# v511 · OpenAI puede escribir el cobro

Angel (14-nov): «Actualmente pagué una API de OpenAI, estoy haciendo pruebas para afinar los mensajes».

Va encima de la v510 (el prompt maestro), en el mismo PR. Solo cambia **quién escribe** el cobro del prompt maestro.
El prompt, el plan que rota, la limpieza, la revisión, las correcciones y los bancos de respaldo siguen igual.

## Qué cambia para el gestor

- **Nada, hasta que lo prendas en Netlify.** Sin las tres variables de abajo, escribe Gemini, como en la v510.
- **Prendido,** el cobro del prompt maestro (Visita hoy y No sé si ya pagó, en la ficha y en «Un número libre») lo
  escribe OpenAI con el modelo que elijas.
- **Si OpenAI falla** (sin saldo, error, no contesta a tiempo o contesta vacío), ese mensaje lo escribe Gemini con lo
  que queda del reloj. Si tampoco alcanza, sale tu ejemplo del banco, como hoy. Nunca te quedas sin mensaje por culpa
  de OpenAI.
- **En el diagnóstico de la hoja** el modelo dice `openai:<modelo>`. Si OpenAI no escribió, aparece «OPENAI» con el
  motivo («HTTP 429: …», «no contestó a tiempo»…) y «escribió Gemini».
- **Lo demás sigue con Gemini:** el recado, el comprobante, «Saber qué pasó», la notificación y lo que no aplica al
  prompt maestro.
- **OpenAI no guarda las conversaciones** (`store: false`).

## La campaña de un solo pago, completa (Angel, 14-nov, con fotos de la PAX)

«Hay clientes a los que con escanear PAX… no usa toda esa información que viene y no lo explica». La «Promoción» de
la tarjeta de «Planes de pago» es el ahorro frente al pago sugerido ($513 − $339 = $174), que el prompt maestro ya
calcula. Lo que faltaba: **por qué sale en menos**. El punto c) de la campaña ahora lo dice, sin cifras y con sus
palabras de la v481: «al ser en un solo pago, no se le cobran los moratorios y se le perdona la mayor parte de los
intereses». Probado con Gemini real en ese caso (cifras de sus fotos, nombre inventado): 3 de 3 con la campaña, qué
cubre, el sugerido contra la campaña, el ahorro, lo de menos contra el requerido y la activación.

## Cómo prenderlo (en Netlify, sin desplegar código)

En Netlify: Configuración del sitio → Variables de entorno.

1. `OPENAI_API_KEY`: tu llave, marcada como secreta y solo para Funciones. Nunca en el repo, en el APK ni en un chat.
2. `CONVAU_OPENAI_MODELO`: el nombre exacto del modelo, tal cual sale en tu cuenta. No hay uno por omisión (CLAUDE.md
   §9: el nombre se verifica, no se escribe de memoria). `herramientas/openai-modelos.mjs` los lista.
3. `CONVAU_MODELO` = `openai`. Para regresar a Gemini, borra esta variable.

Opcional: `CONVAU_OPENAI_ESFUERZO` (por ejemplo `low`). Es para los modelos que «razonan»: con su esfuerzo normal
pueden pasar de los 8.5 segundos que tiene la función.

**Solo para ti: `CONVAU_OPENAI_SOLO` = `angel`.** El APK siempre habla con producción, y producción es la misma para
todos los gestores: sin esta variable, García y Romero también escribirían con OpenAI y con tu saldo. Con ella, solo
el gestor cuyo nombre trae esa palabra (sin acentos ni mayúsculas; varios, separados por comas: `angel, garcia`). A los
demás los escribe Gemini, como en la v510, y su diagnóstico dice «OPENAI · no aplica a «…» (CONVAU_OPENAI_SOLO) ·
escribió Gemini». No la marques como secreta: su valor sale en el repo y el escáner de secretos de Netlify tumbaría
el despliegue (lo mismo con `CONVAU_MODELO` y `CONVAU_OPENAI_MODELO`). Solo `OPENAI_API_KEY` es secreta.

Recomendado: pon en OpenAI un **límite de gasto mensual** (Billing → Limits). La función de Netlify no pide
identificarse; con una llave de pago, ese límite es tu tope.

## Cómo probarlo

**En el APK** (el teléfono solo habla con producción; las vistas previas piden entrar a Netlify):

1. Merge del PR a `main`. No hace falta instalar APK nuevo: es del servidor.
2. En Netlify, en **producción**: las tres variables y `CONVAU_OPENAI_SOLO` = `angel`.
3. Genera 4 o 5 clientes seguidos en «Visita hoy» o «No sé si ya pagó». En el diagnóstico debe decir
   `openai:<modelo>` (o «OPENAI … escribió Gemini» con el motivo, si falló).
4. Quita `CONVAU_MODELO` y genera otro: debe decir Gemini.

Para la prueba lado a lado aquí (la jornada de 32 clientes inventados con OpenAI), la llave tiene que estar guardada
en este entorno para `api.openai.com`. Luego:

```
node herramientas/openai-modelos.mjs
node herramientas/maestro-real.mjs salida.json --vueltas 2 --openai <modelo>
```

Esa prueba todavía **no se corrió**: falta la llave en este entorno.

## Interruptores

- `USAR_OPENAI` en `netlify/lib/openai.mjs` (nuevo): en false, la v510 idéntica aunque las variables estén puestas.
- Las variables de Netlify de arriba: sin cualquiera de las tres, Gemini.

## Cómo se comprobó

- **Validador nuevo en el CI:** `herramientas/openai.mjs`, con 29 comprobaciones, con OpenAI y Gemini simulados (sin
  red ni llave). Revisa:
  - lo que se le manda: la URL, la llave, el modelo, el prompt maestro como sistema y los datos como usuario,
    `store: false`, sin `temperature` ni `top_p`;
  - cómo se lee la respuesta: el texto, cortado por largo, la negativa, los errores y los tokens;
  - la misma revisión y corrección (la segunda vuelta también va a OpenAI);
  - el paso a Gemini con su diagnóstico en cuatro fallas: sin saldo (429), una página HTML (502), respuesta vacía y
    sin contestar a tiempo;
  - que lo que no es el prompt maestro siga con Gemini;
  - el interruptor (sin cualquiera de las tres variables, Gemini);
  - el filtro de gestor: con `CONVAU_OPENAI_SOLO=angel`, el de Angel va a OpenAI y el de otro gestor (también su
    corrección) a Gemini, con su línea en el diagnóstico;
  - que no haya ninguna llave escrita en el repo.

  Quitando a propósito el paso a Gemini, salen 4 en rojo; quitando el filtro de gestor, 2.
- Este entorno sí llega a `api.openai.com`: sin llave contesta 401, que es lo esperado.
- Los 39 validadores node del CI en verde, `node --check` e importación de los módulos.
- `herramientas/compilar-local.py` (cambió el workflow) completo **en verde** (6.5 min), con el paso nuevo, hasta el APK.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/openai.mjs` | Nuevo: la llamada a OpenAI (con su reloj y `res.ok`), la respuesta con la forma de la de Gemini, el motivo de la falla, la configuración desde Netlify y el filtro de gestor (`openaiParaGestor`, `CONVAU_OPENAI_SOLO`) |
| `netlify/functions/armar-prompt.mjs` | `llamarRedaccion`: quién escribe (OpenAI en el cobro del prompt maestro, si está prendido y es para ese gestor; si falla, Gemini) y la línea «OPENAI» del diagnóstico |
| `netlify.toml` | `included_files` con `netlify/lib/openai.mjs` |
| `herramientas/openai.mjs` | Nuevo: el validador del CI |
| `herramientas/openai-modelos.mjs` | Nuevo: los modelos de tu cuenta (fuera del CI) |
| `herramientas/maestro-real.mjs` | `--openai <modelo>`: la jornada con OpenAI de verdad, con los tokens por mensaje |
| `.github/workflows/build-apk.yml` | El paso «Validar OpenAI en el cobro» |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | La regla de OpenAI (§9), el módulo, el interruptor y sus pruebas |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v511 |

Esta versión **no necesita APK nuevo**: es del servidor y llega con el merge (Netlify). Se prende después con las
variables de Netlify.
