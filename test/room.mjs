// Проверка правил матча без сети: полный матч, вход посреди игры, уход, подлянки, мусор на входе, честность.
import { Room, PRANKS, PRANK_MS, MAXSTROKES, RUSH, LASTCALL } from '../shared/room.js'; import { MAPS, WORLDS, LIMIT } from '../shared/maps.js'; import assert from 'node:assert';
let seed = +(process.argv[2] || 1) * 7919; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
let now = 1e6; const box = {}, mk = () => new Room({ send: (id, m) => (box[id] ||= []).push(JSON.parse(JSON.stringify(m))), now: () => now, rnd }); const L = { c: 'cat', b: 'own', h: 'none', t: 'none' };
const P = (r, id) => r.players.find(p => p.id === id), room = (...ids) => { const r = mk(); for (const id of ids) assert.equal(r.join(id, { name: id, look: L }), null); r.msg(ids[0], { t: 'start' }); now = r.t0 + 100; return r; };
const give = (r, id, k) => { P(r, id).held = [k]; }, use = (r, id, to) => r.msg(id, { t: 'use', slot: 0, to });

{ // полный матч с уходами и мусором
  const r = mk(); assert.equal(r.join('a', { name: 'А', look: L }), null); r.join('b', { name: 'Б', look: L }); r.msg('b', { t: 'start' }); assert.equal(r.phase, 'lobby', 'не хозяин не стартует'); r.msg('a', { t: 'set', n: 3, w: 'lava' }); r.msg('a', { t: 'start' }); assert.equal(r.phase, 'play'); assert.equal(r.list.length, 3); assert(r.list.every(i => MAPS[i].world === 'lava')); assert.equal(new Set(r.list).size, 3);
  now = r.t0 + 100; r.msg('a', { t: 'st', n: 1 }); r.msg('a', { t: 'box', i: 0 }); assert.equal(r.players[0].held.length, 1); give(r, 'a', 'freeze'); use(r, 'a', 'b'); assert.equal(box.b.at(-1).kind, 'freeze'); assert.equal(r.players[0].held.length, 0);
  for (const j of [null, 1, 'x', {}, { t: 'p' }, { t: 'p', v: [NaN, 1e9, 'q'] }, { t: 'in', n: -5e9, x: 1 }, { t: 'use', slot: 99 }, { t: 'box', i: -1 }, { t: 'box', i: 'constructor' }, { t: 'use', slot: '__proto__' }, { t: 'emo', e: 'z' }, { t: 'look', look: 5 }]) r.msg('b', j);
  r.msg('a', { t: 'in', n: 2 }); r.join('c', { name: 'В', look: L }); assert.equal(r.players.length, 3); assert.equal(r.join('d', { name: '<b>Г</b>', look: L }), null); assert.equal(r.join('e', {}), 'full'); r.leave('d'); r.msg('c', { t: 'in', n: 3 }); now += 2000; r.tick(); assert.equal(r.phase, 'res');
  for (const p of ['a', 'b', 'c']) r.msg(p, { t: 'next' }); assert.equal(r.phase, 'play'); assert.equal(r.i, 1); now = r.end + 1; r.tick(); assert.equal(r.phase, 'res'); now = r.end + 1; r.tick(); assert.equal(r.i, 2); r.leave('b'); r.leave('c'); now = r.t0 + 1; r.msg('a', { t: 'in', n: 4 }); now += 2000; r.tick(); r.msg('a', { t: 'next' }); assert.equal(r.phase, 'final');
  assert(r.players.every(p => p.sc.length === 3 && p.sc.every(x => x >= 1 && x <= MAXSTROKES + 1)), JSON.stringify(r.players.map(p => p.sc))); r.msg('a', { t: 'again' }); assert.equal(r.phase, 'lobby'); assert.equal(r.players.length, 1); const d = JSON.parse(JSON.stringify(r.dump())); const q = mk(); q.load(d); assert.equal(q.join('a', { name: 'А' }), null); assert.equal(q.players.length, 1);
}
{ // набор лунок: нужное число, без повторов, по нарастающей, злая последней, новые матчи не повторяют старые
  for (const w of ['mix', ...WORLDS.map(w => w.id)]) for (const n of [3, 6, 9]) for (let k = 0; k < 30; k++) { const r = mk(); r.set = { n, w }; const l = r.pick(n), v = l.map(i => MAPS[i].par + MAPS[i].hard); assert.equal(l.length, n, w + n); assert.equal(new Set(l).size, n); assert(v.every((x, i) => !i || x >= v[i - 1])); assert(l.some(i => MAPS[i].hard === 2) && l.some(i => !MAPS[i].hard)); if (w !== 'mix') assert(l.filter(i => MAPS[i].world === w).length >= Math.min(n, 8)); else assert(new Set(l.map(i => MAPS[i].world)).size >= Math.min(n, 5)); }
  const r = room('a', 'b'), first = [...r.list]; r.phase = 'lobby'; r.start(); assert(!r.list.some(i => first.includes(i)), 'повтор карт в следующем матче');
}
{ // таймер: финиш первого даёт 45 с, исчерпанный лимит не торопит, последнему из трёх 30 с
  const r = room('a', 'b', 'c'); r.set.n = 3; assert.equal(r.end - r.t0, (LIMIT + Math.max(0, r.map.par - 4) * 15) * 1000); const e0 = r.end; for (let i = 1; i <= MAXSTROKES; i++) r.msg('a', { t: 'st', n: i }); r.msg('a', { t: 'st', n: MAXSTROKES, last: 1 }); assert.equal(P(r, 'a').sc[0], MAXSTROKES + 1); assert.equal(r.end, e0, 'провал не ускоряет');
  r.msg('b', { t: 'in', n: 2 }); assert.equal(r.end, now + LASTCALL); r.msg('c', { t: 'st', n: 1 }); now = r.end; r.tick(); assert.equal(r.phase, 'res'); assert.equal(P(r, 'c').sc[0], Math.max(3, r.map.par + 3), 'стоять на месте невыгодно');
  const q = room('a', 'b'); q.msg('a', { t: 'in', n: 1 }); assert.equal(q.end, now + RUSH); assert.equal(P(q, 'a').best, 1); q.msg('b', { t: 'st', n: 1 }); q.msg('b', { t: 'st', n: 2 }); q.msg('b', { t: 'in', n: 1 }); assert.equal(P(q, 'b').sc[0], 2, 'удары не уменьшить');
}
{ // иммунитет: та же подлянка подряд не проходит и не сгорает, другая проходит, трёх эффектов хватит
  const r = room('a', 'b', 'c'); give(r, 'a', 'freeze'); use(r, 'a', 'b'); give(r, 'c', 'freeze'); use(r, 'c', 'b'); assert.equal(box.c.at(-1).why, 'immune'); assert.deepEqual(P(r, 'c').held, ['freeze'], 'подлянка осталась'); now += PRANK_MS.freeze + 500; use(r, 'c', 'b'); assert.equal(P(r, 'c').held.length, 1); use(r, 'c', 'a'); assert.equal(P(r, 'c').held.length, 0, 'другого можно');
  now += 10000; give(r, 'c', 'freeze'); use(r, 'c', 'b'); assert.equal(P(r, 'c').held.length, 0, 'иммунитет кончился'); for (const k of ['cube', 'giant']) { give(r, 'a', k); use(r, 'a', 'b'); assert.equal(P(r, 'a').held.length, 0); } give(r, 'a', 'ink'); use(r, 'a', 'b'); assert.equal(P(r, 'a').held.length, 1, 'не больше трёх эффектов');
  give(r, 'a', 'magnet'); use(r, 'a'); assert.equal(P(r, 'a').held.length, 0, 'магнит себе всегда'); const q = room('a', 'b', 'c'); give(q, 'a', 'shift'); use(q, 'a'); assert.deepEqual(box.b.at(-1).to, ['b', 'c']); give(q, 'c', 'shift'); use(q, 'c'); assert.deepEqual(box.b.at(-1).to, ['a'], 'сдвиг только тем, у кого нет иммунитета');
  now = q.end + 1; q.tick(); now = q.end + 1; q.tick(); now = q.t0 + 1; assert.deepEqual(P(q, 'b').im, {}, 'на новой лунке всё с чистого листа');
}
{ // доля полной беспомощности: двое вовсю морозят третьего, он всё равно свободен большую часть времени
  const r = room('a', 'b', 'c'); r.end = 1e12; let fr = 0, until = 0, T = 0; for (; T < 90000; T += 100) { now += 100; for (const id of ['a', 'c']) { give(r, id, 'freeze'); const n = box.b.length; use(r, id, 'b'); for (const m of box.b.slice(n)) if (m.t === 'prank') until = m.until; } if (now < until) fr++; } assert(fr / 900 < .35, 'заморожен ' + fr / 9 + '%'); assert(fr > 0);
}
{ // отстающему чаще выпадают сильные, лидеру слабые, но всё возможно обоим
  const r = room('a', 'b'); P(r, 'a').sc = [9]; P(r, 'b').sc = [2]; const c = id => { const h = {}; P(r, id).held = []; for (let i = 0; i < 20000; i++) { const k = r.roll(P(r, id)); h[k] = (h[k] || 0) + 1; } assert.equal(Object.keys(h).length, PRANKS.length); return (h.shift + h.reverse + h.giant + h.cube + h.magnet) / 20000; }; const a = c('a'), b = c('b'); assert(a > .75 && b < .5, `сильные: отстающий ${a}, лидер ${b}`);
  r.leave('b'); assert.equal(r.roll(P(r, 'a')), 'magnet', 'одному только магнит');
}
{ // вход: в начале лунки играет, в конце смотрит и получает худший счёт; возвращение отменяет досрочное закрытие
  const r = room('a', 'b'); r.join('c', { name: 'c', look: L }); assert.equal(P(r, 'c').done, false); now = r.end - 10000; r.join('d', { name: 'd', look: L }); assert(P(r, 'd').done && P(r, 'd').late); r.msg('a', { t: 'in', n: 4 }); r.msg('b', { t: 'in', n: 7 }); r.leave('c'); assert(r.closeAt); r.join('c', { name: 'c', look: L }); assert.equal(r.closeAt, 0, 'вернулся, доигрывает'); r.msg('c', { t: 'in', n: 3 }); now += 2000; r.tick(); assert.equal(r.phase, 'res'); assert.equal(P(r, 'd').sc[0], Math.max(7, r.map.par)); for (const id of 'abcd') r.msg(id, { t: 'next' }); assert.equal(P(r, 'd').done, false);
}
{ // сон сервера посреди лунки: после загрузки матч не зависает
  const r = room('a', 'b'); r.msg('a', { t: 'in', n: 2 }); const q = mk(); q.load(JSON.parse(JSON.stringify(r.dump()))); assert.equal(q.first, true); q.join('a', { name: 'a' }); assert(q.closeAt, 'все, кто в сети, закончили'); q.join('b', { name: 'b' }); assert.equal(q.closeAt, 0); q.msg('b', { t: 'in', n: 3 }); now += 2000; q.tick(); assert.equal(q.phase, 'res'); const old = JSON.parse(JSON.stringify(r.dump())); delete old.first; delete old.seen; for (const p of old.players) { delete p.im; delete p.tm; } const z = mk(); z.load(old); z.join('b', { name: 'b' }); z.join('a', { name: 'a' }); P(z, 'b').held = ['ink']; use(z, 'b', 'a'); z.msg('b', { t: 'in', n: 3 }); z.state();
}
{ // места: сумма, затем с одного удара, затем быстрее
  const r = room('a', 'b', 'c'); Object.assign(P(r, 'a'), { sc: [3, 3], best: 0, tm: 50 }); Object.assign(P(r, 'b'), { sc: [1, 5], best: 1, tm: 90 }); Object.assign(P(r, 'c'), { sc: [3, 3], best: 0, tm: 40 }); assert.deepEqual(r.rank(), ['b', 'c', 'a']); assert.deepEqual(r.state().rank, ['b', 'c', 'a']);
}
{ // случайная долбёжка: правила не ломаются ни при каком порядке событий
  for (let g = 0; g < 60; g++) { const r = mk(), ids = ['a', 'b', 'c', 'd', 'e']; r.join('a', { name: 'a' }); for (let s = 0; s < 1500; s++) { now += rnd() * 900; const id = ids[Math.floor(rnd() * 5)], x = rnd(), k = Math.floor(rnd() * 12);
      if (x < .03) r.join(id, { name: id, look: L }); else if (x < .045) r.leave(id, rnd() < .3); else r.msg(id, [{ t: 'start' }, { t: 'st', n: k }, { t: 'st', n: k, last: 1 }, { t: 'in', n: k }, { t: 'box', i: k % 5 }, { t: 'use', slot: k % 2, to: ids[k % 5] }, { t: 'next' }, { t: 'again' }, { t: 'set', n: 3, w: 'mix' }, { t: 'bump', to: ids[k % 5], vx: 1, vy: 1 }][Math.floor(rnd() * 10)]); r.tick();
      assert(r.players.length <= 4 && new Set(r.players.map(p => p.slot)).size === r.players.length); for (const p of r.players) { assert(p.held.length <= 2 && p.n <= MAXSTROKES); assert(p.sc.every(v => v >= 1 && v <= MAXSTROKES + 1), JSON.stringify(p.sc)); if (r.phase === 'res' || r.phase === 'final') assert.equal(p.sc.length, r.i + 1); } JSON.stringify(r.state()); } }
}
// Все вышли на две минуты, первым вернулся новый игрок: часы лунки стояли, поэтому он играет, а не смотрит
{ const r = mk(); r.join('a', { name: 'А' }); r.msg('a', { t: 'start' }); now = r.t0 + 5000; r.leave('a'); now += 120e3; assert.equal(r.join('b', { name: 'Б' }), null); const b = r.players.find(p => p.id === 'b'); assert(!b.done && !b.late); assert(r.end - now > 60e3); }
console.log('ПРАВИЛА ОК');
