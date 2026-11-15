# v520 · La agenda dice quién no tiene WhatsApp

Angel (15-nov): saber solo qué clientes no tienen WhatsApp, sin que la app lea la pantalla de WhatsApp (eso
está descartado: CLAUDE.md §12). Él comprobó en su celular que los contactos de WhatsApp salen en su app de
Contactos. Aprobó la especificación: guardar a los clientes en la agenda del teléfono, leer qué números
reconoce WhatsApp, y el que no, en rojo.

## Cómo funciona

Cuando WhatsApp (o WhatsApp Business) revisa la agenda del teléfono, por cada número que **sí** tiene WhatsApp
escribe su propio contacto. Cualquier app con permiso de contactos lo puede leer. La app:

1. Guarda a cada cliente con teléfono de 10 dígitos en la agenda **de este teléfono** (no en la cuenta de
   Google: no sube a la nube) como **«Nombre del cliente (Conv·AU)»**. Si ese número ya estaba en tu agenda, no
   crea otro.
2. Espera a que WhatsApp los revise y decide:
   - **Con WhatsApp:** WhatsApp ya tiene su contacto para alguno de sus números.
   - **Sin WhatsApp:** pasaron 15 minutos desde que se guardó, WhatsApp ya revisó a los que se guardaron con él
     (alguno de su grupo, o de uno guardado después, ya tiene su contacto de WhatsApp) y él no.
   - **Por revisar:** todavía no se puede saber. No se marca.
   - Si tu agenda no tiene **ningún** contacto de WhatsApp, WhatsApp no la está revisando: no se marca a nadie.
   - Con dos teléfonos, «Sin WhatsApp» solo si ninguno lo tiene.

## Qué cambia para el gestor

- **La primera vez que abres Clientes**, Android pregunta si Convenios puede ver y cambiar tus contactos. Di que
  sí. Se pregunta una sola vez; si dices que no, Ajustes lo dice y deja darlo después.
- **Tus clientes aparecen en tu agenda** como «Juana Pérez López (Conv·AU)». También así salen en WhatsApp.
  Los guarda de 25 en 25, sin trabar la app.
- **Abre WhatsApp una vez** después de que se guarden: así revisa la agenda. A los 15 minutos la app vuelve a
  revisar sola y la marca sale aunque tengas Clientes abierto.
- **En Clientes, el que no tiene WhatsApp sale en rojo:**
  - el renglón teñido de rojo, con una barra roja a la izquierda;
  - abajo, la etiqueta **«SIN WHATSAPP»**;
  - el botón de WhatsApp del renglón, en rojo (tocarlo abre igual).
  - El rojo gana sobre el oro de «Actualizado» y el turquesa de «Sin deuda».
- **En la ficha:** el renglón del teléfono en rojo con «SIN WHATSAPP» debajo del número, y el botón «Escribir» en
  rojo.
- **Si cambias el número de un cliente,** su contacto se cambia solo y vuelve a «por revisar»; la marca sale o se
  quita según el número nuevo.
- **En Ajustes → Este teléfono**, debajo de Permisos, la fila **«Quitar mis clientes de la agenda»** dice cómo
  va, por ejemplo: «En la agenda: 312 · Sin WhatsApp: 18 · Por revisar: 40 (abre WhatsApp una vez)». Si falta
  algo, lo dice: el permiso, «WhatsApp no ha revisado tu agenda: ábrelo una vez» o lo que falló.
  - **«Quitar»** pregunta antes, con cuántos se van, y borra solo los contactos que guardó la app (los «(Conv·AU)»
    de tu cartera). Tus otros contactos no se tocan. Las marcas «SIN WHATSAPP» se quedan como estaban.
  - Después de quitar, la app ya no los vuelve a guardar; el botón cambia a **«Volver a guardar»**.
  - Sin el permiso, el botón es **«Permitir»**. Si Android ya no lo pregunta, abre los ajustes de la app para
    prender «Contactos».

## Cómo probarlo

