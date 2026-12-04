# v541 · El celular graba los chats con tus clientes (WhatsApp y Business)

Angel (4-dic): «quiero que hagas un lector como el que se implementó para analizar la aplicación del banco pero ahora
también WhatsApp, no toda la aplicación de WhatsApp, sino las conversaciones con los clientes, se puede activar cuando
presione el icono de WhatsApp del cliente». Hoy sus mensajes los escribe con ChatGPT y no con el generador de la app:
esto es para analizar lo que manda y cómo contestan los clientes, y con eso mejorar el generador. Y: «la grabadora debe
detectar el WhatsApp normal y el WhatsApp Business ya que uso los dos».

## Qué cambia para el gestor

**Al abrir el chat de un cliente con su botón de WhatsApp, el celular graba ese chat**
- Vale para el botón de WhatsApp de Clientes, de Hoy y de la ruta, y para «Enviar» de la hoja Mensaje. Ese botón deja
  anotado el chat del cliente por 10 minutos, como desde la v523.
- En esos 10 minutos, «Conv·AU · WhatsApp» graba el chat:
  - cada pantalla con lo que se ve: los mensajes, la hora y las palomitas;
  - lo que escribes o pegas;
  - lo que tocas y lo que deslizas.
- Funciona en **WhatsApp y en WhatsApp Business**: graba el chat en la app donde se abrió, y el archivo dice la versión
  de cada una.
- **Solo ese chat.** Nada de esto se graba:
  - un chat cuyo título no es el de ese cliente;
  - la lista de chats, otro chat, los estados u otra app;
  - el chat de una referencia (su botón no deja anotado ningún chat).
- Si sales del chat y vuelves dentro de los 10 minutos, se sigue grabando.
- **Solo lee:** no toca, no escribe y no desliza en WhatsApp.
- Necesita «Conv·AU · WhatsApp» prendido en Ajustes del teléfono → Accesibilidad. Es el mismo de la v523.

**Ajustes → «Chats grabados de WhatsApp»**
- Va debajo de Permisos y de «Lo que grabó el Bluebird», si esa fila está. Dice:
  - cuántos días, chats y pantallas hay grabados;
  - cuánto pesan;
  - cuándo se grabó lo último.
- Si «Conv·AU · WhatsApp» está prendido y todavía no hay nada, dice que está listo para grabar.
- Si Android lo apagó (en algunos equipos pasa al actualizar), la fila lo dice. Al volver de Accesibilidad se pone al día.
- La fila solo sale en un teléfono donde el lector de WhatsApp se ha prendido alguna vez.
- «Compartir»:
  - junta lo grabado en archivos `registro-whatsapp-AAAA-MM-DD-N.txt`, con lo del último chat;
  - deja la copia en **Descargas › Convenios**: reemplaza solo la copia anterior de los chats, la del Bluebird se queda;
  - abre el menú de Android para mandarlos.
- **Lo grabado se queda en el celular 30 días:** lo de antes se borra solo cuando se graba el primer chat de un día nuevo.
  No se sube a Firebase ni al servidor de mensajes.
- **Trae datos de clientes:** sus nombres y lo que se escribieron. La copia en Descargas también: si ya la mandaste y no
  la necesitas, se puede borrar.

**Hay que actualizar el celular.** El Bluebird no cambia (`BUILD_LECTOR` sigue en v539).

## Interruptor

| Interruptor | Qué apaga |
|---|---|
| `Gala.GRABAR_WHATSAPP` | El lector de WhatsApp solo lee, sin pedir los avisos de toques ni grabar. Ajustes no tiene la fila «Chats grabados de WhatsApp». Queda como en la v540 |

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `GrabadoraWhatsApp` (nucleo) | **La puerta** (`Puerta`): lo que hace el gestor espera a la pantalla siguiente, con el número de su ventana de Android. Si esa pantalla es el chat del cliente, sale lo que pasó en esa misma ventana; si no, se olvida. Lo escrito seguido en la misma caja queda en lo último. También: el renglón «c» (de quién es el chat, en qué app y con qué título) cada vez que empieza a grabarse, la cuenta de cada día, lo último con la versión de cada WhatsApp, el resumen, la fila de Ajustes, el nombre y el encabezado del archivo |
| `GrabadoraPax` (nucleo) | `Grabacion.marca`: un renglón propio de quien graba (el «c»). Las líneas del encabezado que comparten los dos archivos pasan a constantes; el del banco sale igual |
| `ConversacionWhatsApp.PAQUETES` (nucleo) | WhatsApp y Business en un solo lugar. Los mismos paquetes van en `lector_whatsapp.xml` y en el paso del CI |
| `LectorWhatsApp` (lector) | Al prenderse, anota que se usó en este teléfono (`GalaEstado.anotarLectorWhatsAppUsado`) y pide los avisos de toques, texto y elegir. Esos avisos solo van a la grabadora: no mueven la lectura. Cada aviso de WhatsApp espera en la puerta. Cada pantalla leída pasa por ella con la misma revisión de lo que se lee (`visto.coincide`). El recorrido de la pantalla junta además cada nodo con su profundidad, hasta 3,000, sin cambiar lo que se lee |
| `GrabadoraWhatsAppCelular` (lector) | En su hilo: junta el renglón «c», lo que hizo el gestor y la pantalla en una sola tarea, comprime cada parte y la guarda. Anota la versión de WhatsApp o de Business. `vaciar` saca lo juntado antes de «Compartir» |
| `GrabadoWhatsApp` (lector) | La carpeta del celular: `registro-whatsapp/`, con las partes y la cuenta de cada día y `info.json`. Los 30 días. La fila de Ajustes, que se lee en su hilo como mucho cada 5 s. «Compartir», por `GrabadoPaxNube` |
| `GrabadoPaxNube` (lector) | Juntar, la copia en Descargas y el menú ahora sirven para los dos archivos: recibe el prefijo, el asunto y el título de cada uno. Lo del Bluebird sale igual |
| `AjustesNativos` · `AjustesGala` (ajustes) | La fila, su repintado (también al volver de Accesibilidad) y «Compartir». El ícono es el globo de WhatsApp en oro |
| CI | El paso «Declarar WhatsApp para leer su versión (v541)» pone `com.whatsapp` y `com.whatsapp.w4b` en `<queries>` |
| `herramientas/registro-pax.py` | Abre también estos archivos: el renglón «c» en `pantallas.txt` y cuántas veces se grabó cada chat en `resumen.txt`. Carpeta `registro-whatsapp/` por omisión |

