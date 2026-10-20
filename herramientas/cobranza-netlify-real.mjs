#!/usr/bin/env node
/**
 * Sondeo sin clientes reales de la función de Netlify publicada.
 * Primero solo_prompt (NO consume Gemini). Con --gemini, solicita hasta
 * tres mensajes ficticios, uno por vuelta y con memoria de palancas.
 * No envía WhatsApp, no escribe Firebase ni usa la cuenta de un cliente.
 */
import assert from 'node:assert/strict';

const sitio = (process.env.CONVAU_TEST_URL || 'https://magenta-chaja-f4a2b0.netlify.app').replace(/\/+$/, '');
const url = sitio + '/.netlify/functions/armar-prompt';
const base = {
  tipo: 'cobranza',
  cliente: {nombre:'CARLOS HERNANDEZ LOPEZ',numCliente:'01-01-00000-0000000',
    tipo:'convenio',diaPago:'Lunes',cuotaSemanal:400,numeroPagos:52,pagosRealizados:10},
  opciones: { variante:'ficha',relacion:'deudor', etapa:'visita',objetivo:'hoy',
    nombreGestor:'Ángel Ubaldo',tono:'media',extension:'normal',
    incluirMonto:true,montoManual:1250,montoPropuesto:0,atraso:12,
    solucion:'auto',contexto:'',lineas:'',oferta:'',perfil:'regular' },
  memoria: {palancasGastadas:[]},
};
const bodyDe = o => ({...base,opciones:{...base.opciones,...o}});
const casos = [
  ['requerido',bodyDe({})],
  ['sugerido',bodyDe({montoPropuesto:740,extension:'detallado'})],
  ['sin cifras',bodyDe({incluirMonto:false,montoManual:1250,montoPropuesto:740})],
  ['seguimiento',bodyDe({etapa:'seguimiento'})],
  ['saber qué pasó',bodyDe({etapa:'dialogo',extension:'corto'})],
  ['notificación',bodyDe({etapa:'notificacion',extension:'detallado'})],
  ['no visitar',bodyDe({contexto:'No quiere que pase al domicilio'})],
];
async function pedir(payload) {
  const res = await fetch(url, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(28000)});
  const raw=await res.text();
  let j;
  try{j=JSON.parse(raw)}catch{throw new Error('HTTP '+res.status+' respuesta no JSON: '+raw.slice(0,150))}
  if (!res.ok || j.error) throw new Error('HTTP '+res.status+' '+JSON.stringify(j.error||j).slice(0,350));
  return j;
}
console.log('Probando servidor publicado: '+sitio);
for(const [label,entrada] of casos) {
  const j=await pedir({...entrada,solo_prompt:true});
  assert.ok(j.systemPrompt?.length>500, label+' sin prompt de sistema');
  assert.ok(j.gestor?.forma, label+' no utilizó motor de gestor');
  if(label==='requerido') assert.equal(j.gestor.montoEnTexto,1250,'requerido');
  if(label==='sugerido') assert.equal(j.gestor.montoEnTexto,740,'sugerido');
  if(label==='sin cifras') assert.equal(j.gestor.montoEnTexto,0,'ocultar cifras');
  if(label==='saber qué pasó') assert.equal(j.gestor.forma,'dialogo');
  if(label==='notificación') assert.equal(j.gestor.forma,'documento');
  console.log(' ✓ '+label+' → '+j.gestor.forma+' · argumentos: '+(j.palancas||[]).filter(x=>x.startsWith('gestor-argumento:')).join(','));
}
console.log('OK · la función de producción ensambla correctamente las siete opciones de prueba.');
if(!process.argv.includes('--gemini')) process.exit(0);

const resultados=[],recientes=[];
for(let i=0;i<3;i++){
  const entrada=bodyDe({});
  entrada.memoria={palancasGastadas:recientes.slice(-14)};
  const j=await pedir({...entrada,final:true});
  const texto=String(j.final?.texto||'').trim();
  if(!texto) throw new Error('Gemini/respaldo no entregó texto en variante '+(i+1)+': '+JSON.stringify(j.final?.motivo||j.error).slice(0,250));
  assert.ok(j.final?.ok,'revisión final no aprobada');
  // Registrar la memoria usada para probar regeneración del MISMO cliente.
  recientes.push(...(j.palancas||[]).filter(x=>typeof x==='string'));
  resultados.push({texto,modelo:j.modelo||'',banco:!!j.banco,revision:j.final.revision?.resumen||'',palancas:j.palancas||[]});
  console.log('\nVERSIÓN '+(i+1)+' · '+(j.modelo||'sin modelo')+'\n'+texto);
}
const palabras=s=>new Set(s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/\p{L}+/gu)||[]);
const sim=(a,b)=>{const x=palabras(a),y=palabras(b);const intersect=[...x].filter(t=>y.has(t)).length;return intersect/Math.max(1,x.size+y.size-intersect)};
const coincidencias=[sim(resultados[0].texto,resultados[1].texto),sim(resultados[1].texto,resultados[2].texto),sim(resultados[0].texto,resultados[2].texto)];
console.log('\nSimilitud léxica Jaccard (0 distinto, 1 igual): '+coincidencias.map(x=>x.toFixed(2)).join(' / '));
console.log('Cambios de palancas: '+resultados.map(x=>x.palancas.filter(t=>t.startsWith('gestor-argumento:')).join(',')).join(' / '));
console.log('NOTA: esta prueba comprueba solo 3 generaciones con datos ficticios; no envía WhatsApp ni comprueba entrega.');
