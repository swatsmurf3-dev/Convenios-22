// ═══════════════════════════════════════════════════════════════
// ia-nucleo-escaneo.js — los prompts de LECTURA POR FOTO, sin navegador
// ═══════════════════════════════════════════════════════════════
//
// Los tres prompts que leen una foto: la pantalla del PAX, la del
// Sistema Regional de Cobranza y una conversación de WhatsApp.
// Salieron de ia-directos.js sin cambiar una palabra.
//
// POR QUÉ IMPORTAN MÁS DE LO QUE PARECE
// No son mensajes al cliente, así que no traen riesgo legal directo.
// Pero son los que se rompen solos: el día que el PAX cambie el nombre
// de un campo o mueva una fila, el escaneo empieza a devolver datos
// equivocados — y esos datos SÍ acaban dentro de un mensaje real. Un
// monto mal leído del PAX se convierte en un monto mal escrito al
// deudor.
//
// Hasta ahora, corregir eso costaba un APK. Con el prompt aquí, el
// teléfono lo pide al servidor antes de escanear (ver `tipo:'escaneo'`
// en armar-prompt.mjs) y ajustar la lectura pasa a ser un despliegue.
//
// LA FOTO NO VIAJA AL SERVIDOR. Solo se pide el TEXTO del prompt; la
// imagen sigue yendo directo a Gemini desde el teléfono. Mandar fotos
// a través de una función que se corta a los 10 segundos habría sido
// cambiar un problema por otro peor.
//
// Y si el servidor no contesta, se usa la copia de este mismo archivo,
// que viaja en el APK. El escaneo nunca deja de funcionar.
// ═══════════════════════════════════════════════════════════════

// ── Escaneo por foto: PAX y Sistema Regional (exclusivo de este panel) ──
// ── Prompt de escaneo PAX, compartido con Mensajes Directos (ver escanearPaxDir más abajo) ──
export const PAX_SCAN_PROMPT = `Esta imagen es una foto de la pantalla de un celular mostrando la app PAX, pantalla "Resumen del cliente", que usa un gestor de cobranza en campo. Puede tener reflejos, brillo o estar tomada en ángulo — lee a través de eso.

Extrae ÚNICAMENTE estos datos, tal como aparecen literalmente en la pantalla. Sin inventar, sin calcular, sin redondear:
- nombre: el nombre completo en negritas, arriba.
- numCliente: el número de cliente (formato tipo "01-01-08624-83242").
- montoRequerido: el número junto a la palabra "Requerido" (solo dígitos, sin $ ni comas).
- diasAtraso: el número junto a "días de atraso" (solo dígitos).
- ultimoPagoMonto: el número junto a "Último pago" (solo dígitos).
- ultimoPagoFecha: la fecha junto a "Último pago", tal como aparece (ej. "04 jul. 2026").
- calidadContacto: el texto de la etiqueta junto a la ubicación (ej. "Contacto alto", "Contacto medio", "Contacto bajo").
- solucionAutorizada: si la pantalla muestra una solución, convenio u opción de pago YA AUTORIZADA por el sistema, copia AQUÍ SU NOMBRE tal cual está escrito. Los nombres que suele usar el sistema son: "Pago Sugerido", "Pago Requerido", "Compromiso de Pago", "Regularización", "Liquidación", "Reestructura", "RMD". Esa lista es solo para que los reconozcas: si la pantalla dice otro nombre, copia el que diga. Si no aparece ninguna, null.
- ofertaLiteral: si hay una solución autorizada, transcribe COMPLETO y TAL CUAL el bloque de texto que la describe — sus cifras, plazos, fechas y condiciones, con las palabras exactas de la pantalla. No la resumas, no la interpretes, no la conviertas a otro formato, no completes lo que no se alcance a leer. Si no hay, null.

Si un campo no aparece o no se alcanza a leer, usa null — NUNCA lo adivines.
CRÍTICO sobre solucionAutorizada y ofertaLiteral: lo que pongas ahí se le va a citar al cliente palabra por palabra como algo que el banco autorizó. Ante cualquier duda de lo que dice la pantalla, pon null. Un null hace que el gestor lo escriba a mano; una cifra mal leída se convierte en una promesa falsa a un deudor.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"nombre":null,"numCliente":null,"montoRequerido":null,"diasAtraso":null,"ultimoPagoMonto":null,"ultimoPagoFecha":null,"calidadContacto":null,"solucionAutorizada":null,"ofertaLiteral":null}`;