1. Instala el APK en el celular y abre **Clientes**. Acepta el permiso de contactos.
2. En unos segundos, Ajustes debe decir «En la agenda: N…». En tu app de Contactos deben salir los «(Conv·AU)».
3. Abre WhatsApp un momento y regresa. Espera 15 minutos y abre Clientes: los que no tienen WhatsApp, en rojo.
4. Busca a uno marcado en WhatsApp a mano para confirmar que de verdad no tiene.

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `AGENDA_WHATSAPP` (nuevo): en false, la app nunca toca la agenda ni pide el permiso, y no sale ninguna marca,
  como en la v519. El permiso queda declarado en el manifest, sin usarse.

## Cómo se comprobó

- JUnit, `AgendaWhatsAppTest` (nueva, 15 pruebas), con nombres y números inventados:
  - los 10 últimos dígitos: el JID de WhatsApp con 521 y con 52, «+52 1 (834) …», guiones, espacios; un JID que
    no es de teléfono (@lid, @g.us) u otro texto no cuenta;
  - el campo `telefono` con uno o dos números («/», «,», « y », o pegados), sin repetir;
  - leer la agenda: los contactos de WhatsApp por su cuenta, por su tipo de dato o por su SYNC1; los del gestor;
    los de la app con su marca, de esta cartera y de otra;
  - qué escribir: crear (sin repetir un número que ya está en tu agenda), cambiar el número, borrar si el número
    nuevo ya estaba en tu agenda, adoptar sin escribir los que ya estaban, borrar el repetido, volver a crear el
    que se borró a mano, nada con la cartera quitada;
  - decidir: con, sin y pendiente; la regla de los 15 minutos; la señal de la tanda (la suya o una de después;
    él solo no cuenta; un contacto de WhatsApp de otra persona no cuenta); sin ningún contacto de WhatsApp,
    nadie marcado; el que ya estaba en tu agenda cuenta como revisado; dos teléfonos; el número que cambia
    vuelve a pendiente y su marca vieja no sale;
  - «Quitar» borra solo los contactos con la marca de esta cartera; las marcas se quedan (salvo la del que
    cambió de número);
  - cuándo vuelve a revisar sola (el primero que cumple sus 15 minutos);
  - lo guardado se lee igual; los textos de la fila (ninguno vacío) y su botón en cada caso.

  Prueba en negativo: con la regla quitada, cada una de estas falla: los 15 minutos, la señal de la tanda, la
  guarda de «ningún contacto de WhatsApp», quitar solo esta cartera, dos teléfonos y el número que cambia.
- El paso nuevo del CI, corrido aquí sobre un manifest de muestra: agrega los dos permisos una sola vez, la
  segunda corrida no duplica nada, y con `READ_CONTACTS` ya puesto agrega solo `WRITE_CONTACTS` (busca el nombre
  exacto). `pasos-del-ci.py` en verde.
- `herramientas/compilar-local.py` completo **en verde** (8.2 min): los pasos del CI que corren aquí, con el paso
  nuevo del manifest y las 51 clases de pruebas JUnit (650 pruebas, ninguna falla), hasta el APK y su
  verificación. En el manifest que arma el CI quedan `READ_CONTACTS` y `WRITE_CONTACTS`; `AgendaContactos`,
  `AgendaWhatsApp` y `GalaSinWhatsApp` van en el APK.
- Validadores en verde: `balance-kotlin`, `override-en-clase`, `miembros-fuera`, `referencias-xml`,
  `referencias-kotlin`, `ciclo-de-vida`, `claves-prefs` (con su prueba negativa: lo nuevo va en `GalaEstado`, no
  en `PrefsNativas`), `silencios`, `hilos`, `sol-gala` (el rojo pasa por `Gala.tono`), `calientes` (igual que en
  la v519) y los demás de Kotlin y XML. Los 39 validadores node del CI en verde y `node --check`
  de `www/ia-mensajes.js` y `www/sw.js`.

## Límites

