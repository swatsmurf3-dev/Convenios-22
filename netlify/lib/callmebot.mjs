// netlify/lib/callmebot.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// El único lugar del proyecto que habla con CallMeBot. Manda un aviso
// de WhatsApp a los gestores configurados, desde el servidor, sin que
// nadie tenga que abrir la app.
//
// Vive en netlify/lib/ y no dentro de una función porque lo usan DOS:
// aviso-prueba (a mano, para comprobar la cadena) y aviso-diario (el
// cron). Una sola copia del envío significa que arreglar un problema
// de entrega se arregla una vez.
//
// ─────────────────────────────────────────────────────────────────
// QUÉ VIAJA POR AQUÍ, Y CON QUÉ CRITERIO
// ─────────────────────────────────────────────────────────────────
// El aviso lleva nombre del cliente, número de cliente, teléfono y lo
// que prometió. El texto lo arma texto-aviso.mjs; ahí está escrito el
// porqué. En resumen: un aviso sin esos datos no sirve para trabajar,
// y los mismos datos ya viajan a Firebase, a Gemini y a Meta.
//
// Lo que sí conviene no perder de vista: CallMeBot es un proyecto de
// una sola persona, sin contrato ni acuerdo de tratamiento de datos, y
// el texto va como PARÁMETRO DE URL —los query strings quedan en logs
// de servidor por omisión—. Es un tercero distinto de Firebase o Gemini,
// que sí tienen contrato detrás.
//
// Si eso deja de ser aceptable, el arreglo no es recortar el aviso: es
// cambiar este archivo por Telegram (el texto va en el cuerpo de un
// POST, no en la URL) o por FCM. Nada más del sistema cambia.
//
// ─────────────────────────────────────────────────────────────────
// CONFIGURACIÓN — variables de entorno de Netlify
// ─────────────────────────────────────────────────────────────────
// Site settings → Environment variables. Un par por gestor:
//
//   CMB_ANGEL_PHONE    (el número tal como lo devolvió el bot)
//   CMB_ANGEL_KEY      (la apikey que mandó el bot por WhatsApp)
//   CMB_GARCIA_PHONE   …   CMB_GARCIA_KEY    …
//   CMB_ROMERO_PHONE   …   CMB_ROMERO_KEY    …
//   CMB_CAMACHO_PHONE  …   CMB_CAMACHO_KEY   …
//   CMB_JOSUE_PHONE    …   CMB_JOSUE_KEY     …
//   CMB_ANGELDOS_PHONE …   CMB_ANGELDOS_KEY  …
//
// EL TALÓN 06 ESTÁ EN LA LISTA Y SIN VARIABLES, A PROPÓSITO. Es la
// cartera de pruebas de Angel: mismo teléfono que el talón 01, así que
// configurarlo le mandaría DOS avisos cada mañana al mismo aparato y el
// segundo sería de una cartera de ensayo. Va en la lista porque el
// validador exige que los seis sitios digan lo mismo, y porque el día
// que sí haga falta el aviso de pruebas son dos variables en el panel
// de Netlify y ni una línea de código. Sin ellas se salta en silencio,
// que es exactamente lo que se quiere aquí.
//
// OJO CON EL TALÓN 05: la llave es JOSUE y el gestor se llama Guillermo
// Garza. No es un descuido. El id interno quedó atado al proyecto de
// Firebase `josue-garza`, que Google no deja renombrar, y renombrarlo
// aquí sin renombrar las variables del panel de Netlify NO da error:
// simplemente deja de llegarle el aviso. Es el fallo de Camacho otra vez.
// Si algún día se renombra, se renombra en los seis sitios Y en el panel,
// el mismo día.
//
// Los que no estén configurados se saltan sin error: puedes empezar
// solo con el tuyo y añadir a los demás después SIN tocar código ni
// volver a desplegar la función.
//
// EL TELÉFONO VA TAL CUAL LO DIO EL BOT, con el 1 después del 52 y sin
// espacios ni guiones. No "corregirlo" a formato normal: la apikey está
// atada a esa cadena exacta y con otra el envío falla.
//
// AQUÍ NO SE ESCRIBE NINGÚN NÚMERO DE EJEMPLO, y no es por estética. El
// escáner de secretos de Netlify compara el VALOR de cada variable de
// entorno contra todo el repo y FALLA LA COMPILACIÓN si lo encuentra —
// aunque sea dentro de un comentario. Pasó el 9-sep-2026 al montar el
// sitio nuevo: el número de ejemplo de estas dos líneas tumbó el deploy.
//
// Y hay una segunda mina esperando: los validadores de `herramientas/`
// usan el número de diez dígitos como dato de prueba en veinte sitios.
// Mientras la variable lleve el formato de trece (con el 521 delante) no
// casan y no pasa nada. Si algún día se guarda en diez, el deploy vuelve
// a fallar y el log señalará los validadores, no esta nota.
//
// LA APIKEY NUNCA VA EN www/ NI EN EL APK. Todo lo que vive en www/
// viaja dentro del APK, y un APK es un .zip que cualquiera abre — es
// el mismo problema que la key de Gemini todavía arrastra. Aquí se
// empieza bien desde el primer día.

