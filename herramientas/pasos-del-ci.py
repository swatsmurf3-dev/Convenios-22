#!/usr/bin/env python3
"""
pasos-del-ci.py — que cada bloque `run:` del workflow sea bash ejecutable.

POR QUÉ EXISTE
Costó DOS ciclos de CI seguidos, con el mismo defecto de fondo: una
edición anterior del workflow borró la mitad de un bloque y dejó su
terminador colgando.

  · v334, paso «Copiar Cartera nativa»: un `done` sin `for` que lo
    abriera. Bash falló al parsear -> exit 2.
  · v334b, paso «Agregar CameraX (Gradle)»: un segundo `PYEOF` después
    del que ya cerraba el heredoc. Bash lo tomó por un comando ->
    `PYEOF: command not found`, exit 127.

Los dos murieron a mitad del workflow, así que TODOS los pasos de abajo
—las pruebas de Kotlin, la validación, la compilación— ni se ejecutaron.
Dos tardes por dos líneas de más.

POR QUÉ NO BASTA `bash -n`
`bash -n` caza el primero y NO el segundo. `done` es una palabra
reservada fuera de sitio: error de sintaxis. `PYEOF` es una palabra
corriente, y una línea con una sola palabra es un comando perfectamente
válido para el parser — solo falla al ejecutarse, o sea en el runner.

Por eso aquí se hacen las dos cosas: `bash -n`, y encima un recorrido
propio que entiende heredocs.

QUÉ COMPRUEBA
1. Que el YAML parsee.
2. `bash -n` sobre cada bloque `run:` (los de `shell: python` se saltan).
3. Que ningún heredoc se quede sin cerrar.
4. Que no quede ningún terminador de heredoc suelto FUERA de su heredoc
   — que es exactamente lo del CameraX.
5. Aviso (no bloquea) de cualquier otra línea que sea una sola palabra
   desnuda: casi siempre es un resto de una edición.
6. Que cada bloque de Python incrustado compile. Un `SyntaxError` en el
   paso 40 se descubriría treinta y cinco pasos tarde.

CÓMO SE USA
    python3 herramientas/pasos-del-ci.py

Devuelve 0 si está limpio. Se corre ANTES de subir el zip: es lo único
de estos dos fallos que se podía ver desde el teléfono.
"""

import os
import re
import subprocess
import sys
import tempfile

WORKFLOW = ".github/workflows/build-apk.yml"

# Palabras que pueden aparecer solas en una línea y son legítimas.
SOLAS_OK = {
    "then", "else", "fi", "do", "done", "esac", "in",
    "true", "false", "exit", "return", "break", "continue",
    "set", "pwd", "ls", "env", "date", "wait",
}

ABRE_HEREDOC = re.compile(r"<<-?\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1")
ABRE_PYTHON = re.compile(r"python3?\s.*<<-?\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\1\s*$")
PALABRA_SOLA = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def pasos_del_workflow(ruta):
    import yaml

    doc = yaml.safe_load(open(ruta, encoding="utf-8"))
    trabajos = doc.get("jobs") or {}
    salida = []
    for nombre_trabajo, trabajo in trabajos.items():
        for i, paso in enumerate((trabajo.get("steps") or []), 1):
            salida.append((i, paso.get("name") or "(sin nombre)", paso))
    return salida


def recorrer(run):
    """Recorre un bloque run separando heredocs de bash de verdad.

    Devuelve (abiertos_sin_cerrar, delimitadores_vistos, lineas_bash,
    bloques_python).
    """
    dentro = None
    delims = set()
    lineas_bash = []          # (num, texto) fuera de heredoc
    bloques_py = []           # (num_inicio, codigo)
    py_actual = None

    for n, linea in enumerate(run.split("\n"), 1):
        if dentro is not None:
            if linea.strip() == dentro:
                if py_actual is not None:
                    bloques_py.append((py_actual[0], "\n".join(py_actual[1])))
                    py_actual = None
                dentro = None
            elif py_actual is not None:
                py_actual[1].append(linea)
            continue

        m_py = ABRE_PYTHON.search(linea)
        m = ABRE_HEREDOC.search(linea)
        if m:
            dentro = m.group(2)
            delims.add(dentro)
            if m_py:
                py_actual = (n, [])
            continue

        lineas_bash.append((n, linea))

    return dentro, delims, lineas_bash, bloques_py


def sangria_comun(lineas):
    """Quita la sangría del heredoc para poder compilar el Python."""
    reales = [l for l in lineas if l.strip()]
    if not reales:
        return lineas
    n = min(len(l) - len(l.lstrip()) for l in reales)
    return [l[n:] if l.strip() else l for l in lineas]


def main():
    if not os.path.exists(WORKFLOW):
        print("No encuentro %s — córrelo desde la raíz del proyecto." % WORKFLOW)
        return 1

    try:
        pasos = pasos_del_workflow(WORKFLOW)
    except Exception as e:
        print("✗ El YAML no parsea:\n   %s" % e)
        return 1

    problemas = []
    avisos = []
    n_run = n_py = 0

    for num, nombre, paso in pasos:
        run = paso.get("run")
        if not run:
            continue
        n_run += 1
        etiqueta = "paso %d · %s" % (num, nombre)

        shell = str(paso.get("shell", "bash"))
        es_python = "python" in shell

        dentro, delims, lineas_bash, bloques_py = recorrer(run)

        if dentro is not None:
            problemas.append(
                "%s\n     heredoc %r SIN CERRAR — el resto del paso se lo traga"
                % (etiqueta, dentro)
            )

        if not es_python:
            with tempfile.NamedTemporaryFile(
                "w", suffix=".sh", delete=False, encoding="utf-8"
            ) as f:
                f.write(run)
                tmp = f.name
            r = subprocess.run(["bash", "-n", tmp], capture_output=True, text=True)
            os.unlink(tmp)
            if r.returncode != 0:
                problemas.append(
                    "%s\n     bash -n: %s"
                    % (etiqueta, r.stderr.strip().replace(tmp, "<run>"))
                )

            for n, linea in lineas_bash:
                t = linea.strip()
                if not t or not PALABRA_SOLA.match(t):
                    continue
                if t in delims:
                    problemas.append(
                        "%s\n     línea %d: %r — TERMINADOR HUÉRFANO, fuera de su "
                        "heredoc.\n     Bash lo ejecuta como comando: "
                        "`%s: command not found`, exit 127."
                        % (etiqueta, n, t, t)
                    )
                elif t not in SOLAS_OK:
                    avisos.append(
                        "%s\n     línea %d: %r — palabra sola. ¿Resto de una edición?"
                        % (etiqueta, n, t)
                    )

        for inicio, codigo in bloques_py:
            n_py += 1
            limpio = "\n".join(sangria_comun(codigo.split("\n")))
            try:
                compile(limpio + "\n", "<%s línea %d>" % (nombre, inicio), "exec")
            except SyntaxError as e:
                problemas.append(
                    "%s\n     Python incrustado (abre en línea %d): %s"
                    % (etiqueta, inicio, e)
                )

    if avisos:
        print("AVISOS (revisar, no bloquean):")
        for a in avisos:
            print("  · " + a)
        print()

    if problemas:
        print("PROBLEMAS:")
        for p in problemas:
            print("  ✗ " + p + "\n")
        print("  %d problema(s). El build moriría a mitad del workflow." % len(problemas))
        return 1

    print(
        "✓ %d bloques run · %d bloques Python incrustados · sin terminadores sueltos"
        % (n_run, n_py)
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
