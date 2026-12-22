# CLAUDE.md · Convenios (Conv·AU)

> Reglas del proyecto. Se leen antes de tocar cualquier archivo.
> Todo en español. Aquí no hay código de la app: el repo es la única
> fuente de verdad del código; esto es lo que no cambia entre entregas.

---

## 0. Contexto en diez líneas

- App Android de **cobranza de campo** para créditos de Banco Azteca, bajo
  Controla Mx. Ciudad Victoria, Tamaulipas, más Jaumave dos días por semana.
- Stack: **Capacitor 6 + plugins nativos en Kotlin + JS vanilla (módulos ES)**.
  Firebase Realtime Database, **un proyecto por gestor**, un solo APK.
  IA: Gemini (y OpenAI en el cobro) desde funciones en Firebase (`convenios-514814`: proyecto
  aparte con Blaze, no es la base de ningún gestor; v526/v527),
  con Netlify de respaldo.
- Gestores: Angel (índigo, además la programa), García (ciruela),
  Romero (óxido) y otros. Package: `mx.controla.convau`.
- **No hay computadora.** Todo sale del teléfono → zip → GitHub Actions →
  APK → instalar. Un build fallido cuesta la tarde.
- Uso real: **de pie, con una mano, bajo el sol, con prisa.**
- Escala real: **300+ clientes, 12+ zonas (~30 c/u), 40–60 por jornada.**
- Repo privado. Nunca hacerlo público.

---

## 1. La regla que manda sobre todas

> **JS calcula, Kotlin presenta.**

Toda la lógica de negocio vive en JavaScript: Firebase, fechas, dinero,
qué cliente va en qué lista, armado de prompts. Kotlin recibe datos **ya
resueltos y formateados** y los dibuja.

Por qué: Kotlin se compila a ciegas en el CI; JS se verifica con
`node --check` en segundos. Mover una decisión a Kotlin es mover un riesgo
verificable a donde deja de serlo.

Ejemplo: el total de la zona lo manda JS ya sumado (`montoPendienteTxt`) y
un `montoNum` sin formato solo para sumar del lado de JS. Kotlin nunca
desarma `"$1,250"` para volver a armarlo.

**Excepciones legítimas (y solo estas):**
1. **Estado de presentación** — nivel del tablero, zonas colapsadas,
   animaciones ya hechas.
2. **Geometría y dibujo** — panal, siluetas, degradados, ondas.

Cuando haya que bajar algo a Kotlin, baja primero lo que se puede
demostrar: cálculo puro con espejo en JS y **pruebas JUnit** en
`native-plugins/*/test/`. Si diverge, el build falla.

---

## 2. Funciones protegidas

No se modifican sin una razón escrita y explícita:

| Función | Protege |
|---|---|
| `guardarCliente` | Escritura de cliente nuevo o editado |
| `limpiarForm` | Reseteo del formulario entre capturas |
| `actualizarCamposPago` | Cálculo de cuotas y saldos visibles |
| `renderHoy` | La pantalla de todo el día |
| `renderClientes` | El listado de la cartera |

---

## 3. Reglas de trabajo

- **No se agregan funciones que no se pidieron.** Aunque parezcan obvias.
  La app ya se murió una vez de eso (buscador y aviso revertidos).
- **Nada de menús de opciones ni ajustes escondidos.** Si hay que
  configurarlo, está mal.
- **Cada paso deja algo probable antes de seguir.** Cambios riesgosos =
  pasos separados del CI, nunca fundidos.
- **Interruptor de emergencia** en cambios grandes de pantalla: una
  constante booleana (tipo `USAR_CAMERAX`) con el camino anterior completo
  y vivo debajo.
- **Especificación cerrada antes de escribir código** cuando la función es
  nueva y grande.
- Recomendación directa de experto, no menús de alternativas. Acción
  directa con explicación clara de qué cambió y por qué.
- **Leer la sección 12 de este archivo (decidido y descartado) antes de
  proponer interfaz.** No se vuelve a proponer lo que ya se tiró.

---

## 4. Entrega

- **Zip completo** con la estructura del repo en la raíz (nunca anidado),
  prefijo `Convenios-`.
- Excluir **solo `./.git/*`**. Jamás `*.git*`: también casa con `.github/`
  y el workflow desaparece del zip.
- **Verificar descomprimiendo**, no mirando la carpeta de trabajo:
  ```
  ✓ .github/workflows/build-apk.yml
  ✓ capacitor.config.json · netlify.toml · package.json
  ✓ native-plugins/… · herramientas/ · keystore/debug.keystore
  ✓ sin .git
  ```
- `build-apk.yml` aparte **solo cuando de verdad cambió**.
- **`BUILD_IA` en `www/ia-mensajes.js` y `CACHE` en `www/sw.js` suben en
  CADA entrega.** Formato: `"build DD-mes-X · descripción corta"`.
- Cambiar un `.js` de `www/` **exige APK nuevo**. `webDir: "www"` y sin
  `server.url`: el JS sale del APK. Desplegar las funciones (Firebase o
  Netlify) NO actualiza el teléfono (solo el servidor).
- Sin archivos sueltos salvo que se pidan.

---

## 5. Validación obligatoria antes de entregar

Sobre el **zip descomprimido**, en este orden, ninguno se salta:

1. **XML bien formado** — cada archivo de `res/` parseado de verdad.
2. **Referencias cruzadas** — todo `R.id`, `R.layout`, `R.drawable`,
   `R.color`, `R.style` citado en Kotlin existe en un XML. Y al revés:
   cada vista propia en un layout tiene su clase.
3. **Balance de llaves en Kotlin** con `herramientas/balance-kotlin.py`
   (tokenizador carácter por carácter; regex da falsos positivos).
4. **`when` exhaustivos** sobre toda `sealed class`.
5. **`node --check`** en todo JS. Archivos con `import` → copiar a `.mjs`
   primero. JS dentro de `index.html` → extraer los `<script>` aparte.
6. **Importar cada módulo de verdad** (incluidas las funciones de Netlify).

Lo que ninguna alcanza: que Kotlin compile. Desde la v415 eso lo dice
`herramientas/compilar-local.py` antes de subir (ver §14); si no se puede
correr, solo lo dice el CI.

**Bug nuevo recurrente = validador nuevo** en `herramientas/`, con prueba
negativa que confirme que falla sobre el código roto.

Fallos preexistentes conocidos, fuera del CI: `frases-dictadas`,
`matriz-prompts`. No confundirlos con regresiones.

---

## 6. Trampas del CI

- **Firma:** `signingConfigs.debug` explícito en `build.gradle` apuntando
  a un keystore **dentro de `android/app/`**. Si el APK no instala encima,
  mirar las huellas SHA256 que imprime el CI antes que nada.
