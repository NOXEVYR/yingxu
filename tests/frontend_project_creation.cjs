'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const {webcrypto}=require('node:crypto');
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
      const id=projects.length===1?'created':`created-${projects.length}`;
      const project={id,root:`/synthetic/${id}`,name:'未命名项目',description:'',counts:{}};projects.push(project);library.projects.push({...project,folder_id:body.folder_id});return project;
    }
    if(url==='/api/items'&&options.method==='POST')return {id:'canvas',name:'未命名画板',kind:'excalidraw',...options.body};
    if(url==='/api/projects')return {projects:[...projects]};
    if(url==='/api/project-library')return structuredClone(library);
    if(/^\/api\/project-library\/[^/]+\/visit$/.test(url))return {};
    throw Error('Unexpected request: '+url);
  };
  const context=vm.createContext({setTimeout,clearTimeout,URLSearchParams,console,window:{crypto:webcrypto},dialogs,notices,reports,fakeApi,Date:class extends Date{static now(){return clock.now;}},
    document:{querySelector:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}},
    localStorage:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,String(value))}});
  vm.runInContext(source+`\nconst realApi=api;api=fakeApi;showDialog=options=>{dialogs.push(options);return {};};guardProperties=async()=>true;renderHero=()=>{};renderInspector=()=>{};renderWorkspace=()=>{};configureSection=()=>{};loadSection=async()=>{};loadItems=async()=>{};toast=message=>notices.push(message);report=error=>reports.push(error.message);openItem=async id=>{const tab={id,key:'file:'+id};state.tabs.push(tab);state.activeKey=tab.key;};globalThis.app={state,newProjectDialog,newCanvasDialog,sidebarProjects,sidebarProjectFolder,renderNavigation};`,context);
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

function httpResponse(status,result){return {status,ok:status>=200&&status<300,json:async()=>structuredClone(result)};}
function useHttpCreation(s,respond){
  const requests=[];
  s.context.fetch=async(url,init)=>{
    const request={url,init,body:JSON.parse(init.body)};requests.push(request);
    return respond(request,requests.length);
  };
  vm.runInContext(`api=(url,options={})=>url==='/api/projects'&&options.method==='POST'?realApi(url,options):fakeApi(url,options);`,s.context);
  return requests;
}
async function createHttpProject(s,request,status=201){return httpResponse(status,await s.context.fakeApi(request.url,{method:'POST',body:request.body}));}

test('lost committed response retries its ID and original folder after navigation, then uses a fresh ID',async()=>{
  const s=setup();let committed;
  const requests=useHttpCreation(s,async(request,count)=>{
    if(count===1){committed=await s.context.fakeApi(request.url,{method:'POST',body:request.body});throw new TypeError('response lost');}
    if(count===2)return httpResponse(200,committed);
    return createHttpProject(s,request);
  });
  assert.equal(await s.newProjectDialog(),false);assert.equal(s.projects.length,2);assert.equal(s.state.activeKey,'draft');assert.equal(s.notices.length,0);
  assert.match(s.reports[0],/再次点击新建会重试同一次创建/);
  assert.match(requests[0].body.request_id,/^[0-9a-f]{32}$/);assert.equal(requests[0].body.folder_id,'personal');assert.equal(Object.hasOwn(requests[0].body,'name'),false);
  s.state.projectLibraryFolder='other';s.advance();assert.equal(await s.newProjectDialog(),true);
  assert.deepEqual(requests[1].body,requests[0].body);assert.equal(s.projects.length,2);assert.equal(s.state.projectId,'created');assert.equal(s.state.projectLibraryFolder,'other');
  assert.equal(s.state.tabs[0].draft,'未保存正文');assert.equal(s.state.tabs[0].dirty,true);
  s.advance();assert.equal(await s.newProjectDialog(),true);assert.notEqual(requests[2].body.request_id,requests[0].body.request_id);
  assert.match(requests[2].body.request_id,/^[0-9a-f]{32}$/);assert.equal(requests[2].body.folder_id,'other');assert.equal(s.projects.length,3);
});

const uncertainResponses=[
  ['network rejection',()=>{throw new TypeError('offline');}],
  ['aborted response',()=>{const error=Error('aborted');error.name='AbortError';throw error;}],
  ...[201,400,503].map(status=>[`unreadable JSON ${status}`,()=>({status,ok:status<400,json:async()=>{throw new SyntaxError('truncated');}})]),
  ['request timeout',()=>httpResponse(408,{error:'生成响应超时'})],
  ['server error',()=>httpResponse(503,{error:'服务暂时不可用'})],
  ['server error cannot declare resolution',()=>httpResponse(500,{error:'内部错误',project_creation_resolved:true})],
  ...[null,{},[],{id:'created'},{root:'/synthetic/created'},{id:'',root:'/synthetic/created'},{id:'created',root:5}].map((value,index)=>[`incomplete successful project ${index}`,()=>httpResponse(201,value)])
];
for(const [name,respond] of uncertainResponses)test(`${name} retains the original creation request`,async()=>{
  const s=setup();const requests=useHttpCreation(s,(request,count)=>count===1?respond():createHttpProject(s,request,200));
  assert.equal(await s.newProjectDialog(),false);assert.equal(s.state.activeKey,'draft');assert.equal(s.notices.length,0);
  assert.match(s.reports[0],/再次点击新建会重试同一次创建/);assert.doesNotMatch(s.reports[0],/不要重复执行/);
  s.state.projectLibraryFolder='other';s.advance();assert.equal(await s.newProjectDialog(),true);
  assert.equal(requests.length,2);assert.deepEqual(requests[1].body,requests[0].body);assert.equal(s.projects.length,2);
});

