# v434 · Hoy en Gala (el diseño nuevo, segunda pantalla)

Sigue el diseño «Gala» que Angel aprobó en Claude Design (5-oct). Después de Clientes (v433)
llega **Hoy**, la pantalla que se abre todos los días: el tablero, el interior de una zona y
la ruta del banco, con los tableros «App-Hoy», «App-Zona» y «App-Ruta» del lienzo. La
especificación cerrada está en `PLAN-GALA.md` §6.

## Qué cambia para el gestor

### Hoy · el tablero
- **Arriba**: tu inicial en un anillo de oro, «Buenos días, Angel» (tardes y noches según la
  hora) y si hay **conexión** («Conectado», punto verde; o «Sin conexión · ves lo guardado en
  el teléfono», punto ámbar). A la derecha, la **campana** con el número de pendientes; abre
  el panel de siempre. En esta pantalla ya no flota la campana aparte.
- **«Hoy te esperan 55 clientes»** en grande: los clientes cuyo día de pago es hoy (por
  cobrar, cobrados y de ruta). Al abrir, la cifra cuenta de 0 a 55.
- **La tarjeta del avance**: un anillo «11 DE 55» y los renglones **Cobrados · Por cobrar ·
  De ruta** (si hay) **· Vencidos de otros días** (si hay). Tocar el de vencidos abre
  Clientes → Vencidos, agrupados por zona: es lo que hacía «Ver los vencidos restantes en
  Cartera».
- **Atajos**: **Ruta** (con el número de paradas; solo si llegó ruta del banco) · **Nuevo**
  (el formulario de siempre) · **Escribir** (la pestaña Mensajes) · **Buscar** (abre Clientes
  con el buscador listo y el teclado arriba).
- **Zonas de hoy**: cada zona con su color y su inicial, cuántos clientes tiene hoy, una barra
  con lo cobrado y a la derecha **cuántos faltan** («POR VER»). Una zona terminada dice
  **«✓ LISTA»**, se apaga y baja al final; no desaparece. Primero las que faltan, de la A a la
  Z, y «Sin zona» al final.
- Día sin nada: «Nada programado para hoy» con su detalle. Día sin cobros pero con vencidos:
  «Hoy no hay cobros del día» y el renglón de vencidos.

### Hoy · dentro de una zona
- ← para volver, «Lunes · día de pago», el nombre de la zona en grande (hasta dos renglones)
  y **«6/7 POR VISITAR»**.
- **Por visitar | Cobrados**: dos pestañas; el oro se desliza a la elegida. Una zona ya
  terminada abre en Cobrados.
- Cada cliente: sus iniciales en el color de la zona, el nombre, el **número de cliente** (en
  letra de máquina), el domicilio y las etiquetas **RUTA** y **SIN TEL.**; a la derecha el
  **botón de llamar** en oro (punteado y apagado si no hay teléfono). Tocar el renglón abre la
  ficha.
- En Cobrados: la palomita, el nombre, el número y «Cobrado hoy · $250».

### Hoy · la ruta del banco
- «14 paradas, *en orden*» y tres cifras: **paradas · con cifra · sin cifra**.
- Las paradas en el orden del banco, unidas por una línea: el número de orden, el nombre, la
  cifra a la derecha (o «Sin cifra»), el número de cliente, «zona · días de atraso» y «pago
  requerido» (o «el banco no la mandó»). Tocar una abre la ficha.

### Lo que cambió respecto al diseño
- **«Cobrados» y no «Atendidos»**: lo único que la app sabe de una visita es si quedó un pago.
- **La ruta sin «visitadas» ni «Siguiente parada»**: la app no guarda qué parada se visitó;
  un avance inventado engañaría.
- **Sin «Ver todas»** junto a «Zonas de hoy»: las zonas de hoy ya están todas; en su lugar va
  cuántas son.
- **Sin «hace 2 min»** junto a la conexión: Firebase dice si hay conexión, no desde cuándo
  está al día.

### Lo que salió de Hoy
- Los **5 primeros vencidos de otros días** que el tablero de antes metía en sus zonas (por
  orden de Firebase, no por cercanía): ahora van todos a su renglón y de ahí a Clientes.
- El buscador de Hoy (filtraba solo a los de hoy): «Buscar» abre el de Clientes, que busca en
  toda la cartera por nombre, número o teléfono.
- El cobro rápido del renglón: con el panal de hexágonos ya no estaba a la vista; el cobro se
  hace en la ficha.
- El botón de WhatsApp de cada parada de la ruta: tocar la parada abre la ficha, que tiene
  llamar y WhatsApp.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `HOY` en false: el Hoy de la v432 entero (tablero de panal, zonas en hexágonos, renglones
  con chip, ruta del banco con WhatsApp). Su layout y su código siguen en `HoySheet` y
  `HoyAdapter`.
