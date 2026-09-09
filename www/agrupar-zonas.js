// ═══════════════════════════════════════════════════════════════
// agrupar-zonas.js — 43 colonias en 14 zonas de trabajo
//
// EL PROBLEMA QUE RESUELVE. El respaldo del banco trae la colonia tal
// como la escribió quien dio de alta el crédito: 43 nombres distintos
// para 207 clientes, o sea 4.8 clientes por zona. El tablero de Hoy es
// una rejilla de mosaicos por zona; con 43 son quince renglones de
// desplazamiento y casi todos los mosaicos con uno o dos clientes. Lo
// escaso en esa pantalla es el ALTO, y así se gasta entero en encabezar.
//
// POR QUÉ SE PUEDE HACER BIEN. Los clientes que creó la importación
// traen `domLat`/`domLng` MEDIDAS por el handheld del banco — 202 de
// 207, todas distintas, con radio medio por colonia bajo los 400 m. No
// son un geocodificado de texto. Con eso el centro de cada colonia sale
// medido y no adivinado, que es la diferencia entre esto y la ruta por
// cercanía que se retiró en la v187.
//
// AGRUPAR ES REESCRIBIR `zona`, NO METER UN NIVEL NUEVO. Hoy ya tiene
// dos niveles —tablero de zonas y panal de clientes— y un tercero mete
// un toque más entre el gestor y el cliente, de pie y con una mano.
// Además el mosaico, el panal, el mapa de Voronoi y el filtro del
// Centro de envío agrupan TODOS por la cadena del nombre: cambiar la
// cadena arregla las cinco pantallas de una vez y no toca una línea de
// Kotlin.
//
// LO QUE NUNCA HACE:
//   · No parte una colonia. La unidad mínima es la zona completa; si
//     una colonia entra a un grupo, entran todos sus clientes.
//   · No inventa nombres. Un grupo se llama como su colonia más grande.
//     «Norte» y «Sector 3» no son sitios que se le puedan decir a un
//     cliente ni buscar en un mapa.
//   · No coloca una colonia sin coordenadas. Se listan aparte y se
//     quedan como están. Misma regla que el importador con `(Sin zona)`:
//     avisar, nunca inventar.
//   · No toca a los clientes con la zona vacía.
//
// ES module puro, sin DOM y sin window: se prueba entero en node.
// El puente con Firebase vive en import-clientes.js.
// ═══════════════════════════════════════════════════════════════

// ── Los dos únicos parámetros, y por qué no son ajustables ──────
//
// «Si hay que configurarlo, está mal». Un deslizador de "cuántas zonas
// quiero" obliga al gestor a decidir algo que no puede evaluar sin
// verlo, y a re-decidirlo cada importación.
//
// PISO: por debajo de diez clientes un mosaico no paga el alto que
// ocupa en el tablero. Es el número que hace que 43 bajen a 14 sin que
// ningún grupo se estire más de la cuenta.
//
// DIÁMETRO: 1500 m es lo que se camina en una mañana sin volver por el
// coche. Subirlo a 2000 baja a 10 grupos pero mete grupos de 2 km de
// ancho — probado, y no compensa. También es lo que mantiene a Jaumave
// solo sin tener que nombrarlo: está a 37 km, ningún ceil lo alcanza.
export const PISO_CLIENTES = 10;
export const DIAMETRO_MAX_M = 1500;

const R_TIERRA = 6371000;

/** Metros entre dos puntos. Equirectangular con corrección por coseno:
 *  a escala de ciudad el error es de metros y esto no es un catastro. */
export function metros(aLat, aLng, bLat, bLng){
  const k = Math.cos((aLat + bLat) / 2 * Math.PI / 180);
  const dy = (bLat - aLat) * Math.PI / 180 * R_TIERRA;
  const dx = (bLng - aLng) * Math.PI / 180 * R_TIERRA * k;
  return Math.hypot(dx, dy);
}

/**
 * El punto de un cliente, o null.
 *
 * Acepta los dos nombres a propósito: la cartera de la app guarda
 * `domLat`/`domLng` y el JSON del respaldo trae `lat`/`lng`. Un solo
 * lector para los dos evita el único fallo que aquí no daría error —
 * leer el campo equivocado y concluir que nadie tiene coordenadas.
 */
export function puntoDe(c){
  if(!c) return null;
  const la = _num(c.domLat != null ? c.domLat : c.lat);
  const ln = _num(c.domLng != null ? c.domLng : c.lng);
  if(la == null || ln == null) return null;
  // El 0,0 por defecto pone al cliente frente a la costa de África. Un
  // punto imposible es peor que ninguno: éste arrastraría el centro de
  // su colonia al Atlántico y el grupo entero saldría mal.
  if(la === 0 && ln === 0) return null;
  if(la < -90 || la > 90 || ln < -180 || ln > 180) return null;
  return {lat: la, lng: ln};
}

