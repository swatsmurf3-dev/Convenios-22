# v515 · Los días de atraso con los pagos atrasados del banco

Angel (14-nov): «revisa el cálculo de los días de atraso, se calculan mal». Con sus fotos de ese día («Explica el
problema del atraso»: Pagos atrasados 4, Saldo atrasado $384, Pago semanal $89), la v507 calculaba 5 pagos atrasados:
$384 ÷ $89 = 4.3 y redondeaba siempre hacia arriba. Eran 7 días de más. Además, el «Pagos atrasados» que el banco
enseña en esa pantalla no se usaba.

## Qué cambia para el gestor

- **Si el Bluebird leyó «Explica el problema del atraso»** (los clientes con campaña), los días salen de los
  **«Pagos atrasados» que dice el banco**, no de una cuenta.
- **Si no** (solo Pago sugerido), la cuenta de siempre (atraso ÷ pago semanal), pero **al más cercano**, no hacia
  arriba: $384 ÷ $89 = 4.3 → 4, como el banco, y $948 ÷ $368 = 2.6 → 3, como antes. Nunca menos de 1 pago.
- De ahí, igual que en la v507: el pago más viejo sin pagar, contado desde su día de pago hasta hoy.
- Hace falta el APK nuevo en el celular. El Bluebird se queda como está: el número lo saca el celular del texto
  que ya sube el Bluebird.

## Lo que todavía no se sabe

Con solo dos casos del banco (el de la v507 y el de hoy), «al más cercano» cuadra con los dos; «hacia arriba» fallaba
en uno. Si encuentras un cliente sin campaña con los días distintos a los del banco, mándame sus cifras (requerido,
sugerido, atraso, día de pago y los días del banco) y lo ajusto.

## Cómo se comprobó

- JUnit `LecturaPaxTest`:
  - `losDiasCalculadosYSinDeuda`: el caso de hoy ($424 / $513 / $384, pagando los lunes, al sábado 14: 26 días; la
    v507 daba 33), los de antes, el redondeo al más cercano (1.5 → 2; menos de medio pago → 1) y los pagos del
    banco mandando sobre la cuenta;
  - `losPagosAtrasadosDelBanco` (nueva): el número tras la etiqueta en el texto del Bluebird, sin esa pantalla
    (null), sin número después (null) y que llega a lo que se guarda en el cliente.
- `herramientas/compilar-local.py` completo **en verde** (7.4 min), con todas las clases de pruebas JUnit, hasta el APK.
- Los 39 validadores node del CI en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `pagosDelBanco` (nueva); `diasCalculados` con los pagos del banco y al más cercano; `aGuardar` se los pasa |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | Las pruebas de arriba |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v515 |
