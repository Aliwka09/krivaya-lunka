// Жёсткая проверка карт. node test/maps.mjs [номер|мир] [--seed=N] [--runs=N] [--fast]
// Геометрия, проходимость для обеих лунок, окна у препятствий, залипания, вылеты, честность par, хитрые удары с первого раза.
import { MAPS, WORLDS } from '../shared/maps.js'; import * as P from '../shared/physics.js';
const arg = k => process.argv.find(a => a.startsWith('--' + k))?.split('=')[1], only = process.argv.slice(2).find(a => !a.startsWith('--')), fast = process.argv.includes('--fast');
let seed = +(arg('seed') || 1) * 7919 % 2147483647 || 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
const RUNS = +(arg('runs') || (fast ? 8 : 24)), DEG = Math.PI / 180;
// Человеческий разброс: прицел ±3°, сила ±6%, момент удара ±0,15 с
const hum = (b, ang, pow) => P.shoot(b, ang + R(-3, 3) * DEG, pow * R(.94, 1.06)), human = () => R(-.15, .15);
const roll = (b, C, t, ev, max = 25) => { let k = 0; const n = max * 120; do { if (k === 1200) { b.r = P.BR; b.cube = false; } P.step(b, C, t, ev, rnd); t += P.DT; k++; } while (!b.sunk && !P.isStill(b) && k < n); return [t, k >= n]; };
const sd = (c, x, y) => P.segDist(c[0], c[1], c[2], c[3], x, y)[0];
const wallD = (C, x, y) => { let d = 9; for (const s of C.segs) d = Math.min(d, P.segDist(s[0], s[1], s[2], s[3], x, y)[0]); return d; };

