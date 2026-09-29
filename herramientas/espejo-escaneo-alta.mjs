#!/usr/bin/env node
/**
 * espejo-escaneo-alta.mjs — la lectura de la foto del alta, normalizada en Kotlin (v419)
 * =====================================================================
 *
 * QUÉ COMPRUEBA
 * -------------
 * EscaneoAlta.kt deja la lectura de Gemini lista para los campos de Nuevo
 * cliente igual que `_analizarImagenAlta` de www/ia-mensajes.js (la parte
 * que va después de la llamada al modelo). Kotlin no corre aquí, así que:
 *
 *   1. EJECUTA `_analizarImagenAlta` REAL —recortada de ia-mensajes.js con
 *      ALTA_CAMPOS, no copiada— en un `vm`, con la imagen y la llamada al
 *      modelo simuladas (la llamada devuelve el JSON que se quiere probar) y
 *      la fecha fija.
 *   2. TRANSCRIBE EscaneoAlta.normalizar (k_*) y compara sobre miles de
 *      lecturas al azar con las trampas: "$5,000.00", "12.500", "5000,50",
 *      "1,234,56", números, negativos, texto basura, objetos; días sin
 *      acento o en mayúsculas; teléfonos con formato o cortos; fechas
 *      válidas y no; las cifras del SRCyC; plazo × cuota que no cuadra.
 *   3. Genera EscaneoAltaTest.kt (--junit-kotlin) con casos del JS real y
 *      comprueba que el del repo sea idéntico: ahí corre el Kotlin de verdad.
 *   4. Pruebas NEGATIVAS: mutaciones de la transcripción que tiene que cazar.
 *
 * Uso:  node herramientas/espejo-escaneo-alta.mjs
 *       node herramientas/espejo-escaneo-alta.mjs --junit-kotlin
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const RUTA_TEST = join(RAIZ, 'native-plugins', 'nucleo', 'test', 'mx', 'controla', 'convau', 'EscaneoAltaTest.kt');
const js = readFileSync(join(RAIZ, 'www', 'ia-mensajes.js'), 'utf8');
const kt = readFileSync(join(RAIZ, 'native-plugins', 'nucleo', 'java', 'mx', 'controla', 'convau', 'EscaneoAlta.kt'), 'utf8');

function recortar(txt, inicio, abre = '{') {
  const i = txt.indexOf(inicio);
  if (i < 0) throw new Error('no se encontró: ' + inicio);
  let k = txt.indexOf(abre, i), prof = 0;
  const cierra = abre === '{' ? '}' : ']';
  const pila = [];
  for (; k < txt.length; k++) {
    const c = txt[k], s = txt[k + 1];
    if (pila.length && pila[pila.length - 1] !== abre) {
      const q = pila[pila.length - 1];
      if (c === '\\') { k++; continue; }
      if (q === '`' && c === '$' && s === '{') { pila.push(abre); prof++; k++; continue; }
      if (c === q) pila.pop();
      continue;
    }
    if (c === '/' && s === '/') { k = txt.indexOf('\n', k); continue; }
    if (c === '/' && s === '*') { k = txt.indexOf('*/', k) + 1; continue; }
    if (c === '/' && /[=(,:!&|?]\s*$/.test(txt.slice(Math.max(0, k - 3), k))) {   // regex literal
      k++; while (k < txt.length && txt[k] !== '/') { if (txt[k] === '\\') k++; if (txt[k] === '[') { while (txt[k] !== ']') k++; } k++; } continue;
    }
    if (c === '"' || c === "'" || c === '`') { pila.push(c); continue; }
    if (c === abre) { prof++; pila.push(abre); }
    else if (c === cierra) { prof--; pila.pop(); if (prof === 0) break; }
  }
  return txt.slice(i, k + 1);
}

