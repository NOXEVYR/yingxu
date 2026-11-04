import errno
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from yingxu.linux_fs import rename_exclusive
from yingxu.store import Store


@unittest.skipUnless(sys.platform.startswith('linux'), 'Linux renameat2')
class LinuxRenameTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='yingxu-linux-rename-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()

    def test_real_rename_keeps_item_identity_content_and_relations(self):
        store = Store(self.root/'data', self.root/'projects')
        project = store.create_project('合成改名')
        item = store.create_item(dict(project_id=project['id'], content='保留合成正文'))
        related = store.create_item(dict(project_id=project['id'], name='关联'))
        store.add_relation(related['id'], item['id'], '合成关联')
        old = Path(item['path']); original = old.read_bytes()
        renamed = store.rename_file(item['id'], '中文已改名')
        self.assertEqual(renamed['id'], item['id'])
        self.assertFalse(old.exists())
        self.assertEqual(Path(renamed['path']).read_bytes(), original)
        self.assertEqual(store.get_item(related['id'], True)['relations'][0]['item']['id'], item['id'])

    def test_existing_target_file_and_dangling_link_are_never_overwritten(self):
        source = self.root/'来源'; source.write_bytes(b'source')
        target = self.root/'目标'; target.write_bytes(b'keep')
        with self.assertRaises(FileExistsError):rename_exclusive(source, target)
        self.assertEqual(source.read_bytes(), b'source')
        self.assertEqual(target.read_bytes(), b'keep')
        target.unlink(); target.symlink_to(self.root/'missing')
        with self.assertRaises(FileExistsError):rename_exclusive(source, target)
        self.assertTrue(target.is_symlink()); self.assertEqual(source.read_bytes(), b'source')

    def test_missing_libc_function_fails_without_fallback(self):
        source = self.root/'source'; source.write_bytes(b'keep')
        with patch('yingxu.linux_fs.ctypes.CDLL', return_value=object()):
            with self.assertRaises(OSError) as caught:rename_exclusive(source, self.root/'target')
        self.assertEqual(caught.exception.errno, errno.ENOTSUP)
        self.assertEqual(source.read_bytes(), b'keep'); self.assertFalse((self.root/'target').exists())

    def test_late_collision_after_store_preflight_preserves_both_files(self):
        store = Store(self.root/'data', self.root/'projects')
        project = store.create_project('合成竞争')
        item = store.create_item(dict(project_id=project['id'], content='来源内容'))
        path = Path(item['path']); original = path.read_bytes()
        def raced(source, target):
            target.write_bytes(b'late independent file')
            return rename_exclusive(source, target)
        with patch('yingxu.linux_fs.rename_exclusive', side_effect=raced):
            with self.assertRaises(FileExistsError):store.rename_file(item['id'], '竞争目标')
        self.assertEqual(path.read_bytes(), original)
        self.assertEqual(path.with_name('竞争目标.md').read_bytes(), b'late independent file')
        self.assertEqual(store.get_item(item['id'])['path'], str(path))
