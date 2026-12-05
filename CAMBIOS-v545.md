# v545 · La revisión de campañas sin esperas entre clientes, y el aviso de abonos se reintenta

Angel (4-dic): «Que sea mucho menos tiempo en la búsqueda entre cliente y cliente y si aparece el anuncio o texto de no se
puede recibir abonos, que reintente unas 4 veces».

## Qué cambia para el gestor

**1. El siguiente cliente sale en cuanto acaba el anterior.**
- **Con la v544:**
  - el celular mandaba un cliente cada 30 s como mínimo, para ir más cerca del paso de una persona;
  - en la grabación de la v543, el Bluebird acabó en unos 13 s a cada cliente de 0 planes, y en 2 s al que no se encontró;
  - el resto del medio minuto se quedaba quieto en «Búsqueda de clientes»: de 16 a 28 s por cliente.
- **Ahora:**
  - el celular manda el siguiente en cuanto el Bluebird contesta el anterior;
  - solo si el Bluebird acaba en menos de 3 s (con un aviso de la PAX), espera a que pasen 3 s desde el pedido anterior.
- **Con 30 clientes de 0 planes**, la vuelta pasa de 15 min como mínimo a unos 7 u 8 (calculado con los tiempos de la
  grabación). Los que tienen planes tardan lo que tarde el Bluebird en llegar a la oferta y regresar; ese camino todavía no
  sale completo en ninguna grabación.
- **Para el banco:** las consultas («Consultando información», «Calculando la oferta») le llegan seguidas, al paso del
  Bluebird. En la especificación que aprobaste (§67) iban una cada 30 s.

**2. El aviso «Por el momento no puedes recibir abonos» se reintenta ahí mismo.**
- **Con la v544:** tocaba «ACEPTAR», lo dejaba como bloqueado y lo volvía a mandar una sola vez, al final de la vuelta.
- **Ahora lo hace como tú:**
  - toca «ACEPTAR», espera 1 s en «Búsqueda de clientes» y vuelve a tocar su resultado (el único con su C.U.);
  - lo repite hasta 4 veces más: 5 intentos en total;
  - si abre, sigue como cualquier cliente hasta la oferta;
  - si en un intento sale «no pertenece a tu portafolio», queda así (toca «Cancelar», como siempre);
  - si los 5 intentos dan el aviso, va a «No se pudo revisar» con «La PAX no deja recibirle abonos por el momento: lo
    intenté 5 veces.»;
  - si ya había salido así en otra vuelta del mismo día, dice «La PAX no deja cobrarle hoy.», como antes.
- **Ya no se deja para el final de la vuelta.** Después de 5 intentos seguidos, otro intento al final pasaría de «unas 4
  veces» y alargaría la vuelta. Si hiciera falta, queda el interruptor (abajo).
- **Si «ACEPTAR» no cierra el aviso,** lo vuelve a tocar a los 6 s, como en los demás pasos.
- **Si su resultado ya no está** al volver a «Búsqueda de clientes», se detiene sin tocar nada y lo dice: «Iba a abrirlo otra
  vez por el aviso «no puedes recibir abonos» y no encontré su resultado (uno solo, con su C.U.) en «Búsqueda de clientes»:
  no toqué nada.».
- La lista de lo que el Bluebird puede tocar no cambia: el «ACEPTAR» del aviso y el resultado con su C.U. ya estaban.

**3. La pantalla del Bluebird no se apaga a media revisión de un cliente.**
- La ventana que la deja prendida se quitaba 60 s después de cada pedido.
- Con 5 intentos y luego sus planes, un cliente se puede acercar al minuto: en tus grabaciones, cada aviso salió de 2.9 a
  5.1 s después del toque.
- Ahora no se quita mientras haya un cliente a medias. Se sigue quitando al terminar la vuelta, al detenerse y 60 s después
  del último pedido.

**4. Hay que instalar la v545 en los dos equipos.**
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v545.
- Los reintentos van en el Bluebird, y el celular ya no deja a los bloqueados para el final: con el Bluebird en la v544 no se
  reintentarían nunca.
