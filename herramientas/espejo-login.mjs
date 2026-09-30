#!/usr/bin/env node
/**
 * espejo-login.mjs — el login que hace Kotlin, contra el de JS (v419)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * Con LoginNativo.PURO el login lo hace Kotlin (native-plugins/login/
 * LoginNativo.kt + nucleo/LoginReglas.kt). Kotlin no se puede ejecutar
 * aquí, así que este archivo:
 *
 *   1. TRANSCRIBE LoginReglas (sondeo, desempate, _fijarGestor con su bolsa
 *      JSON, semilla de la firma, textos de error, recuperar y cambiar la
 *      contraseña) y el orden en que LoginNativo.entrar lo usa.
 *   2. EJECUTA lo REAL de www/index.html —recortado, no copiado— en un `vm`
 *      con reloj virtual, localStorage, DOM y red simulados:
 *        · _entrarSinSelector + su doLogin (sondeo a las carteras con
 *          fetch/AbortController, vigilante de 12 s, desempate por el
 *          selector, _fijarGestor, ultimoGestor) y la semilla de la firma;
 *        · el doLogin de abajo del await (gestor fijo);
 *        · recuperarContrasena y _ajPasswordCambiar;
 *        · y el camino NUEVO con JS: la receptora de 'sesionNativa' de
 *          _entrarSinSelector (window._loginNativoEntrega), que tiene que
 *          dejar localStorage IDÉNTICO al doLogin de la v418.
 *   3. Los compara sobre miles de casos al azar con las trampas: firmas con
 *      comillas, barras, `</`, saltos de línea, NBSP, BOM y emoji; bolsas
 *      rotas, con números, arreglos, claves "0" o "gestorActivo"; correos
 *      con espacios raros; carteras que no contestan, que revientan, que
 *      aceptan la misma cuenta dos veces; ultimoGestor viejo o vacío.
 *   4. Pruebas NEGATIVAS (mutaciones plantadas en la transcripción) que
 *      tienen que salir rojas, y el cableado en el código de verdad.
 *
 * v421 · LOS FALLOS DE JS QUE SE CORRIGIERON (y lo que ahora lo exige):
 *   · el vigilante de 12 s no detenía doLogin: si la cartera contestaba
 *     tarde, JS fijaba el gestor por detrás de la hoja que ya enseñaba el
 *     error. Ahora el intento se da por perdido (como Kotlin): en esos
 *     casos se deja correr el reloj 40 s y se exige que JS NO haya fijado
 *     nada (localStorage intacto, sin sesión ni selector).
 *   · «Cambiar de gestor» borraba gestorActivo antes del login siguiente y
 *     _fijarGestor no veía al anterior (firma heredada, memoria sin
 *     limpiar); el avance de envío (smsProgreso_) no se borraba. Ahora el
 *     anterior es ultimoGestor: la negativa `previoSinUltimo` planta lo de
 *     antes y los casos fijos `trasCambiarDeGestor` / `mismoTrasCambiar`.
 *   · «¿Olvidaste tu contraseña?» por JS era mudo: la hoja lee #login-error
 *     (recuperarPorJs); lo comprueba el cableado.
 *
 * Uso:  node herramientas/espejo-login.mjs
 *       node herramientas/espejo-login.mjs --junit-kotlin   (LoginReglasTest.kt)
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'LoginReglasTest.kt');
const leer = r => readFileSync(join(RAIZ, r), 'utf8');
const html = leer('www/index.html');
const KT_REGLAS = leer('native-plugins/nucleo/java/mx/controla/convau/LoginReglas.kt');
const KT_NATIVO = leer('native-plugins/login/java/mx/controla/convau/LoginNativo.kt');
const KT_HOJA = leer('native-plugins/login/java/mx/controla/convau/LoginSheet.kt');
const KT_PLUGIN = leer('native-plugins/login/java/mx/controla/convau/LoginSheetPlugin.kt');
const KT_PUENTE = leer('native-plugins/firebase/java/mx/controla/convau/FirebaseNativeBridge.kt');
const JS_PREFS = leer('www/prefs-nativas.js');

function recortar(inicio, fuente = html) {
  const i = fuente.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let k = fuente.indexOf('{', i), prof = 0;
  const pila = [];
  for (; k < fuente.length; k++) {
    const c = fuente[k], s = fuente[k + 1];
    if (pila.length && pila[pila.length - 1] !== '{') {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push('{'); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = fuente.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = fuente.indexOf('*/', k) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); continue; }
    if (c === '{') { prof++; pila.push('{'); }
    else if (c === '}') { prof--; pila.pop(); if (prof === 0) break; }
  }
  return fuente.slice(i, k + 1);
}
const exigir = (re, que) => { const m = html.match(re); if (!m) throw new Error('no se encontró ' + que); return m[0]; };

const SRC = {
  config: exigir(/const firebaseConfig = \{[\s\S]*?\n\};/, 'firebaseConfig'),
  gestores: exigir(/const GESTORES = \[[\s\S]*?\n\];/, 'GESTORES'),
  ajustes: exigir(/const AJUSTES_POR_GESTOR = \[[^\]]*\];/, 'AJUSTES_POR_GESTOR'),
  gestorActivo: recortar('function _gestorActivo(){'),
  fijar: recortar('function _fijarGestor(id){'),
  sondear: recortar('async function _sondearGestores(ids, correo, pass){'),
  entrarSin: recortar('function _entrarSinSelector(){'),
  adoptar: recortar('function _adoptarPrefsNativas(lista){'),
  limpiar: recortar('function _limpiarCarteraAnterior(previo, id, cambio){'),
  credNat: recortar('async function _credencialesNativas(id){'),
  sinCred: exigir(/const _LOGIN_NATIVO_SIN_CREDENCIALES = '[^']*';/, '_LOGIN_NATIVO_SIN_CREDENCIALES'),
  semilla: exigir(/if\(!\(localStorage\.getItem\('nombreGestor'\)\|\|''\)\.trim\(\)\)\{\n\s*localStorage\.setItem\('nombreGestor', _gsel\.nombre\);\n\}/, 'la semilla de la firma'),
  doLoginFijo: recortar('window.doLogin=async function(){'),
  recuperar: recortar('window.recuperarContrasena=async function(){'),
  pwd: recortar('async function _ajPasswordCambiar(v){'),
};

// Los gestores reales (id, apiKey, nombre, talón), en el orden de GESTORES.
const GS = (() => {
  const c = vm.createContext({});
  vm.runInContext(SRC.config + '\n' + SRC.gestores + '\nglobalThis.__g = GESTORES.map(g => ({id:g.id, apiKey:(g.config&&g.config.apiKey)||"", nombre:g.nombre, num:g.num}));', c);
  return JSON.parse(JSON.stringify(c.__g));
})();
const IDS = GS.map(g => g.id);
const LLAVE = Object.fromEntries(GS.map(g => [g.id, g.apiKey]));

