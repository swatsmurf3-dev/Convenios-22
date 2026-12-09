# v551 · El % de la campaña en la lista de la zona

Angel (7-dic), con la captura de «Campañas · Todos los clientes»: «Puedes hacer que también cuando los revise por zona,
debajo diga cuánto % de descuento es que tienen?». La hoja «Campañas» de una zona ya lo decía desde la v548; aclaró «Si
la lista normal de la zona». Desde la v551, la lista de la zona (Clientes → la zona, la de los botones de WhatsApp) lo
dice debajo de cada cliente.

## Qué cambia para el gestor

**1. Una línea más, debajo de todo y en oro:** «Campaña: 57 % abajo de su sugerido».
- Es el mismo % de la hoja «Campañas», con la misma cuenta. Mide lo que paga con la campaña contra su sugerido, nunca
  contra el requerido. Va con el entero de abajo: 57.5 % dice «57 %».
- Lleva «Campaña:» adelante porque, fuera de la hoja, un «57 % abajo» suelto se podría leer como el de su requerido.
- El nombre, el número y la línea de la marca y lo del banco no se mueven.
- El renglón crece unos 19 dp, solo en los que la llevan.

**2. Si no cabe, la forma corta:** «Campaña: 57 % abajo».
- La larga mide 198 dp. Cabe en un teléfono de 393 dp de ancho: deja 223 dp libres, 207 con el índice de letras.
- En uno de 360 dp (190 dp libres) o con la letra grande va la corta, de 116 dp. Así el % nunca se recorta.

**3. Solo cuando la hoja diría un %:** el Bluebird leyó hoy su campaña y sus cifras, y tiene una regularización de un
solo pago que baja de su sugerido de hoy.
- Si no, el renglón queda como estaba. Pasa con estos:
  - no se revisó hoy;
  - sin campaña;
  - solo liquidación, o regularización en semanas;
  - sin su sugerido de hoy, o la campaña no baja de él;
  - su requerido cambió después de leer.
- Al día siguiente la línea se va hasta que el Bluebird lo revise otra vez.
- Sale en cuanto el Bluebird guarda la lectura, sin cerrar la lista: se repinta con cada cambio de la cartera.

**4. Solo en la lista de una zona.**
- En «Todos los clientes» y en «Por completar», el renglón queda igual.
- Como lo del banco, no sale con «Sin deuda» vigente ni en los liquidados.

**5. Con «Campaña especial»**, la lista dice el % de la regularización, que sí se leyó. La hoja sigue diciendo que
revises la especial a mano.

**6. TalkBack** la lee después de lo del banco: «campaña 57 % abajo de su sugerido».

**7. Solo hay que instalarla en el celular.** El Bluebird sigue con el lector v546.

## Interruptor

`Gala.CAMPANA_EN_LISTA` (`true`). En `false`, el renglón de la v550.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `CampanasZona` (nucleo) | • `enLista(crudo, hoyISO)`: la línea en sus dos formas, más la de TalkBack. Usa lo mismo que `fila()`: `leido`, `regularizacion`, `pago`, `abajoDelSugerido` y `porcentaje`. Da `null` si la hoja no diría un %.<br>• `conPorcentaje(lista)`: solo la lista de una zona (`when` sobre las tres listas, sin `else`).<br>• Los textos `EN_LISTA` («Campaña: ») y `ABAJO_CORTO` (« abajo») |
| `CarteraGala` | `campanaDe(c)`: si el interruptor está prendido y es la lista de una zona, llama a `enLista` con el crudo del cliente y el día de hoy (o el reloj de las pruebas, si lo hay). Un error va a la traza y el renglón sale sin línea |
| `CarteraGalaAdapter` | `pintarCampana`: la forma larga si cabe en lo ancho de la tercera línea (`anchoTercera`, el mismo de «ACTUALIZADO»); si no, la corta; sin línea, `gone`. No sale con «Sin deuda» vigente ni en liquidados, como lo del banco. TalkBack la lee después de lo del banco |
| `cr_gala_fila.xml` | `crgfCampana`, debajo de la tercera línea: `TextAppearance.Gala.Nota` a 12 sp en `gala_oro_claro`, en un solo renglón y `gone` de inicio |

## Cómo se comprobó

**JUnit** (nucleo, 795 pruebas sin fallas: las 794 de `main` y 1 nueva). Gradle no pudo bajar sus dependencias (ver
abajo). Por eso las 62 clases de pruebas se compilaron con el compilador oficial de Kotlin 2.1.20 y corrieron con
JUnit 4.13.2.
- `CampanasZonaTest.enLaListaDeLaZona` (nueva) comprueba:
  - 850 de un sugerido de 2,000, abajo de su requerido: «Campaña: 57 % abajo de su sugerido», la corta «Campaña: 57 %
    abajo» y «campaña 57 % abajo de su sugerido» para TalkBack;
  - la campaña igual a su requerido: «40 %», también contra su sugerido;
  - «Regularizacion Legendaria»: «65 %»;
  - 5 de 2,000: «1 %», nunca «0 %»;
  - ninguna línea en 11 casos: sin cliente, vacío, sin campaña, la campaña de otro día, las cifras de otro día, el
    requerido cambiado después de leer, sin su sugerido de hoy, la campaña que no baja de su sugerido, solo
    liquidación, regularización en semanas y otro plan;
  - cliente por cliente (16 casos), lo mismo que la hoja: cuando la hoja dice un %, la lista dice «Campaña: » más esa
    línea; cuando no, nada;
  - solo la lista de una zona, no «Todos los clientes» ni «Por completar».
