#!/usr/bin/env node
// Regresiones observadas con el ensamblador y la memoria reales, sin red.
import assert from 'node:assert/strict';
import { armarGestorConEjemplos } from '../netlify/lib/ejemplos-angel.mjs';
import { anterioresDesdeIA, relajarGestorAngel, repararAngelIA, repararTextoAngel } from '../netlify/lib/prompt-gestor.mjs';
import { GESTIONES_DIVERSAS, planesGastados } from '../netlify/lib/estrategias-cobranza.mjs';
import { bloqueNoRepetirDesdeIA, palancasDesdeIA, palancasConVueltaIA } from '../www/ia-entrada.js';
import { cuerpoAngelIA, frasesCompartidasIA, validarSalidaIA } from '../www/ia-guardrail.js';
import { VARIEDAD_CORRECCION_RX, SUGERIDO_CORRECCION_RX, SUAVE_CORRECCION_RX } from '../netlify/functions/armar-prompt.mjs';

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
  prueba('la memoria acotada recorre más de cuatro planes por cliente', () => {
    let guardada=null;
    const planes=[];
    for(let i=0;i<6;i++) {
      const p=armar({}, {palancasGastadas:palancasDesdeIA(guardada)});
      planes.push(p.gestor.planGestion);
      guardada=JSON.stringify(palancasConVueltaIA(guardada,p.palancas));
    }
    assert.equal(new Set(planes).size,6,'no debe quedar encerrado en un ciclo de cuatro planes');
  });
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
    assert.equal(sugerido.gestor.ordenAngel, '', 'el sugerido conserva su oración, no fuerza todo el cuerpo al mismo orden');
    assert.match(seccion(sugerido, 'Qué buscas'), /Su pago sugerido, en su propia oración/);
    assert.ok(sugerido.gestor.literales.includes('Su pago sugerido es de *$740*.'));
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
  prueba('la reparación no aprueba una repetición detectada en otra versión', () => {
    const cuerpo = 'Si mañana le es posible realizar el pago correspondiente, dígame para poder atender su solicitud.';
    const p = armar({}, {noRepetir:bloqueNoRepetirDesdeIA(cuerpo)});
    const texto = 'Buenas tardes, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta es TEST-COBRO-0 y su pago de $1,250. '+cuerpo+' '+p.gestor.literales.join(' ')+' '+p.gestor.cierreAngel.despedida;
    const opciones = {gestor:p.gestor};
    const gr = validarSalidaIA(texto, opciones);
    assert.ok(gr.criticos.some(r=>VARIEDAD_CORRECCION_RX.test(r.detalle)));
    const rel = validarSalidaIA(texto, {gestor:relajarGestorAngel(p.gestor)});
    assert.equal(rel.ok, false, 'la repetición no es una observación cosmética');
    assert.ok(rel.criticos.some(r=>/Otra versión: no repitas/.test(r.detalle)));
    const reparado = repararAngelIA(texto, opciones, gr);
    assert.ok(!reparado?.gr.ok, 'no debe aparecer como generación diversa aprobada');
  });
  prueba('los acentos y la puntuación no esconden una repetición', () => {
    const previo = 'Si ya realizo su deposito le pido que me mande el comprobante para revisarlo';
    const p = armar({}, {noRepetir:bloqueNoRepetirDesdeIA(previo)});
    const gr = validarSalidaIA('Si ya realizó su depósito, le pido que me mande el comprobante para revisarlo.', {gestor:relajarGestorAngel(p.gestor)});
    assert.ok(gr.criticos.some(r=>/Otra versión: no repitas/.test(r.detalle)));
  });
  prueba('Detallado no exige superar el mínimo de Normal', () => {
    const normal = armar(), detalle = armar({extension:'detallado'});
    const libre = p=>p.gestor.largoAngel[0]-p.gestor.literales.reduce((n,t)=>n+t.split(/\s+/).length,0);
    assert.equal(libre(normal), libre(detalle));
    assert.match(detalle.systemPrompt, /Si queda completo en menos palabras, termina ahí/);
    assert.doesNotMatch(detalle.systemPrompt, /Más completo que ellos|incluye DOS apoyos/);
  });
  prueba('la regularización autorizada conserva su secuencia de campaña', () => {
    const p = armar({oferta:'Hoy regulariza con $900 y cubre su atraso',extension:'detallado'});
    assert.equal(p.gestor.planGestion, '');
    assert.equal(p.gestor.ordenAngel, 'campana');
    assert.doesNotMatch(seccion(p,'Qué buscas'), /comprobante/);
  });
}

