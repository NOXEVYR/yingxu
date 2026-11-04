'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../frontend/markdown-preview.js'),'utf8'),context);
const preview=context.window.YingXuPreview;
const {createQuickDocument,createDocument,renderPage,render}=preview;
const {findMatches,findMatchesAsync}=require('../frontend/document-search.js');
const text=(characters)=>'正文'.repeat(Math.floor(characters/2))+(characters%2?'终':'');
function complete(raw){
  const model=createQuickDocument(raw);
  assert.equal(model.pages.map(p=>raw.slice(p.from,p.to)).join(''),raw);
  for(const page of model.pages){
    assert.ok(page.to-page.from<=preview.QUICK_MAX_CHARACTERS,JSON.stringify(page));
    assert.ok(!/[\uDC00-\uDFFF]/.test(raw[page.from]||''));
    assert.ok(!(raw[page.from]==='\n'&&raw[page.from-1]==='\r'));
  }
  return model;
}

test('ordinary documents stop inheriting the 16k/200-line workspace page size',()=>{
  const raw=('normal paragraph\r\n\r\n').repeat(1200),model=complete(raw);
  assert.equal(model.pages.length,1);assert.ok(createDocument(raw).pages.length>1);
  const page=renderPage(model,0);assert.match(page.html,/normal paragraph/);assert.equal(page.sourceFallback,false);
});

test('the complete 200k ordinary document is rendered past the old 140k snippet cutoff',()=>{
  for(const size of [139999,140000,140001,199999,200000]){
    const raw=text(size-10)+'TAIL-12345';const model=complete(raw);assert.equal(model.pages.length,1);
    const page=renderPage(model,0);assert.ok(page.html.includes('TAIL-12345'));assert.doesNotMatch(page.html,/交接摘要/);
  }
  assert.match(render('x'.repeat(140001)),/交接摘要/,'static handoff snippets retain their bound');
});

test('very long prose uses large segments, preserves paragraphs and reaches its tail',()=>{
  const paragraph=text(4998)+'\r\n\r\n',raw=paragraph.repeat(300)+'FINAL-Ω😀',model=complete(raw);
  assert.ok(model.pages.length>1);assert.ok(model.pages.length<12);
  for(const page of model.pages.slice(0,-1)){
    assert.ok(page.to-page.from>=190000);assert.equal(raw.slice(page.to-4,page.to),'\r\n\r\n');
  }
  assert.ok(renderPage(model,model.pages.length-1).html.includes('FINAL-Ω😀'));
});

test('ordinary fenced blocks stay intact and their fake headings are not indexed',()=>{
  const raw=text(180000)+'\n\n```text\n'+('## fake code title\n').repeat(1500)+'```\n\n## Real end\nlast';
  const model=complete(raw);assert.equal(model.headings.length,1);
  const start=raw.indexOf('```'),stop=raw.indexOf('```',start+3)+3;
  assert.equal(model.pageAt(start),model.pageAt(stop));
  const page=renderPage(model,model.pageAt(start));assert.match(page.html,/<pre/);assert.doesNotMatch(page.html,/<h2[^>]*>fake/);
});

test('the short tail after a complete code block does not become a tiny extra page',()=>{
  const raw='```text\n'+'code line\n'.repeat(5000)+'```\nTAIL';
  const model=complete(raw);assert.equal(model.pages.length,1);assert.match(renderPage(model,0).html,/TAIL/);
});

test('oversized blocks remain bounded, exact and explicitly use source continuation',()=>{
  for(const raw of [text(850000)+'END','```\r\n'+('😀代码\r\n').repeat(90000)+'```\r\nEND']){
    const model=complete(raw);assert.ok(model.pages.length>1);
    assert.ok(model.pages.some((_,i)=>renderPage(model,i).sourceFallback));
    const final=renderPage(model,model.pages.length-1);assert.ok((final.html||final.text).includes('END'));
  }
});

test('dense inline markup has a separate DOM budget and retains all raw text',()=>{
  const raw='*a* '.repeat(40000),model=complete(raw),page=renderPage(model,0);
  assert.equal(model.pages.length,1);assert.equal(page.sourceFallback,true);assert.equal(page.text,raw);assert.equal(page.html,null);
});

test('short-line documents stay bounded and table rows are not silently truncated',()=>{
  const raw='| A | B |\n| --- | --- |\n'+('| cell | value |\n').repeat(1500);
  const model=complete(raw);assert.equal(model.pages.length,1);
  const page=renderPage(model,0);assert.equal((page.html.match(/<tr(?:\s[^>]*)?>/g)||[]).length,1501);
  const many=complete('a\n'.repeat(18000));assert.ok(many.pages.length>1);
  assert.equal(many.pages.map((_,i)=>renderPage(many,i,{source:true}).text).join(''),'a\n'.repeat(18000));
});

test('full and cross-segment search retains UTF-16 offsets and cancellation',async()=>{
  const raw=(text(9998)+'\n\n').repeat(250)+'唯一结尾😀',model=complete(raw);
  const last=findMatches([{id:'document',text:raw}],'唯一结尾😀').matches[0];assert.equal(model.pageAt(last.from),model.pages.length-1);
  const cut=model.pages[1].from,needle=raw.slice(cut-4,cut+4),result=findMatches([{text:raw}],needle);
  assert.ok(result.matches.some(m=>m.from===cut-4));
  let cancelled=false;const pending=await findMatchesAsync([{text:raw}],'唯一结尾😀',{cancelled:()=>cancelled,yieldControl:async()=>{cancelled=true;}});assert.equal(pending,null);
});

test('source pages keep all CRLF/CR/LF and surrogate pairs byte-for-byte',()=>{
  const raw=(text(19997)+'😀\r\n\r中\n\n').repeat(40),model=complete(raw);
  assert.equal(model.pages.map((_,i)=>renderPage(model,i,{source:true}).text).join(''),raw);
});

test('repeated search results in a continuous paragraph select their own occurrence',()=>{
  const raw='same word same word same word',from=raw.lastIndexOf('same');
  assert.equal(preview.renderedMatchOffset(raw,0,raw,{from,to:from+4}),from);
  const formatted='**same** and same';
  assert.equal(preview.renderedMatchOffset(formatted,0,'same and same',{from:formatted.lastIndexOf('same'),to:formatted.length}),-1,'ambiguous rendered text must use exact source selection');
});
