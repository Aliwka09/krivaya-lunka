// Вопросы режима «Мусабака»: выбор вопроса, время, помощники. Работает внутри Room, поэтому одинаково на сервере и в игре с ботами.
// У игрока p.qz = { n номер, id вопрос, o порядок вариантов, s: ask думает | ok верно, можно бить | bad ошибка | roll мяч катится,
//   from, end (ask), until (bad, roll), hid убранные варианты, tips [[кто, вариант]], ask просил помощи }
import { QUIZ } from './quiz.js';
export const ASK_MS = 15000, BAD_MS = 3500, GRACE = 700, MORE_MS = 10000, BACK_MS = 8000, PLUS_MS = 3000, PLUS_MAX = 6000, MAXHELD = 3, ROLL_MS = 12500, PUSH_MS = 3000, LATE_IN = 2500;
export const AIDS = ['friend', 'half', 'swap', 'time'];
export const QLIMIT = 240, QRUSH = 80000, QLAST = 45000, SEEN = 400;
const BANK = new Map(QUIZ.map(q => [q.id, q])), REACH = { spin: o => o.l + .14, slide: o => Math.abs(o.dx) + Math.abs(o.dy) + o.l + .24, hammer: () => 3.2, mill: () => 3.2 };
export const known = id => BANK.has(id);
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Ask {
  constructor(room) { this.r = room; }
  get on() { return this.r.set.g === 'quiz'; }
  q(p) { return BANK.get(p.qz?.id); }
  right(p) { const q = this.q(p); return q ? p.qz.o.indexOf(q.c) : -1; }
  // Недавние вопросы телефона: в новой комнате сначала пойдут те, которых он не видел
  recall(l) { if (!Array.isArray(l)) return; const s = this.r.qseen, a = l.slice(-200).filter(x => typeof x === 'string' && BANK.has(x) && !s.includes(x)); this.r.qseen = [...a, ...s].slice(-SEEN); }
  // Чем меньше число, тем нужнее вопрос: не было в этом матче, давно не было вообще, раздел у игрока ещё не звучал, сложность по силам
  pick(p, only) {
    const { rnd, qused, qseen } = this.r, last = p.qz?.id, lk = this.q(p)?.k, cats = p.qc ||= {}, busy = new Set(this.r.players.map(x => x !== p && x.qz?.id)), want = p.wr > 1 ? 1 : p.wr || p.sr < 2 ? 1.5 : p.sr < 5 ? 2 : 2.5;
    let l = QUIZ.filter(q => q.id !== last && !busy.has(q.id) && (!only || q.t === only)); if (!l.length) l = QUIZ.filter(q => q.id !== last && (!only || q.t === only)); if (!l.length) l = QUIZ.filter(q => q.id !== last); const un = l.filter(q => !qused.includes(q.id));
    if (un.length) l = un; else l = l.sort((a, b) => qused.indexOf(a.id) - qused.indexOf(b.id)).slice(0, Math.max(1, l.length >> 2)); // банк кончился: сначала самые давние
    const cost = q => (cats[q.k] || 0) * 4 + (q.k === lk ? 3 : 0) + Math.abs((q.d || 1) - want) * 3 + (qseen.includes(q.id) ? 6 + 6 * qseen.indexOf(q.id) / SEEN : 0) + rnd() * 3; let b = null, bc = 1e9; for (const q of l) { const c = cost(q); if (c < bc) { bc = c; b = q; } }
    cats[b.k] = (cats[b.k] || 0) + 1; this.r.qused = [...qused.filter(x => x !== b.id), b.id]; this.r.qseen = [...qseen.filter(x => x !== b.id), b.id].slice(-SEEN); return b;
  }
  begin() { const r = this.r; for (const p of r.players) { p.qz = null; p.plus = 0; if (!p.done) { p.held = [this.gift({ held: ['friend'] }), 'friend']; if (!this.others(p).length) p.held.pop(); this.give(p, { at: r.t0, quiet: 1 }); } } }
  // Рассылка после общего состояния лунки: иначе телефон ещё не знал бы, что лунка сменилась
  deal() { for (const p of this.r.players) this.tell(p); }
  others(p) { return this.r.players.filter(q => q !== p && q.on); }
  gift(p) { const l = AIDS.filter(k => !p.held.includes(k) && (k !== 'friend' || !p.id || this.others(p).length)), a = l.length ? l : AIDS.filter(k => k !== 'friend'); return a[Math.floor(this.r.rnd() * a.length)]; }
  // Два неверных варианта долой
  cut(p) { const z = p.qz, c = this.right(p); if (z.o.length > 2) z.hid = shuffle(z.o.map((_, j) => j).filter(j => j !== c), this.r.rnd).slice(0, z.o.length - 2); }
  // Новый вопрос. at: с какого момента он на экране, only: нужный вид, aid: какой помощник его вызвал
  give(p, { at = this.r.now(), only, aid, quiet } = {}) {
    const b = this.pick(p, only), was = p.qz || {}, o = b.a.map((_, i) => i); if (b.t === 'q') shuffle(o, this.r.rnd); const n = (was.n || 0) + 1, plus = p.plus || 0; p.plus = 0;
    p.qz = { n, id: b.id, o, s: 'ask', from: at, end: at + ASK_MS + plus, hid: [], tips: [], ask: 0, plus, back: 0, rest: was.rest || 0, got: was.got ?? true, push: was.push || 0 }; if (only) this.cut(p); if (quiet) return; this.tell(p, aid && { aid }); if (!aid) this.sign(p);
  }
  // Личное сообщение: всё, что нужно экрану игрока. Верный ответ появляется только когда вопрос закрыт
  view(p) {
    const z = p.qz, b = this.q(p), m = { t: 'quiz', h: this.r.key, n: z.n, s: z.s, pn: p.n, held: p.held, sr: p.sr || 0, qk: p.qk || 0, hl: p.hl || 0 }; if (!b || z.s === 'roll') return m;
    Object.assign(m, { k: b.k, f: b.t, q: b.q, a: z.o.map(i => b.a[i]) }); if (z.s === 'ask') return { ...m, from: z.from, end: z.end, plus: z.plus, hid: z.hid, tips: z.tips, ask: z.ask };
    return { ...m, id: b.id, r: z.o.indexOf(b.c), my: z.my, w: b.w, until: z.until, ...(z.gift ? { gift: z.gift } : {}) };
  }
  tell(p, x) { if (p.on && !p.bot && p.qz) this.r.send(p.id, x ? { ...this.view(p), ...x } : this.view(p)); }
  // Знак у имени для остальных: думает, ответил, ошибся
  sign(p) { this.r.all({ t: 'qs', id: p.id, s: p.qz?.s || '', k: p.qk || 0, ask: p.qz?.s === 'ask' ? p.qz.ask : 0 }, p.id); }
  answer(p, m) {
    const z = p.qz, n = this.r.now(), a = m.a; if (!z || z.s !== 'ask' || m.n !== z.n || !Number.isInteger(a) || a < 0 || a >= z.o.length || z.hid.includes(a) || n > z.end + GRACE || n < z.from - 300) return;
    z.my = a; if (a !== this.right(p)) return this.wrong(p);
    z.s = 'ok'; z.until = 0; p.qk = (p.qk || 0) + 1; p.sr = (p.sr || 0) + 1; p.wr = 0; if (p.sr % 3 === 0 && p.held.length < MAXHELD) p.held.push(z.gift = this.gift(p)); this.close(p); this.tell(p); this.sign(p);
  }
  wrong(p) { const z = p.qz; z.s = 'bad'; z.my ??= -1; z.until = this.r.now() + BAD_MS; p.sr = 0; p.wr = (p.wr || 0) + 1; this.close(p); this.tell(p); this.sign(p); }
  // Помощник из руки
  aid(p, m) {
    const z = p.qz, k = m.k, i = p.held.indexOf(k), n = this.r.now(), no = why => this.r.send(p.id, { t: 'nope', why }); if (!z || z.s !== 'ask' || m.n !== z.n || i < 0 || n > z.end + GRACE) return;
    if (k === 'friend') { if (z.ask) return; if (!this.others(p).length) return no('alone'); z.ask = 1; z.end = Math.max(z.end, n) + MORE_MS; }
    else if (k === 'time') z.end = Math.max(z.end, n) + MORE_MS;
    else if (k === 'half' && z.o.length > 2) { if (z.hid.length) return; this.cut(p); }
    p.held.splice(i, 1);
    if (k === 'swap' || (k === 'half' && z.o.length < 3)) { // у вопроса из двух вариантов убирать нечего: взамен новый, где лишнее уже убрано
      const asked = z.ask; this.close(p); this.give(p, { aid: k, only: k === 'half' ? 'q' : undefined }); if (asked) this.sign(p); return; }
    this.tell(p, { aid: k }); if (z.ask) { for (const q of this.others(p)) this.call(p, q); if (k === 'friend') this.sign(p); }
  }
  // Карточка с вопросом друга
  call(p, q) { if (q.bot) return; const z = p.qz, b = this.q(p), t = z.tips.find(t => t[0] === q.id); this.r.send(q.id, { t: 'help', h: this.r.key, id: p.id, n: z.n, k: b.k, f: b.t, q: b.q, a: z.o.map(i => b.a[i]), hid: z.hid, end: z.end, my: t ? t[1] : -1 }); }
  tip(q, m) {
    const p = this.r.players.find(p => p.id === m.to), z = p?.qz, a = m.a; if (!z || p === q || z.s !== 'ask' || !z.ask || m.n !== z.n || !Number.isInteger(a) || a < 0 || a >= z.o.length || z.hid.includes(a) || z.tips.some(t => t[0] === q.id)) return;
    z.tips.push([q.id, a]); if (p.on && !p.bot) this.r.send(p.id, { t: 'tip', h: this.r.key, n: z.n, id: q.id, a });
  }
  // Вопрос закрыт: помощники узнают, верной ли была подсказка. За верную +1 «помог» и три секунды к своему следующему вопросу
  close(p) {
    const z = p.qz, r = this.right(p); if (!z?.ask) return; for (const q of this.r.players) { if (q === p) continue; const t = z.tips.find(t => t[0] === q.id), ok = !!t && t[1] === r; if (ok) { q.hl = (q.hl || 0) + 1; if (!q.done) q.plus = Math.min(PLUS_MAX, (q.plus || 0) + PLUS_MS); } if (q.on && !q.bot) this.r.send(q.id, { t: 'help', h: this.r.key, id: p.id, n: z.n, done: 1, r, my: t ? t[1] : -1, ok, hl: q.hl || 0, plus: ok && !q.done ? 1 : 0 }); } z.ask = 0;
  }
  // ---------- удар. Мяч считает телефон хозяина, поэтому сервер следит за правом на удар: один верный ответ, один удар
  back(p) { const z = p.qz; if (!z || n0(z, this.r.now())) return false; this.tell(p, { back: p.v || [] }); return false; }
  shot(p, m) { const z = p.qz; if (!z) return false; if (m.n <= p.n) return false; if (z.s !== 'ok') return this.back(p); const n = this.r.now(), early = z.pre; z.s = 'roll'; z.got = !!early; z.rest = z.until = early || n + ROLL_MS; z.pre = 0; p.n++; return true; }
  // Можно ли верить пути мяча: после удара да; без удара только если мяч толкнули или рядом ходит препятствие
  path(p, m, k) {
    const z = p.qz, n = this.r.now(); if (!z) return false; let s = 0; for (let i = 0; i < k.length; i += 4) s += Math.max(0, Math.min(1200, +k[i] || 0)); const end = Math.min(n + ROLL_MS, Math.max(n, this.r.t0 + (+m.T || 0) + s * 1000 / 120)) + 120, near = () => (this.r.map.o || []).some(o => REACH[o.t] && Math.hypot(k[1] / 200 - o.x, k[2] / 200 - o.y) < REACH[o.t](o) + 1), still = () => { const v = p.v; return !v || Math.hypot(k[1] / 200 - v[0], k[2] / 200 - v[1]) < 2; };
    if (z.s === 'roll') { z.got = true; z.rest = z.until = end; return true; }
    if (!z.got && p.n) { z.got = true; z.rest = end; return true; } // удар дошёл, а путь потерялся при обрыве
    if (n < z.rest + LATE_IN || n < z.push || (near() && still())) { z.rest = Math.max(z.rest, end); if (z.s === 'ok') z.pre = end; return true; }
    if (z.s === 'ok') { z.pre = end; return true; } // при досылке путь мог обогнать удар
    return this.back(p);
  }
  // Попадание: был удар или толчок, и путь правда ведёт в лунку
  hole(p) { const z = p.qz; if (this.r.trust || !z) return !!z; if (z.s === 'roll' || (z.rest && this.r.now() < z.rest + LATE_IN) || (p.tr?.s && z.rest)) return true; return this.back(p); }
  rest(p) { const z = p.qz; if (z?.s === 'roll' && this.r.trust) this.give(p); }
  push(p) { if (p.qz) p.qz.push = this.r.now() + PUSH_MS; }
  // ---------- связь
  leave(p) { const z = p.qz; if (z?.s === 'ask') { z.left = Math.max(0, z.end - this.r.now()); this.sign(p); } }
  // Вернулся или обновил страницу: тот же вопрос и не меньше восьми секунд. Больше трёх раз на вопрос время не добавляется
  join(p) {
    const z = p.qz, n = this.r.now(); if (this.r.phase === 'play' && !p.done) { if (!z || !this.q(p)) { p.held ||= []; if (!z && !p.held.length) p.held = ['friend', this.gift({ held: ['friend'] })]; this.give(p, { at: Math.max(n, this.r.t0) }); } else { if (z.s === 'ask' && z.back < 3) { z.end = Math.max(z.end, n + Math.min(ASK_MS, Math.max(BACK_MS, z.left || 0))); z.back++; for (const q of this.others(p)) if (z.ask) this.call(p, q); } z.left = undefined; this.tell(p); this.sign(p); } }
    if (this.r.phase === 'play') for (const q of this.others(p)) if (q.qz?.s === 'ask' && q.qz.ask) this.call(q, p);
  }
  wake(gap) { for (const p of this.r.players) if (p.qz) for (const k of ['from', 'end', 'until', 'rest', 'push', 'pre']) if (p.qz[k]) p.qz[k] += gap; }
  end(p) { if (!p.qz) return; if (p.qz.s === 'ask') this.close(p); p.qz = null; }
  tick(n) { for (const p of this.r.players) { const z = p.qz; if (!z || p.done || !p.on) continue; if (z.s === 'ask' && n > z.end + GRACE) this.wrong(p); else if ((z.s === 'bad' || z.s === 'roll') && n >= z.until) { if (z.s !== 'roll' || !this.r.trust || n > z.until + 8000) this.give(p); } } }
}
// Отказ не шлём чаще раза в 300 мс: иначе долбёжка вызывала бы поток ответов
const n0 = (z, n) => { if (n - (z.no || 0) < 300) return true; z.no = n; return false; };
