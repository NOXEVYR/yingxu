'use strict';
// Real mouse input + pixels: DOM ranges and computed selection colors alone
// cannot detect an opaque CodeMirror line painted above its selection layer.
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let chromium;try{({chromium}=require('playwright'));}catch{}
test('reading selection remains visible and copyable across modes and palettes',async t=>{
  if(!chromium){t.skip('Install Playwright in the development environment for real mouse/pixel checks');return;}
  const browserPath=[process.env.YINGXU_TEST_BROWSER,chromium.executablePath(),'/usr/bin/chromium'].find(p=>p&&fs.existsSync(p));
  if(!browserPath){t.skip('An existing Chromium browser is required; no download occurs');return;}
  const front=path.join(process.env.YINGXU_TEST_SOURCE_ROOT||path.join(__dirname,'..'),'frontend');
  const output=process.env.YINGXU_SELECTION_EVIDENCE;
  if(output)fs.mkdirSync(output,{recursive:true});
  const server=http.createServer((req,res)=>{
    const name=req.url==='/'?'index.html':req.url.slice(1).split('?')[0],file=path.resolve(front,name);
    if(!file.startsWith(front+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    let body=fs.readFileSync(file);if(name==='app.js')body=body.toString().replace(/boot\(\);\s*$/,'');
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');res.end(body);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let browser;const results=[];
  try{
    browser=await chromium.launch({executablePath:browserPath,headless:true});
    const context=await browser.newContext({viewport:{width:1280,height:900},permissions:['clipboard-read','clipboard-write']});
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.goto('http://127.0.0.1:'+server.address().port);
    const draft='中文阅读 Selection sample 123 中英混排文字用于同一行拖选测试。\n第二行用于跨行测试 Second line.\n\n> 引用段落选择 Quote sample\n\n普通段落 **粗体选择** 与 `inline code` 文字。\n\n'+Array(60).fill('长文滚动测试 Scroll testing.').join('\n');
    await page.evaluate(async draft=>{
      document.querySelector('#startupScreen').remove();state.bootstrap={capabilities:{lazy_markdown:true}};applyAppearance();wireEvents();
      api=async()=>({id:'a'.repeat(32),name:'合成选择测试.md',kind:'markdown',path:'C:/synthetic/selection.md',external:true,content:{editable:true,content:draft,etag:'fixture'}});
      await openExternal('a'.repeat(32));
    },draft);
    const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    async function mode(value){await page.evaluate(value=>{activeTab().mode=value;renderEditorToolbar(activeTab());renderEditorBody(activeTab());},value);await page.waitForTimeout(150);await settle();}
    async function point(selector,text,offset){return page.evaluate(({selector,text,offset})=>{
      const element=[...document.querySelectorAll(selector)].find(n=>n.textContent.includes(text));if(!element)throw Error('Missing text: '+text);
      let position=element.textContent.indexOf(text)+offset;const walk=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);let node;
      while(node=walk.nextNode()){if(position<=node.length){const range=document.createRange();range.setStart(node,position);range.collapse(true);const r=range.getBoundingClientRect();return {x:r.x,y:r.y+r.height/2};}position-=node.length;}
      throw Error('Missing offset');
    },{selector,text,offset});}
    async function drag(selector,text,backward=false,cross=false){
      await page.evaluate(()=>{const s=getSelection();if(s.rangeCount)s.collapseToStart();});await settle();
      const focus=await point(selector,text,0);await page.mouse.click(focus.x+.1,focus.y);await settle();
      const a=await point(selector,text,0),b=cross?await point(selector,'第二行用于跨行测试 Second line.',12):await point(selector,text,text.length);
      const [start,end]=backward?[b,a]:[a,b];await page.mouse.move(start.x+.1,start.y);await page.mouse.down();await page.mouse.move(end.x+.1,end.y,{steps:12});await settle();
    }
    async function visible(name,native=false){
      const selection=await page.evaluate(()=>{const s=getSelection(),range=s.rangeCount&&s.getRangeAt(0);return {text:s.toString(),rects:range?[...range.getClientRects()].map(r=>({x:r.x,y:r.y,width:r.width,height:r.height})):[]};});
      assert.ok(selection.text.length,name+' has a real DOM selection');
      const rect=selection.rects.find(r=>r.width>30&&r.height>8&&r.x>=0&&r.y>=0&&r.y+r.height<900);assert.ok(rect,name+' has visible geometry: '+JSON.stringify(selection));
      const clip={x:Math.ceil(rect.x),y:Math.ceil(rect.y),width:Math.floor(rect.width)-2,height:Math.floor(rect.height)-1};
      const painted=await page.screenshot({clip});
      const hide=await page.addStyleTag({content:native?'::selection{background:transparent!important;color:inherit!important}':'.cm-selectionLayer{visibility:hidden!important}'});
      const hidden=await page.screenshot({clip});await hide.evaluate(n=>n.remove());
      const pixels=await page.evaluate(async({a,b})=>{
        async function decode(base64){const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,img.width,img.height).data;}
        const p=await decode(a),q=await decode(b);let changed=0,total=0;for(let i=0;i<p.length;i+=4){const delta=Math.abs(p[i]-q[i])+Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+2]-q[i+2]);if(delta>18)changed++;total+=delta/3;}return {changedRatio:changed/(p.length/4),meanDelta:total/(p.length/4)};
      },{a:painted.toString('base64'),b:hidden.toString('base64')});
      results.push({name,text:selection.text,...pixels});
      if(output&&(/swiss-live-forward|swiss-live-quote|swiss-preview-forward/.test(name)))await page.screenshot({path:path.join(output,name+'.png')});
      assert.ok(pixels.changedRatio>.25&&pixels.meanDelta>8,name+' visible selection pixels: '+JSON.stringify(pixels));
      return selection.text;
    }
    const phrase='中文阅读 Selection sample 123';
    for(const theme of ['swiss','graphite','paper','pine','ocean','plum']){
      await page.evaluate(theme=>document.documentElement.dataset.appearance=theme,theme);
      for(const value of ['live','edit','preview','split']){
        await mode(value);const native=value==='preview',selector=native?'#markdownPreview p':'.cm-line';
        for(const backward of [false,true]){
          await drag(selector,phrase,backward);const name=theme+'-'+value+'-'+(backward?'backward':'forward');
          assert.equal(await visible(name,native),phrase);await page.mouse.up();
          await page.keyboard.press('Control+c');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),phrase,name+' clipboard');
        }
        await drag(selector,phrase,false,true);await visible(theme+'-'+value+'-cross-line',native);await page.mouse.up();
        const word=await point(selector,'Selection',3);await page.mouse.dblclick(word.x,word.y);
        const selectedWord=await visible(theme+'-'+value+'-double-click',native);
        // Windows Chromium native word selection can include its trailing space.
        // CodeMirror selection must still match the exact word on every platform.
        if(native&&process.platform==='win32')assert.match(selectedWord,/^Selection ?$/);
        else assert.equal(selectedWord,'Selection');
      }
      await mode('live');
      for(const [label,phrase] of [['quote','引用段落选择 Quote sample'],['code','inline code'],['bold','粗体选择']]){
        // Focus first so live-preview source marks have settled before measuring.
        await page.locator('.cm-content').click({position:{x:40,y:10}});await settle();
        await drag('.cm-line',phrase);assert.equal(await visible(theme+'-live-'+label),phrase);await page.mouse.up();
      }
    }
    await mode('live');await drag('.cm-line',phrase);await page.mouse.up();
    const before=await page.evaluate(()=>activeTab().markdownEditor.getSelection());
    await page.evaluate(()=>document.querySelector('[data-action="toggle-document-window"]').focus());await settle();
    await visible('blur-preserves-selection');assert.deepEqual(await page.evaluate(()=>activeTab().markdownEditor.getSelection()),before);
    await page.evaluate(()=>{document.querySelector('#appDialog').showModal();document.querySelector('#appDialog').close();activeTab().markdownEditor.focus();});await settle();await visible('dialog-return-selection');
    await page.evaluate(()=>{document.querySelector('.cm-scroller').scrollTop=420;});await settle();await page.evaluate(()=>{document.querySelector('.cm-scroller').scrollTop=0;});await settle();await visible('scroll-return-selection');
    await page.keyboard.press('Control+c');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),phrase);
    await page.keyboard.press('Control+f');
    await page.locator('[data-document-query]').fill('Selection');await page.waitForTimeout(160);
    await page.keyboard.press('Escape');await page.evaluate(()=>activeTab().markdownEditor.focus());await settle();
    assert.equal(await visible('search-return-selection'),'Selection');
    assert.equal(await page.evaluate(()=>activeTab().draft),draft,'selection, copy, focus and scrolling never modify draft');
    assert.deepEqual(errors,[]);console.log(JSON.stringify({browser:browser.version(),checks:results.length,minChangedRatio:Math.min(...results.map(r=>r.changedRatio)),minMeanDelta:Math.min(...results.map(r=>r.meanDelta))}));
  }finally{
    if(output)fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
    if(browser)await browser.close();await new Promise(r=>server.close(r));
  }
});
