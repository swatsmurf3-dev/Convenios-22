# v499 · Lo del banco en el renglón de Clientes

Angel (6-nov) preguntó cómo «ver más rápidamente cuánto tenía de atraso y sus días de atraso si las cifras son
recientes o de al menos 1 semana». Ya con la v498: «Lo quería en general y a veces no se ve la información
completa» (en Clientes). La especificación está en `PLAN-GALA.md` §48; las decisiones, en §46.

## Qué pasaba

- Las cifras del banco (pago requerido y días de atraso) solo se veían abriendo la ficha, y para saber si eran
  viejas había que sacar la cuenta con «datos del 13 oct».
- En el renglón de Clientes, la marca («Escrito 10:42», «Hace 4 días») iba junto al número de cliente y no cabían
  los dos: **el número se cortaba**. Medido con las fuentes de la app, pasa en casi cualquier teléfono, y con la
  v498 hay más renglones con marca.

## Qué cambia para el gestor

**En Clientes, cada renglón ahora tiene tres líneas:**
1. El nombre, como antes.
2. El **número de cliente completo**, solo en su línea.
3. A la izquierda la marca («Escrito 10:42», «ayer», «Hace 4 días»). A la derecha, en columna, **lo del banco**:
   `$1,250 · 23 días`.
   - Si las cifras tienen **una semana o más**, sigue `· hace 9 d` en ámbar.
   - Si no se sabe de cuándo son, `· sin fecha` en ámbar.
   - Si las dos cosas no caben, se recorta la marca, nunca las cifras.

- Vale para **todos los clientes que tengan cifras**, de ruta o de convenio.
- Un renglón sin marca ni cifras se queda del mismo alto que antes. Con la tercera línea crece un poco (de 64 a
  unos 78 dp).
- Con «Sin deuda» vigente o liquidado, no salen las cifras: lo del banco es de antes.

**En la ficha, «Del banco»:**
- La fecha dice de hace cuántos días son: «datos del 13 oct · hace 9 días» («· hoy», «· ayer»).
- Con una semana o más, al final de la tarjeta y en ámbar: «Ya tienen una semana o más: revísalas en la PAX.»

Las cifras se ponen al día como siempre: al capturarlas en la hoja Mensaje (cuentan desde ese día) o cuando se
cargan los archivos del banco.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `CIFRAS_EN_RENGLON` (nuevo): en false, el renglón de 64 dp de la v498 (la marca junto al número) y la fecha de la
  ficha sin su edad.

En la tabla de interruptores de `MAPA-DE-LA-APP.md` también entra `WHATSAPP_ES_ESCRITO`, que faltaba desde la v498.

## Cómo se comprobó

- JUnit:
  - `FichaConsultaTest.laEdadDeLasCifras`: `fechaDato` manda sobre `pagoFecha`; los dos formatos de fecha; recién
    pasada la medianoche ya es otro día; una fecha futura cuenta como de hoy; sin fecha o una rota, nada; «datos
    del 13 oct · hace 9 días», «· hoy», «· ayer»; el aviso desde los 7 días.
  - `FichaConsultaTest.lasCifrasEnElRenglon`: recientes sin aviso; con 7 días «hace 7 d»; sin fecha «sin fecha»;
    «1 día» y «0 días»; solo el requerido; sin requerido ni días (o solo el sugerido), nada; lo que lee TalkBack.
  - La prueba del último abono sigue en verde: ahora usa el mismo cálculo de días.
- Los anchos se midieron con las fuentes del repo: el número de cliente mide 159 dp y cabe solo en su línea aun en
  un teléfono de 360 dp (190 dp para el texto).
- `herramientas/compilar-local.py` completo **en verde** (5.3 min): los pasos del CI que corren aquí, con las
  pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Límites

- En un teléfono angosto, una marca larga junto a cifras viejas se recorta («Escrito 10:…»). El renglón apagado y
  «Escritos hoy» siguen diciendo que ya se le escribió.
- Con letra del sistema muy grande, el número puede volver a recortarse: no cabe en ningún lado.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/gala/java/…/Gala.kt` | `CIFRAS_EN_RENGLON` |
| `native-plugins/cartera/res/layout/cr_gala_fila.xml` | Alto mínimo de 64 dp en vez de fijo; la tercera línea (`crgfTercera`, `crgfNotaCaja`, `crgfCifras`) |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | La marca baja a la tercera línea; `pintarCifras` con el aviso en ámbar; TalkBack |
| `native-plugins/cartera/java/…/CarteraGala.kt` | `cifrasDe`: lo del banco de la cartera cruda |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `edadCifras`, `fechaConEdad`, `avisoCifras`, `renglon`; `diasDesde` compartido con el último abono |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | «Del banco» con la edad y el aviso |
| `native-plugins/nucleo/test/…/FichaConsultaTest.kt` | Las pruebas de arriba |
| `PLAN-GALA.md` | §48: la especificación; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El renglón en tres líneas, las funciones nuevas y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v499 |

Esta versión **necesita APK nuevo** porque cambia Kotlin y XML. Llega con el merge a `main`.
