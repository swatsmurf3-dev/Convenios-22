import assert from 'node:assert/strict';
process.env.GEMINI_API_KEY = 'clave-ficticia-test';
const { handler } = await import('../netlify/functions/armar-prompt.mjs');
const { armarOriginalIA } = await import('../netlify/lib/prompt-original.mjs');
const { MODELO_IA, configGeneracionIA } = await import('../www/ia-nucleo.js');

const CLIENTE = { nombre: 'MARIO ALBERTO DEMO PRUEBA', numCliente: '00-00-00000-0000000',
  cuotaSemanal: 518, numeroPagos: 52, pagosRealizados: 9, tipo: 'convenio', diaPago: 'Sábado' };
const casos = [
  { id:'primero', opciones:{ etapa:'visita' } },
  { id:'seguimiento', opciones:{ etapa:'seguimiento', contexto:'No ha respondido al último mensaje.' } },
  { id:'molesto', opciones:{ etapa:'visita', contexto:'El cliente se molestó con el último mensaje.' } },
  { id:'no-visita', opciones:{ etapa:'visita', contexto:'Hoy no pasaré al domicilio y no ofrezcas una visita.' } },
  { id:'parcial', opciones:{ etapa:'visita', solucion:'abono' } },
  { id:'oferta', opciones:{ etapa:'visita', oferta:'Campaña de regularización autorizada con pago de $410. Únicamente se pone al corriente.' } },
  { id:'dialogo', opciones:{ etapa:'dialogo' } },
  { id:'comprobante', opciones:{ etapa:'visita', contexto:'El titular comentó que ya pagó; pedir comprobante.' } },
  { id:'notificacion', opciones:{ etapa:'notificacion' } },
  { id:'recado', opciones:{ etapa:'visita', relacion:'referencia', notaRecado:'Pedir que el titular se comunique.', nombreRef:'LUISA DEMO' } },
  { id:'acuerdo', opciones:{ etapa:'seguimiento', acuerdo:{fechaTxt:'12 de noviembre',montoTxt:'$300'} } },
  { id:'presion-alta', opciones:{ etapa:'visita', tono:'alta', atraso:35 } },
  { id:'sin-cifras', opciones:{ etapa:'visita', incluirMonto:false, montoManual:0 } },
  { id:'no-es-dia-pago', cliente:{ nombre:'ELENA SOFIA DEMO PRUEBA', numCliente:'00-00-00000-0000011', diaPago:'Lunes' } },
  { id:'otro-titular-1', cliente:{ nombre:'FERNANDO RAUL DEMO PRUEBA', numCliente:'00-00-00000-0000022' }, opciones:{montoManual:687} },
  { id:'otro-titular-2', cliente:{ nombre:'MARIA JOSE DEMO PRUEBA', numCliente:'00-00-00000-0000033' }, opciones:{montoManual:926} },
  { id:'otro-titular-3', cliente:{ nombre:'ALBA PATRICIA DEMO PRUEBA', numCliente:'00-00-00000-0000044' }, opciones:{montoManual:743} },
];
const entrada = c => ({
  tipo:'cobranza', cliente:{...CLIENTE,...(c.cliente||{})},
  opciones: { variante:'ficha', objetivo:'hoy', relacion:'deudor', incluirMonto:true,
    montoManual:518, atraso:5, perfil:'regular', nombreGestor:'Angel Ubaldo',
    extension:'normal', tono:'media', ...c.opciones },
  memoria:c.memoria||{}, final:true
});
const real = process.argv.includes('--real');
const fetchBase = globalThis.fetch;
if (real) {
  const PROXY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';
  globalThis.fetch = (url, options={}) => {
    const u = String(url);
    const m = u.match(/\/models\/([^/?]+):generateContent/);
    if (!m) return fetchBase(url,options);
    const datos = JSON.parse(options.body);
    return fetchBase(PROXY, { method:'POST', headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ modelo:m[1], ...datos }), signal:options.signal });
  };
}
let fallos = 0, avisosEstilo = 0;
const textosModelo = [];
const coincideRegla = (local, t) => local.gestor.prohibir.some(p => {
  try { return new RegExp(p.src, p.flags).test(t); }
  catch { return false; }
});
for (const c of casos) {
  const payload=entrada(c);
  const local=armarOriginalIA(payload);
  assert(local && local.palancas[0].startsWith('original:'), c.id + ': eligió ruta original');
  assert(!/Así lo escribe un gestor|Ejemplos de Angel|Escríbela como el ejemplo|^[-*]\s*Ejemplo/m.test(local.systemPrompt), c.id + ': sin ejemplos');
  assert(!local.gestor.ejemplos && !local.gestor.textosEjemplo, c.id + ': sin ejemplos adjuntos');
  if (c.id === 'recado') {
    assert(!/IMPORTE autorizado: \$/i.test(local.systemPrompt));
    assert(!/Banco Azteca/i.test(local.systemPrompt), 'el prompt de recado no le comunica la institución al modelo');
    assert(coincideRegla(local, 'Le escribo de Banco Azteca por una deuda pendiente.'), 'no revelar deuda a tercero');
  }
  if (c.id === 'parcial') assert(coincideRegla(local,'Con este abono parcial podrá ponernos al corriente.'),'parcial no regulariza');
  if (c.id === 'oferta') assert(coincideRegla(local,'Con un pago único de $410 liquida su cuenta.'),'pago único sin autorización');
  if (c.id === 'molesto') assert(coincideRegla(local,'Sé que usted se molestó con mi último mensaje.'),'no revelar notas internas');
  if (c.id === 'acuerdo') {
    assert(local.gestor.cifrasExtra.includes('$300'), 'el importe de acuerdo es una cifra autorizada aparte');
    assert(local.gestor.exigir.some(x => x.digitos === '300'), 'la ruta del acuerdo exige el importe real');
    assert(coincideRegla(local,'Le escribo de parte de Fincomún.'), 'no inventar institución financiera');
  }
  if (c.id === 'oferta') assert(coincideRegla(local,'PAX autorizó una campaña para su cuenta.'), 'no divulgar el sistema interno');
  if (c.id === 'oferta') {
    const ofertaUnica = armarOriginalIA(entrada({opciones:{etapa:'visita', oferta:'Campaña de regularización autorizada con pago único de $410 para ponerse al corriente.'}}));
    assert(ofertaUnica, 'forma con oferta autorizada');
    assert(!coincideRegla(ofertaUnica,'Puede atender con un pago único de $410.'), 'pago único explícito sí se puede comunicar');
  }
  if (c.id === 'recado') {
    const confirmado = armarOriginalIA(entrada({opciones:{
      etapa:'visita', relacion:'referencia', nombreRef:'LUISA DEMO',
      notaRecado:'No he logrado coincidir con el titular; pedirle un recado.'
    }}));
    assert(confirmado, 'recado con gestión previa real');
    assert(!coincideRegla(confirmado,'No he logrado coincidir con el titular.'), 'se permite una gestión previa solo si está documentada');
    assert(coincideRegla(local,'No he logrado coincidir con el titular.'), 'no se permite una gestión previa no documentada');
  }
  if (c.id === 'no-es-dia-pago') assert(local.systemPrompt.includes('NO coincide con hoy'), 'día distinto de pago');
  if (c.id === 'primero') {
    const entradaConHistorial = entrada({...c, memoria:{palancasGastadas:local.palancas}});
    const next = armarOriginalIA(entradaConHistorial);
    assert(next && next.gestor.angulo !== local.gestor.angulo, 'rotar estrategia al generar de nuevo para el mismo cliente');
  }
  if (!real) {
    const out=await handler({ httpMethod:'POST', body:JSON.stringify({...payload, final:false, solo_prompt:true}) });
    const data=JSON.parse(out.body);
    assert.equal(out.statusCode,200,c.id+': solo_prompt');
    assert(data.palancas?.[0]?.startsWith('original:'),c.id+': servidor eligió ruta original');
    console.log('PRUEBA '+JSON.stringify({caso:c.id,modelo:'solo_prompt',angulo:data.gestor?.angulo,
      tamaño:data.systemPrompt?.length,resultado:'correcto'}));
  } else {
    // La llamada al motor real pasa por el mismo Gemini Proxy de producción,
    // con clientes DEMO; el handler y la revisión sí son los del branch.
    const t0=Date.now();
    const out=await handler({httpMethod:'POST',body:JSON.stringify(payload)});
    const data=JSON.parse(out.body);
    const fin=data.final||{};
    const fila={caso:c.id,status:out.statusCode,ms:Date.now()-t0,modelo:data.modelo,
      ok:fin.ok,texto:fin.texto,criticos:(fin.revision?.criticos||[]).map(x=>x.detalle||x.id),
      avisos:(fin.revision?.avisos||[]).map(x=>x.detalle||x.id),motivo:fin.motivo,pendiente:fin.pendiente};
    const estilo = (fin.revision?.avisos||[]).some(x=>x.id==='original_estilo');
    avisosEstilo += Number(estilo);
    fila.estiloAdministrativo = estilo;
    if (fin.texto && ['primero','otro-titular-1','otro-titular-2','otro-titular-3'].includes(c.id)) textosModelo.push({caso:c.id,texto:fin.texto});
    console.log('GEMINI_REAL '+JSON.stringify(fila));
    if (out.statusCode!==200 || !fin.ok || fin.revision?.ok===false) fallos++;
  }
}
// Similitud textual aproximada entre primeros contactos a distintos clientes,
 // sin nombres ni números: métrica de diagnóstico, no decisión automática.
const normalizar = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/\b(?:mario|fernando|raul|maria|jose|alba|patricia|demo|prueba|angel|ubaldo)\b/g,'persona')
  .replace(/[\d$.,\-#]+/g,' ').replace(/[^a-z\s]/g,' ').replace(/\s+/g,' ').trim().split(' ');
const ngramas = t => { const p=normalizar(t); return new Set(p.slice(0,Math.max(0,p.length-3)).map((_,i)=>p.slice(i,i+4).join(' '))); };
let similaridadMaxima = 0;
for (let i=0;i<textosModelo.length;i++) for (let j=i+1;j<textosModelo.length;j++) {
  const a=ngramas(textosModelo[i].texto),b=ngramas(textosModelo[j].texto);
  const inter=[...a].filter(x=>b.has(x)).length;
  similaridadMaxima=Math.max(similaridadMaxima,inter/(a.size+b.size-inter||1));
}
console.log('RESULTADO '+JSON.stringify({casos:casos.length,fallos,real,modelo:MODELO_IA,
  avisosEstilo,similaridadMaxima:Math.round(similaridadMaxima*100)/100}));
if (fallos) process.exitCode=1;
