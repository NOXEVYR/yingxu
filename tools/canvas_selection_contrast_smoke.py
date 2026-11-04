"""Real Excalidraw selection pixels and interactions on isolated synthetic scenes.

No OS pointer is captured or drawn in these evidence images. The older shared
cursor smoke explicitly labels its SVG illustration as a visual demonstration.
"""
import argparse
import io
import json
from pathlib import Path
import tempfile
import threading
from unittest.mock import patch

from PIL import Image
from playwright.sync_api import sync_playwright
from selection_contrast_smoke import Application, Server, FixtureHandler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--evidence', type=Path, required=True)
    out = parser.parse_args().evidence.resolve()
    out.mkdir(parents=True, exist_ok=True)
    checks = []

    def check(name, okay, **details):
        checks.append({'name': name, 'ok': bool(okay), **details})
        print(name, bool(okay), flush=True)
        if not okay:
            raise AssertionError(name)

    def scene(canvas):
        return canvas.evaluate('()=>JSON.parse(window.yingxuCanvas.getValue()).elements.filter(e=>!e.isDeleted&&e.type!=="image")')

    def geometry(canvas):
        return [{k: e[k] for k in ('id', 'x', 'y', 'width', 'height', 'angle', 'strokeColor', 'strokeWidth', 'fillStyle')} for e in scene(canvas)]

    def edge_pixels(page, x, y, dpr, label, antialiased_text=False):
        image = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
        # A cross-section across the actual rendered line, away from handles.
        offsets = range(-1, 8) if antialiased_text else range(-14, 15)
        samples = [image.getpixel((round(x*dpr), round((y+offset)*dpr))) for offset in offsets]
        luminance = lambda rgb: sum(weight * (v/255/12.92 if v/255 <= .04045 else ((v/255+.055)/1.055)**2.4) for v, weight in zip(rgb, (.2126,.7152,.0722)))
        values = [luminance(rgb) for rgb in samples]
        contrast = (max(values)+.05)/(min(values)+.05)
        black = any(max(rgb)<80 for rgb in samples)
        white = any(min(rgb)>205 for rgb in samples)
        purple = any(rgb[2]>rgb[0]+25 and rgb[2]>rgb[1]+25 for rgb in samples)
        # Text bounds may land on integer canvas coordinates: each 1px layer
        # straddles two device pixels. Require measured contrast, not a pure
        # white pixel that the engine's antialiasing cannot guarantee.
        layers = antialiased_text or (black and white)
        check(label, contrast>=3 and layers and purple, contrast=contrast, rgb=samples,
              pure_black_sample=black, pure_white_sample=white)

    with tempfile.TemporaryDirectory(prefix='yingxu-canvas-contrast-') as temporary:
        root = Path(temporary).resolve()
        with patch('yingxu.skills.Path.home', return_value=root/'home'):
            app = Application(root/'data', root/'projects')
        server = Server(('127.0.0.1', 0), app)
        server.RequestHandlerClass = FixtureHandler
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = f'http://127.0.0.1:{server.server_port}/contrast-fixture'
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
                cases = [('white','#fff',1,0), ('black','#000',1,0), ('gray','#808080',1,0), ('texture','texture',1,0), ('gray-DPR125','#808080',1.25,0), ('gray-DPR200','#808080',2,0), ('black-zoom-out','#000',1,-2), ('black-zoom-in','#000',1,2)]
                for name, background, dpr, zoom_steps in cases:
                    context = browser.new_context(viewport={'width':1180, 'height':900}, device_scale_factor=dpr)
                    page = context.new_page()
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.goto(url)
                    page.locator('h1').evaluate('(n,t)=>n.textContent=t', '映序 0.4.40 · 画板选框 / '+name)
                    page.locator('#note').evaluate('(n)=>n.textContent="合成背景与真实画板交互截图；不包含系统指针或 SVG 光标叠层。Windows 原生尚未验收。"')
                    page.evaluate('(bg)=>startCanvas(bg)', background)
                    frame = page.frame_locator('iframe')
                    canvas = frame.locator('.excalidraw__canvas.interactive')
                    canvas.wait_for()
                    canvas.click(position={'x':500,'y':350})
                    if zoom_steps:
                        for _ in range(abs(zoom_steps)):
                            frame.locator('.zoom-in-button' if zoom_steps>0 else '.zoom-out-button').click()
                        canvas.click(position={'x':500,'y':350})
                    box = canvas.bounding_box()
                    sx, sy = box['x']+350, box['y']+220
                    ex, ey = sx+300, sy+220
                    page.keyboard.press('r')
                    page.mouse.move(sx,sy); page.mouse.down(); page.mouse.move(ex,ey,steps=4); page.mouse.up()
                    page.keyboard.press('v'); page.wait_for_timeout(180)
                    original = geometry(canvas)
                    check(name+': draws one actual scene rectangle', len(original)==1 and original[0]['width']>0 and original[0]['height']>0)
                    edge_pixels(page, (sx+ex)/2, sy-8, dpr, name+': selected border preserves purple inside contrasting layers')
                    page.screenshot(path=str(out/f'YingXu-0.4.40-canvas-{name}.png'))
                    static = frame.locator('.excalidraw__canvas.static')
                    before_pixels = static.evaluate('(c)=>c.toDataURL()')
                    # Drag-select from empty space; no scene content may change.
                    page.mouse.click(ex+100,ey+50)
                    mx,my=sx-40,sy-40
                    page.mouse.move(mx,my); page.mouse.down(); page.mouse.move(ex+40,ey+40,steps=4)
                    page.wait_for_timeout(120)
                    edge_pixels(page, (sx+ex)/2, my, dpr, name+': drag marquee has contrasting layers and original purple')
                    if name in ('white','black','gray','texture'):
                        page.screenshot(path=str(out/f'YingXu-0.4.40-marquee-{name}.png'))
                    page.mouse.up(); page.wait_for_timeout(120)
                    check(name+': selection leaves scene geometry and styling unchanged', geometry(canvas)==original)
                    check(name+': selection leaves document painting unchanged', static.evaluate('(c)=>c.toDataURL()')==before_pixels)
                    # Actual selected-edge move, undo, corner resize and undo.
                    page.mouse.move((sx+ex)/2,sy); page.mouse.down(); page.mouse.move((sx+ex)/2+40,sy+30,steps=4); page.mouse.up()
                    page.wait_for_timeout(150)
                    moved=geometry(canvas)
                    check(name+': selected shape can still move', moved[0]['x']>original[0]['x'] and moved[0]['y']>original[0]['y'] and moved[0]['width']==original[0]['width'])
                    page.keyboard.press('Control+z'); page.wait_for_timeout(150)
                    check(name+': undo restores geometry after move', geometry(canvas)==original)
                    page.mouse.move(ex+4,ey+4); page.mouse.down(); page.mouse.move(ex+64,ey+44,steps=4); page.mouse.up(); page.wait_for_timeout(150)
                    resized=geometry(canvas)
                    check(name+': selection handle still resizes', resized[0]['width']>original[0]['width'] and resized[0]['height']>original[0]['height'])
                    page.keyboard.press('Control+z'); page.wait_for_timeout(150)
                    check(name+': undo restores geometry after resize', geometry(canvas)==original)
                    if dpr==1 and zoom_steps==0:
                        page.mouse.move((sx+ex)/2,sy-20);page.mouse.down();page.mouse.move(ex+70,(sy+ey)/2,steps=5);page.mouse.up();page.wait_for_timeout(150)
                        check(name+': original rotation handle still rotates the shape', abs(geometry(canvas)[0]['angle'])>.1)
                        page.keyboard.press('Control+z');page.wait_for_timeout(150)
                        check(name+': undo restores original angle and geometry', geometry(canvas)==original)
                        page.keyboard.press('r');page.mouse.move(ex+100,sy+20);page.mouse.down();page.mouse.move(ex+220,sy+120,steps=3);page.mouse.up();page.keyboard.press('v')
                        page.wait_for_timeout(150);two=geometry(canvas)
                        page.keyboard.press('Control+a');page.wait_for_timeout(150)
                        check(name+': multiple selection preserves both scene elements', len(two)==2 and geometry(canvas)==two)
                        page.screenshot(path=str(out/f'YingXu-0.4.40-multiselect-{name}.png'))
                        page.mouse.move((sx+ex)/2,sy);page.mouse.down();page.mouse.move((sx+ex)/2+20,sy+20,steps=3);page.mouse.up();page.wait_for_timeout(150)
                        moved_two=geometry(canvas)
                        check(name+': group drag still moves both selected elements', all(after['x']>before['x'] and after['y']>before['y'] for before,after in zip(two,moved_two)))
                        page.keyboard.press('Control+z');page.wait_for_timeout(150)
                        check(name+': undo restores both selected elements together', geometry(canvas)==two)
                        page.keyboard.press('Escape');page.keyboard.press('t')
                        # Drag a fixed-width text box. Click-only auto-size text has
                        # no edit boundary in the original engine either.
                        page.mouse.move(ex+100,ey+70);page.mouse.down();page.mouse.move(ex+260,ey+70,steps=4);page.mouse.up();page.keyboard.type('Contrast')
                        textbox=frame.locator('textarea.excalidraw-wysiwyg');textbox.wait_for();page.wait_for_timeout(200)
                        text_box=textbox.bounding_box()
                        edge_pixels(page,text_box['x']+text_box['width']/2,text_box['y']-8,dpr,name+': text-edit boundary retains contrast',antialiased_text=True)
                        page.screenshot(path=str(out/f'YingXu-0.4.40-text-edit-{name}.png'))
                        page.keyboard.press('Escape');page.wait_for_timeout(150)
                        check(name+': text editing still commits actual content', any(e['type']=='text' and e['text']=='Contrast' for e in scene(canvas)))
                    page.keyboard.down('Space');page.mouse.move(sx+100,sy+100)
                    check(name+': space pan cursor is preserved', 'grab' in canvas.evaluate('(c)=>getComputedStyle(c).cursor'))
                    page.keyboard.up('Space')
                    check(name+': no uncaught browser errors', not errors, errors=errors)
                    context.close()
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join();app.close()
            (out/'canvas-checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    main()
