# v516 · Campañas con cierres propios y frases que rotan

Angel (14-nov): «Los mensajes actualmente sí me están gustando, solo siento que en las campañas, los cierres pueden
ser mejores o incluso se puede variar más los mensajes». En 8 mensajes de campaña generados en producción con
OpenAI (clientes inventados):
- los cierres eran 4 genéricos («Gracias.», «Quedo pendiente de su respuesta.»…), ninguno de la campaña;
- los 8 llevaban la misma frase de la activación y la misma de por qué sale en menos (el prompt las daba escritas);
- la razón casi siempre era «encontré una campaña para regularizar su cuenta»;
- en algunos la visita salía dos o tres veces.

## Qué cambia para el gestor

Angel, al ver la primera prueba: «Cabe mencionar que lo que no quiero son ejemplos, sino un prompt completo». La
primera versión de la v516 rotaba cuatro frases escritas por parte: variaba, pero seguían siendo ejemplos para
copiar. Esta versión no le da al modelo ninguna oración de la campaña:

**Con campaña:**
- **La razón, la activación y por qué sale en menos van como hechos**, que el modelo dice con sus palabras:
  - activación: la haces tú, desde el equipo con el que cobras, al recibir su pago (con visita, en su domicilio);
  - condición: solo mientras la campaña siga disponible, dicha como condición;
  - por qué sale en menos: pago único, sin moratorios y con la mayor parte de los intereses perdonados, sin cifras.
  
  La revisión comprueba esos hechos, no las palabras: siempre que siga disponible, el domicilio, la activación y,
  con ahorro, los moratorios. En una prueba real inventó «se le aplican ajustes especiales»: ahora se corrige.
- **Cierres de la campaña**, como intención y no como frase: aclarar dudas de la campaña, recordarle lo que gana
  (el ahorro con su cifra y quedar al corriente) o la visita en cuanto confirme la hora. Además, «que tenga buena
  tarde», que sigue.
- **La visita va una sola vez:** va dentro de cómo se activa; el plan dice dónde, y la petición solo pregunta la hora.
- **«Qué cubre» va como dato** (el modelo copiaba «si viene su pago sugerido» del prompt).

**Sin campaña:**
- **Solo párrafos, sin la lista ✅:** sin campaña no hay tres beneficios reales y la lista se llenaba de relleno
  inventado («Todo queda registrado y seguro en el sistema»).
- **«¿Cómo está, señorita Rosa?»** ya lo caza la revisión (v481). Con el nombre tras la coma se pasaba.
  «¿Cómo está la situación?» y «cómo se encuentra su cuenta» siguen permitidos.

**En todos los mensajes:**
- **«Sin embargo» ya no cuenta como amenaza** («embargo»). En la prueba en la vista previa, un mensaje de campaña con
  «Sin embargo, con la campaña…» salió marcado; «viene el embargo» se sigue marcando.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 113 comprobaciones; las nuevas:
  - con campaña, ninguna oración escrita para copiar, ni en el sistema ni en los datos;
  - la activación y por qué sale en menos dichas con distintas palabras pasan toda la revisión, y «se le quitan los
    moratorios» lo marca la de amenazas;
  - una razón inventada en vez de la de los moratorios se marca;
  - «¿Cómo está, señorita Rosa?» se marca y lo de Angel no;
  - «sin embargo» no es amenaza y «viene el embargo» sí.
- `herramientas/openai.mjs` (30) y los 39 validadores node del CI en verde.
- **Con OpenAI de verdad**, en la vista previa de Netlify: ver abajo.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `www/ia-guardrail.js` | Por qué sale en menos obligatorio con ahorro; «¿Cómo está, …?» con nombre; «sin embargo» no es amenaza |
| `netlify/lib/prompt-maestro.mjs` | La activación, por qué sale en menos y la razón como hechos (sin oraciones para copiar), «Qué cubre» como dato, los cierres C5–C7 de la campaña, la visita una sola vez (V y A6), la lista solo con campaña |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` | §11, el prompt maestro |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v516 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
