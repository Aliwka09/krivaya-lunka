// Профиль игрока: лежит на устройстве, с аккаунтом его держит в порядке src/account.js.
import { DEF, TABS } from './catalog.js';
import { TRICKS, CN_MAX } from '../shared/ask.js';
import { qbits, qjoin, qtake } from './qmem.js';
const KEY = 'lunka1', rid = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return [...a].map(x => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); };
const START = 50, CAP = 9999999;
const fresh = () => ({ v: 2, id: rid(20), name: '', coins: START, own: { c: ['smile'], b: ['own', 'blue'], h: ['none', 'party'], t: ['none'] }, look: { ...DEF }, st: { games: 0, wins: 0, aces: 0 }, gift: '', giftN: 0, day: { d: '', deal: [], task: [] }, set: { snd: 1, mus: 1, vib: 1, q: 'auto' }, tut: 0, paid: [], bag: {}, dev: rid(6), bills: [] });
const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, int = (v, hi = CAP) => { v = Math.floor(+v); return v > 0 ? Math.min(hi, v) : 0; }, str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const item = (k, id) => TABS.find(t => t.k === k)?.items.find(i => i.id === id);
// Запас пакостей: сколько штук каждой, всегда в одном порядке
const bagOf = o => { const b = {}; for (const k in TRICKS) { const n = int(obj(o)[k], 99); if (n) b[k] = n; } return b; };
export const PACK = 5, packPrice = k => TRICKS[k] * 4; // пачка: пять штук по цене четырёх
// Любой мусор из памяти телефона превращается в рабочий профиль, лишние поля не мешают
function fix(o) {
  o = obj(o); const f = fresh(), p = { ...f, ...o }; p.v = 2; p.id = typeof o.id === 'string' && /^[a-z0-9]{8,32}$/.test(o.id) ? o.id : f.id; p.name = str(o.name, 12); delete p.code; p.coins = 'coins' in o ? int(o.coins) : START; p.tut = int(o.tut, 99); p.gift = str(o.gift, 12); p.giftN = int(o.giftN, 7);
  p.set = { ...f.set }; for (const k of ['snd', 'mus', 'vib']) if (k in obj(o.set)) p.set[k] = o.set[k] ? 1 : 0; if (['auto', '1', '2', '3'].includes(String(obj(o.set).q))) p.set.q = String(o.set.q);
  p.st = {}; for (const k in f.st) p.st[k] = int(obj(o.st)[k]); p.paid = Array.isArray(o.paid) ? o.paid.filter(x => typeof x === 'string').slice(-20) : [];
  p.bag = bagOf(o.bag); p.dev = /^[a-z0-9]{6}$/.test(o.dev) ? o.dev : f.dev; p.bills = Array.isArray(o.bills) ? o.bills.filter(x => typeof x === 'string').slice(-60) : [];
  p.own = {}; p.look = {}; for (const t of TABS) { const a = obj(o.own)[t.k]; p.own[t.k] = [...new Set([...f.own[t.k], ...(Array.isArray(a) ? a : [])])].filter(i => item(t.k, i)); const l = obj(o.look)[t.k]; p.look[t.k] = p.own[t.k].includes(l) ? l : f.look[t.k]; }
  const d = obj(o.day); p.day = { d: str(d.d, 12), deal: (Array.isArray(d.deal) ? d.deal : []).filter(x => Array.isArray(x) && item(x[0], x[1]) && x[2] >= 5 && x[2] <= 60).slice(0, 3), task: (Array.isArray(d.task) ? d.task : []).filter(x => TASKS[obj(x).id]).map(x => ({ id: x.id, n: int(x.n, 999), got: x.got ? 1 : 0 })).slice(0, 3) }; return p;
}
// Задания дня: по одному из каждой группы. ev: событие для store.track
export const TASKS = {
  match2: { g: 0, ev: 'match', n: 2, c: 60, t: 'Сыграй 2 матча' }, match3: { g: 0, ev: 'match', n: 3, c: 80, t: 'Сыграй 3 матча' }, hole9: { g: 0, ev: 'hole', n: 9, c: 60, t: 'Закрой 9 лунок' }, win1: { g: 0, ev: 'win', n: 1, c: 80, t: 'Победи в матче' },
  prank3: { g: 1, ev: 'prank', n: 3, c: 50, t: 'Используй 3 подлянки' }, prank5: { g: 1, ev: 'prank', n: 5, c: 70, t: 'Используй 5 подлянок' }, box4: { g: 1, ev: 'box', n: 4, c: 50, t: 'Подбери 4 коробки' }, box6: { g: 1, ev: 'box', n: 6, c: 70, t: 'Подбери 6 коробок' },
  ace1: { g: 2, ev: 'ace', n: 1, c: 90, t: 'Попади с первого удара' }, par3: { g: 2, ev: 'par', n: 3, c: 60, t: 'Пройди 3 лунки в пар' }, par5: { g: 2, ev: 'par', n: 5, c: 80, t: 'Пройди 5 лунок в пар' }, bird2: { g: 2, ev: 'birdie', n: 2, c: 80, t: 'Обыграй пар 2 раза' }
};
const dayKey = (d = new Date()) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const dice = s => { let x = hash(s) || 1; return n => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; }; };
// Витрина дня зависит только от даты и от того, что уже куплено к началу дня: три товара из разных разделов
export function dealsFor(day, own) {
  const r = dice('deal' + day), pool = TABS.flatMap(t => t.items.filter(i => i.price && !own?.[t.k]?.includes(i.id)).map(i => ({ k: t.k, i }))), out = [];
  for (const [lo, hi] of [[1, 1], [2, 2], [0, 3]]) { let a = pool.filter(x => x.i.rar >= lo && x.i.rar <= hi && !out.includes(x)); if (!a.length) a = pool.filter(x => !out.includes(x)); const b = a.filter(x => !out.some(o => o.k === x.k)); if (b.length) a = b; if (a.length) out.push(a[r(a.length)]); }
  return out.map(x => [x.k, x.i.id, [25, 30, 30, 35, 40][r(5)]]);
}
export function tasksFor(day) { const r = dice('task' + day); return [0, 1, 2].map(g => { const a = Object.keys(TASKS).filter(k => TASKS[k].g === g); return { id: a[r(a.length)], n: 0, got: 0 }; }); }
export const GIFTS = [50, 60, 70, 80, 90, 100, 150]; // подарок по дням подряд
let mem = null;
export const store = {
  load() { let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch { } mem = fix(o); this.today(); this.save(1); return mem; },
  get p() { return mem || this.load(); },
  save(quiet) { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { } if (!quiet) this.onSave?.(); },
  // То, что принадлежит аккаунту. Ключ устройства, ник и настройки звука сюда не входят
  snap(o = this.p) { const { v, coins, own, look, st, gift, giftN, tut, paid, day } = o; return JSON.parse(JSON.stringify({ v, coins, own, look, st, gift, giftN, tut, paid, day, bag: bagOf(o.bag), q: qbits() })); }, // q: виденные вопросы «Мусабаки»
  blank: () => store.snap(fresh()),
  // Подменяет профиль на месте: на него ссылаются экраны
  put(o) { qtake(o.q); delete this.p.q; Object.assign(this.p, fix({ ...o, q: undefined, id: mem.id, name: mem.name, set: mem.set, dev: mem.dev, bills: mem.bills })); this.today(); this.save(1); },
  // Складывает изменения с двух устройств: base это то, что телефон видел на сервере в последний раз
  merge(srv, loc, base) {
    const o = { ...srv, coins: int(srv.coins + loc.coins - base.coins), st: {}, own: {}, look: {}, tut: Math.max(srv.tut, loc.tut), paid: [...new Set([...srv.paid, ...loc.paid])].slice(-20) }, ne = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
    for (const k in loc.st) o.st[k] = int(srv.st[k] + loc.st[k] - base.st[k]); for (const t of TABS) { o.own[t.k] = [...new Set([...srv.own[t.k] || [], ...loc.own[t.k] || []])]; o.look[t.k] = loc.look[t.k] !== base.look[t.k] ? loc.look[t.k] : srv.look[t.k]; }
    o.bag = {}; for (const k in TRICKS) o.bag[k] = Math.max(0, (srv.bag?.[k] || 0) + (loc.bag?.[k] || 0) - (base.bag?.[k] || 0)); o.bag = bagOf(o.bag); o.q = qjoin(srv.q, loc.q);
    if (loc.gift !== base.gift) { o.gift = loc.gift; o.giftN = loc.giftN; }
    if (loc.day.d === srv.day.d) o.day = { ...srv.day, task: srv.day.task.map(t => { const q = loc.day.task.find(x => x.id === t.id); return q ? { id: t.id, n: Math.max(t.n, q.n), got: t.got || q.got } : t; }) }; else if (ne(loc.day, base.day)) o.day = loc.day; return o;
  },
  day: () => dayKey(),
  // новый день: новая витрина и новые задания
  today() { const p = this.p, d = dayKey(); if (p.day.d !== d || p.day.task.length !== 3) { p.day = { d, deal: dealsFor(d, p.own), task: tasksFor(d) }; this.save(1); } return p.day; },
  owns: (k, id) => !!mem.own[k]?.includes(id),
  off(k, id) { return this.today().deal.find(x => x[0] === k && x[1] === id)?.[2] || 0; },
  price(k, id) { const it = item(k, id); return it ? Math.ceil(it.price * (100 - this.off(k, id)) / 500) * 5 : Infinity; },
  // seen: цена на кнопке. В полночь скидка сгорает, и списать больше показанного нельзя
  buy(k, it, seen) { const id = it?.id, c = this.price(k, id); if (seen !== undefined && c > seen) return false; if (!item(k, id) || this.owns(k, id) || !(mem.coins >= c)) return false; mem.coins -= c; mem.own[k].push(id); this.save(); return true; },
  wear(k, id) { if (!this.owns(k, id)) return false; mem.look[k] = id; this.save(); return true; },
  giftReady() { return this.p.gift !== dayKey(); },
  giftNext() { const y = new Date(); y.setDate(y.getDate() - 1); const r = this.giftReady(); return GIFTS[Math.min(7, (r && mem.gift !== dayKey(y) ? 0 : mem.giftN) + 1) - 1]; },
  gift() { if (!this.giftReady()) return 0; const y = new Date(); y.setDate(y.getDate() - 1); mem.giftN = mem.gift === dayKey(y) ? Math.min(7, mem.giftN + 1) : 1; mem.gift = dayKey(); const c = GIFTS[mem.giftN - 1]; mem.coins = int(mem.coins + c); this.save(); return c; },
  // события: match, win, hole, ace считает reward; prank, box, par, birdie присылает игра
  track(ev, n = 1) { n = int(n, 99); if (!n) return; let hit = false; for (const t of this.today().task) { const q = TASKS[t.id]; if (q.ev === ev && t.n < q.n) { t.n = Math.min(q.n, t.n + n); hit = true; if (t.n >= q.n) this.onTask?.(q); } } if (hit) this.save(); },
  tasks() { return this.today().task.map(t => ({ ...TASKS[t.id], id: t.id, have: t.n, got: t.got, done: t.n >= TASKS[t.id].n })); },
  claim(id) { const t = this.today().task.find(t => t.id === id), q = TASKS[id]; if (!t || t.got || t.n < q.n) return 0; t.got = 1; mem.coins = int(mem.coins + q.c); this.save(); return q.c; },
  claimable() { return this.tasks().filter(t => t.done && !t.got).length; },
  // «Мусабака»: монеты за верные подсказки друзьям
  helped(n) { const c = 10 * int(n, 5); if (c) { mem.coins = int(mem.coins + c); this.save(); } return c; },
  // «Мусабака»: монеты из кубиков и за серии. Сервер шлёт, сколько набрано за матч, телефон доплачивает разницу: потерянное сообщение ничего не съест
  found(match, n) { n = int(n, CN_MAX); if (!match || !n) return 0; let o = null; try { o = JSON.parse(localStorage.getItem('lunkaFound')); } catch { } const was = obj(o).m === match ? int(o.n, CN_MAX) : 0, c = n - was; if (c <= 0) return 0; try { localStorage.setItem('lunkaFound', JSON.stringify({ m: match, n })); } catch { return 0; } mem.coins = int(this.p.coins + c); this.save(); return c; },
  // Пакости. Чек от сервера оплачивается один раз и только на том телефоне, который покупал. c = 0: ушла штука из запаса
  bag: k => mem.bag[k] || 0, cheque: () => mem.dev + '.' + rid(8),
  bill(b, k, c) { if (typeof b !== 'string' || !b.startsWith(this.p.dev + '.') || mem.bills.includes(b)) return false; mem.bills = [...mem.bills, b].slice(-60); if (c) mem.coins = int(mem.coins - int(c, 99)); else mem.bag = bagOf({ ...mem.bag, [k]: this.bag(k) - 1 }); this.save(); return true; },
  pack(k) { const c = packPrice(k); if (!(mem.coins >= c) || this.bag(k) + PACK > 99) return false; mem.coins -= c; mem.bag = bagOf({ ...mem.bag, [k]: this.bag(k) + PACK }); this.save(); return true; },
  // награда за матч; один матч оплачивается один раз
  reward(match, place, players, holes, aces, bots) {
    match = String(match ?? ''); if (!match || this.p.paid.includes(match)) return null; players = Math.max(1, Math.min(4, int(players, 4))); place = Math.min(players - 1, int(place, 3)); holes = Math.min(9, int(holes, 9)); aces = Math.min(holes, int(aces, 9));
    const base = players > 1 ? [120, 95, 80, 70][place] : 40, win = Math.round(base * holes / 6 * (bots ? .7 : 1)), ace = aces * 20, sum = win + ace;
    mem.coins = int(mem.coins + sum); mem.st.games++; if (place === 0 && players > 1) { mem.st.wins++; this.track('win'); } mem.st.aces += aces; mem.paid = [...mem.paid, match].slice(-20); this.track('match'); this.track('hole', holes); this.track('ace', aces); this.save(); return { win, ace, sum };
  }
};
// Вторая вкладка (зашёл по ссылке друга) меняет тот же профиль: подхватываем, чтобы не затереть её монеты
addEventListener('storage', e => { if (e.key === KEY && e.newValue && mem) try { Object.assign(mem, fix(JSON.parse(e.newValue))); } catch { } });
