# Снимки экранов и карт. Время в странице управляемое: clk(мс) двигает часы и прогоняет кадры.
import sys, json
from playwright.sync_api import sync_playwright
CLOCK = """(()=>{const r=Date.now(),p=performance.now();let o=0;window.__o=0;Date.now=()=>Math.floor(r+window.__o);performance.now=()=>p+window.__o;
window.clk=(ms,fps=30,draw=1)=>{const G=window.__g,n=Math.max(1,Math.round(ms*fps/1000));const R=G.view.render;for(let i=0;i<n;i++){window.__o+=1000/fps;const last=i===n-1;if(!last)G.view.render=function(dt,k=5){const a=1-Math.exp(-dt*k);this.cp.lerp(this.tp,a);this.ct.lerp(this.tt,a);this.cam.position.copy(this.cp);this.cam.lookAt(this.ct);this.cam.updateMatrixWorld()};else G.view.render=R;G.step(1/fps)}G.view.render=R}})()"""
def page(b, w=390, h=844, dpr=2, q=3, extra='', store=None):
    c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=True, is_mobile=w < 700)
    c.add_init_script(CLOCK)
    if store: c.add_init_script("if(!localStorage.lunka1)localStorage.lunka1=" + json.dumps(json.dumps(store)))
    g = c.new_page(); g.on('pageerror', lambda e: print('PAGEERROR', e.stack[:600] if e.stack else e)); g.on('console', lambda m: print('CONSOLE', m.type, m.text[:300]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text else None)
    g.goto(f'http://localhost:' + __import__('os').environ.get('PORT', '8787') + f'/?manual&q={q}{extra}'); g.wait_for_function('window.__ready'); return g
def browser(p): return p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
def hole(g, i, over=True, t=4500):
    g.evaluate("""([i,over])=>{const G=__g;G.solo.n=3;G.startSolo();const r=G.conn.room;r.list=[i,i,i];r.i=0;r.match='t'+i+Math.random();r.hole();G.step(.01);G.game.over=over}""", [i, over]); g.evaluate(f'clk({t})')
if __name__ == '__main__':
    with sync_playwright() as p:
        b = browser(p); g = page(b, store={'coins': 640, 'name': 'Абдуали', 'tut': 3})
        for s in ['home', 'shop', 'friends', 'solo', 'set']:
            g.evaluate(f"__g.go('{s}');clk(3000);clk(30)"); g.wait_for_timeout(300); g.screenshot(path=f'/tmp/s_{s}.png')
        hole(g, 1, False); g.screenshot(path='/tmp/s_m1.png'); hole(g, 5, True); g.screenshot(path='/tmp/s_m5.png')
