# Снимки режима «Мусабака»: PORT=8871 python3 test/quizshots.py /tmp/mq [размеры] [экраны] [q]
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); os.environ.setdefault('PORT', '8871')
import shot, ui
from playwright.sync_api import sync_playwright
JS = """window.Q={
 go(bots=3,f='q'){__g.solo.g='quiz';U.match(bots,1);clk(4700);const G=__g,r=G.conn.room;r.ask.tell(r.players[0]);G.step(.01);this.want(f)},
 want(f,len=1){const G=__g,r=G.conn.room,p=r.players[0];p.held=['friend','half','time','swap','chance','hint'];p.free=0;p.fl=0;let b=null,bl=-1;for(let i=0;i<80;i++){r.ask.give(p);const q=r.ask.q(p);if(q.t===f){const l=len*(q.q.length+q.a.join('').length);if(b===null||l>bl){b=q.id;bl=l}}}p.qz.id=b;p.qz.au=0;p.qz.free=0;p.qz.s='ask';p.gold=0;p.qz.hid=[];p.qz.o=f==='q'?[0,1,2,3]:[0,1];r.ask.tell(p);clk(700)},
 a(ok){const r=__g.conn.room,p=r.players[0],c=r.ask.right(p);r.msg('me',{t:'ans',n:p.qz.n,a:ok?c:(c+1)%p.qz.o.length})},
 help(f='q'){const r=__g.conn.room,x=r.players[1],q=r.players[0];x.free=0;r.ask.give(x);for(let i=0;i<60&&r.ask.q(x).t!==f;i++)r.ask.give(x);x.held=['friend'];r.msg(x.id,{t:'aid',k:'friend',n:x.qz.n})},
 qs(){const r=__g.conn.room;['ok','bad','ask'].forEach((s,i)=>{const p=r.players[i+1];if(p&&p.qz)__g.conn.on({t:'qs',id:p.id,s,k:i,ask:i==2?1:0})})}}"""
