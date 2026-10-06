#!/usr/bin/env python3
"""
conexiones-mensaje.py — comprueba que la pantalla Mensaje esté conectada
de punta a punta.

═══════════════════════════════════════════════════════════════════
POR QUÉ EXISTE
═══════════════════════════════════════════════════════════════════
Los validadores que había miran cada lado por separado: el Kotlin
compila, el JS parsea, los recursos existen. Nada miraba la CADENA — y
es donde han caído los fallos más caros de esta pantalla, todos de la
misma familia: un control que se pinta, se toca y no hace nada.

Ya pasó tres veces:

  · Los chips de Mensajes Directos leían del DOM v1 mientras el
    generador leía V2D. El gestor los tocaba y no cambiaban nada.
  · El bucle que leía los valores era plano y no entraba en los grupos,
    así que la extensión y el monto no llegaban a JS aunque la pantalla
    los mostrara puestos.
  · `dir-cuenta` no existe como input en index.html. `_msgSet()`
    escribía en el DOM y punto: el número de cuenta de veinte dígitos se
    perdía en la última línea y el mensaje salía con `sinCuenta:true`.

Ninguno de los tres rompe nada. Todos producen una pantalla que
funciona y un mensaje plausible. Por eso hace falta comprobarlo a
propósito.

═══════════════════════════════════════════════════════════════════
QUÉ COMPRUEBA
═══════════════════════════════════════════════════════════════════
  1. Ida y vuelta del esquema — toda clave que _msgCampos() pinta la
     lee _msgAplicar() al volver.
  2. Los ids del DOM — todo id al que _msgAplicar() escribe existe como
     input, o está vigilado por ia-campos.js (que es el respaldo).
  3. El contrato del puente — toda clave que manda _msgContrato() la
     lee el Kotlin, y toda EXTRA_* que el Kotlin lee la manda JS.
  4. Los eventos — todo evento que emite MensajeSheet.kt tiene su
     addListener en index.html, y al revés.
  5. La tabla de salida — cada función y cada id de _MSG_SALIDA existe
     de verdad en algún archivo de www/.
  6. Los tipos de campo — todo `tipo` que JS manda lo sabe pintar
     MensajeCampos.kt.

Uso:  python3 herramientas/conexiones-mensaje.py
Sale con código 1 si algo no conecta.
"""
import glob
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KT = "native-plugins/mensaje/java/mx/controla/convau"


