# v530 · Detallado con profundidad: la estrategia planea razón, objeción y párrafos

Angel (15-nov): «Primero sigue con la profundidad del detallado».

## Qué lo hacía corto (lo que se encontró)

Con los Detallado de la v529 (60 días sin contestar, sin trabajo, primer contacto) se miró qué planeaba el modelo y
qué escribía:

1. **El mensaje solo desarrolla lo que planea la línea ESTRATEGIA.** Con esfuerzo «none» es lo único que piensa antes
   de escribir, y esa línea no tenía dónde poner la razón ni la objeción. En el de 60 días el enfoque decía «retomar
   con cercanía, pedir el pago hoy»: como no había razón planeada, en el mensaje no había nada que desarrollar
   («para avanzar», «para resolver su cuenta»).
2. **La objeción salía siempre igual:** «si no puede el completo, dígame qué sí puede…», aunque nada indicara que no lo
   tenía.
3. **En la primera corrección apareció otro molde.** Al darle como razón general «moratorios e historial», la usó en
   7 de 8 mensajes, aun con la memoria que le decía «escoge otra» y con la buena pagadora que va en 25 de 30. CLAUDE.md
   §11 ya lo decía: «los moratorios no son el motor fijo».
4. **La memoria perdía justo la razón.** Se guarda recortada a 200 caracteres, la primera parte («cliente: …») es la más
   larga y la razón se quedaba fuera, así que el siguiente cliente no podía ver qué razón ya se había usado.

## Qué cambió

- **La ESTRATEGIA es cliente | objeción | razón | respuesta.** Con Detallado agrega «párrafos:»: qué hace cada párrafo y
  con qué. El modelo lo decide y el código lo quita antes de enviar, aunque venga en líneas aparte.
- **La razón se busca primero en su caso:** si paga bien, que siga como ha estado; si ya lleva buena parte del
  convenio, lo que ya avanzó; si su día de pago es otro, qué gana con hoy; si dijo un día, qué gana adelantándolo o cómo
  lo dejan seguro.
- **El riesgo (moratorios e historial) es un dato de JS en el CONTEXTO**, que solo entra con 30 días o más de atraso o
  con Presión Alta. Ya no es una regla general del prompt.
- **El pago en partes se explora solo con señal:** lo que dijo, la nota o cómo ha pagado. Sin señal no se supone.
- **La memoria guarda la estrategia sin «cliente:» ni «párrafos:».** Así el siguiente cliente ve la objeción y la razón
  que ya se usaron.
- **Notas de calidad nuevas** (solo diagnóstico, no piden otra vuelta): la ESTRATEGIA sin razón o sin objeción; un
  Detallado sin párrafos; moratorios o historial sin que vinieran en el CONTEXTO.
- **Blindaje:** una memoria de variedad sin `a` ni `c` hacía que el servidor contestara 400 al armar cualquier mensaje.
  En producción la memoria siempre las trae, pero ya no truena (lo encontré al probar en cadena).

## Cómo se comprobó (OpenAI real, en Firebase, con la función de prueba aparte)

Se usaron 8 perfiles, en cadena con la memoria como en producción:
- 6 en Detallado: sin contestar hace 26 días con 60 de atraso; sin trabajo; primer contacto; «el viernes le doy»;
  buena pagadora con 25 de 30; 95 días con Alta.
- Como control, «el viernes» en Normal y «no sé si ya pagó» en Corto.

| | v529 | v530 |
|---|---|---|
| Detallado | 3 párrafos, 82 a 102 palabras: saludo, la petición con la visita y el «si no puede el completo»; la razón, vacía | 3 o 4 párrafos, 78 a 135 palabras, cada uno con su papel: dónde están, la razón de su caso, la objeción, la propuesta. La ganancia es de contenido más que de largo |
| La razón | «para avanzar» | De su caso: «ya lleva 12 de 30 pagos; que ese avance no se quede detenido», «ha venido pagando bien», «antes del martes». Con mucho atraso, el riesgo |
| «Si no tiene el completo…» | En casi todos | Solo donde hay señal (sin trabajo, «el viernes») |
| «El viernes le doy» (Normal) | Pedía hoy sin amarrar el viernes | «Confírmeme si mantiene el viernes y a qué hora…» |
| Tiempo | 1.8 a 3.8 s | 2.9 a 4.4 s, sin segunda vuelta |

Lo que sigue igual:
- Las revisiones viejas de «le parece» y «acomodar» siguen marcando «Calidad:» sobre frases normales. Es ruido del
  diagnóstico, no pide vuelta.
- Detallado no llega a una negociación larga. Para más profundidad, el siguiente paso sería «low» solo en Detallado,
  pero con este prompt tardaría más que el reloj de 8,5 s.

Pruebas automáticas: `herramientas/prompt-maestro.mjs` con 157 comprobaciones, entre ellas negativas de la memoria
parcial, los párrafos en líneas aparte, el riesgo con poco atraso y la ESTRATEGIA sin razón u objeción. Además
`openai.mjs` (30) y los 40 validadores node.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | ESTRATEGIA con objeción, razón y, con Detallado, párrafos; razón de su caso primero; `enJuegoMaestro` y `DIAS_EN_JUEGO` (el riesgo en el CONTEXTO); el pago en partes con señal; `estrategiaParaMemoria`; `PARRAFOS_RX` en `limpiarMaestro`; `gestor.maestro.enJuego` |
| `www/ia-guardrail.js` | Calidad: sin razón, sin objeción, Detallado sin párrafos, riesgo sin que viniera en el CONTEXTO |
| `www/ia-entrada.js` | `variedadDesdeIA` con `a` y `c` vacíos si faltan (antes, 400) |
| `firebase/funciones/index.js` | `prueba-none`, puesta para medir y quitada |
| `herramientas/prompt-maestro.mjs` | Sus pruebas |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | §11 (v530) y el mapa |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v530 |

No necesita APK nuevo: el prompt y la revisión corren en el servidor y llegan con el merge (Firebase se despliega
solo). El cambio de `ia-entrada.js` también corre en el servidor; en el teléfono llega con el próximo APK y no hace
falta antes.
