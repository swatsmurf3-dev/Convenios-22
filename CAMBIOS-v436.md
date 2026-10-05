# v436 · Mensajes y Herramientas en Gala (cuarta pantalla)

Sigue el diseño «Gala» (Claude Design, 5-oct). Después de Clientes (v433), Hoy (v434) y la
ficha (v435), las **dos listas de abajo a la derecha**: Mensajes y Ajustes, que ahora se
llama **Herramientas**. Tableros «App-Mensajes» y «App-Herramientas» del lienzo; la
especificación cerrada está en `PLAN-GALA.md` §8.

Son la misma pantalla (cambiar de pestaña la repinta en sitio), así que cambian juntas, con
un solo interruptor. **Ninguna fila cambia de lugar ni de acción**: lo que abre cada una,
sus botones y sus preguntas son los de siempre. Los paneles que abren (zonas, avisos,
plantillas…) y la hoja Mensaje siguen como estaban: vienen en la v437 y la v438.

## Qué cambia para el gestor

**Mensajes**

- Arriba, la fecha («LUNES · 5 DE OCTUBRE») y un chip con la hora y si estás **en horario**
  de contacto (verde, con un pulso) o **fuera de horario** (ámbar). El horario es el legal,
  de 8:00 a 21:00: a las 21:00 en punto ya dice fuera.
- **El Centro de envío** es una tarjeta grande. Si hoy ya empezaste a enviar: «**12** por
  enviar», una marca por cliente de la cola (oro las enviadas, oro tenue la que sigue), «6 enviados · 12 pendientes», **quién sigue** (con su inicial en el color de su
  zona) y el botón **Seguir enviando**. Al terminar: «18 enviados hoy» y **Ver lo enviado**.
  Si hoy no has empezado: lo de siempre y **Empezar**. Toda la tarjeta abre el Centro, como
  la fila de antes.
- Debajo, las mismas filas en grupos (Uno a uno, Cómo se escriben…), cada una con su ícono
  en un cuadro de color y la flecha cuando abre algo.

**Herramientas** (antes Ajustes)

- La pestaña de abajo dice «Herramientas»; arriba de la pantalla sigue diciendo «AJUSTES»,
  para quien la busque con el nombre de antes.
- **La tarjeta del gestor**: su inicial en un anillo de oro, el nombre, «Cartera de Angel» y
  si estás conectado (o «Sin conexión · ves lo guardado en el teléfono», como en Hoy).
- **Tres cifras**: los **clientes** de la cartera, las **zonas** (las de Gestionar zonas) y
  los **para hoy** (los mismos que dice Hoy).
- Las filas de siempre en grupos, con sus dos botones como píldoras: **Encender** (o
  **Apagar**) el Modo Sol y **Vaciar** la memoria (en rosa, con la misma pregunta de antes).

### Lo que cambió respecto al diseño
- **Sin filas nuevas.** El lienzo dibujaba filas que la app no tiene (o que dicen otra
  cosa); se pintan las que arma la app, con su texto.
- **El rótulo «AJUSTES»** arriba de «Herramientas», para que nadie la pierda por el cambio
  de nombre.
- Más de 30 clientes en la cola del Centro: las marcas se agrupan (no caben legibles una por
  cliente).

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MENUS` en false: las listas de Mensajes y Ajustes de la v432 enteras (con su barra de
  título y su adaptador), y la pestaña vuelve a decir «Ajustes». Su layout y su código siguen
  en `AjustesSheet`.
- `HOY`, `CLIENTES`, `FICHA` y `BARRA`, como en la v435.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  6.2 min, hasta el APK (21.8 MB) y su verificación. JUnit: 440 pruebas, 0 fallas.
- `MenusGalaTest` (JUnit, 6 pruebas nuevas): el horario en sus bordes (7:59 fuera, 8:00
  dentro, 20:59 dentro, 21:00 fuera, «8:05» sin cero de más), el avance del Centro (cuántos,
  cuál sigue, las marcas en orden), sin cola no hay tarjeta de avance (vacío, JSON roto, cola
  vacía, sin `orden`), terminado (Ver lo enviado; un enviado que ya no está en la cola no
  cuenta) y las claves como JS (la clave número 1 no es la clave texto "1"), las cifras del
  gestor en singular y con miles, y los textos nunca vacíos.
- Validadores de fuera del CI en verde: `referencias-kotlin`, `silencios`, `hilos`,
  `prestamos-kotlin`; `calientes` sin nada nuevo.
- **Fotos con Paparazzi**: Mensajes con el Centro a medias (18 en la cola, 6 enviados) y sin
  empezar, y Herramientas (gestor, cifras y filas con sus botones). Las 77 fotos de todas
  las pantallas, comparadas con las de la v435: solo cambian las dos listas y el rótulo
  «Herramientas» de la barra de abajo. Se corrigieron en el
  camino: la flecha del botón, que se iba a la orilla (ahora va junto al texto), y «Sin
  conexión…», que se cortaba (ahora en dos renglones, con el punto en el primero).

## Límites

- **Modo Sol**: igual que en la v435, Gala se ve igual con el Sol encendido (v441).
- La hora del chip se pinta al abrir la pantalla o al volver a ella; no avanza sola mientras
  la pantalla está a la vista.
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §8: la especificación cerrada de Mensajes y Herramientas; versiones re-planeadas (paneles v437, hoja Mensaje v438, formulario v439, acceso y pendientes v440, Sol v441); decisiones nuevas |
| `native-plugins/nucleo/java/…/MenusGala.kt` | Nuevo, puro: horario de contacto, avance del Centro de envío (cuántos, cuál sigue, marcas), cifras del gestor y textos |
| `native-plugins/nucleo/test/…/MenusGalaTest.kt` | Nuevo: 6 pruebas JUnit |
| `native-plugins/ajustes/java/…/AjustesGala.kt` | Nuevo: las dos listas en Gala (chip del horario, tarjeta del Centro, tarjeta del gestor, grupos de filas) |
| `native-plugins/ajustes/res/layout/aj_ajustes_gala.xml` · `aj_gala_fila.xml` | Nuevos: la pantalla y su fila |
| `native-plugins/ajustes/java/…/AjustesSheet.kt` | Con `Gala.MENUS` infla la pantalla Gala y le pasa la lista de siempre; los toques por el mismo camino (`confirmarYEmitir`). La lista de la v432, intacta |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MENUS` |
| `native-plugins/gala/java/…/GalaBarra.kt` · `native-plugins/shell/java/…/ShellNav.kt` | La pestaña Ajustes se llama «Herramientas» con `MENUS` |
| `native-plugins/gala/res/drawable/gala_ic_*.xml` | 9 íconos nuevos: cámara, Sol, memoria, cambiar, información, responder, plantillas, firma y flecha |
| `herramientas/fotos-paparazzi/MensajesFotos.kt` | La foto de Mensajes con el Centro de envío a medias (y lo borra al terminar) |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Mensajes y Herramientas en Gala, `MenusGala` y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v436 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
