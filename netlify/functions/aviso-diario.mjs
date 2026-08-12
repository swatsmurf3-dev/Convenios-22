// netlify/functions/aviso-diario.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// El aviso de la mañana por WhatsApp. Corre solo, en el servidor, sin
// que nadie abra la app.
//
// Eso último es lo que lo distingue de las notificaciones que ya tiene
// Convenios: las locales (id 9001 y 9002) solo se programan MIENTRAS
// la app corre. Si no la abres en la mañana, no se reprograman con
// datos frescos; y si Android mata el proceso por optimización de
// batería, tampoco. Este aviso no depende de nada de eso.
//
// No sustituye al WorkManager del paso 5: son dos tubos distintos.
// WorkManager avisa aunque no haya señal ni servidor. Esto avisa
// aunque el teléfono lleve dos días sin abrir la app. El día que uno
// falle, el otro sigue.
//
// ─────────────────────────────────────────────────────────────────
// ESTE ES EL PASO 1 DE DOS — TEXTO FIJO, TODAVÍA NO LEE FIREBASE
// ─────────────────────────────────────────────────────────────────
// A propósito. Lo que se está probando aquí son las dos cosas que
// fallan de verdad y que ninguna prueba de escritorio revela:
//
//   1. Que el cron dispare a la hora correcta. Corre en UTC, y México
//      centro es UTC−6 todo el año desde que se eliminó el horario de
//      verano. Poner "7:30" tal cual haría que el aviso llegara a la
//      1:30 de la tarde. Es el error clásico y hay que verlo cumplirse
//      una vez, no razonarlo.
//   2. Que la entrega funcione DESDE EL SERVIDOR y no solo desde un
//      navegador. Son rutas de red distintas.
//
// Cuando eso esté confirmado, lo único que cambia es el texto: se lee
// /compromisos de Firebase, se cuentan los pendientes del día y el
// aviso dice el número. La lectura de Firebase necesita credencial de
// servidor propia — un secreto más que administrar, con la misma
// disciplina que la key de Gemini — y por eso no entra en el mismo
// paso que la entrega.
//
// ─────────────────────────────────────────────────────────────────
// EL HORARIO SE CAMBIA EN netlify.toml, NO AQUÍ
// ─────────────────────────────────────────────────────────────────
//   [functions."aviso-diario"]
//     schedule = "30 13 * * *"      → 13:30 UTC = 7:30 en México
//
// Tabla rápida (México centro, UTC−6):
//   6:00 → "0 12 * * *"      7:30 → "30 13 * * *"
//   7:00 → "0 13 * * *"      8:00 → "0 14 * * *"
//
// Aviso: Netlify NO permite poner el cron en una variable de entorno.
// Cambiarlo es cambiar netlify.toml y desplegar.
//
// ─────────────────────────────────────────────────────────────────
// CÓMO COMPROBAR QUE QUEDÓ BIEN, SIN ESPERAR A MAÑANA
// ─────────────────────────────────────────────────────────────────
// En el panel de Netlify → Functions → aviso-diario: ahí aparece la
// próxima ejecución programada. Si dice una hora que no es la que
// esperas, el cron está mal y te enteras hoy, no mañana.
//
// Para probar la ENTREGA ahora mismo, usa aviso-prueba: las funciones
// programadas no se pueden invocar por URL.

import { avisarATodos, hoyMexico } from '../lib/callmebot.mjs';

export const handler = async () => {
  const texto = `Convenios · buen día (${hoyMexico()}). `
    + 'Abre la app para ver tus pendientes de hoy.';

  const r = await avisarATodos(texto);

  // El log es lo único que queda de una función programada: nadie ve
  // su respuesta. Se escribe completo a propósito, porque el día que
  // el aviso no llegue, esto es lo que va a decir por qué.
  console.log('[aviso-diario]', JSON.stringify({
    hoyMexico: hoyMexico(),
    utc: new Date().toISOString(),
    enviados: r.enviados,
    total: r.total,
    resultados: r.resultados,
    aviso: r.aviso,
  }));

  // 200 siempre, incluso si un envío falló. Un fallo de CallMeBot no
  // es un fallo de esta función, y devolver error haría que Netlify lo
  // marque como caído sin que haya nada que arreglar de este lado. El
  // detalle real está en el log de arriba.
  return { statusCode: 200 };
};