- `losTextos`, con los dos textos nuevos.
- **Prueba negativa**: cada cambio, por separado, sobre una copia. Los 5 hacen fallar `enLaListaDeLaZona`, como deben:
  - ignorar la fecha de la campaña: «expected null, but was: … Campaña: 57 % …»;
  - el % contra el requerido: «29 %» en lugar de «57 %»;
  - el sugerido guardado sin `vigentes()`: «expected null» con las cifras de otro día;
  - sin «Campaña: » adelante;
  - la línea también en «Todos los clientes».

**Los validadores del CI:**
- En verde, los 11 de Python: `balance-kotlin.py`, `ciclo-de-vida.py`, `cierre-diferido.py`, `claves-prefs.py`,
  `include-pisa-id.py`, `marco-que-crece.py`, `miembros-fuera.py`, `override-en-clase.py`, `raiz-de-hoja.py`,
  `referencias-xml.py` y `vistas-de-textura.py`.
- Los 274 XML de `res/` se parsean, y pasa `node --check` de `www/ia-mensajes.js` y `www/sw.js`.
- De los 41 de Node pasan 36. Los otros 5 (`armar-final`, `entrada-cruda`, `neg-libre-servidor`, `nota-del-gestor` y
  `prompt-maestro`) fallan igual sobre `main`, sin la v551: comparan con versiones viejas de git y este clon no trae
  historia.

**`herramientas/compilar-local.py`: no se pudo correr.**
- Se intentó tres veces, y una más solo ese paso. Las cuatro se cayeron en el paso 56: Maven Central contestó 429
  (demasiadas peticiones) a este entorno al bajar `kotlin-stdlib` 2.1.20, `kotlin-bom` y `osmdroid`.
- Gradle lo enseña como «Cannot invoke "java.util.List.get(int)" because "path" is null». No es del código.
- Falta ver que compile el Kotlin de Android: `CarteraGala`, `CarteraGalaAdapter`, `Gala` y `R.id.crgfCampana`. Eso lo
  dice el CI al hacer merge.
- A mano se revisó lo que usa: `Fila` es `inner class` y por eso llega a `campana`. Estos existen con esos tipos:
  `tipoLista`, `crudoDe`, `relojFijo`, `zonaHoraria`, `LecturaPax.hoyISO(Long, TimeZone)`,
  `Traza.anota(String, Throwable)` y `anchoTercera(): Int`.

**Lo que no se pudo probar aquí:** el renglón en el teléfono, con campañas de verdad. Con la v551 en el celular:
1. revisa las campañas de una zona con el Bluebird (o espera a que revise algunos);
2. abre Clientes → esa zona. Los revisados hoy con campaña llevan «Campaña: N % abajo de su sugerido», con el mismo %
   que la hoja «Campañas» de la zona;
3. los no revisados hoy, los que no tienen campaña y los liquidados quedan como antes. En «Todos los clientes» no hay
   línea.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/CampanasZona.kt` | `EN_LISTA`, `ABAJO_CORTO`, `conPorcentaje`, `EnLista` y `enLista` |
| `native-plugins/nucleo/test/…/CampanasZonaTest.kt` | `enLaListaDeLaZona` (nueva); `losTextos` con los dos textos nuevos |
| `native-plugins/gala/java/…/Gala.kt` | `CAMPANA_EN_LISTA` |
| `native-plugins/cartera/java/…/CarteraGala.kt` | `campanaDe`, que se le pasa al adaptador |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | `campana`, `crgfCampana`, `pintarCampana` y TalkBack |
| `native-plugins/cartera/res/layout/cr_gala_fila.xml` | `crgfCampana` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v551 |
| `PLAN-GALA.md` | §67: la v551 |
| `MAPA-DE-LA-APP.md` | Las filas de `cartera/`, de `CampanasZona` y de los interruptores de `Gala`; la liga a `tablas-del-banco.md` |
| `herramientas/tablas-del-banco.md` | Nuevo (8-dic, sin cambio en la app): qué es cada tabla de los tres archivos del banco `_23`, con las cifras cotejadas contra la PAX. Sin datos de clientes |
| `herramientas/archivos-del-banco.md` | La liga al catálogo. `planesDisponibles` es el número de planes que enseña la PAX. `fitipocampania` no dice quién tiene campaña. `fnBonificacion` es el descuento por liquidar. `MultiDomicilios` también viene en el Backup |
| `herramientas/app-del-banco.md` | «Cuándo cambian las cifras» (8-dic, sin cambio en la app): qué cambia del requerido la víspera, el día de pago y el día siguiente, medido en las lecturas repetidas del Bluebird; en qué día de la semana pagan los asignados; la lista de la ruta y la «Próxima fecha de pago» del expediente. Sin datos de clientes |
| `CAMBIOS-v551.md` | Este archivo |
