# v508 · «Mandar a la PAX» por el Bluebird

Angel (14-nov): con el teclado Bluetooth, «Mandar a la PAX» «a veces no pone el número correcto o entero… y es un poco
lento a veces». Sus fotos de «Búsqueda de clientes» en el Bluebird mostraron por qué: al primer dígito, la app del banco
cambia al teclado de números, y en ese cambio se perdían teclas. La especificación está en `PLAN-GALA.md` §55; las
decisiones, en §46.

## Qué cambia para el gestor

- **«Mandar a la PAX» ahora va por el Bluebird.** El número viaja por internet y el Bluebird lo pone **completo y de
  una vez** en la caja «Nombre o C.U.». Revisa que quedó entero y le da buscar. Tarda un segundo, sin pausas.
- La ficha te dice cómo quedó:
  - «La PAX tiene el número completo y ya buscó al cliente.»;
  - si no alcanzó a buscar: «… toca buscar en el Bluebird.».
- **En el Bluebird ten abierta «Búsqueda de clientes»**, igual que con el teclado. Si está otra pantalla u otra app,
  no escribe nada y te dice qué abrir.
- **Si el Bluebird no contesta** en 8 segundos (sin internet o con el lector apagado), o si la caja no acepta el
  número, va con el **teclado Bluetooth** como antes, siempre que ya esté conectado a la PAX. Si no lo está, te dice
  que revises internet y el lector.
- El lector del Bluebird solo escribe en esa caja: no navega por la app del banco ni toca nada más. La descripción en
  Ajustes → Accesibilidad del Bluebird ahora lo dice.

## Cómo probarlo

1. Instala el APK **en el celular y en el Bluebird**.
2. En el Bluebird abre «Búsqueda de clientes», con la caja vacía o con lo que sea.
3. En el celular, en la ficha de un cliente, toca «Mandar a la PAX». En el Bluebird debe aparecer el número completo y
   buscar al cliente.
4. Si algo no sale, mándame captura del aviso que te da la ficha.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PAX_POR_BLUEBIRD` (nuevo): en false, solo el teclado Bluetooth, como en la v507.

## Cómo se comprobó

- JUnit:
  - `PaxBluebirdTest` (nueva, 5 pruebas): el pedido y la respuesta viajan igual; solo se atiende un pedido de ahora;
    solo con un lector que lo sabe hacer; «Búsqueda de clientes» y su caja con los textos de las fotos; que el número
    quedó entero; que ya buscó; los textos.
  - `LecturaPaxTest` (15) y `TecladoPaxTest` (12) en verde.
- `herramientas/compilar-local.py` completo **en verde** (6.5 min): los pasos del CI que corren aquí, con todas las clases de
  pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/PaxBluebird.kt` | Nuevo: el pedido, la respuesta, la pantalla, la caja y los textos |
| `native-plugins/nucleo/test/…/PaxBluebirdTest.kt` | Nuevo |
| `native-plugins/lector/java/…/LectorBanco.kt` | Escribe el número en «Búsqueda de clientes», revisa, le da buscar y contesta |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | `pedirTecleo`, `respuestaTecleo`, `quitarPedido`, `responder`, `lector` |
| `native-plugins/lector/res/values/strings_lector.xml` | La descripción de Accesibilidad dice que también escribe ese número |
| `native-plugins/nativesheet/java/…/FichaPaxGala.kt` | Manda por el Bluebird y espera; el teclado de respaldo |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v508 |
| `native-plugins/gala/java/…/Gala.kt` | `PAX_POR_BLUEBIRD` |
| `PLAN-GALA.md` | §55: la v508; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El nodo, el lector, la pieza pura y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v508 |

Esta versión **necesita APK nuevo en los dos equipos**, porque cambia Kotlin y XML. Llega con el merge a `main`.
