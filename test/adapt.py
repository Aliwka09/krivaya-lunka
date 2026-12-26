# Автокачество на телефоне: что оно делает при разной частоте кадров. PORT=8810 python3 test/adapt.py
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import shot; from playwright.sync_api import sync_playwright
bad = 0
def ok(n, v, x=''):
    global bad; print('ok ' if v else 'НЕТ', n, x); bad += not v
with sync_playwright() as p:
    b = shot.browser(p); g = shot.page(b, w=390, h=700, dpr=3, q='auto', extra='&lite'); g.evaluate("""()=>{const V=__g.view;window.run=(n,f)=>{const h=[];for(let i=0;i<n;i++){const s=V.stp;V.adapt(f(V.stp,i));if(V.stp!==s)h.push(V.stp)}return h};window.zero=()=>{localStorage.removeItem('lunkaq4');V.setQuality('auto');V.calm=true;V.wait=null;V.skip=0}}""")
    j = "+(Math.random()-.5)*.002"
    ok('старт с лёгкой ступени', g.evaluate("zero(),__g.view.stp") == 1); ok('ровные 60: посреди лунки ничего не меняется', g.evaluate(f"run(3000,()=>1/60{j})") == []); g.evaluate('__g.view.climb()'); ok('между лунками чётче', g.evaluate('__g.view.stp') == 0)
    ok('энергосбережение: один шаг и тишина', g.evaluate(f"zero(),run(6000,()=>1/30{j})") == [2]); ok('повторный вход в том же режиме', g.evaluate(f"__g.view.climb(),run(3000,()=>1/30{j})") == [])
    r = g.evaluate(f"zero(),run(6000,s=>[1/28,1/38,1/47,1/60,1/60][s]{j}+(Math.random()<.3?.008:0)*(s<3))"); ok('слабый телефон: только вниз, до гладкого', r == [2, 3], r); g.evaluate('for(let i=0;i<5;i++)__g.view.climb()'); ok('и обратно не лезет', g.evaluate('__g.view.stp') == 3)
    ok('одиночные рывки не считаются', g.evaluate(f"zero(),run(3000,(s,i)=>i%50?1/60{j}:.05)") == [])
    r = g.evaluate(f"zero(),__g.view.calm=false,run(400,()=>1/40+(Math.random()-.5)*.012)"); ok('пока мяч катится, размер не трогаем', r == []); b.close()
print('ПРОБЛЕМ: %d' % bad if bad else 'АВТОКАЧЕСТВО ОК'); sys.exit(bad)