- Por eso, si el Bluebird sigue en la v544, en lugar del botón la hoja «Campañas» dice: «Para que el Bluebird las revise
  solo, instálale el APK nuevo (tiene la v544).».

## Interruptores

| Constante | Ahora | Para volver a lo de antes |
|---|---|---|
| `RevisionCampanas.MIN_POR_CLIENTE_MS` | 3 s | `30_000L`: un cliente cada 30 s, como la v544 |
| `RecorridoPax.REINTENTOS_BLOQUEO` | 4 | `0`: bloqueado al primer aviso, como la v544 |
| `RevisionCampanas.BLOQUEADOS_AL_FINAL` | `false` | `true`: los bloqueados, otra vez al final de la vuelta, como la v543 y la v544 |

La v544 completa son los tres juntos. Con `Gala.REVISAR_CAMPANAS` apagado, la hoja sigue sin «Revisar».

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • Paso nuevo `OTRA_VEZ` («abrir otra vez al cliente»): después del «ACEPTAR» del aviso, en «Búsqueda de clientes» espera `PAUSA_OTRA_VEZ_MS` (1 s) con la pantalla quieta y toca su resultado; luego sigue como al abrirlo la primera vez.<br>• `Estado.bloqueos` cuenta los avisos de ese cliente; con `REINTENTOS_BLOQUEO` reintentos hechos, el siguiente aviso es «bloqueado».<br>• `textoBloqueado(veces)`: con una sola vez, el texto de siempre.<br>• `SIN_RESULTADO_OTRA_VEZ`: sin su resultado, o con más de uno, se detiene sin tocar.<br>• `DESDE_VERSION` pasa a 545 |
| `RevisionCampanas` (nucleo) | • `MIN_POR_CLIENTE_MS` pasa de 30 s a 3 s (de un pedido al otro).<br>• `BLOQUEADOS_AL_FINAL` en `false`: `respondido` ya no vuelve a meter al bloqueado en la cola.<br>• «La PAX no deja cobrarle hoy» sigue para el que ya salió bloqueado en otra vuelta del día |
| `RecorridoBluebird` (lector) | `quitarVentana`: si se cumple la hora con un cliente a medias, espera otros 60 s en lugar de quitar la pantalla prendida |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` pasa a v545 |

## Cómo se comprobó

**Las grabaciones** (abiertas fuera del repo con `herramientas/registro-pax.py`; aquí no va ningún dato de clientes):
- **La primera vuelta de la v543** (archivo de las 14:20):
  - el celular mandó un cliente cada 30 s: cinco seguidos, de 14:13:17 a 14:15:18;
  - el Bluebird acabó en 2.1 s al que no se encontró, y en 12.7, 13.4 y 13.9 s a los tres de 0 planes;
  - entre uno y otro se quedó quieto en «Búsqueda de clientes» de 16 a 28 s.
- **El aviso** (el mismo archivo; en la mañana, a mano):
  - salió 29 veces, de 2.9 a 5.1 s después de tocar el resultado (la mitad, en 3.3 s o menos);
  - volviste a tocar el resultado 28 veces, de 0.9 a 3 s después (la mitad, en 1.2 s o menos);
  - ya estaba anotado que con 2 clientes abrió al tercer intento y con otros 2 salió «no pertenece» al cuarto o quinto.

**JUnit** (nucleo, 781 pruebas sin fallas; 1 nueva):
- `RecorridoPaxTest`:
  - nueva `elAvisoDeAbonosSeReintenta`:
    - abre al tercer intento y sigue como siempre (de «Pago sugerido» toca «Pago requerido»);
    - nunca abre: 4 reintentos y, al quinto aviso, bloqueado con «… lo intenté 5 veces.»;
    - al cuarto intento sale «no pertenece a tu portafolio»: queda así;
    - entre el «ACEPTAR» y el nuevo toque pasa al menos 1 s;
    - si «ACEPTAR» no cierra el aviso, lo vuelve a tocar, pero no antes de 6 s;
    - sin su resultado en la lista, se detiene sin tocar nada;
  - `losAvisosYLasOtrasSalidas`: después del aviso ya no termina, toca su resultado otra vez;
  - `elPedidoYLaRespuesta`: el lector v544 ya no sirve para la revisión y el v545 sí;
  - `ningunTextoVacio`: los textos nuevos.
- `RevisionCampanasTest.laVuelta`:
  - el bloqueado (con el texto de 5 intentos) no vuelve a la cola: la vuelta de 3 sigue siendo de 3;
  - después de un cliente de 12 s, el siguiente sale ya;
  - si el Bluebird contesta en 1 s, el siguiente espera a los 3 s del pedido anterior;
  - `BLOQUEADOS_AL_FINAL` apagado.
- **Prueba negativa**, cada cambio por separado:
  - sin reintentos (`e.bloqueos < 0`, la v544): fallan 2, `losAvisosYLasOtrasSalidas` y `elAvisoDeAbonosSeReintenta`, con
    «expected:<OTRA_VEZ> but was:<REGRESO>»;
  - con el piso de 30 s: falla `laVuelta`;
  - con `BLOQUEADOS_AL_FINAL = true`: falla `laVuelta`.

**Los validadores sueltos:**
- `balance-kotlin.py` sobre los 7 `.kt` que cambiaron;
- `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
  `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
  `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y
  `calientes.py`, en verde (los avisos de `calientes.py` ya estaban y ninguno es de estos archivos);
