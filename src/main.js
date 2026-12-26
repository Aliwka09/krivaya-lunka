import { T, add, M, Particles } from './kit.js';
import { View } from './view.js';
import { buildHole } from './world.js';
import { BallModel } from './chars.js';
import { Game } from './game.js';
import { warm } from './skins.js';
import { UI, $, $$, EMO, EMO_N, PR, sticker, word } from './ui.js';
import { JESTS } from '../shared/room.js';
import { invite, copyLink, sharing } from './invite.js';
import { store } from './store.js';
import { account } from './account.js';
import { initAccount } from './screens.js';
import { OnlineConn, LocalConn, newRoom, qrecent } from './net.js';
import { homeWorld, GOOD } from '../shared/room.js';
import { WORLDS, MAPS } from '../shared/maps.js';
import { MODES } from '../shared/modes.js';
import { esc } from './ui.js';
import { SLOT } from './catalog.js';
import { initShop } from './shop.js';
import { initIco } from './ico.js';
import { initScene } from './scene.js';
import { unlock, sfx, setAudio, setWorld, inMenu } from './audio.js'; import { tune, tuneTouch, tuneLoad, tuneState, tuneHas } from './tune.js';
// Без 3D игры нет: говорим об этом, а не крутим заставку вечно
const QL = { auto: 'auto', 1: 0, 2: 1, 3: 3 };
function start3d() { try { return new View($('#gl'), new URLSearchParams(location.search).get('q') ?? QL[P.set.q]); } catch (e) { const i = $('#boot i'), t = document.createElement('p'); t.className = 'no3d'; t.textContent = 'Браузер не включил 3D. Закрой лишние вкладки и открой игру снова. Не помогло? Попробуй другой браузер.'; i?.replaceWith(t); throw e; } }
const P = store.load(), ui = new UI(), view = start3d(), game = new Game(view, ui); let conn = null, S = null;
// в «Мусабаке» музыки нет, звуки остаются
const audio = () => { const m = scr !== 'hud' && scr !== 'res'; setAudio(S?.set.g === 'quiz' ? { ...P.set, mus: 0 } : P.set); inMenu(m || tuneHas('game')); tune(m ? 'menu' : 'game', P.set.mus); };
let solo = { n: 1, k: 1, h: 6, w: 'mix', g: 'classic', d: 1 }, scr = 'home';
// Настройки игры с ботами помним и после закрытия
try { const o = JSON.parse(localStorage.getItem('lunkaSolo')) || {}, may = { n: [1, 2, 3], k: [0, 1, 2], h: [3, 6, 9], w: ['mix', ...WORLDS.map(w => w.id)], g: MODES.map(m => m.id), d: [0, 1, 2, 3] }; for (const k in may) if (may[k].includes(o[k])) solo[k] = o[k]; } catch { }

