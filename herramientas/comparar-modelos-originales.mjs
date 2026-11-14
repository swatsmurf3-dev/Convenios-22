// Ensayo A/B de calidad, no cambia el modelo de producción.
// Solo clientes de prueba. Geminis acceden por proxy Netlify con la clave
// que sigue en el servidor: aquí no se importa ni publica la clave.
import assert from 'node:assert/strict';
process.env.GEMINI_API_KEY = 'clave-ficticia-prueba';
const { handler } = await import('../netlify/functions/armar-prompt.mjs');
const { configGeneracionIA } = await import('../www/ia-nucleo.js');
const modelos = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash'];
const gem38 = configGeneracionIA('cobranza','gemini-3.8-flash');
assert.equal(gem38.thinkingConfig.thinkingLevel,'LOW');
assert(!('temperature' in gem38) && !('topP' in gem38));
const nativo = globalThis.fetch;
const proxy = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';
globalThis.fetch=(url,options={})=>{
  const m=String(url).match(/\/models\/([^/?]+):generateContent/);
  if (!m) return nativo(url,options);
  const datos=JSON.parse(options.body);
  return nativo(proxy,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({modelo:m[1],...datos}),signal:options.signal});
};
const CLIENTE={nombre:'ROSA DEMO PRUEBA',numCliente:'00-00-00000-0000000',cuotaSemanal:518,
  numeroPagos:52,pagosRealizados:8,tipo:'convenio',diaPago:'Sábado'};
const casos=[
  {id:'primer-contacto',opciones:{etapa:'visita',montoManual:824}},
  {id:'seguimiento-sin-respuesta',cliente:{nombre:'JOSE DEMO PRUEBA'},
    opciones:{etapa:'seguimiento',montoManual:1672,contexto:'No respondió a mi último mensaje.'}},
  {id:'campana-solo-regularizar',cliente:{nombre:'ANA DEMO PRUEBA'},
    opciones:{etapa:'visita',montoManual:1937,oferta:'Campaña de regularización autorizada por $1,437. Con ese pago queda al corriente, no liquidada.'}},
  {id:'cliente-con-dificultades',cliente:{nombre:'MIGUEL DEMO PRUEBA'},
    opciones:{etapa:'visita',montoManual:615,perfil:'batallozo',tono:'suave',contexto:'No hay acuerdo de abono ni fecha confirmada.'}},
  {id:'recado-referencia',cliente:{nombre:'MARIO DEMO PRUEBA'},
    opciones:{etapa:'visita',relacion:'referencia',nombreRef:'LUISA DEMO',notaRecado:'Pedirle que transmita un recado privado.'}}
];
const resultados=[];
for(const c of casos){
  for(const modelo of modelos){
    const payload={
      tipo:'cobranza',modelo,final:true,memoria:{},
      cliente:{...CLIENTE,...(c.cliente||{})},
      opciones:{
        variante:'ficha',etapa:'visita',objetivo:'hoy',relacion:'deudor',
        incluirMonto:true,montoManual:518,atraso:5,extension:'normal',
        tono:'media',perfil:'regular',nombreGestor:'Angel Ubaldo',
        ...(c.opciones||{})
      }
    };
    const t=Date.now();let fila={caso:c.id,modelo};
    try{
      const resp=await handler({httpMethod:'POST',body:JSON.stringify(payload)});
      const js=JSON.parse(resp.body);
      const gr=js.final?.revision;
      fila={...fila,ms:Date.now()-t,status:resp.statusCode,
        ok:!!(js.final?.ok && gr?.ok),texto:js.final?.texto||'',
        criticos:(gr?.criticos||[]).map(x=>x.detalle||x.id),
        naturalidad:(gr?.avisos||[]).filter(x=>x.id==='original_estilo').map(x=>x.detalle),
        avisos:(gr?.avisos||[]).filter(x=>x.id!=='original_estilo').map(x=>x.detalle||x.id),
        error:js.gemini?.error?.message||js.error?.message||js.final?.motivo||''
      };
    }catch(e){fila={...fila,ms:Date.now()-t,ok:false,error:String(e.message||e)};}
    resultados.push(fila);
    console.log('COMPARACION '+JSON.stringify(fila));
  }
}
for(const modelo of modelos){
  const r=resultados.filter(x=>x.modelo===modelo), exitos=r.filter(x=>x.ok);
  const tiempos=r.map(x=>x.ms).filter(Number.isFinite);
  console.log('MODELO_RESUMEN '+JSON.stringify({modelo,casos:r.length,ok:exitos.length,
    msPromedio:Math.round(tiempos.reduce((a,b)=>a+b,0)/(tiempos.length||1)),
    avisosEstilo:r.filter(x=>x.naturalidad?.length).length}));
}
