#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SILENCIOS — el validador que faltaba.

POR QUÉ EXISTE
==============
Los otros cuatro validadores buscan lo que NO COMPILA o NO PARSEA. Este
busca lo que compila perfectamente y luego, en la calle, no hace nada.

Es la clase de fallo más cara de esta app: un botón que no responde no
deja reporte de crash, no sale en ningún log, y se reporta como "a veces
falla". Tres revisiones a mano encontraron seis, cuatro y siete casos
respectivamente — o sea que revisar a mano no escala. Esto sí.

QUÉ BUSCA
=========
  1. notifyListeners() sin hasListeners()  — emitir a ciegas: si JS no
     registró ese evento, el botón no hace nada y nadie se entera.
  2. @PluginMethod con caminos que no resuelven ni rechazan — deja la
     promesa de JS colgada para siempre.
  3. alert() / confirm() / prompt() del navegador — invisibles bajo una
     Activity nativa Y bloquean el hilo de JS mientras esperan un toque
     que nadie puede dar.
  4. mostrarUnaSola() cuyo resultado se ignora — la hoja puede no
     mostrarse y el llamador sigue como si nada.
  5. window.open() hacia wa.me — abre una pestaña dentro del WebView,
     que está debajo de todo.

Se ejecuta antes de cada entrega, junto a los otros cuatro.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fallos = []
avisos = []


