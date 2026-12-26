# Значки из вырезанных png в спрайты public/ico.webp и ico-l.webp, плюс src/ico.css и список имён в src/ico.js. Запускает art/gem.sh
import sys, os, re, math
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); src = sys.argv[1] + '/i'; C, PAD, COLS = 152, 2, 10; BIG = ['yes', 'no', 'm-quiz', 'lantern']; L = 224
names = 'coin gift bag cup crown flag bot two lock tag gear map pause face check cross copy send eye hand ball q snd mus vib home again freeze cube reverse giant kick ink magnet tomato gust luck m-classic m-race m-chaos m-out m-quiz help-friend help-half help-swap help-time time yes no w-meadow w-lava w-winter w-beach w-candy w-space w-desert w-city w-noor lantern w-mix sand fog mix heavy shield d-easy d-mid d-hard d-all door star w-ocean w-park o-gate o-orb o-post o-disc o-hill o-grav o-cannon ward w-jungle w-toys o-tilt o-laser o-walk o-jet o-pipe o-spring soap blind ghost mirror help-chance help-hint gold flash streak free plus shuf'.split()
ALIAS = {'ice': 'freeze'}; names = [n for n in names if os.path.exists(f'{src}/{n}.png') or print('нет', n)]
def cell(n, S, pad):
    im = Image.open(f'{src}/{n}.png').convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 90)).getbbox()); w, h = im.size; fill = np.asarray(im.getchannel('A')).mean() / 255
    # единый оптический размер: плотные круги и квадраты чуть меньше, вытянутые и ажурные во всю клетку
    k = (S - 2 * pad) / max(w, h) * (1 - .09 * max(0, fill * min(w, h) / max(w, h) - .6) / .4); s = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    a = np.asarray(s).astype(np.float32); c = a[..., :3] / 255; g = (c @ np.array([.3, .59, .11], np.float32))[..., None]; a[..., :3] = np.clip((g + (c - g) * 1.08) * 1.03, 0, 1) * 255; s = Image.fromarray(a.round().astype(np.uint8), 'RGBA').filter(ImageFilter.UnsharpMask(1, 40, 2)); out = Image.new('RGBA', (S, S)); out.paste(s, ((S - s.width) // 2, (S - s.height) // 2)); return out
def sheet(ns, S, pad, cols, f, q):
    W = Image.new('RGBA', (cols * S, math.ceil(len(ns) / cols) * S))
    for i, n in enumerate(ns): W.paste(cell(n, S, pad), (i % cols * S, i // cols * S))
    W.save(f'{R}/public/{f}', quality=q, alpha_quality=80, method=6); return W, math.ceil(len(ns) / cols)
A, rows = sheet(names, C, PAD, COLS, 'ico.webp', 77); big = [n for n in BIG if n in names]; big and sheet(big, L, 3, len(big), 'ico-l.webp', 84)
pos = lambda i, n: '0' if n < 2 else f'{i / (n - 1) * 100:.4g}%'
def sel(n): return ','.join(f'.ic-{x}' for x in [n] + [a for a, b in ALIAS.items() if b == n])
css = '/* собрано art/gem.sh, руками не править */\n.ic{background:url(/ico.webp?%V%) 0 0/' + f'{COLS * 100}% {rows * 100}%' + ' no-repeat;flex:none}\n' + ''.join(f'{sel(n)}{{background-position:{pos(i % COLS, COLS)} {pos(i // COLS, rows)}}}' for i, n in enumerate(names))
css += f'\n.ic.lg{{background-image:url(/ico-l.webp?%V%);background-size:{len(big) * 100}% 100%}}' + ''.join(f'.lg.ic-{n}{{background-position:{pos(i, len(big))} 0}}' for i, n in enumerate(big)); open(R + '/src/ico.css', 'w').write(css + '\n')
p = R + '/src/ico.js'; s = open(p, encoding='utf8').read(); open(p, 'w', encoding='utf8').write(re.sub(r"const NAMES = '[^']*'", "const NAMES = '" + ' '.join(names + [a for a in ALIAS if ALIAS[a] in names]) + "'", s)); print(len(names), [os.path.getsize(f'{R}/public/{f}') // 1024 for f in ('ico.webp', 'ico-l.webp')], 'КБ')
# реакции: 160 px, лицо у всех одного размера (по площади), эффекты: на прозрачном
def fit(p, S, area=None):
    im = Image.open(p).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 60)).getbbox()); k = (S - 4) / max(im.size)
    if area: k = min(k, math.sqrt(area * S * S / (np.asarray(im.getchannel('A')).sum() / 255)))
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); o = Image.new('RGBA', (S, S)); o.paste(im, ((S - im.width) // 2, (S - im.height) // 2)); return o.filter(ImageFilter.UnsharpMask(1, 35, 2))
# Лицо у всех реакций одного диаметра. FACE: где оно на рисунке 160x160 (центр x, y, диаметр), снято на глаз по листу. Пламя, шапка и пар выступают за круг
FACE = dict(angry=(80, 77, 137), boom=(79, 106, 102), clap=(72.5, 74, 140), clown=(80, 91, 104), cool=(80, 79, 128), cry=(80, 80, 139), deal=(79, 78, 108), dua=(80, 72, 136), fire=(80, 104.5, 107), hearts=(80, 75, 138), hurry=(80, 71, 130), laugh=(80, 79.5, 141), like=(80.5, 75, 124), lol=(83.5, 79, 126), peace=(71, 79, 138), rage=(84, 74.5, 108), shock=(80, 79, 138), sleep=(69.5, 94, 113), think=(80, 78, 138), wow=(80, 77.5, 121))
def face(p, q, S=200, D=134):
    a = fit(p, 160, .66); b0 = a.getbbox(); im = Image.open(p).convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 60)).getbbox()); x, y, d = FACE[q]; k = D / d * (b0[2] - b0[0]) / im.width
    if q == 'clown': # парик одноцветный, рыжий: радуги в игре нет
        m = np.asarray(im).astype(np.float32) / 255; h = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32); H, W = h.shape[:2]; Y, X = np.mgrid[:H, :W]; sx = im.width / (b0[2] - b0[0]); cx, cy, r = (x - b0[0]) * sx, (y - b0[1]) * sx, d / 2 * sx
        out = np.clip((np.hypot((X - cx), (Y - cy)) / r - .93) / .05, 0, 1); out = np.maximum(out, np.clip((np.hypot((X - cx), (Y - cy)) / r - .6) / .05, 0, 1) * ((h[..., 0] > 42) & (h[..., 0] < 238))); top = np.clip((cy + r * .35 - Y) / 8, 0, 1); hair = np.clip((h[..., 1] / 255 - .3) / .15, 0, 1) * np.maximum(out, np.clip((cy - r * .72 - Y) / 6, 0, 1)) * top; L = m[..., :3].max(-1) * .75 + m[..., :3].mean(-1) * .35
        c = np.stack([np.clip(L * 1.12, 0, 1), np.clip(L ** 1.5 * .5, 0, 1), np.clip(L ** 3 * .22, 0, 1)], -1); m[..., :3] = m[..., :3] * (1 - hair[..., None]) + c * hair[..., None]; im = Image.fromarray((np.clip(m, 0, 1) * 255).round().astype(np.uint8), 'RGBA')
    w, h = round(im.width * k), round(im.height * k); im = im.resize((w, h), Image.LANCZOS); px = S / 2 - (x - b0[0]) / (b0[2] - b0[0]) * w; py = S / 2 - (y - b0[1]) / (b0[3] - b0[1]) * h; px = max(min(px, S - 1 - w), 1) if w < S - 1 else (S - w) / 2; py = max(min(py, S - 1 - h), 1) if h < S - 1 else (S - h) / 2
    o = Image.new('RGBA', (S, S)); o.paste(im, (round(px), round(py))); return o.filter(ImageFilter.UnsharpMask(1, 35, 2))