TR = "const r=__g.conn.room,ME=r.players[0],hex=(k,f='bot0',to='me')=>r.msg(f,{t:'buy',k,to,b:'t'+k+f+r.now()});"
SC = {'trk': ("Q.go(3,'q');__g.store.p.bag={ice:3};document.querySelector('#bTrk').click()", 1200), 'trkto': ("Q.go(3,'q');" + TR + "r.players[1].sh=1;r.players[2].hx=r.now();r.sync();__g.conn.update(.01);document.querySelector('#bTrk').click();window.__o+=500;document.querySelector('#trk [data-k=ice]').click()", 900),
 'trkok': ("Q.go(3,'q');Q.a(true);clk(600);document.querySelector('#bTrk').click()", 1200), 'trk1': ("Q.go(1,'hh');__g.store.p.coins=12;document.querySelector('#bTrk').click()", 1200), 'ice': ("Q.go(3,'q');Q.a(true);clk(200);" + TR + "hex('ice')", 500), 'icq': ("Q.go(3,'q');" + TR + "hex('ice')", 500), 'fog': ("Q.go(3,'q');" + TR + "hex('fog','bot1')", 500),
 'mix': ("Q.go(3,'q');" + TR + "hex('mix','bot2')", 2700), 'sand': ("Q.go(3,'hh');" + TR + "hex('sand')", 500), 'hv': ("Q.go(3,'q');" + TR + "ME.nx={heavy:1};r.ask.give(ME)", 700), 'shd': ("Q.go(3,'q');" + TR + "r.msg('me',{t:'buy',k:'shield',b:'zzzz1'});clk(300);hex('fog')", 400), 'other': ("Q.go(3,'q');" + TR + "hex('giant','bot0','bot2')", 500),
 'shopp': ("__g.store.p.bag={ice:5,fog:2};__g.go('shop');document.querySelector('#tabs button:last-child').click()", 900), 'solo': ("__g.solo.g='quiz';__g.go('solo')", 1500), 'lobby': ("U.lobby(4);U.st(s=>{s.phase='lobby';s.set.g='quiz';return s})", 1500), 'rule': ("__g.solo.g='quiz';U.match(3)", 1500),
 'hh': ("Q.go(3,'hh');Q.qs()", 300), 'yn': ("Q.go(3,'yn')", 300), 'q': ("Q.go(3,'q');Q.qs()", 300), 'tips': ("Q.go(3,'q');const r=__g.conn.room,p=r.players[0];r.msg('me',{t:'aid',k:'friend',n:p.qz.n});r.msg('bot0',{t:'tip',to:'me',n:p.qz.n,a:0});r.msg('bot1',{t:'tip',to:'me',n:p.qz.n,a:3})", 2500),
 'half': ("Q.go(3,'q');Q.a;__g.conn.room.msg('me',{t:'aid',k:'half',n:__g.conn.room.players[0].qz.n})", 300), 'bad': ("Q.go(3,'q');Q.a(false)", 900), 'ok': ("Q.go(3,'q');__g.conn.room.players[0].sr=2;Q.a(true)", 900), 'okmini': ("Q.go(3,'q');Q.a(true);clk(1500);document.querySelector('#qok').classList.add('mini');Q.help()", 600),
 'help': ("Q.go(3,'q');Q.help()", 600), 'helph': ("Q.go(1,'q');Q.help('hh')", 9000), 'helpe': ("Q.go(3,'q');Q.help();clk(900);const r=__g.conn.room,x=r.players[1];r.msg(x.id,{t:'ans',n:x.qz.n,a:r.ask.right(x)})", 600),
 'helpm': ("Q.go(3,'q');Q.help();clk(900);const r=__g.conn.room,x=r.players[1];document.querySelectorAll('#qhelp .qa button')[r.ask.right(x)].click();clk(300);r.msg(x.id,{t:'ans',n:x.qz.n,a:r.ask.right(x)})", 500), 'helps': ("Q.go(3,'q');Q.help();clk(900);document.querySelectorAll('#qhelp .qa button')[0].click()", 600),
 'gold': ("Q.go(3,'q');const r=__g.conn.room,p=r.players[0];p.sr=4;p.qz.au=1;r.ask.tell(p)", 400), 'flash': ("Q.go(3,'q');const r=__g.conn.room,p=r.players[0];p.qz.fl=1;p.qz.ht=1;p.held=['half','swap','time','chance'];r.ask.tell(p)", 400), 'hint': ("Q.go(3,'q');const r=__g.conn.room,p=r.players[0];for(const k of ['chance','hint'])r.msg('me',{t:'aid',k,n:p.qz.n})", 2400),
 'okg': ("Q.go(3,'q');const p=__g.conn.room.players[0];p.sr=2;p.qz.au=1;Q.a(true)", 900), 'okn': ("Q.go(3,'q');const p=__g.conn.room.players[0];p.sr=3;Q.a(true)", 900),
 **{'l' + k: ("Q.go(3,'q');Q.a(true);clk(4200);" + TR + "ME.qz.s='roll';ME.qz.until=1e15;r.ask.tell(ME);" + f"r.ask.loot=p=>{v};r.boxes[0]=0;r.msg('me',{{t:'box',i:0}})", 500) for k, v in {'aid': "(p.held=['hint'],{kind:'hint'})", 'coin': "(p.cn=15,{kind:'coins',c:15})", 'hex': "(r.ask.strike(p,r.players[1],'giant',r.now(),{box:1}),{kind:'hex',hk:'giant',to:'bot0'})", 'free': "({kind:'free'})", 'gold': "({kind:'gold'})"}.items()},
 'rev': ("Q.go(3,'q');Q.a(false);clk(300);Q.want('hh');Q.a(false);clk(300);const r=__g.conn.room;r.players.forEach((p,i)=>{p.sc=[2];p.pt=[5-i];p.done=true});r.i=0;U.st({phase:'final'})", 1500), 'revo': ("Q.go(3,'q');Q.a(false);clk(300);Q.want('hh');Q.a(false);clk(300);const r=__g.conn.room;r.players.forEach((p,i)=>{p.sc=[2];p.pt=[5-i];p.done=true});r.i=0;U.st({phase:'final'});document.querySelector('#bRev').click()", 1500), 'done': ("Q.go(3,'q');__g.game.done=true;__g.game.b.sunk=true;__g.game.b.hx=__g.game.b.x;__g.game.b.hy=__g.game.b.y;__g.game.sunkAt=performance.now()-5000;const r=__g.conn.room;r.players[0].n=1;r.finish(r.players[0],1);r.end+=1e5;r.sync();Q.help()", 1500),
 'res': ("Q.go(3,'q');const r=__g.conn.room;r.players.forEach((p,i)=>{p.sc=[i+2];p.pt=[[5,3,2,0][i]];p.qk=5-i;p.hl=[2,0,1,0][i];p.done=true;p.made=i<3});U.st({phase:'res',end:Date.now()+9000})", 600),
 'fin': ("Q.go(3,'q');const r=__g.conn.room;r.players.forEach((p,i)=>{p.sc=[2,3,4];p.pt=[[5,3,5],[3,5,2],[2,1,3],[0,0,0]][i];p.qk=15-i;p.hl=[2,0,5,0][i];p.done=true});r.i=2;U.st({phase:'final'})", 2500), 'pause': ("Q.go(3,'q');document.querySelector('#bPause').click()", 100)}
if __name__ == '__main__':
    d = sys.argv[1]; sizes = (sys.argv[2] if len(sys.argv) > 2 else '360x640,390x844,844x390').split(','); names = sys.argv[3] if len(sys.argv) > 3 else 'all'; names = list(SC) if names == 'all' else names.split(','); q = sys.argv[4] if len(sys.argv) > 4 else '0'; os.makedirs(d, exist_ok=True)
    with sync_playwright() as p:
        b = shot.browser(p)
        for z in sizes:
            w, h = map(int, z.split('x')); fs = []
            for n in names:
                g = shot.page(b, w, h, dpr=1.5, q=q, store=ui.STORE); g.evaluate(ui.JS); g.evaluate(JS); code, t = SC[n]; g.evaluate(f"(()=>{{{code}}})()"); g.evaluate(f"clk({t},20)"); g.wait_for_timeout(400); f = f'{d}/{z}_{n}.png'; g.screenshot(path=f); fs.append(f); g.context.close()
            ui.sheet(fs, f'{d}/sheet_{z}.jpg', H=760 if h > w else 380, cols=6 if h > w else 3)
        b.close()
