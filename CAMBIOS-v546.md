# v546 · La revisión de campañas sigue en «Pago Comprometido» y en los avisos de cobertura, rango y plazos

Angel mandó la grabación del Bluebird de la noche del 4-dic, sin texto: trae la vuelta de la revisión con el lector v545,
de 18:38 a 19:20. La v545 hizo lo que se le pidió (2 a 3 s entre un cliente y otro, y el aviso de abonos reintentado ahí
mismo), pero se detuvo 3 veces, las 3 en pantallas de la PAX que no conocía. Con una cuarta que salió a mano esa tarde, la
v546 sabe qué hacer en las cuatro.

## Qué cambia para el gestor

**1. «Pago Comprometido»: toca «Pago sugerido» y sigue.**
- Es lo que sale en lugar de «Pago sugerido» cuando el cliente tiene un compromiso de pago para hoy: «Di: Te visito por el
  compromiso que acordamos hoy.», la cifra con «Fecha» y «Hora», «Cobrar», «Pago sugerido · Cobra $…» y «Pago para
  liquidar».
- **Con la v545:** se detuvo ahí a las 19:01 («una pantalla que no conozco»).
- **Ahora lo hace como tú a las 19:06:** toca «Pago sugerido · Cobra $…» y sigue como con cualquier cliente hasta la
  oferta. Nunca toca «Cobrar» ni «Pago para liquidar», y no registra nada del compromiso.
- De regreso, «atrás» también ahí: «Pago sugerido» → «Pago Comprometido» → «Búsqueda de clientes», como en la grabación.

**2. El aviso «No se cuenta con cobertura para realizar la operación» se reintenta como el de abonos.**
- **Con la v545:** salió una vez (18:59), al abrir a un cliente que ya había dado dos veces el de abonos, y la revisión se
  detuvo. Con «Seguir», el mismo cliente abrió.
- **Ahora:** «ACEPTAR», 1 s en «Búsqueda de clientes» y otra vez su resultado. Los dos avisos cuentan juntos: 5 intentos
  en total por cliente, como pediste.
- **Si el último intento da este aviso, se detiene** en vez de pasar al siguiente: si es la señal, el siguiente tampoco
  abriría. Dice: «La PAX dijo «No se cuenta con cobertura para realizar la operación» en el paso «abrir al cliente» (lo
  intenté 5 veces). Toca «Seguir» para intentarlo otra vez.»

**3. El aviso «El pago semanal debe de estar dentro del rango permitido»: «sin oferta» y sigue con el siguiente.**
- Salió después de «Calculando la oferta», con un cliente que tiene planes, las 4 veces que se le pidió: una la revisión
  (19:20) y tres tú a mano (hasta las 19:29). Con «ACEPTAR» la PAX deja la oferta vacía: «Planes de pago» sin ningún plan
  y con la calculadora.
- **Con la v545:** se detuvo ahí.
- **Ahora:** toca «ACEPTAR», regresa a «Búsqueda de clientes» (por la oferta vacía y el atraso, como tú) y lo pone en «No
  se pudo revisar» con «La PAX no calculó su oferta: dijo «El pago semanal debe de estar dentro del rango permitido».».
- **No se reintenta:** salió las 4 veces. Cuenta como revisado ese día (como «no pertenece a tu portafolio»), así que no
  se vuelve a mandar en otra vuelta del mismo día, y la vuelta sigue.
- Si saliera igual con «El pago inicial…», lo trata igual y lo dice tal cual: la calculadora trae los dos rangos.

**4. El aviso «No se puedieron consultar los plazos para el plan» se reintenta con otro «Continuar».**
- Salió una vez, a mano, a las 16:30 (así lo escribe la PAX): con «ACEPTAR» quedó otra vez la explicación del atraso, y
  otro «Continuar» sí calculó la oferta.
- **Ahora lo hace igual,** hasta 4 veces. Si sigue, regresa a «Búsqueda de clientes» y se detiene: «La PAX dijo «No se
  puedieron consultar los plazos para el plan. Valida tu conexion a internet» en el paso «abrir la oferta» (lo intenté 5
  veces). Toca «Seguir» para intentarlo otra vez.»

**5. Lo que el Bluebird puede tocar sigue siendo una lista cerrada.** Gana solo dos cosas: «Pago sugerido · Cobra $…»
(`#tvPagoSugerido`) en «Pago Comprometido» y el «ACEPTAR» de esos tres avisos. En la oferta vacía no toca nada: solo
«atrás».

**6. Hay que instalar la v546 en los dos equipos.**
- `BUILD_LECTOR` y `RecorridoPax.DESDE_VERSION` pasan a v546. Si el Bluebird sigue en la v545, en lugar del botón la hoja
  «Campañas» dice: «Para que el Bluebird las revise solo, instálale el APK nuevo (tiene la v545).».
