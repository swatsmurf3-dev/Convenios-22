# v488 · Elegir el lugar en «Dónde pararme»

Angel (23-oct): «La opción de "párate aquí" me muestra ya todos los puntos para visualizar o organizarme
mejor pero me gustaría también que me dejara seleccionar qué punto quiero, ya que no me deja seleccionar a
menos que termine de gestionar los clientes de ese punto». Hasta la v487, tocar «Lugar 2», «Lugar 3»… no
hacía nada: para ir a otro lugar había que marcar el actual. La especificación está en `PLAN-GALA.md` §44;
las decisiones pasan a §45.

## Qué cambia para el gestor

- En «Dónde pararme», toca otro lugar: su etiqueta («Lugar 3»), su área en dorado tenue o el número de uno
  de sus clientes. Ese lugar pasa a ser «Párate aquí» tal cual se veía (los mismos clientes), con su
  tarjeta («LUGAR 1 DE 8», sus paradas, «Cómo llegar» y «Ya los gestioné»), y el mapa se acerca a él.
- Los demás se vuelven a ordenar desde el que elegiste: «Lugar 2» es el más cercano a él. El que era el
  actual queda tenue con su número; tocarlo lo regresa.
- Ya no hace falta marcar el lugar actual para ir a otro.
- El elegido se queda aunque lleguen datos nuevos o te muevas, hasta que marques «Ya los gestioné»,
  elijas otro, uses «Deshacer» o salgas con «Ver paradas».
- Tocar lo del lugar actual no hace nada, como antes.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ELEGIR_LUGAR` en false: la v487, tocar los demás lugares no hace nada.
- Los demás, como en la v487.

## Cómo se comprobó

- JUnit, `PuntosDeGestionTest.elLugarElegido` (nueva): el elegido va primero con los mismos clientes, el
  mismo centro y el mismo contorno; el resto, desde él; con algunos de sus clientes ya marcados, con los
  que quedan; sin ninguno, el plan de siempre; los dejados siguen al final; no se agranda con clientes de
  otros lugares.
- JUnit, `PuntosDeGestionTest.elegirCualquierLugarCumple` (nueva): en 80 rutas inventadas, con 135 y con
  149.5 m, elegir cada lugar: va primero, nadie se pierde ni se repite y cada cliente queda a la distancia
  de la cuenta o menos de su «Párate aquí».
- JUnit, `MapaRutaTest.lugarTocado` (nueva): la etiqueta, el área y el número de un cliente dan su lugar;
  la marca de un lugar que ya no está, «Párate aquí» y un cliente sin lugar no dan ninguno; lo que lee
  TalkBack.
- Se corrieron aquí antes de la compilación completa: `PuntosDeGestionTest` (14) y `MapaRutaTest` (11),
  en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol: `galaRutaDondeElegido` (nueva). Después de tocar
  el número de la parada 7, la tarjeta dice «LUGAR 1 DE 4», «3 clientes» y «Paradas 6 · 7 · 8»; antes de
  tocarlo, «5 clientes» con las paradas 1 a 5 (`galaRutaDondePararme`). Las otras 20 fotos de la ruta que
  ya existían salen idénticas pixel por pixel.
- `herramientas/compilar-local.py` completo **en verde** en 8.7 min: los 67 pasos que corre aquí (de los 73
  del CI), hasta el APK y su verificación, con las 581 pruebas JUnit (45 clases; 3 nuevas).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo mismo que
  marcaba antes), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- Paparazzi no dibuja el mapa de Google. Para la foto, el toque se simuló llamando a la misma función que
  llama el toque. Que la etiqueta, el área tenue y el número de un cliente reciban el dedo solo se puede
  ver en el teléfono.
- No se ha probado en el teléfono. Lo primero: abrir «Dónde pararme», tocar «Lugar 2» y después el número
  de un cliente de otro lugar.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §44: la especificación; las decisiones pasan a §45, con las de esta versión |
| `native-plugins/nucleo/java/…/PuntosDeGestion.kt` | `elegir`: el lugar elegido primero y el plan del resto desde él |
| `native-plugins/nucleo/java/…/MapaRuta.kt` | `marcaLugar`, `lugarTocado` y `leerLugar` |
| `native-plugins/nucleo/test/…/PuntosDeGestionTest.kt` | `elLugarElegido` y `elegirCualquierLugarCumple` |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` | `lugarTocado` |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | Tocar la etiqueta, el área o un cliente de otro lugar lo elige (`lugarElegido`, `tocarLugar`) |
| `native-plugins/hoy/java/…/MarcaParate.kt` | La etiqueta tenue llega a 48 dp de alto, con aire transparente arriba |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `ELEGIR_LUGAR` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | La foto `galaRutaDondeElegido` |
| `herramientas/archivos-del-banco.md` | Ya estaba en la rama: las campañas no vienen, los planes ya registrados y el convenio en el MIC |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El lugar elegido y el interruptor (44 nombres, 44 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v488 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
