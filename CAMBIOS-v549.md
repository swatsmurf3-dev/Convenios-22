# v549 · La caja de la oferta solo toma la regularización

Es el paso 0 de `PLAN-MOTOR.md` (§10), el que va antes que todo porque podía salir un mensaje con la cifra equivocada.
Angel le dio el sí y pidió cuidar el detalle para que haya los menos errores posibles. Es un APK chico: solo cambia
qué cifra llena la caja de la oferta con lo que lee el Bluebird.

Se hizo como v547, pero mientras esperaba el merge entraron a `main` la v547 («Campañas» también de todos los
clientes, #125) y la v548 («Campañas» ordenada por el % abajo de su sugerido, #126): sale como v549, con lo de las dos.

## Qué cambia para el gestor

**1. La caja «Oferta autorizada en PAX» solo se llena con la regularización.**
- La caja dice «Hoy regulariza con $… y con eso cubre tu atraso…», y el mensaje toma esa cifra como la campaña.
- La misma cifra sale en «Generar resumen» de la ficha («Campaña: regulariza con…») cuando no hay planes leídos a la
  mano.
- **Hasta la v548** la llenaba el primer plan de un solo pago que leía el Bluebird, sin mirar su nombre:
  - con un cliente que solo tiene liquidación, la revisión automática abre ese plan (no hay otro), y la caja decía «Hoy
    regulariza con $<la liquidación>…»;
  - a mano pasaba igual si en esa lectura se abría primero la liquidación.
- **Ahora** la toma con el mismo criterio que la lista «Campañas»:
  - el plan de un solo pago cuyo nombre empieza con «Regularizacion»: «Especial», «Legendaria», «inmediata» y, sin
    internet, «Regularización Especial Offline» (con acento);
  - con la misma cifra que enseña la lista: su «Inicial» (en la oferta es igual al total).

**2. Con solo la liquidación, la caja no se toca.**
- Se queda como estaba: vacía, la que escribiste a mano o la regularización de otra lectura.
- **Una excepción:** si la caja tiene justo la cifra de esa liquidación, se quita de la caja y de «Generar resumen» al
  volver a leer sus planes: con la revisión de su zona, o abriendo la liquidación con «Leer de la PAX». Casi siempre la
  dejó ahí una versión anterior por este error; si la escribiste tú, también se quita, porque en esa caja la liquidación es una
  cifra equivocada.
- Hasta que se le vuelva a leer, la que quedó de antes se queda en su caja; si su liquidación cambió desde entonces, ya no es
  la misma cifra y tampoco se quita sola. Si ves «Hoy regulariza con» y una cifra de liquidación, bórrala a mano. De
  todos modos la caja olvida su oferta a los 7 días de la última vez que se anotó (al leerla o al generar un mensaje).
- Un plan de un solo pago sin nombre o con otro nombre («Plan Diferido») tampoco la llena: no se sabe si es
  regularización. La lista ya decía «Sin regularización de un solo pago».

**3. Lo demás no cambia.**
- El aviso «El cliente no tiene planes de pago disponibles» la sigue quitando, y el plan con el nombre de otro cliente
  sigue sin contar.
- La caja se puede escribir a mano como siempre.
- El servidor y el generador no cambian: el mensaje toma lo que diga la caja.
- **Solo el celular necesita la v549.** El Bluebird lee igual: `BUILD_LECTOR` sigue en v546 y no pide actualizarse; se
  puede quedar con la que tiene. Si lo instalas en los dos, también está bien.

## Interruptores

- `Gala.OFERTA_SOLO_REGULARIZACION` (nuevo, `true`). En `false`, la caja vuelve a como estaba hasta la v548: el primer
  plan de un solo pago, sin mirar su nombre, y no quita nada.
- `Gala.OFERTA_DE_LECTURA` sigue apagando todo el llenado de la caja.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `LecturaPax` (nucleo) | • `ofertaDeLaCampana`: de los planes de este cliente (los que `nombreCoincide` no dice que son de otro), `CampanasZona.regularizacion`, y su cifra con `CampanasZona.pago` (el «Inicial»; sin él, el total). Con «sin planes de pago», `""` como antes; si no, `null` y la caja se queda como estaba.<br>• `ofertaAQuitar` (nueva): si con esta lectura la caja no se llena y la oferta recordada es justo la cifra que habría puesto el camino de antes con lo mismo, se quita.<br>• `ofertaDelPrimerPlan`: el camino de antes (v514 a v548) tal cual, para el interruptor en `false` |
| `GuardarLectura` (lector) | `anotarCampana` escoge el camino con el interruptor. Con la v549, si la caja no se llena y `ofertaAQuitar` dice que sí, anota `""`: la recordada se quita |
| `Gala` | `OFERTA_SOLO_REGULARIZACION` |

La lista y la caja ya no pueden decir cosas distintas: la caja usa las mismas dos funciones de `CampanasZona`.

## Cómo se comprobó

Todo se volvió a correr después de mezclar `main` (la v547 y la v548), sobre el código que va en este PR.

**JUnit** (nucleo, 793 pruebas sin fallas; 5 nuevas, en `LecturaPaxTest`):
- `conSoloLaLiquidacionLaCajaNoSeToca` (nueva): «Liquidacion Especial», «Legendaria» e «Inmediata» solas no llenan la
  caja; tampoco con la regularización en semanas leída antes, ni un plan de un solo pago sin nombre o «Plan Diferido».
  El camino de antes (`ofertaDelPrimerPlan`) sí las tomaba.
- `laLiquidacionLeidaAntesQueLaRegularizacion` (nueva): leída antes o después, la caja toma la regularización ($850, no
  los $4,100 de la liquidación); también «Legendaria» e «inmediata»; la de un solo pago aunque la de semanas se haya
  leído antes. La regularización de otro cliente no cuenta, y la liquidación no entra en su lugar.
- `losNombresSinInternet` (nueva): «Regularización Especial Offline» llena la caja, sola o con «Liquidación Especial
  Offline» leída antes; la liquidación sin internet sola, no. Con el acento separado de la letra, en mayúsculas o con
  espacios de más, igual.
- `laLiquidacionQueQuedoDeAntesSeQuita` (nueva): se quita si la caja tiene justo la cifra de la liquidación leída (también
  sin internet y con la regularización en semanas). Se queda con otra cifra (una regularización de otra lectura), si
  no hay oferta recordada, si se leyó la regularización (la caja se llena con ella), con la liquidación de otro cliente
  y sin planes leídos.
- `laCajaYLaListaDicenLoMismo` (nueva): 9 lecturas por los dos caminos, la caja y el renglón de la lista «Campañas»
  (`campanaPax` y `CampanasZona.fila`). Donde la lista enseña la regularización, la caja tiene la misma cifra; donde
  dice que solo hay liquidación, que es en semanas o que no hay regularización de un solo pago, la caja no se llena. Con
  un inicial distinto del total, las dos dicen el inicial.
- `laCampanaVaALaOferta`: sin el inicial, el total.
- **Prueba negativa**, cada cambio por separado (las 4 fallan como deben):
  - el camino de antes tal cual (el primer plan, sin mirar su nombre): fallan las 5 nuevas; `conSoloLaLiquidacionLaCajaNoSeToca`
    dice «expected null, but was:<4100>»;
  - el nombre sin quitarle los acentos: falla `losNombresSinInternet`, «expected:<850> but was:<null>»;
  - la cifra con el total primero, como antes: falla `laCajaYLaListaDicenLoMismo` (la lista dice $850 y la caja
    $900);
  - quitar la recordada sin comprobar que sea esa cifra: falla `laLiquidacionQueQuedoDeAntesSeQuita`.

**Los validadores sueltos:**
- `balance-kotlin.py` sobre los 4 `.kt` que cambiaron;
- `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
  `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
  `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y
  `calientes.py`, en verde (los avisos de `calientes.py` ya estaban y ninguno es de estos archivos);
- `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 8.2 min.
- Pasan las 793 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 788 de `main` (v548) y 5 nuevas.
- En el APK, `aapt2` confirma `versionName='v549'` sin `application-debuggable`.
- `apksigner` da la huella SHA-256 de siempre, la del keystore del repo (`db692ae7…3b108`).
- Los 304 archivos de código que compiló (271 de Kotlin, con sus pruebas, y 33 de `www/`) son idénticos, byte por
  byte, a los del commit.
- Maven Central le contestaba «429» (demasiadas peticiones) a este entorno: aquí Gradle bajó las librerías de su espejo
  en Google, con un ajuste de esta máquina que no va en el repo. En GitHub no cambia nada.

**Lo que no se pudo probar aquí:** la caja con el Bluebird y la PAX de verdad.

Con la v549 en el celular (el Bluebird puede seguir con la que tiene):
1. busca un cliente que solo tenga liquidación y haz que el Bluebird lea sus planes (la revisión de su zona, o abriendo
   la liquidación con «Leer de la PAX»);
2. abre su hoja Mensaje: la caja «Oferta autorizada en PAX» no debe tener la liquidación (si la tenía de antes, ya no);
3. con un cliente que tenga regularización y liquidación, ábrelas en el orden que sea: la caja debe decir la
   regularización, la misma cifra que su renglón en la lista «Campañas»;
4. si algo no cuadra, dime qué decía la caja y qué planes tenía, o mándame la grabación.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `ofertaDeLaCampana` con el criterio de la lista; `ofertaAQuitar` (nueva); `ofertaDelPrimerPlan`, el camino de antes |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | 5 pruebas nuevas; en `laCampanaVaALaOferta`, el total cuando falta el inicial |
| `native-plugins/lector/java/…/GuardarLectura.kt` | `anotarCampana`: el interruptor y la liquidación que quedó de antes y se quita |
| `native-plugins/gala/java/…/Gala.kt` | `OFERTA_SOLO_REGULARIZACION` |
| `PLAN-MOTOR.md` | El paso 0, hecho en la v549 |
| `herramientas/app-del-banco.md` | La caja tampoco depende del lugar del plan y reconoce los nombres sin internet |
| `MAPA-DE-LA-APP.md` | La v549 en `GuardarLectura` y el interruptor nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v549 |
