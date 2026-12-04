# v543 · El Bluebird revisa las campañas solo

Angel (4-dic) aprobó PLAN-GALA §67 en dos pasos («Hazlo automático», «Si al terminar haz merge»). Con la v542 (paso 1,
la lista de campañas de la zona) preguntó: «¿No hace los toques automáticamente?». Este es el **paso 2**: en la hoja
«Campañas» tocas «Revisar» y el Bluebird abre en la PAX, uno por uno, a los clientes de la zona que faltan. Llega hasta
la oferta, la lee y regresa a «Búsqueda de clientes». La lista se llena sola.

## Qué cambia para el gestor

**Antes de empezar:** en el Bluebird deja abierta «Búsqueda de clientes» en la PAX.

**En la hoja «Campañas · Centro»**, debajo del resumen:
- **«Revisar los 18 que faltan»**: los de la zona sin revisar hoy, en el orden de la lista (vencidos primero).
  - Entran también los de tu ruta de hoy.
  - Los que la PAX no dejó abrir en otra vuelta de hoy van al final.
- **Mientras revisa:**
  - Dice «Revisando 7 de 18 · <nombre>», con **«Detener»**.
  - Cada cliente se acomoda en su grupo conforme llega.
  - Puedes usar el celular mientras tanto.
- **Si se detiene,** dice por qué y en qué paso. Por ejemplo: «La revisión se detuvo. La PAX pidió la contraseña.
  Escríbela, deja abierta «Búsqueda de clientes» y toca «Seguir»». **«Seguir»** continúa con los que faltan.
- **En la hoja de otra zona,** mientras revisa: «El Bluebird está revisando otra zona (7 de 18).», con «Detener».
- **Si el Bluebird tiene un APK de antes,** en lugar del botón dice: «Para que el Bluebird las revise solo, instálale el
  APK nuevo (tiene la v542)».
- **Los gestores sin Bluebird** ven la hoja como en la v542, sin botón ni aviso.

**El ritmo:**
- Un cliente cada 30 s como mínimo, aunque el Bluebird acabe antes; unos 15 min por zona de 30.
- Si el Bluebird no contesta en 2 min: «El Bluebird no contestó en 2 min con <nombre> (lo último que supe de él: 9:12)».

**El grupo nuevo «NO SE PUDO REVISAR»**, con lo que pasó en cada uno:
- «Ya tiene un plan de pago»;
- «La PAX dice que no pertenece a tu portafolio»;
- «La PAX no lo encontró por su número» (o su C.U. no salió en los resultados);
- «La PAX no deja recibirle abonos por el momento»:
  - se intenta otra vez al final de la vuelta;
  - si sigue así: «La PAX no deja cobrarle hoy»;
- «Sin número de cliente» o «Su número de cliente no tiene 16 dígitos» (esos no entran a la vuelta);
- cuando la revisión se detuvo en él, el motivo con su paso;
- cuando no se pudo guardar en el cliente lo que leyó el Bluebird, el motivo.

Los de «Ya tiene un plan», «no pertenece a tu portafolio» y «no lo encontró» cuentan como revisados hoy. Los demás
vuelven a entrar en la siguiente vuelta.

**«Campaña especial»:** el Bluebird toca «Ir a pago sugerido», como haces tú, y sigue hasta la oferta. En el renglón
del cliente dice «Revisa a mano su «Campaña especial»».

**Lo que toca el Bluebird, y solo eso:**
- el resultado de la búsqueda cuyo C.U. es el de ese cliente (si salen dos o ninguno, no toca nada);
- «Pago requerido · Cobra $…» y «Ir a Pago de otra cantidad»;
- «Planes de pago · N disponibles»;
- el plan «Regularizacion …» (si no hay, el primero) y «Continuar»;
- «Continuar» en la explicación del atraso;
- «ACEPTAR» o «Cancelar» de los avisos e «Ir a pago sugerido»;
- el «atrás» de Android para regresar.

**Nunca toca** «Cobrar», «Formalizar plan», «Calcular otra oferta», «Conocer el descuento», «Reintentar», «Pago para
liquidar», el tablero, la misión ni el menú. Tampoco escribe la contraseña ni ninguna cantidad. Si algo no está en su
lista, no lo toca aunque el recorrido lo pida: se detiene y lo dice.

**Mientras revisa:**
- En la ficha, «Mandar a la PAX» y «Leer de la PAX» dicen «El Bluebird está revisando campañas (7 de 18): detén la
  revisión en la hoja «Campañas»». Si no, la lectura de otro cliente se llevaría lo que lee el Bluebird.
- Un «Mandar a la PAX» o un «Pegar en la PAX» que llegue al Bluebird de otro teléfono recibe la misma respuesta.
- La pantalla del Bluebird se queda prendida.

**Lo que se guarda:** lo mismo que con «Mandar a la PAX». El celular guarda en el cliente lo que leyó el Bluebird: la
campaña, las cifras de hoy y la oferta en la hoja Mensaje. El Bluebird nunca escribe en el cliente.

