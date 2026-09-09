#!/usr/bin/env python3
"""
herramientas/pruebas-mic/generar.py — las bases de prueba del lector

Las genera el propio SQLite, y `verdad.json` es lo que ese mismo SQLite
devuelve al leerlas. Asi la comprobacion de `www/lector-sqlite.js` no es
contra lo que yo creo que dice el formato binario: es contra lo que hace
la implementacion de referencia.

Uso:  python3 herramientas/pruebas-mic/generar.py <carpeta>
"""
import sys
import sqlite3, os, json, base64, random, shutil

SALIDA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pruebas-mic'
D = os.path.join(SALIDA, 'bases')
shutil.rmtree(D, ignore_errors=True)
os.makedirs(D, exist_ok=True)
random.seed(7)

def crear(nombre, page_size, construir):
    p = os.path.join(D, nombre + '.db')
    con = sqlite3.connect(p)
    con.execute(f'PRAGMA page_size={page_size}')
    con.execute('VACUUM')
    construir(con)
    con.commit()
    con.execute('PRAGMA journal_mode=DELETE')
    con.close()
    return p

casos = {}

# 1 · tipos, acentos y ñ, nulos, reales, blobs
def c1(con):
    con.execute('CREATE TABLE ListaClientes (fiFolioCU INTEGER, fcNombre TEXT, fnSaldo REAL, fcNota TEXT, foto BLOB)')
    filas = [
        (77643, 'ZUÑIGA MARTÍNEZ JOSÉ', 1234.56, None, b'\x00\x01\x02'),
        (7352,  'Kenia Judith Ruvalcaba Hernández', 0.0, 'Ampliación Unidad Nacional', None),
        (54691, 'GERMAN', -261.0, '', b''),
        (0,     '', 8418.9, 'C. 5 DE MAYO "B"', None),
    ]
    con.executemany('INSERT INTO ListaClientes VALUES (?,?,?,?,?)', filas)
casos['tipos'] = (1024, c1, ['ListaClientes'])

# 2 · muchas filas -> paginas interiores (arbol de verdad)
def c2(con):
    con.execute('CREATE TABLE Creditos (id INTEGER PRIMARY KEY, folio INTEGER, monto REAL, texto TEXT)')
    con.executemany('INSERT INTO Creditos VALUES (?,?,?,?)',
        [(i, 100000+i, i*1.5, 'fila numero %d con relleno para ocupar espacio' % i) for i in range(1, 6001)])
casos['muchas'] = (512, c2, ['Creditos'])

# 3 · desbordamiento: textos larguisimos
def c3(con):
    con.execute('CREATE TABLE Observaciones (id INTEGER PRIMARY KEY, obs TEXT, mas TEXT)')
    con.executemany('INSERT INTO Observaciones VALUES (?,?,?)', [
        (1, 'A'*50, 'corto'),
        (2, 'B'*5000, 'ñ'*3000),
        (3, ('Domicilio con acento é y ñ ' * 800), None),
        (4, 'C'*100000, 'D'*70000),
    ])
casos['desborde'] = (1024, c3, ['Observaciones'])

# 4 · alias del rowid y columnas con comillas y tipos con parentesis
def c4(con):
    con.execute('CREATE TABLE "Refs Cobza" ("fiId" INTEGER PRIMARY KEY, [Nombre Ref] VARCHAR(60), monto DECIMAL(10,2), CONSTRAINT uq UNIQUE (monto))')
    con.executemany('INSERT INTO "Refs Cobza" VALUES (?,?,?)',
        [(5, 'ANA', 10.5), (9, 'LUIS', 20.25), (400, 'MARÍA', 33.0)])
casos['alias'] = (4096, c4, ['Refs Cobza'])

# 5 · pagina grande y tabla vacia
def c5(con):
    con.execute('CREATE TABLE Vacia (a INTEGER, b TEXT)')
    con.execute('CREATE TABLE Una (a INTEGER, b TEXT)')
    con.execute("INSERT INTO Una VALUES (1,'sola')")
casos['grande'] = (65536, c5, ['Vacia', 'Una'])

