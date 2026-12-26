// Банк вопросов: форма, длины, баланс, повторы. node test/quiz.mjs
import assert from 'node:assert';
const { CATS, QUIZ } = await import('../shared/quiz.js');
const bad = [], ck = (ok, m) => { if (!ok) bad.push(m); }, len = s => [...s].length, norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const MIN = { halal: 90, fiqh: 120, prophets: 90, quran: 45, sira: 45, adab: 35, iman: 35, calendar: 25 }, ids = new Set, texts = new Map, cats = new Set(CATS.map(c => c.id));
ck(cats.size === CATS.length && CATS.every(c => c.n), 'разделы'); ck(QUIZ.length >= 450, 'всего мало: ' + QUIZ.length);
for (const x of QUIZ) { const m = s => `${x.id}: ${s} | ${x.q}`;
  ck(/^[a-z]\d{3}$/.test(x.id) && !ids.has(x.id), m('id')); ids.add(x.id); ck(cats.has(x.k), m('раздел')); ck([1, 2, 3].includes(x.d), m('сложность'));
  const n = norm(x.q); ck(!texts.has(n), m('повтор ' + texts.get(n))); texts.set(n, x.id);
  ck(len(x.q) >= 3 && len(x.q) <= 110, m('длина вопроса ' + len(x.q))); ck(len(x.w) >= 10 && len(x.w) <= 110, m('длина пояснения ' + len(x.w))); ck(x.s && len(x.s) <= 60, m('источник'));
  ck(Array.isArray(x.a) && x.a.length === (x.t === 'q' ? 4 : 2) && ['hh', 'yn', 'q'].includes(x.t), m('варианты')); ck(Number.isInteger(x.c) && x.c >= 0 && x.c < x.a.length, m('c'));
  ck(new Set(x.a.map(norm)).size === x.a.length, m('варианты повторяются')); for (const a of x.a) ck(len(a) >= 1 && len(a) <= 34, m('длина варианта ' + a)); if (x.t === 'hh') ck(x.a[0] === 'Халяль' && x.a[1] === 'Харам', m('hh'));
  for (const s of [x.q, x.w, x.s, ...x.a]) { ck(!/[\u2012-\u2015\u2212]/.test(s), m('длинное тире')); ck(!/ {2}|^\s|\s$|undefined/.test(s), m('пробелы')); ck(!/[а-яёәіңғүұқөһ][a-z]|[a-z][а-яё]/i.test(s), m('латиница внутри слова')); ck(!/Пророк(а|у|ом|е)?(?= (сказал|запретил|любил|велел|Мухаммад(?!(а|у|ом)? ﷺ)))/.test(s.replace(/Мухаммада\?/, '')), m('нет ﷺ')); } }
const by = (f, l = QUIZ) => l.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + 1, o), {}), cat = by(x => x.k);
for (const [k, n] of Object.entries(MIN)) ck(cat[k] >= n, `в разделе ${k} мало: ${cat[k]}`);
const share = t => { const l = QUIZ.filter(x => x.t === t); return l.filter(x => x.c === 0).length / l.length; };
for (const t of ['hh', 'yn']) ck(share(t) > .4 && share(t) < .6, `перекос ${t}: первый вариант верен в ${(share(t) * 100).toFixed(0)}%`);
const Q = QUIZ.filter(x => x.t === 'q'), longest = Q.filter(x => x.a.every((a, i) => i === x.c || len(a) < len(x.a[x.c]))).length / Q.length, pos = by(x => x.c, Q);
ck(longest < .4, `верный слишком часто самый длинный: ${(longest * 100).toFixed(0)}%`); for (let i = 0; i < 4; i++) ck(pos[i] / Q.length > .18, 'перекос места ' + i);
const d = by(x => x.d); ck([1, 2, 3].every(k => d[k] >= 130), 'на каждый уровень нужно не меньше 130');
console.log('всего', QUIZ.length); for (const c of CATS) console.log(' ', c.n + ':', cat[c.id], JSON.stringify(by(x => 'd' + x.d, QUIZ.filter(x => x.k === c.id)))); console.log('типы', JSON.stringify(by(x => x.t)), 'сложность', JSON.stringify(d)); console.log(`первый вариант верен: халяль/харам ${(share('hh') * 100).toFixed(0)}%, да/нет ${(share('yn') * 100).toFixed(0)}%; верный самый длинный ${(longest * 100).toFixed(0)}% из ${Q.length}`);
if (bad.length) { console.error(bad.join('\n')); console.error('ошибок', bad.length); } assert(!bad.length); console.log('ok');
