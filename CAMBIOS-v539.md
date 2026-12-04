# v539 · El Bluebird graba desde la primera pantalla

Angel (4-dic), con la v538 recién instalada en el Bluebird: «han pasado varios minutos y no ha registrado nada». Y
después de la explicación: «Sí, hazla y al terminar haz merge».

## Qué cambia para el gestor

- **La grabación empieza con la primera pantalla de la app del banco.** No hace falta abrir antes nada en especial.
- **Por qué no grababa la v538.** Solo grababa la app que el lector ya había reconocido, y la reconoce en una pantalla de
  pago de un cliente: «Pago sugerido», «Pago requerido», «Explica el atraso», «Plan de campaña» o el aviso «no tiene
  planes de pago». Recién instalada no había ninguna reconocida. Hasta abrir una de esas pantallas no grababa nada,
  aunque se usara la app del banco.
- **La v539 ya sabe cuál es la app del banco** (`com.bancoazteca.cobranzamovil`) y la graba desde que se abre. Si
  algún día el banco cambiara de app, el lector la reconoce en su primera pantalla de pago y graba esa, como antes.
- **La fila del celular ya no se equivoca al prender el lector.** Con la v538, recién prendido el lector, la fila
  «Lo que grabó el Bluebird» podía decir que esa versión no graba, hasta su siguiente aviso. Ahora dice desde el
  principio «El Bluebird está listo para grabar…».

**El Bluebird necesita la v539** (`BUILD_LECTOR` pasa a v539). Si ya tiene la v538, abre Convenios ahí y toca
«Actualizar» en Hoy. El aviso puede tardar hasta media hora: el lector mantiene viva la app y la revisión de versión
nueva va cada 30 minutos. El celular también se actualiza, como siempre.

Nada más cambia: lo que se graba, lo que no (contraseñas, NIP y tarjetas salvo los últimos 4), dónde se guarda y
«Compartir» siguen igual que en la v538.

## Interruptores

| Interruptor | Qué apaga |
|---|---|
| `Gala.GRABAR_PAX` | El mismo de la v538: toda la grabación |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `GrabadoraPax.PAQUETE_BANCO` · `paqueteInicial` (nucleo) | La app que se graba al prender el lector: la que el lector ya reconoció y quedó recordada (`GalaEstado.paxPaquete`) o, si ninguna, la del banco. Es la misma del paso «Declarar la app del banco para leer su versión (v538)» del CI: si cambia, se cambian las dos |
| `GrabadoraBluebird` (lector) | Arranca con `paqueteInicial`. Su `estado` (el `gr` del latido) arranca con la grabación en cero, así que el primer latido ya lo lleva. `reconocida` solo cambia de app si el lector reconoce otra |
| `LecturaPax.BUILD_LECTOR` | v539 |

## Cómo se comprobó

- **JUnit:** `GrabadoraPaxTest` gana una prueba (23 en total). Sin app recordada:
  - se graba la del banco;
  - una recordada gana;
  - la primera pantalla ya sale en la parte, con `pk` de la app del banco;
  - la fila de recién prendido dice «listo para grabar».
- **`herramientas/compilar-local.py`:** todo en verde en 5,6 min. Pasan las 737 pruebas de Kotlin (736 antes más la
  nueva) en `testReleaseUnitTest`, sin fallas. En el APK:
  - `aapt2` confirma `versionName='v539'` sin `application-debuggable` y con el `<queries>` de la app del banco;
  - `apksigner` da la misma huella SHA-256 que la v538 (`db692ae7…3b108`).
- **Los validadores sueltos:**
  - `balance-kotlin.py` sobre cada `.kt` que cambió;
  - `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
    `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py` y `pasos-del-ci.py`;
  - el YAML del workflow y `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

En los equipos: el Bluebird con la v539 y, sin abrir ninguna pantalla de pago, unas pantallas de la app del banco. Uno
o dos minutos después, la fila del celular con sus números.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/GrabadoraPax.kt` | `PAQUETE_BANCO` y `paqueteInicial` |
| `native-plugins/nucleo/test/…/GrabadoraPaxTest.kt` | La prueba nueva |
| `native-plugins/lector/java/…/GrabadoraBluebird.kt` | Arranca con la app del banco y con el estado del latido |
| `native-plugins/lector/java/…/LectorBanco.kt` | Comentarios |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v539 |
| `.github/workflows/build-apk.yml` | Comentario: el paquete del `<queries>` es el de `PAQUETE_BANCO` |
| `PLAN-GALA.md` | §64 |
| `MAPA-DE-LA-APP.md` | La app que se graba al prender |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v539 |
