# v552 · La revisión toca 0 planes, borra a los que no son tuyos y salta el atraso en $0

Angel (9-dic), sobre la revisión de campañas del Bluebird: «Necesito que modifiques algo, el lector cuando esté checando
campañas, si dice 0 campañas necesito que aún así presione el botón, si sale un anuncio que diga que el cliente ya no
forma parte de mi cartera necesito que lo borre mi app, ya que no sería cliente mío ya y si su atraso es 0 que no vaya
hasta planes, que siga con el próximo cliente».

## Qué cambia para el gestor

**1. «Planes de pago 0 disponibles» también se toca.**
- Hasta la v551, con 0 el Bluebird leía «Pago de otra cantidad» y regresaba.
- Ahora la lee igual (con 0 ya es «sin campaña», y así se guarda en el cliente) y después toca el renglón. Lo que salga:
  - «Lo sentimos! El cliente no pertenece a tu portafolio.» (así salió el 4-dic cuando lo tocaste): «Cancelar», y el
    celular lo borra (punto 2);
  - «Lo sentimos! El cliente no tiene planes de pago disponibles»: «Cancelar», y queda «sin campaña»;
  - la lista de planes: sigue hasta la oferta, como con 1 o más;
  - nada: lo toca otra vez a los 6 s, y si la PAX sigue igual, queda «sin campaña» y regresa.
- «Reintentar» nunca se toca.

**2. «No pertenece a tu portafolio»: el celular lo borra de tu cartera.**
- Sale en cualquier paso de la revisión: al tocar los 0 planes o al abrir al cliente.
- Se borra con lo mismo que «Eliminar cliente» (el cliente y luego sus fotos), sin preguntar.
- En la hoja «Campañas», mientras siga abierta, queda en «No se pudo revisar» con «La PAX dice que no pertenece a tu
  portafolio: lo borré de tu cartera». Cuenta como revisado y su renglón ya no abre la ficha. En Clientes ya no sale, y
  tampoco al volver a abrir la hoja.
- Si no se pudo borrar (sin la cartera nativa, o Firebase lo rechazó), la línea dice por qué: «… No lo pude borrar de tu
  cartera: <el motivo>.». Sigue en tu cartera y su renglón abre la ficha, para borrarlo a mano.
- **No se puede deshacer desde la app**: para recuperarlo hay que darlo de alta otra vez.
- Ojo, con lo que se vio el 4-dic: el aviso salió 3 veces.
  - Una vez, al tocar «Planes de pago 0 disponibles».
  - Dos veces, con clientes a los que antes les salió 4 o 5 veces seguidas «no puedes recibir abonos»; la revisión lo
    reintenta hasta 4 veces.
  - Si alguno así sí es tuyo, la revisión lo borraría. El interruptor de abajo lo apaga.

**3. Con «Atraso $0» en Pago sugerido, no abre sus planes.**
- Lee Pago sugerido (sus cifras se guardan en el cliente, como siempre) y regresa a «Búsqueda de clientes»; el celular
  manda al siguiente.
- En la hoja va a «Sin campaña», con «Su atraso está en $0: no abrí sus planes», y cuenta como revisado. Con «Campaña
  especial», la línea dice que la revises a mano.
- Solo con «$0» o «$0.00». Sigue hasta los planes, como siempre, en estos casos:
  - con centavos («$0.40»);
  - sin la cifra;
  - con cualquier atraso.
- Si hoy ya se leyó su campaña (a mano, por ejemplo), manda lo leído.

**4. APK nuevo en los dos equipos.**
- Lo de los puntos 1 y 3 lo hace el lector del Bluebird (v552).
- Con un Bluebird de antes, la hoja dice «Para que el Bluebird las revise solo, instálale el APK nuevo (tiene la v546)»
  en lugar de «Revisar».
- El borrado (punto 2) lo hace el celular. Un celular de antes con un Bluebird v552 se detendría en el primer cliente con
  el atraso en $0: no conoce esa respuesta, y a los 2 min dice «El Bluebird no contestó…».

## Interruptores

