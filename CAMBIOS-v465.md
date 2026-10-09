# v465 · Los intentos de contacto, compartidos entre los teléfonos del gestor

García usa dos teléfonos con la misma cuenta. Hoy decía 1029 en uno y 995 en el otro: cada teléfono
guardaba sus propios intentos (escrito, WhatsApp, ficha vista, recado), y la regla de los 3 días no lo
protegía entre teléfonos. Angel pidió guardarlos en Firebase («Sí, hazlo y al terminar haz merge»).
La especificación está en `PLAN-GALA.md` §32.

## Paso manual: la regla de Firebase (una vez por gestor)

Las reglas de Firebase solo dejan escribir en los nodos que nombran. Hay que agregar el nodo nuevo
`intentosContacto` en el proyecto de **cada** gestor:

1. Firebase Console → el proyecto del gestor → Realtime Database → pestaña «Reglas».
2. Pegar el bloque completo de `REGLAS-FIREBASE.txt`. Es el de siempre más esto:
   ```
   "intentosContacto": {
     ".read": "auth != null",
     ".write": "auth != null"
   }
   ```
3. «Publicar».
4. En cada teléfono del gestor, cerrar la app por completo (quitarla de recientes) y volver a abrirla.
   Sin la regla, Firebase cancela la escucha del nodo y no la vuelve a intentar sola: hay que reabrir la
   app.

Sin la regla, la app sigue como en la v464, cada teléfono con lo suyo. El diagnóstico (Herramientas →
Permisos) dice «intentos compartidos ⚠️ Permission denied — falta la regla intentosContacto en Firebase
(REGLAS-FIREBASE.txt)».

## Qué cambia para el gestor

- **Lo que hace en un teléfono lo ven los otros:** escribir, abrir WhatsApp, ver la ficha y mandar un
  recado.
  - **Hoy por contacto** cuenta igual en todos: a quién puedes contactar, la ruta, los revisados.
  - **La regla de los 3 días vale entre teléfonos:** al que le escribiste ayer desde el Samsung, el
    Honor no te lo ofrece.
  - **Las marcas de hoy** («Escrito 10:42», «Escritos hoy») salen en Clientes y en Hoy de los dos.
  - **La ficha** cuenta el historial de 30 días y «Puedes volver a escribirle el…» con todo.
- **Lo que cada teléfono ya tenía se sube solo** en su primer arranque con la v465 y la regla puesta:
  los últimos 30 días.
- **Si el último mensaje salió del otro teléfono,** la ficha dice «Último mensaje · ayer, 10:42» y abajo
  «El texto de ese mensaje no está en este teléfono.». Antes enseñaba uno más viejo como si fuera el
  último.
- **Hoy se actualiza solo** cuando llega un intento del otro teléfono. Clientes lo toma al volver a su
  pestaña.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `INTENTOS_COMPARTIDOS` en false: como en la v464. Ni lee ni escribe el nodo, y cada teléfono se
  queda con lo suyo.
- Los demás, como en la v464.

## Cómo se comprobó

- JUnit:
  - `ContactoCompartidoTest` (6 pruebas nuevas): la clave y el valor; leer el nodo con basura; unir sin
    repetir; qué subir y qué borrar (30 días); el tope de 60 por cliente; rutas inválidas.
  - `MarcasHoyTest.marcaDesdeIntentos`: la marca de hoy desde los intentos (el recado no es marca) y
    unir dos marcas.
  - `FichaConsultaTest.ultimoSinTexto`: el último escrito sin texto en este teléfono; los días del
    Centro sin hora no cuentan.
  - `HoyContactoTest` y `ContactoTest` siguen en verde.
