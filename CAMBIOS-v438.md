# v438 · La hoja Mensaje en Gala (sexta pantalla)

Sigue el diseño «Gala» (Claude Design, 5-oct). Después de los paneles (v437), la **hoja
Mensaje**: la que se abre con Escribir desde la ficha, desde Hoy o desde Mensajes («Mensaje a
un número libre», «Asistente de respuesta»). Tableros «App-Escribir» y «App-Mensaje» del
lienzo, que son esta misma pantalla antes y después de generar; la especificación cerrada
está en `PLAN-GALA.md` §10.

**Ningún campo cambia, ni su orden, ni lo que hace cada botón**: el mensaje se sigue
generando, corrigiendo, copiando y enviando por WhatsApp por el mismo camino.

## Qué cambia para el gestor

- **Arriba**: el botón redondo para volver y, a la derecha, el chip del **horario de
  contacto** (verde en horario, ámbar fuera), el mismo de Mensajes. Debajo, «MENSAJES» y
  **Escribir *un mensaje*** en grande.
- **A quién** («Este cliente» · «Un número libre») y **para qué** («Cobrar» · «Negociar» ·
  «Responder») son controles segmentados: el elegido de «para qué» va en oro.
- **El cliente** en su tarjeta: su joya con las iniciales, el nombre y el detalle de siempre
  (número, convenio o ruta y teléfono). Con un número libre, lo que dice siempre.
- **Las secciones** (Qué mandar · Cómo se escribe · Cifras · Afinar) son tarjetas de vidrio
  que se pliegan como antes: el título en grande, plegadas dicen lo que quedó puesto
  («Visita hoy · Media · Deudor») y la flecha gira al abrir. «2 datos» en ámbar cuando traen
  algo capturado.
- **Las opciones** (situación, presión, quién es, plantilla…) son píldoras que bajan de
  renglón: la elegida en oro **con su palomita**. Las cajas de texto son de vidrio y el borde
  se pone en oro al escribir; las cifras se escriben en la letra grande de los números.
- **Generar mensaje** en oro a todo lo ancho; generando, se queda en oro tenue con la barra
  moviéndose dentro.
- **Si falta algo**, el aviso sale junto a su campo en una tarjeta ámbar, como siempre.
- **El mensaje listo**: la tarjeta «MENSAJE LISTO» con el lápiz para corregirlo, el texto en
  letra grande y **Enviar por WhatsApp** en oro, **Copiar** y «Guardar como plantilla».

### Lo que cambió respecto al diseño
- **Sin la semana de mensajes dentro de la hoja**: la hoja no recibe al cliente por su clave
  (la semana sigue en la ficha y en Clientes).
- **La situación y la presión como píldoras**, no como tarjetas con ícono y barras: son las
  opciones que manda la app, y pueden cambiar sin tocar la pantalla.
- **Sin «Otra versión» aparte**: es volver a tocar Generar.
- **Sin la pantalla de «Quedó en su semana»**: al enviar se abre WhatsApp, como siempre.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `MENSAJE` en false: la hoja Mensaje de la v432 entera (`MensajeCampos`, la barra de
  título, los chips de antes). Su código y su layout siguen ahí.
- `PANELES`, `MENUS`, `FICHA`, `HOY`, `CLIENTES` y `BARRA`, como en la v437.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en
  5.2 min, hasta el APK (21.8 MB) y su verificación. JUnit: 443 pruebas, 0 fallas.
- Validadores de fuera del CI en verde: `conexiones-mensaje` (la pantalla Mensaje de punta a
  punta), `hoja-mensaje-bandera`, `sin-webview`, `referencias-kotlin`, `referencias-xml`,
  `silencios`, `hilos`, `marco-que-crece`, `raiz-de-hoja`, `cierre-diferido`,
  `include-pisa-id`, `ciclo-de-vida` y `balance-kotlin`.
- **Fotos con Paparazzi** (`MensajesFotos`): la hoja de un cliente, el número libre y el
  asistente de respuesta en Gala, y tres nuevas: con un aviso junto a su campo, generando y
  con el mensaje listo. Las 84 fotos de todas las pantallas, comparadas con las de la v437:
  76 idénticas; solo cambian las de la hoja Mensaje (y la hora del chip de Mensajes).
- No hay cálculo nuevo: todo sale del contrato de siempre (`MensajeHoja`), el horario de
  `MenusGala` y las iniciales de `HoyContrato`.

## Límites

- **Modo Sol**: igual que en la v437, Gala se ve igual con el Sol encendido (v441).
- Mientras viva el interruptor, un tipo de campo nuevo se escribe en los dos renderizadores.
- No se ha probado en un teléfono.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §10: la especificación cerrada de la hoja Mensaje en Gala; v438 hecha; una decisión nueva (§11) |
| `native-plugins/mensaje/java/…/MensajeCamposGala.kt` | Nuevo: las secciones y los campos de la hoja en Gala (mismo reparto, mismos campos vivos) y los dos controles segmentados |
| `native-plugins/mensaje/res/layout/ms_mensaje_gala.xml` | Nuevo: la hoja en Gala, con los mismos ids que `ms_mensaje.xml` |
| `native-plugins/mensaje/java/…/MensajeSheet.kt` | Con `Gala.MENSAJE`: su tema, su layout, la cabecera (volver, horario, título), la tarjeta del cliente, Generar y el mensaje listo en oro; el aviso junto al campo en ámbar. Los botones se leen como TextView. El camino de la v432, intacto |
| `native-plugins/mensaje/java/…/MensajeCampos.kt` | `seccionDe`, `ABIERTAS_DE_ENTRADA` y `traeDato` pasan de privadas a internas (para repartir igual en Gala); la sección acepta quién pinte su cabecera (`pintor`, null = la de siempre) y da su resumen. Nada cambia en la v432 |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `MENSAJE` |
| `herramientas/fotos-paparazzi/MensajesFotos.kt` · `Base.kt` | Fotos de la hoja con aviso, generando y con el mensaje listo; la hoja se monta con su tema |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La hoja Mensaje en Gala y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v438 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
