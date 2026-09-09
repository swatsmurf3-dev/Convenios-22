#!/usr/bin/env node
/**
 * espejo-agrupar-zonas.mjs — el agrupamiento, comprobado
 *
 * Uso:  node herramientas/espejo-agrupar-zonas.mjs [cartera.json]
 *
 * Sin argumento corre con una cartera sintética que reproduce la forma
 * real: colonias grandes, una cola larga de colonias de un cliente, una
 * población lejana, y clientes sin coordenada.
 *
 * QUÉ CAZA. Todo lo que el agrupador puede romper sin dar error:
 *   · perder o duplicar un cliente al fundir
 *   · pasarse del diámetro
 *   · inventar un nombre que no era una colonia
 *   · mover a alguien que no debía moverse
 *   · dar dos propuestas distintas para la misma cartera
 *   · colgarse cuando nadie puede fundirse
 *   · fundir algo con una colonia que el gestor sacó a mano
 */

import {
  proponerGrupos, planDeAgrupar, planDeDesagrupar, centrosDeZona,
  metros, puntoDe, PISO_CLIENTES, DIAMETRO_MAX_M,
} from '../www/agrupar-zonas.js';
import { readFileSync } from 'node:fs';

let fallos = 0, pasadas = 0;
const ok  = (m) => { pasadas++; console.log('  ✓ ' + m); };
const mal = (m) => { fallos++;  console.log('  ✗ ' + m); };
const comprobar = (cond, m) => cond ? ok(m) : mal(m);

// ── La cartera ────────────────────────────────────────────────
function carteraSintetica(){
  const cl = [];
  let i = 0;
  const poner = (zona, n, lat, lng, disp) => {
    for(let k = 0; k < n; k++){
      i++;
      cl.push({
        _k: 'k' + i, numCliente: '#01-01-08624-' + String(1000000 + i).slice(1),
        nombre: 'CLIENTE ' + i, zona,
        domLat: lat + (k - n / 2) * disp,
        domLng: lng + ((k % 3) - 1) * disp,
      });
    }
  };
  // Un racimo apretado de colonias grandes
  poner('Framboyanes', 19, 23.7545, -99.1704, 0.0004);
  poner('El Mirador', 18, 23.7529, -99.1752, 0.0004);
  poner('Altavista', 13, 23.7258, -99.1864, 0.0004);
  poner('Álvaro Obregón', 8, 23.7262, -99.1869, 0.0003);
  // La cola larga: colonias de uno, cerca de las grandes
  const colas = ['Betel','Banrural','Industrial','Estrella','Tamatán','FSTSE','UPISSSET','Cuauhtémoc'];
  colas.forEach((z, k) => poner(z, 1, 23.7540 + k * 0.0006, -99.1710 + k * 0.0004, 0));
  // Una población lejana: 37 km. No debe fundirse con nada.
  poner('Jaumave', 25, 23.4100, -99.3800, 0.02);
  // Una colonia aislada de verdad, a 1.8 km del vecino más cercano
  poner('Lejana', 1, 23.7740, -99.1763, 0);
  // Sin coordenada: los renglones flacos
  for(let k = 0; k < 5; k++){
    i++;
    cl.push({_k:'k'+i, numCliente:'#x'+i, nombre:'FLACO '+k, zona:'Sin Punto'});
  }
  // Sin zona: nunca se tocan
  for(let k = 0; k < 3; k++){
    i++;
    cl.push({_k:'k'+i, numCliente:'#y'+i, nombre:'SIN ZONA '+k, zona:'', domLat:23.75, domLng:-99.17});
  }
  return cl;
}

const arg = process.argv[2];
let clientes;
if(arg){
  const d = JSON.parse(readFileSync(arg, 'utf8'));
  const lista = Array.isArray(d) ? d : d.clientes;
  clientes = lista.map((c, n) => ({...c, _k: c._k || ('r' + n)}));
  console.log(`\nCartera real: ${arg} — ${clientes.length} clientes\n`);
}else{
  clientes = carteraSintetica();
  console.log(`\nCartera sintética — ${clientes.length} clientes\n`);
}

