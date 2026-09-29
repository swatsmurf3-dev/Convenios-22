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
| 1 | Hoy lee sus datos de Firebase nativo | Espejo activo desde la v412; falta confirmarlo en campo |
| 2 | Cobro rápido y compromisos escriben desde Kotlin | Pendiente |
| 3 | Cartera y ficha del cliente | `Cartera.kt` ya existe con pruebas; falta la ficha |
| 4 | Login nativo puro | Pendiente |
| 5 | Mensajes: Kotlin → servidor → texto final | Pendiente |
| 6 | Nuevo y editar cliente con GPS, cámara y mapa nativos | CameraX ya existe; falta GPS y mapa (osmdroid) |
| 7 | Ajustes, avisos locales (WorkManager) y Centro de envío | Pendiente |
| 8 | Apagar el WebView | Al final |

### Paso 1 · Hoy lee sus datos de Firebase nativo

- **Qué hay:** `FirebaseNativeBridge` lee la cartera en paralelo;
  `HoyContrato.kt` arma el contrato de Hoy; `EspejoHoy.kt` lo compara con
  el de JS; `HoyDirecto` abre Hoy desde Kotlin cuando la compuerta está
  abierta.
- **Qué falta:** que al repintar (no solo al abrir) Hoy use el contrato
  nativo, y luego retirar `_hoyContratoNativo` de JS.
- **Qué hace falta del gestor:** mirar en **Ajustes → Permisos** las líneas
  «Hoy nativo» y «Hoy directo». Se puede avanzar cuando digan «idéntico» en
  todas las comparaciones de varios días, incluidos días con cobros y un
  arranque sin señal.

### Paso 2 · Escrituras desde Kotlin

- Cobro rápido primero (es la escritura más frecuente), luego compromisos.
- Con espejo de escritura: Kotlin escribe y JS confirma que lee lo mismo
  que habría escrito él. `_FB_OPERACIONES` ya marca «cobrar» y «editar».
- **Riesgo:** es la primera vez que Kotlin escribe en la cartera real.
  Probar primero con la cartera de pruebas (talón 06, `angeldos`).

### Paso 5 · Mensajes vía servidor

- `armar-prompt` ya arma los seis tipos con los mismos núcleos. Falta que
  devuelva el **texto final**: guardrail y segunda vuelta en el servidor.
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