for (const inventado of [
  'Corresponde al día que tenemos acreditado para resolver esta situación pendiente en el sistema.',
  'Corresponde al plazo que tenemos registrado para solucionar el adeudo actual.',
  'Usted se comprometió a pagar mañana.',
]) prueba('no se relaja el hecho inventado: '+inventado, () => {
  const p = armar({extension:'detallado'});
  const gr = validarSalidaIA('Buenas tardes, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+inventado, {gestor:relajarGestorAngel(p.gestor)});
  assert.ok(gr.criticos.some(r=>/no hay un plazo de solución|no consta una promesa/.test(r.detalle)));
});
prueba('el día semanal y un acuerdo acreditado no son hechos inventados', () => {
  for (const [o,texto] of [
    [{},'Su día de pago registrado es el lunes.'],
    [{acuerdo:{fechaTxt:'lunes',montoTxt:'$1,250'}},'El lunes quedamos en un abono de $1,250.'],
  ]) {
    const g = armar(o).gestor;
    const gr = validarSalidaIA('Buenas tardes, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+texto, {gestor:relajarGestorAngel(g)});
    assert.ok(!gr.criticos.some(r=>/no hay un plazo de solución|no consta una promesa/.test(r.detalle)));
  }
});
prueba('el sugerido conserva su oración independiente incluso al relajar', () => {
  const g = armar({montoPropuesto:740}).gestor;
  const rev = texto => validarSalidaIA('Buenas tardes, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+texto, {gestor:relajarGestorAngel(g)});
  assert.ok(rev('En su cuenta me aparece el pago pendiente, así que Su pago sugerido es de $740.').criticos.some(r=>SUGERIDO_CORRECCION_RX.test(r.detalle)));
  assert.ok(!rev('Le escribo por el pago pendiente de su cuenta. Su pago sugerido es de $740.').criticos.some(r=>/sugerido como oración independiente/.test(r.detalle)));
});
if (GESTIONES_DIVERSAS) prueba('el requerido no se presenta como el saldo de la cuenta', () => {
  const g = armar().gestor;
  const gr = validarSalidaIA('Buenas tardes. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Necesito que quede cubierto el saldo de la cuenta por $1,250.', {gestor:relajarGestorAngel(g)});
  assert.ok(gr.criticos.some(r=>/no es el saldo total/.test(r.detalle)));
});
prueba('la corrección del acento conserva petición y hechos', () => {
  const g = armar().gestor;
  assert.equal(repararTextoAngel('Le escribo para pedirle que realicé su pago. Que tenga un excelente día.',g).texto.startsWith('Le escribo para pedirle que realice su pago.'), true);
  const relato='El pago que realicé ya fue revisado.';
  assert.ok(repararTextoAngel(relato,g).texto.includes(relato));
  const confirmacion='Me confirmó que realicé su pago.';
  assert.ok(repararTextoAngel(confirmacion,g).texto.includes(confirmacion));
});

prueba('Suave detecta el hoy duplicado dentro de una pregunta', () => {
  const g=armar({tono:'suave'}).gestor;
  const revisar=t=>validarSalidaIA('Buenos días, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+t,{gestor:g});
  const mala='¿Le sería posible realizar hoy su pago, ya que hoy es su día de pago?';
  assert.ok(revisar(mala).criticos.some(r=>/Presión suave: menciona hoy/.test(r.detalle)));
  assert.ok(!revisar('Hoy es su día de pago. ¿Le es posible realizarlo?').criticos.some(r=>/Presión suave: menciona hoy/.test(r.detalle)));
});
prueba('Suave detecta la justificación administrativa observada', () => {
  const g=armar({tono:'suave',extension:'detallado'}).gestor;
  for(const t of ['Esto me ayuda a registrar su estatus correctamente.','Esta confirmación permite darle un seguimiento adecuado.']) {
    const gr=validarSalidaIA('Buenos días, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+t,{gestor:g});
    assert.ok(gr.criticos.some(r=>/Presión suave: pide con naturalidad/.test(r.detalle)));
  }
});
prueba('los controles nuevos de Suave no se aplican a Media o Alta', () => {
  for(const tono of ['media','alta']) assert.ok(!armar({tono}).gestor.prohibir.some(x=>x.estiloSuave));
});
prueba('Suave distingue un pedido cordial de la invitación comercial', () => {
  const g=armar({tono:'suave'}).gestor;
  const gr=validarSalidaIA('Buenos días, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Quería invitarlo a realizar su pago.',{gestor:g});
  assert.ok(gr.criticos.some(r=>SUAVE_CORRECCION_RX.test(r.detalle)));
});
if (GESTIONES_DIVERSAS) prueba('Suave respeta la acción de cada plan sin añadir la pregunta genérica', () => {
  let memoria=null;
  const vistos=new Set();
  for(let i=0;i<9;i++) {
    const p=armar({tono:'suave',extension:'detallado'},{palancasGastadas:palancasDesdeIA(memoria)});
    vistos.add(p.gestor.planGestion);
    const tono=seccion(p,'El tono de este mensaje (manda sobre los ejemplos)');
    assert.doesNotMatch(tono,/Lo que pides va como una pregunta amable:/);
    assert.match(tono,/Una sola petición principal/);
    if(p.gestor.planGestion==='practico') {
      assert.doesNotMatch(p.userPrompt,/para revisar lo ocurrido/);
      assert.match(p.userPrompt,/plantea con amabilidad que te avise/);
    }
    if(p.gestor.planGestion==='respuesta') {
      const gr=validarSalidaIA('Buenos días, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo para ver si ya pudo revisar lo de la cuenta.',{gestor:p.gestor});
      assert.ok(gr.criticos.some(r=>/la petición es realizar su pago/.test(r.detalle)));
      assert.ok(relajarGestorAngel(p.gestor).prohibir.some(x=>/la petición es realizar su pago/.test(x.txt)),'la acción no se rebaja a una preferencia cosmética');
    }
    memoria=JSON.stringify(palancasConVueltaIA(memoria,p.palancas));
  }
  assert.ok(vistos.has('practico') && vistos.has('organizar') && vistos.has('respuesta'));
});
if (GESTIONES_DIVERSAS) prueba('Suave no sustituye pedir el pago por el dato del sugerido o la visita', () => {
  for(const solucion of ['plan','liquidar','parcial'])
    assert.ok(!armar({tono:'suave',solucion}).gestor.exigir.some(x=>/Presión suave: la petición de realizar/.test(x.txt)));
  let memoria=null;
  const vistos=new Set();
  for(let i=0;i<9;i++) {
    const p=armar({tono:'suave',montoPropuesto:740},{palancasGastadas:palancasDesdeIA(memoria)});
    if(['pendiente','facilitar'].includes(p.gestor.planGestion)) {
      vistos.add(p.gestor.planGestion);
      const g=relajarGestorAngel(p.gestor);
      const prefijo='Buenos días, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. ';
      const sinPeticion='Su cuenta está pendiente. Su pago sugerido es de $740. Si lo necesita, puedo pasar a su domicilio a recibirlo.';
      const falta=t=>validarSalidaIA(prefijo+t,{gestor:g}).criticos.some(r=>/Presión suave: la petición de realizar/.test(r.detalle));
      assert.ok(falta(sinPeticion),'el importe y la oferta solos no piden el pago');
      for(const peticion of ['¿Le es posible realizar su pago?','Le encargo si puede cubrir esta cantidad.','Por favor, haga su pago.','El pago que le solicito es de $740.','Si puede apoyarme con su pago.','Dígame si puede dejar cubierto su pago.','Le pido por favor que me apoye realizando este monto.'])
        assert.ok(!falta(sinPeticion+' '+peticion),peticion);
    }
    memoria=JSON.stringify(palancasConVueltaIA(memoria,p.palancas));
  }
  assert.deepEqual([...vistos].sort(),['facilitar','pendiente']);
});

prueba('Suave no presenta el sugerido como regularización garantizada', () => {
  const g=relajarGestorAngel(armar({tono:'suave',montoPropuesto:740}).gestor);
  const fallo=t=>validarSalidaIA('Buenos días, señor Carlos. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. '+t,{gestor:g}).criticos.some(r=>/El sugerido no garantiza/.test(r.detalle));
  for(const t of ['Realice su pago de $740 para dejarlo al corriente.','El pago sugerido de $740 es para dejar su cuenta al corriente.']) assert.ok(fallo(t));
  assert.ok(!fallo('¿Le es posible realizar su pago? Su pago sugerido es de $740.'));
});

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
