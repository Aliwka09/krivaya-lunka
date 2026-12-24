# Нажимает все кнопки интерфейса и проводит игру двух человек через настоящий сервер. python3 test/ui_clicks.py
import os, sys, json
os.environ.setdefault('PORT', '8803'); sys.path.insert(0, os.path.dirname(__file__))
import ui, shot
from playwright.sync_api import sync_playwright
bad = []
def ok(n, v): print('ok ' if v else 'НЕТ', n); v or bad.append(n)
def pg(b, store, extra=''):
    c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); c.add_init_script(shot.CLOCK); c.add_init_script("if(!localStorage.lunka1)localStorage.lunka1=" + json.dumps(json.dumps(store))); g = c.new_page()
    g.on('pageerror', lambda e: bad.append('PAGEERROR ' + str(e))); g.on('console', lambda m: bad.append('CONSOLE ' + m.text) if m.type == 'error' and '404' not in m.text else None)
    g.goto(f'http://localhost:{os.environ["PORT"]}/?manual&q=0{extra}'); g.wait_for_function('window.__ready'); g.evaluate(ui.JS); return g
scr = lambda g: g.evaluate('__g.scr'); clk = lambda g, t: g.evaluate(f'clk({t},20)')
with sync_playwright() as p:
    b = shot.browser(p); g = pg(b, {**ui.STORE, 'tut': 0}); clk(g, 500)
    # всё, на что нажимают пальцем, не меньше 44 точек
    small = "[...document.querySelectorAll('.scr.on button,.scr.on input,.ovl.on button')].filter(e=>e.offsetParent&&!e.closest('#shop')).map(e=>[e.id||e.textContent.trim()||e.ariaLabel,e.offsetWidth,e.offsetHeight]).filter(a=>a[1]<44||a[2]<44)"
    c0 = g.evaluate('__g.store.p.coins'); g.click('#gift'); ok('подарок начислен', g.evaluate('__g.store.p.coins') > c0 and g.is_disabled('#gift'))
    for sel, want in [('.chip.coins', 'shop'), ('#shop [data-go=home]', 'home'), ('#home [data-go=set]', 'set'), ('#set [data-go=home]', 'home'), ('#home .btn.yel', 'shop'), ('#shop [data-go=home]', 'home'), ('#bOnline', 'friends'), ('#friends [data-go=home]', 'home'), ('#bSolo', 'solo'), ('#solo [data-go=home]', 'home')]:
        g.click(sel); clk(g, 60); ok(f'{sel} -> {want}', scr(g) == want); s = g.evaluate(small); ok('цели 44px ' + want + ' ' + str(s), not s)
    g.click('#home [data-go=set]')
    for k in ['snd', 'mus', 'vib']:
        v = g.evaluate(f'__g.store.p.set.{k}'); g.click(f'#set [data-set={k}]'); ok('тумблер ' + k, g.evaluate(f'__g.store.p.set.{k}') != v)
    for i in range(3): g.click(f'#qual button:nth-child({i + 1})')
    g.evaluate("__g.view.setQuality('0')"); g.click('#bLoad'); g.fill('#dI', 'abc'); g.click('#dY'); ok('короткий код отклонён', '12' in g.inner_text('#note')); g.click('#bLoad'); g.click('#dN'); ok('диалог закрыт', not g.is_visible('#dlg'))
    g.click('#bSave'); g.wait_for_timeout(800); ok('код переноса ' + g.inner_text('#saveTxt'), 'Твой код' in g.inner_text('#saveTxt')); g.click('#set [data-go=home]')
    g.click('#bSolo'); 
    for s in ['#sBots', '#sSkill', '#sHoles', '#sWorld']:
        n = g.evaluate(f"document.querySelectorAll('{s} button').length")
        for i in range(n, 0, -1): g.click(f'{s} button:nth-child({i})')
    g.click('#sBots button:nth-child(3)'); g.click('#bGo'); clk(g, 4300); ok('матч с ботами', scr(g) == 'hud'); s = g.evaluate(small); ok('цели 44px hud ' + str(s), not s); ok('подсказка', 'Потяни' in g.inner_text('#tut'))
    g.click('#bMap'); clk(g, 100); ok('карта', g.evaluate('__g.game.over') and 'sel' in g.get_attribute('#bMap', 'class')); g.click('#bMap')
    g.click('#bEmo'); g.click('#emos button:nth-child(3)'); clk(g, 100); ok('реакция', g.locator('.emo').count() == 1)
    g.evaluate("(()=>{const G=__g,r=G.conn.room;r.players[0].held=['freeze','ink'];G.game.me.held=['freeze','ink'];G.ui.held(['freeze','ink'],true)})()"); g.wait_for_timeout(300)
    g.click('.slot[data-s="0"]'); ok('выбор цели', g.locator('#tgt button').count() == 3); g.click('.slot[data-s="0"]'); ok('выбор закрыт', not g.is_visible('#tgt')); g.click('.slot[data-s="0"]'); g.click('#tgt button:nth-of-type(2)'); clk(g, 100); ok('подлянка ушла', g.evaluate('__g.game.me.held.length') == 1)
    g.evaluate("(()=>{const G=__g,n=G.conn.now();G.conn.bot=()=>{};G.conn.on({t:'prank',from:'bot0',to:['me'],kind:'giant',until:n+10000,held:[]});G.conn.on({t:'prank',from:'bot0',to:['me'],kind:'ink',until:n+6000,held:[]})})()"); clk(g, 100); ok('метка и клякса', g.locator('.fx').count() == 2 and g.is_visible('#ink')); clk(g, 10500); ok('метки исчезли', g.locator('.fx').count() == 0)
    # настоящий удар пальцем
    n0 = g.evaluate('__g.game.n'); g.evaluate("__g.game.b.x=__g.game.map.s[0];__g.game.b.y=__g.game.map.s[1];__g.game.b.vx=__g.game.b.vy=0;__g.game.b.still=9;__g.game.ef={}"); clk(g, 1500); x, y = g.evaluate("(()=>{const G=__g.game;return G.v.project(G.b.x,.3,-G.b.y)})()")[:2]; g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x, y + 90); clk(g, 100); ok('шкала силы', 'on' in (g.get_attribute('#pow', 'class') or '')); g.mouse.up(); clk(g, 100); ok('удар', g.evaluate('__g.game.n') == n0 + 1); ok('вторая подсказка: ' + g.inner_text('#tut'), 'сильнее' in g.inner_text('#tut'))
    g.click('#bPause'); g.click('#pause [data-set=mus]'); g.click('#bBack'); ok('пауза закрыта', not g.is_visible('#pause'))
    g.evaluate("(()=>{const r=__g.conn.room;r.players.forEach((p,i)=>{if(!p.done)r.finish(p,2+i)});r.results()})()"); clk(g, 60); ok('итоги лунки: ' + g.inner_text('#rTitle'), scr(g) == 'res' and g.locator('#rList .rw').count() == 4); clk(g, 300); ok('портреты', g.locator('#rList .av img').count() == 4); g.click('#bNext'); clk(g, 100); ok('следующая лунка', scr(g) == 'hud' and g.evaluate('__g.S.i') == 1)
    g.evaluate("(()=>{const r=__g.conn.room;r.i=r.list.length-1;r.players.forEach(p=>{p.sc=r.list.map(()=>3)});r.phase='res';r.next()})()"); clk(g, 300); ok('финал: ' + g.inner_text('#fTitle'), scr(g) == 'fin'); g.click('#bAgain'); clk(g, 100); ok('ещё раз', scr(g) == 'hud'); g.click('#bPause'); g.click('#bQuit'); ok('выход', scr(g) == 'home')
    # двое через сервер
    g.click('#bOnline'); g.fill('#name', 'Константинус'); g.click('#bNew'); g.wait_for_function("__g.scr=='lobby'"); code = g.inner_text('#roomCode b'); ok('комната ' + code, len(code) == 4)
    h = pg(b, {'coins': 0}, '&r=' + code); ok('приглашение', scr(h) == 'friends' and h.is_visible('#invT') and not h.is_visible('#bNew')); h.screenshot(path='/tmp/ui_inv.png'); h.fill('#name', 'Мармеладова'); h.click('#bJoin'); h.wait_for_function("__g.scr=='lobby'"); g.wait_for_function('__g.S.players.length==2'); ok('гость не управляет', h.is_disabled('#bStart') and h.is_disabled('#lHoles button'))
    g.click('#roomCode'); g.wait_for_timeout(200); 
    if g.is_visible('#dlg'): g.click('#dY')
    g.click('#lHoles button:nth-child(1)'); g.click('#lWorld button:nth-child(3)'); h.wait_for_function('__g.S.set.n==3&&__g.S.set.w=="lava"'); g.click('#bStart'); h.wait_for_function("__g.S.phase=='play'"); ok('оба в игре', scr(g) == scr(h) == 'hud')
    h.evaluate("__g.conn.ws.close()"); h.wait_for_function("document.body.classList.contains('lost')"); ok('полоса о связи', h.is_visible('#link')); h.wait_for_function("!document.body.classList.contains('lost')", timeout=8000); ok('связь вернулась', True)
    h.click('#bPause'); h.click('#bQuit'); g.click('#bPause'); g.click('#bQuit'); g.click('#bOnline'); g.fill('#code', '12'); g.click('#bJoin'); ok('неполный код', '4' in g.inner_text('#note')); g.fill('#code', '0001'); g.click('#bJoin'); g.wait_for_function("__g.scr=='home'"); ok('нет комнаты: ' + g.inner_text('#note'), 'нет' in g.inner_text('#note'))
    b.close()
print('ОШИБКИ', bad) if bad else print('всё прошло'); sys.exit(bool(bad))
