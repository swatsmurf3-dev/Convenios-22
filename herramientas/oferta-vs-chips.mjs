#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// oferta-vs-chips.mjs — la oferta contra TODAS las combinaciones.
//
// Un bloque nuevo no se valida mirándolo: se valida armando el prompt
// con cada chip y buscando qué otra instrucción lo contradice. Esto
// recorre situación × objetivo × presión × extensión × alternativa ×
// relación × interruptor de cifras y marca cada choque concreto.
// ─────────────────────────────────────────────────────────────────────
import { armarCobranza } from '../netlify/functions/armar-prompt.mjs';

const C = { nombre:'RAFAEL CONTRERAS GONZALEZ', numCliente:'01-01-09305-1774743',
  cuotaSemanal:685, numeroPagos:52, pagosRealizados:9, fechaInicio:'2026-01-05',
  tipo:'convenio', diaPago:'Martes' };

const OFERTA = 'Liquidacion con descuento. Adeudo total 8,420. Paga 5,100 y se le condonan 3,320. Hay que confirmar antes de que se caiga.';

const EJES = {
  etapa:     ['visita','seguimiento','notificacion'],
  objetivo:  ['hoy','salida'],
  tono:      ['suave','media','alta'],
  extension: ['corto','normal','detallado'],
  solucion:  ['auto','abono','plan','liquidacion','reestructura'],
  relacion:  ['deudor','aval'],
  monto:     [true,false],
};

const casos = [];
for (const etapa of EJES.etapa) for (const objetivo of EJES.objetivo)
 for (const tono of EJES.tono) for (const extension of EJES.extension)
  for (const solucion of EJES.solucion) for (const relacion of EJES.relacion)
   for (const incluirMonto of EJES.monto)
    casos.push({ etapa, objetivo, tono, extension, solucion, relacion, incluirMonto });

// Cada revisión devuelve el nombre del choque si lo encuentra.
const REVISIONES = [
  // 1 · dos ofertas distintas en el mismo mensaje: la del chip y la del PAX.
  (p, c) => (c.solucion !== 'auto' && /\[ALTERNATIVA A OFRECER\]/.test(p))
    ? 'dos ofertas: el chip Alternativa y el bloque del PAX' : '',
  // 2 · el bloque manda construir el mensaje alrededor de la oferta y la
  //     situación prohíbe dar el impago por hecho. No basta con que los
  //     dos bloques coexistan: se comprueba que la oferta venga
  //     CONDICIONADA, que es lo que resuelve el choque.
  (p) => (/\[DÓNDE VA LA PERSUASIÓN\]/.test(p) && /\[OFERTA AUTORIZADA POR PAX\]/.test(p)
          && !/la oferta va CONDICIONADA/.test(p))
    ? 'oferta afirmativa dentro de una situación en condicional' : '',
  // 3 · el interruptor promete cero cifras y la oferta trae cifras.
  (p, c) => (!c.incluirMonto && /\[OFERTA AUTORIZADA POR PAX\]/.test(p)
             && /SIN CIFRAS|ninguna cifra|sin ninguna cifra|no incluyas cifras/i.test(p))
    ? 'cifras prohibidas y oferta con cifras' : '',
  // 4 · en corto, la oferta no puede ser el eje Y las siete partes a la
  //     vez. Se comprueba que el bloque cambie de registro, no que la
  //     frase esté ausente.
  (p, c) => (c.extension === 'corto' && /\[OFERTA AUTORIZADA POR PAX\]/.test(p)
             && !/la oferta ES el mensaje/.test(p))
    ? 'oferta como eje y como dato de paso en extensión corta' : '',
  // 5 · la oferta llega pero ninguna parte del RECORRIDO la nombra. Se
  //     mira el recorrido de verdad ("recorre estas partes: …"), no el
  //     ENCARGO entero, que menciona la palabra por otros motivos.
  (p) => {
    if(!/\[OFERTA AUTORIZADA POR PAX\]/.test(p)) return '';
    const m = p.match(/(?:recorre estas partes[^:]*:|recorre este orden:)([\s\S]*?)(?:\n|$)/);
    const rec = m ? m[1] : '';
    return (rec && !/\bsalida\b|\boferta\b|alternativa|se le ofrece/i.test(rec))
      ? 'la oferta no tiene parte propia en el recorrido' : '';
  },
  // 6 · el ancla que le dice dónde caer tiene que estar siempre.
  (p) => (/\[OFERTA AUTORIZADA POR PAX\]/.test(p)
          && !/ocupa (la parte|el rengl[óo]n)/.test(p))
    ? 'la oferta llega sin ancla de sitio' : '',
  // 8 · el recorrido o el cierre le ceden la cantidad al cliente ("la
  //     determina usted", "no se requiere cubrir la totalidad") cuando la
  //     oferta ya trae una cifra autorizada. Son dos ofertas otra vez.
  (p) => {
    if(!/\[OFERTA AUTORIZADA POR PAX\]/.test(p)) return '';
    const m = p.match(/(?:recorre estas partes[^:]*:|recorre este orden:)([^\n]*)/);
    return (m && /la cantidad la determina|no se requiere cubrir la totalidad|con qu[eé] cantidad|la cantidad la decide/i.test(m[1]))
      ? 'el recorrido le cede la cantidad al cliente teniendo cifra autorizada' : '';
  },
  // 7 · nunca dos salidas a la vez.
  (p) => (/\[OFERTA AUTORIZADA POR PAX\]/.test(p) && /Alternativa que puedes ofrecer:/.test(p))
    ? 'la alternativa generica del chip sigue viva junto a la del PAX' : '',
];

const cuenta = new Map();
const ejemplo = new Map();
for (const c of casos) {
  const p = armarCobranza({ cliente: C, memoria: {},
    opciones: { variante:'v2', perfil:'regular', oferta: OFERTA,
      montoManual:2056, atraso:3, nombreGestor:'Ubaldo',
      firmaTel:'8341600611', telefono:'8341600611', ...c } }).systemPrompt;
  for (const rev of REVISIONES) {
    const q = rev(String(p), c);
    if (!q) continue;
    cuenta.set(q, (cuenta.get(q) || 0) + 1);
    if (!ejemplo.has(q)) ejemplo.set(q, `${c.etapa}/${c.objetivo}/${c.tono}/${c.extension}/${c.solucion}/${c.relacion}/monto:${c.incluirMonto?'sí':'no'}`);
  }
}

console.log(`combinaciones con oferta capturada: ${casos.length}\n`);
if (!cuenta.size) { console.log('✓ ningún choque'); process.exit(0); }
for (const [q, n] of [...cuenta].sort((a,b)=>b[1]-a[1])) {
  console.log(`${String((100*n/casos.length).toFixed(0)).padStart(3)}%  ${q}`);
  console.log(`      ej: ${ejemplo.get(q)}`);
}
