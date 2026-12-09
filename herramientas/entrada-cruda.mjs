#!/usr/bin/env node
/**
 * LA ENTRADA QUE ARMA EL SERVIDOR DESDE LO CRUDO = LA DEL TELÉFONO (v418)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * Desde la v418 la ficha (cliente:cobrar) puede mandar a armar-prompt los
 * datos TAL CUAL —el cliente de Firebase, lo elegido en la hoja, la
 * memoria guardada, lo del gestor y su reloj— y el servidor arma él mismo
 * `opciones` y `memoria` con www/ia-entrada.js (MENSAJE_CRUDO_SERVIDOR).
 * Si esa entrada saliera distinta de la que armaba el teléfono, el
 * mensaje cambiaría sin que nadie lo notara: cualquier variante produce
 * un mensaje plausible. Lo que más puede separarlas:
 *   · las fechas: el perfil de pago (pagoIdx, huecos del historial), el
 *     acuerdo de los últimos 30 días y el día de las cifras guardadas se
 *     calculan en hora LOCAL en el teléfono y en UTC en Lambda;
 *   · las dos copias: calidadPago (index.html) y acuerdoIncumplidoIA
 *     (compromisos.js) — el servidor usa las de ia-entrada.js;
 *   · el viaje: el cliente llega por JSON (huecos → null, números como
 *     texto) y la memoria llega como texto guardado.
 *
 * CÓMO LO COMPRUEBA — con el ia-mensajes.js REAL
 * ----------------------------------------------
 * Se generan clientes y hojas al azar (semilla fija) con trampas: ruta
 * sin monto, números como texto, historial con huecos y en forma de
 * objeto, fechas de inicio en formatos que V8 lee en UTC o en hora local,
 * "ahora" cerca de la medianoche y de un cambio de horario, compromisos
 * en el filo de los 30 días, oferta y monto manual, recado, memoria rota
 * y memoria vencida. Cada caso se corre en procesos aparte, con el reloj
 * congelado y un DOM y un localStorage de mentira, llamando a
 * window.generarMensajeIA tal cual, en tres zonas (Monterrey, Ciudad de
 * México y Matamoros, que sí cambia de horario):
 *   ANTES    www/ de la última versión sin MENSAJE_CRUDO_SERVIDOR (git)
 *   APAGADO  www/ de hoy con el interruptor en false
 *   CRUDO    www/ de hoy, encendido: se guarda el `crudo` que manda
 * y en otro proceso, con TZ=UTC como Lambda, desdeCrudoIA (y el handler
 * real) arma la entrada con cada `crudo`.
 *
 *   A · APAGADO = ANTES, cuerpo por cuerpo (mover el código no cambió lo
 *       que manda el teléfono).
 *   B · SERVIDOR(crudo) = ANTES (o = APAGADO sin historia), byte por byte
 *       en cliente, opciones y memoria. 0 diferencias.
 *   C · las dos copias: calidadPagoIA y acuerdoIncumplidoIA del servidor
 *       dan lo mismo que las del teléfono sobre los mismos datos; el crudo
 *       lleva solo la memoria que se leyó; el handler con `crudo` arma
 *       los mismos prompts que con el cuerpo de siempre, y un crudo roto
 *       contesta 400 con el motivo.
 *   D · negativos: con la zona equivocada (UTC) y con una copia alterada
 *       (el hueco de 11 días a 12) TIENE que haber diferencias.
 *
 *     node herramientas/entrada-cruda.mjs .
 *     node herramientas/entrada-cruda.mjs . --sin-historia   (sin git: B contra APAGADO; así en el CI)
 *     node herramientas/entrada-cruda.mjs . --casos 400      (por zona; 1000 si no se dice)
 */
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, cpSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const ZONAS = ['America/Monterrey', 'America/Mexico_City', 'America/Matamoros'];
const MARCA = 'MENSAJE_CRUDO_SERVIDOR';

