# Рисует public/icon-*.png из art/icon.svg: python3 art/icon.py
import os
from playwright.sync_api import sync_playwright
D = os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    b = p.chromium.launch()
    for n in (180, 192, 512):
        g = b.new_page(viewport={'width': n, 'height': n}); g.set_content(f'<body style="margin:0">{open(D + "/icon.svg").read().replace("<svg ", f"<svg width={n} height={n} style=display:block ", 1)}'); g.screenshot(path=f'{D}/../public/icon-{n}.png'); g.close()
    b.close()
