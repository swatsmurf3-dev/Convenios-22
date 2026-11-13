# v505 · El lector dice qué ve el Bluebird

Angel (13-nov), con la v503 y la v504 instaladas: «En mi celular ya presione leer pax Pero no sucede nada» y «Solo se
queda en esperando». El lector del Bluebird estaba prendido (su latido llegaba a la ficha), pero no reconocía ninguna
pantalla de la app del banco, y la ficha no tenía cómo decir por qué. La especificación está en `PLAN-GALA.md` §52;
las decisiones, en §46.

## Qué cambia para el gestor

- **Hay que instalar el APK nuevo en los dos equipos**, el celular y el Bluebird. Si el Bluebird se queda con el
  anterior, la ficha lo dice: «En el Bluebird está una versión anterior de Conv·AU: instálale el APK nuevo para que
  lea.»
- El lector del Bluebird **reconoce más formas de pantalla**:
  - la barra de pasos aunque falte uno o vengan todos juntos;
  - la etiqueta y su cifra aunque Android las dé en un solo texto («Atraso $948 Moratorios $23»), y los dos
    renglones juntos («Atraso, Moratorios, $948, $23»), cada cifra con su etiqueta;
  - las pantallas del banco aunque no se vea la barra.
- **Lee la pantalla cuando termina de armarse** y de la app que avisó: un aviso del reloj del sistema ya no le hace
  leer otra cosa.
- Mientras no llega nada, **la ficha dice por qué**, debajo de «Del Bluebird · esperando»:
  - «Lo último que vio el Bluebird (12:09): <la app> · 42 textos · 5 de 5 pasos de la barra.»: qué app vio, cuántos
    textos y cuántos pasos de la barra encontró;
  - «El Bluebird ve la app del banco pero no reconoció la pantalla (12:09). Toca «Copiar lo leído» y mándalo para
    revisarlo.»: con ese texto se arregla en la versión siguiente;
  - «El Bluebird sigue en «Pago sugerido», que leyó a las 12:09, antes de que tocaras «Leer de la PAX». Si es de este
    cliente, sal de esa pantalla y vuelve a entrar.»;
  - «El lector está prendido, pero Android no le ha avisado de ninguna pantalla (12:09). En el Bluebird apágalo y
    préndelo otra vez en Accesibilidad.»

  Los que piden hacer algo salen en ámbar.
- **Qué sale del Bluebird:** lo de Pago sugerido, Pago requerido y los planes, como antes. De las pantallas que no
  reconoce, solo las que traen cifras («Pago sugerido», «Moratorios»…), y solo la última. Las del domicilio o los
  teléfonos no salen nunca.
- Todavía **no se guarda nada en el cliente**: primero, que lea.

## Cómo probarlo

1. Instala el APK en el celular y en el Bluebird. En el Bluebird, revisa que el lector siga prendido en Ajustes →
   Accesibilidad → «Conv·AU · lector del banco».
2. En el celular, abre la ficha del cliente y toca «Leer de la PAX».
3. En el Bluebird, abre en la app del banco el Pago sugerido de ese cliente (o el Pago requerido, o los planes).
4. Si en la ficha salen las cifras, ya lee. Si no, manda una captura de lo que dice la ficha debajo de «Del
   Bluebird» o, si sale «Copiar lo leído», tócalo y pega el texto en el chat.

## Interruptores

Ninguno nuevo. En `native-plugins/gala/java/mx/controla/convau/Gala.kt`, `LECTOR_BANCO` en false sigue apagando el
lector y la caja de la ficha.

## Cómo se comprobó

- JUnit, `LecturaPaxTest`: 12 pruebas, 2 nuevas.
  - `losTextosJuntos`: la barra en un solo texto; etiqueta y cifra juntas, de los dos lados; los dos renglones
    juntos, en orden, y a una etiqueta sin cifra no le toca la de la siguiente; el plan con cada dato junto a su
    etiqueta y con su renglón junto; «pagos semanales» no es «Semanal».
  - `elLectorCuentaLoQueVe`: el latido y lo visto se leen igual que se suben; cada mensaje del estado y cuándo va en
    ámbar; lo visto entra en «Copiar lo leído» solo si es de después de empezar; «sigue en la de antes» solo si el
    Bluebird no se movió; de lo que no reconoce, solo salen las pantallas con cifras.
  - `reconoceLasPantallas`: con 4 de 5 pasos; sin la barra, con las etiquetas del banco; un chat con las mismas
    palabras no se lee.
- `ResumenClienteTest` (5 pruebas) en verde.
- Las pruebas y la documentación ya no traen nombres ni números de clientes reales: los de las fotos se cambiaron
  por inventados.
- `herramientas/compilar-local.py` completo **en verde** (5.7 min): los pasos del CI que corren aquí, con todas las clases de
  pruebas JUnit, hasta el APK y su verificación.
- Validadores en verde y `node --check`.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | La barra con 4 de 5 pasos, como palabras; sin la barra, con las etiquetas del banco; las etiquetas dentro de cada texto; el latido, lo visto y el estado que dice por qué |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | 2 pruebas nuevas, las de reconocer y del estado al día; nombres inventados |
| `native-plugins/lector/java/…/LectorBanco.kt` | Lee la pantalla ya armada y en la ventana de la app que avisó; sube cuando cambia; aprende la app cada vez que se prende; el latido y lo visto |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | `latido` y `visto`, con la hora del servidor |
| `native-plugins/lector/res/xml/lector_banco.xml` | `flagIncludeNotImportantViews` y `flagRetrieveInteractiveWindows` |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | El estado con su porqué, en ámbar si pide algo |
| `native-plugins/nucleo/java/…/ResumenCliente.kt` · `native-plugins/nucleo/test/…/ResumenClienteTest.kt` | Nombre y número inventados en el ejemplo y las pruebas |
| `PLAN-GALA.md` | §52: la v505; §50 al día; §46: las decisiones; §51: el ejemplo con datos inventados |
| `CAMBIOS-v503.md` · `CAMBIOS-v504.md` | «La v505 lo guarda» pasa a «una versión siguiente»; el ejemplo con datos inventados |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El nodo `visto`, el latido y el lector al día |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v505 |

Esta versión **necesita APK nuevo en los dos equipos** porque cambia Kotlin y XML. Llega con el merge a `main`.
