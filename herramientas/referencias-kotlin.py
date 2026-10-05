#!/usr/bin/env python3
"""
referencias-kotlin.py — cruza lo que Kotlin pide (R.algo.nombre) contra lo
que existe de verdad en native-plugins/**/res/ y en el tema.

Complementa a referencias-xml.py, que solo cruza XML contra XML. El hueco
que deja el otro es justo el que revienta la compilación a ciegas:
R.animator.ms_hundido no lo mira nadie.

También comprueba que la CARPETA de recurso esté en la lista que copia
build-apk.yml. Un recurso que existe en el repo pero cuya carpeta no se
copia es exactamente igual de roto que uno que no existe, y no se ve.
"""
import glob
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Tipos de R.* que son ARCHIVOS dentro de res/<tipo>/
TIPOS_ARCHIVO = ("drawable", "layout", "menu", "anim", "animator", "xml",
                 "transition", "raw")


def leer(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def main():
    os.chdir(RAIZ)
    fallos = []

    # ── Universo de recursos que son archivos ──────────────────────────
    archivos = {
        t: {os.path.basename(p).rsplit(".", 1)[0]
            for p in glob.glob(f"native-plugins/*/res/{t}/*")}
        for t in TIPOS_ARCHIVO
    }

    # ── Universo de names declarados en values/ y en el tema ───────────
    valores = " ".join(
        leer(p) for p in (
            glob.glob("native-plugins/tema/**/*.xml", recursive=True)
            + glob.glob("native-plugins/*/res/values*/*.xml")
        )
    )
    declarados = set(re.findall(r'name="([\w.]+)"', valores))

    # ── ids: los @+id de todos los layouts ─────────────────────────────
    ids = set()
    for p in glob.glob("native-plugins/*/res/**/*.xml", recursive=True):
        s = leer(p)
        ids |= set(re.findall(r'android:id="@\+id/(\w+)"', s))
        ids |= set(re.findall(r'<item name="(\w+)" type="id"', s))

    # ── Lo que el CI escribe a mano en styles.xml / colors ─────────────
    workflow = ""
    if os.path.exists(".github/workflows/build-apk.yml"):
        workflow = leer(".github/workflows/build-apk.yml")

    # ── Carpetas que el CI copia de verdad ─────────────────────────────
    copiadas = set()
    m = re.search(r"for sub in ([\w \-]+); do", workflow)
    if m:
        copiadas = set(m.group(1).split())
    # v433: las fuentes de una pieza (res/font) se copian en su propio
    # bloque del mismo paso, solo .ttf y .xml.
    if '"$d/res/font"' in workflow:
        copiadas.add("font")

    kt = sorted(glob.glob("native-plugins/*/java/**/*.kt", recursive=True))
    pedidas = {}

    for p in kt:
        s = leer(p)
        n = os.path.basename(p)
        for pre, tipo, nombre in re.findall(r'([\w.]*?)\bR\.(\w+)\.(\w+)\b', s):
            # R.* de las librerias: android.R, material.R, appcompat.R...
            if pre.endswith('.') and pre != '':
                continue
            pedidas.setdefault(tipo, set()).add(nombre)
            if tipo == "id":
                if nombre not in ids:
                    fallos.append(f"{n}  ->  R.id.{nombre}")
            elif tipo in TIPOS_ARCHIVO:
                if nombre not in archivos[tipo]:
                    fallos.append(f"{n}  ->  R.{tipo}.{nombre}")
            elif tipo == "font":
                # Las del tema las baja el CI a native-plugins/tema/font/;
                # las de Gala (v433) viven en el repo, en native-plugins/gala/res/font/.
                if not glob.glob(f"native-plugins/*/font/{nombre}.*") \
                   and not glob.glob(f"native-plugins/*/res/font/{nombre}.*") \
                   and nombre not in workflow:
                    fallos.append(f"{n}  ->  R.font.{nombre}")
            elif tipo in ("color", "style", "string", "dimen", "array",
                          "integer", "bool", "attr"):
                # En Kotlin los puntos del name van como guion bajo:
                # R.style.TextAppearance_ConvAU_Dinero <-> "TextAppearance.ConvAU.Dinero"
                puntos = nombre.replace("_", ".")
                if (nombre not in declarados and puntos not in declarados
                        and f'"{nombre}"' not in workflow
                        and f'"{puntos}"' not in workflow
                        and f'name=\\"{puntos}\\"' not in workflow):
                    fallos.append(f"{n}  ->  R.{tipo}.{nombre}")

    # ── La carpeta existe pero el CI no la copia ───────────────────────
    if copiadas:
        for tipo in sorted(pedidas):
            if tipo in ("id",):
                continue
            hay = glob.glob(f"native-plugins/*/res/{tipo}/*")
            if hay and tipo not in copiadas:
                fallos.append(
                    f"res/{tipo}/ existe en el repo pero build-apk.yml NO la "
                    f"copia (for sub in {' '.join(sorted(copiadas))})")

    if fallos:
        print(f"✗ {len(fallos)} referencia(s) rota(s) desde Kotlin:")
        for f in sorted(set(fallos)):
            print("   " + f)
        return 1

    print(f"✓ sin referencias rotas desde Kotlin  ({len(kt)} archivos)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
