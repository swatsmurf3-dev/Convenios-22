#!/usr/bin/env node
// Validación de estrategias semánticas de cobro. No usa Gemini ni clientes.
import assert from 'node:assert/strict';
import { GESTIONES_DIVERSAS, PLANES_GESTION, elegirGestionCobranza,
  PALANCA_GESTION, planesGastados } from '../netlify/lib/estrategias-cobranza.mjs';

assert.equal(GESTIONES_DIVERSAS, process.env.CONVAU_GESTIONES !== 'apagado');
assert.ok(PLANES_GESTION.length >= 8);
assert.equal(new Set(PLANES_GESTION.map(x=>x.id)).size,PLANES_GESTION.length);
assert.deepEqual(planesGastados(['otras','gestor-gestion:organizar','gestor-gestion:resolver']),['organizar','resolver']);
assert.equal(elegirGestionCobranza({forma:'recado'}),null);
assert.equal(elegirGestionCobranza({forma:'dialogo'}),null);
assert.equal(elegirGestionCobranza({forma:'documento'}),null);
if(!GESTIONES_DIVERSAS){
  assert.equal(elegirGestionCobranza({forma:'cobro'}),null);
  console.log('OK · interruptor apagado sin modificar el mensaje');
  process.exit(0);
}
let pruebas=0;
const vistos=new Set();
for(const situacion of ['visita','seguimiento'])
for(const presion of ['suave','media','alta'])
for(const extension of ['corto','normal','detallado'])
for(const solucion of ['auto','abono','plan','liquidacion','reestructura'])
for(const sugerido of [0,740])
for(const bloqueado of [false,true]) {
  const c={forma:'cobro',situacion,presion,extension,solucion,
    sugerido,monto:sugerido?1250:1250,nota:bloqueado?'No quiere visitas':'',
    lectura:bloqueado?{sinPaso:true,cats:['noVisita']}:null,
    diaPago:'Lunes',objetivo:'hoy'};
  const usados=[];
  for(let i=0;i<4;i++){
    const p=elegirGestionCobranza(c,{semilla:'cliente-prueba',fecha:'2026-10-19',
      usados,seguimiento:situacion==='seguimiento',cierreOfrece:!bloqueado});
    assert.ok(p&&p.texto.length>250);
    assert.ok(!usados.slice(-3).includes(p.id),'misma gestión en tres regeneraciones');
    if(bloqueado)assert.doesNotMatch(p.texto,/se puede pasar a su domicilio/i);
    if(presion==='alta')assert.doesNotMatch(p.texto,/amenaz[ao]|judicial|embargo/i);
    if(sugerido)assert.match(p.texto,/cifra sugerida\/requerida/i);
    usados.push(p.id);
    vistos.add(p.id);pruebas++;
  }
}
assert.ok(vistos.size>=8,'la matriz debe alcanzar ocho argumentos diferentes');
const c={forma:'cobro',situacion:'visita',presion:'media',extension:'normal',solucion:'auto'};
const x=elegirGestionCobranza(c,{semilla:'X'});
const y=elegirGestionCobranza(c,{semilla:'X',usados:[x.id]});
assert.notEqual(x.id,y.id);
console.log('OK · '+pruebas+' planes de cobro, '+vistos.size+' enfoques distintos, rotación y restricciones');

