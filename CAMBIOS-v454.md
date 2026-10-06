# v454 · Las marcas de hoy en Hoy y «Toca seguimiento»

Lo eligió Angel de las ideas sacadas de cómo usa la app (la idea C):
- saber a quién ya le escribió también en Hoy, que es donde trabaja la zona;
- ver en «Escritos hoy» a quién ya le toca el seguimiento.

La especificación está en `PLAN-GALA.md` §26.

## Qué cambia para el gestor

- **En Hoy, dentro de una zona y en la ruta del banco,** cada cliente que ya tiene algo hoy lleva
  debajo una línea chica, la misma marca que en Clientes:
  - «✓ Escrito 10:42», en oro;
  - «WhatsApp 10:05» y «Vista 10:47», en gris.
  - Sin marca, no hay línea. El renglón no se apaga: en Hoy, lo terminado sigue siendo lo cobrado.
- Al volver de una ficha o de WhatsApp, la zona o la ruta que tenías abierta ya enseña la marca nueva.
- **En Clientes → «Escritos hoy»:**
  - a los **20 minutos** de un mensaje, su renglón dice **«Toca seguimiento»** con un reloj y deja de
    verse apagado;
  - antes de los 20 minutos dice «Escrito 10:42», como siempre;
  - son los mismos 20 minutos con los que la hoja Mensaje ya escribe un seguimiento en vez de un
    primer mensaje.
- «Toca seguimiento» no sale después de las 21:00 ni si el seguimiento caería a esa hora (horario de
  contacto). Tampoco sale con los envíos del Centro de envío que no guardaron la hora.
- **La app no sabe si el cliente te contestó:** WhatsApp no deja que otra app lo lea. Por eso dice
  que toca el seguimiento, no que no contestó.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MARCAS_EN_HOY` en false: Hoy como en la v453, sin las marcas.
- `TOCA_SEGUIMIENTO` en false: «Escritos hoy» con la marca sola.
- Los demás, como en la v453.

## Cómo se comprobó

- JUnit, `MarcasHoyTest` con 2 pruebas nuevas:
  - `seguimientoCuandoToca`: el minuto 20, las 21:00, un mensaje de las 20:45, sin hora, de ayer,
    WhatsApp y vista;
  - `lineaDelRenglon`: qué dice el renglón dentro y fuera de «Escritos hoy».
- Fotos de Paparazzi nuevas, revisadas:
  - `galaZonaMarcas`: la zona con un escrito, un WhatsApp y una vista;
  - `galaRutaMarcas`: la ruta del banco con las mismas marcas;
  - `escritosHoy`: «Toca seguimiento» con el reloj, sin apagar, entre escritos recientes apagados.
  - En la primera vuelta el renglón decía «Escrito 10:42 · seguimiento 11:02» y el número de
    cliente quedaba en «01…». Se acortó a «Toca seguimiento».
- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.8 min,
  hasta el APK y su verificación.
- `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`, `marco-que-crece`,
  `include-pisa-id`, `ciclo-de-vida`, `sin-webview` y `balance-kotlin` en verde.

## Límites

- No se ha probado en un teléfono.
- Las marcas viven en el teléfono, como desde la v445: otro teléfono no las ve.
- Si te quedas viendo «Escritos hoy» sin salir, el aviso cambia al volver a la pantalla, no en el
  minuto exacto.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §26: la especificación; Decisiones pasa a §27, con dos notas |
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | `tocaSeguimiento` y `linea`: cuándo toca y qué dice el renglón |
| `native-plugins/nucleo/test/…/MarcasHoyTest.kt` | 2 pruebas nuevas |
| `native-plugins/gala/java/…/GalaMarca.kt` | **Nuevo.** Pinta la línea de la marca (ícono, texto, oro o gris) |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `MARCAS_EN_HOY` y `TOCA_SEGUIMIENTO` |
| `native-plugins/hoy/java/…/HoyMarcas.kt` | **Nuevo.** Lee las marcas de hoy para Hoy (las mismas fuentes que Clientes) |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | La marca en cada cliente de la zona y en cada parada; se repinta al volver |
| `native-plugins/hoy/res/layout/hy_gala_cliente.xml` · `hy_gala_parada.xml` | La línea de la marca (`hgcMarca`, `hgpMarca`), oculta si no hay |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | «Toca seguimiento» en «Escritos hoy» y el renglón sin apagar |
| `native-plugins/cartera/java/…/CarteraGala.kt` | Le dice al adaptador si está en «Escritos hoy»; repinta al volver |
| `herramientas/fotos-paparazzi/HoyFotos.kt` · `CarteraFotos.kt` | Fotos `galaZonaMarcas`, `galaRutaMarcas` y `escritosHoy` |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `HoyMarcas`, `GalaMarca` y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v454 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
