# v464 · Su día de pago en el mensaje, y su ejemplo del banco ya no sale por lo de forma

Angel (8-oct), sobre los mensajes de cobro: «Va, haz el merge y la v462». Se hizo como v462 (PR #42),
pero ese número y el v463 ya los tomaron otras dos versiones en `main` («Hoy aguanta carteras
grandes…» y «Entrar con tu contraseña desde Hoy»): esta es la **v464**. Son las dos
primeras recomendaciones:
1. «Que nunca te llegue tu ejemplo tal cual» cuando la IA sí escribió.
2. «Su día de pago como razón para escribir hoy».

## Antes de todo: producción sigue en la v458

`magenta-chaja-f4a2b0.netlify.app` (al que llama el teléfono) sirve `CACHE = 'convau-v458'`
(«sin deuda en turquesa»). `main` sí se compila (`main--magenta-chaja-f4a2b0.netlify.app` ya sirve la
v463), pero no se publica. Hasta que Netlify publique, nada de la v459 en adelante llega a los
mensajes:
- Netlify → magenta-chaja-f4a2b0 → Deploys: si dice que la publicación automática está bloqueada,
  **Start auto publishing**;
- abrir el deploy más reciente de `main` y **Publish deploy**;
- si no hay deploys de `main`, la rama de producción tiene que ser `main`.

## Qué cambia para el gestor

### Su día de pago

Solo en el primer mensaje del día a ese cliente:
- **Visita, el día que le toca pagar:** el mensaje dice «hoy es su día de pago» como la razón de
  escribirle hoy. La revisión lo exige y acepta también «su fecha de pago» y «le toca (o le tocaba)
  su pago o su abono».
- **«No sé si ya pagó»:**
  - si su día es hoy, «hoy es su día de pago». Antes el prompt decía «Ya pasó su día de pago» el
    mismo día;
  - si fue otro día, «su día de pago fue el lunes». Antes era un dato que el modelo casi nunca
    usaba: 0 de 4 mensajes reales lo dijeron.
- **No lo dice:**
  - de noche (ahí «hoy» no va);
  - con su nota que pone su paso otro día o no deja pedir para hoy;
  - en la visita de otro día;
  - en el seguimiento del mismo día (el primero ya lo dijo);
  - en el cliente sin día de pago en su ficha.
- El día sale de su ficha («Día de pago») y lo compara JS con el día de hoy en Monterrey.
- El largo que pide Extensión le suma esas palabras.

### Su ejemplo del banco

Con el banco de respaldo (visita o «No sé si ya pagó», Suave o Media, Normal o Detallado, con monto
y sin nota), el texto de la IA que no pasaba la revisión tras las tres vueltas salía como su ejemplo
del banco, tal cual. En la prueba real de la v461 pasó 2 de 64 veces: una por el largo y otra por
«checar» y «de inmediato». Desde la v464:

1. **El código arregla lo cosmético** y lo revisa otra vez. Lo hace **antes de pedirle al modelo la
   2ª vuelta**: si con eso queda limpio, no hay 2ª vuelta (sale más rápido y sin gastar cuota). En
   la prueba real, 7 de los 8 primeros borradores que se corrigieron solo traían «, por lo que» o
   «Andando», y la vuelta a veces lo dejaba peor («…, encontrando su cuenta»). Lo que arregla:
   - «checar» → «revisar» (y «checando», «checarlo»…);
   - «indíqueme» → «dígame»;
   - «de inmediato», «ahorita» y «Mire,» fuera, con la mayúscula de la oración que sigue;
   - «por ahorita» → «por ahora», y «abonito», «poquito», «partecita», «ratito» → «abono», «poco»,
     «parte», «rato»;
   - «, por lo que» → «, así que», «Andando» → «Ando», «por su rumbo» → «por su zona», «hoy
     andaré» → «hoy ando», «24 hrs» → «24 horas»;
   - el saludo y la despedida de otra hora → los de la hora;
   - la despedida pegada a la oración de antes, en su propia oración; la que no va al final, al
     final; la que falta, la de la hora;
   - la puntuación: «., », «, ,», la coma antes del punto, el punto doble y los espacios.

   Nada de esto toca lo que va tal cual (la promesa de su nota, el sugerido, la consecuencia, el
   teléfono) ni el nombre del cliente: si una regla casa ahí, no se aplica.
2. **Si tras las vueltas solo queda lo de forma, sale el de la IA**, con un aviso en la línea gris del
   diagnóstico: «⚠️ Se entrega el de la IA con esto de forma: …». Se miran **todas las vueltas**:
   primero la que pase limpia ya arreglada, si no la que solo tenga lo de forma, de la última a la
   primera. Lo de forma es:
   - el largo;
   - el tono del chip;
   - su día de pago, si no lo dijo;
   - las palabras que él no usa sin cambio seguro («trámite», «dinero», «gracias»…);
   - «quedo pendiente»;
   - repetir una frase de lo que ya le mandó hoy;
   - calcar uno de sus ejemplos.
3. **Lo de fondo sigue yendo al banco**, como en la v461:
   - una cuenta, un monto o un nombre que no son (los de los clientes de los ejemplos);
   - lo que va tal cual que no salió;
   - su cuenta o su monto que faltan;
   - una consecuencia que nadie autorizó («intereses»);
   - una palabra que no es del español;
   - el día de su nota, «hoy» de noche, planes o descuentos sin oferta;
   - lo que la revisión de siempre tumba (montos inventados, tuteo, terceros, amenazas…).

   Por qué no se entrega marcado: en la hoja nativa la marca de la revisión solo sale en la línea
   gris del diagnóstico. Un mensaje con la cuenta de otro cliente se vería igual que uno limpio.
4. **Sin tiempo para la segunda vuelta** (la primera tardó más de unos 3,8 s): antes, el banco; ahora
   primero el arreglo, y el banco solo si queda algo de fondo.

La consecuencia de Alta también vale dentro de una oración tras «que» («…le recuerdo que mientras no
se ponga al corriente, se siguen generando intereses moratorios»): en la prueba real salió así,
completa, y quedaba marcada.

El diagnóstico lo dice: «ARREGLOS DEL CÓDIGO (en lugar de la 2ª vuelta del modelo)» o «(antes del
banco)», con cada cambio, «se entrega la vuelta 1 de 3» o «quedó, de forma…». Fuera del banco (Alta, Corto, con nota…) el texto marcado también pasa por el arreglo: sale
limpio o con el aviso en lugar de la marca, y lo de fondo sigue marcado como siempre.

Los recados a una referencia no cambian: ahí el texto que no pasa es el riesgo legal y su banco
sigue de respaldo como en la v460.

**Solo servidor:** no hace falta instalar el APK. Llega cuando Netlify publique (ver arriba).

**Interruptores:**
- `CONVAU_REPARAR=apagado` (o `REPARAR_ANGEL` en `false`): la v461, con el banco por lo de forma.
- `CONVAU_DIAPAGO=apagado` (o `DIA_DE_PAGO_ANGEL` en `false`): la v461, sin el día de pago.

## Cómo se comprobó

- `herramientas/cobro-v464.mjs` (nueva, en el CI): 54/0 (57/0 con la historia de git).
  - **A · el arreglo:** 12 textos, cada cambio da el texto esperado. No toca la promesa con
    «ahorita» ni el nombre «Checa». Un texto limpio queda igual. Lo arreglado ya no casa con la
    regla.
  - **B · forma y fondo:** la marca `forma` está solo en sus palabras, «quedo pendiente», el tono,
    el largo y su día de pago. La revisión relajada deja pasar el largo, «trámite», «gracias» y la
    falta del día de pago. Siguen sin pasar (negativas) la cuenta de otro cliente, la falta de monto,
    «intereses» y «seja».
  - **C · `repararAngelIA` y `arregloPrimeroAngel`:** lo arreglable sale limpio; el largo sale con el
    aviso; lo de fondo no pasa; el recado no se toca. Con las vueltas, la 1ª solo de forma gana a la
    última de fondo (negativa: sin ellas, no). Lo que no se arregla (el largo, «trámite») va a la 2ª
    vuelta como siempre. La consecuencia tras «que» vale (negativa: sin `trasQue`, no) y a media
    oración con mayúscula sigue sin valer.
  - **D · el handler, con Gemini simulado y el banco de respaldo:**
    - sin defecto, el modelo a la primera;
    - «indíqueme… lo checo de inmediato»: lo arregla el código en lugar de la 2ª vuelta (1 llamada),
      con el diagnóstico y la memoria del texto que se entrega;
    - la 1ª solo de forma y la 2ª y la 3ª con la cuenta de otro cliente: sale la 1ª con el aviso;
    - de más largo en las tres vueltas: sale el de la IA con el aviso;
    - sin tiempo para la segunda (5 s): el arreglado;
    - la cuenta de otro cliente: el banco;
    - 429: el banco.
  - **E · el día de pago:** la visita del jueves, con «Miércoles» con acento, «No sé si ya pagó» hoy
    y «fue el lunes», y la revisión que lo exige (también «le toca su pago», «le tocaba realizar su
    abono» y «su fecha de pago»). No sale en la visita
    de otro día, de noche, con su paso otro día, sin día en la ficha ni en el seguimiento del mismo
    día. El largo le suma sus palabras.
  - **F · los interruptores:** apagados, ni el día de pago ni las marcas en 33 prompts. Con
    `CONVAU_REPARAR=apagado`, el handler da el banco como la v461.
- `ejemplos-angel` 272/0 y `tono-presion` 56/0. Sus modelos simulados obedientes ahora también
  dicen el día de pago cuando el prompt lo pide: sus clientes pagan en martes y sábado.
  - «Ahorita» y «de inmediato» los quita el código sin la 2ª vuelta (dos pruebas nuevas); el
    mecanismo de la 2ª vuelta (ve su intento, la corrección cita lo que casó) se prueba ahora con
    «trámite», que no tiene cambio seguro.
  - La prueba del calco en las tres vueltas espera el de la IA con el aviso; con `REPARAR_ANGEL`
    apagado, el banco.
  - La comparación de `tono-presion` contra la v460 apaga también los dos interruptores nuevos.
- **Los 32 pasos node del CI dan rc=0**, encendido y con `CONVAU_REPARAR=apagado` y
  `CONVAU_DIAPAGO=apagado`.
- `compilar-local.py` en verde (9,4 min, APK incluido) sobre la rama con `main` ya mezclado (la v462
  y la v463 de las otras sesiones).
- Con la historia de git (fuera del CI):
  - `cobro-v464` 57/0: apagados = la v461 (`04081af`) byte por byte en 33 prompts;
  - `tono-presion` 59/0: apagado = la v460, con los interruptores nuevos también apagados.
  - **Preexistentes, no de esta versión:** 15 comparaciones contra versiones viejas fallan igual en
    la v461 limpia: `ejemplos-angel` contra la v459 (1), `banco-angel` contra la v431 (2),
    `recados-banco` contra la anterior al banco de recados (2), `entrada-cruda` contra `5da6a4f` (9)
    y `nota-del-gestor` contra la v429 (1). El CI las salta con `--sin-historia`.

## Prueba con el modelo real (46 de los 50 mensajes que autorizó Angel)

El handler local arma, revisa y corrige; solo la llamada a Gemini sale, por el `gemini-proxy` de
producción. Jueves 8-oct de prueba.

**Tanda 1 (33 mensajes, 43 llamadas), antes de los ajustes:**
- **Día de pago:** los 28 casos que lo pedían lo dijeron, los 28 desde el primer borrador. Los 5
  controles no lo dijeron (visita de otro día, de noche, con su paso el viernes y el seguimiento del
  mismo día).
- **Cómo lo dice:** «Hoy es su día de pago y la cuenta… todavía me aparece con…», «Como hoy es su día
  de pago y ando trabajando por su sector…», «Hoy jueves, que es su día de pago…», «siendo hoy su
  día de pago…». En «No sé si ya pagó»: «Como su día de pago fue el lunes, quería saber si ya tuvo
  oportunidad de realizarlo» y, con Alta, «Su día de pago fue el lunes y necesito que hoy mismo me
  confirme cómo va a quedar». Al regenerar al mismo cliente, otra forma cada vez.
- **Largo:** todos dentro de la holgura. **Ninguno salió del banco:** 24 limpios a la primera, 8
  corregidos y 1 marcado.
- **Lo que encontró, de donde salen los ajustes:**
  - 7 de los 8 corregidos fallaban solo por «, por lo que» (6) o «Andando» (1);
  - P12 (Alta Detallado): su 1ª solo fallaba el largo y la 3ª dejó la consecuencia completa tras
    «que». Salió marcado.

**Tanda 2 (13 mensajes, 20 llamadas), con los ajustes:**
- El arreglo en lugar de la 2ª vuelta, 3 veces (T1, T3, T6): una llamada en lugar de dos.
- Alta Detallado (T8, T9): pasaron la revisión, con la consecuencia tal cual; T10 («No sé si ya
  pagó», sin consecuencia) también.
- Día de pago: 11 de 12. T12 («No sé si ya pagó», Suave) dijo «el lunes pasado le tocaba realizar
  su abono», que la revisión no reconocía: salió el de la IA con el aviso. Su 1ª calcaba el 70 % de
  su Ejemplo 1. **En la v461 ese caso (dentro del banco) habría dado su ejemplo tal cual.** La
  revisión ya acepta «le tocaba realizar su abono» y «su fecha de pago» (probado sobre ese texto).
- Ninguno salió del banco; todos dentro de la holgura.

## Límites

- **El arreglo es mecánico.** Quitar «ahorita» o «de inmediato» puede dejar una oración un poco
  seca («Le confirmo.»). Prefiere eso a su ejemplo tal cual o a otra vuelta.
- **Calcar uno de sus ejemplos ya no manda el banco.** Si la IA calca en las tres vueltas, sale el
  calco con el aviso, que de todos modos se parece al banco. Si calca en la 1ª y la última solo
  pierde algo de forma, sale la última, que no calca (T12).
- **«Fue el lunes» solo en «No sé si ya pagó».** En la visita de otro día no se dice: con mucho
  atraso, «su día de pago fue el lunes» suena raro.
- **Depende de que la ficha tenga su día de pago.**

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Interruptores `DIA_DE_PAGO_ANGEL` y `REPARAR_ANGEL`. `promptAngel`: su día de pago (en «El cliente», primero en «Además», la revisión con sus variantes y el largo), «Hoy es su día de pago…» en «No sé si ya pagó» el mismo día, la marca `forma: true` en las reglas de forma, y `franjaAngel` y `literalTrasQue` en la revisión. Nuevas: `ARREGLOS_ANGEL`, `repararTextoAngel`, `relajarGestorAngel`, `repararAngelIA` (con todas las vueltas), `arregloPrimeroAngel`, `despedidaDeLaHora` |
| `www/ia-guardrail.js` | `vGestorAngel` con `relajado`: solo lo de fondo de lo que no dice él (`DICHAS_DE_FONDO_IA`), sin la puntuación, la despedida pegada, lo ya mandado ni el calco. `loQueNoVaAngelIA` con `soloFondo`. `literalPresenteIA` con `trasQue`. `revisarYCorregirIA` devuelve también sus `intentos` |
| `netlify/functions/armar-prompt.mjs` | `revisarComoElTelefono`: `arregloPrimeroAngel` en lugar de la 2ª vuelta cuando deja el texto limpio, y `repararAngelIA` con todas las vueltas al final (no con la corrección aplazada). `final.reparo` y «ARREGLOS DEL CÓDIGO» en el diagnóstico, también en la petición de corrección |
| `herramientas/cobro-v464.mjs` | Nueva: la herramienta del CI |
| `herramientas/ejemplos-angel.mjs` | El obediente dice su día de pago cuando el prompt lo pide; el calco en las tres vueltas, con el aviso (apagado, el banco); «ahorita» y «de inmediato» sin la 2ª vuelta, y el mecanismo de la 2ª vuelta con «trámite» |
| `herramientas/tono-presion.mjs` | El mensaje de prueba con su día de pago; la comparación con la v460, con los interruptores nuevos apagados |
| `.github/workflows/build-apk.yml` | Paso propio «Validar el cobro de la v464» |
| `CLAUDE.md` | §11: «Su ejemplo del banco no sale por lo de forma» y «Su día de pago es la razón de escribir hoy» |
| `MAPA-DE-LA-APP.md` | La v464 en la fila de `ejemplos-angel.mjs`, los interruptores y la herramienta |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v464 |
