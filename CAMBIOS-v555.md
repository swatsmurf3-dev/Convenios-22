# v555 · La revisión cierra los avisos que no conocía

Angel (9-dic): «Hay más pantallas que no detecta y hace que se detenga, por ejemplo la que dice el cliente tiene
diferentes días de pago en sus pedidos, revisa el archivo».

## Qué se encontró

El archivo es la grabación del Bluebird del 4 al 8-dic: lector v552, app del banco 5090, 30 881 pantallas.
- Pasé cada pantalla por el reconocedor de la revisión (`RecorridoPax.pantalla`).
- Repetí con `decidir()` las 1 817 revisiones grabadas.
- En el camino de la revisión (de «Búsqueda de clientes» a la oferta) solo dos pantallas no tenían nombre. Las demás que
  no conoce son del menú principal, de la ruta, de la impresión o de los resultados de visita, por donde la revisión no
  pasa.

**1. El aviso de los abonos del día.**
- Sale al tocar «Planes de pago 2 disponibles», después de «Consultando información»: «Durante el día se recibieron
  abonos del cliente. Por tal motivo no se puede ofrecer una alternativa de pago hoy, pero si se pueden seguir recibiendo
  pagos.».
- Es el mismo diálogo que «no pertenece a tu portafolio»: «Atención», el mensaje, «Cancelar» y «Reintentar».
- Salió 6 veces el 7-dic. A las 22:49, durante una revisión, la detuvo más de 3 minutos, hasta que lo cerraste.
- Al cerrarlo casi siempre sale «Planes de pago» con la lista vacía (4 de 6); una vez volvió a salir encima de ella.

**2. «No tienes conexión a internet».**
- También sale al tocar «Planes de pago N disponibles»: «Puedes ofrecer los planes que se descargaron. Cuando
  recuperes la señal, el estatus del plan se validará.», con un solo botón, «Entendido».
- Salió 20 veces, el 4 y el 7-dic. Siempre se quitó sola, de 1 a 23 s después, sin que nadie la tocara: abrió los planes
  que había descargado (12 de 20) o regresó a «Pago de otra cantidad» (7). También salió al regresar de la oferta.
- La revisión no la conocía: si duraba más de 1.5 s, se detenía.

**3. «El cliente tiene diferentes días de pago en sus pedidos» no está en el archivo.**
- La grabación llega al 8-dic a las 22:54 y ese aviso no sale en ninguna pantalla.
- Por su texto, parece del mismo diálogo que el de los abonos del día. Si lo es, la revisión ya lo cierra (punto 1 de
  abajo). Si es de otra forma, se sigue deteniendo, pero ahora dice lo que dijo la PAX (punto 3 de abajo).

## Qué cambia para el gestor

**1. Un aviso con «Cancelar» que la revisión no conoce ya no la detiene.**
- Es el diálogo de «no pertenece» con otro mensaje, como el de los abonos del día, en cualquier paso.
- El Bluebird toca «Cancelar» (nunca «Reintentar»), regresa a «Búsqueda de clientes» y el celular manda al siguiente.
- En la hoja «Campañas», el cliente queda en «No se pudo revisar» con lo que dijo la PAX: «La PAX no calculó su
  oferta: dijo «Durante el día se recibieron abonos del cliente…»». Cuenta como revisado hoy.
- Si el aviso sale justo después de tocar «Planes de pago 0 disponibles», queda «sin campaña», como el aviso de que no
  tiene planes y la lista vacía.
- Si vuelve a salir de regreso, «Cancelar» otra vez.

**2. «No tienes conexión a internet» se espera.**
- Como «Consultando información»: no cuenta para los 15 s del paso y no se toca, ni «Entendido».
- Cuando se quita sola, la revisión sigue con lo que abra la PAX.
- Si no se quita en 45 s, se detiene: «La PAX se quedó en «el aviso «No tienes conexión a internet»» más de 45 s (paso
  «abrir los planes»).».

**3. Cuando se detiene en un aviso que no conoce, dice lo que dijo la PAX.**
- Antes: «La PAX quedó en «una pantalla que no conozco» en el paso «…».».
- Ahora: «La PAX quedó en «el aviso «Hay una nueva versión disponible…»» en el paso «…».».
- Así sabes qué pasó sin ir al Bluebird. Si el de los días de pago es de otra forma, así lo vas a ver.

**4. APK nuevo en los dos equipos.**
- Lo cambiado es del lector del Bluebird (v555). La v554 no lo cambió.
- Con un Bluebird en la v553 o la v554, la hoja pide instalarle el APK nuevo en lugar de «Revisar».

## Interruptores

