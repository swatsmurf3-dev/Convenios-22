// netlify/lib/firebase-lectura.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// Lee /compromisos y /clientes de Firebase DESDE EL SERVIDOR, para que
// el aviso de la mañana pueda decir a quién hay que ver y qué prometió,
// en vez de un número suelto.
//
// Lee, y escribe UN SOLO campo: avisadoWa, la fecha del último aviso
// mandado por WhatsApp de cada compromiso.
//
// Ese campo es la memoria que evita mandarte el mismo pendiente una y
// otra vez. Se guarda la FECHA y no un sí/no a propósito: con un
// booleano, un compromiso que se pasó y sigue sin resolver quedaría
// avisado para siempre y nunca volvería a recordártelo. Con la fecha,
// la regla es "se manda si avisadoWa no es hoy", así que cada
// pendiente llega una vez al día como mucho y los atrasados reaparecen
// cada mañana hasta que los cierres.
//
// NO toca estado, ni fecha, ni monto, ni nada que sea del gestor. El
// aviso informa; quién cumplió y quién no lo decides tú desde el panel.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ SIN EL SDK DE FIREBASE
// ─────────────────────────────────────────────────────────────────
// El Admin SDK exigiría una cuenta de servicio por proyecto (son tres),
// con su JSON largo pegado a mano en variables de entorno desde un
// teléfono, más una dependencia pesada en la función. Aquí bastan dos
// peticiones HTTP: iniciar sesión como el gestor y leer por REST.
//
// Se usa la MISMA sesión de correo y contraseña que el gestor ya tiene,
// así que las reglas de Firebase (auth != null) aplican tal cual y no
// hay que tocarlas. Sin permisos nuevos, sin cuentas de servicio, sin
// una segunda forma de entrar que mantener.
//
// ─────────────────────────────────────────────────────────────────
// CONFIGURACIÓN — dos variables por gestor en Netlify
// ─────────────────────────────────────────────────────────────────
//   FB_ANGEL_EMAIL       el correo con el que entra a Convenios
//   FB_ANGEL_PASSWORD    su contraseña   ← márcala como secreta
//   FB_GARCIA_EMAIL  / FB_GARCIA_PASSWORD
//   FB_ROMERO_EMAIL  / FB_ROMERO_PASSWORD
//   FB_CAMACHO_EMAIL / FB_CAMACHO_PASSWORD
//   FB_JOSUE_EMAIL   / FB_JOSUE_PASSWORD   <- talon 05, Guillermo Garza:
//                                            la llave es JOSUE porque el
//                                            proyecto se llama josue-garza
//                                            y eso Google no lo renombra.
//   FB_ANGELDOS_EMAIL / FB_ANGELDOS_PASSWORD  <- talon 06, la cartera de
//                                            pruebas de Angel. Sin
//                                            configurar a proposito: no
//                                            hay aviso de pruebas que
//                                            mandar.
//
// El que no esté configurado recibe el aviso corto, sin detalle, en vez
// de fallar. Un gestor sin configurar no puede romperle el aviso a los
// demás.
//
// RECOMENDACIÓN: en vez de la contraseña personal, crea en cada proyecto
// un usuario aparte solo para esto (Firebase Console → Authentication →
// Add user) con una contraseña larga al azar. Si algún día hay que
// rotarla, se rota esa y nadie se queda fuera de la app.
//
// La apiKey y la databaseURL NO son secretos: viajan ya dentro del APK
// y del sitio publicado, y así están en index.html. Van aquí en claro a
// propósito, para que configurar esto sean dos variables por gestor y
// no cuatro — en un teléfono, cada variable menos cuenta.

