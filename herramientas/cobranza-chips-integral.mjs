#!/usr/bin/env node
// Matriz de cobranza REAL: recorre el núcleo de Conv·AU sin llamar a Gemini,
// usa datos ficticios y verifica los importes/objetivos que recibe el modelo.
// Ejecutar: node herramientas/cobranza-chips-integral.mjs
import assert from 'node:assert/strict';
import { casoGestorIA, armarGestorIA } from '../netlify/lib/prompt-gestor.mjs';
import { armarGestorConEjemplos } from '../netlify/lib/ejemplos-angel.mjs';
import { handler } from '../netlify/functions/armar-prompt.mjs';

const AHORA = new Date('2026-10-19T17:00:00Z');
const cliente = { nombre: 'CARLOS HERNANDEZ LOPEZ', numCliente: 'TEST-COBRO-001',
  diaPago: 'Lunes', cuotaSemanal: 420, numeroPagos: 52, pagosRealizados: 12, tipo: 'convenio' };
const fallos = [];
let contados = 0, conEjemplos = 0, respaldos = 0, conArgumento = 0;
const check = (cond, desc, key) => { if (!cond && fallos.length < 45) fallos.push(key + ': ' + desc); };
const opc = (extras = {}) => ({
  variante: 'ficha', etapa: 'visita', relacion: 'deudor', objetivo: 'hoy',
  tono: 'media', extension: 'normal', perfil: 'regular', solucion: 'auto',
  nombreGestor: 'Angel Ubaldo', montoManual: 1250, incluirMonto: true,
  montoPropuesto: 0, atraso: 12, contexto: '', oferta: '', lineas: '',
  ...extras,
});
const entrada = (o, memoria = {}) => ({
  tipo: 'cobranza', cliente, opciones: o, memoria: { palancasGastadas: [], ...memoria },
});
const etapas = ['visita', 'seguimiento', 'dialogo', 'notificacion'];
const tonos = ['suave', 'media', 'alta'];
const extensiones = ['corto', 'normal', 'detallado'];
const soluciones = ['auto', 'abono', 'plan', 'liquidacion', 'reestructura'];
const cifras = ['requerido', 'sugerido', 'oculto'];

for (const etapa of etapas)
for (const tono of tonos)
for (const extension of extensiones)
for (const solucion of soluciones)
for (const cifra of cifras)
for (const objetivo of ['hoy', 'salida']) {
  const key = [etapa, tono, extension, solucion, cifra, objetivo].join('/');
  const o = opc({ etapa, tono, extension, solucion, objetivo,
    incluirMonto: cifra !== 'oculto', montoPropuesto: cifra === 'sugerido' ? 740 : 0 });
  const e = entrada(o);
  let caso, salida, base;
  try {
    caso = casoGestorIA(e, { ahora: AHORA });
    base = armarGestorIA(e, { ahora: AHORA });
    salida = armarGestorConEjemplos(e, { ahora: AHORA });
  } catch (err) { fallos.push(key + ': EXCEPCIÓN ' + String(err?.stack || err).slice(0,240)); continue; }
  contados++;
  check(!!caso && !!base && !!salida, 'el motor no produjo el caso/prompt', key);
  if (!caso || !base || !salida) continue;
  check(typeof salida.systemPrompt === 'string' && salida.systemPrompt.length > 100,
    'prompt vacío', key);
  check(!salida.ejemplosError, 'falló la ruta de ejemplos: ' + salida.ejemplosError, key);
  if (salida.gestor?.forma === 'angel') conEjemplos++; else respaldos++;
  if (salida.palancas?.some(x => x.startsWith('gestor-argumento:'))) conArgumento++;
  if (cifra === 'oculto') {
    check(caso.monto === 0 && caso.sugerido === 0, 'cifras ocultas filtradas al caso', key);
    check(salida.gestor?.montoEnTexto === 0, 'cifras ocultas solicitadas en revisión', key);
  }
  if (cifra === 'requerido') {
    check(caso.monto === 1250 && caso.sugerido === 0,
      'requerido no informa importe de atraso', key);
    if (caso.forma === 'cobro') check(salida.gestor?.montoEnTexto === 1250 ||
      salida.gestor?.tipoAngel === 'seguimiento',
      'requerido no viaja al mensaje normal', key);
  }
  if (cifra === 'sugerido') {
    check(caso.monto === 1250, 'sugerido pierde contexto del atraso', key);
    check(caso.sugerido === (caso.forma === 'cobro' ? 740 : 0),
      'sugerido no se respeta en la forma correspondiente', key);
    if (caso.forma === 'cobro')
      check(salida.gestor?.montoEnTexto === 740, 'se pidió atraso en lugar de sugerido', key);
  }
  check(!(/\bundefined\b|\bNaN\b/.test(salida.systemPrompt)),
    'interpolación inválida en prompt', key);
}
console.log('Matriz real: ' + contados + ' combinaciones');
console.log('  Gemini con ejemplos: ' + conEjemplos + '; otras rutas: ' + respaldos);
console.log('  Con argumento rotado: ' + conArgumento);

