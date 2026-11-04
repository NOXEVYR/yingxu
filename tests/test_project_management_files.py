"""Only synthetic projects; management documents are not creative list entries."""
from pathlib import Path
import os
import json
import tempfile
import unittest
from unittest.mock import patch

from yingxu.context import ContextExporter
from yingxu.jobs import Jobs
from yingxu.store import Store
from yingxu.project_management import ENTRY


class ProjectManagementFilesTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='yingxu-management-test-')
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name).resolve()
        self.store = Store(self.root/'data', self.root/'projects')
        self.project = self.store.create_project('合成创作项目', '只用于隔离测试')
        self.pid = self.project['id']
        self.project_root = Path(self.project['root'])
        self.context = ContextExporter(self.store)
        self.addCleanup(self.context.close)

    def scan(self):
        jobs = Jobs(self.store)
        job = jobs.submit(self.pid, owned_only=True)['job_id']
        jobs.pool.shutdown(wait=True)
        self.assertEqual(jobs.get(job)['errors'], [])
        return self.store.list_items(self.pid)

    def test_new_project_keeps_both_documents_but_does_not_list_them(self):
        self.context.export(self.pid)
        before = {name:(self.project_root/name).read_bytes() for name in ('README_项目.md','AGENTS.md')}
        result = self.scan()
        self.assertEqual(result['total'], 0)
        self.assertEqual(sum(c['count'] for c in result['categories']), 0)
        self.assertEqual(self.store.list_projects()[0]['counts']['total'], 0)
        for name, raw in before.items():
            self.assertEqual((self.project_root/name).read_bytes(), raw)

    def paths(self):
        return {Path(item['path']).relative_to(self.project_root).as_posix() for item in self.store.list_items(self.pid)['items']}

    def legacy(self):
        self.context.export(self.pid)
        self.scan()
        with self.store.connection() as db:
            rows = [dict(r) for r in db.execute('SELECT * FROM items WHERE project_id=?', (self.pid,))]
            db.execute('DROP TABLE project_management_files')
            db.execute('DROP TABLE project_management_state')
        self.context.close()
        self.store = Store(self.root/'data', self.root/'projects')
        self.context = ContextExporter(self.store)
        self.addCleanup(self.context.close)
        return rows

    def test_existing_legacy_catalogue_is_reconciled_without_deleting_items_or_files(self):
        rows = self.legacy()
        originals = {row['path']:Path(row['path']).read_bytes() for row in rows}
        self.assertEqual(self.store.list_items(self.pid)['total'], 2)
        self.assertEqual(self.scan()['total'], 0)
        with self.store.connection() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM items WHERE project_id=?', (self.pid,)).fetchone()[0], 2)
            self.assertEqual(db.execute('SELECT count(*) FROM trash_batches').fetchone()[0], 0)
        for row in rows:
            self.assertEqual(self.store.get_item(row['id'])['removed'], 0)
            self.assertEqual(Path(row['path']).read_bytes(), originals[row['path']])

    def test_user_markdown_and_same_names_in_creative_subdirectories_remain_visible(self):
        self.context.export(self.pid)
        for name in ('README_项目.md','AGENTS.md','剧本.md'):
            (self.project_root/'文本'/name).write_text('用户创作正文', encoding='utf-8')
        result = self.scan()
        self.assertEqual(result['total'], 3)
        self.assertEqual(self.paths(), {'文本/README_项目.md','文本/AGENTS.md','文本/剧本.md'})
        self.assertEqual(self.store.list_items(self.pid, q='用户创作正文')['total'], 3)

    def test_user_owned_root_agents_is_preserved_even_when_it_copies_the_template(self):
        target = self.project_root/'AGENTS.md'
        target.write_text(ENTRY, encoding='utf-8')
        original = target.read_bytes()
        self.context.export(self.pid)
        self.assertEqual(self.scan()['total'], 1)
        self.assertEqual(self.paths(), {'AGENTS.md'})
        self.assertEqual(target.read_bytes(), original)

    def test_user_owned_root_readme_is_not_hidden_by_name(self):
        target = self.project_root/'README_项目.md'
        target.write_text('# 我的剧本\n\n创作正文', encoding='utf-8')
        self.context.export(self.pid)
        self.assertEqual(self.scan()['total'], 1)
        self.assertEqual(self.paths(), {'README_项目.md'})

    def test_generated_document_modified_by_user_becomes_visible_after_rescan(self):
        self.context.export(self.pid)
        self.assertEqual(self.scan()['total'], 0)
        target = self.project_root/'AGENTS.md'
        target.write_text('# 用户自建角色对白', encoding='utf-8')
        self.assertEqual(self.scan()['total'], 1)
        self.assertEqual(self.paths(), {'AGENTS.md'})
        target.write_text(ENTRY, encoding='utf-8')
        self.assertEqual(self.scan()['total'], 1, 'do not re-guess a released user-owned filename')

    def test_identical_bytes_in_replaced_file_do_not_inherit_generated_identity(self):
        self.context.export(self.pid)
        self.scan()
        target = self.project_root/'AGENTS.md'
        replacement = self.project_root/'replacement.tmp'
        replacement.write_bytes(target.read_bytes())
        os.replace(replacement, target)
        self.assertEqual(self.scan()['total'], 1)
        self.assertEqual(self.paths(), {'AGENTS.md'})

    def test_explicit_reference_import_can_promote_a_generated_file_to_user_content(self):
        self.context.export(self.pid)
        target = self.project_root/'AGENTS.md'
        source = self.store.register_source(self.pid, target, 'scripts')
        self.store.index_files(source, [target], restore_removed=True)
        self.scan()
        self.assertEqual(self.paths(), {'AGENTS.md'})
        self.assertEqual(self.scan()['total'], 1)

    def test_external_same_named_markdown_is_not_classified_as_management(self):
        self.context.export(self.pid)
        external = self.root/'AGENTS.md'
        external.write_text(ENTRY, encoding='utf-8')
        source = self.store.register_source(self.pid, external, 'scripts')
        self.store.index_files(source, [external])
        self.scan()
        items = self.store.list_items(self.pid)['items']
        self.assertEqual([x['path'] for x in items], [str(external)])

    def test_legacy_same_names_with_user_text_are_not_adopted(self):
        self.legacy()
        (self.project_root/'AGENTS.md').write_text('# 用户正文', encoding='utf-8')
        self.assertEqual(self.scan()['total'], 2)

    def test_legacy_template_pair_without_matching_export_provenance_remains_visible(self):
        self.legacy()
        with self.store.connection() as db:
            db.execute("UPDATE context_exports SET generated_at='different-export' WHERE project_id=?", (self.pid,))
        self.assertEqual(self.scan()['total'], 2)

    def test_legacy_catalogue_with_user_notes_is_preserved(self):
        rows = self.legacy()
        with self.store.connection() as db:
            db.execute('UPDATE items SET notes=? WHERE id=?', ('用户将这个文件当作创作记录', rows[0]['id']))
        self.assertEqual(self.scan()['total'], 2)
        self.assertEqual(self.store.get_item(rows[0]['id'])['notes'], '用户将这个文件当作创作记录')

    def test_legacy_catalogue_with_user_metadata_is_preserved(self):
        rows = self.legacy()
        self.store.update_item(rows[0]['id'], {'metadata': {'prompt': '用户提示词'}})
        self.assertEqual(self.scan()['total'], 2)
        self.assertEqual(self.store.get_item(rows[0]['id'])['metadata']['prompt'], '用户提示词')

    def test_legacy_catalogue_with_user_relations_is_preserved(self):
        rows = self.legacy()
        self.store.add_relation(rows[0]['id'], rows[1]['id'], '关联文档')
        self.assertEqual(self.scan()['total'], 2)
        self.assertEqual(len(self.store.get_item(rows[0]['id'], True)['relations']), 1)

    def test_legacy_catalogue_with_edit_history_remains_visible_after_body_is_restored(self):
        self.context.export(self.pid)
        self.scan()
        with self.store.connection() as db:
            iid = db.execute('SELECT id FROM items WHERE path=?', (str(self.project_root/'AGENTS.md'),)).fetchone()[0]
        original = self.store.read_content(iid)
        edited = self.store.save_content(iid, {'content': '# 用户正文', 'etag': original['etag']})
        self.store.save_content(iid, {'content': original['content'], 'etag': edited['etag']})
        self.legacy()
        self.assertEqual(self.scan()['total'], 2)
        self.assertEqual(len(self.store.get_item(iid, True)['versions']), 2)
        self.assertEqual(self.store.read_content(iid)['content'], original['content'])

    def test_pagination_counts_and_reopen_keep_only_creative_documents_in_default_list(self):
        self.context.export(self.pid)
        for index in range(5):
            self.store.create_item({'project_id':self.pid,'name':f'创作{index}','category':'scripts','content':'作品'})
        self.scan()
        self.store = Store(self.root/'data', self.root/'projects')
        result = self.store.list_items(self.pid, limit=2, offset=4)
        self.assertEqual(result['total'], 5)
        self.assertEqual(len(result['items']), 1)
        self.assertEqual(sum(row['count'] for row in result['categories']), 5)
        self.assertEqual(self.store.list_projects()[0]['counts']['documents'], 5)

    def test_recreated_entry_cannot_reclaim_a_released_user_filename(self):
        self.context.export(self.pid)
        target = self.project_root/'AGENTS.md'
        target.write_text('# 用户续作说明', encoding='utf-8')
        self.assertEqual(self.scan()['total'], 1)
        target.unlink()
        self.context.export(self.pid)
        self.assertEqual(self.scan()['total'], 1)

    def test_snapshot_rejects_non_regular_files_before_reading(self):
        from yingxu.project_management import snapshot
        import stat
        from types import SimpleNamespace
        with patch.object(Path, 'stat', return_value=SimpleNamespace(st_mode=stat.S_IFIFO)), \
                patch('os.open', side_effect=AssertionError('must not open FIFO')):
            self.assertIsNone(snapshot(self.project_root/'AGENTS.md'))

    def test_snapshot_accepts_consistent_handle_change_time_distinct_from_path_time(self):
        from types import SimpleNamespace
        from yingxu.project_management import snapshot
        path = self.project_root/'README_项目.md'
        original = os.fstat
        def handle_stat(fd):
            value = original(fd)
            fields = {name:getattr(value, name) for name in dir(value) if name.startswith('st_')}
            fields['st_ctime_ns'] += 1000000
            return SimpleNamespace(**fields)
        with patch('os.fstat', side_effect=handle_stat):
            result = snapshot(path)
        self.assertIsNotNone(result)
        self.assertEqual(result['raw'], path.read_bytes())

    def test_snapshot_rejects_change_during_read_and_replaced_path_identity(self):
        from types import SimpleNamespace
        from yingxu.project_management import snapshot
        path = self.project_root/'README_项目.md'
        original = os.fstat
        for target, field in ((2, 'st_ctime_ns'), (3, 'st_ino')):
            calls = []
            def changed_stat(fd):
                value = original(fd)
                calls.append(fd)
                fields = {name:getattr(value, name) for name in dir(value) if name.startswith('st_')}
                if len(calls) == target:
                    fields[field] += 1
                return SimpleNamespace(**fields)
            with self.subTest(target=target, field=field), patch('os.fstat', side_effect=changed_stat):
                self.assertIsNone(snapshot(path))

    def test_snapshot_rejects_hardlinked_generated_file(self):
        from yingxu.project_management import snapshot
        path = self.project_root/'README_项目.md'
        os.link(path, self.root/'second-name.md')
        self.assertIsNone(snapshot(path))

    def test_legacy_folder_import_record_prevents_adoption(self):
        self.legacy()
        with self.store.connection() as db:
            db.execute('CREATE TABLE IF NOT EXISTS project_folder_imports(project_id TEXT)')
            db.execute('INSERT INTO project_folder_imports(project_id) VALUES(?)', (self.pid,))
        self.assertEqual(self.scan()['total'], 2)

    def test_context_full_index_keeps_hidden_documents_and_item_ids(self):
        self.context.export(self.pid)
        self.scan()
        self.context.export(self.pid)
        entries = [json.loads(line) for line in (self.project_root/'.yingxu/files-index.jsonl').read_text().splitlines()]
        with self.store.connection() as db:
            ids = {r[0] for r in db.execute('SELECT id FROM items WHERE project_id=?', (self.pid,))}
        self.assertEqual({e['id'] for e in entries}, ids)
        self.assertEqual(len(ids), 2)

    def test_untitled_creation_and_xmind_document_counts_survive_merge(self):
        project = self.store.create_project('', untitled=True)
        self.assertEqual(project['name'], '未命名项目')
        path = self.project_root/'文本'/'合成导图.xmind'
        path.write_bytes(b'synthetic type-count fixture')
        self.scan()
        counts = next(p['counts'] for p in self.store.list_projects() if p['id'] == self.pid)
        self.assertEqual(counts['documents'], 1)


if __name__ == '__main__':
    unittest.main()