## Cómo se comprobó

- **JUnit:** `GrabadoraWhatsAppTest`, 11 pruebas nuevas:
  - solo se graba el chat del cliente; lo de otra ventana no sale;
  - otro cliente u otra ventana empieza otro chat;
  - lo escrito seguido queda en lo último, y los avisos tienen tope;
  - los dos WhatsApp: cada uno con su renglón «c», su versión y la cuenta del día;
  - el renglón «c», la cuenta del día y lo que hay;
  - la fila y sus textos (ninguno vacío);
  - el encabezado y el nombre del archivo. El del banco sale igual, y ningún prefijo es el principio del otro (cada
    «Compartir» borra solo lo suyo).
- **De punta a punta:** lo que escribe el Kotlin de verdad lo abre `registro-pax.py` con los dos chats, uno de WhatsApp y
  otro de Business. Pasa por la puerta, la grabación, gzip y Base64, con acentos y Ñ. Comprobado:
  - lo de otra ventana y lo de otro chat no aparecen;
  - lo escrito seguido sale con su último texto.
- **`herramientas/compilar-local.py`:** todo en verde en 7,9 min. Pasan las 750 pruebas de Kotlin (739 antes más las 11
  nuevas) en `testReleaseUnitTest`, sin fallas. En el APK:
  - `aapt2` confirma `versionName='v541'` sin `application-debuggable`;
  - el manifest trae `com.whatsapp` y `com.whatsapp.w4b` en el `<queries>`, junto a la app del banco;
  - `apksigner` da la misma huella SHA-256 que la v540 (`db692ae7…3b108`).
- **Maven Central respondió «429 Too Many Requests»** a esta máquina varias veces al bajar dependencias de Gradle. No era
  el código: se repitió hasta que bajaron, y la última vuelta de `compilar-local.py`, desde cero, salió completa.
  Kotlin no dio errores; su único aviso (una condición que siempre se cumplía en `LectorWhatsApp`) se quitó.
- **Los validadores sueltos:**
  - `balance-kotlin.py` sobre cada `.kt` que cambió;
  - `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
    `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py` y `pasos-del-ci.py`;
  - el paso nuevo del CI, sobre un manifest de muestra: agrega los dos paquetes y la segunda vez no repite;
  - el YAML del workflow, el XML del lector y `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**Lo que no se pudo probar aquí:** el lector en el teléfono con WhatsApp y con Business. En el celular, con la v541:
1. abrir el chat de un cliente con su botón de WhatsApp;
2. escribir o mirar unos mensajes;
3. salir a la lista de chats;
4. en Ajustes, «Chats grabados de WhatsApp» → «Compartir».

Lo mismo con un cliente en Business. En el archivo deben salir solo esos chats.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/GrabadoraWhatsApp.kt` | Nuevo: la puerta, el renglón «c», la cuenta, la fila y el archivo |
| `native-plugins/nucleo/test/…/GrabadoraWhatsAppTest.kt` | Nuevo: 11 pruebas |
| `native-plugins/nucleo/java/…/GrabadoraPax.kt` | `Grabacion.marca` y las líneas del encabezado en constantes |
| `native-plugins/nucleo/java/…/ConversacionWhatsApp.kt` | `PAQUETES`: WhatsApp y Business |
| `native-plugins/lector/java/…/LectorWhatsApp.kt` | La grabación: los avisos, la puerta, el recorrido con los nodos y anotar que se usó |
| `native-plugins/lector/java/…/GrabadoraWhatsAppCelular.kt` | Nuevo: el hilo que junta, comprime y guarda |
| `native-plugins/lector/java/…/GrabadoWhatsApp.kt` | Nuevo: la carpeta del celular, la fila y «Compartir» |
| `native-plugins/lector/java/…/GrabadoPaxNube.kt` | Juntar, la copia y el menú para los dos archivos (prefijo, asunto y título) |
| `native-plugins/lector/res/xml/lector_whatsapp.xml` | Comentario |
| `native-plugins/gala/java/…/Gala.kt` | `GRABAR_WHATSAPP` |
| `native-plugins/gala/java/…/GalaEstado.kt` | `lectorWhatsAppUsado` y `anotarLectorWhatsAppUsado` |
| `native-plugins/ajustes/java/…/AjustesNativos.kt` | La fila, su repintado y «Compartir» |
| `native-plugins/ajustes/java/…/AjustesGala.kt` | El ícono de la fila |
| `.github/workflows/build-apk.yml` | El paso «Declarar WhatsApp para leer su versión (v541)» |
| `herramientas/registro-pax.py` | Abre también los chats |
| `CLAUDE.md` | §10: los chats grabados. §12: paso 3 del lector de WhatsApp |
| `PLAN-GALA.md` | §66 |
| `MAPA-DE-LA-APP.md` | La grabación de los chats, su prueba, el interruptor y la herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v541 |