// ── LADO JS REAL ─────────────────────────────────────────────────────
const RealDate = Date;
const AHORA = new RealDate(2026, 8, 29, 11, 0, 0).getTime();   // 29/9/2026
class FechaFija extends RealDate { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
const codigo = recortar(js, 'const ALTA_CAMPOS', '[') + ';\n' + recortar(js, 'async function _analizarImagenAlta(');
const ctx = vm.createContext({
  Date: FechaFija, window: { _traza() {} }, Math, Number, String, isFinite, parseFloat, JSON,
  ESCANEO_NORMAL: {}, ESCANEO_DEGRADADO: {}, _SIN_TIEMPO: Symbol('sin'),
  prepararImagen: async () => ({ kb: 1 }), _paso() {}, _ex: null,
});
vm.runInContext(codigo + '\nvar _pedirLecturaAlta = async () => _ex;\nthis._analizar = _analizarImagenAlta;', ctx);
async function realJs(ex) {
  ctx._ex = ex;
  try { const r = await ctx._analizar('data:'); return { lim: r.lim, avisoCuadre: r.avisoCuadre }; }
  catch (e) { return { error: String(e.message) }; }
}

// ── LADO KOTLIN: EscaneoAlta.kt transcrito ───────────────────────────
const MUT = { milesSiempre: false, sinAcentoNo: false, cuadreAlRevés: false, truncar: false };
const k_verdadero = v => v != null && v !== false && v !== 0 && v !== '' && !(typeof v === 'number' && isNaN(v));
const k_texto = v => v == null ? 'null' : Array.isArray(v) ? v.map(x => x == null ? '' : k_texto(x)).join(',') : typeof v === 'object' ? '[object Object]' : String(v);
const k_trim = s => s.replace(/^[\s﻿\xA0]+|[\s﻿\xA0]+$/g, '');
let fmtLocal = null;
function k_num(v) {
  if (v == null) return null;
  let t = k_texto(v).replace(/[^0-9.,]/g, '');
  if (!t) return null;
  const uno = (t.match(/[.,]/g) || []).length === 1;
  if ((uno || MUT.milesSiempre) && /[.,]\d{3}$/.test(t)) t = t.replace(/[.,]/g, '');
  else {
    const p = t.lastIndexOf('.'), c = t.lastIndexOf(',');
    if (p > -1 && p > c) t = t.replace(/,/g, '');
    else if (c > -1 && /,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/[.,]/g, '');
  }
  const m = /^(\d+(\.\d*)?|\.\d+)/.exec(t);
  let n = m ? Number(m[0]) : NaN;
  if (isFinite(n)) { const piso = Math.floor(n); n = (n - piso >= 0.5 && !MUT.truncar) ? piso + 1 : piso; }
  return (isFinite(n) && n >= 0) ? String(n + 0) : null;
}
const k_mny = v => { const n = k_num(v); return n != null ? '$' + fmtLocal(Number(n)) : null; };
const k_sinAcentos = s => MUT.sinAcentoNo ? s : s.normalize('NFD').replace(/[̀-ͯ]/g, '');
function k_normalizar(ex, hoy) {
  const lim = {};
  lim.numCliente = ex.numCliente != null ? k_trim(k_texto(ex.numCliente)).slice(0, 40) : null;
  lim.nombre = ex.nombre != null ? k_trim(k_texto(ex.nombre)).slice(0, 80) : null;
  lim.telefono = ex.telefono != null ? k_texto(ex.telefono).replace(/[^0-9]/g, '').slice(-10) : null;
  lim.domicilio = ex.domicilio != null ? k_trim(k_texto(ex.domicilio)).slice(0, 200) : null;
  lim.tipo = (ex.tipo === 'convenio' || ex.tipo === 'ruta') ? ex.tipo : null;
  lim.diaPago = null;
  lim.deudaTotal = k_num(ex.deudaTotal); lim.pagoInicial = k_num(ex.pagoInicial);
  lim.numeroPagos = k_num(ex.numeroPagos); lim.cuotaSemanal = k_num(ex.cuotaSemanal);
  if (lim.telefono && lim.telefono.length < 10) lim.telefono = null;
  const notas = [];
  lim.fechaInicio = (k_verdadero(ex.fechaInicio) && /^\d{4}-\d{2}-\d{2}$/.test(k_trim(k_texto(ex.fechaInicio)))) ? k_trim(k_texto(ex.fechaInicio)) : null;
  if (k_verdadero(ex.srcPlanPago)) notas.push('Segmento/plan: ' + k_trim(k_texto(ex.srcPlanPago)).slice(0, 40));
  if (k_mny(ex.srcSaldoActual)) notas.push('Saldo actual (lo que resta hoy): ' + k_mny(ex.srcSaldoActual));
  if (k_verdadero(ex.srcProximoRecibo)) notas.push('Próximo recibo: ' + k_trim(k_texto(ex.srcProximoRecibo)).slice(0, 40));
  if (k_num(ex.srcRecibosAtrasados) != null) notas.push('Recibos atrasados: ' + k_num(ex.srcRecibosAtrasados));
  for (const [c, e] of [['srcSaldoTotal', 'Saldo total'], ['srcPagoRequerido', 'Pago requerido'], ['srcPagoSugerido', 'Pago sugerido'],
                        ['srcPagoLiquidar', 'Pago para liquidar'], ['srcImporteAtraso', 'Importe en atraso'], ['srcMoratorio', 'Moratorio']]) {
    if (k_mny(ex[c])) notas.push(e + ': ' + k_mny(ex[c]));
  }
  if (k_num(ex.srcPeriodoAtraso) != null) notas.push('Periodos de atraso: ' + k_num(ex.srcPeriodoAtraso));
  lim.notas = notas.length ? ('Leído del Sistema Regional el ' + hoy + ':\n· ' + notas.join('\n· ')) : null;
  if (k_verdadero(ex.diaPago)) {
    const d = k_sinAcentos(k_texto(ex.diaPago).toLowerCase());
    const hit = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].find(x => k_sinAcentos(x.toLowerCase()) === d);
    if (hit) lim.diaPago = hit;
  }
  let aviso = '';
  const np = Number(lim.numeroPagos), cu = Number(lim.cuotaSemanal), dt = Number(lim.deudaTotal);
  if (np > 0 && cu > 0 && dt > 0) {
    const esperado = np * cu, desvio = Math.abs(esperado - dt) / dt;
    if (MUT.cuadreAlRevés ? desvio < 0.02 : desvio > 0.02) aviso = `⚠️ No cuadra: ${np} pagos × $${fmtLocal(cu)} = $${fmtLocal(esperado)}, pero la deuda leída es $${fmtLocal(dt)}. Revisa esos tres números contra la pantalla antes de aplicar.`;
  }
  const CAMPOS = ['numCliente', 'nombre', 'telefono', 'domicilio', 'tipo', 'diaPago', 'deudaTotal', 'pagoInicial', 'numeroPagos', 'cuotaSemanal', 'fechaInicio', 'notas'];
  if (!CAMPOS.some(k => lim[k] != null)) return { error: 'No se leyó ningún dato. Acerca más la cámara o mejora la luz.' };
  return { lim, avisoCuadre: aviso };
}
fmtLocal = n => Number(n).toLocaleString('es-MX');
const HOY = new FechaFija().toLocaleDateString('es-MX');

