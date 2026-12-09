# v553 · La revisión ya no se traba en «Planes de pago» vacía

Angel (9-dic), con la grabación del Bluebird del 8-dic: «No funciona, se traba».

## Qué pasó

La grabación es del 8-dic a las 22:51, con el lector v552 y la app del banco 5090.
- La revisión abrió a un cliente con «Planes de pago 0 disponibles» y tocó ese renglón, como pediste en la v552.
- La PAX mostró «Consultando información» y luego abrió **«Planes de pago» con la lista vacía**: sin ningún plan, con
  «Continuar» apagado y sin ningún aviso. Se quedó así 20 s.
- La revisión no conocía esa pantalla y se detuvo sin tocar nada. Por el código, la hoja dijo «La PAX quedó en «Planes de
  pago» en el paso «abrir los planes».».
- Después tocaste el 0 a mano y salió «no pertenece a tu portafolio».
- Con «Seguir», el mismo cliente:
  - salió «no pertenece» y la revisión tocó «Cancelar»;
  - la PAX volvió a abrir la misma lista vacía;
  - la revisión se detuvo de regreso («… en el paso «regresar a Búsqueda de clientes».»);
  - y como se detuvo, el celular no borró al cliente.

En toda la grabación (del 4 al 8-dic) el 0 se tocó 15 veces: 13 a mano y 2 la revisión.
- 14 veces salió uno de los dos avisos («no pertenece» o «no tiene planes»), como 1.5 s después del toque.
- 1 vez, la lista vacía sin aviso.
- Al cerrar el aviso con «Cancelar», 6 de las 14 veces salió también la lista vacía. No se va sola: tú le dabas «atrás».

## Qué cambia para el gestor

**1. Después de tocar el 0, la lista vacía es «sin campaña».**
- Si la PAX abre «Planes de pago» sin ningún plan y se queda así 1.5 s, el Bluebird le da «atrás» y sigue el regreso.
- El cliente queda «sin campaña» («El banco no tiene planes para él.») y el celular manda al siguiente.
- No toca nada en esa pantalla.
- No la vuelve a leer: la pantalla de «Planes de pago 0 disponibles» ya se leyó antes de tocar el renglón.
- Si en esos 1.5 s llega la lista con planes o uno de los avisos, mandan ellos, como en la v552.

**2. De regreso, también le da «atrás» a la lista vacía.**
- Pasa al cerrar con «Cancelar» cualquiera de los dos avisos.
- Con «no pertenece», ahora sí termina «no pertenece» y el celular lo borra de tu cartera, como quedó en la v552.
- Con «no tiene planes», queda «sin campaña».

**3. Con 1 o más planes y la lista vacía, se sigue deteniendo.**
- La PAX dijo que tenía planes y no hay ninguno: eso se revisa a mano.
- Ahora la hoja lo dice con su nombre: «La PAX quedó en «Planes de pago sin ningún plan» en el paso «abrir los planes».».

**4. APK nuevo en los dos equipos.**
- Lo cambiado es del lector del Bluebird (v553). El celular no cambia, pero es el mismo APK.
- Con un Bluebird en la v552, la hoja dice «Para que el Bluebird las revise solo, instálale el APK nuevo (tiene la
  v552)» en lugar de «Revisar».

## Interruptor

| Interruptor | Equipo | En `false` |
|---|---|---|
| `RecorridoPax.RECONOCER_PLANES_VACIA` (`true`) | Bluebird | La lista vacía es una pantalla que no conoce y ahí se detiene, como en la v552 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • `Pantalla.PLANES_VACIA` («Planes de pago sin ningún plan»): título «Planes de pago» con `#rvOpcionesPlanes` y sin ningún `#clOpcionPlan`. `pantalla` la busca después de la lista, el atraso y la oferta.<br>• `permitido`: en ella no se toca nada, ni «Continuar» aunque viniera prendido.<br>• `aceptables`: después de tocar los planes, también ella.<br>• `actuar`: tras tocar el 0 (`Estado.ceroPlanes`) espera `ESTABLE_MS` desde que llegó y regresa con `Fin.SIN_PLANES` y «atrás», sin leerla. Con planes, como cualquier pantalla que no es la que sigue: se detiene a los `ESTABLE_MS`.<br>• `SE_REGRESA`: también ella.<br>• `DESDE_VERSION` a 553 |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` a v553 |

## Cómo se comprobó

**La grabación del 8-dic** (abierta con `herramientas/registro-pax.py`; no va al repo):
- La lista vacía es la misma pantalla que la lista, con `#rvOpcionesPlanes` sin hijos (0 de alto, no visible) y
  `#btnContinuar` apagado.
- El Bluebird la ve igual que la grabadora: aplana todos los nodos de la ventana activa, también los no visibles.
- El aviso «no tiene planes de pago disponibles» es el mismo `ComponentDialog` que «no pertenece»: `#tvMsg`,
  `#btnNegative` «Cancelar» y `#btnPositive` «Reintentar». La v552 lo había supuesto sin grabación; ya quedó confirmado.

