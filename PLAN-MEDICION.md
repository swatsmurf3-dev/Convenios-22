# Plan de la medición · qué mensaje te cobra

> Especificación cerrada, **por aprobar**. El 9-oct-2026 Angel dijo «Sí» a dejarla escrita antes de
> programarla. Junta su idea (si le vuelves a escribir, el mensaje no funcionó) con la propuesta 4
> (comparar con los pagos). Todavía no hay nada programado. La v465 (otra sesión) ya está en `main`:
> esto sería la v466 o la siguiente libre.

## 1. La cifra

**Cuántos mensajes te cuesta cada pago.** Se cuenta según la presión con que se escribió el mensaje
(Suave, Media o Alta) y solo se comparan clientes con atraso parecido.

Ejemplo: escribiste 25 mensajes con Suave y 9 terminaron en pago. Suave te cuesta 25 ÷ 9 =
**2.8 mensajes por pago**.

Los mensajes no cambian: esto solo cuenta. Cada gestor ve lo suyo, porque cada uno tiene su propio
Firebase.

## 2. Qué cuenta como pago

Casi nunca registras cobros en la app (v455). Lo que sí haces es revisar en la PAX y, si el cliente
no debe, marcarlo «Sin deuda» en su ficha (v458). Esa es la señal:

- **Pagó** = lo marcaste «Sin deuda» o registraste su cobro (en los convenios).
- Si quitas la marca, cuenta como si nunca la hubieras puesto.
- **Es lo único que depende de ti.** Si revisas, ves que no debe y no lo marcas, ese mensaje queda
  «sin dato».

## 3. En qué caso queda cada mensaje

Cuenta lo primero que pasa con ese cliente en los **7 días** después del mensaje, que es su ciclo
semanal:

| Caso | Qué pasó primero | Cómo cuenta |
|---|---|---|
| **Funcionó** | Lo marcaste «Sin deuda» o registraste su cobro | A favor |
| **No funcionó** | Le volviste a escribir: otro mensaje de cobro, el Centro de envío o un recado a su referencia | En contra (es tu idea) |
| **Sin dato** | Pasaron 7 días sin ninguna de las dos cosas | No cuenta |
| **Esperando** | Todavía no pasan 7 días | Todavía no cuenta |

Casos especiales:
- **Corregir no es insistir.**
  - Si le mandas otro mensaje de cobro antes de 60 minutos, el nuevo reemplaza al anterior y solo se
    cuenta el último.
  - Un recado antes de 60 minutos no cuenta como volver a escribirle.
- **Un cobro registrado no trae hora**, solo el día (`historialPagos`, D/M/AAAA). Cuenta como hecho al
  final de ese día.
- **Lo que no se mide** tampoco cierra el mensaje anterior:
  - Responder, Negociar y Mensaje a un número libre. No se guardan.
  - Un mensaje a un cliente que estaba «Sin deuda» o liquidado cuando lo mandaste. Se guarda pero no
    se mide.
- **El recado** sí se guarda, y cierra el mensaje anterior como «no funcionó». No se mide como
  mensaje: busca localizar al cliente, no cobrarle.

## 4. Qué ves: «Qué te cobra»

Una fila nueva en **Mensajes → Cómo se escriben**: «Qué te cobra · Cuántos mensajes te cuesta cada
pago». Abre un panel igual a los demás; no hay pantallas nuevas.

```
Qué te cobra
Últimas 6 semanas · desde el 10 oct
  Mensajes guardados                 312
  Funcionaron                         58
  No funcionaron                     171
  Sin dato                            61
  Esperando (menos de 7 días)         22
  Te cuestan                          3.9 mensajes por pago

Menos de 20 días de atraso
  Suave       2.8 mensajes por pago · 9 de 25
  Media       3.6 mensajes por pago · 20 de 72
  Alta        Faltan datos · lleva 11 de 20
  Todavía no hay diferencia clara entre Suave y Media.

20 días de atraso o más
  …
Sin dato de atraso
  …
```