**Hay que actualizar los dos equipos.** `BUILD_LECTOR` pasa a v543. Al prender el lector, Android enseña la descripción
nueva: «… Cuando tocas «Revisar» en la hoja «Campañas» de tu celular, abre uno por uno a esos clientes en la app del
banco hasta la oferta y regresa; nunca cobra, formaliza ni escribe cantidades. No lee los chats. Préndelo solo en el
Bluebird.» La especificación decía «Revisar campañas», pero el botón dice «Revisar los N que faltan».

**Lo que aceptaste al aprobarla:**
- Cada cliente abierto es una consulta a los servidores del banco, que el banco puede ver.
- La PAX es la herramienta de tu empleador: si sus reglas no permiten automatizarla, eso lo decides tú.
- Si el banco actualiza su app, la revisión se detiene hasta ajustarla con una grabación nueva.

## Interruptor

| Interruptor | Qué apaga |
|---|---|
| `Gala.REVISAR_CAMPANAS` | La hoja «Campañas» queda como en la v542, sin «Revisar». El Bluebird contesta «La revisión está apagada en este APK» y no toca nada |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | El recorrido en la PAX, sin Android:<br>• qué pantalla es, por el id y el texto de cada vista;<br>• el C.U. de los resultados: sin ceros de relleno, 2-2-5-7;<br>• qué se puede tocar (`permitido`): exige la pantalla, el id y el texto;<br>• qué plan escoge;<br>• cada paso, con sus esperas: 15 s por pantalla, un reintento a los 6 s, hasta 45 s en «Consultando información»;<br>• el regreso hasta «Búsqueda de clientes», con 8 «atrás» como máximo;<br>• cuándo se detiene;<br>• el pedido y la respuesta en `lecturaPax`, y los textos |
| `RevisionCampanas` (nucleo) | La vuelta en el celular, sin Android:<br>• quiénes entran;<br>• cuándo se manda el siguiente;<br>• qué queda de cada respuesta ese día;<br>• si llegó al celular lo leído (`llego`);<br>• lo leído sin el nombre de cada plan (`deSuCU`: de quién es lo dice su C.U.);<br>• los textos del renglón y de la ficha |
| `CampanasZona` (nucleo) | El grupo «No se pudo revisar» y el orden de la vuelta (`porRevisar`: los que la PAX no dejaba abrir, al final). La línea de «Campaña especial» y la ayuda de antes de empezar |
| `RecorridoBluebird` (lector) | En el Bluebird, cada 300 ms:<br>• aplana la ventana activa;<br>• le pregunta a `RecorridoPax` qué sigue y lo hace: escribir el número y buscar, tocar, el «atrás» o contestar;<br>• antes de tocar, vuelve a preguntar si está permitido;<br>• lee cada pantalla con cifras antes de tocar la siguiente.<br>Deja la pantalla prendida con una ventana de accesibilidad de 1 px (`FLAG_KEEP_SCREEN_ON`) hasta 60 s después del último pedido |
| `LectorBanco` (lector) | • Escucha `revisar` siempre: con el interruptor apagado, contesta que está apagada.<br>• Pide el id de cada vista aunque la grabadora esté apagada.<br>• `leer()` se parte en `leerDe()`; `leerAhora()` sube lo que se ve aunque sea igual que lo último.<br>• Mientras revisa, «Mandar a la PAX» y «Pegar en la PAX» contestan «ocupado» |
| `LecturaPaxNube` (lector) | `pedirRevision`: la sesión y el pedido en una sola escritura. También `respuestaRevision`, `quitarRevision` y `responderRevision` |
| `RevisionCampanasCelular` (lector) | La vuelta en el celular:<br>• manda un cliente a la vez, con la reconexión de la v534;<br>• con la respuesta, guarda lo leído en el cliente (`juntarEnFondo` → `GuardarLectura`) y anota lo del día;<br>• manda el siguiente;<br>• al terminar, al detenerse o sin respuesta, quita el pedido.<br>Las esperas cuentan con el reloj que se para cuando el celular duerme |
| `GalaEstado` (gala) | `revisionHoy` y `anotarRevision`: lo de cada cliente, solo ese día |
| `CampanasGala` (cartera) | El renglón de la revisión: el texto y la pastilla de 48 dp |
| `FichaPaxGala` · `FichaLecturaGala` (nativesheet) | No empiezan otra lectura mientras revisa |

## Cómo se comprobó

