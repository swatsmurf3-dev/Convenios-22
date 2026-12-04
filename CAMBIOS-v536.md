# v536 · Lo del Bluebird se guarda y se ve en la ficha, y la app más ágil

Angel (4-dic): «por ahora no quiero cosas nuevas, pero me gustaría saber sugerencias tuyas de cómo hacer aún más ágil
lo que ya hace la app». Después: «No quiero nada del generador de mensajes… Dame cosas diferentes». De las cuatro
sugerencias: «Haz todos esos arreglos y otra cosa que ocupo».

Lo que ocupa, con la foto de la caja «DEL BLUEBIRD · 20:42»: «esa información no sé si se guarde, ya que no hay un
apartado en la ficha donde muestre esa información, si tiene campaña etc. Pero eso lleva a otro problema: si le añado
más apartados a la ficha del cliente se va a saturar».

## Qué cambia para el gestor

### 1. Lo del banco, en una sola tarjeta (lo que pidió)

- **Lo que leyó el Bluebird se ve en la ficha también después de la lectura.** Sale en la misma caja donde salía «DEL
  BLUEBIRD», debajo de la tarjeta del número:
  - arriba, «Del banco · 4 dic · hoy» (de cuándo son las cifras);
  - las cifras en columnas;
  - las demás que leyó (atraso, moratorios, para liquidar, pago semanal);
  - la campaña con sus planes y el día en que se leyó;
  - el último abono;
  - un aviso en ámbar si las cifras ya no sirven o si la campaña tiene una semana o más.
- **No es un apartado más.** «Del banco», que salía más abajo, ya no sale: las dos tarjetas se juntaron en una.
- **Durante la lectura**, la caja se ve como siempre, en vivo, y ahora también con el último abono.
- **Para eso la lectura guarda en el cliente lo que no tenía dónde quedarse:**
  - las demás cifras (`cifrasPax`);
  - la campaña (`campanaPax`), o que el banco dijo que no tiene planes.

  No viajan al servidor de mensajes.
- **Las demás cifras solo se ven si son de esas mismas cifras.** Si el banco o el gestor escriben cifras nuevas, dejan
  de verse solas, sin enseñar algo que ya no corresponde.
- **Si solo se leyó la campaña** (sin abrir «Pago sugerido»), la caja lo dice: «La campaña quedó guardada en el
  cliente. Para guardar las cifras, abre también Pago sugerido en el Bluebird.»

### 2. Lo que lee el Bluebird se guarda aunque la ficha no esté a la vista

- **Antes, solo con la ficha abierta.** Hasta la v535, con la pantalla apagada, la ficha cerrada o el celular en
  WhatsApp, lo que leía el Bluebird no llegaba al cliente.
- **Ahora el celular sigue esa lectura aunque cierres la ficha.** Empieza al tocar «Leer de la PAX» o «Mandar a la
  PAX» y guarda lo que el Bluebird lea **en los primeros 5 minutos**.
- **Más estricto sin la ficha a la vista.** Las pantallas de cifras del banco no dicen de quién son. En la primera
  pantalla con cifras distintas de las ya vistas, deja de tomar: puede ser otro cliente.
- **Abrir la ficha de otro cliente lo detiene.** También se detiene si la sesión pasa a otro cliente o pasada una hora.
- **Lo que cambies a mano se queda.** Cada pantalla leída se guarda una sola vez. Antes, con la ficha abierta, cada
  repintado volvía a escribir las cifras durante los 15 minutos de la lectura y pisaba lo que el gestor corrigiera.

### 3. «Pegar en la PAX» a la primera

La misma receta que la v534 le dio a «Mandar a la PAX»:
- **Al tocar,** si Firebase está desconectado (el celular venía dormido) se reconecta ya.
- **A los 4 s,** si no confirmó el pedido y dice estar conectado, la conexión se quedó colgada y se reconecta.
- **A los 8 s ya no se rinde.** El aviso dice «El texto ya salió de tu celular; el Bluebird todavía no lo toma (lo
  último que supe de él: 19:22). Sigo esperando…». Espera hasta 30 s.
- **Al final dice dónde se quedó:**
  - «El texto no salió de tu celular en 30 s: no hay conexión con Firebase…»;
  - o «El texto salió, pero el Bluebird no lo tomó en 30 s…».
- **Si Firebase rechaza el pedido,** se dice en el acto con su motivo.
- **Con un Bluebird que no sabe pegar,** a los 8 s, como antes.

### 4. Volver donde ibas cuando Android cierra la app

Con la ficha abierta te vas a WhatsApp o a una llamada, y Android cierra Convenios en segundo plano por falta de
memoria. Hasta la v535, al volver salían los 5,85 s de la intro, luego Hoy, y había que buscar al cliente otra vez.

Ahora:
- **Entra directo, sin la intro.** No abriste la app: venías de vuelta.
- **La ficha que tenías abierta se vuelve a abrir sola** sobre Hoy.

