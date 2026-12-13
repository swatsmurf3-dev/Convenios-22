# v555 · Quién abona con gestor

Angel (12-dic), con los 11 Backups del handheld: «necesito identificar eso, los clientes que más abonan a gestores o a
mí, ya que eso para mí es lo potencial y necesario diferenciar o ubicarlos con facilidad al recorrer los clientes»;
«que revises bien la lógica de como va a ser para identificar esos clientes que abonan mucho a gestores y los que me han
abonado a mí muchas veces o pocas». Con las dos maquetas finales, 13-dic: «Hazlo y haz las modificaciones necesarias».
La especificación es PLAN-GALA.md §68.

## Qué cambia para el gestor

**1. Una insignia «$» en la joya** del cliente que abona con gestor, en todas las listas de Clientes:
- **salvia llena**: te abona seguido (2 días o más contigo en las últimas 12 semanas);
- **aro salvia**: te abonó una vez;
- **gris**: abona seguido con otros gestores (3 días o más y el último hace 4 semanas o menos), ninguno contigo.
- Los liquidados no la llevan. Va abajo a la derecha de la joya, por fuera, también sobre la palomita de ACTUALIZADO o
  de «Sin deuda».

**2. Un filtro nuevo, «Abonan con gestor»**, junto a «Todos»:
- en una zona, dos grupos: «TE ABONAN» y «CON OTROS GESTORES», cada uno con «N clientes · en 12 semanas»;
- en «Todos», por zona;
- arriba, los que más te han abonado; luego, los que más abonan en total; a igual cuenta, de la A a la Z;
- buscando, de la A a la Z como los demás filtros;
- vacío: «Nadie abona con gestor» y de dónde sale.

**3. El renglón de la lista de una zona, reacomodado** (también en las que van por zona: los filtros de «Todos» y los
vencidos):
- arriba a la derecha, el **pago requerido** grande, junto al nombre;
- debajo, los **días de atraso**, junto al número;
- a la derecha de la tercera línea, **lo que más importa**, en este orden:
  1. si las cifras son de antes: «Cifras de hace 8 días» en ámbar (el requerido de arriba puede no ser el de hoy);
  2. su nivel: «Te abonó 2 de 5 veces» en salvia, o «Abonó 5 veces con gestor»;
  3. si no tiene nivel, su último abono del banco: «Abonó $300 hace 9 días», en rosa con más de 30 días;
  4. nada.
- A la izquierda de la tercera línea, lo de siempre: SIN WHATSAPP, SIN DEUDA, la marca de hoy, ACTUALIZADO o el día de
  su último mensaje.
- Si no cabe todo, lo de la derecha va en su forma corta («Te abonó 2 veces», «Abonó 5 veces», «Abonó hace 9 d»), y
  ACTUALIZADO sin su día. Lo de la derecha nunca se recorta.
- Con «Sin deuda» vigente o liquidado: ni requerido, ni días, ni lo de la derecha (como lo del banco desde la v499).
- La línea de la campaña (v551) sigue debajo.
- En «Todos» de la A a la Z, «Convenios» de «Todos» y «Por completar», el renglón de siempre con la insignia.

**4. TalkBack** lee su nivel («te abonó 2 de 5 veces en 12 semanas») y, si es lo que se ve, su último abono.

**5. Las insignias llegan con la carga del banco.** El dato (`abonosGestor`) lo escribe la carga de los archivos del
banco con el OK de Angel, no la app. Antes de la primera carga, ni insignias ni nivel y el filtro dice 0. El renglón
nuevo sí sale: el requerido arriba y su último abono a la derecha.

**6. Solo hay que instalarla en el celular.** El Bluebird sigue con su APK.

## Interruptor

`Gala.ABONOS_EN_LISTA` (`true`). En `false`, la v554: sin la insignia, sin el filtro y con el renglón de siempre (las
cifras juntas en la tercera línea). Un filtro «Abonan con gestor» guardado (Seguir en la lista) abre «Todos».

