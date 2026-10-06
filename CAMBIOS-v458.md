# v458 · Sin deuda, en turquesa, hasta su día de pago

Lo pidió Angel. Revisa en la PAX a los clientes a los que les escribió hace días y, si no deben, no
tiene caso volver a revisarlos hasta que tengan deuda. Pidió también un color que se note. La
especificación está en `PLAN-GALA.md` §29.

## Qué cambia para el gestor

- **Botón nuevo en la ficha**, debajo de Llamar · Escribir · Cómo llegar: **«Sin deuda (lo revisé en la
  PAX)»**.
  - Al tocarlo se pone en **turquesa** y dice «Sin deuda hasta el miércoles 14 · Quitar».
  - Si lo marcaste por error, tócalo otra vez y se quita.
- **La marca dura hasta su próximo día de pago.** Ese día el cliente vuelve solo a la normalidad, sin
  que hagas nada.
  - Si lo marcas el mismo día de pago, dura hasta el de la semana siguiente.
  - Si el cliente no tiene día de pago, dura 7 días.
- **Turquesa intenso**, el único color de ese tono en la app:
  - **En Clientes**, el renglón se tiñe de turquesa y lleva la etiqueta **«SIN DEUDA · hasta mié 14»**.
    No se apaga.
  - **En la ruta del banco**, la parada lleva la misma etiqueta.
  - En Modo Sol se oscurece para que se lea al sol.
- **Ya no te lo pide:**
  - sale de **«Por escribir»** en Clientes;
  - sale de **«Ya puedes contactar»** en Hoy;
  - si es una parada de la ruta, cuenta como revisada y no sale en «Te faltan».
- En la lista de todos los clientes sigue apareciendo, en turquesa, para que lo encuentres si lo buscas.
- La marca se guarda en Firebase, igual que «No contactar»: no se pierde si cambias de teléfono.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `SIN_DEUDA` en false: sin el botón y sin el turquesa, como en la v457.
- El botón vive en la ficha para consultar: con `FICHA_CONSULTA` apagado, tampoco sale.
- Los demás, como en la v457.

## Cómo se comprobó

- JUnit:
  - `SinDeudaTest` (4 pruebas nuevas): hasta qué día dura (su día de pago, el mismo día, sin día de
    pago, cruzar el mes), hasta cuándo sigue vigente, los textos, y que sale de «Por escribir»;
  - `HoyContactoTest.sinDeudaFueraDePorContactar`: fuera de «Ya puedes contactar», la etiqueta en la
    ruta, la parada cuenta como revisada, y con el interruptor apagado todo queda como antes.
- Fotos de Paparazzi nuevas, revisadas:
  - `CarteraFotos.sinDeuda`: tres renglones en turquesa entre los vencidos;
  - `fichaGalaSinDeuda`: el botón marcado;
  - `fichaGalaSinDeudaSinMarcar`: el botón sin marcar;
  - `galaRutaSinDeuda`: la parada con su etiqueta.
- `herramientas/compilar-local.py` completo: los 62 pasos del CI **en verde** en 8.9 min, hasta el APK
  y su verificación, con todas las pruebas JUnit.
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `sin-webview` y
  `balance-kotlin`.

## Límites

- No se ha probado en un teléfono.
- En la lista, la etiqueta turquesa ocupa el lugar de la marca de hoy (como «Escrito 10:42») y corta un
  poco el número de cliente, igual que las marcas.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §29: la especificación; Decisiones pasa a §30 |
| `native-plugins/nucleo/java/…/SinDeuda.kt` | **Nuevo.** Hasta qué día dura, si sigue vigente, los textos |
| `native-plugins/nucleo/test/…/SinDeudaTest.kt` | **Nuevo** |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | «Por escribir» deja fuera a los «Sin deuda» |
| `native-plugins/nucleo/java/…/HoyContacto.kt` · `HoyGala.kt` | Fuera de «Ya puedes contactar»; la etiqueta en la parada |
| `native-plugins/nucleo/test/…/HoyContactoTest.kt` | Una prueba nueva |
| `native-plugins/gala/java/…/GalaSinDeuda.kt` | **Nuevo.** El turquesa: tinte, etiqueta, letra |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `SIN_DEUDA` |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` · `FichaHojaGala.kt` | El botón «Sin deuda» en la ficha |
| `native-plugins/cartera/java/…/CarteraGala.kt` · `CarteraGalaAdapter.kt` | El renglón en turquesa; fuera de «Por escribir» |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | La etiqueta en la parada |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` · `HojasFotos.kt` · `HoyFotos.kt` | Las fotos nuevas |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `SinDeuda`, el campo `sinDeudaHasta`, el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v458 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
