'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const iconPaths = {
  expandWorkspace:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6"/>',
  focusDocument:'<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  toolbox:'<path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M3 12h18M8 10v4M16 10v4"/>',
  searchAll:'<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="13" y="3" width="6" height="6" rx="1"/><rect x="3" y="13" width="6" height="6" rx="1"/><circle cx="16" cy="16" r="3.5"/><path d="m18.5 18.5 3 3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>', chevron:'<path d="m9 5 7 7-7 7"/>', left:'<path d="m15 5-7 7 7 7"/>', down:'<path d="m6 9 6 6 6-6"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>', board:'<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="14" rx="1"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>', filter:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="10" cy="18" r="2" fill="currentColor" stroke="none"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>', file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 14h8M8 17h5"/>',
  script:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>',
  film:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4M7 12h10"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>', scene:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.4"/><path d="m3 16 5-5 4 4 3-3 6 6"/>',
  cube:'<path d="m12 3 9 5v9l-9 5-9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v9M7.5 5.5l9 5"/>', video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  sparkle:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/><path d="M20 2v4M18 4h4"/>', delivery:'<path d="M5 8h14v13H5Z"/><path d="m4 8 16-4 1 4M8 7l1-3M13 6l1-3M7 15l3 3 7-7"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m21 15-6-6-8 12M3 15l4-4 4 4"/>', audio:'<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  upload:'<path d="M12 16V3M7 8l5-5 5 5M4 15v5h16v-5"/>', refresh:'<path d="M20 10a8 8 0 0 0-14-5L3 8M3 3v5h5M4 14a8 8 0 0 0 14 5l3-3M16 16h5v5"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 0 1 5.4 1c0 2-2.7 2-2.7 4M12 17h.01"/>', check:'<path d="m5 12 4 4L19 6"/>', alert:'<path d="m12 3 10 18H2Z"/><path d="M12 9v5M12 17h.01"/>',
  save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M7 3v6h9V3M7 21v-8h10v8"/>', open:'<path d="M14 3h7v7M21 3l-12 12M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  link:'<path d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(0 -1) scale(.96)"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>', copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>', play:'<path d="m8 5 11 7-11 7Z"/>',
  panel:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>', minus:'<path d="M5 12h14"/>', history:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2"/>', trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
  skills:'<path d="m9 3-3 7H2l7 11 3-7h4l6-11h-7l-3 7"/>', context:'<path d="M4 4h10v16H4zM17 8h3v12h-3M7 8h4M7 12h4M7 16h3"/>', clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', move:'<path d="M12 4H4v16h16v-8M12 12l9-9M15 3h6v6"/>', restore:'<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6M12 8v5l3 2"/>'
};
const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.file}</svg>`;
const categoryDefs = [
  {key:'all',label:'全部资源',icon:'grid'}, {key:'unclassified',label:'未分类',icon:'folder'}, {key:'scripts',label:'文本',icon:'script'}, {key:'shots',label:'素材',icon:'film'},
  {key:'music',label:'音乐',icon:'audio'}, {key:'characters',label:'角色',icon:'user'}, {key:'scenes',label:'场景',icon:'scene'}, {key:'props',label:'道具',icon:'cube'},
  {key:'previs',label:'预演',icon:'video'}, {key:'generated',label:'生成素材',icon:'sparkle'}, {key:'delivery',label:'成片交付',icon:'delivery'}, {key:'references',label:'记录',icon:'folder'}
];
const kindLabels = {xmind:'XMind 思维导图',excalidraw:'画板',markdown:'Markdown',text:'文本',docx:'Word',html:'HTML',svg:'SVG',image:'图片',video:'视频',audio:'音频',pdf:'PDF',model:'3D 模型',file:'文件',skill:'SKILL'};
const kindIcons = {xmind:'board',excalidraw:'board',markdown:'script',text:'script',docx:'file',html:'file',svg:'image',image:'image',video:'video',audio:'audio',pdf:'file',model:'cube',file:'file',skill:'skills'};
const statuses = ['待开始','进行中','待审核','已完成'];
const categoryLabel = key => categoryDefs.find(category => category.key === key)?.label || key || '未分类';
const storage = {get(key){try{return localStorage.getItem(key);}catch{return null;}},set(key,value){try{localStorage.setItem(key,value);}catch{/* Browser storage is optional. */}}};
const state = {bootstrap:null,projects:[],projectId:null,section:'assets',category:'all',folderId:null,folderScope:'current',folders:[],selectedIds:new Set(),trashEntries:[],q:'',status:'',kind:'',sort:'updated',view:storage.get('yingxu:view') || 'grid',offset:0,limit:48,items:[],total:0,counts:[],listSequence:0,listController:null,tabs:[],activeKey:null,skills:[],context:null,modalSequence:0,modalBusy:false,thumbCache:new Map(),thumbPending:new Set(),thumbTimers:new Set(),jobs:new Map(),drafts:{}};
let searchTimer, draftTimer, observer;
const defaultSettings = {appearance_theme:'swiss',workspace_layout:'focus',confirm_delete:true,confirm_trash_delete:true,close_to_tray:true,default_view:'grid',default_sort:'updated',autoplay_media:false,capture_enabled:true,capture_hotkey:'Ctrl+Alt+Shift+S',capture_mode:'annotate'};
function applyAppearance() {
  const theme = ['swiss','graphite','pine','paper','ocean','plum'].includes(preference('appearance_theme')) ? preference('appearance_theme') : 'swiss';
  if (document.documentElement) document.documentElement.dataset.appearance = theme;
}
function focusWorkbench() { return preference('workspace_layout') === 'focus'; }
function applyWorkbenchLayout() {
  $('.app-shell')?.classList?.toggle('focus-workbench',focusWorkbench());
  $('#workspace')?.classList?.toggle('skill-focus-view',focusWorkbench() && state.section === 'skills' && !activeTab());
  $('#workspace')?.classList?.toggle('skill-library-view',state.section === 'skills' && !activeTab());
  $('#workspace')?.classList?.toggle('collaboration-workspace-view',state.section === 'context' && !activeTab());
  applyVideoWorkspaceLayout();
}
function videoLibraryVisible(tab=activeTab()) { return tab?.videoLibraryViews?.[preference('workspace_layout')] ?? !focusWorkbench(); }
function applyVideoWorkspaceLayout() {
  const tab=activeTab(),video=tab?.item?.kind==='video'&&!tab.loading&&!tab.error;
  $('.app-shell')?.classList?.toggle('video-workspace-active',!!video);
  $('#workspace')?.classList?.toggle('video-workspace',!!video);
  $('#workspace')?.classList?.toggle('video-library-visible',!!video&&videoLibraryVisible(tab));
  $('#workspace')?.classList?.toggle('video-tools-open',!!video&&!!tab.videoToolsOpen);
  if(!video)return;
  const library=$('[data-action="toggle-video-library"]');
  if(library){library.setAttribute('aria-expanded',String(videoLibraryVisible(tab)));library.title=videoLibraryVisible(tab)?'收起素材列表':'显示素材列表';}
  const tools=$('#videoToolsToggle');if(tools)tools.setAttribute('aria-expanded',String(!!tab.videoToolsOpen));
  for(const button of $$('[data-video-mode]')){const selected=button.dataset.videoMode===preference('workspace_layout');button.setAttribute('aria-pressed',String(selected));button.classList.toggle('active',selected);}
}
function videoWorkspaceToolbar(tab) {
  if(tab.item.kind!=='video')return '';
  return `<div class="video-mode-switch" role="group" aria-label="视频工作台布局"><button type="button" data-workspace-layout="classic" data-video-mode="classic" title="浏览素材与审片">浏览</button><button type="button" data-workspace-layout="focus" data-video-mode="focus" title="聚焦视频与剪辑时间轴">聚焦</button></div><button type="button" class="button button-ghost button-small" data-action="toggle-video-library" aria-controls="library" aria-expanded="${videoLibraryVisible(tab)}">${icon('list')}素材</button><button id="videoToolsToggle" type="button" class="button button-ghost button-small" data-action="toggle-video-tools" aria-controls="inspector" aria-expanded="${!!tab.videoToolsOpen}">${icon('panel')}工具</button>`;
}
async function setWorkspaceLayout(value) {
  if (!['classic','focus'].includes(value) || value === preference('workspace_layout') || state.layoutSaving) return;
  state.layoutSaving = true; renderNavigation();
  try {
    const saved = await api('/api/settings',{method:'PATCH',body:{workspace_layout:value}});
    state.bootstrap.settings = saved;
    // Change only the shell: editors, selections, undo history and drafts stay mounted.
    applyWorkbenchLayout(); renderNavigation();
    if (state.section === 'skills') renderSkills();
    const tools = $('#workspaceTools'); if (tools) tools.open = false;
    $('#workspaceToolsSummary')?.focus();
    toast(value === 'focus' ? '已切换到聚焦工作台。' : '已切换到原工作台。');
  } finally { state.layoutSaving = false; renderNavigation(); }
}
function systemTrashName() { return globalThis.window?.yingxuMac ? 'macOS 废纸篓' : 'Windows 回收站'; }
function preference(key) { return state.bootstrap?.settings?.[key] ?? defaultSettings[key]; }
function desktopMessage(action,extra={}) {
  if (!window.chrome?.webview?.postMessage) { toast('请在映序桌面窗口中使用此功能。','info'); return false; }
  window.chrome.webview.postMessage({action,...extra}); return true;
}
async function confirmRemoval(title,subtitle,choices) { return preference('confirm_delete') ? choose(title,subtitle,choices) : 'delete'; }

async function api(path, options = {}) {
  if (state.migrationBusy && options.method && !['GET','HEAD'].includes(options.method.toUpperCase()) && !['/api/project-storage/migration','/api/updates/check','/api/updates/open'].includes(path)) throw new Error('项目正在迁移，请完成后再编辑或导入。');
  const init = {...options,headers:{Accept:'application/json',...(options.headers || {})}};
  if (options.body !== undefined) { const body = window.yingxuDesktopOpenFolder && window.chrome?.webview?.postMessage && options.method === 'POST' && (path === '/api/open-folder' || (path === '/api/open' && options.body?.action === 'reveal')) ? {...options.body,native_open:true} : options.body; init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
  if ((options.method && options.method !== 'GET') || /^\/api\/(?:updates\/(?:status|cache|automatic\/status|install\/status)|mcp\/status|production(?:\/[^?]*)?|ai-tasks(?:\/[^?]*)?|ai-connections(?:\/[^?]*)?|ai-calls\/status|ai-hub-sources(?:\/[^?]*)?)(?:\?|$)/.test(path)) init.headers['X-YingXu-Token'] = state.bootstrap?.token || '';
  let response;
  try { response = await fetch(path, init); const connection = $('#connectionState'); if (connection) connection.textContent = '本地连接正常'; }
  catch(error) { if (error.name === 'AbortError') throw error; const connection = $('#connectionState'); if (connection) connection.textContent = '连接暂时中断'; throw new Error('本地服务暂时无法连接。请确认映序仍在运行，然后重试。'); }
  let result;
  try { result = await response.json(); } catch { const error = new Error(options.method && !['GET','HEAD'].includes(options.method.toUpperCase()) ? '操作结果暂时无法核对；写入可能已完成，请先刷新记录核对，不要重复执行。' : '本地服务返回内容不完整，请重新读取。'); error.unknownResult=!!(options.method && !['GET','HEAD'].includes(options.method.toUpperCase())); error.status=response.status; throw error; }
  if (!response.ok) { const error = new Error(result.error || `请求未完成（${response.status}）`); error.status = response.status; error.code = result.code; error.conflicts = result.conflicts; if(path==='/api/projects'&&options.method==='POST'&&result.project_creation_resolved===true)error.project_creation_resolved=true; throw error; }
  if (result.focus_folder && window.yingxuDesktopFocus && window.chrome?.webview?.postMessage) window.chrome.webview.postMessage(result.native_open === true ? {action:'focus-folder',path:result.focus_folder,open:true,select:result.reveal_file || null} : {action:'focus-folder',path:result.focus_folder});
  return result;
}

function toast(message, type = 'success', duration = 4200) {
  const node = document.createElement('div'); node.className = `toast ${type}`; node.innerHTML = `${icon(type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check')}<span>${escapeHtml(message)}</span>`;
  $('#toastRegion').append(node); setTimeout(() => node.remove(), duration);
}
function report(error) { if (error.name !== 'AbortError') toast(error.message || '操作没有完成，请重试。','error',7000); }
function currentProject() { return state.projects.find(project => String(project.id) === String(state.projectId)); }
function activeTab() { return state.tabs.find(tab => tab.key === state.activeKey); }
function formatSize(bytes) { const number = Number(bytes) || 0; return number < 1024 ? `${number} B` : number < 1048576 ? `${(number/1024).toFixed(1)} KB` : number < 1073741824 ? `${(number/1048576).toFixed(1)} MB` : `${(number/1073741824).toFixed(2)} GB`; }
function asDate(value) { if (!value) return null; if (typeof value === 'number') { if (value > 1e16) value /= 1e6; else if (value < 1e12) value *= 1000; } const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; }
function formatDate(value, detail = false) { const date = asDate(value); return date ? date.toLocaleString('zh-CN',detail ? {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'} : {month:'2-digit',day:'2-digit'}) : '—'; }
function statusHtml(value) { return `<span class="status-label" data-status="${escapeHtml(value || '待开始')}">${escapeHtml(value || '待开始')}</span>`; }
function optionHtml(options, selected) { return options.map(value => `<option value="${escapeHtml(typeof value === 'object' ? value.key : value)}" ${String(selected) === String(typeof value === 'object' ? value.key : value) ? 'selected' : ''}>${escapeHtml(typeof value === 'object' ? value.label : value)}</option>`).join(''); }
function debounce(callback, delay = 250) { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => callback(...args), delay); }; }
function sidebarProjectFolder() {
  if (state.projectLibraryFolder === undefined) state.projectLibraryFolder = storage.get('yingxu:project-library-folder') ?? '*';
  if (state.projectLibraryFolder !== '*' && state.projectLibraryFolder !== '' && Array.isArray(state.projectLibrary?.folders) && !state.projectLibrary.folders.some(folder => String(folder.id) === state.projectLibraryFolder)) state.projectLibraryFolder = '*';
  return state.projectLibraryFolder;
}
function sidebarProjects() {
  const projects = new Map(state.projects.map(project => [String(project.id),project]));
  const folder = sidebarProjectFolder();
  const memberships = new Map((state.projectLibrary?.projects || []).map(project => [String(project.id),project.folder_id || '']));
  const candidates = [...projects.keys()].filter(id => folder === '*' || (memberships.get(id) || '') === folder);
  if (!state.sidebarProjectIds) {
    try {
      const saved = storage.get('yingxu:sidebar-project-order');
      const ids = saved && saved.length <= 131072 ? JSON.parse(saved) : [];
      state.sidebarProjectIds = Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
    } catch { state.sidebarProjectIds = []; }
  }
  // Classification chooses visibility; visits never shuffle rows under the pointer.
  const ids = [...new Set([...state.sidebarProjectIds.filter(id => projects.has(id)),...projects.keys()])];
  if (JSON.stringify(ids) !== JSON.stringify(state.sidebarProjectIds)) {
    state.sidebarProjectIds = ids;
    storage.set('yingxu:sidebar-project-order',JSON.stringify(ids));
  }
  const visible = new Set(candidates);
  return ids.filter(id => visible.has(id)).map(id => projects.get(id));
}
let resourceGroups;
function groupsIsOpen() { return !!resourceGroups?.isOpen(); }
function groupController() {
  if (!resourceGroups && window.YingXuResourceGroups) resourceGroups = window.YingXuResourceGroups.install({api,toast,escapeHtml,openItem,
    refresh:async () => { if (state.section === 'assets') await loadItems(); },getContext:() => ({projectId:state.projectId,section:state.section,category:state.category,folderId:state.folderId,folderScope:state.folderScope,items:state.items,q:state.q,status:state.status,kind:state.kind,view:state.view,offset:state.offset,selectedIds:state.selectedIds}),guard:() => guardProperties()});
  return resourceGroups;
}
function selectableResourceIds() { const hidden = new Set($$('#resourceItems [data-yx-group-hidden]').map(node => String(node.dataset.item))); return state.items.map(item => String(item.id)).filter(id => !hidden.has(id)); }
function deleteSelectionShortcut(event) {
  if (event.key !== 'Delete' || event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
  if (documentOnlyActive()) return false;
  const editing = node => {
    if (node?.isContentEditable || node?.closest?.('textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],.cm-editor')) return true;
    const input = node?.closest?.('input');
    if (!input) return false;
    const card = input.closest('#resourceItems .resource-card[data-item],#resourceItems .resource-row[data-item]');
    return input.type !== 'checkbox' || !input.hasAttribute('data-select-item') || !card || String(input.dataset.selectItem) !== String(card.dataset.item);
  };
  if (editing(event.target) || editing(document.activeElement)) return false;
  if (state.section !== 'assets' || !state.projectId || state.loadingItems || state.deleteShortcutBusy || state.modalBusy || state.trashBusy || state.exitBusy || state.globalOpening || state.uploading || state.restoringDrafts || state.jobs.size) return false;
  if ($('#appDialog').open || $('dialog[open]') || globalSearchIsOpen() || groupsIsOpen() || captureUI?.isBusy() || !$('#resourceMenu').hidden || $('.dragging-card,.external-drag')) return false;
  if (state.tabs.some(tab => tab.saving || tab.propertiesSaving || tab.markdownEditor?.isComposing())) return false;
  const selectable = new Set(selectableResourceIds());
  const visible = new Set($$('#resourceItems .resource-card[data-item],#resourceItems .resource-row[data-item]')
    .filter(node => !node.hidden && !node.closest('[hidden],[data-yx-group-hidden]')).map(node => String(node.dataset.item)));
  const ids = state.items.filter(item => String(item.project_id) === String(state.projectId) && /^[a-f0-9]{32}$/.test(String(item.id)))
    .map(item => String(item.id)).filter(id => state.selectedIds.has(id) && selectable.has(id) && visible.has(id));
  if (!ids.length) return false;
  event.preventDefault(); state.deleteShortcutBusy = true;
  // Reuse confirmation, unsaved-draft guards and the recoverable app trash API.
  trashItems([...new Set(ids)]).catch(report).finally(() => { state.deleteShortcutBusy = false; });
  return true;
}
function renderResourceGroups() { groupController()?.render($('#resourceItems')); const ids = new Set(selectableResourceIds()); state.selectedIds = new Set([...state.selectedIds].filter(id => ids.has(String(id)))); updateSelection(); }
let captureUI;
function markdownImageURL(tab,url,options) { return window.YingXuCapture?.imageURL(tab?.source === 'file' && tab.item.kind === 'markdown' ? tab.id : null,url,options) || null; }
function captureTarget() {
  if (documentOnlyActive()) return {projectId:'',itemId:''};
  const tab = activeTab(), target = {projectId:state.projectId || '',itemId:''};
  if ($('#appDialog').open || groupsIsOpen() || globalSearchIsOpen() || tab?.source !== 'file' || tab.item.kind !== 'markdown' || !tab.content?.editable || tab.loading || tab.saving || tab.mode === 'preview' || !tab.markdownEditor || !markdownInputReady(tab)) return target;
  if (String(tab.item.project_id) !== String(state.projectId)) return target;
  return {...target,itemId:tab.id,key:tab.key,draft:tab.draft,selection:tab.markdownEditor.getSelection()};
}
async function insertCapture(target,markdownText) {
  const tab = state.tabs.find(value => value.key === target.key);
  if (!tab || tab.id !== target.itemId || String(tab.item.project_id) !== String(target.projectId) || String(state.projectId) !== String(target.projectId) || state.activeKey !== tab.key || !tab.content?.editable || tab.mode === 'preview' || tab.saving || tab.markdownEditor?.isComposing() || tab.draft !== target.draft || !tab.markdownEditor?.insertText) return false;
  const at = target.selection || {from:tab.draft.length,to:tab.draft.length};
  const position = at.to;
  const separator = tab.draft.match(/\r\n|\r|\n/)?.[0] || '\n';
  const text = (position && !/[\r\n]$/.test(tab.draft.slice(0,position)) ? separator : '') + markdownText + separator;
  return tab.markdownEditor.insertText(text,position,position);
}
function captureController() {
  if (!captureUI && window.YingXuCapture) captureUI = window.YingXuCapture.install({api,getTarget:captureTarget,insert:insertCapture,toast,send:desktopMessage,
    refresh:async projectId => { await refreshProjects({preserveLocation:true}); if (state.section === 'assets' && String(state.projectId) === String(projectId)) await loadItems(); }});
  return captureUI;
}
function captureScreen() { hideMenu(); return desktopMessage('capture-request'); }
let globalSearchUI;
function globalSearchIsOpen() { return !!globalSearchUI?.isOpen(); }
function globalSearchDialog() {
  if (!globalSearchIsOpen() && (groupsIsOpen() || $('#appDialog').open || state.modalBusy || state.exitBusy || state.trashBusy || state.globalOpening || !markdownInputReady())) return false;
  if (!window.YingXuGlobalSearch) { toast('全局搜索尚未载入，请重新打开工作台。','error'); return false; }
  if (!globalSearchUI) globalSearchUI = window.YingXuGlobalSearch.install({api,openResult:openGlobalSearchResult,escapeHtml,toast,categoryLabel,
    canOpen:() => !groupsIsOpen() && !$('#appDialog').open && !state.modalBusy && !state.exitBusy && !state.trashBusy && !state.globalOpening && markdownInputReady()});
  hideMenu(); return globalSearchUI.open();
}
let documentSearchUI = null, documentSearchKey = null, documentSearchTab = null;
function documentSearchable(tab=activeTab()) { return !!tab?.content && ['markdown','text','skill','docx','html'].includes(tab.item.kind); }
function ensureDocumentSearch() {
  if (!window.YingXuDocumentSearch || !$('#documentSearchMount')) return null;
  if (!documentSearchUI) documentSearchUI = window.YingXuDocumentSearch.install({parent:$('#documentSearchMount'),
    getDocument:() => { const tab=activeTab(); return documentSearchable(tab) ? {key:tab.key,segments:tab.item.kind==='docx' ? (tab.paragraphs||[]).map(p=>({id:p.id,text:p.text})) : [{id:tab.id,text:tab.draft || ''}]} : null; },
    onReveal:(match,{focus}) => revealDocumentMatch(match,focus),
    onClear:() => { documentSearchTab?.docxEditor?.clearSearch();documentSearchTab?.docxPreview?.clearSearch();documentSearchTab=null; }
  });
  return documentSearchUI;
}
function openDocumentSearch() {
  if (!documentSearchable() || !markdownInputReady()) return false;
  hideMenu(); ensureDocumentSearch()?.open(); return true;
}
function revealDocumentMatch(match,focus=false) {
  const tab=activeTab();if (!documentSearchable(tab) || !markdownInputReady(tab)) return false;documentSearchTab=tab;
  if (tab.item.kind==='docx') return (tab.docxEditor || tab.docxPreview)?.revealMatch(match,{focus});
  const readerKey=tab.mode==='preview'?'previewReader':'sourceReader',readerParent=tab.mode==='preview'?$('#markdownPreview'):$('#textReader');
  if(readerParent && (tab[readerKey] || (!tab.content?.editable && tab.draft.length>window.YingXuPreview.PAGE_CHARACTERS))){
    if(!tab[readerKey] || tab.readingModel?.source!==tab.draft)mountReading(tab,readerParent,readerKey==='sourceReader');
    return tab[readerKey].revealMatch(match);
  }
  if (tab.mode==='preview' || (tab.item.kind==='html' && tab.mode!=='edit')) { tab.mode=canUseMarkdownEditor(tab)?'live':'edit';renderEditorToolbar(tab);renderEditorBody(tab); }
  if (tab.markdownEditor && tab.mode!=='preview') return tab.markdownEditor.revealMatch({...match,focus});
  const field=tab.item.kind==='html' ? $('#htmlSource') : $('#textEditor'); if (!field) return false;
  const raw=tab.draft||'',position=n=>raw.slice(0,n).replace(/\r\n|\r/g,'\n').length;
  field.setSelectionRange(position(match.from),position(match.to));
  const line=field.value.slice(0,position(match.from)).split('\n').length-1,lineHeight=parseFloat(getComputedStyle(field).lineHeight)||24;
  field.scrollTop=Math.max(0,line*lineHeight-field.clientHeight/2); if(focus)field.focus(); return true;
}
let markdownLoad = null;
async function ensureMarkdownLoaded(kind) {
  if (!['markdown','skill'].includes(kind) || window.YingXuMarkdown || !state.bootstrap?.capabilities?.lazy_markdown) return;
  if (!markdownLoad) markdownLoad = new Promise(resolve=>{
    const script=document.createElement('script');script.src='/live-markdown.js';
    script.onload=()=>resolve(true);script.onerror=()=>{script.remove();markdownLoad=null;toast('实时编辑组件未能载入，可继续使用源码编辑。','info');resolve(false);};document.head.appendChild(script);
  });
  await markdownLoad;
}

function searchShortcut(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || !['f','k'].includes(event.key.toLowerCase())) return false;
  event.preventDefault();
  if (event.key.toLowerCase() === 'k') { globalSearchDialog(); return true; }
  if ($('#appDialog').open || groupsIsOpen() || globalSearchIsOpen()) return true;
  const documentOnly=documentOnlyActive();
  if (documentSearchable() && (documentOnly || event.target?.closest?.('#editor'))) { openDocumentSearch(); return true; }
  if (documentOnly) return true;
  if ($('#searchInput').disabled) return true;hideMenu(); $('#searchInput').focus(); $('#searchInput').select(); return true;
}
function globalSearchLocation() {
  return JSON.stringify([state.projectId,state.section,state.category,state.folderId,state.folderScope,state.activeKey,
    state.q,state.status,state.kind,state.sort,state.offset,state.listSequence,$('#searchInput').value]);
}
async function openGlobalSearchResult(result) {
  if (state.globalOpening || !result || !['project','item','skill'].includes(result.type)) return false;
  state.globalOpening = true;
  try {
    if (!await guardProperties()) return false;
    const origin = globalSearchLocation();
    // Resolve the live record before changing navigation. Search results may be stale.
    const record = result.type === 'item' ? await api(`/api/items/${encodeURIComponent(result.id)}`) : result.type === 'skill' ? await api(`/api/skills/${encodeURIComponent(result.id)}`) : (await api('/api/projects')).projects.find(project => String(project.id) === String(result.id));
    if (origin !== globalSearchLocation()) return false;
    if (!record) throw new Error('这个搜索结果已不存在，请重新搜索。');
    const projectId = result.type === 'project' ? record.id : result.type === 'item' ? record.project_id : null;
    if (projectId) { await refreshProjects({preserveLocation:true}); await recordProjectVisit(projectId); }
    if (origin !== globalSearchLocation() || !await guardProperties()) return false;
    clearTimeout(searchTimer); state.q = ''; state.status = ''; state.kind = ''; state.offset = 0; state.selectedIds.clear();
    $('#searchInput').value = ''; $('#statusFilter').value = ''; $('#kindFilter').value = '';
    if (result.type === 'skill') {
      state.section = 'skills'; renderNavigation(); renderHero(); configureSection();
      const loading = loadSkills(), destination = globalSearchLocation();
      await loading;
      if (destination !== globalSearchLocation() || $('#appDialog').open || state.modalBusy) return false;
      await openSkill(record.id);
    } else {
      state.projectId = projectId; storage.set('yingxu:project',String(projectId)); state.section = 'assets';
      state.category = result.type === 'item' ? record.category : 'all'; state.folderId = result.type === 'item' ? record.folder_id || null : null;
      state.folderScope = 'current'; state.folderPage = 0; state.folders = []; state.counts = [];
      if (result.type === 'project') state.activeKey = null;
      renderNavigation(); renderHero(); configureSection(); renderWorkspace();
      const loading = loadItems(), destination = globalSearchLocation();
      await loading;
      if (destination !== globalSearchLocation() || $('#appDialog').open || state.modalBusy) return false;
      if (result.type === 'item') await openItem(record.id);
    }
    return true;
  } finally { state.globalOpening = false; }
}

let projectLibraryUI;
async function projectLibraryDialog(projectId) {
  if ($('#appDialog').open) return;
  if (!window.YingXuProjectLibrary) throw new Error('项目库尚未载入，请重新打开工作台。');
  if (!projectLibraryUI) projectLibraryUI = window.YingXuProjectLibrary.install({api,showDialog,choose,toast,escapeHtml,refreshProjects:async () => { await refreshProjects(); renderInspector(); },
    openFolder:projectFolderImportDialog,deleteContents:trashProjectCategory,createProject:newProjectDialog,deleteProject:async id=>{if(!await guardProperties())return false;return trashProject(id);},
    getSelectedFolder:sidebarProjectFolder,onFolderChange:(folder,data) => { if (state.projectLibraryFolder !== folder) $('#projectList').scrollTop = 0; state.projectLibraryFolder = folder; state.projectLibrary = data; storage.set('yingxu:project-library-folder',folder); renderNavigation(); },
    selectProject:async id => { if (!await guardProperties()) return false; state.section = 'assets'; state.activeKey = null; await selectProject(id); renderWorkspace(); configureSection(); return true; }});
  return projectLibraryUI.open(projectId ? {projectId} : undefined);
}

function skillNavigationHtml(navigation) {
  const selected = navigation.selected;
  const row = (attribute,value,label,glyph,count,active,extra='') => `<button type="button" class="nav-item ${active ? 'active' : ''}" ${attribute}="${escapeHtml(value)}" title="${escapeHtml(label)}" ${active ? 'aria-current="true"' : ''} ${extra}>${icon(glyph)}<span>${escapeHtml(label)}</span>${Number(count) ? `<small class="nav-count">${Number(count)}</small>` : ''}</button>`;
  const folders = navigation.folders || [], tags = navigation.tags || [];
  return row('data-action','return-workspace','创作资源','left',0,false) + '<div class="nav-category-divider" role="separator"></div>' +
    navigation.scopes.map(scope=>row('data-skill-view',scope.id,scope.label,scope.id === 'favorites' ? 'skills' : scope.id === 'project' ? 'link' : 'grid',scope.count,selected.view === scope.id,scope.id === 'project' && !state.projectId ? 'disabled title="选择项目后查看已绑定技能"' : '')).join('') +
    (navigation.organizationEnabled ? `<div class="skill-navigation-heading"><span>我的分类</span><button type="button" class="icon-button" data-skill-navigation-action="new-folder" aria-label="新建技能分类" title="新建技能分类">${icon('plus')}</button></div>` +
    row('data-skill-folder','*','全部分类','folder',0,selected.folder === '*') + row('data-skill-folder','','未归类','folder',0,selected.folder === '') +
    folders.map(folder=>row('data-skill-folder',folder.id,folder.label || folder.path || folder.name,'folder',folder.count,selected.folder === folder.id)).join('') +
    `<div class="skill-navigation-heading"><span>标签</span><button type="button" class="icon-button" data-skill-navigation-action="choose-tag" aria-label="选择技能标签" title="选择技能标签">${icon('filter')}</button></div>` +
    row('data-skill-tag','','全部标签','filter',0,!selected.tag) + tags.slice(0,16).map(tag=>row('data-skill-tag',tag.id,tag.label,'filter',tag.count,selected.tag === tag.id)).join('') +
    (tags.length > 16 ? row('data-skill-navigation-action','choose-tag',`查看全部 ${tags.length} 个标签`,'more',0,false) : '') : '');
}
async function navigateSkillLibrary(filters) {
  if (state.section !== 'skills' || !await guardProperties()) return;
  if (state.section !== 'skills') return;
  if (activeTab()) { state.activeKey = null; renderWorkspace(); }
  workflowController()?.navigate(filters);
}
function chooseSkillTag() {
  const controller = workflowController(); if (!controller) return;
  const tags = controller.navigation().tags || [];
  const dialog = showDialog({title:'选择技能标签',subtitle:'输入关键词筛选标签；选择后查看相应技能。',body:'<div class="field"><label for="skillTagQuery">查找标签</label><input id="skillTagQuery" type="search" autocomplete="off"></div><div id="skillTagChoices" class="skill-tag-choices"></div>',actions:'<button type="button" class="button button-ghost" data-dialog-cancel>关闭</button>'});
  const choices = $('#skillTagChoices',dialog);
  function renderTags() {
    const query = $('#skillTagQuery',dialog).value.trim().toLocaleLowerCase();
    const matches = tags.filter(tag=>tag.label.toLocaleLowerCase().includes(query));
    choices.innerHTML = `<button type="button" class="button button-secondary" data-pick-skill-tag="">全部标签</button>` + matches.slice(0,100).map(tag=>`<button type="button" class="button button-secondary" data-pick-skill-tag="${escapeHtml(tag.id)}">${escapeHtml(tag.label)} <small>${tag.count}</small></button>`).join('') + (matches.length > 100 ? '<p class="field-hint">显示前 100 个匹配标签，请输入关键词缩小范围。</p>' : '');
    $$('[data-pick-skill-tag]',choices).forEach(button=>button.onclick=()=>{dialog.close();navigateSkillLibrary({tag:button.dataset.pickSkillTag}).catch(report);});
  }
  $('#skillTagQuery',dialog).oninput = renderTags; renderTags();
}
function collaborationNavigationHtml() {
  const nav=window.YingXuCollaboration?.navigation?.(state) || {tasks:[],total:0,offset:0,loading:true};
  const disabled=!state.projectId || nav.busy ? 'disabled' : '';
  return `<button class="nav-item" data-action="return-workspace">${icon('left')}<span>创作资源</span></button><div class="nav-category-divider" role="separator"></div><div class="sidebar-section-heading"><span>协作任务</span><button class="icon-button" data-context-task-action="create" title="新建协作任务" aria-label="新建协作任务" ${disabled}>${icon('plus')}</button></div>` +
    `<div class="collaboration-nav-tasks">${nav.tasks.map(task=>`<button class="nav-item collaboration-nav-task ${nav.selected===task.id && !nav.creating?'active':''}" data-context-task-action="select" data-context-task="${escapeHtml(task.id)}" ${disabled}><span>${escapeHtml(task.title)}<small>${escapeHtml(task.status_label || task.status || '')}</small></span></button>`).join('') || `<p class="collaboration-nav-empty">${!state.projectId?'先选择项目':nav.loading?'正在读取任务…':'还没有协作任务'}</p>`}</div>` +
    (nav.total>48?`<div class="collaboration-nav-page"><button class="icon-button" data-context-task-action="tasks-prev" aria-label="上一页任务" ${nav.offset===0 || disabled?'disabled':''}>${icon('left')}</button><span>${Math.floor(nav.offset/48)+1} / ${Math.max(1,Math.ceil(nav.total/48))}</span><button class="icon-button" data-context-task-action="tasks-next" aria-label="下一页任务" ${nav.offset+48>=nav.total || disabled?'disabled':''}>${icon('chevron')}</button></div>`:'') +
    `<div class="nav-category-divider" role="separator"></div><div class="sidebar-section-heading"><span>项目工具</span></div>${[['handoff','项目交接','context'],['mcp','MCP 连接','link']].map(([key,label,symbol])=>`<button class="nav-item ${state.contextFocusTarget===key?'active':''}" data-context-tool="${key}" ${!state.projectId?'disabled':''}>${icon(symbol)}<span>${label}</span></button>`).join('')}`;
}
function renderNavigation() {
  const navRoot=$('#categoryNav'), navScroll=navRoot?.scrollTop || 0;
  const navFocus=navRoot?.contains?.(document.activeElement) ? {...document.activeElement.dataset} : null;
  const projects = sidebarProjects(), folder = sidebarProjectFolder();
  const title = folder === '*' ? '全部项目' : folder === '' ? '未分类' : state.projectLibrary?.folders?.find(item => String(item.id) === folder)?.name || '全部项目';
  if ($('#sidebarProjectTitle')) { $('#sidebarProjectTitle').textContent = title; $('#sidebarProjectTitle').title = title; }
  $('#projectList').innerHTML = projects.length ? projects.map(project => `<div class="project-row ${String(project.id) === String(state.projectId) ? 'active' : ''}"><button class="project-button ${String(project.id) === String(state.projectId) ? 'active' : ''}" data-project="${escapeHtml(project.id)}" title="${escapeHtml(project.name)}"><span class="project-initial">${escapeHtml(project.name?.slice(0,1) || '映')}</span><span class="project-name">${escapeHtml(project.name)}</span></button><button class="icon-button project-menu-button" data-project-menu="${escapeHtml(project.id)}" aria-label="${escapeHtml(project.name)} 项目选项" title="项目选项">${icon('more')}</button></div>`).join('') : state.projects.length ? '<div class="project-list-empty">此分类暂无项目</div>' : '<button class="project-button" data-action="new-project"><span class="project-initial">+</span><span class="project-name">创建第一个项目</span></button>';
  if ($('#projectLibraryCount')) $('#projectLibraryCount').textContent = state.projects.length;
  const counts = Object.fromEntries((state.counts || []).map(category => [category.key, category.count]));
  const skillsNavigation = focusWorkbench() && state.section === 'skills' ? workflowController()?.navigation?.() : null;
  const collaborationNavigation = focusWorkbench() && state.section === 'context' && !!state.bootstrap?.capabilities?.ai_collaboration_tasks;
  $('#categoryNav').innerHTML = skillsNavigation ? skillNavigationHtml(skillsNavigation) : collaborationNavigation ? collaborationNavigationHtml() : categoryDefs.map(category => `${['scripts','characters','previs','delivery'].includes(category.key) ? '<div class="nav-category-divider" role="separator"></div>' : ''}<button class="nav-item ${state.section === 'assets' && state.category === category.key ? 'active' : ''}" data-category="${category.key}">${icon(category.icon)}<span>${category.label}</span>${counts[category.key] ? `<small class="nav-count">${counts[category.key]}</small>` : ''}</button>`).join('');
  if(!skillsNavigation&&!collaborationNavigation)$('#categoryNav').innerHTML+=`<div class="nav-category-divider" role="separator"></div><button type="button" class="nav-item ${state.section==='production'?'active':''}" data-section="production">${icon('video')}<span>集数审核</span></button>`;
  $('#categoryNav').classList?.toggle('skill-focus-navigation',!!skillsNavigation);
  $('#categoryNav').classList?.toggle('collaboration-focus-navigation',collaborationNavigation);
  if(navFocus){const button=$$('button',navRoot).find(node=>!node.disabled && Object.entries(navFocus).every(([key,value])=>node.dataset[key]===value));button?.focus({preventScroll:true});navRoot.scrollTop=navScroll;}
  if ($('#sidebarResourceTitle')) $('#sidebarResourceTitle').textContent = skillsNavigation ? 'SKILL 管理' : collaborationNavigation ? 'AI 协作' : '创作资源';
  const workspaceSections = [{key:'production',label:'集数审核',icon:'video'},{key:'skills',label:'SKILL 库',icon:'skills'},{key:'context',label:'AI 协作',icon:'context'},{key:'trash',label:'回收站',icon:'trash'}];
  const tools = $('#workspaceToolsNav');
  if (tools) tools.innerHTML = `<button type="button" class="workspace-tool ${state.section === 'assets' ? 'active' : ''}" data-action="return-workspace">${icon('grid')}<span>创作资源</span></button>` + workspaceSections.map(section => `<button type="button" class="workspace-tool ${state.section === section.key ? 'active' : ''}" data-section="${section.key}" ${state.section === section.key ? 'aria-current="page"' : ''}>${icon(section.icon)}<span>${section.label}</span></button>`).join('') + `<div class="nav-category-divider" role="separator"></div><div id="workspaceMode" class="workspace-layout-switch" role="group" aria-label="映序模式"><span>映序模式</span><div>${[['classic','原工作台'],['focus','聚焦工作台']].map(([key,label])=>`<button type="button" class="button button-small ${preference('workspace_layout') === key ? 'button-primary' : 'button-secondary'}" data-workspace-layout="${key}" aria-pressed="${preference('workspace_layout') === key}" ${state.layoutSaving ? 'disabled' : ''}>${label}</button>`).join('')}</div></div>`;
  const toolsLabel = $('#workspaceToolsLabel');
  if (toolsLabel) toolsLabel.textContent = workspaceSections.find(section => section.key === state.section)?.label || '工作空间';
  $('#sidebarTotal').textContent = skillsNavigation ? skillsNavigation.scopes.find(scope=>scope.id === 'all')?.count || '0' : collaborationNavigation ? window.YingXuCollaboration?.navigation?.(state)?.total || '0' : currentProject()?.counts?.total || '0';
  $('#breadcrumbProject').textContent = currentProject()?.name || '开始创作';
  $('#importButton').disabled = !state.projectId || state.section !== 'assets';
  $('#rescanButton').disabled = !state.projectId;
  applyWorkbenchLayout();
}

function renderHero() {
  const project = currentProject(); const counts = project?.counts || {};
  const title = state.section === 'skills' ? 'SKILL 库' : state.section === 'context' ? 'AI 协作' : state.section === 'trash' ? '回收站' : project?.name || '我的项目';
  const description = state.section === 'skills' ? '管理创作规范，选择项目需要的能力。' : state.section === 'context' ? '按任务固定材料、交接进度，并集中接收和审核成果。' : state.section === 'trash' ? `可以恢复，也可以确认后删除到 ${systemTrashName()}。外部引用的原文件保留。` : project?.description || '';
  $('#projectHero').innerHTML = `<div class="compact-project-header"><div><h1 class="hero-title">${escapeHtml(title)}${state.section === 'skills' ? `<small class="resource-count skill-focus-count">${state.skillWorkflowTotal ?? state.skills.length}</small>` : ''}</h1>${description ? `<p class="hero-description">${escapeHtml(description)}</p>` : ''}</div>${state.section === 'trash' ? `<button class="button button-secondary" data-action="empty-trash" ${state.trashBusy ? 'disabled' : ''}>${icon('trash')}清空回收站</button>` : state.section === 'assets' && project ? `<span class="project-summary-inline">${counts.total || 0} 项资源 · ${counts.completed || 0}/${counts.shots || 0} 分镜完成</span>` : ''}</div>`;
}

async function refreshProjects({preserveLocation = false} = {}) {
  const previousProject = state.projectId;
  const [result,library] = await Promise.all([api('/api/projects'),state.bootstrap?.capabilities?.project_library ? api('/api/project-library') : Promise.resolve(null)]);
  state.projects = result.projects || [];
  if (library) state.projectLibrary = library;
  if (!preserveLocation && (!state.projectId || !state.projects.some(project => String(project.id) === String(state.projectId)))) {
    const saved = storage.get('yingxu:project'); state.projectId = state.projects.find(project => String(project.id) === saved)?.id || state.projects[0]?.id || null;
  }
  if (!preserveLocation && (!state.projectId || String(previousProject) !== String(state.projectId))) { state.counts = []; state.folderId = null; state.folders = []; state.selectedIds.clear(); }
  renderNavigation(); renderHero();
  if (state.section === 'assets' && !activeTab()) renderInspector();
}
async function refreshCategoryCounts() {
  const projectId = state.projectId; if (!projectId) { state.counts = []; renderNavigation(); return; }
  const result = await api(`/api/items?${new URLSearchParams({project:projectId,limit:1,offset:0})}`);
  if (String(projectId) === String(state.projectId)) { state.counts = result.categories || []; renderNavigation(); }
}
async function recordProjectVisit(id) {
  if (state.bootstrap?.capabilities?.project_library) { await api(`/api/project-library/${encodeURIComponent(id)}/visit`,{method:'POST',body:{}}); state.projectLibrary = {...state.projectLibrary,recent_ids:[String(id),...(state.projectLibrary?.recent_ids || []).filter(value => String(value) !== String(id))].slice(0,20)}; }
}
async function selectProject(id) {
  if (String(id) !== String(state.projectId) && !await guardProperties()) return;
  await recordProjectVisit(id);
  state.projectId = id; state.offset = 0; state.counts = []; state.folderId = null; state.folderPage = 0; state.folders = []; state.selectedIds.clear(); storage.set('yingxu:project',String(id)); renderNavigation(); renderHero();
  if (!activeTab()) renderInspector(); await loadSection();
  syncProjectFiles().catch(report);
}
const projectSyncTimes = new Map();
async function syncProjectFiles() {
  const pid=state.projectId;
  if (!pid || !state.bootstrap?.capabilities?.project_file_sync || state.projectSyncBusy || document.hidden ||
      state.section!=='assets' || documentOnlyActive() || state.modalBusy || state.exitBusy || state.uploading ||
      state.jobs.size || $('#appDialog').open || state.tabs.some(tab=>tab.saving || tab.propertiesSaving || !markdownInputReady(tab))) return;
  if (Date.now()-(projectSyncTimes.get(pid)||0)<3000) return;
  projectSyncTimes.set(pid,Date.now());state.projectSyncBusy=true;
  try {
    const result=await api('/api/project-files/sync',{method:'POST',body:{project_id:pid}});
    for (let count=0;count<120;count++) {
      const job=await api(`/api/jobs/${encodeURIComponent(result.job_id)}`);
      if (job.state==='error') throw new Error(job.message || '项目目录同步失败。');
      if (job.state==='done') {
        if (String(state.projectId)===String(pid) && state.section==='assets' && !state.modalBusy && !state.uploading && !state.exitBusy && !$('#appDialog').open && !state.tabs.some(tab=>tab.saving || tab.propertiesSaving || !markdownInputReady(tab))) {
          await refreshProjects({preserveLocation:true});await loadItems();
        }
        if(job.errors?.length)toast(`部分项目目录未同步：${job.errors[0]}`,'info',6000);
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
    toast('项目目录仍在后台同步，可用刷新按钮查看进度。','info');
  } finally {state.projectSyncBusy=false;}
}
let previousWorkspace=null;
const workspaceFields=['projectId','category','folderId','folderPage','folderScope','offset','q','status','kind','sort','view','activeKey'];
function rememberWorkspace() { previousWorkspace=Object.fromEntries(workspaceFields.map(key=>[key,state[key]])); }
async function returnToWorkspace() {
  const saved=previousWorkspace, sequence=state.workspaceReturnSequence=(state.workspaceReturnSequence||0)+1;
  const location=()=>JSON.stringify([state.section,state.listSequence,...workspaceFields.map(key=>state[key])]);
  const origin=location(), current=()=>sequence===state.workspaceReturnSequence && saved===previousWorkspace && origin===location();
  if (!await guardProperties() || !current()) return;
  const destination=saved && state.projects.some(project=>String(project.id)===String(saved.projectId)) ? {...saved} : null;
  if(destination?.folderId && destination.category!=='all') {
    const result=await api(`/api/folders?${new URLSearchParams({project:destination.projectId,category:destination.category})}`);
    if(!current())return;
    if(!result.truncated && Array.isArray(result.folders) && !result.folders.some(folder=>String(folder.id)===String(destination.folderId))) {
      destination.folderId=null;destination.folderPage=0;destination.offset=0;
    }
  }
  if(!current())return;
  if(destination && state.projects.some(project=>String(project.id)===String(destination.projectId)))Object.assign(state,destination);
  else {state.category='all';state.folderId=null;state.folderPage=0;state.offset=0;state.q='';}
  if(state.projectId)storage.set('yingxu:project',String(state.projectId));
  state.section='assets';state.selectedIds.clear();
  if(!state.tabs.some(tab=>tab.key===state.activeKey))state.activeKey=null;
  $('#searchInput').value=state.q;$('#statusFilter').value=state.status;$('#kindFilter').value=state.kind;$('#sortFilter').value=state.sort;
  renderWorkspace();renderNavigation();renderHero();configureSection();await loadItems();
}
async function selectSidebarProject(id) {
  if (String(id) === String(state.projectId)) return false;
  if (!state.projects.some(project => String(project.id) === String(id))) return false;
  await selectProject(id);
  return String(id) === String(state.projectId);
}
async function selectCategory(category) { if ((state.section !== 'assets' || state.category !== category || state.folderId) && !await guardProperties()) return; if (state.section !== 'assets') { state.q = ''; $('#searchInput').value = ''; } state.section = 'assets'; state.category = category; state.folderId = null; state.folderPage = 0; state.folderScope = 'current'; state.selectedIds.clear(); state.offset = 0; renderNavigation(); renderHero(); configureSection(); await loadItems(); }
async function selectSection(section) { if (!await guardProperties()) return; if (state.section==='assets' && section!=='assets') { rememberWorkspace();state.handoffSelection={projectId:state.projectId,ids:[...state.selectedIds]}; } if (state.section !== section) { state.q = ''; $('#searchInput').value = ''; } state.section = section; state.offset = 0; state.activeKey = null; state.selectedIds.clear(); renderWorkspace(); renderNavigation(); renderHero(); configureSection(); await loadSection(); }
function configureSection() {
  syncProductionPane();
  applyWorkbenchLayout();
  const heading=$('.library-toolbar');if(heading)heading.hidden=['skills','context'].includes(state.section);
  const isAssets = state.section === 'assets'; const back=$('#returnWorkspaceButton'); if(back)back.hidden=isAssets; $('.filterbar').hidden = !isAssets; $('.view-switch').hidden = !isAssets; $('.library-footer').hidden = state.section === 'context'; $('#folderToolbar').hidden = !isAssets; $('#folderStrip').hidden = !isAssets;
  $('#sectionTitle').textContent = state.section === 'skills' ? '全部 SKILL' : state.section === 'context' ? '任务与成果' : state.section === 'trash' ? '已删除的内容' : state.folderId ? state.folders.find(folder => String(folder.id) === String(state.folderId))?.name || categoryLabel(state.category) : categoryLabel(state.category);
  $('#searchInput').placeholder = state.section === 'skills' ? '搜索 SKILL 名称与用途…' : state.section === 'trash' ? '搜索回收站…' : '搜索素材、剧本、标签…';
  $('#advancedSearch').disabled = !isAssets; $('#searchInput').disabled = ['context','production'].includes(state.section); $('#folderScope').hidden = state.category === 'all'; $('#folderScope').value = state.folderScope;
  $$('.view-switch button').forEach(button => button.classList.toggle('active',button.dataset.view === state.view));
  if (state.section !== 'assets') $('#activeQuery').hidden = true;
}
async function loadSection() { if (state.section === 'production') return loadProduction(); if (state.section === 'skills') return loadSkills(); if (state.section === 'context') return loadContext(); if (state.section === 'trash') return loadTrash(); return loadItems(); }

async function loadItems() {
  state.listController?.abort(); const controller = new AbortController(); state.listController = controller; const sequence = ++state.listSequence;
  state.loadingItems = true; state.selectedIds.clear(); state.selectionAnchor = null; hideMenu(); updateSelection(); configureSection(); renderQuery();
  if (!state.projectId) { state.items = []; state.total = 0; state.loadingItems = false; renderItems(); renderInspector(); return; }
  $('#resourceItems').className = 'resource-grid'; $('#resourceItems').innerHTML = Array.from({length:4},() => '<div class="skeleton" aria-hidden="true"></div>').join('');
  const params = new URLSearchParams({project:state.projectId,limit:state.limit,offset:state.offset,sort:state.sort});
  if (state.category !== 'all') { params.set('category',state.category); params.set('folder',state.folderScope === 'all' ? '' : state.folderId || 'root'); } if (state.q) params.set('q',state.q); if (state.status) params.set('status',state.status); if (state.kind) params.set('kind',state.kind);
  try {
    const [result,folders] = await Promise.all([api(`/api/items?${params}`,{signal:controller.signal}),state.category !== 'all' ? api(`/api/folders?${new URLSearchParams({project:state.projectId,category:state.category})}`,{signal:controller.signal}) : Promise.resolve({folders:[]})]); if (sequence !== state.listSequence || state.section !== 'assets') return;
    state.loadingItems = false; state.folders = folders.folders || []; state.foldersTruncated = !!folders.truncated; state.items = result.items || []; state.total = result.total || 0; state.counts = result.categories || []; state.selectedIds = new Set([...state.selectedIds].filter(id => state.items.some(item => String(item.id) === String(id)))); renderItems(); renderNavigation();
    $('#searchTiming').textContent = state.q && result.elapsed_ms != null ? `${Math.round(result.elapsed_ms)} ms` : '';
    try { await groupController()?.refresh(); if (sequence === state.listSequence && state.section === 'assets') renderResourceGroups(); } catch(error) { report(error); }
  } catch(error) { if (error.name === 'AbortError' || sequence !== state.listSequence || state.section !== 'assets') return; state.loadingItems = false; state.items = []; updateSelection(); $('#resourceItems').innerHTML = emptyHtml('暂时没能读取资源',error.message,'refresh','重试','retry'); report(error); }
}
function renderQuery() { $('#activeQuery').hidden = !state.q; $('#activeQuery').innerHTML = `<span>检索：${escapeHtml(state.q)}</span><button class="icon-button" data-action="clear-search" aria-label="清除检索">${icon('close')}</button>`; }
function emptyHtml(title,description,iconName='folder',buttonLabel='',action='') { return `<div class="empty-state"><div class="empty-state-icon">${icon(iconName)}</div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p>${buttonLabel ? `<div class="empty-state-actions"><button class="button button-secondary" data-action="${action}">${escapeHtml(buttonLabel)}</button></div>` : ''}</div>`; }
function visualHtml(item) {
  const isMedia = ['image','video'].includes(item.kind); const isDocument = ['markdown','text','docx'].includes(item.kind);
  const thumb = isMedia ? `<img draggable="false" data-thumbnail="${escapeHtml(item.id)}" data-url="${escapeHtml(item.thumbnail_url || `/api/thumbnail/${encodeURIComponent(item.id)}`)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async">` : '';
  const document = isDocument ? `<div class="document-preview ${item.kind === 'docx' ? 'docx' : ''}">${icon(kindIcons[item.kind])}<span>${escapeHtml(kindLabels[item.kind])}</span></div>` : `<div class="card-fallback">${icon(kindIcons[item.kind])}</div>`;
  const duration = item.metadata?.duration; return `<div class="card-visual ${escapeHtml(item.kind)}">${document}${thumb}<span class="file-kind">${icon(kindIcons[item.kind])}${escapeHtml(item.ext?.replace('.','').toUpperCase() || kindLabels[item.kind] || 'FILE')}</span><span class="card-drag-handle" data-drag-file="${escapeHtml(item.id)}" draggable="false" role="button" tabindex="0" title="按住拖出真实文件（桌面版）" aria-label="拖出 ${escapeHtml(item.name)}">${icon('upload')}</span>${item.kind === 'video' ? `<span class="card-play">${icon('play')}</span>` : ''}${duration ? `<span class="card-duration">${escapeHtml(duration)} 秒</span>` : ''}</div>`;
}
function itemCheckbox(item) { return `<label class="item-selection"><input type="checkbox" data-select-item="${escapeHtml(item.id)}" aria-label="选择 ${escapeHtml(item.name)}" ${state.selectedIds.has(String(item.id)) ? 'checked' : ''}></label>`; }
function itemMenuButton(item) { const more=`<button class="icon-button resource-more-button" data-item-menu="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.name)} 文件选项" title="文件选项">${icon('more')}</button>`; return item.kind==='excalidraw'?`<span class="canvas-card-actions"><button type="button" class="icon-button" data-canvas-rename="${escapeHtml(item.id)}" title="重命名画板" aria-label="重命名 ${escapeHtml(item.name)}">${icon('file')}</button><button type="button" class="icon-button" data-canvas-trash="${escapeHtml(item.id)}" title="移入映序回收站（可恢复）" aria-label="删除 ${escapeHtml(item.name)}（可恢复）">${icon('trash')}</button>${more}</span>`:more; }
function cardHtml(item,board = false) { const metadata = item.metadata || {}; return `<article class="resource-card ${state.activeKey === `file:${item.id}` ? 'selected' : ''} ${state.selectedIds.has(String(item.id)) ? 'checked' : ''}" tabindex="0" role="button" draggable="true" data-item="${escapeHtml(item.id)}" aria-label="打开 ${escapeHtml(item.name)}" title="${escapeHtml(item.name)}">${itemCheckbox(item)}${itemMenuButton(item)}${visualHtml(item)}<div class="card-copy"><h3 class="card-name">${escapeHtml(item.name)}</h3><div class="card-meta">${statusHtml(item.status)}<span>${escapeHtml(item.folder_path || categoryLabel(item.category))}</span></div>${board && (metadata.shot_number || metadata.shot_size || metadata.duration) ? `<div class="board-shot-details">${[metadata.shot_number ? `镜 ${metadata.shot_number}` : '',metadata.shot_size,metadata.duration ? `${metadata.duration}s` : ''].filter(Boolean).map(value => `<span>${escapeHtml(value)}</span>`).join('')}</div>` : ''}${item.tags?.length ? `<div class="card-tags">${item.tags.slice(0,3).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</div>` : ''}</div></article>`; }
function rowHtml(item) { return `<div class="resource-row ${state.activeKey === `file:${item.id}` ? 'selected' : ''} ${state.selectedIds.has(String(item.id)) ? 'checked' : ''}" tabindex="0" role="button" draggable="true" data-item="${escapeHtml(item.id)}" aria-label="打开 ${escapeHtml(item.name)}">${itemCheckbox(item)}<div class="row-thumb">${icon(kindIcons[item.kind])}${['image','video'].includes(item.kind) ? `<img draggable="false" data-thumbnail="${escapeHtml(item.id)}" data-url="${escapeHtml(item.thumbnail_url || `/api/thumbnail/${encodeURIComponent(item.id)}`)}" alt="" loading="lazy" decoding="async" hidden>` : ''}</div><div class="row-copy"><div class="row-name">${escapeHtml(item.name)}</div><div class="row-tags">${escapeHtml((item.tags || []).join(' · ') || item.folder_path || kindLabels[item.kind] || '文件')}</div></div><span class="row-category">${escapeHtml(categoryLabel(item.category))}</span>${statusHtml(item.status)}<span class="row-date">${formatDate(item.updated || item.mtime)}</span>${itemMenuButton(item)}</div>`; }
function renderItems() {
  if (state.loadingItems) return;
  const root = $('#resourceItems'); $('#resourceCount').textContent = state.total; $('#resourceViewport').scrollTop = 0;
  if (!state.projectId) { root.className = 'resource-grid'; root.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${icon('folder')}</div><h3>创建一个项目</h3><p>按剧本、分镜、角色、场景和道具整理文件。</p><div class="empty-state-actions"><button class="button button-primary" data-action="new-project">${icon('plus')}创建项目</button><button class="button button-secondary" data-action="demo">打开示例</button></div></div>`; }
  else if (!state.items.length) { root.className = 'resource-grid'; const filtered = state.q || state.status || state.kind; root.innerHTML = emptyHtml(filtered ? '没有符合条件的文件' : '这个位置还没有文件',filtered ? '可以减少筛选条件，或选择“此分类全部”。' : '导入文件、新建文档，或把文件拖到这里。',filtered ? 'search' : 'folder',filtered ? '清除筛选' : '导入文件',filtered ? 'clear-filters' : 'import'); }
  else if (state.view === 'list') { root.className = 'resource-list'; root.innerHTML = '<div class="list-header"><span></span><span></span><span>资源名称</span><span>分类</span><span>制作状态</span><span>更新</span><span></span></div>' + state.items.map(rowHtml).join(''); }
  else if (state.view === 'board') { root.className = 'storyboard'; root.innerHTML = statuses.map(status => { const items = state.items.filter(item => (item.status || '待开始') === status); return `<section class="board-column"><div class="board-column-heading">${statusHtml(status)}<span class="board-count">${items.length}</span></div>${items.length ? items.map(item => cardHtml(item,true)).join('') : '<div class="board-empty">这个阶段还没有资源</div>'}</section>`; }).join(''); }
  else { root.className = 'resource-grid'; root.innerHTML = state.items.map(item => cardHtml(item)).join(''); }
  renderFolders(); updateSelection(); updatePagination(); observeThumbnails();
  renderResourceGroups();
}
function updatePagination() { const total = state.section === 'skills' ? (state.skillWorkflowTotal ?? state.skills.length) : state.total; const current = Math.floor(state.offset/state.limit)+1; const pages = Math.max(1,Math.ceil(total/state.limit)); $('#pageNumber').textContent = `${current} / ${pages}`; $('#previousPage').disabled = state.offset <= 0; $('#nextPage').disabled = state.offset + state.limit >= total; $('#resultSummary').textContent = total ? `第 ${state.offset+1}–${Math.min(state.offset+state.limit,total)} 项 · 共 ${total} 项${state.view === 'board' && state.section === 'assets' ? ' · 看板展示本页' : ''}` : '本地文件，安心创作'; }

function currentFolder() { return state.folders.find(folder => String(folder.id) === String(state.folderId)); }
function renderFolders() {
  const isCategory = state.section === 'assets' && state.category !== 'all' && !!state.projectId;
  const map = new Map(state.folders.map(folder => [String(folder.id),folder])); const chain = []; let folder = currentFolder();
  while (folder && chain.length < 40 && !chain.some(value => String(value.id) === String(folder.id))) { chain.unshift(folder); folder = map.get(String(folder.parent_id)); }
  $('#folderBreadcrumb').hidden = isCategory && !chain.length && !state.foldersTruncated;
  $('#folderBreadcrumb').innerHTML = isCategory ? (chain.length ? `<button data-folder-open="root" data-folder-drop="root" data-folder-category="${escapeHtml(state.category)}">${icon('folder')}${escapeHtml(categoryLabel(state.category))}</button>${chain.map(value => `<span class="breadcrumb-slash">/</span><button data-folder-open="${escapeHtml(value.id)}" data-folder-drop="${escapeHtml(value.id)}" data-folder-category="${escapeHtml(value.category)}">${escapeHtml(value.name)}</button>`).join('')}` : '') : `<span>${state.projectId ? '全部分类中的文件' : '先创建一个项目'}</span>`;
  const folderTerms = state.q.split(/\s+/).filter(term => term && !term.includes(':')).map(term => term.toLocaleLowerCase());
  const children = isCategory ? state.folders.filter(value => String(value.parent_id || '') === String(state.folderId || '') && folderTerms.every(term => `${value.name} ${value.folder_path || ''}`.toLocaleLowerCase().includes(term))) : [];
  const folderPages = Math.max(1,Math.ceil(children.length/12)); state.folderPage = Math.min(state.folderPage || 0,folderPages-1); const visibleChildren = children.slice(state.folderPage*12,state.folderPage*12+12);
  $('#folderStrip').hidden = !children.length;
  $('#folderStrip').innerHTML = visibleChildren.map(value => `<div class="folder-card" tabindex="0" role="button" data-folder-open="${escapeHtml(value.id)}" data-folder-drop="${escapeHtml(value.id)}" data-folder-category="${escapeHtml(value.category)}" aria-label="打开文件夹 ${escapeHtml(value.name)}">${icon('folder')}<span class="folder-card-copy"><strong>${escapeHtml(value.name)}</strong><small>${value.count || 0} 个文件</small></span><button class="icon-button folder-menu-button" data-folder-menu="${escapeHtml(value.id)}" title="文件夹选项" aria-label="${escapeHtml(value.name)} 文件夹选项">${icon('more')}</button></div>`).join('') + (folderPages > 1 ? `<div class="folder-pager"><span>${children.length} 个文件夹 · ${state.folderPage+1}/${folderPages}</span><button class="icon-button" data-folder-page="-1" title="上一页文件夹" ${state.folderPage === 0 ? 'disabled' : ''}>${icon('left')}</button><button class="icon-button" data-folder-page="1" title="下一页文件夹" ${state.folderPage >= folderPages-1 ? 'disabled' : ''}>${icon('chevron')}</button></div>` : '');
  if (state.foldersTruncated) $('#folderBreadcrumb').insertAdjacentHTML('beforeend','<span class="folder-limit-note">当前分类文件夹过多，仅展示索引中的前 5000 项</span>');
  $('#newFolderButton').disabled = !state.projectId; $('#sectionTitle').textContent = currentFolder()?.name || categoryLabel(state.category);
}
function updateSelection() {
  $('#batchPropertiesButton').disabled = !state.selectedIds.size || !!state.loadingItems;
  const count = state.selectedIds.size; $('#selectionCount').hidden = !count; $('#selectionCount').textContent = `已选 ${count} 项`; $('#moveSelectionButton').disabled = !count || !!state.loadingItems; $('#deleteSelectionButton').disabled = (!count && !state.folderId) || !!state.loadingItems;
  $('#deleteSelectionButton').innerHTML = `${icon('trash')}${count || !state.folderId ? '删除' : '删除文件夹'}`;
  const visibleCount = selectableResourceIds().length; $('#selectPageButton').disabled = !visibleCount || !!state.loadingItems; $('#selectPageButton').textContent = count && count === visibleCount ? '取消选择' : '全选本页';
  $$('#resourceItems [data-item]').forEach(node => node.classList.toggle('checked',state.selectedIds.has(String(node.dataset.item))));
  $$('[data-select-item]').forEach(input => input.checked = state.selectedIds.has(String(input.dataset.selectItem)));
  if (count && window.yingxuDesktopDrag && window.chrome?.webview?.postMessage) window.chrome.webview.postMessage({action:'prepare-drag-files',ids:[...state.selectedIds].slice(0,200)});
}
function selectResource(id,event = {},toggle = false) {
  id = String(id);
  // Use displayed order, including status columns in board view.
  const ids = $$('#resourceItems [data-item]').filter(node => !node.hasAttribute?.('data-yx-group-hidden')).map(node => String(node.dataset.item));
  const end = ids.indexOf(id); if (end < 0) return;
  const start = ids.indexOf(state.selectionAnchor);
  if (event.shiftKey && start >= 0) {
    if (!event.ctrlKey && !event.metaKey) state.selectedIds.clear();
    ids.slice(Math.min(start,end),Math.max(start,end)+1).forEach(value => state.selectedIds.add(value));
  } else {
    if (toggle || event.ctrlKey || event.metaKey) {
      if (state.selectedIds.has(id)) state.selectedIds.delete(id); else state.selectedIds.add(id);
    } else { state.selectedIds.clear(); state.selectedIds.add(id); }
    state.selectionAnchor = id;
  }
  updateSelection();
}
async function openFolder(id) {
  const next = id === 'root' ? null : id; if (String(next || '') !== String(state.folderId || '') && !await guardProperties()) return;
  state.folderId = next; state.folderPage = 0; state.folderScope = 'current'; state.offset = 0; state.selectedIds.clear(); configureSection(); await loadItems(); if (!activeTab()) renderInspector();
}
async function batchPropertiesDialog(ids = [...state.selectedIds], focus = 'tags') {
  if (state.section !== 'assets' || !state.projectId || state.loadingItems || state.batchPropertiesOpening || $('#appDialog').open) return;
  const projectId = state.projectId, visible = new Set(selectableResourceIds());
  const selected = [...new Set(ids.map(String))];
  if (!selected.length) return;
  if (selected.length > 200 || selected.some(id => !visible.has(id) || !state.items.some(item => String(item.id) === id && String(item.project_id) === String(projectId)))) throw new Error('所选素材已变化，请重新选择后批量编辑。');
  state.batchPropertiesOpening = true;
  try {
    for (const tab of fileTabs(selected)) {
      if (tab.loading || tab.error || !tab.detailReady) throw new Error('所选素材信息尚未载入，请稍后重试。');
      if (tab.saving || tab.propertiesSaving || !await guardProperties(tab)) return;
    }
    if (state.projectId !== projectId || state.section !== 'assets' || $('#appDialog').open) return;
    if (selected.some(id => !selectableResourceIds().includes(id))) throw new Error('所选素材已不在当前列表，请重新选择后批量编辑。');
    let submitting = false;
    showDialog({title:`批量编辑 ${selected.length} 项素材`,subtitle:'仅修改下方指定的信息；新增标签会保留每项素材原有的标签。',submit:'应用到所选素材',body:`<div class="field"><label for="batchTags">添加标签</label><input id="batchTags" name="tags_add" placeholder="多个标签用逗号分隔，留空则不修改" maxlength="5000" ${focus === 'tags' ? 'autofocus' : ''}></div><div class="field"><label for="batchStatus">制作状态</label><select id="batchStatus" name="status" ${focus === 'status' ? 'autofocus' : ''}><option value="">保持各自状态</option>${statuses.map(status => `<option value="${escapeHtml(status)}">${escapeHtml(status)}</option>`).join('')}</select></div>`,onSubmit:async form => {
      if (submitting) return false;
      if (state.projectId !== projectId || state.section !== 'assets') throw new Error('当前项目已变化，请重新选择素材。');
      if (state.loadingItems || selected.some(id => !selectableResourceIds().includes(id))) throw new Error('所选素材已不在当前列表，请重新选择后批量编辑。');
      if (fileTabs(selected).some(tab => tab.loading || tab.error || !tab.detailReady || tab.saving || tab.propertiesSaving || tab.propertiesDirty || !markdownInputReady(tab))) throw new Error('所选素材信息尚未载入或正在编辑，请载入并保存制作信息后重试。');
      const data = new FormData(form), tags = [...new Set(String(data.get('tags_add') || '').split(/[,，\n]/).map(value => value.trim()).filter(Boolean))];
      const status = String(data.get('status') || '');
      if (!tags.length && !status) throw new Error('请添加标签或选择制作状态。');
      if (tags.length > 50 || tags.some(tag => [...tag].length > 80)) throw new Error('最多添加 50 个标签，每个标签最多 80 字。');
      if (status && !statuses.includes(status)) throw new Error('请选择有效的制作状态。');
      const body = {project_id:projectId,ids:selected}; if (tags.length) body.tags_add = tags; if (status) body.status = status;
      submitting = true;
      try {
        const result = await api('/api/items/batch-properties',{method:'POST',body});
        for (const updated of result.items) {
          for (const tab of fileTabs([updated.id])) {
            tab.item = {...tab.item,status:updated.status,tags:updated.tags,updated:updated.updated};
            if (!tab.propertiesDirty) tab.propertiesDraft = null;
          }
        }
        persistDrafts(true); renderTabs(); renderInspector(); if (activeTab()) renderEditorStatus(activeTab());
        await refreshProjects().catch(report); if (state.projectId === projectId && state.section === 'assets') await loadItems().catch(report);
        toast(`已更新 ${result.items.length} 项素材。`);
      } finally { submitting = false; }
    }});
  } finally { state.batchPropertiesOpening = false; }
}
function folderOptions(folders,selected) { return '<option value="">分类根目录</option>' + [...folders].sort((a,b) => String(a.relative_path || a.folder_path || a.name).localeCompare(String(b.relative_path || b.folder_path || b.name),'zh-CN')).map(folder => `<option value="${escapeHtml(folder.id)}" ${String(selected) === String(folder.id) ? 'selected' : ''}>${escapeHtml(folder.folder_path || folder.relative_path || folder.name)}</option>`).join(''); }
async function folderChoices(projectId,category) { const result = await api(`/api/folders?${new URLSearchParams({project:projectId,category})}`); return result.folders || []; }
function bindFolderSelector(dialog,categorySelector,folderSelector,projectId,initialCategory,initialFolderId) {
  let request = 0; const modal = state.modalSequence;
  const populate = async () => { const sequence = ++request; const category = $(categorySelector).value; const select = $(folderSelector); select.disabled = true; select.dataset.loadState = 'loading';
    try { const folders = await folderChoices(projectId,category); if (dialog.open && state.modalSequence === modal && sequence === request) { if (category === initialCategory && initialFolderId && !folders.some(folder => String(folder.id) === String(initialFolderId))) throw new Error('原文件夹已不存在，请重新选择创建位置。'); select.innerHTML = folderOptions(folders,category === initialCategory ? initialFolderId : null); select.dataset.loadState = 'ready'; } }
    catch(error) { if (dialog.open && state.modalSequence === modal && sequence === request) { select.dataset.loadState = 'error'; $('#dialogError').textContent = error.message; $('#dialogError').hidden = false; } }
    finally { if (dialog.open && state.modalSequence === modal && sequence === request) select.disabled = false; }
  }; $(categorySelector).addEventListener('change',populate); populate();
}
function requireFolderSelection(selector) { const select = $(selector); if (select.disabled || select.dataset.loadState === 'loading') throw new Error('文件夹列表正在加载，请稍后重试。'); if (select.dataset.loadState === 'error') throw new Error('文件夹列表未能读取，请重新选择分类或重新打开此窗口。'); }
let entityCreationBusy=false, pendingProjectCreation=null, pendingCreatedProject=null, pendingCreatedCanvas=null;
const entityCreationTimes={project:0,canvas:0};
async function newCanvasDialog(location) {
  if(entityCreationBusy || Date.now()-entityCreationTimes.canvas<600)return false;
  entityCreationBusy=true;
  const target={...(location||{project_id:state.projectId,category:state.category,folder_id:state.folderId})};
  try{
    if(!await guardProperties())return false;
    if(!target.project_id&&!pendingCreatedCanvas){toast('先新建或打开一个项目，再添加画板。','info');return false;}
    entityCreationTimes.canvas=Date.now();
    if(!pendingCreatedCanvas){const category=target.category==='all'?'unclassified':target.category||'unclassified';pendingCreatedCanvas=await api('/api/items',{method:'POST',body:{project_id:target.project_id,category,folder_id:target.folder_id||null,format:'excalidraw'}});}
    const item=pendingCreatedCanvas;
    state.projectId=item.project_id;storage.set('yingxu:project',String(item.project_id));state.section='assets';state.category=item.category;state.folderId=item.folder_id||null;state.folderScope='current';state.offset=0;state.selectedIds.clear();
    await refreshProjects();renderNavigation();renderHero();configureSection();await loadItems();await openItem(item.id);
    if(activeTab()?.id!==item.id||activeTab()?.error)throw Error('画板暂时未能打开。');
    pendingCreatedCanvas=null;toast('画板已创建。可随时重命名；保存会更新这张画板。');return true;
  }catch(error){report(new Error(pendingCreatedCanvas?`画板已创建，打开未完成；再次点击新建只会重试打开这张画板。${error.message||''}`:`${error.message||'创建未完成。'} 如连接中断，请先在资源区核对，再重新创建。`));return false;}
  finally{entityCreationBusy=false;}
}
const canvasTabs = new Set();
async function newXmindDialog(location) {
  if (!await guardProperties()) return;
  const target = {...(location || {project_id:state.projectId,category:state.category,folder_id:state.folderId})};
  const category = target.category === 'all' ? 'unclassified' : target.category;
  let created = null;
  showDialog({title:'新建 XMind 思维导图',subtitle:`保存为 .xmind 文件 · ${categoryLabel(category)}`,submit:'创建并打开',body:'<div class="field"><label for="xmindName">思维导图名称</label><input id="xmindName" name="name" value="未命名思维导图" maxlength="100" required autofocus></div>',onSubmit:async form => {
    created ||= await api('/api/items',{method:'POST',body:{project_id:target.project_id,category,folder_id:target.folder_id || null,name:new FormData(form).get('name'),format:'xmind'}});
    state.projectId=target.project_id;storage.set('yingxu:project',String(target.project_id));state.section='assets';state.category=category;state.folderId=target.folder_id || null;state.folderScope='current';state.offset=0;state.selectedIds.clear();
    await refreshProjects();renderNavigation();renderHero();await loadItems();await openItem(created.id);
  }});
}
let activeXmindEditorTab = null;
function flushCanvas(tab) { if (tab?.canvasEditor) { const value=tab.canvasEditor.getValue(); if (value && value!==tab.draft) { tab.draft=value;markDirty(tab); } } }

async function newFolderDialog(location = null) {
  if (!state.projectId) return newProjectDialog(); if (!await guardProperties()) return;
  const target = location || {project_id:state.projectId,category:state.category,folder_id:state.folderId};
  const initial = target.category === 'all' ? 'unclassified' : target.category; const projectId = target.project_id; const parentId = target.folder_id || null;
  const dialog = showDialog({title:'新建文件夹',subtitle:'用第 1 集、共用角色等子文件夹继续组织项目。',submit:'创建文件夹',body:`<div class="field"><label for="folderName">文件夹名称</label><input id="folderName" name="name" placeholder="例如：第 1 集、共用角色" required maxlength="100" autofocus></div><div class="field"><label for="folderCategory">分类</label><select id="folderCategory" name="category">${optionHtml(categoryDefs.filter(value => value.key !== 'all'),initial)}</select></div><div class="field"><label for="folderParent">创建在</label><select id="folderParent" name="parent_id">${folderOptions(state.category === initial ? state.folders : [],parentId)}</select></div>`,onSubmit:async form => { requireFolderSelection('#folderParent'); const data = new FormData(form); const category = data.get('category'); const created = await api('/api/folders',{method:'POST',body:{project_id:projectId,category,parent_id:data.get('parent_id') || null,name:String(data.get('name')).trim()}}); state.projectId = projectId; state.section = 'assets'; state.category = category; state.folderId = data.get('parent_id') || null; state.folderScope = 'current'; state.offset = 0; state.selectedIds.clear(); renderNavigation(); renderHero(); await loadItems(); toast(`已创建文件夹「${created.name}」。`); }});
  bindFolderSelector(dialog,'#folderCategory','#folderParent',projectId,initial,parentId);
}

function hideMenu(restoreFocus = false) { const anchor = state.menu?.anchor; $('#resourceMenu').hidden = true; state.menu = null; if (restoreFocus) anchor?.focus(); }
function menuCommands(kind,item,count,busy) {
  const create = [['new-note','新建笔记','script'],['new-folder',kind === 'folder' ? '新建子文件夹' : '新建文件夹','folder'],['new-canvas','新建画板','board'],['new-xmind','新建 XMind 思维导图','board']];
  let commands;
  if (kind === 'reader') commands = [['return-list','返回列表','left']];
  else if (kind === 'location') commands = [...create,null,['paste-files','粘贴文件','copy','Ctrl+V'],null,['reveal-location','在资源管理器中打开','folder']];
  else if (kind === 'folder') commands = [['open-folder','在映序中进入','open'],null,...create,null,['paste-files','粘贴到此文件夹','copy','Ctrl+V'],null,['reveal-folder','在资源管理器中打开','folder'],['rename-folder','重命名文件夹','file'],null,['trash-folder','移入回收站','trash']];
  else if (kind === 'project') commands = [['new-note','新建笔记','script'],['new-xmind','新建 XMind 思维导图','board'],null,['rename-project','重命名项目','file'],['classify-project','移到项目分类…','folder'],null,['reveal-project','在资源管理器中打开','folder'],null,['trash-project','移入回收站','trash']];
  else if (kind === 'workflow-skill') commands = [['open-workflow-skill','打开 SKILL','skills'],...(state.bootstrap?.capabilities?.skill_organization ? [['organize-skill','分类、标签与备注…','folder']] : [])];
  else if (kind === 'skill') commands = [['open-skill','打开 SKILL','skills'],...(state.bootstrap?.capabilities?.skill_organization && state.bootstrap?.capabilities?.skill_collections ? [['organize-skill','分类、标签与备注…','folder']] : []),['reveal-skill','在资源管理器中显示','folder'],null,['trash-skill',item?.editable ? '删除自建 SKILL' : '隐藏这个 SKILL','trash']];
  else if (count > 1) commands = [['batch-tags',`添加标签（${count} 项）`,'plus'],['batch-status',`修改状态（${count} 项）`,'check'],['group-items',`合为素材组（${count} 项）`,'folder'],null,['move-items',`移动 ${count} 项…`,'move'],null,['trash-items',`移入回收站（${count} 项）`,'trash','Del']];
  else commands = [['open-item','打开','file'],['reveal-item','在资源管理器中显示','folder'],null,['batch-tags','添加标签…','plus'],['batch-status','修改制作状态…','check'],['move-items','移动到…','move'],['rename-item','重命名文件','file'],null,['trash-items','移入回收站','trash','Del']];
  return commands.map(command => command && [...command,busy && !/^(open-|reveal-)/.test(command[0])]);
}
function showMenu(anchor,kind,id,point = null) {
  const item = kind === 'skill' ? state.skills.find(value => String(value.id) === String(id)) || state.tabs.find(tab => tab.source === 'skill' && String(tab.id) === String(id))?.item : null;
  const ids = kind === 'item' ? (state.selectedIds.has(String(id)) ? [...state.selectedIds] : [String(id)]) : [];
  const busy = !!(state.loadingItems || state.uploading || state.modalBusy || state.exitBusy || state.jobs.size || state.batchPropertiesOpening);
  const commands = menuCommands(kind,item,ids.length,busy);
  const folder = kind === 'folder' ? state.folders.find(value => String(value.id) === String(id)) : null;
  const resource = kind === 'item' ? state.items.find(value => String(value.id) === String(id)) : null;
  const location = kind === 'location' ? {...id} : kind === 'project' ? {project_id:id,category:'scripts',folder_id:null} : {project_id:state.projectId,category:folder?.category || resource?.category || state.category,folder_id:kind === 'folder' ? id : resource ? resource.folder_id : state.folderId};
  const menu = $('#resourceMenu'); state.menu = {kind,id,ids,projectId:state.projectId,location,anchor};
  menu.innerHTML = commands.map(entry => {
    if (!entry) return '<div class="menu-divider" role="separator"></div>';
    const [command,label,iconName] = entry, disabled = entry.at(-1), shortcut = typeof entry[3] === 'string' ? entry[3] : '';
    return `<button type="button" role="menuitem" data-menu-command="${command}" class="${command.startsWith('trash-') ? 'menu-danger' : ''}" ${disabled ? 'disabled aria-disabled="true" title="正在处理资源，请稍后操作"' : ''}>${icon(iconName)}<span>${label}</span>${shortcut ? `<kbd>${shortcut}</kbd>` : ''}</button>`;
  }).join('');
  menu.hidden = false; const rect = anchor.getBoundingClientRect(); menu.style.left = `${Math.max(8,Math.min(point ? point.x : rect.right-menu.offsetWidth,window.innerWidth-menu.offsetWidth-10))}px`; menu.style.top = `${Math.max(8,Math.min(point ? point.y : rect.bottom+5,window.innerHeight-menu.offsetHeight-10))}px`; $('button:not(:disabled)',menu)?.focus();
}
function contextMenuTarget(target) {
  if (target.closest('input,textarea,select,[contenteditable],#appDialog,#resourceMenu')) return null;
  const reader = target.closest('#editor');
  if (reader && readingDocument(activeTab()) && !target.closest('a,button,video,audio,iframe') && !window.getSelection?.()?.toString()) return {anchor:reader,kind:'reader',id:state.activeKey};
  for (const [selector,kind,attribute] of [['[data-folder-open]','folder','data-folder-open'],['.resource-card[data-item],.resource-row[data-item]','item','data-item'],['.project-row','project',null],['[data-workflow-collection]','workflow-skill','data-workflow-collection'],['[data-skill]','skill','data-skill']]) {
    const anchor = target.closest(selector);
    if (anchor) { const id = attribute ? anchor.getAttribute(attribute) : $('[data-project]',anchor)?.dataset.project; if (kind === 'folder' && id === 'root') return {anchor,kind:'location',id:{project_id:state.projectId,category:anchor.dataset.folderCategory || state.category}}; if (id) return {anchor,kind,id}; }
  }
  const category = target.closest('[data-category]');
  if (category && state.projectId) return {anchor:category,kind:'location',id:{project_id:state.projectId,category:category.dataset.category}};
  const area = target.closest('#resourceViewport,#folderStrip,#folderToolbar');
  if (area && state.section === 'assets' && state.projectId) return {anchor:area,kind:'location',id:{project_id:state.projectId,category:state.category,folder_id:state.folderId}};
  return null;
}
async function runMenu(command,context) {
  const id = context.id;
  try {
    if (command === 'return-list') return returnToResourceList(id);
    if (command === 'new-canvas') return newCanvasDialog(context.location);
    if (command === 'new-xmind') return newXmindDialog(context.location);
    if (command === 'new-folder') return newFolderDialog(context.location);
    if (command === 'paste-files') return pasteResourceFiles(context.location);
    if (command === 'new-note') return newItemDialog(null,{note:true,location:context.location});
    if (command === 'organize-skill') return workflowController()?.action('organize',id);
    if (command === 'open-workflow-skill') return workflowController()?.action('open',id);
    if (command === 'open-item') return openItem(id); if (command === 'open-skill') return openSkill(id); if (command === 'open-folder') return openFolder(id);
    if (command === 'reveal-skill') return api('/api/open-folder',{method:'POST',body:{skill_id:id}});
    if (command === 'reveal-item') return api('/api/open',{method:'POST',body:{id,action:'reveal'}});
    if (command === 'reveal-project') return api('/api/open-folder',{method:'POST',body:{project_id:id}});
    if (command === 'reveal-folder') return api('/api/open-folder',{method:'POST',body:{project_id:context.projectId,folder_id:id}});
    if (command === 'reveal-location') return api('/api/open-folder',{method:'POST',body:id});
    if (command === 'classify-project') return projectLibraryDialog(id);
    if (command === 'rename-project') return projectRenameDialog(id); if (command === 'rename-folder') return folderRenameDialog(id);
    if (command === 'rename-item') { await openItem(id); if (String(activeTab()?.id) === String(id)) return renameDialog(); return; }
    const ids = context.ids || (state.selectedIds.has(String(id)) ? [...state.selectedIds] : [id]);
    if (command === 'batch-tags' || command === 'batch-status') return batchPropertiesDialog(ids,command === 'batch-status' ? 'status' : 'tags');
    if (command === 'group-items') return groupController()?.create(ids); if (command === 'manage-groups') return groupController()?.open();
    if (command === 'move-items') return moveDialog(ids); if (command === 'trash-items') return trashItems(ids);
    if (command === 'trash-project') return trashProject(id); if (command === 'trash-folder') return trashFolder(id); if (command === 'trash-skill') return trashSkill(id);
  } catch(error) { report(error); }
}
async function guardVideoReview(tab) {
  if (tab.videoReviewSaving) { toast('审片记录正在保存，请稍后继续。','info'); return false; }
  if (!tab.videoReviewDirty) return true;
  const choice=await choose('审片记录尚未保存',`先处理「${tab.item.name}」的标记与入出点。`,[{key:'cancel',label:'继续审片',style:'ghost'},{key:'discard',label:'放弃记录修改',style:'secondary'},{key:'save',label:'保存记录',style:'primary'}]);
  if(!tabStillOpen(tab)||!choice||choice==='cancel'||tab.videoReviewSaving)return false;
  if(choice==='save' && !await tab.saveVideoReview?.())return false;
  if(choice==='discard')tab.discardVideoReview?.();
  return !tab.videoReviewDirty && !tab.videoReviewSaving;
}
async function prepareTabs(tabs, {exiting = false} = {}) {
  const discardedCanvases = new Set(); let prepared = false;
  try {
    if (tabs.some(tab => !tabStillOpen(tab) || tab.loading || tab.saving || tab.propertiesSaving || tab.videoReviewSaving || !markdownInputReady(tab))) return false;
    if (!exiting && tabs.some(tab => (tab.error || tab.unappliedDraft) && state.drafts[tab.key])) { toast('文件尚未恢复草稿，请重新载入后再整理。','info'); return false; }
    for (const tab of tabs) {
      if (!await guardVideoReview(tab)) return false;
      if (!await guardProperties(tab)) return false;
      if (!tabStillOpen(tab) || tab.loading) return false;
      if (tab.dirty) {
        const choice = await choose('文档还有未保存的修改',`先处理「${tab.item.name}」的修改，再继续。`,[{key:'cancel',label:'继续编辑',style:'ghost'},{key:'discard',label:'放弃修改',style:'secondary'},{key:'save',label:'保存文档',style:'primary'}]);
        if (!tabStillOpen(tab) || !choice || choice === 'cancel' || tab.loading || tab.saving || tab.propertiesSaving || !markdownInputReady(tab)) return false;
        if (choice === 'save' && !await saveTab(tab)) return false;
        if (!tabStillOpen(tab)) return false;
        if (choice === 'discard') {
          // Destroy the discarded scene so a later flush cannot restore it.
          if (tab.canvasEditor) { discardedCanvases.add(tab); tab.canvasEditor.destroy(); tab.canvasHost?.remove(); delete tab.canvasEditor; delete tab.canvasHost; canvasTabs.delete(tab); }
          tab.dirty = false; tab.draft = String(tab.content?.content || '');
          tab.paragraphs = (tab.content?.paragraphs || []).map(paragraph => ({...paragraph})); delete state.drafts[tab.key];
        }
      }
    }
    persistDrafts(true); renderTabs();
    if (tabs.some(tab => !tabStillOpen(tab) || tab.loading || !markdownInputReady(tab) || tab.dirty || tab.propertiesDirty || tab.saving || tab.propertiesSaving || tab.videoReviewDirty || tab.videoReviewSaving)) return false;
    if (!exiting && tabs.includes(activeTab())) { renderEditorBody(activeTab()); renderEditorStatus(activeTab()); }
    prepared = true; return true;
  } finally {
    // Moving/deleting also prepares tabs; cancelling a later tab must leave
    // the explicitly discarded active canvas usable with its saved content.
    if (!prepared && discardedCanvases.has(activeTab()) && !activeTab().canvasEditor) renderWorkspace();
  }
}
function fileTabs(ids) { const keys = new Set(ids.map(String)); return state.tabs.filter(tab => tab.source === 'file' && keys.has(String(tab.id))); }
function removeOpenTabs(tabs) {
  const removable = new Set(tabs.filter(tab => tabStillOpen(tab) && !tab.loading && !tab.dirty && !tab.propertiesDirty && !tab.saving && !tab.propertiesSaving && !tab.videoReviewDirty && !tab.videoReviewSaving && !state.drafts[tab.key]));
  if (removable.size < tabs.length) toast('仍有载入中或新修改的标签，草稿已保留，请核对。','info');
  const removedActive = removable.has(activeTab());
  state.tabs = state.tabs.filter(tab => !removable.has(tab));
  if (removedActive) state.activeKey = state.tabs.at(-1)?.key || null;
  persistDrafts(true); renderWorkspace();
}
async function refreshOpenItems(projectId) {
  const tabs = state.tabs.filter(tab => tab.source === 'file' && !tab.loading && (!projectId || String(tab.item.project_id) === String(projectId)));
  for (let index = 0; index < tabs.length; index += 4) { const batch = tabs.slice(index,index+4); const results = await Promise.allSettled(batch.map(tab => api(`/api/items/${encodeURIComponent(tab.id)}`))); results.forEach((result,i) => { if (result.status === 'fulfilled') batch[i].item = result.value; else report(result.reason); }); }
  renderTabs(); renderInspector();
}
async function moveDialog(ids,targetProjectId = null) {
  if (state.moveDialogOpening || state.moveBusy || state.migrationBusy || state.exitBusy || state.uploading || state.modalBusy || $('#appDialog').open) return;
  state.moveDialogOpening = true;
  try {
  if (!ids.length || !await prepareTabs(fileTabs(ids))) return;
  const sample = state.items.find(item => String(item.id) === String(ids[0])) || state.tabs.find(tab => String(tab.id) === String(ids[0]))?.item; if (!sample) throw new Error('请重新选择要移动的文件。');
  const projectId = targetProjectId || sample.project_id, initial = sample.category || 'references'; let sequence = 0;
  if (!state.projects.some(project => String(project.id) === String(projectId))) throw new Error('目标项目已不存在，请重新选择。');
  const projects = state.projects.map(project => ({key:project.id,label:project.name}));
  const dialog = showDialog({title:ids.length === 1 ? '移动文件' : `移动 ${ids.length} 个文件`,subtitle:'选择目标项目、分类和文件夹。项目内文件会实际移到目标目录。外部引用请先通过导入复制进项目。',submit:'移动到这里',body:`<div class="field"><label for="moveProject">目标项目</label><select id="moveProject" name="target_project_id">${optionHtml(projects,projectId)}</select></div><div class="field"><label for="moveCategory">目标分类</label><select id="moveCategory" name="category">${optionHtml(categoryDefs.filter(value => value.key !== 'all'),initial)}</select></div><div class="field"><label for="moveFolder">目标文件夹</label><select id="moveFolder" name="folder_id" disabled><option value="">正在读取文件夹…</option></select></div><p class="dialog-hint">同项目遇到同名文件时，可选择自动改名保留两份或跳过。跨项目移动时，有关联的文件或素材组可能需要一起选择；移动成功后关闭这些文件的预览标签。外部工具或非 Markdown 文件内的旧链接需自行核对。</p>`,onSubmit:async form => { requireFolderSelection('#moveFolder'); const data = new FormData(form); return await performMove(ids,data.get('category'),data.get('folder_id') || null,data.get('target_project_id')); }});
  const modal = state.modalSequence;
  const populate = async () => {
    const seq = ++sequence, category = $('#moveCategory').value, target = $('#moveProject').value;
    $('#moveFolder').disabled = true; $('#moveFolder').innerHTML = '<option value="">正在读取文件夹…</option>';
    try {
      const folders = await folderChoices(target,category);
      if (dialog.open && state.modalSequence === modal && seq === sequence) { $('#moveFolder').innerHTML = folderOptions(folders,null); $('#moveFolder').disabled = false; }
    } catch(error) { if (dialog.open && state.modalSequence === modal && seq === sequence) { $('#dialogError').textContent = error.message; $('#dialogError').hidden = false; } }
  };
  $('#moveProject').addEventListener('change',populate); $('#moveCategory').addEventListener('change',populate); await populate();
  } finally { state.moveDialogOpening = false; }
}
function chooseMoveConflict(conflicts) {
  // Use a separate modal so a move submitted from appDialog keeps its form and error handler.
  return new Promise(resolve => {
    const dialog = document.createElement('dialog'); dialog.className = 'app-dialog';
    dialog.setAttribute('aria-label','目标文件夹已有同名文件');
    dialog.innerHTML = `<div class="dialog-heading"><div><h2>目标文件夹已有同名文件</h2><p>尚未移动任何文件。自动改名会为移入的文件添加编号，保留两份文件；跳过只移动没有冲突的文件。</p></div></div><div class="dialog-body" style="overflow:auto"><ul>${conflicts.map(value => `<li><strong>${escapeHtml(value.name)}</strong><br><small>来源：${escapeHtml(value.source)}<br>目标：${escapeHtml(value.target)}</small></li>`).join('')}</ul></div><div class="dialog-actions"><button type="button" class="button button-ghost" data-move-choice="cancel">取消</button><button type="button" class="button button-secondary" data-move-choice="rename">自动改名并移动</button><button type="button" class="button button-primary" data-move-choice="skip" autofocus>跳过同名项，移动其余</button></div>`;
    let choice = null;
    dialog.addEventListener('keydown',event => event.stopPropagation());
    dialog.querySelectorAll('[data-move-choice]').forEach(button => button.addEventListener('click',() => { choice = button.dataset.moveChoice; dialog.close(); }));
    dialog.addEventListener('close',() => { dialog.remove(); resolve(choice); },{once:true});
    document.body.append(dialog); dialog.showModal();
  });
}
async function performMove(ids,category,folderId,targetProjectId = null) {
  if (state.moveBusy || state.migrationBusy || state.uploading || state.exitBusy) throw new Error('当前操作尚未完成，请稍后再移动文件。');
  if (!ids.length) return false;
  ids = [...ids];
  state.moveBusy = true;
  try {
    if (!await prepareTabs(fileTabs(ids))) return false;
    if (state.migrationBusy || state.uploading || state.exitBusy) throw new Error('当前操作尚未完成，请稍后再移动文件。');
    const tabs = fileTabs(ids), sample = state.items.find(item => String(item.id) === String(ids[0])) || tabs[0]?.item;
    const crossProject = targetProjectId && String(targetProjectId) !== String(sample?.project_id || state.projectId);
    const body = {ids,category,folder_id:folderId || null}; if (targetProjectId) body.target_project_id = targetProjectId;
    let result;
    try { result = await api('/api/move',{method:'POST',body}); }
    catch(error) {
      if (crossProject || error.status !== 409 || error.code !== 'move_name_conflict' || !Array.isArray(error.conflicts) || !error.conflicts.length) throw error;
      const conflict = await chooseMoveConflict(error.conflicts);
      if (!['rename','skip'].includes(conflict)) return false;
      if (state.migrationBusy || state.uploading || state.exitBusy) throw new Error('当前操作尚未完成，请稍后再移动文件。');
      if (!await prepareTabs(fileTabs(ids))) return false;
      if (state.migrationBusy || state.uploading || state.exitBusy) throw new Error('当前操作尚未完成，请稍后再移动文件。');
      // Only this explicit precommit refusal permits one user-confirmed retry.
      result = await api('/api/move',{method:'POST',body:{...body,conflict}});
    }
    if (crossProject) {
      const changed = tabs.filter(tab => tab.dirty || tab.propertiesDirty || tab.saving || tab.propertiesSaving || tab.videoReviewDirty || tab.videoReviewSaving || tab.markdownEditor?.isComposing());
      removeOpenTabs(tabs.filter(tab => !changed.includes(tab)));
      if (changed.length) toast('文件已移动，稍后输入的草稿仍保留在标签中，请核对后保存。','info',9000);
    }
    for (const item of result.items || []) {
      const tab = state.tabs.find(tab => tab.source === 'file' && String(tab.id) === String(item.id));
      if (tab) { tab.item = {...tab.item,...item}; if (result.content_changed?.includes(item.id) && tab.dirty) tab.conflict = true; }
    }
    state.selectedIds.clear();
    // A display refresh failure must not leave an already committed move ready to submit again.
    try { await refreshProjects({preserveLocation:true}); if (state.section === 'assets') await loadItems(); }
    catch { toast('移动请求已处理，但列表刷新未完成，请刷新列表查看结果，无需重复移动。','info',9000); }
    const skipped = new Set((result.skipped_ids || []).map(String));
    if (skipped.size && state.section === 'assets') { state.selectedIds = new Set(state.items.filter(item => skipped.has(String(item.id))).map(item => String(item.id))); updateSelection(); }
    renderTabs(); renderInspector();
    const stats = result.stats || {}; toast(`${stats.skipped && !stats.moved ? '未移动文件' : '整理完成'}${stats.moved ? `：${stats.moved} 个项目文件已移动` : ''}${stats.renamed ? `，其中 ${stats.renamed} 个已自动改名` : ''}${stats.skipped ? `，${stats.skipped} 个同名文件已跳过` : ''}${stats.unchanged ? `，${stats.unchanged} 个文件已在目标位置` : ''}${stats.referenced ? `，${stats.referenced} 个外部引用保留原位` : ''}。`);
    for (const warning of result.warnings || []) toast(warning,'info',9000);
    return true;
  } finally { state.moveBusy = false; }
}

async function projectRenameDialog(id) {
  const project = state.projects.find(value => String(value.id) === String(id)); if (!project) return;
  let composing=false;
  const dialog=showDialog({title:'编辑项目',subtitle:'修改显示名称和简介，项目磁盘目录保持不变。',submit:'保存',body:`<div class="field"><label for="renameProjectName">项目名称</label><input id="renameProjectName" name="name" value="${escapeHtml(project.name)}" required maxlength="80"></div><div class="field"><label for="renameProjectDescription">简介</label><textarea id="renameProjectDescription" name="description">${escapeHtml(project.description || '')}</textarea></div>`,onSubmit:async form => { if(composing){toast('请先确认正在输入的名称。','info');return false;} const data = new FormData(form); await api(`/api/projects/${encodeURIComponent(id)}`,{method:'PATCH',body:{name:String(data.get('name')).trim(),description:String(data.get('description')).trim()}}); await refreshProjects(); renderInspector(); toast('项目已更新。'); }});
  const input=$('#renameProjectName',dialog);input?.addEventListener('compositionstart',()=>{composing=true;});input?.addEventListener('compositionend',()=>{composing=false;});
}
function descendantFolderIds(id) { const result = new Set([String(id)]); let changed = true; while (changed && result.size <= state.folders.length) { changed = false; for (const folder of state.folders) if (result.has(String(folder.parent_id)) && !result.has(String(folder.id))) { result.add(String(folder.id)); changed = true; } } return result; }
async function folderRenameDialog(id) {
  const folder = state.folders.find(value => String(value.id) === String(id)); if (!folder) return; const descendants = descendantFolderIds(id); const tabs = state.tabs.filter(tab => tab.source === 'file' && descendants.has(String(tab.item.folder_id))); if (!await prepareTabs(tabs)) return;
  showDialog({title:'重命名文件夹',subtitle:'项目里的真实目录也会改名，外部软件使用的旧路径需要同步更新。',submit:'重命名',body:`<div class="field"><label for="renameFolderName">文件夹名称</label><input id="renameFolderName" name="name" value="${escapeHtml(folder.name)}" required maxlength="100"></div>`,onSubmit:async form => { await api(`/api/folders/${encodeURIComponent(id)}`,{method:'PATCH',body:{name:String(new FormData(form).get('name')).trim()}}); await refreshOpenItems(folder.project_id); await loadItems(); toast('文件夹已重命名。'); }});
}
function undoToast(message,result,kind) {
  const id = result.batch_id || result.id; if (!id) { toast(message); return; }
  const node = document.createElement('div'); node.className = 'toast undo-toast'; node.innerHTML = `${icon('trash')}<span>${escapeHtml(message)}</span><button class="button button-ghost button-small" data-restore-id="${escapeHtml(id)}" data-restore-kind="${escapeHtml(kind)}">撤回</button>`; $('#toastRegion').append(node); setTimeout(() => node.remove(),14000);
}
async function trashItems(ids) {
  if (!ids.length) return; const choice = await confirmRemoval(`删除 ${ids.length === 1 ? '这个文件' : `${ids.length} 个文件`}？`,'移到映序回收站，可以恢复。磁盘原文件保留。',[{key:'cancel',label:'取消',style:'ghost'},{key:'delete',label:'移到回收站',style:'danger'}]); if (choice !== 'delete') return;
  const tabs = fileTabs(ids); if (!await prepareTabs(tabs)) return; const result = await api('/api/trash/items',{method:'POST',body:{ids}}); removeOpenTabs(tabs); state.selectedIds.clear(); await refreshProjects(); await loadSection(); undoToast(`${ids.length} 个文件已移到回收站。`,result,'items');
}
async function trashProjectCategory(id) {
  if (state.categoryDeleteBusy || state.trashBusy) return false;
  state.categoryDeleteBusy = true;
  let committed = false;
  try {
    const endpoint = `/api/project-folders/${encodeURIComponent(id)}/delete-contents`;
    let plan = await api(`${endpoint}/preview`,{method:'POST',body:{}});
    const projectIds = new Set(plan.projects.map(project => String(project.id)));
    const normalizePath = value => { const path = String(value || '').replaceAll('\\','/').replace(/\/$/,''); return state.bootstrap?.capabilities?.platform === 'darwin' ? path : path.toLowerCase(); };
    const roots = plan.projects.map(project => normalizePath(project.root));
    const tabs = state.tabs.filter(tab => projectIds.has(String(tab.item.project_id)) || (tab.item.path && roots.some(root => normalizePath(tab.item.path).startsWith(root + '/'))));
    if (!await prepareTabs(tabs)) return false;
    // Saving a draft can change the preview. Confirm only the fresh saved state.
    plan = await api(`${endpoint}/preview`,{method:'POST',body:{}});
    if (plan.projects.length !== projectIds.size || plan.projects.some(project => !projectIds.has(String(project.id)) || !roots.includes(normalizePath(project.root)))) throw new Error('分类中的项目或目录已变化，请重新打开删除预览。');
    const recycleDisk = await new Promise(resolve => {
      let selected = null;
      const dialog = showDialog({title:`删除「${plan.name}」及全部内容？`,wide:true,
        subtitle:`包含 ${plan.folder_count} 个分类、${plan.project_count} 个项目、${plan.item_count} 项资源。`,
        body:`<p>分类层级将移除，项目及资源先进入映序回收站。恢复项目后会放在“未分类”。</p><div class="trash-delete-preview">${plan.projects.map(project => `<section class="trash-preview-entry"><strong>${escapeHtml(project.name)}</strong><p>${escapeHtml(project.root)}</p></section>`).join('') || '<p>这个分类下没有项目。</p>'}</div><label class="checkbox-label"><input type="checkbox" name="recycle_disk" checked>同时删除磁盘中的项目文件夹及内容</label><p class="dialog-hint">勾选后将继续显示磁盘文件预览，确认后移入 ${systemTrashName()}；外部引用原文件保留。取消后续预览时，内容仍留在映序回收站。</p>`,
        submit:'删除分类及全部内容',onSubmit:async form => { selected = Boolean(form.elements.recycle_disk.checked); }});
      dialog.addEventListener('close',() => resolve(selected),{once:true});
    });
    if (recycleDisk === null) return false;
    // Recheck without discarding newly entered drafts after confirmation.
    if (captureUI?.isBusy() || tabs.some(tab => tab.dirty || tab.propertiesDirty || tab.saving || tab.propertiesSaving || tab.videoReviewDirty || tab.videoReviewSaving || !markdownInputReady(tab))) throw new Error('文稿还有修改，请处理后重新删除。');
    const result = await api(endpoint,{method:'POST',body:{token:plan.token}});
    committed = true;
    removeOpenTabs(tabs);
    state.projectLibraryFolder = '*'; storage.set('yingxu:project-library-folder','*');
    state.folderId = null; state.folders = []; state.offset = 0; state.selectedIds.clear();
    state.section = 'trash'; state.q = ''; $('#searchInput').value = '';
    await refreshProjects(); await loadSection(); renderWorkspace(); renderInspector();
    toast(`分类已删除，${result.project_count} 个项目及内容已移入映序回收站。${(result.warnings || []).join(' ')}`);
    if (recycleDisk && result.entries.length) await deleteTrash(null,null,false,result.entries);
    return true;
  } catch(error) {
    report(new Error(committed ? `分类和内容已移入回收站，后续处理未完成：${error.message}` : error.message));
    return committed;
  } finally { state.categoryDeleteBusy = false; }
}
async function trashProject(id) {
  const project = state.projects.find(value => String(value.id) === String(id)); if (!project) return;
  const choice = await confirmRemoval(`删除项目「${project.name}」？`,'项目及当前资源会移到回收站，可以整批恢复。磁盘目录和原文件保留。',[{key:'cancel',label:'取消',style:'ghost'},{key:'delete',label:'删除项目',style:'danger'}]); if (choice !== 'delete') return;
  const tabs = state.tabs.filter(tab => tab.source === 'file' && String(tab.item.project_id) === String(id)); if (!await prepareTabs(tabs)) return; const result = await api(`/api/projects/${encodeURIComponent(id)}`,{method:'DELETE'}); removeOpenTabs(tabs); state.folderId = null; state.folders = []; state.offset = 0; await refreshProjects(); await loadSection(); undoToast(`项目「${project.name}」已移到回收站。`,result,'project');
}
async function trashFolder(id) {
  const folder = state.folders.find(value => String(value.id) === String(id)); if (!folder) return;
  const choice = await confirmRemoval(`删除文件夹「${folder.name}」？`,'这个文件夹、子文件夹及当前资源会一起移到回收站。磁盘原件保留。',[{key:'cancel',label:'取消',style:'ghost'},{key:'delete',label:'删除文件夹',style:'danger'}]); if (choice !== 'delete') return;
  const descendants = descendantFolderIds(id); const tabs = state.tabs.filter(tab => tab.source === 'file' && descendants.has(String(tab.item.folder_id))); if (!await prepareTabs(tabs)) return;
  const result = await api(`/api/folders/${encodeURIComponent(id)}`,{method:'DELETE'}); removeOpenTabs(tabs); if (descendants.has(String(state.folderId))) state.folderId = folder.parent_id || null; state.offset = 0; state.selectedIds.clear(); await refreshProjects(); await loadItems(); undoToast(`文件夹「${folder.name}」已移到回收站。`,result,'folder');
}
async function trashSkill(id) {
  const skill = state.skills.find(value => String(value.id) === String(id)) || state.tabs.find(tab => tab.source === 'skill' && String(tab.id) === String(id))?.item; if (!skill) return;
  const choice = await confirmRemoval(skill.editable ? `删除 SKILL「${skill.name}」？` : `隐藏 SKILL「${skill.name}」？`,skill.editable ? '移到回收站，可恢复。磁盘原文件保留。' : '只在映序里隐藏，不卸载或改动原工具。可以从回收站恢复显示。',[{key:'cancel',label:'取消',style:'ghost'},{key:'delete',label:skill.editable ? '移到回收站' : '隐藏',style:'danger'}]); if (choice !== 'delete') return;
  const tabs = state.tabs.filter(tab => tab.source === 'skill' && String(tab.id) === String(id)); if (!await prepareTabs(tabs)) return; const result = await api(`/api/skills/${encodeURIComponent(id)}`,{method:'DELETE'}); removeOpenTabs(tabs); await loadSection(); undoToast(skill.editable ? 'SKILL 已移到回收站。' : 'SKILL 已隐藏，原工具保持不变。',result,'skill');
}
async function loadTrash() {
  const sequence = ++state.listSequence; state.listController?.abort(); configureSection(); $('#resourceItems').className = 'recycle-list'; $('#resourceItems').innerHTML = '<div class="subtle-loading">正在读取回收站…</div>';
  try { const result = await api(`/api/trash?${new URLSearchParams({q:state.q,limit:state.limit,offset:state.offset})}`); if (sequence !== state.listSequence || state.section !== 'trash') return; state.trashEntries = result.entries || []; state.total = result.total || 0; if (!state.trashEntries.length && state.offset > 0 && state.total <= state.offset) { state.offset = Math.max(0,Math.floor(Math.max(0,state.total-1)/state.limit)*state.limit); return loadTrash(); } renderTrash(); renderInspector(); } catch(error) { if (error.name === 'AbortError' || sequence !== state.listSequence || state.section !== 'trash') return; $('#resourceItems').innerHTML = emptyHtml('暂时无法读取回收站',error.message,'trash','重试','retry'); report(error); }
}
function renderTrash() {
  const labels = {project:'项目',folder:'文件夹',items:'文件',skill:'SKILL'}; $('#resourceCount').textContent = state.total; $('#searchTiming').textContent = ''; const entries = state.trashEntries;
  $('#resourceItems').innerHTML = entries.length ? entries.map(entry => `<div class="recycle-row"><span class="recycle-icon">${icon(entry.kind === 'project' || entry.kind === 'folder' ? 'folder' : entry.kind === 'skill' ? 'skills' : 'file')}</span><span class="recycle-copy"><strong>${escapeHtml(entry.name || labels[entry.kind] || '已删除内容')}</strong><small>${escapeHtml(entry.kind === 'skill' && !entry.editable ? '隐藏的外部 SKILL' : labels[entry.kind] || '资源')} · ${entry.count || 1} 项 · ${formatDate(entry.created,true)}</small></span><div class="recycle-actions"><button class="button button-secondary button-small" data-restore-id="${escapeHtml(entry.id || entry.batch_id)}" data-restore-kind="${escapeHtml(entry.kind)}" ${state.trashBusy ? 'disabled' : ''}>${icon('restore')}恢复</button><button class="button button-ghost button-small recycle-delete" data-delete-trash-id="${escapeHtml(entry.id || entry.batch_id)}" data-delete-trash-kind="${escapeHtml(entry.kind)}" title="预览删除范围，再确认" ${state.trashBusy ? 'disabled' : ''}>${icon('trash')}删除</button></div></div>`).join('') : emptyHtml('回收站是空的','删除的项目、文件、文件夹和 SKILL 会保留在这里。','trash'); updatePagination();
}
async function restoreTrash(id,kind,button) {
  if (state.trashBusy) return;
  if (button) button.disabled = true;
  try { await api(`/api/trash/${encodeURIComponent(id)}/restore`,{method:'POST',body:{kind}}); if (button) button.closest('.undo-toast')?.remove(); await refreshProjects(); await refreshCategoryCounts(); await loadSection(); toast('已恢复。'); } catch(error) { if (button) button.disabled = false; report(error); }
}
function trashDeletePreviewHtml(plan) {
  return `<p class="recycle-note">以下文件会移入 ${systemTrashName()}，可到那里还原。成功处理后，这些条目不能再从映序恢复；外部引用与外部 SKILL 只清理映序记录。</p><div class="trash-delete-preview">${(plan.entries || []).map(entry => `<section class="trash-preview-entry"><strong>${escapeHtml(entry.name || '已删除内容')}</strong>${entry.error ? `<p class="trash-preview-error">暂不能删除：${escapeHtml(entry.error)}</p>` : ''}${(entry.paths || []).map(path => `<p class="trash-preview-path">${escapeHtml(path)}</p>`).join('')}${(entry.warnings || []).map(warning => `<p class="trash-preview-warning">${escapeHtml(warning)}</p>`).join('')}</section>`).join('')}</div>`;
}
async function deleteTrash(id,kind,all=false,scopedEntries=null) {
  if (state.trashBusy || state.section !== 'trash') return;
  state.trashBusy = true; renderHero(); renderTrash();
  try {
    const selection = scopedEntries ? {entries:scopedEntries} : all ? {all:true} : {entries:[{id,kind}]};
    let plan = await api('/api/trash/delete-preview',{method:'POST',body:selection});
    if (state.section !== 'trash') return;
    if (!plan.total) { toast('回收站是空的。'); return; }
    let actionable = (plan.entries || []).filter(entry => !entry.error).length;
    const result = !scopedEntries && !preference('confirm_trash_delete') && actionable === plan.total ? await api('/api/trash/delete',{method:'POST',body:{token:plan.token}}) : await new Promise(resolve => {
      let outcome = null, needsPreview = false, closed = false;
      let sequence;
      const dialog = showDialog({title:all ? '清空映序回收站？' : `删除到 ${systemTrashName()}？`,wide:true,
        subtitle:all ? `包含全部回收条目，不受当前搜索或分页影响。${actionable} 项可处理，${plan.total-actionable} 项暂不能删除。` : '请核对原文件位置和处理说明，再确认删除。',
        body:trashDeletePreviewHtml(plan),
        actions:`<button type="button" class="button button-ghost" data-dialog-cancel>${actionable ? '取消' : '关闭'}</button>${actionable ? `<button type="submit" class="button button-danger">确认处理 ${actionable} 项</button>` : ''}`,
        onSubmit:async () => {
          if (closed || sequence !== state.modalSequence || state.section !== 'trash') return false;
          if (needsPreview) {
            const refreshed = await api('/api/trash/delete-preview',{method:'POST',body:selection});
            if (closed || sequence !== state.modalSequence || state.section !== 'trash') return false;
            plan = refreshed; actionable = (plan.entries || []).filter(entry => !entry.error).length; needsPreview = false;
            $('#dialogBody').innerHTML = plan.total ? trashDeletePreviewHtml(plan) : '<p>所选内容已处理或恢复，没有需要清理的条目。</p>';
            $('#dialogSubtitle').textContent = `预览已刷新：${actionable} 项可处理，${plan.total-actionable} 项暂不能删除。请核对后再次确认。`;
            $('#dialogActions').innerHTML = `<button type="button" class="button button-ghost" data-dialog-cancel>${actionable ? '取消' : '关闭'}</button>${actionable ? `<button type="submit" class="button button-danger">确认处理 ${actionable} 项</button>` : ''}`;
            $('#dialogActions [data-dialog-cancel]').addEventListener('click',() => { if (!state.modalBusy) dialog.close(); });
            return false;
          }
          if (!actionable) return false;
          try { outcome = await api('/api/trash/delete',{method:'POST',body:{token:plan.token}}); }
          catch(error) {
            // The server consumes confirmations before validating or recycling. Never replay an uncertain write.
            needsPreview = true;
            if (!closed && sequence === state.modalSequence) {
              const button = $('#dialogActions button[type="submit"]');
              if (button) button.textContent = '重新预览';
            }
            throw new Error(`${error.message || '清理未能完成。'} 请点击“重新预览”，核对当前条目后再确认。`);
          }
        }});
      sequence = state.modalSequence;
      dialog.addEventListener('close',() => { closed = true; resolve(outcome); },{once:true});
    });
    if (!result) return;
    await refreshProjects(); await refreshCategoryCounts(); await loadSection();
    const failed = result.failed || [];
    toast(`已清理 ${result.deleted || 0} 项${failed.length ? `，${failed.length} 项未删除` : ''}。`);
    if (failed.length) showDialog({title:'部分条目仍在回收站',subtitle:'失败的条目保留记录，请处理原因后重新预览。',body:`<div class="trash-delete-preview">${failed.map(entry => `<section class="trash-preview-entry"><strong>${escapeHtml(entry.name || '已删除内容')}</strong><p class="trash-preview-error">${escapeHtml(entry.error || '未完成删除')}</p></section>`).join('')}</div>`,actions:'<button type="button" class="button button-secondary" data-dialog-cancel>知道了</button>'});
  } catch(error) { report(error); }
  finally { state.trashBusy = false; if (state.section === 'trash') { renderHero(); renderTrash(); } }
}

function observeThumbnails() {
  observer?.disconnect(); for (const timer of state.thumbTimers) clearTimeout(timer); state.thumbTimers.clear();
  if (!('IntersectionObserver' in window)) { $$('img[data-thumbnail]').forEach(image => loadThumbnail(image)); return; }
  observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { observer.unobserve(entry.target); loadThumbnail(entry.target); } }),{root:$('#resourceViewport'),rootMargin:'160px'}); $$('img[data-thumbnail]').forEach(image => observer.observe(image));
}
async function loadThumbnail(image,attempt = 0) {
  if (!image.isConnected) return; const key = `${image.dataset.thumbnail}:${image.dataset.url}`; const cached = state.thumbCache.get(key);
  if (cached) { image.src = cached; image.hidden = false; image.classList.add('loaded'); image.parentElement.classList.add('has-preview'); return; }
  try {
    const response = await fetch(image.dataset.url,{headers:{Accept:'image/*'}});
    if (response.status === 202) { if (attempt < 5 && image.isConnected) { const timer = setTimeout(() => { state.thumbTimers.delete(timer); loadThumbnail(image,attempt+1); },[650,1100,1900,3200,5200][attempt]); state.thumbTimers.add(timer); } return; }
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return;
    const blob = await response.blob(); if (!image.isConnected) return; const url = URL.createObjectURL(blob); state.thumbCache.set(key,url);
    if (state.thumbCache.size > 120) { const oldest = state.thumbCache.keys().next().value; URL.revokeObjectURL(state.thumbCache.get(oldest)); state.thumbCache.delete(oldest); }
    image.src = url; image.hidden = false; image.classList.add('loaded'); image.parentElement.classList.add('has-preview');
  } catch { /* A missing preview never blocks the asset list. */ }
}

function readDrafts() { try { const value = localStorage.getItem('yingxu:drafts'); if (value && value.length*2 <= 2*1024*1024) { const parsed = JSON.parse(value); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) state.drafts = parsed; } } catch { state.drafts = {}; } }
function tabStillOpen(tab) { return !!tab && state.tabs.includes(tab) && state.tabs.find(value => value.key === tab.key) === tab; }
function persistDrafts(immediate = false) {
  clearTimeout(draftTimer); const write = () => {
    const candidates = {...state.drafts}; let length = 0; const drafts = {};
    for (const tab of state.tabs) { if (!tab.dirty && !tab.propertiesDirty) { if (!tab.loading && !tab.error && !tab.unappliedDraft) delete candidates[tab.key]; continue; } candidates[tab.key] = {id:tab.id,source:tab.source,projectId:tab.item.project_id,path:tab.source === 'external' ? tab.item.path : undefined,name:tab.item.name,draft:tab.dirty ? tab.draft : undefined,paragraphs:tab.dirty ? tab.paragraphs?.map(({id,text}) => ({id,text})) : undefined,etag:tab.content?.etag,propertiesDraft:tab.propertiesDirty ? tab.propertiesDraft : undefined,when:Date.now()}; }
    for (const [key,value] of Object.entries(candidates).sort((a,b) => b[1].when-a[1].when)) { const size = JSON.stringify(value).length*2; if (Date.now()-value.when > 7*86400000 || size > 512*1024 || length+size > 2*1024*1024-4096) continue; drafts[key] = value; length += size; }
    state.drafts = drafts; let stored = false; try { localStorage.setItem('yingxu:drafts',JSON.stringify(drafts)); stored = true; } catch { /* The open tab still retains the draft. */ }
    for (const tab of state.tabs) if (tab.dirty || tab.propertiesDirty) tab.draftStorage = stored && drafts[tab.key] ? 'saved' : 'memory';
    if (activeTab()) renderEditorStatus(activeTab());
  }; if (immediate) write(); else draftTimer = setTimeout(write,400);
}
function applyDraft(tab) {
  let draft = state.drafts[tab.key];
  if (!draft && tab.source === 'external' && tab.item.path) {
    const normalize = path => String(path || '').replace(/\\/g,'/').toLowerCase();
    const recovered = Object.entries(state.drafts).find(([,value]) => value.source === 'external' && value.path && normalize(value.path) === normalize(tab.item.path));
    if (recovered) { draft = recovered[1]; delete state.drafts[recovered[0]]; state.drafts[tab.key] = draft; }
  }
  if (!draft || Date.now()-draft.when > 7*86400000) return;
  tab.unappliedDraft = !!(draft.draft != null || draft.paragraphs) && !tab.content;
  if (tab.content && (draft.draft != null || draft.paragraphs)) { if (draft.draft != null) tab.draft = draft.draft; if (draft.paragraphs) { const saved = new Map(draft.paragraphs.map(p => [String(p.id),p.text])); tab.paragraphs = (tab.paragraphs || []).map(p => saved.has(String(p.id)) ? {...p,text:saved.get(String(p.id))} : p); } tab.dirty = true; if (draft.etag !== tab.content.etag) { tab.conflict = true; tab.content.etag = draft.etag; } }
  if (tab.source === 'file' && draft.propertiesDraft) { tab.propertiesDraft = draft.propertiesDraft; tab.propertiesDirty = true; }
  tab.restored = true;
  toast('已恢复这个文件的本地未保存草稿。','info',6000);
}
// Textareas normalize line endings. Preserve every untouched source span.
function preserveTextNewlines(previous, next) {
  const before = previous.replace(/\r\n?/g,'\n'), after = next.replace(/\r\n?/g,'\n');
  if (before === after) return previous;
  let start = 0, end = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  while (end < before.length-start && end < after.length-start && before[before.length-1-end] === after[after.length-1-end]) end++;
  const rawOffset = offset => { let raw = 0, normalized = 0; while (normalized < offset) { if (previous[raw] === '\r' && previous[raw+1] === '\n') raw++; raw++; normalized++; } return raw; };
  const separator = previous.match(/\r\n|\r|\n/)?.[0] || '\n';
  return previous.slice(0,rawOffset(start)) + after.slice(start,after.length-end).replace(/\n/g,separator) + previous.slice(rawOffset(before.length-end));
}

const markdownEditorTabs = new Set();
function editableMarkdown(tab) { return ['markdown','skill'].includes(tab?.item?.kind) && !!tab.content?.editable; }
function canUseMarkdownEditor(tab) { return editableMarkdown(tab) && !!window.YingXuMarkdown && (!!tab.markdownEditor || window.YingXuMarkdown.supports(tab.draft)); }
function markdownInputReady(tab = activeTab()) { if (tab?.canvasEditor?.isComposing()) { toast('请先确认画板中正在输入的文字。','info'); return false; } flushCanvas(tab); if (!tab?.textComposing && !tab?.markdownEditor?.isComposing() && !tab?.docxEditor?.isComposing()) return true; toast('请先确认正在输入的文字，再继续操作。','info'); return false; }
let activeDocxEditorTab = null, activeDocxPreviewTab = null;
function unmountDocxPreview(){if(activeDocxPreviewTab){const tab=activeDocxPreviewTab;tab.docxPreviewPage=tab.docxPreview.getPage();tab.docxPreview.destroy();delete tab.docxPreview;activeDocxPreviewTab=null;}}
function unmountDocxEditor() { if (!activeDocxEditorTab) return; const tab = activeDocxEditorTab; tab.docxPage = tab.docxEditor.getPage(); tab.docxEditor.destroy(); delete tab.docxEditor; activeDocxEditorTab = null; }
function discardUnusedMarkdownEditors() { for (const tab of canvasTabs) { if (!state.tabs.includes(tab)) { tab.canvasEditor.destroy(); tab.canvasHost?.remove(); delete tab.canvasHost; delete tab.canvasEditor;canvasTabs.delete(tab); } } for (const tab of markdownEditorTabs) { if (!state.tabs.includes(tab)) { tab.markdownEditor.destroy(); delete tab.markdownEditor; markdownEditorTabs.delete(tab); } } }
function mountMarkdownEditor(tab,parent) {
  if (!tab.markdownEditor) {
    tab.markdownEditor = window.YingXuMarkdown.create({parent,value:tab.draft,mode:tab.mode === 'live' ? 'live' : 'source',label:`${tab.item.name} Markdown 编辑`,imageResolver:(url,alt,options) => markdownImageURL(tab,url,options),onLink:url=>openDocumentLink(tab,url).catch(report),onChange:(value,meta) => {
      if (meta?.origin === 'setValue') return; tab.draft = value; markDirty(tab); if (state.activeKey === tab.key && $('#markdownPreview')) updatePreview(tab);
    }}); markdownEditorTabs.add(tab);
  } else { tab.markdownEditor.setValue(tab.draft); tab.markdownEditor.setMode(tab.mode === 'live' ? 'live' : 'source'); tab.markdownEditor.mount(parent); }
}
function draftStateLabel(tab) { return tab.draftStorage === 'saved' ? '尚未保存 · 本地草稿已暂存' : tab.draftStorage === 'memory' ? '尚未保存 · 仅在当前窗口保留，请及时保存' : '尚未保存'; }

async function openItem(id) {
  const key = `file:${id}`; if (state.activeKey !== key && !await guardProperties()) return; let tab = state.tabs.find(value => value.key === key);
  if (tab) { state.activeKey = key; renderWorkspace(); return; }
  tab = {key,id,source:'file',item:state.items.find(item => String(item.id) === String(id)) || {id,name:'正在打开…',kind:'file'},loading:true,dirty:false,mode:'edit'}; state.tabs.push(tab); state.activeKey = key; renderWorkspace();
  try {
    const item = await api(`/api/items/${encodeURIComponent(id)}`); if (!tabStillOpen(tab)) return; tab.item = item; tab.detailReady = true;
    if (['markdown','text','docx','svg','html','excalidraw','xmind'].includes(tab.item.kind)) { const content = await api(`/api/content/${encodeURIComponent(id)}`); if (!tabStillOpen(tab)) return; tab.content = content; tab.draft = String(content.content ?? ''); await ensureMarkdownLoaded(tab.item.kind); if (!tabStillOpen(tab)) return; tab.paragraphs = (content.paragraphs || []).map(paragraph => ({...paragraph})); tab.mode = tab.item.kind === 'docx' ? 'preview' : content.editable ? (canUseMarkdownEditor(tab) ? 'live' : 'edit') : 'preview'; }
    applyDraft(tab);
    tab.loading = false; if (state.activeKey === key) renderWorkspace(); else renderTabs();
  } catch(error) { if (!tabStillOpen(tab)) return; tab.loading = false; tab.error = error.message; if (state.activeKey === key) renderWorkspace(); report(error); }
}
function xmindLinkMountIsCurrent(tab,mount) {
  return !!tab && tabStillOpen(tab) && state.activeKey === tab.key && activeTab() === tab && activeXmindEditorTab === tab && tab.xmindLinkMount === mount;
}
function xmindLinkResultHtml(results) {
  const entries = (Array.isArray(results) ? results : []).filter(entry => entry?.type === 'item' && /^[a-f0-9]{32}$/i.test(String(entry.id || '')));
  if (!entries.length) return '<p class="global-search-status">没有找到匹配文件，请换一个关键词。</p>';
  return entries.slice(0,20).map(entry => {
    const project = String(entry.project_name || '未知项目');
    const category = entry.category ? ` · ${categoryLabel(entry.category)}` : '';
    const name = String(entry.name || '未命名文件');
    return `<button class="global-search-result" type="button" data-xmind-link-id="${escapeHtml(String(entry.id).toLowerCase())}"><span class="global-search-result-heading"><span class="global-search-result-name">${escapeHtml(name)}</span><span class="global-search-result-type">文件</span></span><span class="global-search-result-origin">${escapeHtml(project + category)}</span>${entry.snippet ? `<span class="global-search-result-snippet">${escapeHtml(String(entry.snippet).slice(0,600))}</span>` : ''}</button>`;
  }).join('');
}
function pickXmindLink(tab,mount) {
  if (!xmindLinkMountIsCurrent(tab,mount)) return Promise.resolve(null);
  const dialog = showDialog({title:'链接到项目文件',subtitle:'搜索所有项目中的已登记文件，选择后会插入可在映序中打开的链接。',wide:true,body:'<div class="field"><label for="xmindLinkSearch">查找文件</label><input id="xmindLinkSearch" type="search" maxlength="200" autocomplete="off" placeholder="输入文件名或正文关键词" autofocus></div><p class="field-hint">搜索结果会显示项目和分类，未保存的文稿修改不参与正文搜索。</p><div id="xmindLinkResults" class="global-search-results" role="listbox" aria-label="可链接的项目文件"></div><p id="xmindLinkStatus" class="global-search-status" role="status" aria-live="polite">输入关键词，在所有项目中查找文件。</p><nav class="global-search-pages" aria-label="链接搜索结果分页"><button type="button" id="xmindLinkPrev" disabled>上一页</button><span id="xmindLinkPage"></span><button type="button" id="xmindLinkNext" disabled>下一页</button></nav>',actions:'<button type="button" class="button button-ghost" data-xmind-link-cancel>取消</button>'});
  const input = $('#xmindLinkSearch',dialog), results = $('#xmindLinkResults',dialog), status = $('#xmindLinkStatus',dialog), previous = $('#xmindLinkPrev',dialog), next = $('#xmindLinkNext',dialog), page = $('#xmindLinkPage',dialog);
  return new Promise(resolve => {
    let settled = false, chosen = null, revision = 0, timer = null, controller = null, composing = false, offset = 0;
    const cleanup = () => { clearTimeout(timer); controller?.abort(); controller = null; };
    const finish = value => { if (settled) return; chosen = value; if (dialog.open) dialog.close(); else { settled = true; cleanup(); resolve(chosen); } };
    dialog.addEventListener('close',() => { if (settled) return; settled = true; cleanup(); resolve(chosen); },{once:true});
    const search = async (start = 0) => {
      if (!dialog.open || settled || composing) return;
      const query = input.value.trim(), current = ++revision; offset = start;
      controller?.abort(); controller = null; results.innerHTML = '';
      if (!query) { status.textContent = '输入关键词，在所有项目中查找文件。'; results.setAttribute('aria-busy','false'); previous.disabled = true; next.disabled = true; page.textContent = ''; return; }
      previous.disabled = true; next.disabled = true;
      controller = new AbortController(); const signal = controller.signal;
      status.textContent = '正在搜索…'; results.setAttribute('aria-busy','true');
      try {
        const response = await api(`/api/search?q=${encodeURIComponent(query)}&limit=20&offset=${start}`,{signal});
        if (current !== revision || !dialog.open || settled) return;
        if (!response || !Array.isArray(response.results)) throw new Error('搜索结果格式无效，请重试。');
        const matches = response.results.filter(entry => entry?.type === 'item' && /^[a-f0-9]{32}$/i.test(String(entry.id || '')));
        results.innerHTML = xmindLinkResultHtml(matches); results.setAttribute('aria-busy','false');
        const partial = response.truncated || response.total_exact === false;
        const count = response.results.length, total = Number(response.total) || offset + count;
        previous.disabled = offset === 0; next.disabled = !(response.has_more === true || offset + count < total);
        page.textContent = count ? `${offset + 1}–${offset + count} / ${total}` : offset ? `第 ${Math.floor(offset / 20) + 1} 页` : '';
        status.textContent = matches.length ? `${partial ? '部分结果 · ' : ''}本页有 ${matches.length} 个项目文件，选择一个打开链接。` : '这一页没有匹配文件，可继续翻页或换一个关键词。';
      } catch(error) {
        if (current !== revision || !dialog.open || settled || error.name === 'AbortError') return;
        results.setAttribute('aria-busy','false'); status.textContent = `搜索未完成：${error.message || '请稍后重试。'}`; next.disabled = true;
      }
    };
    const schedule = () => { clearTimeout(timer); controller?.abort(); controller = null; revision++; offset = 0; previous.disabled = true; next.disabled = true; page.textContent = ''; results.innerHTML = ''; results.setAttribute('aria-busy','false'); status.textContent = input.value.trim() ? '输入完成后搜索…' : '输入关键词，在所有项目中查找文件。'; if (!composing && input.value.trim()) timer = setTimeout(()=>search(0),220); };
    input.addEventListener('input',schedule);
    input.addEventListener('compositionstart',() => { composing = true; clearTimeout(timer); controller?.abort(); controller = null; revision++; results.innerHTML = ''; results.setAttribute('aria-busy','false'); previous.disabled = true; next.disabled = true; page.textContent = ''; status.textContent = '正在输入…'; });
    input.addEventListener('compositionend',() => { composing = false; schedule(); });
    results.addEventListener('click',event => {
      const button = event.target.closest?.('[data-xmind-link-id]');
      if (!button || !results.contains(button)) return;
      if (!xmindLinkMountIsCurrent(tab,mount)) { finish(null); return; }
      const id = String(button.dataset.xmindLinkId || '').toLowerCase();
      if (/^[a-f0-9]{32}$/.test(id)) finish(`yingxu://item/${id}`);
    });
    previous.addEventListener('click',() => { if (!previous.disabled) search(Math.max(0,offset-20)); });
    next.addEventListener('click',() => { if (!next.disabled) search(offset+20); });
    $('#dialogActions [data-xmind-link-cancel]',dialog)?.addEventListener('click',() => finish(null));
    dialog.addEventListener('cancel',event => { event.preventDefault(); finish(null); });
  });
}
async function openXmindLink(tab,mount,href) {
  if (!xmindLinkMountIsCurrent(tab,mount)) return false;
  const value = typeof href === 'string' ? href : '';
  const itemMatch = /^yingxu:\/\/item\/([a-f0-9]{32})$/i.exec(value);
  if (itemMatch) {
    try {
      // Existing search navigation validates the live item and opens it without dropping other tabs or drafts.
      return !!await openGlobalSearchResult({type:'item',id:itemMatch[1].toLowerCase()});
    } catch(error) {
      if (tabStillOpen(tab) && tab.xmindLinkMount === mount) toast(error.message || '链接目标已不存在或无法打开。','error',7000);
      return false;
    }
  }
  if (/^https?:\/\//i.test(value)) {
    try {
      if (value.length > 4096 || /[\s\\\u0000-\u001f\u007f-\u009f]/u.test(value)) throw new Error('链接地址包含不支持的字符或长度超出限制。');
      const url = new URL(value);
      if (!['http:','https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.href.length > 4096) throw new Error('不支持此链接地址。');
      if (window.yingxuDesktopOpenWebUrl) {
        if (!window.chrome?.webview?.postMessage) throw new Error('当前桌面窗口无法打开网页链接。');
        window.chrome.webview.postMessage({action:'open-web-url',url:url.href});
        return true;
      }
      window.open(url.href,'_blank','noopener,noreferrer');
      return true;
    } catch(error) { toast(error.message || '链接地址无效，无法打开。','error'); return false; }
  }
  toast('此链接不受支持；请使用映序项目文件链接或 HTTP(S) 地址。','error');
  return false;
}
async function closeTab(key) {
  const tab = state.tabs.find(value => value.key === key); if (!tab) return;
  if (!await guardVideoReview(tab)) return;
  if (!await guardProperties(tab)) return;
  if (!tabStillOpen(tab)) return;
  let discarded = false;
  if (tab.dirty) {
    const choice = await choose('保留这次编辑吗？',`「${tab.item.name}」还有未保存的修改。`,[{key:'cancel',label:'继续编辑',style:'ghost'},{key:'discard',label:'放弃修改',style:'secondary'},{key:'save',label:'保存并关闭',style:'primary'}]);
    if (!tabStillOpen(tab) || !choice || choice === 'cancel') return; if (choice === 'save' && !await saveTab(tab)) return;
    if (!tabStillOpen(tab)) return; discarded = choice === 'discard';
  }
  if (!markdownInputReady(tab) || tab.propertiesDirty || tab.propertiesSaving || tab.saving || tab.videoReviewDirty || tab.videoReviewSaving || (tab.dirty && !discarded)) return;
  const index = state.tabs.indexOf(tab); if (index < 0) return; state.tabs.splice(index,1);
  if (discarded) delete state.drafts[key];
  if (state.activeKey === key) state.activeKey = state.tabs[Math.min(index,state.tabs.length-1)]?.key || null;
  persistDrafts(true); renderWorkspace();
}
function renderTabs() {
  $('#editorTabs').innerHTML = state.tabs.map(tab => `<div class="editor-tab ${tab.key === state.activeKey ? 'active' : ''}" role="tab" tabindex="0" aria-selected="${tab.key === state.activeKey}" data-tab="${escapeHtml(tab.key)}">${icon(kindIcons[tab.item.kind])}<span class="editor-tab-name" title="${escapeHtml(tab.item.name)}">${escapeHtml(tab.item.name)}</span>${tab.dirty || tab.propertiesDirty || tab.videoReviewDirty ? '<span class="dirty-dot" title="文稿或制作信息未保存"></span>' : ''}<button class="tab-close" data-close-tab="${escapeHtml(tab.key)}" aria-label="关闭 ${escapeHtml(tab.item.name)}">${icon('close')}</button></div>`).join('');
}
function unmountXmindEditor() {
  if (!activeXmindEditorTab) return;
  activeXmindEditorTab.xmindEditor?.destroy(); delete activeXmindEditorTab.xmindEditor; delete activeXmindEditorTab.xmindLinkMount; activeXmindEditorTab=null;
}
function renderWorkspace() {
  window.chrome?.webview?.postMessage({action:'image-preview',active:['image','svg','xmind'].includes(activeTab()?.item?.kind)});
  const tab = activeTab(); if(documentSearchKey!==tab?.key){documentSearchUI?.close(false);documentSearchKey=tab?.key || null;} const editing = !!tab; $('#workspace').classList.toggle('editing',editing); $('#editor').hidden = !editing; $('#editorDivider').hidden = !editing;
  applyReadingLayout(tab);
  applyWorkbenchLayout();
  discardUnusedMarkdownEditors(); renderTabs(); renderInspector(); if (state.section === 'assets') $$('#resourceItems [data-item]').forEach(node => node.classList.toggle('selected',state.activeKey === `file:${node.dataset.item}`));
  if (!tab) { unmountReading();if($('#editorCanvasLayer'))$('#editorCanvasLayer').hidden=true;$('#editorContent').hidden=false;unmountDocxPreview();unmountDocxEditor();unmountXmindEditor(); stopImageZoomTracking(); stopPreviewMedia(true); $('#editorContent').replaceChildren(); return; }
  renderEditorToolbar(tab); renderEditorBody(tab); renderEditorStatus(tab);
}
function readingDocument(tab) {
  return ['markdown','text','skill','docx','pdf','html'].includes(tab?.item?.kind);
}
function documentOnlyActive(tab = activeTab()) { return tab?.source==='external' && tab.documentOnly===true && readingDocument(tab); }
function applyReadingLayout(tab = activeTab()) {
  // Only change layout: keep the editor, selection, undo history and IME alive.
  $('#workspace').classList.toggle('reading-document',readingDocument(tab));
  $('#workspace').classList.toggle('reading-focused',readingDocument(tab) && !tab.showLibrary);
  const eligible=tab?.source==='external' && readingDocument(tab), focused=documentOnlyActive(tab);
  $('.app-shell')?.classList?.toggle('document-only',focused);
  const button=$('#documentWindowToggle');
  if(button){button.hidden=!eligible;button.title=button.ariaLabel=focused?'展开到完整工作台':'切换到独立文档窗口';button.innerHTML=icon(focused?'expandWorkspace':'focusDocument');}
}
function toggleDocumentWindow() {
  const tab=activeTab();if(tab?.source!=='external' || !readingDocument(tab))return;
  tab.documentOnly=!tab.documentOnly;
  const restoreLibrary=!tab.documentOnly && !tab.showLibrary;
  if(!tab.documentOnly){tab.showLibrary=true;$('#workspace').classList.toggle('show-inspector',true);}
  applyReadingLayout(tab);
  if(restoreLibrary)renderEditorToolbar(tab);
  $('#documentWindowToggle')?.focus();
}
function toggleReadingLibrary() {
  const tab = activeTab(); if (!readingDocument(tab)) return;
  tab.showLibrary = !tab.showLibrary;
  applyReadingLayout(tab);
  renderEditorToolbar(tab);
  $('[data-action="toggle-reading-library"]')?.focus();
}
async function returnToResourceList(key = state.activeKey) {
  const tab=activeTab();
  if(!tab || tab.key!==key || state.exitBusy || state.modalBusy || !markdownInputReady(tab))return;
  if(!await guardProperties(tab) || activeTab()!==tab || !markdownInputReady(tab))return;
  state.activeKey=null;
  renderWorkspace();
  $('#resourceViewport').focus();
}
let productionUI=null,productionProject=null;
function syncProductionPane() {
  const root=$('#productionWorkspace');if(!root)return;
  const active=state.section==='production';root.hidden=!active;$('#workspace').hidden=active;
  if(!active&&productionUI){productionUI.dispose();productionUI=null;productionProject=null;root.replaceChildren();}
  const quick=$('#quickVideoButton');if(quick){quick.hidden=!!window.yingxuDesktopQuickVideo;if(!quick.firstChild&&window.YingXuVideo)quick.innerHTML=window.YingXuVideo.icon('quick');}
}
async function loadProduction() {
  const root=$('#productionWorkspace');if(!root||state.section!=='production')return;
  if(!state.projectId){productionUI?.dispose();productionUI=null;productionProject=null;root.textContent='先选择或创建项目，再配置集数与分配。';return;}
  if(productionUI&&productionProject===state.projectId)return productionUI.reload();
  productionUI?.dispose();productionProject=state.projectId;
  if(!window.YingXuProduction){root.textContent='集数审核组件未载入，请重新打开。';return;}
  stopPreviewMedia(false);
  productionUI=window.YingXuProduction.mount(root,{api,projectId:state.projectId,projectName:currentProject()?.name||'项目',
    confirmDiscard:async()=>await choose('还有未保存的审核输入','离开后会丢弃当前输入，已保存的版本和意见保持。',[{key:'cancel',label:'继续编辑',style:'primary'},{key:'discard',label:'放弃输入并离开',style:'secondary'}])==='discard',
    onOpenItem:async id=>{if(!await guardProperties())return;state.section='assets';renderNavigation();configureSection();await openItem(id);}});
  await productionUI.ready;
}
function currentQuickVideo() {
  if(state.section==='production')return productionUI?.currentVideo?.()||null;
  const tab=activeTab();return tab?.item.kind==='video'&&['file','external'].includes(tab.source)&&workspaceVideo?.video.isConnected?{player:workspaceVideo,source:tab.source,id:tab.id}:null;
}
const nativeQuickPending=new Map(),browserQuickWindows=new Map();
let browserQuickTarget=null,browserQuickName=null,browserQuickKey=null;
function nativeQuickRequest(data) {
  if(!/^[a-f0-9]{32}$/.test(data.requestId||'')||!window.yingxuDesktopQuickVideo)return;
  const current=currentQuickVideo();
  if(!current){window.chrome.webview.postMessage({action:'quick-video-unavailable',requestId:data.requestId});return;}
  if(state.section==='production')toast('快速模式预览当前源文件；历史版本的核对与审核请继续使用集数页。','info');
  const timer=setTimeout(()=>nativeQuickPending.delete(data.requestId),40000);
  nativeQuickPending.set(data.requestId,{...current,timer});
  window.chrome.webview.postMessage({action:'open-quick-video',requestId:data.requestId,source:current.source,id:current.id,playback:current.player.snapshot()});
}
function nativeQuickResult(data) {
  const pending=nativeQuickPending.get(data.requestId);if(pending){clearTimeout(pending.timer);nativeQuickPending.delete(data.requestId);if(data.ok===true&&pending.player.video.isConnected)pending.player.pause();}
  if(data.ok===false&&data.error)toast(String(data.error),'error');
}
function openQuickVideo() {
  const current=currentQuickVideo(),nonce=crypto.randomUUID().replaceAll('-','');
  if(state.section==='production')toast('快速模式预览当前源文件；历史版本的核对与审核请继续使用集数页。','info');
  const key=current?`${current.source}:${current.id}`:null;
  const transferring=[...browserQuickWindows.values()].some(entry=>entry.pending);
  if(browserQuickTarget&&!browserQuickTarget.closed&&(!current||(key===browserQuickKey&&transferring))){browserQuickTarget.focus();return;}
  if(!browserQuickName)browserQuickName='yingxu-quick-'+nonce;
  const query=current?new URLSearchParams({source:current.source,id:current.id,handoff:nonce}):new URLSearchParams();
  const target=window.open('/video-window.html?'+query,browserQuickName,'popup,width=1040,height=680');
  if(!target){toast('快速播放窗口被浏览器拦截，请允许此站点打开窗口。','info');return;}
  browserQuickWindows.clear();browserQuickTarget=target;browserQuickKey=key;
  if(current)browserQuickWindows.set(nonce,{target,...current,playback:current.player.snapshot(),pending:true});
}
async function handleQuickWindowMessage(event) {
  if(event.origin!==location.origin||typeof event.data?.nonce!=='string')return;
  const data=event.data,entry=browserQuickWindows.get(data.nonce);if(!entry||event.source!==entry.target)return;
  if(data.action==='quick-window-ready'){entry.target.postMessage({action:'quick-window-state',nonce:data.nonce,playback:entry.playback},location.origin);return;}
  if(data.action==='quick-window-accepted'){entry.pending=false;if(entry.player.video.isConnected)entry.player.pause();return;}
  if(data.action==='quick-window-closed'){browserQuickWindows.delete(data.nonce);return;}
  if(data.action==='quick-window-error'){entry.pending=false;toast(String(data.error||'快速播放窗口未能打开。'),'error');return;}
  if(data.action==='quick-window-return') {
    await restoreQuickVideoToWorkspace(entry.source,entry.id,data.playback);
  }
}
async function restoreQuickVideoToWorkspace(source,id,playback) {
  if(!['file','external'].includes(source)||!/^[a-f0-9]{32}$/.test(id||'')||!playback)return;
  try{const current=currentQuickVideo();if(current?.source===source&&current.id===id){current.player.restore(playback);current.player.screen.focus();return;}
    if(!await guardProperties())return;
    state.section='assets';renderNavigation();configureSection();
    if(source==='external')await openExternal(id,{workspace:true});else await openItem(id);
    const next=currentQuickVideo();if(next?.source===source&&next.id===id)next.player.restore(playback);
  }catch(error){report(error);}
}

let workspaceVideo = null;
let workspaceVideoReview = null;
let imageZoomObserver = null;
let imagePreviewCleanup = null;
function stopPreviewMedia(release = false, background = false) {
  const managedVideo=release?workspaceVideo?.video:null;
  if (release && workspaceVideo) { workspaceVideoReview?.destroy(); workspaceVideoReview=null; workspaceVideo.destroy(); workspaceVideo=null; }
  // Minimizing/hiding is not a request to stop listening. Video still pauses;
  // closing a tab, navigating away or exiting releases both media types.
  for (const media of $$(background ? '#editorContent video' : '#editorContent video,#editorContent audio')) {
    if(media===managedVideo)continue;
    try { media.pause(); } catch (_) { }
    if (release) {
      media.removeAttribute('autoplay'); media.removeAttribute('src');
      for (const source of $$('source',media)) source.removeAttribute('src');
      try { media.load(); } catch (_) { }
    }
  }
}
const audioPreferences = {volume:1,rate:1,loop:false};
function renderAudioPlayer(tab, root) {
  const item = tab.item;
  if (!tab.audioQueue) {
    const page = tab.source === 'file' ? state.items.filter(value => value.kind === 'audio' && String(value.project_id) === String(item.project_id)).map(value => String(value.id)) : [];
    tab.audioQueue = page.includes(String(tab.id)) ? page : [String(tab.id)];
  }
  const queue = tab.audioQueue, index = queue.indexOf(String(tab.id));
  root.innerHTML = `<div class="media-stage music-stage"><div class="audio-stage"><div class="audio-disc">${icon('audio')}</div><h3>${escapeHtml(item.name)}</h3><audio controls ${preference('autoplay_media') ? 'autoplay' : ''} preload="metadata" src="${escapeHtml(item.media_url || `/api/media/${encodeURIComponent(item.id)}`)}" aria-label="${escapeHtml(item.name)}"></audio><div class="music-controls"><button type="button" class="button button-secondary" data-audio-step="-1" ${index <= 0 ? 'disabled' : ''}>上一首</button><label>倍速<select aria-label="播放倍速" data-audio-rate>${[0.5,0.75,1,1.25,1.5,2].map(value => `<option value="${value}" ${value === audioPreferences.rate ? 'selected' : ''}>${value}×</option>`).join('')}</select></label><button type="button" class="button button-secondary" data-audio-step="1" ${index < 0 || index >= queue.length-1 ? 'disabled' : ''}>下一首</button><label class="music-loop"><input type="checkbox" data-audio-loop ${audioPreferences.loop ? 'checked' : ''}>单曲循环</label></div><p class="music-hint">最小化或收进托盘后继续播放；关闭此标签停止。${queue.length > 1 ? `切歌范围：打开时本页的 ${queue.length} 首音频。` : ''}</p></div></div>`;
  const media = $('audio',root);
  media.dataset.tabKey = tab.key;
  media.volume = audioPreferences.volume; media.playbackRate = audioPreferences.rate; media.loop = audioPreferences.loop;
  media.addEventListener('volumechange',() => { audioPreferences.volume = media.volume; });
  $('[data-audio-rate]',root).addEventListener('change',event => { const rate = Number(event.target.value); if ([0.5,0.75,1,1.25,1.5,2].includes(rate)) media.playbackRate = audioPreferences.rate = rate; });
  $('[data-audio-loop]',root).addEventListener('change',event => { media.loop = audioPreferences.loop = event.target.checked; });
  let switching = false;
  for (const button of $$('[data-audio-step]',root)) button.addEventListener('click',async () => {
    const next = queue[index + Number(button.dataset.audioStep)];
    if (switching || !next || activeTab() !== tab) return;
    switching = true;
    try {
      // Fetch first; navigation during the read must not switch the user's tab.
      const candidate = await api(`/api/items/${encodeURIComponent(next)}`);
      if (activeTab() !== tab || !media.isConnected) return;
      if (candidate.kind !== 'audio' || String(candidate.project_id) !== String(item.project_id)) throw new Error('这首音频已移动，请重新打开音乐列表。');
      await openItem(next);
      const opened = activeTab(), player = $('#editorContent audio');
      if (opened?.key !== `file:${next}` || opened.error || !player) return;
      opened.audioQueue = queue;
      // Update queue controls before requesting playback; no second audio decoder.
      renderEditorBody(opened);
      await $('#editorContent audio').play();
    } catch(error) { report(error); }
    finally { switching = false; }
  });
}
function stopImageZoomTracking() { imagePreviewCleanup?.(); imagePreviewCleanup = null; imageZoomObserver?.disconnect(); imageZoomObserver = null; }
function imageZoomRatio(image) {
  if (!image?.naturalWidth || !image.naturalHeight) return 0;
  const bounds = image.getBoundingClientRect();
  return Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
}
function updateImageZoomLabel(image = $('#mainImage')) {
  const label = $('#imageZoomPercent'); if (!label) return;
  const ratio = imageZoomRatio(image);
  label.textContent = ratio > 0 ? `图片 ${Math.round(ratio * 100)}%` : '图片 —';
}
function trackImageZoom(tab, image) {
  stopImageZoomTracking();
  const stage = image.closest('.media-stage');
  const listeners = new AbortController();
  let pan = null;
  const endPan = () => {
    const previous = pan; pan = null;
    stage?.classList.remove('image-panning');
    if (previous && stage?.hasPointerCapture(previous.id)) stage.releasePointerCapture(previous.id);
  };
  const movePan = event => {
    if (!pan || event.pointerId !== pan.id) return;
    if (!(event.buttons & 4) || activeTab() !== tab || $('#mainImage') !== image) { endPan(); return; }
    event.preventDefault(); event.stopPropagation();
    stage.scrollLeft -= event.clientX - pan.x; stage.scrollTop -= event.clientY - pan.y;
    pan.x = event.clientX; pan.y = event.clientY;
  };
  const finishPan = event => { if (pan && event.pointerId === pan.id) endPan(); };
  if (stage) {
    stage.addEventListener('wheel',imagePreviewWheel,{passive:false,signal:listeners.signal});
    stage.addEventListener('pointerdown',event => {
      if (event.button !== 1 || activeTab() !== tab || $('#mainImage') !== image) return;
      event.preventDefault(); event.stopPropagation(); endPan();
      pan = {id:event.pointerId,x:event.clientX,y:event.clientY};
      stage.classList.add('image-panning');
      try { stage.setPointerCapture(event.pointerId); } catch (_) { /* Document listeners also cover hosts without capture. */ }
    },{signal:listeners.signal});
    // Cancel native middle-click autoscroll without changing left-button image drag.
    for (const type of ['mousedown','auxclick']) stage.addEventListener(type,event => {
      if (event.button === 1) { event.preventDefault(); event.stopPropagation(); }
    },{signal:listeners.signal});
    stage.addEventListener('lostpointercapture',finishPan,{signal:listeners.signal});
    document.addEventListener('pointermove',movePan,{capture:true,passive:false,signal:listeners.signal});
    document.addEventListener('pointerup',finishPan,{capture:true,signal:listeners.signal});
    document.addEventListener('pointercancel',finishPan,{capture:true,signal:listeners.signal});
    window.addEventListener('blur',endPan,{signal:listeners.signal});
  }
  imagePreviewCleanup = () => { endPan(); listeners.abort(); };
  const update = () => { if (activeTab() === tab && $('#mainImage') === image) updateImageZoomLabel(image); };
  image.addEventListener('load',update,{once:true,signal:listeners.signal});
  if (typeof ResizeObserver !== 'undefined') { imageZoomObserver = new ResizeObserver(update); imageZoomObserver.observe(image); }
  update();
}
function imagePreviewWheel(event) {
  const tab=activeTab(),image=$('#mainImage');
  if (!(event.ctrlKey||event.metaKey) || !image || !['image','svg'].includes(tab?.item?.kind) || !event.deltaY) return;
  event.preventDefault();event.stopPropagation();
  if(!image.naturalWidth || !image.naturalHeight)return;
  const stage=image.closest('.media-stage'),before=image.getBoundingClientRect();
  const x=(event.clientX-before.left)/before.width,y=(event.clientY-before.top)/before.height;
  changeImageZoom(event.deltaY<0?'zoom-in':'zoom-out');
  const after=image.getBoundingClientRect();
  if(stage){stage.scrollLeft+=after.left+x*after.width-event.clientX;stage.scrollTop+=after.top+y*after.height-event.clientY;}
}
function changeImageZoom(action) {
  const image = $('#mainImage'), tab = activeTab();
  if (!image || !tab || !image.naturalWidth || !['zoom-fit','zoom-in','zoom-out'].includes(action)) return;
  if (action === 'zoom-fit') { tab.zoom = null; image.classList.remove('zoomed'); image.style.width = ''; image.style.height = ''; }
  else {
    tab.zoom = Math.min(4,Math.max(.25,(imageZoomRatio(image) || 1)*(action === 'zoom-in' ? 1.25 : .8)));
    image.classList.add('zoomed'); image.style.width = `${image.naturalWidth * tab.zoom}px`; image.style.height = 'auto';
  }
  updateImageZoomLabel(image);
}
function markdownToolbarHtml(tab) {
  if (!canUseMarkdownEditor(tab) || tab.mode === 'preview') return '';
  const commands = [['undo','↶','撤销'],['redo','↷','重做'],['bold','B','粗体'],['italic','I','斜体'],['strike','S','删除线'],['bullet','•','项目列表'],['ordered','1.','编号列表'],['task','☑','任务列表'],['quote','❞','引用'],['link','↗','链接'],['rule','—','分隔线'],['codeblock','{}','代码块']];
  return `<div class="markdown-format-tools" role="group" aria-label="Markdown 格式"><select class="markdown-heading-select" data-markdown-heading aria-label="标题层级" title="标题层级"><option value="">标题</option><option value="paragraph">正文</option>${[1,2,3,4,5,6].map(level => `<option value="heading${level}">H${level}</option>`).join('')}</select>${commands.map(([command,label,title]) => `<button class="icon-button" type="button" data-markdown-format="${command}" title="${title}" aria-label="${title}">${label}</button>`).join('')}</div>`;
}
function markdownDocumentHeading(tab) {
  const filename = tab.item.kind !== 'skill' && tab.item.path ? String(tab.item.path).replace(/\\/g,'/').split('/').at(-1) : tab.item.name;
  const title = tab.item.kind !== 'skill' && tab.item.path ? String(filename || tab.item.name).replace(/^(.+)\.[^.]+$/,'$1') : filename || tab.item.name;
  const writable = tab.source === 'file' && tab.content?.editable && !tab.loading;
  return `<header class="document-heading" contenteditable="false"><h1>${writable ? `<button type="button" class="document-title-button" data-action="rename-title" title="点击修改标题" aria-label="修改标题：${escapeHtml(title)}">${escapeHtml(title)}</button>` : escapeHtml(title)}</h1></header>`;
}
function applyMarkdownFormat(command) {
  const tab = activeTab();
  if (!tab?.markdownEditor || !editableMarkdown(tab) || tab.mode === 'preview' || !markdownInputReady(tab)) return false;
  return tab.markdownEditor.format(command);
}
function renderEditorToolbar(tab) {
  const text = ['markdown','text','skill'].includes(tab.item.kind); const editable = tab.content?.editable || (tab.source === 'skill' && tab.item.editable);
  const htmlModes = tab.item.kind === 'html' ? `<div class="editor-mode-switch" role="group" aria-label="HTML 视图"><button data-editor-mode="preview" class="${tab.mode === 'preview' ? 'active' : ''}">静态预览</button><button data-editor-mode="edit" class="${tab.mode === 'edit' ? 'active' : ''}">查看源码</button></div>` : '';
  const wordModes = tab.item.kind === 'docx' ? `<div class="editor-mode-switch" role="group" aria-label="Word 视图"><button data-editor-mode="preview" class="${tab.mode === 'preview' ? 'active' : ''}">文档预览</button>${editable ? `<button data-editor-mode="edit" class="${tab.mode === 'edit' ? 'active' : ''}">编辑文字</button>` : ''}</div>` : '';
  $('#editorToolbar').innerHTML = `${htmlModes}${wordModes}${text ? `<div class="editor-mode-switch" role="group" aria-label="文档视图">${canUseMarkdownEditor(tab) ? `<button data-editor-mode="live" class="${tab.mode === 'live' ? 'active' : ''}">实时预览</button>` : ''}<button data-editor-mode="edit" class="${tab.mode === 'edit' ? 'active' : ''}">${!editable ? '查看源码' : editableMarkdown(tab) ? '源码' : '编辑'}</button><button data-editor-mode="split" class="${tab.mode === 'split' ? 'active' : ''}">双栏</button><button data-editor-mode="preview" class="${tab.mode === 'preview' ? 'active' : ''}">预览</button></div>${markdownToolbarHtml(tab)}` : `<span class="editor-type-label">${icon(kindIcons[tab.item.kind])}${kindLabels[tab.item.kind] || '资源预览'}</span>`}<div class="editor-tool-actions">${tab.source==='file' && tab.item.kind==='markdown' && editable && tab.mode!=='preview' ? `<button type="button" class="button button-ghost button-small" data-action="insert-note-image" title="选择图片插入笔记，也可拖入或粘贴图片">${icon('image')}插入图片</button>` : ''}${readingDocument(tab)?`<button type="button" class="button button-ghost button-small" data-action="toggle-reading-library" aria-controls="library" aria-expanded="${!!tab.showLibrary}" title="${tab.showLibrary ? '收起文件列表，扩大阅读区域' : '显示文件列表，浏览其他文件'}">${icon('list')}${tab.showLibrary ? '专注阅读' : '显示列表'}</button>`:''}${documentSearchable(tab)?`<button type="button" class="icon-button" data-action="find-document" title="查找当前正文 · Ctrl+F" aria-label="查找正文">${icon('search')}</button>`:''}<button type="button" class="icon-button" data-action="capture-screen" title="截图到当前项目并复制图片" aria-label="截图">${icon('image')}</button>${['image','svg'].includes(tab.item.kind) ? `<button class="icon-button" data-action="zoom-out" aria-label="缩小" title="缩小">${icon('minus')}</button><button class="button button-ghost button-small" data-action="zoom-fit">适应</button><span id="imageZoomPercent" class="image-zoom-percent" aria-live="polite" title="图片相对于原始尺寸的比例">图片 —</span><button class="icon-button" data-action="zoom-in" aria-label="放大" title="放大">${icon('plus')}</button>` : ''}${editable && !tab.loading ? `<button class="button button-primary button-small" id="saveContentButton" data-action="save-content" ${!tab.dirty || tab.saving ? 'disabled' : ''}>${icon('save')}${tab.saving ? '保存中' : '保存'}</button>` : ''}${tab.source === 'file' ? `<button class="icon-button" data-action="open-native" title="用本机应用打开" aria-label="用本机应用打开">${icon('open')}</button>` : ''}<button class="icon-button inspector-toggle" data-action="toggle-inspector" title="显示资源信息与关联" aria-label="显示资源信息与关联">${icon('panel')}</button></div>`;
  if(tab.item.kind==='video'){
    $('.editor-tool-actions',$('#editorToolbar')).insertAdjacentHTML('afterbegin',videoWorkspaceToolbar(tab));
  }
  applyVideoWorkspaceLayout();
}
function renderEditorBody(tab) {
  if (tab.textComposing || tab.markdownEditor?.isComposing() || activeDocxEditorTab?.docxEditor?.isComposing() || [...canvasTabs].some(value=>value.canvasEditor?.isComposing())) return;
  unmountReading();
  unmountDocxEditor(); unmountDocxPreview();
  unmountXmindEditor();
  for(const value of canvasTabs)value.canvasEditor.setActive(false);
  const showingCanvas=tab.item.kind==='excalidraw' && !tab.loading && !tab.error;
  if($('#editorCanvasLayer'))$('#editorCanvasLayer').hidden=!showingCanvas;$('#editorContent').hidden=showingCanvas;
  stopImageZoomTracking();
  const playingVideo = $('#editorContent video');
  if (tab.item.kind === 'video' && !tab.loading && !tab.error && playingVideo?.dataset.tabKey === tab.key && playingVideo.dataset.mediaPath === String(tab.item.path || '') && playingVideo.dataset.mediaUrl === String(tab.item.media_url || `/api/media/${encodeURIComponent(tab.item.id)}`)) { playingVideo.setAttribute('aria-label',tab.item.name); applyVideoWorkspaceLayout(); return; }
  const playingAudio = $('#editorContent audio');
  if (tab.item.kind === 'audio' && !tab.loading && !tab.error && playingAudio?.dataset.tabKey === tab.key && playingAudio.dataset.mediaPath === String(tab.item.path || '') && playingAudio.dataset.queue === JSON.stringify(tab.audioQueue)) { $('.audio-stage h3').textContent = tab.item.name; playingAudio.setAttribute('aria-label',tab.item.name); return; }
  stopPreviewMedia(true);
  const root = $('#editorContent'); if (tab.loading) { root.innerHTML = '<div class="editor-loading"><span class="spinner"></span><span>正在打开文件…</span></div>'; return; }
  if (tab.error) { root.innerHTML = emptyHtml('这个文件暂时无法打开',tab.error,'alert','重新载入','retry-detail'); return; }
  const item = tab.item;
  if (['markdown','text','skill'].includes(item.kind)) {
    const enhanced = canUseMarkdownEditor(tab); if (tab.mode === 'live' && !enhanced) tab.mode = 'edit';
    const pagedSource = !tab.content?.editable && tab.draft.length > window.YingXuPreview.PAGE_CHARACTERS;
    const editorMarkup = pagedSource ? '<article id="textReader" class="markdown-preview" aria-label="只读源码"></article>' : enhanced ? '<div id="liveMarkdownHost" class="live-markdown-host"></div>' : `<textarea id="textEditor" class="text-editor" aria-label="${escapeHtml(item.name)} 文本编辑" spellcheck="false" ${!tab.content?.editable ? 'readonly' : ''}></textarea>`;
    root.innerHTML = `<div class="document-workspace">${markdownDocumentHeading(tab)}${pagedSource ? `<p class="markdown-source-notice">${escapeHtml(tab.content.notice || '长文只读 · 原文件保持不变')}</p>` : ''}${editableMarkdown(tab) && window.YingXuMarkdown && !enhanced ? '<p class="markdown-source-notice">此文档使用源码编辑，以保留混合换行或较大的完整内容。</p>' : ''}<div class="text-workspace ${tab.mode === 'split' ? 'split' : ''}">${tab.mode !== 'preview' ? editorMarkup : ''}${['split','preview'].includes(tab.mode) ? '<article id="markdownPreview" class="markdown-preview"></article>' : ''}</div></div>`;
    if (pagedSource && tab.mode !== 'preview') mountReading(tab,$('#textReader'),true);
    if (enhanced && tab.mode !== 'preview') mountMarkdownEditor(tab,$('#liveMarkdownHost'));
    const editor = $('#textEditor'); if (editor) { tab.textComposing=false;editor.addEventListener('compositionstart',()=>{tab.textComposing=true;});editor.addEventListener('compositionend',()=>{tab.textComposing=false;});editor.value = tab.draft; editor.addEventListener('input',() => { tab.draft = preserveTextNewlines(tab.draft,editor.value); markDirty(tab); if ($('#markdownPreview')) updatePreview(tab); }); editor.addEventListener('keydown',event => { if (event.key === 'Tab' && !editor.readOnly) { event.preventDefault(); const start = editor.selectionStart,end = editor.selectionEnd; editor.setRangeText('  ',start,end,'end'); tab.draft = preserveTextNewlines(tab.draft,editor.value); markDirty(tab); updatePreview(tab); } }); }
    updatePreview(tab);
  } else if (item.kind === 'xmind') {
    root.replaceChildren();
    if (!window.YingXuXmind) { root.textContent='思维导图组件未载入，请重新打开映序。';return; }
    const linkMount = {}; tab.xmindLinkMount = linkMount;
    tab.xmindEditor=window.YingXuXmind.mount({parent:root,value:tab.draft,editable:!!tab.content?.editable,selectedId:tab.xmindSelected,sheetIndex:tab.xmindSheet || 0,viewState:tab.xmindView || {},onViewChange:value=>{tab.xmindView=value;},onCopy:value=>copyText(value),notice:tab.content?.notice,onChange:value=>{tab.draft=value;markDirty(tab);},onSelection:(id,sheet)=>{tab.xmindSelected=id;tab.xmindSheet=sheet;},onComposition:value=>{tab.textComposing=value;},onBlocked:message=>toast(message || '请先确认正在输入的文字。','info'),onPickLink:async()=>pickXmindLink(tab,linkMount),onOpenLink:async href=>openXmindLink(tab,linkMount,href)});activeXmindEditorTab=tab;
  } else if (item.kind === 'excalidraw') {
    root.innerHTML='<div class="canvas-editor-host"></div>';
    if (!window.YingXuCanvas) { root.textContent='画板组件未载入，请重新打开映序。'; return; }
    if (!tab.canvasEditor) {
      tab.canvasEditor=window.YingXuCanvas.create({value:tab.draft,onChange:value=>{if(value!==tab.draft){tab.draft=value;markDirty(tab);}},onError:report,onSave:()=>saveTab(tab)});canvasTabs.add(tab);
    } else tab.canvasEditor.setValue(tab.draft);
    if(!tab.canvasHost){tab.canvasHost=document.createElement('div');tab.canvasHost.className='canvas-editor-host';$('#editorCanvasLayer').appendChild(tab.canvasHost);}
    tab.canvasEditor.mount(tab.canvasHost);tab.canvasEditor.setActive(true);
  } else if (item.kind === 'docx') {
    const notice = `<div class="docx-notice">${icon('info')}<span>${escapeHtml(tab.content?.notice || '结构预览保留正文、表格和图片。精确分页及复杂浮动版式请使用 Word。')}</span></div>`;
    const preview = tab.mode === 'preview' && window.YingXuDocx;
    root.innerHTML = `<div class="docx-editor">${notice}<div class="docx-editor-mount"></div></div>`;
    if(preview){tab.docxPreview=window.YingXuDocx.mount({parent:$('.docx-editor-mount',root),content:tab.content,paragraphs:tab.paragraphs||[],page:tab.docxPreviewPage||0,onPageChange:page=>{tab.docxPreviewPage=page;}});activeDocxPreviewTab=tab;}
    else {
      const parent = $('.docx-editor-mount',root);
      if (!window.YingXuDocxEditor) { parent.textContent = '文字编辑组件未载入，请重新打开映序后重试。'; return; }
      tab.docxEditor = window.YingXuDocxEditor.mount({parent,paragraphs:tab.paragraphs || [],editable:!!tab.content?.editable,page:tab.docxPage || 0,
        onChange:() => markDirty(tab),onPageChange:page => { tab.docxPage = page; },onBlocked:() => toast('请先确认正在输入的文字，再翻页。','info')});
      activeDocxEditorTab = tab;
    }
  } else if (item.kind === 'html') {
    const notice = `<p class="html-preview-notice">${escapeHtml(tab.content?.notice || '静态预览，不运行脚本或联网；源码只读。')}</p>`;
    if (tab.mode === 'edit') {
      root.innerHTML = `<div class="html-workspace">${notice}<textarea id="htmlSource" class="text-editor" aria-label="HTML 源码（只读）" readonly spellcheck="false"></textarea></div>`;
      $('#htmlSource',root).value = tab.content?.content || '';
    } else {
      const safe = window.YingXuHtmlPreview.document(tab.content?.preview_html || '');
      root.innerHTML = `<div class="html-workspace">${notice}<iframe class="html-preview-frame" sandbox="" referrerpolicy="no-referrer" title="${escapeHtml(item.name)} 静态预览" srcdoc="${escapeHtml(safe)}"></iframe></div>`;
    }
  } else if (['image','svg'].includes(item.kind)) root.innerHTML = `<div class="media-stage ${item.kind === 'svg' ? 'svg-stage' : ''}"><img id="mainImage" src="${escapeHtml(item.kind === 'svg' ? tab.content?.preview_url || '' : item.media_url || `/api/media/${encodeURIComponent(item.id)}`)}" alt="${escapeHtml(item.name)}" decoding="async">${item.kind === 'svg' ? '<span class="svg-preview-notice">SVG 静态预览 · 原文件保持不变</span>' : ''}</div>`;
  else if (item.kind === 'video') {
    if (!window.YingXuVideo) { root.textContent='视频组件未载入，请重新打开。'; return; }
    workspaceVideo=window.YingXuVideo.mount(root,{name:item.name,src:item.media_url || `/api/media/${encodeURIComponent(item.id)}`,autoplay:preference('autoplay_media')});
    workspaceVideo.video.dataset.tabKey=tab.key;workspaceVideo.video.dataset.mediaPath=String(item.path || '');workspaceVideo.video.dataset.mediaUrl=String(item.media_url || `/api/media/${encodeURIComponent(item.id)}`);
    workspaceVideoReview=window.YingXuVideoReview?.mount(workspaceVideo,{tab,api,inspector:$('#inspector'),onDirty:()=>{renderTabs();if(activeTab()===tab)renderEditorStatus(tab);}});
  }
  else if (item.kind === 'audio') { renderAudioPlayer(tab,root); const audio = $('audio',root); audio.dataset.mediaPath = String(item.path || ''); audio.dataset.queue = JSON.stringify(tab.audioQueue); }
  else if (item.kind === 'pdf') root.innerHTML = `<div class="media-stage pdf-stage"><iframe title="${escapeHtml(item.name)} PDF 预览" src="${escapeHtml(item.media_url || `/api/media/${encodeURIComponent(item.id)}`)}"></iframe></div>`;
  else root.innerHTML = emptyHtml(item.kind === 'model' ? '3D 模型已归入项目' : '文件已归入项目',item.kind === 'model' ? '可管理分类、制作状态与镜头关联。打开本机的 3D 工具继续编辑，渲染的白模视频可以在这里直接播放。' : '可管理分类、标签与关联，使用本机应用查看这个文件。',kindIcons[item.kind],'用本机应用打开','open-native');
  const media = $('video,audio,#mainImage',root); if (media) media.addEventListener('error',() => toast(tab.source === 'external' ? '当前播放环境无法预览此文件；可复制右侧文件路径，使用其他应用打开。' : '预览未能打开；可使用“用本机应用打开”查看文件。','error',6000),{once:true});
  if (['image','svg'].includes(item.kind)) trackImageZoom(tab,$('#mainImage',root));
}
function markDirty(tab) {
  const wasDirty = !!tab.dirty;
  documentSearchUI?.refresh();tab.dirty = true; tab.saved = false; tab.draftStorage = 'pending'; renderTabs();
  // A late iframe change can arrive between Save mouse down/up. Keep the
  // enabled toolbar controls attached while the document remains dirty.
  if (activeTab() === tab) { if (!wasDirty) renderEditorToolbar(tab); renderEditorStatus(tab); }
  persistDrafts();
}
function renderEditorStatus(tab) { const dirty = tab.dirty || tab.propertiesDirty || tab.videoReviewDirty; $('#editorStatus').innerHTML = `<span class="${dirty ? 'unsaved-state' : 'saved-state'}">${dirty ? (tab.conflict ? '检测到外部更改 · 草稿已保留' : tab.videoReviewDirty ? '审片记录未保存' : tab.propertiesDirty ? '制作信息未保存' : draftStateLabel(tab)) : `${icon('check')}${tab.saved ? '已保存 · 原版本已备份' : tab.content?.editable ? '文件已载入' : '预览模式'}`}</span><span>${tab.content ? `${(tab.item.kind === 'docx' ? tab.paragraphs?.map(value => value.text).join('') || '' : tab.draft || '').length.toLocaleString()} 字符` : formatSize(tab.item.size)}${tab.content?.editable || tab.propertiesDirty || tab.videoReviewDirty ? ' · Ctrl S 保存' : ''}</span>`; }
let previewTimer;
let activeReadingTab=null;
function unmountReading(){if(!activeReadingTab)return;for(const key of ['previewReader','sourceReader']){activeReadingTab[key]?.destroy();delete activeReadingTab[key];}activeReadingTab=null;}
function mountReading(tab,parent,source=false){
  const key=source?'sourceReader':'previewReader';tab[key]?.destroy();
  if(tab.readingModel?.source!==tab.draft)tab.readingModel=window.YingXuPreview.createDocument(tab.draft);
  tab[key]=window.YingXuPreview.mount({parent,model:tab.readingModel,source,offset:tab.readingOffset||0,onPosition:value=>{tab.readingOffset=value;},inline:text=>markdownInlineForTab(text,tab)});activeReadingTab=tab;
}
function updatePreview(tab) { clearTimeout(previewTimer); previewTimer = setTimeout(() => {
  const parent=$('#markdownPreview');if(!parent || state.activeKey!==tab.key)return;
  if(tab.readingModel?.source!==tab.draft)tab.readingModel=window.YingXuPreview.createDocument(tab.draft);
  if(tab.readingModel.pages.length>1)mountReading(tab,parent);
  else {tab.previewReader?.destroy();delete tab.previewReader;parent.innerHTML=markdown(tab.draft,tab);}
},120); }
function inlineMarkdown(text,imageResolver = () => null,linkResolver = () => null) {
  return window.YingXuPreview.inline(text,imageResolver,linkResolver);
}
function markdown(raw,tab) {
  return window.YingXuPreview.render(raw,text=>markdownInlineForTab(text,tab));
}
function markdownInlineForTab(text,tab) {
  return inlineMarkdown(text,(url,options)=>markdownImageURL(tab,url,options),(name,url)=>tab?.source==='file' && window.YingXuDocumentLinks?.relativeLink(url) ? window.YingXuDocumentLinks.renderLink(name,url,tab.id) : null);
}

async function saveTab(tab = activeTab()) {
  if (!markdownInputReady(tab)) return false;
  if (!tab || !tab.dirty || tab.saving || !tab.content?.editable) return !tab?.dirty; tab.saving = true; if (activeTab() === tab) renderEditorToolbar(tab);
  try {
    const savingDraft = tab.draft; const savingParagraphs = JSON.stringify((tab.paragraphs || []).map(({id,text}) => ({id,text})));
    const originals = new Map((tab.content.paragraphs || []).map(paragraph => [String(paragraph.id),paragraph.text]));
    const body = tab.item.kind === 'docx' ? {etag:tab.content.etag,paragraphs:tab.paragraphs.filter(paragraph => paragraph.editable && paragraph.text !== originals.get(String(paragraph.id))).map(({id,text}) => ({id,text}))} : {etag:tab.content.etag,content:savingDraft};
    const response = await api(tab.source === 'external' ? `/api/external/${encodeURIComponent(tab.id)}/content` : tab.source === 'skill' ? `/api/skills/${encodeURIComponent(tab.id)}` : `/api/content/${encodeURIComponent(tab.id)}`,{method:tab.source === 'external' ? 'POST' : 'PUT',body});
    const result = tab.source === 'external' ? response.content : response;
    tab.content = {...tab.content,...result}; tab.dirty = tab.draft !== savingDraft || JSON.stringify((tab.paragraphs || []).map(({id,text}) => ({id,text}))) !== savingParagraphs; tab.conflict = false; tab.saved = !tab.dirty; tab.saving = false; if (!tab.dirty) delete state.drafts[tab.key]; persistDrafts();
    if (activeTab() === tab) { renderTabs(); renderEditorToolbar(tab); renderEditorStatus(tab); } toast('已保存，原版本已备份。');
    if (tab.source === 'file') { const item = await api(`/api/items/${encodeURIComponent(tab.id)}`); tab.item = item; if (activeTab() === tab) renderInspector(); await refreshProjects(); if (state.section === 'assets') loadItems(); }
    else if (tab.source === 'external') { tab.item = {...tab.item,...response}; delete tab.item.content; renderTabs(); if (activeTab() === tab) renderInspector(); }
    else { tab.item = {...tab.item,...result,kind:'skill',bound:tab.item.bound}; state.skills = state.skills.map(skill => String(skill.id) === String(tab.id) ? {...skill,...tab.item} : skill); if (state.section === 'skills') renderSkills(); renderTabs(); if (activeTab() === tab) renderInspector(); }
    return markdownInputReady(tab) && !tab.dirty;
  } catch(error) {
    tab.saving = false; if (error.status === 409) { tab.conflict = true; toast('文件已被其他程序修改。你的草稿仍保留，请先复制草稿，再重新打开文件核对。','error',11000); }
    else report(error); if (activeTab() === tab) { renderEditorToolbar(tab); renderEditorStatus(tab); } return false;
  }
}

function renderInspector() {
  renderInspectorContent();
  const tab=activeTab();
  if(tab?.item?.kind==='video'&&!tab.loading&&!tab.error&&workspaceVideoReview?.tabKey===tab.key)workspaceVideoReview.attachInspector($('#inspector'));
}
function renderInspectorContent() {
  const tab = activeTab(); const root = $('#inspector');
  if (!tab) { root.innerHTML = projectInspectorHtml(); return; }
  if (tab.error) { root.innerHTML = `<div class="inspector-heading"><span>资源信息尚未载入</span>${icon('alert')}</div><div class="project-panel"><p>完整制作信息未能读取，暂时不能修改属性。</p><p style="margin:12px 0 20px">${escapeHtml(tab.error)}</p><button class="button button-secondary" data-action="retry-detail">${icon('refresh')}重新载入</button></div>`; return; }
  if (tab.loading || (tab.source === 'file' && !tab.detailReady)) { root.innerHTML = '<div class="inspector-heading"><span>正在载入资源信息</span></div><div class="project-panel"><span class="spinner"></span><p style="margin-top:15px">正在读取完整制作信息与关联资源…</p></div>'; return; }
  if (tab.source === 'external') { root.innerHTML = `<div class="inspector-heading"><span>本地文件</span>${icon('eye')}</div><div class="project-panel"><h3>${escapeHtml(tab.item.name)}</h3><p>${escapeHtml(tab.content?.editable ? '直接编辑原文件，保存前自动备份。未加入项目。' : '此文件仅预览，未加入项目。')}</p><p class="trash-preview-path">${escapeHtml(tab.item.path)}</p><p>${escapeHtml(kindLabels[tab.item.kind] || '文件')} · ${formatSize(tab.item.size)}</p><button class="button button-secondary" data-action="copy-path">复制文件路径</button></div>`; return; }
  if (tab.source === 'skill') { renderSkillInspector(tab); return; }
  const item = tab.item; const properties = {...item,...tab.propertiesDraft}; const metadata = {...item.metadata,...tab.propertiesDraft?.metadata}; const relations = item.relations || []; const versions = item.versions || [];
  root.innerHTML = `<div class="inspector-heading"><span>资源信息</span><button class="icon-button" data-action="toggle-inspector" aria-label="收起资源信息" title="收起资源信息">${icon('panel')}</button></div><div class="inspector-section"><h2 class="inspector-item-title">${escapeHtml(item.name)}</h2><div class="inspector-filetype">${escapeHtml(kindLabels[item.kind] || '文件')} · ${formatSize(item.size)} · ${escapeHtml(categoryLabel(item.category))}</div><div class="inspector-actions"><button class="button button-secondary" data-action="reveal">${icon('folder')}定位文件</button><button class="button button-secondary" data-action="open-native">${icon('open')}本机打开</button></div><div class="inspector-actions"><button class="button button-ghost" data-action="rename-file">${icon('file')}文件重命名</button><button class="button button-ghost native-drag-handle" data-drag-file="${escapeHtml(item.id)}" title="按住，把真实文件拖到其他软件">${icon('upload')}拖出文件</button></div></div><form id="propertiesForm" class="inspector-section"><h3>制作信息</h3><div class="field"><label for="propertyName">显示名称</label><input id="propertyName" name="name" value="${escapeHtml(properties.name)}" maxlength="240" required><p class="field-hint">仅改变工作台名称；磁盘文件名请用上方重命名。</p></div><div class="fields-two"><div class="field"><label for="propertyCategory">资源分类</label><select id="propertyCategory" disabled>${optionHtml(categoryDefs.filter(value => value.key !== 'all'),properties.category)}</select></div><div class="field"><input type="hidden" name="category" value="${escapeHtml(properties.category)}"><label for="propertyStatus">制作状态</label><select id="propertyStatus" name="status">${optionHtml(statuses,properties.status || '待开始')}</select></div></div><div class="field"><label for="propertyTags">标签</label><input id="propertyTags" name="tags" value="${escapeHtml((properties.tags || []).join('，'))}" placeholder="夜景，主角，第一集"><p class="field-hint">用逗号分隔，可在高级检索中组合查询。</p></div><div class="field"><label for="propertyNotes">制作备注</label><textarea id="propertyNotes" name="notes" placeholder="记下需要调整或继续推进的地方…">${escapeHtml(properties.notes || '')}</textarea></div><details class="metadata-details" ${properties.category === 'shots' ? 'open' : ''}><summary>分镜与生成参数</summary><div class="fields-two">${metadataInput('镜号','shot_number',metadata.shot_number)}${metadataInput('时长（秒）','duration',metadata.duration)}${metadataInput('景别','shot_size',metadata.shot_size)}${metadataInput('摄影机 / 运镜','camera',metadata.camera)}</div><div class="field"><label for="meta_prompt">生成提示词</label><textarea id="meta_prompt" name="meta_prompt" placeholder="这个版本使用的提示词…">${escapeHtml(metadata.prompt || '')}</textarea></div><div class="field"><label for="meta_negative_prompt">反向提示词</label><textarea id="meta_negative_prompt" name="meta_negative_prompt">${escapeHtml(metadata.negative_prompt || '')}</textarea></div><div class="fields-two">${metadataInput('种子','seed',metadata.seed)}${metadataInput('版本','version',metadata.version)}</div>${metadataInput('模型','model',metadata.model)}</details><button class="button button-secondary properties-save" type="submit" disabled>${icon('save')}保存制作信息</button></form><div class="inspector-section"><h3>关联资源<span>${relations.length}</span></h3>${relations.length ? relations.map(relation => { const related = relation.item || {}; return `<div class="relation-item"><button data-item="${escapeHtml(related.id || relation.target_id)}">${icon(kindIcons[related.kind])}<span class="relation-copy"><span class="relation-name">${escapeHtml(related.name || '关联资源')}</span><span class="relation-type">${escapeHtml(relation.relation || '关联')}</span></span></button><button class="icon-button" data-remove-relation="${escapeHtml(relation.id)}" title="解除关联" aria-label="解除关联">${icon('close')}</button></div>`; }).join('') : '<p class="relation-empty">把这个分镜用到的角色、场景、道具、白模或生成版本连接起来。</p>'}<button class="button button-secondary button-small add-relation" data-action="add-relation">${icon('plus')}添加关联</button></div><div class="inspector-section"><h3>文件信息</h3><dl class="file-details"><dt>本地路径</dt><dd class="file-path">${escapeHtml(item.path)}</dd><dt>更新时间</dt><dd>${formatDate(item.mtime || item.updated,true)}</dd><dt>资源大小</dt><dd>${formatSize(item.size)}</dd></dl><button class="inline-link-button" data-action="copy-path">复制文件路径</button></div>${versions.length ? `<div class="inspector-section"><h3>保存前的版本<span>${versions.length}</span></h3>${versions.slice(0,5).map(version => `<div class="version-row"><span>${formatDate(version.created,true)}</span><span>${formatSize(version.size)}</span></div>`).join('')}<p class="field-hint">备份保存在本地，原版本不会被覆盖。</p></div>` : ''}<button class="remove-item-button" data-action="remove-item">删除文件（可恢复）</button>`;
  const form = $('#propertiesForm');
  $('.inspector-actions',root)?.insertAdjacentHTML('beforeend',`<button class="button button-secondary" data-action="move-active">${icon('move')}移动到</button>`);
  const sourceFields = [['source_prompt','原始提示词 / 节点参数'],['source_parameters','原始生成参数'],['source_workflow','原始工作流']].filter(([key]) => metadata[key]);
  if (sourceFields.length) form.insertAdjacentHTML('afterend',`<div class="inspector-section"><details class="metadata-details"><summary>原文件中的生成信息</summary><p class="field-hint" style="margin-bottom:14px">从文件中读取，保留原始内容。这里查看与复制，不改变你自己的制作参数。</p>${sourceFields.map(([key,label]) => { const value = typeof metadata[key] === 'string' ? metadata[key] : JSON.stringify(metadata[key],null,2); return `<div class="field"><label>${label}</label><textarea readonly aria-label="${label}" spellcheck="false">${escapeHtml(value.slice(0,20000))}</textarea>${value.length > 20000 ? '<p class="field-hint">此处显示前 2 万字符，复制可获取完整内容。</p>' : ''}<button class="inline-link-button" type="button" data-copy-source="${key}">复制完整内容</button></div>`; }).join('')}</details></div>`);
  $('.properties-save',form).disabled = !tab.propertiesDirty || !!tab.propertiesSaving;
  const changed = () => { captureProperties(tab,form); $('.properties-save',form).disabled = !!tab.propertiesSaving; renderTabs(); renderEditorStatus(tab); persistDrafts(); };
  form.addEventListener('input',changed); form.addEventListener('change',changed);
  form.addEventListener('submit',async event => { event.preventDefault(); captureProperties(tab,form); await saveProperties(tab); });
}
function projectInspectorHtml() {
  const project = currentProject(); const folder = currentFolder(); const counts = project?.counts || {};
  if (state.section === 'trash') return `<div class="inspector-heading"><span>回收站说明</span>${icon('restore')}</div><div class="project-panel"><h3>恢复，或确认后清理</h3><p>“恢复”将条目放回映序。点击“删除”或“清空回收站”，先核对文件位置，再将项目内文件移入 ${systemTrashName()}。</p><div class="panel-separator"></div><p>成功清理后请到 ${systemTrashName()}找回原文件；映序不再提供恢复。外部引用与外部 SKILL 的原文件保留。被其他项目使用或已变化的内容会提示原因。</p></div>`;
  if (state.section === 'skills') return `<div class="inspector-heading"><span>SKILL 管理</span>${icon('skills')}</div><div class="project-panel"><p>打开 SKILL 查看说明、编辑自建版本，或绑定到当前项目。</p><div class="panel-separator"></div><button class="button button-secondary" data-action="new-skill">${icon('plus')}创建 SKILL</button><p style="margin-top:16px">卡片右上角可删除自建 SKILL，或隐藏外部来源；回收站支持恢复。</p></div>`;
  if (state.section === 'context') return `<div class="inspector-heading"><span>协作管理</span>${icon('context')}</div><div class="project-panel"><p>建立任务并固定本轮材料，再把交接交给 AI。成果归入原轮次，预览后再明确审核。</p><div class="panel-separator"></div><p>项目交接与 MCP 连接在项目工具中切换；窄窗口可点击“交接 / MCP”展开。</p></div>`;
  if (folder) return `<div class="inspector-heading"><span>文件夹信息</span>${icon('folder')}</div><div class="project-panel"><h3>${escapeHtml(folder.name)}</h3><p>${escapeHtml(categoryLabel(folder.category))} · ${folder.count || 0} 个直属文件</p><div class="panel-separator"></div><dl class="file-details"><dt>位置</dt><dd class="file-path">${escapeHtml(folder.path)}</dd></dl><div class="inspector-actions"><button class="button button-secondary" data-action="rename-current-folder">重命名</button><button class="button button-ghost" data-action="trash-current-folder">${icon('trash')}删除</button></div></div>`;
  return `<div class="inspector-heading"><span>项目信息</span>${icon('folder')}</div><div class="project-panel"><h3>${escapeHtml(project?.name || '尚未选择项目')}</h3>${project?.description ? `<p>${escapeHtml(project.description)}</p>` : ''}<dl class="project-detail-list"><div><dt>资源</dt><dd>${counts.total || 0}</dd></div><div><dt>分镜</dt><dd>${counts.shots || 0}</dd></div><div><dt>已完成分镜</dt><dd>${counts.completed || 0}</dd></div></dl>${project ? `<div class="panel-separator"></div><div class="field-label">项目目录</div><p class="file-path" style="margin-top:9px">${escapeHtml(project.root)}</p><div class="panel-separator"></div><button class="quick-start-link" data-action="new-item">${icon('file')}<span>新建文档</span></button><button class="quick-start-link" data-action="new-folder">${icon('folder')}<span>新建文件夹</span></button><button class="quick-start-link" data-action="edit-current-project">${icon('more')}<span>编辑项目</span></button>` : '<button class="button button-primary" data-action="new-project">创建项目</button>'}</div>`;
}
function metadataInput(label,name,value) { return `<div class="field"><label for="meta_${name}">${label}</label><input id="meta_${name}" name="meta_${name}" value="${escapeHtml(value ?? '')}"></div>`; }

function captureProperties(tab,form) {
  if (!tab || tab.loading || tab.error || !tab.detailReady || tab.source !== 'file') return;
  const data = new FormData(form); const metadata = {};
  ['shot_number','duration','shot_size','camera','prompt','negative_prompt','seed','version','model'].forEach(key => { metadata[key] = String(data.get(`meta_${key}`) || '').trim(); });
  tab.propertiesDraft = {name:String(data.get('name') || '').trim(),category:data.get('category'),status:data.get('status'),tags:String(data.get('tags') || '').split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean),notes:String(data.get('notes') || ''),metadata};
  tab.propertiesDirty = true;
}
async function saveProperties(tab = activeTab()) {
  if (!tab || !tab.propertiesDirty) return true;
  if (tab.loading || tab.error || !tab.detailReady || tab.source !== 'file') { toast('完整资源信息尚未载入，暂时不能保存制作信息。','error'); return false; }
  if (tab.propertiesSaving) return false;
  const snapshot = JSON.stringify(tab.propertiesDraft); const draft = JSON.parse(snapshot);
  if (!draft.name?.trim()) { toast('请填写显示名称后再保存。','error'); return false; }
  tab.propertiesSaving = true; if (activeTab() === tab && $('#propertiesForm')) $('.properties-save',$('#propertiesForm')).disabled = true;
  try {
    const result = await api(`/api/items/${encodeURIComponent(tab.id)}`,{method:'PATCH',body:{...draft,metadata:{...tab.item.metadata,...draft.metadata}}});
    tab.item = {...tab.item,...result}; tab.propertiesDirty = JSON.stringify(tab.propertiesDraft) !== snapshot;
    if (!tab.propertiesDirty) tab.propertiesDraft = null; tab.propertiesSaving = false; persistDrafts(true); renderTabs();
    if (activeTab() === tab) { renderInspector(); renderEditorStatus(tab); }
    toast('制作信息已更新。'); await refreshProjects().catch(report); if (state.section === 'assets') await loadItems(); return !tab.propertiesDirty;
  } catch(error) { tab.propertiesSaving = false; if (activeTab() === tab && $('#propertiesForm')) $('.properties-save',$('#propertiesForm')).disabled = false; persistDrafts(true); report(error); return false; }
}
async function guardProperties(tab = activeTab()) {
  if(state.section==='production'&&productionUI&&!await productionUI.beforeLeave())return false;
  if (!markdownInputReady(tab)) return false;
  if (state.restoringDrafts) return true;
  if (!tab?.propertiesDirty) return true;
  const choice = await choose('制作信息还没有保存',`「${tab.item.name}」的名称、标签、备注或分镜参数有未保存修改。`,[{key:'cancel',label:'继续编辑',style:'ghost'},{key:'discard',label:'放弃修改',style:'secondary'},{key:'save',label:'保存制作信息',style:'primary'}]);
  if (!choice || choice === 'cancel') return false;
  if (choice === 'save') return saveProperties(tab);
  tab.propertiesDirty = false; tab.propertiesDraft = null; persistDrafts(true); renderTabs(); if (activeTab() === tab) { renderInspector(); renderEditorStatus(tab); } return true;
}
async function saveCurrent() {
  const tab = activeTab(); if (!tab) return;
  if (tab.dirty && !await saveTab(tab)) return;
  if (tab.videoReviewDirty && (typeof tab.saveVideoReview !== 'function' || !await tab.saveVideoReview())) return;
  if (tab.propertiesDirty) await saveProperties(tab);
}

function showDialog({title,subtitle='',body='',submit='确定',wide=false,onSubmit,actions}) {
  incrementalUpdateUI?.dispose();
  const dialog = $('#appDialog'); if (dialog.open) dialog.close(); const sequence = ++state.modalSequence; state.modalBusy = false; dialog.classList.toggle('wide',wide);
  $('#dialogTitle').textContent = title; $('#dialogSubtitle').textContent = subtitle; $('#dialogBody').innerHTML = body; $('#dialogError').hidden = true;
  $('#dialogActions').innerHTML = actions || `<button type="button" class="button button-ghost" data-dialog-cancel>取消</button><button type="submit" class="button button-primary">${escapeHtml(submit)}</button>`;
  $('#dialogForm').onsubmit = async event => { event.preventDefault(); if (state.modalBusy || !onSubmit) return; state.modalBusy = true; $('#dialogError').hidden = true; const submitButton = $('#dialogActions button[type="submit"]'); if (submitButton) submitButton.disabled = true;
    try { const close = await onSubmit($('#dialogForm')); if (sequence === state.modalSequence && close !== false) dialog.close(); }
    catch(error) { if (sequence === state.modalSequence) { $('#dialogError').textContent = error.message; $('#dialogError').hidden = false; } }
    finally { if (sequence === state.modalSequence) { state.modalBusy = false; if (submitButton) submitButton.disabled = false; } }
  };
  $$('[data-dialog-cancel]').forEach(button => button.addEventListener('click',() => { if (!state.modalBusy) dialog.close(); })); dialog.showModal(); $('#dialogForm').scrollTop = 0; return dialog;
}
function choose(title,subtitle,choices) {
  return new Promise(resolve => {
    const dialog=showDialog({title,subtitle,actions:choices.map(choice=>`<button type="button" class="button button-${choice.style || 'secondary'}" data-choice="${choice.key}">${choice.label}</button>`).join('')});
    const sequence=state.modalSequence;let resolved=false;
    const finish=value=>{if(resolved)return;resolved=true;dialog.removeEventListener('close',closed);resolve(value);};
    const closed=()=>{
      // close is queued: an older dialog may emit it after this dialog opens.
      if(dialog.open && state.modalSequence===sequence)return;
      finish(null);
    };
    $$('[data-choice]',dialog).forEach(button=>button.addEventListener('click',()=>{finish(button.dataset.choice);dialog.close();}));
    dialog.addEventListener('close',closed);
  });
}
async function newProjectDialog() {
  if(entityCreationBusy || Date.now()-entityCreationTimes.project<600)return false;
  entityCreationBusy=true;
  const folder = sidebarProjectFolder(), folderId = folder === '*' || folder === '' ? null : folder;
  try{
    if(!await guardProperties())return false;
    entityCreationTimes.project=Date.now();
    if(!pendingCreatedProject){
      // A local guard blocks before any POST. Leave an earlier uncertain request intact.
      if(state.migrationBusy)throw new Error('项目正在迁移，请完成后再编辑或导入。');
      if(!pendingProjectCreation){
        if(!window.crypto?.getRandomValues)throw new Error('无法生成项目请求标识，请在本地映序窗口中重试。');
        const requestId=Array.from(window.crypto.getRandomValues(new Uint8Array(16)),value=>value.toString(16).padStart(2,'0')).join('');
        pendingProjectCreation={body:{folder_id:folderId,request_id:requestId},uncertain:false};
      }
      try{
        const project=await api('/api/projects',{method:'POST',body:pendingProjectCreation.body});
        if(!project||typeof project.id!=='string'||!project.id||typeof project.root!=='string'||!project.root)throw new Error('项目创建响应不完整，暂时无法核对结果。');
        pendingCreatedProject=project;
      }catch(error){
        // A later guard rejection cannot settle an earlier POST whose result was lost.
        const rejected=!error.unknownResult&&error.status>=400&&error.status<500;
        if(rejected&&(error.project_creation_resolved===true||(!pendingProjectCreation.uncertain&&error.status!==408)))pendingProjectCreation=null;
        else pendingProjectCreation.uncertain=true;
        throw error;
      }
    }
    const project=pendingCreatedProject;
    await refreshProjects();state.projectId=project.id;state.section='assets';state.category='all';state.folderId=null;state.offset=0;state.activeKey=null;state.selectedIds.clear();
    await selectProject(project.id);renderWorkspace();configureSection();pendingCreatedProject=null;pendingProjectCreation=null;
    toast('未命名项目已打开。可在项目库重命名，原作品继续保留。');return true;
  }catch(error){
    const detail=error.unknownResult?'':error.message||'';
    const message=pendingCreatedProject?`项目已创建，显示未完成；再次点击新建只会重试打开这个项目。${detail}`
      :pendingProjectCreation?`项目创建结果暂时无法核对。再次点击新建会重试同一次创建。${detail}`
      :detail||'创建未完成，请重试。';
    report(new Error(message));return false;
  }
  finally{entityCreationBusy=false;}
}
async function newItemDialog(category,options = {}) {
  if (!await guardProperties()) return;
  if (state.section === 'skills' && !category && !options.note) { newSkillDialog(); return; } if (!(options.location?.project_id || state.projectId)) { newProjectDialog(); return; }
  const location = options.location || {project_id:state.projectId,category:state.category,folder_id:state.folderId};
  const selected = category || (location.category === 'all' ? 'scripts' : location.category) || 'scripts'; const projectId = location.project_id; const folderId = selected === location.category ? location.folder_id || null : null;
  const dialog = showDialog({title:options.note ? '新建笔记' : selected === 'shots' ? '新建分镜' : '新建文档',subtitle:'保存为本地 Markdown 文件。',submit:'创建并打开',body:`<div class="field"><label for="itemName">${options.note ? '笔记名称' : selected === 'shots' ? '分镜名称' : '文档名称'}</label><input id="itemName" name="name" placeholder="例如：001 · 雨中的相遇" maxlength="150" required autofocus></div><div class="fields-two"><div class="field"><label for="itemCategory">分类</label><select id="itemCategory" name="category">${optionHtml(categoryDefs.filter(value => value.key !== 'all'),selected)}</select></div><div class="field"><label for="itemFolder">文件夹</label><select id="itemFolder" name="folder_id">${folderOptions(projectId === state.projectId && selected === state.category ? state.folders : [],folderId)}</select></div></div>`,onSubmit:async form => { requireFolderSelection('#itemFolder'); const data = new FormData(form); const name = String(data.get('name')).trim(); const category = data.get('category'); const targetFolder = data.get('folder_id') || null; const content = !options.note && category === 'shots' ? `# ${name}\n\n## 画面与表演\n\n\n## 镜头与声音\n\n\n## 制作备注\n\n` : ''; if (String(projectId) !== String(state.projectId)) await recordProjectVisit(projectId); const item = await api('/api/items',{method:'POST',body:{project_id:projectId,category,folder_id:targetFolder,name,content,status:'待开始'}}); state.projectId = projectId; storage.set('yingxu:project',String(projectId)); state.section = 'assets'; state.category = category; state.folderId = targetFolder; state.folderScope = 'current'; state.offset = 0; state.selectedIds.clear(); await refreshProjects(); await loadItems(); await openItem(item.id); toast(options.note ? '笔记已创建。' : '文档已创建。'); }});
  bindFolderSelector(dialog,'#itemCategory','#itemFolder',projectId,selected,folderId);
}
function importDialog() {
  if (!state.projectId) { newProjectDialog(); return; }
  const selected = state.category === 'all' ? 'unclassified' : state.category; const projectId = state.projectId;
  const dialog = showDialog({title:'导入文件',subtitle:'选择文件、文件夹或 ZIP，也可粘贴本地路径。ZIP 会解压为当前分类下的独立文件夹，保留包内目录；原压缩包不变。',submit:'开始导入',body:`<div class="fields-two"><div class="field"><label for="importCategory">分类</label><select id="importCategory" name="category">${optionHtml(categoryDefs.filter(value => value.key !== 'all'),selected)}</select></div><div class="field"><label for="importFolder">文件夹</label><select id="importFolder" name="folder_id">${folderOptions(selected === state.category ? state.folders : [],state.folderId)}</select></div></div><div class="field"><label for="importMode">导入方式</label><select id="importMode" name="mode"><option value="copy" selected>复制到项目分类（默认）</option><option value="reference">仅引用原位置</option></select><p class="field-hint">复制会将文件和文件夹保存到当前项目的所选分类，保留原文件。仅引用不复制文件，原位置改变后可能无法打开。</p></div><div class="import-pickers"><button class="button button-secondary" type="button" data-pick="files">${icon('file')}选择文件</button><button class="button button-secondary" type="button" data-pick="folder">${icon('folder')}选择文件夹</button></div><div class="field"><label for="importPaths">文件路径（每行一个）</label><textarea class="selected-paths" id="importPaths" name="paths" placeholder="F:\\我的视频项目\\角色素材&#10;F:\\我的视频项目\\剧本.docx" required></textarea></div><p class="dialog-hint">ZIP 始终解压为所选分类下的项目副本，保留包内目录；原压缩包保持不变。</p>`,onSubmit:async form => { requireFolderSelection('#importFolder'); const data = new FormData(form); const paths = String(data.get('paths')).split(/\r?\n/).map(path => path.trim().replace(/^"|"$/g,'')).filter(Boolean); if (!paths.length) throw new Error('请选择文件，或填写至少一个本地路径。'); const result = await api('/api/import',{method:'POST',body:{project_id:projectId,category:data.get('category'),folder_id:data.get('folder_id') || null,paths,mode:data.get('mode') || 'copy'}}); monitorJob(result.job_id,'正在整理导入的素材'); }});
  bindFolderSelector(dialog,'#importCategory','#importFolder',projectId,selected,state.folderId);
  const modal = state.modalSequence, pathsInput = $('#importPaths');
  const pickerIsCurrent = () => dialog.open && state.modalSequence === modal && $('#importPaths') === pathsInput;
  $$('[data-pick]',dialog).forEach(button => button.addEventListener('click',async () => {
    if (button.disabled || !pickerIsCurrent()) return; button.disabled = true;
    try { const result = await api('/api/pick',{method:'POST',body:{kind:button.dataset.pick}}); if (result.paths?.length && pickerIsCurrent()) { const existing = pathsInput.value.trim(); pathsInput.value = [...new Set([...existing.split(/\r?\n/).filter(Boolean),...result.paths])].join('\n'); } }
    catch(error) { if (pickerIsCurrent()) { $('#dialogError').textContent = error.message; $('#dialogError').hidden = false; } }
    finally { if (pickerIsCurrent()) button.disabled = false; }
  }));
}
async function monitorJob(id,label,throwErrors = false) {
  if (!id) return; const token = {}; state.jobs.set(id,token); const tray = $('#jobTray'); tray.hidden = false; tray.innerHTML = `<span class="spinner"></span><span>${escapeHtml(label)}…</span>`;
  try {
    for (let count = 0; count < 7200 && state.jobs.get(id) === token; count++) {
      const job = await api(`/api/jobs/${encodeURIComponent(id)}`); tray.innerHTML = `<span class="spinner"></span><span>${escapeHtml(job.message || label)} · 已处理 ${job.done || 0} 项</span>`;
      if (job.state === 'done' || job.state === 'error') {
        if (job.state === 'error') throw new Error(job.message || job.errors?.[0] || '素材整理未完成。');
        if (throwErrors && job.errors?.length) throw new Error(job.errors[0]);
        state.jobs.delete(id); tray.hidden = true; await refreshProjects(); if (state.section === 'assets') await loadItems(); toast(`素材已整理：${job.done || 0} 项${job.skipped ? `，跳过 ${job.skipped} 项` : ''}。`); if (job.errors?.length) toast(`部分文件未导入：${String(job.errors[0])}`,'info',8000); return job;
      }
      await new Promise(resolve => setTimeout(resolve,1100));
    }
    toast('整理任务仍在后台运行，可稍后使用“同步项目文件”查看。','info',6000);
  } catch(error) { if (throwErrors) throw error; report(error); } finally { state.jobs.delete(id); if (!state.jobs.size) tray.hidden = true; }
}
function advancedSearchDialog() {
  showDialog({title:'高级检索',subtitle:'多个条件同时满足，快速找到需要继续制作的素材。',submit:'应用筛选',body:`<div class="field"><label for="queryText">关键词与查询条件</label><input id="queryText" name="q" value="${escapeHtml(state.q)}" placeholder="雨巷 tag:夜景 type:video"><p class="field-hint">支持 tag:夜景、type:video、status:已完成、category:scenes。普通文字检索名称与可搜索内容。</p></div><div class="fields-two"><div class="field"><label for="advancedStatus">制作状态</label><select id="advancedStatus" name="status"><option value="">全部状态</option>${optionHtml(statuses,state.status)}</select></div><div class="field"><label for="advancedKind">文件类型</label><select id="advancedKind" name="kind"><option value="">全部类型</option>${optionHtml(Object.entries(kindLabels).filter(([key]) => key !== 'skill').map(([key,label]) => ({key,label})),state.kind)}</select></div></div><div class="dialog-hint">例：<strong>夜景 tag:主角 type:video</strong><br>查找文字包含“夜景”、带“主角”标签的视频。</div>`,onSubmit:async form => { const data = new FormData(form); state.q = String(data.get('q')).trim(); state.status = data.get('status'); state.kind = data.get('kind'); state.offset = 0; $('#searchInput').value = state.q; $('#statusFilter').value = state.status; $('#kindFilter').value = state.kind; await loadItems(); }});
}
async function relationDialog() {
  const tab = activeTab(); if (!tab || tab.source !== 'file') return; let selected = null; let request = 0;
  const dialog = showDialog({title:'连接相关的创作资源',subtitle:`为「${tab.item.name}」关联角色、场景、道具或生成版本。`,submit:'添加关联',body:'<div class="field"><label for="relationType">关联的用途</label><select id="relationType" name="relation"><option>角色</option><option>场景</option><option>道具</option><option>白模参考</option><option>生成版本</option><option>关联文档</option><option>参考资料</option></select></div><div class="field"><label for="relationSearch">搜索当前项目的资源</label><input id="relationSearch" type="search" placeholder="输入名称或标签…" autocomplete="off"></div><div id="relationResults" class="relation-results"><div class="subtle-loading">正在读取资源…</div></div>',onSubmit:async form => { if (!selected) throw new Error('请先选择一个要关联的资源。'); await api('/api/relations',{method:'POST',body:{source_id:tab.id,target_id:selected,relation:new FormData(form).get('relation')}}); tab.item = await api(`/api/items/${encodeURIComponent(tab.id)}`); if (activeTab() === tab) renderInspector(); toast('资源已关联。'); }});
  const find = async () => { const seq = ++request; try { const params = new URLSearchParams({project:tab.item.project_id,q:$('#relationSearch').value,limit:30,offset:0}); const result = await api(`/api/items?${params}`); if (!dialog.open || seq !== request || !$('#relationResults')) return; const items = (result.items || []).filter(item => String(item.id) !== String(tab.id)); $('#relationResults').innerHTML = items.length ? items.map(item => `<label class="relation-option"><input type="radio" name="target" value="${escapeHtml(item.id)}">${icon(kindIcons[item.kind])}<span class="relation-option-text"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(categoryLabel(item.category))} · ${escapeHtml(item.status || '待开始')}</small></span></label>`).join('') : '<div class="subtle-loading">没有找到可关联的资源。</div>'; $$('input[name="target"]',dialog).forEach(input => input.addEventListener('change',() => selected = input.value)); } catch(error) { if ($('#relationResults')) $('#relationResults').textContent = error.message; } };
  $('#relationSearch').addEventListener('input',debounce(find)); await find();
}
function filenameParts(tab) {
  const filename = String(tab.item.path || tab.item.name).split(/[\\/]/).pop();
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? {title:filename.slice(0,dot),extension:filename.slice(dot)} : {title:filename,extension:''};
}
async function renameTabFile(tab,title) {
  if (!tab || tab.source !== 'file' || tab.loading || tab.saving || tab.propertiesSaving || !markdownInputReady(tab)) throw new Error('请等待当前保存或输入完成，再修改标题。');
  const parts = filenameParts(tab), name = String(title).trim();
  if (!name) throw new Error('标题不能为空。');
  if (name.length+parts.extension.length > 100) throw new Error(`标题最多 ${100-parts.extension.length} 个字符。`);
  const previousName = tab.item.name;
  const result = await api('/api/rename',{method:'POST',body:{id:tab.id,name:name+parts.extension}});
  tab.item = result.item || result;
  if (!tab.item.id) tab.item = await api(`/api/items/${encodeURIComponent(tab.id)}`);
  if (tab.propertiesDraft?.name === previousName) tab.propertiesDraft.name = tab.item.name;
  persistDrafts(true); renderTabs();
  if (activeTab() === tab) {
    const heading = $('#editorContent .document-heading'); if (heading) heading.outerHTML = markdownDocumentHeading(tab);
    renderInspector();
  }
  await loadItems(); toast('标题和文件名称已更新。');
}
function renameDialog({titleOnly = false} = {}) {
  const tab = activeTab(); if (!tab || tab.source !== 'file' || tab.loading || tab.saving || tab.propertiesSaving || !markdownInputReady(tab)) return;
  if (titleOnly && !tab.content?.editable) return;
  const parts = filenameParts(tab);
  let composing=false;
  const dialog=showDialog({title:titleOnly ? '修改标题' : '重命名文件',subtitle:'修改后同步更新文件名称，正文保持不变。',submit:'保存名称',body:`<div class="field"><label for="diskFilename">${titleOnly ? '标题' : '文件名称'}</label><input id="diskFilename" name="name" value="${escapeHtml(parts.title)}" required maxlength="${100-parts.extension.length}"><p class="field-hint">只需填写名称，文件后缀自动保留。同名文件不会被覆盖；外部软件引用的旧路径需要同步更新。</p></div>`,onSubmit:async form=>{if(composing){toast('请先确认正在输入的名称。','info');return false;}return renameTabFile(tab,String(new FormData(form).get('name')));}});
  const input=$('#diskFilename',dialog);input?.addEventListener('compositionstart',()=>{composing=true;});input?.addEventListener('compositionend',()=>{composing=false;});
}

// Source filters read the catalogue; only an explicit scan or registry change scans disk.
const skillSourceState = {group:'',directory:'',sources:[],groups:[],allTotal:null,busy:false,registrySequence:0};
function acceptSkillSources(result) {
  if (Array.isArray(result.sources)) skillSourceState.sources = result.sources;
  if (Array.isArray(result.groups)) skillSourceState.groups = result.groups;
  if (Number.isFinite(result.all_total)) skillSourceState.allTotal = result.all_total;
}
function skillSourceStatus(source) {
  return ({ready:'可用',missing:'未找到目录',disabled:'已关闭',error:'读取失败',truncated:'扫描未完整'})[source.status] || '尚未扫描';
}
function skillGroupContains(id,source) { const group=skillSourceState.groups.find(value=>value.id===id); return group?.source_ids ? group.source_ids.includes(source.id) : source.source===id; }
function skillSourcesHtml() {
  const model=skillSourceState;
  const groups=[{id:'',label:'全部来源',count:model.allTotal},...model.groups.filter(group=>!group.hidden)];
  const directories=model.sources.filter(source=>!model.group || skillGroupContains(model.group,source));
  return `<div class="skill-source-toolbar"><div class="skill-source-top"><span>按来源整理已有能力</span><div class="skill-source-buttons"><button type="button" class="button button-secondary button-small" data-action="manage-skill-labels">来源分组</button><button type="button" class="button button-secondary button-small" data-action="manage-skill-sources">${icon('folder')}扫描位置</button><button type="button" class="button button-secondary button-small" data-action="refresh-skills" ${model.busy?'disabled':''}>${icon('refresh')}${model.busy?'正在扫描…':'扫描本机 SKILL'}</button></div></div><div class="skill-source-groups" role="group" aria-label="按 SKILL 来源筛选">${groups.map(group=>`<button type="button" class="skill-source-chip ${model.group===group.id?'active':''}" data-action="skill-source-filter" data-source-group="${escapeHtml(group.id)}" aria-pressed="${model.group===group.id}"><span>${escapeHtml(group.label)}</span>${Number.isFinite(group.count)?`<small>${Math.max(0,group.count)}</small>`:''}</button>`).join('')}</div><div class="skill-source-directory"><label for="skillSourceDirectory">具体目录</label><select id="skillSourceDirectory"><option value="">此来源的全部目录</option>${directories.map(source=>`<option value="${escapeHtml(source.id)}" ${model.directory===source.id?'selected':''}>${escapeHtml(source.label || source.path)} · ${Math.max(0,Number(source.count)||0)} 项${source.status!=='ready'?` · ${escapeHtml(skillSourceStatus(source))}`:''}</option>`).join('')}</select>${model.group||model.directory?'<button type="button" class="inline-link-button" data-action="clear-skill-source-filter">清除来源筛选</button>':''}</div><p class="skill-source-hint">来源筛选与上方搜索共同生效；切换来源不会重新扫描磁盘。</p></div>`;
}
async function setSkillSourceFilter(kind,value) {
  if(state.section!=='skills' || skillSourceState.busy || state.modalBusy)return;
  if(kind==='group') {
    if(value && !skillSourceState.groups.some(group=>group.id===value))return;
    skillSourceState.group=value;skillSourceState.directory='';
  } else if(kind==='directory') {
    if(value && !skillSourceState.sources.some(source=>source.id===value && (!skillSourceState.group || skillGroupContains(skillSourceState.group,source))))return;
    skillSourceState.directory=value;
  } else return;
  state.offset=0;hideMenu();await loadSkills();
}
function skillLabelsBody() {
  return `<div id="skillLabelsManager"><p class="field-hint">标签用于筛选来源。移除标签会保留 SKILL、扫描位置和项目绑定；预设标签可以恢复。</p><div>${skillSourceState.groups.map(group=>`<div class="skill-label-row"><span>${escapeHtml(group.label)}${group.hidden?' · 已移除':''}</span><button type="button" class="button button-ghost button-small" data-action="${group.hidden?'restore':'remove'}-skill-label" data-label-id="${escapeHtml(group.id)}">${group.hidden?'恢复':'移除标签'}</button></div>`).join('')}</div><h3>新增标签</h3><div class="field"><label for="skillLabelName">标签名称</label><input id="skillLabelName" maxlength="40" placeholder="例如：编剧工具"></div><p class="field-hint">选择这个标签对应的扫描位置。新的目录可先在“扫描位置”登记。</p><div class="skill-label-sources">${skillSourceState.sources.map(source=>`<label><input type="checkbox" name="skillLabelSource" value="${escapeHtml(source.id)}"><span>${escapeHtml(source.label)}</span></label>`).join('')}</div><button type="button" class="button button-primary" data-action="add-skill-label">添加标签</button><p id="skillLabelNotice" role="status"></p></div>`;
}
function skillLabelsDialog() {
  if($('#appDialog').open || skillSourceState.busy || state.modalBusy)return;
  showDialog({title:'管理来源标签',body:skillLabelsBody(),actions:'<button type="button" class="button button-secondary" data-dialog-cancel>完成</button>'});
}
async function skillLabelAction(action,id) {
  if(state.modalBusy || skillSourceState.busy || !$('#appDialog').open || !$('#skillLabelsManager'))return;
  const options=action==='add-skill-label'?{method:'POST',body:{label:$('#skillLabelName').value.trim(),source_ids:$$('input[name="skillLabelSource"]:checked').map(input=>input.value)}}:action==='restore-skill-label'?{method:'PATCH',body:{hidden:false}}:{method:'DELETE',body:{}};
  if(options.method==='POST' && (!options.body.label || !options.body.source_ids.length)){$('#skillLabelNotice').textContent='请填写名称并选择至少一个扫描位置。';return;}
  const modal=state.modalSequence;state.modalBusy=true;
  try {
    const result=await api('/api/skill-source-labels'+(options.method==='POST'?'':'/'+encodeURIComponent(id)),options);
    acceptSkillSources(result);
    if(skillSourceState.group && !skillSourceState.groups.some(group=>group.id===skillSourceState.group&&!group.hidden)){skillSourceState.group='';skillSourceState.directory='';}
    if(modal===state.modalSequence && $('#appDialog').open)$('#dialogBody').innerHTML=skillLabelsBody();
    state.offset=0;await loadSkills();
  } catch(error) {if(modal===state.modalSequence && $('#skillLabelNotice'))$('#skillLabelNotice').textContent=error.message;report(error);}
  finally {if(modal===state.modalSequence)state.modalBusy=false;}
}
function skillSourceRegistryHtml() {
  return skillSourceState.sources.map(source=>`<section class="skill-source-row"><div class="skill-source-row-main"><strong>${escapeHtml(source.label || source.source)}</strong><span class="skill-source-state">${escapeHtml(skillSourceStatus(source))} · ${Math.max(0,Number(source.count)||0)} 项</span><p class="skill-source-path">${escapeHtml(source.path)}</p><small>${source.readonly?'外部来源，只读原文件':'映序本地，可编辑自己的 SKILL'}</small></div><div class="skill-source-row-actions">${source.id==='yingxu'?'<span class="field-hint">始终启用</span>':`<button type="button" class="button button-secondary button-small" data-action="toggle-skill-source" data-source-id="${escapeHtml(source.id)}" ${skillSourceState.busy?'disabled':''}>${source.enabled?'关闭扫描':'启用扫描'}</button>`}${source.custom?`<button type="button" class="button button-ghost button-small" data-action="remove-skill-source" data-source-id="${escapeHtml(source.id)}" ${skillSourceState.busy?'disabled':''}>移除登记</button>`:''}</div></section>`).join('') || '<p class="field-hint">尚未登记扫描位置。</p>';
}
function skillSourcesIncomplete(result) {
  const sources=Array.isArray(result.sources)?result.sources:skillSourceState.sources;
  return !!result.truncated || !!result.errors?.length || sources.some(source=>['error','truncated'].includes(source.status));
}
function showSkillSourceNotice(result) {
  const notice=$('#skillSourceNotice');if(!notice)return;
  notice.textContent=skillSourcesIncomplete(result) ? '部分位置未能完整扫描。请查看各位置状态；已有登记和原文件保留。' : '关闭或移除登记仅改变映序扫描范围，原工具与原文件保留。';
}
async function skillSourcesDialog() {
  if(state.modalBusy || $('#appDialog').open || groupsIsOpen() || globalSearchIsOpen() || skillSourceState.busy)return;
  const dialog=showDialog({title:'SKILL 扫描位置',wide:true,subtitle:'查看来源、登记自定义目录。外部 SKILL 保持只读；关闭扫描或移除登记不会删除原文件。',body:`<div id="skillSourceManager"><p class="field-hint" id="skillSourceNotice">正在读取已登记位置…</p><div id="skillSourceList" class="skill-source-list">${skillSourceRegistryHtml()}</div><div class="skill-source-add"><h3>登记自定义目录</h3><div class="field"><label for="skillSourceLabel">显示名称（可选）</label><input id="skillSourceLabel" maxlength="80" placeholder="例如：团队创作规范"></div><div class="field"><label for="skillSourcePath">本地目录</label><input id="skillSourcePath" placeholder="填写完整的本地目录路径" autocomplete="off"></div><div class="skill-source-buttons">${state.bootstrap?.capabilities?.native_picker?'<button type="button" class="button button-secondary" data-action="pick-skill-source">选择目录</button>':''}<button type="button" class="button button-primary" data-action="add-skill-source">登记并扫描</button></div><p class="field-hint">只读取其中的 SKILL.md，不复制、移动或改写原目录。</p></div></div>`,actions:'<button type="button" class="button button-secondary" data-dialog-cancel>完成</button>'});
  const sequence=++skillSourceState.registrySequence,modal=state.modalSequence;
  try {
    const result=await api('/api/skill-sources');
    if(sequence!==skillSourceState.registrySequence || modal!==state.modalSequence || !dialog.open)return;
    acceptSkillSources(result);$('#skillSourceList').innerHTML=skillSourceRegistryHtml();showSkillSourceNotice(result);
  } catch(error) { if(sequence===skillSourceState.registrySequence && modal===state.modalSequence && dialog.open){$('#skillSourceNotice').textContent=error.message;report(error);} }
}
async function skillSourceAction(action,id='') {
  if(skillSourceState.busy || state.modalBusy || !$('#appDialog').open || !$('#skillSourceManager'))return;
  let source=skillSourceState.sources.find(value=>value.id===id),options,url;
  if(action==='toggle') {
    if(!source || source.id==='yingxu')return;
    url=`/api/skill-sources/${encodeURIComponent(id)}`;options={method:'PATCH',body:{enabled:!source.enabled}};
  } else if(action==='remove') {
    if(!source?.custom)return;
    url=`/api/skill-sources/${encodeURIComponent(id)}`;options={method:'DELETE'};
  } else if(action==='add') {
    const path=$('#skillSourcePath').value.trim(),label=$('#skillSourceLabel').value.trim();
    if(!path){$('#skillSourceNotice').textContent='请先选择或填写完整目录路径。';$('#skillSourcePath').focus();return;}
    if([...label].length>80){$('#skillSourceNotice').textContent='显示名称最多 80 个字符。';$('#skillSourceLabel').focus();return;}
    url='/api/skill-sources';options={method:'POST',body:{path,label}};
  } else if(action!=='pick')return;
  const modal=state.modalSequence;skillSourceState.busy=true;state.modalBusy=true;skillSourceState.registrySequence++;
  $$('#skillSourceManager button').forEach(button=>button.disabled=true);
  try {
    if(action==='pick') {
      const result=await api('/api/pick',{method:'POST',body:{kind:'folder'}});
      if(modal===state.modalSequence && $('#appDialog').open && result.paths?.[0])$('#skillSourcePath').value=result.paths[0];
      return;
    }
    const result=await api(url,options);acceptSkillSources(result);
    if(action==='remove' && skillSourceState.directory===id)skillSourceState.directory='';
    state.offset=0;
    if(modal===state.modalSequence && $('#appDialog').open){
      if(action==='add'){$('#skillSourcePath').value='';$('#skillSourceLabel').value='';}
      $('#skillSourceList').innerHTML=skillSourceRegistryHtml();showSkillSourceNotice(result);
    }
    if(state.section==='skills')await loadSkills();
  } catch(error) { if(modal===state.modalSequence && $('#appDialog').open)$('#skillSourceNotice').textContent=error.message;report(error); }
  finally {
    skillSourceState.busy=false;
    if(modal===state.modalSequence){state.modalBusy=false;$$('#skillSourceManager button').forEach(button=>button.disabled=false);}
    if(state.section==='skills')renderSkills();
  }
}
async function refreshSkillSources() {
  if(skillSourceState.busy || state.modalBusy)return;
  skillSourceState.busy=true;if(state.section==='skills')renderSkills();
  try {
    const result=await api('/api/skills/refresh',{method:'POST',body:{}});acceptSkillSources(result);state.offset=0;
    if(state.section==='skills')await loadSkills();
    toast(skillSourcesIncomplete(result) ? '扫描已结束，部分位置未完整读取。可在扫描位置中查看状态。' : '本机 SKILL 已刷新。',skillSourcesIncomplete(result)?'info':'success');
  } finally {skillSourceState.busy=false;if(state.section==='skills')renderSkills();}
}

async function loadSkills({preserveSearch=false}={}) {
  const sequence = ++state.listSequence; state.listController?.abort(); configureSection();
  if (!preserveSearch) { $('#resourceItems').className = 'resource-grid'; $('#resourceItems').innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>'; }
  try { const params = new URLSearchParams({q:state.bootstrap?.capabilities?.skill_organization?'':state.q}); if (state.projectId) params.set('project',state.projectId); if(skillSourceState.group)params.set('source',skillSourceState.group);if(skillSourceState.directory)params.set('source_id',skillSourceState.directory);const result = await api(`/api/skills?${params}`); if (sequence !== state.listSequence || state.section !== 'skills') return; state.skills = result.skills || []; acceptSkillSources(result);state.offset=Math.min(state.offset,Math.max(0,Math.ceil(state.skills.length/state.limit)-1)*state.limit); for (const tab of state.tabs.filter(value => value.source === 'skill')) { const current = state.skills.find(skill => String(skill.id) === String(tab.id)); if (current) tab.item.bound = !!current.bound; } await workflowController()?.load(); if (sequence !== state.listSequence || state.section !== 'skills') return; renderSkills(); renderInspector(); }
  catch(error) {
    if (error.name === 'AbortError' || sequence !== state.listSequence || state.section !== 'skills') return;
    const body=preserveSearch && $('[data-workflow-body]',$('#resourceItems'));
    (body || $('#resourceItems')).innerHTML = emptyHtml('暂时无法读取 SKILL 库',error.message,'skills','重新读取','retry');
    if(body)$('#resultSummary').textContent='搜索未完成，可以修改搜索词或重新读取。';
    report(error);
  }
}
let workflowLibrary = null;
function setSkillQuery(value,{immediate=false}={}) {
  clearTimeout(searchTimer);
  if (state.section !== 'skills') return;
  state.q = String(value ?? ''); state.offset = 0;
  const top = $('#searchInput'); if (top && top.dataset?.composing !== 'true' && top.value !== state.q) top.value = state.q;
  workflowController()?.syncQuery();
  // Personal metadata is already loaded. A query only filters memory; it never scans skills.
  const local = !!state.bootstrap?.capabilities?.skill_organization;
  if (!local) { ++state.listSequence; state.listController?.abort(); }
  const project = state.projectId, source = skillSourceState.group, directory = skillSourceState.directory, query = state.q;
  const apply = () => {
    if (state.section !== 'skills' || state.projectId !== project || skillSourceState.group !== source || skillSourceState.directory !== directory || state.q !== query) return;
    if (local) renderSkills(); else loadSkills({preserveSearch:true});
  };
  if (immediate) apply(); else searchTimer = setTimeout(apply,250);
}
function collectionMatchesSkillSource(collection) {
  const {group,directory,sources} = skillSourceState;
  if(!group && !directory)return true;
  const originId = collection.origin?.source_id;
  if(directory && originId !== directory)return false;
  const source = sources.find(value=>value.id===originId);
  return !group || !!source && skillGroupContains(group,source);
}
function workflowController() {
  if (!state.bootstrap?.capabilities?.skill_collections || !window.YingXuWorkflow) return null;
  return workflowLibrary ||= window.YingXuWorkflow.create({api,escapeHtml,icon,state,showDialog,toast,report,copyText,formatSize,storage,
    focusLayout:focusWorkbench,onNavigationChange:()=>{if(state.section === 'skills')renderNavigation();},
    hasPendingEdits:()=>{state.tabs.forEach(flushCanvas);return state.migrationBusy || captureUI?.isBusy() || state.tabs.some(tab=>tab.dirty || tab.propertiesDirty || tab.saving || tab.propertiesSaving || tab.videoReviewDirty || tab.videoReviewSaving || !markdownInputReady(tab));},
    sourcesHtml:skillSourcesHtml,matchesCollectionSource:collectionMatchesSkillSource,setSource:value=>setSkillSourceFilter('directory',value),render:renderSkills,reloadSkills:loadSkills,openSkill,setQuery:setSkillQuery,cancelQuery:()=>clearTimeout(searchTimer),
    hasSourceFilter:()=>!!(skillSourceState.group || skillSourceState.directory),
    sourceSummary:()=>skillSourceState.sources.find(x=>x.id===skillSourceState.directory)?.label || skillSourceState.groups.find(x=>x.id===skillSourceState.group)?.label || '全部来源',
    resetFilters:async()=>{clearTimeout(searchTimer);state.q='';state.offset=0;skillSourceState.group='';skillSourceState.directory='';$('#searchInput').value='';workflowLibrary?.syncQuery();await loadSkills();},
    pagination:(total,label)=>{ state.skillWorkflowTotal=total;$('#sectionTitle').textContent=label;$('#resourceCount').textContent=total;updatePagination(); }});
}
function renderSkills() {
  applyWorkbenchLayout();
  if(workflowController()) { workflowController().render($('#resourceItems'));renderHero();return; }
  const root = $('#resourceItems'); root.className = 'resource-grid skill-grid'; $('#resourceCount').textContent = state.skills.length; $('#searchTiming').textContent = '';
  root.innerHTML = skillSourcesHtml() + (state.skills.length ? state.skills.slice(state.offset,state.offset+state.limit).map(skill => `<article class="skill-card" tabindex="0" role="button" data-skill="${escapeHtml(skill.id)}"><button class="icon-button resource-more-button skill-menu-button" data-skill-menu="${escapeHtml(skill.id)}" title="SKILL 选项" aria-label="${escapeHtml(skill.name)} SKILL 选项">${icon('more')}</button><div class="skill-card-top"><span class="skill-symbol">${icon('skills')}</span>${skill.bound ? '<span class="skill-bound">项目已启用</span>' : `<span class="skill-source">${escapeHtml(skill.source_label || skill.source || (skill.editable ? '映序自定义' : '本机 SKILL'))}</span>`}</div><h3>${escapeHtml(skill.name)}</h3><p>${escapeHtml(skill.description || '打开阅读能力说明与操作规范。')}</p><div class="skill-card-bottom"><span>${skill.editable ? '可编辑' : '只读源文件'}</span>${icon('chevron')}</div></article>`).join('') : state.q || skillSourceState.group || skillSourceState.directory ? emptyHtml('没有符合条件的 SKILL','试试其他来源、目录或搜索词；已有原文件不会受筛选影响。','skills') : emptyHtml('积累属于你的创作方法','先扫描本机已有的 SKILL，或者创建一份新的创作规范。','skills','创建 SKILL','new-skill'));
  $('#skillSourceDirectory')?.addEventListener('change',event=>setSkillSourceFilter('directory',event.target.value).catch(report));
  updatePagination();
}
async function openSkill(id) {
  const key = `skill:${id}`; if (state.activeKey !== key && !await guardProperties()) return; let tab = state.tabs.find(value => value.key === key); if (tab) { state.activeKey = key; renderWorkspace(); return; }
  const found = state.skills.find(skill => String(skill.id) === String(id)); tab = {key,id,source:'skill',item:{...found,name:found?.name || '正在打开 SKILL…',kind:'skill'},loading:true,dirty:false,mode:'preview'}; state.tabs.push(tab); state.activeKey = key; renderWorkspace();
  try { const skill = await api(`/api/skills/${encodeURIComponent(id)}`); if (!tabStillOpen(tab)) return; tab.item = {...found,...skill,bound:found?.bound ?? skill.bound,kind:'skill'}; tab.content = {format:'markdown',content:skill.content,etag:skill.etag,editable:!!skill.editable}; tab.draft = String(skill.content || ''); await ensureMarkdownLoaded('skill'); if (!tabStillOpen(tab)) return; tab.loading = false; applyDraft(tab); if (tab.content.editable && canUseMarkdownEditor(tab)) tab.mode = 'live'; if (state.activeKey === key) renderWorkspace(); else renderTabs(); }
  catch(error) { if (!tabStillOpen(tab)) return; tab.loading = false; tab.error = error.message; if (state.activeKey === key) renderWorkspace(); report(error); }
}
function renderSkillInspector(tab) {
  const skill = tab.item; $('#inspector').innerHTML = `<div class="inspector-heading"><span>SKILL 信息</span>${icon('skills')}</div><div class="inspector-section"><h2 class="inspector-item-title">${escapeHtml(skill.name)}</h2><p class="field-hint">${escapeHtml(skill.description || '')}</p><div class="storage-card"><div class="storage-card-heading">${icon(skill.editable ? 'file' : 'lock')}${skill.editable ? '映序自己的 SKILL' : '已有 SKILL · 只读'}</div><p>${skill.editable ? '可以在编辑区修改内容，保存时保留原版本。' : '为保护已有工具，这里阅读原文件。需要修改时可以复制为自己的 SKILL。'}</p></div></div><div class="inspector-section"><h3>当前项目</h3><p class="relation-empty">${state.projectId ? `将这个能力加入「${escapeHtml(currentProject()?.name)}」的交接文件，让 AI 了解该遵循的工作方法。` : '选择或创建一个项目后，即可为它绑定 SKILL。'}</p><button class="button ${skill.bound ? 'button-secondary' : 'button-primary'} properties-save" data-action="bind-skill" ${!state.projectId ? 'disabled' : ''}>${icon(skill.bound ? 'check' : 'plus')}${skill.bound ? '项目已启用 · 点击解绑' : '加入当前项目'}</button></div><div class="inspector-section"><h3>来源</h3><dl class="file-details"><dt>位置</dt><dd class="file-path">${escapeHtml(skill.path || '映序本地 SKILL 库')}</dd><dt>来源</dt><dd>${escapeHtml(skill.source_label || skill.source || '本机')}</dd></dl><button class="inline-link-button" data-action="copy-path">复制路径</button></div><div class="inspector-section"><button class="button button-secondary properties-save" data-action="copy-skill">${icon('copy')}复制为我的 SKILL</button></div>`;
  $('#inspector').insertAdjacentHTML('beforeend',`<div class="inspector-section"><button class="button button-ghost properties-save" data-action="delete-skill">${icon('trash')}${skill.editable ? '删除自建 SKILL' : '隐藏这个 SKILL'}</button></div>`);
}
async function newSkillDialog(template) {
  if (!await guardProperties()) return;
  showDialog({title:template ? '保存为自己的 SKILL' : '创建一份创作 SKILL',subtitle:'能力说明采用 Markdown 格式，创建后即可编辑完整内容。',submit:'创建并编辑',body:`<div class="field"><label for="skillName">能力名称</label><input id="skillName" name="name" value="${escapeHtml(template ? `${template.name} · 我的版本` : '')}" placeholder="例如：电影感分镜审阅" required maxlength="100"></div><div class="field"><label for="skillDescription">用途说明</label><textarea id="skillDescription" name="description" placeholder="这个能力用于什么场景，应当如何帮助你…" maxlength="2000">${escapeHtml(template?.description || '')}</textarea></div>`,onSubmit:async form => { const data = new FormData(form); const name = String(data.get('name')).trim(); const description = String(data.get('description')).trim(); const content = template?.content?.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)(?:\r?\n|$)/,'').trimStart() || `# ${name}\n\n${description}\n\n## 适用场景\n\n\n## 工作步骤\n\n1. \n\n## 输出要求\n\n`; const result = await api('/api/skills',{method:'POST',body:{name,description,content}}); state.section = 'skills'; renderNavigation(); renderHero(); await loadSkills(); await openSkill(result.id); const tab = activeTab(); if (tab) { tab.mode = canUseMarkdownEditor(tab) ? 'live' : 'edit'; renderWorkspace(); } toast('SKILL 已创建。'); }});
}
async function loadContext() {
  const sequence = ++state.listSequence; state.listController?.abort(); configureSection(); $('#resourceItems').className = 'context-page'; $('#resourceCount').textContent = ''; $('#searchTiming').textContent = '';
  if (!state.projectId) { $('#resourceItems').innerHTML = emptyHtml('先建立一个创作项目','项目创建后，这里会汇总进度与创作资源，方便 Codex 等协作者读取。','context','创建项目','new-project'); return; }
  $('#resourceItems').innerHTML = '<div class="editor-loading" style="min-height:260px"><span class="spinner"></span><span>正在读取项目交接…</span></div>';
  try { const result = await api(`/api/context?project=${encodeURIComponent(state.projectId)}`); if (sequence !== state.listSequence || state.section !== 'context') return; state.context = result; renderContext(); renderInspector(); } catch(error) { if (error.name === 'AbortError' || sequence !== state.listSequence || state.section !== 'context') return; $('#resourceItems').innerHTML = emptyHtml('暂时无法读取项目交接',error.message,'context','重试','retry'); report(error); }
}
function contextSummaryHtml(context,counts) {
  return `<div class="context-actions"><div><span class="context-ready">${icon(context.stale ? 'clock' : 'check')}${context.stale ? '项目进度有新变化' : '项目进度已准备好'}</span><p>${context.stale ? '刷新后，就可以交给下一位协作者。' : `最近汇总：${formatDate(context.updated,true)}`}</p></div><button class="button button-secondary" data-action="refresh-context">${icon('refresh')}刷新进度</button></div><div class="handoff-card"><div class="handoff-symbol">${icon('context')}</div><h3>继续创作，不必重新解释整个项目。</h3><p>把交接文件发给 Codex。它就能读到项目进度、分镜状态、资源关系和创作规范，在现有成果上接着工作。</p><div class="handoff-counts"><span><strong>${counts.total || 0}</strong> 项创作资源</span><span><strong>${counts.shots || 0}</strong> 个分镜</span><span><strong>${counts.completed || 0}</strong> 个分镜已完成</span></div><button class="button button-primary" data-action="copy-handoff">${icon('copy')}复制给 AI 的交接指令</button><span class="handoff-caption">粘贴后，补上一句你接下来想做的事。</span></div><div class="context-path"><span>${icon('file')}这份交接文件保存在你的项目里</span><code>${escapeHtml(context.path || '')}</code><button class="inline-link-button" data-action="copy-context-path">复制文件路径</button></div><details class="context-details"><summary>查看完整交接内容<span>供 AI 读取的项目记录 ${icon('down')}</span></summary><div class="context-detail-actions"><button class="button button-ghost button-small" data-action="copy-context">${icon('copy')}复制完整内容</button></div><article class="markdown-preview context-preview">${markdown(context.markdown || '暂无交接内容，请点击刷新进度。')}</article></details>`;
}
function collaborationHasPendingEdits() {
  state.tabs.forEach(flushCanvas);
  return !!(state.migrationBusy || state.uploading || state.moveBusy || state.aiCollaborationBusy || state.aiToolCallBusy || captureUI?.isBusy() || state.tabs.some(tab=>tab.dirty || tab.propertiesDirty || tab.saving || tab.propertiesSaving || tab.videoReviewDirty || tab.videoReviewSaving || !markdownInputReady(tab)));
}
function contextToolHandoffHtml() {
  const context=state.context || {},counts=currentProject()?.counts || {};
  return `<div class="context-actions"><div><span class="context-ready">${icon(context.stale?'clock':'check')}${context.stale?'项目记录有新变化':'项目记录已准备好'}</span></div><button class="button button-secondary button-small" data-action="refresh-context">${icon('refresh')}刷新</button></div><div class="handoff-card"><h3>交接整个项目</h3><p>按客户端和会话记录变化；具体任务与成果在中间管理。</p><div class="handoff-counts"><span><strong>${counts.total || 0}</strong>资源</span><span><strong>${counts.shots || 0}</strong>素材</span><span><strong>${counts.completed || 0}</strong>已完成</span></div></div><div class="context-path"><span>项目交接文件</span><code>${escapeHtml(context.path || '')}</code><button class="inline-link-button" data-action="copy-context-path">复制路径</button><button class="inline-link-button" data-action="copy-handoff">复制快速交接指令</button></div><details class="context-details context-tool-preview"><summary>查看项目记录</summary><div class="context-detail-actions"><button class="button button-ghost button-small" data-action="copy-context">复制完整内容</button></div><article class="markdown-preview context-preview">${markdown(context.markdown || '暂无交接内容。')}</article></details>`;
}
function contextToolsHtml() {
  const selected=['handoff','mcp'].includes(state.contextToolPanel)?state.contextToolPanel:'handoff';
  return `<aside class="collaboration-tools" aria-label="项目交接和 MCP 工具"><div class="collaboration-tools-heading"><strong>项目工具</strong><button class="icon-button collaboration-tools-close" data-context-tool="close" aria-label="收起项目工具">${icon('close')}</button></div><div class="collaboration-tool-tabs" role="tablist" aria-label="项目工具">${[['handoff','项目交接'],['mcp','MCP 连接']].map(([key,label])=>`<button type="button" role="tab" id="contextToolTab-${key}" aria-controls="contextToolPanel-${key}" aria-selected="${selected===key}" tabindex="${selected===key?0:-1}" data-context-tool="${key}">${label}</button>`).join('')}</div>${['handoff','mcp'].map(key=>`<div class="collaboration-tool-panel" role="tabpanel" id="contextToolPanel-${key}" aria-labelledby="contextToolTab-${key}" data-context-panel="${key}" ${selected===key?'':'hidden'}></div>`).join('')}</aside>`;
}
function mountContextToolPanel(root,key) {
  const pane=$(`[data-context-panel="${key}"]`,root);
  if(!pane || pane.dataset.mounted===String(state.projectId))return;
  pane.dataset.mounted=String(state.projectId);
  if(key==='handoff') { pane.innerHTML=contextToolHandoffHtml();workflowController()?.mountHandoff(pane,{mcp:false}); }
  else if(state.bootstrap?.capabilities?.mcp_project_read)window.YingXuMCP?.mount(pane,{api,state,escapeHtml,toast,report});
  else pane.innerHTML='<p class="field-hint">当前后台未提供 MCP 连接能力。</p>';
}
function showCollaborationTool(key,{focus=true}={}) {
  if(state.section!=='context' || !state.projectId)return;
  const root=$('.collaboration-workspace');if(!root)return;
  if(key==='close') { root.classList.remove('collaboration-tools-open');$('.collaboration-tools-toggle',root)?.focus();return; }
  if(!['handoff','mcp'].includes(key))return;
  state.contextToolPanel=key;state.contextFocusTarget=key;root.classList.add('collaboration-tools-open');
  $$('[data-context-panel]',root).forEach(pane=>pane.hidden=pane.dataset.contextPanel!==key);
  $$('[role="tab"][data-context-tool]',root).forEach(tab=>{const selected=tab.dataset.contextTool===key;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;});
  mountContextToolPanel(root,key);renderNavigation();
  if(focus)$(`#contextToolTab-${key}`,root)?.focus();
}
function wireContextTools(root) {
  root.addEventListener('keydown',event=>{if(!event.isComposing && event.keyCode!==229 && event.key==='Escape' && event.target.closest('.collaboration-tools') && $('.collaboration-workspace',root)?.classList.contains('collaboration-tools-open') && getComputedStyle($('.collaboration-tools-close',root)).display!=='none'){event.preventDefault();event.stopPropagation();showCollaborationTool('close');}});
  const tabs=$('.collaboration-tool-tabs',root);
  tabs?.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();showCollaborationTool(event.key==='Home'?'handoff':event.key==='End'?'mcp':state.contextToolPanel==='mcp'?'handoff':'mcp');
  });
  mountContextToolPanel(root,['handoff','mcp'].includes(state.contextToolPanel)?state.contextToolPanel:'handoff');
}
async function refreshContextTools(target) {
  const project=state.projectId,sequence=state.listSequence,pane=target.closest('[data-context-panel="handoff"]');
  target.disabled=true;
  try {
    const result=await api('/api/context/refresh',{method:'POST',body:{project_id:project}});
    if(state.projectId!==project || state.section!=='context' || state.listSequence!==sequence || !target.isConnected)return;
    state.context=result;
    if(pane){
      const summary=document.createElement('div');summary.innerHTML=contextToolHandoffHtml();
      for(const selector of ['.context-actions','.handoff-card','.context-path','.context-tool-preview']){
        const existing=$(selector,pane),replacement=$(selector,summary);if(!existing || !replacement)continue;
        if(selector==='.context-tool-preview')replacement.open=existing.open;
        existing.replaceWith(replacement);
      }
    }else renderContext();
    toast('项目交接文件已更新。');
  } finally {if(target.isConnected)target.disabled=false;}
}
function renderContext() {
  const context=state.context || {},counts=currentProject()?.counts || {},root=$('#resourceItems');
  if(state.bootstrap?.capabilities?.ai_collaboration_tasks && window.YingXuCollaboration) {
    root.innerHTML=`<div class="collaboration-workspace"><div class="collaboration-tools-bar"><span>任务、材料与成果</span><button class="button button-secondary button-small collaboration-tools-toggle" data-context-tool="${state.contextToolPanel || 'handoff'}">${icon('toolbox')}交接 / MCP</button></div><section class="collaboration-main" data-ai-tasks></section>${contextToolsHtml()}</div>`;
    window.YingXuCollaboration.mount(root.querySelector('[data-ai-tasks]'),{api,state,escapeHtml,icon,showDialog,toast,report,copyText,openItem,hasPendingEdits:collaborationHasPendingEdits,
      openFolder:body=>api('/api/open-folder',{method:'POST',body}),render:renderContext,onNavigationChange:()=>{if(state.section==='context')renderNavigation();}});
    wireContextTools(root);applyWorkbenchLayout();
    return;
  }
  root.innerHTML=contextSummaryHtml(context,counts);
  if(state.bootstrap?.capabilities?.incremental_handoff)workflowController()?.mountHandoff(root);
}

async function copyText(value,message='已复制。') { try { await navigator.clipboard.writeText(String(value || '')); toast(message); } catch { showDialog({title:'复制内容',subtitle:'当前窗口不能直接访问剪贴板，可在下方选择并复制。',body:`<div class="field"><textarea id="copyFallback" readonly style="min-height:200px">${escapeHtml(value)}</textarea></div>`,actions:'<button class="button button-primary" type="button" data-dialog-cancel>完成</button>'}); $('#copyFallback').select(); } }
async function runNative(action) { if (action === 'open' && window.yingxuDesktopFocus && activeTab()?.source === 'file') { window.chrome.webview.postMessage({action:'open-file',id:activeTab().id}); return; } const tab = activeTab(); if (!tab || tab.source !== 'file') return; await api('/api/open',{method:'POST',body:{id:tab.id,action}}); }
function runtimeSummary() { const caps = state.bootstrap?.capabilities || {}; return `<p class="muted">图片缩略图：${caps.image_thumbnails === false ? '组件缺失，请重新解压完整包' : '可用'} · 视频缩略图：${caps.ffmpeg ? '可用' : '组件缺失，请使用完整包'} · ${window.yingxuMac ? 'macOS 试用版：从 Finder 定位后拖出原文件；截图与菜单栏常驻暂未提供。' : `拖出原文件：${window.yingxuDesktopDrag ? '可用' : '请从桌面程序打开'}`}</p>`; }
function helpDialog() { showDialog({title:'让每个镜头都有来处',subtitle:'映序把本地创作文件串成项目，你可以从最熟悉的一步开始。',wide:true,body:`${runtimeSummary()}<div class="guide-grid"><div class="guide-item"><strong>${icon('folder')}项目与分类</strong><p>创建项目，再用剧本、分镜、角色、场景、道具等分类整理内容。卡片可拖到左侧分类。</p></div><div class="guide-item"><strong>${icon('script')}像笔记一样写作</strong><p>右键空白处、项目或文件夹可新建笔记。单击打开文件，多标签自由切换；Markdown 支持实时预览编辑，Word 可修改正文段落。Ctrl+K 可跨项目查找名称与已索引正文，点击结果直接打开。</p></div><div class="guide-item"><strong>${icon('link')}把创作线索连起来</strong><p>在右侧信息面板把角色、场景、白模视频、生成版本关联到具体分镜，并记录状态与提示词。</p></div><div class="guide-item"><strong>${icon('upload')}导入与拖放</strong><p>导入默认复制到项目分类，也可选择仅引用原位置；把文件拖进页面会保存项目副本。桌面版直接拖动图片或卡片即可拖到其他软件。先点第一项，按住 Shift 点最后一项可连续多选并一起拖动。</p></div><div class="guide-item"><strong>${icon('skills')}集中管理 SKILL</strong><p>阅读已有 SKILL，创建自己的创作规范。右键 SKILL 可打开其所在位置；绑定到项目后，交接文件会记录相关能力与位置。</p></div><div class="guide-item"><strong>${icon('context')}把进度交给 AI</strong><p>在 AI 协作中刷新项目进度，将本地交接文件路径发给 Codex，继续处理已有项目。</p></div></div><div class="shortcut-list"><span>当前页面搜索<kbd>Ctrl F</kbd></span><span>全局搜索<kbd>Ctrl K</kbd></span><span>保存<kbd>Ctrl S</kbd></span><span>帮助<kbd>?</kbd></span></div>`,actions:'<button class="button button-primary" type="button" data-dialog-cancel>开始创作</button>'}); }

async function handleAction(action,target) {
  if(action==='quick-video')return openQuickVideo();
  if(['check-update','open-update','download-update','install-update','refresh-update','preview-update-cache','clean-update-cache'].includes(action))return updateSettingsAction(action,target);
  if(action==='find-document')return openDocumentSearch();
  if(action==='maintenance-preview' || action==='maintenance-cleanup')return maintenanceAction(action==='maintenance-cleanup');
  if (action === 'capture-screen') return captureScreen();
  if (action === 'insert-note-image') return chooseNoteImages();
  if (action === 'global-search') return globalSearchDialog();
  if (action === 'settings') return settingsDialog();
  if (action === 'project-library') return projectLibraryDialog();
  if (['choose-external-files','register-open-with','unregister-open-with'].includes(action)) return desktopMessage(action);
  try {
    if (action === 'empty-trash') return deleteTrash(null,null,true);
    if (action === 'reload') return location.reload(); if (action === 'new-project') return newProjectDialog(); if (action === 'new-item') return newItemDialog(); if (action === 'new-shot') return newItemDialog('shots'); if (action === 'import') return importDialog(); if (action === 'save-content') return saveTab();
    if (action === 'new-folder') return newFolderDialog(); if (action === 'rename-current-folder') return folderRenameDialog(state.folderId); if (action === 'trash-current-folder') return trashFolder(state.folderId); if (action === 'edit-current-project') return projectRenameDialog(state.projectId);
    if (action === 'move-active') { const tab = activeTab(); if (tab?.source === 'file') return moveDialog([tab.id]); return; }
    if (action === 'delete-skill') { const tab = activeTab(); if (tab?.source === 'skill') return trashSkill(tab.id); return; }
    if (action === 'retry') return loadSection();
    if (action === 'retry-detail') { const tab = activeTab(); if (!tab || tab.loading) return; persistDrafts(true); state.tabs = state.tabs.filter(value => value.key !== tab.key); if (tab.source === 'skill') return openSkill(tab.id); if (tab.source === 'external') return openExternal(tab.id); return openItem(tab.id); }
    if (action === 'demo') { target.disabled = true; const project = await api('/api/demo',{method:'POST',body:{}}); await refreshProjects(); await selectProject(project.id); toast('已打开示例项目，所有示例文件都可以放心体验。'); return; }
    if (action === 'clear-search' || action === 'clear-filters') { state.q = ''; $('#searchInput').value = ''; if (action === 'clear-filters') { state.status = ''; state.kind = ''; $('#statusFilter').value = ''; $('#kindFilter').value = ''; } state.offset = 0; return loadSection(); }
    if (action === 'toggle-reading-library') return toggleReadingLibrary();
    if (action === 'toggle-video-library') {
      const tab=activeTab();if(tab?.item?.kind!=='video')return;
      const visible=videoLibraryVisible(tab);tab.videoLibraryViews??={};tab.videoLibraryViews[preference('workspace_layout')]=!visible;
      applyVideoWorkspaceLayout();return;
    }
    if (action === 'toggle-video-tools') {
      const tab=activeTab();if(tab?.item?.kind!=='video')return;
      tab.videoToolsOpen=!tab.videoToolsOpen;applyVideoWorkspaceLayout();
      if(!tab.videoToolsOpen)$('#videoToolsToggle')?.focus();return;
    }
    if (action === 'toggle-document-window') return toggleDocumentWindow();
    if (action === 'toggle-inspector') { $('#workspace').classList.toggle('show-inspector'); return; }
    if (action === 'open-native') return runNative('open'); if (action === 'reveal') return runNative('reveal');
    if (action === 'rename-title') return renameDialog({titleOnly:true});
    if (action === 'copy-path') return copyText(activeTab()?.item.path,'文件路径已复制。'); if (action === 'add-relation') return relationDialog(); if (action === 'rename-file') return renameDialog();
    if (action === 'show-context') return selectSection('context'); if (action === 'new-skill') return newSkillDialog();
    if (action === 'refresh-skills') return await refreshSkillSources();
    if (action === 'return-workspace') return await returnToWorkspace();
    if (action === 'manage-skill-labels') return skillLabelsDialog();
    if (['add-skill-label','remove-skill-label','restore-skill-label'].includes(action)) return await skillLabelAction(action,target.dataset.labelId);
    if (action === 'manage-skill-sources') return await skillSourcesDialog();
    if (action === 'skill-source-filter') return await setSkillSourceFilter('group',target.dataset.sourceGroup || '');
    if (action === 'clear-skill-source-filter') return await setSkillSourceFilter('group','');
    if (['add-skill-source','pick-skill-source','toggle-skill-source','remove-skill-source'].includes(action))return await skillSourceAction(action.split('-')[0],target.dataset.sourceId || '');
    if (action === 'bind-skill') { const tab = activeTab(); if (!tab) return; target.disabled = true; await api('/api/skills/bind',{method:'POST',body:{project_id:state.projectId,skill_id:tab.id,bound:!tab.item.bound}}); tab.item.bound = !tab.item.bound; renderSkillInspector(tab); if (state.section === 'skills') await loadSkills(); toast(tab.item.bound ? '已加入当前项目的能力说明。' : '已从当前项目解绑。'); return; }
    if (action === 'copy-skill') { const tab = activeTab(); return newSkillDialog({...tab.item,content:tab.draft}); }
    if (action === 'refresh-context') return refreshContextTools(target);
    if (action === 'copy-context') return copyText(state.context?.markdown,'项目交接内容已复制。'); if (action === 'copy-context-path') return copyText(state.context?.path,'交接文件路径已复制，可以发给 Codex。');
    if (action === 'copy-handoff') return copyText(`请先读取这个本地项目交接文件，了解项目进度、分镜、素材关联和已绑定的 SKILL，再基于现有项目继续协作：\n\n${state.context?.path || ''}\n\n接下来我想：`,'交接指令已复制，粘贴给 Codex 后补上你想继续做的事。');
    if (action === 'remove-item') { const tab = activeTab(); if (tab?.source === 'file') return trashItems([tab.id]); return; }
    if (action.startsWith('zoom-')) changeImageZoom(action);
  } catch(error) { if (target) target.disabled = false; report(error); }
}

function installResourceMarquee() {
  const skills=()=>state.section==='skills' && workflowController();
  return window.YingXuMarquee?.install({viewport:$('#resourceViewport'),getItems:() => $$(skills()?'#resourceItems [data-workflow-card]':'#resourceItems [data-item]'),getSelection:() => skills()?workflowController().getSelection():state.selectedIds,
    getId:node=>skills()?node.dataset.workflowCard:node.dataset.item,
    onStart:hideMenu,
    enabled:() => (state.section === 'assets' && !state.loadingItems || !!skills() && !skillSourceState.busy) && !state.exitBusy && !state.modalBusy && !document.querySelector('dialog[open]'),
    getContext:() => [state.projectId,state.section,state.category,state.folderId,state.offset,state.view,state.listSequence,skills()?workflowController().selectionContext():''].join('|'),
    onChange:ids => { if(skills())return workflowController().setSelection(ids);state.selectedIds = new Set(ids); updateSelection(); }});
}
function wireEvents() {
  $('#batchPropertiesButton').addEventListener('click',() => batchPropertiesDialog().catch(report));
  installResourceMarquee();
  if ($('#projectLibraryIcon')) $('#projectLibraryIcon').innerHTML = icon('folder'); if ($('#settingsIcon')) $('#settingsIcon').innerHTML = icon('filter'); if ($('#openLocalIcon')) $('#openLocalIcon').innerHTML = icon('open');
  $('#workspaceToolsIcon').innerHTML = icon('toolbox'); $('#workspaceToolsChevron').innerHTML = icon('down'); $('#addProject').innerHTML = icon('plus'); $('#helpIcon').innerHTML = icon('help'); $('#searchIcon').innerHTML = icon('search'); $('#globalSearchButton').innerHTML = icon('searchAll');  if ($('#captureButton')) $('#captureButton').innerHTML = icon('image'); $('#advancedSearch').innerHTML = icon('filter'); $('#importIcon').innerHTML = icon('upload'); $('#newItemIcon').innerHTML = icon('plus'); $('#rescanButton').innerHTML = icon('refresh'); $('#previousPage').innerHTML = icon('left'); $('#nextPage').innerHTML = icon('chevron'); $('#closeDialog').innerHTML = icon('close');
  $('#newFolderButton').innerHTML = `${icon('folder')}新建文件夹`; $('#moveSelectionButton').innerHTML = `${icon('move')}移动到`; $('#deleteSelectionButton').innerHTML = `${icon('trash')}删除`;
  $('#newFolderButton').addEventListener('click',() => newFolderDialog().catch(report)); $('#moveSelectionButton').addEventListener('click',() => moveDialog([...state.selectedIds]).catch(report)); $('#deleteSelectionButton').addEventListener('click',() => (state.selectedIds.size ? trashItems([...state.selectedIds]) : trashFolder(state.folderId)).catch(report));
  $('#selectPageButton').addEventListener('click',() => { if (state.loadingItems) return; const ids = selectableResourceIds(); state.selectedIds = state.selectedIds.size === ids.length ? new Set() : new Set(ids); updateSelection(); });
  $('#folderScope').addEventListener('change',event => { state.folderScope = event.target.value; state.offset = 0; state.selectedIds.clear(); loadItems(); });
  $$('.view-switch button').forEach(button => { button.innerHTML = icon(button.dataset.view); button.addEventListener('click',() => { state.view = button.dataset.view; storage.set('yingxu:view',state.view); configureSection(); renderItems(); }); });
  $('#statusFilter').insertAdjacentHTML('beforeend',optionHtml(statuses,'')); $('#addProject').addEventListener('click',newProjectDialog); $('#newCanvasButton')?.addEventListener('click',()=>newCanvasDialog()); $('#newItemButton').addEventListener('click',() => newItemDialog()); $('#importButton').addEventListener('click',importDialog); $('#advancedSearch').addEventListener('click',advancedSearchDialog); $('#helpButton').addEventListener('click',helpDialog);
  $('#closeDialog').addEventListener('click',() => { if (!state.modalBusy) $('#appDialog').close(); }); $('#appDialog').addEventListener('cancel',event => { if (state.modalBusy) event.preventDefault(); });
  const searchInput = $('#searchInput');
  const searchFromTop = () => {
    clearTimeout(searchTimer);
    if (searchInput.dataset.composing === 'true') return;
    if (state.section === 'skills') return setSkillQuery(searchInput.value);
    const section = state.section, project = state.projectId, query = searchInput.value;
    searchTimer = setTimeout(() => { if (state.section !== section || state.projectId !== project) return; state.q = query.trim(); state.offset = 0; loadSection(); },250);
  };
  searchInput.addEventListener('compositionstart',() => { searchInput.dataset.composing='true';clearTimeout(searchTimer); });
  searchInput.addEventListener('compositionend',() => { searchInput.dataset.composing='false';searchFromTop(); });
  searchInput.addEventListener('input',event => { if (!event.isComposing) searchFromTop(); });
  ['status','kind','sort'].forEach(key => $(`#${key}Filter`).addEventListener('change',event => { state[key] = event.target.value; state.offset = 0; loadItems(); }));
  $('#previousPage').addEventListener('click',() => { state.offset = Math.max(0,state.offset-state.limit); state.section === 'skills' ? renderSkills() : state.section === 'trash' ? loadTrash() : loadItems(); }); $('#nextPage').addEventListener('click',() => { state.offset += state.limit; state.section === 'skills' ? renderSkills() : state.section === 'trash' ? loadTrash() : loadItems(); });
  $('#rescanButton').addEventListener('click',async () => { try { const result = await api('/api/rescan',{method:'POST',body:{project_id:state.projectId}}); monitorJob(result.job_id,'正在同步项目文件'); } catch(error) { report(error); } });
  document.addEventListener('mousedown',event => { if (event.target.closest('[data-markdown-format]')) event.preventDefault(); });
  document.addEventListener('change',event => {
    if (!event.target.matches('[data-markdown-heading]') || !event.target.value) return;
    applyMarkdownFormat(event.target.value); event.target.value = '';
  });
  document.addEventListener('paste',event => { if (!event.defaultPrevented) pasteNoteImages(event); },true);
  document.addEventListener('paste',event => {
    if (event.defaultPrevented || !resourcePasteAllowed(event.target)) return;
    event.preventDefault();
    pasteResourceFiles(null,event.clipboardData).catch(report);
  });
  document.addEventListener('contextmenu',event => {
    const target = contextMenuTarget(event.target); if (!target) return;
    event.preventDefault(); showMenu(target.anchor,target.kind,target.id,{x:event.clientX,y:event.clientY});
  });
  document.addEventListener('click',async event => {
    const tools = $('#workspaceTools'); if (tools?.open && !event.target.closest('#workspaceTools')) tools.open = false;
    const command = event.target.closest('[data-menu-command]'); if (command && state.menu) { const context = {...state.menu}; hideMenu(); runMenu(command.dataset.menuCommand,context).catch(report); return; }
    const deleteEntry = event.target.closest('[data-delete-trash-id]'); if (deleteEntry) { deleteTrash(deleteEntry.dataset.deleteTrashId,deleteEntry.dataset.deleteTrashKind); return; }
    const restore = event.target.closest('[data-restore-id]'); if (restore) { restoreTrash(restore.dataset.restoreId,restore.dataset.restoreKind,restore); return; }
    const canvasRename=event.target.closest('[data-canvas-rename]');if(canvasRename){event.stopPropagation();try{await openItem(canvasRename.dataset.canvasRename);if(String(activeTab()?.id)===canvasRename.dataset.canvasRename)renameDialog();}catch(error){report(error);}return;}
    const canvasTrash=event.target.closest('[data-canvas-trash]');if(canvasTrash){event.stopPropagation();trashItems([canvasTrash.dataset.canvasTrash]).catch(report);return;}
    for (const [attribute,kind] of [['data-project-menu','project'],['data-folder-menu','folder'],['data-item-menu','item'],['data-skill-menu','skill']]) { const anchor = event.target.closest(`[${attribute}]`); if (anchor) { event.stopPropagation(); showMenu(anchor,kind,anchor.getAttribute(attribute)); return; } }
    if (!event.target.closest('#resourceMenu')) hideMenu();
    const layout = event.target.closest('[data-workspace-layout]'); if (layout) { setWorkspaceLayout(layout.dataset.workspaceLayout).catch(report); return; }
    const skillView = event.target.closest('[data-skill-view]'); if (skillView) { navigateSkillLibrary({view:skillView.dataset.skillView}).catch(report); return; }
    const skillFolder = event.target.closest('[data-skill-folder]'); if (skillFolder) { navigateSkillLibrary({folder:skillFolder.dataset.skillFolder}).catch(report); return; }
    const skillTag = event.target.closest('[data-skill-tag]'); if (skillTag) { navigateSkillLibrary({tag:skillTag.dataset.skillTag}).catch(report); return; }
    const skillNavigation = event.target.closest('[data-skill-navigation-action]'); if (skillNavigation) { if (skillNavigation.dataset.skillNavigationAction === 'choose-tag') chooseSkillTag(); else workflowController()?.action(skillNavigation.dataset.skillNavigationAction).catch(report); return; }
    const selection = event.target.closest('[data-select-item]'); if (selection) { selectResource(selection.dataset.selectItem,event,true); return; }
    if (event.target.closest('.item-selection')) return;
    const folderPage = event.target.closest('[data-folder-page]'); if (folderPage) { state.folderPage = Math.max(0,(state.folderPage || 0)+Number(folderPage.dataset.folderPage)); renderFolders(); return; }
    const folder = event.target.closest('[data-folder-open]'); if (folder) { openFolder(folder.dataset.folderOpen).catch(report); return; }
    const source = event.target.closest('[data-copy-source]'); if (source) { const value = activeTab()?.item.metadata?.[source.dataset.copySource]; copyText(typeof value === 'string' ? value : JSON.stringify(value,null,2),'原文件生成信息已复制。'); return; }
    const close = event.target.closest('[data-close-tab]'); if (close) { event.stopPropagation(); closeTab(close.dataset.closeTab); return; }
    const action = event.target.closest('[data-action]'); if (action) { handleAction(action.dataset.action,action).catch(report); return; }
    const project = event.target.closest('[data-project]'); if (project) { selectSidebarProject(project.dataset.project).catch(report); return; }
    const category = event.target.closest('[data-category]'); if (category) { selectCategory(category.dataset.category).catch(report); return; }
    const contextTool=event.target.closest('[data-context-tool]');if(contextTool){showCollaborationTool(contextTool.dataset.contextTool);return;}
    const contextTask=event.target.closest('[data-context-task-action]');if(contextTask && !contextTask.disabled){window.YingXuCollaboration?.navigate?.(state,contextTask.dataset.contextTaskAction,contextTask.dataset.contextTask || '').catch(report);return;}
    const section = event.target.closest('[data-section]'); if (section) { const tools = $('#workspaceTools'); if (tools) { tools.open = false; $('#workspaceToolsSummary')?.focus(); } selectSection(section.dataset.section).catch(report); return; }
    const tab = event.target.closest('[data-tab]'); if (tab) { if (state.activeKey !== tab.dataset.tab && !await guardProperties()) return; state.activeKey = tab.dataset.tab; renderWorkspace(); return; }
    const format = event.target.closest('[data-markdown-format]'); if (format) { applyMarkdownFormat(format.dataset.markdownFormat); return; }
    const mode = event.target.closest('[data-editor-mode]'); if (mode) { const tab = activeTab(); if (tab && markdownInputReady(tab)) { tab.mode = mode.dataset.editorMode; renderEditorToolbar(tab); renderEditorBody(tab); } return; }
    const item = event.target.closest('[data-item]'); if (item && !event.target.closest('[data-drag-file]')) { selectResource(item.dataset.item,event); if (!event.shiftKey && !event.ctrlKey && !event.metaKey) openItem(item.dataset.item); return; }
    const skill = event.target.closest('[data-skill]'); if (skill) { openSkill(skill.dataset.skill); return; }
    const relation = event.target.closest('[data-remove-relation]'); if (relation) { try { await api(`/api/relations/${encodeURIComponent(relation.dataset.removeRelation)}`,{method:'DELETE'}); const tab = activeTab(); if (tab) { tab.item = await api(`/api/items/${encodeURIComponent(tab.id)}`); renderInspector(); } toast('关联已解除。'); } catch(error) { report(error); } }
  });
  document.addEventListener('keydown',event => {
    const tools = $('#workspaceTools'); if (event.key === 'Escape' && tools?.open) { tools.open = false; $('#workspaceToolsSummary')?.focus(); event.preventDefault(); return; }
    if (event.isComposing || activeTab()?.markdownEditor?.isComposing() || activeTab()?.docxEditor?.isComposing()) { if ((event.ctrlKey || event.metaKey) && ['s','f','k'].includes(event.key.toLowerCase())) { event.preventDefault(); markdownInputReady(); } return; }
    if (searchShortcut(event) || globalSearchIsOpen() || groupsIsOpen()) return;
    if (deleteSelectionShortcut(event)) return;
    if ((event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) && !$('#appDialog').open) { const target = contextMenuTarget(event.target); if (target) { event.preventDefault(); showMenu(target.anchor,target.kind,target.id); return; } }
    if (event.key === 'Escape' && !$('#resourceMenu').hidden) { hideMenu(true); event.preventDefault(); return; }
    if (!$('#resourceMenu').hidden && ['ArrowDown','ArrowUp','Home','End'].includes(event.key) && $('#resourceMenu').contains(document.activeElement)) { const buttons = $$('button:not(:disabled)',$('#resourceMenu')); const current = buttons.indexOf(document.activeElement); const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length-1 : (current+(event.key === 'ArrowDown' ? 1 : -1)+buttons.length)%buttons.length; buttons[next]?.focus(); event.preventDefault(); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!$('#appDialog').open) saveCurrent(); }

    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.target.matches('input,textarea,[contenteditable]') && !$('#appDialog').open) { event.preventDefault(); helpDialog(); }
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[role="button"],[role="tab"]')) { event.preventDefault(); event.target.click(); }
  });
  window.addEventListener('resize',hideMenu); $('#resourceViewport').addEventListener('scroll',hideMenu,{passive:true});
  window.addEventListener('message',handleQuickWindowMessage);
  window.addEventListener('beforeunload',event => { for(const tab of canvasTabs)if(!tab.canvasEditor?.isComposing())flushCanvas(tab);persistDrafts(true); if (productionUI?.isBusy() || productionUI?.hasDraft() || state.tabs.some(tab => tab.dirty || tab.propertiesDirty || tab.videoReviewDirty || tab.videoReviewSaving || tab.markdownEditor?.isComposing() || tab.docxEditor?.isComposing() || tab.canvasEditor?.isComposing() || tab.textComposing) || documentLinkBusy || skillSourceState.busy || state.migrationBusy || state.aiCollaborationBusy || state.aiToolCallBusy) { event.preventDefault(); event.returnValue = ''; } });
  window.addEventListener('pagehide',() => { productionUI?.dispose();stopPreviewMedia(); persistDrafts(true); });
  document.addEventListener('visibilitychange',() => { if (document.hidden) stopPreviewMedia(false,true); else syncProjectFiles().catch(report); });
  window.addEventListener('focus',() => syncProjectFiles().catch(report));
  const divider = $('#editorDivider'); let resizing = false;
  divider.addEventListener('pointerdown',event => { if (event.button !== 0) return; resizing = true; divider.classList.add('dragging'); divider.setPointerCapture(event.pointerId); document.body.style.userSelect = 'none'; });
  divider.addEventListener('pointermove',event => { if (!resizing) return; const workspace = $('#workspace').getBoundingClientRect(); const width = Math.max(215,Math.min(workspace.width*.52,event.clientX-workspace.left)); $('#workspace').style.setProperty('--browser-width',`${width}px`); });
  const stop = () => { resizing = false; divider.classList.remove('dragging'); document.body.style.userSelect = ''; }; divider.addEventListener('pointerup',stop); divider.addEventListener('pointercancel',stop);
  divider.addEventListener('keydown',event => { if (!['ArrowLeft','ArrowRight'].includes(event.key)) return; event.preventDefault(); const workspace = $('#workspace').getBoundingClientRect(); const width = $('#library').getBoundingClientRect().width + (event.key === 'ArrowRight' ? 20 : -20); $('#workspace').style.setProperty('--browser-width',`${Math.max(215,Math.min(workspace.width*.52,width))}px`); });
  window.chrome?.webview?.addEventListener('message',event => handleDesktopMessage(event.data).catch(report));
  window.YingXuDocumentLinks?.bind({root:$('#editor'),api,onOpen:(id,item,anchor)=>activeTab()?.id===anchor?.dataset.yxNote ? openItem(id) : false,onError:report});
  wireDragAndDrop();
}


let documentLinkBusy=false;
async function openDocumentLink(tab,url) {
  if(/^https?:\/\//i.test(url)){window.open(url,'_blank','noopener,noreferrer');return;}
  if(tab?.source!=='file' || tab.item.kind!=='markdown')throw new Error('本地文件链接请在项目中的 Markdown 笔记里打开。');
  const key=state.activeKey,project=state.projectId;
  const item=await api(window.YingXuDocumentLinks.resolveRequest(tab.id,url));
  if(state.activeKey!==key || state.projectId!==project || activeTab()!==tab || !state.tabs.includes(tab))return;
  await openItem(item.id);
}
function documentLinkTarget() {
  const tab=activeTab();
  if(tab?.source!=='file' || tab.item.kind!=='markdown' || !tab.content?.editable || tab.mode==='preview' || tab.loading || tab.saving || state.uploading || documentLinkBusy || state.exitBusy || !markdownInputReady(tab))return null;
  if(String(tab.item.project_id)!==String(state.projectId))return null;
  const field=$('#textEditor');
  const position=tab.markdownEditor?.getSelection()?.to ?? (field ? field.selectionEnd : tab.draft.length);
  return {tab,key:tab.key,projectId:tab.item.project_id,draft:tab.draft,position,enhanced:!!tab.markdownEditor};
}
function pasteNoteImages(event) {
  if (!event.target.closest('#editorContent') || !documentLinkTarget()) return false;
  const files=[...(event.clipboardData?.files || [])].filter(file=>/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name));
  if (!files.length) return false;
  event.preventDefault();insertDocumentFileLinks([],files).catch(report);return true;
}
function chooseNoteImages() {
  const target=documentLinkTarget();if(!target)return;
  const input=document.createElement('input');input.type='file';input.accept='.png,.jpg,.jpeg,.webp,.gif,.bmp';input.multiple=true;
  input.addEventListener('change',()=>{
    const current=documentLinkTarget();
    if(!current || current.tab!==target.tab || current.draft!==target.draft){toast('笔记已切换或发生修改，请重新选择图片。','info');return;}
    insertDocumentFileLinks([],Array.from(input.files || []),target).catch(report);
  },{once:true});input.click();
}
async function insertDocumentFileLinks(ids=[],files=[],expectedTarget=null) {
  const target=documentLinkTarget();if(!target){toast('请先打开当前项目中可编辑的 Markdown 笔记，再拖入文件建立链接。','info');return;}
  if(expectedTarget){if(target.tab!==expectedTarget.tab || target.draft!==expectedTarget.draft)return;target.position=expectedTarget.position;}
  if(files.some(file=>/\.zip$/i.test(file.name))){toast('ZIP 请先导入项目，再将解压后的文件拖进笔记。','info');return;}
  documentLinkBusy=true;
  try {
    if(files.length){const result=await uploadFiles(files,'references',null,target.projectId);ids=(result||[]).map(item=>item.id);}
    const texts=[];let failed=0;
    for(const id of [...new Set(ids)].slice(0,200)){try{const link=await api(window.YingXuDocumentLinks.linkRequest(target.tab.id,id));texts.push(link.image_markdown || link.markdown);}catch(error){failed++;report(error);}}
    if(!texts.length)return;
    const tab=target.tab;
    if(!state.tabs.includes(tab) || state.activeKey!==target.key || String(state.projectId)!==String(target.projectId) || tab.draft!==target.draft || !tab.content?.editable || tab.mode==='preview' || tab.saving || tab.textComposing || tab.markdownEditor?.isComposing()){
      toast('文件已保留；笔记或编辑位置发生变化，未插入链接。请再次拖入项目中的文件。','info',7000);return;
    }
    const separator=tab.draft.match(/\r\n|\r|\n/)?.[0]||'\n';
    if(target.enhanced){const at=target.position,text=(at&&!/[\r\n]$/.test(tab.draft.slice(0,at))?separator:'')+texts.join(separator)+separator;tab.markdownEditor.insertText(text,at,at);}
    else {const field=$('#textEditor');if(!field)return;const at=target.position,text=(at&&field.value[at-1]!=='\n'?'\n':'')+texts.join('\n')+'\n';field.setRangeText(text,at,at,'end');tab.draft=preserveTextNewlines(tab.draft,field.value);markDirty(tab);updatePreview(tab);field.focus();}
    toast(`已插入 ${texts.length} 个图片或文件链接${failed?'，部分文件未通过校验':''}。`);
  } finally {documentLinkBusy=false;}
}

function resolveDroppedPaths(files) {
  const bridge = window.chrome?.webview;
  if (!window.yingxuDesktopDropPaths || !bridge?.postMessageWithAdditionalObjects) return Promise.resolve(null);
  return new Promise((resolve,reject) => {
    const requestId = crypto.randomUUID().replace(/-/g,'');
    let timer;
    const finish = (paths,error) => {
      clearTimeout(timer); bridge.removeEventListener('message',receive);
      if (error) reject(new Error(error)); else resolve(paths);
    };
    const receive = event => {
      const data = event.data;
      if (data?.action !== 'resolved-drop-files' || data.requestId !== requestId) return;
      if (data.error) { finish(null,String(data.error)); return; }
      if (data.paths === null) { finish(null); return; }
      if (!Array.isArray(data.paths) || data.paths.length !== files.length || data.paths.some(path => typeof path !== 'string' || !path)) {
        finish(null,'拖拽文件路径不完整，请重新拖入，或使用“导入 → 选择文件”。'); return;
      }
      finish(data.paths);
    };
    bridge.addEventListener('message',receive);
    timer = setTimeout(() => finish(null,'读取拖拽文件路径超时，请使用“导入 → 选择文件”。'),5000);
    try { bridge.postMessageWithAdditionalObjects({action:'resolve-drop-files',requestId},files); }
    catch { finish(null); } // Read-only resolution has no import side effects; old runtimes retain upload support.
  });
}

// Capture entries during the drop event: the browser clears DataTransfer after it returns.
function droppedEntries(transfer) {
  return [...(transfer.items || [])].filter(item=>item.kind==='file').map(item=>{
    try { return item.webkitGetAsEntry?.() || null; } catch { return null; }
  });
}

async function browserFolderPlan(entries) {
  const plan=[];let count=0,folders=0,files=0,bytes=0;plan.skipped=0;
  const read=operation=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('读取文件夹超时，请确认原目录仍可访问。')),10000);
    const finish=(error,value)=>{clearTimeout(timer);error?reject(error):resolve(value);};
    try{operation(value=>finish(null,value),error=>finish(error));}catch(error){finish(error);}
  });
  const supported=/\.(xmind|excalidraw|md|markdown|txt|json|csv|srt|vtt|yaml|yml|png|jpg|jpeg|webp|gif|bmp|tif|tiff|avif|mp4|mov|webm|mkv|avi|m4v|wav|mp3|ogg|flac|m4a|aac|blend|fbx|obj|glb|gltf|stl|html|htm|svg|docx|pdf|doc|pptx|xlsx|rtf|zip)$/i;
  const visit=async(entry,parent=null,depth=0)=>{
    if(!entry)throw new Error('无法读取完整的拖入内容，请重新拖入文件夹，或使用“导入 → 选择文件夹”。');
    if(++count>20000 || depth>18)throw new Error('文件夹超过 20000 个条目或 18 层，请分批导入。');
    if(!entry.name || /[\\/]/.test(entry.name) || entry.name==='.' || entry.name==='..')throw new Error('文件夹包含无效名称。');
    if(entry.name.startsWith('.') || ['node_modules','__pycache__','venv'].includes(entry.name))return;
    const key=plan.length;
    if(entry.isDirectory){
      if(++folders>2000)throw new Error('一次最多导入 2000 个文件夹，请分批拖入。');
      plan.push({directory:true,name:entry.name,parent});
      const reader=entry.createReader();
      while(true){
        const batch=await read((ok,fail)=>reader.readEntries(ok,fail));
        if(!batch.length)break;
        for(const child of batch)await visit(child,key,depth+1);
      }
    }else if(entry.isFile){
      if(!supported.test(entry.name)){plan.skipped++;return;}
      if(++files>10000)throw new Error('一次最多导入 10000 个文件，请分批拖入。');
      const file=await read((ok,fail)=>entry.file(ok,fail));
      bytes+=file.size;
      if(file.size>16*1024**3 || bytes>64*1024**3)throw new Error('单文件超过 16 GiB 或总大小超过 64 GiB，请分批导入。');
      plan.push({file,parent});
    }else throw new Error('无法读取拖入的文件夹条目。');
  };
  for(const entry of entries)await visit(entry);
  return plan;
}

async function uploadResourceEntries(files,category,folderId,projectId,entries) {
  if(!entries?.some(entry=>entry?.isDirectory))return uploadFiles(files,category,folderId,projectId);
  if(state.uploading)return;
  state.uploading=true;
  const tray=$('#jobTray');tray.hidden=false;tray.textContent='正在读取文件夹目录…';
  let plan;
  try { plan=await browserFolderPlan(entries); }
  finally { state.uploading=false;tray.hidden=true; }
  // No await between releasing the read phase and acquiring the upload guard.
  return uploadFiles([],category,folderId,projectId,plan);
}

async function importResourceDrop(files,category,folderId = null,entries = []) {
  if (state.uploading) { toast('当前正在导入一批文件，请等这批完成后继续。','info'); return; }
  if (state.migrationBusy || state.exitBusy) throw new Error('当前操作尚未完成，请稍后再导入。');
  if (!files.length || files.length > 200) throw new Error('一次请拖入 1 至 200 个文件或文件夹。');
  const projectId = state.projectId;
  if (!window.yingxuDesktopDropPaths || !window.chrome?.webview?.postMessageWithAdditionalObjects) return uploadResourceEntries(files,category,folderId,projectId,entries);
  const tray = $('#jobTray');
  state.uploading = true; tray.hidden = false;
  tray.innerHTML = '<span class="spinner"></span><span>正在读取拖拽文件…</span>';
  let uploadOwnsBusy = false;
  try {
    const paths = await resolveDroppedPaths(files);
    if (paths === null) {
      state.uploading = false; uploadOwnsBusy = true;
      return await uploadResourceEntries(files,category,folderId,projectId,entries);
    }
    // A dropped file already in this project is a move, not a second copy.
    const pathKey=value=>String(value||'').replaceAll('\\','/').toLowerCase();
    const projectRoot=pathKey(state.projects.find(project=>String(project.id)===String(projectId))?.root).replace(/\/$/,'');
    const sourcePaths=new Set(paths.map(pathKey).filter(path=>projectRoot && path.startsWith(projectRoot+'/')));
    const tabs=state.tabs.filter(tab=>sourcePaths.has(pathKey(tab.item.path)));
    if (tabs.length && !await prepareTabs(tabs)) return;
    const result = await api('/api/import',{method:'POST',body:{project_id:projectId,category,folder_id:folderId,paths,mode:'copy',move_owned:true}});
    if (!result.job_id) throw new Error('未能确认导入任务，请先检查当前分类，避免重复导入。');
    const job=await monitorJob(result.job_id,'正在整理拖拽文件',true);
    if(tabs.length)await refreshOpenItems(projectId);
    return job;
  } finally {
    if (!uploadOwnsBusy) { state.uploading = false; tray.hidden = true; }
  }
}

function projectFolderImportDialog() {
  if (state.uploading || state.migrationBusy || state.exitBusy) { toast('请等待当前文件操作完成。','info'); return; }
  const dialog=showDialog({title:'从文件夹导入项目',subtitle:'复制到设置中的项目存放位置，保留原件。文本、角色、场景等目录自动归类，其他内容放入未分类；复制校验后打开。',submit:'复制并打开',body:'<div class="field"><label for="projectFolderPath">项目文件夹路径</label><input id="projectFolderPath" name="path" required autocomplete="off" placeholder="选择本地项目文件夹"><button type="button" class="button button-secondary" id="pickProjectFolder">选择文件夹</button></div><p class="field-hint">项目归入当前项目库分类。再次导入同一路径将打开已有副本，不覆盖副本中的编辑。非 Markdown 文档内的自定义文件路径可能需要手动调整。</p>',onSubmit:async form=>{await importProjectFolders([String(new FormData(form).get('path')).trim()]);}});
  $('#pickProjectFolder').addEventListener('click',async()=>{
    const button=$('#pickProjectFolder');button.disabled=true;
    try { const result=await api('/api/pick',{method:'POST',body:{kind:'folder'}});if(dialog.open && $('#pickProjectFolder')===button && result.paths?.[0])$('#projectFolderPath').value=result.paths[0]; }
    catch(error){report(error);} finally{if(dialog.open && $('#pickProjectFolder')===button)button.disabled=false;}
  });
}

async function importProjectFolders(paths,files=null) {
  if(state.uploading || state.migrationBusy || state.exitBusy){toast('请等待当前文件操作完成。','info');return;}
  const folder=sidebarProjectFolder(),folderId=folder && folder!=='*'?folder:null;
  state.uploading=true;
  let lastProject=null;
  try {
    if(!await guardProperties())return;
    if(files) {
      if(files.length<1 || files.length>20)throw new Error('一次请拖入 1 至 20 个项目文件夹。');
      paths=await resolveDroppedPaths(files);
      if(paths===null){state.uploading=false;projectFolderImportDialog();return;}
    }
    if(!Array.isArray(paths) || !paths.length || paths.length>20)throw new Error('请选择 1 至 20 个项目文件夹。');
    for(const path of [...new Set(paths)]) {
      const result=await api('/api/project-library/open-folder',{method:'POST',body:{path,folder_id:folderId}});
      if(!result.job_id)throw new Error('未能确认项目导入任务，请先查看项目库，避免重复导入。');
      const job=await monitorJob(result.job_id,'正在复制并识别项目文件夹',true);
      if(job?.project_id)lastProject=job.project_id;
      if(job?.warnings?.length)toast(String(job.warnings[0]),'info',8000);
    }
    if(lastProject && await guardProperties()) {
      // A reused project may belong to another library category; keep it visible.
      const project=state.projectLibrary?.projects?.find(p=>String(p.id)===String(lastProject));
      if(project){state.projectLibraryFolder=project.folder_id||'';storage.set('yingxu:project-library-folder',state.projectLibraryFolder);}
      state.section='assets';state.category='all';state.q='';state.status='';state.kind='';state.activeKey=null;
      await selectProject(lastProject);renderWorkspace();configureSection();
      toast('项目已打开。原文件夹保留，后续编辑保存到项目副本。');
    }
  } finally {state.uploading=false;}
}

function wireDragAndDrop() {
  let dragDepth = 0;
  let nativeDrag = null;
  const isInternal = transfer => Boolean(nativeDrag) || Array.from(transfer?.types || []).includes('application/x-yingxu-item');
  const isExternal = transfer => !isInternal(transfer) && Array.from(transfer?.types || []).includes('Files');
  // A collapsed workbench must never import into its invisible project from the tab strip or toolbar.
  const hiddenProjectDrop=event=>documentOnlyActive() && !event.target?.closest?.('#editorContent') && (isInternal(event.dataTransfer)||isExternal(event.dataTransfer));
  document.addEventListener('dragover',event=>{if(!hiddenProjectDrop(event))return;event.preventDefault();event.stopImmediatePropagation();event.dataTransfer.dropEffect='none';},true);
  document.addEventListener('drop',event=>{if(!hiddenProjectDrop(event))return;event.preventDefault();event.stopImmediatePropagation();clearDrag();toast('请先展开完整工作台，再把文件拖入目标项目。','info');},true);
  const libraryDrop=event=>event.target?.closest?.('#projectLibraryButton') && isExternal(event.dataTransfer);
  document.addEventListener('dragover',event=>{
    document.body.classList.toggle('project-library-file-drag',Boolean(libraryDrop(event)));
    if(!libraryDrop(event))return;
    event.preventDefault();event.stopImmediatePropagation?.();event.stopPropagation();event.dataTransfer.dropEffect='copy';
  },true);
  document.addEventListener('dragleave',event=>{if(event.target?.closest?.('#projectLibraryButton'))document.body.classList.remove('project-library-file-drag');},true);
  document.addEventListener('dragend',()=>document.body.classList.remove('project-library-file-drag'),true);
  document.addEventListener('drop',event=>{
    document.body.classList.remove('project-library-file-drag');
    if(!libraryDrop(event))return;
    event.preventDefault();event.stopImmediatePropagation?.();event.stopPropagation();
    document.body.classList.remove('external-drag');dragDepth=0;
    importProjectFolders(null,[...event.dataTransfer.files]).catch(report);
  },true);
  const clearDrag = () => { resourceGroups?.endDrag(); nativeDrag = null; dragDepth = 0; $$('.dragging-card,.drop-category,.drop-project').forEach(node => node.classList.remove('dragging-card','drop-category','drop-project')); document.body.classList.remove('external-drag'); };
  const startNativeDrag = (ids,item,{grouping = true} = {}) => {
    nativeDrag = {ids:ids.slice(0,200)};
    if (grouping) groupController()?.beginDrag(nativeDrag.ids); else resourceGroups?.endDrag();
    item?.classList.add('dragging-card'); hideMenu();
    window.chrome.webview.postMessage({action:'drag-files',ids:nativeDrag.ids});
  };
  let preparedKey = '';
  const prepareNativeDrag = event => {
    if (!window.yingxuDesktopDrag || !window.chrome?.webview?.postMessage || nativeDrag) return;
    const item = event.target.closest('[data-item]'); if (!item) return;
    const id = String(item.dataset.item); const ids = (state.selectedIds.has(id) ? [...state.selectedIds] : [id]).slice(0,200);
    const key = ids.join(','); if (key === preparedKey && event.type !== 'pointerdown') return;
    preparedKey = key; window.chrome.webview.postMessage({action:'prepare-drag-files',ids});
  };
  document.addEventListener('pointerover',prepareNativeDrag);
  document.addEventListener('pointerdown',prepareNativeDrag);
  window.chrome?.webview?.addEventListener?.('message',event => {
    const data = event.data; if (data?.action !== 'native-drag-ended') return;
    if(nativeDrag && !nativeDrag.handled && data.released && data.inside && data.width>0 && data.height>0){
      const target=document.elementFromPoint(data.x*window.innerWidth/data.width,data.y*window.innerHeight/data.height);
      if(target?.closest('#editorContent')){const ids=nativeDrag.ids.slice();nativeDrag.handled=true;preparedKey='';clearDrag();insertDocumentFileLinks(ids).catch(report);return;}
    }
    if (nativeDrag && !nativeDrag.handled && data.released && data.inside && data.width > 0 && data.height > 0) {
      const target = document.elementFromPoint(data.x * window.innerWidth / data.width,data.y * window.innerHeight / data.height)?.closest('[data-project]');
      if (target && String(target.dataset.project) !== String(state.projectId)) {
        const ids = nativeDrag.ids.slice(), project = target.dataset.project;
        nativeDrag.handled = true; preparedKey = ''; clearDrag(); moveDialog(ids,project).catch(report); return;
      }
    }
    if (resourceGroups?.handleNativeDrop(data)) { preparedKey = ''; clearDrag(); return; }
    // Some windowed WebView2 runtimes omit DOM drop events for their own OLE drag.
    // The host reports an actual mouse release over this WebView (never Escape or another app).
    if (nativeDrag && !nativeDrag.handled && data.released && data.inside && data.width > 0 && data.height > 0) {
      const target = document.elementFromPoint(data.x * window.innerWidth / data.width,data.y * window.innerHeight / data.height)?.closest('[data-folder-drop],[data-category]');
      if (target && target.dataset.category !== 'all') {
        const category = target.dataset.folderCategory || target.dataset.category;
        const folderId = target.hasAttribute('data-folder-drop') && target.dataset.folderDrop !== 'root' ? target.dataset.folderDrop : null;
        performMove(nativeDrag.ids,category,folderId).catch(report);
      }
    }
    preparedKey = ''; clearDrag();
  });
  const editorFileDrop=event=>event.target?.closest?.('#editorContent') && (isInternal(event.dataTransfer) || isExternal(event.dataTransfer));
  document.addEventListener('dragover',event=>{if(!editorFileDrop(event))return;event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect=documentLinkTarget()?'copy':'none';},true);
  document.addEventListener('drop',event=>{
    if(!editorFileDrop(event))return;event.preventDefault();event.stopImmediatePropagation?.();event.stopPropagation();
    const transfer=event.dataTransfer;let ids=[];
    if(!isInternal(transfer) && droppedEntries(transfer).some(entry=>entry?.isDirectory)){clearDrag();toast('请把文件夹拖到资源区或左侧分类；拖到“项目库”可以创建项目。','info');return;}
    if(isInternal(transfer)){try{ids=nativeDrag?.ids || JSON.parse(transfer.getData('application/x-yingxu-items')||'[]');}catch{}if(!ids.length)ids=[transfer.getData('application/x-yingxu-item')].filter(Boolean);if(nativeDrag)nativeDrag.handled=true;}
    const files=ids.length?[]:[...transfer.files];clearDrag();insertDocumentFileLinks(ids,files).catch(report);
  },true);
  document.addEventListener('dragstart',event => { const item = event.target.closest('[data-item]'); if (!item || !event.dataTransfer) return; const id = String(item.dataset.item); const ids = state.selectedIds.has(id) ? [...state.selectedIds] : [id];
    if (window.yingxuDesktopDrag && window.chrome?.webview?.postMessage) {
      // Cancel Chromium's HTML-only drag; the host supplies real Windows files instead.
      event.preventDefault(); startNativeDrag(ids,item); return;
    }
    // Images can contribute browser file/URL payloads. This drag belongs to the card.
    event.dataTransfer.clearData();
    event.dataTransfer.setData('application/x-yingxu-item',id); event.dataTransfer.setData('application/x-yingxu-items',JSON.stringify(ids)); event.dataTransfer.effectAllowed = 'move'; item.classList.add('dragging-card'); hideMenu(); });
  document.addEventListener('dragend',() => { if (!nativeDrag) clearDrag(); });
  document.addEventListener('dragenter',event => { if (isExternal(event.dataTransfer)) { event.preventDefault(); dragDepth++; document.body.classList.add('external-drag'); } });
  document.addEventListener('dragover',event => {
    const target = event.target.closest('[data-project]');
    if (!isInternal(event.dataTransfer) || !target || String(target.dataset.project) === String(state.projectId)) return;
    event.preventDefault(); event.stopImmediatePropagation?.();
    event.dataTransfer.dropEffect = nativeDrag ? 'copy' : 'move'; target.classList.add('drop-project');
  });
  document.addEventListener('dragleave',event => event.target.closest('[data-project]')?.classList.remove('drop-project'));
  document.addEventListener('drop',event => {
    const target = event.target.closest('[data-project]'), transfer = event.dataTransfer;
    if (!isInternal(transfer) || !target || String(target.dataset.project) === String(state.projectId)) return;
    event.preventDefault(); event.stopImmediatePropagation?.(); event.stopPropagation();
    let ids = nativeDrag?.ids || [];
    try { if (!ids.length) ids = JSON.parse(transfer.getData('application/x-yingxu-items') || '[]'); } catch { ids = []; }
    if (!Array.isArray(ids) || !ids.length) ids = [transfer.getData('application/x-yingxu-item')].filter(Boolean);
    ids = [...new Set(ids.map(String))].slice(0,200);
    if (nativeDrag) nativeDrag.handled = true;
    const project = target.dataset.project; preparedKey = ''; clearDrag();
    if (ids.length) moveDialog(ids,project).catch(report);
  });
  document.addEventListener('dragleave',event => { if (isExternal(event.dataTransfer)) { dragDepth = Math.max(0,dragDepth-1); if (!dragDepth) document.body.classList.remove('external-drag'); } const target = event.target.closest('[data-folder-drop],[data-category]'); if (target) target.classList.remove('drop-category'); });
  document.addEventListener('dragover',event => { const transfer = event.dataTransfer; const target = event.target.closest('[data-folder-drop],[data-category]'); const valid = target && target.dataset.category !== 'all'; if (isInternal(transfer)) { event.preventDefault(); transfer.dropEffect = valid ? (nativeDrag ? 'copy' : 'move') : 'none'; if (valid) target.classList.add('drop-category'); } else if (isExternal(transfer)) { event.preventDefault(); transfer.dropEffect = 'copy'; if (valid) target.classList.add('drop-category'); } });
  document.addEventListener('drop',async event => { const transfer = event.dataTransfer; if (!transfer) return; document.body.classList.remove('external-drag'); dragDepth = 0; $$('.drop-category').forEach(node => node.classList.remove('drop-category'));
    const target = event.target.closest('[data-folder-drop],[data-category]'); const valid = target && target.dataset.category !== 'all'; const category = target?.dataset.folderCategory || (valid ? target.dataset.category : state.category !== 'all' ? state.category : 'unclassified'); const folderId = target?.hasAttribute('data-folder-drop') ? target.dataset.folderDrop === 'root' ? null : target.dataset.folderDrop : valid ? null : state.folderId;
    // Internal moves take precedence even if WebView2 also exposes a Files payload.
    const id = nativeDrag?.ids[0] || transfer.getData('application/x-yingxu-item');
    if (isInternal(transfer) || id) { event.preventDefault(); if (!id || !valid) return; let ids = [id]; try { const parsed = nativeDrag?.ids || JSON.parse(transfer.getData('application/x-yingxu-items') || '[]'); if (Array.isArray(parsed) && parsed.length) ids = [...new Set(parsed.map(String))].slice(0,200); if (nativeDrag) nativeDrag.handled = true; await performMove(ids,category,folderId); } catch(error) { report(error); } return; }
    if (transfer.files.length) { event.preventDefault(); if (!state.projectId) { toast('先创建或选择一个项目；要从文件夹创建项目，请拖到左侧“项目库”。','info'); return; } if (state.section !== 'assets' && !valid) { toast('请把文件或文件夹拖到左侧资源分类，或打开一个资源文件夹。','info'); return; } importResourceDrop([...transfer.files],category,folderId,droppedEntries(transfer)).catch(report); }
  });
  document.addEventListener('pointerdown',event => { const handle = event.target.closest('[data-drag-file]'); if (!handle || event.button !== 0) return; event.preventDefault(); event.stopPropagation(); if (window.yingxuDesktopDrag && window.chrome?.webview?.postMessage) { const id = String(handle.dataset.dragFile); startNativeDrag(state.selectedIds.has(id) ? [...state.selectedIds] : [id],handle.closest('[data-item]'),{grouping:false}); } else if (window.chrome?.webview?.postMessage) { window.chrome.webview.postMessage({action:'drag-file',id:handle.dataset.dragFile}); } else toast('桌面版支持直接拖出。当前浏览器请使用“定位文件”。','info',6000); });
}

function resourcePasteAllowed(target) {
  return !documentOnlyActive() && state.section === 'assets' && !!state.projectId && !state.uploading && !state.modalBusy && !state.exitBusy && !state.loadingItems && !state.jobs.size &&
    !$('#appDialog').open && !globalSearchIsOpen() && !groupsIsOpen() &&
    !target?.closest('input,textarea,select,[contenteditable],#editorContent,#appDialog');
}
async function pasteResourceFiles(location = null, clipboardData = null) {
  if (!resourcePasteAllowed(document.activeElement)) return;
  const target = {...(location || {project_id:state.projectId,category:state.category,folder_id:state.folderId})};
  const category = target.category === 'all' ? 'unclassified' : target.category;
  let uploadOwnsBusy = false;
  state.uploading = true;
  try {
    let files = [...(clipboardData?.files || [])];
    if (!files.length) files = [...(clipboardData?.items || [])].filter(item => item.kind === 'file').map(item => item.getAsFile()).filter(Boolean);
    // The paste event and the menu do not always expose the same clipboard formats.
    // Read image data only on this explicit action; file paths stay with the native reader.
    if (!files.length && globalThis.navigator?.clipboard?.read) {
      try {
        const entries = await navigator.clipboard.read();
        const extensions = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/bmp':'bmp'};
        for (const entry of entries) {
          const type = Object.keys(extensions).find(value => entry.types.includes(value));
          if (!type) continue;
          const blob = await entry.getType(type);
          files.push(new File([blob],`粘贴图片-${Date.now()}-${files.length+1}.${extensions[type]}`,{type}));
        }
      } catch { files = []; /* Desktop WebView may deny this API; use its native clipboard below. */ }
    }
    if (files.length) {
      uploadOwnsBusy = true;
      state.uploading = false; // uploadFiles takes ownership synchronously before its first await.
      return await uploadFiles(files,category,target.folder_id || null,target.project_id);
    }
    const result = await api('/api/clipboard/paste',{method:'POST',body:{project_id:target.project_id,category,folder_id:target.folder_id || null}});
    if (result.items.length) toast(`已粘贴 ${result.items.length} 个文件到${categoryLabel(category)}。`);
    for (const id of result.job_ids || []) await monitorJob(id,'正在解压 ZIP');
    if (result.error) report(new Error(result.error));
    await refreshProjects({preserveLocation:true}); if (state.section === 'assets') await loadItems();
  } catch(error) { report(error); }
  finally { if (!uploadOwnsBusy) state.uploading = false; }
}

// Upload errors describe one request, not the health of the whole local service.
// Probe only after an ambiguous failure; never retry a write whose result is unknown.
async function uploadFailure(fileName) {
  const connection = $('#connectionState');
  if (connection) connection.textContent = '正在检查本地连接';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(),5000);
  let online = false;
  try {
    const response = await fetch('/api/health',{cache:'no-store',signal:controller.signal,headers:{Accept:'application/json'}});
    const health = await response.json();
    online = response.ok && health.app === 'yingxu' && health.ok === true;
  } catch { /* A failed health check does not prove that the upload was rolled back. */ }
  finally { clearTimeout(timer); }
  if (connection) connection.textContent = online ? '本地连接正常' : '本地连接检查未通过';
  return new Error(online
    ? `「${fileName}」的上传结果未能确认，但本地服务仍可连接。请先查看当前分类是否已有文件，避免重复导入；如没有，请在“导入 → 选择文件”中选择原图片。`
    : `「${fileName}」的上传结果未能确认，本地服务连接检查也未通过。请确认映序仍在运行；恢复后先查看当前分类，再决定是否重新导入。`);
}

async function uploadFiles(files,category,folderId = null,projectId = state.projectId,folderPlan = null) {
  if (state.uploading) { toast('当前正在导入一批文件，请等这批完成后继续。','info'); return; }
  state.uploading = true; const items=[],project = projectId; let cancelled = false,xhr = null,completed = 0; const tray = $('#jobTray'); tray.hidden = false;
  const folderIds=new Map();let createdFolders=0;
  const entries=folderPlan || files.map(file=>({file,parent:null}));
  try {
    for (let index = 0; index < entries.length && !cancelled; index++) {
      const entry=entries[index],destination=entry.parent===null?folderId:folderIds.get(entry.parent);
      if(entry.parent!==null && !destination)throw new Error('上级文件夹未创建，已停止后续导入。');
      const file=entry.file;
      tray.innerHTML = `<span class="spinner"></span><span id="uploadProgress">正在保存项目副本 ${index+1}/${entries.length} · ${escapeHtml(entry.name || file.name)}</span><button class="button button-ghost button-small" id="cancelUpload">取消</button>`; $('#cancelUpload').onclick = () => { cancelled = true; xhr?.abort(); };
      if(entry.directory){
        const created=await api('/api/folders',{method:'POST',body:{project_id:project,category,parent_id:destination,name:entry.name}});
        if(!created.id)throw new Error('未能确认文件夹是否创建，请核对当前分类后再操作。');
        folderIds.set(index,created.id);createdFolders++;continue;
      }
      const result = await new Promise((resolve,reject) => {
        xhr = new XMLHttpRequest();
        const params = new URLSearchParams({project,category,name:file.name});
        if (destination) params.set('folder_id',destination);
        xhr.open('POST',`/api/upload?${params}`);
        xhr.setRequestHeader('X-YingXu-Token',state.bootstrap.token);
        xhr.setRequestHeader('Content-Type','application/octet-stream');
        xhr.upload.onprogress = event => { if (event.lengthComputable && $('#uploadProgress')) $('#uploadProgress').textContent = `正在保存 ${index+1}/${entries.length} · ${file.name} · ${Math.round(event.loaded/event.total*100)}%`; };
        const uncertain = () => { uploadFailure(file.name).then(reject,reject); };
        xhr.onload = () => {
          if (!xhr.status) { uncertain(); return; }
          let body;
          try { body = JSON.parse(xhr.responseText); } catch { body = null; }
          if (xhr.status >= 200 && xhr.status < 300) {
            if (!body || (!body.id && !body.job_id)) { uncertain(); return; }
            const connection = $('#connectionState'); if (connection) connection.textContent = '本地连接正常';
            resolve(body);
          } else {
            const connection = $('#connectionState'); if (connection && body?.error) connection.textContent = '本地连接正常';
            reject(new Error(body?.error || `「${file.name}」导入请求失败（HTTP ${xhr.status}）。请检查文件和目标目录后重试。`));
          }
        };
        xhr.onerror = uncertain;
        xhr.ontimeout = uncertain;
        xhr.onabort = () => reject(new Error('已取消后续导入。当前文件的结果请在列表中核对，完成的项目副本会保留。'));
        try { xhr.send(file); }
        catch { reject(new Error(`无法读取或发送「${file.name}」。请确认文件仍在原位置且可以打开，再使用“导入 → 选择文件”。`)); }
      });
      if (result.job_id) { const job = await monitorJob(result.job_id,'正在解压 ZIP',true); if (!job || job.errors?.length) throw new Error(job?.errors?.[0] || 'ZIP 导入未完成。'); }
      if(result.id)items.push(result);completed++;
    }
    toast(`${cancelled?'已停止后续导入。':''}已将 ${completed} 个文件或 ZIP${createdFolders?`、${createdFolders} 个文件夹`:''}导入项目，分类为${categoryLabel(category)}。${folderPlan?.skipped?`跳过 ${folderPlan.skipped} 个不支持的文件。`:''}`);
  } catch(error) { if (cancelled) toast(error.message,'info'); else report(folderPlan ? new Error(`${error.message} 已完成的副本保留（${completed} 个文件、${createdFolders} 个文件夹）；请核对后再重试。`) : error); }
  finally { tray.hidden = true; try { await refreshProjects({preserveLocation:true}); if (state.section === 'assets') await loadItems(); } finally { state.uploading = false; } }
  return items;
}

let maintenancePreview = null, maintenanceBusy = false, maintenanceRevision = 0;
function maintenanceOptions(){return {include_cache:$('#maintenanceCache').checked,include_versions:$('#maintenanceVersions').checked,keep_versions:Number($('#maintenanceKeep').value),older_than_days:Number($('#maintenanceDays').value)};}
function invalidateMaintenancePreview(){maintenanceRevision++;maintenancePreview=null;const result=$('#maintenanceResult');if(result)result.textContent='选项已改变，请重新查看清理预览。';}

async function maintenanceAction(cleanup=false) {
  if(maintenanceBusy)return;const host=$('#maintenanceResult');if(!host || !$('#appDialog').open)return;
  const modal=state.modalSequence,revision=maintenanceRevision,button=cleanup ? $('#cleanupMaintenance') : $('#previewMaintenance');
  maintenanceBusy=true;if(button)button.disabled=true;
  try{
    if(cleanup){
      if(!maintenancePreview?.token || maintenancePreview.options!==JSON.stringify(maintenanceOptions()))throw new Error('清理选项已改变，请重新预览清理范围。');
      const token=maintenancePreview.token;maintenancePreview=null;
      const result=await api('/api/maintenance/cleanup',{method:'POST',body:{token}});
      if($('#appDialog').open && modal===state.modalSequence)host.innerHTML=`<p>已清理 ${Number(result.removed_files)||0} 个文件，释放 ${formatSize(result.removed_bytes)}。${result.skipped_files ? `另有 ${Number(result.skipped_files)} 项已变化，予以保留。` : ''}</p>${(result.warnings||[]).map(w=>`<p class="field-hint">${escapeHtml(w)}</p>`).join('')}`;
    }else{
      maintenancePreview=null;const options=maintenanceOptions();
      const result=await api('/api/maintenance/preview',{method:'POST',body:options});
      if(!$('#appDialog').open || modal!==state.modalSequence || revision!==maintenanceRevision)return;maintenancePreview={...result,options:JSON.stringify(options)};
      host.innerHTML=`<table class="maintenance-table"><thead><tr><th>内容</th><th>占用</th><th>可清理</th></tr></thead><tbody>${result.groups.map(g=>`<tr><td>${escapeHtml(g.label)}</td><td>${formatSize(g.bytes)}</td><td>${formatSize(g.reclaimable_bytes)}</td></tr>`).join('')}</tbody></table><p>本次可清理 ${Number(result.reclaimable_files)||0} 项，共 ${formatSize(result.reclaimable_bytes)}。${result.truncated?'目录较大，本次扫描不完整，未开放清理。':''}</p><p class="field-hint">仅处理本次预览中的缓存和旧版本；原稿保留。清理旧版本无法撤回，每篇文稿至少保留最新一个历史版本。</p>${(result.warnings||[]).map(w=>`<p class="field-hint">${escapeHtml(w)}</p>`).join('')}<button type="button" id="cleanupMaintenance" class="button button-secondary" data-action="maintenance-cleanup" ${result.reclaimable_files?'':'disabled'}>确认清理以上 ${Number(result.reclaimable_files)||0} 项</button>`;
    }
  }catch(error){if($('#appDialog').open && modal===state.modalSequence)host.textContent=error.message;}
  finally{maintenanceBusy=false;if(button?.isConnected)button.disabled=false;}
}
function maintenanceSettingsHtml(){return `<div class="settings-section"><h3>存储和历史版本</h3><p class="field-hint">按需查看缓存和历史占用；不会自动清理文稿历史。</p><label class="maintenance-option"><input type="checkbox" id="maintenanceCache" checked> 缩略图缓存（需要时可重新生成）</label><label class="maintenance-option"><input type="checkbox" id="maintenanceVersions"> 同时清理旧文稿历史</label><div class="fields-two"><div class="field"><label for="maintenanceKeep">每篇至少保留版本数</label><input id="maintenanceKeep" type="number" min="1" max="1000" value="20"></div><div class="field"><label for="maintenanceDays">保留最近多少天</label><input id="maintenanceDays" type="number" min="0" max="36500" value="30"></div></div><button type="button" id="previewMaintenance" class="button button-secondary" data-action="maintenance-preview">查看容量与清理预览</button><div id="maintenanceResult" aria-live="polite"></div></div>`;}

let projectStorageSave = null;
function projectMigrationHtml() {
  return `<div class="project-migration" id="projectMigration"><div id="migrationProjects" class="field-hint"></div><div id="projectMigrationPlan" class="migration-plan" hidden></div><button type="button" id="confirmProjectMigration" class="button button-primary" hidden>确认保存并迁移</button><p id="projectMigrationNotice" class="field-hint" role="status" aria-live="polite"></p><progress id="projectMigrationProgress" hidden></progress><button type="button" id="retryProjectMigration" class="button button-secondary" hidden>重试连接</button></div>`;
}
function migrationDraftProblem() {
  if (projectStorageSave || state.moveBusy || state.uploading || state.jobs.size || captureUI?.isBusy() || documentLinkBusy || state.trashBusy || state.exitBusy || state.aiCollaborationBusy || state.aiToolCallBusy || skillSourceState.busy || state.restoringDrafts) return '请先等待导入、截图或其他后台操作完成，再迁移项目。';
  for (const tab of state.tabs) {
    if (tab.loading || tab.saving || tab.propertiesSaving) return '请先等待文稿加载或保存完成，再迁移项目。';
    if (!markdownInputReady(tab)) return '请先完成正在输入的文字，再迁移项目。';
    if (tab.dirty || tab.propertiesDirty) return `请先关闭设置并保存「${tab.item.name}」的文稿与制作信息，再回来迁移。未保存内容已保留。`;
  }
  return '';
}
async function refreshMigratedProjects(ids) {
  const selected = new Set(state.selectedIds), projects = new Set(ids.map(String));
  try {
    await refreshProjects({preserveLocation:true});
    for (const tab of state.tabs.filter(tab => tab.source === 'file' && projects.has(String(tab.item.project_id)))) {
      const item = await api(`/api/items/${encodeURIComponent(tab.id)}`);
      const content = tab.content ? await api(`/api/content/${encodeURIComponent(tab.id)}`) : null;
      tab.item = item;
      if (content) {
        if (tab.dirty || tab.propertiesDirty) {
          // A late local edit must retain its old etag and conflict check.
          if (tab.content.etag !== content.etag) tab.conflict = true;
        } else {
          tab.content = {...tab.content,...content};
          // Migration may rewrite relative Markdown links. Keep clean editors in
          // sync, otherwise the next save could restore the obsolete paths.
          if (typeof content.content === 'string' && tab.draft !== content.content) {
            tab.draft = content.content; tab.markdownEditor?.setValue(tab.draft);
          }
        }
      }
    }
    if (state.section === 'assets') await loadItems();
  } finally { state.selectedIds = selected; updateSelection(); }
  renderWorkspace();
}
function bindProjectMigration(dialog, options) {
  const sequence = state.modalSequence, host = $('#projectMigration');
  const rows = $('#migrationProjects'), confirm = $('#confirmProjectMigration'), planHost = $('#projectMigrationPlan');
  const notice = $('#projectMigrationNotice'), progress = $('#projectMigrationProgress'), retry = $('#retryProjectMigration');
  let projects = [], selected = new Set(), plan = null, busy = false, running = false, polling = false, jobId = '', fingerprint = '', locked = new Map();
  const alive = () => dialog.open && sequence === state.modalSequence && $('#projectMigration') === host;
  const signature = () => JSON.stringify([options.root(),[...selected].sort()]);
  const message = (value,error=false) => { if (alive()) { notice.textContent=String(value || '');notice.classList.toggle('project-storage-error',error); } };
  const update = () => {
    if (!alive()) return;
    confirm.disabled=busy || running || !plan;
    options.update?.();
  };
  const invalidate = () => { if(running)return;plan=null;fingerprint='';if(alive()){planHost.hidden=true;planHost.innerHTML='';confirm.hidden=true;}update(); };
  const setSnapshot = snapshot => {
    if(!alive() || running)return;projects=Array.isArray(snapshot.existing_roots)?snapshot.existing_roots:[];
    selected = new Set(projects.map(project=>String(project.id)));
    rows.textContent=projects.length?`保存位置时将同步全部 ${projects.length} 个项目。先预览来源、目标和复制量，再确认。原目录保留作备份，外部引用保持原位置。`:'';
    invalidate();
  };
  const setRunning = value => {
    running=value;state.migrationBusy=value;state.modalBusy=value;
    if(value){locked=new Map($$('#dialogForm input,#dialogForm select,#dialogForm textarea,#dialogForm button,#closeDialog').map(node=>[node,node.disabled]));for(const node of locked.keys())node.disabled=true;}
    else {for(const [node,disabled] of locked)if(node.isConnected)node.disabled=disabled;locked.clear();}
    update();
  };
  const showPreview = async () => {
    if(busy || running || !alive() || !selected.size || !options.root())return;
    invalidate();busy=true;update();message('正在核对项目文件与目标位置…');const stamp=signature(),ids=[...selected];
    try {
      const result=await api('/api/project-storage/migration/preview',{method:'POST',body:{root:options.root(),project_ids:ids}});
      if(!alive() || signature()!==stamp)return;if(!result.token || !Array.isArray(result.projects))throw Error('迁移预览不完整，请重新预览。');
      plan={...result,ids};fingerprint=stamp;
      planHost.innerHTML=result.projects.map(project=>`<article><strong>${escapeHtml(project.name)}</strong><dl><dt>原位置</dt><dd>${escapeHtml(project.source_root)}</dd><dt>迁移到</dt><dd>${escapeHtml(project.target_root)}</dd></dl><p class="field-hint">${Number(project.files)||0} 个文件 · ${formatSize(project.bytes)} · ${Number(project.external_references)||0} 个外部引用保持原位置</p></article>`).join('')+`<p>本次复制 ${formatSize(result.total_bytes)}，核验完成后切换项目位置。原目录保留作备份。</p>`+(result.warnings||[]).map(value=>`<p class="field-hint">${escapeHtml(value)}</p>`).join('');
      planHost.hidden=false;confirm.hidden=false;message('请核对原位置和目标位置。确认后等待迁移完成，期间暂停编辑和导入。');
    }catch(error){message(error.message,true);}finally{busy=false;update();}
  };
  const followJob = async () => {
    if(polling || !running)return;polling=true;if(alive()){retry.hidden=true;retry.disabled=true;progress.removeAttribute('value');progress.hidden=false;}
    try {
      if(!jobId){const result=await api('/api/project-storage/migration',{method:'POST',body:{token:plan.token}});if(!result.job_id)throw Error('尚未取得迁移任务状态，请重试连接。');jobId=String(result.job_id);}
      while(running){
        let result;
        try {result=await api(`/api/project-storage/migration/jobs/${encodeURIComponent(jobId)}`);}
        catch(error){
          if(error.status!==404)throw error;
          const status=await api('/api/project-storage/migration/status');
          if(status.active_job_id){
            const activeId=String(status.active_job_id);
            if(activeId===jobId)throw Error('迁移仍在进行，任务详情暂时不可用，请重试连接。');
            jobId=activeId;message('后台仍有迁移任务，正在重新连接进度…');continue;
          }
          if(status.active_job_id!==null)throw Error('暂时无法确认后台迁移状态，请重试连接。');
          const ids=plan.ids;let refreshError='';
          try {await refreshMigratedProjects(ids);}catch(refreshFailure){refreshError=refreshFailure.message;}
          plan=null;jobId='';if(alive()){confirm.hidden=true;progress.hidden=true;planHost.hidden=true;}setRunning(false);
          try {await options.complete?.();}catch(refreshFailure){refreshError=refreshError || refreshFailure.message;}
          message(refreshError?`后台已重启，当前已无迁移任务；实际位置刷新未完成，请重新打开设置核对。${refreshError}`:'后台已重启，已重新读取实际项目位置，请核对；未完成可重新预览迁移。',true);return;
        }
        if(alive()){message(result.message || '正在迁移项目，请保持映序运行。');const total=Number(result.total)||0;if(total>0){progress.max=total;progress.value=Math.min(total,Number(result.completed)||0);}else progress.removeAttribute('value');}
        if(result.state==='done' || result.state==='error'){
          const ids=plan.ids;plan=null;jobId='';if(alive()){confirm.hidden=true;progress.hidden=true;}
          if(result.state==='done'){
            try {await refreshMigratedProjects(ids);message('迁移完成，项目已切换到新位置。原目录保留作备份，外部引用保持原位置。');}
            catch(error){message(`迁移已完成，但界面刷新未完成。请重新打开映序查看新位置。${error.message}`,true);}
          }else message(result.error || result.message || '迁移未完成，请核对错误后重新预览。原文件保留。',true);
          setRunning(false);if(result.state==='done'){try{await options.complete?.();}catch(error){message(`迁移已完成，请重新打开设置查看新位置。${error.message}`,true);}}return;
        }
        if(!['running','queued'].includes(result.state))throw Error('迁移状态暂时无法确认，请重试连接。');
        await new Promise(resolve=>setTimeout(resolve,1000));
      }
    }catch(error){
      // A rejected start never created a worker; a lost response is uncertain.
      // Neither state should look like an actively copying progress animation.
      if(alive())progress.hidden=true;
      if(!jobId && error.status>=400 && error.status<500){plan=null;if(alive()){confirm.hidden=true;retry.hidden=true;}setRunning(false);message(`迁移尚未开始。${error.message}`,true);}
      else {message(`暂时无法确认迁移进度，保持暂停编辑。${error.message}`,true);if(alive()){retry.hidden=false;retry.disabled=false;}}
    }finally{polling=false;}
  };
  const start = async () => {
    if(busy || running || !alive() || !plan)return;
    if(fingerprint!==signature()){invalidate();message('选择或目标位置已改变，请重新预览。',true);return;}
    const problem=migrationDraftProblem();if(problem){message(problem,true);return;}
    setRunning(true);message('正在启动迁移…');await followJob();
  };
  confirm.addEventListener('click',start);retry.addEventListener('click',followJob);
  return {setSnapshot,invalidate,preview:showPreview,start,retry:followJob,isBusy:()=>busy || running,hasProjects:()=>projects.length>0};
}
function projectStorageSettingsHtml() {
  return `<section class="settings-section project-storage" id="projectStorageSection"><h3>项目存放位置</h3><p class="field-hint">新建项目将按“项目分类 / 项目 / 文本等分类”保存到所选位置。</p><dl class="project-storage-current"><dt>当前位置</dt><dd id="projectStorageCurrent">正在读取…</dd></dl><div class="field"><label for="projectStoragePath">新的存放文件夹</label><div class="project-storage-picker"><input id="projectStoragePath" type="text" spellcheck="false" autocomplete="off" placeholder="选择文件夹，或输入完整路径" aria-describedby="projectStoragePreview" disabled><button id="chooseProjectStorage" type="button" class="button button-secondary" disabled>${icon('folder')}选择文件夹</button></div></div><p class="project-storage-preview field-hint" id="projectStoragePreview"></p><p class="field-hint">更改位置时会将已有项目复制到新文件夹，核验成功后统一切换；以后新建的项目也使用新位置。原目录保留作备份，外部引用保持原位置。分类改名或重新归类本身不会移动磁盘目录。</p><div class="settings-buttons"><button id="saveProjectStorage" type="button" class="button button-secondary" disabled>保存存放位置</button><button id="retryProjectStorage" type="button" class="button button-ghost" hidden>重新读取</button></div><p id="projectStorageNotice" class="field-hint" role="status" aria-live="polite"></p>${projectMigrationHtml()}</section>`;
}
function bindProjectStorageSettings(dialog) {
  const sequence = state.modalSequence, host = $('#projectStorageSection');
  const input = $('#projectStoragePath'), choose = $('#chooseProjectStorage'), save = $('#saveProjectStorage');
  const retry = $('#retryProjectStorage'), current = $('#projectStorageCurrent'), preview = $('#projectStoragePreview'), notice = $('#projectStorageNotice');
  const alive = () => dialog.open && sequence === state.modalSequence && $('#projectStorageSection') === host;
  const picker = Boolean(state.bootstrap?.capabilities?.native_picker);
  let busy = false, loaded = false, root = '', migration = null;
  const showNotice = (message,error = false) => { if (alive()) { notice.textContent = message; notice.classList.toggle('project-storage-error',error); } };
  const update = () => {
    if (!alive()) return;
    const value = input.value.trim(), blocked = busy || migration?.isBusy(); input.disabled = blocked || !loaded; choose.disabled = blocked || !loaded || !picker;
    save.disabled = blocked || !loaded || !value || value === root; save.textContent=migration?.hasProjects()?'保存并迁移':'保存存放位置'; retry.disabled = blocked;
    preview.textContent = value ? `新项目目录示例：${value.replace(/[\\/]+$/,'')}${value.includes('\\') ? '\\' : '/'}项目分类 / 项目名称 / 文本等分类` : '请选择新项目的存放文件夹。';
  };
  const accept = result => { root = String(result.root || ''); current.textContent = root || '尚未设置'; input.value = root; loaded = true; state.bootstrap.project_root = root; };
  const load = async () => {
    if (busy || !alive()) return; busy = true; update(); showNotice('正在读取项目存放位置…');
    try {
      if (projectStorageSave) await projectStorageSave.catch(() => {});
      if (!alive()) return;
      const result = await api('/api/project-storage'); if (!alive()) return;
      accept(result); migration?.setSnapshot(result); retry.hidden = result.available !== false;
      showNotice(result.available === false ? String(result.error || '当前项目存放位置不可用。请连接对应磁盘后重新读取，或选择其他文件夹。') : picker ? '' : '当前环境不能打开文件夹选择窗口，可直接填写完整路径。',result.available === false);
    } catch(error) { if (alive()) { retry.hidden = false; showNotice(error.message,true); } }
    finally { busy = false; update(); }
  };
  const pick = async () => {
    if (busy || migration?.isBusy() || !loaded || !picker || !alive()) return; busy = true; update(); showNotice('请选择项目存放文件夹…');
    try { const result = await api('/api/pick',{method:'POST',body:{kind:'folder'}}); if (!alive()) return; if (result.paths?.length) { input.value = String(result.paths[0]); migration?.invalidate(); } showNotice(result.paths?.length ? '核对位置后，点击保存按钮继续。' : '已取消选择，存放位置未改变。'); }
    catch(error) { showNotice(error.message,true); }
    finally { busy = false; update(); }
  };
  const apply = async () => {
    if (busy || migration?.isBusy() || !loaded || projectStorageSave || !alive()) return;
    const target = input.value.trim(); if (!target || target === root) return;
    if (migration?.hasProjects()) { showNotice(''); await migration.preview(); return; }
    busy = true; update(); showNotice('正在保存项目存放位置…');
    const pending = api('/api/project-storage',{method:'POST',body:{root:target}}); projectStorageSave = pending;
    try {
      const result = await pending; state.bootstrap.project_root = result.root;
      if (alive()) { accept(result); migration?.setSnapshot(result); retry.hidden = true; showNotice('已保存。以后新建的项目将存放在这里。'); }
    } catch(error) { showNotice(error.message,true); }
    finally { if (projectStorageSave === pending) projectStorageSave = null; busy = false; update(); }
  };
  migration = bindProjectMigration(dialog,{root:()=>input.value.trim() || root,update,complete:load});
  input.addEventListener('input',() => { migration.invalidate(); showNotice(''); update(); });
  input.addEventListener('keydown',event => { if (event.key === 'Enter') { event.preventDefault(); save.focus(); } });
  choose.addEventListener('click',pick); save.addEventListener('click',apply); retry.addEventListener('click',load);
  return {ready:load(),load,pick,apply};
}

function updateSettingsHtml() {
  if (!state.bootstrap?.capabilities?.manual_update_check) return '';
  if(state.bootstrap?.capabilities?.automatic_updates) { const settings=state.bootstrap.settings || {};return `<h4>软件内更新</h4><label class="setting-row"><span><strong>自动检查更新</strong><small>工作台打开后在后台检查，成功检查每天一次，失败按退避重试；不阻塞启动。</small></span><input type="checkbox" name="automatic_update_check" ${settings.automatic_update_check!==false?'checked':''}></label>${incrementalUpdateHost()?`<label class="setting-row"><span><strong>自动下载小补丁</strong><small>只下载不超过 50 MiB 的变化文件；更大更新先确认，不自动退出或安装。</small></span><input type="checkbox" name="automatic_update_download" ${settings.automatic_update_download!==false?'checked':''}></label>`:''}<div class="settings-buttons"><button type="button" class="button button-secondary" data-action="check-update">${icon('refresh')}立即检查更新</button></div><p class="field-hint">${incrementalUpdateHost()?'下载完成后可在这里保存文稿并退出安装，无需手动下载完整包。':'此平台可自动发现新版本；自动安装仍需兼容桌面宿主。'}</p><div id="updateCheckResult" role="status" aria-live="polite"></div>`; }
  return `<h4>手动更新</h4><div class="settings-buttons"><button type="button" class="button button-secondary" data-action="check-update">${icon('refresh')}检查更新</button></div><p class="field-hint">${incrementalUpdateHost() ? '点击检查后核对版本和变化文件，确认下载量后再下载；复用本机未变化的文件。不会自动下载或安装。' : '仅点击时连接 GitHub，检查当前平台的发布包；此窗口请使用完整包更新。不会自动下载或安装。'}</p><div id="updateCheckResult" role="status" aria-live="polite"></div>`;
}
function incrementalUpdateHost() { return !window.yingxuMac && !!window.yingxuDesktopIncrementalUpdate && typeof window.chrome?.webview?.postMessage === 'function'; }
function updateReleaseTag(value) { return /^yingxu-v\d{1,4}\.\d{1,4}\.\d{1,4}(?:-mac\.\d{1,4})?$/.test(String(value || '')) ? String(value) : ''; }
function updateReleaseHtml(info={}) {
  const match = /^https:\/\/github\.com\/NOXEVYR\/yingxu\/releases\/tag\/(yingxu-v\d{1,4}\.\d{1,4}\.\d{1,4}(?:-mac\.\d{1,4})?)$/.exec(String(info.release_url || ''));
  const tag = match ? match[1] : updateReleaseTag(info.tag) || updateReleaseTag(`yingxu-v${info.latest_version || ''}`);
  const url = `https://github.com/NOXEVYR/yingxu/releases${tag ? '/tag/' + tag : ''}`;
  return `${tag ? `<div class="settings-buttons"><button type="button" class="button button-secondary" data-action="open-update" data-tag="${escapeHtml(tag)}">${icon('open')}查看发布说明与完整包</button></div>` : ''}<p class="field-hint">发布页地址（可复制到浏览器）</p><input aria-label="发布页地址" readonly value="${escapeHtml(url)}"><p class="field-hint">完整包更新：先保存文稿并完整退出映序，再按发布说明替换程序；原项目和应用数据保留。</p>`;
}
function updateLastInstallHtml(receipt) {
  const labels = {installed:'已安装',rolled_back:'未安装成功，已回退旧版',recovery_required:'未完成，需要恢复',failed:'安装失败',cancelled:'已取消'};
  if (!receipt || !Object.prototype.hasOwnProperty.call(labels,receipt.state)) return '';
  return `<p><strong>上次安装：${labels[receipt.state]}${receipt.version ? ' · ' + escapeHtml(String(receipt.version)) : ''}</strong></p>${receipt.message ? `<p class="field-hint">${escapeHtml(String(receipt.message))}</p>` : ''}${receipt.restarted === false ? '<p class="field-hint">上次自动重启未完成，需要时请手动打开映序；若提示需要恢复，请按启动时的恢复指引处理。</p>' : ''}`;
}
function automaticUpdateStatusHtml(info) {
  if (!info || typeof info !== 'object') return '';
  const labels={idle:'等待后台检查',disabled:'自动检查已关闭',checking:'正在后台检查',planning:'正在核对变化文件',downloading:'正在后台下载',available:'发现可用更新',ready:'补丁已准备好',current:'后台检查完成',manual_required:'需要在此确认',error:'后台更新未完成'};
  if (!Object.prototype.hasOwnProperty.call(labels,info.state)) return '';
  const time=value=>Number.isSafeInteger(value) && value>0 && value<8640000000000 ? new Date(value*1000).toLocaleString() : '';
  const attempted=time(info.last_attempt), retry=info.state==='error'?time(info.next_attempt):'';
  return `<div class="field-hint" role="status"><strong>自动更新：${labels[info.state]}</strong>${attempted?`<p>上次检查：${escapeHtml(attempted)}</p>`:''}${info.message?`<p>${escapeHtml(String(info.message))}</p>`:''}${retry?`<p>下次自动重试：${escapeHtml(retry)}；也可点击“立即检查更新”。</p>`:''}</div>`;
}
let incrementalUpdateUI = null;
function bindIncrementalUpdate(dialog) {
  incrementalUpdateUI?.dispose();
  const host = $('#updateCheckResult'), sequence = state.modalSequence;
  if (!host || !incrementalUpdateHost()) { incrementalUpdateUI = null; return null; }
  let disposed = false, timer = null, busy = false, revision = 0, info = {state:'idle'}, lastInstall = null, cachePreview = null, cacheMessage = '';
  const current = () => !disposed && dialog.open && state.modalSequence === sequence && $('#updateCheckResult') === host;
  const stop = () => { if (timer !== null) clearTimeout(timer); timer = null; };
  const closed = () => { if (!dialog.open || sequence !== state.modalSequence) dispose(); };
  const dispose = () => { disposed = true; revision++; stop(); dialog.removeEventListener?.('close',closed); };
  const amount = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const render = () => {
    if (!current()) return;
    const phase = info.state, labels = {idle:'点击“检查更新”核对版本和变化文件。',planning:'正在核对版本与变化文件…',planned:'更新差异已核对，请确认下载量。',downloading:'正在下载变化文件…',ready:'更新文件已下载并验证，可以安装。',current:'当前已是最新版本。',manual_required:'发布构建需手动核对。',error:'更新未完成。'};
    const total = amount(info.total_download_bytes), received = amount(info.download_bytes);
    const planned = ['planned','downloading','ready'].includes(phase);
    const validPlan = /^[a-f0-9]{32}$/.test(String(info.plan_id || ''));
    let body = updateLastInstallHtml(lastInstall) + automaticUpdateStatusHtml(info.automatic) + `<p><strong>${labels[phase] || labels.error}</strong></p>`;
    if (info.current_version || info.latest_version) body += `<p class="field-hint">当前 ${escapeHtml(info.current_version || '未知')}${info.current_build ? ' · ' + escapeHtml(String(info.current_build)) : ''} · 最新 ${escapeHtml(info.latest_version || '待检查')}${info.latest_build ? ' · ' + escapeHtml(String(info.latest_build)) : ''}</p>`;
    if (info.update_kind === 'build' && planned) body += '<p class="field-hint">这是同一版本的新修补构建，仅更新下方核对出的变化文件。</p>';
    if (info.message) body += `<p class="field-hint">${escapeHtml(String(info.message))}</p>`;
    if (planned) body += `<p>需下载 <strong>${formatSize(total)}</strong>（${total.toLocaleString()} 字节） · 变化 ${amount(info.changed_files)} 个文件 · 复用 ${amount(info.reused_files)} 个文件 · 移除 ${amount(info.removed_files)} 个旧程序文件</p><p class="field-hint">此下载量为变化文件的压缩数据，不含少量网络协议开销；不会下载完整包或改动项目文稿。</p>`;
    if (phase === 'downloading') body += `<p>已下载 ${formatSize(received)} / ${formatSize(total)}</p><progress aria-label="更新下载进度" max="${Math.max(total,1)}" value="${Math.min(received,total)}"></progress>`;
    if (phase === 'planned' && validPlan) body += '<div class="settings-buttons"><button type="button" class="button button-primary" data-action="download-update">确认下载更新</button></div>';
    if (phase === 'ready' && validPlan && info.can_install === true && incrementalUpdateHost()) body += '<div class="settings-buttons"><button type="button" class="button button-primary" data-action="install-update">保存文稿并退出安装</button></div><p class="field-hint">安装前会检查未保存文稿，可保存、放弃或取消退出。需要保留本页设置改动时，请先点击“保存设置”，再回到此处安装。</p>';
    if (phase === 'error') body += `<div class="settings-buttons">${validPlan?'<button type="button" class="button button-primary" data-action="download-update">重试下载变化文件</button>':''}<button type="button" class="button button-secondary" data-action="refresh-update">重新读取更新状态</button></div>`;
    body += `<div class="settings-buttons"><button type="button" class="button button-secondary" data-action="preview-update-cache" ${busy?'disabled':''}>预览旧补丁缓存</button>${cachePreview && cachePreview.cleanable_plans>0?`<button type="button" class="button button-secondary" data-action="clean-update-cache" ${busy?'disabled':''}>确认整理 ${cachePreview.cleanable_plans} 份旧缓存（${formatSize(cachePreview.cleanable_bytes)}）</button>`:''}</div>${cacheMessage?`<p class="field-hint">${escapeHtml(cacheMessage)}</p>`:''}`;
    host.innerHTML = body + updateReleaseHtml(info);
    const check = dialog.querySelector?.('[data-action="check-update"]');
    if (check) check.disabled = busy || ['planning','downloading'].includes(phase);
  };
  const scheduleStatus = () => {
    stop();
    const background = info.automatic;
    const backgroundBusy = background && (background.running || ['checking','planning','downloading'].includes(background.state) || background.scheduled && background.automatic_check_enabled && background.last_attempt===0);
    if (['planning','downloading'].includes(info.state) || backgroundBusy) timer = setTimeout(() => { timer = null; if (current()) request('/api/updates/status'); else dispose(); },['planning','downloading'].includes(info.state)?1000:5000);
  };
  const accept = value => {
    if (!value || !['idle','planning','planned','downloading','ready','error','current','manual_required'].includes(value.state)) throw new Error('更新状态无法识别，请使用发布页或稍后重试。');
    if (['planned','downloading','ready'].includes(value.state) && !['total_download_bytes','download_bytes','changed_files','reused_files','removed_files'].every(key => Number.isSafeInteger(value[key]) && value[key] >= 0)) throw new Error('更新下载量或文件清单不完整，请重新检查后再下载。');
    if (Object.prototype.hasOwnProperty.call(value,'last_install')) lastInstall = value.last_install;
    info = {...value}; render();
    scheduleStatus();
  };
  const request = async (url,options) => {
    if (!current() || busy) return;
    stop(); busy = true; const token = ++revision; render();
    try { const value = await api(url,options); if (current() && token === revision) accept(value); }
    catch(error) { if (current() && token === revision) { info = {...info,state:'error',can_install:false,message:String(error.message || '未能连接更新服务。')}; render(); } }
    finally { busy = false; if (current() && token === revision) render(); }
  };
  const action = async name => {
    if (!current() || busy) return;
    if (['preview-update-cache','clean-update-cache'].includes(name)) {
      if(name==='clean-update-cache' && !cachePreview)return;
      stop();busy=true;const token=++revision;render();
      try {
        const result=await api(name==='preview-update-cache'?'/api/updates/cache':'/api/updates/cache/clean',name==='preview-update-cache'?undefined:{method:'POST',body:{preview_id:cachePreview.preview_id}});
        if(!current() || token!==revision)return;
        cachePreview=null;
        if(name==='preview-update-cache') {
          if(!/^[a-f0-9]{32}$/.test(String(result.preview_id || '')) || !['cleanable_plans','cleanable_bytes','retained_plans'].every(key=>Number.isSafeInteger(result[key]) && result[key]>=0))throw Error('缓存预览信息不完整，请重试。');
          cachePreview=result;cacheMessage=`可整理 ${result.cleanable_plans} 份旧缓存，保留 ${result.retained_plans} 份当前、未完成或未知缓存。${result.message || ''}`;
        } else cacheMessage=result.message || '旧下载缓存已整理。';
      } catch(error) {if(current() && token===revision){cachePreview=null;cacheMessage=`未完成整理：${error.message}`;}}
      finally {busy=false;if(current() && token===revision){render();scheduleStatus();}}
      return;
    }
    if (name === 'check-update') { if (['planning','downloading'].includes(info.state)) return; info = {state:'planning'}; return request('/api/updates/plan',{method:'POST',body:{}}); }
    if (name === 'refresh-update') return request('/api/updates/status');
    if (name === 'download-update' && ['planned','error'].includes(info.state) && /^[a-f0-9]{32}$/.test(String(info.plan_id || ''))) return request('/api/updates/download',{method:'POST',body:{plan_id:info.plan_id}});
    if (name === 'install-update' && info.state === 'ready' && info.can_install === true && /^[a-f0-9]{32}$/.test(String(info.plan_id || '')) && incrementalUpdateHost()) {
      if (state.modalBusy || captureHotkeyUI?.isRecording()) { toast('请先完成当前设置操作或取消快捷键录入。','info'); return; }
      const planId = info.plan_id; dispose(); dialog.close();
      try { window.chrome.webview.postMessage({action:'install-update',planId}); }
      catch(error) { toast(`未能请求安装：${error.message}。可重新打开设置重试。`,'error'); }
    }
  };
  dialog.addEventListener('close',closed);
  const ui = {action,dispose,current,ready:null}; incrementalUpdateUI = ui;
  ui.ready = request('/api/updates/status'); return ui;
}
async function updateSettingsAction(action,target) {
  const result = $('#updateCheckResult'), dialog = $('#appDialog'), sequence = state.modalSequence;
  if (!result || !dialog?.open || target.disabled) return;
  if (action !== 'open-update' && incrementalUpdateHost()) {
    const ui = incrementalUpdateUI?.current() ? incrementalUpdateUI : bindIncrementalUpdate(dialog);
    if (ui) { await ui.ready; return ui.action(action); }
  }
  if (!['check-update','open-update'].includes(action)) return;
  const current = () => dialog.open && state.modalSequence === sequence && $('#updateCheckResult') === result;
  target.disabled = true;
  if (action === 'check-update') result.textContent = '正在检查更新…';
  try {
    if (action === 'open-update') {
      await api('/api/updates/open',{method:'POST',body:{tag:target.dataset.tag}});
      if (current()) toast('已请求系统浏览器打开发布页。','info');
      return;
    }
    const info = await api('/api/updates/check',{method:'POST',body:{}});
    if (!current()) return;
    const message = info.update_kind === 'manual' ? (info.message || '发布构建无法安全比较，请手动核对。') : info.update_available ? `${info.update_kind === 'build' ? '发现修补构建' : '发现新版本'} ${info.latest_version}` : `当前版本 ${info.current_version} 暂无可用更新`;
    result.innerHTML = `<p><strong>${escapeHtml(message)}</strong></p><p class="field-hint">${escapeHtml(info.channel)} · 当前 ${escapeHtml(info.current_version)}${info.current_build ? ' · ' + escapeHtml(String(info.current_build)) : ''} · 已发布 ${escapeHtml(info.latest_version)}${info.latest_build ? ' · ' + escapeHtml(String(info.latest_build)) : ''}</p>${updateReleaseHtml(info)}`;
  } catch(error) {
    if (current()) {
      if (action === 'check-update') { result.textContent = `未能检查更新：${error.message}`; result.innerHTML = `<p>${escapeHtml(result.textContent)}</p>${updateReleaseHtml()}`; }
      else toast(error.message,'error');
    }
  } finally { if (current()) target.disabled = false; }
}

let captureHotkeyUI = null;
async function settingsDialog() {
  if ($('#appDialog').open || groupsIsOpen() || globalSearchIsOpen()) { toast('请先完成或关闭当前对话框。','info'); return; }
  captureHotkeyUI?.dispose();captureHotkeyUI=null;
  maintenancePreview=null;maintenanceRevision++;
  const settings = await api('/api/settings'); state.bootstrap.settings = settings;
  const toggle = (key,title,description) => `<label class="setting-row"><span><strong>${title}</strong><small>${description}</small></span><input type="checkbox" name="${key}" ${settings[key] ? 'checked' : ''}></label>`;
  const mac = Boolean(window.yingxuMac);
  const desktop = !mac && Boolean(window.chrome?.webview?.postMessage);
  showDialog({title:'设置',subtitle:'按自己的习惯使用映序。设置保存在本机，重开后仍有效。',wide:true,submit:'保存设置',body:`<div class="settings-section"><h3>关于映序</h3><p id="applicationVersion">版本 ${escapeHtml(state.bootstrap?.version || '未知')}${state.bootstrap?.build_revision ? ' · ' + escapeHtml(state.bootstrap.build_revision) : ''} · ${mac ? 'macOS 试用版 0.4.43-mac.1' : 'Windows 版'}</p><p class="field-hint">界面版本 0.4.45 · ${escapeHtml(state.bootstrap?.version === '0.4.45' ? '界面与后台版本一致' : '后台版本与界面不同，请完整退出后重新打开')}</p>${updateSettingsHtml()}</div>${state.bootstrap?.capabilities?.project_storage ? projectStorageSettingsHtml() : ''}${state.bootstrap?.capabilities?.maintenance ? maintenanceSettingsHtml() : ''}<div class="settings-section"><h3>删除与恢复</h3>${toggle('confirm_delete','移入映序回收站前确认','项目、文件、文件夹和 SKILL 的删除提示。')}${toggle('confirm_trash_delete','清理回收站前确认',`关闭后点击删除会直接移入 ${systemTrashName()}；遇到无法处理的条目仍会说明原因。`)}</div><div class="settings-section"><h3>窗口与播放</h3>${mac ? '<p class="field-hint">关闭窗口会检查未保存文稿并退出映序。</p>' : toggle('close_to_tray','关闭窗口时保留在托盘','双击任务栏右下角的映序图标重新打开；右键菜单可退出。')}${toggle('autoplay_media','打开音视频时自动播放','默认关闭；部分媒体仍可能需要点击播放。')}</div><div class="settings-section"><h3>外观</h3><div class="field"><label for="settingAppearance">界面配色</label><select id="settingAppearance" name="appearance_theme">${optionHtml([{key:'swiss',label:'黑白（默认）'},{key:'graphite',label:'石墨银灰'},{key:'paper',label:'暖纸书卷'},{key:'pine',label:'雾白松绿'},{key:'ocean',label:'雾蓝海盐'},{key:'plum',label:'浅灰梅紫'}],settings.appearance_theme || 'swiss')}</select><p class="field-hint">使用系统已有字体。工具区与正文分别排版，文稿原有内容和格式保持不变。</p></div></div><div class="settings-section"><h3>工作台</h3><div class="field"><label for="settingWorkspaceLayout">映序模式</label><select id="settingWorkspaceLayout" name="workspace_layout">${optionHtml([{key:'focus',label:'聚焦工作台（随页面切换导航）'},{key:'classic',label:'原工作台（固定创作资源导航）'}],settings.workspace_layout || 'focus')}</select><p class="field-hint">右上角工作空间菜单也可切换；已打开的文稿和草稿保持。</p></div><div class="fields-two"><div class="field"><label for="settingView">启动时的视图</label><select id="settingView" name="default_view">${optionHtml([{key:'grid',label:'画廊'},{key:'list',label:'列表'},{key:'board',label:'分镜看板'}],settings.default_view)}</select></div><div class="field"><label for="settingSort">启动时的排序</label><select id="settingSort" name="default_sort">${optionHtml([{key:'updated',label:'最近更新'},{key:'name',label:'文件名称'},{key:'order',label:'分镜顺序'}],settings.default_sort)}</select></div></div><p class="field-hint">${mac ? '⌘' : 'Ctrl+'}F：在文档中查找正文，在资源区查找当前范围。${mac ? '⌘' : 'Ctrl+'}K：全局搜索。${mac ? '⌘' : 'Ctrl+'}S：保存。</p></div>${mac ? '<p class="field-hint">截图、菜单栏常驻和系统打开方式关联暂未提供；可使用左侧“打开本地文件”。</p>' : `<div class="settings-section"><h3>截图</h3>${toggle('capture_enabled','后台截图快捷键','映序留在托盘时也可使用；只在按下快捷键时截取鼠标所在屏幕。')}<div class="field"><label for="captureMode">截图方式</label><select id="captureMode" name="capture_mode">${optionHtml([{key:'annotate',label:'标注后确认（默认）'},{key:'quick',label:'快速完成'}],settings.capture_mode || 'annotate')}</select><p class="field-hint">标注模式在选区后停留，可使用画笔、箭头、矩形和撤销，确认才复制与保存；快速模式在框选松开后立即完成。Esc 取消。</p></div><div class="field"><label for="captureHotkeyButton">截图快捷键</label><input type="hidden" id="captureHotkey" name="capture_hotkey" value="${escapeHtml(settings.capture_hotkey || defaultSettings.capture_hotkey)}"><button type="button" id="captureHotkeyButton" class="button button-secondary hotkey-recorder" aria-pressed="false" aria-describedby="captureHotkeyStatus captureHotkeyHint">${escapeHtml((settings.capture_hotkey || defaultSettings.capture_hotkey).replace(/\+/g," + "))}</button><p id="captureHotkeyStatus" class="field-hint hotkey-status" role="status" aria-live="polite">点击上方按钮，再按新的快捷键组合。</p><p id="captureHotkeyHint" class="field-hint">点击录入，Esc 取消；修改后请点击“保存设置”。默认 Ctrl+Alt+Shift+S。使用至少两个 Ctrl/Alt/Shift，加大写字母、数字或 F1–F24（F12 除外）；占用时会提示。截图保存到项目“记录”分类，并插入当前可编辑 Markdown 草稿；同时复制图片到剪贴板。</p></div></div><div class="settings-section"><h3>Windows 打开方式</h3><p class="field-hint">把映序添加到文件的“打开方式”候选。支持文稿原路径编辑保存，图片、音频与视频按类型预览。</p><div class="settings-buttons"><button type="button" class="button button-secondary" data-action="register-open-with" ${desktop ? '' : 'disabled'}>添加映序到打开方式</button><button type="button" class="button button-ghost" data-action="unregister-open-with" ${desktop ? '' : 'disabled'}>移除候选</button></div>${desktop ? '' : '<p class="field-hint">此项及托盘功能请在映序桌面窗口中使用。</p>'}</div>`}`,onSubmit:async form => {
    if (captureHotkeyUI?.isRecording()) throw new Error('请先完成快捷键录入，或按 Esc 取消录入。');
    const values = new FormData(form); const patch = {};
    for (const key of (mac ? ['confirm_delete','confirm_trash_delete','autoplay_media'] : ['confirm_delete','confirm_trash_delete','close_to_tray','autoplay_media','capture_enabled'])) patch[key] = values.has(key);
    for (const key of (mac ? ['default_view','default_sort'] : ['default_view','default_sort','capture_hotkey','capture_mode'])) patch[key] = values.get(key);
    if(state.bootstrap?.capabilities?.automatic_updates){patch.automatic_update_check=values.has('automatic_update_check');if(incrementalUpdateHost())patch.automatic_update_download=values.has('automatic_update_download');}
    patch.appearance_theme = values.get('appearance_theme') || preference('appearance_theme');
    patch.workspace_layout = values.get('workspace_layout') || preference('workspace_layout');
    const saved = await api('/api/settings',{method:'PATCH',body:patch}); state.bootstrap.settings = saved; applyAppearance();
    state.view = saved.default_view; state.sort = saved.default_sort; $('#sortFilter').value = state.sort; storage.set('yingxu:view',state.view);
    captureHotkeyUI?.saved(saved);
    window.chrome?.webview?.postMessage({action:'settings-changed'});
    configureSection(); renderNavigation(); if (state.section === 'skills') renderSkills(); if (state.section === 'assets') await loadItems(); toast('设置已保存。');
    if (captureHotkeyUI && (saved.capture_hotkey !== settings.capture_hotkey || saved.capture_enabled !== settings.capture_enabled)) { settings.capture_hotkey=saved.capture_hotkey;settings.capture_enabled=saved.capture_enabled;return false; }
  }});
  if (state.bootstrap?.capabilities?.project_storage) bindProjectStorageSettings($('#appDialog'));
  if (incrementalUpdateHost() && $('#updateCheckResult')) bindIncrementalUpdate($('#appDialog'));
  if (!mac && window.YingXuHotkeyRecorder) {
    captureHotkeyUI=window.YingXuHotkeyRecorder.install({dialog:$('#appDialog'),input:$('#captureHotkey'),button:$('#captureHotkeyButton'),status:$('#captureHotkeyStatus'),enabled:$('[name="capture_enabled"]'),native:desktop && !!window.yingxuCaptureHotkeyRecorder,send:message=>window.chrome?.webview?.postMessage(message)});
    if (desktop && window.yingxuCaptureHotkeyRecorder) window.chrome.webview.postMessage({action:'capture-hotkey-status'});
  }
  for(const selector of ['#maintenanceCache','#maintenanceVersions','#maintenanceKeep','#maintenanceDays'])$(selector)?.addEventListener('input',invalidateMaintenancePreview);
}
async function openExternal(id, {workspace = false} = {}) {
  if (!/^[a-f0-9]{32}$/.test(String(id))) throw new Error('本地文件预览标识无效。');
  if (!await guardProperties()) return;
  const key = `external:${id}`; let tab = state.tabs.find(value => value.key === key);
  if (tab) { if(workspace){tab.documentOnly=false;tab.showLibrary=true;} state.activeKey = key; renderWorkspace(); return; }
  tab = {key,id,source:'external',item:{id,name:'正在打开本地文件…',kind:'file'},loading:true,dirty:false,mode:'preview'};
  state.tabs.push(tab); state.activeKey = key; renderWorkspace();
  try {
    const detail = await api(`/api/external/${encodeURIComponent(id)}`); if (!tabStillOpen(tab)) return; tab.item = {...detail}; delete tab.item.content;
    tab.content = ['markdown','text','docx','svg','html','excalidraw','xmind'].includes(detail.kind) ? detail.content : null; if (tab.content) { tab.draft = String(tab.content.content ?? ''); await ensureMarkdownLoaded(tab.item.kind); if (!tabStillOpen(tab)) return; tab.paragraphs = (tab.content.paragraphs || []).map(value => ({...value})); tab.mode = tab.item.kind === 'docx' ? 'preview' : tab.content.editable ? (canUseMarkdownEditor(tab) ? 'live' : 'edit') : 'preview'; }
    applyDraft(tab);tab.documentOnly=!workspace && readingDocument(tab);if(workspace)tab.showLibrary=true;
    tab.detailReady = true; tab.loading = false;
  } catch(error) { if (!tabStillOpen(tab)) return; tab.loading = false; tab.error = error.message; report(error); }
  if (state.activeKey === key) renderWorkspace(); else renderTabs();
}
async function handleDesktopMessage(data) {
  if(data?.action==='quick-video-request'){nativeQuickRequest(data);return;}
  if(data?.action==='quick-video-result'){nativeQuickResult(data);return;}
  if(data?.action==='quick-video-return'){await restoreQuickVideoToWorkspace(data.source,data.id,data.playback);return;}
  if (data?.action === 'capture-hotkey-status') { captureHotkeyUI?.handle(data); return; }
  if (data?.action === 'pause-media') { productionUI?.currentVideo?.()?.player.pause();stopPreviewMedia(false,true); return; }
  if (['capture-context-request','capture-result'].includes(data?.action)) { await captureController()?.handle(data); return; }
  if (data?.action === 'open-settings') return settingsDialog();
  if (data?.action === 'desktop-notice') return toast(String(data.message || '操作已完成。'),data.error ? 'error' : 'info',6500);
  if (data?.action === 'external-open') return queueExternalFiles(Array.isArray(data.entries) ? data.entries : [],data.workspace===true,data.playback);
  if (data?.action === 'prepare-exit') {
    let allow = false;
    if(productionUI&&!await productionUI.beforeLeave()){window.chrome?.webview?.postMessage({action:'exit-response',requestId:data.requestId,allow:false});return;}
    try { if (!$('#appDialog').open && !globalSearchIsOpen() && !groupsIsOpen() && !captureUI?.isBusy() && !documentLinkBusy && !state.aiCollaborationBusy && !state.aiToolCallBusy && !state.globalOpening && !state.modalBusy && !state.trashBusy && !state.moveBusy && !state.uploading && !state.exitBusy && !skillSourceState.busy) { state.exitBusy = true; if(state.bootstrap?.capabilities?.ai_tool_calls){const calls=await api('/api/ai-calls/status');if(typeof calls?.local_busy!=='boolean' || !Number.isInteger(calls.local_queued) || calls.local_queued<0){toast('暂时无法核对工具请求，请稍后重试退出。','info');return;}if(calls.local_busy || calls.local_queued){toast('工具请求仍在提交或核对，请稍后退出。','info');return;}} allow = await prepareTabs([...state.tabs],{exiting:true}); allow = allow && !state.tabs.some(tab => !markdownInputReady(tab) || tab.dirty || tab.propertiesDirty || tab.saving || tab.propertiesSaving || tab.videoReviewDirty || tab.videoReviewSaving); persistDrafts(true); } }
    catch(error) { report(error); }
    finally { state.exitBusy = false; window.chrome?.webview?.postMessage({action:'exit-response',requestId:data.requestId,allow}); }
    if (!allow) toast('退出已取消，请先完成当前操作或保存文稿。','info');
  }
}
async function queueExternalFiles(entries, workspace = false, playback = null) {
  state.externalQueue ||= [];
  if (state.externalQueue.length + entries.length > 256) { toast('等待打开的文件过多，请先处理当前窗口。','error'); return; }
  state.externalQueue.push(...entries.slice(0,32).map((entry,index) => ({id:entry.id,workspace,playback:index===0?playback:null})));
  if (state.externalDraining) return state.externalDraining;
  state.externalDraining = (async () => {
    while (state.externalQueue.length) {
      while ($('#appDialog').open || globalSearchIsOpen() || groupsIsOpen() || captureUI?.isBusy() || state.globalOpening || state.modalBusy || state.exitBusy || activeTab()?.textComposing || activeTab()?.markdownEditor?.isComposing() || activeTab()?.docxEditor?.isComposing() || activeTab()?.canvasEditor?.isComposing()) await new Promise(resolve => setTimeout(resolve,150));
      const request = state.externalQueue.shift();
      try {
        await openExternal(request.id,{workspace:request.workspace});
        const resume=request.playback,video=$('#editorContent video');
        if(resume && activeTab()?.key===`external:${request.id}` && video && Number.isFinite(resume.time) && resume.time>=0) {
          const restore=()=>{if(!video.isConnected || activeTab()?.key!==`external:${request.id}`)return;video.currentTime=Math.min(resume.time,Number.isFinite(video.duration)?video.duration:resume.time);if(Number.isFinite(resume.volume))video.volume=Math.max(0,Math.min(1,resume.volume));video.muted=resume.muted===true;if(Number.isFinite(resume.rate)&&resume.rate>=.25&&resume.rate<=3)video.playbackRate=resume.rate;video.loop=resume.loop===true;if(resume.playing===true)video.play().catch(()=>{});else video.pause();};
          if(video.readyState>=2)restore();else video.addEventListener('loadeddata',restore,{once:true});
        }
      } catch(error) { report(error); }
    }
  })();
  try { await state.externalDraining; } finally { state.externalDraining = null; }
}
async function boot() {
  try {
    wireEvents(); readDrafts();
    state.bootstrap = await api('/api/bootstrap'); applyAppearance(); state.view = preference('default_view'); state.sort = preference('default_sort'); $('#sortFilter').value = state.sort; $('#connectionState').textContent = '本地连接正常'; if (Array.isArray(state.bootstrap.categories)) for (const category of state.bootstrap.categories) { const existing = categoryDefs.find(value => value.key === category.key); if (existing && category.label && !['scripts','shots','references','previs'].includes(category.key)) existing.label = category.label; } await refreshProjects(); configureSection(); await loadItems(); renderInspector(); const recoverable = Object.values(state.drafts).filter(draft => draft.id && ['file','skill'].includes(draft.source) && Date.now()-draft.when < 7*86400000).slice(0,8); state.restoringDrafts = true; try { for (const draft of recoverable) { if (draft.source === 'skill') await openSkill(draft.id); else await openItem(draft.id); } } finally { state.restoringDrafts = false; } }
  catch(error) { $('#connectionState').textContent = '连接暂时中断'; $('#projectHero').innerHTML = `<div class="fatal-state"><h1>映序还没有连接上本地服务</h1><p>${escapeHtml(error.message)}<br>请从桌面启动“映序”，随后刷新这个窗口。</p><button class="button button-secondary" data-action="reload">重新连接</button></div>`; $('#resourceItems').innerHTML = ''; }
  finally { window.YingXuStartup?.finish(); }
  if (state.bootstrap) { window.chrome?.webview?.postMessage({action:'desktop-ready'}); syncProjectFiles().catch(report); if(state.bootstrap.capabilities?.automatic_updates && window.YingXuAutomaticUpdates) { const automatic=window.YingXuAutomaticUpdates.start({api,openSettings:settingsDialog});window.addEventListener('pagehide',()=>automatic.stop(),{once:true}); } }
}
boot();
