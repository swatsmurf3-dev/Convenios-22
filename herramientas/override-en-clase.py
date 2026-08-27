#!/usr/bin/env python3
"""
Comprueba que cada `override fun` esté DENTRO de la clase correcta.

POR QUÉ EXISTE. Un parche que inserta un método "antes de la última
llave del archivo" lo mete en la ÚLTIMA clase, no en la principal. Los
.kt de este proyecto llevan varias clases (SimpleTextWatcher, data
classes, helpers), así que el método acaba en la equivocada.

El síntoma en el CI es "'onNewIntent' overrides nothing", y cuesta un
build entero. Con el balance de llaves no se ve: el archivo está
perfectamente balanceado, solo que el método está en otro sitio.
"""
import glob, re, sys

def profundidad(lineas, ini, fin):
    """Llaves netas entre dos líneas, saltando cadenas y comentarios."""
    prof = 0; en_com = False
    for i in range(ini, fin):
        l = lineas[i]; j = 0
        while j < len(l):
            if en_com:
                if l[j:j+2] == '*/': en_com = False; j += 2; continue
            elif l[j:j+2] == '/*': en_com = True; j += 2; continue
            elif l[j:j+2] == '//': break
            elif l[j] == '"':
                j += 1
                while j < len(l) and l[j] != '"':
                    if l[j] == '\\': j += 1
                    j += 1
            else:
                if l[j] == '{': prof += 1
                elif l[j] == '}': prof -= 1
            j += 1
    return prof

fallos = []
revisados = 0
for arch in glob.glob('native-plugins/*/java/mx/controla/convau/*.kt'):
    lineas = open(arch, encoding='utf-8').read().split('\n')
    clases = [(i, m.group(1)) for i, l in enumerate(lineas)
              if (m := re.match(r'(?:internal )?class (\w+)', l))]
    if not clases: continue
    for i, l in enumerate(lineas):
        if not re.match(r'\s*override fun ', l): continue
        revisados += 1
        previas = [c for c in clases if c[0] < i]
        if not previas:
            fallos.append(f'{arch}:{i+1} override antes de cualquier clase'); continue
        ini, nombre = previas[-1]
        if profundidad(lineas, ini, i) < 1:
            fallos.append(f'{arch}:{i+1} {l.strip()[:44]} → FUERA de class {nombre}')

if fallos:
    print(f'✗ {len(fallos)} override fuera de su clase:')
    for f in fallos: print('   ', f)
    sys.exit(1)
print(f'✓ {revisados} override, todos dentro de su clase')
