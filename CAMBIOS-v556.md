# v556 · La revisión ya no se detiene en los avisos de la PAX

Angel (17-dic), con la grabación del Bluebird del 4 al 17-dic: «La aplicación se sigue deteniendo al comprobar campañas
porque sigue sin detectar diferentes ventanas».

## Qué pasó

La grabación va del 4 al 17-dic. El lector es la v553 desde el 9-dic, y la app del banco, la 5090 (la 5091 desde el 12).
- La revisión se detuvo 11 veces en «una pantalla que no conozco»: 6 el 9-dic y 5 el 13-dic.
- Las 11 fueron la misma ventana: el aviso «Atención» de la PAX, con «Cancelar» y «Reintentar». Es el mismo de «no
  pertenece a tu portafolio» y de «no tiene planes de pago disponibles», pero con mensajes que la revisión no conocía:
  - «Lo sentimos! El cliente tiene saldos inconsistentes, favor de levantar una aclaración»;
  - «Durante el día se recibieron abonos del cliente. Por tal motivo no se puede ofrecer una alternativa de pago hoy,
    pero si se pueden seguir recibiendo pagos.»;
  - «Lo sentimos! El cliente tiene diferentes día de pago en sus pedidos.»;
  - «Lo sentimos! El cliente esta anclado con plan activo.»;
  - «Lo sentimos! No es posible generar plan de pago, ya que el cliente ya tuvo una reestructura.»
- Las 11 salieron después de tocar «Planes de pago 0 disponibles», como 1 s después de «Consultando información».
- Tú lo cerrabas con «Cancelar», le dabas «atrás» y tocabas «Seguir». Con «Seguir» la revisión volvía al mismo cliente y
  se detenía otra vez (así pasó dos veces el 9-dic).
- La v552 y la v553 reconocían ese aviso por su mensaje: solo «no pertenece» y «no tiene planes». Cada mensaje nuevo la
  volvía a detener.

## Qué cambia para el gestor

**1. Ese aviso se reconoce por su forma, diga lo que diga.**
- Es el aviso con «Cancelar» y «Reintentar». El Bluebird toca «Cancelar» (nunca «Reintentar») y regresa a «Búsqueda de
  clientes», como lo hacías tú.
- La revisión sigue con el siguiente cliente: ya no se detiene ahí.
- Vale también para los mensajes que todavía no han salido.

**2. Cómo queda el cliente.**
- Si salió después de «Planes de pago 0 disponibles» (las 11 veces de la grabación): «sin campaña», como con el aviso
  «no tiene planes». El 0 ya se había leído antes de tocar el renglón.
- Si salió con 1 o más planes, o en otro paso: va a «No se pudo revisar» con lo que dijo la PAX. Por ejemplo: «La PAX no
  me dejó abrir los planes: dijo «Durante el día se recibieron abonos del cliente…»». Cuenta como revisado ese día:
  «Revisar los que faltan» no lo vuelve a mandar.

**3. Lo demás, igual.**
- «no pertenece a tu portafolio» sigue borrando al cliente de tu cartera.
- «no tiene planes de pago disponibles» sigue siendo «sin campaña».
- Un diálogo con otros botones no es este: «¿Cambiar lugar de visita?» trae «Cancelar» y «Confirmar». Si alguno así sale
  en la revisión, se sigue deteniendo sin tocar nada.
- Con «sin campaña» la hoja dice «El banco no tiene planes para él», como siempre. Lo que dijo la PAX (por ejemplo,
  «saldos inconsistentes, favor de levantar una aclaración») va en la respuesta del Bluebird, pero la hoja no lo enseña.

**4. APK nuevo en los dos equipos.**
- Lo cambiado es del lector del Bluebird (v556). El celular no cambia, pero es el mismo APK.
- Con un Bluebird en la v553, la hoja dice «Para que el Bluebird las revise solo, instálale el APK nuevo (tiene la v553)»
  en lugar de «Revisar».

## Interruptor

