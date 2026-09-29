# v413 · La barra abre Hoy sin esperar a JS

Incluye la v411 y la v412. Si ninguna llegó a instalarse, esta las trae.

## Qué cambia para el gestor

Al tocar **Hoy** en la barra de abajo, la pantalla aparece en el mismo toque. Ya
no espera a que JS despierte, arme el contrato y le pida a Kotlin que la abra.

Ese viaje era la raíz de las ventanas muertas: si pasaba de 1,2 s, el reloj de
cierre vencía sin que hubiera llegado nadie. Para Hoy, ya no hay viaje que
esperar.

## Cómo funciona

1. El toque en la barra avisa a JS, como siempre, y arma el cierre diferido.
2. **Después**, `ShellNav` le ofrece el toque a quien sepa abrir esa pestaña
   solo. Para Hoy, `HoyDirecto` arma el contrato con `HoyContrato` y lanza la
   pantalla ahí mismo.
3. Hoy llega en unos cientos de milisegundos, y la pantalla de la que se salía
   se cierra por la salida 1, sin reloj.
4. Cuando JS termina su parte, encuentra Hoy viva y la repinta con su propio
   contrato, que el espejo ya comprobó que es idéntico.

`ShellNav` no sabe nada de Hoy: expone `abrirSinEsperar` y `HoySheetPlugin` lo
registra al cargar. Si mañana Cartera aprende a armarse sola, se registra igual.

## La compuerta

Hoy solo se abre directo si, **en este arranque de la app**:

- el espejo ya confirmó al menos una comparación idéntica,
- no encontró ninguna diferencia confirmada,
- la última vista de Hoy que mandó JS era la de hoy sin búsqueda, y
- la última comparación no está pendiente de confirmar.

Por eso la **primera** apertura de cada arranque va siempre por JS: es la que
alimenta al espejo. De la segunda en adelante, directo. Una sola diferencia
confirmada cierra la compuerta hasta reiniciar la app.

Esto cubre sin intervención el caso sin señal: si JS registra un cobro sin
conexión, el SDK nativo no lo ve hasta sincronizar, el espejo lo marca como
diferencia y la compuerta se cierra sola.

## Cómo se lee (Ajustes → Permisos)

```
Hoy nativo: ✓ idéntico a JS en 41 de 41 repintados (último 14:32)
Hoy directo: 12 aperturas desde Kotlin · 1 por JS · armado 21 ms
  Compuerta abierta: la próxima vez la barra abre Hoy sin esperar a JS
  Última vez por JS: el espejo aún no confirma ninguna comparación en esta sesión
```

Y en la traza de Kotlin, cada toque en Hoy debería medir poco:

```
ShellNav.viaje — hoy: llegó HoySheet en 280 ms
hoy.directo — abierta desde Kotlin · armado 21 ms
```

## Interruptores

- `HoyDirecto.ABRIR_DIRECTO = false` → Hoy vuelve a abrirse solo por JS,
  exactamente como en la v412. El espejo sigue comparando.
- `EspejoHoy.ACTIVO = false` → no se compara nada y la compuerta queda
  cerrada, así que también apaga el atajo.

## Lo que no cambia

- Cartera, Mensajes y Ajustes siguen abriéndose por JS.
- Todo lo que Hoy **escribe** (cobrar, ver ficha, nuevo cliente) sigue yendo
  por JS.
- La lista de ruta del banco la sigue armando JS. Al abrir directo se usa la
  última que JS mandó, y su repintado la pone al día.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `hoy/.../HoyDirecto.kt` | **nuevo** · abre Hoy desde Kotlin detrás de la compuerta |
| `hoy/.../EspejoHoy.kt` | `compuertaCerrada()` y su estado |
| `hoy/.../HoySheetPlugin.kt` | registra el atajo · guarda la última lista de ruta · traza más clara |
| `shell/.../ShellNav.kt` | `abrirSinEsperar`, llamado **después** de avisar a JS y armar el cierre |
| `firebase/.../FirebaseNativeBridge.kt` | el diagnóstico trae `hoyDirecto` |
| `www/index.html` | `_ajFbHoyDirectoTexto` |
| `herramientas/espejo-hoy.mjs` | 21 → 30 comprobaciones (compuerta en 8 pasos de un día, conexiones) |
| `herramientas/espejo-cierre-diferido.mjs` | 50 → 55 (la barra con atajo, con Hoy viva y sin ella) |

**Lo que nada de esto alcanza:** que el Kotlin compile. Si el CI falla, el
mensaje dirá en cuál archivo.