for(const status of [400,403,404,409,422,429])test(`initial explicit JSON ${status} discards the failed operation`,async()=>{
  const s=setup();const requests=useHttpCreation(s,(request,count)=>count===1?httpResponse(status,{error:'明确拒绝'}):createHttpProject(s,request));
  assert.equal(await s.newProjectDialog(),false);assert.match(s.reports[0],/明确拒绝/);assert.doesNotMatch(s.reports[0],/再次点击新建会重试同一次创建/);
  s.state.projectLibraryFolder='other';s.advance();assert.equal(await s.newProjectDialog(),true);
  assert.notEqual(requests[1].body.request_id,requests[0].body.request_id);assert.equal(requests[1].body.folder_id,'other');assert.equal(s.projects.length,2);
});

for(const [status,resolved] of [[403,undefined],[409,undefined],[409,false],[409,'true']])test(`unknown result survives later guard ${status}, resolution ${resolved}`,async()=>{
  const s=setup();const requests=useHttpCreation(s,(request,count)=>{
    if(count===1)throw Error('connection lost');
    if(count===2)return httpResponse(status,{error:'暂时拒绝',project_creation_resolved:resolved});
    return createHttpProject(s,request,200);
  });
  assert.equal(await s.newProjectDialog(),false);s.state.projectLibraryFolder='other';s.advance();assert.equal(await s.newProjectDialog(),false);
  assert.match(s.reports[1],/再次点击新建会重试同一次创建/);s.advance();assert.equal(await s.newProjectDialog(),true);
  assert.deepEqual(requests.map(request=>request.body),[requests[0].body,requests[0].body,requests[0].body]);
});

test('resolved business rejection ends an unknown operation and the next click captures a new folder',async()=>{
  const s=setup();const requests=useHttpCreation(s,(request,count)=>{
    if(count===1)throw Error('connection lost');
    if(count===2)return httpResponse(409,{error:'原项目已在回收站',project_creation_resolved:true});
    return createHttpProject(s,request);
  });
  assert.equal(await s.newProjectDialog(),false);s.state.projectLibraryFolder='other';s.advance();assert.equal(await s.newProjectDialog(),false);
  assert.deepEqual(requests[1].body,requests[0].body);assert.doesNotMatch(s.reports[1],/再次点击新建会重试同一次创建/);
  s.advance();assert.equal(await s.newProjectDialog(),true);assert.notEqual(requests[2].body.request_id,requests[0].body.request_id);assert.equal(requests[2].body.folder_id,'other');
});

test('a cancelled property guard preserves an existing unknown request without POSTing',async()=>{
  const s=setup();const requests=useHttpCreation(s,(request,count)=>{if(count===1)throw Error('offline');return createHttpProject(s,request);});
  assert.equal(await s.newProjectDialog(),false);s.advance();vm.runInContext('guardProperties=async()=>false',s.context);
  assert.equal(await s.newProjectDialog(),false);assert.equal(requests.length,1);assert.equal(s.state.activeKey,'draft');
  s.state.projectLibraryFolder='other';vm.runInContext('guardProperties=async()=>true',s.context);assert.equal(await s.newProjectDialog(),true);
  assert.deepEqual(requests[1].body,requests[0].body);
});

test('missing secure randomness never falls back to an unkeyed project POST',async()=>{
  const s=setup();s.context.window.crypto=undefined;assert.equal(await s.newProjectDialog(),false);
  assert.equal(s.calls.length,0);assert.equal(s.state.activeKey,'draft');assert.match(s.reports[0],/无法生成项目请求标识/);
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

test('a first click blocked by local migration does not bind a stale category', async()=>{
  const s=setup();
  const requests=useHttpCreation(s,request=>createHttpProject(s,request));
  s.state.migrationBusy=true;
  assert.equal(await s.newProjectDialog(),false);
  assert.equal(requests.length,0);
  assert.doesNotMatch(s.reports[0],/重试同一次创建/);
  s.state.projectLibraryFolder='other';s.state.migrationBusy=false;s.advance();
  assert.equal(await s.newProjectDialog(),true);
  assert.equal(requests.length,1);assert.equal(requests[0].body.folder_id,'other');
});

test('a local migration guard does not discard an earlier committed but unconfirmed creation', async()=>{
  const s=setup();let committed;
  const requests=useHttpCreation(s,async(request,count)=>{
    if(count===1){committed=await s.context.fakeApi(request.url,{method:'POST',body:request.body});throw new TypeError('response lost');}
    return httpResponse(200,committed);
  });
  assert.equal(await s.newProjectDialog(),false);assert.equal(s.projects.length,2);
  s.state.projectLibraryFolder='other';s.state.migrationBusy=true;s.advance();
  assert.equal(await s.newProjectDialog(),false);assert.equal(requests.length,1);
  s.state.migrationBusy=false;s.advance();
  assert.equal(await s.newProjectDialog(),true);
  assert.deepEqual(requests[1].body,requests[0].body);assert.equal(s.projects.length,2);
});
