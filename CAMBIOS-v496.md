# v496 · «Mandar a la PAX» hace una pausa después del primer número

Angel instaló la v495 en su Bluebird SP60 (5-nov): «Sigue fallando», con foto. La especificación está en
`PLAN-GALA.md` §45 (v496); la decisión, en §46.

## Qué pasaba

**El borrado ya funcionó**: en la foto no quedaba nada del número anterior. Pero el cliente
`0101002590029558` llegó a la caja como `00-10-02590-029558`: faltaba **solo el segundo dígito**. En la foto
de la v493 también faltaban los dígitos que seguían al primero.

Con la caja vacía, al llegar el primer número la app del banco se pone a trabajar (empieza a buscar, pone los
guiones) y la tecla que llega en ese instante se pierde. Las demás entran bien.

(El aviso «No se cuenta con cobertura para realizar la operación» de esa foto es de la app del banco, por
falta de señal; no lo causa esta app.)

## Qué cambia para el gestor

- Después de borrar, una pausa corta (unos 0.4 s) antes del primer número.
- Después del primer número, otra pausa (unos 0.6 s), como cuando alguien teclea a mano. Luego los demás
  números y Enter.
- Todo lo demás sigue igual: los dos 0 que traen el foco, el borrado hacia los dos lados y el paso lento.
- Cada envío tarda unos 10.5 segundos con un número de 16 dígitos. Cuando se confirme que funciona, se
  acorta.

## Interruptores

Sin cambios: `PAX_FOCO`, `PAX_LENTO`, `PAX_CONECTADA` y `MANDAR_PAX` en
`native-plugins/gala/java/mx/controla/convau/Gala.kt`.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.traeElFocoAntesDeBorrar`: después del borrado, la pausa, el primer número, la pausa
  larga, los demás y Enter, en ese orden; la pausa tras el primer número dura más que las teclas que se
  perdían; los números llegan todos y en orden (solo cambian las pausas); el número más largo tarda menos de
  12 s. La simulación de la caja con el cursor en cada lugar sigue en verde.
- `herramientas/compilar-local.py`: ver abajo.
- Validadores en verde y `node --check`.

## Límites

- Que la tecla se pierda por el trabajo de la caja con el primer número se dedujo de las dos fotos: solo se
  comprueba con la PAX.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `PAUSA_ANTES_DE_NUMEROS`, `PAUSA_PRIMER_NUMERO` y las pausas en `reportesMandarConFoco` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | El orden con las pausas y que lleguen todos los números |
| `PLAN-GALA.md` | §45: v496; §46: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Las dos pausas y por qué |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v496 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
