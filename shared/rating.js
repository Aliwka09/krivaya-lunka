// Рейтинг. points не знает о режимах: ей нужен готовый список мест, одинаковое место значит ничья.
// l: [{ id, place, aces, fin }], place от нуля, fin: доиграл матч. Возвращает [{ id, pts, win }]
export const points = l => l.map(p => {
  let s = (p.fin ? 2 : 0) + 5 * (p.aces || 0); for (const q of l) if (q !== p) s += q.place > p.place ? 10 : q.place === p.place ? 5 : 0;
  return { id: p.id, pts: s, win: p.fin && p.place === 0 && l.some(q => q.place > 0) ? 1 : 0 };
});
// Места классического режима: меньше ударов, потом больше попаданий с первого раза, потом кто быстрее
const total = p => p.sc.reduce((a, b) => a + (b || 0), 0);
export const classic = l => l.map(p => l.filter(q => (total(q) - total(p) || p.best - q.best || (q.tm || 0) - (p.tm || 0)) < 0).length);
// Номер недели: она начинается в понедельник в 00:00 по Алматы (UTC+5)
export const WEEK = 7 * 864e5, weekOf = ms => Math.floor((ms + 5 * 36e5 + 3 * 864e5) / WEEK), weekEnd = w => (w + 1) * WEEK - 5 * 36e5 - 3 * 864e5;
