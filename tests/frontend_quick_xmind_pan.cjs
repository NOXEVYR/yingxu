'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const {bindMiddlePan,positionCanvas}=require('../frontend/quick-xmind.js');

class Target {
 constructor(){this.handlers=new Map();}
 addEventListener(type,handler,options){if(!this.handlers.has(type))this.handlers.set(type,[]);this.handlers.get(type).push({handler,options});}
 removeEventListener(type,handler){this.handlers.set(type,(this.handlers.get(type)||[]).filter(row=>row.handler!==handler));}
 emit(type,values={}){const event={type,pointerId:7,pointerType:'mouse',button:1,buttons:4,clientX:100,clientY:80,target:this,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...values};for(const {handler} of [...(this.handlers.get(type)||[])])handler(event);return event;}
 listenerCount(){return [...this.handlers.values()].reduce((n,rows)=>n+rows.length,0);}
}
class Element extends Target {
 constructor(tag='div'){super();this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.dataset={};this.classes=new Set();this.classList={add:name=>this.classes.add(name),remove:name=>this.classes.delete(name),contains:name=>this.classes.has(name),toggle:(name,force)=>{if(force===undefined)force=!this.classes.has(name);if(force)this.classes.add(name);else this.classes.delete(name);}};this.style={values:{},setProperty:(name,value)=>{this.style.values[name]=value;}};this.captured=new Set();this.released=[];this.scrollLeft=0;this.scrollTop=0;this.clientWidth=600;this.clientHeight=400;this.value='';this.textContent='';this.hidden=false;}
 setAttribute(name,value){this.attributes[name]=value;}
 appendChild(child){this.children.push(child);return child;}
 append(...children){children.forEach(child=>this.appendChild(child));}
 replaceChildren(...children){this.children=[...children];}
 focus(){this.focused=true;}
 select(){this.selected=true;}
 scrollIntoView(options){this.revealed=options;}
 setPointerCapture(id){if(this.failCapture)throw Error('synthetic unsupported capture');this.captured.add(id);}
 hasPointerCapture(id){return this.captured.has(id);}
 releasePointerCapture(id){this.captured.delete(id);this.released.push(id);this.emit('lostpointercapture',{pointerId:id});}
}
function fixture(){const viewport=new Element(),doc=new Target(),win=new Target();doc.hidden=false;win.devicePixelRatio=2.5;win.visualViewport={scale:1.75};let enabled=true;const pan=bindMiddlePan(viewport,doc,win,()=>enabled);return{viewport,doc,win,pan,disable:()=>enabled=false};}

