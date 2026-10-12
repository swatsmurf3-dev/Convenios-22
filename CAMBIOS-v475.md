# v475 · «Desde aquí»

Angel pidió: «una opción más en la ruta del banco parecida a la de dónde pararme para gestionar, también
una que me marque los clientes a 150 mts pero de mi ubicación actual». Se le propuso «Desde aquí» y
respondió «Sí hazlo y cuando acabes haz merge». La especificación está en `PLAN-GALA.md` §37; las
decisiones pasan a §38, con dos nuevas.

## Qué cambia para el gestor

Todo esto sale **solo en tus cuentas** (Angel y Angel Pruebas), en el mapa de la ruta del banco.

- **Un botón nuevo, «Desde aquí»**, en su renglón debajo de «Dónde pararme».
  - «Dónde pararme» dice a dónde ir para alcanzar a más clientes.
  - «Desde aquí» dice a quién alcanzas **desde donde estás parado ahora**.
- **El mapa**:
  - un círculo de 150 m alrededor de ti;
  - en dorado, las paradas de la ruta cuya casa queda dentro (las que puedes gestionar sin moverte);
  - las demás, tenues;
  - las que ya marcaste con «Ya los gestioné» no cuentan.
- **La tarjeta**, como la de «Dónde pararme»:
  - «5 clientes desde aquí · Estás a 150 m o menos de su casa.»;
  - los números de parada y «Ver nombres», con la distancia de cada casa a ti («a 76 m»);
  - las de más de 135 m dicen «a 136 m · orilla»: es el margen de 15 m que usa «Dónde pararme» para el
    GPS, y conviene acercarte un poco;
  - **«Ya los gestioné»** marca a los de dentro, con su «Deshacer».
- **Se actualiza mientras caminas**: con cada ubicación nueva se vuelve a contar. Si no cambió quién
  queda dentro, solo se mueve el círculo, para que las paradas no parpadeen. El mapa no se mueve solo;
  el botón de centrarte encuadra otra vez el círculo.
- **Si nadie queda a 150 m**: «Nadie desde aquí», «Nadie de la ruta a 150 m de ti. La más cercana: parada
  4, a 350 m.» y «Cómo llegar» a esa casa.
- **Si tu ubicación no es precisa** (más de ±30 m): «Tu ubicación tiene ±45 m: en la orilla de los 150 m
  el banco podría medir distinto.»
- Mientras llega tu ubicación dice «Buscando dónde estás…». Sin permiso: «Sin tu ubicación no se puede
  saber a quién alcanzas.», con «Buscar dónde estoy», que lo pide.
- Dentro de «Desde aquí», como en «Dónde pararme», queda un solo botón, «Ver paradas», para volver.
- **No hace**: no avisa al pasar cerca de nadie, no cuenta a los que no vienen en la ruta de hoy y no
  tiene ajustes.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `DESDE_AQUI` en false: el mapa de la ruta de la v474, sin el botón. «Desde aquí» va en su propio
  renglón, así que apagarlo deja el mapa idéntico.
- Los demás, como en la v474.

## Cómo se comprobó

- JUnit, `DesdeAquiTest` (7 pruebas):
  - el radio (a 149.9 m dentro, a 151 m fuera);
  - el orden (el más cercano primero; dos en la misma casa, en el orden de la ruta);
  - la más cercana de fuera, con su texto en metros y en kilómetros;
  - sin pendientes;
  - la orilla (135 m no, 136 sí) y su texto;
  - la precisión (30 m no avisa, 45 m sí);
  - los textos, sin vacíos.
- Se corrieron aquí antes de la compilación completa: 7 de 7 en verde.
- Fotos de Paparazzi, revisadas en normal y en Modo Sol (Paparazzi no dibuja Google Maps: se ven los
  botones y la tarjeta):
  - `galaRutaMapa`: «Dónde pararme» y, debajo, «Desde aquí»; caben con «centrarme»;
  - `galaRutaDesdeAqui`: parado a 60 m de la primera cuadra, «5 clientes desde aquí», las paradas
    3 · 4 · 1 · 5 · 2 (la más cercana primero) y «Ya los gestioné»;
  - `galaRutaDesdeAquiNombres`: los nombres con su distancia, la parada 2 «a 136 m · orilla» en ámbar y el
    aviso de ±45 m;
  - `galaRutaDesdeAquiNadie`: lejos de todas, «Nadie desde aquí», la parada 4 a 350 m y «Cómo llegar».
- `herramientas/compilar-local.py` completo **en verde** en 7.0 min: los 64 pasos que corre aquí (de los
  70 del CI), hasta el APK y su verificación, con las 552 pruebas JUnit (44 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes`,
  `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **El mapa real no se puede ver aquí**: Paparazzi no dibuja Google Maps. El círculo y las paradas en
  dorado se ven en el teléfono.
- **La distancia es contra la casa** (`domLat`/`domLng`, la de `Cliente_CreditoCU` que pone la carga),
  como en «Dónde pararme». Una parada sin coordenada no entra en la cuenta y la tarjeta lo dice.
- **El GPS del teléfono puede diferir del que mide el banco**: por eso la «orilla» y el aviso de ±30 m.
- No se ha probado en el teléfono. Lo primero: Hoy → Ruta → Mapa → «Desde aquí», y caminar unos metros
  para ver que el círculo te sigue.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §37: la especificación; las decisiones pasan a §38, con dos nuevas |
| `native-plugins/nucleo/java/…/DesdeAqui.kt` | **Nuevo.** Quién queda a 150 m o menos, el orden, la más cercana de fuera, la orilla, la precisión y los textos |
| `native-plugins/nucleo/test/…/DesdeAquiTest.kt` | **Nuevo** |
| `native-plugins/hoy/java/…/HoyRutaMapa.kt` | El modo `AQUI`: el botón, el círculo, las marcas, la tarjeta, «Ya los gestioné» y «Deshacer», la cuenta con cada ubicación nueva y el encuadre; `pendientesConPunto`, compartido con «Dónde pararme» |
| `native-plugins/hoy/res/layout/hy_hoy_gala.xml` | `hygRutaMapaAqui`, en su renglón |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `DESDE_AQUI` |
| `herramientas/fotos-paparazzi/HoyFotos.kt` | Las fotos de «Desde aquí» |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | «Desde aquí», `DesdeAqui` y el interruptor (37 nombres, 37 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v475 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
