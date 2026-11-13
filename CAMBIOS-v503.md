# v503 · «Leer de la PAX»: el lector del Bluebird (prueba)

Angel (13-nov): teclear lo que dice la PAX «es muy tardado» y no quiere «estar tome y tome fotos». La PAX ahora es
una Bluebird SP60 a la que sí le puede instalar apps. Pidió una opción en la ficha del cliente, como «Mandar a la
PAX», para que se sepa de quién son las cifras; usar la app en su celular aunque se instale también en el
Bluebird; que no falle al pasar entre varias pantallas, y que con campaña también se guarde esa información. La
especificación está en `PLAN-GALA.md` §50; las decisiones, en §46.

## Qué pasaba

- La app del banco no deja capturar su pantalla (sale negra en capturas, grabaciones y control remoto) ni copiar
  sus números. Las cifras se tecleaban a mano en la hoja Mensaje.

## Qué cambia para el gestor

**En el Bluebird (una sola vez):**
1. Instalar Conv·AU (el mismo APK de siempre) y entrar con tu usuario.
2. Ajustes → Accesibilidad → **«Conv·AU · lector del banco»** → prenderlo. Android avisa que la app podrá ver la
   pantalla: es lo que necesita para leer.
3. Ya no hace falta abrir Conv·AU en el Bluebird: el lector se queda solo, aunque se reinicie el equipo.

El lector **solo lee** pantallas con la barra de pasos de la app del banco (Prepárate · En ruta · Localiza ·
Contacta · Cobra). No lee WhatsApp ni ninguna otra app, y nunca toca ni escribe nada en la app del banco.

**En Firebase (una sola vez):** agregar la regla de `lecturaPax` en tu proyecto (el bloque completo está en
`REGLAS-FIREBASE.txt`). Sin ella, la ficha lo dice.

**En tu celular, en la ficha del cliente:**
- Debajo de la tarjeta del número sale **«Leer de la PAX»**. «Mandar a la PAX» también lo prende solo.
- Desde que lo tocas, lo que el Bluebird lea de la app del banco **es de ese cliente** y aparece en un bloque:
  - «DEL BLUEBIRD · 12:09»;
  - las cifras: requerido, sugerido, atraso, moratorios, pago para liquidar y pago semanal (tres por renglón);
  - con campaña, el plan: su nombre, el total, el inicial y el plazo. Si el plan dice otro nombre, un aviso en ámbar;
  - qué pantallas llegaron;
  - «Copiar lo leído»: el texto tal cual de cada pantalla, para revisar la prueba.
- Puedes ir y volver entre Pago sugerido, Pago requerido y los planes: lo que ya llegó no se borra, y gana lo más
  nuevo de cada cifra.
- Lo que el Bluebird leyó **antes** de tocar «Leer de la PAX» no cuenta (puede ser del cliente anterior). Si ya
  estabas en la pantalla, ábrela otra vez en el Bluebird.
- La lectura dura 15 minutos o hasta que la empieces en otro cliente.

**Esta versión es la prueba: lo leído solo se ve, no se guarda en el cliente.** Sirve para confirmar dos cosas con
la app del banco de verdad: que no reclama con el lector prendido, y que cada pantalla se lee bien. Cuando eso
salga, una versión siguiente lo guarda (el requerido y el sugerido donde los guarda hoy la hoja Mensaje, y la campaña en el
cliente).

**No se toman:** la promoción (lo que se ahorra; nunca va en los mensajes) ni «Pagos atrasados» (los mensajes
van en días de atraso).

**Si la app del banco reclama o no abre con el lector prendido:** apagarlo en Ajustes → Accesibilidad del Bluebird y
avisar. Queda todo como antes.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `LECTOR_BANCO` (nuevo): en false, el lector no hace nada aunque esté prendido en el Bluebird y la ficha queda como
  en la v502, sin «Leer de la PAX».

