// Физика мини-гольфа. Чистый модуль без графики: его используют игра, боты и тесты.
import pcRaw from 'polygon-clipping';
// Библиотека иногда спотыкается на почти совпадающих рёбрах: округляем вход и при ошибке чуть сдвигаем фигуры
const deep = (g, f) => typeof g[0] === 'number' ? f(g) : g.map(x => deep(x, f));
const safe = fn => (...a) => { for (let t = 0; t < 8; t++) { try { return pcRaw[fn](...a.map((g, i) => deep(g, ([x, y]) => [Math.round((x + t * i * 3.1e-4) * 1e5) / 1e5, Math.round((y + t * i * 2.3e-4) * 1e5) / 1e5]))); } catch (e) { if (t === 7) throw e; } } };
const pc = { union: safe('union'), difference: safe('difference'), intersection: safe('intersection') };
export const BR = .3, HR = .36, DT = 1 / 120, VMAX = 13, G = 10, WALL_H = .5;
export const PAD_V = 5, PAD_VZ = 4.2;
const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;

export function caps(a, b, r, n = 22) {
  const an = Math.atan2(b[1] - a[1], b[0] - a[0]), p = [];
  for (let i = 0; i <= n; i++) { const t = an + Math.PI / 2 + Math.PI * i / n; p.push([a[0] + r * Math.cos(t), a[1] + r * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = an - Math.PI / 2 + Math.PI * i / n; p.push([b[0] + r * Math.cos(t), b[1] + r * Math.sin(t)]); }
  p.push(p[0].slice()); return [p];
}
export const circ = (x, y, r) => caps([x, y], [x + .0005, y], r, 20);
export const buf = (paths, r) => pc.union(...paths.flatMap(p => p.slice(1).map((q, i) => caps(p[i], q, r))));
export { pc };

const rectPoly = (x, y, d, x0, x1, y0, y1) => { // прямоугольник в местных осях, повёрнутый на d-90
  const c = Math.cos(rad(d - 90)), s = Math.sin(rad(d - 90));
  const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
  return [q];
};
export function inPoly(mp, x, y) {
  let inside = false;
  for (const poly of mp) for (const ring of poly) for (let i = 0, j = ring.length - 2; i < ring.length - 1; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
export function segDist(ax, ay, bx, by, x, y) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const s = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return [Math.hypot(x - ax - s * dx, y - ay - s * dy), s];
}
export const MILL = { hub: 2.3, len: 2.05, open: .62, half: 1.25, dep: .65, front: -.98 };
export const HAM = { h: 2.05, arm: 1.6 };

// Положение движущихся препятствий в момент t: капсулы [ax,ay,bx,by,r]. moverInto пишет их подряд в готовый
// массив по 5 чисел и возвращает количество: в кадре не создаётся ни одного временного массива.
export function moverInto(o, t, B) {
  let n = 0;
  if (o.t === 'spin') {
    const k = o.n || 1, a0 = rad(o.ph || 0) + o.sp * t;
    for (let i = 0; i < k; i++) { const a = a0 + Math.PI * i / k, c = Math.cos(a) * o.l, s = Math.sin(a) * o.l; n = cap5(B, n, o.x - c, o.y - s, o.x + c, o.y + s, .14); }
  } else if (o.t === 'slide') {
    const k = Math.sin(TAU * t / o.T + rad(o.ph || 0)), x = o.x + o.dx * k, y = o.y + o.dy * k, c = Math.cos(rad(o.d || 0)) * o.l, s = Math.sin(rad(o.d || 0)) * o.l;
    n = cap5(B, n, x - c, y - s, x + c, y + s, .24);
  } else if (o.t === 'hammer') {
    const a = hammerAng(o, t);
    if (HAM.h - HAM.arm * Math.cos(a) < .95) { const u = Math.sin(a) * HAM.arm, c = Math.cos(rad(o.d - 90)), s = Math.sin(rad(o.d - 90)); n = cap5(B, n, o.x + (u - .2) * c, o.y + (u - .2) * s, o.x + (u + .2) * c, o.y + (u + .2) * s, .28); }
  } else if (o.t === 'mill') {
    const c = Math.cos(rad(o.d - 90)), s = Math.sin(rad(o.d - 90));
    for (let k = 0; k < 4; k++) {
      const p = o.sp * t + k * Math.PI / 2; if (Math.cos(p) > -.8) continue;
      const u = Math.tan(p) * (MILL.hub - .3), v = MILL.front;
      n = cap5(B, n, o.x + u * c - v * s, o.y + u * s + v * c, o.x + u * c - v * s + .001, o.y + u * s + v * c, .2);
    }
  }
  return n;
}
function cap5(B, n, a, b, c, d, r) { const i = n * 5; B[i] = a; B[i + 1] = b; B[i + 2] = c; B[i + 3] = d; B[i + 4] = r; return n + 1; }
const mt = new Float64Array(40);
export function moverAt(o, t, out = []) { const n = moverInto(o, t, mt); out.length = 0; for (let i = 0; i < n; i++) out.push([...mt.subarray(i * 5, i * 5 + 5)]); return out; }
export const hammerAng = (o, t) => 1.15 * Math.sin(TAU * t / (o.T || 2.6) + rad(o.ph || 0));

export function compile(m) {
  const w = m.w || .95, full = buf(m.p, w);
  const cuts = (m.cut || []).map(c => caps([c[0], c[1]], [c[2], c[3]], c[4]));
  const floorV = cuts.length ? pc.difference(full, ...cuts) : full;
  const O = (m.o || []).map(o => ({ ...o, d: o.d ?? (o.t === 'slide' ? 0 : 90) }));
  const blocks = O.filter(o => o.t === 'mill').flatMap(o => [rectPoly(o.x, o.y, o.d, -MILL.half - .4, -MILL.open, -MILL.dep, MILL.dep), rectPoly(o.x, o.y, o.d, MILL.open, MILL.half + .4, -MILL.dep, MILL.dep)]);
  const floor = blocks.length ? pc.difference(floorV, ...blocks) : floorV;
  const segs = [], grid = new Map();
  for (const poly of floor) for (const ring of poly) for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue;
    const s = [a[0], a[1], b[0], b[1]]; segs.push(s);
    const x0 = Math.floor(Math.min(a[0], b[0]) - .7), x1 = Math.floor(Math.max(a[0], b[0]) + .7), y0 = Math.floor(Math.min(a[1], b[1]) - .7), y1 = Math.floor(Math.max(a[1], b[1]) + .7);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 4096 + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(s); }
  }
  const Z = (m.z || []).map(z => ({ ...z }));
  for (const o of O) if (o.t === 'fan') { const c = Math.cos(rad(o.d)), s = Math.sin(rad(o.d)); Z.push({ t: 'wind', c: [o.x + c * .9, o.y + s * .9, o.x + c * o.l, o.y + s * o.l, .8], d: o.d, f: o.f || 3.4 }); }
  for (const z of Z) if (z.d != null) { z.ux = Math.cos(rad(z.d)); z.uy = Math.sin(rad(z.d)); }
  const xs = segs.flatMap(s => [s[0], s[2]]), ys = segs.flatMap(s => [s[1], s[3]]);
  return { m, w, full, floorV, floor, segs, grid, Z, O, movers: O.filter(o => ['spin', 'slide', 'hammer', 'mill'].includes(o.t)), bumps: O.filter(o => o.t === 'bump'), portals: O.filter(o => o.t === 'portal'),
    isl: floor.length > 1 && Z.some(z => z.t === 'pad'), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], fr: m.fr || 1 };
}
// у каждого игрока своё место на старте
export const startPos = (m, slot) => slot == null ? m.s : [m.s[0] + (slot % 2 ? .33 : -.33), m.s[1] + (slot > 1 ? -.36 : .3)];
export function newBall(m, slot) { const [x, y] = startPos(m, slot); return { x, y, z: 0, vx: 0, vy: 0, vz: 0, r: BR, cube: false, lx: x, ly: y, cd: 0, sunk: false, alt: false, magnet: false, still: 0, roll: 0, tick: 0, lock: false, mcd: 0 }; }
export const speed = b => Math.hypot(b.vx, b.vy);
export const isStill = b => b.z <= 0 && !b.sunk && b.still > .12;
export function shoot(b, ang, pow) { const v = 1.2 + (VMAX - 1.2) * Math.max(0, Math.min(1, pow)); b.lx = b.x; b.ly = b.y; b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; b.still = 0; b.roll = 0; b.hops = 0; }

