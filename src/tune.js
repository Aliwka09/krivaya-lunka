// Нашид в меню. Файл уже тихий: на айфоне громкость из кода не меняется. Грузим целиком после старта игры, поэтому первый вход он не задерживает.
// Айфон даёт играть только тому проигрывателю, который запустили касанием. Файл к этому мигу может ещё грузиться, поэтому запускаем тишину, а потом подменяем.
let el = null, url = window.SND || '', want = false, on = false, armed = false, asked = false;
const still = () => { const n = 4410, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); }; w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 44100, true); v.setUint32(28, 44100, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
const load = () => { if (url || asked) return; asked = true; fetch('/snd/menu.m4a').then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => { url = URL.createObjectURL(b.type.startsWith('audio') ? b : new Blob([b], { type: 'audio/mp4' })); apply(); }).catch(() => { asked = false; }); };
function apply() {
  if (!el || !armed) return; if (!want || !on || document.hidden) { if (!el.paused) el.pause(); return; } if (!url) return load();
  if (el.dataset.k !== 'n') { el.dataset.k = 'n'; el.src = url; } if (el.paused) el.play().catch(() => { armed = false; }); // не дали: запустит следующее касание
}
// Касание: здесь айфон разрешает звук
export function tuneTouch() {
  if (!on || !want || armed && !el.paused) return; if (!el) { el = new Audio(); el.loop = true; el.setAttribute('playsinline', ''); el.disableRemotePlayback = true; }
  if (url) { if (el.dataset.k !== 'n') { el.dataset.k = 'n'; el.src = url; } } else { load(); if (!el.dataset.k) { el.dataset.k = 's'; el.src = still(); } } el.play().then(() => { armed = true; apply(); }).catch(() => { });
}
// menu: открыто меню, а не лунка. mus: музыка включена в настройках
export function tune(menu, mus) { want = menu; on = !!mus; apply(); }
export const tuneLoad = () => { if (on) load(); };
export const tuneState = () => ({ want, on, armed, url: !!url, playing: !!el && !el.paused && el.dataset.k === 'n', t: el?.currentTime || 0 });
document.addEventListener('visibilitychange', apply);
