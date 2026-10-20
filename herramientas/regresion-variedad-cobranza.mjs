#!/usr/bin/env node
// Regresiones observadas con el ensamblador y la memoria reales, sin red.
import assert from 'node:assert/strict';
import { armarGestorConEjemplos } from '../netlify/lib/ejemplos-angel.mjs';
import { anterioresDesdeIA } from '../netlify/lib/prompt-gestor.mjs';
import { GESTIONES_DIVERSAS, planesGastados } from '../netlify/lib/estrategias-cobranza.mjs';
import { bloqueNoRepetirDesdeIA, palancasDesdeIA, palancasConVueltaIA } from '../www/ia-entrada.js';
import { cuerpoAngelIA, frasesCompartidasIA } from '../www/ia-guardrail.js';

const ahora = new Date('2026-10-19T17:00:00Z');
const cliente = { nombre:'CARLOS HERNANDEZ LOPEZ', numCliente:'TEST-COBRO-0',
  tipo:'convenio', diaPago:'Lunes', cuotaSemanal:420, numeroPagos:52, pagosRealizados:12 };
const opciones = { variante:'ficha', etapa:'visita', relacion:'deudor', objetivo:'hoy',
  tono:'media', extension:'normal', perfil:'regular', solucion:'auto', nombreGestor:'Angel Ubaldo',
  montoManual:1250, incluirMonto:true, montoPropuesto:0, atraso:12, contexto:'', oferta:'', lineas:'' };
const entrada = (o = {}, memoria = {}) => ({ tipo:'cobranza', cliente, opciones:{...opciones,...o}, memoria });
const armar = (o = {}, memoria = {}) => armarGestorConEjemplos(entrada(o, memoria), {ahora});
const seccion = (p, nombre) => p.systemPrompt.split('## '+nombre+'\n')[1]?.split('\n\n## ')[0] || '';
const fallos = [];
let casos = 0;
function prueba(nombre, fn) {
  try { fn(); casos++; }
  catch (e) { fallos.push(nombre+': '+e.message); }
}

prueba('el cuerpo condicional anterior sigue siendo comparable', () => {
  const previo = 'Buenas tardes, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Si ya realizó su pago, envíeme su comprobante para revisarlo. Si no, le pido que hoy realice su pago de $1,250. Si lo necesita, puedo pasar a su domicilio. Que tenga buena tarde.';
  const anteriores = anterioresDesdeIA('', bloqueNoRepetirDesdeIA(previo), {angel:true});
  assert.equal(anteriores.length, 1);
  assert.match(anteriores[0], /comprobante para revisarlo/);
  assert.match(anteriores[0], /le pido que hoy realice su pago/);
  assert.doesNotMatch(anteriores[0], /Soy Angel|Banco Azteca|Que tenga/);
  assert.ok(frasesCompartidasIA(cuerpoAngelIA(previo), anteriores, 9), 'un cuerpo idéntico debe detectarse');
});
prueba('los literales obligatorios no producen una repetición falsa', () => {
  const o = {oferta:'Campaña autorizada: regulariza con $900 y cubre su atraso',extension:'detallado'};
  const inicial = armar(o);
  const literal = inicial.gestor.literales.find(t=>t.split(/\s+/).length>=9);
  assert.ok(literal, 'el caso debe incluir un fragmento fijo largo');
  const previo = 'Buenas tardes. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+literal+' Una respuesta distinta facilita organizar la atención que se requiera. Que tenga buena tarde.';
  const p = armar(o,{noRepetir:bloqueNoRepetirDesdeIA(previo)});
  assert.equal(frasesCompartidasIA(literal.replace(/\*/g,''),p.gestor.anteriores,9),'');
  assert.ok(p.gestor.anteriores.some(t=>t.includes('Una respuesta distinta')),'el resto del cuerpo se conserva');
});

