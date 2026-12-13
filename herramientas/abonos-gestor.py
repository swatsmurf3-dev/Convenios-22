#!/usr/bin/env python3
"""
abonos-gestor.py — los días con abono a gestor de las últimas 12 semanas, por
cliente, para cargarlos en el cliente como `abonosGestor` (v555, PLAN-GALA.md
§68). La app no escribe este campo: lo lee (AbonosGestor.kt) para la insignia
«$», el renglón nuevo de la lista y el filtro «Abonan con gestor».

    clientes/<k>/abonosGestor = {"f": "2026-12-11", "dias": {"2026-12-06": 1, "2026-11-28": 0}}

De dónde sale (tablas-del-banco.md, «Historia y gestiones»):
  · `HistorialGestiones` del Backup, con `idGestion` 1 (ABONO) y `fiMedio` 1
    (gestor de cobranza), por `fdFechaGestion`.
  · 1 = lo registró el dueño del handheld de ese Backup (`fcNumEmpleado` igual
    a `Empleado.fcEmpNo`): el gestor de esta cartera. 0 = otro gestor. Un día
    con dos abonos cuenta una vez, y es 1 si alguno fue suyo.
  · Solo los días de las 12 semanas (84 días) que terminan en la fecha del
    dato `f`: la más reciente de `ListaClientes.fdFechaInsercion` (si no viene,
    de `fdFechaGestion`) o la de --hoy.
  · Se juntan con los días del campo que ya estaba (los Backups pierden
    alrededor del 2.5 % de las filas viejas): un día queda en 1 si alguno de
    los dos lo dice. Lo que sale de las 12 semanas se cae; si no queda ningún
    día, el campo se quita (null).
  · Varios Backups se juntan igual, pero tienen que ser del mismo handheld:
    «tuyo» es del dueño del Backup.
  · Sin números de empleado ni importes: el campo no los lleva.

La llave (archivos-del-banco.md, «La llave»): cada `numCliente` de la copia de
`clientes` se traduce a (país, canal, sucursal, folio) sin reescribirlo; un
cliente repetido con dos formatos recibe el campo en las dos llaves.

Nunca imprime nombres, números de cliente o de empleado, ni las llaves de
Firebase: solo cuentas. El PATCH multi-ruta va a un archivo FUERA del repo (trae
las llaves) y se escribe como dice archivos-del-banco.md, «Antes de escribir»:
con la copia de `clientes` para revertir, el OK de Angel y un solo PATCH.

Uso (los archivos del banco y la copia, como datos: python3 -I y en su carpeta):
    python3 -I herramientas/abonos-gestor.py --clientes clientes.json --salida /fuera/del/repo/abonos.json Backup.sqlite-NN.txt [más…]
    python3 -I herramientas/abonos-gestor.py --resumen [--clientes clientes.json] [--hoy AAAA-MM-DD] Backup.sqlite-NN.txt [más…]
Acepta el `.txt` del banco (SQLite en Base64) o el `.sqlite` ya decodificado.
"""
import base64
import datetime as dt
import json
import os
import re
import sqlite3
import sys
import tempfile

CAMPO = 'abonosGestor'
VENTANA_DIAS = 84        # AbonosGestor.VENTANA_DIAS: 12 semanas, hoy incluido
TUYOS_SEGUIDO = 2        # AbonosGestor.TUYOS_SEGUIDO
GESTOR_SEGUIDO = 3       # AbonosGestor.GESTOR_SEGUIDO
GESTOR_RECIENTE_DIAS = 28  # AbonosGestor.GESTOR_RECIENTE_DIAS
LL = 'fiPaisCU, fiCanalCU, fiSucursalCU, fiFolioCU'
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def abrir(ruta):
    """El Backup en solo lectura: el `.txt` se decodifica a un archivo temporal (se borra al cerrar)."""
    if ruta.endswith('.sqlite') or ruta.endswith('.db'):
        return sqlite3.connect('file:' + os.path.abspath(ruta) + '?mode=ro', uri=True), None
    datos = base64.b64decode(open(ruta, 'rb').read())
    if not datos.startswith(b'SQLite format 3'):
        raise SystemExit(f'{os.path.basename(ruta)}: no es un SQLite en Base64')
    fd, tmp = tempfile.mkstemp(suffix='.sqlite')
    with os.fdopen(fd, 'wb') as f:
        f.write(datos)
    return sqlite3.connect('file:' + tmp + '?mode=ro', uri=True), tmp


def fecha(v):
    """«2026-12-06 10:42:00» o «2026-12-06» → date; las de 1900 y 1901 son «sin fecha»."""
    s = str(v or '').strip()
    m = re.match(r'^(\d{4})-(\d{1,2})-(\d{1,2})', s) or None
    if m:
        a, me, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})', s)
        if not m:
            return None
        d, me, a = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if a <= 1901:
        return None
    try:
        return dt.date(a, me, d)
    except ValueError:
        return None


