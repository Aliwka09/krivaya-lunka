// Память вопросов «Мусабаки»: все виденные номера от давних к недавним. Лежит в телефоне (lunkaQ) и сжато едет вместе с аккаунтом.
import { unpack } from '../shared/ask.js';
const KEY = 'lunkaQ', B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; let mem = [];
const read = () => { try { const s = localStorage.getItem(KEY); if (s) mem = unpack(JSON.parse(s)); } catch { } return mem; }, write = l => { mem = l; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { } };
// Для сервера: номера слитно, h001f002
export const qrecent = () => read().join('');
export function qsaw(ids) { let l = read(), ch = false; for (const x of unpack(ids)) { if (l.lastIndexOf(x) > l.length - 30 && l.includes(x)) continue; l = [...l.filter(y => y !== x), x]; ch = true; } if (ch) write(l); }
// Для аккаунта: по биту на вопрос, «h:AbC.f:...». Порядок теряется, он нужен только когда видено уже всё
export function qbits(l = read()) { const o = {}; for (const x of l) { const a = o[x[0]] ||= [], n = +x.slice(1), i = n / 6 | 0; a[i] = (a[i] || 0) | 1 << n % 6; } return Object.keys(o).sort().map(k => k + ':' + Array.from(o[k], v => B[v || 0]).join('')).join('.'); }
export function qids(s) { const l = []; if (typeof s === 'string') for (const p of s.split('.')) if (/^[a-z]:[\w-]+$/.test(p)) [...p.slice(2)].forEach((c, i) => { const v = B.indexOf(c); for (let b = 0; b < 6; b++) if (v >> b & 1) l.push(p[0] + String(i * 6 + b).padStart(3, '0')); }); return l; }
export const qjoin = (a, b) => qbits([...new Set([...qids(a), ...qids(b)])]);
// С другого телефона приехали виденные там вопросы: встают в начало, как давние
export function qtake(s) { const l = read(), h = new Set(l), a = qids(s).filter(x => !h.has(x)); if (a.length) write([...a, ...l]); }
