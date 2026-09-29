# v418 · La ficha, los pendientes, la navegación de Hoy y Cartera y el cobro rápido pasan a Kotlin; el servidor arma la entrada de los mensajes

Segunda tanda grande de la migración (ver `MIGRACION.md`). Mismos dos
seguros que en la v417, sin fase de campo:

- **Compuerta automática.** Kotlin toma cada pieza solo si su espejo ya
  confirmó en ESTE arranque que da idéntico a JS; ante una diferencia o sin
  datos, vuelve sola a JS.
- **Interruptor por pieza** (tabla al final).

## Qué cambia para el gestor

| Pieza | Antes (v417) | Ahora |
|---|---|---|
| **Ficha: fotos y pendientes** | Kotlin abría la ficha y JS la completaba | Los pone Kotlin; JS arma lo mismo por detrás y solo se compara |
| **Botones de la ficha** | Todos iban a JS | Llamar, compartir, ver mapa, No contactable, reactivar, eliminar y registrar cobro los resuelve Kotlin. WhatsApp, editar y compromiso siguen en JS |
| **Menú del cliente en Cartera** | Se armaba dentro del WebView, **debajo** de la pantalla de Cartera | Menú nativo, mismas opciones y textos |
| **Campana, panel del día, pendientes del cliente** | Los armaba `compromisos.js` | Los pinta y repinta Kotlin; sus botones (guardar, cerrar, reabrir, borrar) también |
| **Avisos de cada compromiso** | LocalNotifications desde JS | AlarmManager desde Kotlin, misma hora y texto; un solo dueño a la vez |
| **Hoy: búsqueda (y día/semana)** | Cada letra esperaba a JS | La repinta Kotlin al teclear |
| **Cartera: filtros y búsqueda** | Un filtro cerraba la compuerta | Kotlin repinta al tocar filtro o búsqueda; la pantalla arranca con los filtros que tiene JS |
| **«Ver los vencidos» desde Hoy** | Abría Cartera **sin filtro** | Abre Cartera filtrada en vencidos |
| **Cobro rápido** | Lo escribía JS (o Kotlin si coincidía) | Lo decide y escribe Kotlin; el aviso «¡$X cobrado a …!» ahora se ve |
| **Mensajes** | El teléfono calculaba la entrada (etapa, días, montos, memoria…) | El teléfono manda los datos crudos y el servidor arma la entrada. Negociación y número libre de la hoja Mensaje también pasan al servidor, **con la misma plantilla v1** |
| **Memoria de los mensajes** | Solo `localStorage` | Almacén nativo (SharedPreferences) que Kotlin también puede leer; `localStorage` queda de respaldo |

Todo se ve en **Ajustes → Permisos**: «Otros nodos leídos», «Ficha sin JS»,
«Pendientes y campana», y los bloques de Hoy directo y Cartera directo con
la navegación, los filtros y el cobro nativo.

## Cómo se construyó

1. **La base** (`FirebaseNativeBridge`): el lado nativo lee además
   `compromisos`, `plantillasMensajes`, `zonas` y `fotosMini`
   (`nodo()`, `alCambiarNodo()`), pide rutas sueltas (`leerUnaVez`) y
   escribe también `set` y `remove`.
2. **Cuatro piezas en paralelo**, cada una comprobada contra el JS real:

| Pieza | Kotlin / servidor | Comprobación |
|---|---|---|
| Ficha y acciones | `FichaCompleta.kt`, `AccionesFicha.kt` (+ `FichaContrato`) | `espejo-ficha-acciones.mjs`: 88 (5 zonas, 4 500 fichas, 6 000 toques, 3 000 menús) · JUnit `FichaAccionesTest` 12 |
| Pendientes y campana | `PendientesContrato.kt`, `EspejoPendientes.kt`, `PendientesDirectos.kt`, `AvisosCompromisos.kt` | `espejo-pendientes.mjs`: 102 (3 zonas × 1 500 escenarios; caza 13 mutaciones plantadas) · JUnit 9 |
| Hoy y Cartera | `HoyNavegacion.kt`, `SeguimientoDeEstado.kt`, `CarteraNavegacion.kt`, `CobroRapido.kt`, `CobroNativo.kt` (+ `HoyContrato`, `CarteraContrato`) | `espejo-hoy.mjs`: 220 (4 zonas) · `espejo-cartera-contrato.mjs`: 231 · `espejo-cobro-rapido.mjs`: 14 · JUnit 14 + 10 + 16 |
| Mensaje | `www/ia-entrada.js` (módulo puro), `www/ia-memoria.js`, `MemoriaIA.kt`, `armar-prompt` modo `crudo` | `entrada-cruda.mjs`: 0 diferencias en 2 821 entradas (corre en el CI) · `neg-libre-servidor.mjs`: 300 prompts idénticos · `memoria-nativa.mjs`: 30 |