// PrefsNativas.esNativa, con las listas de www/prefs-nativas.js.
const EXACTAS = JSON.parse((JS_PREFS.match(/var EXACTAS = (\[[\s\S]*?\]);/) || [])[1].replace(/'/g, '"'));
const PREFIJOS_NAT = JSON.parse((JS_PREFS.match(/var PREFIJOS = (\[[\s\S]*?\]);/) || [])[1].replace(/'/g, '"'));
const esNativa = k => EXACTAS.includes(k) || PREFIJOS_NAT.some(p => k.startsWith(p));

// ════════════════════════════════════════════════════════════════════
// LADO KOTLIN — LoginReglas.kt, transcrito
// ════════════════════════════════════════════════════════════════════
const MUT = { hubloRedTodos: false, escaparBarra: false, restaurarSinGuardar: false, sinPrimeraRonda: false, recuperarPrioridad: false, cambioLargoCodePoints: false,
  previoSinUltimo: false };
const K = {
  CREDENCIAL: 'Correo o contrasena incorrectos.',
  SIN_RED: 'Sin conexion. No se pudo verificar la cuenta.',
  NO_CONFIGURADA: 'Esa cartera no esta configurada.',
  SESION_NO_ABRIO: 'La cuenta es correcta pero no se pudo abrir la sesion. Revisa la conexion.',
  PASO_SONDEO: 'preguntando a las carteras',
  PASO_SESION: 'abriendo la sesion de Firebase',
  EMPATE: 'Esa cuenta existe en mas de una cartera. ¿A cual entras?',
  AJUSTES: ['nombreGestor', 'telGestor', 'telControlaMx'],
  PREF_CARTERA: ['iaHistorial:', 'iaPrevMsg:', 'iaVar:', 'sms:', 'smsProgreso_', 'contacto'],
  PREF_MEMORIA: ['iaHistorial:', 'iaPrevMsg:', 'iaVar:'],
  RECUPERAR_SIN_CORREO: 'Escribe tu correo arriba y vuelve a tocar "¿Olvidaste tu contraseña?".',
  CAMBIANDO: 'Cambiando…',
  CAMBIADA: 'Contraseña cambiada. Úsala la próxima vez que entres.',
};
const k_sinRespuesta = (paso, ms) => 'Se quedo en: ' + paso + '. Sin respuesta en ' + Math.round(ms / 1000) + ' s.';
const k_candidatos = (ids, gs) => gs.filter(g => ids.includes(g.id) && g.apiKey.length > 0);
const k_primeraRonda = (ultimo, gs) => (!MUT.sinPrimeraRonda && ultimo != null && ultimo !== '' && gs.some(g => g.id === ultimo)) ? [ultimo] : null;
const k_todos = gs => gs.map(g => g.id);
const k_ronda = partes => ({ aceptaron: partes.filter(p => p.acepto).map(p => p.id), hubloRed: MUT.hubloRedTodos ? (partes.length > 0 && partes.every(p => p.hubloRed)) : partes.some(p => p.hubloRed) });
const K_SIN_PREGUNTAR = { aceptaron: [], hubloRed: true };
function k_decidir(r) {
  if (!r.aceptaron.length) return { falla: r.hubloRed ? K.CREDENCIAL : K.SIN_RED };
  if (r.aceptaron.length === 1) return { entra: r.aceptaron[0] };
  return { empate: r.aceptaron };
}
const k_opcionesEmpate = (ids, gs) => gs.filter(g => ids.includes(g.id));
const k_urlSondeo = llave => 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + llave;
function k_jsonTexto(s) {
  let o = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s.charCodeAt(i);
    if (c === '"') o += '\\"';
    else if (c === '\\') o += '\\\\';
    else if (c === '\b') o += '\\b';
    else if (c === '\f') o += '\\f';
    else if (c === '\n') o += '\\n';
    else if (c === '\r') o += '\\r';
    else if (c === '\t') o += '\\t';
    else if (n < 0x20) o += '\\u' + n.toString(16).padStart(4, '0');
    else if (MUT.escaparBarra && c === '/') o += '\\/';
    else if (n >= 0xD800 && n <= 0xDBFF && i + 1 < s.length && s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) { o += c + s[i + 1]; i++; }
    else if (n >= 0xD800 && n <= 0xDFFF) o += '\\u' + n.toString(16).padStart(4, '0');
    else o += c;
  }
  return o + '"';
}
const k_cuerpoSondeo = (correo, pass) => '{"email":' + k_jsonTexto(correo) + ',"password":' + k_jsonTexto(pass) + ',"returnSecureToken":true}';
// Kotlin String.trim(): Char.isWhitespace = Character.isWhitespace || isSpaceChar.
const k_esEspacioKotlin = c => { const n = c.charCodeAt(0); return (n >= 9 && n <= 13) || (n >= 0x1C && n <= 0x20) || /[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/.test(c); };
function k_trimKotlin(s) { let i = 0, j = s.length; while (i < j && k_esEspacioKotlin(s[i])) i++; while (j > i && k_esEspacioKotlin(s[j - 1])) j--; return s.slice(i, j); }
const k_correoDeCampo = t => k_trimKotlin(t).trim();   // Escrituras.recortarJs = String.prototype.trim (espejo-escrituras)

// JSON.parse estricto (LoginReglas.jsonLeer / Lector), transcrito.
function k_jsonLeer(s) {
  let i = 0;
  const fallar = q => { throw new SyntaxError('JSON: ' + q + ' en ' + i); };
  const espacio = () => { while (i < s.length && (s[i] === ' ' || s[i] === '\t' || s[i] === '\n' || s[i] === '\r')) i++; };
  function valor() {
    if (i >= s.length) fallar('se acabó');
    const c = s[i];
    if (c === '{') return objeto();
    if (c === '[') return arreglo();
    if (c === '"') return texto();
    if (c === 't') return literal('true', true);
    if (c === 'f') return literal('false', false);
    if (c === 'n') return literal('null', null);
    return numero();
  }
  function literal(lit, v) { if (!s.startsWith(lit, i)) fallar('literal'); i += lit.length; return v; }
  function objeto() {
    i++; const m = new Map(); espacio();
    if (i < s.length && s[i] === '}') { i++; return m; }
    for (;;) {
      espacio(); if (i >= s.length || s[i] !== '"') fallar('clave');
      const k = texto(); espacio();
      if (i >= s.length || s[i] !== ':') fallar('dos puntos');
      i++; espacio(); m.set(k, valor()); espacio();
      if (i >= s.length) fallar('objeto sin cerrar');
      if (s[i] === ',') { i++; continue; }
      if (s[i] === '}') { i++; return m; }
      fallar('objeto');
    }
  }
  function arreglo() {
    i++; const a = []; espacio();
    if (i < s.length && s[i] === ']') { i++; return a; }
    for (;;) {
      espacio(); a.push(valor()); espacio();
      if (i >= s.length) fallar('arreglo sin cerrar');
      if (s[i] === ',') { i++; continue; }
      if (s[i] === ']') { i++; return a; }
      fallar('arreglo');
    }
  }
  function texto() {
    i++; let o = '';
    for (;;) {
      if (i >= s.length) fallar('texto sin cerrar');
      const c = s[i];
      if (c === '"') { i++; return o; }
      if (c === '\\') {
        if (i + 1 >= s.length) fallar('escape');
        const e = s[i + 1];
        if (e === '"' || e === '\\' || e === '/') { o += e; i += 2; }
        else if (e === 'b') { o += '\b'; i += 2; }
        else if (e === 'f') { o += '\f'; i += 2; }
        else if (e === 'n') { o += '\n'; i += 2; }
        else if (e === 'r') { o += '\r'; i += 2; }
        else if (e === 't') { o += '\t'; i += 2; }
        else if (e === 'u') {
          if (i + 6 > s.length) fallar('\\u corto');
          const h = s.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(h)) fallar('\\u');
          o += String.fromCharCode(parseInt(h, 16)); i += 6;
        } else fallar('escape');
      } else if (c.charCodeAt(0) < 0x20) fallar('control');
      else { o += c; i++; }
    }
  }
  function numero() {
    const m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(s.slice(i));
    if (!m) fallar('número');
    i += m[0].length; return Number(m[0]);
  }
  espacio(); const v = valor(); espacio();
  if (i !== s.length) fallar('sobra texto');
  return v;
}
function k_textoJs(v) {   // Escrituras.textoJs (null = undefined)
  if (v === null || v === undefined) return 'undefined';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return String(v);   // Escrituras.numeroJs (espejo-escrituras)
  if (v instanceof Map) return '[object Object]';
  if (Array.isArray(v)) return v.map(x => x == null ? '' : k_textoJs(x)).join(',');
  return String(v);
}
const k_textoDeValor = v => v === null ? 'null' : k_textoJs(v);
const k_esIndice = k => /^(0|[1-9][0-9]{0,9})$/.test(k) && Number(k) <= 4294967294;
function k_entradasBolsa(texto) {
  let v;
  try { v = k_jsonLeer(texto == null || texto === '' ? '{}' : texto); } catch (e) { return null; }
  if (v === null) return null;
  if (v instanceof Map) {
    const claves = [...v.keys()];
    const ind = claves.filter(k_esIndice).sort((a, b) => Number(a) - Number(b));
    const resto = claves.filter(k => !k_esIndice(k));
    return [...ind, ...resto].map(k => [k, k_textoDeValor(v.get(k))]);
  }
  if (Array.isArray(v)) return v.map((x, i) => [String(i), k_textoDeValor(x)]);
  if (typeof v === 'string') return [...Array(v.length).keys()].map(i => [String(i), v[i]]);
  return [];
}
const k_jsonObjetoDeTextos = pares => '{' + pares.map(([k, v]) => k_jsonTexto(k) + ':' + k_jsonTexto(v)).join(',') + '}';
const k_semillaFirma = (actual, nombre) => ((actual == null ? '' : actual).trim() === '') ? nombre : null;
/** LoginReglas.fijarGestor: {ok, previo, cambio, escrituras:[[k,v|null]]}. */
function k_fijarGestor(id, gs, leerLs) {
  const g = gs.find(x => x.id === id && x.apiKey.length > 0);
  if (!g) return { ok: false, previo: null, cambio: false, escrituras: [] };
  const vista = new Map(), escr = [];
  const ver = k => vista.has(k) ? vista.get(k) : leerLs(k);
  const poner = (k, v) => { vista.set(k, v); escr.push([k, v]); };
  // v421: sin gestorActivo (se borró al «Cambiar de gestor»), el anterior es ultimoGestor.
  const activo = ver('gestorActivo');
  const previo = MUT.previoSinUltimo ? activo : ((activo != null && activo !== '') ? activo : ver('ultimoGestor'));
  const cambio = previo != null && previo !== '' && (previo !== id || (!MUT.previoSinUltimo && (activo == null || activo === '')));
  if (cambio) {
    const bolsa = [];
    for (const k of K.AJUSTES) { const v = ver(k); if (v != null) bolsa.push([k, v]); }
    if (!MUT.restaurarSinGuardar) poner('ajustes:' + previo, k_jsonObjetoDeTextos(bolsa));
    for (const k of K.AJUSTES) poner(k, null);
  }
  poner('gestorActivo', id);
  const ent = k_entradasBolsa(ver('ajustes:' + id));
  if (ent != null) for (const [k, v] of ent) poner(k, v);
  poner('ultimoGestor', id);
  const s = k_semillaFirma(ver('nombreGestor'), g.nombre);
  if (s != null) poner('nombreGestor', s);
  return { ok: true, previo, cambio, escrituras: escr };
}
const k_textoErrorEntrar = c => ({ 'auth/invalid-credential': 'Correo o contraseña incorrectos.', 'auth/user-not-found': 'Usuario no encontrado.', 'auth/wrong-password': 'Contraseña incorrecta.', 'auth/too-many-requests': 'Demasiados intentos. Espera un momento.' })[c] || 'Error al iniciar sesión.';
function k_codigoWeb(codigoAndroid, mensaje) {
  if (mensaje != null && mensaje.includes('INVALID_LOGIN_CREDENTIALS')) return 'auth/invalid-credential';
  if (codigoAndroid == null || codigoAndroid.trim() === '') return null;
  return 'auth/' + codigoAndroid.replace(/^ERROR_/, '').toLowerCase().replace(/_/g, '-');
}
function k_codigoRecuperar(hubloRed, mensaje) {
  if (!hubloRed) return 'auth/network-request-failed';
  const m = (mensaje == null ? '' : mensaje).split(' : ')[0].trim();
  return ({ EMAIL_NOT_FOUND: 'auth/user-not-found', INVALID_EMAIL: 'auth/invalid-email', TOO_MANY_ATTEMPTS_TRY_LATER: 'auth/too-many-requests', RESET_PASSWORD_EXCEED_LIMIT: 'auth/too-many-requests', MISSING_EMAIL: 'auth/missing-email' })[m] || 'auth/internal-error';
}
const k_textoErrorRecuperar = c => ({ 'auth/invalid-email': 'Ese correo no tiene un formato válido.', 'auth/user-not-found': 'No hay ninguna cuenta con ese correo.', 'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.' })[c] || 'No se pudo enviar el correo de recuperación.';
const k_enviada = email => ({ texto: `Te mandamos un correo a ${email} para restablecer tu contraseña. Revisa también la carpeta de spam.`, ok: true });
function k_resultadoRecuperar(email, codigos) {
  if (codigos.some(c => c === null)) return k_enviada(email);
  let c;
  if (!codigos.length) c = 'auth/internal-error';
  else if (MUT.recuperarPrioridad ? false : codigos.some(x => x === 'auth/invalid-email')) c = 'auth/invalid-email';
  else if (codigos.some(x => x === 'auth/too-many-requests')) c = 'auth/too-many-requests';
  else if (codigos.every(x => x === 'auth/user-not-found')) c = 'auth/user-not-found';
  else if (codigos.length === 1) c = codigos[0];
  else c = 'auth/internal-error';
  return { texto: k_textoErrorRecuperar(c), ok: false };
}
function k_validarCambio(haySesion, actual, nueva, repetir) {
  if (!haySesion) return 'Primero inicia sesión.';
  if (actual === '' || nueva === '' || repetir === '') return 'Llena los tres campos.';
  if (nueva !== repetir) return 'La contraseña nueva y su repetición no coinciden.';
  if ((MUT.cambioLargoCodePoints ? [...nueva].length : nueva.length) < 6) return 'La contraseña nueva debe tener al menos 6 caracteres.';
  if (nueva === actual) return 'La contraseña nueva es igual a la actual.';
  return null;
}
const k_textoErrorCambio = c => ({ 'auth/invalid-credential': 'La contraseña actual no es correcta.', 'auth/wrong-password': 'La contraseña actual no es correcta.', 'auth/weak-password': 'La contraseña nueva es demasiado débil.', 'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.' })[c] || 'No se pudo cambiar la contraseña.';

// ── LoginNativo.entrar sin gestor fijo, con una red simulada ──────────
const LAT = 30;
function k_entrarSinGestor(esc) {
  const gs = GS;
  const correo = k_correoDeCampo(k_trimKotlin(esc.correoCampo));   // la hoja recorta y LoginNativo aplica correoDeCampo
  const cuerpo = k_cuerpoSondeo(correo, esc.pass);
  const peticiones = [];
  let t = 0;
  const sondear = lista => {
    let dur = 0;
    const partes = lista.map(g => {
      peticiones.push([k_urlSondeo(g.apiKey), cuerpo]);
      const r = esc.red[g.id] || 'rechaza';
      if (r === 'muda') { dur = Math.max(dur, 8000); return { id: g.id, acepto: false, hubloRed: false }; }
      if (r === 'revienta') return { id: g.id, acepto: false, hubloRed: false };
      dur = Math.max(dur, LAT);
      return { id: g.id, acepto: r === 'acepta', hubloRed: true };
    });
    t += dur;
    return k_ronda(partes);
  };
  let res = K_SIN_PREGUNTAR;
  const primera = k_primeraRonda(esc.prefs.ultimoGestor ?? null, gs);
  if (primera != null) res = sondear(k_candidatos(primera, gs));
  if (!res.aceptaron.length) res = sondear(k_candidatos(k_todos(gs), gs));
  // tardia: lo que habría contestado la cartera DESPUÉS del vigilante (JS lo usaba hasta la v420).
  if (t >= 12000) return { mensaje: k_sinRespuesta(K.PASO_SONDEO, 12000), peticiones, vigilante: true, tardia: !k_decidir(res).falla };
  const d = k_decidir(res);
  if (d.falla) return { mensaje: d.falla, peticiones };
  let id = d.entra, opciones = null;
  if (d.empate) { opciones = k_opcionesEmpate(d.empate, gs).map(g => g.id); id = esc.eleccion(opciones); }
  const f = k_fijarGestor(id, gs, k => Object.prototype.hasOwnProperty.call(esc.prefs, k) ? esc.prefs[k] : null);
  if (!f.ok) return { mensaje: K.NO_CONFIGURADA, peticiones };
  return { id, opciones, peticiones, correo, fijado: f };
}
/** El localStorage que deja Kotlin: las escrituras y, si cambió de gestor, el borrado de _limpiarCarteraAnterior. */
function k_localStorageFinal(prefs, f, id) {
  const ls = { ...prefs };
  if (f.cambio) for (const k of Object.keys(ls)) if (K.PREF_CARTERA.some(p => k.startsWith(p))) delete ls[k];
  for (const [k, v] of f.escrituras) { if (v == null) delete ls[k]; else ls[k] = v; }
  return ls;
}

// ════════════════════════════════════════════════════════════════════
// LADO JS — lo real de index.html en un vm
// ════════════════════════════════════════════════════════════════════
const vaciar = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };
function crearReloj() {
  let ahora = 0, sec = 0;
  const timers = new Map();
  return {
    setTimeout(fn, ms) { const id = ++sec; timers.set(id, { t: ahora + Math.max(0, Number(ms) || 0), fn, id }); return id; },
    clearTimeout(id) { timers.delete(id); },
    ahora: () => ahora,
    async avanzar(hasta, parar) {
      for (;;) {
        await vaciar();
        if (parar && parar()) return;
        let prox = null;
        for (const x of timers.values()) if (x.t <= hasta && (!prox || x.t < prox.t || (x.t === prox.t && x.id < prox.id))) prox = x;
        if (!prox) { ahora = hasta; await vaciar(); return; }
        timers.delete(prox.id);
        ahora = prox.t;
        try { prox.fn(); } catch (e) { /* un timer que lanza no para el reloj */ }
      }
    },
  };
}
const ProtoAlmacen = Object.create(null);
Object.defineProperties(ProtoAlmacen, {
  getItem: { value(k) { k = String(k); return Object.prototype.hasOwnProperty.call(this, k) ? this[k] : null; } },
  setItem: { value(k, v) { Object.defineProperty(this, String(k), { value: String(v), writable: true, enumerable: true, configurable: true }); } },
  removeItem: { value(k) { delete this[String(k)]; } },
});
function crearAlmacen(ini) { const a = Object.create(ProtoAlmacen); for (const k of Object.keys(ini)) a.setItem(k, ini[k]); return a; }
const volcar = a => { const o = {}; for (const k of Object.keys(a).sort()) o[k] = a[k]; return o; };
function crearDom(errores) {
  const els = {};
  const clases = ini => { const s = new Set(ini || []); return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c) }; };
  const mk = id => {
    if (els[id]) return els[id];
    const e = { id, value: '', style: {}, classList: clases(), remove() {} };
    let texto = '';
    Object.defineProperty(e, 'textContent', { get: () => texto, set: v => { texto = String(v); if (id === 'login-error') errores.push(texto); } });
    return (els[id] = e);
  };
  return { getElementById: mk, querySelector: mk, body: { classList: clases(['is-nativo']) }, els };
}

