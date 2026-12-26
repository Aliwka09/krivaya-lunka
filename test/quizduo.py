# Двое в «Мусабаке» через настоящий сервер: PORT=8871 python3 test/quizduo.py
import os, sys; os.environ.setdefault('PORT', '8871'); sys.path.insert(0, os.path.dirname(__file__)); os.environ.setdefault('OUT', '/tmp/mq')
import re, shot, json; src = open(os.path.join(os.path.dirname(__file__), 'modes.py')).read().split('with sync_playwright()')[0]; exec(src)
QS = {}
for l in open(os.path.join(os.path.dirname(__file__), '../shared/quiz.js')):
    m = re.search(r"q: (['\"])(.*?)\1, a: (H|\[.*?\]), c: (\d)", l)
    if m: QS[m[2]] = (['Халяль', 'Харам'] if m[3] == 'H' else re.findall(r"'((?:[^'\\]|\\.)*)'", m[3]))[int(m[4])]
def wait_q(g): g.wait_for_function("__g.ui.quiz.open&&__g.ui.quiz.s==='ask'", timeout=30000); g.wait_for_timeout(420)
def press(g, right=True, box='#qA', q=None):
    a = QS[q or g.inner_text('#qT')]; l = g.locator(box + ' button'); n = l.count(); i = next(i for i in range(n) if (l.nth(i).locator('span').inner_text() == a) == right); l.nth(i).click()
def drop(g): # закатить: ответил, ударил, не попал, снова ответил
    for _ in range(8):
        if not g.evaluate('__g.ui.quiz.may'): good(g)
        g.wait_for_function("sink()||__g.game.done", polling=100, timeout=12000); g.wait_for_function("__g.game.me?.done||__g.ui.quiz.open", timeout=16000)
        if g.evaluate('__g.game.me.done'): return
    raise Exception('не закатил')
