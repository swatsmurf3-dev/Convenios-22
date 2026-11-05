# v497 · «Mandar a la PAX» más rápido

Angel probó la v496 en su Bluebird SP60 (5-nov): «Funciona, puedes hacerlo un poco más rápido». La
especificación está en `PLAN-GALA.md` §45 (v497); la decisión, en §46.

## Qué cambia para el gestor

- Cada envío tarda unos **6.5 segundos** con un número de 16 dígitos (antes casi 10).
- Lo que lo arregló se queda igual de largo: los dos 0 que traen el foco a la caja con su pausa, la pausa
  antes de los números y la pausa después del primer número.
- Lo que se acorta:
  - cada tecla pasa de 40 a 30 milisegundos (las teclas a media escritura nunca se perdieron);
  - el borrado baja de 40 a 30 teclas hacia cada lado, que alcanzan de sobra para un número de cliente con
    guiones, esté donde esté el cursor.
- La primera vez que se conecta todavía espera casi un segundo antes de teclear, como antes.

## Interruptores

Sin cambios: `PAX_FOCO`, `PAX_LENTO`, `PAX_CONECTADA` y `MANDAR_PAX` en
`native-plugins/gala/java/mx/controla/convau/Gala.kt`.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.traeElFocoAntesDeBorrar`: las pausas que lo arreglaron duran lo mismo que en la v496
  (0.4 s la del foco y la de antes de los números, 0.6 s la del primer número); la simulación de la caja con
  un número con guiones y el cursor en cada lugar queda vacía; un número de 16 dígitos ya conectado tarda
  menos de 7 s y el más largo, recién conectado, menos de 8 s.
- `herramientas/compilar-local.py`: ver abajo.
- Validadores en verde y `node --check`.

## Límites

- Si en la caja quedó una búsqueda por nombre larga (más de 28 letras), el borrado podría no alcanzar. Con
  números de cliente alcanza siempre.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `PAUSA_TECLA_LENTA_MS` 40 → 30; `RETROCESOS_FOCO` y `SUPR_FOCO` 40 → 30; `PAUSA_FOCO_REPORTES` 10 → 13, `PAUSA_ANTES_DE_NUMEROS` 10 → 13 y `PAUSA_PRIMER_NUMERO` 15 → 20 (la misma duración) |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | Que las pausas duren lo mismo, la caja con un número y los tiempos nuevos |
| `PLAN-GALA.md` | §45: v497; §46: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Más rápido y por qué |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v497 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
