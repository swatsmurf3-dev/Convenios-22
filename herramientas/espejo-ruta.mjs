#!/usr/bin/env node
/**
 * espejo-ruta.mjs — comprobar el port de Ruta.kt SIN compilar Kotlin
 *
 * ─────────────────────────────────────────────────────────────────
 * MISMO OFICIO QUE espejo-cartera.mjs
 * ─────────────────────────────────────────────────────────────────
 * Transcribe Ruta.kt a JavaScript línea por línea y compara su
 * resultado contra el JS que hoy corre en index.html, sobre los mismos
 * casos. Si los dos coinciden aquí, la prueba de JUnit va a pasar.
 *
 * Comprueba la LÓGICA, no el Kotlin: no ve un error de tipos ni un
 * import que falte. Eso lo sigue diciendo el compilador y nadie más.
 *
 * ─────────────────────────────────────────────────────────────────
 * LO QUE ESTE ESPEJO VIGILA DE VERDAD
 * ─────────────────────────────────────────────────────────────────
 * Tres cosas que en un port de esta lógica se rompen solas:
 *
 *   1. EL EMPATE. `_ordenarPorProximidad` usa `d < distMin` estricto,
 *      así que con dos casas a la misma distancia gana la que venía
 *      antes en la lista. Un `<=` daría la otra. Es invisible hasta
 *      que la ruta de un día sale en orden distinto sin motivo.
 *
 *   2. LA FECHA DE HOY. El JS compara el historial contra
 *      `toLocaleDateString('es-MX')`, que da "12/8/2026" — sin ceros
 *      delante. El formateador de Android para es-MX da "12/08/2026".
 *      Con esa diferencia, NINGÚN cobro de hoy se reconocería y todos
 *      los clientes ya cobrados volverían a aparecer en la ruta.
 *
 *   3. EL ORDEN SIN GPS. Cuando no hay ubicación del cobrador, el JS
 *      no ordena: devuelve la lista tal cual con dist 0. Un port que
 *      "ordenara igual desde 0,0" mandaría al gestor al otro lado de
 *      la ciudad.
 *
 * Uso:  node herramientas/espejo-ruta.mjs
 */

const DIAS_SEMANA = { Domingo: 0, Lunes: 1, Martes: 2, 'Miércoles': 3, Jueves: 4, Viernes: 5, 'Sábado': 6 };
const R_TIERRA_KM = 6371;

// ── LADO KOTLIN: transcripción literal de Ruta.kt ─────────────────────

