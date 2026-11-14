# v517 · En su día de pago, el pago de hoy ya cuenta como atrasado

Angel (14-nov), con la v515: «Los días siguen calculando mal… aquí calculo 56 días y en la app del banco tiene 49».
Lo que leyó el Bluebird: Pagos atrasados 8, Saldo atrasado $2,936, Pago semanal $360, y era el día de pago de la
clienta. La v515 ya tomaba los 8 pagos del banco; lo que fallaba era el día de pago: la v507 daba por hecho que el
pago de hoy «todavía no está atrasado» y empezaba a contar en el de la semana pasada (7 + 7 × 7 = 56). El banco ya
lo cuenta: su atraso de $2,936 lleva los 8 pagos de $360 con el de hoy, y los 8 van de hoy hacia atrás (7 × 7 = 49).

## Qué cambia para el gestor

- **En el día de pago del cliente, el más reciente de los pagos atrasados es el de hoy.** Con un solo pago
  atrasado, en su día de pago son 0 días; con 8, son 49.
- Los demás días, nada: se cuenta desde su último día de pago, como antes.
- Hace falta el APK nuevo (en el celular).

## Cómo se comprobó

- JUnit `LecturaPaxTest.losDiasCalculadosYSinDeuda`: el caso de Angel (8 pagos en su día de pago, sábado: 49 días,
  con los pagos del banco y con la cuenta), el de la v507 en su día de pago (14, antes 21) y un solo pago en su día
  de pago (0).
- `herramientas/compilar-local.py` completo **en verde** (7.5 min), con todas las clases de pruebas JUnit, hasta el APK.
- Los 39 validadores node del CI en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `diasCalculados`: en su día de pago, el de hoy cuenta |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | Las pruebas de arriba |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v517 |
