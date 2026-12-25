# Несколько «телефонов» с плохой связью играют через настоящий сервер. Меряем то, что нарисовано: расхождение мяча у хозяина и у соперника и скачки.
#   PORT=8841 python3 test/sync.py задержка джиттер [игроков 2] [секунд 60] [обрыв: 0 нет, 1 дыры по 0,7 с, 2 ещё и обрывы на 3-8 с] [тормоза: 1 = кадры по 0,2-0,7 с] [сид]
# Сервер: npx wrangler dev --port 8841 --var TEST:1
import sys, os, json, random, secrets, urllib.request, bisect, math
from playwright.sync_api import sync_playwright
PORT = os.environ.get('PORT', '8810'); A = [int(x) for x in sys.argv[1:]] + [None] * 7; LAT, JIT, N, SEC, HOLE, SLOW, SEED = [d if a is None else a for a, d in zip(A, (90, 60, 2, 60, 1, 0, 1))]
def account(i):
    b = {'nick': 'т' + secrets.token_hex(5), 'pin': '1234', 'key': secrets.token_hex(32), 'prof': {'v': 2, 'coins': 50, 'own': {'c': ['smile'], 'b': ['own'], 'h': ['none'], 't': ['none']}, 'look': {'c': 'smile', 'b': 'own', 'h': 'none', 't': 'none'}, 'st': {'games': 0, 'wins': 0, 'aces': 0}}}
    r = urllib.request.Request(f'http://127.0.0.1:{PORT}/api/acc/new', json.dumps(b).encode(), {'content-type': 'application/json'}); o = json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r)); return {'key': b['key'], 'id': o.get('id', ''), 'nick': b['nick']}
