// openai-modelos.mjs — v511 · Los modelos que tu cuenta de OpenAI puede usar.
//
// CLAUDE.md §9: el nombre del modelo se verifica contra el catálogo, nunca de
// memoria. Esto lo pide a la API (GET /v1/models) y enseña los de texto, para
// copiar el nombre exacto a CONVAU_OPENAI_MODELO en Netlify o a
// `maestro-real.mjs --openai <modelo>`.
//
// FUERA DEL CI: necesita red y la llave (OPENAI_API_KEY, o la que guarda el
// entorno para api.openai.com; nunca escrita aquí).
// Uso: node herramientas/openai-modelos.mjs [filtro]

const llave = process.env.OPENAI_API_KEY || 'la-pone-el-entorno';
const filtro = String(process.argv[2] || '').toLowerCase();
const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + llave } });
if (!res.ok) {
  const cuerpo = await res.text().catch(() => '');
  console.log(`OpenAI contestó HTTP ${res.status}: ${cuerpo.replace(/\s+/g, ' ').slice(0, 300)}`);
  process.exit(1);
}
const j = await res.json();
const NO_TEXTO = /embedding|whisper|tts|dall-e|image|audio|realtime|transcribe|moderation|search|computer-use|sora/i;
const modelos = (j.data || []).map(m => m.id).filter(id => !NO_TEXTO.test(id) && (!filtro || id.toLowerCase().includes(filtro))).sort();
console.log(modelos.length ? modelos.join('\n') : '(ninguno con ese filtro)');
console.log(`\n${modelos.length} modelos de texto de ${(j.data || []).length} en total.`);