test('middle drag uses capture and CSS coordinates without reapplying display/page zoom',()=>{
 const f=fixture();f.viewport.scrollLeft=200;f.viewport.scrollTop=160;
 const down=f.viewport.emit('pointerdown');assert.ok(down.defaultPrevented&&down.stopped);assert.ok(f.viewport.hasPointerCapture(7));assert.ok(f.viewport.classList.contains('panning'));
 const move=f.doc.emit('pointermove',{clientX:130,clientY:105});assert.ok(move.defaultPrevented);assert.equal(f.viewport.scrollLeft,170);assert.equal(f.viewport.scrollTop,135);
 f.doc.emit('pointermove',{clientX:115,clientY:65});assert.equal(f.viewport.scrollLeft,185);assert.equal(f.viewport.scrollTop,175);
 f.doc.emit('pointerup',{buttons:0});assert.equal(f.pan.isPanning(),false);assert.deepEqual(f.viewport.released,[7]);assert.equal(f.viewport.classList.contains('panning'),false);
});
test('small trees start inside canvas margins so a right/down drag is not clamped at zero',()=>{
 const f=fixture();positionCanvas(f.viewport);
 assert.equal(f.viewport.style.values['--pan-space-x'],'600px');assert.equal(f.viewport.style.values['--pan-space-y'],'400px');assert.equal(f.viewport.scrollLeft,600);assert.equal(f.viewport.scrollTop,400);
 f.viewport.emit('pointerdown');f.doc.emit('pointermove',{clientX:250,clientY:180});assert.equal(f.viewport.scrollLeft,450);assert.equal(f.viewport.scrollTop,300);
 f.doc.emit('pointermove',{clientX:40,clientY:30});assert.equal(f.viewport.scrollLeft,660);assert.equal(f.viewport.scrollTop,450);
 const css=fs.readFileSync(path.join(__dirname,'../frontend/quick-xmind.css'),'utf8');assert.match(css,/min-width:calc\(100% \+ var\(--pan-space-x,0px\)\*2\)/);assert.match(css,/min-height:calc\(100% \+ var\(--pan-space-y,0px\)\*2\)/);
});
test('left/right/touch gestures and normal text selection stay unhandled',()=>{
 const f=fixture();
 for(const [button,buttons,pointerType] of [[0,1,'mouse'],[2,2,'mouse'],[0,1,'touch'],[1,4,'pen']]){const down=f.viewport.emit('pointerdown',{button,buttons,pointerType});assert.equal(down.defaultPrevented,false);assert.equal(f.pan.isPanning(),false);}
 for(const type of ['mousedown','auxclick']){assert.equal(f.viewport.emit(type,{button:0,buttons:1}).defaultPrevented,false);assert.equal(f.viewport.emit(type,{button:1}).defaultPrevented,true);}
 f.disable();assert.equal(f.viewport.emit('pointerdown').defaultPrevented,false);assert.equal(f.pan.isPanning(),false);
});
test('capture failure retains document fallback, ignores another pointer, and releases outside the viewport',()=>{
 const f=fixture();f.viewport.failCapture=true;f.viewport.scrollLeft=200;f.viewport.emit('pointerdown');
 f.doc.emit('pointermove',{pointerId:99,clientX:150});assert.equal(f.viewport.scrollLeft,200);
 f.doc.emit('pointermove',{target:new Element(),clientX:140});assert.equal(f.viewport.scrollLeft,160);
 f.doc.emit('pointerup',{target:new Element(),button:1,buttons:0});assert.equal(f.pan.isPanning(),false);
 f.doc.emit('pointermove',{clientX:300});assert.equal(f.viewport.scrollLeft,160);
});
test('releasing middle cancels even if another button remains pressed',()=>{
 const f=fixture();f.viewport.scrollLeft=200;f.viewport.emit('pointerdown');
 f.doc.emit('pointermove',{buttons:1,clientX:140});assert.equal(f.pan.isPanning(),false);assert.equal(f.viewport.scrollLeft,200);
 f.viewport.emit('pointerdown');f.doc.emit('pointerup',{button:0,buttons:4});assert.equal(f.pan.isPanning(),true);
 f.doc.emit('pointerup',{button:1,buttons:1});assert.equal(f.pan.isPanning(),false);
});
test('capture loss/cancel, blur, pagehide, hidden document, resize and wheel end dragging without taking wheel defaults',()=>{
 for(const end of ['pointercancel','lostpointercapture','blur','pagehide','visibilitychange','resize','wheel']){
  const f=fixture();f.viewport.emit('pointerdown');
  if(end==='pointercancel')f.doc.emit(end);else if(end==='lostpointercapture')f.viewport.emit(end);else if(end==='visibilitychange'){f.doc.hidden=true;f.doc.emit(end);}else if(end==='wheel'){const e=f.viewport.emit(end,{ctrlKey:true,deltaY:-120});assert.equal(e.defaultPrevented,false);assert.equal(e.stopped,false);}else f.win.emit(end);
  assert.equal(f.pan.isPanning(),false,end);assert.equal(f.viewport.classList.contains('panning'),false,end);
 }
 const f=fixture();f.viewport.emit('pointerdown');f.viewport.emit('lostpointercapture',{pointerId:99});assert.equal(f.pan.isPanning(),true);f.pan.cancel();
});
test('destroy/unload release capture and remove document and window listeners',()=>{
 for(const close of ['destroy','unload']){const f=fixture();f.viewport.emit('pointerdown');if(close==='destroy')f.pan.destroy();else f.win.emit('unload');assert.equal(f.pan.isPanning(),false);assert.equal(f.viewport.listenerCount()+f.doc.listenerCount()+f.win.listenerCount(),0);f.pan.destroy();f.viewport.emit('pointerdown');assert.equal(f.pan.isPanning(),false);}
});

function pageFixture(){
 const doc=new Target(),win=new Target(),host=new Target(),nodes=new Map();doc.hidden=false;doc.activeElement=null;
 for(const id of ['sheets','query','previous','next','copy','searchCount','notice','viewport','tree','summary','status','empty'])nodes.set(id,new Element(id==='query'?'input':'div'));
 doc.querySelector=selector=>nodes.get(selector.slice(1));doc.createElement=tag=>new Element(tag);win.chrome={webview:host};win.getSelection=()=> 'existing selected text';
 const context={document:doc,window:win,module:{exports:{}},setTimeout,clearTimeout,Uint8Array,console};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../frontend/quick-xmind.js'),'utf8'),context);
 const payload={kind:'xmind',format:'json',name:'synthetic.xmind',sheets:[{title:'One',root:{title:'First',children:[]}},{title:'Two',root:{title:'Second',children:[]}}]};
 return{doc,win,host,nodes,payload,load:data=>host.emit('message',{data}),summary:()=>win.YingXuQuickXmind.summary()};
}
test('actual quick page cancels pan on sheet switch, document replacement, failed document and search reveal; source stays readonly',()=>{
 const p=pageFixture(),viewport=p.nodes.get('viewport'),original=JSON.stringify(p.payload);p.load(p.payload);
 const start=()=>{viewport.emit('pointerdown');assert.equal(viewport.classList.contains('panning'),true);};
 start();p.nodes.get('sheets').value='1';p.nodes.get('sheets').emit('change');assert.equal(viewport.classList.contains('panning'),false);assert.equal(p.summary().activeSheet,1);assert.equal(viewport.scrollLeft,600);
 start();p.load(p.payload);assert.equal(viewport.classList.contains('panning'),false);
 start();p.nodes.get('query').value='First';p.nodes.get('query').emit('input');assert.equal(viewport.classList.contains('panning'),false);assert.equal(p.summary().matchCount,1);
 start();p.load({kind:'invalid'});assert.equal(viewport.classList.contains('panning'),false);assert.equal(p.summary().ready,false);
 const down=viewport.emit('pointerdown');assert.equal(down.defaultPrevented,false);assert.equal(JSON.stringify(p.payload),original);
});