- **No se ha probado con WhatsApp de verdad.** Aquí no hay teléfono. Lo que se sabe de cómo escribe WhatsApp sus
  contactos (su cuenta `com.whatsapp`, el JID con el número) es lo que se conoce de Android; en el Xiaomi de
  Angel puede venir distinto. Si nunca sale nadie en rojo y Ajustes dice que WhatsApp no ha revisado la agenda
  aunque ya lo abriste, es eso: hace falta ver qué escribe WhatsApp en ese teléfono.
- WhatsApp revisa la agenda cuando quiere (al abrirlo, o cuando el sistema lo deja correr). Por eso la regla de
  los 15 minutos y la de su tanda: sin señal de que ya revisó, nadie se marca. Si WhatsApp revisara solo una
  parte de una tanda, alguno podría salir en rojo de más; se quita solo en cuanto WhatsApp le escribe su
  contacto.
- Si el cliente sale de tu cartera, su contacto «(Conv·AU)» se queda en la agenda hasta «Quitar». Si le cambias
  el nombre, el contacto conserva el de antes. No se pidió y se dejó así.
- En Hoy (la zona y la ruta del banco) el botón de WhatsApp no cambia: ahí no cabe la etiqueta, y el rojo no va
  solo.
- La marca es de **este teléfono**: otro celular del mismo gestor la sabe cuando él también guarda la agenda.
- Los contactos van en la cuenta local del teléfono, sin cuenta de Google. Si tu app de Contactos solo enseña
  los de Google, no los vas a ver ahí; WhatsApp los lee igual. En algunos teléfonos esa cuenta local se llama
  «Teléfono» o «Dispositivo».
- No hay fotos de Paparazzi nuevas: el renglón rojo, la ficha y la fila de Ajustes se armaron con las mismas
  piezas del oro (v509), pero no se revisaron en imagen.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `native-plugins/nucleo/java/…/AgendaWhatsApp.kt` | Nuevo: los números, leer la agenda, qué escribir, quién tiene WhatsApp, quitar, lo guardado y los textos de Ajustes |
| `native-plugins/nucleo/test/…/AgendaWhatsAppTest.kt` | Nuevo: 15 pruebas |
| `native-plugins/gala/java/…/AgendaContactos.kt` | Nuevo: lee y escribe la agenda en su hilo, en tandas; el permiso; «Quitar» y «Volver a guardar» |
| `native-plugins/gala/java/…/GalaSinWhatsApp.kt` | Nuevo: el rojo y la etiqueta «SIN WHATSAPP» |
| `native-plugins/gala/java/…/GalaWhatsApp.kt` | El botón de WhatsApp en rojo si no tiene WhatsApp |
| `native-plugins/gala/java/…/GalaEstado.kt` | Lo de la agenda por gestor y si ya se pidió el permiso |
| `native-plugins/gala/java/…/Gala.kt` | `AGENDA_WHATSAPP` |
| `native-plugins/cartera/java/…/CarteraGalaAdapter.kt` | El renglón en rojo con «SIN WHATSAPP», por encima del oro y del turquesa |
| `native-plugins/cartera/java/…/CarteraGala.kt` | Pide el permiso la primera vez y repinta cuando cambian las marcas |
| `native-plugins/nativesheet/java/…/FichaHojaGala.kt` | El teléfono y «Escribir» en rojo en la ficha |
| `native-plugins/ajustes/java/…/AjustesNativos.kt` | La fila «Quitar mis clientes de la agenda» y sus botones; instala la agenda |
| `native-plugins/ajustes/java/…/AjustesSheet.kt` | Pide el permiso de contactos desde Ajustes |
| `native-plugins/ajustes/java/…/AjustesGala.kt` | El ícono y los colores de la fila |
| `.github/workflows/build-apk.yml` | Paso nuevo «Declarar los permisos de contactos en el manifest» |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | Las piezas nuevas y el interruptor (61 nombres, 61 valores) |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v520 |

Esta versión **necesita APK nuevo en el celular** porque cambia Kotlin y el manifest (el Bluebird se queda como
está). Llega con el merge a `main`.