WS = """(()=>{const L=%d,J=%d,S=%d,W=WebSocket;let hole=0,off=0;const all=new Set();if(S)setInterval(()=>{hole=Date.now()+700},6500);window.__cut=ms=>{off=Date.now()+ms;for(const d of all)d.dead=1};
class D{constructor(u){all.add(this);this.a=0;this.b=0;if(off>Date.now()){this.dead=1;this.w={readyState:0,close(){},send(){}};setTimeout(()=>this.onclose?.({code:1006}),300);return}this.w=new W(u);const q=(k,f)=>{const n=performance.now();let at=n+L+Math.random()*J;if(hole>Date.now())at=Math.max(at,n+hole-Date.now());at=Math.max(at,this[k]);this[k]=at;setTimeout(()=>{if(!this.dead)f()},at-n)};this.q=q;
this.w.onopen=e=>this.onopen?.(e);this.w.onclose=e=>this.dead||this.onclose?.(e);this.w.onmessage=e=>q('a',()=>this.onmessage?.(e))}
get readyState(){return this.w.readyState}send(m){if(!this.dead)this.q('b',()=>{try{this.w.send(m)}catch{}})}close(c,r){all.delete(this);try{this.w.close(c,r)}catch{}}}
window.WebSocket=D;Object.assign(D,{OPEN:1,CONNECTING:0,CLOSED:3})})()""" % (LAT, JIT, HOLE)
RUN = """window.__log=[];window.__out=[];window.__stat={pr:0,bump:0,shot:0};(()=>{const G=__g;G.view.render=function(){this.moved=false};G.ui.hud=()=>{};G.ui.av=()=>'';let l=performance.now(),ice=0;const SLOW=%d;
const T0=G.game.touch;let sb=0;setInterval(()=>{if(G.conn&&G.conn!==sb){sb=G.conn;const s=sb.send.bind(sb);sb.send=m=>{if(m.t==='bump'){__stat.bump++;(window.__ev||=[]).push([G.S.i,m.to,G.game.T],[G.S.i,G.conn.me,G.game.T])}s(m)}}},100);
setInterval(()=>{const n=performance.now();if(SLOW&&Math.random()<.006)ice=n+200+Math.random()*500;if(n<ice)return;const dt=(n-l)/1000;l=n;G.step(dt);const g=G.game;if(g.on&&G.S.phase==='play'&&g.T>0){const near=(x,y)=>g.C.portals.some(o=>[o.a,o.b].some(p=>Math.hypot(x-p[0],y-p[1])<1));
for(const [id,b] of g.balls){const w=b.m.root.position,me=id===G.conn.me;__log.push([G.S.i,id,me?1:0,+g.T.toFixed(4),+w.x.toFixed(3),+(-w.z).toFixed(3),+(b.m.root.scale.x/(b.sc*1.06)).toFixed(2),b.out||(me&&g.done)?1:0,near(w.x,-w.z)?1:0,dt>.1?1:0,me?+(G.conn.now()-g.t0).toFixed(0):0])}
for(const [id,b] of g.balls)if((id===G.conn.me?g.done&&g.b.sunk:b.out)&&!b.lg){b.lg=1;__out.push([G.S.i,id,id===G.conn.me?1:0,G.conn.now()])}}},14);
setInterval(()=>{const g=G.game;if(!g.on||G.S.phase!=='play'||g.done)return;const o=G.S.players.filter(p=>p.id!==G.conn.me&&p.on&&!p.done);if(g.me?.held.length&&o.length&&Math.random()<.02){__stat.pr++;g.use(0,o[0].id)}
if(!g.canShoot()||Math.random()<.85)return;const h=g.b.alt?g.map.h2:g.map.h,b=g.b;let a=Math.atan2(h[1]-b.y,h[0]-b.x)+(Math.random()-.5)*(Math.random()<.5?.15:1.4),p=Math.min(1,.12+Math.hypot(h[0]-b.x,h[1]-b.y)*.07+Math.random()*.2);const q=[...g.balls].filter(([id,q])=>id!==G.conn.me&&!q.out&&Math.hypot(q.x-b.x,q.y-b.y)<5&&Math.hypot(q.x-g.map.s[0],q.y-g.map.s[1])>1)[0];if(q&&Math.random()<.5){a=Math.atan2(q[1].y-b.y,q[1].x-b.x);p=.5}__stat.shot++;g.shoot({ang:a,pow:p})},60)})()""" % SLOW
random.seed(SEED)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); P = []
    for i in range(N):
        c = b.new_context(viewport={'width': 390, 'height': 663}); c.add_init_script(WS + ";localStorage.lunkaAcc=" + json.dumps(json.dumps(account(i))) + ";if(!localStorage.lunka1)localStorage.lunka1=" + json.dumps(json.dumps({'name': 'И', 'tut': 9}))); g = c.new_page(); g.on('pageerror', lambda e: print('PAGEERROR', (e.stack or str(e))[:600])); g.goto(f'http://localhost:{PORT}/?manual&q=0'); g.wait_for_function('window.__ready'); g.evaluate(RUN); P.append(g)
    H = P[0]; H.evaluate("__g.go('friends');document.querySelector('#bNew').click()"); H.wait_for_function("__g.scr==='lobby'"); code = H.evaluate('__g.conn.code')
    for g in P[1:]: g.evaluate(f"__g.join('{code}')")
    H.wait_for_function(f"__g.scr==='lobby'&&__g.S.players.length==={N}"); H.evaluate("__g.conn.send({t:'set',n:6,w:'mix'});__g.conn.send({t:'start'})"); ids = [g.evaluate('__g.conn.me') for g in P]; cuts = 0
    for s in range(SEC):
        H.wait_for_timeout(1000); [g.evaluate("__g.S?.phase==='res'&&__g.conn.send({t:'next'})") for g in P]
        if HOLE == 2 and s % 14 == 9: random.choice(P).evaluate(f'__cut({random.randint(3000, 8000)})'); cuts += 1
    L = [g.evaluate('__log') for g in P]; OUT = [g.evaluate('__out') for g in P]; st = [g.evaluate('__stat') for g in P]; EV = [e for g in P for e in g.evaluate('window.__ev||[]')]; names = P[0].evaluate('__g.S.list.map(i=>i)'); b.close()
