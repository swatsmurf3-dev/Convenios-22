#!/usr/bin/env python3
"""
referencias-banco.py — saca las referencias personales de los archivos del
banco (Backup.sqlite / AdnPock7.sqlite en Base64 dentro de un .txt) para
cargarlas en el cliente como `referencias` (v456).

La app NO escribe este campo: lo escribe quien procesa los archivos del banco,
igual que la ruta (`ordenRuta`). Este script solo arma el JSON:

    { "#01-01-09364-1709437": [ {"nombre": "Juana Pérez Zúñiga", "telefono": "8342051187"}, … ], … }

La llave es el número de cliente completo, CON el `#` del principio:
#pais(2)-canal(2)-sucursal(5)-folio(7) (CLAUDE.md §10). Es tal cual el
`numCliente` de Firebase: hasta el 6-oct salía sin `#` y no casaba con ningún
cliente. Se escribe en `clientes/<clave>/referencias` del cliente con ese
`numCliente`, sin tocar nada más del cliente. Cómo se cruza y se escribe:
herramientas/archivos-del-banco.md.

Reglas (CLAUDE.md §10 y §11):
  · Tabla `RefPersoCobza`. Teléfono: el celular si trae 10 dígitos; si no, el
    fijo de 10, o la lada + el fijo; un fijo de 7 sin lada, tal cual (la lada
    no se inventa); si no, vacío (se enseña «Sin teléfono»).
  · Texto sucio: una `n` minúscula entre mayúsculas es `Ñ`. Los acentos
    perdidos no se inventan.
  · Sin repetir el mismo teléfono en un cliente.
  · Las referencias solo sirven para localizar al titular: el recado de la app
    no habla del crédito. No entran al generador de mensajes de cobro.

Uso:
    python3 -I herramientas/referencias-banco.py Backup.sqlite-26.txt [AdnPock7.sqlite-26.txt …] > referencias.json
    python3 -I herramientas/referencias-banco.py --resumen archivo.txt …   (solo cuenta, sin datos personales)
"""
import base64
import json
import re
import sqlite3
import sys
import tempfile
import os


def abrir(ruta_txt):
    """Decodifica el Base64 a un archivo temporal y lo abre solo para leer."""
    datos = base64.b64decode(open(ruta_txt, 'rb').read())
    if not datos.startswith(b'SQLite format 3'):
        raise SystemExit(f'{ruta_txt}: no es un SQLite en Base64')
    fd, tmp = tempfile.mkstemp(suffix='.sqlite')
    with os.fdopen(fd, 'wb') as f:
        f.write(datos)
    return sqlite3.connect('file:' + tmp + '?mode=ro', uri=True), tmp


def limpio(s):
    s = re.sub(r'\s+', ' ', (s or '').strip())
    # «MUnOZ» → «MUÑOZ»: n minúscula entre mayúsculas.
    return re.sub(r'(?<=[A-ZÁÉÍÓÚÜ])n(?=[A-ZÁÉÍÓÚÜ])', 'Ñ', s)


def digitos(s):
    return re.sub(r'\D', '', s or '')


def telefono(lada, fijo, cel):
    c = digitos(cel)
    if len(c) >= 10:
        return c[-10:]
    f = digitos(fijo)
    if len(f) >= 10:
        return f[-10:]
    l = digitos(lada)
    if f and len(l + f) >= 10:
        return (l + f)[-10:]
    # Un fijo de 7 dígitos sin lada se deja tal cual: la lada no se inventa
    # (Victoria y Jaumave tienen distinta). Se puede copiar; sin 10 dígitos no hay recado.
    if len(f) == 7:
        return f
    return ''


def num_cliente(pais, canal, suc, folio):
    try:
        return f'#{int(pais):02d}-{int(canal):02d}-{int(suc):05d}-{int(folio):07d}'
    except (TypeError, ValueError):
        return ''


def referencias(rutas):
    out = {}
    for ruta in rutas:
        con, tmp = abrir(ruta)
        try:
            tablas = {r[0] for r in con.execute("select name from sqlite_master where type='table'")}
            if 'RefPersoCobza' not in tablas:
                continue
            q = ('select fiPaisCU, fiCanalCU, fiSucursalCU, fiFolioCU, fcNombre, fcAPaterno, fcAMaterno, '
                 'fcLada, fcTelefono, fcTelefCel from RefPersoCobza order by fiIdRef')
            for pais, canal, suc, folio, n, ap, am, lada, fijo, cel in con.execute(q):
                k = num_cliente(pais, canal, suc, folio)
                if not k:
                    continue
                nombre = limpio(' '.join(x for x in (n, ap, am) if x and x.strip()))
                tel = telefono(lada, fijo, cel)
                if not nombre and not tel:
                    continue
                lista = out.setdefault(k, [])
                if any((tel and r['telefono'] == tel) or (not tel and r['nombre'] == nombre) for r in lista):
                    continue
                lista.append({'nombre': nombre or 'Referencia sin nombre', 'telefono': tel})
        finally:
            con.close()
            os.unlink(tmp)
    return out


def main(args):
    resumen = '--resumen' in args
    rutas = [a for a in args if a != '--resumen']
    if not rutas:
        raise SystemExit(__doc__)
    refs = referencias(rutas)
    if resumen:
        total = sum(len(v) for v in refs.values())
        con_tel = sum(1 for v in refs.values() for r in v if r['telefono'])
        print(f'{total} referencias de {len(refs)} clientes · con teléfono {con_tel}')
        return
    json.dump(refs, sys.stdout, ensure_ascii=False, indent=1)
    print()


if __name__ == '__main__':
    main(sys.argv[1:])
