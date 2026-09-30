// El prompt del gestor para las rondas de PLAN-MENSAJES.md. Desde la v423
// vive en producción (netlify/lib/prompt-gestor.mjs, detrás de PROMPT_V3 en
// armar-prompt.mjs) y aquí solo se reexporta: comparar-prompts.mjs --gestor y
// la página de la ronda prueban el MISMO código que corre en Netlify.
export { ANGULOS, cierres, elegirVariacion, promptGestor, NO_DECIR_GESTOR,
         casoGestorIA, armarGestorIA, nombreParaSaludarIA } from '../netlify/lib/prompt-gestor.mjs';
