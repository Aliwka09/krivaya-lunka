// Правила матча. Один и тот же код работает на сервере Cloudflare и локально (игра с ботами).
import { MAPS, WORLDS, LIMIT, NEW } from './maps.js';
import { MODES, RACE, racing, sum } from './modes.js';
import { MOVERS } from './physics.js';
import { Ask, QLIMIT, QRUSH, QLAST } from './ask.js';
export const PRANKS = ['freeze', 'cube', 'reverse', 'giant', 'kick', 'ink', 'magnet', 'soap', 'blind', 'ghost', 'mirror'];
// Шалости зрителя: одна за лунку. tomato шлёпается на экран, gust слегка сдувает мяч, luck помогает следующему удару
export const JESTS = ['tomato', 'gust', 'luck'], GOOD = ['magnet', 'luck', 'ghost', 'mirror']; // soap: мыло, мяч скользит; blind: прицел без точек; ghost: сквозь препятствия; mirror: следующая подлянка вернётся тому, кто её пустил
export const PRANK_MS = { freeze: 4000, cube: 14000, reverse: 15000, giant: 10000, kick: 300, ink: 6000, magnet: 15000, tomato: 3000, gust: 300, luck: 25000, soap: 14000, blind: 20000, ghost: 15000, mirror: 40000 };
// Хаос: кубики возвращаются быстрее, долгие подлянки длятся в полтора раза дольше
export const CHAOS_BOX = 4000, CHAOS_LONG = 1.5, LONG = ['cube', 'reverse', 'giant', 'ink', 'soap', 'blind'];
// Все зрители вместе трогают одного игрока не чаще, чем раз в HUSH: последнего не затравить
export const HUSH = 7000, RACE_MAX = 99;
export const MAXP = 4, MAXSTROKES = 15, BOX_MS = 12000, LOBBY_KEEP = 90e3;
// После подлянки у жертвы иммунитет к такой же (сверх её действия), и не больше MAXFX чужих эффектов разом
export const IMMUNE_MS = { freeze: 10000, kick: 4000, tomato: 8000, gust: 8000 }, IMMUNE = 6000, MAXFX = 3;
// Чьё действие ещё идёт: по записям иммунитета. «Наоборот» тратится ударом, о нём сервер не знает
export const running = (im, n) => Object.entries(im || {}).map(([k, t]) => [k, t - (IMMUNE_MS[k] ?? IMMUNE)]).filter(([k, t]) => t > n && !['reverse', 'kick', 'gust', 'blind'].includes(k));
export const RUSH = 60000, LASTCALL = 30000; // добивание после первого финиша; когда из трёх-четырёх остался один
const LATE = 25000, STRONG = ['reverse', 'giant', 'cube', 'magnet', 'soap', 'ghost'];
// У «Мусабаки» свой мир: он выбирается вместе с режимом, но поменять его можно
export const homeWorld = (g, was, w) => !WORLDS.some(x => x.id === 'noor') ? w : g === 'quiz' && w === 'mix' ? 'noor' : was === 'quiz' && g !== 'quiz' && w === 'noor' ? 'mix' : w;
const total = p => sum(p.sc), alive = p => p.out == null;
const num = (v, a, b) => { v = typeof v === 'number' ? v : NaN; return isFinite(v) ? Math.max(a, Math.min(b, v)) : 0; };
// Только строки и числа: String({ toString: 1 }) бросает исключение. Невидимые и разворачивающие текст знаки убираем
const str = (v, n) => typeof v !== 'string' && typeof v !== 'number' ? '' : [...String(v).slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufe00-\ufe0f<>]/g, '').trim()].slice(0, n).join('');
const cleanLook = l => { l = l && typeof l === 'object' ? l : {}; return { c: str(l.c, 16), b: str(l.b, 16), h: str(l.h, 16), t: str(l.t, 16) }; };

