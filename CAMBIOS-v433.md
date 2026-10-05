# v433 · Clientes en Gala (el diseño nuevo, primera pantalla)

Angel aprobó el diseño «Gala» en Claude Design (5-oct): fondo casi negro y cálido, vidrio,
oro, tres letras (Instrument Serif, Instrument Sans, Geist Mono) y joyas de color por zona.
Pidió llevarlo a la app («Si, haz el diseño en la app»). Se lleva pantalla por pantalla,
cada una con su interruptor; esta versión trae la base, la barra de abajo y **Clientes**
(la pestaña que era Cartera), que es la que él pidió organizar mejor: 620 clientes hoy,
García con más de mil. El plan completo y lo que trae cada versión: `PLAN-GALA.md`.

## Qué cambia para el gestor

### La barra de abajo
- Una píldora de vidrio flotando abajo, con la pestaña actual en oro. **Hoy · Clientes ·
  Mensajes · Ajustes** (Ajustes pasa a «Herramientas» cuando su pantalla llegue a Gala).
- Se ve igual en todas las pantallas, aunque las demás todavía no están en Gala.

### Clientes · al abrir
- **«Clientes»** en grande, de quién es la cartera y cuántos clientes tiene, y el botón de
  nuevo cliente (anillo de oro, arriba a la derecha).
- **El buscador** siempre arriba: «Buscar entre 620 clientes». Al escribir se abre la lista
  ya filtrada, por nombre (en cualquier orden, sin acentos), número o teléfono, como antes.
- **Vistos hace poco**: los últimos 8 clientes cuya ficha abriste (desde Hoy o desde
  Clientes). Un toque y vuelves a su ficha.
- **Zonas**, con **Mapa | Lista** (se acuerda de cuál elegiste):
  - El mapa es el mismo (mismas posiciones, mismo toque), pintado en Gala: cada zona con su
    color, su nombre y cuántos clientes tiene; las chicas, su inicial.
  - **Sin ubicar en el mapa**: las zonas sin lugar y «Sin zona» (que no es un lugar), como
    botones.
  - La lista: todas las zonas en dos columnas, con su color y su cuenta.
- **Para atender**: Vencidos (agrupados por zona) · Sin mensaje (en los últimos 7 días) ·
  Pendientes (el mismo número de la campana; abre el panel) · Por completar (sin teléfono o
  sin zona).
- **Todos de la A a la Z**, con índice de letras.

### Clientes · las listas
- Cada cliente en un renglón: sus iniciales en el color de su zona, el nombre, el **número de
  cliente** (en letra de máquina, cada cifra del mismo ancho) y **siete puntos**: los días
  de esta semana que le escribiste (el de la derecha es hoy).
- Dos botones que cambian con cada toque: **Estado** (Todos, Vencidos, Activos, Liquidados,
  Ruta) y **Mensajes · 7 días** (Todos, Sin mensaje, Con mensaje). La ✕ los quita.
- **Todos**: agrupados por letra, con el índice a la derecha (se toca o se desliza el dedo y
  sale la letra en grande). **Vencidos**: agrupados por zona. **Una zona**: primero los
  vencidos y luego los demás. **Por completar**: sin teléfono y sin zona.
- La cabecera del grupo se queda pegada arriba mientras bajas.
- **Tocar un cliente abre su ficha** (ahí están llamar y WhatsApp). El panel que se abría en
  el renglón queda en la pantalla de antes.
- Atrás (botón o el del teléfono) vuelve al inicio y quita filtros y búsqueda; en el inicio,
  atrás va a Hoy como siempre.

### Lo que salió de Clientes
- El resumen de seis cifras (⋮ → Resumen de cartera): «Para atender» dice lo que sí se hace.
- La campana flotante en esta pantalla (taparía el botón de nuevo cliente; su número está en
  «Pendientes»). En las demás pantallas sigue igual.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `CLIENTES` en false: la Cartera de la v432 entera (mapa de relieve, renglón A–Z, colonias
  con su panel, resumen). Su layout y su código siguen en `CarteraSheet`.
- `BARRA` en false: la barra de abajo de la v432.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  6.5 min, hasta el APK (21.6 MB) y su verificación. JUnit: 405 pruebas, 0 fallas (26 nuevas
  de `ClientesGalaTest`: grupos y orden de cada lista, letras con Ñ, acentos y «#», «Por
  completar», el filtro de mensajes, la semana desde el historial y desde el Centro de envío
  con sus bordes de día, los conteos y que ningún texto quede vacío).
- `herramientas/sin-webview.mjs` (CI) ahora también exige el atrás de Clientes Gala (lista →
  inicio → Hoy); sus 35 pruebas negativas salen rojas, dos nuevas de esta versión.
- `herramientas/referencias-kotlin.py` reconoce las fuentes de `res/font` y su copia; con una
  fuente inexistente plantada sale rojo.
