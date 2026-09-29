#!/usr/bin/env node
/**
 * EL RELOJ DEL VIAJE (v411)
 * =====================================================================
 * Un toque en la barra nativa viaja Kotlin -> JS -> Kotlin antes de que
 * aparezca la pantalla nueva. Si tarda más de 1,2 s, el reloj de cierre
 * vence sin que haya llegado nadie: la raíz de las «ventanas muertas».
 *
 * La v411 mide ese viaje por tramos y despierta el WebView antes de
 * hablarle. Esta prueba comprueba las dos cosas:
 *
 *   A. Se ejecuta el navegarA() REAL de www/index.html en un `vm`: con
 *      la hora del toque anota «nav/viaje» con los dos tramos de JS;
 *      sin ella (atajos, navegador) no anota nada; y sigue llamando a
 *      showView con la vista correcta.
 *   B. Lectura del Kotlin: ShellPlugin manda la hora ("t"), el menú
 *      despierta el WebView ANTES de emitir, y onActivityResumed anota
 *      «ShellNav.viaje». Si alguien los quita, esto lo dice.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(RAIZ, 'www', 'index.html'), 'utf8');
const KT = join(RAIZ, 'native-plugins', 'shell', 'java', 'mx', 'controla', 'convau');
const shellNav = readFileSync(join(KT, 'ShellNav.kt'), 'utf8');
const shellPlugin = readFileSync(join(KT, 'ShellPlugin.kt'), 'utf8');

const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) =>
  (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '  — ' + detalle : ''));

// ── A · el navegarA real ─────────────────────────────────────────────
const ini = html.indexOf('window.navegarA = function(');
const fin = html.indexOf('\n};', ini);
const codigo = html.slice(ini, fin + 3);
const TAB_A_VISTA = html.match(/const _TAB_A_VISTA = \{[^}]*\};/)[0];

function correr(tab, tToque, demoraShowView = 0) {
  const trazas = [], vistas = [], otras = [];
  const ctx = vm.createContext({
    Date,
    window: {
      _traza: (d, e) => trazas.push(d + ' — ' + e),
      showView: (v) => { vistas.push(v); const h = Date.now() + demoraShowView; while (Date.now() < h) {} },
      abrirNuevoCliente: () => otras.push('nuevo'),
      abrirHubMensajes: () => otras.push('mensajes'),
    },
  });
  vm.runInContext(TAB_A_VISTA + '\n' + codigo, ctx);
  ctx.window.navegarA(tab, tToque);
  return { trazas, vistas, otras };
}

{
  const r = correr('cartera', Date.now() - 300, 40);
  comprueba('A · Cartera sigue entrando por showView("dashboard")',
    r.vistas.length === 1 && r.vistas[0] === 'dashboard', JSON.stringify(r.vistas));
  const t = r.trazas.find(x => x.startsWith('nav/viaje'));
  comprueba('A · con la hora del toque anota nav/viaje', !!t, JSON.stringify(r.trazas));
  const m = t && t.match(/cartera · toque→JS (\d+) ms · armado (\d+) ms/);
  comprueba('A · la línea trae los dos tramos en ms', !!m, t);
  comprueba('A · toque→JS mide el retraso real (~300 ms)',
    m && +m[1] >= 290 && +m[1] < 1000, m && m[1]);
  comprueba('A · armado mide lo que tardó showView (~40 ms)',
    m && +m[2] >= 35 && +m[2] < 500, m && m[2]);
}
{
  const r = correr('hoy', undefined);
  comprueba('A · sin hora del toque (atajo, navegador) no anota nada',
    r.trazas.length === 0 && r.vistas[0] === 'hoy', JSON.stringify(r));
}
{
  const r = correr('nuevo', Date.now() - 5);
  comprueba('A · «nuevo» sigue abriendo el alta y anota su viaje',
    r.otras[0] === 'nuevo' && r.vistas.length === 0 && r.trazas.length === 1, JSON.stringify(r));
}
{
  const ctx = vm.createContext({ Date, window: {
    _traza: () => { throw new Error('traza rota'); },
    showView: () => {}, abrirNuevoCliente() {}, abrirHubMensajes() {} } });
  vm.runInContext(TAB_A_VISTA + '\n' + codigo, ctx);
  let lanzo = null;
  try { ctx.window.navegarA('ajustes', Date.now()); } catch (e) { lanzo = e; }
  comprueba('A · una traza que revienta no rompe la navegación', lanzo === null, lanzo && lanzo.message);
}
comprueba('A · el oyente de "navegar" le pasa la hora a navegarA',
  html.includes("SP.addListener('navegar', d=>{ window.navegarA(d && d.tab, d && d.t); });"));

// ── B · el lado Kotlin ───────────────────────────────────────────────
comprueba('B · ShellPlugin manda la hora del toque ("t")',
  /datos\.put\("t", System\.currentTimeMillis\(\)\)/.test(shellPlugin));
const menu = shellNav.slice(shellNav.indexOf('nav.setOnItemSelectedListener { item ->'));
const iDesp = menu.indexOf('despertarWebView()');
const iEmit = menu.indexOf('ShellPlugin.emitirNavegar(destino)');
comprueba('B · el menú despierta el WebView ANTES de emitir',
  iDesp > 0 && iEmit > 0 && iDesp < iEmit, `despertar@${iDesp} emitir@${iEmit}`);
comprueba('B · el menú apunta la hora del toque antes de emitir',
  menu.indexOf('toqueMenuMs = android.os.SystemClock.uptimeMillis()') > 0 &&
  menu.indexOf('toqueMenuMs = android.os.SystemClock.uptimeMillis()') < iEmit);
const reanudar = shellNav.slice(shellNav.indexOf('override fun onActivityResumed(a: Activity)'));
const iViaje = reanudar.indexOf('"ShellNav.viaje"');
const iPend = reanudar.indexOf('val pendiente = refPorCerrar?.get()');
comprueba('B · onActivityResumed anota ShellNav.viaje ANTES de resolver el cierre',
  iViaje > 0 && iPend > 0 && iViaje < iPend, `viaje@${iViaje} pendiente@${iPend}`);
comprueba('B · la v410 está puesta: CERRAR_AL_VENCER = false y soltarSinCerrar',
  /private const val CERRAR_AL_VENCER = false/.test(shellNav) &&
  /else \{\s*soltarSinCerrar\(saliente, tabPropia\)\s*\}/.test(shellNav));

console.log('');
console.log('  ── el reloj del viaje ──');
for (const h of hechos) console.log(h);
for (const f of fallos) console.log(f);
console.log('');
console.log('════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
