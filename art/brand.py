# Рисует реакции, логотип, иконки и картинку для ссылок: python3 art/brand.py emo logo icon og
import sys, os, io, base64, subprocess
from PIL import Image, ImageFilter, ImageDraw, ImageChops
from playwright.sync_api import sync_playwright
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PUB = R + '/public'; TMP = '/tmp/brand.js'
def im(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA')
def font():
    # контуры букв из Dela Gothic One (лицензия OFL), высота заглавной = 1
    from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen
    f = TTFont(R + '/node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff'); gs, cm = f.getGlyphSet(), f.getBestCmap(); from fontTools.pens.boundsPen import BoundsPen
    bp = BoundsPen(gs); gs[cm[ord('L')]].draw(bp); k = 1 / (bp.bounds[3] - bp.bounds[1]); y0 = bp.bounds[1]; out = {}
    for ch in 'PARTYGOLF':
        g = gs[cm[ord(ch)]]; b = BoundsPen(gs); g.draw(b); x0 = b.bounds[0]; pen = DecomposingRecordingPen(gs); g.draw(pen); d = []; q = lambda p: [(p[0] - x0) * k, (p[1] - y0) * k]
        for op, a in pen.value:
            if op == 'moveTo': d.append(['M', *q(a[0])])
            elif op == 'lineTo': d.append(['L', *q(a[0])])
            elif op == 'curveTo': d.append(['C', *q(a[0]), *q(a[1]), *q(a[2])])
            elif op == 'qCurveTo':
                p = list(a)
                for i in range(len(p) - 1): c = p[i]; e = p[i + 1] if i == len(p) - 2 else ((p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); d.append(['Q', *q(c), *q(e)])
        out[ch] = {'d': d, 'w': (b.bounds[2] - b.bounds[0]) * k}
    return out
def main(what):
    subprocess.run([R + '/node_modules/.bin/esbuild', R + '/art/brand.js', '--bundle', '--format=iife', '--outfile=' + TMP, '--log-level=error'], check=True)
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_page(); g.on('pageerror', lambda e: print('ERR', e)); g.on('console', lambda m: print(m.text[:300]) if m.type == 'error' else None)
        g.set_content('<body></body>'); g.add_script_tag(path=TMP); g.wait_for_function('window.READY')
        if 'emo' in what:
            total = 0
            for k in g.evaluate('EMOS'):
                a = im(g.evaluate('k=>emo(k,768)', k)).resize((192, 192), Image.LANCZOS); sh = Image.new('RGBA', a.size, (60, 25, 5, 0)); sh.putalpha(a.getchannel('A').filter(ImageFilter.GaussianBlur(4)).point(lambda v: int(v * .38))); o = Image.new('RGBA', a.size); o.alpha_composite(sh, (0, 5)); o.alpha_composite(a)
                f = f'{PUB}/emo/{k}.webp'; os.makedirs(PUB + '/emo', exist_ok=True); o.save(f, quality=86, alpha_quality=90, method=6); total += os.path.getsize(f)
            print('emo', total // 1024, 'KB')
        g.evaluate('f=>setFont(f)', font()); LG = None
        if 'logo' in what or 'og' in what:
            LG = im(g.evaluate('logo(2100,1300)')); a = LG.getchannel('A'); W = Image.new('RGBA', LG.size, (255, 255, 255, 0)); d = a.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
            # просветы между буквами закрываем тёмной подложкой
            fl = d.copy(); ImageDraw.floodfill(fl, (0, 0), 128); hole = fl.point(lambda v: 255 if v != 128 else 0); hole = ImageChops.lighter(hole, d); BK = Image.new('RGBA', LG.size, (42, 23, 102, 0)); BK.putalpha(hole.filter(ImageFilter.GaussianBlur(1))); d = hole
            # белая кромка-наклейка: ровная со всех сторон, видна и на тёмном, и на светлом
            for _ in range(4): d = d.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v > 110 else 0)
            d = d.filter(ImageFilter.GaussianBlur(1.6)); W.putalpha(d); sh = Image.new('RGBA', LG.size, (22, 12, 60, 0)); q = Image.new('L', LG.size); q.paste(d, (0, 9)); sh.putalpha(q.filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * .4))); B = im(g.evaluate('logo(2100,1300,1)')); B.alpha_composite(sh); B.alpha_composite(W); B.alpha_composite(BK); B.alpha_composite(LG); LG = B; bb = LG.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); LG = LG.crop((bb[0] - 6, bb[1] - 6, bb[2] + 6, bb[3] + 6)); print('logo', LG.size, round(LG.size[0] / LG.size[1], 3))
        if 'logo' in what:
            for n, w, q in [('', 420, 88), ('@2x', 840, 82), ('@3x', 1200, 74)]:
                f = f'{PUB}/logo{n}.webp'; LG.resize((w, round(w * LG.size[1] / LG.size[0])), Image.LANCZOS).save(f, quality=q, alpha_quality=88, method=6); print(f, os.path.getsize(f) // 1024, 'KB')
        if 'icon' in what:
            a = im(g.evaluate('icon(1024)')).convert('RGB'); m = im(g.evaluate('icon(1024,.8)')).convert('RGB')
            for n, src, w in [('icon-180', a, 180), ('icon-192', a, 192), ('icon-512', a, 512), ('icon-mask', m, 512)]:
                o = src.resize((w, w), Image.LANCZOS); o.save(f'{PUB}/{n}.png', optimize=True); print(n, os.path.getsize(f'{PUB}/{n}.png') // 1024, 'KB')
        if 'og' in what:
            a = im(g.evaluate('og(2400,1260)')).resize((1200, 630), Image.LANCZOS); l = LG.resize((590, round(590 * LG.size[1] / LG.size[0])), Image.LANCZOS); sh = Image.new('RGBA', a.size); q = Image.new('RGBA', l.size, (10, 40, 70, 0)); q.putalpha(l.getchannel('A').point(lambda v: int(v * .4))); sh.paste(q, (34, 80 + 12)); a.alpha_composite(sh.filter(ImageFilter.GaussianBlur(12))); a.alpha_composite(l, (34, 80)); a.convert('RGB').save(f'{PUB}/og.jpg', quality=86, optimize=True, progressive=True); print('og', os.path.getsize(f'{PUB}/og.jpg') // 1024, 'KB')
        b.close()
if __name__ == '__main__': main(sys.argv[1:] or ['emo', 'logo', 'icon', 'og'])
