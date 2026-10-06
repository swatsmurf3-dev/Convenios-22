# v457 · Recados a referencias: con su voz, sin IA

Angel (6-oct), al empezar a mandar recados desde el botón «Recado» de la ficha (v456): «como nunca
los usaba apenas me di cuenta que los mensajes generados son muy pobres y extraños». El que mandó:

> Hola, buenos días, Andrea Alvarez Lucas. Mi nombre es Angel Ubaldo y le escribo de Banco Azteca.
> Estoy tratando de localizar a Elidia Lizbeth Alvarez Sifuentes, su número me aparece como
> referencia. Si tiene manera de comunicarse con esa persona, le pido de favor que le diga que se
> comunique conmigo a este número, y si no, no se preocupe, se lo agradecería mucho, que tenga buen
> día!

Por qué salía así:
- **El nombre completo de la referencia.** Desde la v456 «Recado» llena el nombre con el del archivo
  del banco (nombre y dos apellidos). El prompt lo pegaba tal cual en un saludo fijo que la
  revisión exigía letra por letra.
- **«esa persona».** El nombre de pila de la clienta no está en el diccionario, así que no hubo
  trato y el prompt usó su respaldo.
- **El texto copiado.** El modelo copiaba palabra por palabra uno de los ejemplos del prompt. Esos
  ejemplos los escribió Claude en la v424; Angel nunca los votó.
- **El final.** El cierre «se lo agradecería mucho, que tenga buen día!» se pegaba con coma después
  de «y si no, no se preocupe».

## Qué cambia para el gestor

- **El recado ya no lo escribe la IA.** Sale de un banco de 31 recados escritos con sus giros: los
  de sus 60 mensajes, sin nada del crédito. Sale al instante y no gasta cuota.
- **A la referencia la saluda con su trato y nombre de pila** («señorita Andrea»), nunca con
  apellidos.
  - Si el nombre no es seguro, la saluda sin nombre.
  - Ejemplos: «Referencia sin nombre», un apellido que también es nombre («Alma Delia Reyna López»),
    o un nombre de pila que no está en el diccionario.
- **Al cliente lo nombra completo y en el orden en que se dice.**
  - «Elidia Lizbeth Alvarez Sifuentes», también cuando está guardado como «ALVAREZ SIFUENTES ELIDIA
    LIZBETH».
  - Con trato si es seguro: «la señorita Karla Alvarez», «el señor Juan de la Cruz».
  - Nunca «esa persona».
- **Se presenta como él:** «Soy Angel Ubaldo, de Banco Azteca.», «Le escribe…», «Mi nombre es…, soy
  de Banco Azteca.». Nunca «cobranza».
- **Una sola petición:** que el cliente lo busque por este mismo número. La despedida va aparte, como en sus mensajes: «Que tenga un
  excelente día.»
- **Cuatro casos, según lo que escriba en «Detalles del recado»:**
  - Nada: el primer recado (16).
  - «su número ya no entra»: el teléfono del cliente no sirve (5).
  - «quedó de avisarle»: un seguimiento que agradece el ofrecimiento (5).
  - «no la conoce»: solo da las gracias y se despide, sin pedir nada (5).
- **Cada vez sale otro.**
  - Al mismo número no se le repite uno hasta agotar los de su caso.
  - Dos referencias del mismo cliente el mismo día reciben recados distintos.
  - Regenerar da otro, y lo que no se manda no cuenta como usado.
- **No insiste con quien no debe nada.** No se genera el recado y la hoja dice por qué:
  - si la nota dice que pidió que no le escriban (ahora también en «Un número libre», que no tenía
    ese freno);
  - a un número que ya recibió el cierre;
  - si la nota dice que no contestó y ya recibió un recado;
  - más de un seguimiento de «quedó de avisarle» por cliente.
- Extensión «Corto» da los cortos. Presión no cambia nada en un recado.
- De noche (de las 19:00 en adelante) saluda «Buenas noches» y no sale el que pregunta «¿Cómo va su
  día?».

## Interruptor

`RECADOS_BANCO` en `netlify/lib/recados-banco.mjs`. Se apaga sin commit con
`CONVAU_RECADOS=apagado` en las variables de Netlify (y volver a desplegar). Apagado, todo queda
igual que en la v456, byte por byte en 255 casos.

Si el banco no puede escribir el recado, lo escribe el modelo como antes y el motivo queda en el
diagnóstico. Pasa, por ejemplo, sin nombre del gestor o si ninguna plantilla pasa la revisión.
- En ese caso la referencia también sale con trato y nombre de pila, o sin nombre.

## Decisiones

- **Las 4 primeras palabras se cuentan después del saludo, de la cortesía y de la presentación.** Su
  voz abre con «Soy Angel…» en 27 de sus 30 primeros mensajes, y eso no es lo que él llama «empieza
  igual».
- **Dice que le escribe porque su número aparece como referencia** (Angel, r5: «no me gusta que no
  comente que la contacto porque es referencia»). La lectura prudente (secreto bancario, LIC 142)
  era no decirlo; Angel decidió decirlo. Va en los 21 recados de primer contacto y de teléfono muerto.