if (GESTIONES_DIVERSAS) {
  prueba('leer las palancas antiguas y el historial acumulado de tres planes', () => {
    assert.deepEqual(planesGastados(['gestor-gestion:resolver','gestor-gestion:verificar']), ['resolver','verificar']);
    assert.deepEqual(planesGastados(['otra','gestor-gestion:resolver.desconocido.verificar.respuesta']), ['resolver','verificar','respuesta']);
  });
  for (const extension of ['normal','detallado']) for (const tono of ['suave','media','alta']) {
    prueba('rotación con almacenamiento real: '+extension+'/'+tono, () => {
      let guardada = null;
      const recientes = [];
      for (let i=0;i<12;i++) {
        const p = armar({extension,tono}, {palancasGastadas:palancasDesdeIA(guardada)});
        const plan = p.gestor.planGestion;
        assert.ok(plan);
        assert.ok(!recientes.slice(-3).includes(plan), 'repite '+plan+' en vuelta '+(i+1));
        recientes.push(plan);
        guardada = JSON.stringify(palancasConVueltaIA(guardada, p.palancas));
        assert.deepEqual(planesGastados(palancasDesdeIA(guardada)), recientes.slice(-3));
      }
    });
  }
  prueba('el tono no impone otro orden al plan libre', () => {
    for (const tono of ['suave','media','alta']) {
      const p = armar({tono});
      assert.equal(p.gestor.ordenAngel, '');
      assert.doesNotMatch(seccion(p, 'El tono de este mensaje (manda sobre los ejemplos)'), /Después de la entrada, primero|Después de lo de su cuenta/);
      assert.equal(p.gestor.tonoAngel, tono);
      if (tono === 'alta') assert.match(p.systemPrompt, /Que se note que tiene que quedar/);
    }
    const sugerido = armar({montoPropuesto:740});
    assert.ok(sugerido.gestor.ordenAngel, 'el orden específico del sugerido se conserva');
    assert.match(seccion(sugerido, 'Qué buscas'), /Su pago sugerido, en su propia oración/);
  });
  prueba('Detallado no reintroduce una solicitud de comprobante omitida', () => {
    const p = armar({extension:'detallado'});
    assert.equal(p.gestor.planGestion, 'resolver');
    assert.doesNotMatch(seccion(p,'Qué buscas'), /comprobante/);
    const instrucciones = seccion(p,'Así se les escribe a otros clientes').split('Escribe uno NUEVO')[1];
    assert.ok(instrucciones);
    assert.doesNotMatch(instrucciones, /en cuanto te mande su comprobante|puede que todavía no se refleje/);
    assert.match(seccion(p,'Plan de gestión específico (manda en las partes libres)'), /no solicites comprobante/);
  });
  prueba('Otra versión ve el borrador sin afirmar que fue enviado', () => {
    const previo = 'Para organizar la recepción necesito confirmar la disponibilidad que usted me indique durante el día.';
    const p = armar({}, {noRepetir:bloqueNoRepetirDesdeIA(previo)});
    assert.ok(p.systemPrompt.includes('Redacciones anteriores de este caso'), 'falta el borrador previo en el prompt');
    assert.ok(p.systemPrompt.includes(previo));
    assert.doesNotMatch(p.systemPrompt, /Este texto ya fue enviado/);
  });
  prueba('la regularización autorizada conserva su secuencia de campaña', () => {
    const p = armar({oferta:'Hoy regulariza con $900 y cubre su atraso',extension:'detallado'});
    assert.equal(p.gestor.planGestion, '');
    assert.equal(p.gestor.ordenAngel, 'campana');
    assert.doesNotMatch(seccion(p,'Qué buscas'), /comprobante/);
  });
}

for (const [nombre, o, forma, monto] of [
  ['requerido',{},'angel',1250],
  ['sugerido',{montoPropuesto:740},'angel',740],
  ['oculto',{incluirMonto:false,montoPropuesto:740},'angel',0],
  ['pago reportado',{contexto:'Ya pagó ayer'},'comprobante',0],
  ['sin visitas',{contexto:'No quiere que pase al domicilio'},'angel',1250],
]) prueba('contrato de '+nombre, () => {
  const p = armar(o);
  assert.equal(p.gestor.forma, forma);
  assert.equal(p.gestor.montoEnTexto, monto);
  if(nombre==='sin visitas') {
    assert.equal(p.gestor.cierreAngel.oferta, '');
    assert.ok(p.gestor.prohibir.some(x => /no quiere que pases/.test(x.txt)));
  }
});
if (fallos.length) {
  for (const f of fallos) console.error('FALLO · '+f);
  process.exitCode=1;
} else console.log('OK · '+casos+' regresiones de variedad con memoria y prompts reales');
