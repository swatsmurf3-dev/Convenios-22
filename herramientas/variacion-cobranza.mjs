// Pruebas de la rotación estructural del cobro, sin red ni Gemini.
// Ejecutar: node herramientas/variacion-cobranza.mjs
import assert from 'node:assert/strict';
import {
  ENFOQUES_COBRANZA, VARIACION_COBRANZA, elegirEnfoqueCobranza,
  enfoquesDePalancaCobranza, leerPalancaEj,
} from '../netlify/lib/ejemplos-angel.mjs';

assert.equal(VARIACION_COBRANZA, process.env.CONVAU_VARIACION_COBRANZA !== 'apagado' && process.env.CONVAU_ARGUMENTOS !== 'apagado');
assert.equal(ENFOQUES_COBRANZA.length, 5);
assert.equal(new Set(ENFOQUES_COBRANZA.map(e => e.id)).size, 5);

// Dos modos de cobro (primer contacto y seguimiento), sin tocar recados.
// El selector nunca repite uno de los tres últimos enfoques.
for (const tipo of ['primer', 'seguimiento']) {
  const usados = [];
  for (let i = 0; i < 24; i++) {
    const e = elegirEnfoqueCobranza({
      tipo, semilla: 'cuenta-prueba', fecha: '2026-10-19',
      ids: ['p01', 'p08', String(i)], usados,
    });
    assert.ok(e.orden.length > 40, 'cada enfoque debe tener una instrucción útil');
    assert.ok(!usados.slice(-3).includes(e.id), 'repite un enfoque de las tres versiones anteriores');
    usados.push(e.id);
  }
  assert.ok(new Set(usados.slice(0, 6)).size >= 4, 'faltó variedad real de enfoques de cobranza');
}

// Las marcas añadidas a la palanca no se confunden con ejemplos ni sellos
// de primer contacto/seguimiento.
const palanca = 'p03.s12.@hrwj0.va.vb.vc';
assert.deepEqual(enfoquesDePalancaCobranza(palanca), ['a', 'b', 'c']);
assert.deepEqual(leerPalancaEj(palanca).ids, ['p03', 's12']);
assert.deepEqual(enfoquesDePalancaCobranza('p03.s12.@hrwj0'), []);
assert.deepEqual(enfoquesDePalancaCobranza('p03.va.vb.vc.vd'), ['b', 'c', 'd']);

console.log('OK · rotación estructural de cobranza');
