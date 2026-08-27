#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HILOS — el sexto validador.

POR QUÉ EXISTE
==============
Medido en el teléfono, no supuesto:

    NativeSheet.hilo — CapacitorPlugins  ×15

Un método de plugin de Capacitor NO llega en el hilo principal. La
entrada desde JS es un @JavascriptInterface, que el WebView invoca en un
hilo suyo, y Capacitor lo reenvía a su propio HandlerThread. Quince
veces en una sola sesión, y ninguna se veía.

QUÉ COSTÓ NO SABERLO
====================
Cinco entregas seguidas arreglando la ficha duplicada. Todas se apoyaban
en `findFragmentByTag()`, y la cola de fragmentos no se podía vaciar
porque `executePendingTransactions()` lanza fuera del hilo principal —
dentro de un catch que solo anotaba.

Y hay dos más de la misma familia, silenciosas:

  · `yaEstaAbierta()` lee un estático que se escribe en onCreate y
    onDestroy. Leerlo desde otro hilo puede devolver un valor viejo:
    con un "sigue abierta" caducado la pantalla no se lanza y la
    llamada dice que sí.
  · `datosPendientes` se escribe en el plugin y se lee en onCreate. Es
    el buzón por el que viajan los 400 clientes que no caben en un
    Intent. Un null visto tarde es la pantalla en blanco.

QUÉ BUSCA
=========
Todo @PluginMethod que toque interfaz o el estado de una pantalla sin
reponerse antes al hilo principal.

La forma correcta, y la única que este validador acepta:

    @PluginMethod
    fun algo(call: PluginCall) {
        ShellNav.enPrincipal { algoEnPrincipal(call) }
    }

    private fun algoEnPrincipal(call: PluginCall) { ... }

Se corre antes de cada entrega, junto a los otros cinco.
"""
import io
import os
import re
import sys
from glob import glob

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
fallos = []

# Lo que no se puede tocar desde otro hilo, o cuyo valor no se puede
# creer si viene de otro hilo.
PELIGRO = re.compile(
    r'\b(supportFragmentManager|findViewById|startActivity|AlertDialog'
    r'|LayoutInflater|setContentView|WindowManager|Snackbar'
    r'|yaEstaAbierta|datosPendientes|instanciaAbierta|recibirDatos'
    r'|actualizarSiEstaAbierta|puedeLanzar'
    r'|ShellNav\.(mostrarUnaSola|descartarHoja|instalar|activityVisible))\b'
)

# La única forma aceptada de reponerse, más las que ya estaban y
# funcionan por su cuenta.
REPUESTO = re.compile(r'(ShellNav\.enPrincipal\s*\{|runOnUiThread|Looper\.getMainLooper)')


def cuerpo(src, i):
    """Las líneas de la función que empieza en la línea i."""
    prof, k, out = 0, i, []
    while k < len(src):
        out.append(src[k])
        prof += src[k].count('{') - src[k].count('}')
        if prof <= 0 and k > i:
            break
        k += 1
    return '\n'.join(out)


for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*Plugin.kt'))):
    src = io.open(f, encoding='utf-8').read().split('\n')
    rel = f.replace(RAIZ + '/', '')
    for i, l in enumerate(src):
        if '@PluginMethod' not in l:
            continue
        limpio = l.strip()
        if limpio.startswith(('*', '//', '/*')):
            continue      # citado en un comentario
        j = i + 1
        while j < len(src) and ' fun ' not in src[j]:
            j += 1
        if j >= len(src):
            continue
        nom = re.search(r'fun (\w+)', src[j])
        nom = nom.group(1) if nom else '?'
        txt = cuerpo(src, j)

        # Un método que solo delega ya está bien: lo que importa es la
        # función delegada, que este mismo bucle NO revisa porque no
        # lleva @PluginMethod. Se revisa aquí, siguiendo el salto.
        if 'ShellNav.enPrincipal {' in txt:
            continue

        if PELIGRO.search(txt) and not REPUESTO.search(txt):
            tocados = sorted(set(m[0] if isinstance(m, tuple) else m
                                 for m in PELIGRO.findall(txt)))
            fallos.append('%s: %s() toca %s fuera del hilo principal'
                          % (rel, nom, ', '.join(t for t in tocados if t)[:60]))

# ── Estáticos de pantalla compartidos entre hilos ─────────────────────
#
# @Volatile no arregla una carrera, pero sí la visibilidad: sin él, un
# hilo puede seguir viendo el valor que había antes durante un rato
# indefinido. Y estos se escriben en onCreate/onDestroy y se leen desde
# donde sea.
for f in sorted(glob(os.path.join(RAIZ, 'native-plugins/*/java/mx/controla/convau/*Sheet.kt'))):
    src = io.open(f, encoding='utf-8').read().split('\n')
    rel = f.replace(RAIZ + '/', '')
    for i, l in enumerate(src):
        if not re.search(r'var (instanciaAbierta|datosPendientes|datosJson)\b', l):
            continue
        previa = src[i - 1].strip() if i > 0 else ''
        if '@Volatile' in l or previa == '@Volatile':
            continue
        fallos.append('%s:%d  %s sin @Volatile: lo escribe un hilo y lo lee otro'
                      % (rel, i + 1, l.strip()[:52]))


if fallos:
    print('✗ %d cruce(s) de hilo:' % len(fallos))
    for x in fallos:
        print('  · ' + x)
    sys.exit(1)

print('✓ sin cruces de hilo  (métodos de plugin y estáticos de pantalla)')
