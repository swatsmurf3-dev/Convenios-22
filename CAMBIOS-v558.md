# v558 · Ubaldo: aspecto nuevo y «Ocultar datos sensibles»

Angel (22-dic): «Que más recomiendas en mejorar?… visualmente quiero que tú me des la mejor recomendación», «Si, también
agrega en ajustes una opción a activar/desactivar para que oculte completamente datos sensibles de los clientes, es decir
su requerido, sugerido etc que solo quede su nombre, número de teléfono, número de cliente y dirección, que lo demás se
oculte completamente» y «Al terminar haz merge y me mandas el link».

Todo es de la app de **Ubaldo**. Convenios se queda igual, y a los que ya la tienen no les llega nada.

## Qué cambia para el gestor (Ubaldo)

**1. El aspecto.** Nada se movió de lugar.
- Títulos y cifras con letra gruesa (Barlow Semi Condensed) en lugar de la letra fina con remates: se lee mejor al sol.
- Botones de un violeta sólido con letra blanca, en lugar del degradado claro.
- Fondo liso y tarjetas sólidas, sin el grano, la luz de arriba ni el contorno.
- Los colores que dicen algo (vencido, cobrado, ruta, sin deuda, cada zona) no cambian.

**2. «Ocultar datos sensibles»**, en Herramientas → Este teléfono. Un botón: «Encender» / «Apagar». Viene apagada, y es de
cada teléfono (no de la cartera ni del gestor).

Encendida, de cada cliente **solo se ve su nombre, su teléfono, su número de cliente y su dirección** (con su zona):

| Pantalla | Lo que se va |
|---|---|
| Clientes | Requerido, sugerido, campaña, días, abonos, la insignia «$», «VENCIDO», «RUTA», la nota, los colores de actualizado y sin deuda, la semana de mensajes, los filtros, «Campañas», «Para atender» y «Donde ibas». Las listas van de la A a la Z |
| Hoy | Marcas, notas y etiquetas de cada cliente, «Para escribir hoy» y la campana. Los convenios del día salen en la zona «También hoy», sin decir quién ya pagó |
| Ruta y «Cerca» | Monto, días de atraso y estado. En el mapa todos del mismo color |
| Ficha | Todo menos nombre, zona, número, Llamar, Escribir, Cómo llegar, teléfono y domicilio. Tampoco la foto |
| Editar | Condiciones del convenio, notas y fotos. Lo que ya tenía se conserva al guardar |
| Mensajes | El Centro de envío |
| Avisos del teléfono | El de un compromiso dice «Tienes un pendiente», sin nombre ni monto |

- No se tapa con puntitos: se quita. Nada se borra: al apagarla vuelve todo como estaba.
- «Escribir» abre el WhatsApp del cliente vacío: la hoja que redacta el mensaje enseña lo que debe.
- Con la opción encendida no se puede cobrar, ver pendientes, generar el mensaje desde la ficha ni mandar a la PAX. Para
  eso se apaga.
- Se quedan las cuentas del propio gestor («Hoy puedes contactar a 214», cuántos faltan por zona) y el alta de un cliente
  nuevo, que pide sus datos completos.

## Cómo está hecho

- `Gala.PRIVACIDAD` es `false` en el repo: Convenios no tiene ni la fila. `marcas/ubaldo/marca.json` la pone en `true` al
  vestir la app.
- Qué sale y qué no lo decide `Privado` (`nucleo/`, puro, con JUnit). Es solo presentación: Firebase, los filtros y las
  cuentas siguen con todo.
- La ficha oculta por lista de lo que **sí** se ve: una sección nueva queda oculta sin que nadie se acuerde.
- Si la app no puede leer si está encendida, no enseña.

## Cómo se comprobó

- **Fotos con la opción encendida:** las mismas de Hoy (y Modo Sol), Clientes, la ficha y Herramientas, 127 en total. Cada
  una falla si queda a la vista, o para el lector de pantalla, una cifra, un estado o unos días de atraso. Encontró un hueco
  de verdad (la zona decía «día de pago» y «Cobrados · 0») y se corrigió. Total de Ubaldo: 397 fotos, 0 fallas.
- **Convenios igual que antes:** sus 269 fotos contra las de la v557. 169 son idénticas; las otras 100 solo cambian en lo
  que depende de la hora, del día y del orden en que se tomaron.
- **JUnit:** 821 pruebas en verde, 10 nuevas de `Privado`.
- **`compilar-local.py`** de Ubaldo y de Convenios, todo el CI en verde, y los validadores de `herramientas/`.
- **`vestir-marca.py ubaldo --probar`**, con sus 4 pruebas negativas.
- Falta verlo en un teléfono de verdad: nadie ha abierto Ubaldo todavía.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `nucleo/…/Privado.kt` y `PrivadoTest.kt` | Nuevo: lo que queda de cada cliente, y sus pruebas |
| `gala/…/Gala.kt`, `GalaEstado.kt` | `PRIVACIDAD` (apagado en Convenios) y si el teléfono la tiene encendida |
| `ajustes/…/AjustesNativos.kt`, `AjustesGala.kt`, `gala_ic_ocultar.xml` | La fila y su ícono; Mensajes sin el Centro de envío |
| `cartera/…/CarteraGala.kt`, `CarteraGalaAdapter.kt`, `cr_cartera_gala.xml` | Clientes |
| `hoy/…/HoyPantallaGala.kt`, `HoyRutaMapa.kt` | Hoy, la ruta y «Cerca» |
| `nativesheet/…/FichaHojaGala.kt`, `NuevoClienteSheet.kt` | La ficha y Editar |
| `campana/…/CampanaNav.kt`, `PendientesDirectos.kt`, `avisos/…/AvisosCompromisos.kt` | La campana y los avisos |
| `gala/res/values*/colors_gala.xml`, `temas_gala.xml`, `gala_bg_btn_vidrio.xml`, `GalaVistas.kt`, `GalaActualizado.kt`, `AjustesCamposGala.kt`, `MensajeSheet.kt`, `PendientesClienteSheet.kt`, `lg_login_gala.xml` | Dos nombres nuevos de color (`gala_boton_quieto`, `gala_sobre_claro`) con el valor de siempre: en Convenios se ve igual, y Ubaldo los puede cambiar aparte |
| `marcas/ubaldo/` | `tokens` y los interruptores en `marca.json`; la letra (`res/font/`, `letra.py`, `LICENCIA-LETRA.txt`) |
| `herramientas/vestir-marca.py` | Pone la letra y los `tokens`, con una prueba negativa más |
| `herramientas/fotos-paparazzi/`, `fotos-paparazzi.py` | `PrivadoFotos.kt`: las fotos con la opción encendida, y falla si queda algo sensible a la vista. Se toman en tres procesos a la vez |
| `www/ia-mensajes.js`, `www/sw.js` | Versión v558 |
| `CLAUDE.md`, `MAPA-DE-LA-APP.md` | La opción y el aspecto de Ubaldo |
