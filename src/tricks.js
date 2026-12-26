// Пакости «Мусабаки»: лавка в игре, надписи и эффекты. Правила и цены в shared/ask.js (TRICKS, buy), деньги в src/store.js (bill).
import { TRICKS, BUY_MAX, HEX_GAP } from '../shared/ask.js';
import { store } from './store.js';
import { sfx, buzz } from './audio.js';
import { ico } from './ico.js';
// Рисованные эффекты лежат в src/fx.js: frost(on), fog(on), sand(). Нет файла: работает простой вид из quiz.css
let art = null; if (typeof __FX__ === 'undefined' || __FX__) import('./fx.js').catch(() => null).then(m => { art = m && (m.fx || m.default || m); }); const fx = (k, ...a) => { try { art?.[k]?.(...a); } catch { } };
export const hasFx = k => typeof art?.[k] === 'function';
export const tico = k => ico(k);
// короткое имя на полке, полное имя, что делает, что видит жертва, что видят остальные
export const TRK = {
  ice: ['Лёд', 'Заморозка', 'Мяч во льду, бить нельзя 8 секунд', f => `${f} морозит тебя! 8 секунд без удара`, t => `${t} во льду`],
  giant: ['Великан', 'Великан', 'Мяч раздувается и не влезает в лунку', f => `${f} раздувает тебя! В лунку не влезть`, t => `${t} не влезает в лунку`],
  mix: ['Карусель', 'Карусель', 'Варианты ответа меняются местами', f => `${f} крутит твои ответы`, t => `${t} ловит ответы`],
  fog: ['Туман', 'Туман', 'Вопрос 4 секунды в тумане', f => `${f} напускает туман`, t => `${t} в тумане`],
  sand: ['Песок', 'Песок времени', 'Минус 5 секунд на вопрос', f => `${f} крадёт у тебя 5 секунд`, t => `${t} теряет 5 секунд`],
  heavy: ['Трудный', 'Трудный вопрос', 'Следующий вопрос сложнее', f => `${f} шлёт тебе трудный вопрос`, t => `${t} ждёт трудный вопрос`],
  gust: ['Ветер', 'Ветерок', 'Сдувает мяч с места', f => `${f} сдувает твой мяч`, t => `${t} ловит ветер`],
  cube: ['Кубик', 'Кубик', 'Мяч становится кубиком и плохо катится', f => `${f} делает из тебя кубик`, t => `${t} теперь кубик`],
  shield: ['Щит', 'Щит', 'Защитит тебя от одной пакости', () => 'Щит готов, одна пакость не пройдёт', t => `${t} под щитом`]
};
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), TAP = 300, WAIT = 5000;
const coins = n => n + ' ' + (n % 100 > 10 && n % 100 < 20 ? 'монет' : n % 10 === 1 ? 'монеты' : 'монет');

