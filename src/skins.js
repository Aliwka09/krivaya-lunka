// Рисунки мячей. Цвет каждой точки считается по направлению на шаре, поэтому у полюсов нет стяжек, а узор без шва.
import { T } from './kit.js';
import { find } from './catalog.js';
const W = 384, H = 192,  PI = Math.PI, { sin, cos, abs, sqrt, floor, min, max, atan2, sign } = Math;
const h2 = s => { const n = parseInt(s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const mix = (a, b, t) => t <= 0 ? a : t >= 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sm = (a, b, v) => { v = (v - a) / (b - a); v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const PT = (() => { const r = rng(77), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r(); return a; })();
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const h = i * 73 + j * 179 + k * 283, a = PT[h & 4095], b = PT[h + 179 & 4095], c = PT[h + 283 & 4095], d = PT[h + 462 & 4095], p = a + (PT[h + 73 & 4095] - a) * u, q = b + (PT[h + 252 & 4095] - b) * u, r = c + (PT[h + 356 & 4095] - c) * u, s = d + (PT[h + 535 & 4095] - d) * u, e = p + (q - p) * v;
  return e + (r + (s - r) * v - e) * w;
}
const fbm = (x, y, z) => noise(x, y, z) * .55 + noise(x * 2.1 + 5, y * 2.1, z * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 9, z * 4.3) * .15;
const fib = (n, j = 0, seed = 9) => { const r = rng(seed), o = []; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, q = sqrt(1 - y * y), a = i * 2.39996; let p = [cos(a) * q + (r() - .5) * j, y + (r() - .5) * j, sin(a) * q + (r() - .5) * j]; const l = Math.hypot(...p); o.push(p.map(v => v / l)); } return o; };
const norm = p => { const l = Math.hypot(...p); return p.map(v => v / l); };
const G = (1 + sqrt(5)) / 2, ICO = [], DOD = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) { ICO.push([0, a, b * G], [a, b * G, 0], [b * G, 0, a]); DOD.push([0, a / G, b * G], [a / G, b * G, 0], [b * G, 0, a / G]); for (const c of [-1, 1]) DOD.push([a, b, c]); }
ICO.forEach((p, i) => ICO[i] = norm(p)); DOD.forEach((p, i) => DOD[i] = norm(p));
let top = 0, sec = 0, idx = 0; const near = (P, x, y, z) => { const f = P.f ||= Float32Array.from(P.flat()), n = f.length; let t = -2, s = -2, k = 0; for (let i = 0; i < n; i += 3) { const d = f[i] * x + f[i + 1] * y + f[i + 2] * z; if (d > t) { s = t; t = d; k = i; } else if (d > s) s = d; } top = t; sec = s; idx = k / 3; };
// печать поверх: точка на шаре -> пятно на развёртке с поправкой на широту
function stamp(c, p, fn) { const v = Math.acos(max(-1, min(1, p[1]))) / PI, u = atan2(p[2], -p[0]) / (2 * PI), k = 1 / max(.12, sin(v * PI)); for (const o of [-1, 0, 1]) { c.save(); c.translate((((u % 1) + 1) % 1 + o) * W, v * H); c.scale(k * W / 512, W / 512); fn(c); c.restore(); } }
const disc = (r, col) => c => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
const WH = h2('#ffffff'), INK = h2('#22242e');
const SK = {
  blue: { c: '#2f97ff' }, mint: { c: '#4fd6ae' },
  stripe: { f(x, y) { return mix(WH, h2r.red, sm(-.09, .09, cos(y * 9.4))); } },
  dots: { bg: '#ff7fa8', o(c) { for (const p of fib(44)) stamp(c, p, disc(12.5, '#fff')); } },
  tennis: { r: .95, f(x, y, z) { const g = abs(1.4 * (x * x - y * y) + z), q = PT[(x * 900 & 63) * 64 + (y * 900 & 63)] * 14; return mix(WH, [206 + q, 236 + q, 46], sm(.1, .16, g)); } },
  beach: { f(x, y, z) { const a = (atan2(z, x) / PI + 1) * 3, i = floor(a) % 6, e = min(a - floor(a), 1 - a + floor(a)) * sqrt(1 - y * y), C = [WH, h2r.red, WH, h2r.blue, WH, h2r.yel]; return abs(y) > .965 ? h2r.yel : mix([226, 220, 210], C[i], sm(0, .02, e)); } },
  zebra: { f(x, y, z) { const n = fbm(x * 2 + 3, y * 2, z * 2); return mix(WH, INK, sm(-.12, .12, sin((y + n * .8) * 15) - .1)); } },
  wool: { r: 1, f(x, y, z) { near(WL, x, y, z); const p = WL[idx], q = WL[(idx + 5) % WL.length], t = x * (p[1] * q[2] - p[2] * q[1]) + y * (p[2] * q[0] - p[0] * q[2]) + z * (p[0] * q[1] - p[1] * q[0]), s = abs(sin(t * 34)); return mix([150, 36, 84], [246, 92, 140], (.25 + s * .75) * sm(0, .05, top - sec + .015)); } },
  foot: { f(x, y, z) { near(ICO, x, y, z); const a = top * .9742, a2 = sec * .9742, i = idx; near(DOD, x, y, z); const b = top, b2 = sec; const pent = a > b, e = pent ? a - b : b - max(a, b2); return pent ? mix([190, 196, 204], INK, sm(0, .006, e)) : mix([150, 158, 168], [252, 252, 248], sm(.004, .013, e)); } },
  basket: { r: .8, f(x, y, z) { const e = min(abs(x), abs(y), abs(abs(z) - .62) * 1.1), q = PT[(x * 700 & 63) * 64 + (y * 700 & 63)] * 20; return mix([52, 28, 22], [232 + q * .5, 116 + q, 38], sm(.016, .032, e)); } },
  volley: { f(x, y, z) { const a = abs(x), b = abs(y), c = abs(z), m = max(a, b, c); let t, u; if (m === a) { t = y / m; u = z / m; } else if (m === b) { t = z / m; u = x / m; } else { t = x / m; u = y / m; } const e = min(1 - abs(t), 1 - abs(u), abs(abs(t) - .34)); return mix([40, 62, 120], abs(t) < .34 ? WH : t > 0 ? h2r.yel : h2r.blue, sm(.012, .035, e)); } },
  melon: { f(x, y, z) { const a = atan2(z, x), n = noise(x * 4, y * 9, z * 4), s = sin(a * 9 + (n - .5) * 2.6); return mix(h2r.mel, [24, 104, 50], sm(-.15, .15, s - .15 + (abs(y) > .93 ? 2 : 0))); } },
  donut: { f(x, y, z) { const g = y + .22 + sin(atan2(z, x) * 7) * .07; return g > 0 ? mix([214, 74, 134], [255, 128, 178], sm(0, .06, g)) : mix([170, 104, 44], [232, 168, 92], sm(0, .1, -g)); }, o(c) { const C = ['#fff', '#ffe14a', '#43cfff', '#8be05a', '#fff']; const r = rng(4); fib(110, .12).forEach((p, i) => { if (p[1] > -.08) stamp(c, p, c => { c.rotate(r() * 6); c.fillStyle = C[i % 5]; c.beginPath(); c.roundRect ? c.roundRect(-9, -3, 18, 6, 3) : c.rect(-9, -3, 18, 6); c.fill(); }); }); } },
  candy: { f(x, y, z) { const a = atan2(z, x) * 4 + y * 5.5, s = sin(a), e = sqrt(1 - y * y); return abs(y) > .97 ? h2r.pink : s > .55 ? mix(WH, h2r.mintc, sm(.55, .55 + .18 / (e + .1), s)) : mix(WH, h2r.pink, sm(-.1, -.1 - .18 / (e + .1), s)); } },
  lady: { f(x, y, z) { return mix(INK, [232, 44, 48], sm(.022, .04, abs(x))); }, o(c) { for (const p of fib(26, .1)) if (abs(p[0]) > .2) stamp(c, p, disc(13, '#22242e')); } },
  camo: { r: .9, f(x, y, z) { const a = fbm(x * 2.2, y * 2.2, z * 2.2 + 4), b = fbm(x * 2.6 + 9, y * 2.6, z * 2.6); return a > .6 ? [46, 58, 38] : b > .57 ? [176, 160, 104] : a > .45 ? [120, 138, 74] : [78, 96, 52]; } },
  tiger: { f(x, y, z) { const n = fbm(x * 2.2, y * 2.2 + 2, z * 2.2), a = atan2(z, x), side = abs(cos(a + .8)), s = sin((y + (n - .5) * .5) * 15 + sign(cos(a + .8)) * .9), k = sm(.0, .14, s - 1.15 + side * 1.25); return mix(mix([255, 142, 32], [255, 238, 206], sm(-.5, -.85, y)), [38, 24, 22], k); } },
  eight: { r: .12, bg: '#15171f', o(c) { for (const p of [[-1, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, -1], [0, .98, .2], [0, -.98, .2]]) stamp(c, p, c => { disc(31, '#fff')(c); c.fillStyle = '#15171f'; c.font = '900 46px Rubik,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('8', 0, 3); }); } },
  ice: { r: .06, f(x, y, z) { near(V1, x, y, z); const n = fbm(x * 2, y * 2, z * 2), e = top - sec; return mix(WH, mix([112, 200, 250], [206, 242, 255], n * 1.5 - .25 + e), sm(.004, .03, e)); } },
  moon: { r: .9, f(x, y, z) { const n = fbm(x * 2.2, y * 2.2, z * 2.2); let c = mix([214, 210, 200], [166, 162, 160], sm(.42, .62, n)); for (const [p, r] of CR) { const d = 1 - (p[0] * x + p[1] * y + p[2] * z); if (d < r) { const q = d / r; c = q > .72 ? mix(c, [240, 236, 226], sm(.72, .82, q) * (1 - sm(.9, 1, q))) : mix([128, 125, 128], [158, 154, 154], q); } } return c; } },
  marble: { r: .15, f(x, y, z) { const n = fbm(x * 1.6 + 2, y * 1.6, z * 1.6), v = abs(sin((x + y * .7 + n * 3.2) * 4.2)), g = abs(sin((y - z + n * 4) * 3 + 1)); let c = mix([126, 134, 150], [246, 246, 248], sm(0, .28, v)); return mix([214, 158, 58], c, sm(.012, .05, g)); } },
  earth: { f(x, y, z) { const n = fbm(x * 1.7 + 7, y * 1.7 + 1, z * 1.7 + 3), l = n - .5, s = fbm(x * 3 + 2, y * 6, z * 3 + 8); let c = l > 0 ? (l > .1 ? [226, 200, 116] : [84, 184, 80]) : mix([84, 190, 240], [34, 116, 214], sm(0, -.09, l)); if (abs(y) + n * .16 > .98) c = WH; return mix(c, WH, sm(.6, .66, s) * .92); } },
  disco: { m: .35, r: .18, f(x, y, z) { const t = Math.acos(y) / PI * 15, j = floor(t), k = max(3, Math.round(30 * sin((j + .5) / 15 * PI))), a = (atan2(z, x) / (2 * PI) + .5) * k, i = floor(a), e = min(t - j, 1 - t + j, a - i, 1 - a + i); if (e < .07) return [70, 82, 110]; const q = PT[(i * 37 + j * 113) & 4095]; return q > .86 ? [255, 160, 220] : q > .74 ? [130, 226, 255] : q > .64 ? [255, 236, 150] : mix([150, 166, 196], WH, q * 1.4); } },
  lava: { glow: 1, r: .8, f(x, y, z) { const w = (noise(x * 5, y * 5, z * 5) - .5) * .16; near(V2, x + w, y + w, z - w); const e = top - sec; return e < .05 ? mix([255, 226, 96], [255, 96, 16], sm(.005, .05, e)) : mix([150, 34, 16], [44, 26, 32], sm(.05, .09, e)); } },
  neon: { glow: 1, r: .3, f(x, y, z) { near(DOD, x, y, z); const e = top - sec, C = [[40, 240, 224], [255, 63, 180], [255, 214, 60]][idx % 3]; return e < .03 ? mix(WH, C, sm(0, .022, e)) : mix([C[0] * .45, C[1] * .45, C[2] * .5], [24, 20, 52], sm(.03, .1, e)); } },
  galaxy: { glow: .75, r: .3, f(x, y, z) { const n = fbm(x * 1.6, y * 1.6 + 5, z * 1.6), m = fbm(x * 2.4 + 8, y * 2.4, z * 2.4), b = abs(y * .8 + x * .5 + (n - .5) * 1.1); return mix(mix([255, 132, 208], [122, 46, 196], sm(0, .28, b)), mix([22, 14, 66], [34, 62, 158], sm(.4, .65, m)), sm(.16, .62, b)); }, o(c) { const r = rng(31); for (const p of fib(150, .5)) stamp(c, p, disc(.8 + r() ** 3 * 3.2, r() > .25 ? '#fff' : '#ffe58f')); } },
  gold: { m: .75, r: .22, glow: .28, f(x, y, z) { near(ICO, x, y, z); const [p, e, q] = FR[idx], u = x * e[0] + y * e[1] + z * e[2], v = x * q[0] + y * q[1] + z * q[2], s = Math.hypot(u, v) * (1 + .3 * cos(atan2(v, u) * 5)); return mix([255, 246, 180], [255, 186, 30], sm(.2, .23, s)); } },
  heart: { bg: '#fff0f4', o(c) { fib(34).forEach((p, i) => stamp(c, p, c => { c.fillStyle = i % 3 ? '#ff4f7e' : '#ff9dbb'; c.scale(1.25, 1.25); c.beginPath(); c.moveTo(0, 12); c.bezierCurveTo(-20, -2, -10, -16, 0, -5); c.bezierCurveTo(10, -16, 20, -2, 0, 12); c.fill(); })); } },
  check: { f(x, y, z) { const a = (atan2(z, x) / PI + 1) * 6, t = Math.acos(y) / PI * 8, s = sin(a * PI) * sin(t * PI); return mix([255, 214, 74], [44, 48, 66], sm(-.05, .05, s)); } },
  cookie: { r: .95, f(x, y, z) { const n = fbm(x * 5, y * 5, z * 5), c = mix([206, 142, 72], [240, 188, 112], n * 1.3); near(CK, x, y, z); const e = top + (noise(x * 9, y * 9, z * 9) - .5) * .016; return mix(c, [82, 44, 28], sm(.978, .984, e)); } },
  kiwi: { r: .6, f(x, y, z) { const a = atan2(x, z), q = sqrt(x * x + z * z) + (noise(x * 6, y * 6, z * 6) - .5) * .08, st = abs(sin(a * 14)); let c = mix([240, 246, 196], [132, 200, 58], sm(.16, .36, q)); c = mix(c, [96, 164, 40], sm(.5, .9, q) * (.4 + st * .6)); if (q > .33 && q < .52 && abs(sin(a * 8 + 1)) > .87) c = mix([30, 26, 30], c, sm(.13, .16, abs(q - .42) * 1.5)); return mix(c, mix([122, 88, 50], [150, 112, 66], noise(x * 20, y * 40, z * 20)), sm(.93, .95, q)); } },
  leo: { f(x, y, z) { near(LP, x, y, z); const d = 1 - top + (noise(x * 8, y * 8, z * 8) - .5) * .012, b = mix([255, 196, 92], [255, 232, 176], sm(-.2, -.9, y)); if (d < .012) return mix([206, 124, 44], b, sm(.008, .013, d) * .4); return noise(x * 6 + 4, y * 6, z * 6) > .3 ? mix([54, 32, 26], b, sm(.021, .026, d)) : b; } },
  aurora: { glow: .85, r: .25, f(x, y, z) { const a = atan2(z, x), n = fbm(x * 2, y * 2 + 3, z * 2), w = y - .1 - sin(a * 3 + n * 5) * .28, k = Math.exp(-(w > 0 ? w * 2.6 : -w * 13)), q = .55 + .45 * sin(a * 22 + n * 12), c = mix([40, 255, 170], [168, 84, 255], sm(.05, .6, w)); return mix(mix([10, 18, 58], [22, 44, 104], y + .5), c, k * q); }, o(c) { const r = rng(5); for (const p of fib(80, .5)) if (p[1] > -.2) stamp(c, p, disc(.8 + r() ** 3 * 2.4, '#fff')); } },
  // окрасы героев: y вверх, z к носу (в осях мордочки)
  kitty: { r: .8, f(x, y, z) {
    const u = noise(x * 26, y * 7, z * 26) - .5, n = noise(x * 5, y * 5, z * 5) - .5, ax = abs(x), fr = sm(-.15, .35, z), b = (.4 - min(ax * 1.7, .56)) * fr + (-.16) * (1 - fr) + u * .07 + n * .1, k = sm(-.13, .15, y - b);
    if (k <= 0) return [255, 252 + u * 6, 246 + u * 14]; const top1 = sm(.4, .5, y) * sm(-.1, .15, z), m = max(sm(.055, .03, abs(x + n * .03)) * sm(.5, .58, y), sm(.05, .025, abs(ax - .17 - (y - .6) * .2)) * sm(.52, .6, y) * sm(.95, .85, y)) * top1;
    const side = sm(.52, .72, ax) * sm(.35, .6, sin((y - ax * .35) * 17 + n * 1.5)), bk = sm(.05, -.25, z) * sm(.2, .6, sin(y * 13 + z * 5 + n * 2)); const s = max(m, side, bk); return mix([255, 253, 247], mix(mix([255, 192, 116], [248, 158, 68], sm(0, .5, y - b) + u * .5), [228, 122, 40], s * .7), k);
  } },
  racc: { r: .8, f(x, y, z) {
    const u = noise(x * 26, y * 8, z * 26) - .5, ax = abs(x), base = mix([150, 158, 172], [122, 130, 146], u + .5 + sm(-.4, -.9, z) * .4); if (z < .1) return mix([228, 226, 222], base, sm(-.75, -.45, y + u * .15));
    const e = Math.hypot((ax - .42) * 1.0 + (y - .06) * .45, (y - .07 + (ax - .42) * .5) * 1.75) + u * .05, k = sm(.1, .3, z), w = sm(.62, .5, e); let c = mix(base, [246, 244, 240], w); c = mix(c, [246, 244, 240], sm(-.02, -.14, y + u * .1)); c = mix(c, [58, 62, 76], sm(.4, .33, e)); c = mix(c, [74, 78, 92], sm(.075, .04, ax) * sm(-.1, .05, y) * sm(.85, .6, y)); return mix(base, c, k);
  } },
  irbis: { r: .8, f(x, y, z) {
    const u = noise(x * 24, y * 8, z * 24) - .5, ax = abs(x); let c = mix([224, 222, 220], [250, 248, 244], sm(.1, -.45, y) + u * .4 + .2); const q = noise(ax * 9, y * 9, z * 9);
    if (z > .3 && ax < .78 && y < .5) return mix(c, [255, 253, 250], sm(.2, -.1, y)); near(z > .3 ? RS : RB, ax, y, z); const d = Math.acos(min(1, top)), R = z > .3 ? .065 : .15, dk = [84, 86, 100]; if (z > .3) return mix(dk, c, sm(R - .02, R + .015, d + u * .02));
    const ring = sm(.045, .025, abs(d - R + (q - .5) * .05)) * sm(.32, .4, q); return mix(mix(c, [186, 184, 188], sm(R, R - .05, d) * .7), dk, ring * sm(-.85, -.6, y));
  } },
  cow: { f(x, y, z) { return mix(WH, [38, 38, 46], sm(.545, .57, fbm(x * 1.9 + 1, y * 1.9 + 6, z * 1.9))); } }
};
const h2r = { red: h2('#ff4f56'), blue: h2('#2f97ff'), yel: h2('#ffc62e'), mel: h2('#74cf58'), pink: h2('#ff5f9e'), mintc: h2('#58e0c0') };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], FR = ICO.map(p => { const e = norm(cross([.31, .9, .22], p)); return [p, e, cross(p, e)]; });
const WL = fib(9, .5, 3), V1 = fib(26, .5, 5), V2 = fib(34, .42, 8), CK = fib(46, .16, 21), LP = fib(74, .12, 14), RS = fib(84, .06, 6), RB = fib(44, .1, 10), CR = fib(17, .5, 12).map((p, i) => [p, [.05, .02, .09, .013, .03][i % 5]]);
const CS = new Float32Array(W), SN = new Float32Array(W); for (let i = 0; i < W; i++) { const a = (i + .5) / W * 2 * PI; CS[i] = -cos(a); SN[i] = sin(a); }
// красит построчно; until: до какого времени можно работать в этом кадре. true, когда готово
function rows(e, until) { const { s } = e, d = e.im.data; for (; e.j < H; e.j++) { if (until && !(e.j & 3) && performance.now() > until) return false; const t = (e.j + .5) / H * PI, y = cos(t), q = sin(t); for (let i = 0, k = e.j * W * 4; i < W; i++, k += 4) { const o = s.f(CS[i] * q, y, SN[i] * q); d[k] = o[0]; d[k + 1] = o[1]; d[k + 2] = o[2]; d[k + 3] = 255; } } return true; }
const canvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, half = new Map();
function paint(id, until) {
  const s = SK[id]; let e = half.get(id); if (!e) { const c = canvas(), x = c.getContext('2d'); e = { s, c, x, j: 0, im: s.f ? x.createImageData(W, H) : null }; half.set(id, e); } const { c, x } = e; if (s.f) { if (!rows(e, until)) return null; x.putImageData(e.im, 0, 0); } else { x.fillStyle = s.bg; x.fillRect(0, 0, W, H); }
  half.delete(id); s.o?.(x); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.wrapS = T.RepeatWrapping; t.userData = { keep: true }; return t;
}
// Держим не больше дюжины рисунков; занятые не выбрасываем.
const cache = new Map();
function tex(id, until) { let e = cache.get(id); if (e) { cache.delete(id); cache.set(id, e); return e; } const t = paint(id, until); if (!t) return null; e = { t, n: 0 }; cache.set(id, e); if (cache.size > 12) for (const [k, q] of cache) if (!q.n && q !== e) { q.t.dispose(); cache.delete(k); if (cache.size <= 12) break; } return e; }
// PAT: у героя свой рисунок; COATS: рисунок не катится, а держится с мордочкой; FURRY: матовая шёрстка
const PAT = new Set(['cow', 'kitty', 'racc', 'irbis']), FURRY = new Set(['goat', 'kitty', 'polar', 'hedge', 'lamb', 'racc', 'irbis']);
export const COATS = new Set(['kitty', 'racc', 'irbis']);
export const coat = (id, x, y, z) => { const c = SK[id].f(x, y, z).map(v => max(0, min(255, Math.round(v)))); return '#' + ((1 << 24) + (c[0] << 16) + (c[1] << 8) + c[2]).toString(16).slice(1); };
// рисунок шёрстки для слоёв меха: тот же, что на шаре
export const coatTex = id => { const e = PAT.has(id) && tex(id); if (!e) return null; e.n++; return { t: e.t, free: () => { e.n--; } }; };
export function skin(look) {
  const ch = find('c', look.c), id = !SK[look.b] || PAT.has(look.b) ? (PAT.has(ch.id) ? ch.id : null) : look.b, s = SK[id] || { c: ch.col }, e = s.c ? null : tex(id), own = !id && ch.id, fur = FURRY.has(ch.id) && (!id || id === ch.id); if (e) e.n++;
  const m = new T.MeshPhysicalMaterial({ color: e ? '#fff' : s.c, map: e?.t || null, roughness: s.r ?? (own === 'robot' ? .32 : fur ? .8 : .4), metalness: s.m || (own === 'robot' ? .35 : 0), clearcoat: fur || s.r > .75 ? 0 : .5, clearcoatRoughness: .25, ...(s.glow ? { emissiveMap: e.t, emissive: '#fff', emissiveIntensity: s.glow } : {}), ...(own === 'ghost' ? { transparent: true, opacity: .88, emissive: '#7f9dff', emissiveIntensity: .18 } : {}) });
  m.userData.free = () => { if (e) e.n--; }; return m;
}
export const SKINS = Object.keys(SK);
// готовит рисунок заранее, не дольше отведённого времени; true, если можно показывать
export const prepare = (id, until) => !SK[id] || !!SK[id].c || !!tex(id, until);
// рисует нужные матчу мячи заранее, по 4 мс за раз, чтобы в игре не было рывка
let WQ = [], WT = 0;
export function warm(looks) { for (const l of looks) if (l) for (const id of [l.b === 'own' || !l.b ? l.c : l.b]) if (SK[id]?.c === undefined && SK[id] && !cache.has(id) && !WQ.includes(id)) WQ.push(id); if (WT || !WQ.length) return; const go = () => { WT = 0; if (WQ.length && prepare(WQ[0], performance.now() + 4)) WQ.shift(); if (WQ.length) WT = setTimeout(go, 12); }; WT = setTimeout(go, 0); }
