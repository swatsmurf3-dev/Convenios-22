# v514 · La campaña que lee el Bluebird llena sola la caja de oferta

Angel (14-nov): «el precio de la campaña que se escanea (debería ir en oferta PAX) no se rellena automáticamente».
El Bluebird ya leía la tarjeta de «Planes de pago» (nombre, inicial, semanal, promoción, plazo y total) y la ficha la
enseñaba en la caja «Campaña», pero nada la pasaba a la caja «Oferta autorizada en PAX» de la hoja Mensaje: esa solo
se llenaba a mano. Solo le interesan los planes de un solo pago.

## Qué cambia para el gestor

- Con «Leer de la PAX» en la ficha y la tarjeta del plan abierta en el Bluebird, **el total de la campaña de un solo
  pago queda guardado como la oferta de ese cliente**. Al abrir la hoja Mensaje, la caja de oferta ya trae el monto
  (como la oferta recordada de la v450, 7 días), y «Generar resumen» también.
- **Solo un plan de un solo pago:** semanal y plazo en 0 («0 semanas»). Si el banco enseña además un plan en semanas
  («Siguiente opción»), se ignora. Si no se leyó el total, va el inicial.
- **Si el plan dice el nombre de otro cliente** (el «Ojo» en ámbar), no se guarda.
- **Si el banco dice «no tiene planes de pago»**, la oferta recordada de ese cliente se quita.
- Si después escribes otra oferta en la hoja, se queda la tuya: lo leído solo se vuelve a poner si el Bluebird lee
  otro monto.
- Hace falta el APK nuevo (en el celular; el Bluebird se queda como está).

## Interruptores

- `OFERTA_DE_LECTURA` en `native-plugins/gala/java/mx/controla/convau/Gala.kt` (nuevo): en false, la caja solo se
  llena a mano, como en la v513.

## Cómo se comprobó

- JUnit `LecturaPaxTest.laCampanaVaALaOferta` (nueva): el plan de un solo pago de las fotos ($339), sin total (el
  inicial), sin plazo ni semanal leídos, un plan en semanas (no), los dos juntos (el de un solo pago), el de otro
  cliente (no), sin el nombre del cliente (no), un plan sin nombre (sí), sin cifras (no), «sin planes» (se quita)
  y nada leído (nada).
- `herramientas/compilar-local.py` completo **en verde** (7.7 min): los pasos del CI que corren aquí, con todas las
  clases de pruebas JUnit, hasta el APK y su verificación. La primera corrida salió roja por la prueba (le faltaba el
  nombre del cliente en un caso); con el nombre, verde. Sin nombre de cliente, un plan que dice otro nombre no se
  toma: no se puede comprobar que es suyo.
- Los 39 validadores node del CI en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `ofertaDeLaCampana`: qué monto va a la caja de oferta |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | `anotarCampana`: lo anota como la oferta recordada del cliente cuando cambia |
| `native-plugins/gala/java/…/Gala.kt` | `OFERTA_DE_LECTURA` |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | `laCampanaVaALaOferta` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v514 |
