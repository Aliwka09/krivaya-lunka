// Путь мяча целиком: от удара до остановки. Считает его тот, чей это мяч, остальные просто проигрывают запись,
// поэтому мяч у всех проходит одну и ту же дорогу и заканчивает в одной точке.
import { DT, BR, drive } from './physics.js';
export const MAXK = 170, SX = 200, SZ = 100;
// Прогон вперёд. raw: x,y,z на каждом шаге; cuts: [шаг, 1 портал | 2 возврат из воды или с обрыва]
export function predict(b0, C, st, ef, max = 1200) { const g = predictor(b0, C, st, ef, max); let r; do r = g.next(); while (!r.done); return r.value; }
// То же по частям: p наполняется на ходу, поэтому длинный путь можно считать несколько кадров
export function* predictor(b0, C, st, ef, max = 1200, p = {}) {
  const b = { ...b0 }, raw = p.raw = new Float32Array((max + 1) * 3), cuts = p.cuts = []; p.n = p.real = 0; p.sunk = false; raw[0] = b.x; raw[1] = b.y; raw[2] = b.z; let n = 0, cut = 0, calm = 0; const ev = e => { if (e === 'splash' || e === 'ob' || e === 'zap') cut = 2; else if (e === 'portal') cut = 1; };
  while (n < max && !b.sunk && calm < 60) { cut = 0; st += DT; const x = b.x, y = b.y; drive(b, C, st, ef, ev); n++; raw[n * 3] = b.x; raw[n * 3 + 1] = b.y; raw[n * 3 + 2] = b.z; if (cut) cuts.push([n, cut]); calm = b.z <= 0 && !(b.can > 0) && Math.abs(b.x - x) + Math.abs(b.y - y) < 1e-5 ? calm + 1 : 0; p.n = p.real = n; if (n % 40 === 0) yield; }
  const real = n;
  // в лунку мяч скатывается от края к центру, а не перескакивает
  if (b.sunk && n > 0) { const r = n * 3, hx = b.hx, hy = b.hy, x = raw[r], y = raw[r + 1], G = Math.min(16, max - n); for (let i = 0; i <= G; i++) { const u = G ? i / G : 1; raw[r + i * 3] = hx + (x - hx) * u; raw[r + i * 3 + 1] = hy + (y - hy) * u; raw[r + i * 3 + 2] = 0; } n += G; }
  p.n = n; p.real = real; p.sunk = b.sunk; return p;
}
// Сжатие: оставляем только точки, без которых путь заметно изменится. [шагов от прошлой, x, y, z]...
export function encode(p) {
  const { raw, n, cuts } = p; let tol = .015;
  for (; ;) {
    const keep = []; let a = 0; const seg = (i, j) => { let w = 0, wi = 0; const o = i * 3, q = j * 3, L = j - i; for (let k = i + 1; k < j; k++) { const u = (k - i) / L, r = k * 3, e = Math.max(Math.hypot(raw[o] + (raw[q] - raw[o]) * u - raw[r], raw[o + 1] + (raw[q + 1] - raw[o + 1]) * u - raw[r + 1]), Math.abs(raw[o + 2] + (raw[q + 2] - raw[o + 2]) * u - raw[r + 2]) * .7); if (e > w) { w = e; wi = k; } } if (w > tol) { seg(i, wi); keep.push([wi]); seg(wi, j); } };
    const part = (i, j) => { keep.push([i]); if (j > i) { seg(i, j); keep.push([j]); } };
    for (const [c, type] of cuts) { part(a, c - 1); keep.push([c, (c - 1) * 3, type === 2 ? -1 : 0]); a = c; } part(a, n);
    if (keep.length <= MAXK) { const k = []; let last = 0; for (const [i, src, mark] of keep) { const r = src ?? i * 3; k.push(i - last, Math.round(raw[r] * SX), Math.round(raw[r + 1] * SX), mark === -1 ? -100 : Math.max(0, Math.round(raw[r + 2] * SZ))); last = i; } return k; }
    tol *= 1.6;
  }
}
export class Track {
  constructor(T0, k, sunk) { const n = this.n = k.length >> 2; this.T0 = T0; this.sunk = !!sunk; this.t = new Float64Array(n); this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) { s += k[i * 4]; this.t[i] = T0 + s * DT; this.x[i] = k[i * 4 + 1] / SX; this.y[i] = k[i * 4 + 2] / SX; this.z[i] = k[i * 4 + 3] / SZ; } this.end = this.t[n - 1]; this.i = 0; }
  // Момент рядом с t, где путь ближе всего к точке (x, y): новый путь подхватывает мяч там, где его видят
  near(t, x, y) { const a = Math.max(this.T0, t - .7), b = Math.min(this.end, t + .7), o = {}; let best = 1e9, r = Math.max(this.T0, Math.min(this.end, t)); for (let u = a; u <= b; u += .01) { this.at(u, o); const c = Math.hypot(o.x - x, o.y - y) + .5 * Math.abs(u - t); if (c < best) { best = c; r = u; } } return r; }
  // положение в момент t в o.{x,y,z,vx,vy}; возвращает 0 | 1 портал | 2 возврат, если за этот вызов прошли разрыв
  at(t, o) {
    const { t: T, x, y, z, n } = this; let i = this.i, cut = 0; if (t < T[i]) i = 0;
    while (i < n - 1 && t >= T[i + 1]) { i++; if (z[i] < 0) { cut = 2; o.cx = x[i]; o.cy = y[i]; const q = i > 1 ? T[i - 1] - T[i - 2] : 0; o.cu = q > 0 ? (x[i - 1] - x[i - 2]) / q : 0; o.cv = q > 0 ? (y[i - 1] - y[i - 2]) / q : 0; } else if (T[i] === T[i - 1] && Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]) > .5 && cut !== 2) cut = 1; } this.i = i;
    if (i >= n - 1) { o.x = x[n - 1]; o.y = y[n - 1]; o.z = 0; o.vx = o.vy = 0; return cut; }
    const d = T[i + 1] - T[i], u = d > 0 ? Math.max(0, (t - T[i]) / d) : 0; o.x = x[i] + (x[i + 1] - x[i]) * u; o.y = y[i] + (y[i + 1] - y[i]) * u; o.z = Math.max(0, z[i] + (z[i + 1] - z[i]) * u); o.vx = d ? (x[i + 1] - x[i]) / d : 0; o.vy = d ? (y[i + 1] - y[i]) / d : 0; return cut;
  }
}