- Si fuera al revés (el Bluebird en la v546 y el celular en la v545), el celular no entendería «sin oferta»: esperaría 2
  min y se detendría con «El Bluebird no contestó en 2 min…».

## Interruptores

Ninguno nuevo: lo de antes era detenerse en esas cuatro pantallas. `RecorridoPax.REINTENTOS_BLOQUEO` también manda en
el de cobertura y en el de plazos (con `0`, el primer aviso de cualquiera de los dos detiene la revisión).
`Gala.REVISAR_CAMPANAS` sigue apagando toda la revisión.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `RecorridoPax` (nucleo) | • Pantallas nuevas: `COMPROMETIDO` (con su `#tvPagoSugerido`; sin él es una que no conoce), `SIN_COBERTURA`, `FUERA_DE_RANGO`, `SIN_PLAZOS` (los tres con `#message` y `#button1` «ACEPTAR») y `OFERTA_VACIA` («Planes de pago» con `#rvPlazos` o `#clCalculadora`, sin «Inicial» ni «Formalizar plan»).<br>• Al abrir se aceptan también `COMPROMETIDO` y `SIN_COBERTURA`; al pedir la oferta, `FUERA_DE_RANGO` y `SIN_PLAZOS`.<br>• `permitido`: `#tvPagoSugerido` con «Pago sugerido…» en `COMPROMETIDO`; «ACEPTAR» en los tres avisos; nada en `OFERTA_VACIA`. `SE_REGRESA` gana `COMPROMETIDO` y `OFERTA_VACIA`.<br>• El de cobertura comparte `Estado.bloqueos` con el de abonos; el de plazos cuenta en `Estado.plazos`.<br>• `Fin.SIN_OFERTA` («sin_oferta») y `Estado.mensaje`: lo que se contesta al llegar a «Búsqueda de clientes» (lo que dijo la PAX, `aviso`, `dijo`, `fueraDeRango`).<br>• Los mensajes de detenido ya dicen el paso, así el celular no les agrega «Iba en el paso «regresar a Búsqueda de clientes»».<br>• «Pago Comprometido» entra a los títulos que se pueden nombrar. `DESDE_VERSION` pasa a 546 |
| `RevisionCampanas` (nucleo) | `sin_oferta` cuenta como revisado ese día (`CUENTAN`) |
| `LecturaPax` (nucleo) | `BUILD_LECTOR` pasa a v546 |
| `CampanasZona` · `Gala` | Solo comentarios: «no calculó su oferta» entre las razones y el lector v546 |

## Cómo se comprobó

**La grabación** (abierta fuera del repo con `herramientas/registro-pax.py`; aquí no va ningún dato de clientes):
- **La vuelta de la v545** (PAX 5090): 89 visitas a 77 clientes, de 18:38 a 19:20.
  - 54 sin planes, 13 con su oferta, 1 con plan, 19 que la PAX no dejó abrir en 5 intentos y 2 en los que se detuvo.
  - De 2 a 3 s entre un cliente y el siguiente (la v543 se quedaba de 16 a 28 s quieta). Uno sin planes que abrió al
    primer toque: de 10.7 a 14.7 s; uno con oferta: de 20.6 a 24.3 s.
  - **El aviso de abonos casi siempre es pasajero:** salió con 53 visitas; 34 abrieron al reintentarlo ahí mismo y 19 no
    en los 5 intentos. A 12 de esos 19 se les volvió a mandar más tarde, al final de la vuelta que siguió a «Seguir»:
    abrieron 9.
  - Se detuvo en el aviso de cobertura (18:59), en «Pago Comprometido» (19:01) y en el del rango permitido (19:20).
- **Las cuatro pantallas**, con sus ids y textos, y lo que tocaste en cada una: arriba, y en `herramientas/app-del-banco.md`.

**JUnit** (nucleo, 785 pruebas sin fallas; 4 nuevas):
- `RecorridoPaxTest`:
  - `elPagoComprometido` (nueva): toca «Pago sugerido» y sigue; de regreso, «atrás» en «Pago sugerido» y en «Pago
    Comprometido»; si no cambia, lo vuelve a tocar una vez y a los 15 s se detiene; sin `#tvPagoSugerido` se detiene sin
    tocar;
  - `elAvisoDeCobertura` (nueva): abre al segundo intento; abonos y cobertura revueltos cuentan juntos y al quinto aviso
    de cobertura se detiene con el mensaje de arriba, que el celular deja tal cual; si «ACEPTAR» no cierra, lo vuelve a
    tocar sin contarlo;
  - `laOfertaQueLaPaxNoCalcula` (nueva): el camino de regreso completo por la oferta vacía y «sin oferta» con lo que dijo
    la PAX; la variante de «El pago inicial…»; la oferta vacía sin el aviso detiene sin tocar;
  - `elAvisoDePlazos` (nueva): otro «Continuar» y la oferta; al quinto aviso se detiene con el mensaje de arriba;
  - `cadaPantallaSeReconoce` y `soloSeTocaLoDeLaLista`: las pantallas nuevas; en «Pago Comprometido» solo
    `#tvPagoSugerido` (nunca «Cobrar», ni aunque `#tvPagoSugerido` dijera «Pago sugerido · Cobrar»);
  - `elPedidoYLaRespuesta`: el lector v545 ya no sirve para la revisión y el v546 sí; «sin_oferta» de ida y vuelta;
  - `ningunTextoVacio`: los textos nuevos.
