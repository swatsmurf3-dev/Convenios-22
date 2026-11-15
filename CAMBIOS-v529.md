# v529 · El negociador: lo que de verdad limitaba los mensajes, corregido de raíz

Angel (15-nov): «Los cambios anteriores no mejoraron la negociación… No quiero otro parche sobre el prompt ni más
reglas de redacción. Quiero que investigues por qué el sistema está produciendo estos resultados».

## Qué se encontró en el código (antes de cambiar nada)

Se sacó el prompt real que llega a GPT-6 (un caso como el de Andrea: 60 días, 26 días sin contestar, Detallado,
Media) y se siguió el camino completo: armado, revisión, segunda vuelta y entrega.

1. **El prompt obligaba una plantilla aunque decía que la forma era libre.**
   - «LO QUE SIEMPRE LLEVA» pedía «la única pregunta, con el monto y el cuándo en la misma frase» y «la visita dentro
     de esa misma pregunta».
   - Por eso todos terminaban en «¿A qué hora puedo pasar hoy por el abono de $X?». Esa pregunta además daba la visita
     por acordada.
2. **Instrucciones que se anulaban entre sí.**
   - «Explora sus posibilidades», pero una sola pregunta.
   - «Detallado», pero «frases cortas» y «no agregues temas».
   - Media decía «directo al grano, sin explicar de más», lo que daba brevedad y no firmeza.
   - Se le quitaban las razones reales (moratorios, historial; lícitas según CLAUDE.md §11), se le prohibía decir el
     atraso y no se le decía qué hacer con él. Le quedaba «para dejarlo resuelto».
   - 10,900 caracteres de reglas contra 2,000 de datos.
3. **La revisión trataba la forma como error grave.**
   - Al prompt maestro le aplicaban más de 20 revisiones de los generadores viejos, sobre todo de palabras («fórmulas»,
     «frases ajenas», «muletillas»).
   - Exigía la pregunta con monto y cuándo, una sola «?», la hora y el cierre en su párrafo.
   - Todo eso pedía otra vuelta, a veces por falsos positivos: «le queda que pase» se marcaba como «le queda bien».
4. **La segunda vuelta remendaba.**
   - Pedía «cambia SOLO lo marcado, los mismos emojis y los mismos saltos de línea»: cambiaba una palabra y el error
     seguía, o salía otro.
   - Con 8,5 s casi nunca cabía. Lo que quedaba se entregaba con aviso (la regla de la v464).
5. **Los chips no decían lo que deben.**
   - Media se volvía brevedad.
   - Detallado ya no tenía contenido.
   - La visita se daba por acordada.

## Qué cambió

- **Un prompt aparte para el cobro sin campaña** (`SISTEMA_NEGOCIADOR`, de 6,500 caracteres). Interruptor
  `NEGOCIADOR`; la v528 sigue viva debajo. Trae cuatro cosas:
  - **Los hechos que protege el código:**
    - las cifras;
    - qué pide y para cuándo;
    - quién paga y quién recibe;
    - la visita se ofrece y no está acordada;
    - no hay nada extra que ofrecer;
    - el pago en partes no está autorizado: puede preguntarle qué sí puede hacer y cuándo completaría, para
      revisarlo, y con el chip «Abono parcial» o la nota sí está autorizado;
    - las consecuencias reales se pueden usar si son la razón de peso, sin amenaza;
    - lo legal.
  - **Pensar antes de escribir:** la ESTRATEGIA en cuatro partes (cliente | obstáculo | enfoque | respuesta), y el
    mensaje la desarrolla.
  - **Cómo negocia:**
    - desde lo que el cliente dijo o le pasa (amarra lo que ofreció o busca adelantar algo);
    - con una razón real;
    - con una propuesta concreta;
    - pidiendo una respuesta fácil de dar, con una o más preguntas;
    - anticipando la objeción probable;
    - con voz cercana de WhatsApp.
  - **Qué significa cada chip:**
    - Media es directo y seguro, con calidez.
    - Detallado es la negociación desarrollada en varios párrafos.
    - El «cuándo» es una posibilidad real de pago.
    - La visita se ofrece.
