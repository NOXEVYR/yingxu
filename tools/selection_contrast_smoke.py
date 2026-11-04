"""Actual browser selection checks on synthetic backgrounds; no screen capture.

Browser screenshots omit OS cursors. A labelled same-asset overlay shows the
CSS cursor artwork at its configured hotspot, not an observed OS cursor.
"""
import argparse
import json
import io
import math
from PIL import Image
from pathlib import Path
import sys
import tempfile
import threading
from unittest.mock import patch
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import Application, Server, Handler

HTML = '''<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/marquee.css"><link rel="stylesheet" href="/xmind-editor.css"><link rel="stylesheet" href="/selection-contrast.css">
<style>body{display:block;margin:0;padding:24px;background:#eef0f2;font:14px sans-serif}h1{font-size:22px;margin:0 0 10px}p{margin:8px 0 20px}#viewport{position:relative;width:900px;height:520px;overflow:auto;border:1px solid #777;background:#fff}#viewport [data-item]{position:absolute;width:150px;height:76px;padding:20px;background:#f4f4f4;color:#111;border:1px solid #777;border-radius:6px}#viewport .selected{outline:2px solid #416d9c}#mount{height:600px;width:1100px}.cursor-evidence{position:fixed;width:31px;height:31px;pointer-events:none;z-index:9999}iframe{width:1100px;height:650px;border:0}.sample{width:220px;height:170px;position:relative;display:inline-block;margin:5px}.sample img{position:absolute;left:90px;top:75px;width:31px;height:31px}.sample span{background:#eee;color:#111;padding:4px;position:absolute;bottom:8px;left:8px}</style>
<h1>映序 0.4.40 · 选取对比检查</h1><p id="note">合成背景。十字为同源 SVG 光标视觉示意叠层，不是系统真实指针截图。Windows 原生尚未实机验证。</p><div id="viewport" class="resource-viewport"><div data-item="one" style="left:150px;top:140px">合成素材 A</div><div data-item="two" style="left:340px;top:250px">合成素材 B</div></div><div id="mount" hidden></div><div id="canvasHost" hidden></div><img id="cursorEvidence" class="cursor-evidence" src="/selection-crosshair.svg" hidden>
<script src="/marquee.js"></script><script src="/xmind-editor.js"></script><script>
window.picked=new Set();window.points=[];document.addEventListener('pointerdown',e=>points.push([e.clientX,e.clientY]));
window.marquee=YingXuMarquee.install({viewport:document.querySelector('#viewport'),getItems:()=>[...document.querySelectorAll('[data-item]')],getSelection:()=>picked,onChange:s=>{picked=s;for(const n of document.querySelectorAll('[data-item]'))n.classList.toggle('selected',s.has(n.dataset.item));}});
window.cursorAt=(x,y)=>{const n=document.querySelector('#cursorEvidence');n.hidden=false;n.style.left=(x-15)+'px';n.style.top=(y-15)+'px';};
window.startMind=()=>{document.querySelector('#viewport').hidden=true;document.querySelector('#mount').hidden=false;window.mindSource=JSON.stringify([{id:'s',title:'合成导图',rootTopic:{id:'root',title:'中心',children:{attached:[{id:'a',title:'分支 A'},{id:'b',title:'分支 B'}]}}}]);window.mindDraft=mindSource;window.mind=YingXuXmind.mount({parent:document.querySelector('#mount'),value:mindSource,editable:true,selectedId:'root',onChange:v=>mindDraft=v,onSelection:()=>{},onViewChange:()=>{},onComposition:()=>{},onBlocked:()=>{},onCopy:()=>{}});};
window.startCanvas=bg=>{let elements=[],files={};if(bg==='texture'){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,128,128);g.fillStyle='#111';for(let y=0;y<16;y++)for(let x=0;x<16;x++)if((x+y)%2)g.fillRect(x*8,y*8,8,8);files={texture:{id:'texture',mimeType:'image/png',dataURL:c.toDataURL(),created:1}};elements=[{type:'image',id:'backdrop',x:0,y:0,width:1100,height:650,angle:0,fileId:'texture',scale:[1,1],status:'saved',version:1,versionNonce:1,seed:1,isDeleted:false,opacity:100,locked:true,roundness:null}];bg='#fff';}document.querySelector('#viewport').hidden=true;document.querySelector('#canvasHost').hidden=false;const f=document.createElement('iframe');document.querySelector('#canvasHost').append(f);window.addEventListener('message',e=>{if(e.source===f.contentWindow&&e.data.type==='yingxu-canvas-ready')f.contentWindow.postMessage({type:'yingxu-canvas-load',value:JSON.stringify({type:'excalidraw',version:2,source:'synthetic-test',elements,appState:{viewBackgroundColor:bg,scrollX:0,scrollY:0,zoom:{value:1}},files})},location.origin);});f.src='/canvas/index.html';};
</script>'''
BACKGROUNDS = {'white':'#fff','black':'#000','gray':'#808080','texture':'repeating-conic-gradient(#fff 0% 25%,#111 0% 50%) 0 0 / 18px 18px'}

