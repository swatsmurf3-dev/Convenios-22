# v542 · La lista de campañas de la zona

Angel (4-dic): «voy checando de uno por uno si tienen campañas que sean beneficiosas y así puedo conseguir un abono y les
mando mensaje». Pidió «Hazlo automático», aprobó el criterio y la especificación («Si al terminar haz merge»):
PLAN-GALA.md §67. Este es el **paso 1 de 2**. La lista se llena con lo que el Bluebird ya lee cuando abres los planes con
«Mandar a la PAX», como hoy. El paso 2, que el Bluebird las revise solo, viene cuando la hayas probado.

## Qué cambia para el gestor

**En la lista de una zona, el botón «Campañas»**
- Va a la derecha del nombre de la zona, en el renglón de «Volver». La cabecera no crece.
- Solo sale si el lector del Bluebird ya dio señales: los gestores sin Bluebird no lo ven. Mientras buscas, no sale.
- «12 de 30 actualizados» se acomoda al espacio que queda, con la forma más completa que quepa, como siempre.

**La hoja «Campañas · Centro»**
- Arriba: «12 de 30 revisados hoy · 4 abajo de su requerido».
- Abajo, los clientes de la zona que deben (sin liquidados ni repetidos), en grupos:
  1. **ABAJO DE SU REQUERIDO**, de la diferencia más grande a la más chica:
     - el nombre;
     - a la derecha, lo que pagaría con la campaña (el «Inicial» de su regularización);
     - debajo, «$350 abajo de su requerido».
  2. **CON CAMPAÑA**, de lo que ahorra más a lo que ahorra menos. Debajo del nombre dice:
     - «Ahorra $1,100 de su sugerido»;
     - o «Arriba de su requerido», si no se puede saber lo que ahorra;
     - o «Solo liquidación», «Su regularización se leyó en semanas» o «Sin regularización de un solo pago».
  3. **SIN CAMPAÑA**: «El banco no tiene planes para él».
  4. **SIN REVISAR HOY**: «Falta abrir sus planes en la PAX». Mientras falte alguien, arriba dice cómo se llena.
- **El criterio** (el que aprobaste): la campaña es buena si su «Inicial» queda abajo de su pago requerido.
  - Cuenta la regularización de un solo pago («Especial» o «Legendaria»). La liquidación no cuenta.
  - Lo que ahorra se cuenta contra su sugerido, nunca contra el requerido.
- **Solo cuenta lo que leyó el Bluebird hoy.** El requerido y el sugerido son los de su lectura de hoy, nunca los de la
  carga del banco ni los que escribiste a mano. Si después cambiaron, dice «Sin su requerido de hoy». Lo de otro día va a
  «Sin revisar hoy».
- **Tocar un cliente abre su ficha encima.** Al cerrarla vuelve la hoja. Desde la ficha mandas su mensaje como hoy: la
  campaña ya llega a «Oferta autorizada en PAX».
- **Se pone al día sola.** Cuando el Bluebird lee a otro cliente, la hoja abierta cambia, y también al volver a la app.

**Cómo se llena:** como hoy. En la ficha tocas «Mandar a la PAX» y, en el Bluebird, abres sus planes hasta la oferta.

**El Bluebird lee los «0 disponibles».** En «Pago de otra cantidad», «Planes de pago 0 disponibles» ahora quiere decir
«sin campaña», y así queda guardado en el cliente.
- Antes solo se reconocía el aviso «El cliente no tiene planes de pago disponibles». Como con 0 ya no abres la lista, a ese
  aviso casi nunca llegabas.
- Con 1 o más planes, esa pantalla no se guarda: lo que cuenta es la oferta.

**Hay que actualizar los dos equipos:** el celular, para la lista, y el Bluebird, para los «0 disponibles».
`BUILD_LECTOR` pasa a v542.

## Interruptor

| Interruptor | Qué apaga |
|---|---|
| `Gala.LISTA_CAMPANAS` | No sale el botón «Campañas», y el Bluebird ya no reconoce «Planes de pago 0 disponibles». Queda como en la v541 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `CampanasZona` (nucleo) | Decide todo lo de la hoja. Qué leyó el Bluebird hoy de cada cliente (`leido`, `vigentes`): `campanaPax` con la fecha de hoy, y el requerido y el sugerido solo si `cifrasPax` es de hoy, con ese mismo requerido y `pagoFecha` de hoy. Además: el criterio (`regularizacion`, `unSoloPago`, `pago`), el renglón de cada cliente (grupo, monto, línea y lo que lee TalkBack), los de la zona que deben (vencidos primero y de la A a la Z, con `CarteraTodos.ordenar`), el orden de cada grupo, el resumen y los textos |
| `LecturaPax` (nucleo) | `planesDisponibles`: cuántos planes dice «Pago de otra cantidad» (por su título tal cual y el renglón «Planes de pago N disponibles», en un texto o partido en dos). `esDelBanco`, `pantalla`, `leer` y `leerTextos` reciben `otraCantidad`: con él, 0 planes es `Pantalla.SIN_PLANES`. Sin él leen como antes. `BUILD_LECTOR` a v542 |
| `LectorBanco` (lector) | Pasa `Gala.LISTA_CAMPANAS` como `otraCantidad`. Lo leído sube y se guarda como cualquier «sin planes»: `pantallas/sinplanes` y luego `campanaPax` `{f, sin: true}`, con `GuardarLectura` |
| `CampanasGala` (cartera) | La hoja (`cr_campanas_gala.xml`, la forma de la hoja de zonas). Solo dibuja lo que da `CampanasZona` con la cartera cruda. Tiene `yaEstaAbierta` y `repintarSiEstaAbierta`, y se repinta en `onResume`. Se muestra con `ShellNav.mostrarUnaSola` en el gestor de fragmentos de Clientes, por eso la ficha se abre encima. Los clientes y el toque viajan como propiedades: si Android la recrea sin ellos, se cierra |
| `CarteraGala` (cartera) | El botón (`crgCampanas`, una pastilla en oro como la de «Nuevo cliente»): `pintarCampanas` decide si va, `anchoCuenta` descuenta su ancho y `abrirCampanas` abre la hoja con los clientes de la zona sin filtros (`completosDeLaLista`). `aplicar` repinta la hoja abierta con cada cartera nueva |

