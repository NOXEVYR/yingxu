'use strict';
// Only synthetic text. Actual application scripts and the native reader's
// embedded HTML/CSP, driven in Chromium; this is not a WebView2 acceptance test.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let chromium;try{({chromium}=require('playwright'));}catch{}
const chapters=count=>Array.from({length:count},(_,i)=>`## 第${i+1}章 合成章节\r\n\r\n${('合成正文，用于长文分页。'.repeat(80)+'\r\n').repeat(3)}章末-${i+1}\r\n`).join('')+'全文终点-Ω😀\r\n';
test('long reading: real quick/workspace navigation, full search, modes and bounded lifecycle',async t=>{
  if(!chromium){t.skip('Existing Playwright is required; no download');return;}
  const browserPath=[process.env.YINGXU_TEST_BROWSER,chromium.executablePath(),'/usr/bin/chromium'].find(p=>p&&fs.existsSync(p));
  if(!browserPath){t.skip('Existing Chromium is required; no download');return;}
  const front=path.resolve(process.env.YINGXU_TEST_SOURCE_ROOT||path.join(__dirname,'..'),'frontend'),read=name=>fs.readFileSync(path.join(front,name),'utf8');
  const quick=read('quick-reader.html').replace('/*READER_STYLE*/',read('quick-reader.css')+'\n'+read('document-search.css')).replace('/*READER_SCRIPTS*/',['obsidian-images.js','markdown-preview.js','document-search.js','quick-reader.js'].map(read).join('\n'));
  const server=http.createServer((req,res)=>{
    if(req.url==='/quick'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(quick);return;}
    const name=req.url==='/'?'index.html':req.url.slice(1).split('?')[0],file=path.resolve(front,name);
    if(!file.startsWith(front+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    let body=fs.readFileSync(file);if(name==='app.js')body=body.toString().replace(/boot\(\);\s*$/,'');
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');res.end(body);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;const evidence={checks:[],browser:null},errors=[];
  const check=(name,condition)=>{assert.ok(condition,name);evidence.checks.push(name);};
  try{
    browser=await chromium.launch({executablePath:browserPath,headless:true});evidence.browser=browser.version();
    const context=await browser.newContext({viewport:{width:1280,height:900}});
    await context.addInitScript(()=>{window.chrome={webview:{postMessage:()=>{},addEventListener:(name,callback)=>{if(name==='message')window.receive=callback;}}};});
    const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));await page.goto('http://127.0.0.1:'+server.address().port+'/quick');
    const send=async(raw,markdown=true)=>{await page.evaluate(({raw,markdown})=>receive({data:{name:markdown?'synthetic.md':'synthetic.txt',content:raw,markdown}}),{raw,markdown});};
    // The find button is at the top of the document. Restoring its focus must
    // not scroll a long reader back to the beginning when search closes.
    await send(chapters(137));
    await page.locator('#find').click();
    await page.locator('[data-document-query]').fill('第80章 合成章节');
    await page.waitForFunction(()=>document.querySelector('[data-document-count]').textContent==='1 / 1');
    await page.waitForTimeout(100);
    const foundScroll=await page.evaluate(()=>window.scrollY);
    check('search finds a location well below the top',foundScroll>1000);
    const target=page.locator('#document h2').filter({hasText:'第80章 合成章节'});
    const beforeClose=await target.boundingBox();
    await page.keyboard.press('Escape');
    const afterClose=await target.boundingBox();
    check('closing search preserves the visible chapter',!!beforeClose&&!!afterClose&&Math.abs(afterClose.y-beforeClose.y)<20);
    const beforeResize=await target.boundingBox();
    await page.setViewportSize({width:1100,height:800});
    await page.waitForTimeout(150);
    const afterResize=await target.boundingBox();
    check(`resizing keeps the current chapter near the viewport (y=${afterResize?.y})`,!!beforeResize&&!!afterResize&&afterResize.y>-200&&afterResize.y<1000);
    await page.setViewportSize({width:1280,height:900});
    await page.waitForTimeout(150);
    // This validates delivery to the page, not WebView2's host-level zoom.
    await page.evaluate(()=>{window.__wheelEvidence=null;document.addEventListener('wheel',e=>{window.__wheelEvidence={ctrl:e.ctrlKey,delta:e.deltaY,trusted:e.isTrusted,prevented:e.defaultPrevented};},{once:true,passive:true});});
    const wheelSession=await context.newCDPSession(page);
    await wheelSession.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:300,y:400,deltaX:0,deltaY:-120,modifiers:2});
    await page.waitForFunction(()=>window.__wheelEvidence!==null);
    const wheel=await page.evaluate(()=>window.__wheelEvidence);
    check('synthetic control-wheel reaches the reader without page cancellation',wheel.ctrl&&wheel.delta===-120&&wheel.trusted&&!wheel.prevented);
    await wheelSession.detach();
    // Separate browser pages model teardown/recreation without touching the
    // user's foreground windows, clipboard, project files or pointer.
    const sample='## Reopen synthetic\n\nFirst paragraph.\n\nLast paragraph marker.';
    for(let attempt=0;attempt<2;attempt++){
      const isolated=await context.newPage();await isolated.goto('http://127.0.0.1:'+server.address().port+'/quick');
      await isolated.evaluate(raw=>receive({data:{name:'reopen.md',content:raw,markdown:true}}),sample);
      check('isolated reader loads complete content on open '+attempt,(await isolated.locator('#document').textContent()).includes('Last paragraph marker.'));
      await isolated.close();
    }
    async function lastPage(root){const button=root.locator('[data-read-last]');if(await button.isVisible()&&await button.isEnabled())await button.click();}
    async function lastHeading(root,count){
      await root.locator('[data-read-outline] summary').click();await root.locator('[data-outline-last]').click();
      const options=await root.locator('[data-read-headings] option').count();check('bounded directory '+count,options<=40);
      await root.locator('[data-read-headings]').selectOption({index:options-1});
      check('directory reaches final chapter '+count,(await root.locator('.reading-page').textContent()).includes('第'+count+'章'));
      await root.locator('[data-read-outline] summary').click();
    }
    for(const count of [59,60,61,137]){
      const raw=chapters(count);await send(raw);const root=page.locator('#document');
      if(raw.length<=200000){check('ordinary quick reader scrolls continuously '+count,await root.locator('[data-read-controls]').isHidden()&&await root.locator('.reading-footer').isHidden());check('ordinary full tail without turning pages '+count,(await root.locator('.reading-page').textContent()).includes('全文终点-Ω😀'));}
      await lastHeading(root,count);
      await lastPage(root);check('quick tail '+count,(await root.locator('.reading-page').textContent()).includes('全文终点-Ω😀'));
      const last=await root.locator('[data-read-page]').inputValue();await page.locator('#mode').click();check('quick source keeps final page '+count,await root.locator('[data-read-page]').inputValue()===last);
      check('source tail '+count,(await root.locator('.reading-source').textContent()).includes('全文终点-Ω😀'));
      await page.locator('#mode').click();check('formatted tail after return '+count,(await root.locator('.reading-page').textContent()).includes('全文终点-Ω😀'));
      check('quick DOM bounded '+count,await root.locator('*').count()<900);
    }
    const large=chapters(137)+('synthetic long source line\r\n'.repeat(90000))+'最后唯一命中 😀\r\n';
    check('large fixture exceeds old search and edit limits',large.length>2000000 && Buffer.byteLength(large)>2*1024*1024 && Buffer.byteLength(large)<8*1024*1024);
    await send(large);await page.keyboard.press('Control+f');await page.locator('[data-document-query]').fill('最后唯一命中');await page.waitForFunction(()=>document.querySelector('[data-document-count]').textContent==='1 / 1');
    check('quick full search tail',(await page.locator('.reading-page').textContent()).includes('最后唯一命中'));check('quick match selected',await page.evaluate(()=>getSelection().toString())==='最后唯一命中');
    await page.keyboard.press('Escape');check('quick search closes',await page.locator('.document-search').isHidden());
    const crossing='x'.repeat(399996)+'跨页唯一匹配'+'y'.repeat(20000);await send(crossing,false);await page.keyboard.press('Control+f');await page.locator('[data-document-query]').fill('跨页唯一匹配');await page.waitForFunction(()=>document.querySelector('[data-document-count]').textContent==='1 / 1');
    check('page-spanning search shows and selects its entire match',await page.evaluate(()=>getSelection().toString())==='跨页唯一匹配');await page.keyboard.press('Escape');
    await send(large);await page.keyboard.press('Control+f');await page.locator('[data-document-query]').fill('最后唯一命中');
    await page.waitForFunction(()=>document.querySelector('[data-document-count]').textContent==='正在查找全文…');
    await page.locator('[data-document-query]').dispatchEvent('compositionstart');await page.waitForTimeout(350);
    check('IME composition cancels an in-flight scan before navigation',await page.locator('[data-read-page]').inputValue()==='1');
    await page.locator('[data-document-query]').dispatchEvent('compositionend');await page.waitForFunction(()=>document.querySelector('[data-document-count]').textContent==='1 / 1');check('IME commit restarts full search',(await page.locator('.reading-page').textContent()).includes('最后唯一命中'));await page.keyboard.press('Escape');
    await send(large,false);await page.locator('[data-read-last]').click();check('plain text full tail',(await page.locator('.reading-source').textContent()).includes('最后唯一命中'));
    await send('# <script>window.untrusted=true</script>\n![x](https://example.invalid/private.png)\n**safe**');check('quick content stays escaped',await page.locator('#document script,#document img').count()===0 && !await page.evaluate(()=>window.untrusted));
    const client=await context.newCDPSession(page);await client.send('Performance.enable');const heap=async()=>{await client.send('HeapProfiler.collectGarbage');return (await client.send('Performance.getMetrics')).metrics.find(m=>m.name==='JSHeapUsedSize').value;};
    await send(large);const heapBefore=await heap();for(let i=0;i<20;i++){await send(large);await page.locator('[data-read-last]').click();await page.locator('#mode').click();await send('closed synthetic document');}
    await send(large);const heapAfter=await heap();evidence.quickHeap={before:heapBefore,after:heapAfter,growth:heapAfter-heapBefore};check('quick repeated replacements release old pages and listeners',heapAfter-heapBefore<12*1024*1024);
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await page.evaluate(()=>{document.querySelector('#startupScreen').remove();state.bootstrap={capabilities:{lazy_markdown:true}};applyAppearance();wireEvents();});
    // The shared search also serves Word. Exercise its original paged editor
    // through Playwright (the legacy --dump-dom launcher needs a local sandbox).
    await page.evaluate(()=>{
      const host=document.createElement('div');host.id='wordSearchRegression';document.body.appendChild(host);
      const searchHost=document.createElement('div');document.body.appendChild(searchHost);
      const paragraphs=Array.from({length:5000},(_,i)=>({id:'p'+i,text:i===4999?'结尾唯一匹配':'普通段落 '+i,editable:true}));
      window.wordRegression=YingXuDocxEditor.mount({parent:host,paragraphs,editable:true,onChange:()=>{}});
      window.wordSearchRegression=YingXuDocumentSearch.install({parent:searchHost,getDocument:()=>({key:'word',segments:paragraphs}),onReveal:(m,o)=>wordRegression.revealMatch(m,o)});wordSearchRegression.open('唯一匹配');
    });
    await page.waitForFunction(()=>wordSearchRegression.getState().count===1 && !wordSearchRegression.getState().busy);
    check('Word 5000-paragraph search still reaches its last page',await page.evaluate(()=>wordRegression.getPage()===124 && !!document.querySelector('[data-docx-index="4999"]')));
    await page.evaluate(()=>{const element=wordSearchRegression.element.parentElement;wordSearchRegression.destroy();wordRegression.destroy();element.remove();document.querySelector('#wordSearchRegression').remove();delete window.wordSearchRegression;delete window.wordRegression;});
    async function open(raw,editable){await page.evaluate(async({raw,editable})=>{
      state.tabs=[];state.activeKey=null;renderWorkspace();api=async()=>({id:'a'.repeat(32),name:'synthetic.md',kind:'markdown',path:'C:/synthetic/reading.md',external:true,content:{editable,content:raw,etag:'synthetic',notice:'合成长文只读'}});await openExternal('a'.repeat(32));
    },{raw,editable});await page.waitForTimeout(180);}
    for(const count of [59,60,61,137]){
      const raw=chapters(count);await open(raw,true);await page.locator('[data-editor-mode="preview"]').click();await page.waitForSelector('#markdownPreview [data-read-page]');
      const root=page.locator('#markdownPreview');await lastHeading(root,count);await lastPage(root);check('workspace tail '+count,(await root.locator('.reading-page').textContent()).includes('全文终点-Ω😀'));
      await page.locator('[data-editor-mode="edit"]').click();check('editable source retains all characters '+count,await page.evaluate(()=>activeTab().draft)===raw);
      await page.locator('[data-editor-mode="preview"]').click();await page.waitForSelector('#markdownPreview [data-read-page]');check('workspace mode return keeps final chapter '+count,(await root.locator('.reading-page').textContent()).includes('全文终点-Ω😀'));
    }
    const editableLong='synthetic editable line\n'.repeat(25000);await open(editableLong,true);await page.locator('[data-editor-mode="split"]').click();await page.waitForSelector('#markdownPreview [data-read-page]');
    await page.evaluate(()=>{const input=document.querySelector('#textEditor');input.value+='fresh-unsaved-match';input.dispatchEvent(new Event('input',{bubbles:true}));openDocumentSearch();documentSearchUI.open('fresh-unsaved-match');});
    await page.waitForFunction(()=>documentSearchUI.getState().count===1 && !documentSearchUI.getState().busy);
    check('split search targets the current editable draft instead of a stale preview',await page.evaluate(()=>{const input=document.querySelector('#textEditor');return input.value.slice(input.selectionStart,input.selectionEnd)==='fresh-unsaved-match' && activeTab().dirty;}));await page.keyboard.press('Escape');
    await open(large,false);await page.waitForSelector('#markdownPreview [data-read-page]');await page.locator('[data-action="find-document"]').click();await page.locator('[data-document-query]').fill('最后唯一命中');await page.waitForFunction(()=>document.querySelector('[data-document-count]').textContent==='1 / 1');
    check('workspace search remains in bounded preview',await page.evaluate(()=>activeTab().mode)==='preview' && (await page.locator('#markdownPreview .reading-page').textContent()).includes('最后唯一命中'));
    check('workspace match selected',await page.evaluate(()=>getSelection().toString())==='最后唯一命中');await page.keyboard.press('Escape');
    for(const mode of ['edit','split','preview']){
      await page.locator('[data-editor-mode="'+mode+'"]').click();await page.waitForTimeout(180);
      check('large readonly mode stays bounded '+mode,await page.locator('#editorContent textarea').count()===0 && await page.locator('#editorContent *').count()<1600);
      check('large readonly tail retained '+mode,(await page.locator('#editorContent').textContent()).includes('最后唯一命中'));
      check('mode never dirties original '+mode,await page.evaluate(()=>!activeTab().dirty && activeTab().draft)===large);
    }
    await page.evaluate(()=>{document.querySelector('#markdownPreview').scrollTop=0;toggleDocumentWindow();toggleDocumentWindow();});check('focus/workspace toggle preserves content',await page.evaluate(()=>activeTab().draft)===large);
    const beforeWorkspace=await heap();for(let i=0;i<12;i++){await open(large,false);await page.locator('#markdownPreview [data-read-last]').click();await page.evaluate(()=>{state.tabs=[];state.activeKey=null;renderWorkspace();});}
    await open(large,false);const afterWorkspace=await heap();evidence.workspaceHeap={before:beforeWorkspace,after:afterWorkspace,growth:afterWorkspace-beforeWorkspace};check('workspace reopening releases detached readers',afterWorkspace-beforeWorkspace<16*1024*1024);
    // Cancel an in-flight full scan by replacing the document. Its result must
    // not navigate the newly opened file or reopen a closed search bar.
    await page.locator('[data-action="find-document"]').click();await page.locator('[data-document-query]').fill('最后唯一命中');await open('new synthetic document',false);await page.waitForTimeout(350);check('late search result cannot affect replacement document',await page.evaluate(()=>activeTab().draft)==='new synthetic document' && await page.locator('.document-search').isHidden());
    check('no browser exceptions',errors.length===0);evidence.errors=errors;
  }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));if(process.env.YINGXU_LONG_READING_EVIDENCE)fs.writeFileSync(process.env.YINGXU_LONG_READING_EVIDENCE,JSON.stringify(evidence,null,2));}
  console.log(JSON.stringify({browser:evidence.browser,checks:evidence.checks.length,quickHeap:evidence.quickHeap,workspaceHeap:evidence.workspaceHeap}));
});
