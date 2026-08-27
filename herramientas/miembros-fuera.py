#!/usr/bin/env python3
"""
Caza funciones que quedaron FUERA de su clase.

═══ POR QUÉ EXISTE ═══

Una compilación entera se perdió por esto:

    e: CarteraSheet.kt:947:5 'onNewIntent' overrides nothing.
    e: CarteraSheet.kt:948:15 Unresolved reference 'onNewIntent'.
    e: CarteraSheet.kt:949:9 Unresolved reference 'setIntent'.

Un `override fun` insertado antes de la ÚLTIMA llave del archivo en vez
de antes de la última llave de la CLASE. En un archivo con una sola
clase da igual; en uno con dos —CarteraSheet.kt tiene también
SimpleTextWatcher al final— la función aterriza entre las dos, a nivel
de archivo, donde no hay nada que sobrescribir.

Se lee perfecto, el balance de llaves cuadra, y ninguna de las
validaciones que había lo veía. Solo lo caza el compilador, o sea el CI,
o sea una tarde.

Uso:  python3 herramientas/miembros-fuera.py
Sale con código 1 si encuentra algo.
"""
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# Lo que NUNCA puede vivir a nivel de archivo en Kotlin.
SOLO_DENTRO = re.compile(r'^(override fun |private fun |protected fun |companion object|init \{)')
# Lo que sí puede.
NIVEL_ARCHIVO_OK = re.compile(
    r'^(package |import |@|class |interface |object |enum |sealed |data class |'
    r'internal |abstract |annotation |typealias |fun |private class |val |var |const |//|/\*|\*)'
)


def quitar_texto(linea: str) -> str:
    """Fuera comentarios de línea y cadenas, para no contar sus llaves."""
    linea = re.sub(r'"(?:[^"\\]|\\.)*"', '""', linea)
    linea = re.sub(r"'(?:[^'\\]|\\.)*'", "''", linea)
    return linea.split('//')[0]


def revisar(ruta: Path):
    fallos = []
    profundidad = 0
    en_bloque = False
    for n, cruda in enumerate(ruta.read_text(encoding='utf-8').split('\n'), 1):
        linea = cruda.rstrip()

        # comentarios de bloque
        if en_bloque:
            if '*/' in linea:
                en_bloque = False
            continue
        if linea.lstrip().startswith('/*'):
            if '*/' not in linea:
                en_bloque = True
            continue

        limpia = quitar_texto(linea)
        desnuda = linea.lstrip()

        # Un miembro a profundidad 0 es un miembro sin clase.
        if profundidad == 0 and SOLO_DENTRO.match(desnuda):
            fallos.append((n, desnuda[:70]))

        profundidad += limpia.count('{') - limpia.count('}')
        if profundidad < 0:
            profundidad = 0
    return fallos


def main():
    kt = sorted(RAIZ.glob('native-plugins/*/java/mx/controla/convau/*.kt'))
    if not kt:
        print('miembros-fuera: no encontré archivos .kt'); return 0

    total = 0
    for ruta in kt:
        for n, texto in revisar(ruta):
            print(f'  ✗ {ruta.name}:{n}  fuera de toda clase -> {texto}')
            total += 1

    if total:
        print(f'\n{total} miembro(s) fuera de su clase. Esto NO compila.')
        return 1
    print(f'✓ {len(kt)} archivos · ningún miembro fuera de su clase')
    return 0


if __name__ == '__main__':
    sys.exit(main())