Al abrir la app desde el ícono, la intro sale como siempre.

### 5. La pantalla ya no se traba con cada cambio de la cartera

- **Antes:** cada cobro, cada mensaje enviado, cada cifra guardada o un cambio desde otro teléfono hacía que la app
  volviera a armar los 300+ clientes en el hilo que dibuja la pantalla.
- **Ahora se arman aparte.** En la pantalla solo queda repintar Hoy, Cartera y los avisos, como antes.
- **Cuánto tarda cada parte** sale en Ajustes → Permisos, debajo de «Clientes leídos»: «Lectura de clientes: fuera de
  la pantalla 42 ms (máx. 120) · en la pantalla 8 ms (máx. 30) · 15 lecturas». Si «en la pantalla» sale alto, lo que
  sigue es mover también el armado de Hoy.

**El Bluebird no necesita la v536.** El lector no cambió (`BUILD_LECTOR` sigue en v534) y la ficha no pedirá
actualizarlo. Se puede instalar ahí igual, con el renglón de Hoy.

## Interruptores

Cada uno en false deja esa parte exactamente como en la v535.

| Interruptor | Qué apaga |
|---|---|
| `Gala.TARJETA_DEL_BANCO` | La tarjeta fuera de la lectura y guardar `cifrasPax` y `campanaPax`. «Del banco» vuelve abajo |
| `Gala.GUARDAR_EN_FONDO` | Guardar sin la ficha. Con la ficha, cada repintado vuelve a escribir lo que cambió |
| `Gala.PEGAR_RECONECTAR` | Reconectar y esperar más en «Pegar en la PAX». A los 8 s se rinde |
| `ArranqueNativo.VOLVER_DONDE_IBA` | Al volver tras un cierre de Android: intro, sesión, Hoy |
| `Gala.CARTERA_EN_FONDO` | Todo en el hilo de la pantalla, en cada cambio. Huellas y resumen calculados en cada lectura |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `LecturaPax.juntarEnFondo` (nucleo) | Lo de la sesión de ese cliente en sus primeros `FONDO_MS` (5 min, por la hora del servidor). Se corta en la primera pantalla con requerido, sugerido, atraso, moratorios o liquidar distintos de los ya vistos |
| `LecturaPax.MarcaGuardado`, `hayQueGuardar` | Hasta qué pantalla se guardó cada sesión. La ficha y el fondo comparten la marca: lo de la sesión se escribe una vez por pantalla nueva |
| `LecturaPax.aGuardar(…, extras)` | Además del requerido y el sugerido: `cifrasPax {f, r, atraso, moratorios, liquidar, semanal}` (las que se leyeron) y `campanaPax {f, planes: [{n, t, i, s, p}]}` o `{f, sin: true}`. Nunca la promoción ni el «para» del plan. Un plan con el nombre de otro cliente no se guarda. Solo escribe lo que cambia: compara listas y mapas a fondo, como los devuelve Firebase |
| `GuardarLectura` (lector) | La escritura, venga de la ficha o del fondo. Al tocar Leer o Mandar, `vigilar` escucha `lecturaPax` en este celular. También anota la campaña en la oferta recordada (v514) |
| `TarjetaBanco` (nucleo) | Arma la tarjeta: rótulo con fecha y edad, cifras en columnas, demás cifras (solo si su `f` y su `r` son los de las cifras de ahora), campaña con su fecha, nota, último abono y aviso. Ningún texto vacío |
| `FichaLecturaGala` · `sheet_cliente_gala.xml` | Pinta la tarjeta en `fgLecturaCaja`, con la fila de columnas `fgBancoFila`, `fgBancoAbono` y `fgBancoAviso`. `FichaConsultaVista` ya no pinta su «Del banco» (`bancoArriba`) |
| `FichaConsulta.SOLO_EN_EL_TELEFONO` | `cifrasPax` y `campanaPax` se suman a `sabes` y `referencias`: no salen al servidor de mensajes |
| `PegarPax` · `PegarPaxActivity` | La espera larga (`alVencer`, `sigoEsperando`, `noLoTomo`), con los tiempos de `PaxBluebird` |
| `ArranqueNativo.deVuelta`, `anotarFichaRestaurada` | `ClienteSheet` anota su cliente al autocerrarse restaurada (la hoja zombi de la v419). `relanzarSiRestauradaSinApp` lo lleva en el intent de la app relanzada. Esa app se salta la intro y, 600 ms después de abrir Hoy, abre la ficha con `ShellNav.fichaDirecta`. Una vez por proceso. El resultado sale en el diagnóstico (`arranque.vuelta`) |
| `FirebaseNativeBridge` (`armarEnFondo`, `entregar`, `huellasAlDia`) | `onDataChange` deja la foto. Un hilo propio arma `clientesHoy` y `clientesCrudos`; si llegan varias seguidas, solo la más nueva. La entrega vuelve al hilo principal y no entrega fotos del gestor anterior. Huellas y resumen del espejo se calculan al pedirlos, una vez por foto |
| `DiagnosticoNativo` | «Lectura de clientes» en Ajustes → Permisos |