E = sys.argv[1] + '/e'; el = 'laugh cool cry angry clown clap shock peace fire lol think sleep hearts dua wow hurry deal boom rage like'.split(); tot = 0; os.makedirs(R + '/public/emo', exist_ok=True); W = Image.new('RGB', (10 * 170, 2 * 290), '#fffaf0'); W.paste('#5b9d4f', (0, 180, 1700, 290)); W.paste('#5b9d4f', (0, 470, 1700, 580))
for i, q in enumerate(el): o = face(f'{E}/{q}.png', q); f = f'{R}/public/emo/{q}.webp'; o.save(f, quality=80, alpha_quality=80, method=6); tot += os.path.getsize(f); x, y = i % 10 * 170 + 5, i // 10 * 290; t = o.resize((160, 160), Image.LANCZOS); W.paste(t, (x, y + 5), t); t = o.resize((98, 98), Image.LANCZOS); W.paste(t, (x + 30, y + 186), t)
W.save(R + '/art/contact-emo.png'); print('реакции', tot // 1024, 'КБ')
F = sys.argv[1] + '/f'; os.makedirs(R + '/public/fx', exist_ok=True); tot = 0
for q, S in (('tomato', 512), ('ink0', 420), ('ink1', 420), ('hit', 256), ('sand', 400), ('snow', 96)): f = f'{R}/public/fx/{q}.webp'; fit(f'{F}/{q}.png', S).save(f, quality=74, alpha_quality=80, method=6); tot += os.path.getsize(f)
# иней, туман, щит: рисунок на чёрном, яркость и есть прозрачность
def glow(im, gain=1.0, lo=.04): a = np.asarray(im.convert('RGB')).astype(np.float32) / 255; m = a.max(-1); al = np.clip((m - lo) / (1 - lo) * gain, 0, 1); return Image.fromarray((np.dstack([np.clip(a / np.maximum(m, .02)[..., None] * np.clip(m * gain, .8, 1)[..., None], 0, 1), al]) * 255).astype(np.uint8), 'RGBA')
G = R + '/art/gem/'; f = R + '/public/fx/frost.webp'; glow(Image.open(G + 'frost.webp').resize((480, 853), Image.LANCZOS), 1.35, .06).save(f, quality=60, alpha_quality=50, method=6); tot += os.path.getsize(f)
X = Image.open(G + 'fx.webp'); H2 = X.width // 2
for q, (x, y), S, gn in (('bubble', (0, 0), 320, 1.5), ('fog0', (1, 0), 420, 1.25), ('fog1', (0, 1), 420, 1.25)):
    t = glow(X.crop((x * H2, y * H2, x * H2 + H2, y * H2 + H2)), gn, .09); bb = t.getchannel('A').point(lambda v: 255 * (v > 10)).getbbox(); t = t.crop(bb); t.thumbnail((S, S), Image.LANCZOS); f = f'{R}/public/fx/{q}.webp'; t.save(f, quality=70, alpha_quality=60, method=6); tot += os.path.getsize(f)
t = X.crop((H2, H2, X.width, X.width)); bb = t.convert('L').point(lambda v: 255 * (v > 60)).getbbox(); d = int((bb[2] - bb[0]) * .03); t = t.crop((bb[0] + d, bb[1] + d, bb[2] - d, bb[3] - d)).resize((256, 256), Image.LANCZOS); a = np.asarray(t).astype(np.float32) / 255; r = np.abs(np.mgrid[-1:1:256j, -1:1:256j]).max(0); al = np.clip(.3 + 1.1 * np.clip(a.min(-1) - .42, 0, 1) + .55 * np.clip((r - .72) / .28, 0, 1), 0, .96); t = Image.fromarray((np.dstack([np.clip(a * 1.08 + .02, 0, 1), al]) * 255).astype(np.uint8), 'RGBA'); f = R + '/public/fx/ice.webp'; t.save(f, quality=78, method=6); tot += os.path.getsize(f)
print('эффекты', tot // 1024, 'КБ')
# кнопки в трёх пропорциях (w широкая, без буквы средняя, s квадратная): углы сохраняют форму, в CSS картинка просто растянута на всю кнопку, без швов
U = sys.argv[1] + '/u'; os.makedirs(R + '/public/ui', exist_ok=True); tot = 0
for f in os.listdir(R + '/public/ui'): os.remove(R + '/public/ui/' + f)
for k in 'red-w yel-w blue-w cream-w wood-w red yel blue green cream navy wood navy-s blue-s yel-s teal-s'.split():
    q, _, z = k.partition('-'); im = Image.open(f'{U}/{q}.png'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 90)).getbbox()); H = 168; im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS); W = round(H * {'w': 5, '': 2.7, 's': 1}[z]); c = round(H * (.46 if z != 's' else .4)); o = Image.new('RGBA', (W, H)); o.paste(im.crop((0, 0, c, H)), (0, 0)); o.paste(im.crop((im.width - c, 0, im.width, H)), (W - c, 0)); o.paste(im.crop((c, 0, im.width - c, H)).resize((W - 2 * c, H), Image.LANCZOS), (c, 0)); f = f'{R}/public/ui/{k}.webp'; o.save(f, quality=78, alpha_quality=80, method=6); tot += os.path.getsize(f)
