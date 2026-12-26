# Обработка музыки: звук приглушён, медленно ходит вокруг головы («8D») и лежит в мягком зале. python3 art/sound8d.py <вход> <выход.m4a> [срез Гц] [громкость LUFS] [с какой секунды]
import sys, subprocess as sp, re
import numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
src, out = sys.argv[1:3]; cut = float(sys.argv[3]) if len(sys.argv) > 3 else 4200; lufs = float(sys.argv[4]) if len(sys.argv) > 4 else -27; t0 = sys.argv[5] if len(sys.argv) > 5 else '0'; SR = 44100
x = np.frombuffer(sp.run(['ffmpeg', '-v', 'error', '-ss', t0, '-i', src, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).T.astype(np.float64)
lp = lambda s, f, n=2: sosfilt(butter(n, f, 'low', fs=SR, output='sos'), s); hp = lambda s, f: sosfilt(butter(2, f, 'high', fs=SR, output='sos'), s)
x = np.stack([hp(c, 90) for c in x]); mid, side = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2; soft = lp(mid, cut) * .86 + mid * .14; n = len(mid); t = np.arange(n) / SR
# круг за 14 секунд: дальнее ухо тише, глуше и слышит на долю миллисекунды позже; сзади звук глуше
a = 2 * np.pi * t / 14; s, c = np.sin(a), np.cos(a); dark = lp(soft, 1300); back = np.clip(-c, 0, 1) * .3
def ear(k): # k: -1 левое, 1 правое
    p = s * k; g = np.sqrt(.5 + .4 * p); d = (1 - p) / 2 * .0006 * SR; i = np.clip(np.arange(n) - d, 0, n - 1); j = i.astype(int); f = i - j; jj = np.minimum(j + 1, n - 1)
    w = np.clip((1 - p) / 2 * .45 + back, 0, .8); q = lambda v: v[j] * (1 - f) + v[jj] * f; return g * (q(soft) * (1 - w) + q(dark) * w)
dry = np.stack([ear(-1) + side * .15, ear(1) - side * .15])
# зал: хвост 2,6 с, верх гаснет быстрее низа, уши слышат разное
r = np.random.default_rng(7); m = int(2.6 * SR); tt = np.arange(m) / SR; ir = []
for k in range(2):
    z = r.standard_normal(m); h = lp(z, 2600) * np.exp(-tt * 2.6) + (lp(z, 6000) - lp(z, 2600)) * np.exp(-tt * 6) * .5; h *= np.minimum(1, tt / .012); h = np.r_[np.zeros(int((.022 + .006 * k) * SR)), h]; ir.append(h / np.sqrt((h ** 2).sum()))
wet = np.stack([fftconvolve(soft, h)[:n] for h in ir]); wet = np.stack([hp(c, 160) for c in wet]); rms = lambda v: np.sqrt((v ** 2).mean()); y = dry + wet * (.42 * rms(dry) / rms(wet)) # зал заметно тише самого голоса, иначе вращения не слышно
f1, f2 = int(.6 * SR), int(3 * SR); y[:, :f1] *= np.linspace(0, 1, f1); y[:, -f2:] *= np.linspace(1, 0, f2) ** 1.5; y *= .5 / np.abs(y).max(); raw = y.T.astype(np.float32).tobytes(); I = ['-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-']
now = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', sp.run(['ffmpeg', '-hide_banner', *I, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], input=raw, capture_output=True).stderr.decode())[-1])
sp.run(['ffmpeg', '-y', '-v', 'error', *I, '-af', f'volume={lufs - now}dB', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out], input=raw, check=True); print(out, f'{n / SR:.0f} c, было {now}, стало {lufs} LUFS')
