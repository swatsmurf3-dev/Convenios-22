# v445 · Clientes: donde ibas, las marcas de hoy y las pestañas

Lo pidió Angel: en Clientes le cuesta ver a quién ya le escribió. A veces abre una ficha solo
para revisar en la PAX si el cliente tiene deuda, y si la app se cierra por descuido ya no sabe
dónde iba. Es el diseño aprobado en el lienzo «Gala · orden», sin marcas extra de «sin WhatsApp»
ni «sin deuda». La especificación cerrada está en `PLAN-GALA.md` §17.

## Qué cambia para el gestor

- **Cada renglón dice lo que ya hiciste hoy con ese cliente, con la hora:**
  - **Escrito 10:42**, con palomita en oro: le mandaste mensaje (la hoja Mensaje o el Centro de
    envío).
  - **WhatsApp 10:05**, en verde: abriste su conversación con el botón verde.
  - **Vista 10:47**, con un ojo: abriste su ficha y no le escribiste.
  - Si le escribiste o le abriste WhatsApp, el renglón se ve apagado. La vista no lo apaga.
  - Sin nada de hoy, el renglón dice el día del último mensaje, como antes.
- **Pestañas en todas las listas: «Todos · Por escribir · Escritos hoy»,** cada una con su
  cuenta. Se combinan con el Estado (por ejemplo: Vencidos · Por escribir). La ✕ regresa a Todos.
  El botón «Mensajes · 7 días» ya no se ve; solo aparece si entraste desde «Sin mensaje», para
  poder quitarlo.
- **Cada grupo dice cuántos van:** «12 clientes · 9 de 12 escritos».
- **«Donde ibas», arriba en Clientes:**
  - la última ficha que abriste hoy desde una lista, con lo que hiciste («Viste su ficha 10:47 ·
    sin mensaje»);
  - el siguiente de esa lista que todavía no tiene nada hoy («Sigue»);
  - el botón **«Seguir en la lista»**: abre la misma lista con su Estado y su pestaña, bajada
    hasta ese cliente, con su renglón marcado en oro.
  - Tocar a cualquiera de los dos clientes abre su ficha.
  - Funciona aunque la app se haya cerrado. Al día siguiente la tarjeta ya no sale.
- **Corrección:** los clientes «No contactables» que aparecen en su zona original ya se ven
  apagados, como pedía la v433. La animación de entrada les regresaba el brillo.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MARCAS_HOY` en false: Clientes como en la v444, sin «Donde ibas», sin marcas ni pestañas.
- Los demás, como en la v444.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 6.3 min,
  hasta el APK y su verificación. JUnit: 462 pruebas, 0 fallas. Entre ellas, `MarcasHoyTest` (9
  pruebas nuevas):
  - qué marca manda;
  - las horas;
  - el lugar que solo vale hoy;
  - el siguiente sin marca;
  - las cuentas de las pestañas y de cada grupo.
- Fotos de Paparazzi nuevas, en oscuro y en Sol:
  - `dondeIbas`: la tarjeta en el inicio;
  - `seguirEnLaLista`: Vencidos bajada hasta el cliente, con las marcas;
  - `porEscribir`: la pestaña.
  - Las 13 fotos de Clientes se revisaron.
- `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`, `raiz-de-hoja`,
  `marco-que-crece`, `include-pisa-id`, `conexiones-mensaje`, `balance-kotlin`, `sin-webview` y
  `hoja-mensaje-bandera` en verde.

## Límites

- No se ha probado en un teléfono.
- **«WhatsApp» dice que abriste la conversación, no que mandaste algo:** la app no ve lo que pasa
  dentro de WhatsApp.
- Las marcas viven en el teléfono: si cambias de teléfono a medio día, el otro no las ve.
- Lo del Centro de envío de antes de esta versión sale como «Escrito», sin hora (no se guardaba).
- La tarjeta no trae el botón «Escribirle» que tenía el lienzo. La ficha ya tiene Escribir y el
  renglón su WhatsApp.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §17: la especificación cerrada; Decisiones pasa a §18, con dos nuevas |
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | **Nuevo.** Las marcas de hoy, qué manda, sus textos, el lugar, el siguiente, las cuentas por grupo |
| `native-plugins/nucleo/test/…/MarcasHoyTest.kt` | **Nuevo.** 9 pruebas |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | Las pestañas (`Hoy`), `cuentaHoy`, títulos y vacíos de «Por escribir» y «Escritos hoy» |
| `native-plugins/nucleo/java/…/CentroEnvio.kt` | `Mundo.alEnviado`: avisa cada envío |
| `native-plugins/gala/java/…/GalaEstado.kt` | Guarda las marcas de hoy y el lugar por gestor; abrir una ficha anota «Vista» |
| `native-plugins/gala/java/…/GalaWhatsApp.kt` | Abrir WhatsApp anota «WhatsApp» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MARCAS_HOY` |
| `native-plugins/gala/res/drawable/gala_ic_ojo.xml` | **Nuevo.** El ojo de «Vista» |
| `native-plugins/mensaje/java/…/MensajeNativo.kt` | Un mensaje mandado al cliente anota «Escrito» |
| `native-plugins/ajustes/java/…/CentroEnvioNativo.kt` | Cada envío del Centro anota «Escrito» |
| `native-plugins/cartera/java/…/CarteraGala.kt` | «Donde ibas», «Seguir en la lista», las pestañas, guardar el lugar, las marcas por cliente |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | La marca con su hora en el renglón, el apagado, «Aquí ibas», «N de M escritos» en la cabecera |
| `native-plugins/cartera/res/layout/cr_cartera_gala.xml` | Las pestañas y la tarjeta «Donde ibas» |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` | Fotos `dondeIbas`, `seguirEnLaLista` y `porEscribir` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `MarcasHoy`, lo que guarda `GalaEstado` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v445 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
