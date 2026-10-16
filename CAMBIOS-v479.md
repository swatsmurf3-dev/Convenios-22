# v479 · «Escribirle mañana»

Angel pidió: «una opción dentro de las tarjetas de los clientes así como la de "no tiene deuda" pero una
que sea para que marque esos clientes y los ponga en otro apartado para mandarles mensajes al día
siguiente yo, ya que cuando termino mi turno, en casa checo los clientes potenciales a los cuales
mandarles mensajes al día siguiente y normalmente lo hago en un cuaderno». Eligió el nombre «Escribirle
mañana» y la lista «Para escribir hoy»; que los que no alcance se queden para el otro día, con un botón
para quitar a todos; y un renglón en Hoy. Vio la maqueta y dijo «Sí, hazlo». La especificación está en
`PLAN-GALA.md` §38; las decisiones pasan a §39, con las de esta versión.

## Qué cambia para el gestor

Es para **todos los gestores**: cada uno aparta en su base, y lo ve en todos sus teléfonos.

- **En la ficha**, debajo de «Sin deuda», un botón nuevo: **«Escribirle mañana»** (borde fucsia y el
  ícono del separador).
  - Un toque lo aparta: el botón se llena de fucsia y dice «Para escribirle mañana, viernes 16 · Quitar».
  - Otro toque lo quita: «Ya no está apartado».
  - Apartado de madrugada (antes de las 5), es para ese mismo día: «Para escribirle hoy · Quitar».
  - Si se quedó de antes: «Para escribirle desde el martes 14 · Quitar».
- **En Hoy** (por contacto), debajo del anillo, el renglón **«Para escribir hoy»**:
  - cuántos te faltan, en fucsia, y «DE 8»; abajo, «los que apartaste» (o «ya les escribiste a todos»);
  - solo sale si hoy tienes apartados;
  - al tocarlo abre Clientes con la lista.
  - No cambia la cifra grande ni las zonas: los apartados siguen donde estaban.
- **En Clientes · «Para atender»**, una tarjeta fucsia a lo ancho, encima de las cuatro de siempre:
  - «5 de 8 · Para escribir hoy · ya les escribiste a 3»;
  - sin nadie para hoy y con apartados para mañana: «6 · Para mañana · los que apartaste para el viernes 16»;
  - sin nada: «0 · Para escribir hoy · apártalos desde su ficha».
- **El filtro «Escribir hoy»**, en la fila de filtros después de «Todos», con su número. La lista:
  - los de hoy y los que se quedaron de antes, **por zona**;
  - cada uno con su WhatsApp y una línea: «Apartado anoche», «Apartado ayer», «Apartado el sábado 3»;
  - si todavía no pasan sus 3 días, en ámbar: «Descansa hasta mañana» (sigue en la lista: tú decides);
  - los de antes llevan la etiqueta fucsia «DE AYER» (o «DEL LUN 13»);
  - debajo, «Ya les escribiste a 3 · están en «Escritos hoy»»;
  - el botón **«Quitar a todos los de hoy»**, que pregunta antes («¿Quitar a los 5 de hoy de la lista?»
    · «Solo salen de esta lista. No se borra nada de los clientes, y puedes volver a apartarlos.») y
    avisa «Quitaste a 5 de la lista»;
  - al final, **«PARA MAÑANA · VIERNES 16»** con los que apartaste para el día siguiente: en la noche
    ves tu lista antes de dormir. El botón no los toca.
- **Cuándo sale de la lista**: cuando le escribes (un mensaje o un WhatsApp) después de apartarlo. Ver
  su ficha o mandarle el recado a una referencia no cuenta.
- **No hace**: no avisa ni manda mensajes solo; no cambia «Sin deuda», la regla de los 3 días, Hoy por
  contacto ni la ruta; no pone etiqueta en las otras listas.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `ESCRIBIR_MANANA` en false: ni el botón de la ficha, ni el renglón de Hoy, ni la tarjeta de «Para
  atender», ni el filtro. Las marcas que ya estén en Firebase se quedan sin efecto.
- Los demás, como en la v478.

## Cómo se comprobó

- JUnit, `EscribirMananaTest` (10 pruebas):
  - el día: antes y después de las 5, fin de mes y de año;
  - leer la marca (y que una marca que no se entiende no cuenta);
  - dónde va cada uno: hoy, de antes, mañana o ya escrito (escrito y WhatsApp después de apartarlo; la
    vista, el recado y lo de antes de apartarlo no cuentan);
  - los escritos de hoy, las cuentas, la línea del renglón, el botón, Hoy, la tarjeta y la lista;
  - que ningún texto salga vacío.
- `ClientesGalaTest.escribirHoy`: quién deja el filtro, el número, los grupos por zona, «DE AYER», los
  pies (la línea de los escritos y el botón), «PARA MAÑANA» y los textos. `HoyContactoTest.paraEscribirHoy`:
  el renglón de Hoy (faltan 2 de 3, uno para mañana).
