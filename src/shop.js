// Магазин: примерка на героя, витрина дня, задания, миниатюры.
import { T, add } from './kit.js';
import { BallModel } from './chars.js';
import { $, esc } from './ui.js';
import { store, PACK, packPrice } from './store.js';
import { TRICKS } from '../shared/ask.js';
import { TRK, tico } from './tricks.js';
import { prepare } from './skins.js';
import { TABS, RAR, find } from './catalog.js';
import { sfx, buzz } from './audio.js';
const coin = '<svg class="ic ic-coin" aria-hidden="true"></svg>', DAY = { k: 'd' }, HEX = { k: 'p' };
let inv = false, last = { shop: 'd', inv: 'c' }; // inv: открыт гардероб (только своё), иначе магазин (только покупка)
let X, P, tab = 'd', sel = null, yaw = 0, drag = null, spin = 0, box = null, tt = 0, run = 0, was = 0, timer;

// ---------- миниатюры: рисует тот же рендер, что и игру, в угол холста прямо перед кадром. Второго WebGL нет
const cache = new Map(), size = () => Math.round(92 * Math.min(3, Math.max(2, devicePixelRatio || 1)));
let st = null, queue = [], ready = false;
function studio() {
  if (st) return; const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 60); s.environment = X.view.scene.environment; s.environmentIntensity = .45; s.add(new T.HemisphereLight('#fff', '#ffe2c4', 1.9)); const d = new T.DirectionalLight('#fff', 2.8); d.position.set(-3, 5, 6); s.add(d); st = { s, c, box: new T.Box3(), v: new T.Vector3(), ctr: new T.Vector3() };
  // эти два шарика держат шейдеры собранными, иначе они пересобирались бы на каждой картинке
  st.warm = [new BallModel({ c: 'robot', b: 'lava', h: 'crown' }), new BallModel({ c: 'dragon', b: 'own', h: 'none' })]; const g = new T.Group(); for (const m of st.warm) g.add(m.root); s.add(g); const go = () => { g.visible = false; ready = true; }; let p; try { p = X.view.r.compileAsync(s, c); } catch { } p?.then ? p.then(go, go) : go(); setTimeout(go, 2500);
}
function shoot(k, it, cv) {
  const { s, c, v, ctr } = st, r = X.view.r; s.environment = X.view.scene.environment; const w = cv.width, gl = r.domElement, n = Math.min(w, gl.width, gl.height), pr = r.getPixelRatio(); if (n < 32) return false;
  const m = new BallModel({ c: k === 'c' ? it.id : 'smile', b: k === 'b' ? it.id : 'own', h: k === 'h' ? it.id : 'none' }, k === 'b'); m.t = 1; if (k === 'b') m.root.rotation.x = .3; m.update(.0001, 0, 0, 0); s.add(m.root); m.root.rotation.y = k === 'b' ? .5 : .28; m.root.updateMatrixWorld(true);
  const cap = k === 'h' && it.id !== 'none' && !m.sh; let fit = 2.5; if (k !== 'b') { const b = st.box.setFromObject(cap ? m.hat : m.root); b.getSize(v); b.getCenter(ctr); if (cap) { fit = Math.max(1.9, v.x * 1.16, v.y * 1.5); ctr.y = b.max.y - fit * .46; ctr.x *= .5; } else { fit = Math.min(3.9, Math.max(2.45, v.x * 1.02, v.y * 1.06)); ctr.y -= .02; } } else ctr.set(0, 0, 0);
  const D = fit / 2 / Math.tan(12 * Math.PI / 180) + .6; c.position.set(ctr.x, ctr.y + D * .2, D); c.lookAt(ctr.x, ctr.y, 0);
  const vp = r.getViewport(new T.Vector4()), sc = r.getScissor(new T.Vector4()), ts = r.getScissorTest(), rt = r.getRenderTarget(), ca = r.getClearAlpha(); r.setRenderTarget(null); r.setClearAlpha(0); r.setViewport(0, 0, n / pr, n / pr); r.setScissor(0, 0, n / pr, n / pr); r.setScissorTest(true); r.clear(); r.render(s, c);
  const x = cv.getContext('2d'); x.clearRect(0, 0, w, w); x.drawImage(gl, 0, gl.height - n, n, n, 0, 0, w, w); if (cap) { const g = x.createLinearGradient(0, w * .7, 0, w * .98); g.addColorStop(0, 'transparent'); g.addColorStop(1, '#000'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = g; x.fillRect(0, w * .7, w, w * .3); x.globalCompositeOperation = 'source-over'; } r.setViewport(vp); r.setScissor(sc); r.setScissorTest(ts); r.setClearAlpha(ca); r.setRenderTarget(rt); m.dispose(); return true;
}
// след рисуется обычной кистью: фигурки вдоль дуги и мячик на конце
const SHAPE = {
  heart(x, r) { x.beginPath(); x.moveTo(0, r); x.bezierCurveTo(-r * 1.7, -r * .2, -r * .8, -r * 1.3, 0, -r * .4); x.bezierCurveTo(r * .8, -r * 1.3, r * 1.7, -r * .2, 0, r); x.fill(); },
  star(x, r) { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - 1.57, q = i % 2 ? r * .46 : r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); x.strokeStyle = '#c07a00'; x.lineWidth = r * .16; x.stroke(); }, conf(x, r) { x.fillRect(-r * .8, -r * .45, r * 1.6, r * .9); }, leaf(x, r) { x.beginPath(); x.moveTo(-r * 1.2, 0); x.quadraticCurveTo(0, -r * 1.1, r * 1.2, 0); x.quadraticCurveTo(0, r * 1.1, -r * 1.2, 0); x.fill(); },
  bub(x, r) { x.globalAlpha *= .8; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); x.globalAlpha = 1; x.strokeStyle = '#5bb9f2'; x.lineWidth = r * .16; x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(-r * .35, -r * .35, r * .25, 0, 7); x.fill(); }, snow(x, r) { x.strokeStyle = '#6cb7ec'; x.lineCap = 'round'; x.lineWidth = r * .3; for (let i = 0; i < 3; i++) { x.rotate(1.047); x.beginPath(); x.moveTo(-r, 0); x.lineTo(r, 0); x.stroke(); } }, spark(x, r) { x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, q = i % 2 ? r * .28 : r * 1.25; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.fill(); }
};
function trail(it, cv) {
  const x = cv.getContext('2d'), n = cv.width; x.setTransform(n / 100, 0, 0, n / 100, 0, 0); const at = t => [16 + t * 52, 80 - t * 20 - Math.sin(t * 3.14) * 26 + t * t * -8], cs = it.col; let sd = 7; const R = () => (sd = sd * 16807 % 2147483647) / 2147483647; R();
  if (cs && it.seq) { x.lineWidth = 34 / cs.length; cs.forEach((c, i) => { const o = (i - (cs.length - 1) / 2) * 34 / cs.length; for (let j = 0; j < 26; j++) { const a = at(j / 26), b = at((j + 1.3) / 26); x.globalAlpha = Math.min(1, .15 + j / 14); x.strokeStyle = c; x.beginPath(); x.moveTo(a[0] + o * .5, a[1] + o); x.lineTo(b[0] + o * .5, b[1] + o); x.stroke(); } }); x.globalAlpha = 1; }
  else if (cs) for (let i = 0; i < 20; i++) { const t = i / 20, [a, b] = at(t), w = 9 * (.5 + t * .6); x.save(); x.translate(a + (R() - .5) * w * 1.6, b + (R() - .5) * w * 2); x.rotate(it.id === 'star' || it.shape === 'heart' ? R() - .5 : R() * 6); x.globalAlpha = .4 + t * .6; x.fillStyle = cs[i % cs.length]; const q = (3 + t * 5) * (it.id === 'fire' ? 1.35 : 1); (SHAPE[it.shape || it.id] || ((x, r) => { x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); }))(x, q); x.restore(); }
  const [a, b] = at(1); x.fillStyle = '#fff'; x.strokeStyle = 'rgba(60,40,30,.18)'; x.lineWidth = 2; x.beginPath(); x.arc(a + 6, b, 17, 0, 7); x.fill(); x.stroke(); x.fillStyle = 'rgba(60,40,30,.14)'; for (const [u, v] of [[-6, -5], [2, -8], [8, -2], [-2, 2], [6, 6], [-7, 6]]) { x.beginPath(); x.arc(a + 6 + u, b + v, 1.7, 0, 7); x.fill(); }
}
function thumb(k, it) { const key = k + it.id; let c = cache.get(key); if (c) return c; c = document.createElement('canvas'); c.width = c.height = size(); cache.set(key, c); if (k === 't') { trail(it, c); c.classList.add('in'); } else queue.push([k, it, c]); return c; }
// несколько миллисекунд на кадр, видимые карточки первыми
function pump() { if (!queue.length || !st || !ready) return; const e = performance.now() + 7; do { let i = queue.findIndex(q => q[2].isConnected); if (i < 0) i = 0; const [q] = queue.splice(i, 1); if (((q[0] === 'b' || q[0] === 'c') && !prepare(q[1].id, e)) || !shoot(...q)) { queue.unshift(q); return; } q[2].classList.add('in'); } while (queue.length && performance.now() < e); }

