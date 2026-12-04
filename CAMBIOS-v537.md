# v537 · El APK de versión final, la batería sin restricciones y menos trabajo en la pantalla

Angel (4-dic), después de la v536: «¿Qué más recomendaciones puedes darme para agilizar lo que ya hace la
aplicación?». De las tres recomendaciones: «Hazlas todas de una vez».

## Qué cambia para el gestor

### 1. La app corre como versión final

- **Hasta la v536, cada APK salía como versión de depuración.** Así era cada uno que se instalaba, en el celular y
  en el Bluebird. A una app de depuración Android no le aplica sus optimizaciones: no usa código compilado y la corre
  siempre por el camino lento.
- **Desde la v537 sale como versión final.** Lo que hace la app no cambia. Android la corre más rápido: el arranque,
  Hoy, Clientes, la ficha y el lector. La mejora completa llega después de la primera noche con el teléfono
  cargando: es cuando Android compila lo que más se usa.
- **Se instala encima, como siempre.** Es la misma llave, así que no se borra nada y la actualización automática
  (v535) sigue igual.

### 2. La batería sin restricciones

- **Con restricciones de batería, Android puede cerrar la app en segundo plano**, por ejemplo mientras estás en
  WhatsApp o en una llamada. Al volver, la app arranca de cero. La v536 te regresa a la ficha, pero ese arranque
  tarda.
- **La app lo pide una vez, sola.** Al abrir Hoy, después de un segundo y medio, sale el aviso de Android que
  pregunta si Convenios puede ejecutarse siempre en segundo plano: toca «Permitir». Si dices que no, no vuelve a
  preguntar.
- **En Ajustes, debajo de Permisos, la fila «Batería sin restricciones» dice cómo está:**
  - «Sin restricciones: Android no la cierra para ahorrar batería.»
  - «Con restricciones: Android puede cerrarla en segundo plano y al volver arranca de cero.» Esta trae el botón
    «Quitar restricción», que abre el aviso de Android. Si el teléfono no lo trae, abre la lista de batería; si
    tampoco, la ficha de la app en los ajustes del teléfono.
  - En Xiaomi, Redmi y POCO, además: «En Xiaomi, además, ponle el candado en Recientes.»
- **Al volver del aviso, la fila se repinta sola.**

### 3. Menos trabajo en la pantalla con cada cambio de la cartera

La v536 sacó de la pantalla el armado de los 300+ clientes. Quedaban dos trabajos que el hilo que dibuja la pantalla
seguía haciendo con cada cobro o cambio:

- **Los avisos de las 8:00 y las 20:00.**
  - Antes recorrían la cartera entera para reprogramarse.
  - Ahora se deciden en su propio hilo. Si llegan varios cambios seguidos, se hace una sola vez, con el más nuevo.
- **Clientes, si está abierta.**
  - Antes leía sus grupos (un JSON con todos los clientes) en la pantalla.
  - Ahora los lee el hilo que prepara su repintado; a la pantalla solo le queda pintarlos.

Cuánto tarda cada parte sale en Ajustes → Permisos, debajo de «Lectura de clientes». Por ejemplo:
- «Avisos con cada lectura: en su hilo, 35 ms (máx. 90) · 12 veces»
- «Clientes con cada cambio: leer 20 ms fuera de la pantalla (máx. 60) · en la pantalla 15 ms (máx. 40) · 4 veces»

**El Bluebird no necesita la v537.** El lector no cambió (`BUILD_LECTOR` sigue en v534). Si la instalas ahí, también
corre como versión final y, al abrir Hoy, pide la batería una vez, como en el celular.

## Interruptores

Cada uno en false deja esa parte exactamente como en la v536.

