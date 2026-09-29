# v417 · Hoy, Cartera, la ficha, los avisos y los cobros pasan a Kotlin

El salto grande de la migración (ver `MIGRACION.md`). Se decidió pasar
directo, sin una versión intermedia de solo espejos en campo. A cambio,
cada pieza lleva **dos seguros** que no piden nada al gestor:

- **Compuerta automática.** Kotlin toma una pantalla solo si su espejo ya
  confirmó en ESTE arranque que da idéntico a JS. Si no tiene datos o
  encuentra una diferencia, esa pantalla vuelve sola a lo que arma JS.
- **Interruptor por pieza** (tabla al final). Una línea regresa esa pieza
  a JS sin tocar las demás.

JS sigue corriendo debajo: arma lo mismo y el espejo compara. La primera
apertura de cada pantalla en cada arranque va por JS, porque es la que
alimenta al espejo.

## Qué cambia para el gestor

| Pieza | Antes | Ahora |
|---|---|---|
| **Hoy** | Se repintaba cuando JS recibía el cambio | Se repinta desde Kotlin en cuanto el SDK nativo ve el cambio (también sin señal, desde el caché en disco) |
| **Cartera** | La barra esperaba a JS para abrirla | La barra la abre y la repinta desde Kotlin |
| **Ficha** | Al tocar un cliente se esperaba a JS | Se abre al instante desde Kotlin; JS completa fotos y pendientes en la misma hoja |
| **Cobros y compromisos** | Los escribía el SDK Web | Los escribe Kotlin con el SDK nativo, solo si su cálculo coincide con el de JS. Sin señal quedan en cola en disco y llegan aunque se cierre la app |
| **Avisos 8:00 y 20:00** | Los programaba JS | Los programa Kotlin (AlarmManager) en cuanto tiene la cartera; sobreviven a un reinicio. Mientras no la tenga, los sigue programando JS |
| **Mensajes** | La revisión (guardrail y segunda vuelta) corría en el teléfono | Ficha, negociación directa, respuesta legal y Centro de envío usan el texto que ya revisó el servidor. Si el servidor no contesta, el teléfono revisa como antes |

Todo se ve en **Ajustes → Permisos**: «Espejos de la migración: X de Y
idénticos a JS», y un bloque por pieza (Hoy directo, Cartera directo, Ficha
directa, Avisos del día) con cuántas veces lo hizo Kotlin, cuántas JS y
por qué.

## Cómo se construyó

1. **La base común de espejos** (`Espejos.kt`, `EspejosDesdeJs.kt`, la
   cartera cruda en `FirebaseNativeBridge`, `window._espejoNativo` y el
   reporte en Permisos): cada espejo nuevo es solo su cálculo.
2. **Cinco piezas en paralelo**, cada una portada de la función JS real y
   comprobada contra ella:

| Pieza | Kotlin | Comprobación |
|---|---|---|
| Cartera | `CarteraContrato.kt`, `EspejoCartera.kt`, `CarteraDirecto.kt` | `espejo-cartera-contrato.mjs`: 175 comprobaciones en 4 zonas horarias (1,500 carteras al azar por zona, más compuerta y barra) · JUnit 13 |
| Ficha | `FichaContrato.kt`, `FichaTurnos.kt`, `EspejoFicha.kt`, `FichaDirecta.kt` | `espejo-ficha.mjs`: 146 comprobaciones en 5 zonas (3,000 clientes por zona, turnos de completar en sitio) · JUnit 9 + 7 |
| Escrituras | `Escrituras.kt`, `EscrituraNativa.kt` | `espejo-escrituras.mjs`: 62 comprobaciones (5,000 casos por zona en 11 escenarios; sonda contra el SDK Web real) · JUnit 68 |
| Avisos | `AvisosContrato.kt`, `AvisosNativos.kt`, `AvisosPlugin.kt`, `AvisoAlarma.kt`, `AvisosReinicio.kt` | `espejo-avisos.mjs`: 93 comprobaciones en 3 zonas (Monterrey, UTC, Matamoros) · JUnit 8 |
| Servidor | `armar-prompt.mjs` modo `final` · el teléfono lo usa | `armar-final.mjs`: 301 · `final-en-el-telefono.mjs`: 354 |

