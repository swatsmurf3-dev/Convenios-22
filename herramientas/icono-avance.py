#!/usr/bin/env python3
"""
ICONO «EL AVANCE» (v448) — genera el ícono de la app en todas las densidades.

Un anillo de 12 pagos que se llena de oro (9 en oro, el 10.º encendido, 2
por llenar) con la palomita del convenio cumplido, sobre el negro de Gala
(#0B0B0D). Sin letras ni iniciales: sirve para todos los gestores. Es el
ícono A del lienzo «Gala · ícono e intro» (PLAN-GALA.md §20).

Escribe en resources/android-icons/ (lo copia el CI a android/app/src/main/res):
  mipmap-*/ic_launcher_background.png   capa de fondo (108 dp)
  mipmap-*/ic_launcher_foreground.png   capa del anillo (108 dp, dentro de la zona segura de 66 dp)
  mipmap-*/ic_launcher_monochrome.png   silueta para los íconos temáticos (Android 13+)
  mipmap-*/ic_launcher.png              compuesto, cuadrado redondeado (Android 7 y anteriores)
  mipmap-*/ic_launcher_round.png        compuesto, redondo

El ícono de antes (v447) quedó tal cual en resources/android-icons-v447/:
para regresar, se copia esa carpeta encima de resources/android-icons/.

Uso:  python3 herramientas/icono-avance.py [--salida DIR] [--muestra archivo.png]
Necesita Pillow. No corre en el CI: los PNG van en el repo.
"""
import argparse
import math
import os

from PIL import Image, ImageDraw, ImageFilter

DENSIDADES = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}

NEGRO = (11, 11, 13)
ORO = (217, 192, 138)
ORO_LUZ = (246, 231, 191)
ORO_PALOMITA = (232, 213, 166)
CENTRO_A = (33, 29, 22)
CENTRO_B = (13, 12, 10)

# Medidas en dp sobre el lienzo adaptable de 108 dp.
LIENZO = 108.0
R_FUERA = 25.5     # el anillo cabe holgado en la zona segura (radio 33)
R_DENTRO = 20.4
HUECO_GRADOS = 5.0
LLENOS = 9         # en oro
ENCENDIDO = 9      # índice del encendido (el 10.º)
SS = 4             # sobremuestreo


def _anillo(d, c, escala, color_de, hueco=HUECO_GRADOS):
    """12 segmentos de 30° con su hueco, empezando a las 12 y en el sentido del reloj."""
    rf = R_FUERA * escala
    rd = R_DENTRO * escala
    for i in range(12):
        ini = -90 + i * 30 + hueco / 2
        fin = -90 + (i + 1) * 30 - hueco / 2
        col = color_de(i)
        if col is None:
            continue
        pasos = 48
        puntos = []
        for k in range(pasos + 1):
            a = math.radians(ini + (fin - ini) * k / pasos)
            puntos.append((c + rf * math.cos(a), c + rf * math.sin(a)))
        for k in range(pasos, -1, -1):
            a = math.radians(ini + (fin - ini) * k / pasos)
            puntos.append((c + rd * math.cos(a), c + rd * math.sin(a)))
        d.polygon(puntos, fill=col)


