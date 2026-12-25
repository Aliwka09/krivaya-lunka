# Мерцание слоёв: время и камера стоят, меняется только ближняя плоскость (точность глубины). Картинка обязана совпасть; отличаются лишь слои, спорящие по глубине.
#   PORT=8841 python3 test/flicker.py [карты через запятую]
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); import shot; from playwright.sync_api import sync_playwright
JS = """([i,over])=>{const G=__g,V=G.view,g=G.game,c=V.r.domElement,w=c.width,h=c.height;const x=(window.__x||=Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d',{willReadFrequently:true}));V.r.shadowMap.autoUpdate=false;let prev=null,bad=0,at={},N0=V.cam.near;
for(let k=0;k<5;k++){V.cam.near=[N0,N0*.93,N0*1.07,N0*1.19,N0*.81][k];V.cam.updateProjectionMatrix();V.r.render(V.scene,V.cam);x.drawImage(c,0,0);const d=x.getImageData(0,0,w,h).data;if(prev)for(let q=0;q<d.length;q+=4){const e=Math.abs(d[q]-prev[q])+Math.abs(d[q+1]-prev[q+1])+Math.abs(d[q+2]-prev[q+2]);if(e>24){bad++;const n=q/4,key=(n%w/40|0)*40+','+((n/w|0)/40|0)*40;at[key]=(at[key]||0)+1}}prev=d}V.cam.near=N0;V.cam.updateProjectionMatrix();
return [g.map.n,bad,Object.entries(at).sort((a,b)=>b[1]-a[1]).slice(0,2)]}"""
with sync_playwright() as p:
    b = shot.browser(p); g = shot.page(b, 390, 663, 1, 0, store={'name': 'А', 'tut': 9}); L = [int(x) for x in sys.argv[1].split(',')] if len(sys.argv) > 1 else range(g.evaluate("__g.game && 72")); bad = 0; mx = 0
    for i in L:
        r = []
        for over in (True, False):
            if over: shot.hole(g, i, True, 4300)
            else: g.evaluate("__g.game.over=false;clk(1500)")
            r.append(g.evaluate(JS, [i, over])); mx = max(mx, r[-1][1])
        if max(x[1] for x in r) > 300: bad += 1; print('НЕТ', i, r[0][0], 'обзор', r[0][1:], 'вблизи', r[1][1:], flush=True)
    b.close()
print(f'карт {len(L)}, мерцают {bad} (больше 300 точек), худшая {mx} точек из {390 * 663 * 4}'); sys.exit(bad > 0)