const PROYECTOS = {
  ANGEL: {
    apiKey: 'AIzaSyCO2_1dcB5qkg0u6LiD9nPR7NA5C4XdS1A',
    db: 'https://ruta-angel-default-rtdb.firebaseio.com',
  },
  GARCIA: {
    apiKey: 'AIzaSyBQ6QVma5mkPG8dPs40-DSdZbpl1_irIKI',
    db: 'https://cobrador-5be5f-default-rtdb.firebaseio.com',
  },
  ROMERO: {
    apiKey: 'AIzaSyC_hswlJboeitnCbv8i4c7HPlg3u1FZarI',
    db: 'https://cobrador-2-90e02-default-rtdb.firebaseio.com',
  },
  CAMACHO: {
    apiKey: 'AIzaSyBx2yFF6it0Ph862rWdRws0h7tE6Th3BYU',
    db: 'https://camacho-6356f-default-rtdb.firebaseio.com',
  },
  JOSUE: {
    apiKey: 'AIzaSyA7ep6GaIs0p17MpUdAwUwL6bdlRwg9MyU',
    db: 'https://josue-garza-default-rtdb.firebaseio.com',
  },
  // Talón 06: la cartera de pruebas de Angel, sobre otra base. Está aquí
  // para que los seis sitios cuadren; sin FB_ANGELDOS_EMAIL/PASSWORD no
  // se lee nada y no pasa nada.
  ANGELDOS: {
    apiKey: 'AIzaSyCnuCHt9ALE-pbbes1qiz4XZFyfW2DeMho',
    db: 'https://angel-2-94735-default-rtdb.firebaseio.com',
  },
};

const TIMEOUT_MS = 10000;

async function _pedir(url, opciones = {}) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...opciones, signal: control.signal });
    const texto = await res.text();
    let json = null;
    try { json = JSON.parse(texto); } catch (e) { /* no era JSON */ }
    return { ok: res.ok, status: res.status, json, texto };
  } finally {
    clearTimeout(reloj);
  }
}

/** Cambia correo y contraseña por un idToken. Es la misma llamada que
 *  hace el SDK del teléfono por dentro. */
