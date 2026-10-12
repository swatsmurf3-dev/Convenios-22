# v473 · «Cerca de mí»

Angel pidió ver en el mapa a los clientes que le quedan cerca. Aprobó la propuesta con «Sí hazlo y cuando
acabes haz merge». La especificación está en `PLAN-GALA.md` §35; las decisiones pasan a §36, con dos
nuevas.

## Qué cambia para el gestor

Todo esto sale **solo en tus cuentas** (Angel y Angel Pruebas).

- **Un atajo nuevo en Hoy: «Cerca»**, junto a Ruta, Nuevo, Escribir y Buscar.
- Abre el mismo mapa de Google, centrado en ti, con los clientes de tu cartera a **1 km o menos**:
  - hasta 30, los más cercanos, cada uno con un número por cercanía (1 = el más cercano);
  - el aro del número va del color de su estado: naranja al corriente, rojo vencido, azul del banco o de
    ruta;
  - alrededor, un círculo tenue de 1 km.
- **Abajo, una tarjeta chica**: «18 clientes a menos de 1 km» y los 3 más cercanos.
  - Cada renglón trae número, nombre, distancia («a 120 m») y la cifra con su letrero: «VENCIDO», «PAGA
    HOY», «paga el lunes», «pago requerido» o «RUTA».
  - **«Ver los 18»** abre la lista completa con su propio scroll, sin tapar todo el mapa. «Ocultar» la
    cierra.
- **Al tocar un renglón o un punto** sale la tarjeta del cliente, con el mismo renglón de la ruta y su
  WhatsApp. Trae **«Cómo llegar»**, que abre Google Maps hasta su casa, y **«Ficha»**. Tocar el mapa o
  «atrás» regresa a la lista.
- **Quiénes entran:** toda tu cartera con ubicación, menos los liquidados, los cobrados hoy, los de «Sin
  deuda» y los no contactables (incluida la zona «Cambio de domicilio»: su casa ya no es esa).
- **Se busca al abrir y cada vez que tocas el botón de centrarte**, con tu ubicación de ese momento. No
  se reacomoda solo mientras caminas. Si cobras a alguien, en la siguiente carga sale de la lista.
- **Si no hay nadie a 1 km**: «Nadie de tu cartera a menos de 1 km.» y «El más cercano: Nombre, a 2.4
  km.», con su punto y su tarjeta.
- Mientras llega tu ubicación dice «Buscando dónde estás…». Sin permiso de ubicación: «Sin tu ubicación no
  se puede saber quién está cerca.», con un botón para intentarlo.
- **No hace:** no avisa al pasar cerca de alguien, no traza recorrido y no tiene ajustes.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `CERCA_DE_MI` en false: Hoy sin el atajo, como en la v472.
- Los demás, como en la v472.

## Cómo se comprobó

- JUnit, `CercanosTest` (7 pruebas):
  - la distancia y su texto;
  - quién entra y quién no (liquidado, ruta liquidada, cobrado hoy con lista y con mapa, «Sin deuda»
    vigente y vencido, no contactable, cambio de domicilio, sin punto, punto en 0);
  - el orden, con dos clientes en la misma casa;
  - el radio y el tope;
  - el más cercano cuando no hay nadie;
  - la cifra, el letrero y el tono de cada caso;
  - textos sin vacíos.
- Se corrieron aquí, antes de la compilación completa: 7 de 7 en verde, con las 5 de `MapaRutaTest`.
- Fotos de Paparazzi nuevas, revisadas en normal y en Modo Sol:
  - `galaTablero`: los cinco atajos, con «Cerca» después de «Ruta»; caben;
  - `galaCerca`: «Cerca de ti», sin «Lista | Mapa» ni «Dónde pararme», «15 clientes a menos de 1 km»,
    los 3 más cercanos y «Ver los 15»;
  - `galaCercaTodos`: la lista completa con su scroll y «Ocultar»;
  - `galaCercaCliente`: la tarjeta del más cercano, con el aro naranja, «a 70 m · Centro», «paga el
    martes», WhatsApp, «Cómo llegar» y «Ficha»;
  - `galaCercaNadie`: desde Jaumave, «Nadie de tu cartera a menos de 1 km.» y el más cercano.
- `herramientas/compilar-local.py` completo **en verde** en 6.7 min: los 64 pasos que corre aquí (de los
  70 del CI), hasta el APK y su verificación, con las 534 pruebas JUnit (42 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece` e `include-pisa-id`.

## Límites

- **El mapa real no se puede ver aquí**: Paparazzi no dibuja Google Maps. Las fotos enseñan la tarjeta y
  la lista; los puntos y el círculo se ven en el teléfono.
- **Las coordenadas son las de la carga** (`domLat`/`domLng`, de `Cliente_CreditoCU`). Según la sesión de
  la ruta, tus 711 clientes las tienen. Uno sin coordenada no sale.
- No se ha probado en el teléfono. Lo primero: Hoy → «Cerca».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §35: la especificación; las decisiones pasan a §36, con dos nuevas |
| `native-plugins/nucleo/java/…/Cercanos.kt` | **Nuevo.** Quién entra, la distancia, el orden, el radio y el tope, la cifra, el letrero, el tono y los textos |
| `native-plugins/nucleo/test/…/CercanosTest.kt` | **Nuevo** |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | El modo «cerca»: los puntos con el color de su estado, el círculo de 1 km, la tarjeta con la lista y «Ver los N», la tarjeta del cliente, la búsqueda al abrir y al centrarse, el encuadre |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | El atajo «Cerca» y `Nivel.CERCA` (sin «Lista \| Mapa» arriba) |
| `native-plugins/hoy/res/layout/hy_hoy_gala.xml` · `hy_gala_atajo.xml` | El atajo nuevo |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `CERCA_DE_MI` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las fotos de «Cerca de mí» |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | «Cerca de mí», `Cercanos` y el interruptor (35 nombres, 35 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v473 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