| Interruptor | Qué apaga |
|---|---|
| `VERSION_FINAL` (paso «Versión final del APK (v537)» de `build-apk.yml`) | La versión final: el APK vuelve a salir de `assembleDebug` y las pruebas corren en `testDebugUnitTest` |
| `Gala.PEDIR_BATERIA` | La petición al abrir Hoy y la fila de Ajustes. El permiso queda en el manifest, pero no hace nada por sí solo |
| `Gala.CAMBIOS_EN_FONDO` | Los avisos y la lectura de Clientes vuelven al hilo de la pantalla con cada cambio |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `build-apk.yml` · «Versión final del APK (v537)» | Agrega a `build.gradle` el tipo `release` firmado con `signingConfigs.debug` (la llave del paso de firma). Lleva `debuggable false`, va sin R8 (`minifyEnabled false`, `shrinkResources false`) y sin lintVital (`checkReleaseBuilds = false`). Escribe `release` o `debug` en `android/tipo-de-apk.txt`, que leen las pruebas, la compilación, el renombrado y la verificación |
| `build-apk.yml` · «Verificar integridad del APK» | Antes solo imprimía las dos huellas. Ahora detiene la publicación si la huella del APK no es la del keystore (`keytool`) o si una versión final salió de depuración (`aapt2 dump badging`) |
| `build-apk.yml` · «Declarar el permiso de batería en el manifest» | `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`: un permiso normal, que no se concede aparte. Sin él, el aviso de Android no abre |
| `BateriaApp` (nucleo) | La regla y los textos. Se pide sola solo si Android dice que está restringida y nunca se pidió. La fila lleva su estado, y el botón solo si sigue restringida. En Xiaomi añade el candado. Al tocar el botón da un aviso, con el error si nada se abrió. Ningún texto sale vacío |
| `GalaBateria` (gala) | Lo de Android: `PowerManager.isIgnoringBatteryOptimizations` y el aviso (`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`); de respaldo, la lista y la ficha de la app |
| `GalaEstado` | Recuerda que ya se pidió sola. No guarda la respuesta: esa se le pregunta a Android cada vez |
| `HoyPantallaGala` | A 1,5 s de reanudar Hoy, si sigue al frente, llama a `GalaBateria.pedirUnaVez`. Si antes se abre otra pantalla (como la ficha al volver), espera a la siguiente vez |
| `AjustesNativos` · `AjustesGala` | La fila debajo de Permisos (junto a la de la agenda), su ícono ámbar (`gala_ic_bateria`) y el botón. Al volver a Ajustes se repinta si cambió |
| `AvisosNativos` | `alLeerClientes` deja la decisión en su hilo (`AvisosNativos`, prioridad mínima); las que llegan mientras espera se juntan. El aviso a JS del traspaso sigue saliendo del hilo principal. Mide con `resumenLectura` |
| `CarteraSheet` | Si `actualizarSiEstaAbierta` llega fuera del hilo principal, lee ahí los grupos (`Leido`) y al principal solo pasa lo leído (`aplicarLeido`). Si llega del principal, como antes. Mide con `resumenLectura` |
| `FirebaseNativeBridge.resumenLectura` · `DiagnosticoNativo` | Las dos líneas nuevas en Ajustes → Permisos |

## Cómo se comprobó

- **JUnit:** `BateriaAppTest`, nueva, con 4 pruebas:
  - se pide una sola vez y solo si está restringida;
  - la fila dice cómo está y solo trae botón si está restringida;
  - en Xiaomi también sale el candado;
  - ningún texto sale vacío.
- **`herramientas/compilar-local.py`, dos veces:**
  - Solo con el cambio del workflow: verde en 7,5 min, con las 710 pruebas sobre la versión final.
  - Con todo: verde en 6,1 min. Pasan las 714 pruebas de Kotlin (710 antes más las 4 nuevas) en
    `testReleaseUnitTest`, sin fallas.
  - En el APK:
    - `aapt2` confirma `versionName='v537'`, que no trae `application-debuggable` y que declara
      `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`;
    - `apksigner` da la misma huella SHA-256 que el keystore y que el APK de la v536 (`db692ae7…3b108`).
- **Los validadores sueltos:**
  - `hilos.py`, `silencios.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`,
    `claves-prefs.py` y `cierre-diferido.py`;
  - `balance-kotlin.py` sobre cada `.kt`;
  - `pasos-del-ci.py`, el YAML del workflow y el XML del ícono nuevo;
  - `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

Lo que solo se ve en los equipos:
- **La velocidad:** abrir la app, Hoy, Clientes y la ficha, el primer día y después de la primera noche cargando.
- **La batería:** el aviso de Android al abrir Hoy, una sola vez, y la fila de Ajustes antes y después de «Permitir».
- **Lo de la pantalla:** las dos líneas nuevas de Ajustes → Permisos después de cobrar.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `.github/workflows/build-apk.yml` | Paso «Versión final del APK (v537)» con `VERSION_FINAL`. Pruebas, compilación y renombrado según el tipo. «Verificar integridad del APK» compara la firma y revisa que no salga de depuración. Paso «Declarar el permiso de batería en el manifest» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `CAMBIOS_EN_FONDO` y `PEDIR_BATERIA` |
| `native-plugins/nucleo/java/…/BateriaApp.kt` | Nuevo: la regla y los textos de la batería |
| `native-plugins/nucleo/test/…/BateriaAppTest.kt` | Nuevo, 4 pruebas |
| `native-plugins/gala/java/…/GalaBateria.kt` | Nuevo: la parte de Android |
| `native-plugins/gala/java/…/GalaEstado.kt` | `bateriaPedida`, `anotarBateriaPedida` |
| `native-plugins/gala/res/drawable/gala_ic_bateria.xml` | Nuevo: el ícono de la fila |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | La petición, una vez, al abrir Hoy |
| `native-plugins/ajustes/java/…/AjustesNativos.kt` · `AjustesGala.kt` | La fila de la batería, su botón y su repintado |
| `native-plugins/ajustes/java/…/DiagnosticoNativo.kt` | «Avisos con cada lectura» y «Clientes con cada cambio» |
| `native-plugins/avisos/java/…/AvisosNativos.kt` | Los avisos en su hilo y su medición |
| `native-plugins/cartera/java/…/CarteraSheet.kt` | Leer los grupos fuera de la pantalla y su medición |
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | `resumenLectura` con lo de los avisos y Clientes |
| `CLAUDE.md` | §6: el APK es la versión final |
| `PLAN-GALA.md` | §62 |
| `MAPA-DE-LA-APP.md` | Las piezas nuevas y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v537 |
