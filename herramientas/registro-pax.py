#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
REGISTRO-PAX — abre lo que grabó el Bluebird de la app del banco (v538) y,
desde la v541, los chats con los clientes que grabó el celular (WhatsApp y
Business).

De dónde sale: el celular lo manda desde Ajustes → «Lo que grabó el Bluebird»
→ Compartir («registro-app-del-banco-AAAA-MM-DD-N.txt») o desde Ajustes →
«Chats grabados de WhatsApp» → Compartir («registro-whatsapp-AAAA-MM-DD-N.txt»).
Los dos tienen el mismo formato: después de un encabezado, cada renglón
«parte» trae, separados por tabulador, el día, la clave, cuántos renglones trae
y esos renglones (un JSON cada uno) comprimidos con gzip en Base64. El formato
lo escribe GrabadoraPax.kt (nucleo) y el encabezado del archivo dice qué es
cada letra. Los chats llevan además el renglón «c» (GrabadoraWhatsApp.kt): ahí
empieza el chat de un cliente (la app, su clave en Conv·AU, su nombre y el
título del chat), y lo que sigue es de ese chat hasta el siguiente «c».

USO
  python3 -I herramientas/registro-pax.py ARCHIVO.txt [MÁS.txt …] [--salida CARPETA] [--desfase -6]

Escribe en CARPETA (por omisión «registro-pax/» o, con los chats,
«registro-whatsapp/», junto al primer archivo):
  · renglones.jsonl — todos los renglones, en orden y descomprimidos, con su día;
  · pantallas.txt   — cada pantalla armada con su esqueleto: un nodo por renglón,
                      con sangría, clase, id, banderas, caja y textos, y entre una
                      y otra lo que hizo el gestor;
  · resumen.txt     — por día: partes, pantallas, eventos y formas de pantalla
                      (y los chats, si hay); las ventanas, los ids tocados, los
                      textos más vistos y cuántas veces se grabó cada chat.

