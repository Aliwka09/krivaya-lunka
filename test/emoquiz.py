# Реакции при открытом вопросе: палец не попадает в ответ. PORT=... python3 test/emoquiz.py
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); import shot; from playwright.sync_api import sync_playwright
bad=0
with sync_playwright() as p:
    b=shot.browser(p)
    for w,h in ((390,663),(844,390)):
        g=shot.page(b,w,h,dpr=1,q=0,store={'coins':640,'name':'А','tut':3,'rules':1}); g.evaluate("Object.assign(__g.solo,{n:3,g:'quiz',h:3,d:3,w:'mix'});__g.startSolo();clk(6500,10);{const r=__g.conn.room;for(let i=0;i<40&&r.ask.q(r.players[0]).t!=='q';i++)r.ask.give(r.players[0]);__g.conn.bot=()=>{};clk(500,10)}")
        g.evaluate("document.querySelector('#bEmo').click();clk(100,10)"); g.wait_for_timeout(250); q=g.locator('#emos button'); c=g.evaluate("__g.ui.emoN||0")
        for i in range(20): r=q.nth(i).bounding_box(); g.touchscreen.tap(r['x']+r['width']/2,r['y']+r['height']/2)
        n=g.evaluate("__g.ui.emoN")-c; s=g.evaluate("__g.ui.quiz.sent"); tog=g.evaluate("(()=>{const r=document.querySelector('#bEmo').getBoundingClientRect();return !!document.elementFromPoint(r.x+20,r.y+20)?.closest('#bEmo')})()"); g.wait_for_timeout(200); g.screenshot(path=f'/tmp/eq_{w}.png'); print(w,h,'нажато',n,'ответ',s,'кнопка доступна',tog,flush=True); bad|=n!=20 or s>=0; g.context.close()
    b.close()
sys.exit(bad)
