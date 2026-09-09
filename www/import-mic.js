// ═══════════════════════════════════════════════════════════════
// import-mic.js — El respaldo del handheld, convertido en ocho campos
//
// QUÉ ES EL ARCHIVO. El MIC exporta un `.txt` que por dentro es base64
// de una base SQLite. No es una pantalla: no se escanea, se abre. Ahí
// se cae toda la cadena de la cámara — compresión, 6 MB, 10 segundos y
// «toma la foto más de frente».
//
// LOS OCHO CAMPOS, y ni uno más (decisión del gestor, 9-sep-2026):
//   numCliente · nombre · pagoRequerido · pagoSugerido · diasAtraso ·
//   fechaUltAbono · importeUltAbono · fechaDato
// Descartados a propósito: saldo actual, saldo atrasado, moratorios,
// número de créditos, detalle por crédito, referencia de campo,
// resultado y observación de la última gestión, nivel de riesgo, score
// y coordenadas.
//
// LO QUE NO ENTRA NUNCA. `RefPersoCobza` trae 533 referencias
// personales con nombre, domicilio y teléfono. Por la disposición de
// CONDUSEF solo el deudor, el aval o el obligado solidario pueden ser
// contactados para presionar el pago: esa tabla no se lee, no se
// guarda y no llega al generador de mensajes. Tampoco entra nada que
// permita a la app inferir montos de oferta — eso lo decide PAX y se
// captura a mano.
//
// EL ARCHIVO NO SALE DEL TELÉFONO. Trae RFC, CLABE y esas referencias.
// Todo el trabajo es local; ninguna función de Netlify lo ve.
//
// POR QUÉ EL RECONOCIMIENTO VA PRIMERO. El esquema es del banco y puede
// cambiar entre versiones del handheld. Si una columna cambia de nombre
// y el extractor la busca por el viejo, el resultado no es un error:
// son 207 clientes actualizados con ceros. Eso ya mordió en este
// proyecto con los encabezados del Excel — «Planes» pasó a «Plan de
// Pago» y 108 clientes entraron sin plan, en silencio. Aquí el orden es
// al revés: primero se dice qué se encontró y qué no, y solo se extrae
// lo que está confirmado.
//
// ES module puro, sin DOM y sin window: se prueba entero en node.
// ═══════════════════════════════════════════════════════════════

// ── El mapa del esquema ──────────────────────────────────────
// UN SOLO SITIO. Cuando el banco cambie un nombre, se corrige aquí y en
// ningún otro lado. Cada campo lleva la lista de nombres que se aceptan,
// del más específico al más general, y si es obligatorio.
//
// `de` dice de qué tabla sale: 'cliente' o 'credito'. Un cliente puede
// tener hasta 14 créditos (133 de 202 tienen más de uno), así que los
// campos de crédito se agregan — ver `_plegarCreditos`.
export const MIC_MAPA = {
  tablas: {
    cliente: {
      alias: ['ListaClientes', 'Lista_Clientes', 'Clientes'],
      obligatoria: true,
      // Sin estas columnas la tabla no es la que buscamos, aunque se llame igual.
      firma: ['fifoliocu'],
    },
    credito: {
      alias: ['ListaCreditos', 'Creditos', 'Lista_Creditos', 'CreditosCliente'],
      obligatoria: true,
      firma: ['fnpagoreq'],
    },
  },
  campos: {
    // ── llave ──
    pais:      {de:'cliente', alias:['fiPaisCU'],       obligatorio:true,  tipo:'entero'},
    canal:     {de:'cliente', alias:['fiCanalCU'],      obligatorio:true,  tipo:'entero'},
    sucursal:  {de:'cliente', alias:['fiSucursalCU'],   obligatorio:true,  tipo:'entero'},
    folio:     {de:'cliente', alias:['fiFolioCU'],      obligatorio:true,  tipo:'entero'},
    // ── identificación ──
    nombre:    {de:'cliente', alias:['fcNombreCompleto','fcNombreCliente','fcNombre'], obligatorio:true, tipo:'texto'},
    diaPago:   {de:'cliente', alias:['fiDiaPago'],      obligatorio:false, tipo:'entero'},
    fechaDato: {de:'cliente', alias:['fdFechaInsercion'], obligatorio:true, tipo:'fecha'},
    // ── dinero, por crédito ──
    folioCred: {de:'credito', alias:['folioCU','fiFolioCU'], obligatorio:true, tipo:'entero'},
    pagoReq:   {de:'credito', alias:['fnPagoReq','fnPagoRequerido'], obligatorio:true, tipo:'monto'},
    pagoSug:   {de:'credito', alias:['fnPagoSugerido','fnPagoSug'],  obligatorio:false, tipo:'monto'},
    ultAbonoF: {de:'credito', alias:['fdFechaUltAbono'], obligatorio:false, tipo:'fecha'},
    ultAbonoM: {de:'credito', alias:['fnImporteUltAbono'], obligatorio:false, tipo:'monto'},
    primAtraso:{de:'credito', alias:['fdFecPrimRecAtr'], obligatorio:false, tipo:'fecha'},
  },
};

// Tablas que NO se leen aunque estén. Escrito como lista para que se vea
// que es una decisión, no un olvido.
export const MIC_PROHIBIDAS = ['RefPersoCobza', 'RefPersonalesCobranza'];

// ── Reconocimiento ───────────────────────────────────────────

const _n = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Mira la base y dice qué encontró, sin extraer nada. Es lo que se pinta
 * en el panel antes de tocar la cartera, y lo que hay que leer cuando el
 * banco cambie algo.
 */
