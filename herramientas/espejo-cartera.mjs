#!/usr/bin/env node
/**
 * espejo-cartera.mjs — comprobar el port SIN compilar Kotlin
 *
 * ─────────────────────────────────────────────────────────────────
 * QUÉ PROBLEMA RESUELVE
 * ─────────────────────────────────────────────────────────────────
 * Kotlin no se puede ejecutar aquí, así que un fallo de lógica en
 * Cartera.kt solo aparece cuando el CI corre las pruebas — y cada vuelta
 * cuesta una compilación entera. La primera entrega del núcleo falló
 * justo así: un `return` de más que el JS no tenía.
 *
 * Este archivo transcribe Cartera.kt a JavaScript, línea por línea, y
 * compara su resultado contra el JS de producción sobre los mismos
 * casos. Si los dos coinciden aquí, la prueba de JUnit va a pasar.
 *
 * ─────────────────────────────────────────────────────────────────
 * LO QUE ESTE ESPEJO NO PUEDE VER
 * ─────────────────────────────────────────────────────────────────
 * Comprueba la LÓGICA, no el Kotlin. No detecta un error de tipos, un
 * import que falta ni una API mal usada — eso lo sigue diciendo el
 * compilador y nadie más. Sirve para lo que de verdad falla en un port:
 * una condición de más, un redondeo distinto, un caso límite que se
 * comporta al revés.
 *
 * Y tiene un coste que conviene tener presente: si Cartera.kt cambia,
 * hay que cambiar esto a mano. Es una tercera copia de la misma regla.
 * Se acepta mientras dure la migración, porque el trabajo que ahorra
 * —una compilación por error— es mayor que el de mantenerlo. El día que
 * el JS de producción desaparezca, este archivo desaparece con él.
 *
 * Uso:  node herramientas/espejo-cartera.mjs
 */

// ── LADO KOTLIN: transcripción literal de Cartera.kt ──────────────────

const MS_DIA = 86400000;
const MS_SEMANA = 7 * MS_DIA;
const DIAS_SEMANA = { Domingo: 0, Lunes: 1, Martes: 2, 'Miércoles': 3, Jueves: 4, Viernes: 5, 'Sábado': 6 };
const ATRASO_BATALLOZO = 2, HUECOS_BATALLOZO = 3, HUECOS_BUENA = 1, DIAS_HUECO = 11;

/** Cartera.fechaAMs — medianoche LOCAL, como hace Calendar. */
function k_fechaAMs(iso) {
  if (iso == null) return null;
  const p = String(iso).trim().split('-');
  if (p.length !== 3) return null;
  const a = parseInt(p[0], 10), m = parseInt(p[1], 10);
  const d = parseInt(String(p[2]).split('T')[0], 10);
  if (!isFinite(a) || !isFinite(m) || !isFinite(d)) return null;
  return new Date(a, m - 1, d, 0, 0, 0, 0).getTime();
}

/** Cartera.fechaDmyAMs */
function k_fechaDmyAMs(dmy) {
  if (dmy == null) return null;
  const m = String(dmy).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return null;
  const d = +m[1], mes = +m[2];
  let a = +m[3];
  if (a < 100) a += 2000;
  return new Date(a, mes - 1, d, 0, 0, 0, 0).getTime();
}

/** Cartera.pagoIdx — null equivale al NaN del JS de producción. */
function k_pagoIdx(c, ahora) {
  const ini = k_fechaAMs(c.fechaInicio);
  if (ini === null) return null;
  const transcurridas = Math.floor((ahora - ini) / MS_SEMANA) + 1;
  return Math.min(transcurridas, c.numeroPagos || 0);
}

/** Cartera.estado */
function k_estado(c, ahora) {
  if (c.tipo === 'ruta') return c.liquidadoManual ? 'liquidado' : 'ruta';
  if ((c.pagosRealizados || 0) >= (c.numeroPagos || 0)) return 'liquidado';
  const idx = k_pagoIdx(c, ahora);
  if (idx !== null && idx > (c.pagosRealizados || 0)) return 'vencido';
  return 'activo';
}

/** Cartera.saldo */
function k_saldo(c) {
  if (c.tipo === 'ruta') return 0;
  if ((c.numeroPagos || 0) <= 0 || (c.cuotaSemanal || 0) <= 0) return 0;
  return Math.max(0, c.numeroPagos - (c.pagosRealizados || 0)) * c.cuotaSemanal;
}

/** Cartera.atraso */
function k_atraso(c, ahora) {
  const idx = k_pagoIdx(c, ahora);
  if (idx === null) return null;
  return Math.max(0, idx - (c.pagosRealizados || 0));
}

