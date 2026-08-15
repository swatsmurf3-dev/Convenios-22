# Ficha del cliente — tres pestañas

Agosto 2026. La hoja mostraba nueve datos de los veinte que el cliente ya
tiene guardados. Estos son los archivos que cambian y qué falta hacer del
lado de JS.

## Qué no se veía antes

Número de cliente, zona actual, tipo (convenio/ruta), deuda total, enganche,
total abonado, plazo, fecha de inicio, próximo pago, semanas de atraso, notas
y pendientes. Doce campos.

## Archivos

| Archivo | Estado |
|---|---|
| `res/layout/sheet_cliente.xml` | reescrito — tres pestañas, acciones fijas |
| `res/layout/sheet_historial_fila.xml` | reescrito — monto grande, fecha a la derecha, nota debajo |
| `res/layout/sheet_pendiente_fila.xml` | nuevo |
| `res/values/styles_ficha.xml` | nuevo — `FichaEtiqueta`, `FichaValor`, `FichaCifra`, `FichaTab` |
| `res/drawable/ns_divisor.xml` | nuevo — línea de 1dp para `android:divider` |
| `res/drawable/ns_bg_tab_activa.xml` | nuevo — subrayado de 2dp de la pestaña activa |
| `res/drawable/ns_bg_pendiente.xml` | nuevo — filo naranja de 2dp |
| `java/.../ClienteSheet.kt` | reescrito |
| `java/.../NativeSheetPlugin.kt` | `mostrarCliente()` pasa 13 campos más |

Sin cambios: `ns_bg_sheet`, `ns_bg_info`, `ns_bg_badge_*`, `ns_bg_btn_*`,
`ns_progreso`, `ns_bg_tirador`, `dialogo_registrar_cobro`.

## Reparto

**Resumen** — saldo y cuota como cifras grandes; luego # de cliente,
teléfono, zona, tipo, domicilio y zona original como filas etiqueta/valor;
"Cómo llegar"; foto del domicilio a 180dp; notas; pendientes; No contactable.

**Convenio** (se llama **Ruta** en clientes de ruta) — deuda total y total
abonado como cifras; plazo con barra; enganche, saldo, cuota, día de pago,
fecha de inicio, próximo pago y atraso en rojo.

**Historial** — los últimos 10 pagos y "Ver los N pagos".

**Acciones** — fijas abajo en dos filas de tres: Registrar cobro · Llamar ·
WhatsApp / Pendientes · Compartir · Editar. Más "Cerrar" discreto.

## Lo que falta: la llamada desde JS

Los campos nuevos son opcionales — sin ellos la hoja no truena, solo no
pinta esas filas. Para que aparezcan, agregar al objeto que ya se le pasa a
`NativeSheet.mostrarCliente({ ... })`:

```js
numCliente:    String(c.numCliente || ''),
zona:          c.zona || '',
tipo:          c.tipo || 'convenio',        // "convenio" | "ruta"
deudaTotal:    fmtMoneda(c.deudaTotal),     // "$8,400"
inicial:       fmtMoneda(c.inicial),        // "$1,200"
totalAbonado:  fmtMoneda(totalAbonado),     // "$3,850"
saldo:         fmtMoneda(saldo),            // "$4,550" — cifra sola, sin "Saldo pendiente:"
fechaInicio:   fmtFecha(c.fecha),           // "4 may 2026"
proximoPago:   fmtFecha(proximoPago),       // "lun 17 ago"
semanasAtraso: semanasAtraso,               // Number. 0 = al día
montoAtraso:   fmtMoneda(semanasAtraso * cuota),
notas:         c.notas || '',
pendientesJson: JSON.stringify(
  pendientes.map(p => ({
    fecha: fmtFecha(p.fecha),
    monto: p.monto ? fmtMoneda(p.monto) : '',   // vacío = es nota, no compromiso
    texto: p.texto || p.nota || ''
  }))
),
```

Las cifras y fechas viajan ya formateadas, igual que `cuota` y `saldoTexto`
desde el primer día: el formato lo resuelve el mismo código JS que ya lo hace
en el resto de la app. `semanasAtraso` es la única excepción numérica, porque
de ella depende una decisión de presentación.

`saldoTexto` sigue funcionando: si no llega `saldo`, la hoja le recorta lo
que va después de los dos puntos.

## Detalles de implementación

**Badge fusionado.** Con `semanasAtraso > 0` el badge dice
`"Vencido · 3 semanas"` y toma siempre la paleta de vencido — tres semanas sin
pagar es vencido, diga lo que diga el estado calculado. Se evitan así dos
señales rojas pegadas.

**Alto variable.** El `NestedScrollView` va con `layout_height="wrap_content"`
**y** `layout_weight="1"`: la hoja crece hasta el alto de la pestaña activa, y
cuando el contenido pasa la pantalla es ese hijo el que se encoge, no el
encabezado ni la barra de acciones. Con `0dp` mediría cero; con
`wrap_content` sin peso empujaría los botones fuera de la pantalla.

**Filas opcionales.** `ponerFila()` esconde la fila completa cuando el valor
viene en blanco — sin guiones ni renglones vacíos.

**Clientes de ruta.** La pestaña se llama "Ruta"; se ocultan enganche, saldo
y plazo; "Fecha de inicio" pasa a "En ruta desde"; la primera cifra es la
cuota en vez de la deuda total.

**Mockup de referencia:** `Ficha Cliente v2.dc.html` en el proyecto de diseño.