export function reconocerMIC(db){
  const tablas = db.tablas();
  const porNombre = new Map(tablas.map(t => [_n(t), t]));

  const halladas = {};
  const faltan = [];
  for(const [papel, spec] of Object.entries(MIC_MAPA.tablas)){
    let real = null;
    // Las que se llaman como esperamos, encaje o no la firma. Se guardan
    // aparte porque «no está la tabla» y «la tabla está pero le cambiaron
    // una columna» mandan a buscar en sitios distintos, y decir el primero
    // cuando pasa el segundo cuesta la tarde.
    const porNombreOk = spec.alias.map(a => porNombre.get(_n(a))).filter(Boolean);

    for(const cand of porNombreOk){
      const cols = (db.columnas(cand) || []).map(_n);
      if(spec.firma.every(f => cols.includes(_n(f)))){ real = cand; break; }
    }
    // Segundo pase: cualquier tabla cuya firma encaje, se llame como se llame.
    if(!real){
      for(const t of tablas){
        const cols = (db.columnas(t) || []).map(_n);
        if(spec.firma.every(f => cols.includes(_n(f)))){ real = t; break; }
      }
    }

    if(real){ halladas[papel] = real; continue; }
    if(!spec.obligatoria) continue;

    if(porNombreOk.length){
      const t = porNombreOk[0];
      const cols = db.columnas(t) || [];
      const cn = cols.map(_n);
      const sinFirma = spec.firma.filter(f => !cn.includes(_n(f)));
      faltan.push(
        `${papel}: la tabla "${t}" SÍ está, pero no tiene ${sinFirma.join(', ')}. ` +
        `Sus columnas son: ${cols.join(', ')}`);
    }else{
      faltan.push(
        `${papel}: no hay ninguna tabla llamada ${spec.alias.join(' / ')} ` +
        `ni ninguna con ${spec.firma.join(', ')}. El archivo trae: ${tablas.join(', ')}`);
    }
  }

  const columnas = {};
  const columnasFaltan = [];
  for(const [campo, spec] of Object.entries(MIC_MAPA.campos)){
    const tabla = halladas[spec.de];
    if(!tabla) continue;
    const cols = db.columnas(tabla) || [];
    const idx = new Map(cols.map(c => [_n(c), c]));
    let real = null;
    for(const a of spec.alias){ const c = idx.get(_n(a)); if(c){ real = c; break; } }
    if(real) columnas[campo] = {tabla, columna: real};
    else if(spec.obligatorio) columnasFaltan.push(`${campo} (buscado como ${spec.alias.join(' / ')} en ${tabla})`);
  }

  return {
    ok: faltan.length === 0 && columnasFaltan.length === 0,
    info: db.info(),
    tablasDelArchivo: tablas.length,
    halladas,
    columnas,
    faltan,
    columnasFaltan,
    // Se dice que se ignoraron, para que nadie crea que se olvidaron.
    ignoradas: tablas.filter(t => MIC_PROHIBIDAS.some(p => _n(p) === _n(t))),
    opcionalesSinColumna: Object.entries(MIC_MAPA.campos)
      .filter(([c, s]) => !s.obligatorio && !columnas[c] && halladas[s.de])
      .map(([c]) => c),
  };
}

// ── Lectura de valores ───────────────────────────────────────

function _monto(v){
  if(v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? n : null;
}

function _entero(v){
  if(v == null || v === '') return null;
  const n = parseInt(String(v).replace(/[^0-9\-]/g, ''), 10);
  return isFinite(n) ? n : null;
}

/**
 * FECHAS: se devuelven como 'AAAA-MM-DD' armado a mano, nunca con
 * `new Date(...)`. En este proyecto ya costó una tarde: `new Date('2026-09-09')`
 * nace a medianoche UTC, seis horas antes que en Tampico, y la
 * comparación se equivoca de día en el filo. Y `toLocaleDateString`
 * da formatos distintos en JS y en Android para el mismo locale.
 *
 * El respaldo trae fechas como texto ('2026-09-08 18:23:00' o
 * '08/09/2026'), y a veces el 1-ene-1901 que el sistema usa como
 * «nunca» — eso se devuelve null, no una fecha de hace un siglo.
 */
export function fechaISO(v){
  if(v == null || v === '') return null;
  const s = String(v).trim();

  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m) return _validar(m[1], m[2], m[3]);

  m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if(m) return _validar(m[3], m[2], m[1]);

  // Número: días julianos de SQLite o milisegundos. Ninguno de los dos
  // aparece en el respaldo; si apareciera, se prefiere no adivinar.
  return null;
}

function _validar(a, m, d){
  const A = +a, M = +m, D = +d;
  if(A < 1950 || A > 2100 || M < 1 || M > 12 || D < 1 || D > 31) return null;
  const p = n => String(n).padStart(2, '0');
  return `${A}-${p(M)}-${p(D)}`;
}

/** Días entre dos 'AAAA-MM-DD'. Sin husos: aritmética sobre UTC en ambos. */
export function diasEntre(desdeISO, hastaISO){
  if(!desdeISO || !hastaISO) return null;
  const a = Date.UTC(+desdeISO.slice(0,4), +desdeISO.slice(5,7)-1, +desdeISO.slice(8,10));
  const b = Date.UTC(+hastaISO.slice(0,4), +hastaISO.slice(5,7)-1, +hastaISO.slice(8,10));
  return Math.round((b - a) / 86400000);
}

/** '#01-01-09305-1774743' — pais(2)-canal(2)-sucursal(5)-folio(7). */
export function armarNumCliente(pais, canal, sucursal, folio){
  if(pais == null || canal == null || sucursal == null || folio == null) return null;
  const p = (n, l) => String(Math.abs(n)).padStart(l, '0');
  return `#${p(pais,2)}-${p(canal,2)}-${p(sucursal,5)}-${p(folio,7)}`;
}

