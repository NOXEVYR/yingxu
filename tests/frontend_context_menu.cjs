'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');

function setup() {
  const listeners = new Map(), nodes = new Map(), calls = [];
  const document = {activeElement:null,querySelector:selector => node(selector),querySelectorAll:() => [],addEventListener:(type,fn) => listeners.set(type,fn)};
  function node(key) {
    if (!nodes.has(key)) nodes.set(key, {hidden:true,open:false,style:{setProperty(){}},dataset:{},classList:{add(){},remove(){},toggle(){}},offsetWidth:210,offsetHeight:220,innerHTML:'',value:'',addEventListener(){},insertAdjacentHTML(){},getBoundingClientRect:() => ({left:0,right:200,top:0,bottom:50,width:900}),querySelector:() => node('menu-first'),querySelectorAll:() => [],focus(){document.activeElement=this;},select(){},contains:element=>element===node('menu-first'),closest:() => null});
    return nodes.get(key);
  }
  document.body=node('body');
  const window={innerWidth:1000,innerHeight:700,addEventListener(){},YingXuGlobalSearch:{install:()=>({open:()=>{calls.push(['global-search']);return true;},isOpen:()=>false})}};
  const context=vm.createContext({document,window,localStorage:{getItem:() => null},console,setTimeout,clearTimeout,URLSearchParams,AbortController,calls});
  let source=fs.readFileSync(path.join(__dirname,'../frontend/app.js'),'utf8').replace(/boot\(\);\s*$/, '');
  vm.runInContext(source+'\napi=async (...args)=>calls.push(args); report=error=>{throw error;}; globalThis.app={state,wireEvents,showMenu,runMenu,contextMenuTarget};',context);
  context.app.wireEvents();
  const event=(target,x=100,y=100)=>({target,clientX:x,clientY:y,preventDefault(){this.prevented=true;}});
  function element(selector,id,attribute='data-item') { const self={getAttribute:key=>key===attribute?id:null,dataset:{},closest:key=>key===selector?self:null,getBoundingClientRect:()=>({right:200,bottom:50}),focus(){document.activeElement=self;}};return self; }
  return {app:context.app,node,listeners,calls,event,element,context};
}

test('bulk menu labels use its captured selection and omit single-file rename',async()=>{
  const s=setup();s.app.state.items=[{id:'a'},{id:'b'},{id:'c'}];s.app.state.selectedIds=new Set(['a','b']);
  s.app.showMenu(s.element('unused','unused'),'item','a');const captured=s.app.state.menu;
  const html=s.node('#resourceMenu').innerHTML;assert.match(html,/2 项/);assert.doesNotMatch(html,/重命名/);assert.match(html,/role="separator"/);
  s.app.state.selectedIds=new Set(['c']);
  vm.runInContext('batchPropertiesDialog=async ids=>calls.push(["batch",...ids]);',s.context);
  await s.app.runMenu('batch-tags',captured);assert.deepEqual(JSON.parse(JSON.stringify(s.calls.at(-1))),['batch','a','b']);
});

test('blank-area creation order and busy disabled feedback stay consistent',()=>{
  const s=setup();s.app.state.projectId='p';s.app.showMenu(s.element('unused','unused'),'location',{project_id:'p',category:'scripts'});
  const html=s.node('#resourceMenu').innerHTML;
  assert.ok(html.indexOf('新建笔记')<html.indexOf('新建文件夹'));assert.ok(html.indexOf('新建文件夹')<html.indexOf('新建画板'));assert.ok(html.indexOf('新建画板')<html.indexOf('粘贴文件'));
  s.app.state.uploading=true;s.app.showMenu(s.element('unused','unused'),'location',{project_id:'p',category:'scripts'});assert.match(s.node('#resourceMenu').innerHTML,/disabled aria-disabled="true"/);
});

test('right click shows an action list and reveals clicked file without replacing the editor',async()=>{
  const s=setup();s.app.state.activeKey='file:editing';s.app.state.tabs=[{key:'file:editing',draft:'unsaved'}];
  const e=s.event(s.element('.resource-card[data-item],.resource-row[data-item]','clicked'));
  s.listeners.get('contextmenu')(e);
  assert.equal(e.prevented,true);assert.equal(s.node('#resourceMenu').hidden,false);
  assert.match(s.node('#resourceMenu').innerHTML,/在资源管理器中显示/);assert.match(s.node('#resourceMenu').innerHTML,/移动到/);
  await s.app.runMenu('reveal-item',s.app.state.menu);
  assert.equal(s.calls[0][0],'/api/open');assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0][1].body)),{id:'clicked',action:'reveal'});
  assert.equal(s.app.state.activeKey,'file:editing');assert.equal(s.app.state.tabs[0].draft,'unsaved');
});

