"""
letra.py — la letra de títulos y cifras de Ubaldo (v558), en marcas/ubaldo/res/font/.

Es Barlow Semi Condensed SemiBold (SIL OFL 1.1, LICENCIA-LETRA.txt) con las medidas
verticales de la letra que reemplaza (native-plugins/gala/res/font/gala_serif.ttf)
y al 96 %: así ningún texto cambia de altura ni se mueve de sitio. Se guarda con el
nombre de la que reemplaza y vestir-marca.py la pone encima en la copia de Ubaldo.

  pip install fonttools
  python3 marcas/ubaldo/letra.py <gala_serif.ttf> <BarlowSemiCondensed-SemiBold.ttf> <salida.ttf> 0.96
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem

base, origen, destino, escala = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
b, f = TTFont(base), TTFont(origen)
if escala != 1:
    scale_upem(f, int(round(1000 * escala)))
    f['head'].unitsPerEm = 1000
for tabla, medidas in (('hhea', ('ascent', 'descent', 'lineGap')),
                       ('OS/2', ('sTypoAscender', 'sTypoDescender', 'sTypoLineGap', 'usWinAscent', 'usWinDescent'))):
    for m in medidas:
        setattr(f[tabla], m, getattr(b[tabla], m))
f.save(destino)
