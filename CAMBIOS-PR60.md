# PR #60 · Correcciones de variedad en cobranza

El generador podía eliminar las peticiones del mensaje anterior antes de compararlas, imponer dos órdenes contradictorios al cuerpo y volver a pedir comprobante desde las instrucciones de Detallado. Además, el selector evitaba tres planes anteriores mientras la memoria de la aplicación solo conservaba dos vueltas.

## Comportamiento corregido

- Las cláusulas de comprobante y pago siguen disponibles para detectar repetición. El saludo, la presentación, la despedida y la oferta domiciliaria fija mantienen su tratamiento propio.
- La generación recibe la redacción anterior también al pedir otra versión de un primer contacto. Se aclara que puede ser un borrador, sin atribuir envío ni respuesta.
- El plan define el orden del cuerpo libre y el tono conserva su firmeza. Ofertas, sugeridos, acuerdos, fechas y situaciones con secuencia propia mantienen sus restricciones.
- Una sola decisión del plan gobierna si corresponde pedir comprobante. Detallado y los apoyos del argumento respetan esa decisión.
- La palanca `gestor-gestion:` acumula los tres planes recientes. Lee el formato anterior y el acumulado sin duplicar el solapamiento de dos vueltas. No cambia el formato general de memoria de la app ni las rutas de negociación o recados.
- Las ofertas de regularización también se excluyen del plan libre cuando requieren la secuencia de campaña.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `netlify/lib/prompt-gestor.mjs` | Comparación del cuerpo, referencia al borrador, prioridad del plan y Detallado coherente. |
| `netlify/lib/estrategias-cobranza.mjs` | Historial acumulado, decisión de comprobante y exclusión de campañas. |
| `herramientas/regresion-variedad-cobranza.mjs` | Reproducciones con el ensamblador y almacenamiento reales, incluidos contratos de importes y veto de visita. |
| `herramientas/tono-presion.mjs` | Comprueba la firmeza con orden libre y conserva controles de los órdenes específicos. |
| `herramientas/ejemplos-angel.mjs` | Comprueba la conservación de las peticiones anteriores y la nueva referencia neutral a borradores. |
| `herramientas/campana-v478.mjs` y `herramientas/campana-v481.mjs` | Aíslan los interruptores de la comparación histórica y comprueban que el caso sin oferta respete su decisión de comprobante. |
| `herramientas/cobranza-netlify-real.mjs` | Cinco generaciones con memoria acotada y borrador anterior; exige Gemini real y revisión aprobada, rechaza cuerpos normalizados idénticos y reporta similitud del cuerpo. |
| `.github/workflows/pruebas-cobranza.yml` | Ejecuta las regresiones en PRs; amplía las rutas vigiladas. El sondeo manual acepta URL de preview y su fallo ya no se ignora. |

## Validación

Las nuevas regresiones detectaron fallos antes de corregir el código. Se comprobó la rotación mediante `palancasConVueltaIA` y `palancasDesdeIA`, con doce generaciones por combinación de tono y extensión.

Pasaron localmente las matrices de 1,080 combinaciones de chips, 1,575 combinaciones de argumentos y 1,440 planes; también las pruebas de presión, requerido, ejemplos, integridad de cifras, cierre y reparación. Las regresiones del cuerpo y contratos se comprueban además con `CONVAU_GESTIONES=apagado`.

No se modificó `www/` ni Kotlin. Este ajuste de servidor no constituye una nueva versión del APK. El interruptor `CONVAU_GESTIONES=apagado` desactiva los planes; las correcciones del comparador de mensajes anteriores permanecen.

## Evaluación real pendiente antes de integrar

Ejecutar el workflow manual contra el Deploy Preview del PR. El sondeo exige cinco respuestas de Gemini, sin respaldo del banco ni cuerpos normalizados idénticos. La similitud se informa sin imponer un umbral arbitrario. Estas comprobaciones no sustituyen la revisión humana de los argumentos y la naturalidad, ni demuestran por sí solas una mejora frente a producción.

La actualización se mantiene en el PR; no fusiona ni publica en producción.
