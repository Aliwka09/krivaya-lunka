// Сетевые сценарии против настоящего сервера (wrangler dev).
//   node test/net.mjs                       сам запускает wrangler на 8805 и проверяет ещё и перезапуск сервера
//   node test/net.mjs http://127.0.0.1:8805 сервер уже работает
//   второй аргумент: часть названия сценария
import assert from 'node:assert'; import net from 'node:net'; import vm from 'node:vm'; import fs from 'node:fs'; import { spawn } from 'node:child_process';
import { VER } from '../shared/proto.js'; import { MAPS } from '../shared/maps.js'; import * as P from '../shared/physics.js'; import { predict, encode, Track } from '../shared/track.js'; import { account, newKey } from './accounts.mjs';
const argv = process.argv.slice(2), own = !argv[0]?.startsWith('http'), BASE = own ? 'http://127.0.0.1:8805' : argv[0].replace(/\/$/, ''), only = argv.find(a => !a.startsWith('http')) || '';
const HOST = new URL(BASE).host, root = new URL('..', import.meta.url).pathname, sleep = ms => new Promise(r => setTimeout(r, ms));
// вход только с аккаунтом: заготавливаем пачку и раздаём ключи по кругу
const POOL = []; let pi = 0; const rid = () => POOL[pi++ % POOL.length], fill = async () => { while (POOL.length < 64) POOL.push(...(await Promise.all(Array.from({ length: 8 }, () => account(BASE)))).map(a => a.key)); };
const until = async (f, ms = 6000, what = f) => { const e = Date.now() + ms; for (; ;) { const v = f(); if (v) return v; if (Date.now() > e) throw new Error('не дождались: ' + String(what).slice(0, 160)); await sleep(15); } };

// ---------- простой клиент: говорит на протоколе напрямую
class Cl {
  constructor(code, { id = rid(), name = 'Игрок', host = HOST, hi = {}, auto = true } = {}) {
    Object.assign(this, { code, id, name, log: [], S: null, closed: 0, n: 0 }); this.ws = new WebSocket(`ws://${host}/api/room/${code}`);
    this.ws.onopen = () => { this.isOpen = true; if (auto) this.hi(hi); this.iv = setInterval(() => this.ws.readyState === 1 && this.me && this.tx({ t: 'ping', c: 0 }), 4000); };
    this.ws.onmessage = e => { const m = JSON.parse(e.data); this.raw = (this.raw || '') + e.data; if (m.t === 'state') this.S = m; else if (m.t === 'you') this.me = m.id; else if (m.t === 'err') this.err = m.e; if (m.t !== 'state') this.log.push(m); };
    this.ws.onclose = e => { this.closed = e.code; clearInterval(this.iv); }; this.ws.onerror = () => { };
  }
  hi(x) { this.tx({ t: 'hi', key: this.id, name: this.name, look: { c: 'cat' }, ver: VER, ...x }); }
  tx(m) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  get P() { return this.S?.players.find(p => p.id === this.me); }
  of(t) { return this.log.filter(m => m.t === t); }
  async in() { await until(() => this.S || this.err, 6000, 'вход ' + this.name); if (this.err) throw new Error('вход: ' + this.err); return this; }
  close() { this.ws.close(); }
}
const create = async () => { const r = await fetch(BASE + '/api/new', { method: 'POST' }); assert.equal(r.status, 200); const { code } = await r.json(); assert.match(code, /^\d{4}$/); return code; };
const party = async (n, holes = 3) => { const code = await create(), c = []; for (let i = 0; i < n; i++) c.push(await new Cl(code, { name: 'И' + i }).in()); c[0].tx({ t: 'set', n: holes, w: 'mix' }); await until(() => c.every(x => x.S.players.length === n && x.S.set.n === holes)); return { code, c }; };
const start = async c => { c[0].tx({ t: 'start' }); await until(() => c.every(x => x.S.phase === 'play')); await live(c[0]); };
const live = async c => { await until(() => c.S.phase === 'play', 15e3); await sleep(Math.max(0, c.S.t0 - Date.now() + 60)); };
const bye = c => c.forEach(x => { try { x.tx({ t: 'bye' }); } catch { } });
const info = async code => (await fetch(BASE + '/api/room/' + code)).json();