// ── La propuesta ──────────────────────────────────────────────
const p = proponerGrupos(clientes);
console.log(`Piso ${p.piso} clientes · diámetro máximo ${p.diametro} m`);
console.log(`${p.zonasAntes} zonas -> ${p.zonasDespues} (${p.grupos.length} agrupadas + ${p.sinCoordenada.length} sin coordenada)\n`);
for(const g of p.grupos){
  const cola = g.absorbe.length ? '  + ' + g.absorbe.join(', ') : '';
  console.log(`  ${String(g.n).padStart(3)} · ${String(g.radio).padStart(4)} m · ${g.nombre}${g.corto ? ' (corta)' : ''}${cola}`);
}
for(const f of p.sinCoordenada) console.log(`  ${String(f.n).padStart(3)} · sin punto · ${f.zona}`);

// ── Invariantes ───────────────────────────────────────────────
console.log('\nINVARIANTES\n');

const conZona = clientes.filter(c => String(c.zona || '').trim());
const enGrupos = p.grupos.reduce((s, g) => s + g.n, 0);
const enSin = p.sinCoordenada.reduce((s, f) => s + f.n, 0);
comprobar(enGrupos + enSin === conZona.length,
  `ni un cliente perdido: ${enGrupos} + ${enSin} = ${conZona.length} con zona`);

const todasLasZonas = new Set(conZona.map(c => String(c.zona).trim()));
const colocadas = new Set();
let repetida = null;
for(const g of p.grupos) for(const z of g.zonas){
  if(colocadas.has(z)) repetida = z;
  colocadas.add(z);
}
for(const f of p.sinCoordenada) colocadas.add(f.zona);
comprobar(!repetida, `ninguna colonia en dos grupos${repetida ? ' — ' + repetida : ''}`);
comprobar(colocadas.size === todasLasZonas.size,
  `todas las colonias colocadas: ${colocadas.size} de ${todasLasZonas.size}`);

const nombresMalos = p.grupos.filter(g => !todasLasZonas.has(g.nombre));
comprobar(!nombresMalos.length,
  `ningún nombre inventado${nombresMalos.length ? ' — ' + nombresMalos.map(g=>g.nombre).join(', ') : ''}`);

// El nombre es la colonia más grande del grupo
const tam = new Map(centrosDeZona(clientes).map(f => [f.zona, f.n]));
const malNombrados = p.grupos.filter(g => g.zonas.some(z => (tam.get(z)||0) > (tam.get(g.nombre)||0)));
comprobar(!malNombrados.length, 'el nombre siempre es la colonia más grande del grupo');

// Diámetro
const anchos = p.grupos.filter(g => g.zonas.length > 1 && g.radio * 2 > p.diametro);
comprobar(!anchos.length,
  `ningún grupo fundido se pasa de ${p.diametro} m${anchos.length ? ' — ' + anchos.map(g=>`${g.nombre} ${g.radio*2}`).join(', ') : ''}`);

// Determinismo
const q = proponerGrupos(clientes);
comprobar(JSON.stringify(p.grupos) === JSON.stringify(q.grupos),
  'la misma cartera da siempre la misma propuesta');

// Determinismo con la lista barajada: el orden de llegada no debe pesar
const barajada = clientes.slice();
for(let i = barajada.length - 1; i > 0; i--){
  const j = (i * 7919 + 13) % (i + 1);          // permutación fija, no aleatoria
  [barajada[i], barajada[j]] = [barajada[j], barajada[i]];
}
const r = proponerGrupos(barajada);
comprobar(JSON.stringify(p.grupos.map(g=>[g.nombre,g.n])) === JSON.stringify(r.grupos.map(g=>[g.nombre,g.n])),
  'el orden de los clientes en la lista no cambia el resultado');

// El plan solo mueve a quien cambia de nombre
const plan = planDeAgrupar(clientes, p.grupos);
const quietos = plan.cambios.filter(c => c.de === c.a);
comprobar(!quietos.length, 'ningún cliente se reescribe con la zona que ya tenía');
const sinClave = plan.cambios.filter(c => !c.clave);
comprobar(!sinClave.length, 'todo cambio lleva la clave del cliente (si no, no se puede escribir)');

const zonasQueMueven = new Set(plan.cambios.map(c => c.de));
const deberianMover = new Set();
for(const g of p.grupos) for(const z of g.absorbe) if((tam.get(z)||0) > 0) deberianMover.add(z);
comprobar(zonasQueMueven.size === deberianMover.size,
  `mueven exactamente las colonias absorbidas: ${zonasQueMueven.size} de ${deberianMover.size}`);

