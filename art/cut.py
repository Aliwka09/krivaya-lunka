# Вырезает предметы из листа Gemini (ровная сетка на однотонном фоне) в png с прозрачностью.
# python3 art/cut.py <лист.jpg> <папка> <ряды>x<столбцы> имя,имя,... («-» пропустить) [фон: m|g|b, иначе берётся по углам]
import sys, os
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
f, out, grid, names = sys.argv[1:5]; names = names.split(','); R, C = map(int, grid.split('x')); os.makedirs(out, exist_ok=True)
im = np.asarray(Image.open(f).convert("RGB")).astype(np.float32) / 255; H, W = im.shape[:2]
e = np.concatenate([im[:12].reshape(-1, 3), im[-12:].reshape(-1, 3), im[:, :12].reshape(-1, 3), im[:, -12:].reshape(-1, 3)]); bg = np.median(e, 0)
hi = bg > .5; lo = ~hi # фон: какие каналы горят, какие нет
def key(p):
    # насколько точка похожа на фон по цветности: у пурпура min(r,b)-g, у зелёного g-max(r,b)
    if hi.all() or lo.all(): return 1 - np.clip(np.abs(p - bg).max(-1) * 3, 0, 1)
    return np.clip((p[..., hi].min(-1) - p[..., lo].max(-1)) / (bg[hi].min() - bg[lo].max()), 0, 1)
k = key(im); al = np.clip((1 - k - .06) / .86, 0, 1); al = np.where(al > .93, 1, al)
if hi[1] and not hi[0]: al = np.where(nd.distance_transform_edt(k < .72) > W / 400, 1, al) # зелёный фон: листва внутри предмета не прозрачная
# дырки внутри предмета, где фон просвечивает, остаются; соринки на фоне убираем
mk = al > .35; lab, n = nd.label(mk); size = nd.sum(mk, lab, range(1, n + 1)) if n else []
bad = np.isin(lab, [i + 1 for i, s in enumerate(size) if s < H * W * 1.2e-5]); al[bad] = 0
# мягкое свечение вдали от предмета на вырезе выглядит грязным пятном: оставляем только гладкий край
far = nd.distance_transform_edt(~nd.binary_opening(al > .9, iterations=1)); al = np.where(far > W / 500, al * np.clip((al - .45) * 2.5, 0, 1), al)
# цвет без примеси фона: c = (p - (1-a)*bg) / a, затем гасим остаток каймы у края
a = al[..., None]; col = np.clip((im - (1 - a) * bg) / np.maximum(a, .05), 0, 1)
if not (hi.all() or lo.all()):
    lim = col[..., lo].max(-1); edge = nd.minimum_filter(al, 7) < .98; m = col[..., hi].min(-1); over = np.clip(m - lim, 0, 1) * edge
    for i in np.where(hi)[0]: col[..., i] -= over
# цвет полупрозрачного края берём у ближайшей плотной точки внутри
solid = nd.minimum_filter(al, 5) > .97; idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); near = col[idx[0], idx[1]]; w = np.clip((1 - al) * 1.4, 0, 1)[..., None]; col = col * (1 - w) + near * w
rgba = (np.dstack([col, al]) * 255).round().astype(np.uint8)
# каждый кусок относим к ячейке по его центру: предмет не режется, даже если вылез за сетку
mk = nd.binary_dilation(al > .2, iterations=max(2, W // 170)); lab, n = nd.label(mk); cen = nd.center_of_mass(mk, lab, range(1, n + 1)); own = np.zeros(n + 1, int) - 1
for i, (y, x) in enumerate(cen): own[i + 1] = int(y * R / H) * C + int(x * C / W)
cell = own[lab]
for i, q in enumerate(names):
    if q == '-': continue
    t = rgba.copy(); t[..., 3] = np.where(cell == i, t[..., 3], 0); I = Image.fromarray(t, 'RGBA'); b = I.getchannel('A').point(lambda v: 255 * (v > 24)).getbbox()
    if not b: print('пусто', q); continue
    I = I.crop((max(0, b[0] - 4), max(0, b[1] - 4), min(W, b[2] + 4), min(H, b[3] + 4))); I.save(f'{out}/{q}.png'); print(q, I.size, end='; ')
print()