NADA DE LO QUE SALE VA AL REPO: trae datos de clientes (CLAUDE.md §10 y §13).
Lo que se aprenda de la app del banco va escrito a mano en un documento; lo
de los chats, en lo que se cambie del generador de mensajes.
"""
import argparse
import base64
import collections
import gzip
import json
import os
import sys
from datetime import datetime, timedelta, timezone


def leer_partes(rutas):
    """Las partes de los archivos, sin repetir (día, clave), en orden."""
    vistas = {}
    for ruta in rutas:
        with open(ruta, encoding='utf-8') as f:
            for n, linea in enumerate(f, 1):
                linea = linea.rstrip('\n')
                if not linea.startswith('parte\t'):
                    continue
                campos = linea.split('\t')
                if len(campos) != 5:
                    print(f'{ruta}:{n}: la parte trae {len(campos)} campos y no 5', file=sys.stderr)
                    continue
                _, dia, clave, cuantos, z = campos
                try:
                    texto = gzip.decompress(base64.b64decode(z)).decode('utf-8')
                    renglones = [json.loads(r) for r in texto.split('\n') if r]
                except Exception as e:
                    print(f'{ruta}:{n}: no se pudo abrir la parte {dia}/{clave}: {e}', file=sys.stderr)
                    continue
                if cuantos.isdigit() and int(cuantos) != len(renglones):
                    print(f'{ruta}:{n}: la parte {dia}/{clave} dice {cuantos} renglones y trae {len(renglones)}', file=sys.stderr)
                vistas[(dia, clave)] = renglones
    return [(dia, clave, vistas[(dia, clave)]) for dia, clave in sorted(vistas)]


def hora(ms, zona):
    if not isinstance(ms, (int, float)):
        return '??:??:??'
    return datetime.fromtimestamp(ms / 1000, zona).strftime('%H:%M:%S')


def corto(clase):
    return (clase or '?').rsplit('.', 1)[-1]


def id_corto(i):
    return (i or '').split(':id/', 1)[-1]


def caja(c):
    return '[' + ','.join(str(x) for x in c) + ']'


def renglon_nodo(base, textos, cambian, movida):
    prof, clase, vid, fijos, l, t, r, b, hijos, coleccion = base
    partes = ['  ' * prof + corto(clase)]
    if vid:
        partes.append('#' + id_corto(vid))
    banderas = (fijos or '') + (cambian or '')
    if banderas:
        partes.append('{' + banderas + '}')
    if coleccion:
        partes.append('(' + str(coleccion) + ')')
    partes.append(caja(movida or [l, t, r, b]))
    if textos:
        nombres = ['', 'desc', 'pista', 'estado', 'panel']
        for k, v in enumerate(textos):
            if v is None:
                continue
            partes.append(('«' if k == 0 else nombres[k] + '«') + v.replace('\n', '⏎') + '»')
    return ' '.join(partes)


APPS = {'com.whatsapp': 'WhatsApp', 'com.whatsapp.w4b': 'WhatsApp Business'}


def inicio_chat(r):
    """El renglón «c»: de quién es el chat que empieza y en qué app."""
    quien = r.get('n') or r.get('cl') or '?'
    app = APPS.get(r.get('pk'), r.get('pk') or '?')
    titulo = f' · título «{r["ti"]}»' if r.get('ti') else ''
    return f'chat del cliente {quien} en {app}{titulo}'


def evento(r):
    k = r.get('k')
    nombre = {'t': 'toque', 'x': 'escribe', 'd': 'desliza', 's': 'elige', 'v': 'ventana'}.get(k, k)
    if r.get('o'):
        return f'{nombre} (en pantalla de contraseña o NIP, sin detalle)'
    if k == 'v':
        return f'ventana {r.get("a", "?")}' + (f' «{r["x"]}»' if r.get('x') else '')
    trozos = [nombre + (' largo' if r.get('l') else '')]
    if r.get('id'):
        trozos.append('#' + id_corto(r['id']))
    elif r.get('c'):
        trozos.append(corto(r['c']))
    if r.get('x') is not None:
        trozos.append('«' + str(r['x']).replace('\n', '⏎') + '»')
    if r.get('s'):
        trozos.append('desc«' + r['s'] + '»')
    if k == 'x':
        trozos.append(f'(largo {r.get("n")}, +{r.get("a", "?")} −{r.get("q", "?")})')
    if k == 'd':
        trozos.append(f'(de {r.get("de", "?")} a {r.get("ha", "?")} de {r.get("n", "?")}, y={r.get("y", "?")})')
    if r.get('b'):
        trozos.append(caja(r['b']))
    return ' '.join(trozos)


def main():
    ap = argparse.ArgumentParser(description='Abre lo que grabó el Bluebird de la app del banco o los chats que grabó el celular.')
    ap.add_argument('archivos', nargs='+')
    ap.add_argument('--salida')
    ap.add_argument('--desfase', type=float, default=-6.0, help='horas respecto a UTC (Victoria: -6)')
    a = ap.parse_args()
    zona = timezone(timedelta(hours=a.desfase))
    carpeta = 'registro-whatsapp' if os.path.basename(a.archivos[0]).startswith('registro-whatsapp-') else 'registro-pax'
    salida = a.salida or os.path.join(os.path.dirname(os.path.abspath(a.archivos[0])), carpeta)
    os.makedirs(salida, exist_ok=True)

    partes = leer_partes(a.archivos)
    if not partes:
        sys.exit('No hay ninguna parte en esos archivos.')

    por_dia = collections.OrderedDict()
    ventanas = collections.Counter()
    tocados = collections.Counter()
    textos_vistos = collections.Counter()
    chats = collections.Counter()
    esqueletos = {}
    with open(os.path.join(salida, 'renglones.jsonl'), 'w', encoding='utf-8') as fj, \
            open(os.path.join(salida, 'pantallas.txt'), 'w', encoding='utf-8') as fp:
        for dia, clave, renglones in partes:
            d = por_dia.setdefault(dia, collections.Counter())
            d['partes'] += 1
            for r in renglones:
                fj.write(json.dumps(dict(r, dia=dia), ensure_ascii=False) + '\n')
                k = r.get('k')
                if k == 'i':
                    continue
                if k == 'c':
                    d['chats'] += 1
                    chats[inicio_chat(r)] += 1
                    fp.write(f'\n#### {dia} {hora(r.get("t"), zona)} · empieza el {inicio_chat(r)}\n')
                    continue
                if k == 'e':
                    esqueletos[(dia, r['f'])] = r['n']
                    d['esqueletos'] += 1
                    continue
                if k == 'p':
                    d['pantallas'] += 1
                    nodos = esqueletos.get((dia, r.get('f')))
                    fp.write(f'\n== {dia} {hora(r.get("t"), zona)} · {r.get("a") or "sin ventana"} · forma {r.get("f")}\n')
                    if nodos is None:
                        fp.write('   (sin su esqueleto: la parte que lo traía no vino)\n')
                        continue
                    textos = {x[0]: x[1:] for x in r.get('x', [])}
                    cambian = {x[0]: x[1] for x in r.get('d', [])}
                    movidas = {x[0]: x[1:] for x in r.get('b', [])}
                    for i, base in enumerate(nodos):
                        fp.write(renglon_nodo(base, textos.get(i), cambian.get(i), movidas.get(i)) + '\n')
                        t = textos.get(i)
                        if t and t[0]:
                            textos_vistos[t[0]] += 1
                    continue
                d['eventos'] += 1
                fp.write(f'   · {hora(r.get("t"), zona)} {evento(r)}\n')
                if k == 'v' and r.get('a'):
                    ventanas[r['a']] += 1
                if k == 't' and not r.get('o'):
                    tocados[(id_corto(r.get('id')) or corto(r.get('c'))) + (' «' + str(r['x']) + '»' if r.get('x') else '')] += 1

    lineas = [f'Partes: {len(partes)} · días: {len(por_dia)}', '']
    for dia, c in por_dia.items():
        lineas.append(f'{dia}: {c["partes"]} partes · {c["pantallas"]} pantallas · {c["eventos"]} eventos · {c["esqueletos"]} formas de pantalla'
                      + (f' · {c["chats"]} chats' if c['chats'] else ''))
    cuentas = [('Ventanas', ventanas, 40), ('Lo más tocado', tocados, 60), ('Textos más vistos', textos_vistos, 120)]
    if chats:
        cuentas.insert(0, ('Chats (cuántas veces empezó a grabarse cada uno)', chats, 200))
    for titulo, cuenta, n in cuentas:
        lineas += ['', titulo + ':'] + [f'  {v:6d}  {k}' for k, v in cuenta.most_common(n)]
    with open(os.path.join(salida, 'resumen.txt'), 'w', encoding='utf-8') as fr:
        fr.write('\n'.join(lineas) + '\n')
    print('\n'.join(lineas[:len(por_dia) + 2]))
    print(f'\nListo en {salida}: renglones.jsonl · pantallas.txt · resumen.txt')


if __name__ == '__main__':
    main()
