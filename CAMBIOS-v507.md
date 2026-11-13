# v507 · Días de atraso calculados y «Sin deuda» solo

Angel (13-nov), con la v506: «actualmente también los días de atraso no se actualizan y eso es un error grande». Los
días no salen en ninguna pantalla del Bluebird, y hay clientes sin campaña. También le gustó que «Sin deuda» se
marque solo. La especificación está en `PLAN-GALA.md` §54; las decisiones, en §46.

## Qué cambia para el gestor

- **Los días de atraso se actualizan** con lo que lee el Bluebird en **Pago sugerido**, que tienen todos los
  clientes, con campaña o sin ella, más su día de pago:
  - pago semanal = sugerido − requerido ($1,339 − $971 = $368);
  - pagos atrasados = atraso ÷ pago semanal, hacia arriba ($948 ÷ $368 → 3);
  - días = desde el pago más viejo sin pagar hasta hoy. Si paga los miércoles y debe 3 pagos, hoy viernes 13 son
    **16 días**.

  Con el cliente de las fotos, las dos cuentas dieron justo lo que enseña el banco en su pantalla de campaña: «Pago
  semanal $368» y «Pagos atrasados 3».
- «Del banco» dice «Días de atraso calculados con el atraso y el pago semanal que leyó el Bluebird.», y la caja
  «Guardado en el cliente. 16 días de atraso, calculados.».
- La hoja Mensaje, el renglón de Clientes y «Generar resumen» ya salen con esos días.
- **«Sin deuda» solo.** Si el Bluebird lee requerido $0 y atraso $0, el cliente queda «Sin deuda» hasta su
  próximo día de pago, igual que cuando lo marcas tú al revisar la PAX. Sale de «Para volver a escribir», y la caja
  dice «Guardado en el cliente. Sin deuda hasta el miércoles 18.». Si estaba marcado y la PAX dice que debe, la
  marca se quita.
- **Si el cliente no tiene día de pago** (algunos vienen así del banco), los días no se pueden calcular: se quedan
  los de antes con su fecha, y la caja dice «Sin día de pago: los días de atraso no se pudieron calcular.».
- **Un cliente con más de un crédito** puede salir con menos días que el banco, que cuenta el crédito más atrasado.
  Por eso, con los próximos archivos del banco se comparan los días calculados con los del banco y te aviso de las
  diferencias.

## Cómo probarlo

1. Instala el APK **solo en el celular**: el Bluebird se queda con la v506.
2. Con un cliente que deba: toca «Leer de la PAX» y abre Pago sugerido en el Bluebird. «Del banco» debe enseñar los
   días calculados con su nota.
3. Con un cliente al corriente (requerido $0 y atraso $0): debe quedar «Sin deuda hasta …».

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `DIAS_CALCULADOS` (nuevo): en false, los días de antes con su fecha, como en la v506.
- `SIN_DEUDA_SOLO` (nuevo): en false, «Sin deuda» solo a mano.

## Cómo se comprobó

- JUnit:
  - `LecturaPaxTest.losDiasCalculadosYSinDeuda` (nueva). Cubre el cálculo: el cliente de las fotos; el día de pago
    (ese día todavía no cuenta); un pago justo y uno y un poco; los casos que no se pueden calcular. Cubre lo que se
    guarda y «Sin deuda»: al corriente, ya marcado, con deuda y vencida; y los interruptores. `LecturaPaxTest` queda
    en 15 pruebas.
  - `FichaConsultaTest.losDiasDeAntes`: la nota de los días calculados.
  - `SinDeudaTest` y `ResumenClienteTest` en verde.
- `herramientas/compilar-local.py` completo **en verde** (5.8 min): los pasos del CI que corren aquí, con todas las clases de
  pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `diasCalculados`; `aGuardar` con los días calculados y «Sin deuda»; `textoGuardado` |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | La nota de los días calculados en «Del banco» |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | Guarda con los dos interruptores y dice qué quedó |
| `native-plugins/gala/java/…/Gala.kt` | `DIAS_CALCULADOS` y `SIN_DEUDA_SOLO` |
| `native-plugins/nucleo/test/…` | `LecturaPaxTest`, `FichaConsultaTest` |
| `herramientas/archivos-del-banco.md` | La carga borra `diasCalculados` al escribir los días y compara antes con los del banco |
| `PLAN-GALA.md` | §54: la v507; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los campos nuevos, los interruptores y la pieza pura |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v507 |

Esta versión **necesita APK nuevo solo en el celular**, porque cambia Kotlin y el lector del Bluebird no cambió.
Llega con el merge a `main`.