3. **Hoy** ya tenía su port (`HoyContrato.kt`, v412) y su compuerta (v413);
   aquí solo se agregó el repintado desde lo nativo (`HoyDirecto`).

## Detalles que conviene saber

- **Sin cartera nativa, nada se rompe.** Si la conexión nativa a Firebase
  no llega a leer la cartera, las compuertas quedan cerradas y todo sigue
  por JS como en la v416; los avisos, igual. Revisar «Clientes leídos» en
  Permisos.
- **Parpadeo tras un cobro.** El SDK Web no ve la escritura nativa hasta
  el eco del servidor: si en ese hueco llega otro cambio, la vista de JS
  puede perder el cobro unos instantes. Las pantallas nativas lo ven al
  momento.
- **Aviso doble posible**, nunca mudo: si Kotlin tenía alarmas de un
  arranque anterior y en este no llega la cartera, pueden sonar junto con
  las de JS. Permisos lo avisa.
- **Negociación y número libre desde la hoja Mensaje** siguen revisándose
  en el teléfono: la hoja fuerza el panel v1. Pasarlos al servidor cambia
  la plantilla de negociación; queda para el paso 5 de `MIGRACION.md`.
- **El teléfono guardado como número** ya se ve en la ficha (antes llegaba
  vacío a la hoja nativa).

## Fallos de JS encontrados, sin corregir (anotados en el código)

- El aviso de las 8:00 dice «Mañana: N cobros» aunque, si se programó
  después de las 8, suena al día siguiente contando los de ese día.
- Un `historialPagos` con un hueco (un pago borrado a la mitad) hace fallar
  `renderHoy` en `getHist` y ese día no se programan los avisos.
- Un cobro rápido a un cliente de ruta sin `cuotaSemanal` no se guarda
  («Error al guardar»).
- Una nota con un monto distinto de la cuota deja la nota terminada en
  « · ».

## Cómo se comprobó el conjunto

- `compilar-local.py` sobre lo integrado: los pasos de `build-apk.yml` en
  verde, con todas las pruebas JUnit.
- Batería completa de `herramientas/`: solo los tres fallos conocidos
  (`matriz-prompts`, `variedad-real`, `frases-dictadas` 9).
  `final-en-el-telefono.mjs` compara «interruptor apagado» contra la
  última versión sin él; con cinco ramas fusionadas esa versión ya no es
  la correcta, así que se corrió contra lo integrado menos el cambio del
  teléfono: 354 de 354.
- ESLint `no-undef` contra la v416: ningún nombre sin definir nuevo.
- Chromium: el módulo carga hasta el login y, sin plugin nativo, los
  avisos se siguen programando por JS.
- **Sin verificar (solo en el teléfono):** todo lo nativo en uso real.

## Interruptores nuevos

| Constante | Archivo | Qué regresa a JS |
|---|---|---|
| `HoyDirecto.REPINTAR_NATIVO` | `hoy/…/HoyDirecto.kt` | El repintado de Hoy |
| `CarteraDirecto.CARTERA_DIRECTO` · `REPINTAR_NATIVO` | `cartera/…/CarteraDirecto.kt` | Abrir y repintar Cartera |
| `FichaDirecta.FICHA_DIRECTA` | `nativesheet/…/FichaDirecta.kt` | Abrir la ficha |
| `Escrituras.ESCRIBIR_NATIVO` + `ESCRIBIR_NATIVO` (JS) | `nucleo/…/Escrituras.kt`, `index.html` | Cobros y compromisos |
| `AvisosNativos.ACTIVO` | `avisos/…/AvisosNativos.kt` | Los avisos del día |
| `MENSAJE_FINAL_SERVIDOR` | `www/ia-mensajes.js` | La revisión de mensajes |
| `EspejoCartera.ACTIVO`, `EspejoFicha.ACTIVO`, `Escrituras.ACTIVO`, `AvisosContrato.ACTIVO` | — | Apagan cada espejo (y con él su compuerta) |

## Otros cambios

- `.github/workflows/build-apk.yml`: paso «Declarar el receptor de los
  avisos en el manifest» y paso «Validar el modo final del servidor».
- `ShellNav.abrirSinEsperar` pasa a un registro por pestaña (Hoy y Cartera).
- `BUILD_IA` y `CACHE` → v417.
