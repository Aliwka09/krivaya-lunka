# Кривая лунка: как устроено
Мини-гольф с подлянками на 2–4 игроков. Веб (телефон, планшет, ПК) + сервер Cloudflare (Worker + Durable Objects).
- shared/physics.js: физика, 120 шагов/с, без графики. compile(map) -> C; step(ball, C, t). x вправо, y вперёд, в 3D это (x, h, -y).
- shared/maps.js: данные карт. shared/room.js: правила матча (фазы lobby, play, res, final), один код для сервера и игры с ботами.
- server/worker.js: комнаты по 4-значному коду, сохранения по 12-значному.
- src/world.js: 3D карты. src/chars.js: герои/скины/шапки. src/catalog.js: товары и цены. src/store.js: профиль, монеты, подарок, витрина и задания дня (store.track). src/skins.js: рисунки мячей. src/shop.js + src/shop.css: магазин.
- src/game.js: лунка (свой мяч считается у себя, чужие сглаживаются). src/net.js: OnlineConn и LocalConn (боты). src/view.js: камера, свет, автокачество.
- src/ui.js, src/main.js, src/style.css, public/index.html: интерфейс.
- Сеть: по проводу идёт удар и редкие поправки ('p'), между ними чужой мяч катится той же физикой у получателя (Shadow в src/net.js). Удары и попадания помечены лункой (h) и досылаются после обрыва. shared/proto.js: версия протокола, поднять PROTO при смене сообщений или физики; карты учитываются сами.
Проверка сети: npm run test:net (сам поднимает wrangler на 8805, около 3 минут).
Сборка: node build.mjs [--dev]. Локально: npx wrangler dev --port 8787. Тесты: npm test.
Контактные листы моделей: test/sheet.py. Экономика: npx esbuild test/econ.mjs --bundle --platform=node --format=esm --external:node:assert --outfile=/tmp/econ.mjs && node /tmp/econ.mjs.
Снимки: test/shot.py (страница с ?manual, часы двигает clk(мс); window.__g даёт доступ к игре).