q = lambda a, x: sorted(a)[int(len(a) * x)] if a else 0
stuck = {}; own = {}; err = []; still = []; roll = []; ph = [[], [], []]; bm = []; jo = []; jr = []; frames = 0
for k, l in enumerate(L):
    for r in l:
        if r[2]: own.setdefault((r[0], r[1]), []).append(r)
for k, l in enumerate(L):
    last = {}
    for r in l:
        frames += 1; w = last.get(r[1]); last[r[1]] = r
        if w and w[0] == r[0] and min(w[6], r[6]) > .3 and not r[7] and not w[7] and not (r[8] and w[8] or (r[8] or w[8]) and r[3] - w[3] > .04):
            d = math.hypot(r[4] - w[4], r[5] - w[5]); dt = max(.004, r[3] - w[3])
            if d > .25 + dt * (17 if r[2] else 34) * (2.2 if HOLE == 2 and not r[2] else 1): (jo if r[2] else jr).append((round(d, 2), round(dt, 3), 'карта', names[r[0]], round(r[3], 1), r[4:7], w[4:7]))
        if not r[2]:
            O = own.get((r[0], r[1]), []); i = bisect.bisect([x[3] for x in O], r[3]) - 1 if len(O) < 50 else bisect.bisect(O, r[3], key=lambda x: x[3]) - 1
            if 2 < i < len(O) - 90 and not r[7] and not O[i][7] and min(r[6], O[i][6]) > .9:
                e = math.hypot(r[4] - O[i][4], r[5] - O[i][5]); err.append(e); a = O[max(0, i - 5)]; mv = math.hypot(O[i][4] - a[4], O[i][5] - a[5]) > .01; z = O[max(0, i - 90)]
                if mv:
                    roll.append(e); j = i
                    if any(v[0] == r[0] and v[1] == r[1] and -.1 < r[3] - v[2] < 2.5 for v in EV): bm.append(e); continue
                    while j > 0 and O[i][3] - O[j][3] < 1.6 and math.hypot(O[j][4] - O[max(0, j - 4)][4], O[j][5] - O[max(0, j - 4)][5]) > .004: j -= 1
                    t = O[i][3] - O[j][3]; ph[0 if t < .35 else 1 if t < .7 else 2].append(e)
                elif math.hypot(O[i][4] - z[4], O[i][5] - z[5]) < .01:
                    still.append(e)
                    if e > .1: stuck.setdefault((k, names[r[0]], r[1][:5]), []).append((round(r[3], 1), round(e, 2), O[i][4:6], r[4:6]))
mine = {(o[0], o[1]): o[3] for l in OUT for o in l if o[2]}; lag = [o[3] - mine[(o[0], o[1])] for l in OUT for o in l if not o[2] and (o[0], o[1]) in mine]
print(f'пинг {LAT * 4}+{JIT * 2} мс туда-обратно между телефонами x2, игроков {N}, дыры {HOLE}, обрывов {cuts}, тормоза {SLOW}: кадров {frames}, ударов {sum(x["shot"] for x in st)}, подлянок {sum(x["pr"] for x in st)}, столкновений {sum(x["bump"] for x in st)}')
print(f'  расхождение: медиана {q(err, .5):.3f}, 95% {q(err, .95):.2f}; в движении 50% {q(roll, .5):.2f}, 95% {q(roll, .95):.2f}; после удара до .35 с 95% {q(ph[0], .95):.2f}, .35-.7 с {q(ph[1], .95):.2f}, дальше {q(ph[2], .95):.2f} (50% {q(ph[2], .5):.3f}); после столкновений 50% {q(bm, .5):.2f}, 95% {q(bm, .95):.2f}; лежащий 95% {q(still, .95):.3f}, 99% {q(still, .99):.3f}')
print(f'  скачки: свой {len(jo)} {jo[:6]}, чужой {len(jr)} {jr[:8]}; попадание у соперника позже на {q(lag, .5):.0f} мс, 95% {q(lag, .95):.0f} мс ({len(lag)})')

for k, v in stuck.items(): print('  лежащий не там: смотрит', k[0], 'карта', k[1], 'мяч', k[2], 'кадров', len(v), 'с', v[0], 'по', v[-1])
