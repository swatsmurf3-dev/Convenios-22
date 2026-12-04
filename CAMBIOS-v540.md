# v540 · «Compartir» con copia en Descargas y la versión nueva al abrir la app

Angel (4-dic), con el botón «Compartir» de «Lo que grabó el Bluebird»: «trate de usar Mt manager ya que me da la opción
de "localizar su ubicación" Pero no hace nada, trate de enviarme lo por Whatsapp Pero abre WhatsApp y solo se queda
cargando, trate de seleccionar compartir con Claude y dio error también». Y después: «añade la revisión de las
actualizaciones, que revise cada que reinicio la app».

## Qué cambia para el gestor

**«Compartir» deja una copia en Descargas › Convenios**
- Al tocar «Compartir», los archivos se copian a la carpeta **Descargas › Convenios** del teléfono, y el menú de Android
  comparte esa copia.
- Encima del menú sale un aviso: «Quedó una copia en Descargas › Convenios (1 archivo).». Si no quedó, el aviso dice en
  qué paso falló y por qué.
- **Si una app no abre el archivo desde el menú, se adjunta desde esa carpeta** con su botón de adjuntar (el clip de
  WhatsApp, el de Claude) o se busca con un explorador como MT Manager (`Download/Convenios`).
- Cada «Compartir» borra la copia anterior y deja la nueva. **La copia trae datos de clientes** (lo que se vio en la app
  del banco): si ya la mandaste y no la necesitas, se puede borrar de la carpeta.
- Además, el menú anuncia cada archivo como **texto**. Con la v538 lo anunciaba de dos formas: como texto y como «lista de
  direcciones». No se pudo probar aquí si eso era lo que trababa a WhatsApp y a Claude. Por eso va también la copia: con
  ella el archivo se puede adjuntar aunque una app no lo abra desde el menú.
- En Android 9 o anterior no queda copia (pediría un permiso) y se comparte como antes; el aviso lo dice.

**La versión nueva se busca cada vez que abres la app**
- Cerrar la app y abrirla otra vez pregunta en ese momento si hay versión nueva. Antes preguntaba como mucho cada
  30 minutos.
- **Por qué no salía en el Bluebird:** el lector del banco mantiene viva la app aunque la cierres. El reloj de los
  30 minutos no se ponía en cero al cerrar y abrir, y la versión nueva tardaba hasta media hora en salir.
- Al volver a la app sin haberla cerrado (desde Inicio o Recientes) sigue el tope de 30 minutos.
- Nunca pregunta a media descarga ni a media instalación.
- **Esta vez el Bluebird todavía puede tardar** hasta media hora en enseñar la v540: la v539 no tiene este cambio. Desde
  la v540, cada vez que abras la app.

**Hay que actualizar el celular.** El Bluebird no la necesita para grabar (`BUILD_LECTOR` sigue en v539), pero conviene
ponerla para que las siguientes versiones le salgan al abrir la app.

## Interruptores

| Interruptor | Qué apaga |
|---|---|
| `Gala.COPIA_DESCARGAS` | La copia en Descargas y su aviso: se comparte desde la caché, como en la v539 (el tipo corregido se queda) |
| `Gala.REVISAR_AL_ABRIR` | Preguntar al abrir la app otra vez: siempre el tope de 30 minutos, como en la v539 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `GrabadoraPax` (nucleo) | `PREFIJO_ARCHIVO`, `CARPETA_DESCARGAS`, `TIPO_ARCHIVO` y los avisos `avisoCopia`, `avisoSinCopia` y `AVISO_SIN_COPIA_ANDROID`. El de la copia es corto: desde Android 12 un aviso flotante solo enseña dos renglones |
| `GrabadoPaxNube.aDescargas` (lector) | Con MediaStore (Android 10 o más, sin permiso): borra la copia anterior (`Download/Convenios/`, nombre `registro-app-del-banco-*`; Android solo deja borrar las de la app), crea cada archivo pendiente, lo copia y lo suelta. Si algo falla, borra lo que alcanzó a crear, lo anota en la traza y se comparte desde la caché |
| `GrabadoPaxNube.mandar` · `abrirMenu` | El ClipData con `text/plain`, igual que el intent (antes `ClipData.newRawUri`: `text/uri-list`). Comparte la copia; si con ella el menú no abre, los archivos de la caché por el FileProvider |
| `GrabadoPaxNube.flotante` | El aviso sobre el menú (la barra de Ajustes queda detrás de él) |
| `Actualizacion.tocaRevisar` (nucleo) | Con `abrioLaApp`, toca sin esperar los 30 min ni los 5 de un fallo; nunca a media descarga o instalación |
| `ActualizarApp` (gala) | `alAbrirLaApp` prende `abrioLaApp` (el proceso que nace ya lo trae). Se apaga con una respuesta o con un fallo que cuenta: si la sesión todavía no está lista, espera a la siguiente vez que se vea Hoy |
| `ArranqueNativo.alCrearMain` (shell) | Al nacer una MainActivity (abrir la app otra vez) llama a `ActualizarApp.alAbrirLaApp`. La recreada por configuración no cuenta |

