# v440 · Acceso y pendientes en Gala (octava pantalla)

Sigue el diseño «Gala» (Claude Design, 5-oct). Después del formulario del cliente (v439), las
dos piezas que faltaban: **la pantalla de acceso** (tablero «App-Acceso») y **los
pendientes** (tablero «App-Pendientes»): el panel de la campana y los pendientes de un
cliente. La especificación cerrada está en `PLAN-GALA.md` §12.

**Nada de cómo se entra ni de cómo se cierra un pendiente cambia**: la contraseña, el
desempate de carteras, «Olvidé mi clave», el cambio de gestor, Cumplió / No cumplió / Borrar,
Escribirle y Ver ficha son los de siempre.

## Qué cambia para el gestor

**Acceso**
- Arriba, la marca: la «C» en oro, **Conv·AU** y «COBRANZA DE CAMPO».
- El rótulo en oro («ACCESO DE GESTORES», o «CARTERA DE ANGEL» cuando ya se sabe de quién es;
  tocarlo sigue cambiando de gestor) y **Inicia tu *jornada*** en grande.
- Usuario y contraseña en cajas de vidrio que se marcan en oro al escribir; el ojo para ver la
  contraseña se pone en oro.
- «Recordar equipo» con su casilla de oro, «Olvidé mi clave» en oro claro, **Entrar** en oro
  con su destello, y abajo «Servidor en línea».
- El error sale en rosa y el aviso de que salió el correo, en verde salvia.

**Pendientes**
- El panel de la campana y los pendientes de un cliente con el fondo, el vidrio y la letra de
  Gala: el título en serif, «Se pasó» en rosa, «Cumplió» en verde salvia, los montos y los
  botones en oro. Mismos renglones, mismo orden, mismas acciones.

### Lo que cambió respecto al diseño
- Sin el texto de bienvenida del acceso («Tu cartera, en orden…»).
- En los pendientes, sin la cabecera grande con «Anotar» ni las píldoras de filtro: la app no
  las tiene. El revelado del gestor al entrar conserva su dibujo.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ACCESO` en false: el login de la v432 (`lg_login.xml`).
- `PENDIENTES` en false: la paleta y la letra de la v432 en los pendientes.
- Los demás (`FORMULARIO`, `MENSAJE`, `PANELES`, `MENUS`, `FICHA`, `HOY`, `CLIENTES`,
  `BARRA`), como en la v439.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  5.8 min, hasta el APK y su verificación. JUnit: 443 pruebas, 0 fallas.
- Validadores de fuera del CI en verde (`sin-webview`, referencias, `silencios`, `hilos`,
  `raiz-de-hoja`, `cierre-diferido`, `include-pisa-id`, `ciclo-de-vida`, `balance-kotlin`).
- Las 86 fotos de todas las pantallas comparadas con las de la v439: 73 idénticas; cambian
  el acceso y los pendientes (y la hora que sale en Hoy y en el chip de Mensajes).
- **Fotos con Paparazzi**: el acceso, el panel del día y los pendientes de un cliente. Se
  corrigió en el camino un atributo repetido en el layout del acceso (el CI lo habría
  rechazado al compilar los recursos) y el validador `marco-que-crece`, que con dos layouts
  por hoja dejaba de reconocer el de la v432 como raíz de hoja y habría tumbado el CI.
- El layout del acceso tiene los mismos ids, en el mismo orden, que el de la v432; se comprobó
  al generarlo.

## Límites

- **Modo Sol**: Gala se ve igual con el Sol encendido (v441).
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §12: la especificación cerrada del acceso y los pendientes en Gala; v440 hecha; una decisión nueva (§13) |
| `native-plugins/login/res/layout/lg_login_gala.xml` | Nuevo: el acceso en Gala, con los mismos ids que `lg_login.xml` |
| `native-plugins/login/java/…/LoginSheet.kt` | Con `Gala.ACCESO`: su tema y su layout, el fondo y el título con su cursiva; los colores del error, la casilla y el ojo en Gala. La autenticación no cambia |
| `native-plugins/panel/java/…/PanelPendientesSheet.kt` · `PendientesClienteSheet.kt` | Con `Gala.PENDIENTES`: la paleta, la letra y el tema de Gala |
| `native-plugins/gala/java/…/Gala.kt` | Interruptores `ACCESO` y `PENDIENTES` |
| `native-plugins/gala/res/drawable/gala_check_*.xml` · `gala_punto_salvia.xml` | Nuevos: la casilla de oro y el punto de «en línea» |
| `herramientas/marco-que-crece.py` | Exime TODAS las raíces que una hoja puede inflar en `onCreateView` (la Gala y la de la v432), no solo la primera: sin esto el CI marcaba `lg_login.xml` (prueba negativa: un FrameLayout roto fuera de una hoja sigue fallando) |
| `herramientas/fotos-paparazzi/Montaje.kt` · `Base.kt` | El tema de cada pantalla al montarla, en un solo lugar (también para los pendientes) |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El acceso y los pendientes en Gala, y los interruptores |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v440 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