- Fotos de Paparazzi, revisadas en normal y en Modo Sol:
  - `HojasFotos_fichaGalaSinDeudaSinMarcar`: el botón sin apartar, debajo de «Sin deuda»;
  - `HojasFotos_fichaGalaEscribirManana`: apartado, «Para escribirle mañana, viernes 16 · Quitar»;
  - `HoyFotos_galaContactoEscribir`: el renglón, «5 DE 6»;
  - `CarteraFotos_escribirHoyInicio`: la tarjeta «5 de 6 · Para escribir hoy · ya le escribiste a 1»;
  - `CarteraFotos_filtroEscribirHoy` y `…Abajo`: la lista por zona con «Apartado anoche», «DE AYER»,
    «Descansa hasta mañana», la línea de los escritos, «Quitar a todos los de hoy» y «PARA MAÑANA ·
    MARTES 6».
- `herramientas/compilar-local.py` completo **en verde** en 9.1 min, sobre `main` con la v477 y la v478: los
  66 pasos que corre aquí (de los 72 del CI), hasta el APK y su verificación, con las 564 pruebas JUnit
  (45 clases).
- Validadores en verde: `balance-kotlin`, `referencias-kotlin`, `referencias-xml`, `silencios`,
  `sol-gala`, `hilos`, `ciclo-de-vida`, `marco-que-crece`, `include-pisa-id`, `override-en-clase`,
  `miembros-fuera`, `prestamos-kotlin`, `raiz-de-hoja`, `vistas-de-textura`, `calientes` (lo que marca
  ya estaba), `cierre-diferido`, `icono-avance` y `conexiones-mensaje`.

## Límites

- **Quién ya le escribió sale de los intentos de contacto** (los mismos de la regla de los 3 días): un
  mensaje mandado desde la app o un WhatsApp abierto desde ella. Si le escribes desde WhatsApp sin
  pasar por la app, sigue en la lista hasta que lo quites.
- La ventana de «¿Quitar a los 5…?» no está en las fotos: es una ventana aparte y las fotos toman la pantalla.
- No se ha probado en el teléfono. Lo primero: abrir una ficha → «Escribirle mañana» → Clientes →
  filtro «Escribir hoy», y ver al cliente en «PARA MAÑANA».

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §38: la especificación; §34: lo que dicen los archivos del banco de la distancia (línea recta exacta, 150 m cuenta, 200 m solo avisa); las decisiones pasan a §39 |
| `native-plugins/nucleo/java/…/EscribirManana.kt` | **Nuevo.** El dato, el día, dónde va cada uno, las cuentas y todos los textos |
| `native-plugins/nucleo/test/…/EscribirMananaTest.kt` | **Nuevo** |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | El filtro `ESCRIBIR_HOY`, el criterio `apartado`, los pies (`Item.Pie`), «PARA MAÑANA», el título, el subtítulo y la lista vacía |
| `native-plugins/nucleo/java/…/HoyContacto.kt` · `HoyGala.kt` | El resumen del renglón de Hoy (`Dia.escribir`) |
| `native-plugins/nucleo/java/…/MarcasHoy.kt` | El ícono `SEPARADOR`, la línea en ámbar y el pie que cierra el grupo |
| `native-plugins/nucleo/test/…/ClientesGalaTest.kt` · `HoyContactoTest.kt` | Las pruebas de la lista y del renglón |
| `native-plugins/gala/java/…/GalaEscribir.kt` | **Nuevo.** El fucsia, sus fondos y el ícono pegado al texto |
| `native-plugins/gala/res/drawable/gala_ic_separador.xml` | **Nuevo.** El ícono del separador |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `ESCRIBIR_MANANA` |
| `native-plugins/gala/java/…/GalaMarca.kt` | La línea en ámbar y el ícono del separador |
| `native-plugins/nativesheet/java/…/FichaConsultaVista.kt` | El botón de la ficha: apartar, quitar y sus avisos |
| `native-plugins/hoy/java/…/HoyPantallaGala.kt` · `hoy/res/layout/hy_hoy_gala.xml` | El renglón «Para escribir hoy» (`hygEscribir`) |
| `native-plugins/cartera/java/…/CarteraGala.kt` · `cartera/res/layout/cr_cartera_gala.xml` | La tarjeta de «Para atender» (`crgAtEscribir`), el filtro, la línea de cada renglón, «Quitar a todos los de hoy» con su pregunta y abrir con el filtro desde Hoy |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | Los pies de la lista (`PieVista`), la etiqueta fucsia y la cabecera pegada que no se queda sobre los pies |
| `herramientas/fotos-paparazzi/Base.kt` · `CarteraFotos.kt` · `HojasFotos.kt` · `HoyFotos.kt` | Las fotos de «Escribirle mañana» |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | «Escribirle mañana», `EscribirManana`, `GalaEscribir` y el interruptor (38 nombres, 38 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v479 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