function sembrado(n) {                                     // mulberry32
  let a = n >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ═════════════════════════════════════════════════════════════════════
// LOS CASOS
// ═════════════════════════════════════════════════════════════════════
// Las fechas se escriben con la hora de México aproximada (UTC−6): no
// hace falta que sean exactas, hace falta que caigan en los filos.
const DIA = 864e5;
const p2 = n => String(n).padStart(2, '0');
function partesMx(ms) { const d = new Date(ms - 6 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
const isoMx = ms => { const x = partesMx(ms); return `${x.y}-${p2(x.m)}-${p2(x.d)}`; };

function generarCasos(n, semilla, opciones) {
  const r = sembrado(semilla);
  const uno = a => a[Math.floor(r() * a.length)];
  const entre = (a, b) => a + Math.floor(r() * (b - a + 1));
  const quiza = p => r() < p;
  // "Ahora": tarde normal, cerca de la medianoche de Monterrey (06:00 UTC),
  // y cerca de los cambios de horario de Matamoros (8-mar y 1-nov de 2026).
  const BASES = [
    Date.UTC(2026, 8, 29, 18, 30), Date.UTC(2026, 8, 29, 5, 50), Date.UTC(2026, 8, 30, 6, 10),
    Date.UTC(2026, 2, 8, 8, 10), Date.UTC(2026, 10, 1, 7, 40), Date.UTC(2026, 10, 2, 5, 55),
    Date.UTC(2026, 0, 1, 5, 59), Date.UTC(2026, 11, 31, 23, 0),
  ];
  const NOMBRES = ['ARACELI MARTINEZ SOLIS', 'MARTINEZ SOLIS ARACELI', 'JUAN PEREZ LOPEZ', 'MARIA DE LOS ANGELES NUÑEZ',
    'GERMAN RODRIGUEZ', 'KENIA', 'ROSA MARIA DEL CARMEN GUTIERREZ HERNANDEZ', 'jose luis garza', ''];
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const casos = [];
  for (let i = 0; i < n; i++) {
    const ahora = uno(BASES) + entre(-3, 3) * DIA + entre(-120, 120) * 60000;
    const clave = '-N' + Math.floor(r() * 36 ** 8).toString(36);
    const esRuta = quiza(0.2);
    const numeroPagos = esRuta ? (quiza(0.7) ? undefined : 0) : uno([12, 20, 30, 40, 52, 60, '52', '30', undefined, 0]);
    const npNum = Number(numeroPagos) || 30;
    // Inicio: a k semanas ±1 día de "ahora" (el filo de pagoIdx), a veces en 2021–2022 (horario de verano en México).
    const semanas = quiza(0.15) ? entre(150, 260) : entre(0, npNum + 3);
    const inicioMs = ahora - (semanas * 7 + entre(-1, 1)) * DIA + entre(-8, 8) * 3600e3;
    const pi = partesMx(inicioMs);
    const fechaInicio = uno([
      isoMx(inicioMs), isoMx(inicioMs), isoMx(inicioMs), `${pi.y}-${pi.m}-${pi.d}`, ` ${isoMx(inicioMs)} `,
      `${isoMx(inicioMs)}T00:30`, `${isoMx(inicioMs)}T23:30:00Z`, `${isoMx(inicioMs)}T12:00:00-06:00`,
      `${pi.m}/${pi.d}/${pi.y}`, '', undefined, 'basura', inicioMs, null,
    ]);
    // Historial: fechas D/M/AAAA espaciadas alrededor del umbral de 11 días.
    let hist;
    const nh = quiza(0.2) ? 0 : entre(1, 12);
    const lista = [];
    let f = inicioMs + entre(0, 6) * DIA;
    for (let k = 0; k < nh; k++) {
      const x = partesMx(f);
      lista.push({ fecha: uno([`${x.d}/${x.m}/${x.y}`, `${x.d}/${x.m}/${x.y}`, `${p2(x.d)}/${p2(x.m)}/${x.y}`, `${x.d}/${x.m}/${String(x.y).slice(2)}`,
                               quiza(0.05) ? '31/2/2026' : `${x.d}/${x.m}/${x.y}`, quiza(0.05) ? 'basura' : `${x.d}/${x.m}/${x.y}`]),
                   monto: uno([304, '304', 500]) });
      f += uno([5, 7, 7, 10, 11, 11, 12, 14, 21]) * DIA + entre(-2, 2) * 3600e3;
    }
    if (quiza(0.12)) lista.push({ monto: 200 });                         // sin fecha
    const forma = r();
    if (forma < 0.7) hist = lista;
    else if (forma < 0.9) hist = Object.fromEntries(lista.map((x, k) => ['-H' + k, x]));
    else hist = quiza(0.5) ? undefined : { hueco: true, lista };        // se vuelve arreglo con un hueco
    const pagosRealizados = esRuta ? undefined : uno([0, entre(0, npNum), entre(0, npNum), String(entre(0, npNum)), undefined, npNum + 1]);
    const cliente = {
      nombre: uno(NOMBRES),
      ...(quiza(0.85) ? { numCliente: uno(['01-01-07604-44859523', '01010760444859523000', '', ' 0139-02720-4774 ']) } : {}),
      ...(quiza(0.9) ? { telefono: uno(['8341600611', '834 160 0611', '834-160-06-11', '1600611', '', 8341600611, '+52 834 160 0611']) } : {}),
      tipo: esRuta ? 'ruta' : uno(['', '', 'convenio', undefined]),
      ...(numeroPagos !== undefined ? { numeroPagos } : {}),
      ...(pagosRealizados !== undefined ? { pagosRealizados } : {}),
      ...(quiza(0.9) ? { cuotaSemanal: uno([304, 450, '304', 304.5, 0, 1250]) } : {}),
      ...(quiza(0.8) ? { diaPago: uno(DIAS) } : {}),
      ...(fechaInicio !== undefined ? { fechaInicio } : {}),
      ...(hist !== undefined ? { historialPagos: hist } : {}),
      ...(quiza(0.1) ? { calidadPagoManual: uno(['buena', 'regular', 'batallozo']) } : {}),
      ...(quiza(0.3) ? { diasAtraso: entre(1, 90) } : {}),
      zona: uno(['Centro', 'FRACC LAS FLORES', '', 'Jaumave']),
      ...(quiza(0.1) ? { deudaTotal: 15600, pagoInicial: 0 } : {}),
    };
    // Las cifras guardadas: a veces ya son las de hoy (no se reescriben).
    const hoja = {
      etapa: uno(['visita', 'visita', 'seguimiento', 'notificacion', 'dialogo', 'inventada']),
      objetivo: uno(opciones.objetivos),
      tono: uno(['suave', 'media', 'alta', 'media', 'firme']),
      solucion: uno(opciones.soluciones),
      extension: uno(opciones.extensiones),
      monto: quiza(0.7),
      relacion: quiza(0.2) ? 'referencia' : 'deudor',
      cifra: quiza(0.3) ? 'sugerido' : 'requerido',
      contexto: uno(['', '', 'me dijo que cobra el viernes', 'no ha contestado los de ayer']),
      oferta: uno(['', '', 'Liquida con $3,320 en lugar de $5,100, solo hoy', 'descuento 40%']),
      telContacto: uno(['', '', '8341112233']),
      lineas: uno(['', '', '', '0', '3', '7', '12', 'x']),
      montoManual: uno(['', '1500', '1,500', '$800', '0', 'abc', '']),
      atraso: uno(['', '12', '45', '0', '']),
      pagoSugerido: uno(['', '1050', '$2,000', '']),
      refTel: uno(['', '8341234567', '834 123 4567', '12345']),
      refNombre: uno(['', 'Lupita', 'la del crédito de Jorge']),
      refContexto: uno(['', 'es su hermana', 'no contestó el anterior', 'pidió que no le escriba']),
    };
    if (quiza(0.25)) {
      const n2 = s => { const v = parseInt(String(s).replace(/\D/g, ''), 10); return v > 0 ? v : 0; };
      cliente.pagoRequerido = n2(hoja.montoManual); cliente.pagoSugerido = n2(hoja.pagoSugerido); cliente.pagoFecha = isoMx(ahora);
    } else if (quiza(0.2)) {
      cliente.pagoRequerido = 760; cliente.pagoSugerido = 0; cliente.pagoFecha = isoMx(ahora - 9 * DIA);
    }
    const gestor = {
      nombreGestor: uno(['Angel Ubaldo', '  Angel Ubaldo  ', '', null]),
      telControlaMx: uno(['8341112222', '', null]),
      telGestor: uno(['8343334444', '', null]),
    };
    // La memoria guardada: la que se lee y otra que no (no debe viajar).
    const tel10 = String(cliente.telefono == null ? '' : cliente.telefono).replace(/\D/g, '').slice(-10);
    const claveHist = tel10.length === 10 ? 'tel:' + tel10 : clave;
    const ref10 = String(hoja.refTel).replace(/\D/g, '').slice(-10);
    const turnos = () => {
      if (quiza(0.05)) return uno(['{roto', '{}', '"texto"']);
      const t = [];
      for (let k = entre(0, 6); k > 0; k--) {
        t.push(quiza(0.05) ? null : { quien: uno(['cliente', 'gestor', 'gestor']),
          texto: uno(['Buenas tardes, señora Araceli. Paso hoy por su abono de $500.', 'le pago el viernes', 'Ya pagué ayer en tienda',
                      'Buenas noches señor German (01-01-00259-54691), le escribo por el pago atrasado.']),
          ...(quiza(0.05) ? {} : { fecha: ahora - uno([0, 1, 10, 29, 30, 31, 40]) * DIA + entre(-60, 60) * 60000 }) });
      }
      return JSON.stringify(t);
    };
    const variedad = () => quiza(0.05) ? uno(['{roto', '{"a":["Hola NOMBRE"]}']) : JSON.stringify({
      a: ['Buenas tardes señora NOMBRE (cuenta), le escribo de Controla Mx'].slice(0, entre(0, 1)),
      c: ['¿Me confirma a qué hora paso por $monto?'].slice(0, entre(0, 1)) });
    const memoria = {};
    if (quiza(0.5)) memoria[`iaPrevMsg:${clave}:${hoja.etapa}`] = 'Buenas tardes, le recuerdo su abono de hoy.';
    if (quiza(0.6)) memoria['iaVar:ficha'] = variedad();
    if (quiza(0.4)) memoria['iaVar:recado'] = variedad();
    if (quiza(0.6)) memoria['iaHistorial:' + claveHist] = turnos();
    if (ref10.length === 10 && quiza(0.5)) memoria['iaHistorial:tel:' + ref10] = turnos();
    if (quiza(0.5)) memoria['iaPalancas:' + clave] = quiza(0.05) ? '[roto' : JSON.stringify([['avance', 'confianza'], ['cercania']]);
    if (quiza(0.3)) memoria['iaPalancas:recado'] = JSON.stringify([['favor']]);
    memoria['iaHistorial:tel:9999999999'] = JSON.stringify([{ quien: 'gestor', texto: 'OTRO CLIENTE', fecha: ahora }]);
    memoria['iaVar:dir'] = JSON.stringify({ a: ['OTRA PANTALLA'], c: [] });
    // Compromisos: los de este cliente, en el filo de los 30 días, y uno ajeno.
    const compromisos = {};
    for (let k = entre(0, 3); k > 0; k--) {
      const fms = ahora - uno([0, 1, 5, 29, 30, 31, 32, -1, -3]) * DIA + entre(-7, 7) * 3600e3;
      const x = partesMx(fms);
      compromisos['-C' + i + '_' + k] = {
        clienteKey: clave, tipo: quiza(0.8) ? 'pago' : 'nota', estado: uno(['incumplido', 'incumplido', 'pendiente', 'cumplido']),
        fecha: quiza(0.9) ? isoMx(fms) : uno([`${x.y}-${x.m}-${x.d}`, '', '2026-13-40']),
        ...(quiza(0.8) ? { monto: uno([500, '750', 1250.5, '', 0]) } : {}),
        creadoEn: new Date(fms - 5 * DIA).toISOString(),
      };
    }
    compromisos['-Cotro' + i] = { clienteKey: '-Notro', tipo: 'pago', estado: 'incumplido', fecha: isoMx(ahora - DIA), monto: 999 };
    casos.push({ i, ahora, clave, cliente, hoja, gestor, memoria, compromisos, semilla: semilla * 7919 + i });
  }
  return casos;
}

// ═════════════════════════════════════════════════════════════════════
// EL TELÉFONO (un proceso por montaje y por zona)
// ═════════════════════════════════════════════════════════════════════
async function hijoTelefono(wwwDir, htmlPath, archivoCasos, archivoSalida) {
  const casos = JSON.parse(readFileSync(archivoCasos, 'utf8'));
  console.log = () => {}; console.info = () => {}; console.warn = () => {}; console.error = () => {}; console.debug = () => {};

  // Reloj congelado en el "ahora" de cada caso. new Date(x) sigue igual.
  let FIJO = Date.now();
  const DateReal = Date;
  globalThis.Date = class extends DateReal {
    constructor(...a) { if (a.length) super(...a); else super(FIJO); }
    static now() { return FIJO; }
  };

  const nada = () => trampa;
  const trampa = new Proxy(nada, {
    get(_, k) {
      if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => '';
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      return trampa;
    },
    set() { return true; }, has() { return true; },
    apply() { return trampa; }, construct() { return trampa; },
  });
  const elementos = new Map();
  const crearElemento = id => {
    const d = { id, value: '', textContent: '', innerHTML: '', disabled: false, checked: false, style: {}, dataset: {} };
    return new Proxy(d, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
        if (k === 'then' || typeof k === 'symbol') return undefined;
        return trampa;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
  };
  const el = id => { if (!elementos.has(id)) elementos.set(id, crearElemento(id)); return elementos.get(id); };
  const documento = new Proxy({}, {
    get(_, k) {
      if (k === 'getElementById') return el;
      if (k === 'querySelector') return () => null;
      if (k === 'querySelectorAll') return () => [];
      if (k === 'createElement') return () => crearElemento('__nuevo');
      if (k === 'body' || k === 'documentElement') return el('__' + String(k));
      if (k === 'addEventListener' || k === 'removeEventListener') return () => {};
      if (k === 'then' || typeof k === 'symbol') return undefined;
      return trampa;
    },
    set() { return true; },
  });
  const almacen = new Map();
  const ls = {
    getItem: k => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => { almacen.set(k, String(v)); },
    removeItem: k => { almacen.delete(k); },
    clear: () => almacen.clear(),
    key: i => [...almacen.keys()][i] ?? null,
    get length() { return almacen.size; },
  };
  const poner = (n, v) => { try { globalThis[n] = v; } catch { /* de solo lectura */ } };
  globalThis.window = globalThis;
  poner('document', documento);
  poner('localStorage', ls); poner('sessionStorage', ls);
  poner('location', trampa); poner('matchMedia', () => trampa);
  poner('alert', () => {}); poner('requestAnimationFrame', () => 0);
  // Sin plugin de memoria: aquí se compara la ENTRADA, y la memoria de
  // cada caso está en localStorage (memoria-nativa.mjs prueba el plugin).
  poner('Capacitor', { Plugins: new Proxy({}, { get: (_, k) => (k === 'MemoriaIA' ? undefined : trampa) }) });
  poner('ref', trampa); poner('db', trampa); poner('push', trampa); poner('onValue', trampa);
  poner('_traza', () => {});
  poner('fmt', n => '$' + n);
  poner('abrirWhatsAppTexto', () => {});
  poner('_confirmar', async () => true);

  // La calidadPago REAL de index.html (el bloque de helpers, tal cual).
  const html = readFileSync(htmlPath, 'utf8');
  const i0 = html.indexOf('function estadoCliente(c){');
  const iCal = html.indexOf('function calidadPago(c){');
  const i1 = html.indexOf('\n}\n', iCal);
  if (i0 < 0 || iCal < 0 || i1 < 0) throw new Error('no se encontró calidadPago en ' + htmlPath);
  const calidadPagoReal = new Function(html.slice(i0, i1 + 2) + '\nreturn calidadPago;')();
  poner('calidadPago', calidadPagoReal);

  let cuerpo = null;
  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);
    if (u.endsWith('/armar-prompt')) { if (cuerpo === null) cuerpo = String(opciones.body); throw new TypeError('corte simulado'); }
    throw new TypeError('sin red');
  };

  const primero = casos[0];
  globalThis._wk = primero ? primero.clave : 'x';
  globalThis.DB = primero ? { [primero.clave]: {} } : {};
  const U = f => pathToFileURL(join(wwwDir, f)).href;
  await import(U('ia-nucleo.js'));
  await import(U('ia-shared.js'));
  await import(U('ia-mensajes.js'));
  await import(U('ia-negociacion.js'));
  await import(U('ia-directos.js'));
  await import(U('compromisos.js'));   // el acuerdoIncumplidoIA REAL
  await new Promise(r => setTimeout(r, 20));
  const acuerdoReal = globalThis.acuerdoIncumplidoIA;

  const salida = [];
  for (const k of casos) {
    FIJO = k.ahora;
    Math.random = sembrado(k.semilla);
    almacen.clear();
    elementos.clear();
    for (const [n, v] of Object.entries(k.gestor)) if (v != null) almacen.set(n, v);
    for (const [n, v] of Object.entries(k.memoria)) almacen.set(n, v);
    const c = JSON.parse(JSON.stringify(k.cliente));
    if (c.historialPagos && c.historialPagos.hueco) {
      const l = c.historialPagos.lista; const a = [];
      l.forEach((x, j) => { a[j * 2] = x; });            // cada otro índice queda vacío
      c.historialPagos = a;
    }
    globalThis.DB = { [k.clave]: c };
    globalThis._wk = k.clave;
    globalThis._COMPROMISOS = JSON.parse(JSON.stringify(k.compromisos));
    globalThis._ultimoDiagIA = '';
    globalThis._iaAvisar = () => {};
    cuerpo = null;
    let error = '';
    // Lo que la hoja nativa haría con _msgAplicar, en su orden.
    const h = k.hoja;
    try {
      window.setEtapaIA(h.etapa); window.setObjetivoIA(h.objetivo); window.setTonoIA(h.tono);
      window.setSolucionIA(h.solucion); window.setRelacionIA(h.relacion);
      window.setContextoIA(h.contexto); window.setOfertaIA(h.oferta);
      window.setExtensionIA(h.extension); window.setIncluirMontoIA(!!h.monto); window.setCifraIA(h.cifra);
      for (const [id, v] of [['ia-ref-tel', h.refTel], ['ia-ref-nombre', h.refNombre], ['ia-ref-contexto', h.refContexto],
                             ['ia-contexto', h.contexto], ['ia-oferta', h.oferta], ['ia-monto-manual', h.montoManual],
                             ['ia-pago-sugerido', h.pagoSugerido], ['ia-atraso-manual', h.atraso],
                             ['ia-lineas-custom', h.lineas], ['ia-telefono', h.telContacto]]) el(id).value = v;
      await window.generarMensajeIA();
    } catch (e) {
      error = String((e && e.message) || e);
    }
    // Las dos copias, directo: lo que dice el teléfono sobre ESTE cliente.
    const sonda = (f) => { try { return { v: f() }; } catch (e) { return { lanza: true }; } };
    const cSonda = JSON.parse(JSON.stringify(k.cliente));
    if (cSonda.historialPagos && cSonda.historialPagos.hueco) {
      const a = []; cSonda.historialPagos.lista.forEach((x, j) => { a[j * 2] = x; }); cSonda.historialPagos = a;
    }
    salida.push({
      cuerpo, error,
      perfil: sonda(() => calidadPagoReal(cSonda)),
      acuerdo: sonda(() => (acuerdoReal ? acuerdoReal(k.clave) : null)),
    });
  }
  writeFileSync(archivoSalida, JSON.stringify(salida));
}

// ═════════════════════════════════════════════════════════════════════
// EL SERVIDOR (TZ=UTC, como Lambda)
// ═════════════════════════════════════════════════════════════════════
async function hijoServidor(archivoEntrada, archivoSalida, wwwAlterado) {
  const { casos, crudos, referencias, zona } = JSON.parse(readFileSync(archivoEntrada, 'utf8'));
  console.log = () => {}; console.warn = () => {}; console.error = () => {};
  process.env.GEMINI_API_KEY = 'clave-de-prueba';
  // v432: C compara los PROMPTS (crudo contra el cuerpo de siempre); el banco de
  // Angel, que no usa prompt, se apaga aquí (lo prueba banco-angel.mjs).
  process.env.CONVAU_BANCO = 'apagado';
  // v457: lo mismo con el banco de recados (lo prueba recados-banco.mjs): el
  // recado con el crudo sale del banco y sin el crudo también, pero con otra
  // semilla (el teléfono de la referencia solo viene en el crudo).
  process.env.CONVAU_RECADOS = 'apagado';
  let FIJO = Date.now();
  const DateReal = Date;
  globalThis.Date = class extends DateReal {
    constructor(...a) { if (a.length) super(...a); else super(FIJO); }
    static now() { return FIJO; }
  };
  const E = await import(pathToFileURL(join(RAIZ, 'www/ia-entrada.js')).href);
  const { handler } = await import(pathToFileURL(join(RAIZ, 'netlify/functions/armar-prompt.mjs')).href);
  const EA = await import(pathToFileURL(join(wwwAlterado, 'ia-entrada.js')).href);
  // v461 r3 · Con el tono del chip (TONO_POR_PRESION), el crudo trae el chip de
  // Presión que tocó el gestor y el cuerpo de siempre el encajado por la
  // situación («No sé si ya pagó» y «Saber qué pasó» con Alta, la notificación
  // con Suave): en esos casos los prompts difieren a propósito.
  const NUs = await import(pathToFileURL(join(RAIZ, 'www/ia-nucleo.js')).href);
  const PGs = await import(pathToFileURL(join(RAIZ, 'netlify/lib/prompt-gestor.mjs')).href);
  const chipEncajado = crudo => {
    if (!PGs.TONO_POR_PRESION) return false;
    const h = (crudo && crudo.hoja) || {};
    const chip = crudo && crudo.tipo === 'libre' ? h.presion : h.tono, etapa = crudo && crudo.tipo === 'libre' ? h.escena : h.etapa;
    return ['suave', 'media', 'alta'].includes(chip) && NUs.resolverSituacionV2({ etapa, presion: chip }).presionEf !== chip;
  };
  // v554 · Con el motor, un compromiso de pago que todavía no llega lo confirma el mensaje (PLAN-MOTOR §3.3), y los
  // compromisos solo viajan en el crudo: en esos casos los prompts también difieren a propósito.
  const MOT = await import(pathToFileURL(join(RAIZ, 'netlify/lib/motor.mjs')).href);
  const conCompromiso = (crudo, ahora) => !!(MOT.MOTOR && crudo && crudo.tipo === 'cobranza'
    && MOT.compromisoPendiente(crudo.compromisos, crudo.clave, PGs.ahoraLocal(new Date(ahora)).fecha));

  const tres = d => JSON.stringify({ cliente: d.entrada.cliente, opciones: d.entrada.opciones, memoria: d.entrada.memoria });
  const salida = [];
  for (let j = 0; j < casos.length; j++) {
    const k = casos[j];
    FIJO = k.ahora;
    const o = { cuerpo: null, error: '', zonaUtc: null, alterado: null, perfil: null, acuerdo: null, claves: null, handler: null };
    let crudo = null;
    try { crudo = crudos[j] ? JSON.parse(crudos[j]).crudo : null; } catch { crudo = null; }
    if (crudo) {
      o.claves = Object.keys(crudo.memoria || {});
      // Sin sortear: armarCobranza tiene que recibir el azar intacto.
      let sorteos = 0;
      Math.random = () => { sorteos++; return 0.5; };
      try { o.cuerpo = tres(E.desdeCrudoIA(JSON.parse(JSON.stringify(crudo)))); } catch (e) { o.error = String((e && e.message) || e); }
      o.sorteos = sorteos;
      // D · la zona equivocada y la copia alterada.
      try { o.zonaUtc = tres(E.desdeCrudoIA({ ...JSON.parse(JSON.stringify(crudo)), gestor: { ...crudo.gestor, zona: 'UTC' } })); } catch { o.zonaUtc = 'lanza'; }
      try { o.alterado = tres(EA.desdeCrudoIA(JSON.parse(JSON.stringify(crudo)))); } catch { o.alterado = 'lanza'; }
      // C · el handler: los mismos prompts con `crudo` que con el cuerpo de siempre.
      if (referencias[j] && j % 5 === 0) {
        const ref = JSON.parse(referencias[j]);
        delete ref.final;
        Math.random = sembrado(k.semilla + 1);
        const r1 = await handler({ httpMethod: 'POST', body: JSON.stringify({ ...ref, solo_prompt: true }) });
        Math.random = sembrado(k.semilla + 1);
        const r2 = await handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, solo_prompt: true }) });
        o.handler = { igual: r1.statusCode === 200 && r2.statusCode === 200 && r1.body === r2.body, s1: r1.statusCode, s2: r2.statusCode, porChip: chipEncajado(crudo), porCompromiso: conCompromiso(crudo, k.ahora) };
        if (!o.handler.igual && process.env.ENTRADA_CRUDA_DEPURA) { o.handler.b1 = r1.body; o.handler.b2 = r2.body; }
      }
    }
    // C · las dos copias, sobre el cliente como llega por JSON.
    const reloj = E.relojEnZonaIA(k.ahora, zona);
    const cJson = JSON.parse(JSON.stringify(k.cliente));
    if (cJson.historialPagos && cJson.historialPagos.hueco) {
      const a = []; cJson.historialPagos.lista.forEach((x, i2) => { a[i2 * 2] = x; });
      cJson.historialPagos = JSON.parse(JSON.stringify(a));     // los huecos llegan como null
    }
    try { o.perfil = { v: E.calidadPagoIA(cJson, reloj) }; } catch { o.perfil = { lanza: true }; }
    try { o.acuerdo = { v: E.acuerdoIncumplidoIA(k.compromisos, k.clave, reloj) }; } catch { o.acuerdo = { lanza: true }; }
    salida.push(o);
  }
  // Un crudo roto: 400 con el motivo, sin llamar a nadie.
  const rotos = [];
  for (const cuerpo of [{ crudo: 'x' }, { crudo: { v: 2 } }, { crudo: { v: 1, tipo: 'cobranza' } }, { crudo: { v: 1, tipo: 'otro', cliente: {} } }]) {
    const r = await handler({ httpMethod: 'POST', body: JSON.stringify(cuerpo) });
    let b = null; try { b = JSON.parse(r.body); } catch { /* abajo */ }
    rotos.push(r.statusCode === 400 && b && b.error && /datos crudos: /.test(b.error.message));
  }
  writeFileSync(archivoSalida, JSON.stringify({ salida, rotos }));
}