## El dato y cómo se probó la regla

`clientes/<k>/abonosGestor = {f: "2026-12-11", dias: {"2026-12-06": 1, "2026-11-28": 0}}`:
- los días con abono a gestor de las últimas 12 semanas (`HistorialGestiones`: `idGestion` 1 con `fiMedio` 1);
- 1 si lo registró el dueño del handheld del Backup («te abonó»), 0 si fue otro gestor; sin números de empleado ni
  importes;
- un día con dos abonos cuenta una vez, en 1 si alguno fue tuyo;
- `f`, la fecha del dato. Los niveles se cuentan en el teléfono contra hoy: un cliente sube o baja sin otra carga;
- no viaja al servidor de mensajes (`FichaConsulta.SOLO_EN_EL_TELEFONO`).

Los niveles se probaron **hacia adelante**: en cuatro cortes del 11-oct al 20-nov, con los 10 Backups distintos del
16-nov al 12-dic, qué pasó en los 14 días siguientes.

| Nivel | Abonaron con gestor | Abonaron contigo |
|---|---|---|
| Te abona seguido | 50 % | 22 % |
| Te abonó una vez | 33 % | 8 % |
| Seguido con gestor | 45 % | 3 % |
| Los demás | 12 % | 1 % |

- Por días y no por semanas: 34 de 255 clientes tienen más días que semanas con abono.
- En la cartera de diciembre (329 clientes, al 11-dic): 7 te abonan seguido, 20 te abonaron una vez y 26 abonan seguido
  con otros gestores.

`herramientas/abonos-gestor.py` arma el PATCH (reglas en `herramientas/archivos-del-banco.md`):
- junta varios Backups del mismo handheld; con dos dueños distintos, se detiene;
- junta sus días con los del campo que ya estaba (los Backups pierden alrededor del 2.5 % de las filas viejas);
- escribe solo lo que cambia; un campo sin días se quita;
- casa la llave como siempre, y un repetido lo recibe en las dos;
- solo imprime cuentas. El PATCH trae llaves: se niega a escribirlo dentro del repo.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `AbonosGestor` (nucleo, nuevo) | • `de(crudo, hoyISO)`: el nivel con los días de la ventana de 84 (hoy incluido); un día escrito de dos formas cuenta una vez; lo futuro y lo que no es fecha no cuenta.<br>• `texto`: las formas larga y corta, y la de TalkBack.<br>• `comparar`: el orden del filtro.<br>• `ultimoAbono`: `fechaUltAbono` con `importeUltAbono` (la fecha sola no es pago).<br>• `derecha`: lo de la derecha de la tercera línea, en su orden.<br>• `forma`: la larga si cabe junto a lo de la izquierda en su forma más corta.<br>• `dia`: la fecha a días, sin zona horaria |
| `FichaConsulta` (nucleo) | `Renglon` trae además el requerido, los días y la edad por separado. `SOLO_EN_EL_TELEFONO` con `abonosGestor` |
| `ClientesGala` (nucleo) | `Filtro.ABONAN` (junto a «Todos»), `Criterios.abono`, sus dos grupos en la zona, por zona en «Todos», su orden y su lista vacía |
| `CarteraGala` | `abonoDe`: los niveles de toda la cartera, una vez por cartera nueva y por día. `ultimoAbonoDe`. Sin el interruptor, la fila no tiene el filtro y uno guardado abre «Todos» (`vigente`). Un error va a la traza y el renglón sale sin insignia |
| `CarteraGalaAdapter` | `pintarInsignia` (con un aro del color del renglón, tinte incluido), `pintarArriba` (requerido y días) y `pintarDerecha` (mide la forma y la pinta en su color); ACTUALIZADO pierde su día si no cabe con lo de la derecha; un renglón apagado apaga la joya y la insignia, no su caja; TalkBack |
| `cr_gala_fila.xml` | La joya en `crgfJoyaCaja` con `crgfInsignia` (23 dp, `gone`); `crgfRequerido` (serif 20 sp) en la primera línea y `crgfDias` (12.5 sp) en la segunda, `gone` de inicio |
| `Gala` | `ABONOS_EN_LISTA` |

