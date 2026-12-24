import { T, add, M, Particles } from './kit.js';
import { View } from './view.js';
import { buildHole } from './world.js';
import { BallModel } from './chars.js';
import { Game } from './game.js';
import { UI, $, $$, EMO, EMO_N, PR, sticker, place, total, word } from './ui.js';
import { store } from './store.js';
import { OnlineConn, LocalConn, newRoom } from './net.js';
import { esc } from './ui.js';
import { SLOT } from './catalog.js';
import { initShop } from './shop.js';
import { unlock, sfx, setAudio, setWorld } from './audio.js';
const P = store.load(), ui = new UI(), view = new View($('#gl'), new URLSearchParams(location.search).get('q') ?? P.set.q), game = new Game(view, ui); setAudio(P.set);
let conn = null, S = null, solo = { n: 1, k: 1, h: 6, w: 'mix' }, scr = 'home';

// ---------- сцена меню: лужайка с героями, мельница на своём островке вдали, чтобы не спорить с логотипом
const menuMap = { id: 7, w_: 'meadow', world: 'meadow', w: 1.9, p: [[[-.5, 0], [.5, 0], [.5, 4.6], [-.5, 4.6], [-.5, 0]]], s: [0, 0], h: [1.45, 1.1], h2: [0, -60], q: [], o: [] };
const millMap = { id: 3, w_: 'meadow', world: 'meadow', w: 1.1, p: [[[0, 0], [0, 4]]], s: [0, 0], h: [0, -90], h2: [0, -95], q: [], o: [{ t: 'mill', x: 0, y: 1.6, sp: .5 }] };
const ringGeo = new T.RingGeometry(.4, .5, 40).rotateX(-Math.PI / 2);
const menu = {
  g: new T.Group(), balls: [], build() { if (this.hole) return; this.hole = buildHole(menuMap); this.far = buildHole(millMap); this.g.add(this.hole.root, this.far.root); this.rings = [0, 1, 2, 3].map(() => { const r = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .55, depthWrite: false })); r.visible = false; this.g.add(r); return r; }); view.scene.add(this.g); },
  set(list) { while (this.balls.length > list.length) this.balls.pop().dispose(); list.forEach((p, i) => { const k = JSON.stringify(p.look); let b = this.balls[i]; if (!b) { b = this.balls[i] = new BallModel(p.look); this.g.add(b.root); b.k = k; b.x = 0; b.y = 0; b.jump = scr === 'lobby' ? 1 : 0; } else if (b.k !== k) { b.setLook(p.look); b.k = k; b.jump = 1; } b.p = p; }); },
  kill() { this.hole?.dispose(); this.far?.dispose(); this.hole = this.far = null; for (const r of this.rings || []) { r.removeFromParent(); r.material.dispose(); } this.balls.forEach(b => b.dispose()); this.balls = []; this.g.removeFromParent(); }
};
const shop = initShop({ ui, view, game, menu });
// места: в комнате у каждого своё, в финале победитель впереди
const SEAT = [[-.5, -.5], [.55, -.55], [-1.36, .1], [1.4, .05]], PODIUM = [[0, -.75, .58], [-1.12, -.2, .46], [1.1, -.25, .43]], ROW = [[-.42, -.55, .56], [-1.38, .1, .42], [.6, -.1, .42], [1.42, .15, .38]];
let mt = 0;
function menuFrame(dt) {
  mt += dt; const lob = scr === 'lobby', fin = scr === 'fin', list = fin ? rank(S) : lob ? S?.players || [] : [{ id: 'me', name: '', look: scr === 'shop' ? shop.look() : P.look, slot: 0 }];
  menu.build(); menu.set(list); menu.rings.forEach((r, i) => { r.visible = lob && i >= list.length; r.position.set(SEAT[i][0], .2, -SEAT[i][1]); }); ui.tagsBegin();
  menu.balls.forEach((b, i) => { const [x, y, r] = fin ? (list.length > 3 ? ROW : PODIUM)[i] || ROW[3] : lob ? [...(SEAT[i] || SEAT[0]), .45] : [scr === 'shop' ? 0 : -.35, -.35, .62]; b.root.scale.setScalar(r); b.jump = Math.max(0, b.jump - dt * 2); const hop = Math.abs(Math.sin(b.jump * Math.PI)) * .6 + (fin && i === 0 ? Math.abs(Math.sin(mt * 5)) * .35 : 0); b.root.position.set(x, .18 + r + hop, -y); b.root.rotation.y = Math.sin(mt * .7 + i) * .12; b.update(dt, 0, 0, 0); if (list[i].name && !(fin && i === 0 && view.h < 700 && view.w < view.h)) ui.tag(list[i].id, list[i].name, view.project(x, .2 + r * 3 + hop, -y)); }); ui.tagsEnd(); if (scr === 'shop') shop.frame(dt, menu.balls[0]);
  menu.hole.update(mt, dt, { ball: null, now: 0 }); menu.far.update(mt, dt, { ball: null, now: 0 }); const as = view.w / view.h, land = as > 1.05; menu.far.root.position.set(land ? -5.6 : .75, land ? -2 : -2.9, land ? -9 : -14); menu.far.root.rotation.y = -.25;
  if (scr === 'shop') shop.cam(view); else if (lob || fin) view.aim(land ? [2.7, 3.4, 9.4] : [0, 4.1, as < .6 ? 12.4 : 10], land ? [2.7, .8, 0] : [0, -.75, 0]); else view.aim(land ? [2.7, 3.3, 9.6] : [0, 3.7, as < .6 ? 12.4 : 10.4], land ? [2.7, 1.1, 0] : [0, .95, 0]); game.fx.update(dt);
}
const rank = s => [...(s?.players || [])].sort((a, b) => total(a) - total(b) || b.best - a.best || (a.tm || 0) - (b.tm || 0));
// портреты для таблиц: маленький кадр в углу того же холста прямо перед основным, отдельный WebGL не нужен
let avS = null;
function portrait() {
  const [key, look, bg] = ui.avq.shift(), r = view.r, px = 112, pr = r.getPixelRatio(), s = px / pr; if (!avS) { avS = new T.Scene(); avS.environment = view.scene.environment; avS.environmentIntensity = .35; avS.add(new T.HemisphereLight('#fff', '#ffd9b8', 1.6)); const d = new T.DirectionalLight('#fff', 2.6); d.position.set(-3, 5, 6); avS.add(d); avS.cam = new T.PerspectiveCamera(26, 1, .1, 50); avS.cam.position.set(0, .9, 6.2); avS.cam.lookAt(0, .3, 0); }
  avS.environment = view.scene.environment; const b = new BallModel(look); b.t = 1; b.update(.001, 0, 0, 0); b.root.rotation.y = .28; avS.add(b.root); const c = document.createElement('canvas'); c.width = c.height = px; r.setRenderTarget(null); r.setViewport(0, 0, s, s); r.setScissor(0, 0, s, s); r.setScissorTest(true); r.setClearColor(bg, 1); r.render(avS, avS.cam); c.getContext('2d').drawImage(r.domElement, 0, r.domElement.height - px, px, px, 0, 0, px, px); r.setScissorTest(false); r.setViewport(0, 0, view.w, view.h); r.setClearColor('#000', 1); b.dispose(); ui.avReady(key, c.toDataURL());
}

