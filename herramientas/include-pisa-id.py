#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
INCLUDE PISA ID — el id que desaparece sin avisar.

POR QUÉ EXISTE
==============
El revelado del gestor no apareció NUNCA. Ni una vez, desde que entró la
pantalla de login nueva. Y no había error en ningún sitio.

  <include android:id="@+id/lgRevelado" layout="@layout/lg_revelado" />

Un android:id en la etiqueta <include> NO añade un id: PISA el de la
raíz del layout incluido. Está así, literal, en LayoutInflater:

    rInflateChildren(childParser, view, childAttrs, true);
    if (id != View.NO_ID) { view.setId(id); }

Con esa línea puesta, la raíz de lg_revelado.xml dejaba de llamarse
lgRevReveladoRoot. Y LoginAnimador.revelar() empieza justo por ahí:

    val capa = raiz.findViewById<View>(R.id.lgRevReveladoRoot)
    capa.isVisible = true          // ← null: NullPointerException

Esa excepción caía dentro de un catch(Exception) puesto para los JSON
malformados del puente, y se perdía entera: ni animación, ni cierre de
la hoja, ni aviso en pantalla. El gestor entraba siete segundos después
por el tope duro de JS y no veía nada.

Todo esto COMPILA PERFECTO. R.id.lgRevReveladoRoot existe —está
declarado con @+id en su propio XML—, así que ni el compilador ni
referencias-xml.py tienen de qué quejarse. Solo falla en el teléfono.

QUÉ COMPRUEBA
=============
Para cada <include android:id="..."> encontrado:

  1. Se abre el layout que incluye y se lee el id de su raíz.
  2. Si la raíz tiene id propio, se busca ese id en los .kt.
  3. Si algún Kotlin hace findViewById de ese id, es un FALLO: ese
     findViewById devuelve null en tiempo de ejecución.
  4. Si nadie lo usa, es un AVISO: no rompe hoy, pero es una trampa
     armada para el día que alguien lo use.

CÓMO SE CORRIGE
===============
Quitar el android:id del <include>. Casi siempre no lo usa nadie: se
escribe por costumbre, porque en cualquier otra etiqueta un id suma.

Si de verdad hace falta un id en el <include> —para moverlo, ocultarlo o
enlazarlo desde el padre— entonces el Kotlin tiene que buscar POR ESE,
no por el de la raíz, y conviene anotarlo donde se busca.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

fallos = []
avisos = []
revisados = []


def rel(p):
    return p.replace(RAIZ + '/', '')


def sin_comentarios(t):
    t = re.sub(r'<!--.*?-->', '', t, flags=re.S)
    return re.sub(r'<\?xml.*?\?>', '', t, flags=re.S)


def id_de_raiz(nombre_layout):
    """id declarado en el primer elemento de un layout, o None."""
    for x in glob(os.path.join(RAIZ,
                               'native-plugins/*/res/layout/%s.xml' % nombre_layout)):
        cuerpo = sin_comentarios(io.open(x, encoding='utf-8').read()).lstrip()
        m = re.match(r'<([A-Za-z][\w.]*)((?:[^>"]|"[^"]*")*?)/?>', cuerpo, re.S)
        if not m:
            continue
        mid = re.search(r'android:id="@\+?id/(\w+)"', m.group(2))
        return (x, mid.group(1) if mid else None)
    return (None, None)


# Todo el Kotlin junto: basta para saber si un id se usa.
kotlin = {}
for k in glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*.kt')):
    kotlin[k] = io.open(k, encoding='utf-8').read()


def quien_lo_busca(nombre_id):
    patron = re.compile(r'R\.id\.%s\b' % re.escape(nombre_id))
    return [os.path.basename(k) for k, s in kotlin.items() if patron.search(s)]


for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/res/layout/*.xml'))):
    texto = sin_comentarios(io.open(f, encoding='utf-8').read())
    for m in re.finditer(r'<include\b((?:[^>"]|"[^"]*")*?)/?>', texto, re.S):
        attrs = m.group(1)
        mid = re.search(r'android:id="@\+?id/(\w+)"', attrs)
        mlay = re.search(r'layout="@layout/(\w+)"', attrs)
        if not mid or not mlay:
            continue

        id_include = mid.group(1)
        layout = mlay.group(1)
        xml_incluido, id_raiz = id_de_raiz(layout)

        revisados.append('%-24s include id=%-20s layout=%s'
                         % (os.path.basename(f), id_include, layout))

        if xml_incluido is None:
            avisos.append('%s: incluye @layout/%s y no se encontró ese XML'
                          % (rel(f), layout))
            continue
        if id_raiz is None:
            continue

        usuarios = quien_lo_busca(id_raiz)
        if usuarios:
            fallos.append(
                '%s\n'
                '      <include android:id="@+id/%s" layout="@layout/%s" />\n'
                '      pisa el id de la raíz de %s, que se llama %s.\n'
                '      %s hace findViewById(R.id.%s) y le va a llegar NULL.\n'
                '      Corrección: quitar el android:id del <include>.'
                % (rel(f), id_include, layout,
                   os.path.basename(xml_incluido), id_raiz,
                   ' y '.join(usuarios), id_raiz))
        else:
            avisos.append(
                '%s: <include android:id="@+id/%s"> pisa %s (raíz de %s). '
                'Hoy no lo busca nadie, pero el día que alguien lo haga '
                'recibirá null.'
                % (rel(f), id_include, id_raiz, layout))


print('')
print('  ── <include> con id ──')
if revisados:
    for r in revisados:
        print('  ' + r)
else:
    print('  (ninguno)')
print('')

if avisos:
    print('AVISOS (no bloquean):')
    for a in avisos:
        print('  · ' + a)
    print('')

if fallos:
    print('✗ %d <include> que borra un id que el Kotlin busca:' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    print('')
    sys.exit(1)

print('✓ ningún <include> pisa un id en uso')
print('')