## Cómo se comprobó

**`herramientas/compilar-local.py`: todo en verde en 7.2 min.** Los 90 pasos del CI: pruebas, validadores, la
compilación de Android (`assembleRelease`) y la integridad del APK. Maven Central contestó 429 a este entorno en los
dos primeros intentos; el tercero bajó lo mismo de su espejo de Google (un ajuste de Gradle solo de esta sesión, fuera
del repo). Se corrió otra vez después del arreglo de la insignia (abajo): todo en verde en 5.8 min.

**JUnit** (en ese mismo paso): 809 pruebas del proyecto sin fallas, las 799 de `main` y 10 nuevas, más la de ejemplo
de Capacitor.
- `AbonosGestorTest` (9, nueva):
  - `losNiveles`: los tres niveles, sus textos y los bordes (2 días contigo, 1, 3 con gestor, el último a 28 y 29 días);
  - `laVentana`: hace 83 días cuenta y 84 no; lo de más de 12 semanas se cae solo con los días;
  - `loQueTraeLaCarga`: 1, `true` o «1» es tuyo; el mismo día de dos formas, en los dos órdenes; lo que no es fecha;
    el campo en otra forma; `abonosGestor` en `SOLO_EN_EL_TELEFONO`;
  - `elOrdenDelFiltro`, `elUltimoAbonoDelBanco`, `loDeLaDerecha`, `laFormaQueCabe`, `losDias` y
    `lasCifrasPorSeparado`.
- `ClientesGalaTest.abonanConGestor` (nueva): quién deja pasar el filtro (sin liquidados ni los que no tienen nivel),
  los dos grupos de la zona con su orden y su cuenta, por zona en «Todos», buscando de la A a la Z y la lista vacía.

**Prueba negativa:** cada cambio, por separado, sobre la copia de `compilar-local.py`. Los 9 hacen fallar su prueba,
como deben, y sin ellos las tres clases pasan limpias:
- contar el día 84: `laVentana` («expected TE_ABONO_UNA_VEZ but was TE_ABONA»);
- un día con dos abonos, que gane el último: `loQueTraeLaCarga`. Solo lo agarra la prueba en el otro orden, que se
  agregó por eso;
- «con gestor» sin pedir que el último sea reciente: `losNiveles` («el último hace 29 días»);
- el orden al revés (menos días contigo primero): `elOrdenDelFiltro`;
- el nivel antes que las cifras viejas: `loDeLaDerecha`;
- un importe de 0 como abono: `elUltimoAbonoDelBanco`;
- el filtro con los liquidados (7 en lugar de 6), buscando por nivel en lugar de A–Z, y la zona sin sus dos grupos:
  `abonanConGestor`.

**Las fotos de Paparazzi** (`fotos-paparazzi.py --solo 'CarteraFotos.abonan*'`, con la cartera inventada de las fotos):
- `abonanEnLaZona`: la zona más grande con las tres insignias, unas cifras de antes, su último abono de 9 y de 45 días,
  dos escritos hoy, un «Sin deuda» y uno sin nada a la derecha. Sale como la maqueta: el requerido arriba, los días
  abajo y lo de la derecha en su forma corta junto a ACTUALIZADO.
- `abonanFiltro`: «TE ABONAN» (3 contigo, luego 1 de 4 y 1 de 2) y «CON OTROS GESTORES» (5, luego 3 con «Sin deuda»:
  solo la insignia).
- **Encontraron un defecto**, ya corregido: en un renglón apagado (escrito hoy, o el eco de un No contactable) la
  insignia salía cortada a la derecha. El renglón le pone el alfa a cada hija, y con alfa Android dibuja la caja de la
  joya en una capa recortada a sus 38 dp. Ahora se apagan la joya y la insignia, no su caja. La foto otra vez: la
  insignia completa y apagada.

