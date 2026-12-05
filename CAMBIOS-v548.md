# v548 · «Campañas» ordenada por el % abajo de su sugerido

Angel (5-dic): «me gustaría que se ordenaran o el criterio sea que el entre mayor % debajo del sugerido es mejor».
Hasta la v547, «Abajo de su requerido» iba de la diferencia con el requerido más grande a la más chica, y «Con campaña»
de lo que ahorra más a lo que ahorra menos, las dos en pesos. Desde la v548 manda el % abajo de su sugerido.

## Qué cambia para el gestor

**1. Primero el de mayor % abajo de su sugerido.**
- Vale en «Abajo de su requerido» y en «Con campaña».
- Va primero aunque otro baje más pesos. Ejemplo: uno que paga $1,000 de un sugerido de $2,000 (50 %) va antes que uno
  que paga $2,000 de un sugerido de $3,200 (37 %), aunque el segundo baje $1,200 y el primero $1,000.

**2. La línea de abajo dice ese %:** «57 % abajo de su sugerido».
- Sustituye a «$350 abajo de su requerido» y a «Ahorra $1,150 de su sugerido».
- El % es contra su sugerido, como siempre lo que ahorra; nunca contra el requerido.
- Va con el entero de abajo: 57.5 % dice «57 %», nunca más de lo que baja. Si baja algo, nunca dice «0 %»; tampoco dice
  «100 %», porque siempre paga algo.
- Para ordenar se usa el % exacto, sin redondear.

**3. Los grupos se quedan como estaban.**
- «Abajo de su requerido» sigue arriba: con esos, el cliente paga menos de lo que pagaría para ponerse al corriente.
- Uno de «Con campaña» paga al menos su requerido, así que su % no puede pasar de lo que su sugerido le gana a su
  requerido. Para llegar a 50 %, su sugerido tendría que ser el doble de su requerido.

**4. Lo que no se puede medir va al final de su grupo**, en el orden de la lista, con la línea de antes:
- sin su sugerido de hoy, o si la campaña no baja de él: en «Abajo de su requerido», «$350 abajo de su requerido»; en
  «Con campaña», «Arriba de su requerido» o «Sin su requerido de hoy»;
- solo liquidación, regularización en semanas o sin regularización.

**5. El resumen no cambia:** «12 de 30 revisados hoy · 4 abajo de su requerido».

**6. Solo hay que instalarla en el celular.** El Bluebird sigue con el lector v546.

## Interruptor

`CampanasZona.POR_PORCENTAJE` (`true`). En `false`, la v547: la diferencia con su requerido y lo que ahorra de su
sugerido, en pesos.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `CampanasZona` (nucleo) | • `abajoDelSugerido(pago, sugerido)`: cuánto baja de su sugerido, en millonésimas (575 000 = 57.5 %); `null` sin sugerido o si no baja.<br>• `porcentaje(millonésimas)`: «57 %», con el entero de abajo, entre 1 y 99.<br>• `fila()`: en los dos grupos de campaña, la línea con el % (`ABAJO_DEL_SUGERIDO`) y el orden en millonésimas; sin %, la línea de antes y el orden en `null` (al final).<br>• `hoja()` no cambia: ya ordenaba los dos grupos por `orden`, de mayor a menor, y a igual orden se queda el de la lista |
| `CampanasGala` | No cambia: dibuja la línea que le da `CampanasZona` |

## Cómo se comprobó

**JUnit** (nucleo, 787 pruebas sin fallas; 1 nueva):
- `CampanasZonaTest.elPorcentajeManda` (nueva). En los dos grupos, el de mayor % va primero aunque otro baje más pesos;
  los que no se pueden medir van al final, con su línea. Revisa también las cuentas: `null` sin sugerido o sin bajar de
  él, «99 %» como tope y «1 %» como piso, y el entero de abajo.
- `CampanasZonaTest.elCriterio`:
  - «57 % abajo de su sugerido» con 1,150 de 2,000 (57.5 %);
  - «40 % abajo de su sugerido» en «Con campaña»;
  - sin sugerido de hoy, la línea de antes y sin orden;
  - «1 %» con 5 de 2,000;
  - el % nunca habla del requerido.
- `laHojaYSuOrden`, `conLaRevision` y `losTextos`, con la línea nueva.
- **Prueba negativa**, cada cambio por separado (los 4 fallan como deben):
  - `POR_PORCENTAJE` en `false`: fallan `elPorcentajeManda` («expected:<[2, 1, 3]> but was:<[1, 3, 2]>»),
    `elCriterio` y `conLaRevision`;
  - el % contra el requerido: fallan las tres («29 %» en lugar de «57 %»);
  - redondear en vez del entero de abajo: fallan las tres («58 %»);
  - permitir «0 %»: fallan `elPorcentajeManda` y `elCriterio`.

**Los validadores sueltos:** `balance-kotlin.py` sobre los 2 `.kt` que cambiaron; `silencios.py`, `hilos.py`,
`referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`, `cierre-diferido.py`,
`miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`, `marco-que-crece.py`, `raiz-de-hoja.py`,
`vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y `calientes.py`, en verde; `node --check` de
`www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 6.0 min.
- Pasan las 788 pruebas de Kotlin de `testReleaseUnitTest`, sin fallas: las 787 de antes y 1 nueva.
- En el APK, `aapt2` confirma `versionName='v548'` sin `application-debuggable`.
- `apksigner` da la misma huella SHA-256 que la v547 (`db692ae7…3b108`).
- Los 843 archivos que compiló (todo menos los `.md`) son los mismos que van en el commit.

**Lo que no se pudo probar aquí:** la hoja con las campañas de verdad. Al abrirla, los primeros de «Abajo de su requerido»
deben ser los de mayor % abajo de su sugerido.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/CampanasZona.kt` | `POR_PORCENTAJE`, `ABAJO_DEL_SUGERIDO`, `abajoDelSugerido`, `porcentaje` y la línea y el orden de los dos grupos de campaña |
| `native-plugins/nucleo/test/…/CampanasZonaTest.kt` | `elPorcentajeManda` (nueva); `elCriterio`, `laHojaYSuOrden`, `conLaRevision` y `losTextos` con la línea nueva |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v548 |
| `PLAN-GALA.md` | §67: la v548 y los grupos del paso 1 |
| `MAPA-DE-LA-APP.md` | La fila de `CampanasZona` |
| `herramientas/app-del-banco.md` | El criterio, con el % de la v548 |
| `CAMBIOS-v548.md` | Este archivo |