export const GRACE_OFF = 15000; // столько ждём пропавшего, если остался один игрок
export class Room {
  constructor({ send, now = Date.now, rnd = Math.random, onPhase = () => { } }) {
    Object.assign(this, { send, now, rnd, onPhase });
    this.players = []; this.phase = 'lobby'; this.set = { n: 6, w: 'mix', g: 'classic', d: 1 }; this.ser = false; this.lone = false; this.list = []; this.i = 0; this.t0 = 0; this.end = 0; this.match = ''; this.boxes = []; this.seen = []; this.first = false; this.closeAt = 0; this.emptyAt = now(); this.trust = false; this.cut = null; this.wait = 0; this.qused = []; this.fl = null; this.bt = []; this.ask = new Ask(this); // ask: вопросы «Мусабаки»; trust: игра с ботами, пути мячей не шлются
  }
  dump() { const { cut, players, phase, set, list, i, t0, end, match, closeAt, first, boxes, seen, ser, lone, qused, fl } = this; return { players: players.map(p => ({ ...p, on: false })), cut, phase, set, list, i, t0, end, match, closeAt, first, boxes, seen, ser, lone, qused, fl }; }
  load(d) { Object.assign(this, d); this.seen ||= []; this.qused ||= []; this.bt = []; this.set.g ||= 'classic'; this.set.d ??= 1; this.players.forEach(p => { p.on = p.bot || false; p.off = this.now(); }); if (this.list.some(i => !MAPS[i])) { this.phase = 'lobby'; this.list = []; this.i = 0; this.end = 0; } this.boxes = this.map ? this.map.q.map((_, i) => this.boxes?.[i] || 0) : []; }
  get map() { return MAPS[this.list[this.i]]; }
  get moving() { return (this.map?.o || []).some(o => MOVERS.includes(o.t) || o.t === 'laser'); } // ghost («Насквозь») нужен только там, где что-то движется
  get host() { return (this.players.find(p => p.on && !p.bot) || this.players[0])?.id; }
  all(m, but) { for (const p of this.players) if (p.on && !p.bot && p.id !== but) this.send(p.id, m); }
  state() {
    return { t: 'state', now: this.now(), pre: this.phase === 'lobby' || this.phase === 'final' ? this.plan()[0] : undefined, phase: this.phase, set: this.set, list: this.list, i: this.i, t0: this.t0, end: this.end, match: this.match, host: this.host, boxes: this.boxes, rank: this.rank(), last: this.last, ser: this.ser, lone: this.lone, cut: this.cut, wait: this.wait,
      players: this.players.filter(p => p.on || this.phase !== 'lobby').map(p => ({ id: p.id, name: p.name, look: p.look, slot: p.slot, on: p.on, bot: p.bot, sc: p.sc, n: p.n, done: p.done, ready: p.ready, held: p.held, best: p.best, v: p.v, tm: Math.round((p.tm || 0) * 10) / 10, im: p.im || {}, late: !!p.late, from: p.from || 0, miss: p.done && !p.made, pl: this.place(p), pt: p.pt || [], ws: p.ws || [], out: p.out ?? null, jest: !!p.jest, ...(this.ask.on ? { qs: p.qz?.s || '', qa: p.qz?.s === 'ask' ? p.qz.ask : 0, qk: p.qk || 0, hl: p.hl || 0, sh: p.sh ? 1 : 0, hx: p.hx || 0, tk: p.tk || 0, cn: p.cn || 0 } : {}) })) };
  }
  get max() { return racing(this.set.g) ? RACE_MAX : MAXSTROKES; }
  // Эта лунка последняя? На вылет играют, пока не останется один
  get last() { return this.i + 1 >= this.list.length || (this.set.g === 'out' && !this.lone && this.players.filter(alive).length < 2); }
  get key() { return this.match + ':' + this.i; }
  // Кто выше. Классика и хаос: сумма ударов, затем попадания с одного, затем кто быстрее. Гонка: очки, затем быстрее. Мусабака: очки, верные ответы, затем быстрее.
  // На вылет: кто продержался дольше, в дуэли кто взял больше лунок. Полная ничья остаётся ничьей
  // При равенстве выше тот, кто играл с начала
  cmp(a, b) {
    if (this.cut) { const d = this.cut.ids.includes(a.id) - this.cut.ids.includes(b.id); if (d) return d; } // бросивший матч всегда ниже оставшегося
    const t = (a.from || 0) - (b.from || 0) || (a.tm || 0) - (b.tm || 0); if (racing(this.set.g)) return sum(b.pt) - sum(a.pt) || (this.ask.on ? (b.qk || 0) - (a.qk || 0) : 0) || t;
    if (this.set.g === 'out' && !this.lone) { const o = p => alive(p) ? 1e9 : p.out; return o(b) - o(a) || sum(b.ws) - sum(a.ws) || total(a) - total(b) || t; }
    return total(a) - total(b) || b.best - a.best || t;
  }
  place(p, l = this.players) { return l.filter(q => this.cmp(q, p) < 0).length; }
  places(l) { return l.map(p => this.place(p, l)); }
  rank() { return [...this.players].sort((a, b) => this.cmp(a, b)).map(p => p.id); }
  sync() { this.all(this.state()); }
  // id: постоянный ключ устройства внутри комнаты. Возвращает текст ошибки или null
  join(id, m, bot = false) {
    let p = this.players.find(p => p.id === id);
    if (p) { p.on = true; if (!p.done) this.closeAt = 0; p.name = str(m.name, 12) || p.name; p.look = cleanLook(m.look); }
    else {
      if (this.players.length >= MAXP) { const gone = this.phase === 'lobby' ? this.players.find(p => !p.on) : this.players.find(p => !p.on && this.now() - p.off > 60000); if (!gone) return 'full'; this.players = this.players.filter(q => q !== gone); }
      this.wake(); // до проверки «время почти вышло»
      const slot = [0, 1, 2, 3].find(s => !this.players.some(p => p.slot === s));
      p = { id, name: str(m.name, 12) || 'Игрок ' + (slot + 1), look: cleanLook(m.look), slot, on: true, bot, sc: [], n: 0, done: false, ready: false, held: [], off: 0, best: 0, tm: 0, im: {}, late: false, pt: [], ws: [], out: null, made: false, ht: 0, jest: false, from: 0 };
      // Кто зашёл посреди матча, получает за пропущенные лунки худший результат стола, чтобы было честно
      if (this.phase !== 'lobby' && this.set.g === 'out' && !this.lone) { p.out = -1; p.from = 99; p.done = true; for (let k = 0; k <= this.i; k++) p.sc[k] = 0; } // на вылет посреди матча не вступить, зато можно шалить
      else if (this.phase !== 'lobby') { const upto = this.phase === 'play' ? this.i : this.i + 1; for (let k = 0; k < upto; k++) p.sc[k] = Math.max(MAPS[this.list[k]].par, ...this.players.map(q => q.sc[k] || 0)), p.pt[k] = Math.min(...this.players.map(q => q.pt?.[k] || 0)); if (this.phase !== 'play') p.done = true;
        // На лунке, где время почти вышло, новичок смотрит и играет со следующей
        else if (this.closeAt || this.end - this.now() < (this.ask.on ? LATE + 15000 : LATE)) p.done = p.late = true; p.from = this.phase === 'play' && !p.late ? this.i : this.i + 1; } // from: с какой лунки играет сам
      this.players.push(p);
    }
    this.wake(); if (!bot && m.qs) this.ask.recall(p, m.qs);
    if (!bot) { this.send(id, { t: 'you', id }); for (const q of this.players) if (q !== p && q.tr) this.send(id, { t: 'p', id: q.id, h: this.key, ...q.tr }); } // вернулся: чужие мячи докатываются, а не перескакивают
    this.sync(); if (this.ask.on) { this.ask.join(p); this.ask.bills(p); } this.check(); return null;
  }
  // Пока в комнате никого не было, часы лунки стояли: сдвигаем конец фазы
  wake() { if (!this.emptyAt) return; const gap = this.now() - this.emptyAt; if (this.end) this.end += gap; if (this.closeAt) this.closeAt += gap; this.ask.wake(gap); for (const p of this.players) if (!p.on && p.off) p.off = Math.min(this.now(), p.off + gap); this.emptyAt = 0; } // и ждать друга начинаем заново: оба могли уйти в мессенджер
  leave(id, forever = false) {
    const p = this.players.find(p => p.id === id); if (!p) return;
    p.on = false; p.off = forever ? 0 : this.now(); this.ask.leave(p);
    // Вышел сам посреди матча: счёт хранится, вернуться можно по коду, но место сразу доступно другим. В лобби при обрыве место держится LOBBY_KEEP
    if (forever && this.phase === 'lobby') this.players = this.players.filter(q => q !== p);
    if (!this.players.some(p => p.on && !p.bot)) this.emptyAt = this.now();
    this.check(); this.sync();
  }
  // Набор лунок: сначала не игранные в прошлых матчах, миры вперемешку, сложность по нарастающей, злая в конце
  pick(n) {
    const sh = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a.sort((x, y) => this.seen.indexOf(x.id) - this.seen.indexOf(y.id)); };
    const mix = this.set.w === 'mix', own = sh(MAPS.filter(m => mix || m.world === this.set.w)), out = [], used = {}, fresh = m => m.id >= NEW && !this.seen.includes(m.id); // ещё не виденные новые карты идут первыми, но не больше половины матча
    const take = (l, k) => { while (k > 0) { const c = l.filter(m => !out.includes(m)); if (!c.length) return; const s = x => (used[x.world] || 0) * 1000 + this.seen.indexOf(x.id) - (fresh(x) && out.filter(fresh).length < n / 2 ? 500 : 0); const m = mix ? c.reduce((a, b) => s(b) < s(a) ? b : a) : c[0]; used[m.world] = (used[m.world] || 0) + 1; out.push(m); k--; } };
    const evil = Math.max(1, Math.floor(n / 4)), easy = Math.min(2, Math.floor(n / 3));
    take(own.filter(m => m.hard === 2), evil); take(own.filter(m => !m.hard), easy); take(own, n - out.length);
    if (out.length < n) take(sh(MAPS), n - out.length); // в мире меньше карт, чем нужно: добираем гостевыми
    return out.sort((a, b) => a.par + (a.hard || 0) - b.par - (b.hard || 0)).map(m => m.id);
  }
  // Набор лунок известен ещё в комнате: телефоны строят первую заранее, и матч начинается без паузы. Меняется вместе с настройками
  plan() {
    const k = this.players.filter(p => p.on).length, out = this.set.g === 'out' && k > 1, key = JSON.stringify([this.set, out ? k : 0]); if (this.nx?.key === key) return this.nx.list;
    const l = this.pick(out ? Math.max(2, k === 2 ? 3 : k - 1) : this.set.n); if (out) l.push(...this.pick(9).filter(x => !l.includes(x)).slice(0, 9 - l.length)); /* запас на полные ничьи */ this.nx = { key, list: l }; return l;
  }
  start() {
    this.cut = null; this.wait = 0; this.players = this.players.filter(p => p.on); const k = this.players.length, out = this.set.g === 'out' && k > 1; this.ser = out && k === 2; this.lone = this.set.g === 'out' && k < 2;
    this.qused = []; this.list = [...this.plan()]; this.nx = null; this.seen = [...this.seen.filter(x => !this.list.includes(x)), ...this.list].slice(-36);
    this.i = 0; this.match = Math.floor(this.rnd() * 1e9).toString(36) + this.now().toString(36);
    for (const p of this.players) this.fresh(p); this.hole();
  }
  fresh(p) { Object.assign(p, { sc: [], pt: [], ws: [], out: null, best: 0, tm: 0, ht: 0, made: false, late: false, done: false, jest: false, from: 0, qz: null, qc: {}, qk: 0, hl: 0, sr: 0, wr: 0, plus: 0, nx: {}, bl: [], sh: 0, tk: 0, hx: 0, hits: 0, kit: 0, held: [], cl: [], hd: 0, qn: 0, cn: 0, free: 0, fu: 0, gold: 0, lu: 0, lb: '' }); }
  hole() {
    this.first = false; this.closeAt = 0; this.phase = 'play'; this.t0 = this.now() + (this.i ? 3800 : 5400); this.end = this.t0 + ((this.ask.on ? QLIMIT : LIMIT) + Math.max(0, this.map.par - 4) * 15) * 1000; this.boxes = this.map.q.map(() => 0); this.bt = [];
    for (const p of this.players) { p.n = 0; p.done = false; p.auto = false; p.ready = false; if (!this.ask.on) p.held = []; p.v = p.tr = null; p.im = {}; p.gd = {}; p.mir = 0; p.hush = 0; p.late = false; p.made = false; p.ht = 0; p.jest = false; if (!alive(p)) { p.done = true; p.sc[this.i] = 0; } }
    // Хаос: у каждого уже есть подлянка. Вылетевший тоже получает одну
    for (const p of this.players) if (this.set.g === 'chaos' || !alive(p)) p.held = [this.roll(p)]; if (this.ask.on) this.ask.begin(); this.onPhase(); this.sync(); if (this.ask.on) this.ask.deal();
  }
  // made: мяч в лунке. Кто исчерпал удары, получает на один больше лимита и не торопит остальных
  finish(p, n, made = true) {
    this.ask.end(p); p.done = true; p.made = made; p.n = Math.min(n, this.max); p.sc[this.i] = made ? n : MAXSTROKES + 1; p.ht = Math.max(0, this.now() - this.t0); p.tm = (p.tm || 0) + p.ht / 1000; if (made && n <= 1) p.best++;
    if (made && !this.first) { this.first = true; this.end = Math.min(this.end, this.now() + (this.ask.on ? QRUSH : RUSH)); }
    if (this.first && this.players.filter(q => q.on && alive(q)).length > 2 && this.players.filter(q => q.on && !q.done).length === 1) this.end = Math.min(this.end, this.now() + (this.ask.on ? QLAST : LASTCALL));
  }
  // Чем сильнее отстаёт игрок, тем чаще ему выпадают сильные подлянки. Две одинаковые в руку почти не приходят
  roll(p) {
    if (!this.players.some(q => q !== p && q.on && !q.done)) return this.rnd() < .5 || !this.moving ? 'magnet' : 'ghost';
    const race = this.set.g === 'race', v = race ? q => -sum(q.pt) : total, o = this.players.filter(q => q !== p && q.on && alive(q)), k = alive(p) ? Math.max(-1, Math.min(1, (v(p) - o.reduce((a, q) => a + v(q), 0) / o.length) / 4)) : 0;
    const w = PRANKS.map(x => (STRONG.includes(x) ? 1 + .6 * k : 1 - .3 * k) * (p.held.includes(x) ? .2 : 1) * (x === 'ghost' && !this.moving ? 0 : 1)); let r = this.rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return PRANKS[i]; return PRANKS[0];
  }
  // Руки заняты, а кубик взят: вместо подлянки супер-помощь на следующий удар
  bonus(p, n) { const until = n + PRANK_MS.luck; (p.gd ||= {}).luck = until; this.all({ t: 'prank', box: 1, from: p.id, to: [p.id], kind: 'luck', until, held: p.held }); if (p.bot) this.botPrank?.(p.id, 'luck', until); }
  mark(q, kind, until) { (q.im ||= {})[kind] = until + (IMMUNE_MS[kind] ?? IMMUNE); }
  open(q, kind, n) { const im = q.im ||= {}; if (im[kind] > n) return false; let k = 0; for (const x in im) if (im[x] - (IMMUNE_MS[x] ?? IMMUNE) > n) k++; return k < MAXFX; }
  check() {
    if (this.phase === 'play') { const act = this.players.filter(p => p.on); if (act.length && act.every(p => p.done) && !this.closeAt) this.closeAt = this.now() + 1600; }
    if (this.phase === 'res') { const act = this.players.filter(p => p.on && !p.bot); if (act.length && act.every(p => p.ready)) this.next(); }
  }
  // Кто лучше на этой лунке: закатил, меньше ударов, на связи, быстрее
  duel(a, b) { const i = this.i; return b.made - a.made || a.sc[i] - b.sc[i] || b.on - a.on || a.ht - b.ht || (a.on ? 0 : b.off - a.off); }
  // Итог лунки по правилам режима. Можно звать повторно: запоздалое попадание пересчитает его начисто
  judge() {
    const i = this.i, g = this.set.g;
    if (racing(g)) { const l = this.players.filter(p => p.made).sort((a, b) => a.ht - b.ht); for (const p of this.players) (p.pt ||= [])[i] = p.made ? RACE[l.findIndex(q => q.ht === p.ht)] || 0 : 0; }
    if (g !== 'out' || this.lone) return; const l = this.players.filter(p => alive(p) || p.out === i); for (const p of l) { p.out = null; (p.ws ||= [])[i] = 0; } if (l.length < 2) return;
    // Кто вышел сам, выбывает сразу: оставшиеся не играют против пустоты
    const left = l.filter(p => !p.on && !p.off); if (left.length && l.some(p => p.on)) { for (const p of left) p.out = i; return; }
    l.sort((a, b) => this.duel(a, b)); const w = l.at(-1); if (!this.duel(l.at(-2), w)) return; // полная ничья: играем ещё одну
    if (!this.ser) w.out = i; else { l[0].ws[i] = 1; if (sum(l[0].ws) > 1) w.out = i; }
  }
  results() {
    const i = this.i, par = this.map.par, secs = Math.max(0, this.now() - this.t0) / 1000; for (const p of this.players) this.ask.end(p);
    // Не успел: удары +2, но не меньше par + 3, чтобы простоять лунку было невыгодно
    for (const p of this.players) if (!p.done) { p.sc[i] = Math.min(MAXSTROKES + 1, Math.max(p.n + 2, par + 3)); p.made = false; p.ht = secs * 1000; p.tm = (p.tm || 0) + secs; p.done = true; p.auto = true; }
    for (const p of this.players) if (p.late) { p.sc[i] = Math.max(par, ...this.players.map(q => q.late ? 0 : q.sc[i] || 0)); p.late = false; }
    this.judge(); this.closeAt = 0; this.first = false; for (const p of this.players) p.ready = false;
    this.phase = 'res'; this.end = this.now() + 12000; this.onPhase(); this.sync();
  }
  next() { if (this.last) { this.phase = 'final'; this.end = 0; for (const p of this.players) p.ready = false; this.onPhase(); this.sync(); } else { this.i++; this.hole(); } }
  // Остался один, остальные вышли. Кто вышел сам, того не ждём; у кого оборвалась связь, тому даём GRACE_OFF вернуться. Потом матч завершается
  alone(n) {
    if (this.trust || this.nocut || this.phase !== 'play' && this.phase !== 'res') { this.wait = 0; return false; } const h = this.players.filter(p => !p.bot && p.from !== 99), on = h.filter(p => p.on), off = h.filter(p => !p.on);
    if (on.length !== 1 || !off.length) { if (this.wait) { this.wait = 0; this.sync(); } return false; } const till = Math.max(...off.map(p => p.off ? p.off + GRACE_OFF : 0)); if (n >= till) { this.abort(off); return true; } if (this.wait !== till) { this.wait = till; this.sync(); } return false;
  }
  // Недоигранная лунка не считается никому. cut: кто вышел и сколько лунок сыграно
  abort(off) {
    for (const p of this.players) this.ask.end(p); if (this.phase === 'play') for (const p of this.players) { if (p.done && p.made && p.sc[this.i] === 1 && p.best) p.best--; p.tm = Math.max(0, (p.tm || 0) - (p.done && p.sc[this.i] ? p.ht / 1000 : 0)); if (this.set.g === 'out' && p.out === this.i) p.out = null; for (const k of ['sc', 'pt', 'ws']) if (p[k]?.length > this.i) p[k].length = this.i; }
    const holes = this.phase === 'play' ? this.i : this.i + 1; this.cut = { ids: off.map(p => p.id), names: off.map(p => p.name), holes }; this.i = Math.max(0, holes - 1); this.wait = 0; this.phase = 'final'; this.end = this.closeAt = 0; for (const p of this.players) p.ready = false; this.onPhase(); this.sync();
  }
  tick() {
    const n = this.now(); if (this.emptyAt || this.alone(n)) return;
    if (this.phase === 'lobby') { if (this.players.some(p => !p.on && n - p.off > LOBBY_KEEP)) this.players = this.players.filter(p => p.on || n - p.off <= LOBBY_KEEP); }
    else if (this.phase === 'play' && ((this.closeAt && n >= this.closeAt) || n >= this.end)) this.results();
    else if (this.phase === 'play' && this.ask.on) this.ask.tick(n);
    else if (this.phase === 'res' && n >= this.end) this.next();
  }
  msg(id, m) {
    const p = this.players.find(p => p.id === id); if (!p || !m || typeof m !== 'object') return;
    if (m.h !== undefined && m.h !== this.key) return; // опоздавшее сообщение с прошлой лунки
    const n = this.now(), live = this.phase === 'play' && n >= this.t0 - 300;
    switch (m.t) {
      case 'ping': this.send(id, { t: 'pong', c: num(m.c, 0, 1e15), s: n }); break;
      case 'look': p.look = cleanLook(m.look); p.name = str(m.name, 12) || p.name; this.sync(); break;
      case 'set': if (this.phase === 'lobby') { if ([3, 6, 9].includes(m.n)) this.set.n = m.n; if (MODES.some(g => g.id === m.g) && m.g !== this.set.g) { this.set.w = homeWorld(m.g, this.set.g, this.set.w); this.set.g = m.g; } if (m.w === 'mix' || WORLDS.some(w => w.id === m.w)) this.set.w = m.w; if ([0, 1, 2, 3].includes(m.d)) this.set.d = m.d; this.sync(); } break;
      case 'start': if (id === this.host && this.phase === 'lobby') this.start(); break;
      case 'p': { // путь мяча целиком, см. track.js; v: где он закончится
        const k = m.k; if (!live || p.done || !Array.isArray(k) || !k.length || k.length % 4 || k.length > 680 || (this.ask.on && !this.ask.path(p, m, k))) break;
        const c = k.map((x, i) => Math.round(i % 4 ? num(x, -20000, 20000) : num(x, 0, 1200))), n = c.length; p.v = [c[n - 3] / 200, c[n - 2] / 200, 0]; p.tr = { T: Math.round(num(m.T, 0, 3e5)), s: m.s ? 1 : 0, k: c }; this.all({ t: 'p', id, ...p.tr }, id); break;
      }
      case 'st': if (this.ask.on) { if (live && !p.done && this.ask.shot(p, { n: Math.round(num(m.n, 0, this.max)) })) this.all({ t: 'st', id, n: p.n }, id); break; } if (live && !p.done) { p.n = Math.max(p.n, Math.round(num(m.n, 0, this.max))); this.all({ t: 'st', id, n: p.n }, id); if (p.n >= this.max && m.last) { this.finish(p, MAXSTROKES, false); this.sync(); this.check(); } } break;
      case 'in': { const k = this.ask.on ? Math.max(1, p.n) : Math.round(num(m.n, Math.max(1, p.n), this.max)) || Math.max(1, p.n);
        // Загнал во время обрыва, а лунка закрылась по времени: возвращаем настоящий счёт
        if (this.phase === 'res' && p.auto && m.h && (!this.ask.on || p.tr?.s)) { p.auto = false; p.made = true; p.n = k; p.sc[this.i] = k; if (k <= 1) p.best++; this.judge(); this.sync(); }
        else if (live && !p.done && (!this.ask.on || this.ask.hole(p))) { this.finish(p, k); this.all({ t: 'in', id, n: p.n }); this.sync(); this.check(); } break; }
      // Кубик никогда не пустой. bt: кто и когда его взял. Двое задели его почти разом: награда обоим, повтор от того же игрока не считается
      case 'box': {
        const i = num(m.i, -1, 99) | 0; if (!live || p.done || i < 0 || i >= this.boxes.length) break; const t = this.bt[i], open = n >= this.boxes[i] - 250; if (!open && !(t && n - t.at < 900 && !t.ids.includes(id))) break;
        if (open) { this.boxes[i] = n + (this.set.g === 'chaos' ? CHAOS_BOX : BOX_MS); this.bt[i] = { at: n, ids: [id] }; } else t.ids.push(id);
        if (this.ask.on) { const l = this.ask.loot(p); this.all({ t: 'box', q: 1, i, id, until: this.boxes[i], held: p.held, cn: p.cn || 0, sh: p.sh ? 1 : 0, ...l }); break; }
        let kind = null; if (p.held.length < 2) p.held.push(kind = this.roll(p)); this.all({ t: 'box', i, id, kind, until: this.boxes[i] }); if (!kind) this.bonus(p, n); break;
      }
      // Подлянка из руки или шалость зрителя (jest). Кто закончил лунку, действует только на одного: на того, за кем смотрит
      case 'use': {
        if (!live || this.ask.on) break; const by = p.done, jest = m.jest !== undefined, chaos = this.set.g === 'chaos', s = num(m.slot, -1, 9) | 0, kind = jest ? m.jest : p.held[s];
        if (jest ? !by || p.jest || !JESTS.includes(kind) : !kind) break;
        const foes = this.players.filter(q => q !== p && q.on && !q.done), one = foes.filter(q => q.id === m.to), good = GOOD.includes(kind); let to = good && !by ? [p] : !by && chaos ? foes : one;
        if (!to.length) { this.send(id, { t: 'nope' }); break; }
        const back = [], until = n + PRANK_MS[kind] * (chaos && !by && LONG.includes(kind) ? CHAOS_LONG : 1);
        if (good && by) { const g = to[0].gd ||= {}; if (g[kind] > n) { this.send(id, { t: 'nope', why: 'have' }); break; } g[kind] = until; }
        else if (!good) { const hit = to.filter(q => !(by && q.hush > n) && this.open(q, kind, n)); if (!hit.length) { this.send(id, { t: 'nope', why: 'immune', to: to.map(q => q.id), until: Math.max(...to.map(q => q.im[kind] || 0)) }); break; } to = hit; for (const q of to) { if (q.mir > n) back.push(q); else this.mark(q, kind, until); if (by) q.hush = n + HUSH; } to = to.filter(q => !back.includes(q)); }
        if (jest) p.jest = true; else p.held.splice(s, 1); if (kind === 'mirror') to[0].mir = until; const a = kind === 'gust' ? Math.round(this.rnd() * 628) / 100 : undefined;
        // Зеркало: подлянка разворачивается. Пустивший её получает сам, если ещё играет и такая на нём не лежит
        for (const q of back) { q.mir = 0; const hit = !by && this.open(p, kind, n); this.all({ t: 'mirror', from: id, to: q.id, kind, hit: hit ? 1 : 0, held: p.held }); if (hit) { this.mark(p, kind, until); this.all({ t: 'prank', mir: 1, from: q.id, to: [id], kind, until, held: q.held, im: { [id]: p.im[kind] } }); if (p.bot) this.botPrank?.(id, kind, until, a); } }
        if (!to.length) break;
        this.all({ t: 'prank', from: id, to: to.map(q => q.id), kind, until, held: p.held, im: Object.fromEntries(to.map(q => [q.id, q.im?.[kind] || 0])), ...(jest ? { jest: 1 } : {}), ...(a !== undefined ? { a } : {}) });
        for (const q of to) if (q.bot) this.botPrank?.(q.id, kind, until, a); break;
      }
      case 'bump': { const q = this.players.find(q => q.id === m.to); if (n - (p.bAt || 0) > 1000) { p.bAt = n; p.bN = 0; } if (live && ++p.bN <= 8 && q && q.on && !q.done && q !== p) { const e = { t: 'bump', id, vx: num(m.vx, -14, 14), vy: num(m.vy, -14, 14) }; if (this.ask.on) this.ask.push(q); if (q.bot) this.botBump?.(q.id, e); else this.send(q.id, e); } break; }
      case 'ans': if (live && !p.done && this.ask.on) this.ask.answer(p, m); break;
      case 'aid': if (live && !p.done && this.ask.on) this.ask.aid(p, m); break;
      case 'buy': if (this.ask.on) this.ask.buy(p, m); break;
      case 'tip': if (live && this.ask.on) this.ask.tip(p, m); break;
      case 'rest': if (live && !p.done && this.ask.on) this.ask.rest(p); break; // мяч встал: только в игре с ботами, на сервере это видно по пути мяча
      // Реакции идут пачками: свои игрок видит сразу у себя, остальным пересылаем. Запас 60, пополняется по 40 в секунду: быстрее не стучат и двумя руками
      case 'emo': { p.emoN = Math.min(60, (p.emoN ?? 60) + (n - (p.emoAt || n)) * .04); p.emoAt = n; const e = (Array.isArray(m.e) ? m.e : [m.e]).slice(0, 12).filter(x => Number.isInteger(x) && x >= 0 && x < 64).slice(0, Math.floor(p.emoN)); if (e.length) { p.emoN -= e.length; this.all({ t: 'emo', id, e }, id); } break; }
      case 'next': if (this.phase === 'res') { p.ready = true; this.sync(); this.check(); } break;
      // После матча любой может начать ещё раз с теми же настройками или вернуть всех в комнату сменить режим
      case 'replay': if (this.phase === 'final' && this.players.filter(q => q.on).length > 1) { this.start(); break; } // один: в комнату, ждать друга
      case 'again': if (this.phase === 'final') { this.cut = null; this.phase = 'lobby'; this.players = this.players.filter(p => p.on); for (const p of this.players) this.fresh(p); this.onPhase(); this.sync(); } break;
    }
  }
}
