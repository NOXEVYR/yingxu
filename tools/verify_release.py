"""Verify ZIP integrity and run only isolated synthetic HTTP checks on free ports."""
import argparse
import base64
import hashlib
from fractions import Fraction
import http.client
import json
import os
from pathlib import Path, PurePosixPath
import signal
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlencode
import zipfile
try:
    from .build_identity import read_identity, require_manifest_identity, require_native_identity
except ImportError:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from build_identity import read_identity, require_manifest_identity, require_native_identity


def request(port, method, path, data=None, token=None):
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
    headers = {}
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers['Content-Type'] = 'application/json'
    if token:
        headers['X-YingXu-Token'] = token
    try:
        connection.request(method, path, body=body, headers=headers)
        response = connection.getresponse()
        result = response.read()
        if response.status >= 400:
            raise RuntimeError(f'{method} {path} returned {response.status}')
        return json.loads(result)
    finally:
        connection.close()


def free_port():
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        return probe.getsockname()[1]


def data_identity(path):
    value = str(path.resolve()).rstrip('\\/').translate(str.maketrans('abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'))
    return hashlib.sha256(value.encode()).hexdigest()


def wait_health(port, process=None):
    for _ in range(80):
        try:
            health = request(port, 'GET', '/api/health')
            if health.get('app') == 'yingxu' and health.get('ok'):
                return health
        except (OSError, ValueError, RuntimeError):
            pass
        if process and process.poll() is not None:
            raise RuntimeError('Isolated service exited before health check')
        time.sleep(.1)
    raise RuntimeError('Isolated service health timeout')


