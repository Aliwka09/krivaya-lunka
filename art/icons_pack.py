# Собирает png из icons3d.py в спрайты public/ico.webp (128 px на значок) и public/ico-l.webp (крупные), пишет src/ico.css и список имён в src/ico.js.
# python3 art/icons_pack.py <папка с png> [контактный лист.png]
import sys, os, re, math, json
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); src = sys.argv[1]; C, PAD, COLS = 128, 3, 9; BIG = ['yes', 'no', 'm-quiz', 'lantern']; L = 224
ORDER = re.findall(r'^def (\w+)\(\)', open(R + '/art/icons3d_set.py', encoding='utf8').read(), re.M); names = [n.rstrip('_').replace('_', '-') for n in ORDER if n != 'medal']; names = [n for n in names if os.path.exists(f'{src}/{n}.png')]
def tone(im): # чуть светлее и сочнее, чем сырой рендер
    a = np.asarray(im).astype(np.float32) / 255; c, al = a[..., :3], a[..., 3:]; c = c ** .84; g = c @ np.array([.3, .59, .11], np.float32); c = g[..., None] + (c - g[..., None]) * 1.2; return Image.fromarray((np.clip(np.concatenate([c, al], -1), 0, 1) * 255).astype(np.uint8), 'RGBA')
def cell(n, S, pad):
    im = tone(Image.open(f'{src}/{n}.png').convert('RGBA')); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox()); w, h = im.size; area = np.asarray(im.getchannel('A')).mean() / 255
    k = (S - 2 * pad) / max(w, h) * (1 - .1 * max(0, area - .72) / .28) # плотные круги чуть меньше, чтобы на глаз были вровень
    o = round(S * .021 + .6); im = im.resize((max(1, round(w * k) - 2 * o), max(1, round(h * k) - 2 * o)), Image.LANCZOS); im = im.filter(ImageFilter.UnsharpMask(1.1, 45, 1)); out = Image.new('RGBA', (S, S)); x, y = (S - im.width) // 2, (S - im.height) // 2; out.alpha_composite(im, (x, y))
    # обводка: свой же цвет, уведённый в тёмно-сливовый, силуэт держится на кремовом и на цветных кнопках
    A = out.getchannel('A'); big = A.resize((S * 4, S * 4), Image.BICUBIC).filter(ImageFilter.MaxFilter(2 * (o * 4 // 2) + 1)).filter(ImageFilter.GaussianBlur(o * 1.6)).point(lambda v: min(255, max(0, int((v - 70) * 2.6)))).resize((S, S), Image.LANCZOS)
    f = np.asarray(out).astype(np.float32); al = f[..., 3:] / 255; pm = Image.fromarray((f[..., :3] * al).astype(np.uint8)).filter(ImageFilter.GaussianBlur(S * .035)); bw = A.filter(ImageFilter.GaussianBlur(S * .035)); col = np.asarray(pm).astype(np.float32) / np.maximum(np.asarray(bw).astype(np.float32)[..., None] / 255, .02); col = np.clip(col, 0, 255) * .3 + np.array([38, 22, 78]) * .55
    base = Image.fromarray(np.dstack([np.clip(col, 0, 255).astype(np.uint8), np.asarray(big)]), 'RGBA'); base.alpha_composite(out); return base
def sheet(ns, S, pad, cols, f, q):
    W = Image.new('RGBA', (cols * S, math.ceil(len(ns) / cols) * S)); 
    for i, n in enumerate(ns): W.paste(cell(n, S, pad), (i % cols * S, i // cols * S))
    W.save(f'{R}/public/{f}', quality=q, alpha_quality=88, method=6); return W, math.ceil(len(ns) / cols)
A, rows = sheet(names, C, PAD, COLS, 'ico.webp', 80); big = [n for n in BIG if n in names]; B, _ = sheet(big, L, 4, len(big), 'ico-l.webp', 84)
pos = lambda i, n: '0' if n < 2 else f'{i / (n - 1) * 100:.4g}%'
css = '/* собрано art/icons_pack.py, руками не править */\n.ic{background:url(/ico.webp?%V%) 0 0/' + f'{COLS * 100}% {rows * 100}%' + ' no-repeat;flex:none}\n' + ''.join(f'.ic-{n}{{background-position:{pos(i % COLS, COLS)} {pos(i // COLS, rows)}}}' for i, n in enumerate(names))
css += f'\n.ic.lg{{background-image:url(/ico-l.webp?%V%);background-size:{len(big) * 100}% 100%}}' + ''.join(f'.lg.ic-{n}{{background-position:{pos(i, len(big))} 0}}' for i, n in enumerate(big)); open(R + '/src/ico.css', 'w').write(css + '\n')
p = R + '/src/ico.js'; s = open(p, encoding='utf8').read(); open(p, 'w', encoding='utf8').write(re.sub(r"const NAMES = '[^']*'", "const NAMES = '" + ' '.join(names) + "'", s)); print(len(names), [os.path.getsize(f'{R}/public/{f}') // 1024 for f in ('ico.webp', 'ico-l.webp')], 'КБ')
if len(sys.argv) > 2: # контактный лист: крупно, 40 и 28 px на кремовом и цветных кнопках
    n = 10; w, h = 118, 176; W = Image.new('RGB', (n * w, math.ceil(len(names) / n) * h), '#fffaf0'); d = ImageDraw.Draw(W); ft = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11)
    for i, q in enumerate(names):
        x, y = i % n * w, i // n * h; c = A.crop((i % COLS * C, i // COLS * C, i % COLS * C + C, i // COLS * C + C)); W.paste(c.resize((96, 96), Image.LANCZOS), (x + 11, y + 2), c.resize((96, 96), Image.LANCZOS))
        for j, (bg, z) in enumerate((('#fffaf0', 40), ('#f6484f', 28), ('#ffc62e', 28))): d.rectangle((x + 6 + j * 37 + (j > 0) * 4, y + 104, x + 6 + j * 37 + 32 + (j > 0) * 4 + (j == 0) * 6, y + 144), fill=bg); t = c.resize((z, z), Image.LANCZOS); W.paste(t, (x + 6 + j * 37 + (j > 0) * 6, y + 124 - z // 2), t)
        d.text((x + w / 2, y + 156), q, fill='#66615b', font=ft, anchor='mm')
    W.save(sys.argv[2])
