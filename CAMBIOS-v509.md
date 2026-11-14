# v509 · Los clientes actualizados, en oro

Angel (14-nov): «al actualizar los clientes automáticamente, no sé a cuál ya actualicé… es algo difícil identificar»,
y que la marca «se reinicie igualmente en su día de pago, ya que ahí es cuando obviamente debería cambiar la cifra».
Aprobó la maqueta del renglón en oro. La especificación está en `PLAN-GALA.md` §56; las decisiones, en §46.

## Qué cambia para el gestor

- **En Clientes, los clientes con las cifras al día salen en oro:**
  - el renglón teñido, con una barra de oro a la izquierda;
  - la palomita en lugar de las iniciales;
  - abajo, **«ACTUALIZADO · hasta mié 18»**. Si no cabe junto a las cifras, solo «ACTUALIZADO»: así no se corta
    nada.
- **Al día** quiere decir que las cifras (requerido, sugerido, días) son de su último día de pago o de después. Pueden
  venir de lo que guarda el Bluebird, de lo que capturas en la hoja Mensaje o de la carga del banco.
- **Se apaga solo en su día de pago,** que es cuando cambia la cifra. Si el cliente no tiene día de pago, a los 7 días.
- **Los «Sin deuda» se ven igual, en turquesa:** tinte, barra y palomita. Su etiqueta «SIN DEUDA · hasta mié 18» no
  cambia.
- **Arriba de la lista,** junto a «30 clientes», dice **«12 de 30 actualizados»**:
  - cuenta también los «Sin deuda»; los liquidados no cuentan;
  - en una zona, es el total de la zona;
  - si no cabe, dice «12 actualizados».
- **Lo de antes se queda:**
  - si le escribiste hoy, va «Escrito 10:42…» en lugar de la etiqueta;
  - el renglón escrito se apaga como siempre, pero sigue en oro.
- **Cambio respecto a la maqueta:** el contador quedó arriba de la lista, no en la cabecera de cada grupo. Ahí no
  cabía junto a «30 clientes · 4 de 30 escritos» sin hacerla más alta.

## Cómo probarlo

1. Instala el APK **solo en el celular**. El lector del Bluebird no cambió y se queda con la v508.
2. Abre una zona en Clientes. Los que leíste con el Bluebird desde su día de pago deben salir en oro, y arriba debe
   decir «N de M actualizados».
3. Lee otro cliente con el Bluebird («Leer de la PAX» y Pago sugerido). Al volver a la lista debe salir en oro, y el
   contador sube uno.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ACTUALIZADOS` (nuevo): en false, Clientes queda como en la v508 (las iniciales, sin oro ni contador, y «Sin deuda»
  con su contorno).

## Cómo se comprobó

- JUnit: `ActualizadoTest`, nueva, con 6 pruebas:
  - hasta su día de pago, también cruzando el mes, y sin día de pago, 7 días;
  - la fecha de las cifras: `fechaDato` de cargas viejas, una fecha futura y una rota;
  - **la misma regla que la hoja Mensaje**, día por día: siete días de pago, tres semanas, cifras de hasta 9 días
    antes. Un renglón en oro nunca tiene cifras que la hoja Mensaje dé por caducadas;
  - el contador (sin liquidados, cada cliente una vez) y sus textos;
  - los días de «Sin deuda».

  `SinDeudaTest` y `FichaConsultaTest` siguen en verde.
- Medidas con las fuentes de la app: en un teléfono de 393 dp, la tercera línea tiene 223 dp. «ACTUALIZADO · hasta mié
  18» mide 173 y «$1,250 · 23 días» 83, así que con cifras sale «ACTUALIZADO» (98), que cabe aun en 360 dp.
- `herramientas/compilar-local.py` completo **en verde** (6.3 min): los pasos del CI que corren aquí, con todas las clases
  de pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.
- Foto nueva de Paparazzi, `actualizados` (en `herramientas/fotos-paparazzi/CarteraFotos.kt`), en modo normal y en
  Modo Sol, con la cartera inventada de las fotos (Pixel 5, 393 dp). Se ve:
  - el contador arriba, «6 de 24 actualizados» junto a «30 clientes»: los 6 liquidados de la zona no cuentan;
  - con cifras, «ACTUALIZADO» completo junto a «$1,250 · 23 días»; sin cifras, «ACTUALIZADO · hasta mié 7»;
  - el escrito de hoy apagado, con su oro;
  - el de cifras viejas sin oro, con «hace 10 d»;
  - los «Sin deuda» en turquesa.

  Nada se recorta.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/Actualizado.kt` | Nuevo: quién está actualizado y hasta cuándo, el contador y sus textos |
| `native-plugins/nucleo/test/…/ActualizadoTest.kt` | Nuevo |
| `native-plugins/nucleo/java/…/SinDeuda.kt` | `hastaCorto` y `hastaLargo`: el día, para las dos etiquetas |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `fechaCifras`: la fecha de las cifras en una sola función |
| `native-plugins/gala/java/…/GalaActualizado.kt` | Nuevo: la joya con palomita, la etiqueta en oro y el contador |
| `native-plugins/gala/java/…/GalaVistas.kt` | `GalaGrupo` y `GalaPiezas.renglon` con el tinte y la barra |
| `native-plugins/gala/res/drawable/gala_ic_actualizado.xml` | Nuevo: la palomita gruesa de la joya |
| `native-plugins/gala/java/…/Gala.kt` | `ACTUALIZADOS` |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | El renglón en oro o en turquesa y la etiqueta que cabe |
| `native-plugins/cartera/java/…/CarteraGala.kt` | Quién está actualizado (una vez por cartera y por día) y el contador |
| `native-plugins/cartera/res/layout/cr_cartera_gala.xml` | `crgListaActualizados`, a la derecha de la cuenta |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` | La foto `actualizados` |
| `PLAN-GALA.md` | §56: la v509; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La pieza pura, la vista, el contador y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v509 |

Esta versión **necesita APK nuevo solo en el celular**, porque cambia Kotlin y XML de Clientes. Llega con el merge a
`main`.