/** Un contexto con _entrarSinSelector listo. */
function contextoSinSelector(prefsIni, red, entrega) {
  const reloj = crearReloj();
  const errores = [], peticiones = [], memoria = [], selector = [];
  const almacen = crearAlmacen(prefsIni);
  const dom = crearDom(errores);
  const porLlave = Object.fromEntries(GS.map(g => [g.apiKey, g.id]));
  const LS = {
    mostrarLogin: () => Promise.resolve(), cerrarLogin: () => Promise.resolve(), addListener() {},
    tomarEntrega: async q => (entrega && entrega.gestorId === q.gestorId) ? { ...entrega } : {},
  };
  const sb = {
    JSON, Math, Object, Array, String, Number, Promise, Error, Map, Set, isNaN, console, AbortController,
    setTimeout: reloj.setTimeout, clearTimeout: reloj.clearTimeout,
    localStorage: almacen, document: dom,
    fetch: (url, opts) => {
      const llave = String(url).split('key=')[1];
      peticiones.push([String(url), opts.body]);
      const r = red[porLlave[llave]] || 'rechaza';
      if (r === 'revienta') return Promise.reject(new TypeError('Failed to fetch'));
      return new Promise((ok, mal) => {
        if (r === 'muda') { opts.signal.addEventListener('abort', () => mal(new Error('AbortError'))); return; }
        reloj.setTimeout(() => ok({ ok: r === 'acepta', status: r === 'acepta' ? 200 : 400 }), LAT);
      });
    },
  };
  sb.window = sb;
  sb.window._cuandoTermineIntro = fn => fn();
  sb.window._memoriaIABorrarPrefijos = (p, id) => memoria.push([p, id]);
  sb.window.Capacitor = { Plugins: { LoginSheetPlugin: LS } };
  const ctx = vm.createContext(sb);
  vm.runInContext(`${SRC.config}\n${SRC.gestores}\n${SRC.ajustes}\n${SRC.gestorActivo}\n${SRC.fijar}
let _loginHojaAbierta = false;
function _cablearOyentesLogin(LS){}
function _pintarSelectorGestor(lista, alElegir){ __selector(lista.map(g => g.id), alElegir); }
let _credencialesSondeo = null;
${SRC.sondear}\n${SRC.entrarSin}\n${SRC.adoptar}\n${SRC.limpiar}\n${SRC.credNat}\n${SRC.sinCred}
globalThis.__cred = () => _credencialesSondeo;
globalThis.__sembrar = (_gsel) => { ${SRC.semilla} };
globalThis.__gestor = id => GESTORES.find(g => g.id === id);`, Object.assign(ctx, { __selector: (ids, acc) => selector.push([ids, acc]) }));
  let resuelto;
  ctx._entrarSinSelector().then(g => { resuelto = g; });
  return { ctx, reloj, errores, peticiones, memoria, selector, almacen, dom, resuelto: () => resuelto };
}

/** El doLogin de la v418 sin gestor fijo, hasta el primer texto, la cartera o el selector. */
async function jsEntrarSinGestor(esc) {
  const c = contextoSinSelector(esc.prefs, esc.red, null);
  await c.reloj.avanzar(10);   // la hoja se pide y abre
  c.dom.els['login-email'] = c.dom.els['login-email'] || c.dom.getElementById('login-email');
  c.dom.getElementById('login-email').value = k_trimKotlin(esc.correoCampo);   // la hoja recorta con trim() de Kotlin
  c.dom.getElementById('login-pass').value = esc.pass;
  c.dom.getElementById('login-error').textContent = '';
  c.errores.length = 0;
  const t0 = c.reloj.ahora();
  c.ctx.window.doLogin();
  let opciones = null;
  const primerTexto = () => c.errores.find(x => x !== '');
  await c.reloj.avanzar(t0 + 40000, () => c.resuelto() || primerTexto() || c.selector.length);
  // v421: si lo primero fue el vigilante, se deja correr el reloj: lo que
  // conteste tarde la cartera ya no puede fijar nada (hasta la v420 sí).
  let tarde = null;
  if (!c.resuelto() && primerTexto() && /^Se quedo en: /.test(primerTexto())) {
    await c.reloj.avanzar(t0 + 40000);
    tarde = { resuelto: !!c.resuelto(), selector: c.selector.length, ls: volcar(c.almacen), cred: c.ctx.__cred() };
  }
  if (!c.resuelto() && !primerTexto() && c.selector.length) {
    opciones = c.selector[0][0];
    c.ctx.window._resolverEmpate(esc.eleccion(opciones));
    await c.reloj.avanzar(c.reloj.ahora() + 10, () => c.resuelto() || primerTexto());
  }
  const g = c.resuelto();
  if (g) c.ctx.__sembrar(g);
  return {
    mensaje: primerTexto() || null,
    id: g ? g.id : null,
    opciones,
    peticiones: c.peticiones,
    ls: volcar(c.almacen),
    memoria: JSON.parse(JSON.stringify(c.memoria)),
    cred: c.ctx.__cred(),
    tarde,
  };
}

/** El camino NUEVO con JS: Kotlin ya fijó el gestor y avisa con 'sesionNativa'. */
async function jsReceptoraSinGestor(esc, k, prefsCambioAntes) {
  const correo = k.correo;
  const c = contextoSinSelector(esc.prefs, esc.red, { gestorId: k.id, correo, pass: esc.pass });
  await c.reloj.avanzar(10);
  // Lo que PrefsNativas.escribir ya haya mandado por 'prefsCambio' (solo claves nativas).
  if (prefsCambioAntes) for (const [kk, v] of k.fijado.escrituras) if (esNativa(kk)) { if (v == null) c.almacen.removeItem(kk); else c.almacen.setItem(kk, v); }
  c.ctx.window._loginNativoEntrega({ gestorId: k.id, previo: k.fijado.previo ?? null, cambio: k.fijado.cambio, motivo: 'login', prefs: k.fijado.escrituras });
  await c.reloj.avanzar(c.reloj.ahora() + 5, () => c.resuelto());
  const g = c.resuelto();
  if (g) c.ctx.__sembrar(g);
  return { id: g ? g.id : null, ls: volcar(c.almacen), memoria: JSON.parse(JSON.stringify(c.memoria)), cred: c.ctx.__cred(), mensaje: c.errores.find(x => x !== '') || null };
}

/** El doLogin de abajo del await (gestor fijo), con signInWithEmailAndPassword que lanza `codigo`. */
async function jsEntrarConGestor(codigo) {
  const errores = [];
  const dom = crearDom(errores);
  const btn = dom.getElementById('login-btn');
  dom.getElementById('login-email').value = 'a@x.mx';
  dom.getElementById('login-pass').value = 'secreta';
  const sb = { document: dom, window: {}, auth: {}, signInWithEmailAndPassword: async () => { if (codigo !== null) { const e = new Error('x'); e.code = codigo; throw e; } } };
  sb.window = sb;
  vm.runInContext(SRC.doLoginFijo, vm.createContext(sb));
  await sb.doLogin();
  return { texto: dom.getElementById('login-error').textContent, boton: btn.textContent };
}

async function jsRecuperar(correoCampo, codigo) {
  const errores = [];
  const dom = crearDom(errores);
  dom.getElementById('login-email').value = k_trimKotlin(correoCampo);
  let pedido = null;
  const sb = { document: dom, window: {}, auth: {}, sendPasswordResetEmail: async (a, email) => { pedido = email; if (codigo !== null) { const e = new Error('x'); e.code = codigo; throw e; } } };
  sb.window = sb;
  vm.runInContext(SRC.recuperar, vm.createContext(sb));
  await sb.recuperarContrasena();
  const el = dom.getElementById('login-error');
  return { texto: el.textContent, ok: el.style.color === 'var(--green)', pedido };
}

