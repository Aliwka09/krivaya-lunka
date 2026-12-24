# Собирает логотип из букв Dela Gothic One в чистые контуры: python3 art/logo.py > art/logo.svg
import os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import math
F = TTFont(os.path.join(os.path.dirname(__file__), '../node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-cyrillic-400-normal.woff'))
gs, cm = F.getGlyphSet(), F.getBestCmap(); U = F['head'].unitsPerEm
def glyph(ch, x, y, size, rot=0, sx=1):
    k = size / U; g = gs[cm[ord(ch)]]; w = g.width * k * sx; a = math.radians(rot); c, s = math.cos(a), math.sin(a); cx, cy = x + w / 2, y - size * .36
    # шрифтовые координаты -> экран, поворот вокруг центра буквы
    a0, b0, c0, d0 = k * sx, 0, 0, -k; e0, f0 = x - cx, y - cy
    m = (c * a0 - s * b0, s * a0 + c * b0, c * c0 - s * d0, s * c0 + c * d0, c * e0 - s * f0 + cx, s * e0 + c * f0 + cy)
    p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); g.draw(TransformPen(p, m)); return p.getCommands(), w
def row(items, x, y, size, gap):
    out = []
    for ch, r, dy, s in items:
        d, w = glyph(ch, x, y + dy, size * s, r); out.append(d); x += w + gap
    return out, x
top, xe = row([('К', -5, 3, 1), ('Р', 2, -2, 1), ('И', -3, 1, 1), ('В', 4, -2, 1), ('А', -2, 1, 1), ('Я', 5, -4, 1)], 22, 88, 76, 0)
bot, xb = row([('Л', -4, 0, 1), ('У', 14, 19, 1.06), ('Н', -3, 0, 1), ('К', 3, -2, 1), ('А', -4, 3, 1)], 16, 200, 112, 0)
L, Y, R = bot[0], bot[1], ''.join(bot[2:]); T = ''.join(top); INK = '#17404d'
# «У» проваливается в лунку: низ буквы срезан передним краем лунки, на «А» стоит флажок
SVG = f'''<svg viewBox="-2 6 546 250" role="img" aria-label="Кривая лунка"><defs><linearGradient id="lg" x1="0" y1="112" x2="0" y2="204" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe382"/><stop offset="1" stop-color="#ffc02c"/></linearGradient><clipPath id="lc"><path d="M60 90h200v120h-49a47 11.5 0 0 1-94 0H60z"/></clipPath><g id="ls"><path d="{T}{L}{R}"/><path d="{Y}" clip-path="url(#lc)"/><ellipse cx="164" cy="211" rx="56" ry="17"/><path d="M455 118l8-88M463 34l54 12-58 24z"/></g></defs>
<g fill="{INK}" stroke="{INK}" stroke-width="17" stroke-linejoin="round" stroke-linecap="round"><use href="#ls" y="12"/><use href="#ls" y="6"/><use href="#ls"/></g>
<ellipse cx="164" cy="211" rx="56" ry="17" fill="#fffaf0"/><ellipse cx="164" cy="210" rx="47" ry="11.5" fill="#0f2b30"/>
<path d="{T}" fill="#fffaf0"/><path d="{L}{R}" fill="url(#lg)"/><path d="{Y}" fill="url(#lg)" clip-path="url(#lc)"/>
<path d="M455 118l8-88" stroke="#fffaf0" stroke-width="7" stroke-linecap="round"/><path d="M463 33l54 13-58 24z" fill="#ff5a5f"/><circle cx="463" cy="29" r="6" fill="#ffc62e"/></svg>'''
if __name__ == '__main__': print(SVG)