// ── Prompt de escaneo Sistema Regional, exclusivo de Mensajes Directos ──
// Bloque totalmente independiente del escaneo PAX de arriba: pantalla distinta, campos
// distintos, y su propio estado pendiente/confirmar/aplicar para no pisar nada del flujo PAX.
export const SISTEMA_SCAN_PROMPT = `Esta imagen es una foto de la pantalla de un celular o monitor mostrando el "Sistema Regional de Cobranza y Préstamo", en la sección "Información del Cliente", que usa un gestor de cobranza. Puede tener reflejos, brillo, estar tomada en ángulo, o mostrar varias ventanas — lee solo la ficha del cliente y no lo demás. Puede venir cortada o con otras cosas alrededor (barra de tareas, otras pestañas, objetos del escritorio): ignora todo eso.

Extrae ÚNICAMENTE estos datos, tal como aparecen literalmente en la pantalla. Sin inventar, sin calcular, sin redondear:
- nombre: el nombre completo del cliente, en la sección "Datos del Cliente".
- telefono: el número de "Teléfono Celular" (solo dígitos, sin espacios ni guiones).
- semanasAtraso: el número junto a "Periodo Atraso" en el historial de pedidos (solo dígitos; ese número está en semanas, no en días).
- saldoTotal: el número junto a "Saldo Total" (solo dígitos, sin $ ni comas).
- pagoSugerido: el número junto a "Pago Sugerido" (solo dígitos, sin $ ni comas; si aparece una bonificación aparte, ignórala y toma solo el monto del pago).

Si un campo no aparece o no se alcanza a leer, usa null — NUNCA lo adivines.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"nombre":null,"telefono":null,"semanasAtraso":null,"saldoTotal":null,"pagoSugerido":null}`;

export const WA_SCAN_PROMPT = `Estas imágenes son capturas de pantalla de UNA conversación de WhatsApp entre un gestor de cobranza y una persona que tiene un crédito. Si hay varias, van en orden cronológico: la primera es la más antigua.

CÓMO SABER QUIÉN ESCRIBIÓ CADA MENSAJE:
- Burbujas alineadas a la DERECHA (fondo verde o coloreado, con palomitas de enviado/entregado/leído): son del GESTOR. Usa "gestor".
- Burbujas alineadas a la IZQUIERDA (fondo gris o blanco, sin palomitas): son de la PERSONA. Usa "cliente".
La alineación manda sobre cualquier otra pista. Si de plano no puedes determinar el lado de una burbuja, omite esa burbuja.

REGLAS ESTRICTAS:
- Transcribe el texto TAL CUAL, sin corregir ortografía, sin resumir, sin traducir y sin completar lo que no alcanzas a leer.
- Devuelve los mensajes en orden cronológico: de arriba hacia abajo dentro de cada imagen, y de la primera imagen a la última.
- Si una burbuja está cortada por el borde de la imagen y no se lee completa, OMÍTELA por completo.
- Ignora horas, fechas, separadores de día, nombre del contacto, barra de estado, teclado, botones y cualquier elemento de interfaz.
- Ignora lo que no sea texto: fotos, audios, stickers, ubicaciones, documentos, llamadas y "Se eliminó este mensaje".
- Si una imagen NO es una conversación de WhatsApp (por ejemplo la lista de chats, otra app o una foto cualquiera), ignórala por completo.
- NUNCA inventes, deduzcas ni completes mensajes. Si no hay nada legible, devuelve la lista vacía.

ADEMÁS, en "contacto": el nombre que aparece en el encabezado del chat (arriba, junto a la foto). Si ahí solo hay un número de teléfono, o no se alcanza a leer, usa null. NUNCA inventes un nombre.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"contacto":null,"mensajes":[{"quien":"cliente","texto":"..."},{"quien":"gestor","texto":"..."}]}`;

