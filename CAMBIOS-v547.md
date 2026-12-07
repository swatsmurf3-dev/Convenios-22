# v547 · «Campañas» también de todos los clientes

Angel (4-dic): «Implementa ahora que las campañas también pueda checarlas en general de todos y no solo de una zona».
Hasta la v546, el botón «Campañas» y la revisión del Bluebird estaban solo en la lista de una zona. Desde la v547 también
están en «Todos los clientes», con la misma hoja y la misma vuelta.

## Qué cambia para el gestor

**1. «Campañas» también en «Todos los clientes».**
- Sale con las mismas condiciones que en una zona: sin buscar y con el lector del Bluebird.
- Aparece cuando ya llegó la cartera completa: sin ella, la hoja diría que nadie debe.
- En «Por completar» sigue sin salir: es una lista de tarea.

**2. La hoja de todos.**
- Título «Campañas · Todos los clientes».
- Trae a los que deben de toda la cartera, de cualquier zona y una vez cada uno: sin liquidados ni el eco de un No
  contactable.
- Los grupos, el criterio y el resumen son los mismos que en una zona: «12 de 287 revisados hoy · 4 abajo de su
  requerido».
- En «Sin revisar hoy» los vencidos van primero, y cada parte de la A a la Z, sin importar la zona.
- Tocar un renglón abre la ficha encima, como en una zona.
- Si nadie debe: «No hay clientes que deban.»

**3. «Revisar los N que faltan» manda a todos los que faltan.**
- Van en el orden de la hoja: los vencidos primero, y cada parte de la A a la Z.
- Los que la PAX no dejaba abrir van al final, como en una zona.
- **Es una vuelta larga.** En la vuelta de la grabación del 4-dic, la mitad de los clientes tomó menos de 24 s, y abrió 89
  en 54 min con sus tres paradas. Con 300 que falten, son de 2 a 3 horas.
- «Detener» y «Seguir» funcionan igual. Lo revisado ese día ya no se vuelve a mandar, ni desde la hoja de todos ni desde
  la de una zona.

**4. Lo que leyó el Bluebird es de cada cliente.** Un cliente revisado desde la hoja de todos sale igual en la hoja de su
zona, y al revés.

**5. Una vuelta a la vez, como antes.**
- Mientras corre la de todos, la hoja de una zona dice «El Bluebird está revisando a todos los clientes (7 de 287).», con
  «Detener».
- Mientras corre la de una zona, la de todos dice «El Bluebird está revisando una zona (7 de 18).», con «Detener».
- Desde la hoja de una zona sigue diciendo «otra zona» cuando revisa otra zona.

**6. Solo hay que instalarla en el celular.** El Bluebird sigue con el lector v546: `BUILD_LECTOR` no sube.

## Interruptor

`Gala.CAMPANAS_TODOS` (`true`). En `false`, «Campañas» queda solo en la lista de una zona, como en la v546.
`Gala.LISTA_CAMPANAS` sigue apagando el botón en las dos listas, y `Gala.REVISAR_CAMPANAS` la revisión.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `CampanasZona` (nucleo) | • `TODOS` (`"__todos__"`, la clave de la hoja y de su vuelta, que no es la de ninguna zona ni la de «Sin zona»), `TITULO_TODOS`, `BOTON_LEER_TODOS` (TalkBack) y `VACIO_TODOS`.<br>• `hoja()` con `TODOS` pone su título y su «nadie debe», llegue el título que llegue.<br>• Lo demás no cambia: `deLaZona` ya quitaba liquidados, ecos y repetidos y ordenaba por nombre, con la zona solo para desempatar |
| `RevisionCampanas` (nucleo) | `otraZona(v, desdeTodos)`: «a todos los clientes» si la vuelta es la de todos; «una zona» si se ve desde la hoja de todos; si no, «otra zona» |
| `CarteraGala` | `listaConCampanas()`: la de una zona y, con `Gala.CAMPANAS_TODOS` y la cartera completa, la de todos. `pintarCampanas` pone la descripción de TalkBack de cada lista; `abrirCampanas` abre la hoja con `TODOS` y toda la cartera (`completos`, sin búsqueda ni filtros) |
| `CampanasGala` | Pasa a `otraZona` si es la hoja de todos. `hojaDibujada`: si la hoja nueva es igual a la que ya está dibujada, no rehace los renglones. Con todos son cientos, y durante la vuelta la cartera llega varias veces por cliente. La ayuda de arriba se decide en cada pintada, para que vuelva al detenerse aunque la lista no se rehaga |
| `Gala` | `CAMPANAS_TODOS` |
| `RevisionCampanasCelular` | Solo el comentario: la vuelta acepta la clave `TODOS` como cualquier otra |

## Cómo se comprobó