def kt():
    return sorted(glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*.kt')))


def rel(p):
    return p.replace(RAIZ + '/', '')


# ── 1 · emisiones a ciegas ────────────────────────────────────────────
for f in kt():
    if 'Plugin' not in os.path.basename(f):
        continue
    s = io.open(f, encoding='utf-8').read()
    n = len(re.findall(r'notifyListeners\(', s))
    if n and 'hasListeners' not in s:
        fallos.append('%s: %d notifyListeners() sin comprobar oyentes' % (rel(f), n))


def _resuelve(src, nombre):
    """¿La función `nombre` de este archivo resuelve o rechaza la llamada?

    Sirve para seguir una delegación de un solo salto: el @PluginMethod
    que únicamente se repone al hilo principal, y la función privada que
    hace el trabajo de verdad y sí cierra la promesa.
    """
    for i, l in enumerate(src):
        if not re.search(r'fun %s\s*\(' % re.escape(nombre), l):
            continue
        prof, k, cuerpo = 0, i, []
        while k < len(src):
            cuerpo.append(src[k])
            prof += src[k].count('{') - src[k].count('}')
            if prof <= 0 and k > i:
                break
            k += 1
        if re.search(r'call\.(resolve|reject)', '\n'.join(cuerpo)):
            return True
    return False


# ── 2 · promesas que nunca se resuelven ───────────────────────────────
for f in kt():
    src = io.open(f, encoding='utf-8').read().split('\n')
    for i, l in enumerate(src):
        limpio = l.strip()
        if '@PluginMethod' not in l:
            continue
        if limpio.startswith('*') or limpio.startswith('//') or limpio.startswith('/*'):
            continue   # citado en un comentario, no es una anotación
        j = i + 1
        while j < len(src) and ' fun ' not in src[j]:
            j += 1
        if j >= len(src):
            continue
        nom = re.search(r'fun (\w+)', src[j])
        prof, k, cuerpo = 0, j, []
        while k < len(src):
            cuerpo.append(src[k])
            prof += src[k].count('{') - src[k].count('}')
            if prof <= 0 and k > j:
                break
            k += 1
        txt = '\n'.join(cuerpo)
        # SE SIGUE LA DELEGACIÓN, UN NIVEL.
        #
        # Un @PluginMethod que solo se repone al hilo principal
        # —enPrincipal { hacerloEnPrincipal(call) }— no resuelve nada
        # por sí mismo, y sin esto salía marcado como mudo cuando en
        # realidad la promesa se cierra en la función de al lado.
        #
        # Se sigue la llamada en vez de exentarla: si la función
        # delegada tampoco resuelve, esto lo sigue cazando.
        if not re.search(r'call\.(resolve|reject)', txt):
            for llamada in re.findall(r'(\w+)\(call\)', txt):
                if _resuelve(src, llamada):
                    txt += '\ncall.resolve()   // delegado en ' + llamada
                    break
        if not re.search(r'call\.(resolve|reject)', txt):
            fallos.append('%s: %s() nunca resuelve ni rechaza la llamada'
                          % (rel(f), nom.group(1) if nom else '?'))


# ── 3 · diálogos que bloquean el hilo de JS ───────────────────────────
JS = sorted(glob(os.path.join(RAIZ, 'www/*.js')))
for f in JS + [os.path.join(RAIZ, 'www/index.html')]:
    s = io.open(f, encoding='utf-8').read().split('\n')
    dentro_comentario = False
    for i, l in enumerate(s):
        limpio = l.strip()
        if (limpio.startswith('//') or limpio.startswith('*')
                or limpio.startswith('/*') or limpio.startswith('/**')):
            continue
        # `alert` ya NO se lista: desde la v239 window.alert está
        # reemplazado por la franja de Android, así que llamarlo es
        # seguro venga de donde venga. `confirm` y `prompt` devuelven un
        # valor al momento, no se pueden reemplazar, y siguen
        # bloqueando el hilo — esos sí.
        for fn in ('confirm', 'prompt'):
            for m in re.finditer(r'(?<![.\w])' + fn + r'\(', l):
                # la definición del reemplazo y el respaldo del navegador
                # son legítimos: se marcan con este comentario.
                # La marca puede ir en la línea o en el comentario justo
                # encima: hay casos legítimos con explicación larga.
                previa = s[i - 1] if i > 0 else ''
                previa2 = s[i - 2] if i > 1 else ''
                if ('SILENCIOS-OK' in l or 'SILENCIOS-OK' in previa
                        or 'SILENCIOS-OK' in previa2):
                    continue
                fallos.append('%s:%d  %s() bloquea el hilo de JS: %s'
                              % (rel(f), i + 1, fn, limpio[:56]))


# ── 4 · hojas que pueden no mostrarse sin que nadie lo note ───────────
for f in kt():
    s = io.open(f, encoding='utf-8').read().split('\n')
    for i, l in enumerate(s):
        if 'ShellNav.mostrarUnaSola(' not in l or 'fun mostrarUnaSola' in l:
            continue
        ctx = ' '.join(s[max(0, i - 1):i + 2])
        if '!' not in ctx and 'if (' not in ctx and 'val ' not in ctx:
            fallos.append('%s:%d  se ignora si mostrarUnaSola() logró mostrar la hoja'
                          % (rel(f), i + 1))


# ── 5 · catch que se traga el error sin dejar rastro ──────────────────
#
# Un catch vacío casi siempre está puesto a propósito y hace bien su
# trabajo: evita que un fallo de adorno tumbe una pantalla con datos a
# medio capturar. Lo que no puede es no dejar NADA. Cuando el gestor
# dice "a veces no hace nada", ese error existió, pasó por ahí y no
# escribió ni una letra.
#
# La corrección no es quitar el catch: es anotar dentro (Traza.anota en
# Kotlin, window._traza en JS) y seguir tragándose el error igual.
EXENTOS_CATCH = ('Traza.kt', 'CrashReporter.kt')

for f in kt():
    if os.path.basename(f) in EXENTOS_CATCH:
        continue      # la traza no puede trazarse a sí misma
    src = io.open(f, encoding='utf-8').read()
    lin = src.split('\n')
    for m in re.finditer(r'catch\s*\([^)]*\)\s*\{\s*\}', src):
        i = src[:m.start()].count('\n')
        if 'SILENCIOS-OK' in lin[i]:
            continue
        fallos.append('%s:%d  catch vacío: el error se pierde sin rastro'
                      % (rel(f), i + 1))
    for m in re.finditer(r'catch\s*\([^)]*\)\s*\{\s*\n(?:[ \t]*//[^\n]*\n)+[ \t]*\}', src):
        i = src[:m.start()].count('\n')
        if 'SILENCIOS-OK' in lin[i]:
            continue
        fallos.append('%s:%d  catch solo con comentario: falta Traza.anota()'
                      % (rel(f), i + 1))

for f in JS + [os.path.join(RAIZ, 'www/index.html')]:
    lin = io.open(f, encoding='utf-8').read().split('\n')
    for i, l in enumerate(lin):
        if re.search(r'catch\s*\(\s*\w*\s*\)\s*\{\s*\}', l) and 'SILENCIOS-OK' not in l:
            fallos.append('%s:%d  catch vacío: falta window._traza()' % (rel(f), i + 1))


# ── 6 · WhatsApp por el WebView ───────────────────────────────────────
for f in JS + [os.path.join(RAIZ, 'www/index.html')]:
    s = io.open(f, encoding='utf-8').read().split('\n')
    for i, l in enumerate(s):
        if re.search(r'window\.open\(', l) and 'wa.me' in l and 'SILENCIOS-OK' not in l:
            avisos.append('%s:%d  window.open() a wa.me (usa abrirWhatsAppTexto)'
                          % (rel(f), i + 1))


# ── informe ───────────────────────────────────────────────────────────
if avisos:
    print('AVISOS (revisar, no bloquean):')
    for a in avisos:
        print('  · ' + a)
    print()

if fallos:
    print('✗ %d silencio(s) encontrado(s):' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    sys.exit(1)

print('✓ sin silencios  (emisiones, promesas, diálogos, hojas y WhatsApp)')
