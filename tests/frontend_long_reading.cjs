'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const context={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../frontend/markdown-preview.js'),'utf8'),context);
const {createDocument,render,PAGE_CHARACTERS,PAGE_LINES}=context.window.YingXuPreview;
const {findMatches,findMatchesAsync,SEARCH_CHUNK}=require('../frontend/document-search.js');
function chapters(count){return Array.from({length:count},(_,i)=>`## 第${i+1}章 合成章节\r\n\r\n${('合成正文，禁止用私人附件作夹具。'.repeat(90)+'\r\n').repeat(3)}章末-${i+1}\r\n`).join('')+'全文终点-Ω😀\r\n';}
for(const count of [59,60,61,137,1253])test(`${count} chapters remain complete and addressable with bounded pages`,()=>{
  const raw=chapters(count),model=createDocument(raw);
  assert.equal(model.headings.length,count);assert.equal(model.pages.map(p=>raw.slice(p.from,p.to)).join(''),raw);
  for(const p of model.pages){assert.ok(p.to-p.from<=PAGE_CHARACTERS);assert.ok(raw.slice(p.from,p.to).split(/\r\n|\r|\n/).length<=PAGE_LINES+1);}
  const offset=model.headings.at(-1),page=model.pages[model.pageAt(offset)];assert.ok(render(raw.slice(page.from,page.to)).includes('第'+count+'章'));
  assert.ok(render(raw.slice(model.pages.at(-1).from)).includes('全文终点-Ω😀'));
});
test('page boundaries preserve mixed newlines, surrogate pairs, giant lines and every byte of source',()=>{
  const raw='a'.repeat(PAGE_CHARACTERS-1)+'😀\r\n'+('b'.repeat(PAGE_CHARACTERS-1)+'\r\n')+'\r'.repeat(1000)+'最后';
  const model=createDocument(raw);assert.equal(model.pages.map(p=>model.source.slice(p.from,p.to)).join(''),raw);
  for(const p of model.pages.slice(1)){assert.ok(!/[\uDC00-\uDFFF]/.test(raw[p.from]));assert.ok(!(raw[p.from]==='\n'&&raw[p.from-1]==='\r'));}
});
test('fenced code continues across pages and its fake headings never enter the directory',()=>{
  const raw='## 正文\n```text\n'+('## 不是章节 <script>\n'.repeat(600))+'```\n## 结尾\n最后';
  const model=createDocument(raw);assert.equal(model.headings.length,2);
  const middle=model.pages[1],html=render(raw.slice(middle.from,middle.to),undefined,{code:middle.code});
  assert.match(html,/<pre><code>/);assert.doesNotMatch(html,/<h2>|<script>/);
});
test('full search finds the tail after two million characters and preserves chunk-spanning Unicode offsets',async()=>{
  const raw='a'.repeat(SEARCH_CHUNK-2)+'😀界标'+'z'.repeat(2200000)+'最后唯一命中';
  for(const query of ['😀界标','最后唯一命中']){
    const result=findMatches([{id:'a',text:raw}],query);assert.equal(result.limited,false);assert.equal(result.scanned,raw.length);assert.equal(result.matches.length,1);assert.equal(raw.slice(result.matches[0].from,result.matches[0].to),query);
  }
  let turns=0;const result=await findMatchesAsync([{text:raw}],'最后唯一命中',{yieldControl:async()=>{turns++;}});assert.ok(turns>30);assert.equal(result.matches.length,1);
  let cancelled=false;const stale=await findMatchesAsync([{text:raw}],'最后唯一命中',{cancelled:()=>cancelled,yieldControl:async()=>{cancelled=true;}});assert.equal(stale,null);
});
test('chunk overlap does not duplicate or change non-overlapping literal matches',()=>{
  const raw='x'.repeat(SEARCH_CHUNK-1)+'aaaaaa'+'x'.repeat(SEARCH_CHUNK)+'İıſKABC abc';
  assert.deepEqual(findMatches([{text:raw}],'aaa').matches.map(m=>m.from),[SEARCH_CHUNK-1,SEARCH_CHUNK+2]);
  assert.equal(findMatches([{text:raw}],'abc').matches.length,2);
});
module.exports={chapters};
