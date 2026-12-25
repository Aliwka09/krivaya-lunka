# Круглость: лежащий мяч (без шапки и лица) в центре и у краёв экрана, ширина и высота силуэта по снимку. PORT=8841 python3 test/round.py
import sys, os, io, base64; sys.path.insert(0, os.path.dirname(__file__)); import shot, numpy as np; from playwright.sync_api import sync_playwright; from PIL import Image
bad = 0
with sync_playwright() as p:
    b = shot.browser(p)
    for w, h in [(390, 663), (390, 844), (800, 1280), (1280, 800)]:
        g = shot.page(b, w, h, 2 if w < 700 else 1, 0, store={'name': 'А', 'tut': 9}); shot.hole(g, 0, False, 5200)
        # сплошной цвет, остальное скрыто: силуэт виден точно
        g.evaluate("""()=>{const G=__g,g=G.game,V=G.view,b=g.balls.get(G.conn.me);window.__sq=b.m.sq;const m=b.m;m.sq=0;m.update(.001,0,0,0);m.face.visible=m.eyes.visible=m.hat.visible=b.rg.visible=false;for(const x of g.balls.values())if(x!==b)x.m.root.visible=false;g.hole.root.visible=false;g.fx.mesh.visible=false;V.sky.visible=false;const C=m.sph.material;C.map=null;C.emissive?.set('#fff');C.emissiveIntensity=9;C.needsUpdate=true;m.root.castShadow=false;
        window.__put=(u,v)=>{const q=V.ground(u*V.w,v*V.h,.5);m.root.position.set(q[0],.5,-q[1]);m.root.visible=true;V.scene.background=null;V.r.setClearColor('#000',1);V.r.render(V.scene,V.cam);return V.r.domElement.toDataURL()}}""")
        r = []
        for u, v in [(.5, .5), (.1, .5), (.9, .5), (.5, .12), (.5, .88), (.1, .12), (.9, .88)]:
            im = np.asarray(Image.open(io.BytesIO(base64.b64decode(g.evaluate(f'__put({u},{v})').split(',')[1]))).convert('L')) > 90; ys, xs = np.where(im); W = xs.max() - xs.min() + 1; H = ys.max() - ys.min() + 1; r.append((W / H - 1) * 100)
            if len(r) == 1: mid = (W, H)
        cv = g.evaluate("(()=>{const c=__g.view.r.domElement;return [c.width/c.clientWidth,c.height/c.clientHeight]})()"); ok = abs(r[0]) <= 3 and max(map(abs, r)) <= 5 and abs(cv[0] / cv[1] - 1) < .005; bad += not ok
        print('ок ' if ok else 'НЕТ', f'{w}x{h}: мяч {mid[0]}x{mid[1]} px, центр {r[0]:+.1f}%, края', ' '.join(f'{x:+.1f}%' for x in r[1:]), f'; холст {cv[0]:.3f}/{cv[1]:.3f}, сжатие лежащего мяча {g.evaluate("__sq"):.3f}'); g.context.close()
    b.close()
sys.exit(bad)
