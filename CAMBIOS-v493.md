# v493 · «Mandar a la PAX» tolera una PAX que se come teclas

Angel cambió de PAX: ahora una **Bluebird SP60 con Android 12** (5-nov). Con ella, «Mandar a la PAX»
fallaba de dos formas: «en lugar de borrar presiona enter o entra a ese cliente viejo, también a veces se
traba y no manda el número completo, lo manda a medias». La especificación está en `PLAN-GALA.md` §45
(v493); la decisión, en §46.

## Qué pasaba

Las dos fallas tienen la misma causa: esa PAX procesa las teclas más despacio que la anterior y, al ritmo
de la v492, se le caían.
- **Llegaba a medias:** se perdían teclas del número.
- **No borraba y abría el cliente viejo:** se perdían las teclas del borrado (Ctrl+A / Fin), el número
  anterior se quedaba y el Enter abría ese cliente.

## Qué cambia para el gestor

- La app teclea **más despacio** para que la PAX no se coma teclas: el número llega completo.
- **Borra de otra forma:** ya no usa Ctrl+A ni Fin (que esta PAX no respeta), sino retrocesos y supr hacia
  los dos lados, que limpian el campo caiga donde caiga el cursor.
- Cada envío tarda un poco más que en la v492, pero llega completo y limpio. (Si con la PAX en la mano
  resulta que aún se le caen teclas, se baja más el ritmo; si va perfecto, se puede subir.)

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PAX_LENTO` (nuevo): en false, el ritmo y el borrado de la v492 (Ctrl+A / Fin, paso rápido).
- `PAX_CONECTADA` y `MANDAR_PAX` siguen igual.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.borraEnLosDosLados` (nueva): el borrado robusto no lleva Ctrl ni Fin; manda tantos
  retrocesos como supr (`RETROCESOS` de cada uno); lo robusto es borrar a los dos lados, los números y
  Enter; `SUPR` cabe en el descriptor; el paso lento es más lento que el normal pero dentro de un rango
  sano. `TecladoPaxTest` en verde.
- `herramientas/compilar-local.py` completo **en verde**: los pasos del CI que corren aquí, hasta el APK y
  su verificación, con las pruebas JUnit.
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`, `sol-gala`,
  `hilos`, `ciclo-de-vida`, `override-en-clase`, `miembros-fuera`, `claves-prefs` y los demás.

## Límites

- El ritmo exacto (`PAUSA_TECLA_LENTA_MS`, `ANTES_DE_ESCRIBIR_LENTO_MS`) solo se afina con la PAX real: aquí
  no hay Bluetooth que probar. Esta versión parte de un valor prudente; puede necesitar un ajuste tras la
  primera prueba en la Bluebird.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `PAUSA_TECLA_LENTA_MS`, `ANTES_DE_ESCRIBIR_LENTO_MS`, `SUPR`, `reportesBorrarRobusto`, `reportesMandarRobusto` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `borraEnLosDosLados` |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | Con `Gala.PAX_LENTO`: ritmo lento y borrado robusto al escribir |
| `native-plugins/gala/java/…/Gala.kt` | `PAX_LENTO` |
| `PLAN-GALA.md` | §45: v493; §46: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El paso lento y el borrado a los dos lados, y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v493 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