const m0 = new Float64Array(40), m1 = new Float64Array(40), none = () => { };
let SU = 0; // параметр ближайшей точки последнего вызова sd2
function sd2(ax, ay, bx, by, x, y) { // квадрат расстояния до отрезка, без выделения памяти
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let u = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; SU = u;
  const ex = x - ax - u * dx, ey = y - ay - u * dy; return ex * ex + ey * ey;
}
// Отскок от поверхности, которая сама движется со скоростью (wx, wy). Слабые касания гасятся: мяч не дрожит у борта.
function hit(b, nx, ny, wx, wy, e, minOut) {
  const vn = (b.vx - wx) * nx + (b.vy - wy) * ny;
  if (vn < 0) { const f = -vn, q = f < .3 ? 0 : f < 1 ? e * (f - .3) / .7 : e; b.vx += (1 + q) * f * nx; b.vy += (1 + q) * f * ny; }
  if (minOut) { const o = b.vx * nx + b.vy * ny; if (o < minOut) { b.vx += (minOut - o) * nx; b.vy += (minOut - o) * ny; } }
  return -vn;
}
// Борта. Если центр мяча оказался за бортом (упал на него сверху или вдавило), мяч съезжает внутрь.
// За шаг сдвигаем не дальше, чем мяч сам успел вдавиться: съезжает, а не перескакивает. on: опирается ли мяч о борт
function walls(b, C, ev, rnd) {
  const cap = Math.max(.07, speed(b) * DT + .01); let on = false;
  for (let it = 0; it < 4; it++) {
    const l = C.grid.get(Math.floor(b.x) * 4096 + Math.floor(b.y)); if (!l) return on;
    let best = b.r * b.r, bx = 0, by = 0, got = false;
    for (let i = 0; i < l.length; i++) { const q = l[i], d = sd2(q[0], q[1], q[2], q[3], b.x, b.y); if (d < best - 1e-9) { best = d; bx = q[0] + (q[2] - q[0]) * SU; by = q[1] + (q[3] - q[1]) * SU; got = true; } }
    if (!got || best < 1e-12) return on; on = true; const d = Math.sqrt(best), sg = !inPoly(C.floor, b.x, b.y) ? -1 : 1;
    const nx = (b.x - bx) / d * sg, ny = (b.y - by) / d * sg; const out = Math.min(cap, b.r - d * sg); b.x += nx * out; b.y += ny * out;
    const f = hit(b, nx, ny, 0, 0, b.cube ? .45 : .74);
    if (f > .5) { ev('wall', f); if (b.cube) { const j = (rnd() - .5) * 1.1, c = Math.cos(j), q = Math.sin(j), vx = b.vx; b.vx = vx * c - b.vy * q; b.vy = vx * q + b.vy * c; } }
    if (out === cap) return on;
  }
  return on;
}
// Мяч всё-таки приземлился за краем (сдуло или сбило в полёте): плавно съезжает обратно на поле, а не возвращается на место удара
function pullIn(b, C) {
  let best = 9, x = 0, y = 0; for (let i = 0; i < C.segs.length; i++) { const q = C.segs[i], d = sd2(q[0], q[1], q[2], q[3], b.x, b.y); if (d < best) { best = d; x = q[0] + (q[2] - q[0]) * SU; y = q[1] + (q[3] - q[1]) * SU; } }
  if (best >= 9 || best < 1e-12) return false; const d = Math.sqrt(best), nx = (x - b.x) / d, ny = (y - b.y) / d; b.x += nx * .07; b.y += ny * .07; hit(b, nx, ny, 0, 0, 0); return true;
}
// Мяч летит выше борта и вот-вот покинет поле. Если приземлится на поле, пусть летит (срезать угол по воздуху можно),
// если мимо, отскакивает от края как от борта. На картах из островов промах честный: мяч падает вниз.
function air(b, C, ev, rnd) {
  const l = C.grid.get(Math.floor(b.x) * 4096 + Math.floor(b.y)); if (!l) return; let near = false;
  for (let i = 0; i < l.length && !near; i++) { const q = l[i]; near = sd2(q[0], q[1], q[2], q[3], b.x, b.y) < b.r * b.r; } if (!near) return;
  const t = (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * (b.z - WALL_H))) / G; if (!inPoly(C.floor, b.x + b.vx * t, b.y + b.vy * t)) walls(b, C, ev, rnd);
}
// Движущиеся препятствия. Возвращает true, если мяч сдвинули.
function movers(b, C, t, ev) {
  let any = false; const dt = DT;
  for (let k = 0; k < C.movers.length; k++) {
    const o = C.movers[k], R = o.t === 'spin' ? o.l + .14 : o.t === 'slide' ? Math.abs(o.dx) + Math.abs(o.dy) + o.l + .24 : 3.2; if (Math.abs(b.x - o.x) > R + b.r + .1 || Math.abs(b.y - o.y) > R + b.r + .1) continue;
    const n = moverInto(o, t, m0); if (!n) continue; const same = moverInto(o, t - dt, m1) === n;
    for (let i = 0; i < n * 5; i += 5) {
      const r = m0[i + 4] + b.r, dd = sd2(m0[i], m0[i + 1], m0[i + 2], m0[i + 3], b.x, b.y); if (dd >= r * r || dd < 1e-12) continue;
      const u = SU, d = Math.sqrt(dd), p = same ? m1 : m0, px = m0[i] + (m0[i + 2] - m0[i]) * u, py = m0[i + 1] + (m0[i + 3] - m0[i + 1]) * u, qx = p[i] + (p[i + 2] - p[i]) * u, qy = p[i + 1] + (p[i + 3] - p[i + 1]) * u;
      // за один шаг выталкиваем не дальше .07: после заморозки мяч выезжает из препятствия, а не прыгает
      const nx = (b.x - px) / d, ny = (b.y - py) / d, out = Math.min(r - d, .07); b.x += nx * out; b.y += ny * out; any = true;
      const f = hit(b, nx, ny, (px - qx) / dt, (py - qy) / dt, o.t === 'hammer' ? 1 : .55); if (f > .4 && b.mcd <= 0) { b.mcd = .09; ev('mover', f, o); }
    }
  }
  return any;
}
// Мяч зажат между препятствием и бортом: выдавливаем вбок вдоль борта
function squeeze(b, C, t) {
  for (let k = 0; k < C.movers.length; k++) {
    const n = moverInto(C.movers[k], t, m0);
    for (let i = 0; i < n * 5; i += 5) {
      const r = m0[i + 4] + b.r, dd = sd2(m0[i], m0[i + 1], m0[i + 2], m0[i + 3], b.x, b.y); if (dd >= (r - .03) * (r - .03) || dd < 1e-12) continue;
      const d = Math.sqrt(dd), px = m0[i] + (m0[i + 2] - m0[i]) * SU, py = m0[i + 1] + (m0[i + 3] - m0[i + 1]) * SU, tx = -(b.y - py) / d, ty = (b.x - px) / d;
      const cx = (m0[i] + m0[i + 2]) / 2, cy = (m0[i + 1] + m0[i + 3]) / 2; let v = b.vx * tx + b.vy * ty; if (Math.abs(v) < .4) v = (b.x - cx) * tx + (b.y - cy) * ty >= 0 ? .4 : -.4;
      v = v > 0 ? Math.max(2.4, v) : Math.min(-2.4, v); b.vx = tx * v; b.vy = ty * v; return;
    }
  }
}
const CATCH = 6.8, RIM = HR - .03;
// Один шаг симуляции. ev(имя, сила) сообщает о событиях: wall, bump, mover, splash, ob, pad, portal, lip, sunk
// Шаг мяча вместе с подлянками. ef: до какой секунды лунки действует каждая. Случайность своя у каждого мяча,
// поэтому прогон вперёд и настоящий мяч совпадают точно.
let cur = null; const own = () => { cur.rs = (cur.rs || 7919) * 16807 % 2147483647; return cur.rs / 2147483647; }, UP = DT * .9;
// Великан растёт, пока вокруг есть место. В узком проходе он меньше, иначе борта трясли бы его туда-сюда
export function grow(b, C, big, d) { if (!big || b.z > .1) return b.r + Math.max(-d, Math.min(d, (big ? .5 : BR) - b.r)); if (b.r > BR && !clear(C, b.x, b.y, b.r - .03)) return Math.max(BR, b.r - d); return b.r < .5 && clear(C, b.x, b.y, b.r - .012) ? Math.min(.5, b.r + d) : b.r; }
export function drive(b, C, t, ef, ev = none) {
  b.cube = ef.cube > t; b.alt = ef.shift > t; b.magnet = ef.magnet > t;
  if (ef.freeze > t && b.z <= 0) { b.vx = b.vy = 0; return; } b.r = grow(b, C, ef.giant > t, UP); // во льду не растёт: иначе врос бы в борт
  cur = b; step(b, C, t, ev, own);
}
export function step(b, C, t, ev = none, rnd = Math.random) {
  if (b.sunk) return;
  const dt = DT, ground = b.z <= 0 && b.vz <= 0;
  let a = 1.6 * C.fr, k = .55, ax = 0, ay = 0;
  if (b.cd > 0) b.cd -= dt; b.mcd = b.mcd > 0 ? b.mcd - dt : 0;
  if (b.cube) { a = 4.6; k = .9; }
  for (let i = 0; i < C.Z.length; i++) {
    const z = C.Z[i], c = z.c, dd = sd2(c[0], c[1], c[2], c[3], b.x, b.y); if (dd > c[4] * c[4]) continue;
    if (z.t === 'wind') { if (b.z < 1.5) { ax += z.ux * z.f; ay += z.uy * z.f; } continue; }
    if (!ground) continue;
    if (z.t === 'sand') { a = 8; k = 1.6; }
    else if (z.t === 'ice') { a = .45; k = .12; }
    else if (z.t === 'boost') { if (b.vx * z.ux + b.vy * z.uy < 11) { ax += z.ux * 34; ay += z.uy * 34; } }
    else if (z.t === 'belt') { const sp = z.f || 2.2; let px = (z.ux * sp - b.vx) * 5, py = (z.uy * sp - b.vy) * 5; const pl = Math.hypot(px, py); if (pl > 5) { px *= 5 / pl; py *= 5 / pl; } ax += px; ay += py; a = 0; k = 0; }
    else if (z.t === 'pad') { if (b.cd <= 0) { const s = Math.max(PAD_V, Math.min(speed(b), 7)); b.vx = z.ux * s; b.vy = z.uy * s; b.vz = PAD_VZ; b.z = .01; b.cd = .4; ev('pad', 1); } }
    else if (z.t === 'water' && Math.sqrt(dd) < c[4] - .1) { ev('splash', 1); respawn(b); return; }
  }
  const alt = b.alt && C.m.h2, h = alt ? C.m.h2 : C.m.h, dx = h[0] - b.x, dy = h[1] - b.y, dh = Math.hypot(dx, dy);
  const sp0 = speed(b);
  if (b.vz <= 0 && b.z < .1 && b.r < .4 && dh < .62) {
    if (dh < RIM) {
      // p: насколько мимо центра идёт мяч (0 в центр, 1 по самому краю). По центру лунка ловит и сильный удар, по краю только спокойный.
      const p = sp0 > .01 ? Math.min(1, Math.abs(b.vx * dy - b.vy * dx) / sp0 / RIM) : 0;
      if (sp0 < (b.magnet ? 10 : CATCH * (1 - .5 * p * p))) { b.sunk = true; b.vx = b.vy = b.vz = 0; b.hx = b.x; b.hy = b.y; b.x = h[0]; b.y = h[1]; ev('sunk', 1); return; }
      if (ground && b.cd <= 0) { // проскочил: по центру подпрыгивает, по краю его ещё и заворачивает вокруг лунки
        const tw = p * .55 * (b.vx * dy - b.vy * dx > 0 ? 1 : -1), c = Math.cos(tw), s = Math.sin(tw), vx = b.vx; b.vx = (vx * c - b.vy * s) * .8; b.vy = (vx * s + b.vy * c) * .8; b.vz = 2.1 - .9 * p; b.z = .01; b.cd = .3; ev('lip', 1);
      }
    }
    if (dh > .01 && sp0 < 3.2) { ax += dx / dh * 6; ay += dy / dh * 6; }
  }
  if (b.magnet && dh < 4 && dh > .01 && sp0 > .3) { const f = 9 * (1 - dh / 5); ax += dx / dh * f; ay += dy / dh * f; }
  b.vx += ax * dt; b.vy += ay * dt;
  if (b.z <= 0 && b.vz <= 0) {
    const s = speed(b), dec = (a + k * s) * dt;
    if (s <= dec || (s < .06 && Math.hypot(ax, ay) <= a)) { b.vx = b.vy = 0; } else { b.vx *= 1 - dec / s; b.vy *= 1 - dec / s; }
    b.z = 0; b.vz = 0;
  } else { b.vz -= G * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; if (b.vz < -1.6) { ev('land', -b.vz); b.vz *= -.32; b.z = .001; } else b.vz = 0; } }
  let s = speed(b); if (s > 15) { b.vx *= 15 / s; b.vy *= 15 / s; }
  b.x += b.vx * dt; b.y += b.vy * dt;
  let on = false; if (b.z < WALL_H) on = walls(b, C, ev, rnd); else if (!C.isl) air(b, C, ev, rnd);
  if (b.z < .7) {
    let moved = false;
    for (let i = 0; i < C.bumps.length; i++) { const o = C.bumps[i], r = (o.r || .42) + b.r, dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy); if (d < r && d > 1e-6) { const out = Math.min(r - d, Math.max(.07, speed(b) * dt + .01)); b.x += dx / d * out; b.y += dy / d * out; hit(b, dx / d, dy / d, 0, 0, .9, 5); if (b.mcd <= 0) { b.mcd = .06; ev('bump', 5, o); } moved = true; } }
    if (C.movers.length && movers(b, C, t, ev)) { if (b.z < WALL_H) { on = walls(b, C, ev, rnd) || on; squeeze(b, C, t); } } else if (moved && b.z < WALL_H) on = walls(b, C, ev, rnd) || on;
  }
  s = speed(b); if (s > 15) { b.vx *= 15 / s; b.vy *= 15 / s; }
  if (C.portals.length && b.z < .3) portals(b, C, ev);
  if (!isFinite(b.x + b.y + b.vx + b.vy)) { respawn(b); return; }
  b.tick = (b.tick || 0) + 1;
  if (on) b.lost = false; else if (b.z < WALL_H && (b.lost || b.tick % 4 === 0)) { b.lost = !inPoly(C.floor, b.x, b.y); if (b.lost && (C.isl || !pullIn(b, C))) { ev('ob', 1); b.lost = false; respawn(b); return; } }
  s = speed(b); b.still = b.z <= 0 && s < .12 ? b.still + dt : 0; b.roll += dt;
  if (b.still > .12) { b.lx = b.x; b.ly = b.y; b.hops = 0; } // сюда вернётся, если пнут или столкнут в воду
}
// Больше 4 переносов за один удар не бывает.
// Портал: после переноса он выключен, пока мяч не отъедет от обоих концов. Иначе остановившийся мяч скачет туда-сюда.
function portals(b, C, ev) {
  let near = false;
  for (let i = 0; i < C.portals.length; i++) for (let k = 0; k < 2; k++) {
    const o = C.portals[i], p = k ? o.b : o.a, q = k ? o.a : o.b, d = Math.hypot(b.x - p[0], b.y - p[1]); if (d < .55) near = true;
    if (d >= .42 || b.lock || b.cd > 0 || b.hops > 3) continue;
    b.x = q[0]; b.y = q[1]; b.lock = true; b.hops = (b.hops || 0) + 1; b.cd = .1; const s = speed(b);
    if (s < 2.5) { if (s > .01) { b.vx *= 2.5 / s; b.vy *= 2.5 / s; } else { b.vx = 0; b.vy = 2.5; } } ev('portal', 1); return;
  }
  if (!near) b.lock = false;
}
export function respawn(b) { b.x = b.lx; b.y = b.ly; b.z = 0; b.vx = b.vy = b.vz = 0; b.still = 0; b.cd = .2; }

