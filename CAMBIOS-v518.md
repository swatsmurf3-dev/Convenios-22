# v518 · Mensajes que se ven: emojis en lo importante y cierres completos

Angel (14-nov), con la v516 en producción: «Funcionan mejor, pero aún así falta mejorar o detallar el prompt, no
ejemplos: a veces no hace mensajes llamativos, emojis donde está la información crucial o importante, los cierres
siguen siendo como muy bruscos».

Por qué pasaba:
- el prompt decía qué significa cada emoji, pero no dónde va; con 2 o 3, el modelo los ponía en cualquier línea;
- pedía frases cortas, pero no que lo importante fuera en su propia línea, que es lo que hace que resalte en
  WhatsApp;
- el punto 7 decía «un cierre corto y cordial», y salía «Que tenga buena tarde.» suelto, o terminaba en la pregunta.

## Qué cambia para el gestor

Todo como instrucciones del prompt, sin ejemplos:

- **QUE LLAME LA ATENCIÓN** (sección nueva):
  - la primera línea es el gancho, corta y con lo que más le conviene al cliente;
  - lo crucial va cada uno en su propia línea, corta, con su emoji y la cifra en negritas: el monto que pides (con
    campaña, lo que paga con ella), el ahorro y la visita con la hora;
  - alterna explicación y líneas cortas, nunca un bloque de más de 3 líneas;
  - la petición va sola en su párrafo.
- **DÓNDE VAN LOS EMOJIS** (sección nueva). Angel: «no obligatorio, pero que vayan en las partes más importantes o que
  más impacto tienen, ya que los emojis, aunque sea mucho texto, hacen que se centren en eso». El prompt lo explica
  así (el cliente quizá no lee todo, pero sus ojos se van a los emojis) y los reparte en orden de impacto, para que
  con pocos se queden en lo que más importa:
  1. 💰 el monto que pides;
  2. 🏠 la visita y la hora;
  3. 🎉 el ahorro (con campaña);
  4. 🌟 el gancho;
  5. 🤝 el cierre;
  6. 📅 el cuándo;
  7. ⚠️ una consecuencia real;
  8. 👋 el saludo, solo si ya llevan el suyo todas las importantes.
  
  Ninguna línea importante se queda sin emoji por ponérselo al saludo o la presentación. El número no es
  obligatorio (sigue de aviso); hay uno más en cada rango del plan (de 3 a 4, de 4 a 6 y de 6 a 8).
- **EL CIERRE** (sección nueva):
  - al final, en su propio párrafo, de 10 a 30 palabras;
  - dos partes: la frase cálida que dice el plan y una despedida cordial con la hora del saludo;
  - nunca termina en la pregunta;
  - las frases cálidas del plan ahora dejan la puerta abierta: agradecerle su tiempo y ofrecerle resolver dudas, que
    estás para apoyarle, ánimo, que quedas al pendiente para organizar tu visita, y las tres de la campaña.
- **La revisión lo exige** (de forma: tras las vueltas, sale con aviso):
  - si el mensaje termina en la pregunta o el cierre trae menos de 8 palabras, se corrige;
  - si ninguna línea con el monto que pides empieza con un emoji, se corrige (basta la de la petición con su 💰:
    con «la primera línea del monto», la prueba real dio 5 de 8 con segunda vuelta inútil);
  - «para que no tenga que trasladarse» y parecidas se corrigen: es la razón inventada que Angel retiró en la v483
    y volvió a salir en la prueba real.
- Sin campaña, las secciones nuevas no hablan de campaña ni de ahorro.
- **Con campaña, la activación y por qué sale en menos también van como datos** (hechos, no frases para copiar). Con
  el prompt más largo se le olvidaban: en la prueba real, 5 de 8 mensajes de campaña salían con segunda vuelta por
  eso; como datos, 1 de 8.

## Cómo se comprobó

- `herramientas/prompt-maestro.mjs`: 120 comprobaciones; las nuevas:
  - el prompt trae el cierre en dos partes y los emojis en orden (sin campaña, sin el del ahorro);
  - con el cierre completo y el emoji en el monto pasa;
  - terminar en la pregunta, un cierre de cuatro palabras, el monto sin emoji en ninguna línea y el traslado se
    marcan; el monto con su emoji solo en la petición pasa.
- `herramientas/openai.mjs` (30) y los 39 validadores node del CI en verde. Los mensajes de muestra de las pruebas
  ahora cierran completo.
- **Con OpenAI de verdad** (`gpt-6-luna`), en la vista previa del PR, clientes inventados, la última versión:
  - 8 de campaña: todos pasan la revisión, 1 con segunda vuelta, de 2.5 a 5 s; 💰 en la línea del monto en los 8,
    🏠 en la de la visita en 6, 🌟 en el gancho y ninguno en el saludo; los cierres completos y distintos («Si tiene
    alguna duda sobre la campaña, con gusto se la aclaro. Que tenga una buena tarde.»);
  - 8 sin campaña (antes del último ajuste): todos pasan, 2 con segunda vuelta, ninguno con lo del traslado.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-maestro.mjs` | Las secciones QUE LLAME LA ATENCIÓN, DÓNDE VAN LOS EMOJIS y EL CIERRE; el punto 7 y la revisión final; los rangos de emojis; las frases cálidas del cierre (C1 a C4) |
| `www/ia-guardrail.js` | El cierre completo, el emoji en una línea del monto y la razón inventada del traslado |
| `herramientas/prompt-maestro.mjs` · `herramientas/openai.mjs` | Sus pruebas y los mensajes de muestra |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v518 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