def check_server(port, data, projects, restart=None, expected_identity=None, expected_program_root=None):
    expected_identity = expected_identity or read_identity(Path(__file__).resolve().parents[1])
    health = wait_health(port)
    assert health['version'] == expected_identity.version
    assert health['build_revision'] == expected_identity.build_revision
    assert health['program_id'] == data_identity(expected_program_root or Path(__file__).resolve().parents[1])
    expected = data_identity(data)
    assert health['instance_id'] == expected
    bootstrap = request(port, 'GET', '/api/bootstrap')
    assert bootstrap['build_revision'] == expected_identity.build_revision
    assert Path(bootstrap['data_root']) == data.resolve()
    assert Path(bootstrap['project_root']) == projects.resolve()
    assert request(port, 'GET', '/api/projects')['projects'] == []
    assert request(port, 'GET', '/api/skills')['skills'] == []
    token = bootstrap['token']
    assert bootstrap['settings']['appearance_theme'] == 'swiss'
    for theme in ('graphite','paper','pine','ocean','plum','swiss'):
        saved = request(port, 'PATCH', '/api/settings', {'appearance_theme': theme}, token)
        assert saved['appearance_theme'] == theme
        assert request(port, 'GET', '/api/settings')['appearance_theme'] == theme
    assert bootstrap['settings']['workspace_layout'] == 'focus'
    for layout in ('classic','focus'):
        saved = request(port, 'PATCH', '/api/settings', {'workspace_layout':layout}, token)
        assert saved['workspace_layout'] == layout
        assert request(port, 'GET', '/api/settings')['workspace_layout'] == layout
    # Only create a synthetic source beneath this verifier's temporary root.
    # The server's HOME/USERPROFILE is also redirected by the caller.
    sources = request(port, 'GET', '/api/skill-sources')
    assert sources['all_total'] == 0 and not sources['errors'] and not sources['truncated']
    assert {'yingxu','codex','claude','dsh','workbuddy','workbuddy_plugins','zcode','agents'} <= {s['id'] for s in sources['sources']}
    assert all(s['count'] == 0 for s in sources['sources'])
    skill_root = data.parent / (data.name + ' 合成技能来源')
    skill_path = skill_root / 'readonly-fixture' / 'SKILL.md'
    skill_path.parent.mkdir(parents=True)
    skill_path.write_bytes(b'\xef\xbb\xbf---\r\nname: release-source-probe\r\n---\r\nOriginal synthetic skill.\r\n')
    skill_sha = hashlib.sha256(skill_path.read_bytes()).hexdigest()
    added = request(port, 'POST', '/api/skill-sources', {'path': str(skill_root), 'label': '隔离只读技能'}, token)
    source = next(s for s in added['sources'] if s['custom'])
    assert source['path'] == str(skill_root) and source['enabled'] and source['readonly'] and source['count'] == 1
    source_id = source['id']
    query = '/api/skills?' + urlencode({'source': 'custom', 'source_id': source_id, 'q': 'release-source-probe'})
    listed = request(port, 'GET', query)
    assert listed['total'] == 1 and listed['all_total'] == 1
    skill = listed['skills'][0]
    assert source_id in skill['source_ids'] and skill['source_group'] == 'custom' and not skill['editable']
    detail = request(port, 'GET', '/api/skills/' + skill['id'])
    assert not detail['editable'] and 'Original synthetic skill.' in detail['content']
    try:
        request(port, 'PUT', '/api/skills/' + skill['id'], {'etag': detail['etag'], 'content': 'Must not overwrite'}, token)
    except RuntimeError as error:
        assert str(error).endswith('returned 403'), str(error)
    else:
        raise AssertionError('External skill source unexpectedly writable')
    assert hashlib.sha256(skill_path.read_bytes()).hexdigest() == skill_sha
    disabled = request(port, 'PATCH', '/api/skill-sources/' + source_id, {'enabled': False}, token)
    assert disabled['total'] == 0 and request(port, 'GET', query)['total'] == 0
    if restart is not None:
        restart()
        assert wait_health(port)['instance_id'] == expected
        token = request(port, 'GET', '/api/bootstrap')['token']
        persisted = request(port, 'GET', '/api/skill-sources')
        location = next(s for s in persisted['sources'] if s['id'] == source_id)
        assert location['status'] == 'disabled' and not location['enabled']
        assert request(port, 'GET', query)['total'] == 0
        assert hashlib.sha256(skill_path.read_bytes()).hexdigest() == skill_sha
    enabled = request(port, 'PATCH', '/api/skill-sources/' + source_id, {'enabled': True}, token)
    assert enabled['total'] == 1 and request(port, 'GET', query)['skills'][0]['id'] == skill['id']
    removed_source = request(port, 'DELETE', '/api/skill-sources/' + source_id, {}, token)
    assert removed_source['total'] == 0 and not any(s['id'] == source_id for s in removed_source['sources'])
    assert request(port, 'GET', '/api/skills')['skills'] == []
    assert hashlib.sha256(skill_path.read_bytes()).hexdigest() == skill_sha
    settings = request(port, 'GET', '/api/settings')
    assert settings['capture_enabled'] is True and settings['capture_hotkey'] == 'Ctrl+Alt+Shift+S'
    assert settings['capture_mode'] == 'annotate'
    assert request(port, 'PATCH', '/api/settings', {'capture_mode': 'quick'}, token)['capture_mode'] == 'quick'
    assert request(port, 'GET', '/api/settings')['capture_mode'] == 'quick'
    assert request(port, 'PATCH', '/api/settings', {'capture_mode': 'annotate'}, token)['capture_mode'] == 'annotate'
    assert bootstrap['capabilities']['resource_groups'] is True
    project = request(port, 'POST', '/api/projects', {'name': '公开包 隔离验收'}, token)
    assert Path(project['root']).is_relative_to(projects.resolve())
    for capability in ('skill_collections', 'incremental_handoff', 'automatic_updates'):
        assert bootstrap['capabilities'][capability] is True
    method = request(port, 'POST', '/api/skills',
                     {'name': '合成收藏验收', 'description': 'release fixture', 'content': '# Synthetic method'}, token)
    preview = request(port, 'POST', '/api/skill-collections/preview', {'skill_id': method['id']}, token)
    collection = request(port, 'POST', '/api/skill-collections/collect', {'token': preview['token']}, token)
    request(port, 'POST', '/api/skill-collections/classify',
            {'id': collection['id'], 'category': 'planning', 'tags': ['synthetic']}, token)
    request(port, 'POST', '/api/skill-collections/bind',
            {'id': collection['id'], 'project_id': project['id'], 'bound': True}, token)
    pinned = request(port, 'GET', '/api/skill-collections?project=' + project['id'])['collections'][0]
    assert pinned['pinned'] and pinned['bound_version'] == collection['version']
    payload = dict(project_id=project['id'], client_id='synthetic-client', conversation_id='release-check',
                   task='First task', asset_ids=[])
    first = request(port, 'POST', '/api/handoffs', payload, token)
    assert first['mode'] == 'full'
    unsent = request(port, 'POST', '/api/handoffs', payload | {'task': 'Not handed off'}, token)
    assert unsent['mode'] == 'full'
    request(port, 'POST', '/api/handoffs/acknowledge', {'snapshot_id': first['snapshot_id']}, token)
    delta = request(port, 'POST', '/api/handoffs', payload | {'task': 'Continue'}, token)
    assert delta['mode'] == 'delta' and delta['base_snapshot_id'] == first['snapshot_id']
    exported = request(port, 'POST', '/api/skill-collections/export', {'project_id': project['id']}, token)
    assert Path(exported['path']).is_relative_to(data.resolve())
    assert request(port, 'POST', '/api/skill-collections/export', {'project_id': project['id']}, token)['path'] == exported['path']
    assert settings['automatic_update_check'] is True and settings['automatic_update_download'] is True
    request(port, 'GET', '/api/updates/automatic/status', token=token)
    renamed = request(port, 'PATCH', '/api/projects/' + project['id'], {'name': '项目改名验收'}, token)
    assert renamed['name'] == '项目改名验收' and renamed['root'] == project['root']
    # Exercise persisted classification moves through the packaged HTTP API.
    parent = request(port, 'POST', '/api/project-folders', {'name': '1111'}, token)
    branch = request(port, 'POST', '/api/project-folders', {'name': '222'}, token)
    leaf = request(port, 'POST', '/api/project-folders', {'name': '下级', 'parent_id': branch['id']}, token)
    request(port, 'PATCH', '/api/project-library/' + project['id'], {'folder_id': branch['id']}, token)
    library_before = request(port, 'GET', '/api/project-library')
    moved_branch = request(port, 'PATCH', '/api/project-folders/' + branch['id'], {'parent_id': parent['id']}, token)
    assert moved_branch['parent_id'] == parent['id'] and moved_branch['name'] == '222'
    library_after = request(port, 'GET', '/api/project-library')
    assert library_after['projects'] == library_before['projects']
    assert next(f for f in library_after['folders'] if f['id'] == leaf['id'])['parent_id'] == branch['id']
    moved_branch = request(port, 'PATCH', '/api/project-folders/' + branch['id'], {'parent_id': None}, token)
    assert moved_branch['parent_id'] is None
    assert request(port, 'GET', '/api/project-library')['projects'] == library_before['projects']
    external_path = projects.parent / '外部编辑验收.md'
    original_external = b'\xef\xbb\xbf# External\r\nOriginal\r\n'
    external_path.write_bytes(original_external)
    external = request(port, 'POST', '/api/external-open', {'paths': [str(external_path)]}, token)['entries'][0]
    detail = request(port, 'GET', '/api/external/' + external['id'])
    assert detail['content']['editable']
    saved = request(port, 'POST', '/api/external/' + external['id'] + '/content',
                    {'etag': detail['content']['etag'], 'content': '# External\nEdited\n'}, token)
    assert saved['content']['content'] == '# External\r\nEdited\r\n'
    assert external_path.read_bytes() == b'\xef\xbb\xbf# External\r\nEdited\r\n'
    backups = list((data / 'external-versions').glob('*/*.md'))
    assert backups and any(p.read_bytes() == original_external for p in backups)
    assert len(request(port, 'GET', '/api/projects')['projects']) == 1
    folder = request(port, 'POST', '/api/folders', {'project_id': project['id'], 'category': 'characters', 'name': '第 1 集'}, token)
    item = request(port, 'POST', '/api/items', {'project_id': project['id'], 'category': 'characters', 'folder_id': folder['id'], 'name': '角色 测试', 'content': '# 合成角色\n不包含用户数据。'}, token)
    assert item['folder_id'] == folder['id']
    assert Path(item['path']).is_file()
    companion = request(port, 'POST', '/api/items', {'project_id': project['id'], 'category': 'scripts',
                        'name': '分组合成笔记', 'content': '素材组不会搬动原文件。'}, token)
    originals = {value['id']: (Path(value['path']), Path(value['path']).read_bytes(), value['category'], value['folder_id'])
                 for value in (item, companion)}
    group = request(port, 'POST', '/api/resource-groups', {'project_id': project['id'], 'item_ids': list(originals)}, token)
    assert group['member_ids'] == list(originals) and group['count'] == 2 and group['revision'] == 1
    listed = request(port, 'GET', '/api/resource-groups?' + urlencode({'project': project['id']}))
    assert listed['total'] == 1 and listed['groups'][0]['id'] == group['id']
    extra = [request(port, 'POST', '/api/items', {'project_id': project['id'], 'name': '转移验收' + str(n),
             'content': '合成素材'}, token) for n in range(2)]
    for value in extra:
        originals[value['id']] = (Path(value['path']), Path(value['path']).read_bytes(), value['category'], value['folder_id'])
    target = request(port, 'POST', '/api/resource-groups', {'project_id': project['id'], 'item_ids': [i['id'] for i in extra]}, token)
    moved = request(port, 'POST', '/api/resource-groups/' + group['id'] + '/transfer',
                    {'ids': [item['id']], 'revision': group['revision'], 'target_group_id': target['id'], 'target_revision': target['revision']}, token)
    assert moved['source']['member_ids'] == [companion['id']]
    assert moved['target']['member_ids'] == [i['id'] for i in extra] + [item['id']]
    assert moved['source']['revision'] == 2 and moved['target']['revision'] == 2
    removed = request(port, 'POST', '/api/resource-groups/' + target['id'] + '/transfer',
                      {'ids': [item['id']], 'revision': 2, 'target_group_id': None}, token)
    assert removed['target'] is None and removed['source']['member_ids'] == [i['id'] for i in extra]
    assert request(port, 'DELETE', '/api/resource-groups/' + target['id'], {'revision': removed['source']['revision']}, token)['dissolved']
    dissolved = request(port, 'DELETE', '/api/resource-groups/' + group['id'], {'revision': moved['source']['revision']}, token)
    assert dissolved['dissolved'] is True
    assert request(port, 'GET', '/api/resource-groups?' + urlencode({'project': project['id']}))['total'] == 0
    for item_id, (original_path, original_bytes, category, folder_id) in originals.items():
        after = request(port, 'GET', '/api/items/' + item_id)
        assert Path(after['path']) == original_path and original_path.read_bytes() == original_bytes
        assert after['category'] == category and after['folder_id'] == folder_id
    request(port, 'PATCH', '/api/items/' + item['id'], {'tags': ['原标签甲']}, token)
    request(port, 'PATCH', '/api/items/' + companion['id'], {'tags': ['原标签乙']}, token)
    batch = request(port, 'POST', '/api/items/batch-properties',
                    {'project_id': project['id'], 'ids': [item['id'], companion['id']], 'tags_add': ['共同标签', '共同标签'], 'status': '已完成'}, token)
    assert [value['id'] for value in batch['items']] == [item['id'], companion['id']]
    assert [value['tags'] for value in batch['items']] == [['原标签甲', '共同标签'], ['原标签乙', '共同标签']]
    assert all(value['status'] == '已完成' for value in batch['items'])
    for original_path, original_bytes, _, _ in originals.values():
        assert original_path.read_bytes() == original_bytes
    second = request(port, 'POST', '/api/projects', {'name': '另一合成项目'}, token)
    second_item = request(port, 'POST', '/api/items', {'project_id': second['id'], 'category': 'scripts', 'name': '搜索文稿', 'content': '# 合成文稿\n跨项目验收令牌'}, token)
    mind = request(port, 'POST', '/api/items', {'project_id': second['id'], 'category': 'scripts',
                   'name': '思维导图验收', 'format': 'xmind'}, token)
    assert mind['kind'] == 'xmind' and Path(mind['path']).suffix == '.xmind'
    original_mind = Path(mind['path']).read_bytes()
    mind_content = request(port, 'GET', '/api/content/' + mind['id'])
    mind_model = json.loads(mind_content['content'])
    mind_model[0]['rootTopic']['children'] = {'attached': [{'id': 'synthetic-child', 'title': '包内中文分支'}]}
    mind_saved = request(port, 'PUT', '/api/content/' + mind['id'],
                         {'etag': mind_content['etag'], 'content': json.dumps(mind_model, ensure_ascii=False)}, token)
    assert json.loads(mind_saved['content']) == mind_model
    assert any(path.read_bytes() == original_mind for path in (data / 'versions').rglob('*.xmind'))
    with zipfile.ZipFile(mind['path']) as mind_zip:
        assert mind_zip.testzip() is None and 'content.json' in mind_zip.namelist()
    search = request(port, 'GET', '/api/search?' + urlencode({'q': '跨项目验收令牌', 'limit': 20}))
    assert any(result['type'] == 'item' and result['id'] == second_item['id'] and result['project_id'] == second['id'] for result in search['results'])
    # Exercise the new routes from the extracted package without modifying notes.
    file_link = request(port, 'GET', '/api/markdown-assets/file-link?' + urlencode({
        'note': item['id'], 'item': companion['id']}))
    assert file_link['item_id'] == companion['id']
    destination = file_link['relative_path'] + '#yx-item=' + companion['id']
    assert file_link['markdown'].startswith('[') and destination in file_link['markdown']
    for relative in (destination, file_link['relative_path']):
        resolved = request(port, 'GET', '/api/markdown-assets/resolve-file?' + urlencode({
            'note': item['id'], 'path': relative}))
        assert resolved['id'] == companion['id'] and resolved['project_id'] == project['id']
        assert set(resolved) == {'id', 'project_id', 'name', 'kind'}
    assert bootstrap['capabilities']['maintenance'] is True
    # Explicitly deselect both ranges: even a populated synthetic history has
    # zero candidates. This verifies execution wiring without deleting files.
    maintenance = request(port, 'POST', '/api/maintenance/preview',
                          {'include_cache': False, 'include_versions': False}, token)
    assert maintenance['token'] and not maintenance['truncated']
    assert maintenance['reclaimable_files'] == 0 and maintenance['reclaimable_bytes'] == 0
    assert all(group['reclaimable_files'] == 0 for group in maintenance['groups'])
    cleaned = request(port, 'POST', '/api/maintenance/cleanup', {'token': maintenance['token']}, token)
    assert cleaned['removed_files'] == 0 and cleaned['removed_bytes'] == 0
    assert cleaned['skipped_files'] == 0 and cleaned['warnings'] == []
    for original_path, original_bytes, _, _ in originals.values():
        assert original_path.read_bytes() == original_bytes
    assert external_path.read_bytes() == b'\xef\xbb\xbf# External\r\nEdited\r\n'
    assert all(path.is_file() for path in backups)
    with socket.socket() as connection:
        connection.connect(('127.0.0.1', port))
    check_collaboration(port, project, token)
    return ['health version and data identity', 'configured data/projects roots', 'empty projects and SKILL library',
            'SKILL source registry lists bounded local locations and empty counts',
            'XMind create, edit, exact backup and standard final archive through packaged HTTP service',
            'custom source registration and source_id/query filters expose read-only synthetic skill',
            'custom source disable/re-enable/remove preserves skill ID and original file SHA-256',
            'collected SKILL classification, immutable project version and idempotent shared directory export',
            'per-conversation full/delta handoff advances only after explicit acknowledgement',
            'automatic update capabilities, defaults and authenticated local status without external network',
            'Chinese project/folder/document creation', 'capture settings default to enabled, Ctrl+Alt+Shift+S and annotate; quick/annotate modes persist',
            'cross-category group create/list/atomic transfer/remove/dissolve preserves file paths, bytes and categories',
            'batch tags append without replacing individual tags and batch status preserves original file bytes',
            'global search finds indexed document content across projects',
            'project Markdown file-link and stable/plain resolve routes preserve original notes',
            'maintenance preview and zero-candidate cleanup preserve originals and history',
            'project rename preserves project root',
            'project classification subtree moves and returns to root without changing project records',
            'external Markdown saves original path with BOM/newlines, backup and no project import',
            'AI task creation retry, frozen round, indexed receipt, review and explicit completion in packaged service']