// ── Prompt de escaneo PAX "Planes de pago" (v391) ────────────────────
// Pantalla DISTINTA de "Resumen del cliente" (esa es PAX_SCAN_PROMPT):
// aquí PAX muestra una tarjeta con UN plan ya calculado — Inicial,
// Semanal, Promoción, Plazo, Total — no un resumen de cuenta.
//
// Cinco campos planos, sin clasificar el plan por sus cifras: el
// nombre lo dice la pantalla ("Regularización Legendaria"), y ahí se
// queda. Un plan de una sola exhibición sale con Semanal y Plazo en 0
// —es un valor real, no un campo que no se pudo leer— y es tarea de
// quien arme el texto final (ver _formatearOfertaPax en ia-directos.js)
// no mencionar lo que esté en 0, no de este prompt.
export const PAX_PLAN_SCAN_PROMPT = `Esta imagen es una foto de la pantalla de un celular mostrando la app PAX, pantalla "Planes de pago", que usa un gestor de cobranza en campo. Muestra una tarjeta con el plan de pago que el sistema ya autorizó para un cliente. Puede tener reflejos, brillo o estar tomada en ángulo — lee a través de eso.

Extrae ÚNICAMENTE la tarjeta de plan que esté visible en este momento (si la pantalla trae varias, toma solo la que se vea completa, no las que estén cortadas por el borde). Sin inventar, sin calcular, sin redondear:
- nombrePlan: el nombre del plan tal como aparece (ej. "Regularización Legendaria"). Cópialo literal, no lo claves a una lista de opciones.
- inicial: el número junto a "Inicial" (solo dígitos, sin $ ni comas).
- semanal: el número junto a "Semanal" (solo dígitos, sin $ ni comas).
- promocion: el número junto a "Promoción" (solo dígitos, sin $ ni comas).
- plazo: el número de semanas junto a "Plazo" (solo dígitos).
- total: el número junto a "Total a pagar con el plan" (solo dígitos, sin $ ni comas).

Un valor en 0 (por ejemplo Semanal o Plazo en 0, cuando el Inicial ya cubre el total) es un dato real y se reporta tal cual — no es lo mismo que no poder leerlo. Si un campo no aparece en la pantalla o no se alcanza a leer, usa null. NUNCA lo adivines.

CRÍTICO: lo que pongas aquí se le va a citar al cliente como algo que el banco ya autorizó. Ante cualquier duda de lo que dice la pantalla, pon null en ese campo. Un null hace que el gestor lo escriba a mano; una cifra mal leída se convierte en una promesa falsa a un deudor.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"nombrePlan":null,"inicial":null,"semanal":null,"promocion":null,"plazo":null,"total":null}`;