def good(g): wait_q(g); press(g); g.wait_for_function("__g.ui.quiz.may", timeout=5000)
with sync_playwright() as p:
    b = shot.browser(p); A, H = player(b, 'Аня'), player(b, 'Боря')
    A.evaluate("__g.go('friends')"); A.click('#bNew'); A.wait_for_function("__g.scr=='lobby'"); A.click('#rY'); code = A.evaluate('__g.conn.code'); H.evaluate(f"__g.join('{code}')"); H.wait_for_function("__g.scr=='lobby'&&__g.S.players.length==2"); H.click('#rY')
    A.click('#lMode .mq'); H.wait_for_function("__g.S.set.g=='quiz'"); ok('гость видит режим: ' + H.inner_text('#lMode .on'), True); A.click('#lHoles button:nth-child(1)'); A.click('#bStart'); H.wait_for_function("__g.scr=='hud'")
    wait_q(A); wait_q(H); ok('вопросы разные', A.inner_text('#qT') != H.inner_text('#qT')); pic(A, 'duo_ask')
    # удар при открытом вопросе не проходит ни пальцем, ни в обход экрана
    A.evaluate("(()=>{const g=__g.game,[x,y]=g.v.project(g.b.x,.3,-g.b.y);g.down({pointerId:1,isPrimary:true,clientX:x,clientY:y});g.move({pointerId:1,clientX:x,clientY:y+90});g.up({pointerId:1})})()"); ok('палец по полю не бьёт', A.evaluate('__g.game.n') == 0)
    H.evaluate("__g.conn.send({t:'st',n:1});__g.conn.send({t:'in',n:1})"); H.wait_for_timeout(700); ok('в обход сервер не даёт', H.evaluate('!__g.game.me.done&&__g.game.me.n==0&&__g.game.n==0'))
    wait_q(A); q0 = A.inner_text('#qT'); press(A, False); A.wait_for_selector('#qz.bad', timeout=4000); ok('ошибка: ' + A.inner_text('#qE').replace('\n', ' | '), True); ok('ошибшийся стоит', not A.evaluate('__g.game.canShoot()')); H.wait_for_selector('.qs.bad', timeout=3000); pic(H, 'duo_mark')
    wait_q(A); ok('после ошибки другой вопрос', A.inner_text('#qT') != q0)
    # спроси друга
    wait_q(A); A.click('#aids [data-k=friend]'); H.wait_for_selector('#qhelp.on', timeout=4000); 
    H.wait_for_selector('#qhelp.full .qa button'); left = lambda: H.evaluate("__g.ui.quiz.m.end-Math.max(__g.conn.now(),__g.ui.quiz.m.hd||0)"); l0 = left(); ok('просьба крупно, отсчёт ' + H.inner_text('#qhN') + ', свой вопрос спрятан', int(H.inner_text('#qhN')) >= 14 and not H.evaluate('__g.ui.quiz.open')); H.wait_for_timeout(5000); ok('через 5 с карточка на месте, осталось ' + H.inner_text('#qhN') + ', мои часы стоят', H.is_visible('#qhelp.full') and abs(left() - l0) < 60 and 8 <= int(H.inner_text('#qhN')) <= 11); pic(H, 'duo_help'); press(H, True, '#qhelp .qa', H.inner_text('#qhelp p')); A.wait_for_selector('#qA u', timeout=4000); ok('подсказка с именем: ' + A.inner_text('#qA u'), True); pic(A, 'duo_tip'); press(A); A.wait_for_function('__g.ui.quiz.may', timeout=4000); H.wait_for_selector('#qhelp.on.end', timeout=3000); ok('итог: ' + H.inner_text('#qhelp').replace('\n', ' '), 'верная' in H.inner_text('#qhelp')); pic(H, 'duo_end'); H.wait_for_timeout(2500); ok('итог не пропал сразу', H.is_visible('#qhelp')); H.wait_for_function("__g.S.players.find(p=>p.id===__g.conn.me).hl===1||1"); A.wait_for_timeout(300); pic(A, 'duo_ok')
    # обновил страницу с правом на удар и с открытым вопросом
    A.reload(); A.wait_for_function('window.__ready'); A.evaluate(JS); A.wait_for_function("__g.scr=='hud'", timeout=15000) if '?r=' in A.url else (A.evaluate(f"__g.join('{code}')"), A.wait_for_function("__g.scr=='hud'", timeout=15000)); A.wait_for_function('__g.ui.quiz.may', timeout=6000); ok('право на удар пережило перезагрузку', True)
    # Боря морозит Аню: она ответила и собиралась бить. Нажал дважды подряд, списалось один раз
    H.evaluate("__g.store.p.coins=__g.store.p.coins"); cash = lambda g: g.evaluate('__g.store.p.coins'); toast = lambda g: g.inner_text('#toast'); c0 = cash(H); left = H.evaluate("__g.ui.quiz.m.end"); H.click('#bTrk'); H.wait_for_selector('#trk.on'); ok('полка: баланс и вопрос на месте', str(c0) in H.inner_text('#trk header') and (H.evaluate("!__g.ui.quiz.open") or H.is_visible('#qT'))); H.wait_for_timeout(350); pic(H, 'duo_shop')
    H.evaluate("(()=>{const b=document.querySelector('#trk [data-k=ice]');b.click();b.click()})()"); A.wait_for_function("__g.game.has('freeze')", timeout=4000); H.wait_for_function("__g.game.balls.get([...__g.game.balls.keys()].find(k=>k!==__g.conn.me)).ef.freeze>__g.conn.now()", timeout=4000)
    ok('Аня видит: ' + toast(A).replace('\n', ' '), 'морозит тебя' in toast(A) and 'Боря' in toast(A)); ok('Боря видит: ' + toast(H), 'во льду' in toast(H)); ok('бить нельзя, право цело', not A.evaluate('__g.game.canShoot()') and A.evaluate('__g.ui.quiz.may')); ok(f'деньги {c0} -> {cash(H)}', cash(H) == c0 - 25); ok('полка закрылась', not H.is_visible('#trk')); H.click('#bTrk'); H.wait_for_timeout(350); H.click('#trk [data-k=gust]'); H.wait_for_timeout(700); ok('сразу вторую нельзя: ' + toast(H), 'пауза' in toast(H) and cash(H) == c0 - 25); pic(A, 'duo_iced'); pic(H, 'duo_icer'); H.evaluate("document.querySelector('#trk.on [data-x]')?.click()")
    A.wait_for_function('__g.game.canShoot()', timeout=9000); ok('лёд растаял, можно бить', True)
    # ответ сервера потерялся при обрыве: действие было, чек оплачен после возвращения
    H.wait_for_timeout(3000); H.evaluate("(()=>{const c=__g.conn,r=c.recv.bind(c);c.recv=m=>{if(m.t==='bought'){c.recv=r;c.lost();return}r(m)}})()"); H.evaluate("document.querySelector('#trk.on')||document.querySelector('#bTrk').click()"); H.wait_for_timeout(350); H.click('#trk [data-k=gust]'); H.wait_for_function(f"__g.store.p.coins==={c0 - 35}", timeout=9000); ok('обрыв: чек оплачен один раз', H.evaluate('__g.store.p.bills.length') == 2); H.wait_for_timeout(600); ok('деньги те же', cash(H) == c0 - 35)
    A.wait_for_function('__g.game.canShoot()', timeout=9000)
    A.evaluate("__g.game.shoot({ang:1.57,pow:.15})"); A.wait_for_function("__g.ui.quiz.s=='roll'"); A.wait_for_function("__g.ui.quiz.open&&__g.ui.quiz.s=='ask'", timeout=16000); still = A.evaluate('__g.game.b.still>0'); ok('мяч встал и пришёл вопрос', still); a, c = A.evaluate('[__g.game.b.x,__g.game.b.y]'), H.evaluate("(()=>{const G=__g.game,q=[...G.balls].find(([i])=>i!==G.conn.me)[1];return [q.x,q.y]})()"); ok('мяч у обоих в одном месте', abs(a[0] - c[0]) + abs(a[1] - c[1]) < .1)
    H.wait_for_timeout(6000); wait_q(A); H.evaluate("document.querySelector('#trk.on')||document.querySelector('#bTrk').click()"); H.wait_for_timeout(350); H.click('#trk [data-k=mix]'); A.wait_for_function("__g.ui.quiz.m.mix", timeout=16000); wait_q(A); A.wait_for_function("__g.ui.quiz.perm?.some((x,i)=>x!==i)", timeout=9000); ok('карусель: места другие', True); A.wait_for_timeout(500); pic(A, 'duo_mix'); ok('денег стало ' + str(cash(H)), cash(H) == c0 - 50); H.click('#bTrk'); H.wait_for_timeout(300); ok('три покупки, больше нельзя', H.locator('#trk .tks button:not([disabled])').count() == 0); H.click('#trk [data-x]')
    H.evaluate('__g.account.sync()'); ok('монеты сохранены на сервере', H.context.request.get(B + '/api/acc/me?rev=-1', headers={'authorization': 'Bearer ' + H.key}).json()['prof']['coins'] == c0 - 50)
    press(A); A.wait_for_function('__g.ui.quiz.may', timeout=5000); ok('в карусели засчитан тот вариант, что под пальцем', True); A.evaluate("__g.game.shoot({ang:1.57,pow:.1})"); wait_q(A)
    q1 = A.inner_text('#qT'); A.reload(); A.wait_for_function('window.__ready'); A.evaluate(JS); A.evaluate(f"__g.scr=='hud'||__g.join('{code}')"); A.wait_for_function("__g.ui.quiz.open", timeout=15000); ok('вопрос восстановился', A.inner_text('#qT') == q1)
    # обрыв с ответом внутри
    H.wait_for_function("__g.ui.quiz.open&&__g.ui.quiz.s==='ask'&&__g.ui.quiz.m.end-__g.conn.now()>8000", timeout=40000); H.wait_for_timeout(420); H.evaluate("(()=>{const c=__g.conn;c.ws.close=()=>{};c.lost()})()"); press(H); H.wait_for_function('__g.ui.quiz.may', timeout=9000); ok('ответ дошёл после обрыва', True)
    for hole in range(3):
        for g in (A, H):
            g.wait_for_function(f"__g.S.phase=='play'&&__g.S.i=={hole}&&__g.conn.now()>__g.S.t0", timeout=20000)
            drop(g)
            if g == A and hole == 0: A.wait_for_timeout(1700); pic(A, 'duo_done')
        for g in (A, H): g.wait_for_function("__g.scr=='res'", timeout=9000)
        if hole == 0: pic(A, 'duo_res')
        A.click('#bNext'); H.click('#bNext'); A.wait_for_function(f"__g.S.phase=='final'||__g.S.i>{hole}")
    for g in (A, H): g.wait_for_function("__g.scr=='fin'")
    pic(H, 'duo_fin'); print('  ', A.inner_text('#fTitle'), A.inner_text('#fSub'), A.inner_text('#fRew'), '|', H.inner_text('#fRew').replace('\n', ' ')); ok('помощь в итогах и монетах', 'помощь 1' in H.inner_text('#fList') and 'за помощь' in H.inner_text('#fRew'))
    A.click('#bMode'); H.wait_for_function("__g.scr=='lobby'"); ok('снова в комнате', True); b.close()
print('ОШИБКИ', bad) if bad else print('всё прошло'); sys.exit(bool(bad))
