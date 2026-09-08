#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CIERRE DIFERIDO — el dismiss() que llega tarde.

POR QUÉ EXISTE
==============
Crash capturado en campo, Android 15:

    java.lang.IllegalStateException:
      Can not perform this action after onSaveInstanceState
        at androidx.fragment.app.FragmentManager.checkStateLoss
        at androidx.fragment.app.DialogFragment.dismiss
        at mx.controla.convau.LoginSheet...revelar...
        at LoginAnimador$revelar$8$1.onAnimationEnd

Era esto:

    anim.revelar(nombreGestor) {
        onExito?.invoke()
        dismiss()            // 4,45 s DESPUÉS de programarse
    }

En esos 4,45 segundos la pantalla de Hoy se había puesto delante,
MainActivity había guardado su estado, y `commit()` sobre un
FragmentManager en ese punto lanza. La app se cierra al terminar una
animación que había ido bien.

LA REGLA
========
Un dismiss() que sale de una animación, de un post, de un postDelayed o
de un sondeo NUNCA es dismiss(): entre que se programó y que corre, la
pantalla de debajo pudo cambiar. Va `dismissAllowingStateLoss()`, que
está hecha exactamente para esto y es la que usa el resto del proyecto
—ShellNav lleva seis— por esta misma razón.

Lo que se pierde es el estado guardado de una hoja que se está
cerrando: nada.

QUÉ COMPRUEBA
=============
Un `dismiss()` a secas con alguna de estas señales de diferimiento en
las 30 líneas anteriores, dentro del mismo archivo:

    onAnimationEnd · postDelayed · .post { · Animator · ValueCallback
    onExito = { · addListener( · anim.

LO QUE NO SE MARCA. Un dismiss() dentro de un setOnClickListener es
síncrono: la Activity está delante por definición, porque el gestor
acaba de tocarla. AjustesZonasSheet, ClienteSheet y las demás cierran
así y llevan tiempo funcionando. Marcar código que funciona es la forma
más rápida de que un validador deje de leerse.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENTANA = 30

SENALES = (
    'onAnimationEnd',
    'postDelayed',
    '.post {',
    'Animator',
    'ValueCallback',
    'onExito = {',
    'addListener(',
    'anim.',            # anim.revelar { ... } / anim.intro { ... }
)

# Un toque es síncrono: si la señal más cercana es ésta, no hay riesgo.
SINCRONAS = ('setOnClickListener', 'setOnLongClickListener', 'setOnEditorActionListener')

fallos = []
revisados = 0


def rel(p):
    return p.replace(RAIZ + '/', '')


for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*.kt'))):
    lineas = io.open(f, encoding='utf-8').read().split('\n')
    for i, l in enumerate(lineas):
        sin_comentario = l.split('//')[0]
        if not re.search(r'(?<![\w.])dismiss\(\)', sin_comentario):
            continue
        if 'dismissAllowingStateLoss' in sin_comentario:
            continue
        revisados += 1

        # La señal más cercana hacia arriba decide.
        motivo = None
        sincrona = False
        for j in range(i - 1, max(-1, i - 1 - VENTANA), -1):
            previa = lineas[j].split('//')[0]
            if any(s in previa for s in SINCRONAS):
                sincrona = True
                break
            hallada = next((s for s in SENALES if s in previa), None)
            if hallada:
                motivo = hallada
                break

        if motivo and not sincrona:
            fallos.append(
                '%s:%d — dismiss() a secas dentro de algo diferido (%s en la\n'
                '      línea %d). Entre que se programa y que corre, la pantalla\n'
                '      de debajo pudo cambiar: si la Activity guardó estado,\n'
                '      commit() lanza IllegalStateException y la app se cierra.\n'
                '      Corrección: dismissAllowingStateLoss() en try/catch.'
                % (rel(f), i + 1, motivo, j + 1))


print('')
print('  %d dismiss() a secas revisados' % revisados)
print('')

if fallos:
    print('✗ %d cierre(s) diferido(s) que pueden tirar la app:' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    print('')
    sys.exit(1)

print('✓ ningún dismiss() diferido sin dismissAllowingStateLoss')
print('')
