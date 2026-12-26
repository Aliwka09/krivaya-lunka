// Версия протокола. Поднять PROTO, если меняются сообщения или физика. Карты учитываются сами:
// у игроков с разными картами мяч катился бы по-разному, поэтому в одну комнату их не пускаем.
import { MAPS } from './maps.js';
export const PROTO = 13;
let h = 2166136261; for (const c of JSON.stringify(MAPS)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
export const VER = PROTO + '.' + (h >>> 0).toString(36);
