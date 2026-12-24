// Игра на лунке: свой мяч, чужие мячи, прицел, камера, подлянки.
import { store } from './store.js';
import { T, Particles } from './kit.js';
import { buildHole, THEME } from './world.js';
import { BallModel } from './chars.js';
import * as P from '../shared/physics.js';
import { MAPS } from '../shared/maps.js';
import { MAXSTROKES, running } from '../shared/room.js';
import { find, SLOT } from './catalog.js';
import { sfx, buzz, setWorld } from './audio.js';
const N = 16, HIST = 64, DEAD = 14, CURVE = 1.45, R_UP = P.DT * .9; // HIST: последние полсекунды чужого мяча; DEAD: отмена удара, px
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, half = () => .5, none = () => { };
const WARM = new T.Color('#ffd24a'), HOT = new T.Color('#ff5a5f'), INK = { winter: '#17477a', candy: '#7d2350' };
export class Game {
  constructor(view, ui) {
    this.v = view; this.ui = ui; this.g = new T.Group(); view.scene.add(this.g); this.fx = new Particles(view.scene); this.balls = new Map(); this.on = false; this.zoom = 1; this.pan = [0, 0];
    this.dots = new T.InstancedMesh(new T.CylinderGeometry(1, 1, .02, 16), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthWrite: false }), N); this.dots.userData.shared = true; this.dots.frustumCulled = false; this.dots.visible = false; view.scene.add(this.dots);
    this.pull = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .85, depthWrite: false })); this.pull.visible = false; view.scene.add(this.pull);
    this.d = new T.Object3D(); this.pt = new Map(); this.ev = (e, k, o) => this.event(e, k, o); this.ink = new T.Color('#fff'); this.pv = {}; this.sent = [0, 0, 0, 0, 0]; this.he = { ball: null, now: 0, boxOff: i => this.nowMs < (this.boxes?.[i] || 0) };
    // Звонок, шторка, другая вкладка: палец уже не вернётся, поэтому прицел сбрасываем без удара
    addEventListener('blur', () => this.drop()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.drop(); });
  }
  attach(conn) { this.conn = conn; this.S = null; }
  detach() { this.stop(); this.pre?.hole.dispose(); this.pre = null; this.conn = null; this.S = null; }
  drop() { this.aim = this.panS = this.pz = null; this.pt.clear(); }
  stop() { this.on = false; this.v.keep(); this.hole?.dispose(); this.hole = null; for (const b of this.balls.values()) b.m.dispose(); this.balls.clear(); this.dots.visible = this.pull.visible = false; this.key = ''; this.drop(); }
  get me() { return this.S?.players.find(p => p.id === this.conn?.me); }
  get lag() { return clamp((this.conn.rtt || 0) / 1000, 0, .25); }
  state(s) {
    this.S = s; if (s.phase !== 'play' && s.phase !== 'res') { if (this.on) this.stop(); return; }
    const key = s.match + ':' + s.i; if (key !== this.key) this.begin(s, key);
    this.boxes = s.boxes; for (const p of s.players) this.ball(p); for (const [id, b] of this.balls) if (!s.players.some(p => p.id === id && p.on)) { b.m.dispose(); this.balls.delete(id); }
    const me = this.me; if (me) { if (me.n > this.n) this.n = me.n; if (me.done && !this.done) { this.done = true; this.sunkAt = performance.now(); this.b.vx = this.b.vy = 0; } }
    if (s.phase !== 'play' || this.done) this.drop();
  }
  begin(s, key) {
    this.stop(); this.key = key; this.on = true; const m = this.map = MAPS[s.list[s.i]]; const pre = this.pre?.m === m ? this.pre : null; if (!pre) this.pre?.hole.dispose(); this.pre = null; this.resAt = 0; this.C = pre?.C || P.compile(m); this.CS = { ...this.C, Z: [], movers: [], portals: [] }; this.hole = pre?.hole || buildHole(m, this.C); this.g.add(this.hole.root); this.v.theme(m.world); this.v.light(this.C.box); setWorld(m.world); this.ink.set(INK[m.world] || '#fff'); this.dots.material.color.copy(this.ink); // на светлом поле белый прицел не виден
    const b = this.b = P.newBall(m, this.me?.slot), me = this.me; this.n = 0; if (me?.v && me.n > 0 && !me.done && P.inPoly(this.C.floor, me.v[0], me.v[1])) { this.n = me.n; b.lock = true; if (!this.C.Z.some(z => z.t === 'water' && P.segDist(z.c[0], z.c[1], z.c[2], z.c[3], me.v[0], me.v[1])[0] < z.c[4])) { b.x = b.lx = me.v[0]; b.y = b.ly = me.v[1]; } } // обновили страницу, пока мяч летел над водой: начинаем со старта, иначе он тонул бы без конца
    this.done = false; this.ef = {}; this.st = 0; this.ps = 0; this.soon = false; this.over = false; this.pan = [0, 0]; this.panAt = 0; this.pb = { x: b.x, y: b.y, z: 0 }; this.bcd = {}; this.asked = {}; this.spec = 0; this.sunkAt = 0; this.cnt = 9; this.lastAlt = false; this.t0 = s.t0;
    this.T = (this.conn.now() - this.t0) / 1000; this.st = Math.max(0, this.T); this.adt = 1 / 60; for (const p of s.players) { this.ball(p); if (p === me && !me.done) for (const [k, t] of running(p.im, this.conn.now())) { this.ef[k] = t; if (k === 'ink') this.ui.ink(t - this.conn.now()); } } this.cam(1, true); this.v.warm();
  }
  // Следующую лунку собираем, пока открыта таблица: на старте лунки нет рывка
  prep() {
    const s = this.S, n = performance.now(); if (s.phase !== 'res' || this.pre || s.i + 1 >= s.list.length) return; if (!this.resAt) this.resAt = n; if (n - this.resAt < 700) return;
    const m = MAPS[s.list[s.i + 1]], C = P.compile(m); this.pre = { m, C, hole: buildHole(m, C) }; this.v.settle();
  }
  ball(p) {
    let b = this.balls.get(p.id); if (!p.on && !b) return; const lk = JSON.stringify(p.look), mine = p.id === this.conn.me;
    if (!b) {
      const s = P.startPos(this.map, p.slot), m = new BallModel(p.look), sim = P.newBall(this.map, p.slot);
      b = { m, x: s[0], y: s[1], z: 0, vx: 0, vy: 0, px: s[0], py: s[1], ef: Object.fromEntries(running(p.im, this.conn.now())), lk, sc: P.BR, seen: false, s: sim, ox: 0, oy: 0, qx: s[0], qy: s[1], qz: 0, at: 0, h: new Float32Array(HIST * 4), hn: 0, hold: 0, tr: 0, sa: 0, trail: find('t', p.look?.t) }; m.root.scale.setScalar(P.BR * 1.06);
      const r = new T.Mesh(new T.RingGeometry(1.05, 1.3, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: SLOT[p.slot], transparent: true, opacity: .85, depthWrite: false })); r.renderOrder = 2; b.ring = r; b.rg = new T.Group(); b.rg.add(r); m.root.add(b.rg); this.g.add(m.root); this.balls.set(p.id, b);
    } else if (b.lk !== lk) { b.lk = lk; b.m.setLook(p.look); b.m.root.add(b.rg); b.trail = find('t', p.look?.t); }
    if (!b.seen && p.v && !mine) this.put(b, p.v[0], p.v[1]);
    if (p.done && !b.done) { b.done = true; b.out = b.in || this.S.phase === 'play'; } if (!p.done) b.done = b.out = b.in = false; b.p = p;
  }
  put(b, x, y) { const s = b.s; s.x = s.lx = b.x = b.px = b.qx = x; s.y = s.ly = b.y = b.py = b.qy = y; s.z = s.vx = s.vy = s.vz = b.ox = b.oy = 0; b.hn = 0; b.seen = true; }
  msg(m) {
    if (!this.on) return; const b = this.balls.get(m.id), me = this.conn.me;
    if (m.t === 'p' && b) { if (m.id !== me) this.net(b, m.v); }
    else if (m.t === 'st') { const p = this.S.players.find(p => p.id === m.id); if (p) p.n = m.n; }
    else if (m.t === 'in' && m.id !== me) {
      const alt = b && this.map.h2 && (b.ef.shift || 0) > this.conn.now(), h = alt ? this.map.h2 : this.map.h; if (b) { const s = b.s; b.in = b.out = true; b.ox = b.x - h[0]; b.oy = b.y - h[1]; s.x = b.qx = h[0]; s.y = b.qy = h[1]; s.z = s.vx = s.vy = s.vz = 0; s.sunk = true; }
      this.fx.burst(h[0], .3, -h[1], 26, [SLOT[b?.p.slot || 0], '#fff', '#ffd24a'], { flat: 1, s: .09 }); sfx('sunk');
    }
    else if (m.t === 'bump') {
      // Если это же столкновение уже посчитано у меня, второй раз не толкаем
      if (!this.has('freeze') && !this.done && this.conn.now() - (this.bcd[m.id] || 0) > 150 + this.lag * 1000) { this.b.vx += m.vx; this.b.vy += m.vy; this.b.still = 0; this.soon = true; this.bcd[m.id] = this.conn.now(); sfx('wall', 6); buzz(20); const q = this.balls.get(me); if (q) q.m.sq = .5; }
    }
    else if (m.t === 'box') { this.boxes[m.i] = m.until; const q = this.map.q[m.i]; this.fx.burst(q[0], .6, -q[1], 12, ['#ffcf3f', '#fff'], { s: .08 }); if (m.id === me) { if (m.kind) { this.me.held.push(m.kind); sfx('box'); buzz(15); this.ui.held(this.me.held, true); } } }
    else if (m.t === 'prank') {
      const fp = this.S.players.find(p => p.id === m.from); if (fp) fp.held = m.held; if (m.from === me) this.ui.held(m.held);
      for (const id of m.to) { const q = this.balls.get(id); if (q) { q.ef[m.kind] = m.until; q.m.sq = .8; this.fx.burst(q.x, .5, -q.y, 14, ['#fff', '#ffd24a', '#9b6bff'], { s: .07 }); } if (id === me && !this.done) { this.ef[m.kind] = m.until; const b = this.b; if (m.kind === 'freeze') { if (b.z <= 0) b.vx = b.vy = 0; this.aim = null; this.soon = true; } if (m.kind === 'kick') { const a = Math.random() * 6.283; b.vx += Math.cos(a) * 7; b.vy += Math.sin(a) * 7; b.still = 0; this.soon = true; } if (m.kind !== 'magnet') buzz([30, 40, 30]); } }
      sfx(m.kind === 'freeze' ? 'freeze' : 'prank'); this.ui.prank(m, this.S, me);
    } else if (m.t === 'emo') this.ui.emo(m.id, m.e);
  }
  // Чужой мяч живёт в той же физике: между сообщениями он сам отскакивает от бортов, а не едет сквозь них.
  // Сообщение ищем в недавнем прошлом своей копии: совпало, значит это просто задержка сети, и поправка почти нулевая.
  net(q, v) {
    const x = v[0], y = v[1], z = v[2] || 0, vx = v[3] || 0, vy = v[4] || 0, s = q.s, sp = Math.hypot(vx, vy), now = this.conn.now(); q.at = performance.now(); if (q.in) return; if (!q.seen) { this.put(q, x, y); s.vx = vx; s.vy = vy; return; }
    if (q.hold > now && sp < .6 && Math.hypot(x - q.hx, y - q.hy) < .5) return; // отправлено до того, как соперник узнал о моём толчке
    s.sunk = false; const h = q.h, n = Math.min(q.hn, HIST); let best = 1e9, bi = 0; for (let k = 0; k < n; k++) { const i = (q.hn - 1 - k) % HIST * 4, dx = h[i] - x, dy = h[i + 1] - y, du = h[i + 2] - vx, dw = h[i + 3] - vy, e = dx * dx + dy * dy + (du * du + dw * dw) * .03; if (e < best) { best = e; bi = i; } }
    if (best < .03 && (sp > .05 || P.speed(s) < .05)) { const own = sp < .05, ex = x - (own ? s.x : h[bi]), ey = y - (own ? s.y : h[bi + 1]); s.x += ex; s.y += ey; q.qx += ex; q.qy += ey; q.ox -= ex; q.oy -= ey; if (sp < .05) s.vx = s.vy = 0; return; }
    const dx = q.x, dy = q.y; s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.still = 0; s.lock = true; q.hn = 0; if (z > .02) { if (s.z <= 0 || Math.abs(s.z - z) > .5) { s.z = z; s.vz = 0; } } else s.z = s.vz = 0; if (sp < .05) { s.lx = x; s.ly = y; }
    if (sp > .05) for (let k = Math.min(14, Math.round(this.lag / P.DT)); k > 0; k--) this.ghost(q, this.st - k * P.DT); q.qx = s.x; q.qy = s.y; q.qz = s.z; q.ox = dx - s.x; q.oy = dy - s.y; if (Math.hypot(q.ox, q.oy) > 2.2) { q.ox = q.oy = 0; q.px = s.x; q.py = s.y; }
  }
  ghost(q, t) {
    const s = q.s, e = q.ef, now = this.nowMs; s.cube = e.cube > now; s.alt = e.shift > now; s.magnet = e.magnet > now; s.r += clamp((e.giant > now ? .5 : P.BR) - s.r, -R_UP, R_UP); q.qx = s.x; q.qy = s.y; q.qz = s.z; if (e.freeze > now && s.z <= 0) { s.vx = s.vy = 0; return; }
    P.step(s, this.C, t, none, half); if (Math.abs(s.x - q.qx) + Math.abs(s.y - q.qy) > .5) { q.qx = s.x; q.qy = s.y; } const i = q.hn++ % HIST * 4, h = q.h; h[i] = s.x; h[i + 1] = s.y; h[i + 2] = s.vx; h[i + 3] = s.vy;
  }
  has(k) { return (this.ef[k] || 0) > this.conn.now(); }
  use(slot, to) { this.conn.send({ t: 'use', slot, to }); }
  canShoot() { return this.on && this.S.phase === 'play' && !this.done && this.conn.now() >= this.t0 && this.n < MAXSTROKES && !this.has('freeze') && P.isStill(this.b); }
  // ---- управление
  down(e) {
    if (e.pointerType === 'mouse' && e.button) return; if (e.isPrimary) this.drop(); // первый палец: всё, что осталось от потерянных касаний, уже неправда
    const drag = this.aim && Math.hypot(this.aim.x - this.aim.sx, this.aim.y - this.aim.sy); if (this.aim && drag > 24) return; // целимся всерьёз: случайная ладонь не мешает
    this.pt.set(e.pointerId, [e.clientX, e.clientY]); if (this.pt.size === 2) { this.aim = this.panS = null; this.pz = { d: this.spread(), z: this.zoom }; return; } if (this.pt.size > 1 || !this.on) return;
    const [x, y] = this.v.project(this.b.x, .3, -this.b.y), d = Math.hypot(e.clientX - x, e.clientY - y);
    if (this.over && !this.done && this.conn.now() >= this.t0) { this.over = false; this.pt.clear(); return; } // касание закрывает обзор карты
    if (!this.done && this.S.phase === 'play' && d < Math.max(74, this.v.h * .1)) { if (this.has('freeze')) this.ui.hint('Ты во льду'); else this.aim = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }; }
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
    if (this.aim?.id === e.pointerId) { const a = this.pullVec(); this.aim = null; if (a && !cancel) { if (this.canShoot()) this.shoot(a); else if (this.on && !this.done && this.S.phase === 'play') this.ui.hint(this.has('freeze') ? 'Ты во льду' : this.conn.now() < this.t0 ? 'Ещё рано' : 'Подожди, мяч ещё катится'); } }
    if (this.panS?.id === e.pointerId) { if (this.panS.moved < 8 && this.done) this.spec++; this.panS = null; }
  }
  wheel(e) { this.zoom = clamp(this.zoom * (1 + Math.sign(e.deltaY) * .08), .6, 1.9); }
  // Натяжение: ближе DEAD пикселей отмена. Если до края экрана мало места, вся шкала силы сжимается под него.
  pullVec() {
    const a = this.aim; if (!a) return null; const ex = a.x - a.sx, ey = a.y - a.sy, d = Math.hypot(ex, ey); if (d < DEAD) return null; const p = this.v.ground(a.sx, a.sy), q = this.v.ground(a.x, a.y), dx = p[0] - q[0], dy = p[1] - q[1]; if (Math.hypot(dx, dy) < .02) return null;
    const ux = ex / d, uy = ey / d, w = this.v.w, h = this.v.h, rx = ux > .01 ? (w - a.sx) / ux : ux < -.01 ? a.sx / -ux : 1e9, ry = uy > .01 ? (h - 14 - a.sy) / uy : uy < -.01 ? a.sy / -uy : 1e9;
    const len = Math.min(190, Math.max(120, h * .24), Math.max(56, Math.min(rx, ry) - 8 - DEAD)); return { ang: Math.atan2(dy, dx), pow: Math.pow(Math.min(1, (d - DEAD) / len), CURVE) };
  }
  shoot(a) { const rev = this.has('reverse'); P.shoot(this.b, a.ang + (rev ? Math.PI : 0), a.pow); if (rev) this.ef.reverse = 0; this.n++; this.pan[0] = this.pan[1] = 0; this.shotAt = performance.now(); this.soon = true; this.conn.send({ t: 'st', n: this.n }); sfx('shot', a.pow); buzz(12); this.balls.get(this.conn.me).m.sq = .35 + a.pow * .4; this.ui.shot(); }
  dist() { const as = this.v.w / this.v.h; return (as < .75 ? 18.5 : 16.5) * this.zoom; }
  cam(dt, snap) {
    const left = this.t0 - this.conn.now(), b = this.b, B = this.C.box, h = b.alt && this.map.h2 ? this.map.h2 : this.map.h, as = this.v.w / this.v.h, pn = performance.now(); let fx = this.mx ?? b.x, fy = this.my ?? b.y, D = this.dist(), own = true; if (snap) { fx = b.x; fy = b.y; } this.watch = '';
    if (this.over || left > 2600) { D = Math.max((B[3] - B[1] + 5) / .63 * .82, (B[2] - B[0] + (as > 1.1 ? 3.4 : 2.4)) / (.63 * as)); fx = (B[0] + B[2]) / 2; fy = (B[1] + B[3]) / 2 - 1.2; own = false; }
    else if (left > 1500 && !this.me?.done) { fx = h[0]; fy = h[1] - 1; own = false; }
    else if (this.done && pn - this.sunkAt > 1500) { let n = 0, i = 0; for (const [id, q] of this.balls) if (id !== this.conn.me && !q.done && q.p?.on) n++; if (n) { i = this.spec % n; for (const [id, q] of this.balls) if (id !== this.conn.me && !q.done && q.p?.on && i-- === 0) { fx = q.x; fy = q.y; this.watch = q.p.name; } own = false; } }
    // Свой мяч: кадр чуть сдвинут в сторону лунки, чтобы было видно, куда бить
    if (own) { const dx = h[0] - fx, dy = h[1] - fy, d = Math.hypot(dx, dy), k = d > .01 ? Math.min(1.5, d * .3) / d : 0; fx += dx * k * Math.min(1, as + .35); fy += dy * k * (dy < 0 && as < 1.1 ? 1.5 : .6); }
    if (!this.panS && !this.aim && pn - this.panAt > 2200) { const k = Math.exp(-dt * 5); this.pan[0] *= k; this.pan[1] *= k; }
    if (this.pan[0] || this.pan[1]) { this.pan[0] = clamp(fx + this.pan[0], B[0] - 1, B[2] + 1) - fx; this.pan[1] = clamp(fy + this.pan[1], B[1] - 1, B[3] + 1) - fy; fx += this.pan[0]; fy += this.pan[1]; }
    const up = as < 1.1 ? 1.1 : .5; this.v.aim([fx, D * .72, -fy + D * .62 - up], [fx, 0, -(fy + up)], snap); this.k = left > 0 ? 3 : this.panS ? 14 : 5 + clamp((P.speed(b) - 2) / 8, 0, 1) * (as < 1.1 ? 5 : 8);
  }
  // Ровные часы лунки: идут по кадрам экрана и плавно подтягиваются к часам сервера. Date.now() сам по себе дёргается.
  clock(dt, real) { let d = dt; if (Math.abs(dt - this.adt) < .0035) d = this.adt; if (dt < .05) this.adt += (dt - this.adt) * .1; this.T += d; const er = real - this.T; if (Math.abs(er) > .25) this.T = real; else this.T += clamp(er * Math.min(1, dt * 3), -d * .5, d * .5); return this.T; }
  frame(dt) {
    if (!this.on) { this.fx.update(dt); return; } this.prep(); const now = this.nowMs = this.conn.now(), t = this.clock(dt, (now - this.t0) / 1000), b = this.b, me = this.conn.me, live = this.S.phase === 'play' && t >= 0, pn = performance.now();
    const c = Math.ceil(-t); if (t < 0 && c !== this.cnt && c <= 3) { this.cnt = c; this.ui.count(c); sfx('tick'); } if (t >= 0 && this.cnt !== 0) { this.cnt = 0; if (t < 1) { this.ui.count(0); sfx('go'); } }
    const ice = this.has('freeze'), R = this.has('giant') ? .5 : P.BR; b.cube = this.has('cube'); b.alt = this.has('shift'); b.magnet = this.has('magnet'); if (this.lastAlt !== b.alt) { this.lastAlt = b.alt; this.hole.setAlt(b.alt); }
    if (live) {
      if (t - this.st > .4) this.st = t - .1; // после долгой паузы не проматываем всё пропущенное
      while (this.st + P.DT <= t) {
        this.st += P.DT; const p = this.pb; p.x = b.x; p.y = b.y; p.z = b.z;
        if (!this.done && !b.sunk) { b.r += clamp(R - b.r, -R_UP, R_UP); if (ice && b.z <= 0) b.vx = b.vy = 0; else { P.step(b, this.C, this.st, this.ev); this.touch(now); } if (Math.abs(b.x - p.x) + Math.abs(b.y - p.y) > .5) { p.x = b.x; p.y = b.y; } }
        for (const [id, q] of this.balls) if (id !== me && !q.done && q.seen && (pn - q.at < 700 || P.speed(q.s) < .05)) this.ghost(q, this.st); else if (id !== me) { q.qx = q.s.x; q.qy = q.s.y; q.qz = q.s.z; }
      }
    }
    if (live && !this.done) {
      const l = this.map.q; for (let i = 0; i < l.length; i++) if (b.z < 1 && now >= (this.boxes[i] || 0) && now > (this.asked[i] || 0) && Math.hypot(b.x - l[i][0], b.y - l[i][1]) < b.r + .32) { this.asked[i] = now + 600; this.conn.send({ t: 'box', i }); }
      const u = this.sent, ch = Math.abs(b.x - u[0]) + Math.abs(b.y - u[1]) + Math.abs(b.z - u[2]) + Math.abs(b.vx - u[3]) + Math.abs(b.vy - u[4]) > .004; if (now - this.ps > (this.soon ? 25 : ch ? 66 : 1000)) { this.ps = now; this.soon = false; u[0] = b.x; u[1] = b.y; u[2] = b.z; u[3] = b.vx; u[4] = b.vy; this.conn.send({ t: 'p', v: [b.x, b.y, b.z, b.vx, b.vy] }); }
      if (this.n >= MAXSTROKES && P.isStill(b) && !this.done) { this.done = true; this.sunkAt = pn; this.conn.send({ t: 'st', n: MAXSTROKES, last: 1 }); this.ui.hint('Лимит ударов'); }
      if (b.sunk) this.sunk(); if (!this.on) return;
    }
    const al = live ? clamp((t - this.st) / P.DT, 0, 1) : 1, fade = Math.exp(-dt * 10);
    for (const [id, q] of this.balls) {
      const mine = id === me, s = mine ? b : q.s, inn = mine ? this.done && b.sunk : q.in, ef = q.ef; let x, y, z, vx = live ? s.vx : 0, vy = live ? s.vy : 0;
      if (inn || q.out) q.sa += dt; else q.sa = 0;
      if (mine) { const p = this.pb; if (b.sunk) { const k = Math.min(1, q.sa * 7); x = b.hx + (b.x - b.hx) * k; y = b.hy + (b.y - b.hy) * k; z = 0; } else { x = p.x + (b.x - p.x) * al; y = p.y + (b.y - p.y) * al; z = p.z + (b.z - p.z) * al; } this.mx = x; this.my = y; }
      else { q.ox *= fade; q.oy *= fade; x = q.qx + (s.x - q.qx) * al; y = q.qy + (s.y - q.qy) * al; z = q.qz + (s.z - q.qz) * al; if (Math.abs(q.ox) + Math.abs(q.oy) > .02 && z < P.WALL_H) for (let k = 0; k < 5 && !P.clear(this.C, x + q.ox, y + q.oy, s.r * .75); k++) { const f = k < 4 ? .5 : 0; q.ox *= f; q.oy *= f; } x += q.ox; y += q.oy; }
      q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.sc = s.r; q.m.mode.cube = ef.cube > now; q.m.mode.freeze = ef.freeze > now;
      const dx = x - q.px, dy = y - q.py, sp = Math.hypot(vx, vy); q.px = x; q.py = y; q.m.update(dt, dx / q.sc, dy / q.sc, sp);
      let sink = 0, sz = q.sc * 1.06; if (q.sa > 0) { if (inn) sink = Math.min(.55, q.sa * q.sa * 6); sz *= Math.max(.001, 1 - Math.max(0, q.sa - .35) * 3); }
      const w = q.m.root; w.visible = sz > .01; w.position.set(x, .18 + q.sc * 1.06 + z - sink, -y); w.scale.setScalar(sz); q.rg.position.y = -1 + (.012 - z) / q.sc; q.ring.scale.setScalar(1 - Math.min(.6, z * .4)); q.ring.material.opacity = mine && this.canShoot() ? .6 + Math.sin(pn / 180) * .35 : .75;
      const tr = q.trail; if (tr?.col && sp > 1.2 && !sink) { q.tr += dt * Math.min(60, 14 + sp * 4); while (q.tr > 1) { q.tr--; this.fx.emit(x + (Math.random() - .5) * .25, .3 + z + Math.random() * .2, -y + (Math.random() - .5) * .25, { col: tr.col[Math.floor(tr.seq ? pn / 90 : Math.random() * 99) % tr.col.length], s: (.05 + Math.random() * .07) * (tr.s || 1), l: .5 + Math.random() * .4, vy: tr.vy ?? .15, flat: !!tr.flat }); } }
    }
    const he = this.he; he.ball = this.done ? null : b; he.now = pn / 1000; this.hole.update(live ? t - P.DT : t, dt, he); // препятствия рисуются в тот же миг, что и мяч
    this.drawAim(t); this.fx.update(dt); this.cam(dt); this.v.move(dt, this.k); this.ui.hud(this, now);
  }
  sunk() { this.done = true; this.sunkAt = performance.now(); this.drop(); const n = Math.max(1, this.n), h = this.b.alt ? this.map.h2 : this.map.h; this.conn.send({ t: 'in', n }); sfx(n === 1 ? 'ace' : 'sunk'); buzz([20, 40, 60]); this.fx.burst(h[0], .3, -h[1], 60, ['#ff5a5f', '#ffc62e', '#3aa0ff', '#9b6bff', '#5cc46a', '#fff'], { flat: 1, s: .1, up: 5, v: 2.6, l: 1.5, g: 6 }); this.ui.sunk(n, this.map.par); if (n <= this.map.par) store.track('par'); if (n < this.map.par) store.track('birdie'); }
  event(e, k, o) {
    const b = this.b, m = this.balls.get(this.conn.me)?.m; if (!m) return;
    if (e === 'wall') { if (b.cube) this.soon = true; if (k > 1) { sfx('wall', k); m.sq = Math.max(m.sq, Math.min(.5, k * .05)); if (k > 5) this.fx.burst(b.x, .3, -b.y, 4, ['#fff'], { s: .05, up: 1.5, v: 1.2, l: .4 }); } return; }
    if (e !== 'land') this.soon = true;
    if (e === 'bump') { sfx('bump'); buzz(12); o.hitT = performance.now() / 1000; m.sq = .6; } else if (e === 'mover') { sfx('mover'); m.sq = .6; if (k > 4) buzz(20); }
    else if (e === 'ob') { sfx('lip'); this.ui.hint('Мимо дорожки. Бей ещё раз'); }
    else if (e === 'splash') { sfx('splash'); buzz(40); this.n = Math.min(MAXSTROKES, this.n + 1); this.conn.send({ t: 'st', n: this.n }); const c = THEME[this.map.world].liq, p = this.pb; this.fx.burst(p.x, .2, -p.y, 24, [c, '#fff', c], { s: .09, up: 4 }); this.ui.hint('Бульк. Плюс удар'); } else if (e !== 'sunk') sfx(e, k);
    if (e === 'pad' || e === 'portal') { m.sq = .7; this.fx.burst(b.x, .3, -b.y, 10, ['#fff', '#5ff0ff'], { s: .06 }); }
  }
  // Столкновение моего мяча с чужими. По сети его считает тот, кто катится быстрее, второй получает готовый толчок. Боты сами не считают, поэтому за них считаем здесь.
  touch(now) {
    const b = this.b, s = P.speed(b), net = this.conn.online; if (b.z > .4 || b.sunk || (net && s < .25)) return; const st = this.map.s; if (Math.hypot(b.x - st[0], b.y - st[1]) < 1) return;
    for (const [id, q] of this.balls) {
      if (id === this.conn.me || q.done || !q.p?.on || !q.seen) continue; const o = q.s, r = b.r + o.r, qx = o.x + q.ox, qy = o.y + q.oy, dx = qx - b.x, dy = qy - b.y; if (dx > r || dx < -r || dy > r || dy < -r || o.z > .4 || o.sunk) continue;
      const d = Math.hypot(dx, dy); if (d >= r || d < 1e-4 || Math.hypot(qx - st[0], qy - st[1]) < 1) continue; const nx = dx / d, ny = dy / d, vn = (b.vx - o.vx) * nx + (b.vy - o.vy) * ny; if (vn < .15 || (net && P.speed(o) > s)) continue;
      const out = Math.min(r - d, .12); b.x -= nx * out; b.y -= ny * out; if (now - (this.bcd[id] || 0) < 200) continue; this.bcd[id] = now;
      const m1 = (P.BR / b.r) ** 2, m2 = q.ef.freeze > now ? 0 : (P.BR / o.r) ** 2, j = 1.84 * vn / (m1 + m2); b.vx -= nx * j * m1; b.vy -= ny * j * m1; b.still = 0; this.soon = true; sfx('wall', Math.min(8, 2 + vn)); buzz(15); q.m.sq = .5; this.balls.get(this.conn.me).m.sq = .4; if (!m2) continue;
      q.hx = o.x; q.hy = o.y; q.hold = now + 220 + this.lag * 1000; o.vx += nx * j * m2; o.vy += ny * j * m2; o.still = 0; q.hn = 0; q.at = performance.now() + this.lag * 1000; this.conn.send({ t: 'bump', to: id, vx: nx * j * m2, vy: ny * j * m2 });
    }
  }
  drawAim(t) {
    const a = this.aim && this.pullVec(), ok = a && this.canShoot(); this.dots.visible = this.pull.visible = !!ok; this.ui.power(ok ? Math.max(.01, a.pow) : 0); if (!ok) return; const b = this.b, d = this.d, col = this.pull.material.color; if (a.pow < .4) col.copy(this.ink).lerp(WARM, a.pow / .4); else col.copy(WARM).lerp(HOT, Math.min(1, (a.pow - .4) / .5));
    const L = .5 + a.pow * 1.9; this.pull.position.set(b.x - Math.cos(a.ang) * (b.r + .1 + L / 2), .2, -(b.y - Math.sin(a.ang) * (b.r + .1 + L / 2))); this.pull.rotation.y = a.ang; this.pull.scale.set(L, 1, .13 + a.pow * .1);
    // траектория: статичная копия карты, без движущихся препятствий и зон
    const c = Object.assign(this.pv, b); c.magnet = c.alt = false; P.shoot(c, a.ang, a.pow); const max = 1.6 + a.pow * 3.6; let run = 0, acc = .1, i = 0;
    for (let k = 0; k < 260 && i < N && run < max && !c.sunk; k++) { const x = c.x, y = c.y; P.step(c, this.CS, t, none, half); const q = Math.hypot(c.x - x, c.y - y); run += q; acc += q; if (acc > .34) { acc = 0; const s = .085 * (1 - .6 * run / max); d.position.set(c.x, .2, -c.y); d.scale.set(s, 1, s); d.rotation.set(0, 0, 0); d.updateMatrix(); this.dots.setMatrixAt(i++, d.matrix); } if (q < 1e-5) break; }
    this.dots.count = i; this.dots.instanceMatrix.needsUpdate = true;
  }
}
