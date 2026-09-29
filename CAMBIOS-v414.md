# v414 · La ficha del cliente: fechas correctas, fotos en memoria

Incluye la v411, la v412 y la v413. **No toca Kotlin**: todo el cambio es JS,
así que no agrega ningún riesgo de compilación a las anteriores.

## Por qué la ficha

La app se usa sobre todo para **ver** la información de los clientes, y eso es
la ficha: se abre decenas de veces por jornada, desde Hoy y desde Cartera.
Revisándola aparecieron dos cosas.

## 1 · Las fechas salían un día antes

`new Date('2026-07-20')` no es el 20 de julio: JS lo lee como la medianoche en
UTC, que en Monterrey son las 6 de la tarde **del 19**. Con eso la ficha
enseñaba:

| Dato | Guardado | Salía | Ahora |
|---|---|---|---|
| Fecha de inicio | `2026-07-20` | 19 jul 2026 | **20 jul 2026** |
| Próximo pago (9 pagos, inicio lunes) | — | **dom** 27 sep | **lun** 28 sep |
| Inicio el 1 de enero | `2027-01-01` | 31 dic **2026** | 1 ene 2027 |
| Compromiso pendiente | `2026-09-28` | 27 sep | 28 sep |

El próximo pago salía en **otro día de la semana** que el día de pago del
cliente. Nadie lo notó en meses porque en UTC (donde corren las pruebas) sale
bien: el error solo existe con la hora de México.

**Corrección.** `_fechaDeCalendario()`: una fecha escrita solo como AAAA-MM-DD
es un día del calendario y se arma con la hora local. Un instante completo, con
hora, sigue por `new Date` como antes. El próximo pago se calcula sumando
**días** de calendario, no milisegundos, para que un cambio de horario de verano
no lo mueva de día.

**Lo que NO se tocó:** `pagoIdx()`. Cuenta semanas de atraso con la misma
lectura en UTC, y cambiarla movería el momento en que un cliente pasa a
vencido; además, los dos espejos nativos la reproducen tal cual. Es una
decisión aparte.

## 2 · Los compromisos se ordenaban por el texto

Se ordenaban ya formateados: «10 oct» quedaba antes que «28 sep» porque
"1" < "2". Ahora se ordenan por fecha y, en el mismo día, por hora; lo que no
tenga fecha legible va al final.

## 3 · Las fotos se descargaban en cada apertura

`openModal` **espera las fotos** antes de abrir la hoja, hasta 2,5 s, y cada
apertura iba a la red aunque fuera el mismo cliente de hace un minuto. Ahora se
guardan las fotos de los últimos 40 clientes durante media hora: la segunda
apertura no espera nada.

- Se olvidan al guardar o borrar las fotos de ese cliente.
- Un «la red no contestó» **no** se guarda: la siguiente apertura vuelve a
  intentar.
- Si otro teléfono cambia una foto, esta ficha la verá al pasar la media hora.

## 4 · El reloj de la ficha

Cada apertura deja una línea en la Traza JS del diagnóstico:

```
ficha/viaje — -Nx7abc · fotos: memoria · abrió en 180 ms
ficha/viaje — -Nq2def · fotos: red · abrió en 1450 ms
ficha/viaje — -Nm9ghi · fotos: se agotó · abrió en 2610 ms
```

Con eso se sabe cuánto de la espera es por fotos y cuánto por el resto del
viaje. Si las aperturas sin fotos siguen siendo lentas, el siguiente paso es
armar la ficha del lado nativo, con el mismo método que Hoy.

## Cómo se comprobó

`herramientas/ficha-fechas.mjs` ejecuta las funciones **reales** de
`index.html` en cuatro zonas horarias, cada una en su propio proceso:
Monterrey, UTC, Los Ángeles (con horario de verano) y Tokio (al otro lado de
UTC). Son 20 comprobaciones por zona, 80 en total, todas en verde.

Contra el `index.html` de la v409 falla 24, y en Monterrey reproduce
exactamente lo que se veía: «19 jul 2026», «dom 27 sep», «31 dic 2026».

Batería completa, `node --check` de todo el JS y las 62 herramientas: mismos
resultados que antes.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/index.html` | `_fechaDeCalendario` (nueva) · `_fichaFecha` · `_fichaProximoPago` · `_fichaPendientes` · `_fotoFicha` (nueva) · `_fotoSet`/`_fotoDel` olvidan la memoria · `openModal` usa la memoria y anota `ficha/viaje` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v414 |
| `herramientas/ficha-fechas.mjs` | **nueva** · 80 comprobaciones |