def entero(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def llave(num):
    """Un `numCliente` en cualquiera de sus formatos → (país, canal, sucursal, folio); None si no casa con el banco."""
    s = str(num or '').strip().lstrip('#').strip()
    if not s:
        return None
    if re.fullmatch(r'\d+(-\d+){3}', s):
        p = [int(x) for x in s.split('-')]
        return tuple(p)
    # Todo junto: país 2, canal 2, sucursal 5 y el folio (con o sin ceros).
    if re.fullmatch(r'\d{10,}', s):
        return int(s[0:2]), int(s[2:4]), int(s[4:9]), int(s[9:])
    return None


def es_tuyo(v):
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return v == 1
    return str(v).strip() == '1'


def leer_backup(ruta):
    """(dueños del handheld, fecha del dato, {(país, canal, sucursal, folio): {día: tuyo}}) de un Backup."""
    con, tmp = abrir(ruta)
    try:
        tablas = {r[0] for r in con.execute("select name from sqlite_master where type='table'")}
        nombre = os.path.basename(ruta)
        if 'HistorialGestiones' not in tablas:
            raise SystemExit(f'{nombre}: no trae HistorialGestiones (¿es un Backup?)')
        if 'Empleado' not in tablas:
            raise SystemExit(f'{nombre}: no trae Empleado: no se sabe quién es el dueño del handheld')
        duenos = {(r[0] or '').strip() for r in con.execute('select fcEmpNo from Empleado')} - {''}
        if not duenos:
            raise SystemExit(f'{nombre}: Empleado viene vacío: no se sabe quién es el dueño del handheld')
        insercion = None
        if 'ListaClientes' in tablas:
            fs = [fecha(r[0]) for r in con.execute('select fdFechaInsercion from ListaClientes')]
            fs = [f for f in fs if f]
            insercion = max(fs) if fs else None
        dias = {}
        ultima = None
        q = f'select {LL}, fcNumEmpleado, idGestion, fiMedio, fdFechaGestion from HistorialGestiones'
        for pais, canal, suc, folio, emp, gestion, medio, cuando in con.execute(q):
            d = fecha(cuando)
            if not d:
                continue
            ultima = d if ultima is None or d > ultima else ultima
            if entero(gestion) != 1 or entero(medio) != 1:
                continue
            k = (entero(pais), entero(canal), entero(suc), entero(folio))
            if None in k:
                continue
            por_dia = dias.setdefault(k, {})
            por_dia[d] = por_dia.get(d, False) or (emp or '').strip() in duenos
        return duenos, insercion or ultima, dias
    finally:
        con.close()
        if tmp:
            os.unlink(tmp)


def nivel(por_dia, hoy):
    """El nivel de AbonosGestor.de: 1 te abona seguido, 2 te abonó una vez, 3 seguido con gestor; None."""
    vivos = {d: t for d, t in por_dia.items() if 0 <= (hoy - d).days < VENTANA_DIAS}
    if not vivos:
        return None
    tuyos = sum(1 for t in vivos.values() if t)
    if tuyos >= TUYOS_SEGUIDO:
        return 1
    if tuyos == 1:
        return 2
    if len(vivos) >= GESTOR_SEGUIDO and (hoy - max(vivos)).days <= GESTOR_RECIENTE_DIAS:
        return 3
    return None


def de_firebase(campo):
    """Los días del campo que ya estaba ({día: tuyo}); vacío si no hay o no se entiende."""
    if not isinstance(campo, dict) or not isinstance(campo.get('dias'), dict):
        return {}
    out = {}
    for k, v in campo['dias'].items():
        d = fecha(k)
        if d:
            out[d] = out.get(d, False) or es_tuyo(v)
    return out


def cargar_clientes(ruta):
    datos = json.load(open(ruta, encoding='utf-8'))
    if isinstance(datos, dict) and isinstance(datos.get('clientes'), dict):
        datos = datos['clientes']
    if not isinstance(datos, dict):
        raise SystemExit('La copia de clientes no es un objeto {llave: cliente}.')
    return {k: v for k, v in datos.items() if isinstance(v, dict)}


def fuera_del_repo(ruta):
    r = os.path.realpath(ruta)
    return not (r == RAIZ or r.startswith(RAIZ + os.sep))


def main(args):
    resumen = False
    clientes_ruta = salida = hoy_txt = None
    rutas = []
    i = 0
    while i < len(args):
        a = args[i]
        if a == '--resumen':
            resumen = True
        elif a in ('--clientes', '--salida', '--hoy') and i + 1 < len(args):
            i += 1
            if a == '--clientes':
                clientes_ruta = args[i]
            elif a == '--salida':
                salida = args[i]
            else:
                hoy_txt = args[i]
        elif a.startswith('--'):
            raise SystemExit(f'No conozco {a}.\n' + __doc__)
        else:
            rutas.append(a)
        i += 1
    if not rutas:
        raise SystemExit(__doc__)
    if not resumen and (not clientes_ruta or not salida):
        raise SystemExit('Para armar el PATCH hacen falta --clientes (la copia) y --salida (fuera del repo).')
    if salida and not fuera_del_repo(salida):
        raise SystemExit('--salida tiene que quedar fuera del repo: el PATCH trae las llaves de los clientes.')

    duenos = None
    f = None
    banco = {}
    for ruta in rutas:
        d, fr, dias = leer_backup(ruta)
        if duenos is None:
            duenos = d
        elif d != duenos:
            raise SystemExit('Los Backups son de handhelds distintos: pasa solo los del mismo gestor.')
        if fr and (f is None or fr > f):
            f = fr
        for k, por_dia in dias.items():
            dst = banco.setdefault(k, {})
            for dia, tuyo in por_dia.items():
                dst[dia] = dst.get(dia, False) or tuyo
    if hoy_txt:
        f = fecha(hoy_txt)
        if not f:
            raise SystemExit('--hoy va como AAAA-MM-DD.')
    if f is None:
        raise SystemExit('Ningún Backup trae fechas: no hay fecha del dato.')
    desde = f - dt.timedelta(days=VENTANA_DIAS - 1)

    def ventana(por_dia):
        return {d: t for d, t in por_dia.items() if desde <= d <= f}

    con_dias = {k: v for k, v in ((k, ventana(v)) for k, v in banco.items()) if v}
    n_dias = sum(len(v) for v in con_dias.values())
    n_tuyos = sum(1 for v in con_dias.values() for t in v.values() if t)
    print(f'{len(rutas)} Backup(s) · fecha del dato {f.isoformat()} · ventana desde {desde.isoformat()}')
    print(f'Banco: {len(con_dias)} clientes con abono a gestor en 12 semanas · {n_dias} días · {n_tuyos} del dueño del handheld')

    def contar_niveles(dias_por_cliente):
        n = {1: 0, 2: 0, 3: 0}
        for por_dia in dias_por_cliente:
            x = nivel(por_dia, f)
            if x:
                n[x] += 1
        return n

    if not clientes_ruta:
        n = contar_niveles(con_dias.values())
        print(f'Niveles al {f.isoformat()}: te abona seguido {n[1]} · te abonó una vez {n[2]} · seguido con gestor {n[3]}')
        return

    clientes = cargar_clientes(clientes_ruta)
    por_llave = {}
    for k, c in clientes.items():
        t = llave(c.get('numCliente'))
        if t:
            por_llave.setdefault(t, []).append(k)
    casan = [t for t in con_dias if t in por_llave]
    patch = {}
    nuevos = cambian = quitan = iguales = 0
    finales = {}
    for k, c in clientes.items():
        t = llave(c.get('numCliente'))
        antes = de_firebase(c.get(CAMPO))
        nuevo = dict(ventana(antes))
        for dia, tuyo in con_dias.get(t, {}).items() if t else ():
            nuevo[dia] = nuevo.get(dia, False) or tuyo
        if nuevo:
            finales[k] = nuevo
        if nuevo == antes and (nuevo or c.get(CAMPO) is None):
            iguales += 1
            continue
        if not nuevo:
            if c.get(CAMPO) is not None:
                patch[f'{k}/{CAMPO}'] = None
                quitan += 1
            continue
        patch[f'{k}/{CAMPO}'] = {'f': f.isoformat(),
                                 'dias': {d.isoformat(): 1 if tuyo else 0 for d, tuyo in sorted(nuevo.items())}}
        if c.get(CAMPO) is None:
            nuevos += 1
        else:
            cambian += 1
    print(f'Copia de clientes: {len(clientes)} · casan {len(casan)} de {len(con_dias)} del banco '
          f'({sum(len(por_llave[t]) for t in casan)} llaves) · sin casar {len(con_dias) - len(casan)}')
    n = contar_niveles(finales.values())
    print(f'Niveles al {f.isoformat()} en la cartera: te abona seguido {n[1]} · te abonó una vez {n[2]} · '
          f'seguido con gestor {n[3]}')
    print(f'PATCH: {len(patch)} rutas · campo nuevo {nuevos} · cambia {cambian} · se quita {quitan} · sin cambio {iguales}')
    if resumen:
        return
    with open(salida, 'w', encoding='utf-8') as out:
        json.dump(patch, out, ensure_ascii=False, indent=1, sort_keys=True)
        out.write('\n')
    print('PATCH escrito fuera del repo. Antes de mandarlo: archivos-del-banco.md, «Antes de escribir».')


if __name__ == '__main__':
    main(sys.argv[1:])