/** Cartera.calidadAuto */
function k_calidadAuto(c, ahora) {
  if (c.tipo === 'ruta') return null;
  const at = k_atraso(c, ahora);
  const fechas = (c.historialPagos || []).map(k_fechaDmyAMs).filter(x => x !== null).sort((a, b) => a - b);
  let huecos = 0;
  for (let i = 1; i < fechas.length; i++) {
    if ((fechas[i] - fechas[i - 1]) / MS_DIA > DIAS_HUECO) huecos++;
  }
  if ((at !== null && at >= ATRASO_BATALLOZO) || huecos >= HUECOS_BATALLOZO) return 'batallozo';
  if (at !== null && at <= 0 && huecos <= HUECOS_BUENA) return 'buena';
  return 'regular';
}

/** Cartera.calidad */
function k_calidad(c, ahora) {
  if (c.tipo === 'ruta') return null;
  return c.calidadPagoManual || k_calidadAuto(c, ahora);
}

/** Cartera.tocaHoy */
function k_tocaHoy(c, ahora) {
  if (k_estado(c, ahora) === 'liquidado') return false;
  const dia = DIAS_SEMANA[c.diaPago];
  if (dia === undefined) return false;
  return new Date(ahora).getDay() === dia;
}

// ── LADO JS DE PRODUCCIÓN: copia literal de index.html ────────────────
// Con sus NaN y sus casos raros. NO se toca para que coincida: si hay
// diferencia, es el Kotlin el que tiene que cambiar.

function js_pagoIdx(c, ahora) {
  const ini = new Date(c.fechaInicio);
  return Math.min(Math.floor((ahora - ini) / (7 * 864e5)) + 1, c.numeroPagos);
}
function js_estado(c, ahora) {
  if (c.tipo === 'ruta') return c.liquidadoManual ? 'liquidado' : 'ruta';
  if ((c.pagosRealizados || 0) >= c.numeroPagos) return 'liquidado';
  if (js_pagoIdx(c, ahora) > (c.pagosRealizados || 0)) return 'vencido';
  return 'activo';
}
function js_saldo(c) {
  if (!c || c.tipo === 'ruta') return 0;
  const t = c.numeroPagos, q = c.cuotaSemanal;
  if (!(t > 0) || !(q > 0)) return 0;
  const s = Math.round(Math.max(0, (t - (c.pagosRealizados || 0)) * q));
  return isFinite(s) ? s : 0;
}
function js_atraso(c, ahora) { return Math.max(0, js_pagoIdx(c, ahora) - (c.pagosRealizados || 0)); }
function js_dmy(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return null;
  let y = +m[3]; if (y < 100) y += 2000;
  const dt = new Date(y, +m[2] - 1, +m[1]);
  return isNaN(dt.getTime()) ? null : dt;
}
function js_calidadAuto(c, ahora) {
  if (!c || c.tipo === 'ruta') return null;
  const atraso = Math.max(0, js_pagoIdx(c, ahora) - (c.pagosRealizados || 0));
  const f = (c.historialPagos || []).map(js_dmy).filter(Boolean).sort((a, b) => a - b);
  let h = 0;
  for (let i = 1; i < f.length; i++) if ((f[i] - f[i - 1]) / 864e5 > DIAS_HUECO) h++;
  if (atraso >= ATRASO_BATALLOZO || h >= HUECOS_BATALLOZO) return 'batallozo';
  if (atraso <= 0 && h <= HUECOS_BUENA) return 'buena';
  return 'regular';
}
function js_calidad(c, ahora) {
  if (!c || c.tipo === 'ruta') return null;
  return c.calidadPagoManual || js_calidadAuto(c, ahora);
}
function js_tocaHoy(c, ahora) {
  return js_estado(c, ahora) !== 'liquidado' && DIAS_SEMANA[c.diaPago] === new Date(ahora).getDay();
}

// ── Comparación ──────────────────────────────────────────────────────
// NaN del JS y null del Kotlin son el mismo caso: "no se pudo calcular".

const igual = (a, b) => (Number.isNaN(a) && b === null) || (a === b) ||
  (a === undefined && b === null) || (a === null && b === null);

export function comparar(casos, ahora) {
  const fallos = [];
  for (const c of casos) {
    const pares = [
      ['pagoIdx', js_pagoIdx(c, ahora), k_pagoIdx(c, ahora)],
      ['estado', js_estado(c, ahora), k_estado(c, ahora)],
      ['saldo', js_saldo(c), k_saldo(c)],
      ['atraso', js_atraso(c, ahora), k_atraso(c, ahora)],
      ['calidad', js_calidad(c, ahora), k_calidad(c, ahora)],
      ['tocaHoy', js_tocaHoy(c, ahora), k_tocaHoy(c, ahora)],
    ];
    for (const [campo, js, kt] of pares) {
      if (!igual(js, kt)) fallos.push({ caso: c.n || c.nombre, campo, js, kotlin: kt });
    }
  }
  return fallos;
}

export const _kotlin = { k_pagoIdx, k_estado, k_saldo, k_atraso, k_calidad, k_tocaHoy, k_fechaAMs, k_fechaDmyAMs };
export const _js = { js_pagoIdx, js_estado, js_saldo, js_atraso, js_calidad, js_tocaHoy };