// Los sin zona no se tocan nunca
const sinZonaTocados = plan.cambios.filter(c => !String(c.de).trim());
comprobar(!sinZonaTocados.length, 'los clientes sin zona no entran al plan');

// Las que no tienen coordenada tampoco
const sinPuntoTocadas = plan.cambios.filter(c => p.sinCoordenada.some(f => f.zona === c.de || f.zona === c.a));
comprobar(!sinPuntoTocadas.length, 'las colonias sin coordenada no se mueven ni reciben');

// Deshacer devuelve a todos
const recibo = {cambios: plan.cambios};
const vuelta = planDeDesagrupar(recibo);
comprobar(vuelta.reponer.length === plan.cambios.length,
  `deshacer repone los ${plan.cambios.length} que se movieron`);
const mal2 = vuelta.reponer.filter((v, i) => v.zona !== plan.cambios[i].de);
comprobar(!mal2.length, 'deshacer devuelve a cada uno a SU colonia, no a otra');

// Exclusión: una colonia sacada a mano no se funde ni recibe
const grande = p.grupos[0];
if(grande && grande.absorbe.length){
  const sacada = grande.absorbe[0];
  const e = proponerGrupos(clientes, {excluidas:[sacada]});
  const sigueDentro = e.grupos.some(g => g.nombre !== sacada && g.zonas.includes(sacada));
  comprobar(!sigueDentro, `una colonia excluida se queda sola (${sacada})`);
}else{
  ok('exclusión: no hay grupo fundido en esta cartera, nada que excluir');
}

// Piso imposible: no debe colgarse ni fundir de más
const imposible = proponerGrupos(clientes, {piso: 10000, diametro: DIAMETRO_MAX_M});
comprobar(imposible.grupos.length >= 1, 'un piso inalcanzable termina, no se cuelga');

// Diámetro cero: nada se funde
const cero = proponerGrupos(clientes, {diametro: 0});
comprobar(cero.grupos.every(g => g.zonas.length === 1),
  'con diámetro 0 no se funde nada — el tope manda sobre el piso');

// Coordenada basura
const sucio = clientes.concat([
  {_k:'z1', numCliente:'#z1', nombre:'CERO CERO', zona:'Framboyanes', domLat:0, domLng:0},
  {_k:'z2', numCliente:'#z2', nombre:'FUERA DE RANGO', zona:'Framboyanes', domLat:999, domLng:999},
]);
const cFram = centrosDeZona(sucio).find(f => f.zona === 'Framboyanes');
const oFram = centrosDeZona(clientes).find(f => f.zona === 'Framboyanes');
comprobar(!!cFram && !!oFram && Math.abs(cFram.lat - oFram.lat) < 1e-9,
  'el 0,0 y las coordenadas fuera de rango no arrastran el centro');
comprobar(puntoDe({domLat:0, domLng:0}) === null, 'puntoDe rechaza el 0,0');
comprobar(puntoDe({lat:23.75, lng:-99.17}) !== null, 'puntoDe acepta lat/lng del JSON del respaldo');
comprobar(puntoDe({domLat:23.75, domLng:-99.17}) !== null, 'puntoDe acepta domLat/domLng de la cartera');

// La distancia, contra un valor conocido
const d = metros(23.7545, -99.1704, 23.7529, -99.1752);
comprobar(d > 480 && d < 530, `la distancia da lo que debe: ${Math.round(d)} m entre dos colonias vecinas`);

// Cartera vacía
const vacio = proponerGrupos([]);
comprobar(vacio.grupos.length === 0 && vacio.zonasDespues === 0, 'cartera vacía no revienta');

// Todos sin coordenada
const ciegos = proponerGrupos([{_k:'a', zona:'A'}, {_k:'b', zona:'B'}]);
comprobar(ciegos.grupos.length === 0 && ciegos.sinCoordenada.length === 2,
  'sin ninguna coordenada no se propone nada y se listan las dos');

console.log(`\n${pasadas} pasadas, ${fallos} fallo(s)\n`);
process.exit(fallos ? 1 : 0);
