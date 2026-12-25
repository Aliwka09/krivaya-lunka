// Герои и шапки 1.1. Помощники лепки приходят из chars.js, расцветка шерсти рисуется в skins.js.
import { T, M, add } from './kit.js';
import { coat, coatTex } from './skins.js';
const PI = Math.PI, { sin, cos, abs, max, min, sqrt } = Math, V = (x, y, z) => new T.Vector3(x, y, z);
const CROWN = V(0, .913, .408); // куда смотрит макушка в осях лица
const FUR = () => M('#fff', { vertexColors: true, roughness: .85 }), RGB = new Map(), rgb = c => { let q = RGB.get(c); if (!q) RGB.set(c, q = new T.Color(c)); return q; };

// ---------- шёрстка слоями: несколько оболочек вокруг шара одной сеткой, волоски вырезает альфа-карта. Один вызов отрисовки, сортировка не нужна
let HAIR, BLANK; const keep = t => { t.userData = { keep: true }; return t; };
// карта высоты волосков: в каждой точке, до какого слоя дорастает шерстинка
function hair() {
  if (HAIR) return HAIR; const n = 128, m = 26, d = new Uint8Array(n * n * 4), r = Array.from({ length: m * m * 3 }, (_, i) => (sin(i * 127.1 + 3) * 43758.5453 % 1 + 1) % 1), q = n / m;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let h = 0; const i = x / q | 0, j = y / q | 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = i + a, e = j + b, k = ((e + m) % m * m + (c + m) % m) * 3, u = (c + .5 + (r[k] - .5) * .8) * q - x, v = (e + .5 + (r[k + 1] - .5) * .8) * q - y, w = (u * u + v * v) / (q * q * .8), clump = .86 + .14 * sin(c * 1.1) * cos(e * .9 + c * .4); h = max(h, (.6 + .4 * r[k + 2]) * clump * (1 - w)); } d.set([h * 255, h * 255, h * 255, 255], (y * n + x) * 4); }
  HAIR = keep(new T.DataTexture(d, n, n)); HAIR.wrapS = HAIR.wrapT = T.MirroredRepeatWrapping; HAIR.magFilter = HAIR.minFilter = T.LinearFilter; HAIR.channel = 1; HAIR.needsUpdate = true; BLANK = keep(new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)); BLANK.needsUpdate = true; return HAIR;
}
// size(d): длина 0..1.5; own: брать расцветку с рисунка; col(d) цвет по точкам; root: насколько темнее у корней
function fur(g, size, { len = .15, own, col, c = '#fff', root = .24, N = 5, m = 3, flow = DOWN, r0 = 1.004 } = {}, NN) {
  if (NN) N = NN;   const P = [], Q = [], U = [], U1 = [], C = [], I = [], k1 = m + 1, tan = Math.tan, wh = rgb('#fff');
  // точки на гранях куба; четвертинки не дают развёртке порваться на шве
  const F = []; for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) for (const qa of [-1, 0]) for (const qb of [-1, 0]) { const mk = (a, b) => { const v = [0, 0, 0]; v[ax] = sg; v[(ax + 1) % 3] = tan(a * PI / 4) * sg; v[(ax + 2) % 3] = tan(b * PI / 4); return V(...v).normalize(); }, mid = mk(qa + .5, qb + .5), um = Math.atan2(mid.z, -mid.x) / 2 / PI, pt = []; for (let i = 0; i <= m; i++) for (let j = 0; j <= m; j++) { const a = qa + i / m, b = qb + j / m, d = mk(a, b); let u = Math.hypot(d.x, d.z) < 1e-4 ? um : Math.atan2(d.z, -d.x) / 2 / PI; u += Math.round(um - u); const t = flow(d); t.addScaledVector(d, -t.dot(d)); if (t.lengthSq() > .01) t.normalize(); const s = size(d); pt.push({ d, t, s, u, v: 1 - Math.acos(max(-1, min(1, d.y))) / PI, a, b, c: col ? rgb(col(d)) : rgb(c) }); } F.push(pt); }
  for (let l = 1; l <= N; l++) { const h = l / N, br = 1 - root * (1 - h) ** 1.3; for (const pt of F) { const b0 = P.length / 3; for (const { d, t, s, u, v, a, b, c: k } of pt) { const q = d.clone().addScaledVector(t, h * h * len * s * .75).normalize(), r = r0 + len * h * max(s, .02); P.push(q.x * r, q.y * r, q.z * r); Q.push(d.x, d.y, d.z); U.push(u, v); U1.push(a * .5 + .5, b * .5 + .5); C.push(k.r * br, k.g * br, k.b * br, s < .06 ? 0 : .5 / (h * (s < .5 ? 1.5 - s : 1))); } for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const e = i * k1 + j, f = [e, e + k1, e + 1, e + k1 + 1]; if (!f.some(z => pt[z].s > .06)) continue; I.push(b0 + f[0], b0 + f[1], b0 + f[2], b0 + f[2], b0 + f[1], b0 + f[3]); } } }
  const o = new T.BufferGeometry(); for (const [a, d, n] of [['position', P, 3], ['normal', Q, 3], ['color', C, 4], ['uv', U, 2], ['uv1', U1, 2]]) o.setAttribute(a, new T.Float32BufferAttribute(d, n)); o.setIndex(I);
  const ct = own && coatTex(own), h = hair(), M1 = new T.MeshStandardMaterial({ map: ct ? ct.t : BLANK, alphaMap: h, alphaTest: .5, vertexColors: true, roughness: .9 }); if (ct) M1.userData.free = ct.free;
  const x = add(g, o, M1); x.userData.live = true; x.castShadow = false; return x;
}
const ss = (a, b, v) => { v = max(0, min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
// длина шёрстки: на мордочке её нет, к щекам и макушке пышнее, под шапкой пропадает
const coatLen = (hat, own, { fx = .74, up = .5, lo = -.5, cheek = .15 } = {}) => d => {
  const e = d.z < 0 ? 9 : Math.hypot(d.x / fx, (d.y - (up + lo) / 2) / ((up - lo) / 2)), f = ss(.98, 1.35, e), ck = cheek * ss(.45, .1, Math.hypot(abs(d.x) - .82, d.y + .3, max(0, abs(d.z - .3) - .2)));
  return f * (1 + ck) * (hat === 2 ? .3 : 1) * (hat ? 1 - ss(.5, .66, d.dot(CROWN)) : 1) * (own ? 1 - .5 * ss(-.75, -1, d.y) : ss(.0, .3, d.y));
};

// ---------- мех: мягкие прядки одной сеткой. it: { p: корень, n: наружу, t: куда зачёсан, s: размер, c: цвет }
// Нормали почти как у шара, поэтому внутри круга мех гладкий, а по краю видны клочки
function locks(g, items, { len = .2, w = .085, lift = .5, c = '#fff', tip, soft = 3, mat } = {}) {
  const P = [], N = [], C = [], I = [], b = V(), q = V(), m = V();
  const vert = (n, o, col) => { P.push(q.x, q.y, q.z); m.copy(n).multiplyScalar(soft).add(o).normalize(); N.push(m.x, m.y, m.z); C.push(col.r, col.g, col.b); };
  for (const { p, n, t, s = 1, c: ic } of items) {
    const L = len * s, w0 = w * s, a = rgb(ic || c), z = tip ? rgb(tip) : a, k = P.length / 3; b.crossVectors(n, t);
    for (const [u, h, ww, col] of [[-.12, -.03, 1, a], [.5, .4, .72, a]]) for (const [x, y] of [[1, 0], [0, .55], [-1, 0], [0, -.4]]) { q.copy(p).addScaledVector(t, L * u).addScaledVector(n, L * lift * h + w0 * ww * y).addScaledVector(b, w0 * ww * x); vert(n, V().copy(b).multiplyScalar(x).addScaledVector(n, y), col); }
    q.copy(p).addScaledVector(t, L).addScaledVector(n, L * lift); vert(n, t, z);
    for (let j = 0; j < 4; j++) { const e = (j + 1) % 4; I.push(k + j, k + e, k + 4 + j, k + e, k + 4 + e, k + 4 + j, k + 4 + j, k + 4 + e, k + 8); }
  }
  const o = new T.BufferGeometry(); for (const [a, d] of [['position', P], ['normal', N], ['color', C]]) o.setAttribute(a, new T.Float32BufferAttribute(d, 3)); o.setIndex(I); return add(g, o, mat || FUR());
}
// прядки по шару: keep(d) размер (0 нет), flow куда зачёсаны, col(d) цвет
const DOWN = d => V(d.x * .5, -.6, -.45);
function pelt(n, keep, { flow = DOWN, col, r = 1, seed = 3 } = {}) {
  const out = []; let q = seed; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) rnd();
  for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, k = sqrt(1 - y * y), a = i * 2.39996 + rnd() * .3, d = V(cos(a) * k, y, sin(a) * k), s = keep(d) * (.8 + rnd() * .4); if (s < .05) continue; const t = flow(d); t.x += (rnd() - .5) * .22; t.addScaledVector(d, -t.dot(d)).normalize(); out.push({ p: d.clone().multiplyScalar(r), n: d, t, s, c: col?.(d) }); }
  return out;
}
// прядки по кольцу (опушка шапки)
const band = (n, r, y, { s = 1, slope = .3, dir = -1, c } = {}) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, d = V(sin(a), slope, cos(a)).normalize(), t = V(0, dir, 0).addScaledVector(d, -dir * d.y).normalize(); return { p: V(sin(a) * r, y + (i % 2) * .03, cos(a) * r), n: d, t, s: s * (.85 + (i * 7 % 5) * .075), c }; });

