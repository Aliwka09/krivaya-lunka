# Сколько работы падает в один кадр (без отрисовки: видеокарты тут нет). Настоящие часы, матч с ботами, процессор замедлен.
#   PORT=8841 python3 test/perf.py [замедление 4] [секунд 45]
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import shot; from playwright.sync_api import sync_playwright
K = int(sys.argv[1]) if len(sys.argv) > 1 else 4; SEC = int(sys.argv[2]) if len(sys.argv) > 2 else 45
JS = """async SEC=>{const G=__g,V=G.view,out={},rec=(k,ms)=>{(out[k]||=[]).push(ms)},wrap=(o,k,n)=>{const f=o[k];if(!f)return;o[k]=function(...a){const t=performance.now(),r=f.apply(this,a);rec(n,performance.now()-t);return r}};
V.render=function(){this.moved=false;if(this.adapt)0};wrap(G.game,'begin','лунка: сборка на старте');wrap(G.game,'prep','лунка: сборка заранее');wrap(G.game,'plan','удар: путь');wrap(G.game,'work','путь за кадр');wrap(G.ui,'hud','надписи');wrap(V,'warm','шейдеры на старте');wrap(V,'ahead','шейдеры заранее');wrap(G.game,'drawAim','прицел');
G.solo.n=3;G.solo.h=3;G.startSolo();wrap(G.conn,'update','боты и правила');{const b=G.game.begin.bind(G.game),h=()=>{if(G.game.hole&&!G.game.hole.wr){G.game.hole.wr=1;wrap(G.game.hole,'update','карта: движение')}};h();G.game.begin=function(...a){b(...a);h()}};let shots=0,n=0,end=performance.now()+SEC*1000,l=performance.now();const big=[];
while(performance.now()<end){await new Promise(r=>setTimeout(r,12));const t=performance.now();G.step((t-l)/1000);l=t;const ms=performance.now()-t,g=G.game,ph=g.on?(G.S.phase==='res'?'таблица':g.T<0?'отсчёт':'игра'):'-';rec('КАДР '+ph,ms);if(ph==='игра'&&ms>12)big.push(ms.toFixed(0)+'@'+g.T.toFixed(1));
if(g.on&&++n%25===0&&g.canShoot()){const h=g.map.h,b=g.b;g.shoot({ang:Math.atan2(h[1]-b.y,h[0]-b.x)+(Math.random()-.5)*.8,pow:.4+Math.random()*.6});shots++}else if(g.on&&g.canShoot()&&!g.aim){const[x,y]=V.project(g.b.x,.3,-g.b.y);g.aim={id:9,sx:x,sy:y,x,y:y+90}}
if(G.S.phase==='res'&&g.pre&&!g.warmPre)G.conn.send({t:'next'})}return [out,big,shots]}"""
with sync_playwright() as p:
    b = shot.browser(p); c = b.new_context(viewport={'width': 390, 'height': 663}); c.add_init_script("if(!localStorage.lunka1)localStorage.lunka1=" + shot.json.dumps(shot.json.dumps({'name': 'А', 'tut': 9}))); g = c.new_page(); g.on('pageerror', lambda e: print('PAGEERROR', e.stack[:400]))
    g.goto(f"http://localhost:{os.environ.get('PORT', '8787')}/?manual&q=0"); g.wait_for_function('window.__ready'); c.new_cdp_session(g).send('Emulation.setCPUThrottlingRate', {'rate': K}); out, big, shots = g.evaluate(JS, SEC); b.close()
print(f'процессор медленнее в {K} раза, ударов {shots}; мс: раз, медиана, 99%, худший')
for k, a in sorted(out.items()): a.sort(); print(f'  {k:28s} {len(a):5d} {a[len(a) // 2]:7.2f} {a[int(len(a) * .99)]:7.1f} {a[-1]:7.1f}')
print('  длинные кадры в игре (>12 мс):', len(big), big[:15])
