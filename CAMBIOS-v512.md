# v512 · El diagnóstico dice por qué OpenAI no escribió

Angel (14-nov) puso las variables de OpenAI en Netlify y los mensajes los seguía escribiendo Gemini, sin ninguna pista
de por qué: con OpenAI apagado, el diagnóstico no decía nada (CLAUDE.md §8: un silencio cuesta la tarde).

## Qué cambia para el gestor

- Si en Netlify hay **alguna** variable de OpenAI puesta (`OPENAI_API_KEY`, `CONVAU_OPENAI_MODELO`,
  `CONVAU_OPENAI_SOLO` o `CONVAU_MODELO`) y aun así OpenAI no está prendido, el diagnóstico del mensaje lo dice con lo
  que falta, por ejemplo:
  - «OPENAI · apagado: falta OPENAI_API_KEY en Netlify · escribió Gemini»;
  - «OPENAI · apagado: CONVAU_MODELO no es openai · escribió Gemini».
- Sin ninguna de esas variables, no se dice nada: nadie lo quiso prender.
- Los mensajes no cambian.

## Cómo se comprobó

- `herramientas/openai.mjs`: 30 comprobaciones. Las tres del interruptor ahora exigen la línea con lo que falta, y una
  nueva revisa que sin variables no salga nada. Quitando la línea, salen 3 en rojo.
- Los 39 validadores node del CI en verde.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/openai.mjs` | `openaiAMedias`: ¿hay alguna variable de OpenAI puesta? |
| `netlify/functions/armar-prompt.mjs` | La línea «OPENAI · apagado: …» del diagnóstico |
| `herramientas/openai.mjs` | Sus pruebas |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v512 |

No necesita APK nuevo: es del servidor y llega con el merge (Netlify).