- `REGLAS-FIREBASE.txt`: el bloque se parsea como JSON y tiene los 9 nodos.
- Fotos de Paparazzi nuevas, revisadas:
  - `galaContactoCompartido`: una parada y tres clientes escritos «desde el otro teléfono». Hoy dice
    «Ruta: contactados 1» y la cifra baja de 214 a 210.
  - `galaContactoCompartidoZona`: «Revisados hoy · 3», con «Escrito 11:00», «10:55» y «10:50».
  - `fichaGalaEscritoDeOtroTelefono`: «Último mensaje · ayer…», «El texto de ese mensaje no está en
    este teléfono.» y «Puedes volver a escribirle el sábado 10».
- Las demás fotos de Hoy y de las hojas, revisadas en sus hojas de contacto: sin cambios a la vista.
- `herramientas/compilar-local.py` completo: los 60 pasos que corre aquí (de los 66 del CI; los otros 6
  los cubre el entorno) **en verde** en 8.4 min, hasta el APK y su verificación, con todas las pruebas
  JUnit.
- Validadores en verde: `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`,
  `marco-que-crece`, `include-pisa-id`, `ciclo-de-vida`, `conexiones-mensaje`, `sin-webview`,
  `hoja-mensaje-bandera` y `balance-kotlin`.

## Límites

- **No se ha probado en un teléfono ni contra un Firebase de verdad:** aquí no hay acceso a los
  proyectos. Lo primero que hay que ver tras poner la regla es el diagnóstico. «intentos compartidos N»
  sin ⚠️ quiere decir que lee el nodo.
- **Sin sesión nativa** (un teléfono que sigue con el WebView) no sube nada. Lo sube la siguiente vez
  que haya sesión.
- **No se comparten los textos** de los mensajes (la memoria), ni lo de antes de la v455 que solo vive
  en la memoria o en el Centro de envío.
- **Clientes no se repinta solo** con un intento del otro teléfono: lo toma al volver a su pestaña.
- **Si los dos teléfonos se usan al mismo tiempo sin señal,** cada uno ve lo suyo hasta que vuelve la
  señal. Firebase guarda las escrituras en disco y las manda al volver.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §32: la especificación; Decisiones pasa a §33, con dos decisiones nuevas |
| `REGLAS-FIREBASE.txt` | El nodo `intentosContacto` en el bloque, y qué pasa sin él |
| `native-plugins/nucleo/java/…/ContactoCompartido.kt` | **Nuevo.** El nodo: clave, valor, leer, unir, qué subir y qué borrar |
| `native-plugins/nucleo/test/…/ContactoCompartidoTest.kt` | **Nuevo** |
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | `deIntentos` y `unir`: las marcas de hoy de los otros teléfonos |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `ultimoSinTexto` y `SIN_TEXTO_AQUI` |
| `native-plugins/nucleo/test/…/MarcasHoyTest.kt` · `FichaConsultaTest.kt` | Una prueba nueva en cada uno |
| `native-plugins/gala/java/…/IntentosCompartidos.kt` | **Nuevo.** Sube, reconcilia en su hilo y entrega los de los otros teléfonos |
| `native-plugins/gala/java/…/GalaEstado.kt` | Cada intento se sube; las marcas de hoy juntan las de los otros teléfonos |
| `native-plugins/gala/java/…/ContactoLector.kt` | Junta los intentos de arriba |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `INTENTOS_COMPARTIDOS` |
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | Observa `intentosContacto`; `errorDeNodo` |
| `native-plugins/ajustes/java/…/AjustesNativos.kt` | Engancha la reconciliación al cargar los plugins |
| `native-plugins/ajustes/java/…/DiagnosticoNativo.kt` | «intentos compartidos» y, sin la regla, qué falta |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` | Hoy se rearma cuando llega un intento de otro teléfono |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | El último mensaje sin su texto en este teléfono |
| `herramientas/fotos-paparazzi/Base.kt` · `HoyFotos.kt` · `HojasFotos.kt` | `intentosDeOtroTelefono` y las fotos nuevas |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El nodo, las piezas, el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v465 |

Esta versión **necesita APK nuevo** (es Kotlin): llega con el merge a `main`. **Y la regla de Firebase en
cada proyecto.**
