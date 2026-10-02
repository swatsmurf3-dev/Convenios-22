# v428 · Cartera: todos los clientes de la A a la Z y búsqueda por nombre y teléfono

Lo pidió Angel: «que en Cartera esté la opción de ver a todos los clientes de
todas las zonas por orden alfabético y buscarlos por nombre». Y lo precisó:
«poner Eduardo y que vayan apareciendo todos los Eduardo», «también por
teléfono».

Hasta la v427 a un cliente solo se llegaba tocando su colonia en el mapa. El
buscador no mostraba clientes: solo encendía las colonias donde había alguno,
y había que entrar a cada una.

## Qué cambia para el gestor

| Antes (v427) | Ahora |
|---|---|
| Para encontrar a alguien había que saber su colonia | Encima del mapa, un renglón: **«Todos los clientes · A–Z»** con cuántos son. Al tocarlo, la lista de toda la cartera en orden alfabético |
| Escribir en el buscador solo encendía colonias | Escribir en el buscador **estando en el mapa** abre la lista A–Z, y se va acortando con cada letra: «Edu» → todos los Eduardo |
| «juan perez» no encontraba a «PEREZ HERNANDEZ JUAN» | Cada palabra se busca por su lado, en cualquier orden |
| «nunez» no encontraba a «NUÑEZ», «jose» no encontraba a «JOSÉ» | Sin acentos ni mayúsculas |
| El teléfono no se buscaba | Un número encuentra también por teléfono: «834160» o «160-06» encuentran el 834 160 0611. Y el número como se copia de WhatsApp: «+52 834 160 0611» o «+52 1 834 160 0611» |
| Si nada coincidía, una lupa sin texto | Dice por qué: «Nadie coincide con «eduardo» en los 607 clientes.», o el filtro que deja a todos fuera y dónde se quita |

En cada renglón de la lista va el nombre (en rojo si está vencido, como en la
colonia) y abajo **la zona y el número de cliente**. Sin dinero, igual que en
la colonia. Al tocarlo se abre como siempre: deuda, Llamar, WhatsApp, ⋮ y
«Ver ficha»; y se cierra el teclado, que tapaba esos botones.

- **Orden:** alfabético en español (la Ñ después de la N, «Álvarez» junto a
  «Alvarez»), el mismo que ya ordena las zonas. Los que no tienen nombre van
  al final, como «Sin nombre». Dos con el mismo nombre se ordenan por zona.
- **Filtros:** la lista obedece los mismos filtros de ⋮ → Resumen de cartera
  que el mapa. El título lo dice («Todos · Vencidos») y la cifra también
  («12 de 607»).
- **Atrás** (o la ←) regresa al mapa, como desde una colonia; otra vez atrás,
  a Hoy.
- Dentro de una colonia el buscador sigue filtrando esa colonia: no te saca
  a la lista.
- El ← de la colonia pasó de 44 a 48dp (el mínimo de la app).

## Cómo funciona

- **`CarteraTodos.kt`** (núcleo, Kotlin puro): el orden, el renglón de abajo,
  el título, la cifra y el texto de la lista vacía. La pantalla solo pinta lo
  que sale de ahí. Su espejo, `herramientas/espejo-cartera-todos.mjs`, lo
  transcribe y lo compara contra `localeCompare(…, 'es')` de la ICU en miles
  de listas al azar, y genera `CarteraTodosTest.kt`.
- **La lista no filtra por su cuenta.** Toma lo que ya filtró
  `CarteraContrato.armar` (búsqueda y filtros), así que el mapa encendido, la
  colonia y la lista obedecen exactamente la misma regla.
- **La búsqueda nueva** está en los dos lados, iguales: `CarteraContrato`
  (lo que se pinta sin WebView) y `_listaFiltradaCartera` de `index.html` (lo
  que compara el espejo cuando hay WebView). Una palabra «numérica» (solo
  dígitos y `( ) + . -`) busca además entre los dígitos del teléfono. Y una
  búsqueda que es SOLO un teléfono de 10 dígitos o más busca sus últimos 10:
  así «+52 …» encuentra el teléfono guardado sin lada. Se quitan las marcas
  invisibles de dirección que WhatsApp pega alrededor de un número copiado.

