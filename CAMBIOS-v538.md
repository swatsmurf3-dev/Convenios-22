# v538 · El Bluebird graba la app del banco

Angel (4-dic), después de la v537: «es posible hacer por ahora que la app de convenios analice toda esa información, es
decir que analice en qué ventana estoy, qué información hay etc etc, todo lo que hago en la aplicación del banco para
que así en un futuro puedas sugerir mejores ideas o implementaciones?». Y luego: «también necesito que analice los datos
de los clientes, para que sepas qué información trae o me brindan, es como los archivos que te mando… lo ideal es que
analice a detalle lo más posible para que sepas qué hay, cómo se usa y dónde está».

Lo acordado:
- grabar todo lo de la app del banco, salvo contraseñas y NIP, y de una tarjeta todo menos los últimos 4;
- en un nodo aparte de Firebase, por 30 días;
- con «Compartir» en Ajustes para mandármelo.

Lo analizo yo, fuera de la app, y lo que se aprenda va escrito a mano en un documento.

## Qué cambia para el gestor

### 1. El Bluebird graba lo que pasa en la app del banco

Mientras usas la app del banco en el Bluebird, el lector (el mismo que ya lee la barra de pasos) va guardando:

- **Cada pantalla, cada vez que cambia**, con todo lo que trae:
  - los textos, tal cual;
  - lo que dicen los botones y las cajas;
  - lo que está marcado o elegido;
  - dónde está cada cosa.

  Si la pantalla no cambió, no se graba otra vez.
- **Las ventanas que se abren**, con su nombre.
- **Lo que haces, con la hora:**
  - los toques, también los largos;
  - lo que escribes;
  - lo que eliges de una lista;
  - lo que deslizas.
- **La versión de la app del banco**, para saber de qué versión es cada cosa.

**Solo lee: nunca toca la app del banco.** Lo que el lector ya hacía tampoco cambia: leer la barra de pasos, «Mandar a la
PAX», «Pegar en la PAX» y lo que guarda en la ficha. La grabación va en su propio hilo, con la prioridad más baja, para
no quitarle tiempo.

### 2. Lo que NO se graba

- **Las contraseñas.** Lo escrito en una caja de contraseña ni siquiera sale del lector.
- **El NIP.** En una pantalla con contraseña o con un teclado de NIP (los diez dígitos para tocar), lo tecleado se
  guarda como `#` y los toques van sin detalle. Esto vale también para el toque que llega justo antes de que se lea la
  pantalla del teclado.
- **El número de una tarjeta**, salvo los últimos 4 (`••••••••••••1234`). El número de cliente y la CLABE no son
  tarjeta y se quedan.

### 3. Dónde se guarda

- **En Firebase, en el nodo nuevo `registroPax`**, aparte de `lecturaPax`. El celular baja `lecturaPax` entero y esto
  pesa megas.
- **Comprimido.** Se sube en partes de un minuto (o antes, si se junta mucho). Si no hay red, Firebase lo guarda y lo
  manda solo cuando vuelve.
- **Tope del día:** 10,000 pantallas o 15 MB comprimidos. Si llega, la fila lo dice.
- **Solo los últimos 30 días.** El Bluebird borra lo más viejo, una vez al día.
- **Nunca va al servidor de mensajes** ni al repo: trae datos de clientes.

**Hay que agregar la regla de `registroPax` en Firebase** (Realtime Database → Reglas), en el proyecto del gestor que
usa el Bluebird. El bloque completo está en `REGLAS-FIREBASE.txt`. Sin la regla no se pierde nada de lo demás, pero la
grabación no se guarda y la fila de Ajustes lo dice.

### 4. En el celular: Ajustes → «Lo que grabó el Bluebird»

Debajo de Permisos. Solo sale si el gestor tiene un Bluebird con el lector. Dice cómo va:

- «3 días · 1,240 pantallas · 4.8 MB · lo último: hoy 13:05.» con el botón **«Compartir»**.
- «Falta la regla «registroPax» en Firebase (Realtime Database → Reglas): …» si falta la regla.
- «En el Bluebird está la v534 de Conv·AU, que no graba la app del banco: …» si el Bluebird no está actualizado. Dice
  cómo actualizarlo: desde la v535, «Actualizar» en Hoy; antes, instalar el APK.
