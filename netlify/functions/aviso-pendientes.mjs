// netlify/functions/aviso-pendientes.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// El aviso automático por WhatsApp. Corre solo, en el servidor, sin que
// nadie abra la app, y manda ÚNICAMENTE lo que todavía no se avisó hoy.
//
// Sustituye a la versión anterior (aviso-diario), que mandaba el mismo
// resumen completo una vez al día a las 7:30. Aquella tenía dos huecos:
// un compromiso creado a media tarde no llegaba hasta el día siguiente,
// y no llevaba ninguna memoria de lo ya mandado.
//
// ─────────────────────────────────────────────────────────────────
// CÓMO SE COMPORTA
// ─────────────────────────────────────────────────────────────────
// Cada cuarto de hora se pregunta: ¿hay algún compromiso CON FECHA DE
// HOY que aún no se haya avisado? Si lo hay, manda UN mensaje con todos
// ellos y los marca. Si no, no manda nada y se calla.
//
// De ahí salen los tres comportamientos que se buscaban:
//
//   · Pasada la medianoche, el primer pase del día manda el plan
//     completo de la jornada.
//   · Un compromiso creado a las 3 de la tarde llega en el siguiente
//     pase, sin esperar a mañana.
//   · Nada llega dos veces el mismo día, porque avisadoWa lo impide.
//
// SOLO LOS DEL DÍA. Un compromiso atrasado NO se reenvía al día
// siguiente: para eso está la campanita, que sí los muestra en rojo.
// Si el aviso repitiera lo de días pasados, a la tercera mañana
// dejarías de leerlo entero — los del día incluidos.
//
// HAY UNA VENTANA CIEGA de un cuarto de hora al final del día: lo que
// crees entre el último pase (23:45) y la medianoche ya no se manda,
// porque a las 00:00 deja de ser "de hoy". En la práctica no estorba —
// un compromiso creado a las 23:50 para ese mismo día ya no da tiempo
// a nada— pero conviene saberlo en vez de descubrirlo.
//
// ─────────────────────────────────────────────────────────────────
// EL SILENCIO ES UN RESULTADO VÁLIDO
// ─────────────────────────────────────────────────────────────────
// La mayoría de los 96 pases del día no manda nada. Es lo correcto: un
// aviso que llega cuando no hay novedad enseña a ignorar los avisos, y
// el día que sí importe ya no se lee. Solo se escribe cuando hay algo
// nuevo que decir.
//
// ─────────────────────────────────────────────────────────────────
// EL HORARIO SE CAMBIA EN netlify.toml
// ─────────────────────────────────────────────────────────────────
//   schedule = "*/15 * * * *"     cada cuarto de hora, todo el día
//
// Corre en UTC, pero aquí da igual: al ser cada cuarto de hora no hay una
// hora concreta que acertar. Lo que sí es de México es el CÁLCULO del
// día, que usa hoyMexico() — sin eso, entre las 18:00 y la medianoche
// el servidor ya estaría en el día siguiente y mandaría el plan de
// mañana por la tarde.
//
// Si el aviso de la madrugada molesta, se acota la ventana:
//   "*/30 6-23 * * *"  →  solo de 00:00 a 17:00 en México. Ojo con la
// conversión: esas horas son UTC.

import { destinosConfigurados, enviarUno, hoyMexico } from '../lib/callmebot.mjs';
import { pendientesDeHoyDe, marcarAvisados } from '../lib/firebase-lectura.mjs';
import { armarTexto } from '../lib/texto-aviso.mjs';

export const handler = async () => {
  const hoy = hoyMexico();
  const destinos = destinosConfigurados();
  const resultados = [];

  // Uno por uno y NO el mismo texto para todos: cada gestor tiene su
  // propio proyecto de Firebase y su propia cartera. Mandarle a García
  // los pendientes de Angel sería filtrarle clientes ajenos.
  for (const d of destinos) {
    const todos = await pendientesDeHoyDe(d.nombre, hoy);

    if (todos === null) {
      // No se pudo leer. No se manda nada y NO se marca: el siguiente
      // pase lo reintenta. Avisar "no pude leer" cada media hora sería
      // convertir un fallo pasajero en una tanda de mensajes.
      resultados.push({ gestor: d.nombre, ok: false, detalle: 'no se pudo leer Firebase' });
      continue;
    }

    const nuevos = todos.filter(c => String(c.avisadoWa || '') !== hoy);
    if (!nuevos.length) {
      resultados.push({ gestor: d.nombre, ok: true, sinNovedad: true, total: todos.length });
      continue;
    }

    const r = await enviarUno(d, armarTexto(nuevos, hoy));

    // Se marca SOLO si el envío salió bien. Si falló, quedan sin marcar
    // y el siguiente pase lo reintenta: es preferible arriesgar un
    // aviso repetido a perder uno.
    let marcados = false;
    if (r.ok) marcados = await marcarAvisados(d.nombre, nuevos.map(c => c.key), hoy);

    resultados.push({ ...r, avisados: nuevos.length, deTotal: todos.length, marcados });
  }

  // El log es lo único que queda de una función programada: nadie ve su
  // respuesta. El día que un aviso no llegue, esto dice por qué.
  console.log('[aviso-pendientes]', JSON.stringify({
    hoyMexico: hoy,
    utc: new Date().toISOString(),
    resultados,
  }));

  // 200 siempre. Un fallo de CallMeBot o de Firebase no es un fallo de
  // esta función, y devolver error haría que Netlify la marque como
  // caída sin que haya nada que arreglar de este lado.
  return { statusCode: 200 };
};