### Interruptores de emergencia

| Constante | Dónde | En `false` |
|---|---|---|
| `LISTA_TODOS` | `CarteraSheet.kt` | Ni renglón ni lista: la Cartera de la v427 |
| `ABRIR_LISTA_AL_ESCRIBIR` | `CarteraSheet.kt` | El renglón se queda, pero escribir en el mapa vuelve a solo encender colonias |
| `BUSQUEDA_POR_PALABRAS` | `CarteraContrato.kt` y `_BUSQUEDA_POR_PALABRAS` en `index.html` | La búsqueda de la v421 a la v427. **Se apagan los dos juntos**: el espejo exige que valgan igual |

Fuera de los interruptores, porque son silencios o medidas de antes: la lupa
del mapa ahora tiene texto y el ← de la colonia mide 48dp.

## Cómo se comprobó

Se hizo en tres pasos, cada uno validado antes de juntarlos:
1. el contrato A–Z;
2. la búsqueda;
3. la pantalla.

- **`espejo-cartera-todos.mjs`: 21 comprobaciones, 0 problemas.**
  - El orden contra `localeCompare(…, 'es')` de la ICU, en 4,000 listas al azar (hasta 607 clientes en 25 zonas) y en 211,600 pares de nombres y zonas.
  - Las trampas de los datos reales: nombre null, número o booleano, NBSP, espacios de más, Ñ, nombres de 26 letras, «Sin zona», clienteId repetidos y numCliente de 20 dígitos guardado como número.
  - Los textos, en 252 combinaciones de filtro, búsqueda y total. Ninguno sale vacío.
  - Cuatro negativas que tienen que salir rojas: orden por código, «Sin nombre» en la S, repetidos sin descartar y «Sin zona» en la S.
  - Genera `CarteraTodosTest.kt`.
- **`espejo-cartera-contrato.mjs`: la búsqueda nueva, idéntica en Kotlin y en el JS de `index.html`.**
  - Una cartera fija con una trampa por cliente y 42 búsquedas, cada una con las dos reglas (31 cambian de una a otra).
  - Los 19 ejemplos que tienen que salir: «juan perez» → PEREZ HERNANDEZ JUAN, «nunez» → NUÑEZ y Núñez, «160-06» → 834 160 0611 y 8341600611, «+52 1 834 160 0611» copiado de WhatsApp → los mismos…
  - 1,500 carteras al azar con la regla nueva y 600 con el interruptor al revés, en los dos lados.
  - Exige que los dos interruptores valgan igual.
  - Negativas nuevas: la búsqueda de la v427 con JS en la nueva, sin quitar acentos, sin teléfono y con las palabras en orden.
- **JUnit:** `CarteraTodosTest` (9 pruebas) y `CarteraContratoTest` (18) en verde.
- **`compilar-local.py` en verde** sobre la versión final, con los arreglos de la revisión (5.1 min): todos los pasos del CI, con todas las JUnit, el APK y su verificación de integridad.
- **Con los tres interruptores en `false`**, Kotlin compila (`compileDebugKotlin`), antes y después de los arreglos de la revisión.
- `sin-webview.mjs` (24 comprobaciones, 33 negativas; la nueva exige que el interruptor de la búsqueda valga igual en Kotlin y en JS, y lo vigila el CI), `balance-kotlin.py` (110 archivos), todos los XML de `res/` y `node --check` del JS de `index.html`: sin problemas.

### El azar de los espejos se repetía

Al juntar los pasos, el espejo del contrato se puso rojo en una comprobación de cobertura. Ya no salía ninguna cartera «arreglo» ni ningún `"9" >= "30"`.

La causa no era la búsqueda. Era el generador al azar: `semilla * 1103515245` en doble pasa de 2⁵³ y pierde los bits de abajo. Desde la semilla del espejo, la serie cae en un **ciclo de 10,466 valores**. Las «1,500 carteras al azar» eran mucho menos variadas de lo que decían, y al agregar búsquedas el ciclo se movió a una zona sin esas trampas.

