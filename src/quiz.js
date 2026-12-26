// Экран режима «Мусабака»: вопрос, помощники, просьбы друзей, награды. Правила в shared/ask.js, здесь только показ и нажатия.
import { CATS } from '../shared/quiz.js';
import { ASK_MS, HELP_MS, DONE_MS, STREAK, STREAK_C, GOLD_C, FLASH_C } from '../shared/ask.js';
import { IMMUNE_MS } from '../shared/room.js';
import { sfx, buzz } from './audio.js';
import { qsaw } from './net.js';
import { store } from './store.js';
import { ico } from './ico.js';
import { Tricks, tico, TRK } from './tricks.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cat = k => CATS.find(c => c.id === k)?.n || 'Вопрос', el = (id, cls = '', tag = 'div') => { const e = document.createElement(tag); e.id = id; e.className = cls; return e; };
// помощники: подпись на кнопке, полное имя, что говорим после нажатия, что он делает
export const AID = {
  friend: ['Друг', 'Помощь друга', 'Друг видит вопрос. Плюс время тебе', 'Друг подскажет ответ'], half: ['50/50', '50 на 50', 'Два неверных убраны', 'Уберёт два неверных ответа'], swap: ['Другой', 'Другой вопрос', 'Другой вопрос', 'Заменит вопрос на новый'],
  time: ['+10 с', 'Плюс 10 секунд', 'Плюс 10 секунд', 'Добавит время на вопрос'], chance: ['2 шанс', 'Второй шанс', 'Одна ошибка не считается', 'Одна ошибка не считается'], hint: ['Намёк', 'Намёк', 'Читай намёк под вопросом', 'Покажет подсказку к вопросу']
};
// Награды: значок, имя, что даёт
const coins = n => `+${n} монет`, GIFT = {
  coins: c => ['coin', coins(c), 'Уже в кошельке'], shield: () => ['shield', 'Щит', 'Отобьёт одну пакость'], luck: () => ['luck', 'Супер-помощь', 'Следующий удар тянет к лунке'], plus: () => ['plus', '+5 секунд', 'К твоему следующему вопросу'],
  free: () => ['free', 'Удар в подарок', 'Следующий удар без вопроса'], gold: () => ['gold', 'Золотой вопрос', `Следующий: помощник и ${GOLD_C} монет`]
}, gift = (k, c) => AID[k] ? ['help-' + k, AID[k][1], AID[k][3]] : GIFT[k]?.(c) || ['gift', 'Подарок', ''];
const PRIZE = { aid: 'помощник', coins: `${STREAK_C} монет`, free: 'удар в подарок' };
const TAP = 350, TAPH = 600, RING = 113.1, MIX0 = 1200, MIX = 1300, MIXN = 3; // первые мгновения нажатия не считаем: палец мог целиться в мяч
const ring = id => `<div class="qr"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><circle class="go" cx="20" cy="20" r="18"/></svg><b id="${id}"></b></div>`;
// Кнопки вариантов. mark: класс для каждого
const opts = (m, cls = () => '', extra = () => '', dis = () => false) => m.a.map((t, i) => m.hid?.includes(i) ? '<span class="qgone"></span>' : `<button data-a="${i}" class="${m.f === 'hh' ? i ? 'no' : 'yes' : ''}${/[^\s-]{12}/.test(t) ? ' tw' : ''} ${cls(i)}"${dis(i) ? ' disabled' : ''}>${m.f === 'hh' ? ico(i ? 'no' : 'yes', 1) : ''}<span>${esc(t)}</span>${extra(i)}</button>`).join('');

