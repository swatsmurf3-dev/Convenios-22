# v489 · «Mandar a la PAX»

Angel (25-oct): «¿Crees que sea posible conectar mi celular y la PAX? Esto con el fin de en el celular
copiar el número de cliente y en la PAX pegarlo». Probó con una app de teclado Bluetooth: la PAX deja
vincular y lo que se teclea entra en su campo. Pidió «solo números, y que sí le dé Enter». La
especificación está en `PLAN-GALA.md` §45; las decisiones, en §46.

## Qué cambia para el gestor

- En la ficha, debajo del número de cliente, sale el botón dorado **«Mandar a la PAX»**. Abre en la PAX el
  campo del número y toca el botón: el celular escribe en la PAX solo los números
  (01-01-09364-1709437 → 0101093641709437) y da Enter, como si los tecleara en su teclado. Abajo sale
  «Listo: 0101093641709437 en la PAX».
- **La primera vez** sube «Conectar con la PAX», dentro de la misma ficha:
  1. «Hacer visible», y aceptar en el celular.
  2. En la PAX: Ajustes → Bluetooth → Vincular dispositivo nuevo → el nombre de tu celular. Si ya sale
     entre los vinculados (por la app de teclado que probaste), se toca ahí.
  3. Aceptar el código en las dos pantallas.

  Abajo cuenta «Esperando a la PAX… quedan 1:52». Cuando la PAX se conecta, queda recordada y la ficha
  dice «Listo: la PAX quedó vinculada… Abre el campo en la PAX y toca «Mandar a la PAX»». Esa primera vez
  no escribe nada: la PAX sigue en sus ajustes de Bluetooth y un Enter ahí tocaría lo que tenga enfocado.
- En Android 12 o más, la primera vez se pide el permiso «Dispositivos cercanos». Si el Bluetooth está
  apagado, Android pide prenderlo.
- Entre un envío y otro, el celular no es teclado: la PAX recupera su teclado en pantalla y no se conecta
  sola.
- Si algo falla, el aviso dice la causa, con el ícono de alerta, y dura más en pantalla: Bluetooth
  apagado, sin el permiso, la PAX no contestó en 8 s, se cortó a media escritura (en qué tecla) u otra app
  ocupando el teclado Bluetooth.
- Android deja **una sola app a la vez** como teclado Bluetooth. Si el aviso dice eso, cierra la app de
  teclado que probaste.
- El botón de copiar se queda como estaba.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MANDAR_PAX` en false: la ficha de la v488, sin el botón (los permisos quedan declarados en el
  manifest, sin usarse).
- Los demás, como en la v488.

## Cómo se comprobó

- JUnit, `TecladoPaxTest` (nueva, 6 pruebas): los números de cualquier forma del número de cliente (con
  guiones, con #, con espacios, vacío); las teclas del 0 al 9 y Enter, y que guiones y letras no se manden;
  los reportes del teclado (8 bytes, apretar y soltar, 34 para un número de 16 cifras con su Enter); el
  descriptor del teclado; que el envío entero tarde menos de 2.5 s con el número más largo; la cuenta de
  «quedan»; los textos (ninguno vacío).
- Fotos de Paparazzi, revisadas en normal y en Modo Sol (nuevas): `fichaGalaPax` (el botón en la
  tarjeta), `fichaGalaPaxConectar` (el panel esperando), `fichaGalaPaxYaNoVinculada` (el panel con la
  alerta), `fichaGalaPaxListo`, `fichaGalaPaxVinculada` y `fichaGalaPaxNoConecto` (los avisos; los
  largos, en tres renglones y sin tocar las orillas). Las demás fotos de la ficha Gala salen con la
  tarjeta más alta por el botón (240 dp); «Número copiado» se ve igual.
- El paso nuevo del CI, corrido aquí sobre un manifest de muestra: agrega los cuatro permisos y el
  `uses-feature` una sola vez; la segunda corrida no duplica nada; con `BLUETOOTH_CONNECT` ya puesto,
  igual agrega `BLUETOOTH` (busca el nombre exacto, no un pedazo). `pasos-del-ci.py` y el YAML, en verde.
- `herramientas/compilar-local.py` completo **en verde** en 5.5 min: los 68 pasos que corre aquí (de los
  74 del CI, con el nuevo), hasta el APK y su verificación, con las 587 pruebas JUnit (46 clases; 1
  nueva). En el manifest que arma Gradle quedan `BLUETOOTH` y `BLUETOOTH_ADMIN` hasta Android 11,
  `BLUETOOTH_CONNECT`, `BLUETOOTH_ADVERTISE` y el Bluetooth como no obligatorio; las clases nuevas van en el
  APK.
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala` (30 archivos Gala), `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`,
  `override-en-clase`, `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`,
  `calientes` (igual que en la v488), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- Paparazzi no tiene Bluetooth: el panel y los avisos de las fotos se pintaron llamando a las mismas
  funciones de la ficha. Que el número entre en la PAX solo se ve en el teléfono, con la PAX.
- **No se ha probado con la PAX.** Lo primero: vincularla desde el panel, abrir en la PAX el campo del
  número, tocar «Mandar a la PAX» y revisar que entre el número completo con su Enter y que la PAX
  recupere su teclado en pantalla.
- Si la PAX se come la primera tecla, el arreglo es subir `TecladoPax.ANTES_DE_ESCRIBIR_MS` (hoy 400 ms).
- Los números y Enter salen igual con los teclados de español y de inglés que pueda tener configurados la
  PAX; por eso no se mandan guiones.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §45: la especificación; §46: las decisiones de esta versión |
| `native-plugins/nucleo/java/…/TecladoPax.kt` | Nuevo: qué se escribe, las teclas, los reportes, el descriptor, los tiempos y los textos |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | Nuevo: 6 pruebas |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | Nuevo: el celular como teclado Bluetooth (`BluetoothHidDevice`), una sesión por envío |
| `native-plugins/nativesheet/java/…/PaxBluetooth.kt` | Nuevo: permisos, Bluetooth prendido, nombre del celular y la PAX recordada |
| `native-plugins/nativesheet/java/…/FichaPaxGala.kt` | Nuevo: el botón, el panel «Conectar con la PAX» y los avisos |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` | Monta `FichaPaxGala`; el aviso con alerta y más tiempo para los largos |
| `native-plugins/nativesheet/java/…/ClienteSheet.kt` | Pide el permiso «Dispositivos cercanos», prender el Bluetooth y hacer visible el celular |
| `native-plugins/nativesheet/res/layout/sheet_cliente_gala.xml` | El botón en la tarjeta, el panel y el aviso de varios renglones (`fgAvisoIcono`) |
| `native-plugins/nativesheet/res/values/styles_ficha.xml` | `GalaPaxPaso`, el estilo de los pasos del panel |
| `native-plugins/gala/res/drawable/gala_ic_teclado.xml` | Nuevo: el ícono de teclado |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MANDAR_PAX` |
| `.github/workflows/build-apk.yml` | Paso nuevo «Declarar los permisos de Bluetooth (Mandar a la PAX)» |
| `herramientas/fotos-paparazzi/HojasFotos.kt` | Las seis fotos de la PAX; «Número copiado» con el aviso de dos argumentos |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Las piezas nuevas y el interruptor (45 nombres, 45 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v489 |

Esta versión **necesita APK nuevo** porque cambia Kotlin y el manifest. Llega con el merge a `main`.
