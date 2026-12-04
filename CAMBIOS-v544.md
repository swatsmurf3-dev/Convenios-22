# v544 · La revisión de campañas ya no se detiene en «Continuar»

Angel (4-dic) probó la revisión automática de la v543. Mandó la grabación del Bluebird con un mensaje: «Falla a veces».
La grabación muestra dos fallas, las dos en el Bluebird:
- con todo cliente que tenía planes, se detenía al escoger el plan;
- al tocar «Seguir», la PAX contestaba «Debes capturar un CU válido».

Esta versión corrige las dos. La lista de lo que el Bluebird puede tocar no cambia.

## Qué cambia para el gestor

**1. Llega a la oferta de los clientes con planes.**
- **Con la v543:**
  - salían bien los de 0 planes y los que la PAX no encontraba;
  - con el primero que tenía planes, escogía «Regularizacion …» y se detenía sin tocar «Continuar»;
  - la hoja decía: «La revisión se detuvo. Iba a tocar «Continuar» en «Planes de pago» y no está en la lista de lo que se
    puede tocar: no lo toqué.».
- **La causa:**
  - Android anuncia casi todos los botones de la PAX como si fueran cajas de texto («editables»);
  - la v543 no tocaba nada en lo que se pudiera escribir;
  - lo mismo habría pasado con «Continuar» en la explicación del atraso, con «Ir a pago sugerido» y con «Cancelar» de «no
    pertenece a tu portafolio».
- **Ahora** lo que no toca es una caja de texto de verdad, por su clase. Sigue sin escribir la contraseña ni ninguna
  cantidad. Tampoco toca nunca «Cobrar», «Formalizar plan», «Calcular otra oferta», «Conocer el descuento» ni
  «Reintentar».

**2. «Seguir» con el mismo cliente ya no da «Debes capturar un CU válido».**
- **Con la v543:**
  - después de detenerse, «Seguir» manda primero al cliente en el que se detuvo, y su número ya estaba en la caja de la
    PAX;
  - la PAX le pone los guiones al número que se le escribe, pero no a los mismos dígitos que ya tenía;
  - el número se quedaba sin guiones y, al buscar, salía «Debes capturar un CU válido (Ej. 01-01-01234-1234).».
- **Ahora**, antes de darle buscar:
  - si la caja ya tiene ese número con sus guiones, no escribe nada y solo busca;
  - si tiene esos dígitos sin guiones, primero la vacía y luego escribe el número;
  - revisa que el número quedó entero y con sus guiones; si la PAX no se los puso, lo escribe ya con guiones;
  - si ni así quedan, no busca y la hoja dice: «La revisión se detuvo. La PAX no le puso los guiones al número: no le di
    buscar.».
- **Si aun así sale el aviso,** la revisión se detiene y dice: «La revisión se detuvo. La PAX dijo «Debes capturar un CU
  válido»: el número quedó sin guiones. Toca «ACEPTAR» en el Bluebird y luego «Seguir».». El Bluebird no toca ese
  «ACEPTAR».

**3. «Mandar a la PAX» escribe el número igual.**
- Escribía el número igual que la revisión, así que mandar otra vez al mismo cliente podía dejarlo sin guiones.
- Ahora usa la misma pieza (`CajaPax`).
- Si el número no queda con sus guiones, contesta «La PAX no le puso los guiones al número: no le di buscar. Va con el
  teclado.», como las otras fallas de la caja.

**4. Hay que instalar la v544 en los dos equipos.**
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v544.
- Si el Bluebird sigue en la v543, en lugar del botón la hoja «Campañas» dice: «Para que el Bluebird las revise solo,
  instálale el APK nuevo (tiene la v543).».

**Lo que vi en la grabación y no cambié:**
- El aviso «Por el momento no puedes recibir abonos de este cliente» a veces se quita solo.
- En la mañana salió con 15 clientes. Volviste a tocar el resultado 1 o 2 s después:
  - con 2 de ellos, al tercer intento abrió el cobro;
  - con otros 2, al cuarto o quinto intento salió «no pertenece a tu portafolio».
- La revisión ya vuelve a intentar a esos clientes al final de la vuelta. Queda «por confirmar» en
  `herramientas/app-del-banco.md`.
