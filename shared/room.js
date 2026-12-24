// Правила матча. Один и тот же код работает на сервере Cloudflare и локально (игра с ботами).
import { MAPS, WORLDS, LIMIT } from './maps.js';
export const PRANKS = ['freeze', 'cube', 'shift', 'reverse', 'giant', 'kick', 'ink', 'magnet'];
export const PRANK_MS = { freeze: 4000, cube: 14000, shift: 14000, reverse: 15000, giant: 10000, kick: 300, ink: 6000, magnet: 15000 };
export const MAXP = 4, MAXSTROKES = 10, BOX_MS = 12000, LOBBY_KEEP = 90e3;
// После подлянки у жертвы иммунитет к такой же (сверх её действия), и не больше MAXFX чужих эффектов разом
export const IMMUNE_MS = { freeze: 10000, kick: 4000 }, IMMUNE = 6000, MAXFX = 3;
// Чьё действие ещё идёт: по записям иммунитета. «Наоборот» тратится ударом, о нём сервер не знает
export const running = (im, n) => Object.entries(im || {}).map(([k, t]) => [k, t - (IMMUNE_MS[k] ?? IMMUNE)]).filter(([k, t]) => t > n && k !== 'reverse' && k !== 'kick');
export const RUSH = 45000, LASTCALL = 30000; // добивание после первого финиша; когда из трёх-четырёх остался один
const LATE = 25000, STRONG = ['shift', 'reverse', 'giant', 'cube', 'magnet'];
const total = p => p.sc.reduce((a, b) => a + (b || 0), 0);
const num = (v, a, b) => { v = typeof v === 'number' ? v : NaN; return isFinite(v) ? Math.max(a, Math.min(b, v)) : 0; };
// Только строки и числа: String({ toString: 1 }) бросает исключение. Невидимые и разворачивающие текст знаки убираем
const str = (v, n) => typeof v !== 'string' && typeof v !== 'number' ? '' : [...String(v).slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufe00-\ufe0f<>]/g, '').trim()].slice(0, n).join('');
const cleanLook = l => { l = l && typeof l === 'object' ? l : {}; return { c: str(l.c, 16), b: str(l.b, 16), h: str(l.h, 16), t: str(l.t, 16) }; };

