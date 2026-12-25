// Контактные листы товаров: bundle собирает test/sheet.py
import { T, add } from '../src/kit.js';
import { BallModel } from '../src/chars.js';
import * as CAT from '../src/catalog.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(r.domElement); r.toneMapping = T.ACESFilmicToneMapping; r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
const s = new T.Scene(); s.background = new T.Color('#8fcf6a'); s.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .35;
s.add(new T.HemisphereLight('#dff1ff', '#b7d98a', 1.3)); const d = new T.DirectionalLight('#fff3dc', 2.7); d.position.set(-4, 8, 5); d.castShadow = true; d.shadow.mapSize.set(512, 512); s.add(d);
const fl = add(s, new T.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#7cc45c' }), 0, -1, 0); fl.castShadow = false;
const cam = new T.PerspectiveCamera(26, 1, .1, 60), CAMS = { shop: [0, 1.6, 8, .3], game: [0, 9.6, 8.6, 0], side: [6, 2.4, 5.4, .2], back: [0, 6, -7, .2] };
window.CAT = CAT; window.BallModel = BallModel;
// cells: [{look, v:'shop', mode, lean:[dx,dy], name}]
window.sheet = (cells, cols, cw, zoom = 1) => {
  const rows = Math.ceil(cells.length / cols); r.setSize(cols * cw, rows * cw); r.setScissorTest(true); const info = [];
  cells.forEach((c, i) => { const m = new BallModel(c.look); m.t = c.blink ?? 1; Object.assign(m.mode, c.mode); for (let k = 0; k < 40; k++) { m.update(c.lean ? .02 : .0001, c.lean ? c.lean[0] * .01 : 0, c.lean ? c.lean[1] * .01 : 0, c.lean ? 9 : 0); } if (c.blink != null) { m.t = c.blink; m.update(0, 0, 0, 0); } m.root.traverse(o => { if (o.isMesh) o.castShadow = o.castShadow; }); s.add(m.root); m.root.rotation.y = c.yaw || 0; const q = CAMS[c.v || 'shop']; cam.position.set(q[0], q[1], q[2]).multiplyScalar(1 / zoom); cam.lookAt(0, q[3], 0); const x = i % cols * cw, y = (rows - 1 - Math.floor(i / cols)) * cw; r.setViewport(x, y, cw, cw); r.setScissor(x, y, cw, cw); r.info.autoReset = false; r.info.reset(); d.castShadow = false; r.render(s, cam); info.push([c.name, r.info.render.calls - 1, r.info.render.triangles]); d.castShadow = true; r.render(s, cam); m.dispose(); });
  return info;
};
window.sheetM = m => { s.add(m.root); r.render(s, cam); }; window.MEM = () => r.info.memory; // проверка утечек
window.READY = 1;