// ---------- сеть с задержкой, джиттером, обрывом и «немым» обрывом
async function proxy({ lat = 0, jit = 0 } = {}) {
  const cons = new Set(), px = { lat, jit, mute: false, dials: 0 };
  const srv = net.createServer(a => {
    px.dials++; if (px.off) { a.destroy(); return; } const b = net.connect(+HOST.split(':')[1], HOST.split(':')[0]), pair = { a, b, mute: px.mute }; cons.add(pair); a.setNoDelay(); b.setNoDelay();
    const pipe = (x, y) => { let last = 0; const q = []; x.on('data', d => { if (pair.mute) return; q.push(d); const at = last = Math.max(last, performance.now() + px.lat / 2 + Math.random() * px.jit); setTimeout(() => { const d = q.shift(); if (!pair.mute && !y.destroyed) y.write(d); }, at - performance.now()); }); x.on('close', () => { if (!pair.mute) setTimeout(() => y.destroy(), px.lat / 2 + px.jit); }); x.on('error', () => { }); }; pipe(a, b); pipe(b, a);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); px.host = '127.0.0.1:' + srv.address().port;
  px.silence = () => { for (const p of cons) p.mute = true; }; // телефон ушёл из сети, никто не прощался
  px.cut = () => { for (const p of cons) { p.a.destroy(); p.b.destroy(); } cons.clear(); }; px.stop = () => { px.cut(); srv.close(); }; return px;
}

// ---------- настоящий клиент игры (src/net.js) без браузера
const dom = () => { const L = {}; return { L, addEventListener: (t, f) => (L[t] ||= new Set()).add(f), removeEventListener: (t, f) => L[t]?.delete(f), fire: t => [...L[t] || []].forEach(f => f()), count: () => Object.values(L).reduce((a, s) => a + s.size, 0) }; };
const doc = globalThis.document = dom(); doc.hidden = false; const win = dom(); globalThis.addEventListener = win.addEventListener; globalThis.removeEventListener = win.removeEventListener; let dial = HOST; globalThis.location = { protocol: 'http:', get host() { return dial; } };
const { OnlineConn } = await import('../src/net.js');
class Conn extends OnlineConn { open() { dial = this.id0?.host || dial; super.open(); } }
const real = (code, { id = rid(), host = HOST, name = 'Тел' } = {}) => { const o = { log: [], S: null, links: [], stateN: 0 }; dial = host; o.c = new Conn(code, () => ({ key: id, look: { c: 'cat' } }), m => { if (m.t === 'state') { o.S = m; o.stateN++; } else if (m.t === 'link') o.links.push([performance.now(), m.up]); else if (m.t === 'err') o.err = m.e; else o.log.push(m); }); o.c.id0 = { host }; Object.defineProperty(o, 'P', { get: () => o.S?.players.find(p => p.id === o.c.me) }); return o; };

const at = (x, y, T = 1000) => ({ t: 'p', T, s: 0, k: [0, x * 200, y * 200, 0] }); // путь из одной точки
const T = []; const test = (name, f) => T.push([name, f]);

test('комната: создание, вход 2, 3, 4, пятый full', async () => {
  const code = await create(); assert.deepEqual(await info(code), { open: true, players: 0 }); const c = [];
  for (let i = 0; i < 4; i++) { c.push(await new Cl(code, { name: 'И' + i }).in()); await until(() => c.every(x => x.S.players.length === i + 1)); assert.equal(c[i].S.host, c[0].me); }
  assert.deepEqual(c[0].S.players.map(p => p.slot), [0, 1, 2, 3]); const five = new Cl(code); await until(() => five.closed); assert.equal(five.err, 'full'); assert.equal(five.closed, 4003); assert.equal((await info(code)).players, 4); bye(c); await until(() => c.every(x => x.closed));
});
test('комната: одновременный вход пятерых и двух с одним ключом', async () => {
  const code = await create(), c = Array.from({ length: 5 }, () => new Cl(code)); await until(() => c.filter(x => x.S).length === 4 && c.filter(x => x.err === 'full').length === 1); const g = c.filter(x => x.S); await until(() => g.every(x => x.S.players.length === 4)); assert.equal(new Set(g[0].S.players.map(p => p.slot)).size, 4); bye(g);
  const k = await create(), id = rid(), d = Array.from({ length: 6 }, () => new Cl(k, { id })); await until(() => d.filter(x => x.closed === 4001).length === 5); const last = d.find(x => !x.closed); await sleep(300); assert(!last.closed); last.tx({ t: 'ping', c: 5 }); await until(() => last.of('pong').length); assert.equal(last.S.players.length, 1); bye([last]);
});
test('комната: несуществующая, старая версия клиента, плохой ключ, молчаливый сокет', async () => {
  let code; do code = String(1000 + Math.random() * 9000 | 0); while ((await info(code)).open); const x = new Cl(code); await until(() => x.closed); assert.equal(x.err, 'none'); assert.equal(x.closed, 4004);
  const k = await create(), a = await new Cl(k).in(); const v = new Cl(k, { hi: { ver: 'старая' } }), n = new Cl(k, { hi: { ver: undefined } }); await until(() => v.closed && n.closed); assert.equal(v.err, 'ver'); assert.equal(n.err, 'ver'); assert.equal(v.closed, 4010);
  for (const key of ['x', '../../', 5, null, 'A'.repeat(64), newKey()]) { const b = new Cl(k, { hi: { key } }); await until(() => b.closed); assert.equal(b.err, 'auth'); assert.equal(b.closed, 4011); }
  const mute = new Cl(k, { auto: false }); await until(() => mute.isOpen); await until(() => mute.closed, 13e3); assert.equal(a.S.players.length, 1); assert(!a.closed); bye([a]);
});
test('комната: закрылся сразу после hi, призрака нет', async () => {
  const code = await create(), a = await new Cl(code).in(); for (let i = 0; i < 25; i++) { const g = new Cl(code, { auto: false }); await until(() => g.isOpen); g.hi(); g.close(); } await sleep(800); assert.equal((await info(code)).players, 1); assert.equal(a.S.players.length, 1); bye([a]);
});
test('комната: сообщения сразу за hi не теряются', async () => {
  const code = await create(), a = new Cl(code, { auto: false }); await until(() => a.isOpen); a.hi(); a.tx({ t: 'ping', c: 7 }); a.tx({ t: 'set', n: 9, w: 'lava' }); await until(() => a.of('pong').length && a.S?.set.n === 9 && a.S.set.w === 'lava'); bye([a]);
});
test('матч: 3 лунки вчетвером, повтор', async () => {
  const { c } = await party(4); c[1].tx({ t: 'start' }); await sleep(150); assert.equal(c[0].S.phase, 'lobby', 'не хозяин не стартует'); await start(c);
  for (let h = 0; h < 3; h++) { await live(c[0]); assert.equal(c[0].S.i, h); c.forEach((x, i) => { x.tx(at(i, 1)); x.tx({ t: 'st', n: 1 }); x.tx({ t: 'st', n: 2 }); x.tx({ t: 'in', n: 2 + i }); }); await until(() => c.every(x => x.S.phase === 'res'), 5000); assert(c.every(x => x.P.sc[h] === x.P.slot + 2)); c.forEach(x => x.tx({ t: 'next' })); await until(() => c.every(x => x.S.phase !== 'res')); }
  assert(c.every(x => x.S.phase === 'final' && x.S.players.every(p => p.sc.length === 3))); c[1].tx({ t: 'again' }); await until(() => c.every(x => x.S.phase === 'lobby')); bye(c);
});
test('матч: вход посреди, подлянки, кубики, толчки, эмоции доходят кому надо', async () => {
  const { code, c } = await party(3); await start(c); const [a, b, d] = c;
  a.tx(at(1, 2)); await until(() => b.of('p').length && d.of('p').length); assert.deepEqual(b.of('p')[0], { ...at(1, 2), id: a.me }); assert.equal(a.of('p').length, 0);
  a.tx({ t: 'box', i: 0 }); b.tx({ t: 'box', i: 0 }); await until(() => c.every(x => x.of('box').length > 1)); await sleep(80); assert.deepEqual([...new Set(a.of('box').map(m => m.id))].sort(), [a.me, b.me].sort(), 'задели разом: награда обоим'); a.tx({ t: 'box', i: 0 }); await sleep(120); assert.equal(a.of('box').length, 2, 'повтор не считается'); const kind = a.of('box').find(m => m.id === a.me).kind;
  a.tx({ t: 'use', slot: 0, to: b.me }); await until(() => c.every(x => x.of('prank').length)); const p = a.of('prank')[0]; assert.equal(p.kind, kind); assert.deepEqual(p.to, kind === 'magnet' ? [a.me] : [b.me]); assert.deepEqual(p.held, []); a.tx({ t: 'use', slot: 0, to: b.me }); await sleep(100); assert.equal(a.of('prank').length, 1, 'дважды не потратить');
  a.tx({ t: 'bump', to: b.me, vx: 3, vy: 99 }); await until(() => b.of('bump').length); assert.deepEqual(b.of('bump')[0], { t: 'bump', id: a.me, vx: 3, vy: 14 }); assert.equal(d.of('bump').length + a.of('bump').length, 0); for (let i = 0; i < 40; i++) a.tx({ t: 'bump', to: d.me, vx: 1, vy: 0 }); await sleep(200); assert(d.of('bump').length <= 8, 'поток толчков ограничен');
  a.tx({ t: 'emo', e: 3 }); await until(() => c.every(x => x === a || x.of('emo').length)); b.tx({ t: 'in', n: 2 }); const e = await new Cl(code, { name: 'Поздний' }).in(); assert.equal(e.S.phase, 'play'); assert.deepEqual(e.S.players.find(q => q.id === a.me).v, [1, 2, 0]); assert.deepEqual(e.of('p').map(m => [m.id, m.k]), [[a.me, at(1, 2).k]], 'поздний гость видит путь'); assert.equal(e.S.players.length, 4); assert.equal(e.P.done, false);
  a.tx({ t: 'in', n: 1 }); d.tx({ t: 'in', n: 1 }); e.tx({ t: 'in', n: 5 }); await until(() => e.S.phase === 'res'); bye(c); bye([e]);
});
test('матч: вошёл на второй лунке, получает худший счёт стола', async () => { const { code, c } = await party(2); await start(c); c[0].tx({ t: 'in', n: 2 }); c[1].tx({ t: 'in', n: 9 }); await until(() => c[0].S.phase === 'res'); c.forEach(x => x.tx({ t: 'next' })); await until(() => c[0].S.i === 1); const e = await new Cl(code).in(); assert.deepEqual(e.P.sc, [9]); bye([...c, e]); });
test('обрыв без закрытия, возврат с тем же ключом; опоздавшее закрытие старого сокета', async () => {
  const px = await proxy(), { code, c } = await party(2); const id = rid(), x = await new Cl(code, { id, host: px.host, name: 'Метро' }).in(); await start([c[0], c[1], x]); x.tx(at(.5, 3)); x.tx({ t: 'st', n: 3 }); x.tx({ t: 'box', i: 0 }); await until(() => x.P && x.of('box').length); const held = x.of('box')[0].kind; px.silence();
  const y = await new Cl(code, { id }).in(); assert.equal(y.me, x.me); assert.deepEqual(y.P.v, [.5, 3, 0]); assert.equal(y.P.n, 3); assert.deepEqual(y.P.held, [held]); assert.equal(y.S.players.length, 3); px.cut(); await sleep(400); assert(!y.closed); assert(c[0].S.players.find(p => p.id === y.me).on); y.tx({ t: 'in', n: 4 }); await until(() => c[0].S.players.find(p => p.id === y.me).done); bye([...c, y]); px.stop();
});
test('обрыв: сервер сам замечает молчание за 15 с', async () => { const px = await proxy(), { code, c } = await party(1), x = await new Cl(code, { host: px.host }).in(); await start([c[0], x]); x.tx({ t: 'ping', c: 1 }); await sleep(50); px.silence(); const t = Date.now(); await until(() => c[0].S.players.some(p => !p.on), 18e3); assert(Date.now() - t > 13e3); bye(c); px.stop(); });
test('обновление страницы: закрыл и вернулся', async () => { const { code, c } = await party(2); await start(c); const { id, me } = c[1]; c[1].tx({ t: 'st', n: 2 }); c[1].close(); await until(() => c[0].S.players.some(p => !p.on)); const y = await new Cl(code, { id }).in(); assert.equal(y.me, me); assert.equal(y.P.n, 2); assert.equal(y.S.players.length, 2); assert(y.P.on); bye([c[0], y]); });
test('хозяин: выход и передача прав, возвращение после обрыва в лобби', async () => {
  const { code, c } = await party(3); const id = c[0].id; c[0].close(); await until(() => c[1].S.host === c[1].me && c[1].S.players.length === 2); const back = await new Cl(code, { id }).in(); assert.equal(back.S.host, back.me, 'отлучившийся хозяин снова хозяин'); assert.equal(back.P.slot, 0); bye([back]); await until(() => c[2].S.host === c[1].me && c[2].S.players.length === 2); c[1].tx({ t: 'start' }); await until(() => c[2].S.phase === 'play'); bye([c[1]]); await until(() => c[2].S.host === c[2].me); bye([c[2]]);
});
test('вышел кнопкой посреди матча: счёт цел, место свободно другому', async () => { const { code, c } = await party(4); await start(c); c[3].tx({ t: 'in', n: 2 }); await until(() => c[0].S.players[3].done); bye([c[3]]); await until(() => c[0].S.players.some(p => !p.on)); const y = await new Cl(code, { id: c[3].id }).in(); assert.deepEqual(y.P.sc, [2]); bye([y]); await until(() => c[0].S.players.some(p => !p.on)); const z = await new Cl(code).in(); assert.equal(z.S.players.length, 4); assert(z.S.players.every(p => p.on)); bye([...c.slice(0, 3), z]); });
test('выход во время результатов и финала', async () => {
  const { c } = await party(3); await start(c); for (let h = 0; h < 3; h++) { await live(c[2]); const on = c.filter(x => !x.closed); on.forEach(x => x.tx({ t: 'in', n: 2 })); await until(() => on.every(x => x.S.phase === 'res')); if (!h) { c[1].tx({ t: 'next' }); c[2].tx({ t: 'next' }); await sleep(100); assert.equal(c[1].S.phase, 'res'); bye([c[0]]); } else on.forEach(x => x.tx({ t: 'next' })); await until(() => c[1].S.phase !== 'res', 3000, 'уход последнего неготового продолжает игру'); }
  assert.equal(c[1].S.phase, 'final'); assert.equal(c[1].S.host, c[1].me); bye([c[1]]); await until(() => c[2].S.host === c[2].me); c[2].tx({ t: 'again' }); await until(() => c[2].S.phase === 'lobby'); assert.equal(c[2].S.players.length, 1); bye([c[2]]);
});
test('все вышли и вернулись через 30 с: лунка ждала', async () => { const { code, c } = await party(2); await start(c); c[0].tx({ t: 'st', n: 4 }); await sleep(100); const left = c[0].S.end - Date.now(), S0 = c[0].S; c.forEach(x => x.close()); await sleep(30e3); const d = [await new Cl(code, { id: c[0].id }).in(), await new Cl(code, { id: c[1].id }).in()]; assert.equal(d[0].S.phase, 'play'); assert.equal(d[0].S.i, S0.i); assert.equal(d[0].S.match, S0.match); assert.equal(d[0].P.n, 4); const l2 = d[0].S.end - Date.now(); assert(Math.abs(l2 - left) < 1500, left + ' и ' + l2); bye(d); });
test('пустая комната закрывается, код сразу заново не выдаётся', async () => { const code = await create(); await until(() => 1); const { code: k, c } = await party(1); bye(c); assert((await info(k)).open); await sleep(64e3); assert(!(await info(code)).open, 'никем не занятая живёт минуту'); assert((await info(k)).open, 'покинутая ждёт 3 минуты'); await sleep(122e3); assert(!(await info(k)).open, 'покинутая закрыта'); });
test('две вкладки: старая получает 4001, новая играет', async () => { const { code, c } = await party(1), id = rid(), a = real(code, { id }); await until(() => a.S); const b = real(code, { id }); await until(() => b.S && a.err); assert.equal(a.err, 'dup'); await sleep(1500); assert(!b.err); assert.equal(b.S.players.length, 2); assert(b.P.on); b.c.close(); a.c.close(); bye(c); });
test('мусор, огромные сообщения и спам', async () => {
  const { code, c } = await party(3); await start(c); const [a, b, d] = c, evil = { toString: 1, valueOf: 1 };
  for (const m of ['', '{', 'null', '1', '"x"', '[]', '{}', '[[[[', '{"t":null}', '{"t":"__proto__"}', { t: 'hi' }, { t: 'p' }, { t: 'p', k: 'x' }, { t: 'p', k: [evil, evil, evil, evil], T: evil }, { t: 'p', k: [null, 1e300, 'q', 0] }, { t: 'p', k: [1, 2, 3] }, { t: 'p', k: Array(4000).fill(1) }, { t: 'st', n: evil }, { t: 'st', n: 'x' }, { t: 'use', slot: evil }, { t: 'use', slot: 99 }, { t: 'box', i: evil }, { t: 'box', i: -1 }, { t: 'box', i: 1e9 }, { t: 'bump', to: evil, vx: 'a' }, { t: 'bump', to: a.me, vx: 1 }, { t: 'emo', e: evil }, { t: 'look', look: evil, name: evil }, { t: 'look', look: 5, name: '\u202e<b>\u0000' }, { t: 'set', n: 1e9, w: evil }, { t: 'again' }, { t: 'next' }, { t: 'start' }, { t: 'ping', c: evil }, { t: 'you' }, { t: 'state' }]) a.tx(m);
  a.ws.send(new Uint8Array(50)); a.tx({ t: 'look', name: 'x'.repeat(5000) }); await sleep(200); assert(!a.closed); assert.equal(a.S.phase, 'play'); const nm = a.P.name; a.tx({ t: 'look', name: '  <i>\u200bИмя\u202e👨‍👩‍👧очень длинное имя', look: { c: 'x'.repeat(99) } }); await until(() => b.S.players[0].look.c.length === 16); assert.equal(b.S.players[0].name, nm, 'имя только из аккаунта');
  a.tx({ t: 'st', n: 5 }); a.tx({ t: 'st', n: 1 }); a.tx({ t: 'st', n: 'x' }); a.tx({ t: 'in', n: 1 }); await until(() => a.P.done); assert.equal(a.P.sc[0], 5, 'удары назад не отматываются'); a.tx({ t: 'in', n: 1 }); a.tx({ t: 'st', n: 9 }); await sleep(100); assert.equal(a.P.sc[0], 5);
  const n0 = d.of('p').length; for (let i = 0; i < 300; i++) b.tx(at(i / 10, 0)); await sleep(400); assert(!b.closed); assert(d.of('p').length - n0 <= 80); for (let i = 0; i < 1000; i++) b.tx(at(0, 0)); await until(() => b.closed); assert.equal(b.closed, 4008); d.tx('x'.repeat(200000)); await until(() => d.closed); assert.equal(d.closed, 4008); assert(!a.closed); const back = await new Cl(code, { id: b.id }).in(); assert.equal(back.me, b.me); bye([a, back]);
});
test('безопасность: ключ не уходит, чужим мячом не управлять', async () => { const { c } = await party(2); await start(c); const [a, b] = c; a.tx({ ...at(9, 9), id: b.me }); a.tx({ t: 'st', id: b.me, n: 7 }); a.tx({ t: 'in', id: b.me, n: 7 }); await until(() => b.S.players[0].done); assert.equal(b.P.n, 0); assert(!b.P.done); assert(b.log.filter(m => m.id && m.t !== 'you').every(m => m.id === a.me)); assert(!b.raw.includes(a.id) && !a.raw.includes(b.id)); const thief = new Cl(a.code, { id: a.me.padEnd(64, '0') }); await until(() => thief.closed); assert.equal(thief.err, 'auth'); bye(c); });
test('таймауты: 60 с после первого, лунка 150 с и больше, результаты 12 с', async () => {
  const one = async () => { const { c } = await party(2); await start(c); c[0].tx({ t: 'in', n: 1 }); const t = Date.now(); await until(() => c[1].S.phase === 'res', 66e3); assert(Math.abs(Date.now() - t - 60e3) < 1500); assert.equal(c[1].P.sc[0], MAPS[c[1].S.list[0]].par + 3); const t2 = Date.now(); await until(() => c[1].S.i === 1, 14e3); assert(Math.abs(Date.now() - t2 - 12e3) < 1000); bye(c); };
  const two = async () => { const { c } = await party(1); await start(c); const t = Date.now(); await until(() => c[0].S.phase === 'res', 260e3); assert(Math.abs(Date.now() - t - (150 + Math.max(0, MAPS[c[0].S.list[0]].par - 4) * 15) * 1e3) < 1500); bye(c); }; await Promise.all([one(), two()]);
});
test('часы: задержка 40–300 мс с джиттером, сдвиг телефона, без скачков', async () => {
  const res = [], real0 = Date.now; for (const [lat, jit] of [[40, 10], [120, 40], [300, 80]]) { const px = await proxy({ lat, jit }), { code, c } = await party(1); await sleep(50); Date.now = () => real0() + 7000; const x = real(code, { host: px.host }); await until(() => x.S); await start(c); await until(() => x.S.phase === 'play'); await sleep(900); let prev = x.c.now(), pd = performance.now(), jump = 0; const err = []; for (let i = 0; i < 250; i++) { await sleep(20); const n = x.c.now(), d = performance.now(); jump = Math.max(jump, Math.abs(n - prev - (d - pd))); prev = n; pd = d; err.push(Math.abs(n - real0())); } const e = Math.max(...err); res.push(`${lat}±${jit}: ${e.toFixed(0)} мс, скачок ${jump.toFixed(1)}`); assert(e < jit + 15, res.at(-1)); assert(jump < 5, res.at(-1)); x.c.close(); bye(c); px.stop(); Date.now = real0; } return res.join('; ');
});
test('клиент: немой обрыв замечен быстро, «in» не теряется', async () => {
  const px = await proxy({ lat: 40 }), { code, c } = await party(1), x = real(code, { host: px.host }); await until(() => x.S); await start([c[0]]); await until(() => x.S.phase === 'play'); x.c.send({ t: 'st', n: 1 }); await until(() => c[0].S && c[0].of('st').length); px.silence(); const t = performance.now(); x.c.send({ t: 'st', n: 2 }); x.c.send({ t: 'st', n: 3 }); x.c.send({ t: 'in', n: 3 }); await until(() => x.links.length >= 1, 9000, 'обрыв'); const seen = x.links[0][0] - t; await until(() => x.links.at(-1)[1], 5000, 'возврат'); await until(() => c[0].S.players[1].done); assert.equal(c[0].S.players[1].sc[0], 3); assert(seen < 6500, seen); assert.equal(c[0].of('in').filter(m => m.id === x.c.me).length, 1); await sleep(300); assert(!x.err); const back = x.links.at(-1)[0] - t; x.c.close(); bye(c); px.stop(); return `замечен за ${(seen / 1000).toFixed(1)} с, снова в игре через ${(back / 1000).toFixed(1)} с`;
});
test('клиент: смена сети и сон телефона, без дублей обработчиков', async () => {
  const px = await proxy({ lat: 40 }), { code, c } = await party(1), l0 = doc.count() + win.count(), x = real(code, { host: px.host }); await until(() => x.S); await start([c[0]]); const L = doc.count() + win.count(); const out = [];
  for (const how of ['online', 'visibilitychange', 'pageshow']) { px.silence(); const k = x.links.length, t = performance.now(); (how === 'visibilitychange' ? doc : win).fire(how); await until(() => x.links.length > k && x.links.at(-1)[1], 6000, how); out.push(((performance.now() - t) / 1000).toFixed(1)); }
  for (let i = 0; i < 5; i++) { px.cut(); await until(() => !x.c.up, 3000); await until(() => x.c.up, 5000); } const live0 = px.dials; win.fire('online'); doc.fire('visibilitychange'); await sleep(2500); assert.equal(px.dials, live0, 'живой сокет не трогаем'); assert.equal(doc.count() + win.count(), L); const n0 = c[0].S.players.length; assert.equal(n0, 2); x.log.length = 0; c[0].tx({ t: 'emo', e: 1 }); await sleep(400); assert.equal(x.log.filter(m => m.t === 'emo').length, 1); x.c.close(); assert.equal(doc.count() + win.count(), l0); await sleep(200); const d = px.dials; await sleep(1500); assert.equal(px.dials, d, 'после выхода не звонит'); bye(c); px.stop(); return 'возврат за ' + out.join(', ') + ' с';
});
test('клиент: загнал во время обрыва, лунка закрылась без него', async () => {
  const px = await proxy(), { code, c } = await party(1), x = real(code, { host: px.host }); await until(() => x.S); await start(c); await until(() => x.S.phase === 'play'); px.off = true; px.cut(); await until(() => !x.c.up); x.c.send({ t: 'st', n: 2 }); x.c.send({ t: 'in', n: 2 }); await until(() => c[0].S.players.some(p => !p.on)); c[0].tx({ t: 'in', n: 5 }); await until(() => c[0].S.phase === 'res'); px.off = false; await until(() => x.P?.sc[0] === 2 && x.S.phase === 'res', 8000); await until(() => c[0].S.players[1].sc[0] === 2); x.c.send({ t: 'in', n: 1 }); await sleep(200); assert.equal(x.P.sc[0], 2, 'повтор не портит'); x.c.close(); bye(c); px.stop();
});
test('клиент: пока не было связи, соперник ударил; после возврата его мяч на месте', async () => {
  const px = await proxy(), { code, c } = await party(1), x = real(code, { host: px.host }); await until(() => x.S); await start(c); await until(() => x.S.phase === 'play'); c[0].tx(at(0, 0)); await sleep(200); px.off = true; px.cut(); await until(() => !x.c.up); c[0].tx(at(.2, 1.5, 2000)); await sleep(200); x.log.length = 0; px.off = false; await until(() => x.c.up, 8000); await until(() => x.log.some(m => m.t === 'p' && m.id === c[0].me && m.k[2] === 300 && m.h === x.c.key), 1500, 'путь соперника'); assert.deepEqual(x.S.players.find(q => q.id === c[0].me).v, [.2, 1.5, 0]); x.c.close(); bye(c); px.stop();
});
test('движение: чужой мяч проходит тот же путь и встаёт туда же, сообщений мало', async () => {
  const px = await proxy({ lat: 80, jit: 20 }), { code, c } = await party(1), x = real(code, { host: px.host }), y = real(code, { host: px.host }); await until(() => x.S && y.S); await start(c); let sent = 0, sec = 0, shots = 0, kicks = 0; const E = [], rest = [], late = [];
  for (let h = 0; h < 3; h++) {
    await live(c[0]); await until(() => [x, y].every(q => q.S.phase === 'play' && q.S.i === h)); const m = MAPS[x.S.list[h]], C = P.compile(m), b = P.newBall(m, x.P.slot), time = q => (q.c.now() - q.S.t0) / 1000, T0 = performance.now(); let st = time(x), tk = null, calm = 0, kick = 0; const hist = new Map(), o = {}; b.rs = 77 + h; y.log.length = 0;
    const plan = () => { const p = predict(b, C, st, {}); x.c.send({ t: 'p', T: Math.round(st * 1000), s: p.sunk ? 1 : 0, k: encode(p) }); sent++; };
    while (performance.now() - T0 < 14e3 && !b.sunk) {
      await sleep(14); const t = time(x), n = performance.now();
      while (st + P.DT <= t && !b.sunk) { st += P.DT; P.drive(b, C, st, {}); if (!b.sunk) hist.set(Math.round(st * 120), [b.x, b.y]); }
      for (const q of y.log.splice(0)) if (q.t === 'p' && q.id === x.c.me) { tk = new Track(q.T / 1000, q.k, q.s); late.push(time(y) - tk.T0); }
      if (tk) { const u = time(y) - .12; if (u > tk.T0) { tk.at(u, o); const near = [0, -1, 1, -2, 2].map(d => hist.get(Math.round(u * 120) + d)).filter(Boolean); if (near.length) E.push(Math.min(...near.map(q => Math.hypot(q[0] - o.x, q[1] - o.y)))); } }
      if (kick && n > kick && !P.isStill(b)) { kick = 0; kicks++; b.vx += 4; b.vy -= 3; b.still = 0; plan(); }
      if (!P.isStill(b)) calm = n; if (n - calm > 500 && shots < 12 * (h + 1)) { if (tk) rest.push(Math.hypot(tk.x[tk.n - 1] - b.x, tk.y[tk.n - 1] - b.y)); P.shoot(b, Math.random() * 6.283, .3 + Math.random() * .6); shots++; x.c.send({ t: 'st', n: 1 }); plan(); if (shots % 2) kick = n + 400; }
    } sec += (performance.now() - T0) / 1000;
    [c[0], x.c, y.c].forEach(q => (q.tx || q.send).call(q, { t: 'in', n: 10 })); await until(() => c[0].S.phase === 'res'); [c[0], x.c, y.c].forEach(q => (q.tx || q.send).call(q, { t: 'next' })); await until(() => c[0].S.phase !== 'res');
  }
  E.sort((a, b) => a - b); late.sort((a, b) => a - b); const r = Math.max(...rest), p50 = E[E.length >> 1], p95 = E[E.length * .95 | 0]; x.c.close(); y.c.close(); bye(c); px.stop(); const s = `ударов ${shots}, толчков ${kicks}, путей ${sent} за ${sec.toFixed(0)} с; отклонение p50 ${p50.toFixed(3)}, p95 ${p95.toFixed(3)}, в покое ${r.toFixed(3)}; путь пришёл через ${(late[late.length >> 1] * 1000).toFixed(0)} мс`; assert(shots > 3 && sent === shots + kicks && p50 < .06 && p95 < .25 && r < .01, s); return s;
});
test('сохранение: PUT/GET, чужой, битый и большой код', async () => {
  const code = Array.from({ length: 12 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join(''), u = BASE + '/api/save/', put = (c, body, h) => fetch(u + c, { method: 'PUT', body, headers: h }); assert.equal((await fetch(u + code)).status, 404);
  const v = { v: 1, id: 'секретный-ключ', coins: 777, own: { c: ['cat'] }, name: 'Мира' }; assert.equal((await put(code, JSON.stringify(v))).status, 200); const g = await fetch(u + code); assert.equal(g.headers.get('cache-control'), 'no-store'); const o = await g.json(); assert.equal(o.coins, 777); assert.equal(o.name, 'Мира'); assert(!('id' in o));
  for (const b of ['{', '1', 'null', '[]', '{}', '"x"', '{"coins":"5","own":{}}']) assert.equal((await put(code, b)).status, 400, b); assert.equal((await put(code, JSON.stringify({ ...v, x: 'ы'.repeat(7000) }))).status, 413); const big = new ReadableStream({ start(k) { for (let i = 0; i < 50; i++) k.enqueue(new Uint8Array(1000).fill(97)); k.close(); } }); assert.equal((await fetch(u + code, { method: 'PUT', body: big, duplex: 'half' })).status, 413);
  for (const c of ['short', code.toLowerCase(), code + 'A', '..%2f..%2fnew', code.slice(0, 11) + '%00']) assert.equal((await fetch(u + c)).status, 404); assert.equal((await fetch(u + code, { method: 'DELETE' })).status, 405); assert.equal((await fetch(u + code).then(r => r.json())).coins, 777); assert.equal((await fetch(BASE + '/api/new')).status, 405); assert.equal((await fetch(BASE + '/api/nope')).status, 404);
});
test('200 быстрых create', async () => { const t = Date.now(), all = []; for (let i = 0; i < 10; i++) all.push(...await Promise.all(Array.from({ length: 20 }, create))); assert.equal(new Set(all).size, 200, 'коды не повторяются'); assert.equal((await info(all[7])).open, true); return `${Date.now() - t} мс`; });
test('кэш: заголовки и sw.js', async () => {
  const h = async p => (await fetch(BASE + p)).headers; assert.match((await h('/sw.js')).get('cache-control'), /no-store/); assert.match((await h('/')).get('cache-control'), /must-revalidate/); assert.match((await h('/app.js')).get('cache-control'), /must-revalidate/); assert.match((await h('/fonts/rubik-latin-700.woff2')).get('cache-control'), /2592000/);
  // sw.js в песочнице: две выкладки подряд и выключенный интернет
  const store = new Map(), src = await (await fetch(BASE + '/sw.js')).text(), v = src.match(/const V = '([^']+)'/)[1], page = await (await fetch(BASE + '/')).text(); assert(page.includes('/app.js?' + v)); let online = true, ver = v, hits = [];
  const f = async r => { const u = new URL(r.url || r, BASE); if (!online) throw new TypeError('offline'); hits.push(u.pathname + u.search); return new Response(u.pathname + '@' + ver, { status: 200 }); };
  const caches = { open: async n => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n), k = x => { const u = new URL(x.url || x, BASE); return u.pathname + u.search; }; return { match: async x => m.get(k(x))?.clone(), put: async (x, y) => { m.set(k(x), y); }, add: async x => { const r = await f(x); if (!r.ok) throw new Error('add'); m.set(k(x), r); }, addAll: async l => { for (const x of l) m.set(k(x), await f(x)); } }; }, keys: async () => [...store.keys()], delete: async n => store.delete(n) };
  const boot = async s => { const on = {}; vm.runInNewContext(s, { self: { addEventListener: (t, g) => on[t] = g, skipWaiting() { }, clients: { claim() { } } }, caches, fetch: f, URL, Request: class { constructor(u) { this.url = BASE + u; } }, location: { origin: new URL(BASE).origin }, setTimeout, clearTimeout, Promise, Error }); const ev = async t => { let p; on[t]({ waitUntil: x => p = x }); await p; }; await ev('install'); await ev('activate'); return (p, mode = 'no-cors', method = 'GET') => { let r; on.fetch({ request: { url: BASE + p, mode, method, headers: new Headers() }, respondWith: x => r = x }); return r?.then(x => x.text()); }; };
  let get = await boot(src); assert.equal(await get('/?r=1234', 'navigate'), '/@' + v); hits = []; assert.equal(await get('/app.js?' + v), '/app.js@' + v); assert.equal(hits.length, 0); assert.equal(get('/api/new'), undefined); assert.equal(get('/api/save/AAAAAAAAAAAA'), undefined); online = false; assert.equal(await get('/?r=1234', 'navigate'), '/@' + v); assert.equal(await get('/app.js?' + v), '/app.js@' + v); assert.equal(await get('/fonts/rubik-latin-700.woff2'), '/fonts/rubik-latin-700.woff2@' + v); await assert.rejects(get('/нет.js')); online = true; ver = 'v2'; assert.equal(await get('/', 'navigate'), '/@v2', 'новая страница сразу, ещё со старым sw'); assert.equal(await get('/app.js?v2'), '/app.js@v2'); get = await boot(src.replaceAll(v, 'v2')); assert.deepEqual([...store.keys()], ['lunka-v2']); online = false; assert.equal(await get('/', 'navigate'), '/@v2'); assert.equal(await get('/app.js?v2'), '/app.js@v2');
});

