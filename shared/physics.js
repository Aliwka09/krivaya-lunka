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
export const ORB = { hub: .24, arm: .08, kick: 1.7 }; // kick: во сколько раз лопасть бьёт сильнее, чем движется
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
  else if (o.t === 'walk') { const p = walkAt(o, t); n = cap5(B, n, p[0], p[1], p[0] + .001, p[1], o.r || .3); }
  else if (o.t === 'gate') { // шлагбаум: опущен, поднялся, опущен
    if (gateUp(o, t) < .5) { const c = Math.cos(rad(o.d - 90)) * o.l, s = Math.sin(rad(o.d - 90)) * o.l; n = cap5(B, n, o.x - c, o.y - s, o.x + c, o.y + s, .13); }
  } else if (o.t === 'orb') { // карусель: втулка, лопасти и шары на концах. Всё твёрдое
    const k = o.n || 3; n = cap5(B, n, o.x, o.y, o.x + .001, o.y, ORB.hub); for (let i = 0; i < k; i++) { const a = rad(o.ph || 0) + o.sp * t + TAU * i / k, x = o.x + Math.cos(a) * o.R, y = o.y + Math.sin(a) * o.R; n = cap5(B, n, o.x, o.y, x, y, ORB.arm); n = cap5(B, n, x, y, x + .001, y, o.r || .3); }
  } else if (o.t === 'post') { // ряд столбиков: чётные и нечётные выезжают по очереди
    const c = Math.cos(rad(o.d - 90)), s = Math.sin(rad(o.d - 90)); for (let i = 0; i < o.n; i++) { if (postUp(o, i, t) < .4) continue; const u = (i - (o.n - 1) / 2) * o.g; n = cap5(B, n, o.x + u * c, o.y + u * s, o.x + u * c + .001, o.y + u * s, .22); }
  }
  return n;
}
const sm = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), wrap = u => u - Math.floor(u);
// Доля подъёма 0..1. op: какую часть времени путь открыт
export const gateUp = (o, t) => { const u = wrap(t / o.T + (o.ph || 0) / 360), k = .3 / o.T, op = o.op || .5; return sm(u / k) * (1 - sm((u - op) / k)); };
export const postUp = (o, i, t) => { const u = wrap(t / o.T + (o.ph || 0) / 360 + (i % 2) / 2), k = .22 / o.T; return sm(u / k) * (1 - sm((u - .5) / k)); };
// Зверь ходит по дорожке туда и обратно, у концов замедляется. Возвращает [x, y, куда смотрит]
const WK = [0, 0, 0]; export function walkAt(o, t) {
  const P = o.pts, u = .5 - .5 * Math.cos(TAU * (t / o.T + (o.ph || 0) / 360)), back = Math.sin(TAU * (t / o.T + (o.ph || 0) / 360)) < 0; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); let s = u * L, i = 1; for (; i < P.length - 1; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= d) break; s -= d; }
  const a = P[i - 1], b = P[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.min(1, s / d); WK[0] = a[0] + (b[0] - a[0]) * k; WK[1] = a[1] + (b[1] - a[1]) * k; WK[2] = Math.atan2(b[1] - a[1], b[0] - a[0]) + (back ? Math.PI : 0); return WK;
}
export const tiltAt = (o, t) => Math.sin(TAU * t / o.T + rad(o.ph || 0)); // наклон площадки от -1 до 1
export const laserOn = (o, t) => wrap(t / o.T + (o.ph || 0) / 360) >= (o.op || .5);
export const jetOn = (o, t) => wrap(t / o.T + (o.ph || 0) / 360) < (o.op || .4);
export const pipeOut = (o, t) => Math.floor(t / o.T) % o.outs.length; export const TILT_H = .13; // подъём края качающейся площадки на единицу длины
export const cannonAng = (o, t) => rad(o.d) + rad(o.a || 0) * Math.sin(TAU * t / (o.T || 4) + rad(o.ph || 0));
export const LOAD = .75, CAN_Z = .35; // столько секунд мяч ждёт в пушке; высота дула
export const cannonFly = o => (o.v || 6.2) * ((o.vz || 4.4) + Math.sqrt((o.vz || 4.4) ** 2 + 2 * G * CAN_Z)) / G;
// Высота горки (h > 0) или воронки (h < 0) в точке: нужна картинке, а физике хватает уклона
export function height(C, x, y, t = 0) { let z = 0; for (let i = 0; i < C.tilts.length; i++) { const o = C.tilts[i], c = o.c; if (sd2(c[0], c[1], c[2], c[3], x, y) < c[4] * c[4]) z -= ((x - o.x) * o.ux + (y - o.y) * o.uy) * TILT_H * tiltAt(o, t); } for (let i = 0; i < C.hills.length; i++) { const o = C.hills[i], d = Math.hypot(x - o.x, y - o.y); if (d < o.r) z += o.h * (.5 + .5 * Math.cos(Math.PI * d / o.r)); } return z; }
function cap5(B, n, a, b, c, d, r) { const i = n * 5; B[i] = a; B[i + 1] = b; B[i + 2] = c; B[i + 3] = d; B[i + 4] = r; return n + 1; }
const mt = new Float64Array(64);
export function moverAt(o, t, out = []) { const n = moverInto(o, t, mt); out.length = 0; for (let i = 0; i < n; i++) out.push([...mt.subarray(i * 5, i * 5 + 5)]); return out; }
export const hammerAng = (o, t) => 1.15 * Math.sin(TAU * t / (o.T || 2.6) + rad(o.ph || 0));

