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
// NO ES EL ÚNICO DISPARADOR. La app llama a aviso-ahora al guardar un
// compromiso de hoy, y eso hace que llegue en segundos. Este reloj
// existe para lo que el timbre no alcanza: un compromiso creado el
// lunes para el miércoles, uno guardado sin señal, o el teléfono de
// otro gestor. Los dos comparten repartirAvisos() y no se estorban:
// avisadoWa hace que el segundo en llegar no repita nada.
//
// Cada hora en punto se pregunta: ¿hay algún compromiso CON FECHA DE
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
// HAY UNA VENTANA CIEGA de hasta una hora al final del día: lo que
// crees entre el último pase (23:00) y la medianoche ya no se manda,
// porque a las 00:00 deja de ser "de hoy". En la práctica no estorba —
// un compromiso creado a las 23:50 para ese mismo día ya no da tiempo
// a nada— pero conviene saberlo en vez de descubrirlo.
//
// ─────────────────────────────────────────────────────────────────
// EL SILENCIO ES UN RESULTADO VÁLIDO
// ─────────────────────────────────────────────────────────────────
// La mayoría de los 24 pases del día no manda nada. Es lo correcto: un
// aviso que llega cuando no hay novedad enseña a ignorar los avisos, y
// el día que sí importe ya no se lee. Solo se escribe cuando hay algo
// nuevo que decir.
//
// ─────────────────────────────────────────────────────────────────
// EL HORARIO SE CAMBIA EN netlify.toml
// ─────────────────────────────────────────────────────────────────
//   schedule = "0 * * * *"       cada hora en punto, todo el día
//
// Estuvo en */15 y se bajó a una hora al quedarse sin créditos el sitio
// anterior: 96 pases diarios, cada uno con su login a Firebase, es
// mucho gasto para algo que el timbre ya cubre cuando la app está en la
// mano. Al reloj solo le toca lo que el timbre no alcanza —cruzar la
// medianoche y lo guardado sin señal— y para eso una hora sobra.
//
// Corre en UTC, pero aquí da igual: al ser cada hora no hay una
// hora concreta que acertar. Lo que sí es de México es el CÁLCULO del
// día, que usa hoyMexico() — sin eso, entre las 18:00 y la medianoche
// el servidor ya estaría en el día siguiente y mandaría el plan de
// mañana por la tarde.
//
// Si el aviso de la madrugada molesta, se acota la ventana:
//   "*/30 6-23 * * *"  →  solo de 00:00 a 17:00 en México. Ojo con la
// conversión: esas horas son UTC.

import { repartirAvisos } from '../lib/repartir.mjs';

export const handler = async () => {
  // Todo el trabajo está en repartirAvisos, compartido con aviso-ahora
  // (el timbre que toca la app al guardar). Dos copias de la regla de a
  // quién avisar se desincronizarían el día que cambie.
  await repartirAvisos('reloj');

  // 200 siempre. Un fallo de CallMeBot o de Firebase no es un fallo de
  // esta función, y devolver error haría que Netlify la marque como
  // caída sin que haya nada que arreglar de este lado. El detalle real
  // queda en el log que escribe repartirAvisos.
  return { statusCode: 200 };
};
