#!/usr/bin/env python3
"""
prestamos-kotlin.py — qué le presta cada pieza nativa a las demás.

═══════════════════════════════════════════════════════════════════
POR QUÉ EXISTE
═══════════════════════════════════════════════════════════════════
En Kotlin, una función declarada a nivel de ARCHIVO (sin indentar, fuera
de toda clase) queda visible para todo el paquete. Cualquier archivo la
puede llamar sin un import, sin una referencia calificada, sin nada que
lo delate al leer.

Eso costó un ciclo entero. `formatearMonto` vivía suelta dentro de
RutaSheet.kt, y Cartera la usaba en dos sitios. Al borrar la pantalla de
Ruta en la v187, Cartera dejó de compilar — y no había forma de verlo
leyendo Cartera, porque ahí solo dice `formatearMonto(...)`, como si
fuera de la librería estándar.

Fue la tercera cosa que Ruta le prestaba a otras pantallas. Las dos
primeras eran drawables, y ésas al menos dejan rastro: un XML que dice
`@drawable/rt_bg_fila` se ve. Una función de paquete, no.

═══════════════════════════════════════════════════════════════════
QUÉ HACE
═══════════════════════════════════════════════════════════════════
Lista, por cada pieza nativa, qué símbolos de nivel de archivo declara y
quién los usa desde OTRA pieza. Eso es un préstamo, y todo préstamo es
una pantalla que se rompe cuando borres la de al lado.

Se corre ANTES de borrar una pieza. Si aparece prestando algo, ese algo
hay que mudarlo primero.

Uso:  python3 herramientas/prestamos-kotlin.py
Sale con 0 siempre: es un informe, no una prueba. Los préstamos no son
un error — son una decisión que hay que tomar con los ojos abiertos.
"""
import glob
import os
import re
import sys
from collections import defaultdict

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def pieza(ruta):
    """native-plugins/cartera/java/... -> cartera"""
    partes = ruta.split(os.sep)
    return partes[1] if len(partes) > 1 else "?"


def main():
    os.chdir(RAIZ)
    archivos = sorted(glob.glob("native-plugins/*/**/*.kt", recursive=True))

    # Declaraciones a nivel de ARCHIVO: sin indentación al principio.
    # Las de dentro de una clase van indentadas y no son visibles así.
    declara = {}
    for p in archivos:
        with open(p, encoding="utf-8") as f:
            for m in re.finditer(
                r"^(?:fun|val|var|const val|object|class|data class|sealed class|enum class)\s+(\w+)",
                f.read(), re.M,
            ):
                declara.setdefault(m.group(1), []).append(p)

    prestamos = defaultdict(lambda: defaultdict(set))
    for p in archivos:
        with open(p, encoding="utf-8") as f:
            cuerpo = f.read()
        # Se quitan los comentarios: una mención en una nota no es un uso.
        cuerpo = re.sub(r"/\*.*?\*/", "", cuerpo, flags=re.S)
        cuerpo = re.sub(r"//[^\n]*", "", cuerpo)
        mio = pieza(p)
        for nombre, donde in declara.items():
            if p in donde:
                continue
            if not re.search(r"\b%s\b" % re.escape(nombre), cuerpo):
                continue
            for d in donde:
                suyo = pieza(d)
                if suyo != mio:
                    prestamos[suyo][nombre].add(mio)

    if not prestamos:
        print("✓ ninguna pieza le presta símbolos a otra")
        return 0

    print("PRÉSTAMOS ENTRE PIEZAS NATIVAS")
    print("(borrar la de la izquierda rompe las de la derecha)\n")
    for dueno in sorted(prestamos):
        print(f"  {dueno}/")
        for nombre in sorted(prestamos[dueno]):
            usan = ", ".join(sorted(prestamos[dueno][nombre]))
            print(f"      {nombre:28s} lo usa: {usan}")
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
