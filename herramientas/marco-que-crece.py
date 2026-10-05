#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MARCO QUE CRECE — el wrap_content que no envuelve nada.

POR QUÉ EXISTE
==============
VICTORIA y CENTRO salían pegados a la esquina superior izquierda. Se
gastaron dos entregas buscándolo en el sitio equivocado —el tamaño de la
hoja— hasta que una captura de pantalla lo cerró en un vistazo: el halo,
la línea de horizonte y las barras de luz estaban perfectamente
centrados. Si esos tres están bien, el contenedor ocupa la pantalla
entera y el fallo es del bloque, no de la hoja.

El bloque era esto:

    <FrameLayout wrap_content x wrap_content layout_gravity="center">
        <LinearLayout id="lgIntroNombre" wrap x wrap />   <- el nombre
        <View id="troquelArriba" match_parent x 1.5dp />  <- el marco
        <View id="troquelAbajo"  match_parent x 1.5dp />
        <View id="troquelIzq"    1.5dp x match_parent />
        <View id="troquelDer"    1.5dp x match_parent />
    </FrameLayout>

LA CAUSA
========
FrameLayout mide a TODOS sus hijos en la primera pasada y se queda con el
mayor, incluidos los match_parent:

    measureChildWithMargins(child, widthMeasureSpec, 0, heightMeasureSpec, 0);
    maxWidth  = Math.max(maxWidth,  child.getMeasuredWidth()  + ...);
    maxHeight = Math.max(maxHeight, child.getMeasuredHeight() + ...);

Y una View suelta con una medida AT_MOST devuelve el tamaño COMPLETO que
le ofrecen — es View.getDefaultSize(), que para AT_MOST retorna specSize.

Resultado: el marco crecía hasta la pantalla entera. Su
layout_gravity="center" dejaba de significar nada —ya llenaba a su
padre— y el nombre, que no llevaba gravity propio, se iba al
TOP|START: la esquina superior izquierda. Y el troquel se dibujaba en
los bordes de la pantalla en vez de alrededor del nombre.

Compila perfecto. Ninguna vista previa lo enseña.

LA CORRECCIÓN
=============
LinearLayout sí sabe hacer esto y FrameLayout no. En su EJE TRANSVERSAL,
un hijo match_parent aporta solo sus márgenes al wrap_content
—alternativeMaxWidth en measureVertical, alternativeMaxHeight en
measureHorizontal— y después forceUniformWidth / forceUniformHeight lo
vuelven a medir contra el tamaño ya resuelto. Que es exactamente lo que
se quería.

Se anidan dos: el horizontal saca su alto del bloque de dentro y estira
las líneas verticales; el vertical saca su ancho del nombre y estira las
horizontales.

QUÉ COMPRUEBA
=============
Un FrameLayout en wrap_content con algún hijo DIRECTO en match_parent
sobre ese mismo eje.

EXENTAS las raíces de los layouts que infla una hoja: ahí el
layout_width / layout_height del XML no llega vivo a la pantalla —un
DialogFragment infla con container null— y de esas se ocupa
`raiz-de-hoja.py`. Marcar código que funciona es la forma más rápida de
que un validador deje de leerse.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

ETIQUETA = re.compile(r'<(/?)([A-Za-z][\w.]*)((?:[^>"]|"[^"]*")*?)(/?)>', re.S)

fallos = []
revisados = 0


def rel(p):
    return p.replace(RAIZ + '/', '')


def sin_comentarios(t):
    t = re.sub(r'<!--.*?-->', '', t, flags=re.S)
    return re.sub(r'<\?xml.*?\?>', '', t, flags=re.S)


# Layouts que infla un BottomSheetDialogFragment: su raíz va exenta.
raices_de_hoja = set()
for k in glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*.kt')):
    src = io.open(k, encoding='utf-8').read()
    if 'BottomSheetDialogFragment' not in src:
        continue
    # TODOS los layouts que puede inflar onCreateView, no solo el primero:
    # desde Gala (v433+) una hoja elige entre su layout Gala y el de la v432
    # con un interruptor (`if (Gala.X) R.layout.a_gala else R.layout.a`), y
    # los dos son raíz de hoja.
    for m in re.finditer(r'onCreateView\b', src):
        fin = src.find('\n    override fun ', m.end())
        cuerpo = src[m.end():fin if fin != -1 else len(src)]
        for l in re.findall(r'R\.layout\.(\w+)', cuerpo):
            raices_de_hoja.add(l)


def atributo(attrs, nombre, por_defecto='?'):
    m = re.search(r'layout_%s="([^"]+)"' % nombre, attrs)
    return m.group(1) if m else por_defecto


for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/res/layout/*.xml'))):
    nombre_layout = os.path.splitext(os.path.basename(f))[0]
    exenta_la_raiz = nombre_layout in raices_de_hoja
    texto = sin_comentarios(io.open(f, encoding='utf-8').read())

    pila = []
    for m in ETIQUETA.finditer(texto):
        cierre, tag, attrs, auto = m.groups()
        if cierre:
            if pila:
                pila.pop()
            continue

        ancho = atributo(attrs, 'width')
        alto = atributo(attrs, 'height')
        mid = re.search(r'android:id="@\+?id/(\w+)"', attrs)
        quien = mid.group(1) if mid else tag

        if pila:
            padre_tag, padre_ancho, padre_alto, padre_quien, padre_prof = pila[-1]
            if padre_tag.split('.')[-1] == 'FrameLayout':
                es_raiz_exenta = (padre_prof == 0 and exenta_la_raiz)
                if not es_raiz_exenta:
                    ejes = []
                    if padre_ancho == 'wrap_content' and ancho == 'match_parent':
                        ejes.append('ancho')
                    if padre_alto == 'wrap_content' and alto == 'match_parent':
                        ejes.append('alto')
                    if ejes:
                        fallos.append(
                            '%s\n'
                            '      %s está en wrap_content y su hijo %s en\n'
                            '      match_parent (%s). FrameLayout mide a los hijos\n'
                            '      match_parent en la primera pasada, y una View con\n'
                            '      AT_MOST devuelve el tamaño completo: el padre crece\n'
                            '      hasta lo que le ofrezcan y deja de envolver nada.\n'
                            '      Corrección: LinearLayout, que en su eje transversal\n'
                            '      no cuenta a los match_parent. Ver lg_intro.xml.'
                            % (rel(f), padre_quien, quien, ' y '.join(ejes)))

        if not auto:
            pila.append((tag, ancho, alto, quien, len(pila)))
        revisados += 1


print('')
print('  %d elementos revisados en %d layouts'
      % (revisados, len(glob(os.path.join(RAIZ, 'native-plugins/*/res/layout/*.xml')))))
print('  raíces de hoja exentas: %s' % (', '.join(sorted(raices_de_hoja)) or 'ninguna'))
print('')

if fallos:
    print('✗ %d FrameLayout que no envuelve lo que dice envolver:' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    print('')
    sys.exit(1)

print('✓ ningún wrap_content inflado por un hijo match_parent')
print('')
