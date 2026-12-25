// Связь с комнатой. OnlineConn: сервер. LocalConn: тот же код правил прямо в телефоне, с ботами.
import { Room, JESTS } from '../shared/room.js';
import { MAPS } from '../shared/maps.js';
import * as P from '../shared/physics.js';
import { VER } from '../shared/proto.js';
import { CHARS, BALLS, HATS, TRAILS } from './catalog.js';
const PLAY_PING = 2500, IDLE_PING = 5000, PONG_WAIT = 3000, WAKE_WAIT = 1500, DIAL_WAIT = 6000, GIVE_UP = 160e3;
const CODES = { 4001: 'dup', 4003: 'full', 4004: 'none', 4005: 'idle', 4010: 'ver', 4011: 'auth' };

export class OnlineConn {
  constructor(code, hello, on) {
    Object.assign(this, { code, hello, on, online: true, me: null, off: 0, want: 0, sync: false, rtt: 0, sam: [], seq: 0, tries: 0, up: true, downAt: performance.now(), S: null, last: {} });
    this.tab = Math.random().toString(36).slice(2, 12); this.slewAt = this.loopAt = performance.now();
    this.vis = () => { if (!document.hidden) this.wake(); }; this.net = () => this.wake();
    document.addEventListener('visibilitychange', this.vis); addEventListener('pageshow', this.net); addEventListener('online', this.net); navigator.connection?.addEventListener?.('change', this.net);
    this.iv = setInterval(() => this.loop(), 500); this.open();
  }
  // ---------- соединение
  forget() { const w = this.ws; this.ws = null; if (!w) return; w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { } }
  open() {
    if (this.dead) return; clearTimeout(this.rt); this.rt = 0; this.forget(); this.ready = false; this.pingAt = 0; this.dialAt = this.seen = performance.now();
    let ws; try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/room/' + this.code); } catch { return this.lost(); }
    this.ws = ws;
    ws.onopen = () => { this.seen = performance.now(); this.sam = []; this.raw({ t: 'hi', ...this.hello(), ver: VER, tab: this.tab, seq: ++this.seq }); for (let i = 0; i < 4; i++) setTimeout(() => { if (ws === this.ws) this.ping(); }, i * 180); };
    ws.onmessage = e => { this.seen = performance.now(); let m; try { m = JSON.parse(e.data); } catch { return; } this.recv(m); };
    ws.onclose = e => { const c = CODES[e.code]; if (c) return this.fail(c); this.lost(); };
  }
  lost() {
    if (this.dead) return; this.forget(); this.ready = false; const n = performance.now(); if (this.up) { this.up = false; this.downAt = n; this.on({ t: 'link', up: false }); } if (this.dead) return;
    if (n - this.downAt > GIVE_UP) return this.fail('lost');
    clearTimeout(this.rt); this.rt = setTimeout(() => this.open(), Math.min(3000, 120 + 450 * this.tries++) * (.8 + Math.random() * .4));
  }
  fail(e) { if (this.dead) return; this.shut(); this.on({ t: 'err', e }); }
  // Вернулись в игру, сменилась сеть: сокет мог умереть молча, проверяем сразу
  wake() {
    if (this.dead) return; const n = performance.now(); this.loopAt = n; if (!this.up) this.downAt = n;
    if (!this.ws) { this.tries = 0; return this.open(); }
    if (this.ws.readyState === 1) { this.ping(); this.pingAt = n; this.waitTo = n + WAKE_WAIT; } else if (this.ws.readyState > 1 || n - this.dialAt > 2000) this.open();
  }
  loop() {
    const n = performance.now(), gap = n - this.loopAt; this.loopAt = n; if (this.dead || !this.ws) return; if (gap > 3000) return this.wake(); // страница спала
    if (this.ws.readyState === 0) { if (n - this.dialAt > DIAL_WAIT) this.lost(); return; }
    if (this.ws.readyState > 1) return this.lost();
    if (this.pingAt) { if (n > this.waitTo) { if (this.seen > this.pingAt) this.pingAt = 0; else this.lost(); } return; }
    if (n - this.lastPing > (this.S?.phase === 'play' ? PLAY_PING : IDLE_PING)) this.ping();
  }
  ping() { const n = performance.now(); this.lastPing = n; if (!this.pingAt) { this.pingAt = n; this.waitTo = n + PONG_WAIT; } this.raw({ t: 'ping', c: n }); }
  raw(m) { if (this.ws?.readyState === 1) { try { this.ws.send(JSON.stringify(m)); return true; } catch { } } return false; }
  // ---------- часы: сдвиг берётся из самого быстрого обмена, поправка подмешивается плавно, чтобы мяч и препятствия не прыгали
  pong(m) {
    const n = performance.now(), rtt = n - m.c; this.pingAt = 0; if (!(rtt >= 0)) return; this.rtt = rtt;
    this.sam.push({ at: n, rtt, o: m.s + rtt / 2 - Date.now() }); if (this.sam.length > 12) this.sam.shift();
    let b = null, bs = 1e9; for (const s of this.sam) { const k = s.rtt + (n - s.at) / 1000; if (k < bs) { bs = k; b = s; } } this.want = b.o;
    if (!this.sync || this.S?.phase !== 'play' || Math.abs(this.want - this.off) > 1000) this.off = this.want; this.sync = true;
  }
  now() { const n = performance.now(), d = (n - this.slewAt) * .05, e = this.want - this.off; this.slewAt = n; if (e) this.off += Math.abs(e) <= d ? e : Math.sign(e) * d; return Date.now() + this.off; }
  // ---------- приём
  recv(m) {
    if (m.t === 'pong') return this.pong(m);
    if (m.t === 'err') return this.fail(m.e);
    if (m.t === 'you') { this.me = m.id; return; }
    if (m.t === 'state') {
      if (!this.sync) this.off = this.want = m.now - Date.now(); const key = m.match + ':' + m.i, fresh = !this.ready; if (key !== this.key) { this.key = key; this.last = {}; } this.S = m;
      this.ready = true; this.tries = 0; if (!this.up) { this.up = true; this.on({ t: 'link', up: true }); } this.on(m); if (fresh && !this.dead) this.resend(m); return;
    }
    this.on(m);
  }
  update() { }
  // ---------- отправка
  send(m) {
    if (this.dead) return; if (this.key && ['p', 'st', 'in', 'box', 'use', 'bump', 'next'].includes(m.t)) m = { ...m, h: this.key };
    if (m.t === 'p' || m.t === 'st' || m.t === 'in' || m.t === 'next') this.last[m.t] = m; // ждут подтверждения на случай обрыва
    if (this.ready) { this.raw(m); if ((m.t === 'st' || m.t === 'in') && !this.pingAt) this.ping(); } // ответ на пинг заодно подтверждает удар
  }
  // После возвращения: сервер прислал, что он знает; чего не хватает, досылаем. Повтор безопасен
  resend(S) {
    const me = S.players.find(p => p.id === this.me), { p, st, in: hit } = this.last; if (!me) return; if (p?.h === this.key && !me.done) this.raw(p);
    if (st?.h === this.key && !me.done && (st.n > me.n || st.last)) this.raw(st);
    if (this.last.next?.h === this.key && S.phase === 'res' && !me.ready) this.raw(this.last.next);
    if (hit?.h === this.key && (!me.done || S.phase === 'res')) this.raw(hit);
  }
  // ---------- конец
  shut(bye) {
    if (this.dead) return; if (bye) this.raw({ t: 'bye' }); this.dead = true; clearInterval(this.iv); clearTimeout(this.rt); this.forget();
    document.removeEventListener('visibilitychange', this.vis); removeEventListener('pageshow', this.net); removeEventListener('online', this.net); navigator.connection?.removeEventListener?.('change', this.net);
  }
  close() { this.shut(true); }
}
let seen = []; // недавние карты: в следующем матче с ботами выпадут другие
const NAMES = ['Тимоха', 'Лаки', 'Бублик', 'Санёк', 'Мира', 'Жорик', 'Айка', 'Пельмень', 'Рокки', 'Дана'], pick = a => a[Math.floor(Math.random() * a.length)];
export class LocalConn {
  // skill: 0 лёгкий, 1 средний, 2 сильный
  constructor(hello, on, { bots = 1, skill = 1 } = {}) {
    this.hold = 0; this.stop = false; this.on = on; this.me = 'me'; this.online = false; this.skill = skill; this.q = []; this.bots = []; this.room = new Room({ now: () => this.now(), send: (id, m) => { if (id === 'me') this.q.push(JSON.parse(JSON.stringify(m))); } }); this.room.seen = seen; this.room.join('me', hello());
    const names = [...NAMES].sort(() => Math.random() - .5), cs = [...CHARS].sort(() => Math.random() - .5); for (let i = 0; i < bots; i++) { const id = 'bot' + i; this.room.join(id, { name: names[i], look: { c: cs[i].id, b: Math.random() < .6 ? 'own' : pick(BALLS).id, h: pick(HATS).id, t: pick(TRAILS).id } }, true); this.bots.push({ id, i }); }
    this.room.botPrank = (id, k, until, a = 0) => { const b = this.bots.find(b => b.id === id); if (!b.ball) return; b.ef[k] = until; if (k === 'kick') { const a = Math.random() * 6.28; b.ball.vx += Math.cos(a) * 7; b.ball.vy += Math.sin(a) * 7; b.ball.still = 0; } if (k === 'gust') { b.ball.vx += Math.cos(a) * 2.2; b.ball.vy += Math.sin(a) * 2.2; b.ball.still = 0; } if (k === 'tomato') b.wait = Math.max(b.wait, until - 1000); if (k === 'freeze' && b.ball.z <= 0) b.ball.vx = b.ball.vy = 0; };
    this.room.botBump = (id, m) => { const b = this.bots.find(b => b.id === id); if (b.ball && !(b.ef.freeze > this.now())) { b.ball.vx += m.vx; b.ball.vy += m.vy; b.ball.still = 0; } };
  }
  // Свои часы матча: на паузе и пока телефон свёрнут они стоят
  now() { return Math.floor(Date.now() - this.hold); }
  // Настоящий мяч бота: игра рисует его прямо отсюда
  bot3d(id) { const b = this.bots.find(b => b.id === id); return b?.ball ? b : null; }
  send(m) { this.room.msg('me', m); seen = this.room.seen; }
  close() { this.dead = true; }
  update(dt) {
    if (this.dead) return; const R = this.room, w = Date.now(), gap = w - (this.at || w); this.at = w;
    // Пауза, звонок или другая вкладка: матч с ботами ждёт, лунка не сгорает
    if (this.stop) { this.hold += gap; return; } if (gap > 400) this.hold += gap - 30; const n = this.now(); R.tick();
    if (R.phase === 'play') {
      if (this.key !== R.match + R.i) { this.key = R.match + R.i; const m = R.map; this.C = P.compile(m); this.F = [P.distField(this.C, false), P.distField(this.C, true)]; for (const b of this.bots) Object.assign(b, { ball: P.newBall(m, R.players.find(p => p.id === b.id)?.slot), n: 0, wait: R.t0 + 700 + Math.random() * 1500, plan: null, ef: {}, st: 0, pt: 0, use: R.t0 + (R.set.g === 'chaos' ? 3000 : 5000) + Math.random() * 6000, fun: 0 }); }
      const t = this.clk?.(dt, this.key) ?? (n - R.t0) / 1000; if (t > 0) // часы лунки общие с игрой: боты и препятствия идут вместе
        for (const b of this.bots) this.bot(b, t, dt, n);
    }
    const q = this.q; this.q = []; for (const m of q) this.on(m);
  }
  // Боты сталкиваются и между собой, как с игроком. У старта мячи друг другу не мешают
  knock(b, ice) {
    const A = b.ball, s = this.C.m.s; if (A.z > .4 || Math.hypot(A.x - s[0], A.y - s[1]) < 1) return;
    for (const c of this.bots) { const B = c.ball; if (c === b || !B || B.sunk || B.z > .4) continue; const dx = B.x - A.x, dy = B.y - A.y, r = A.r + B.r, d = Math.hypot(dx, dy); if (d >= r || d < 1e-4 || Math.hypot(B.x - s[0], B.y - s[1]) < 1) continue;
      const nx = dx / d, ny = dy / d, vn = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny; if (!ice) { const o = Math.min(.03, r - d); A.x -= nx * o; A.y -= ny * o; } if (vn < .15) continue;
      const m1 = ice ? 0 : (P.BR / A.r) ** 2, m2 = c.ef.freeze > this.now() ? 0 : (P.BR / B.r) ** 2; if (!(m1 + m2)) continue; const j = 1.84 * vn / (m1 + m2); A.vx -= nx * j * m1; A.vy -= ny * j * m1; B.vx += nx * j * m2; B.vy += ny * j * m2; A.still = B.still = 0; }
  }
  // Бот закончил лунку: изредка шалит, как живой зритель
  fun(b, p, n) {
    if (!b.fun) { b.fun = n + 3000 + Math.random() * 9000; b.mood = Math.random() < .6; return; } if (n < b.fun) return; b.fun = n + 9000 + Math.random() * 9000;
    const l = this.room.players.filter(q => q !== p && q.on && !q.done); if (!l.length) return; const to = pick(l).id; if (b.mood && !p.jest) this.room.msg(b.id, { t: 'use', jest: pick(JESTS), to }); else if (p.held.length && Math.random() < .5) this.room.msg(b.id, { t: 'use', slot: 0, to });
  }
  bot(b, t, dt, n) {
    const p = this.room.players.find(p => p.id === b.id), B = b.ball; if (!p || !B) return; if (p.done) return this.fun(b, p, n); const has = k => b.ef[k] > n; const ec = {}; for (const k in b.ef) ec[k] = b.ef[k] ? (b.ef[k] - this.room.t0) / 1000 : 0; // подлянки действуют на бота так же, как на человека
    b.at = t; if (t - b.st > 1) b.st = t - .1; while (b.st + P.DT <= t && !B.sunk) { b.st += P.DT; b.px = B.x; b.py = B.y; b.pz = B.z; P.drive(B, this.C, b.st, ec, e => { if (e === 'splash' || e === 'ob') b.cut = { t: 0, x: B.x, y: B.y, z: B.z, vx: B.vx, vy: B.vy, vz: B.vz, fall: e === 'ob' }; if (e === 'splash') { b.n++; this.room.msg(b.id, { t: 'st', n: b.n }); b.wait = n + 900; } }); if (B.sunk) break; this.knock(b, ec.freeze > b.st); if (Math.abs(B.x - b.px) + Math.abs(B.y - b.py) > .5) { b.px = B.x; b.py = B.y; } }
    this.C.m.q.forEach((q, i) => { if (B.z < 1 && Math.hypot(B.x - q[0], B.y - q[1]) < B.r + .32 && n >= this.room.boxes[i]) this.room.msg(b.id, { t: 'box', i }); });
    if (B.sunk) { this.room.msg(b.id, { t: 'in', n: Math.max(1, b.n) }); return; }
    if (n > b.use && p.held.length) { b.use = n + (this.room.set.g === 'chaos' ? 3500 : 7000) + Math.random() * 9000; const tg = this.room.players.filter(q => q.id !== b.id && q.on && !q.done); if (tg.length) this.room.msg(b.id, { t: 'use', slot: 0, to: pick(tg).id }); }
    if (!P.isStill(B) || has('freeze')) { b.plan = b.shot = null; if (b.wait < n + 500) b.wait = n + 500 + Math.random() * 900; return; }
    if (b.n >= this.room.max) { this.room.msg(b.id, { t: 'st', n: this.room.max, last: 1 }); return; }
    if (!b.plan) b.plan = P.planShot(B, this.C, this.F[B.alt ? 1 : 0], t + .3, [16, 34, 64][this.skill]);
    const a0 = performance.now(); if (!b.shot) for (let k = 0; k < 2 && (!k || performance.now() - a0 < 1); k++) { // на слабом телефоне бот думает дольше, но кадр не ждёт
      const r = b.plan.next(); if (r.done) { b.shot = r.value; break; } }
    if (b.shot && n > b.wait) { const e = [.2, .085, .03][this.skill], s = b.shot; b.shot = null; b.plan = null; b.n++; P.shoot(B, s.ang + (Math.random() - .5) * e + (has('reverse') && Math.random() < .5 ? Math.PI : 0), s.pow * (1 + (Math.random() - .5) * e * 1.6)); this.room.msg(b.id, { t: 'st', n: b.n }); b.wait = n + 900 + Math.random() * 1600; if (has('reverse')) b.ef.reverse = 0; if (has('luck')) { b.ef.luck = 0; b.ef.magnet = n + 5000; } }
  }
}
export async function newRoom() { const r = await fetch('/api/new', { method: 'POST' }); if (!r.ok) throw 0; return (await r.json()).code; }
export { MAPS };
