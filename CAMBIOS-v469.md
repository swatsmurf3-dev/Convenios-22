# v469 · Los filtros de Clientes, por contacto

Angel pidió: «Ahora hace falta arreglar los filtros de búsqueda en cartera, necesito que me des
propuestas, porque los actuales no coinciden con lo que hay actualmente». De las propuestas eligió la A:
«La A, hazla y al terminar haz merge». La especificación está en `PLAN-GALA.md` §33.

El número v468 ya lo usa otra entrega que sigue abierta (el cierre de los mensajes, PR #46): esta es la
v469.

## Qué cambia para el gestor

### Hasta la v467

- En la lista de Clientes (Todos o una zona) había un botón «Estado» (Vencidos, Activos, Liquidados,
  Ruta), otro «Mensajes · 7 días», una ✕ para quitarlos y las pestañas «Todos · Por escribir · Escritos
  hoy».
- «Estado» viene de cuando la app cobraba convenios. Un cliente de la ruta del banco nunca sale
  «Vencido», y casi toda la cartera es de ruta.
- «Por escribir» era casi la cartera entera.
- En «Para atender», «Vencidos» salía casi en cero y «Sin mensaje · 7 días» casi en todos.
- Lo que sí haces no tenía filtro: buscar a quién le escribiste hace días para revisarlo en la PAX y
  volver a escribirle.

### Desde la v469

- **Una fila de botones, cada uno con su número.** Un toque filtra, y el buscador busca dentro del
  filtro. Si la fila no cabe, se desliza de lado.

  | Botón | Quiénes salen | Cómo van |
  |---|---|---|
  | **Todos** | La lista entera | Como antes: A–Z con sus letras; en una zona, los vencidos arriba |
  | **Para volver a escribir** | Ya les escribiste (mensaje, WhatsApp o recado) y ya pasaron sus 3 días de descanso. Solo con teléfono, sin «Sin deuda», sin «No contactar» y sin liquidar | Por zona. Cada renglón dice «Hace 7 días» |
  | **Pagan hoy** | Hoy es su día de pago. Sin liquidar | Por zona |
  | **Escritos hoy** | Les mandaste mensaje hoy, desde cualquiera de tus teléfonos | A–Z, con su «seguimiento» |
  | **Sin deuda** | Los que marcaste «Sin deuda», hasta su día de pago | A–Z, en turquesa |
  | **Convenios** | Los que no son de la ruta del banco | Los vencidos arriba y los demás A–Z, con su etiqueta |

  - Los números cuentan a cada cliente una vez, en la lista que tienes abierta (toda la cartera o la
    zona). No cambian mientras escribes en el buscador.
  - En una zona, el subtítulo dice el filtro: «7 de 30 · Pagan hoy».
  - En «Para volver a escribir», si hoy ya tiene marca, sale la marca («Vista 10:42»): así sabes a
    quién ya revisaste hoy. TalkBack lee el intento completo: «Último intento: lunes 5 (hace 7 días)».
  - Si no sale nadie, la lista dice por qué. Por ejemplo, «Nadie para volver a escribir» y abajo «Aquí
    salen a los que ya les escribiste y ya pasaron sus 3 días de descanso.». Si buscas dentro de un
    filtro y no hay nada, te dice que toques «Todos» para buscar en toda la lista.
  - «Por completar» no lleva la fila: es una lista de tarea (sin teléfono o sin zona).
- **«Para atender»** (el inicio de Clientes):
  - «Vencidos» pasa a **«Para volver a escribir»** (reloj, «ya pasaron sus 3 días»);
  - «Sin mensaje · 7 días» pasa a **«Pagan hoy»** (calendario, «es su día de pago»);
  - «Pendientes» y «Por completar» se quedan;
  - cada tarjeta abre Todos con su filtro puesto.
- **«Donde ibas»** recuerda también el filtro: vuelves a la misma lista filtrada, en el mismo cliente.

### Lo que no cambia

- Hoy, la ficha, la búsqueda (por palabras, sin acentos y por teléfono) y el mapa de zonas.
- «Vencidos de otros días» en Hoy sigue abriendo los vencidos en Clientes. La lista sale con la fila
  sin ningún botón marcado, y cualquier botón la quita.
- Ningún filtro por días de atraso: en tu archivo del banco (215 créditos), el 73 % trae hasta 30 días
  y el 20 % de 31 a 90. Casi todos caerían en el mismo.

## Interruptor

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `FILTROS_CONTACTO` en false: los filtros de la v467, tal cual («Estado», «Mensajes · 7 días», la ✕,
  las pestañas y el «Para atender» de antes). Las fotos de la v467 siguen corriendo con él apagado.
- Los demás, como en la v467.

## Cómo se comprobó

- JUnit:
  - `ClientesGalaTest`, 4 pruebas nuevas (32 en verde):
    - `quienEsParaVolverAEscribir`: los 3 días, el recado que sí cuenta y la vista que no, sin
      teléfono, «Sin deuda», «No contactar», liquidado y la línea «Hace 4 días» con su texto completo;
    - `quienPagaHoyYQuienEsConvenio`: el día de pago con espacios, el liquidado, un día que no existe
      y la ruta;
    - `losNumerosDeLaFila`: cada cliente una vez aunque venga repetido, y «Por completar»;
    - `laListaConFiltro`: quién queda, cómo se agrupa, los títulos, el subtítulo en una zona, los
      textos de la lista vacía, la búsqueda dentro de un filtro y, con el interruptor apagado, la lista
      de antes.
  - `MarcasHoyTest` (12 en verde): «Donde ibas» guarda el filtro, y uno guardado con la v467 abre en
    «Todos».
- Fotos de Paparazzi nuevas, revisadas en normal y en Modo Sol:
  - `filtroVolver`: 12 de 340, por zona, con «Hace 5 días»… y la marca de hoy donde la hay;
  - `filtroPaganHoy`: por zona;
  - `filtroConvenios`: los vencidos arriba;
  - `filtroEscritosHoy`: A–Z con su seguimiento;
  - `filtroEnZona`: «7 de 30 · Pagan hoy»;
  - `filtroParaAtender`: «Para volver a escribir 12» y «Pagan hoy 55».
- Las demás fotos de Clientes, revisadas en su hoja de contacto: cambian solo la fila y el «Para
  atender» nuevo. `vencidosPorZona`, rehecha tras el último ajuste, sale con la fila sin ningún botón
  marcado; `seguirEnLaLista` y `sinDeuda` abren esa misma lista de vencidos.
- `herramientas/compilar-local.py` completo: los 62 pasos que corre aquí (de los 68 del CI; los otros 6
  los cubre el entorno) **en verde** en 7.4 min, hasta el APK y su verificación, con las 515 pruebas
  JUnit (39 clases).
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `sin-webview`,
  `hoja-mensaje-bandera` y `balance-kotlin`.

## Límites

- **No se ha probado en un teléfono:** aquí no hay acceso a tu cartera. Lo primero que hay que ver es
  que los números de «Para atender» se parezcan a lo que dice Hoy por contacto.
- **«Para volver a escribir» cuenta los intentos de todos tus teléfonos** solo si la regla
  `intentosContacto` está puesta en tu Firebase (v465). Sin ella, cada teléfono cuenta los suyos.
- **Los números se actualizan al volver a Clientes**, no en vivo, como las marcas de hoy.
- **Lo que escribes en WhatsApp sin abrirlo desde la app, la app no lo sabe:** por ese mensaje, el
  cliente no sale en «Para volver a escribir». Sí cuentan los mensajes de la hoja (también los de antes
  de la v455, por la memoria de mensajes), el WhatsApp abierto desde la app y los recados.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §33: la especificación. Las decisiones pasan a §34, con dos nuevas |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | `Filtro`, `Criterios`, `deja`, `paraVolver`, `contactable`, `pagaHoy`, `notaVolver`, `esConvenio`, `cuentaFiltros`; `armar` con el filtro: grupos, títulos y lista vacía |
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | `Lugar.filtro`: «Donde ibas» guarda el filtro |
| `native-plugins/nucleo/test/…/ClientesGalaTest.kt` · `MarcasHoyTest.kt` | Cuatro pruebas nuevas y el lugar con su filtro |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `FILTROS_CONTACTO` |
| `native-plugins/cartera/java/…/CarteraGala.kt` | La fila (`montarChips`, `pintarChips`, `elegirFiltro`), los criterios con los intentos de `ContactoLector`, «Para atender» y «Donde ibas» con el filtro |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | La línea del renglón en «Para volver a escribir» |
| `native-plugins/cartera/res/layout/cr_cartera_gala.xml` | `crgChips`: la fila que se desliza |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` | Las fotos nuevas, el reloj fijo y la semana de escritos; las de la v467, con el interruptor apagado |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La fila, la regla y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v469 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
