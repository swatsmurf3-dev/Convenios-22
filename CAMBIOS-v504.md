# v504 · «Generar resumen» en la ficha

Angel (13-nov): «en cada ficha de cliente una opción que diga generar resumen, para que me copie o genere un texto
directamente al portapapeles con el nombre del cliente, número del cliente (el número de la cuenta no de teléfono),
días de atraso, sugerido, requerido y la información de la campaña (si tiene la información solamente)». La
especificación está en `PLAN-GALA.md` §51; las decisiones, en §46.

Va en la misma entrega que la v503 («Leer de la PAX»), que todavía no estaba en `main`.

## Qué cambia para el gestor

- En la ficha de cada cliente, debajo de la tarjeta del número y junto a «Leer de la PAX», el botón **«Generar
  resumen»**. Si el cliente no tiene número, sale solo y a lo ancho.
- Al tocarlo, el resumen queda **copiado en el portapapeles** y la ficha avisa «Resumen copiado: pégalo donde lo
  necesites.». Por ejemplo:

  ```
  JUAN CARLOS MENDEZ ORTIZ
  Número de cliente: #01-00-01234-0000001
  Días de atraso: 23
  Pago sugerido: $1,339
  Pago requerido: $971
  Campaña: Regularizacion Legendaria · Total $1,033 · Inicial $1,033 · 0 semanas
  ```

- **El número es el de la cuenta**, como sale en la tarjeta; el teléfono no va.
- **Sugerido y requerido:** si acabas de usar «Leer de la PAX» en ese cliente, van las cifras que leyó el Bluebird,
  que son las más nuevas. Si no, las que tiene guardadas el cliente.
- **Campaña, solo si la hay:** la que leyó el Bluebird en ese cliente (un renglón por plan, sin la promoción) o, si
  no, la oferta de la PAX que anotaste en la hoja de Cobrar en los últimos 7 días («Campaña: regulariza con $1,033
  (oferta de la PAX, la de ayer, lunes 10)»). Sin campaña, ese renglón no sale.
- Si falta otro dato (días de atraso, sugerido o requerido), dice «sin dato» en lugar de desaparecer.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `RESUMEN_FICHA` (nuevo): en false, la ficha sin «Generar resumen», como en la v503.

## Cómo se comprobó

- JUnit, `ResumenClienteTest` (nueva, 5 pruebas): el orden y el formato; el número de la cuenta y nunca el teléfono;
  «sin dato» en lo que falta (cero días de atraso sí es un dato); lo del Bluebird manda sobre lo del cliente; la
  campaña solo si la hay, la del Bluebird antes que la oferta de la PAX, y un plan con otro nombre no entra.
- `LecturaPaxTest` y las demás siguen en verde.
- `herramientas/compilar-local.py` completo **en verde** (6.3 min): los pasos del CI que corren aquí, con las 48
  clases de pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/ResumenCliente.kt` | Nuevo: el texto del resumen |
| `native-plugins/nucleo/test/…/ResumenClienteTest.kt` | Nuevo |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | «Generar resumen» y copiarlo |
| `native-plugins/nativesheet/res/layout/sheet_cliente_gala.xml` | `fgResumen` junto a `fgLeerPax`, en un renglón |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` | Monta el renglón con cualquiera de los dos interruptores |
| `native-plugins/gala/java/…/Gala.kt` | `RESUMEN_FICHA` |
| `PLAN-GALA.md` | §51: la especificación; §46: las decisiones; §50: lo leído se guardará en una versión siguiente |
| `CAMBIOS-v503.md` | Lo leído se guardará en una versión siguiente (esta versión es el resumen) |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El botón, la pieza pura y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v504 |

Esta versión **necesita APK nuevo** porque cambia Kotlin y XML. Llega con el merge a `main`.