| Interruptor | Equipo | En `false` |
|---|---|---|
| `RecorridoPax.RECONOCER_AVISOS_PAX` (`true`) | Bluebird | Un aviso con otro mensaje es una pantalla que no conoce y ahí se detiene, como en la v553 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • `Pantalla.AVISO_PAX` («un aviso de la PAX»): `#tvMsg` con texto, `#btnNegative` «Cancelar» y `#btnPositive` «Reintentar». `pantalla` lo busca después de «no pertenece» y de «no tiene planes», que siguen primero.<br>• `nombre`: «el aviso «…»», con lo que dice, para los mensajes de la hoja.<br>• `permitido`: su «Cancelar». «Reintentar» sigue en `PROHIBIDAS`.<br>• `aceptables`: en cualquier paso hacia adelante, como «no pertenece»; `elegir`, también.<br>• `actuar`: «Cancelar» y de regreso, sin leerlo. Tras tocar el 0 (`Estado.ceroPlanes`, en el paso de los planes), `Fin.SIN_PLANES` con `sinPlanesDijo`; si no, `Fin.SIN_OFERTA` con `noMeDejo` (el paso y lo que dijo).<br>• `regreso`: si no se cerró, o si sale de regreso, «Cancelar» (otra vez, no antes de 6 s).<br>• `avisoPax`: lo que dice `#tvMsg`, en un renglón, sin el punto final y con tope de 160 (`citar`, lo mismo que `aviso`).<br>• `DESDE_VERSION` a 556 |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` a v556 |
| `RevisionCampanas` (nucleo) | Sin cambios de código: `sin_planes` y `sin_oferta` ya los conocía. Solo el comentario de `CUENTAN` |

## Cómo se comprobó

**La grabación del 4 al 17-dic** (abierta con `herramientas/registro-pax.py`; no va al repo, y lo aprendido quedó en
`herramientas/app-del-banco.md`):
- Las 11 paradas en «una pantalla que no conozco» (6 el 9-dic y 5 el 13-dic) fueron el diálogo «Atención» con «Cancelar»
  y «Reintentar», tras tocar «Planes de pago 0 disponibles».
- Ese diálogo solo salió con tres clases de mensaje: «no pertenece», «no tiene planes» y los cinco de arriba.
- Ningún otro diálogo de la grabación trae «Cancelar» y «Reintentar». La lista de los demás está en `app-del-banco.md`
  («¿Cambiar lugar de visita?», «Ruta descargada», «No tienes conexión a internet»…). La regla nueva no toma ninguno.
- Después de «Cancelar», la PAX volvió a «Pago de otra cantidad» o abrió la lista vacía. El regreso ya conocía las dos.

**JUnit:** 811 pruebas en 64 clases, sin fallas, con Gradle (`testReleaseUnitTest`) dentro de `compilar-local.py`
(`RecorridoPaxTest`: 22; `RevisionCampanasTest`: 9). Los ids y textos van escritos a mano, sin datos de clientes. Hay
una prueba nueva:
- `RecorridoPaxTest.losAvisosDeLaPaxNoLaDetienen`:
  - cada uno de los cinco mensajes, tras tocar el 0 y «Consultando información»: «Cancelar», sin leer; de regreso por
    la lista vacía, «Pago de otra cantidad», Pago requerido y Pago sugerido; termina `sin_planes` con «El banco no tiene
    planes para él: la PAX dijo «…».»;
  - al cerrarlo, directo a «Pago de otra cantidad»: igual, con el mensaje tal cual;
  - si no se cerró: «Cancelar» otra vez, no antes de 6 s; «Reintentar», nunca;
  - con 2 planes («Durante el día se recibieron abonos…», como el 7-dic): `sin_oferta` con «La PAX no me dejó abrir los
    planes: dijo «…».»;
  - al abrir al cliente, al elegir el plan y al calcular la oferta: `sin_oferta` con ese paso. También si, tras tocar el
    0, salió la lista con planes y después el aviso;
  - de regreso después de leer la oferta: «Cancelar» y sigue regresando; termina `oferta`;
  - «¿Cambiar lugar de visita?» después del 0: se detiene sin tocar nada, como siempre;
  - para empezar, en uno de esos avisos: no empieza y dice cuál.
- `RecorridoPaxTest`, además:
  - `cadaPantallaSeReconoce`: los cinco y uno inventado son el aviso; «no pertenece» y «no tiene planes» siguen siendo
    los suyos; sin «Reintentar», sin «Cancelar» o sin mensaje no lo son;
  - `soloSeTocaLoDeLaLista`: en cada aviso, solo su «Cancelar»; en «¿Cambiar lugar de visita?», nada;
  - `elPedidoYLaRespuesta`: la revisión con el lector v556, pero no con v553; ida y vuelta de las dos respuestas;
  - `ningunTextoVacio`: los textos nuevos, también con un aviso sin mensaje.
- `RevisionCampanasTest`: el `sin_oferta` de un aviso cuenta como revisado, no borra al cliente y la vuelta sigue con el
  siguiente; el `sin_planes` con lo que dijo no la detiene; la línea de «No se pudo revisar» dice lo que dijo la PAX.

**Prueba negativa:** 19 cambios, cada uno por separado, sobre la copia de `compilar-local.py`. Los 19 hacen fallar las
pruebas, como deben; con todo restaurado, pasan.

| Cambio deshecho | Lo atrapa |
|---|---|
| `RECONOCER_AVISOS_PAX` en `false` | `cadaPantallaSeReconoce`, `losAvisosDeLaPaxNoLaDetienen`, `soloSeTocaLoDeLaLista` |
| `pantalla` sin pedir «Reintentar» | las mismas tres |
| `pantalla` sin pedir «Cancelar» | `cadaPantallaSeReconoce` |
| `pantalla` sin pedir el mensaje | `cadaPantallaSeReconoce` |
| `permitido`: en el aviso no se toca nada | `losAvisosDeLaPaxNoLaDetienen`, `soloSeTocaLoDeLaLista` |
| `aceptables` sin el aviso | `losAvisosDeLaPaxNoLaDetienen` |
| `actuar`: siempre `sin_oferta` | `losAvisosDeLaPaxNoLaDetienen` |
| `actuar`: `sin_planes` con solo haber tocado el 0 | `losAvisosDeLaPaxNoLaDetienen` |
| `actuar`: `sin_planes` en el paso de los planes sin el 0 | `losAvisosDeLaPaxNoLaDetienen` |
| `actuar`: lee la pantalla del aviso | `losAvisosDeLaPaxNoLaDetienen` |
| `actuar`: toca «Reintentar» | `losAvisosDeLaPaxNoLaDetienen` |
| `elegir` sin el aviso | `losAvisosDeLaPaxNoLaDetienen` |
| `regreso` sin el aviso | `losAvisosDeLaPaxNoLaDetienen` |
| `nombre` sin lo que dice | `cadaPantallaSeReconoce`, `losAvisosDeLaPaxNoLaDetienen` |
| `avisoPax` lee el título | `cadaPantallaSeReconoce`, `losAvisosDeLaPaxNoLaDetienen` |
| `sinPlanesDijo` sin lo que dijo | `losAvisosDeLaPaxNoLaDetienen`, `ningunTextoVacio` |
| `noMeDejo` sin el paso | `losAvisosDeLaPaxNoLaDetienen`, `RevisionCampanasTest.laLineaDeNoSePudo` |
| `DESDE_VERSION` en 553 | `elPedidoYLaRespuesta` |
| `BUILD_LECTOR` en v553 | `elPedidoYLaRespuesta` |

Quitar el aviso de `permitido` ni siquiera compila: ese `when` pide todas las pantallas.

**`herramientas/compilar-local.py`: todo en verde, en 7.1 min; con los archivos finales, otra vez, en 5.6 min.**
- Los 90 pasos del workflow, hasta el APK firmado.
- «Verificar integridad del APK» pasó.
- Maven Central contestó «429 Too Many Requests» en la primera corrida. Las siguientes usaron un espejo de Maven Central
  puesto solo en este contenedor (`~/.gradle/init.d`): el repo no cambia y el CI de GitHub no lo usa.
- La segunda corrida ya trae el último caso de la prueba nueva (la lista con planes tras tocar el 0) y pasan las 811
  pruebas.

**Los demás validadores:**
- En verde, los 18 de Python sobre los archivos finales: `balance-kotlin.py` (210 archivos), `ciclo-de-vida.py`,
  `cierre-diferido.py`, `claves-prefs.py`, `include-pisa-id.py`, `marco-que-crece.py`, `miembros-fuera.py`,
  `override-en-clase.py`, `raiz-de-hoja.py`, `referencias-xml.py`, `vistas-de-textura.py`, `silencios.py`, `hilos.py`,
  `referencias-kotlin.py`, `sol-gala.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y `calientes.py` (los 9 avisos
  de siempre, ninguno en lo tocado).
