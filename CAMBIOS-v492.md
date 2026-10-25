# v492 · «Mandar a la PAX» se queda conectado entre un envío y otro

Angel instaló la v491 (25-oct): «funciona, me doy cuenta que cada que presiono mandar a pax, manda la
solicitud? Por eso tarda un poco, ¿hay forma de que se mantenga conectado?». Y: «con la aplicación que probé
el teclado nunca se cerró en la pax». Hasta la v491 el celular se conectaba a la PAX en cada envío y se
desconectaba al terminar. La especificación está en `PLAN-GALA.md` §45 (v492); las decisiones, en §46.

## Qué cambia para el gestor

- El primer «Mandar a la PAX» se conecta como hasta ahora. Los siguientes ya no esperan: el teclado se queda
  conectado a la PAX y el número se escribe en el acto (unos 2 segundos el número más largo, casi todo para
  borrar el campo).
- Sigue conectado de una ficha a otra: cierras la ficha, abres la del siguiente cliente y mandas sin esperar.
- La primera vez, después de vincular la PAX en el panel, también se queda conectada: el primer envío ya no
  espera.
- Se suelta solo:
  - si se apaga la pantalla del celular o sales de la app (Android suelta el teclado de una app que no está
    al frente);
  - a los 10 minutos sin mandar;
  - con «Cancelar» en el panel, o si algo falla.

  Después de soltarse, el siguiente envío vuelve a conectarse y tarda como antes.
- Si la PAX se apagó o se alejó, el siguiente envío la vuelve a conectar (con los 8 segundos de siempre para
  contestar).
- Si cierras la ficha mientras dice «Mandando a la PAX…», el número llega igual a la PAX, sin aviso.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `PAX_CONECTADA` (nuevo): en false, se desconecta después de cada envío y de vincular, como en la v491.
- `MANDAR_PAX` sigue igual: en false, la ficha de la v488, sin el botón.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.esRapido`: recién conectada la PAX, el envío del número más largo tarda menos de
  3.5 s (con `PAX_CONECTADA` en false, hasta soltarla); ya conectada, 2 s (sin la espera antes de la primera
  tecla); lo que se queda conectado sin mandar, entre 5 y 30 minutos. `TecladoPaxTest` en verde (8).
- Las 16 fotos de la PAX (normal y Modo Sol) salen como en la v491: la pantalla no cambia.
- `herramientas/compilar-local.py` completo **en verde** en 5.6 min: los 68 pasos que corre aquí (de los
  74 del CI), hasta el APK y su verificación, con las 589 pruebas JUnit (46 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`, `sol-gala`,
  `hilos`, `ciclo-de-vida`, `marco-que-crece`, `override-en-clase`, `miembros-fuera`, `raiz-de-hoja`,
  `vistas-de-textura`, `include-pisa-id`, `cierre-diferido` y `claves-prefs` (con su prueba negativa);
  `calientes`, igual que en la v491.

## Límites

- Que la PAX acepte el teclado conectado todo el rato y siga mostrando su teclado en pantalla solo se ve con
  la PAX (Paparazzi no tiene Bluetooth). Angel lo vio con la app de teclado que probó.
- Con la pantalla apagada Android suelta el teclado: las apps de teclado lo evitan con una notificación fija.
  Esta versión no la trae (`PLAN-GALA.md` §46).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | `Modo.LISTA`: después de escribir o de vincular se queda conectado; el siguiente envío a la misma PAX escribe en el acto; se suelta a los 10 min sin mandar, si Android quita el registro o cierra el perfil |
| `native-plugins/nativesheet/java/…/TecladoPaxSesion.kt` | Nuevo: un teclado para toda la app; la ficha que se ve recibe lo que cuenta |
| `native-plugins/nativesheet/java/…/FichaPaxGala.kt` | Usa `TecladoPaxSesion`; al cerrarse ya no suelta el teclado (solo con el panel abierto); `alArrancar` |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` | `alArrancar` le avisa a la PAX |
| `native-plugins/gala/java/…/Gala.kt` | `PAX_CONECTADA` |
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `INACTIVIDAD_MS` (10 min) |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `esRapido`: ya conectada y la inactividad |
| `PLAN-GALA.md` | §45: v492; §46: sus decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El teclado que se queda conectado y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v492 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
