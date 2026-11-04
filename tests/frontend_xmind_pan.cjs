'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const sourcePath=process.env.YINGXU_XMIND_PAN_SOURCE?path.resolve(process.env.YINGXU_XMIND_PAN_SOURCE):path.join(__dirname,'../frontend/xmind-editor.js');
const source=fs.readFileSync(sourcePath,'utf8');

// Run the actual registered interaction handlers, with only the browser event and
// painting services replaced. This does not simulate native hit-testing or DPI.
const releaseStart=source.indexOf('    function releasePointer(id) {');
const start=releaseStart>=0?releaseStart:source.indexOf('    function endPan() {');
const end=source.indexOf("    listen(root, 'copy'",start);
assert.ok(start>=0&&end>start,'interaction handlers must be located');
const handlers=source.slice(start,end);
const listenDeclaration=source.match(/^    const listen = .*;$/m)[0];
const zoomFunction=source.slice(source.indexOf('    function zoomAt('),source.indexOf('    function reveal('));
const keyupLine=source.match(/^    listen\(root, 'keyup'.*;$/m)[0];
const returnLine=source.match(/^    return \{isComposing:.*;$/m)[0];

class Events {
  constructor(){this.listeners=new Map();}
  addEventListener(type,fn,options={}){
    const rows=this.listeners.get(type)||[];rows.push({fn,options});this.listeners.set(type,rows);
    options.signal?.addEventListener('abort',()=>this.listeners.set(type,(this.listeners.get(type)||[]).filter(row=>row.fn!==fn)),{once:true});
  }
  fire(type,event={}){
    const value={pointerId:7,button:1,buttons:4,clientX:100,clientY:100,deltaX:0,deltaY:0,deltaMode:0,defaultPrevented:false,stopped:false,
      preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...event};
    for(const {fn} of [...(this.listeners.get(type)||[])])fn(value);
    return value;
  }
}
function target(kind='blank'){
  return {kind,closest(selector){
    if(kind==='topic'&&selector.includes('.xmind-topic'))return this;
    if(['input','textarea','select','button'].includes(kind)&&selector.split(',').includes(kind))return this;
    if(kind==='editable'&&selector.includes('[contenteditable=true]'))return this;
    return null;
  }};
}
function harness({captureFails=false,releaseFails=false}={}){
  const document=new Events(),window=new Events(),stage=new Events(),root=new Events(),classes=new Set(),captured=new Set(),effects={paint:0,view:0,finishedEdit:0,focus:0,selectionWrites:0,rootRemoved:false};
  stage.clientWidth=800;stage.clientHeight=600;
  stage.classList={add:name=>classes.add(name),remove:name=>classes.delete(name)};
  stage.focus=()=>effects.focus++;
  stage.getBoundingClientRect=()=>({left:20,top:30,width:800,height:600});
  stage.setPointerCapture=id=>{if(captureFails)throw Error('synthetic capture unavailable');captured.add(id);};
  stage.hasPointerCapture=id=>captured.has(id);
  stage.releasePointerCapture=id=>{captured.delete(id);if(releaseFails)throw Error('synthetic view detached');};
  root.remove=()=>{effects.rootRemoved=true;};
  window.getSelection=()=>({removeAllRanges(){effects.selectionCleared=true;}});
  const context=vm.createContext({document,window,stage,root,AbortController,console,effects,
    menu:{hidden:true,contains:()=>false},marqueeBox:{hidden:true,style:{}},stats:{},search:{focus(){}},
    observer:{disconnect(){}},appearanceObserver:{disconnect(){}},
    paint:()=>effects.paint++,viewChanged:()=>effects.view++,finishEdit:()=>effects.finishedEdit++,
    setSelection:()=>effects.selectionWrites++,controls(){},
    clamp:(value,low,high)=>Math.max(low,Math.min(high,value))});
  vm.runInContext(`
    let pan=null,marquee=null,space=false,x=30,y=40,zoom=1,destroyed=false,composing=false;
    let selection=new Set(['selected']),selected='selected',positions=new Map(),entries=[];
    const abort=new AbortController(),signal=abort.signal;
    function ready(){return !destroyed&&!composing;}
    function getViewState(){return {x,y,zoom,selection:[...selection]};}
    ${listenDeclaration}
    ${zoomFunction}
    ${handlers}
    ${keyupLine}
    const editor=(()=>{${returnLine}})();
    globalThis.fixture={editor,state:()=>({x,y,zoom,panning:!!pan,marquee:!!marquee,space,selected:[...selection]}),
      setCamera:(next)=>{({x,y,zoom}=next);},setSpace:(value)=>{space=value;},setComposing:(value)=>{composing=value;}};
  `,context);
  return {document,window,stage,root,classes,captured,effects,...context.fixture};
}
const camera=h=>({x:h.state().x,y:h.state().y,zoom:h.state().zoom});

test('middle pan starts on blank and topic targets without changing text focus or selection',()=>{
  for(const kind of ['blank','topic','textarea','button']){
    const h=harness();const before=JSON.stringify(h.state().selected);
    const event=h.stage.fire('pointerdown',{target:target(kind)});
    assert.ok(event.defaultPrevented&&event.stopped&&h.state().panning,kind);
    assert.ok(h.captured.has(7));assert.ok(h.classes.has('panning'));
    h.document.fire('pointermove',{clientX:125,clientY:80,target:target('outside')});
    assert.deepEqual(camera(h),{x:55,y:20,zoom:1});
    assert.equal(h.effects.finishedEdit,0);assert.equal(h.effects.focus,0);
    assert.equal(h.effects.selectionWrites,0);assert.equal(JSON.stringify(h.state().selected),before);
    h.document.fire('pointerup',{buttons:0,target:target('outside')});
    assert.equal(h.state().panning,false);assert.equal(h.captured.size,0);
  }
});

test('captured or fallback movement uses viewport CSS pixels at each world zoom',()=>{
  for(const captureFails of [false,true])for(const zoom of [.2,.5,1,2,4]){
    const h=harness({captureFails});h.setCamera({x:12,y:-9,zoom});
    h.stage.fire('pointerdown',{target:target('topic'),clientX:50,clientY:70});
    h.document.fire('pointermove',{target:target('outside'),clientX:90,clientY:85});
    assert.deepEqual(camera(h),{x:52,y:6,zoom});
    h.document.fire('pointerup',{target:target('outside'),buttons:0});
    h.document.fire('pointermove',{clientX:500,clientY:500,buttons:4});
    assert.deepEqual(camera(h),{x:52,y:6,zoom});
  }
});

test('middle release ends pan even when the left button remains pressed',()=>{
  const h=harness();h.stage.fire('pointerdown',{target:target('topic')});
  h.document.fire('pointermove',{buttons:5,clientX:120,clientY:130});
  assert.deepEqual(camera(h),{x:50,y:70,zoom:1});
  const released=h.document.fire('pointermove',{button:1,buttons:1,clientX:180,clientY:190});
  assert.equal(h.state().panning,false);assert.equal(released.defaultPrevented,false);
  assert.deepEqual(camera(h),{x:50,y:70,zoom:1});
});

test('unrelated pointers do not move or end the active pan',()=>{
  const h=harness();h.stage.fire('pointerdown',{target:target('topic')});
  h.document.fire('pointermove',{pointerId:8,clientX:600,clientY:600});
  h.document.fire('pointercancel',{pointerId:8});h.stage.fire('lostpointercapture',{pointerId:8});
  assert.equal(h.state().panning,true);assert.deepEqual(camera(h),{x:30,y:40,zoom:1});
  h.stage.fire('lostpointercapture',{pointerId:7});assert.equal(h.state().panning,false);
});

test('cancel, blur, page hide, hidden document and destroy end pan safely',()=>{
  for(const reason of ['pointercancel','blur','pagehide','visibilitychange','destroy']){
    const h=harness({releaseFails:true});h.setSpace(true);
    h.stage.fire('pointerdown',{target:target('topic')});
    if(reason==='destroy')h.editor.destroy();
    else if(reason==='visibilitychange'){h.document.hidden=true;h.document.fire(reason);}
    else if(reason==='pointercancel')h.document.fire(reason);
    else h.window.fire(reason);
    assert.equal(h.state().panning,false,reason);assert.ok(!h.classes.has('panning'));
    const before=camera(h);h.document.fire('pointermove',{clientX:400,clientY:400});assert.deepEqual(camera(h),before);
    if(reason!=='pointercancel')assert.equal(h.state().space,false);
    if(reason==='destroy'){
      assert.equal(h.effects.rootRemoved,true);assert.equal(h.document.listeners.get('pointermove').length,0);
      h.editor.destroy();
    }
  }
});

test('left text/control input remains untouched even with a stale Space shortcut',()=>{
  for(const space of [false,true])for(const kind of ['input','textarea','select','button','editable']){
    const h=harness();h.setSpace(space);
    const event=h.stage.fire('pointerdown',{target:target(kind),button:0,buttons:1});
    assert.equal(event.defaultPrevented,false,kind);assert.equal(event.stopped,false);
    assert.equal(h.state().panning,false);assert.equal(h.state().marquee,false);
    assert.equal(h.effects.finishedEdit,0);assert.equal(h.effects.focus,0);assert.equal(h.effects.selectionWrites,0);
  }
  const h=harness(),event=h.stage.fire('pointerdown',{target:target('topic'),button:0,buttons:1});
  assert.equal(event.defaultPrevented,false);assert.equal(h.state().panning,false);
});

test('Space plus left drag remains available and ends when Space is released',()=>{
  const h=harness();h.setSpace(true);
  h.stage.fire('pointerdown',{target:target('blank'),button:0,buttons:1});
  h.document.fire('pointermove',{button:0,buttons:1,clientX:145,clientY:125});
  assert.deepEqual(camera(h),{x:75,y:65,zoom:1});
  h.root.fire('keyup',{key:' '});assert.equal(h.state().panning,false);assert.equal(h.state().space,false);
  h.document.fire('pointermove',{button:0,buttons:1,clientX:200,clientY:200});assert.deepEqual(camera(h),{x:75,y:65,zoom:1});
});

test('middle autoscroll is suppressed while ordinary wheel and Ctrl wheel retain routing',()=>{
  const h=harness();
  for(const name of ['mousedown','auxclick']){
    assert.equal(h.stage.fire(name,{button:1}).defaultPrevented,true);
    assert.equal(h.stage.fire(name,{button:0}).defaultPrevented,false);
    assert.ok(h.stage.listeners.get(name)[0].options.capture);
  }
  assert.equal(h.stage.fire('wheel',{deltaY:12}).defaultPrevented,true);
  assert.deepEqual(camera(h),{x:30,y:28,zoom:1});
  h.stage.fire('wheel',{deltaY:-100,ctrlKey:true,clientX:100,clientY:100});
  assert.ok(h.state().zoom>1);const before=camera(h);
  h.stage.fire('pointerdown',{target:target('topic')});h.document.fire('pointermove',{clientX:115,clientY:120});
  assert.equal(h.state().x,before.x+15);assert.equal(h.state().y,before.y+20);assert.equal(h.state().zoom,before.zoom);
});

test('Space-ready cursor styling does not globally disable text selection',()=>{
  const css=fs.readFileSync(path.join(path.dirname(sourcePath),'xmind-editor.css'),'utf8');
  const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(match=>match[1].includes('.pan-ready'));
  assert.ok(rules.length);
  for(const rule of rules)assert.doesNotMatch(rule[2],/user-select\s*:\s*none/i,'Space alone must not disable selecting an inline editor');
});