/** Ruta.distanciaKm */
function k_distanciaKm(lat1, lng1, lat2, lng2) {
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.pow(Math.sin(dLat / 2), 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.pow(Math.sin(dLng / 2), 2);
  return R_TIERRA_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Ruta.fechaHoyMx — a mano, NO con un formateador de locale. Ver punto 2. */
function k_fechaHoyMx(ahoraMs) {
  const d = new Date(ahoraMs);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/** Ruta.ordenarPorProximidad */
function k_ordenarPorProximidad(clientes, inicioLat, inicioLng) {
  const rest = [...clientes];
  const orden = [];
  let actualLat = inicioLat, actualLng = inicioLng;
  while (rest.length) {
    let idxMin = 0, distMin = Infinity;
    for (let i = 0; i < rest.length; i++) {
      const c = rest[i];
      const d = k_distanciaKm(actualLat, actualLng,
        c.domLat == null ? NaN : c.domLat, c.domLng == null ? NaN : c.domLng);
      if (d < distMin) { distMin = d; idxMin = i; }
    }
    const elegido = rest.splice(idxMin, 1)[0];
    orden.push({ cliente: elegido, dist: distMin });
    actualLat = elegido.domLat == null ? NaN : elegido.domLat;
    actualLng = elegido.domLng == null ? NaN : elegido.domLng;
  }
  return orden;
}

/** Ruta.enAlcance */
function k_enAlcance(c, zona) {
  if (zona === null || zona === undefined) return true;
  if (zona === 'Sin zona') return !c.zona;
  return (c.zona || '') === zona;
}

/** Ruta.derivar */
function k_derivar(clientes, ahoraMs, zona, clavesEnRuta, loc, estadoDe) {
  const dow = new Date(ahoraMs).getDay();
  const fechaHoy = k_fechaHoyMx(ahoraMs);
  const cand = clientes.filter(c => {
    if (estadoDe(c, ahoraMs) === 'liquidado') return false;
    const dueHoy = DIAS_SEMANA[c.diaPago] === dow && !(c.historialPagos || []).some(f => f === fechaHoy);
    return (dueHoy && k_enAlcance(c, zona)) || clavesEnRuta.has(c.clave);
  });
  const conUbic = cand.filter(c => c.domLat != null && c.domLng != null);
  const sinUbic = cand.filter(c => c.domLat == null || c.domLng == null);
  const ordenados = (conUbic.length && loc)
    ? k_ordenarPorProximidad(conUbic, loc.lat, loc.lng)
    : conUbic.map(c => ({ cliente: c, dist: 0 }));
  return { ordenados, sinUbic };
}

// ── LADO JS DE PRODUCCIÓN: copia literal de index.html ────────────────
// Con sus casos raros. NO se toca para que coincida: si hay diferencia,
// es el Kotlin el que tiene que cambiar.

function js_distKm(lat1, lng1, lat2, lng2) {
  const R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function js_ordenarPorProximidad(clientes, locInicio) {
  const rest = [...clientes]; const orden = [];
  let actual = { lat: locInicio.lat, lng: locInicio.lng };
  while (rest.length) {
    let idxMin = 0, distMin = Infinity;
    rest.forEach((c, i) => { const d = js_distKm(actual.lat, actual.lng, c.domLat, c.domLng); if (d < distMin) { distMin = d; idxMin = i; } });
    const elegido = rest.splice(idxMin, 1)[0];
    orden.push({ cliente: elegido, dist: distMin });
    actual = { lat: elegido.domLat, lng: elegido.domLng };
  }
  return orden;
}

function js_derivar(clientes, ahoraMs, zonaActiva, clavesEnRuta, loc, estadoDe) {
  const dow = new Date(ahoraMs).getDay();
  // En la app es `new Date().toLocaleDateString('es-MX')`. Aquí se pasa
  // por el mismo camino a propósito: es el valor real contra el que se
  // compara el historial, y es justo el que el Kotlin tiene que igualar.
  const fechaHoyStr = new Date(ahoraMs).toLocaleDateString('es-MX');
  const paradaKeys = clavesEnRuta;
  const enScope = c => {
    if (zonaActiva == null) return true;
    if (zonaActiva === 'Sin zona') return !c.zona;
    return (c.zona || '') === zonaActiva;
  };
  const cand = clientes.filter(c => {
    if (estadoDe(c, ahoraMs) === 'liquidado') return false;
    const dueHoy = DIAS_SEMANA[c.diaPago] === dow && !(c.historialPagos || []).some(f => f === fechaHoyStr);
    return (dueHoy && enScope(c)) || paradaKeys.has(c.clave);
  });
  const conUbic = cand.filter(c => c.domLat != null && c.domLng != null);
  const sinUbic = cand.filter(c => c.domLat == null || c.domLng == null);
  const ordenados = (conUbic.length && loc) ? js_ordenarPorProximidad(conUbic, loc) : conUbic.map(c => ({ cliente: c, dist: 0 }));
  return { ordenados, sinUbic };
}

// ── Estado del cliente ────────────────────────────────────────────────
// derivar() necesita saber quién está liquidado. Se reusa la misma regla
// que ya está verificada en espejo-cartera.mjs en vez de copiarla otra
// vez: una tercera copia de estadoCliente sería una tercera cosa que
// puede divergir en silencio.

function estadoCliente(c, ahoraMs) {
  if (c.tipo === 'ruta') return c.liquidadoManual ? 'liquidado' : 'ruta';
  if ((c.pagosRealizados || 0) >= (c.numeroPagos || 0)) return 'liquidado';
  const ini = c.fechaInicio ? new Date(c.fechaInicio) : null;
  if (!ini || isNaN(ini.getTime())) return 'activo';
  const idx = Math.min(Math.floor((ahoraMs - ini) / (7 * 864e5)) + 1, c.numeroPagos || 0);
  if (idx > (c.pagosRealizados || 0)) return 'vencido';
  return 'activo';
}

// ── Comparación ──────────────────────────────────────────────────────

const CASI_IGUAL = 1e-9;

function distIgual(a, b) {
  if (Number.isNaN(a) && Number.isNaN(b)) return true;
  if (!isFinite(a) || !isFinite(b)) return a === b;
  return Math.abs(a - b) < CASI_IGUAL;
}

export function comparar(escenarios) {
  const fallos = [];
  for (const e of escenarios) {
    const js = js_derivar(e.clientes, e.ahora, e.zona, e.clavesEnRuta, e.loc, estadoCliente);
    const kt = k_derivar(e.clientes, e.ahora, e.zona, e.clavesEnRuta, e.loc, estadoCliente);

    const jsOrden = js.ordenados.map(p => p.cliente.clave).join(',');
    const ktOrden = kt.ordenados.map(p => p.cliente.clave).join(',');
    if (jsOrden !== ktOrden) fallos.push({ caso: e.n, campo: 'orden', js: jsOrden, kotlin: ktOrden });

    const jsSin = js.sinUbic.map(c => c.clave).sort().join(',');
    const ktSin = kt.sinUbic.map(c => c.clave).sort().join(',');
    if (jsSin !== ktSin) fallos.push({ caso: e.n, campo: 'sinUbicacion', js: jsSin, kotlin: ktSin });

    for (let i = 0; i < Math.min(js.ordenados.length, kt.ordenados.length); i++) {
      if (!distIgual(js.ordenados[i].dist, kt.ordenados[i].dist)) {
        fallos.push({ caso: e.n, campo: `dist[${i}]`, js: js.ordenados[i].dist, kotlin: kt.ordenados[i].dist });
      }
    }
  }
  return fallos;
}

// ── Generador de escenarios ──────────────────────────────────────────
// Semilla fija: dos ejecuciones distintas tienen que probar exactamente
// los mismos casos, o un fallo intermitente sería imposible de repetir.

function generador(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const DIAS = Object.keys(DIAS_SEMANA);
const ZONAS = ['Zona Norte', 'Zona Sur', 'Centro', ''];

export function generarEscenarios(cuantos, ahora) {
  const r = generador(20260812);
  const escenarios = [];
  for (let n = 0; n < cuantos; n++) {
    const cuantosClientes = 1 + Math.floor(r() * 14);
    const clientes = [];
    for (let i = 0; i < cuantosClientes; i++) {
      // Un tercio sin coordenadas: es la proporción que de verdad tiene
      // la cartera hoy, y es el caso que más ramas toca.
      const tieneGps = r() > 0.33;
      // Coordenadas repetidas a propósito en una de cada diez: es como
      // se provoca el empate del punto 1.
      const repetir = r() > 0.9 && clientes.length > 0;
      const previo = repetir ? clientes[Math.floor(r() * clientes.length)] : null;
      clientes.push({
        clave: 'c' + n + '_' + i,
        tipo: r() > 0.85 ? 'ruta' : 'convenio',
        numeroPagos: Math.floor(r() * 52),
        pagosRealizados: Math.floor(r() * 52),
        cuotaSemanal: Math.floor(r() * 900),
        fechaInicio: r() > 0.05 ? '2026-0' + (1 + Math.floor(r() * 5)) + '-1' + Math.floor(r() * 9) : '',
        diaPago: DIAS[Math.floor(r() * DIAS.length)],
        liquidadoManual: r() > 0.9,
        zona: ZONAS[Math.floor(r() * ZONAS.length)],
        domLat: !tieneGps ? null : (previo ? previo.domLat : 22.2 + r() * 0.3),
        domLng: !tieneGps ? null : (previo ? previo.domLng : -97.9 + r() * 0.3),
        historialPagos: r() > 0.7 ? [k_fechaHoyMx(ahora)] : ['5/1/2026', '12/1/2026'],
      });
    }
    const claves = new Set();
    // Algunas rutas ya tienen paradas guardadas: eso mete clientes que
    // NO tocan hoy y que aun así deben conservarse.
    if (r() > 0.6 && clientes.length) claves.add(clientes[Math.floor(r() * clientes.length)].clave);
    escenarios.push({
      n,
      clientes,
      ahora,
      zona: r() > 0.7 ? (r() > 0.5 ? 'Sin zona' : ZONAS[Math.floor(r() * 3)]) : null,
      clavesEnRuta: claves,
      loc: r() > 0.2 ? { lat: 22.25 + r() * 0.1, lng: -97.87 + r() * 0.1 } : null,
    });
  }
  return escenarios;
}

export const _kotlin = { k_distanciaKm, k_ordenarPorProximidad, k_derivar, k_enAlcance, k_fechaHoyMx };
export const _js = { js_distKm, js_ordenarPorProximidad, js_derivar };

// ── Ejecución directa ────────────────────────────────────────────────

if (import.meta.url === `file://${process.argv[1]}`) {
  const ahora = new Date(2026, 7, 12, 12, 0, 0).getTime();

  // Antes de comparar nada: verificar que la fecha que arma el Kotlin es
  // la MISMA cadena que produce toLocaleDateString('es-MX'). Si esto
  // falla, todo lo demás daría igual y el fallo sería invisible.
  const esperada = new Date(ahora).toLocaleDateString('es-MX');
  const obtenida = k_fechaHoyMx(ahora);
  if (esperada !== obtenida) {
    console.error(`✗ fechaHoyMx: el JS dice "${esperada}" y el Kotlin armaría "${obtenida}"`);
    process.exit(1);
  }
  console.log(`✓ fechaHoyMx coincide: "${obtenida}"`);

  const escenarios = generarEscenarios(2000, ahora);
  const clientesTotales = escenarios.reduce((s, e) => s + e.clientes.length, 0);
  const fallos = comparar(escenarios);

  if (fallos.length) {
    console.error(`✗ ${fallos.length} diferencia(s) en ${escenarios.length} rutas:`);
    for (const f of fallos.slice(0, 20)) {
      console.error(`   caso ${f.caso} · ${f.campo}: JS=${f.js}  Kotlin=${f.kotlin}`);
    }
    process.exit(1);
  }
  console.log(`✓ ${escenarios.length} rutas (${clientesTotales} clientes) — sin diferencias`);
}
