# v427 · Enviar un mensaje (o cobrar) ya no te regresa a Hoy

Arreglo sobre la v426. Angel lo reportó en campo, sin WebView: «genere un
mensaje, presione enviar y se regresó a la vista Hoy».

La traza lo mostraba. Estaba en Cartera:
- 13:51:03, abrió la ficha;
- 13:51:04, abrió Mensaje;
- 13:51:15, generó el mensaje;
- 13:51:18, al enviar se guardó;
- 13:51:19, `hoy.directo — abierta desde Kotlin` y `hoy.onCreate`, sin que nadie tocara la barra.

## Qué cambia para el gestor

| Antes (v419 a v426, sin WebView) | Ahora |
|---|---|
| Al enviar un mensaje desde Cartera, Hoy se abría sola encima | Te quedas donde estabas |
| Lo mismo con cualquier cambio de la cartera con Hoy cerrada: un cobro, editar un cliente, un cambio desde otro teléfono | Solo cambias de pantalla cuando tú lo pides |

## Por qué pasaba

Al entrar, si la cartera todavía no estaba en memoria (la primera vez de cada proceso, mientras lee el caché), `ArranqueNativo.entrar` dejaba un oyente de `clientes` para abrir Hoy en cuanto llegara. Pero `FirebaseNativeBridge` no suelta nunca a sus oyentes.

Ese oyente siguió vivo toda la sesión. Cada cambio de `clientes` con Hoy cerrada volvía a abrir Hoy encima de lo que se veía. Al enviar, `MensajeNativo.escribirCliente` actualiza `clientes/<cliente>`, y eso lo disparaba.

Viene de la v419. La revisión de la v425 ya lo había dejado anotado como pendiente.

## El arreglo

- `esperandoCartera`: se enciende al dejar el oyente y se apaga en cuanto Hoy abre.
- El oyente solo actúa mientras está encendido. Después, los cambios de `clientes` repintan lo que haya que repintar, pero no navegan.
- También se apaga al cerrar sesión y en cada `MainActivity` nueva. El que entra lo vuelve a encender si su cartera no está lista.
- Si llega la cartera y abre Hoy, la traza lo dice: `arranque.cartera — llegó la cartera: se abre Hoy`.

## Cómo se comprobó

- **Revisión adversarial del diff**, con dos lentes (flujo de la app, Kotlin y validadores) y un escéptico por hallazgo. Confirmó dos hallazgos menores:
  - el validador no exigía que el oyente abriera Hoy por `abrirHoy`, que es lo único que apaga la espera; se corrigió aquí;
  - un caso que viene de la v419: tocar un aviso de compromiso con la app cerrada abre Hoy encima del panel del compromiso. No lo causa este cambio y queda pendiente (ver abajo).

  Lo demás lo revisó y no encontró fallas: ningún camino en que Hoy deje de abrir al entrar, y ningún otro oyente de datos que navegue (pendientes, avisos, zonas, Centro de envío solo repintan).
- **`sin-webview.mjs`**: una comprobación nueva, sobre el Kotlin sin comentarios, con tres negativas:
  - el oyente abriendo Hoy en cualquier cambio;
  - la espera que no se apaga al abrir Hoy;
  - el oyente abriendo Hoy sin pasar por `abrirHoy`.

  Con el Kotlin de la v426 marca ✗.
- **La negativa del comentario de la v425** buscaba su línea a menos de 400 caracteres del inicio de `fueraDeSesion`. Con las líneas nuevas quedó más lejos y la negativa ya no plantaba nada; se amplió la ventana.
- Son 23 comprobaciones y 30 negativas.
- **`compilar-local.py` en verde** (5.6 min): los pasos del CI, con todas las JUnit, el APK y su verificación de integridad.
- `balance-kotlin.py`: 109 archivos sin problemas.

### Pruebas en el teléfono

1. Cartera → una ficha → WhatsApp → generar → Enviar → volver: sigues en Mensaje o en Cartera, no en Hoy.
2. Cobrar desde Cartera: no salta a Hoy.
3. Abrir la app en frío: Hoy abre en cuanto llega la cartera, como siempre.
4. Cerrar sesión y entrar: Hoy abre en cuanto llega la cartera.

## Pendiente (no entra en este paso)

- **Aviso de compromiso con la app cerrada.** El panel se abre a los 400 ms, en plena intro, y Hoy se abre encima al entrar, así que lo tapa. Con la app minimizada (v425) sí queda arriba. Se arreglaría tratando el aviso como el atajo del ícono: dejarlo pendiente y abrir el panel después de Hoy. Hoy los avisos de compromiso están apagados en Ajustes → Avisos.

## Qué cambió

| Archivo | Qué |
|---|---|
| `native-plugins/shell/java/mx/controla/convau/ArranqueNativo.kt` | `esperandoCartera`: el oyente de clientes de `entrar` solo abre Hoy mientras se espera la cartera |
| `herramientas/sin-webview.mjs` | La comprobación de la v427 y sus negativas; la ventana de la negativa de la v425 |
| `MAPA-DE-LA-APP.md` | El paso 5 del arranque |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` → v427 |
