# v412 · Espejo del contrato de Hoy

Incluye todo lo de la v411 (la v410 repuesta, despertar el WebView, reloj del
viaje). Si la v411 no llegó a instalarse, esta la trae.

## Para qué

Las ventanas muertas nacen del viaje Kotlin → JS → Kotlin que hace cada toque
en la barra. La salida de fondo es que Hoy se arme **sin JS**: el menú la abre
directo y el viaje deja de existir.

Esta entrega **no cambia nada de lo que se ve**. Hoy se sigue pintando con lo
que manda JS. Lo nuevo es que Kotlin arma el mismo contrato por su cuenta y lo
compara, cada vez que Hoy se repinta. Cuando la comparación diga «idéntico»
durante días de campo, la entrega siguiente puede poner el interruptor que abre
Hoy desde Kotlin, con el camino de JS completo debajo.

Es el tercer espejo de la migración: el primero comparó los datos (huellas), el
segundo los cálculos (resumen de estados y saldos), éste la pantalla entera.

## Qué se compara

Todo lo que Hoy pinta del día de hoy: la cabecera (cobrados, por visitar,
vencidos, recaudado, porcentaje), las cuatro secciones, cada zona con su total y
su resumen, y cada renglón con apellido, iniciales, monto, meta, domicilio y
teléfono.

**Fuera, a propósito:** otro día del calendario, una búsqueda activa, la franja
de 14 días (oculta desde la v179) y la lista de ruta del banco. JS avisa con
`espejoComparable` y esos repintados se cuentan como «sin comparar».

## Cómo se lee (Ajustes → Permisos, debajo de «Cálculos»)

```
Hoy nativo: ✓ idéntico a JS en 41 de 41 repintados (último 14:32)
  2 diferencias pasajeras (se igualaron a los 3 s: …)
  3 sin comparar (otro día del calendario o búsqueda activa)
  Kotlin arma Hoy en 18 ms
```

Una diferencia se confirma a los 3 s antes de contarla: tras un cobro, el SDK
de JS ve el cambio al instante y el nativo cientos de milisegundos después. Las
que se igualan solas salen como «pasajeras» y no cuentan. Si una persiste:

```
Hoy nativo: ⚠️ difiere en 1 de 41 repintados
  última (14:32): secciones[0].zonas[2].clientes[4]{-Nx7…}.apellido: JS «YANEZ» · nativo «YAÑEZ»
```

La ruta dice la sección, la zona, el renglón, el id del cliente y el campo. Con
eso basta para abrir su ficha. **Con cualquier diferencia persistente, Hoy no se
abre desde Kotlin.**

## Piezas

| Archivo | Qué es |
|---|---|
| `nucleo/.../HoyContrato.kt` | **nuevo** · port de `_hoyContratoNativo` y sus funciones. Kotlin puro |
| `nucleo/.../EspejoArbol.kt` | **nuevo** · compara dos árboles y nombra la primera diferencia |
| `nucleo/test/.../HoyContratoTest.kt` | **nuevo** · 7 pruebas JUnit; el esperado sale del JS real |
| `hoy/.../EspejoHoy.kt` | **nuevo** · la comparación en el teléfono, en su propio hilo |
| `hoy/.../HoySheetPlugin.kt` | `mostrarHoy` y `actualizarHoy` le pasan el contrato a EspejoHoy |
| `firebase/.../FirebaseNativeBridge.kt` | guarda la cartera nativa en la forma de Hoy; el diagnóstico trae `espejoHoy` |
| `www/index.html` | `espejoComparable` en el contrato · `_ajFbEspejoHoyTexto` en el diagnóstico |
| `herramientas/espejo-hoy.mjs` | **nueva** · 21 comprobaciones |

Interruptor: `EspejoHoy.ACTIVO`. En `false` no se compara nada.

## Decisiones que vale la pena saber

**El orden de zonas no usa `java.text.Collator`.** En el teléfono Android lo
implementa con ICU, pero las pruebas JUnit corren en la JVM del CI, que trae
otro: la prueba verificaría un orden que el teléfono no usa. `HoyContrato` trae
una tabla de colación **derivada de la ICU real**; el modelo coincide con
`localeCompare('es')` en 200,000 pares al azar en cada corrida del espejo.

**El .5 se redondea hacia arriba**, con `Math.round` de Java. `kotlin.math.round`
lo manda al par (12.5 → 12) y JS a 13. Hay una prueba fija para eso.

**Los campos de texto van crudos.** Un teléfono guardado como número sale como
número en JS; convertirlo a texto en Kotlin acusaría una diferencia que la
pantalla no tiene.

## Cómo se comprobó

- `espejo-hoy.mjs` ejecuta el `_hoyContratoNativo()` **real** de `index.html` con
  el reloj fijo y lo compara contra la transcripción de `HoyContrato.kt` en 5,000
  carteras al azar (1,788 vacías, 1,626 con «ver más», 20,016 zonas): idénticas.
  Pasa igual en hora UTC y en hora de Monterrey.
- Prueba de mutación: se le plantaron doce errores típicos de un port (redondeo
  al par, 6 vencidos en vez de 5, «Sin zona» al principio, orden por código,
  número que reinicia por zona, fecha con ceros, coma de miles de España,
  segunda palabra como apellido, espacios solo ASCII, recaudado con los de ruta,
  ñ sin letra propia, cobrado con la cuota). **Los doce salen en rojo.**
- `HoyContratoTest` se generó desde la salida del JS real sobre una cartera con
  una trampa por cliente, y se comprobó que el esperado no cambia con la zona
  horaria del CI.
- Batería completa y las 60 herramientas: mismos resultados que la v411.

**Lo que nada de esto alcanza:** que el Kotlin compile. Son cuatro archivos
nuevos; si el CI falla, el mensaje dirá cuál.

## Huecos conocidos (no son de este port)

Salen de `Cartera.kt` y el espejo del teléfono los va a señalar si existen en la
cartera real: un convenio **sin** `numeroPagos` (JS lo da por activo, Kotlin por
liquidado), una `fechaInicio` sin ceros (`2026-3-5`, que JS lee en hora local),
números guardados como texto y un `liquidadoManual` que no sea booleano.