async function jsCambiar(haySesion, actual, nueva, repetir, fallaReauth, fallaUpdate) {
  const pasos = [], vibra = [], paneles = [], nativa = [];
  const lanza = c => { const e = new Error('x'); e.code = c; throw e; };
  const sb = {
    auth: { currentUser: haySesion ? { email: 'a@x.mx' } : null },
    EmailAuthProvider: { credential: (e, p) => ({ e, p }) },
    reauthenticateWithCredential: async () => { if (fallaReauth !== null) lanza(fallaReauth); },
    updatePassword: async () => { if (fallaUpdate !== null) lanza(fallaUpdate); },
    _ajDecir: (t, tono) => pasos.push([t, tono]),
    _ajActualizarPanel: v => paneles.push(v),
    window: {},
  };
  sb.window = sb;
  sb.vibrarExito = () => vibra.push('exito');
  sb.vibrarError = () => vibra.push('error');
  sb.Capacitor = { Plugins: { LoginSheetPlugin: { contrasenaCambiada: q => { nativa.push(q); return Promise.resolve(); } } } };
  const ctx = vm.createContext(sb);
  vm.runInContext(SRC.pwd + '\nglobalThis.__f = _ajPasswordCambiar;', ctx);
  const entrada = { pwdActual: actual, pwdNueva: nueva, pwdRepetir: repetir };
  await ctx.__f(entrada);
  // Vaciar es repintar con un objeto NUEVO de tres vacíos (no con lo capturado, que puede venir vacío).
  const ultimo = paneles[paneles.length - 1];
  const limpio = !!(ultimo && ultimo !== entrada && ultimo.pwdActual === '' && ultimo.pwdNueva === '' && ultimo.pwdRepetir === '');
  return { pasos, vibra, limpio, nativa };
}
/** LoginNativo.cambiarMiContrasena, transcrito, en el formato de jsCambiar. */
function k_cambiar(haySesion, actual, nueva, repetir, fallaReauth, fallaUpdate) {
  const falla = k_validarCambio(haySesion, actual, nueva, repetir);
  if (falla) return { pasos: [[falla, 'aviso']], vibra: [], limpio: false };
  const pasos = [[K.CAMBIANDO, '']];
  const err = fallaReauth !== null ? fallaReauth : fallaUpdate;
  if (err === null) return { pasos: [...pasos, [K.CAMBIADA, 'ok']], vibra: ['exito'], limpio: true };
  return { pasos: [...pasos, [k_textoErrorCambio(err), 'error']], vibra: ['error'], limpio: false };
}

// ════════════════════════════════════════════════════════════════════
// DATOS AL AZAR
// ════════════════════════════════════════════════════════════════════
let semilla = 20260929;
const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla / 2147483648; };
const uno = arr => arr[Math.floor(azar() * arr.length)];
const FIRMAS = [undefined, '', '   ', '\u00a0', '\ufeff', 'Angel Ubaldo', 'Angel "El Rápido" Ubaldo', 'Tel: 834/123-4567', '</script>', 'línea1\nlínea2', 'tab\tbarra\\', 'ctrl\u0001x', '😀 Garza', '\u2028sep'];
const TELS = [undefined, '', '8341234567', '834/123-4567', '+52 (834) 123 4567', '\u200b'];
const BOLSAS = [
  undefined, '', '{}', '  {"nombreGestor":"Romero"}  ',
  JSON.stringify({ nombreGestor: 'García "G"', telGestor: '834/000', telControlaMx: '</x>' }),
  JSON.stringify({ nombreGestor: 'a\nb\u0001c', telGestor: '😀' }),
  '{"nombreGestor":"x","nombreGestor":"y"}',
  '{"b":"1","2":"dos","a":"3","1":"uno"}',
  '{"gestorActivo":"romero","ajustes:angel":"{}"}',
  '{"telGestor":5,"telControlaMx":1.5,"nombreGestor":true,"x":null,"arr":[1,null,[2,3]],"obj":{"a":1},"big":1e21,"neg":-0,"frac":0.1}',
  '["uno",{"a":1},null]', '"hola"', '5', 'true', 'null',
  '{', '{"a":1,}', "{'a':1}", '{"a":"\u0001"}', 'NaN', '   ', '{"a":01}', '{"a":1.}', '{"a":.5}', '{"a":-}',
  '{"a":"\\/"}', '{"a":"\\u00e9\\uD83D\\uDE00"}', '{"a":"\\uD800"}', '{"a":"\\x41"}', '{"a":1E+2,"b":-0.0e-0}',
  '\u00a0{}', '{"contactoX":"1","sms:9":"2","iaVar:1":"3"}', '{"__proto__":"p","0":"cero"}',
];
function prefsAlAzar(conGestorFijo) {
  const p = {};
  const ponerSi = (k, v) => { if (v !== undefined) p[k] = v; };
  const ga = conGestorFijo ? uno(IDS) : uno([undefined, '', 'viejo']);
  ponerSi('gestorActivo', ga);
  ponerSi('ultimoGestor', uno([undefined, '', 'viejo', ...IDS, ...IDS]));
  ponerSi('nombreGestor', uno(FIRMAS));
  ponerSi('telGestor', uno(TELS));
  ponerSi('telControlaMx', uno(TELS));
  for (const id of ['viejo', ...IDS]) if (azar() < 0.35) ponerSi('ajustes:' + id, uno(BOLSAS));
  if (azar() < 0.5) p['iaHistorial:8341234567'] = '[{"r":"c"}]';
  if (azar() < 0.4) p['iaPrevMsg:-K1:vencido'] = 'hola';
  if (azar() < 0.3) p['iaVar:ficha'] = '["a"]';
  if (azar() < 0.3) p['sms:28/9/2026'] = '3';
  if (azar() < 0.3) p['contactoX'] = '1';
  if (azar() < 0.3) p['smsProgreso_28/9/2026'] = '{"i":3}';
  if (azar() < 0.3) p['iaContacto:834'] = '{}';
  if (azar() < 0.3) p['theme'] = 'dark';
  return p;
}
const CORREOS = ['angel@x.com', ' Angel@X.com ', 'a@x.com\u00a0', '\ufeffa@x.com', 'a"b@x.com', 'a\\b@x.com', 'ñandú@x.mx', 'x/y@z.mx', '\u001fa@x.mx', 'tab\t@x.mx'];
const PASES = ['1234', 'p"a\\s/s', 'contraseña', ' con espacios ', '😀😀😀', '\u2028', '</script>'];
function redAlAzar() {
  const red = {};
  const modo = azar();
  for (const id of IDS) {
    const x = azar();
    if (modo < 0.08) red[id] = 'muda';
    else if (modo < 0.12) red[id] = 'revienta';
    else red[id] = x < 0.18 ? 'acepta' : x < 0.9 ? 'rechaza' : x < 0.95 ? 'muda' : 'revienta';
  }
  return red;
}
function escenarioAlAzar() {
  const eleccionIdx = Math.floor(azar() * 6);
  return { prefs: prefsAlAzar(false), red: redAlAzar(), correoCampo: uno(CORREOS), pass: uno(PASES), eleccion: ops => ops[eleccionIdx % ops.length], eleccionIdx };
}

// ════════════════════════════════════════════════════════════════════
// LoginReglasTest.kt, GENERADO
// ════════════════════════════════════════════════════════════════════
function ktCadena(s) {
  let o = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) o += '\\"'; else if (c === 0x5C) o += '\\\\'; else if (c === 0x24) o += '\\$';
    else if (c >= 0x20 && c < 0x7F) o += s[i]; else o += '\\u' + c.toString(16).toUpperCase().padStart(4, '0');
  }
  return o + '"';
}
const ktNull = s => s == null ? 'null' : ktCadena(s);
const ktMapa = (o, sang) => {
  const ks = Object.keys(o);
  if (!ks.length) return 'emptyMap<String, String>()';
  return 'mapOf(\n' + ks.map(k => sang + '    ' + ktCadena(k) + ' to ' + ktCadena(o[k])).join(',\n') + '\n' + sang + ')';
};
const CASOS_SONDEO = [
  ['credencial', 'contraseña mala en las seis: «Correo o contrasena incorrectos.»', null, {}],
  ['sinRed', 'ninguna contesta: «Sin conexion…», no que la contraseña esté mal', null, Object.fromEntries(IDS.map(i => [i, 'muda']))],
  ['revientanTodas', 'todas revientan: sin red', null, Object.fromEntries(IDS.map(i => [i, 'revienta']))],
  ['unaAcepta', 'sin memoria: abanico de seis, entra la única que acepta', null, { [IDS[4]]: 'acepta' }],
  ['recordada', 'la recordada acepta: UNA sola petición', IDS[4], { [IDS[4]]: 'acepta' }],
  ['recordadaMala', 'la recordada no acepta: una fallida y el abanico', IDS[4], { [IDS[2]]: 'acepta' }],
  ['recordadaVieja', 'ultimoGestor de un gestor que ya no existe: directo al abanico', 'viejo', { [IDS[1]]: 'acepta' }],
  ['empate', 'la misma cuenta en dos carteras: empate, en el orden de GESTORES', null, { [IDS[1]]: 'acepta', [IDS[0]]: 'acepta' }],
  ['empateConRecordadaMala', 'la recordada no acepta y empatan otras dos', IDS[3], { [IDS[5]]: 'acepta', [IDS[2]]: 'acepta' }],
  ['unaMudaOtraAcepta', 'una no contesta, otra acepta: entra la que acepta', null, { [IDS[2]]: 'muda', [IDS[3]]: 'acepta' }],
  ['mudasYRechazos', 'unas mudas y las demás rechazan: hubo red, la contraseña está mal', null, { [IDS[0]]: 'muda', [IDS[1]]: 'muda' }],
];
const CASOS_FIJAR = [
  ['primeraVez', 'sin gestor antes y sin bolsa: gestorActivo, ultimoGestor y la semilla', 'angel', {}],
  ['traeFirma', 'la firma ya tiene algo: no se siembra', 'garcia', { nombreGestor: 'Mi firma', telGestor: '834/1' }],
  ['firmaEnBlanco', 'firma con NBSP y BOM: trim() de JS la da por vacía y se siembra', 'romero', { nombreGestor: '\u00a0\ufeff ' }],
  ['restauraBolsa', 'la bolsa del que entra pisa la firma que había', 'camacho', { nombreGestor: 'De otro', 'ajustes:camacho': JSON.stringify({ nombreGestor: 'Carlos "C"', telGestor: '834/9', telControlaMx: '</x>' }) }],
  ['gestorViejo', 'gestorActivo de un gestor que ya no existe: se guarda su bolsa, se borra y se limpia la memoria y el avance de envío (v421)', 'josue', { gestorActivo: 'viejo', nombreGestor: 'a\nb\u0001"\\/😀', telGestor: '', 'iaHistorial:1': 'x', 'sms:1': '2', contactoZ: '3', 'smsProgreso_1/1/2026': 'se borra (v421)' }],
  ['trasCambiarDeGestor', 'tras «Cambiar de gestor» (sin gestorActivo) entra otro: la firma va a la bolsa del que salió (ultimoGestor), el que entra no la hereda y se limpian memoria y avance (v421)', 'garcia', { ultimoGestor: 'angel', nombreGestor: 'Angel Ubaldo · 834 300 3381', telGestor: '8343003381', 'iaHistorial:8341234567': '[1]', 'iaVar:ficha': '["a"]', 'smsProgreso_28/9/2026': '{"orden":["-K1"]}', theme: 'dark' }],
  ['mismoTrasCambiar', 'tras «Cambiar de gestor» vuelve a entrar el MISMO: se limpia lo que prometió el diálogo y su firma vuelve de su bolsa (v421)', 'angel', { ultimoGestor: 'angel', nombreGestor: 'Mi firma', telGestor: '834/1', 'iaPrevMsg:-K1:vencido': 'hola', 'smsProgreso_28/9/2026': '{}' }],
  ['bolsaRota', 'bolsa que JSON.parse no lee: no se restaura nada', 'angeldos', { 'ajustes:angeldos': '{"nombreGestor":' }],
  ['bolsaNull', 'bolsa "null": Object.entries lanza y no se restaura nada', 'angel', { 'ajustes:angel': 'null' }],
  ['bolsaRara', 'bolsa con números, arreglos, objetos y claves que pisan gestorActivo', 'garcia', { 'ajustes:garcia': '{"telGestor":5,"telControlaMx":1.5,"nombreGestor":true,"gestorActivo":"romero","2":"dos","1":"uno","arr":[1,null,[2,3]],"obj":{"a":1},"big":1e21}' }],
  ['bolsaTexto', 'bolsa que es un texto: se restaura letra por letra en "0", "1"…', 'romero', { 'ajustes:romero': '"ab"' }],
  ['noConfigurada', 'un id que no está en GESTORES: no se toca nada', 'nadie', { nombreGestor: 'x' }],
];
async function jsFijar(id, prefs) {
  const almacen = crearAlmacen(prefs);
  const memoria = [];
  const sb = { JSON, Object, localStorage: almacen, window: {} };
  sb.window = sb;
  sb._memoriaIABorrarPrefijos = (p, i) => memoria.push([p, i]);
  const ctx = vm.createContext(sb);
  vm.runInContext(`${SRC.config}\n${SRC.gestores}\n${SRC.ajustes}\n${SRC.fijar}
globalThis.__hacer = (id) => { if(!_fijarGestor(id)) return false; localStorage.setItem('ultimoGestor', id); const _gsel = GESTORES.find(g => g.id === id); ${SRC.semilla} return true; };`, ctx);
  const ok = ctx.__hacer(id);
  return { ok, ls: volcar(almacen), memoria: JSON.parse(JSON.stringify(memoria)) };
}
const CASOS_JSON = ['', 'abc', 'a"b', 'a\\b', 'x/y', '</script>', 'l1\nl2\r\t\b\f', '\u0000\u0001\u001f', '\u007f\u2028\u2029', 'ñ😀', '\ud800', 'a\udc00b', '😀\ud83d'];
const CASOS_BOLSA_TEXTO = ['{}', '', ' {"a":"b"} ', '{"a":"x","a":"y"}', '{"b":"1","2":"dos","a":"3","1":"uno"}', '{"n":5,"f":1.5,"t":true,"z":null,"arr":[1,null,[2,3]],"o":{"a":1},"e":1e21,"m":-0,"d":0.1,"c":1E+2}',
  '["uno",{"a":1},null]', '"hola"', '5', 'true', 'null', '{', '{"a":1,}', "{'a':1}", '{"a":"\u0001"}', 'NaN', '   ', '{"a":01}', '{"a":1.}', '{"a":.5}', '\u00a0{}',
  '{"a":"\\/\\u00e9\\uD83D\\uDE00\\uD800"}', '{"a":"\\x41"}', '{"4294967294":"i","4294967295":"no","01":"no","-1":"no"}', '[]', '{"a":[]}', '{"a":{}}'];