// ── Lecturas al azar ─────────────────────────────────────────────────
let semilla = 419;
const azar = () => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla / 0x7fffffff; };
const uno = a => a[Math.floor(azar() * a.length)];
const IMPORTES = ['$5,000.00', '1.234.567', '12,345.678', '12.500', '5000,50', '1,234,56', '5,000,000', '750', 750, 1234.5, -300, '0', 'sin dato', '', '$ 1 250', '12,5', '3.000,75', null, { a: 1 }, [5000], '.5', '1.2.3'];
const DIAS = ['Lunes', 'miercoles', 'MIÉRCOLES', 'Sábado', 'sabado', 'domingo ', 'Juev', '', null, 3];
const TELS = ['834 123 4567', '(834)123-4567', '52 834 123 4567', '12345', 8341234567, '', '-', null];
const FECHAS = ['2026-06-27', ' 2026-06-27 ', '27/06/2026', '2026-6-7', '', null, 20260627];
function lecturaAlAzar() {
  const ex = {};
  if (azar() < 0.04) return ex;
  const pon = (k, pool, p = 0.7) => { if (azar() < p) ex[k] = uno(pool); };
  pon('numCliente', ['0101-08757-5796-62', ' 12345 ', 1234567, '', null, 'x'.repeat(60)]);
  pon('nombre', ['Kenia Judith Ruvalcaba', ' RUVALCABA HERNANDEZ KENIA ', '', null, 'n'.repeat(100)]);
  pon('telefono', TELS); pon('domicilio', ['Calle 5 #12, Centro, Victoria', '  ', 'd'.repeat(250), null]);
  pon('tipo', ['convenio', 'ruta', 'Convenio', 'SIN PLAN', null, 1]);
  pon('diaPago', DIAS); pon('fechaInicio', FECHAS, 0.4);
  for (const k of ['deudaTotal', 'pagoInicial', 'numeroPagos', 'cuotaSemanal']) pon(k, IMPORTES);
  if (azar() < 0.3) { ex.numeroPagos = uno([12, 20, '24']); ex.cuotaSemanal = uno([250, '300', 500]); ex.deudaTotal = uno([3000, 6000, 12000, '7,500']); }
  for (const k of ['srcSaldoTotal', 'srcPagoRequerido', 'srcPagoSugerido', 'srcPagoLiquidar', 'srcImporteAtraso', 'srcMoratorio', 'srcSaldoActual', 'srcPeriodoAtraso', 'srcRecibosAtrasados']) pon(k, IMPORTES, 0.25);
  pon('srcPlanPago', ['SIN PLAN', ' Segmento A ', '', 0], 0.25); pon('srcProximoRecibo', ['03/10/2026 $250.00', '', null], 0.25);
  return ex;
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── JUnit generado ───────────────────────────────────────────────────
function kLit(v, ind) {
  const sp = ' '.repeat(ind);
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return '"' + [...v].map(ch => { const c = ch.codePointAt(0); if (ch === '"' || ch === '\\' || ch === '$') return '\\' + ch; if (c < 32 || c > 126) return c > 0xFFFF ? ch : '\\u' + c.toString(16).toUpperCase().padStart(4, '0'); return ch; }).join('') + '"';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isInteger(v) ? v + 'L' : String(v);
  if (Array.isArray(v)) return v.length ? 'listOf<Any?>(' + v.map(x => kLit(x, ind + 4)).join(', ') + ')' : 'emptyList<Any?>()';
  const ks = Object.keys(v);
  return ks.length ? 'mapOf<String, Any?>(\n' + ks.map(k => sp + '    ' + kLit(k, 0) + ' to ' + kLit(v[k], ind + 4)).join(',\n') + '\n' + sp + ')' : 'emptyMap<String, Any?>()';
}
async function kotlinDeLaPrueba() {
  semilla = 7;
  const casos = [];
  for (let i = 0; i < 40; i++) casos.push(lecturaAlAzar());
  casos.push({ numeroPagos: 12, cuotaSemanal: 250, deudaTotal: 4000 });
  casos.push({ srcPagoRequerido: '$1,696.00', srcPlanPago: 'SIN PLAN', srcPeriodoAtraso: '3' });
  casos.push({ tipo: 'SIN PLAN', telefono: '12345' });
  casos.push({});
  const L = [];
  const p = s => L.push(s);
  p('package mx.controla.convau');
  p('');
  p('import org.junit.Assert.assertEquals');
  p('import org.junit.Assert.fail');
  p('import org.junit.Test');
  p('');
  p('/**');
  p(' * EscaneoAltaTest — la lectura de la foto del alta, igual que JS (v419).');
  p(' *');
  p(' * ESTE ARCHIVO LO GENERA UNA HERRAMIENTA Y NO SE EDITA A MANO:');
  p(' *');
  p(' *     node herramientas/espejo-escaneo-alta.mjs --junit-kotlin \\');
  p(' *         > native-plugins/nucleo/test/mx/controla/convau/EscaneoAltaTest.kt');
  p(' *');
  p(' * Los esperados salen de EJECUTAR _analizarImagenAlta de www/ia-mensajes.js.');
  p(' */');
  p('class EscaneoAltaTest {');
  p('');
  p('    private val hoy = ' + kLit(HOY, 0));
  let i = 0;
  for (const ex of casos) {
    i++;
    const r = await realJs(JSON.parse(JSON.stringify(ex)));
    p('');
    p('    @Test');
    p('    fun caso' + i + '() {');
    p('        val ex: Map<String, Any?> = ' + kLit(JSON.parse(JSON.stringify(ex)), 8));
    if (r.error) {
      p('        try {');
      p('            EscaneoAlta.normalizar(ex, hoy)');
      p('            fail("JS lanza: " + ' + kLit(r.error, 0) + ')');
      p('        } catch (e: EscaneoAlta.SinDatos) {');
      p('            assertEquals(' + kLit(r.error, 0) + ', e.message)');
      p('        }');
    } else {
      p('        val r = EscaneoAlta.normalizar(ex, hoy)');
      p('        assertEquals(' + kLit(r.lim, 8) + ', r.lim)');
      p('        assertEquals(' + kLit(r.avisoCuadre, 0) + ', r.avisoCuadre)');
    }
    p('    }');
  }
  p('}');
  return L.join('\n') + '\n';
}
if (ARGS.includes('--junit-kotlin')) { process.stdout.write(await kotlinDeLaPrueba()); process.exit(0); }

// ── Las comprobaciones ───────────────────────────────────────────────
const hechos = [], fallos = [];
const comprueba = (que, ok, det) => (ok ? hechos : fallos).push(que + (!ok && det ? '\n      ' + det : ''));
async function corrida(n) {
  let malos = 0, ej = '', errores = 0, avisos = 0, notas = 0;
  for (let i = 0; i < n; i++) {
    const ex = JSON.parse(JSON.stringify(lecturaAlAzar()));
    const a = await realJs(JSON.parse(JSON.stringify(ex)));
    const b = k_normalizar(JSON.parse(JSON.stringify(ex)), HOY);
    if (a.error) errores++; else { if (a.avisoCuadre) avisos++; if (a.lim.notas) notas++; }
    if (!igual(a, b)) { malos++; if (!ej) ej = JSON.stringify(ex) + '\n      JS ' + JSON.stringify(a) + '\n      port ' + JSON.stringify(b); }
  }
  return { malos, ej, errores, avisos, notas };
}
{
  semilla = 419;
  const r = await corrida(6000);
  comprueba(`6,000 lecturas al azar: EscaneoAlta.normalizar da lo mismo que _analizarImagenAlta (${r.errores} «no se leyó ningún dato», ${r.avisos} «No cuadra», ${r.notas} con notas del SRCyC)`,
    r.malos === 0 && r.avisos > 50 && r.notas > 500 && r.errores > 50, r.ej);
}
for (const [m, que] of [['milesSiempre', 'el separador de miles sin mirar cuántos hay'], ['sinAcentoNo', 'el día comparado con acentos'],
                        ['cuadreAlRevés', 'el aviso de cuadre al revés'], ['truncar', 'truncar en vez de Math.round']]) {
  MUT[m] = true; semilla = 11;
  const { malos } = await corrida(1500);
  MUT[m] = false;
  comprueba(`prueba negativa: con ${que}, ${malos} de 1,500 lecturas difieren`, malos > 0);
}
{
  const gen = await kotlinDeLaPrueba();
  const enRepo = existsSync(RUTA_TEST) ? readFileSync(RUTA_TEST, 'utf8') : '';
  comprueba('EscaneoAltaTest.kt es lo que genera --junit-kotlin', gen === enRepo, enRepo ? 'regenerar con --junit-kotlin' : 'no existe el archivo');
}
comprueba('EscaneoAlta.kt tiene los textos de JS (sin datos, No cuadra, notas del SRCyC)',
  ['No se leyó ningún dato. Acerca más la cámara o mejora la luz.', 'Revisa esos tres números contra la pantalla antes de aplicar.',
   'Leído del Sistema Regional el ', 'Saldo actual (lo que resta hoy): ', 'Periodos de atraso: '].every(t => kt.includes(t) && js.includes(t)));
console.log('\n  ── espejo del escaneo del alta ──');
for (const h of hechos) console.log('  ✓ ' + h);
for (const f of fallos) console.log('  ✗ ' + f);
console.log('\n════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════\n');
process.exit(fallos.length ? 1 : 0);