## Detalles que conviene saber

- **Orden de despliegue de los mensajes.** El APK nuevo contra un Netlify
  sin desplegar recibe 400 al modo crudo y cae al respaldo del teléfono:
  el mensaje sale igual, pero el diagnóstico dice «teléfono». Netlify se
  despliega solo al llegar a `main`.
- **Dos copias vigiladas nuevas:** `calidadPago` (index.html) y
  `acuerdoIncumplidoIA` (compromisos.js) tienen copia en `ia-entrada.js`;
  `SITIO_FUNCIONES` tiene copia en `PendientesDirectos.kt`. Sus
  herramientas lo detectan (ver MAPA §8).
- **El botón «Pendientes» de la ficha** todavía pasa por JS para abrir su
  pantalla (`PendientesDirectos.abrirCliente` ya existe; falta llamarlo).
- **Fotos:** mientras JS siga de espejo, la primera vez cada foto se pide
  dos veces (JS y Kotlin).
- **Cobro nativo:** usa la cartera nativa; una escritura del Web SDK de
  cientos de milisegundos antes podría no estar todavía. Mismo hueco que
  la v417.
- **Avisos de compromisos:** en el traspaso JS↔Kotlin hay huecos de
  milisegundos (una alarma doble fugaz o, muy improbable, una que no suena).

## Fallos de JS encontrados, sin corregir (anotados en el código)

- **Búsqueda de Cartera:** un cliente sin `numCliente` cuyo nombre no
  coincide hace lanzar a JS y la búsqueda no funciona.
- **Filtro «Convenio»** compara `tipo === 'convenio'`: los convenios con
  tipo vacío no salen.
- **Hoy no cambia de día a medianoche** si la app quedó abierta.
- **Memoria de variedad:** solo cambia «señor/señorita» por NOMBRE, no
  «señora»: el nombre de las clientas puede aparecer en prompts de otros.
- El número libre manda días de atraso en «Saber qué pasó» y la ficha no.
- No contactable/reactivar con un nombre guardado como número guardan pero
  dicen «No se pudo»; compartir escribe «undefined» cuando falta un dato.
- Un compromiso con fecha que no es texto deja la campana vieja y no abre
  los pendientes del cliente; un monto no numérico deja el aviso «pagar
  hoy · .».
- Cobro a un cliente sin nombre de texto: se guarda y dice «Error al
  guardar».

## Cómo se comprobó el conjunto

- `compilar-local.py` sobre lo integrado: los pasos de `build-apk.yml` en
  verde, con todas las JUnit.
- Batería de `herramientas/`: solo los fallos conocidos (`matriz-prompts`,
  `variedad-real` 3, `frases-dictadas` 9) y `final-en-el-telefono` (compara
  contra un commit anterior a la v417; la comparación justa da 354/354).
- **Sin verificar (solo en el teléfono):** todo lo nativo en uso real.

## Interruptores nuevos

| Constante | Archivo | Qué regresa a JS |
|---|---|---|
| `FichaCompleta.FOTOS_Y_PENDIENTES_DIRECTOS` | `nativesheet/` | Fotos y pendientes de la ficha |
| `AccionesFicha.ACCIONES_NATIVAS` | `nativesheet/` | Botones de la ficha y menú del cliente |
| `PendientesDirectos.DIRECTO` · `ACCIONES_NATIVAS` | `campana/` | Campana/paneles · sus botones |
| `EspejoPendientes.ACTIVO` | `campana/` | El espejo (y su compuerta) |
| `AvisosCompromisos.ACTIVO` | `avisos/` | Avisos por compromiso |
| `HoyNavegacion.NAVEGAR_DIRECTO` | `hoy/` | Búsqueda y días de Hoy |
| `CarteraNavegacion.FILTROS_DIRECTOS` | `cartera/` | Filtros de Cartera y «ver vencidos» filtrado |
| `CobroNativo.COBRO_NATIVO` | `hoy/` | Cobro rápido |
| `MENSAJE_CRUDO_SERVIDOR` · `MEMORIA_NATIVA` | `www/ia-mensajes.js` | Entrada armada en el servidor · memoria nativa |

## Otros cambios

- `.github/workflows/build-apk.yml`: paso de `entrada-cruda.mjs`.
- `netlify.toml`: `www/ia-entrada.js` en `included_files`.
- `native-plugins/memoria/`: plugin nuevo `MemoriaIAPlugin`.
- `BUILD_IA` y `CACHE` → v418.