**JUnit** (nucleo, 786 pruebas sin fallas; 1 nueva):
- `CampanasZonaTest.todosLosClientes` (nueva), con clientes de Centro, Jaumave y «Sin zona», un liquidado y el eco de un
  No contactable:
  - el título y el resumen;
  - los grupos;
  - «Sin revisar hoy» por nombre y no por zona;
  - la vuelta, con el bloqueado al final y sin el que ya tiene plan;
  - el mismo renglón que en la hoja de su zona;
  - «No hay clientes que deban.» con un título vacío;
  - la clave de todos distinta de la de «Sin zona».
- `CampanasZonaTest.losTextos`: los tres textos nuevos no están vacíos.
- `RevisionCampanasTest.losTextos`: «a todos los clientes» (desde cualquier hoja), «una zona» y «Revisando 1 de 2 · …»
  en la vuelta de todos.
- **Prueba negativa**, cada cambio por separado (los 4 fallan como deben):
  - el título sin la rama de todos: falla `todosLosClientes`. La primera versión de la prueba no fallaba, porque le pasaba
    el mismo título; ahora la hoja vacía va con un título vacío;
  - «nadie debe» sin la rama de todos: falla `todosLosClientes`;
  - `otraZona` sin «a todos los clientes»: falla `RevisionCampanasTest.losTextos`;
  - `otraZona` sin «una zona»: falla `RevisionCampanasTest.losTextos`.

**Los validadores sueltos:**
- `balance-kotlin.py` sobre los 8 `.kt` que cambiaron;
- `silencios.py`, `hilos.py`, `referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`,
  `cierre-diferido.py`, `miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`,
  `marco-que-crece.py`, `raiz-de-hoja.py`, `vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y
  `calientes.py`, en verde. Los avisos de `calientes.py` ya estaban y ninguno es de estos archivos;
- `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 6.6 min.
- Pasan las 787 pruebas de Kotlin de `testReleaseUnitTest`, sin fallas: las 786 de antes y 1 nueva.
- En el APK, `aapt2` confirma `versionName='v547'` sin `application-debuggable`.
- `apksigner` da la misma huella SHA-256 que la v546 (`db692ae7…3b108`).
- Los 843 archivos que compiló (todo menos los `.md`) son los mismos que van en el commit.

**El título cabe:** «Todos los clientes» mide 156 dp con la fuente del título (27 sp). Con «Campañas» al lado quedan 163 dp
en una pantalla de 360 dp.

**Lo que no se pudo probar aquí:**
- La hoja con unos 300 renglones en el celular: qué tan rápido abre y se repinta.
- Una vuelta de 2 a 3 horas.
  - Mientras el celular duerme no manda a nadie, y esas esperas no cuentan.
  - Si duerme más de un minuto, el Bluebird deja de mantener su pantalla prendida. Si se apaga y la PAX pide la
    contraseña, la vuelta se detiene y lo dice; «Seguir» continúa.
  - **Recomendación:** deja el celular con la pantalla prendida mientras revisa a todos. Puedes usar otras apps.

Con la v547 en el celular:
1. en el Bluebird, deja abierta «Búsqueda de clientes»;
2. en el celular, abre «Todos los clientes» y toca «Campañas»;
3. mira que la hoja traiga a los de todas las zonas y que «Revisar los N que faltan» empiece por los vencidos;
4. con la vuelta corriendo, abre la hoja de una zona: debe decir «El Bluebird está revisando a todos los clientes»;
5. si algo no cuadra, dime qué dijo la hoja o mándame la grabación.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/CampanasZona.kt` | `TODOS`, `TITULO_TODOS`, `BOTON_LEER_TODOS` y `VACIO_TODOS`; el título y «nadie debe» de la hoja de todos |
| `native-plugins/nucleo/java/…/RevisionCampanas.kt` | `otraZona(v, desdeTodos)` |
| `native-plugins/nucleo/test/…/CampanasZonaTest.kt` | `todosLosClientes` (nueva) y los textos nuevos en `losTextos` |
| `native-plugins/nucleo/test/…/RevisionCampanasTest.kt` | Los textos de la vuelta de todos en `losTextos` |
| `native-plugins/cartera/java/…/CarteraGala.kt` | «Campañas» también en «Todos los clientes» (`listaConCampanas`), con su descripción de TalkBack y la hoja con `TODOS` |
| `native-plugins/cartera/java/…/CampanasGala.kt` | `otraZona` desde la hoja de todos, `hojaDibujada` y la ayuda en cada pintada |
| `native-plugins/gala/java/…/Gala.kt` | `CAMPANAS_TODOS` |
| `native-plugins/lector/java/…/RevisionCampanasCelular.kt` | Comentario |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v547 |
| `PLAN-GALA.md` | §67: la v547 y `Gala.CAMPANAS_TODOS` en el título |
| `MAPA-DE-LA-APP.md` | El botón en «Todos los clientes», `CampanasZona` y el interruptor |
| `CAMBIOS-v547.md` | Este archivo |
