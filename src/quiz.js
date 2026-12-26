// Экран режима «Мусабака»: вопрос, помощники, просьбы друзей. Правила в shared/ask.js, здесь только показ и нажатия.
import { CATS } from '../shared/quiz.js';
import { ASK_MS } from '../shared/ask.js';
import { IMMUNE_MS } from '../shared/room.js';
import { sfx, buzz } from './audio.js';
import { qsaw } from './net.js';
import { ico } from './ico.js';
import { Tricks, tico } from './tricks.js';
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cat = k => CATS.find(c => c.id === k)?.n || 'Вопрос';
// помощники: подпись на кнопке, полное имя, что говорим после нажатия
export const AID = { friend: ['Друг', 'Спроси друга', 'Друзья видят вопрос. Плюс 10 секунд'], half: ['Лишнее', 'Убрать лишнее', 'Лишнее убрано'], swap: ['Другой', 'Другой вопрос', 'Другой вопрос'], time: ['+10 с', 'Плюс 10 секунд', 'Плюс 10 секунд'] };
const TAP = 350, RING = 113.1, MIX0 = 1200, MIX = 1300, MIXN = 3; // первые мгновения нажатия не считаем: палец мог целиться в мяч
// Кнопки вариантов. mark: класс для каждого
const opts = (m, cls = () => '', extra = () => '', dis = () => false) => m.a.map((t, i) => m.hid?.includes(i) ? '<span class="qgone"></span>' : `<button data-a="${i}" class="${m.f === 'hh' ? i ? 'no' : 'yes' : ''}${/[^\s-]{12}/.test(t) ? ' tw' : ''} ${cls(i)}"${dis(i) ? ' disabled' : ''}>${m.f === 'hh' ? ico(i ? 'no' : 'yes', 1) : ''}<span>${esc(t)}</span>${extra(i)}</button>`).join('');