def check_collaboration(port, project, token):
    body = {'project_id': project['id'], 'title': '隔离 AI 成果验收', 'kind': 'skill_test',
            'goal': '仅核对合成报告', 'acceptance': ['人工审核报告'], 'idempotency_key': 'release-task-probe'}
    task = request(port, 'POST', '/api/ai-tasks', body, token)
    assert request(port, 'POST', '/api/ai-tasks', body, token)['id'] == task['id']
    run = request(port, 'POST', '/api/ai-tasks/' + task['id'] + '/runs',
                  {'expected_revision': task['revision'], 'client_id': 'release-verifier',
                   'conversation_id': 'synthetic-only', 'input_item_ids': [], 'skill_pins': []}, token)
    prefix = '/api/ai-tasks/' + task['id'] + '/runs/' + run['id']
    report = Path(run['directories']['generated']['path']) / '合成报告.txt'
    report.write_text('Synthetic report; no AI execution or media acceptance.', encoding='utf-8')
    candidates = request(port, 'GET', prefix + '/candidates', token=token)
    assert any(row['relative_path'] == report.name for row in candidates['files'])
    receipt_body = {'idempotency_key': 'release-receipt-probe', 'files': [{'relative_path': report.name}]}
    receipt = request(port, 'POST', prefix + '/receive', receipt_body, token)
    assert receipt['state'] == 'completed'
    assert request(port, 'POST', prefix + '/receive', receipt_body, token)['id'] == receipt['id']
    current = request(port, 'GET', '/api/ai-tasks/' + task['id'], token=token)
    artifact = current['artifacts'][0]
    request(port, 'PATCH', '/api/ai-tasks/' + task['id'] + '/artifacts/' + artifact['id'] + '/review',
            {'expected_revision': artifact['revision'], 'decision': 'accepted', 'notes': '合成验收'}, token)
    current = request(port, 'GET', '/api/ai-tasks/' + task['id'], token=token)
    completed = request(port, 'POST', '/api/ai-tasks/' + task['id'] + '/complete',
                        {'expected_revision': current['revision'], 'confirmed': True}, token)
    assert completed['status'] == '已完成'


