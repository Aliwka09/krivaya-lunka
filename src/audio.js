// Все звуки синтезируются на лету, файлов нет.
let ac, out, mus, on = { snd: 1, mus: 1 }, timer, step = 0, world = 'meadow', noise, hush, lastT = -1, lastN = 0;
// Айфон: переключатель «без звука» сбоку глушит звук веб-страниц, а после звонка, Siri или другого приложения звук может замолчать навсегда.
// Поэтому просим режим проигрывателя (старым версиям хватает беззвучной дорожки), а замерший движок собираем заново.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
function session() {
  try { if (navigator.audioSession) { if (navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; return; } } catch { }
  if (!IOS) return; if (!hush) { const n = 4410, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); }; w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 44100, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44); hush = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); hush.loop = true; hush.setAttribute('playsinline', ''); hush.disableRemotePlayback = true; }
  if (hush.paused) hush.play().catch(() => { });
}
function build() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac?.close?.().catch?.(() => { }); } catch { } ac = new A(); lastT = -1; for (const k in LAST) delete LAST[k]; out = ac.createGain(); out.gain.value = .55; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); mus = ac.createGain(); mus.gain.value = .16; mus.connect(out);
  const b = noise = ac.createBuffer(1, ac.sampleRate * .6, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
// Айфон включает звук только в миг, когда палец ОТПУСТИЛИ (touchend, click), а не когда коснулись. Движок, созданный на касании, числится работающим, но молчит:
// поэтому первый вход был немым. Создаём и будим движок только в разрешённый миг, запускаем пустой звук и проверяем, что часы движка правда пошли.
let dead = false, tries = 0, watch = 0;
const start = () => { if (!ac || ac.state === 'closed' || dead) { dead = false; build(); } if (!ac) return; if (ac.state !== 'running') ac.resume().catch(() => { }); try { const b = ac.createBufferSource(); b.buffer = noise; const g = ac.createGain(); g.gain.value = 0; b.connect(g); g.connect(ac.destination); b.start(0); } catch { } };
// Раз в 400 мс после касания: часы стоят, значит движок мёртвый. Дважды собираем заново сами, дальше ждём следующего касания
function check() {
  watch = 0; if (!ac || document.hidden || !on.snd && !on.mus) return; const live = ac.state === 'running' && ac.currentTime > lastT + .05; lastT = ac.currentTime;
  if (live) { tries = 0; dead = false; } else { dead = true; if (tries++ < 2) { start(); lastT = -1; look(); } } lastN = performance.now();
}
const look = () => { if (!watch) watch = setTimeout(check, 400); };
export function unlock(e) {
  if (e?.type === 'pointerup' && e.pointerType !== 'mouse') return; // за ним сразу придёт touchend, он и считается
  if (!on.snd && !on.mus) return mute(); session(); if (!ac || dead || ac.state !== 'running') { start(); lastT = -1; look(); } else if (performance.now() - lastN > 1500) { lastT = ac.currentTime; lastN = performance.now(); look(); }
  if (!timer) timer = setInterval(music, 260);
}
// Всё выключено: не держим звук телефона, пусть играет чужая музыка
function mute() { hush?.pause(); if (ac?.state === 'running') ac.suspend().catch(() => { }); try { if (navigator.audioSession?.type === 'playback') navigator.audioSession.type = 'auto'; } catch { } }
export const setAudio = s => { on = s; if (!s.snd && !s.mus) mute(); else if (ac) session(); else try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } }; export const setWorld = w => { world = w; }; let menu = false; export const inMenu = v => { menu = v; }; // в меню играет нашид (tune.js), синтезатор молчит
export const audioState = () => ac ? ac.state : 'нет';
document.addEventListener('visibilitychange', () => { lastT = -1; if (document.hidden) hush?.pause(); if (!ac) return; document.hidden || !on.snd && !on.mus ? ac.suspend?.().catch?.(() => { }) : ac.resume().catch(() => { }); });
function tone(f, d, { type = 'sine', v = .3, to, at = 0, dst = out, a = .004 } = {}) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(dst); o.start(t); o.stop(t + d + .02); }
function hiss(d, { f = 1200, to, v = .3, q = 1, type = 'bandpass', at = 0 } = {}) { const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b); b.connect(g); g.connect(out); s.start(t); s.stop(t + d); }
const FX = {
  shot(k = .5) { hiss(.06, { f: 2600, v: .25 + k * .3 }); tone(320 + k * 160, .12, { type: 'triangle', v: .3 + k * .25, to: 130 }); },
  wall(k = 3) { const v = Math.min(.34, k * .035); tone(520 + Math.random() * 60, .08, { type: 'triangle', v, to: 260 }); hiss(.03, { f: 1800, v: v * .6 }); },
  bump() { tone(240, .22, { v: .4, to: 720 }); tone(480, .16, { type: 'triangle', v: .18, to: 980 }); },
  mover() { tone(180, .16, { type: 'square', v: .12, to: 80 }); hiss(.07, { f: 700, v: .3 }); },
  load() { tone(300, .12, { type: 'triangle', v: .25, to: 160 }); hiss(.7, { f: 3800, v: .1, q: 2, at: .05 }); },
  cannon() { tone(150, .4, { v: .55, to: 42 }); hiss(.3, { f: 900, to: 180, v: .55, q: .6, type: 'lowpass' }); tone(620, .3, { v: .14, to: 1300, at: .05 }); },
  zap() { tone(1400, .22, { type: 'sawtooth', v: .14, to: 180 }); hiss(.2, { f: 4200, to: 900, v: .3 }); }, jet() { hiss(.55, { f: 500, to: 2600, v: .4, q: .8 }); tone(240, .4, { v: .2, to: 760 }); },
  pad() { tone(260, .32, { v: .35, to: 1040 }); }, portal() { tone(880, .4, { v: .22, to: 220 }); tone(330, .4, { v: .2, to: 1320, at: .06 }); },
  splash() { hiss(.45, { f: 900, to: 260, v: .5, q: .7 }); tone(420, .3, { v: .2, to: 90 }); }, land() { tone(150, .1, { v: .25, to: 70 }); }, lip() { tone(700, .07, { type: 'triangle', v: .25, to: 420 }); tone(560, .07, { type: 'triangle', v: .2, to: 340, at: .07 }); },
  sunk() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .28, { type: 'triangle', v: .26, at: i * .075 })); tone(140, .12, { v: .4, to: 70 }); }, ace() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, .4, { type: 'triangle', v: .26, at: i * .08 })); },
  box() { [660, 880, 1175].forEach((f, i) => tone(f, .14, { type: 'square', v: .09, at: i * .055 })); }, prank() { tone(300, .5, { type: 'sawtooth', v: .13, to: 120 }); tone(620, .3, { v: .2, to: 180, at: .05 }); }, freeze() { [1800, 2300, 2900].forEach((f, i) => tone(f, .3, { v: .12, at: i * .05 })); hiss(.3, { f: 5000, v: .12 }); },
  tomato() { hiss(.22, { f: 700, to: 200, v: .6, q: .6 }); tone(210, .18, { v: .3, to: 60 }); }, gust() { hiss(.9, { f: 500, to: 1500, v: .35, q: 2 }); }, luck() { [784, 988, 1319].forEach((f, i) => tone(f, .2, { type: 'triangle', v: .2, at: i * .07 })); },
  tap() { tone(540, .06, { type: 'triangle', v: .16, to: 420 }); }, coin() { tone(988, .08, { type: 'square', v: .09 }); tone(1319, .22, { type: 'square', v: .09, at: .07 }); }, no() { tone(210, .16, { type: 'square', v: .1, to: 150 }); }, tick() { tone(700, .07, { type: 'triangle', v: .2 }); }, go() { tone(1050, .3, { type: 'triangle', v: .28 }); }, emo() { tone(700, .1, { v: .16, to: 1000 }); }
};
const LAST = {}; // один и тот же звук не чаще раза в 45 мс: четыре мяча у борта не засыпают телефон узлами
export function sfx(n, k) { if (!ac || !on.snd || ac.state !== 'running' || ac.currentTime - LAST[n] < .045) return; LAST[n] = ac.currentTime; try { FX[n]?.(k); } catch { } }
export const buzz = ms => { if (on.vib) try { navigator.vibrate?.(ms); } catch { } };
const SC = { meadow: [0, 2, 4, 7, 9], lava: [0, 3, 5, 7, 10], winter: [0, 2, 4, 7, 11], beach: [0, 4, 5, 7, 9], candy: [0, 2, 4, 7, 9], space: [0, 2, 5, 7, 10], desert: [0, 1, 4, 5, 7], city: [0, 3, 5, 6, 10], noor: [0, 1, 4, 5, 8], ocean: [0, 2, 4, 6, 9], park: [0, 4, 5, 7, 11], jungle: [0, 3, 5, 7, 8], toys: [0, 2, 4, 5, 9] }, RT = { meadow: 196, lava: 165, winter: 220, beach: 208, candy: 233, space: 175, desert: 185, city: 147, noor: 196, ocean: 185, park: 220, jungle: 165, toys: 247 }, CH = [0, 3, 4, 2];
let mel = 3; function music() { if (menu || !ac || !on.mus || ac.state !== 'running' || document.hidden) return; const s = step++ % 32, sc = SC[world], rt = RT[world], note = i => rt * 2 ** ((sc[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12), ch = CH[Math.floor(s / 8)]; if (s % 8 === 0) { tone(note(ch) / 2, 1.9, { v: .5, dst: mus, a: .03 }); for (const k of [0, 2, 4]) tone(note(ch + k), 1.8, { type: 'triangle', v: .16, dst: mus, a: .12 }); } if (s % 4 === 2) tone(note(ch) / 2, .3, { v: .3, dst: mus }); if ([0, 2, 3, 5, 6].includes(s % 8) && Math.random() < .72) { mel = Math.max(3, Math.min(11, mel + Math.round((Math.random() - .5) * 4))); tone(note(mel), .55, { type: 'triangle', v: .3, dst: mus }); } }
