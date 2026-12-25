// Путь мяча: запись совпадает с живым мячом, сжатие точное и короткое, проигрывание без скачков.
import { MAPS } from '../shared/maps.js'; import * as P from '../shared/physics.js'; import { predict, encode, Track } from '../shared/track.js'; import assert from 'node:assert';
let seed = +process.argv[2] || 5; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647; let worst = 0, size = 0, cnt = 0, big = 0, jump = 0, ms = 0;
for (const m of MAPS) { const C = P.compile(m); for (let g = 0; g < 14; g++) {
  const b = P.newBall(m, g % 4); b.rs = 1 + Math.floor(R() * 1e6); let st = R() * 30; const ef = {}; if (g % 5 === 1) ef.cube = st + 3; if (g % 5 === 2) ef.giant = st + 2; if (g % 5 === 3) ef.shift = st + 4; if (g % 7 === 4) ef.freeze = st + .4;
  if (g > 3) { const q = m.q[g % m.q.length]; b.x = b.lx = q[0]; b.y = b.ly = q[1]; } P.shoot(b, R() * 6.283, R()); const t0 = performance.now(), p = predict(b, C, st, ef), k = encode(p); ms = Math.max(ms, performance.now() - t0); const js = JSON.stringify(k).length; size += js; big = Math.max(big, js); cnt++;
  const T = new Track(st, k, p.sunk), o = {}; let cut = 0; const ev = e => { if (e === 'splash' || e === 'ob' || e === 'portal') cut = 1; }; let px = b.x, py = b.y, s = st;
  for (let i = 1; i <= p.real; i++) { if (b.sunk) break; s += P.DT; cut = 0; P.drive(b, C, s, ef, ev); if (b.sunk) break; assert(Math.hypot(b.x - p.raw[i * 3], b.y - p.raw[i * 3 + 1]) < 1e-4, 'прогон не совпал: ' + m.n); const c = T.at(st + i * P.DT + 1e-7, o); const e = Math.hypot(o.x - b.x, o.y - b.y); if (!cut) worst = Math.max(worst, e); if (!c && !cut) jump = Math.max(jump, Math.hypot(o.x - px, o.y - py)); px = o.x; py = o.y; }
  assert(Math.hypot(T.x[T.n - 1] - b.x, T.y[T.n - 1] - b.y) < .006); assert.equal(b.sunk, p.sunk);
} }
console.log(`ошибка до ${worst.toFixed(3)}, шаг до ${jump.toFixed(3)}, сообщение в среднем ${Math.round(size / cnt)} байт, до ${big}; расчёт до ${ms.toFixed(1)} мс`); assert(worst < .06 && jump < .25 && big < 4500); console.log('ПУТЬ ОК');