- **JUnit** (nucleo, 777 pruebas sin fallas; 21 nuevas):
  - `RecorridoPaxTest` (nueva), 12 pruebas. Cada pantalla está armada con los ids y textos de la grabación del 4-dic,
    escritos a mano y sin datos de clientes:
    - cada pantalla se reconoce;
    - el C.U. de los resultados: con ceros, otro folio, otra sucursal y dos resultados;
    - `permitido`, con pruebas negativas: «Cobrar» en cada pantalla aunque el id sea `#btnContinuar`, «Formalizar
      plan», «Calcular otra oferta», «Conocer el descuento» y «Reintentar»;
    - qué plan escoge;
    - el recorrido completo;
    - 0 planes es «sin campaña»;
    - los avisos y las otras salidas, y no encontrado sin tocar nada;
    - se detiene sin tocar nada más;
    - el regreso para en «Búsqueda de clientes» y no da vueltas;
    - el pedido y la respuesta;
    - ningún texto vacío.
  - `RevisionCampanasTest` (nueva), 8 pruebas: lo que queda del día, el resultado de cada respuesta, lo que llegó y de
    quién es, la línea de «No se pudo revisar», el número de cliente, la vuelta (orden, ritmo, reintento de los
    «bloqueado»), cuándo se detiene y los textos.
  - `CampanasZonaTest`, 1 prueba nueva (`conLaRevision`): los grupos con «No se pudo revisar», a quiénes manda la vuelta
    y en qué orden, el resumen y la línea de «Campaña especial».
- **Los validadores sueltos:**
  - `balance-kotlin.py` sobre los 16 `.kt` que cambiaron;
  - `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
    `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
    `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py` y `conexiones-mensaje.py`,
    todos en verde (los avisos de `raiz-de-hoja.py` y `calientes.py` ya estaban);
  - el layout y las cadenas, parseados como XML; `node --check` de `www/ia-mensajes.js` y `www/sw.js`.
- **`herramientas/compilar-local.py`:** todo en verde en 6.7 min, sobre lo que va en el commit.
  - Pasan las 778 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 757 de antes y 21 nuevas.
  - Kotlin no dio avisos.
  - En el APK, `aapt2` confirma `versionName='v543'` sin `application-debuggable`, y trae `crcRevision`,
    `crcRevisionTexto` y `crcRevisionBoton`.
  - `apksigner` da la misma huella SHA-256 que la v542 (`db692ae7…3b108`).
  - Una primera vuelta, también en verde, salió con `versionName='v542'`: copió los archivos antes de que subiera `CACHE`
    en `www/sw.js`. Se repitió sobre el commit.

**Lo que no se pudo probar aquí:** el Bluebird con la PAX de verdad. Con la v543 en los dos equipos, y mirando el
Bluebird:
1. en el Bluebird, deja abierta «Búsqueda de clientes»;
2. en el celular, abre la hoja «Campañas» de una zona chica y toca «Revisar los N que faltan»;
3. mira el primer cliente completo: busca, abre, llega a la oferta y regresa;
4. compara la lista con lo que ves en la PAX;
5. si algo no cuadra, toca «Detener» y dime qué pantalla quedó y qué dijo la hoja.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | Nuevo: el recorrido en la PAX |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | Nuevo: 12 pruebas |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | Nuevo: la vuelta en el celular |
| `native-plugins/nucleo/test/…/RevisionCampanasTest.kt` | Nuevo: 8 pruebas |
| `native-plugins/nucleo/java/…/CampanasZona.kt` | «No se pudo revisar», `porRevisar`, la línea de «Campaña especial» y la ayuda nueva |
| `native-plugins/nucleo/test/…/CampanasZonaTest.kt` | `conLaRevision` |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v543 |
| `native-plugins/lector/java/…/RecorridoBluebird.kt` | Nuevo: el recorrido en el Bluebird |
| `native-plugins/lector/java/…/RevisionCampanasCelular.kt` | Nuevo: la vuelta en el celular |
| `native-plugins/lector/java/…/LectorBanco.kt` | Atiende `revisar`, pide los ids de las vistas, «ocupado» y `leerAhora` |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | `revisar` y `revisado` |
| `native-plugins/lector/res/values/strings_lector.xml` | La descripción de Accesibilidad |
| `native-plugins/gala/java/…/Gala.kt` | `REVISAR_CAMPANAS` |
| `native-plugins/gala/java/…/GalaEstado.kt` | `revisionHoy` y `anotarRevision` |
| `native-plugins/cartera/java/…/CampanasGala.kt` | El renglón de la revisión |
| `native-plugins/cartera/res/layout/cr_campanas_gala.xml` | `crcRevision`, `crcRevisionTexto` y `crcRevisionBoton` |
| `native-plugins/nativesheet/java/…/FichaPaxGala.kt` · `FichaLecturaGala.kt` | No empiezan otra lectura mientras revisa |
| `PLAN-GALA.md` | §67: el paso 2 entregado y lo que se agregó al hacerlo |
| `herramientas/app-del-banco.md` | Lo que reconoce la revisión y qué pasa si la app del banco cambia |
| `MAPA-DE-LA-APP.md` | El nodo `lecturaPax`, la hoja, el lector, las piezas nuevas, sus pruebas y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v543 |
