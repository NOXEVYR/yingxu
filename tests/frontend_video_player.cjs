"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');

const abortBindings=new WeakMap();
class FakeClassList {
  constructor(values=[]){this.values=new Set(values);}
  add(value){this.values.add(value);}
  remove(value){this.values.delete(value);}
  contains(value){return this.values.has(value);}
  toggle(value){if(this.values.has(value)){this.values.delete(value);return false;}this.values.add(value);return true;}
}
class FakeElement {
  constructor(name='div',document=null){
    this.name=name;this.ownerDocument=document;this.classList=new FakeClassList();this.children=[];this.parentElement=null;
    this.handlers=new Map();this.attributes=new Map();this.dataset={};this._text='';this.value='';this.disabled=false;this.hidden=false;this.hover=false;
    const properties=new Map();this.style={setProperty:(key,value)=>properties.set(key,String(value)),getPropertyValue:key=>properties.get(key)||''};
  }
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  replaceChildren(...nodes){for(const child of this.children)child.parentElement=null;this.children=[];this.append(...nodes);}
  addEventListener(type,fn,{signal}={}){
    if(signal?.aborted)return;
    const rows=this.handlers.get(type)||[];rows.push(fn);this.handlers.set(type,rows);
    if(signal){let bindings=abortBindings.get(signal);if(!bindings){bindings=[];abortBindings.set(signal,bindings);signal.addEventListener('abort',()=>{for(const [node,event,handler] of bindings)node.handlers.set(event,(node.handlers.get(event)||[]).filter(f=>f!==handler));},{once:true});}bindings.push([this,type,fn]);}
  }
  emit(type,properties={}){
    const event={type,target:this,currentTarget:this,bubbles:true,cancelable:true,defaultPrevented:false,
      preventDefault(){if(this.cancelable)this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...properties};
    let node=this;
    while(node){event.currentTarget=node;for(const fn of [...(node.handlers.get(type)||[])])fn(event);if(event.stopped||!event.bubbles)break;node=node.parentElement;}
    return event;
  }
  dispatchEvent(event){return !this.emit(event.type,event).defaultPrevented;}
  setAttribute(name,value){
    value=String(value);this.attributes.set(name,value);
    if(name==='class')this.classList=new FakeClassList(value.split(/\s+/).filter(Boolean));
    if(name.startsWith('data-'))this.dataset[name.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=value;
    if(['value','min','max','step','type'].includes(name))this[name]=value;
    if(name==='hidden'||name==='disabled')this[name]=true;
  }
  getAttribute(name){return this.attributes.get(name)??null;}
  removeAttribute(name){this.attributes.delete(name);if(name==='hidden'||name==='disabled')this[name]=false;}
  set className(value){this.setAttribute('class',value);}
  set textContent(value){this._text=String(value);this.replaceChildren();}
  get textContent(){return this._text+this.children.map(node=>node.textContent).join('');}
  set innerHTML(value){
    // Parse the actual production template, not a separate stale selector list.
    // This deliberately small DOM supports its tags/attributes and simple selectors;
    // it is not a substitute for native browser layout, input or media acceptance.
    this._html=String(value);this._text='';this.replaceChildren();const stack=[this];
    const tokens=String(value).matchAll(/<\/?([a-z][\w:-]*)\b([^>]*)>|([^<]+)/gi);
    const voidTags=new Set(['input','br','hr','img','meta','link','source','track']);
    for(const token of tokens){
      if(token[3]){stack.at(-1)._text+=token[3];continue;}
      const name=token[1].toLowerCase();
      if(token[0].startsWith('</')){assert.equal(stack.at(-1).name,name,'balanced production fixture HTML');stack.pop();continue;}
      const node=this.ownerDocument.createElement(name);
      for(const attribute of token[2].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))node.setAttribute(attribute[1],attribute[2]??attribute[3]??attribute[4]??'');
      stack.at(-1).append(node);if(!voidTags.has(name)&&!token[2].trimEnd().endsWith('/'))stack.push(node);
    }
    assert.equal(stack.length,1,'production fixture HTML is complete');
  }
  get innerHTML(){return this._html||'';}
  matches(selector){
    if(selector===':hover')return this.hover;
    if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));
    const attribute=selector.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
    if(attribute)return this.attributes.has(attribute[1])&&(attribute[2]===undefined||this.getAttribute(attribute[1])===attribute[2]);
    return this.name===selector.toLowerCase();
  }
  contains(node){return node===this||this.children.some(child=>child.contains(node));}
  closest(selector){for(let node=this;node;node=node.parentElement)if(selector.split(',').some(part=>node.matches(part.trim())))return node;return null;}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  querySelectorAll(selector){
    const parts=selector.trim().split(/\s+/),matches=[],visit=node=>{
      for(const child of node.children){
        if(child.matches(parts.at(-1))){let ancestor=child.parentElement,index=parts.length-2;while(index>=0&&ancestor){if(ancestor.matches(parts[index]))index--;ancestor=ancestor.parentElement;}if(index<0)matches.push(child);}
        visit(child);
      }
    };visit(this);return matches;
  }
  focus(){const previous=this.ownerDocument.activeElement;if(previous===this)return;this.ownerDocument.activeElement=this;previous?.emit('focusout',{relatedTarget:this});this.emit('focusin',{relatedTarget:previous});}
  blur(){if(this.ownerDocument.activeElement!==this)return;this.ownerDocument.activeElement=null;this.emit('focusout',{relatedTarget:null});}
  click(){this.emit('click');}
  getBoundingClientRect(){return {left:0,top:0,width:120,height:20};}
}
function fixture(){
  const timers=new Map();let nextTimer=0;
  const document=new FakeElement('document');document.ownerDocument=document;document.activeElement=null;document.hidden=false;document.fullscreenElement=null;document.fullscreenEnabled=true;
  document.createElement=name=>{
    const node=new FakeElement(name,document);
    if(name==='video'){
      Object.assign(node,{paused:true,duration:120,currentTime:10,volume:1,muted:false,playbackRate:1,loop:false,playCalls:0,pauseCalls:0,src:'',buffered:{length:0},readyState:2});
      node.play=async()=>{node.playCalls++;if(node.paused){node.paused=false;node.emit('play',{bubbles:false});node.emit('playing',{bubbles:false});}};
      node.pause=()=>{node.pauseCalls++;if(!node.paused){node.paused=true;node.emit('pause',{bubbles:false});}};node.load=()=>{};
    }
    return node;
  };
  const window=new FakeElement('window',document),parent=document.createElement('div');
  class FixtureCustomEvent {constructor(type,properties){this.type=type;Object.assign(this,properties);}}
  const context=vm.createContext({window,document,AbortController,CustomEvent:FixtureCustomEvent,clearTimeout:id=>timers.delete(id),setTimeout:fn=>{const id=++nextTimer;timers.set(id,fn);return id;}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../frontend/video-player.js'),'utf8'),context);
  const player=window.YingXuVideo.mount(parent,{name:'synthetic fixture',src:'/media'}),shell=parent.children[0],$=selector=>shell.querySelector(selector);
  const nodes={screen:$('.video-screen'),video:$('video'),message:$('.video-message'),hitArea:$('.video-control-hit-area'),controls:$('.video-controls'),seekbar:$('.video-seek'),playButton:$('[data-command="play"]'),backButton:$('[data-command="back"]'),forwardButton:$('[data-command="forward"]'),muteButton:$('[data-command="mute"]'),volume:$('.video-volume'),rate:$('.video-rate'),loopButton:$('[data-command="loop"]'),fullscreenButton:$('[data-command="fullscreen"]'),time:$('.video-time')};
  nodes.screen.requestFullscreen=async()=>{};
  return {player,nodes,document,timers,shell,fireTimer(){const entry=[...timers.entries()].at(-1);assert.ok(entry,'expected an auto-hide timer');timers.delete(entry[0]);entry[1]();},
    pressRange(key,properties={}){
      const range=nodes.seekbar,event=range.emit('keydown',{key,...properties});
      // A native range default action would emit input/change. The player must
      // prevent it; assigning range.value from code must not emit either event.
      if(!event.defaultPrevented&&['ArrowLeft','ArrowRight'].includes(key)){
        range.value=String(Number(range.value)+(key==='ArrowRight'?1:-1)*Number(range.step));range.emit('input');range.emit('change');
      }
      return event;
    }};
}

test('a dedicated bottom hit area reveals hidden controls without toggling video or volume',async()=>{
  const f=fixture(),{video,screen,hitArea,controls}=f.nodes;
  await f.player.play();f.fireTimer();assert.equal(screen.classList.contains('controls-hidden'),true);
  hitArea.emit('pointerenter');assert.equal(screen.classList.contains('controls-hidden'),false);
  const plays=video.playCalls,volume=video.volume;
  hitArea.emit('click');
  assert.equal(video.playCalls,plays,'the reveal strip cannot start or toggle playback');
  assert.equal(video.volume,volume,'the reveal strip cannot alter volume');
  assert.equal(controls.matches(':hover'),false);
  const css=fs.readFileSync(path.join(__dirname,'../frontend/video-player.css'),'utf8');
  assert.match(css,/\.controls-hidden \.video-control-hit-area\{[^}]*pointer-events:auto/);
  assert.doesNotMatch(css,/\.controls-hidden\{cursor:none\}/,'the mouse pointer stays visible while controls are hidden');
});

test('control activation preserves focus and focused controls do not auto-hide',async()=>{
  const f=fixture(),{video,screen,controls,forwardButton,rate}=f.nodes;
  await f.player.play();f.fireTimer();assert.equal(screen.classList.contains('controls-hidden'),true);
  forwardButton.focus();assert.equal(screen.classList.contains('controls-hidden'),false);
  forwardButton.emit('click');assert.equal(f.document.activeElement,forwardButton,'delegated commands must not steal keyboard focus');
  assert.equal(video.currentTime,15);assert.equal(video.paused,false);
  f.fireTimer();assert.equal(screen.classList.contains('controls-hidden'),false,'focused transport controls remain visible');
  rate.focus();rate.value='1.5';rate.emit('change',{target:rate});assert.equal(video.playbackRate,1.5);
  f.fireTimer();assert.equal(screen.classList.contains('controls-hidden'),false,'focused menus remain visible');
  controls.hover=true;rate.blur();f.fireTimer();assert.equal(screen.classList.contains('controls-hidden'),false,'hovered controls remain visible');
});

test('the play-position slider supports accessible five- and thirty-second keyboard seeking',async()=>{
  const f=fixture(),{video,seekbar,screen}=f.nodes;
  video.currentTime=40;seekbar.value='40';
  const pausedPlays=video.playCalls;
  const first=seekbar.emit('keydown',{key:'ArrowRight'});
  assert.equal(first.defaultPrevented,true);assert.equal(video.currentTime,45);assert.equal(video.paused,true);assert.equal(video.playCalls,pausedPlays);
  const shifted=seekbar.emit('keydown',{key:'ArrowRight',shiftKey:true});assert.equal(shifted.defaultPrevented,true);assert.equal(video.currentTime,75);
  seekbar.emit('keydown',{key:'Home'});assert.equal(video.currentTime,0);
  seekbar.emit('keydown',{key:'End'});assert.equal(video.currentTime,120);
  assert.match(seekbar.getAttribute('aria-valuetext'),/00:02:00\.000/);
  assert.match(seekbar.getAttribute('aria-keyshortcuts'),/Shift\+ArrowRight/);
  video.currentTime=40;seekbar.value='40';await f.player.play();const playingPlays=video.playCalls;
  seekbar.emit('keydown',{key:'PageUp'});
  assert.equal(video.currentTime,70);assert.equal(video.paused,false);assert.equal(video.playCalls,playingPlays,'discrete keyboard seeking does not restart playback');
  seekbar.emit('keydown',{key:'End'});assert.equal(video.currentTime,120);assert.equal(video.playCalls,playingPlays,'End must not call play at the end and restart the video');
  assert.equal(screen.classList.contains('controls-hidden'),false);
});

test('the fixture uses production markup and the current input exclusion selector',()=>{
  const f=fixture(),{seekbar,volume,rate}=f.nodes;
  for(const selector of ['.video-goto-form','.video-subtitle-file','.video-message p','[data-command="retry"]','.video-options'])assert.ok(f.shell.querySelector(selector),selector+' exists in production HTML');
  assert.equal(f.shell.querySelector('.video-options').hidden,true);
  for(const node of [seekbar,volume,rate])assert.equal(node.closest('input,textarea,select,button,[contenteditable]'),node);
  for(const node of [volume,rate]){
    const before=f.nodes.video.currentTime,event=node.emit('keydown',{key:'ArrowRight'});
    assert.equal(event.defaultPrevented,false,'unrelated input keeps its native behavior');
    assert.equal(f.nodes.video.currentTime,before,'screen shortcuts must not seek from another input');
  }
});

test('keyboard seeking prevents native range events and bubbling without play or pause calls',async()=>{
  for(const playing of [false,true]){
    const f=fixture(),{video,seekbar,screen}=f.nodes;
    if(playing)await f.player.play();
    seekbar.focus();video.currentTime=40;
    const calls={play:video.playCalls,pause:video.pauseCalls};let inputs=0,changes=0,bubbles=0;
    seekbar.addEventListener('input',()=>inputs++);seekbar.addEventListener('change',()=>changes++);screen.addEventListener('keydown',()=>bubbles++);
    for(const [key,properties,expected] of [
      ['ArrowRight',{},45],['ArrowRight',{repeat:true},50],['ArrowLeft',{shiftKey:true},20],
      ['PageDown',{},0],['PageUp',{},30],['Home',{},0],['End',{},120],['ArrowRight',{},120],['ArrowLeft',{},115]
    ]){
      const event=f.pressRange(key,properties);
      assert.equal(event.defaultPrevented,true,key+' cancels the native range default');
      assert.equal(event.stopped,true,key+' cannot bubble into a second shortcut handler');
      assert.equal(video.currentTime,expected,key+' seeks exactly once with clamping');
      assert.equal(video.paused,!playing);assert.equal(video.playCalls,calls.play);assert.equal(video.pauseCalls,calls.pause);
      assert.equal(f.document.activeElement,seekbar);
    }
    assert.equal(inputs,0);assert.equal(changes,0);assert.equal(bubbles,0);
  }
});

test('IME, handled events, modifiers and disabled range do not invoke discrete seeking',()=>{
  const f=fixture(),{video,seekbar}=f.nodes;
  for(const properties of [{isComposing:true},{keyCode:229},{ctrlKey:true},{metaKey:true},{altKey:true},{defaultPrevented:true},{key:'Tab'}]){
    const before=video.currentTime,event=seekbar.emit('keydown',{key:'ArrowRight',...properties});
    assert.equal(video.currentTime,before);assert.equal(event.stopped,undefined);
    assert.equal(event.defaultPrevented,properties.defaultPrevented===true);
  }
  seekbar.disabled=true;const event=seekbar.emit('keydown',{key:'ArrowRight'});
  assert.equal(event.defaultPrevented,false);assert.equal(video.currentTime,10);assert.equal(video.playCalls,0);assert.equal(video.pauseCalls,0);
});

test('pointer scrubbing still pauses once and resumes once while keyboard seeking stays separate',async()=>{
  const f=fixture(),{video,seekbar}=f.nodes;
  await f.player.play();const playCalls=video.playCalls,pauseCalls=video.pauseCalls;
  seekbar.emit('pointerdown');assert.equal(video.paused,true);assert.equal(video.pauseCalls,pauseCalls+1);
  const duringDrag=seekbar.emit('keydown',{key:'ArrowRight'});assert.equal(duringDrag.defaultPrevented,false);assert.equal(video.currentTime,10);
  seekbar.value='72';seekbar.emit('input');assert.equal(video.currentTime,72);assert.equal(video.pauseCalls,pauseCalls+1);
  seekbar.emit('change');await Promise.resolve();
  assert.equal(video.currentTime,72);assert.equal(video.paused,false);assert.equal(video.playCalls,playCalls+1);assert.equal(video.pauseCalls,pauseCalls+1);
});

test('ordinary control buttons keep focus while retry and panel close retain explicit media focus',()=>{
  const f=fixture(),{video,screen,backButton,forwardButton,muteButton,loopButton}=f.nodes;
  for(const button of [backButton,forwardButton,muteButton,loopButton]){
    button.focus();button.emit('click');assert.equal(f.document.activeElement,button);
  }
  const more=f.shell.querySelector('[data-command="more"]'),panel=f.shell.querySelector('.video-options');
  more.focus();more.emit('click');assert.equal(panel.hidden,false);assert.equal(f.document.activeElement,panel);
  f.shell.querySelector('[data-command="close-panel"]').emit('click');assert.equal(panel.hidden,true);assert.equal(f.document.activeElement,screen);
  video.emit('error',{bubbles:false});const retry=f.shell.querySelector('[data-command="retry"]');assert.equal(retry.hidden,false);
  retry.focus();retry.emit('click');assert.equal(f.document.activeElement,screen,'retry remains an explicit return to the media surface');
});