test('Copy in the file context menu sends the clicked file or the captured selection',async()=>{
  for (const [clicked,label,ids] of [['c','复制',['c']],['a','复制（2 项）',['a','b']]]) {
    const s=setup(), draft={key:'file:editing',dirty:true,draft:'unsaved'};
    Object.assign(s.app.state,{
      projectId:'original-project',items:[{id:'a'},{id:'b'},{id:'c'}],selectedIds:new Set(['a','b']),
      activeKey:draft.key,tabs:[draft],bootstrap:{capabilities:{clipboard_file_copy:true}},
    });
    vm.runInContext('api=async (...args)=>{calls.push(args);return {count:args[1].body.ids.length};};toast=()=>{};',s.context);
    const file=s.element('.resource-card[data-item],.resource-row[data-item]',clicked);
    s.listeners.get('contextmenu')(s.event(file));
    const menu=s.node('#resourceMenu');
    assert.match(menu.innerHTML,/data-menu-command="copy-files"/);
    assert.ok(menu.innerHTML.includes('<span>'+label+'</span>'));

    s.app.state.projectId='different-project';
    s.app.state.selectedIds=new Set(['b']);
    const button=s.element('[data-menu-command]','copy-files');
    button.dataset.menuCommand='copy-files';
    await s.listeners.get('click')(s.event(button));
    await new Promise(setImmediate);

    assert.deepEqual(JSON.parse(JSON.stringify(s.calls)),[
      ['/api/clipboard/copy',{method:'POST',body:{project_id:'original-project',ids}}],
    ]);
    assert.equal(menu.hidden,true);
    assert.equal(s.app.state.tabs[0],draft);
    assert.equal(draft.draft,'unsaved');
  }
});

test('file Copy is offered only by a backend with file clipboard support',()=>{
  const s=setup(),file=s.element('.resource-card[data-item],.resource-row[data-item]','a');
  s.app.state.bootstrap={capabilities:{}};
  s.listeners.get('contextmenu')(s.event(file));
  assert.doesNotMatch(s.node('#resourceMenu').innerHTML,/data-menu-command="copy-files"/);
});

test('folder menu distinguishes workbench navigation from Windows folder opening',async()=>{
  const s=setup();s.app.state.projectId='project';
  s.listeners.get('contextmenu')(s.event(s.element('[data-folder-open]','nested','data-folder-open')));
  assert.match(s.node('#resourceMenu').innerHTML,/在映序中进入/);assert.match(s.node('#resourceMenu').innerHTML,/在资源管理器中打开/);
  await s.app.runMenu('reveal-folder',s.app.state.menu);
  assert.equal(s.calls[0][0],'/api/open-folder');assert.equal(s.calls[0][1].body.folder_id,'nested');
});

test('blank area captures the current location and category menu opens its own category',async()=>{
  const s=setup();Object.assign(s.app.state,{projectId:'project',category:'characters',folderId:'shared'});
  const blank=s.element('#resourceViewport,#folderStrip,#folderToolbar','unused');
  s.listeners.get('contextmenu')(s.event(blank));const captured=s.app.state.menu;
  s.app.state.projectId='changed';await s.app.runMenu('reveal-location',captured);
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0][1].body)),{project_id:'project',category:'characters',folder_id:'shared'});
  const category=s.element('[data-category]','unused');category.dataset.category='props';
  s.listeners.get('contextmenu')(s.event(category));await s.app.runMenu('reveal-location',s.app.state.menu);
  assert.equal(s.calls[1][1].body.category,'props');assert.equal(s.calls[1][1].body.folder_id,undefined);
});

test('text editing keeps its own context menu and popup stays inside screen edges',()=>{
  const s=setup();const input={closest:key=>key.startsWith('input,textarea')?{}:null};
  const editing=s.event(input);s.listeners.get('contextmenu')(editing);assert.equal(editing.prevented,undefined);
  s.listeners.get('contextmenu')(s.event(s.element('.resource-card[data-item],.resource-row[data-item]','file'),999,699));
  assert.equal(s.node('#resourceMenu').style.left,'780px');assert.equal(s.node('#resourceMenu').style.top,'470px');
  const esc={key:'Escape',preventDefault(){this.prevented=true;}};s.listeners.get('keydown')(esc);
  assert.equal(s.node('#resourceMenu').hidden,true);assert.equal(esc.prevented,true);
});

test('category-root breadcrumb opens the category directory without invalid delete commands',async()=>{
  const s=setup();s.app.state.projectId='project';s.app.state.category='characters';
  const root=s.element('[data-folder-open]','root','data-folder-open');root.dataset.folderCategory='characters';
  s.listeners.get('contextmenu')(s.event(root));
  assert.doesNotMatch(s.node('#resourceMenu').innerHTML,/删除|重命名/);
  await s.app.runMenu('reveal-location',s.app.state.menu);
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0][1].body)),{project_id:'project',category:'characters'});
});