async function kotlinDeLaPrueba() {
  const L = [];
  const p = x => L.push(x);
  const S = '        ';
  p(`package mx.controla.convau

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * ═══════════════════════════════════════════════════════════════════
 * LoginReglasTest — el login de Kotlin, igual que el de JS (v419)
 * ═══════════════════════════════════════════════════════════════════
 *
 * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:
 *
 *     node herramientas/espejo-login.mjs --junit-kotlin \\
 *         > native-plugins/nucleo/test/mx/controla/convau/LoginReglasTest.kt
 *
 * Los esperados salen de EJECUTAR lo real de www/index.html: el doLogin de
 * _entrarSinSelector con una red simulada, _fijarGestor + ultimoGestor + la
 * semilla de la firma sobre un localStorage simulado, JSON.stringify /
 * JSON.parse / Object.entries / String(), y los textos de doLogin,
 * recuperarContrasena y _ajPasswordCambiar. Lo único escrito a mano es lo
 * que JS no tiene (varias carteras a la vez al recuperar la contraseña).
 */
class LoginReglasTest {

    private val gestores = listOf(
${GS.map(g => `        LoginReglas.Gestor(${ktCadena(g.id)}, ${ktCadena(g.apiKey)}, ${ktCadena(g.nombre)}, ${ktCadena(g.num)})`).join(',\n')}
    )

    /** LoginNativo.entrar sin gestor fijo, con la red de mentira: la decisión y a quién se preguntó. */
    private fun simular(ultimo: String?, red: Map<String, String>): Pair<LoginReglas.Decision, List<String>> {
        val preguntados = ArrayList<String>()
        fun sondear(lista: List<LoginReglas.Gestor>): LoginReglas.Ronda {
            preguntados.addAll(lista.map { it.id })
            return LoginReglas.ronda(lista.map { g ->
                when (red[g.id] ?: "rechaza") {
                    "acepta" -> LoginReglas.Parte(g.id, true, true)
                    "rechaza" -> LoginReglas.Parte(g.id, false, true)
                    else -> LoginReglas.Parte(g.id, false, false)
                }
            })
        }
        var res = LoginReglas.SIN_PREGUNTAR
        val primera = LoginReglas.primeraRonda(ultimo, gestores)
        if (primera != null) res = sondear(LoginReglas.candidatos(primera, gestores))
        if (res.aceptaron.isEmpty()) res = sondear(LoginReglas.candidatos(LoginReglas.todos(gestores), gestores))
        return LoginReglas.decidir(res) to preguntados
    }

    /** Lo que queda en localStorage: las escrituras en orden y, si cambió de gestor, el borrado de la cartera. */
    private fun aplicar(ini: Map<String, String>, f: LoginReglas.Fijado): Map<String, String> {
        val ls = LinkedHashMap(ini)
        if (f.cambio) ls.keys.removeAll { k -> LoginReglas.PREFIJOS_CARTERA.any { k.startsWith(it) } }
        for ((k, v) in f.escrituras) if (v == null) ls.remove(k) else ls[k] = v
        return ls.toSortedMap()
    }
`);
  // ── El sondeo ──
  for (const [nombre, por, ultimo, red] of CASOS_SONDEO) {
    const prefs = ultimo == null ? {} : { ultimoGestor: ultimo };
    const esc = { prefs, red, correoCampo: 'a@x.mx', pass: 'secreta', eleccion: ops => ops[0] };
    const js = await jsEntrarSinGestor(esc);
    const kk = k_entrarSinGestor(esc);
    const preguntados = js.peticiones.map(([u]) => GS.find(g => u.endsWith('key=' + g.apiKey)).id);
    if (kk.vigilante) throw new Error('caso fijo con vigilante: ' + nombre);
    if ((js.mensaje || null) !== (kk.mensaje || null) || (js.id || null) !== (kk.id || null) || JSON.stringify(js.opciones ?? null) !== JSON.stringify(kk.opciones ?? null) || JSON.stringify(js.peticiones) !== JSON.stringify(kk.peticiones))
      throw new Error('el port no da lo de JS en «' + nombre + '»: ' + JSON.stringify([kk, js]));
    p('    /** ' + por + (/[.»…]$/.test(por) ? '' : '.') + ' */');
    p('    @Test');
    p(`    fun sondeo_${nombre}() {`);
    p(`${S}val (d, preguntados) = simular(${ktNull(ultimo)}, mapOf(${Object.entries(red).map(([k, v]) => ktCadena(k) + ' to ' + ktCadena(v)).join(', ')}))`);
    p(`${S}assertEquals(listOf(${preguntados.map(ktCadena).join(', ')}), preguntados)`);
    if (js.mensaje) { p(`${S}assertTrue(d.toString(), d is LoginReglas.Decision.Falla)`); p(`${S}assertEquals(${ktCadena(js.mensaje)}, (d as LoginReglas.Decision.Falla).texto)`); }
    else if (js.opciones) { p(`${S}assertTrue(d.toString(), d is LoginReglas.Decision.Empate)`); p(`${S}assertEquals(listOf(${js.opciones.map(ktCadena).join(', ')}), LoginReglas.opcionesEmpate((d as LoginReglas.Decision.Empate).ids, gestores).map { it.id })`); }
    else { p(`${S}assertTrue(d.toString(), d is LoginReglas.Decision.Entra)`); p(`${S}assertEquals(${ktCadena(js.id)}, (d as LoginReglas.Decision.Entra).id)`); }
    p('    }');
    p('');
  }
  // ── Las peticiones: URL y cuerpo ──
  {
    const esc = { prefs: {}, red: {}, correoCampo: ' \ufeffa"b\\c/d@x.mx\u00a0', pass: 'p"a\\s/s\n😀', eleccion: o => o[0] };
    const js = await jsEntrarSinGestor(esc);
    p('    /** La URL y el cuerpo de cada pregunta, byte por byte los del fetch de JS (correo recortado por la hoja y por JS). */');
    p('    @Test');
    p('    fun sondeo_urlYCuerpo() {');
    p(`${S}val correo = LoginReglas.correoDeCampo(${ktCadena(k_trimKotlin(esc.correoCampo))})`);
    p(`${S}assertEquals(${ktCadena(js.peticiones[0][1])}, LoginReglas.cuerpoSondeo(correo, ${ktCadena(esc.pass)}))`);
    p(`${S}assertEquals(${ktCadena(js.peticiones[0][0])}, LoginReglas.urlSondeo(${ktCadena(GS[0].apiKey)}))`);
    p('    }');
    p('');
  }
  // ── Los topes y los textos del vigilante ──
  {
    const esc = { prefs: { ultimoGestor: IDS[0] }, red: Object.fromEntries(IDS.map(i => [i, 'muda'])), correoCampo: 'a@x.mx', pass: 'x', eleccion: o => o[0] };
    const js = await jsEntrarSinGestor(esc);
    p('    /** El vigilante de pasos: el texto que escribe _vigilarPaso y sus topes. */');
    p('    @Test');
    p('    fun vigilante() {');
    p(`${S}assertEquals(${ktCadena(js.mensaje)}, LoginReglas.sinRespuesta(LoginReglas.PASO_SONDEO, LoginReglas.VIGILA_SONDEO_MS))`);
    p(`${S}assertEquals(${ktCadena(k_sinRespuesta(K.PASO_SESION, 8000))}, LoginReglas.sinRespuesta(LoginReglas.PASO_SESION, LoginReglas.VIGILA_SESION_MS))`);
    p(`${S}assertEquals(8000L, LoginReglas.TOPE_PETICION_MS)`);
    p('    }');
    p('');
  }
  // ── Fijar el gestor ──
  for (const [nombre, por, id, prefs] of CASOS_FIJAR) {
    const js = await jsFijar(id, prefs);
    const f = k_fijarGestor(id, GS, k => Object.prototype.hasOwnProperty.call(prefs, k) ? prefs[k] : null);
    const kls = f.ok ? volcar(crearAlmacen(k_localStorageFinal(prefs, f, id))) : volcar(crearAlmacen(prefs));
    const kmem = f.ok && f.cambio ? [[K.PREF_MEMORIA, id]] : [];
    if (js.ok !== f.ok || JSON.stringify(js.ls) !== JSON.stringify(kls) || JSON.stringify(js.memoria) !== JSON.stringify(kmem))
      throw new Error('el port no da lo de JS al fijar «' + nombre + '»: ' + JSON.stringify([f, kls, js]));
    p('    /** ' + por + (/[.»…]$/.test(por) ? '' : '.') + ' */');
    p('    @Test');
    p(`    fun fijar_${nombre}() {`);
    p(`${S}val ini: Map<String, String> = ${ktMapa(prefs, S)}`);
    p(`${S}val f = LoginReglas.fijarGestor(${ktCadena(id)}, gestores) { ini[it] }`);
    if (!js.ok) { p(`${S}assertFalse(f.ok)`); p(`${S}assertTrue(f.escrituras.isEmpty())`); }
    else {
      p(`${S}assertTrue(f.ok)`);
      p(`${S}assertEquals(${js.memoria.length > 0}, f.cambio)`);
      p(`${S}assertEquals(${ktMapa(js.ls, S)}.toSortedMap(), aplicar(ini, f))`);
    }
    p('    }');
    p('');
  }
  // ── JSON.stringify de un texto ──
  p('    /** JSON.stringify de textos con comillas, barras, controles y sustitutos sueltos. */');
  p('    @Test');
  p('    fun jsonTexto() {');
  for (const s of CASOS_JSON) p(`${S}assertEquals(${ktCadena(JSON.stringify(s))}, LoginReglas.jsonTexto(${ktCadena(s)}))`);
  p(`${S}assertEquals(${ktCadena(JSON.stringify({ nombreGestor: 'a"b', telGestor: '8/3' }))}, LoginReglas.jsonObjetoDeTextos(listOf("nombreGestor" to "a\\"b", "telGestor" to "8/3")))`);
  p('    }');
  p('');
  // ── JSON.parse + Object.entries + String() ──
  p('    /** La bolsa como la lee _fijarGestor: JSON.parse, Object.entries y String() de cada valor (null = JS lanza). */');
  p('    @Test');
  p('    fun entradasBolsa() {');
  for (const t of CASOS_BOLSA_TEXTO) {
    let esperado;
    try { const v = JSON.parse(t || '{}'); esperado = Object.entries(v).map(([k, x]) => [k, String(x)]); } catch (e) { esperado = null; }
    const kk = k_entradasBolsa(t);
    if (JSON.stringify(kk) !== JSON.stringify(esperado)) throw new Error('entradasBolsa difiere en ' + JSON.stringify(t) + ': ' + JSON.stringify([kk, esperado]));
    p(`${S}assertEquals(${esperado == null ? 'null' : 'listOf<Pair<String, String>>(' + esperado.map(([k, v]) => ktCadena(k) + ' to ' + ktCadena(v)).join(', ') + ')'}, LoginReglas.entradasBolsa(${ktCadena(t)}))`);
  }
  p(`${S}assertEquals(emptyList<Pair<String, String>>(), LoginReglas.entradasBolsa(null))`);
  p('    }');
  p('');
  // ── Con gestor fijo: los textos de doLogin ──
  p('    /** Con gestor fijo: el texto de doLogin para cada código de Firebase (y el de Android traducido). */');
  p('    @Test');
  p('    fun textosConGestor() {');
  for (const c of ['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/too-many-requests', 'auth/network-request-failed', 'auth/user-disabled', 'auth/internal-error', null]) {
    const js = await jsEntrarConGestor(c);
    if (c === null) continue;
    p(`${S}assertEquals(${ktCadena(js.texto)}, LoginReglas.textoErrorEntrar(${ktNull(c)}))`);
  }
  p(`${S}assertEquals(${ktCadena((await jsEntrarConGestor(undefined)).texto)}, LoginReglas.textoErrorEntrar(null))`);
  for (const [a, m, w] of [['ERROR_INVALID_CREDENTIAL', null, 'auth/invalid-credential'], ['ERROR_WRONG_PASSWORD', null, 'auth/wrong-password'], ['ERROR_USER_NOT_FOUND', null, 'auth/user-not-found'], ['ERROR_WEAK_PASSWORD', null, 'auth/weak-password'], ['ERROR_INTERNAL_ERROR', 'An internal error has occurred. [ INVALID_LOGIN_CREDENTIALS ]', 'auth/invalid-credential'], ['', null, null], [null, null, null]]) {
    if (k_codigoWeb(a, m) !== w) throw new Error('codigoWeb ' + a);
    p(`${S}assertEquals(${ktNull(w)}, LoginReglas.codigoWeb(${ktNull(a)}, ${ktNull(m)}))`);
  }
  p('    }');
  p('');
  // ── Recuperar ──
  p('    /** recuperarContrasena: el texto y si va en verde, para cada salida de Firebase. */');
  p('    @Test');
  p('    fun recuperar() {');
  {
    const js = await jsRecuperar('   ', null);
    p(`${S}assertEquals(${ktCadena(js.texto)}, LoginReglas.RECUPERAR_SIN_CORREO)`);
    for (const [c, email] of [[null, 'a@x.mx'], ['auth/invalid-email', 'x'], ['auth/user-not-found', 'b@x.mx'], ['auth/too-many-requests', 'c@x.mx'], ['auth/network-request-failed', 'd@x.mx'], ['auth/missing-email', 'e@x.mx']]) {
      const r = await jsRecuperar(email, c);
      p(`${S}LoginReglas.resultadoRecuperar(${ktCadena(email)}, listOf(${ktNull(c)})).let { assertEquals(${ktCadena(r.texto)}, it.texto); assertEquals(${r.ok}, it.ok) }`);
    }
  }
  for (const [ok, m, w] of [[true, 'EMAIL_NOT_FOUND', 'auth/user-not-found'], [true, 'INVALID_EMAIL', 'auth/invalid-email'], [true, 'TOO_MANY_ATTEMPTS_TRY_LATER : Too many unsuccessful login attempts.', 'auth/too-many-requests'], [true, 'RESET_PASSWORD_EXCEED_LIMIT', 'auth/too-many-requests'], [true, 'MISSING_EMAIL', 'auth/missing-email'], [true, 'OTRA_COSA', 'auth/internal-error'], [true, null, 'auth/internal-error'], [false, null, 'auth/network-request-failed']])
    p(`${S}assertEquals(${ktCadena(w)}, LoginReglas.codigoRecuperar(${ok}, ${ktNull(m)}))`);
  p('    }');
  p('');
  p('    /** Sin gestor fijo se pregunta a varias carteras: basta una; «no hay cuenta» solo si todas lo dicen. (Solo Kotlin.) */');
  p('    @Test');
  p('    fun recuperarEnVarias() {');
  for (const cods of [[null, 'auth/user-not-found'], ['auth/user-not-found', 'auth/user-not-found'], ['auth/user-not-found', 'auth/network-request-failed'], ['auth/invalid-email', 'auth/too-many-requests'], ['auth/too-many-requests', 'auth/user-not-found'], []]) {
    const r = k_resultadoRecuperar('a@x.mx', cods);
    p(`${S}LoginReglas.resultadoRecuperar("a@x.mx", listOf<String?>(${cods.map(ktNull).join(', ')})).let { assertEquals(${ktCadena(r.texto)}, it.texto); assertEquals(${r.ok}, it.ok) }`);
  }
  p('    }');
  p('');
  // ── Cambiar la contraseña ──
  p('    /** _ajPasswordCambiar: validaciones en su orden y textos de Firebase. */');
  p('    @Test');
  p('    fun cambiarContrasena() {');
  for (const [hay, a, n, r] of [[false, 'x', 'y', 'z'], [true, '', 'abcdef', 'abcdef'], [true, 'vieja1', 'abcdef', 'abcdeg'], [true, 'vieja1', 'abcde', 'abcde'], [true, 'vieja1', '😀😀😀', '😀😀😀'], [true, 'abcdef', 'abcdef', 'abcdef'], [true, 'vieja1', 'nueva1', 'nueva1']]) {
    const js = await jsCambiar(hay, a, n, r, null, null);
    const primero = js.pasos[0];
    if (primero[1] === 'aviso') p(`${S}assertEquals(${ktCadena(primero[0])}, LoginReglas.validarCambio(${hay}, ${ktCadena(a)}, ${ktCadena(n)}, ${ktCadena(r)}))`);
    else p(`${S}assertNull(LoginReglas.validarCambio(${hay}, ${ktCadena(a)}, ${ktCadena(n)}, ${ktCadena(r)}))`);
  }
  {
    const js = await jsCambiar(true, 'vieja1', 'nueva1', 'nueva1', null, null);
    p(`${S}assertEquals(${ktCadena(js.pasos[0][0])}, LoginReglas.CAMBIANDO)`);
    p(`${S}assertEquals(${ktCadena(js.pasos[1][0])}, LoginReglas.CAMBIADA)`);
  }
  for (const c of ['auth/invalid-credential', 'auth/wrong-password', 'auth/weak-password', 'auth/too-many-requests', 'auth/requires-recent-login', 'auth/network-request-failed']) {
    const js = await jsCambiar(true, 'vieja1', 'nueva1', 'nueva1', c, null);
    p(`${S}assertEquals(${ktCadena(js.pasos[1][0])}, LoginReglas.textoErrorCambio(${ktCadena(c)}))`);
  }
  p(`${S}assertEquals(${ktCadena(k_textoErrorCambio(null))}, LoginReglas.textoErrorCambio(null))`);
  p('    }');
  p('}');
  return L.join('\n') + '\n';
}