// Casos sensibles que requieren órdenes distintas en una misma situación.
const extras = [
  { etapa:'visita', cifra:'sugerido', pago:740, extension:'detallado' },
  { etapa:'seguimiento', cifra:'requerido', contexto:'Ya pagó anoche' },
  { etapa:'visita', incluirMonto:false, montoPropuesto:740 },
  { etapa:'visita', oferta:'Campaña autorizada: pago único de $900', extension:'detallado' },
  { etapa:'visita', solucion:'abono', extension:'normal', contexto:'Autorizó abono parcial' },
  { etapa:'visita', solucion:'plan', extension:'corto' },
  { etapa:'visita', contexto:'No quiere que pase al domicilio' },
  { etapa:'visita', contexto:'El viernes puedo pasar por su pago' },
  { etapa:'visita', lineas:'4', tono:'alta' },
];
for(const cfg of extras) {
  const key='especial/'+JSON.stringify(cfg);
  const e=entrada(opc(cfg));
  try {
    const caso=casoGestorIA(e,{ahora:AHORA});
    const salida=armarGestorConEjemplos(e,{ahora:AHORA});
    check(!!caso && !!salida, 'falta caso/resultado', key);
    check(!salida?.ejemplosError, 'fallback inesperado '+salida?.ejemplosError, key);
    if(cfg.lineas) check(caso.frases===Number(cfg.lineas), 'líneas exactas ignoradas', key);
    if(cfg.contexto?.includes('Ya pagó')) check(caso.forma==='comprobante', 'no detectó pago declarado', key);
    if(cfg.contexto?.includes('No quiere')) check(!!caso.lectura?.sinPaso || caso.lectura?.cats?.includes('noVisita'),
      'no detectó veto de visita', key);
  } catch(err) {fallos.push(key+': '+String(err));}
}
// La función pública real de Netlify, sin Gemini: valida el ensamblaje desde HTTP.
for (const cifra of cifras) {
  const e=entrada(opc({ montoPropuesto:cifra==='sugerido'?740:0, incluirMonto:cifra!=='oculto' }));
  try {
    const resp=await handler({httpMethod:'POST',body:JSON.stringify({...e,solo_prompt:true})});
    const j=JSON.parse(resp.body||'{}');
    check(resp.statusCode===200 && !!j.systemPrompt, 'falló handler HTTP solo_prompt: '+JSON.stringify(j.error||j).slice(0,160), 'handler/'+cifra);
    if(resp.statusCode===200) console.log('  Handler HTTP '+cifra+': v'+(j.gestor?.v||'base'));
  } catch(err) {fallos.push('handler/'+cifra+': '+String(err).slice(0,180));}
}
if (fallos.length) {
  console.error('\nERRORES ('+fallos.length+' primeras detecciones):');
  for(const f of fallos) console.error('  ✗ '+f);
  process.exitCode=1;
} else console.log('OK · requerido, sugerido, oculto, todos los chips y handler sin errores');