- **El APK es la versión final (v537):** `assembleRelease`, firmado con
  esa misma llave (se instala encima de los de depuración), sin R8 ni
  lintVital; las pruebas corren en `testReleaseUnitTest`. Interruptor
  `VERSION_FINAL` en el paso «Versión final del APK (v537)». «Verificar
  integridad del APK» detiene la publicación si la firma no es la del
  keystore o si el APK salió de depuración.
- **Nada de `'''` de Python dentro de `run: |`** en YAML. Cadenas normales
  con `\n`. Parsear el YAML antes de subir.
- **Permisos peligrosos no se auto-mezclan** (`CAMERA`,
  `ACCESS_FINE_LOCATION`, `POST_NOTIFICATIONS`, almacenamiento): parche de
  Python al manifest. Función nativa con permiso = paso nuevo.
- **Cada Activity lleva su paso `Declarar X en el manifest`.** Al borrar
  una pantalla, borrar también ese paso: un `<activity>` a una clase
  inexistente compila igual y sobrevive callado.
- Copia de plugins genérica: `native-plugins/*/` con `java/`, `test/`,
  `res/`. Registro automático por `@CapacitorPlugin`. Sin listas a mano.
- **Librería nueva = paso propio del CI**, versión con margen, no la
  última (ej. CameraX 1.3.4, no 1.4.x).

| Cosa | Valor | Motivo |
|---|---|---|
| Java | 17 | Capacitor 6 |
| `minSdkVersion` | 23 | `firebase-database` |
| `compileSdk` | 35 | librerías recientes |
| `targetSdk` | 34 | a propósito; subirlo cambia comportamiento en ejecución |
| Material | 1.11.0 | primera con `colorSurfaceContainer*` |

---

## 7. Trampas de Android y Kotlin

**Pantallas**
- Toda pantalla nativa expone `yaEstaAbierta()`. **Preguntar antes de
  abrir**; si ya está, repintar. Si no: pantallas apiladas y huérfanas.
- En `onDestroy`: `if (instanciaAbierta === this) instanciaAbierta = null`.
- Si JS lleva bandera de "abierta", la pantalla emite su evento de cierre
  en `onDestroy`.
- `Plugin.activity` siempre es el `MainActivity`. Usar
  `ShellNav.activityVisible() ?: activity`.
- `@PluginMethod` va dentro de `ShellNav.enPrincipal { }` (llega por el
  `HandlerThread` de Capacitor).
- `dismiss()` diferido → `dismissAllowingStateLoss()` en try/catch.
- `alert()` en el WebView bloquea y queda detrás de las Activities
  nativas: se reemplaza globalmente por ruteo nativo.
- Plugins por `window.Capacitor.Plugins.<Nombre>`, nunca globales
  inventados.

**Memoria y datos**
- Intent extras topan en ~1MB. JSON grandes por `companion object`
  (`datosPendientes`) **y se sueltan al leerlos**. Fotos como propiedades
  del Fragment, no en el Bundle.
- Al cambiar de gestor el proceso sigue vivo: **soltar la escucha de
  Firebase anterior** antes de poner la nueva.
- Firebase Auth avisa "sin sesión" varias veces: `mostrarLogin()`
  idempotente.
- Todo `while` que descuenta descuenta **`max(1, …)`**. Nunca cero.

**Layout**
- `layout_weight` reparte en el eje del contenedor. Barra horizontal en
  tarjeta vertical → envolverla en contenedor horizontal.
- `clipChildren="false"` para que no se corten sombras.
- **Ocultar en vez de borrar:** si Kotlin enlaza el id, `visibility="gone"`
  y se conserva el id.
- Botón Material solo icono: `minWidth=0`, `paddingHorizontal=0`,
  `iconPadding=0`, insets en 0.
- `FrameLayout wrap_content` con hijos `match_parent` crece a pantalla
  completa: usar `LinearLayout` anidado.
- `TextureView` no acepta `android:background`: envolver en `FrameLayout`.
- **Área tocable mínima 48dp.**

**Dibujo**
- Siluetas con `Path` como **fondo** de un `LinearLayout` normal (conserva
  texto, elipsis, TalkBack).
- `RippleDrawable` con máscara de la misma forma.
- `ViewOutlineProvider` solo acepta caminos convexos y lo verifica al
  dibujar: envolver en try/catch.
- Una vista por zona que dibuja en `onDraw`, no cientos de hijas.

**Cámara y archivos**
- El `resultCode` de una app ajena es una opinión; **el tamaño del archivo
  es un hecho**. Si tiene bytes, se usa.
- `ACTION_IMAGE_CAPTURE` no es contrato (en Xiaomi falla con los tres
  destinos). Se usa **CameraX dentro de la app**; intent y selector de
  archivos quedan de respaldo.
- FileProvider: **probar** candidatos con el propio provider, no suponer
  raíces. Seguir el archivo por referencia `File`, no reconstruyendo ruta.
  Lo que define dónde vive la foto viaja en el `Bundle`.
- Permiso declarado y no concedido falla distinto en cada equipo:
  **pedirlo en la hoja nativa**.
- Rama de error que ninguna ruta alcanza = comprobación perdida en una
  migración. Buscar qué la producía.

**Puente con JS**
- `evaluateJavascript` desescapado a mano solo cubre comillas. **Sanear en
  JS antes de exponer el valor**: fuera comillas y barras, saltos de línea
  a `·`.

**Lambdas**
- Algo llamado desde varios sitios → **función local**, no lambda en
  `val` (se pierden las etiquetas de `return@`).

**Texto**
- Nombres de estilo de fuente se verifican, no se adivinan: Barlow
  Condensed `"SemiBold"`, Inter `"Semi Bold"`.
- **Las fechas que se comparan se arman a mano.** JS da `12/8/2026`,
  Android `12/08/2026`. Con formateador de locale ningún cobro del día se
  reconoce.

**Material 3**
- Indicador de barra inferior = `colorSecondaryContainer`.
- `elevationOverlayEnabled` apagado (hay escalera de superficies propia).
- **Nunca mezclar Material 2 y 3.**

---

## 8. Mensajes de error y silencios

- **Ninguna rama de una función que pinta texto devuelve cadena vacía.**
  Un aviso de más cuesta un vistazo; un silencio cuesta la tarde.
- Los mensajes de fallo llevan el dato para no adivinar:
  `Se canceló la foto. (código 0 · permiso sí · MediaStore)`.
- Procesos largos llevan **marcador de paso** y viaja dentro del error.
- Un error que sugiere una acción debe ser específico de la causa. Si no
  se distingue la causa, no sugiere nada: dice qué se sabe.

