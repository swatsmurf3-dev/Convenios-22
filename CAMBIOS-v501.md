# v501 · «Mandar a la PAX» ya no pierde números después de varios clientes

Angel (12-nov), con la v497 en su Bluebird SP60: «Sigue fallando mucho el mandar a Pax, después de varios
clientes, pone números incompletos, o a veces solo 2 numeros». La especificación está en `PLAN-GALA.md` §45
(v501); las decisiones, en §46.

## Qué pasaba

- Con la v496 (40 ms por tecla) el número llegaba completo. La v497 lo aceleró a 30 ms y desde entonces se
  pierden números **a media escritura**, sobre todo cuando la PAX ya estaba conectada del envío anterior.
- El celular no tiene forma de saber si una tecla llegó: Android da por buena cada tecla en cuanto la forma, no
  cuando la recibe la PAX. Si la conexión va más lenta que el envío, las teclas se amontonan en una fila y, al
  llenarse, **Android tira las que siguen sin avisar**. Se pierden de corrido: por eso a veces llegaban solo dos.
- Con la PAX ya conectada y quieta un rato entre cliente y cliente, Android pone la conexión en ahorro y tarda en
  volver. El primer envío esperaba casi un segundo al conectarse; **los siguientes empezaban en el acto**: justo
  los que fallaban «después de varios clientes».
- Las pausas de la v496 y la v497 eran teclas vacías al mismo ritmo que las demás: la fila nunca se vaciaba
  antes de los números.

## Qué cambia para el gestor

- **Los números van más despacio**: 50 ms por tecla, como alguien que teclea rápido (con 40 ya llegaban; con 30
  se perdían). El borrado sigue igual de rápido: ahí nunca faltó nada.
- **Cada envío empieza despertando la conexión** (0.6 s), también con la PAX ya conectada.
- **Las pausas dejan pasar lo que va en camino**: duran lo mismo que antes (0.4 s después de cada 0 y antes de
  los números, 0.6 s después del primer número), pero a un ritmo que deja vaciarse la fila.
- **Después del Enter, una pausa corta**: si se perdió el «soltar» del Enter, la PAX no lo repite.
- Las teclas son las mismas, en el mismo orden: los dos 0 que traen el foco, el borrado hacia los dos lados, los
  números y Enter.
- Cada envío tarda unos **8 segundos** con un número de 16 dígitos (antes 6.5). Si con esto llega completo
  siempre, en la siguiente se puede acortar.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PAX_PAUSADO` (nuevo): en false, el ritmo de la v497 (todo a 30 ms y las pausas con teclas vacías a ese paso).
- `PAX_FOCO`, `PAX_LENTO`, `PAX_CONECTADA` y `MANDAR_PAX` siguen igual.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.lasPausasDejanPasar` (nueva):
  - las teclas son exactamente las de la v497, en el mismo orden;
  - toda tecla se suelta en el reporte siguiente (también el «00» del número de la foto de Angel);
  - nunca pasan más de 100 ms sin un reporte y las pausas van a un tercio del ritmo de las teclas o menos;
  - empieza con 0.6 s de latidos; los números y el Enter van a 50 ms o más;
  - las pausas que lo arreglaron duran lo mismo que en la v497 (0.4 s, 0.4 s y 0.6 s);
  - después del Enter, solo reportes vacíos;
  - la caja de la PAX queda vacía con estas teclas, esté donde esté el cursor;
  - 16 dígitos ya conectada: menos de 8.5 s; el número más largo recién conectada: menos de 10 s;
  - con el interruptor en false salen los reportes de la v497 tal cual, a 30 ms;
  - el aviso de fallo cuenta teclas («tecla 37 de 79»), no reportes.
- Las pruebas de la v491 a la v497 siguen en verde: lo de antes no se tocó.
- `herramientas/compilar-local.py` completo **en verde** (7.5 min): los pasos del CI que corren aquí, con las
  pruebas JUnit (`TecladoPaxTest`: 11 de 11), hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Límites

- Aquí no hay Bluetooth: que la fila de Android se llene y tire teclas se dedujo de cómo falla (de corrido, después
  de varios clientes, y que a 40 ms no fallaba). Solo se confirma con la PAX en la mano.
- Si aún llegara incompleto, lo útil es una foto de la caja de la PAX y decir si fue el primer envío o uno de
  después.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `Paso`, `PAUSA_NUMERO_MS`, `LATIDO_MS`, los `LATIDOS_*`, `pasosMandar`, `pasosParejos`, `duracionMs`, `teclaEn`, `teclasEn` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `lasPausasDejanPasar` |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | Manda cada reporte con su espera; con `Gala.PAX_PAUSADO`, `pasosMandar` |
| `native-plugins/gala/java/…/Gala.kt` | `PAX_PAUSADO` |
| `PLAN-GALA.md` | §45: v501; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Las pausas con latidos, el interruptor y las funciones nuevas |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v501 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
