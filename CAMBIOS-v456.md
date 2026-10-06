# v456 · La ficha para consultar

Lo pidió Angel: la app es su directorio de clientes. La ficha enseña arriba lo que consulta. Es el
lienzo «Gala · contacto», sección 2, más «Compartir», que lo pidió al aprobarlo. La especificación
está en `PLAN-GALA.md` §28.

## Qué cambia para el gestor

- **«Compartir» arriba, junto a Editar.** Ya existía abajo, junto a Pendientes y No contactar, pero no
  se veía. Ahora el texto lleva:
  - nombre, número de cliente, teléfono, domicilio y zona;
  - lo del banco con su fecha;
  - la nota;
  - lo que se sabe (los últimos 3);
  - las referencias.
- **Contacto**, después de los datos:
  - el último mensaje que le mandaste, con su texto («Último mensaje · lunes 5, 10:42»);
  - «Este mes: 3 mensajes · 1 recado»;
  - **«Puedes volver a escribirle el jueves 8»**, con la misma regla de 3 días que Hoy.
- **Del banco:** pago requerido, sugerido y días de atraso, con la fecha de esos datos («datos del 3
  oct»). Si no se sabe la fecha, dice «sin fecha».
- **Lo que sabes:** lo que escribiste en «Detalles a saber», con su fecha («5 oct · dice que paga el
  sábado»).
  - Se guarda al mandar el mensaje y ya no se pierde al cerrar la app.
  - Vuelve solo a la hoja Mensaje durante 7 días.
- **Historial de contacto (30 días)**, en lugar de los siete días de «Mensajes recientes»:
  - escritos y recados en dorado;
  - WhatsApp abiertos y fichas vistas en gris.
- **Referencias, para localizarlo:** nombre y teléfono, con copiar y **«Recado»**.
  - «Recado» cierra la ficha y abre Mensaje como recado a esa referencia, con su nombre y teléfono ya
    puestos.
  - El recado solo pide que el cliente te busque: no habla del crédito.
  - Una referencia sin teléfono completo sale sin recado.
- En los clientes de ruta, «Sin cifras registradas» ahora dice «Sin convenio · Agregar convenio».

**Las referencias aparecen cuando se cargan con la ruta del banco.** La app no las escribe: vienen en
los archivos del banco. `herramientas/referencias-banco.py` las saca de ahí. Con los archivos que
mandaste salen **334 referencias de 177 clientes** (326 con teléfono), sin repetir. Hasta que se
carguen, la sección no sale.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `FICHA_CONSULTA` en false: la ficha de la v455.
- `SABES` en false: «Detalles a saber» se olvida al cerrar la app, como antes.
- Los demás, como en la v455.

## Cómo se comprobó

- `FichaConsultaTest` (5 pruebas nuevas):
  - lo del banco y su fecha;
  - lo que sabes: guardar, no repetir, tope de 10 y los 7 días;
  - las referencias, sin repetir teléfono;
  - el último mensaje;
  - el texto de compartir.
- Fotos de Paparazzi nuevas, revisadas: `fichaGalaConsultaArriba` (Compartir junto a Editar),
  `fichaGalaConsulta` (contacto, del banco, lo que sabes) y `fichaGalaConsultaHistorial` (historial y
  referencias con recado).
- `herramientas/referencias-banco.py`, corrido sobre tus archivos, solo con conteos y sin datos
  personales:
  - un fijo de 7 dígitos sin lada se deja tal cual, porque la lada no se inventa (Victoria y Jaumave
    tienen distinta);
  - ese número se puede copiar, pero no tiene recado.
- `herramientas/compilar-local.py` completo, con la v455 y la v456 juntas: los 62 pasos del CI **en
  verde** en 5.7 min, hasta el APK y su verificación, con todas las pruebas JUnit.
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `hoja-mensaje-bandera`,
  `sin-webview` y `balance-kotlin`.

## Límites

- No se ha probado en un teléfono.
- La fecha del banco: la app nunca guardó cuándo llegaron los datos del banco. Usa `fechaDato` si llega
  con el archivo; si no, la fecha en que capturaste las cifras en Mensaje.
- «Lo que sabes» guarda lo que había en el campo al escribir el mensaje. Si lo cambias después de
  «Escribir mensaje», se guarda lo de antes.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §28: la especificación; Decisiones pasa a §29 |
| `CLAUDE.md` | §11: las referencias solo para el recado de localización (la razón de Angel) |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | **Nuevo.** Lo del banco y su fecha, lo que sabes, referencias, último mensaje, compartir |
| `native-plugins/nucleo/test/…/FichaConsultaTest.kt` | **Nuevo** |
| `native-plugins/nucleo/java/…/MensajeCrudo.kt` | `sabes` y `referencias` no viajan al servidor |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | **Nuevo.** Las secciones de la ficha para consultar |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` | Mete las secciones, «Compartir» arriba, el texto de «Agregar convenio» |
| `native-plugins/nativesheet/java/…/AccionesFicha.kt` | Compartir con el texto nuevo |
| `native-plugins/mensaje/java/…/MensajeNativo.kt` | Abrir como recado a una referencia; guardar y reponer «Detalles a saber» |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `FICHA_CONSULTA` y `SABES` |
| `herramientas/referencias-banco.py` | **Nuevo.** Las referencias de los archivos del banco, en JSON |
| `herramientas/fotos-paparazzi/HojasFotos.kt` | Las fotos de la ficha para consultar |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | `FichaConsulta`, los campos `sabes` y `referencias`, los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v456 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`.