- `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 7.3 min.
- Pasan las 782 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 781 de antes y 1 nueva.
- En el APK, `aapt2` confirma `versionName='v545'` sin `application-debuggable`.
- `apksigner` da la misma huella SHA-256 que la v544 (`db692ae7…3b108`).
- Los 767 archivos de código que compiló son los mismos que van en el commit.

**Lo que no se pudo probar aquí:**
- El Bluebird con la PAX de verdad: que el aviso se cierre con «ACEPTAR» y que el resultado se pueda tocar otra vez 1 s
  después, como lo hacías tú.
- Que la pantalla siga prendida con un cliente largo: es Android y no tiene prueba aquí.
- Cuánto tarda de verdad una zona: depende de cuántos tengan planes y de la red.

Con la v545 en los dos equipos, y mirando el Bluebird:
1. en el Bluebird, deja abierta «Búsqueda de clientes»;
2. en el celular, abre la hoja «Campañas» de una zona y toca «Revisar los N que faltan»;
3. mira que el siguiente cliente se busque en cuanto el anterior regresa a «Búsqueda de clientes»;
4. con un cliente que dé el aviso de abonos: «ACEPTAR», un segundo y otra vez su resultado, hasta 5 intentos;
5. si algo no cuadra, dime qué pantalla quedó y qué dijo la hoja, o mándame la grabación.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | El paso `OTRA_VEZ`, `REINTENTOS_BLOQUEO`, `PAUSA_OTRA_VEZ_MS`, `Estado.bloqueos`, `textoBloqueado`, `SIN_RESULTADO_OTRA_VEZ` y `DESDE_VERSION` a 545 |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | `elAvisoDeAbonosSeReintenta` (nueva); el aviso en `losAvisosYLasOtrasSalidas`; v545 en la versión del lector; los textos nuevos |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | `MIN_POR_CLIENTE_MS` a 3 s y `BLOQUEADOS_AL_FINAL` |
| `native-plugins/nucleo/test/…/RevisionCampanasTest.kt` | `laVuelta`: el ritmo nuevo y el bloqueado que no vuelve a la cola |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v545 |
| `native-plugins/lector/java/…/RecorridoBluebird.kt` | La pantalla prendida no se quita con un cliente a medias |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: necesita el lector v545 |
| `PLAN-GALA.md` | §67: lo de la v545 |
| `herramientas/app-del-banco.md` | Los tiempos del aviso y de la primera vuelta; el reintento de la v545 |
| `MAPA-DE-LA-APP.md` | Lo de la v545 en el lector y en la revisión |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v545 |
