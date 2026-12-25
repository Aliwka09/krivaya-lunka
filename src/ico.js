// Объёмные значки. ico('coin') отдаёт готовую разметку; старая запись <svg><use href="#i-coin"/></svg> где угодно на странице превращается в новый значок сама.
// Набор рисует art/icons3d.py, собирает art/icons_pack.py (он же правит список ниже и src/ico.css).
const NAMES = 'coin gift bag cup crown flag bot two lock tag gear map pause face check cross copy send eye hand ball q snd mus vib home again freeze cube reverse giant kick ink magnet tomato gust luck m-classic m-race m-chaos m-out m-quiz help-friend help-half help-swap help-time time yes no w-meadow w-lava w-winter w-beach w-candy w-space w-desert w-city w-noor lantern w-mix';
export const ICO = new Set(NAMES.split(' '));
export const ico = (k, big) => ICO.has(k) ? `<svg class="ic ic-${k}${big ? ' lg' : ''}" aria-hidden="true"></svg>` : `<svg aria-hidden="true"><use href="#i-${k}"/></svg>`;
function swap(u) { const k = (u.getAttribute('href') || '').slice(3), s = u.parentNode; if (s?.localName === 'svg' && s.childElementCount === 1 && ICO.has(k)) { s.classList.add('ic', 'ic-' + k); s.setAttribute('aria-hidden', 'true'); u.remove(); } }
const scan = e => { if (e.nodeType === 1) for (const u of e.querySelectorAll('use[href^="#i-"]')) swap(u); };
// запускает main.js один раз. Картинка раскодирована до первого экрана, поэтому значки не мигают; дольше полутора секунд не ждём
export function initIco() {
  scan(document.body); new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1 && n.firstElementChild) scan(n.localName === 'svg' ? n.parentNode || n : n); }).observe(document.body, { childList: true, subtree: true });
  return Promise.race([new Promise(r => setTimeout(r, 1500)), (() => { const s = document.createElement('i'), im = new Image(); s.className = 'ic'; document.body.append(s); im.src = getComputedStyle(s).backgroundImage.replace(/^url\(["']?|["']?\)$/g, ''); s.remove(); return im.decode().catch(() => { }); })()]);
}
