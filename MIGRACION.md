# Migración a Kotlin · plan y estado

> Objetivo: que el APK deje de depender del WebView. Kotlin pinta **y**
> decide; los mensajes se arman en el servidor. Se actualiza en cada
> versión que mueva un paso.

## Decisiones tomadas (29-sep-2026)

- **Nadie usa la versión web.** Lo que solo existe para el navegador se
  puede retirar cuando la pantalla nativa que lo reemplaza ya no lo
  necesite como almacén.
- **Los mensajes con IA se arman en el servidor**, no en Kotlin. El motor
  (`ia-nucleo*.js`, `ia-guardrail.js`) ya corre en Netlify con los mismos
  archivos; es lo que más se ajusta (casi todas las versiones lo tocan) y
  así cada ajuste sigue siendo un despliegue y no un APK para seis gestores.
- **Los importadores de Excel y del MIC se retiraron** (v415). **Agrupar
  zonas se queda.**
- **Se compila aquí antes de subir**: `herramientas/preparar-android.sh` y
  `herramientas/compilar-local.py`.
- **Sin fase de campo (v417).** El dueño decidió pasar directo a Kotlin sin
  una versión intermedia de solo espejos. El espejo sigue corriendo, pero
  como **compuerta automática**: Kotlin toma una pantalla solo si su espejo
  ya confirmó en ese arranque que da idéntico, y la devuelve a JS ante la
  primera diferencia o si no tiene datos. Cobros y compromisos (que hoy
  nadie usa) se escriben desde Kotlin solo si su cálculo coincide con el de
  JS.

## El método (el mismo que ya funcionó con Hoy en v412–v413)

1. **Espejo.** Kotlin calcula lo mismo que JS, sin usarlo, y lo compara en
   el teléfono. El resultado sale en Ajustes → Permisos.
2. **Compuerta.** Kotlin toma el control solo cuando el espejo ya confirmó
   que da idéntico en esa sesión, y lo suelta ante la primera diferencia.
3. **Interruptor.** Una constante (`ABRIR_DIRECTO`, `USAR_…`) devuelve el
   camino anterior completo sin revertir nada.
4. **Retirar el JS** cuando el espejo lleve días en campo sin diferencias.

Cada paso deja algo que se puede probar en campo antes de seguir.

## Pasos

| # | Paso | Estado |
|---|---|---|
| 0 | Quitar lo muerto | **Hecho** (v415, v416) |
| 1 | Hoy lee sus datos de Firebase nativo | **Hecho** (v412–v413 abrir; v417 repintar), con compuerta |
| 2 | Cobro rápido y compromisos escriben desde Kotlin | **Hecho** (v417 si coincide con JS; v418 el cobro rápido y los botones de la ficha y de pendientes los decide Kotlin) |
| 3 | Cartera y ficha del cliente | **Hecho** (v417 abrir; v418 filtros, búsqueda, fotos, pendientes, botones y menú del cliente) |
| 4 | Login nativo puro | Pendiente |
| 5 | Mensajes: Kotlin → servidor → texto final | **A medias** (v417 revisión; v418 el servidor arma la entrada desde lo crudo y la memoria es nativa). Falta que la hoja llame al servidor desde Kotlin |
| 6 | Nuevo y editar cliente con GPS, cámara y mapa nativos | CameraX ya existe; falta GPS y mapa (osmdroid) |
| 7 | Ajustes, avisos locales y Centro de envío | Avisos **hechos** (v417 del día, v418 de compromisos); campana y pendientes **hechos** (v418); Ajustes y Centro pendientes |
| 8 | Apagar el WebView | Al final |

### Lo que queda en JS después de la v418

- **Datos:** el SDK Web sigue escuchando todo y JS sigue armando los
  contratos (los espejos los comparan). Las pantallas ya no lo esperan.
- **Botones que abren otra pantalla:** WhatsApp (hoja Mensaje), editar y
  nuevo cliente (formularios), «Pendientes» de la ficha (ya existe
  `PendientesDirectos.abrirCliente`, falta llamarlo).
- **La hoja Mensaje** sigue generando desde JS, aunque ya manda lo crudo y
  la memoria vive en Kotlin.
- **Login** (paso 4), **formularios** (paso 6), **Ajustes y Centro de
  envío** (paso 7) y la **lista de ruta del banco** en Hoy.

Siguiente tanda propuesta: la hoja Mensaje llama al servidor desde Kotlin
(con el mismo `crudo` y `MemoriaIA`), «Pendientes» de la ficha abre sin
JS, login nativo puro, y los formularios de nuevo/editar cliente.

### Paso 5 · Mensajes vía servidor

- **Hecho en la v418:** módulo puro `www/ia-entrada.js` que usan el
  teléfono y el servidor; `armar-prompt` modo `crudo`; negociación y número
  libre de la hoja al servidor con la plantilla v1 intacta; la memoria de
  mensajes en `MemoriaIA` (SharedPreferences).
- **Hecho en la v417:** `armar-prompt` devuelve el texto final (modo
  `final`: guardrail y segunda vuelta en el servidor, con corrección en una
  segunda petición si no alcanzan los 10 s) y el teléfono lo usa en la
  ficha, la negociación directa, la respuesta legal y el Centro de envío.
- **Pendiente:** que la hoja Mensaje (Kotlin) mande el `crudo` y lea
  `MemoriaIA` ella misma, y que el servidor devuelva las escrituras de
  memoria para que Kotlin solo las guarde.
- **Riesgo:** el tope de 10 s de Netlify (plan gratuito) con generación +
  segunda vuelta. Si no alcanza, la segunda vuelta va en otra petición.
- Se pierde el «respaldo del teléfono» cuando Netlify no contesta; con la
  llave de Gemini en Netlify, sin Netlify tampoco había mensaje.

### Paso 8 · Apagar el WebView

Cuando ninguna pantalla necesite JS. Capacitor sigue siendo el contenedor
mientras haga falta alguno de sus plugins; al final se decide si la app
pasa a ser Android puro.

## Lo que no se migra

- El motor de mensajes (se queda en el servidor, en JS).
- Las funciones de Netlify y el aviso por WhatsApp.
