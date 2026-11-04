"""Exercise real browser playback controls and single quick-window handoff on synthetic video."""
import argparse
import json
from pathlib import Path
import sys
import tempfile
import threading
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import Application, Server
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--media', type=Path, required=True)
parser.add_argument('--evidence', type=Path, required=True)
parser.add_argument('--browser', default='/usr/bin/chromium')
args = parser.parse_args()
out = args.evidence.resolve(); out.mkdir(parents=True, exist_ok=True)
rows = []


def check(name, ok, detail=None):
    rows.append(dict(name=name, ok=bool(ok), detail=detail))
    print(name, bool(ok), detail, flush=True)
    if not ok:
        raise AssertionError(name)


with tempfile.TemporaryDirectory(prefix='yingxu-controls-') as temporary:
    temp = Path(temporary).resolve()
    with patch('yingxu.skills.Path.home', return_value=temp/'home'):
        app = Application(temp/'data', temp/'projects')
    server = Server(('127.0.0.1', 0), app)
    thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
    base = f'http://127.0.0.1:{server.server_port}'
    entry = app.external.open({'paths': [str(args.media.resolve()/'cfr.mp4')]})['entries'][0]
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=args.browser, headless=True,
                args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
            context = browser.new_context(viewport={'width': 1440, 'height': 900})
            errors = []
            context.on('page', lambda page: page.on('pageerror', lambda error: errors.append(str(error))))
            page = context.new_page(); page.goto(base)
            page.wait_for_function('() => !!window.YingXuVideo && !!state.bootstrap')
            page.evaluate('(id)=>openExternal(id,{workspace:true})', entry['id'])
            page.wait_for_function('() => workspaceVideo?.video.readyState>=2')
            page.evaluate('workspaceVideo.pause();workspaceVideo.seek(1.25)')
            page.wait_for_function('() => !workspaceVideo.video.seeking')
            check('first real paused frame and icon names', page.evaluate('()=>{const p=workspaceVideo;return p.video.videoWidth===640&&p.video.paused&&[...p.screen.querySelectorAll(".video-icon-button")].every(b=>!!b.querySelector("svg")&&!!b.getAttribute("aria-label")&&!!b.title)}'))
            page.screenshot(path=str(out/'player-icons-workbench.png'))
            for width in (360, 520):
                check(f'all basic controls fit {width}px', page.evaluate('(width)=>{const s=workspaceVideo.screen,old=s.style.width;s.style.width=width+"px";const box=s.getBoundingClientRect();const ok=[...s.querySelectorAll(".video-buttons button,.video-buttons select,.video-buttons input")].every(n=>{const r=n.getBoundingClientRect();return r.width>0&&r.right<=box.right+1&&r.left>=box.left-1});s.style.width=old;return ok}', width))
            screen = page.locator('.video-screen'); screen.focus(); screen.press('g')
            page.locator('.video-goto').fill('00:00:02.500'); page.locator('.video-goto').press('Enter')
            page.wait_for_function('() => !workspaceVideo.video.seeking')
            check('time entry seeks and retains pause', page.evaluate('workspaceVideo.video.currentTime===2.5&&workspaceVideo.video.paused'))
            screen.press('g'); page.locator('.video-goto').fill('999'); page.locator('.video-goto').press('Enter')
            check('out of range time reports inline without seeking', page.locator('.video-goto-error').is_visible() and page.evaluate('workspaceVideo.video.currentTime===2.5'))
            page.locator('.video-goto').press('Space'); page.locator('.video-goto').press('ArrowRight')
            check('time input hotkeys do not play or seek', page.evaluate('workspaceVideo.video.currentTime===2.5&&workspaceVideo.video.paused'))
            page.keyboard.press('Escape'); screen.focus(); screen.press('5')
            page.wait_for_function('() => !workspaceVideo.video.seeking')
            check('percentage position and speed shortcuts', page.evaluate('workspaceVideo.video.currentTime===4'))
            screen.press(']'); screen.press('m'); screen.press('ArrowUp')
            check('speed and unmuting volume adjustment', page.evaluate('workspaceVideo.video.playbackRate===1.25&&!workspaceVideo.video.muted'))
            screen.press('v'); check('fit toggle announces cropping', page.locator('.video-screen').evaluate('(n)=>n.classList.contains("video-fill")'))
            screen.press('v')
            page.locator('[data-command=more]').click()
            page.locator('.video-subtitle-file').set_input_files({'name':'synthetic.srt','mimeType':'text/plain','buffer':b'1\n00:00:01,000 --> 00:00:06,000\n<b>LOCAL CAPTION</b> <img src=x onerror=alert(1)>\n'})
            page.wait_for_function('() => document.querySelector(".video-subtitles").textContent.includes("LOCAL CAPTION")')
            check('local captions render plain text without DOM injection', page.locator('.video-subtitles img').count()==0 and page.locator('.video-subtitles b').count()==0)
            page.locator('[data-command=help]').click(); page.screenshot(path=str(out/'player-options-captions.png'))
            pip=page.locator('[data-command=pip]')
            if pip.is_disabled():
                check('unavailable picture-in-picture is explicitly disabled', '不支持' in pip.get_attribute('title'))
            else:
                pip.click()
                page.wait_for_function('() => !!document.pictureInPictureElement || document.querySelector(".video-notice").textContent.includes("未能打开画中画")')
                check('picture-in-picture uses the real API or shows its failure',True)
                if page.evaluate('!!document.pictureInPictureElement'):pip.click()
            page.keyboard.press('Escape'); screen.focus(); screen.press('c')
            check('caption shortcut toggles display', not page.locator('.video-subtitles').is_visible())
            page.evaluate('workspaceVideo.setAB(1,2)'); screen.press('l')
            check('single-video loop disables AB indicator', page.locator('[data-review=ab]').get_attribute('aria-pressed')=='false' and page.evaluate('workspaceVideo.video.loop'))
            page.evaluate('workspaceVideo.pause();workspaceVideo.seek(2)')
            page.wait_for_function('() => !workspaceVideo.video.seeking')
            page.locator('.video-seek').dispatch_event('pointerdown')
            page.locator('.video-seek').evaluate('(n)=>{n.value="5";n.dispatchEvent(new Event("input",{bubbles:true}));}')
            page.locator('.video-seek').dispatch_event('pointercancel')
            check('cancelled scrub restores prior position and pause', page.evaluate('workspaceVideo.video.currentTime===2&&workspaceVideo.video.paused'))
            page.evaluate('workspaceVideo.seek(0);workspaceVideo.play()'); screen.focus(); screen.press('f')
            page.wait_for_function('() => document.fullscreenElement===workspaceVideo.screen')
            page.mouse.move(5, 5); page.wait_for_timeout(2500)
            check('fullscreen playback hides controls and workbench chrome', page.evaluate('document.fullscreenElement===workspaceVideo.screen&&workspaceVideo.screen.classList.contains("controls-hidden")'))
            page.screenshot(path=str(out/'player-fullscreen-playing.png'))
            page.keyboard.press('Escape'); page.wait_for_function('() => !document.fullscreenElement')
            check('browser fullscreen restores viewport', page.viewport_size=={'width':1440,'height':900})
            page.evaluate('workspaceVideo.restore({time:7.9,playing:true,volume:.35,muted:true,rate:3,loop:false})')
            page.wait_for_function('() => workspaceVideo.video.ended')
            check('end of real media presents replay',page.locator('[data-command=play]').get_attribute('aria-label')=='重新播放')
            page.locator('[data-command=play]').click()
            page.wait_for_function('() => !workspaceVideo.video.paused&&workspaceVideo.video.currentTime<2')
            check('replay returns to the beginning and plays',True)
            page.evaluate('workspaceVideo.restore({time:2,playing:true,volume:.35,muted:true,rate:.75,loop:true})')
            with context.expect_page() as popup:
                page.evaluate('openQuickVideo();openQuickVideo()')
            quick = popup.value; quick.wait_for_function('() => document.querySelector("video")?.readyState>=2')
            quick.wait_for_function('() => !document.querySelector("video").paused')
            page.wait_for_function('() => workspaceVideo.video.paused')
            check('rapid quick entry uses one window and six-state handoff', len(context.pages)==2 and quick.evaluate('()=>{const v=document.querySelector("video");return v.currentTime>=2&&v.currentTime<4&&v.volume===.35&&v.muted&&v.playbackRate===.75&&v.loop}'))
            check('quick window contains no review workspace', quick.locator('.video-review,.production-workflow').count()==0)
            quick.evaluate('document.querySelector("video").pause();document.querySelector("video").currentTime=4.25')
            quick.wait_for_function('() => !document.querySelector("video").seeking')
            quick.screenshot(path=str(out/'player-quick-window.png'))
            quick.locator('#quickStudio').click()
            page.wait_for_function('() => workspaceVideo.video.currentTime===4.25')
            check('quick return preserves original node and paused position', page.evaluate('workspaceVideo.video.paused'))
            page.evaluate('workspaceVideo.seek(1.5);workspaceVideo.play();openQuickVideo()')
            quick.wait_for_function('() => document.querySelector("video")?.readyState>=2&&!document.querySelector("video").paused&&document.querySelector("video").currentTime<3')
            page.wait_for_function('() => workspaceVideo.video.paused')
            check('second roundtrip transfers current state into same window', len(context.pages)==2)
            quick.close(); page.evaluate('workspaceVideo.pause()')
            # Select a local File while the registered-reference request is deliberately held.
            held=[]
            context.route(base+'/api/external/'+entry['id'], lambda route: held.append(route))
            page.evaluate('workspaceVideo.play()')
            with context.expect_page() as popup:
                page.evaluate('openQuickVideo()')
            quick=popup.value; quick.wait_for_selector('#quickOpen svg')
            quick.locator('#quickFile').set_input_files(str(args.media.resolve()/'cfr.mp4'))
            page.wait_for_function('() => workspaceVideo.video.paused')
            quick.wait_for_function('() => document.querySelector("video")?.videoWidth===640')
            check('local selection cancels pending registered handoff and pauses source', quick.evaluate('document.querySelector("video").currentSrc.startsWith("blob:")'))
            for route in held: route.abort()
            context.unroute(base+'/api/external/'+entry['id']); quick.close()
            # Pending playback state must honor pause before loadedmetadata.
            held=[]; context.route(base+'/delayed.mp4', lambda route: held.append(route))
            page.evaluate('()=>{window.testHost=document.createElement("div");document.body.append(testHost);window.testPlayer=YingXuVideo.mount(testHost,{src:"/delayed.mp4",playback:{time:3,playing:true,volume:.2,muted:true,rate:1.5,loop:true}});testPlayer.pause();}')
            page.wait_for_timeout(100)
            check('pending snapshot retains all fields with explicit pause', page.evaluate('()=>{const s=testPlayer.snapshot();return s.time===3&&!s.playing&&s.volume===.2&&s.rate===1.5&&s.loop&&s.muted}'))
            fixture=args.media.resolve()/'cfr.mp4';size=fixture.stat().st_size
            for route in held: route.fulfill(status=206,path=str(fixture),content_type='video/mp4',headers={'Accept-Ranges':'bytes','Content-Range':f'bytes 0-{size-1}/{size}'})
            page.wait_for_function('() => testPlayer.video.readyState>=2&&!testPlayer.video.seeking')
            delayed=page.evaluate('testPlayer.snapshot()')
            check('late metadata cannot restart explicitly paused playback', not delayed['playing'] and delayed['time']==3,delayed)
            page.evaluate('testPlayer.destroy();testHost.remove()')
            broken=[True]
            def retry_route(route):
                if broken[0]: route.fulfill(status=200, body=b'invalid video', content_type='video/mp4')
                else: route.fulfill(path=str(args.media.resolve()/'cfr.mp4'), content_type='video/mp4')
            context.route(base+'/retry.mp4',retry_route)
            page.evaluate('()=>{window.testHost=document.createElement("div");testHost.style="position:fixed;inset:0;z-index:9999";document.body.append(testHost);window.testPlayer=YingXuVideo.mount(testHost,{src:"/retry.mp4"});}')
            page.wait_for_function('() => !!testPlayer.video.error')
            check('unsupported or damaged video has actionable retry', page.locator('[data-command=retry]:visible').count()==1)
            page.screenshot(path=str(out/'player-media-error.png'))
            broken[0]=False;page.locator('[data-command=retry]:visible').click()
            page.wait_for_function('() => testPlayer.video.readyState>=2')
            check('retry obtains a real decoded frame', page.evaluate('testPlayer.video.videoWidth===640&&!testPlayer.video.error'))
            page.evaluate('testPlayer.destroy();testHost.remove()')
            check('no uncaught browser errors',not errors,errors)
            browser.close()
    finally:
        server.shutdown();server.server_close();thread.join();app.close()
        (out/'video-controls-checks.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