- **«9 de 25»:** de los mensajes con resultado (funcionó o no funcionó), cuántos terminaron en pago.
- **«Faltan datos · lleva 11 de 20»** sale hasta que el renglón junte **20 mensajes con resultado**.
  Si ninguno pagó: «Ninguno pagó · 0 de 24».
- **La frase de abajo de cada grupo** compara solo los renglones que ya juntaron 20:
  - «Suave te cuesta menos mensajes que Media (diferencia clara).» solo si el que menos mensajes te
    cuesta le gana al otro con 95 % de confianza (prueba de dos proporciones, z ≥ 1.96). Así una racha
    de suerte no se toma como regla;
  - si no le gana: «Todavía no hay diferencia clara entre Suave y Media.»;
  - si solo uno juntó 20: «Todavía no alcanza para comparar: solo Media lleva 20 mensajes con
    resultado.»;
  - si ninguno: «Todavía no alcanza para comparar.»
- **En la presión solo entran los mensajes que escribió la IA**, aunque los hayas editado. Las
  plantillas, lo escrito a mano y el Centro de envío cuentan en el total de arriba, no en la presión.
- **Si muchos quedan sin dato** (más de 3 de cada 10 entre funcionó, no funcionó y sin dato), sale
  esta nota: «Muchos quedan sin dato: cuando revises en la PAX y no deba, márcalo «Sin deuda» en su
  ficha. Así cuenta como pagado.»
- **Los días de atraso** de cada mensaje salen de:
  - lo que capturaste en la hoja (lo de la PAX);
  - si no capturaste nada, el archivo del banco;
  - en un convenio, sus semanas de atraso × 7.
  El corte en 20 días es el mismo que ya usa el mensaje con Alta.
- No salen nombres de clientes, solo cuentas.

**Avisos.** Ninguno sale vacío (CLAUDE.md §8):
- Mientras lee: «Leyendo tus mensajes guardados…».
- Si todavía no hay nada: «Todavía no hay mensajes guardados. Se guardan desde esta versión, cada vez
  que abres WhatsApp con un mensaje de cobro.»
- Si el último guardado falló, el aviso sale arriba, en ámbar y con el motivo:
  - sin permiso: «Tus mensajes no se están guardando: Firebase no da permiso (Permission denied).
    Falta la regla «medicion» en el Firebase de este gestor (REGLAS-FIREBASE.txt).»;
  - sin sesión nativa: «Este teléfono no tiene la sesión nativa y no guarda tus mensajes. Ábrela desde
    Hoy con «Entrar con tu contraseña».»;
  - otro motivo: «Tus mensajes no se están guardando: <lo que dijo Firebase>.»
- Si no se pudo leer: «No se pudieron leer tus mensajes guardados: <motivo>.»
- El fallo al guardar sale también en Herramientas → Permisos, como el de «intentos compartidos»
  (v465).

## 5. Qué se guarda y dónde

**En Firebase, en un nodo nuevo, `medicion`.** Así no se pierde si cambias de teléfono, y dos teléfonos
con la misma cuenta suman juntos.

Cada mensaje de cobro de la hoja, cada recado y cada envío del Centro guarda un registro en
`medicion/envios/<AAAA-MM-DD>/<push>`, con el día del teléfono:

| Campo | Qué es |
|---|---|
| `ms` | Cuándo abriste WhatsApp con el mensaje |
| `k` | La clave del cliente (`clientes/<k>`) |
| `de` | `hoja` · `centro` · `recado` |
| `fuente` | En la hoja: `ia` · `plantilla` · `escrito`. En el Centro: la suya (`ia` · `plantilla`) |
| `editado` | Hoja con IA: si cambiaste el texto antes de mandarlo |
| `situacion` · `presion` · `extension` · `cifra` · `monto` · `objetivo` · `solucion` | Los chips de la hoja. En el Centro van los suyos: `etapa`, `tono`, `extension` y `plantilla` |
| `nota` · `oferta` · `lineas` | Sí o no: si llevaba «Detalles a saber», una oferta o líneas exactas. **Nunca el texto** |
| `dias` | Los días de atraso (ver §4). Si no hay dato, no va |
| `estado` | `ruta` · `activo` · `vencido` · `liquidado` cuando se mandó |
| `sinDeuda` | Si tenía «Sin deuda» vigente |

