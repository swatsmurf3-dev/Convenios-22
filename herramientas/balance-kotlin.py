#!/usr/bin/env python3
"""
Verificador de balance de llaves en Kotlin.

POR QUÉ NO SIRVE UNA EXPRESIÓN REGULAR
La versión anterior limpiaba el archivo a base de sustituciones: primero
las cadenas crudas, luego los comentarios, luego las cadenas normales.
Eso da falsos positivos en cuanto un KDoc contiene comillas —cosa que
pasa constantemente en este proyecto, donde los comentarios citan JSON—
porque la expresión de cadena cruda empareja las comillas del comentario
con las de una cadena real y a partir de ahí todo se desplaza.

Además, borrar comentarios de bloque se lleva sus saltos de línea por
delante, así que los números de línea que reportaba ya no correspondían
con el archivo. Señalaba una línea inocente.

Este recorre el archivo carácter por carácter con los estados reales del
lenguaje. Es más largo y es el único que se puede creer.
"""
import sys, glob

CODIGO, LINEA, BLOQUE, CADENA, CRUDA, CARACTER = range(6)
PARES = {'{': '}', '(': ')', '[': ']'}


def desbalance(ruta):
    src = open(ruta, encoding='utf-8').read()
    estado = CODIGO
    pila = []
    i, n, linea = 0, len(src), 1
    profundidad_bloque = 0   # Kotlin permite comentarios de bloque anidados

    while i < n:
        ch = src[i]
        sig = src[i + 1] if i + 1 < n else ''
        if ch == '\n':
            linea += 1

        if estado == CODIGO:
            if ch == '/' and sig == '/':
                estado = LINEA; i += 2; continue
            if ch == '/' and sig == '*':
                estado = BLOQUE; profundidad_bloque = 1; i += 2; continue
            if src.startswith('"""', i):
                estado = CRUDA; i += 3; continue
            if ch == '"':
                estado = CADENA; i += 1; continue
            if ch == "'":
                estado = CARACTER; i += 1; continue
            if ch in PARES:
                pila.append((ch, linea))
            elif ch in PARES.values():
                if not pila or PARES[pila[-1][0]] != ch:
                    return f"línea {linea}: '{ch}' sin su pareja"
                pila.pop()

        elif estado == LINEA:
            if ch == '\n':
                estado = CODIGO

        elif estado == BLOQUE:
            if ch == '/' and sig == '*':
                profundidad_bloque += 1; i += 2; continue
            if ch == '*' and sig == '/':
                profundidad_bloque -= 1; i += 2
                if profundidad_bloque == 0:
                    estado = CODIGO
                continue

        elif estado == CRUDA:
            # Una cadena cruda no admite escapes: termina en las tres
            # comillas y punto. Las interpolaciones ${...} de dentro no
            # se cuentan, que es lo correcto para medir el balance del
            # código que las rodea.
            if src.startswith('"""', i):
                estado = CODIGO; i += 3; continue

        elif estado == CADENA:
            if ch == '\\':
                i += 2; continue
            if ch == '"':
                estado = CODIGO

        elif estado == CARACTER:
            if ch == '\\':
                i += 2; continue
            if ch == "'":
                estado = CODIGO

        i += 1

    if estado != CODIGO:
        return f"el archivo termina dentro de {'un comentario' if estado == BLOQUE else 'una cadena'}"
    if pila:
        ch, ln = pila[-1]
        return f"'{ch}' abierto en la línea {ln} y nunca cerrado"
    return None


if __name__ == '__main__':
    rutas = sys.argv[1:] or sorted(glob.glob('native-plugins/*/java/mx/controla/convau/*.kt'))
    malos = 0
    for r in rutas:
        p = desbalance(r)
        if p:
            malos += 1
            print(f'  ⚠ {r.split("/")[-1]}: {p}')
    print(f'  {len(rutas)} archivos · {malos or "ninguno"} con problemas')
    sys.exit(1 if malos else 0)
