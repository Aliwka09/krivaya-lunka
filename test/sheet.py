# python3 test/sheet.py out.jpg "<js, возвращающий [cells, cols, cw, zoom]>"
import sys, subprocess, io, os
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
subprocess.run([R + '/node_modules/.bin/esbuild', R + '/test/sheet.js', '--bundle', '--format=iife', '--outfile=/tmp/shop_sheet.js', '--log-level=error'], check=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']); g = b.new_page(viewport={'width': 1900, 'height': 1900}); g.on('pageerror', lambda e: print('ERR', e)); g.set_content('<body style="margin:0"></body>'); g.add_script_tag(path='/tmp/shop_sheet.js'); g.wait_for_function('window.READY')
    for out, js in zip(sys.argv[1::2], sys.argv[2::2]):
        info, names, cols, cw, url = g.evaluate("""js=>{const [c,cols,cw,z]=(0,eval)('(()=>{'+js+'})()');const i=sheet(c,cols,cw,z);return [i,c.map(x=>x.name||''),cols,cw,document.querySelector('canvas').toDataURL('image/jpeg',.92)]}""", js)
        import base64; im = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))); d = ImageDraw.Draw(im); f = ImageFont.load_default(max(11, cw // 16))
        for i, n in enumerate(names): d.text((i % cols * cw + 6, i // cols * cw + 4), n, fill='black', font=f)
        im.save(out, quality=90); print(out, im.size, ' '.join(f'{a}:{c}/{t}' for a, c, t in info if a))
    b.close()