// ---------- сцена меню: лужайка с героями, мельница на своём островке вдали, чтобы не спорить с логотипом
const menuMap = { id: 7, w_: 'meadow', world: 'meadow', w: 1.9, p: [[[-.5, 0], [.5, 0], [.5, 4.6], [-.5, 4.6], [-.5, 0]]], s: [0, 0], h: [1.45, 1.1], h2: [0, -60], q: [], o: [] };
const millMap = { id: 3, w_: 'meadow', world: 'meadow', w: 1.1, p: [[[0, 0], [0, 4]]], s: [0, 0], h: [0, -90], h2: [0, -95], q: [], o: [{ t: 'mill', x: 0, y: 1.6, sp: .5 }] };
const ringGeo = new T.RingGeometry(.4, .5, 40).rotateX(-Math.PI / 2);
const menu = {
  g: new T.Group(), balls: [], build() { if (this.hole) return; this.hole = buildHole(menuMap); this.far = buildHole(millMap); this.g.add(this.hole.root, this.far.root); this.rings = [0, 1, 2, 3].map(() => { const r = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .55, depthWrite: false })); r.visible = false; this.g.add(r); return r; }); view.scene.add(this.g); },
  set(list) { while (this.balls.length > list.length) this.balls.pop().dispose(); list.forEach((p, i) => { const k = JSON.stringify(p.look); let b = this.balls[i]; if (!b) { b = this.balls[i] = new BallModel(p.look); this.g.add(b.root); b.k = k; b.x = 0; b.y = 0; b.jump = scr === 'lobby' ? 1 : 0; } else if (b.k !== k) { b.setLook(p.look); b.k = k; b.jump = 1; } b.p = p; }); },
  kill() { this.hole?.dispose(); this.far?.dispose(); this.hole = this.far = null; for (const r of this.rings || []) { r.removeFromParent(); r.material.dispose(); } this.balls.forEach(b => b.dispose()); this.balls = []; this.g.removeFromParent(); }
};
initScene(view, menu);
const shop = initShop({ ui, view, game, menu, go }), acs = initAccount({ ui, go, join, scr: () => scr });
// места: в комнате у каждого своё, в финале победитель впереди
const SEAT = [[-.5, -.5], [.55, -.55], [-1.36, .1], [1.4, .05]], PODIUM = [[0, -.75, .58], [-1.12, -.2, .46], [1.1, -.25, .43]], ROW = [[-.42, -.55, .56], [-1.38, .1, .42], [.6, -.1, .42], [1.42, .15, .38]];
let mt = 0, pk = 0, pt = 0;
// портрет: герой стоит в свободной полосе между шапкой и панелью, а не под ней. c: где центр героя по высоте экрана
function frameHero(x, y, z, hy) {
  if (--pk < 0) { pk = 12; const e = document.querySelector('.scr.on>.pan'); pt = e ? e.getBoundingClientRect().top / view.h : 1; if (scr === 'lobby' && !e.classList.contains('qz')) pt -= (view.h > 620 ? 65 : 21) / view.h; /* мячи стоят на одном месте в любом режиме, хотя панель «Мусабаки» выше */ } const f = view.cam.fov * Math.PI / 360, c = Math.max(.1, Math.min(.36, (pt + (scr === 'lobby' ? pt < .34 ? view.h > 700 ? .185 : .15 : .12 : scr === 'fin' ? .2 : .03)) / 2 - .05)), a = Math.atan2(y - hy, z) + Math.atan((1 - 2 * c) * Math.tan(f)); view.aim([x, y, z], [x, y - Math.sin(a) * z, z - Math.cos(a) * z]);
}
function menuFrame(dt) {
  view.fov = 35;
  mt += dt; const lob = scr === 'lobby', fin = scr === 'fin', list = scr === 'solo' || scr === 'top' ? [] : fin ? rank(S) : lob ? S?.players || [] : [{ id: 'me', name: '', look: scr === 'shop' ? shop.look() : P.look, slot: 0 }];
  menu.build(); menu.set(list); menu.rings.forEach((r, i) => { r.visible = lob && i >= list.length; r.position.set(SEAT[i][0], .2, -SEAT[i][1]); }); ui.tagsBegin();
  menu.balls.forEach((b, i) => { const [x, y, r] = fin ? (list.length > 3 ? ROW : PODIUM)[i] || ROW[3] : lob ? [...(SEAT[i] || SEAT[0]), .45] : [scr === 'shop' ? 0 : -.35, -.35, .62]; b.root.scale.setScalar(r); b.jump = Math.max(0, b.jump - dt * 2); const hop = Math.abs(Math.sin(b.jump * Math.PI)) * .6 + (fin && i === 0 ? Math.abs(Math.sin(mt * 5)) * .35 : 0); b.root.position.set(x, .18 + r + hop, -y); b.root.rotation.y = Math.sin(mt * .7 + i) * .12; b.update(dt, 0, 0, 0); if (list[i].name && !(fin && (i === 0 || view.h < 700 && view.w < view.h))) ui.tag(list[i].id, list[i].name, view.project(x, (lob ? .1 : .2) + r * (lob ? pt < .34 ? 2.05 : 2.35 : 3) + hop, -y)); }); ui.tagsEnd(); if (scr === 'shop') shop.frame(dt, menu.balls[0]);
  menu.hole.update(mt, dt, { ball: null, now: 0 }); menu.far.update(mt, dt, { ball: null, now: 0 }); const as = view.w / view.h, land = as > 1.05; menu.far.root.position.set(land ? -5.6 : .75, land ? -2 : -2.9, land ? -9 : -14); menu.far.root.rotation.y = -.25;
  if (scr === 'shop') shop.cam(view); else if (!land && ['lobby', 'fin', 'friends', 'set', 'acc'].includes(scr)) frameHero(0, lob || fin ? 4.1 : 3.4, (lob || fin ? (as < .6 ? 12.4 : 10) : as < .6 ? 11.5 : 9.4) * (lob && pt < .34 ? 1.35 : 1), lob || fin ? .85 : 1.15); else if (lob || fin) view.aim(land ? [2.7, 3.4, 9.4] : [0, 4.1, as < .6 ? 12.4 : 10], land ? [2.7, .8, 0] : [0, -.75, 0]); else view.aim(land ? [2.7, 3.3, 9.6] : [0, 3.7, as < .6 ? 12.4 : 10.4], land ? [2.7, 1.1, 0] : [0, .95, 0]); game.fx.update(dt);
}
const rank = s => [...(s?.players || [])].sort((a, b) => a.pl - b.pl); // места считает сервер
// портреты для таблиц: маленький кадр в углу того же холста прямо перед основным, отдельный WebGL не нужен
let avS = null;
function portrait() {
  const [key, look, bg] = ui.avq.shift(), r = view.r, px = 112, pr = r.getPixelRatio(), s = px / pr; if (!avS) { avS = new T.Scene(); avS.environment = view.scene.environment; avS.environmentIntensity = .35; avS.add(new T.HemisphereLight('#fff', '#ffd9b8', 1.6)); const d = new T.DirectionalLight('#fff', 2.6); d.position.set(-3, 5, 6); avS.add(d); avS.cam = new T.PerspectiveCamera(26, 1, .1, 50); avS.cam.position.set(0, .9, 6.2); avS.cam.lookAt(0, .3, 0); }
  avS.environment = view.scene.environment; const b = new BallModel(look); b.t = 1; b.update(.001, 0, 0, 0); b.root.rotation.y = .28; avS.add(b.root); const c = document.createElement('canvas'); c.width = c.height = px; r.setRenderTarget(null); r.setViewport(0, 0, s, s); r.setScissor(0, 0, s, s); r.setScissorTest(true); r.setClearColor(bg, 1); r.render(avS, avS.cam); c.getContext('2d').drawImage(r.domElement, 0, r.domElement.height - px, px, px, 0, 0, px, px); r.setScissorTest(false); r.setViewport(0, 0, view.w, view.h); r.setClearColor('#000', 1); b.dispose(); ui.avReady(key, c.toDataURL());
}