def check_media(port, root, base, interpreter, environment):
    fixture = base / '合成媒体'
    fixture.mkdir()
    png, video = fixture / '图片.png', fixture / '视频.mp4'
    code = 'from PIL import Image;import sys;Image.new("RGB",(960,540),(64,128,192)).save(sys.argv[1])'
    subprocess.run([interpreter, '-B', '-c', code, str(png)], env=environment, check=True)
    ffmpeg = root / 'runtime/ffmpeg/bin/ffmpeg.exe'
    subprocess.run([str(ffmpeg), '-nostdin', '-hide_banner', '-loglevel', 'error', '-filter_threads', '1', '-filter_complex_threads', '1', '-threads', '1', '-loop', '1', '-i', str(png),
                    '-t', '1', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', str(video)],
                   env=environment, capture_output=True, check=True, timeout=30)
    bootstrap = request(port, 'GET', '/api/bootstrap')
    assert bootstrap['capabilities']['image_thumbnails'] and bootstrap['capabilities']['ffmpeg']
    token = bootstrap['token']
    project = request(port, 'POST', '/api/projects', {'name': '媒体隔离验收'}, token)
    job = request(port, 'POST', '/api/import', {'project_id': project['id'], 'paths': [str(fixture)]}, token)
    for _ in range(100):
        status = request(port, 'GET', '/api/jobs/' + job['job_id'])
        if status['state'] in ('done', 'error'):
            break
        time.sleep(.1)
    assert status['state'] == 'done' and not status['errors']
    items = request(port, 'GET', '/api/items?project=' + project['id'])['items']
    media = [x for x in items if x['kind'] in ('image', 'video')]
    assert {x['kind'] for x in media} == {'image', 'video'}
    for item in media:
        if item['kind'] == 'image':
            assert item['metadata']['width'] == 960 and item['metadata']['height'] == 540
        for _ in range(100):
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
            try:
                connection.request('GET', '/api/thumbnail/' + item['id'])
                response = connection.getresponse()
                raw = response.read()
                if response.status == 200:
                    assert raw.startswith(b'\xff\xd8') and len(raw) > 100
                    break
                assert response.status == 202
            finally:
                connection.close()
            time.sleep(.1)
        else:
            raise AssertionError('Bundled thumbnail timed out')
    # Upload a project-owned PNG. The media fixture above is an external source
    # and deliberately cannot be used as a Markdown attachment.
    png_bytes = png.read_bytes()
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
    try:
        connection.request('POST', '/api/upload?' + urlencode({'project': project['id'], 'category': 'references', 'name': '截图验收.png'}),
                           body=png_bytes, headers={'Content-Type': 'image/png', 'X-YingXu-Token': token})
        response = connection.getresponse()
        uploaded = json.loads(response.read())
        assert response.status == 201
    finally:
        connection.close()
    assert Path(uploaded['path']).is_relative_to(Path(project['root']))
    note = request(port, 'POST', '/api/items', {'project_id': project['id'], 'category': 'scripts',
                   'name': '截图附件笔记', 'content': '# 附件验收\n正文保持不变。'}, token)
    note_bytes = Path(note['path']).read_bytes()
    link = request(port, 'GET', '/api/markdown-assets/link?' + urlencode({'note': note['id'], 'image': uploaded['id']}))
    assert link['markdown'].startswith('![') and link['relative_path'] in link['markdown']
    assert link['preview_url'].startswith('/api/markdown-assets/image?')
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
    try:
        connection.request('GET', link['preview_url'])
        response = connection.getresponse()
        assert response.status == 200 and response.getheader('Content-Type') == 'image/png'
        assert response.read() == png_bytes
    finally:
        connection.close()
    assert Path(note['path']).read_bytes() == note_bytes
    return ['bundled Pillow image metadata and JPEG thumbnail', 'bundled FFmpeg H.264 generation and video thumbnail without PATH',
            'project PNG upload and Markdown link/image routes preserve exact image bytes and original note']


def check_video_frames(port, root, base, data, environment):
    """Exercise the extracted bundle's real tools and HTTP frame/export routes."""
    tools = root / 'runtime/ffmpeg/bin'
    ffmpeg, ffprobe = tools / 'ffmpeg.exe', tools / 'ffprobe.exe'
    assert ffmpeg.is_file() and ffprobe.is_file()
    source = base / '逐帧 中文 空间.mp4'
    subprocess.run([str(ffmpeg), '-nostdin', '-v', 'error', '-filter_threads', '1', '-filter_complex_threads', '1', '-threads', '1', '-f', 'lavfi', '-i',
                    'testsrc2=size=160x90:rate=24:duration=2', '-c:v', 'libx264',
                    '-threads', '1', '-pix_fmt', 'yuv420p', str(source)],
                   env=environment, check=True, capture_output=True, timeout=30)
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
    token = request(port, 'GET', '/api/bootstrap')['token']
    capability = request(port, 'GET', '/api/video/frames/capability')
    assert capability['available'], capability
    item = request(port, 'POST', '/api/external-open', {'paths': [str(source)]}, token)['entries'][0]
    prefix = '/api/video/frames/'

    def wait(job_id, terminal):
        deadline = time.monotonic() + 45
        while time.monotonic() < deadline:
            state = request(port, 'GET', prefix + 'jobs/' + job_id)
            if state['state'] not in ('queued', 'running', 'cancelling'):
                assert state['state'] == terminal, state
                return state
            time.sleep(.05)
        raise AssertionError('Packaged frame operation timed out')

    def binary(route):
        connection = http.client.HTTPConnection('127.0.0.1', port, timeout=10)
        try:
            connection.request('GET', route)
            response = connection.getresponse()
            assert response.status == 200, (route, response.status)
            raw = response.read(64 * 1024 * 1024)
            assert not response.read(1), 'Oversized synthetic frame response'
            return raw
        finally:
            connection.close()

    start = {'source': 'external', 'id': item['id']}
    sid = request(port, 'POST', prefix + 'index', start, token)['id']
    index = wait(sid, 'ready')
    assert index['count'] == index['verified_frames'] == 48, index
    for ordinal in (0, 24, 25, 47):
        jid = request(port, 'POST', prefix + 'index/' + sid + '/frame', {'ordinal': ordinal}, token)['id']
        frame = wait(jid, 'done')
        assert frame['ordinal'] == ordinal and frame['source_sha256'] == source_hash
        assert binary(frame['image_url']).startswith(b'\x89PNG\r\n\x1a\n')
    eid = request(port, 'POST', prefix + 'index/' + sid + '/export',
                  {'first': 3, 'last': 7, 'audio': 'none'}, token)['id']
    exported = wait(eid, 'done')
    manifest = json.loads(binary(exported['manifest_url']))
    assert manifest['count'] == exported['count'] == 5
    assert manifest['audio'] == 'none'
    output = base / ('严格源帧.' + exported['format'])
    output.write_bytes(binary(exported['download_url']))
    probe = json.loads(subprocess.check_output([str(ffprobe), '-v', 'error', '-show_streams',
                       '-show_frames', '-of', 'json', str(output)], env=environment, timeout=30))
    assert len(probe['streams']) == 1 and probe['streams'][0]['codec_name'] == 'ffv1'
    tb = Fraction(probe['streams'][0]['time_base'])
    assert [int(frame['pts']) * tb for frame in probe['frames']] == [Fraction(n, 24) for n in range(5)]

    def pixels(path):
        return subprocess.check_output([str(ffmpeg), '-v', 'error', '-filter_threads', '1', '-filter_complex_threads', '1', '-threads', '1', '-i', str(path), '-map', '0:v:0',
            '-an', '-vf', 'format=rgb24', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-threads', '1', 'pipe:1'],
            env=environment, timeout=30)

    frame_bytes = 160 * 90 * 3
    assert pixels(output) == pixels(source)[3 * frame_bytes:8 * frame_bytes]
    request(port, 'POST', prefix + 'index/' + sid + '/cancel', {}, token)
    wait(sid, 'cancelled')
    assert not (data / 'video-frames' / sid).exists()
    sid = request(port, 'POST', prefix + 'index', start, token)['id']
    request(port, 'POST', prefix + 'index/' + sid + '/cancel', {}, token)
    wait(sid, 'cancelled')
    assert not (data / 'video-frames' / sid).exists()
    assert hashlib.sha256(source.read_bytes()).hexdigest() == source_hash
    moved = source.with_suffix('.released.mp4')
    source.rename(moved)
    moved.rename(source)
    return ['packaged locked FFmpeg/ffprobe frame capability without PATH',
            'real 48-frame index, first/middle/adjacent/last PNG extraction using Chinese paths',
            'inclusive five-frame FFV1 export independently matches source RGB pixels and rational PTS',
            'ready-index and immediate new-index cancellation release cache and source file handles']


def check_static_formats(port, base):
    token = request(port, 'GET', '/api/bootstrap')['token']
    samples = {
        'safe.svg': b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><defs><filter id="s"><feDropShadow stdDeviation="2"/></filter></defs><rect filter="url(#s)" width="40" height="30" fill="#567456" stroke-dasharray="16 8"/></svg>',
        'safe.html': b'<h1>Heading</h1><table><tr><td>Cell</td></tr></table><script>window.BAD=1</script>',
    }
    for name, raw in samples.items():
        path = base / name
        path.write_bytes(raw)
        opened = request(port, 'POST', '/api/external-open', {'paths': [str(path)]}, token)['entries'][0]
        content = request(port, 'GET', opened['content_url'])['content']
        assert content['editable'] is False
        connection = http.client.HTTPConnection('127.0.0.1', port, timeout=5)
        try:
            connection.request('GET', opened['media_url'])
            response = connection.getresponse()
            media = response.read()
            assert response.status == 200 and response.getheader('X-Content-Type-Options') == 'nosniff'
            if name.endswith('.svg'):
                assert media == base64.b64decode(content['preview_url'].split(',', 1)[1])
                assert 'sandbox' in response.getheader('Content-Security-Policy')
                assert b'<rect' in media and b'<filter' not in media
                assert '滤镜' in content['notice'] and '实线' in content['notice']
            else:
                assert content['content'] == raw.decode() and '<table>' in content['preview_html']
                assert '<script' not in content['preview_html'] and 'window.BAD' not in content['preview_html']
                assert media == raw and response.getheader('Content-Type').startswith('text/plain')
                assert response.getheader('Content-Disposition') == 'attachment'
        finally:
            connection.close()
        assert path.read_bytes() == raw
    return ['bundled SVG sanitizer and isolated HTML static/source routes preserve original files']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    args = parser.parse_args()
    checked = []
    with tempfile.TemporaryDirectory(prefix='yingxu-解压验收 空间-') as temporary:
        base = Path(temporary).resolve()
        with zipfile.ZipFile(args.archive) as archive:
            assert archive.testzip() is None
            names = archive.namelist()
            assert len(names) == len(set(names))
            for name in names:
                path = PurePosixPath(name)
                assert path.parts[0] == 'YingXu' and '..' not in path.parts and not path.is_absolute() and '\\' not in name
            manifest_raw = archive.read('YingXu/RELEASE_MANIFEST.json')
            manifest = json.loads(manifest_raw)
            external_path = args.archive.with_name(f"YingXu-v{manifest['version']}-manifest.json")
            if external_path.is_file():
                external = json.loads(external_path.read_text(encoding='utf-8'))
                assert external['file'] == args.archive.name
                assert external['bytes'] == args.archive.stat().st_size
                assert external['sha256'] == hashlib.sha256(args.archive.read_bytes()).hexdigest()
                if 'release_manifest_sha256' in external:
                    assert external['release_manifest_sha256'] == hashlib.sha256(manifest_raw).hexdigest()
                    checked.append('external manifest binds exact internal manifest for incremental updates')
            if manifest.get('icon_revision'):
                assert manifest['icon_revision'] == 'viewfinder-v1'
                assert hashlib.sha256(archive.read('YingXu/desktop/brand.ico')).hexdigest() == manifest['icon_sha256']
                checked.append('viewfinder icon revision and packaged icon SHA-256')
            for member in manifest['files']:
                raw = archive.read('YingXu/' + member['path'])
                assert len(raw) == member['bytes'] and hashlib.sha256(raw).hexdigest() == member['sha256']
            assert len(names) == len(manifest['files']) + 1
            archive.extractall(base)
        checked += ['ZIP CRC and duplicate/path checks', 'all members match SHA-256 manifest', 'single YingXu root']
        root = base / 'YingXu'
        identity = read_identity(root)
        require_manifest_identity(manifest, identity)
        require_native_identity(root / 'YingXu.exe', identity)
        checked.append('release version and build match literal application source identity')
        editor = json.loads((root / 'frontend/live-markdown.manifest.json').read_text(encoding='utf-8'))
        editor_bytes = (root / 'frontend/live-markdown.js').read_bytes()
        assert editor['file'] == 'live-markdown.js'
        assert len(editor_bytes) == editor['bytes']
        assert hashlib.sha256(editor_bytes).hexdigest() == editor['sha256']
        assert editor['dependencies'] and (root / 'frontend/live-markdown.LICENSE.txt').stat().st_size > 0
        assert (root / 'frontend/live-markdown.css').is_file()
        assert (root / 'frontend/global-search.js').is_file() and (root / 'frontend/global-search.css').is_file()
        for relative in ('docs/skill-workflow.md', 'frontend/workflow-library.js', 'frontend/workflow-library.css',
                         'docs/ai-collaboration.md', 'frontend/ai-collaboration.js', 'frontend/ai-collaboration.css',
                         'frontend/workbench-layout.css', 'yingxu/ai_tasks.py', 'yingxu/ai_receipts.py',
                         'frontend/automatic-updates.js', 'yingxu/automatic_updates.py',
                         'yingxu/skill_collections.py', 'yingxu/handoffs.py',
                         'frontend/capture.js', 'frontend/resource-groups.js', 'frontend/resource-groups.css',
                         'yingxu/markdown_assets.py', 'yingxu/resource_groups.py', 'yingxu/skill_sources.py',
                         'frontend/docx-editor.js', 'frontend/docx-editor.css',
                         'frontend/html-preview.js', 'frontend/html-preview.css', 'frontend/svg-preview.css',
                         'yingxu/svg_preview.py', 'yingxu/svg_content.py',
                         'yingxu/html_preview.py', 'yingxu/html_content.py'):
            assert (root / relative).is_file()
        assert not any('node_modules' in PurePosixPath(name).parts for name in names)
        checked.append('offline Markdown bundle SHA-256, stylesheet and licenses; no Node runtime')
        for relative in ('frontend/document-search.js','frontend/document-search.css','frontend/document-links.js','yingxu/maintenance.py'):
            assert (root / relative).is_file()
        canvas_root = root / 'frontend/canvas'
        canvas_manifest = json.loads((canvas_root / 'manifest.json').read_text(encoding='utf-8'))
        expected_canvas = {'manifest.json'}
        for member in canvas_manifest['files']:
            relative = PurePosixPath(member['path'])
            assert not relative.is_absolute() and '..' not in relative.parts
            asset = canvas_root / relative
            data_bytes = asset.read_bytes()
            assert len(data_bytes) == member['bytes']
            assert hashlib.sha256(data_bytes).hexdigest() == member['sha256']
            expected_canvas.add(relative.as_posix())
        assert expected_canvas == {file.relative_to(canvas_root).as_posix() for file in canvas_root.rglob('*') if file.is_file()}
        assert (canvas_root / 'local-assets.js').is_file()
        checked.append('all local canvas assets and fonts match SHA-256 manifest with no obsolete chunks')
        environment = os.environ.copy()
        environment.update(USERPROFILE=str(base / '空白用户'), HOME=str(base / '空白用户'), LOCALAPPDATA=str(base / 'Local'),
                           APPDATA=str(base / 'Roaming'), YINGXU_DATA_DIR=str(base / '数据 覆盖'),
                           YINGXU_PROJECTS_DIR=str(base / '项目 覆盖'), PYTHONUTF8='1', PYTHONDONTWRITEBYTECODE='1')
        environment.pop('YINGXU_RESUME_SESSION_TOKEN', None)
        environment.pop('YINGXU_PYTHON', None)
        environment.update(PATH=str(Path(os.environ['WINDIR']) / 'System32'),
                           PYTHONPATH=str(base / 'not-installed'), PYTHONHOME=str(base / 'not-installed'))
        interpreter = str(root / 'runtime/python.exe')
        assert Path(interpreter).is_file() and manifest['python_bundled']
        probe = subprocess.run([interpreter, '-B', '-c',
            'import sys,json,PIL,sqlite3;print(json.dumps(dict(executable=sys.executable,paths=sys.path,pillow=PIL.__version__)))'],
            env=environment, cwd=base, capture_output=True, check=True, text=True, encoding='utf-8')
        runtime = json.loads(probe.stdout)
        assert Path(runtime['executable']) == Path(interpreter)
        assert all(Path(p).is_relative_to(root) for p in runtime['paths'])
        checked.append('bundled Python/Pillow isolated from PATH, PYTHONHOME and user site-packages')
        data, projects = Path(environment['YINGXU_DATA_DIR']), Path(environment['YINGXU_PROJECTS_DIR'])
        port = free_port()
        pid = None
        try:
            result = subprocess.run([interpreter, '-B', str(root / 'launcher.pyw'), '--no-browser', '--no-dialog', '--port', str(port)],
                                    cwd=root, env=environment, capture_output=True, timeout=35)
            if result.returncode:
                raise RuntimeError('Isolated launcher failed: ' + result.stderr.decode('utf-8', errors='replace'))
            pid_record = json.loads((data / 'server.pid.json').read_text(encoding='utf-8'))
            assert Path(pid_record['root']) == root and pid_record['port'] == port
            pid = pid_record['pid']
            checked += check_server(port, data, projects, expected_identity=identity, expected_program_root=root)
            checked += check_media(port, root, base, interpreter, environment)
            checked += check_video_frames(port, root, base, data, environment)
            checked += check_static_formats(port, base)
            second = subprocess.run([interpreter, '-B', str(root / 'launcher.pyw'), '--no-browser', '--no-dialog', '--port', str(port)],
                                    cwd=root, env=environment, capture_output=True, timeout=10)
            assert second.returncode == 0 and json.loads(second.stdout)['status'] == 'reused'
            checked.append('launcher cold start and exact-data service reuse')
            foreign = dict(environment, YINGXU_DATA_DIR=str(base / '另一数据目录'))
            rejected = subprocess.run([interpreter, '-B', str(root / 'launcher.pyw'), '--no-browser', '--no-dialog', '--port', str(port)],
                                      cwd=root, env=foreign, capture_output=True, timeout=10)
            assert rejected.returncode == 1
            assert not (Path(foreign['YINGXU_DATA_DIR']) / 'yingxu.sqlite3').exists()
            assert wait_health(port)['instance_id'] == data_identity(data)
            checked.append('different data directory refuses occupied service without stopping it')
        finally:
            if pid:
                os.kill(pid, signal.SIGTERM)
                time.sleep(.3)
        data, projects = base / '命令行 数据', base / '命令行 项目'
        port = free_port()
        with (base / 'test.log').open('wb') as log:
            process = subprocess.Popen([interpreter, '-S', '-B', str(root / 'server.py'), '--port', str(port), '--data', str(data), '--projects-root', str(projects)],
                                       cwd=root, env=environment, stdout=log, stderr=log, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            try:
                wait_health(port, process)
                def restart_cli():
                    nonlocal process
                    process.terminate()
                    process.wait(timeout=10)
                    process = subprocess.Popen([interpreter, '-S', '-B', str(root / 'server.py'), '--port', str(port), '--data', str(data), '--projects-root', str(projects)],
                                               cwd=root, env=environment, stdout=log, stderr=log, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
                    wait_health(port, process)
                check_server(port, data, projects, restart=restart_cli, expected_identity=identity, expected_program_root=root)
                checked.append('custom SKILL source disabled configuration and skill ID survive real isolated server restart without changing original SHA-256')
                checked.append('CLI path overrides with isolated bundled interpreter')
            finally:
                process.terminate()
                process.wait(timeout=10)
    print(json.dumps({'ok': True, 'archive': args.archive.name, 'checks': checked, 'private_data_used': False,
                      'source_commit': manifest.get('source_commit',''), 'icon_revision': manifest.get('icon_revision'),
                      'icon_sha256': manifest.get('icon_sha256')}, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