// То же, что inPoly(C.floor), но проверяет только рёбра своей полоски по y: на длинных картах это в десятки раз быстрее
function inside(C, x, y) { const l = C.rows.get(Math.floor(y)); let r = false; if (l) for (let i = 0; i < l.length; i += 4) if ((l[i + 1] > y) !== (l[i + 3] > y) && x < (l[i + 2] - l[i]) * (y - l[i + 1]) / (l[i + 3] - l[i + 1]) + l[i]) r = !r; return r; }
function rowsOf(mp) {
  const M = new Map(); for (const poly of mp) for (const ring of poly) for (let i = 0, j = ring.length - 2; i < ring.length - 1; j = i++) { const a = ring[i], b = ring[j]; if (a[1] === b[1]) continue; for (let k = Math.floor(Math.min(a[1], b[1])); k <= Math.floor(Math.max(a[1], b[1])); k++) { let l = M.get(k); if (!l) M.set(k, l = []); l.push(a[0], a[1], b[0], b[1]); } }
  for (const [k, l] of M) M.set(k, Float64Array.from(l)); return M;
}
export const MOVERS = ['spin', 'slide', 'hammer', 'mill', 'gate', 'orb', 'post', 'walk'];
// Разобранные карты общие для игры и ботов: одна и та же лунка не считается дважды
const READY = new Map(); export function compiled(m) { let C = READY.get(m); if (!C) { C = compile(m); READY.set(m, C); if (READY.size > 4) READY.delete(READY.keys().next().value); } return C; }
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
  const at = (o, r) => [o.x, o.y, o.x + .001, o.y, r]; // круглые зоны от новых препятствий
  for (const o of O) { if (o.t === 'tilt') { const c = Math.cos(rad(o.d)), s = Math.sin(rad(o.d)), k = o.l - o.w; o.c = [o.x - c * k, o.y - s * k, o.x + c * k, o.y + s * k, o.w]; o.ux = c; o.uy = s; Z.push({ t: 'tilt', c: o.c, o }); } else if (o.t === 'jet') Z.push({ t: 'jet', c: at(o, o.r || .5), o }); else if (o.t === 'walk') { const X = o.pts.map(p => p[0]), Y = o.pts.map(p => p[1]); o.x = (Math.min(...X) + Math.max(...X)) / 2; o.y = (Math.min(...Y) + Math.max(...Y)) / 2; o.R = Math.max(...X.map(x => Math.abs(x - o.x)), ...Y.map(y => Math.abs(y - o.y))) + (o.r || .3); } else if (o.t === 'disc') Z.push({ t: 'disc', c: at(o, o.r), x: o.x, y: o.y, sp: o.sp }); else if (o.t === 'hill') Z.push({ t: 'hill', c: at(o, o.r), x: o.x, y: o.y, r: o.r, h: o.h }); else if (o.t === 'grav') Z.push({ t: 'grav', c: at(o, o.R), x: o.x, y: o.y, R: o.R, f: o.f || 5 }); }
  for (const z of Z) if (z.d != null) { z.ux = Math.cos(rad(z.d)); z.uy = Math.sin(rad(z.d)); }
  const xs = segs.flatMap(s => [s[0], s[2]]), ys = segs.flatMap(s => [s[1], s[3]]);
  return { m, w, full, floorV, floor, rows: rowsOf(floor), segs, grid, Z, O, movers: O.filter(o => MOVERS.includes(o.t)), bumps: O.filter(o => o.t === 'bump' || o.t === 'grav'), hills: O.filter(o => o.t === 'hill'), doors: O.filter(o => o.t === 'door').map(o => ({ ...o, ux: Math.cos(rad(o.d)), uy: Math.sin(rad(o.d)) })), cannons: O.filter(o => o.t === 'cannon' || o.t === 'pipe'), tilts: O.filter(o => o.t === 'tilt'), lasers: O.filter(o => o.t === 'laser').map(o => ({ ...o, ux: Math.cos(rad(o.d)), uy: Math.sin(rad(o.d)) })), springs: O.filter(o => o.t === 'spring').map(o => { const c = Math.cos(rad(o.d - 90)) * o.l, s = Math.sin(rad(o.d - 90)) * o.l; o.s = [o.x - c, o.y - s, o.x + c, o.y + s]; return o; }), portals: O.filter(o => o.t === 'portal'),
    isl: floor.length > 1 && (Z.some(z => z.t === 'pad') || O.some(o => o.t === 'cannon')), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], fr: m.fr || 1 };
}
// у каждого игрока своё место на старте
export const startPos = (m, slot) => slot == null ? m.s : [m.s[0] + (slot % 2 ? .33 : -.33), m.s[1] + (slot > 1 ? -.36 : .3)];
export function newBall(m, slot) { const [x, y] = startPos(m, slot); return { x, y, z: 0, vx: 0, vy: 0, vz: 0, r: BR, cube: false, lx: x, ly: y, cd: 0, sunk: false, alt: false, magnet: false, still: 0, roll: 0, tick: 0, lock: false, mcd: 0, bt: 0, bn: 0, rx: 0, ry: 0, w: 0, rim: 0, hops: 0, can: 0, ci: 0, pv: 0 }; }
export const speed = b => Math.sqrt(b.vx * b.vx + b.vy * b.vy);
export const isStill = b => b.z <= 0 && !b.sunk && b.still > .12 && !(b.can > 0);
// ---- Качение. Мяч хранит не только скорость (vx, vy), но и вращение: rx, ry это скорость, с которой он катился бы без скольжения,
// w вращение вокруг вертикали (боковая закрутка). Пока v и r не совпали, мяч проскальзывает, и трение их сводит:
// у сплошного шара на каждые 2 части потерянной скорости вращение набирает 5.
const GRIP = 7, GRIP_ICE = .22, GRIP_SAND = 25, SKATE = .4, SWING = .6; // сцепление травы, льда и песка; доля вращения, до которой мяч раскручивается на льду; доля вращения сразу после удара
export function shoot(b, ang, pow) { const v = 1.2 + (VMAX - 1.2) * Math.max(0, Math.min(1, pow)); b.lx = b.x; b.ly = b.y; b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; b.rx = b.vx * SWING; b.ry = b.vy * SWING; b.w = 0; b.rim = 0; b.still = 0; b.roll = 0; b.hops = 0; }
// Толчок со стороны (пинок, ветерок, чужой мяч): большая часть уходит сразу во вращение
export function kick(b, vx, vy, k = .8) { b.vx += vx; b.vy += vy; b.rx += vx * k; b.ry += vy * k; b.rim = 0; b.still = 0; }
// Столкновение двух мячей: импульс по линии центров и немного боковой закрутки от трения. (nx, ny): от a к b.
// ma, mb: обратные массы (0 значит вмёрз и не двигается). Меняет оба мяча, возвращает скорость сближения или 0
export const invMass = b => (BR / b.r) ** 2;
export function collide(a, b, nx, ny, ma, mb) {
  const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, m = ma + mb; if (vn < .15 || !m) return 0; const j = 1.9 * vn / m, tx = -ny, ty = nx;
  let q = ((a.vx - b.vx) * tx + (a.vy - b.vy) * ty + a.w + b.w) / (3.5 * m); const lim = .14 * j; q = q > lim ? lim : q < -lim ? -lim : q;
  const ix = nx * j + tx * q, iy = ny * j + ty * q; a.w -= 2.5 * q * ma; b.w -= 2.5 * q * mb; kick(a, -ix * ma, -iy * ma, a.vx * ix + a.vy * iy > 0 ? .5 : .8); kick(b, ix * mb, iy * mb, b.vx * ix + b.vy * iy < 0 ? .5 : .8); return vn;
}
// Вращение чужого мяча для глаз: по сети приходит только путь, поэтому раскрутку повторяем по тем же правилам. o: {rx, ry}
export function spinView(o, C, x, y, z, vx, vy, dt) {
  if (z > .02) return; let ice = false; for (let i = 0; i < C.Z.length; i++) { const e = C.Z[i]; if (e.t === 'ice') { const c = e.c; if (sd2(c[0], c[1], c[2], c[3], x, y) < c[4] * c[4]) ice = true; } }
  const k = ice ? SKATE : 1, dx = vx * k - o.rx, dy = vy * k - o.ry, d = Math.hypot(dx, dy), m = ice ? d * Math.min(1, 2.5 * dt) : Math.min(d, GRIP * 2.5 * dt); if (d > 1e-6) { o.rx += dx / d * m; o.ry += dy / d * m; }
}

