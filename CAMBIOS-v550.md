# v550 · «Generar resumen» con tu prompt para ChatGPT

Angel (7-dic), con su prompt: «Mejor este, haz merge cuando acabes».

Lo que quería era «una opción como la de generar resumen, que mande todos esos datos … y un prompt o instrucciones para
el mensaje», para pegarlo en ChatGPT cliente por cliente. Probó su prompt con la ficha que ya copia «Generar resumen», y
lo que salió fue «mucho mejor, más visual más atractivo». Después lo comparó con un prompt más largo y se quedó con el
suyo.

Se hizo como v549, pero mientras se compilaba entró a `main` la v549 (la caja de la oferta solo toma la regularización,
#124): sale como v550, con lo de la v549.

## Qué cambia para el gestor

**1. «Generar resumen» copia tu prompt y, abajo, la ficha del cliente.**
- Pegas todo en un chat nuevo de ChatGPT y te escribe el mensaje.
- Para el siguiente cliente: su resumen en otro chat nuevo. Así no se mezclan.
- Esto es lo que queda copiado:

  ```
  Actúa como Ángel, gestor de cobranza de Banco Azteca en México. Redacta mensajes de WhatsApp que busquen despertar interés y avanzar hacia una decisión de pago.

  Al recibir una ficha de cliente:

  1. Identifícate desde el inicio como gestor de cobranza de Banco Azteca.
  … (tus 11 reglas)
  11. Finaliza con una propuesta comercial concreta que facilite avanzar hacia la aplicación de la campaña.

  Entrega exclusivamente el mensaje terminado, listo para copiar y pegar en WhatsApp. Evita las plantillas repetitivas y adapta el argumento a cada cuenta.

  Ficha del cliente:
  JUAN CARLOS MENDEZ ORTIZ
  Número de cliente: #01-00-01234-0000001
  Días de atraso: 23
  Pago sugerido: $1,339
  Pago requerido: $971
  Campaña: Regularizacion Legendaria · Total $1,033 · Inicial $1,033 · 0 semanas
  ```

**2. Tu prompt va tal cual lo escribiste.**
- No se le cambió ni una palabra. Una prueba lo compara letra por letra.
- La regla 4 le pide a ChatGPT hacer la resta, y ChatGPT no pasa por la revisión de la app: revisa las cifras antes de
  mandar el mensaje.

**3. La ficha es la misma de la v504.**
- Los mismos renglones y de donde mismo: lo que acaba de leer el Bluebird manda; si no, lo del cliente.
- Nunca va el teléfono.

**4. Al copiar, la ficha avisa** «Resumen copiado con tu prompt: pégalo en un chat nuevo de ChatGPT.». El botón sigue
diciendo «Generar resumen».

**5. Solo en tus cuentas** (la tuya y la de pruebas), porque el prompt dice «Ángel». Los demás gestores siguen
copiando solo la ficha, como antes.

**6. Solo hay que instalarla en el celular.** Trae también la v549, que tampoco pide nada del Bluebird: sigue con el
lector v546.

## Interruptor

`Gala.RESUMEN_CON_PROMPT` (`true`). En `false`, el resumen de la v504 para todos, sin prompt.

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `ResumenCliente` (nucleo) | • `PROMPT`: el texto de Angel, un renglón por elemento.<br>• `GESTORES_CON_PROMPT` (`angel`, `angeldos`) y `conPrompt(gestor)`, sin importar mayúsculas ni espacios.<br>• `paraChatGpt(resumen)`: el prompt, un renglón en blanco, «Ficha del cliente:» y el resumen.<br>• `aCopiar`, `copiado` y `leerBoton`: con prompt o sin él.<br>• `texto()` no cambia |
| `FichaLecturaGala` (nativesheet) | Con `Gala.RESUMEN_CON_PROMPT` y el gestor activo en `GESTORES_CON_PROMPT`, copia el texto con el prompt, avisa con su texto y TalkBack lee que el botón copia el prompt |

## Cómo se comprobó

**El prompt, letra por letra:** el `PROMPT` de Kotlin, armado renglón por renglón, es idéntico al texto que mandó Angel
(17 renglones, 1,194 caracteres).

**JUnit:** 795 pruebas en 63 clases, sin fallas (`testReleaseUnitTest`, el paso del CI, en 117 s), ya con las de la
v549.
`ResumenClienteTest` corre 8, 2 de ellas nuevas:
- `conElPromptParaChatGpt`: el texto es el prompt, un renglón en blanco, «Ficha del cliente:» y el resumen igual que sin
  prompt. Revisa el principio del prompt, sus 11 reglas en su orden (la 4 y la 8 completas), el último renglón, la ficha
  completa abajo y que el teléfono no va.
- `elPromptSoloEnLasCuentasDeAngel`: `angel`, ` Angel ` y `angeldos` sí; `garcia`, `romero`, `camacho`, vacío y `null`
  no. Sin prompt se copia el resumen de la v504 tal cual. El aviso y lo que lee TalkBack, con prompt y sin él.
- `losTextos`, con los textos nuevos.

**Los validadores sueltos:** `balance-kotlin.py` sobre los 4 `.kt` que cambiaron; `silencios.py`, `hilos.py`,
`referencias-kotlin.py`, `referencias-xml.py`, `ciclo-de-vida.py`, `claves-prefs.py`, `cierre-diferido.py`,
`miembros-fuera.py`, `override-en-clase.py`, `sol-gala.py`, `include-pisa-id.py`, `marco-que-crece.py`, `raiz-de-hoja.py`,
`vistas-de-textura.py`, `prestamos-kotlin.py`, `conexiones-mensaje.py` y `calientes.py`, en verde; `node --check` de
`www/ia-mensajes.js` y `www/sw.js`.

**`herramientas/compilar-local.py`:** todo en verde en 7.6 min, sobre `main` con la v549 ya integrada.
- Pasan las 795 pruebas de Kotlin en `testReleaseUnitTest`, sin fallas: las 793 de `main` (v549) y 2 nuevas.
- En el APK, `aapt2` confirma `versionName='v550'` sin `application-debuggable`.
- `apksigner` da la huella SHA-256 de siempre, la del keystore del repo (`db692ae7…3b108`).
- En el dex van el prompt («No confundas regularización con liquidación.»), «Ficha del cliente:», el aviso al copiar
  y `angeldos`.
- Los 300 archivos de código que compiló (271 de Kotlin, con sus pruebas, y 29 de `www/`) son idénticos, byte por
  byte, a los del commit.
- Maven Central le contestaba «429» (demasiadas peticiones) a este entorno: aquí Gradle bajó las librerías de su espejo
  en Google, con un ajuste de esta máquina que no va en el repo. En GitHub no cambia nada.

**Pruebas negativas:** cada cambio roto por separado, sobre la copia de la compilación, con `ResumenClienteTest`.

| Cambio roto | Qué pasa |
|---|---|
| Ninguno | Pasan las 8 |
| La regla 4 dice «usa la diferencia» en vez de «calcula exactamente la diferencia» | Falla `conElPromptParaChatGpt` |
| Sin `angeldos` | Falla `elPromptSoloEnLasCuentasDeAngel` |
| Sin el renglón en blanco antes de «Ficha del cliente:» | Falla `conElPromptParaChatGpt` |
| El prompt para todos los gestores | Falla `elPromptSoloEnLasCuentasDeAngel` |

**Lo que no se pudo probar aquí:** el portapapeles del celular y ChatGPT de verdad. Con la v550 en el celular:
1. abre la ficha de un cliente y toca «Generar resumen»: avisa «Resumen copiado con tu prompt…»;
2. pégalo en un chat nuevo de ChatGPT: arriba tu prompt, abajo «Ficha del cliente:» con sus renglones;
3. antes de mandar el mensaje, revisa sus cifras (la resta de la regla 4 la hace ChatGPT).

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/ResumenCliente.kt` | `PROMPT`, `GESTORES_CON_PROMPT`, `ENCABEZADO_FICHA`, `conPrompt`, `paraChatGpt`, `aCopiar`, `copiado`, `leerBoton` y sus dos textos |
| `native-plugins/nucleo/test/…/ResumenClienteTest.kt` | `conElPromptParaChatGpt` y `elPromptSoloEnLasCuentasDeAngel` (nuevas); `losTextos` con los textos nuevos |
| `native-plugins/nativesheet/java/…/FichaLecturaGala.kt` | Copia con el prompt en las cuentas de Angel; el aviso y lo que lee TalkBack |
| `native-plugins/gala/java/…/Gala.kt` | `RESUMEN_CON_PROMPT` |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v550 |
| `PLAN-GALA.md` | §51: la v550 |
| `MAPA-DE-LA-APP.md` | La fila de «Generar resumen» y el interruptor, con lo que hace en `false` |
| `CLAUDE.md` | §11: el prompt de «Generar resumen» es el de Angel y va tal cual |
| `CAMBIOS-v550.md` | Este archivo |