test('search focus does not inherit popup arrow keys and Ctrl K closes the menu',()=>{
  const s=setup();const file=s.element('.resource-card[data-item],.resource-row[data-item]','file');
  s.listeners.get('contextmenu')(s.event(file));s.node('#searchInput').focus();
  const home={key:'Home',preventDefault(){this.prevented=true;}};
  s.listeners.get('keydown')(home);assert.equal(home.prevented,undefined);
  s.listeners.get('keydown')({key:'k',ctrlKey:true,preventDefault(){}});
  assert.equal(s.node('#resourceMenu').hidden,true);
});

test('Ctrl F focuses page search and Ctrl K opens a separate global search',()=>{
  for (const key of ['f','F']) {
    const s=setup();let focused=false,selected=false;s.node('#searchInput').focus=()=>{focused=true;};s.node('#searchInput').select=()=>{selected=true;};
    const event={key,ctrlKey:true,preventDefault(){this.prevented=true;}};s.listeners.get('keydown')(event);
    assert.equal(event.prevented,true);assert.equal(focused,true);assert.equal(selected,true);
  }
  const s=setup();let focused=false;s.node('#searchInput').focus=()=>{focused=true;};s.node('#searchInput').disabled=true;
  const event={key:'k',ctrlKey:true,preventDefault(){this.prevented=true;}};s.listeners.get('keydown')(event);
  assert.equal(event.prevented,true);assert.equal(focused,false);assert.equal(s.calls[0][0],'global-search');
});

test('search shortcut cannot escape a confirmation dialog or focus a disabled search',()=>{
  for (const mode of ['dialog','disabled']) {
    const s=setup();let focused=false;s.node('#searchInput').focus=()=>{focused=true;};
    if(mode==='dialog')s.node('#appDialog').open=true;else s.node('#searchInput').disabled=true;
    s.listeners.get('keydown')({key:'f',ctrlKey:true,preventDefault(){}});assert.equal(focused,false);
  }
});

test('SKILL reveal sends its registered id and leaves the active editor untouched',async()=>{
  const s=setup();s.app.state.activeKey='file:draft';s.app.state.skills=[{id:'skill-one',editable:false}];
  s.listeners.get('contextmenu')(s.event(s.element('[data-skill]','skill-one','data-skill')));
  assert.match(s.node('#resourceMenu').innerHTML,/在资源管理器中显示/);
  assert.doesNotMatch(s.node('#resourceMenu').innerHTML,/新建笔记/);
  await s.app.runMenu('reveal-skill',s.app.state.menu);
  assert.equal(s.calls[0][0],'/api/open-folder');
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls[0][1].body)),{skill_id:'skill-one'});
  assert.equal(s.app.state.activeKey,'file:draft');
});

test('reader right-click returns to its list without closing a dirty tab or resetting filters',async()=>{
  const s=setup(),tab={key:'skill:one',source:'skill',id:'one',item:{kind:'skill'},draft:'unsaved',dirty:true};
  Object.assign(s.app.state,{tabs:[tab],activeKey:tab.key,section:'skills',q:'director',offset:48});
  vm.runInContext('guardProperties=async()=>true;renderWorkspace=()=>calls.push(["workspace"]);',s.context);
  const event=s.event(s.element('#editor','reader'));s.listeners.get('contextmenu')(event);
  assert.equal(event.prevented,true);assert.match(s.node('#resourceMenu').innerHTML,/返回列表/);
  const captured=s.app.state.menu;await s.app.runMenu('return-list',captured);
  assert.equal(s.app.state.activeKey,null);assert.equal(s.app.state.tabs[0],tab);assert.equal(tab.draft,'unsaved');assert.equal(tab.dirty,true);
  assert.equal(s.app.state.section,'skills');assert.equal(s.app.state.q,'director');assert.equal(s.app.state.offset,48);
});

test('reader menu preserves native copy selection and stale return cannot leave another tab',async()=>{
  const s=setup(),tab={key:'skill:one',item:{kind:'skill'}};s.app.state.tabs=[tab];s.app.state.activeKey=tab.key;
  s.context.window.getSelection=()=>({toString:()=> 'selected text'});
  const event=s.event(s.element('#editor','reader'));s.listeners.get('contextmenu')(event);assert.equal(event.prevented,undefined);
  vm.runInContext('guardProperties=async()=>{throw Error("must not be called");};',s.context);
  await s.app.runMenu('return-list',{id:'skill:stale'});assert.equal(s.app.state.activeKey,tab.key);
});

