// Вопросы режима «Мусабака»: выбор вопроса, время, помощники. Работает внутри Room, поэтому одинаково на сервере и в игре с ботами.
// У игрока p.qz = { n номер, id вопрос, o порядок вариантов, s: ask думает | ok верно, можно бить | bad ошибка | roll мяч катится,
//   from, end (ask), until (bad, roll), hid убранные варианты, tips [[кто, вариант]], ask просил помощи, fog до какого времени туман, mix с какого времени карусель, hv трудный,
//   au золотой, fl молния (один вопрос на всех), ch второй шанс включён, ht намёк открыт, free удар в подарок без вопроса, gf награды за ответ [[за что, что, монеты]] }
// Помощь другу: p.cl чьи просьбы у меня на экране [{ id, n, till }], p.hd до какого времени из-за них стоят мои часы (z.end уже сдвинут)
// Память: p.sn виденные вопросы от давних к недавним, номера слитно (h001f002). Награды: p.cn монеты матча, p.free, p.gold, p.plus ждут следующего вопроса, p.lb что было в прошлом кубике
// Пакости: p.nx что ждёт следующий вопрос, p.hx когда попали в последний раз, p.lh чем, p.hits сколько раз за лунку, p.sh щит, p.tk сколько купил за лунку, p.bl чеки матча [[номер, что, цена]]
import { QUIZ } from './quiz.js';
export const ASK_MS = 15000, BAD_MS = 3500, GRACE = 700, MORE_MS = 10000, BACK_MS = 8000, PLUS_MS = 3000, PLUS_MAX = 10000, ROLL_MS = 12500, PUSH_MS = 3000, LATE_IN = 2500, HELP_MS = 15000, TAIL_MS = 5000, DONE_MS = 6000, SAVE_MS = 8000; // просьба друга стоит на экране HELP_MS, у просящего остаётся ещё TAIL_MS; DONE_MS: итог, если помощник не успел; SAVE_MS: после второго шанса времени не меньше
export const AIDS = ['friend', 'half', 'swap', 'time', 'chance', 'hint'], MAXHELD = AIDS.length; // в кармане по одному каждого вида
// Награды. Серия верных подряд: место в круге из семи. Каждый GOLD_N-й вопрос игрока золотой, на каждой второй лунке первый вопрос общий, «молния»
export const STREAK = { 3: 'aid', 5: 'coins', 7: 'free' }, STREAK_C = 15, GOLD_N = 6, GOLD_C = 15, FLASH_C = 20, BOX_C = [10, 15, 20], BOX_PLUS = 5000, CN_MAX = 400, LUCK_MS = 25000;
export const LOOT = ['aid', 'coins', 'shield', 'hex', 'luck', 'plus', 'free', 'gold'];
// Пакости и цены в монетах. Порядок такой же на полке. Деньги лежат на телефоне: сервер решает, сработало ли, и отвечает чеком, телефон платит по чеку один раз
export const TRICKS = { ice: 25, giant: 20, mix: 15, fog: 10, sand: 15, heavy: 20, gust: 10, cube: 15, shield: 15 };
export const FX_MS = 8000, ICE_MS = FX_MS, FOG_MS = 4000, SAND_MS = 5000, SAND_MIN = 6000, HEX_GAP = 8000, HEX_MAX = 5, BUY_MAX = 3; // HEX: пауза между пакостями одному игроку и предел за лунку; BUY_MAX: покупок у каждого за лунку
const HEXED = { ice: ['freeze', ICE_MS], giant: ['giant', FX_MS], cube: ['cube', FX_MS] };
export const QLIMIT = 240, QRUSH = 80000, QLAST = 45000;
const BANK = new Map(QUIZ.map(q => [q.id, q])), REACH = { spin: o => o.l + .14, slide: o => Math.abs(o.dx) + Math.abs(o.dy) + o.l + .24, hammer: () => 3.2, mill: () => 3.2 };
export const known = id => BANK.has(id), unpack = l => typeof l === 'string' ? l.match(/[a-z]\d{3}/g) || [] : Array.isArray(l) ? l.filter(x => typeof x === 'string' && /^[a-z]\d{3}$/.test(x)) : [];
// Намёк: пояснение, из которого вынуты слова верного ответа. Если пояснение без них пустое, говорим, где об этом написано
const stem = w => w.length > 5 ? w.slice(0, Math.max(4, w.length - 3)) : w.length > 3 ? w.slice(0, 3) : w, NUM = { 1: 'од(?:ин|на|но)', 2: 'дв[аеу]', 3: 'тр[иёе]', 4: 'четыр', 5: 'пят', 6: 'шест', 7: 'сем', 8: 'вос', 9: 'девят', 10: 'десят', 20: 'двадцат', 30: 'тридцат', 40: 'сорок' };
export function hint(b) {
  const l = b.a[b.c].toLowerCase().match(/[\p{L}\p{N}]+/gu) || []; let t = b.w; if (b.t === 'q') for (const w of l) if (w.length > 3 || /\d/.test(w) || w.length === 3 && new RegExp(w[0].toUpperCase() + w.slice(1)).test(b.a[b.c])) { const n = NUM[w]; t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${stem(w)}${/\d/.test(w) ? '(?!\\d)' : '[\\p{L}]*'}${n ? `|${n}[\\p{L}]*` : ''})`, 'giu'), '***'); }
  const left = (t.replace(/\*\*\*/g, '').match(/[\p{L}\p{N}]/gu) || []).length; return left < 14 ? 'Об этом сказано здесь: ' + b.s : t;
}
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Ask {
  constructor(room) { this.r = room; }
  get on() { return this.r.set.g === 'quiz'; }
  q(p) { return BANK.get(p.qz?.id); }
  right(p) { const q = this.q(p); return q ? p.qz.o.indexOf(q.c) : -1; }
  // Память у каждого своя. Телефон прислал всё, что видел раньше: чего комната не знала, встаёт в начало, как самое давнее
  recall(p, l) { const s = unpack(p.sn), h = new Set(s), a = []; for (const x of unpack(l).slice(-4000)) if (BANK.has(x) && !h.has(x)) { h.add(x); a.push(x); } p.sn = a.join('') + s.join(''); }
  see(p, id) { p.sn = unpack(p.sn).filter(x => x !== id).join('') + id; }
  mem(p) { return new Map(unpack(p.sn).map((x, i) => [x, i])); }
  // Последние виденные, кроме открытого сейчас: телефон записывает их себе, даже если какое-то сообщение потерялось
  tail(p) { const z = p.qz, l = this.r.players.filter(q => q !== p && q.qz?.s === 'ask' && q.qz.ask).map(q => q.qz.id); return unpack(p.sn).slice(-10).filter(x => !(z?.s === 'ask' && z.id === x) && !l.includes(x)).join(''); }
  // Уровень следующего вопроса. set.d: 1 лёгкий, 2 средний (каждый пятый лёгкий), 3 сложный, 0 ассорти. Кто ошибся дважды подряд, в среднем и ассорти получает лёгкий. up: «Трудный вопрос»
  level(p, up) { const d = this.r.set.d ?? 1, x = this.r.rnd(); if (up) return Math.min(3, (d || 2) + 1); if (d === 1 || d === 3) return d; return p.wr > 1 ? 1 : d ? x < .2 ? 1 : 2 : 1 + Math.floor(x * 3); }
  // Строго: пока есть вопросы, которых игрок не видел (team: никто из них), виденные не выпадают. Кончился нужный уровень: соседние, и только потом самые давние.
  // Из подходящих берём раздел, который давно не звучал; чем меньше число, тем нужнее
  pick(p, only, up, team = [p]) {
    const { rnd, qused, players } = this.r, last = p.qz?.id, lk = this.q(p)?.k, cats = p.qc ||= {}, busy = new Set(players.map(x => x !== p && x.qz?.id)), lv = this.level(p, up), used = new Set(qused), mem = team.map(x => this.mem(x)), rest = players.filter(x => !x.bot && !team.includes(x)).map(x => this.mem(x));
    const all = QUIZ.filter(q => q.id !== last && !busy.has(q.id) && (!only || q.t === only) && (!up || q.t === 'q')), age = q => Math.max(...mem.map(m => m.get(q.id) ?? -1)); let l = [];
    for (const v of [[1, 2, 3], [2, 1, 3], [3, 2, 1]][lv - 1]) if (!l.length) l = all.filter(q => q.d === v && !used.has(q.id) && age(q) < 0);
    if (!l.length) { l = all.filter(q => q.d === lv && !used.has(q.id)); if (!l.length) l = all.filter(q => !used.has(q.id)); if (!l.length) l = all; l = l.sort((a, b) => age(a) - age(b)).slice(0, 8); }
    const cost = q => (cats[q.k] || 0) * 4 + (q.k === lk ? 3 : 0) + (rest.some(m => m.has(q.id)) ? 2 : 0) + rnd() * 3; let b = null, bc = 1e9; for (const q of l) { const c = cost(q); if (c < bc) { bc = c; b = q; } }
    cats[b.k] = (cats[b.k] || 0) + 1; this.r.qused = [...qused.filter(x => x !== b.id), b.id]; for (const x of team) this.see(x, b.id); return b;
  }
  // Начало лунки. Помощники, щит и отложенные награды остаются с прошлой, карман пополняется. На каждой второй лунке первый вопрос общий: «молния»
  begin() {
    const r = this.r, l = r.players.filter(p => !p.done && p.on); r.fl = null; for (const p of r.players) { p.qz = null; p.hx = p.hits = p.tk = p.hd = 0; p.cl = []; p.lh = ''; p.nx = {}; } let f = null; if (r.i % 2 && l.length > 1) { f = this.pick(l[0], undefined, 0, l).id; r.fl = { by: '' }; }
    for (const p of r.players) if (!p.done) { this.stock(p); this.give(p, { at: r.t0, quiet: 1, id: p.on ? f : null }); }
  }
  // На матч: друг, 50/50 и ещё двое. Потом по два новых на лунку
  stock(p) { p.held ||= []; const pal = this.others(p).length, add = k => { if (!p.held.includes(k)) p.held.push(k); }; if (!p.kit) { p.kit = 1; if (pal) add('friend'); add('half'); } for (let i = 0; i < 2; i++) { const k = this.gift(p); if (k) p.held.push(k); } }
  // Рассылка после общего состояния лунки: иначе телефон ещё не знал бы, что лунка сменилась
  deal() { for (const p of this.r.players) this.tell(p); }
  others(p) { return this.r.players.filter(q => q !== p && q.on); }
  // Помощник, какого в кармане ещё нет. null: есть уже все
  gift(p) { const l = AIDS.filter(k => !p.held.includes(k) && (k !== 'friend' || this.others(p).length)); return l.length ? l[Math.floor(this.r.rnd() * l.length)] : null; }
  // Выдать награду. aid при полном кармане превращается в монеты. Возвращает [что, монеты]
  grant(p, k, c = 0) {
    if (k === 'aid') { k = this.gift(p); if (k) { p.held.push(k); return [k, 0]; } k = 'coins'; } if (k === 'coins') { c ||= STREAK_C; p.cn = Math.min(CN_MAX, (p.cn || 0) + c); return [k, c]; }
    if (k === 'shield') p.sh = 1; else if (k === 'free') p.free = 1; else if (k === 'gold') p.gold = 1; else if (k === 'plus') p.plus = Math.min(PLUS_MAX, (p.plus || 0) + BOX_PLUS);
    else if (k === 'luck') { const until = p.lu = this.r.now() + LUCK_MS; this.r.all({ t: 'prank', q: 1, k, kind: k, from: '', to: [p.id], held: p.held, until }); if (p.bot) this.r.botPrank?.(p.id, k, until); } return [k, 0];
  }
  // Кубик «?» никогда не пустой: выбираем из того, что сейчас пригодится. Одно и то же подряд почти не выпадает
  loot(p) {
    const n = this.r.now(), foe = this.r.players.filter(q => q !== p && q.on && !q.done && q.qz && !q.sh && n >= (q.hx || 0) + HEX_GAP && (q.hits || 0) < HEX_MAX), ok = { aid: this.gift(p), coins: 1, shield: !p.sh, hex: foe.length, luck: !p.tr?.s && !(p.lu > n), plus: !(p.plus >= BOX_PLUS), free: !p.free, gold: !p.gold }, W = { aid: 32, coins: 17, shield: 11, hex: 18, luck: 11, plus: 7, free: 8, gold: 9 };
    const l = LOOT.filter(k => ok[k]), w = l.map(k => W[k] * (k === p.lb ? .15 : 1)); let x = this.r.rnd() * w.reduce((a, b) => a + b, 0), i = 0; while (i < l.length - 1 && (x -= w[i]) >= 0) i++; const k = p.lb = l[i];
    if (k !== 'hex') { const [kind, c] = this.grant(p, k, k === 'coins' ? BOX_C[Math.floor(this.r.rnd() * BOX_C.length)] : 0); return { kind, ...(c ? { c } : {}) }; }
    const q = foe[Math.floor(this.r.rnd() * foe.length)], h = ['fog', 'mix', 'sand', 'gust', 'cube', 'giant', 'ice'].filter(h => !q.nx?.[h] && !(h === 'ice' && q.lh === 'ice')), hk = h[Math.floor(this.r.rnd() * h.length)]; q.hx = n; this.strike(p, q, hk, n, { box: 1 }); return { kind: 'hex', hk, to: q.id };
  }
  // Два неверных варианта долой
  cut(p) { const z = p.qz, c = this.right(p); if (z.o.length > 2) z.hid = shuffle(z.o.map((_, j) => j).filter(j => j !== c), this.r.rnd).slice(0, z.o.length - 2); }
  // Новый вопрос. at: с какого момента он на экране, only: нужный вид, aid: какой помощник его вызвал, id: готовый вопрос («молния»). Пока на экране просьба друга, часы вопроса стоят
  give(p, { at = this.r.now(), only, aid, quiet, id } = {}) {
    const was = p.qz || {}, n = (was.n || 0) + 1, same = { n, hid: [], tips: [], ask: 0, back: 0, rest: was.rest || 0, got: was.got ?? true, push: was.push || 0 };
    if (p.free && !aid && !quiet) { p.free = 0; p.fu = (p.fu || 0) + 1; p.qz = { ...same, id: '', o: [], s: 'ok', free: 1, from: at, end: at, until: 0 }; this.tell(p); this.sign(p); return; }
    const x = p.nx || {}, b = id ? BANK.get(id) : this.pick(p, only, x.heavy), o = b.a.map((_, i) => i), plus = p.plus || 0, t = Math.max(at, p.hd || 0); if (b.t === 'q') shuffle(o, this.r.rnd); p.plus = 0; p.nx = {}; if (!aid) p.qn = (p.qn || 0) + 1; const au = aid ? was.au : !id && !x.heavy && (p.gold || p.qn % GOLD_N === GOLD_N - 1) ? 1 : 0; if (au) p.gold = 0;
    p.qz = { ...same, id: b.id, o, s: 'ask', from: at, end: t + ASK_MS + plus - (x.sand ? SAND_MS : 0), fog: x.fog ? t + FOG_MS : 0, mix: x.mix ? t : 0, hv: x.heavy ? 1 : 0, plus, au, fl: id ? 1 : 0, ch: aid ? was.ch || 0 : 0 }; if (only) this.cut(p); if (quiet) return; this.tell(p, aid && { aid }); if (!aid) this.sign(p);
  }
  // Личное сообщение: всё, что нужно экрану игрока. Верный ответ появляется только когда вопрос закрыт
  view(p) {
    const z = p.qz, b = this.q(p), m = { t: 'quiz', h: this.r.key, n: z.n, s: z.s, pn: p.n, held: p.held, sr: p.sr || 0, qk: p.qk || 0, hl: p.hl || 0, sh: p.sh ? 1 : 0, cn: p.cn || 0, sn: this.tail(p), ...(p.hd > this.r.now() ? { hd: p.hd } : {}), ...(z.free ? { free: 1 } : {}) }; if (!b || z.s === 'roll') return m;
    Object.assign(m, { k: b.k, f: b.t, q: b.q, a: z.o.map(i => b.a[i]), ...(z.hv ? { hv: 1 } : {}), ...(z.au ? { au: 1 } : {}), ...(z.fl ? { fl: 1 } : {}) }); if (z.s === 'ask') return { ...m, from: z.from, ...(z.fog ? { fog: z.fog } : {}), ...(z.mix ? { mix: z.mix } : {}), end: z.end, plus: z.plus, hid: z.hid, tips: z.tips, ask: z.ask, ...(z.ch ? { ch: 1 } : {}), ...(z.ht ? { ht: hint(b) } : {}) };
    return { ...m, id: b.id, r: z.o.indexOf(b.c), my: z.my, w: b.w, until: z.until, ...(z.gf ? { gf: z.gf } : {}) };
  }
  tell(p, x) { if (p.on && !p.bot && p.qz) this.r.send(p.id, x ? { ...this.view(p), ...x } : this.view(p)); }
  // Знак у имени для остальных: думает, ответил, ошибся
  sign(p, x) { this.r.all({ t: 'qs', id: p.id, s: p.qz?.s || '', k: p.qk || 0, ask: p.qz?.s === 'ask' ? p.qz.ask : 0, ...x }, p.id); }
  answer(p, m) {
    const z = p.qz, n = this.r.now(), a = m.a; if (!z || z.s !== 'ask' || m.n !== z.n || !Number.isInteger(a) || a < 0 || a >= z.o.length || z.hid.includes(a) || n > z.end + GRACE || n < z.from - 300) return;
    z.my = a; if (a !== this.right(p)) return this.wrong(p);
    z.s = 'ok'; z.until = 0; p.qk = (p.qk || 0) + 1; p.sr = (p.sr || 0) + 1; p.wr = 0; this.prize(p); this.close(p); this.tell(p); this.sign(p, z.won && { fl: 1 });
  }
  // За что награда: серия, золотой вопрос, первый в «молнии»
  prize(p) {
    const z = p.qz, f = this.r.fl, gf = [], k = STREAK[(p.sr - 1) % 7 + 1]; if (z.fl && f && !f.by) { f.by = p.id; z.won = 1; gf.push(['fl', ...this.grant(p, 'coins', FLASH_C)]); } if (z.au) gf.push(['au', ...this.grant(p, 'aid')], ['au', ...this.grant(p, 'coins', GOLD_C)]);
    if (k) gf.push(['sr', ...this.grant(p, k)]); if (gf.length) z.gf = gf;
  }
  // Второй шанс: ошибка или вышедшее время не считаются, неверный вариант исчезает
  again(p) { const z = p.qz, n = this.r.now(); z.ch = 0; if (z.my >= 0) z.hid = [...z.hid, z.my]; z.my = undefined; z.end = Math.max(z.end, n + SAVE_MS); this.tell(p, { aid: 'again' }); if (z.ask) for (const q of this.others(p)) this.call(p, q); }
  wrong(p) { const z = p.qz; if (z.ch) return this.again(p); z.s = 'bad'; z.my ??= -1; z.until = this.r.now() + BAD_MS; p.sr = 0; p.wr = (p.wr || 0) + 1; this.close(p); this.tell(p); this.sign(p); }
  // Помощник из руки
  aid(p, m) {
    const z = p.qz, k = m.k, i = p.held.indexOf(k), n = this.r.now(), no = why => this.r.send(p.id, { t: 'nope', why }); if (!z || z.s !== 'ask' || m.n !== z.n || i < 0 || n > z.end + GRACE) return;
    if (k === 'friend') { if (z.ask) return; if (!this.others(p).length) return no('alone'); if (z.fl) return no('flash'); z.ask = 1; let t = n + HELP_MS; for (const q of this.others(p)) t = Math.max(t, this.enlist(p, q)); z.end = Math.max(Math.max(z.end, n) + TAIL_MS, t + TAIL_MS); }
    else if (k === 'time') z.end = Math.max(z.end, n) + MORE_MS;
    else if (k === 'half' && z.o.length > 2) { if (z.hid.length) return; this.cut(p); }
    else if (k === 'chance') { if (z.ch) return; z.ch = 1; } else if (k === 'hint') { if (z.ht) return; z.ht = 1; }
    p.held.splice(i, 1);
    if (k === 'swap' || (k === 'half' && z.o.length < 3)) { // у вопроса из двух вариантов убирать нечего: взамен новый, где лишнее уже убрано
      const asked = z.ask; this.close(p); this.give(p, { aid: k, only: k === 'half' ? 'q' : undefined }); if (asked) this.sign(p); return; }
    this.tell(p, { aid: k }); if (z.ask) { for (const q of this.others(p)) this.call(p, q); if (k === 'friend') this.sign(p); }
  }
  // Просьба друга встаёт на экран помощника на HELP_MS (вторая сразу ждёт за первой), его собственные часы в это время стоят. Возвращает, до какого времени стоит карточка
  enlist(p, q, max = 1e15) {
    if (q.bot) return 0; const z = p.qz, n = this.r.now(), l = q.cl ||= [], c = l.find(c => c.id === p.id && c.n === z.n); if (c) return c.till; if (z.tips.some(t => t[0] === q.id) || z.pass?.includes(q.id)) return 0;
    const till = Math.min(max, Math.max(n, ...l.map(c => c.till)) + HELP_MS); l.push({ id: p.id, n: z.n, till }); this.see(q, z.id); if (this.hold(q)) this.tell(q); return till;
  }
  // Свои часы стоят, пока открыта хоть одна просьба. Всё, что отсчитывается от вопроса, сдвигается вместе с концом
  hold(p) { const n = this.r.now(), z = p.qz, t = Math.max(n, ...(p.cl || []).map(c => c.till)), d = t - Math.max(n, p.hd || 0); p.hd = t > n ? t : 0; if (d && z?.s === 'ask') { z.end += d; if (z.fog > n) z.fog += d; if (z.mix && n < z.mix + 5100) z.mix += d; } return d; }
  free(q, id, n) { const l = q.cl || [], k = l.length; q.cl = l.filter(c => !(c.id === id && (n === undefined || c.n === n))); if (q.cl.length !== k && this.hold(q)) this.tell(q); return q.cl.length !== k; }
  // Карточка с вопросом друга
  call(p, q) { if (q.bot) return; const z = p.qz, b = this.q(p), t = z.tips.find(t => t[0] === q.id), c = q.cl?.find(c => c.id === p.id && c.n === z.n); this.r.send(q.id, { t: 'help', h: this.r.key, id: p.id, n: z.n, k: b.k, f: b.t, q: b.q, a: z.o.map(i => b.a[i]), hid: z.hid, end: z.end, till: c?.till || 0, my: t ? t[1] : z.pass?.includes(q.id) ? -2 : -1 }); }
  // a: номер варианта, -1 «не знаю» или «понятно, закрыть итог»
  tip(q, m) {
    const p = this.r.players.find(p => p.id === m.to), z = p?.qz, a = m.a, live = z && p !== q && z.s === 'ask' && z.ask && m.n === z.n && !z.tips.some(t => t[0] === q.id); if (a === -1) { if (this.free(q, m.to, m.n) && live) { (z.pass ||= []).push(q.id); if (p.on && !p.bot) this.r.send(p.id, { t: 'tip', h: this.r.key, n: z.n, id: q.id, a: -1 }); } return; }
    if (!live || !Number.isInteger(a) || a < 0 || a >= z.o.length || z.hid.includes(a)) return; z.tips.push([q.id, a]); this.free(q, p.id, z.n); if (p.on && !p.bot) this.r.send(p.id, { t: 'tip', h: this.r.key, n: z.n, id: q.id, a });
  }
  // Вопрос закрыт: помощники узнают, чем кончилось. За верную подсказку +1 «помог» и три секунды к своему следующему вопросу. Кто не успел ответить, читает итог ещё DONE_MS
  close(p) {
    const z = p.qz, r = this.right(p), b = this.q(p), n = this.r.now(); if (!z?.ask) return; z.ask = 0;
    for (const q of this.r.players) {
      if (q === p) continue; const t = z.tips.find(t => t[0] === q.id), ok = !!t && t[1] === r, c = q.cl?.find(c => c.id === p.id && c.n === z.n); if (ok) { q.hl = (q.hl || 0) + 1; if (!q.done) q.plus = Math.min(PLUS_MAX, (q.plus || 0) + PLUS_MS); } let sh = 0; if (c) { c.till = n + DONE_MS; sh = this.hold(q); }
      if (q.on && !q.bot) this.r.send(q.id, { t: 'help', h: this.r.key, id: p.id, n: z.n, done: 1, qid: b.id, r, w: b.w, won: z.s === 'ok' ? 1 : z.s === 'bad' ? 0 : -1, his: z.my ?? -1, my: t ? t[1] : -1, ok, hl: q.hl || 0, plus: ok && !q.done ? 1 : 0, till: c?.till || 0 }); if (sh) this.tell(q);
    }
  }
  // ---------- пакости. Отвечаем каждому запросу: ok и цена либо причина отказа. Повтор с тем же номером чека ничего не покупает второй раз
  buy(p, m) {
    const r = this.r, n = r.now(), k = m.k, b = typeof m.b === 'string' && /^[\w.]{4,24}$/.test(m.b) ? m.b : ''; if (!b || !Object.hasOwn(TRICKS, k)) return; const say = (ok, x) => { if (p.on && !p.bot) r.send(p.id, { t: 'bought', b, k, ok, left: BUY_MAX - (p.tk || 0), ...x }); }, no = (why, x) => say(0, { why, ...x });
    const old = (p.bl ||= []).find(x => x[0] === b); if (old) return say(1, { c: old[2] }); if (r.phase !== 'play' || n > r.end) return no('late'); if (n < r.t0) return no('early'); if ((p.tk || 0) >= BUY_MAX) return no('max');
    let q = p; if (k === 'shield') { if (p.done) return no('done'); if (p.sh) return no('have'); p.sh = 1; }
    else {
      q = r.players.find(q => q.id === m.to); if (!q || q === p || !q.on || q.done || !q.qz) return no('gone'); const to = q.id, free = (q.hx || 0) + HEX_GAP; if (n < free) return no('soon', { to, until: free });
      if (q.hits >= HEX_MAX) return no('enough', { to }); if (k === 'ice' && q.lh === 'ice') return no('twice', { to }); if (q.nx?.[k]) return no('have', { to }); q.hx = n;
      if (q.sh) { q.sh = 0; r.all({ t: 'block', from: p.id, to, k, hx: n }); return no('shield', { to }); } // щит принял удар на себя, деньги целы
    }
    p.tk = (p.tk || 0) + 1; const c = m.s ? 0 : TRICKS[k]; p.bl = [...p.bl, [b, k, c]].slice(-40); say(1, { c }); this.strike(p, q, k, n);
  }
  // Пакость попала: действие и надпись всем. x.box: бесплатная, из кубика
  strike(p, q, k, n, x = {}) {
    const kind = HEXED[k]?.[0] || k; if (k !== 'shield') { q.hits = (q.hits || 0) + 1; q.lh = k; x = { ...x, ...this.hex(q, k, n) }; }
    this.r.all({ t: 'prank', q: 1, k, kind, from: p.id, to: [q.id], hx: q.hx || 0, held: p.held, until: n + 300, ...x }); if (q.bot && k !== 'shield') this.r.botPrank?.(q.id, kind, x.until || 0, x.a);
  }
  // Что пакость делает с игроком. Вопрос уже почти кончился или его нет: действие ждёт следующего (nx)
  hex(q, k, n) {
    const z = q.qz, t0 = Math.max(n, q.hd || 0), left = z.s === 'ask' && n >= z.from ? z.end - t0 : 0, h = HEXED[k]; if (h) { this.r.mark(q, h[0], n + h[1]); return { until: n + h[1] }; } if (k === 'gust') { this.push(q); return { a: Math.round(this.r.rnd() * 628) / 100 }; }
    if (k === 'sand' && left > SAND_MIN + 1000) { z.end = Math.max(t0 + SAND_MIN, z.end - SAND_MS); if (z.ask) for (const o of this.others(q)) this.call(q, o); } else if (k === 'fog' && left > FOG_MS * 2) z.fog = t0 + FOG_MS; else if (k === 'mix' && left > 7000 && !z.mix) z.mix = t0; else { (q.nx ||= {})[k] = 1; return { nx: 1 }; }
    this.tell(q); return {};
  }
  // Вернулся после обрыва: чеки матча. Ответ мог потеряться, тогда телефон заплатит сейчас
  bills(p) { if (!p.bot) this.r.send(p.id, { t: 'bills', l: p.bl || [], left: BUY_MAX - (p.tk || 0) }); }
  // ---------- удар. Мяч считает телефон хозяина, поэтому сервер следит за правом на удар: один верный ответ, один удар
  back(p) { const z = p.qz; if (!z || n0(z, this.r.now())) return false; this.tell(p, { back: p.v || [] }); return false; }
  shot(p, m) { const z = p.qz; if (!z) return false; if (m.n <= p.n) return false; if (z.s !== 'ok') return this.back(p); const n = this.r.now(), early = z.pre > n ? z.pre : 0; /* путь пришёл раньше удара; старый сдвиг от толчка не в счёт */ z.s = 'roll'; z.got = !!early; z.rest = z.until = early || n + ROLL_MS; z.pre = 0; p.n++; return true; }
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
  leave(p) { const z = p.qz; p.cl = []; this.hold(p); if (z?.ask) for (const q of this.others(p)) { this.free(q, p.id); if (!q.bot) this.r.send(q.id, { t: 'help', h: this.r.key, id: p.id, n: z.n, gone: 1 }); } if (z?.s === 'ask') { z.left = Math.max(0, z.end - this.r.now()); this.sign(p); } }
  // Вернулся или обновил страницу: тот же вопрос и не меньше восьми секунд. Больше трёх раз на вопрос время не добавляется
  join(p) {
    const z = p.qz, n = this.r.now(); if (this.r.phase === 'play' && !p.done) { if (!z || !this.q(p) && !z.free) { if (!z) this.stock(p); this.give(p, { at: Math.max(n, this.r.t0) }); } else { if (z.s === 'ask' && z.back < 3) { z.end = Math.max(z.end, n + Math.min(ASK_MS, Math.max(BACK_MS, z.left || 0))); z.back++; if (z.ask) for (const q of this.others(p)) { z.end = Math.max(z.end, this.enlist(p, q) + 2000); this.call(p, q); } } z.left = undefined; this.tell(p); this.sign(p); } }
    if (this.r.phase === 'play') for (const q of this.others(p)) if (q.qz?.s === 'ask' && q.qz.ask) { this.enlist(q, p, Math.max(this.r.now() + 3000, q.qz.end - 2000)); this.call(q, p); }
  }
  wake(gap) { for (const p of this.r.players) { for (const k of ['hx', 'hd', 'lu']) if (p[k]) p[k] += gap; for (const c of p.cl || []) c.till += gap; if (p.qz) for (const k of ['from', 'end', 'until', 'rest', 'push', 'pre', 'fog', 'mix']) if (p.qz[k]) p.qz[k] += gap; } }
  end(p) { if (!p.qz) return; const open = p.qz.s === 'ask'; if (open) this.close(p); p.qz = null; if (open && p.on && !p.bot) this.r.send(p.id, { t: 'qs', id: p.id, s: '', k: p.qk || 0, ask: 0, sn: this.tail(p) }); }
  tick(n) { for (const p of this.r.players) { if (p.hd && n >= p.hd) { p.hd = 0; p.cl = p.cl.filter(c => c.till > n); } const z = p.qz; if (!z || p.done || !p.on) continue; if (z.s === 'ask' && n > z.end + GRACE) this.wrong(p); else if ((z.s === 'bad' || z.s === 'roll') && n >= z.until) { if (z.s !== 'roll' || !this.r.trust || n > z.until + 8000) this.give(p); } } }
}
// Отказ не шлём чаще раза в 300 мс: иначе долбёжка вызывала бы поток ответов
const n0 = (z, n) => { if (n - (z.no || 0) < 300) return true; z.no = n; return false; };
