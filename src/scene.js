// Фон меню: нарисованный остров вместо 3D-поляны, герой стоит на нём живым 3D. Картинка едет вместе с героем, трава всегда у него под ногами.
// Пока большая картинка грузится, видна её крошечная копия (она прямо в коде), потом мягко проступает настоящая.
import { T, add } from './kit.js';
// адрес, ширина/высота, середина лужайки в долях картинки, крошечная копия
const BG = {
  p: { u: '/bg/home-p.webp', a: 1080 / 1920, g: [.5, .605], t: 'UklGRgQBAABXRUJQVlA4IPgAAABwBgCdASoSACAAPrVIoEunI6MhsBgIAOAWiWwAnTLrnpiDaEDxAPX/AO/V97rVxXeRoyDmtSYhZhgoiwAA/IFALYbEXyXjurzPkxFGILL3Mlervcr/wlYPzQn2VSu2XrDL4X7Zi3KzmSKJbfl4z+Mp3Ec0b//polnoWYMhrTnjh8Oi85/wnj9LBfnuZ0Wc2q/uy1WT/2SVSAT/ckqMAaTqgdUkw7CWwP+7rrxVe9itjDG4OVYscUE30MGie6+3UhmFKE5QZNrJ9555W2ii+LV71rQmUN8AD/7cxxP/Sg3GuXTvz1bwJCPPOMexuwxGlZ7rElOkbAAAAA==' },
  l: { u: '/bg/home-l.webp', a: 1920 / 1080, g: [.27, .73], t: 'UklGRvIAAABXRUJQVlA4IOYAAABQBgCdASogABIAPrVKnkmnJCKhMAgA4BaJbACdMxx5itZrmgJDqhylIoiBMuyi/MoUcUYWlRdOPotIAAD+8EdySq6F2xl19aU2gftRwNRqq9d1gqmMbBOXOpAKnSM6n3VoxE8R2URP6UOhc6tFpujDdS16OkgB/khM2/9INu9ndfIx86uXBvypOvhzXa4RBY2ONaiJVLkQ8oaeb5r4oHcqpfPyMUW/K3w8q5H61us4t+4IRn9VQTcVnyEktbIkIDpCXE1rIMhruyBMyUNL2UxiQzRg8Wx6t0QAWDDJk21tf5SYsQAAAA==' }
};
const load = u => new Promise((ok, no) => { const im = new Image(); im.onload = () => (im.decode ? im.decode() : Promise.resolve()).catch(() => { }).then(() => ok(im)); im.onerror = no; im.src = u; });
const tex = im => { const t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t; };
export function initScene(view, menu) {
  const g = new T.Group(), geo = new T.PlaneGeometry(1, 1), pl = [0, 1].map(i => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = i - 9; m.frustumCulled = false; m.visible = false; g.add(m); return m; }), Z = 150;
  g.position.z = -Z; g.visible = false; view.cam.add(g); let k = '', fade = 1;
  const floor = add(menu.g, new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#12401c', opacity: .42, depthWrite: false }), 0, .19, 0); floor.receiveShadow = true; floor.castShadow = false;
  const put = (m, t) => { const had = !!m.material.map; m.material.map = t; if (!had) m.material.needsUpdate = true; m.visible = true; };
  for (const q in BG) load('data:image/webp;base64,' + BG[q].t).then(im => { BG[q].low = tex(im); });
  // настоящая картинка: по одной за раз, только нужного положения экрана
  const want = q => { const b = BG[q]; if (b.on) return; b.on = 1; const go = n => load(b.u).then(im => { b.tex = tex(im); view.r.initTexture(b.tex); }, () => n && setTimeout(go, 4000, n - 1)); go(3); };
  want(innerWidth > innerHeight * 1.05 ? 'l' : 'p'); // начинаем сразу, пока на экране заставка
  // 3D-поляна больше не строится: меню легче и открывается быстрее
  const stub = () => ({ root: new T.Group(), update() { }, dispose() { } }), kill = menu.kill, ring = new T.RingGeometry(.4, .5, 40).rotateX(-Math.PI / 2);
  menu.build = function () { if (this.hole) return; this.hole = stub(); this.far = stub(); this.rings = [0, 1, 2, 3].map(() => { const r = new T.Mesh(ring, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .7, depthWrite: false })); r.visible = false; this.g.add(r); return r; }); this.g.add(floor); view.scene.add(this.g); g.visible = view.flat = true; };
  menu.kill = function () { kill.call(this); g.visible = view.flat = false; };
  const render = view.render; view.render = function (dt, s) {
    if (!g.visible) return render.call(this, dt, s); if (!this.moved) this.move(dt, s); const q = this.w > this.h * 1.05 ? 'l' : 'p', b = BG[q]; want(q);
    const has = b.tex ? 1 : 0; if (k !== q + has) { const same = k[0] === q; k = q + has; if (b.low) put(pl[0], b.low); if (has) { put(pl[1], b.tex); fade = same ? 0 : 1; } else pl[1].visible = false; if (!b.low) k = ''; }
    if (fade < 1) fade = Math.min(1, fade + dt * 3); pl[1].material.opacity = fade; pl[0].visible = !!pl[0].material.map && (fade < 1 || !has);
    const w = this.w, h = this.h, [px, py] = this.project(0, .19, .15), [gx, gy] = b.g, cov = Math.max(w, h * b.a), W = Math.min(cov * 1.4, Math.max(cov, px / gx, (w - px) / (1 - gx), py / gy * b.a, (h - py) / (1 - gy) * b.a)), H = W / b.a;
    const x0 = Math.min(0, Math.max(w - W, px - gx * W)), y0 = Math.min(0, Math.max(h - H, py - gy * H)), u = 2 * Z * Math.tan(this.cam.fov * Math.PI / 360) / h; for (const m of pl) { m.scale.set(W * u, H * u, 1); m.position.set((x0 + W / 2 - w / 2) * u, (h / 2 - y0 - H / 2) * u, 0); }
    return render.call(this, dt, s);
  };
}
