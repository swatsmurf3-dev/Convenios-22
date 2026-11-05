# v495 · «Mandar a la PAX» borra hacia los dos lados, con el cursor donde quede

Angel instaló la v494 en su Bluebird SP60 (5-nov): «Quedó peor, borra los primeros números y luego escribe
de nuevo». La especificación está en `PLAN-GALA.md` §45 (v495); la decisión, en §46.

## Qué pasaba

Los dos 0 de la v494 **sí trajeron el foco**: ahora las teclas de borrar le llegan a la caja. Lo que faltaba
es que, al darle el foco, la Bluebird deja el **cursor al principio** de la caja:
- los 0 se escribían al principio;
- los retrocesos (que borran hacia atrás) solo se llevaban esos 0;
- los 10 supr de la v494 (que borran hacia adelante) se comían solo los primeros números del viejo;
- el número nuevo quedaba al frente de lo que sobraba del viejo.

## Qué cambia para el gestor

- Ahora borra **40 hacia atrás y 40 hacia adelante**: la caja queda limpia esté donde esté el cursor, al
  principio, al final o en medio. Alcanza hasta para la caja con basura pegada de los intentos fallidos.
- Lo demás sigue: los dos 0 que traen el foco y el paso lento.
- Cada envío tarda unos 10 segundos con el número más largo. Cuando se confirme que funciona, se puede
  acortar.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`, sin cambios: `PAX_FOCO` (false = el borrado de la
v493), `PAX_LENTO`, `PAX_CONECTADA` y `MANDAR_PAX`.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.traeElFocoAntesDeBorrar`: además de lo de la v494, **simula la caja** con lo que
  traía la foto de Angel (33 caracteres) y el cursor en cada lugar posible, del principio al final; con las
  teclas en orden (los 0, los retrocesos y los supr), la caja queda vacía en todos los casos.
- `herramientas/compilar-local.py`: ver abajo.
- Validadores en verde y `node --check`.

## Límites

- Que la Bluebird deje el cursor al principio se dedujo de lo que describió Angel: solo se comprueba con la
  PAX. Por eso se borra hacia los dos lados y no se depende de Inicio ni Fin.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `SUPR_FOCO` 10 → 40, `RETROCESOS_FOCO` 50 → 40 |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | La simulación de la caja con el cursor en cada lugar |
| `PLAN-GALA.md` | §45: v495; §46: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los 40 supr y por qué |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v495 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
