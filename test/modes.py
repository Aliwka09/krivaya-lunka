# Двое через настоящий сервер играют матч в каждом режиме и шалят как зрители. PORT=8842 python3 test/modes.py [режимы]
import os, sys, json, uuid
os.environ.setdefault('PORT', '8803'); sys.path.insert(0, os.path.dirname(__file__))
import shot
from playwright.sync_api import sync_playwright
B = 'http://localhost:' + os.environ['PORT']; bad = []; OUT = os.environ.get('OUT', '/tmp')
def ok(n, v): print('ok ' if v else 'НЕТ', n); v or bad.append(n)
# кадры руками каждые 33 мс без отрисовки; удар у самой лунки, чтобы не ждать
JS = """(()=>{const G=__g;G.R=G.view.render;G.view.render=function(dt,k){if(window.draw)G.R.call(this,dt,k);else{this.cp.copy(this.tp);this.ct.copy(this.tt)}};let l=performance.now();setInterval(()=>{const n=performance.now(),d=(n-l)/1000;l=n;G.step(d)},33);
window.sink=()=>{const g=G.game,b=g.b,h=g.map.h;if(!g.on||g.done||!g.canShoot())return 0;const a=[0,.8,1.6,2.4,3.1,3.9,4.7,5.5].find(u=>[.45,.7].every(d=>{const x=h[0]+Math.cos(u)*d,y=h[1]+Math.sin(u)*d;return g.C.segs.every(s=>{const L=Math.hypot(s[2]-s[0],s[3]-s[1])||1,t=Math.max(0,Math.min(1,((x-s[0])*(s[2]-s[0])+(y-s[1])*(s[3]-s[1]))/L/L));return Math.hypot(x-s[0]-t*(s[2]-s[0]),y-s[1]-t*(s[3]-s[1]))>.33})}))||0;b.x=b.lx=h[0]+Math.cos(a)*.7;b.y=b.ly=h[1]+Math.sin(a)*.7;g.shoot({ang:a+Math.PI,pow:.06});return 1};
window.hits=[];const m=G.game.msg.bind(G.game);G.game.msg=x=>{if(x.t==='prank')hits.push(x);m(x)}})()"""
def player(b, name):
    c = b.new_context(viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True); key = uuid.uuid4().hex * 2
    r = c.request.post(B + '/api/acc/new', data={'nick': name + uuid.uuid4().hex[:5], 'pin': '1234', 'key': key, 'prof': {'v': 2, 'coins': 50, 'own': {'c': ['smile'], 'b': ['own', 'blue'], 'h': ['none', 'party'], 't': ['none']}, 'look': {'c': 'smile', 'b': 'own', 'h': 'party', 't': 'none'}, 'st': {'games': 0, 'wins': 0, 'aces': 0}}}); a = r.json(); assert r.status == 200, a
    prof = {'v': 2, 'coins': 50, 'name': a['nick'], 'tut': 0}; c.add_init_script(f"if(!localStorage.lunkaAcc){{localStorage.lunkaAcc={json.dumps(json.dumps({'key': key, 'id': a['id'], 'nick': a['nick'], 'rev': a.get('rev', 0), 'base': a.get('prof') or prof, 'pend': None}))};localStorage.lunka1={json.dumps(json.dumps(prof))}}}")
    g = c.new_page(); g.on('pageerror', lambda e: bad.append('PAGEERROR ' + str(e)) or print('PAGEERROR', (e.stack or str(e))[:500])); g.goto(B + '/?manual&q=0'); g.wait_for_function('window.__ready'); g.evaluate(JS); g.key = key; return g
