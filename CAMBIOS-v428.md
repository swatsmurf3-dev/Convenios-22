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
| El teléfono no se buscaba | Un número encuentra también por teléfono: «834160» o «160-06» encuentran el 834 160 0611 |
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
  dígitos y `( ) + . -`) busca además entre los dígitos del teléfono.

### Interruptores de emergencia

| Constante | Dónde | En `false` |
|---|---|---|
| `LISTA_TODOS` | `CarteraSheet.kt` | Ni renglón ni lista: la Cartera de la v427 |
| `ABRIR_LISTA_AL_ESCRIBIR` | `CarteraSheet.kt` | El renglón se queda, pero escribir en el mapa vuelve a solo encender colonias |
| `BUSQUEDA_POR_PALABRAS` | `CarteraContrato.kt` y `_BUSQUEDA_POR_PALABRAS` en `index.html` | La búsqueda de la v421 a la v427. **Se apagan los dos juntos**: el espejo exige que valgan igual |

Fuera de los interruptores, porque son silencios o medidas de antes: la lupa
del mapa ahora tiene texto y el ← de la colonia mide 48dp.

## Cómo se comprobó

(se completa al terminar)

### Pruebas en el teléfono

1. Cartera → «Todos los clientes · A–Z»: la lista completa, de la A a la Z, con la cifra igual al total de la cartera.
2. En el mapa, escribir «edu»: se abre la lista con todos los Eduardo, de cualquier zona.
3. Escribir «perez juan» y «juan perez»: salen los mismos.
4. Escribir «nunez»: salen los NÚÑEZ y los NUÑEZ.
5. Escribir parte de un teléfono («160 06»): sale su dueño.
6. Tocar un renglón: se cierra el teclado y se abre el panel con Llamar y WhatsApp.
7. Atrás: al mapa. Atrás otra vez: a Hoy.
8. Con ⋮ → Resumen de cartera → Vencidos: el renglón dice «Todos · Vencidos · A–Z» y «N de 607».
9. Entrar a una colonia y escribir: filtra la colonia, no abre la lista.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/nucleo/java/mx/controla/convau/CarteraTodos.kt` | Nuevo: el contrato de la lista A–Z |
| `native-plugins/nucleo/test/mx/controla/convau/CarteraTodosTest.kt` | Nuevo, generado por `espejo-cartera-todos.mjs --junit-kotlin` |
| `herramientas/espejo-cartera-todos.mjs` | Nuevo: el espejo de `CarteraTodos` contra la ICU, con sus negativas |
| `native-plugins/nucleo/java/mx/controla/convau/CarteraContrato.kt` | `BUSQUEDA_POR_PALABRAS`, `normalBusqueda` y la búsqueda por palabras, sin acentos y por teléfono |
| `www/index.html` | `_BUSQUEDA_POR_PALABRAS`, `_normalBusquedaCartera`, `_coincideBusquedaCartera` y `_listaFiltradaCartera` con la regla nueva |
| `herramientas/espejo-cartera-contrato.mjs` · `native-plugins/nucleo/test/mx/controla/convau/CarteraContratoTest.kt` | La búsqueda nueva en la transcripción, con sus negativas; la prueba regenerada |
| `native-plugins/cartera/java/mx/controla/convau/CarteraSheet.kt` | El renglón de entrada, la lista A–Z, abrirla al escribir, el texto de la lupa |
| `native-plugins/cartera/java/mx/controla/convau/CarteraListaAdapter.kt` | `actualizarTodos` y el renglón con zona y número |
| `native-plugins/cartera/res/layout/cr_cartera.xml` | `crTodosFila`, `crTodos` (`crTodosVacio`, `crListaTodos`); ← de 48dp |
| `MAPA-DE-LA-APP.md` | Piezas, duplicados, interruptores y la herramienta nueva |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v428 |
