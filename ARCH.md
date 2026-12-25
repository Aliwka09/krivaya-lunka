# Party Golf: как устроено (раньше «Кривая лунка»; имя воркера krivaya-lunka и ключи lunka* в браузере не менять: сломаются адрес и сохранения)
Мини-гольф с подлянками на 2–4 игроков. Веб (телефон, планшет, ПК) + сервер Cloudflare (Worker + Durable Objects).
- shared/physics.js: физика, 120 шагов/с, без графики. compile(map) -> C; step(ball, C, t). x вправо, y вперёд, в 3D это (x, h, -y).
- shared/maps.js: данные карт. shared/room.js: правила матча (фазы lobby, play, res, final), один код для сервера и игры с ботами.
- server/worker.js: комнаты по 4-значному коду, сохранения по 12-значному.
- src/world.js: 3D карты. src/chars.js: герои/скины/шапки. src/catalog.js: товары и цены. src/store.js: профиль, монеты, подарок, витрина и задания дня (store.track). src/skins.js: рисунки мячей. src/shop.js + src/shop.css: магазин.
- src/game.js: лунка (свой мяч считается у себя, чужие сглаживаются). src/net.js: OnlineConn и LocalConn (боты). src/view.js: камера, свет, автокачество.
- src/ui.js, src/main.js, src/style.css, public/index.html: интерфейс.
- Сеть: телефон хозяина мяча сразу считает весь путь до остановки (shared/track.js) и шлёт его одним сообщением 'p' {T, s, k}; остальные проигрывают запись и за треть секунды нагоняют задержку. Толчок или подлянка: новый путь. Сервер помнит последний путь и отдаёт его вернувшемуся. Удары и попадания помечены лункой (h) и досылаются после обрыва. shared/proto.js: версия протокола, поднять PROTO при смене сообщений или физики; карты учитываются сами.
Проверка сети: npm run test:net (сам поднимает wrangler на 8805, около 3 минут).
Сборка: node build.mjs [--dev]. Локально: npx wrangler dev --port 8787. Тесты: npm test.
Логотип, иконки, реакции, картинка для ссылок: art/brand.js, запуск python3 art/brand.py [emo logo icon og] (шрифт Dela Gothic One, OFL; нужны fonttools, pillow, playwright). Мех: fur() в src/more.js, оболочки одной сеткой с альфа-картой.
Контактные листы моделей: test/sheet.py. Экономика: npx esbuild test/econ.mjs --bundle --platform=node --format=esm --external:node:assert --outfile=/tmp/econ.mjs && node /tmp/econ.mjs.
Снимки: test/shot.py (страница с ?manual, часы двигает clk(мс); window.__g даёт доступ к игре).

## Режимы и зритель
- shared/modes.js: список режимов и правило одной строкой. Режим лежит в room.set.g: classic, race, chaos, out. Места всегда считает Room.cmp и place; в state у игрока pl (место), pt (очки гонки), ws (победы в дуэли), out (номер лунки, на которой вылетел; -1 вошёл посреди матча). Рейтинг и монеты берут готовые места.
- «Гонка»: за место на лунке 5, 3, 2, 1, не закатил 0, предела ударов нет. «Хаос»: подлянка на старте, кубик раз в 4 с, бьёт по всем, долгие в 1,5 раза длиннее. «На вылет»: худший на лунке вылетает, вдвоём до двух побед, полная ничья переигрывается.
- Закончивший шлёт { t: 'use', jest: 'tomato' | 'gust' | 'luck', to } один раз за лунку или { t: 'use', slot, to } остатком подлянок. Все зрители вместе задевают одного игрока не чаще раза в HUSH (7 с), удача и магнит не в счёт.
- Проверка вдвоём во всех режимах: PORT=... python3 test/modes.py. Снимки экранов режимов: test/ui.py (watch, tom, rules, resrace, resout, resduel, finrace, finout, finduel).
- Трамплин через разрыв: борт ближе 1,3 или дальше 3,2 от взлёта мяч цепляет, это ловят test/physics.mjs и test/track.mjs.

## Версия 1.1, кто что делает (файлы не пересекать без нужды)
- Сеть и плавность: src/net.js, src/game.js, src/view.js, shared/physics.js, сообщение p в room.js.
- Аккаунты и лидеры: server/*, src/account.js, src/store.js, экраны входа и лидеров.
- Карты и режимы: shared/maps.js, правила в shared/room.js, выбор режима в интерфейсе.
- Герои и шапки: src/chars.js, src/catalog.js, src/skins.js.

## Проверки плавности (скачков быть не должно)
- node test/jumps.mjs [ударов] : физика, вылеты и сдвиг за шаг. node test/bots.mjs [карт] [с какой] : матч с ботами по кадрам, 30-120 Гц и рывки.
- С сервером (wrangler dev --port 8841 --var TEST:1): PORT=8841 python3 test/sync.py 90 60 3 60 1 (сеть), test/round.py (круглость), test/perf.py (длинные кадры), test/flicker.py (спорящие слои).
