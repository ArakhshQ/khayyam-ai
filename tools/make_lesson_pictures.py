"""Pictures of the ready lessons: covers (webp), share cards (jpg) and the app icons, drawn with the site's own art and fonts.

    python tools/make_lesson_pictures.py http://localhost:8765     (the site must be running; needs playwright and pillow)
"""
import io
import json
import os
import sys

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765'
IMG = os.path.join(ROOT, 'static', 'img')
OUT = os.path.join(IMG, 'lessons')
TINT = {'math': '#fff6da', 'physics': '#e6f1fb', 'chemistry': '#fdebe6', 'biology': '#e6f5ea', 'space': '#e9e8f8', 'english': '#fdf0dc'}
MARK = ('<svg viewBox="0 0 40 40" width="%d" height="%d"><g fill="none" stroke="%s" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
        '<path d="M8 34V19C8 10.500 13 6 20 6s12 4.500 12 13v15"/><path d="M14 34V21c0-4 2.500-6.500 6-6.500s6 2.500 6 6.500v13"/><path d="M6 34h28"/></g></svg>')


def main():
    os.makedirs(OUT, exist_ok=True)
    index = json.load(open(os.path.join(ROOT, 'static', 'lessons', 'index.json'), encoding='utf-8'))
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        p = br.new_page(viewport={'width': 1200, 'height': 630})
        p.goto(BASE + '/lessons/' + index[0]['slug'])

        def shot(html, w, h):
            p.set_viewport_size({'width': w, 'height': h})
            p.evaluate("""h=>{document.body.style.cssText='margin:0;padding:0;min-height:0;background:none';document.body.innerHTML=h;
              document.querySelectorAll('[data-art]').forEach(e=>{const s=KB.artSprite(e.dataset.art,+e.dataset.px); e.appendChild(s.canvas); s.canvas.style.cssText='max-width:none;width:100%;height:auto;display:block'})}""", html)
            p.evaluate("document.fonts.ready")
            p.wait_for_timeout(350)
            return Image.open(io.BytesIO(p.screenshot())).convert('RGB')
        for m in index:
            dots = 'background:radial-gradient(circle at 1px 1px,rgba(31,42,55,.13) 1.3px,transparent 1.6px) 0 0/28px 28px,' + TINT[m['subject']]
            wide = p.evaluate("n=>{const a=KB.ART[KB.artName(n)],v=a.vb||[0,0,100,a.h||100];return v[3]/v[2]}", m['art'])
            size = min(330, int(330 / wide))
            im = shot('<div style="width:640px;height:400px;display:grid;place-items:center;%s"><div data-art="%s" data-px="%d" style="width:%dpx"></div></div>' % (dots, m['art'], size, size), 640, 400)
            im.save(os.path.join(OUT, m['slug'] + '.webp'), quality=82, method=6)
            big = min(400, int(400 / wide))
            im = shot('<div dir="rtl" style="width:1200px;height:630px;display:grid;grid-template-columns:1fr 480px;background:#0a2b23;color:#f5eedb;font-family:Vazirmatn">'
                      '<div style="padding:64px 72px 56px;display:flex;flex-direction:column"><div style="font-size:30px;color:#ecc977;font-weight:600">%s، درس رایگان</div>'
                      '<div style="font:700 78px/1.5 Amiri;margin:auto 0">%s</div><div style="display:flex;gap:16px;align-items:center;font:700 46px Amiri">%sخیام</div></div>'
                      '<div style="display:grid;place-items:center;%s"><div data-art="%s" data-px="%d" style="width:%dpx"></div></div></div>'
                      % (m['subject_fa'], m['title'], MARK % (56, 56, '#d8b25a'), dots, m['art'], big, big), 1200, 630)
            im.save(os.path.join(OUT, m['slug'] + '.jpg'), quality=80, optimize=True)
        p.set_viewport_size({'width': 1012, 'height': 652})
        p.evaluate("""async()=>{document.body.innerHTML='<div id=h style="position:fixed;inset:6px;display:grid;place-items:center"></div>';const l=await (await fetch('/static/lessons/home.json')).json();
          window.b=new KB.Board(document.getElementById('h'));b.holdAtEnd=true;await b.load(l);b.gotoScene(2,true);b.speed=4}""")
        p.wait_for_function('b.sceneEnded')
        p.evaluate('b.pause();b.ptr=null')
        p.wait_for_timeout(200)
        Image.open(io.BytesIO(p.locator('.kb-wrap').screenshot())).convert('RGB').save(os.path.join(IMG, 'home-board.webp'), quality=80, method=6)
        for name, size, mark in (('icon-180', 180, 124), ('icon-192', 192, 140), ('icon-512', 512, 370), ('icon-mask-512', 512, 280)):
            im = shot('<div style="width:%dpx;height:%dpx;display:grid;place-items:center;background:linear-gradient(160deg,#0f5c49,#0a2b23)">%s</div>' % (size, size, MARK % (mark, mark, '#ecc977')), size, size)
            im.save(os.path.join(IMG, name + '.png'))
        # a lighter hero for phones
        h = Image.open(os.path.join(IMG, 'hero-tall.webp')).convert('RGB')
        h.resize((720, round(h.height * 720 / h.width)), Image.LANCZOS).save(os.path.join(IMG, 'hero-phone.webp'), quality=74, method=6)
        br.close()
    print('done')


if __name__ == '__main__':
    main()
