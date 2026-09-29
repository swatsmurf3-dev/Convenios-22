#!/usr/bin/env node
/**
 * LA BANDERA DE LA HOJA DE MENSAJE (23-sep-2026, repuesta en la v411)
 * =====================================================================
 *
 * JS solo le manda resultados a la hoja nativa mientras `_msgAbierta`
 * sea true. Esa bandera se apagaba con cualquier `msgCerrada`, con
 * cualquier rechazo del puente y con `abierta:false` — y NADA la
 * volvía a encender salvo reabrir la hoja. Con la bandera apagada y la
 * hoja viva, la hoja se quedaba en «Generando…».
 *
 * No hay copia de la lógica: se recortan de www/index.html las
 * funciones REALES (_msgActualizar, _msgLatir y _msgGenerar) y se
 * corren en un `vm` con el resto del mundo simulado.
 *
 *     node herramientas/hoja-mensaje-bandera.mjs ruta/a/index.html
 *
 * contra una entrega anterior DEBE fallar: así se sabe que la prueba
 * ve el fallo y no está en verde por construcción.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ruta = process.argv[2] || join(RAIZ, 'www', 'index.html');
const html = readFileSync(ruta, 'utf8');

function recorta(desde, hasta) {
  const i = html.indexOf(desde);
  if (i < 0) throw new Error('no se encontró el inicio: ' + desde);
  const j = html.indexOf(hasta, i);
  if (j < 0) throw new Error('no se encontró el final: ' + hasta);
  return html.slice(i, j);
}
const CODIGO_ACTUALIZAR = recorta(
  'window._msgActualizar=function(){',
  '/**\n * AVISO DE LOS MOTORES, AHORA VISIBLE.'
);
const CODIGO_GENERAR = recorta(
  'async function _msgGenerar(valores){',
  '// ── LAS CIFRAS GUARDADAS SE REPONEN, PERO CADUCAN'
);
const TIENE_LATIR = /function _msgLatir\s*\(/.test(CODIGO_ACTUALIZAR);

function mundo({ generador, rechazos = 0, hojaViva = true, contratoRoto = false }) {
  const entregas = [];
  const trazas = [];
  let pendientesRechazo = rechazos;
  const plugin = {
    actualizarMensaje(contrato) {
      entregas.push(JSON.parse(contrato.estadoJson));
      entregas[entregas.length - 1].texto = contrato.texto;
      if (pendientesRechazo > 0) { pendientesRechazo--; return Promise.reject(new Error('puente')); }
      return Promise.resolve({ abierta: hojaViva });
    },
  };
  const store = {};
  const ctx = vm.createContext({
    console,
    setTimeout, clearTimeout, Promise, Date, JSON, String, Error,
    localStorage: { getItem: () => null },
    document: { getElementById: () => null },
    window: {
      Capacitor: { Plugins: { MensajeSheetPlugin: plugin } },
      _traza: (donde, e) => trazas.push(donde + ' — ' + ((e && e.message) || e)),
      generarMensajeIA: () => generador(ctx),
    },
    __store: store,
  });
  const preludio = `
    let _msgAbierta = false, _msgGenerando = false, _msgAviso = '', _msgTexto = '', _msgDebug = '';
    let _msgFallosPuente = 0;
    const MSG_PLANTILLA_IA = 'ia';
    const _MSG_SALIDA = { 'cliente:cobrar': { generar:'generarMensajeIA', preview:'ia-preview', debug:'ia-debug-linea' } };
    const _msgCombo = () => 'cliente:cobrar';
    const _msgAplicar = () => {};
    const _msgValidar = () => '';
    const _msgSet = (id, v) => { __store[id] = v; };
    const _msgVal = (id) => __store[id] || '';
    let _contratoRoto = ${contratoRoto ? 'true' : 'false'};
    const _msgContrato = () => {
      if (_contratoRoto) throw new Error('contrato roto');
      return { estadoJson: JSON.stringify({ generando:_msgGenerando, aviso:_msgAviso, debug:_msgDebug }), texto:_msgTexto };
    };
    const _oyenteMsgGenerar = () => { ${TIENE_LATIR ? "_msgLatir('msgGenerar');" : ''} };
    const _oyenteMsgCerrada = () => { _msgAbierta = false; window._traza('msg/abierta', 'apagada: llegó msgCerrada'); };
    globalThis.__mundo = {
      get abierta() { return _msgAbierta; }, set abierta(v) { _msgAbierta = v; },
      get generando() { return _msgGenerando; },
      get fallos() { return _msgFallosPuente; },
      roto(v) { _contratoRoto = v; },
      msgGenerar: (valores) => { _oyenteMsgGenerar(); return _msgGenerar(valores || {}); },
      msgCerrada: _oyenteMsgCerrada,
      actualizar: () => window._msgActualizar(),
      pintar: (texto) => { _msgTexto = texto; },
    };
  `;
  vm.runInContext(preludio + '\n' + CODIGO_ACTUALIZAR + '\n' + CODIGO_GENERAR, ctx);
  return { m: ctx.__mundo, entregas, trazas, plugin, store };
}

const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const hechos = [], fallos = [];
const comprueba = (que, ok, detalle) =>
  (ok ? hechos : fallos).push((ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '  — ' + detalle : ''));
const ultima = (e) => e.entregas[e.entregas.length - 1];

// 1 · un msgCerrada rezagado llega a media generación
{
  const e = mundo({
    generador: async (ctx) => {
      await pausa(20);
      ctx.__mundo.msgCerrada();
      ctx.__store['ia-preview'] = 'Buenas tardes, le escribo por su cuenta.';
    },
  });
  e.m.abierta = true;
  await e.m.msgGenerar();
  await pausa(30);
  const u = ultima(e);
  comprueba('1 · con un msgCerrada rezagado, la hoja RECIBE que terminó de generar',
    !!u && u.generando === false,
    u ? 'lo último que vio la hoja: generando=' + u.generando : 'la hoja no recibió nada');
  comprueba('1 · y recibe el mensaje escrito, no lo pierde',
    !!u && u.texto === 'Buenas tardes, le escribo por su cuenta.',
    u ? 'texto=' + JSON.stringify(u.texto) : 'sin entregas');
  if (TIENE_LATIR)
    comprueba('1 · la reposición queda anotada en la traza JS',
      e.trazas.some(t => /msg\/abierta — apagada durante la generación/.test(t)), e.trazas.join(' | '));
}

// 2 · un rechazo suelto del puente
{
  const e = mundo({ generador: async () => {}, rechazos: 1 });
  e.m.abierta = true;
  e.m.actualizar();
  await pausa(10);
  e.m.actualizar();
  await pausa(10);
  comprueba('2 · un rechazo suelto NO deja a la hoja sin más avisos',
    e.entregas.length === 2 && e.m.abierta === true,
    'entregas=' + e.entregas.length + ' abierta=' + e.m.abierta);
}

// 3 · tres rechazos seguidos sí son un puente caído
{
  const e = mundo({ generador: async () => {}, rechazos: 99 });
  e.m.abierta = true;
  for (let i = 0; i < 4; i++) { e.m.actualizar(); await pausa(10); }
  comprueba('3 · tres rechazos seguidos apagan la bandera (puente caído)',
    e.m.abierta === false, 'abierta=' + e.m.abierta);
  comprueba('3 · y deja de insistir contra un puente muerto',
    e.entregas.length === 3, 'intentos=' + e.entregas.length);
}

// 4 · la verdad manda: el plugin dice abierta:false
{
  const e = mundo({ generador: async () => {}, hojaViva: false });
  e.m.abierta = true;
  await e.m.msgGenerar();
  await pausa(30);
  comprueba('4 · si la hoja de verdad se fue, la bandera termina apagada',
    e.m.abierta === false, 'abierta=' + e.m.abierta);
  comprueba('4 · y no se queda «generando» del lado de JS', e.m.generando === false);
}

// 5 · un contrato que lanza no se lleva por delante el desbloqueo
{
  const e = mundo({ generador: async () => {}, contratoRoto: true });
  e.m.abierta = true;
  let lanzo = null;
  try { await e.m.msgGenerar(); } catch (err) { lanzo = err; }
  comprueba('5 · si armar el contrato lanza, _msgGenerar no revienta',
    lanzo === null, lanzo && lanzo.message);
  comprueba('5 · y JS queda desbloqueado (generando=false)', e.m.generando === false);
  if (TIENE_LATIR)
    comprueba('5 · el fallo del contrato queda anotado',
      e.trazas.some(t => /msg\/actualizar — no se pudo armar el contrato/.test(t)), e.trazas.join(' | '));
}

// 6 · una generación normal y su huella
{
  const e = mundo({
    generador: async (ctx) => { await pausa(15); ctx.__store['ia-preview'] = 'Mensaje listo.'; },
  });
  await e.m.msgGenerar();
  await pausa(30);
  const u = ultima(e);
  comprueba('6 · generar con la bandera apagada la repone y entrega el mensaje',
    !!u && u.generando === false && u.texto === 'Mensaje listo.',
    u ? JSON.stringify(u) : 'sin entregas');
  if (TIENE_LATIR) {
    comprueba('6 · la traza dice que estaba apagada y se repuso',
      e.trazas.some(t => /msg\/abierta — estaba apagada al llegar msgGenerar/.test(t)), e.trazas.join(' | '));
    comprueba('6 · la traza guarda inicio y fin con los milisegundos',
      e.trazas.some(t => /msg\/generar — inicio/.test(t)) &&
      e.trazas.some(t => /msg\/generar — fin en \d+ ms · mensaje listo/.test(t)), e.trazas.join(' | '));
  }
}

console.log('');
console.log('  ── la bandera de la hoja de Mensaje ──   (' + ruta.replace(RAIZ + '/', '') + ')');
for (const h of hechos) console.log(h);
for (const f of fallos) console.log(f);
console.log('');
console.log('════ comprobaciones: ' + (hechos.length + fallos.length) + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
