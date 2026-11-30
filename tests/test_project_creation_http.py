"""Project creation retries over loopback HTTP and a real SQLite catalogue."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import http.client
import json
from pathlib import Path
import socket
import sqlite3
import tempfile
from threading import Barrier, Thread
import unittest
from unittest.mock import patch

from server import Application, Handler, Server


REQUEST_ID = '0123456789abcdef' * 2
PROJECTS = '/api/projects'


class ProjectCreationHttpTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix='yingxu-create-http-')
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name).resolve()
        self.addCleanup(self.stop_server)
        self.start_server()

    def start_server(self):
        with patch('yingxu.skills.Path.home', return_value=self.root/'empty-home'):
            self.app = Application(self.root/'data', self.root/'projects')
        self.server = Server(('127.0.0.1', 0), self.app)
        self.thread = Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def stop_server(self):
        server = getattr(self, 'server', None)
        if server is not None:
            server.shutdown()
            server.server_close()
            self.thread.join()
            self.app.close()
            self.server = None

    def request(self, method, route=PROJECTS, data=None, *, authorized=True):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=20)
        headers = {'Content-Type': 'application/json'}
        if authorized:
            headers['X-YingXu-Token'] = self.app.token
        try:
            body = json.dumps(data).encode() if data is not None else None
            connection.request(method, route, body, headers)
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def counts(self):
        tables = ('projects', 'sources', 'project_creation_requests')
        with self.app.store.connection() as db:
            counts = [db.execute(f'SELECT count(*) FROM {table}').fetchone()[0] for table in tables]
            readmes = db.execute("SELECT count(*) FROM project_management_files WHERE name='README_项目.md'").fetchone()[0]
        return counts + [readmes]

    def test_invalid_ids_and_unauthorized_request_leave_no_records_or_directories(self):
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            for request_id in (None, '', 0, False, [], {}, REQUEST_ID[:-1],
                               REQUEST_ID+'a', REQUEST_ID.upper(), REQUEST_ID+'\n', 'g'*32):
                with self.subTest(request_id=request_id):
                    status, result = self.request('POST', data={'request_id': request_id})
                    self.assertEqual(status, 400, result)
                    self.assertIs(result['project_creation_resolved'], True)
            status, result = self.request('POST', data={'request_id': REQUEST_ID}, authorized=False)
            self.assertEqual(status, 403, result)
            self.assertNotIn('project_creation_resolved', result)
            export.assert_not_called()
        self.assertEqual(self.counts(), [0, 0, 0, 0])
        self.assertEqual(list((self.root/'projects').iterdir()), [])

    def test_replay_uses_defaults_and_input_key_order_and_survives_restart(self):
        body = {'request_id': REQUEST_ID, 'name': '片名 '}
        replay = {'folder_id': None, 'description': '', 'name': '片名 ', 'request_id': REQUEST_ID}
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            status, first = self.request('POST', data=body)
            self.assertEqual(status, 201, first)
            readme = Path(first['root'])/'README_项目.md'
            before = readme.read_bytes(), readme.stat().st_mtime_ns
            with patch.object(self.app.project_storage, 'validated_root', side_effect=AssertionError('replay must not prepare a directory')):
                self.assertEqual(self.request('POST', data=replay), (200, first))
            export.assert_called_once_with(first['id'])
        self.stop_server()
        self.start_server()
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            self.assertEqual(self.request('POST', data=replay), (200, first))
            export.assert_not_called()
        self.assertEqual((readme.read_bytes(), readme.stat().st_mtime_ns), before)
        self.assertEqual(self.counts(), [1, 1, 1, 1])
        self.assertEqual(list((self.root/'projects').iterdir()), [Path(first['root'])])

    def test_conflicting_raw_input_and_trashed_project_are_definitive(self):
        _, folder = self.request('POST', '/api/project-folders', {'name': '其他分类'})
        body = {'request_id': REQUEST_ID}
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            status, first = self.request('POST', data=body)
            self.assertEqual(status, 201, first)
            for change in ({'name': '未命名项目'}, {'description': '不同简介'}, {'folder_id': folder['id']}):
                with self.subTest(change=change):
                    status, result = self.request('POST', data={**body, **change})
                    self.assertEqual(status, 409, result)
                    self.assertIs(result['project_creation_resolved'], True)
            export.assert_called_once_with(first['id'])
        status, result = self.request('DELETE', f"{PROJECTS}/{first['id']}")
        self.assertEqual(status, 200, result)
        status, result = self.request('POST', data=body)
        self.assertEqual(status, 409, result)
        self.assertIs(result['project_creation_resolved'], True)
        self.assertEqual(self.request('GET'), (200, {'projects': []}))
        self.assertEqual(self.counts(), [1, 1, 1, 1])
        self.assertTrue((Path(first['root'])/'README_项目.md').is_file())

    def test_name_compares_original_value_even_if_disk_name_would_match(self):
        first = self.request('POST', data={'request_id': REQUEST_ID, 'name': '原名 '})
        status, result = self.request('POST', data={'request_id': REQUEST_ID, 'name': '原名'})
        self.assertEqual(first[0], 201)
        self.assertEqual(status, 409, result)
        self.assertEqual(self.request('POST', data={'request_id': REQUEST_ID, 'name': '原名 '}), (200, first[1]))

    def test_retry_after_committed_response_is_lost(self):
        original_json = Handler.json
        committed = []

        def drop_created_response(handler, data, status=200, extra=None):
            if handler.command == 'POST' and handler.path == PROJECTS and status == 201:
                committed.append(data)
                handler.close_connection = True
                handler.connection.shutdown(socket.SHUT_RDWR)
                return
            return original_json(handler, data, status, extra)

        body = {'request_id': REQUEST_ID}
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            with patch.object(Handler, 'json', drop_created_response):
                with self.assertRaises(http.client.RemoteDisconnected):
                    self.request('POST', data=body)
            self.assertEqual(len(committed), 1)
            self.assertEqual(self.counts(), [1, 1, 1, 1])
            self.assertEqual(self.request('POST', data=body), (200, committed[0]))
            export.assert_called_once_with(committed[0]['id'])
        self.assertEqual(list((self.root/'projects').iterdir()), [Path(committed[0]['root'])])

    def test_simultaneous_posts_create_one_project_and_export_request(self):
        parties = 5
        arrived = Barrier(parties)
        def post(_):
            arrived.wait(timeout=10)
            return self.request('POST', data={'request_id': REQUEST_ID})
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            with ThreadPoolExecutor(max_workers=parties) as concurrent:
                results = list(concurrent.map(post, range(parties)))
            self.assertEqual(sorted(status for status, _ in results), [200]*4 + [201])
            self.assertEqual(len({(p['id'], p['root']) for _, p in results}), 1)
            export.assert_called_once_with(results[0][1]['id'])
        self.assertEqual(self.counts(), [1, 1, 1, 1])
        self.assertEqual(len(list((self.root/'projects').iterdir())), 1)

    def test_validation_and_sql_rollback_do_not_consume_request_id(self):
        _, preserved = self.request('POST', data={'name': '既有工程'})
        readme = Path(preserved['root'])/'README_项目.md'
        original = readme.read_bytes()
        status, result = self.request('POST', data={'request_id': REQUEST_ID, 'folder_id': 'a'*32})
        self.assertEqual(status, 404, result)
        with self.app.store.connection() as db:
            db.execute("""CREATE TRIGGER synthetic_failure BEFORE INSERT ON project_creation_requests
                          BEGIN SELECT RAISE(ABORT, 'synthetic rollback'); END""")
        body = {'request_id': REQUEST_ID}
        with patch.object(self.app.context, 'request', wraps=self.app.context.request) as export:
            try:
                status, result = self.request('POST', data=body)
                self.assertEqual(status, 500, result)
                self.assertEqual(self.counts(), [1, 1, 0, 1])
                self.assertEqual(list((self.root/'projects').iterdir()), [Path(preserved['root'])])
                self.assertEqual(readme.read_bytes(), original)
                export.assert_not_called()
            finally:
                with self.app.store.connection() as db:
                    db.execute('DROP TRIGGER synthetic_failure')
            status, created = self.request('POST', data=body)
            self.assertEqual(status, 201, created)
            export.assert_called_once_with(created['id'])
        self.assertEqual(self.request('POST', data=body), (200, created))

    def test_legacy_catalogue_reopens_and_omitted_id_creates_each_time(self):
        status, existing = self.request('POST', data={'name': '旧工程', 'description': '旧简介'})
        self.assertEqual(status, 201, existing)
        self.stop_server()
        # This fixture represents the previous schema, which lacks only the new table.
        with closing(sqlite3.connect(self.root/'data'/'yingxu.sqlite3')) as db, db:
            db.execute('DROP TABLE project_creation_requests')
        original = (Path(existing['root'])/'README_项目.md').read_bytes()
        self.start_server()
        status, projects = self.request('GET')
        self.assertEqual(status, 200)
        self.assertEqual(projects['projects'][0]['id'], existing['id'])
        self.assertEqual(projects['projects'][0]['description'], existing['description'])
        self.assertEqual((Path(existing['root'])/'README_项目.md').read_bytes(), original)
        first, second = (self.request('POST', data={}) for _ in range(2))
        self.assertEqual([first[0], second[0]], [201, 201])
        self.assertNotEqual(first[1]['id'], second[1]['id'])
        self.assertNotEqual(first[1]['root'], second[1]['root'])
        self.assertEqual(self.counts(), [3, 3, 0, 3])

    def test_migration_write_guard_does_not_claim_request_result_is_resolved(self):
        with patch.object(self.app.migration_jobs, 'active', 'synthetic'):
            status, result = self.request('POST', data={'request_id': REQUEST_ID})
        self.assertEqual(status, 409, result)
        self.assertNotIn('project_creation_resolved', result)
        self.assertEqual(self.counts(), [0, 0, 0, 0])


if __name__ == '__main__':
    unittest.main()
