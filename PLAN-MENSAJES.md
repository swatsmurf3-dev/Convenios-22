# Plan de mensajes · que el mensaje consiga el abono

> Qué se busca con los mensajes de WhatsApp, cómo se va a mejorar el prompt y
> en qué paso vamos. Cada versión que mueva un paso lo actualiza. Las reglas
> de CLAUDE.md §11 (legal y tono) mandan sobre todo lo de aquí.

## Por qué

- Angel (30-sep-2026): los mensajes usan palabras que ningún gestor usa, se
  malinterpretan, «no hay mucho trato al cliente ni métodos de un gestor de
  cobranza para negociar un abono».
- Lo que se encontró:
  1. **El motor dictaba las frases malas** en sus pools de aperturas,
     palancas, cierres y ejemplos («si le sirve», «acomodamos», «de otra
     manera», «sigo siendo el mismo»…). Corregido en la **v422**.
  2. **El prompt es enorme y está escrito en lenguaje literario**: ~16,000
     caracteres (~4,600 tokens), 10 secciones y ~40 reglas para un WhatsApp de
     5 frases, con giros como «lo que desamarra el mensaje» o «Materia: …
     Ángulo —». El modelo (`gemini-3.5-flash-lite`) imita el tono de lo que
     lee.
  3. **Órdenes que chocan** (tres formas de abrir en el mismo prompt; perfil,
     tono, palanca, cortesía y cuatro «materias» contra un solo objetivo) y
     **reglas que impiden negociar** («la cantidad la decide él», «no des a
     elegir»).
  4. **Nadie medía los mensajes que salen**: las herramientas revisan cómo
     está armado el prompt, no si el mensaje suena a gestor ni si consigue lo
     que busca. Cada queja se arreglaba con otra regla y el prompt crecía.

## El objetivo (decidido con Angel)

**Cada mensaje de cobranza busca una sola cosa: que hoy entre un abono,
aunque sea parcial.** No ser directo ni exigir: hacérselo fácil. Angel no
puede dar mensajes de ejemplo («es diferente con cada cliente»), así que su
criterio entra escogiendo, no redactando.

Tres clientes distintos, sin menús nuevos: la app ya sabe distinguirlos.

| Cliente | Cómo lo sabe la app | Cómo va el mensaje |
|---|---|---|
| **No contesta** | Lo dice la nota del gestor («no contestó», «lleva 3 sin abrir»). Hasta la v466 también dos mensajes suyos seguidos en la memoria, sin respuesta; desde la v467 ya no: la app casi nunca sabe si el cliente contestó | Corto (2–3 frases), una pregunta que se conteste con una palabra o una hora; nunca reclamarle que no contesta |
| **No puede** | Calidad de pago «batallozo» o mucho atraso | Bajarle la barrera: una parte hoy también cuenta; sin juzgar ni suponerle problemas |
| **Le molesta** | Lo que el gestor anota en «detalles» o lo que respondió | Breve y respetuoso, sin insistir; él dice la hora |
| Normal | Lo demás | Natural, con una razón sencilla para abonar hoy |

## El método

1. **Prompt v3 corto, en español de gestor** — `herramientas/prompt-v3.mjs`
   (prototipo, fuera de producción). Quién eres · qué buscas · hoy (qué sabes
   de su pago) · este cliente (una línea por tipo) · el mensaje (saludo e
   identificación con su número de cliente, el pago requerido como dato, UNA
   razón para abonar hoy, la pregunta al final) · nunca (amenazas, ofertas sin
   PAX, terceros, firma, emojis). Los pools describen el movimiento, no traen
   la frase (lección de `frases-dictadas`). ~1,900 caracteres.
