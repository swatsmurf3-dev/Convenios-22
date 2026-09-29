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
| 2 | Cobro rápido y compromisos escriben desde Kotlin | **Hecho** (v417), si coincide con JS; si no, Web SDK |
| 3 | Cartera y ficha del cliente | **Hecho** (v417): Cartera abre y repinta; la ficha abre y JS completa fotos y pendientes |
| 4 | Login nativo puro | Pendiente |
| 5 | Mensajes: Kotlin → servidor → texto final | **A medias** (v417): el servidor revisa; JS todavía arma la entrada |
| 6 | Nuevo y editar cliente con GPS, cámara y mapa nativos | CameraX ya existe; falta GPS y mapa (osmdroid) |
| 7 | Ajustes, avisos locales y Centro de envío | Avisos **hechos** (v417, AlarmManager); Ajustes y Centro pendientes |
| 8 | Apagar el WebView | Al final |

### Lo que queda en JS después de la v417

- **Datos:** el SDK Web sigue escuchando todo y JS sigue armando los
  contratos (el espejo los compara). Las pantallas ya no lo esperan.
- **La ficha:** fotos (`fotosClientes`) y pendientes (`/compromisos`) los
  completa JS; Kotlin aún no lee esos nodos.
- **Botones de las pantallas:** la mayoría viajan a JS (WhatsApp, llamar,
  editar, menú del cliente…). Los cobros ya escriben por Kotlin, pero el
  flujo (confirmación, mensajes) sigue en JS.
- **Login** (paso 4), **formularios** (paso 6), **Ajustes y Centro de
  envío** (paso 7) y **la entrada de los mensajes** (paso 5).

Siguiente tanda propuesta: Kotlin lee `fotosClientes` y `/compromisos` (la
ficha deja de necesitar a JS), los botones de Hoy/Cartera/ficha se
resuelven en Kotlin, y la hoja Mensaje arma la entrada y llama al servidor.

### Paso 5 · Mensajes vía servidor

- **Hecho en la v417:** `armar-prompt` devuelve el texto final (modo
  `final`: guardrail y segunda vuelta en el servidor, con corrección en una
  segunda petición si no alcanzan los 10 s) y el teléfono lo usa en la
  ficha, la negociación directa, la respuesta legal y el Centro de envío.
- **Pendiente:** negociación y número libre desde la hoja Mensaje (la hoja
  fuerza el panel v1; pasarlos cambia la plantilla de negociación: decisión
  del dueño), y que Kotlin arme la entrada.
- El historial de conversación y la memoria de variedad viven hoy en el
  `localStorage` del teléfono y viajan en la petición: pasan a
  `SharedPreferences` de Kotlin (o a Firebase).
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