- `CLIENTES` y `BARRA`, como en la v433.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  5.7 min, hasta el APK (21.7 MB) y su verificación. JUnit: 424 pruebas, 0 fallas.
- `HoyGalaTest` (JUnit, 19 pruebas nuevas), armadas con el contrato de Hoy de producción: la
  cifra y la tarjeta, los renglones según haya ruta o vencidos, el singular, que las zonas
  solo lleven a los de hoy (un vencido de otro día no entra) y su orden (las que faltan A–Z
  con «Sin zona» al final, luego las listas), la zona por dentro (A–Z, etiquetas, sin
  domicilio, número desde la cartera), los cobrados con su monto (un pago sin monto cae a la
  cuota), las paradas con y sin cifra y sin el «1 · » del nombre, el día vacío, el día sin
  cobros con vencidos, el saludo en los bordes de hora, la fecha sin el año, que lo leído
  como JSON da lo mismo que el árbol del contrato y que ningún texto queda vacío.
- `herramientas/sin-webview.mjs` (CI) exige también el atrás de Hoy en Gala (zona o ruta →
  tablero → «¿Salir de Convenios?»); dos pruebas negativas nuevas salen rojas (37 en total).
- `marco-que-crece.py` (CI) atrapó en las fotos la tarjeta que crecía a la pantalla entera
  (el brillo con `match_parent` dentro de un `FrameLayout` en `wrap_content`); con el brillo
  de 2 dp estirado por código sale verde, y con el error plantado, rojo.
- Validadores de Kotlin y XML del CI y los de fuera (silencios, hilos, referencias,
  balance): en verde. Los dos JS de versión pasan `node --check`.
- **Fotos con Paparazzi** (`herramientas/fotos-paparazzi.py`): Hoy en Gala en 7 casos
  (tablero, tablero abajo con las zonas, la zona más larga, una zona en Cobrados, la ruta del
  banco, día vacío y día sin cobros con vencidos), comparadas con los tableros del lienzo. Se
  corrigieron en el camino: la tarjeta que crecía y el aire de sobra arriba y abajo de la
  cifra grande (Instrument Serif reserva 0.99 em arriba; se recorta a lo que miden las
  cifras).

## Límites

- **Modo Sol**: igual que en la v433, Gala se ve igual con el Sol encendido (llega en la
  v440, `PLAN-GALA.md` §4).
- La conexión es la de Firebase en el teléfono (`.info/connected`); recién abierta la app
  puede decir «Sin conexión» un instante, hasta que Firebase conecta (se repinta solo).
- El texto «Ver los N vencidos restantes en Cartera» sigue en el contrato de Hoy (tiene
  espejo con JS); Gala no lo enseña, lo reemplaza el renglón de vencidos.
- Clientes y Hoy registran ahora la misma lista de zonas para repartir colores (la de la
  cartera nativa): alguna zona puede cambiar de tono respecto a la v433, que nadie ha visto
  en campo.
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §6: la especificación cerrada de Hoy en Gala; v434 hecha; decisiones nuevas |
| `native-plugins/nucleo/java/…/HoyGala.kt` | Nuevo, puro: la cifra del día, la tarjeta, zonas de hoy y su orden, pestañas de la zona, paradas, saludo y textos |
| `native-plugins/nucleo/test/…/HoyGalaTest.kt` | Nuevo: 19 pruebas JUnit |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` · `HoyGalaPiezas.kt` | Nuevos: la pantalla Hoy en Gala (tres niveles, movimiento) y su dibujo (anillo, línea de paradas, cursiva en un título) |
| `native-plugins/hoy/res/layout/hy_hoy_gala.xml` · `hy_gala_*.xml` | Nuevos: la pantalla y sus piezas (atajo, renglón de la tarjeta, zona, cliente, cobrado, parada) |
| `native-plugins/hoy/java/…/HoySheet.kt` | Con `Gala.HOY` infla la pantalla Gala y le pasa los datos; su atrás; `CampanaNav.Propia`; lo que la pantalla le pide (ficha, llamar, vencidos, nuevo, otra pestaña). El camino de la v432, intacto |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `HOY` y la serif cursiva |
| `native-plugins/gala/java/…/GalaJoyas.kt` | `registrarCrudos`: Hoy y Clientes reparten los tonos sobre la misma lista |
| `native-plugins/gala/res/drawable/gala_ic_*.xml` | 5 íconos nuevos: campana, mapa, teléfono, pin, palomita |
| `native-plugins/cartera/java/…/CarteraGala.kt` | Abre con el buscador listo si llega del atajo «Buscar»; registra las zonas de la cartera nativa |
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | `estaConectado()` y un oyente de cambios de conexión |
| `herramientas/sin-webview.mjs` | El atrás de Hoy en Gala y sus dos negativas |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las fotos de Hoy en Gala (7 casos); las de la v432 se saltan con `Gala.HOY` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Hoy en Gala, `HoyGala` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v434 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