function _num(v){
  if(v == null || v === '') return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

const _txt = v => String(v == null ? '' : v).trim();

/**
 * Una fila por colonia: cuántos clientes tiene, cuántos de ellos traen
 * punto, dónde está su centro y cuánto se extiende.
 *
 * `radio` es la distancia del cliente más lejano al centro — no la
 * media. La media esconde justo el caso que importa: la colonia con un
 * cliente al otro lado del libramiento.
 */
export function centrosDeZona(clientes){
  const porZona = new Map();
  for(const c of (clientes || [])){
    const z = _txt(c.zona);
    if(!z) continue;                       // los sin zona no se agrupan
    if(!porZona.has(z)) porZona.set(z, {zona:z, n:0, puntos:[]});
    const f = porZona.get(z);
    f.n++;
    const p = puntoDe(c);
    if(p) f.puntos.push(p);
  }
  const filas = [];
  for(const f of porZona.values()){
    const centro = _centro(f.puntos);
    filas.push({
      zona: f.zona,
      n: f.n,
      conCoordenada: f.puntos.length,
      lat: centro ? centro.lat : null,
      lng: centro ? centro.lng : null,
      radio: centro ? _radio(centro, f.puntos) : null,
    });
  }
  // Orden fijo: la misma cartera da siempre la misma propuesta.
  filas.sort(_porTamanoLuegoNombre);
  return filas;
}

function _centro(puntos){
  if(!puntos || !puntos.length) return null;
  let la = 0, ln = 0;
  for(const p of puntos){ la += p.lat; ln += p.lng; }
  return {lat: la / puntos.length, lng: ln / puntos.length};
}

function _radio(centro, puntos){
  let m = 0;
  for(const p of puntos) m = Math.max(m, metros(centro.lat, centro.lng, p.lat, p.lng));
  return m;
}

function _porTamanoLuegoNombre(a, b){
  if(b.n !== a.n) return b.n - a.n;
  return String(a.zona).localeCompare(String(b.zona), 'es');
}

const _clave = z => String(z || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * La propuesta.
 *
 * Aglomerativo por cercanía: el grupo más chico busca al vecino más
 * cercano con el que quepa bajo el diámetro, y se funde con él. Se
 * repite hasta que ninguno esté por debajo del piso, o hasta que el que
 * falta ya no tenga con quién.
 *
 * POR QUÉ EL MÁS CHICO PRIMERO, y no el par más cercano. El par más
 * cercano funde antes las dos colonias grandes que están pegadas, y
 * deja para el final las de un cliente, que son justo las que hay que
 * colocar. Empezando por el más chico, cada vuelta resuelve un mosaico
 * de uno.
 *
 * `excluidas` son las colonias que el gestor sacó a mano: ni se funden
 * con nadie ni reciben a nadie. Es el mecanismo de corrección, y va
 * aquí y no en la interfaz porque la propuesta tiene que poder
 * recalcularse entera con las correcciones puestas.
 */
export function proponerGrupos(clientes, opciones){
  const o = opciones || {};
  const piso = o.piso != null ? o.piso : PISO_CLIENTES;
  const diametro = o.diametro != null ? o.diametro : DIAMETRO_MAX_M;
  const excluidas = new Set((o.excluidas || []).map(_clave));

  const filas = centrosDeZona(clientes);
  const sinCoordenada = filas.filter(f => f.lat == null);
  const ubicables = filas.filter(f => f.lat != null);

  // Cada grupo arranca como una sola colonia.
  let G = ubicables.map(f => ({
    zonas: [f.zona],
    n: f.n,
    puntos: null,        // se rellena abajo
    lat: f.lat, lng: f.lng, radio: f.radio,
    fija: excluidas.has(_clave(f.zona)),
  }));

  // Los puntos crudos hacen falta para recalcular centro y radio al
  // fundir. Se agrupan una sola vez.
  const puntosPorZona = new Map();
  for(const c of (clientes || [])){
    const z = _txt(c.zona);
    if(!z) continue;
    const p = puntoDe(c);
    if(!p) continue;
    if(!puntosPorZona.has(z)) puntosPorZona.set(z, []);
    puntosPorZona.get(z).push(p);
  }
  for(const g of G) g.puntos = (puntosPorZona.get(g.zonas[0]) || []).slice();

  let vueltas = 0;
  const TOPE = G.length * 4 + 10;   // ver «bucles que pueden colgarse»
  while(vueltas++ < TOPE){
    const chicos = G
      .map((g, i) => ({g, i}))
      .filter(x => !x.g.fija && x.g.n < piso)
      .sort((a, b) => a.g.n - b.g.n
        || a.g.lat - b.g.lat
        || a.g.lng - b.g.lng
        || String(a.g.zonas[0]).localeCompare(String(b.g.zonas[0]), 'es'));
    if(!chicos.length) break;

    let fundio = false;
    for(const {g: chico, i: iChico} of chicos){
      const candidatos = G
        .map((g, i) => ({g, i}))
        .filter(x => x.i !== iChico && !x.g.fija)
        .sort((a, b) => metros(chico.lat, chico.lng, a.g.lat, a.g.lng)
                      - metros(chico.lat, chico.lng, b.g.lat, b.g.lng));
      for(const {g: vecino, i: iVecino} of candidatos){
        const puntos = chico.puntos.concat(vecino.puntos);
        const centro = _centro(puntos);
        const radio = _radio(centro, puntos);
        if(radio * 2 > diametro) continue;
        G[iVecino] = {
          zonas: vecino.zonas.concat(chico.zonas),
          n: vecino.n + chico.n,
          puntos, lat: centro.lat, lng: centro.lng, radio,
          fija: false,
        };
        G.splice(iChico, 1);
        fundio = true;
        break;
      }
      if(fundio) break;
    }
    // Nadie pudo fundirse: los que quedan cortos se quedan cortos, y eso
    // se dice. Seguir daría vueltas para siempre.
    if(!fundio) break;
  }

  const grupos = G.map(g => {
    // El nombre sale de la colonia con más clientes. Empate: la primera
    // por alfabeto, para que no dependa del orden de llegada.
    const zonas = g.zonas.slice().sort((a, b) => {
      const na = (filas.find(f => f.zona === a) || {}).n || 0;
      const nb = (filas.find(f => f.zona === b) || {}).n || 0;
      if(nb !== na) return nb - na;
      return String(a).localeCompare(String(b), 'es');
    });
    return {
      nombre: zonas[0],
      zonas,
      n: g.n,
      radio: Math.round(g.radio),
      lat: g.lat, lng: g.lng,
      corto: g.n < piso,
      fija: g.fija,
      absorbe: zonas.slice(1),
    };
  });
  grupos.sort((a, b) => b.n - a.n || String(a.nombre).localeCompare(String(b.nombre), 'es'));

  return {
    grupos,
    sinCoordenada,
    // Cuántos nombres de zona quedan en total, contando las que no se
    // pudieron ubicar. Es la cifra que contesta «¿cuántos mosaicos voy a
    // ver?», y no es `grupos.length`.
    zonasAntes: filas.length,
    zonasDespues: grupos.length + sinCoordenada.length,
    piso, diametro,
  };
}

/**
 * Qué clientes cambian de zona, y a cuál.
 *
 * Solo los que de verdad se mueven: una colonia que da nombre a su
 * propio grupo no genera escritura. Escribir el mismo valor que ya
 * estaba cuesta un viaje a Firebase y ensucia el recibo de deshacer con
 * cambios que no lo son.
 */
export function planDeAgrupar(clientes, grupos){
  const destino = new Map();
  for(const g of (grupos || [])){
    for(const z of g.zonas){
      if(z === g.nombre) continue;         // no se mueve
      destino.set(z, g.nombre);
    }
  }
  const cambios = [];
  for(const c of (clientes || [])){
    const z = _txt(c.zona);
    if(!z) continue;
    const a = destino.get(z);
    if(!a || a === z) continue;
    cambios.push({
      clave: c._k || c.clave || null,
      numCliente: c.numCliente || '',
      nombre: c.nombre || '',
      de: z,
      a,
    });
  }
  // Los nombres que quedan vivos después de aplicar, para el catálogo.
  const quedan = new Set();
  for(const g of (grupos || [])) quedan.add(g.nombre);
  // Las colonias absorbidas dejan de tener clientes: salen del catálogo.
  const retirar = [];
  for(const g of (grupos || [])) for(const z of g.absorbe || []) retirar.push(z);

  return {cambios, zonasQueQuedan: Array.from(quedan).sort((a,b)=>a.localeCompare(b,'es')), zonasARetirar: retirar};
}

/**
 * Deshacer: cada cliente vuelve a la colonia que traía.
 *
 * El recibo guarda el `de` de cada cambio, así que devolver es exacto y
 * no depende de volver a calcular nada. Un deshacer que recalcula puede
 * dar un resultado distinto si la cartera cambió entre medias.
 */
export function planDeDesagrupar(recibo){
  const reponer = [];
  for(const c of ((recibo && recibo.cambios) || [])){
    if(!c.clave) continue;
    reponer.push({clave:c.clave, numCliente:c.numCliente, zona:c.de});
  }
  return {reponer, zonasAReponer: Array.from(new Set(reponer.map(r => r.zona))).sort((a,b)=>a.localeCompare(b,'es'))};
}