// ---------- экран
const worn = () => tab === 'p' ? { k: 'p', id: sel?.k === 'p' ? sel.id : 'ice' } : sel || { k: tab === 'd' ? 'c' : tab, id: inv || tab === 'd' ? P.look[tab === 'd' ? 'c' : tab] : (TABS.find(t => t.k === tab).items.find(i => !store.owns(tab, i.id)) || { id: P.look[tab] }).id };
const price = (k, it) => { const c = store.price(k, it.id); return `${coin}${c}`; };
function card(k, it) {
  const own = store.owns(k, it.id), on = inv && P.look[k] === it.id, w = worn(), off = own ? 0 : store.off(k, it.id), b = document.createElement('button');
  b.className = `it r${it.rar}${on ? ' on' : own ? ' own' : P.coins < store.price(k, it.id) ? ' poor' : ''}${w.k === k && w.id === it.id ? ' sel' : ''}`; b.dataset.id = k + it.id;
  b.append(thumb(k, it)); b.insertAdjacentHTML('beforeend', `<b>${esc(it.n)}</b><em>${on ? '<svg class="ic ic-check" aria-hidden="true"></svg>Надето' : own ? inv ? 'Надеть' : 'Куплено' : `${off ? `<s>${it.price}</s>` : ''}${price(k, it)}`}</em>${off ? `<i>−${off}%</i>` : ''}`); b.onclick = () => pick(k, it); return b;
}
const left = () => { const n = new Date(), e = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), m = Math.max(1, Math.ceil((e - n) / 6e4)); return m >= 60 ? `${m / 60 | 0} ч ${m % 60} мин` : `${m} мин`; };
function tabs() { const t = $('#tabs'); t.innerHTML = ''; t.classList.toggle('inv', inv); for (const q of inv ? TABS : [DAY, ...TABS, HEX]) { const b = document.createElement('button'); if (q === DAY) { b.innerHTML = '<svg class="ic ic-tag" aria-hidden="true"></svg>'; b.setAttribute('aria-label', 'Скидки и задания'); if (store.claimable()) b.classList.add('new'); } else if (q === HEX) { b.innerHTML = tico('ice'); b.setAttribute('aria-label', 'Пакости'); } else b.textContent = q.n; if (q.k === tab) b.classList.add('on'); b.onclick = () => { sfx('tap'); tab = last[inv ? 'inv' : 'shop'] = q.k; sel = null; draw(true); }; t.append(b); } }
function draw(up) {
  const g = $('#grid'), y = up ? 0 : g.scrollTop; tabs(); g.innerHTML = ''; g.className = 'grid' + (tab === 'd' ? ' day' : '');
  if (tab === 'd') {
    const d = store.today(), sec = (h, n) => g.insertAdjacentHTML('beforeend', `<h3>${h}<span>${n}</span></h3>`);
    if (d.deal.length) { sec('Скидки дня', 'ещё ' + left()); for (const [k, id] of d.deal) g.append(card(k, find(k, id))); } sec('Задания дня', d.deal.length ? '' : 'ещё ' + left());
    for (const t of store.tasks()) { const r = document.createElement('div'); r.className = 'task' + (t.got ? ' got' : t.done ? ' done' : ''); r.innerHTML = `<div><b>${t.t}</b><u><i style="width:${t.have / t.n * 100}%"></i></u></div>`; const b = document.createElement(t.done && !t.got ? 'button' : 'span'); b.innerHTML = t.got ? '<svg class="ic ic-check" aria-hidden="true"></svg>' : t.done ? `Забрать ${coin}${t.c}` : `<small>${t.have} из ${t.n}</small>${coin}${t.c}`; if (t.done && !t.got) b.onclick = () => { const c = P.coins, n = store.claim(t.id); if (!n) { draw(); return; } sfx('coin'); buzz(15); count(c); draw(); }; r.append(b); g.append(r); }
  } else if (tab === 'p') {
    g.insertAdjacentHTML('beforeend', `<h3>Пакости<span>для «Мусабаки»</span></h3>`);
    for (const id in TRICKS) { const n = store.bag(id), b = document.createElement('button'); b.className = 'it trp' + (P.coins < packPrice(id) ? ' poor' : '') + (worn().id === id ? ' sel' : ''); b.dataset.id = 'p' + id; b.innerHTML = `${tico(id)}<b>${TRK[id][1]}</b><em>${coin}${packPrice(id)}</em>${n ? `<i>${n} шт</i>` : ''}`; b.onclick = () => { sfx('tap'); sel = { k: 'p', id }; draw(); }; g.append(b); }
    g.insertAdjacentHTML('beforeend', `<p>В пачке ${PACK} штук по цене четырёх. В игре сначала тратится запас</p>`);
  } else { // в гардеробе только своё, лучшее сверху; в магазине сначала то, чего ещё нет
    const t = TABS.find(q => q.k === tab), mine = t.items.filter(i => store.owns(tab, i.id)), rest = t.items.filter(i => !store.owns(tab, i.id)), n = `${mine.length} из ${t.items.length}`;
    if (inv) { for (const it of [...mine].reverse()) g.append(card(tab, it)); if (rest.length) { const b = document.createElement('button'); b.className = 'it more'; b.innerHTML = `<svg class="ic ic-bag" aria-hidden="true"></svg><b>Ещё ${rest.length}</b><em>В магазин</em>`; b.onclick = () => { sfx('tap'); last.shop = tab; X.go('shop'); }; g.append(b); } g.insertAdjacentHTML('beforeend', `<p>${rest.length ? 'Собрано ' + n : 'Собрано всё'}</p>`); }
    else { for (const it of rest) g.append(card(tab, it)); if (mine.length) { g.insertAdjacentHTML('beforeend', `<h3>Уже твоё<span>${n}</span></h3>`); for (const it of mine) g.append(card(tab, it)); } }
  }
  g.scrollTop = y; bar();
}
function bar() {
  if (tab === 'p') { const { id } = worn(), c = packPrice(id), n = c - P.coins, full = store.bag(id) + PACK > 99, b = $('#sBuy'); $('#sName').textContent = TRK[id][1]; $('#sRar').textContent = TRK[id][2]; $('#sRar').className = 'long'; b.disabled = full; b.className = 'btn ' + (full || n > 0 ? 'cream' : 'red'); b.innerHTML = full ? 'Хватит' : n > 0 ? `Не хватает ${coin}${n}` : `${PACK} штук ${coin}${c}`; b.onclick = () => pack(id); return; }
  const { k, id } = worn(), it = find(k, id), own = store.owns(k, it.id), c = store.price(k, it.id), off = own ? 0 : store.off(k, it.id), b = $('#sBuy'), need = c - P.coins; $('#sName').textContent = it.n; $('#sRar').textContent = RAR[it.rar]; $('#sRar').className = 'r' + it.rar;
  if (inv) { const on = P.look[k] === it.id; b.disabled = on; b.className = 'btn ' + (on ? 'cream is' : 'red'); b.innerHTML = on ? '<svg class="ic ic-check" aria-hidden="true"></svg>Надето' : 'Надеть'; b.onclick = () => pick(k, it); return; }
  if (own) { b.disabled = false; b.className = 'btn cream is'; b.innerHTML = '<svg class="ic ic-ward" aria-hidden="true"></svg>В гардероб'; b.onclick = () => { sfx('tap'); last.inv = k; X.go('inv'); }; return; }
  b.className = 'btn ' + (own ? 'cream is' : need > 0 ? 'cream' : 'red'); b.disabled = own; b.innerHTML = own ? '<svg class="ic ic-check" aria-hidden="true"></svg>Надето' : need > 0 ? `Не хватает ${coin}${need}` : `Купить ${off ? `<s>${it.price}</s>` : ''}${coin}${c}`; b.onclick = () => buy(k, it, c);
}
function pick(k, it) { sfx('tap'); if (inv) { if (P.look[k] !== it.id) { store.wear(k, it.id); buzz(12); const m = X.menu.balls[0]; if (m) m.jump = 1; X.onWear?.(); } sel = null; } else sel = { k, id: it.id }; draw(); }
// счётчик монет докручивается до нового числа
function count(from) { clearInterval(timer); const to = P.coins, t0 = performance.now(); X.ui.coins(from); timer = setInterval(() => { const q = Math.min(1, (performance.now() - t0) / 600); X.ui.coins(Math.round(from + (to - from) * (1 - (1 - q) ** 3))); if (q >= 1) clearInterval(timer); }, 33); }
function pack(id) {
  const c = P.coins, b = $('#sBuy'); if (!store.pack(id)) { sfx('no'); buzz(30); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); X.ui.note('Монеты дают за матчи и задания'); return; }
  count(c); draw(); sfx('coin'); buzz([15, 25]); X.ui.note('Готово! В «Мусабаке» лежит под кнопкой с монетой'); document.querySelector(`[data-id="p${id}"]`)?.classList.add('pop');
}
function buy(k, it, seen) {
  if (store.price(k, it.id) !== seen) { draw(); X.ui.note('Наступил новый день, скидки сменились'); return; }
  const c = P.coins, b = $('#sBuy'); if (!store.buy(k, it, seen)) { sfx('no'); buzz(30); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); X.ui.note('Монеты дают за матчи и задания'); return; }
  sel = { k, id: it.id }; count(c); draw(); sfx('coin'); setTimeout(() => sfx('sunk'), 160); buzz([15, 40, 25]); spin = 1; const m = X.menu.balls[0]; if (m) m.jump = 1; X.ui.note('Куплено! Лежит в гардеробе'); document.querySelector(`[data-id="${k + it.id}"]`)?.classList.add('pop');
  const p = m?.root.position || { x: 0, y: .8, z: 0 }, cs = [['#fff3d6', '#ffc62e'], ['#3aa0ff', '#bfe0ff', '#fff'], ['#9b6bff', '#ff8fd0', '#fff'], ['#ffc62e', '#ff5a5f', '#3aa0ff', '#5cc46a', '#fff3a8']][it.rar]; for (let i = 0; i <= it.rar; i++) setTimeout(() => X.game.fx.burst(p.x, p.y + .5, p.z, 16 + it.rar * 6, cs, { flat: 1, s: .075, up: 4.2, v: 1.7, g: 7, l: 1.4 }), i * 170);
}
// тумба под героем
const STAND = .34; let pod; function stand() { if (pod) { pod.parent !== X.menu.g && X.menu.g.add(pod); return; } pod = new T.Group(); const m = c => new T.MeshStandardMaterial({ color: c, roughness: .7 }); add(pod, new T.CylinderGeometry(.8, .86, .26, 40), m('#ff5a5f'), 0, .13, 0); add(pod, new T.CylinderGeometry(.74, .8, .08, 40), m('#fff6e2'), 0, .3, 0); add(pod, new T.CylinderGeometry(.88, .91, .07, 40), m('#ffc62e'), 0, .035, 0); pod.position.set(0, .18, .35); X.menu.g.add(pod); }
const measure = () => { const r = $('#stage').getBoundingClientRect(); box = r.height > 10 ? r : null; };

