# v534 · «Mandar a la PAX» a la primera, y el plan gris con su nombre

Angel (3-dic), con la foto de la ficha: «a veces sale esto [«El Bluebird no contestó. Revisa que tenga internet y el
lector prendido en Accesibilidad.»] y no manda los datos, cuando la PAX está conectada a internet; debo mandar o volver
a presionar para que funcione».

## Por qué pasaba

El número no va directo del celular al Bluebird: el celular lo deja en Firebase y el Bluebird lo recoge de ahí. Cuando
un equipo pierde la conexión, Firebase reconecta solo, pero no en el acto. Espera su turno: 1 s después de la primera
falla, y cada falla 1.3 veces más, hasta 30 s. Esto se leyó del propio código de Firebase (firebase-database 22.0.1, la
versión que trae el APK). Firebase no se entera de que regresó la red.

Entre cliente y cliente el Bluebird apaga la pantalla, y el celular va en la bolsa. Así dormidos, los equipos acumulan
fallas. Al despertarlos, el siguiente intento de Firebase podía tardar **entre 9 y 30 s**, y el celular se rendía a los
**8**. En ese momento quitaba el pedido, así que el Bluebird ya no lo encontraba al reconectar. Para la segunda vez la
conexión ya estaba arriba, por eso funcionaba.

Tu foto lo confirma: a las 20:02 la ficha decía «Lo último que vio el Bluebird (19:22)». Durante 40 minutos no había
llegado nada del Bluebird.

## Qué cambia para el gestor

- **Se toca una vez.** Al tocar «Mandar a la PAX», si el celular perdió la conexión con Firebase, la recupera en ese
  momento, sin esperar su turno.
- **El Bluebird se conecta al despertar.** Al prender la pantalla o desbloquearlo, reconecta si hace falta y avisa que
  está listo. Así, para cuando abres «Búsqueda de clientes», ya está conectado. De paso, «Lo último que vio el
  Bluebird» en la ficha enseña la hora real.
- **Si tarda, la ficha espera en lugar de rendirse.** Si no tienes conectado el teclado Bluetooth, a los 8 s ya no sale
  el error. Sale «El número ya salió de tu celular; el Bluebird todavía no lo toma (lo último que supe de él: 19:22).
  Sigo esperando…», y el Bluebird lo escribe en cuanto se conecta. Con el teclado Bluetooth listo, a los 8 s se manda
  por el teclado, igual que antes.
- **Si de plano no llega, a los 30 s te dice dónde se quedó:**
  - «El número no salió de tu celular en 30 s: no hay conexión con Firebase. Revisa tu señal…»
  - «El número salió, pero el Bluebird no lo tomó en 30 s (lo último que supe de él: 19:22). Revisa que tenga
    internet…»
- Si Firebase rechaza el pedido, la ficha lo dice al instante con el motivo, sin esperar 8 s.

**Hay que instalar este APK en los dos: el celular y el Bluebird.** Con el celular nuevo ya mejora. El Bluebird nuevo
agrega su parte al despertar. La ficha avisa si el Bluebird sigue con la v533.

«Pegar en la PAX» también mejora con el Bluebird nuevo. Su espera en el celular sigue siendo de 8 s.

## El plan gris salía «plan sin nombre»

Angel (3-dic), con fotos: cuando el plan «Regularizacion Especial» sale con el encabezado verde, el lector lo lee bien.
Cuando sale en gris, la ficha dice «Campaña · plan sin nombre».

**No es el color:** el lector no ve colores, lee el texto. El nombre del plan lo buscaba justo debajo de «El mejor plan
para (cliente)», que es lo que dice el encabezado verde. El gris dice otra cosa: **«Plan para diferir el atraso en
pagos»**. Sin ese renglón, no encontraba el nombre. Las cifras sí las leía bien ($779 · 0 semanas), porque no dependen
del encabezado.

**Ahora** reconoce los dos encabezados, y la ficha dice «Campaña · Regularizacion Especial» en los dos casos.
- El gris no trae nombre de cliente, así que con él no sale el aviso «el plan dice otro nombre».
- Si un cliente tiene uno verde y uno gris con el mismo nombre, se guardan aparte: uno no borra al otro.

Esto también es del Bluebird: hay que instalarle el APK nuevo.

## Cómo va