// ---------- запуск
let wr = null; const boot = async () => { wr = spawn('npx', ['wrangler', 'dev', '--port', '8805', '--inspector-port', '9305', '--var', 'TEST:1'], { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }); let out = ''; wr.stdout.on('data', d => out += d); wr.stderr.on('data', d => out += d); for (let i = 0; i < 240; i++) { try { if ((await fetch(BASE + '/api/room/1000')).ok) return; } catch { } await sleep(250); } throw new Error('wrangler не поднялся\n' + out.slice(-1500)); };
const kill = async () => { if (!wr) return; const w = wr; wr = null; const gone = new Promise(r => w.on('exit', r)); try { process.kill(-w.pid, 'SIGKILL'); } catch { } await gone; await sleep(300); };
if (own) test('последний: сервер перезапущен посреди лунки, комната поднята с диска', async () => {
  const { code, c } = await party(1), id = rid(), x = real(code, { id }); await until(() => x.S); await start(c); c[0].tx(at(.2, 2)); c[0].tx({ t: 'st', n: 3 }); c[0].tx({ t: 'box', i: 0 }); await until(() => c[0].of('box').length); const iv = setInterval(() => { try { c[0].tx({ t: 'emo', e: 1 }); } catch { } }, 800); await sleep(6500); clearInterval(iv); const S0 = c[0].S, held = c[0].of('box')[0].kind; await kill(); await until(() => !x.c.up); x.c.send({ t: 'in', n: 2 }); await sleep(1000); await boot(); const y = await new Cl(code, { id: c[0].id }).in(); assert.equal(y.S.match, S0.match); assert.equal(y.S.phase, 'play'); assert.equal(y.P.n, 3); assert.deepEqual(y.P.v, [.2, 2, 0]); assert.deepEqual(y.P.held, [held]); assert.equal(y.S.host, y.me); await until(() => x.c.up && x.P.done, 12e3, 'клиент вернулся сам'); assert.equal(x.P.sc[0], 2); y.tx({ t: 'in', n: 4 }); await until(() => y.S.phase === 'res', 4000, 'таймеры живы после подъёма'); x.c.close(); bye([y]);
});
let ok = 0, bad = 0; const run = async ([n, f]) => { const t = Date.now(); try { const r = await f(); ok++; console.log('да ', n, `(${((Date.now() - t) / 1000).toFixed(1)} с)`, r || ''); } catch (e) { bad++; console.log('НЕТ', n, '\n    ', e?.stack?.split('\n').slice(0, 4).join('\n     ')); } };
process.on('exit', () => { if (wr) try { process.kill(-wr.pid, 'SIGKILL'); } catch { } }); process.on('SIGINT', () => process.exit(1));
if (own) { if (!fs.existsSync(root + 'dist/index.html')) throw new Error('сначала node build.mjs'); await boot(); }
await fill();
const list = T.filter(([n]) => n.includes(only)), slow = /таймауты|30 с|пустая|за 15 с|плохой ключ/, last = /последний|движение|часы|200/;
await Promise.all([Promise.all(list.filter(([n]) => slow.test(n)).map(run)), (async () => { for (const t of list.filter(([n]) => !slow.test(n) && !last.test(n))) await run(t); })()]); for (const t of list.filter(([n]) => last.test(n))) await run(t);
await kill(); console.log(`СЕТЬ: ${ok} из ${ok + bad}`); process.exit(bad ? 1 : 0);
