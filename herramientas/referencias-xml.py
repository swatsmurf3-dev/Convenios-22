#!/usr/bin/env python3
"""
referencias-xml.py — comprueba que ningún layout apunte a un recurso que
no existe.

═══════════════════════════════════════════════════════════════════
POR QUÉ EXISTE
═══════════════════════════════════════════════════════════════════
La validación antes de entregar cruzaba las referencias que hace KOTLIN
(R.drawable.*, R.layout.*, R.id.*) contra los XML. Nunca cruzaba las que
un XML le hace a otro (@drawable/*, @color/*, @style/*, @id/*).

Ese hueco costó un ciclo. Al borrar la pantalla de Ruta en la v187 se
fueron sus drawables — y resultó que Cartera y Mensaje los estaban
reusando:

    cr_cartera.xml            -> @drawable/rt_ic_atras
    cr_fila_cliente.xml       -> @drawable/rt_bg_fila
    cr_fila_zona_acordeon.xml -> @drawable/rt_bg_fila
    cr_tile_zona.xml          -> @drawable/rt_bg_fila
    ms_mensaje.xml            -> @drawable/rt_ic_atras

Borrar una pieza nativa desangró a otras dos, en silencio. Lo cazó el
paso del CI —después de subir— en vez de esta comprobación, antes.

═══════════════════════════════════════════════════════════════════
LO QUE NO ES UN ERROR
═══════════════════════════════════════════════════════════════════
Dos familias de estilos viven fuera de native-plugins y no hay que
avisar de ellas:

  · Widget.AppCompat.*, Theme.Material*, etc. — vienen de las
    librerías.
  · NsEtiquetaSeccion, NsCampoTexto, NsEtiquetaCampo — los inyecta el
    propio build-apk.yml dentro de styles.xml al generar el proyecto.
    Se comprueban contra el workflow, no contra native-plugins.

Uso:  python3 herramientas/referencias-xml.py
Sale con código 1 si hay alguna rota, para poder encadenarlo.
"""
import glob
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def leer(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def base(p):
    return os.path.basename(p)[:-4]


def main():
    os.chdir(RAIZ)

    # Tipos que son ARCHIVOS dentro de res/<tipo>/. Los colores NO van
    # aquí: se declaran como <color name="..."> dentro de values/, no
    # como archivos sueltos, y meterlos en esta lista los daba todos por
    # rotos.
    carpetas = {
        t: {base(p) for p in glob.glob(f"native-plugins/*/res/{t}/*.xml")}
        for t in ("drawable", "layout", "menu", "anim", "xml")
    }

    # Los colores y estilos viven en DOS sitios y hay que mirar los dos:
    #   native-plugins/tema/values/        (el tema: no tiene subcarpeta res/)
    #   native-plugins/<pieza>/res/values/ (los propios de una pieza)
    # Mirar solo el primero daba por rotos los estilos de la ficha del
    # cliente, que están perfectamente declarados en su propia pieza.
    tema = " ".join(
        leer(p) for p in (
            glob.glob("native-plugins/tema/**/*.xml", recursive=True)
            + glob.glob("native-plugins/*/res/values*/*.xml")
        )
    )
    workflow = ""
    if os.path.exists(".github/workflows/build-apk.yml"):
        workflow = leer(".github/workflows/build-apk.yml")

    ids = set()
    todos = sorted(glob.glob("native-plugins/*/res/**/*.xml", recursive=True))
    for p in todos:
        s = leer(p)
        ids |= set(re.findall(r'android:id="@\+id/(\w+)"', s))
        ids |= set(re.findall(r'<item name="(\w+)" type="id"', s))

    # De las librerías: no se comprueban.
    EXTERNOS = (
        "Widget.AppCompat", "Widget.Material", "Widget.Design",
        "Theme.AppCompat", "Theme.Material", "ThemeOverlay.",
        "TextAppearance.AppCompat", "TextAppearance.Material",
        "Base.", "Platform.",
    )

    fallos = []
    for p in todos:
        s = leer(p)
        n = os.path.basename(p)

        for tipo, universo in carpetas.items():
            for r in sorted(set(re.findall(r'"@%s/([\w.]+)"' % tipo, s))):
                if r not in universo:
                    fallos.append(f"{n}  ->  @{tipo}/{r}")

        for r in sorted(set(re.findall(r'"@color/(\w+)"', s))):
            if f'name="{r}"' not in tema:
                fallos.append(f"{n}  ->  @color/{r}")

        for r in sorted(set(re.findall(r'"@style/([\w.]+)"', s))):
            if r.startswith(EXTERNOS):
                continue
            # Los estilos que el CI escribe en styles.xml al generar el
            # proyecto: existen en tiempo de build aunque no en el repo.
            if f'name=\\"{r}\\"' in workflow or f'"{r}"' in workflow:
                continue
            if f'name="{r}"' not in tema:
                fallos.append(f"{n}  ->  @style/{r}")

        for r in sorted(set(re.findall(r'"@id/(\w+)"', s))):
            if r not in ids:
                fallos.append(f"{n}  ->  @id/{r}")

    total = sum(len(v) for v in carpetas.values())
    if fallos:
        print(f"✗ {len(fallos)} referencia(s) rota(s):")
        for f in fallos:
            print("   " + f)
        return 1

    print(f"✓ sin referencias rotas  ({len(todos)} XML, {total} recursos)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