// ---------- экраны
function go(id) { if (id === 'hud' && scr !== 'hud' && scr !== 'res') menu.kill(); if (id !== 'hud' && id !== 'res') { game.stop(); view.theme('meadow'); view.light([-3, -2, 3, 6]); setWorld('meadow'); if (scr === 'hud' || scr === 'res' || !scr) view.aim([0, 5, 14], [0, .5, 0], true); } scr = id; ui.show(id); ui.coins(P.coins); giftUI(); $('#tags').classList.toggle('big', id === 'lobby' || id === 'fin'); if (id === 'shop') shop.open(); else shop.close(); if (id === 'solo') soloUI(); if (id === 'friends') { $('#name').value = P.name; if (!inv) $('#friends').classList.remove('inv'); inv = ''; } if (id === 'set') setUI(); }
let inv = '';
function giftUI() { const g = $('#gift'), r = store.giftReady(); g.classList.toggle('rdy', r); g.classList.toggle('off', !r); g.disabled = !r; $('#gT').textContent = r ? 'Подарок дня' : 'Завтра подарок'; $('#gS').textContent = `+${word(store.giftNext(), 'монета', 'монеты', 'монет')}`; }
const hello = () => ({ id: P.id, name: P.name || 'Игрок', look: P.look });
function onMsg(m) {
  if (m.t === 'state') { const was = S?.phase; if (!S) try { sessionStorage.removeItem('lunkaVer'); } catch { } S = m; if (m.phase === 'lobby') { if (scr !== 'lobby') go('lobby'); lobbyUI(); } else if (m.phase === 'play') { if (scr !== 'hud') go('hud'); game.state(m); if (was !== 'play' || S.i !== onMsg.i) { onMsg.i = S.i; tutor(); for (const p of S.players) ui.av(p); } ui.held(game.me?.held || []); } else if (m.phase === 'res') { if (scr !== 'res') { menu.kill(); game.state(m); scr = 'res'; ui.show('res'); ui.tip(''); game.over = false; } else game.state(m); ui.results(m, conn.me); } else if (m.phase === 'final') { if (scr !== 'fin') { go('fin'); finale(); } $('#bAgain').disabled = m.host !== conn.me; $('#bAgain').textContent = m.host === conn.me ? 'Ещё раз' : 'Ждём хозяина';  } }
  else if (m.t === 'link') lost(!m.up);
  else if (m.t === 'err') { let once = 1; try { once = sessionStorage.lunkaVer; sessionStorage.lunkaVer = 1; } catch { } if (m.e === 'ver' && !once) { location.replace('/?r=' + conn.code); return; } if (m.e !== 'ver') try { sessionStorage.removeItem('lunkaVer'); } catch { } quit(); ui.note({ none: 'Такой комнаты нет', full: 'В комнате уже четверо', ver: 'Вышла новая версия. Закрой игру и открой снова', idle: 'Комната закрылась: долго никто не играл', dup: 'Игра открыта в другой вкладке', lost: 'Не получилось вернуться в комнату' }[m.e] || 'Ошибка связи'); }
  else if (m.t === 'nope') ui.hint(m.why === 'immune' ? 'Пока под защитой, попробуй чуть позже' : 'Все уже в лунке'); else { if (m.t === 'prank') { m.now = conn.now(); if (m.from === conn.me) store.track('prank'); } if (m.t === 'box' && m.id === conn.me && m.kind) store.track('box'); game.msg(m); }
}
const lost = v => { $('#link').classList.toggle('on', v); document.body.classList.toggle('lost', v); };
function join(code) { quit(true); history.replaceState(null, '', '?r=' + code); conn = new OnlineConn(code, hello, onMsg); conn.code = code; game.attach(conn); S = null; $('#roomCode b').textContent = code; }
function quit(stay) { conn?.close(); conn = null; S = null; game.detach(); lost(false); if (!window.DEMO) history.replaceState(null, '', '/'); if (!stay) go('home'); }
function startSolo() { quit(true); conn = new LocalConn(() => ({ name: P.name || 'Ты', look: P.look }), onMsg, { bots: solo.n, skill: solo.k }); game.attach(conn); conn.send({ t: 'set', n: solo.h, w: solo.w }); conn.send({ t: 'start' }); }
const HOL = [[3, '3'], [6, '6'], [9, '9']];
function soloUI() { ui.seg('#sBots', [[1, '1'], [2, '2'], [3, '3']], solo.n, v => { solo.n = v; soloUI(); }); ui.seg('#sSkill', [[0, 'Легко'], [1, 'Средне'], [2, 'Жёстко']], solo.k, v => { solo.k = v; soloUI(); }); ui.seg('#sHoles', HOL, solo.h, v => { solo.h = v; soloUI(); }); ui.worlds('#sWorld', solo.w, v => { solo.w = v; soloUI(); }); if (solo.w !== 'mix' && solo.h > 6) solo.h = 6; }
function lobbyUI() { const h = S.host === conn.me; ui.seg('#lHoles', HOL, S.set.n, v => conn.send({ t: 'set', n: v }), !h); ui.worlds('#lWorld', S.set.w, v => conn.send({ t: 'set', w: v }), !h); const n = S.players.length; $('#lobbyNote').textContent = n < 2 ? 'Позови друга и жди его здесь' : h ? (n < 4 ? `Вас ${n}. Можно начинать` : 'Все места заняты, начинай') : 'Хозяин комнаты выбирает и начинает'; const st = $('#bStart'), iv = $('#bInvite'); st.disabled = !h; st.textContent = h ? 'Начать' : 'Ждём'; iv.disabled = n > 3; st.className = 'btn ' + (n < 2 ? 'cream' : 'red'); iv.className = 'btn ' + (n < 2 ? 'red' : 'cream'); }
function finale() { const r = rank(S), k = r.findIndex(p => p.id === conn.me), me = k < 0 ? k : place(r, r[k]); ui.final(r, S, conn.me); const w = me < 0 ? null : store.reward(S.match, me, r.length, S.list.length, r[k].best, !conn.online); $('#fRew').innerHTML = w ? `<svg><use href="#i-coin"/></svg>+${w.sum}${w.ace ? `<small>из них ${w.ace} за удар с первого раза</small>` : ''}` : ''; if (w) sfx('coin'); if (me === 0) { sfx('ace'); for (let k = 0; k < 4; k++) setTimeout(() => game.fx.burst((k - 1.5) * 1.1, 2.6, .5, 34, ['#ff5a5f', '#ffc62e', '#3aa0ff', '#9b6bff', '#5cc46a'], { flat: 1, s: .11, up: 3, v: 2, g: 4, l: 2 }), k * 260); } }
const tgUI = () => { for (const b of $$('.tg')) { const v = !!P.set[b.dataset.set]; b.classList.toggle('on', v); b.setAttribute('aria-checked', v); } };
function setUI() { tgUI(); ui.seg('#qual', [['auto', 'Авто'], ['3', 'Красиво'], ['1', 'Быстро']], P.set.q, v => { P.set.q = v; store.save(); view.setQuality(v); setUI(); }); $('#saveTxt').textContent = P.code ? 'Твой код: ' + P.code.match(/.{4}/g).join(' ') : 'По коду монеты и покупки откроются на планшете или новом телефоне.'; $('#bSave').textContent = P.code ? 'Скопировать' : 'Получить код'; }
// первые три удара: показать жест, потом силу, потом кубики
function tutor() { ui.tip(P.tut >= 3 ? '' : P.tut === 0 ? 'Потяни мяч назад и отпусти' : P.tut === 1 ? 'Чем дальше тянешь, тем сильнее удар' : game.map?.q.length ? 'Прокатись через кубик, внутри подлянка' : '', P.tut === 0); } ui.onShot = () => { if (P.tut < 3) { P.tut++; store.save(); tutor(); } };

