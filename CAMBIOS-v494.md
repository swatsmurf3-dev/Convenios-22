# v494 · «Mandar a la PAX» trae el foco al campo antes de borrar

Angel instaló la v493 en su Bluebird SP60 (Android 12) el 5-nov: «Sigue haciendo lo mismo, o entra al
cliente o escribe el número enseguida del anterior». La especificación está en `PLAN-GALA.md` §45 (v494);
la decisión, en §46.

## Qué pasaba

El paso lento de la v493 no lo arregló: no eran solo teclas perdidas. Que el número nuevo saliera **pegado
al final** del anterior dice que los retrocesos no le llegaban al campo. Después de buscar, la Bluebird deja
el foco en la **lista de resultados**, no en la caja de búsqueda:
- los retrocesos caían en la lista y no borraban nada;
- los números sí regresaban a la caja, con el cursor al final, y se pegaban al número viejo;
- si el Enter caía en la lista, abría al cliente que estaba ahí.

La PAX anterior dejaba el foco en la caja; por eso allá funcionaba.

## Qué cambia para el gestor

- Antes de borrar, la app manda un **0**. Como cualquier número, regresa el foco a la caja de búsqueda y deja
  el cursor al final. Tras una pausa corta, borra todo (40 retrocesos y 20 supr) y escribe el número nuevo
  con Enter.
- El 0 no se queda: se borra con lo demás.
- Sigue con el paso lento de la v493. Cada envío tarda unos 7 segundos con el número más largo.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PAX_FOCO` (nuevo): en false, el borrado de la v493 (sin traer antes el foco).
- `PAX_LENTO`, `PAX_CONECTADA` y `MANDAR_PAX` siguen igual.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.traeElFocoAntesDeBorrar` (nueva): primero el 0 apretado y suelto, luego la pausa
  (solo reportes vacíos), luego 40 retrocesos y 20 supr sin Ctrl; los retrocesos alcanzan para el número
  viejo con guiones, el 0 y un número pegado de un envío fallido; mandar con foco es traer el foco y borrar,
  los números y Enter; con el paso lento, el número más largo tarda menos de 10 s.
- `herramientas/compilar-local.py`: ver abajo.
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `override-en-clase`, `miembros-fuera`,
  `hilos`, `silencios`, `sol-gala`, `claves-prefs`; `node --check`.

## Límites

- Que el 0 regrese el foco a la caja se dedujo del video y de lo que describió Angel (los números se pegaban
  al final): solo se comprueba con la Bluebird en la mano. No se usan flechas ni Tab para mover el foco: a
  ciegas podrían dejarlo en la flecha de atrás, y el Enter cambiaría de pantalla.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `TOMAR_FOCO`, `PAUSA_FOCO_REPORTES`, `RETROCESOS_FOCO`, `SUPR_FOCO`, `reportesBorrarConFoco`, `reportesMandarConFoco` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `traeElFocoAntesDeBorrar` |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | Con `Gala.PAX_FOCO`, manda `reportesMandarConFoco` |
| `native-plugins/gala/java/…/Gala.kt` | `PAX_FOCO` |
| `PLAN-GALA.md` | §45: v494; §46: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El 0 que trae el foco y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v494 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
