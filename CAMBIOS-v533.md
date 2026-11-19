# v533 · «Pegar en la PAX» desde el texto seleccionado

Angel (19-nov):
- «¿Hay forma de copiar un texto en mi teléfono y mandarlo a la PAX?»
- «Donde tenga el cursor o donde tenga seleccionado, quiero una opción aparte».
- Para la opción escogió el menú que sale al seleccionar texto.

## Qué cambia para el gestor

- **En cualquier app del celular** (WhatsApp, notas, el navegador…): seleccionas un texto y en el menú de Android (Copiar,
  Compartir…) aparece **«Pegar en la PAX»**. También sale en **Compartir**: si alguna app no lo enseña en el menú del texto
  seleccionado, por ahí está.
- **En el Bluebird**, el texto va a la caja que tenga el cursor en la app del banco:
  - si en esa caja hay texto seleccionado, lo reemplaza;
  - si solo está el cursor, lo inserta ahí, sin borrar lo que ya estaba, y deja el cursor al final de lo pegado;
  - la letra gris de la caja vacía no cuenta como texto.
- **Revisa que quedó.** No le da a buscar ni a ningún botón, y no navega.
- **Si ninguna caja tiene el cursor**, no escribe nada y te dice que toques la caja donde va.
- **En el celular sale un aviso pequeño abajo** («Mandando a la PAX…» y luego qué pasó) que no tapa la app de donde vienes. Se
  cierra solo, y si lo tocas se cierra antes. El texto que seleccionaste no cambia.
- **Acepta** letras, acentos, ñ, emojis y saltos de línea, hasta 2,000 caracteres.
- **No necesitas abrir Conv·AU:** usa la sesión con la que entraste.
- **Solo funciona con el Bluebird.** El teclado Bluetooth no escribe bien letras ni acentos, así que aquí no hay otro camino.
- **Si el Bluebird no contesta**, el aviso dice por qué cuando se sabe. Por ejemplo: «En el Bluebird está la v508 de Conv·AU:
  instálale el APK nuevo para pegar texto».

**Hay que instalar este APK en los dos: el celular y el Bluebird.** Al Bluebird no hay que prenderle nada nuevo: es el mismo
lector del banco de Accesibilidad. La ficha del celular avisa si el Bluebird sigue con la versión anterior.

## Cómo viaja

| Nodo | Quién lo escribe | Qué |
|---|---|---|
| `lecturaPax/pegar` | El celular (`PegarPaxActivity`) | `{id, t (el texto), ms}`. Lo quita al recibir la respuesta o a los 8 s |
| `lecturaPax/pegado` | El Bluebird (`LectorBanco`) | `{id, ok, m (lo que se le dice al gestor), ms}` |

La regla de `lecturaPax` en Firebase ya cubre los dos nodos: no hay que tocar las reglas.

## Cómo se comprobó

- **`PegarPaxTest`, en JUnit:**
  - el texto se limpia sin perder acentos ni ñ;
  - sobre 2,000 caracteres no va, y se dice la cifra;
  - el pedido y la respuesta van y vuelven iguales;
  - un pedido viejo no se atiende;
  - solo pega un lector v533 o más nuevo;
  - insertar en el cursor, reemplazar la selección (también al revés), la pista gris, sin cursor al final, posiciones fuera
    de rango;
  - que quedó;
  - ningún aviso vacío.
- **`herramientas/compilar-local.py`:** los mismos pasos que el CI, con el paso nuevo «Declarar PegarPaxActivity en el
  manifest». Todo en verde: el APK compila y pasan las 690 pruebas de Kotlin sin fallas (681 antes, más las 9 de `PegarPax`).
  En el APK compilado, `aapt` confirma la actividad con su `PROCESS_TEXT` y el texto «Pegar en la PAX».
- **`pasos-del-ci.py`** y el YAML del workflow, más los validadores node.

Lo que solo se ve en los equipos:
- que el menú de cada app enseñe la opción (algunas apps no muestran opciones de otras en el menú del texto; ahí queda
  Compartir);
- que la caja de la app del banco acepte el texto entero.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/PegarPax.kt` | Nuevo: la lógica pura (el texto, el pedido y la respuesta, cómo queda la caja, los textos) |
| `native-plugins/nucleo/test/…/PegarPaxTest.kt` | Nuevo: sus pruebas |
| `native-plugins/lector/java/…/PegarPaxActivity.kt` | Nuevo: la opción del menú del texto y de Compartir, con su aviso abajo |
| `native-plugins/lector/res/values/strings_pegar_pax.xml` | Nuevo: «Pegar en la PAX» |
| `native-plugins/lector/java/…/LectorBanco.kt` | En el Bluebird, pega el texto en la caja con el cursor |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | Pedir, leer la respuesta, quitar el pedido y contestar |
| `native-plugins/nucleo/java/…/LecturaPax.kt` | `BUILD_LECTOR` a v533 (la ficha avisa si el Bluebird sigue con la anterior) |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `PEGAR_EN_PAX` |
| `.github/workflows/build-apk.yml` | Paso «Declarar PegarPaxActivity en el manifest» |
| `MAPA-DE-LA-APP.md` | Los nodos, el módulo y la pantalla |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v533 |
