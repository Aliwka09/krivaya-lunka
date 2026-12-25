// Удлинение карт: каждой карте пристраивается новый первый участок, чтобы путь от старта до лунки был у всех почти одинаков (GOAL).
// Результат лежит в shared/long.js и правится руками или пересобирается: nice node test/stretch.mjs [номер ...]
import fs from 'node:fs'; import { BASE } from '../shared/maps.js'; import * as P from '../shared/physics.js'; import { geometry, gates, chaos, ace, traps, round } from './maps.mjs';
import { join } from '../shared/maps.js'; let LONG = {}; try { LONG = (await import('../shared/long.js')).LONG; } catch { }
const GOAL = 22, r2 = v => Math.round(v * 100) / 100, only = process.argv.slice(2).map(Number), out = { ...LONG };
let sd = 1; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)], rng = (a, b) => a + R() * (b - a);
const NAR = { meadow: ['mill', 'spin', 'bump', 'slide', 'bumps'], lava: ['hammer', 'pond', 'hammer', 'slide'], winter: ['ice', 'spin', 'bump', 'slide'], beach: ['sand', 'pond', 'slide', 'bump'], candy: ['boost', 'spin', 'belt', 'bumps', 'mill'], space: ['slide', 'spin', 'boost', 'pond'], desert: ['sand', 'spin', 'bump', 'slide'], city: ['slide', 'belt', 'boost', 'slide'], noor: ['bump', 'pond', 'spin', 'bumps', 'sand'] };
const WID = { meadow: ['bumps', 'gates', 'spin', 'slide'], lava: ['ponds', 'hammer', 'gates', 'spin'], winter: ['ice', 'bumps', 'slide', 'ponds'], beach: ['sand', 'ponds', 'gates', 'slide'], candy: ['bumps', 'belt', 'spin', 'gates', 'boost'], space: ['slide', 'ponds', 'gates', 'spin'], desert: ['sand', 'gates', 'spin', 'slide'], city: ['slide', 'belt', 'gates', 'belt'], noor: ['ponds', 'bumps', 'gates', 'spin'] };
const BENDS = [[2.2, 2.2], [1.6, 2.4], [2.8, 2]];
const sdist = (a, b, c, d) => { let m = 9; for (let i = 0; i <= 12; i++) { const x = a[0] + (b[0] - a[0]) * i / 12, y = a[1] + (b[1] - a[1]) * i / 12; m = Math.min(m, P.segDist(...c, ...d, x, y)[0]); } return m; };
function make(m, need) {
  const w = m.w || .95, wide = w >= 1.4, fast = (m.fr || 1) < 1, bag = [...(wide ? WID : NAR)[m.w_]], feats = [], X = { p: [], s: null, o: [], z: [], cut: [], q: [] };
  // от старого старта назад: прямая с препятствием, поворот, прямая ... новый старт
  let x = 0, y = 0, left = need; const pts = [[0, 0]], st = []; let first = true;
  while (left > 0) {
    let l = Math.min(left, first ? rng(3.2, 4) : rng(3, 4.2)); if (left - l < 2.6) l = left; const a = [x, y]; y -= l; left -= l; pts.push([x, y]); st.push([a, [x, y], l]); first = false;
    if (left < 4.6 || (wide && R() < .45)) continue; const [dx, dy] = pick(BENDS), sgn = x > .1 ? -1 : x < -.1 ? 1 : R() < .5 ? 1 : -1, k = wide ? .75 : 1; if (R() < .3 && !wide) { x += sgn * 2.7; pts.push([x, y]); left -= 2.7; } else { x += sgn * dx * k; y -= dy; pts.push([x, y]); left -= Math.hypot(dx * k, dy); } if (left < 2.4) left = 2.4;
  }
  X.p = pts.map(q => q.map(r2)).reverse(); X.s = [r2(x), r2(y)];
  st.forEach(([a, b, l], i) => {
    const lastS = i === st.length - 1, free = l - (lastS ? 1.7 : .4), cx = a[0], cy = a[1] - (i ? .3 : .6) - free / 2 + .1; if (free < 1.6) return; let k = pick(bag); if (bag.length > 1) bag.splice(bag.indexOf(k), 1); feats.push(k); const side = R() < .5 ? 1 : -1, Q = (u, v) => X.q.push([r2(cx + u), r2(cy + v)]);
    const O = o => X.o.push(o), Z = z => X.z.push(z), C = (...c) => c.map(r2);
    if (k === 'mill') { if (w > 1.2) k = 'spin'; else O({ t: 'mill', x: r2(cx), y: r2(cy), sp: r2(rng(.9, 1.2)) }); }
    if (k === 'spin') O({ t: 'spin', x: r2(cx), y: r2(cy), l: r2(wide ? w * .52 : w * .56), sp: r2(side * rng(1.2, 1.9)), ...(w > 1.8 ? { n: 2 } : {}) });
    if (k === 'bump') O({ t: 'bump', x: r2(cx + side * .42), y: r2(cy), r: .27 });
    if (k === 'bumps') wide ? [[-.5, .9], [.5, .9], [0, -.5]].forEach(([u, v]) => O({ t: 'bump', x: r2(cx + u * w), y: r2(cy + v), r: .34 })) : [[-.5, .8], [.5, -.8]].forEach(([u, v]) => O({ t: 'bump', x: r2(cx + u * side), y: r2(cy + v), r: .25 }));
    if (k === 'slide') O({ t: 'slide', x: r2(cx), y: r2(cy), dx: r2(wide ? w - .85 : w - .48), dy: 0, l: wide ? .3 : .15, T: r2(rng(2.5, 3.2)) });
    if (k === 'hammer') wide ? (O({ t: 'hammer', x: r2(cx), y: r2(cy), T: 2.6 }), [-1, 1].forEach(q => Z({ t: 'water', c: C(cx + q * (w - .1), cy, cx + q * (w - .1), cy + .01, w > 1.7 ? .5 : .3) }))) : O({ t: 'hammer', x: r2(cx), y: r2(cy), T: r2(rng(2.4, 2.9)) });
    if (k === 'pond') Z({ t: 'water', c: C(cx + side * w, cy - .3, cx + side * w, cy + .3, w * .72) });
    if (k === 'ponds') [[1, .9], [-1, -.7]].forEach(([q, v]) => Z({ t: 'water', c: C(cx + side * q * w * .62, cy + v, cx + side * q * w * .62, cy + v + .01, w * .34) }));
    if (k === 'sand') wide ? [[1, .8], [-1, -.7]].forEach(([q, v]) => Z({ t: 'sand', c: C(cx + side * q * w * .55, cy + v, cx + side * q * w * .7, cy + v, w * .42) })) : Z({ t: 'sand', c: C(cx + side * w * .6, cy - .5, cx + side * w * .6, cy + .5, w * .55) });
    if (k === 'ice') { Z({ t: 'ice', c: C(cx, cy - .8, cx, cy + .8, w * 1.02) }); O({ t: 'bump', x: r2(cx + side * w * .45), y: r2(cy + .3), r: wide ? .34 : .25 }); }
    if (k === 'boost') { Z({ t: 'boost', c: C(cx, cy - .4, cx, cy + .3, .4), d: 90 }); if (wide) [-1, 1].forEach(q => O({ t: 'bump', x: r2(cx + q * w * .62), y: r2(cy + .7), r: .32 })); }
    if (k === 'belt') Z({ t: 'belt', c: wide ? C(cx - w, cy, cx + w, cy, .65) : C(cx, cy - .7, cx, cy + .5, w * .85), d: wide ? (side > 0 ? 0 : 180) : 270, f: wide ? 2.4 : 2 });
    if (k === 'gates') { const g = .26; X.cut.push(C(cx - side * w, cy + 1, cx + side * g, cy + 1, .17), C(cx + side * w, cy - .9, cx - side * g, cy - .9, .17)); }
    if (i < 2 && !X.q.length && !['mill', 'hammer'].includes(k)) Q(k === 'gates' ? 0 : -side * w * .45, k === 'gates' ? 0 : k === 'slide' || k === 'spin' ? -1.25 : 0);
  });
  if (!X.q.length) X.q.push([r2(pts.at(-1)[0]), r2(pts.at(-1)[1] + 1.5)]);
  for (const k of ['o', 'z', 'cut']) if (!X[k].length) delete X[k]; X.f = feats.join('+'); return X;
}
const base = m => { const C = P.compile(m); return P.distField(C, false).at(...m.s); };
for (const m of BASE) {
  if (only.length && !only.includes(m.id)) continue; const d = base(m), need = GOAL - d; if (need < 2.6) { delete out[m.id]; console.log(m.id, m.n, 'уже', d.toFixed(1)); continue; }
  let best = null, why = ''; for (let k = 1; k <= 140 && !best; k++) {
    sd = (m.id * 7919 + (k + +(process.env.SALT || 0)) * 104729) % 2147483647; const X = make(m, need), L = join(m, X), w = m.w || .95, old = m.p.flatMap(q => q.slice(1).map((e, i) => [q[i], e])), nw = X.p.slice(1).map((e, i) => [X.p[i], e]);
    let hit = false; if (w < 1.7) nw.forEach(([a, b], i) => { const lastS = i === nw.length - 1; for (const [c, e] of old) { const q = lastS ? [b[0] + (a[0] - b[0]) * .75, b[1] + (a[1] - b[1]) * .75] : b; const j = m.s; if (Math.hypot(c[0] - j[0], c[1] - j[1]) < .7 && lastS) continue; if (sdist(a, q, c, e) < 2 * w + .4) hit = true; } for (let j = i + (w > 1.3 ? 3 : 2); j < nw.length; j++) if (sdist(a, b, ...nw[j]) < 2 * w + .3) hit = true; }); if (hit) { why = 'пересечение'; continue; }
    const C = P.compile(L), err = []; geometry(L, C, err); if (err.length) { why = err[0]; continue; } const F = P.distField(C, false), len = F.at(...L.s); if (Math.abs(len - GOAL) > 1.6) { why = 'длина ' + len.toFixed(1); continue; }
    if (gates(L, C, err) < .2 || err.length) { why = err[0] || 'окно'; continue; } traps(L, C, F, 'лунки', err); chaos(L, C, err, 160); if (err.length) { why = err[0]; continue; }
    let s = 0, n = 14, mx = 0; for (let g = 0; g < n; g++) { const v = round(L, C, F, false, g % 4, err, {}); s += v; mx = Math.max(mx, v); } if (mx > 13) err.push('бот застрял'); if (err.length) { why = err[0]; continue; } const A = ace(L, C, 300); if (A.best > .4) { why = 'с одного ' + A.best; continue; } X.par = Math.max(2, Math.min(8, Math.round(s / n + .75))); if (X.par > m.par + 2 && k < 90) { why = 'par ' + X.par; continue; } best = X; console.log(m.id, m.n, d.toFixed(1) + ' -> ' + len.toFixed(1), X.f, 'par', m.par, '->', X.par, 'проба', k);
  }
  if (best) out[m.id] = best; else console.log('!!', m.id, m.n, 'не вышло:', why);
}
fs.writeFileSync('shared/long.js', '// Первые участки карт, см. test/stretch.mjs. p, s, o, z, cut, q как в maps.js; par новый; f: из чего собран\nexport const LONG = {\n' + Object.keys(out).sort((a, b) => a - b).map(k => `  ${k}: ` + JSON.stringify(out[k]).replace(/"(\w+)":/g, '$1:').replaceAll('"', "'")).join(',\n') + '\n};\n');