# 6 · algo parecido al respaldo real: varias tablas, indices, vistas
def c6(con):
    con.execute('CREATE TABLE ListaClientes (fiPaisCU INTEGER, fiCanalCU INTEGER, fiSucursalCU INTEGER, fiFolioCU INTEGER, fcNombreCompleto TEXT, fiDiaPago INTEGER, fdFechaInsercion TEXT, fcColonia TEXT)')
    con.execute('CREATE TABLE Creditos (folioCU INTEGER, fnPagoReq REAL, fnSaldoAtrasado REAL, fnMoratorios REAL, fdFecPrimRecAtr TEXT, fdFechaUltAbono TEXT, fnImporteUltAbono REAL)')
    con.execute('CREATE INDEX ix_cli ON ListaClientes(fiFolioCU)')
    con.execute('CREATE VIEW v_cli AS SELECT * FROM ListaClientes')
    for i in range(1, 251):
        con.execute('INSERT INTO ListaClientes VALUES (?,?,?,?,?,?,?,?)',
            (1, 1, 9305 + (i % 29), 70000+i, 'CLIENTE NUMERO %d CON NOMBRE LARGO' % i,
             1 + (i % 7), '2026-09-08 18:23:00', 'FRACC LOS FRAMBOYANES'))
        for j in range(1 + (i % 3)):
            con.execute('INSERT INTO Creditos VALUES (?,?,?,?,?,?,?)',
                (70000+i, 156.0+i*3, 100.0+i, 56.0, '2026-08-%02d' % (1+(i%28)), '2026-09-%02d' % (1+(i%8)), 50.0+j))
casos['respaldo'] = (4096, c6, ['ListaClientes', 'Creditos'])

verdad = {}
for nombre, (ps, fn, tablas) in casos.items():
    p = crear(nombre, ps, fn)
    con = sqlite3.connect(p)
    con.row_factory = sqlite3.Row
    d = {'archivo': os.path.basename(p), 'tablas': {}}
    for t in tablas:
        cur = con.execute('SELECT * FROM "%s"' % t)
        cols = [c[0] for c in cur.description]
        filas = []
        for r in cur:
            fila = {}
            for c in cols:
                v = r[c]
                if isinstance(v, bytes): v = {'_blob': base64.b64encode(v).decode()}
                fila[c] = v
            filas.append(fila)
        d['tablas'][t] = {'columnas': cols, 'filas': filas}
    con.close()
    verdad[nombre] = d
    print('%-10s %8d bytes  page=%d' % (nombre, os.path.getsize(p), ps))

open(os.path.join(SALIDA, 'verdad.json'), 'w', encoding='utf-8').write(json.dumps(verdad, ensure_ascii=False))
print('verdad.json listo')



# ── La forma del respaldo real ────────────────────────────────

def construir(p, col_pago_req='fnPagoReq'):
    if os.path.exists(p): os.remove(p)
    con = sqlite3.connect(p)
    con.execute('PRAGMA page_size=4096'); con.execute('VACUUM')

    con.execute('''CREATE TABLE ListaClientes (
        fiPaisCU INTEGER, fiCanalCU INTEGER, fiSucursalCU INTEGER, fiFolioCU INTEGER,
        fcNombreCompleto TEXT, fiDiaPago INTEGER, fdFechaInsercion TEXT,
        fcRFC TEXT, fcCLABE TEXT)''')
    con.execute(f'''CREATE TABLE ListaCreditos (
        folioCU INTEGER, fiNumCredito INTEGER, {col_pago_req} REAL, fnPagoSugerido REAL,
        fnSaldoAtrasado REAL, fnMoratorios REAL,
        fdFecPrimRecAtr TEXT, fdFechaUltAbono TEXT, fnImporteUltAbono REAL)''')
    # Existe en el archivo real y NO se lee: 533 referencias personales.
    con.execute('CREATE TABLE RefPersoCobza (folioCU INTEGER, fcNombre TEXT, fcDomicilio TEXT, fcTelefono TEXT)')
    con.execute('CREATE TABLE PlanesPagoOffline (folioCU INTEGER, fnAbonoMin REAL)')

    C = 'INSERT INTO ListaClientes VALUES (?,?,?,?,?,?,?,?,?)'
    K = 'INSERT INTO ListaCreditos VALUES (?,?,?,?,?,?,?,?,?)'
    FD = '2026-09-08 18:23:00'

    # 1 · un solo credito. La n minuscula entre mayusculas es la ñ del banco.
    con.execute(C, (1,1,9305,1,'ZUnIGA MARTINEZ JORGE',3,FD,'ZUMJ800101','012000000000000001'))
    con.execute(K, (1,1,500.0,300.0,444.0,56.0,'2026-08-28','2026-09-02',150.0))

    # 2 · tres creditos. Sugerido solo en dos -> no se suma a medias.
    #     Atraso mas viejo 2026-08-21 (18 dias contra el 8-sep).
    #     Abono mas reciente 2026-09-05 por 299.
    con.execute(C, (1,1,9305,2,'GERMAN',2,FD,'',''))
    con.execute(K, (2,1,100.0,50.0, 90.0,10.0,'2026-08-28','2026-09-01',100.0))
    con.execute(K, (2,2,200.0,None,180.0,20.0,'2026-08-21','2026-09-05',299.0))
    con.execute(K, (2,3,300.0,80.0, 270.0,30.0,'2026-09-01','2026-08-15', 40.0))

    # 3 · duplicado: ficha completa + renglon flaco (solo nombre).
    con.execute(C, (1,1,9305,3,'GERMAN RUVALCABA HERNANDEZ',4,FD,'GRH900101','012'))
    con.execute(C, (1,1,9305,3,'GERMAN RUVALCABA HERNANDEZ',None,None,'',''))
    con.execute(K, (3,1,250.0,120.0,220.0,30.0,'2026-08-30','2026-09-03',80.0))

    # 4 · sin abono nunca: el 1901 del sistema significa "nunca".
    con.execute(C, (1,1,9305,4,'ARACELI MARTINEZ SOLIS',6,FD,'',''))
    con.execute(K, (4,1,912.0,400.0,850.0,62.0,'2026-09-06','1901-01-01',0.0))

    # 5 · renglon flaco SIN credito detras: se aparta, no se crea.
    con.execute(C, (1,1,9305,5,'CLIENTE SOLO NOMBRE',None,FD,'',''))

    # Ruido que no debe leerse.
    con.execute('INSERT INTO RefPersoCobza VALUES (1,?,?,?)', ('VECINA DE ENFRENTE','CALLE 5','8340000000'))
    con.execute('INSERT INTO PlanesPagoOffline VALUES (1,0.0)')

    con.commit(); con.close()
    return p

