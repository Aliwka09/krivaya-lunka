// Интерфейс поверх 3D: экраны, HUD, уведомления.
import { SLOT } from './catalog.js';
import { MAPS, WORLDS } from '../shared/maps.js';
import { PRANK_MS, JESTS } from '../shared/room.js';
import { QuizUI } from './quiz.js';
const NEWS = { gate: ['o-gate', 'Шлагбаум', 'Жди, когда поднимется'], orb: ['o-orb', 'Хоровод', 'Проскочи между шарами'], post: ['o-post', 'Столбики', 'Выезжают из пола по очереди'], disc: ['o-disc', 'Крутящийся пол', 'Уносит мяч по кругу'], hill: ['o-hill', 'Склон', 'Стрелки показывают, куда катится мяч'], grav: ['o-grav', 'Притяжение', 'Тянет мяч к себе, целься чуть мимо'], door: ['door', 'Дверь', 'Пускает только в одну сторону'], cannon: ['o-cannon', 'Пушка', 'Закати мяч, и он улетит в белый круг'] };
import { MODES, mode, racing, rule, sum } from '../shared/modes.js';
import { THEME } from './world.js';
import { sfx } from './audio.js';
import { ico } from './ico.js';
import { fx } from './fx.js';
import { tico } from './tricks.js';
export { ico };
export const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// подлянки: название, что происходит с соперником, вопрос при выборе цели, подпись на своей метке, короткое имя для слота
export const PR = { freeze: ['Заморозка', 'во льду', 'Кого заморозить?', 'Ты во льду', 'Лёд'], cube: ['Куб', 'теперь куб', 'Кого сделать кубом?', 'Ты куб', 'Куб'], reverse: ['Наоборот', 'бьёт наоборот', 'Кому развернуть удар?', 'Удар наоборот', 'Наоборот'], giant: ['Раздуть', 'не влезает в лунку', 'Кого раздуть?', 'Не влезаешь', 'Раздуть'], kick: ['Пинок', 'получает пинка', 'Кому дать пинка?', '', 'Пинок'], ink: ['Клякса', 'ничего не видит', 'Кого заляпать?', 'Клякса', 'Клякса'], magnet: ['Магнит', 'включает магнит', '', 'Магнит', 'Магнит'],
  tomato: ['Помидор', 'в томате', '', 'Помидор', 'Помидор'], gust: ['Ветерок', 'ловит ветер', '', '', 'Ветерок'], luck: ['Удача', 'получает удачу', '', 'Удача', 'Удача'] };