export function initShop(ctx) {
  X = ctx; P = store.p; const s = $('#stage'); s.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: yaw }; try { s.setPointerCapture(e.pointerId); } catch { } }); s.addEventListener('pointermove', e => { if (drag?.id === e.pointerId) yaw = drag.y + (e.clientX - drag.x) * .012; }); for (const n of ['pointerup', 'pointercancel']) s.addEventListener(n, () => drag = null); addEventListener('resize', () => { box = null; });
  return {
    // Случайный образ из того, что куплено
    dice() { for (const t of TABS) { const a = P.own[t.k].filter(id => t.k !== 'h' && t.k !== 't' || P.own[t.k].length < 3 || id !== 'none'); store.wear(t.k, a[Math.floor(Math.random() * a.length)]); } sel = null; spin = 1; const m = X.menu.balls[0]; if (m) m.jump = 1; sfx('luck'); draw(); X.onWear?.(); },
    open(i) { inv = !!i; tab = last[inv ? 'inv' : 'shop']; $('#shop').classList.toggle('ward', inv); $('#shT').textContent = inv ? 'Гардероб' : 'Магазин'; stand(); pod.visible = true; sel = null; yaw = 0; spin = 0; box = null; studio(); draw(true); for (const t of TABS) for (const i of t.items) if (!inv || store.owns(t.k, i.id)) thumb(t.k, i); },
    close() { if (pod) pod.visible = false; box = null; },
    look: () => sel && sel.k !== 'p' && find(sel.k, sel.id).id === sel.id ? { ...P.look, [sel.k]: sel.id } : P.look,
    // герой встаёт ровно в пустое место над карточками на любом экране
    cam(v) { if (!box) measure(); if (!box) return; const f = 2 * Math.tan(v.fov * Math.PI / 360), A = .44, sa = Math.sin(A), ca = Math.cos(A), D = Math.min(22, Math.max(2.75 * v.h / (Math.max(110, box.height) * f), 2.9 * v.h / (Math.max(120, box.width) * f))), H = D * f, ox = -((box.left + box.width / 2) / v.w - .5) * H * v.w / v.h, oy = -(.5 - (box.top + box.height / 2) / v.h) * H, y = 1.2 + oy * ca, z = .35 - oy * sa; v.aim([ox, y + D * sa, z + D * ca], [ox, y, z]); },
    frame(dt, b) {
      if (!b) return; pump(); stand(); b.root.position.y += STAND; tt += dt; const it = find('t', this.look().t), go = (tab === 't' || sel?.k === 't') && it.col; if (!drag) yaw *= Math.exp(-dt * 1.6); spin = Math.max(0, spin - dt * 1.3);
      // на вкладке следов герой бежит на месте, а след летит назад
      run += ((go ? 1 : 0) - run) * Math.min(1, dt * 6); b.root.rotation.y = (Math.sin(tt * .9) * .35 + yaw + (1 - (1 - spin) ** 3) * -6.283) * (1 - run) + .35 * run; if (run > .01) { const w = b.lx; b.update(0, dt * 7 * run, 0, 0); b.lx = w + (run * .75 - w) * Math.min(1, dt * 9); b.root.position.y += Math.abs(Math.sin(tt * 9)) * .07 * run; }
      if (go) { was += dt * 46; while (was > 1) { was--; const c = it.col, q = it.seq ? Math.floor(tt * 11) : Math.floor(Math.random() * 99); X.game.fx.emit(-.35 + Math.random() * .3, b.root.position.y - .15 + (Math.random() - .5) * .7, .2 + (Math.random() - .5) * .5, { col: c[q % c.length], s: (.09 + Math.random() * .1) * (it.s || 1), l: .7 + Math.random() * .5, vx: -1.9 - Math.random() * .7, vy: it.vy ?? .15, flat: it.flat }); } }
    }
  };
}
