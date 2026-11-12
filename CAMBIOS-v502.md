# v502 · «Mandar a la PAX» espera a que salga el teclado de la PAX

Angel (12-nov), con la v501: «Sigue fallando, pone números incompletos, primero escribe siempre dos 00 los borra y
luego escribe a veces bien a veces incompleto». Mandó un video de la pantalla de la PAX. La especificación está en
`PLAN-GALA.md` §45 (v502); las decisiones, en §46.

## Qué pasaba

Lo que cambió la v501 (el ritmo del Bluetooth) no era la causa. En el video, la pantalla de la app del banco sale
negra porque no deja grabarse, pero sí se ve el **teclado en pantalla de la PAX**:
- Al empezar cada envío, el teclado de la PAX está **escondido**: la búsqueda anterior lo esconde.
- **Aparece a medio número**, como un segundo y medio antes de la consulta.
- Las dos veces que consultó, la PAX dijo «No se encontró información con los datos proporcionados»: el número
  llegó incompleto.

Cuando aparece el teclado, la PAX vuelve a conectar la caja con él y acomoda la pantalla. Los números que llegan en
ese momento se pierden. Si el teclado ya estaba en pantalla (por ejemplo, porque tocaste la caja antes), no pasa
nada: por eso a veces salía bien, y empezaba a fallar «después de varios clientes».

Lo que hace salir el teclado es el **primer número en la caja vacía**. Los dos 00 del principio no lo hacen
salir porque llegan cuando la caja todavía tiene el número anterior.

## Qué cambia para el gestor

- Después del **primer número**, la app espera **2 segundos** a que salga el teclado de la PAX y se acomode la
  pantalla (antes esperaba 0.6). Luego escribe el resto del número.
- Antes del **Enter**, espera medio segundo para que la caja termine con el último número antes de buscar.
- Los dos 00 del principio siguen: regresan el cursor a la caja antes de borrar. Que los veas aparecer y borrarse
  es normal.
- Cada envío tarda unos **10 segundos** con un número de 16 dígitos. Cuando salga bien siempre, se acorta.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PAX_ESPERA_TECLADO` (nuevo): en false, el envío de la v501. Va sobre `PAX_PAUSADO`: con ese en false, tampoco
  aplica.
- `PAX_PAUSADO`, `PAX_FOCO`, `PAX_LENTO`, `PAX_CONECTADA` y `MANDAR_PAX` siguen igual.

## Cómo se comprobó

- El video de Angel, cuadro por cuadro (no se guarda en el repo): cuándo aparece el teclado de la PAX en cada
  envío, cuándo sale «Consultando información» y qué contesta.
- JUnit, `TecladoPaxTest.esperaAlTecladoDeLaPax` (nueva):
  - las mismas teclas de la v501 y de la v497, en el mismo orden;
  - hasta el primer número, idéntico a la v501;
  - del primer número al segundo, 2 s o más; los demás números al paso de la v501;
  - del último número al Enter, medio segundo o más; después del Enter, solo reportes vacíos;
  - toda tecla se suelta en el reporte siguiente y nunca pasan más de 100 ms sin reporte;
  - 16 dígitos ya conectada: menos de 10.5 s; el número más largo recién conectada: menos de 12 s.
- Las pruebas de la v491 a la v501 siguen en verde.
- `herramientas/compilar-local.py` completo **en verde** (6.4 min): los pasos del CI que corren aquí, con las
  pruebas JUnit (`TecladoPaxTest`: 12 de 12), hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Límites

- La app del banco no deja ver su pantalla en el video: que el teclado se coma los números al aparecer se dedujo
  de cuándo aparece y de lo que contestó la consulta. Si aún llegara incompleto, lo útil es una foto de la caja
  con el teclado ya en pantalla.
- Si el teclado de la PAX tardara más de 2 s en salir, todavía podría perderse un número.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `LATIDOS_TECLADO`, `LATIDOS_ANTES_DE_ENTER`, `pasosMandarConTeclado`; `focoYBorrado` compartido con `pasosMandar` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `esperaAlTecladoDeLaPax` |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | Con `Gala.PAX_ESPERA_TECLADO`, `pasosMandarConTeclado` |
| `native-plugins/gala/java/…/Gala.kt` | `PAX_ESPERA_TECLADO` |
| `PLAN-GALA.md` | §45: v502; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La espera al teclado de la PAX, el interruptor y la función nueva |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v502 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
