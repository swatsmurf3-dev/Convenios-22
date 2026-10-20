// Cobertura de chips y longitudes de los argumentos del motor de cobranza.
// Sin red ni información de clientes reales.
// Ejecutar: node herramientas/argumentos-cobranza.mjs
import assert from 'node:assert/strict';
import { ARGUMENTOS_COBRANZA, EJES_COBRANZA, argumentoCobranzaPorChips } from '../netlify/lib/prompt-gestor.mjs';

assert.equal(ARGUMENTOS_COBRANZA, process.env.CONVAU_ARGUMENTOS !== 'apagado');
assert.ok(EJES_COBRANZA.cobro.length >= 5);
assert.ok(EJES_COBRANZA.dialogo.length >= 3);
assert.ok(EJES_COBRANZA.documento.length >= 3);
assert.ok(EJES_COBRANZA.comprobante.length >= 3);

if (!ARGUMENTOS_COBRANZA) {
  assert.equal(argumentoCobranzaPorChips({ forma: 'cobro' }), null);
  console.log('OK · interruptor CONVAU_ARGUMENTOS=apagado');
} else {
  let casos = 0;
  const formas = [
    ['cobro', 'visita'],
    ['cobro', 'seguimiento'],
    ['dialogo', 'dialogo'],
    ['documento', 'notificacion'],
    ['comprobante', 'visita'],
  ];
  const condiciones = [
    {},
    { nota: 'Prefiere otro día', frases: 2 },
    { oferta: 'Oferta autorizada de prueba', frases: 6 },
    { sugerido: 1250, objetivo: 'salida' },
    { cuando: { dia: 'mañana' }, tipo: 'noPuede' },
    { nota: 'No quiere visitas', lectura: { sinPaso: true, cats: ['noVisita'] } },
    { presionChip: 'alta', objetivo: 'salida' },
  ];

  for (const [forma, situacion] of formas)
    for (const presion of ['suave', 'media', 'alta'])
      for (const extension of ['corto', 'normal', 'detallado'])
        for (const solucion of ['auto', 'abono', 'plan', 'liquidacion', 'reestructura'])
          for (const condicion of condiciones) {
            const plan = argumentoCobranzaPorChips({
              forma, situacion, presion, extension, solucion, objetivo: 'hoy', ...condicion,
            }, { semilla: 'cliente-de-prueba', fecha: '2026-10-19' });
            assert.ok(plan && plan.id && plan.instrucciones.length > 120);
            assert.equal(plan.forma, forma);
            if (forma === 'dialogo') { assert.match(plan.instrucciones, /sin pedir abonos ni visitas/i); assert.doesNotMatch(plan.instrucciones, /puedes ofrecer coordinar la recepción/i); }
            if (forma === 'documento') assert.match(plan.instrucciones, /renglones fijos/i);
            if (condicion.frases === 2) assert.match(plan.instrucciones, /espacio limitado/i);
            if (extension === 'detallado' && !condicion.frases && forma === 'cobro') assert.match(plan.instrucciones, /uno o dos apoyos DIFERENTES/i);
            if (forma === 'comprobante') {
              assert.match(plan.instrucciones, /no vuelvas a cobrar/i);
              assert.doesNotMatch(plan.instrucciones, /puedes ofrecer coordinar la recepción/i);
            }
            if (condicion.lectura?.sinPaso && forma === 'cobro') assert.match(plan.instrucciones, /no ofrezcas pasar al domicilio/i);
            casos++;
          }

  const e = { forma: 'cobro', situacion: 'visita', presion: 'media', extension: 'normal', solucion: 'auto' };
  const uno = argumentoCobranzaPorChips(e, { semilla: 'X', fecha: '2026-10-19' });
  const dos = argumentoCobranzaPorChips(e, { semilla: 'X', fecha: '2026-10-19', recientes: [uno.id] });
  assert.notEqual(uno.id, dos.id, 'No debe repetir el argumento reciente');
  assert.equal(argumentoCobranzaPorChips({ forma: 'recado' }), null, 'El recado a terceros no se toca');

  console.log('OK · ' + casos + ' combinaciones de argumentos de cobranza revisadas');
}