// El alta de un cliente desde la foto del convenio, del PAX o del Sistema
// Regional (Nuevo cliente → Escanear). Vivía en ia-mensajes.js; se mudó aquí
// en la v419 para que armar-prompt lo sirva a la hoja nativa (sin JS), igual
// que los demás. Texto sin cambiar una coma.
export const ALTA_SCAN_PROMPT = `Esta imagen es UNA de estas tres cosas, y primero tienes que decidir cuál:
(A) un convenio de pago impreso de Banco Azteca,
(B) la pantalla de la app PAX con datos de un cliente,
(C) la pantalla "Cobranza y Préstamo" del Sistema Regional (SRCyC), con las secciones "Datos del Cliente", "Domicilio del Cliente", "Información del Crédito" e "Historial de Pedidos",
(D) la pantalla "Estado de Cuenta Operativo" del mismo SRCyC, con las secciones "Información del Pedido", "Información del Cliente", "Información del Crédito" e "Información de Gestión". Este es el formato MÁS COMPLETO: si la imagen es esta, prioriza sus campos.
Puede tener reflejos, brillo, estar en ángulo o fotografiada de una pantalla — lee a través de eso.

Extrae ÚNICAMENTE lo que aparezca LITERALMENTE. Sin inventar, sin calcular, sin deducir, sin redondear:
- numCliente: "ID del cliente" en el SRCyC (formato tipo 0101-08757-5796-62), o el folio de cliente/contrato en los otros formatos.
- nombre: nombre completo del titular.
- telefono: el "Telefono Celular" a 10 dígitos (solo dígitos). Si solo hay teléfono fijo, usa ese. Si el campo trae un guion o está vacío, null.
- domicilio: en el SRCyC arma UNA sola línea juntando Calle, Número Exterior, Número Interior, Colonia, Municipio, Estado y C.P., en ese orden y separados por comas. Omite las partes que digan "SN" o estén vacías. En los otros formatos, el domicilio tal como venga.
- tipo: "convenio" SOLO si el documento define explícitamente un plan con número de pagos; "ruta" solo si lo dice explícitamente. En el SRCyC, si "Plan de Pago" dice "SIN PLAN", devuelve null — no lo adivines.
- diaPago: día de la semana de pago, con inicial mayúscula: Lunes, Martes, Miércoles, Jueves, Viernes, Sábado o Domingo. Si no aparece, null.
- deudaTotal: en el SRCyC es el "Saldo Total". En un convenio impreso, el importe total del convenio. Solo dígitos.
- pagoInicial: enganche o pago inicial, solo si aparece con ese nombre. En el SRCyC normalmente NO existe: null.
- numeroPagos: cantidad de pagos pactados, solo si está impresa. En el SRCyC normalmente NO existe: null.
- cuotaSemanal: importe de CADA pago semanal pactado, solo si el documento lo dice con ese sentido. ATENCIÓN: en el SRCyC, "Pago Requerido", "Pago Sugerido", "Pago para Liquidar" y "Pago en App" NO son la cuota semanal — son otra cosa. Si solo ves esos, devuelve null.

SI LA IMAGEN ES EL "ESTADO DE CUENTA OPERATIVO" (formato D), usa exactamente estas equivalencias:
- nombre: "Cliente Titular".
- numCliente: "Cliente Único".
- telefono: "Teléfono Movil".
- diaPago: el valor de "Día de Pago" (aparece en Información del Pedido).
- numeroPagos: el valor de "Plazo" (es el número de recibos del crédito).
- cuotaSemanal: el importe de "Pago Normal". NO uses "Pago en Sucursal" ni "Pago en la App", que son variantes con descuento.
- deudaTotal: el importe de "= Saldo Original". Es el total del crédito y debe cuadrar con Plazo × Pago Normal. NO uses "Saldo Actual", "Saldo Total" ni "Saldo capital": esos son lo que resta hoy, no el total pactado.
- pagoInicial: el importe de "Enganche" (en Información de Gestión). Si trae un guion o está vacío, null.
- tipo: si "Periodo de Crédito" dice "Semanal" y hay un "Plazo" numérico, es "convenio".
- fechaInicio: la "Fecha del Primer Recibo de Crédito", en formato AAAA-MM-DD. Si viene "27/06/2026 $250.00", toma solo la fecha.

ADEMÁS, solo si la imagen es de cualquiera de los dos formatos del SRCyC, llena también estos (si no, déjalos en null):
- srcSaldoTotal, srcPagoRequerido, srcPagoSugerido, srcPagoLiquidar: los importes junto a "Saldo Total", "Pago Requerido", "Pago Sugerido" y "Pago para Liquidar" (solo dígitos, ignora la parte de "se le bonifica").
- srcPeriodoAtraso: el número de la columna "Periodo Atraso" del renglón con saldo pendiente.
- srcImporteAtraso, srcMoratorio: los importes de "Importe Atraso" y "Moratorio" del total o del renglón vigente.
- srcPlanPago: el texto junto a "Plan de Pago" (por ejemplo "SIN PLAN"), o el "Segmento de Cartera" si es el formato D.
- srcSaldoActual: el importe de "=Saldo Actual" o "= Saldo Total" (lo que resta hoy).
- srcProximoRecibo: el texto de "Fecha de Pago de su Próximo Recibo".
- srcRecibosAtrasados: el número de "Recibos Atrasados".

REGLAS ESTRICTAS:
- Si un dato NO aparece, devuélvelo null. NUNCA lo calcules a partir de los otros.
- PROHIBIDO dividir deuda entre pagos para obtener la cuota, o deuda entre cuota para obtener los pagos. Solo se transcribe lo impreso.
- Si un número está borroso y dudas de un dígito, devuelve null en vez de adivinar. Es preferible que falte a que esté mal.
- Importes sin símbolo de moneda, sin comas y sin decimales si son enteros.
- Si la imagen no es ninguno de los tres formatos, devuelve todo en null.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"formato":null,"numCliente":null,"nombre":null,"telefono":null,"domicilio":null,"tipo":null,"diaPago":null,"deudaTotal":null,"pagoInicial":null,"numeroPagos":null,"cuotaSemanal":null,"srcSaldoTotal":null,"srcPagoRequerido":null,"srcPagoSugerido":null,"srcPagoLiquidar":null,"srcPeriodoAtraso":null,"srcImporteAtraso":null,"srcMoratorio":null,"srcPlanPago":null,"srcSaldoActual":null,"srcProximoRecibo":null,"srcRecibosAtrasados":null,"fechaInicio":null}`;