| Equipo | Cuándo | Qué hace |
|---|---|---|
| Celular | Al tocar | Si Firebase está desconectado, reconecta ya (`FirebaseNativeBridge.reconectar`) |
| Celular | A los 4 s | Si Firebase no ha confirmado el pedido pero dice estar conectado, la conexión se quedó colgada: reconecta |
| Celular | A los 8 s | Con el teclado listo, manda por el teclado (como antes). Si no, deja el pedido y dice «Sigo esperando…» |
| Celular | A los 30 s | Quita el pedido y dice si el número no salió del celular o si el Bluebird no lo tomó |
| Bluebird | Al prender la pantalla o desbloquear | Si está desconectado, reconecta ya; manda su latido, y si a los 4 s no está confirmado y Firebase dice que sí está conectado, reconecta |
| Bluebird | Con la pantalla en uso | Cada 10 s como mucho: si está desconectado, reconecta |

Para reconectar se usa `goOffline()` y luego `goOnline()`. Eso cierra la conexión, aunque esté colgada, y pone en cero
la espera para el siguiente intento. Lo escrito mientras tanto no se pierde: sigue en la cola del disco y sale al
reconectar. Las escuchas siguen puestas. Nunca reconecta dos veces en menos de 10 s, para no cortar un intento recién
empezado (con poca señal, conectar tarda unos segundos). Entre una vez y otra, Firebase reintenta solo y seguido,
porque su espera quedó en cero.

El Bluebird atiende un pedido hasta 60 s después de escrito, más que los 30 s que espera el celular. Así, si lo recibe
al final, todavía lo escribe.

## Cómo se comprobó

- **`PaxBluebirdTest`, en JUnit** (3 pruebas nuevas, 8 en total):
  - al empezar, reconecta solo si está desconectado;
  - sin confirmación, reconecta solo si Firebase dice estar conectado. Si no lo está, ya está reconectando y no se le
    interrumpe;
  - a los 8 s: teclado si está listo; si no, seguir esperando, o rendirse con el interruptor apagado;
  - los tiempos van en orden (4 s < 8 s < 30 s < 60 s de vigencia);
  - los textos de la espera, con la hora del Bluebird (19:22, como en la foto) y sin ella; ninguno vacío.
- **`LecturaPaxTest`** (1 prueba nueva): el plan gris con lo de la foto ($779, $0, $108, 0 semanas, $779), sin cajas y
  con cajas en cualquier orden. Lee «Regularizacion Especial» sin nombre de cliente, la ficha ya no dice «plan sin
  nombre», su clave no pisa a la del verde y el título «Planes de pago» no se confunde con el encabezado.
- **`herramientas/compilar-local.py`:** los mismos pasos que el CI. Todo en verde: el APK compila y pasan las 694
  pruebas de Kotlin sin fallas (690 antes, más las 3 nuevas de `PaxBluebird` y la del plan gris).
- **`balance-kotlin.py`** sobre los archivos tocados.

Lo que solo se ve en los equipos: tocar «Mandar a la PAX» con el Bluebird recién despertado y comprobar que lo escribe a
la primera.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | `reconectar(motivo)`: reconecta ya, nunca dos veces en menos de 10 s; el diagnóstico cuenta las reconexiones |
| `native-plugins/nucleo/java/…/PaxBluebird.kt` | `CONFIRMAR_MS`, `ESPERA_TOTAL_MS`, cuándo reconectar, qué hacer a los 8 s (`alVencer`) y los textos de la espera |
| `native-plugins/nucleo/test/…/PaxBluebirdTest.kt` | Sus 3 pruebas nuevas |
| `native-plugins/nativesheet/java/…/FichaPaxGala.kt` | Reconecta al tocar y a los 4 s, espera hasta 30 s sin el teclado y dice dónde se quedó |
| `native-plugins/lector/java/…/LectorBanco.kt` | En el Bluebird: reconecta al prenderse la pantalla o desbloquearse, y con la pantalla en uso |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | El pedido y el latido avisan cuando Firebase los confirma |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | El nombre del plan también debajo de «Plan para …» (encabezado gris), sin «para»; su clave lleva lo que dice ese encabezado. `BUILD_LECTOR` a v534 (la ficha avisa si el Bluebird sigue con la anterior) |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | La prueba del plan gris |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `PAX_RECONECTAR` (false = como la v533) |
| `PLAN-GALA.md` | §59 |
| `MAPA-DE-LA-APP.md` | El nodo, el lector, el módulo y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v534 |