export class Tricks {
  constructor(quiz) {
    this.z = quiz; this.ui = quiz.ui; this.on = false; this.k = ''; this.pend = null; this.left = BUY_MAX; this.at = 0;
    $('#bTrk').addEventListener('click', () => { sfx('tap'); $('#emos').classList.remove('on'); this.on ? this.close() : this.open(); });
    $('#trk').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x) { sfx('tap'); return this.k ? this.show('') : this.close(); } if (performance.now() - this.at < TAP || this.pend) return; if (b.dataset.to) this.send(this.k, b.dataset.to); else if (b.dataset.k) this.pick(b.dataset.k); });
    $('#gl').addEventListener('pointerdown', () => this.close());
  }
  get foes() { const { S, conn } = this.z; return S.players.filter(p => p.id !== conn.me && p.on && !p.done); }
  get me() { const { S, conn } = this.z; return S?.players.find(p => p.id === conn.me); }
  open() { if (!this.z.key) return; this.on = true; this.show(''); }
  close() { if (!this.on) return; this.on = false; this.k = ''; this.draw(); }
  show(k) { this.k = k; this.at = performance.now(); this.draw(); }
  // Новая лунка: полка закрыта, счёт покупок с нуля
  reset() { this.pend = null; this.left = BUY_MAX; this.on = false; this.k = ''; this.h = ''; this.frost(false); this.draw(); }
  state() { const m = this.me; if (m) this.left = BUY_MAX - (m.tk || 0); this.draw(); }
  draw() {
    const e = $('#trk'), on = this.on && !!this.z.key, sh = !!this.me?.sh; $('#bTrk').classList.toggle('sel', on); if (this.sh !== sh) { this.sh = sh; $('#bTrk i').innerHTML = sh ? tico('shield') : ''; }
    const have = !this.z.key ? 0 : Object.keys(TRICKS).reduce((a, k) => a + store.bag(k), 0); if (this.hv !== have) { this.hv = have; const u = $('#bTrk u'); u.textContent = have; u.hidden = !have; } let h = ''; if (on) {
      const own = k => store.bag(k) ? 0 : 1, top = (t, s) => `<header><b>${t}</b><span>${s}</span><em>${ico('coin')}${store.p.coins}</em><button data-x="1" aria-label="${this.k ? 'Назад' : 'Закрыть'}">${ico('cross')}</button></header>`;
      if (this.k) h = top(TRK[this.k][1], 'Кому?') + `<div class="tw">${this.foes.map(p => { const s = Math.ceil(((p.hx || 0) + HEX_GAP - this.z.conn.now()) / 1000); return `<button data-to="${esc(p.id)}"${s > 0 ? ' disabled' : ''}>${this.ui.av(p)}<span>${esc(p.name)}</span>${s > 0 ? `<em>${s} с</em>` : p.sh ? tico('shield') : ''}</button>`; }).join('') || '<p>Все уже в лунке</p>'}</div>`;
      else h = top('Пакости', this.left > 0 ? `ещё ${this.left}` : 'до новой лунки') + `<div class="tks">${Object.keys(TRICKS).sort((a, b) => own(a) - own(b)).map(k => { const n = store.bag(k), no = this.left < 1 || k === 'shield' && (sh || this.z.done); return `<button data-k="${k}" class="${!n && store.p.coins < TRICKS[k] ? 'poor' : ''}${this.pend?.k === k ? ' wait' : ''}" aria-label="${TRK[k][1]}. ${TRK[k][2]}"${no ? ' disabled' : ''}>${tico(k)}<b>${TRK[k][0]}</b><em>${n ? `есть ${n}` : ico('coin') + TRICKS[k]}</em></button>`; }).join('')}</div>`;
    }
    if (this.h !== h) { const s = $('#trk .tks')?.scrollLeft; this.h = h; e.innerHTML = h; const t = $('#trk .tks'); if (t && s) t.scrollLeft = s; } if (e.classList.contains('on') !== on) { e.classList.toggle('on', on); $('#hud').classList.toggle('trk', on); } this.z.fit();
  }
  pick(k) {
    const n = store.bag(k), c = TRICKS[k]; if (!n && store.p.coins < c) { sfx('no'); buzz(20); return this.ui.hint(`Не хватает ${coins(c - store.p.coins)}`); } if (k === 'shield') return this.send(k, this.z.conn.me);
    const l = this.foes; if (!l.length) { sfx('no'); return this.ui.hint('Все уже в лунке'); } sfx('tap'); if (l.length === 1) this.send(k, l[0].id); else this.show(k);
  }
  // Монеты ещё целы: их снимет только ответ сервера. Пока он идёт, вторая покупка не начинается
  send(k, to) { const c = this.z.conn; if (c.online && !c.ready) { sfx('no'); return this.ui.hint('Нет связи, монеты целы'); } sfx('tap'); this.pend = { b: store.cheque(), k, at: performance.now() }; c.send({ t: 'buy', b: this.pend.b, k, to, s: store.bag(k) ? 1 : 0, h: this.z.key }); this.k = ''; this.draw(); }
  pay(b, k, c) { if (!store.bill(b, k, c)) return; if (c) sfx('coin'); this.ui.coins(store.p.coins); }
  msg(m) {
    if (m.t === 'bills') { for (const x of Array.isArray(m.l) ? m.l : []) this.pay(...x); this.left = m.left; if (this.pend) { if (!m.l.some(x => x[0] === this.pend.b)) this.ui.hint('Связь моргнула, монеты целы'); this.pend = null; } return this.draw(); }
    const mine = this.pend?.b === m.b; if (mine) this.pend = null; this.left = m.left; if (m.ok) { this.pay(m.b, m.k, m.c); if (mine) { this.on = false; this.k = ''; } } else if (mine) { sfx('no'); this.ui.hint(this.why(m)); } this.draw();
  }
  why(m) {
    const n = this.z.S.players.find(p => p.id === m.to)?.name || 'Соперник'; if (m.why === 'soon') return `${n}: пауза ещё ${Math.max(1, Math.ceil((m.until - this.z.conn.now()) / 1000))} с`; if (m.why === 'enough') return `${n}: на этой лунке хватит`; if (m.why === 'shield') return 'Щит! Не прошло, монеты целы';
    return { twice: 'Два льда подряд нельзя', have: m.k === 'shield' ? 'Щит уже стоит' : 'Такая пакость уже ждёт', max: 'Больше трёх за лунку нельзя', gone: 'Этот мяч уже в лунке', early: 'Ещё рано', late: 'Лунка закончилась', done: 'Ты уже в лунке, щит не нужен' }[m.why] || 'Не вышло, монеты целы';
  }
  // Кто, кому и что: надпись видят все
  hit(m, S, me) {
    const f = S.players.find(p => p.id === m.from), t = S.players.find(p => p.id === m.to[0]), T = TRK[m.k]; if (!T || !t) return; if (m.k === 'shield') { t.sh = 1; this.bubble(t.id); } else t.hx = m.hx; const a = f?.name || 'Соперник', mine = t.id === me;
    if (!(m.box && m.from === me)) this.ui.toast(mine ? T[3](a) + (m.nx ? m.k === 'sand' ? ' в следующем вопросе' : m.k === 'heavy' ? '' : ' на следующий вопрос' : '') : T[4](t.name) + (m.k === 'shield' || m.from === me ? '' : ` (это ${a})`), mine ? 2600 : 2000, m.k);
    if (mine && m.k === 'sand' && !m.nx) { fx('sand'); const q = $('#qz'); q.classList.remove('sandy'); void q.offsetWidth; q.classList.add('sandy'); } this.draw();
  }
  block(m, S, me) {
    const f = S.players.find(p => p.id === m.from), t = S.players.find(p => p.id === m.to); if (!t) return; t.sh = 0; t.hx = m.hx; this.bubble(t.id, 1); if (m.from !== me) this.ui.toast(t.id === me ? `Щит отбил пакость (это ${f?.name || 'соперник'})` : `${t.name}: щит отбил пакость`, 2200, 'shield'); if (t.id === me) { sfx('luck'); buzz(20); } this.draw();
  }
  // щит-пузырь вокруг мяча: появился или отбил пакость (тогда ещё и вспышка)
  bubble(id, hit) { const b = this.g?.balls?.get(id); if (!b || b.done) return; const [x, y, ok] = this.g.v.project(b.x, .5, -b.y); if (!ok) return; fx('shield', x, y); if (hit) fx('hit', x + 34, y - 34); }
  frost(on) { if (!!this.ice === on) return; this.ice = on; $('#hud').classList.toggle('iced', on && !hasFx('frost')); fx('frost', on); }
  fog(on) { on = !!on; $('#qz').classList.toggle('fog', on); $('#qz').classList.toggle('puff', on && !hasFx('fog')); if (!!this.fg === on) return; this.fg = on; fx('fog', on); }
  frame(now, g) { this.g = g; this.frost(!!g && g.ef.freeze > now && !g.done); if (this.pend && performance.now() - this.pend.at > WAIT) { this.pend = null; this.ui.hint('Ответа нет, попробуй ещё'); this.draw(); } if (this.on && this.k && now - (this.tk || 0) > 500) { this.tk = now; this.draw(); } }
}
