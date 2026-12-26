// Общие 3D-кирпичики: материалы, запекание сеток, частицы.
import * as T from 'three';
export { T };
// linear: кадр собирается со свечением (смешивание в линейном цвете). Без него прозрачные тени выходят вдвое темнее, это учитывает world.js
// deco: мелкие украшения и дальний план; dyn: тени того, что движется
export const gfx = { linear: true, deco: true, dyn: true };
export const M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .72, ...o });
export const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
export function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); } return t; }
// Склеивает неподвижные сетки в несколько больших: вместо сотен вызовов отрисовки остаётся с десяток.
// Общие вершины сохраняются (индексы), поэтому слабой видеокарте достаётся в разы меньше работы.
const ICO = new Map(); // у IcosahedronGeometry вершины повторяются: находим одинаковые один раз на каждую детализацию
function icoMap(g) {
  const k = g.parameters.detail; let r = ICO.get(k); if (r) return r; const p = g.attributes.position, seen = new Map(), idx = new Uint32Array(p.count), src = [], q = 1e4 / g.parameters.radius;
  for (let i = 0; i < p.count; i++) { const h = Math.round(p.getX(i) * q) + ',' + Math.round(p.getY(i) * q) + ',' + Math.round(p.getZ(i) * q); let v = seen.get(h); if (v === undefined) { seen.set(h, v = src.length); src.push(i); } idx[i] = v; } ICO.set(k, r = { idx, src }); return r;
}
export function bake(root) { const g = bakeSteps(root); while (!g.next().done); return root; }
export function* bakeSteps(root) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), by = new Map(), mt = new T.Matrix4(), nm = new T.Matrix3(), v = new T.Vector3();
  root.traverse(o => {
    if (!o.isMesh || o.userData.live || o.isInstancedMesh) return; const m = o.material; if (!m.isMeshStandardMaterial || m.map || m.transparent) return;
    for (let p = o; p && p !== root.parent; p = p.parent) if (p.userData.live && p !== root) return;
    const em = m.emissiveIntensity > 0 && m.emissive.getHex() !== 0, key = [em ? m.emissive.getHexString() + m.emissiveIntensity : '', m.metalness > .3 ? 'm' : '', m.roughness < .45 ? 's' : '', m.side, o.castShadow ? 1 : 0].join('|');
    let b = by.get(key); if (!b) by.set(key, b = { l: [], m, em, cs: o.castShadow, nv: 0, ni: 0 }); const g = o.geometry, ni = g.index ? g.index.count : g.attributes.position.count, ico = !m.flatShading && !g.index && g.type === 'IcosahedronGeometry' && g.parameters.detail > 0 ? icoMap(g) : null, nv = m.flatShading ? ni : ico ? ico.src.length : g.attributes.position.count; b.l.push({ o, ico, nv, ni }); b.nv += nv; b.ni += ni;
  });
  for (const { l, m, em, cs, nv, ni } of by.values()) {
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let a = 0, w = 0;
    let work = 0; for (const { o, ico, nv: k, ni: c } of l) {
      if ((work += k) > 2500) { work = 0; yield; }
      const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, x = g.index, col = o.material.color, vc = o.material.vertexColors && g.attributes.color, flat = o.material.flatShading, e = mt.multiplyMatrices(inv, o.matrixWorld), mir = e.determinant() < 0; nm.getNormalMatrix(e);
      for (let i = 0; i < k; i++) { const s = flat ? (x ? x.getX(i) : i) : ico ? ico.src[i] : i, d = (a + i) * 3; v.fromBufferAttribute(p, s).applyMatrix4(e); P[d] = v.x; P[d + 1] = v.y; P[d + 2] = v.z; if (!flat) { v.fromBufferAttribute(n, s).applyMatrix3(nm).normalize(); N[d] = v.x; N[d + 1] = v.y; N[d + 2] = v.z; } C[d] = col.r; C[d + 1] = col.g; C[d + 2] = col.b; if (vc) { C[d] *= vc.getX(s); C[d + 1] *= vc.getY(s); C[d + 2] *= vc.getZ(s); } }
      for (let i = 0; i < c; i++) { const s = mir ? (i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i) : i; I[w + i] = a + (flat ? s : ico ? ico.idx[s] : x ? x.getX(s) : s); }
      if (flat) for (let i = 0; i < k; i += 3) { const A = (a + i) * 3, B = A + 3, D = A + 6, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], tx = P[D] - P[A], ty = P[D + 1] - P[A + 1], tz = P[D + 2] - P[A + 2]; let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx; const q = (mir ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1); nx *= q; ny *= q; nz *= q; for (let r = A; r < A + 9; r += 3) { N[r] = nx; N[r + 1] = ny; N[r + 2] = nz; } }
      a += k; w += c;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setIndex(new T.BufferAttribute(I, 1));
    for (const { o } of l) { o.geometry.dispose(); o.parent.remove(o); }
    const o = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: m.roughness < .45 ? .32 : .75, metalness: m.metalness > .3 ? .5 : 0, side: m.side, emissive: em ? m.emissive : 0, emissiveIntensity: em ? m.emissiveIntensity : 0 })); o.castShadow = cs; o.receiveShadow = true; root.add(o);
  }
  return root;
}
export function dispose(root) { root.traverse(o => { if (o.geometry && !o.userData.shared && !o.geometry.userData.keep) o.geometry.dispose(); if (o.material && !o.userData.shared) for (const m of [].concat(o.material)) { if (m.map && !m.map.userData?.keep) m.map.dispose(); m.dispose(); } }); root.removeFromParent(); }
// Частицы: следы, брызги, конфетти. Рисуются только живые, память в кадре не выделяется.
const RGB = new Map(), rgb = c => { let q = RGB.get(c); if (!q) { const k = new T.Color(c); RGB.set(c, q = [k.r, k.g, k.b]); } return q; }, NO = {}, BO = {};
export class Particles {
  constructor(scene, n = 420) {
    this.n = n; this.p = []; this.i = 0; this.live = 0; this.mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ toneMapped: true }), n); this.mesh.frustumCulled = false; this.mesh.userData.shared = true;
    this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor]) a.setUsage(T.DynamicDrawUsage); this.mesh.count = 0; this.mesh.visible = false;
    for (let i = 0; i < n; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, s: 0, l: 0, L: 1, flat: false, r: 0, w: 0, c: rgb('#fff') }); this.d = new T.Object3D(); scene.add(this.mesh);
  }
  emit(x, y, z, o = NO) { const q = this.p[this.i]; if (q.l <= 0) this.live++; q.x = x; q.y = y; q.z = z; q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0; q.g = o.g ?? 0; q.s = o.s || .06; q.l = q.L = o.l || .6; q.flat = !!o.flat; q.r = Math.random() * 6; q.w = o.flat ? 6 : 0; q.c = rgb(o.col || '#fff'); this.i = (this.i + 1) % this.n; }
  burst(x, y, z, n, cols, o = NO) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, v = (o.v || 2) * (.4 + Math.random() * .8); const q = BO; q.flat = o.flat; q.col = cols[k % cols.length]; q.vx = Math.cos(a) * v; q.vz = Math.sin(a) * v; q.vy = (o.up || 3) * (.5 + Math.random() * .8); q.g = o.g ?? 9; q.s = (o.s || .06) * (.6 + Math.random() * .8); q.l = (o.l || .9) * (.7 + Math.random() * .6); this.emit(x, y, z, q); } }
  update(dt) {
    const m = this.mesh; if (!this.live) { m.visible = false; m.count = 0; return; } const d = this.d, col = m.instanceColor.array; let j = 0;
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i]; if (q.l <= 0) continue; q.l -= dt; if (q.l <= 0) { this.live--; continue; }
      q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.r += q.w * dt; const s = q.s * Math.min(1, q.l / q.L * 1.6);
      d.position.set(q.x, q.y, q.z); d.rotation.set(q.r, q.r * .7, 0); if (q.flat) d.scale.set(s * 1.4, s * .25, s); else d.scale.set(s, s, s); d.updateMatrix(); d.matrix.toArray(m.instanceMatrix.array, j * 16); col[j * 3] = q.c[0]; col[j * 3 + 1] = q.c[1]; col[j * 3 + 2] = q.c[2]; j++;
    }
    m.count = j; m.visible = j > 0; for (const [a, k] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, j * k); a.needsUpdate = true; }
  }
}