// Tabla para pedirlos por nombre, que es como viajan en la petición.
export const PROMPTS_ESCANEO = {
  alta: ALTA_SCAN_PROMPT,
  pax: PAX_SCAN_PROMPT,
  sistema: SISTEMA_SCAN_PROMPT,
  chat: WA_SCAN_PROMPT,
  paxPlan: PAX_PLAN_SCAN_PROMPT,
};


// ── La escalera de Cobranza Diferenciada, y para qué sirve aquí ──────
// Los escalones que maneja PAX, de menor a mayor. Viven en este
// archivo —el que LEE la pantalla— y NO en los motores que escriben
// mensajes. Esa distinción es el punto entero:
//
//     El catálogo entra al LECTOR, nunca al REDACTOR.
//
// Sirve para que el escáner RECONOZCA el nombre que ya está escrito en
// la pantalla del PAX. No sirve para que la app proponga un escalón,
// calcule un monto ni decida qué ofrecer. PAX autoriza; el gestor
// comunica lo autorizado. Si la app pudiera elegir el escalón, acabaría
// prometiéndole a un deudor una reestructura que el banco nunca aprobó.
export const ESCALERA_PAX = [
  { v: 'sugerido',       l: 'Pago Sugerido' },
  { v: 'requerido',      l: 'Pago Requerido' },
  { v: 'compromiso',     l: 'Compromiso de Pago' },
  { v: 'regularizacion', l: 'Regularización',
    nota: 'Cubre el atraso SIN modificar las condiciones del crédito original.' },
  { v: 'liquidacion',    l: 'Liquidación',
    nota: 'Cubre el saldo total y cierra el crédito.' },
  { v: 'reestructura',   l: 'Reestructura',
    nota: 'Refinancia con condiciones nuevas. NO es empezar el crédito de cero.' },
  { v: 'rmd',            l: 'RMD' },
];
