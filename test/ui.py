# Снимки интерфейса: python3 test/ui.py <папка> <ширина>x<высота>[,...] <экран>[,...] [q]. Собирает всё в одну картинку sheet.jpg.
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import shot
from playwright.sync_api import sync_playwright
from PIL import Image
os.environ.setdefault('PORT', '8803')
STORE = {'coins': 640, 'name': 'Абдуали', 'tut': 3, 'look': {'c': 'smile', 'b': 'own', 'h': 'party', 't': 'none'}}
JS = """window.U={
 names:['Абдуали','Константинус','Пельмень','Мармеладова'],
 match(bots=3,map=1,slow=1){const G=__g;G.solo.n=bots;G.startSolo();const c=G.conn,r=c.room;r.list=[map,2,5,3,4,0];r.i=0;r.match='t'+map+Math.random();r.players.forEach((p,i)=>p.name=this.names[i]);r.hole();G.step(.01);if(slow)c.bot=()=>{};return c},
 st(o){const c=__g.conn;c.update=()=>{};const s=c.room.state();c.on(Object.assign(s,typeof o==='function'?o(s):o))},
 mode(g){const r=__g.conn.room;r.set.g=g;__g.S.set.g=g},
 spec(g,n=3){this.match(n);clk(4500);this.mode(g);const G=__g.game,r=__g.conn.room;r.players[0].done=true;r.players[0].held=['freeze'];G.done=true;G.b.sunk=true;G.b.hx=G.b.x;G.b.hy=G.b.y;G.sunkAt=performance.now()-5000;this.st({})},
 lobby(n){this.match(n-1);__g.conn.code='4821';document.querySelector('#roomCode b').textContent='4821';this.st({phase:'lobby'})},
 score(a){__g.conn.room.players.forEach((p,i)=>{p.sc=a[i];p.done=true;p.n=a[i].at(-1);p.best=0})}
}"""
# экран: (код, время часов после)
SC = {
 'home': ("__g.go('home')", 2500), 'homeg': ("__g.store.p.gift=__g.store.day();__g.go('home')", 2500),
 'friends': ("__g.go('friends')", 1500), 'solo': ("__g.go('solo')", 1500), 'set': ("__g.go('set')", 1500), 'shop': ("__g.go('shop')", 2500),
 'lobby1': ("U.lobby(1)", 2500), 'lobby4': ("U.lobby(4)", 2500), 'lobby4g': ("U.lobby(4);U.st({phase:'lobby',host:'bot0'})", 2500),
 'cd': ("U.match(3)", 1300), 'cdover': ("U.match(1,5)", 600), 'hud': ("U.match(3)", 5500), 'hud2': ("U.match(1,5)", 5500), 'tut': ("__g.store.p.tut=0;U.match(1)", 5500),
 'full': ("U.match(3);clk(4500);const g=__g.game,n=Date.now();g.me.held.push('freeze','ink');__g.ui.held(g.me.held,true);g.ef={giant:n+7000,reverse:n+12000,cube:n+3000};g.n=4", 700),
 'tgt': ("U.match(3);clk(4500);__g.game.me.held.push('freeze','ink');__g.ui.held(__g.game.me.held);document.querySelector('.slot[data-s=\"0\"]').click()", 200),
 'emos': ("U.match(3);clk(4500);document.querySelector('#bEmo').click();['me','bot0','bot1','bot2'].forEach((i,k)=>__g.ui.emo(i,k*2))", 300),
 'aim': ("U.match(1);clk(4500);const g=__g.game,[x,y]=g.v.project(g.b.x,.3,-g.b.y);g.down({pointerId:1,clientX:x,clientY:y});g.move({pointerId:1,clientX:x+20,clientY:y+130})", 200),
 'ink': ("U.match(1);clk(4500);__g.ui.ink(6000)", 300), 'over': ("U.match(3);clk(4500);__g.game.over=true", 2000),
 'kbn': ("__g.go('friends');document.documentElement.style.setProperty('--kb','300px');document.querySelector('#code').value='4821'", 300), 'kbd': ("__g.go('set');document.querySelector('#bLoad').click();document.documentElement.style.setProperty('--kb','300px')", 300), 'watch': ("U.spec('classic')", 2200), 'watch2': ("U.spec('classic',1);__g.conn.room.players[0].jest=true;__g.ui.did='gust';U.st({})", 2200), 'watchd': ("U.spec('out',3);U.st(s=>{s.players[0].out=0;s.players[0].held=['ink'];return s})", 2200),
 'tom': ("U.match(1);clk(4500);__g.conn.on({t:'prank',from:'bot0',to:['me'],kind:'tomato',jest:1,until:Date.now()+3000,held:[],a:1})", 200), 'rules': ("__g.go('solo');__g.ui.rules()", 300), 'soloout': ("__g.solo.g='out';__g.go('solo')", 300),
 'rule': ("__g.conn;U.match(3);U.mode('out');__g.ui.rule(__g.S,9000)", 900), 'race': ("U.match(3);U.mode('race');U.score([[2],[3],[5],[12]]);__g.conn.room.players.forEach((p,i)=>{p.pt=[[5,3,2,1][i]];p.done=i>1});U.st({})", 5500),
 'resrace': ("U.match(3);clk(4500);U.mode('race');U.score([[2],[3],[5],[12]]);__g.conn.room.players.forEach((p,i)=>{p.pt=[[3,5,2,0][i]];p.made=i<3});U.st({phase:'res',end:Date.now()+9000})", 600),
 'resout': ("U.match(3);clk(4500);U.mode('out');U.score([[2],[3],[5],[12]]);__g.conn.room.players.forEach((p,i)=>{p.made=i<3;p.out=i>2?0:null});U.st({phase:'res',end:Date.now()+9000})", 600),
 'resduel': ("U.match(1);clk(4500);U.mode('out');U.score([[2],[3]]);__g.conn.room.ser=true;__g.conn.room.players.forEach((p,i)=>{p.made=true;p.ws=[1-i]});U.st({phase:'res',end:Date.now()+9000})", 600),
 'finrace': ("U.match(3);clk(4500);U.mode('race');U.score([[2,3,1],[3,3,2],[5,2,2],[12,3,5]]);__g.conn.room.i=2;__g.conn.room.players.forEach((p,i)=>{p.pt=[[5,5,3],[3,1,5],[2,3,2],[0,2,1]][i]});U.st({phase:'final'})", 3000),
 'finout': ("U.match(3);clk(4500);U.mode('out');U.score([[2,3,1],[3,3,2],[5,2,0],[12,0,0]]);__g.conn.room.i=2;__g.conn.room.players.forEach((p,i)=>{p.out=[null,2,1,0][i]});U.st({phase:'final'})", 3000),
 'finduel': ("U.match(1);clk(4500);U.mode('out');U.score([[2,3,1],[3,2,2]]);__g.conn.room.i=2;__g.conn.room.ser=true;__g.conn.room.players.forEach((p,i)=>{p.ws=[[1,0,1],[0,1,0]][i];p.out=[null,2][i]});U.st({phase:'final'})", 3000),
 'pause': ("U.match(1);clk(4500);document.querySelector('#bPause').click()", 100), 'code': ("__g.go('set');document.querySelector('#bLoad').click()", 100),
 'link': ("U.match(1);clk(4500);__g.conn.on({t:'link',up:false})", 300), 'note': ("__g.go('home');__g.ui.note('Не получилось вернуться в комнату')", 300),
 'res': ("U.match(3);clk(4500);U.score([[2],[3],[5],[12]]);U.st({phase:'res',end:Date.now()+9000})", 600),
 'res9': ("U.match(3);clk(4500);const r=__g.conn.room;r.list=[1,2,5,3,4,0,6,7,8];r.i=5;U.score([[2,3,1,4,2,3],[3,3,2,4,2,3],[5,2,2,12,3,4],[12,3,5,4,6,7]]);U.st({phase:'res',end:Date.now()+9000})", 600),
 'fincut': ("U.match(1);clk(4500);U.score([[2,3],[3,3]]);__g.conn.room.i=1;U.st(s=>{s.phase='final';s.cut={ids:['bot0'],names:['Константинус'],holes:2};return s})", 3000), 'top': ("__g.go('top')", 600), 'acc': ("__g.go('acc')", 600), 'inv': ("U.lobby(1);document.querySelector('#bInvite').click()", 600),
 'fin': ("U.match(3);clk(4500);U.score([[2,3,1,4,2,3],[3,3,2,4,2,3],[5,2,2,12,3,4],[12,3,5,4,6,7]]);__g.conn.room.i=5;U.st({phase:'final'})", 3000),
 'finl': ("U.match(3);clk(4500);U.score([[12,3,5,4,6,7],[3,3,2,4,2,3],[5,2,2,12,3,4],[2,3,1,4,2,3]]);__g.conn.room.i=5;U.st({phase:'final',host:'bot0'})", 3000),
}
def sheet(files, out, H=900, cols=5):
    ims = [Image.open(f).convert('RGB') for f in files]; ims = [i.resize((round(i.width * H / i.height), H), Image.LANCZOS) for i in ims]
    rows = [ims[k:k + cols] for k in range(0, len(ims), cols)]; W = max(sum(i.width + 10 for i in r) for r in rows); s = Image.new('RGB', (W, (H + 10) * len(rows)), '#222')
    for y, r in enumerate(rows):
        x = 0
        for i in r: s.paste(i, (x, y * (H + 10))); x += i.width + 10
    s.save(out, quality=88)
if __name__ == '__main__':
    d, sizes, names = sys.argv[1], sys.argv[2].split(','), sys.argv[3]; q = sys.argv[4] if len(sys.argv) > 4 else '0'; names = list(SC) if names == 'all' else names.split(','); os.makedirs(d, exist_ok=True); fs = []
    with sync_playwright() as p:
        b = shot.browser(p)
        for z in sizes:
            w, h = map(int, z.split('x'))
            for n in names:
                g = shot.page(b, w, h, dpr=2 if q != '0' else 1.5, q=q, store=STORE); g.evaluate(JS); code, t = SC[n]
                g.evaluate(f"(()=>{{{code}}})()"); g.evaluate(f"clk({t},20)"); g.wait_for_timeout(700); g.evaluate("clk(60,30);for(let i=0;i<8;i++)clk(250,4)" if n in ("home","homeg","friends","solo","set","shop","lobby1","lobby4","lobby4g","fin","finl") else "0")
                f = f'{d}/{z}_{n}.png'; g.screenshot(path=f); fs.append(f); g.context.close()
        b.close()
    ar = [Image.open(f).size for f in fs]; sheet(fs, f'{d}/sheet.jpg', H=int(os.environ.get('H', 900)), cols=int(os.environ.get('COLS', 5)))