// ---------- экраны
function go(id) { if (id === 'hud' && scr !== 'hud' && scr !== 'res') menu.kill(); if (id !== 'hud' && id !== 'res') { game.stop(); view.theme('meadow'); view.light([-3, -2, 3, 6]); setWorld('meadow'); if (scr === 'hud' || scr === 'res' || !scr) view.aim([0, 5, 14], [0, .5, 0], true); } const inv = id === 'inv'; if (inv) id = 'shop'; scr = id; audio(); ui.show(id); ui.coins(P.coins); giftUI(); $('#tags').classList.toggle('big', id === 'lobby' || id === 'fin'); if (id === 'shop') shop.open(inv); else shop.close(); if (id === 'solo') soloUI(); if (id === 'home') setTimeout(() => { if (scr === 'home' && !conn) prepSolo(); }, 1500); if (id === 'set') setUI(); if (id === 'acc') acs.open(); if (id === 'top') acs.top(); }
function giftUI() { const g = $('#gift'), r = store.giftReady(); g.classList.toggle('rdy', r); g.classList.toggle('off', !r); g.disabled = !r; $('#gT').textContent = r ? 'Подарок дня' : 'Завтра подарок'; $('#gS').textContent = `+${word(store.giftNext(), 'монета', 'монеты', 'монет')}`; }
const hello = () => ({ key: account.key, look: P.look, qs: qrecent() });
function onMsg(m) {
  if (m.t === 'state') { warm(m.players.map(p => p.look)); const was = S?.phase; if (S && conn.online) for (const p of m.players) if (!p.on && p.id !== conn.me && S.players.find(q => q.id === p.id)?.on && m.phase !== 'final') ui.toast(`${p.name}: нет на связи`, 2400); away(m); if (!S) try { sessionStorage.removeItem('lunkaVer'); } catch { } S = m; ui.online = conn.online; audio(); ui.quiz.state(m, conn); if (m.phase === 'lobby') { if (scr !== 'lobby') { go('lobby'); if (newbie() && S.set.g !== 'quiz') ui.rules(); } lobbyUI(); for (const p of m.players) ui.av(p); } else if (m.phase === 'play') { if (scr !== 'hud') go('hud'); game.state(m); if (was !== 'play' || S.i !== onMsg.i) { onMsg.i = S.i; tutor(); $('#rules').classList.remove('on'); ui.rule(S, S.i ? 0 : S.t0 - conn.now() - 900); ui.fresh(MAPS[S.list[S.i]], S.i, S.t0 - conn.now()); for (const p of S.players) ui.av(p); } ui.held(game.me?.held || []); } else if (m.phase === 'res') { if (scr !== 'res') { menu.kill(); game.state(m); scr = 'res'; ui.show('res'); ui.tip(''); game.over = false; } else game.state(m); ui.results(m, conn.me); } else if (m.phase === 'final') { if (scr !== 'fin') { go('fin'); finale(); } const two = !conn.online || m.players.filter(p => p.on).length > 1; $('#bAgain').style.display = two ? '' : 'none'; $('#bMode').textContent = two ? 'Сменить режим' : 'Ждать друга';  } }
  else if (m.t === 'quiz' || m.t === 'qs' || m.t === 'tip' || m.t === 'help' || m.t === 'bought' || m.t === 'bills' || m.t === 'block') { ui.quiz.msg(m); if (m.back) game.back(m); }
  else if (m.t === 'link') lost(!m.up);
  else if (m.t === 'err') { let once = 1; try { once = sessionStorage.lunkaVer; sessionStorage.lunkaVer = 1; } catch { } if (m.e === 'ver' && !once) { location.replace('/?r=' + conn.code); return; } if (m.e !== 'ver') try { sessionStorage.removeItem('lunkaVer'); } catch { } const code = conn.code; quit(); if (m.e === 'auth') { account.drop(); acs.ask({ code }); return; } ui.note({ none: 'Такой комнаты нет', full: 'В комнате уже четверо', ver: 'Вышла новая версия. Закрой игру и открой снова', idle: 'Комната закрылась: долго никто не играл', dup: 'Игра открыта в другой вкладке', lost: 'Не получилось вернуться в комнату' }[m.e] || 'Ошибка связи'); }
  else if (m.t === 'emo') ui.emo(m.id, m.e);
  else if (m.t === 'nope') ui.hint(m.why === 'immune' ? 'Пока под защитой, попробуй чуть позже' : m.why === 'have' ? 'Такая помощь уже есть' : m.why === 'alone' ? 'Рядом никого, спросить некого' : m.why === 'flash' ? 'На молнии каждый сам за себя' : 'Все уже в лунке'); else { if (m.t === 'prank') { m.now = conn.now(); if (m.from === conn.me) store.track('prank'); } if (m.t === 'box' && m.id === conn.me && m.kind) store.track('box'); game.msg(m); }
}
// Остался один: видно, кого и сколько ждём
let awT = 0; function away(m) { clearInterval(awT); const e = $('#away'), f = () => { const l = Math.ceil(((S || m).wait - conn?.now()) / 1000); if (!(l > 0)) { e.classList.remove('on'); clearInterval(awT); return; } e.textContent = `${m.players.filter(p => !p.on).map(p => p.name).join(', ')}: ждём возвращения ${l} с`; e.classList.add('on'); }; if (!m.wait || m.phase === 'final') { e.classList.remove('on'); return; } f(); awT = setInterval(f, 500); }
const lost = v => { $('#link').classList.toggle('on', v); document.body.classList.toggle('lost', v); };
function join(code) { quit(true); history.replaceState(null, '', '?r=' + code); conn = new OnlineConn(code, hello, onMsg); conn.code = code; game.attach(conn); S = null; $('#roomCode b').textContent = code; }
function quit(stay, keep) { clearInterval(awT); $('#away').classList.remove('on'); conn?.close(); conn = null; S = null; audio(); document.body.classList.remove('quiz'); ui.quiz.on = false; ui.quiz.key = ''; ui.quiz.reset(); keep ? game.stop() : game.detach(); lost(false); if (!window.DEMO) history.replaceState(null, '', '/'); if (!stay) go('home'); }
// Правила один раз в жизни, перед самым первым матчем. С аккаунтом на новом телефоне опытному не показываем
function newbie() { if (P.rules || P.tut || P.st.games) return false; P.rules = 1; store.save(1); return true; }
// Матч с ботами собран заранее: соперники и лунки уже известны, пока игрок выбирает настройки
let spare = null; const soloKey = () => JSON.stringify([solo, P.look, P.name]); function mkSolo() { const c = new LocalConn(() => ({ name: P.name || 'Ты', look: P.look }), onMsg, { bots: solo.n, skill: solo.k }); c.send({ t: 'set', n: solo.h, w: solo.w, g: solo.g, d: solo.d }); return c; }
function prepSolo() { const k = soloKey(); if (spare?.k !== k) { spare = { k, c: mkSolo() }; for (const p of spare.c.room.players) ui.av(p); } game.preload(spare.c.room.plan()[0]); }
async function startSolo() { try { localStorage.setItem('lunkaSolo', JSON.stringify(solo)); } catch { } if (solo.g !== 'quiz' && newbie()) await ui.rules(); const c = spare?.k === soloKey() ? spare.c : mkSolo(); spare = null; quit(true, true); conn = c; game.attach(conn); conn.send({ t: 'start' }); }
const HOL = [[3, '3'], [6, '6'], [9, '9']];
function soloUI() { ui.seg('#sBots', [[1, '1'], [2, '2'], [3, '3']], solo.n, v => { solo.n = v; soloUI(); }); ui.seg('#sSkill', [[0, 'Легко'], [1, 'Средне'], [2, 'Жёстко']], solo.k, v => { solo.k = v; soloUI(); }); ui.seg('#sHoles', HOL, solo.h, v => { solo.h = v; soloUI(); }); ui.worlds('#sWorld', solo.w, v => { solo.w = v; soloUI(); }); ui.modes('#s', solo.g, solo.n + 1, v => { solo.w = homeWorld(v, solo.g, solo.w); solo.g = v; soloUI(); }); ui.levels('#s', solo.g, solo.d, v => { solo.d = v; soloUI(); }); more($('#solo .pan')); prepSolo(); }
function lobbyUI() { const h = S.host === conn.me; ui.seg('#lHoles', HOL, S.set.n, v => conn.send({ t: 'set', n: v }), false); ui.worlds('#lWorld', S.set.w, v => conn.send({ t: 'set', w: v }), false); const n = S.players.length; ui.modes('#l', S.set.g, Math.max(2, n), v => conn.send({ t: 'set', g: v }), false); ui.levels('#l', S.set.g, S.set.d ?? 1, v => conn.send({ t: 'set', d: v }), false); $('#lobby .pan').classList.toggle('qz', S.set.g === 'quiz'); $('#lobbyNote').textContent = n < 2 ? 'Позови друга и жди его здесь' : h ? (n < 4 ? `Вас ${n}. Можно начинать` : 'Все места заняты, начинай') : 'Выбирайте режим вместе, начинает хозяин'; const st = $('#bStart'), iv = $('#bInvite'); st.disabled = !h; st.textContent = h ? 'Начать' : 'Ждём'; iv.disabled = n > 3; st.className = 'btn ' + (n < 2 ? 'cream' : 'red'); iv.className = 'btn ' + (n < 2 ? 'red' : 'cream'); more($('#lobby .pan')); }
function finale() { if (!conn.online) prepSolo(); const r = rank(S), k = r.findIndex(p => p.id === conn.me), me = k < 0 ? k : r[k].pl; ui.final(r, S, conn.me); const n = (S.cut ? S.cut.holes : S.i + 1) - (r[k]?.from || 0), w = me < 0 || n < 1 ? null : store.reward(S.match, me, r.filter(p => p.from <= S.i).length, n, r[k].best, !conn.online), hl = w && S.set.g === 'quiz' ? store.helped(r[k].hl) : 0; $('#fRew').innerHTML = w ? `<svg class="ic ic-coin" aria-hidden="true"></svg>+${w.sum + hl}${hl ? `<small>из них ${hl} за помощь друзьям</small>` : w.ace ? `<small>из них ${w.ace} за удар с первого раза</small>` : ''}` : ''; if (w) sfx('coin'); if (me === 0) { sfx('ace'); for (let k = 0; k < 4; k++) setTimeout(() => game.fx.burst((k - 1.5) * 1.1, 2.6, .5, 34, ['#ff5a5f', '#ffc62e', '#3aa0ff', '#9b6bff', '#5cc46a'], { flat: 1, s: .11, up: 3, v: 2, g: 4, l: 2 }), k * 260); } }
// Панель не поместилась целиком: стрелка показывает, что ниже есть ещё
const more = e => requestAnimationFrame(() => e.classList.toggle('more', e.scrollHeight - e.scrollTop - e.clientHeight > 14)); for (const s of ['#solo .pan', '#lobby .pan']) { const e = $(s); e.addEventListener('scroll', () => more(e), { passive: true }); addEventListener('resize', () => more(e)); }
const tgUI = () => { for (const b of $$('.tg')) { const v = !!P.set[b.dataset.set]; b.classList.toggle('on', v); b.setAttribute('aria-checked', v); } };
function setUI() { tgUI(); ui.seg('#qual', [['auto', 'Авто'], ['1', 'Быстро'], ['2', 'Средне'], ['3', 'Красиво']], P.set.q, v => { P.set.q = v; store.save(); view.setQuality(QL[v]); setUI(); }); qInfo(); acs.mine(); }
const QT = { auto: 'Подбирает чёткость сама, чтобы не лагало', 1: 'Без мелочей и теней от мячей. Телефон меньше греется', 2: 'Все детали, чёткость чуть ниже', 3: 'Полная чёткость экрана и подробные тени' };
function qInfo() { if (scr !== 'set') return; const i = view.info(); $('#qualT').innerHTML = `${QT[P.set.q]}<b>${i.fps} к/с, ${i.w}×${i.h}</b>`; clearTimeout(qInfo.t); qInfo.t = setTimeout(qInfo, 500); }
// первые три удара: показать жест, потом силу, потом кубики
function tutor() { ui.tip(P.tut >= 3 ? '' : P.tut === 0 ? 'Потяни мяч назад и отпусти' : P.tut === 1 ? 'Чем дальше тянешь, тем сильнее удар' : game.map?.q.length ? S.set.g === 'quiz' ? 'Прокатись через кубик, внутри всегда подарок' : 'Прокатись через кубик, внутри подлянка' : '', P.tut === 0); } ui.onShot = () => { if (P.tut < 3) { P.tut++; store.save(); tutor(); } };