- **El orden de los planes cambia según el cliente** (preguntaste si lo había visto):
  - primero va el que la PAX marca «El mejor plan»;
  - de 22 clientes con lista, con 12 iba primero la regularización y con 10 la liquidación;
  - no vi que cambiara con el mismo cliente (17 se abrieron más de una vez).
  La revisión no depende del lugar: escoge el plan que empieza con «Regularizacion», esté donde esté. A las 14:15
  tocó «Regularizacion inmediata», que estaba segunda. Si no hay regularización, toma el que haya, y la lista dice
  «Solo liquidación».

## Interruptor

No hay interruptor nuevo: es la corrección de `Gala.REVISAR_CAMPANAS`. Apagado, la hoja «Campañas» queda como en la
v542, sin «Revisar».

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • `Vista` trae la clase de cada vista, como la da Android.<br>• `esCaja`: caja es lo editable que no es de clase Button. Sin clase, se toma por caja y no se toca.<br>• `permitido` ya no rechaza los botones «editables». La lista cerrada (pantalla, id y texto) y las prohibidas no cambian.<br>• La pantalla `CU_INVALIDO` (el aviso) se detiene con su mensaje y nunca toca su «ACEPTAR».<br>• `DESDE_VERSION` pasa a 544 |
| `PaxBluebird` (nucleo) | • `enLaCaja`: el número como lo deja la PAX (2-2-5-7, con sus ceros).<br>• `conGuiones`: si la caja ya lo tiene así.<br>• `aEscribir`: qué escribir antes de buscar: nada, vaciar y escribir, o escribir.<br>• El texto `SIN_GUIONES` |
| `CajaPax` (lector, nuevo) | Pone el número en la caja «Nombre o C.U.»:<br>• escribe lo que diga `aEscribir`;<br>• revisa que quedó entero; si no, lo escribe otra vez;<br>• revisa que tiene sus guiones; si no, lo escribe ya con guiones;<br>• si no queda, devuelve el motivo y nunca lanza.<br>Lo usan la revisión y «Mandar a la PAX»; cada uno le da buscar después |
| `RecorridoBluebird` (lector) | Le pasa a `RecorridoPax` la clase de cada vista. Escribe el número con `CajaPax` |
| `LectorBanco` (lector) | «Mandar a la PAX» escribe el número con `CajaPax` |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` pasa a v544 |

## Cómo se comprobó

**La grabación** (el archivo de las 14:20, abierto con `herramientas/registro-pax.py` fuera del repo; aquí no va ningún
dato de clientes):
- **La primera vuelta** (de 14:13 a 14:18, lector v543):
  - salieron bien uno que la PAX no encontró y tres de 0 planes, en unos 12 s cada uno;
  - con el primero con planes, escogió el plan y no tocó «Continuar».
- **Los botones:**
  - llevan la bandera «se escribe»: `#btnContinuar`, `#btnCancelar`, `#btnNegative`, `#btnPositive`, `#btnFormalizar`,
    `#btnCalcular`, `#btnSiguienteOpcion` y `#buttonPagar`;
  - su clase es `android.widget.Button`;
  - un toque largo en «Continuar» abrió «Autocompletar»;
  - las cajas de verdad son `android.widget.EditText`: `#tvBusqueda`, `#etMontoAbono`, `#etPagoInicial` y `#etContrasena`.
- **Lo que no cambia en la pantalla:** al escoger un plan, la pantalla no cambia, ni cuando tocas tú. En la mañana tocaste
  «Continuar» de 0.1 a 0.9 s después, 36 veces.
- **«Seguir»:**
  - mandó al mismo cliente, con su número ya en la caja;
  - la caja quedó sin guiones y salió «Debes capturar un CU válido»;
  - con la caja vacía o con otro cliente, la PAX siempre puso los guiones.