- Los 274 XML de `res/` se parsean.
- Pasa `node --check` de `www/ia-mensajes.js` (como `.mjs`) y `www/sw.js`.

**Lo que no se pudo probar aquí:** la revisión en los equipos, con la PAX de verdad. Con la v556 en los dos, en la hoja
«Campañas» de una zona:
1. toca «Revisar»;
2. con un cliente de «Planes de pago 0 disponibles» que tenga uno de esos avisos (por ejemplo, «saldos inconsistentes»),
   mira qué hace el Bluebird: toca «Cancelar», regresa a «Búsqueda de clientes» y sigue con el siguiente. En la hoja ese
   cliente queda en «SIN CAMPAÑA»;
3. si se vuelve a detener, la hoja dice en qué pantalla y en qué paso. Manda la grabación del Bluebird (Ajustes → «Lo
   que grabó el Bluebird» → «Compartir»).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | `DESDE_VERSION` a 556; `RECONOCER_AVISOS_PAX` y `Pantalla.AVISO_PAX`; `pantalla`, `nombre`, `permitido`, `aceptables`, `actuar`, `elegir` y `regreso`; `avisoPax`, `sinPlanesDijo`, `noMeDejo` y `AVISO_SIN_TEXTO` |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v556 |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | El comentario de `CUENTAN` |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | `avisoPax` y los cinco mensajes; `losAvisosDeLaPaxNoLaDetienen` (nueva); `cadaPantallaSeReconoce`, `soloSeTocaLoDeLaLista`, `elPedidoYLaRespuesta` y `ningunTextoVacio` |
| `native-plugins/nucleo/test/…/RevisionCampanasTest.kt` | «sin oferta» y «sin campaña» de un aviso de la PAX, y su línea en «No se pudo revisar» |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: el lector v556 |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v556 |
| `PLAN-GALA.md` | §67: la v556, el paso 5 del recorrido y lo único que toca |
| `MAPA-DE-LA-APP.md` | Las filas de `lector/` y de la revisión de campañas |
| `herramientas/app-del-banco.md` | Los otros avisos del diálogo de «no pertenece», cuándo salieron, qué hace la v556 y los demás diálogos de la app |
| `CAMBIOS-v556.md` | Este archivo |
