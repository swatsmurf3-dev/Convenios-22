# v506 · Lo que lee el Bluebird se guarda en el cliente

Angel (13-nov), con la v505: «Ya detecta Pero no actualiza las cifras en la app». El Bluebird ya leía Pago sugerido y
Pago requerido de la app del banco, pero lo leído solo se veía en la caja «Del Bluebird» de la ficha. La
especificación está en `PLAN-GALA.md` §53; las decisiones, en §46.

## Qué cambia para el gestor

- **Lo que lee el Bluebird se guarda solo en el cliente**, sin otro botón: el requerido, el sugerido y la fecha de
  hoy. Desde ahí lo toman la hoja Mensaje, «Del banco», el renglón de Clientes, «Cifras nuevas» y «Generar resumen».
- Hace falta abrir en el Bluebird **Pago sugerido**, que trae el requerido y el sugerido. Si solo abres Pago
  requerido, la caja dice «Para guardarlo en el cliente, abre también Pago sugerido en el Bluebird.».
- La caja dice **«Guardado en el cliente.»**, y «Del banco» cambia ahí mismo a las cifras nuevas con «datos de hoy».
- **Días de atraso.** El Bluebird no los trae (su «Atraso» es en pesos):
  - si el banco dice **Atraso $0**, quedan en **0** (va al corriente);
  - si debe, se quedan los que tenía y la ficha dice de cuándo son: «Los días de atraso son del 4 nov: el Bluebird
    no los trae.». El resumen dice «Días de atraso: 23 (del 4 nov)»;
  - si debe y no tenía días, se quitan: debe, pero no se sabe cuántos.
- **Sin campaña.** El aviso del banco «El cliente no tiene planes de pago disponibles» ya no sale como pantalla no
  reconocida: la caja dice «Sin campaña: el banco dice que no tiene planes de pago.».
- **La campaña todavía no se guarda en el cliente**: falta ver leídas de verdad las pantallas de los planes. Con un
  cliente con campaña, ábrele los planes en el Bluebird y manda «Copiar lo leído».
- Solo se guarda lo que el Bluebird lea después de tocar «Leer de la PAX» (o «Mandar a la PAX») en esa ficha, como
  hasta ahora.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `GUARDAR_LECTURA` (nuevo): en false, lo que lee el Bluebird solo se ve, como en la v505.

## Cómo se comprobó

- JUnit:
  - `LecturaPaxTest`, 14 pruebas, 2 nuevas:
    - `laAppDelBancoDeVerdad`: lo que leyó el Bluebird de la app real (solo cifras), reconocido sin la barra, con
      sus cifras; y el aviso de «sin planes de pago»;
    - `loLeidoSeGuardaEnElCliente`: cada caso de lo que se escribe (al corriente, debe con días y sin días, ya
      guardado, sin sugerido, `fechaDato` vieja) y sus textos.
  - `FichaConsultaTest.losDiasDeAntes` y `ResumenClienteTest.losDiasDeAntes` (nuevas): de qué fecha son los días.
  - `ClientesGalaTest` en verde.
- `herramientas/compilar-local.py` completo **en verde** (5.5 min): los pasos del CI que corren aquí, con todas las clases de
  pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `aGuardar` (qué se escribe en el cliente), la pantalla «Sin planes de pago», los textos del guardado; `BUILD_LECTOR` a v506 |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `fechaDias` y la nota de los días en «Del banco» |
| `native-plugins/nucleo/java/…/ResumenCliente.kt` | «Días de atraso: 23 (del 4 nov)» |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | Guarda lo leído en el cliente y lo dice; «Sin campaña» |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` | Repinta «Del banco» cuando cambia ese cliente |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | La nota de los días de antes |
| `native-plugins/gala/java/…/Gala.kt` | `GUARDAR_LECTURA` |
| `native-plugins/nucleo/test/…` | `LecturaPaxTest`, `FichaConsultaTest`, `ResumenClienteTest` |
| `herramientas/archivos-del-banco.md` | El Bluebird también escribe las cifras; al escribir `diasAtraso`, se borra `diasFecha` |
| `PLAN-GALA.md` | §53: la v506; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los campos que escribe la ficha, `diasFecha`, el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v506 |

Esta versión **necesita APK nuevo en los dos equipos** porque cambia Kotlin: en el celular guarda; en el Bluebird
reconoce el aviso de «sin planes de pago». Si el Bluebird se queda con la v505, la ficha lo dice mientras no llegue
nada. Llega con el merge a `main`.