2. **Comparación a ciegas con el modelo real** (ronda 3 por piezas, 5 por medidas, 6 y 7 por formas de pedir, 8 a 10 escrito con trato, 11 por orden, 12 desde su mensaje, 13 el prompt del gestor: `herramientas/rondas-mensajes/`) —
   `herramientas/comparar-prompts.mjs` arma los dos prompts (v2 de producción
   y v3) para un banco de 16 casos (ruta de hoy y día de pago pasado × los
   cuatro tipos de cliente), pide el texto a Gemini por el `gemini-proxy` de
   producción (sin cambiar el prompt de producción) y lo pasa por el
   guardrail. La página **«¿Cuál mandarías?»**
   (https://claude.ai/artifact/6hEVuVZ6GM8Qk9VuUZXaXh, privada) enseña los dos
   mensajes de cada caso en orden al azar; Angel toca el que mandaría y tacha
   las palabras que sobran. Los votos quedan en la base de datos de la página
   (colección `votos`, un documento por ronda y caso) y Claude los lee.
3. **Cada ronda corrige v3 con lo que Angel tachó** y se vuelve a comparar.
   Lo tachado que se repita entra a la lista del guardrail
   (`FRASES_AJENAS_AL_GESTOR`).
4. **Regla para decidir:** v3 pasa a producción cuando gana al menos 2 de
   cada 3 comparaciones (sin contar «los dos» ni «ninguno») en dos rondas
   seguidas, sin subir los críticos del guardrail.
5. **Después, el modelo:** con el prompt ganador se prueba un modelo más
   capaz (nombre verificado contra el catálogo, CLAUDE.md §9) midiendo el
   tope de 8.5 s de Netlify. Se cambia solo si Angel lo escoge a ciegas.
6. **Salida a producción:** en el servidor, detrás de un interruptor
   (`PROMPT_V3`), con el prompt v2 completo y vivo debajo (CLAUDE.md §3). Llega
   a todos con el despliegue de Netlify, sin APK. Primero la cobranza de la
   ficha (ruta de hoy y día de pago pasado); después, con el mismo método, el
   diálogo («Saber qué pasó»), la notificación, la negociación, el número
   libre, el recado, lo legal y el Centro de envío.

## Lo que no cambia

- CLAUDE.md §11: horario 8:00–21:00; solo deudor, aval u obligado solidario;
  informar consecuencias reales sí, amenazas no; la IA nunca calcula ni ofrece
  montos, descuentos ni planes sin el PAX; una petición por mensaje; el monto
  como dato en su propia frase; no se le explica la cuenta.
- La identificación: «Mi nombre es <gestor>, gestor de cobranza de Banco
  Azteca» y el número de cliente entre paréntesis. **Nunca «Controla Mx»**,
  ni en el primer mensaje (decisión de Angel, ver abajo).
- La lista de frases de Angel en el guardrail y `lexico-gestor.mjs` en el CI.

## En qué paso vamos

| Paso | Estado |
|---|---|
| Limpieza del léxico (v422) | Hecho, en producción |
| Prototipo v3 y banco de casos | Hecho (dos ajustes previos: el primer v3 salía seco y repetía «aunque sea una parte»; el segundo copiaba la instrucción de la pregunta) |
| Ronda 1 (16 casos) | **16 de 16 «Ninguno sirve».** Notas: «yo mismo paso por su pago» suena raro (pasar es su trabajo de ese día, no un favor); el cierre del v3 es «muy directo»; del v2 no gustan «yo me muevo hacia su zona» ni «será buen momento para saludarla». No tachó palabras: la página cambia |
| Ronda 2 (16 casos) | **16 de 16 «Ninguno sirve»**, ninguna corrección escrita. Motivos: «Le falta trato» 11, «Suena raro» 11, «Frase que no usamos» 6, «Muy directo» 5, «Muy corto» 3. Tachó «requerido», «que me dé», «sin avisarle», «decida usted». Nota: el v3 «muy muy directo»; el v2 «es bueno pero está mal estructurado». Fallo de la página: tocar palabras selecciona texto en el teléfono y bloquea los botones (se quitó) |
| Ronda 3 (por piezas) | Hecha. Escogió: saludo «Hola, buenas noches, señor Francisco.» · presentarse «Mi nombre es Angel Ubaldo, trabajo con Controla Mx en la cobranza de Banco Azteca.» (nota: ya no quiere decir Controla Mx sino «gestor de cobranza de Banco Azteca»; pendiente, ver abajo) · monto «Su cuenta tiene un atraso de $518.» · razón: ninguna · al que no puede «No se preocupe si no está completo, lo que pueda hoy.» · cierre de ruta «Quedo al pendiente de su respuesta para pasar hoy.» · cierre de día de pago «Si ya pagó, me manda su comprobante por favor; si no, ¿paso hoy por su abono?» · al que no contesta «…le escribo otra vez por su crédito de Banco Azteca.» · al que le molesta «…disculpe la molestia. ¿Hoy puedo pasar por su abono?» · despedida «Quedo al pendiente.» / «Gracias, que tenga buena noche.» · número de cliente: no escogió |
| Ronda 4 (16 casos) | v3 armado con sus frases (el modelo las usa casi tal cual, ~850 caracteres de prompt) contra v2; el número de cliente dentro de la frase del monto. **v3 ganó 2, v2 1, «Ninguno» 12** (uno sin elegir). Motivos: «Le falta trato» 9, «Muy corto» 8, «Muy directo» 5, «Suena raro» 6; también al que le molesta («muy corto, le falta trato»). Se quitó tachar palabras (seleccionaba texto) y el orden A/B usa otro hash (con el de antes, las rondas pares repetían el orden) |
| Ronda 5 (8 casos, tres medidas) | El mismo v3 en tres medidas, en desorden: **corto** (el de la ronda 4) · **con trato** («¿cómo está?», «con gusto» en el cierre, «Se lo agradezco mucho, que tenga buena noche») · **con trato y razón** («Con ese pago queda al corriente y sin pendientes» / «Cada abono le ayuda a ir poniéndose al corriente»). Un caso por situación y tipo. **Ninguno 4, varios 1, sin elegir 3.** Notas: «todos tienen la misma estructura, todos son iguales», «idénticos», «el cierre sigue siendo raro, el gracias al final no concuerda», «muy corto». Lección: el largo no era el problema; las opciones tienen que diferir en la forma de pedir |
| Ronda 6 (8 casos, tres formas de pedir) | Tres formas de negociar el abono, todas terminan en la pregunta y sin «gracias»: **pasar a una hora** («Le escribo por su cuenta (…), que tiene un atraso de $518. Hoy paso por su domicilio a recibirle su abono. ¿A qué hora lo puedo encontrar?») · **por qué le conviene** («Le escribo para ayudarle a ponerse al corriente: …», «Estar al corriente le ayuda a cuidar su buen historial con Banco Azteca» o, al que le cuesta, «Cada abono le va bajando el atraso, aunque sea poco a poco», «¿Hoy puedo pasar por su abono?») · **con cuánto puede hoy** («No se preocupe si no está completo; con lo que pueda abonar hoy ya va avanzando. ¿Con cuánto me puede apoyar hoy?»). Marca todas las que mandaría, no una sola. Antes se probó que el modelo escribiera esa parte libre: inventó intereses y cargos, contó su ruta («ando por su colonia»), dijo «que me dé», «ponernos al corriente» y «Andoy»; por eso las frases van escritas. 0 críticos y 0 avisos del guardrail en las 24. Página: `pagina-opciones.plantilla.html` y `armar-pagina-opciones.mjs` (modos `medidas` y `enfoques`); generación: `comparar-prompts.mjs --enfoques` **Votó 2 de 8, «Ninguno» los dos**: «la entrada no es como la pedí», «ya no Controla Mx, gestor de cobranza de Banco Azteca», «decir “en la cobranza” es muy extraño», «¿ayudarle a ponerse al corriente? ¿cómo la ayudas?». La base del mensaje estaba mal y tapó la comparación |
| Ronda 7 (8 casos, tres formas de pedir) | Las mismas tres formas sobre su base exacta: «Hola, buenos días, señor Francisco.» (primer nombre, sin «¿cómo está?») · «Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca.» · «Su cuenta (…) tiene un atraso de $518.»; sin «ayudarle». **Votó 4 de 8, «Ninguno» los 4.** Motivos: «Muy corto» 4, «Le falta trato» 4, «Muy directo» 1. Notas: «los cierres siguen siendo muy directos, los mensajes no tienen trato y son muy robotizados como plantilla»; al que no contesta, «mandar un mensaje completamente igual tendrá el mismo resultado». Lección: con frases fijas siempre sale la misma plantilla |
| Ronda 8 (8 casos, escrito con trato) | Su base fija (entrada, presentación, monto) y lo demás lo escribe el modelo en tres estilos: **cercano**, **comprensivo** (no tiene que ser completo), **a la hora que diga**; cierre «Quedo al pendiente, que tenga buen día», sin «gracias»; al que no contesta, un mensaje distinto («le escribo para saber cómo está»). Lo que no puede decir va en `NO_DECIR_LIBRE` (intereses, su ruta, «ayudarle», «sé que se le ha complicado», diminutivos…) y el comparador lo revisa con hasta dos vueltas más. Escrito con **`gemini-3.8-flash`** (ver «El modelo», abajo). Página con caja siempre visible «Así se lo mandaría yo» (para dictar) y otra para pegar un mensaje real que le haya funcionado (colección `ejemplos`). Lo que se vio al armarla: con el modelo de hoy salen suposiciones («sé que esta semana ha estado pesada», «estaba pensando en usted porque no la he visto por aquí»); un ejemplo entre comillas en el prompt («a veces la semana se complica») lo copió en casi todos **Primeras que sirven: 2, las dos del cercano** (c01 «Gusto en saludarlo por este medio. ¿Cree que hoy pueda abonar algo…?», c05 «La busco para ver si hoy la encuentro en su casa…»); «Ninguno» 5 (casi todos «Suena raro»), 1 sin elegir. Notas: «me gusta el C, solo hay que hacer más variables y algunas veces detallar más», «no consigue el abono», «nadie dice la vuelta». No pegó ningún mensaje real |
| Ronda 9 (8 casos, el cercano en tres versiones) | Con `gemini-3.8-flash`. **Cercano corto** · **cercano con más detalle** (4 o 5 frases: interés, que hoy puede pasar, que no tiene que ser completo) · **cercano que pregunta la hora**. Todas terminan pidiendo el abono de hoy con una pregunta clara. Nuevo en `NO_DECIR_LIBRE`: «la vuelta», «nos podría apoyar», «suma», «aportar», «me adapto», lo formal; «Sé que a veces…» (comprensión en general) sí vale. Al que no contesta ya no se le repite «le escribo». Un mensaje (c13 cercano) se regeneró aparte porque tres vueltas no le quitaron «suma» **Sirvieron 4**: detallado 3 (c01, c09, c13), cercano corto 1 (c01), el de la hora 0. Por tipo: contesta normal 2 de 2, le cuesta pagar 1 de 2, no contesta 0 de 2, le molesta 0 de 2. Lo que tenían los rechazados: «Deseo que se encuentre bien de salud», «Me interesa saber cómo se encuentra», «Me comunico…», «para facilitarle las cosas» |
| Ronda 10 (8 casos, desde sus aprobados) | El detallado de la 9 (control) contra **dos muestras escritas desde sus 4 mensajes aprobados** (`APROBADOS`, solo la parte libre): mismo orden (cómo está → hoy puede pasar → no tiene que ser completo → «¿Cree que hoy pueda abonar algo?»), otras palabras; cada muestra arranca con otra pregunta de sus aprobados, rotando por caso, para que no salgan iguales (la primera prueba sacó «¿Cómo ha estado?» en casi todos y dos idénticas). Al que no contesta, la segunda muestra agrega «Si prefiere, me puede marcar a este mismo número.» Nuevo en `NO_DECIR_LIBRE`: «me sirve», «don/doña», «podemos», «deseo que», «de salud», «me interesa», «me comunico», «comprendo», «imprevistos», «facilitarle». El control es el que más cae en lo formal; dos mensajes se regeneraron aparte (uno con «trasladarse», otro enredado). Tiempo: mediana ~2 s, pero uno tardó 16.7 s **Votó 4 de 8, no sirvió ninguno**: «Muy directo» 3, «Suena raro» 3, sin notas. Aunque estaban hechos desde sus aprobados: escoger entre opciones dejó de acercar |
| Ronda 11 (4 casos, dónde va el monto) | Desde la ronda 4 el monto siempre iba en la tercera frase, justo después de presentarse: el trato llegaba después del golpe. Tres órdenes con las mismas frases (sus aprobados, fijas, con el modelo de hoy): **monto al principio** (control) · **trato antes del monto** («Hola, buenos días, señor Francisco. ¿Cómo le ha ido esta semana? Mi nombre es… Le escribo por su cuenta (…), que tiene un atraso de $518…») · **sin monto** («Le escribo por su cuenta (…). Hoy puedo pasar a su domicilio a recibir su abono, aunque sea una parte.»; la app ya permite mandar sin monto). Solo ruta de hoy, un caso por tipo, para que sea rápida. 0 críticos; ~1–3 s por mensaje **Votó 1 caso y escribió su versión** (c01, partiendo del monto al principio): «Hola, buenos días, señor Francisco. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta (01-01-09300-1774740) tiene un atraso de $518. Actualmente me encuentro recorriendo la zona, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono, quedo pendiente de su respuesta, que tenga un excelente día!!». **Lo que enseña:** el monto al principio está bien; no pregunta («¿Cree que hoy pueda abonar algo?» era lo «muy directo»), ofrece en condicional; dice por qué escribe ahora (anda en la zona: se había prohibido desde la ronda 6); cierra cálido |
| Ronda 12 (8 casos, desde su mensaje) | Su mensaje tal cual y dos con otras palabras suyas (zona · oferta · cierre, rotando; nunca iguales al suyo ni entre ellas), en los 8 casos; el día de pago pasado, en futuro («Hoy voy a estar recorriendo la zona») y con «Si ya pagó, me manda su comprobante por favor.» antes. Modelo de hoy, frases fijas: ~1–3 s, 0 críticos. Se quitó de `NO_DECIR_LIBRE` lo de la ruta y la zona **Votó 3 casos: sirvieron 7 de 9** (las tres versiones). «Esos me gustan pero quiero el prompt bien estructurado, few shots, ángulos, para que siempre sean diferentes» |
| Ronda 13 (8 casos, el prompt nuevo) | **`herramientas/prompt-gestor.mjs`**: el prompt por secciones (quién eres · qué buscas · el cliente · el mensaje en orden · ángulo con ejemplos · no digas · formato). La base se copia; el modelo escribe una oración desde el ángulo y termina con uno de sus cierres. **Cinco ángulos** con ejemplos en su voz (ando en la zona · aunque sea un parcial · le aviso antes de pasar · gusto en saludarlo · lo tengo en mi visita) y lo que no puede faltar en cada uno. **El código escoge ángulo y cierre** por número de cliente y día: cada día otro ángulo, el cierre avanza aparte y la combinación vuelve cada 15 días (el modelo de hoy ignora la temperatura). Si se le pasan los mensajes anteriores, no repite sus frases. La página muestra al mismo cliente tres días seguidos, con el ángulo a la vista. Modelo de hoy: ~0.9 s de mediana, 1.5 s el más lento. Al armarlo: la lista de «tus palabras» y los ejemplos entre comillas hacían que todos empezaran igual y metieran relleno; se quitaron No votó: «Ya modifica el prompt» → v423 |
| v3 en producción, detrás del interruptor | **v423**: `netlify/lib/prompt-gestor.mjs` detrás de `PROMPT_V3` (armar-prompt.mjs) para la ficha en «Visita hoy» y «No sé si ya pagó»; lo demás sigue con `armarCobranza`. Revisión propia `vGestor` con tercera vuelta. Cada chip de la hoja resuelto (tabla en `CAMBIOS-v423.md`) |
| Todos los chips, ángulos distintos y cada extensión | **v424** (pedido de Angel, 1-oct: «mensajes diferentes, ángulos diferentes, few shots… que funcionen con cada chip y con su situación, también con cada extensión»). El prompt del gestor cubre toda la hoja de «Este cliente → Cobrar» y de «Un número libre → Cobrar» en cinco formas: cobro, «Saber qué pasó», notificación (firma de Angel, sin Controla Mx), recado y comprobante («ya pagó»). Ángulos que son razones distintas, UN ejemplo suyo por pieza (con dos, el modelo los juntaba), cierre, entrada y ejemplo que rotan por cliente y día, con corrimiento semanal. Los mensajes anteriores ya no se le enseñan al modelo (los copiaba); los revisa vGestor. Con el modelo real, en 95 mensajes por ronda en todos los chips: ronda 1 60 limpios, 31 corregidos y 4 marcados → ronda 4 87, 8 y 0, mediana 0.9 s. Cuatro jueces leyeron la ronda 3 (voz, ley, variedad, chips). Detalle en `CAMBIOS-v424.md` |
| «Detalles a saber» manda | **v429** (reporte de Angel, 2-oct: escribió «Mañana andaré en su zona» y el mensaje decía «Le aviso que hoy me toca andar por su zona…», el ejemplo copiado; con el modelo real, 0 de 40 corridas usaban la nota). La nota sube y entra en positivo; el día y la hora del paso que dice la nota los lee el código (`cuandoDeNota`) y cambian el «hoy» del prompt, del ejemplo y del cierre; la revisión exige ese día. Interruptor `NOTA_MANDA`. Ver `CAMBIOS-v429.md` |
| «Detalles a saber» con buen contexto | **v431** (pedido de Angel, 2-oct: «que lo use con buen contexto, no solo con esa situación» y «faltan los más comunes: no me contestó la última vez, no me contestó el 22 de septiembre, me comentó que hoy pagaría, me pidió contactarla hoy, quería información, me pidió revisar si había alguna oferta»). El código lee la nota por tipo (`leerNotaGestor`) y cambia lo que el modelo copia: la entrada («le escribí el martes 22 de septiembre…»), la oración de la cuenta («Como me pidió, le comparto la información…»), una oración propia de la nota en lugar del ángulo («Como me comentó que hoy podría dar su abono…», «Lo de la oferta que me pidió ya lo estoy revisando…»), el día, el trato y lo que la revisión prohíbe (terceros, lugares, lo delicado, cifras). Lo reconocido ya no entra al prompt; lo que nadie reconoce entra como en la v429. Criterio: precisión primero; lo que afirma algo del cliente («Como me comentó», «Como me pidió», «quedamos», «le escribí») solo con formas seguras, lo dudoso entra como texto. Cinco revisiones adversariales. Interruptor `LECTORES_NOTA`. Ver `CAMBIOS-v431.md` |
| Su pago, sin la zona ni el parcial | **v466** (pedido de Angel, 9-oct: «ya no pidas abono parcial, pide el requerido, no menciones que ando en su zona o sector… no digas que soy su gestor asignado solo di que soy gestor de cobranza»; de las formas que se le dieron escogió «Seguimiento a su cuenta» y «Revisando su cuenta»). Sus 60 reescritos sin dónde anda ni el parcial (`herramientas/banco-angel-ejemplos-v466.md`); lo que pide es su pago con su monto; la razón rota entre las dos que escogió; la revisión tacha de fondo la zona, «asignado» y el parcial, salvo que el gestor lo pida (el chip «💵 Abono parcial» o su nota); en el camino de la v459, esas dos razones como ángulos; las plantillas de la hoja firman «Gestor de cobranza». Interruptor `PIDE_REQUERIDO`. Ver `CAMBIOS-v466.md` |
| «No contesta» solo de la nota | **v467** (Angel, 9-oct, al ver cómo registra la app los intentos: «Sí, mételo en la v467»). Dos mensajes suyos seguidos en la memoria ya no hacen «no contesta»: la memoria casi nunca sabe si el cliente contestó (solo cuando se pega en Negociar), y con mensajes cada semana casi todos salían «no contesta» desde el segundo del mes, sin el buen trato de la nota ni «Como me pidió». Ahora lo dice solo la nota; el segundo mensaje del día no cambia. Interruptor `NO_CONTESTA_DE_LA_NOTA`. Ver `CAMBIOS-v467.md` |
| El cierre ofrece pasar, no lo anuncia | **v477** (Angel, 11-oct: «lo único que no quiero es que siempre diga "paso personalmente a su domicilio", prefiero cierres como, si requiere o está en su disponibilidad dar algún abono puedo pasar a su domicilio si lo necesita, que tenga buen día!»). Lo que pide termina en su pago; la visita va una vez, al final y antes de la despedida, como oferta con condición y con sus palabras, rotada por JS; con Alta, el sugerido, lo autorizado o una alternativa, una sin «algún abono»; la despedida también rota. Sus 60 sin la visita pegada a lo que pide (la v466 la había dejado ahí). Si la nota dice que no quiere que pases, manda la nota y no hay oferta, con cualquier chip (r3, Angel 12-oct: «Hazlo»). Interruptor `CIERRE_V477`. Ver `CAMBIOS-v477.md` |
| Su estructura es su voz | **v483** (Angel, 20-oct: «Revisa los mensajes, los modifiqué y creo los empeoré»). Se retiraron los «planes de gestión» y los «argumentos» del PR #60 (y `estrategias-cobranza.mjs`): reordenaban el cuerpo, quitaban las dos salidas y su pago con su monto, e inventaban razones. El motor de mensajes volvió a la v481 (los 46 prompts de la matriz, iguales byte por byte). Ver `CAMBIOS-v483.md` |
| El seguimiento de otro día | **v493** (Angel, 24-oct: «le mandé 3 veces a un mismo cliente»). Del segundo mensaje en adelante (otro día, 14 días, sin pago ni respuesta después), su seguimiento: retoma el anterior con su día, se presenta, sin la cuenta ni la explicación, su pago con su monto y nunca dice que no contestó; el banco de respaldo, igual. Ver `CAMBIOS-v493.md` |
| Lo que pide no deja abierto otro día | **v494** (Angel, 26-oct: «les dejo apertura a darles algún plazo o a tener algún acuerdo conmigo de pagar otro día»). Lo que pide, como petición para hoy («le pido de favor que hoy realice su pago de *$1,250*»), no como pregunta; la oferta de pasar, sujeta a lo que le quede más fácil y sin «algún abono»; fuera lo que da por buena cualquier respuesta. Sus 60, el prompt, la revisión (de forma, el código lo arregla) y el banco. Con el chip «Abono parcial» o la oración propia de la nota, como antes. Ver `CAMBIOS-v494.md` |
| Modelo | En prueba desde la ronda 8 (ver «El modelo») |
| Los demás tipos de mensaje | v424: la cobranza de la ficha y del número libre ya va completa por el prompt del gestor. Pendientes: la negociación, lo legal y el Centro de envío (la tanda: otros chips, su propio armador `armarSms`, que todavía dice Controla Mx). v466: la respuesta legal y el respaldo del teléfono todavía firman «Controla Mx \| Gestor asignado» (la firma vive en ~18 archivos; va en su propia versión) |
| Medir qué cobra | Especificación cerrada en **`PLAN-MEDICION.md`**, por aprobar (9-oct). Junta la idea de Angel (volver a escribirle = no funcionó) con la propuesta 4 (los pagos): cuántos mensajes te cuesta cada pago según la presión, con atraso parecido. El pago es la marca «Sin deuda» (v458) o un cobro registrado |
| Ronda 14 (por hacer) | Que Angel escoja a ciegas entre los mensajes de la v424 de los chips que nunca votó: «Saber qué pasó», la notificación, el recado, Presión Alta, Sugerido, oferta, alternativa, Corto y Detallado. Las frases nuevas están en su forma pero sin su voto (`herramientas/gestor-real.mjs` genera el banco) |

Ronda 1, lo que se midió antes de votar (16 casos, `gemini-3.5-flash-lite`):

| | v2 (hoy) | v3 |
|---|---|---|
| Prompt | ~16,000–19,500 caracteres | ~1,800–1,950 caracteres |
| Críticos del guardrail | 1 de 16 | 0 de 16 |

## Para llevarlo a producción (lo que chocó con su mensaje) — resuelto en la v423

- El aviso «La última línea no pide nada concreto» salía en su estilo: `vCierre` ya reconoce «quedo pendiente».
- «ando recorriendo la zona» salió de `FRASES_AJENAS_AL_GESTOR` (él lo escribe).
- La regla del prompt de siempre «la pregunta al final» no aplica: el prompt del gestor tiene su propia revisión (`vGestor`), que al revés prohíbe preguntar para cobrar.
- El ángulo de sus últimos mensajes viaja como palancas `gestor:<ángulo>` (la memoria de palancas de siempre) y sus textos anteriores, desde el bloque de «mensajes que ya te leyó».
- **Cómo sabe la app el tipo de cliente** (cerrado en la v423; v467): no contesta = lo dice la nota (hasta la v466 también dos o más mensajes del gestor seguidos sin respuesta del cliente en los últimos 30 días, `memoria.sinRespuesta`; la v467 lo quitó porque la respuesta solo queda en la memoria cuando se pega en Negociar); le molesta = lo dice en «detalles»; le cuesta = calidad «batallozo». Si nada aplica, normal.

## El modelo (medido en la ronda 8)

- **El comparador no mandaba la configuración de la app** (`configGeneracionIA('cobranza', …)`: pensar lo mínimo, tope de largo) hasta la ronda 8: las rondas 1 a 7 se generaron con lo que el modelo quisiera. Ya la manda.
- **`gemini-3.8-flash`** (catálogo de Google, estable, «our most intelligent Flash model») escribe claramente más natural con el mismo prompt. **No acepta `thinkingLevel: MINIMAL`** («Thinking level MINIMAL is not supported for this model»); con `LOW` sí. Tiempo por mensaje: mediana ~2–3.5 s, pero hasta **8.4 s** en la ronda 8 y **16.7 s** en la 10, por encima del corte de 8.5 s de la función de Netlify: así no cabe en producción sin ajustar (tope de largo, reintento con el modelo de hoy).
- **`gemini-3.5-flash-lite`** (el de hoy) con el mismo prompt: ~1 s, pero supone cosas del cliente y usa frases raras.
- Se cambia solo si Angel lo escoge a ciegas (paso 5 del método).

## Pendiente de decidir

- **(v424) El plazo de la oferta del PAX en la notificación:** 24 horas si la nota no trae otro (la regla de agosto). Confirmar que toda autorización dura eso.
- **(v424) «Me aparece con un atraso de $X» en «No sé si ya pagó» con cifras:** aprobó «tiene un atraso» en la ronda 9; la regla de la situación es no afirmar que no pagó.
- **(v424) «María» como primer nombre se saluda «señorita»** (antes, sin trato).

- **Sin «Controla Mx» en ningún mensaje, tampoco en el primero** (decisión de Angel, 30-sep: «la mayoría de clientes no conocen Controla Mx y desconfían, cuando somos los mismos gestores de Banco Azteca»). Se le informó antes de decidir: las disposiciones de la CONDUSEF para despachos de cobranza (DOF 07-oct-2014, disposición cuarta, fracción II, verificado en el DOF) empiezan «Indicar al Deudor, en el primer contacto que establezcan…» y piden ahí el nombre del despacho, el del gestor y la entidad financiera. Esa fracción habla del primer contacto por cualquier medio; en campo suele ser la visita en persona, no el WhatsApp. El mensaje no se encarga de esa identificación.
- **Para confirmar con el supervisor:** la misma disposición cuarta, fracción VII, inciso g), pide al despacho abstenerse de «Recibir por cualquier medio y de manera directa el pago del adeudo». Si el abono que recibe el gestor queda registrado en el sistema de Banco Azteca con su recibo, lo recibe el banco; si no, «paso a recibirle su abono» describe justo eso. No se cambió nada por esto.
- **El nombre del saludo en producción:** `nombrePilaIA` saluda con hasta dos nombres («Francisco Javier»); Angel escogió el primero («señor Francisco»). Decidir los compuestos que se dicen juntos (José Luis, Juan Carlos, María Guadalupe). De paso: «ANA KAREN LOPEZ GARZA» sale con pila «Ana» y apellidos «Karen Lopez Garza» (Karen no está en `PILAS_IA`).
- **Cómo sabe la app el tipo de cliente** en producción (qué cuenta como «no
  contesta», desde cuántos días de atraso es «no puede»): se cierra antes de
  llevar v3 a producción.
- **`EXTENSIONES_IA` «detallado»** pide «explicar las opciones de pago» y
  «explicarle cómo va su cuenta», que chocan con la regla del PAX y con «no se
  le explica la cuenta». Con v3 deja de aplicar a la cobranza; en los demás
  tipos se corrige al pasarlos por este método.
