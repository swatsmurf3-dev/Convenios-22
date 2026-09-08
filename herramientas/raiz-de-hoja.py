#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
RAÍZ DE HOJA — la altura que no se propaga.

═══ LO QUE ESTE VALIDADOR CREÍA, Y ERA FALSO ═══════════════════════════

La primera versión de este archivo exigía que la raíz de todo layout
inflado por un BottomSheetDialogFragment fuera wrap_content, nunca
match_parent. Esa regla salió de dos fallos reales:

  1. El login salía en NEGRO.
  2. La intro «Victoria Centro» salía en la esquina superior izquierda.

Se corrigió lg_intro.xml a wrap_content siguiendo la regla — y el
síntoma salió IDÉNTICO, sin mover un pixel. Ese ciclo perdido es lo que
enseñó por qué:

  EL ANCHO Y EL ALTO DE LA RAÍZ DEL XML NO LLEGAN VIVOS A LA PANTALLA.

    1. Un DialogFragment infla con `container == null`.
    2. LayoutInflater solo llama a setLayoutParams() cuando hay root.
       Sin root, la vista sale con layoutParams EN NULL y los
       layout_width / layout_height del XML se pierden ahí mismo.
    3. BottomSheetDialog.setContentView(view) hace
       `bottomSheet.addView(view)`, y ViewGroup.addView con params nulos
       usa generateDefaultLayoutParams() — que en FrameLayout es
       MATCH_PARENT × MATCH_PARENT.

O sea que la raíz acaba en match_parent SIEMPRE. Escribir wrap_content
ahí no arregla nada y escribir match_parent no rompe nada: es una línea
inerte. Un validador que exige algo inerte hace perder ciclos, que es
justo lo que pasó.

═══ DÓNDE ESTÁ LA PALANCA DE VERDAD ════════════════════════════════════

En `design_bottom_sheet`, el hijo directo del CoordinatorLayout, que
nace en wrap_content. Mientras siga en wrap_content, su medida es
AT_MOST y lo que baja a la raíz es AT_MOST. Puesto en MATCH_PARENT desde
onStart(), su medida pasa a EXACTLY y esa sí baja entera.

Y no vale con `minimumHeight`: un mínimo lo recorta después el
resolveSizeAndState() del padre si el padre midió corto. Es un suelo,
no una medida.

═══ QUÉ COMPRUEBA AHORA ════════════════════════════════════════════════

FALLO — una hoja cuyo layout NO TIENE ALTURA PROPIA y que no fija el
tamaño en código. Un layout sin altura propia es aquel cuyos hijos
directos son todos match_parent: no hay nada dentro que mida, así que
depende por completo de lo que le dé el padre. Ésa es exactamente la
forma de lg_intro.xml y exactamente el fallo que se pagó dos veces.

AVISO — una hoja que fija `minimumHeight` y no toca design_bottom_sheet.
Funciona mientras su contenido sea alto; el día que no lo sea, se queda
corta sin decirlo.

LO QUE NO SE MARCA. Las hojas con contenido real —ClienteSheet, HoySheet,
NuevoClienteSheet, AjustesZonasSheet— miden por su contenido y llevan
tiempo funcionando en campo. Marcar código que funciona es la forma más
rápida de que un validador deje de leerse.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

fallos = []
avisos = []
revisadas = []


def rel(p):
    return p.replace(RAIZ + '/', '')


def sin_comentarios(t):
    t = re.sub(r'<!--.*?-->', '', t, flags=re.S)
    return re.sub(r'<\?xml.*?\?>', '', t, flags=re.S)


ETIQUETA = re.compile(r'<(/?)([A-Za-z][\w.]*)((?:[^>"]|"[^"]*")*?)(/?)>', re.S)


