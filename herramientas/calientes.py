#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CALIENTES — lo que se ejecuta por cuadro y por renglón.

POR QUÉ EXISTE
==============
Nació de un fallo real: se metió una anotación de traza dentro de
`HexDrawable.getOutline()`, que Android llama para CADA hexágono en CADA
pase de dibujo. Con doce zonas de treinta clientes eran cientos de
vueltas por cuadro, cada una construyendo un formateador de fecha y
escribiendo al log. El resultado no fue un error ni un cierre: fue una
app que respondía tarde al tacto, reportada como "se siente más lenta".

Eso no lo caza ningún validador de sintaxis ni de referencias. Y a ojo
tampoco: el código se ve perfectamente razonable, porque LO ES — solo
que en el sitio equivocado.

QUÉ MIRA
========
Métodos que Android llama muchas veces por segundo:

    onDraw · draw · dispatchDraw · getOutline · onMeasure · onLayout
    onSizeChanged · onBindViewHolder · onScrollChange · onTouchEvent

y dentro de ellos, lo que no debería construirse ahí: objetos nuevos,
búsquedas de recurso, recorridos del árbol de vistas y escrituras al
log.

NO ES UN ERROR TENER COSAS AQUÍ. A veces no hay alternativa. Por eso
esto informa y no rompe la validación: lo que pide es que sea una
decisión, marcada con CALIENTE-OK y su razón, y no un descuido.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CALIENTES = ('onDraw', 'draw', 'dispatchDraw', 'getOutline', 'onMeasure',
             'onLayout', 'onSizeChanged', 'onBindViewHolder', 'onScrollChange',
             'onTouchEvent')

CARO = [
    (r'\bPaint\s*\(', 'Paint nuevo'),
    (r'\bPath\s*\(', 'Path nuevo'),
    (r'\bRectF?\s*\(', 'Rect nuevo'),
    (r'String\.format', 'String.format'),
    (r'SimpleDateFormat', 'SimpleDateFormat'),
    (r'\bmutableListOf|\bArrayList\s*\(|\bHashMap\s*\(|\bmutableMapOf', 'colección nueva'),
    (r'ContextCompat\.getColor', 'búsqueda de color'),
    (r'findViewById', 'recorrido del árbol de vistas'),
    (r'android\.util\.Log\.[dwiev]\s*\(|(?<![\w.])Log\.[dwiev]\s*\(', 'escritura al Log'),
    (r'Traza\.anota', 'anotación de traza'),
]

hallazgos = []

for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*.kt'))):
    src = io.open(f, encoding='utf-8').read().split('\n')
    i = 0
    while i < len(src):
        m = re.search(r'\bfun\s+(\w+)\s*\(', src[i])
        if not m or m.group(1) not in CALIENTES:
            i += 1
            continue
        fun = m.group(1)
        prof, j, cuerpo = 0, i, []
        while j < len(src):
            cuerpo.append((j + 1, src[j]))
            prof += src[j].count('{') - src[j].count('}')
            if prof <= 0 and j > i:
                break
            j += 1
        for ln, l in cuerpo:
            s = l.strip()
            # Comentarios, y campos de clase (`private val x = findViewById`)
            # que se resuelven UNA vez al construir el ViewHolder.
            if s.startswith('//') or s.startswith('*') or s.startswith('/*'):
                continue
            if re.match(r'(private |internal |public )?val \w+ = .*findViewById', s):
                continue
            if 'CALIENTE-OK' in l:
                continue
            for pat, etq in CARO:
                if re.search(pat, l):
                    hallazgos.append((os.path.basename(f), fun, etq, ln))
                    break
        i = j + 1

if hallazgos:
    print('%d cosa(s) en camino caliente — revisar que sea a propósito:' % len(hallazgos))
    print()
    print('  %-24s %-18s %-30s' % ('ARCHIVO', 'MÉTODO', 'QUÉ'))
    for a, fun, etq, ln in hallazgos:
        print('  %-24s %-18s %-30s :%d' % (a, fun, etq, ln))
    print()
    print('  Si es inevitable, márcalo con CALIENTE-OK y la razón en la línea.')
else:
    print('✓ sin sorpresas en los caminos de dibujo y enlace')

# Informa, no rompe: hay casos legítimos y el juicio es humano.
sys.exit(0)