export function more({ up, turn, both, ear, round, horn, tube, patch, put, line, eye, nose, cheeks, smile, catm, leaf, S, O, W, G, L, at, dome, cyl, hoop, brim, gold, star5, zig }) {
  const curve = p => new T.CatmullRomCurve3(p);
  // пушистый хвост: толстая трубка с полосками и прядками к кончику
  function tail(g, pts, R, col, n = 16, ring = 18) {
    const c = curve(pts), F = c.computeFrenetFrames(ring), P = [], N = [], C = [], I = [], m = 10; const rr = q => R * (.55 + .6 * sin(PI * min(1, q * .75 + .12))) * (q > .85 ? sqrt(max(0, 1 - ((q - .85) / .15) ** 2)) : 1);
    for (let i = 0; i <= ring; i++) { const q = i / ring, p = c.getPointAt(q), k = rgb(col(q)); for (let j = 0; j < m; j++) { const a = j / m * 2 * PI, d = F.normals[i].clone().multiplyScalar(cos(a)).addScaledVector(F.binormals[i], sin(a)); P.push(p.x + d.x * rr(q), p.y + d.y * rr(q), p.z + d.z * rr(q)); if (q > .93) d.add(F.tangents[i]).normalize(); N.push(d.x, d.y, d.z); C.push(k.r, k.g, k.b); if (i) { const a0 = (i - 1) * m + j, a1 = (i - 1) * m + (j + 1) % m; I.push(a0, a1, a0 + m, a1, a1 + m, a0 + m); } } }
    const o = new T.BufferGeometry(); for (const [a, d] of [['position', P], ['normal', N], ['color', C]]) o.setAttribute(a, new T.Float32BufferAttribute(d, 3)); o.setIndex(I); add(g, o, FUR());
    locks(g, Array.from({ length: n }, (_, i) => { const q = .12 + .8 * (i + .5) / n, k = Math.round(q * ring), a = i * 2.4, d = F.normals[k].clone().multiplyScalar(cos(a)).addScaledVector(F.binormals[k], sin(a)); return { p: c.getPointAt(q).addScaledVector(d, rr(q) * .93), n: d, t: F.tangents[k].clone(), c: col(q) }; }), { len: R * .62, w: R * .33, lift: .16 });
  }
  // большие «детские» глаза: низко, широко, с двумя бликами
  const cap = (r, a, n = 20, m = 5) => new T.SphereGeometry(r, n, m, 0, 2 * PI, 0, a).rotateX(PI / 2);
  // радужка светлеет книзу, как на свету
  const shade = (g, a, b, r) => { const p = g.attributes.position, c = [], A = rgb(a), B = rgb(b), q = new T.Color(); for (let i = 0; i < p.count; i++) { q.copy(A).lerp(B, ss(r * .45, -r * .75, p.getY(i))); c.push(q.r, q.g, q.b); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g; };
  const baby = (e, { s: k = 1.1, x = .41, y = .1, iris, deep = '#1a1a24', lash = '#2a1c1c' } = {}) => both(s => {
    const r = .27 * k, sc = [1, 1.12, .5], g = (o, c, q) => { const m = put(e, o.rotateY(-s * .1).rotateX(-.03), c.isMaterial ? c : G(c), s * x, y, .9, sc); m.scale.multiplyScalar(q); return m; }, vc = () => M('#fff', { vertexColors: true, roughness: .25 });
    if (iris) { g(cap(r, 1.75, 20, 4), lash, 1.02); g(shade(cap(r, 1.3, 20, 6), deep, iris, r), vc(), 1.035); g(cap(r, .7, 18, 3), '#15131b', 1.05); } else g(shade(cap(r, 1.75, 20, 6), '#12121a', '#4a4660', r * 1.5), vc(), 1.045);
    g(cap(r * .3, 1.5, 12, 3).translate(-r * .3, r * .38, r * .74), '#fff', 1.05); g(cap(r * .13, 1.5, 8, 3).translate(r * .34, -r * .3, r * .8), '#fff', 1.05);
  });
  const muzzle = (f, c, y = -.24, x = .12, w = .16, h = .125, lift = .06) => both(s => patch(f, W(c), s * x, y, w, h, { lift, seg: 18 }));
  // румянец: в середине цвет, к краю растворяется в шёрстке. base: цвет вокруг
  const blush = (f, c, base, y = -.12, x = .75, w = .15, h = .105) => both(s => { const o = patch(f, M('#fff', { vertexColors: true, roughness: .8 }), s * x, y, w, h, { lift: .006, seg: 18 }), p = o.geometry.attributes.position, C = [], A = rgb(c), q = new T.Color(), v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); q.copy(rgb(typeof base === 'function' ? base(v) : base)).lerp(A, [1, .8, .22, 0, 0][i / 18 | 0]); C.push(q.r, q.g, q.b); o.geometry.attributes.normal.setXYZ(i, v.x, v.y, v.z); } o.geometry.setAttribute('color', new T.Float32BufferAttribute(C, 3)); });
  const rosy = (own, f, c, base, y = -.12, x = .75) => own ? blush(f, c, base, y, x) : cheeks(f, c, y, x);
  const whisk = (f, y = -.18, c = '#fff') => both(s => { for (const k of [-.01, -.17]) tube(f, W(c), [at(s * .5, y + k * .5, 1), at(s * .72, y + .05 + k, 1.11), at(s * .9, y + .07 + k * 1.3, 1.22)], .014, .007, 4); });
  const tuftOn = (g, x, y, z, list, c, len = .3, w = .09) => locks(g, list.map(([dx, dy, dz, s = 1]) => { const t = V(dx, dy, dz).normalize(), n = V(0, .25, 1).normalize(); return { p: V(x + dx * .05, y, z), n, t, s }; }), { len, w, lift: .12, c });

  const CH = {
    goat(f, e, hat, own) {
      baby(e, { iris: '#c98a4a', deep: '#4a2814', s: 1.0, y: .07, x: .42 }); const u = up(f), w = '#fffdf8';
      patch(f, W('#fff1e8'), 0, -.25, .25, .19, { lift: .13, seg: 22 }); patch(f, G('#f07f92'), 0, -.165, .08, .052, { lift: .145, seg: 14, f: t => sin(t) < 0 ? 1 - .25 * abs(cos(t)) : 1 }); line(f, G('#8a4a48'), [[0, -.21], [0, -.265]], .016, 1.125); catm(f, -.265, .1, '#8a4a48', 1.12); rosy(own, f, '#ffaeb0', w);
      both(s => {
        if (hat !== 2) { horn(u, s, '#e3c596', hat ? [[.62, .72, .1], [.82, .88, .02], [.92, 1.02, -.12]] : [[.24, .92, .1], [.31, 1.13, .06], [.42, 1.27, -.06]], .12, .035); if (!hat) for (const [x, y, z, r] of [[.265, 1.04, .09, .103], [.31, 1.135, .055, .088]]) { const o = add(u, new T.TorusGeometry(r, .016, 5, 14), W('#c9a26c'), s * x, y, z); o.rotation.set(PI / 2 - .3, s * .35, 0); } }
        const g = turn(u, s * .87, .42, .1, .1, s * .2, -s * 1.95); add(g, leaf(.2, .56, .8, 14), W(w)).scale.z = .5; add(g, leaf(.125, .43, .8, 12), W('#ffc0be'), 0, .04, .07).scale.z = .4;
      });
      // бородка из трёх мягких прядок
      const b = turn(f, 0, -.47, .87, .1); for (const [x, l, a, r] of [[0, .36, 0, .1], [-.075, .26, -.28, .08], [.075, .26, .28, .08]]) add(turn(b, x, .03, x ? -.02 : .02, .08, 0, a), leaf(r, l, .75, 12).rotateX(PI), W('#fffaf0')).scale.z = .7;
      if (!hat) for (const [x, y, z, a, l] of [[0, .97, .2, 0, .24], [-.09, .96, .18, .5, .2], [.09, .96, .18, -.5, .2]]) add(turn(u, x, y, z, .75, 0, a), leaf(.085, l, .75, 10), W('#fffdf8'));
      fur(f, coatLen(hat, own, { up: .56, lo: -.6 }), { c: w }, hat === 2 ? 3 : 5);
    },
    kitty(f, e, hat, own) {
      baby(e, { iris: '#7fe0b4', deep: '#1f7a6c', s: 1.04, y: .08 }); const u = up(f), col = d => coat('kitty', d.x, d.y, d.z);
      if (hat !== 2) both(s => { const g = ear(u, s, '#f5a24c', '#ffc9bd', { x: .55, y: .75, r: .3, h: .5, a: .44 }); for (const [x, l, a] of [[-.09, .24, .3], [0, .3, 0], [.09, .24, -.3]]) add(turn(g, x, .02, .13, .12, 0, a), leaf(.05, l, .75, 8), W('#fff8ee')).scale.z = .5; });
      muzzle(f, '#ffffff', -.235, .115, .155, .125, .075); nose(f, '#f7889f', -.14, .072, .05, 1.065); catm(f, -.215, .12, '#8a4a44', 1.09); rosy(own, f, '#ff9f8e', col); whisk(f);
      fur(f, coatLen(hat, own, { cheek: .15 }), own ? { own: 'kitty', len: .165 } : { col, len: .165 }, hat === 2 ? 3 : 5);
      tail(u, [V(.25, -.35, -.9), V(.85, -.3, -.85), V(1.14, .05, -.6), V(1.12, .42, -.5), V(.97, .7, -.5)], .25, q => q > .84 ? '#fffaf0' : q % .22 > .13 ? '#ee9a48' : '#f9b566');
    },
    polar(f, e, hat, own) {
      baby(e, { x: .375, y: .09, s: .84 }); const u = up(f), w = '#fbfdff';
      if (hat !== 2) both(s => { round(u, s, w, '#ffc9cf', { x: .6, y: .78, r: .28 }); });
      patch(f, W('#ffffff'), 0, -.215, .28, .21, { lift: .18, seg: 24 }); nose(f, '#20222c', -.12, .1, .07, 1.175); put(f, S(.022), G('#fff'), -.03, -.085, 1.25); line(f, G('#3a3d4a'), [[0, -.17], [0, -.245]], .017, 1.18); catm(f, -.245, .1, '#3a3d4a', 1.175); rosy(own, f, '#ffb0bd', w);
      fur(f, coatLen(hat, own, { cheek: .15, up: .52 }), { c: w, len: .165 }, hat === 2 ? 3 : 5);
      add(u, S(.2), W(w), 0, -.15, -1.02);
    },
    hedge(f, e, hat, own) {
      baby(e, { x: .37, y: .06, s: .98 }); const u = up(f);
      both(s => { round(u, s, '#b98a62', '#ffc9b0', { x: .66, y: .62, z: .34, r: .19 }); });
      add(turn(f, 0, -.16, .93, .1), new T.LatheGeometry([[.24, 0], [.19, .1], [.12, .2], [.07, .26], [0, .28]].map(p => new T.Vector2(...p)), 14).rotateX(PI / 2), W('#ffe9c8')); add(f, S(.085), G('#2a1c1c'), 0, -.13, 1.225); smile(f, -.34, .15, .06, '#7a4a34', .024); cheeks(f, '#ffa08c', -.14, .66);
      const back = d => d.z < .5 - (d.y > 0 ? d.y * .12 : .1) || d.y > .7; const lim = own ? -.5 : -.1;
      const it = pelt(290, d => back(d) && d.y > lim && !(hat && d.dot(CROWN) > .62) ? 1 : 0, { flow: d => V(d.x * .4, d.y * .3 + .1, -1) });
      locks(f, it.map((q, i) => ({ ...q, c: i % 3 ? '#7a5138' : '#94664a' })), { len: .27, w: .062, lift: 1.05, tip: '#ffe7bd', soft: .8 });
      if (own) patch(f, W('#8a5f43'), PI, .16, 2.12, 1.35, { lift: .008, seg: 30, n: 2.6 });
      if (!hat) { const a = turn(u, .2, 1.13, -.14, 0, 0, -.2); add(a, S(.19), G('#ff4a4f')).scale.y = .9; tube(a, W('#6b4630'), [V(0, .14, 0), V(.02, .26, 0)], .018, .014, 5); add(turn(a, .02, .2, 0, 0, 0, -1), leaf(.05, .17, .8, 8), W('#5cc04a')).scale.z = .35; }
    },
    lamb(f, e, hat, own) {
      baby(e, { x: .4, y: .08, s: 1.08 }); const u = up(f), wool = '#fffaf0';
      patch(f, G('#e58a8f'), 0, -.13, .08, .05, { lift: .035, seg: 14 }); line(f, G('#9a5a50'), [[0, -.17], [0, -.24]], .02, 1.02); catm(f, -.24, .12, '#9a5a50', 1.02); cheeks(f, '#ff9f98', -.1, .72);
      if (hat !== 2) both(s => { const g = turn(u, s * .9, .3, .3, .3, s * .1, -s * 2.0); add(g, leaf(.17, .5, .8, 12), W('#f3c6a4')).scale.z = .5; add(g, leaf(.1, .36, .8, 10), W('#ffaaa4'), 0, .04, .06).scale.z = .4; });
      const n = 46; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, k = sqrt(1 - y * y), a = i * 2.39996, d = V(cos(a) * k, y, sin(a) * k); if ((d.z > .28 && d.y < .6 && abs(d.x) < .85) || (hat && d.dot(CROWN) > .55) || d.y < (own ? -.72 : .1)) continue; const o = add(f, new T.SphereGeometry(.29 + (i * 7 % 5) * .015, 10, 7), W(i % 4 ? wool : '#f6ecdc'), d.x * .9, d.y * .9, d.z * .9); o.rotation.set(i, i * 2, 0); }
      if (!hat) for (const [x, y, z, r] of [[0, 1.0, .3, .24], [-.24, .94, .28, .2], [.24, .94, .28, .2], [0, 1.08, .08, .24]]) add(u, new T.SphereGeometry(r, 10, 7), W(wool), x, y, z);
    },
    racc(f, e, hat, own) {
      const u = up(f), col = d => coat('racc', d.x, d.y, d.z);
      if (!own) both(s => { patch(f, W('#f4f2ee'), s * .46, .16, .36, .33, { lift: .008, rot: s * -.35 }); patch(f, W('#3b3f4c'), s * .47, .06, .33, .25, { lift: .014, rot: s * -.35 }); });
      baby(e, { iris: '#d9964a', deep: '#4a2a18', s: 1.0, y: .1, x: .41 });
      if (hat !== 2) both(s => { const g = round(u, s, '#4a4f5e', '#f4f2ee', { x: .62, y: .75, r: .26 }); g.scale.y = 1.15; });
      muzzle(f, '#fff', -.23, .11, .16, .125, .1); nose(f, '#23242e', -.12, .09, .065, 1.1); catm(f, -.22, .12, '#23242e', 1.105); rosy(own, f, '#ffaaa6', col, -.2, .84);
      fur(f, coatLen(hat, own, { cheek: .15 }), own ? { own: 'racc' } : { col }, hat === 2 ? 3 : 5);
      tail(u, [V(-.25, -.35, -.9), V(-.85, -.3, -.85), V(-1.2, .08, -.55), V(-1.16, .52, -.4), V(-1.0, .78, -.42)], .27, q => q > .86 || q % .25 > .13 ? '#3f4452' : '#a5adba');
    },
    irbis(f, e, hat, own) {
      baby(e, { iris: '#8fdcff', deep: '#235f9c', s: 1.06, y: .12 }); const u = up(f), col = d => coat('irbis', d.x, d.y, d.z);
      if (hat !== 2) both(s => { round(u, s, '#6d707e', '#f7f1ec', { x: .62, y: .74, r: .25 }); });
      muzzle(f, '#fff', -.235, .125, .18, .145, .09); nose(f, '#e98a9a', -.115, .09, .06, 1.085); catm(f, -.215, .14, '#4a4652', 1.1); rosy(own, f, '#ffb0b4', col, -.12, .8); whisk(f);
      if (!own) both(s => { for (const [x, y] of [[.14, .52], [.4, .56], [.95, .3], [1.02, .0]]) patch(f, W('#5a5c69'), s * x, y, .055, .04, { lift: .012, seg: 10 }); });
      fur(f, coatLen(hat, own, { cheek: .15 }), own ? { own: 'irbis', len: .12 } : { col, len: .12 }, hat === 2 ? 3 : 5);
      tail(u, [V(.25, -.35, -.9), V(.9, -.35, -.85), V(1.18, .02, -.6), V(1.16, .45, -.5), V(.98, .76, -.5)], .27, q => q > .88 || q % .2 > .135 ? '#5a5c69' : '#ece9e4');
    },
    axo(f, e, hat) {
      both(s => { put(e, S(.17), G('#231820'), s * .6, .12, .93, [1, 1.12, .6]); put(e, S(.056), G('#fff'), s * .6 - .05, .19, 1.03, [1, 1, .6]); put(e, S(.028), G('#fff'), s * .6 + .05, .06, 1.03, [1, 1, .6]); });
      smile(f, -.1, .3, .13, '#a83a5c', .03); cheeks(f, '#ff7d9c', -.1, .82); patch(f, W('#ffe0e6'), 0, -.62, .5, .33, { lift: .008 });
      for (const [x, y] of [[-.3, .52], [-.16, .6], [.24, .56], [.36, .46]]) patch(f, W('#ff8fae'), x, y, .04, .035, { lift: .008, seg: 10 });
      const u = up(f); both(s => [[.55, 1.0, .78, 1.18], [.22, 1.12, .3, 1.38], [-.1, 1.05, -.22, 1.3]].forEach(([y, x1, y2, x2], i) => {
        const a = V(s * sqrt(1 - y * y) * .93, y, -.12), b = V(s * x1, (y + y2) / 2 + .06, -.14), c = V(s * x2, y2 + .1, -.1); tube(u, W('#ff6f95'), [a, b, c], .085, .04, 7, 5);
        const q = curve([a, b, c]), it = []; for (let k = 0; k < 7; k++) { const p = q.getPointAt(.2 + k * .125), t = q.getTangentAt(.2 + k * .125); for (const j of [-1, 1]) it.push({ p, n: V(0, 0, 1), t: V(-t.y * j, t.x * j, 0).addScaledVector(t, .8).normalize(), s: 1.1 - abs(k - 3) * .1 }); } locks(u, it, { len: .2, w: .05, lift: .1, c: '#f0406f', tip: '#ff86a8' });
      }));
    }
  };

  // ---------- шапки
  // цветок одним листом
  const bloom = (g, c, r, mid = '#ffd24a') => { const n = 15, P = [0, 0, r * .12], I = []; for (const [q, z] of [[.6, .22], [1, .1]]) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, k = r * q * (.8 + .2 * cos(a * 5)); P.push(cos(a) * k, sin(a) * k, r * z); } for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; I.push(0, a, b, a, a + n, b, b, a + n, b + n); } const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); add(g, o, M(c, { side: T.DoubleSide, roughness: .8 })); add(g, new T.SphereGeometry(r * .28, 7, 4), W(mid), 0, 0, r * .16).scale.z = .6; };
  // шлем: оболочка вокруг мяча с вырезом под лицо. top, side: размеры выреза в радианах, a0: где кончаются бока
  function shell(h, mat, { r = 1.06, top = .62, side = 1, a0 = -.42, rim, th = .05, back = PI } = {}) {
    const c = .06, F = V(0, sin(c), cos(c)), Y = V(0, cos(c), -sin(c)), n = 30, m = 9, P = [], I = [], pt = (a, t, k) => V(sin(t) * cos(a), 0, 0).addScaledVector(Y, sin(t) * sin(a)).addScaledVector(F, cos(t)).multiplyScalar(k), ro = a => { const y = sin(a) > 0 ? sin(a) / top : 0; return 1 / sqrt((cos(a) / side) ** 2 + y * y); }, A = i => a0 + (PI - 2 * a0) * i / n;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = A(i), p = pt(a, ro(a) + (back - ro(a)) * j / m, r); P.push(p.x, p.y, p.z); if (i && j) { const q = i * (m + 1) + j, l = q - m - 1; I.push(l - 1, l, q - 1, l, q, q - 1); } }
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); for (let i = 0; i <= n; i++) { const q = (i * (m + 1) + m) * 3; for (let k = 0; k < 3; k++) o.attributes.normal.array[q + k] = P[q + k] / r; } add(h, o, mat);
    if (rim) { const e = []; for (let i = 0; i <= 14; i++) { const a = a0 + (PI - 2 * a0) * i / 14; e.push(pt(a, ro(a), r - .01)); } tube(h, rim(), e, th, th, 6, 30); both(s => { const a = s > 0 ? a0 : PI - a0; tube(h, rim(), [0, .33, .66, 1].map(k => pt(a, ro(a) + (back - ro(a)) * k, r - .01)), th, th, 6, 8); }); }
    return { edge: (n, k = r) => Array.from({ length: n }, (_, i) => { const a = a0 + (PI - 2 * a0) * i / (n - 1), p = pt(a, ro(a), k), d = p.clone().normalize(), t = pt(a, ro(a) - .3, 1).sub(pt(a, ro(a), 1)); t.addScaledVector(d, -t.dot(d)).normalize(); return { p, n: d, t }; }) };
  }
  const flap = (h, c, { yaw = 1.32, y = -.2, w = .27, hh = .42, lift = .14 } = {}) => both(s => patch(h, W(c), s * yaw, y, w, hh, { lift, n: 2.4, r: 1.0 }));
  // где у шапки мех: наушники и отворот надо лбом; full: ещё и бока
  const pads = full => d => { const yaw = Math.atan2(abs(d.x), d.z), pt = Math.asin(max(-1, min(1, d.y))); const a = ss(1.25, .7, Math.hypot((yaw - 1.36) / .42, (pt + .16) / .58)), b = ss(1.25, .7, Math.hypot(d.x / .74, (pt - .88) / .3)) * (d.z > 0 ? 1 : 0), c = full && d.z < .62 && d.dot(CROWN) < .72 && d.y > -.5 && !(d.z > .15 && d.y < .1) ? .9 : 0; return max(a, min(1, b * 1.7), c); };
  // оправа вокруг глаз: E = середина и размер правого глаза, поэтому очки сидят на любой мордочке
  const lens = (h, E, fn) => { const d = V(E.x, E.y, E.z).normalize(), k = E.z / d.z + .02; both(s => { const g = turn(h, s * d.x * k, d.y * k, d.z * k); g.rotation.set(-Math.asin(d.y), s * Math.atan2(d.x, d.z) * .75, 0, 'YXZ'); fn(g, s, k); }); return { k, d }; };
  const temple = (h, c, E, k, d, R) => { both(s => { const x = d.x * k + R * .85; tube(h, W(c), [V(s * x, d.y * k, d.z * k - R * .35), V(s * max(1.05, x), d.y * k + .02, .35), V(s * 1.04, d.y * k * .8, -.05)], .032, .028, 5); }); const x = d.x * k - R * .85; tube(h, W(c), [V(-x, d.y * k + .02, d.z * k + .03), V(0, d.y * k + .07, d.z * k + .07), V(x, d.y * k + .02, d.z * k + .03)], .036, .036, 6); };

  const HA = {
    bow(h) { const g = turn(h, .08, .3, .22, .05, .1, -.05); both(s => { const l = turn(g, s * .62, .1, 0, 0, s * -.2, s * 1.72); add(l, leaf(.33, .66, .75, 16), W('#ff5f9e')).scale.z = .5; add(turn(g, s * .08, -.06, -.03, .25, 0, -s * 2.55), leaf(.14, .48, .4, 10), W('#ff86b6')).scale.z = .35; for (const [x, y] of [[.3, .14], [.52, .2], [.56, -.05], [.34, -.06]]) add(g, S(.042), W('#fff'), s * x, y, .15).scale.z = .5; }); add(g, S(.155), W('#d43074'), 0, .02, .05).scale.set(.85, 1.15, .95); },
    beret(h) { hoop(h, .55, .07, '#8f1f38', -.02); const g = turn(h, .14, .15, -.02, .1, 0, -.2); add(g, O(), W('#d63a52')).scale.set(.8, .24, .78); add(g, O(), W('#e24d62'), -.08, .08, .02).scale.set(.6, .2, .58); tube(g, W('#8f1f38'), [V(-.05, .26, 0), V(-.03, .36, 0), V(.03, .42, 0)], .035, .03, 6); },
    snowb(h) { const w = '#fbfdff'; for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI; add(h, new T.SphereGeometry(.22, 10, 7), W('#eaf4ff'), sin(a) * .36, .0, cos(a) * .36).scale.y = .6; } add(h, S(.38), W(w), 0, .28, 0); add(h, S(.27), W(w), 0, .76, .02); for (const y of [.2, .38]) add(h, S(.035), W('#2c3040'), 0, y, .37); both(s => { add(h, S(.036), G('#1c1e28'), s * .09, .82, .26); tube(h, W('#7a5238'), [V(s * .33, .36, 0), V(s * .55, .5, .02), V(s * .7, .62, .02)], .025, .018, 5); tube(h, W('#7a5238'), [V(s * .55, .5, .02), V(s * .66, .47, .03)], .018, .012, 5); }); add(h, new T.ConeGeometry(.045, .22, 8), W('#ff8a1f'), 0, .75, .37).rotation.x = PI / 2; hoop(h, .24, .06, '#ff4f56', .55, 1.1); add(turn(h, .1, .53, .24, .25, 0, 2.9), leaf(.07, .24, .4, 8), W('#ff4f56')).scale.z = .4; },
    glass(h, E) { const R = max(.25, max(E.w, E.h) * 1.02), { k, d } = lens(h, E, g => { add(g, new T.TorusGeometry(R, .042, 7, 28), G('#2b2f45')); }); temple(h, '#2b2f45', E, k, d, R); },
    stars(h, E) { const R = max(.4, max(E.w, E.h) * 1.5), { k, d } = lens(h, E, (g, s) => { const st = r => { const q = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI + PI / 2, z = i % 2 ? r * .62 : r; q[i ? 'lineTo' : 'moveTo'](cos(a) * z, sin(a) * z); } return new T.ExtrudeGeometry(q, { depth: .05, bevelSize: .03, bevelThickness: .02, bevelSegments: 1 }); }; g.position.x *= 1.06; add(g, st(R), G('#ffc62e'), 0, 0, 0); add(g, st(R * .72), W('#4a2f9a'), 0, 0, .045); add(g, S(.05), G('#fff'), -.1, .1, .13).scale.set(1.5, .7, .4); }); temple(h, '#ffc62e', E, k, d, R * .7); },
    mush(h) { add(h, cyl(.24, .34, .5, 18), W('#fff1d8'), 0, .12, 0); add(h, dome(.82, 1.57, 28), W('#e8383f'), 0, .28, 0).scale.y = .74; add(h, cyl(.8, .3, .1, 26), W('#f7dfbd'), 0, .24, 0); for (const [a, t, r] of [[.2, .75, .13], [1.5, .95, .11], [-1.1, .9, .12], [2.6, .8, .13], [-2.4, 1.0, .11], [.9, .3, .1], [-.55, 1.22, .08], [.75, 1.25, .08], [3.9, .35, .09]]) { const o = add(h, S(r), W('#fff'), sin(a) * sin(t) * .81, .28 + cos(t) * .81 * .74, cos(a) * sin(t) * .81); o.rotation.set(t, a, 0, 'YXZ'); o.scale.y = .4; } },
    cactus(h) { add(h, cyl(.4, .3, .4, 20), W('#d9713f'), 0, .12, 0); add(h, cyl(.45, .43, .12, 20), W('#ea8450'), 0, .32, 0); add(h, cyl(.38, .38, .03, 16), W('#6b4630'), 0, .38, 0); add(h, S(.27), W('#4fae55'), 0, .74, 0).scale.set(1, 1.6, 1); both(s => tube(h, W('#4fae55'), [V(s * .15, .62 + s * .06, 0), V(s * .42, .64 + s * .06, 0), V(s * .46, .88 + s * .06, 0)], .11, .1, 9)); for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI + .2; tube(h, W('#3b9448'), [.6, 1.1, 1.6, 2.1].map(t => V(sin(a) * sin(t) * .275, .74 + cos(t) * .44, cos(a) * sin(t) * .275)), .02, .02, 4); } for (let i = 0; i < 10; i++) { const a = i * 2.4, y = .55 + i * .045, r = .28 * sqrt(1 - ((y - .74) / .45) ** 2); add(h, new T.ConeGeometry(.012, .1, 4), W('#fffbe0'), sin(a) * r, y, cos(a) * r).rotation.set(PI / 2, a, 0, 'YXZ'); } bloom(turn(h, .04, 1.18, .08, -.7), '#ff6fae', .2); },
    wreath(h) { hoop(h, .62, .06, '#4aa84a', -.02); const C = ['#ff7fb8', '#fff', '#ffc63a', '#8f7bff', '#ff6a5c']; for (let i = 0; i < 11; i++) { const a = i / 11 * 2 * PI, g = turn(h, sin(a) * .68, .08 + (i % 2) * .06, cos(a) * .68); g.rotation.set(-.3, a, 0, 'YXZ'); bloom(g, C[i % 5], i % 2 ? .21 : .26, i % 5 === 2 ? '#a8612a' : '#ffd24a'); const l = turn(h, sin(a + .28) * .66, .02, cos(a + .28) * .66); l.rotation.set(.5, a + .28, i % 2 ? .9 : -.9, 'YXZ'); add(l, leaf(.075, .25, .8, 6), W('#5cc04a')).scale.z = .35; } },
    ant(h) { const u = up(h); add(u, new T.TorusGeometry(1.03, .05, 7, 32, PI), W('#ff5f9e')).scale.z = 1.5; both(s => { const p = []; for (let i = 0; i <= 22; i++) { const q = i / 22, a = q * 6 * PI; p.push(V(s * (.3 + q * .16) + cos(a) * .05, 1.0 + q * .42, sin(a) * .05)); } tube(u, W('#c9d2de'), p, .018, .018, 4, 44); const g = turn(u, s * .49, 1.55, 0, 0, 0, -s * .2); add(g, star5(.2, .11), L('#ffd23a', .45)); }); },
    pelm(h) { add(h, new T.LatheGeometry([[0, -.1], [.36, -.1], [.4, -.02], [.62, .14], [.78, .36], [.8, .4], [.74, .4], [.6, .25], [0, .22]].map(p => new T.Vector2(...p)), 28), G('#fdfdff')); hoop(h, .705, .022, '#3a8be0', .235); { const o = hoop(h, .77, .03, '#3a8be0', .4, .6); }
      [[.42, .36, 0], [.42, .36, 1.26], [.42, .36, 2.51], [.42, .36, 3.77], [.42, .36, 5.03], [.17, .56, .5], [.17, .56, 2.6], [.17, .56, 4.7]].forEach(([r, y, a], i) => { const g = turn(h, sin(a) * r, y, cos(a) * r, .25 + (i % 3 - 1) * .2, a + (i % 2) * .5, .12); add(g, new T.SphereGeometry(.21, 12, 7), W('#fbe3bb'), 0, .02, 0).scale.set(1, .85, .9); const o = add(g, new T.TorusGeometry(.2, .05, 5, 14), W('#efcb95'), 0, -.02, 0); o.rotation.x = PI / 2; o.scale.z = .7; }); add(h, S(.17), G('#fff'), .02, .77, .04).scale.set(1.2, .5, 1); for (let i = 0; i < 8; i++) add(h, leaf(.025, .11, .8, 5), W('#4aa84a'), sin(i * 2.4) * .2, .74 - i % 3 * .03, cos(i * 2.4) * .2 + .05).rotation.set(1.2, i, .5); },
    beast(h) { const c = '#b98a5e'; add(h, dome(.8, 1.45), W(c), 0, -.28, 0); hoop(h, .72, .13, '#8a5f3e', -.18, 1.1); both(s => { const g = turn(h, s * .5, .38, 0, 0, s * .2, -s * .6); add(g, S(.2), W(c)).scale.z = .6; add(g, S(.125), W('#ffd0b0'), 0, .01, .08).scale.z = .5; add(h, S(.055), G('#231c1c'), s * .2, .2, .62); add(h, S(.05), W('#ff9f8a'), s * .34, .09, .635).scale.z = .4; tube(h, W('#8a5f3e'), [V(s * .74, -.2, .05), V(s * .92, -.42, .1), V(s * .98, -.66, .14)], .05, .045, 6); add(h, S(.12), W('#ffe7c4'), s * .99, -.75, .15); }); add(h, S(.15), W('#ffe7c4'), 0, .08, .66).scale.set(1.15, .85, .7); add(h, S(.05), G('#231c1c'), 0, .13, .77); add(h, S(.17), W('#ffe7c4'), 0, .58, 0); },
    borik(h) { const c = '#9c2340'; tube(h, W(c), [V(0, -.06, 0), V(0, .22, 0), V(0, .5, 0), V(0, .74, 0)], .6, .14, 22, 8); for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI, g = turn(h, 0, 0, 0, 0, a); tube(g, gold(), [V(0, .1, .55), V(0, .4, .37), V(0, .72, .19)], .02, .015, 5); both(s => tube(g, gold(), [V(s * .03, .2, .5), V(s * .15, .27, .43), V(s * .13, .38, .37), V(s * .06, .33, .41)], .02, .015, 4, 4)); } add(h, S(.07), gold(), 0, .86, 0); locks(h, [[-.4, .9], [0, 1.1], [.4, .9]].map(([x, s]) => ({ p: V(x * .06, .88, 0), n: V(0, 0, 1), t: V(x, 1, -.2).normalize(), s })), { len: .4, w: .07, lift: .05, c: '#fff', tip: '#8a6a4c' }); hoop(h, .62, .14, '#6b4a34', -.06, 1.1); locks(h, [...band(26, .7, .06, { s: 1 }), ...band(26, .74, -.06, { s: .9, slope: -.1 })], { len: .22, w: .09, lift: .45, c: '#7d5940', tip: '#a87c58' }); },
    laurel(h) { const it = []; both(s => { const p = a => V(s * sin(a) * .64, .02 + (PI - a) * .05, cos(a) * .64); tube(h, gold(), [.4, 1, 1.6, 2.2, 2.8, 3.1].map(p), .028, .028, 5, 12); for (let i = 0; i < 9; i++) { const a = .42 + i * .31, q = p(a), t = p(a - .1).sub(q).normalize(); for (const j of [-1, 1]) it.push({ p: q, n: V(q.x, .25, q.z).normalize(), t: t.clone().add(V(0, j * .75 + .2, 0)).addScaledVector(V(q.x, 0, q.z), .35).normalize() }); } add(h, S(.05), gold(), s * .22, .16, .62); }); locks(h, it, { len: .34, w: .095, lift: .1, c: '#ffc02e', soft: 1, mat: M('#fff', { vertexColors: true, metalness: .5, roughness: .28 }) }); },
    cake(h) { add(h, cyl(.74, .7, .05, 30), W('#fff'), 0, .0, 0); add(h, cyl(.58, .6, .36, 28), W('#ffd9a0'), 0, .2, 0); add(h, cyl(.605, .605, .07, 28), W('#ff7fae'), 0, .2, 0); add(h, cyl(.38, .4, .3, 24), W('#ffd9a0'), 0, .55, 0); for (const [r, y, n] of [[.6, .38, 13], [.4, .7, 9]]) { add(h, cyl(r, r, .06, 28), W('#fff4f8'), 0, y, 0); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, l = [.1, .16, .07][i % 3]; add(h, new T.SphereGeometry(.075, 6, 5), W('#fff4f8'), sin(a) * r * .97, y - l * .6, cos(a) * r * .97).scale.y = 1 + l * 6; } } for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI + .3; add(h, S(.075), G('#ff3f55'), sin(a) * .49, .46, cos(a) * .49); } add(h, cyl(.04, .04, .3, 8), W('#43b8ff'), 0, .88, 0); add(h, leaf(.055, .17, .8, 8), L('#ffb52e', .9), 0, 1.05, 0); },
    volc(h) { add(h, new T.LatheGeometry([[.78, -.12], [.7, .04], [.54, .26], [.38, .52], [.3, .74], [.24, .75], [.2, .64]].map(p => new T.Vector2(...p)), 22), M('#6a4a44', { side: T.DoubleSide })); add(h, cyl(.235, .235, .03, 16), L('#ffb02e', 1.1), 0, .69, 0); for (const [a, l] of [[.1, .95], [1.4, .6], [2.7, .85], [-1.2, .75], [-2.3, .55]]) { const q = t => { const y = .76 - t * .8, r = .3 + (.76 - y) ** 1.2 * .56; return V(sin(a + t * .15) * r, y, cos(a + t * .15) * r); }; tube(h, L('#ff5a1f', 1), [V(sin(a) * .22, .72, cos(a) * .22), q(0), q(l * .33), q(l * .66), q(l)], .065, .085, 7, 8); } for (const [x, y, z, r] of [[.02, .98, 0, .14], [.16, 1.16, -.02, .17], [.02, 1.32, -.04, .12]]) add(h, S(r), W('#d8d4dc'), x, y, z); for (let i = 0; i < 8; i++) { const a = i * .8 + .3; add(h, leaf(.09, .2, .8, 6), W('#5cb84a'), sin(a) * .74, -.12, cos(a) * .74); } },
    ushan(h) { const c = '#5a4336', w = '#b08a64', u = up(h); shell(h, W(c), { r: 1.07 }); add(u, S(.7), W(c), 0, .58, -.14).scale.set(1, .92, 1); flap(h, w, { lift: .1 }); patch(h, W(w), 0, .86, .66, .2, { lift: .085, n: 3 });
      fur(h, pads(), { len: .19, r0: 1.085, c: w, N: 4, m: 4, root: .34, flow: d => V(d.x * .3, d.y > .4 ? .5 : -1, 0) }); both(s => { tube(u, W('#3f2d24'), [V(s * .66, .92, -.1), V(s * .35, 1.24, -.1), V(0, 1.3, -.1)], .025, .025, 5); add(turn(u, s * .05, 1.31, -.08, .3, 0, -s * 1.35), leaf(.06, .22, .5, 7), W('#3f2d24')).scale.z = .4; }); },
    tymak(h) { const c = '#d9792f'; shell(h, W('#b8602a'), { r: 1.04 }); const u = up(h); tube(u, W('#1f6f6a'), [V(0, .88, -.05), V(0, 1.1, -.06), V(0, 1.32, -.08), V(0, 1.5, -.1)], .56, .1, 18, 7); add(u, S(.08), gold(), 0, 1.62, -.11); for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI, g = turn(u, 0, 0, -.06, 0, a); both(s => tube(g, gold(), [V(0, 1.06, .47), V(s * .13, 1.14, .42), V(s * .1, 1.25, .33), V(s * .03, 1.2, .37)], .02, .015, 5, 6)); } flap(h, c, { lift: .1 }); fur(h, pads(1), { len: .19, r0: 1.075, c: '#ee9348', N: 4, m: 4, root: .36, flow: d => V(d.x * .3, -1, -.1) }); patch(h, W(c), 0, .86, .64, .19, { lift: .075, n: 3 }); },
    pilot(h) { const c = '#8a5230'; shell(h, W(c), { rim: () => W('#fff1d8'), th: .075 }); const u = up(h); tube(u, W('#6b3c22'), [V(0, .95, .52), V(0, 1.075, .1), V(0, .95, -.5), V(0, .5, -.94)], .035, .035, 5); flap(h, c, { lift: .09, w: .24, hh: .4 }); both(s => { add(h, S(.06), gold(), s * 1.05, -.42, .2); const g = turn(h, s * .27, .97, .66); g.rotation.set(-.85, s * .3, 0, 'YXZ'); add(g, new T.TorusGeometry(.2, .055, 7, 22), M('#d9a441', { metalness: .5, roughness: .3 })); add(g, S(.2), G('#7fd4f2')).scale.z = .4; add(g, S(.045), G('#fff'), -.07, .07, .07).scale.z = .5; tube(h, W('#3a2a24'), [V(s * .45, .95, .55), V(s * .85, .72, .25), V(s * 1.03, .4, -.2), V(s * .75, .25, -.78)], .05, .05, 5); }); add(h, S(.06), W('#3a2a24'), 0, 1.0, .68); },
    racer(h) { shell(h, G('#e8323c'), { r: 1.09, a0: -.55, rim: () => W('#fff'), th: .045 }); for (const [x, w, c] of [[0, .13, '#fff']]) both(s => tube(h, G(c), [.78, 1.2, 1.7, 2.2, 2.7].map(p => V(s * .13, sin(p) * 1.075, cos(p) * 1.075)), .05, .05, 6, 14)); patch(h, G('#1c2436'), 0, .83, .72, .15, { lift: .16, n: 3.2 }); patch(h, G('#5fb8ff'), -.2, .87, .2, .035, { lift: .17, seg: 14 }); both(s => { const p = at(s * 1.5, .12, 1.1), g = turn(h, p.x, p.y, p.z, 0, 0, s * PI / 2 * -1); add(g, cyl(.17, .19, .09, 18), G('#ffc62e')); add(g, cyl(.09, .09, .12, 12), W('#24262f')); patch(h, G('#fff'), s * 1.35, -.3, .16, .1, { lift: .1, n: 4, seg: 16 }); }); },
    knight(h) { const st = (c = '#c3ccd8') => M(c, { metalness: .5, roughness: .3 }); shell(h, st(), { r: 1.07, a0: -.6, rim: gold, th: .05 }); patch(h, st('#aab5c4'), 0, .9, .66, .2, { lift: .15, n: 3 }); for (const y of [.82, .95]) both(s => patch(h, W('#2a2e3a'), s * .3, y, .16, .022, { lift: .165, n: 4, seg: 12 })); both(s => { const p = at(s * 1.35, .3, 1.09); add(h, S(.12), gold(), p.x, p.y, p.z); for (let i = 0; i < 3; i++) { const q = at(s * (1.5 + i * .3), -.25, 1.08); add(h, S(.045), gold(), q.x, q.y, q.z); } }); const u = up(h), it = []; for (let i = 0; i < 16; i++) { const q = i / 15, a = .15 + q * 2.0; for (const s of [-1, 1]) { const d = V(s * .16, cos(a), -sin(a) + .15).normalize(); it.push({ p: V(s * .03, cos(a) * 1.04, .15 - sin(a) * 1.04), n: V(s, 0, 0), t: V(0, cos(a) + .25, -sin(a) - .35).normalize(), s: 1.1 - abs(q - .3) * .6 }); } } tube(u, gold(), [V(0, 1.06, .2), V(0, 1.1, -.1), V(0, .95, -.5)], .06, .05, 6); locks(u, it, { len: .56, w: .15, lift: .2, c: '#e8323c', tip: '#ff6a5c' }); }
  };
  const FIT = { goat: [.8, .04], kitty: [.74, .07], polar: [.74, .07], hedge: [.86, .04], lamb: [.88, .06], racc: [.76, .06], irbis: [.76, .06], axo: [.98, .02] };
  return { CH, HA, FIT };
}
// Надеваются не на макушку, а вокруг мяча. 0: уши видны, 1: уши разводятся, 2: уши под шлемом
export const SHELL = { glass: 0, stars: 0, ant: 1, ushan: 2, tymak: 2, pilot: 2, racer: 2, knight: 2 };