if (process.argv[2] === '--telefono') {
  try { await hijoTelefono(process.argv[3], process.argv[4], process.argv[5], process.argv[6]); process.exit(0); }
  catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(3); }
}
if (process.argv[2] === '--servidor') {
  try { await hijoServidor(process.argv[3], process.argv[4], process.argv[5]); process.exit(0); }
  catch (e) { process.stderr.write(String((e && e.stack) || e)); process.exit(3); }
}

// ═════════════════════════════════════════════════════════════════════
// EL PADRE
// ═════════════════════════════════════════════════════════════════════
const SIN_HISTORIA = process.argv.includes('--sin-historia');
const iN = process.argv.indexOf('--casos');
const N = iN > 0 ? Math.max(1, Number(process.argv[iN + 1]) || 1000) : 1000;
const t0 = Date.now();
const tmp = mkdtempSync(join(tmpdir(), 'entrada-cruda-'));
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 << 20 });

const NU = await import(pathToFileURL(join(RAIZ, 'www/ia-nucleo.js')).href);
const OPC = {
  objetivos: [...NU.OBJETIVOS_V2.map(o => o.v), 'inventado'],
  soluciones: NU.SOLUCIONES_IA.map(o => o.v),
  extensiones: [...NU.EXTENSIONES_IA.map(o => o.v), 'largo'],
};

