// Каталог магазина. rar: 0 обычный, 1 редкий, 2 эпический, 3 легендарный
// Цена: по редкости и разделу (следы и шапки чуть дешевле героев), p задаёт свою.
export const PRICE = { c: [150, 400, 950, 2200], b: [120, 350, 850, 2000], h: [120, 350, 850, 2000], t: [120, 300, 800, 1800] };
const mk = k => (id, n, rar, x = {}) => ({ id, n, rar, price: x.free ? 0 : x.p || PRICE[k][rar], ...x });
let I = mk('c');
export const CHARS = [
  I('smile', 'Весельчак', 0, { free: 1, col: '#ff5a5f' }), I('goat', 'Козлик', 0, { p: 150, col: '#fdfaf3' }), I('kitty', 'Пушок', 0, { p: 200, col: '#fffaf0' }), I('polar', 'Снежок', 0, { p: 180, col: '#f6faff' }), I('chick', 'Цыпа', 0, { p: 120, col: '#ffd23e' }), I('frog', 'Квак', 0, { col: '#62c447' }), I('cat', 'Барсик', 0, { col: '#f79a35' }),
  I('pig', 'Хрюша', 0, { col: '#ff9db3' }), I('bear', 'Потапыч', 0, { p: 180, col: '#a06a40' }), I('bee', 'Жужа', 0, { p: 180, col: '#ffc91f' }), I('hedge', 'Ёжик', 0, { p: 200, col: '#ffe3b8' }),
  I('panda', 'Панда', 1, { col: '#fbfbf7' }), I('fox', 'Лис', 1, { col: '#f26d24' }), I('peng', 'Пингвин', 1, { p: 350, col: '#2b3f63' }), I('bunny', 'Зайка', 1, { p: 350, col: '#f1e6df' }), I('cow', 'Бурёнка', 1, { col: '#ffffff' }), I('owl', 'Филин', 1, { p: 450, col: '#8d5f45' }), I('camel', 'Верблюд', 1, { p: 450, col: '#dda962' }), I('lamb', 'Барашек', 1, { p: 400, col: '#f7d0b0' }), I('racc', 'Енот', 1, { p: 450, col: '#969eac' }),
  I('wolf', 'Волк', 2, { col: '#74849a' }), I('ninja', 'Ниндзя', 2, { p: 900, col: '#2b2f40' }), I('robot', 'Железяка', 2, { col: '#a9b8c8' }), I('alien', 'Пришелец', 2, { p: 850, col: '#86dd55' }), I('shark', 'Акула', 2, { p: 1000, col: '#5b8fb8' }), I('octo', 'Осьминог', 2, { p: 1000, col: '#b45fe0' }), I('axo', 'Аксолотль', 2, { p: 900, col: '#ffb6ca' }), I('irbis', 'Барс', 2, { p: 1000, col: '#e9e6e2' }),
  I('dino', 'Дино', 3, { p: 1800, col: '#2fae83' }), I('ghost', 'Призрак', 3, { p: 2000, col: '#dbe7ff' }), I('astro', 'Космонавт', 3, { col: '#f3f5f8' }), I('dragon', 'Дракон', 3, { p: 2600, col: '#dc3047' })];
I = mk('b');
export const BALLS = [
  I('own', 'Родной', 0, { free: 1 }), I('blue', 'Синий', 0, { free: 1 }), I('mint', 'Мятный', 0, { p: 100 }), I('stripe', 'Полоска', 0), I('dots', 'Горошек', 0), I('beach', 'Пляжный', 0), I('zebra', 'Зебра', 0), I('tennis', 'Теннис', 0, { p: 150 }), I('wool', 'Клубок', 0, { p: 150 }), I('heart', 'Сердечки', 0), I('check', 'Шашечки', 0),
  I('foot', 'Футбол', 1, { p: 400 }), I('basket', 'Баскет', 1), I('volley', 'Волейбол', 1), I('melon', 'Арбуз', 1), I('donut', 'Пончик', 1, { p: 400 }), I('candy', 'Леденец', 1), I('lady', 'Коровка', 1), I('camo', 'Камуфляж', 1, { p: 300 }), I('cookie', 'Печенька', 1), I('kiwi', 'Киви', 1),
  I('tiger', 'Тигр', 2, { p: 800 }), I('eight', 'Восьмёрка', 2, { p: 750 }), I('ice', 'Лёд', 2), I('moon', 'Луна', 2), I('marble', 'Мрамор', 2, { p: 900 }), I('earth', 'Планета', 2, { p: 950 }), I('leo', 'Леопард', 2, { p: 800 }),
  I('disco', 'Диско', 3, { p: 1700 }), I('lava', 'Магма', 3, { p: 1900 }), I('neon', 'Неон', 3), I('galaxy', 'Галактика', 3, { p: 2200 }), I('aurora', 'Сияние', 3, { p: 2000 }), I('gold', 'Золото', 3, { p: 2800 })];
