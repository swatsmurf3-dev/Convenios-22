#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
RAÍZ DE HOJA — la altura que no se propaga.

POR QUÉ EXISTE
==============
Ha pasado DOS veces, que es el umbral de este proyecto para encodar algo.

  1. El login salía en NEGRO. Diagnosticado en campo con instrumentación:
     el contenedor (design_bottom_sheet) medía 2102px reales mientras
     lgRoot seguía en 0px con layout_height="match_parent".
  2. La intro «Victoria Centro» salía en la esquina superior izquierda y
     casi no se veía. Misma causa, otro layout.

LA CAUSA
========
BottomSheetBehavior sobrescribe onMeasureChild() para su hijo directo.
No es un ViewGroup que propague MATCH_PARENT hacia abajo: es un Behavior
de CoordinatorLayout con su propia lógica de medición, pensada para medir
el CONTENIDO real del sheet (peek height, arrastre). «Dame toda la altura
disponible» no es una pregunta que sepa contestar.

Con la raíz en 0 de alto, todo lo que lleva layout_gravity="center" se
centra dentro de una caja de nada —o sea arriba a la izquierda— y el
resto se recorta. Compila perfecto y no se ve en ninguna vista previa.

LA CORRECCIÓN, que es la misma en los dos casos
===============================================
La raíz va en wrap_content y la hoja sube el suelo con
`view.minimumHeight = alturaPantalla` en onViewCreated(). Así el árbol se
mide por su contenido real y el mínimo lo estira a pantalla completa.

QUÉ COMPRUEBA
=============
Para cada BottomSheetDialogFragment, el layout que infla en
onCreateView():

Que la raíz no sea un contenedor normal con layout_height="match_parent".

No comprueba el minimumHeight de la otra mitad de la receta: ClienteSheet
es una hoja de media pantalla a propósito y no lo quiere. Sin una frontera
limpia entre «debe llenar» y «no debe», ese aviso solo sería ruido sobre
código que funciona — y un validador que grita en falso deja de leerse.

CONTENEDORES DE SCROLL EXENTOS, y por qué: NuevoClienteSheet y
EditarClienteSheet inflan un NestedScrollView con match_parent y llevan
tiempo funcionando en campo. Miden por otro camino. Marcar código que
funciona es la forma más rápida de que un validador deje de leerse.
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

# Raíces que miden por su cuenta y no caen en la trampa.
SCROLL = ('ScrollView', 'NestedScrollView', 'RecyclerView', 'ViewPager2')


def rel(p):
    return p.replace(RAIZ + '/', '')


def raiz_de(layout):
    """(archivo, etiqueta, ancho, alto) del primer elemento del layout."""
    for x in glob(os.path.join(RAIZ, 'native-plugins/*/res/layout/%s.xml' % layout)):
        t = io.open(x, encoding='utf-8').read()
        cuerpo = re.sub(r'<!--.*?-->', '', t, flags=re.S)
        cuerpo = re.sub(r'<\?xml.*?\?>', '', cuerpo, flags=re.S)
        m = re.search(r'<([A-Za-z][\w.]*)([^>]*?)/?>', cuerpo, re.S)
        if not m:
            continue
        attrs = m.group(2)
        w = re.search(r'layout_width="([^"]+)"', attrs)
        h = re.search(r'layout_height="([^"]+)"', attrs)
        return (x, m.group(1),
                w.group(1) if w else '?',
                h.group(1) if h else '?')
    return None


for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*.kt'))):
    src = io.open(f, encoding='utf-8').read()
    if 'BottomSheetDialogFragment' not in src:
        continue
    m = re.search(r'onCreateView\b.*?R\.layout\.(\w+)', src, re.S)
    if not m:
        continue
    layout = m.group(1)
    datos = raiz_de(layout)
    if datos is None:
        avisos.append('%s: infla R.layout.%s y no se encontró el XML'
                      % (rel(f), layout))
        continue

    xml, etiqueta, ancho, alto = datos
    revisadas.append('%-24s %-18s %s x %s'
                     % (os.path.basename(f), etiqueta.split('.')[-1], ancho, alto))

    es_scroll = etiqueta.split('.')[-1] in SCROLL
    if alto == 'match_parent' and not es_scroll:
        fallos.append(
            '%s: la raíz de %s es %s con layout_height="match_parent".\n'
            '      BottomSheetBehavior no propaga esa altura: la raíz se mide en 0\n'
            '      y lo centrado se va a la esquina superior izquierda.\n'
            '      Corrección: wrap_content + view.minimumHeight en onViewCreated().'
            % (rel(f), os.path.basename(xml), etiqueta))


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
    print('✗ %d raíz(ces) que no se van a medir:' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    print('')
    sys.exit(1)
print('✓ %d hojas · todas con una raíz que sí se mide' % len(revisadas))
print('')
