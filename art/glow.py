# Значки со свечением: зелёный фон, просвечивающий через сияние, становится честной прозрачностью. python3 art/glow.py <лист> <папка> <имя>=<клетка 0..8> ...
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
f, out = sys.argv[1:3]; A = np.asarray(Image.open(f).convert('RGB')).astype(np.float32) / 255; w = A.shape[1] // 3
for q in sys.argv[3:]:
    n, i = q.split('='); i = int(i); p = A[i // 3 * w:(i // 3 + 1) * w, i % 3 * w:(i % 3 + 1) * w].copy(); m = np.maximum(p[..., 0], p[..., 2]); d = p[..., 1] - m
    lab, _ = nd.label(d > .03); e = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]); big = np.isin(lab, e[e > 0]); big = nd.binary_dilation(big, iterations=2)
    al = np.where(big, np.clip(1 - np.maximum(d, 0) * 1.75, 0, 1), 1); al = np.where(al < .12, 0, al); c = p.copy(); c[..., 1] = np.where(big, np.minimum(p[..., 1], m), p[..., 1])
    k = big & (al > 0) & (al < 1); c[k] = np.clip(c[k] / np.maximum(al[k], .45)[:, None], 0, 1)
    lab, cnt = nd.label(al > .3); s = nd.sum(al > .3, lab, range(1, cnt + 1)); al[np.isin(lab, [j + 1 for j, v in enumerate(s) if v < 60])] = 0
    Image.fromarray((np.dstack([c, al]) * 255).round().astype(np.uint8), 'RGBA').save(f'{out}/{n}.png')
