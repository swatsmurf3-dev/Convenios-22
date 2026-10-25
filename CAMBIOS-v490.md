# v490 · «Mandar a la PAX»: la PAX se queda recordada

Angel probó la v489 con su PAX (25-oct): «No funciona, por más que lo vinculo, en la app siempre me pide
"hacer visible" y no pasa nada» y «Una y otra vez me pide hacer visible». Su captura traía, encima del
panel otra vez abierto, «Listo: la PAX quedó vinculada («A910-1494029728»)». La especificación del arreglo
está en `PLAN-GALA.md` §45 (v490); las decisiones, en §46.

## Qué fallaba

1. **La PAX nunca se quedaba recordada.** La v489 la guardaba en `PrefsNativas`, que solo acepta las claves
   que JS guardaba en localStorage y descarta las demás sin avisar. La app decía «Listo» y, al siguiente
   toque, no encontraba la PAX y volvía a abrir el panel con «Hacer visible».
2. **El «Listo» salía sin conexión.** Al registrarse el teclado, Android avisa qué equipo tiene un «cable
   virtual» con el celular (tu PAX, desde la app de teclado que probaste). La v489 lo tomaba como si ya
   estuviera conectada. Al mandar, la primera tecla habría fallado con «No se pudo escribir en la PAX».

## Qué cambia para el gestor

- La PAX queda guardada en el celular. Después del «Listo», el botón ya manda el número; ya no vuelve a
  abrir el panel.
- La primera vez, si tu PAX ya estaba vinculada (por la app de teclado), al tocar «Hacer visible» la app le
  pide la conexión desde el celular y solo dice «Listo» si de verdad se conecta.
- Debajo de la cuenta del panel sale lo último que pasó: «Conectando con «A910-…»…», ««A910-…» no se
  conectó como teclado», ««A910-…» se vinculó: conectando el teclado…» o «Se soltó el teclado al salir de
  la app». Si se acaba la cuenta, además de «toca «Hacer visible» otra vez», dice «Lo último: …».
- Si la PAX no se pudiera guardar, el panel lo dice en rosa: «No se pudo guardar la PAX en este celular
  (paso: guardar)».
- Al vincularse, la app le da 3 segundos a la PAX para conectar el teclado sola antes de pedirlo desde el
  celular (si los dos lo piden a la vez, las conexiones chocan).

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`, `MANDAR_PAX` sigue igual: en false, la ficha de
la v488, sin el botón.

## Cómo se comprobó

- `herramientas/claves-prefs.py` (nuevo, en el CI): revisa toda clave que Kotlin lee o escribe en
  `PrefsNativas` contra sus listas. Sobre el código de la v489 marca las cuatro llamadas de la PAX; sobre
  esta versión, 36 claves en orden. Su prueba negativa (`--prueba`, también en el CI) falla con el código
  de la v489 y pasa con claves válidas.
- Foto de Paparazzi `fichaGalaPaxRecordada` (nueva, normal y Modo Sol): recorre el camino que falló. La
  ficha recibe «la PAX se conectó», la guarda y `PaxBluetooth.recordada` la encuentra.
- Foto `fichaGalaPaxConectarPaso` (nueva): el panel con la cuenta y lo último que pasó en dos renglones,
  en normal y en Modo Sol. Las otras siete fotos de la PAX salen como en la v489.
- JUnit, `TecladoPaxTest.loUltimoQuePaso` (nueva): los textos de cada paso, la cuenta con su último paso,
  «Lo último:» con minúscula y la espera tras vincular dentro de los 2 minutos. `TecladoPaxTest` en verde
  (7).
- `herramientas/compilar-local.py` completo **en verde** en 5.7 min: los 68 pasos que corre aquí (de los
  74 del CI), hasta el APK y su verificación, con las 588 pruebas JUnit (46 clases), y `claves-prefs.py`
  con su prueba negativa dentro de «Validar Kotlin antes de compilar».
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `override-en-clase`, `miembros-fuera`,
  `raiz-de-hoja`, `vistas-de-textura`, `cierre-diferido`, `claves-prefs` y `calientes` (igual que en la
  v488). `pasos-del-ci.py` y el YAML, en verde.

## Límites

- Paparazzi no tiene Bluetooth: que la PAX acepte la conexión desde el celular solo se ve con la PAX.
- Si la PAX no acepta la conexión desde el celular, el panel ahora lo dice («no se conectó como teclado»).
  En ese caso, lo siguiente es olvidar el vínculo en los dos equipos y vincular otra vez desde la PAX con el
  panel abierto. Así la PAX lee el teclado de esta app y no el de la app que probaste.
- Android deja una sola app a la vez como teclado Bluetooth: cierra la app de teclado que probaste.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/gala/java/…/GalaEstado.kt` | `pax` y `guardarPax` (con `commit`): la PAX de este celular |
| `native-plugins/nativesheet/java/…/PaxBluetooth.kt` | La PAX recordada sale de `GalaEstado`, ya no de `PrefsNativas` |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | El cable virtual no es conexión; conexión desde el celular 3 s después de vincular; `alPaso` |
| `native-plugins/nativesheet/java/…/FichaPaxGala.kt` | Lo último que pasó bajo la cuenta; aviso si la PAX no se guarda |
| `native-plugins/nucleo/java/…/TecladoPax.kt` | Los textos de cada paso, `estadoEspera`, `finEspera` y `ESPERA_TRAS_VINCULAR_MS` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `loUltimoQuePaso` y la espera tras vincular |
| `herramientas/claves-prefs.py` | Nuevo validador, con prueba negativa |
| `.github/workflows/build-apk.yml` | `claves-prefs.py` y su prueba en «Validar Kotlin antes de compilar» |
| `herramientas/fotos-paparazzi/HojasFotos.kt` | `fichaGalaPaxRecordada` y `fichaGalaPaxConectarPaso` |
| `PLAN-GALA.md` | §45: el arreglo de la v490; §46: sus decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Dónde vive la PAX recordada y el validador nuevo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v490 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