**JUnit:** 800 pruebas en 63 clases, sin fallas, con Gradle (`testReleaseUnitTest`) dentro de
`compilar-local.py`. Hay una prueba nueva:
- `RecorridoPaxTest.laListaVaciaNoLaTraba`:
  - tras tocar el 0, «Consultando información» y la lista vacía: espera 1.5 s y da «atrás», sin leer; de regreso por
    «Pago de otra cantidad», Pago requerido y Pago sugerido, y termina `sin_planes` con «El banco no tiene planes para
    él.»;
  - si el «atrás» no se tomó, otro, no antes de 6 s;
  - la lista con planes o «no pertenece» antes de los 1.5 s: mandan ellos;
  - «no pertenece», «Cancelar» y la lista vacía: «atrás» ahí y termina `no_portafolio`;
  - el aviso «no tiene planes», «Cancelar» y la lista vacía: termina `sin_planes`;
  - con 2 planes y la lista vacía: se detiene a los 1.5 s con «La PAX quedó en «Planes de pago sin ningún plan» en el
    paso «abrir los planes».».
- `RecorridoPaxTest`, además:
  - `cadaPantallaSeReconoce`: la lista vacía y su nombre; sin `#rvOpcionesPlanes`, es otra;
  - `soloSeTocaLoDeLaLista`: en la lista vacía, nada (ni con «Continuar» prendido);
  - `elPedidoYLaRespuesta`: la revisión con el lector v553, pero no con v552.

**Prueba negativa:** 11 cambios en `RecorridoPax`, cada uno por separado, sobre la copia de `compilar-local.py`. Los 11
hacen fallar las pruebas, como deben; con todo restaurado, pasan.
- el interruptor apagado: 2 pruebas (la lista vacía era «otra» pantalla);
- `pantalla` sin reconocerla: 2 (se detenía en lugar de dar «atrás»);
- `pantalla` sin pedir `#rvOpcionesPlanes`: una «Planes de pago» sin la lista era la vacía;
- `SE_REGRESA` sin ella: se detenía de regreso después de «Cancelar»;
- `aceptables` sin ella: se detenía después de tocar el 0;
- `actuar` sin esperar los 1.5 s;
- `actuar` con planes también «sin campaña»: regresaba en lugar de detenerse;
- `actuar` que la vuelve a leer;
- `actuar` que termina `no_portafolio` (el celular lo borraría);
- `permitido` con su «Continuar»;
- `DESDE_VERSION` en 552.

**`herramientas/compilar-local.py`: todo en verde, en 6.6 min.**
- Los 89 pasos del workflow, hasta el APK firmado.
- «Verificar integridad del APK» pasó.
- Con el ajuste de este contenedor para Maven Central de la v552 (`~/.gradle/init.d`): el repo no cambia.
- Después se corrigió un salto de línea del comentario del encabezado de `RecorridoPax`. Con el archivo final pasaron
  otra vez `balance-kotlin.py` y las 21 pruebas de `RecorridoPaxTest`.

**Los demás validadores:**
- En verde, los 11 de Python: `balance-kotlin.py`, `ciclo-de-vida.py`, `cierre-diferido.py`, `claves-prefs.py`,
  `include-pisa-id.py`, `marco-que-crece.py`, `miembros-fuera.py`, `override-en-clase.py`, `raiz-de-hoja.py`,
  `referencias-xml.py` y `vistas-de-textura.py`.
- Los 274 XML de `res/` se parsean.
- Pasa `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**Lo que no se pudo probar aquí:** la revisión en los equipos, con la PAX de verdad. Con la v553 en los dos, en la hoja
«Campañas» de una zona chica:
1. toca «Revisar»;
2. con un cliente de «Planes de pago 0 disponibles», mira qué sale después de que el Bluebird toca el renglón:
   - con la lista vacía, a los 1.5 s le da «atrás», regresa a «Búsqueda de clientes» y sigue con el siguiente;
   - con «no pertenece», «Cancelar», «atrás» si sale la lista vacía, y en la hoja «lo borré de tu cartera».
3. Si se vuelve a detener, manda la grabación del Bluebird (Ajustes → «Lo que grabó el Bluebird» → «Compartir»).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | `DESDE_VERSION` a 553; `RECONOCER_PLANES_VACIA` y `Pantalla.PLANES_VACIA`; `pantalla`, `permitido`, `SE_REGRESA`, `aceptables` y `actuar` |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v553 |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | `planesVacia`; `laListaVaciaNoLaTraba` (nueva); `cadaPantallaSeReconoce`, `soloSeTocaLoDeLaLista` y `elPedidoYLaRespuesta` |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: el lector v553 |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v553 |
| `PLAN-GALA.md` | §67: la v553 y el paso 5 del recorrido |
| `MAPA-DE-LA-APP.md` | Las filas de `lector/` y de la revisión de campañas |
| `herramientas/app-del-banco.md` | Qué sale al tocar «Planes de pago 0 disponibles» y al cerrar el aviso, la lista vacía y los ids confirmados del aviso «no tiene planes» |
| `CAMBIOS-v553.md` | Este archivo |
