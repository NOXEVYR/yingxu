'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {test}=require('node:test');
const view=require('../frontend/quick-xmind.js');
const node=(title,children=[],fill=null,color=null)=>({id:'ignored',title,fill,color,children});
const payload=()=>({kind:'xmind',format:'json',name:'合成导图.xmind',notice:'只读结构',sheets:[{id:'one',title:'第一画布',root:node('中心',[node('黑底深字',[],'#16191c','#222222'),node('浅底浅字',[],'#fdfdfd','#ffffff')])},{id:'two',title:'第二画布',root:node('二号中心',[node('目标：中文关键字')])}]});
test('original source colors and text remain unchanged while unsafe contrast receives readable display colors',()=>{
 const original=payload(),before=JSON.stringify(original),model=view.prepareDocument(original);
 assert.equal(JSON.stringify(original),before);assert.equal(model.items.length,5);assert.equal(model.sheets.length,2);
 for(const item of model.items)assert.ok(view.contrastRatio(item.fill,item.color)>=4.5,item.title);
 assert.equal(model.items[1].fill,'#16191c');assert.equal(model.items[1].color,'#ffffff');assert.equal(model.items[2].fill,'#fdfdfd');assert.equal(model.items[2].color,'#000000');
});
test('safe original colors preserved and invalid CSS cannot escape color allowlist',()=>{
 assert.deepEqual(view.readableColors('#123456','#ffffff'),{fill:'#123456',color:'#ffffff'});
 assert.deepEqual(view.readableColors('url(https://example.invalid/image)','var(--evil)'),{fill:'#ffffff',color:'#242832'});
 assert.ok(view.contrastRatio('#777777',view.readableColors('#777777','#777777').color)>=4.5);
});
test('search crosses all sheets, keeps literal titles and has stable unique internal keys',()=>{
 const input=payload();input.sheets[1].root.children.push(node('<img src=x onerror=alert(1)>'));const model=view.prepareDocument(input);
 const match=view.searchDocument(model,'中文关键字');assert.equal(match.length,1);assert.equal(match[0].sheet,1);assert.equal(view.searchDocument(model,'[.*]').length,0);
 assert.equal(view.searchDocument(model,'<IMG').length,1);assert.equal(view.searchDocument(model,'').length,0);assert.equal(new Set(model.items.map(item=>item.key)).size,model.items.length);
 assert.equal(model.items.at(-1).title,'<img src=x onerror=alert(1)>');
});
test('invalid and oversized trees fail explicitly, never truncate accepted documents',()=>{
 assert.throws(()=>view.prepareDocument({kind:'xmind',format:'json',name:'x',sheets:[]}));
 const max=payload();max.sheets[0].root.title='x'.repeat(4096);assert.equal(view.prepareDocument(max).items[0].title.length,4096);max.sheets[0].root.title+='x';assert.throws(()=>view.prepareDocument(max));
 const nul=payload();nul.sheets[0].root.title='bad\0title';assert.throws(()=>view.prepareDocument(nul));
 const deep=payload();let tip=deep.sheets[0].root;for(let i=0;i<64;i++){tip.children=[node('level')];tip=tip.children[0];}assert.throws(()=>view.prepareDocument(deep));
 const wide=payload();wide.sheets[0].root.children=Array.from({length:4000},()=>node('topic'));assert.throws(()=>view.prepareDocument(wide));
 const many=payload();many.sheets=Array.from({length:33},()=>({title:'sheet',root:node('topic')}));assert.throws(()=>view.prepareDocument(many));
});
test('legacy XML structure notice and complete source titles remain available',()=>{
 const input=payload();input.format='xml';input.notice='旧版 XML：仅主题结构，图片与关系线未显示。';const model=view.prepareDocument(input);
 assert.equal(model.format,'xml');assert.equal(model.notice,input.notice);assert.equal(model.items.at(-1).title,'目标：中文关键字');
});
test('late or duplicate copy replies cannot finish a later request; document reset invalidates pending replies',()=>{
 const copy=view.createCopyTransaction(),first='a'.repeat(32),second='b'.repeat(32);
 assert.equal(copy.accept(first),false);assert.throws(()=>copy.begin('not-a-request'));
 copy.begin(first);assert.equal(copy.isPending(),true);assert.throws(()=>copy.begin(second));
 assert.equal(copy.accept(first),true); // The first request timed out.
 copy.begin(second);assert.equal(copy.accept(first),false);assert.equal(copy.accept(undefined),false);assert.equal(copy.isPending(),true);
 assert.equal(copy.accept(second),true);assert.equal(copy.accept(second),false);assert.equal(copy.isPending(),false);
 copy.begin(first);copy.clear();assert.equal(copy.accept(first),false);assert.equal(copy.isPending(),false);
});
test('page has a strict no-network policy, no editable surface and no duplicated zoom controls',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../frontend/quick-xmind.html'),'utf8'),js=fs.readFileSync(path.join(__dirname,'../frontend/quick-xmind.js'),'utf8');
 assert.match(html,/default-src 'none'/);assert.match(html,/connect-src 'none'/);assert.match(html,/img-src 'none'/);assert.doesNotMatch(html,/(?:contenteditable|<iframe|<img|100%|id="zoom")/i);
 assert.doesNotMatch(js,/\.innerHTML\s*=|fetch\(|XMLHttpRequest|window\.open|localStorage/);
 assert.match(js,/action:'copy-xmind',text:selected\.title/);assert.match(js,/String\(window\.getSelection\(\)\)/);
});