| Interruptor | Equipo | En `false` |
|---|---|---|
| `RecorridoPax.CERRAR_AVISOS` (`true`) | Bluebird | Un aviso con «Cancelar» que no conoce es una pantalla que no conoce y ahí se detiene, como en la v553 |
| `RecorridoPax.ESPERAR_SIN_INTERNET` (`true`) | Bluebird | «No tienes conexión a internet» es una pantalla que no conoce y ahí se detiene, como en la v553 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • `Pantalla.AVISO`: el diálogo de «no pertenece» (`#tvMsg` con texto y `#btnNegative` «Cancelar») con un mensaje que no es «no pertenece» ni «no tiene planes». `pantalla` lo busca después de esos dos.<br>• `Pantalla.SIN_INTERNET`: `#tvTitle` «No tienes conexión a internet».<br>• `permitido`: en el aviso, solo su «Cancelar»; en «sin internet», nada.<br>• `decidir`: «sin internet» espera como «Consultando información», hasta `CONSULTA_MS`.<br>• `aceptables`, `elegir` y `regreso`: el aviso en cualquier paso, como «no pertenece».<br>• `actuar`: «Cancelar», sin leer, y de regreso con `Fin.SIN_OFERTA` y lo que dijo la PAX (`sinOferta`); recién tocado el 0, `Fin.SIN_PLANES`.<br>• `nombre`: un aviso sin nombre propio, o una pantalla que no conoce con el mensaje de un aviso, se nombra con él (`mensajeDeAviso`: `#tvMsg` o `#message`, en un renglón, sin el punto final, hasta 160 letras).<br>• `fueraDeRango` usa `sinOferta`, con el mismo texto que antes.<br>• `DESDE_VERSION` a 555 |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` a v555 |
| El celular | No cambia: `sin_oferta` y `sin_planes` ya existían. |

## Cómo se comprobó

**La grabación del 4 al 8-dic** (abierta con `herramientas/registro-pax.py`; no va al repo):
- Con la v555, de las 30 881 pantallas solo cambian de nombre las de los dos avisos: 21 de «sin internet» y 8 del aviso
  de los abonos del día. Ninguna pantalla que ya conocía cambió.
- Repetidas con `decidir()`, cambian 3 de las 1 817 revisiones, todas del 7-dic y con el aviso de los abonos del día.
  Las tres terminan en lugar de detenerse.
  - En dos, la PAX abrió el aviso y la revisión termina «sin oferta» con lo que dijo la PAX.
  - La tercera es la de los 3 minutos. Con la v555 la repetición ya iba de regreso, porque su atraso estaba en $0 (el
    lector v546 de ese día sí abría los planes). Con el aviso encima toca «Cancelar» y termina «al corriente».
- Los ids son los de la grabación: el aviso es el mismo `ComponentDialog` que «no pertenece» (`#ivIcn`, `#tvTitle`,
  `#tvMsg`, `#clBotones`, `#btnNegative`, `#btnPositive`); «sin internet» tiene `#tvTitle`, `#tvMsg` y solo
  `#btnPositive` «Entendido».

**JUnit:** 802 pruebas en 63 clases, sin fallas, con Gradle (`testReleaseUnitTest`) dentro de `compilar-local.py`. Hay
dos pruebas nuevas:
- `RecorridoPaxTest.losAvisosConCancelarNoLaDetienen`:
  - como el 7-dic: «Consultando información», el aviso de los abonos, «Cancelar», la lista vacía y de regreso hasta
    «Búsqueda de clientes»; termina `sin_oferta` con lo que dijo la PAX;
  - el aviso vuelve a salir sobre la lista vacía: «Cancelar» otra vez;
  - el aviso no se cerró: «Cancelar» otra vez, no antes de 6 s;
  - el de los días de pago, al abrir los planes, al abrir al cliente y al elegir el plan: `sin_oferta` con lo que dice;
  - recién tocado el 0: `sin_planes`; tras el 0 salió la lista y el aviso llega al elegir el plan: `sin_oferta`.
- `RecorridoPaxTest.sinInternetSeEspera`:
  - 23 s con el aviso y luego la lista: toca el plan como siempre;
  - sin fin: se detiene a los 45 s con su nombre;
  - de regreso, también espera.
- `RecorridoPaxTest`, además:
  - `cadaPantallaSeReconoce`: el aviso y su nombre, el de los días de pago, sin «Cancelar» o sin mensaje no es ese,
    «no pertenece» y «no tiene planes» siguen siendo los suyos, «sin internet», y `mensajeDeAviso`;
  - `soloSeTocaLoDeLaLista`: en el aviso solo «Cancelar» (ni «Reintentar», ni un «Aceptar», ni otro `#btnNegative`);
    en «sin internet», nada;
  - `seDetieneSinTocarNadaMas`: un aviso que no conoce se detiene con lo que dice;
  - `elPedidoYLaRespuesta`: la revisión con el lector v555, pero no con v553 ni v554;
  - `ningunTextoVacio`: `sinOferta` y `nombre` sin mensaje.

