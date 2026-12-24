// Связь с комнатой. OnlineConn: сервер. LocalConn: тот же код правил прямо в телефоне, с ботами.
import { Room, MAXSTROKES, running } from '../shared/room.js';
import { MAPS } from '../shared/maps.js';
import * as P from '../shared/physics.js';
import { VER } from '../shared/proto.js';
import { CHARS, BALLS, HATS, TRAILS } from './catalog.js';
const PLAY_PING = 2500, IDLE_PING = 5000, PONG_WAIT = 3000, WAKE_WAIT = 1500, DIAL_WAIT = 6000, GIVE_UP = 160e3;
const CODES = { 4001: 'dup', 4003: 'full', 4004: 'none', 4005: 'idle', 4010: 'ver' };
const compiled = new WeakMap(), course = m => { let C = compiled.get(m); if (!C) compiled.set(m, C = P.compile(m)); return C; };

// Чужие мячи катятся по той же физике, что и свой: по сети идёт удар, а дальше только поправки, когда расчёт
// разошёлся с настоящим мячом. Отправитель держит у себя такую же «тень» и знает, что сейчас видят другие.
class Shadow {
  constructor(v, t) { this.b = P.newBall({ s: [0, 0] }); this.set(v, t); }
  set(v, t) { const b = this.b, [x, y, z, vx, vy] = v; if (Math.hypot(vx, vy) > Math.hypot(b.vx, b.vy) + 1 || this.t === undefined) { b.lx = x; b.ly = y; } Object.assign(b, { x, y, z, vx, vy, vz: 0, sunk: false, still: vx || vy || z ? 0 : 1 }); this.t = t; }
  run(C, t, ef, now) {
    const b = this.b, on = k => ef?.[k] > now; b.cube = on('cube'); b.alt = on('shift'); b.r = on('giant') ? .5 : P.BR; b.magnet = on('magnet');
    if (t - this.t > 5) this.t = t - 5; while (this.t + P.DT <= t && !b.sunk) { this.t += P.DT; if (!on('freeze') || b.z > 0) P.step(b, C, this.t); } if (b.sunk) this.t = t;
  }
  get v() { const b = this.b; return [b.x, b.y, b.z, b.vx, b.vy]; }
}