## Cómo se comprobó

- **JUnit:**
  - `TarjetaBancoTest`, nueva, 5 pruebas:
    - lo leído hoy se ve en la ficha;
    - las demás cifras solo si son de esas cifras;
    - la campaña con su fecha;
    - como «Del banco» sin lo del Bluebird;
    - ningún texto vacío.
  - `LecturaPaxTest`, 2 pruebas nuevas. `loDemasTambienSeGuarda` cubre:
    - las demás cifras;
    - igualdad a fondo con los tipos que devuelve Firebase (`HashMap`, `Double`, lista guardada como mapa de índices);
    - el plan de otro cliente;
    - «sin planes»;
    - la campaña sola;
    - lo que dice la caja;
    - borrar `cifrasPax` cuando ya no aplica;
    - leer lo guardado;
    - que no viaja al servidor.

    `enFondoSoloLoDeEseCliente` cubre:
    - la ventana de 5 minutos;
    - el corte en la cifra que no cuadra;
    - otra sesión;
    - la marca.
  - `PegarPaxTest`, 2 pruebas nuevas:
    - cuándo seguir esperando y cuándo rendirse (Bluebird viejo, sin latido, interruptor apagado);
    - los avisos de la espera con y sin confirmación.
- **`herramientas/compilar-local.py`:** los mismos pasos que el CI (validadores de Kotlin y XML, pruebas JUnit y la
  compilación del APK). Todo en verde en 5,8 min: el APK compila y pasan las 710 pruebas de Kotlin sin fallas (701
  antes, más las 9 nuevas). `aapt` confirma `versionName='v536'` en el APK.
- **Los validadores sueltos:** XML bien formado (271 archivos), `referencias-xml.py`, `referencias-kotlin.py`,
  `hilos.py`, `ciclo-de-vida.py`.
- **`balance-kotlin.py`** sobre cada `.kt` tocado, `silencios.py` y `node --check` de `www/ia-mensajes.js` y `www/sw.js`.
- **Las reglas de Firebase** no cambian: `clientes` ya acepta los campos nuevos.

Lo que solo se ve en los equipos:
- **Guardar sin la ficha:** tocar «Leer de la PAX», cerrar la ficha y leer en el Bluebird.
- **Volver donde ibas:** en Opciones de desarrollador, «Límite de procesos en segundo plano» → «Sin procesos en segundo
  plano». Con una ficha abierta, ir a WhatsApp y volver.
- **La lectura en otro hilo:** el número de Ajustes → Permisos después de cobrar.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `PEGAR_RECONECTAR`, `GUARDAR_EN_FONDO`, `TARJETA_DEL_BANCO` y `CARTERA_EN_FONDO` |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `juntarEnFondo`, la marca de lo guardado, `cifrasPax`, `campanaPax`, `aGuardar` con lo demás, `estadoGuardado`, igualdad a fondo |
| `native-plugins/nucleo/java/…/TarjetaBanco.kt` | Nuevo: la tarjeta «Del banco» |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `SOLO_EN_EL_TELEFONO` con los dos campos; `fechaValida`, `fechaCorta`, `edadDe` |
| `native-plugins/nucleo/java/…/PegarPax.kt` · `PaxBluebird.kt` | La espera larga de «Pegar en la PAX»; `ultimaSenal` pública |
| `native-plugins/lector/java/…/GuardarLectura.kt` | Nuevo: guardar con la ficha o sin ella |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | `pedirPegado` avisa cuando Firebase confirma o rechaza |
| `native-plugins/lector/java/…/PegarPaxActivity.kt` | Reconectar y esperar más |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` · `res/layout/sheet_cliente_gala.xml` | La tarjeta; guarda por `GuardarLectura`; vigila la sesión al tocar Leer o Mandar |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` · `FichaHojaGala.kt` | Sin el «Del banco» de abajo con la tarjeta; la tarjeta se repinta al cambiar el cliente |
| `native-plugins/nativesheet/java/…/ClienteSheet.kt` | Anota su cliente al autocerrarse restaurada |
| `native-plugins/shell/java/…/ArranqueNativo.kt` | `VOLVER_DONDE_IBA`: sin intro y con la ficha al volver |
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | La cartera en su hilo; huellas al pedirlas; la medición |
| `native-plugins/ajustes/java/…/DiagnosticoNativo.kt` | «Lectura de clientes» |
| `native-plugins/nucleo/test/…/TarjetaBancoTest.kt` | Nuevo, 5 pruebas |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` · `PegarPaxTest.kt` | 2 y 2 pruebas nuevas |
| `herramientas/archivos-del-banco.md` | `cifrasPax` y `campanaPax`: la carga del banco no los toca |
| `PLAN-GALA.md` | §61 |
| `MAPA-DE-LA-APP.md` | Las piezas nuevas y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v536 |
