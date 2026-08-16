#!/usr/bin/env python3
"""
ciclo-de-vida.py — que ninguna pantalla suelte su referencia antes de tiempo.

═══════════════════════════════════════════════════════════════════
POR QUÉ EXISTE
═══════════════════════════════════════════════════════════════════
Cada pantalla nativa guarda `instanciaAbierta` para que el plugin
pregunte `yaEstaAbierta()` antes de lanzar otra. Ese guardia es lo único
que evita que se apilen.

CarteraSheet soltaba esa referencia en `onStop` en vez de `onDestroy`, y
onStop corre cada vez que la pantalla deja de VERSE —al abrir una ficha
encima, el panel de Pendientes, cualquier hoja—, no solo al cerrarse.

Cartera se declaraba cerrada estando viva detrás. Al volver, el plugin
creía que no había ninguna y lanzaba una segunda encima. Síntomas, los
tres a la vez:

  · pantallas invisibles acumuladas en la pila
  · había que dar atrás una vez por cada capa
  · y la de abajo quedaba huérfana: cobrabas y no se movía

Leyendo el archivo no se ve. `onStop` y `onDestroy` se parecen, la línea
es idéntica, y el bug solo aparece después de abrir algo encima.

QUÉ COMPRUEBA
  1. Que `instanciaAbierta = null` viva en onDestroy, nunca en onStop
     ni en onPause.
  2. Que la limpieza compare identidad (`=== this`): sin eso, una
     segunda instancia al cerrarse borra la referencia de la primera,
     que sigue viva.
  3. Que toda pantalla con `instanciaAbierta` tenga onDestroy.

Uso:  python3 herramientas/ciclo-de-vida.py
Sale con 1 si algo está mal.
"""
import glob
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def cuerpo_de(texto, metodo):
    m = re.search(r'override fun ' + metodo + r'\(\)[^{]*\{(.*?)\n    \}', texto, re.S)
    return m.group(1) if m else None


def main():
    os.chdir(RAIZ)
    fallos = []
    revisadas = 0

    for ruta in sorted(glob.glob('native-plugins/*/java/mx/controla/convau/*.kt')):
        with open(ruta, encoding='utf-8') as f:
            s = f.read()
        # Se buscan DECLARACIONES, no menciones: ShellNav habla de
        # instanciaAbierta en sus comentarios y no es una pantalla.
        if not re.search(r'(?:private )?var instanciaAbierta', s):
            continue
        # Solo Activities: los Fragment usan onDismiss, no este patrón.
        if 'Activity()' not in s and ': AppCompatActivity' not in s and 'ComponentActivity' not in s:
            continue
        revisadas += 1
        n = os.path.basename(ruta)

        for prematuro in ('onStop', 'onPause'):
            c = cuerpo_de(s, prematuro)
            if c and 'instanciaAbierta = null' in c:
                fallos.append(
                    f'{n}: suelta instanciaAbierta en {prematuro}. '
                    f'{prematuro} corre al dejar de VERSE, no al cerrarse: '
                    f'la pantalla se declara cerrada estando viva y se apilan.'
                )

        d = cuerpo_de(s, 'onDestroy')
        if d is None:
            fallos.append(f'{n}: no tiene onDestroy y usa instanciaAbierta.')
        elif 'instanciaAbierta = null' not in d:
            fallos.append(f'{n}: onDestroy no suelta instanciaAbierta.')
        elif 'instanciaAbierta === this' not in d:
            fallos.append(
                f'{n}: onDestroy suelta la referencia SIN comparar identidad. '
                f'Una segunda instancia al cerrarse borraría la de la primera.'
            )

    if fallos:
        print(f'✗ {len(fallos)} problema(s) de ciclo de vida:')
        for f in fallos:
            print('   ' + f)
        return 1
    print(f'✓ {revisadas} pantallas · todas sueltan su referencia en onDestroy')
    return 0


if __name__ == '__main__':
    sys.exit(main())
