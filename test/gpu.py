# Что видеокарта и память получают в каждом кадре. Видеокарты тут нет, поэтому считаем не миллисекунды, а работу: вызовы, треугольники, точки теней,
# сборку шейдеров и загрузки посреди лунки, мусор и пересчёт страницы. Часы управляемые, поэтому до и после сравниваются одинаково.
#   PORT=8841 python3 test/gpu.py [карт 6] [секунд на карту 14] [уровень auto|0|1|2|3] [ширина 390] [высота 844] [dpr 3]
import sys, os, json; sys.path.insert(0, os.path.dirname(__file__)); import shot; from playwright.sync_api import sync_playwright
A = sys.argv[1:]; N = int(A[0]) if A else 6; SEC = int(A[1]) if len(A) > 1 else 14; Q = A[2] if len(A) > 2 else '3'; W = int(A[3]) if len(A) > 3 else 390; H = int(A[4]) if len(A) > 4 else 844; DPR = float(A[5]) if len(A) > 5 else 3
# рисуем в крошечный прямоугольник (viewport), но считаем так, будто он настоящий: иначе программный рендер идёт часами
HOOK = """(()=>{const S=window.__gl={ln:0,tex:0,tb:0,buf:0,bb:0,calls:0,tri:0,sc:0,st:0,rs:0,fb:null,where:[]};const P=WebGL2RenderingContext.prototype,w=(k,f)=>{const o=P[k];P[k]=function(...a){f.call(this,a);return o.apply(this,a)}};
w('linkProgram',()=>{S.ln++});w('texStorage2D',()=>{S.tex++});w('texImage2D',a=>{S.tex++});w('texSubImage2D',a=>{const im=a.at(-1);S.tb+=(im&&im.width||a[4]||0)*(im&&im.height||a[5]||0)*4});w('bufferData',a=>{S.buf++;S.bb+=a[1]?.byteLength||0});
w('bindFramebuffer',a=>{S.fb=a[1]});w('renderbufferStorage',()=>{S.rs++});w('renderbufferStorageMultisample',()=>{S.rs++});
for(const k of ['clear','clearBufferfv','clearBufferfi','blitFramebuffer','generateMipmap']){const o=P[k];P[k]=function(...a){if(window.__real)return o.apply(this,a)}}
const d=(k,ci,ii)=>{const o=P[k];P[k]=function(...a){const n=a[ci]/3*(ii?a[ii]:1);if(this.__sh){S.sc++;S.st+=n}else{S.calls++;S.tri+=n}if(window.__real)return o.apply(this,a)}};d('drawElements',1);d('drawArrays',2);d('drawElementsInstanced',1,4);d('drawArraysInstanced',2,3)})();"""
RUN = """async([mi,SEC])=>{const G=__g,S=__gl,V=G.view,r=V.r;let rnd=mi*7+3;Math.random=()=>(rnd=rnd*16807%2147483647)/2147483647;
if(!V.hk){V.hk=1;const o=r.shadowMap.render;r.shadowMap.render=function(...a){const g=r.getContext();g.__sh=1;try{return o.apply(this,a)}finally{g.__sh=0}}}
G.solo.n=3;G.solo.g='chaos';G.startSolo();const R=G.conn.room;R.list=[mi,mi,mi];R.i=0;R.match='t'+mi;R.hole();const F=[],EV=[];let q0={...S};const n=Math.round((SEC+4.5)*60);
for(let i=0;i<n;i++){window.__o+=1000/60;const g=G.game;const k=JSON.stringify;q0={...S};const t0=performance.now;G.step(1/60);const live=g.on&&g.T>0&&G.S.phase==='play';
if(live){F.push([S.calls-q0.calls,S.tri-q0.tri,S.sc-q0.sc,S.st-q0.st]);const e={ln:S.ln-q0.ln,tex:S.tex-q0.tex,kb:Math.round((S.tb-q0.tb)/1024),buf:S.buf-q0.buf,bkb:Math.round((S.bb-q0.bb)/1024),rs:S.rs-q0.rs};if(e.ln||e.tex||e.kb>40||e.buf||e.rs)EV.push([+g.T.toFixed(2),e])}
if(g.on&&g.canShoot()&&i%20===0){const h=g.map.h,b=g.b;g.shoot({ang:Math.atan2(h[1]-b.y,h[0]-b.x)+(Math.random()-.5)*1.2,pow:.3+Math.random()*.6})}
if(i%60===0)await new Promise(r=>setTimeout(r))}
const px=r.domElement.width*r.domElement.height;return {F,EV,px,sh:V.sun.shadow.mapSize.x,name:G.game.map?.n,geo:r.info.memory}}"""
MEM = """async SEC=>{const G=__g;for(let i=0;i<SEC*60;i++){window.__o+=1000/60;G.step(1/60)}}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc']); c = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DPR, has_touch=True)
    c.add_init_script(shot.CLOCK); c.add_init_script(HOOK); c.add_init_script("if(!localStorage.lunka1)localStorage.lunka1=" + json.dumps(json.dumps({'name': 'А', 'tut': 9, 'rules': 1, 'look': {'c': 'kitty', 'b': 'own', 'h': 'ushan', 't': 'none'}}))); g = c.new_page(); g.on('pageerror', lambda e: print('PAGEERROR', e.stack[:500]))
    g.goto(f"http://localhost:{os.environ.get('PORT', '8787')}/?manual&q={Q}"); g.wait_for_function('window.__ready'); cd = c.new_cdp_session(g); cd.send('Performance.enable'); mt = lambda: {m['name']: m['value'] for m in cd.send('Performance.getMetrics')['metrics']}
    tot = [0] * 4; fr = 0; evs = {}; hit = 0
    for i in range(N):
        mi = [94, 83, 90, 91, 100, 94, 75, 55, 13, 21, 34, 43, 62, 68][i % 14]; o = g.evaluate(RUN, [mi, SEC]); F = o['F']; m = [sum(x[k] for x in F) / max(1, len(F)) for k in range(4)]
        for k in range(4): tot[k] += m[k] / N
        print(f"  {o['name'] or '':20s} вызовов {m[0]:5.0f}  треуг. {m[1] / 1e3:6.0f}к | тени: вызовов {m[2]:4.0f} треуг. {m[3] / 1e3:6.0f}к карта {o['sh']} | холст {o['px'] / 1e6:.2f} Мпкс | рывки: " + ('; '.join(f"{t}с {({k: v for k, v in e.items() if v})}" for t, e in o['EV'][:9]) or 'нет') + (f" ... всего {len(o['EV'])}" if len(o['EV']) > 9 else ''))
        fr += len(F); hit += len(o['EV'])
    print(f'СРЕДНЕЕ за кадр: вызовов {tot[0] + tot[2]:.0f}, треугольников {(tot[1] + tot[3]) / 1e3:.0f} тыс. (из них тени {tot[3] / 1e3:.0f} тыс.); кадров с загрузкой или сборкой шейдеров посреди игры: {hit} из {fr}')
    # смена качества посреди лунки: сколько шейдеров собирается заново
    o = g.evaluate("([f,t])=>{const V=__g.view,S=__gl;G=__g;V.calm=true;const run=()=>{for(let i=0;i<4;i++){window.__o+=1000/60;V.auto=false;V.render(1/60);V.auto=true}};V.auto=true;V.stp=0;V.level=3;V.apply();V.resize();V.warm();run();const a=S.ln;const r=[];for(let s=1;s<5;s++){const b=S.ln;V.setStep(s);run();r.push(S.ln-b)}return r}", [0, 0]); print('Шейдеров собрано заново при шагах автокачества 1..5 посреди лунки:', o)
    # мусор и страница: 10 секунд игры без отрисовки
    g.evaluate("()=>{const G=__g;G.solo.g='classic';G.startSolo();for(let i=0;i<330;i++){window.__o+=1000/60;G.step(1/60)}__g.view.r.render=()=>{};if(__g.view.comp)__g.view.comp.render=()=>{};gc()}"); h = g.evaluate('performance.memory.usedJSHeapSize')
    cd.send('HeapProfiler.enable'); cd.send('HeapProfiler.startSampling', {'samplingInterval': 2048, 'includeObjectsCollectedByMajorGC': True, 'includeObjectsCollectedByMinorGC': True}); a = mt()
    g.evaluate("async()=>{for(let i=0;i<600;i++){window.__o+=1000/60;__g.step(1/60);await new Promise(r=>requestAnimationFrame(r))}}"); z = mt(); pr = cd.send('HeapProfiler.stopSampling')['profile']; by = {}
    def walk(n): s = sum(x for x in [n['selfSize']]); f = n['callFrame']; k = (f['functionName'] or '?') + ' ' + f['url'].split('/')[-1][:8] + ':' + str(f['lineNumber'] + 1); by[k] = by.get(k, 0) + s; [walk(c) for c in n['children']]
    walk(pr['head']); al = sum(by.values()); print(f"Мусор: {al / 600 / 1024:.1f} КБ за кадр; пересчётов вёрстки {z['LayoutCount'] - a['LayoutCount']:.0f}, стилей {z['RecalcStyleCount'] - a['RecalcStyleCount']:.0f} за 600 кадров"); print('  больше всех: ' + ', '.join(f"{k} {v / 600:.0f} Б" for k, v in sorted(by.items(), key=lambda q: -q[1])[:14])); b.close()
