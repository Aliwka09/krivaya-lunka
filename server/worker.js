// Сервер Cloudflare: раздаёт игру, держит комнаты, аккаунты с рейтингом (Durable Objects) и старые сохранения по коду.
import { DurableObject } from 'cloudflare:workers';
import { Room } from '../shared/room.js';
import { VER } from '../shared/proto.js';
import { Accounts, goodKey } from './accounts.js';
const HEAD = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: HEAD });
const SAVE_MAX = 8000, CHUNK = 16384;
// Читаем тело не дальше предела, чтобы огромный запрос не занимал память
async function readBody(req, max) {
  if (+req.headers.get('content-length') > max) return null; if (!req.body) return '';
  const rd = req.body.getReader(), parts = []; let n = 0;
  for (; ;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { rd.cancel().catch(() => { }); return null; } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return new TextDecoder().decode(all);
}
async function save(req, o) {
  if (req.method === 'GET') { const v = await o.get(); return v ? new Response(v, { headers: HEAD }) : json({ error: 'none' }, 404); }
  if (req.method !== 'PUT') return json({ error: 'method' }, 405);
  const b = await readBody(req, SAVE_MAX); if (b === null) return json({ error: 'big' }, 413);
  let v; try { v = JSON.parse(b); } catch { } if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.coins !== 'number' || typeof v.own !== 'object') return json({ error: 'bad' }, 400);
  delete v.id; await o.put(JSON.stringify(v)); return json({ ok: 1 });
}
// ---------- аккаунты. Ключ сессии лежит у телефона и дублируется в cookie: Safari через неделю без визитов стирает память страницы, а cookie сервера нет
const accBox = env => env.ACC.get(env.ACC.idFromName('main'));
const cookie = (u, key) => `lunka=${key}; Path=/api/; Max-Age=${key ? 34560000 : 0}; HttpOnly; SameSite=Strict${u.protocol === 'https:' ? '; Secure' : ''}`;
const ipOf = req => { const ip = req.headers.get('cf-connecting-ip') || ''; return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip; }; // у IPv6 дом получает целую сеть
async function acc(req, env, u, what) {
  const box = accBox(env), key = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), need = { new: 'POST', in: 'POST', out: 'POST', back: 'POST', me: 'GET', prof: 'PUT', top: 'GET' }[what]; if (req.method !== need) return json({ error: 'method' }, 405);
  let b = {}; if (what === 'new' || what === 'in' || what === 'prof') { const t = await readBody(req, 12000); if (t === null) return json({ error: 'big' }, 413); try { b = JSON.parse(t); } catch { } if (!b || typeof b !== 'object' || Array.isArray(b)) b = {}; }
  let r; if (what === 'new') r = await box.create(b, ipOf(req)); else if (what === 'in') r = await box.login(b, ipOf(req)); else if (what === 'out') r = await box.out(key); else if (what === 'prof') r = await box.put(key, b); else if (what === 'top') r = await box.top(u.searchParams.get('t') === 'all' ? 'all' : 'week', key);
  else { const k = what === 'back' ? (req.headers.get('cookie') || '').match(/(?:^|; *)lunka=([a-f0-9]{64})/)?.[1] : key; r = goodKey(k) ? await box.me(k, what === 'me' ? +u.searchParams.get('rev') : -1) : { s: 401, error: 'auth' }; }
  const { s, ...o } = r, k = o.key; if (what === 'me') delete o.key; const res = json(o, s); if (s === 200 && k) res.headers.set('set-cookie', cookie(u, k)); if (what === 'out') res.headers.set('set-cookie', cookie(u, '')); return res;
}
export class AccBox extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.a = new Accounts(ctx.storage.sql, { free: env.TEST === '1' }); }
  create(b, ip) { return this.a.create(b, ip); } login(b, ip) { return this.a.login(b, ip); } out(k) { return this.a.out(k); } me(k, rev) { return this.a.me(k, rev); } put(k, b) { return this.a.put(k, b); }
  who(k) { return this.a.who(k); } top(t, k) { return this.a.top(t, k); } result(m, l) { return this.a.result(m, l); }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      if (u.pathname === '/api/new') {
        if (req.method !== 'POST') return json({ error: 'method' }, 405);
        for (let i = 0; i < 12; i++) { const code = String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000); if (await env.ROOMS.get(env.ROOMS.idFromName(code)).reserve()) return json({ code }); }
        return json({ error: 'busy' }, 503);
      }
      let m = u.pathname.match(/^\/api\/room\/(\d{4})$/);
      if (m) return await env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
      m = u.pathname.match(/^\/api\/acc\/(new|in|out|back|me|prof|top)$/);
      if (m) return await acc(req, env, u, m[1]);
      m = u.pathname.match(/^\/api\/save\/([A-Z0-9]{12})$/);
      if (m) return await save(req, env.SAVES.get(env.SAVES.idFromName(m[1])));
    } catch (e) { console.error('api', e?.message); return json({ error: 'server' }, 503); }
    return json({ error: 'not found' }, 404);
  }
};
export class SaveBox extends DurableObject {
  async put(v) { await this.ctx.storage.put('v', v); }
  async get() { return (await this.ctx.storage.get('v')) || null; }
}

