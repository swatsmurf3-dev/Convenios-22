# Pulido de Suave · resultados y límites

Se ajustó Suave para pedir con cortesía la acción de cada plan, evitar una segunda pregunta genérica y reducir las justificaciones de oficina. La mejora es parcial: bajó la repetición de «hoy» y el sugerido conserva la acción de pago, pero aún aparecen giros de estilo que requieren revisión editorial.

## Código y comparación

- Base fija: `07299d43f9276293c83c7648d9065287a3b42e95`.
- Comparación completa: `28fe01e8a6b93f07230f26439ef56243dcb0a1ec`, 52 respuestas reales de Gemini: 26 por entorno, sin respaldo ni errores HTTP.
- Código final: `acbba1d0804fd57ff550322517cecdec66a5c117`. Último control de sugerido: diez respuestas reales, cinco por entorno, sin respaldo ni errores HTTP. La revisión aprobó **5/5 en el preview**; una conserva un aviso general de cierre.
- El último ajuste afecta únicamente a `sugerido/suave` en la matriz de 66 casos frente al código de la comparación completa. El control dirigido no sustituye una repetición de toda esa muestra.

Se fijaron ambos despliegues para cada prueba. Las URLs exactas, los clientes ficticios, la memoria y los textos completos están en cada `resultados.json`. No se envió WhatsApp ni se escribió Firebase. No se fusionó el PR ni se publicó en producción.

## Qué cambió

Cada plan recibe una pauta de Suave para su acción: horario, pago, aviso o comprobante. La pregunta genérica de disponibilidad deja de añadirse si el plan ya contiene una petición. Detallado permite terminar cuando los datos están completos, sin exigir explicar para qué sirve que el cliente conteste.

Se revisan la repetición de «hoy» en una oración, las fórmulas de invitación comercial y algunas justificaciones administrativas observadas. La reparación reconstruye el tramo conservando datos y literales, dentro del presupuesto existente. Los problemas de forma mantienen la política de entrega con aviso cuando no se corrigen.

En los planes de sugerido que piden el pago, informar la cifra u ofrecer una visita no basta. La comprobación acepta también expresiones habituales y gerundios. Las alternativas elegidas mantienen su tratamiento. Se añade una restricción de fondo contra prometer «para dejarlo al corriente» sin una oferta autorizada; no se infiere ese resultado del importe sugerido.

## Qué se observó

| Criterio, comparación completa de 26 por entorno | Antes | Preview |
|---|---:|---:|
| «hoy» dos veces dentro de una oración | 4 | 0 |
| «hoy» dos veces en el mensaje completo | 11 | 4 |
| Fórmulas de «invitarle» revisadas | 0 | 0 |
| Patrones administrativos específicos revisados | 0 | 0 |
| Revisión automática aprobada | 25/26 | 26/26 |

Los dos indicadores con cero en ambos entornos no prueban mejora en esa muestra. Las fórmulas de «invitarle» aparecieron en la primera iteración del pulido y se corrigieron antes de esta comparación. Los patrones administrativos se verificaron además mediante reproducciones locales.

La petición que había quedado en «ver si ya pudo revisar lo de la cuenta» volvió a pedir realizar el pago. En el último control, por ejemplo, `preview/4` dice:

> Estuve revisando la cuenta … para ver si tiene oportunidad de realizar su pago. Su pago sugerido es de $740.

Se conservaron $820, $740 y $1,250 según el caso; el control oculto no mostró dinero, el veto de visita se respetó, la nota mantuvo el viernes por la tarde, el acuerdo conservó su literal y el pago reportado siguió por comprobante.

## Límites que siguen visibles

`revisionOk` no certifica naturalidad ni fidelidad semántica completa. En la comparación completa quedaron cuatro avisos de forma, incluidos «nos podría», una manera indirecta de decir el día de pago y «le pido que». También hubo avisos generales de cierre. El plan de facilitar con requerido todavía puede centrarse más en la ayuda ofrecida que en una petición explícita en el cuerpo.

El último control mantiene formulaciones mejorables: `preview/1` dice «para que su cuenta pueda ponerse al corriente» y `preview/5` expresa la acción mediante «mi intención es que pueda realizarlo». No se cuentan como prueba de una voz perfecta ni se presenta la comprobación por patrones como un análisis universal del significado. No volvió la promesa directa «para dejarlo al corriente», pero la referencia condicional merece revisión editorial.

## Validación y trazabilidad

Pasaron 36 regresiones con planes y 18 con planes apagados. También las pruebas de tono, ejemplos (273), reparación, requerido, cierres, campañas, integridad de cifras, sintaxis y las matrices de 1,080 chips, 1,575 argumentos y 1,440 planes. [CI del código final](https://github.com/swatsmurf3-dev/Convenios-22/actions/runs/39398272536).

La comparación de 66 casos contra la base encontró 24 cambios, todos en tono efectivo Suave; los otros 42 quedaron idénticos. Los casos `delicado/media` y `buena/media` reciben Suave por su nota. Con el tono apagado, los 66 quedaron idénticos. El detalle está en `verificaciones.json`.

Se conservan las rondas anteriores: `../cobranza-20261020-suave/` (50 textos auditables; su LEEME explica los dos ausentes del resumen), `../cobranza-20261020-suave-r2/` (52), `../cobranza-20261020-suave-r3/` (52) y `../cobranza-20261020-suave-r4/` (10, con un fallo). La primera repetición de sugerido aprobó 4/5: «realizando» no se reconocía como petición. Se corrigió ese falso positivo y se conservó el resultado fallido. No se descartan las salidas que motivaron los cambios.

Para repetir el último control: `CONVAU_EVAL_PERFIL=suave CONVAU_EVAL_CASOS=suave_sugerido CONVAU_EVAL_BASE_ID=antes CONVAU_PRODUCCION_URL=<base fija> CONVAU_PREVIEW_URL=<preview fijo> CONVAU_EVAL_SALIDA=<carpeta nueva> node herramientas/evaluacion-real-cobranza.mjs --gemini`. Sin `CONVAU_EVAL_CASOS` se ejecutan los 26 casos por entorno.