class FixtureHandler(Handler):
    def do_GET(self):
        if self.path == '/contrast-fixture':
            raw=HTML.encode();self.send_response(200);self.headers_common('text/html; charset=utf-8',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'self'; connect-src 'self'");self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
        else: super().do_GET()

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--evidence',type=Path,required=True);args=parser.parse_args();out=args.evidence.resolve();out.mkdir(parents=True,exist_ok=True);checks=[]
    def check(name,ok):
        checks.append({'name':name,'ok':bool(ok)});print(name,bool(ok),flush=True)
        if not ok:raise AssertionError(name)
    with tempfile.TemporaryDirectory(prefix='yingxu-contrast-') as temporary:
        root=Path(temporary).resolve()
        with patch('yingxu.skills.Path.home',return_value=root/'home'):app=Application(root/'data',root/'projects')
        server=Server(('127.0.0.1',0),app);server.RequestHandlerClass=FixtureHandler
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start();url=f'http://127.0.0.1:{server.server_port}/contrast-fixture'
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
                for dpr in (1,1.25,1.5,2,2.5):
                    context=browser.new_context(viewport={'width':1180,'height':860},device_scale_factor=dpr);page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.goto(url)
                    for name,background in BACKGROUNDS.items():
                        page.locator('#viewport').evaluate('(n,bg)=>n.style.background=bg',background)
                        box=page.locator('#viewport').bounding_box();x,y=box['x']+60,box['y']+70;endx,endy=box['x']+540,box['y']+390
                        page.mouse.move(x,y);page.mouse.down();page.mouse.move(endx,endy,steps=3);page.wait_for_selector('.yx-marquee-box');page.evaluate('([x,y])=>cursorAt(x,y)',[endx,endy])
                        cursor=page.locator('#viewport').evaluate('(n)=>getComputedStyle(n).cursor');rect=page.locator('.yx-marquee-box').bounding_box()
                        check(f'{dpr}x {name}: shared cursor with center hotspot; drag geometry unchanged', 'selection-crosshair.svg' in cursor and '15 15' in cursor and abs(rect['x']-x)<1 and abs(rect['y']-y)<1 and abs(rect['width']-480)<1 and abs(rect['height']-320)<1)
                        check(f'{dpr}x {name}: actual selection contains both cards',page.evaluate('[...picked].sort().join(",")==="one,two"'))
                        painted=Image.open(io.BytesIO(page.screenshot())).convert('RGB');px=round((rect['x']+30)*dpr);py=round(rect['y']*dpr);edge=[painted.getpixel((px,py+offset))[0] for offset in range(-1,math.ceil(3*dpr)+1)]
                        linear=lambda v:(v/255)/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4
                        contrast=(linear(max(edge))+.05)/(linear(min(edge))+.05)
                        check(f'{dpr}x {name}: actual rendered edge layers retain at least 3:1 contrast',contrast>=3)
                        checks[-1].update(gray_samples=edge,contrast=contrast)
                        if dpr==2 and name=='gray':page.screenshot(path=str(out/'YingXu-0.4.40-selection-gray-DPR200.png'))
                        if dpr==1:
                            page.locator('h1').evaluate('(n,name)=>n.textContent="映序 0.4.40 · 资源框选 / "+name',name)
                            page.screenshot(path=str(out/f'YingXu-0.4.40-selection-{name}.png'))
                        page.keyboard.press('Escape');page.mouse.up();check(f'{dpr}x {name}: Escape restores selection and removes cursor mode',page.locator('.yx-marquee-box').count()==0 and page.evaluate('picked.size===0') and 'selection-crosshair.svg' not in page.locator('#viewport').evaluate('(n)=>getComputedStyle(n).cursor'))
                    # Raster actual SVG in Chromium: transparent corner and precise white center.
                    pixels=page.evaluate('''async()=>{const i=new Image();i.src='/selection-crosshair.svg';await i.decode();const c=document.createElement('canvas');c.width=c.height=31;const g=c.getContext('2d');g.drawImage(i,0,0);const at=(x,y)=>[...g.getImageData(x,y,1,1).data];return {center:at(15,15),edge:at(14,14),corner:at(0,0)}}''')
                    check(f'{dpr}x: rendered cursor has white hotspot, black outline and transparent corner',pixels=={'center':[255,255,255,255],'edge':[0,0,0,255],'corner':[0,0,0,0]})
                    page.locator('h1').evaluate('(n)=>n.textContent="映序 0.4.40 · 思维导图框选"');page.evaluate('startMind()');stage=page.locator('.xmind-stage');stage.wait_for();page.locator('#cursorEvidence').evaluate('(n)=>n.hidden=true')
                    for name,background in BACKGROUNDS.items():
                        stage.evaluate('(n,bg)=>n.style.background=bg',background);b=stage.bounding_box();x,y=b['x']+30,b['y']+30;ex,ey=b['x']+b['width']-30,b['y']+b['height']-30
                        page.mouse.move(x,y);page.mouse.down();page.mouse.move(ex,ey,steps=3);page.wait_for_selector('.xmind-stage.selecting');page.evaluate('([x,y])=>cursorAt(x,y)',[ex,ey])
                        check(f'{dpr}x {name}: mind map uses shared crosshair and dual border without changing document', 'selection-crosshair.svg' in stage.evaluate('(n)=>getComputedStyle(n).cursor') and page.locator('.xmind-marquee').evaluate('(n)=>getComputedStyle(n).boxShadow.includes("255, 255, 255")') and page.evaluate('mindDraft===mindSource'))
                        if dpr==1 and name=='texture':page.screenshot(path=str(out/'YingXu-0.4.40-xmind-texture.png'))
                        page.keyboard.press('Escape');page.mouse.up()
                    check(f'{dpr}x: no uncaught browser errors',not errors);context.close()
                # Use actual Excalidraw iframe. Only its crosshair state is replaced.
                page=browser.new_page(viewport={'width':1180,'height':900})
                for name,bg in [('white','#fff'),('black','#000'),('gray','#808080'),('texture','texture')]:
                    page.goto(url);page.locator('h1').evaluate('(n,name)=>n.textContent="映序 0.4.40 · 画板选框 / "+name',name);page.evaluate('(bg)=>startCanvas(bg)',bg);frame=page.frame_locator('iframe');canvas=frame.locator('.excalidraw__canvas.interactive');canvas.wait_for()
                    canvas.click(position={'x':500,'y':350});page.keyboard.press('r');page.mouse.move(500,400);page.wait_for_timeout(100)
                    check(f'canvas {name}: actual rectangle tool uses shared cursor', 'selection-crosshair.svg' in canvas.evaluate('(n)=>getComputedStyle(n).cursor'))
                    page.mouse.move(400,360);page.mouse.down();page.mouse.move(700,580,steps=3);page.mouse.up();page.keyboard.press('v')
                    # Selecting the newly drawn shape shows the existing Excalidraw boundary.
                    page.wait_for_timeout(120);page.screenshot(path=str(out/f'YingXu-0.4.40-canvas-{name}.png'))
                    check(f'canvas {name}: selection/pan tool cursors are not forced to crosshair','selection-crosshair.svg' not in canvas.evaluate('(n)=>getComputedStyle(n).cursor'))
                    page.keyboard.down('Space');page.mouse.move(650,450);check(f'canvas {name}: space pan retains grab cursor', 'grab' in canvas.evaluate('(n)=>getComputedStyle(n).cursor'));page.keyboard.up('Space')
                browser.close()
        finally:
            server.shutdown();server.server_close();thread.join();app.close();(out/'contrast-checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n')
    return 0
if __name__=='__main__':raise SystemExit(main())