- **No se guarda el texto del mensaje** ni lo que escribiste en la nota o en la oferta.
- **El día va como `AAAA-MM-DD`, con ceros, a propósito.** Es una llave que se ordena, no una fecha que
  se compara con las de la app (por eso aquí no aplica CLAUDE.md §7). El panel lee solo los días que
  necesita (`orderByKey().startAt`) y no hace falta índice.
- **Tamaño:** unos 280 bytes por mensaje. Son unos 5 MB al año con 60 mensajes diarios. El panel lee 6
  semanas (alrededor de medio MB). No se borra nada.

**En el cliente se guarda `sinDeudaMarcas`:** a qué hora lo marcaste «Sin deuda» (en ms), las últimas 10
veces.
- Se escribe junto con `sinDeudaHasta`, en la misma escritura. Al quitar la marca se borra también la
  última hora.
- Hace falta porque `sinDeudaHasta` solo dice hasta cuándo dura la marca, y la semana siguiente se
  sobrescribe.

**La regla de Firebase** va en cada proyecto que vaya a medir (Firebase → Realtime Database → Reglas),
junto a las demás:

```
"medicion": {
  ".read": "auth != null",
  ".write": "auth != null"
}
```

Es el mismo paso que pidió la v465 para `intentosContacto`: pegar el bloque completo de
`REGLAS-FIREBASE.txt`, que con esta versión ya trae `medicion`. Si ya pegaste el de la v465, se vuelve a
pegar el bloque completo.

Si falta, el panel lo dice (§4). El mensaje sale igual aunque falle el guardado: guardar va aparte y
nunca lo detiene.

**Por qué no se usa `intentosContacto` (v465):** ese nodo guarda 30 días, no lleva los chips y cuenta
Responder y Negociar como escritos. La medición necesita los chips y 6 semanas.

## 6. Lo que no mide

- **La presión la escoges tú.** Si a los difíciles les pones Alta, Alta sale peor aunque no lo sea.
  Comparar atraso con atraso ayuda, pero no lo quita del todo: la cifra dice qué pasó, no por qué.
- **Si casi siempre usas la misma presión, las otras no llegan a 20 mensajes** y no hay comparación.
  Para saber cuál te cobra más hay que usar las tres.
- **No mide si conviene decir su día de pago.** Desde la v464 el mensaje lo dice siempre que aplica,
  así que no hay mensajes sin él para comparar. Habría que quitárselo a la mitad de tus clientes. Si
  quieres saberlo, va en una versión aparte: 3 semanas con la mitad sin su día de pago.
- **No ve lo que pasa fuera de la app:** lo que contestas directo en WhatsApp, las llamadas y las
  visitas. Ninguna de esas cosas cierra un mensaje.
- **Un cobro hecho el mismo día, pero antes del mensaje, cuenta a favor del mensaje:** el cobro no trae
  hora. Lo mismo si el cliente ya había pagado y la PAX todavía no lo mostraba cuando le escribiste.
- **No cuenta lo de antes de esta versión**, porque los chips no se guardaban.

## 7. Cómo se programa

El cálculo es Kotlin puro en el núcleo, con pruebas JUnit, como Contacto y HoyContacto (v455). Desde la
v419 la app ya no carga el JS (`SIN_WEBVIEW`), así que no lleva gemelo en JS. El servidor no cambia.
**Necesita APK.**

