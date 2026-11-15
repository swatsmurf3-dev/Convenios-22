# v523 · El lector de WhatsApp, paso 1: la ficha enseña lo que leyó

Angel (15-nov) reabrió lo que CLAUDE.md §12 tenía descartado: que la app sepa lo que le contestó cada cliente, con
un lector de pantalla como el de la Bluebird. Antes de aprobarlo preguntó si el lector distinguiría bien quién es él
y quién el cliente, y cuánto guardaría. Este es el **paso 1**: el lector lee y la ficha lo enseña para comprobarlo
con su WhatsApp real. Todavía no se guarda en Firebase ni lo recibe la IA (eso es el paso 2).

## Qué cambia para el gestor

- **Un servicio nuevo en Accesibilidad:** «Conv·AU · WhatsApp». Se prende una vez en el celular (Ajustes →
  Accesibilidad → Conv·AU · WhatsApp) y se apaga ahí mismo. Es aparte del lector de la Bluebird.
- **Solo lee el chat que abriste desde la app:** el botón verde de WhatsApp de un cliente (Clientes, Hoy, la ruta)
  o «Enviar» en la hoja Mensaje (a un cliente, no a una referencia). Durante 10 minutos espera ese chat, y solo lo
  lee si el nombre de arriba es el de ese cliente (el de tu agenda, «Nombre (Conv·AU)», o su número). Si abres
  WhatsApp por tu cuenta u otro chat, no lee nada de él. El Centro de envío todavía no lo activa.
- **Nunca toca, escribe ni desliza:** solo lo que ya está en la pantalla.
- **Quién escribió:** tuyo = burbuja a la derecha y con palomitas; del cliente = a la izquierda y sin palomitas. Si
  las dos señales no coinciden, ese mensaje se descarta (mejor perder uno que equivocarse de persona).
- **El día y la hora:** la hora de cada burbuja y el día por la etiqueta de WhatsApp (HOY, AYER, el día de la
  semana o la fecha). Sin etiqueta a la vista, sale «fecha no segura»: no se inventa.
- **En la ficha**, debajo de lo del Bluebird, aparece **«Lo que leyó en WhatsApp (prueba)»** al volver de ese chat:
  cada mensaje con «Tú» o «Cliente», su día y hora, y cuántos descartó y por qué. **«Copiar lo leído»** copia eso
  con la pantalla tal cual, para pegarlo en el chat con Claude y ajustar el lector a tu WhatsApp.

## Cómo se comprobó

- `ConversacionWhatsAppTest` (nueva, 12 pruebas JUnit): las horas, los días de las etiquetas, quién escribió con
  su día y hora, el descarte cuando las señales no coinciden, mensajes largos de cada lado, la fecha que no se
  inventa, editado, borrado, audio, el aviso de cifrado, lo que no tiene hora, el recorte a 300 caracteres, la caja
  de escribir, si el chat es del cliente, los 10 minutos, que de otro chat no se guarda nada y los renglones de la
  ficha.
- `herramientas/compilar-local.py` completo (los pasos del CI, con las pruebas de Kotlin) y `pasos-del-ci.py`.
- Balance de llaves de los Kotlin tocados, XML bien formado y los 39 validadores node.
- **Falta:** probarlo en el Xiaomi de Angel (los ids y la forma en que WhatsApp entrega su pantalla se confirman con
  «Copiar lo leído»).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/.../ConversacionWhatsApp.kt` | Nuevo: qué es cada texto de la pantalla del chat (quién, hora, día, editado, borrado, medios) y si el chat es del cliente |
| `native-plugins/nucleo/.../LectorWhatsAppEstado.kt` | Nuevo: el chat esperado (10 min), lo leído en memoria y los textos de la ficha |
| `native-plugins/nucleo/test/.../ConversacionWhatsAppTest.kt` | Nuevo: sus pruebas |
| `native-plugins/lector/.../LectorWhatsApp.kt` | Nuevo: el servicio de accesibilidad que lee la pantalla de WhatsApp |
| `native-plugins/lector/res/xml/lector_whatsapp.xml` · `res/values/strings_lector_whatsapp.xml` | Nuevos: su configuración (solo WhatsApp y Business) y lo que dice en Accesibilidad |
| `native-plugins/nativesheet/.../FichaWhatsAppGala.kt` | Nuevo: la tarjeta de la ficha con «Copiar lo leído» |
| `native-plugins/nativesheet/.../FichaHojaGala.kt` | La monta, la pinta y la repinta al volver |
| `native-plugins/gala/.../GalaWhatsApp.kt` | `abrirEn` con la clave del cliente deja anotado su chat |
| `native-plugins/mensaje/.../MensajeNativo.kt` | «Enviar» a un cliente la pasa (a una referencia, no) |
| `native-plugins/gala/.../Gala.kt` | `LECTOR_WHATSAPP` |
| `.github/workflows/build-apk.yml` | Paso «Declarar el lector de WhatsApp en el manifest» |
| `CLAUDE.md` · `PLAN-GALA.md` §57 · `MAPA-DE-LA-APP.md` | §12: reabierto solo así; la especificación; el mapa |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v523 |

**Lleva APK nuevo** (Kotlin).