- En los dos espejos de Cartera el paso ahora es `Math.imul`, exacto.
- Cada uno tiene una comprobación nueva: un millón de valores sin repetirse. Con el paso viejo se pone roja (se repite a los 13,888).
- Dos umbrales de cobertura estaban calibrados sobre el ciclo corto y se ajustaron:
  - búsquedas que cambian de regla: más de 40 (salen ~65);
  - la negativa de la búsqueda recortada: más de 10 de 60 paseos (salen 17–25).

**Lo que destapó el azar arreglado.** Hay tres diferencias entre Kotlin y JS que **ya estaban en la v427**: se comprobó corriendo el espejo de la v427 con el mismo arreglo. No las trae la v428 y no tocan la lista A–Z, que se arma con los grupos por urgencia y no con los de zona.
- `fechaJs("0007-13-01")`: V8 la lee como una fecha de 2001 y el port da NaN. Es una fecha basura.
- `gruposZona[i].total`: Kotlin cuenta un cliente más que JS en una zona, en una cartera de cada 1,500. Tiene que ver con los «eco» de No contactables.
- El orden de zonas con nombre de número («0» y «10») en un caso con ecos.

Quedan como **fallos preexistentes conocidos** (ver Pendiente). Tras la revisión (punto 7 abajo), `espejo-cartera-contrato.mjs` da **275 de 279**. Las 4 que fallan son `fechaJs` en las 4 zonas horarias. La diferencia de zonas con ecos se cuenta aparte (1 de 1,500 carteras) y cualquier otra diferencia pone la comprobación en rojo.

### Pruebas en el teléfono

1. Cartera → «Todos los clientes · A–Z»: la lista completa, de la A a la Z, con la cifra igual al total de la cartera.
2. En el mapa, escribir «edu»: se abre la lista con todos los Eduardo, de cualquier zona.
3. Escribir «perez juan» y «juan perez»: salen los mismos.
4. Escribir «nunez»: salen los NÚÑEZ y los NUÑEZ.
5. Escribir parte de un teléfono («160 06»): sale su dueño. Copiar un número de WhatsApp («+52 834 …») y pegarlo: sale su dueño.
6. Tocar un renglón: se cierra el teclado y se abre el panel con Llamar y WhatsApp.
7. Atrás: al mapa. Atrás otra vez: a Hoy.
8. Con ⋮ → Resumen de cartera → Vencidos: el renglón dice «Todos · Vencidos · A–Z» y «N de 607».
9. Entrar a una colonia y escribir: filtra la colonia, no abre la lista.

### Revisión adversarial

Tres revisores (la pantalla, la regla de búsqueda y los validadores) y, por cada hallazgo, un escéptico que intentó refutarlo leyendo el código. De 9 hallazgos quedaron 8, todos menores; se arreglaron 7 aquí:

1. **La lupa del mapa no se recalculaba al entrar ni al salir de la lista.** Tras una búsqueda sin resultados, al volver con atrás el mapa quedaba en blanco, sin el «Nadie coincide…». Con un filtro que no deja a nadie, la lupa quedaba encima de la lista. Ahora `abrirTodos` y `volverAMosaico` la recalculan; con `LISTA_TODOS` apagado, `volverAMosaico` queda como en la v427.
2. **Tocar el renglón A–Z durante el vuelo del mapa** (200 ms) abría la colonia debajo de la lista. Las dos quedaban encimadas y la A–Z dejaba de actualizarse. Con la lista abierta, el vuelo ya no abre la colonia.
3. **Pegar sobre la búsqueda anterior no abría la lista** si el texto quedaba más corto (pegar «1600611» sobre «rodriguez»). Ahora cuenta lo que entró, no el largo.
4. **TalkBack leía «Todos los clientes» con un filtro puesto.** Ahora lee lo mismo que se ve.
5. **Un teléfono copiado de WhatsApp no encontraba a su dueño**: «+52» no está en un teléfono guardado sin lada. Es lo del teléfono completo de arriba, con sus casos en la JUnit y dos negativas nuevas: sin el teléfono completo y sin quitar las marcas de dirección.
6. **Que los dos interruptores de la búsqueda valgan igual no lo vigilaba el CI.** Las JUnit pasan la regla a mano. Ahora lo exige `sin-webview.mjs`, con tres negativas: apagado solo en Kotlin, solo en JS y puesto solo en un comentario.
7. **«Contrato completo» quedaba siempre en rojo por la diferencia de la v427.** Así no podía avisar de una diferencia nueva de la búsqueda. Ahora esa diferencia se cuenta aparte, solo con su forma exacta (`gruposZona[i].total` o `.zonaKey`, que el recorrido alcanza después de que kpis y la lista por urgencia salieron idénticos), y cualquier otra la pone en rojo. Lo mismo en «lo que pinta Kotlin» y «cambios de filtro».

