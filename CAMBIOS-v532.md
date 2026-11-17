# v532 · Angel 2 usa su nueva base principal

La cartera del talón 06 (`angeldos`) se conecta al proyecto Firebase
`xddd-b9f40` y a `https://xddd-b9f40-default-rtdb.firebaseio.com`.
Se actualiza la configuración pública completa del SDK en web y Android,
incluido el acceso de Firebase Authentication. No se importan ni borran clientes.

El id interno, el talón y los rótulos actuales se mantienen. Los otros cinco
gestores conservan sus proyectos. La sesión debe corresponder al proyecto nuevo.
El proyecto nuevo necesita Authentication con correo/contraseña y su usuario:
al comprobarlo, el endpoint de configuración devolvió `CONFIGURATION_NOT_FOUND`.
Las cuentas de Firebase Authentication del proyecto anterior no se trasladan
por cambiar el destino en la app.
Después de instalar el APK actualizado, cerrar la app por completo y abrirla
de nuevo para que Android inicialice las nuevas opciones de Firebase.

La copia web anterior de `angeldos` se conserva en el dispositivo, pero la
base nueva usa una clave de caché separada por proyecto. Así no se presenta
una cartera antigua como si hubiera llegado del destino nuevo.

## Comprobaciones

- Concordancia de las seis configuraciones web/nativas, talones y nombres.
- Sondeo de gestores con respuestas simuladas, sin consultar sus bases.
- Caché del proyecto nuevo, conservación de la copia anterior y compatibilidad
  de los otros cinco gestores. Control negativo contra el código anterior.
- Sintaxis de todos los módulos y scripts de `index.html`; imports reales de
  los módulos web y de las dos funciones Netlify.
- XML bien formado, referencias de recursos y balance de Kotlin.
- Receta completa `herramientas/compilar-local.py`: finalizada correctamente,
  con 681 pruebas de Kotlin en 54 suites y sin fallos ni pruebas omitidas.
  APK compilado y comprobación de integridad correcta. Los pasos de publicación
  de GitHub Actions se omiten en la ejecución local.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/index.html` | Configuración nueva de `angeldos` y caché aislada para su proyecto. |
| `native-plugins/firebase/java/mx/controla/convau/FirebaseNativeBridge.kt` | Las mismas opciones de Firebase en el APK. |
| `www/ia-mensajes.js` | Identificador visible de entrega v532. |
| `www/sw.js` | Caché de recursos v532. |
| `herramientas/cache-proyecto.mjs` | Comprobación de aislamiento y compatibilidad de caché. |
| `herramientas/gestores-de-acuerdo.mjs` | Incluye la comprobación de caché en la validación existente de gestores. |
| `MAPA-DE-LA-APP.md` | Documentación del nuevo destino y su arranque. |
| `CAMBIOS-v532.md` | Esta entrega y sus comprobaciones. |
