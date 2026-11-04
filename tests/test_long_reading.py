"""Synthetic documents only: reading limits never enlarge editing permissions."""
import hashlib
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from server import Application, Server
from yingxu.external import ExternalPreviews
from yingxu.store import Store, TEXT_LIMIT, TEXT_READ_LIMIT, UserError


class LongReadingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='yingxu-long-reading-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        self.external = ExternalPreviews(self.root / 'data')
        self.store = Store(self.root / 'data', self.root / 'projects')
        self.project = self.store.create_project('合成长文测试')

    def file(self, raw, suffix='.md'):
        path = self.root / ('synthetic' + suffix)
        path.write_bytes(raw)
        iid = self.external.open({'paths': [str(path)]})['entries'][0]['id']
        source = self.store.register_source(self.project['id'], str(path), 'scripts')
        self.store.index_files(source, [path])
        item = next(i for i in self.store.list_items(self.project['id'])['items'] if i['path'] == str(path))
        return path, iid, item['id']

    def test_read_boundaries_full_text_and_original_digest(self):
        for size in [TEXT_LIMIT-1, TEXT_LIMIT, TEXT_LIMIT+1, 8225674, 8*1024*1024, 8*1024*1024+1, TEXT_READ_LIMIT]:
            with self.subTest(size=size):
                raw=b'# Synthetic\r\n'+b'x'*(size-20)+b'\r\nTAIL!'
                self.assertEqual(len(raw),size)
                path,iid,item=self.file(raw)
                for content in [self.external.detail(iid)['content'],self.store.read_content(item)]:
                    self.assertEqual(content['content'].encode(),raw)
                    self.assertEqual(content['etag'],hashlib.sha256(raw).hexdigest())
                    self.assertEqual(content['editable'],size<=TEXT_LIMIT)
                self.assertEqual(path.read_bytes(),raw)

    def test_large_source_cannot_be_overwritten_with_a_small_save(self):
        raw=b'# Synthetic\n'+b'x'*TEXT_LIMIT+b'\nTAIL'
        path,iid,item=self.file(raw)
        etag=hashlib.sha256(raw).hexdigest()
        for save in [lambda:self.external.save(iid,{'etag':etag,'content':'truncated'}),lambda:self.store.save_content(item,{'etag':etag,'content':'truncated'})]:
            with self.assertRaises(UserError):save()
            self.assertEqual(path.read_bytes(),raw)
        self.assertFalse((self.root/'data'/'external-versions').exists())

    def test_read_ceiling_is_explicit_for_both_routes(self):
        path,iid,item=self.file(b'# Synthetic')
        with path.open('r+b') as stream:stream.truncate(TEXT_READ_LIMIT+1)
        for read in [lambda:self.external.detail(iid),lambda:self.store.read_content(item)]:
            with self.assertRaises(UserError) as error:read()
            self.assertEqual(error.exception.status,413)

    def test_decoding_preserves_large_bom_newlines_and_tail(self):
        for encoding in ['utf-8-sig','utf-16']:
            text='# 合成\r\n'+'正文\r\n'*350000+'最后\r一行'
            raw=text.encode(encoding);path,iid,item=self.file(raw,'.txt')
            self.assertGreater(len(raw),TEXT_LIMIT)
            for content in [self.external.detail(iid)['content'],self.store.read_content(item)]:
                self.assertEqual(content['content'],text);self.assertFalse(content['editable'])
            self.assertEqual(hashlib.sha256(path.read_bytes()).digest(),hashlib.sha256(raw).digest())

    def test_canvas_limit_is_not_expanded(self):
        path=self.root/'synthetic.excalidraw';path.write_bytes(b' '* (TEXT_LIMIT+1))
        iid=self.external.open({'paths':[str(path)]})['entries'][0]['id']
        with self.assertRaises(UserError):self.external.detail(iid)


class LongReadingHttpTests(unittest.TestCase):
    def test_full_large_response_readonly_and_protected_save(self):
        with tempfile.TemporaryDirectory(prefix='yingxu-long-reading-http-') as temporary:
            root=Path(temporary).resolve()
            with patch('yingxu.skills.Path.home',return_value=root/'empty-home'):
                app=Application(root/'data',root/'projects')
            server=Server(('127.0.0.1',0),app)
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            try:
                for count in [59,60,61,137]:
                    text=''.join(f'## 第{i+1}章 合成\n'+('合成正文。'*90+'\n')*5 for i in range(count))+'全文终点'
                    if count==137:text+='x'*TEXT_LIMIT+'唯一末尾'
                    path=root/'synthetic.md';path.write_text(text,encoding='utf-8',newline='')
                    before=path.read_bytes();iid=app.external.open({'paths':[str(path)]})['entries'][0]['id']
                    conn=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=20)
                    conn.request('GET','/api/external/'+iid,headers={'X-YingXu-Token':app.token})
                    response=conn.getresponse();body=json.loads(response.read());conn.close()
                    self.assertEqual(response.status,200);self.assertEqual(body['content']['content'],text)
                    self.assertEqual(body['content']['editable'],len(before)<=TEXT_LIMIT)
                    if len(before)>TEXT_LIMIT:
                        conn=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=20)
                        payload=json.dumps({'etag':body['content']['etag'],'content':'must not truncate'})
                        conn.request('POST','/api/external/'+iid+'/content',body=payload,headers={'X-YingXu-Token':app.token,'Content-Type':'application/json'})
                        refused=conn.getresponse();refused.read();conn.close();self.assertEqual(refused.status,413)
                    self.assertEqual(path.read_bytes(),before)
            finally:
                server.shutdown();server.server_close();thread.join();app.jobs.pool.shutdown(wait=True);app.thumbnails.pool.shutdown(wait=True);app.context.close()


if __name__ == '__main__':unittest.main()
