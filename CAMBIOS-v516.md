# v516 · Campañas con cierres propios y frases que rotan

Angel (14-nov): «Los mensajes actualmente sí me están gustando, solo siento que en las campañas, los cierres pueden
ser mejores o incluso se puede variar más los mensajes». En 8 mensajes de campaña generados en producción con
OpenAI (clientes inventados):
- los cierres eran 4 genéricos («Gracias.», «Quedo pendiente de su respuesta.»…), ninguno de la campaña;
- los 8 llevaban la misma frase de la activación y la misma de por qué sale en menos (el prompt las daba escritas);
- la razón casi siempre era «encontré una campaña para regularizar su cuenta»;
- en algunos la visita salía dos o tres veces.

## Qué cambia para el gestor

**Con campaña:**
- **La razón, la activación y por qué sale en menos rotan** entre frases aprobadas (4 razones, 4 activaciones y 4
  formas de decir por qué sale en menos), que JS escoge por cliente y por día y van en los DATOS para que el modelo
  las copie. Cada una pasa toda la revisión: siempre que siga disponible, el domicilio y «la activo» o «activarla»,
  sin desglose y sin palabras que la revisión toma por amenaza.
- **Cierres de la campaña**, en lugar de los genéricos:
  - ofrecerle aclarar cualquier duda de la campaña;
  - recordarle en una frase lo que gana («se ahorra $540 y queda al corriente con un solo pago»);
  - «En cuanto me confirme la hora, paso por el abono y su cuenta queda al corriente».
  
  Y «que tenga buena tarde», que sigue.
- **La visita va una sola vez:** la frase de la activación ya la lleva; el plan dice dónde va esa frase y la
  petición solo pregunta la hora.
- **«Qué cubre» va ya armado** en los datos (el modelo copiaba «si viene su pago sugerido» del prompt).
- **Por qué sale en menos es obligatorio con ahorro:** en una prueba real inventó «se le aplican ajustes
  especiales»; ahora la revisión lo pide y se corrige.

**Sin campaña:**
- **Solo párrafos, sin la lista ✅:** sin campaña no hay tres beneficios reales y la lista se llenaba de relleno
  inventado («Todo queda registrado y seguro en el sistema»).
- **«¿Cómo está, señorita Rosa?»** ya lo caza la revisión (v481). Con el nombre tras la coma se pasaba.
  «¿Cómo está la situación?» y «cómo se encuentra su cuenta» siguen permitidos.

**En todos los mensajes:**
- **«Sin embargo» ya no cuenta como amenaza** («embargo»). En la prueba en la vista previa, un mensaje de campaña con
  «Sin embargo, con la campaña…» salió marcado; «viene el embargo» se sigue marcando.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 112 comprobaciones; las nuevas:
  - las frases rotan entre clientes;
  - cada frase pasa toda la revisión (con la frase vieja «se le quitan los moratorios», sale en rojo: la marcaba la
    revisión de amenazas);
  - una razón inventada en vez de la de los moratorios se marca;
  - «¿Cómo está, señorita Rosa?» se marca y lo de Angel no;
  - «sin embargo» no es amenaza y «viene el embargo» sí.
- `herramientas/openai.mjs` (30) y los 39 validadores node del CI en verde.
- **Falta la prueba con OpenAI de verdad.** Aquí no hay llave de OpenAI; se prueba en la vista previa de Netlify (que
  tiene las variables de OpenAI) o en producción después del merge.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/ia-guardrail.js` | Las frases aprobadas de la campaña (`RAZONES_CAMPANA_MAESTRO`, `ACTIVA_VISITA_MAESTRO`, `ACTIVA_SIN_VISITA_MAESTRO`, `POR_QUE_MAESTRO`), fuera de «ya se lo dijiste igual»; por qué sale en menos obligatorio con ahorro; «¿Cómo está, …?» con nombre |
| `netlify/lib/prompt-maestro.mjs` | Las frases en los DATOS (rotan con `mezclarBits`), «Qué cubre» armado, los cierres C5–C7 de la campaña, la visita una sola vez (V y A6), la lista solo con campaña |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` | §11, el prompt maestro |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v516 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
