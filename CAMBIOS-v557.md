# v557 · Ubaldo: la misma app con otra cara, aparte de Convenios

Angel (22-dic): «Necesito que cambies el icono y colores del ui/ux solamente para que parezca diferente aplicación y el
nombre lo cambies a Ubaldo, también que me expliques cómo cambiar la llave de github para que esa actualización no les
llegue a las versiones anteriores».

## Qué cambia para el gestor

**1. Hay una segunda app, «Ubaldo».**
- Ícono: una U blanca con una moneda amarilla sobre violeta (también el de temas de Android 13 y el de la pantalla de
  arranque). En la animación de entrada y en el acceso, la U en lugar de la palomita de Convenios.
- Colores: noche violeta y acento violeta donde Convenios es negro cálido y oro. En Modo Sol, papel frío y violeta hondo
  donde es crema y oro oscuro.
- Nombre: «Ubaldo» en el teléfono, la entrada, el acceso, las notificaciones, los avisos y los permisos.
- Los colores que dicen algo **no** cambian: vencido, cobrado, ruta, sin deuda, al corriente y los de cada zona.
- La lógica no cambia. Los usuarios, los clientes, las bases y los mensajes son los mismos.

**2. Es otra app para Android** (`mx.controla.ubaldo`).
- Se instala junto a Convenios, no encima. No le quita nada.
- Es una instalación nueva: hay que entrar con el usuario y volver a dar los permisos (ubicación, cámara, notificaciones,
  lector de WhatsApp o de la PAX, teclado de la PAX).

**3. Convenios se queda igual.** Mismo ícono, colores, nombre y paquete.

## A quién le llega

- **Lo que decide no es la llave.** Convenios pregunta a `app-version` (Firebase) y esa función lee el último release
  del repo con `CONVAU_GITHUB_LECTURA`. La llave vive en el servidor, no en los teléfonos: con otra llave válida todos
  siguen recibiendo, y sin llave nadie recibe nada, tampoco las versiones de Convenios.
- **Ubaldo se publica como preliminar** (`ubaldo-vN`, archivo `Ubaldo-vN.apk`). GitHub nunca da una preliminar como «la
  última», así que ningún Convenios se entera. Además `app-version` solo acepta etiquetas `vN` y archivos
  `Convenios-vN.apk`.
- **Ubaldo no se actualiza sola** (`Gala.ACTUALIZAR` en `false` en su copia): si preguntara, le ofrecería Convenios. Cada
  versión se baja de Releases y se instala encima.

## Cómo sacarla

Actions → «Compilar APK» → Run workflow → la rama → App: **Ubaldo** → Run workflow. Sale en Releases como «Ubaldo vN»
(Pre-release). Con un push a `main` sale siempre Convenios, como hasta hoy.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `marcas/ubaldo/marca.json` | Todo lo que distingue a Ubaldo: nombre, paquete, la tabla de colores (de → a) y los textos que dicen «Convenios» |
| `herramientas/vestir-marca.py` | Le pone esa cara a la copia que se va a compilar, justo antes de «Compilar». Nunca toca el código del repo. Si un texto de la tabla ya no está, si queda un «Convenios» sin clasificar o si un XML queda roto, falla y no se publica |
| `build-apk.yml` | La opción «App» al correrlo a mano, el paso «Vestir la app» y «Publicar Ubaldo». Verificar comprueba que el APK sea la app que se pidió (paquete y nombre) |

El mapa de Google: la llave `MAPS_API_KEY` está restringida a `mx.controla.convau`. Para que se vea en Ubaldo hay que
agregar `mx.controla.ubaldo` a esa llave en Google Cloud (misma huella SHA-1). Mientras no, lo demás funciona igual.

## Cómo se comprobó

**`herramientas/compilar-local.py`: todo en verde con las dos apps**, los mismos pasos que el CI menos publicar:
- `--app Ubaldo`: paquete `mx.controla.ubaldo`, nombre «Ubaldo», firmado con la misma llave de siempre.
- Convenios (sin `--app`): paquete `mx.controla.convau`, nombre «Convenios», `gala_oro` sigue en `#D9C08A` y `gala_fondo`
  en `#0B0B0D`.
- JUnit: 811 pruebas, sin fallas.

**Las 269 fotos de pantalla (Paparazzi) de cada app**, claro y oscuro, comparadas:
- Hoy, Clientes, Ruta, Cerca, Mensajes, Herramientas, ficha, alta, diálogos, acceso y entrada se ven completas y legibles.
- De los oros de Convenios quedaban 551,594 píxeles en sus fotos y 1,374 en las de Ubaldo (0.2 %): es el ámbar de los
  estados, que se queda a propósito.
- Contraste de los textos principales: 4.5 o más en los dos modos (el texto sobre el botón, de 5.9 a 10.9).

**Pruebas negativas** (`vestir-marca.py ubaldo --probar`): falla con un texto nuevo que dice «Convenios», con un texto de
`marca.json` que ya no está y con un XML roto.

**Los demás validadores**, en verde: 16 de Python (`balance-kotlin`, `referencias-xml`, `sol-gala`, `pasos-del-ci`…) y
`actualizacion.mjs` (31 comprobaciones).

**Lo que no se comprobó:** nadie la ha instalado en un teléfono, y «Publicar Ubaldo» no ha corrido en GitHub.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `marcas/ubaldo/` | Nuevo: `marca.json`, el ícono (`icono.py` y sus PNG), la pantalla de arranque y la U del acceso |
| `herramientas/vestir-marca.py` | Nuevo |
| `.github/workflows/build-apk.yml` | Opción «App», «Vestir la app (solo Ubaldo)», «Publicar Ubaldo»; el archivo se llama como la app; Verificar comprueba paquete y nombre |
| `herramientas/compilar-local.py` | `--app Ubaldo` |
| `herramientas/fotos-paparazzi.py` | `--app Ubaldo` |
| `www/ia-mensajes.js`, `www/sw.js` | Versión v557 |
| `CLAUDE.md`, `MAPA-DE-LA-APP.md` | Ubaldo y `vestir-marca.py` |

Sin cambios en `native-plugins/`, `netlify/` ni `firebase/`.