/** Los gestores, en orden. Añadir uno es añadir un renglón aquí y sus
 *  dos variables de entorno.
 *
 *  ESTA LISTA SE QUEDÓ ATRÁS UNA VEZ. Camacho entró a la app en la v335
 *  —a los tres archivos que vigila gestores-de-acuerdo.mjs— y NO entró
 *  aquí. No falló nada: simplemente nunca le llegó un aviso, que es
 *  justo lo que no se nota. Desde la v336 el validador también compara
 *  esta lista contra GESTORES de index.html. */
const GESTORES = ['ANGEL', 'GARCIA', 'ROMERO', 'CAMACHO', 'JOSUE', 'ANGELDOS'];

/** CallMeBot es un proyecto casero: puede tardar o no responder. Sin
 *  tope, la función se quedaría colgada hasta que Netlify la corte, y
 *  un gestor lento bloquearía a los demás. */
const TIMEOUT_MS = 12000;

/**
 * Lee del entorno los destinos configurados.
 * @returns {{nombre:string, phone:string, apikey:string}[]}
 */
export function destinosConfigurados(env = process.env) {
  const salida = [];
  for (const g of GESTORES) {
    const phone = String(env[`CMB_${g}_PHONE`] || '').replace(/[^\d]/g, '');
    const apikey = String(env[`CMB_${g}_KEY`] || '').trim();
    if (phone && apikey) salida.push({ nombre: g, phone, apikey });
  }
  return salida;
}

/**
 * Manda UN aviso a UN destino.
 *
 * No lanza excepción nunca: devuelve el resultado. Si un gestor falla,
 * los demás tienen que recibir su aviso igual — un fallo de red no
 * puede dejar a todo el equipo sin avisar.
 */
export async function enviarUno(destino, texto) {
  const url = 'https://api.callmebot.com/whatsapp.php'
    + `?phone=${encodeURIComponent(destino.phone)}`
    + `&text=${encodeURIComponent(texto)}`
    + `&apikey=${encodeURIComponent(destino.apikey)}`;

  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'GET', signal: control.signal });
    // CallMeBot contesta HTML, no JSON. No se parsea: solo interesa si
    // aceptó, y un trozo del cuerpo para que el log sirva de algo
    // cuando falle.
    const cuerpo = (await res.text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return { gestor: destino.nombre, ok: res.ok, status: res.status, detalle: cuerpo.slice(0, 160) };
  } catch (e) {
    const abortado = e && e.name === 'AbortError';
    return {
      gestor: destino.nombre,
      ok: false,
      status: 0,
      detalle: abortado ? `sin respuesta en ${TIMEOUT_MS / 1000}s` : String((e && e.message) || e),
    };
  }
}

/**
 * Manda el MISMO aviso a todos los destinos configurados.
 *
 * En serie y no en paralelo, a propósito: son tres llamadas al día a un
 * servicio gratuito de una sola persona. Llegar de tres en tres no gana
 * nada medible y es justo la forma de que te tomen por abuso.
 */
export async function avisarATodos(texto) {
  const destinos = destinosConfigurados();
  if (!destinos.length) {
    return { enviados: 0, total: 0, resultados: [], aviso: 'No hay ningún CMB_*_PHONE/CMB_*_KEY configurado en Netlify.' };
  }
  const resultados = [];
  for (const d of destinos) {
    resultados.push(await enviarUno(d, texto));
  }
  return {
    enviados: resultados.filter(r => r.ok).length,
    total: resultados.length,
    resultados,
  };
}

/**
 * La fecha de HOY en México, en texto, calculada explícitamente en
 * America/Mexico_City.
 *
 * El cron de Netlify corre en UTC. Un `new Date()` a las 13:30 UTC ya
 * es el día correcto, pero a las 02:00 UTC (20:00 del día anterior en
 * México) NO lo es — y ese hoyo de zona horaria es exactamente el que
 * compromisos.js prohíbe en su cabecera para el campo `fecha`. Aquí se
 * aplica la misma disciplina en vez de confiar en la hora del cron.
 */
export function hoyMexico(ahora = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric', month: '2-digit', day: '2-digit',
  });
  return f.format(ahora); // 'YYYY-MM-DD'
}
