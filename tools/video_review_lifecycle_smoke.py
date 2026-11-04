"""Regress independently discovered review races with real isolated HTTP/media.

Derived from the independent reviewer's minimal reproductions. Delays below
control reply ordering only; they are not performance evidence.
"""
import argparse
import hashlib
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--media', type=Path, required=True)
    parser.add_argument('--evidence', type=Path, required=True)
    args = parser.parse_args(); out = args.evidence.resolve(); out.mkdir(parents=True, exist_ok=True)
    rows = []
    def check(name, ok):
        rows.append({'name': name, 'ok': bool(ok)}); print(name, bool(ok), flush=True)
        if not ok: raise AssertionError(name)
    paths = [(args.media/name).resolve() for name in ('cfr.mp4', 'vfr.mp4')]
    hashes = {p: hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
    with tempfile.TemporaryDirectory(prefix='yingxu-review-lifecycle-') as temporary:
        root = Path(temporary)
        with patch('yingxu.skills.Path.home', return_value=root/'home'):
            app = Application(root/'data', root/'projects')
        srv = Server(('127.0.0.1', 0), app); thread = threading.Thread(target=srv.serve_forever, daemon=True); thread.start()
        ids = [app.external.open({'paths': [str(p)]})['entries'][0]['id'] for p in paths]
        release = threading.Event()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
                page = browser.new_page(viewport={'width': 1440, 'height': 1100})
                errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(f'http://127.0.0.1:{srv.server_port}'); page.wait_for_function('() => !!state.bootstrap')
                def opened(iid, ready=True):
                    page.evaluate('(id)=>openExternal(id,{workspace:true})', iid)
                    page.wait_for_function('() => workspaceVideo?.video.readyState>=2'); page.evaluate('workspaceVideo.pause()')
                    if not page.locator('.video-review').evaluate('(n)=>n.open'): page.locator('.video-review summary').click()
                    if ready: page.wait_for_function('() => !document.querySelector("[data-review=in]").disabled')
                def mark(note):
                    page.locator('.video-marker-note').fill(note); page.locator('[data-review=mark]').click()
                def saved():
                    page.wait_for_function('() => !activeTab().videoReviewSaving && !activeTab().videoReviewDirty')
                def ready_export(): page.wait_for_function('() => !document.querySelector("[data-review=export]").disabled')
                opened(ids[0]); ready_export(); mark('before-save')
                held = []
                def hold_saved(route):
                    if route.request.method == 'POST': held.append((route, route.fetch()))
                    else: route.continue_()
                page.route('**/api/video/review/**', hold_saved)
                page.locator('[data-review=save]').click(); page.wait_for_timeout(100); assert len(held) == 1
                opened(ids[1]); opened(ids[0])
                check('remounted view stays editable during pending save while save itself remains locked', page.locator('[data-review=mark]').is_enabled() and page.locator('[data-review=save]').is_disabled())
                route, response = held.pop(); route.fulfill(response=response); saved()
                page.wait_for_function('() => !document.querySelector("[data-review=save]").disabled')
                check('late save completion automatically unlocks the current view', page.locator('[data-review=save]').is_enabled())
                page.unroute('**/api/video/review/**', hold_saved)
                mark('after-remount'); page.locator('[data-review=save]').click(); saved()
                check('next save uses acknowledged revision without self-conflict', [m['note'] for m in app.video_review.get('external', ids[0])['review']['markers']] == ['before-save', 'after-remount'])
                page.screenshot(path=str(out/'01-remount-save-fixed.png'), full_page=True)

                # An older GET must not replace a save acknowledged by the old view.
                mark('newer-save'); pending_save = []; pending_get = []
                def hold_review(route):
                    if route.request.method == 'POST': pending_save.append(route)
                    elif ids[0] in route.request.url and not pending_get: pending_get.append((route, route.fetch()))
                    else: route.continue_()
                page.route('**/api/video/review/**', hold_review)
                page.locator('[data-review=save]').click(); page.wait_for_timeout(100)
                opened(ids[1]); opened(ids[0], ready=False); page.wait_for_timeout(100)
                assert len(pending_save) == len(pending_get) == 1
                route = pending_save.pop(); route.fulfill(response=route.fetch()); saved()
                route, response = pending_get[0]; route.fulfill(response=response); page.unroute('**/api/video/review/**', hold_review)
                page.wait_for_function('() => !document.querySelector("[data-review=save]").disabled'); ready_export()
                check('stale review GET cannot erase newly confirmed saved revision or markers', page.evaluate('activeTab().videoReviewDraft.markers.length===3') and 'newer-save' in page.locator('.video-markers').inner_text())
                mark('after-stale-get'); page.locator('[data-review=save]').click(); saved()
                check('save after stale GET succeeds with all four markers', len(app.video_review.get('external', ids[0])['review']['markers']) == 4)
                for name, t in [('in', .5), ('out', 1.5)]:
                    page.evaluate('(t)=>workspaceVideo.seek(t)', t); page.wait_for_function('() => !workspaceVideo.video.seeking'); page.locator('[data-review='+name+']').click()
                page.locator('[data-review=save]').click(); saved()

                for close_tab in (False, True):
                    ready_export(); release.clear(); posts = []; histories = []
                    def defer_post(route):
                        if route.request.method == 'POST': posts.append(route)
                        else: route.continue_()
                    def defer_history(route): histories.append((route, route.fetch()))
                    page.route('**/api/video/exports', defer_post)
                    before = len(app.video_review.jobs)
                    page.locator('[data-review=export]').click(); page.wait_for_timeout(100); assert len(posts) == 1
                    if close_tab:
                        page.evaluate('window.oldReviewTab=activeTab();closeTab(activeTab().key)')
                        page.wait_for_function('() => !state.tabs.includes(oldReviewTab)')
                    else: opened(ids[1])
                    page.route('**/api/video/exports?*', defer_history, times=1)
                    opened(ids[0]); page.wait_for_timeout(100); assert len(histories) == 1
                    if close_tab: check('closed and reopened video gets a new tab but retains pending export guard', page.evaluate('activeTab()!==oldReviewTab') and page.locator('[data-review=export]').is_disabled())
                    original = app.video_review._run
                    def gate(job, executable): release.wait(30); original(job, executable)
                    with patch.object(app.video_review, '_run', side_effect=gate):
                        route = posts.pop(); route.fulfill(response=route.fetch())
                        page.wait_for_function('() => !activeTab().videoExportSubmitting')
                        route, response = histories.pop(); route.fulfill(response=response)
                        page.wait_for_function('() => document.querySelector(".video-job").textContent.includes("排队中")')
                        page.unroute('**/api/video/exports', defer_post)
                        check(('closed-tab' if close_tab else 'switched-tab')+' stale history cannot unlock confirmed pending export', page.locator('[data-review=export]').is_disabled() and page.evaluate('!!activeTab().videoExportId'))
                        page.locator('[data-review=export]').evaluate('(n)=>n.click()'); page.wait_for_timeout(100)
                        check(('closed-tab' if close_tab else 'switched-tab')+' duplicate activation creates no second job', len(app.video_review.jobs) == before+1)
                        if not close_tab:
                            page.locator('.video-job').scroll_into_view_if_needed(); page.screenshot(path=str(out/'02-stale-history-fixed.png'), full_page=True)
                            current = app.video_review.get('external', ids[0]); current['review']['markers'].append({'time': .5, 'note': 'remote-conflict'})
                            app.video_review.save('external', ids[0], {'revision': current['revision'], 'review': current['review']})
                            mark('local-conflict'); page.locator('[data-review=save]').click()
                            page.wait_for_function('() => !document.querySelector("[data-review=reload]").hidden')
                            delayed = []
                            def defer_reload(route): delayed.append((route, route.fetch()))
                            page.route('**/api/video/review/**', defer_reload, times=1)
                            page.once('dialog', lambda d: d.accept()); page.locator('[data-review=reload]').click(); page.wait_for_timeout(100)
                            check('review reload disables draft editing but keeps export cancellation usable', page.locator('.video-marker-note').is_disabled() and page.locator('[data-review=cancel]').is_enabled())
                            page.locator('[data-review=cancel]').click()
                            check('cancel reaches actual backend while review GET is still pending', app.video_review.status(page.evaluate('activeTab().videoExportId'))['state'] == 'cancelling')
                            page.locator('.video-job').scroll_into_view_if_needed(); page.screenshot(path=str(out/'03-cancel-during-reload-fixed.png'), full_page=True)
                            route, response = delayed.pop(); route.fulfill(response=response)
                        release.set()
                    ready_export()
                check('no uncaught application errors', not errors)
                browser.close()
        finally:
            release.set(); srv.shutdown(); srv.server_close(); thread.join(); app.close()
            check('CFR and VFR sources retain original hashes', all(hashlib.sha256(p.read_bytes()).hexdigest()==h for p,h in hashes.items()))
            (out/'lifecycle-checks.json').write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding='utf-8')
    return 0

if __name__ == '__main__': raise SystemExit(main())