if (ARGS.includes('--junit-kotlin')) {
  process.stdout.write(await kotlinDeLaPrueba());
  process.exit(0);
}

// ════════════════════════════════════════════════════════════════════
// LAS COMPROBACIONES
// ════════════════════════════════════════════════════════════════════
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) => (ok ? hechos : fallos).push(que + (!ok && detalle ? '\n      ' + detalle : ''));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Una corrida de escenarios sin gestor fijo: v418 contra Kotlin, y la receptora nueva contra la v418. */
async function corridaSinGestor(n, conReceptora) {
  let malos = 0, malosRec = 0, ej = '', ejRec = '';
  const cuenta = { entra: 0, empate: 0, credencial: 0, sinRed: 0, vigilante: 0, vigilanteTarde: 0, cambio: 0, trasCambiar: 0, bolsaRestaurada: 0, semilla: 0 };
  for (let i = 0; i < n; i++) {
    const esc = escenarioAlAzar();
    const js = await jsEntrarSinGestor(esc);
    const kk = k_entrarSinGestor(esc);
    let ok;
    if (kk.vigilante) {
      cuenta.vigilante++;
      if (kk.tardia) cuenta.vigilanteTarde++;
      // v421: el intento se da por perdido, también en JS: con el reloj corriendo 40 s más,
      // lo que contestó tarde la cartera no fija el gestor, ni abre sesión, ni pinta el selector.
      ok = js.mensaje === kk.mensaje && js.id === null && !!js.tarde && !js.tarde.resuelto && js.tarde.selector === 0 &&
        igual(js.tarde.ls, volcar(crearAlmacen(esc.prefs))) && js.tarde.cred === null;
    } else if (kk.mensaje) {
      if (kk.mensaje === K.CREDENCIAL) cuenta.credencial++; else if (kk.mensaje === K.SIN_RED) cuenta.sinRed++;
      ok = js.mensaje === kk.mensaje && js.id === null && igual(js.peticiones, kk.peticiones) && igual(js.ls, volcar(crearAlmacen(esc.prefs)));
    } else {
      cuenta.entra++;
      if (kk.opciones) cuenta.empate++;
      if (kk.fijado.cambio) cuenta.cambio++;
      if (kk.fijado.cambio && !esc.prefs.gestorActivo) cuenta.trasCambiar++;
      if (kk.fijado.escrituras.some(([k]) => !['gestorActivo', 'ultimoGestor', 'nombreGestor', 'telGestor', 'telControlaMx'].includes(k) && !k.startsWith('ajustes:'))) cuenta.bolsaRestaurada++;
      if (kk.fijado.escrituras.some(([k, v]) => k === 'nombreGestor' && v === GS.find(g => g.id === kk.id).nombre)) cuenta.semilla++;
      const kls = volcar(crearAlmacen(k_localStorageFinal(esc.prefs, kk.fijado, kk.id)));
      const kmem = kk.fijado.cambio ? [[K.PREF_MEMORIA, kk.id]] : [];
      ok = js.mensaje === null && js.id === kk.id && igual(js.opciones ?? null, kk.opciones ?? null) && igual(js.peticiones, kk.peticiones) &&
        igual(js.ls, kls) && igual(js.memoria, kmem) && igual(js.cred, { correo: kk.correo, pass: esc.pass });
      if (ok && conReceptora) {
        const rec = await jsReceptoraSinGestor(esc, kk, azar() < 0.5);
        const okRec = rec.id === kk.id && rec.mensaje === null && igual(rec.ls, js.ls) && igual(rec.memoria, js.memoria) && igual(rec.cred, js.cred);
        if (!okRec) { malosRec++; if (!ejRec) ejRec = JSON.stringify(esc.prefs) + ' · receptora ' + JSON.stringify(rec) + ' · v418 ' + JSON.stringify(js); }
      }
    }
    if (!ok) { malos++; if (!ej) ej = JSON.stringify({ prefs: esc.prefs, red: esc.red, correo: esc.correoCampo, pass: esc.pass, eleccion: esc.eleccionIdx }) + ' · port ' + JSON.stringify(kk) + ' · JS ' + JSON.stringify(js); }
  }
  return { malos, malosRec, ej, ejRec, cuenta };
}

