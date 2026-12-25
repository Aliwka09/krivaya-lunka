// Экраны входа и таблицы лидеров.
import { $, esc, ico, word } from './ui.js';
import { store } from './store.js';
import { account } from './account.js';
import { cleanNick, goodPin } from '../shared/nick.js';
import { sfx } from './audio.js';
export function initAccount({ ui, go, join, scr }) {
  let mode = 'new', next = {}, busy = false, tab = 'week', tq = 0, off = false;
  const err = t => { $('#accE').textContent = t; };
  const mins = s => s < 90 ? word(Math.max(1, s), 'секунду', 'секунды', 'секунд') : word(Math.ceil(s / 60), 'минуту', 'минуты', 'минут');
  function form() {
    const n = mode === 'new', loot = account.loot, dead = !account.on && account.nick; $('#accT').textContent = n ? 'Придумай ник' : 'Вход в аккаунт'; $('#accY').textContent = n ? 'Создать' : 'Войти'; $('#accN').textContent = n ? 'У меня уже есть аккаунт' : 'Создать новый';
    $('#accP').textContent = next.code ? `Тебя ждут в комнате ${next.code}` : n && loot > 1 && !account.on ? `${word(loot, 'монета', 'монеты', 'монет')} и покупки останутся с тобой` : !n && dead ? 'Войди ещё раз, прогресс на месте' : '';
    $('#accH').textContent = n ? 'ПИН нужен, чтобы зайти с другого телефона. Запомни его.' : ''; $('#accH').style.display = n ? '' : 'none'; $('#acc').classList.toggle('can', !!next.can || account.on); $('#acc').classList.toggle('off', off && !account.on);
  }
  function open() { err(''); $('#nick').value = !account.on && account.nick || (mode === 'new' && !account.on ? cleanNick(store.p.name) : ''); $('#pin').value = ''; form(); }
  // куда идти после входа: { code } комната друга, { to } экран. can: можно вернуться назад
  function ask(o = {}) { next = o; mode = o.mode || (account.nick && !account.on ? 'in' : 'new'); go('acc'); }
  const need = to => account.on ? go(to) : ask({ to, can: 1 });
  const done = () => { const o = next; next = {}; if (o.code) join(o.code); else go(o.to || 'home'); };
  async function submit() {
    if (busy) return; const nick = cleanNick($('#nick').value), pin = $('#pin').value, n = mode === 'new'; if (!nick) { err('Ник: от 2 до 12 букв, цифр, пробелов, - и _'); $('#nick').focus(); return; } if (!goodPin(pin)) { err('ПИН: от 4 до 8 цифр'); $('#pin').focus(); return; }
    err(''); busy = true; $('#accY').disabled = true; let r = null; try { r = await (n ? account.create(nick, pin) : account.login(nick, pin, c => ui.dialog({ t: 'Забрать монеты?', p: `На этом телефоне без входа накопилось: ${word(c, 'монета', 'монеты', 'монет')}. Добавить их и покупки в аккаунт?`, y: 'Забрать', n: 'Не надо' }))); } catch { } busy = false; $('#accY').disabled = false;
    if (!r) { off = true; form(); err('Нет связи с сервером. Проверь интернет'); return; } if (r.s === 200) { off = false; $('#nick').blur(); $('#pin').blur(); if (scr() !== 'acc') return; ui.note(n ? `Готово, ${r.nick}! Дальше вход сам` : `С возвращением, ${r.nick}!`); done(); return; }
    err({ taken: 'Этот ник занят, придумай другой', wrong: 'Ник или ПИН не подходит', wait: `Много ошибок подряд. Подожди ${mins(r.wait)}`, many: `Слишком много новых аккаунтов. Подожди ${mins(r.wait)}`, nick: 'Такой ник не подойдёт', pin: 'ПИН: от 4 до 8 цифр' }[r.error] || 'Не получилось, попробуй ещё раз');
  }
  $('#accF').addEventListener('submit', e => { e.preventDefault(); sfx('tap'); submit(); }); $('#nick').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#pin').focus(); } }); $('#pin').addEventListener('input', e => { const v = e.target.value.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; });
  $('#accN').onclick = () => { sfx('tap'); mode = mode === 'new' ? 'in' : 'new'; err(''); form(); }; $('#accS').onclick = () => { sfx('tap'); next = {}; go('solo'); };
  // ---------- настройки
  function mine() { const on = account.on; $('#mine').innerHTML = on ? ui.av({ look: store.p.look, slot: 1 }) + `<span>${esc(account.nick)}</span>` : ''; $('#mine').style.display = on ? '' : 'none'; $('#accB').style.display = on ? '' : 'none'; $('#bEnter').style.display = on ? 'none' : ''; }
  $('#bEnter').onclick = () => { sfx('tap'); ask({ can: 1 }); }; $('#bOther').onclick = () => { sfx('tap'); ask({ can: 1, mode: 'in' }); };
  $('#bOut').onclick = async () => { sfx('tap'); if (!await ui.dialog({ t: 'Выйти?', p: `Монеты и покупки останутся в аккаунте. Чтобы вернуться, нужны ник ${account.nick} и твой ПИН. Если ПИН забыт, вернуться не получится.`, y: 'Выйти', n: 'Остаться' })) return; try { await account.out(); ask({ mode: 'in' }); } catch { ui.note('Нет связи. Выйти можно, когда прогресс сохранится'); } };
  // ---------- лидеры
  const pic = p => ui.av({ look: p.look, slot: parseInt(p.id.slice(-1), 16) % 4 }), sub = p => `${word(p.wins, 'победа', 'победы', 'побед')}, ${word(p.games, 'матч', 'матча', 'матчей')}`;
  const row = (p, me) => `<div class="lr${p.id === me ? ' me' : ''}"><em>${p.place || '–'}</em>${pic(p)}<div><span>${esc(p.nick)}</span><small>${p.games ? sub(p) : 'пока без матчей'}</small></div><b>${p.pts}</b></div>`;
  function board(r) {
    const l = r?.list || [], me = r?.me; $('#tPod').innerHTML = [1, 0, 2].map(i => { const p = l[i]; return p ? `<div class="pd">${i ? '' : ico('crown')}${pic(p)}<span>${esc(p.nick)}</span><small>${word(p.pts, 'очко', 'очка', 'очков')}</small><i>${p.place}</i></div>` : `<div class="pd no"><span class="av"></span><span>${r ? 'свободно' : '&nbsp;'}</span><i>${i + 1}</i></div>`; }).join('');
    $('#tList').innerHTML = !r ? '' : l.length > 3 ? l.slice(3).map(p => row(p, me?.id)).join('') : `<div class="tno">${l.length ? 'Дальше места свободны. Позови друзей на матч!' : tab === 'week' ? 'На этой неделе ещё никто не играл. Первое место ждёт' : 'Здесь пока пусто. Сыграй с другом и стань первым'}</div>`; $('#tList').scrollTop = 0; $('#tMe').innerHTML = me ? row(me, me.id) : '';
  }
  async function top() {
    ui.seg('#tSeg', [['week', 'Неделя'], ['all', 'Всё время']], tab, v => { tab = v; top(); }); const q = ++tq; board(null);
    try { const r = await account.top(tab); if (q === tq) board(r); } catch { if (q === tq) { $('#tList').innerHTML = '<div class="tno">Нет связи с сервером<button class="btn cream sm">Ещё раз</button></div>'; $('#tList button').onclick = () => { sfx('tap'); top(); }; } }
  }
  $('#bTop').onclick = () => { sfx('tap'); if (window.DEMO) ui.note('Таблица лидеров включится на сервере'); else go('top'); };
  // ---------- запуск
  account.onChange = () => { ui.coins(store.p.coins); if (scr() === 'set') mine(); }; account.onDead = () => { if (['home', 'set', 'top', 'friends'].includes(scr())) ask({}); };
  async function start(code) {
    if (window.DEMO) return; if (account.on) { if (code) join(code); account.sync().catch(() => { }); return; }
    try { if (!account.nick && await account.back()) { if (code) join(code); return; } off = false; } catch { off = true; } if (!off || code) { if (scr() === 'home') ask({ code }); } else addEventListener('online', () => { if (scr() === 'home' && !account.on) start(''); }, { once: true });
  }
  return { open, ask, need, mine, top, board, start };
}