**Prueba negativa:** 29 cambios en `RecorridoPax` y `LecturaPax`, cada uno por separado, sobre la copia de
`compilar-local.py`. Los 29 hacen fallar las pruebas, como deben; con todo restaurado, pasan.
- los dos interruptores apagados;
- `pantalla`: el aviso sin reconocer, sin pedir «Cancelar», sin pedir mensaje, o antes que «no pertenece» (el celular ya
  no lo borraría); «sin internet» sin reconocer;
- `permitido`: en el aviso también «Reintentar», o su «Cancelar» sin mirar el texto; en «sin internet», «Entendido»;
- `decidir`: «sin internet» fuera de la espera;
- `actuar`: el aviso toca «Reintentar», se lee, termina `detenido` (la vuelta se pararía), sin lo que dijo la PAX, tras el
  0 también `sin_oferta`, o tras el 0 `sin_planes` en cualquier paso;
- `aceptables`, `elegir` y `regreso` sin el aviso;
- `nombre` sin el mensaje; `mensajeDeAviso` solo con `#tvMsg`, con el punto final, sin tope o sin juntar los renglones;
- `sinOferta` sin las comillas, o con la cita vacía sin mensaje;
- `DESDE_VERSION` en 553 y `BUILD_LECTOR` en v553.
- Dos de ellas («Reintentar» en el aviso y «Cancelar» sin mirar el texto) pasaban la primera vez: «Reintentar» ya está en
  las palabras prohibidas y sin «Cancelar» no es el aviso. Se agregaron dos trampas a `soloSeTocaLoDeLaLista` (un
  «Aceptar» en lugar de «Reintentar» y un segundo `#btnNegative`) y ya fallan.

**`herramientas/compilar-local.py`: todo en verde, en 6.5 min.**
- Los 90 pasos del workflow, hasta el APK firmado. Se omiten 6 que cubre este entorno (bajar el código, Node, Java, la
  caché de Gradle, el artefacto y la publicación).
- «Verificar integridad del APK» pasó.
- Antes de compilar se borraron de la copia las dos pruebas de trabajo que clasificaron y repitieron la grabación: leían
  la grabación del Bluebird, que trae datos de clientes, y nunca estuvieron en el repo.

**Los demás validadores:**
- En verde, los 11 de Python: `balance-kotlin.py`, `ciclo-de-vida.py`, `cierre-diferido.py`, `claves-prefs.py`,
  `include-pisa-id.py`, `marco-que-crece.py`, `miembros-fuera.py`, `override-en-clase.py`, `raiz-de-hoja.py`,
  `referencias-xml.py` y `vistas-de-textura.py`.
- Los 274 XML de `res/` se parsean.
- Pasa `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**Lo que no se pudo probar aquí:** la revisión en los equipos, con la PAX de verdad. Con la v555 en los dos, en la hoja
«Campañas»:
1. toca «Revisar»;
2. si sale el aviso de los abonos del día (o el de los días de pago), el Bluebird toca «Cancelar», regresa y sigue con
   el siguiente; en «No se pudo revisar», lo que dijo la PAX;
3. si sale «No tienes conexión a internet», espera a que se quite;
4. si se vuelve a detener, la hoja dice en qué aviso. Manda la grabación del Bluebird (Ajustes → «Lo que grabó el
   Bluebird» → «Compartir»), sobre todo si es el de los días de pago: falta ver su forma.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | `DESDE_VERSION` a 555; `CERRAR_AVISOS`, `ESPERAR_SIN_INTERNET`, `Pantalla.AVISO` y `Pantalla.SIN_INTERNET`; `pantalla`, `nombre`, `permitido`, `decidir`, `aceptables`, `actuar`, `elegir` y `regreso`; `mensajeDeAviso` y `sinOferta` (nuevas) y `fueraDeRango` |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v555 |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | `avisoCancelar`, `abonosHoy`, `diasDePago`, `sinInternet` y `alTocarPlanes`; `losAvisosConCancelarNoLaDetienen` y `sinInternetSeEspera` (nuevas); `cadaPantallaSeReconoce`, `soloSeTocaLoDeLaLista`, `seDetieneSinTocarNadaMas`, `elPedidoYLaRespuesta` y `ningunTextoVacio` |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: el lector v555 |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v555 |
| `PLAN-GALA.md` | §67: la v555, el paso 5 del recorrido y lo único que toca |
| `MAPA-DE-LA-APP.md` | Las filas de `lector/` y de la revisión de campañas |
| `herramientas/app-del-banco.md` | Los dos avisos al tocar «Planes de pago N disponibles», con sus ids, cuánto duran y qué sigue; el de los días de pago, sin grabar todavía |
| `CAMBIOS-v555.md` | Este archivo |