---

## 9. Servidor (Firebase, Netlify de respaldo) e IA

- **Firebase primero (Angel, v526):** Netlify cobraba 15 créditos por despliegue y el plan gratis
  (300) se acababa con los merges. armar-prompt y gemini-proxy corren en Firebase (`convenios-514814`, proyecto aparte de las bases de los gestores (v527),
  Cloud Functions 2ª gen, `us-central1`, plan Blaze) con el MISMO código de `netlify/functions/`
  (`firebase/funciones/index.js` solo traduce la petición). El teléfono va a Firebase y repite en
  Netlify solo si Firebase no está (404, 401/403, sin conexión, 502–504 sin el JSON de la función):
  `www/servidor-funciones.js` y `ServidorFunciones.kt`, interruptor `USAR_FIREBASE`, validador
  `servidor-funciones.mjs`. Lo despliega `deploy-firebase.yml` con cada push a `main` que toque el
  servidor; las llaves van en los secretos de GitHub y `CONVAU_OPENAI_MODELO` en sus variables
  (`CONVAU_MODELO=openai`, `CONVAU_OPENAI_SOLO=angel` y `CONVAU_OPENAI_ESFUERZO=none` vienen por omisión
  en el workflow; una variable de GitHub las cambia). Netlify sigue con las suyas para el respaldo. Cambiar una variable = cambiarla en GitHub y
  correr ese workflow a mano. En Firebase el diagnóstico termina con «servidor: Firebase». El motor del cobro (v554, §11)
  se apaga con `CONVAU_MOTOR=apagado`, en las variables de GitHub (Firebase) y en las de Netlify.
  **Firebase solo con OpenAI (Angel, v527):** «No usaré Gemini, aquí usaré OpenAI». Sin `GEMINI_API_KEY` en
  Firebase: el cobro que escribe OpenAI (prompt maestro, gestores de `CONVAU_OPENAI_SOLO`) se queda ahí (si
  OpenAI falla, el banco); todo lo demás (los otros gestores, recados, comprobante, notificación, fotos) contesta
  503 con `respaldo: 'netlify'` y el teléfono lo repite en Netlify, que conserva Gemini.
- Los avisos por WhatsApp de los compromisos (CallMeBot: reloj de cada hora, timbre y prueba) se
  retiraron en la v526 (Angel: «no los necesito»). Las notificaciones del teléfono siguen.
- La key de Gemini vive en el **servidor** (Firebase y Netlify). No se regresa al APK.
- Topes que el teléfono no tenía: **6 MB de cuerpo** (ni se invoca) y
  **10 s** de ejecución en Netlify (plan gratuito). En Firebase el tope es de 60 s, pero el reloj
  propio sigue en 8,5 s: la hoja del teléfono espera 15 s y Netlify es el respaldo.
- **Nada con imagen sale a la red sin pasar por `ia-imagen.js`**
  (4 MB → 150–250 KB).
- La función **se rinde sola a 8,5 s** con un JSON que el cliente sabe
  leer.
- **`res.ok` se comprueba siempre** antes de parsear.
- El reintento es **distinto** del primero (imagen más chica).
- Nombres de modelo en **una sola línea** (`MODELO_IA` en `ia-nucleo.js`),
  **verificados contra el catálogo**, nunca de memoria. Un respaldo que
  nunca se vio funcionar no es respaldo.
- Cambiar de modelo = leer cambios incompatibles y anotar en el comentario
  qué deja de aplicar (ej. `gemini-3.5-flash-lite` ignora `temperature`,
  `top_k`, `top_p`; los valores se dejan en el código a propósito).
- Antes de mover algo al servidor: **mirar qué límites tiene que no tenía
  el teléfono.**
- **OpenAI (Angel, v511):** puede escribir el cobro del prompt maestro (`netlify/lib/openai.mjs`).
  Se prende solo en el servidor (Firebase: variables de GitHub; Netlify: las suyas), con tres variables: `OPENAI_API_KEY` (secreta), `CONVAU_OPENAI_MODELO`
  (el nombre tal cual lo da el catálogo de la cuenta: `herramientas/openai-modelos.mjs`; no hay
  modelo por omisión) y `CONVAU_MODELO=openai` (quitarla = Gemini, sin desplegar). Producción es una
  para todos y la llave es de Angel: `CONVAU_OPENAI_SOLO=angel` (por comas) deja a los demás con Gemini. Mismo prompt,
  revisión y correcciones; si OpenAI falla, ese mensaje lo escribe Gemini con lo que queda del
  reloj, y si tampoco alcanza, el banco. Sin `temperature` ni `top_p`: los modelos que razonan los
  rechazan. Lo demás (recado, comprobante, «Saber qué pasó», notificación) sigue con Gemini.

---

## 10. Datos

**Estado del cliente** (se calcula, nunca se guarda):
```
tipo == 'ruta'                   -> 'liquidado' si liquidadoManual, si no 'ruta'
pagosRealizados >= numeroPagos   -> 'liquidado'
pagoIdx > pagosRealizados        -> 'vencido'
si no                            -> 'activo'

pagoIdx = min( floor((hoy - fechaInicio) / 7 días) + 1 , numeroPagos )
atraso  = pagoIdx - pagosRealizados
```

- **Ruta no trae monto.** Todo diseño que use el dinero como ancla decide
  antes qué va ahí cuando no hay.
- Calidad de pago: `buena` / `regular` / `batallozo`;
  `calidadPagoManual` gana.
- `historialPagos[].fecha` en **`D/M/AAAA` sin ceros**.
- `nombre` viene en **dos órdenes** (nombre-apellido y apellido-nombre).
- `numCliente` de **20 dígitos**: `#pais(2)-canal(2)-sucursal(5)-folio(7)`.
  La llave es el número completo.
- `zona` vacía = "Sin zona". Nombres hasta 26 caracteres.
- `domLat`/`domLng` casi siempre ausentes. **Nunca `0.0` por defecto.**
- Nodo `rutas` está **muerto** (pantalla retirada en v187; el código que
  lo leía y escribía, incluidos los `_gemRuta*`, se borró en la v416).
- Texto → coordenadas es peligroso (un pin malo no se ve).
  Coordenadas → texto es seguro (borrador que el gestor corrige).
- **`registroPax` (Angel, v538):** lo que el Bluebird graba de la app del banco para entenderla
  (cada pantalla con sus datos tal cual, las ventanas y lo que hace el gestor), comprimido, 30 días,
  aparte de `lecturaPax` (el celular baja ese nodo entero). Nunca lo escrito en contraseñas o NIP;
  de una tarjeta, solo los últimos 4. **Nunca va al servidor de mensajes ni al repo:** trae datos
  de clientes; lo que se aprenda de la app del banco se escribe a mano en
  `herramientas/app-del-banco.md`.
  `herramientas/registro-pax.py` abre los archivos que manda el celular. «Compartir» (v540) deja
  la copia en Descargas › Convenios del teléfono y la reemplaza cada vez: también trae datos de
  clientes.
