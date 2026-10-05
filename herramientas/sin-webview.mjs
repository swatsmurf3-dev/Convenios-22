#!/usr/bin/env node
/**
 * sin-webview.mjs — ¿algo sigue dependiendo de JS con el WebView apagado? (v419)
 * =====================================================================
 *
 * EL FALLO QUE VIGILA
 * -------------------
 * Con ArranqueNativo.SIN_WEBVIEW la app arranca sin cargar index.html:
 * nadie oye los eventos de los plugins. Todo lo que JS hacía al oír un
 * evento —abrir una pantalla, escribir en Firebase, repintar— tiene que
 * tener dueño nativo, o el botón se queda sin hacer nada (en el mejor
 * caso, Traza.avisa dice «La app no estaba lista para esa acción»).
 *
 * Es la misma clase de fallo de siempre en esta app (un toque que viaja a
 * un JS que no contesta), y por la regla de CLAUDE.md §5 lleva validador.
 *
 * QUÉ COMPRUEBA
 * -------------
 *   1. Cada `addListener('evento', …)` de www/ está en la TABLA de abajo:
 *      o es de TESTIGO (JS solo se entera; sin JS no falta nada), o tiene
 *      su DUEÑO NATIVO y la herramienta busca en el Kotlin la línea que lo
 *      demuestra. Un oyente nuevo sin clasificar hace fallar esto: hay que
 *      decidir qué pasa con él sin WebView.
 *   2. El arranque: SIN_WEBVIEW, el enganche en MainActivity (workflow),
 *      el respaldo por crash, y que la pieza de sesión lo llene.
 *   3. Las compuertas de espejo se abren sin JS (no hay contra qué comparar).
 *   4. Traza.emitir no intenta avisar a JS sin WebView.
 *   5. Los enganches entre piezas están llenos (nuevo cliente, Ajustes ↔
 *      login y Mensaje).
 *   v428. El interruptor de la búsqueda de Cartera vale igual en Kotlin y
 *      en index.html.
 *   6. PRUEBA NEGATIVA: se quita en memoria una línea de cada clase y la
 *      comprobación tiene que salir roja.
 *
 * Uso:  node herramientas/sin-webview.mjs
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

function archivos(dir, ext) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...archivos(p, ext));
    else if (n.endsWith(ext)) out.push(p);
  }
  return out;
}
const leer = p => readFileSync(p, 'utf8');
const KT = Object.fromEntries(archivos(join(RAIZ, 'native-plugins'), '.kt').map(p => [relative(join(RAIZ, 'native-plugins'), p), leer(p)]));
const WWW = Object.fromEntries([...archivos(join(RAIZ, 'www'), '.js'), join(RAIZ, 'www', 'index.html')]
  .filter(p => !p.includes('/vendor/')).map(p => [relative(join(RAIZ, 'www'), p), leer(p)]));
const YML = leer(join(RAIZ, '.github', 'workflows', 'build-apk.yml'));
const ktDe = nombre => { const k = Object.keys(KT).find(x => x.endsWith('/' + nombre)); return k ? KT[k] : ''; };

// ════════════════════════════════════════════════════════════════════
// LA TABLA: qué hacía JS al oír cada evento, y quién lo hace sin JS
// ════════════════════════════════════════════════════════════════════
// tipo 'testigo': JS solo se entera (espejo, memoria propia, trazas).
// tipo 'nativo':  lo hace Kotlin; `prueba` son [archivo, regex] que
//                 demuestran el camino nativo (todas deben casar).
// tipo 'webview': eventos del propio WebView/Capacitor JS; `prueba` es su
//                 equivalente nativo.
const T = (tipo, dueno, ...prueba) => ({ tipo, dueno, prueba });
const TABLA = {
  // ── Hoy ──
  verFichaCliente: T('nativo', 'FichaDirecta: la abre Kotlin (compuerta abierta sin JS)',
    ['HoySheet.kt', /ShellNav\.fichaDirecta\(this, clienteId\)/], ['CarteraSheet.kt', /ShellNav\.fichaDirecta\(this, cliente\.clienteId\)/],
    ['FichaDirecta.kt', /fun compuertaCerrada\(\): String\? \{\s*\/\/[^\n]*\n\s*if \(ArranqueNativo\.sinJs\(\)\) return null/]),
  cobrarCliente: T('nativo', 'CobroNativo cobra sin JS', ['CobroNativo.kt', /if \(ArranqueNativo\.sinJs\(\)\) return if \(!Escrituras\.ESCRIBIR_NATIVO\)/]),
  cobroNativo: T('testigo', 'JS pone en su memoria lo que escribió Kotlin'),
  cobroNativoFin: T('testigo', 'JS deshace en su memoria si Firebase rechazó'),
  buscarHoy: T('nativo', 'HoyNavegacion pinta la búsqueda (estado sembrado sin JS)', ['HoyNavegacion.kt', /if \(ArranqueNativo\.sinJs\(\) && seguimiento\.actual\(\) == null\)/]),
  hoyDia: T('nativo', 'HoyNavegacion.dia', ['HoyNavegacion.kt', /fun dia\(fechaKey: String\)/]),
  hoySemana: T('nativo', 'HoyNavegacion.semana', ['HoyNavegacion.kt', /fun semana\(dias: Int\)/]),
  hoyVolverHoy: T('nativo', 'HoyNavegacion.volverHoy', ['HoyNavegacion.kt', /fun volverHoy\(\)/]),
  hoyCerrada: T('testigo', 'JS suelta su bandera y su búsqueda'),
  hoyPideDatos: T('nativo', 'HoySheet repinta desde Kotlin', ['HoySheet.kt', /if \(ArranqueNativo\.sinJs\(\)\)[^\n]*HoyDirecto\.alCambiarLaCarteraNativa\(\)/]),
  verVencidos: T('nativo', 'CarteraNavegacion.antesDeVerVencidos abre Cartera filtrada', ['HoySheet.kt', /CarteraNavegacion\.antesDeVerVencidos\(this\)/]),
  nuevoCliente: T('nativo', 'FormularioNativo.abrirNuevo (Hoy y Cartera)', ['HoySheet.kt', /FormularioNativo\.abrirNuevo\(this\)/], ['CarteraSheet.kt', /FormularioNativo\.abrirNuevo\(this\)/]),
  // ── Cartera ──
  carteraPideDatos: T('nativo', 'CarteraSheet repinta desde Kotlin', ['CarteraSheet.kt', /if \(ArranqueNativo\.sinJs\(\)\)[^\n]*CarteraDirecto\.alCambiarLaCarteraNativa\(\)/]),
  cambioFiltro: T('nativo', 'CarteraNavegacion pinta los filtros (sin filtros al arrancar sin JS)', ['CarteraNavegacion.kt', /private fun actualOSinJs\(\)/]),
  menuCliente: T('nativo', 'AccionesFicha.menuCliente', ['CarteraSheet.kt', /ShellNav\.menuCliente\(this, cliente\.clienteId\)/]),
  // ── Ficha ──
  accionCliente: T('nativo', 'AccionesFicha: llamar, compartir, mapa, no contactable, reactivar, eliminar, cobro, pendientes, editar y WhatsApp',
    ['AccionesFicha.kt', /"compromiso" -> \{/], ['AccionesFicha.kt', /FormularioNativo\.abrirEditar/], ['AccionesFicha.kt', /MensajeNativo\./]),
  escrituraFicha: T('testigo', 'JS aplica en su memoria lo que escribió Kotlin'),
  cerradoCliente: T('testigo', 'JS suelta window._mk'),
  continuarNuevoCliente: T('nativo', 'FormularioNativo guarda el alta', ['FormularioNativo.kt', /FirebaseNativeBridge\.escribir\(/]),
  cancelarNuevoCliente: T('testigo', 'JS limpia su formulario HTML'),
  guardarEdicionCliente: T('nativo', 'FormularioNativo guarda la edición', ['FormularioNativo.kt', /fun abrirEditar\(/]),
  cancelarEdicionCliente: T('testigo', 'JS limpia su estado de edición'),
  masOpcionesEdicion: T('nativo', 'la edición nativa usa la hoja completa (no hay «más opciones» en JS)', ['FormularioNativo.kt', /fun abrirEditar\(/]),
  confirmarDuplicado: T('nativo', 'FormularioNativo pregunta el duplicado con diálogo nativo', ['FormularioNativo.kt', /[Dd]uplicad/]),
  // ── Campana y pendientes ──
  campanaTocada: T('nativo', 'CampanaNav abre PanelPendientesSheet (el evento es solo respaldo)', ['CampanaPlugin.kt', /PanelPendientesSheet\.abrir\(act\)/]),
  panelAccion: T('nativo', 'PendientesDirectos resuelve las acciones del panel', ['PendientesDirectos.kt', /const val ACCIONES_NATIVAS = true/]),
  fichaAccion: T('nativo', 'PendientesDirectos resuelve las acciones de los pendientes del cliente', ['PendientesDirectos.kt', /const val ACCIONES_NATIVAS = true/]),
  fichaPendientesFallo: T('testigo', 'respaldo HTML si Compose no levanta (sin WebView no hay HTML que mostrar)'),
  pendientesPideDatos: T('testigo', 'JS vuelve a mandar lo suyo para el espejo'),
  avisosCompromisosTomados: T('testigo', 'JS cancela los avisos que programó él'),
  avisosTomados: T('testigo', 'JS cancela los avisos que programó él'),
  // ── Login ──
  loginExitoso: T('nativo', 'sin JS LoginNativo llama al alEntrar de ArranqueNativo', ['LoginNativo.kt', /val fn = alEntrarGuardado/]),
  loginCancelado: T('nativo', 'sin JS la hoja se vuelve a enseñar', ['LoginNativo.kt', /private fun alCancelarLaHoja/]),
  sesionNativa: T('testigo', 'JS abre su SDK Web con las credenciales de Kotlin'),
  sesionCerrada: T('nativo', 'sin JS LoginNativo vuelve al login', ['LoginNativo.kt', /ArranqueNativo\.fueraDeSesion\(\)/]),
  gestorCambiado: T('nativo', 'sin JS LoginNativo vuelve al login', ['LoginNativo.kt', /private fun cambiarConfirmado/]),
  introTerminada: T('nativo', 'ArranqueNativo muestra la intro y sigue al terminar', ['ArranqueNativo.kt', /hoja\.onTerminar = \{ seguir\(\) \}/]),
  // ── Ajustes y Centro de envío ──
  ajFila: T('nativo', 'AjustesNativos (las filas sin enganche avisan qué pieza falta)', ['AjustesNativos.kt', /const val ACTIVO = true/]),
  ajAccion: T('nativo', 'AjustesNativos y CentroEnvioNativo', ['AjustesNativos.kt', /const val ACTIVO = true/], ['CentroEnvioNativo.kt', /const val ACTIVO = true/]),
  ajVolver: T('nativo', 'AjustesNativos', ['AjustesNativos.kt', /const val ACTIVO = true/]),
  ajCerrada: T('testigo', 'JS suelta su bandera'),
  ajPanelCerrado: T('testigo', 'JS suelta su panel activo'),
  ajAvisoCambiado: T('testigo', 'JS pone el mismo aviso en su localStorage'),
  ajMemoriaVaciada: T('testigo', 'JS vacía su copia de la memoria'),
  ajPideDiagnosticoJs: T('testigo', 'JS aporta su parte del diagnóstico; sin JS «no aplica sin JS»'),
  // ── Hoja Mensaje ──
  msgGenerar: T('nativo', 'MensajeNativo genera con el servidor', ['MensajeNativo.kt', /armar-prompt/]),
  msgEnviar: T('nativo', 'MensajeNativo abre WhatsApp', ['MensajeNativo.kt', /wa\.me|whatsapp/i]),
  msgGuardar: T('nativo', 'MensajeNativo guarda la plantilla', ['MensajeNativo.kt', /plantillasMensajes/]),
  msgCombo: T('nativo', 'MensajeNativo arma el esquema', ['MensajeNativo.kt', /[Ee]squema/]),
  msgOpciones: T('nativo', 'MensajeNativo repinta el esquema', ['MensajeNativo.kt', /[Ee]squema/]),
  msgFoto: T('nativo', 'MensajeNativo lee la foto de la oferta', ['MensajeNativo.kt', /gemini-proxy|escaneo/]),
  msgCerrada: T('testigo', 'JS suelta su bandera'),
  // ── Barra, telón y preferencias ──
  navegar: T('nativo', 'cada pestaña tiene su abrirSinEsperar', ['HoySheetPlugin.kt', /registrarAbrirSinEsperar\(ShellNav\.TAB_HOY/],
    ['CarteraSheetPlugin.kt', /registrarAbrirSinEsperar\(ShellNav\.TAB_CARTERA/], ['AjustesNativos.kt', /registrarAbrirSinEsperar\(ShellNav\.TAB_AJUSTES/],
    ['AjustesNativos.kt', /registrarAbrirSinEsperar\(ShellNav\.TAB_MENSAJES/]),
  telon: T('testigo', 'JS tapa su HTML debajo (sin WebView no hay HTML)'),
  prefsCambio: T('testigo', 'JS copia a su localStorage lo que escribió Kotlin'),
  memoriaCambio: T('testigo', 'JS copia a su memoria lo que guardó Kotlin (MemoriaIA)'),
  // ── Del WebView / Capacitor JS ──
  backButton: T('webview', 'cada pantalla nativa maneja «atrás»; MainActivity al frente sin pantallas cierra la app', ['ArranqueNativo.kt', /MainActivity al frente sin pantallas: se cierra la app/]),
  appUrlOpen: T('webview', 'atajos del ícono: ArranqueNativo.alNuevoIntent', ['ShellPlugin.kt', /ArranqueNativo\.alNuevoIntent\(intent\)/], ['ArranqueNativo.kt', /private fun aplicarAtajo/]),
  localNotificationActionPerformed: T('webview', 'los avisos sin WebView son de Kotlin (AlarmManager) y su toque lo atiende PendientesDirectos',
    ['CampanaPlugin.kt', /PendientesDirectos\.alTocarAviso\(/]),
};

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES (sobre un conjunto de fuentes, para la negativa)
// ════════════════════════════════════════════════════════════════════
function comprobar(kt, www, yml) {
  const de = nombre => { const k = Object.keys(kt).find(x => x.endsWith('/' + nombre)); return k ? kt[k] : ''; };
  const r = { hechos: [], fallos: [] };
  const ok = (que, bien, det) => (bien ? r.hechos : r.fallos).push(que + (!bien && det ? '\n      ' + det : ''));

  // 1. Oyentes de JS clasificados
  const oyentes = new Map();
  for (const [f, t] of Object.entries(www)) {
    for (const m of t.matchAll(/addListener\(\s*'([a-zA-Z]+)'/g)) {
      if (!oyentes.has(m[1])) oyentes.set(m[1], new Set());
      oyentes.get(m[1]).add(f);
    }
  }
  const sinClasificar = [...oyentes.keys()].filter(e => !TABLA[e]).sort();
  ok(`los ${oyentes.size} oyentes de eventos de www/ están clasificados (testigo o dueño nativo)`, sinClasificar.length === 0,
    'sin clasificar: ' + sinClasificar.map(e => e + ' (' + [...oyentes.get(e)].join(', ') + ')').join(' · '));
  const sinPrueba = [];
  let nativos = 0, testigos = 0;
  for (const [e, c] of Object.entries(TABLA)) {
    if (c.tipo === 'testigo') { testigos++; continue; }
    nativos++;
    for (const [archivo, re] of c.prueba) if (!re.test(de(archivo))) sinPrueba.push(`${e} → ${archivo} ${re}`);
  }
  ok(`${nativos} eventos con dueño nativo: la línea que lo demuestra está en el Kotlin (${testigos} son de testigo)`, sinPrueba.length === 0,
    sinPrueba.join('\n      '));

  // 2. El arranque
  const arr = de('ArranqueNativo.kt');
  ok('ArranqueNativo: SIN_WEBVIEW encendido', /const val SIN_WEBVIEW = true/.test(arr));
  ok('el workflow engancha ArranqueNativo.alCrearMain en MainActivity después de super.onCreate y antes del reporte de crash',
    /super\.onCreate\(savedInstanceState\);\\n"[\s\S]{0,600}ArranqueNativo\.INSTANCE\.alCrearMain\(this\)[\s\S]{0,900}hayCrashPendiente/.test(yml));
  ok('respaldo automático: un crash sin WebView deja el siguiente arranque con WebView, hasta otro APK',
    /crash && p\.getBoolean\(K_ULTIMO_SIN_JS, false\)/.test(arr) && /lastUpdateTime/.test(arr) && /respaldo -> "respaldo automático: "/.test(arr));
  ok('Ajustes → Permisos dice si la app arrancó sin WebView y, si no, por qué',
    /ArranqueNativo\.lineaDiagnostico\(\)/.test(de('DiagnosticoNativo.kt')));
  // v420: en la v419 cada toque de la barra avisaba a JS sin WebView y
  // enseñaba «No se pudo cambiar de pantalla… Ciérrala y vuelve a abrirla»
  // aunque la pantalla sí abría. El aviso de un evento con dueño nativo no
  // puede salir sin WebView, y el texto genérico no puede culpar a la app
  // cuando la causa es el WebView apagado.
  {
    const nav = de('ShellNav.kt');
    ok('la barra no avisa a JS sin WebView: el atajo abre la pantalla y, si no abre, lo dice (sin cerrar la que sale)',
      /if \(!sinJs\) ShellPlugin\.emitirNavegar\(destino\)/.test(nav) && !/^\s*ShellPlugin\.emitirNavegar\(destino\)/m.test(nav) &&
      /if \(sinJs && !abrio\) \{[\s\S]{0,200}olvidarCierre\(\)[\s\S]{0,300}Traza\.avisa\("navegar"[\s\S]{0,400}return@setOnItemSelectedListener false/.test(nav));
    const tz = de('Traza.kt');
    const iSin = tz.search(/estado == SIN_OYENTE && ArranqueNativo\.sinJs\(\) -> SIN_WEBVIEW_TEXTO/);
    const iGen = tz.indexOf('"La app no estaba lista para esa acción. Ciérrala y vuelve a abrirla."');
    ok('sin WebView, Traza.explicar dice la causa (el WebView apagado) en vez de «Ciérrala y vuelve a abrirla»',
      iSin >= 0 && iGen > iSin);
  }
  ok('sin la pieza de sesión el WebView no se apaga', /sesion == null -> "falta la pieza de sesión nativa/.test(arr));
  ok('el primer arranque (datos del teléfono o memoria sin copiar) y un gestor sin sesión nativa guardada van con WebView: nadie pierde su firma ni escribe la contraseña en la calle',
    /!PrefsNativas\.migrado\(ctx\) -> /.test(arr) && /!MemoriaIA\.migrado\(ctx\) -> /.test(arr) && /sinSesionNativa\(ctx\) -> /.test(arr) &&
    /FirebaseNativeBridge\.tieneSesion\(ctx, g\)/.test(arr));
  ok('la pieza de login llena ArranqueNativo.sesion al cargar', /ArranqueNativo\.sesion = \{ act, alEntrar -> LoginNativo\.alArrancar\(act, alEntrar\) \}/.test(de('LoginSheetPlugin.kt')));
  ok('sin WebView, el modo sol se aplica al arrancar desde PrefsNativas', /PrefsNativas\.leer\("modoSol"\) == "1"/.test(arr));
  ok('Hoy abre al tener la cartera nativa (HoyDirecto.intentar) y la ruta del banco sale de RutaBanco sin JS',
    /HoyDirecto\.intentar\(act\)/.test(arr) && /if \(!ArranqueNativo\.sinJs\(\)\) return ultimaRutaJson/.test(de('HoyDirecto.kt')));

  ok('el escaneo del alta lee la foto en Kotlin (EscaneoAltaNativo) antes del camino de JS',
    /const val ACTIVO = true/.test(de('EscaneoAltaNativo.kt')) &&
    /if \(EscaneoAltaNativo\.ACTIVO\) \{[\s\S]{0,300}EscaneoAltaNativo\.leer\(/.test(de('NuevoClienteSheet.kt')));

  // v425: «al minimizar y volver por el ícono se minimiza sola». MainActivity
  // es singleTask: el ícono o un aviso cierran lo de encima y la dejan sola,
  // igual que «atrás»; y el estado del object sobrevivía a la MainActivity.
  {
    // Sin los comentarios: código comentado no cuenta como arreglo.
    const a = arr.replace(/^\s*\/\/.*$/gm, '');
    const encendido = /const val REABRIR_AL_VOLVER = true/.test(a);
    ok('volver por el ícono o un aviso no cierra la app' + (encendido ? '' : ' (REABRIR_AL_VOLVER en false: comportamiento de la v424)') +
      ': la marca de onNewIntent se lee antes de cualquier salida y con ella se vuelve a Hoy en vez de cerrar, cada MainActivity nueva empieza de cero (la recreada por configuración no), la vuelta la suelta solo una HoySheet al frente, no se lanza mientras quede una Hoy sin destruir, el onDestroy de la vieja retoma la vuelta y cerrar sesión olvida el Hoy anterior',
      /fun alCrearMain\(act: Activity\) \{\s*mainNacio = true\s*if \(REABRIR_AL_VOLVER\) \{\s*if \(mainRelanzada\) \{\s*mainRelanzada = false\s*llegoIntent = false[\s\S]{0,300}?\} else \{\s*reiniciarParaMainNueva\(\)/.test(a) &&
      /private fun reiniciarParaMainNueva\(\) \{[\s\S]{0,400}dentro = false\s*hoyAbierta = 0\s*ultimaAperturaMs = 0L\s*llegoIntent = false\s*reabrirPendiente = false/.test(a) &&
      /if \(REABRIR_AL_VOLVER && a\.isChangingConfigurations && ShellPlugin\.esElContenedorDelWebView\(a\)\) \{\s*mainRelanzada = true/.test(a) &&
      /if \(REABRIR_AL_VOLVER\) llegoIntent = true\s*if \(!activo\) return/.test(a) &&
      /if \(!ShellPlugin\.esElContenedorDelWebView\(a\)\) return\s*val porIntent = llegoIntent\s*llegoIntent = false[\s\S]{0,200}if \(!activo \|\| !dentro\) return/.test(a) &&
      /if \(porIntent && hoyAbierta > 0 && !reabrirPendiente\) \{\s*reabrirPendiente = true/.test(a) &&
      /if \(reabrirPendiente\) \{\s*Handler\(Looper\.getMainLooper\(\)\)\.post \{ volverAHoy\("MainActivity al frente", true\) \}\s*return\s*\}/.test(a) &&
      /Handler\(Looper\.getMainLooper\(\)\)\.post \{ volverAHoy\("se cerró \$cual", true\) \}/.test(a) &&
      /if \(REABRIR_AL_VOLVER && reabrirPendiente && a is HoySheet\) \{\s*reabrirPendiente = false/.test(a) &&
      /if \(REABRIR_AL_VOLVER && reabrirPendiente\) return@postDelayed/.test(a) &&
      /if \(HoySheet\.hayInstancia\(\)\) \{[\s\S]{0,400}return\s*\}\s*if \(abrirHoy\(main\)\)/.test(a) &&
      /fun hayInstancia\(\): Boolean = instanciaAbierta != null/.test(de('HoySheet.kt')) &&
      /fun fueraDeSesion\(\) \{[\s\S]{0,400}hoyAbierta = 0/.test(a));
  }

  {
    // v426: «atrás» como lo hacía JS (index.html, App.backButton): en
    // Cartera, Mensajes o Ajustes regresa a Hoy; en Hoy pregunta antes de
    // salir y Continuar cierra la app entera. Sin WebView nadie lo hacía y
    // atrás cerraba la app. Sin comentarios (de línea y de bloque): código
    // comentado no cuenta como arreglo.
    const sinCom = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const navTodo = sinCom(de('ShellNav.kt')), hoy = sinCom(de('HoySheet.kt'));
    const car = sinCom(de('CarteraSheet.kt')), aj = sinCom(de('AjustesSheet.kt'));
    const iA = navTodo.indexOf('fun atrasAHoy(activity: Activity)');
    const fA = iA < 0 ? -1 : navTodo.indexOf('\n    fun ', iA + 10);
    const atras = iA < 0 ? '' : navTodo.slice(iA, fA < 0 ? undefined : fA);
    const encendido = /const val ATRAS_COMO_PESTANAS = true/.test(navTodo);
    ok('«atrás» como en las pestañas' + (encendido ? '' : ' (ATRAS_COMO_PESTANAS en false: comportamiento de la v425)') +
      ': en Cartera (atrás y la flecha ←), Mensajes y Ajustes va a Hoy por la barra (como tocar Hoy) y en Hoy pregunta «¿Salir de Convenios?» y Continuar cierra la app entera; con WebView, lo de siempre' +
      '; en Clientes Gala (v433) atrás en una lista vuelve al inicio y en el inicio va a Hoy' +
      '; en Hoy Gala (v434) atrás en una zona o en la ruta del banco vuelve al tablero y en el tablero pregunta',
      /^fun atrasAHoy\(activity: Activity\): Boolean \{\s*if \(!ATRAS_COMO_PESTANAS \|\| !ArranqueNativo\.sinJs\(\)\) return false/.test(atras) &&
      /if \(yaSeVa\(activity\)\) return true/.test(atras) &&
      /nav\.selectedItemId = R\.id\.shTabHoy/.test(atras) &&
      /if \(zonaActivaEnModoZona != null\) \{ volverAMosaico\(\); return \}\s*if \(ShellNav\.atrasAHoy\(this@CarteraSheet\)\) return\s*isEnabled = false/.test(car) &&
      // v433: con Gala.CLIENTES la pantalla es la de Gala y su propio atrás.
      /if \(gala\?\.atras\(\) == true\) return\s*if \(ShellNav\.atrasAHoy\(this@CarteraSheet\)\) return\s*isEnabled = false/.test(car) &&
      /toolbar\.setNavigationOnClickListener \{ if \(!ShellNav\.atrasAHoy\(this@CarteraSheet\)\) finish\(\) \}/.test(car) &&
      !/toolbar\.setNavigationOnClickListener \{ finish\(\) \}/.test(car) &&
      /onBackPressedDispatcher\.addCallback\(this, object : (androidx\.activity\.)?OnBackPressedCallback\(true\) \{\s*override fun handleOnBackPressed\(\) \{\s*if \(ShellNav\.atrasAHoy\(this@AjustesSheet\)\) return\s*isEnabled = false/.test(aj) &&
      /if \(adaptador\.cerrarZona\(\)\) return\s*if \(ShellNav\.ATRAS_COMO_PESTANAS && ArranqueNativo\.sinJs\(\)\) \{\s*preguntarSalir\(\)\s*return\s*\}/.test(hoy) &&
      // v434: con Gala.HOY la pantalla es la de Gala y su propio atrás.
      /if \(gala\?\.atras\(\) == true\) return\s*if \(ShellNav\.ATRAS_COMO_PESTANAS && ArranqueNativo\.sinJs\(\)\) \{\s*preguntarSalir\(\)\s*return\s*\}/.test(hoy) &&
      /private fun preguntarSalir\(\) \{[\s\S]{0,300}setMessage\("¿Salir de Convenios\?"\)\s*\.setPositiveButton\("Continuar"\) \{ _, _ ->[\s\S]{0,120}finishAffinity\(\)/.test(hoy));
  }

  {
    // v427: «envié un mensaje y se regresó a Hoy». El oyente «arranqueNativo»
    // de clientes (entrar() sin cartera) nunca se suelta: cada cambio de
    // clientes abría Hoy encima de lo que se veía. Solo vale mientras se
    // espera la cartera.
    const a = arr.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    ok('el oyente de clientes de entrar() solo abre Hoy mientras se espera la cartera (enviar un mensaje o cobrar ya no te regresa a Hoy)',
      /esperandoCartera = true\s*FirebaseNativeBridge\.alCambiarNodo\("clientes", "arranqueNativo"\) \{\s*ShellNav\.enPrincipal \{\s*if \(!esperandoCartera \|\| !dentro \|\| HoySheet\.yaEstaAbierta\(\)\) return@enPrincipal\s*val a = ShellNav\.activityVisible\(\) \?: act\s*if \(abrirHoy\(a\)\)/.test(a) &&
      /val ok = HoyDirecto\.intentar\(act\)\s*if \(ok\) \{\s*esperandoCartera = false/.test(a) &&
      /private fun reiniciarParaMainNueva\(\) \{[\s\S]{0,600}esperandoCartera = false/.test(a) &&
      /fun fueraDeSesion\(\) \{[\s\S]{0,200}esperandoCartera = false/.test(a));
  }

  const pantallas = ['HoySheet.kt', 'CarteraSheet.kt', 'AjustesSheet.kt', 'AjustesPanelSheet.kt', 'MensajeSheet.kt', 'PanelPendientesSheet.kt', 'PendientesClienteSheet.kt'];
  const sinRelanzar = pantallas.filter(a => !/super\.onCreate\(savedInstanceState\)\n[^\n]*\n\s*if \(ArranqueNativo\.relanzarSiRestauradaSinApp\(this, savedInstanceState\)\) return/.test(de(a)));
  ok(`las ${pantallas.length} pantallas de nivel superior relanzan la app si Android las restaura sin MainActivity (sin plugins ni sesión)`,
    sinRelanzar.length === 0 && /mainNacio = true/.test(arr), 'sin el enganche: ' + sinRelanzar.join(', '));

  const html = www['index.html'] || '';
  const primerScript = (html.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
  ok('el candado: si index.html llegara a cargarse sin WebView, su PRIMER <script> se detiene (window.ConvauArranque → window.stop)',
    /wv\.addJavascriptInterface\(CandadoSinWebView\(\), "ConvauArranque"\)/.test(arr) &&
    /window\.ConvauArranque[\s\S]{0,200}sinWebView\(\)[\s\S]{0,200}window\.stop\(\)/.test(primerScript));

  // 3. Compuertas
  const compuertas = [
    ['EspejoHoy.kt', /fun compuertaCerrada\(\): String\? = when \{[\s\S]{0,300}ArranqueNativo\.sinJs\(\) -> null/],
    ['EspejoCartera.kt', /fun compuertaCerrada\(\): String\? \{[\s\S]{0,200}if \(ArranqueNativo\.sinJs\(\)\) return null/],
    ['EspejoPendientes.kt', /fun compuerta\(p: Pieza\): String\? \{[\s\S]{0,200}if \(ArranqueNativo\.sinJs\(\)\) return if \(hayDatos\(\)\) null/],
    ['FichaDirecta.kt', /fun compuertaCerrada\(\): String\? \{[\s\S]{0,200}if \(ArranqueNativo\.sinJs\(\)\) return null/],
    ['FichaCompleta.kt', /fun compuertaPendientes\(\): String\? \{[\s\S]{0,200}if \(ArranqueNativo\.sinJs\(\)\) return null/],
    ['FichaCompleta.kt', /fun compuertaFotos\(\): String\? \{\s*if \(ArranqueNativo\.sinJs\(\)\) return null/],
  ];
  const cerradas = compuertas.filter(([a, re]) => !re.test(de(a))).map(([a]) => a);
  ok(`las ${compuertas.length} compuertas de espejo se abren sin JS`, cerradas.length === 0, 'sin abrir: ' + cerradas.join(', '));

  // 4. Traza.emitir
  ok('Traza.emitir no intenta avisar a JS sin WebView (lo anota como sinJs/…)',
    /if \(ArranqueNativo\.sinJs\(\)\) \{\s*anota\("sinJs\/\$evento", SIN_OYENTE\)\s*return SIN_OYENTE/.test(de('Traza.kt')));

  // 5. Enganches entre piezas
  const eng = [
    ['NativeSheetPlugin.kt', /ArranqueNativo\.abrirNuevoCliente = \{ act -> FormularioNativo\.abrirNuevo\(act\) \}/, 'nuevo cliente del atajo'],
    ['LoginSheetPlugin.kt', /AjustesNativos\.cambiarMiContrasena = /, 'Mi cuenta → LoginNativo'],
    ['LoginSheetPlugin.kt', /AjustesNativos\.correoDeLaSesion = /, 'correo de la sesión'],
    ['LoginSheetPlugin.kt', /AjustesNativos\.cambiarDeGestor = /, 'cambiar de gestor'],
  ];
  const vacios = eng.filter(([a, re]) => !re.test(de(a))).map(x => x[2]);
  // En código, no en un comentario (el de AjustesNativos trae el ejemplo).
  const mensajeEnganchado = Object.values(kt).some(t => /^\s*AjustesNativos\.abrirMensajeLibre = /m.test(t));
  ok('los enganches entre piezas están llenos (nuevo cliente, Mi cuenta, correo, cambiar de gestor, mensaje libre)',
    vacios.length === 0 && mensajeEnganchado, 'vacíos: ' + [...vacios, ...(mensajeEnganchado ? [] : ['mensaje libre'])].join(', '));

  // 6. v428 · La búsqueda de Cartera: el interruptor vale igual en Kotlin
  // (lo que se pinta sin WebView) y en index.html (lo que manda JS y
  // compara el espejo en el primer arranque). Apagado de un solo lado, la
  // misma búsqueda daría listas distintas y el CI seguiría en verde: las
  // JUnit pasan la regla a mano.
  const enKt = (de('CarteraContrato.kt').match(/^\s*const val BUSQUEDA_POR_PALABRAS = (true|false)\s*$/m) || [])[1];
  const enJs = (html.match(/^\s*const _BUSQUEDA_POR_PALABRAS = (true|false);/m) || [])[1];
  ok(`la búsqueda de Cartera va por la misma regla en Kotlin y en JS (BUSQUEDA_POR_PALABRAS = ${enKt} · _BUSQUEDA_POR_PALABRAS = ${enJs}) (v428)`,
    enKt !== undefined && enKt === enJs, 'falta una de las dos líneas o valen distinto');
  return r;
}

const base = comprobar(KT, WWW, YML);
for (const h of base.hechos) console.log('  ✓ ' + h);
for (const f of base.fallos) console.log('  ✗ ' + f);

// ════════════════════════════════════════════════════════════════════
// PRUEBAS NEGATIVAS: cada clase de fallo, plantada, sale roja
// ════════════════════════════════════════════════════════════════════
const quitar = (fuentes, nombre, re, por = '') => {
  const k = Object.keys(fuentes).find(x => x.endsWith('/' + nombre) || x === nombre);
  return { ...fuentes, [k]: fuentes[k].replace(re, por) };
};
const negativas = [
  ['un oyente nuevo sin clasificar', () => comprobar(KT, { ...WWW, 'nuevo.js': "X.addListener('eventoNuevo', ()=>{})" }, YML)],
  ['la compuerta de Hoy sin su línea de sinJs', () => comprobar(quitar(KT, 'EspejoHoy.kt', /ArranqueNativo\.sinJs\(\) -> null/), WWW, YML)],
  ['Hoy pidiendo datos a JS sin repintar él', () => comprobar(quitar(KT, 'HoySheet.kt', /if \(ArranqueNativo\.sinJs\(\)\)/, 'if (false)'), WWW, YML)],
  ['Traza.emitir intentando avisar a JS', () => comprobar(quitar(KT, 'Traza.kt', /if \(ArranqueNativo\.sinJs\(\)\) \{/, 'if (false) {'), WWW, YML)],
  ['el workflow sin el enganche de MainActivity', () => comprobar(KT, WWW, YML.replace(/ArranqueNativo\.INSTANCE\.alCrearMain\(this\)/, ''))],
  ['la barra avisando a JS sin WebView (v419)', () => comprobar(quitar(KT, 'ShellNav.kt', /if \(!sinJs\) ShellPlugin\.emitirNavegar/, 'ShellPlugin.emitirNavegar'), WWW, YML)],
  ['Traza.explicar sin su línea de sinJs', () => comprobar(quitar(KT, 'Traza.kt', /estado == SIN_OYENTE && ArranqueNativo\.sinJs\(\) -> SIN_WEBVIEW_TEXTO\n/), WWW, YML)],
  ['una MainActivity nueva con el estado de la anterior (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /\} else \{\s*reiniciarParaMainNueva\(\)/, '} else {'), WWW, YML)],
  ['la marca del intent sin leer antes de la salida temprana (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /val porIntent = llegoIntent\s*llegoIntent = false/, 'val porIntent = false'), WWW, YML)],
  ['la vuelta a Hoy que no se suelta cuando Hoy vuelve al frente (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', / && a is HoySheet\)/, ')'), WWW, YML)],
  ['la vuelta lanzando sobre una Hoy que Android está cerrando (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /if \(HoySheet\.hayInstancia\(\)\) \{/, 'if (HoySheet.yaEstaAbierta()) {'), WWW, YML)],
  ['el intent marcado pero sin decidir volver en vez de cerrar (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /if \(porIntent && hoyAbierta > 0 && !reabrirPendiente\) \{/, 'if (false) {'), WWW, YML)],
  ['la vuelta armada sin lanzar volverAHoy (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /Handler\(Looper\.getMainLooper\(\)\)\.post \{ volverAHoy\("MainActivity al frente", true\) \}/, 'Unit'), WWW, YML)],
  ['la Hoy vieja destruida sin retomar la vuelta (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /Handler\(Looper\.getMainLooper\(\)\)\.post \{ volverAHoy\("se cerró \$cual", true\) \}/, 'Unit'), WWW, YML)],
  ['la recreación por configuración tratada como MainActivity nueva (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /\{\s*mainRelanzada = true/, '{'), WWW, YML)],
  ['el arreglo puesto solo en un comentario (v425)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /(fun fueraDeSesion\(\) \{[\s\S]{0,1200}?)hoyAbierta = 0/, '$1// hoyAbierta = 0'), WWW, YML)],
  ['atrás en Cartera sin ir a Hoy (v426)', () => comprobar(quitar(KT, 'CarteraSheet.kt', /if \(ShellNav\.atrasAHoy\(this@CarteraSheet\)\) return\s*/), WWW, YML)],
  // v433: CarteraSheet tiene dos «atrás» (el de Gala y el de la v432); cada uno, su negativa.
  ['atrás en la Cartera de la v432 sin ir a Hoy (v426)', () => comprobar(quitar(KT, 'CarteraSheet.kt', /(volverAMosaico\(\); return \}[\s\S]*?)if \(ShellNav\.atrasAHoy\(this@CarteraSheet\)\) return\s*/, '$1'), WWW, YML)],
  ['atrás en Clientes Gala sin volver al inicio (v433)', () => comprobar(quitar(KT, 'CarteraSheet.kt', /if \(gala\?\.atras\(\) == true\) return\s*/), WWW, YML)],
  ['atrás en Ajustes sin ir a Hoy (v426)', () => comprobar(quitar(KT, 'AjustesSheet.kt', /if \(ShellNav\.atrasAHoy\(this@AjustesSheet\)\) return\s*/), WWW, YML)],
  // v434: HoySheet también tiene dos «atrás» (el de Gala y el de la v432).
  ['atrás en Hoy Gala sin volver al tablero (v434)', () => comprobar(quitar(KT, 'HoySheet.kt', /if \(gala\?\.atras\(\) == true\) return\s*/), WWW, YML)],
  ['atrás en el tablero de Hoy Gala sale sin preguntar (v434)', () => comprobar(quitar(KT, 'HoySheet.kt', /(if \(gala\?\.atras\(\) == true\) return\s*if \(ShellNav\.ATRAS_COMO_PESTANAS && ArranqueNativo\.sinJs\(\)\) \{\s*)preguntarSalir\(\)/, '$1finish()'), WWW, YML)],
  ['atrás en Hoy sale sin preguntar (v426)', () => comprobar(quitar(KT, 'HoySheet.kt', /preguntarSalir\(\)\s*return/, 'finish()\n                    return'), WWW, YML)],
  ['atrás a Hoy sin mover la barra (v426)', () => comprobar(quitar(KT, 'ShellNav.kt', /nav\.selectedItemId = R\.id\.shTabHoy/, 'Unit'), WWW, YML)],
  ['atrás a Hoy también con WebView (v426)', () => comprobar(quitar(KT, 'ShellNav.kt', /if \(!ATRAS_COMO_PESTANAS \|\| !ArranqueNativo\.sinJs\(\)\) return false/, 'if (!ATRAS_COMO_PESTANAS) return false'), WWW, YML)],
  ['la flecha de Cartera sin ir a Hoy (v426)', () => comprobar(quitar(KT, 'CarteraSheet.kt', /\{ if \(!ShellNav\.atrasAHoy\(this@CarteraSheet\)\) finish\(\) \}/, '{ finish() }'), WWW, YML)],
  ['el atrás de Ajustes que nace apagado (v426)', () => comprobar(quitar(KT, 'AjustesSheet.kt', /androidx\.activity\.OnBackPressedCallback\(true\)/, 'androidx.activity.OnBackPressedCallback(false)'), WWW, YML)],
  ['el atrás de Ajustes sin registrar (v426)', () => comprobar(quitar(KT, 'AjustesSheet.kt', /onBackPressedDispatcher\.addCallback\(this, /, 'val sinRegistrar = ('), WWW, YML)],
  ['Continuar que solo cierra Hoy (v426)', () => comprobar(quitar(KT, 'HoySheet.kt', /finishAffinity\(\)/, 'finish()'), WWW, YML)],
  ['el arreglo de atrás puesto solo en un comentario de bloque (v426)', () => comprobar(quitar(KT, 'ShellNav.kt', /nav\.selectedItemId = R\.id\.shTabHoy/, '/* nav.selectedItemId = R.id.shTabHoy */'), WWW, YML)],
  ['el oyente de clientes abriendo Hoy en cualquier cambio (v427)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /if \(!esperandoCartera \|\| !dentro/, 'if (!dentro'), WWW, YML)],
  ['la espera de la cartera que no se apaga al abrir Hoy (v427)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /if \(ok\) \{\s*(\/\/[^\n]*\s*)*esperandoCartera = false/, 'if (ok) {'), WWW, YML)],
  ['el oyente abriendo Hoy sin pasar por abrirHoy (v427)', () => comprobar(quitar(KT, 'ArranqueNativo.kt', /if \(abrirHoy\(a\)\) Traza\.anota\([^)]*\)/, 'HoyDirecto.intentar(a)'), WWW, YML)],
  ['el interruptor de la búsqueda apagado solo en Kotlin (v428)', () => comprobar(quitar(KT, 'CarteraContrato.kt', /const val BUSQUEDA_POR_PALABRAS = true/, 'const val BUSQUEDA_POR_PALABRAS = false'), WWW, YML)],
  ['el interruptor de la búsqueda apagado solo en JS (v428)', () => comprobar(KT, { ...WWW, 'index.html': WWW['index.html'].replace(/const _BUSQUEDA_POR_PALABRAS = true;/, 'const _BUSQUEDA_POR_PALABRAS = false;') }, YML)],
  ['el interruptor de la búsqueda puesto solo en un comentario (v428)', () => comprobar(quitar(KT, 'CarteraContrato.kt', /const val BUSQUEDA_POR_PALABRAS = true/, '// const val BUSQUEDA_POR_PALABRAS = true'), WWW, YML)],
  ['el login sin llenar la sesión del arranque', () => comprobar(quitar(KT, 'LoginSheetPlugin.kt', /ArranqueNativo\.sesion = /, 'val x = '), WWW, YML)],
];
const negOk = [], negMal = [];
for (const [que, fn] of negativas) (fn().fallos.length > 0 ? negOk : negMal).push(que);
if (negMal.length) console.log('  ✗ pruebas negativas que NO salieron rojas: ' + negMal.join(' · '));
else console.log(`  ✓ ${negOk.length} pruebas negativas salen rojas (${negOk.join(' · ')})`);

const fallos = base.fallos.length + negMal.length;
console.log('\n════ comprobaciones: ' + (base.hechos.length + base.fallos.length + 1) + ' · PROBLEMAS: ' + fallos + ' ════\n');
process.exit(fallos ? 1 : 0);