function copiaWww(nombre, apagar) {
  const d = join(tmp, nombre);
  cpSync(join(RAIZ, 'www'), d, { recursive: true });
  if (apagar) {
    const f = join(d, 'ia-mensajes.js');
    const s = readFileSync(f, 'utf8');
    const a = 'export const ' + MARCA + ' = true;';
    if (s.split(a).length !== 2) throw new Error('no se encontró una sola vez «' + a + '» en ia-mensajes.js');
    writeFileSync(f, s.replace(a, 'export const ' + MARCA + ' = false;'));
  }
  return d;
}
function refSin(ruta, marca) {
  const refs = git('log', '--format=%H', 'HEAD').toString().split('\n').filter(Boolean);
  for (const ref of refs) {
    let src = '';
    try { src = git('show', ref + ':' + ruta).toString(); } catch { continue; }
    if (!src.includes(marca)) return ref;
  }
  throw new Error('ninguna versión de ' + ruta + ' en git sin «' + marca + '» (¿clon superficial?)');
}

const montajes = { APAGADO: copiaWww('apagado', true), CRUDO: copiaWww('crudo', false) };
const htmls = { APAGADO: join(RAIZ, 'www/index.html'), CRUDO: join(RAIZ, 'www/index.html') };
let refAntes = '';
if (!SIN_HISTORIA) {
  try {
    const ref = refSin('www/ia-mensajes.js', MARCA);
    refAntes = ref.slice(0, 7);
    const d = join(tmp, 'antes');
    mkdirSync(d);
    execFileSync('tar', ['-x', '-C', d], { input: git('archive', '--format=tar', ref, 'www') });
    montajes.ANTES = join(d, 'www');
    htmls.ANTES = join(d, 'www/index.html');
  } catch (e) {
    console.log('\n  ✗ no se pudo sacar de git la versión anterior: ' + String((e && e.message) || e) +
                '\n    (sin historia, córrela con --sin-historia)\n');
    rmSync(tmp, { recursive: true, force: true });
    process.exit(1);
  }
}
// La copia alterada para el negativo: el hueco de 11 días pasa a 12.
const wwwAlterado = copiaWww('alterado', false);
{
  const f = join(wwwAlterado, 'ia-entrada.js');
  const s = readFileSync(f, 'utf8');
  const a = 'huecosBuena: 1, diasHueco: 11 }';
  if (s.split(a).length !== 2) throw new Error('no se encontró «' + a + '» en ia-entrada.js');
  writeFileSync(f, s.replace(a, 'huecosBuena: 1, diasHueco: 12 }'));
}