- **Los chats grabados (Angel, v541):** el lector de WhatsApp del celular graba, como el Bluebird la
  app del banco, el chat del cliente que se abrió con su botón, en WhatsApp y en Business (con la
  revisión de §12: 10 min, el título de ese cliente, nunca otro chat ni una referencia): cada pantalla
  con sus datos, las ventanas y lo que hace el gestor. Es para analizar los mensajes que manda y cómo
  contestan los clientes, y mejorar el generador. Se queda **en el celular** (`registro-whatsapp/`,
  30 días; no va a Firebase); Ajustes → «Chats grabados de WhatsApp» → «Compartir» los manda
  (`registro-whatsapp-*.txt`, con su copia en Descargas › Convenios). **Nunca va al servidor de
  mensajes ni al repo:** trae datos de clientes. También los abre `herramientas/registro-pax.py`.
- **`abonosGestor` (Angel, v555):** los días con abono a gestor de las últimas 12 semanas
  (`HistorialGestiones`: `idGestion` 1 con `fiMedio` 1), 1 si te abonó a ti. Lo escribe solo la
  carga del banco (`herramientas/abonos-gestor.py`, con su OK); la app lo lee para la insignia «$»,
  el filtro «Abonan con gestor» y el renglón de la zona (PLAN-GALA §68). Ni números de empleado ni
  importes; no va al servidor de mensajes (`SOLO_EN_EL_TELEFONO`).

**Importación MIC (Backup_sqlite)** — el importador de la app se retiró en
la v415. Estas reglas siguen valiendo al procesar archivos del banco fuera
de la app. **Qué columna da cada campo, la ruta (AdnPock7), los clientes
nuevos y su zona: `herramientas/archivos-del-banco.md`.**
- SQLite en Base64 dentro de `.txt`. Se abre con cualquier lector de SQLite
  (`lector-sqlite.js` se retiró con el importador en la v415).
- `fiDiaPago`: 1=Domingo … 7=Sábado.
- Zonas: normalizar, quitar prefijos (`FRACC`, `AMPL`, `EJ`, `BARR`,
  `COL`…), equivalencias manuales, Jaumave zona única, lo desconocido a
  `(Sin zona)` **y avisar. Nunca inventar.**
- "¿Pagó?" = `fechaUltAbono` **+** `importeUltAbono`, nunca la fecha sola.
  Pagó no es lo mismo que se puso al corriente.
- Días de atraso se calculan: `fechaDato − fdFecPrimRecAtr` del **crédito
  más atrasado**.
- `fdUltGest` no es la fecha del dato; la frescura es
  `ListaClientes.fdFechaInsercion`.
- Deduplicar por `folioCU`, quedarse con la ficha completa.
- **No sobrescribir** datos del gestor. Lo del banco va en capa aparte.
- Teléfono: más reciente de `DatosTelefonoCliente.fiNoTel` **sin filtrar
  por estatus**; luego `fcTelefono` (con lada si trae 7 dígitos); luego
  `fcTelCel`.
- Texto sucio: `n` minúscula entre mayúsculas = `Ñ`; acentos perdidos no
  se inventan.

---

## 11. Legal y generador de mensajes

- Horario de contacto: **8:00–21:00** (CONDUSEF, DOF 14-oct-2022).
- Solo se contacta o presiona a **deudor, aval u obligado solidario**.
  `RefPersoCobza` (referencias personales) **no entra al generador de
  cobro**. Angel (v456): a una referencia solo se le escribe para localizar
  al titular cuando él no responde; eso es el **recado**, que no habla del
  crédito ni de cifras. Las referencias viven en `clientes/<k>/referencias`
  y no viajan al servidor de mensajes.
- Nada de gestión en domicilios o teléfonos no aportados por la entidad,
  el deudor, aval u obligado.
- Informar consecuencias reales es lícito; amenazas falsas o vacías no.
- **La IA nunca calcula ni infiere montos de oferta, descuentos ni
  planes.** Eso lo autoriza PAX y se captura a mano.
- Citas "textuales" de leyes dadas por una IA se verifican contra fuente
  primaria antes de usarlas.

**Tono de los mensajes**
- Que se sienta alguien que **busca** al cliente, no que le cobra.
- Una sola petición por mensaje. El monto va como dato neutro en su propia
  oración, anclado en el **pago sugerido**.