## Cómo se comprobó

- **JUnit:**
  - `CampanasZonaTest` (nueva), 6 pruebas:
    - el criterio: abajo, igual y arriba, y «Legendaria»;
    - la liquidación y un plan en semanas no cuentan;
    - el ahorro, contra el sugerido;
    - solo lo de hoy: campaña de ayer, cifras viejas, otro requerido, y números como texto o con decimales;
    - la hoja: sin liquidados ni el «eco», el orden de cada grupo, los de ruta con las cifras de la PAX, el resumen,
      ningún texto vacío y una línea con un solo dato;
    - el orden de la zona y los textos.
  - `LecturaPaxTest`, 1 prueba nueva (`ceroPlanesEsSinCampana`), con los textos de la grabación en su orden y cifras
    inventadas:
    - 0, 2 y el renglón partido en dos;
    - sin el interruptor no se lee;
    - con él es `SIN_PLANES`, sin cifras, con clave `sinplanes`;
    - con 2 planes, nada;
    - las pantallas de siempre salen igual;
    - lo que se guarda es `{f, sin: true}`.
- **En la grabación del 4-dic** (en el borrador de la sesión, nunca en el repo):
  - en 34 visitas a «Pago de otra cantidad», ninguna enseñó un número y luego otro: no hay un «0» de paso mientras carga;
  - el aviso «no pertenece a tu portafolio» salió al tocar «Planes de pago 0 disponibles», no al abrir un resultado. Se
    corrigió en `herramientas/app-del-banco.md` y en el paso 2 de §67.
- **`herramientas/compilar-local.py`:** todo en verde en 7.5 min.
  - Pasan las 757 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 750 de antes y 7 nuevas.
  - Kotlin no dio avisos.
  - En el APK, `aapt2` confirma `versionName='v542'` sin `application-debuggable`, y trae `cr_campanas_gala` y `crgCampanas`.
  - `apksigner` da la misma huella SHA-256 que la v541 (`db692ae7…3b108`).
  - La primera vuelta falló por los archivos nuevos: `compilar-local.py` copia solo lo que está en git, como el CI. Con
    ellos agregados, salió en verde.
- **Los validadores sueltos:**
  - `balance-kotlin.py` sobre cada `.kt` que cambió;
  - `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
    `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
    `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py` y `conexiones-mensaje.py`;
  - los dos layouts parseados como XML, y `node --check` de `www/ia-mensajes.js` y `www/sw.js`.
- `raiz-de-hoja.py` da dos avisos que no bloquean:
  - el mínimo de 60 dp de cada renglón: la hoja mide por su contenido, como la de zonas;
  - la raíz en `wrap_content`, que el validador llama inerte.

**Lo que no se pudo probar aquí:** la hoja en el teléfono y el Bluebird con la PAX de verdad. Con la v542 en los dos:
1. en el celular, abrir una zona: sale «Campañas» junto al nombre;
2. con dos o tres clientes de esa zona, «Mandar a la PAX» y abrir sus planes en el Bluebird hasta la oferta;
3. con uno que tenga «Planes de pago 0 disponibles», llegar a esa pantalla y regresar;
4. tocar «Campañas»: los revisados en su grupo, con el monto que se ve en la PAX, y el de 0 en «Sin campaña».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/CampanasZona.kt` | Nuevo: el criterio, los grupos, el orden y los textos de la hoja |
| `native-plugins/nucleo/test/…/CampanasZonaTest.kt` | Nuevo: 6 pruebas |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | «Planes de pago 0 disponibles» es `SIN_PLANES` con `otraCantidad` (`planesDisponibles`); `BUILD_LECTOR` a v542 |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | `ceroPlanesEsSinCampana` |
| `native-plugins/lector/java/…/LectorBanco.kt` | Pasa `Gala.LISTA_CAMPANAS` a la lectura |
| `native-plugins/cartera/java/…/CampanasGala.kt` | Nuevo: la hoja |
| `native-plugins/cartera/res/layout/cr_campanas_gala.xml` | Nuevo: el layout de la hoja |
| `native-plugins/cartera/java/…/CarteraGala.kt` | El botón, su ancho en la cabecera, abrir la hoja y repintarla con cada cartera |
| `native-plugins/cartera/res/layout/cr_cartera_gala.xml` | `crgCampanas` en el renglón de «Volver» |
| `native-plugins/gala/java/…/Gala.kt` | `LISTA_CAMPANAS` |
| `PLAN-GALA.md` | §67: especificación aprobada, el paso 1 entregado y la nota del aviso «no pertenece» |
| `herramientas/app-del-banco.md` | El aviso «no pertenece» salió al tocar «Planes de pago 0 disponibles»; lo que ya lee la v542 |
| `MAPA-DE-LA-APP.md` | La hoja, el botón, `CampanasZona`, su prueba, lo nuevo del lector y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v542 |
