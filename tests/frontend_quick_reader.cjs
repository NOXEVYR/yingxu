'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
function setup(){
  const nodes=new Map(),events={},windowEvents={},mounts=[];let receive,searchOptions,position=0;
  for(const key of ['#document','#filename','#mode','#notice','#find','#readerSearch'])nodes.set(key,{textContent:'',innerHTML:'',hidden:false,classList:{toggle(){},remove(){}},addEventListener(type,fn){this[type]=fn;}});
  const document={querySelector:key=>nodes.get(key),addEventListener:(key,fn)=>events[key]=fn};
  const context=vm.createContext({document,window:{scrollTo:(x,y)=>events.lastScroll=[x,y],addEventListener:(key,fn)=>windowEvents[key]=fn,chrome:{webview:{addEventListener:(key,fn)=>receive=fn}}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/markdown-preview.js'),'utf8'),context);
  const preview=context.window.YingXuPreview;
  // Controller contract fixture. The real model/render are used; DOM/layout is
  // covered by the browser suite, not simulated by these assertions.
  context.window.YingXuPreview={...preview,mount:options=>{
    mounts.push(options);position=options.offset;
    const chunk=options.model.pages[options.model.pageAt(position)],text=options.model.source.slice(chunk.from,chunk.to);
    if(options.source)options.parent.textContent=text;else options.parent.innerHTML=preview.render(text);
    return {getOffset:()=>position,destroy:()=>{},revealMatch:match=>{position=match.from;return true;},revealAnchor:hash=>{events.lastAnchor=hash;return true;}};
  }};
  context.window.YingXuDocumentSearch={install:options=>{searchOptions=options;return {close(){},open(){events.searchOpened=true;}};}};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/quick-reader.js'),'utf8'),context);
  return {nodes,events,windowEvents,mounts,reveal:match=>searchOptions.onReveal(match),setPosition:value=>position=value,send:value=>receive({data:value})};
}
test('Markdown is escaped and formatted while file names remain text',()=>{
  const s=setup();s.send({name:'<img>.md',markdown:true,content:'# 标题\r\n**粗体**\r\n<script>alert(1)</script>\n![x](https://remote/a.png)'});
  assert.equal(s.nodes.get('#filename').textContent,'<img>.md');
  const html=s.nodes.get('#document').innerHTML;assert.match(html,/<h1>标题<\/h1>/);assert.match(html,/<strong>粗体<\/strong>/);assert.doesNotMatch(html,/<script|<img/);
});
test('small source view retains exact text including mixed line endings',()=>{
  const s=setup(),content='# 标题\r\n'+ '正文\n'.repeat(30)+'最后\r一行';s.send({name:'small.md',markdown:true,content});
  s.nodes.get('#mode').click();assert.equal(s.nodes.get('#document').textContent,content);assert.equal(s.nodes.get('#notice').textContent,'');s.nodes.get('#mode').click();assert.match(s.nodes.get('#document').innerHTML,/<h1>标题/);
});
test('plain text does not interpret Markdown or HTML',()=>{
  const s=setup(),content='# 原文\r\n<b>not html</b>\r\n';s.send({name:'文本.txt',markdown:false,content});assert.equal(s.nodes.get('#document').textContent,content);assert.equal(s.nodes.get('#mode').hidden,true);
});
test('malformed host messages leave the current document intact',()=>{
  const s=setup();s.send({name:'a.txt',markdown:false,content:'保留'});for(const value of [null,{}, {name:'evil',markdown:'true',content:'replace'}])s.send(value);assert.equal(s.nodes.get('#document').textContent,'保留');
});
test('links cannot navigate away from the reader',()=>{
  const s=setup();let cancelled=false;s.events.click({target:{closest:()=>({getAttribute:()=> 'https://example.invalid'})},preventDefault:()=>cancelled=true});assert.equal(cancelled,true);assert.equal(s.events.lastAnchor,undefined);
});

test('ordinary text remains one continuous document, including after search',()=>{
  const s=setup(),content=('normal paragraph\n\n').repeat(1500);s.send({name:'ordinary.md',markdown:true,content});
  assert.equal(s.mounts[0].compact,true);assert.equal(s.mounts[0].model.pages.length,1);assert.equal(s.nodes.get('#notice').textContent,'');
  s.reveal({from:24000,to:24006});assert.equal(s.mounts.length,1,'search must not replace the reader with the old pagination policy');
});

test('source toggle retains current offset and a replacement file resets it',()=>{
  const s=setup();s.send({name:'a.md',markdown:true,content:('line\n\n').repeat(2000)});s.setPosition(5000);s.nodes.get('#mode').click();
  assert.equal(s.mounts.at(-1).offset,5000);assert.equal(s.mounts.at(-1).source,true);
  s.send({name:'b.txt',markdown:false,content:'replacement'});assert.equal(s.mounts.at(-1).offset,0);assert.deepEqual(s.events.lastScroll,[0,0]);
});

test('internal headings route through bounded reader while navigation remains blocked',()=>{
  const s=setup();s.send({name:'a.md',markdown:true,content:'# 标题\ntext'});let cancelled=false;
  s.events.click({target:{closest:()=>({getAttribute:()=> '#%E6%A0%87%E9%A2%98'})},preventDefault:()=>cancelled=true});
  assert.equal(cancelled,true);assert.equal(s.events.lastAnchor,'#%E6%A0%87%E9%A2%98');
});

test('only very long documents show a segmentation notice and close releases the reader',()=>{
  const s=setup();s.send({name:'large.txt',markdown:false,content:('synthetic paragraph '.repeat(50)+'\n\n').repeat(600)});
  assert.ok(s.mounts.at(-1).model.pages.length>1);assert.match(s.nodes.get('#notice').textContent,/内容较长/);
  s.windowEvents.pagehide();assert.equal(s.reveal({from:1,to:2}),undefined);
});