def leer(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def cuerpo(s, nombre):
    i = s.index("function " + nombre + "(")
    return s[i:s.index("\n}\n", i)]


def por_caso(txt):
    """Parte un switch en {'combo': cuerpo}, uniendo los case apilados."""
    partes = re.split(r"\n\s*case '([\w:]+)':", txt)
    fuera, casos, pendientes = partes[0], {}, []
    for k in range(1, len(partes), 2):
        pendientes.append(partes[k])
        c = partes[k + 1]
        if not c.strip() or c.strip().startswith("case"):
            continue
        for e in pendientes:
            casos[e] = c
        pendientes = []
    return fuera, casos


def main():
    os.chdir(RAIZ)
    fallos = []

    html = leer("www/index.html")
    todo_js = html + "\n".join(leer(p) for p in glob.glob("www/*.js"))
    sheet = leer(f"{KT}/MensajeSheet.kt")
    plugin = leer(f"{KT}/MensajeSheetPlugin.kt")
    campos_kt = leer(f"{KT}/MensajeCampos.kt")

    ids_html = set(re.findall(r'\bid="([\w\-]+)"', html))
    vigilados = set(re.findall(
        r"'([\w\-]+)'",
        leer("www/ia-campos.js").split("const CAMPOS = [")[1].split("];")[0]))

    # ── 1 · ida y vuelta del esquema ───────────────────────────────────
    esq_fuera, esq_casos = por_caso(cuerpo(html, "_msgCampos"))
    apl_fuera, apl_casos = por_caso(cuerpo(html, "_msgAplicar"))

    def claves(txt):
        c = set(re.findall(
            r"_msgCampo(?:Texto|Num|Chips|ChipsTabla|Switch|SwitchValor)\(\s*'([\w]+)'", txt))
        c |= set(re.findall(r"clave:\s*'([\w]+)'", txt))
        return c

    for combo in sorted(set(esq_casos) | set(esq_casos)):
        pinta = claves(esq_casos.get(combo, ""))
        lee = set(re.findall(r"\bv\.([\w]+)", apl_casos.get(combo, "")))
        if combo.startswith("libre"):
            pinta |= claves(esq_fuera)
            lee |= set(re.findall(r"\bv\.([\w]+)", apl_fuera))
        lee |= {"plantilla"}          # se lee fuera del switch, a propósito
        for c in sorted(pinta - lee):
            fallos.append(f"1 · {combo}: el esquema pinta '{c}' y _msgAplicar no la lee")

    # ── 2 · los ids del DOM ────────────────────────────────────────────
    for i in sorted(set(re.findall(r"_msgSet\(\s*'([\w\-]+)'", cuerpo(html, "_msgAplicar")))):
        if i not in ids_html and i not in vigilados:
            fallos.append(
                f"2 · _msgSet escribe en '{i}': no existe como input NI lo vigila ia-campos")

    # ── 3 · el contrato del puente ─────────────────────────────────────
    manda = set(re.findall(r"^\s*(\w+):", cuerpo(html, "_msgContrato"), re.M)) - {"return"}
    # v419: _msgAbrirNativa manda además, junto al contrato, de qué cliente
    # se trata ({..._msgContrato(), claveCliente}): la hoja de Kotlin lo lee.
    manda |= set(re.findall(r"mostrarMensaje\(\{\s*\.\.\._msgContrato\(\),\s*(\w+)\s*:", html))
    extras = dict(re.findall(r'val (EXTRA_\w+)\s*=\s*"(\w+)"', plugin + sheet))
    # v419: EXTRA_DE_KOTLIN la pone MensajeNativo al pintar su hoja; no viaja desde JS.
    # v450: EXTRA_CLIENTE (la clave del cliente, para su oferta recordada) también
    # la pone solo MensajeNativo; la hoja que abre JS sigue sin ella (vacía).
    INTERNAS = {"deKotlin", "clienteClave"}
    lee_kt = {extras[e] for e in re.findall(r"\b(EXTRA_\w+)\b", sheet + plugin) if e in extras} - INTERNAS
    lee_kt |= set(re.findall(r'call\.getString\("(\w+)"', plugin))
    anidadas = set(re.findall(r"^\s*(\w+):", cuerpo(html, "_msgContrato"), re.M)) & {
        "enviar", "guardar", "generando", "aviso", "debug"}
    for c in sorted(manda - lee_kt - anidadas):
        fallos.append(f"3 · _msgContrato manda '{c}' y el Kotlin no la lee")
    for c in sorted(lee_kt - manda):
        fallos.append(f"3 · el Kotlin lee '{c}' y _msgContrato no la manda")

    # ── 4 · los eventos ────────────────────────────────────────────────
    emite = set(re.findall(r'emitirEvento\(\s*"(\w+)"', sheet))
    emite |= set(re.findall(r'emitirTexto\(\s*"(\w+)"', sheet))
    escucha = {e for e in re.findall(r"addListener\('(\w+)'", html) if e.startswith("msg")}
    for e in sorted(emite - escucha):
        fallos.append(f"4 · MensajeSheet emite '{e}' y nadie lo escucha")
    for e in sorted(escucha - emite):
        fallos.append(f"4 · index.html escucha '{e}' y nadie lo emite")

    # ── 5 · la tabla de salida ─────────────────────────────────────────
    tabla = html[html.index("const _MSG_SALIDA={"):]
    tabla = tabla[:tabla.index("};")]
    for combo, cuerpo_fila in re.findall(r"'([\w:]+)':\s*\{([^}]*)\}", tabla):
        d = dict(re.findall(r"(\w+):'([\w\-]*)'", cuerpo_fila))
        for k in ("generar", "enviar", "guardar"):
            n = d.get(k, "")
            if n and not (re.search(r"window\." + n + r"\s*=", todo_js)
                          or re.search(r"function\s+" + n + r"\b", todo_js)):
                fallos.append(f"5 · {combo}.{k} apunta a {n}(), que no existe")
        for k in ("preview", "debug"):
            n = d.get(k, "")
            if n and n not in ids_html:
                fallos.append(f"5 · {combo}.{k} apunta a #{n}, que no existe en el HTML")

    # ── 6 · los tipos de campo ─────────────────────────────────────────
    # Solo los de ESTA pantalla: index.html usa `tipo:` también para
    # Ajustes, Cartera y Hoy, y ésos los pinta otro Kotlin.
    ambito = cuerpo(html, "_msgCampos")
    for h in ("_msgCampoTexto", "_msgCampoNum", "_msgCampoChips",
              "_msgCampoChipsTabla", "_msgCampoSwitch", "_msgCampoSwitchValor",
              "_msgGrupo"):
        if "function " + h + "(" in html:
            ambito += cuerpo(html, h)
    tipos_js = set(re.findall(r"tipo:\s*'(\w+)'", ambito))
    pinta_kt = set(re.findall(r'^\s*"(\w+)" ->', campos_kt, re.M))
    pinta_kt |= {"grupo"}   # se aplana en secciones antes de pintarCampos
    for t in sorted(tipos_js - pinta_kt):
        fallos.append(f"6 · JS manda tipo '{t}' y MensajeCampos no lo sabe pintar")

    if fallos:
        print(f"✗ {len(fallos)} conexión(es) rota(s):")
        for f in fallos:
            print("   " + f)
        return 1

    print("✓ pantalla Mensaje conectada de punta a punta")
    print("   esquema ida y vuelta · ids del DOM · contrato del puente ·"
          " eventos · tabla de salida · tipos de campo")
    return 0


if __name__ == "__main__":
    sys.exit(main())