export class OnlineConn {
  constructor(code, hello, on) {
    Object.assign(this, { code, hello, on, online: true, me: null, off: 0, want: 0, sync: false, rtt: 0, sam: [], seq: 0, tries: 0, up: true, downAt: performance.now(), S: null, last: {}, others: new Map(), ef: {}, mine: null });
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
      if (!this.sync) this.off = this.want = m.now - Date.now(); const key = m.match + ':' + m.i, fresh = !this.ready; if (key !== this.key || m.phase !== 'play') { this.others.clear(); this.mine = null; } if (key !== this.key) { this.ef = {}; this.key = key; for (const p of m.players) this.ef[p.id] = Object.fromEntries(running(p.im, m.now)); } this.S = m;
      this.ready = true; this.tries = 0; if (!this.up) { this.up = true; this.on({ t: 'link', up: true }); } if (fresh) { this.mine = null; this.resend(m); }
      // Пока нас не было, чужие мячи могли откатиться и лечь: лежащий мяч сам о себе уже не напомнит
      if (fresh && m.phase === 'play') { this.on(m); for (const p of m.players) if (p.v && p.on && !p.done && p.id !== this.me && !this.dead) { const q = { t: 'p', id: p.id, v: p.v }; this.took(q); this.on(q); } return; }
    } else if (m.t === 'p') { this.took(m); }
    else if (m.t === 'in') this.others.delete(m.id);
    else if (m.t === 'prank') for (const id of m.to) (this.ef[id] ||= {})[m.kind] = m.until;
    this.on(m);
  }
  took(m) { const s = this.others.get(m.id), t = this.time(); if (s) s.set(m.v, t); else this.others.set(m.id, new Shadow(m.v, t)); }
  time() { return (this.now() - (this.S?.t0 || 0)) / 1000; }
  get C() { const m = this.S && MAPS[this.S.list[this.S.i]]; return m && course(m); }
  // Каждый кадр: катим чужие мячи между сообщениями
  update() {
    if (this.dead || this.S?.phase !== 'play' || !this.others.size) return; const C = this.C, t = this.time(), n = this.now();
    for (const [id, s] of this.others) { const b = s.b; if (b.sunk || (P.isStill(b) && !b.vx && !b.vy && b.still > 1.2)) { s.t = t; continue; } s.run(C, t, this.ef[id], n); this.on({ t: 'p', id, v: s.v }); if (this.dead) return; }
  }
  // ---------- отправка
  send(m) {
    if (this.dead) return; if (m.t === 'p') { this.move(m.v); return; }
    if (this.key && ['st', 'in', 'box', 'use', 'bump', 'next'].includes(m.t)) m = { ...m, h: this.key };
    if (m.t === 'st' || m.t === 'in') this.last[m.t] = m; // ждут подтверждения на случай обрыва
    if (this.ready) { this.raw(m); if ((m.t === 'st' || m.t === 'in') && !this.pingAt) this.ping(); } // ответ на пинг заодно подтверждает удар
  }
  // После возвращения: сервер прислал, что он знает; чего не хватает, досылаем. Повтор безопасен
  resend(S) {
    const me = S.players.find(p => p.id === this.me), { st, in: hit } = this.last; if (!me) return;
    if (st?.h === this.key && !me.done && (st.n > me.n || st.last)) this.raw(st);
    if (hit?.h === this.key && (!me.done || S.phase === 'res')) this.raw(hit);
  }
  move(v) {
    if (!this.ready || this.S.phase !== 'play') return; const n = performance.now(), t = this.time(), s = this.mine, rest = !v[3] && !v[4] && v[2] <= 0;
    let go = !s; if (s) {
      s.run(this.C, t, this.ef[this.me], this.now()); const b = s.b, e = Math.hypot(b.x - v[0], b.y - v[1]), sp = Math.hypot(v[3], v[4]);
      if (rest) go = !s.rest || e > .01; else go = s.rest || b.sunk || v[2] > .02 || e > .07 + Math.max(sp, P.speed(b)) * P.DT * 1.5 || n - s.at > 1000;
    }
    if (!go) return; v = v.map(x => Math.round(x * 1000) / 1000); if (!this.raw({ t: 'p', v, h: this.key })) return;
    if (s) s.set(v, t); else this.mine = new Shadow(v, t); this.mine.rest = rest; this.mine.at = n;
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
    this.on = on; this.me = 'me'; this.online = false; this.skill = skill; this.q = []; this.bots = []; this.room = new Room({ send: (id, m) => { if (id === 'me') this.q.push(JSON.parse(JSON.stringify(m))); } }); this.room.seen = seen; this.room.join('me', hello());
    const names = [...NAMES].sort(() => Math.random() - .5), cs = [...CHARS].sort(() => Math.random() - .5); for (let i = 0; i < bots; i++) { const id = 'bot' + i; this.room.join(id, { name: names[i], look: { c: cs[i].id, b: Math.random() < .6 ? 'own' : pick(BALLS).id, h: pick(HATS).id, t: pick(TRAILS).id } }, true); this.bots.push({ id, i }); }
    this.room.botPrank = (id, k, until) => { const b = this.bots.find(b => b.id === id); if (!b.ball) return; b.ef[k] = until; if (k === 'kick') { const a = Math.random() * 6.28; b.ball.vx += Math.cos(a) * 7; b.ball.vy += Math.sin(a) * 7; b.ball.still = 0; } if (k === 'freeze' && b.ball.z <= 0) b.ball.vx = b.ball.vy = 0; };
    this.room.botBump = (id, m) => { const b = this.bots.find(b => b.id === id); if (b.ball && !(b.ef.freeze > this.now())) { b.ball.vx += m.vx; b.ball.vy += m.vy; b.ball.still = 0; } };
  }
  now() { return Date.now(); }
  send(m) { this.room.msg('me', m); seen = this.room.seen; }
  close() { this.dead = true; }
  update(dt) {
    if (this.dead) return; const R = this.room, n = this.now(), gap = n - (this.at || n); this.at = n;
    // Звонок или другая вкладка: матч с ботами ждёт, лунка не сгорает
    if (gap > 2000) { if (R.end) R.end += gap; if (R.closeAt) R.closeAt += gap; R.sync(); } R.tick();
    if (R.phase === 'play') {
      if (this.key !== R.match + R.i) { this.key = R.match + R.i; const m = R.map; this.C = P.compile(m); this.F = [P.distField(this.C, false), P.distField(this.C, true)]; for (const b of this.bots) Object.assign(b, { ball: P.newBall(m, R.players.find(p => p.id === b.id)?.slot), n: 0, wait: R.t0 + 700 + Math.random() * 1500, plan: null, ef: {}, st: 0, pt: 0, use: n + 9000 + Math.random() * 6000 }); }
      const t = (n - R.t0) / 1000; if (t > 0) for (const b of this.bots) this.bot(b, t, dt, n);
    }
    const q = this.q; this.q = []; for (const m of q) this.on(m);
  }
  bot(b, t, dt, n) {
    const p = this.room.players.find(p => p.id === b.id), B = b.ball; if (!p || p.done || !B) return; const has = k => b.ef[k] > n; B.cube = has('cube'); B.alt = has('shift'); B.r = has('giant') ? .5 : P.BR; B.magnet = has('magnet');
    b.st = Math.max(b.st, t - .25); while (b.st + P.DT <= t && !B.sunk) { b.st += P.DT; P.step(B, this.C, b.st, e => { if (e === 'splash') { b.n++; this.room.msg(b.id, { t: 'st', n: b.n }); b.wait = n + 900; } }); }
    this.C.m.q.forEach((q, i) => { if (B.z < 1 && Math.hypot(B.x - q[0], B.y - q[1]) < B.r + .32 && n >= this.room.boxes[i]) this.room.msg(b.id, { t: 'box', i }); });
    if (n - b.pt > 70) { b.pt = n; this.room.msg(b.id, { t: 'p', v: [B.x, B.y, B.z, B.vx, B.vy] }); }
    if (B.sunk) { this.room.msg(b.id, { t: 'in', n: Math.max(1, b.n) }); return; }
    if (n > b.use && p.held.length) { b.use = n + 7000 + Math.random() * 9000; const tg = this.room.players.filter(q => q.id !== b.id && q.on && !q.done); if (tg.length) this.room.msg(b.id, { t: 'use', slot: 0, to: pick(tg).id }); }
    if (!P.isStill(B) || has('freeze')) { b.plan = b.shot = null; if (b.wait < n + 500) b.wait = n + 500 + Math.random() * 900; return; }
    if (b.n >= MAXSTROKES) { this.room.msg(b.id, { t: 'st', n: MAXSTROKES, last: 1 }); return; }
    if (!b.plan) b.plan = P.planShot(B, this.C, this.F[B.alt ? 1 : 0], t + .3, [16, 34, 64][this.skill]);
    if (!b.shot) for (let k = 0; k < 2; k++) { const r = b.plan.next(); if (r.done) { b.shot = r.value; break; } }
    if (b.shot && n > b.wait) { const e = [.2, .085, .03][this.skill], s = b.shot; b.shot = null; b.plan = null; b.n++; P.shoot(B, s.ang + (Math.random() - .5) * e + (has('reverse') && Math.random() < .5 ? Math.PI : 0), s.pow * (1 + (Math.random() - .5) * e * 1.6)); this.room.msg(b.id, { t: 'st', n: b.n }); b.wait = n + 900 + Math.random() * 1600; if (has('reverse')) b.ef.reverse = 0; }
  }
}
export async function newRoom() { const r = await fetch('/api/new', { method: 'POST' }); if (!r.ok) throw 0; return (await r.json()).code; }
export { MAPS };