| Archivo | Cambio |
|---|---|
| `nucleo/…/Medicion.kt` (nuevo) | Funciones: `registro` (arma el registro), `pagosDe` (lee `sinDeudaMarcas` y `historialPagos`), `clasificar`, el resumen por atraso y presión, la prueba de dos proporciones, los textos y los campos del panel |
| `nucleo/test/…/MedicionTest.kt` (nuevo) | Los casos de §8 |
| `nucleo/…/SinDeuda.kt` · `SinDeudaTest.kt` | `marcasAlMarcar` (guarda las últimas 10) y `marcasAlQuitar` |
| `nativesheet/…/FichaConsultaVista.kt` | `alternarSinDeuda` escribe `sinDeudaMarcas` en la misma escritura. Para quitar la marca: `update` con `sinDeudaHasta` en null |
| `nucleo/…/MensajeHoja.kt` | `Estado.textoGenerado`: el último texto que mandó el servidor. Se borra al abrir la hoja para otro cliente y al cambiar de combinación |
| `mensaje/…/MensajeNativo.kt` | `pedirMensaje` guarda `textoGenerado`. `alEnviar`, después de abrir WhatsApp, guarda el registro (cobro de la ficha o recado) |
| `ajustes/…/CentroEnvioNativo.kt` | `alEnviado(k)` guarda el registro del Centro |
| `firebase/…/FirebaseNativeBridge.kt` | `leerDesdeDelServidor(ruta, desde, topeMs)`: `orderByKey().startAt(desde).get()` |
| `gala/…/GalaEstado.kt` | El último fallo al guardar, con motivo y hora, por gestor. Se borra con el siguiente guardado que sale bien |
| `ajustes/…/DiagnosticoNativo.kt` | «medición» en Permisos: cuántos se guardaron hoy o, si falló, el motivo y qué falta |
| `nucleo/…/AjustesContrato.kt` · `ajustes/…/AjustesNativos.kt` | La fila «Qué te cobra», su título y su panel. Lee en su propio hilo, enseña «Leyendo…» y se repinta al terminar |
| `gala/…/Gala.kt` | Interruptor `MEDIR` |
| `herramientas/fotos-paparazzi/…` | Fotos del panel: con datos, sin datos y con el aviso de la regla, en normal y en Modo Sol |
| `REGLAS-FIREBASE.txt` | El nodo `medicion` |
| `MAPA-DE-LA-APP.md` · `PLAN-MENSAJES.md` · `CAMBIOS-vNNN.md` | Lo de siempre |

**Interruptor `Gala.MEDIR`:** en false no se guarda nada (tampoco `sinDeudaMarcas`) y la fila no sale.
Queda la app de la v464 tal cual.

## 8. Cómo se comprueba

`MedicionTest`:
- Funcionó, no funcionó, sin dato y esperando. Cada uno con su borde: 7 días justos y un minuto
  después.
- Corregir antes de 60 minutos reemplaza el mensaje anterior.
- Un recado antes de 60 minutos no cierra el mensaje; después, sí.
- Un cobro con fecha cuenta al final de su día; uno de antes del mensaje no cuenta.
- Quitar «Sin deuda» deja todo como si no se hubiera marcado.
- Un mensaje con «Sin deuda» vigente o a un liquidado no se mide.
- Dos clientes no se mezclan.
- El Centro y las plantillas cuentan en el total, no en la presión. La IA editada sí cuenta en la
  presión.
- 19 días de atraso van en «menos de 20», 20 días van en «20 o más» y sin dato van en su grupo.
- Las cifras salen así:
  - 9 de 25 → «2.8 mensajes por pago»;
  - 19 con resultado → «Faltan datos · lleva 19 de 20»;
  - ninguno pagó → «Ninguno pagó · 0 de 24».
- Las cuatro frases de abajo de cada grupo: la diferencia clara (z ≥ 1.96) sale cuando la hay y no sale
  cuando no; con uno solo o ninguno con 20, «todavía no alcanza». Ningún texto sale vacío.

`SinDeudaTest`: se guardan las últimas 10 marcas, y quitar la marca borra la última.

Además: las fotos del panel revisadas, `compilar-local.py` completo y los validadores de siempre.

## 9. Lo que te toca

1. **Antes de instalar el APK**, pon la regla `medicion` en tu proyecto de Firebase. Si quieres que
   García y Romero también midan, ponla también en los suyos.
2. **Sigue marcando «Sin deuda»** cuando revises en la PAX y el cliente no deba.
3. **En 2 o 3 semanas**, revisa «Qué te cobra».
