# v459 · Plantillas y Zonas se guardan aunque falte la sesión nativa

Angel (7-oct): «Para guardar las plantillas en la app me sale no se pudo guardar, sin sesión nativa».

## Por qué pasaba

- Ajustes → Plantillas (y Zonas) guardaban solo con el SDK nativo de Firebase.
- El SDK nativo necesita su propia sesión. Un gestor que entró por última vez con su contraseña
  desde el WebView no la tiene: la app sigue con el WebView, que sí tiene la sesión (CAMBIOS-v419).
- Las acciones de la ficha ya pasaban a JS en ese caso (`AccionesFicha`: «sin sesión nativa» → JS).
  Ajustes no: se quedaba en Kotlin y decía «No se pudo guardar: sin sesión nativa.».

## Qué cambia para el gestor

- **Plantillas y Zonas se guardan** aunque no haya sesión nativa. Sin ella, esos dos paneles los
  arma y los guarda JS por la sesión del WebView, como antes de la v419. Se ven igual.
- Si aun así falta la sesión nativa sin el WebView, el aviso dice qué hacer: cerrar el panel y
  volverlo a abrir; si sigue, salir y volver a entrar con la contraseña.
- Con sesión nativa, nada cambia.

## Cómo se comprobó

- `python3 herramientas/compilar-local.py`: todo en verde (Kotlin compila, APK armado).
- Los 29 pasos node del CI dan rc=0.
- `herramientas/espejo-ajustes.mjs`: 24 comprobaciones, 0 problemas (igual que antes).
- `herramientas/balance-kotlin.py` sobre `AjustesNativos.kt`: sin problemas.
- No se pudo probar en un teléfono sin sesión nativa: lo dice el APK.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/ajustes/java/mx/controla/convau/AjustesNativos.kt` | `panelDeJs`: Zonas y Plantillas son de JS sin sesión nativa y con WebView; la fila los pasa a JS (`aJs`); el aviso de «sin sesión nativa» dice qué hacer |
| `MAPA-DE-LA-APP.md` | Nota en la fila de Ajustes |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v459 |

Necesita el APK nuevo.