- **El cobro al deudor, con el prompt maestro (Angel, v510):** «no quiero ejemplos, quiero un
  prompt bien diseñado» y «que la mayoría de los mensajes sean diferentes». Visita hoy y No sé si
  ya pagó (ficha y número libre, Automático o Abono parcial, sin oferta o con una campaña de un solo
  pago) los escribe un prompt fijo y aprobado, sin ejemplos (`netlify/lib/prompt-maestro.mjs`,
  interruptor `PROMPT_MAESTRO`): el saludo de la hora y quién eres; la razón (la campaña, su día de
  pago o una de sus dos); las cifras; UNA pregunta con el monto y el cuándo; tu visita con la
  pregunta de a qué hora te puede recibir (salvo que la nota diga que no quiere que pases); un
  cierre. Con campaña: qué cubre, su sugerido contra lo que paga con la campaña, el ahorro (contra
  su sugerido, nunca contra el requerido), lo que paga de menos o de más que su requerido y que la
  activas desde tu equipo «siempre que la campaña siga disponible»; sin comprobante. **JS calcula
  todas las cifras y escoge el PLAN** (saludo, orden, argumento, gancho, petición, visita, lista,
  emojis y cierre: la opción menos usada entre todos los clientes). Lo que el modelo copia del
  prompt tiene que salir bien copiado (en primera persona y de usted), y el prompt no escribe
  ninguna frase de las que caza la revisión (la v384). **Un prompt, no ejemplos (Angel, v516):** con campaña, la razón,
  la activación y por qué sale en menos van como hechos que el modelo dice con sus palabras (ninguna oración escrita
  para copiar: salían iguales en todos); la revisión comprueba los hechos (siga disponible, domicilio, activación,
  moratorios). La visita va una sola vez y los cierres hablan de la campaña; sin campaña, solo párrafos.
  **Sin campaña el objetivo es negociar su pago (Angel, v519):** «parecen propaganda… no es el objetivo, sino
  negociar o conseguir un abono». Ni anuncio ni exclamaciones ni «oportunidad».
  **Cada mensaje sin campaña lleva una intención (Angel, v521):** «una intención comercial de cobranza claramente
  definida… qué acción concreta busca conseguir, un argumento económico o práctico que la justifique, anticipar las
  dificultades sin asumirlas y conducir al cliente hacia una decisión verificable»; «la información de la cuenta es
  materia prima para negociar»; «no debe existir una estructura fija». **La estrategia la decide el modelo (Angel,
  v522):** «que GPT-6 tenga libertad para razonar y redactar como un gestor experimentado, no que JavaScript le
  imponga frases, argumentos o estructuras repetitivas»; «la inteligencia debe estar en cómo negocia». Sin campaña JS
  ya no escoge intención, argumento, orden, petición ni cierre (los argumentos fijos de la v521 —moratorios,
  historial, línea— salían como plantilla y se retiraron); solo rotan el saludo y los emojis. JS le da el CONTEXTO DEL
  CLIENTE real (último abono, pagos registrados, avance del convenio, cómo ha pagado, el atraso solo para razonar, su
  día de pago; v525: también con campaña, para hablarle a él sin cambiar lo que la campaña manda decir) y la nota manda la estrategia; un dato entra solo si es la razón de lo que propone; nada armado sobre
  moratorios, historial o línea, nada inventado, ni explicarle la visita. El modelo escribe una línea «ESTRATEGIA:»
  que el código quita y lleva al diagnóstico y a la memoria (`es`) para que el siguiente cliente reciba otra. Cada
  cifra es lo que pide o lo que sostiene la estrategia; **una sola pregunta**, la decisión
  (monto, cuándo y la hora en que lo recibe), que se contesta con un momento, no con sí o no; la dificultad no se
  supone (ni «si no le alcanza», ni ofrecer de entrada una parte, ni «cuánto puede dar» salvo el chip de abono): la
  puerta queda abierta en el cierre. Emojis en lo clave (💰 la decisión, 📌 la razón de la propuesta), ninguno en el
  saludo. Esto retira la frase de negociar de la v519 y deja la regla de la v466 como estaba. **Negociador, no aviso (Angel,
  v528):** «que GPT-6 funcione como un negociador de cobranza experimentado, no como un generador de avisos de pago»;
  «quitar todo lo fijo»; «Podemos manejar el abonar parcialmente y concretar el resto en los días posteriores». Sin
  campaña el modelo decide en qué punto está la relación (si no contesta hace más de una semana, primero que vuelva a
  contestar), el argumento (una razón que él aceptaría; si no hay, propuesta directa) y la propuesta; pide el completo
  y puede ofrecer la **salida autorizada**: una parte en el cuándo y el resto en un día de los siguientes que dice él
  (la IA no pone la cantidad ni el día). Esto retira, para el prompt maestro, «no se ofrece de entrada una parte» (v522)
  y el parcial solo con chip (v466). En los dos casos se quitan el saludo y la presentación del plan (H), cuántos emojis
  (M), el rango de palabras de la Extensión y la razón rotada de la v466; sin campaña, también el esqueleto de líneas
  (qué línea lleva qué emoji). La revisión ya no cuenta emojis ni palabras ni marca la salida parcial; marca, de
  forma, «que él reciba el abono», «¿a qué hora le recibe?», decirle lo que no le pides y frases de trámite que suenan
  a instrucción («cómo proceder», «atender el pendiente»). **El negociador (Angel, v529):** «No quiero otro parche
  sobre el prompt»; «separa las validaciones obligatorias de las evaluaciones de calidad»; «no obligues a que la última
  línea sea una pregunta ni a que el monto y la fecha aparezcan en una misma frase»; «No ofrecer pagos parciales como
  una facilidad autorizada si no existe confirmación». Sin campaña el prompt es otro (`SISTEMA_NEGOCIADOR`, interruptor
  `NEGOCIADOR`; la v528 queda viva debajo): LOS HECHOS que protege el código, la ESTRATEGIA en cuatro partes (cliente |
  obstáculo | enfoque | respuesta) antes del mensaje, CÓMO NEGOCIAS (negociar desde lo que dijo, razón real, propuesta,
  respuesta concreta, la objeción probable; las consecuencias reales se pueden usar si son la razón de peso) y qué
  significa cada chip (Media = directo y seguro con calidez; Detallado = la negociación desarrollada; Visita = se
  ofrece, no está acordada). El pago en partes **no** está autorizado (retira la «salida autorizada» de la v528): se
  puede preguntar qué sí puede hacer y cuándo completaría, para revisarlo; con el chip «Abono parcial» o la nota, sí.
  La revisión del maestro va en dos niveles: **obligatorias** (importes; la situación y las condiciones del chip; nada
  inventado: campaña, ahorro, acuerdos o visitas confirmadas, razones; el pago en partes sin autorización; quién paga y
  quién recibe; lo legal) piden la corrección; **calidad** (pide una respuesta, propuesta, usa el contexto, el desarrollo
  de Detallado, la ESTRATEGIA, anuncio, frases de trámite, repetir lo dicho y las revisiones de estilo de los generadores
  viejos) va al diagnóstico como «Calidad:» y no pide otra vuelta. La corrección le pide reescribir donde está el
  problema conservando su estrategia (ya no «los mismos emojis y saltos de línea»). **Detallado (Angel, v530):** «sigue
  con la profundidad del detallado». El mensaje desarrolla lo que la ESTRATEGIA planea, y con «none» no había dónde
  planear razón ni objeción: ahora es cliente | objeción | razón | respuesta, y con Detallado también «párrafos:» (qué
  hace cada uno; el código los quita). La razón se busca primero en su caso; el riesgo (moratorios, historial) es dato
  de JS en el CONTEXTO solo con 30 días o más o con Alta (como regla general salía en 7 de 8 mensajes; §11: los
  moratorios no son el motor fijo). El pago en partes se explora solo con señal (lo que dijo, la nota, cómo paga).
  **La campaña negociada (Angel, v531):** tras comparar con su «motor único» de ChatGPT, la campaña deja la plantilla de
  la v516 (líneas con emoji, orden de emojis, gancho, PLAN de JS, cierre fijo): `SISTEMA_CAMPANA`, interruptor
  `CAMPANA_NEGOCIADA` (la v530 viva debajo), con LOS HECHOS DE LA CAMPAÑA, la ESTRATEGIA (objeción solo con respaldo:
  «ninguna conocida») y los chips. Hechos que confirmó Angel: el requerido cubre el atraso y deja al corriente; la
  campaña se aplica cuando él la selecciona en su equipo y registra el abono (un solo paso), por eso no cobra moratorios
  y perdona la mayor parte de los intereses; por lo mismo, con campaña el pago lo recibe él: nunca en tienda, sucursal
  ni depósito (obligatoria de la revisión). El ahorro va siempre (contra el sugerido); lo de menos o de más que su
  requerido, opcional. Las estrategias de campaña y de sin campaña no se mezclan en la memoria (`MARCA_CAMPANA`).
  **El motor (Angel, 9-dic, v554):** «debería ser los mensajes como en mis conversaciones que analizaste, bien
  detallados, explicados las campañas, visuales y debía ser un prompt para diferentes mensajes. Pero solo es una
  plantilla». Es el paso 1 de `PLAN-MOTOR.md` (`netlify/lib/motor.mjs`, interruptor `MOTOR`: `CONVAU_MOTOR=apagado` =
  la v531 y la v530 tal cual, sin APK). JS detecta el caso y lo que se pide (`detectarCaso`): un compromiso de pago
  pendiente (lo confirma), la campaña de la caja de la oferta (abajo de su requerido, siempre; arriba, hasta una sexta
  parte), su sugerido (chip), un abono (chip, nota o lo que dijo en su chat; nunca abajo del 20% de su requerido ni de
  $50), su pago con puerta (más de 1.5 veces su semanal) o su pago. El modelo lo negocia con UN prompt sin ejemplos ni
  frases para copiar, en el orden y la forma de sus mensajes del 4-dic (👋; la cifra en su línea con 💰 o 🔥; ✅ lo
  que consigue; 📌 o 🎯; 🏠; la pregunta con su nombre y 🤝); la revisión comprueba los hechos del caso y el caso sale
  en la línea gris. Lo que el motor cambia de las reglas de esta sección es lo de `PLAN-MOTOR.md` §12 que entra en el
  paso 1 (la campaña contra su requerido; sin «mientras siga disponible» ni por qué sale en menos; la pregunta de su
  decisión, sin hora; su forma; el abono lo decide el motor). Con «Incluir cifras» apagado no va ninguna cifra del gestor ni
  del banco; las «Líneas exactas» mandan; el número libre recuerda sus estrategias (`iaVar:dir`).
  Encendido, esto manda en el cobro al deudor
  sobre las reglas de la v464 a la v483 que siguen; esas valen para el motor de la v509 (las demás
  formas, lo que no aplica y el interruptor apagado).
