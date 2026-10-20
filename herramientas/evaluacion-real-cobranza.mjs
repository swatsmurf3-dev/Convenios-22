#!/usr/bin/env node
// Comparación controlada de producción y preview. Solo datos ficticios.
// Uso: node herramientas/evaluacion-real-cobranza.mjs --gemini
import { mkdir, writeFile, rename, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { cuerpoParaCalcoIA } from '../www/ia-guardrail.js';

if (!process.argv.includes('--gemini')) {
  console.error('La evaluación consume generaciones reales. Ejecute con --gemini. No envía WhatsApp ni escribe Firebase.');
  process.exit(2);
}
const salida = process.env.CONVAU_EVAL_SALIDA || 'evaluaciones/cobranza-20261020-suave';
const sitios = [
  {id:process.env.CONVAU_EVAL_BASE_ID || 'produccion',url:process.env.CONVAU_PRODUCCION_URL || 'https://magenta-chaja-f4a2b0.netlify.app'},
  {id:'preview',url:process.env.CONVAU_PREVIEW_URL || 'https://deploy-preview-60--magenta-chaja-f4a2b0.netlify.app'},
];
const clientaSuave={nombre:'MARIA ELENA SOTO RUIZ',numCliente:'01-01-00000-0000001',diaPago:'Martes'};
const tonoSuave={tono:'suave',presion:'suave'};
const todosCasos = process.env.CONVAU_EVAL_PERFIL==='suave' ? [
  ...['normal','corto','detallado'].map(extension=>({id:'suave_'+extension,n:5,cliente:clientaSuave,
    hoja:{...tonoSuave,extension,montoManual:'820',atraso:'6'}})),
  {id:'suave_sugerido',n:5,hoja:{...tonoSuave,extension:'detallado',cifra:'sugerido',pagoSugerido:'740'}},
  {id:'suave_sin_visita',n:1,hoja:{...tonoSuave,contexto:'No quiere que pase al domicilio'}},
  {id:'suave_oculto',n:1,hoja:{...tonoSuave,extension:'detallado',monto:false,pagoSugerido:'740'}},
  {id:'suave_pago_incierto',n:1,hoja:{...tonoSuave,etapa:'seguimiento'}},
  {id:'suave_dia_fijo',n:1,hoja:{...tonoSuave,contexto:'No puede hoy, paso el viernes por la tarde'}},
  {id:'suave_acuerdo',n:1,hoja:{...tonoSuave,contexto:'El lunes quedó en pagar y todavía no ha pagado'}},
  {id:'suave_pago_reportado',n:1,hoja:{...tonoSuave,contexto:'Ya pagó ayer'}},
] : [
  {id:'normal',n:5,hoja:{}},
  {id:'detallado',n:5,hoja:{extension:'detallado'}},
  {id:'sugerido',n:5,hoja:{extension:'detallado',cifra:'sugerido',pagoSugerido:'740'}},
  {id:'suave_otra_clienta',n:5,cliente:{nombre:'MARIA ELENA SOTO RUIZ',numCliente:'01-01-00000-0000001',diaPago:'Martes'},
    hoja:{tono:'suave',presion:'suave',montoManual:'820',atraso:'6'}},
  {id:'alta_otro_cliente',n:5,cliente:{nombre:'RAUL NAVARRO GARCIA',numCliente:'01-01-00000-0000002',diaPago:'Viernes'},
    hoja:{tono:'alta',presion:'alta',extension:'detallado',montoManual:'2300',atraso:'38'}},
  {id:'sin_visita_alta',n:1,hoja:{tono:'alta',presion:'alta',contexto:'No quiere que pase al domicilio'}},
  {id:'sin_cifras',n:1,hoja:{extension:'detallado',monto:false,pagoSugerido:'740'}},
  {id:'pago_reportado',n:1,hoja:{contexto:'Ya pagó ayer'}},
  {id:'pago_incierto_alta',n:1,hoja:{etapa:'seguimiento',tono:'alta',presion:'alta'}},
  {id:'saber_que_paso',n:1,hoja:{etapa:'dialogo',extension:'normal'}},
  {id:'campana',n:1,hoja:{extension:'detallado',oferta:'Campaña autorizada: regulariza con $900 y cubre su atraso'}},
];
const seleccion = (process.env.CONVAU_EVAL_CASOS || '').split(',').filter(Boolean);
const casos = seleccion.length ? todosCasos.filter(c=>seleccion.includes(c.id)) : todosCasos;
if (!casos.length || seleccion.some(id=>!todosCasos.some(c=>c.id===id))) throw new Error('Caso de evaluación desconocido: '+seleccion.join(','));
const ahora = Date.now();
const cliente = {nombre:'CARLOS HERNANDEZ LOPEZ',numCliente:'01-01-00000-0000000',telefono:'0000000000',
  tipo:'convenio',diaPago:'Lunes',cuotaSemanal:420,numeroPagos:52,pagosRealizados:12};
const hoja = {etapa:'visita',objetivo:'hoy',tono:'media',presion:'media',solucion:'auto',extension:'normal',
  monto:true,relacion:'deudor',cifra:'requerido',escena:'visita',resultado:'hoy',contexto:'',oferta:'',
  telContacto:'',lineas:'',montoManual:'1250',atraso:'12',pagoSugerido:''};
const resultados = [];
const errores = [];
const inicio = new Date().toISOString();
await mkdir(salida,{recursive:true});
const hash = x => createHash('sha256').update(x).digest('hex');
const normalizar = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const tokens = x => new Set(normalizar(x).split(' ').filter(Boolean));
const grupos = (x,n=5) => { const p=normalizar(x).split(' ').filter(Boolean),s=new Set();
  for(let i=0;i+n<=p.length;i++)s.add(p.slice(i,i+n).join(' ')); return s; };
const jaccard = (a,b) => { const k=[...a].filter(x=>b.has(x)).length;return k/Math.max(1,a.size+b.size-k); };
async function guardar() {
  const destino=salida+'/resultados.json';
  await writeFile(destino+'.tmp',JSON.stringify({inicio,actualizado:new Date().toISOString(),
    datos:'Solo casos ficticios; no se envía WhatsApp ni se escribe Firebase.',sitios,casos,resultados,errores},null,2)+'\n');
  await rename(destino+'.tmp',destino);
}
async function pedir(sitio, payload) {
  const t=Date.now();
  const r=await fetch(sitio.url.replace(/\/+$/,'')+'/.netlify/functions/armar-prompt',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
  const raw=await r.text();
  let j;try{j=JSON.parse(raw)}catch{throw new Error('HTTP '+r.status+' sin JSON: '+raw.slice(0,160));}
  if(!r.ok || j.error)throw new Error('HTTP '+r.status+': '+JSON.stringify(j.error||j).slice(0,400));
  if(j.final?.pendiente==='correccion' && j.final.correccion) {
    const segunda=await pedir(sitio,{final:true,correccion:j.final.correccion});
    j.final=segunda.json.final;
    if(segunda.json.memoriaEscrita)j.memoriaEscrita={...j.memoriaEscrita,...segunda.json.memoriaEscrita};
  }
  return {json:j,ms:Date.now()-t};
}
for(const caso of casos) {
  const memorias=Object.fromEntries(sitios.map(s=>[s.id,{}]));
  for(let vuelta=1;vuelta<=caso.n;vuelta++) {
    const pares=await Promise.allSettled(sitios.map(async sitio=>{
      const crudo={v:1,tipo:'cobranza',cliente:{...cliente,...caso.cliente},clave:'TEST-EVAL-COBRANZA-'+caso.id,hoja:{...hoja,...caso.hoja},
        gestor:{nombre:'Angel Ubaldo',zona:'America/Monterrey',ahora},memoria:memorias[sitio.id],compromisos:{},build:'evaluacion-real-ficticia'};
      const {json:j,ms}=await pedir(sitio,{crudo,final:true});
      const f=j.final||{},g=j.gestor||{},texto=String(f.texto||''),primero=String(f.textoPrimero||'');
      const cuerpo=cuerpoParaCalcoIA(texto,g.literales||[]);
      const registro={sitio:sitio.id,caso:caso.id,vuelta,modelo:j.modelo||'',
        origen:/^gemini-/.test(j.modelo||'') && !j.banco && !f.banco?'gemini':'respaldo',
        plan:g.planGestion||'',palancas:j.palancas||[],forma:g.forma||'',importeDelContrato:g.montoEnTexto,
        texto,primero,cuerpo,huellaCuerpo:hash(normalizar(cuerpo)),revisionOk:!!f.revision?.ok,
        revision:f.revision?.resumen||'',criticos:f.revision?.criticos||[],avisos:f.revision?.avisos||[],
        reparo:f.reparo||null,respaldo:f.banco||j.banco||null,tiempos:f.tiempos||{},ms,
        palabras:texto.split(/\s+/).filter(Boolean).length,
        dinero:[...texto.matchAll(/\$\s*\d[\d.,]*/g)].map(m=>m[0]),
        huellaPrompt:hash(j.systemPrompt||''),
        comprobanteMencionado:/comprobante|recibo|ticket/i.test(texto),visitaMencionada:/domicilio|visita|puedo pasar|pasar a recibir/i.test(texto)};
      if(j.memoriaEscrita)Object.assign(memorias[sitio.id],j.memoriaEscrita);
      return registro;
    }));
    for(let i=0;i<pares.length;i++) {
      const r=pares[i];
      if(r.status==='fulfilled') {
        resultados.push(r.value);
        console.log(JSON.stringify({sitio:r.value.sitio,caso:caso.id,vuelta,origen:r.value.origen,plan:r.value.plan,
          revision:r.value.revisionOk,palabras:r.value.palabras,ms:r.value.ms}));
      } else {const error={sitio:sitios[i].id,caso:caso.id,vuelta,error:String(r.reason?.message||r.reason)};
        errores.push(error);console.error(JSON.stringify(error));}
    }
    await guardar();
  }
}
const resumen=[];
for(const caso of casos)for(const sitio of sitios) {
  const filas=resultados.filter(x=>x.caso===caso.id&&x.sitio===sitio.id),reales=filas.filter(x=>x.origen==='gemini');
  const pares=[];
  for(let i=0;i<reales.length;i++)for(let j=i+1;j<reales.length;j++)pares.push({
    palabras:jaccard(tokens(reales[i].cuerpo),tokens(reales[j].cuerpo)),
    cincoGramas:jaccard(grupos(reales[i].cuerpo),grupos(reales[j].cuerpo))});
  const media=k=>pares.length?pares.reduce((n,p)=>n+p[k],0)/pares.length:null;
  resumen.push({caso:caso.id,sitio:sitio.id,mensajes:filas.length,reales:reales.length,respaldos:filas.length-reales.length,
    aprobados:filas.filter(x=>x.revisionOk).length,planes:[...new Set(reales.map(x=>x.plan).filter(Boolean))],
    cuerposDistintos:new Set(reales.map(x=>x.huellaCuerpo)).size,jaccardPalabras:media('palabras'),jaccardCincoGramas:media('cincoGramas'),
    promedioPalabras:filas.length?filas.reduce((s,x)=>s+x.palabras,0)/filas.length:null});
}
await writeFile(salida+'/resumen.json',JSON.stringify(resumen,null,2)+'\n');
await guardar();
const guardado=JSON.parse(await readFile(salida+'/resultados.json','utf8'));
if(guardado.resultados.length!==resultados.length || guardado.errores.length!==errores.length)
  throw new Error('La evidencia guardada no coincide con el conteo de la evaluación');
console.log('FIN · '+resultados.length+' respuestas y '+errores.length+' errores. Resultados: '+salida);