export class QuizUI {
  constructor(ui) {
    this.ui = ui; this.asks = new Map(); this.cover = [0, 0]; this.held = []; this.log = []; const h = $('#hud'); if (h && !$('#loot')) { $('#qT').after(el('qH', '', 'p')); $('.qh').after($('#qN')); $('.qh .qr').before(el('qSr', '', 'b')); h.append(el('loot')); $('#qhelp').addEventListener('pointerdown', e => e.stopPropagation()); }
    this.trk = new Tricks(this); this.reset();
    $('#qA').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.answer(+b.dataset.a); });
    // «Карусель»: кнопки ездят, поэтому считаем ту, что была под пальцем в миг касания
    $('#qA').addEventListener('pointerdown', e => { const b = e.target.closest('button'); this.dn = b && this.m?.mix ? { a: +b.dataset.a, id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
    addEventListener('pointerup', e => { const d = this.dn; this.dn = null; if (d && d.id === e.pointerId && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 40) this.answer(d.a); }, true); addEventListener('pointercancel', () => { this.dn = null; });
    $('#aids').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) this.aid(b.dataset.k); });
    $('#qhelp').addEventListener('click', e => { const b = e.target.closest('button'), m = this.asks.get(this.cur); if (!b || !m || performance.now() - m.at < TAPH) return; if (b.dataset.x) this.pass(m); else if (b.dataset.a) this.tip(m, +b.dataset.a); this.help(); });
    addEventListener('resize', () => this.fit());
  }
  reset() { this.m = null; this.s = ''; this.open = this.full = false; this.asks.clear(); this.cur = ''; clearTimeout(this.okT); clearTimeout(this.ltT); for (const q of ['#qz', '#qok', '#qhelp', '#loot']) $(q)?.classList.remove('on'); $('#hud').classList.remove('qopen', 'qhelping'); this.cover = [0, 0]; this.sent = -1; this.sec = -1; this.trk.reset(); this.trk.fog(false); }
  get may() { return this.s === 'ok'; }
  // Новое общее состояние комнаты
  state(S, conn) {
    const on = S.set.g === 'quiz', key = S.match + ':' + S.i; this.conn = conn; this.S = S; this.on = on; document.body.classList.toggle('quiz', on); this.key = S.phase === 'play' && on ? key : ''; if (this.lm !== S.match) { this.lm = S.match; this.log = []; } this.review(on && S.phase === 'final');
    if (!this.key || this.was !== key) { this.was = key; this.reset(); } if (!on) return; const me = S.players.find(p => p.id === conn.me); this.cash(me?.cn); if (!this.key) return; this.done = !!me?.done; if (this.done) { this.s = ''; this.paint(); } this.help(); this.trk.state();
  }
  // Монеты за матч: сервер присылает, сколько всего, кошелёк добирает разницу
  cash(n) { const c = n ? store.found(this.S.match, n) : 0; if (c) { sfx('coin'); this.ui.coins(store.p.coins); } }
  msg(m) {
    if (m.sn) qsaw(m.sn); if (m.t === 'bought' || m.t === 'bills') return this.trk.msg(m);
    if (!this.key || m.h && m.h !== this.key) return; const S = this.S, me = this.conn.me, who = id => S.players.find(p => p.id === id);
    if (m.t === 'qs') { const p = who(m.id); if (p && m.id !== me) { p.qs = m.s; p.qk = m.k; p.qa = m.ask; if (m.fl) this.ui.toast(`Молния у игрока ${p.name}`, 2000, 'flash'); } }
    else if (m.t === 'block') this.trk.block(m, S, me);
    else if (m.t === 'tip') { const q = this.m; if (q?.n !== m.n || this.s !== 'ask') return; if (m.a < 0) { this.ui.toast(`${who(m.id)?.name || 'Друг'}: не знаю`, 1800, 'help-friend'); q.pass = (q.pass || 0) + 1; } else if (!q.tips.some(t => t[0] === m.id)) q.tips.push([m.id, m.a]); sfx('emo'); buzz(20); this.soft(); }
    else if (m.t === 'help') this.asked(m, who(m.id)?.name || 'Друг');
    else if (m.t === 'quiz') {
      const was = this.s, n0 = this.m?.n; this.m = { tips: [], hid: [], pass: n0 === m.n ? this.m?.pass : 0, ...m }; this.s = m.s; this.held = m.held; const p = who(me); if (p) { p.held = [...m.held]; p.qk = m.qk; p.hl = m.hl; p.qs = m.s; p.sh = m.sh; p.cn = m.cn; }
      if (m.s === 'ask' && n0 !== m.n) { this.sent = -1; this.sec = -1; this.seen = 0; this.mixed = 0; this.perm = null; } if (m.id) qsaw(m.id); this.cash(m.cn);
      if (m.s === 'ok' && was !== 'ok') { sfx('luck'); buzz(20); this.praise(m); } else if (m.s === 'bad' && was !== 'bad') { sfx('no'); buzz([30, 40, 30]); if (!this.log.some(x => x.q === m.q)) this.log.push({ q: m.q, r: m.a[m.r], w: m.w }); }
      if (m.aid === 'again') { this.sent = -1; this.seen = 0; sfx('luck'); buzz([20, 30, 20]); this.ui.toast('Второй шанс! Пробуй ещё', 2000, 'help-chance'); } else if (m.aid) { if (m.aid !== 'hint' && m.aid !== 'chance') this.ui.toast(m.aid === 'half' && m.n !== n0 ? 'Новый вопрос, два ответа уже убраны' : AID[m.aid][2], 1800, 'help-' + m.aid); sfx('box'); } this.help(); this.paint(); this.trk.draw();
    }
  }
  trick(m, S, me) { this.trk.hit(m, S, me); }
  // Удар сделан: право потрачено, ждём следующий вопрос
  shot() { this.s = 'roll'; $('#qok').classList.remove('on'); this.help(); }
  nudge() { const e = $('#qz'); e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); this.ui.hint(this.s === 'bad' ? 'Сейчас будет новый вопрос' : 'Сначала ответь'); }
  answer(a) { const m = this.m; if (!m || this.s !== 'ask' || !this.open || this.sent >= 0 || m.hid.includes(a) || performance.now() - this.seen < TAP) return; this.sent = a; sfx('tap'); this.conn.send({ t: 'ans', n: m.n, a }); this.paint(); }
  aid(k) { const m = this.m; if (!m || this.s !== 'ask' || !this.open || this.sent >= 0) return; sfx('tap'); this.conn.send({ t: 'aid', k, n: m.n }); }
  // ---------- награды
  // Кубик «?»: крупная плашка, что именно выпало. Остальным видно только то, что их касается
  loot(m) {
    const p = this.S.players.find(p => p.id === m.id); if (p) { p.held = m.held; p.sh = m.sh; p.cn = m.cn; } this.trk.draw(); if (m.id !== this.conn.me) return; this.held = m.held; this.cash(m.cn); if (m.kind !== 'coins') sfx('box'); buzz(15);
    if (m.kind === 'shield') this.trk.bubble(m.id); const to = this.S.players.find(p => p.id === m.to)?.name || 'соперник', [k, t, s] = m.kind === 'hex' ? [m.hk, TRK[m.hk][1], `Бесплатно, получает ${to}`] : gift(m.kind, m.c); this.card(k, t, s, 'Из кубика'); this.aids(AID[m.kind] && m.kind);
  }
  card(k, t, s, top) { const e = $('#loot'); if (!e) return; e.innerHTML = `<i>${ico(k)}</i><div><small>${top}</small><b>${esc(t)}</b><span>${esc(s)}</span></div>`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.ltT); this.ltT = setTimeout(() => e.classList.remove('on'), 3200); }
  praise(m) {
    const e = $('#qok'), ice = this.S?.players.find(p => p.id === this.conn.me)?.im?.freeze - IMMUNE_MS.freeze > this.conn.now(), by = {}; const gf = []; for (const [w, k, c] of m.gf || []) { const o = c && gf.find(x => x[0] === w && x[1] === k); if (o) o[2] += c; else gf.push([w, k, c]); } for (const [w, k, c] of gf) (by[w] ||= []).push([ico(gift(k, c)[0]), gift(k, c)[1]]);
    const line = (w, t) => by[w] ? `<em>${by[w].map(x => x[0]).join('')}<span>${t}: ${by[w].map((x, i) => i ? x[1].toLowerCase() : x[1]).join(' и ')}</span></em>` : '', st = (m.sr - 1) % 7 + 1, nx = [3, 5, 7].find(x => x > st), more = !m.free && !by.sr && nx === st + 1 && m.sr > 1 ? `<em class="nx">${ico('streak')}<span>Подряд ${m.sr}. Ещё один верный, и ${PRIZE[STREAK[nx]]}</span></em>` : '';
    e.innerHTML = `<b>${ico(m.free ? 'free' : 'check')}${m.free ? ice ? 'Удар в подарок, жди, пока растает лёд' : 'Удар в подарок, бей!' : ice ? 'Верно! Жди, пока растает лёд' : 'Верно, бей!'}</b><span class="w">${esc(m.w || '')}</span>${line('fl', 'Молния твоя')}${line('au', 'Золотой вопрос')}${line('sr', `Подряд ${m.sr}`)}${more}`; e.className = 'on'; clearTimeout(this.okT); this.okT = setTimeout(() => e.classList.add('mini'), m.gf ? 5200 : 3800);
  }
  // Пока палец на варианте, кнопки не перерисовываем: иначе нажатие пропало бы
  soft() { if ($('#qA button:active')) setTimeout(() => this.soft(), 120); else this.paint(); }
  // Строка под шапкой: самое важное сейчас
  line(m) { return m.ask && !m.tips.length ? m.pass ? 'Друг не знает. Решай сам' : 'Друг читает вопрос, жди подсказку' : m.ch ? 'Второй шанс: одна ошибка не в счёт' : m.fl ? `Один на всех. Первому ${FLASH_C} монет` : m.au ? `Верный ответ: помощник и ${GOLD_C} монет` : m.plus ? `+${m.plus / 1000} с на этот вопрос` : ''; }
  paint() {
    const m = this.m, e = $('#qz'), ask = this.s === 'ask', hd = $('#hud'), open = this.open = !!m && !this.done && !this.full && (ask && this.conn.now() >= m.from || this.s === 'bad'); if (this.s !== 'ok') $('#qok').classList.remove('on'); e.classList.toggle('on', open); hd.classList.toggle('qopen', open || this.full); hd.classList.toggle('qhelping', this.full);
    if (open) { $('#rule').classList.remove('on');
      if (ask && !this.seen) this.seen = performance.now(); e.className = 'card on f-' + m.f + (ask ? '' : ' bad') + (m.fl ? ' fl' : m.au ? ' au' : '') + (m.a.some(t => t.length > 20) ? ' long' : ''); this.trk.fog(ask && m.fog > this.conn.now()); $('#qC').innerHTML = m.fl ? ico('flash') + 'Молния' : m.au ? ico('gold') + 'Золотой вопрос' : m.hv ? tico('heavy') + 'Трудный вопрос' : ico('m-quiz') + cat(m.k); $('#qT').textContent = m.q; $('#qSr').innerHTML = m.sr > 1 ? ico('streak') + m.sr : ''; $('#qH').innerHTML = ask && m.ht ? ico('help-hint') + `<span>${esc(m.ht).replaceAll('***', '<s></s>')}</span>` : '';
      if (ask) { $('#qA').innerHTML = opts(m, i => this.sent === i ? 'sel' : '', i => { const l = m.tips.filter(t => t[1] === i).map(t => this.S.players.find(p => p.id === t[0])?.name || 'Друг'); return l.length ? `<u>${ico('help-friend')}${esc(l.join(', ').length > 15 && l[1] ? l[0] + ' +' + (l.length - 1) : l.join(', '))}</u>` : ''; }, () => this.sent >= 0); this.order(); $('#qN').textContent = this.line(m); }
      else { $('#qN').textContent = ''; $('#qE').innerHTML = `<b>${ico('cross')}${m.my < 0 ? 'Время вышло' : 'Ошибка'}</b><strong>${ico('check')}<span>${esc(m.a[m.r])}</span></strong><p>${esc(m.w || '')}</p><i></i>`; }
    }
    if (!open) this.trk.fog(false); this.aids(); this.fit();
  }
  order() { if (this.perm) [...$('#qA').children].forEach((e, i) => { e.style.order = this.perm[i]; }); }
  // Один оборот карусели: каждый вариант уезжает на чужое место. Номер варианта при этом не меняется
  spin() {
    const l = [...$('#qA').children], n = l.length, p = this.perm || l.map((_, i) => i), was = l.map(e => e.getBoundingClientRect()), k = n > 2 ? 1 + Math.floor(Math.random() * (n - 1)) : 1; if (n < 2) return; this.perm = p.map(x => (x + k) % n); this.order(); sfx('tap');
    l.forEach((e, i) => { const r = e.getBoundingClientRect(); e.animate?.([{ transform: `translate(${was[i].left - r.left}px,${was[i].top - r.top}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 420, easing: 'cubic-bezier(.4,0,.3,1)' }); });
  }
  // место под окно (вопрос или просьба друга): камера сдвигает поле, кнопки встают рядом
  fit() { const h = $('#hud'), e = $(this.full ? '#qhelp' : '#qz'), t = $('#trk').offsetHeight; if (!this.open && !this.full) { if (this.cover[0] || this.cover[1] !== t) this.cover = [0, t]; h.style.setProperty('--qh', '0px'); h.style.setProperty('--qw', '0px'); return; } const land = innerWidth > innerHeight, w = e.offsetWidth, x = e.offsetHeight; this.cover = land ? [w, t] : [0, x + (t && (t + 12) * 1.8)]; h.style.setProperty('--qh', land ? '0px' : x + 'px'); h.style.setProperty('--qw', land ? w + 'px' : '0px'); }
  aids(pop) {
    const m = this.m, can = this.open && this.s === 'ask' && this.sent < 0, no = k => k === 'friend' ? m.ask || m.fl : k === 'half' ? m.hid.length : k === 'chance' ? m.ch : k === 'hint' ? m.ht : 0, l = Object.keys(AID).filter(k => !this.done && this.held.includes(k)), h = l.map(k => `<button class="aid a-${k}${pop === k ? ' pop' : ''}" data-k="${k}" aria-label="${AID[k][1]}. ${AID[k][3]}"${can && !no(k) ? '' : ' disabled'}>${ico('help-' + k)}<span>${AID[k][0]}</span></button>`).join('');
    if (this.ah !== h) { this.ah = h; $('#aids').innerHTML = h; $('#aids').classList.toggle('two', l.length > 3); }
  }
  give(h) { this.held = h || []; this.aids(); }
  // ---------- просьбы друзей
  // Просьба стоит на экране 15 секунд с отсчётом, на месте моего вопроса: мои часы в это время стоят. Потом видно, чем кончилось
  asked(m, name) {
    const o = this.asks.get(m.id), now = this.conn.now(); if (m.gone) { if (o?.n === m.n) this.asks.delete(m.id); }
    else if (m.done) { if (m.qid) qsaw(m.qid); if (o?.n === m.n) { Object.assign(o, { done: 1, r: m.r, w: m.w, won: m.won, ok: m.ok, plus: m.plus, my: m.my >= 0 ? m.my : o.my, till: m.till, off: Math.max(m.till, now + DONE_MS + 1000), at: o.my < 0 && m.till > now ? performance.now() : o.at }); sfx(m.ok ? 'luck' : 'emo'); } }
    else { const nu = o?.n !== m.n; this.asks.set(m.id, { ...m, name, at: nu ? performance.now() : o.at, len: nu ? Math.max(1, m.till - now) : o.len }); if (nu && m.my === -1) { sfx('emo'); buzz([30, 40, 30]); } } this.help();
  }
  tip(m, a) { if (m.done || m.my !== -1 || m.hid.includes(a)) return; m.my = a; sfx('tap'); this.conn.send({ t: 'tip', to: m.id, n: m.n, a }); }
  // «Не знаю», а в итоге «Понятно»: мой вопрос сразу возвращается
  pass(m) { sfx('tap'); this.conn.send({ t: 'tip', to: m.id, n: m.n, a: -1 }); if (m.done) this.asks.delete(m.id); else m.my = -2; }
  help() {
    if (!this.S || !this.conn) return; const e = $('#qhelp'), now = this.conn.now(), l = [...this.asks.values()].filter(m => this.key && this.S.players.some(p => p.id === m.id && p.on)), wait = l.filter(m => !m.done && m.my === -1 && m.till > now).sort((a, b) => a.till - b.till), end = l.filter(m => m.done && m.off > now).sort((a, b) => b.off - a.off), sent = l.filter(m => !m.done && m.my >= 0);
    const m = end.find(m => m.till > now) || wait[0] || end[0] || sent[0], ask = m === wait[0] && !!m, full = !!m && (ask || m.till > now && m.done || this.done), was = this.cur; this.cur = m?.id || ''; if (ask && m !== this.shown) { this.shown = m; m.at = performance.now(); } let h = '';
    if (m) {
      const p = this.S.players.find(p => p.id === m.id), nm = esc(m.name), foot = this.s === 'ok' ? 'Бить можно' : this.s === 'ask' ? 'Твои часы стоят' : '', good = m.done && `<strong>${ico('check')}<span>${esc(m.a[m.r])}</span></strong>`, say = m.done && (m.my >= 0 ? m.ok ? `Подсказка верная!${m.plus ? ' Тебе +3 секунды' : ' Спасибо за помощь'}` : 'Подсказка не та, бывает' : m.won === 1 ? 'Верно и без подсказки' : m.won ? 'Вопрос заменён на другой' : 'Ошибка, верно вот так');
      h = full && ask ? `<div class="hh">${this.ui.av(p)}<div><b>${nm}</b><span>просит помощи${wait[1] ? `, ждут ещё ${wait.length - 1}` : ''}</span></div>${ring('qhN')}</div><p>${esc(m.q)}</p><div class="qa">${opts(m)}</div><div class="hf"><span>${foot}</span><button data-x="1">Не знаю</button></div>`
        : full && m.done ? `<div class="hh">${this.ui.av(p)}<div><b>${nm}</b><span>${say}</span></div>${m.till > now ? ring('qhN') : ''}</div><p>${esc(m.q)}</p>${good}<p class="w">${esc(m.w || '')}</p><div class="hf"><span></span><button data-x="1">Понятно</button></div>`
          : full ? `<div class="hh">${this.ui.av(p)}<div><b>${nm}</b><span>думает над твоей подсказкой</span></div></div><p>${esc(m.q)}</p><div class="qa">${opts(m, i => i === m.my ? 'sel' : '', () => '', () => true)}</div>`
            : m.done ? `<div class="hs"><b>${ico(m.my < 0 || m.ok ? 'help-friend' : 'cross')}${m.my >= 0 ? say : `${nm}: ${say.toLowerCase()}`}</b>${good}</div>` : `<div class="hs"><b>${ico('help-friend')}${nm}</b><span>Твой ответ: ${esc(m.a[m.my])}</span></div>`;
    }
    if (this.hh !== h) { this.hh = h; e.innerHTML = h; this.hs = this.hk = -1; } const c = `card${m ? ' on' : ''}${full ? ' full' : ''}${m?.done ? ' end' : ''} f-${m?.f || ''}`; if (e.className !== c) e.className = c;
    if (this.full !== full || full && was !== this.cur) { this.full = full; if (full) this.trk.close(); else this.seen = 0; this.paint(); } else if (full) this.fit();
  }
  // Разбор ошибок после матча: вопросы не повторяются, поэтому верный ответ стоит увидеть ещё раз
  review(on) {
    let b = $('#bRev'); const n = on ? this.log.length : 0; if (!n) { b?.remove(); $('#qrev')?.remove(); return; } if (b || !$('#fRew')?.after) return; b = el('bRev', 'btn cream', 'button'); b.innerHTML = `${ico('help-hint')}Разбор ошибок (${n})`; $('#fRew').after(b);
    const o = el('qrev', 'ovl'); o.innerHTML = `<div class="card pan"><h2>Разбор ошибок</h2><div class="rv">${this.log.map(x => `<div><p>${esc(x.q)}</p><strong>${ico('check')}<span>${esc(x.r)}</span></strong><small>${esc(x.w || '')}</small></div>`).join('')}</div><button class="btn red">Понятно</button></div>`; $('#fin').after(o); b.onclick = () => { sfx('tap'); o.classList.add('on'); }; o.querySelector('.btn').onclick = () => { sfx('tap'); o.classList.remove('on'); };
  }
  frame(now, g) {
    if (!this.key) return; const m = this.m; this.trk.frame(now, g); if (this.trk.fg && !(m?.fog > now)) this.trk.fog(false); const hd = Math.max(now, m?.hd || 0);
    if (m?.mix && this.open && this.s === 'ask' && this.sent < 0 && this.mixed < MIXN && now > m.mix + MIX0 + MIX * this.mixed && !this.dn) { this.mixed++; if (m.end - now > 1500) this.spin(); }
    if (m && this.s === 'ask' && !this.open && !this.done && !this.full && now >= m.from) { this.paint(); this.help(); sfx(m.fl || m.au ? 'luck' : 'go'); }
    if (this.open && this.s === 'ask') { const l = Math.max(0, m.end - hd), s = Math.ceil(l / 1000), k = Math.round(RING * (1 - Math.min(1, l / Math.max(ASK_MS + (m.plus || 0), 1))) * 2) / 2; if (k !== this.rk) { this.rk = k; $('#qR').style.strokeDashoffset = k; } if (s !== this.sec) { this.sec = s; $('#qS').textContent = s; $('#qz').classList.toggle('hot', s <= 5); if (s <= 3 && s > 0 && this.sent < 0) sfx('tick'); } }
    if (this.open && this.s === 'bad') { const k = Math.max(0, Math.min(1, (m.until - now) / 3500)).toFixed(2), i = $('#qE i'); if (i && k !== this.bk) { this.bk = k; i.style.transform = `scaleX(${k})`; } }
    if (!this.asks.size) return; for (const [id, h] of this.asks) if (h.done ? now > h.off : now > Math.max(h.end, h.till) + 40000) this.asks.delete(id); if (now - (this.hAt || 0) > 250 || now < this.hAt) { this.hAt = now; this.help(); }
    const c = this.asks.get(this.cur); if (c && this.full && c.till > now) { const l = c.till - now, s = Math.ceil(l / 1000), k = Math.round(RING * (1 - Math.min(1, l / (c.done ? DONE_MS : Math.max(HELP_MS, c.len)))) * 2) / 2, n = $('#qhN'); if (n && s !== this.hs) { this.hs = s; n.textContent = s; $('#qhelp').classList.toggle('hot', s <= 5); if (s <= 3 && !c.done) sfx('tick'); } if (n && k !== this.hk) { this.hk = k; n.parentNode.querySelector('.go').style.strokeDashoffset = k; } }
  }
}