| Interruptor | Equipo | En `false` |
|---|---|---|
| `RecorridoPax.TOCAR_CERO_PLANES` (`true`) | Bluebird | Con 0 planes, se lee y se regresa sin tocar, como en la v551 |
| `RecorridoPax.AL_CORRIENTE_SIN_PLANES` (`true`) | Bluebird | Con «Atraso $0», sigue hasta los planes, como en la v551 |
| `RevisionCampanas.BORRAR_NO_PORTAFOLIO` (`true`) | Celular | «No pertenece» queda en «No se pudo revisar» sin borrar, como en la v551 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • `permitido`: «Planes de pago 0 disponibles» también se puede tocar (sin poder leer cuántos, nunca) y, en el aviso nuevo, solo «Cancelar» (`#btnNegative`).<br>• `pantalla`: `SIN_PLANES_AVISO`, el diálogo de «no pertenece» (`#tvMsg`, `#btnNegative` «Cancelar») con «no tiene planes de pago».<br>• `actuar`: con 0 planes, lee y toca, con `Estado.ceroPlanes`; el aviso, «Cancelar» y `Fin.SIN_PLANES`; en Pago sugerido con `sinAtraso`, lee y regresa con `Fin.AL_CORRIENTE`.<br>• `aceptables`: después de tocar los planes, la lista o el aviso.<br>• `adelante`: tocó los 0 planes (otra vez a los 6 s) y la PAX siguió igual: `SIN_PLANES` y de regreso, sin detenerse.<br>• `sinAtraso`: `#tvAtraso` con una cifra en pesos de puros ceros.<br>• `DESDE_VERSION` a 552 y `textoFin` de `AL_CORRIENTE` |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` a v552 |
| `RevisionCampanas` (nucleo) | • `seGuarda`: la oferta, «sin campaña» y «al corriente»; `llego`: «al corriente» con Pago sugerido.<br>• `aBorrar`: solo `no_portafolio`, con `BORRAR_NO_PORTAFOLIO`.<br>• `borrado` (`BORRADO`, con `LO_BORRE`) y `noBorrado` (sigue `no_portafolio`, con `noLoBorre(motivo)`).<br>• `CUENTAN` con `al_corriente` y `borrado`; `leer` acepta `borrado`; `sePuedeAbrir`: el borrado no abre ficha |
| `RevisionCampanasCelular` (lector) | Guarda también lo de «al corriente». Con `aBorrar`, llama a `borrar`: `AccionesFicha.borrarCliente` y anota `borrado` o `noBorrado`; si Firebase lo rechaza después, lo anota con su motivo y repinta |
| `AccionesFicha` (nativesheet) | • `borrarCliente(clave, alRechazar)`: el plan de «Eliminar cliente» (`FichaAcciones.eliminar`), con la misma compuerta, sin pregunta ni franjas; JS se entera igual (`escrituraFicha`). Devuelve null si la escritura salió, o por qué no.<br>• `escribirCliente`: devuelve por qué el SDK no la aceptó; con `conAvisos` en false no salen las franjas, y `alRechazar` se entera del rechazo de Firebase |
| `CampanasZona` (nucleo) | `fila`: «al corriente» a «Sin campaña» con `TEXTO_AL_CORRIENTE` (lo leído hoy manda); el borrado, `Fila.tocable` en false |
| `CampanasGala` (cartera) | Un renglón con `tocable` en false no abre la ficha (TalkBack lo sigue leyendo) |

## Cómo se comprobó

**JUnit:** 799 pruebas en 63 clases, sin fallas, con Gradle (`testReleaseUnitTest`) dentro de `compilar-local.py`.
Hay 3 pruebas nuevas y una rehecha.
- `RecorridoPaxTest.conCeroPlanesSeTocaDeTodosModos` (rehecha; era `conCeroPlanesEsSinCampana`). Con 0 planes lee la
  pantalla y toca el renglón; después:
  - «no pertenece»: «Cancelar» y `no_portafolio`, de regreso por «Pago de otra cantidad» (todavía con 0), Pago
    requerido y Pago sugerido hasta la búsqueda;
  - el aviso de que no tiene planes: lo lee, «Cancelar» y `sin_planes`. Si no se cerró, «Cancelar» otra vez, no antes
    de 6 s;
  - la lista de planes: sigue a escoger el plan;
  - nada: lo toca otra vez a los 6 s y, 15 s después, regresa con `sin_planes` sin detenerse;
  - el tablero: se detiene con «La PAX quedó en «Menú principal» en el paso «abrir los planes».».
- `RecorridoPaxTest.conAtrasoEnCeroNoAbreLosPlanes` (nueva):
  - con «$0», lee Pago sugerido y regresa con `al_corriente` y «Su atraso está en $0: no abrí sus planes.»;
  - con «Campaña especial» y «$0.00», lo mismo y que la revises a mano;
  - desde «Pago Comprometido», de regreso por ella;
  - con «$900», «$0.40», «$1,000», vacío o sin la vista, sigue a Pago requerido;
  - `sinAtraso` con «$ 0.00», «$10», «0 días» y Pago requerido.
- `RecorridoPaxTest`, además:
  - `cadaPantallaSeReconoce`: el aviso y su nombre; sin «Cancelar», es otra;
  - `soloSeTocaLoDeLaLista`: los 0 planes sí, sin la cuenta no; en el aviso solo «Cancelar», nunca «Reintentar»;
  - `elPagoComprometido`: ahora toca los 0 planes y cierra el aviso;
  - `elPedidoYLaRespuesta`: «al corriente» de ida y vuelta, y la revisión con el lector v552 pero no con v546 ni v551.
- `RevisionCampanasTest.alCorrienteYNoPertenece` (nueva):
  - «al corriente»: se guarda, cuenta y abre ficha; sin su Pago sugerido, «No se pudo revisar» y otra vuelta;
  - solo `no_portafolio` se borra, ninguna otra clave;
  - `borrado`: cuenta, no abre ficha, se queda del día y la vuelta sigue con el siguiente;
  - `noBorrado`: con su motivo, cuenta y abre ficha;
  - los textos sin motivo.
- `CampanasZonaTest.alCorrienteYBorrados` (nueva), con 5 clientes:
  - «al corriente», en «Sin campaña» con su línea y lo que lee TalkBack;
  - con «Campaña especial», su línea;
  - el borrado, en «No se pudo revisar», sin abrir ficha;
  - el que no se pudo borrar, con su motivo, abre ficha;
  - uno con su campaña leída hoy, en «Abajo de su requerido» con «57 %»;
  - el resumen «5 de 5 revisados hoy · 1 abajo de su requerido»; nadie entra a la vuelta.
- `losTextos` y `loQueQuedaDelDia`, con lo nuevo.

**Prueba negativa:** 17 cambios, cada uno por separado, sobre la copia de `compilar-local.py`. Los 17 hacen fallar las
pruebas, como deben; con todo restaurado, pasan.
- `RecorridoPax`:
  - `permitido` sin los 0 planes: 3 pruebas («con 0 planes también se toca»; se detenía en lugar de tocar);
  - `actuar` sin tocar los 0 planes, como la v551: 2 (regresaba en lugar de tocar);
  - `pantalla` sin el aviso: 4 (era «otra» pantalla y se detenía);
  - `adelante` sin rendirse cuando la PAX no hace nada: se detenía en lugar de regresar;
  - `aceptables` sin el aviso: 2;
  - `actuar` sin la regla del atraso en $0: tocaba Pago requerido;
  - `sinAtraso` sin mirar los centavos: con «$0.40» regresaba;
  - `DESDE_VERSION` en 546: `elPedidoYLaRespuesta`.
- `RevisionCampanas`:
  - `aBorrar` que nunca borra;
  - `CUENTAN` sin «al corriente» ni «borrado»: 3, también la de la hoja;
  - `leer` sin `borrado`;
  - `seGuarda` sin «al corriente»;
  - `llego` sin pedir Pago sugerido;
  - `sePuedeAbrir` siempre: 2.
- `CampanasZona`:
  - sin la rama de «al corriente»: «No se pudo revisar» en lugar de «Sin campaña»;
  - el borrado que abre la ficha;
  - «Campaña especial» solo con la oferta.

**`herramientas/compilar-local.py`: todo en verde, en 8.6 min.**
- Los 89 pasos del workflow, hasta el APK firmado.
- «Verificar integridad del APK» pasó.
- Maven Central (`repo.maven.apache.org`) contestó 429 a este entorno, como en la v551. Gradle bajó lo mismo del espejo
  oficial de Google (`maven-central.storage-download.googleapis.com`), con un ajuste solo de este contenedor
  (`~/.gradle/init.d`): el repo no cambia.

**Los demás validadores:**
- En verde, los 11 de Python: `balance-kotlin.py`, `ciclo-de-vida.py`, `cierre-diferido.py`, `claves-prefs.py`,
  `include-pisa-id.py`, `marco-que-crece.py`, `miembros-fuera.py`, `override-en-clase.py`, `raiz-de-hoja.py`,
  `referencias-xml.py` y `vistas-de-textura.py`.
- Los 274 XML de `res/` se parsean.
- Pasa `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**Lo que no se pudo probar aquí:** la revisión en los equipos, con la PAX de verdad.
- **Los ids del aviso «no tiene planes de pago disponibles» no están en ninguna grabación.** Sus textos son los que vio
  el lector el 13-nov (`LecturaPaxTest.realSinPlanes`). Se tomaron los ids de «no pertenece», que tiene la misma forma.
  Si fueran otros, la revisión se detiene en «La PAX quedó en «una pantalla que no conozco» en el paso «abrir los
  planes».» sin tocar nada: manda la grabación del Bluebird (Ajustes → «Lo que grabó el Bluebird» → «Compartir»).
