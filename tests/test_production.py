import concurrent.futures
from contextlib import contextmanager
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import sqlite3
import tempfile
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from yingxu.production import Production
from yingxu.store import Store, UserError, STATUSES


@contextmanager
def windows_creation_time_signature(creation_ns):
    """Model Windows ctime semantics on synthetic files; not a Windows run."""
    real_fstat = os.fstat
    def win_stamp(path):
        info = path.stat()
        return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, creation_ns)
    def win_fstat(fd):
        info = real_fstat(fd)
        return SimpleNamespace(st_dev=info.st_dev, st_ino=info.st_ino, st_size=info.st_size,
                               st_mtime_ns=info.st_mtime_ns, st_ctime_ns=creation_ns)
    with patch('yingxu.production.sys.platform', 'win32'), patch('yingxu.production.stamp', side_effect=win_stamp), \
            patch('yingxu.production.os.fstat', side_effect=win_fstat):
        yield


class ProductionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='yingxu-production-synthetic-')
        self.root = Path(self.temp.name).resolve()
        self.store = Store(self.root/'data', self.root/'projects')
        self.service = Production(self.store)
        self.pid = self.store.create_project('合成制作流程测试')['id']
        self.video = self.root/'synthetic-cfr.mp4'
        shutil.copyfile(Path(__file__).parent/'fixtures/video-cfr.mp4', self.video)
        self.original = self.video.read_bytes()
        source = self.store.register_source(self.pid, str(self.video), 'delivery')
        self.store.index_files(source, [self.video])
        self.iid = self.store.list_items(self.pid, kind='video')['items'][0]['id']

    def tearDown(self):
        self.temp.cleanup()

    def create(self, **kwargs):
        return self.service.create(dict(project_id=self.pid, title='合成第一集', episode='1', episode_number=1,
                                        assignee='合成记录人甲', actor='合成审核人', **kwargs))

    def submit(self, task, **kwargs):
        return self.service.submit(task['id'], dict(expected_revision=task['revision'], item_id=self.iid,
                                                   label='合成版本', actor='合成记录人甲', **kwargs))

    def review(self, task, decision, **kwargs):
        return self.service.review(task['id'], dict(expected_revision=task['revision'],
                                    submission_id=task['latest_submission']['id'], decision=decision, actor='合成审核人', **kwargs))

    def test_assignment_review_rework_resubmit_archive_preserves_sources_and_history(self):
        task = self.create()
        self.assertEqual(task['status'], STATUSES[0])
        task = self.service.action(task['id'], 'start', {'expected_revision':1})
        task = self.submit(task, duration_seconds=2)
        sid = task['latest_submission']['id']
        task = self.service.comment(task['id'], dict(expected_revision=task['revision'], submission_id=sid,
                       time_seconds=.5, text='合成反馈：开场节奏', actor='合成审核人'))
        cid = task['comments'][0]['id']
        task = self.service.comment(task['id'], dict(expected_revision=task['revision'], submission_id=sid,
                       time_seconds=.7, text='更正：应为0.7秒', reply_to=cid, actor='合成审核人'))
        task = self.review(task, 'needs_revision', reason='调整开场节奏')
        self.assertEqual((task['status'], task['phase']), ('进行中', 'rework'))
        task = self.submit(task, duration_seconds=2)
        task = self.review(task, 'accepted', reason='合成验收通过')
        self.assertEqual(task['status'], '已完成')
        self.assertEqual([s['number'] for s in task['submissions']], [1, 2])
        self.assertEqual(task['reviews'][0]['reason'], '调整开场节奏')
        self.assertEqual(task['comments'][0]['text'], '合成反馈：开场节奏')
        self.assertEqual(task['comments'][1]['reply_to'], cid)
        self.assertEqual(self.video.read_bytes(), self.original)
        self.assertEqual(self.store.get_item(self.iid)['status'], '待开始')
        task = self.service.action(task['id'], 'archive', dict(expected_revision=task['revision'], reason='合成归档'))
        self.assertTrue(task['archived'])
        with self.assertRaises(UserError):
            self.service.edit(task['id'], dict(expected_revision=task['revision'], reason='应拒绝', title='覆盖'))
        task = self.service.action(task['id'], 'reopen', dict(expected_revision=task['revision'], reason='合成重开'))
        self.assertFalse(task['archived'])
        restored = Production(Store(self.root/'data', self.root/'projects')).get(task['id'])
        self.assertEqual(restored, task)

    def test_batch_ranges_and_assignments_are_atomic_and_no_files_are_created(self):
        before = set(self.root.rglob('*'))
        result = self.service.create_episodes(dict(project_id=self.pid, episodes=[1, 2, 10], actor='合成协调人'))
        self.assertEqual(result['episode_numbers'], [1, 2, 10])
        self.assertEqual((result['range_start'], result['range_end']), (1, 10))
        self.assertEqual(before, set(self.root.rglob('*')))
        with self.assertRaises(UserError):
            self.service.create_episodes(dict(project_id=self.pid, episodes=[3, 10]))
        self.assertEqual(self.service.list(self.pid)['episode_numbers'], [1, 2, 10])
        tasks = result['tasks']; ids = [t['id'] for t in tasks]
        self.assertTrue(all(t['assigned_at'] is None for t in tasks))
        revisions = {t['id']:t['revision'] for t in tasks}
        bad = {**revisions, ids[-1]:999}
        with self.assertRaises(UserError):
            self.service.assign(dict(project_id=self.pid, task_ids=ids, expected_revisions=bad,
                                     assignee='合成人员乙', reason='合成分配'))
        self.assertTrue(all(t['revision'] == 1 and not t['assignee'] for t in self.service.list(self.pid)['tasks']))
        changed = self.service.assign(dict(project_id=self.pid, task_ids=ids, expected_revisions=revisions,
                                           assignee='合成人员乙', reason='合成分配'))
        self.assertTrue(all(t['revision'] == 2 and t['assignee'] == '合成人员乙' for t in changed['tasks']))
        for invalid in ([1, 1], [], [True], [0], list(range(1, 502))):
            with self.assertRaises(UserError):
                self.service.create_episodes(dict(project_id=self.pid, episodes=invalid))

    def test_history_is_append_only_even_through_database(self):
        task = self.submit(self.create())
        task = self.service.comment(task['id'], dict(expected_revision=task['revision'],
                    submission_id=task['latest_submission']['id'], text='保留合成原意见'))
        self.review(task, 'needs_revision', reason='保留合成审核')
        for table in ('production_events', 'production_reviews', 'production_submissions', 'production_comments'):
            for sql in ('DELETE FROM '+table, 'UPDATE '+table+' SET id=id'):
                with self.subTest(sql=sql), self.assertRaises(sqlite3.IntegrityError), self.store.connection() as db:
                    db.execute(sql)

    def test_unknowns_manual_correction_and_owner_changes_do_not_fabricate_efficiency(self):
        task = self.service.create(dict(project_id=self.pid, title='合成未知任务', status=None, assigned_at=None))
        person = self.service.efficiency(self.pid)['people'][0]
        self.assertEqual(person['assignee'], '')
        self.assertIsNone(person['wall_clock']['production_seconds'])
        self.assertIsNone(person['completed_duration_seconds'])
        self.assertIsNone(person['first_pass_rate'])
        task = self.service.edit(task['id'], dict(expected_revision=1, status='已完成', reason='补录旧记录'))
        person = self.service.efficiency(self.pid)['people'][0]
        self.assertEqual(person['accepted_episodes'], 0)
        self.assertEqual(task['events'][-1]['before']['status'], None)
        started = self.create(status='进行中')
        started = self.service.edit(started['id'], dict(expected_revision=1, assignee='合成接手人', reason='合成改派'))
        person = next(p for p in self.service.efficiency(self.pid)['people'] if p['assignee'] == '合成接手人')
        self.assertEqual(person['coverage']['timed_tasks'], 0)
        self.assertIsNone(person['wall_clock']['production_seconds'])

    def test_metrics_are_measured_event_intervals_not_assigned_date_or_work_hours(self):
        with patch('yingxu.production.now', return_value='2026-01-01T00:00:00.000+00:00'):
            task = self.create(assigned_at='2025-12-30T00:00:00Z', due_at='2026-01-05T00:00:00Z')
            task = self.service.action(task['id'], 'start', {'expected_revision':task['revision']})
        with patch('yingxu.production.now', return_value='2026-01-01T01:00:00.000+00:00'):
            task = self.submit(task, duration_seconds=20)
        with patch('yingxu.production.now', return_value='2026-01-01T03:00:00.000+00:00'):
            task = self.review(task, 'needs_revision', reason='合成返修原因')
        with patch('yingxu.production.now', return_value='2026-01-01T06:00:00.000+00:00'):
            task = self.submit(task, duration_seconds=20)
        with patch('yingxu.production.now', return_value='2026-01-01T10:00:00.000+00:00'):
            task = self.review(task, 'accepted')
            with patch.object(self.service, '_video', side_effect=AssertionError('statistics must not touch media')):
                stats = self.service.efficiency(self.pid)
        person = stats['people'][0]
        self.assertEqual(person['wall_clock'], dict(production_seconds=3600, review_seconds=21600, rework_seconds=10800))
        self.assertEqual(person['accepted_episodes'], 1)
        self.assertEqual(person['revision_rounds'], 1)
        self.assertEqual(person['first_pass_rate'], 0)
        self.assertEqual(person['on_time_rate'], 1)
        self.assertEqual(person['completed_duration_seconds'], 20)
        self.assertIn('不是实际工时', stats['notice'])

    def test_changed_or_missing_source_is_not_historical_video_and_cannot_be_approved(self):
        task = self.submit(self.create())
        sid = task['latest_submission']['id']
        self.assertFalse(task['latest_submission']['source_changed'])
        self.assertEqual(self.service.media(sid), self.video)
        self.video.write_bytes(self.original + b'changed-synthetic')
        task = self.service.get(task['id'])
        self.assertTrue(task['latest_submission']['source_changed'])
        self.assertIsNone(task['latest_submission']['media_url'])
        with self.assertRaises(UserError):self.service.media(sid)
        with self.assertRaises(UserError):self.review(task, 'accepted')
        self.assertEqual(self.service.get(task['id'])['reviews'], [])
        self.video.unlink()
        self.assertTrue(self.service.get(task['id'])['latest_submission']['source_changed'])

    def test_nonlinux_open_hash_rejects_equal_size_rewrite_with_restored_mtime(self):
        task = self.submit(self.create())
        sid = task['latest_submission']['id']; original_info = self.video.stat()
        with self.video.open('r+b') as handle:
            handle.seek(100); handle.write(bytes([self.original[100] ^ 1]))
        os.utime(self.video, ns=(original_info.st_atime_ns, original_info.st_mtime_ns))
        self.assertEqual(self.video.stat().st_size, original_info.st_size)
        self.assertEqual(self.video.stat().st_mtime_ns, original_info.st_mtime_ns)
        with windows_creation_time_signature(original_info.st_ctime_ns):
            view = self.service.get(task['id'])['latest_submission']
            self.assertFalse(view['source_changed'])  # metadata alone misses this
            self.assertEqual(view['source_check'], 'metadata_only')
            self.assertEqual(view['media_verification'], 'sha256_on_every_open')
            with self.assertRaisesRegex(UserError, '摘要不符'):
                with self.service.open_media(sid):
                    self.fail('changed bytes must never reach the response')

    def test_validation_project_boundaries_and_stale_writes(self):
        task = self.create()
        other = self.store.create_project('另一个合成项目')['id']
        foreign = self.service.create(dict(project_id=other, title='外部任务'))
        with self.assertRaises(UserError):self.submit(foreign)
        for invalid in (True, -1, float('nan'), float('inf'), '20'):
            with self.assertRaises(UserError):self.submit(task, duration_seconds=invalid)
        task = self.submit(task, duration_seconds=2)
        with self.assertRaises(UserError):self.review(task, 'needs_revision', reason='')
        with self.assertRaises(UserError):
            self.service.comment(task['id'], dict(expected_revision=task['revision'],
                    submission_id=task['latest_submission']['id'], time_seconds=3, text='无效越界'))
        with self.assertRaises(UserError):
            self.service.edit(task['id'], dict(expected_revision=1, title='不可覆盖', reason='过期'))
        with self.assertRaises(UserError):
            self.service.edit(task['id'], dict(expected_revision=task['revision'], status='返修', reason='非法新状态'))
        with self.assertRaises(UserError):self.create(path='/arbitrary')

    def test_concurrent_review_only_accepts_one_decision(self):
        task = self.submit(self.create())
        def write(decision):
            try:
                self.review(task, decision, reason='合成并发审核')
                return 'ok'
            except UserError as error:
                return error.status
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(write, ['accepted', 'needs_revision']))
        self.assertCountEqual(results, ['ok', 409])
        self.assertEqual(len(self.service.get(task['id'])['reviews']), 1)