im = Image.open(f'{U}/frame.png'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 90)).getbbox()).resize((480, 480), Image.LANCZOS); f = R + '/public/ui/frame.webp'; im.save(f, quality=80, alpha_quality=80, method=6); tot += os.path.getsize(f)
print('кнопки', tot // 1024, 'КБ')
# контактный лист: 96 px, 40 и 28 px на кремовом, красном, жёлтом и тёмном
n = 10; w, h = 150, 176; W = Image.new('RGB', (n * w, math.ceil(len(names) / n) * h), '#fffaf0'); d = ImageDraw.Draw(W); ft = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11)
for i, q in enumerate(names):
    x, y = i % n * w, i // n * h; c = A.crop((i % COLS * C, i // COLS * C, i % COLS * C + C, i // COLS * C + C)); t = c.resize((96, 96), Image.LANCZOS); W.paste(t, (x + 27, y + 2), t)
    for j, (bg, z) in enumerate((('#fffaf0', 36), ('#f6484f', 28), ('#ffc62e', 28), ('#2b2750', 28))): X = x + 3 + j * 36; d.rectangle((X, y + 104, X + 34, y + 144), fill=bg); t = c.resize((z, z), Image.LANCZOS); W.paste(t, (X + 17 - z // 2, y + 124 - z // 2), t)
    d.text((x + w / 2, y + 156), q, fill='#66615b', font=ft, anchor='mm')
W.save(R + '/art/contact.png')
