# v491 · «Mandar a la PAX» borra el campo antes de escribir

Angel mandó un video de su PAX (25-oct): en «Búsqueda de clientes» teclea el número, da buscar y sale el
cliente. «Para buscar a otro tengo que borrar el número de cliente anterior y poner uno nuevo, ¿eso no hace
la app?». No lo hacía: el número nuevo habría salido pegado al anterior. La especificación está en
`PLAN-GALA.md` §45 (v491); la decisión, en §46.

## Qué cambia para el gestor

- Al tocar «Mandar a la PAX», primero se borra lo que tenga el campo de la PAX; después se escriben los
  números del cliente y se da Enter. Ya no hace falta borrar a mano el número de la búsqueda anterior.
- Cómo borra: Ctrl+A y Retroceso (selecciona todo y lo borra, como en una computadora) y, por si la app de
  la PAX no entiende Ctrl+A, Fin y 25 retrocesos. Si el campo ya estaba vacío, no pasa nada.
- Borra el campo donde esté el cursor de la PAX: úsalo con la búsqueda abierta, como hasta ahora.
- El envío completo tarda menos de 3.5 segundos.
- No toca la pantalla de la PAX ni entra a otras opciones: solo teclea.

## Interruptores

`Gala.MANDAR_PAX` sigue igual: en false, la ficha de la v488, sin el botón.

## Cómo se comprobó

- JUnit, `TecladoPaxTest.borraElCampo` (nueva): Ctrl apretado, A con Ctrl y los dos soltados, en ese orden;
  Retroceso, Fin y los 25 retrocesos, sin Shift; los retrocesos alcanzan para el número más largo con
  guiones y #; el envío es borrar, los números y Enter, en ese orden; las teclas nuevas caben en el
  descriptor del teclado. `esRapido`, con el borrado incluido, menos de 3.5 s. `TecladoPaxTest` en verde (8).
- `herramientas/compilar-local.py` completo **en verde** en 5.3 min: los 68 pasos que corre aquí (de los
  74 del CI), hasta el APK y su verificación, con las 589 pruebas JUnit (46 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `override-en-clase`, `miembros-fuera` y `claves-prefs`.

## Límites

- Solo se ve con la PAX que Ctrl+A funcione en su app; si no lo entiende, los retrocesos borran desde el
  final.
- **Pendiente de confirmar con la PAX:** la app manda el número sin guiones (0101042840080817) y Angel lo
  teclea con guiones. Si la búsqueda de la PAX no lo encuentra sin guiones, la siguiente versión manda
  también los guiones.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/TecladoPax.kt` | `reportesBorrar`, `reportesMandar`, `reporte` con modificadores, `BORRAR`, `FIN`, `CTRL`, `RETROCESOS` |
| `native-plugins/nucleo/test/…/TecladoPaxTest.kt` | `borraElCampo`; `esRapido` con el borrado |
| `native-plugins/nativesheet/java/…/TecladoBluetooth.kt` | Manda `reportesMandar`: borrar, números y Enter |
| `PLAN-GALA.md` | §45: v491; §46: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El borrado del campo |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v491 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