const m0 = new Float64Array(64), m1 = new Float64Array(64), none = () => { };
const SV = new Float64Array(1); // параметр ближайшей точки последнего вызова sd2
function sd2(ax, ay, bx, by, x, y) { // квадрат расстояния до отрезка, без выделения памяти
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let u = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; SV[0] = u;
  const ex = x - ax - u * dx, ey = y - ay - u * dy; return ex * ex + ey * ey;
}
// Отскок от поверхности, которая сама движется со скоростью (wx, wy). Слабые касания гасятся: мяч не дрожит у борта.
// Чем сильнее удар в лоб, тем больше теряется; вдоль борта мяч чуть тормозит трение, оно же подкручивает его.
function hit(b, nx, ny, wx, wy, e, minOut) {
  const ox = b.vx, oy = b.vy, vn = (b.vx - wx) * nx + (b.vy - wy) * ny;
  if (vn < 0) {
    const f = -vn, q = f < .3 ? 0 : f < 1 ? e * (f - .3) / .7 : e; b.vx += (1 + q) * f * nx; b.vy += (1 + q) * f * ny;
    if (f > .3 && !b.cube) { const sl = (b.vx - wx) * -ny + (b.vy - wy) * nx - b.w, lim = .1 * (1 + q) * f; let j = sl * 2 / 7; j = j > lim ? lim : j < -lim ? -lim : j; b.vx += j * ny; b.vy -= j * nx; b.w += 2.5 * j; }
  }
  if (minOut) { const o = b.vx * nx + b.vy * ny; if (o < minOut) { b.vx += (minOut - o) * nx; b.vy += (minOut - o) * ny; } }
  b.rx += (b.vx - ox) * .9; b.ry += (b.vy - oy) * .9; return -vn;
}
// Борта. Если центр мяча оказался за бортом (упал на него сверху или вдавило), мяч съезжает внутрь.
// За шаг сдвигаем не дальше, чем мяч сам успел вдавиться: съезжает, а не перескакивает. on: опирается ли мяч о борт
function walls(b, C, ev, rnd) {
  const cap = Math.max(.07, speed(b) * DT + .01); let on = false;
  for (let it = 0; it < 4; it++) {
    const l = C.grid.get(Math.floor(b.x) * 4096 + Math.floor(b.y)); if (!l) return on;
    let best = b.r * b.r, bx = 0, by = 0, got = false;
    for (let i = 0; i < l.length; i++) { const q = l[i], d = sd2(q[0], q[1], q[2], q[3], b.x, b.y); if (d < best - 1e-9) { best = d; bx = q[0] + (q[2] - q[0]) * SV[0]; by = q[1] + (q[3] - q[1]) * SV[0]; got = true; } }
    if (!got || best < 1e-12) return on; on = true; const d = Math.sqrt(best), sg = !inside(C, b.x, b.y) ? -1 : 1;
    const nx = (b.x - bx) / d * sg, ny = (b.y - by) / d * sg; const out = Math.min(cap, b.r - d * sg); b.x += nx * out; b.y += ny * out;
    const vn = -(b.vx * nx + b.vy * ny), f = hit(b, nx, ny, 0, 0, b.cube ? .45 : vn > 0 ? .8 - .007 * vn : .8);
    if (f > .5) { ev('wall', f); if (b.cube) { const j = (rnd() - .5) * 1.1, c = Math.cos(j), q = Math.sin(j), vx = b.vx; b.vx = vx * c - b.vy * q; b.vy = vx * q + b.vy * c; } }
    if (out === cap) return on;
  }
  return on;
}
// Мяч всё-таки приземлился за краем (сдуло или сбило в полёте): плавно съезжает обратно на поле, а не возвращается на место удара
function pullIn(b, C) {
  let best = 9, x = 0, y = 0; for (let i = 0; i < C.segs.length; i++) { const q = C.segs[i], d = sd2(q[0], q[1], q[2], q[3], b.x, b.y); if (d < best) { best = d; x = q[0] + (q[2] - q[0]) * SV[0]; y = q[1] + (q[3] - q[1]) * SV[0]; } }
  if (best >= 9 || best < 1e-12) return false; const d = Math.sqrt(best), nx = (x - b.x) / d, ny = (y - b.y) / d; b.x += nx * .07; b.y += ny * .07; hit(b, nx, ny, 0, 0, 0); return true;
}
// Мяч летит выше борта и вот-вот покинет поле. Если приземлится на поле, пусть летит (срезать угол по воздуху можно),
// если мимо, отскакивает от края как от борта. На картах из островов промах честный: мяч падает вниз.
function air(b, C, ev, rnd) {
  const l = C.grid.get(Math.floor(b.x) * 4096 + Math.floor(b.y)); if (!l) return; let near = false;
  for (let i = 0; i < l.length && !near; i++) { const q = l[i]; near = sd2(q[0], q[1], q[2], q[3], b.x, b.y) < b.r * b.r; } if (!near) return;
  const t = (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * (b.z - WALL_H))) / G; if (!inside(C, b.x + b.vx * t, b.y + b.vy * t)) walls(b, C, ev, rnd);
}
// Движущиеся препятствия. Возвращает true, если мяч сдвинули.
function movers(b, C, t, ev) {
  if (b.ghost) return false; // «Насквозь»: проходит сквозь всё, что движется
  let any = false; const dt = DT;
  for (let k = 0; k < C.movers.length; k++) {
    const o = C.movers[k], R = o.t === 'spin' ? o.l + .14 : o.t === 'gate' ? o.l + .14 : o.t === 'walk' ? o.R : o.t === 'orb' ? o.R + (o.r || .3) : o.t === 'post' ? o.n * o.g / 2 + .22 : o.t === 'slide' ? Math.abs(o.dx) + Math.abs(o.dy) + o.l + .24 : 3.2; if (Math.abs(b.x - o.x) > R + b.r + .1 || Math.abs(b.y - o.y) > R + b.r + .1) continue;
    const n = moverInto(o, t, m0); if (!n) continue; const same = moverInto(o, t - dt, m1) === n;
    for (let i = 0; i < n * 5; i += 5) {
      const r = m0[i + 4] + b.r, dd = sd2(m0[i], m0[i + 1], m0[i + 2], m0[i + 3], b.x, b.y); if (dd >= r * r || dd < 1e-12) continue;
      const u = SV[0], d = Math.sqrt(dd), p = same ? m1 : m0, px = m0[i] + (m0[i + 2] - m0[i]) * u, py = m0[i + 1] + (m0[i + 3] - m0[i + 1]) * u, qx = p[i] + (p[i + 2] - p[i]) * u, qy = p[i + 1] + (p[i + 3] - p[i + 1]) * u;
      // за один шаг выталкиваем не дальше .07: после заморозки мяч выезжает из препятствия, а не прыгает
      const nx = (b.x - px) / d, ny = (b.y - py) / d, out = Math.min(r - d, .07); b.x += nx * out; b.y += ny * out; any = true;
      const g = o.t === 'orb' && b.mcd <= 0 ? ORB.kick : 1, f = hit(b, nx, ny, (px - qx) / dt * g, (py - qy) / dt * g, o.t === 'hammer' || o.t === 'walk' ? 1 : .55); if (g > 1 && f > .3) { const x = b.x - o.x, y = b.y - o.y, q = .45 * Math.min(f, 4) / (Math.hypot(x, y) || 1); b.vx += x * q; b.vy += y * q; } /* карусель сбрасывает мяч наружу, а не гоняет по кругу */ if (f > .4 && b.mcd <= 0) { b.mcd = .09; ev('mover', f, o); }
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
      const d = Math.sqrt(dd), px = m0[i] + (m0[i + 2] - m0[i]) * SV[0], py = m0[i + 1] + (m0[i + 3] - m0[i + 1]) * SV[0], tx = -(b.y - py) / d, ty = (b.x - px) / d;
      const cx = (m0[i] + m0[i + 2]) / 2, cy = (m0[i + 1] + m0[i + 3]) / 2; let v = b.vx * tx + b.vy * ty; if (Math.abs(v) < .4) v = (b.x - cx) * tx + (b.y - cy) * ty >= 0 ? .4 : -.4;
      v = v > 0 ? Math.max(2.4, v) : Math.min(-2.4, v); b.vx = tx * v; b.vy = ty * v; return;
    }
  }
}
// Трение скольжения: не больше m за шаг. Сводит скорость и вращение
function grab(b, m) { const sx = b.vx - b.rx, sy = b.vy - b.ry, s = Math.hypot(sx, sy); if (s < 1e-7) return; const d = m < s * 2 / 7 ? m : s * 2 / 7, x = sx / s * d, y = sy / s * d; b.vx -= x; b.vy -= y; b.rx += x * 2.5; b.ry += y * 2.5; }
function sink(b, h, ev) { b.sunk = true; b.vx = b.vy = b.vz = b.rx = b.ry = b.w = b.rim = 0; b.hx = b.x; b.hy = b.y; b.x = h[0]; b.y = h[1]; ev('sunk', 1); }
const CATCH = 6.8, RIM = HR - .03;
// Один шаг симуляции. ev(имя, сила) сообщает о событиях: wall, bump, mover, splash, ob, pad, portal, lip, sunk
// Шаг мяча вместе с подлянками. ef: до какой секунды лунки действует каждая. Случайность своя у каждого мяча,
// поэтому прогон вперёд и настоящий мяч совпадают точно.
let cur = null; const own = () => { cur.rs = (cur.rs || 7919) * 16807 % 2147483647; return cur.rs / 2147483647; }, UP = DT * .9;
// Великан растёт, пока вокруг есть место. В узком проходе он меньше, иначе борта трясли бы его туда-сюда
function free(C, x, y, r) { if (!clear(C, x, y, r)) return false; for (let i = 0; i < C.bumps.length; i++) { const o = C.bumps[i], q = (o.r || .42) + r; if ((x - o.x) ** 2 + (y - o.y) ** 2 < q * q) return false; } return true; }
export function grow(b, C, big, d) { if (!big || b.z > .1) return b.r + Math.max(-d, Math.min(d, (big ? .5 : BR) - b.r)); if (b.r > BR && !free(C, b.x, b.y, b.r - .03)) return Math.max(BR, b.r - d); return b.r < .5 && free(C, b.x, b.y, b.r - .012) ? Math.min(.5, b.r + d) : b.r; }
export function drive(b, C, t, ef, ev = none) {
  b.cube = ef.cube > t; b.soap = ef.soap > t; b.ghost = ef.ghost > t; b.alt = ef.shift > t; b.magnet = ef.magnet > t;
  if (ef.freeze > t && b.z <= 0) { b.vx = b.vy = b.rx = b.ry = b.w = b.rim = 0; return; } b.r = grow(b, C, ef.giant > t, UP); // во льду не растёт: иначе врос бы в борт
  cur = b; step(b, C, t, ev, own);
}
export function step(b, C, t, ev = none, rnd = Math.random) {
  if (b.sunk) return;
  if (b.can > 0) { const o = C.cannons[b.ci]; if (o) { loaded(b, o, t, ev); return; } b.can = 0; }
  const dt = DT, ground = b.z <= 0 && b.vz <= 0;
  let a = 1.6 * C.fr, k = .43, ax = 0, ay = 0, grip = GRIP, ice = false;
  if (b.cd > 0) b.cd -= dt; b.mcd = b.mcd > 0 ? b.mcd - dt : 0; b.bt = b.bt > 0 ? b.bt - dt : 0;
  if (b.cube) { a = 4.6; k = .9; } else if (b.soap) { a *= .4; k = .22; grip = GRIP_ICE; } // мыло: катится вдвое дальше, плохо зацепляется
  // still < .25: успокоившийся у планеты или в центре круга мяч лежит намертво, а не ползёт по волоску
  for (let i = 0; i < C.Z.length; i++) {
    const z = C.Z[i], c = z.c, dd = sd2(c[0], c[1], c[2], c[3], b.x, b.y); if (dd > c[4] * c[4]) continue;
    if (z.t === 'wind') { if (b.z < 1.5) { ax += z.ux * z.f; ay += z.uy * z.f; } continue; }
    if (z.t === 'grav') { if (b.z < 1.2 && b.still < .25) { const d = Math.sqrt(dd) || 1, f = z.f * (1 - d / z.R) + z.f * .15; ax += (z.x - b.x) / d * f; ay += (z.y - b.y) / d * f; } continue; }
    if (z.t === 'tilt') { if (b.z < .3) { const f = b.still > .25 ? 0 : 4.6 * tiltAt(z.o, t) * (z.o.f || 1) * (b.roll < 5 ? 1 : Math.max(0, 1 - (b.roll - 5) / 2)); /* вечно туда-сюда не катает */ ax += z.o.ux * f; ay += z.o.uy * f; } continue; }
    if (!ground) { if (z.t === 'sand') grip = GRIP_SAND; else if (z.t === 'ice') grip = GRIP_ICE; continue; }
    if (z.t === 'sand') { a = 8; k = 1.6; grip = GRIP_SAND; ice = false; }
    else if (z.t === 'ice') { a = .2; k = .09; grip = GRIP_ICE; ice = true; }
    else if (z.t === 'boost') { if (b.vx * z.ux + b.vy * z.uy < 11) { ax += z.ux * 34; ay += z.uy * 34; } }
    else if (z.t === 'belt') { const sp = z.f || 2.2; let px = (z.ux * sp - b.vx) * 5, py = (z.uy * sp - b.vy) * 5; const pl = Math.hypot(px, py); if (pl > 5) { px *= 5 / pl; py *= 5 / pl; } ax += px; ay += py; a = 0; k = 0; }
    else if (z.t === 'hill') { const d = Math.sqrt(dd); if (d > 1e-4) { const f = (b.roll > 8 && speed(b) < .6 ? Math.max(0, 1 - (b.roll - 8) / 2) : 1) /* ползёт дольше 8 с: пусть встанет, иначе не ударить */ * G * 5 / 7 * z.h * Math.PI / (2 * z.r) * Math.sin(Math.PI * d / z.r); ax += (b.x - z.x) / d * f; ay += (b.y - z.y) / d * f; } }
    else if (z.t === 'disc' && b.still < .25) { let px = (-z.sp * (b.y - z.y) - b.vx) * 4, py = (z.sp * (b.x - z.x) - b.vy) * 4; const pl = Math.hypot(px, py); if (pl > 5) { px *= 5 / pl; py *= 5 / pl; } ax += px; ay += py; a = 0; k = 0; }
    else if (z.t === 'jet') { if (b.cd <= 0 && jetOn(z.o, t)) { const s = speed(b); if (s < 1.6) { const a = rad(z.o.d ?? 90); b.vx = Math.cos(a) * 1.6; b.vy = Math.sin(a) * 1.6; } else if (s > 5) { b.vx *= 5 / s; b.vy *= 5 / s; } b.rx = b.vx; b.ry = b.vy; b.rim = 0; b.vz = 5; b.z = .01; b.cd = .4; ev('jet', 1); } }
    else if (z.t === 'pad') { if (b.cd <= 0) { const s = Math.max(PAD_V, Math.min(speed(b), 7)); b.vx = b.rx = z.ux * s; b.vy = b.ry = z.uy * s; b.rim = 0; b.vz = PAD_VZ; b.z = .01; b.cd = .4; ev('pad', 1); } }
    else if (z.t === 'water' && Math.sqrt(dd) < c[4] - .1) { ev('splash', 1); respawn(b); return; }
  }
  const alt = b.alt && C.m.h2, h = alt ? C.m.h2 : C.m.h, dx = h[0] - b.x, dy = h[1] - b.y, dh = Math.hypot(dx, dy);
  const sp0 = speed(b);
  if (b.rim && (b.z > .1 || b.r >= .4 || dh > HR + .2)) b.rim = 0;
  if (b.rim) { // кольцо: мяч бежит по кромке лунки. Успел потерять скорость, падает, иначе выходит с другой стороны
    const sg = b.rim > 0 ? 1 : -1, v = sp0 - 2.4 * dt, tx = dy / dh * sg, ty = -dx / dh * sg, c = (dh - RIM) * 7; if (v < 2.4 || b.magnet) return sink(b, h, ev);
    b.vx = tx * v + dx / dh * c; b.vy = ty * v + dy / dh * c; b.rx = b.vx; b.ry = b.vy; b.rim -= sg * v * dt / RIM; if (b.rim * sg <= 0) { b.rim = 0; b.cd = .25; }
  } else if (b.vz <= 0 && b.z < .1 && b.r < .4 && dh < .62) {
    if (dh < RIM) {
      // p: насколько мимо центра идёт мяч (0 в центр, 1 по самому краю). По центру лунка ловит и сильный удар, по краю только спокойный.
      const cr = b.vx * dy - b.vy * dx, p = sp0 > .01 ? Math.min(1, Math.abs(cr) / sp0 / RIM) : 0, lim = CATCH * (1 - .5 * p * p);
      if (sp0 < (b.magnet ? 10 : lim)) return sink(b, h, ev);
      if (ground && b.cd <= 0) {
        if (p > .5) { // задел край: чем медленнее, тем дальше его заворачивает вокруг лунки. Начинаем в ближайшей точке, тогда поворот плавный
          if (b.vx * dx + b.vy * dy <= 0) { b.rim = (cr > 0 ? 1 : -1) * Math.max(.25, 2.8 - 2.6 * (sp0 / lim - 1)) * p; ev('lip', 1); }
        } else { // проскочил по центру: подпрыгивает на дальней кромке
          const tw = p * .55 * (cr > 0 ? 1 : -1), c = Math.cos(tw), s = Math.sin(tw), vx = b.vx; b.vx = (vx * c - b.vy * s) * .8; b.vy = (vx * s + b.vy * c) * .8; b.rx *= .8; b.ry *= .8; b.vz = 2.1 - .9 * p; b.z = .01; b.cd = .3; ev('lip', 1);
        }
      }
    }
    if (dh > .01 && sp0 < 3.2) { ax += dx / dh * 6; ay += dy / dh * 6; }
  }
  if (b.magnet && dh < 4 && dh > .01 && sp0 > .3) { const f = 9 * (1 - dh / 5); ax += dx / dh * f; ay += dy / dh * f; }
  b.vx += ax * dt; b.vy += ay * dt; if (!ice) { b.rx += ax * dt; b.ry += ay * dt; }
  if (b.z <= 0 && b.vz <= 0) {
    if (b.cube) { b.rx = b.vx; b.ry = b.vy; b.w = 0; } else grab(b, grip * dt);
    let s = speed(b); if (s < 1.2 && a < 4) a *= .5 + .42 * s; // под конец мяч докатывается, а не встаёт как вкопанный
    const dec = (a + k * s) * dt;
    if ((s <= dec || (s < .06 && Math.hypot(ax, ay) <= a)) && (ice || Math.abs(b.rx) + Math.abs(b.ry) < .15)) { b.vx = b.vy = b.rx = b.ry = 0; } else if (s > 0) {
      const q = Math.max(0, 1 - dec / s); b.vx *= q; b.vy *= q; if (ice) { const u = 2.5 * dt; b.rx += (b.vx * SKATE - b.rx) * u; b.ry += (b.vy * SKATE - b.ry) * u; } else { b.rx *= q; b.ry *= q; }
    }
    b.w *= 1 - 1.6 * dt; b.z = 0; b.vz = 0;
  } else { b.vz -= G * dt; b.z += b.vz * dt; if (b.z <= 0) { // приземление: скачки быстро гаснут, трение о поле подкручивает мяч
    const f = -b.vz; b.z = 0; if (f > 1.6) ev('land', f); if (f > .7 && !b.cube) { const e = grip === GRIP_SAND ? .08 : f > 3 ? .36 : .42; grab(b, .3 * (1 + e) * f); b.vz = e * f; b.z = .001; } else b.vz = 0; } }
  let s = speed(b); if (s > 15) { b.vx *= 15 / s; b.vy *= 15 / s; }
  b.x += b.vx * dt; b.y += b.vy * dt;
  let on = false; if (b.z < WALL_H) on = walls(b, C, ev, rnd); else if (!C.isl) air(b, C, ev, rnd);
  if (b.z < .7) {
    let moved = false;
    for (let i = 0; i < C.bumps.length; i++) { const o = C.bumps[i], r = (o.r || .42) + b.r, dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy); if (d < r && d > 1e-6) { const out = Math.min(r - d, Math.max(.07, speed(b) * dt + .01)); b.x += dx / d * out; b.y += dy / d * out; if (o.t === 'grav') { const f = hit(b, dx / d, dy / d, 0, 0, .55); if (f > .5) ev('wall', f); continue; } b.bn = b.bt > 0 ? b.bn + 1 : 0; b.bt = .3; /* застрял между бампером и бортом: с каждым касанием отдача слабее */ const e = Math.max(0, Math.min(1, 1.75 - b.bn * .15)); hit(b, dx / d, dy / d, 0, 0, .5 + .4 * e, e * (b.roll < 7 ? 5 : b.roll < 12 ? Math.max(1, 12 - b.roll) : 0)); /* после 7 с бампер устаёт: вечных рикошетов не бывает */ if (b.mcd <= 0) { b.mcd = .06; ev('bump', 5, o); } moved = true; } }
    for (let i = 0; i < C.springs.length; i++) { const o = C.springs[i], s = o.s, r = .17 + b.r, dd = sd2(s[0], s[1], s[2], s[3], b.x, b.y); if (dd >= r * r || dd < 1e-12) continue; const u = SV[0], d = Math.sqrt(dd), nx = (b.x - s[0] - (s[2] - s[0]) * u) / d, ny = (b.y - s[1] - (s[3] - s[1]) * u) / d, out = Math.min(r - d, Math.max(.07, speed(b) * dt + .01)); b.x += nx * out; b.y += ny * out; hit(b, nx, ny, 0, 0, 1, b.roll < 7 ? 6.5 : Math.max(1, 12 - b.roll)); if (b.mcd <= 0) { b.mcd = .06; ev('bump', 5, o); } moved = true; }
    if (C.movers.length && movers(b, C, t, ev)) { if (b.z < WALL_H) { on = walls(b, C, ev, rnd) || on; squeeze(b, C, t); } } else if (moved && b.z < WALL_H) on = walls(b, C, ev, rnd) || on;
  }
  s = speed(b); if (s > 15) { b.vx *= 15 / s; b.vy *= 15 / s; }
  if (C.doors.length && b.z < .7) doors(b, C, ev);
  if (C.lasers.length && !b.ghost && b.z < .5 && speed(b) > .2) for (let i = 0; i < C.lasers.length; i++) { const o = C.lasers[i], x = b.x - o.x, y = b.y - o.y; if (Math.abs(x * o.ux + y * o.uy) < .06 + b.r * .7 && Math.abs(y * o.ux - x * o.uy) < o.l && laserOn(o, t)) { ev('zap', 1); respawn(b); return; } }
  if (C.portals.length && b.z < .3) portals(b, C, ev);
  if (C.cannons.length && b.z < .2 && b.cd <= 0 && !b.sunk) for (let i = 0; i < C.cannons.length; i++) { const o = C.cannons[i]; if ((b.x - o.x) ** 2 + (b.y - o.y) ** 2 < .16 + (b.r - BR)) { b.pv = speed(b); b.can = o.t === 'pipe' ? .45 : LOAD; b.ci = i; b.z = b.vz = b.vx = b.vy = b.rx = b.ry = b.w = b.rim = 0; b.still = 0; ev('load', 1, o); return; } }
  if (!isFinite(b.x + b.y + b.vx + b.vy)) { respawn(b); return; }
  b.tick = (b.tick || 0) + 1;
  if (on) b.lost = false; else if (b.z < WALL_H && (b.lost || b.tick % 4 === 0)) { b.lost = !inside(C, b.x, b.y); if (b.lost && (C.isl || !pullIn(b, C))) { ev('ob', 1); b.lost = false; respawn(b); return; } }
  s = speed(b); b.still = b.z <= 0 && s < .12 ? b.still + dt : 0; b.roll += dt;
  if (b.still > .12) { b.lx = b.x; b.ly = b.y; b.hops = 0; } // сюда вернётся, если пнут или столкнут в воду
}
// Мяч в пушке: ждёт, пока догорит фитиль, и вылетает туда, куда дуло смотрит в этот миг
function loaded(b, o, t, ev) {
  if (o.t === 'pipe') { // труба: мяч едет внутри и выскакивает там, где в этот миг горит лампа
    b.x += (o.x - b.x) * .06; b.y += (o.y - b.y) * .06; b.vx = b.vy = b.vz = 0; b.still = 0; b.tick = (b.tick || 0) + 1; b.can -= DT; if (b.can > 0) return; const q = o.outs[pipeOut(o, t)], a = rad(q[2]), v = Math.max(3.6, Math.min(8, b.pv || 0));
    b.can = 0; b.x = q[0]; b.y = q[1]; b.vx = b.rx = Math.cos(a) * v; b.vy = b.ry = Math.sin(a) * v; b.z = 0; b.cd = .3; b.roll = 0; ev('portal', 1, o); return;
  }
  b.x += (o.x - b.x) * .06; b.y += (o.y - b.y) * .06; b.vx = b.vy = b.vz = 0; b.still = 0; b.tick = (b.tick || 0) + 1; b.can -= DT; b.z = CAN_Z * (1 - Math.max(0, b.can) / LOAD); if (b.can > 0) return;
  const a = cannonAng(o, t), v = o.v || 6.2; b.can = 0; b.x = o.x; b.y = o.y; b.vx = b.rx = Math.cos(a) * v; b.vy = b.ry = Math.sin(a) * v; b.vz = o.vz || 4.4; b.z = CAN_Z; b.cd = .5; b.roll = 0; ev('cannon', 1, o);
}
// Односторонняя дверь: по ходу открывается сама, навстречу как борт
function doors(b, C, ev) {
  for (let i = 0; i < C.doors.length; i++) { const o = C.doors[i], x = b.x - o.x, y = b.y - o.y, s = x * o.ux + y * o.uy; if (s <= 0 || s >= b.r || Math.abs(y * o.ux - x * o.uy) > o.l + b.r * .6 || b.vx * o.ux + b.vy * o.uy >= 0) continue; const q = Math.min(b.r - s, .07); b.x += o.ux * q; b.y += o.uy * q; const f = hit(b, o.ux, o.uy, 0, 0, .7); if (f > .5) ev('wall', f); }
}
// Больше 4 переносов за один удар не бывает.
// Портал: после переноса он выключен, пока мяч не отъедет от обоих концов. Иначе остановившийся мяч скачет туда-сюда.
function portals(b, C, ev) {
  let near = false;
  for (let i = 0; i < C.portals.length; i++) for (let k = 0; k < 2; k++) {
    const o = C.portals[i], p = k ? o.b : o.a, q = k ? o.a : o.b, d = Math.hypot(b.x - p[0], b.y - p[1]); if (d < .55) near = true;
    if (d >= .42 || b.lock || b.cd > 0 || b.hops > 3) continue;
    b.x = q[0]; b.y = q[1]; b.lock = true; b.hops = (b.hops || 0) + 1; b.cd = .1; const s = speed(b);
    if (s < 2.5) { if (s > .01) { b.vx *= 2.5 / s; b.vy *= 2.5 / s; } else { b.vx = 0; b.vy = 2.5; } b.rx = b.vx; b.ry = b.vy; } ev('portal', 1); return;
  }
  if (!near) b.lock = false;
}
export function respawn(b) { b.x = b.lx; b.y = b.ly; b.z = 0; b.vx = b.vy = b.vz = b.rx = b.ry = b.w = b.rim = 0; b.still = 0; b.cd = .2; b.can = 0; }

