# v500 · «Cifras nuevas» en Clientes, por zona

Angel (9-nov), después de cargar las cifras del PDF «Iniciales Sem 46»: «Hay forma para ver o saber que clientes
son los actualizados en la app» y luego «Puedes hacer ese filtro en la app pero que también este separado por
zonas». Aprobó la especificación («Sí, hazlo así»). Está en `PLAN-GALA.md` §49.

## Qué pasaba

- Después de una carga de cifras del banco (archivos o PDF), la app no decía a quién le habían cambiado. Había que
  abrir ficha por ficha o fijarse renglón por renglón en «hace N d».

## Qué cambia para el gestor

**En Clientes, al final de la fila de filtros, un botón nuevo: «Cifras nuevas»**, con su número como los demás.
- Junta a los clientes cuyas cifras del banco (pago requerido o días de atraso) son de **hoy, ayer o anteayer**.
- La lista va **por zona**, como «Para volver a escribir» y «Pagan hoy».
- Cada renglón dice de cuándo son: «Datos del 8 nov · ayer» («· hoy», «· hace 2 días»). TalkBack lee «Cifras del
  banco: datos del 8 nov · ayer».
- No entran los liquidados ni los que tienen «Sin deuda» vigente (lo del banco ya no es lo que deben), ni los que
  no traen fecha en sus cifras (no se sabe si son nuevas).
- La fecha que cuenta es la de las cifras (`fechaDato`, si no `pagoFecha`), la misma que da «hace N días» en el
  renglón y en la ficha. Las que captura el gestor en la hoja Mensaje también cuentan desde ese día.
- Sin nadie: «Nadie con cifras nuevas · Aquí salen los clientes con cifras del banco de hoy, ayer o anteayer.»

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `CIFRAS_NUEVAS` (nuevo): en false, la fila de filtros de la v499, sin «Cifras nuevas».

## Cómo se comprobó

- JUnit:
  - `FichaConsultaTest.lasCifrasNuevas`: de hoy, ayer y anteayer sí; de hace 3 días no; `fechaDato` manda sobre `pagoFecha`; sin fecha no; solo los días de atraso sí; con fecha
    pero sin requerido ni días (solo el sugerido) no; la nota «Datos del … · hoy / ayer / hace 2 días».
  - `ClientesGalaTest.cifrasNuevas`: el filtro junta solo a los marcados, por zona («Centro», «Mainero»,
    «Sin zona»), en el orden de siempre dentro de cada zona, con su cuenta en el botón; buscando, sin cabeceras de
    zona; el texto de vacío.
- `herramientas/compilar-local.py` completo **en verde** (7.1 min): los pasos del CI que corren aquí, con las pruebas JUnit, hasta el
  APK y su verificación.
- Validadores en verde y `node --check`.

## Límites

- «Nuevas» es por fecha, no por cambio: si el banco trae la misma cifra con fecha nueva, el cliente entra igual.
- Al cuarto día salen solos del filtro; no hay que quitarlos.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/gala/java/…/Gala.kt` | `CIFRAS_NUEVAS` |
| `native-plugins/nucleo/java/…/FichaConsulta.kt` | `CIFRAS_NUEVAS_DIAS`, `cifrasNuevas`, `notaCifrasNuevas` |
| `native-plugins/nucleo/java/…/ClientesGala.kt` | `Filtro.CIFRAS_NUEVAS`, `Criterios.cifrasNuevas`, por zona, los textos de vacío |
| `native-plugins/cartera/java/…/CarteraGala.kt` | `crudoDe` compartido, `cifrasNuevasDe`, la nota del renglón y el botón con su interruptor |
| `native-plugins/nucleo/test/…/FichaConsultaTest.kt` · `ClientesGalaTest.kt` | Las pruebas de arriba |
| `PLAN-GALA.md` | §49: la especificación |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | El filtro, las funciones nuevas y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v500 |

Esta versión **necesita APK nuevo** porque cambia Kotlin. Llega con el merge a `main`.