class ProductionHTTPTests(unittest.TestCase):
    def test_nonlinux_each_range_and_head_rehashes_open_handle_without_cache(self):
        from server import Application, Server
        with tempfile.TemporaryDirectory(prefix='yingxu-production-range-hash-') as temp:
            root = Path(temp).resolve()
            with patch('yingxu.skills.SkillLibrary.start_initial_refresh', return_value=None):
                app = Application(root/'data', root/'projects')
            try:
                server = Server(('127.0.0.1', 0), app)
            except Exception:
                app.close(); raise
            thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
            def request(method, path, byte_range=None):
                client = http.client.HTTPConnection('127.0.0.1', server.server_port)
                client.request(method, path, headers={'Range':byte_range} if byte_range else {})
                response = client.getresponse(); result = (response.status, response.read()); client.close(); return result
            try:
                pid = app.store.create_project('合成 Range 验真项目')['id']
                video = root/'synthetic.mp4'; shutil.copyfile(Path(__file__).parent/'fixtures/video-cfr.mp4', video)
                original = video.read_bytes(); info = video.stat()
                src = app.store.register_source(pid, str(video), 'delivery'); app.store.index_files(src, [video])
                iid = app.store.list_items(pid, kind='video')['items'][0]['id']
                task = app.production.create(dict(project_id=pid, title='合成请求校验'))
                task = app.production.submit(task['id'], dict(expected_revision=1, item_id=iid))
                url = task['latest_submission']['media_url']
                real_sha256 = hashlib.sha256
                with windows_creation_time_signature(info.st_ctime_ns), patch('yingxu.production.hashlib.sha256', wraps=real_sha256) as hashed:
                    self.assertEqual(request('GET', url, 'bytes=20-119'), (206, original[20:120]))
                    self.assertEqual(hashed.call_count, 1)
                    self.assertEqual(request('GET', url, 'bytes=200-259'), (206, original[200:260]))
                    self.assertEqual(hashed.call_count, 2)
                    self.assertEqual(request('HEAD', url), (200, b''))
                    self.assertEqual(hashed.call_count, 3)
                    with video.open('r+b') as handle:
                        handle.seek(100); handle.write(bytes([original[100] ^ 1]))
                    os.utime(video, ns=(info.st_atime_ns, info.st_mtime_ns))
                    status, body = request('GET', url, 'bytes=200-259')
                    self.assertEqual(status, 409)
                    self.assertIn('摘要不符', json.loads(body)['error'])
                    self.assertEqual(hashed.call_count, 4)  # not a metadata-keyed cache
            finally:
                server.shutdown(); server.server_close(); thread.join(); app.close()

    def test_http_auth_range_and_atomic_assignment(self):
        from server import Application, Server
        with tempfile.TemporaryDirectory(prefix='yingxu-production-http-') as temp:
            root = Path(temp).resolve()
            with patch('yingxu.skills.Path.home', return_value=root/'home'), patch('yingxu.skills.SkillLibrary.start_initial_refresh', return_value=None):
                app = Application(root/'data', root/'projects')
            try:
                server = Server(('127.0.0.1', 0), app)
            except Exception:
                app.close()
                raise
            thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
            def request(method, path, body=None, headers=None):
                client = http.client.HTTPConnection('127.0.0.1', server.server_port)
                client.request(method, path, json.dumps(body) if body is not None else None,
                               {'Content-Type':'application/json','X-YingXu-Token':app.token, **(headers or {})})
                response=client.getresponse(); value=(response.status,response.read()); client.close(); return value
            try:
                pid = app.store.create_project('HTTP合成制作项目')['id']
                url = '/api/production?project='+pid
                self.assertEqual(request('GET', url, headers={'X-YingXu-Token':''})[0], 403)
                self.assertEqual(request('POST','/api/production/episodes', {'project_id':pid,'episodes':[1,3]}, {'Origin':'https://evil.invalid'})[0], 403)
                code, raw = request('POST','/api/production/episodes', {'project_id':pid,'episodes':[1,3]})
                self.assertEqual(code, 201, raw); task = json.loads(raw)['tasks'][0]
                video = root/'synthetic.mp4'; shutil.copyfile(Path(__file__).parent/'fixtures/video-cfr.mp4', video)
                src = app.store.register_source(pid,str(video),'delivery'); app.store.index_files(src,[video])
                iid = app.store.list_items(pid,kind='video')['items'][0]['id']
                code, raw = request('POST','/api/production/tasks/'+task['id']+'/submissions',
                                    {'expected_revision':1,'item_id':iid,'duration_seconds':2})
                self.assertEqual(code, 200, raw); task = json.loads(raw)
                media = task['latest_submission']['media_url']
                status, raw = request('GET', media, headers={'Range':'bytes=20-119','X-YingXu-Token':''})
                self.assertEqual((status,raw), (206,video.read_bytes()[20:120]))
                self.assertEqual(request('GET', media, headers={'Origin':'https://evil.invalid'})[0], 403)
                self.assertEqual(request('GET','/api/production/efficiency?project='+pid)[0], 200)
                self.assertEqual(request('DELETE','/api/production/tasks/'+task['id'],{})[0], 404)
            finally:
                server.shutdown(); server.server_close(); thread.join(); app.close()


if __name__ == '__main__':
    unittest.main()