- «El Bluebird lleva 25 pantallas hoy; todavía no llega nada a Firebase.» o «El Bluebird está listo para grabar: se ve
  aquí en cuanto uses la app del banco.»

**«Compartir»:**
- junta lo grabado en uno o más `.txt` (`registro-app-del-banco-AAAA-MM-DD-N.txt`);
- abre el menú de Android para mandarlos: WhatsApp, Drive, correo.

Esos archivos son los que me mandas para analizarlos.

**El Bluebird sí necesita la v538.** El lector pasa a `BUILD_LECTOR` v538. Si el Bluebird ya tiene la v535 o más, basta
con abrir Convenios ahí y tocar «Actualizar» en Hoy. El celular también necesita la v538 para la fila de Ajustes.

## Interruptores

| Interruptor | Qué apaga |
|---|---|
| `Gala.GRABAR_PAX` | Todo: el lector no pide los avisos de toques y escritura, no graba nada y la fila de Ajustes no sale. Queda como en la v537. El paso del manifest y la regla de Firebase no hacen nada por sí solos |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `GrabadoraPax` (nucleo, JUnit) | Todo lo que se decide. Qué se graba de cada nodo y de cada evento. Cuándo una pantalla es de contraseña o de NIP (teclado: diez dígitos tocables, en tres columnas o una fila; una lista de números no cuenta). Cómo se enmascara una tarjeta (13 a 19 dígitos, del 2 al 6 al inicio, Luhn, en un bloque o en grupos de 4 o 4-6-5). Las partes (unos 200,000 caracteres o un minuto), el gzip y el Base64, la subida, los días que se borran, la fila del celular, sus textos y el archivo de «Compartir». Ningún texto sale vacío |
| `GrabadoraPax` · formato | Por renglón, un JSON. `i` es el inicio de cada parte (versión del lector, app del banco y su versión). `e` es la forma de una pantalla: el esqueleto, una vez al día por forma, con cada nodo (profundidad, clase, id, banderas y caja). `p` es cada pantalla: sus textos, lo que cambia (marcado, elegido, foco, desactivado) y las cajas que se movieron. `v` son las ventanas; `t`, `x`, `s` y `d`, los toques, lo escrito, lo elegido y lo deslizado (uno por segundo por lista). El encabezado de cada `.txt` lo explica |
| `LectorBanco` (lector) | Al prenderse, con `Gala.GRABAR_PAX`, pide además los avisos de toques, escritura, selección y deslizar, y los ids de las vistas. Esos avisos van directo a la grabadora. Al leer una pantalla de la app del banco, copia sus nodos a la vez que saca sus textos (`textosGrabando`, la misma salida que `textos`). Nunca copia el texto de una caja de contraseña |
| `GrabadoraBluebird` (lector) | Su hilo («GrabadoraPax», prioridad mínima). Junta, comprime y sube cada parte en un solo update: la parte, la cuenta del día con sumas del servidor y lo último. Revisa cada 5 s lo que ya tiene su tiempo. Una vez al día borra lo de más de 30 días. Lee la versión de la app del banco. El latido del lector (`lecturaPax/lector/gr`) lleva cómo va y el último error |
| `GalaEstado` | `paxPaquete`: la app del banco que el lector ya reconoció. Así graba desde la primera pantalla al prenderse, sin esperar a reconocerla otra vez |
| `GrabadoPaxNube` (lector, en el celular) | La fila de Ajustes. Lee `registroPax/info` y `registroPax/dias` (cada minuto como mucho, y solo si hay un lector). «Compartir»: en su hilo, baja las partes de cada día, escribe los `.txt` en la caché (`compartir/`, por el FileProvider) y abre el menú de Android |
| `AjustesNativos` · `AjustesGala` | La fila debajo de Permisos, su ícono (`gala_ic_grabado`) y el botón. Se repinta si llega algo nuevo con Ajustes abierto |
| `build-apk.yml` | Paso «Declarar la app del banco para leer su versión (v538)»: `<queries>` con el paquete de la app del banco (desde Android 11 no se ve sin eso). El FileProvider gana la carpeta `compartir/` de la caché |
| `herramientas/registro-pax.py` | Abre los `.txt` (`python3 -I herramientas/registro-pax.py ARCHIVOS… --salida CARPETA`). Escribe `renglones.jsonl`, `pantallas.txt` (cada pantalla armada con su esqueleto y lo que hizo el gestor entre una y otra) y `resumen.txt` (por día, las ventanas, lo más tocado y los textos más vistos). Lo que sale no va al repo |

