# v448 · El ícono «El avance», la intro «La ronda» y «Convenios» en el acceso

Lo pidió Angel: el ícono y la intro no iban con el diseño nuevo, y «Conv·AU» son sus iniciales.
La app es de varios gestores y tenía que ser universal. Para la intro pidió «algo llamativo y que
impacte». Es el diseño aprobado en el lienzo «Gala · ícono e intro». La especificación cerrada está
en `PLAN-GALA.md` §20.

## Qué cambia para el gestor

- **Ícono nuevo, «El avance»:** un anillo de 12 pagos que se llena de oro, con la palomita del
  convenio cumplido, sobre negro.
  - No lleva letras ni iniciales: es de todos los gestores.
  - Debajo sigue diciendo «Convenios».
  - Con los íconos temáticos de Android 13, se ve la silueta del anillo en los colores del
    teléfono.
- **Intro nueva, «La ronda»:**
  1. Una línea de luz de oro corta la pantalla y el teléfono vibra corto.
  2. Los 12 pagos caen y encajan.
  3. El anillo se cierra con un destello y una onda de luz, y el teléfono vibra fuerte.
  4. Entra la palomita de golpe.
  5. Aparece «CONVENIOS · COBRANZA DE CAMPO» con un brillo de oro.
  6. La cámara atraviesa el anillo y entra la app.
  - Dura **2.8 s la primera vez del día** y **0.8 s** las demás veces.
  - **Tocar la salta siempre.**
- **El acceso dice «Convenios · Cobranza de campo»,** con el anillo en lugar de la «C». El pie dice
  «Convenios 2.4». El aviso de que la app se cerró también dice «Convenios».

## Interruptores

En `native-plugins/gala/java/mx/controla/convau/Gala.kt`:
- `INTRO_RONDA` en false: la intro «Victoria Centro» de antes.
- El ícono es un recurso y no se apaga con una constante. El de antes quedó entero en
  `resources/android-icons-v447/`. Para regresar, se copia encima de `resources/android-icons/`.
- Los demás, como en la v447.

## Cómo se comprobó

- `herramientas/compilar-local.py` completo, con los 62 pasos del CI: **todo en verde** en 5.1 min,
  hasta el APK y su verificación.
  - JUnit: 471 pruebas, 0 fallas, con `IntroRondaTest` (3 nuevas): cuál intro toca y que cada paso
    quepa en su tiempo.
  - **El APK armado trae el ícono nuevo:** la capa del anillo dentro del APK es idéntica (mismo MD5)
    a la del repo.
- **La intro en fotos, cuadro por cuadro** (Paparazzi, `introRonda_ronda_100ms` … `_2500ms`), en
  oscuro y en Sol:
  - la línea de luz;
  - los pagos cayendo;
  - el cierre encendido;
  - la palomita con la onda;
  - el nombre;
  - el vuelo.
- Fotos del acceso, en oscuro y en Sol.
- Las capas del ícono revisadas en las tres formas: la adaptable en círculo, la temática y la
  redonda.
- `sol-gala`, `referencias-kotlin`, `referencias-xml`, `silencios`, `hilos`, `raiz-de-hoja`,
  `ciclo-de-vida`, `cierre-diferido`, `marco-que-crece`, `include-pisa-id`, `sin-webview` y
  `balance-kotlin` en verde.

## Límites

- No se ha probado en un teléfono.
- **Las vibraciones son las del toque del sistema:** si el teléfono tiene apagada la vibración al
  tocar, la intro no vibra.
- Con las animaciones apagadas en el teléfono (accesibilidad), la intro sale quieta 0.6 s.
- Algunos lanzadores guardan el ícono viejo un rato: si no cambia al instalar, reiniciar el
  teléfono lo refresca.

## Qué cambió

| Archivo | Cambio |
|---|---|
| `PLAN-GALA.md` | §20: la especificación cerrada; Decisiones pasa a §21, con dos nuevas |
| `resources/android-icons/` | El ícono «El avance» en todas las densidades (capas, silueta y compuestos) |
| `resources/android-icons-v447/` | **Nuevo.** El ícono de antes, para regresar a él |
| `herramientas/icono-avance.py` | **Nuevo.** Genera el ícono |
| `native-plugins/nucleo/java/…/IntroRonda.kt` | **Nuevo.** El guion: los tiempos, completa o corta |
| `native-plugins/nucleo/test/…/IntroRondaTest.kt` | **Nuevo.** 3 pruebas |
| `native-plugins/login/java/…/RondaAnimador.kt` | **Nuevo.** El movimiento de la intro |
| `native-plugins/login/java/…/RondaAnillo.kt` | **Nuevo.** El anillo de 12 pagos, dibujado |
| `native-plugins/login/res/layout/lg_intro_ronda.xml` | **Nuevo.** La pantalla de la intro |
| `native-plugins/login/java/…/IntroSheet.kt` | «La ronda» con el interruptor |
| `native-plugins/login/res/layout/lg_login_gala.xml` · `LoginSheet.kt` | «Convenios» y la marca del anillo |
| `native-plugins/login/java/…/CrashReporter.kt` · `mensaje/…/MensajeSheet.kt` | «Convenios» en el aviso de cierre y al copiar |
| `native-plugins/gala/res/drawable/gala_marca_anillo.xml` | **Nuevo.** La marca en chico |
| `native-plugins/gala/java/…/GalaEstado.kt` | Qué intro toca hoy |
| `native-plugins/gala/java/…/Gala.kt` | Interruptor `INTRO_RONDA` |
| `herramientas/fotos-paparazzi/Base.kt` · `HojasFotos.kt` | Fotos cuadro por cuadro de la intro |
| `MAPA-DE-LA-APP.md` · `MIGRACION.md` | La intro, la marca, el ícono y el interruptor |
| `www/ia-mensajes.js` · `www/sw.js` | `BUILD_IA` y `CACHE` a v448 |

Esta versión **necesita APK nuevo** (es Kotlin y recursos): llega con el merge a `main`.