- Con la v552 en los dos equipos, en la hoja «Campañas» de una zona chica:
  1. toca «Revisar»;
  2. con un cliente de «Planes de pago 0 disponibles», el Bluebird toca el renglón; mira qué sale y que siga con el
     siguiente;
  3. un cliente con «Atraso $0» regresa desde Pago sugerido, y en la hoja sale en «Sin campaña» con su línea;
  4. si sale «no pertenece», la hoja dice «lo borré de tu cartera» y en Clientes ya no está.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | `DESDE_VERSION` a 552; `TOCAR_CERO_PLANES`, `AL_CORRIENTE_SIN_PLANES`, `Pantalla.SIN_PLANES_AVISO`, `sinAtraso`, `Fin.AL_CORRIENTE`, `Estado.ceroPlanes`; `pantalla`, `permitido`, `aceptables`, `adelante`, `actuar`, `regreso` y `textoFin` |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v552 |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | `BORRAR_NO_PORTAFOLIO`, `BORRADO`, `CUENTAN`, `leer`, `sePuedeAbrir`, `seGuarda`, `llego`, `aBorrar`, `borrado`, `noBorrado`, `LO_BORRE` y `noLoBorre` |
| `native-plugins/nucleo/java/…/CampanasZona.kt` | `TEXTO_AL_CORRIENTE`, `Fila.tocable` y `fila` |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | `sinPlanesAviso`, `sugerido(atraso)` y `alTocarCero`; `conCeroPlanesSeTocaDeTodosModos` (rehecha) y `conAtrasoEnCeroNoAbreLosPlanes` (nueva); `cadaPantallaSeReconoce`, `soloSeTocaLoDeLaLista`, `elPagoComprometido` y `elPedidoYLaRespuesta` |
| `native-plugins/nucleo/test/…/RevisionCampanasTest.kt` | `alCorrienteYNoPertenece` (nueva); `loQueQuedaDelDia` y `losTextos` |
| `native-plugins/nucleo/test/…/CampanasZonaTest.kt` | `alCorrienteYBorrados` (nueva); `losTextos` |
| `native-plugins/lector/java/…/RevisionCampanasCelular.kt` | Guarda también «al corriente» (`seGuarda`); `borrar` |
| `native-plugins/nativesheet/java/…/AccionesFicha.kt` | `borrarCliente`; `escribirCliente` con `conAvisos` y `alRechazar`, y devuelve el motivo |
| `native-plugins/cartera/java/…/CampanasGala.kt` | Un renglón con `tocable` en false no abre la ficha |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: el lector v552 y el borrado |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v552 |
| `PLAN-GALA.md` | §67: la v552, y los pasos del recorrido y lo que toca |
| `MAPA-DE-LA-APP.md` | Las filas de `cartera/`, `nativesheet/`, `lector/`, `CampanasZona` y la revisión de campañas |
| `herramientas/app-del-banco.md` | Lo que hace la revisión con «Planes de pago 0 disponibles» y con «Atraso $0»; los ids del aviso «no tiene planes», por confirmar |
| `CAMBIOS-v552.md` | Este archivo |