- **Los chats grabados no son ejemplos (Angel, 4-dic):** «no quiero que se tomen solo de ejemplos,
  quiero un prompt, un motor, un generador». Lo que graba el celular (§10, `registro-whatsapp`) no
  entra a ningún prompt como modelo de cómo escribir, ni copiado ni resumido: sirve para ver qué
  falla y medir qué contesta, y lo aprendido entra al motor como regla o como cálculo. La
  conversación de ESE cliente (v524) sí va al prompt, como contexto de él, no como ejemplo. El
  rediseño del generador: `PLAN-MOTOR.md` (paso 0 en la v549, paso 1 en la v554). **Sus mensajes son la especificación
  (Angel, 5-dic):** «Todo lo que necesitas saber y los enfoques que busco y quiero están en los
  mensajes que envié». Cuándo ofreció qué el 4-dic (con la PAX abierta) y cómo lo escribió es lo
  que hace el motor (`PLAN-MOTOR.md` §1, §3 y §4); no se le pregunta lo que esos mensajes ya
  contestan.
- **Excepción (Angel, v432 y v460):** sus 60 mensajes (desde la v466,
  `herramientas/banco-angel-ejemplos-v466.md`) y los 31 recados son el modelo de su voz: dos
  salidas (comprobante si ya pagó, su pago si no), el monto dentro de una oración larga y
  palabras como «realizar» se quedan («sector» ya no: v466). La IA escribe imitándolos; no se
  «corrigen».
- **El prompt de «Generar resumen» (Angel, v550)** es el suyo para ChatGPT y va tal cual
  (`ResumenCliente.PROMPT`, solo en sus cuentas): arriba del resumen, para pegarlo en un chat nuevo
  por cliente. No se corrige con las reglas de esta sección (su regla 4 le pide a ChatGPT la resta, y
  así lo decidió) y ChatGPT no pasa por la revisión de la app.
- **Presión cambia el tono (Angel, v461):** sus ejemplos dan la voz, no el tono. Suave = el de
  sus ejemplos o más cálido; Media = su voz al grano (sin explicar por qué escribe antes de pasar
  ni dudar del atraso); Alta = firme («es importante que hoy quede su abono»). Vale en todas las
  situaciones (el chip que tocó el gestor, no el encajado). La Extensión se pide en palabras, no en
  oraciones: el modelo no cuenta oraciones.
- **Su ejemplo del banco no sale por lo de forma (Angel, v464).** Si la IA escribió y falla algo de
  forma (una palabra, la puntuación, el largo, el tono, el calco), el código lo arregla o lo entrega
  con un aviso. El banco solo sale si la IA no contesta o su texto trae algo de fondo (una cuenta,
  un monto o un nombre que no son, lo que va tal cual, la ley). En la hoja nativa la marca de la
  revisión solo sale en la línea gris: lo de fondo no se entrega marcado si hay banco. **v525:** en el
  prompt maestro, las palabras y fórmulas de la revisión general (frases ajenas como «acomodar», muletillas
  como «quedo a sus órdenes», fórmulas gastadas) también son de forma: sin tiempo para la 2ª vuelta ya no
  mandan el banco (en producción lo mandaban en 4 de 5).
- **Su día de pago es la razón de escribir hoy (Angel, v464)**, en el primer mensaje: la visita de
  ese día y «No sé si ya pagó» («hoy es su día de pago» / «fue el lunes»). Es dato de JS.
- **Pide su pago, sin decir dónde anda (Angel, v466):** lo que pide es su pago con su monto (el
  requerido; el sugerido si se eligió), no un parcial, «algún abono», «lo que tenga» ni «qué
  posibilidad tiene», salvo que el gestor lo pida para ese mensaje (el chip «💵 Abono parcial» o su
  nota); al que le cuesta pagar, trato amable y su pago. Nunca dice dónde anda el gestor (zona,
  sector, recorrido, ruta, «cerca») ni «gestor asignado»: es «gestor de cobranza». La razón para
  escribir es «darle seguimiento a su cuenta» o «revisando su cuenta» (las escogió él), rotada
  por JS. Es de fondo: no se entrega marcado si hay banco.
- **«No contesta» solo si lo dice su nota (Angel, v467).** La app casi nunca sabe si el cliente
  contestó (solo con Negociar, cuando se pega su respuesta): contar los mensajes de la memoria no
  basta para decirle al modelo que no contesta. El segundo mensaje del día (20 min) sí sale de la
  memoria. **v524:** con la conversación que guardó el lector de WhatsApp, sí se sabe: SU RESPUESTA
  (contestó o no tu último mensaje, y cuándo) la calcula JS en el prompt maestro.
