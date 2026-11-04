'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const source=fs.readFileSync(path.join(__dirname,'../frontend/app.js'),'utf8').replace(/boot\(\);\s*$/,'');
function setup(folder='personal'){
  const calls=[],notices=[],reports=[],dialogs=[],nodes=new Map(),saved=new Map(),clock={now:10000};
  const projects=[{id:'existing',name:'原项目',counts:{}}];
  const library={folders:[{id:'personal',name:'个人作品'},{id:'child',name:'子分类',parent_id:'personal'},{id:'other',name:'其他'}],projects:[{id:'existing',folder_id:null}],recent_ids:[]};
  const fakeApi=async(url,options={})=>{
    calls.push({url,options});
    if(url==='/api/projects'&&options.method==='POST'){
      const body=options.body;
      if(body.folder_id&&!library.folders.some(item=>item.id===body.folder_id))throw Error('项目分类不存在，请刷新后重试。');
      const project={id:'created',name:'未命名项目',description:'',counts:{}};projects.push(project);library.projects.push({...project,folder_id:body.folder_id});return project;
    }
    if(url==='/api/items'&&options.method==='POST')return {id:'canvas',name:'未命名画板',kind:'excalidraw',...options.body};
    if(url==='/api/projects')return {projects:[...projects]};
    if(url==='/api/project-library')return structuredClone(library);
    if(/^\/api\/project-library\/[^/]+\/visit$/.test(url))return {};
    throw Error('Unexpected request: '+url);
  };
  const context=vm.createContext({setTimeout,clearTimeout,URLSearchParams,console,window:{},dialogs,notices,reports,fakeApi,Date:class extends Date{static now(){return clock.now;}},
    document:{querySelector:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}},
    localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,String(value))}});
  vm.runInContext(source+`\napi=fakeApi;showDialog=options=>{dialogs.push(options);return {};};guardProperties=async()=>true;renderHero=()=>{};renderInspector=()=>{};renderWorkspace=()=>{};configureSection=()=>{};loadSection=async()=>{};loadItems=async()=>{};toast=message=>notices.push(message);report=error=>reports.push(error.message);openItem=async id=>{const tab={id,key:'file:'+id};state.tabs.push(tab);state.activeKey=tab.key;};globalThis.app={state,newProjectDialog,newCanvasDialog,sidebarProjects,sidebarProjectFolder,renderNavigation};`,context);
  Object.assign(context.app.state,{projects:[...projects],projectId:'existing',projectLibrary:structuredClone(library),projectLibraryFolder:folder,bootstrap:{capabilities:{project_library:true}},tabs:[{key:'draft',dirty:true,draft:'未保存正文'}],activeKey:'draft'});
  return {...context.app,context,calls,notices,reports,dialogs,nodes,saved,projects,library,clock,advance:()=>{clock.now+=1000;},visible:()=>Array.from(context.app.sidebarProjects(),p=>p.id)};
}
for(const folder of ['personal','child'])test(`one-click unnamed project captures direct folder ${folder} and opens without naming dialog`,async()=>{
  const s=setup(folder);assert.equal(await s.newProjectDialog(),true);
  const writes=s.calls.filter(c=>c.options.method==='POST');assert.equal(writes[0].url,'/api/projects');assert.equal(writes[0].options.body.folder_id,folder);
  assert.equal(Object.hasOwn(writes[0].options.body,'name'),false);assert.equal(s.dialogs.length,0);
  assert.deepEqual(s.visible(),['created']);assert.equal(s.state.projectId,'created');assert.equal(s.state.activeKey,null);
  assert.equal(s.saved.get('yingxu:project'),'created');assert.equal(s.state.tabs[0].draft,'未保存正文');assert.equal(s.state.tabs[0].dirty,true);
  assert.equal(writes.filter(c=>c.url==='/api/projects').length,1);
});
for(const folder of ['*',''])test(`unnamed creation in ${folder||'unclassified'} preserves folder grouping`,async()=>{
  const s=setup(folder);await s.newProjectDialog();assert.equal(s.calls[0].options.body.folder_id,null);assert.equal(s.state.projectLibraryFolder,folder);assert.ok(s.visible().includes('created'));
});
test('target is captured before awaiting the property guard',async()=>{
  const s=setup();let proceed;s.context.guardWait=new Promise(resolve=>proceed=resolve);vm.runInContext('guardProperties=()=>guardWait',s.context);
  const creating=s.newProjectDialog();s.state.projectLibraryFolder='other';proceed(true);await creating;
  assert.equal(s.calls[0].options.body.folder_id,'personal');assert.equal(s.state.projectLibraryFolder,'other');
});
test('removed destination rejects once without unclassified fallback or success',async()=>{
  const s=setup();s.context.removeFolder=()=>{s.library.folders=[];};vm.runInContext('guardProperties=async()=>{removeFolder();return true;}',s.context);
  assert.equal(await s.newProjectDialog(),false);assert.equal(s.projects.length,1);assert.equal(s.state.activeKey,'draft');assert.equal(s.notices.length,0);assert.match(s.reports[0],/项目分类不存在/);assert.equal(s.calls.length,1);
});
test('stale saved folder already absent follows existing all-project fallback',async()=>{
  const s=setup('removed');await s.newProjectDialog();assert.equal(s.calls[0].options.body.folder_id,null);assert.equal(s.state.projectLibraryFolder,'*');
});
test('cancelled or composing guard never creates either entity',async()=>{
  const s=setup();vm.runInContext('guardProperties=async()=>false',s.context);await s.newProjectDialog();await s.newCanvasDialog();assert.equal(s.calls.length,0);assert.equal(s.dialogs.length,0);assert.equal(s.state.activeKey,'draft');
});
test('rapid repeated clicks are coalesced before the first await',async()=>{
  const s=setup();await Promise.all([s.newProjectDialog(),s.newProjectDialog(),s.newCanvasDialog()]);await s.newProjectDialog();
  assert.equal(s.calls.filter(c=>c.url==='/api/projects'&&c.options.method==='POST').length,1);assert.equal(s.calls.filter(c=>c.url==='/api/items').length,0);
});
test('known creation followed by refresh failure retries opening the same ID only',async()=>{
  const s=setup();vm.runInContext(`let failRefresh=true;api=async(url,options={})=>{if(url==='/api/projects'&&!options.method&&failRefresh){failRefresh=false;throw Error('刷新失败');}return fakeApi(url,options);};`,s.context);
  assert.equal(await s.newProjectDialog(),false);assert.equal(s.projects.length,2);assert.match(s.reports[0],/项目已创建.*重试打开/);s.advance();assert.equal(await s.newProjectDialog(),true);
  assert.equal(s.calls.filter(c=>c.url==='/api/projects'&&c.options.method==='POST').length,1);assert.equal(s.state.projectId,'created');
});
test('canvas creates existing excalidraw entity without a name prompt or a project POST',async()=>{
  const s=setup();assert.equal(await s.newCanvasDialog({project_id:'existing',category:'references',folder_id:'folder'}),true);
  const write=s.calls.find(c=>c.url==='/api/items');assert.deepEqual(JSON.parse(JSON.stringify(write.options.body)),{project_id:'existing',category:'references',folder_id:'folder',format:'excalidraw'});
  assert.equal(s.dialogs.length,0);assert.equal(s.state.activeKey,'file:canvas');assert.equal(s.state.tabs[0].draft,'未保存正文');assert.ok(!s.calls.some(c=>c.url==='/api/projects'&&c.options.method==='POST'));
});
test('canvas refresh failure retains created entity for retry instead of duplicate files',async()=>{
  const s=setup();vm.runInContext(`let failRefresh=true;api=async(url,options={})=>{if(url==='/api/projects'&&!options.method&&failRefresh){failRefresh=false;throw Error('合成读取失败');}return fakeApi(url,options);};`,s.context);
  assert.equal(await s.newCanvasDialog(),false);s.advance();assert.equal(await s.newCanvasDialog(),true);assert.equal(s.calls.filter(c=>c.url==='/api/items'&&c.options.method==='POST').length,1);
});

test('canvas entry without a project explains the required context without a request',async()=>{
  const s=setup();s.state.projectId=null;assert.equal(await s.newCanvasDialog(),false);assert.equal(s.calls.length,0);assert.match(s.notices[0],/先新建或打开一个项目/);assert.equal(s.state.activeKey,'draft');
});