def analiza(nombre_layout):
    """(archivo, etiqueta_raiz, alto_raiz, [(tag, alto) de hijos directos])."""
    for x in glob(os.path.join(RAIZ,
                               'native-plugins/*/res/layout/%s.xml' % nombre_layout)):
        cuerpo = sin_comentarios(io.open(x, encoding='utf-8').read())
        prof = 0
        etiqueta_raiz = None
        alto_raiz = '?'
        hijos = []
        for m in ETIQUETA.finditer(cuerpo):
            cierre, tag, attrs, auto = m.groups()
            if cierre:
                prof -= 1
                continue
            alto = re.search(r'layout_height="([^"]+)"', attrs)
            alto = alto.group(1) if alto else '?'
            if prof == 0 and etiqueta_raiz is None:
                etiqueta_raiz = tag
                alto_raiz = alto
            elif prof == 1:
                hijos.append((tag, alto))
            if not auto:
                prof += 1
        return (x, etiqueta_raiz, alto_raiz, hijos)
    return (None, None, None, None)


for f in sorted(glob(os.path.join(RAIZ,
                                  'native-plugins/*/java/mx/controla/convau/*.kt'))):
    src = io.open(f, encoding='utf-8').read()
    if 'BottomSheetDialogFragment' not in src:
        continue
    m = re.search(r'onCreateView\b.*?R\.layout\.(\w+)', src, re.S)
    if not m:
        continue
    layout = m.group(1)

    xml, etiqueta, alto_raiz, hijos = analiza(layout)
    if xml is None:
        avisos.append('%s: infla R.layout.%s y no se encontró el XML'
                      % (rel(f), layout))
        continue

    # ¿Fija el tamaño donde de verdad se puede fijar?
    toca_hoja = 'design_bottom_sheet' in src
    fija_alto = bool(re.search(
        r'\.height\s*=\s*(ViewGroup\.LayoutParams\.)?MATCH_PARENT', src))
    solo_minimo = ('minimumHeight' in src) and not (toca_hoja and fija_alto)

    # Un layout sin altura propia: todos sus hijos directos son
    # match_parent, así que no hay nada dentro que mida.
    sin_altura_propia = bool(hijos) and all(h == 'match_parent' for _, h in hijos)

    revisadas.append(
        '%-24s %-16s raíz=%-13s hijos=%-2d %s'
        % (os.path.basename(f), layout, alto_raiz, len(hijos),
           'SIN altura propia' if sin_altura_propia else 'mide por su contenido'))

    if sin_altura_propia and not (toca_hoja and fija_alto):
        fallos.append(
            '%s infla %s, que NO TIENE ALTURA PROPIA\n'
            '      (sus %d hijos directos son todos match_parent), y no fija\n'
            '      el tamaño en código. Se mide por lo que le dé el padre, y\n'
            '      el padre —design_bottom_sheet— nace en wrap_content: la\n'
            '      hoja se queda corta y lo centrado se va a una esquina.\n'
            '      Corrección: en onStart(), poner el alto de\n'
            '      design_bottom_sheet en MATCH_PARENT. Ver IntroSheet.kt.'
            % (rel(f), os.path.basename(xml), len(hijos)))
    elif solo_minimo:
        avisos.append(
            '%s fija minimumHeight y no toca design_bottom_sheet. Un mínimo '
            'es un suelo, no una medida: si el padre mide corto, '
            'resolveSizeAndState lo recorta igual.' % rel(f))

    if alto_raiz == 'wrap_content':
        avisos.append(
            '%s: la raíz de %s está en wrap_content. No hace daño —esa línea '
            'es inerte cuando la infla una hoja— pero tampoco protege de '
            'nada. Ver la cabecera de este validador.'
            % (rel(f), os.path.basename(xml)))


print('')
print('  ── raíz de cada hoja ──')
for r in revisadas:
    print('  ' + r)
print('')

if avisos:
    print('AVISOS (revisar, no bloquean):')
    for a in avisos:
        print('  · ' + a)
    print('')

if fallos:
    print('✗ %d hoja(s) que no se van a medir:' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    print('')
    sys.exit(1)

print('✓ %d hojas · ninguna depende de una medida que no le va a llegar'
      % len(revisadas))
print('')
