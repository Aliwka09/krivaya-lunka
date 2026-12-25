// Ник и ПИН: одни и те же правила в форме входа и на сервере.
const HID = /[\u115f\u1160\u3164\uffa0]/; // «буквы», которых не видно
// Возвращает аккуратный ник или '' (буквы любых языков, цифры, пробел, - и _; от 2 до 12 знаков)
export function cleanNick(v) {
  if (typeof v !== 'string' || v.length > 80) return ''; const s = v.normalize('NFKC').replace(/ +/g, ' ').trim(), n = [...s].length;
  return n < 2 || n > 12 || HID.test(s) || !/^[\p{L}\p{M}\p{Nd} _-]+$/u.test(s) || !/[\p{L}\p{Nd}]/u.test(s) || /\p{M}{3}/u.test(s) ? '' : s;
}
// Ключ уникальности: без регистра, а похожие русские и латинские буквы считаются одной, чтобы никто не взял ник-двойник
const TWIN = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i' };
export const nickKey = s => s.toLowerCase().normalize('NFKC').replace(/[аеорсухі]/g, c => TWIN[c]);
export const goodPin = v => typeof v === 'string' && /^[0-9]{4,8}$/.test(v);