// ---------- кнопки
const on = (s, f) => $(s).addEventListener('click', e => { sfx('tap'); f(e); });
for (const b of $$('[data-go]')) b.addEventListener('click', () => { sfx('tap'); go(b.dataset.go); });
on('#bOnline', () => window.DEMO ? ui.dialog({ t: 'Скоро', p: 'Игра с друзьями включится, когда игра встанет на сервер. Пока погоняй с ботами.', y: 'Понятно', n: '' }) : go('friends')); on('#bSolo', () => go('solo')); on('#bGo', startSolo);
on('#gift', () => { const c = store.gift(); if (c) { sfx('coin'); ui.coins(P.coins); ui.note(`+${c} монет. Завтра приходи ещё`); giftUI(); } });
const saveName = () => { const v = $('#name').value.replace(/[<>]/g, '').trim().slice(0, 12); if (v) { P.name = v; store.save(); } }; $('#name').addEventListener('change', saveName);
on('#bNew', async e => { saveName(); const b = $('#bNew'); b.disabled = true; try { join(await newRoom()); } catch { ui.note('Нет связи с сервером'); } b.disabled = false; });
const tryJoin = () => { saveName(); const c = $('#code').value.replace(/\D/g, ''); if (c.length !== 4) { ui.note('Код состоит из 4 цифр'); return; } join(c); }; on('#bJoin', tryJoin); $('#code').addEventListener('keydown', e => { if (e.key === 'Enter') tryJoin(); }); $('#name').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
const invite = async copy => { const u = location.origin + '/?r=' + conn.code; try { if (copy !== true && navigator.share) { await navigator.share({ title: 'Кривая лунка', text: 'Заходи играть, комната ' + conn.code, url: u }); return; } await navigator.clipboard.writeText(u); ui.note('Ссылка скопирована'); } catch (e) { if (e?.name !== 'AbortError') ui.dialog({ t: 'Комната ' + conn.code, p: u, y: 'Понятно', n: '' }); } };
on('#bInvite', invite); on('#roomCode', () => invite(true)); on('#bLeave', () => quit()); on('#bStart', () => conn.send({ t: 'start' })); on('#bNext', () => conn.send({ t: 'next' })); on('#bExit', () => quit()); on('#bAgain', () => { if (conn.online) conn.send({ t: 'again' }); else startSolo(); });
on('#bMap', () => { game.over = !game.over; }); on('#bEmo', () => { ui.closeTgt(); $('#emos').classList.toggle('on'); });
const unpause = () => $('#pause').classList.remove('on'); on('#bPause', () => { tgUI(); $('#pP').textContent = conn.online ? 'Игра идёт дальше. Если выйдешь, вернуться можно по тому же коду.' : 'Время не стоит. Если выйдешь, матч не сохранится.'; $('#pause').classList.add('on'); }); on('#bBack', unpause); on('#bQuit', () => { unpause(); quit(); }); $('#pause').addEventListener('click', e => { if (e.target.id === 'pause') unpause(); });
EMO.forEach((e, i) => { const b = document.createElement('button'); b.innerHTML = sticker(e); b.setAttribute('aria-label', EMO_N[i]); b.onclick = () => { conn?.send({ t: 'emo', e: i }); $('#emos').classList.remove('on'); }; $('#emos').append(b); });
for (const b of $$('.slot[data-s]')) b.addEventListener('click', () => { const s = +b.dataset.s, k = game.me?.held[s]; if (!k || game.done) return; if (k === 'magnet' || k === 'shift') { ui.closeTgt(); game.use(s); return; } const o = S.players.filter(p => p.id !== conn.me && p.on && !p.done); if (!o.length) { ui.hint('Все уже в лунке'); return; } if (o.length === 1) { game.use(s, o[0].id); return; } ui.target(s, k, o, id => game.use(s, id)); });
for (const b of $$('.tg')) b.addEventListener('click', () => { const k = b.dataset.set; P.set[k] = P.set[k] ? 0 : 1; setAudio(P.set); store.save(); tgUI(); sfx('tap'); });
on('#bSave', async () => { try { const c = await store.makeCode(); setUI(); try { await navigator.clipboard.writeText(c); ui.note('Код скопирован'); } catch { ui.note('Твой код: ' + c); } } catch { ui.note('Нет связи с сервером'); } });
on('#bLoad', async () => { const c = await ui.dialog({ t: 'Код переноса', p: 'Монеты и покупки на этом устройстве заменятся.', y: 'Загрузить', n: 'Отмена', input: '12 букв и цифр' }); if (!c) return; const k = c.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (k.length !== 12) { ui.note('В коде 12 символов'); return; } try { await store.pull(k); location.reload(); } catch (e) { ui.note(e === 404 ? 'Такого кода нет' : 'Нет связи с сервером'); } });
const gl = $('#gl'); gl.addEventListener('pointerdown', e => { unlock(); $('#emos').classList.remove('on'); ui.closeTgt(); try { gl.setPointerCapture(e.pointerId); } catch { } if (scr === 'hud') game.down(e); }); gl.addEventListener('pointermove', e => game.move(e)); gl.addEventListener('pointerup', e => game.up(e)); gl.addEventListener('pointercancel', e => game.up(e, true)); gl.addEventListener('wheel', e => { if (scr === 'hud') game.wheel(e); }, { passive: true });
addEventListener('pointerdown', unlock, true); addEventListener('touchend', unlock, true); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());

