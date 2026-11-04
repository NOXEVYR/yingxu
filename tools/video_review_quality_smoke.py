"""Real-browser review/export regression on synthetic media only.

HTTP response holds and one-shot 503s test recovery/state, never throughput.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from server import Application, Server
from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--media', type=Path, required=True, help='Synthetic CFR/VFR fixture directory')
    parser.add_argument('--evidence', type=Path, required=True)
    args = parser.parse_args()
    out = args.evidence.resolve(); out.mkdir(parents=True, exist_ok=True)
    checks = []

    def check(name, condition, detail=None):
        checks.append(dict(name=name, ok=bool(condition), detail=detail))
        print(name, bool(condition), detail, flush=True)
        if not condition:
            raise AssertionError(name)

    originals = {p: hashlib.sha256(p.read_bytes()).hexdigest() for p in args.media.glob('*') if p.is_file()}
    with tempfile.TemporaryDirectory(prefix='yingxu-review-quality-') as temporary:
        root = Path(temporary)
        with patch('yingxu.skills.Path.home', return_value=root/'home'):
            app = Application(root/'data', root/'projects')
        srv = Server(('127.0.0.1', 0), app)
        thread = threading.Thread(target=srv.serve_forever, daemon=True); thread.start()
        base = f'http://127.0.0.1:{srv.server_port}'
        iid = app.external.open({'paths': [str((args.media/'cfr.mp4').resolve())]})['entries'][0]['id']
        release = threading.Event()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
                page = browser.new_page(viewport={'width': 1440, 'height': 1100})
                errors = []; page.on('pageerror', lambda e: errors.append(str(e)))

                def open_review(entry=iid):
                    page.goto(base); page.wait_for_function('() => !!state.bootstrap')
                    page.evaluate('(id)=>openExternal(id,{workspace:true})', entry)
                    page.wait_for_function('() => workspaceVideo?.video.readyState>=2')
                    page.evaluate('workspaceVideo.pause()')
                    page.locator('.video-review summary').click()
                    page.wait_for_function('() => !document.querySelector("[data-review=in]").disabled')

                def point(name, seconds):
                    page.evaluate('(t)=>workspaceVideo.seek(t)', seconds)
                    page.wait_for_function('() => !workspaceVideo.video.seeking')
                    page.locator(f'[data-review={name}]').click()

                def save():
                    page.locator('[data-review=save]').click()
                    page.wait_for_function('() => document.querySelector(".review-status").textContent.startsWith("审片记录已保存")')

                def export_ready():
                    page.wait_for_function('() => !document.querySelector("[data-review=export]").disabled')

                open_review(); export_ready(); page.evaluate('window.qualityVideo=workspaceVideo.video')
                point('in', 3); point('out', 4); save()
                point('out', 1)
                check('reversed out point rejected immediately and original saved range retained',
                      '原范围已保留' in page.locator('.review-status').inner_text() and
                      app.video_review.get('external', iid)['review']['out'] == 4 and
                      '00:00:04.000' in page.locator('.review-range').inner_text())
                page.screenshot(path=str(out/'01-invalid-range-preserved.png'), full_page=True)
                point('a', 2); point('b', 3); point('b', 1)
                check('reversed AB endpoint is rejected without poisoning draft', 'B 点必须晚于 A 点' in page.locator('.review-status').inner_text())
                page.locator('.video-marker-note').fill('合成标记：边界错误之后仍可保存')
                page.locator('[data-review=mark]').click(); save()
                saved = app.video_review.get('external', iid)['review']
                check('range rejection does not block marker persistence', saved['a'] == 2 and saved['b'] == 3 and len(saved['markers']) == 1)
                check('review edits and save preserve the actual decoder node, position and pause', page.evaluate('qualityVideo===workspaceVideo.video&&qualityVideo.paused&&qualityVideo.currentTime===1'))
                point('in', 5)
                check('advancing start clears invalid old end with immediate explanation', '请重新设置终点' in page.locator('.review-status').inner_text())
                point('out', 6); save(); open_review(); export_ready()
                check('saved review survives actual page reopen', '00:00:05.000' in page.locator('.review-range').inner_text() and page.locator('.video-markers button').count() == 2)
                current = app.video_review.get('external', iid)
                remote = {**current['review'], 'markers': [{'time': .25, 'note': '另一个窗口保存的合成记录'}]}
                app.video_review.save('external', iid, {'revision': current['revision'], 'review': remote})
                page.locator('.video-marker-note').fill('当前未保存草稿')
                page.locator('[data-review=mark]').click(); page.locator('[data-review=save]').click()
                page.wait_for_function('() => document.querySelector(".review-status").textContent.includes("当前未保存内容仍保留")')
                check('revision conflict preserves local draft and exposes recovery', page.locator('.video-markers').inner_text().find('当前未保存草稿') >= 0 and page.locator('[data-review=reload]').is_visible())
                def dismiss(dialog): dialog.dismiss()
                page.once('dialog', dismiss); page.locator('[data-review=reload]').click()
                check('cancel reload retains unsaved draft', '当前未保存草稿' in page.locator('.video-markers').inner_text())
                def fail_reload(route):
                    route.fulfill(status=503, content_type='application/json', body='{"error":"合成重载失败"}')
                page.route('**/api/video/review/**', fail_reload, times=1)
                page.once('dialog', lambda dialog: dialog.accept()); page.locator('[data-review=reload]').click()
                page.wait_for_function('() => document.querySelector(".review-status").textContent.includes("合成重载失败")')
                check('failed confirmed reload still preserves draft and allows another explicit retry', '当前未保存草稿' in page.locator('.video-markers').inner_text() and page.locator('[data-review=reload]').is_enabled())
                page.once('dialog', lambda dialog: dialog.accept()); page.locator('[data-review=reload]').click()
                page.wait_for_function('() => document.querySelector(".video-markers").textContent.includes("另一个窗口")')
                check('confirmed reload reads current revision and allows next save', not page.locator('[data-review=reload]').is_visible())
                page.locator('.video-marker-note').fill('已核对后的新标记'); page.locator('[data-review=mark]').click(); save()
                hits = []
                def fail_history(route):
                    hits.append(route.request.url)
                    if len(hits) == 1:
                        route.fulfill(status=503, content_type='application/json', body='{"error":"合成网络失败"}')
                    else: route.continue_()
                page.route('**/api/video/exports?*', fail_history)
                open_review()
                page.wait_for_function('() => document.querySelector(".video-job").textContent.includes("合成网络失败")')
                check('failed history read keeps export blocked but playback and review usable', page.locator('[data-review=export]').is_disabled() and page.locator('[data-review=in]').is_enabled())
                page.locator('[data-review=retry-export]').scroll_into_view_if_needed()
                page.screenshot(path=str(out/'02-retry-visible.png'), full_page=True)
                page.locator('.video-review summary').click(); page.locator('.video-review summary').click(); export_ready()
                check('collapse reopen actually retries history request', len(hits) == 2 and not page.locator('[data-review=retry-export]').is_visible())
                page.unroute('**/api/video/exports?*', fail_history)
                point('in', .75); point('out', 2.25); save()
                held = []
                def hold_response(route):
                    if route.request.method == 'POST': held.append((route, route.fetch()))
                    else: route.continue_()
                original_run = app.video_review._run
                def queued(job, executable):
                    release.wait(30); original_run(job, executable)
                page.route('**/api/video/exports', hold_response)
                with patch.object(app.video_review, '_run', side_effect=queued):
                    page.locator('[data-review=export]').click(); page.wait_for_timeout(100)
                    check('export request actually accepted by backend before held response', len(held) == 1 and len(app.video_review.jobs) == 1)
                    page.locator('.video-marker-note').fill('导出期间新增标记'); page.locator('[data-review=mark]').click()
                    check('draft rerender cannot unlock export while POST response is pending', page.locator('[data-review=export]').is_disabled())
                    page.locator('[data-review=export]').evaluate('(n)=>n.click()'); page.wait_for_timeout(100)
                    check('second activation creates no duplicate backend job', len(app.video_review.jobs) == 1)
                    route, response = held.pop(); route.fulfill(response=response)
                    page.wait_for_function('() => document.querySelector(".video-job").textContent.includes("排队中")')
                    point('out', 2.5)
                    check('editing range also cannot unlock a queued export', page.locator('[data-review=export]').is_disabled())
                    page.locator('.video-job').scroll_into_view_if_needed()
                    page.screenshot(path=str(out/'03-export-busy-review-editable.png'), full_page=True)
                    release.set()
                page.unroute('**/api/video/exports', hold_response)
                page.wait_for_function('() => !!document.querySelector(".video-job a")'); export_ready()
                first = next(iter(app.video_review.jobs))
                info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(app.video_review.output(first))]))
                check('completed encode uses clicked range snapshot with video and audio', {s['codec_type'] for s in info['streams']} == {'video','audio'} and abs(float(info['format']['duration'])-1.5) < .1)
                check('completed job displays its submitted range separately from edited draft', '00:00:02.250' in page.locator('.video-job').inner_text() and '00:00:02.500' in page.locator('.review-range').inner_text())
                page.locator('.video-job').scroll_into_view_if_needed()
                page.screenshot(path=str(out/'04-export-complete.png'), full_page=True)
                save(); open_review(); export_ready()
                check('completed export is rediscovered after reopening', page.locator('.video-job a').count() == 1)
                # Accepted request with lost response must reconcile by reading, never resubmit automatically.
                def lose_response(route):
                    if route.request.method == 'POST': route.fetch(); route.abort('failed')
                    else: route.continue_()
                page.route('**/api/video/exports', lose_response)
                page.locator('[data-review=export]').click()
                page.wait_for_function('() => !document.querySelector("[data-review=retry-export]").hidden')
                check('lost submit response blocks blind duplicate and exposes status read', len(app.video_review.jobs) == 2 and page.locator('[data-review=export]').is_disabled())
                page.unroute('**/api/video/exports', lose_response)
                page.locator('[data-review=retry-export]').click()
                page.wait_for_function('() => !!document.querySelector(".video-job a") && !document.querySelector("[data-review=retry-export]").disabled')
                check('unknown request permits history inspection without assuming confirmation or another POST', len(app.video_review.jobs) == 2 and page.locator('.video-job a').count() == 1 and page.locator('[data-review=export]').is_disabled())
                # VFR uses actual media time and ordinary time trim, not claimed frame stepping.
                vid = app.external.open({'paths': [str((args.media/'vfr.mp4').resolve())]})['entries'][0]['id']
                open_review(vid); export_ready(); point('in', .25); point('out', 1.25)
                page.locator('[data-review=export]').click()
                page.wait_for_function('() => !!document.querySelector(".video-job a")'); export_ready()
                job = app.video_review.recent('external', vid)['jobs'][0]
                info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(app.video_review.output(job['id']))]))
                check('real VFR time trim finishes with picture and audio', {s['codec_type'] for s in info['streams']} == {'video','audio'} and abs(float(info['format']['duration'])-1) < .15)
                check('near time seek and strict video-only export limits remain explicit', '不是逐帧' in page.locator('.video-review').inner_text() and '不含音频' in page.locator('.video-review').inner_text())
                check('no uncaught browser errors', not errors, errors)
                browser.close()
        finally:
            release.set(); srv.shutdown(); srv.server_close(); thread.join(); app.close()
            check('all supplied synthetic source files remain byte-identical', all(hashlib.sha256(p.read_bytes()).hexdigest()==sha for p,sha in originals.items()))
            (out/'review-quality-checks.json').write_text(json.dumps(checks, ensure_ascii=False, indent=2), encoding='utf-8')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