// ---------- кнопки
const on = (s, f) => $(s).addEventListener('click', e => { sfx('tap'); f(e); });
for (const b of $$('[data-go]')) b.addEventListener('click', () => { sfx('tap'); go(b.dataset.go); });
on('#bOnline', () => window.DEMO ? ui.dialog({ t: 'Скоро', p: 'Игра с друзьями включится, когда игра встанет на сервер. Пока погоняй с ботами.', y: 'Понятно', n: '' }) : acs.need('friends')); on('#bSolo', () => go('solo')); on('#bGo', startSolo);
on('#bDice', () => shop.dice()); on('#gift', () => { const c = store.gift(); if (c) { sfx('coin'); ui.coins(P.coins); ui.note(`+${c} монет. Завтра приходи ещё`); giftUI(); } });
on('#bNew', async e => { const b = $('#bNew'); b.disabled = true; try { join(await newRoom()); } catch { ui.note('Нет связи с сервером'); } b.disabled = false; });
const tryJoin = () => { const c = $('#code').value.replace(/\D/g, ''); if (c.length !== 4) { ui.note('Код состоит из 4 цифр'); return; } join(c); }; on('#bJoin', tryJoin); $('#code').addEventListener('keydown', e => { if (e.key === 'Enter') tryJoin(); });
const say = t => ui.note(t);
on('#bInvite', () => invite(conn.code, say)); on('#roomCode', () => copyLink(conn.code, say)); on('#bLeave', () => quit()); on('#bStart', () => conn.send({ t: 'start' })); on('#bNext', () => conn.send({ t: 'next' })); on('#bExit', () => quit()); on('#bAgain', () => { if (conn.online) conn.send({ t: 'replay' }); else startSolo(); }); on('#bMode', () => { if (conn.online) conn.send({ t: 'again' }); else { quit(true); go('solo'); } });
on('#bMap', () => { game.over = !game.over; }); on('#bEmo2', () => $('#emos').classList.toggle('on')); on('#bEmo', () => { ui.closeTgt(); $('#emos').classList.toggle('on'); });
const stop = v => { if (conn && !conn.online) conn.stop = v; document.body.classList.toggle('stop', v && !conn?.online); }, unpause = () => { stop(false); $('#pause').classList.remove('on'); }; on('#bPause', () => { tgUI(); $('#pP').textContent = conn.online ? `Игра идёт дальше. Если выйдешь, вернуться можно по коду ${conn.code}.` : 'Время стоит. Если выйдешь, матч не сохранится.'; $('#pause').classList.add('on'); stop(true); }); on('#bBack', unpause); on('#bQuit', () => { unpause(); quit(); }); $('#pause').addEventListener('click', e => { if (e.target.id === 'pause') unpause(); });
// Реакции: своя показывается сразу, соперникам уходит пачкой. Панель не закрывается, жми сколько хочешь
let emq = [], emt = 0; const emoFlush = () => { emt = 0; if (!emq.length || !conn) { emq = []; return; } conn.send({ t: 'emo', e: emq.splice(0, 12) }); if (emq.length) emt = setTimeout(emoFlush, 120); };
EMO.forEach((e, i) => { const b = document.createElement('button'); b.innerHTML = sticker(e); b.setAttribute('aria-label', EMO_N[i]); const go = () => { if (!conn) return; ui.emo(conn.me, i); if (emq.length < 36) emq.push(i); if (!emt) emt = setTimeout(emoFlush, 90); }; let x = 0, y = 0, t = 0, up = -9e9; b.addEventListener('pointerdown', q => { x = q.clientX; y = q.clientY; t = 1; }); b.addEventListener('pointerup', q => { if (t && Math.hypot(q.clientX - x, q.clientY - y) < 14) go(); t = 0; up = performance.now(); }); b.addEventListener('pointercancel', () => { t = 0; }); b.addEventListener('click', q => { if (!q.detail && performance.now() - up > 700) go(); }); $('#emos').append(b); });
for (const b of $$('.slot[data-s]')) b.addEventListener('click', () => { const s = +b.dataset.s, k = game.me?.held[s]; if (!k || S.phase !== 'play') return; if (game.done) { const q = game.watchId || S.players.find(p => p.id !== conn.me && p.on && !p.done)?.id; if (q) game.use(s, q); else ui.hint('Все уже в лунке'); return; } if (GOOD.includes(k)) { ui.closeTgt(); game.use(s); return; } const o = S.players.filter(p => p.id !== conn.me && p.on && !p.done); if (!o.length) { ui.hint('Все уже в лунке'); return; } if (o.length === 1 || S.set.g === 'chaos') { game.use(s, o[0].id); return; } ui.target(s, k, o, id => game.use(s, id)); });
$('#spec').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled || !game.watchId) return; sfx('tap'); if (b.dataset.d) { game.spec += +b.dataset.d + 12; return; } if (JESTS.includes(b.dataset.j)) game.jest(b.dataset.j, game.watchId); });
for (const b of $$('.tg')) b.addEventListener('click', () => { const k = b.dataset.set; P.set[k] = P.set[k] ? 0 : 1; audio(); if (P.set[k]) { unlock(); tuneTouch(); } store.save(); tgUI(); sfx('tap'); });
addEventListener('pointerdown', e => { if ($('#emos').classList.contains('out') && !e.target.closest('#emos,#bEmo2')) $('#emos').classList.remove('on'); }, true);
const gl = $('#gl'); gl.addEventListener('pointerdown', e => { $('#emos').classList.remove('on'); ui.closeTgt(); try { gl.setPointerCapture(e.pointerId); } catch { } if (scr === 'hud') game.down(e); }); gl.addEventListener('pointermove', e => game.move(e)); gl.addEventListener('pointerup', e => game.up(e)); gl.addEventListener('pointercancel', e => game.up(e, true)); gl.addEventListener('wheel', e => { if (scr === 'hud') game.wheel(e); }, { passive: true });
addEventListener('pagehide', () => { if (conn?.online) conn.raw({ t: 'gone' }); }); for (const k of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(k, e => { unlock(e); if (e.type !== 'pointerup' || e.pointerType === 'mouse') tuneTouch(); }, true); /* не pointerdown: на айфоне в этот миг звук ещё запрещён */ document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());