El octavo queda pendiente (abajo). El descartado: la JUnit de `CarteraTodos` prueba valores crudos que la pantalla nunca le pasa. No es un defecto, la prueba cubre de más.

## Pendiente (no entra en esta versión)

- **Las tres diferencias que destapó el azar arreglado** (arriba). Son de antes de la v428 y salen solo con datos raros, pero en campo pinta Kotlin: lo que diverja de JS es lo que ve el gestor. Conviene una versión aparte que encuentre la causa de cada una y la deje con su prueba JUnit.
- **Un numCliente de 20 dígitos guardado como número** se ve en notación exponencial («5.201012345123457E19»), en el renglón A–Z y, desde antes, en el de la colonia. org.json lo lee como Double. El arreglo es que el contrato (Kotlin y JS) mande el número como texto, y toca la salida que comparan el espejo y la JUnit: va en su propio paso.
- **El mismo generador de ciclo corto en otros 9 espejos**: `espejo-hoy`, `espejo-avisos`, `espejo-pendientes`, `espejo-formularios`, `espejo-login`, `espejo-cobro-rapido`, `espejo-ruta-banco`, `espejo-escaneo-alta` y `espejo-tono-cortes`. Los tres últimos usan `& 0x7fffffff`, que redondea igual antes de recortar. Arreglarlos puede destapar diferencias como las de aquí, así que va en su propio paso.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/nucleo/java/mx/controla/convau/CarteraTodos.kt` | Nuevo: el contrato de la lista A–Z |
| `native-plugins/nucleo/test/mx/controla/convau/CarteraTodosTest.kt` | Nuevo, generado por `espejo-cartera-todos.mjs --junit-kotlin` |
| `herramientas/espejo-cartera-todos.mjs` | Nuevo: el espejo de `CarteraTodos` contra la ICU, con sus negativas |
| `herramientas/sin-webview.mjs` | El interruptor de la búsqueda igual en Kotlin y en JS, con tres negativas (corre en el CI) |
| `native-plugins/nucleo/java/mx/controla/convau/CarteraContrato.kt` | `BUSQUEDA_POR_PALABRAS`, `normalBusqueda`, `telefonoDeBusqueda` y la búsqueda por palabras, sin acentos y por teléfono |
| `www/index.html` | `_BUSQUEDA_POR_PALABRAS`, `_normalBusquedaCartera`, `_telefonoDeBusquedaCartera`, `_coincideBusquedaCartera` y `_listaFiltradaCartera` con la regla nueva |
| `herramientas/espejo-cartera-contrato.mjs` · `native-plugins/nucleo/test/mx/controla/convau/CarteraContratoTest.kt` | La búsqueda nueva en la transcripción, con sus negativas; la prueba regenerada. El azar sin ciclo corto (`Math.imul`) con su comprobación, y los dos umbrales recalibrados |
| `native-plugins/cartera/java/mx/controla/convau/CarteraSheet.kt` | El renglón de entrada, la lista A–Z, abrirla al escribir o pegar (`SimpleTextWatcher` dice cuánto entró), el texto de la lupa y su recálculo al entrar y salir, el vuelo del mapa que ya no abre la colonia encima de la lista |
| `native-plugins/cartera/java/mx/controla/convau/CarteraListaAdapter.kt` | `actualizarTodos` y el renglón con zona y número |
| `native-plugins/cartera/res/layout/cr_cartera.xml` | `crTodosFila`, `crTodos` (`crTodosVacio`, `crListaTodos`); ← de 48dp |
| `MAPA-DE-LA-APP.md` | Piezas, duplicados, interruptores y la herramienta nueva |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v428 |
