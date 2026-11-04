/* Project-local episode assignment and review. No personnel scoring or inferred work hours. */
(() => {
  'use strict';
  const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={plus:'M12 5v14M5 12h14',refresh:'M20 7v5h-5M4 17v-5h5M6.1 8a7 7 0 0 1 11.5-3L20 8M4 16l2.4 3A7 7 0 0 0 18 16',close:'m6 6 12 12M6 18 18 6',chart:'M4 4v16h16M8 16v-4m5 4V8m5 8v-6',play:'m9 5 11 7-11 7z',left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',check:'m5 12 4 4L19 6',return:'M9 5 4 10l5 5M4 10h9a6 6 0 0 1 6 6v3',clock:'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',open:'M14 4h6v6M20 4l-9 9M10 4H4v16h16v-6',archive:'M4 8h16v12H4zM3 4h18v4H3zM9 12h6',edit:'m4 16 11-11 4 4L8 20H4zM13 7l4 4',send:'m3 3 19 9-19 9 4-9zM7 12h15'};
  const icon=name=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${paths[name]||paths.chart}"/></svg>`;
  const button=(action,label,glyph,extra='')=>`<button type="button" class="pw-icon" data-pw="${action}" title="${e(label)}" aria-label="${e(label)}" ${extra}>${icon(glyph)}</button>`;
  const option=(value,label,current)=>`<option value="${e(value)}" ${String(value)===String(current)?'selected':''}>${e(label)}</option>`;
  function parseEpisodes(text) {
    const out=new Set();
    for(const part of String(text).trim().replace(/\s*[-–—~～]\s*/g,'-').split(/[,，、\s]+/).filter(Boolean)) {
      const match=/^(\d+)(?:\s*[-–—~～]\s*(\d+))?$/.exec(part);
      if(!match)throw Error('请输入集数或连续范围，例如 1-12,15,18。');
      const first=Number(match[1]),last=Number(match[2]||first);
      if(first<1||last>99999||last<first||last-first>=500)throw Error('集数须为 1–99999，单次最多 500 集；范围须从小到大。');
      for(let n=first;n<=last;n++){out.add(n);if(out.size>500)throw Error('单次最多 500 集，请分批添加。');}
    }
    if(!out.size)throw Error('请填写需要添加的集数。');
    return [...out].sort((a,b)=>a-b);
  }
  const finite=value=>value!==null&&value!==''&&Number.isFinite(Number(value));
  const clock=value=>finite(value)?window.YingXuVideo?.time(Number(value))||`${Number(value).toFixed(1)} 秒`:'—';
  const when=value=>value?new Date(value).toLocaleString('zh-CN',{hour12:false}):'未知';
  const localDate=value=>{if(!value)return '';const d=new Date(value);return Number.isFinite(d.getTime())?new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):'';};
  function iso(value){if(!value)return null;const date=new Date(value);if(!Number.isFinite(date.getTime()))throw Error('日期格式无效。');return date.toISOString();}
  const duration=value=>!finite(value)?'未知':Number(value)<60?`${Math.round(Number(value))} 秒`:Number(value)<3600?`${(Number(value)/60).toFixed(1)} 分钟`:`${(Number(value)/3600).toFixed(1)} 小时`;
  const badge=task=>`<span class="pw-status" data-status="${e(task.status||'unknown')}">${e(task.status||'未知')}</span>${task.archived?'<span class="pw-archived">已归档</span>':''}`;
  const taskLabel=task=>task.episode_number?`第 ${task.episode_number} 集`:task.title||task.episode||'未命名片段';
  const field=(label,name,value='',extra='')=>`<label>${e(label)}<input name="${name}" value="${e(value)}" ${extra}></label>`;

  function mount(root,{api,projectId,projectName='',onOpenItem,onChange,confirmDiscard}={}) {
    if(!root||typeof api!=='function')throw Error('集数审核缺少挂载容器或 API。');
    const lifetime=new AbortController(),signal=lifetime.signal;
    let disposed=false,generation=0,detailGeneration=0,searchGeneration=0,analysisGeneration=0,busy=false,readingDetail=false,dirty=false,uncertain=false;
    const lockedControls=new Map();
    let tasks=[],statuses=[],detail=null,selectedVersion='',player=null,playerKey='',selected=new Set(),owner='*',statusFilter='',panel='',people=null,person='';
    let actor='',itemResults=[],loading=false;
    const host=document.createElement('section');host.className='production-workflow';host.setAttribute('aria-label','集数审核');
    host.innerHTML=`<header class="pw-heading"><div><span class="pw-eyebrow">${e(projectName||'当前项目')}</span><h2>集数审核</h2><p>分配集数 · 集中看片 · 保留每次提交与意见</p></div><div class="pw-heading-actions">${button('reload','刷新记录','refresh')}<button type="button" data-pw="range" class="pw-primary">${icon('plus')}添加集数</button></div></header><div class="pw-notice" role="status" aria-live="polite"></div><div class="pw-toolbar"></div><div class="pw-form-area"></div><div class="pw-layout"><section class="pw-overview" aria-label="集数总览"></section><section class="pw-detail" aria-label="看片与审核"></section><aside class="pw-analysis" aria-label="负责人分析" hidden></aside></div>`;
    root.replaceChildren(host);
    const $=q=>host.querySelector(q);
    const notice=(text,error=false)=>{if(disposed)return;$('.pw-notice').textContent=text;$('.pw-notice').classList.toggle('is-error',error);};
    const changed=()=>onChange?.({busy:busy||readingDetail,dirty,uncertain});
    function setBusy(value){busy=value;host.setAttribute('aria-busy',String(value));if(value){for(const node of host.querySelectorAll('form input,form textarea,form select,form button')){if(!lockedControls.has(node))lockedControls.set(node,node.disabled);node.disabled=true;}}else{for(const [node,wasDisabled] of lockedControls)if(host.contains(node))node.disabled=wasDisabled;lockedControls.clear();}for(const node of host.querySelectorAll('[data-pw-write],form button[type="submit"]'))node.disabled=value||uncertain;changed();}
    function markDirty(){dirty=true;changed();}
    function clean(){dirty=false;changed();}
    async function canNavigate(){
      if(busy||readingDetail){notice('正在处理当前操作，请稍候。');return false;}
      if(!dirty)return true;
      const allowed=await (confirmDiscard?confirmDiscard():window.confirm('当前填写内容尚未提交。放弃这些填写内容并继续？'));
      if(disposed)return false;if(allowed){for(const form of host.querySelectorAll('form[data-pw-form]'))form.reset();clean();}return !!allowed;
    }
    function rows(){return tasks.filter(t=>(owner==='*'||(t.assignee||'')===owner)&&(!statusFilter||(statusFilter==='__unknown'?!t.status:t.status===statusFilter))).sort((a,b)=>(a.episode_number||Infinity)-(b.episode_number||Infinity)||String(a.title).localeCompare(String(b.title),'zh-CN'));}
    function toolbar(){
      const names=[...new Set(tasks.map(t=>t.assignee||''))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
      $('.pw-toolbar').innerHTML=`<label>负责人<select data-pw-filter="owner">${option('*','全部负责人',owner)}${names.map(name=>option(name,name||'未分配',owner)).join('')}</select></label>${button('analysis','查看当前负责人的审核分析','chart')}<label>状态<select data-pw-filter="status">${option('','全部状态',statusFilter)}${statuses.map(s=>option(s,s,statusFilter)).join('')}${tasks.some(t=>!t.status)?option('__unknown','未知',statusFilter):''}</select></label><span class="pw-count">${rows().length} / ${tasks.length} 项</span><button type="button" data-pw="assign" ${!selected.size?'disabled':''}>分配所选 <span>${selected.size}</span></button><button type="button" data-pw="clip">添加片段任务</button>`;
    }
    function overview(){
      toolbar();const visible=rows();
      $('.pw-overview').innerHTML=loading?'<p class="pw-empty">正在读取项目集数…</p>':!visible.length?`<div class="pw-empty"><span>${icon('play')}</span><h3>${tasks.length?'没有符合筛选的集数':'从项目集数开始'}</h3><p>${tasks.length?'可更换负责人或制作状态。':'添加连续或离散集数，再按每个人的情况分配。已登记视频只在提交版本时关联。'}</p>${!tasks.length?'<button type="button" data-pw="range">添加集数</button>':''}</div>`:`<div class="pw-grid">${visible.map(t=>`<article class="pw-card ${detail?.id===t.id?'is-current':''}"><label class="pw-select"><input type="checkbox" data-pw-select="${e(t.id)}" ${selected.has(t.id)?'checked':''} aria-label="选择${e(taskLabel(t))}"></label><button type="button" class="pw-card-open" data-pw="task" data-id="${e(t.id)}" aria-label="打开${e(taskLabel(t))}审核"><strong>${e(taskLabel(t))}</strong>${t.episode_number&&t.title!==taskLabel(t)?`<small>${e(t.title)}</small>`:''}${badge(t)}<small>${t.submission_count?`${t.submission_count} 个提交版本`:t.latest_submission?'已提交视频':'尚未提交视频'}</small></button><div class="pw-owner-row"><span>${e(t.assignee||'未分配')}</span>${button('person',`查看${t.assignee||'未分配'}的分析`,'chart',`data-person="${e(t.assignee||'')}"`)}</div></article>`).join('')}</div>`;
    }
    function actorField(){return field('记录人（本地署名）','actor',actor,'maxlength="120" placeholder="可留空；留空显示未知"');}
    function showForm(kind){
      panel=kind;clean();let body='';
      if(kind==='range')body=`<h3>添加项目集数</h3>${field('集数范围','episodes','','required placeholder="例如 1-12,15,18" maxlength="3000"')}<p>范围可随时补充。已有集数不会覆盖；如有重复，本次整批不写入。</p>${field('负责人（可稍后分配）','assignee','','maxlength="120"')}${field('截止时间（可选）','due_at','','type="datetime-local"')}`;
      if(kind==='assign')body=`<h3>分配 ${selected.size} 项任务</h3><p>变更负责人和截止时间将写入历史。不会发送通知。</p>${field('负责人','assignee','','maxlength="120" placeholder="留空为未分配"')}${field('截止时间（可选；留空清除）','due_at','','type="datetime-local"')}${field('调整原因','reason','','required maxlength="2000"')}`;
      if(kind==='clip')body=`<h3>添加片段任务</h3>${field('片段名称','title','','required maxlength="240"')}${field('所属集数标签','episode','','maxlength="120" placeholder="例如 第 3 集"')}${field('负责人','assignee','','maxlength="120"')}${field('截止时间（可选）','due_at','','type="datetime-local"')}`;
      if(kind==='edit'&&detail)body=`<h3>调整任务信息</h3>${field('任务名称','title',detail.title,'required maxlength="240"')}${field('负责人','assignee',detail.assignee,'maxlength="120"')}${field('分配时间（未知可留空）','assigned_at',localDate(detail.assigned_at),'type="datetime-local"')}${field('截止时间（可选）','due_at',localDate(detail.due_at),'type="datetime-local"')}<label>制作状态<select name="status"><option value="">保留当前状态</option>${statuses.map(s=>option(s,s,'')).join('')}</select></label>${field('难度标签（可选）','difficulty',detail.difficulty,'maxlength="120"')}${field('计划片长 / 秒（可选）','duration_seconds',detail.duration_seconds??'','type="number" min="0" step="0.001"')}<p>人工调整状态不会替代审核结论，所有变更均保留原因和前后值。</p>${field('调整原因','reason','','required maxlength="2000"')}`;
      $('.pw-form-area').innerHTML=body?`<form class="pw-form" data-pw-form="${kind}">${body}${actorField()}<div class="pw-form-actions"><button type="submit" class="pw-primary">保存</button><button type="button" data-pw="cancel-form">取消</button></div></form>`:'';
      const comment=$('[data-pw-form="comment"]');if(comment)comment.hidden=!!body;
      $('.pw-form-area input')?.focus();
    }
    function currentSubmission(){return detail?.submissions?.find(s=>String(s.id)===String(selectedVersion))||detail?.submissions?.at(-1)||null;}
    function stopPlayer(){player?.destroy();player=null;playerKey='';}
    function renderDetail(){
      const node=$('.pw-detail');
      if(!detail){stopPlayer();node.innerHTML='<div class="pw-empty"><h3>选择一集开始看片</h3><p>负责人、提交版本、时间点意见与审核记录会在这里汇合。</p></div>';return;}
      const task=detail,sub=currentSubmission(),versions=task.submissions||[],visible=rows(),index=visible.findIndex(t=>t.id===task.id);
      const reviews=(task.reviews||[]).filter(r=>r.submission_id===sub?.id),comments=(task.comments||[]).filter(c=>c.submission_id===sub?.id);
      const latest=versions.at(-1),canReview=!task.archived&&task.status==='待审核'&&sub&&sub.id===latest?.id&&!reviews.length;
      const keep=player&&playerKey===`${task.id}:${sub?.id}`?player.shell:null;if(keep)keep.remove();else stopPlayer();
      node.innerHTML=`<header class="pw-detail-heading"><div><span class="pw-eyebrow">${e(task.assignee||'未分配')}</span><h3>${e(taskLabel(task))}</h3>${badge(task)}</div><div>${button('prev','上一集','left',index<=0?'disabled':'')}${button('next','下一集','right',index<0||index>=visible.length-1?'disabled':'')}${button('edit','调整任务信息','edit')}${button('close-detail','收起审核','close')}</div></header><div class="pw-task-facts"><span>分配 ${e(when(task.assigned_at))}</span><span>截止 ${task.due_at?e(when(task.due_at)):'未设置'}</span>${task.difficulty?`<span>难度 ${e(task.difficulty)}</span>`:''}</div><div class="pw-version-bar"><label>提交版本<select data-pw-version ${!versions.length?'disabled':''}>${!versions.length?'<option>尚未提交</option>':versions.map(s=>option(s.id,`${s.label||'版本 '+s.number} · ${when(s.created)}`,sub?.id)).join('')}</select></label>${sub&&!sub.source_changed&&!sub.source_missing&&onOpenItem?button('open-item','在主工作台打开视频','open'):''}</div>${sub?.media_verification==='sha256_on_every_open'?`<p class="pw-muted">${e(sub.verification_notice)}</p>`:''}<div class="pw-player"></div><div class="pw-review-tools">${!task.archived&&task.status==='待开始'?'<button type="button" data-pw="start" data-pw-write>开始制作</button>':''}${canReview?`<button type="button" class="pw-primary" data-pw="accept" data-pw-write>${icon('check')}通过</button><button type="button" data-pw="revision" data-pw-write>${icon('return')}返修</button>`:''}${!task.archived&&!['待审核','已完成'].includes(task.status)?'<button type="button" data-pw="submission">提交新版本</button>':''}${task.archived?'<button type="button" data-pw="reopen">重新开启</button>':'<button type="button" data-pw="archive">归档</button>'}</div><div class="pw-action-form"></div>${sub?`<section class="pw-comments"><h4>时间点意见 <span>${comments.length}</span></h4>${task.archived?'<p>已归档；重新开启后可追加意见。</p>':`<form data-pw-form="comment"><input type="hidden" name="reply_to" value=""><div class="pw-comment-clock">${field('视频时间 / 秒（可留空）','time_seconds','','type="number" min="0" step="0.001"')}${button('capture-time','使用当前播放时间','clock')}</div><label>追加意见<textarea name="text" maxlength="4000" required placeholder="描述要调整的位置与原因；历史意见不会被覆盖。"></textarea></label>${actorField()}<button type="submit">${icon('send')}保存意见</button></form>`}<div class="pw-comment-list">${comments.length?comments.map(c=>`<article>${finite(c.time_seconds)?`<button type="button" data-pw="seek" data-time="${e(c.time_seconds)}" title="跳转到批注时间">${e(clock(c.time_seconds))}</button>`:'<span>整段意见</span>'}<p>${e(c.text)}</p><small>${e(c.actor||'未知记录人')} · ${e(when(c.created))}${c.reply_to?' · 追加更正':''}</small>${!task.archived?button('reply','对这条意见追加更正','edit',`data-reply="${e(c.id)}"`):''}</article>`).join(''):'<p class="pw-muted">这个版本还没有意见。</p>'}</div></section>`:''}<details class="pw-history"><summary>版本与变更历史 <span>${(task.events||[]).length}</span></summary>${history(task)}</details>`;
      const container=$('.pw-player');
      if(sub?.source_changed||sub?.source_missing){stopPlayer();container.innerHTML='<div class="pw-empty">提交时的视频已变化或不可用；不能将当前文件当作该历史版本播放。请保留原版本并重新提交。</div>';}
      else if(sub){
        if(keep)container.append(keep);
        else if(window.YingXuVideo){player=window.YingXuVideo.mount(container,{name:sub.item_name||taskLabel(task),src:sub.media_url||`/api/media/${encodeURIComponent(sub.item_id)}`,autoplay:false});playerKey=`${task.id}:${sub.id}`;}
        else container.innerHTML='<p class="pw-empty">播放器组件未加载，请刷新工作台后重试。</p>';
      } else container.innerHTML='<div class="pw-empty pw-await-video">'+icon('play')+'<p>视频制作完成后，在这里选择本项目已登记视频提交审核。</p></div>';
      if(reviews.length){const last=reviews.at(-1);$('.pw-review-tools').insertAdjacentHTML('afterbegin',`<p class="pw-decision">${last.decision==='accepted'?'此版本已通过':'此版本需返修'} · ${e(last.reason||'未填写说明')}</p>`);}
      for(const control of node.querySelectorAll('[data-pw="capture-time"],[data-pw="seek"]'))control.disabled=!player;
      setBusy(busy);
    }
    function history(task){
      const kinds={created:'创建任务',assigned:'分配任务',updated:'人工调整',edited:'人工调整',start:'开始制作',started:'开始制作',submitted:'提交版本',reviewed:'审核结论',commented:'追加意见',archive:'归档',archived:'归档',reopen:'重新开启',reopened:'重新开启'};
      const names={title:'任务名称',assignee:'负责人',assigned_at:'分配时间',due_at:'截止时间',status:'制作状态',episode:'集数标签',difficulty:'难度标签',duration_seconds:'计划片长',archived:'归档'};
      const value=(key,v)=>key.endsWith('_at')?when(v):key==='archived'?(v?'已归档':'未归档'):key==='duration_seconds'?duration(v):v===null||v===undefined||v===''?'未知':String(v);
      const changes=event=>Object.entries(names).filter(([key])=>event.after&&event.before?.[key]!==event.after[key]).map(([key,label])=>`<div><dt>${label}</dt><dd>${event.before?`${e(value(key,event.before[key]))} → `:''}${e(value(key,event.after[key]))}</dd></div>`).join('');
      return `<ol>${(task.events||[]).slice().reverse().map(event=>`<li><strong>${e(kinds[event.kind]||'记录变更')}</strong><time>${e(when(event.created))}</time><span>${e(event.actor||'未知记录人')}</span>${event.reason?`<p>${e(event.reason)}</p>`:''}${changes(event)?`<details><summary>变更明细</summary><dl class="pw-event-changes">${changes(event)}</dl></details>`:''}</li>`).join('')}</ol>`;
    }
    function actionForm(kind){
      showForm('');
      let body='',sub=currentSubmission();
      if(kind==='submission')body=`<h4>提交已登记视频</h4><p>每次提交保留视频身份与摘要。请将新版本另存为独立文件后登记，不要覆盖旧视频。</p><div class="pw-video-search">${field('查找本项目视频','query','','placeholder="输入名称后点击查找"')}<button type="button" data-pw="search-video">查找</button></div><label>选择视频<select name="item_id" required><option value="">请先查找已登记视频</option></select></label>${field('版本名称','label',`v${(detail.submissions||[]).length+1}`,'required maxlength="120"')}${field('片长 / 秒（未知可留空）','duration_seconds','','type="number" min="0" step="0.001"')}<label>提交说明<textarea name="note" maxlength="4000"></textarea></label>`;
      if(kind==='accept'||kind==='revision')body=`<h4>${kind==='accept'?'通过当前版本':'退回制作'}</h4><p>针对 ${e(sub?.label||'当前版本')}；结论会保留在历史中。</p><label>${kind==='revision'?'返修原因（必填）':'审核说明（可选）'}<textarea name="reason" maxlength="4000" ${kind==='revision'?'required':''}></textarea></label>`;
      if(kind==='archive'||kind==='reopen')body=`<h4>${kind==='archive'?'归档任务':'重新开启任务'}</h4>${field('原因','reason','','required maxlength="2000"')}`;
      $('.pw-action-form').innerHTML=`<form data-pw-form="${kind}" class="pw-form">${body}${actorField()}<div class="pw-form-actions"><button type="submit" class="pw-primary">${kind==='revision'?'保存返修结论':'确认保存'}</button><button type="button" data-pw="cancel-action">取消</button></div></form>`;
      const comment=$('[data-pw-form="comment"]');if(comment)comment.hidden=true;
      if(kind==='submission')searchVideos();else $('.pw-action-form textarea,.pw-action-form input')?.focus();
    }
    async function searchVideos(){
      const form=$('[data-pw-form="submission"]');if(!form)return;
      const n=++searchGeneration;const query=form.elements.query.value.trim();
      const select=form.elements.item_id;select.disabled=true;
      try{const result=await api(`/api/items?${new URLSearchParams({project:projectId,kind:'video',q:query,limit:'48',offset:'0'})}`,{signal});if(disposed||n!==searchGeneration||form!==$('[data-pw-form="submission"]'))return;itemResults=result.items||[];select.innerHTML='<option value="">请选择视频</option>'+itemResults.map(item=>option(item.id,item.name,'')).join('');notice(itemResults.length?`找到 ${itemResults.length} 个视频${result.total>48?'，可输入名称缩小范围':''}。`:'本项目没有匹配的视频，请先在资源区登记视频。');}
      catch(error){if(!disposed&&n===searchGeneration)notice(error.message,true);}finally{if(!disposed&&n===searchGeneration)select.disabled=false;}
    }
    async function openTask(id){
      const n=++detailGeneration;readingDetail=true;changed();notice('正在读取审核记录…');
      try{const result=await api(`/api/production/tasks/${encodeURIComponent(id)}`,{signal});if(disposed||n!==detailGeneration)return;detail=result.task||result;selectedVersion=detail.submissions?.at(-1)?.id||'';clean();showForm('');renderDetail();overview();notice('');}
      catch(error){if(!disposed&&n===detailGeneration)notice(error.message,true);}
      finally{if(!disposed&&n===detailGeneration){readingDetail=false;changed();}}
    }
    async function reload(){
      const n=++generation;if(!projectId){notice('先选择一个项目，再管理集数与审核。');overview();renderDetail();return;}
      loading=true;setBusy(true);overview();
      try{const result=await api(`/api/production?project=${encodeURIComponent(projectId)}`,{signal});if(disposed||n!==generation)return;tasks=result.tasks||[];statuses=result.statuses||[];selected=new Set([...selected].filter(id=>tasks.some(t=>t.id===id)));uncertain=false;people=null;notice('');if(detail&&!tasks.some(t=>t.id===detail.id)){detail=null;renderDetail();}}
      catch(error){if(!disposed&&n===generation)notice(`读取失败：${error.message} 可用右上角刷新重试。`,true);}
      finally{if(!disposed&&n===generation){loading=false;overview();setBusy(false);}}
    }
    async function write(path,body,method='POST'){
      if(busy||uncertain)return false;setBusy(true);notice('正在保存…');
      try{const result=await api(path,{method,body,signal});if(disposed)return false;clean();uncertain=false;let refreshFailed=false;if(result.id){detail=result;selectedVersion=path.endsWith('/submissions')?detail.submissions?.at(-1)?.id||'':detail.submissions?.some(s=>s.id===selectedVersion)?selectedVersion:detail.submissions?.at(-1)?.id||'';const index=tasks.findIndex(t=>t.id===detail.id);if(index>=0)tasks[index]=detail;else tasks.push(detail);renderDetail();}else if(result.tasks){tasks=result.tasks;statuses=result.statuses||statuses;if(detail){try{const latest=await api(`/api/production/tasks/${encodeURIComponent(detail.id)}`,{signal});if(disposed)return false;detail=latest.task||latest;}catch(_){detail=null;refreshFailed=true;}}renderDetail();}people=null;showForm('');overview();if(!$('.pw-analysis').hidden)analysis(person);notice(refreshFailed?'已保存，但详情刷新失败；请重新选择集数核对。':'已保存；记录只保存在本项目，不会发送通知。');return true;}
      catch(error){if(disposed)return false;uncertain=error.unknownResult||!error.status;notice(`${error.message}${error.status===409?' 内容可能已更新，请刷新记录核对后再提交。':uncertain?' 写入结果尚未确认，请刷新核对，暂不重复提交。':''}`,true);return false;}
      finally{if(!disposed)setBusy(false);}
    }
    async function submit(form){
      if(busy||uncertain)return;const data=Object.fromEntries(new FormData(form));actor=String(data.actor||'').trim();const kind=form.dataset.pwForm;
      const base={actor,expected_revision:detail?.revision};
      try{
        if(kind==='range')return await write('/api/production/episodes',{project_id:projectId,episodes:parseEpisodes(data.episodes),assignee:data.assignee.trim(),due_at:iso(data.due_at),actor});
        if(kind==='assign')return await write('/api/production/assign',{project_id:projectId,task_ids:[...selected],expected_revisions:Object.fromEntries(tasks.filter(t=>selected.has(t.id)).map(t=>[t.id,t.revision])),assignee:data.assignee.trim(),due_at:iso(data.due_at),reason:data.reason,actor});
        if(kind==='clip')return await write('/api/production/tasks',{project_id:projectId,title:data.title,scope:'clip',episode:data.episode,assignee:data.assignee.trim(),due_at:iso(data.due_at),actor});
        if(!detail)return;
        const path=`/api/production/tasks/${encodeURIComponent(detail.id)}`;
        if(kind==='edit'){const body={...base,title:data.title,assignee:data.assignee.trim(),assigned_at:iso(data.assigned_at),due_at:iso(data.due_at),difficulty:data.difficulty,duration_seconds:data.duration_seconds===''?null:Number(data.duration_seconds),reason:data.reason};if(data.status)body.status=data.status;return await write(path,body,'PATCH');}
        if(kind==='submission')return await write(path+'/submissions',{...base,item_id:data.item_id,label:data.label,note:data.note,duration_seconds:data.duration_seconds===''?null:Number(data.duration_seconds)});
        if(kind==='accept'||kind==='revision')return await write(path+'/reviews',{...base,submission_id:currentSubmission()?.id,decision:kind==='accept'?'accepted':'needs_revision',reason:data.reason});
        if(kind==='comment')return await write(path+'/comments',{...base,submission_id:currentSubmission()?.id,time_seconds:data.time_seconds===''?null:Number(data.time_seconds),text:data.text,reply_to:data.reply_to||null});
        if(kind==='archive'||kind==='reopen')return await write(path+'/'+kind,{...base,reason:data.reason});
      }catch(error){notice(error.message,true);}
    }
    function renderAnalysis(){
      const node=$('.pw-analysis');node.hidden=false;
      node.innerHTML=`<header><h3>${e(person||'未分配')} · 审核分析</h3>${button('close-analysis','收起分析','close')}</header><p class="pw-muted">按项目记录汇总，不是人员评分。少量样本不作效率结论。</p>${people?analysisBody(people,person):'<p>正在读取记录…</p>'}`;
    }
    function episodeLists(name){
      const assigned=tasks.filter(t=>t.scope==='episode'&&(t.assignee||'')===name).sort((a,b)=>(a.episode_number||Infinity)-(b.episode_number||Infinity));
      const groups=[['负责集数',name?assigned:[]],['已提交',assigned.filter(t=>t.submission_count||t.latest_submission)],['已通过',assigned.filter(t=>t.status==='已完成'&&t.latest_review?.decision==='accepted'&&t.latest_review.submission_id===t.latest_submission?.id)],['有返修记录',assigned.filter(t=>t.rework_count>0)]];
      return `<div class="pw-episode-lists">${groups.map(([label,items])=>`<details><summary>${label} · ${items.length}</summary><div>${items.length?items.map(t=>`<button type="button" data-pw="task" data-id="${e(t.id)}">${e(taskLabel(t))}</button>`).join(''):'<span class="pw-muted">暂无</span>'}</div></details>`).join('')}</div>`;
    }
    function analysisBody(result,name){
      const row=(result.people||[]).find(p=>(p.assignee||'')===name);
      if(!row)return '<div class="pw-empty">暂无可汇总记录。</div>';
      const counts=row.counts||row,wall=row.wall_clock||{},coverage=row.coverage||{};
      const count=(key,alternate)=>counts[key]??row[key]??(alternate?counts[alternate]??row[alternate]:undefined);
      const metric=(label,value)=>`<div><dt>${e(label)}</dt><dd>${value===undefined||value===null?'未知':e(value)}</dd></div>`;
      const rate=value=>value===null||value===undefined?'未知':typeof value==='object'?`${value.denominator?((value.numerator/value.denominator)*100).toFixed(0)+'%':'未知'} (${value.numerator??0}/${value.denominator??0})`:`${(Number(value)*100).toFixed(0)}%`;
      const comments=(result.comments||[]).filter(c=>(c.assignee||'')===name);
      const covered=(key)=>coverage[key]===undefined?'未知':`${coverage[key]} / ${coverage.total_tasks??'未知'}`;
      return `<p class="pw-muted">当前 ${e(row.sample_count??coverage.total_tasks??'未知')} 项任务；按当前负责人归组，改派造成的时间缺口不推算。</p><dl class="pw-metrics">${metric('负责集数',count('assigned_episodes','assigned'))}${metric('提交集数',count('submitted_episodes','submitted'))}${metric('通过集数',count('accepted_episodes','accepted'))}${metric('返修集数',count('rework_episodes','rework'))}${metric('已完成片段',count('completed_clips'))}${metric('已完成片长',duration(count('completed_duration_seconds')))}${metric('按时率',rate(row.on_time_rate))}${metric('首次通过率',rate(row.first_pass_rate))}${metric('返修轮次',row.revision_rounds??row.rework_rounds)}</dl>${episodeLists(name)}<h4>阶段经过时间</h4><p class="pw-muted">分配 / 开始、提交、审核事件之间的墙钟时间；包含离线和休息，不等于实际工时。</p><dl class="pw-time-metrics">${metric('制作',duration(wall.production_seconds))}${metric('等待审核',duration(wall.review_seconds))}${metric('返修',duration(wall.rework_seconds))}</dl><details open><summary>数据覆盖</summary><p class="pw-muted">未记录的时间和状态显示未知。手工标记完成不当作审核通过；无截止时间不计入按时率分母。片长来自提交时人工登记。</p><dl class="pw-coverage">${metric('有负责人',covered('assigned_tasks'))}${metric('可核对阶段时间',covered('timed_tasks'))}${metric('有审核记录',covered('reviewed_tasks'))}${metric('通过且有截止时间',covered('due_tasks'))}${metric('通过且有片长',covered('duration_tasks'))}</dl></details><details><summary>已录入的审核意见</summary>${result.comments_truncated?'<p class="pw-muted">仅展示项目最近 500 条中的该负责人意见；完整历史见各集任务。</p>':''}${comments.length?comments.map(c=>`<article class="pw-analysis-comment"><strong>${e(c.episode?'第 '+c.episode+' 集':c.title||'任务意见')}${finite(c.time_seconds)?' · '+e(clock(c.time_seconds)):''}</strong><p>${e(c.text||c.reason||'')}</p></article>`).join(''):'<p class="pw-muted">暂无意见。不会推断或自动生成“共性问题”。</p>'}</details>`;
    }
    async function analysis(name){const n=++analysisGeneration;person=name;renderAnalysis();try{const result=await api(`/api/production/efficiency?project=${encodeURIComponent(projectId)}`,{signal});if(disposed||n!==analysisGeneration)return;people=result;renderAnalysis();}catch(error){if(!disposed&&n===analysisGeneration)notice(error.message,true);}}
    async function click(event){
      const target=event.target.closest('[data-pw]');if(!target||!host.contains(target)||target.disabled)return;
      const action=target.dataset.pw;
      if(action==='seek'){player?.seek(Number(target.dataset.time));return;}
      if(action==='capture-time'){const input=$('[data-pw-form="comment"] [name="time_seconds"]');if(player&&input){input.value=Number(player.video.currentTime).toFixed(3);markDirty();}return;}
      if(action==='search-video'){searchVideos();return;}
      if(action==='person'){analysis(target.dataset.person||'');return;}
      if(action==='analysis'){if(owner==='*'){notice('先选择负责人，再查看该人的审核分析。');return;}analysis(owner);return;}
      if(action==='close-analysis'){analysisGeneration++;$('.pw-analysis').hidden=true;return;}
      if(!await canNavigate())return;
      if(action==='reply'){showForm('');$('.pw-action-form').replaceChildren();const form=$('[data-pw-form="comment"]'),comment=detail?.comments?.find(c=>c.id===target.dataset.reply);if(form&&comment){form.hidden=false;form.elements.reply_to.value=comment.id;form.elements.time_seconds.value=comment.time_seconds??'';form.elements.text.placeholder='追加更正：原意见仍会保留。';form.elements.text.focus();markDirty();}return;}
      if(action==='reload'){await reload();if(detail)await openTask(detail.id);return;}
      if(['range','assign','clip','edit'].includes(action)){if(action==='assign'&&!selected.size)return;showForm(action);return;}
      if(action==='cancel-form'){showForm('');return;}
      if(action==='cancel-action'){$('.pw-action-form').replaceChildren();const comment=$('[data-pw-form="comment"]');if(comment)comment.hidden=false;return;}
      if(action==='task'){await openTask(target.dataset.id);return;}
      if(action==='close-detail'){detail=null;renderDetail();overview();return;}
      if(action==='prev'||action==='next'){const visible=rows(),i=visible.findIndex(t=>t.id===detail?.id),next=visible[i+(action==='prev'?-1:1)];if(next)await openTask(next.id);return;}
      if(action==='open-item'){const sub=currentSubmission();if(sub){player?.pause();await onOpenItem?.(sub.item_id,{time:player?.video.currentTime||0});}return;}
      if(action==='start'&&detail){await write(`/api/production/tasks/${encodeURIComponent(detail.id)}/start`,{actor,expected_revision:detail.revision});return;}
      if(['submission','accept','revision','archive','reopen'].includes(action)){actionForm(action);return;}
    }
    host.addEventListener('click',event=>{click(event).catch(error=>notice(error.message,true));},{signal});
    host.addEventListener('submit',event=>{if(event.target.matches('form[data-pw-form]')){event.preventDefault();submit(event.target);}},{signal});
    host.addEventListener('input',event=>{if(event.target.closest('form[data-pw-form]')&&event.target.name!=='query')markDirty();},{signal});
    host.addEventListener('change',async event=>{
      const input=event.target;
      if(input.dataset.pwSelect){input.checked?selected.add(input.dataset.pwSelect):selected.delete(input.dataset.pwSelect);toolbar();return;}
      if(input.dataset.pwFilter){if(!await canNavigate()){toolbar();return;}if(input.dataset.pwFilter==='owner')owner=input.value;else statusFilter=input.value;overview();if(detail)renderDetail();return;}
      if(input.hasAttribute('data-pw-version')){const old=selectedVersion;if(!await canNavigate()){input.value=old;return;}selectedVersion=input.value;renderDetail();return;}
      if(input.closest('form[data-pw-form]')&&input.name!=='query')markDirty();
    },{signal});
    const controller={ready:null,reload,dispose(){if(disposed)return;disposed=true;generation++;detailGeneration++;searchGeneration++;analysisGeneration++;lifetime.abort();stopPlayer();host.remove();},isBusy:()=>busy||readingDetail,hasDraft:()=>dirty,beforeLeave:canNavigate,currentVideo(){const sub=currentSubmission();return !disposed&&!readingDetail&&player&&sub&&!sub.source_changed&&playerKey===`${detail.id}:${sub.id}`?{player,source:'file',id:sub.item_id}:null;}};
    renderDetail();controller.ready=reload();return controller;
  }
  window.YingXuProduction={mount,parseEpisodes};
})();