{
  const { malos, malosRec, ej, ejRec, cuenta } = await corridaSinGestor(2500, true);
  comprueba(`2,500 logins sin gestor al azar: el doLogin REAL de _entrarSinSelector y Kotlin dicen lo mismo (texto, cartera, desempate, ` +
    `peticiones byte por byte, localStorage final, memoria y credenciales) · ${cuenta.entra} entran (${cuenta.empate} por desempate, ${cuenta.cambio} cambiando de gestor, ` +
    `${cuenta.trasCambiar} de ellos tras «Cambiar de gestor», ${cuenta.bolsaRestaurada} con bolsa rara restaurada, ${cuenta.semilla} con semilla de firma), ${cuenta.credencial} «contrasena incorrectos», ${cuenta.sinRed} «sin conexion», ` +
    `${cuenta.vigilante} por el vigilante de 12 s (${cuenta.vigilanteTarde} con una cartera que contesta tarde: JS ya no fija nada)`,
    malos === 0 && cuenta.entra > 400 && cuenta.empate > 60 && cuenta.cambio > 100 && cuenta.trasCambiar > 100 && cuenta.credencial > 300 && cuenta.sinRed > 80 &&
    cuenta.vigilante > 20 && cuenta.vigilanteTarde > 5 && cuenta.bolsaRestaurada > 20 && cuenta.semilla > 100, ej);
  comprueba(`con JS: la receptora de 'sesionNativa' (Kotlin ya fijó el gestor) deja localStorage, memoria y credenciales IDÉNTICOS al doLogin de la v418 en los ${cuenta.entra} que entran, llegue o no antes 'prefsCambio'`,
    malosRec === 0 && cuenta.entra > 400, ejRec);
}

// Pruebas negativas: cada mutación plantada en la transcripción tiene que salir roja.
for (const [clave, que] of [
  ['hubloRedTodos', '«hubo red» exigiendo que contesten TODAS'],
  ['escaparBarra', 'la barra "/" escapada como la escapa el org.json de Android'],
  ['restaurarSinGuardar', 'sin guardar la bolsa del gestor que sale'],
  ['sinPrimeraRonda', 'sin preguntar primero al ultimoGestor'],
  ['previoSinUltimo', 'sin tomar ultimoGestor como el gestor anterior (lo de antes de la v421)'],
]) {
  MUT[clave] = true;
  const { malos } = await corridaSinGestor(500, false);
  MUT[clave] = false;
  comprueba(`prueba negativa: con ${que}, ${malos} de 500 logins difieren`, malos > 0);
}

// Con gestor fijo: el doLogin de abajo del await.
{
  let malos = 0, ej = '';
  const cods = ['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/too-many-requests', 'auth/network-request-failed', 'auth/user-disabled', 'auth/internal-error', undefined, 'otra'];
  for (const c of cods) {
    const js = await jsEntrarConGestor(c);
    if (js.texto !== k_textoErrorEntrar(c)) { malos++; if (!ej) ej = c + ': JS ' + js.texto + ' · Kotlin ' + k_textoErrorEntrar(c); }
  }
  const android = [['ERROR_INVALID_CREDENTIAL', null], ['ERROR_WRONG_PASSWORD', null], ['ERROR_USER_NOT_FOUND', null], ['ERROR_USER_DISABLED', null], ['ERROR_INTERNAL_ERROR', '[ INVALID_LOGIN_CREDENTIALS ]']];
  for (const [a, m] of android) {
    const js = await jsEntrarConGestor(k_codigoWeb(a, m));
    if (js.texto !== k_textoErrorEntrar(k_codigoWeb(a, m))) malos++;
  }
  comprueba(`con gestor fijo: el texto de cada error de Firebase es el del doLogin REAL (${cods.length} códigos web y ${android.length} de Android traducidos)`, malos === 0, ej);
}

// Recuperar la contraseña.
{
  let malos = 0, ej = '';
  const cods = [null, 'auth/invalid-email', 'auth/user-not-found', 'auth/too-many-requests', 'auth/network-request-failed', 'auth/missing-email', 'auth/internal-error'];
  for (let i = 0; i < 300; i++) {
    const correo = uno(['', '   ', '\u00a0', '\ufeff', ...CORREOS]);
    const c = uno(cods);
    const js = await jsRecuperar(correo, c);
    const email = k_correoDeCampo(k_trimKotlin(correo));
    const kk = email === '' ? { texto: K.RECUPERAR_SIN_CORREO, ok: false } : k_resultadoRecuperar(email, [c]);
    if (js.texto !== kk.texto || js.ok !== kk.ok || (email !== '' && js.pedido !== email)) { malos++; if (!ej) ej = JSON.stringify([correo, c, js, kk]); }
  }
  comprueba('recuperar: 300 casos con una cartera dan el texto, el verde y el correo pedido del recuperarContrasena REAL', malos === 0, ej);
  MUT.recuperarPrioridad = true;
  const conMut = k_resultadoRecuperar('a@x.mx', ['auth/invalid-email', 'auth/too-many-requests']).texto;
  MUT.recuperarPrioridad = false;
  comprueba('prueba negativa: sin la prioridad del formato del correo, varias carteras dan otro texto', conMut !== k_resultadoRecuperar('a@x.mx', ['auth/invalid-email', 'auth/too-many-requests']).texto);
}

// Cambiar la contraseña.
{
  let malos = 0, ej = '', exitos = 0, avisos = 0, errores = 0;
  const pwds = ['', 'abc', 'abcde', 'abcdef', 'vieja1', 'nueva1', '😀😀😀', 'ñññññ', 'nueva1 '];
  const cods = [null, null, null, 'auth/invalid-credential', 'auth/wrong-password', 'auth/weak-password', 'auth/too-many-requests', 'auth/requires-recent-login'];
  const corrida = async n => {
    let m = 0;
    for (let i = 0; i < n; i++) {
      const hay = azar() < 0.93, a = uno(pwds), nn = uno(pwds), r = azar() < 0.7 ? nn : uno(pwds);
      const fr = uno(cods), fu = fr === null ? uno(cods) : null;
      const js = await jsCambiar(hay, a, nn, r, fr, fu);
      const kk = k_cambiar(hay, a, nn, r, fr, fu);
      if (!igual([js.pasos, js.vibra, js.limpio], [kk.pasos, kk.vibra, kk.limpio])) { m++; if (!ej) ej = JSON.stringify([hay, a, nn, r, fr, fu, js, kk]); }
      if (kk.limpio) exitos++; else if (kk.pasos.length === 1) avisos++; else errores++;
      if (kk.limpio && !(js.nativa.length === 1 && js.nativa[0].nueva === nn)) { m++; if (!ej) ej = 'no avisó a Kotlin de la nueva: ' + JSON.stringify(js.nativa); }
    }
    return m;
  };
  malos = await corrida(1500);
  comprueba(`cambiar la contraseña: 1,500 casos dan los mismos pasos (texto y tono), vibración y campos vacíos que _ajPasswordCambiar REAL · ${exitos} cambian, ${avisos} no pasan la validación, ${errores} con error de Firebase; y al cambiar JS avisa a Kotlin con la nueva`,
    malos === 0 && exitos > 50 && avisos > 300 && errores > 50, ej);
  MUT.cambioLargoCodePoints = true;
  const m2 = await corrida(600);
  MUT.cambioLargoCodePoints = false;
  comprueba(`prueba negativa: contando el largo por letras y no por unidades UTF-16 (como .length de JS), ${m2} de 600 difieren`, m2 > 0);
}

