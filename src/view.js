// Рендер: камера, свет, качество. Сам подстраивается под мощность устройства и частоту экрана.
import { T, gfx } from './kit.js';
import { THEME } from './world.js';
import { LITE, STILL, stillShadows, prime } from './lite.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
// уровни: [максимальный pixelRatio, свечение, карта теней]
const Q = LITE ? [[1, 0, 1024], [1.5, 0, 1024], [2, 0, 1024], [2, 1, 1024]] : [[1, 0, 1024], [1.5, 0, 1024], [2, 0, 2048], [2, 1, 2048]];
// ступени автокачества: [уровень, доля от полного pixelRatio]. Чёткость падает небольшими шагами, это почти незаметно.
// Телефон и планшет сразу начинают с лёгкой ступени: гладко с первого кадра, а чёткость добавляется потом, между лунками.
const AUTO = LITE ? [[2, 1], [2, .86], [1, .74], [1, .62], [0, .52]] : [[3, 1], [2, 1], [2, .85], [1, .74], [1, .62], [0, .52]], LAST = AUTO.length - 1, NICE = LITE ? 2 : 3, WIN = LITE ? 40 : 60, KEY = LITE ? 'lunkaq3' : 'lunkaq';
const WEAK = /Mali-(T|G31|G5\d|G68)|Adreno \(TM\) ([3-5]\d\d|6[01]\d)|PowerVR|SwiftShader|llvmpipe/i;
const MANUAL = typeof location !== 'undefined' && /[?&]manual/.test(location.search); // снимкам экрана нужен каждый кадр
export class View {
  constructor(canvas, q = 'auto') {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); const r = this.r; r.debug.checkShaderErrors = false; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.ACESFilmicToneMapping;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(35, 1, 1, 220); this.cam.layers.enable(STILL); this.scene.add(this.cam); this.still = stillShadows(r); this.environment();
    this.sun = new T.DirectionalLight('#fff', 3); this.sun.castShadow = true; this.sun.shadow.bias = -.0005; this.sun.shadow.normalBias = .035; this.sun.shadow.radius = 4; this.scene.add(this.sun, this.sun.target); this.hemi = new T.HemisphereLight('#fff', '#fff', 1); this.scene.add(this.hemi);
    this.skyC = document.createElement('canvas'); this.skyC.width = 4; this.skyC.height = 256; this.skyT = new T.CanvasTexture(this.skyC); this.skyT.colorSpace = T.SRGBColorSpace; this.sky = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: this.skyT, depthWrite: false })); this.sky.renderOrder = -10; this.sky.frustumCulled = false; this.cam.add(this.sky); this.sky.position.z = -200;
    this.cp = new T.Vector3(0, 12, 12); this.ct = new T.Vector3(); this.tp = this.cp.clone(); this.tt = this.ct.clone(); this.vp = new T.Vector3(); this.vt = new T.Vector3(); this.kk = 5; this.fov = 35; this.tmp = new T.Vector3(); this.nd = new T.Vector2();
    this.ft = new Float32Array(WIN); this.fn = 0; this.skip = 30; this.fc = 0; this.auto = q === 'auto'; this.stp = this.auto ? this.firstStep() : 0; this.level = this.auto ? AUTO[this.stp][0] : +q; this.resetAuto();
    this.theme('meadow'); this.apply(); this.resize(); this.meterInit();
    // Размер меняем в начале следующего кадра: холст очищается и тут же рисуется заново, без пустого кадра
    const dirty = () => { this.dirty = true; }; addEventListener('resize', dirty); if (window.ResizeObserver) new ResizeObserver(() => { const cv = this.r.domElement; if (cv.clientWidth !== this.w || cv.clientHeight !== this.h) dirty(); }).observe(canvas); window.visualViewport?.addEventListener('resize', dirty); addEventListener('orientationchange', () => { dirty(); setTimeout(dirty, 300); });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; clearTimeout(this.lt); this.lt = setTimeout(() => { if (this.lost && !document.hidden) location.reload(); }, 5000); });
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(this.lt); this.lost = false; this.still.lost(); this.environment(); this.apply(); this.resize(); this.settle(); });
    document.addEventListener('visibilitychange', () => { this.settle(); if (!document.hidden && this.lost) { clearTimeout(this.lt); this.lt = setTimeout(() => { if (this.lost) location.reload(); }, 3000); } });
  }
  environment() { const pm = new T.PMREMGenerator(this.r), rm = new RoomEnvironment(), old = this.env; this.env = pm.fromScene(rm, .04); this.scene.environment = this.env.texture; rm.dispose?.(); pm.dispose(); old?.dispose(); }
  // ---- качество
  firstStep() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Date.now() - s.at < 5 * 864e5 && AUTO[s.s]) return s.s; } catch { }
    if (LITE) return 1;
    try { const gl = this.r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); if (x && WEAK.test(gl.getParameter(x.UNMASKED_RENDERER_WEBGL))) return 2; } catch { } return 0;
  }
  resetAuto() { this.thirty = this.cut = false; this.base = 0; this.bad = this.good = 0; this.hz = 60; this.hzn = 0; this.cap = false; this.sys = 0; this.trial = this.wait = null; this.hold = 0; this.worst = -1; this.fn = 0; }
  // После загрузки лунки или возврата на вкладку первые кадры не показательны
  settle(n = 45) { this.skip = n; this.fn = 0; }
  setQuality(q) { this.auto = q === 'auto'; this.stp = this.auto ? this.firstStep() : 0; this.level = this.auto ? AUTO[this.stp][0] : +q; this.resetAuto(); this.apply(); this.resize(); }
  ratio(s = this.stp) { const d = devicePixelRatio || 1; return this.auto ? Math.max(Math.min(d, .8), Math.min(d, 2) * AUTO[s][1] * (this.fx !== undefined && Q[this.fx][1] && !Q[AUTO[s][0]][1] ? .82 : 1)) : Math.min(d, Q[this.level][0]); }
  // Пока мячи катятся, чёткость не трогаем: смена размера холста посреди удара видна как рывок. calm ставит игра.
  // Свечение и размер теней посреди лунки не меняем вовсе (hot): от этого заново собираются все шейдеры, а это заметная остановка.
  // До конца лунки помогает одна чёткость, остальное переключит commit между лунками.
  setStep(s) { if (this.calm === false) { this.wait = s; return; } this.stp = s; this.level = AUTO[s][0]; if (!this.hot) this.commit(); this.resize(); this.settle(24); }
  commit() { const a = Q[this.fx], b = Q[this.level]; if (this.fx === this.level) return; if (a[1] !== b[1] || a[2] !== b[2]) this.apply(); this.fx = this.level; this.resize(); }
  remember() { try { localStorage.setItem(KEY, JSON.stringify({ s: this.stp, at: Date.now() })); } catch { } }
  // Решение принимается по медиане 60 кадров и только если плохо два окна подряд: один рывок ничего не меняет.
  adapt(dt) {
    if (LITE) return this.adaptLite(dt); if (!this.auto) return; if (this.wait != null) { if (this.calm !== false) { const s = this.wait; this.wait = null; this.setStep(s); } return; } if (dt <= 0 || dt > .12) return; if (this.skip > 0) { this.skip--; return; }
    this.ft[this.fn++] = dt; if (this.fn < WIN) return; this.fn = 0; this.ft.sort(); const med = this.ft[WIN >> 1], fast = this.ft[WIN >> 2];
    const hz = fast < .0096 ? 120 : fast < .0128 ? 90 : 60; if (hz > this.hz && !this.cap && ++this.hzn > 1) this.hz = hz; // частота экрана: по быстрым кадрам двух окон
    if (this.hold > 0) { this.hold--; return; } if (med < this.sys * 1.1) return; // эту частоту держит сама система, качество ни при чём
    const hard = med > 1 / 50, soft = !hard && this.hz > 60 && med > 1.35 / this.hz, lim = hard ? LAST : NICE;
    if (hard || soft) {
      this.good = 0; if (++this.bad < 2 && med < 1 / 28) return; this.bad = 0; this.trial ||= { from: this.stp, med }; this.worst = Math.max(this.worst, this.stp);
      // Ровные 30 кадров: скорее всего энергосбережение. Проверяем одним прыжком вниз, а не пятью ступенями
      if (this.stp < NICE && !this.trial.probe && Math.abs(med - 1 / 30) < .0012 && Math.abs(fast - med) < .0015) { this.trial.probe = true; this.setStep(LAST); return; }
      let s = this.stp + 1; while (s < lim && this.same(s, this.stp)) s++; if (med > 1 / 28 && s < lim) s++;
      if (s <= lim) { this.setStep(s); return; }
      // Дошли до предела, а быстрее не стало: частоту держит система (режим энергосбережения), красоту возвращаем
      if (med > this.trial.med * .92) { const f = this.trial.from; if (f !== this.stp) this.setStep(f); this.hold = 10; if (hard) this.sys = med; if (soft) { this.cap = true; this.hz = 60; } } else { this.remember(); this.hold = 20; } this.trial = null;
    } else {
      this.bad = 0; if (this.trial) { const p = this.trial.probe && this.stp === LAST; this.trial = null; if (p) { this.setStep(NICE); return; } this.remember(); }
      // Начали осторожно, а запас есть: пробуем на ступень лучше. Свечение посреди игры не включаем.
      if (++this.good >= 8 && this.stp > 1 && this.stp - 1 > this.worst) { this.good = 0; let s = this.stp - 1; while (s > 1 && this.same(s, this.stp) && s - 1 > this.worst) s--; this.setStep(s); this.remember(); }
    }
  }
  // Телефоны: вниз быстро и без проб туда-сюда, вверх только между лунками (climb)
  adaptLite(dt) {
    if (!this.auto) return; if (this.wait != null) { if (this.calm !== false) { const s = this.wait; this.wait = null; this.setStep(s); } return; } if (dt <= 0 || dt > .12) return; if (this.skip > 0) { this.skip--; return; }
    this.ft[this.fn++] = dt; if (this.fn < WIN) return; this.fn = 0; this.ft.sort(); const med = this.ft[WIN >> 1], even = this.ft[WIN * .8 | 0] - this.ft[WIN * .2 | 0] < .004;
    if (med < 1 / 50) { this.bad = 0; this.good++; this.thirty = false; if (this.cut) { this.cut = false; this.remember(); } return; }
    this.good = 0; if (med < this.sys * 1.12) return; // столько кадров даёт сама система (энергосбережение), картинка ни при чём
    // Ровные 30: энергосбережение или не тянет видеокарта. Один раз делаем легче и больше не дёргаем
    if (even && Math.abs(med - 1 / 30) < .002) { if (this.thirty || this.stp >= NICE) { this.sys = med; return; } this.thirty = true; this.setStep(NICE); this.remember(); return; }
    if (++this.bad < 2 && med < 1 / 28) return; this.bad = 0; this.worst = Math.max(this.worst, this.stp); if (this.cut && med > this.base * .93 || this.stp >= LAST) { this.sys = med; return; } this.cut = true; this.base = med; this.setStep(this.stp + 1);
  }
  climb() { if (LITE && this.auto && this.good >= 12 && this.stp > 0 && this.stp - 1 > this.worst) { this.good = 0; this.stp--; this.level = AUTO[this.stp][0]; this.remember(); this.resize(); } }
  same(a, b) { return AUTO[a][0] === AUTO[b][0] && Math.abs(this.ratio(a) - this.ratio(b)) < .02; }
  apply() {
    this.fx = this.level; const [, bl, sm] = Q[this.level], r = this.r; if (this.sun.shadow.mapSize.x !== sm || this.lost === false) { this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.still.reset();
    if (this.comp) { for (const p of this.comp.passes) p.dispose?.(); this.comp.dispose(); this.comp = this.bp = null; }
    if (bl) { const c = new EffectComposer(r, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })); c.addPass(new RenderPass(this.scene, this.cam)); this.bp = new UnrealBloomPass(new T.Vector2(128, 128), this.th.bloom, .55, .92); c.addPass(this.bp); c.addPass(new OutputPass()); this.comp = c; }
  }
  // Размер берём у самого холста: в Safari с панелями innerHeight с ним не совпадает, и картинка вытягивалась
  resize() { const cv = this.r.domElement, w = cv.clientWidth || innerWidth || 1, h = cv.clientHeight || innerHeight || 1; this.dirty = false; this.w = w; this.h = h; const pr = this.ratio(); this.r.setPixelRatio(pr); this.r.setSize(w, h, false); if (this.comp) { this.comp.setPixelRatio(pr); this.comp.setSize(w, h); this.bp.setSize(w * pr / 2, h * pr / 2); } this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  theme(id) { const t = this.th = THEME[id], x = this.skyC.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); t.sky.forEach((c, i) => g.addColorStop(i / (t.sky.length - 1), c)); x.fillStyle = g; x.fillRect(0, 0, 4, 256); this.skyT.needsUpdate = true; this.sun.color.set(t.sun[0]); this.sun.intensity = t.sun[1]; this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2]; this.scene.environmentIntensity = t.env; if (this.bp) this.bp.strength = t.bloom; }
  // свет накрывает прямоугольник карты
  light(box) { const [a, b, c, d] = box, cx = (a + c) / 2, cy = (b + d) / 2, r = Math.hypot(c - a, d - b) / 2 + 3; this.sun.target.position.set(cx, 0, -cy); this.sun.position.set(cx - r * .62, r * 1.15, -cy + r * .5); const k = this.sun.shadow.camera; k.left = k.bottom = -r; k.right = k.top = r; k.near = .1; k.far = r * 3.4; k.updateProjectionMatrix(); this.sun.shadow.needsUpdate = true; this.still.reset(); }
  // Шейдеры новой лунки собираются сразу при загрузке, а не посреди первых кадров
  warm() { if (this.lost) return; this.climb(); this.commit(); this.still.reset(); this.first = { root: null }; this.hot = true; const r = this.r, old = r.getRenderTarget(); if (this.comp) r.setRenderTarget(this.comp.readBuffer); try { r.compile(this.scene, this.cam); } finally { r.setRenderTarget(old); } this.keep(); this.settle(); this.pend = performance.now(); }
  // Следующая лунка: шейдеры и картинки уходят на видеокарту заранее, пока открыта таблица
  ahead(root) { if (this.lost) return; const f = this.fx; this.commit(); const r = this.r, old = r.getRenderTarget(); if (this.comp) r.setRenderTarget(this.comp.readBuffer); try { if (f !== this.fx) r.compile(this.scene, this.cam); r.compile(root, this.cam, this.scene); } finally { r.setRenderTarget(old); } this.first = { root }; root.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) if (m.map) r.initTexture(m.map); }); this.keep(); this.settle(); this.pend = performance.now(); }
  // Готовые шейдеры не выбрасываются вместе со старой лункой: иначе каждая лунка начиналась бы с пересборки
  keep() { const l = this.r.info.programs; if (l) for (let i = 0; i < l.length; i++) if (!l[i].kept) { l[i].kept = true; l[i].usedTimes++; } }
  aim(p, t, snap) { this.tp.set(p[0], p[1], p[2]); this.tt.set(t[0], t[1], t[2]); if (snap) { this.cp.copy(this.tp); this.ct.copy(this.tt); this.vp.set(0, 0, 0); this.vt.set(0, 0, 0); } }
  // Камера на пружине без колебаний: точное решение, поэтому движение одинаковое при любой частоте кадров и без рывков скорости.
  move(dt, k = 5) {
    this.kk += (k - this.kk) * (1 - Math.exp(-dt * 5)); const w = this.kk * 2 * Math.min(1, Math.sqrt(5 / Math.max(.1, this.ct.distanceTo(this.tt)))), e = Math.exp(-w * dt); /* через всю карту едем мягче */ this.spring(this.cp, this.tp, this.vp, w, e, dt); this.spring(this.ct, this.tt, this.vt, w, e, dt);
    const c = this.cam; c.position.copy(this.cp); c.lookAt(this.ct); c.fov = this.fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.moved = true;
  }
  spring(p, t, v, w, e, dt) { for (let i = 0; i < 3; i++) { const a = i ? i > 1 ? 'z' : 'y' : 'x', d = p[a] - t[a], q = (v[a] + w * d) * dt; p[a] = t[a] + (d + q) * e; v[a] = (v[a] - w * q) * e; } }
  // Видеокарта собирает шейдеры в стороне. Пока не готово, держим прошлый кадр, а отсчёт и кнопки живут; рисовать раньше значило бы замереть
  building() { if (!this.pend) return false; if (performance.now() - this.pend < 1500 && !MANUAL) for (const p of this.r.info.programs) if (p.isReady && !p.isReady()) return true; this.pend = 0; this.prime(); this.settle(); return false; }
  // Кубические облики героев готовы: отправляем их на видеокарту сейчас, а не в миг, когда прилетит «Куб»
  upload(roots) { const g = new T.Group(); for (const r of roots) r.traverse(o => { if (o.isMesh && o.userData.cube) { const m = new T.Mesh(o.userData.cube, o.material); m.castShadow = o.castShadow; m.scale.setScalar(.01); g.add(m); } }); if (!this.r || !g.children.length || this.lost) return; this.scene.add(g); try { prime(this.r, this.scene, this.cam, this.comp?.readBuffer); } finally { g.removeFromParent(); } }
  prime() { const f = this.first; this.first = null; if (!f || !this.cam) return; if (f.root) this.scene.add(f.root); try { prime(this.r, this.scene, this.cam, this.comp?.readBuffer); } finally { f.root?.removeFromParent(); } this.keep(); }
  render(dt, k = 5) {
    if (this.lost || document.hidden || this.building()) return; if (!this.moved) this.move(dt, k); this.moved = false;
    this.adapt(dt); if (!this.hot && this.fx !== this.level) this.commit(); if (this.dirty) this.resize(); if (this.meter) this.count(dt);
    const c = this.cam, h = 2 * 200 * Math.tan(c.fov * Math.PI / 360) * 1.02; this.sky.scale.set(h * c.aspect, h, 1);
    gfx.linear = !!this.comp && !this.flat; if (gfx.linear) this.comp.render(dt); else this.r.render(this.scene, c);
    if ((this.kc = (this.kc || 0) + 1) % 30 === 0) this.keep();
  }
  // Скрытый счётчик: долгое нажатие на строку «Графика» в настройках. Показывает кадры в секунду, худший кадр за 3 секунды и уровень
  meterInit() {
    let t = 0; const row = e => e.target.closest?.('.fld')?.querySelector('#qual'), off = () => clearTimeout(t); try { if (localStorage.lunkaFps) this.toggle(true); } catch { }
    document.addEventListener('pointerdown', e => { off(); if (row(e)) t = setTimeout(() => this.toggle(!this.meter), 900); }, true); for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, off, true);
  }
  toggle(on) {
    try { if (on) localStorage.lunkaFps = 1; else delete localStorage.lunkaFps; } catch { } if (!on) { this.meter?.remove(); this.meter = null; return; }
    const e = this.meter = document.createElement('div'); e.id = 'fps'; e.style.cssText = 'position:fixed;left:calc(env(safe-area-inset-left,0px) + 6px);bottom:calc(env(safe-area-inset-bottom,0px) + 2px);z-index:50;pointer-events:none;font:700 11px/1.3 monospace;color:#fff;background:rgba(0,0,0,.62);padding:2px 6px;border-radius:6px;will-change:transform'; e.textContent = '...'; document.body.append(e); this.m = { n: 0, t: 0, w: 0, l: [0, 0, 0, 0, 0, 0] };
  }
  count(dt) { const m = this.m; m.n++; m.t += dt; if (dt > m.w) m.w = dt; if (m.t < .5) return; m.l.shift(); m.l.push(m.w); const c = this.r.domElement; this.meter.textContent = `${Math.round(m.n / m.t)} к/с, худший ${Math.round(Math.max(...m.l) * 1000)} мс, ${this.auto ? 'авто ' + (AUTO.length - this.stp) + '/' + AUTO.length : 'уровень ' + this.level}${this.comp ? '+' : ''}, ${c.width}x${c.height}`; m.n = m.t = m.w = 0; }
  project(x, y, z) { const v = this.tmp.set(x, y, z).project(this.cam); return [(v.x + 1) * this.w / 2, (1 - v.y) * this.h / 2, v.z < 1]; }
  ground(px, py, y = .2) { const r = this.rc ||= new T.Raycaster(); r.setFromCamera(this.nd.set(px / this.w * 2 - 1, 1 - py / this.h * 2), this.cam); const o = r.ray.origin, d = r.ray.direction, k = (y - o.y) / d.y; return [o.x + d.x * k, -(o.z + d.z * k)]; }
}