function correr(args, env) {
  return new Promise(resuelve => {
    const p = spawn(process.execPath, [ESTE, ...args], { cwd: RAIZ, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { err += d; });
    p.stdout.resume();
    p.on('close', code => resuelve({ code, err }));
  });
}
async function enTandas(tareas, cuantas) {
  const res = new Array(tareas.length);
  let i = 0;
  const trabajador = async () => { while (i < tareas.length) { const k = i++; res[k] = await tareas[k](); } };
  await Promise.all(Array.from({ length: cuantas }, trabajador));
  return res;
}
const limpiaErr = s => s.split('\n').filter(l => l && !/MODULE_TYPELESS|Reparsing as ES|To eliminate this|trace-warnings/.test(l)).join('\n');

const casosPorZona = {};
const tareas = [];
const nombres = Object.keys(montajes);
ZONAS.forEach((zona, zi) => {
  const casos = generarCasos(N, 41800 + zi * 1000, OPC);
  casosPorZona[zona] = casos;
  const fc = join(tmp, `casos-${zi}.json`);
  writeFileSync(fc, JSON.stringify(casos));
  for (const m of nombres) {
    const fs = join(tmp, `tel-${m}-${zi}.json`);
    tareas.push(async () => {
      const r = await correr(['--telefono', montajes[m], htmls[m], fc, fs], { TZ: zona });
      if (r.code !== 0) throw new Error(`el teléfono ${m} en ${zona} no terminó (código ${r.code}):\n` + limpiaErr(r.err).slice(-1500));
      return [zona, m, JSON.parse(readFileSync(fs, 'utf8'))];
    });
  }
});
let tel;
try { tel = await enTandas(tareas, 4); }
catch (e) { console.log('\n  ✗ ' + e.message + '\n'); rmSync(tmp, { recursive: true, force: true }); process.exit(1); }
const T = {};
for (const [zona, m, s] of tel) (T[zona] = T[zona] || {})[m] = s;

const REF = SIN_HISTORIA ? 'APAGADO' : 'ANTES';
const srv = {};
const tareasSrv = ZONAS.map((zona, zi) => async () => {
  const fe = join(tmp, `srv-in-${zi}.json`), fs = join(tmp, `srv-out-${zi}.json`);
  writeFileSync(fe, JSON.stringify({ casos: casosPorZona[zona], zona,
    crudos: T[zona].CRUDO.map(x => x.cuerpo), referencias: T[zona][REF].map(x => x.cuerpo) }));
  const r = await correr(['--servidor', fe, fs, wwwAlterado], { TZ: 'UTC' });
  if (r.code !== 0) throw new Error(`el servidor (${zona}) no terminó (código ${r.code}):\n` + limpiaErr(r.err).slice(-1500));
  srv[zona] = JSON.parse(readFileSync(fs, 'utf8'));
});
try { await enTandas(tareasSrv, 3); }
catch (e) { console.log('\n  ✗ ' + e.message + '\n'); rmSync(tmp, { recursive: true, force: true }); process.exit(1); }
rmSync(tmp, { recursive: true, force: true });

// ── Comparar ─────────────────────────────────────────────────────────
const hechos = [], fallos = [];
const cuenta = {};
function comprueba(sec, que, ok, detalle) {
  cuenta[sec] = cuenta[sec] || [0, 0]; cuenta[sec][0]++; if (!ok) cuenta[sec][1]++;
  (ok ? hechos : fallos).push({ sec, linea: (ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n        ' + detalle : '') });
}
const sinFinal = s => { if (s == null) return null; const o = JSON.parse(s); delete o.final; return JSON.stringify(o); };
function donde(a, b) {
  let j = 0; while (j < a.length && a[j] === b[j]) j++;
  return `carácter ${j}:\n          teléfono: …${a.slice(Math.max(0, j - 80), j + 80)}\n          servidor: …${String(b).slice(Math.max(0, j - 80), j + 80)}`;
}
const resumen = { conCuerpo: 0, recado: 0, ruta: 0, acuerdo: 0, textoNum: 0, hueco: 0, lanzan: 0 };
for (const zona of ZONAS) {
  const casos = casosPorZona[zona];
  const ref = T[zona][REF], apag = T[zona].APAGADO, cru = T[zona].CRUDO, S = srv[zona].salida;
  let sorteosMal = 0, difA = 0, difB = 0, sinCrudo = 0, perfilDif = 0, acuerdoDif = 0, clavesMal = 0, handlerMal = 0, handlerN = 0, porChipN = 0, porChipDif = 0, porCmpN = 0, porCmpDif = 0;
  let zonaUtcDif = 0, alteradoDif = 0, primeraA = '', primeraB = '', primeraP = '', primeraAc = '', primeraH = '';
  for (let j = 0; j < casos.length; j++) {
    const k = casos[j];
    // A · el teléfono de hoy apagado manda lo mismo que el de antes.
    if (!SIN_HISTORIA && (apag[j].cuerpo !== T[zona].ANTES[j].cuerpo || (!!apag[j].error) !== (!!T[zona].ANTES[j].error))) {
      difA++; if (!primeraA) primeraA = `caso ${j}: ` + donde(String(T[zona].ANTES[j].cuerpo), String(apag[j].cuerpo));
    }
    const esperado = sinFinal(ref[j].cuerpo);
    if (esperado === null) {
      // El teléfono no llegó a pedir (el mismo fallo lo tumba): el
      // encendido tampoco tiene que haber mandado nada.
      resumen.lanzan++;
      if (cru[j].cuerpo !== null) { difB++; if (!primeraB) primeraB = `caso ${j}: el de referencia no mandó nada y el encendido sí`; }
      continue;
    }
    resumen.conCuerpo++;
    if (k.hoja.relacion === 'referencia') resumen.recado++;
    if (k.cliente.tipo === 'ruta') resumen.ruta++;
    if (typeof k.cliente.numeroPagos === 'string' || typeof k.cliente.cuotaSemanal === 'string') resumen.textoNum++;
    if (k.cliente.historialPagos && k.cliente.historialPagos.hueco) resumen.hueco++;
    if (JSON.parse(esperado).opciones.acuerdo) resumen.acuerdo++;
    if (!cru[j].cuerpo || !/^\{"crudo":/.test(cru[j].cuerpo)) { sinCrudo++; continue; }
    // B · el servidor, desde lo crudo, arma lo mismo.
    if (S[j].cuerpo !== esperado) { difB++; if (!primeraB) primeraB = `caso ${j}` + (S[j].error ? ' (lanzó: ' + S[j].error + ')' : '') + ': ' + donde(esperado, String(S[j].cuerpo)); }
    if (S[j].zonaUtc !== esperado) zonaUtcDif++;
    if (S[j].alterado !== esperado) alteradoDif++;
    // El crudo lleva solo lo leído: nada de la memoria de otros.
    if ((S[j].claves || []).some(c => c === 'iaHistorial:tel:9999999999' || c === 'iaVar:dir')) clavesMal++;
    if (S[j].sorteos) sorteosMal++;
    if (S[j].handler && S[j].handler.porChip) { porChipN++; if (!S[j].handler.igual) porChipDif++; }
    else if (S[j].handler && S[j].handler.porCompromiso) { porCmpN++; if (!S[j].handler.igual) porCmpDif++; }
    else if (S[j].handler) { handlerN++; if (!S[j].handler.igual) { handlerMal++; if (S[j].handler.b1 && !primeraH) primeraH = `caso ${j}: ` + donde(S[j].handler.b1, S[j].handler.b2); } }
  }
  // C · las dos copias, caso por caso, para TODOS los casos (también los que no llegan a pedir).
  for (let j = 0; j < casos.length; j++) {
    const t = apag[j], s = S[j];
    const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!igual(t.perfil, s.perfil)) { perfilDif++; if (!primeraP) primeraP = `caso ${j}: teléfono ${JSON.stringify(t.perfil)} · servidor ${JSON.stringify(s.perfil)} · fechaInicio ${JSON.stringify(casos[j].cliente.fechaInicio)}`; }
    if (!igual(t.acuerdo, s.acuerdo)) { acuerdoDif++; if (!primeraAc) primeraAc = `caso ${j}: teléfono ${JSON.stringify(t.acuerdo)} · servidor ${JSON.stringify(s.acuerdo)}`; }
  }
  const z = zona.replace('America/', '');
  if (!SIN_HISTORIA) comprueba('A', `${z}: apagado manda lo mismo que ${refAntes}, en ${casos.length} casos`, difA === 0, difA + ' distintos · primero ' + primeraA);
  comprueba('B', `${z}: el servidor (UTC) arma desde lo crudo la misma entrada que el teléfono (${REF === 'ANTES' ? refAntes : 'apagado'})`, difB === 0 && sinCrudo === 0,
    `${difB} distintos, ${sinCrudo} sin crudo · primero ${primeraB}`);
  comprueba('C', `${z}: calidadPagoIA del servidor = calidadPago de index.html (${casos.length} clientes)`, perfilDif === 0, perfilDif + ' distintos · ' + primeraP);
  comprueba('C', `${z}: acuerdoIncumplidoIA del servidor = el de compromisos.js`, acuerdoDif === 0, acuerdoDif + ' distintos · ' + primeraAc);
  comprueba('C', `${z}: armar la entrada no gasta azar (el servidor sortea igual con crudo que sin él)`, sorteosMal === 0, sorteosMal + ' casos sortearon');
  comprueba('C', `${z}: el crudo lleva solo la memoria que se leyó`, clavesMal === 0, clavesMal + ' crudos con memoria ajena');
  comprueba('C', `${z}: el handler con crudo arma los mismos prompts que con el cuerpo de siempre (${handlerN} casos${porChipN ? `; aparte, ${porChipN} con la presión encajada, ${porChipDif} distintos a propósito: el crudo trae el chip que tocó el gestor` : ''}${porCmpN ? `; y ${porCmpN} con un compromiso pendiente, ${porCmpDif} distintos a propósito: el crudo trae los compromisos y el motor lo confirma` : ''})`, handlerMal === 0 && handlerN > 0, handlerMal + ' distintos' + (primeraH ? ' · primero ' + primeraH : ''));
  comprueba('C', `${z}: un crudo roto contesta 400 con el motivo (4 formas)`, srv[zona].rotos.every(Boolean), JSON.stringify(srv[zona].rotos));
  comprueba('D', `${z}: negativo · con la zona equivocada (UTC) hay diferencias`, zonaUtcDif > 0, 'ninguna: los casos no tocan los filos de la fecha');
  comprueba('D', `${z}: negativo · con el hueco de 12 días en vez de 11 hay diferencias`, alteradoDif > 0, 'ninguna: los casos no tocan el umbral');
  resumen['utc_' + z] = zonaUtcDif; resumen['alt_' + z] = alteradoDif;
}

console.log('');
const TIT = {
  A: `A · el teléfono apagado = ${refAntes || '—'} (mover el código no cambió lo que se manda)`,
  B: 'B · el servidor desde lo crudo = el teléfono',
  C: 'C · las dos copias, la memoria que viaja y el handler',
  D: 'D · negativos: tienen que fallar',
};
if (SIN_HISTORIA) console.log('  · A OMITIDA (--sin-historia): sin git no hay versión anterior. B compara contra el teléfono de hoy con el interruptor apagado.\n');
for (const sec of ['A', 'B', 'C', 'D']) {
  const propios = [...hechos, ...fallos].filter(x => x.sec === sec);
  if (!propios.length) continue;
  console.log('  ── ' + TIT[sec] + ' ──');
  for (const x of propios) console.log(x.linea);
  console.log('');
}
console.log(`  casos: ${N} por zona × ${ZONAS.length} zonas · con cuerpo ${resumen.conCuerpo} (recado ${resumen.recado}, ruta ${resumen.ruta}, acuerdo ${resumen.acuerdo}, números como texto ${resumen.textoNum}) · el teléfono no llegó a pedir en ${resumen.lanzan} (lanza igual en los dos)`);
console.log(`  negativos con diferencias · zona UTC: ${ZONAS.map(z => resumen['utc_' + z.replace('America/', '')]).join('/')} · hueco 12: ${ZONAS.map(z => resumen['alt_' + z.replace('America/', '')]).join('/')} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('');
const tot = Object.values(cuenta).reduce((a, [n]) => a + n, 0);
console.log('════ ' + Object.entries(cuenta).map(([k, [n, f]]) => `${k}: ${n - f}/${n}`).join(' · ') + ' · comprobaciones: ' + tot + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