- **El cierre ofrece pasar, no lo anuncia (Angel, v477):** «lo único que no quiero es que siempre
  diga "paso personalmente a su domicilio"». Lo que pide termina en su pago; la visita va una vez, al
  final y antes de la despedida, como oferta con condición y con sus palabras («Si requiere o está en
  su disponibilidad dar algún abono, puedo pasar a su domicilio si lo necesita.»), que JS rota sin
  repetir la de sus últimos mensajes. Con Alta, el sugerido, lo autorizado o una alternativa, una sin
  «algún abono». La despedida también rota, con oferta o sin ella, con su «¡Que tenga buen día!». Si
  la nota dice cuándo pasas, la oferta lleva ese día («…, el viernes puedo pasar…»; de noche,
  «mañana»); si dice que no quiere que pases (también como orden: «no lo visites») o trae su oración
  sobre tu paso, manda la nota y no hay oferta. Que no quiere que pases manda con cualquier chip
  (Angel, r3: también Alta, «Abono parcial» o lo autorizado; del chip se queda lo demás).
- **Su estructura es su voz, no una plantilla (Angel, v483):** las dos salidas (comprobante si ya
  pagó; su pago con su monto si no), lo de su cuenta antes de lo que pide y la oferta de pasar al
  final no se quitan ni se reordenan para «variar el cuerpo». La variedad va en las palabras, la
  entrada, la razón, la oferta y la despedida, que ya rotan. Los «planes de gestión» y los
  «argumentos» del PR #60 hacían eso y se retiraron: inventaban razones («para evitarle un traslado
  innecesario»), daban por hecha la visita («¿a qué hora me puede atender?») y dejaban de pedir su
  pago con su monto.
- **La campaña se explica, por Extensión (Angel, v478):** solo cuando lo que copió del PAX dice
  «campaña» o «regulariza». Corto, una oración como antes; Normal, lo que paga, qué le cubre (solo lo
  que dice lo autorizado) y que se activa a través de un gestor (tal cual, JS la rota); Detallado,
  además su atraso (o su sugerido, si la campaña es casi igual al atraso) junto a lo de la campaña,
  sin restarlas, y lo que gana (de 30 días o más, los moratorios tal cual), en una forma que JS rota
  para que no salgan iguales. Nunca cuánto se ahorra, porcentajes ni «la mitad».
- **La campaña va en su propio mensaje (Angel, v481):** con campaña no se pide comprobante ni se dice
  «quizá ya pagó» («si ya hizo su pago y le pido su ticket… ya no puedo aplicar la campaña»). La razón
  de escribir es la campaña; su atraso, como dato; lo que paga junto a lo que pagaría normalmente (su
  sugerido si lo autorizado cubre su próximo pago); por qué sale en menos, tal cual y en palabras (en
  un solo pago no se cobran los moratorios y se perdona la mayor parte de los intereses; sin
  porcentajes ni vigencia); la activación en suave («el pago puede hacerlo conmigo como gestor de
  cobranza»), sin «tiene que ser conmigo»; en párrafos.
- **Sin «cómo está» (Angel, v481):** «Eso de saludarlo y saber cómo está o similar no me gusta». Ni
  «¿Cómo está?» ni «quería saludarlo para saber cómo ha estado». «Cómo está la situación» o «cómo se
  encuentra su cuenta» son suyos y se quedan.
- No se le explica la cuenta al cliente (ni desglose ni composición).
- Diagnóstico en **días de atraso**, no en periodos.
- Mucho atraso → riesgo de la cuenta + revisar planes/descuento.
  Poco atraso o primer contacto → lo que conserva (cuenta al corriente,
  historial sano, línea disponible).
- La razón de urgencia varía; los moratorios no son el motor fijo.
- Vocabulario de gestor ("pago requerido", "pasar a recibirle su abono").
- **Prompts:** instrucciones concretas y posicionales ganan a una
  prohibición abstracta; frases entre comillas se copian literal (usar
  formato telegráfico "Materia: … Ángulo — …"); nunca prohibir lo que
  otra regla manda.

---

## 12. Interfaz: decidido y descartado

**Reglas de uso:** 48dp mínimo · el color nunca va solo (siempre texto) ·
máximo tres datos por renglón · probar con datos reales largos, nunca con
seis clientes y "Centro".

**Prueba de cualquier decisión:** ¿lo encontraría alguien que abre la app
por primera vez? Que Angel lo encuentre no cuenta.

**Decidido**
- Hoy en dos niveles: tablero de zonas (3 columnas, panal en miniatura por
  zona, zonas terminadas se apagan, no desaparecen) → panal de clientes
  (hexágonos, tratamiento **muro**: pared de color, hueco oscuro con el
  dinero).
- Renglones, no tarjetas. Dinero a la derecha, alineado en columna.
- El nombre de zona va fuera del hexágono, dos renglones, elipsis.
- Pendientes de implementar: un solo botón "Escribir"; Ajustes partido
  por gestor (diagnóstico, espejo, traza, importador solo para Angel).

**Colores de estado**
| Estado | Color | Etiqueta | Monto |
|---|---|---|---|
| Convenio al corriente | `#FF7845` | — | sí |
| Vencido | `#FF4D4D` | `VENCIDO` | sí |
| Ruta | `#4A9EFF` | `RUTA` | **no** |
| Cobrado hoy | `#3DDC84` | `COBRADO` | sí |

Tipografía: **Barlow Condensed SemiBold** (dinero y números) · **Inter**
(nombres y texto) · **DM Mono** (cuentas, claves, rótulos). Sistema de
diseño en Figma: `https://www.figma.com/design/dn9JYPgwRKATf1YM7HDQ7p`.

**Descartado — no volver a proponer**
- Iniciar ruta / GPS de paradas / MapLibre (53 de 57 sin coordenadas).
- Aviso de retraso contra una recta de 8:00 a 21:00.
- Buscador y avisos agregados sin pedirlos.
- Franja de 14 días (oculta, ids conservados).
- Barra de mezcla en el mosaico de zona.
- Dos columnas de clientes.
- Tarjetas por cliente.
- Encabezados de zona que gastan alto (lo escaso es el alto).
- Maquetas con el teléfono dibujado dentro de la página.
- «Mandar a la PAX» desde la ruta del banco: los del clúster ya se ven completos en la PAX; por
  número solo se buscan los de fuera del clúster (Angel, v492).
- Foto del «Resumen del cliente» de la PAX para llenar los montos de un cliente que ya está: son
  pantallas distintas y a mano es más rápido (Angel, v492).
