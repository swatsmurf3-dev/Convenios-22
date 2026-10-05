# v442 · Clientes: el último mensaje con palabras y WhatsApp en el renglón

Lo pidió Angel al ver la v441. Los siete puntos de cada cliente no se entendían, y la Cartera
de antes dejaba ir a WhatsApp sin abrir la ficha. La especificación cerrada está en
`PLAN-GALA.md` §14.

## Qué cambia para el gestor

- **El último mensaje, con palabras.** En cada renglón de Clientes, junto al número de
  cliente, en vez de los siete puntos sale el globo de mensaje en oro con el día del último
  mensaje de la semana: **hoy**, **ayer** o **jue**. Si no se le escribió en los últimos 7
  días, no sale nada (para encontrarlos sigue el filtro «Sin mensaje»). Las letras de los
  días (M M J V S D L) de la cabecera de cada grupo ya no salen.
- **WhatsApp sin abrir la ficha.** A la derecha de cada renglón, un botón redondo verde con el
  globo y el auricular. Abre la conversación de WhatsApp con el cliente, como el botón del
  panel de la Cartera de antes. Tocar el resto del renglón sigue abriendo la ficha.
  - Sin teléfono de 10 dígitos, el botón sale punteado y tocarlo dice por qué.
  - Fuera del horario permitido (8:00 a 21:00) avisa, y si se toca otra vez el mismo
    cliente, abre. La misma regla que «Enviar por WhatsApp» de la hoja Mensaje.
- La ficha no cambia: su semana de mensajes sigue con los días y «Le escribiste: …».

### Lo que se pierde
El nombre se recorta unos caracteres antes cuando el renglón también lleva la zona. El número
de cliente no se recorta.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MENSAJE_EN_TEXTO` en false: los siete puntos de la v433 y las letras de los días en la
  cabecera de cada grupo.
- `WHATSAPP_EN_RENGLON` en false: el renglón sin el botón (tocarlo abre la ficha).
- Los demás, como en la v441.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 6.1 min,
  hasta el APK y su verificación. JUnit: 453 pruebas, 0 fallas.
- Validadores de fuera del CI en verde (`sol-gala`, `sin-webview`, referencias, `silencios`,
  `hilos`, `raiz-de-hoja`, `marco-que-crece`, `include-pisa-id`, `balance-kotlin`).
- JUnit en `ClientesGalaTest`, 2 pruebas nuevas:
  - el día del último mensaje: hoy, ayer, el día corto y nada sin mensajes, también con un
    dato roto;
  - la puerta de WhatsApp: con y sin teléfono de 10 dígitos, dentro y fuera de horario, el
    segundo toque del mismo cliente y el de otro.
- Fotos con Paparazzi de Clientes, normal y con el Sol: el botón en todos los renglones, el
  día del último mensaje («hoy», «ayer», «jue») y el número de cliente entero. En las listas
  sin índice, el círculo del botón salía cortado contra el borde y se corrigió.

## Límites

- No se ha probado en un teléfono.
- El botón abre la conversación vacía (como antes en la Cartera). Para un mensaje armado
  sigue «Escribir» en la ficha.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §14: la especificación cerrada; v442 hecha; «Renglón → ficha» con su nota y una decisión nueva (§15) |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | `diaDelUltimoMensaje`, `telefonoDe` y `puertaWhatsApp` (la de la hoja Mensaje, con el aviso que nombra el botón) |
| `native-plugins/nucleo/test/…/ClientesGalaTest.kt` | Dos pruebas nuevas |
| `native-plugins/cartera/res/layout/cr_gala_fila.xml` | El día del último mensaje (`crgfMensaje`) y el botón de WhatsApp (`crgfWhats`), ocultos de entrada; los puntos (`crgfSemana`) siguen ahí |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | Pinta el día y el botón con sus interruptores; oculta la guía de días de la cabecera |
| `native-plugins/cartera/java/…/CarteraGala.kt` | Abre WhatsApp con lo que dice la puerta, o avisa |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `MENSAJE_EN_TEXTO` y `WHATSAPP_EN_RENGLON` |
| `native-plugins/gala/res/drawable/gala_ic_whatsapp.xml` | Nuevo: el globo con el auricular |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El renglón nuevo y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v442 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