- **La revisión, en dos niveles** (`ia-guardrail.js`):
  - **Obligatorias.** Piden la corrección; si no se arregla y es de fondo, sale el banco:
    - que esté el monto;
    - otra cifra pedida;
    - quién paga y quién recibe;
    - la visita cuando la nota dice que no;
    - «hoy» cuando es para mañana;
    - el comprobante;
    - quién eres;
    - el usted;
    - razones, acuerdos o visitas inventadas («como quedamos», «paso hoy a las 5»);
    - el pago en partes como arreglo autorizado;
    - campaña o ahorro que no hay;
    - liquidación;
    - días de atraso;
    - desglose;
    - dónde andas;
    - «asignado»;
    - lo legal.
  - **Calidad.** Va al diagnóstico como «Calidad:» y no pide otra vuelta:
    - pide una respuesta;
    - hay propuesta;
    - usa el contexto (lo que dijo, la nota, cómo ha pagado, su día de pago);
    - Detallado con desarrollo;
    - escribió su ESTRATEGIA;
    - suena a anuncio;
    - frases de trámite;
    - le dice lo que no le pides;
    - repite lo que ya le dijo;
    - y todas las revisiones de estilo de los generadores viejos.
  - Ya no se exige que el monto y la fecha vayan en la misma frase, una sola pregunta, terminar con un cierre ni la
    pregunta de la hora.
- **La segunda vuelta.** Solo la pide un hecho que no se cumple, y se le pide reescribir la frase o el párrafo
  donde está el problema, conservando su estrategia y lo que sí funciona.
- **Con campaña** se queda el plan de la v516 a la v518 (lo que la campaña manda decir). Le aplican la revisión en dos
  niveles, la visita ofrecida y el nuevo sentido de Media y Detallado.

## Cómo se comprobó (pruebas reales con OpenAI)

Se probaron 8 perfiles en Firebase con funciones de prueba aparte; lo que usa el teléfono no se tocó:
1. sin respuesta hace 26 días, 60 días de atraso, Detallado;
2. con campaña;
3. sin campaña ni contexto;
4. conversación activa: «el viernes le doy, ahorita no tengo»;
5. dificultad conocida: batallozo y la nota «se quedó sin trabajo», Suave y Detallado;
6. «no sé si ya pagó», hoy es su día de pago, Corto y Alta;
7. el perfil 3 en Detallado;
8. nota «no quiere que pase, paga en tienda».

Comparado con la v528:
- Ninguno necesitó segunda vuelta; tardaron de 1.8 a 3.8 s.
- Ya no sale la pregunta de plantilla.
- La visita se ofrece («dígame si me puede recibir y a qué hora»).
- El pago en partes se explora sin darlo por autorizado.
- Cada perfil cambia de estrategia:
  - al de 26 días le retoma el contacto;
  - al del viernes le dice «vi que me propuso pagar el viernes»;
  - a la que se quedó sin trabajo, «entiendo que eso puede hacer difícil…»;
  - a la que paga en tienda, «en tienda» y sin visita;
  - al de su día de pago, la frase del comprobante y la importancia de hoy.

Esfuerzo «low» con este prompt: los mensajes razonan un poco más (en el de 60 días usa la consecuencia real), pero
tardan de 4 a 9 s, y en el perfil 4 se equivocó: dijo que el viernes «ya pasó». **Se queda «none».**

Errores registrados:
- Detallado sale más completo, pero sigue compacto (unos 3 párrafos).
- En el perfil 4 pide «hoy» aunque él dijo «viernes»: lo reconoce, pero no amarra el viernes como alternativa.
  Mandan el chip «hoy» y el «cuándo» de los datos.
- Las revisiones viejas de «le parece» y «le queda bien» marcan como calidad frases normales.

Pruebas automáticas:
- `herramientas/prompt-maestro.mjs` (146 comprobaciones): lo que antes era obligatorio y ahora es calidad sale como aviso
  y no como vuelta; el pago en partes autorizado y el acuerdo inventado se marcan; preguntar qué sí puede hacer pasa.
- `openai.mjs` (30).
- Los 40 validadores node pasan.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | `SISTEMA_NEGOCIADOR` e interruptor `NEGOCIADOR`; `sistemaMaestro` lo usa sin campaña; la base (campaña) con la visita ofrecida y el sentido de Media y Detallado; los DATOS dicen que la visita no está acordada; `gestor.maestro` con `hayConversacion`, `hayAcuerdo`, `parcialAutorizado`, `notaTexto` y `dijoCliente` |
| `www/ia-guardrail.js` | `vGestorMaestro` solo con lo obligatorio; `vGestorMaestroForma` con la calidad; `ESTILO_MAESTRO` baja a calidad las revisiones de estilo viejas en el maestro; nuevas: acuerdo o visita inventados y pago en partes sin autorización |
| `netlify/functions/armar-prompt.mjs` | La segunda vuelta del maestro: corregir de verdad conservando la estrategia |
| `firebase/funciones/index.js` | Las funciones de prueba, puestas y quitadas |
| `herramientas/prompt-maestro.mjs` · `herramientas/openai.mjs` | Sus pruebas, a los dos niveles |
| `CLAUDE.md` · `MAPA-DE-LA-APP.md` | §11 (v529) y el mapa |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v529 |

No necesita APK nuevo: es del servidor y llega con el merge (Firebase se despliega solo).