function geometry(m, C, err) {
  const on = (p, r, n) => { if (!P.inPoly(C.floor, ...p)) return err.push(n + ' вне пола'); const d = wallD(C, ...p); if (d < r) err.push(n + ' у стены ' + d.toFixed(2)); for (const z of C.Z) if (z.t === 'water' && sd(z.c, ...p) < z.c[4] + r - .05) err.push(n + ' в воде'); };
  const far = (p, r, n) => { // не на трамплине, портале, бампере и не под подвижным препятствием
    for (const z of C.Z) if (z.t === 'pad' && sd(z.c, ...p) < z.c[4] + r) err.push(n + ' на трамплине');
    for (const o of C.O) { if (o.t === 'portal') for (const q of [o.a, o.b]) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < .42 + r) err.push(n + ' на портале'); if (['bump', 'grav'].includes(o.t) && Math.hypot(o.x - p[0], o.y - p[1]) < (o.r || .42) + r) err.push(n + ' в бампере'); if (o.t === 'tilt' && sd(o.c, ...p) < o.w + r) err.push(n + ' на качелях'); if (o.t === 'jet' && Math.hypot(o.x - p[0], o.y - p[1]) < (o.r || .5) + r) err.push(n + ' на гейзере'); if (o.t === 'spring' && sd(o.s, ...p) < .17 + r) err.push(n + ' в пружине'); if (o.t === 'laser' && Math.abs((p[0] - o.x) * Math.cos(o.d * DEG) + (p[1] - o.y) * Math.sin(o.d * DEG)) < .4) err.push(n + ' под лазером'); if (o.t === 'pipe') for (const q of o.outs) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < .7) err.push(n + ' у трубы'); if ((o.t === 'cannon' || o.t === 'pipe') && Math.hypot(o.x - p[0], o.y - p[1]) < .9) err.push(n + ' у пушки'); if (o.t === 'disc' && Math.hypot(o.x - p[0], o.y - p[1]) < o.r + r) err.push(n + ' на круге'); if (o.t === 'hill') { const d = Math.hypot(o.x - p[0], o.y - p[1]); if (d < o.r + r && !(d < .1 && n.startsWith('лунка'))) err.push(n + ' на склоне'); } }
    for (const o of C.movers) for (let t = 0; t < 12; t += .1) for (const c of P.moverAt(o, t, [])) if (sd(c, ...p) < c[4] + r - .02) { err.push(n + ' под препятствием ' + o.t); t = 99; break; }
  };
  for (let k = 0; k < 4; k++) { const s = P.startPos(m, k); on(s, .3, 'старт' + k); far(s, .3, 'старт' + k); }
  for (const [h, n] of [[m.h, 'лунка'], [m.h2, 'лунка2']]) { on(h, .4, n); far(h, .3, n); for (const z of C.Z) if (['boost', 'belt'].includes(z.t) && sd(z.c, ...h) < z.c[4] + .3) err.push(n + ' на ленте'); if (Math.hypot(h[0] - m.s[0], h[1] - m.s[1]) < 3) err.push(n + ' рядом со стартом'); }
  if (Math.hypot(m.h[0] - m.h2[0], m.h[1] - m.h2[1]) < 1.2) err.push('лунки рядом');
  if (m.q.length < 2 || m.q.length > 4) err.push('кубиков ' + m.q.length);
  m.q.forEach((q, i) => { on(q, .32, 'куб' + i); for (const [h, n] of [[m.h, 'лункой'], [m.h2, 'лункой2'], [m.s, 'стартом']]) if (Math.hypot(q[0] - h[0], q[1] - h[1]) < .65) err.push('куб' + i + ' рядом с ' + n); for (const o of C.O) { if (o.t === 'bump' && Math.hypot(o.x - q[0], o.y - q[1]) < (o.r || .42) + .28) err.push('куб' + i + ' в бампере'); if (o.t === 'spin' && Math.hypot(o.x - q[0], o.y - q[1]) < .45) err.push('куб' + i + ' в вертушке'); } m.q.forEach((p, j) => { if (j < i && Math.hypot(q[0] - p[0], q[1] - p[1]) < .9) err.push('кубы рядом'); }); });
  for (const z of C.Z) { if (!['sand', 'ice', 'boost', 'belt', 'pad', 'water', 'wind', 'disc', 'hill', 'grav', 'tilt', 'jet'].includes(z.t)) err.push('зона ' + z.t); if (z.t === 'pad') for (const v of [1, 3, 5, 6, 7, 9, 12]) for (const side of [-.2, 0, .2]) { // разбег вдоль трамплина на любой скорости: без вылета, в воду только на картах с risk и только на слабом ходу
    const q = z.c[4] + .02, b = P.newBall(m); b.x = b.lx = z.c[0] - z.ux * q - z.uy * side; b.y = b.ly = z.c[1] - z.uy * q + z.ux * side; b.vx = b.rx = z.ux * v; b.vy = b.ry = z.uy * v; let e = '', fly = 0; for (let k = 0; k < 240 && !e; k++) { P.step(b, C, 1 + k * P.DT, n => { if (n === 'ob' || n === 'splash') e = n; if (n === 'pad') fly = 1; if (n === 'land' && fly) e = 'land'; }, rnd); } if (fly && (e === 'ob' || (e === 'splash' && !(m.risk && v < 6)))) err.push('трамплин ' + z.c[0] + ',' + z.c[1] + ' скорость ' + v + ': ' + e); }
  }
  for (const o of C.O) { if (!['mill', 'spin', 'slide', 'hammer', 'bump', 'fan', 'portal', 'gate', 'orb', 'post', 'disc', 'hill', 'grav', 'door', 'cannon', 'tilt', 'laser', 'walk', 'jet', 'pipe', 'spring'].includes(o.t)) err.push('препятствие ' + o.t); if (o.t === 'portal') { on(o.a, .4, 'портал a'); on(o.b, .4, 'портал b'); } else if (o.t !== 'fan' && !P.inPoly(C.floor, o.x, o.y)) err.push(o.t + ' вне пола'); if (o.t === 'fan' && P.inPoly(C.full, o.x, o.y)) err.push('вентилятор на дорожке'); if (o.t === 'mill' && C.w > 1.6) err.push('мельница уже дорожки'); }
  for (const o of C.movers) for (const u of C.bumps) for (let t = 0; t < 12; t += .1) if (P.moverAt(o, t, []).some(c => sd(c, u.x, u.y) < c[4] + (u.r || .42) - .02)) { err.push(o.t + ' задевает бампер'); break; }
  for (const poly of C.floor) { let a = 0; const r = poly[0]; for (let i = 1; i < r.length; i++) a += (r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]) / 2; if (Math.abs(a) < 1) err.push('обрезок пола у ' + r[0].map(v => v.toFixed(1))); }
  const [x0, y0, x1, y1] = C.box; if (x1 - x0 > 9) err.push('ширина ' + (x1 - x0).toFixed(1)); if (y1 - y0 > 30) err.push('длина ' + (y1 - y0).toFixed(1));
}
// Доля времени, когда мяч может пройти мимо препятствия (снимок сетки: щель под мяч .6)
function gates(m, C, err) {
  const g = .1, [x0, y0, x1, y1] = C.box, W = Math.ceil((x1 - x0) / g) + 1, H = Math.ceil((y1 - y0) / g) + 1, base = new Uint8Array(W * H);
  const wat = C.Z.filter(z => z.t === 'water'); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * g, y = y0 + j * g; if (!P.inPoly(C.floor, x, y) || wat.some(z => sd(z.c, x, y) < z.c[4] - .1)) continue; const l = C.grid.get(Math.floor(x) * 4096 + Math.floor(y)); if (l && l.some(s => sd(s, x, y) < .29)) continue; base[j * W + i] = 1; }
  let worst = 1; for (const o of C.movers) {
    const r = o.t === 'mill' ? 1.9 : o.t === 'hammer' ? 1.5 : o.t === 'spin' ? o.l + .8 : o.t === 'gate' ? o.l + .7 : o.t === 'orb' ? o.R + .9 : o.t === 'walk' ? o.R + .6 : o.t === 'post' ? o.n * o.g / 2 + .6 : Math.hypot(o.dx, o.dy) + o.l + .9, cell = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * g, y = y0 + j * g; if (base[j * W + i] && Math.hypot(x - o.x, y - o.y) < r + .5) cell.push([i, j, x, y]); }
    const comps = blk => { const L = new Map(), n = []; for (const [i, j, x, y] of cell) if (!blk.some(c => sd(c, x, y) < c[4] + .3)) L.set(j * W + i, 0); let k = 0; for (const s of L.keys()) { if (L.get(s)) continue; k++; const st = [s]; L.set(s, k); while (st.length) { const a = st.pop(); for (const d of [1, -1, W, -W, W + 1, W - 1, -W - 1, 1 - W]) if (L.get(a + d) === 0) { L.set(a + d, k); st.push(a + d); } } } return L; };
    // точки на границе участка, которые без препятствия связаны, должны быть связаны и хотя бы иногда при нём
    const free = comps([]), rim = cell.filter(c => { const d = Math.hypot(c[2] - o.x, c[3] - o.y); return d > r + .3 && free.has(c[1] * W + c[0]); }); if (rim.length < 2) continue;
    let open = 0, N = 60, T = o.t === 'spin' ? Math.PI / Math.abs(o.sp) / (o.n || 1) : o.t === 'mill' ? Math.PI / 2 / Math.abs(o.sp) : o.t === 'orb' ? Math.PI * 2 / Math.abs(o.sp) / (o.n || 3) : o.T || 2.6;
    const main = free.get(rim[0][1] * W + rim[0][0]), ends = rim.filter(c => free.get(c[1] * W + c[0]) === main).map(c => c[1] * W + c[0]);
    for (let k = 0; k < N; k++) { const L = comps(P.moverAt(o, T * k / N, []).map(c => [...c])), s = new Set(ends.map(e => L.get(e)).filter(Boolean)); if (s.size === 1) open++; }
    worst = Math.min(worst, open / N); if (open / N < .15) err.push(`${o.t}@${o.x},${o.y} открыт ${Math.round(open / N * 100)}%`);
  }
  return worst;
}
// Мяч бросают куда попало из случайных мест: он обязан остановиться и не вылететь
function chaos(m, C, err, n) {
  const [x0, y0, x1, y1] = C.box; let ob = 0, ice = 0, long = 0;
  for (let i = 0; i < n; i++) { const b = P.newBall(m, i % 4); if (i % 3) for (let k = 0; k < 200; k++) { const x = R(x0, x1), y = R(y0, y1); if (P.inPoly(C.floor, x, y) && wallD(C, x, y) > .31 && !C.Z.some(z => z.t === 'water' && sd(z.c, x, y) < z.c[4]) && !C.bumps.some(o => Math.hypot(o.x - x, o.y - y) < (o.r || .42) + .3)) { b.x = x; b.y = y; break; } }
    if (i % 7 === 6) b.r = .5; if (i % 7 === 5) b.cube = true; b.alt = i % 5 === 4; let wet = 0; P.shoot(b, R(0, 7), i % 2 ? 1 : R(.1, 1)); const t0 = R(0, 30), [t, stuck] = roll(b, C, t0, e => { if (e === 'ob') ob++; if (e === 'splash') wet++; }); if (wet > 3 && i % 7 !== 6) err.push('купается по кругу @' + b.lx.toFixed(1) + ',' + b.ly.toFixed(1)); long = Math.max(long, t - t0); if (stuck) { ice++; err.push('не остановился @' + b.x.toFixed(1) + ',' + b.y.toFixed(1)); } }
  if (ob > n * .05) err.push('вылетов ' + ob + ' из ' + n); return long;
}
// Лучший заученный удар с первого раза: шанс попасть с человеческим разбросом
function ace(m, C, n) {
  const c = []; for (let i = 0; i < n; i++) { const s = i % 4, a = R(-.3, 3.44), p = R(.2, 1), t = R(0, 25), b = P.newBall(m, s); P.shoot(b, a, p); let pen = 0; roll(b, C, t, e => { if (e === 'splash') pen = 1; }, 12); if (b.sunk && !pen) c.push([s, a, p, t]); }
  const test = (q, k) => { let h = 0; for (let i = 0; i < k; i++) { const b = P.newBall(m, q[0]); hum(b, q[1], q[2]); let pen = 0; roll(b, C, q[3] + human(), e => { if (e === 'splash') pen = 1; }, 12); if (b.sunk && !pen) h++; } return h / k; };
  let top = c.slice(0, 60).map(q => [test(q, 12), q]).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, q]) => [test(q, 40), q]).sort((a, b) => b[0] - a[0])[0];
  // шлифуем лучший удар, как это сделает наигравшийся человек
  if (top) { for (let i = 0; i < 24; i++) { const q = [i % 6 === 5 ? (top[1][0] + 1) % 4 : top[1][0], top[1][1] + R(-3, 3) * DEG, Math.max(.05, Math.min(1, top[1][2] * R(.92, 1.08))), top[1][3] + R(-.3, .3)], v = test(q, 30); if (v > top[0]) top = [v, q]; } top = [test(top[1], 120), top[1]]; }
  return { lines: c.length / n, best: top ? top[0] : 0, how: top?.[1] };
}
// Из любой точки пола до обеих лунок должен быть путь, иначе игрок попадёт в ловушку
function traps(m, C, F, n, err) { const [x0, y0, x1, y1] = C.box; let k = 0, at; for (let x = x0; x < x1; x += .3) for (let y = y0; y < y1; y += .3) if (P.inPoly(C.floor, x, y) && wallD(C, x, y) > .32 && !C.Z.some(z => z.t === 'water' && sd(z.c, x, y) < z.c[4] + .05) && F.at(x, y) > 1e6) { k++; at = [x.toFixed(1), y.toFixed(1)]; } if (k) err.push(`ловушка для ${n}: ${k} точек, например ${at}`); }
function round(m, C, F, alt, slot, err, evs) {
  const b = P.newBall(m, slot); b.alt = alt; let t = R(0, 20), n = 0; const ev = e => { evs[e] = (evs[e] || 0) + 1; if (e === 'splash') n++; };
  while (!b.sunk && n < 20) { const it = P.planShot(b, C, F, t, 60, rnd); let v; do v = it.next(); while (!v.done); const s = v.value; t += human() + .15; hum(b, s.ang, s.pow); n++; let bad;[t, bad] = roll(b, C, t, ev); if (bad) err.push('мяч не остановился @' + b.x.toFixed(1) + ',' + b.y.toFixed(1)); t += .8; }
  if (!b.sunk) err.push('не прошёл alt=' + alt); return n;
}

