#!/usr/bin/env python3
"""
El ícono de Ubaldo: una U blanca con su moneda, sobre violeta.

Escribe, junto a este archivo, lo que herramientas/vestir-marca.py pone en el APK:
  android-icons/mipmap-*/ic_launcher{_background,_foreground,_monochrome,,_round}.png
  splash.png                 lo que se ve mientras Android abre la app
  web/icon-*.png             los de la página

Uso:  python3 marcas/ubaldo/icono.py [--muestra archivo.png]
Necesita Pillow. No corre en el CI: los PNG van en el repo.
"""
import argparse, os
from PIL import Image, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
DENSIDADES = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
LIENZO = 108.0          # dp del ícono adaptable; lo visible son los 72 del centro
SS = 4                  # sobremuestreo

ARRIBA = (150, 108, 255)
ABAJO = (74, 30, 176)
BLANCO = (255, 255, 255)
MONEDA = (255, 201, 92)
NOCHE = (17, 13, 34)    # #110D22, el fondo de la app de Ubaldo

# La U, en dp (cabe en la zona segura: radio 33 desde el centro 54,54).
IZQ, DER = 41.5, 66.5
TOPE = 36.0             # donde empieza el brazo izquierdo
CODO = 57.0             # donde empieza la curva
BRAZO_DER = 52.5        # el derecho es más corto: arriba va la moneda
GRUESO = 10.0
R_MONEDA = 6.2
Y_MONEDA = 38.0


def fondo(lado):
    """Violeta en diagonal, de arriba a la izquierda (claro) a abajo a la derecha."""
    im = Image.new("RGBA", (lado, lado))
    px = im.load()
    for y in range(lado):
        for x in range(lado):
            t = (x + y) / (2.0 * max(1, lado - 1))
            px[x, y] = tuple(int(ARRIBA[k] + (ABAJO[k] - ARRIBA[k]) * t) for k in range(3)) + (255,)
    return im


def _u(d, e, color, dx=0.0, dy=0.0):
    r = GRUESO / 2
    centro_x = (IZQ + DER) / 2 + dx
    radio = (DER - IZQ) / 2

    def rect(x0, y0, x1, y1):
        d.rectangle((x0 * e, y0 * e, x1 * e, y1 * e), fill=color)

    def punto(x, y, rr):
        d.ellipse(((x - rr) * e, (y - rr) * e, (x + rr) * e, (y + rr) * e), fill=color)

    rect(IZQ + dx - r, TOPE + dy, IZQ + dx + r, CODO + dy)
    rect(DER + dx - r, BRAZO_DER + dy, DER + dx + r, CODO + dy)
    punto(IZQ + dx, TOPE + dy, r)
    punto(DER + dx, BRAZO_DER + dy, r)
    ext = radio + r
    d.arc(((centro_x - ext) * e, (CODO + dy - ext) * e, (centro_x + ext) * e, (CODO + dy + ext) * e),
          0, 180, fill=color, width=int(round(GRUESO * e)))


def frente(lado, mono=False):
    tam = lado * SS
    e = tam / LIENZO
    im = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
    if not mono:
        sombra = Image.new("RGBA", (tam, tam), (0, 0, 0, 0))
        _u(ImageDraw.Draw(sombra), e, (30, 8, 90, 120), dy=1.6)
        im.alpha_composite(sombra.filter(ImageFilter.GaussianBlur(1.6 * e)))
    d = ImageDraw.Draw(im)
    _u(d, e, BLANCO + (255,))
    c = (DER * e, Y_MONEDA * e)
    r = R_MONEDA * e
    d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=(BLANCO if mono else MONEDA) + (255,))
    return im.resize((lado, lado), Image.LANCZOS)


def compuesto(lado, forma):
    """Las dos capas juntas, recortadas a lo visible. forma: «cuadro», «redondo» o «lleno»."""
    lado108 = int(round(lado * LIENZO / 72.0))
    base = fondo(lado108)
    base.alpha_composite(frente(lado108))
    corte = (lado108 - lado) // 2
    im = base.crop((corte, corte, corte + lado, corte + lado))
    if forma == "lleno":
        return im
    m = Image.new("L", (lado * SS, lado * SS), 0)
    d = ImageDraw.Draw(m)
    caja = (0, 0, lado * SS - 1, lado * SS - 1)
    if forma == "redondo":
        d.ellipse(caja, fill=255)
    else:
        d.rounded_rectangle(caja, radius=int(lado * SS * 0.225), fill=255)
    out = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    out.paste(im, (0, 0), m.resize((lado, lado), Image.LANCZOS))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--muestra", default="")
    a = ap.parse_args()
    for nombre, f in DENSIDADES.items():
        carpeta = os.path.join(AQUI, "android-icons", "mipmap-" + nombre)
        os.makedirs(carpeta, exist_ok=True)
        capa, legado = int(round(108 * f)), int(round(48 * f))
        for archivo, im in (("background", fondo(capa)), ("foreground", frente(capa)),
                            ("monochrome", frente(capa, mono=True))):
            im.save(os.path.join(carpeta, f"ic_launcher_{archivo}.png"), optimize=True)
        compuesto(legado, "cuadro").save(os.path.join(carpeta, "ic_launcher.png"), optimize=True)
        compuesto(legado, "redondo").save(os.path.join(carpeta, "ic_launcher_round.png"), optimize=True)
    web = os.path.join(AQUI, "web")
    os.makedirs(web, exist_ok=True)
    compuesto(192, "cuadro").save(os.path.join(web, "icon-192.png"), optimize=True)
    compuesto(512, "cuadro").save(os.path.join(web, "icon-512.png"), optimize=True)
    compuesto(512, "lleno").save(os.path.join(web, "icon-maskable-512.png"), optimize=True)
    ancho, alto = 1242, 2436
    splash = Image.new("RGB", (ancho, alto), NOCHE)
    logo = compuesto(300, "cuadro")
    splash.paste(logo, ((ancho - 300) // 2, (alto - 300) // 2), logo)
    splash.save(os.path.join(AQUI, "splash.png"), optimize=True)
    if a.muestra:
        compuesto(512, "cuadro").save(a.muestra)
    print("✓ ícono de Ubaldo en", AQUI)


if __name__ == "__main__":
    main()