## Cómo se comprobó

- JUnit, `LecturaPaxTest` (nueva, 10 pruebas), con los textos y las posiciones de las fotos de Angel:
  - reconoce las cuatro pantallas; sin la barra de pasos no se lee nada (un chat con las mismas palabras, tampoco);
  - lee cada cifra con los textos en columnas o en renglones, y con las posiciones de pantalla en cualquier orden;
    el título de arriba no se queda con la cifra del sugerido;
  - el plan de campaña: nombre, para quién, inicial, semanal, plazo y total; la promoción no se guarda;
  - las cantidades («$1,339», «Cobra $971», «$0», con centavos);
  - junta solo lo leído desde que empezó la sesión de ese cliente; otro cliente o una sesión vencida, nada; al ir y
    volver gana lo más nuevo;
  - lo que se sube a Firebase se lee igual;
  - los textos de la ficha (tres datos por renglón, el estado nunca vacío, el nombre del plan en los dos órdenes).
- Las pruebas de la v489 a la v502 siguen en verde.
- `herramientas/compilar-local.py` completo **en verde** (6.0 min): los pasos del CI que corren aquí, con el paso
  nuevo del manifest y las 47 clases de pruebas JUnit, hasta el APK y su verificación. En el APK quedan el servicio
  `LectorBanco` con su permiso, `xml/lector_banco` y sus textos.
- Validadores en verde (`referencias-kotlin`, `referencias-xml`, `silencios`, `sol-gala`, `hilos`, `ciclo-de-vida`,
  `pasos-del-ci` y los demás) y `node --check`.

## Límites

- Aquí no hay Bluebird ni app del banco: la lectura se armó con las fotos. Lo que Android entrega en la pantalla de
  verdad puede venir distinto; para eso es esta prueba y «Copiar lo leído».
- La app del banco podría detectar el lector y reclamar. No se sabe hasta prenderlo.
- Si el celular no tiene señal al tocar «Leer de la PAX», la lectura empieza cuando la recupera; lo que el Bluebird
  leyó mientras, no cuenta (se abre otra vez la pantalla).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/LecturaPax.kt` | Nuevo: qué pantalla es, cada etiqueta con su cifra, el plan, juntar lo de la sesión y los textos de la ficha |
| `native-plugins/nucleo/test/…/LecturaPaxTest.kt` | Nuevo |
| `native-plugins/lector/java/…/LectorBanco.kt` | Nuevo: el servicio de accesibilidad del Bluebird |
| `native-plugins/lector/java/…/LecturaPaxNube.kt` | Nuevo: el nodo `lecturaPax` (sesión, pantallas, latido) |
| `native-plugins/lector/res/xml/lector_banco.xml` · `res/values/strings_lector.xml` | Nuevos: la configuración del lector y lo que se lee en Accesibilidad |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | Nuevo: «Leer de la PAX» y lo leído en la ficha |
| `native-plugins/nativesheet/res/layout/sheet_cliente_gala.xml` | El bloque `fgLectura` debajo de la tarjeta del número |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` · `FichaPaxGala.kt` | Montar y pintar la lectura; «Mandar a la PAX» la empieza (`alMandar`) |
| `native-plugins/firebase/java/…/FirebaseNativeBridge.kt` | Escucha el nodo `lecturaPax` |
| `native-plugins/gala/java/…/Gala.kt` | `LECTOR_BANCO` |
| `.github/workflows/build-apk.yml` | Paso nuevo «Declarar el lector del banco en el manifest» |
| `REGLAS-FIREBASE.txt` | La regla de `lecturaPax` |
| `PLAN-GALA.md` | §50: la especificación; §46: las decisiones |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La carpeta `lector/`, el nodo, la pieza pura y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v503 |

Esta versión **necesita APK nuevo** (en el celular y en el Bluebird) porque cambia Kotlin, XML y el workflow. Llega
con el merge a `main`.
