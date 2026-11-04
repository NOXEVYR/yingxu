"""Human production ledger; catalogue IDs only, immutable reviews and event history.

Elapsed phase intervals are wall-clock time, never hours worked. No files are
copied or edited by this service and no historical staffing data is inferred.
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import math
import os
import re
import sys

from .ai_tasks import MAX_FILE_BYTES, fields, hash_file, stamp, text
from .store import STATUSES, UserError, now, uid

MAX_TASKS = 500
TIME_NOTICE = '时间为有记录的状态区间墙钟时长，不是实际工时；未知数据不补零，不作人员排名。'
TASK_FIELDS = ('title', 'scope', 'episode', 'episode_number', 'folder_id', 'assignee',
               'assigned_at', 'due_at', 'difficulty', 'duration_seconds', 'status')


def timestamp(value, label):
    if value in (None, ''):
        return None
    if not isinstance(value, str) or len(value) > 50:
        raise UserError(label + '格式无效。')
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
        if parsed.tzinfo is None:
            raise ValueError()
        return parsed.astimezone(timezone.utc).isoformat(timespec='milliseconds')
    except (ValueError, OverflowError):
        raise UserError(label + '须为含时区的日期时间。') from None


def seconds(value, label='片长', *, maximum=86400):
    if value is None or value == '':
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 <= value <= maximum:
        raise UserError(label + '必须是有效秒数。')
    return value


def identity(value):
    if not isinstance(value, str) or not re.fullmatch('[a-f0-9]{32}', value):
        raise UserError('记录 ID 无效。')
    return value


class Production:
    def __init__(self, store):
        self.store = store
        with store.lock, store.connection() as db:
            db.executescript('''
            CREATE TABLE IF NOT EXISTS production_tasks(
              id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id),
              title TEXT NOT NULL,scope TEXT NOT NULL,episode TEXT NOT NULL,
              episode_number INTEGER,folder_id TEXT,assignee TEXT NOT NULL,
              assigned_at TEXT,due_at TEXT,difficulty TEXT NOT NULL,duration_seconds REAL,
              status TEXT,phase TEXT,archived INTEGER NOT NULL DEFAULT 0,
              revision INTEGER NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
            CREATE UNIQUE INDEX IF NOT EXISTS production_episode_number
              ON production_tasks(project_id,episode_number) WHERE scope='episode' AND episode_number IS NOT NULL;
            CREATE INDEX IF NOT EXISTS production_project ON production_tasks(project_id,episode_number,created,id);
            CREATE TABLE IF NOT EXISTS production_submissions(
              id TEXT PRIMARY KEY,task_id TEXT NOT NULL REFERENCES production_tasks(id),
              number INTEGER NOT NULL,item_id TEXT NOT NULL,item_name TEXT NOT NULL,
              label TEXT NOT NULL,note TEXT NOT NULL,actor TEXT NOT NULL,
              sha256 TEXT NOT NULL,source_stamp TEXT NOT NULL,duration_seconds REAL,
              created TEXT NOT NULL,UNIQUE(task_id,number));
            CREATE TABLE IF NOT EXISTS production_reviews(
              id TEXT PRIMARY KEY,task_id TEXT NOT NULL REFERENCES production_tasks(id),
              submission_id TEXT NOT NULL UNIQUE REFERENCES production_submissions(id),
              decision TEXT NOT NULL,reason TEXT NOT NULL,actor TEXT NOT NULL,created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS production_comments(
              id TEXT PRIMARY KEY,task_id TEXT NOT NULL REFERENCES production_tasks(id),
              submission_id TEXT NOT NULL REFERENCES production_submissions(id),
              time_seconds REAL,text TEXT NOT NULL,actor TEXT NOT NULL,reply_to TEXT,created TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS production_reviews_task ON production_reviews(task_id,created);
            CREATE INDEX IF NOT EXISTS production_comments_task ON production_comments(task_id,created);
            CREATE TABLE IF NOT EXISTS production_events(
              seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT NOT NULL UNIQUE,
              task_id TEXT NOT NULL REFERENCES production_tasks(id),kind TEXT NOT NULL,
              actor TEXT NOT NULL,reason TEXT NOT NULL,before_json TEXT,after_json TEXT NOT NULL,
              payload_json TEXT NOT NULL,created TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS production_events_task ON production_events(task_id,seq);
            ''')
            for table in ('production_submissions', 'production_reviews', 'production_comments', 'production_events'):
                for operation in ('UPDATE', 'DELETE'):
                    db.execute(f'''CREATE TRIGGER IF NOT EXISTS {table}_{operation.lower()}_immutable
                        BEFORE {operation} ON {table} BEGIN SELECT RAISE(ABORT,'production history is immutable'); END''')

    def _task(self, db, task_id, data=None):
        row = db.execute('SELECT * FROM production_tasks WHERE id=?', (identity(task_id),)).fetchone()
        if row is None:
            raise UserError('制作任务不存在。', 404)
        task = dict(row)
        self.store._project(db, task['project_id'])
        if data is not None:
            revision = data.get('expected_revision')
            if isinstance(revision, bool) or not isinstance(revision, int) or revision != task['revision']:
                raise UserError('任务已变化，请刷新后重试；本次未写入。', 409)
        return task

    def _values(self, db, pid, data, existing=None):
        result = dict(existing or {})
        for key in TASK_FIELDS:
            if key not in data:
                continue
            val = data[key]
            if key in ('title', 'episode', 'assignee', 'difficulty'):
                val = text(val, key, 200, key == 'title')
            elif key == 'scope' and val not in ('episode', 'clip'):
                raise UserError('任务范围须为集数或片段。')
            elif key == 'episode_number' and val is not None:
                if isinstance(val, bool) or not isinstance(val, int) or not 1 <= val <= 99999:
                    raise UserError('集数编号须为 1 至 99999。')
            elif key == 'folder_id' and val is not None:
                if not db.execute('SELECT 1 FROM folders WHERE id=? AND project_id=? AND removed=0', (identity(val), pid)).fetchone():
                    raise UserError('集数分类须为当前项目的现有文件夹。')
            elif key in ('assigned_at', 'due_at'):
                val = timestamp(val, key)
            elif key == 'duration_seconds':
                val = seconds(val)
            elif key == 'status' and val is not None and val not in STATUSES:
                raise UserError('请使用现有制作状态。')
            result[key] = val
        if result.get('assigned_at') and result.get('due_at') and result['due_at'] < result['assigned_at']:
            raise UserError('截止时间不能早于分配时间。')
        if result.get('assigned_at') and result['assigned_at'] > now():
            raise UserError('分配时间不能晚于现在；未来计划可填写截止时间。')
        if result.get('scope') == 'episode' and result.get('episode_number') is not None:
            row = db.execute("SELECT id FROM production_tasks WHERE project_id=? AND scope='episode' AND episode_number=?", (pid, result['episode_number'])).fetchone()
            if row and (not existing or row['id'] != existing['id']):
                raise UserError('集数已存在；请在已有任务上分配，本次整批未写入。', 409)
        return result

    def _event(self, db, task, before, kind, actor, reason='', payload=None):
        db.execute('INSERT INTO production_events(id,task_id,kind,actor,reason,before_json,after_json,payload_json,created) VALUES(?,?,?,?,?,?,?,?,?)',
                   (uid(), task['id'], kind, actor, reason, json.dumps(before, ensure_ascii=False) if before else None,
                    json.dumps(task, ensure_ascii=False), json.dumps(payload or {}, ensure_ascii=False), task['updated']))

    def _save(self, db, old, changes, kind, actor, reason='', payload=None):
        if db.execute('SELECT count(*) FROM production_events WHERE task_id=?', (old['id'],)).fetchone()[0] >= 10000:
            raise UserError('此任务已达 10000 条历史记录上限，原历史保留。', 409)
        task = {**old, **changes, 'revision':old['revision'] + 1, 'updated':now()}
        db.execute('UPDATE production_tasks SET ' + ','.join(k+'=?' for k in task if k != 'id') + ' WHERE id=?',
                   tuple(task[k] for k in task if k != 'id') + (task['id'],))
        self._event(db, task, old, kind, actor, reason, payload)
        return task

    def _create(self, db, data):
        pid = identity(data.get('project_id'))
        self.store._project(db, pid)
        if db.execute('SELECT count(*) FROM production_tasks WHERE project_id=?', (pid,)).fetchone()[0] >= MAX_TASKS:
            raise UserError('当前项目最多登记 500 个制作任务。', 409)
        ts = now()
        assignee = text(data.get('assignee', ''), '负责人', 200)
        defaults = dict(title='', scope='episode', episode='', episode_number=None, folder_id=None,
                        assignee=assignee, assigned_at=ts if assignee else None, due_at=None, difficulty='', duration_seconds=None, status='待开始')
        task = self._values(db, pid, {**defaults, **data})
        if not task['title']:
            raise UserError('请填写任务标题。')
        if task['status'] not in ('待开始', '进行中', None):
            raise UserError('新任务须从待开始或进行中登记；缺失历史可设未知。')
        task.update(id=uid(), project_id=pid, archived=0, revision=1, created=ts, updated=ts,
                    phase='production' if task['status'] == '进行中' else None)
        db.execute('INSERT INTO production_tasks('+','.join(task)+') VALUES('+','.join('?' for _ in task)+')', tuple(task.values()))
        self._event(db, task, None, 'created', text(data.get('actor', ''), '记录人', 200))
        return task

    def create(self, data):
        fields(data, ('project_id', *TASK_FIELDS, 'actor'))
        with self.store.lock, self.store.connection() as db:
            task = self._create(db, data)
        return self.get(task['id'])

    def create_episodes(self, data):
        fields(data, ('project_id', 'episodes', 'actor', 'assignee', 'assigned_at', 'due_at'))
        nums = data.get('episodes')
        if not isinstance(nums, list) or not 1 <= len(nums) <= MAX_TASKS or any(isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= 99999 for n in nums) or len(set(nums)) != len(nums):
            raise UserError('请选择不重复的集数编号，每批 1 至 500 集。')
        pid = identity(data.get('project_id'))
        with self.store.lock, self.store.connection() as db:
            for n in sorted(nums):
                self._create(db, {**{k:v for k,v in data.items() if k != 'episodes'}, 'title':f'第 {n} 集', 'scope':'episode', 'episode':str(n), 'episode_number':n})
        return self.list(pid)

    def assign(self, data):
        fields(data, ('project_id', 'task_ids', 'expected_revisions', 'assignee', 'assigned_at', 'due_at', 'actor', 'reason'))
        ids = data.get('task_ids'); revisions = data.get('expected_revisions')
        if not isinstance(ids, list) or not 1 <= len(ids) <= MAX_TASKS or any(not isinstance(i, str) for i in ids) or len(set(ids)) != len(ids) or not isinstance(revisions, dict) or set(revisions) != set(ids):
            raise UserError('批量分配的任务和修订号不匹配。')
        actor = text(data.get('actor', ''), '记录人', 200)
        reason = text(data.get('reason', ''), '修改原因', 4000, True)
        pid = identity(data.get('project_id'))
        with self.store.lock, self.store.connection() as db:
            for tid in ids:
                task = self._task(db, tid, {'expected_revision':revisions[tid]})
                if task['project_id'] != pid or task['archived']:
                    raise UserError('任务须属于当前项目且未归档；本次整批未写入。', 409)
                assignee = text(data.get('assignee', ''), '负责人', 200)
                changes = {'assignee':assignee, 'assigned_at':data.get('assigned_at', now() if assignee else None)}
                if 'due_at' in data:
                    changes['due_at'] = data['due_at']
                new = self._values(db, pid, changes, task)
                self._save(db, task, new, 'assigned', actor, reason)
        return self.list(pid)

    def edit(self, tid, data):
        fields(data, (*TASK_FIELDS, 'expected_revision', 'actor', 'reason'))
        actor = text(data.get('actor', ''), '记录人', 200)
        reason = text(data.get('reason', ''), '修改原因', 4000, True)
        with self.store.lock, self.store.connection() as db:
            old = self._task(db, tid, data)
            if old['archived']:
                raise UserError('请先重新打开归档任务。', 409)
            new = self._values(db, old['project_id'], data, old)
            if 'status' in data and data['status'] != old['status']:
                # Manual state corrections have unknown history; never invent a start time.
                new['phase'] = None
            self._save(db, old, new, 'edited', actor, reason)
        return self.get(tid)

    def action(self, tid, action, data):
        fields(data, ('expected_revision', 'actor', 'reason'))
        actor = text(data.get('actor', ''), '记录人', 200)
        reason = text(data.get('reason', ''), '原因', 4000, action != 'start')
        with self.store.lock, self.store.connection() as db:
            old = self._task(db, tid, data)
            if action == 'start':
                if old['archived'] or old['status'] not in ('待开始', None):
                    raise UserError('只有待开始任务可以开始制作。', 409)
                changes = {'status':'进行中', 'phase':'production'}
            elif action == 'archive':
                if old['archived']:
                    raise UserError('任务已归档。', 409)
                changes = {'archived':1, 'phase':None}
            elif action == 'reopen':
                if not old['archived']:
                    raise UserError('任务尚未归档。', 409)
                changes = {'archived':0, 'phase':None}
            else:
                raise UserError('操作不存在。', 404)
            self._save(db, old, changes, action, actor, reason)
        return self.get(tid)

    def _video(self, iid, pid):
        item = self.store.get_item(identity(iid))
        if item['project_id'] != pid or item['kind'] != 'video':
            raise UserError('请选择当前项目已登记的视频。')
        return item, self.store.resolve_item_path(item)

    def submit(self, tid, data):
        fields(data, ('expected_revision', 'item_id', 'label', 'note', 'actor', 'duration_seconds'))
        actor = text(data.get('actor', ''), '提交记录人', 200)
        label = text(data.get('label', ''), '版本名称', 200)
        note = text(data.get('note', ''), '版本说明', 4000)
        duration = seconds(data.get('duration_seconds'))
        with self.store.connection() as db:
            initial = self._task(db, tid, data)
        item, path = self._video(data.get('item_id'), initial['project_id'])
        digest, signature = hash_file(path)
        with self.store.lock, self.store.connection() as db:
            task = self._task(db, tid, data)
            if task['archived'] or task['status'] in ('待审核', '已完成'):
                raise UserError('当前任务不能提交；请先完成审核或明确修正状态。', 409)
            _, current = self._video(item['id'], task['project_id'])
            if current != path or stamp(current) != signature:
                raise UserError('视频在提交期间变化，请重试。', 409)
            number = db.execute('SELECT count(*) FROM production_submissions WHERE task_id=?', (tid,)).fetchone()[0] + 1
            if number > 200:
                raise UserError('一个任务最多登记 200 个提交版本。', 409)
            sid = uid()
            db.execute('INSERT INTO production_submissions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
                       (sid, tid, number, item['id'], item['name'], label or f'v{number}', note, actor, digest,
                        json.dumps(signature), duration, now()))
            self._save(db, task, {'status':'待审核', 'phase':'review'}, 'submitted', actor, note, {'submission_id':sid})
        return self.get(tid)

    def _submission(self, db, tid, sid):
        row = db.execute('SELECT * FROM production_submissions WHERE id=? AND task_id=?', (identity(sid), tid)).fetchone()
        if row is None:
            raise UserError('此提交版本不属于该任务。', 404)
        return dict(row)

    def review(self, tid, data):
        fields(data, ('expected_revision', 'submission_id', 'decision', 'reason', 'actor'))
        decision = data.get('decision')
        if decision not in ('accepted', 'needs_revision'):
            raise UserError('审核决定须为通过或返修。')
        reason = text(data.get('reason', ''), '审核原因', 4000, decision == 'needs_revision')
        actor = text(data.get('actor', ''), '审核记录人', 200)
        with self.store.connection() as db:
            task = self._task(db, tid, data)
            submitted = self._submission(db, tid, data.get('submission_id'))
        _, path = self._video(submitted['item_id'], task['project_id'])
        digest, signature = hash_file(path)
        if digest != submitted['sha256']:
            raise UserError('视频内容已变化，原版本不能审核；请保留原意见并登记新版本。', 409)
        with self.store.lock, self.store.connection() as db:
            task = self._task(db, tid, data)
            latest = db.execute('SELECT id FROM production_submissions WHERE task_id=? ORDER BY number DESC LIMIT 1', (tid,)).fetchone()
            if task['archived'] or task['status'] != '待审核' or not latest or latest['id'] != submitted['id'] or db.execute('SELECT 1 FROM production_reviews WHERE submission_id=?', (submitted['id'],)).fetchone():
                raise UserError('只能审核最新且尚未决定的待审核版本。', 409)
            _, current = self._video(submitted['item_id'], task['project_id'])
            if current != path or stamp(current) != signature:
                raise UserError('视频在审核期间变化，请重试。', 409)
            rid = uid()
            db.execute('INSERT INTO production_reviews VALUES(?,?,?,?,?,?,?)', (rid, tid, submitted['id'], decision, reason, actor, now()))
            self._save(db, task, {'status':'已完成' if decision == 'accepted' else '进行中', 'phase':None if decision == 'accepted' else 'rework'},
                       'reviewed', actor, reason, {'review_id':rid, 'decision':decision, 'submission_id':submitted['id']})
        return self.get(tid)

    def comment(self, tid, data):
        fields(data, ('expected_revision', 'submission_id', 'time_seconds', 'text', 'actor', 'reply_to'))
        note = text(data.get('text', ''), '批注意见', 4000, True)
        actor = text(data.get('actor', ''), '批注记录人', 200)
        at = seconds(data.get('time_seconds'), '批注时间')
        reply = data.get('reply_to')
        with self.store.lock, self.store.connection() as db:
            task = self._task(db, tid, data)
            if task['archived']:
                raise UserError('请先重新打开归档任务。', 409)
            submitted = self._submission(db, tid, data.get('submission_id'))
            if at is not None and submitted['duration_seconds'] is not None and at > submitted['duration_seconds']:
                raise UserError('批注时间超出该版本登记片长。')
            if reply is not None and not db.execute('SELECT 1 FROM production_comments WHERE id=? AND task_id=? AND submission_id=?', (identity(reply), tid, submitted['id'])).fetchone():
                raise UserError('更正或回复须指向同版本的现有批注。')
            if db.execute('SELECT count(*) FROM production_comments WHERE task_id=?', (tid,)).fetchone()[0] >= 2000:
                raise UserError('一个任务最多保留 2000 条批注。', 409)
            cid = uid()
            db.execute('INSERT INTO production_comments VALUES(?,?,?,?,?,?,?,?)', (cid, tid, submitted['id'], at, note, actor, reply, now()))
            self._save(db, task, {}, 'commented', actor, '', {'comment_id':cid})
        return self.get(tid)

    def _submission_view(self, row, pid):
        result = dict(row)
        signature = json.loads(result.pop('source_stamp'))
        try:
            _, path = self._video(result['item_id'], pid)
            changed = list(stamp(path)) != signature
        except (UserError, OSError):
            changed = True
        result.update(source_changed=changed, media_url=None if changed else '/api/production/submissions/'+result['id']+'/media',
                      duration_source='user_recorded' if result['duration_seconds'] is not None else 'unknown',
                      source_check='metadata_only',
                      media_verification='metadata_signature_on_open' if sys.platform == 'linux' else 'sha256_on_every_open',
                      verification_notice=('列表仅检查文件元数据；视频仍是源文件引用，不是不可变备份。'
                          + ('Linux 播放沿用签名快速检查。' if sys.platform == 'linux' else
                             '本平台每次视频请求（含 Range / HEAD）打开后完整核验 SHA256，耗时随源文件大小增加；核验后的并发写入不属于不可变保证。')))
        return result

    def media(self, sid):
        with self.store.connection() as db:
            row = db.execute('SELECT * FROM production_submissions WHERE id=?', (identity(sid),)).fetchone()
            if row is None:
                raise UserError('提交版本不存在。', 404)
            task = self._task(db, row['task_id'])
            _, path = self._video(row['item_id'], task['project_id'])
            if list(stamp(path)) != json.loads(row['source_stamp']):
                raise UserError('该版本的源文件已变化或不可用，不能将当前文件冒充历史版本。', 409)
            return path

    @contextmanager
    def open_media(self, sid):
        path = self.media(sid)
        with path.open('rb') as opened:
            def handle_stamp():
                info = os.fstat(opened.fileno())
                return [info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns]
            with self.store.connection() as db:
                submitted = dict(db.execute('SELECT * FROM production_submissions WHERE id=?', (sid,)).fetchone())
                expected = json.loads(submitted['source_stamp'])
            if handle_stamp() != expected or list(stamp(path)) != expected:
                raise UserError('视频在打开时变化，请刷新并核对提交版本。', 409)
            if sys.platform != 'linux':
                # Windows Python 3.13 ctime is creation time. Same-size writes
                # followed by restored mtime can therefore defeat the signature.
                # Hash THIS handle on EVERY request; a signature-keyed hash cache
                # would reintroduce that gap. Cost is O(file size) even for Range
                # or HEAD. This is validation at open, not an immutable snapshot
                # or protection against concurrent writes after validation.
                if not 0 <= expected[2] <= MAX_FILE_BYTES:
                    raise UserError('视频超过可核验的大小上限。', 413)
                digest = hashlib.sha256(); consumed = 0
                for block in iter(lambda:opened.read(1024 * 1024), b''):
                    consumed += len(block)
                    if consumed > expected[2]:
                        raise UserError('视频在核验期间增长，请重新登记提交版本。', 409)
                    digest.update(block)
                with self.store.connection() as db:
                    task = self._task(db, submitted['task_id'])
                    _, current = self._video(submitted['item_id'], task['project_id'])
                if current != path or handle_stamp() != expected or list(stamp(current)) != expected:
                    raise UserError('视频在核验期间变化，请刷新并核对提交版本。', 409)
                if consumed != expected[2] or digest.hexdigest() != submitted['sha256']:
                    raise UserError('视频内容与提交摘要不符，不能将当前文件冒充历史版本。', 409)
                opened.seek(0)
            yield opened

    @staticmethod
    def _events(db, tid):
        result = []
        for row in db.execute('SELECT * FROM production_events WHERE task_id=? ORDER BY seq', (tid,)):
            value = dict(row)
            for field in ('before', 'after', 'payload'):
                raw = value.pop(field+'_json')
                value[field] = json.loads(raw) if raw else None
            result.append(value)
        return result

    def _detail(self, db, task, full=True):
        result = dict(task)
        result['archived'] = bool(task['archived'])
        submissions = list(db.execute('SELECT * FROM production_submissions WHERE task_id=? ORDER BY number', (task['id'],)))
        result['latest_submission'] = self._submission_view(submissions[-1], task['project_id']) if submissions else None
        reviews = [dict(r) for r in db.execute('SELECT * FROM production_reviews WHERE task_id=? ORDER BY created,rowid', (task['id'],))]
        result['latest_review'] = reviews[-1] if reviews else None
        result['submission_count'] = len(submissions)
        result['rework_count'] = sum(r['decision'] == 'needs_revision' for r in reviews)
        if full:
            result['submissions'] = [self._submission_view(s, task['project_id']) for s in submissions]
            result['reviews'] = reviews
            result['comments'] = [dict(r) for r in db.execute('SELECT * FROM production_comments WHERE task_id=? ORDER BY created,rowid', (task['id'],))]
            result['events'] = self._events(db, task['id'])
        return result

    def get(self, tid):
        with self.store.connection() as db:
            return self._detail(db, self._task(db, tid))

    def list(self, pid):
        with self.store.connection() as db:
            self.store._project(db, identity(pid))
            tasks = [self._detail(db, dict(r), False) for r in db.execute('SELECT * FROM production_tasks WHERE project_id=? ORDER BY episode_number IS NULL,episode_number,created,id', (pid,))]
        nums = sorted({t['episode_number'] for t in tasks if t['scope'] == 'episode' and t['episode_number'] is not None})
        return {'tasks':tasks, 'statuses':STATUSES, 'episode_numbers':nums, 'range_start':min(nums) if nums else None,
                'range_end':max(nums) if nums else None, 'notice':TIME_NOTICE}

    def _efficiency_tasks(self, pid):
        """One consistent read snapshot, one task at a time; no media file IO."""
        with self.store.connection() as db:
            db.execute('BEGIN')
            self.store._project(db, identity(pid))
            for row in db.execute('SELECT * FROM production_tasks WHERE project_id=? ORDER BY created,id', (pid,)):
                task = dict(row); tid = task['id']
                task['submissions'] = [dict(r) for r in db.execute('SELECT * FROM production_submissions WHERE task_id=? ORDER BY number', (tid,))]
                task['latest_submission'] = task['submissions'][-1] if task['submissions'] else None
                task['reviews'] = [dict(r) for r in db.execute('SELECT * FROM production_reviews WHERE task_id=? ORDER BY created,rowid', (tid,))]
                task['comments'] = [dict(r) for r in db.execute('SELECT * FROM production_comments WHERE task_id=? ORDER BY created,rowid', (tid,))]
                task['events'] = self._events(db, tid)
                task['rework_count'] = sum(r['decision'] == 'needs_revision' for r in task['reviews'])
                yield task

    def efficiency(self, pid):
        people = {}; comments = []; current = now(); sample_count = 0; comments_total = 0
        for task in self._efficiency_tasks(pid):
            sample_count += 1
            owner = task['assignee']
            person = people.setdefault(owner, dict(assignee=owner, assigned_episodes=0, submitted_episodes=0, accepted_episodes=0,
                        rework_episodes=0, completed_clips=0, completed_duration_seconds=None, on_time_rate=None,
                        first_pass_rate=None, revision_rounds=0, wall_clock=dict(production_seconds=None, review_seconds=None, rework_seconds=None),
                        coverage=dict(assigned_tasks=0,total_tasks=0,timed_tasks=0,duration_tasks=0,due_tasks=0,reviewed_tasks=0), sample_count=0,
                        _on_time=0, _first_pass=0, _episode_sets={k:set() for k in ('assigned_episodes','submitted_episodes','accepted_episodes','rework_episodes')}))
            person['sample_count'] += 1
            cov = person['coverage']; cov['total_tasks'] += 1; cov['assigned_tasks'] += bool(owner)
            is_episode = task['scope'] == 'episode'
            person['assigned_episodes'] += bool(is_episode and owner)
            person['submitted_episodes'] += bool(is_episode and task['submissions'])
            reviews = task['reviews']; latest = task['latest_submission']
            accepted = bool(task['status'] == '已完成' and reviews and latest and reviews[-1]['decision'] == 'accepted' and reviews[-1]['submission_id'] == latest['id'])
            person['accepted_episodes'] += bool(is_episode and accepted)
            person['completed_clips'] += bool(not is_episode and accepted)
            person['rework_episodes'] += bool(is_episode and task['rework_count'])
            episode_key = str(task['episode_number']) if task['episode_number'] is not None else task['episode'] or task['id']
            for key, present in (('assigned_episodes',owner), ('submitted_episodes',task['submissions']),
                                 ('accepted_episodes',accepted), ('rework_episodes',task['rework_count'])):
                if is_episode and present:
                    person['_episode_sets'][key].add(episode_key)
            person['revision_rounds'] += task['rework_count']
            if accepted and latest['duration_seconds'] is not None:
                person['completed_duration_seconds'] = (person['completed_duration_seconds'] or 0) + latest['duration_seconds']
                cov['duration_tasks'] += 1
            if accepted and task['due_at']:
                cov['due_tasks'] += 1
                person['_on_time'] += reviews[-1]['created'] <= task['due_at']
            if reviews:
                cov['reviewed_tasks'] += 1
                person['_first_pass'] += reviews[0]['decision'] == 'accepted'
            events = task['events']
            # Reassignments and manual status corrections invalidate attribution
            # of elapsed time to the current person. Keep history, report unknown.
            reliable = bool(owner) and all(not (
                e['after']['phase'] is not None and e['after']['assignee'] != owner or
                e['before'] and e['kind'] == 'edited' and e['before']['status'] != e['after']['status']) for e in events)
            totals = dict(production_seconds=0.0, review_seconds=0.0, rework_seconds=0.0)
            observed = set()
            for index, event in enumerate(events):
                phase = event['after']['phase']
                if phase not in ('production', 'review', 'rework') or event['after']['archived']:
                    continue
                end = events[index+1]['created'] if index+1 < len(events) else current
                elapsed = max(0, (datetime.fromisoformat(end) - datetime.fromisoformat(event['created'])).total_seconds())
                totals[phase+'_seconds'] += elapsed; observed.add(phase+'_seconds')
            if reliable and observed:
                cov['timed_tasks'] += 1
                for key in observed:
                    person['wall_clock'][key] = (person['wall_clock'][key] or 0) + totals[key]
            for comment in task['comments']:
                comments.append({**comment, 'episode':task['episode'], 'assignee':owner})
            for review in reviews:
                if review['reason']:
                    comments.append({**review, 'text':review['reason'], 'time_seconds':None, 'episode':task['episode'], 'assignee':owner})
            comments_total += len(task['comments']) + sum(bool(r['reason']) for r in reviews)
            comments.sort(key=lambda c:(c['created'],c['id']), reverse=True)
            del comments[500:]
        for person in people.values():
            for key, episode_ids in person.pop('_episode_sets').items():
                person[key] = len(episode_ids)
            cov = person['coverage']
            on_time = person.pop('_on_time'); first_pass = person.pop('_first_pass')
            person['on_time_rate'] = on_time / cov['due_tasks'] if cov['due_tasks'] else None
            person['first_pass_rate'] = first_pass / cov['reviewed_tasks'] if cov['reviewed_tasks'] else None
            for key, val in person['wall_clock'].items():
                if val is not None:
                    person['wall_clock'][key] = round(val, 3)
        return {'people':list(people.values()), 'comments':comments, 'comments_total':comments_total,
                'comments_truncated':comments_total > len(comments), 'sample_count':sample_count, 'notice':TIME_NOTICE,
                'duration_notice':'片长来自提交时人工登记；缺失显示未知。', 'attribution_notice':'按当前负责人展示任务数量；改派或人工修订造成的时间缺口不推算。'}
