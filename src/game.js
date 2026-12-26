// Игра на лунке: свой мяч, чужие мячи, прицел, камера, подлянки.
import { store } from './store.js';
import { T, Particles, gfx } from './kit.js';
import { buildHole, holeSteps, THEME } from './world.js';
import { BallModel } from './chars.js';
import * as P from '../shared/physics.js';
import { predict, predictor, encode, Track } from '../shared/track.js';
import { MAPS } from '../shared/maps.js';
import { MAXSTROKES, RACE_MAX, running, GOOD } from '../shared/room.js';
import { racing } from '../shared/modes.js';
import { find, SLOT } from './catalog.js';
import { sfx, buzz, setWorld } from './audio.js';
const BLOB = new T.CircleGeometry(1.02, 28).rotateX(-Math.PI / 2); BLOB.userData.keep = true;
const N = 16, DEAD = 14, CURVE = 1.45, FAR = 1.366, OUT = .2, IN = .5, FALL = .45, SQ = .3; // DEAD: отмена удара, px; FAR: камера дальше, а угол уже, поэтому шары у края кадра остаются круглыми; OUT, IN: исчез и появился после воды
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, half = () => .5, none = () => { };
const WARM = new T.Color('#ffd24a'), HOT = new T.Color('#ff5a5f'), INK = { winter: '#17477a', candy: '#7d2350' };
export class Game {
  constructor(view, ui) {
    this.v = view; this.ui = ui; this.g = new T.Group(); view.scene.add(this.g); this.fx = new Particles(view.scene); this.balls = new Map(); this.on = false; this.zoom = 1; this.pan = [0, 0];
    this.dots = new T.InstancedMesh(new T.CylinderGeometry(1, 1, .02, 16), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthWrite: false }), N); this.dots.userData.shared = true; this.dots.frustumCulled = false; this.dots.visible = false; view.scene.add(this.dots);
    this.pull = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .85, depthWrite: false })); this.pull.visible = false; view.scene.add(this.pull);
    this.d = new T.Object3D(); this.pt = new Map(); this.ev = (e, k, o) => this.event(e, k, o); this.ink = new T.Color('#fff'); this.pv = {}; this.he = { ball: null, now: 0, boxOff: i => this.nowMs < (this.boxes?.[i] || 0) };
    // Звонок, шторка, другая вкладка: палец уже не вернётся, поэтому прицел сбрасываем без удара
    addEventListener('blur', () => this.drop()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
  }
  attach(conn) { this.conn = conn; this.S = null; conn.clk = (dt, k) => { if (!this.on || this.key.replace(':', '') !== k) return null; this.ticked = true; return this.clock(dt, (conn.now() - this.t0) / 1000); }; }
  detach() { this.stop(); this.want = null; this.v.first = this.v.later = null; this.pre?.hole.dispose(); this.pre = null; this.conn = null; this.S = null; }
  drop() { this.aim = this.panS = this.pz = null; this.pt.clear(); }
  stop() { this.on = this.v.hot = false; this.v.keep(); this.hole?.dispose(); this.hole = null; for (const b of this.balls.values()) b.m.dispose(); this.balls.clear(); this.dots.visible = this.pull.visible = false; this.key = ''; this.drop(); }
  get me() { return this.S?.players.find(p => p.id === this.conn?.me); }
  get max() { return racing(this.S?.set.g) ? RACE_MAX : MAXSTROKES; }
  get quiz() { return this.S?.set.g === 'quiz'; } // в «Гонке» удары не считаются
  get lag() { return clamp((this.conn.rtt || 0) / 1000, 0, .25); }
  state(s) {
    this.S = s; if (s.phase !== 'play' && s.phase !== 'res') { if (this.on) this.stop(); return; }
    const key = s.match + ':' + s.i; if (key !== this.key) this.begin(s, key);
    this.boxes = s.boxes; for (const p of s.players) this.ball(p); for (const [id, b] of this.balls) if (!s.players.some(p => p.id === id && p.on)) { b.m.dispose(); this.balls.delete(id); }
    const me = this.me; if (me) { if (me.n > this.n) this.n = me.n; if (me.done && !this.done) { this.done = true; this.sunkAt = performance.now(); this.b.vx = this.b.vy = 0; } }
    if (s.phase !== 'play' || this.done) this.drop();
  }
  begin(s, key) {
    this.stop(); this.key = key; this.on = true; const m = this.map = MAPS[s.list[s.i]]; const pre = this.pre?.m === m ? this.pre : null; if (!pre) this.pre?.hole.dispose(); this.pre = null; this.resAt = 0; this.C = pre?.C || this.pw?.m === m && this.pw.g && this.pw.C || P.compiled(m); this.CS = { ...this.C, Z: [], movers: [], portals: [] }; this.hole = pre?.hole || (this.pw?.m === m && this.pw.g ? (this.steps(this.pw, 1e9), this.pw.hole) : buildHole(m, this.C)); this.pw = null; this.g.add(this.hole.root); this.v.theme(m.world); this.v.light(this.C.box); setWorld(m.world); this.ink.set(INK[m.world] || '#fff'); this.dots.material.color.copy(this.ink); // на светлом поле белый прицел не виден
    const b = this.b = P.newBall(m, this.me?.slot), me = this.me; this.n = 0; if (me?.v && me.n > 0 && !me.done && P.inPoly(this.C.floor, me.v[0], me.v[1])) { this.n = me.n; b.lock = true; if (!this.C.Z.some(z => z.t === 'water' && P.segDist(z.c[0], z.c[1], z.c[2], z.c[3], me.v[0], me.v[1])[0] < z.c[4])) { b.x = b.lx = me.v[0]; b.y = b.ly = me.v[1]; } } // обновили страницу, пока мяч летел над водой: начинаем со старта, иначе он тонул бы без конца
    this.done = false; this.ef = {}; this.ec = {}; this.st = 0; b.rs = 1 + Math.floor(Math.random() * 1e6); this.pl = { raw: [b.x, b.y, 0], n: 0, i: 0 }; this.job = null; this.plAt = 0; for (let k = 0; k < 3; k++) { const w = { ...b }; P.shoot(w, k * 2 + 1, .7); encode(predict(w, this.C, 1, {})); } // разогрев: первый удар считается так же быстро, как остальные
     this.re = null; this.v.fov = 26; this.over = false; this.pan = [0, 0]; this.panAt = 0; this.pb = { x: b.x, y: b.y, z: 0 }; this.bcd = {}; this.asked = {}; this.spec = 0; this.sunkAt = 0; this.cnt = 9; this.lastAlt = false; this.t0 = s.t0;
    this.T = (this.conn.now() - this.t0) / 1000; this.st = Math.max(0, this.T); this.adt = 1 / 60; for (const p of s.players) { this.ball(p); if (p === me && !me.done) for (const [k, t] of running(p.im, this.conn.now())) { this.ef[k] = t; if (k === 'ink') this.ui.ink(t - this.conn.now()); } } this.cam(1, true); for (const p of s.players) this.ui.av(p); this.v.warm();
  }
  // Первую лунку матча собираем ещё в комнате или на экране настроек, по шагу за кадр, поэтому матч начинается сразу
  preload(id) { if (this.want === id) return; this.want = id; this.wantAt = performance.now(); }
  idle() {
    const id = this.want; if (id == null || this.on || performance.now() - this.wantAt < 350) return; const m = MAPS[id]; if (!m || this.pre?.m === m) return; if (this.pre) { this.pre.hole.dispose(); this.pre = null; this.v.first = this.v.later = null; }
    const w = this.pw; if (!w || w.m !== m) { this.pw = { m, C: P.compiled(m) }; return; } if (!this.steps(w, 5)) return; this.pre = { m, C: w.C, hole: w.hole }; this.pw = null; this.v.soon(this.pre.hole.root);
  }
  // Несколько миллисекунд сборки за кадр
  steps(w, ms) { w.g ||= holeSteps(w.m, w.C); const e = performance.now() + ms; let r; do r = w.g.next(); while (!r.done && performance.now() < e); if (r.done) w.hole = r.value; return r.done; }
  // Следующую лунку собираем, пока открыта таблица: на старте лунки нет рывка
  prep() {
    const s = this.S, n = performance.now(); if (s.phase !== 'res' || this.pre || s.last || s.i + 1 >= s.list.length) return; if (!this.resAt) this.resAt = n; if (n - this.resAt < 700) return;
    const w = this.pw; if (!w || w.i !== s.i) { const m = MAPS[s.list[s.i + 1]]; this.pw = { i: s.i, m, C: P.compiled(m) }; return; } // по шагу за кадр
    if (!this.steps(w, 5)) return; this.pre = { m: w.m, C: w.C, hole: w.hole }; this.pw = null; this.warmPre = true; this.v.settle();
  }
  ball(p) {
    let b = this.balls.get(p.id); if (!p.on && !b) return; const lk = JSON.stringify(p.look), mine = p.id === this.conn.me;
    if (!b) {
      const s = P.startPos(this.map, p.slot), m = new BallModel(p.look), sim = P.newBall(this.map, p.slot);
      b = { m, x: s[0], y: s[1], z: 0, vx: 0, vy: 0, px: s[0], py: s[1], ef: Object.fromEntries(running(p.im, this.conn.now())), lk, sc: P.BR, seen: false, s: sim, sp: { rx: 0, ry: 0 }, ox: 0, oy: 0, tk: null, nx: [], late: null, tau: 0, hold: 0, re: null, tr: 0, sa: 0, trail: find('t', p.look?.t) }; m.root.scale.setScalar(P.BR * 1.06);
      const r = new T.Mesh(new T.RingGeometry(1.05, 1.3, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: SLOT[p.slot], transparent: true, opacity: .85, depthWrite: false })); r.renderOrder = 2; b.ring = r; b.rg = new T.Group(); b.rg.add(r); b.blob = new T.Mesh(BLOB, new T.MeshBasicMaterial({ color: '#1b1030', transparent: true, opacity: .3, depthWrite: false })); b.blob.position.set(.3, -.004, -.18); b.rg.add(b.blob); /* простая тень для «Быстро» */ m.root.add(b.rg); this.g.add(m.root); m.iced(); this.balls.set(p.id, b);
    } else if (b.lk !== lk) { b.lk = lk; b.ready = false; b.m.setLook(p.look); b.m.root.add(b.rg); b.trail = find('t', p.look?.t); }
    // Сервер помнит, где закончится путь каждого мяча. Не сошлось с моим: пока меня не было, сообщение потерялось
    if (!mine && p.v && this.conn.online && !(b.hold > this.conn.now())) { const l = b.late || b.nx.at(-1) || b.tk, x = l ? l.x[l.n - 1] : b.s.x, y = l ? l.y[l.n - 1] : b.s.y; if (!b.seen || Math.hypot(x - p.v[0], y - p.v[1]) > .03) this.put(b, p.v[0], p.v[1]); }
    if (p.done && !b.done) { b.done = true; if (b.tk && b.tau < b.tk.end && !mine) { if (!b.in) { b.in = b.tk.sunk || !!b.nx.at(-1)?.sunk; b.inAt = performance.now(); } b.fin = !b.in; } else if (!b.in) b.out = this.S.phase === 'play'; } // мяч ещё катится к лунке: исчезнет, когда докатится
    if (!p.done) { b.done = b.in = b.fin = false; if (!b.tk?.sunk) b.out = false; } b.p = p;
  }
  put(b, x, y) { const s = b.s, dx = b.x - x, dy = b.y - y, near = b.seen && Math.hypot(dx, dy) < 1.5; if (b.seen && !near && !(b.re?.t < OUT)) b.re = { t: 0, x: b.x, y: b.y }; b.ox = near ? dx : 0; b.oy = near ? dy : 0; b.tk = b.late = null; b.nx.length = 0; b.hold = 0; s.x = x; s.y = y; s.z = s.vx = s.vy = s.vz = 0; if (!b.seen) { b.x = b.px = x; b.y = b.py = y; } b.seen = true; }
  msg(m) {
    if (!this.on) return; const b = this.balls.get(m.id), me = this.conn.me;
    if (m.t === 'p' && b) { if (m.h && m.h !== this.key) return; if (m.id !== me) this.net(b, m); }
    else if (m.t === 'st') { const p = this.S.players.find(p => p.id === m.id); if (p) p.n = m.n; }
    else if (m.t === 'in' && m.id !== me) { if (b) { b.in = true; b.inAt = performance.now(); } }
    else if (m.t === 'bump') {
      // Если это же столкновение уже посчитано у меня, второй раз не толкаем
      if (!this.has('freeze') && !this.done && this.conn.now() - (this.bcd[m.id] || 0) > 150 + this.lag * 1000) { P.kick(this.b, m.vx, m.vy); this.bcd[m.id] = this.conn.now(); sfx('wall', 6); buzz(20); const q = this.balls.get(me); if (q) q.m.sq = .5; }
    }
    else if (m.t === 'box') { this.boxes[m.i] = m.until; const q = this.map.q[m.i]; this.fx.burst(q[0], .6, -q[1], 12, ['#ffcf3f', '#fff'], { s: .08 }); if (m.id === me) { if (this.quiz) this.me.held = m.held; else if (m.kind) { this.me.held.push(m.kind); sfx('box'); buzz(15); this.ui.held(this.me.held, true); } } if (m.q) this.ui.quiz.loot(m); }
    else if (m.t === 'mirror') { const f = this.S.players.find(p => p.id === m.from), q = this.balls.get(m.to); if (f) f.held = m.held; if (m.from === me) this.ui.held(m.held); if (m.to === me) this.ef.mirror = 0; if (q) { q.ef.mirror = 0; q.m.sq = .6; this.fx.burst(q.x, .5, -q.y, 18, ['#fff', '#bfe9ff', '#ffd24a'], { s: .08, up: 3 }); } sfx('luck'); this.ui.mirror(m, this.S, me); }
    else if (m.t === 'prank') {
      const fp = this.S.players.find(p => p.id === m.from); if (fp) { fp.held = m.held; if (m.jest) fp.jest = true; } if (m.from === me) this.ui.held(m.held);
      for (const id of m.to) { const q = this.balls.get(id); if (q) { q.ef[m.kind] = m.until; q.m.sq = .8; this.fx.burst(q.x, .5, -q.y, 14, ['#fff', '#ffd24a', '#9b6bff'], { s: .07 }); } if (id === me && !this.done) { this.ef[m.kind] = m.until; const b = this.b; if (m.kind === 'freeze') { if (b.z <= 0) b.vx = b.vy = 0; this.aim = null; } if (m.kind === 'kick') { const a = Math.random() * 6.283; P.kick(b, Math.cos(a) * 7, Math.sin(a) * 7); } if (m.kind === 'gust') this.gust(m.a); if (!GOOD.includes(m.kind)) buzz([30, 40, 30]); } }
      sfx(['freeze', 'tomato', 'gust', 'luck'].includes(m.kind) ? m.kind : GOOD.includes(m.kind) ? 'luck' : m.kind === 'soap' ? 'lip' : 'prank'); this.ui.prank(m, this.S, me);
    }
  }
  // Чужой мяч проигрывает записанный путь. Пока сообщение шло, время ушло вперёд: запись догоняет чуть быстрее, без прыжков.
  net(q, m) {
    const tk = new Track(m.T / 1000, m.k, m.s), now = this.conn.now(); if (q.in && !q.tk) return; if (q.out && !q.in) { q.out = false; q.sa = 0; }
    if (q.hold > now && tk.T0 < q.bumpT) { q.late = tk; return; } // отправлено до того, как соперник узнал о моём толчке
    q.hold = 0; q.late = null; const busy = q.tk && q.tau < q.tk.end; if (!busy) { this.play(q, tk, Math.min(tk.T0, this.T)); return; }
    if (tk.T0 > q.tau) { while (q.nx.length && q.nx.at(-1).T0 >= tk.T0) q.nx.pop(); q.nx.push(tk); } else this.join(q, tk);
  }
  join(q, tk) { q.nx.length = 0; this.play(q, tk, tk.near(q.tau, q.s.x + q.ox, q.s.y + q.oy)); }
  // from: момент, в котором старый путь переходит в новый (по умолчанию прямо сейчас)
  play(q, tk, t, from = t) { const s = q.s, x = s.x + q.ox, y = s.y + q.oy; q.tk = tk; q.tau = t; q.seen = true; tk.at(from, s); s.sunk = false; q.ox = x - s.x; q.oy = y - s.y; if (from !== t) tk.at(t, s); if (Math.hypot(q.ox, q.oy) > 2.2) { if (!q.re || q.re.t > OUT) q.re = { t: 0, x, y }; q.ox = q.oy = 0; } }
  roll(q, dt) {
    if (q.late && q.hold <= this.nowMs) { const l = q.late; q.late = null; q.hold = 0; this.join(q, l); } const s = q.s; s.r = P.grow(s, this.C, q.ef.giant > this.nowMs, dt); if (!q.tk) return; const d = this.T - q.tau;
    // сообщение шло 0,1-0,3 с: нагоняем за треть секунды; после обрыва путь прокручивается быстрее
    if (d > 9) { q.tk.at(this.T, s); if (Math.hypot(s.x - q.x, s.y - q.y) > 1) q.re = { t: 0, x: q.x, y: q.y }; q.tau = this.T; } else q.tau += Math.min(dt, .07) * clamp(1 + d * 8, .5, Math.min(2.2 + Math.max(0, d - .4) * 3, Math.max(1.6, 28 / (Math.hypot(s.vx, s.vy) + .1)))); // но не быстрее, чем глаз успевает проследить
    let c0 = 0; while (q.nx.length && q.nx[0].T0 <= q.tau) { const l = q.nx.shift(); c0 = q.tk.at(l.T0, s) || c0; this.play(q, l, q.tau, l.T0); }
    const c = q.tk.at(q.tau, s) || c0; if (c === 2) { const fall = !P.inPoly(this.C.floor, s.cx, s.cy); q.re = { t: 0, x: s.cx, y: s.cy, z: fall ? .3 : 0, vx: s.cu, vy: s.cv, vz: -2, fall }; q.ox = q.oy = 0; const l = THEME[this.map.world].liq; if (!fall) this.fx.burst(s.cx, .2, -s.cy, 16, [l, '#fff', l], { s: .08, up: 4 }); } else if (c) { q.px = s.x; q.py = s.y; q.ox = q.oy = 0; this.fx.burst(s.x, .3, -s.y, 8, ['#fff', '#5ff0ff'], { s: .06 }); }
  }
  // Мой мяч: весь путь до остановки уходит одним сообщением. Если жизнь пошла иначе (толчок, подлянка), сразу шлём новый.
  // Долгий путь считается кусками по 3 мс, чтобы слабый телефон не терял кадр в момент удара.
  plan() { if (!this.conn.online) return; const p = this.pl = { i: 0, T: Math.round(this.st * 1000) }; this.job = predictor(this.b, this.C, this.st, { ...this.ec }, 1200, p); this.plAt = performance.now(); this.work(3); }
  work(ms) { const j = this.job, a = performance.now(); if (!j) return; do if (j.next().done) { this.job = null; const p = this.pl; this.conn.send({ t: 'p', T: p.T, s: p.sunk ? 1 : 0, k: encode(p) }); return; } while (performance.now() - a < ms); }
  check() { if (!this.conn.online) return; const b = this.b, p = this.pl; if (this.job && p.i >= p.n) this.work(0); if (p.i < p.n) p.i++; const i = p.i * 3; if (!b.sunk && Math.abs(b.x - p.raw[i]) + Math.abs(b.y - p.raw[i + 1]) > .004 && performance.now() - this.plAt > 30) this.plan(); }
  gone(q) { const h = this.map.h; q.out = true; q.sa = 0; this.fx.burst(h[0], .3, -h[1], 26, [SLOT[q.p?.slot || 0], '#fff', '#ffd24a'], { flat: 1, s: .09 }); sfx('sunk'); }
  // Ветерок зрителя: лежащий мяч сдвигает примерно на метр и никогда в сторону воды
  gust(a) {
    const b = this.b, C = this.C, at = (z, x, y) => P.segDist(z.c[0], z.c[1], z.c[2], z.c[3], x, y)[0] < z.c[4] + .15, wet = u => C.Z.some(z => z.t === 'water' && [.4, .8, 1.2, 1.6, 2].some(d => at(z, b.x + Math.cos(u) * d, b.y + Math.sin(u) * d))); if (b.sunk || this.has('freeze')) return;
    if (P.speed(b) < .5) { let k = 0; while (k < 8 && wet(a + k * .785)) k++; if (k > 7) return; a += k * .785; } const v = 2.2 * Math.sqrt(C.fr) * (C.Z.some(z => z.t === 'ice' && at(z, b.x, b.y)) ? .5 : 1); P.kick(b, Math.cos(a) * v, Math.sin(a) * v);
  }
  jest(k, to) { this.conn.send({ t: 'use', jest: k, to }); }
  has(k) { return (this.ef[k] || 0) > this.conn.now(); }
  use(slot, to) { this.conn.send({ t: 'use', slot, to }); }
  lift(q, h, dt) { const d = h - (q.lf ??= h), k = this.C.tilts.length ? dt * 5 : 9; return q.lf += Math.max(-k, Math.min(k, d)); } // на поднятый край качелей мяч въезжает, а не прыгает
  canShoot() { return this.on && this.S.phase === 'play' && !this.done && this.conn.now() >= this.t0 && this.n < this.max && !this.has('freeze') && P.isStill(this.b) && (!this.quiz || this.ui.quiz.may); }
  // Сервер не принял удар или попадание (потерялось сообщение): мяч возвращается туда, где его видят все
  back(m) { const b = this.b, v = m.back; if (!this.on || this.S.phase !== 'play' || this.me?.done) return; this.n = m.pn; this.done = false; this.job = null; Object.assign(b, P.newBall(this.map, this.me?.slot), v.length ? { x: v[0], y: v[1], lx: v[0], ly: v[1] } : {}); this.pl = { raw: [b.x, b.y, 0], n: 0, i: 0 }; this.pb = { x: b.x, y: b.y, z: 0 }; this.st = Math.max(0, this.T); this.drop(); }
  // ---- управление
  down(e) {
    if (e.pointerType === 'mouse' && e.button) return; if (e.isPrimary) this.drop(); // первый палец: всё, что осталось от потерянных касаний, уже неправда
    const drag = this.aim && Math.hypot(this.aim.x - this.aim.sx, this.aim.y - this.aim.sy); if (this.aim && drag > 24) return; // целимся всерьёз: случайная ладонь не мешает
    this.pt.set(e.pointerId, [e.clientX, e.clientY]); if (this.pt.size === 2) { this.aim = this.panS = null; this.pz = { d: this.spread(), z: this.zoom }; return; } if (this.pt.size > 1 || !this.on) return;
    const [x, y] = this.v.project(this.b.x, .3, -this.b.y), d = Math.hypot(e.clientX - x, e.clientY - y);
    if (this.over && !this.done && this.conn.now() >= this.t0) { this.over = false; this.pt.clear(); return; } // касание закрывает обзор карты
    if (!this.done && this.S.phase === 'play' && d < Math.max(74, this.v.h * .1)) { if (this.quiz && !this.ui.quiz.may) { if (this.ui.quiz.open) this.ui.quiz.nudge(); else if (P.isStill(this.b)) this.ui.hint('Жди вопрос'); } else if (this.has('freeze')) this.ui.hint('Ты во льду'); else this.aim = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }; }
    else this.panS = { id: e.pointerId, x: e.clientX, y: e.clientY, p: [...this.pan], moved: 0 };
  }
  spread() { const [a, b] = this.pt.values(); return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  move(e) {
    const q = this.pt.get(e.pointerId); if (!q) return; if (e.pointerType === 'mouse' && e.buttons === 0) { this.up(e, true); return; } q[0] = e.clientX; q[1] = e.clientY;
    if (this.pt.size === 2 && this.pz) { this.zoom = clamp(this.pz.z * this.pz.d / Math.max(20, this.spread()), .6, 1.9); return; }
    if (this.aim?.id === e.pointerId) { this.aim.x = e.clientX; this.aim.y = e.clientY; }
    else if (this.panS?.id === e.pointerId && this.on) { const s = this.dist() * .63 / this.v.h, S = this.panS; S.moved = Math.max(S.moved, Math.hypot(e.clientX - S.x, e.clientY - S.y)); this.pan[0] = S.p[0] - (e.clientX - S.x) * s; this.pan[1] = S.p[1] + (e.clientY - S.y) * s * 1.4; this.panAt = performance.now(); }
  }
  up(e, cancel) {
    const had = this.pt.delete(e.pointerId); if (this.pt.size === 2) this.pz = { d: this.spread(), z: this.zoom }; else this.pz = null; if (!had) return;
    if (this.aim?.id === e.pointerId) { const a = this.pullVec(); this.aim = null; if (a && !cancel) { if (this.canShoot()) this.shoot(a); else if (this.on && !this.done && this.S.phase === 'play') this.ui.hint(this.has('freeze') ? 'Ты во льду' : this.conn.now() < this.t0 ? 'Ещё рано' : this.quiz && !this.ui.quiz.may ? 'Сначала ответь' : 'Подожди, мяч ещё катится'); } }
    if (this.panS?.id === e.pointerId) { if (this.panS.moved < 8 && this.done) this.spec++; this.panS = null; }
  }
  wheel(e) { this.zoom = clamp(this.zoom * (1 + Math.sign(e.deltaY) * .08), .6, 1.9); }
  // Натяжение: ближе DEAD пикселей отмена. Если до края экрана мало места, вся шкала силы сжимается под него.
  pullVec() {
    const a = this.aim; if (!a) return null; const ex = a.x - a.sx, ey = a.y - a.sy, d = Math.hypot(ex, ey); if (d < DEAD) return null; const p = this.v.ground(a.sx, a.sy), q = this.v.ground(a.x, a.y), dx = p[0] - q[0], dy = p[1] - q[1]; if (Math.hypot(dx, dy) < .02) return null;
    const ux = ex / d, uy = ey / d, w = this.v.w, h = this.v.h, rx = ux > .01 ? (w - a.sx) / ux : ux < -.01 ? a.sx / -ux : 1e9, ry = uy > .01 ? (h - 14 - a.sy) / uy : uy < -.01 ? a.sy / -uy : 1e9;
    const len = Math.min(190, Math.max(120, h * .24), Math.max(56, Math.min(rx, ry) - 8 - DEAD)); return { ang: Math.atan2(dy, dx), pow: Math.pow(Math.min(1, (d - DEAD) / len), CURVE) };
  }
  shoot(a) { if (this.has('luck')) { this.ef.luck = 0; this.ef.magnet = Math.max(this.ef.magnet || 0, this.conn.now() + 5000); this.ec.magnet = (this.ef.magnet - this.t0) / 1000; } const rev = this.has('reverse'); P.shoot(this.b, a.ang + (rev ? Math.PI : 0), a.pow); if (rev) this.ef.reverse = 0; if (this.has('blind')) this.ef.blind = 0; this.n++; if (this.quiz) this.ui.quiz.shot(); this.pan[0] = this.pan[1] = 0; this.shotAt = performance.now(); this.conn.send({ t: 'st', n: this.n }); this.plan(); sfx('shot', a.pow); buzz(12); this.balls.get(this.conn.me).m.sq = .35 + a.pow * .4; this.ui.shot(); }
  dist() { const as = this.v.w / this.v.h; return (as < .75 ? 18.5 : 16.5) * this.zoom; }
  cam(dt, snap) {
    const left = this.t0 - this.conn.now(), b = this.b, B = this.C.box, h = this.map.h, as = this.v.w / this.v.h, pn = performance.now(); let fx = this.mx ?? b.x, fy = this.my ?? b.y, D = this.dist(), own = true; if (snap) { fx = b.x; fy = b.y; } this.watch = this.watchId = '';
    if (this.over || left > 2600) { D = Math.max((B[3] - B[1] + 5) / .63 * .82, (B[2] - B[0] + (as > 1.1 ? 3.4 : 2.4)) / (.63 * as)); fx = (B[0] + B[2]) / 2; fy = (B[1] + B[3]) / 2 - 1.2; own = false; }
    else if (left > 1500 && !this.me?.done) { fx = h[0]; fy = h[1] - 1; own = false; }
    else if (this.done && pn - this.sunkAt > 1500) { let n = 0, i = 0; for (const [id, q] of this.balls) if (id !== this.conn.me && !q.done && q.p?.on) n++; if (n) { i = this.spec % n; for (const [id, q] of this.balls) if (id !== this.conn.me && !q.done && q.p?.on && i-- === 0) { fx = q.x; fy = q.y; this.watch = q.p.name; this.watchId = id; } own = false; } }
    // Свой мяч: кадр чуть сдвинут в сторону лунки, чтобы было видно, куда бить
    if (own) { const dx = h[0] - fx, dy = h[1] - fy, d = Math.hypot(dx, dy), k = d > .01 ? Math.min(1.5, d * .3) / d : 0; fx += dx * k * Math.min(1, as + .35); fy += dy * k * (dy < 0 && as < 1.1 ? 1.5 : .6); }
    if (!this.panS && !this.aim && pn - this.panAt > 2200) { const k = Math.exp(-dt * 5); this.pan[0] *= k; this.pan[1] *= k; }
    if (this.pan[0] || this.pan[1]) { this.pan[0] = clamp(fx + this.pan[0], B[0] - 1, B[2] + 1) - fx; this.pan[1] = clamp(fy + this.pan[1], B[1] - 1, B[3] + 1) - fy; fx += this.pan[0]; fy += this.pan[1]; }
    const [qx, qy] = this.quiz ? this.ui.quiz.cover : [0, 0], px = D * .63 / this.v.h; fx += qx * px / 2; const up = (as < 1.1 ? 1.1 : .5) - qy * px * .62; this.v.calm = left > 0 || this.S.phase === 'res' || !this.aim && !this.panS && (this.done || P.isStill(b)) && !this.rolling; this.v.aim([fx, D * FAR * .72, -fy + D * FAR * .62 - up], [fx, 0, -(fy + up)], snap); this.k = left > 0 ? 3 : this.panS ? 14 : 5 + clamp((P.speed(b) - 2) / 8, 0, 1) * (as < 1.1 ? 5 : 8);
  }
  // Ровные часы лунки: идут по кадрам экрана и плавно подтягиваются к часам сервера. Date.now() сам по себе дёргается.
  // Длинный кадр не бросает мяч вперёд: часы нагоняют полуторной скоростью. Прыжок только если телефон спал больше секунды.
  clock(dt, real) { let d = Math.min(dt, .07); if (Math.abs(dt - this.adt) < .0035) d = this.adt; if (dt < .05) this.adt += (dt - this.adt) * .1; this.T += d; const er = real - this.T; if (Math.abs(er) > 1) this.T = real; else this.T += clamp(er * Math.min(1, dt * 3), -d * .5, d * .5); return this.T; }
  frame(dt) {
    if (!this.on) { this.fx.update(dt); return; } if (this.warmPre && this.pre) { this.warmPre = false; this.v.ahead(this.pre.hole.root); } else this.prep(); this.work(3); const now = this.nowMs = this.conn.now(), t = this.ticked ? this.T : this.clock(dt, (now - this.t0) / 1000), was = this.st, wx = this.b.x, wy = this.b.y, b = this.b, me = this.conn.me, live = this.S.phase === 'play' && t >= 0, pn = performance.now();
    this.ticked = false; const c = Math.ceil(-t); if (t < 0 && c !== this.cnt && c <= 3) { this.cnt = c; this.ui.count(c); sfx('tick'); } if (t >= 0 && this.cnt !== 0) { this.cnt = 0; if (t < 1 && !this.quiz) { this.ui.count(0); sfx('go'); } }
    for (const k in this.ef) this.ec[k] = this.ef[k] ? (this.ef[k] - this.t0) / 1000 : 0;
    if (live) {
      const nap = t - was > 1; while (this.st + P.DT <= t) { // nap: телефон спал. Мяч докатывается тем же путём, который видели остальные, дальше не проматываем
        if (nap && t - this.st > .5 && (this.done || b.sunk || this.pl.i >= this.pl.n && P.isStill(b))) this.st = t - .1;
        this.st += P.DT; const p = this.pb; p.x = b.x; p.y = b.y; p.z = b.z;
        if (!this.done && !b.sunk) { P.drive(b, this.C, this.st, this.ec, this.ev); this.check(); if (!b.sunk) this.touch(now); if (Math.abs(b.x - p.x) + Math.abs(b.y - p.y) > .5) { p.x = b.x; p.y = b.y; } }
      }
      if (nap && !this.re && Math.hypot(b.x - wx, b.y - wy) > 1) this.re = { t: 0, x: wx, y: wy };
    }
    if (live && !this.done) {
      const l = this.map.q; for (let i = 0; i < l.length; i++) if (b.z < 1 && now >= (this.boxes[i] || 0) && now > (this.asked[i] || 0) && Math.hypot(b.x - l[i][0], b.y - l[i][1]) < b.r + .32) { this.asked[i] = now + 600; this.conn.send({ t: 'box', i }); }
      if (this.n >= this.max && P.isStill(b) && !this.done) { this.done = true; this.sunkAt = pn; this.conn.send({ t: 'st', n: this.max, last: 1 }); this.ui.hint('Лимит ударов'); }
      if (b.sunk) this.sunk(); if (!this.on) return;
    }
    const hl = this.C.hills.length + this.C.tilts.length, al = live ? clamp((t - this.st) / P.DT, 0, 1) : 1, fade = Math.exp(-dt * 7);
    this.rolling = false; for (const [id, q] of this.balls) {
      const mine = id === me, bot = mine ? null : this.conn.bot3d?.(id); if (bot) q.s = bot.ball; else if (!mine) this.roll(q, dt);
      const s = mine ? b : q.s, ef = q.ef; let x, y, z, vx = live || !mine ? s.vx : 0, vy = live || !mine ? s.vy : 0;
      if (!mine && !q.out) { const end = !bot && (!q.tk || q.tau >= q.tk.end - (q.tk.sunk ? .13 : .004) && !q.nx.length); if (bot ? s.sunk : q.in ? end || pn - q.inAt > 4000 : end && q.tk?.sunk && !q.tk.guess) this.gone(q); else if (q.fin && end) q.out = true; else if (q.p?.done && !q.in && this.S.phase === 'res') q.out = true; }
      const inn = mine ? this.done && b.sunk : q.out; if (inn || (mine && q.out)) q.sa += dt; else q.sa = 0;
      if (mine) { const p = this.pb; if (b.sunk) { const k = Math.min(1, q.sa * 7); x = b.hx + (b.x - b.hx) * k; y = b.hy + (b.y - b.hy) * k; z = 0; } else { x = p.x + (b.x - p.x) * al; y = p.y + (b.y - p.y) * al; z = p.z + (b.z - p.z) * al; } this.mx = x; this.my = y; }
      else {
        q.ox *= fade; q.oy *= fade; if (Math.abs(q.ox) + Math.abs(q.oy) < .002) q.ox = q.oy = 0; x = s.x; y = s.y; z = s.z;
        if (bot) { const k = clamp((bot.at - bot.st) / P.DT, 0, 1); if (s.sunk) { const u = Math.min(1, q.sa * 7); x = s.hx + (s.x - s.hx) * u; y = s.hy + (s.y - s.hy) * u; } else if (bot.px !== undefined) { x = bot.px + (x - bot.px) * k; y = bot.py + (y - bot.py) * k; z = bot.pz + (z - bot.pz) * k; } if (bot.cut) { q.re = bot.cut; bot.cut = null; } q.seen = true; }
        if (Math.abs(q.ox) + Math.abs(q.oy) > .02 && z < P.WALL_H && !P.clear(this.C, x + q.ox, y + q.oy, P.BR * .75)) { q.ox *= fade; q.oy *= fade; } x += q.ox; y += q.oy; if (!q.out && Math.hypot(vx, vy) > .05) this.rolling = true;
      }
      const re = mine ? this.re : q.re; let pop = 1; if (re) { re.t += Math.min(dt, .034); const out = re.fall ? FALL : OUT; if (re.t < out) { x = re.x; y = re.y; if (re.fall) { x += re.vx * re.t; y += re.vy * re.t; z = re.z + re.vz * re.t - 9 * re.t * re.t; pop = Math.min(1, (out - re.t) / .15); } else { z = 0; pop = Math.max(.001, 1 - re.t / out); } if (mine) { this.mx = re.x; this.my = re.y; } } else if (re.t < out + IN - OUT) { const u = (re.t - out) / (IN - OUT); pop = Math.max(.001, u * (1 + .6 * Math.sin(u * Math.PI))); } else if (mine) this.re = null; else q.re = null; }
      q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.sc = s.r; q.m.mode.cube = ef.cube > now; q.m.mode.freeze = ef.freeze > now; q.m.sq = q.m.sq < .004 ? 0 : Math.min(q.m.sq, SQ); if (!vx && !vy) q.m.sq *= Math.exp(-dt * 9); // от удара шар чуть пружинит, но остаётся шаром, а лёжа круглый
      const dx = x - q.px, dy = y - q.py, sp = Math.hypot(vx, vy); q.px = x; q.py = y; let rs = s; if (!mine && !bot) { rs = q.sp; P.spinView(rs, this.C, x, y, z, vx, vy, dt); } const go = sp > .001 || !mine && !bot; q.m.update(dt, dx / q.sc, dy / q.sc, sp, go ? rs.rx * dt / q.sc : 0, go ? rs.ry * dt / q.sc : 0, go ? (rs.w || 0) * dt / q.sc : 0);
      let sink = 0, sz = q.sc * 1.06; if (q.sa > 0) { if (inn) sink = Math.min(.55, q.sa * q.sa * 6); sz *= Math.max(.001, 1 - Math.max(0, q.sa - .35) * 3); } sz *= pop;
      const w = q.m.root; w.visible = sz > .01; w.position.set(x, .18 + q.sc * 1.06 + z - sink + (hl ? this.lift(q, P.height(this.C, x, y, this.T), dt) * Math.max(0, 1 - z * 1.7) : 0), -y); w.scale.setScalar(sz); q.rg.position.y = -1 + (.012 - z) / q.sc; q.ring.visible = z > -.05; q.blob.visible = !gfx.dyn && z > -.05; q.ring.scale.setScalar(1 - clamp(z * .4, 0, .6)); q.ring.material.opacity = mine && this.canShoot() ? .6 + Math.sin(pn / 180) * .35 : .75;
      if (sp > 1 && !sink && (ef.soap > now || ef.ghost > now)) { q.bb = (q.bb || 0) + dt * 26; while (q.bb > 1) { q.bb--; this.fx.emit(x + (Math.random() - .5) * .4, .28 + z + Math.random() * .25, -y + (Math.random() - .5) * .4, { col: ef.soap > now ? '#fff' : '#c9b6ff', s: .05 + Math.random() * .07, l: .7, vy: .3 }); } } // мыльные пузыри и след прохода насквозь
      const tr = q.trail; if (tr?.col && sp > 1.2 && !sink) { q.tr += dt * Math.min(60, 14 + sp * 4); while (q.tr > 1) { q.tr--; this.fx.emit(x + (Math.random() - .5) * .25, .3 + z + Math.random() * .2, -y + (Math.random() - .5) * .25, { col: tr.col[Math.floor(tr.seq ? pn / 90 : Math.random() * 99) % tr.col.length], s: (.05 + Math.random() * .07) * (tr.s || 1), l: .5 + Math.random() * .4, vy: tr.vy ?? .15, flat: !!tr.flat }); } }
    }
    const he = this.he; he.ball = this.done ? null : b; he.now = pn / 1000; this.hole.update(live ? t - P.DT : t, dt, he); // препятствия рисуются в тот же миг, что и мяч
    if (this.quiz && !this.conn.online && this.ui.quiz.s === 'roll' && !this.done && P.isStill(b) && pn - this.shotAt > 250) { this.shotAt = pn; this.conn.send({ t: 'rest' }); } // по сети сервер сам знает, когда мяч встал
    if (this.v.calm && pn - (this.primeAt || 0) > 40) { this.primeAt = pn; let wait = false; for (const q of this.balls.values()) if (!q.ready) { q.ready = q.m.prime(); wait = true; break; } if (!wait && this.cubed !== this.key) { this.cubed = this.key; this.v.upload([...this.balls.values()].map(q => q.m.root)); } } // пока всё спокойно, готовим куб
    this.drawAim(t); this.fx.update(dt); this.cam(dt); this.v.move(dt, this.k); this.ui.hud(this, now);
  }
  sunk() { this.work(1e3); this.done = true; this.sunkAt = performance.now(); this.drop(); const n = Math.max(1, this.n), h = this.map.h; this.conn.send({ t: 'in', n }); sfx(n === 1 ? 'ace' : 'sunk'); buzz([20, 40, 60]); this.fx.burst(h[0], .3, -h[1], 60, ['#ff5a5f', '#ffc62e', '#3aa0ff', '#9b6bff', '#5cc46a', '#fff'], { flat: 1, s: .1, up: 5, v: 2.6, l: 1.5, g: 6 }); this.ui.sunk(n, this.map.par); if (n <= this.map.par) store.track('par'); if (n < this.map.par) store.track('birdie'); }
  event(e, k, o) {
    const b = this.b, m = this.balls.get(this.conn.me)?.m; if (!m) return;
    if (e === 'wall') { if (k > 1) { sfx('wall', k); m.sq = Math.max(m.sq, Math.min(.5, k * .05)); if (k > 5) this.fx.burst(b.x, .3, -b.y, 4, ['#fff'], { s: .05, up: 1.5, v: 1.2, l: .4 }); } return; }
    if (e === 'splash' || e === 'ob' || e === 'zap') this.re = { t: 0, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, fall: e === 'ob' };
    if (e === 'bump') { sfx('bump'); buzz(12); o.hitT = performance.now() / 1000; m.sq = .6; } else if (e === 'mover') { sfx('mover'); m.sq = .6; if (k > 4) buzz(20); }
    else if (e === 'zap') { sfx('zap'); buzz([20, 30, 20]); this.fx.burst(b.x, .3, -b.y, 18, ['#fff', '#5ff0ff', '#ff5fa8'], { s: .06, up: 3, v: 2.6, l: .5 }); this.ui.hint('Лазер! Вернулся назад'); }
    else if (e === 'ob') { sfx('lip'); this.ui.hint(this.quiz ? 'Мимо дорожки. Лови новый вопрос' : 'Мимо дорожки. Бей ещё раз'); }
    else if (e === 'splash') { sfx('splash'); buzz(40); if (!this.quiz) { this.n = Math.min(this.max, this.n + 1); this.conn.send({ t: 'st', n: this.n }); } const c = THEME[this.map.world].liq, p = this.pb; this.fx.burst(p.x, .2, -p.y, 24, [c, '#fff', c], { s: .09, up: 4 }); this.ui.hint(this.quiz ? 'Бульк. Лови новый вопрос' : this.max > MAXSTROKES ? 'Бульк. Давай ещё раз' : 'Бульк. Плюс удар'); } else if (e !== 'sunk') sfx(e, k);
    if (e === 'cannon') { o.hitT = performance.now() / 1000; buzz(35); m.sq = .7; const a = P.cannonAng(o, this.st); this.fx.burst(o.x + Math.cos(a) * .7, .9, -(o.y + Math.sin(a) * .7), 18, ['#fff', '#ffd24a', '#cfd6e6'], { s: .11, up: 2.4, v: 2.4, l: .7, g: 3 }); } else if (e === 'load') { buzz(12); m.sq = .5; }
    if (e === 'pad' || e === 'portal' || e === 'jet') { m.sq = .7; this.fx.burst(b.x, .3, -b.y, 10, ['#fff', '#5ff0ff'], { s: .06 }); }
  }
  // Столкновение моего мяча с чужими. По сети его считает тот, кто катится быстрее, второй получает готовый толчок. Боты сами не считают, поэтому за них считаем здесь.
  touch(now) {
    const b = this.b, s = P.speed(b), net = this.conn.online; if (b.z > .4 || b.sunk || b.can > 0 || (net && s < .25)) return; const st = this.map.s; if (Math.hypot(b.x - st[0], b.y - st[1]) < 1) return;
    for (const [id, q] of this.balls) {
      if (id === this.conn.me || q.done || q.out || !q.p?.on || !q.seen) continue; const o = q.s, r = b.r + o.r, qx = o.x + q.ox, qy = o.y + q.oy, dx = qx - b.x, dy = qy - b.y; if (dx > r || dx < -r || dy > r || dy < -r || o.z > .4 || o.sunk || o.can > 0) continue;
      const d = Math.hypot(dx, dy); if (d >= r || d < 1e-4 || Math.hypot(qx - st[0], qy - st[1]) < 1) continue; const nx = dx / d, ny = dy / d, vn = (b.vx - o.vx) * nx + (b.vy - o.vy) * ny;
      if (!net && vn < .15 && r - d > .02) { const k = Math.min(.012, r - d - .02); o.x += nx * k; o.y += ny * k; } // мячи не лежат друг в друге: бота мягко отодвигаем
      if (vn < .15 || (net && Math.hypot(o.vx, o.vy) > s)) continue;
      const out = Math.min(r - d, .12); b.x -= nx * out; b.y -= ny * out; if (now - (this.bcd[id] || 0) < 200) continue; this.bcd[id] = now;
      const m2 = q.ef.freeze > now ? 0 : P.invMass(o), ux = o.vx, uy = o.vy; if (net) { o.rx = q.sp.rx; o.ry = q.sp.ry; o.w = 0; } P.collide(b, o, nx, ny, P.invMass(b), m2); sfx('wall', Math.min(8, 2 + vn)); buzz(15); q.m.sq = .5; this.balls.get(this.conn.me).m.sq = .4; if (!m2) continue;
      // толчок показываем сразу, а настоящий путь соперник пришлёт через мгновение и сменит эту догадку
      if (!net) continue; { const g = { ...P.newBall(this.map), x: qx + nx * .001, y: qy + ny * .001, lx: q.tk ? q.tk.x[0] : qx, ly: q.tk ? q.tk.y[0] : qy, vx: o.vx, vy: o.vy, rx: o.rx, ry: o.ry, w: o.w, r: o.r, rs: 1 }, ge = {}; for (const k in q.ef) ge[k] = (q.ef[k] - this.t0) / 1000; const p = predict(g, this.C, this.st, ge, 360); q.hold = now + 260 + this.lag * 2000; q.bumpT = this.T; q.ox = q.oy = 0; q.nx.length = 0; q.tk = new Track(this.st, encode(p), p.sunk); q.tk.guess = true; q.tau = this.st; }
      this.conn.send({ t: 'bump', to: id, vx: o.vx - ux, vy: o.vy - uy });
    }
  }
  drawAim(t) {
    const a = this.aim && this.pullVec(), ok = a && this.canShoot(); this.pull.visible = !!ok; this.dots.visible = !!ok && !this.has('blind'); /* вслепую: видно силу, но не путь */ this.ui.power(ok ? Math.max(.01, a.pow) : 0); if (!ok) return; const b = this.b, d = this.d, col = this.pull.material.color; if (a.pow < .4) col.copy(this.ink).lerp(WARM, a.pow / .4); else col.copy(WARM).lerp(HOT, Math.min(1, (a.pow - .4) / .5));
    const L = .5 + a.pow * 1.9; this.pull.position.set(b.x - Math.cos(a.ang) * (b.r + .1 + L / 2), .2, -(b.y - Math.sin(a.ang) * (b.r + .1 + L / 2))); this.pull.rotation.y = a.ang; this.pull.scale.set(L, 1, .13 + a.pow * .1);
    // траектория: статичная копия карты, без движущихся препятствий и зон
    const ak = this.ak ||= {}; if (ak.a === a.ang && ak.p === a.pow && ak.x === b.x && ak.y === b.y && ak.r === b.r && ak.c === b.cube) return; ak.a = a.ang; ak.p = a.pow; ak.x = b.x; ak.y = b.y; ak.r = b.r; ak.c = b.cube; // палец не двигался: точки уже на месте
    const c = Object.assign(this.pv, b); c.magnet = c.alt = false; P.shoot(c, a.ang, a.pow); const max = 1.6 + a.pow * 3.6; let run = 0, acc = .1, i = 0;
    for (let k = 0; k < 260 && i < N && run < max && !c.sunk; k++) { const x = c.x, y = c.y; P.step(c, this.CS, t, none, half); const q = Math.hypot(c.x - x, c.y - y); run += q; acc += q; if (acc > .34) { acc = 0; const s = .085 * (1 - .6 * run / max); d.position.set(c.x, .2 + (this.C.hills.length + this.C.tilts.length ? P.height(this.C, c.x, c.y, t) + .02 : 0), -c.y); d.scale.set(s, 1, s); d.rotation.set(0, 0, 0); d.updateMatrix(); this.dots.setMatrixAt(i++, d.matrix); } if (q < 1e-5) break; }
    this.dots.count = i; this.dots.instanceMatrix.needsUpdate = true;
  }
}