// ── Texto sucio en origen ────────────────────────────────────
// La ñ se guarda como `n` minúscula entre mayúsculas (`ZUnIGA`). Los
// acentos se pierden y NO se inventan: escribir «JOSÉ» donde el banco
// dice «JOSE» es inventar. Y aparecen escapes `u00E9` sin decodificar y
// el literal `undef` en número interior.
export function limpiarTexto(v){
  let s = String(v == null ? '' : v).trim();
  if(!s) return '';
  s = s.replace(/u00([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  s = s.replace(/\bundef\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  // Solo la ñ, y solo entre mayúsculas: es el único caso comprobado.
  s = s.replace(/(?<=[A-ZÁÉÍÓÚ])n(?=[A-ZÁÉÍÓÚ])/g, 'Ñ');
  return s;
}

const DIAS_SEMANA = [null, 'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** fiDiaPago: 1 = Domingo … 7 = Sábado. Descifrado contra fdFechaUltVenc,
 *  limpio en los siete códigos. Arranca en domingo, no en lunes. */
export function diaPagoDesdeCodigo(c){
  const n = _entero(c);
  return (n >= 1 && n <= 7) ? DIAS_SEMANA[n] : '';
}

// ── Extracción ───────────────────────────────────────────────

/**
 * De la base a los ocho campos, un renglón por cliente.
 *
 * DEDUPLICAR POR folioCU. Cuando se registra un abono, la app mete un
 * renglón flaco con solo el nombre completo: dos clientes aparecen dos
 * veces. Se conserva la ficha completa, no la última leída. Y cinco
 * clientes existen SOLO como renglón flaco — esos se apartan, no se
 * inventan.
 */
export function extraerMIC(db){
  const rec = reconocerMIC(db);
  if(!rec.ok){
    return {ok:false, reconocimiento:rec, clientes:[], flacos:[], avisos:[]};
  }
  const col = c => rec.columnas[c] ? rec.columnas[c].columna : null;
  const avisos = [];

  const filasCli = db.filas(rec.halladas.cliente);
  const filasCre = db.filas(rec.halladas.credito);

  // Créditos agrupados por folio del cliente.
  const cFolio = col('folioCred');
  const porFolio = new Map();
  for(const f of filasCre){
    const k = _entero(f[cFolio]);
    if(k == null) continue;
    if(!porFolio.has(k)) porFolio.set(k, []);
    porFolio.get(k).push(f);
  }

  const vistos = new Map();
  const flacos = [];

  for(const f of filasCli){
    const folio = _entero(f[col('folio')]);
    if(folio == null) continue;

    const numCliente = armarNumCliente(
      _entero(f[col('pais')]), _entero(f[col('canal')]),
      _entero(f[col('sucursal')]), folio);
    const nombre = limpiarTexto(f[col('nombre')]);
    const fechaDato = fechaISO(f[col('fechaDato')]);
    const creditos = porFolio.get(folio) || [];

    // Renglón flaco: sin créditos detrás, no hay nada que importar.
    if(!creditos.length){
      flacos.push({numCliente, nombre, motivo:'sin crédito en el archivo'});
      continue;
    }

    const plegado = _plegarCreditos(creditos, col, fechaDato);
    const reg = _normalizar({
      numCliente, nombre,
      fechaDato,
      pagoRequerido: plegado.pagoRequerido,
      pagoSugerido:  plegado.pagoSugerido,
      diasAtraso:    plegado.diasAtraso,
      fechaUltAbono: plegado.fechaUltAbono,
      importeUltAbono: plegado.importeUltAbono,
      diaPago: diaPagoDesdeCodigo(f[col('diaPago')]),
      creditos: creditos.length,
    });

    // Duplicado: gana la ficha con más datos, no la última.
    const previo = vistos.get(numCliente);
    if(!previo || _peso(reg) > _peso(previo)) vistos.set(numCliente, reg);
  }

  const clientes = Array.from(vistos.values());
  if(rec.opcionalesSinColumna.length){
    avisos.push('El archivo no trae: ' + rec.opcionalesSinColumna.join(', ') + '. Esos campos quedan vacíos.');
  }
  avisos.push(..._avisosDeCartera(clientes, flacos));
  return {ok:true, reconocimiento:rec, clientes, flacos, avisos};
}

function _peso(r){
  return (r.pagoRequerido != null ? 1 : 0) + (r.fechaUltAbono ? 1 : 0) +
         (r.nombre ? 1 : 0) + (r.diaPago ? 1 : 0);
}

/**
 * VARIOS CRÉDITOS, UN CLIENTE. La app modela uno; 133 de 202 clientes
 * tienen más de uno, hasta 14.
 *
 *   · pagoRequerido — se suman. Es lo que el cliente debe hoy.
 *   · pagoSugerido  — se suman igual, pero solo si TODOS lo traen: la
 *     suma de unos cuantos no es una cifra que se le pueda decir.
 *   · último abono  — el más reciente de todos, con su importe. Los dos
 *     juntos, nunca la fecha sola: hay un abono de $4 que cuenta como
 *     «pagó» si solo se mira la fecha.
 *   · diasAtraso    — del crédito MÁS ATRASADO, no del último. Tomando
 *     el último fallaban 3 de 25 contra los días reales del martes, y
 *     los tres eran clientes con varios créditos.
 */
function _plegarCreditos(creditos, col, fechaDato){
  const cReq = col('pagoReq'), cSug = col('pagoSug');
  const cAbF = col('ultAbonoF'), cAbM = col('ultAbonoM'), cAtr = col('primAtraso');

  let req = 0, hayReq = false;
  let sug = 0, todosSug = !!cSug;
  let abF = null, abM = null;
  let primero = null;                    // la fecha de atraso más ANTIGUA

  for(const c of creditos){
    const r = _monto(c[cReq]);
    if(r != null){ req += r; hayReq = true; }

    if(cSug){
      const s = _monto(c[cSug]);
      if(s == null || s <= 0) todosSug = false;
      else sug += s;
    }

    if(cAbF){
      const f = fechaISO(c[cAbF]);
      if(f && (!abF || f > abF)){ abF = f; abM = cAbM ? _monto(c[cAbM]) : null; }
    }

    if(cAtr){
      const p = fechaISO(c[cAtr]);
      if(p && (!primero || p < primero)) primero = p;
    }
  }

  return {
    pagoRequerido: hayReq ? Math.round(req) : null,
    pagoSugerido:  (todosSug && sug > 0) ? Math.round(sug) : null,
    fechaUltAbono: abF,
    importeUltAbono: abF ? (abM != null ? Math.round(abM) : null) : null,
    diasAtraso: (primero && fechaDato) ? Math.max(0, diasEntre(primero, fechaDato)) : null,
  };
}

// ── Fusión con la cartera ────────────────────────────────────

/**
 * Cruza lo extraído contra la cartera real y devuelve cuatro montones.
 * NO escribe nada: eso lo hace el panel, y solo con «Aplicar».
 *
 * NO SOBRESCRIBIR. Los convenios, las notas, las fotos y los domicilios
 * corregidos caminando no los conoce el banco. De un cliente que ya
 * existe solo se tocan las cifras del banco y nada más: ni el nombre
 * —que en la cartera puede estar corregido a mano— ni el día de pago,
 * ni el teléfono, ni el tipo.
 *
 * `fechaDato` viaja como `pagoFecha` PORQUE ES LA FECHA DEL DATO, no la
 * de hoy. La pantalla de mensajes ya sabe caducar cifras que cruzaron el
 * corte del cliente (ver _msgReponerPagos en index.html); si el
 * importador pusiera la de hoy, una descarga de la semana pasada
 * entraría disfrazada de fresca y el mensaje le diría al cliente una
 * cantidad que ya no es la suya.
 */
export function fusionarMIC(extraidos, cartera, opciones){
  const op = opciones || {};
  const crearNuevos = op.crearNuevos !== false;
  const idx = _indexarCartera(cartera);

  const nombresCartera = cartera
    .map(c => ({cliente:c, norm:_normNombre(c.nombre || '')}))
    .filter(x => x.norm);

  const actualizar = [], nuevos = [], revisar = [], sinCambio = [];
  const porCriterio = {exacto:0, digitos:0, folio:0};

  for(const e of extraidos){
    const enc = _emparejar(e.numCliente, idx);

    if(enc){
      porCriterio[enc.criterio]++;
      const existente = enc.cliente;
      const datos = _datosBanco(e);
      if(!Object.keys(datos).length){
        revisar.push({...e, motivo:'el archivo no trae ninguna cifra que escribir'});
      }else if(_mismosDatos(existente, datos)){
        sinCambio.push({numCliente:e.numCliente, nombre:existente.nombre, criterio:enc.criterio});
      }else{
        actualizar.push({
          clave: existente._k || existente._key || existente.key || null,
          numCliente: e.numCliente,
          numCarteraq: existente.numCliente,
          criterio: enc.criterio,
          nombre: existente.nombre,       // el de la cartera, no el del banco
          nombreBanco: e.nombre,
          antes: _datosBanco(existente),
          datos,
        });
      }
      continue;
    }

    // ── No está en la cartera ──
    // Sin día de pago, sin domicilio y sin teléfono no se crea: una ficha
    // así nunca sale en Hoy y no se puede ni visitar ni escribir. Va a
    // Revisar con su cifra a la vista, para decidir a mano.
    if(e.fichaIncompleta){
      revisar.push({...e, motivo:'viene sin día de pago, domicilio ni teléfono'});
      continue;
    }

    const norm = _normNombre(e.nombre);
    const parecido = norm ? nombresCartera.find(x => _parecido(x.norm, norm)) : null;
    if(parecido){
      revisar.push({...e, parecidoA: parecido.cliente.nombre, parecidoNum: parecido.cliente.numCliente,
                    motivo:'nombre parecido con número distinto'});
      continue;
    }

    if(crearNuevos) nuevos.push(e);
    else revisar.push({...e, motivo:'no está en tu cartera'});
  }

  return {
    actualizar, nuevos, revisar, sinCambio,
    empate: {
      ...porCriterio,
      total: extraidos.length,
      empataron: porCriterio.exacto + porCriterio.digitos + porCriterio.folio,
    },
  };
}

// ── EMPAREJAR LA LLAVE ───────────────────────────────────────
// AQUÍ SE DECIDE SI HAY PROYECTO. El archivo arma la llave como
// `#01-01-08624-0077643`; la app guarda en `numCliente` exactamente lo
// que se tecleó en la ficha, y al PINTARLA le antepone la almohadilla
// (`'#'+c.numCliente`). O sea que lo que se ve en pantalla y lo que
// está guardado no son la misma cadena, y comparar en crudo daría cero
// empates sobre 207 sin que nada fallara.
//
// Tres criterios, del más seguro al menos, y CADA EMPATE DICE POR CUÁL
// entró. Un empate por folio no vale lo mismo que uno exacto y el panel
// tiene que poder enseñarlo distinto.
//
//   exacto   la misma cadena, ya recortada
//   digitos  solo los dígitos: cubre la almohadilla, los guiones, los
//            espacios y los ceros de relleno de los tramos
//   folio    la cola. La cartera abarca 29 sucursales y 11 canales, así
//            que el prefijo no distingue y la cola sí — pero solo se
//            acepta cuando esa cola es ÚNICA en los dos lados. Si dos
//            clientes la comparten no se adivina: se queda sin empatar.
function _indexarCartera(cartera){
  const exacto = new Map(), digitos = new Map(), folio = new Map();
  const folioRepetido = new Set();
  for(const c of cartera){
    const bruto = String(c.numCliente || '').trim();
    if(!bruto) continue;
    if(!exacto.has(bruto)) exacto.set(bruto, c);
    const d = bruto.replace(/\D/g, '');
    if(d && !digitos.has(d)) digitos.set(d, c);
    const f = _colaFolio(bruto);
    if(f){
      if(folio.has(f)) folioRepetido.add(f);
      else folio.set(f, c);
    }
  }
  for(const f of folioRepetido) folio.delete(f);
  return {exacto, digitos, folio, folioRepetido};
}

/** El último tramo, sin ceros de relleno. `#01-01-08624-0077643` → `77643`. */
function _colaFolio(num){
  const tramos = String(num || '').split(/[^0-9]+/).filter(Boolean);
  if(!tramos.length) return '';
  const cola = tramos[tramos.length - 1].replace(/^0+/, '');
  // POR DEBAJO DE CUATRO DÍGITOS NO SE EMPAREJA. En la cartera real hay
  // seis folios de dos y tres dígitos (73, 344, 530, 582, 603, 931). Con
  // un número así el empate sería casualidad, y una casualidad aquí
  // escribe el adeudo de una persona en la ficha de otra. Esos seis se
  // quedan sin empatar y van a Revisar, que es lo correcto.
  return cola.length >= 4 ? cola : '';
}

function _emparejar(num, idx){
  const bruto = String(num || '').trim();
  if(!bruto) return null;

  let c = idx.exacto.get(bruto);
  if(c) return {cliente:c, criterio:'exacto'};

  const d = bruto.replace(/\D/g, '');
  if(d){
    c = idx.digitos.get(d);
    if(c) return {cliente:c, criterio:'digitos'};
  }

  const f = _colaFolio(bruto);
  if(f && !idx.folioRepetido.has(f)){
    c = idx.folio.get(f);
    if(c) return {cliente:c, criterio:'folio'};
  }
  return null;
}

/** Los únicos campos que el importador escribe sobre un cliente que ya existe. */
function _datosBanco(e){
  const d = {};
  if(e.pagoRequerido != null)   d.pagoRequerido   = e.pagoRequerido;
  if(e.pagoSugerido  != null)   d.pagoSugerido    = e.pagoSugerido;
  if(e.diasAtraso    != null)   d.diasAtraso      = e.diasAtraso;
  if(e.fechaUltAbono)           d.fechaUltAbono   = e.fechaUltAbono;
  if(e.importeUltAbono != null) d.importeUltAbono = e.importeUltAbono;
  if(e.fechaDato)               d.pagoFecha       = e.fechaDato;
  return d;
}

function _mismosDatos(cliente, datos){
  for(const [k, v] of Object.entries(datos)){
    const actual = cliente[k];
    if(typeof v === 'number'){ if(Math.round(Number(actual) || 0) !== Math.round(v)) return false; }
    else if(String(actual || '') !== String(v)) return false;
  }
  return true;
}

const _normNombre = v => String(v || '').toLowerCase().trim().replace(/\s+/g, ' ');

// Mismo criterio que ya usa el importador de Excel: frontera de palabra a
// los dos lados, y mínimo de longitud para que "ana" no case con medio mundo.
const MIN_PARECIDO = 8;
function _parecido(x, y){
  if(!x || !y) return false;
  if(x === y) return true;
  const corto = x.length <= y.length ? x : y;
  const largo = x.length <= y.length ? y : x;
  if(corto.length < MIN_PARECIDO) return false;
  const i = largo.indexOf(corto);
  if(i === -1) return false;
  const antes = (i === 0) || largo[i-1] === ' ';
  const fin = i + corto.length;
  return antes && ((fin === largo.length) || largo[fin] === ' ');
}

// ═══════════════════════════════════════════════════════════════
// LO QUE SOLO SE VE EN LA CARTERA REAL
//
// Estas cuatro reglas no salieron de leer el formato: salieron de mirar
// los 207 clientes del 8-sep-2026. Cada una es un dato que, escrito tal
// cual en la ficha, acaba en un mensaje a un deudor.
// ═══════════════════════════════════════════════════════════════

/**
 * EL RENGLÓN FLACO TIENE CIFRAS. Yo lo había definido como «sin
 * créditos» y es al revés: cinco clientes de la cartera existen solo
 * como renglón flaco —sin teléfono, sin domicilio, sin zona y sin día
 * de pago— pero SÍ traen pago requerido, de $145 a $2,435.
 *
 * O sea que la cifra sirve, y lo que no sirve es crear el cliente: una
 * ficha sin día de pago nunca sale en Hoy, y sin domicilio ni teléfono
 * no se puede ni visitar ni escribir. Así que:
 *   · si YA existe en la cartera → se actualizan sus cifras, normal.
 *   · si NO existe → va a Revisar. No se crea.
 *
 * EL REQUERIDO EN CERO NO ES «YA PAGÓ». En la descarga hay uno solo, y
 * es justamente uno de los cinco flacos, con todo lo demás vacío: es
 * dato incompleto. La regla que aguantaba pedía dos condiciones
 * —requerido 0 Y saldo > 0— y el saldo se descartó de los ocho campos.
 * Sin poder distinguirlo, un 0 NO se escribe: pondría «$0» en la ficha
 * y de ahí puede saltar a un mensaje.
 *
 * UN ABONO DE CERO NO ES UN ABONO. Cinco clientes traen fecha de último
 * abono con importe 0.00, y uno con $3.54. Si se mira solo la fecha,
 * «pagó la semana pasada» — y no pagó. La fecha y el importe viajan
 * juntos, y `abonoReal` dice si de verdad entró dinero.
 *
 * EL SUGERIDO PUEDE SER MENOR QUE EL REQUERIDO. Tres casos, y uno
 * grande: $696 requeridos contra $43 sugeridos. No se corrige ni se
 * esconde — se marca, porque cuál de las dos cifras va al mensaje lo
 * decide el gestor con el chip de v359, no el importador.
 */
function _normalizar(reg){
  const r = {...reg};

  if(r.pagoRequerido === 0){
    r.pagoRequerido = null;
    r.ceroSinRespaldo = true;
  }

  const imp = r.importeUltAbono;
  r.abonoReal = !!(r.fechaUltAbono && imp != null && imp > 0);

  r.fichaIncompleta = !r.diaPago && !r.domicilio && !r.telefono;

  r.sugeridoMenor = !!(r.pagoSugerido != null && r.pagoRequerido != null &&
                       r.pagoSugerido < r.pagoRequerido);
  return r;
}

function _avisosDeCartera(clientes, flacos){
  const avisos = [];
  const n = f => clientes.filter(f).length;

  const sinFecha = n(c => !c.fechaDato);
  if(sinFecha) avisos.push(`${sinFecha} sin fecha del dato: sus cifras no se van a poder caducar.`);

  const cero = n(c => c.ceroSinRespaldo);
  if(cero) avisos.push(`${cero} con pago requerido en $0: se deja vacío, no se escribe. Un 0 no distingue «ya pagó» de «dato incompleto».`);

  const falsoAbono = n(c => c.fechaUltAbono && !c.abonoReal);
  if(falsoAbono) avisos.push(`${falsoAbono} con fecha de abono pero importe en 0: cuentan como NO pagó.`);

  const incompletas = n(c => c.fichaIncompleta);
  if(incompletas) avisos.push(`${incompletas} vienen sin día de pago, domicilio ni teléfono. Si ya están en tu cartera se actualizan; si no, van a Revisar — no se crean.`);

  const menor = clientes.filter(c => c.sugeridoMenor);
  if(menor.length){
    const peor = menor.slice().sort((a,b) => (a.pagoSugerido/a.pagoRequerido) - (b.pagoSugerido/b.pagoRequerido))[0];
    avisos.push(`${menor.length} con pago sugerido MENOR que el requerido (el más marcado: ${peor.nombre}, $${peor.pagoRequerido} contra $${peor.pagoSugerido}). Cuál va al mensaje lo eliges tú.`);
  }

  const sinDias = n(c => c.diasAtraso == null);
  if(sinDias) avisos.push(`${sinDias} sin días de atraso calculables.`);

  if(flacos && flacos.length) avisos.push(`${flacos.length} renglón(es) sin ningún crédito detrás: se apartan.`);
  return avisos;
}

// ═══════════════════════════════════════════════════════════════
// SEGUNDO FORMATO: la cartera ya extraída, en JSON
//
// El mismo respaldo, ya convertido a `cartera-NNNNNNN.json`. Entra por
// el mismo sitio y sale por el mismo sitio: lo único que cambia es de
// dónde se leen los ocho campos.
//
// LO QUE ESTE FORMATO NO PUEDE DAR: los días de atraso. Trae semanas, y
// las semanas NO son días entre siete — dos periodos pueden ser 8 días
// o 13 según dónde cayó el día de pago, porque el periodo cuenta cortes
// cruzados. Multiplicar por siete daría un número redondo, creíble y
// equivocado, y «9 días» es una frase que se le dice al cliente. Los
// días salen de `fdFecPrimRecAtr`, que solo está en el .txt.
// ═══════════════════════════════════════════════════════════════
export function extraerCarteraJSON(texto){
  let d;
  try{ d = JSON.parse(texto); }
  catch(e){ return {ok:false, error:'El archivo no es un JSON válido: ' + e.message, clientes:[], flacos:[], avisos:[]}; }

  const lista = Array.isArray(d) ? d : (Array.isArray(d && d.clientes) ? d.clientes : null);
  if(!lista) return {ok:false, error:'El JSON no trae una lista de clientes.', clientes:[], flacos:[], avisos:[]};
  if(!lista.length) return {ok:false, error:'El JSON viene vacío.', clientes:[], flacos:[], avisos:[]};

  const falta = ['numCliente','nombre','pagoRequerido'].filter(k => !(k in lista[0]));
  if(falta.length){
    return {ok:false, clientes:[], flacos:[], avisos:[],
            error:'Al JSON le faltan campos: ' + falta.join(', ') + '. Trae: ' + Object.keys(lista[0]).join(', ')};
  }

  const vistos = new Map();
  for(const x of lista){
    const numCliente = String(x.numCliente || '').trim();
    if(!numCliente) continue;
    const reg = _normalizar({
      numCliente,
      nombre: limpiarTexto(x.nombre),
      fechaDato: fechaISO(x.fechaDato),
      pagoRequerido: _redondear(x.pagoRequerido),
      pagoSugerido:  _redondear(x.pagoSugerido),
      diasAtraso: null,                       // ver la cabecera: no se inventan
      semanasAtraso: x.semanasAtraso == null ? null : _entero(x.semanasAtraso),
      fechaUltAbono: fechaISO(x.fechaUltAbono),
      importeUltAbono: _redondear(x.importeUltAbono),
      diaPago: String(x.diaPago || '').trim(),
      domicilio: String(x.domicilio || '').trim(),
      telefono: String(x.telefono || '').trim(),
      zona: _zonaLimpia(x.zona),
      lat: _numero(x.lat), lng: _numero(x.lng),
      creditos: null,
    });
    const previo = vistos.get(numCliente);
    if(!previo || _peso(reg) > _peso(previo)) vistos.set(numCliente, reg);
  }

  const clientes = Array.from(vistos.values());
  const avisos = _avisosDeCartera(clientes, []);
  avisos.push('Este formato no trae días de atraso, solo semanas — y las semanas no son días entre siete. Ese campo queda vacío; sale del .txt del MIC.');
  const meta = (d && d.meta) || null;
  if(meta && meta.corteRespaldo) avisos.unshift('Corte del respaldo: ' + meta.corteRespaldo + '.');

  return {ok:true, formato:'cartera-json', meta, clientes, flacos:[], avisos};
}

function _redondear(v){
  const n = _monto(v);
  return n == null ? null : Math.round(n);
}

// ═══════════════════════════════════════════════════════════════
// OLFATEAR EL ARCHIVO
//
// Kotlin manda base64 de lo que sea que se eligió. Aquí se decide qué
// es, sin preguntarle nada al gestor: un modo más, no un módulo nuevo.
//
// El `.txt` del MIC es base64 de un SQLite, o sea que su texto empieza
// por `U1FMaXRl` — «SQLite» en base64. Se comprueba eso, no la
// extensión: el nombre del archivo es una opinión y los bytes son un
// hecho.
// ═══════════════════════════════════════════════════════════════
export function olfatear(base64){
  const b = String(base64 || '').replace(/^data:[^,]*,/, '').trim();
  if(!b) return {formato:null, razon:'No llegó ningún contenido.'};

  // ¿SQLite directo? El archivo binario empieza por "SQLite format 3".
  if(b.startsWith('U1FMaXRlIGZvcm1hdCAz')) return {formato:'sqlite', doble:false};

  let texto;
  try{ texto = _deBase64ATexto(b); }
  catch(e){ return {formato:null, razon:'No se pudo decodificar el archivo.'}; }

  const cabeza = texto.slice(0, 400).trim();
  // El .txt del MIC: base64 de un SQLite.
  if(cabeza.startsWith('U1FMaXRlIGZvcm1hdCAz')) return {formato:'sqlite', doble:true};
  if(/^[\[{]/.test(cabeza)) return {formato:'cartera-json', texto};
  if(cabeza.startsWith('PK\u0003\u0004')) return {formato:'excel'};

  return {formato:null, razon:'No se reconoció el contenido. Empieza por: ' + cabeza.slice(0, 40)};
}

function _deBase64ATexto(b64){
  if(typeof atob === 'function'){
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(u8);
  }
  return Buffer.from(b64, 'base64').toString('utf8');
}

/** base64 → bytes. Se usa para el SQLite; el doble paso lo decide olfatear(). */
export function base64ABytes(b64, doble){
  const limpio = String(b64 || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
  const uno = _b64Bytes(limpio);
  if(!doble) return uno;
  return _b64Bytes(new TextDecoder('utf-8').decode(uno).replace(/\s+/g, ''));
}

function _b64Bytes(b64){
  if(typeof atob === 'function'){
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

// ═══════════════════════════════════════════════════════════════
// EL PLAN DE ESCRITURA
//
// Puro a propósito: devuelve QUÉ se va a escribir y dónde, sin escribir
// nada. Así se puede comprobar en node que ningún plan toca un campo
// que no le toca, cosa que no se puede comprobar mirando la llamada a
// Firebase desde el teléfono.
//
// EL RECIBO LLEVA EL «ANTES». Deshacer una importación de clientes
// nuevos es borrarlos; deshacer una de CIFRAS es reponer las de antes,
// que no es lo mismo. Por eso cada actualización guarda su valor previo
// y el deshacer lo devuelve tal cual — incluido el hueco, cuando el
// campo no existía.
// ═══════════════════════════════════════════════════════════════
export function planDeEscritura(fusion, opciones){
  const op = opciones || {};
  const incluirNuevos = op.incluirNuevos !== false;
  const formato = op.formatoLlave || {almohadilla:true};

  const actualizaciones = [];
  for(const a of fusion.actualizar){
    if(!a.clave) continue;              // sin clave de Firebase no hay dónde escribir
    actualizaciones.push({clave:a.clave, numCliente:a.numCliente, nombre:a.nombre,
                          datos:a.datos, antes:a.antes});
  }

  const creaciones = incluirNuevos ? fusion.nuevos.map(e => _clienteNuevo(e, formato)) : [];

  return {
    actualizaciones,
    creaciones,
    sinClave: fusion.actualizar.filter(a => !a.clave).length,
    resumen: {
      seActualizan: actualizaciones.length,
      seCrean: creaciones.length,
      sinCambio: fusion.sinCambio.length,
      aRevisar: fusion.revisar.length,
    },
  };
}

/**
 * Un cliente que el banco tiene y la cartera no.
 *
 * ENTRA COMO RUTA, NO COMO CONVENIO. El archivo no trae cuota semanal,
 * ni número de pagos, ni fecha de inicio: sin eso no hay calendario, y
 * sin calendario un convenio no puede calcular su atraso. Un cliente de
 * ruta no miente sobre lo que no sabe.
 *
 * Y por fin trae un número: `pagoRequerido` llena el hueco que el
 * cliente de ruta dejaba vacío en el renglón denso y en la celda del
 * panal.
 */
function _clienteNuevo(e, formato){
  const notas = ['Importado del respaldo del MIC (' + (e.fechaDato || 'sin fecha') + ')'];
  if(e.semanasAtraso != null) notas.push('Atraso en el banco: ' + e.semanasAtraso + ' periodo(s)');
  if(e.sugeridoMenor) notas.push('OJO: el pago sugerido ($' + e.pagoSugerido + ') es MENOR que el requerido ($' + e.pagoRequerido + ')');

  return {
    numCliente: aplicarFormatoLlave(e.numCliente, formato),
    nombre: e.nombre,
    telefono: e.telefono || '0000000000',
    domicilio: e.domicilio || '',
    zona: e.zona || '',
    diaPago: e.diaPago || '',
    deudaTotal: 0, pagoInicial: 0, numeroPagos: 1, cuotaSemanal: 0,
    fechaInicio: e.fechaDato || null,
    // ── AQUÍ SÍ ENTRAN LAS COORDENADAS, Y ES UN CASO DISTINTO ──────
    // El importador de Excel las deja en null a propósito, y con razón:
    // ahí saldrían de convertir un domicilio escrito, y un pin sacado de
    // un texto te manda a la casa de al lado sin que se note.
    //
    // Éstas no salen de ningún texto: vienen medidas en el archivo del
    // banco. Comprobado sobre los 202 que las traen — 202 puntos
    // DISTINTOS (ni uno repetido, o sea que no es el pin de la sucursal
    // puesto a todos), 158 con seis decimales, y 40 de las 42 zonas con
    // radio medio por debajo de 400 m. Un geocodificado de texto no da
    // eso.
    //
    // Se guardan y no se usan para nada todavía: la ruta por cercanía
    // sigue muerta y esto no la revive.
    domLat: e.lat != null ? e.lat : null,
    domLng: e.lng != null ? e.lng : null,
    tipo: 'ruta',
    pagosRealizados: 0,
    historialPagos: [],
    notas: notas.join('\n'),
    creadoEn: new Date().toISOString(),
    ..._datosBanco(e),
  };
}

/** Del recibo de una aplicación, el plan para devolverlo todo a como estaba. */
export function planDeDeshacer(recibo){
  const reponer = [];
  for(const a of (recibo.actualizaciones || [])){
    const datos = {};
    // Un campo que ANTES no existía se repone a null, no se deja como
    // quedó: si no, deshacer solo desharía la mitad y sin avisar.
    for(const k of Object.keys(a.datos || {})) datos[k] = (a.antes && k in a.antes) ? a.antes[k] : null;
    reponer.push({clave:a.clave, numCliente:a.numCliente, datos});
  }
  return {reponer, borrar: (recibo.creaciones || []).map(c => c.clave).filter(Boolean)};
}

// ── EL FORMATO DE LA LLAVE LO MANDA LA CARTERA, NO EL ARCHIVO ──
// El archivo arma `#01-01-08624-0077643`. La app guarda en `numCliente`
// lo que el gestor tecleó y le pone la almohadilla al PINTARLO, así que
// lo guardado normalmente no la lleva. Si el importador creara clientes
// nuevos con almohadilla, la cartera quedaría con dos formas de escribir
// lo mismo: el buscador por número encontraría a unos y a otros no, y
// eso no da error — da un cliente que "no existe" con el cliente
// delante.
//
// Se mira lo que ya hay y se copia. Con la cartera vacía no hay nada que
// copiar y se deja como viene del archivo.
export function formatoLlave(cartera){
  let con = 0, sin = 0;
  for(const c of (cartera || [])){
    const n = String(c.numCliente || '').trim();
    if(!n) continue;
    if(n.startsWith('#')) con++; else sin++;
  }
  if(con === 0 && sin === 0) return {almohadilla:true, muestra:0};
  return {almohadilla: con >= sin, muestra: con + sin, con, sin};
}

export function aplicarFormatoLlave(num, formato){
  const n = String(num || '').trim();
  if(!formato) return n;
  if(formato.almohadilla) return n.startsWith('#') ? n : ('#' + n);
  return n.replace(/^#/, '');
}

/**
 * `(Sin zona)` NO es una zona: es la forma que tiene el extractor de
 * decir que no la supo. Escribirla en el catálogo dejaría un nombre
 * eligible al editar un cliente, y el gestor acabaría asignando «(Sin
 * zona)» como si fuera un sitio.
 *
 * En la cartera del 8-sep son cinco, y son exactamente los cinco
 * renglones flacos: sin domicilio, sin teléfono y sin coordenadas
 * tampoco. Se quedan con la zona vacía, que es lo que la app ya sabe
 * pintar como «Sin zona».
 */
function _zonaLimpia(v){
  const z = String(v == null ? '' : v).trim();
  if(!z) return '';
  if(/^\(?\s*sin\s+zona\s*\)?$/i.test(z)) return '';
  return z;
}

function _numero(v){
  if(v == null || v === '') return null;
  const n = Number(v);
  return isFinite(n) && n !== 0 ? n : null;
}

/**
 * Las zonas que hacen falta en el catálogo para que los clientes nuevos
 * puedan elegirse y agruparse.
 *
 * Solo las de los que SE VAN A CREAR. Las de los que ya existen no se
 * tocan: su zona ya está puesta y el catálogo tiene su propio botón
 * («Gestionar zonas → recuperar») desde antes.
 *
 * Se compara sin acentos ni mayúsculas para no meter «Framboyanes» al
 * lado de «FRAMBOYANES», que en la lista se ven como dos sitios.
 */
export function zonasQueFaltan(creaciones, catalogo){
  const hay = new Set((catalogo || []).map(_clave));
  const faltan = new Map();
  for(const c of (creaciones || [])){
    const z = String(c.zona || '').trim();
    if(!z) continue;
    const k = _clave(z);
    if(hay.has(k) || faltan.has(k)) continue;
    faltan.set(k, z);
  }
  return Array.from(faltan.values()).sort((a, b) => a.localeCompare(b, 'es'));
}

const _clave = z => String(z || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