## Cómo se comprobó

- **JUnit:** `GrabadoraPaxTest`, nueva, con 22 pruebas:
  - el esqueleto va una vez al día y no se graba sin día;
  - los eventos llevan su hora;
  - contraseñas: el texto no sale;
  - teclado de NIP, también con el toque que llega antes de la pantalla y con el teclado en dos niveles;
  - una lista de números no es teclado;
  - tarjetas: solo los últimos 4; la CLABE y el número de cliente se quedan;
  - el tope del texto;
  - gzip y Base64 contra los de Java;
  - partes por tamaño y por tiempo, y lo pendiente que sale;
  - el tope del día y un deslizar por segundo;
  - fechas contra `java.time`;
  - los 30 días;
  - la subida y el latido;
  - la fila y sus textos (ninguno vacío);
  - el archivo de «Compartir» y su firma.
- **De punta a punta:** lo que escribe el Kotlin de verdad (gzip, Base64, renglones con acentos y Ñ) lo abre
  `registro-pax.py` y arma las pantallas con su esqueleto.
- **`herramientas/compilar-local.py`:** todo en verde en 5,6 min. Pasan las 736 pruebas de Kotlin (714 antes más
  las 22 nuevas) en `testReleaseUnitTest`, sin fallas. En el APK:
  - `aapt2` confirma `versionName='v538'` sin `application-debuggable`;
  - el manifest trae el `<queries>` con la app del banco (`com.bancoazteca.cobranzamovil`);
  - el FileProvider de la cámara trae la carpeta `compartir/`;
  - `apksigner` da la misma huella SHA-256 que el keystore y que la v537 (`db692ae7…3b108`).
- **Los validadores sueltos:**
  - `balance-kotlin.py` sobre cada `.kt` que cambió;
  - `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
    `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py` y `sol-gala.py`;
  - `pasos-del-ci.py`, el YAML del workflow y el XML del ícono nuevo;
  - `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

Lo que solo se ve en los equipos:
- la regla de `registroPax` publicada en Firebase;
- el Bluebird con la v538 y unas pantallas de la app del banco;
- en el celular, la fila de Ajustes con sus números y «Compartir» con los `.txt`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/GrabadoraPax.kt` | Nuevo: qué se graba, el formato, las partes, la subida, los 30 días, la fila y el archivo |
| `native-plugins/nucleo/test/…/GrabadoraPaxTest.kt` | Nuevo, 22 pruebas |
| `native-plugins/lector/java/…/GrabadoraBluebird.kt` | Nuevo: el hilo de la grabación y la subida a `registroPax` |
| `native-plugins/lector/java/…/GrabadoPaxNube.kt` | Nuevo: la fila del celular y «Compartir» |
| `native-plugins/lector/java/…/LectorBanco.kt` | Pide los avisos de lo que hace el gestor, copia los nodos de la pantalla y se los pasa a la grabadora. El latido lleva cómo va |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v538 |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `GRABAR_PAX` |
| `native-plugins/gala/java/…/GalaEstado.kt` | `paxPaquete`, `anotarPaxPaquete` |
| `native-plugins/gala/res/drawable/gala_ic_grabado.xml` | Nuevo: el ícono de la fila |
| `native-plugins/ajustes/java/…/AjustesNativos.kt` · `AjustesGala.kt` | La fila «Lo que grabó el Bluebird», su ícono, su botón y su repintado |
| `.github/workflows/build-apk.yml` | Paso «Declarar la app del banco para leer su versión (v538)»; carpeta `compartir/` en el FileProvider |
| `herramientas/registro-pax.py` | Nuevo: abre los `.txt` |
| `REGLAS-FIREBASE.txt` | La regla de `registroPax` (doce nodos) y qué pasa si falta |
| `CLAUDE.md` | §10: `registroPax` |
| `PLAN-GALA.md` | §63 |
| `MAPA-DE-LA-APP.md` | El nodo, las piezas nuevas, el interruptor y la herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v538 |