p1 = construir(os.path.join(D, 'mic.db'))
p2 = construir(os.path.join(D, 'mic-columna-cambiada.db'), col_pago_req='fnPagoRequeridoNuevo')
for p in (p1, p2):
    print('%-32s %7d bytes' % (os.path.basename(p), os.path.getsize(p)))

# ── Una cartera en JSON con los casos raros de la de verdad ───
# El humo necesita un archivo con la MISMA forma que el real para poder
# correr en el CI, donde la cartera de Angel no existe (ni debe: trae
# RFC, CLABE y referencias personales). Los casos limite van dentro a
# proposito, uno por cada regla que se descubrio mirando los 207:
# requerido en 0, abono de 0, renglon flaco y sugerido menor.
import json as _json
_clientes = []
for i in range(1, 61):
    _clientes.append({
        'folioCU': 70000 + i,
        'numCliente': '#01-01-%05d-%07d' % (9305 + (i % 29), 70000 + i),
        'nombre': 'CLIENTE DE PRUEBA NUMERO %d' % i,
        'telefono': '834%07d' % i,
        'domicilio': 'CALLE %d NUMERO %d' % (i, i * 3),
        'zona': 'Zona %d' % (1 + i % 12),
        'poblacion': 'Ciudad Victoria' if i % 8 else 'Jaumave',
        'cp': '87014',
        'lat': 23.75 + i / 1000.0, 'lng': -99.17 - i / 1000.0,
        'diaPago': ['Domingo','Lunes','Martes','Miercoles','Jueves','Viernes','Sabado'][i % 7],
        'pagoRequerido': 156.0 + i * 7,
        'pagoSugerido': 200.0 + i * 9,
        'semanasAtraso': i % 9,
        'fechaUltAbono': '2026-08-%02d' % (1 + i % 28),
        'importeUltAbono': 50.0 + i,
        'fechaDato': '2026-09-%02d 17:39:31' % (1 + i % 8),
    })
# requerido en 0 + renglon flaco: todo vacio menos la cifra
_clientes[0].update({'pagoRequerido': 0.0, 'pagoSugerido': None, 'semanasAtraso': None,
                     'fechaUltAbono': None, 'importeUltAbono': 0, 'telefono': '',
                     'domicilio': '', 'zona': '(Sin zona)', 'poblacion': '', 'diaPago': None})
# otro flaco, este si con cifra util
_clientes[1].update({'telefono': '', 'domicilio': '', 'zona': '(Sin zona)',
                     'poblacion': '', 'diaPago': None, 'pagoSugerido': None, 'semanasAtraso': None})
# abono con importe 0: fecha si, dinero no
_clientes[2]['importeUltAbono'] = 0.0
# sugerido MENOR que el requerido
_clientes[3].update({'pagoRequerido': 696.0, 'pagoSugerido': 43.0})
# la n minuscula entre mayusculas que el banco usa por ñ
_clientes[4]['nombre'] = 'ZUnIGA MARTINEZ JORGE'

_salida = {'meta': {'origen': 'ejemplo para pruebas', 'corteRespaldo': '2026-09-08 18:23',
                    'clientes': len(_clientes)},
           'clientes': _clientes}
_p = os.path.join(SALIDA, 'cartera-ejemplo.json')
open(_p, 'w', encoding='utf-8').write(_json.dumps(_salida, ensure_ascii=False))
print('%-32s %7d bytes' % ('cartera-ejemplo.json', os.path.getsize(_p)))