// Las listas y los textos, letra por letra.
{
  const litKt = nombre => { const m = KT_REGLAS.match(new RegExp('val ' + nombre + ' = listOf\\(([^)]*)\\)')); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]) : null; };
  const fijar = SRC.fijar;
  const deFijar = [...(fijar.match(/Object\.keys\(localStorage\)\.forEach\(k => \{\s*if\(([^\n]*)\) localStorage\.removeItem\(k\);/) || [, ''])[1].matchAll(/startsWith\('([^']*)'\)/g)].map(x => x[1]);
  const memFijar = [...(fijar.match(/_memoriaIABorrarPrefijos\(\[([^\]]*)\]/) || [, ''])[1].matchAll(/'([^']*)'/g)].map(x => x[1]);
  const deLimpiar = [...(SRC.limpiar.match(/Object\.keys\(localStorage\)\.forEach\(k => \{\s*if\(([^\n]*)\) localStorage\.removeItem\(k\);/) || [, ''])[1].matchAll(/startsWith\('([^']*)'\)/g)].map(x => x[1]);
  const memLimpiar = [...(SRC.limpiar.match(/_memoriaIABorrarPrefijos\(\[([^\]]*)\]/) || [, ''])[1].matchAll(/'([^']*)'/g)].map(x => x[1]);
  const ajustesJs = [...SRC.ajustes.matchAll(/'([^']*)'/g)].map(x => x[1]);
  comprueba('los prefijos que se borran al cambiar de gestor son los mismos en _fijarGestor, _limpiarCarteraAnterior y LoginReglas (PREFIJOS_CARTERA, PREFIJOS_MEMORIA, AJUSTES_POR_GESTOR)',
    deFijar.length === 6 && deFijar.includes('smsProgreso_') && igual(deFijar, deLimpiar) && igual(deFijar, litKt('PREFIJOS_CARTERA')) && igual(memFijar, memLimpiar) && igual(memFijar, litKt('PREFIJOS_MEMORIA')) && igual(ajustesJs, litKt('AJUSTES_POR_GESTOR')),
    JSON.stringify({ deFijar, deLimpiar, kt: litKt('PREFIJOS_CARTERA'), memFijar, memLimpiar, ktm: litKt('PREFIJOS_MEMORIA') }));
  const textos = [K.CREDENCIAL, K.SIN_RED, K.NO_CONFIGURADA, 'No se pudo verificar la cuenta. Intenta de nuevo.', K.SESION_NO_ABRIO, K.PASO_SONDEO, K.PASO_SESION, K.EMPATE,
    'Ya no hace falta elegir cartera: escribe tu correo y contraseña y la app reconoce sola cuál es la tuya.', '¿Cambiar de gestor?',
    'Se cierra la sesión actual y se limpia el historial de conversaciones y el avance de envío de esta cartera. Los clientes no se tocan.', '¿Cerrar sesión?', 'Cartera configurada'];
  const faltan = textos.filter(t => !KT_REGLAS.includes('"' + t + '"') || !(html.includes("'" + t + "'") || html.includes('>' + t + '<')));
  comprueba('los textos de LoginReglas son los de index.html, letra por letra (sondeo, desempate, diálogos)', faltan.length === 0, JSON.stringify(faltan));
  const botones = (leer('native-plugins/shell/java/mx/controla/convau/ShellPlugin.kt').match(/getString\("aceptar"\) \?: "([^"]*)"[\s\S]*?getString\("cancelar"\) \?: "([^"]*)"/) || []).slice(1);
  comprueba('los botones de los diálogos nativos son los de ShellPlugin.confirmar (donde pregunta JS)', igual(botones, [(KT_REGLAS.match(/BOTON_SI = "([^"]*)"/) || [])[1], (KT_REGLAS.match(/BOTON_NO = "([^"]*)"/) || [])[1]]));
}

// El cableado en el código de verdad.
{
  const enOrden = (txt, trozos) => { let d = 0; for (const x of trozos) { const i = txt.indexOf(x, d); if (i < 0) return false; d = i + x.length; } return true; };
  const ordenConfigs = [...(KT_PUENTE.match(/private val CONFIGS = mapOf\(([\s\S]*?)\n    \)/) || [, ''])[1].matchAll(/"([a-z]+)" to ConfigGestor/g)].map(m => m[1]);
  comprueba('CONFIGS de FirebaseNativeBridge va en el orden de GESTORES (decide el orden de las respuestas y del desempate)', igual(ordenConfigs, IDS), JSON.stringify([ordenConfigs, IDS]));
  const entrar = KT_NATIVO.slice(KT_NATIVO.indexOf('fun entrar('), KT_NATIVO.indexOf('private fun aplicarFijado('));
  comprueba('LoginNativo.entrar: con JS y PrefsNativas sin copiar lo deja a JS; con gestor fijo entra solo a ese; sin él, ultimoGestor → abanico → decidir → empate sin vigilante → fijarGestor → PrefsNativas y MemoriaIA → sesión nativa con su vigilante',
    enOrden(entrar, ['hayJs() && !PrefsNativas.migrado(app)', 'Resultado.AJs', 'if (fijo != null)', 'LoginReglas.TARDO_DEMASIADO', 'iniciarSesion(app, fijo.id', 'textoErrorEntrar(codigoDe(err))']) &&
    enOrden(entrar, ['fun fijarYAbrir(', 'LoginReglas.fijarGestor(id, gs)', 'LoginReglas.NO_CONFIGURADA', 'aplicarFijado(app, id, f)', 'LoginReglas.PASO_SESION', 'iniciarSesion(app, id, correo, pass)', 'Resultado.Listo(id, f.previo, f.escrituras, correo, pass, f.cambio)', 'LoginReglas.SESION_NO_ABRIO']) &&
    enOrden(entrar, ['LoginReglas.PASO_SONDEO, LoginReglas.VIGILA_SONDEO_MS', 'PrefsNativas.leer(app, "ultimoGestor")', 'LoginReglas.primeraRonda(ultimo, gs)', 'if (res.aceptaron.isEmpty()) res = sondear(LoginReglas.candidatos(LoginReglas.todos(gs), gs)', 'LoginReglas.decidir(ronda)', 'vigilar(null, 0L)', 'LoginReglas.opcionesEmpate(d.ids, gs)']) &&
    /PrefsNativas\.esNativa\(k\)\) PrefsNativas\.escribir\(app, k, v\)/.test(KT_NATIVO) && /MemoriaIA\.borrarPrefijos\(app, LoginReglas\.PREFIJOS_MEMORIA, id\)/.test(KT_NATIVO) &&
    // v421: con cambio, el avance de envío (PrefsNativas y el del Centro en memoria) se borra ANTES de escribir; y JS recibe `cambio`.
    enOrden(KT_NATIVO.slice(KT_NATIVO.indexOf('private fun aplicarFijado(')), ['if (f.cambio)', 'for (p in LoginReglas.PREFIJOS_CARTERA) if (PrefsNativas.esNativa(p))', 'PrefsNativas.borrarPrefijo(app, p)', 'CentroEnvioNativo.olvidarCartera()', 'for ((k, v) in f.escrituras)']) &&
    /d\.put\("cambio", r\.cambio\)/.test(KT_NATIVO));
  comprueba('interruptor: LoginNativo.PURO; la hoja usa el camino nativo con PURO o sin JS y el de la v418 intacto debajo; el plugin delega en LoginNativo solo con PURO',
    /const val PURO = true/.test(KT_NATIVO) && /fun usarNativo\(\): Boolean = PURO \|\| ArranqueNativo\.sinJs\(\)/.test(KT_NATIVO) &&
    /val nativo = LoginNativo\.usarNativo\(\)/.test(KT_HOJA) && /if \(nativo\) \{\s*entrarNativo\(/.test(KT_HOJA) && /entrarPorJs\(correoVal, passVal\)\n        \}/.test(KT_HOJA) &&
    /window\.doLogin\(\);/.test(KT_HOJA) && /if \(LoginNativo\.PURO\) \{\s*val motivo = LoginNativo\.mostrarDesdeJs\(act, bridge\?\.getWebView\(\)\)/.test(KT_PLUGIN));
  comprueba('con JS: la hoja entrega a JS (sesionNativa) y espera su sesión antes del revelado; sin JS revela ya; si JS no escucha, entra JS como en la v418',
    enOrden(KT_HOJA.slice(KT_HOJA.indexOf('private fun alTerminarEntrar(')), ['is LoginNativo.Resultado.Listo', '!LoginNativo.hayJs() || webView == null', 'salidas.listo(r.gestorId)', 'LoginNativo.entregarAJs(r, "login")', 'estado != Traza.ENVIADO', 'salidas.porJs()', 'iniciarSondeoDeResultado(']) &&
    /notifyListeners\("sesionNativa", d\)/.test(KT_PLUGIN) && /fun tomarEntrega\(call: PluginCall\)/.test(KT_PLUGIN));
  comprueba('JS escucha sesionNativa, sesionCerrada y gestorCambiado; la receptora sin gestor limpia ANTES de adoptar y deja seguir al módulo; la de abajo entra con signInWithEmailAndPassword; los oyentes se cablean también sin hoja',
    /LS\.addListener\('sesionNativa', d=>\{ _alSesionNativa\(d\); \}\);/.test(html) && /LS\.addListener\('sesionCerrada'/.test(html) && /LS\.addListener\('gestorCambiado'/.test(html) &&
    enOrden(SRC.entrarSin, ['window._loginNativoEntrega = async function(d){', '_credencialesNativas(g.id)', '_limpiarCarteraAnterior(d.previo, g.id, d.cambio);', '_adoptarPrefsNativas(d.prefs);', '_credencialesSondeo = cred;', "_vigilarPaso('abriendo la sesion de Firebase', 8000);", 'resolve(g);']) &&
    enOrden(html.slice(html.indexOf('// ── v419 · LOGIN NATIVO PURO, CON EL MÓDULO YA ANDANDO')), ['window._loginNativoEntrega = async function(d){', '_limpiarCarteraAnterior(d.previo, d.gestorId, d.cambio);', '_adoptarPrefsNativas(d.prefs);', 'signInWithEmailAndPassword(auth, cred.correo, cred.pass)', 'window._loginNativoCerrada = function(){', '_cablearOyentesLogin(window.Capacitor']));
  comprueba('v421 · «¿Olvidaste tu contraseña?» por el camino de JS: los dos botones (hoja y boleto) piden a JS y LEEN #login-error hasta que diga algo; ya no es mudo',
    (KT_HOJA.match(/recuperarPorJs\(webView, /g) || []).length === 2 && (KT_HOJA.match(/window\.recuperarContrasena\(\);/g) || []).length === 1 &&
    enOrden(KT_HOJA.slice(KT_HOJA.indexOf('private fun recuperarPorJs(')), ["e.textContent = ''", 'window.recuperarContrasena();', 'leerRecuperacion(wv, 0, mostrar)', 'private fun leerRecuperacion(', "document.getElementById('login-error')", 'texto.isNotBlank() -> mostrar(texto, verde)', 'RECUPERAR_SIN_RESPUESTA']));
  comprueba('sin JS: alArrancar entra con la sesión nativa guardada (activarGestor + semilla + vigilancia) o enseña la hoja; cerrar sesión y cambiar de gestor sueltan las escuchas y cierran las pantallas vivas',
    enOrden(KT_NATIVO.slice(KT_NATIVO.indexOf('fun alArrancar(')), ['FirebaseNativeBridge.tieneSesion(app, g.id)', 'FirebaseNativeBridge.activarGestor(app, g.id)', 'LoginReglas.semillaFirma(', 'vigilarSesion(app)', 'alEntrar(act)', 'mostrarLogin(act)']) &&
    enOrden(KT_NATIVO.slice(KT_NATIVO.indexOf('private fun cerrarSesionConfirmada(')), ['FirebaseNativeBridge.cerrarSesion()', 'cerrarPantallasNativas()', 'emitirSesionCerrada()', 'mostrarLogin(base)']) &&
    enOrden(KT_NATIVO.slice(KT_NATIVO.indexOf('private fun cambiarConfirmado(')), ['PrefsNativas.escribir(app, "gestorActivo", null)', 'FirebaseNativeBridge.cerrarSesion()', 'cerrarPantallasNativas()', 'emitirGestorCambiado(d)', 'mostrarLogin(base)']) &&
    enOrden(KT_PUENTE.slice(KT_PUENTE.indexOf('fun cerrarSesion()')), ['soltarVigilancia()', 'soltarEscuchas()', '.signOut()']) &&
    ['MensajeSheet', 'CarteraSheet', 'HoySheet', 'AjustesSheet'].every(x => KT_NATIVO.includes(x + '.cerrarSiEstaAbierta()')) && KT_NATIVO.includes('ShellNav.descartarHoja("clienteSheet", null)'));
  comprueba('mostrarLogin idempotente: pregunta a LoginSheet.yaEstaAbierta() y a la etiqueta antes de crear otra hoja; una hoja que Android recreó sola (sin oyentes) no cuenta como abierta',
    /return h\.isAdded && h\.dialog\?\.isShowing == true && !h\.restaurada/.test(KT_HOJA) && /restaurada = savedInstanceState != null/.test(KT_HOJA) &&
    enOrden(KT_NATIVO.slice(KT_NATIVO.indexOf('private fun mostrar(')), ['LoginSheet.yaEstaAbierta()', 'return null', 'findFragmentByTag("loginSheet")', 'dialog?.isShowing == true && !existente.restaurada) return null', 'ShellNav.mostrarUnaSola(']));
}

{
  const kt2 = await kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  comprueba('LoginReglasTest.kt es idéntico a lo que genera --junit-kotlin (casos fijos del JS real, uno por trampa)', kt2 === enRepo,
    enRepo ? 'regenerar con --junit-kotlin' : 'no existe el archivo');
}

console.log('\n  ── espejo del login nativo ──\n');
for (const h of hechos) console.log('  ✓ ' + h);
for (const f of fallos) console.log('  ✗ ' + f);
console.log('\n════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════\n');
process.exit(fallos.length ? 1 : 0);
