#!/usr/bin/env python3
"""
sol-gala.py — el Modo Sol de Gala (v441) no se rompe callado.

El Sol de Gala vive en dos sitios y los dos fallan sin avisar:

1. LOS RECURSOS. values-night/colors_gala.xml tiene que traer TODOS los
   nombres de values/colors_gala.xml. Un nombre que falta allá no rompe la
   compilación: con el Sol encendido sale el tono oscuro sobre papel (texto
   claro sobre claro) y nadie lo ve hasta la calle. Y cada valor Sol tiene
   que ser el que da la regla de SolGala.kt (aquí, su espejo en Python),
   salvo las excepciones escritas abajo.

2. LOS COLORES ESCRITOS EN EL CÓDIGO. En las pantallas Gala, todo color
   0xAARRGGBB va dentro de Gala.tono(ctx, …): uno suelto se queda oscuro
   con el Sol. Y Gala.tono nunca recibe un color que salió de un recurso o
   que ya pasó por él: SolGala no es idempotente (la tinta Sol es una
   superficie oscura y pasaría a papel).

Uso:
    python3 herramientas/sol-gala.py            # revisa el repo
    python3 herramientas/sol-gala.py --escribir # reescribe values-night con la regla
    python3 herramientas/sol-gala.py --prueba   # prueba negativa: debe fallar sobre código roto
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIA = os.path.join(RAIZ, 'native-plugins/gala/res/values/colors_gala.xml')
NOCHE = os.path.join(RAIZ, 'native-plugins/gala/res/values-night/colors_gala.xml')

# ── El espejo de SolGala.kt ─────────────────────────────────────────
PAPEL = 0xFFFDF8
TINTA = 0x15120D
ORO = 0x7A5A1E
CONTRASTE = 5.0
SUPERFICIE = 0.03
ENTONADO = 0.12
SOMBRA = 0.35
PAREJAS = {
    0xFFFFFF: 0x15120D, 0xF3EFE6: 0x15120D, 0xF6F1E6: 0x15120D, 0xE7E1D4: 0x2A251C,
    0xEFE7D6: 0x2A251C, 0xCFC9BD: 0x4A443A, 0xA7A196: 0x5E574B, 0x8F897D: 0x6E675B,
    0xD9C08A: 0x7A5A1E, 0xE8D5A6: 0x85642A, 0xF1E2B8: 0x93712F, 0xEBD7A8: 0x86652A,
    0xC7A96C: 0x6A4D17, 0x9CCFAF: 0x1E7A45, 0xE9C47E: 0x8A5A12, 0xF0B8B8: 0xA33A48,
    0x9DB8E8: 0x2F5E9E, 0xCFC2F5: 0x5B4A9E,
}


def luminancia(rgb):
    def canal(v):
        s = v / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4
    return 0.2126 * canal((rgb >> 16) & 0xFF) + 0.7152 * canal((rgb >> 8) & 0xFF) + 0.0722 * canal(rgb & 0xFF)


def contraste(a, b):
    la, lb = luminancia(a), luminancia(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def escalar(rgb, f):
    c = lambda v: max(0, min(255, int(v * f)))
    return (c((rgb >> 16) & 0xFF) << 16) | (c((rgb >> 8) & 0xFF) << 8) | c(rgb & 0xFF)


def mezcla(a, b, t):
    def c(sh):
        x, y = (a >> sh) & 0xFF, (b >> sh) & 0xFF
        return max(0, min(255, int(x + (y - x) * t)))
    return (c(16) << 16) | (c(8) << 8) | c(0)


def oscurecer(rgb):
    for paso in range(51):
        c = escalar(rgb, 1.0 - paso * 0.02)
        if contraste(c, PAPEL) >= CONTRASTE:
            return c
    return 0


def tono(argb):
    alfa = (argb >> 24) & 0xFF
    rgb = argb & 0xFFFFFF
    if rgb in PAREJAS:
        return (alfa << 24) | PAREJAS[rgb]
    if rgb == 0:
        return int(alfa * SOMBRA) << 24
    l = luminancia(rgb)
    if l < SUPERFICIE:
        nuevo = mezcla(PAPEL, ORO, ENTONADO * l / SUPERFICIE)
    elif contraste(rgb, PAPEL) < CONTRASTE:
        nuevo = oscurecer(rgb)
    else:
        nuevo = rgb
    return (alfa << 24) | nuevo


# Lo que en values-night NO sale de la regla, y por qué.
EXCEPCIONES = {
    'gala_fondo': (0xFFFFFDF8, 'el papel exacto del lienzo'),
    'gala_sombra_texto': (0x00000000, 'sobre papel no hay sombra de texto'),
    'gala_sombra_mapa': (0x00000000, 'sobre papel no hay sombra de texto'),
}

# Lo que se lee: tiene que llegar a 5:1 sobre papel con el Sol.
SE_LEE = ['gala_tinta', 'gala_tinta_numero', 'gala_secundario', 'gala_tenue', 'gala_apagado',
          'gala_oro', 'gala_oro_claro', 'gala_salvia', 'gala_ambar', 'gala_rosa', 'gala_acero',
          'gala_lila', 'gala_tinta_tarjeta', 'gala_tinta_telefono']


def leer_colores(ruta):
    out = {}
    for c in ET.parse(ruta).getroot().iter('color'):
        out[c.get('name')] = c.text.strip()
    return out


def a_argb(txt):
    h = txt.lstrip('#')
    if len(h) == 6:
        h = 'FF' + h
    return int(h, 16)


def revisar_recursos(dia, noche):
    fallas = []
    for n in dia:
        if n not in noche:
            fallas.append(f'values-night/colors_gala.xml no trae {n}: con el Sol saldría su tono oscuro')
    for n in noche:
        if n not in dia:
            fallas.append(f'values-night/colors_gala.xml trae {n}, que no existe en values/')
    for n, v in dia.items():
        if n not in noche:
            continue
        esperado = EXCEPCIONES[n][0] if n in EXCEPCIONES else tono(a_argb(v))
        real = a_argb(noche[n])
        if real != esperado:
            fallas.append(f'{n}: values-night dice #{real:08X} y la regla de SolGala da #{esperado:08X}')
    for n in SE_LEE:
        if n in noche:
            c = contraste(a_argb(noche[n]) & 0xFFFFFF, PAPEL)
            if c < CONTRASTE:
                fallas.append(f'{n} con el Sol: {c:.1f}:1 sobre papel (mínimo {CONTRASTE})')
    return fallas


# ── Los colores escritos en el código ───────────────────────────────
LIT = re.compile(r'(?<![\w.])0x([0-9A-Fa-f]{8})(?![\w])')
# Una joya pedida sin su contexto sale con su tono oscuro (GalaJoyas.color(zona)).
JOYA_SIN_CTX = re.compile(r'GalaJoyas\.color\((?:[^(),]|\([^()]*\))*\)')
DOBLE = re.compile(r'Gala\.tono\(\s*[^,()]+(?:\([^()]*\))?\s*,(?!\s*0x)')


def archivos_gala():
    out = []
    for raiz, _, nombres in os.walk(os.path.join(RAIZ, 'native-plugins')):
        for n in nombres:
            if not n.endswith('.kt') or '/test/' in raiz + '/':
                continue
            if n == 'SolGala.kt':
                continue  # la regla misma
            if 'Gala' in n or n in ('MensajeSheet.kt', 'AjustesPanelSheet.kt', 'AjustesZonasSheet.kt', 'MapaZonasView.kt'):
                out.append(os.path.join(raiz, n))
    return sorted(out)


def revisar_codigo(nombre, texto):
    fallas = []
    base = os.path.basename(nombre)
    for i, linea in enumerate(texto.split('\n'), 1):
        sin_com = linea.split('//')[0]
        if 'sol-gala: v432' in linea:
            continue  # el camino de antes en un archivo mixto: no es Gala
        if sin_com.strip().startswith('*'):
            continue
        for m in LIT.finditer(sin_com):
            antes = sin_com[:m.start()]
            if re.search(r'\band\s*$', antes):
                continue  # una máscara (color and 0x00FFFFFF), no un color
            if m.group(1).upper() == '811C9DC5' or sin_com[m.end():m.end() + 1] == 'L':
                continue  # el hash de las joyas
            if base == 'GalaJoyas.kt':
                continue  # la paleta de las joyas: pasa entera por GalaJoyas.color(ctx, …)
            if re.search(r'(?:Gala\.)?\btono\(\s*[^,()]+,\s*$', antes):
                continue
            fallas.append(f'{base}:{i}: 0x{m.group(1)} sin Gala.tono (con el Sol se queda oscuro)')
        if base != 'GalaJoyas.kt':
            for m in JOYA_SIN_CTX.finditer(sin_com):
                fallas.append(f'{base}:{i}: {m.group(0)} sin contexto: con el Sol la joya sale con su tono oscuro (GalaJoyas.color(ctx, …))')
        if base == 'Gala.kt' and 'fun tono' in sin_com:
            continue
        if base == 'GalaJoyas.kt' and 'fun color(ctx' in sin_com:
            continue  # la puerta de las joyas: color(zona) es la paleta escrita
        for m in DOBLE.finditer(sin_com):
            fallas.append(f'{base}:{i}: Gala.tono recibe algo que no es un color escrito ({sin_com[m.start():m.start() + 70].strip()}…): SolGala no es idempotente')
    return fallas


def escribir_noche(dia):
    lineas = ['<?xml version="1.0" encoding="utf-8"?>', '<!--',
              '  EL MODO SOL DE GALA (v441). Los MISMOS nombres que values/colors_gala.xml,',
              '  en papel (#FFFDF8), tinta (#15120D) y oro oscuro (#7A5A1E).',
              '',
              '  «Noche» aquí es el Modo Sol (ver tema/values-night/colors_convau.xml): si',
              '  esta carpeta no llegara al APK, Gala se queda oscura, la de siempre.',
              '',
              '  NO SE EDITA A MANO: sale de la regla de SolGala.kt con',
              '  herramientas/sol-gala.py (opción «escribir»), que también comprueba que',
              '  sigan iguales. Las excepciones a la regla están escritas allá.',
              '-->', '<resources>']
    for n, v in dia.items():
        if n in EXCEPCIONES:
            val, por = EXCEPCIONES[n]
            lineas.append(f'    <!-- {por} -->')
        else:
            val = tono(a_argb(v))
        alfa = (val >> 24) & 0xFF
        txt = f'#{val & 0xFFFFFF:06X}' if alfa == 0xFF else f'#{val:08X}'
        lineas.append(f'    <color name="{n}">{txt}</color>')
    lineas.append('</resources>')
    os.makedirs(os.path.dirname(NOCHE), exist_ok=True)
    with open(NOCHE, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lineas) + '\n')


def prueba_negativa():
    """Cada revisión tiene que fallar sobre lo roto y pasar sobre lo sano."""
    malos = 0
    if not revisar_codigo('X.kt', 'v.setColor(0x14FFFFFF)'):
        print('✗ un color suelto no se detectó'); malos += 1
    if revisar_codigo('X.kt', 'v.setColor(Gala.tono(ctx, 0x14FFFFFF))'):
        print('✗ un color envuelto se marcó'); malos += 1
    if revisar_codigo('X.kt', 'intArrayOf(c, c and 0x00FFFFFF)'):
        print('✗ una máscara se marcó como color'); malos += 1
    if not revisar_codigo('X.kt', 'Gala.tono(ctx, ContextCompat.getColor(ctx, R.color.gala_oro))'):
        print('✗ un recurso pasado por Gala.tono no se detectó'); malos += 1
    if not revisar_codigo('X.kt', 'Gala.tono(ctx, cOro)'):
        print('✗ una variable pasada por Gala.tono no se detectó'); malos += 1
    if not revisar_codigo('X.kt', 'val c = GalaJoyas.color(if (sin) null else z.nombre)'):
        print('✗ una joya sin contexto no se detectó'); malos += 1
    if revisar_codigo('X.kt', 'val c = GalaJoyas.color(ctx, if (sin) null else z.nombre)'):
        print('✗ una joya con contexto se marcó'); malos += 1
    dia = {'gala_tinta': '#F3EFE6', 'gala_oro': '#D9C08A'}
    if not revisar_recursos(dia, {'gala_tinta': '#15120D'}):
        print('✗ un nombre que falta en values-night no se detectó'); malos += 1
    if not revisar_recursos(dia, {'gala_tinta': '#F3EFE6', 'gala_oro': '#7A5A1E'}):
        print('✗ un valor Sol distinto de la regla no se detectó'); malos += 1
    if revisar_recursos(dia, {'gala_tinta': '#15120D', 'gala_oro': '#7A5A1E'}):
        print('✗ la paleta sana se marcó'); malos += 1
    if malos:
        print(f'✗ prueba negativa: {malos} revisiones no se comportan')
        return 1
    print('✓ prueba negativa: las revisiones fallan sobre lo roto y pasan sobre lo sano')
    return 0


def main():
    if '--prueba' in sys.argv:
        return prueba_negativa()
    dia = leer_colores(DIA)
    if '--escribir' in sys.argv:
        escribir_noche(dia)
        print(f'✓ escrito {os.path.relpath(NOCHE, RAIZ)} ({len(dia)} colores)')
    if not os.path.exists(NOCHE):
        print('✗ no existe values-night/colors_gala.xml: el Sol no cambia Gala')
        return 1
    fallas = revisar_recursos(dia, leer_colores(NOCHE))
    archivos = archivos_gala()
    for a in archivos:
        with open(a, encoding='utf-8') as f:
            fallas += revisar_codigo(a, f.read())
    if fallas:
        for f in fallas:
            print('✗', f)
        print(f'✗ sol-gala: {len(fallas)} fallas')
        return 1
    print(f'✓ sol-gala: {len(dia)} colores con su versión Sol y {len(archivos)} archivos Gala sin colores sueltos')
    return 0


if __name__ == '__main__':
    sys.exit(main())
