// Объёмные значки. ico('coin') отдаёт готовую разметку; старая запись <svg><use href="#i-coin"/></svg> где угодно на странице превращается в новый значок сама.
// Набор рисует Gemini (листы в art/gem), собирает art/gem.sh: режет, пишет public/ico*.webp, src/ico.css и список ниже.
const NAMES = 'coin gift bag cup crown flag bot two lock tag gear map pause face check cross copy send eye hand ball q snd mus vib home again freeze cube reverse giant kick ink magnet tomato gust luck m-classic m-race m-chaos m-out m-quiz help-friend help-half help-swap help-time time yes no w-meadow w-lava w-winter w-beach w-candy w-space w-desert w-city w-noor lantern w-mix sand fog mix heavy shield d-easy d-mid d-hard d-all door star w-ocean w-park o-gate o-orb o-post o-disc o-hill o-grav o-cannon ward w-jungle w-toys o-tilt o-laser o-walk o-jet o-pipe o-spring soap blind ghost mirror help-chance help-hint gold flash streak free plus shuf ice';
// Ещё не нарисованные значки: пока вместо них готовые. Появится рисунок с таким именем в списке, замена отпадёт сама
const ALT = { gold: 'star', flash: 'm-race', streak: 'crown', free: 'flag', plus: 'time' };
export const ICO = new Set(NAMES.split(' '));
export const ico = (k, big) => ICO.has(k = ICO.has(k) ? k : ALT[k] || k) ? `<svg class="ic ic-${k}${big ? ' lg' : ''}" aria-hidden="true"></svg>` : `<svg aria-hidden="true"><use href="#i-${k}"/></svg>`;
function swap(u) { const k = (u.getAttribute('href') || '').slice(3), s = u.parentNode; if (s?.localName === 'svg' && s.childElementCount === 1 && ICO.has(k)) { s.classList.add('ic', 'ic-' + k); s.setAttribute('aria-hidden', 'true'); u.remove(); } }
const scan = e => { if (e.nodeType === 1) for (const u of e.querySelectorAll('use[href^="#i-"]')) swap(u); };
// запускает main.js один раз. Картинка раскодирована до первого экрана, поэтому значки не мигают; дольше полутора секунд не ждём
export function initIco() {
  scan(document.body); new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) if (n.nodeType === 1 && n.firstElementChild) scan(n.localName === 'svg' ? n.parentNode || n : n); }).observe(document.body, { childList: true, subtree: true });
  const st = getComputedStyle(document.documentElement), url = t => t.replace(/^\s*url\(["']?|["']?\)\s*$/g, ''), get = u => { const i = new Image(); i.src = u; return (i.decode ? i.decode() : Promise.resolve()).catch(() => { }); }, s = document.createElement('i'); s.className = 'ic'; document.body.append(s); const main = url(getComputedStyle(s).backgroundImage); s.remove();
  return Promise.race([new Promise(r => setTimeout(r, 1500)), Promise.all([main, innerWidth > innerHeight * 1.05 ? '/bg/home-l.webp' : '/bg/home-p.webp', ...['red-w', 'yel-w', 'yel', 'yel-s', 'blue', 'navy'].map(k => url(st.getPropertyValue('--p-' + k)))].filter(Boolean).map(get))]);
}
