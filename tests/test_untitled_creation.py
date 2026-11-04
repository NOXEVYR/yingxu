import concurrent.futures
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from yingxu.store import Store, UserError


class UntitledCreationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='yingxu-untitled-synthetic-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.store = Store(self.root/'data', self.root/'projects')

    def test_concurrent_projects_have_distinct_readable_names_and_roots(self):
        unknown = self.root/'projects'/'未命名项目'; unknown.mkdir()
        (unknown/'keep.txt').write_bytes(b'unknown')
        # Separate Store locks still serialize allocation through SQLite.
        stores = [Store(self.root/'data', self.root/'projects') for _ in range(5)]
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
            created = list(pool.map(lambda store:store.create_project('', untitled=True), stores))
        self.assertEqual({p['name'] for p in created}, {f'未命名项目 {n}' for n in range(2,7)})
        self.assertEqual(len({p['root'] for p in created}), 5)
        self.assertEqual((unknown/'keep.txt').read_bytes(), b'unknown')

    def test_concurrent_canvas_creation_avoids_unknown_and_removed_names(self):
        project = self.store.create_project('合成画板'); pid = project['id']
        first = self.store.create_item(dict(project_id=pid, format='excalidraw'))
        self.store.remove_item(first['id'])
        folder = Path(first['path']).parent
        unknown = folder/'未命名画板 2.excalidraw'; unknown.write_bytes(b'unknown file')
        def create(_):return self.store.create_item(dict(project_id=pid, format='excalidraw'))
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:created = list(pool.map(create, range(5)))
        self.assertEqual({p['name'] for p in created}, {f'未命名画板 {n}' for n in range(3,8)})
        self.assertEqual(len({p['id'] for p in created}), 5)
        self.assertTrue(Path(first['path']).exists())
        self.assertEqual(unknown.read_bytes(), b'unknown file')

    def test_numbering_survives_a_late_external_file_creation(self):
        project = self.store.create_project('合成竞争'); original = Path.open; raced = []
        def opened(path, mode='r', *args, **kwargs):
            if mode=='xb' and path.name=='未命名画板.excalidraw' and not raced:
                raced.append(path)
                with original(path, 'xb') as handle:handle.write(b'late file')
            return original(path, mode, *args, **kwargs)
        with patch('pathlib.Path.open', opened):
            created = self.store.create_item(dict(project_id=project['id'], format='excalidraw'))
        self.assertEqual(created['name'], '未命名画板 2')
        self.assertEqual(raced[0].read_bytes(), b'late file')

    def test_save_creates_version_of_existing_item_and_not_another_project(self):
        project = self.store.create_project('', untitled=True)
        item = self.store.create_item(dict(project_id=project['id'], format='excalidraw'))
        opened = self.store.read_content(item['id']); scene = json.loads(opened['content'])
        scene['appState']['viewBackgroundColor'] = '#abcdef'
        saved = self.store.save_content(item['id'], dict(etag=opened['etag'], content=json.dumps(scene)))
        self.assertEqual(json.loads(saved['content'])['appState']['viewBackgroundColor'], '#abcdef')
        self.assertEqual(len(self.store.list_projects()), 1)
        self.assertEqual(self.store.list_items(project['id'])['total'], 1)
        with self.store.connection() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM versions WHERE item_id=?',(item['id'],)).fetchone()[0], 1)

    def test_explicit_blank_names_are_still_invalid(self):
        with self.assertRaises(UserError):self.store.create_project('')
        project = self.store.create_project('合成参数')
        for name in ('', '  '):
            with self.subTest(name=name), self.assertRaises(UserError):
                self.store.create_item(dict(project_id=project['id'], format='excalidraw', name=name))
        self.assertEqual(self.store.list_items(project['id'])['total'], 0)

    def test_http_omitted_name_creates_defaults_but_explicit_blank_is_rejected(self):
        from server import Application, Server
        with patch('yingxu.skills.Path.home', return_value=self.root/'empty-home'), patch('yingxu.skills.SkillLibrary.start_initial_refresh', return_value=None):
            app = Application(self.root/'http-data', self.root/'http-projects')
        server = Server(('127.0.0.1',0), app)
        thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
        def request(path, body):
            client = http.client.HTTPConnection('127.0.0.1', server.server_port)
            client.request('POST', path, json.dumps(body), {'Content-Type':'application/json','X-YingXu-Token':app.token})
            response = client.getresponse(); result=(response.status,json.loads(response.read()));client.close();return result
        try:
            status, project = request('/api/projects', {})
            self.assertEqual(status,201);self.assertEqual(project['name'],'未命名项目')
            status, item = request('/api/items',dict(project_id=project['id'],format='excalidraw'))
            self.assertEqual(status,201);self.assertEqual(item['name'],'未命名画板')
            self.assertEqual(request('/api/projects',dict(name=''))[0],400)
            self.assertEqual(len(app.store.list_projects()),1)
        finally:
            server.shutdown();server.server_close();thread.join();app.close()