// клавиатура телефона: панель поднимается над ней, а не прячется
// Игра с экрана «Домой» на айфоне: система порой даёт странице высоту меньше экрана на высоту чёлки, снизу оставалась синяя полоса. Добираем недостающее
const tall = () => {
  const r = document.documentElement, up = innerHeight > innerWidth; if (/INPUT/.test(document.activeElement?.tagName)) return; let g = 0;
  if ((navigator.standalone || matchMedia('(display-mode:standalone)').matches) && /iP(hone|ad|od)/.test(navigator.userAgent) && up) { // innerHeight тут врёт, поэтому меряем полосой, прижатой к верху и низу. Она вне body, на неё добавка не влияет
    const e = tall.e ||= Object.assign(document.createElement('div'), { style: 'position:fixed;top:0;height:100%;left:0;width:1px;visibility:hidden;pointer-events:none' }); if (!e.isConnected) r.append(e); const d = Math.max(screen.width, screen.height) - e.getBoundingClientRect().height; g = d > 0 && d <= 100 ? Math.round(d) : 0;
  }
  r.style.setProperty('--gap', g + 'px'); r.classList.toggle('gap', g > 0);
};
tall(); for (const e of ['resize', 'orientationchange', 'pageshow']) addEventListener(e, () => { tall(); setTimeout(tall, 400); });
const vv = window.visualViewport; if (vv) { const f = () => { const k = Math.max(0, innerHeight - vv.height - vv.offsetTop); document.documentElement.style.setProperty('--kb', (k > 80 && vv.scale < 1.05 ? k : 0) + 'px'); }; vv.addEventListener('resize', f); vv.addEventListener('scroll', f); document.addEventListener('focusout', () => setTimeout(() => { if (!/INPUT/.test(document.activeElement?.tagName)) scrollTo(0, 0); f(); }, 60)); }

