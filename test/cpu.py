# Сколько процессорного времени (не часов на стене) уходит на кадр игры: трассировка Chrome, время самого потока. Соседние программы не мешают сравнению.
#   PORT=8841 python3 test/cpu.py [секунд 40]
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__)); import shot; from playwright.sync_api import sync_playwright
SEC = int(sys.argv[1]) if len(sys.argv) > 1 else 40
RUN = """async SEC=>{const G=__g,V=G.view;let r=11;Math.random=()=>(r=r*16807%2147483647)/2147483647;V.render=function(){this.moved=false};G.solo.n=3;G.solo.k=2;G.startSolo();let l=performance.now();const end=l+SEC*1000;let n=0;
await new Promise(done=>{const f=()=>{const t=performance.now(),g=G.game;if(g.on&&g.T>0&&G.S.phase==='play'){performance.mark('play');if(++n%30===0&&g.canShoot()){const h=g.map.h,b=g.b;g.shoot({ang:Math.atan2(h[1]-b.y,h[0]-b.x)+(Math.random()-.5)*.8,pow:.3+Math.random()*.5});g.aim=null}else if(g.canShoot()&&!g.aim){const[x,y]=V.project(g.b.x,.3,-g.b.y);g.aim={id:9,sx:x,sy:y,x,y:y+90}}else if(g.aim)g.aim.y+=Math.sin(n/9)}
G.step((t-l)/1000);l=t;if(G.S?.phase==='res')G.conn.send({t:'next'});t<end?requestAnimationFrame(f):done()};requestAnimationFrame(f)})}"""
with sync_playwright() as p:
    b = shot.browser(p); c = b.new_context(viewport={'width': 390, 'height': 663}); c.add_init_script("if(!localStorage.lunka1)localStorage.lunka1=" + json.dumps(json.dumps({'name': 'А', 'tut': 9, 'rules': 1}))); g = c.new_page(); g.goto(f"http://localhost:{os.environ.get('PORT', '8787')}/?manual&q=0"); g.wait_for_function('window.__ready')
    b.start_tracing(page=g, categories=['devtools.timeline', 'blink.user_timing', 'v8', 'disabled-by-default-devtools.timeline']); g.evaluate(RUN, SEC); T = json.loads(b.stop_tracing())['traceEvents']; b.close()
M = [e for e in T if e['name'] == 'play']; tid = M[0]['tid']; pid = M[0]['pid']; E = [e for e in T if e.get('tid') == tid and e['pid'] == pid and e['ph'] == 'X']; ts = sorted(m['ts'] for m in M); import bisect
F = [e['tdur'] / 1000 for e in E if e['name'] == 'FireAnimationFrame' and (i := bisect.bisect_left(ts, e['ts'])) < len(ts) and ts[i] <= e['ts'] + e['dur']]; F.sort(); q = lambda a: F[min(len(F) - 1, int(len(F) * a))]
S = lambda names: sum(e.get('tdur', 0) for e in E if e['name'] in names and e['ts'] >= ts[0] and e['ts'] <= ts[-1]) / 1000 / len(F)
print(f"кадров игры {len(F)}; скрипт на кадр, мс процессора: медиана {q(.5):.2f}, 95% {q(.95):.2f}, 99% {q(.99):.2f}, худший {F[-1]:.1f}; вёрстка и стили {S(['Layout', 'UpdateLayoutTree']):.3f}, рисование страницы {S(['Paint', 'PrePaint', 'Layerize', 'Commit']):.3f}, мусор {S(['MinorGC', 'MajorGC', 'V8.GCScavenger']):.3f} мс на кадр; длиннее 4 мс: {sum(x > 4 for x in F)}")
