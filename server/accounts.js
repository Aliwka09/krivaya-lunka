// Аккаунты, сессии, профили и рейтинг. Без привязки к Cloudflare: нужна только база с exec(sql, ...args).toArray().
import { cleanNick, nickKey, goodPin } from '../shared/nick.js';
import { TRICKS } from '../shared/ask.js';
import { points, weekOf, weekEnd } from '../shared/rating.js';
// 50 тысяч кругов: около 10 мс процессора. В Worker на Free весь запрос укладывается в 10 мс, поэтому считает Durable Object (у него 30 с).
// Предел Cloudflare 100 тысяч. Число лежит рядом с хэшем, его можно менять, старые аккаунты продолжат входить.
const ITER = 50000, DEVICES = 10, HOUR = 36e5, DAY = 864e5, PROF_MAX = 8000, CAP = 9999999, TOP = 50;
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return !d; };
export async function pinHash(pin, salt, it) { const k = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: it }, k, 256)); }
export const goodKey = k => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k);
const obj = o => !!o && typeof o === 'object' && !Array.isArray(o), int = (v, hi) => typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(hi, Math.floor(v))) : 0;
const SEC = ['c', 'b', 'h', 't'], idOk = x => typeof x === 'string' && /^[\w-]{1,16}$/.test(x), short = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
// Профиль собирается заново только из известных полей. null: это не профиль
export function cleanProf(o) {
  if (!obj(o) || typeof o.coins !== 'number' || !isFinite(o.coins) || !obj(o.own) || !obj(o.look)) return null; const p = { v: 2, coins: int(o.coins, CAP), own: {}, look: {}, st: {} };
  for (const k of SEC) { const a = o.own[k] ?? []; if (!Array.isArray(a) || a.length > 200) return null; p.own[k] = [...new Set(a.filter(idOk))]; p.look[k] = idOk(o.look[k]) ? o.look[k] : ''; }
  for (const k of ['games', 'wins', 'aces']) p.st[k] = int(obj(o.st) ? o.st[k] : 0, CAP);
  p.gift = short(o.gift, 12); p.giftN = int(o.giftN, 7); p.tut = int(o.tut, 99); p.paid = (Array.isArray(o.paid) ? o.paid : []).filter(x => typeof x === 'string' && x.length < 40).slice(-20);
  const d = obj(o.day) ? o.day : {}; p.day = { d: short(d.d, 12), deal: (Array.isArray(d.deal) ? d.deal : []).slice(0, 3).filter(x => Array.isArray(x) && SEC.includes(x[0]) && idOk(x[1])).map(x => [x[0], x[1], int(x[2], 100)]), task: (Array.isArray(d.task) ? d.task : []).slice(0, 3).filter(x => obj(x) && idOk(x.id)).map(x => ({ id: x.id, n: int(x.n, 999), got: x.got ? 1 : 0 })) };
  p.bag = {}; for (const k in TRICKS) { const n = int(obj(o.bag) ? o.bag[k] : 0, 99); if (n) p.bag[k] = n; } p.q = typeof o.q === 'string' && o.q.length <= 1500 && /^(?:[a-z]:[\w-]+(?:\.|$))*$/.test(o.q) ? o.q : ''; return enc.encode(JSON.stringify(p)).length > PROF_MAX ? null : p;
}
export class Accounts {
  constructor(db, { now = Date.now, free = false } = {}) {
    Object.assign(this, { now, free, cache: {}, puts: new Map(), cleanAt: 0 }); this.q = (s, ...a) => db.exec(s, ...a).toArray();
    for (const s of ['acc(uid TEXT PRIMARY KEY, k TEXT NOT NULL UNIQUE, nick TEXT NOT NULL, salt TEXT NOT NULL, pin TEXT NOT NULL, it INTEGER NOT NULL, made INTEGER NOT NULL, rev INTEGER NOT NULL, tags TEXT NOT NULL, look TEXT NOT NULL, prof TEXT NOT NULL)', 'ses(h TEXT PRIMARY KEY, uid TEXT NOT NULL, at INTEGER NOT NULL)', 'tries(k TEXT PRIMARY KEY, n INTEGER NOT NULL, till INTEGER NOT NULL, at INTEGER NOT NULL)', 'ip(k TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL)', 'played(m TEXT PRIMARY KEY, at INTEGER NOT NULL)', 'stat(wk INTEGER NOT NULL, uid TEXT NOT NULL, pts INTEGER NOT NULL, wins INTEGER NOT NULL, games INTEGER NOT NULL, PRIMARY KEY(wk, uid))']) this.q(`CREATE TABLE IF NOT EXISTS ${s} WITHOUT ROWID`);
    this.q('CREATE INDEX IF NOT EXISTS ses_uid ON ses(uid)'); this.q('CREATE INDEX IF NOT EXISTS stat_top ON stat(wk, pts DESC, wins DESC, games, uid)');
  }
  // Раз в сутки убираем то, что уже ни на что не влияет
  clean() { const n = this.now(); if (n < this.cleanAt) return; this.cleanAt = n + DAY; this.q('DELETE FROM tries WHERE at < ?', n - DAY); this.q('DELETE FROM ip WHERE at < ?', n - DAY); this.q('DELETE FROM played WHERE at < ?', n - 30 * DAY); this.q('DELETE FROM stat WHERE wk > 0 AND wk < ?', weekOf(n) - 4); }
  // Счётчик на адрес: сколько ещё ждать (мс) или 0. Сам адрес не храним, только отпечаток
  ipWait(k, max) { const r = this.q('SELECT n, at FROM ip WHERE k = ?', k)[0], n = this.now(); return !this.free && r && n - r.at < HOUR && r.n >= max ? r.at + HOUR - n : 0; }
  ipAdd(k) { const n = this.now(); this.q('INSERT INTO ip VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN ? - at < ? THEN n + 1 ELSE 1 END, at = CASE WHEN ? - at < ? THEN at ELSE ? END', k, n, n, HOUR, n, HOUR, n); }
  open(uid, h) { this.q('INSERT OR REPLACE INTO ses VALUES (?, ?, ?)', h, uid, this.now()); const l = this.q('SELECT h FROM ses WHERE uid = ? ORDER BY at DESC', uid); for (const x of l.filter(x => x.h !== h).slice(DEVICES - 1)) this.q('DELETE FROM ses WHERE h = ?', x.h); }
  view(a, key) { return { s: 200, key, id: a.uid, nick: a.nick, rev: a.rev, tags: a.tags.split(','), prof: JSON.parse(a.prof) }; }
  // Ключ сессии придумывает телефон: если ответ потерялся в сети, повтор с тем же ключом вернёт готовый аккаунт, а не «ник занят»
  async create({ nick, pin, key, prof } = {}, ip = '') {
    const name = cleanNick(nick), p = cleanProf(prof); if (!name) return { s: 400, error: 'nick' }; if (!goodPin(pin)) return { s: 400, error: 'pin' }; if (!goodKey(key) || !p) return { s: 400, error: 'bad' };
    const k = nickKey(name), h = await sha(key), i = 'n' + (await sha(ip)).slice(0, 20); this.clean();
    const busy = () => { const o = this.q('SELECT * FROM acc WHERE k = ?', k)[0]; if (o) return this.q('SELECT uid FROM ses WHERE h = ?', h)[0]?.uid === o.uid ? this.view(o, key) : { s: 409, error: 'taken' }; const w = this.ipWait(i, 15); return w ? { s: 429, error: 'many', wait: Math.ceil(w / 1000) } : null; };
    let no = busy(); if (no) return no; const salt = rnd(16), ph = await pinHash(pin, salt, ITER); no = busy(); if (no) return no; // пока считали, ник могли занять
    const uid = rnd(6); this.q('INSERT INTO acc VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)', uid, k, name, salt, ph, ITER, this.now(), '', JSON.stringify(p.look), JSON.stringify(p)); this.ipAdd(i); this.open(uid, h); return this.view(this.q('SELECT * FROM acc WHERE uid = ?', uid)[0], key);
  }
  async login({ nick, pin, key } = {}, ip = '') {
    if (!goodKey(key)) return { s: 400, error: 'bad' }; const name = cleanNick(nick), n = this.now(); if (!name || !goodPin(pin)) return { s: 403, error: 'wrong' };
    const k = nickKey(name), h = await sha(key), i = 'l' + (await sha(ip)).slice(0, 20); this.clean(); const w = this.ipWait(i, 40); if (w) return { s: 429, error: 'wait', wait: Math.ceil(w / 1000) };
    // Попытку записываем до проверки, чтобы пачка одновременных запросов не проскочила мимо счётчика. Для несуществующих ников всё то же самое
    const t = this.q('SELECT * FROM tries WHERE k = ?', k)[0]; if (t && t.till > n) return { s: 429, error: 'wait', wait: Math.ceil((t.till - n) / 1000) };
    const c = (t && n - t.at < DAY ? t.n : 0) + 1; this.q('INSERT OR REPLACE INTO tries VALUES (?, ?, ?, ?)', k, c, c >= 5 ? n + Math.min(HOUR, 3e4 * 2 ** (c - 5)) : 0, n);
    const a = this.q('SELECT * FROM acc WHERE k = ?', k)[0], ph = await pinHash(pin, a?.salt || 'нет такого', a?.it || ITER);
    if (!a || !same(ph, a.pin)) { this.ipAdd(i); return { s: 403, error: 'wrong' }; }
    this.q('DELETE FROM tries WHERE k = ?', k); this.open(a.uid, h); return this.view(this.q('SELECT * FROM acc WHERE uid = ?', a.uid)[0], key);
  }
  async who(key) {
    if (!goodKey(key)) return null; const h = await sha(key), r = this.q('SELECT s.at, a.uid, a.nick FROM ses s JOIN acc a ON a.uid = s.uid WHERE s.h = ?', h)[0]; if (!r) return null;
    if (this.now() - r.at > 7 * DAY) this.q('UPDATE ses SET at = ? WHERE h = ?', this.now(), h); return { id: r.uid, nick: r.nick }; // свежесть отмечаем раз в неделю
  }
  async out(key) { if (goodKey(key)) this.q('DELETE FROM ses WHERE h = ?', await sha(key)); return { s: 200, ok: 1 }; }
  async me(key, rev) { const u = await this.who(key); if (!u) return { s: 401, error: 'auth' }; const v = this.view(this.q('SELECT * FROM acc WHERE uid = ?', u.id)[0], key); if (v.rev === rev) delete v.prof; return v; }
  // Запись принимается только поверх той версии, которую телефон видел. Иначе 409 и свежий профиль: телефон сложит изменения сам
  async put(key, { rev, tag, prof } = {}) {
    const u = await this.who(key); if (!u) return { s: 401, error: 'auth' }; const p = cleanProf(prof); if (!p || !Number.isInteger(rev) || typeof tag !== 'string' || !/^[a-z0-9]{6,16}$/.test(tag)) return { s: 400, error: 'bad' };
    const n = this.now(); let c = this.puts.get(u.id); if (!c || n - c.at > 6e4) { if (this.puts.size > 2000) this.puts.clear(); this.puts.set(u.id, c = { at: n, n: 0 }); } if (++c.n > 30 && !this.free) return { s: 429, error: 'many', wait: 60 };
    const a = this.q('SELECT * FROM acc WHERE uid = ?', u.id)[0]; if (a.rev !== rev) return { ...this.view(a), s: 409, error: 'rev' };
    const old = JSON.parse(a.prof); for (const k of SEC) p.own[k] = [...new Set([...old.own[k], ...p.own[k]])]; // покупки не исчезают, даже если телефон со старой версией о них не знает
    if (!obj(prof.bag) && old.bag) p.bag = old.bag; if (typeof prof.q !== 'string' && old.q) p.q = old.q; const v = JSON.stringify(p); if (v === a.prof) return { s: 200, rev }; if (enc.encode(v).length > PROF_MAX) return { s: 400, error: 'bad' };
    this.q('UPDATE acc SET rev = ?, tags = ?, look = ?, prof = ? WHERE uid = ?', rev + 1, [tag, ...a.tags.split(',').filter(Boolean)].slice(0, 8).join(','), JSON.stringify(p.look), v, u.id); return { s: 200, rev: rev + 1 };
  }
  // Итог онлайн-матча от комнаты. Повтор того же матча ничего не меняет
  result(m, l) {
    const n = this.now(); l = l.filter(p => this.q('SELECT 1 FROM acc WHERE uid = ?', p.id).length); if (l.length < 2 || this.q('SELECT 1 FROM played WHERE m = ?', m).length) return false; this.clean(); this.q('INSERT INTO played VALUES (?, ?)', m, n);
    for (const p of points(l)) for (const w of [0, weekOf(n)]) this.q('INSERT INTO stat VALUES (?, ?, ?, ?, 1) ON CONFLICT(wk, uid) DO UPDATE SET pts = pts + excluded.pts, wins = wins + excluded.wins, games = games + 1', w, p.id, p.pts, p.win); this.cache = {}; return true;
  }
  async top(kind, key) {
    const n = this.now(), w = kind === 'all' ? 0 : weekOf(n), u = await this.who(key); let c = this.cache[kind];
    if (!c || c.w !== w || n - c.at > 15e3) { const l = this.q('SELECT s.uid AS id, a.nick, a.look, s.pts, s.wins, s.games FROM stat s JOIN acc a ON a.uid = s.uid WHERE s.wk = ? ORDER BY s.pts DESC, s.wins DESC, s.games, s.uid LIMIT ?', w, TOP); l.forEach((p, i) => { const q = l[i - 1]; p.look = JSON.parse(p.look); p.place = q && q.pts === p.pts && q.wins === p.wins ? q.place : i + 1; }); c = this.cache[kind] = { w, at: n, l }; }
    let me = null; if (u) { const s = this.q('SELECT pts, wins, games FROM stat WHERE wk = ? AND uid = ?', w, u.id)[0]; me = { id: u.id, nick: u.nick, look: JSON.parse(this.q('SELECT look FROM acc WHERE uid = ?', u.id)[0].look), pts: 0, wins: 0, games: 0, place: 0, ...s }; if (s) me.place = 1 + this.q('SELECT COUNT(*) AS c FROM stat WHERE wk = ? AND (pts > ? OR (pts = ? AND wins > ?))', w, s.pts, s.pts, s.wins)[0].c; }
    return { s: 200, list: c.l, me, end: w ? weekEnd(w) : 0 };
  }
}