export { geometry, gates, chaos, ace, traps, round };
if (process.argv[1].endsWith('maps.mjs')) {
let bad = 0; const names = new Set(), list = MAPS.filter(m => only == null || String(m.id) === only || m.world === only || (only.endsWith('-') && m.id >= +only.slice(0, -1))), sum = [];
for (const m of list) {
  const err = [], C = P.compile(m), evs = {}; geometry(m, C, err); const op = gates(m, C, err), long = chaos(m, C, err, fast ? 60 : 200), A = ace(m, C, fast ? 400 : 1200), res = [];
  for (const alt of [false]) { const F = P.distField(C, alt); if (F.at(...m.s) > 1e6) { err.push('нет пути alt=' + alt); continue; } traps(m, C, F, alt ? 'лунки2' : 'лунки', err); let s2 = 0, k2 = Math.max(4, RUNS / 4); for (let g = 0; g < (alt ? k2 : RUNS); g++) { const n = round(m, C, F, alt, g % 4, err, evs); if (alt) s2 += n; else res.push(n); } if (alt && s2 / k2 > 8) err.push('лунка2 слишком трудная ' + (s2 / k2).toFixed(1)); }
  const av = res.reduce((a, b) => a + b, 0) / (res.length || 1), one = res.filter(x => x === 1).length / (res.length || 1), want = Math.max(2, Math.min(6, Math.round(av + .75)));
  if (evs.ob > RUNS * .1) err.push('вылетов у бота ' + evs.ob); const se = Math.sqrt(res.reduce((a, b) => a + (b - av) ** 2, 0) / Math.max(1, res.length - 1) / res.length); // допуск: полудара и погрешность замера
  if (Math.abs(m.par - (av + .75)) > .6 + 2 * se && m.par !== want) err.push(`par ${m.par}, а честный ${want}`);
  // c1: доля попаданий с первого у бота с человеческой рукой; хитрый: лучший заученный удар после сотен проб
  const h = m.hard || 0; if (A.best > [.8, .65, .55][h]) err.push('заученный удар ' + Math.round(A.best * 100) + '%'); if (one > [.42, .32, .22][h] + 1.3 / Math.sqrt(RUNS) * .5) err.push('бот с одного ' + Math.round(one * 100) + '%');
  if (names.has(m.n)) err.push('повтор имени'); names.add(m.n); if (err.length) bad++; sum.push({ m, av, best: A.best, one });
  const lead = A.how ? `ход ${Math.round(A.how[1] / DEG)}° сила ${A.how[2].toFixed(2)}` : 'хода нет';
  console.log(String(m.id).padStart(2), m.world.padEnd(6), m.n.padEnd(18), `зл${m.hard || 0} par ${m.par}(${want}) бот ${av.toFixed(2)} c1 ${Math.round(one * 100)}% хитрый ${Math.round(A.best * 100)}% ${lead} линий ${(A.lines * 100).toFixed(1)}% макс ${Math.max(...res)} окно ${Math.round(op * 100)}% катится ${long.toFixed(0)}с вода ${evs.splash || 0}`, err.length ? '!! ' + [...new Set(err)].slice(0, 9).join('; ') : 'ok');
}
if (only == null) {
  if (MAPS.length !== 141) { bad++; console.log('!! карт', MAPS.length); }
  for (const w of WORLDS) { const l = MAPS.filter(m => m.world === w.id), k = [0, 1, 2].map(h => l.filter(m => (m.hard || 0) === h).length); if (k.join() !== ({ noor: '4,5,2', desert: '2,4,2', city: '2,3,3', ocean: '2,6,3', park: '2,6,3', lava: '2,5,5', space: '2,5,5', jungle: '2,5,3', toys: '2,5,3' }[w.id] || '2,7,3')) { bad++; console.log('!!', w.n, 'сложность', k.join()); } const a = [0, 1, 2].map(h => sum.filter(s => s.m.world === w.id && (s.m.hard || 0) === h).reduce((x, s, _, q) => x + s.av / q.length, 0)); console.log(w.n.padEnd(9), 'среднее бота: простые', a[0].toFixed(1), 'средние', a[1].toFixed(1), 'злые', a[2].toFixed(1)); }
}
console.log(bad ? 'ПРОБЛЕМ: ' + bad : 'ВСЕ КАРТЫ ОК'); process.exitCode = bad ? 1 : 0;
}