- `RevisionCampanasTest`: «sin oferta» cuenta, se guarda y se lee igual, no detiene la vuelta (sigue el siguiente) y su
  renglón dice lo que dijo la PAX.
- **Prueba negativa**, cada cambio por separado (las 7 fallan como deben):
  - sin `COMPROMETIDO` al abrir: falla `elPagoComprometido`, «expected:<TOCAR> but was:<DETENER>»;
  - sin `SIN_COBERTURA` al abrir: falla `elAvisoDeCobertura`, igual;
  - sin `FUERA_DE_RANGO` al pedir la oferta: falla `laOfertaQueLaPaxNoCalcula`, igual;
  - sin `SIN_PLAZOS` al pedir la oferta: falla `elAvisoDePlazos`, igual;
  - sin «atrás» en la oferta vacía: falla `laOfertaQueLaPaxNoCalcula`, «expected:<ATRAS> but was:<DETENER>»;
  - sin «atrás» en «Pago Comprometido»: falla `elPagoComprometido`, igual;
  - sin `sin_oferta` en `CUENTAN`: falla `RevisionCampanasTest.loQueQuedaDelDia`.

**Los validadores sueltos:**
- `balance-kotlin.py` sobre los 7 `.kt` que cambiaron;
- `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
  `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
  `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y
  `calientes.py`, en verde (los avisos de `calientes.py` ya estaban y ninguno es de estos archivos);
- `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 7.9 min.
- Pasan las 786 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 782 de antes y 4 nuevas.
- En el APK, `aapt2` confirma `versionName='v546'` sin `application-debuggable`.
- `apksigner` da la misma huella SHA-256 que la v545 (`db692ae7…3b108`).
- Los 772 archivos de código que compiló son los mismos que van en el commit.

**Lo que no se pudo probar aquí:**
- El Bluebird con la PAX de verdad en esas cuatro pantallas.
- Si el aviso de cobertura es la señal del Bluebird, y por qué la PAX no calcula la oferta de ese cliente.

Con la v546 en los dos equipos, y mirando el Bluebird:
1. en el Bluebird, deja abierta «Búsqueda de clientes»;
2. en el celular, abre la hoja «Campañas» de la zona y toca «Revisar los N que faltan»;
3. con un cliente con compromiso para hoy, mira que toque «Pago sugerido» y siga;
4. el cliente del rango permitido debe quedar en «No se pudo revisar» con «La PAX no calculó su oferta…», y la vuelta
   seguir con el siguiente;
5. si algo no cuadra, dime qué pantalla quedó y qué dijo la hoja, o mándame la grabación.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/RecorridoPax.kt` | «Pago Comprometido», los avisos de cobertura, rango y plazos, la oferta vacía, `Fin.SIN_OFERTA`, `Estado.plazos` y `Estado.mensaje`, los textos con lo que dijo la PAX y `DESDE_VERSION` a 546 |
| `native-plugins/nucleo/test/…/RecorridoPaxTest.kt` | 4 pruebas nuevas; las pantallas nuevas en reconocer y en la lista cerrada; v546 en la versión del lector; los textos nuevos |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | `sin_oferta` en `CUENTAN` |
| `native-plugins/nucleo/test/…/RevisionCampanasTest.kt` | «sin oferta»: cuenta, se guarda, no detiene y su renglón |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v546 |
| `native-plugins/nucleo/java/…/CampanasZona.kt` | Comentario: «no calculó su oferta» entre las razones |
| `native-plugins/gala/java/…/Gala.kt` | El comentario de `REVISAR_CAMPANAS`: necesita el lector v546 |
| `PLAN-GALA.md` | §67: lo de la v546 |
| `herramientas/app-del-banco.md` | La grabación de la noche: «Pago Comprometido», los avisos de cobertura, rango y plazos, la oferta vacía, la PAX 5090 y la vuelta de la v545 |
| `MAPA-DE-LA-APP.md` | Lo de la v546 en el lector y en la revisión |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v546 |
