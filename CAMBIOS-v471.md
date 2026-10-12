# v471 · «Dónde pararme» con el punto de la casa

Angel probó la v470: «Funciona bien pero la opción de "dónde pararme" dice 25 clientes sin punto del
banco? Se supone que es la misma latitud y longitud». Para eso la v470 leía un campo aparte
(`latBanco`/`lngBanco`) que nadie escribía. Angel: «Usa las cliente_credito, es lo mismo, es la dirección
de su casa». La especificación corregida está en `PLAN-GALA.md` §34.

## Qué cambia para el gestor

- «Dónde pararme» usa **el mismo punto que ves en el mapa**: el de la casa del cliente
  (`domLat`/`domLng`). En los clientes de la ruta es el de `Cliente_CreditoCU`, el que pone la carga.
- Ya no sale «25 clientes sin el punto del banco». Si a algún cliente le falta la ubicación, la tarjeta
  dice «N clientes sin ubicación: no entran en la cuenta».
- No hay que pedirle nada a la sesión de la ruta: el mensaje de `latBanco` ya no hace falta.
- Lo demás queda como en la v470.

## Por qué vale para los 150 m (tus archivos del banco, solo conteos)

- Cuando el cliente tiene varios domicilios, el banco mide contra **el que quede más cerca de donde
  registras la gestión**:
  - así fue en 66 de 67 gestiones; en la otra la diferencia fue de 1 m;
  - también en las 24 gestiones en que quedaste a más de 150 m.
- El punto de `Cliente_CreditoCU` siempre es uno de esos domicilios: 25 de 25 en el ADN y 197 de 198 en
  el Backup.
  - Si el cliente tiene un solo domicilio, es justo el que mide el banco (75 de 75).
  - Si tiene varios, a 150 m de ese la gestión siempre cuenta.
- En la ruta del ADN (25 clientes), «Dónde pararme» saca las mismas 7 áreas con todos los domicilios que
  con uno solo.
- **Corrección a la v470:** el `fiScore` viene en 0 en los 364 domicilios del Backup y en los 36 del ADN.
  La v470 decía «el de `fiScore` más alto, 70 de 70», pero salía así solo porque todos valen 0.

## Interruptores

En `Gala.kt`, `MAPA_RUTA` y `DONDE_PARARME` siguen como en la v470. No hay interruptor nuevo: solo
cambia qué punto se lee, y volver al de la v470 no serviría porque nadie escribe ese campo.

## Cómo se comprobó

- JUnit, `MapaRutaTest`:
  - `elPuntoEsElDeLaCasa`: `domLat`/`domLng` sirven como número o como texto; un cliente que solo trae
    `latBanco` ya no tiene punto; 0 no vale;
  - los textos nuevos.
- `PuntosDeGestionTest` no cambia: la cuenta es la misma.
- Fotos de Paparazzi de la ruta, ahora con la casa en `domLat`/`domLng`, revisadas en normal y en Modo
  Sol:
  - `galaRutaDondePararme`: «5 clientes» con su distancia y «2 clientes sin ubicación: no entran en la
    cuenta»;
  - `galaRutaDondeSiguiente` y `galaRutaMapa`: igual que en la v470;
  - `galaRuta`, `galaRutaMarcas` y `galaRutaSinDeuda`: la lista, sin cambios.
- `herramientas/compilar-local.py` completo **en verde** en 8.3 min: los 64 pasos que corre aquí (de los
  70 del CI), hasta el APK y su verificación, con las 527 pruebas JUnit (41 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`,
  `sin-webview`, `hoja-mensaje-bandera` y `node --check` de los dos `.js` que cambian.
- Los conteos de los archivos del banco se hicieron fuera del repo y no se suben.

## Límites

- Si mueves el punto de un cliente en su ficha (el selector del formulario), «Dónde pararme» usa el tuyo.
  El banco sigue midiendo contra sus propios domicilios.
- Si un cliente nuevo de la ruta no trae coordenada en `Cliente_CreditoCU`, queda «sin ubicación». La
  carga ya avisa de esos casos.
- No se ha probado en el teléfono. Lo primero: Ruta del banco → Mapa → «Dónde pararme».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/MapaRuta.kt` | Un solo punto, el de la casa (`casa`); se quita `banco`; el texto «sin ubicación: no entran en la cuenta» (`fueraDeLaCuenta`) |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` | `elPuntoEsElDeLaCasa` y los textos nuevos |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | «Dónde pararme», sus puntos en el mapa y su encuadre usan la casa |
| `native-plugins/nucleo/java/…/PuntosDeGestion.kt` · `native-plugins/gala/java/…/Gala.kt` | Comentarios |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | La ruta de las fotos lleva la casa en `domLat`/`domLng` |
| `PLAN-GALA.md` | §34: el punto de cada cliente y lo que dicen los archivos del banco, corregidos; §35: la decisión de la v471 |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El punto de la casa en lugar de `latBanco`/`lngBanco` |
| `CAMBIOS-v470.md` | Dos notas de corrección: el `fiScore` y lo que faltaba |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v471 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