test('new note keeps the right-click folder and creates plain Markdown even in shots',async()=>{
  const s=setup();Object.assign(s.app.state,{projectId:'project',category:'shots',folderId:null,folders:[{id:'episode',category:'shots'}]});
  s.listeners.get('contextmenu')(s.event(s.element('[data-folder-open]','episode','data-folder-open')));
  assert.match(s.node('#resourceMenu').innerHTML,/新建笔记/);const captured=s.app.state.menu;
  vm.runInContext(`guardProperties=async()=>true;showDialog=options=>{globalThis.dialog=options;return {};};bindFolderSelector=(...args)=>{globalThis.selector=args;};FormData=class{constructor(values){this.values=values;}get(key){return this.values[key];}};refreshProjects=async()=>{};loadItems=async()=>{};openItem=async id=>{globalThis.opened=id;};toast=()=>{};api=async(...args)=>{calls.push(args);return {id:'note-id'};};`,s.context);
  Object.assign(s.app.state,{projectId:'different',category:'characters',folderId:'wrong'});
  await s.app.runMenu('new-note',captured);
  assert.equal(s.context.dialog.title,'新建笔记');
  assert.deepEqual(Array.from(s.context.selector).slice(3),['project','shots','episode']);
  for (const mode of ['loading','error']) {
    s.node('#itemFolder').dataset.loadState=mode;
    await assert.rejects(s.context.dialog.onSubmit({name:'拍摄想法',category:'shots',folder_id:'episode'}),/文件夹列表/);
    assert.equal(s.calls.length,0);
  }
  s.node('#itemFolder').dataset.loadState='ready';
  s.app.state.bootstrap={capabilities:{project_library:true}};
  const saved={};s.context.localStorage.setItem=(key,value)=>{saved[key]=value;};
  await s.context.dialog.onSubmit({name:'拍摄想法',category:'shots',folder_id:'episode'});
  assert.equal(s.calls[0][0],'/api/project-library/project/visit');
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls[1][1].body)),{project_id:'project',category:'shots',folder_id:'episode',name:'拍摄想法',content:'',status:'待开始'});
  assert.equal(saved['yingxu:project'],'project');
  assert.equal(s.context.opened,'note-id');assert.equal(s.app.state.projectId,'project');
});

test('folder loading and a missing captured directory cannot silently submit at the category root',async()=>{
  const s=setup();s.node('#itemCategory').value='shots';
  vm.runInContext(`folderChoices=async()=>{await new Promise(resolve=>{globalThis.finishFolders=resolve;});return [];};bindFolderSelector({open:true},'#itemCategory','#itemFolder','p','shots','removed-folder');`,s.context);
  assert.equal(s.node('#itemFolder').disabled,true);
  assert.throws(()=>vm.runInContext("requireFolderSelection('#itemFolder')",s.context),/正在加载/);
  s.context.finishFolders();await new Promise(setImmediate);
  assert.equal(s.node('#itemFolder').dataset.loadState,'error');
  assert.match(s.node('#dialogError').textContent,/原文件夹已不存在/);
  assert.throws(()=>vm.runInContext("requireFolderSelection('#itemFolder')",s.context),/未能读取/);
});

test('blank-area and project note targets are captured, while unsaved cancellation creates nothing',async()=>{
  const s=setup();Object.assign(s.app.state,{projectId:'project',category:'characters',folderId:'shared'});
  s.listeners.get('contextmenu')(s.event(s.element('#resourceViewport,#folderStrip,#folderToolbar','unused')));
  assert.deepEqual(JSON.parse(JSON.stringify(s.app.state.menu.location)),{project_id:'project',category:'characters',folder_id:'shared'});
  const captured=s.app.state.menu;vm.runInContext(`guardProperties=async()=>false;showDialog=()=>{throw Error('must not open');};`,s.context);
  await s.app.runMenu('new-note',captured);assert.equal(s.calls.length,0);
  s.app.showMenu(s.element('unused','unused'),'project','another');
  assert.deepEqual(JSON.parse(JSON.stringify(s.app.state.menu.location)),{project_id:'another',category:'scripts',folder_id:null});
});

test('project folder action keeps management documents reachable without replacing a dirty editor',async()=>{
  const s=setup(),draft={key:'file:editing',dirty:true,draft:'unsaved'};
  Object.assign(s.app.state,{projectId:'current',activeKey:draft.key,tabs:[draft]});
  s.app.showMenu(s.element('unused','unused'),'project','captured-project');
  assert.match(s.node('#resourceMenu').innerHTML,/在资源管理器中打开/);
  const captured=s.app.state.menu;s.app.state.projectId='another';
  await s.app.runMenu('reveal-project',captured);
  assert.deepEqual(JSON.parse(JSON.stringify(s.calls.at(-1))),['/api/open-folder',{method:'POST',body:{project_id:'captured-project'}}]);
  assert.equal(s.app.state.activeKey,draft.key);assert.equal(s.app.state.tabs[0],draft);assert.equal(draft.draft,'unsaved');
});
