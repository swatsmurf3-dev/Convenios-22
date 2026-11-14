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
];
const entrada = c => ({
  tipo:'cobranza', cliente:CLIENTE,
  opciones: { variante:'ficha', objetivo:'hoy', relacion:'deudor', incluirMonto:true,
    montoManual:518, atraso:5, perfil:'regular', nombreGestor:'Angel Ubaldo',
    extension:'normal', tono:'media', ...c.opciones },
  memoria:{}, final:true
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
let fallos = 0;
for (const c of casos) {
  const payload=entrada(c);
  const local=armarOriginalIA(payload);
  assert(local && local.palancas[0].startsWith('original:'), c.id + ': eligió ruta original');
  assert(!/Así lo escribe un gestor|Ejemplos de Angel|Escríbela como el ejemplo|^[-*]\s*Ejemplo/m.test(local.systemPrompt), c.id + ': sin ejemplos');
  assert(!local.gestor.ejemplos && !local.gestor.textosEjemplo, c.id + ': sin ejemplos adjuntos');
  if (c.id === 'recado') assert(!/IMPORTE autorizado: \$/i.test(local.systemPrompt));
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
    console.log('GEMINI_REAL '+JSON.stringify(fila));
    if (out.statusCode!==200 || !fin.ok || fin.revision?.ok===false) fallos++;
  }
}
console.log('RESULTADO '+JSON.stringify({casos:casos.length,fallos,real,modelo:MODELO_IA}));
if (fallos) process.exitCode=1;
