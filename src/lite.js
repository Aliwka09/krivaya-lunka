// Плавность. Облегчённый свет для телефонов, готовая тень неподвижных предметов и прогрев: всё, что появится в игре, рисуется один раз заранее.
import * as T from 'three';
import { gfx } from './kit.js';
const Q = typeof location !== 'undefined' ? location.search : '', touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
export const LITE = /[?&]lite=0/.test(Q) ? false : /[?&]lite/.test(Q) || touch;
export const STILL = 2; // слой неподвижных предметов
if (LITE) {
  const C = T.ShaderChunk, swap = (k, a, b, v) => { const s = C[k], i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) return; C[k] = s.slice(0, i) + v + s.slice(j); };
  // Тень: 9 обращений к карте вместо 16, край ровный и мягкий
  swap('shadowmap_pars_fragment', '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', '#elif defined( SHADOWMAP_TYPE_VSM )', `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
    vec2 tx = vec2( 1.0 ) / shadowMapSize, st = shadowCoord.xy * shadowMapSize, fr = fract( st ), u0 = ( floor( st ) + 0.5 ) * tx; vec3 wx = vec3( 1.0 - fr.x, 1.0, fr.x ), wy = vec3( 1.0 - fr.y, 1.0, fr.y );
    #define SH( a, b ) texture2DCompare( shadowMap, u0 + vec2( a, b ) * tx, shadowCoord.z )
    shadow = 0.25 * ( wy.x * ( wx.x * SH( -1.0, -1.0 ) + SH( 0.0, -1.0 ) + wx.z * SH( 1.0, -1.0 ) ) + wx.x * SH( -1.0, 0.0 ) + SH( 0.0, 0.0 ) + wx.z * SH( 1.0, 0.0 ) + wy.z * ( wx.x * SH( -1.0, 1.0 ) + SH( 0.0, 1.0 ) + wx.z * SH( 1.0, 1.0 ) ) );
  `);
  // Матовым поверхностям блик от солнца не считаем: на глаз не видно, а это самая дорогая часть света. На сэкономленное поднята чёткость
  const L = 'lights_physical_pars_fragment'; C[L] = C[L].replace('reflectedLight.directSpecular += irradiance * BRDF_GGX(', 'if ( material.roughness < 0.5 ) reflectedLight.directSpecular += irradiance * BRDF_GGX(')
    .replace('computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );', 'if ( material.roughness < 0.5 ) computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering ); else singleScattering = material.specularColor;');
  // Рассеянный свет комнаты: формула вместо картинки. Блестящее (мячи, кубики) отражает как раньше
  const E = 'float roomLight( vec3 n ) { return 0.835 + dot( n, vec3( 0.057, 0.544, 0.405 ) ) + 0.386 * n.y * n.y; }\n', k = 'envmap_physical_pars_fragment';
  C[k] = C[k].replace('#ifdef USE_ENVMAP', '#ifdef USE_ENVMAP\n' + E).replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );', 'vec4 envMapColor = vec4( vec3( roomLight( worldNormal ) ), 1.0 );').replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', 'vec4 envMapColor; if ( roughness > 0.5 ) envMapColor = vec4( vec3( roomLight( reflectVec ) ), 1.0 ); else envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );');
}
// Неподвижное (поле, борта, деревья) отбрасывает одну и ту же тень. Рисуем её один раз, а в каждом кадре копируем и добавляем только то, что движется.
export function stillShadows(r) {
  const sm = r.shadowMap, orig = sm.render, gl = r.getContext(), clear = r.clear; let keep = null, ok = false;
  const fb = t => r.properties.get(t).__webglFramebuffer;
  const copy = (a, b) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(a)); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(b)); gl.blitFramebuffer(0, 0, a.width, a.height, 0, 0, b.width, b.height, gl.COLOR_BUFFER_BIT, gl.NEAREST); r.state.bindFramebuffer(gl.FRAMEBUFFER, null); r.state.bindFramebuffer(gl.FRAMEBUFFER, fb(b)); };
  sm.render = function (lights, scene, cam) {
    const l = lights[0]; if (!lights.length || !l.shadow || !cam.layers.test(LAY)) return orig.call(this, lights, scene, cam); const m = cam.layers.mask;
    if (ok && keep && l.shadow.map && !gfx.dyn && this.only) { sm.needsUpdate = false; return; } // «Быстро»: тени только у неподвижного, и те уже нарисованы
    if (!ok || !keep || !l.shadow.map || keep.width !== l.shadow.mapSize.x) {
      cam.layers.mask = 1 << STILL; sm.needsUpdate = true; orig.call(this, lights, scene, cam); const w = l.shadow.mapSize.x; if (!keep || keep.width !== w) { keep?.dispose(); keep = new T.WebGLRenderTarget(w, w, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }); }
      const t = r.getRenderTarget(); r.setRenderTarget(keep); copy(l.shadow.map, keep); r.setRenderTarget(t); ok = true;
    }
    this.only = !gfx.dyn; if (!gfx.dyn) { cam.layers.mask = m; return; }
    cam.layers.mask = m & ~(1 << STILL); r.clear = () => { copy(keep, l.shadow.map); clear.call(r, false, true, false); }; sm.needsUpdate = true;
    try { orig.call(this, lights, scene, cam); } finally { r.clear = clear; cam.layers.mask = m; }
  };
  const LAY = new T.Layers(); LAY.set(STILL);
  return { reset() { ok = false; }, lost() { ok = false; keep = null; } };
}
// Видеокарта готовит каждый вид предмета в миг, когда рисует его впервые, и это видно как рывок. Поэтому рисуем всё сразу, пока экран стоит:
// и спрятанное (прицел, лёд, частицы), и то, что за краем кадра. Картинка уходит в уголок 1x1 и тут же перекрывается.
export function prime(r, scene, cam, extra) {
  const back = []; scene.traverse(o => { if (!o.visible || o.frustumCulled || o.isInstancedMesh && !o.count) { back.push([o, o.visible, o.frustumCulled, o.count]); if (!o.isLight) o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; } });
  const s = r.getScissorTest(), t = r.getRenderTarget(); r.setScissorTest(true); r.setScissor(0, 0, 1, 1);
  try { if (extra) r.setRenderTarget(extra); r.render(scene, cam); } finally { r.setScissorTest(s); r.setRenderTarget(t); for (const [o, v, f, n] of back) { o.visible = v; o.frustumCulled = f; if (n !== undefined) o.count = n; } }
}
