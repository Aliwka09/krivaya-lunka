// Приглашение: свои кнопки открывают мессенджер сразу. Системное окно «Поделиться» на айфоне сначала само грузит страницу игры
// ради картинки, поэтому ему отдаём только текст, а пока оно открыто, игра не рисует кадры и не отнимает у него процессор.
let box, U = '', T = '', busy = false, note = () => { };
export const sharing = () => busy;
const close = () => box.classList.remove('on');
const freeze = p => { busy = true; const end = () => { busy = false; }; p.then(end, end); setTimeout(end, 20000); };
const copy = async () => { try { await navigator.clipboard.writeText(U); note('Ссылка скопирована'); close(); } catch { box.classList.add('on'); const i = box.querySelector('input'); i.focus(); i.select(); i.setSelectionRange(0, 99); note('Выдели и скопируй ссылку'); } };
function build() {
  box = document.createElement('div'); box.id = 'inv'; box.className = 'ovl'; box.innerHTML = `<div class="card pan"><h2>Позвать друга</h2><b class="cd"></b><input readonly aria-label="Ссылка на комнату"><div class="ways"><a class="btn green" data-w="wa">WhatsApp</a><a class="btn blue" data-w="tg">Telegram</a><button class="btn yel" data-w="copy"><svg class="ic ic-copy"></svg>Скопировать</button><button class="btn cream" data-w="more"><svg class="ic ic-send"></svg>Другое</button></div><button class="btn cream wide" data-w="x">Закрыть</button></div>`; document.body.append(box);
  box.addEventListener('click', e => { const w = e.target.closest('[data-w]')?.dataset.w; if (e.target === box || w === 'x' || w === 'wa' || w === 'tg') setTimeout(close, w === 'wa' || w === 'tg' ? 400 : 0); else if (w === 'copy') copy(); else if (w === 'more') { const p = navigator.share({ text: T }); freeze(p); p.then(close, () => { }); } });
  if (!navigator.share) { box.querySelector('[data-w=more]').remove(); box.querySelector('[data-w=copy]').style.gridColumn = '1 / -1'; }
}
function prep(code, say) {
  if (!box) build(); note = say; U = location.origin + '/?r=' + code; T = `Заходи играть в Party Golf, комната ${code}: ${U}`; box.querySelector('.cd').textContent = code; box.querySelector('input').value = U;
  const phone = /iPhone|iPad|Android/i.test(navigator.userAgent), t = encodeURIComponent(T); // на телефоне сразу приложение, без промежуточной страницы
  box.querySelector('[data-w=wa]').href = phone ? 'whatsapp://send?text=' + t : 'https://web.whatsapp.com/send?text=' + t; box.querySelector('[data-w=tg]').href = phone ? 'tg://msg?text=' + t : 'https://t.me/share/url?url=' + encodeURIComponent(U);
  if (!phone) for (const a of box.querySelectorAll('a')) a.target = '_blank', a.rel = 'noopener'; 
}
export const invite = (code, say) => { prep(code, say); box.classList.add('on'); };
export const copyLink = (code, say) => { prep(code, say); copy(); };