// Свободно ли место для круга радиуса r: внутри пола и не ближе r к борту
export function clear(C, x, y, r) { const l = C.grid.get(Math.floor(x) * 4096 + Math.floor(y)); if (l) for (let i = 0; i < l.length; i++) { const q = l[i]; if (sd2(q[0], q[1], q[2], q[3], x, y) < r * r) return false; } return inside(C, x, y); }
// Карта расстояний до лунки по полу (для ботов и проверки проходимости)
export function distField(C, alt = false) { const g = distFieldGen(C, alt); let r; do r = g.next(); while (!r.done); return r.value; }
// По частям, чтобы на длинной карте не терять кадр
export function* distFieldGen(C, alt = false) {
  const g = .25, [x0, y0, x1, y1] = C.box, W = Math.ceil((x1 - x0) / g) + 1, H = Math.ceil((y1 - y0) / g) + 1, D = new Float32Array(W * H).fill(1e9), ok = new Uint8Array(W * H);
  const danger = C.Z.filter(z => z.t === 'water'), pads = C.Z.filter(z => z.t === 'pad');
  const near = (x, y) => { const l = C.grid.get(Math.floor(x) * 4096 + Math.floor(y)); if (l) for (let i = 0; i < l.length; i++) { const q = l[i]; if (sd2(q[0], q[1], q[2], q[3], x, y) < .0576) return true; } return false; };
  for (let j = 0; j < H; j++) { if (j % 6 === 5) yield; for (let i = 0; i < W; i++) { const x = x0 + i * g, y = y0 + j * g; ok[j * W + i] = inside(C, x, y) && !near(x, y) && !danger.some(z => segDist(z.c[0], z.c[1], z.c[2], z.c[3], x, y)[0] < z.c[4] + .05) ? 1 : 0; } }
  const id = (x, y) => Math.max(0, Math.min(H - 1, Math.round((y - y0) / g))) * W + Math.max(0, Math.min(W - 1, Math.round((x - x0) / g)));
  const h = alt && C.m.h2 ? C.m.h2 : C.m.h, links = new Map(), link = (to, from, c) => { const k = id(...to); (links.get(k) || links.set(k, []).get(k)).push([id(...from), c]); };
  for (const p of C.portals) { link(p.b, p.a, .5); link(p.a, p.b, .5); }
  for (const z of pads) { const px = (z.c[0] + z.c[2]) / 2, py = (z.c[1] + z.c[3]) / 2; for (const f of [4.2, 5, 5.8]) link([px + z.ux * f, py + z.uy * f], [px, py], 1.5); }
  for (const o of C.cannons) if (o.t === 'pipe') for (const q of o.outs) link([q[0] + Math.cos(rad(q[2])) * 1.2, q[1] + Math.sin(rad(q[2])) * 1.2], [o.x, o.y], 2); else for (const k of [-1, -.5, 0, .5, 1]) { const a = rad(o.d) + rad(o.a || 0) * k, f = cannonFly(o); for (const e of [0, .8]) link([o.x + Math.cos(a) * (f + e), o.y + Math.sin(a) * (f + e)], [o.x, o.y], 2); }
  const shut = (k, e) => { if (!C.doors.length) return false; const kx = x0 + k % W * g, ky = y0 + (k / W | 0) * g, ex = x0 + e % W * g, ey = y0 + (e / W | 0) * g; return C.doors.some(o => { const a = (kx - o.x) * o.ux + (ky - o.y) * o.uy, b = (ex - o.x) * o.ux + (ey - o.y) * o.uy; return b > 0 !== a > 0 && a < b && Math.abs((kx - o.x) * o.uy - (ky - o.y) * o.ux) < o.l + .4; }); };
  const bk = []; const push = (k, d) => { if (d < D[k]) { D[k] = d; const q = Math.floor(d / g); (bk[q] ||= []).push(k); } };
  push(id(h[0], h[1]), 0); ok[id(h[0], h[1])] = 1;
  for (let q = 0; q < bk.length; q++) { if (q % 12 === 11) yield; for (let n = 0; bk[q] && n < bk[q].length; n++) {
    const k = bk[q][n], d = D[k]; if (Math.floor(d / g) < q) continue; const i = k % W, j = (k - i) / W;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && i + a >= 0 && i + a < W && j + b >= 0 && j + b < H) { const e = k + a + b * W; if (ok[e] && !shut(k, e)) push(e, d + g * (a && b ? 1.414 : 1)); }
    for (const [e, c] of links.get(k) || []) push(e, d + c);
  } }
  return { at(x, y) { let v = D[id(x, y)]; if (v > 1e8) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) v = Math.min(v, D[id(x + a * g, y + b * g)] + Math.hypot(a, b) * g); return v; } };
}
// Подбор удара: перебор вариантов симуляцией. Генератор, чтобы не тормозить кадр.
export function* planShot(b0, C, F, t, tries = 70, rnd = Math.random) {
  let best = null;
  for (let i = 0; i < tries; i++) {
    let ang, pow; if (i < tries * .65 || !best) { ang = rnd() * TAU; pow = .08 + rnd() * .92; } else { ang = best.ang + (rnd() - .5) * .22; pow = Math.max(.03, Math.min(1, best.pow + (rnd() - .5) * .16)); }
    const b = { ...b0 }; shoot(b, ang, pow); let pen = 0, n = 0; const ev = e => { if (e === 'splash' || e === 'ob' || e === 'zap') pen = 1; };
    for (; n < 120 * 7 && !pen && !b.sunk; n++) { step(b, C, t + n * DT, ev, rnd); if (b.still > .1) break; if (n % 60 === 59) yield best; } // порциями, чтобы не съедать кадр
    const c = b.sunk ? -2 + n * 1e-4 : pen ? 1e6 : F.at(b.x, b.y);
    if (!best || c < best.c) best = { ang, pow, c, sunk: b.sunk };
    yield best;
  }
  return best;
}