// клавиатура телефона: панель поднимается над ней, а не прячется
const vv = window.visualViewport; if (vv) { const f = () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty('--kb', (k > 80 && vv.scale < 1.05 ? k : 0) + 'px'); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); document.addEventListener('focusout', () => setTimeout(() => { if (!/INPUT/.test(document.activeElement?.tagName)) scrollTo(0, 0); f(); }, 60)); }

// приложение провисело в фоне до завтра: подарок, скидки и задания уже новые
let day = store.day(); document.addEventListener('visibilitychange', () => { if (document.hidden || day === store.day()) return; day = store.day(); if (scr === 'home' || scr === 'shop') go(scr); });
// ---------- цикл: кадр рисуется на частоте экрана, физика всегда считается 120 раз в секунду
let last = performance.now();
function frame(n) { requestAnimationFrame(frame); step((n - last) / 1000); last = n; }
function step(dt) { dt = Math.max(0, Math.min(.25, dt)); conn?.update(dt); if (ui.avq.length) portrait(); if (scr === 'hud' || scr === 'res') { if (game.on) { game.frame(dt); view.render(dt, game.k); } } else { menuFrame(dt); view.render(dt, 4); } }
document.fonts.load('900 40px Rubik', '?8').catch(() => { }).finally(() => { go('home'); const c = new URLSearchParams(location.search).get('r'); if (/^\d{4}$/.test(c || '')) { if (!P.name) { inv = c; go('friends'); $('#friends').classList.add('inv'); $('#invT').textContent = `Тебя ждут в комнате ${c}. Впиши имя и заходи.`; $('#code').value = c; } else join(c); } if (!new URLSearchParams(location.search).has('manual')) requestAnimationFrame(frame); window.__ready = true; });
if (!window.DEMO && 'serviceWorker' in navigator && location.protocol === 'https:') { const sw = navigator.serviceWorker, had = !!sw.controller; sw.register('/sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); })).catch(() => { }); sw.addEventListener('controllerchange', () => { if (had && scr === 'home') location.reload(); }); }
window.__g = { game, view, ui, store, menu, get conn() { return conn; }, get S() { return S; }, get scr() { return scr; }, go, step, startSolo, solo, join, quit };
