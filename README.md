# Кривая лунка

Мини-гольф с подлянками на 2–4 игроков. Работает в браузере: iPhone, Android, планшет, компьютер.

## Как выложить на Cloudflare (бесплатный тариф)

**Через GitHub, без установки программ**
1. Загрузить эту папку в репозиторий GitHub.
2. Cloudflare: Workers & Pages, Create, Import a repository, выбрать репозиторий.
3. Имя проекта: `krivaya-lunka`. Build command: `npm run build`. Deploy command: `npx wrangler deploy`.
4. Готово: игра откроется по адресу `krivaya-lunka.<твой-адрес>.workers.dev`. Каждое изменение в репозитории выкладывается само.

**С компьютера**
1. Установить Node.js LTS с официального сайта nodejs.org.
2. Запустить `ВЫЛОЖИТЬ.bat`. Первый раз откроется вход в Cloudflare.

## Для разработки
`npm ci`, `npm run dev` (http://localhost:8787), `npm test`. Как всё устроено: ARCH.md.