def sink(g): g.wait_for_function("__g.game.done||(sink(),0)", polling=300, timeout=40000); g.wait_for_function("__g.game.me?.done", timeout=8000)
def pic(g, n): g.evaluate('window.draw=1'); g.wait_for_timeout(1500); g.screenshot(path=f'{OUT}/mode_{n}.png'); g.evaluate('window.draw=0')
with sync_playwright() as p:
    b = shot.browser(p); A, H = player(b, 'Аня'), player(b, 'Боря'); first = True
    for mode in (sys.argv[1].split(',') if len(sys.argv) > 1 else ['classic', 'race', 'chaos', 'out']):
        if first:
            A.evaluate("__g.go('friends')"); A.click('#bNew'); A.wait_for_function("__g.scr=='lobby'"); ok('правила перед первым матчем', A.is_visible('#rules')); A.click('#rY'); code = A.evaluate('__g.conn.code'); H.evaluate(f"__g.join('{code}')"); H.wait_for_function("__g.scr=='lobby'&&__g.S.players.length==2"); H.click('#rY'); first = False
        i = ['classic', 'race', 'chaos', 'out'].index(mode); A.click(f'#lMode button:nth-child({i + 1})'); H.wait_for_function(f"__g.S.set.g=='{mode}'"); ok(mode + ': гость видит режим: ' + H.inner_text('#lRule'), H.locator(f'#lMode button:nth-child({i + 1}).on').count() == 1 and H.is_disabled('#lMode button:nth-child(1)'))
        if mode != 'out': A.click('#lHoles button:nth-child(1)')
        A.click('#bStart'); H.wait_for_function("__g.scr=='hud'"); ok(mode + ': правило перед лункой', 'on' in (H.get_attribute('#rule', 'class') or '')); hole = 0
        while True:
            w, l = (A, H) if hole != 1 else (H, A); w.wait_for_function(f"__g.S.phase=='play'&&__g.S.i=={hole}&&__g.conn.now()>__g.S.t0"); l.evaluate('hits.length=0'); held = w.evaluate('__g.game.me.held.length')
            if hole == 0 and mode == 'chaos': ok('хаос: подлянка на старте', held == 1)
            sink(w); w.wait_for_selector('#spec.on', timeout=8000); k = ['tomato', 'gust', 'luck'][hole % 3]
            if hole == 0 and mode == 'classic': pic(w, 'spec')
            x0 = l.evaluate('[__g.game.b.x,__g.game.b.y]'); w.click(f'#spec [data-j={k}]'); l.wait_for_function(f"hits.some(h=>h.kind=='{k}')"); l.wait_for_timeout(150)
            if k == 'tomato': ok(mode + ': помидор на экране', l.is_visible('#tom svg')); mode == 'classic' and pic(l, 'tom')
            if k == 'gust': l.wait_for_timeout(1500); x1 = l.evaluate('[__g.game.b.x,__g.game.b.y]'); d = ((x1[0] - x0[0]) ** 2 + (x1[1] - x0[1]) ** 2) ** .5; r = w.evaluate("(()=>{const G=__g.game,q=[...G.balls].find(([i])=>i!==G.conn.me)[1];return [q.x,q.y]})()"); ok(f'{mode}: ветерок сдвинул на {d:.2f}, зритель видит там же', d < 3 and abs(r[0] - x1[0]) + abs(r[1] - x1[1]) < .1)
            if k == 'luck': ok(mode + ': удача у соперника', l.evaluate("__g.game.has('luck')"))
            w.wait_for_function("document.querySelectorAll('#spec .sj button:disabled').length==3"); ok(mode + ': шалость погасла', True); n = l.evaluate('hits.length'); w.evaluate("__g.game.jest('gust',__g.game.watchId)"); w.wait_for_timeout(300); ok(mode + ': второй раз сервер не даёт', l.evaluate('hits.length') == n)
            if held: l.wait_for_timeout(7200); w.click('.slot[data-s="0"]'); w.wait_for_function('!__g.game.me.held.length', timeout=4000); ok(mode + ': подлянка зрителя сработала', True)
            sink(l); w.wait_for_function("__g.scr=='res'"); l.wait_for_function("__g.scr=='res'"); print('  ', w.inner_text('#rTitle'), '|', w.inner_text('#rSub'), '||', l.inner_text('#rTitle'), '|', l.inner_text('#rSub')); w.click('#bNext'); l.click('#bNext'); w.wait_for_function(f"__g.S.phase=='final'||__g.S.i>{hole}"); hole += 1
            if w.evaluate("__g.S.phase=='final'"): break
        for g in (A, H): g.wait_for_function("__g.scr=='fin'")
        fa, fh = [g.inner_text('#fTitle') + ' | ' + g.inner_text('#fSub') + ' | ' + g.inner_text('#fRew') for g in (A, H)]; ok(f'{mode}: финал после {hole} лунок: {fa} || {fh}', (A if A.evaluate('__g.S.rank[0]===__g.conn.me') else H).inner_text('#fTitle') in ('Победа!', 'Ничья') and '+' in A.inner_text('#fRew')); A.wait_for_timeout(400)
        t = A.context.request.get(B + '/api/acc/top?t=week', headers={'authorization': 'Bearer ' + A.key}).json(); print('   рейтинг', json.dumps(t.get('me'), ensure_ascii=False)); A.click('#bAgain'); H.wait_for_function("__g.scr=='lobby'")
    b.close()
print('ОШИБКИ', bad) if bad else print('всё прошло'); sys.exit(bool(bad))