- **Nunca dice «no hace falta que me responda»** ni nada parecido (Angel, r5). La revisión lo
  rechaza.
- **Sin salida** (Angel, r6: «No tampoco eso de, si no tiene mucho trato también está bien»): ningún
  recado dice «también está bien», «no hay problema» ni «si no tiene trato». La revisión lo rechaza.
- **«de Banco Azteca» se queda** como en sus mensajes. Ninguna norma lo prohíbe frente a un tercero;
  si cumplimiento pide otra cosa, es un cambio de texto.
- **Un cliente guardado apellido-nombre se reordena solo cuando es claro.**
  - La primera palabra tiene que ser solo apellido, y la segunda no puede ser un nombre de pila
    conocido. Si no, va como viene: «ALVAREZ JUAN CARLOS» no se vuelve «Carlos Alvarez Juan».
  - Costo: un solo apellido con un nombre que no está en la lista («ALVAREZ ELIDIA LIZBETH») sale
    reordenado mal.
- **Los frenos del recado viven en el servidor** (`frenoDelRecado`). Con el crudo, los pregunta
  `armar-prompt` antes de todo, así que también frenan el camino del modelo.
- `www/ia-nucleo.js` gana dos exports para el servidor (`soloApellidoIA`, `esPilaIA`). El teléfono
  no los usa: **no hace falta instalar el APK** para los recados.

## Cómo se comprobó

- `herramientas/recados-banco.mjs` (nueva, paso propio en el CI): 69 comprobaciones encendido y 34
  apagado, 0 problemas. Con la historia de git, 71. Revisa:
  - **Render:** todas las plantillas × referencia con nombre o sin él × cliente con trato o sin él ×
    mañana, tarde y noche × varios gestores. Busca huecos, «al/del», concordancia, cifras, largos y
    la revisión del recado.
  - **Nombres:** 36 de referencia y 27 de cliente, entre ellos mayúsculas del banco, parentesco,
    partículas, «MA.», «Tomás» y los dos órdenes.
  - **Notas:** los 4 modos, los frenos (también por el número libre), y que el texto de la nota
    nunca entra al mensaje.
  - **Selección por el handler real:** 40 referencias de 15 clientes en 30 días, sin repetir al mismo
    teléfono, distintas entre referencias del mismo cliente y sin gastar al regenerar.
  - **Interruptor:** apagado es la v456 byte por byte.
  - **Pruebas negativas plantadas:** «crédito», «!», hueco suelto, «no hace falta que me responda», «esa persona», dos
    que empiezan igual y la selección vieja. Todas salen en rojo, también el recado que reportó
    Angel.
- Los 29 pasos node del CI dan rc=0 con el banco encendido y apagado.
- Revisión:
  - **Textos:** tres redactores independientes y un juez. Después, una ronda de revisión (ley, su
    voz, variedad y cómo lo lee un extraño), arreglos, una verificación adversarial, otra ronda de
    arreglos, una lectura «como Angel» de 15 recados seguidos y una revisión legal.
  - **Código:** tres revisores adversariales (selección y memoria, nombres y ley, integración) y sus
    arreglos, más 24 mutaciones que la herramienta caza.
- Sin llamadas al modelo ni a Netlify. Las muestras salen del handler real con 0 llamadas al modelo.

## Límites

- **Angel no ha votado los textos.** Cada uno se cambia en su renglón de `PLANTILLAS_RECADO` sin
  tocar lo demás.
- **El freno solo conoce lo que escribió el banco en los últimos 30 días.** Un recado del modelo o
  tecleado a mano no cuenta.
- **El horario:** fuera de 8:00–21:00 la app sigue avisando y deja mandar al segundo toque, igual
  que con el deudor.
- **Un nombre de pila que no está en el diccionario** hace que la referencia salga sin nombre.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/recados-banco.mjs` | Nuevo: los 31 recados, nombres de la referencia y del cliente, notas, frenos, selección, revisión, interruptor |
| `netlify/functions/armar-prompt.mjs` | El freno del recado antes de todo; el banco de recados junto al de Angel en el modo final y en `solo_prompt` (`modelo: 'banco-recado'`, «BANCO · id»); el respaldo del modelo con el nombre de la referencia limpio |
| `www/ia-nucleo.js` | `soloApellidoIA` y `esPilaIA` (los usa el servidor) |
| `netlify.toml` | `recados-banco.mjs` en `included_files` |
| `herramientas/recados-banco.mjs` | Nueva: la herramienta del CI |
| `herramientas/banco-angel.mjs` · `entrada-cruda.mjs` · `prompt-gestor-prueba.mjs` · `gestor-real.mjs` | Prueban el camino del modelo con los recados apagados (`CONVAU_RECADOS=apagado`) |
| `.github/workflows/build-apk.yml` | Paso propio «Validar el banco de recados» |
| `MAPA-DE-LA-APP.md` | Fila de `recados-banco.mjs`, interruptor y herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v457 |

Llega con el despliegue de Netlify (magenta-chaja-f4a2b0) al hacer merge a `main`; no hace falta
instalar el APK para los recados.