// приложение провисело в фоне до завтра: подарок, скидки и задания уже новые
let day = store.day(); document.addEventListener('visibilitychange', () => { if (document.hidden || day === store.day()) return; day = store.day(); if (scr === 'home' || scr === 'shop') go(scr); });
// ---------- цикл: кадр рисуется на частоте экрана, физика всегда считается 120 раз в секунду
let last = performance.now();
function frame(n) { requestAnimationFrame(frame); if (sharing() && !game.on) { last = n; return; } step((n - last) / 1000); last = n; }
function step(dt) { dt = Math.max(0, Math.min(.25, dt)); conn?.update(dt); if (ui.avq.length && !view.pend && (!game.on || S?.phase === 'res' || game.T < -1.3)) portrait(); if (scr === 'hud' || scr === 'res') { if (game.on) { if (!conn?.stop) game.frame(dt); view.render(dt, game.k); } } else { if (S?.pre != null && conn) game.preload(S.pre); game.idle(); menuFrame(dt); view.render(dt, 4); } }
Promise.all([document.fonts.load('900 40px Rubik', '?8').catch(() => { }), initIco()]).finally(() => { go('home'); setTimeout(tuneLoad, 1500); $('#boot').classList.add('off'); setTimeout(() => $('#boot').remove(), 600); const c = new URLSearchParams(location.search).get('r'); acs.start(/^\d{4}$/.test(c || '') ? c : '').finally(() => { window.__ready = true; }); if (!new URLSearchParams(location.search).has('manual')) requestAnimationFrame(frame); });
if (!window.DEMO && 'serviceWorker' in navigator && location.protocol === 'https:') { const sw = navigator.serviceWorker, had = !!sw.controller; (async () => { do await new Promise(r => setTimeout(r, 2500)); while (game.on); /* посреди матча ничего не качаем */ return sw.register('/sw.js'); })().then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden && !game.on) r.update().catch(() => { }); })).catch(() => { }); sw.addEventListener('controllerchange', () => { if (had && scr === 'home') location.reload(); }); }
window.__g = { tune: tuneState, account, acs, game, view, ui, store, menu, get conn() { return conn; }, get S() { return S; }, get scr() { return scr; }, go, step, startSolo, solo, join, quit };