// Свободно ли место для круга радиуса r: внутри пола и не ближе r к борту
export function clear(C, x, y, r) { const l = C.grid.get(Math.floor(x) * 4096 + Math.floor(y)); if (l) for (let i = 0; i < l.length; i++) { const q = l[i]; if (sd2(q[0], q[1], q[2], q[3], x, y) < r * r) return false; } return inPoly(C.floor, x, y); }
// Карта расстояний до лунки по полу (для ботов и проверки проходимости)
export function distField(C, alt = false) {
  const g = .25, [x0, y0, x1, y1] = C.box, W = Math.ceil((x1 - x0) / g) + 1, H = Math.ceil((y1 - y0) / g) + 1, D = new Float32Array(W * H).fill(1e9), ok = new Uint8Array(W * H);
  const danger = C.Z.filter(z => z.t === 'water'), pads = C.Z.filter(z => z.t === 'pad');
  const near = (x, y) => { const l = C.grid.get(Math.floor(x) * 4096 + Math.floor(y)); return l ? l.some(q => segDist(q[0], q[1], q[2], q[3], x, y)[0] < .24) : false; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * g, y = y0 + j * g; ok[j * W + i] = inPoly(C.floor, x, y) && !near(x, y) && !danger.some(z => segDist(z.c[0], z.c[1], z.c[2], z.c[3], x, y)[0] < z.c[4] + .05) ? 1 : 0; }
  const id = (x, y) => Math.max(0, Math.min(H - 1, Math.round((y - y0) / g))) * W + Math.max(0, Math.min(W - 1, Math.round((x - x0) / g)));
  const h = alt && C.m.h2 ? C.m.h2 : C.m.h, links = new Map(), link = (to, from, c) => { const k = id(...to); (links.get(k) || links.set(k, []).get(k)).push([id(...from), c]); };
  for (const p of C.portals) { link(p.b, p.a, .5); link(p.a, p.b, .5); }
  for (const z of pads) { const px = (z.c[0] + z.c[2]) / 2, py = (z.c[1] + z.c[3]) / 2; for (const f of [4.2, 5, 5.8]) link([px + z.ux * f, py + z.uy * f], [px, py], 1.5); }
  const bk = []; const push = (k, d) => { if (d < D[k]) { D[k] = d; const q = Math.floor(d / g); (bk[q] ||= []).push(k); } };
  push(id(h[0], h[1]), 0); ok[id(h[0], h[1])] = 1;
  for (let q = 0; q < bk.length; q++) for (let n = 0; bk[q] && n < bk[q].length; n++) {
    const k = bk[q][n], d = D[k]; if (Math.floor(d / g) < q) continue; const i = k % W, j = (k - i) / W;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && i + a >= 0 && i + a < W && j + b >= 0 && j + b < H) { const e = k + a + b * W; if (ok[e]) push(e, d + g * (a && b ? 1.414 : 1)); }
    for (const [e, c] of links.get(k) || []) push(e, d + c);
  }
  return { at(x, y) { let v = D[id(x, y)]; if (v > 1e8) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) v = Math.min(v, D[id(x + a * g, y + b * g)] + Math.hypot(a, b) * g); return v; } };
}
// Подбор удара: перебор вариантов симуляцией. Генератор, чтобы не тормозить кадр.
export function* planShot(b0, C, F, t, tries = 70, rnd = Math.random) {
  let best = null;
  for (let i = 0; i < tries; i++) {
    let ang, pow; if (i < tries * .65 || !best) { ang = rnd() * TAU; pow = .08 + rnd() * .92; } else { ang = best.ang + (rnd() - .5) * .22; pow = Math.max(.03, Math.min(1, best.pow + (rnd() - .5) * .16)); }
    const b = { ...b0 }; shoot(b, ang, pow); let pen = 0, n = 0; const ev = e => { if (e === 'splash' || e === 'ob') pen = 1; };
    for (; n < 120 * 7 && !pen && !b.sunk; n++) { step(b, C, t + n * DT, ev, rnd); if (b.still > .1) break; if (n % 240 === 239) yield best; } // порциями, чтобы не съедать кадр
    const c = b.sunk ? -2 + n * 1e-4 : pen ? 1e6 : F.at(b.x, b.y);
    if (!best || c < best.c) best = { ang, pow, c, sunk: b.sunk };
    yield best;
  }
  return best;
}