export class QuizUI {
  constructor(ui) {
    this.ui = ui; this.asks = new Map(); this.cover = [0, 0]; this.held = []; this.trk = new Tricks(this); this.reset();
    $('#qA').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.answer(+b.dataset.a); });
    // «Карусель»: кнопки ездят, поэтому считаем ту, что была под пальцем в миг касания
    $('#qA').addEventListener('pointerdown', e => { const b = e.target.closest('button'); this.dn = b && this.m?.mix ? { a: +b.dataset.a, id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
    addEventListener('pointerup', e => { const d = this.dn; this.dn = null; if (d && d.id === e.pointerId && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 40) this.answer(d.a); }, true); addEventListener('pointercancel', () => { this.dn = null; });
    $('#aids').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) this.aid(b.dataset.k); });
    $('#qhelp').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const m = this.asks.get(this.cur); if (!m) return; if (b.dataset.x) { m.hide = true; sfx('tap'); } else if (b.dataset.o) { m.wide = !m.wide; sfx('tap'); } else if (b.dataset.a) this.tip(m, +b.dataset.a); this.help(); });
    addEventListener('resize', () => this.fit());
  }
  reset() { this.m = null; this.s = ''; this.open = false; this.asks.clear(); this.cur = ''; clearTimeout(this.okT); for (const q of ['#qz', '#qok', '#qhelp']) $(q).classList.remove('on'); $('#hud').classList.remove('qopen'); this.cover = [0, 0]; this.sent = -1; this.sec = -1; this.trk.reset(); this.trk.fog(false); }
  get may() { return this.s === 'ok'; }
  // Новое общее состояние комнаты
  state(S, conn) {
    const on = S.set.g === 'quiz', key = S.match + ':' + S.i; this.conn = conn; this.S = S; this.on = on; document.body.classList.toggle('quiz', on); this.key = S.phase === 'play' && on ? key : '';
    if (!this.key || this.was !== key) { this.was = key; this.reset(); } if (!on) return; const me = S.players.find(p => p.id === conn.me); this.done = !!me?.done; if (this.done) { this.s = ''; this.paint(); } this.help(); this.trk.state();
  }
  msg(m) {
    if (m.t === 'bought' || m.t === 'bills') return this.trk.msg(m);
    if (!this.key || m.h && m.h !== this.key) return; const S = this.S, me = this.conn.me;
    if (m.t === 'qs') { const p = S.players.find(p => p.id === m.id); if (p) { p.qs = m.s; p.qk = m.k; p.qa = m.ask; } }
    else if (m.t === 'block') this.trk.block(m, S, me);
    else if (m.t === 'tip') { if (this.m?.n !== m.n || this.s !== 'ask') return; if (!this.m.tips.some(t => t[0] === m.id)) this.m.tips.push([m.id, m.a]); sfx('emo'); buzz(20); this.soft(); }
    else if (m.t === 'help') { const p = S.players.find(p => p.id === m.id); if (m.done) { const h = this.asks.get(m.id); this.asks.delete(m.id); if (h && m.my >= 0) { this.ui.toast(m.ok ? 'Подсказка верная!' + (m.plus ? ' Тебе +3 секунды' : ' Спасибо за помощь') : 'Не то. Верно: ' + h.a[m.r], 2200, m.ok ? 'help-friend' : ''); if (m.ok) sfx('luck'); } } else { const o = this.asks.get(m.id), nu = o?.n !== m.n; this.asks.set(m.id, { ...m, name: p?.name || 'Друг', hide: !nu && o.hide, wide: !nu && o.wide, at: nu ? performance.now() : o.at }); if (nu) { sfx('emo'); buzz(30); } } this.help(); }
    else if (m.t === 'quiz') {
      const was = this.s, n0 = this.m?.n; this.m = { tips: [], hid: [], ...m }; this.s = m.s; this.held = m.held; const p = S.players.find(p => p.id === me); if (p) { p.held = [...m.held]; p.qk = m.qk; p.hl = m.hl; p.qs = m.s; }
      if (m.s === 'ask' && n0 !== m.n) { this.sent = -1; this.sec = -1; this.seen = 0; this.mixed = 0; this.perm = null; } if (m.id) qsaw(m.id);
      if (m.s === 'ok' && was !== 'ok') { sfx('luck'); buzz(20); this.praise(m); } else if (m.s === 'bad' && was !== 'bad') { sfx('no'); buzz([30, 40, 30]); }
      if (m.aid) { this.ui.toast(m.aid === 'half' && m.n !== n0 ? 'Взамен вопрос без лишнего' : AID[m.aid][2], 1600, 'help-' + m.aid); sfx('box'); } this.paint(); this.help();
    }
  }
  trick(m, S, me) { this.trk.hit(m, S, me); }
  // Удар сделан: право потрачено, ждём следующий вопрос
  shot() { this.s = 'roll'; $('#qok').classList.remove('on'); this.help(); }
  nudge() { const e = $('#qz'); e.classList.remove('nudge'); void e.offsetWidth; e.classList.add('nudge'); this.ui.hint(this.s === 'bad' ? 'Сейчас будет новый вопрос' : 'Сначала ответь'); }
  answer(a) { const m = this.m; if (!m || this.s !== 'ask' || !this.open || this.sent >= 0 || m.hid.includes(a) || performance.now() - this.seen < TAP) return; this.sent = a; sfx('tap'); this.conn.send({ t: 'ans', n: m.n, a }); this.paint(); }
  aid(k) { const m = this.m; if (!m || this.s !== 'ask' || !this.open || this.sent >= 0) return; sfx('tap'); this.conn.send({ t: 'aid', k, n: m.n }); }
  tip(m, a) { if (m.my >= 0 || m.hid.includes(a) || performance.now() - m.at < TAP) return; m.my = a; sfx('tap'); this.conn.send({ t: 'tip', to: m.id, n: m.n, a }); }
  praise(m) { const e = $('#qok'); e.innerHTML = `<b>${ico('check')}${(S0 => S0?.freeze - IMMUNE_MS.freeze > this.conn.now())(this.S?.players.find(p => p.id === this.conn.me)?.im) ? 'Верно! Жди, пока растает лёд' : 'Верно, бей!'}</b><span>${esc(m.w || '')}</span>${m.gift ? `<em>${ico('help-' + m.gift)}Три подряд. Держи: ${AID[m.gift][1].toLowerCase()}</em>` : ''}`; e.className = 'on'; clearTimeout(this.okT); this.okT = setTimeout(() => e.classList.add('mini'), 3800); }
  // Пока палец на варианте, кнопки не перерисовываем: иначе нажатие пропало бы
  soft() { if ($('#qA button:active')) setTimeout(() => this.soft(), 120); else this.paint(); }
  paint() {
    const m = this.m, e = $('#qz'), ask = this.s === 'ask', open = this.open = !!m && !this.done && (ask && this.conn.now() >= m.from || this.s === 'bad'); if (this.s !== 'ok') $('#qok').classList.remove('on'); e.classList.toggle('on', open); $('#hud').classList.toggle('qopen', open);
    if (open) { $('#rule').classList.remove('on');
      if (ask && !this.seen) this.seen = performance.now(); e.className = 'card on f-' + m.f + (ask ? '' : ' bad') + (m.a.some(t => t.length > 20) ? ' long' : ''); this.trk.fog(ask && m.fog > this.conn.now()); $('#qC').innerHTML = m.hv ? tico('heavy') + 'Трудный вопрос' : ico('m-quiz') + cat(m.k); $('#qT').textContent = m.q;
      if (ask) { $('#qA').innerHTML = opts(m, i => this.sent === i ? 'sel' : '', i => { const l = m.tips.filter(t => t[1] === i).map(t => this.S.players.find(p => p.id === t[0])?.name || 'Друг'); return l.length ? `<u>${ico('help-friend')}${esc(l.join(', ').length > 15 && l[1] ? l[0] + ' +' + (l.length - 1) : l.join(', '))}</u>` : ''; }, () => this.sent >= 0); this.order(); $('#qN').textContent = m.ask && !m.tips.length ? 'Друзья видят вопрос, жди подсказку' : m.plus ? `+${m.plus / 1000} с за помощь другу` : ''; }
      else $('#qE').innerHTML = `<b>${ico('cross')}${m.my < 0 ? 'Время вышло' : 'Ошибка'}</b><strong>${ico('check')}<span>${esc(m.a[m.r])}</span></strong><p>${esc(m.w || '')}</p><i></i>`;
    }
    if (!open) this.trk.fog(false); this.aids(); this.fit();
  }
  order() { if (this.perm) [...$('#qA').children].forEach((e, i) => { e.style.order = this.perm[i]; }); }
  // Один оборот карусели: каждый вариант уезжает на чужое место. Номер варианта при этом не меняется
  spin() {
    const l = [...$('#qA').children], n = l.length, p = this.perm || l.map((_, i) => i), was = l.map(e => e.getBoundingClientRect()), k = n > 2 ? 1 + Math.floor(Math.random() * (n - 1)) : 1; if (n < 2) return; this.perm = p.map(x => (x + k) % n); this.order(); sfx('tap');
    l.forEach((e, i) => { const r = e.getBoundingClientRect(); e.animate?.([{ transform: `translate(${was[i].left - r.left}px,${was[i].top - r.top}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 420, easing: 'cubic-bezier(.4,0,.3,1)' }); });
  }
  // место под окно: камера сдвигает поле, кнопки встают рядом
  fit() { const h = $('#hud'), e = $('#qz'), t = $('#trk').offsetHeight; if (!this.open) { if (this.cover[0] || this.cover[1] !== t) this.cover = [0, t]; h.style.setProperty('--qh', '0px'); h.style.setProperty('--qw', '0px'); return; } const land = innerWidth > innerHeight, w = e.offsetWidth, x = e.offsetHeight; this.cover = land ? [w, t] : [0, x + (t && (t + 12) * 1.8)]; h.style.setProperty('--qh', land ? '0px' : x + 'px'); h.style.setProperty('--qw', land ? w + 'px' : '0px'); }
  aids(pop) {
    const c = {}, can = this.open && this.s === 'ask' && this.sent < 0; for (const k of this.done ? [] : this.held) c[k] = (c[k] || 0) + 1; const h = Object.keys(AID).filter(k => c[k]).map(k => `<button class="aid a-${k}${pop === k ? ' pop' : ''}" data-k="${k}" aria-label="${AID[k][1]}"${can && !(k === 'friend' && this.m.ask) && !(k === 'half' && this.m.hid.length) ? '' : ' disabled'}>${ico('help-' + k)}<span>${AID[k][0]}</span>${c[k] > 1 ? `<b>${c[k]}</b>` : ''}</button>`).join('');
    if (this.ah !== h) { this.ah = h; $('#aids').innerHTML = h; }
  }
  give(h, pop) { this.held = h || []; const k = pop && h.at(-1); this.aids(k); if (k) this.ui.toast(AID[k][1], 1500, 'help-' + k); }
  // Просьбы друзей: своя карточка сбоку. Пока у меня свой вопрос или мой удар, она свёрнута в полоску; кто закатил, видит её крупно
  help() {
    const e = $('#qhelp'), l = [...this.asks.values()].filter(m => !m.hide && this.S.players.some(p => p.id === m.id && p.on)), m = l.find(m => m.my < 0) || l[0]; this.cur = m?.id || ''; const wide = m && (m.wide || this.done || (this.s !== 'ok' && !this.open));
    const h = !m ? '' : m.my >= 0 ? `<div class="qhh"><b>${esc(m.name)}</b><span>подсказка ушла</span></div>` : `<button class="qhh" data-o="1"><b>${esc(m.name)}</b><span>просит помощи</span>${l.length > 1 ? `<em>${l.length}</em>` : ''}<i id="qhN"></i></button>${wide ? `<button class="qhx" data-x="1" aria-label="Скрыть">${ico('cross')}</button><p>${esc(m.q)}</p><div class="qa">${opts(m)}</div>` : ''}`;
    if (this.hh !== h) { this.hh = h; e.innerHTML = h; } e.className = `card${m ? ' on' : ''}${wide ? ' wide' : ''}${this.done ? ' big' : ''} f-${m?.f || ''}`;
  }
  frame(now, g) {
    if (!this.key) return; const m = this.m; this.trk.frame(now, g); if (this.trk.fg && !(m?.fog > now)) this.trk.fog(false);
    if (m?.mix && this.open && this.s === 'ask' && this.sent < 0 && this.mixed < MIXN && now > m.mix + MIX0 + MIX * this.mixed && !this.dn) { this.mixed++; if (m.end - now > 1500) this.spin(); }
    if (m && this.s === 'ask' && !this.open && !this.done && now >= m.from) { this.paint(); this.help(); sfx('go'); }
    if (this.open && this.s === 'ask') { const l = Math.max(0, m.end - now), s = Math.ceil(l / 1000), k = Math.round(RING * (1 - Math.min(1, l / Math.max(ASK_MS + (m.plus || 0), 1))) * 2) / 2; if (k !== this.rk) { this.rk = k; $('#qR').style.strokeDashoffset = k; } if (s !== this.sec) { this.sec = s; $('#qS').textContent = s; $('#qz').classList.toggle('hot', s <= 5); if (s <= 3 && s > 0 && this.sent < 0) sfx('tick'); } }
    if (this.open && this.s === 'bad') { const k = Math.max(0, Math.min(1, (m.until - now) / 3500)).toFixed(2), i = $('#qE i'); if (i && k !== this.bk) { this.bk = k; i.style.transform = `scaleX(${k})`; } }
    let ch = false; for (const [id, h] of this.asks) if (now > h.end + 2500) { this.asks.delete(id); ch = true; } if (ch) this.help(); const c = this.asks.get(this.cur), t = c && c.my < 0 ? String(Math.max(0, Math.ceil((c.end - now) / 1000))) : ''; if (t) { const e = $('#qhN'); if (e && e.textContent !== t) e.textContent = t; }
  }
}
