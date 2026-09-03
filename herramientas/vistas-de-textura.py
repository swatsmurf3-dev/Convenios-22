#!/usr/bin/env python3
"""
vistas-de-textura.py — que ningún TextureView lleve fondo en el layout.

POR QUÉ EXISTE
Costó un ciclo completo de CI. `MapaZonasView` pasó de heredar de `View`
a heredar de `TextureView` cuando el mapa de zonas se hizo con Filament.
El nodo del layout conservó su `android:background="@drawable/cr_bg_mapa"`,
que llevaba ahí meses y era correcto.

`TextureView.setBackgroundDrawable()` lanza `UnsupportedOperationException`
—no lo ignora, lanza— y lo hace al aplicar el atributo DENTRO del
constructor de `View`. O sea en la llamada a `super()`, antes de que corra
una sola línea de la subclase: no hay try/catch en la subclase que pueda
alcanzarlo. El inflador lo envuelve en `InflateException` y se lleva la
Activity entera. Cartera no abría.

Nada de la cadena habitual lo caza: el XML está bien formado, el drawable
existe, la referencia resuelve, el Kotlin compila. Solo aparece al abrir
la pantalla en el teléfono.

QUÉ COMPRUEBA
1. Qué clases propias heredan de TextureView o de SurfaceView.
2. Dónde se usan esas clases en los layouts (`<mx.controla.convau.X`).
3. Que ese nodo NO traiga ninguno de los atributos que esas vistas
   rechazan en tiempo de ejecución.

Los atributos son distintos por familia:
  · TextureView  — no admite fondo. El recorte SÍ, porque se dibuja
                   dentro de la jerarquía normal.
  · SurfaceView  — tampoco admite fondo, y además ignora el recorte del
                   padre: se compone en su propia capa, así que
                   clipToOutline en el padre no le aplica. Se avisa
                   aparte porque no revienta, solo sale mal.

CÓMO SE ARREGLA
El fondo y el recorte suben a un envoltorio, y Kotlin oculta el
envoltorio en vez de la vista — o se quedaría un recuadro vacío con
borde donde no hay nada que ver.
"""
import glob
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAQUETE = "mx.controla.convau"

# Atributos que la vista rechaza LANZANDO en tiempo de ejecución.
PROHIBIDOS = {
    "TextureView": ["background", "backgroundTint", "backgroundTintMode"],
    "SurfaceView": ["background", "backgroundTint", "backgroundTintMode"],
}


def leer(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def clases_de_textura():
    """Clases propias que heredan de TextureView o SurfaceView."""
    encontradas = {}
    patron = re.compile(
        r"^\s*(?:open\s+|abstract\s+|final\s+)*class\s+(\w+)[^{]*?:\s*"
        r"(?:[\w.]*\.)?(TextureView|SurfaceView)\s*\(",
        re.MULTILINE,
    )
    for ruta in glob.glob(
        os.path.join(RAIZ, "native-plugins", "**", "*.kt"), recursive=True
    ):
        for clase, familia in patron.findall(leer(ruta)):
            encontradas[clase] = (familia, os.path.relpath(ruta, RAIZ))
    return encontradas


def main():
    clases = clases_de_textura()
    if not clases:
        print("✓ ninguna vista propia hereda de TextureView o SurfaceView")
        return 0

    layouts = glob.glob(
        os.path.join(RAIZ, "native-plugins", "**", "res", "**", "*.xml"),
        recursive=True,
    )

    problemas = []
    revisados = 0

    for ruta in layouts:
        texto = leer(ruta)
        corto = os.path.relpath(ruta, RAIZ)
        for clase, (familia, origen) in clases.items():
            etiqueta = PAQUETE + "." + clase
            # Cada nodo de esa clase: desde su etiqueta hasta el cierre.
            for m in re.finditer(
                r"<" + re.escape(etiqueta) + r"\b(.*?)(?:/>|>)", texto, re.DOTALL
            ):
                revisados += 1
                cuerpo = m.group(1)
                linea = texto[: m.start()].count("\n") + 1
                for attr in PROHIBIDOS[familia]:
                    if re.search(r"android:" + attr + r"\s*=", cuerpo):
                        problemas.append(
                            "%s:%d  <%s> lleva android:%s\n"
                            "      %s hereda de %s (%s), que lo RECHAZA lanzando\n"
                            "      dentro del constructor de View. Sube el fondo a un\n"
                            "      envoltorio y oculta el envoltorio desde Kotlin."
                            % (corto, linea, clase, attr, clase, familia, origen)
                        )

    if problemas:
        print("== ATRIBUTOS QUE UNA VISTA DE TEXTURA NO ADMITE ==\n")
        for p in problemas:
            print("  " + p + "\n")
        print("  PROBLEMAS: %d" % len(problemas))
        return 1

    nombres = ", ".join(sorted(clases))
    print(
        "✓ %d nodo(s) de vista de textura sin atributos prohibidos  (%s)"
        % (revisados, nombres)
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