- Que la app vuelva a leer los archivos del banco: Angel prefiere mandarlos y que se carguen
  fuera de la app, con su OK (v492; el proceso está en `herramientas/archivos-del-banco.md`).
- Que el teclado de la PAX aguante con la pantalla apagada (notificación fija) o se conecte solo al
  abrir la app (Angel, v492).
- Un «seguimiento de otro día» en los mensajes (retomar el anterior, con ejemplos nuevos): «así
  déjalo» (Angel, v492).
- Leer lo que contestó cada cliente con WhatsApp Web (en un segundo celular o en un navegador propio de la
  app) o leyendo notificaciones: vuelve la app un cliente no oficial y arriesga el número (Angel, v492).
  **Reabierto en la v523 solo así** (Angel, 15-nov, con el riesgo del número dicho): un lector de
  accesibilidad en la app de WhatsApp del celular (`LectorWhatsApp`, `Gala.LECTOR_WHATSAPP`), como el de la
  Bluebird; solo lee, nunca toca, escribe ni desliza; solo el chat que la app acaba de abrir desde el botón
  de WhatsApp de un cliente (10 min; nunca referencias) y solo si el título del chat es el de ese cliente;
  quién escribió, por el lado de la burbuja **y** las palomitas (si no coinciden, se descarta); el día por la
  etiqueta de WhatsApp, sin inventarlo. Paso 1 (v523): solo se enseña en la ficha. **Paso 2 (v524):** se
  junta sin duplicar en `conversaciones/<cliente>` (aparte de la cartera, con su regla en Firebase; hasta 100
  mensajes o 90 días); la ficha lo enseña con «Borrar lo guardado»; «Negociar» se llena con lo que contestó;
  la IA recibe los últimos 20, aislados, con SU RESPUESTA calculada por JS (si contestó y cuándo).
  **Paso 3 (v541):** ese mismo chat también se graba en el celular (§10, «Los chats grabados»), con la
  misma revisión y sin tocar nada: lo que no pasa la revisión no se graba.

---

## 13. Lo que NO va en este archivo ni en el conocimiento del proyecto

Código de la app (`index.html`, `ia-*.js`, `sw.js`, `manifest.json`).
Una copia vieja aquí es una fuente autorizada que contesta con código
muerto. El código actual es el del repo.

---

## 14. Trabajo directo en el repo (Claude Code)

Además del zip, ahora se trabaja directo sobre el repo desde Claude Code.
Lo de las secciones 4 y 5 sigue valiendo; esto es lo que cambia.

**Para ubicarse en el código, leer primero `MAPA-DE-LA-APP.md`**: capas,
secciones de `index.html`, módulos, pantallas nativas con sus eventos,
lo que está duplicado a propósito y el estado de las herramientas.
Si un cambio mueve algo de lo que ahí se describe, actualizar el mapa.

**El plan de la migración a Kotlin y en qué paso va: `MIGRACION.md`.**
Cada versión que mueva un paso lo actualiza.

- **La entrega es un commit, no un zip.** Se trabaja en una rama, se abre
  un PR a `main` y se hace merge cuando lo pida Angel. Mensaje de commit de
  versión: `convau-vNNN`.
- Cada versión lleva su `CAMBIOS-vNNN.md` en la raíz: qué cambia para el
  gestor, cómo se comprobó y la tabla «Qué cambió» archivo por archivo.
- **Si llega un zip** (`Convenios-*-vNNN.zip`): reemplazar los archivos
  rastreados por los del zip y revisar `git status` antes del commit,
  sobre todo si aparecen archivos borrados.
- **El CI solo corre con push a `main`** (o a mano en Actions), no en PRs.
  Cada merge a `main` compila y publica un APK en Releases. El número del
  release (`vN`) es la corrida del workflow, no la versión de la app.
- **Ubaldo (Angel, v557):** la misma app con otro ícono, colores, nombre y paquete
  (`mx.controla.ubaldo`), sin que les llegue a los que tienen Convenios. Es UN código:
  la cara se pone al compilar (`herramientas/vestir-marca.py`, `marcas/ubaldo/`). Nunca se cambian
  colores, ícono ni nombre en `native-plugins/` para Ubaldo: eso sí les llegaría a todos. Solo sale
  a mano (Actions → Compilar APK → App: Ubaldo), como release preliminar `ubaldo-vN`. Un color o un
  texto nuevo que diga «Convenios» se clasifica en `marcas/ubaldo/marca.json`
  (`python3 herramientas/vestir-marca.py ubaldo --probar`).
  **Su aspecto y «Ocultar datos sensibles» (Angel, v558):** en `marca.json` (`tokens`, la letra en
  `res/font/`) y `Gala.PRIVACIDAD`, que en el repo es `false`. Encendida en Herramientas, de cada
  cliente solo se ven nombre, teléfono, número y dirección (con su zona); lo demás se quita, no se
  tapa. Pantalla o dato nuevo de un cliente = pasarlo por `Privado` y correr
  `fotos-paparazzi.py --app Ubaldo --solo '*Privado*'`, que falla si algo sensible queda a la vista.
- Cada PR genera una vista previa de Netlify: sirve para la web y las
  funciones, no para el APK.
- **Funciones en Firebase (v526):** `deploy-firebase.yml` corre con push a `main` que toque
  `netlify/`, `www/ia-*.js`, `firebase/` o `netlify.toml` (y a mano). Probar local: `node
  herramientas/armar-firebase.mjs`, `npm install` en `firebase/armado/` y el emulador de
  funciones de `firebase-tools` desde `firebase/`. Si `armar-prompt` gana un import de `www/`, va
  en `included_files` de `netlify.toml`: de ahí lo toma también el armado de Firebase.
- El paso «Guardar como artefacto» es `continue-on-error`: la cuota de
  artefactos de GitHub ya se llenó dos veces y tumbaba la publicación de
  un APK que había compilado bien.
- **Antes de subir cualquier cambio de Kotlin, XML o del workflow:**
  `python3 herramientas/compilar-local.py`. Corre aquí los mismos pasos que
  el CI. Necesita Java 17 y el SDK de Android: en una sesión nueva, antes
  `bash herramientas/preparar-android.sh` (unos 2 minutos). El entorno
  tiene que permitir `dl.google.com`.
- Al tocar `build-apk.yml`: `python3 herramientas/pasos-del-ci.py`.
- Si `armar-prompt.mjs` gana un import de `www/` o `netlify/lib/`,
  agregarlo a `included_files` en `netlify.toml`. Si falta, los
  generadores caen al respaldo del teléfono sin avisar.
- Nunca subir credenciales (`.env`, llaves): van en las variables de
  entorno de Netlify.
