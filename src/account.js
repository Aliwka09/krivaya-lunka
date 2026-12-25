// Аккаунт: вход, ключ сессии и обмен профилем с сервером.
// В памяти телефона: key (ключ сессии), id, nick, rev и base (профиль, который видели на сервере), pend (отправка без ответа).
import { store } from './store.js';
const KEY = 'lunkaAcc', WAIT = 12e3, rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
let mem = null, tm = 0, line = Promise.resolve(), flying = false, tryKey = '';
// Память читаем каждый раз заново: вторая вкладка могла войти, выйти или отправить профиль
const read = () => { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch { return mem; } };
const write = a => { mem = a; try { a ? localStorage.setItem(KEY, JSON.stringify(a)) : localStorage.removeItem(KEY); } catch { } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), dirty = a => !!a?.key && !same(store.snap(), a.base);
// Нет сети или сервер лежит: исключение. Любой осмысленный ответ возвращается как есть, s это код ответа
async function api(what, { method = 'POST', key, body, keepalive, ms = 12e3 } = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch('/api/acc/' + what, { method, keepalive, signal: c.signal, headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) }); if (r.status >= 500) throw new Error('server'); return { s: r.status, ...await r.json() }; } finally { clearTimeout(t); }
}
// По одному обмену за раз, в том числе между вкладками
const queue = f => { const g = () => navigator.locks ? navigator.locks.request('lunka-acc', f) : f(); return line = line.then(g, g); };
// Сервер ушёл вперёд: складываем. Если последняя отправка всё же дошла (ответ потерялся), считаем изменения уже от неё, иначе монеты удвоились бы
function absorb(a, r) { if (r.prof) { const base = a.pend && r.tags.includes(a.pend.tag) ? a.pend.snap : a.base; store.put(store.merge(r.prof, store.snap(), base)); a.base = r.prof; a.rev = r.rev; account.onChange?.(); } a.pend = null; a.nick = r.nick; write(a); }
async function send(a, keepalive) {
  const snap = store.snap(), tag = rnd(6); a.pend = { tag, snap }; write(a); const r = await api('prof', { method: 'PUT', key: a.key, keepalive, body: { rev: a.rev, tag, prof: snap } });
  const b = read(); if (b?.key !== a.key || b.pend?.tag !== tag) return 'stale'; if (r.s === 200) { b.base = snap; b.rev = r.rev; b.pend = null; write(b); } else if (r.s === 409) absorb(b, r); else if (r.s === 401) dead(b); else { b.pend = null; write(b); } return r.s;
}
function dead(a) { a.key = ''; a.pend = null; write(a); account.onDead?.(); }
const plan = (ms = WAIT) => { if (!tm && read()?.key) tm = setTimeout(() => { tm = 0; account.sync().catch(() => { }); }, ms); };
const hello = r => { store.p.name = r.nick; store.save(1); navigator.storage?.persist?.().catch(() => { }); account.onChange?.(); };
export const account = {
  get on() { return !!read()?.key; }, get key() { return read()?.key || ''; }, get id() { return read()?.id || ''; }, get nick() { return read()?.nick || ''; },
  // Был ли у гостя прогресс, который жалко потерять
  get loot() { if (read()) return 0; const p = store.snap(), f = store.blank(); return p.coins > f.coins || p.st.games || Object.keys(f.own).some(k => p.own[k].length > f.own[k].length) ? p.coins || 1 : 0; },
  // Сверка с сервером. Бросает исключение, если нет связи
  sync() { clearTimeout(tm); tm = 0; return queue(async () => {
    let a = read(); if (!a?.key) return; const r = await api('me?rev=' + a.rev, { method: 'GET', key: a.key }); a = read(); if (!a?.key) return; if (r.s === 401) return dead(a); if (r.s !== 200) throw new Error('sync'); absorb(a, r);
    for (let i = 0; i < 3 && dirty(a = read()); i++) if (await send(a) === 429) break; if (dirty(read())) plan(6e4); }); },
  // Игру сворачивают: отправляем сразу, пока страница жива. Не дойдёт, разберёмся при следующем запуске
  flush() { if (!tm || flying) return; const a = read(); if (a?.pend || !dirty(a)) return; clearTimeout(tm); tm = 0; flying = true; send(a, true).catch(() => { }).finally(() => { flying = false; }); },
  // Память телефона стёрта, а cookie жива: заходим без вопросов
  async back() { const r = await api('back', { ms: 4e3 }); if (r.s !== 200 || read()) return this.on; store.put(this.loot ? store.merge(r.prof, store.snap(), store.blank()) : r.prof); write({ key: r.key, id: r.id, nick: r.nick, rev: r.rev, base: r.prof, pend: null }); hello(r); if (dirty(read())) plan(1e3); return true; },
  // Гость переносит профиль в новый аккаунт; если это второй аккаунт, он начинается с нуля
  async create(nick, pin) { const prev = read(); if (prev?.key) await this.sync(); const prof = prev ? store.blank() : store.snap(); tryKey ||= rnd(32); const r = await api('new', { body: { nick, pin, key: tryKey, prof } }); if (r.s !== 200) return r; tryKey = ''; if (prev) store.put(r.prof); this.enter(r, prev); return r; },
  // ask(монеты): взять ли с собой то, что гость заработал без входа
  async login(nick, pin, ask) {
    const prev = read(); if (prev?.key) await this.sync(); tryKey ||= rnd(32); const r = await api('in', { body: { nick, pin, key: tryKey } }); if (r.s !== 200) return r; tryKey = '';
    if (prev?.id === r.id) { const old = prev.key, a = { ...read(), key: r.key }; absorb(a, r); hello(r); plan(1e3); if (old) api('out', { key: old }).catch(() => { }); return r; }
    const n = this.loot; store.put(n && await ask(n) ? store.merge(r.prof, store.snap(), store.blank()) : r.prof); this.enter(r, prev); return r;
  },
  enter(r, prev) { write({ key: r.key, id: r.id, nick: r.nick, rev: r.rev, base: r.prof, pend: null }); hello(r); if (dirty(read())) plan(1e3); if (prev?.key) api('out', { key: prev.key }).catch(() => { }); },
  // Сначала убеждаемся, что всё сохранено. Без связи не выходим, чтобы не потерять монеты
  async out() { await this.sync(); const a = read(); if (dirty(a)) throw new Error('dirty'); const r = await api('out', { key: a?.key }); if (r.s !== 200) throw new Error('out'); clearTimeout(tm); tm = 0; write(null); store.p.name = ''; store.put(store.blank()); this.onChange?.(); },
  drop() { const a = read(); if (a?.key) dead(a); },
  async top(t) { const r = await api('top?t=' + t, { method: 'GET', key: this.key }); if (r.s !== 200) throw new Error('top'); return r; }
};
store.onSave = () => plan();
document.addEventListener('visibilitychange', () => { if (document.hidden) account.flush(); else if (account.on) account.sync().catch(() => { }); }); addEventListener('pagehide', () => account.flush());