- Validadores de Kotlin y XML del CI y los de fuera (silencios, hilos, calientes,
  referencias): en verde. Los dos JS de versión pasan `node --check`.
- **Fotos con Paparazzi** (`herramientas/fotos-paparazzi.py`, 64 fotos, todas las pantallas):
  Clientes en 10 casos (inicio con mapa, inicio abajo, lista de zonas, Todos A–Z, Todos a
  media lista con la letra pegada, Vencidos por zona, la zona más grande, Por completar, Sin
  mensaje y una búsqueda sin resultados), comparadas con los tableros del lienzo; y Hoy,
  Mensajes, Ajustes, hojas y pendientes con la barra nueva. Se corrigieron en el camino: lo
  que corría por debajo de la cabecera, la barra que perdía su forma en Mensajes y Ajustes,
  el rótulo «Mensajes · 7 días» cortado y la cabecera pegada que dejaba ver el renglón.

## Límites

- **Modo Sol:** Gala se ve igual con el Modo Sol encendido. Al preparar esta versión se vio
  que el Modo Sol de la app no cambiaba los colores desde la v382: la carpeta
  `tema/values-night/` no llega al APK (el CI copia `tema/values/` y la copia genérica solo
  mira `res/`). No se corrige aquí porque encendería una paleta que nadie ha visto en campo;
  el Sol de Gala llega en la v440 (ver `PLAN-GALA.md` §4).
- Los puntos de la semana cuentan lo que se mandó desde la app: la hoja Mensaje
  (`iaHistorial:`) y el Centro de envío (`smsProgreso_`). Lo que se escriba directo en
  WhatsApp no lo ve la app.
- «Vistos hace poco» empieza vacío: se llena al abrir fichas con esta versión.
- Dos zonas pueden salir del mismo color (38 tonos, uno fijo por nombre); el nombre siempre
  va escrito.
- En Hoy, el botón de los vencidos todavía dice «… en Cartera»: el texto sale del contrato de
  Hoy (con su espejo y sus pruebas) y cambia con Hoy en Gala (v434).
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | Nuevo: la especificación cerrada de Gala, el orden de las pantallas (v433–v440) y sus interruptores |
| `native-plugins/gala/` | Nueva pieza (sin plugin): 8 fuentes estáticas OFL en `res/font` con `LICENCIA-FUENTES.txt`, `colors_gala.xml`, `type_gala.xml`, 14 íconos de línea, cursor, `animator/gala_toque` + `anim/gala_curva_toque`; `Gala.kt` (interruptores, curvas, fuentes, color del gestor), `GalaJoyas.kt` (un tono por zona, sin repetir), `GalaVistas.kt` (fondo con luz y grano, vidrio, grupo de renglones, semana, flujo, movimiento), `GalaBarra.kt` (la barra vestida y su velo), `GalaEstado.kt` (recientes y vista elegida) |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | Nuevo, puro: listas, grupos, letras, «Por completar», filtro y semana de mensajes, textos, «Para atender» |
| `native-plugins/nucleo/test/…/ClientesGalaTest.kt` | Nuevo: 26 pruebas JUnit |
| `native-plugins/cartera/java/…/CarteraGala.kt` · `CarteraGalaAdapter.kt` | Nuevos: la pantalla Clientes en Gala y su lista |
| `native-plugins/cartera/res/layout/cr_cartera_gala.xml` · `cr_gala_*.xml` | Nuevos: la pantalla y sus piezas (renglón, cabecera de grupo, reciente, zona, sin ubicar, tarjeta) |
| `native-plugins/cartera/java/…/CarteraSheet.kt` | Con `Gala.CLIENTES` infla la pantalla Gala y le pasa los datos; implementa `CampanaNav.Propia`. El camino de la v432, intacto |
| `native-plugins/cartera/java/…/MapaZonasView.kt` | `gala = true`: manzanas planas con su joya, nombre y cuenta, entrada escalonada. Sin cambios con `false` |
| `native-plugins/shell/java/…/ShellNav.kt` | Viste la barra (`Gala.BARRA`), el nombre «Clientes» en sus avisos y anota los recientes al abrir una ficha |
| `native-plugins/campana/java/…/CampanaNav.kt` | `Propia`: una pantalla que enseña el conteo ella misma no lleva la campana flotante; `conteo()` y `tocar()` |
| `.github/workflows/build-apk.yml` | La copia genérica también lleva `res/font` (solo .ttf y .xml) |
| `herramientas/referencias-kotlin.py` | Reconoce las fuentes de `res/font` y su copia (con prueba negativa) |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` | Las fotos de Clientes en Gala (10 casos, con recientes y mensajes de prueba) |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La pieza `gala/`, sus interruptores, `ClientesGala` y el aviso del Modo Sol |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v433 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