const TICK = 200, SILENT = 15e3, HELLO = 10e3, EMPTY = 3 * 60e3, FRESH = 60e3, IDLE = 30 * 60e3, KEEP = 10 * 60e3, SAVE_PLAY = 5e3, SAVE_IDLE = 60e3, MAXSOCK = 16;
export class RoomBox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.due = []; this.dueAt = 0; this.socks = new Map(); this.all = new Set(); this.open = false; this.closedAt = 0;
    // Объект выгрузили из памяти (выкладка новой версии, перенос): поднимаем комнату с диска
    ctx.blockConcurrencyWhile(async () => {
      try {
        const s = await ctx.storage.get('room'); if (!s) return;
        if (Date.now() - s.at > (s.used ? EMPTY : FRESH)) { this.closedAt = s.at; await ctx.storage.deleteAll(); return; }
        // Пустой комната стала не позже последней записи; на это время при входе первого игрока сдвинется конец лунки
        this.boot(); this.room.load(s.d); this.used = s.used; this.due = s.due || []; this.room.emptyAt = s.at;
      } catch (e) { console.error('load', e?.message); this.shut(); }
    });
  }
  boot() {
    this.open = true; this.used = false; this.dirty = false; this.savedAt = this.act = Date.now();
    this.room = new Room({ send: (id, m) => this.push(this.socks.get(id), m), onPhase: () => { if (this.room.phase === 'final') this.finale(); this.save(); } });
    clearInterval(this.iv); this.iv = setInterval(() => { try { this.beat(); } catch (e) { console.error('beat', e?.message); } }, TICK);
  }
  shut() { clearInterval(this.iv); this.iv = 0; this.open = false; this.room = null; this.closedAt = Date.now(); for (const w of [...this.all]) this.kick(w, 4004, 'none'); this.socks.clear(); this.ctx.storage.deleteAll().catch(() => { }); }
  push(w, m) { if (w) try { w.send(JSON.stringify(m)); } catch { } }
  // allowUnconfirmed: иначе исходящие сообщения ждут записи на диск и мячи дёргаются
  save() { this.dirty = false; this.savedAt = Date.now(); this.ctx.storage.put('room', { at: this.savedAt, used: this.used, due: this.due, d: this.room.dump() }, { allowUnconfirmed: true }).catch(() => { }); }
  // Итог матча уходит в рейтинг. Пока не дошёл, лежит вместе с комнатой и отправляется снова; дважды один матч не засчитают
  finale() { const l = this.room.players.filter(p => !p.bot && !(p.from > this.room.i)), n = Date.now(), pl = this.room.places(l), cut = this.room.cut; if (l.length < 2 || cut && cut.holes < Math.min(2, this.room.list.length)) return; this.due.push({ m: this.room.match, l: l.map((p, i) => ({ id: p.id, place: pl[i], aces: p.best, fin: p.on || (p.off > 0 && n - p.off < 60e3) })) }); this.report(); }
  async report() { if (this.sending || !this.due.length) return; this.sending = true; this.dueAt = Date.now() + 5e3; try { const d = this.due[0]; await accBox(this.env).result(d.m, d.l); this.due.shift(); this.dirty = true; } catch (e) { console.error('rating', e?.message); } this.sending = false; }
  beat() {
    const R = this.room, n = Date.now(); if (!R) return; R.tick(); if (this.due.length && n > this.dueAt) this.report();
    for (const w of [...this.all]) if (n - w.seen > (w.pid ? SILENT : HELLO)) { this.drop(w); this.kick(w, 4000, 'timeout'); }
    if (R.emptyAt && n - R.emptyAt > (this.used ? EMPTY : FRESH)) return this.shut();
    if (n - this.act > IDLE) { for (const w of [...this.all]) this.kick(w, 4005, 'idle'); return this.shut(); }
    if (!R.emptyAt && n - this.savedAt > (this.dirty && R.phase === 'play' ? SAVE_PLAY : SAVE_IDLE)) this.save();
  }
  async reserve() { if (this.open || Date.now() - this.closedAt < KEEP) return false; this.boot(); this.save(); return true; }
  kick(w, code, why, err) { this.all.delete(w); if (err) this.push(w, { t: 'err', e: err }); try { w.close(code, why); } catch { } }
  // Игрока выбрасывает только его текущий сокет: закрытие старого после возвращения ничего не меняет
  drop(w, forever) { w.dead = true; this.all.delete(w); const id = w.pid; if (!id || this.socks.get(id) !== w) return; this.socks.delete(id); if (!this.room) return; this.room.leave(id, forever); if (this.room.emptyAt) this.save(); }
  async fetch(req) {
    if (req.headers.get('upgrade') !== 'websocket') return json({ open: this.open, players: this.room ? this.room.players.filter(p => p.on).length : 0 });
    if (this.all.size >= MAXSOCK) return json({ error: 'busy' }, 503);
    const [a, b] = Object.values(new WebSocketPair()); b.accept(); const res = new Response(null, { status: 101, webSocket: a });
    if (!this.open) { this.kick(b, 4004, 'none', 'none'); return res; }
    Object.assign(b, { seen: Date.now(), pid: null, dead: false, win: 0, cnt: 0, wait: null }); this.all.add(b);
    b.addEventListener('message', e => { try { this.recv(b, e.data); } catch (x) { console.error('msg', x?.message); } });
    const end = () => { try { this.drop(b); } catch { } }; b.addEventListener('close', end); b.addEventListener('error', end);
    return res;
  }
  recv(b, d) {
    if (b.dead) return; const n = Date.now(); b.seen = n; if (n - b.win > 1000) { b.win = n; b.cnt = 0; }
    if (++b.cnt > 400 || d.length > CHUNK || d.byteLength > CHUNK) { this.drop(b); this.kick(b, 4008, 'spam'); return; }
    if (b.cnt > 80 || typeof d !== 'string' || d.length > 6000) return;
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (b.wait) { if (b.wait.length < 40) b.wait.push(m); return; } // пока считается отпечаток, сообщения ждут в очереди
    if (!b.pid) { if (m.t === 'hi') this.hello(b, m).catch(() => this.kick(b, 4000, 'hello')); return; }
    this.handle(b, m);
  }
  handle(b, m) {
    if (b.dead || !this.room || this.socks.get(b.pid) !== b) return;
    if (m.t === 'gone') { this.drop(b); this.kick(b, 1000, 'gone'); return; } // страницу закрыли или обновляют: может вернуться
    if (m.t === 'bye') { this.drop(b, true); this.kick(b, 1000, 'bye'); return; }
    if (m.t !== 'ping') { this.act = Date.now(); this.dirty = true; }
    if (m.t === 'look') delete m.name; // имя только из аккаунта
    this.room.msg(b.pid, m);
  }
  async hello(b, m) {
    if (m.ver !== VER) return this.kick(b, 4010, 'ver', 'ver');
    b.wait = [];
    // Ник и постоянный публичный номер берём из аккаунта, словам клиента не верим. Не ответил сервер аккаунтов: сокет закроется, телефон попробует снова
    const u = await accBox(this.env).who(m.key); if (!u) { b.dead = true; return this.kick(b, 4011, 'auth', 'auth'); } const pub = u.id;
    if (b.dead) return; // закрылся, пока считали: иначе в комнате остался бы призрак
    if (!this.room) return this.kick(b, 4004, 'none', 'none');
    b.tab = typeof m.tab === 'string' ? m.tab.slice(0, 16) : ''; b.seq = +m.seq || 0;
    const old = this.socks.get(pub);
    // Та же вкладка уже переподключилась, а это её более раннее соединение дошло с опозданием
    if (old && b.tab && old.tab === b.tab && old.seq > b.seq) { b.dead = true; return this.kick(b, 4002, 'late'); }
    this.socks.set(pub, b); b.pid = pub; const er = this.room.join(pub, { look: m.look, name: u.nick, qs: m.qs });
    if (er) { if (old) this.socks.set(pub, old); else this.socks.delete(pub); b.pid = null; b.dead = true; return this.kick(b, 4003, er, er); }
    this.used = this.dirty = true; this.act = Date.now(); if (old && old !== b) { old.dead = true; this.kick(old, 4001, 'dup'); }
    const q = b.wait; b.wait = null; for (const x of q) this.handle(b, x);
  }
}