async function _entrar(gestor) {
  const p = PROYECTOS[gestor];
  const email = String(process.env[`FB_${gestor}_EMAIL`] || '').trim();
  const password = String(process.env[`FB_${gestor}_PASSWORD`] || '');
  if (!p || !email || !password) return null;

  const r = await _pedir(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${p.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  if (!r.ok || !r.json || !r.json.idToken) {
    console.warn(`[firebase] no se pudo entrar como ${gestor}:`, r.json && r.json.error && r.json.error.message);
    return null;
  }
  return r.json.idToken;
}

async function _leer(gestor, ruta, idToken) {
  const p = PROYECTOS[gestor];
  const r = await _pedir(`${p.db}/${ruta}.json?auth=${encodeURIComponent(idToken)}`);
  if (!r.ok) {
    console.warn(`[firebase] lectura de ${ruta} falló (${r.status})`);
    return null;
  }
  return r.json;
}

/**
 * Los pendientes de hoy de un gestor, ya cruzados con los datos del
 * cliente y listos para escribir en el aviso.
 *
 * SOLO LOS DEL DÍA, y aquí la regla es DISTINTA a la del teléfono.
 * Conviene tenerlo claro porque parece una incoherencia y no lo es:
 *
 *   · La campanita y el panel usan fecha <= hoy, así que muestran los
 *     atrasados en rojo con "Se pasó". Ahí eso es lo útil: son trabajo
 *     sin resolver y hay que verlo.
 *   · El aviso de WhatsApp usa fecha === hoy. Si mandara los
 *     atrasados, un pendiente que llevas tres días sin cerrar te
 *     llegaría tres mañanas seguidas, y a la tercera dejarías de leer
 *     el aviso completo — los del día incluidos.
 *
 * El aviso dice lo que toca HOY. Lo que se acumuló se ve en la app,
 * que es donde se puede resolver de un toque.
 *
 * @returns {Promise<Array|null>} null si no se pudo leer (sin
 *          configurar, contraseña mala, Firebase caído). Un array vacío
 *          significa que sí se leyó y no hay nada pendiente — son cosas
 *          distintas y el aviso las dice distinto.
 */
export async function pendientesDeHoyDe(gestor, hoy) {
  if (!PROYECTOS[gestor]) return null;
  try {
    const idToken = await _entrar(gestor);
    if (!idToken) return null;

    const compromisos = await _leer(gestor, 'compromisos', idToken);
    if (compromisos === null) return null;

    const abiertos = Object.keys(compromisos || {})
      .map(k => ({ key: k, ...compromisos[k] }))
      .filter(c => c && c.estado === 'pendiente' && String(c.fecha || '') === hoy)
      // Por fecha y hora; los que no tienen hora, al final de su día.
      .sort((a, b) =>
        (String(a.fecha || '') + (a.hora || '99:99'))
          .localeCompare(String(b.fecha || '') + (b.hora || '99:99')));

    if (!abiertos.length) return [];

    // Se piden SOLO las fichas necesarias, una por una. Traer /clientes
    // completo serían cientos de registros bajando cada mañana para
    // usar tres.
    const cache = new Map();
    for (const c of abiertos) {
      if (!c.clienteKey || cache.has(c.clienteKey)) continue;
      cache.set(c.clienteKey, await _leer(gestor, `clientes/${c.clienteKey}`, idToken));
    }

    return abiertos.map(c => {
      const f = cache.get(c.clienteKey) || {};
      return {
        ...c,                          // incluye avisadoWa si ya se mandó
        nombre: f.nombre || 'Cliente',
        numCliente: f.numCliente || '',
        telefono: f.telefono || '',
        diaPago: f.diaPago || '',
        zona: f.zona || '',
      };
    });
  } catch (e) {
    console.warn(`[firebase] error leyendo ${gestor}:`, (e && e.message) || e);
    return null;
  }
}

/**
 * Deja anotado que estos compromisos ya se avisaron HOY por WhatsApp.
 *
 * Se llama SOLO después de que CallMeBot aceptó el envío. Si el envío
 * falló no se marca nada, y el siguiente pase del cron lo reintenta —
 * es preferible arriesgar un aviso repetido a perder uno.
 *
 * Un único PATCH con todas las rutas a la vez, en vez de una petición
 * por compromiso: Firebase lo aplica como una sola operación y no
 * quedan a medias si se corta la red a mitad.
 *
 * @returns {Promise<boolean>} si se pudo anotar.
 */
export async function marcarAvisados(gestor, keys, hoy) {
  const p = PROYECTOS[gestor];
  if (!p || !keys || !keys.length) return false;
  try {
    const idToken = await _entrar(gestor);
    if (!idToken) return false;
    const cambios = {};
    for (const k of keys) cambios[`${k}/avisadoWa`] = hoy;
    const r = await _pedir(`${p.db}/compromisos.json?auth=${encodeURIComponent(idToken)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cambios),
    });
    if (!r.ok) console.warn(`[firebase] no se pudo marcar avisados de ${gestor} (${r.status})`);
    return r.ok;
  } catch (e) {
    console.warn(`[firebase] error marcando ${gestor}:`, (e && e.message) || e);
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════
// CONVENIOS QUE PAGAN HOY
// ═══════════════════════════════════════════════════════════════════
// Los clientes de tipo 'convenio' cuyo día de pago cae hoy. No es lo
// mismo que un compromiso: un compromiso es algo que el cliente
// prometió una vez; esto es el ciclo semanal de siempre.
//
// Los de tipo 'ruta' quedan fuera a propósito: a esos los visita el
// gestor y ya aparecen en la pantalla Hoy. Los de convenio pagan en
// tienda, así que lo que hace falta no es ir a verlos sino acordarse de
// comprobar si entró el pago.
//
// LA MARCA DE "YA AVISADO" VA EN EL CLIENTE, no en un nodo nuevo.
// Las reglas de Firebase solo permiten /clientes y /compromisos; un
// nodo /avisosDia sería rechazado y habría que volver a entrar a las
// tres consolas a publicar reglas. Un campo más dentro del cliente
// entra en lo ya permitido, se borra solo si el cliente se borra, y
// además da deduplicación POR CLIENTE: uno dado de alta a media mañana
// entra en el aviso siguiente en vez de esperar a la semana que viene.

const DIAS = { 'Domingo': 0, 'Lunes': 1, 'Martes': 2, 'Miércoles': 3, 'Jueves': 4, 'Viernes': 5, 'Sábado': 6 };

/**
 * Copia EXACTA de estadoCliente() y pagoIdx() de index.html.
 *
 * Está duplicado y es una deuda consciente, igual que la regla de "qué
 * cuenta como de hoy": el original vive dentro de un <script> de
 * index.html y no se puede importar desde el servidor sin arrastrar
 * medio WebView. Son ocho líneas. Si cambian allá, hay que cambiarlas
 * aquí — y este comentario es el recordatorio.
 */
function _pagoIdx(c, hoyMs) {
  const ini = new Date(c.fechaInicio);
  if (isNaN(ini.getTime()) || !c.numeroPagos) return 0;
  return Math.min(Math.floor((hoyMs - ini.getTime()) / (7 * 864e5)) + 1, c.numeroPagos);
}

function _estado(c, hoyMs) {
  if (c.tipo === 'ruta') return c.liquidadoManual ? 'liquidado' : 'ruta';
  if ((c.pagosRealizados || 0) >= (c.numeroPagos || 0)) return 'liquidado';
  if (_pagoIdx(c, hoyMs) > (c.pagosRealizados || 0)) return 'vencido';
  return 'activo';
}

/**
 * @param {string} hoy 'YYYY-MM-DD' en hora de México.
 * @returns {Promise<Array|null>} null si no se pudo leer.
 */
export async function conveniosDeHoyDe(gestor, hoy) {
  if (!PROYECTOS[gestor]) return null;
  try {
    const idToken = await _entrar(gestor);
    if (!idToken) return null;

    const clientes = await _leer(gestor, 'clientes', idToken);
    if (clientes === null) return null;

    // El día de la semana se saca al MEDIODÍA UTC del día en cuestión:
    // así ningún desfase de zona horaria puede moverlo al día vecino.
    const dow = new Date(hoy + 'T12:00:00Z').getUTCDay();
    // Y la medianoche de México (UTC−6 todo el año) para pagoIdx, que
    // cuenta semanas desde fechaInicio. Con la hora del servidor, un
    // cliente podría verse una semana más atrasado de lo que está.
    const hoyMs = new Date(hoy + 'T00:00:00-06:00').getTime();

    return Object.keys(clientes || {})
      .map(k => ({ key: k, ...clientes[k] }))
      .filter(c =>
        // ESTRICTO, por decisión de Angel: solo los que tienen el tipo
        // guardado como 'convenio'. Un cliente sin el campo NO entra,
        // aunque la app lo pinte como convenio (estadoCliente() solo
        // pregunta si es ruta, y la ficha hace `c.tipo || 'convenio'`).
        //
        // La consecuencia, para que no sorprenda: si algún día ves en
        // Hoy un cliente que el aviso no mencionó, lo primero que hay
        // que mirar es si tiene el tipo puesto. El diagnóstico del
        // aviso de prueba lo dice — cuenta cuántos salen "(sin tipo)".
        c && c.tipo === 'convenio' &&
        DIAS[c.diaPago] === dow &&
        _estado(c, hoyMs) !== 'liquidado' &&
        String(c.avisadoWa || '') !== hoy
      )
      .map(c => {
        const est = _estado(c, hoyMs);
        return {
          key: c.key,
          nombre: c.nombre || 'Cliente',
          numCliente: c.numCliente || '',
          telefono: c.telefono || '',
          zona: c.zona || '',
          domicilio: c.domicilio || '',
          cuota: c.cuotaSemanal || null,
          estado: est,
          atraso: est === 'vencido'
            ? Math.max(0, _pagoIdx(c, hoyMs) - (c.pagosRealizados || 0)) : 0,
        };
      })
      // Los vencidos primero: son donde tu atención cambia el resultado.
      // Dentro de cada grupo, el más atrasado arriba.
      .sort((a, b) => (b.atraso - a.atraso) || a.nombre.localeCompare(b.nombre));
  } catch (e) {
    console.warn(`[firebase] error leyendo convenios de ${gestor}:`, (e && e.message) || e);
    return null;
  }
}

/** Anota que estos clientes ya se avisaron hoy. Mismo criterio que
 *  marcarAvisados: solo después de un envío correcto. */
export async function marcarClientesAvisados(gestor, keys, hoy) {
  const p = PROYECTOS[gestor];
  if (!p || !keys || !keys.length) return false;
  try {
    const idToken = await _entrar(gestor);
    if (!idToken) return false;
    const cambios = {};
    for (const k of keys) cambios[`${k}/avisadoWa`] = hoy;
    const r = await _pedir(`${p.db}/clientes.json?auth=${encodeURIComponent(idToken)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cambios),
    });
    if (!r.ok) console.warn(`[firebase] no se pudo marcar clientes de ${gestor} (${r.status})`);
    return r.ok;
  } catch (e) {
    console.warn(`[firebase] error marcando clientes de ${gestor}:`, (e && e.message) || e);
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════════
// DIAGNÓSTICO
// ═══════════════════════════════════════════════════════════════════
// Cuando el aviso sale vacío hay cuatro motivos posibles y desde fuera
// se ven idénticos: no hay clientes, ninguno es de convenio, ninguno
// paga hoy, o el día está escrito de una forma que el mapa no reconoce
// —un acento distinto, una mayúscula, un espacio de más—.
//
// Averiguarlo a ciegas cuesta un despliegue por intento, y cada
// despliegue son 15 créditos. Esto lo responde de una vez.

export async function diagnosticoConvenios(gestor, hoy) {
  if (!PROYECTOS[gestor]) return null;
  try {
    const idToken = await _entrar(gestor);
    if (!idToken) return { error: 'no se pudo entrar a Firebase' };
    const clientes = await _leer(gestor, 'clientes', idToken);
    if (clientes === null) return { error: 'no se pudo leer /clientes' };

    const dow = new Date(hoy + 'T12:00:00Z').getUTCDay();
    const hoyMs = new Date(hoy + 'T00:00:00-06:00').getTime();
    const todos = Object.values(clientes || {});

    // Los días tal como están escritos de verdad, con su conteo. Si
    // aquí aparece "miercoles" sin acento o "Miércoles " con espacio,
    // ese es el fallo y se ve al instante.
    const dias = {};
    for (const c of todos) {
      const d = c && c.diaPago != null ? String(c.diaPago) : '(sin día)';
      dias[d] = (dias[d] || 0) + 1;
    }
    const tipos = {};
    for (const c of todos) {
      const t = c && c.tipo ? String(c.tipo) : '(sin tipo)';
      tipos[t] = (tipos[t] || 0) + 1;
    }

    const soloConvenio = todos.filter(c => c && c.tipo === 'convenio');
    const deHoy = soloConvenio.filter(c => DIAS[c.diaPago] === dow);
    const vivos = deHoy.filter(c => _estado(c, hoyMs) !== 'liquidado');

    return {
      diaBuscado: Object.keys(DIAS).find(k => DIAS[k] === dow),
      totalClientes: todos.length,
      tipos,
      diasDePago: dias,
      sonConvenio: soloConvenio.length,
      // Los que la app pintaría como convenio pero el filtro estricto
      // deja fuera. Si esto no es 0, ahí está la diferencia entre lo
      // que ves en Hoy y lo que llega por WhatsApp.
      sinTipoQueLaAppContaria: todos.filter(c => c && !c.tipo && DIAS[c.diaPago] === dow).length,
      paganHoy: deHoy.length,
      paganHoySinLiquidar: vivos.length,
      yaAvisadosHoy: vivos.filter(c => String(c.avisadoWa || '') === hoy).length,
    };
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}