**JUnit** (nucleo, 780 pruebas sin fallas; 3 nuevas):
- `RecorridoPaxTest`:
  - las pantallas ahora se arman como en la grabación: los botones de la PAX con clase Button y «editables», y las cajas
    con clase EditText;
  - nueva `losBotonesDeLaPaxSeAnuncianEditables`: con trampas, una caja con el id y el texto de un botón y una vista
    editable sin clase; las dos se rechazan, y las prohibidas siguen prohibidas;
  - nueva `elAvisoDelCUInvalido`: se reconoce, su «ACEPTAR» no se toca y la revisión se detiene con su mensaje;
  - lo de la v543 pasa a v544 en la versión del lector.
- `PaxBluebirdTest`, nueva `laCajaAntesDeBuscar`: el número con guiones, y qué se escribe con la caja vacía, con otro
  cliente, con el mismo con y sin guiones, con espacios y con números que no son de 16.
- **Prueba negativa:** con la regla de la v543 (`v.editable`) fallan 4:
  - `elRecorridoCompleto`, con «expected:<TOCAR> but was:<DETENER>»: la misma parada de la grabación;
  - `losAvisosYLasOtrasSalidas`;
  - `soloSeTocaLoDeLaLista`;
  - `losBotonesDeLaPaxSeAnuncianEditables`.

**Los validadores sueltos:**
- `balance-kotlin.py` sobre los 10 `.kt` que cambiaron;
- `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
  `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
  `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y
  `calientes.py`, en verde (los avisos de `calientes.py` ya estaban y ninguno es de estos archivos);
- `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 7.2 min, sobre lo que va en el commit.
- Pasan las 781 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 778 de antes y 3 nuevas.
- En el APK, `aapt2` confirma `versionName='v544'` sin `application-debuggable`.
- `apksigner` da la misma huella SHA-256 que la v543 (`db692ae7…3b108`).
- Una primera vuelta, también en verde (7.4 min), copió los archivos antes de dos cambios: dos números de
  `PaxBluebirdTest` que salían de la grabación (ahora son inventados) y un comentario de `RevisionCampanas`. Se repitió
  sobre el commit.

**Lo que no se pudo probar aquí:**
- El Bluebird con la PAX de verdad.
- Que la PAX acepte el número ya escrito con guiones: es el último recurso de `CajaPax` y en la grabación nunca hizo falta.
  Si no lo acepta, la revisión se detiene con «La PAX no le puso los guiones al número» y no busca.

Con la v544 en los dos equipos, y mirando el Bluebird:
1. en el Bluebird, deja abierta «Búsqueda de clientes»;
2. en el celular, abre la hoja «Campañas» de una zona con clientes con planes y toca «Revisar los N que faltan»;
3. mira que con el primero con planes pase de «Planes de pago» a la oferta y regrese;
4. toca «Detener» y luego «Seguir»: el mismo cliente se tiene que buscar sin el aviso;
5. si algo no cuadra, dime qué pantalla quedó y qué dijo la hoja, o mándame la grabación.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | La clase de cada vista, `esCaja`, la pantalla y el texto `CU_INVALIDO` y `DESDE_VERSION` a 544 |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | Pantallas armadas con la clase y la bandera de la grabación; 2 pruebas nuevas |
| `native-plugins/nucleo/java/…/PaxBluebird.kt` | `enLaCaja`, `conGuiones`, `aEscribir` y `SIN_GUIONES` |
| `native-plugins/nucleo/test/…/PaxBluebirdTest.kt` | `laCajaAntesDeBuscar` y el texto nuevo |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v544 |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | El comentario de `lectorViejo` (desde qué versión) |
| `native-plugins/lector/java/…/CajaPax.kt` | Nuevo: el número en la caja de la PAX |
| `native-plugins/lector/java/…/RecorridoBluebird.kt` | La clase de cada vista; escribe con `CajaPax` |
| `native-plugins/lector/java/…/LectorBanco.kt` | «Mandar a la PAX» escribe con `CajaPax` |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: necesita el lector v544 |
| `PLAN-GALA.md` | §67: las dos fallas de la primera prueba y su corrección |
| `herramientas/app-del-banco.md` | El archivo de las 14:20, los guiones de la caja, los botones «editables», el aviso de «no puedes recibir abonos», el orden de los planes y la primera vuelta |
| `MAPA-DE-LA-APP.md` | `CajaPax`, lo de la v544 en la revisión y `PaxBluebirdTest` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v544 |
