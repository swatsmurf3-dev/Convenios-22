// netlify/lib/repartir.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// El reparto de avisos. Lo llaman DOS disparadores distintos y hacen lo
// mismo:
//
//   · aviso-pendientes  — el reloj. Cada cuarto de hora, para lo que
//                         nadie está despierto para avisar: un
//                         compromiso creado el lunes para el miércoles,
//                         o uno guardado sin señal.
//   · aviso-ahora       — el timbre. La app al guardar algo de hoy,
//                         para que llegue en segundos.
//
// Vive aquí y no duplicado en cada función porque la regla de a quién
// avisar y con qué condición ya está escrita dos veces —en el teléfono
// y en el servidor—. Una tercera copia sería la que se quedara vieja.
//
// ─────────────────────────────────────────────────────────────────
// LOS DOS DISPARADORES NO SE ESTORBAN
// ─────────────────────────────────────────────────────────────────
// El que llegue primero manda el aviso y marca los compromisos con
// avisadoWa. El otro se encuentra con que ya no hay nada que hacer y se
// calla. Es la misma memoria que evita el mensaje repetido, aplicada a
// dos disparadores en vez de a uno.
//
// Queda una carrera teórica: si el reloj y el timbre entran en el mismo
// segundo, los dos podrían leer "sin avisar" antes de que el otro
// marque, y llegarían dos mensajes iguales. No se blinda porque el
// remedio —un bloqueo distribuido— cuesta más que el daño, que es un
// WhatsApp repetido en una ventana de milisegundos que además solo
// existe cuatro veces al día.

import { destinosConfigurados, enviarUno, hoyMexico } from './callmebot.mjs';
import {
  pendientesDeHoyDe, marcarAvisados,
  conveniosDeHoyDe, marcarClientesAvisados,
} from './firebase-lectura.mjs';
import { componer } from './texto-aviso.mjs';

/**
 * Manda a cada gestor configurado lo que le falte por avisar hoy.
 *
 * @param {string} origen  'reloj' | 'timbre', solo para el log.
 * @returns {Promise<{hoy:string, resultados:Array}>}
 */
export async function repartirAvisos(origen) {
  const hoy = hoyMexico();
  const destinos = destinosConfigurados();
  const resultados = [];

  // Uno por uno y NO el mismo texto para todos: cada gestor tiene su
  // propio proyecto de Firebase y su propia cartera. Mandarle a García
  // los pendientes de Angel sería filtrarle clientes ajenos.
  for (const d of destinos) {
    const delDia = await pendientesDeHoyDe(d.nombre, hoy);

    if (delDia === null) {
      // No se pudo leer. No se manda nada y NO se marca: el siguiente
      // pase reintenta. Avisar "no pude leer" cada cuarto de hora
      // convertiría un fallo pasajero en una tanda de mensajes.
      resultados.push({ gestor: d.nombre, ok: false, detalle: 'no se pudo leer Firebase' });
      continue;
    }

    const nuevos = delDia.filter(c => String(c.avisadoWa || '') !== hoy);

    // Los convenios que pagan hoy y todavía no se han avisado. Van en
    // el MISMO mensaje que los compromisos, no en uno aparte: dos
    // WhatsApps seguidos con la mitad de la información cada uno se
    // leen peor que uno con las dos secciones.
    const convenios = await conveniosDeHoyDe(d.nombre, hoy);

    if (!nuevos.length && (!convenios || !convenios.length)) {
      resultados.push({ gestor: d.nombre, ok: true, sinNovedad: true, delDia: delDia.length });
      continue;
    }

    // El mensaje lo arma componer(), el mismo que usa el aviso de
    // prueba. Devuelve QUÉ convenios entraron: los que no caben no se
    // marcan, así vuelven a salir en el siguiente pase en vez de
    // desaparecer sin que nadie los haya visto.
    const msg = componer({ pendientes: nuevos, convenios, hoy, gestor: d.nombre });
    const bloque = { incluidos: msg.conveniosIncluidos };

    const r = await enviarUno(d, msg.texto);

    // Se marca SOLO si el envío salió bien. Si falló, quedan sin marcar
    // y el siguiente pase reintenta: es preferible arriesgar un aviso
    // repetido a perder uno.
    let marcados = false;
    if (r.ok) {
      if (nuevos.length) marcados = await marcarAvisados(d.nombre, nuevos.map(c => c.key), hoy);
      if (bloque.incluidos.length) {
        await marcarClientesAvisados(d.nombre, bloque.incluidos.map(c => c.key), hoy);
      }
    }

    resultados.push({
      ...r,
      avisados: nuevos.length,
      delDia: delDia.length,
      convenios: convenios === null ? 'no se pudo leer' : convenios.length,
      conveniosEnviados: bloque.incluidos.length,
      marcados,
    });
  }

  // El log es lo único que queda de una función programada: nadie ve su
  // respuesta. El día que un aviso no llegue, esto dice por qué — y el
  // origen distingue si lo disparó el reloj o la app.
  console.log('[avisos]', JSON.stringify({
    origen, hoyMexico: hoy, utc: new Date().toISOString(), resultados,
  }));

  return { hoy, resultados };
}