def _palomita(d, c, escala, color):
    """La palomita del lienzo (M5 12.5 l4.5 4.5 L19 7.5 en 24), centrada en el disco."""
    lado = 2 * R_DENTRO * escala * 0.70
    s = lado / 24.0
    x0 = c - lado / 2
    y0 = c - lado / 2
    pts = [(x0 + 5 * s, y0 + 12.5 * s), (x0 + 9.5 * s, y0 + 17 * s), (x0 + 19 * s, y0 + 7.5 * s)]
    ancho = max(1, int(round(2.6 * s)))
    d.line(pts, fill=color, width=ancho, joint="curve")
    r = ancho / 2
    for (x, y) in (pts[0], pts[-1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill=color)


def _degradado_radial(tam, cx, cy, rx, ry, dentro, fuera, alfa_dentro, hasta=1.0):
    """Un óvalo de luz: `dentro` con alfa_dentro en el centro hasta 0 en `hasta` del radio."""
    capa = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
    px = capa.load()
    for y in range(tam):
        for x in range(tam):
            t = math.hypot((x - cx) / rx, (y - cy) / ry) / hasta
            if t >= 1:
                continue
            a = int(alfa_dentro * (1 - t))
            px[x, y] = dentro + (a,)
    return capa


def fondo(px_lado):
    tam = px_lado
    im = Image.new("RGBA", (tam, tam), NEGRO + (255,))
    # La luz de oro arriba a la derecha (radial-gradient 90% 70% at 85% 10%).
    luz = _degradado_radial(tam, 0.85 * tam, 0.10 * tam, 0.9 * tam, 0.7 * tam, ORO, None, int(255 * 0.30), hasta=0.6)
    im.alpha_composite(luz)
    return im


def frente(px_lado, mono=False):
    tam = px_lado * SS
    escala = tam / LIENZO
    c = tam / 2
    im = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if mono:
        blanco = (255, 255, 255, 255)
        _anillo(d, c, escala, lambda i: blanco if i <= ENCENDIDO else (255, 255, 255, 96))
        _palomita(d, c, escala, blanco)
    else:
        # El disco del centro, con su luz arriba a la izquierda.
        rd = (R_DENTRO - 0.2) * escala
        disco = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
        pdisco = disco.load()
        cx, cy = c - 0.3 * rd, c - 0.4 * rd
        for y in range(int(c - rd), int(c + rd) + 1):
            for x in range(int(c - rd), int(c + rd) + 1):
                if math.hypot(x - c, y - c) > rd:
                    continue
                t = min(1.0, math.hypot(x - cx, y - cy) / (1.4 * rd))
                col = tuple(int(CENTRO_A[k] + (CENTRO_B[k] - CENTRO_A[k]) * t) for k in range(3))
                pdisco[x, y] = col + (255,)
        im.alpha_composite(disco)
        d = ImageDraw.Draw(im)

        def color(i):
            if i < LLENOS:
                return ORO + (255,)
            if i == ENCENDIDO:
                return ORO_LUZ + (255,)
            return ORO + (56,)
        # Un brillo suave detrás del segmento encendido.
        halo = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
        _anillo(ImageDraw.Draw(halo), c, escala, lambda i: (ORO_LUZ + (150,)) if i == ENCENDIDO else None)
        halo = halo.filter(ImageFilter.GaussianBlur(2.2 * escala))
        im.alpha_composite(halo)
        d = ImageDraw.Draw(im)
        _anillo(d, c, escala, color)
        _palomita(d, c, escala, ORO_PALOMITA + (255,))
    return im.resize((px_lado, px_lado), Image.LANCZOS)


def compuesto(px_legado, redondo):
    """Android 7 y anteriores: las dos capas juntas, recortadas a lo visible (72 de 108 dp)."""
    lado108 = int(round(px_legado * LIENZO / 72.0))
    base = fondo(lado108)
    base.alpha_composite(frente(lado108))
    corte = (lado108 - px_legado) // 2
    im = base.crop((corte, corte, corte + px_legado, corte + px_legado))
    mascara = Image.new("L", (px_legado * SS, px_legado * SS), 0)
    dm = ImageDraw.Draw(mascara)
    if redondo:
        dm.ellipse((0, 0, px_legado * SS - 1, px_legado * SS - 1), fill=255)
    else:
        dm.rounded_rectangle((0, 0, px_legado * SS - 1, px_legado * SS - 1), radius=int(px_legado * SS * 0.225), fill=255)
    mascara = mascara.resize((px_legado, px_legado), Image.LANCZOS)
    out = Image.new("RGBA", (px_legado, px_legado), (0, 0, 0, 0))
    out.paste(im, (0, 0), mascara)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--salida", default=os.path.join(os.path.dirname(__file__), "..", "resources", "android-icons"))
    ap.add_argument("--muestra", default="")
    a = ap.parse_args()
    for nombre, f in DENSIDADES.items():
        carpeta = os.path.join(a.salida, "mipmap-" + nombre)
        os.makedirs(carpeta, exist_ok=True)
        capa = int(round(108 * f))
        legado = int(round(48 * f))
        fondo(capa).save(os.path.join(carpeta, "ic_launcher_background.png"))
        frente(capa).save(os.path.join(carpeta, "ic_launcher_foreground.png"))
        frente(capa, mono=True).save(os.path.join(carpeta, "ic_launcher_monochrome.png"))
        compuesto(legado, False).save(os.path.join(carpeta, "ic_launcher.png"))
        compuesto(legado, True).save(os.path.join(carpeta, "ic_launcher_round.png"))
        print("✓", carpeta)
    if a.muestra:
        grande = compuesto(512, False)
        grande.save(a.muestra)
        print("✓ muestra en", a.muestra)


if __name__ == "__main__":
    main()
