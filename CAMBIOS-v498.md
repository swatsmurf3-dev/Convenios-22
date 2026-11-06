# v498 · El botón verde de WhatsApp cuenta como escrito

Angel (6-nov): «últimamente yo escribo el mensaje, así que solo presiono el botón de WhatsApp directo en la
ficha, así no aparece que le escribí». Y luego: «En WhatsApp solo estoy unos segundos, así que desde que
presiono el botón de WhatsApp directo, que marque como si le mandé mensaje». La especificación está en
`PLAN-GALA.md` §47; la decisión, en §46.

## Qué pasaba

Desde la v452, el botón verde dejaba la marca gris «WhatsApp 10:05», que no contaba como escrito: el renglón
no se apagaba, el cliente seguía en «Por escribir» y no entraba a «Escritos hoy». Se hizo así porque un número
sin WhatsApp quedaba como escrito. Ahora Angel escribe él mismo los mensajes en WhatsApp, y la app no se enteraba.

## Qué cambia para el gestor

- **Al tocar el botón verde de WhatsApp, cuenta como escrito** en cuanto se abre WhatsApp. Vale para el botón de
  los renglones de Clientes, el de la zona en Hoy y el de cada parada de la ruta del banco.
- En el renglón sale **«Escrito 10:42»** en dorado con la palomita, como un mensaje de la hoja: el renglón se
  apaga, sale de «Por escribir» y entra a **«Escritos hoy»**.
- Cuenta para los **3 días de descanso**, «Para volver a escribir», «Este mes» y los otros teléfonos del gestor.
- **Al otro día**, el renglón de Clientes muestra el globito con el día («ayer», «jue»), como con un mensaje de la
  hoja.
- En la **ficha**, el historial dice **«Escrito en WhatsApp 10:42»**. Si fue el último, «Último mensaje · hoy,
  10:42» con la nota «Lo escribiste en WhatsApp: la app no guarda su texto.»
- **No cambia:** la hoja Mensaje y el Centro de envío siguen igual. El generador de mensajes solo recuerda los
  textos que arma la app; lo que se escribe a mano en WhatsApp no lo sabe.

## Límites

- Si el número no tiene WhatsApp, también queda como escrito (lo de la v452). Es lo que Angel pidió: solo está
  unos segundos en WhatsApp, así que medir el tiempo no sirve para distinguirlo.
- Las marcas grises «WhatsApp» que ya estaban guardadas no cambian; solo cuentan los toques desde esta versión.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `WHATSAPP_ES_ESCRITO` (nuevo): en false, la marca gris «WhatsApp» de la v452, que no cuenta como escrito.

## Cómo se comprobó

- JUnit:
  - `ContactoTest.elEscritoDelBotonVerdeCuentaComoEscrito`: el escrito con `DE_WHATSAPP` cuenta como contactado,
    descansa 3 días (el lunes → el jueves), entra a «Este mes», dice «Escrito en WhatsApp 10:42» en el historial
    y se guarda con su detalle; los otros escritos y la marca de WhatsApp dicen lo mismo que antes.
  - `FichaConsultaTest.elUltimoEscritoEnWhatsAppLoDice`: la nota del último mensaje sin texto dice que se
    escribió en WhatsApp; el de otro teléfono sigue diciendo lo de antes.
  - `ClientesGalaTest.laSemanaDeLosEscritosEnWhatsApp`: el globo toma solo los escritos del botón verde de los
    últimos siete días, y al otro día dice «ayer».
- `herramientas/compilar-local.py` completo **en verde** (6 min): los pasos del CI que corren aquí, con las
  pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/gala/java/…/Gala.kt` | `WHATSAPP_ES_ESCRITO` |
| `native-plugins/gala/java/…/GalaWhatsApp.kt` | `abrir` anota Escrito con `Contacto.DE_WHATSAPP` |
| `native-plugins/gala/java/…/GalaEstado.kt` | `anotarMarca` lleva el detalle al intento |
| `native-plugins/nucleo/java/…/Contacto.kt` | `DE_WHATSAPP`; «Escrito en WhatsApp» en el historial |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | `semanaDeWhatsApp`: los días del globo desde los intentos |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `SIN_TEXTO_WHATSAPP` y `notaSinTexto` |
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | El comentario: el botón verde anota Escrito |
| `native-plugins/cartera/java/…/CarteraGala.kt` | El globo con el día suma los escritos del botón verde |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | La nota del último mensaje con `notaSinTexto` |
| `native-plugins/nucleo/test/…/ContactoTest.kt` · `FichaConsultaTest.kt` · `ClientesGalaTest.kt` | Las pruebas de arriba |
| `PLAN-GALA.md` | §47: la especificación; §46: las decisiones; §24: la nota |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El botón verde cuenta como escrito |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v498 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
