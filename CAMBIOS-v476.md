# v476 · Los mapas, también para García

Angel pidió: «por ahora mejor activa también los mapas a García». La decisión queda en `PLAN-GALA.md`
§38.

## Qué cambia para el gestor

- **García ve los mismos mapas que Angel**:
  - en Hoy, la ruta del banco en el mapa («Lista | Mapa»), con «Dónde pararme» y «Desde aquí»;
  - el atajo «Cerca» de Hoy («Cerca de mí»);
  - en Clientes → Zonas → «Mapa», las zonas sobre el mapa de Google.
- Para Angel no cambia nada. Los demás gestores siguen como antes, sin mapas.
- **Si los clientes de García no traen coordenadas** (`domLat`/`domLng`, las de `Cliente_CreditoCU` que pone
  la carga), cada mapa lo dice:
  - la ruta: «N paradas sin ubicación» o «Ninguna parada tiene ubicación»;
  - «Cerca de mí»: que nadie tiene ubicación;
  - Clientes: queda el mosaico de siempre.
  No hay pantalla vacía.

## También: una revisión que fallaba al azar

La compilación local de esta versión falló en el paso 56, «Validar el banco de Angel», con un `TypeError`.
No era del cambio de García.
- **La causa**: en su modo «hijo», la revisión escribe un renglón por caso y llama a `process.exit(0)` justo
  después. Con la salida a una tubería (la lee `spawnSync`, también en el CI) y quien lee yendo lento, lo
  que quedaba en cola se perdía. Con la máquina cargada llegaron 18 de 175 casos y la comparación tronó.
- **Podía tumbar la compilación del CI cualquier día** y dejar sin APK.
- **El mismo patrón** estaba en otras 15 revisiones: las de los mensajes (`cobro-v464`, `ejemplos-angel`,
  `no-contesta-v467`, `recados-banco`, `requerido-v466`, `tono-presion`) y las `espejo-*`.
- **El arreglo**, en las 22 salidas de esos modos hijo: antes de salir se espera a que salga todo lo
  escrito (`await new Promise(r => process.stdout.write('', r))`).
- **Prueba negativa**: con un lector lento a propósito llegaban **3 de 175** casos; con el arreglo, **175 de
  175**.

## Interruptores

Ninguno nuevo. Quién ve los mapas lo decide `MapaRuta.GESTORES` (`angel`, `angeldos` y ahora `garcia`). Para
quitárselos a García basta con sacar `garcia` de esa lista. Los interruptores de cada mapa (`MAPA_RUTA`,
`DONDE_PARARME`, `DESDE_AQUI`, `CERCA_DE_MI`, `ZONAS_EN_MAPA`) siguen como en la v475.

## Cómo se comprobó

- JUnit, `MapaRutaTest`: García ve los mapas (también con espacios y mayúsculas); Romero y Camacho no; Angel
  y Angel Pruebas sí. 5 de 5 en verde, corridas aquí antes de la compilación completa.
- Todos los mapas preguntan lo mismo, `MapaRuta.permitido`: la ruta y «Cerca» (`HoyPantallaGala`) y las
  zonas (`CarteraGala`). No hay otro lugar que decida.
- `herramientas/compilar-local.py` completo: la primera corrida falló en el paso 56 (la revisión de
  arriba). Con el arreglo, **en verde** en 7.2 min: los 64 pasos que corre aquí (de los 70 del CI), con las
  552 pruebas JUnit (44 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id` y `gestores-de-acuerdo`.

## Límites

- **No se sabe si los clientes de García traen coordenadas.** Las de Angel sí (las pone la carga desde
  `Cliente_CreditoCU`). Si la carga de García no las trae, los mapas se abren, pero sin sus puntos.
- No se ha probado en el teléfono de García. Lo primero: Hoy → Ruta → «Mapa».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/MapaRuta.kt` | `garcia` en `GESTORES` |
| `native-plugins/nucleo/test/…/MapaRutaTest.kt` | García sí; Romero y Camacho no |
| `native-plugins/gala/java/…/Gala.kt` · `hoy/java/…/HoyPantallaGala.kt` · `HoyRutaMapa.kt` | Los comentarios: Angel y García |
| `PLAN-GALA.md` | §34–§37: quién lo ve; §38: la decisión |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Los mapas también para García |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v476 |
| `herramientas/banco-angel.mjs` y otras 15 (`cobro-v464`, `ejemplos-angel`, `no-contesta-v467`, `recados-banco`, `requerido-v466`, `tono-presion`, `espejo-avisos`, `espejo-cartera-contrato`, `espejo-cobro-rapido`, `espejo-ficha-acciones`, `espejo-ficha`, `espejo-formularios`, `espejo-hoy`, `espejo-mensaje`, `espejo-pendientes`) | Antes de salir de su modo hijo, esperan a que salga todo lo escrito |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