I = mk('h');
export const HATS = [
  I('none', 'Без шапки', 0, { free: 1 }), I('party', 'Колпак', 0, { free: 1 }), I('cap', 'Кепка', 0), I('bucket', 'Панама', 0), I('beanie', 'Вязаная', 0), I('straw', 'Соломенная', 0), I('flower', 'Цветок', 0, { p: 100 }), I('sprout', 'Росток', 0, { p: 100 }), I('bow', 'Бант', 0, { p: 100 }), I('glass', 'Очки', 0, { p: 100 }), I('beret', 'Берет', 0), I('mush', 'Мухомор', 0, { p: 150 }), I('snowb', 'Снеговик', 0, { p: 150 }),
  I('cook', 'Повар', 1), I('phones', 'Наушники', 1, { p: 400 }), I('cowboy', 'Ковбой', 1, { p: 400 }), I('tyub', 'Тюбетейка', 1, { p: 300 }), I('prop', 'Пропеллер', 1), I('grad', 'Академик', 1), I('ushan', 'Ушанка', 1), I('beast', 'Мишка', 1, { p: 300 }), I('wreath', 'Венок', 1, { p: 300 }), I('ant', 'Антенны', 1, { p: 300 }), I('cactus', 'Кактус', 1), I('pelm', 'Пельмени', 1), I('borik', 'Борик', 1), I('stars', 'Звезда', 1, { p: 400 }),
  I('top', 'Цилиндр', 2, { p: 750 }), I('viking', 'Викинг', 2), I('pirate', 'Пират', 2), I('wizard', 'Маг', 2, { p: 950 }), I('duck', 'Уточка', 2, { p: 950 }), I('pilot', 'Лётчик', 2, { p: 750 }), I('cake', 'Тортик', 2, { p: 750 }), I('laurel', 'Лавры', 2, { p: 800 }), I('racer', 'Гонщик', 2), I('tymak', 'Тымак', 2, { p: 900 }),
  I('halo', 'Нимб', 3, { p: 1600 }), I('knight', 'Рыцарь', 3, { p: 1600 }), I('volc', 'Вулкан', 3, { p: 1800 }), I('ufo', 'Тарелка', 3), I('crown', 'Корона', 3, { p: 2500 })];
I = mk('t');
// shape: фигурка на карточке; col: цвета частиц, vy: скорость вверх, flat: плоские листочки, s: размер, seq: цвета идут по очереди
export const TRAILS = [
  I('none', 'Без следа', 0, { free: 1 }), I('dust', 'Пыль', 0, { p: 100, col: ['#e8dcc2', '#cfc0a0'] }), I('mintt', 'Мята', 0, { col: ['#8ff0c8', '#4fd1a5'] }), I('cloud', 'Облачка', 0, { col: ['#ffffff', '#eef4ff', '#dfe9fb'], s: 1.5, vy: .35 }),
  I('bub', 'Пузыри', 1, { col: ['#bfe9ff', '#7fd0ff'], vy: .9 }), I('snow', 'Снег', 1, { col: ['#ffffff', '#d7ecff'], vy: -.1 }), I('leaf', 'Листопад', 1, { col: ['#f08a24', '#e0562f', '#f5c04a', '#9ab23c'], flat: 1, vy: .5 }), I('petal', 'Лепестки', 1, { col: ['#ffc4da', '#ff9dc2', '#fff0f6'], flat: 1, vy: .4, shape: 'leaf' }),
  I('conf', 'Конфетти', 2, { p: 700, col: ['#ff5a5f', '#ffc62e', '#3aa0ff', '#5cc46a'], flat: 1 }), I('fire', 'Огонь', 2, { col: ['#ffd24a', '#ff6a1f', '#d92f1d'], glow: 1, vy: .9 }), I('spark', 'Искры', 2, { col: ['#ffffff', '#8fe3ff', '#3a8bff'], glow: 1, s: .7, vy: 1.4 }), I('love', 'Сердца', 2, { p: 700, col: ['#ff4f7e', '#ff8fb0', '#ff2f5f'], glow: 1, vy: .8, shape: 'heart' }),
  I('star', 'Звёзды', 3, { p: 1500, col: ['#fff3a8', '#ffd24a'], glow: 1 }), I('comet', 'Комета', 3, { p: 1600, col: ['#ffffff', '#9fe8ff', '#4aa0ff', '#7a5cff'], glow: 1, s: 1.2, vy: .3 }), I('neont', 'Неон', 3, { col: ['#28f0e0', '#ff3fb4', '#a45bff'], glow: 1, seq: 1 }), I('rain', 'Радуга', 3, { p: 2200, col: ['#ff5a5f', '#ff9f3a', '#ffe14a', '#5cd06a', '#46b4ff', '#a06bff'], glow: 1, seq: 1 })];
export const TABS = [{ k: 'c', n: 'Герои', items: CHARS }, { k: 'b', n: 'Мячи', items: BALLS }, { k: 'h', n: 'Шапки', items: HATS }, { k: 't', n: 'Следы', items: TRAILS }];
export const RAR = ['Обычный', 'Редкий', 'Эпик', 'Легенда'];
export const find = (k, id) => { const a = TABS.find(t => t.k === k).items; return a.find(i => i.id === id) || a[0]; };
export const DEF = { c: 'smile', b: 'own', h: 'party', t: 'none' };
export const SLOT = ['#ff5a5f', '#3aa0ff', '#ffc62e', '#9b6bff'];
