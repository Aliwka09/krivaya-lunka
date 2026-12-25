# Вход, перенос профиля, два устройства, таблица лидеров глазами игрока. Нужен wrangler dev --var TEST:1.
#   PORT=8832 python3 test/acc_ui.py [картинка]
import os, sys, json, random
os.environ.setdefault('PORT', '8832'); sys.path.insert(0, os.path.dirname(__file__))
import shot; from playwright.sync_api import sync_playwright; from PIL import Image
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/acc.jpg'; URL = f'http://localhost:{os.environ["PORT"]}/'; bad = []; pics = []
def ok(n, v): print('ok ' if v else 'НЕТ', n, flush=True); v or bad.append(n)
def dev(b, w=390, h=844, store=None, q='', offline=False):
    c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=w < 700); c.add_init_script(shot.CLOCK)
    if store: c.add_init_script("if(!localStorage.lunka1)localStorage.lunka1=" + json.dumps(json.dumps(store)))
    if offline: c.route('**/api/**', lambda r: r.abort())
    return c, tab(c, q)
def tab(c, q=''):
    g = c.new_page(); g.add_locator_handler(g.locator('#rY'), lambda l: l.click()); g.on('pageerror', lambda e: bad.append('PAGEERROR ' + str(e)))
    g.goto(URL + '?manual&q=0' + q); g.wait_for_function('window.__ready'); clk(g, 100); return g
clk = lambda g, t=300: g.evaluate(f'clk({t},50)'); scr = lambda g: g.evaluate('__g.scr'); coins = lambda g: g.evaluate('__g.store.p.coins')
def pic(g, n):
    clk(g, 400); clk(g, 50); g.wait_for_timeout(250); f = f'/tmp/au_{len(pics)}.png'; g.screenshot(path=f); pics.append(f)
    s = g.evaluate("[...document.querySelectorAll('.scr.on button,.scr.on input')].filter(e=>e.offsetParent).map(e=>[e.id||e.textContent||e.ariaLabel,e.offsetWidth,e.offsetHeight,parseFloat(getComputedStyle(e).fontSize),e.tagName]).filter(a=>a[1]<44||a[2]<44||a[4]=='INPUT'&&a[3]<16)"); ok(f'{n}: цели и поля {s}', not s)
