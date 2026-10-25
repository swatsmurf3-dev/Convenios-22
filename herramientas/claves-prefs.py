#!/usr/bin/env python3
"""
claves-prefs.py — ninguna clave de Kotlin se pierde callada en PrefsNativas.

POR QUÉ EXISTE (v490)
PrefsNativas es la copia de lo que JS guardaba en localStorage: solo acepta
sus claves (EXACTAS y PREFIJOS, las mismas de www/prefs-nativas.js). Una
clave que no está en esas listas NO SE GUARDA: escribir() la descarta con
una línea en la traza y leer() siempre da null. Compila limpio y no truena.

En la v489, «Mandar a la PAX» guardó la PAX vinculada con paxDireccion y
paxNombre en PrefsNativas. Nunca quedó guardada: cada toque volvía a pedir
«Hacer visible» y se perdió una tarde de prueba en campo. Lo que nunca
vivió en JS va en su propio archivo (GalaEstado lo dice en su cabecera).

QUÉ REVISA
Cada llamada de Kotlin a PrefsNativas.escribir / leer / texto. La clave
(el primer argumento, o el segundo si el primero es el Context) puede ser:
  · un texto: "modoSol"                       → tiene que estar en EXACTAS
  · un texto con plantilla: "aviso:$nombre"   → lo de antes del $ tiene que
                                                 empezar con un PREFIJO
  · una constante: CLAVE o Objeto.CLAVE       → se busca su const val en el
                                                 repo y se revisa su texto
Lo que no se puede resolver (una variable, una función que arma la clave)
se cuenta aparte y no falla.

Uso:
    python3 herramientas/claves-prefs.py           # revisa el repo
    python3 herramientas/claves-prefs.py --prueba  # prueba negativa: debe fallar sobre el código de la v489
"""
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREFS = os.path.join(RAIZ, 'native-plugins/prefs/java/mx/controla/convau/PrefsNativas.kt')

LLAMADA = re.compile(r'\bPrefsNativas\.(escribir|leer|texto)\s*\(')
CONST = re.compile(r'\bconst\s+val\s+([A-Z_][A-Z0-9_]*)\s*(?::\s*String\s*)?=\s*"((?:[^"\\]|\\.)*)"')
OBJETO = re.compile(r'\b(?:object|class)\s+([A-Za-z_][A-Za-z0-9_]*)')


def listas(texto):
    """EXACTAS y PREFIJOS tal como están escritas en PrefsNativas.kt."""
    m = re.search(r'val\s+EXACTAS\s*:\s*Set<String>\s*=\s*setOf\((.*?)\)', texto, re.S)
    n = re.search(r'val\s+PREFIJOS\s*:\s*List<String>\s*=\s*listOf\((.*?)\)', texto, re.S)
    if not m or not n:
        raise SystemExit('✗ claves-prefs: no encontré EXACTAS o PREFIJOS en PrefsNativas.kt')
    return set(re.findall(r'"([^"]*)"', m.group(1))), re.findall(r'"([^"]*)"', n.group(1))


def argumentos(texto, inicio):
    """Los argumentos de la llamada que abre en `inicio` (justo después del paréntesis)."""
    nivel, actual, args, i, en_texto = 0, [], [], inicio, False
    while i < len(texto):
        c = texto[i]
        if en_texto:
            actual.append(c)
            if c == '\\':
                actual.append(texto[i + 1])
                i += 2
                continue
            if c == '"':
                en_texto = False
        elif c == '"':
            en_texto = True
            actual.append(c)
        elif c in '([{':
            nivel += 1
            actual.append(c)
        elif c in ')]}':
            if nivel == 0:
                args.append(''.join(actual).strip())
                return [a for a in args if a]
            nivel -= 1
            actual.append(c)
        elif c == ',' and nivel == 0:
            args.append(''.join(actual).strip())
            actual = []
        else:
            actual.append(c)
        i += 1
    return []


def clave_de(nombre, args):
    """Qué argumento es la clave: escribir(ctx, clave, valor) / escribir(clave, valor) / leer(ctx, clave) / leer(clave) / texto(clave)."""
    if nombre == 'escribir':
        return args[1] if len(args) == 3 else (args[0] if len(args) == 2 else None)
    if nombre == 'leer':
        return args[1] if len(args) == 2 else (args[0] if len(args) == 1 else None)
    return args[0] if len(args) == 1 else None


def constantes(archivos):
    """(objeto, NOMBRE) → texto y (archivo, NOMBRE) → texto, de todos los const val de texto."""
    por_objeto, por_archivo = {}, {}
    for ruta, texto in archivos.items():
        objetos = [(m.start(), m.group(1)) for m in OBJETO.finditer(texto)]
        for m in CONST.finditer(texto):
            dueno = None
            for pos, nom in objetos:
                if pos < m.start():
                    dueno = nom
            por_archivo[(ruta, m.group(1))] = m.group(2)
            if dueno:
                por_objeto[(dueno, m.group(1))] = m.group(2)
    return por_objeto, por_archivo