const JT = { tomato: 'на экран', gust: 'сдуть мяч', luck: 'помочь удару' };
export const EMO = ['laugh', 'cool', 'cry', 'angry', 'clown', 'clap', 'shock', 'peace', 'lol', 'hearts', 'fire', 'think', 'wow', 'dua', 'hurry', 'deal', 'like', 'rage', 'boom', 'sleep'], EMO_N = ['Смех', 'Круто', 'Плач', 'Злость', 'Клоун', 'Аплодисменты', 'Шок', 'Мир', 'До слёз', 'Любовь', 'Огонь', 'Думаю', 'Ма ша Аллах', 'Дуа', 'Давай быстрее', 'По рукам', 'Молодец', 'В ярости', 'Взрыв мозга', 'Сплю'];
export const sticker = k => `<img src="/emo/${k}.webp?2" alt="" width="96" height="96" draggable="false">`;
export const word = (n, a, b, c) => { const k = n % 10, h = n % 100; return n + ' ' + (h > 10 && h < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c); }, strokes = n => word(n, 'удар', 'удара', 'ударов');
export const total = p => p.sc.reduce((a, b) => a + (b || 0), 0);
// места считает сервер (pl): в каждом режиме свои правила
const ar = m => m.ar ? `<bdi class="ar" lang="ar" dir="rtl">${m.ar}</bdi>` : '', qline = p => `верно ${p.qk || 0}${p.hl ? `, помощь ${p.hl}` : ''}`;
const byPlace = S => [...S.players].sort((a, b) => a.pl - b.pl), pts = p => sum(p.pt), wins = p => sum(p.ws), pmark = n => `<span class="mk${n === 5 ? ' u' : n ? '' : ' z'}">${n ? '+' + n : 0}</span>`;
// «Ты, Мира и Дана»: сам игрок всегда первый
const names = (l, me, f = x => x) => { const a = l.filter(p => p.id !== me).map(p => f(p.name)); if (a.length < l.length) a.unshift('Ты'); return a.length > 1 ? a.slice(0, -1).join(', ') + ' и ' + a.at(-1) : a[0]; };
export const golf = (n, par) => n === 1 ? 'С первого удара!' : n - par <= -2 ? 'Орёл!' : n - par === -1 ? 'Бёрди!' : n === par ? 'Ровно пар' : n - par <= 2 ? 'В лунке' : 'Наконец-то';
const lite = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .42 + 255 * .58).toString(16).padStart(2, '0')).join(''), dark = slot => slot === 2 ? '--k:#3d2606;' : '';
// счёт за лунку как в настоящей карточке гольфиста: кружок лучше пара, квадрат хуже
const mark = (n, par) => n ? `<span class="mk${n < par ? ' u' : n > par ? ' o' : ''}">${n}</span>` : '<span class="mk"></span>';
// innerWidth заставляет браузер тут же пересчитать страницу, поэтому в кадре берём запомненную ширину
let IW = innerWidth; addEventListener('resize', () => { IW = innerWidth; });
export class UI {
  constructor() { this.fxx = fx; this.cur = ''; this.tags = new Map(); this.cache = {}; this.avs = new Map(); this.avq = []; this.quiz = new QuizUI(this); }
  show(id) { this.cur = id; for (const s of $$('.scr')) s.classList.toggle('on', s.id === id); this.cache = {}; document.activeElement?.blur?.(); $('#emos').classList.remove('on'); this.closeTgt(); if (id !== 'hud') { $('#ink').classList.remove('on'); $('#cd').innerHTML = ''; $('#toast').classList.remove('on'); }
    // Реакции живут и на результатах, итогах и в комнате: панель и слой переезжают на открытый экран
    const out = id === 'res' || id === 'fin' || id === 'lobby', h = $('#hud'), em = $('#emos'), ef = $('#emf'); $('#emf').getAnimations({ subtree: true }).forEach(a => a.cancel()); em.classList.toggle('out', out); if (out) $('#out').append(ef, em); else if (ef.parentNode !== h) h.append(ef, em); $('#out').className = out && this.online ? 'on ' + id : '';
    if (id === 'hud') { $('#note').classList.remove('on'); fx.prepare(); } else fx.clear(); if (id !== 'hud' && id !== 'res') $('#pause').classList.remove('on'); }
  set(k, sel, html) { if (this.cache[k] === html) return false; this.cache[k] = html; $(sel).innerHTML = html; return true; }
  coins(n) { for (const e of $$('[data-coins]')) e.textContent = n; }
  // портрет героя: кадр рисует main.js в свободный момент, до этого виден цветной кружок игрока
  av(p) { const k = JSON.stringify([p.look, p.slot]), u = this.avs.get(k); if (u === undefined) { this.avs.set(k, ''); this.avq.push([k, p.look, lite(SLOT[p.slot])]); } return `<span class="av" style="--c:${SLOT[p.slot]};--l:${lite(SLOT[p.slot])}" data-av="${esc(k)}">${u ? `<img alt="" src="${u}">` : ''}</span>`; }
  avReady(k, u) { this.avs.set(k, u); for (const e of $$('.av')) if (e.dataset.av === k) e.innerHTML = `<img alt="" src="${u}">`; }
  seg(sel, items, val, fn, dis) { const e = $(sel); e.innerHTML = ''; for (const [v, n] of items) { const b = document.createElement('button'); b.textContent = n; b.className = v === val ? 'on' : ''; b.setAttribute('aria-pressed', v === val); b.disabled = !!dis; b.onclick = () => { sfx('tap'); fn(v); }; e.append(b); } }
  worlds(sel, val, fn, dis) { this.seg(sel, [['mix', 'Все миры'], ...WORLDS.map(w => [w.id, w.n])], val, fn, dis); $$(sel + ' button').forEach((b, i) => { const t = i ? THEME[WORLDS[i - 1].id] : null, d = document.createElement('i'); if (t) d.style.cssText = `--a:${t.sky[0]};--c:${t.sky[t.sky.length - 1]}`; else b.classList.add('mix'); d.innerHTML = ico('w-' + (i ? WORLDS[i - 1].id : 'mix')); b.prepend(d); if (i && WORLDS[i - 1].fresh) b.insertAdjacentHTML('beforeend', '<u>новое</u>'); }); $(sel).classList.remove('full'); }
  // показывает режим и правило; «На вылет» сам решает, сколько будет лунок
  modes(p, val, players, fn, dis) { this.seg(p + 'Mode', MODES.map(m => [m.id, m.n]), val, fn, dis); $$(p + 'Mode button').forEach((b, i) => { const m = MODES[i]; if (m.ar) { b.classList.add('mq'); b.innerHTML = `${ico('m-' + m.id)}<b>${m.n}</b><small>${m.sub}</small>${ar(m)}`; } else b.insertAdjacentHTML('afterbegin', ico('m-' + m.id)); }); $(p + 'Rule').textContent = rule(val, players); $(p + 'Holes').closest('.fld').hidden = val === 'out' && players > 1; }
  // Уровень вопросов «Мусабаки»: 1, 2, 3 и ассорти (0)
  levels(p, g, val, fn, dis) { $(p + 'Lvl').closest('.fld').hidden = g !== 'quiz'; this.seg(p + 'Lvl', [[1, 'Лёгкий'], [2, 'Средний'], [3, 'Сложный'], [0, 'Ассорти']], val, fn, dis); $$(p + 'Lvl button').forEach((b, i) => b.insertAdjacentHTML('afterbegin', tico(['d-easy', 'd-mid', 'd-hard', 'd-all'][i]))); }
  rule(S, ms) { const e = $('#rule'), n = S.players.length; clearTimeout(this.ru); e.classList.toggle('on', ms > 300); if (!(ms > 300)) return; const md = mode(S.set.g); e.innerHTML = `${ico('m-' + md.id)}<b>${md.n} ${ar(md)}</b><span>${rule(S.set.g, n)}</span>`; this.ru = setTimeout(() => e.classList.remove('on'), ms); }
  // первый матч в жизни: правило в одной картинке
  // Первая встреча с новым препятствием: коротко, что оно делает. По одному за лунку, пока идёт отсчёт
  fresh(map, i, ms) {
    clearTimeout(this.fr); if (ms < 1500) return; let seen = []; try { seen = JSON.parse(localStorage.lunkaSeen || '[]'); } catch { } const o = (map.o || []).find(o => NEWS[o.t] && !seen.includes(o.t)); if (!o) return; const wait = i ? 200 : Math.max(200, ms - 2900);
    this.fr = setTimeout(() => { try { localStorage.lunkaSeen = JSON.stringify([...seen, o.t]); } catch { } const e = $('#rule'), [ic, n, t] = NEWS[o.t]; clearTimeout(this.ru); e.innerHTML = `${ico(ic)}<b>${n}</b><span>${t}</span>`; e.classList.add('on'); this.ru = setTimeout(() => e.classList.remove('on'), Math.max(1800, ms - wait - 500)); }, wait);
  }
  rules() { return new Promise(r => { const e = $('#rules'); e.classList.add('on'); $('#rY').onclick = () => { e.classList.remove('on'); sfx('tap'); r(); }; }); }
  tomato() { fx.tomato(); }
  // панель зрителя: чей мяч на экране, одна шалость за лунку. Подлянки из руки летят в того же игрока
  spec(g, S, me) {
    const o = S.phase === 'play' && g.done && g.watchId, l = o ? S.players.filter(p => p.id !== me && p.on && !p.done) : [], p = l.find(p => p.id === g.watchId), m = g.me, e = $('#spec'); let h = '';
    if (p && m) { const used = !!m.jest, held = (m.held || []).length, ar = l.length > 1; if (!used) this.did = '';
      h = `<div class="sw" style="--c:${SLOT[p.slot]}">${ar ? `<button data-d="-1" aria-label="Предыдущий игрок">${ico('back')}</button>` : ''}<div>${ico('eye')}<span><small>${m.late ? 'Со следующей лунки' : m.out != null ? 'Ты зритель' : 'Смотришь'}</small><b>${esc(p.name)}</b></span></div>${ar ? `<button data-d="1" aria-label="Следующий игрок">${ico('back')}</button>` : ''}</div>${S.set.g === 'quiz' ? '' : `<div class="sj">${JESTS.map(k => `<button data-j="${k}"${used ? ' disabled' : ''}${this.did === k ? ' class="did"' : ''} aria-label="${PR[k][0]}, ${JT[k]}">${ico(k)}<small>${used && this.did === k ? 'готово' : PR[k][0]}</small></button>`).join('')}</div>`}`; }
    if (this.set('w', '#spec', h)) { e.classList.toggle('on', !!h); e.classList.toggle('one', S.set.g === 'quiz'); }
  }
  held(h, pop) { this.closeTgt(); if (this.quiz.on) return this.quiz.give(h, pop); for (const b of $$('.slot[data-s]')) { const i = +b.dataset.s, k = h?.[i]; b.classList.toggle('e', !k); b.innerHTML = k ? ico(k) + PR[k][4] : ico('q'); b.setAttribute('aria-label', k ? PR[k][0] : 'Пустой слот, подлянки лежат в кубиках'); if (pop && k && i === h.length - 1) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } } if (pop) { const k = h[h.length - 1]; this.toast(PR[k][0], 1500, k); } }
  toast(t, ms = 1700, k) { const e = $('#toast'); e.innerHTML = (k ? ico(k) : '') + `<span>${esc(t)}</span>`; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), ms); }
  hint(t) { this.toast(t, 1300); }
  note(t, ms = 2600) { const e = $('#note'); e.textContent = t; e.classList.add('on'); clearTimeout(this.nt); this.nt = setTimeout(() => e.classList.remove('on'), ms); }
  count(n) { $('#cd').innerHTML = `<span>${n || 'Бей!'}</span>`; clearTimeout(this.ct); this.ct = setTimeout(() => $('#cd').innerHTML = '', 850); }
  power(p) { const e = $('#pow'); if (p > 0 !== !!this.pw) { this.pw = p > 0; e.classList.toggle('on', this.pw); } if (p > 0) e.firstChild.style.setProperty('--p', p.toFixed(3)); }
  shot() { this.onShot?.(); }
  sunk(n, par) { this.toast(racing(this.g) ? 'В лунке!' : golf(n, par), 2400, 'flag'); }
  prank(m, S, me) { if (m.q) return this.quiz.trick(m, S, me); const nm = id => id === me ? 'Ты' : S.players.find(p => p.id === id)?.name || '', k = m.kind; if (m.jest && m.from === me) this.did = k; if (JESTS.includes(k) || (k === 'magnet' && m.to[0] !== m.from)) { const id = m.to[0]; this.toast(id === me ? nm(m.from) + { tomato: ': лови помидор', gust: ': подул ветерок', luck: ': удачи тебе', magnet: ': держи магнит' }[k] : nm(id) + ' ' + PR[k][1], 1900, k); if (k === 'tomato' && id === me) this.tomato(); return; } if (k === 'magnet') { if (m.from === me) this.toast('Лунка притягивает мяч', 1700, k); } else { const id = m.to.includes(me) ? me : m.to[0]; if (m.to.length > 1 && id !== me) this.toast(PR[k][0] + ' на всех', 1900, k); else this.toast(id === me ? { freeze: 'Тебя заморозили', cube: 'Ты теперь куб', reverse: 'Мяч полетит в другую сторону', giant: 'Тебя раздуло, в лунку не влезть', kick: 'Тебе дали пинка', ink: 'Клякса на весь экран' }[k] : nm(id) + ' ' + PR[k][1], 1900, k); } if (k === 'ink' && m.to.includes(me)) this.ink(m.until - m.now); if (k === 'freeze' && m.to.includes(me)) fx.frost(m.until - m.now); }
  ink(ms = 6000) { fx.ink(ms); }
  // Реакции: каждое нажатие видно сразу, хоть сто подряд. Картинки берём из запаса, а не создаём заново; старые уступают место новым
  emo(id, list) {
    for (const e of [].concat(list)) { const k = EMO[e]; if (!k) continue; const q = this.emoAt(id); if (!q) return; this.emoN = (this.emoN || 0) + 1; const pool = this.emoPool ||= []; let b = pool.length < 40 ? null : pool.shift(); if (!b) { b = document.createElement('img'); b.className = 'emf'; b.alt = ''; b.draggable = false; b.decoding = 'sync'; } if (!b.isConnected) $('#emf').append(b); pool.push(b);
      if (b.dataset.k !== k) { b.dataset.k = k; b.src = window.EMO_IMG?.[k] || '/emo/' + k + '.webp?2'; } const n = this.emoN % 7 - 3, x = Math.max(34, Math.min(innerWidth - 34, q[0] + (q[2] ? n * 13 : 0))), y = Math.max(96, q[1]), dy = 64 + (this.emoN * 37 % 34);
      b.getAnimations().forEach(a => a.cancel()); const at = (sc, d, r) => `translate(${x + n * d * .22}px,${y - d}px) translate(-50%,-100%) scale(${sc}) rotate(${r}deg)`;
      b.animate([{ transform: at(.3, 0, n * 3), opacity: 0 }, { transform: at(1.18, dy * .3, n * 2), opacity: 1, offset: .12 }, { transform: at(1, dy * .45, 0), opacity: 1, offset: .22 }, { transform: at(1, dy * .85, n * 2), opacity: 1, offset: .75 }, { transform: at(.8, dy, n * 4), opacity: 0 }], { duration: 1700, easing: 'ease-out', fill: 'both' }); }
    sfx('emo');
  }
  // Где показать: над мячом игрока, а если его не видно (уже в лунке или за краем), у его плашки
  emoAt(id) { const o = $('#emos').classList.contains('out'), t = this.tags.get(id); if ((!o || this.cur !== 'res') && t && t.v !== 'none' && t.k >= this.tk - 2 && t.x > 0 && t.x < innerWidth && t.y > 60 && t.y < innerHeight - 60) return [t.x, t.y - 14, 1]; const c = $(`${o ? '.scr.on' : '#hPl'} [data-id="${CSS.escape(id)}"]`) || (o ? null : $('.plq')); if (!c) return o ? [innerWidth / 2, innerHeight * .4, 1] : null; const q = c.getBoundingClientRect(); if (o) return [q.left + q.width * .55, q.top + 20, 1]; return [c.classList.contains('plq') ? q.left + 46 : q.left - 34, q.bottom + 40, 0]; }
  tag(id, text, pos) { let t = this.tags.get(id); if (!t) { const el = document.createElement('div'); el.className = 'tag'; el.style.willChange = 'transform'; el.innerHTML = '<span></span>'; $('#tags').append(el); t = { el, dy: 0 }; this.tags.set(id, t); } if (t.text !== text) { t.text = text; t.el.firstChild.textContent = text; t.w = text ? t.el.firstChild.offsetWidth : 0; } else if (text && this.tk % 240 === 0) t.w = t.el.firstChild.offsetWidth; t.x = pos[0]; t.y = pos[1]; const v = pos[2] ? '' : 'none'; if (t.v !== v) t.el.style.display = t.v = v; t.k = this.tk; }
  tagsBegin() { this.tk = (this.tk || 0) + 1; }
  // имена не наезжают друг на друга: верхние стоят на месте выше, нижние подвигаются
  tagsEnd() { const a = this.ta ||= [], st = $('#tags').classList.contains('big') ? 21 : 17; a.length = 0; for (const [id, t] of this.tags) if (t.k !== this.tk) { t.el.remove(); this.tags.delete(id); } else a.push(t); a.sort((p, q) => q.y - p.y); a.forEach((t, i) => { const m = t.w / 2 + 8; let x = t.w ? Math.max(m, Math.min(IW - m, t.x)) : t.x, y = t.y; if (t.w) for (let k = 0; k < i; k++) { const o = a[k]; if (o.w && Math.abs(o.fx - x) < (o.w + t.w) / 2 + 9 && Math.abs(o.fy - y) < st) y = o.fy - st; } t.fx = x; t.dy += (y - t.y - t.dy) * .35; if (Math.abs(y - t.y - t.dy) > 40) t.dy = y - t.y; t.fy = y; const m2 = `translate(${x.toFixed(1)}px,${(t.y + t.dy).toFixed(1)}px)`; if (t.m !== m2) t.el.style.transform = t.m = m2; }); }
  // Надписи пересчитываются при переменах и ещё 10 раз в секунду, а не каждый кадр: меньше мусора и работы странице
  hud(g, now) {
    const w = this.hw ||= {}; if (w.S !== g.S || w.n !== g.n || w.o !== g.over || w.d !== g.done || w.w !== g.watchId || now - w.at > 100 || now < w.at) { w.S = g.S; w.n = g.n; w.o = g.over; w.d = g.done; w.w = g.watchId; w.at = now; this.info(g, now); }
    const me = g.conn.me; this.tagsBegin(); for (const [id, b] of g.balls) if (!b.done && b.m.root.visible) { const q = g.v.project(b.x, .18 + b.sc * 2 + b.z + .55, -b.y); this.tag(id, id === me ? '' : b.p?.name || '', q); if (id === me && this.hand) this.hand.style.transform = `translate(${q[0].toFixed()}px,${(q[1] + 26).toFixed()}px)`; } this.tagsEnd(); if (g.S.set.g === 'quiz') this.quiz.frame(now, g);
  }
  info(g, now) {
    const S = g.S, me = g.conn.me, par = g.map.par, live = S.phase === 'play'; const race = racing(this.g = S.set.g), quiz = this.g === 'quiz', out = S.set.g === 'out' && !S.lone; this.set('h', '#hHole', `Лунка ${S.i + 1}` + (out ? '' : ` из ${S.list.length}`)); this.set('m', '#hName', esc(g.map.n)); const big = race ? pts(g.me || {}) : g.n; if (this.set('s', '#hN', String(big))) $('.plq .st').classList.toggle('over', !race && g.n > par); this.set('r', '#hPar', race ? word(big, 'очко', 'очка', 'очков').split(' ')[1] : 'пар ' + par);
    const left = Math.max(0, Math.ceil((S.end - Math.max(now, S.t0)) / 1000)); if (this.set('t', '#hTime', live ? `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}` : '')) $('#hTime').classList.toggle('hot', left <= 15 && live);
    const one = S.i > 0 && S.players.filter(p => !p.pl).length === 1;
    this.set('p', '#hPl', S.players.map(p => p.id === me ? '' : `<div class="pl${p.on && p.out == null ? '' : ' off'}" data-id="${esc(p.id)}" style="--c:${SLOT[p.slot]};${dark(p.slot)}">${one && !p.pl ? ico('crown') : ''}<span>${esc(p.name)}</span>${p.done && !p.late && p.out == null ? ico('flag') : quiz && live && p.on && p.qs ? `<u class="qs ${p.qa ? 'help' : p.qs}">${p.qa ? ico('q') : p.qs === 'ok' || p.qs === 'roll' ? ico('check') : p.qs === 'bad' ? ico('cross') : '<s></s><s></s><s></s>'}</u>` : ''}<i>${p.late || p.out != null ? '–' : race ? pts(p) : p.n}</i></div>`).join(''));
    const fx = []; for (const k in g.ef) if (g.ef[k] > now && PR[k]?.[3] && !(g.done && g.b.sunk)) fx.push(k); const key = fx.map(k => k + g.ef[k]).join(); if (this.cache.f !== key) { this.cache.f = key; $('#fx').innerHTML = fx.map(k => { const l = g.ef[k] - now, d = Math.max(PRANK_MS[k], l); return `<div class="fx${k === 'magnet' || k === 'luck' ? ' good' : ''}">${ico(k)}${PR[k][3]}<i style="animation-duration:${d}ms;animation-delay:${Math.round(l - d)}ms"></i></div>`; }).join(''); }
    const wide = !!g.over || now < S.t0 - 1500; if (this.wd !== wide) { this.wd = wide; $('#hPl').classList.toggle('min', wide); } if (this.ov !== g.over) { this.ov = g.over; $('#bMap').classList.toggle('sel', !!g.over); $('#bMap').setAttribute('aria-pressed', !!g.over); }
    this.spec(g, S, me);
  }
  tip(t, hand) { $('#tut').innerHTML = (hand ? `<u>${ico('hand')}</u>` : '') + t; this.hand = hand ? $('#tut u') : null; }
  row(p, i, me, S, mid, end) { return `<div data-id="${esc(p.id)}" class="rw${p.id === me ? ' me' : ''}${p.on ? '' : ' off'}"><em>${i}</em>${this.av(p)}<div class="nm">${mid}</div>${end}</div>`; }
  results(S, me) {
    const i = S.i, m = MAPS[S.list[i]], ps = byPlace(S), mine = ps.find(p => p.id === me), many = ps.length > 1, race = racing(S.set.g), quiz = S.set.g === 'quiz', out = S.set.g === 'out' && !S.lone, n = mine?.sc[i] || m.par, none = ps.every(p => p.miss || p.out < i && p.out != null), nm = p => esc(p.name); let top = [], T, U;
    if (out) {
      const gone = ps.find(p => p.out === i); top = S.ser ? ps.filter(p => p.ws[i]) : [];
      if (S.ser) { const d = ps.filter(p => p.out !== -1), k = d.find(p => p.id === me) || d[0], z = d.find(p => p !== k); T = !top.length ? 'Ничья' : top[0] === mine ? 'Твоя лунка!' : nm(top[0]); U = (!top.length ? 'Играем ещё одну. ' : top[0] === mine ? '' : 'забирает лунку. ') + `Счёт ${wins(k)}:${z ? wins(z) : 0}`; }
      else { T = !gone ? 'Ничья' : gone === mine ? 'Ты вне игры' : nm(gone); U = !gone ? 'Никто не вылетел, играем ещё одну' : gone === mine ? 'Теперь ты зритель, шали сколько влезет' : 'вылетает'; if (S.last && gone === mine) U = 'Почти победа'; }
    } else if (race) { const k = Math.max(...ps.map(p => p.pt[i] || 0)); top = k ? ps.filter(p => p.pt[i] === k) : []; T = none ? 'Мимо!' : !many ? 'Есть!' : top.includes(mine) ? 'Ты быстрее всех!' : nm(top[0]); U = none ? 'Никто не успел закатить' : !many ? 'Плюс 5 очков' : top.includes(mine) ? 'Плюс 5 очков' : 'закатывает раньше всех'; }
    else {
      const best = Math.min(...ps.map(p => p.sc[i] ?? 99)), won = (top = ps.filter(p => p.sc[i] === best)).includes(mine), g = n < 2 || n <= m.par ? golf(n, m.par) : strokes(n) + ', пар ' + m.par;
      T = none ? 'Мимо!' : !many ? golf(n, m.par) : top.length > 1 ? 'Ничья' : won ? 'Твоя лунка!' : nm(top[0]); U = none ? (many ? 'Никто не попал в лунку' : 'Лунка не поддалась') : !many ? `${strokes(n)}, пар ${m.par}` : top.length > 1 ? (top.length === ps.length ? 'Все справились одинаково' : names(top, me, esc)) : won ? g : 'забирает лунку';
    }
    this.set('rt', '#rTitle', T); this.set('ru', '#rSub', U);
    const end = p => race ? `<b>${pts(p)}</b>` : !out ? `<b>${total(p)}</b>` : p.out === -1 ? '<b class="s">зритель</b>' : S.ser ? `<b>${wins(p)}</b>` : p.out == null ? '<b class="s in">в игре</b>' : '<b class="s">вылет</b>';
    this.set('rl', '#rList', `<div class="rh"><span></span><span>лунка</span><span>${race ? 'очки' : S.ser ? 'победы' : out ? '' : 'всего'}</span></div>` + ps.map(p => this.row(p, p.pl + 1, me, S, `<span>${nm(p)}</span>${quiz ? `<small>${qline(p)}</small>` : ''}`, `<div class="sc">${many && top.length < ps.length && top.includes(p) ? ico('flag') : ''}${race ? pmark(p.pt[i]) : mark(p.sc[i], m.par)}</div>` + end(p))).join(''));
    const b = $('#bNext'), r = ps.filter(p => p.on && !p.bot), left = Math.max(0, S.end - S.now); b.disabled = !!mine?.ready; this.set('rb', '#bNext', mine?.ready ? `Ждём остальных, ${r.filter(p => p.ready).length} из ${r.length}` : (S.last ? 'К итогам' : 'Следующая лунка') + `<i style="animation-duration:12s;animation-delay:${Math.round(left - 12000)}ms"></i>`);
  }
  final(r, S, me) {
    const race = racing(S.set.g), quiz = S.set.g === 'quiz', out = S.set.g === 'out' && !S.lone, w = r[0], top = r.filter(p => !p.pl), tie = top.length > 1, mine = w.id === me, k = total(w), first = r.filter(p => total(p) === k), same = first.filter(p => p.best === w.best); let U;
    if (r.length < 2) U = race ? word(pts(w), 'очко', 'очка', 'очков') : strokes(k); else if (tie) U = names(top, me) + (race || out ? ': поровну' : ': по ' + word(k, 'удару', 'удара', 'ударов'));
    else if (race) U = mine ? 'Очков больше всех: ' + pts(w) : quiz ? 'побеждает в состязании' : 'выигрывает гонку'; else if (out) U = S.ser ? `${mine ? 'Счёт дуэли' : 'выигрывает дуэль'} ${wins(w)}:${wins(r[1])}` : mine ? 'Все соперники вылетели' : 'держится до конца';
    else U = first.length > 1 ? (same.length > 1 ? 'Равный счёт, решило время' : 'Равный счёт, решили удары с первого раза') : mine ? 'Меньше всех ударов: ' + k : 'выигрывает матч';
    $('#fTitle').textContent = r.length < 2 ? 'Финиш' : tie ? 'Ничья' : mine ? 'Победа!' : w.name; $('#fSub').textContent = U; $('#fin').classList.toggle('cut', !!S.cut); const n = S.cut ? S.cut.holes : S.i + 1; if (S.cut) { $('#fTitle').textContent = 'Матч завершён'; $('#fSub').textContent = (S.cut.ids.includes(me) ? 'Тебя долго не было. ' : `${S.cut.names.join(', ')}: выход из игры. `) + (n ? 'Сыграно: ' + word(n, 'лунка', 'лунки', 'лунок') : 'Ни одной лунки не доиграли'); }
    $('#fList').innerHTML = r.map(p => this.row(p, p.pl + 1, me, S, `<span>${esc(p.name)}</span>` + (p.out === -1 || p.from > S.i ? '<small>зритель</small>' : `<div class="strip">${Array.from({ length: n }, (_, j) => race ? pmark(p.pt[j] || 0).replace('+', '') : p.sc[j] ? mark(p.sc[j], MAPS[S.list[j]].par) : '').join('')}</div>`) + (quiz ? `<small>верных ответов ${p.qk || 0}${p.hl ? `, помощь ${p.hl}` : ''}</small>` : ''), p.from > S.i ? '<b></b>' : race ? `<b>${pts(p)}</b>` : S.ser ? `<b>${wins(p)}</b>` : out ? `<b>${p.pl ? '' : ico('crown')}</b>` : `<b>${total(p)}</b>`)).join('');
  }
  closeTgt() { $('#tgt').classList.remove('on'); for (const b of $$('.slot[data-s]')) b.classList.remove('sel'); }
  target(slot, k, list, fn) { const tg = $('#tgt'), b = $(`.slot[data-s="${slot}"]`), was = b.classList.contains('sel'); this.closeTgt(); $('#emos').classList.remove('on'); if (was) return; tg.innerHTML = `<p>${PR[k][2]}</p>`; for (const p of list) { const q = document.createElement('button'); q.innerHTML = this.av(p) + esc(p.name); q.onclick = () => { this.closeTgt(); fn(p.id); }; tg.append(q); } tg.classList.add('on'); b.classList.add('sel'); }
  dialog({ t, p = '', y = 'Да', n = 'Нет', input }) { return new Promise(r => { $('#dT').textContent = t; $('#dP').textContent = p; $('#dY').textContent = y; $('#dN').textContent = n; $('#dN').style.display = n ? '' : 'none'; $('#dN').parentNode.classList.toggle('one', !n); const i = $('#dI'); i.style.display = input ? '' : 'none'; i.value = ''; i.placeholder = input || ''; $('#dlg').classList.add('on'); const end = v => { i.blur(); $('#dlg').classList.remove('on'); $('#dlg').onclick = i.onkeydown = null; sfx('tap'); r(v); }; $('#dY').onclick = () => end(input ? i.value : true); $('#dN').onclick = () => end(null); $('#dlg').onclick = e => { if (e.target.id === 'dlg') end(null); }; i.onkeydown = e => { if (e.key === 'Enter') end(i.value); }; }); }
}