## Cómo se comprobó

- **JUnit:** una prueba nueva en cada lado.
  - `GrabadoraPaxTest` (24): el aviso de la copia con 1 y con varios archivos, el de cuando no quedó, que el nombre y
    el tipo casen, la carpeta y el prefijo con que se borra la anterior.
  - `ActualizacionTest` (8): al abrir la app otra vez pregunta aunque falte para los 30 min, también tras un fallo, y
    nunca a media descarga o instalación.
- **`herramientas/compilar-local.py`:** todo en verde en 5,5 min. Pasan las 739 pruebas de Kotlin (737 antes más las
  dos nuevas) en `testReleaseUnitTest`, sin fallas. En el APK:
  - `aapt2` confirma `versionName='v540'` sin `application-debuggable`;
  - `apksigner` da la misma huella SHA-256 que la v539 (`db692ae7…3b108`).
- **La primera vuelta de `compilar-local.py` salió roja en `sin-webview.mjs`**, que vigila la forma de `alCrearMain`
  (v425): el aviso a `ActualizarApp` estaba entre dos renglones que van juntos. Ahora va después de
  `reiniciarParaMainNueva()` (la MainActivity nueva) y, sin `REABRIR_AL_VOLVER`, en su `else`. La segunda vuelta, en verde.
- **Los validadores sueltos:**
  - `balance-kotlin.py` sobre cada `.kt` que cambió;
  - `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
    `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py` y `pasos-del-ci.py`;
  - el YAML del workflow y `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**Lo que no se pudo probar aquí:** el menú de compartir con WhatsApp, MT Manager y Claude en el teléfono, y la
actualización al abrir la app en el Bluebird. En los equipos:
- en el celular, «Compartir»: el aviso sobre el menú, y la carpeta Descargas › Convenios con el archivo;
- en el Bluebird ya con la v540, la próxima versión: cerrar la app por completo y abrirla.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/GrabadoraPax.kt` | El prefijo, la carpeta, el tipo y los avisos de la copia |
| `native-plugins/nucleo/test/…/GrabadoraPaxTest.kt` | La prueba de la copia |
| `native-plugins/lector/java/…/GrabadoPaxNube.kt` | La copia en Descargas, el ClipData con el tipo del archivo, el respaldo y el aviso flotante |
| `native-plugins/nucleo/java/…/Actualizacion.kt` | `tocaRevisar` con `abrioLaApp` |
| `native-plugins/nucleo/test/…/ActualizacionTest.kt` | La prueba de abrir la app otra vez |
| `native-plugins/gala/java/…/ActualizarApp.kt` | `alAbrirLaApp` y cuándo se apaga |
| `native-plugins/gala/java/…/Gala.kt` | `COPIA_DESCARGAS` y `REVISAR_AL_ABRIR` |
| `native-plugins/shell/java/…/ArranqueNativo.kt` | Avisa a `ActualizarApp` al nacer una MainActivity |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | Comentario |
| `CLAUDE.md` | §10: la copia de «Compartir» en Descargas también trae datos de clientes |
| `PLAN-GALA.md` | §65 |
| `MAPA-DE-LA-APP.md` | La copia en Descargas y la revisión al abrir la app |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v540 |