**Los validadores:**
- En verde, los 11 de Python del CI, `sol-gala` y `referencias-kotlin`. Los 274 XML de `res/` se parsean.
- Los de Node del CI, en verde dentro de `compilar-local.py`. `node --check` de `www/ia-mensajes.js` y `www/sw.js`.

**La herramienta de la carga**, con los 11 Backups de Angel (se quedan en la sesión, no van al repo):
- `--resumen`: fecha del dato 12-dic; 254 clientes con abono a gestor, 565 días, 61 del dueño.
- Al 11-dic, la cartera de diciembre da 7, 20 y 26, igual que el análisis.
- Con una cartera de llaves inventadas: casan 255 de 255; el PATCH trae 255 nuevos, 1 cambiado y 1 quitado; el
  repetido recibe lo mismo que su par; un día suyo de antes se conserva; correrla otra vez da 0 cambios.
- Se niega con `--salida` dentro del repo, con Backups de dos handhelds y sin `--clientes`.

**Lo que no se pudo probar aquí:**
- La carga a Firebase: necesita el OK de Angel y las llaves, que no están en esta sesión. Hasta entonces, nadie lleva
  insignia.
- El renglón en el teléfono, con la cartera de verdad. Con la v555 en el celular, después de la carga:
  1. abre Clientes → una zona. Los que te abonan llevan el «$» salvia y «Te abonó N veces» a la derecha;
  2. toca «Abonan con gestor»: «TE ABONAN» arriba y «CON OTROS GESTORES» abajo;
  3. los demás llevan su requerido arriba a la derecha y, si abonaron, «Abonó $X hace N días».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/AbonosGestor.kt` | Nuevo: los niveles, sus textos, el orden, el último abono y lo de la derecha |
| `native-plugins/nucleo/test/…/AbonosGestorTest.kt` | Nuevo: 9 pruebas |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `Renglon` con `requerido`, `dias` y `edad`; `abonosGestor` en `SOLO_EN_EL_TELEFONO` |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | `Filtro.ABONAN`, `Criterios.abono`, `GRUPO_TE_ABONAN`, `GRUPO_OTROS_GESTORES` y `VACIO_ABONAN` |
| `native-plugins/nucleo/test/…/ClientesGalaTest.kt` | `abonanConGestor` (nueva); `criterios` con `abono` |
| `native-plugins/gala/java/…/Gala.kt` | `ABONOS_EN_LISTA` |
| `native-plugins/cartera/java/…/CarteraGala.kt` | `abonoDe`, `ultimoAbonoDe` y `vigente`; el filtro en la fila |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | La insignia, el requerido y los días arriba, lo de la derecha, el renglón apagado sin cortar la insignia y TalkBack |
| `native-plugins/cartera/res/layout/cr_gala_fila.xml` | `crgfJoyaCaja`, `crgfInsignia`, `crgfRequerido` y `crgfDias` |
| `herramientas/abonos-gestor.py` | Nuevo: el PATCH de `abonosGestor` desde los Backups |
| `herramientas/fotos-paparazzi/CarteraFotos.kt` | `abonanEnLaZona` y `abonanFiltro` |
| `herramientas/archivos-del-banco.md` | «Abonos a gestor»: las reglas de la carga y cómo se corre |
| `herramientas/tablas-del-banco.md` | En `HistorialGestiones`, la liga a la carga. Los 10 Backups son del 16-nov al 12-dic (la fecha del dato, la más reciente de `fdFechaInsercion`); decía «del 9-nov», la fila más vieja del primero |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v555 |
| `PLAN-GALA.md` | §68: la especificación |
| `MAPA-DE-LA-APP.md` | El campo `abonosGestor`, las filas de `cartera/` y `nucleo/`, el interruptor y la herramienta |
| `CLAUDE.md` | §10: `abonosGestor` |
| `CAMBIOS-v555.md` | Este archivo |