def fill(g, nick, pin): g.fill('#nick', nick); g.fill('#pin', pin); g.click('#accY')
SIZES = [(360, 640), (390, 663), (390, 844), (800, 1280), (844, 390)]; nick = 'Мира' + str(random.randint(1000, 99999)); NEW = {'coins': 640, 'name': 'Абдуали', 'tut': 3, 'own': {'c': ['smile', 'cat'], 'b': ['own'], 'h': ['none'], 't': ['none']}, 'look': {'c': 'cat', 'b': 'own', 'h': 'none', 't': 'none'}}
with sync_playwright() as p:
    b = shot.browser(p); c1, g = dev(b, store=NEW); ok('первый запуск просит вход', scr(g) == 'acc'); ok('имя подставлено', g.input_value('#nick') == 'Абдуали'); ok('обещаем сохранить монеты', '640' in g.inner_text('#accP'))
    for w, h in SIZES:
        g.set_viewport_size({'width': w, 'height': h}); g.wait_for_timeout(100); pic(g, f'вход {w}x{h}')
        if h < 900 and w < 700:
            g.evaluate("document.documentElement.style.setProperty('--kb','%dpx')" % (260 if h < 800 else 336)); g.focus('#pin'); g.evaluate("document.querySelector('#pin').scrollIntoView({block:'nearest'})"); r = g.evaluate("document.querySelector('#pin').getBoundingClientRect().bottom"); ok(f'клавиатура не закрывает ПИН {w}x{h}', r <= h - (260 if h < 800 else 336)); pic(g, 'клавиатура'); g.evaluate("document.documentElement.style.setProperty('--kb','0px')")
    g.set_viewport_size({'width': 390, 'height': 844}); fill(g, 'x', '1234'); ok('короткий ник', 'Ник' in g.inner_text('#accE')); fill(g, nick, '12'); ok('короткий ПИН', 'ПИН' in g.inner_text('#accE'))
    fill(g, nick, '1234'); g.wait_for_function("__g.scr=='home'"); ok('монеты и покупки на месте', coins(g) == 640 and g.evaluate("__g.store.owns('c','cat')")); pic(g, 'меню'); g2 = tab(c1); ok('второй запуск без вопросов', scr(g2) == 'home' and g2.evaluate('__g.account.nick') == nick); g2.close()
    c2, h = dev(b); fill(h, nick.upper(), '1234'); h.wait_for_timeout(500); ok('занятый ник', 'занят' in h.inner_text('#accE')); h.click('#accN'); fill(h, nick.upper(), '9999'); h.wait_for_timeout(500); ok('неверный ПИН', 'не подходит' in h.inner_text('#accE')); fill(h, nick.upper(), '1234'); h.wait_for_function("__g.scr=='home'"); ok('второй телефон видит монеты', coins(h) == 640 and h.evaluate("__g.store.p.look.c") == 'cat')
    S = '__g.account.sync()'; g.evaluate("__g.store.p.coins+=100;__g.store.save()"); h.evaluate("__g.store.p.coins-=40;__g.store.p.own.b.push('red');__g.store.save()"); g.evaluate(S); h.evaluate(S); g.evaluate(S); ok(f'изменения сложились {coins(g)} {coins(h)}', coins(g) == coins(h) == 700)
    # ответ потерялся: запись дошла, телефон об этом не знает
    c1.route('**/api/acc/prof', lambda r: (r.fetch(), r.abort())); g.evaluate("__g.store.p.coins+=5;__g.store.save()"); g.evaluate(S + '.catch(()=>{})'); c1.unroute('**/api/acc/prof'); g.evaluate("__g.store.p.coins+=1;__g.store.save()"); g.evaluate(S); h.evaluate(S); ok(f'потерянный ответ не удваивает {coins(g)} {coins(h)}', coins(g) == coins(h) == 706)
    g.evaluate("localStorage.clear()"); g.close(); g = tab(c1); ok('память стёрта, вход по cookie', scr(g) == 'home' and g.evaluate('__g.account.nick') == nick and coins(g) == 706)
    # ссылка друга и матч
    g.click('#bOnline'); pic(g, 'с друзьями'); g.click('#bNew'); g.wait_for_function("__g.scr=='lobby'"); code = g.inner_text('#roomCode b'); c3, f = dev(b, store={'coins': 90}, q='&r=' + code); ok('приглашённый видит вход и комнату', scr(f) == 'acc' and code in f.inner_text('#accP')); pic(f, 'приглашение'); fn = 'Друг' + str(random.randint(1000, 99999)); fill(f, fn, '4321'); f.wait_for_function("__g.scr=='lobby'"); ok('после входа сразу в комнате под своим ником', sorted(f.evaluate("__g.S.players.map(p=>p.name)")) == sorted([nick, fn]))
    g.click('#bLeave'); f.click('#bLeave')
    c4, o = dev(b, offline=True); ok('без сети сразу меню', scr(o) == 'home'); o.click('#bSolo'); o.click('#bGo'); o.wait_for_timeout(700); o.evaluate("document.querySelector('#rules').classList.contains('on')&&document.querySelector('#rY').click()"); o.wait_for_timeout(500); clk(o, 300); ok('без сети игра с ботами', scr(o) == 'hud'); o.evaluate('__g.quit()'); o.click('#bOnline'); ok('друзья просят вход', scr(o) == 'acc'); fill(o, 'Кто-то', '1234'); o.wait_for_timeout(300); ok('внятно про сеть', 'связи' in o.inner_text('#accE') and o.is_visible('#accS')); pic(o, 'нет сети'); o.click('#accS'); ok('можно к ботам', scr(o) == 'solo'); o.click('#solo [data-go=home]'); o.click('#bTop'); o.wait_for_timeout(300); ok('лидеры без сети', 'связи' in o.inner_text('#tList')); c4.close()
    # настройки
    for w, hh in [(390, 663), (844, 390)]: g.set_viewport_size({'width': w, 'height': hh}); g.evaluate("__g.go('set')"); pic(g, 'настройки')
    # лидеры: сначала то, что есть, потом полная таблица
    N = ['Абдуали', 'Константинус', 'Пельмень', 'Мармеладова', 'Лис', 'Борода', 'Кукуруза', 'Тимур', 'Дядя Фёдор', 'Zloy_Golfer', 'Айгерим', 'Шнурок']; C = g.evaluate("(async()=>0)()"); L = ['cat', 'smile', 'panda', 'frog', 'fox', 'dino', 'duck', 'robot']
    full = {'list': [{'id': f'{i:012x}', 'nick': N[i % 12], 'look': {'c': L[i % 8], 'b': 'own', 'h': 'party' if i % 3 else 'none', 't': 'none'}, 'pts': 940 - i * 17, 'wins': 21 - i // 3, 'games': 44 - i // 2, 'place': i + 1} for i in range(50)], 'me': {'id': 'abc', 'nick': nick, 'look': {'c': 'cat', 'b': 'own', 'h': 'none', 't': 'none'}, 'pts': 31, 'wins': 1, 'games': 4, 'place': 73}}
    g.set_viewport_size({'width': 390, 'height': 844}); g.evaluate("__g.go('home')"); g.click('#bTop'); g.wait_for_timeout(500); g.evaluate("__g.acs.board({list:[],me:{id:'abc',nick:'Мира',look:{c:'cat',b:'own',h:'none',t:'none'},pts:0,wins:0,games:0,place:0}})"); pic(g, 'пустая таблица')
    for w, hh in SIZES: g.set_viewport_size({'width': w, 'height': hh}); g.evaluate("d=>__g.acs.board(d)", full); g.evaluate('for(let i=0;i<60;i++)__g.step(.01)'); pic(g, f'лидеры {w}x{hh}'); ok('моя строка видна', g.evaluate("(()=>{const r=document.querySelector('#tMe .lr').getBoundingClientRect();return r.bottom<=innerHeight&&r.top>0})()"))
    # выход
    g.set_viewport_size({'width': 390, 'height': 844}); g.evaluate("__g.go('set')"); g.click('#bOut'); g.wait_for_timeout(200); g.screenshot(path='/tmp/au_out.png'); pics.append('/tmp/au_out.png'); g.click('#dY'); g.wait_for_function("__g.scr=='acc'"); ok('вышел, профиль чистый', coins(g) == 50 and not g.evaluate('__g.account.on')); g.close(); g = tab(c1); ok('после выхода сам не вошёл', scr(g) == 'acc'); g.click('#accN') if 'Придумай' in g.inner_text('#accT') else None; fill(g, nick, '1234'); g.wait_for_function("__g.scr=='home'"); ok('вернулся, монеты целы', coins(g) == 706); b.close()
H = 560; ims = [Image.open(f).convert('RGB') for f in pics]; ims = [i.resize((round(i.width * H / i.height), H)) if i.height > i.width else i.resize((760, round(760 * i.height / i.width))) for i in ims]; rows = [[]]
for i in ims:
    if sum(x.width + 8 for x in rows[-1]) + i.width > 2000: rows.append([])
    rows[-1].append(i)
S = Image.new('RGB', (2000, sum(max(i.height for i in r) + 8 for r in rows)), '#333'); y = 0
for r in rows:
    x = 0
    for i in r: S.paste(i, (x, y)); x += i.width + 8
    y += max(i.height for i in r) + 8
S.save(OUT, quality=82); print('ОШИБКИ', bad) if bad else print('всё прошло'); sys.exit(bool(bad))