export class Room {
  constructor({ send, now = Date.now, rnd = Math.random, onPhase = () => { } }) {
    Object.assign(this, { send, now, rnd, onPhase });
    this.players = []; this.phase = 'lobby'; this.set = { n: 6, w: 'mix' }; this.list = []; this.i = 0; this.t0 = 0; this.end = 0; this.match = ''; this.boxes = []; this.seen = []; this.first = false; this.closeAt = 0; this.emptyAt = now();
  }
  dump() { const { players, phase, set, list, i, t0, end, match, closeAt, first, boxes, seen } = this; return { players: players.map(p => ({ ...p, on: false })), phase, set, list, i, t0, end, match, closeAt, first, boxes, seen }; }
  load(d) { Object.assign(this, d); this.seen ||= []; this.players.forEach(p => { p.on = p.bot || false; p.off = this.now(); }); if (this.list.some(i => !MAPS[i])) { this.phase = 'lobby'; this.list = []; this.i = 0; this.end = 0; } this.boxes = this.map ? this.map.q.map((_, i) => this.boxes?.[i] || 0) : []; }
  get map() { return MAPS[this.list[this.i]]; }
  get host() { return (this.players.find(p => p.on && !p.bot) || this.players[0])?.id; }
  all(m, but) { for (const p of this.players) if (p.on && !p.bot && p.id !== but) this.send(p.id, m); }
  state() {
    return { t: 'state', now: this.now(), phase: this.phase, set: this.set, list: this.list, i: this.i, t0: this.t0, end: this.end, match: this.match, host: this.host, boxes: this.boxes, rank: this.rank(),
      players: this.players.filter(p => p.on || this.phase !== 'lobby').map(p => ({ id: p.id, name: p.name, look: p.look, slot: p.slot, on: p.on, bot: p.bot, sc: p.sc, n: p.n, done: p.done, ready: p.ready, held: p.held, best: p.best, v: p.v, tm: Math.round((p.tm || 0) * 10) / 10, im: p.im || {}, late: !!p.late, miss: !!p.auto || p.sc[this.i] > MAXSTROKES })) };
  }
  get key() { return this.match + ':' + this.i; }
  // Места: сумма ударов, затем попадания с одного, затем кто быстрее закатывал. Полная ничья остаётся ничьей
  rank() { return [...this.players].sort((a, b) => total(a) - total(b) || b.best - a.best || (a.tm || 0) - (b.tm || 0)).map(p => p.id); }
  sync() { this.all(this.state()); }
  // id: постоянный ключ устройства внутри комнаты. Возвращает текст ошибки или null
  join(id, m, bot = false) {
    let p = this.players.find(p => p.id === id);
    if (p) { p.on = true; if (!p.done) this.closeAt = 0; p.name = str(m.name, 12) || p.name; p.look = cleanLook(m.look); }
    else {
      if (this.players.length >= MAXP) { const gone = this.phase === 'lobby' ? this.players.find(p => !p.on) : this.players.find(p => !p.on && this.now() - p.off > 60000); if (!gone) return 'full'; this.players = this.players.filter(q => q !== gone); }
      this.wake(); // до проверки «время почти вышло»
      const slot = [0, 1, 2, 3].find(s => !this.players.some(p => p.slot === s));
      p = { id, name: str(m.name, 12) || 'Игрок ' + (slot + 1), look: cleanLook(m.look), slot, on: true, bot, sc: [], n: 0, done: false, ready: false, held: [], off: 0, best: 0, tm: 0, im: {}, late: false };
      // Кто зашёл посреди матча, получает за пропущенные лунки худший результат стола, чтобы было честно
      if (this.phase !== 'lobby') { const upto = this.phase === 'play' ? this.i : this.i + 1; for (let k = 0; k < upto; k++) p.sc[k] = Math.max(MAPS[this.list[k]].par, ...this.players.map(q => q.sc[k] || 0)); if (this.phase !== 'play') p.done = true;
        // На лунке, где время почти вышло, новичок смотрит и играет со следующей
        else if (this.closeAt || this.end - this.now() < LATE) p.done = p.late = true; }
      this.players.push(p);
    }
    this.wake();
    if (!bot) this.send(id, { t: 'you', id }); this.sync(); this.check(); return null;
  }
  // Пока в комнате никого не было, часы лунки стояли: сдвигаем конец фазы
  wake() { if (!this.emptyAt) return; const gap = this.now() - this.emptyAt; if (this.end) this.end += gap; if (this.closeAt) this.closeAt += gap; this.emptyAt = 0; }
  leave(id, forever = false) {
    const p = this.players.find(p => p.id === id); if (!p) return;
    p.on = false; p.off = forever ? 0 : this.now();
    // Вышел сам посреди матча: счёт хранится, вернуться можно по коду, но место сразу доступно другим. В лобби при обрыве место держится LOBBY_KEEP
    if (forever && this.phase === 'lobby') this.players = this.players.filter(q => q !== p);
    if (!this.players.some(p => p.on && !p.bot)) this.emptyAt = this.now();
    this.check(); this.sync();
  }
  // Набор лунок: сначала не игранные в прошлых матчах, миры вперемешку, сложность по нарастающей, злая в конце
  pick(n) {
    const sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a.sort((x, y) => this.seen.indexOf(x.id) - this.seen.indexOf(y.id)); };
    const mix = this.set.w === 'mix', own = sh(MAPS.filter(m => mix || m.world === this.set.w)), out = [], used = {};
    const take = (l, k) => { while (k > 0) { const c = l.filter(m => !out.includes(m)); if (!c.length) return; const s = x => (used[x.world] || 0) * 1000 + this.seen.indexOf(x.id); const m = mix ? c.reduce((a, b) => s(b) < s(a) ? b : a) : c[0]; used[m.world] = (used[m.world] || 0) + 1; out.push(m); k--; } };
    const evil = Math.max(1, Math.floor(n / 4)), easy = Math.min(2, Math.floor(n / 3));
    take(own.filter(m => m.hard === 2), evil); take(own.filter(m => !m.hard), easy); take(own, n - out.length);
    if (out.length < n) take(sh(MAPS), n - out.length); // в мире 8 карт, девятая гостевая
    return out.sort((a, b) => a.par + (a.hard || 0) - b.par - (b.hard || 0)).map(m => m.id);
  }
  start() {
    this.list = this.pick(this.set.n); this.seen = [...this.seen.filter(x => !this.list.includes(x)), ...this.list].slice(-36); this.i = 0; this.match = Math.floor(this.rnd() * 1e9).toString(36) + this.now().toString(36);
    this.players = this.players.filter(p => p.on); for (const p of this.players) { p.sc = []; p.best = 0; p.tm = 0; } this.hole();
  }
  hole() {
    this.first = false; this.closeAt = 0; this.phase = 'play'; this.t0 = this.now() + 3800; this.end = this.t0 + (LIMIT + Math.max(0, this.map.par - 4) * 15) * 1000; this.boxes = this.map.q.map(() => 0);
    for (const p of this.players) { p.n = 0; p.done = false; p.auto = false; p.ready = false; p.held = []; p.v = null; p.im = {}; p.late = false; } this.onPhase(); this.sync();
  }
  // made: мяч в лунке. Кто исчерпал удары, получает на один больше лимита и не торопит остальных
  finish(p, n, made = true) {
    p.done = true; p.n = Math.min(n, MAXSTROKES); p.sc[this.i] = made ? n : MAXSTROKES + 1; p.tm = (p.tm || 0) + Math.max(0, this.now() - this.t0) / 1000; if (made && n <= 1) p.best++;
    if (made && !this.first) { this.first = true; this.end = Math.min(this.end, this.now() + RUSH); }
    if (this.first && this.players.filter(q => q.on).length > 2 && this.players.filter(q => q.on && !q.done).length === 1) this.end = Math.min(this.end, this.now() + LASTCALL);
  }
  // Чем сильнее отстаёт игрок, тем чаще ему выпадают сильные подлянки. Две одинаковые в руку почти не приходят
  roll(p) {
    if (!this.players.some(q => q !== p && q.on && !q.done)) return 'magnet';
    const o = this.players.filter(q => q !== p && q.on), k = Math.max(-1, Math.min(1, (total(p) - o.reduce((a, q) => a + total(q), 0) / o.length) / 4));
    const w = PRANKS.map(x => (STRONG.includes(x) ? 1 + .6 * k : 1 - .3 * k) * (p.held.includes(x) ? .2 : 1)); let r = this.rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return PRANKS[i]; return PRANKS[0];
  }
  open(q, kind, n) { const im = q.im ||= {}; if (im[kind] > n) return false; let k = 0; for (const x in im) if (im[x] - (IMMUNE_MS[x] ?? IMMUNE) > n) k++; return k < MAXFX; }
  check() {
    if (this.phase === 'play') { const act = this.players.filter(p => p.on); if (act.length && act.every(p => p.done) && !this.closeAt) this.closeAt = this.now() + 1600; }
    if (this.phase === 'res') { const act = this.players.filter(p => p.on && !p.bot); if (act.length && act.every(p => p.ready)) this.next(); }
  }
  results() {
    const i = this.i, par = this.map.par, secs = Math.max(0, this.now() - this.t0) / 1000;
    // Не успел: удары +2, но не меньше par + 3, чтобы простоять лунку было невыгодно
    for (const p of this.players) if (!p.done) { p.sc[i] = Math.min(MAXSTROKES + 1, Math.max(p.n + 2, par + 3)); p.tm = (p.tm || 0) + secs; p.done = true; p.auto = true; }
    for (const p of this.players) if (p.late) { p.sc[i] = Math.max(par, ...this.players.map(q => q.late ? 0 : q.sc[i] || 0)); p.late = false; }
    this.closeAt = 0; this.first = false; for (const p of this.players) p.ready = false;
    this.phase = 'res'; this.end = this.now() + 12000; this.onPhase(); this.sync();
  }
  next() { if (this.i + 1 >= this.list.length) { this.phase = 'final'; this.end = 0; for (const p of this.players) p.ready = false; this.onPhase(); this.sync(); } else { this.i++; this.hole(); } }
  tick() {
    const n = this.now(); if (this.emptyAt) return;
    if (this.phase === 'lobby') { if (this.players.some(p => !p.on && n - p.off > LOBBY_KEEP)) this.players = this.players.filter(p => p.on || n - p.off <= LOBBY_KEEP); }
    else if (this.phase === 'play' && ((this.closeAt && n >= this.closeAt) || n >= this.end)) this.results();
    else if (this.phase === 'res' && n >= this.end) this.next();
  }
  msg(id, m) {
    const p = this.players.find(p => p.id === id); if (!p || !m || typeof m !== 'object') return;
    if (m.h !== undefined && m.h !== this.key) return; // опоздавшее сообщение с прошлой лунки
    const n = this.now(), live = this.phase === 'play' && n >= this.t0 - 300;
    switch (m.t) {
      case 'ping': this.send(id, { t: 'pong', c: num(m.c, 0, 1e15), s: n }); break;
      case 'look': p.look = cleanLook(m.look); p.name = str(m.name, 12) || p.name; this.sync(); break;
      case 'set': if (id === this.host && this.phase === 'lobby') { if ([3, 6, 9].includes(m.n)) this.set.n = m.n; if (m.w === 'mix' || WORLDS.some(w => w.id === m.w)) this.set.w = m.w; this.sync(); } break;
      case 'start': if (id === this.host && this.phase === 'lobby') this.start(); break;
      case 'p': if (live && !p.done && Array.isArray(m.v)) { p.v = m.v.slice(0, 5).map(x => Math.round(num(x, -99, 99) * 1000) / 1000); this.all({ t: 'p', id, v: p.v }, id); } break;
      case 'st': if (live && !p.done) { p.n = Math.max(p.n, Math.round(num(m.n, 0, MAXSTROKES))); this.all({ t: 'st', id, n: p.n }, id); if (p.n >= MAXSTROKES && m.last) { this.finish(p, MAXSTROKES, false); this.sync(); this.check(); } } break;
      case 'in': { const k = Math.round(num(m.n, Math.max(1, p.n), MAXSTROKES)) || Math.max(1, p.n);
        // Загнал во время обрыва, а лунка закрылась по времени: возвращаем настоящий счёт
        if (this.phase === 'res' && p.auto && m.h) { p.auto = false; p.n = k; p.sc[this.i] = k; if (k <= 1) p.best++; this.sync(); }
        else if (live && !p.done) { this.finish(p, k); this.all({ t: 'in', id, n: p.n }); this.sync(); this.check(); } break; }
      case 'box': { const i = num(m.i, -1, 99) | 0; if (live && !p.done && i >= 0 && i < this.boxes.length && n >= this.boxes[i]) { this.boxes[i] = n + BOX_MS; let kind = null; if (p.held.length < 2) { kind = this.roll(p); p.held.push(kind); } this.all({ t: 'box', i, id, kind, until: this.boxes[i] }); } break; }
      case 'use': {
        const s = num(m.slot, -1, 9) | 0, kind = p.held[s]; if (!live || p.done || !kind) break;
        let to; if (kind === 'magnet') to = [p]; else if (kind === 'shift') to = this.players.filter(q => q !== p && q.on && !q.done); else to = this.players.filter(q => q.id === m.to && q !== p && q.on && !q.done);
        if (!to.length) { this.send(id, { t: 'nope' }); break; }
        if (kind !== 'magnet') { const hit = to.filter(q => this.open(q, kind, n)); if (!hit.length) { this.send(id, { t: 'nope', why: 'immune', to: to.map(q => q.id), until: Math.max(...to.map(q => q.im[kind] || 0)) }); break; } to = hit; for (const q of to) q.im[kind] = n + PRANK_MS[kind] + (IMMUNE_MS[kind] ?? IMMUNE); }
        p.held.splice(s, 1); this.all({ t: 'prank', from: id, to: to.map(q => q.id), kind, until: n + PRANK_MS[kind], held: p.held, im: Object.fromEntries(to.map(q => [q.id, q.im?.[kind] || 0])) });
        for (const q of to) if (q.bot) this.botPrank?.(q.id, kind, n + PRANK_MS[kind]); break;
      }
      case 'bump': { const q = this.players.find(q => q.id === m.to); if (n - (p.bAt || 0) > 1000) { p.bAt = n; p.bN = 0; } if (live && ++p.bN <= 8 && q && q.on && !q.done && q !== p) { const e = { t: 'bump', id, vx: num(m.vx, -14, 14), vy: num(m.vy, -14, 14) }; if (q.bot) this.botBump?.(q.id, e); else this.send(q.id, e); } break; }
      case 'emo': if (n - (p.emoAt || 0) > 500) { p.emoAt = n; this.all({ t: 'emo', id, e: Math.round(num(m.e, 0, 7)) }); } break;
      case 'next': if (this.phase === 'res') { p.ready = true; this.sync(); this.check(); } break;
      case 'again': if (this.phase === 'final' && id === this.host) { this.phase = 'lobby'; this.players = this.players.filter(p => p.on); for (const p of this.players) { p.sc = []; p.done = false; p.late = false; } this.onPhase(); this.sync(); } break;
    }
  }
}