def revisar(archivos, exactas, prefijos):
    por_objeto, por_archivo = constantes(archivos)
    fallas, sin_resolver, revisadas = [], 0, 0
    for ruta, texto in sorted(archivos.items()):
        if ruta.endswith('PrefsNativas.kt'):
            continue
        for m in LLAMADA.finditer(texto):
            args = argumentos(texto, m.end())
            arg = clave_de(m.group(1), args)
            if arg is None:
                continue
            linea = texto.count('\n', 0, m.start()) + 1
            valor, plantilla = None, False
            lit = re.fullmatch(r'"((?:[^"\\]|\\.)*)"', arg)
            if lit:
                valor = lit.group(1)
                if '$' in valor:
                    valor, plantilla = valor.split('$', 1)[0], True
            elif re.fullmatch(r'[A-Z_][A-Z0-9_]*', arg):
                valor = por_archivo.get((ruta, arg))
            elif re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*\.[A-Z_][A-Z0-9_]*', arg):
                obj, nom = arg.split('.')
                valor = por_objeto.get((obj, nom))
            if valor is None or (plantilla and not valor):
                sin_resolver += 1
                continue
            revisadas += 1
            ok = any(valor.startswith(p) for p in prefijos) if plantilla else (
                valor in exactas or any(valor.startswith(p) for p in prefijos))
            if not ok:
                rel = os.path.relpath(ruta, RAIZ)
                fallas.append(f'{rel}:{linea}: PrefsNativas.{m.group(1)} con la clave «{valor}»'
                              f'{"…" if plantilla else ""}, que no está en sus listas: escribir() la descarta y'
                              f' leer() da null. Lo que nunca vivió en JS va en su propio archivo (GalaEstado).')
    return fallas, revisadas, sin_resolver


def archivos_kotlin():
    out = {}
    for raiz, _, nombres in os.walk(os.path.join(RAIZ, 'native-plugins')):
        if '/test' in raiz:
            continue
        for n in nombres:
            if n.endswith('.kt'):
                ruta = os.path.join(raiz, n)
                out[ruta] = open(ruta, encoding='utf-8').read()
    return out


def prueba_negativa(exactas, prefijos):
    """Lo de la v489 tiene que fallar; lo de las listas, pasar."""
    roto = {
        '/x/PaxBluetooth.kt': (
            'object PaxBluetooth {\n'
            '    private const val CLAVE_DIRECCION = "paxDireccion"\n'
            '    fun recordar(d: String) {\n'
            '        PrefsNativas.escribir(CLAVE_DIRECCION, d)\n'
            '    }\n'
            '    fun recordada() = PrefsNativas.texto(CLAVE_DIRECCION)\n'
            '}\n'
        ),
    }
    bien = {
        '/x/Bien.kt': (
            'object Ajustes { const val CLAVE = "convau_grupos_recibo_v1" }\n'
            'fun f(c: Context, n: String) {\n'
            '    PrefsNativas.escribir(c, "modoSol", "1")\n'
            '    PrefsNativas.escribir(c, "aviso:$n", "1")\n'
            '    PrefsNativas.leer(Ajustes.CLAVE)\n'
            '    PrefsNativas.leer(c, "gestorActivo")\n'
            '}\n'
        ),
    }
    otra = {'/x/Otra.kt': 'fun g(c: Context, n: String) { PrefsNativas.escribir(c, "pax:$n", "1") }\n'}
    f1, r1, _ = revisar(roto, exactas, prefijos)
    f2, r2, _ = revisar(bien, exactas, prefijos)
    f3, _, _ = revisar(otra, exactas, prefijos)
    if len(f1) != 2 or r1 != 2:
        print('✗ prueba negativa: el código de la v489 debía dar 2 fallas y dio', len(f1))
        return 1
    if f2 or r2 != 4:
        print('✗ prueba negativa: claves válidas marcadas como malas →', f2, 'revisadas', r2)
        return 1
    if len(f3) != 1:
        print('✗ prueba negativa: una plantilla con prefijo ajeno debía fallar')
        return 1
    print('✓ prueba negativa: falla sobre la v489 (paxDireccion), pasa con las claves de las listas')
    return 0


def main():
    exactas, prefijos = listas(open(PREFS, encoding='utf-8').read())
    if '--prueba' in sys.argv:
        return prueba_negativa(exactas, prefijos)
    fallas, revisadas, sin_resolver = revisar(archivos_kotlin(), exactas, prefijos)
    if fallas:
        print('✗ claves de PrefsNativas que se pierden calladas:')
        for f in fallas:
            print('  ·', f)
        return 1
    print(f'✓ claves-prefs: {revisadas} claves de PrefsNativas en sus listas'
          f' ({sin_resolver} armadas en el momento, sin revisar)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
