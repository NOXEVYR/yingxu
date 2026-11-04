/* Host-supplied, bounded XMind topic structure. No archive, disk or network access. */
(() => {
  'use strict';
  const LIMITS=Object.freeze({sheets:32,nodes:4000,depth:64,title:4096,totalText:1024*1024});
  const validHex=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value)?value.toLowerCase():null;
  function luminance(value){
    const channels=[1,3,5].map(index=>parseInt(value.slice(index,index+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
    return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
  }
  function contrastRatio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
  function readableColors(fill,color){
    const background=validHex(fill)||'#ffffff',requested=validHex(color)||'#242832';
    const foreground=contrastRatio(background,requested)>=4.5?requested:contrastRatio(background,'#000000')>=contrastRatio(background,'#ffffff')?'#000000':'#ffffff';
    return Object.freeze({fill:background,color:foreground});
  }
  function prepareDocument(payload){
    if(!payload||payload.kind!=='xmind'||!['json','xml'].includes(payload.format)||typeof payload.name!=='string'||payload.name.length>4096||!Array.isArray(payload.sheets)||!payload.sheets.length||payload.sheets.length>LIMITS.sheets)throw Error('导图结构无效或超过快速阅览范围。');
    const items=[],sheets=[];let totalText=0;
    function topic(value,sheetIndex,depth){
      if(!value||typeof value!=='object'||depth>LIMITS.depth||typeof value.title!=='string'||value.title.length>LIMITS.title||value.title.includes('\0')||!Array.isArray(value.children)||items.length>=LIMITS.nodes)throw Error('主题内容无效或超过快速阅览范围。');
      totalText+=value.title.length;if(totalText>LIMITS.totalText)throw Error('主题文字过多，请在映序工作台中打开。');
      const colors=readableColors(value.fill,value.color),entry={key:String(items.length),sheet:sheetIndex,level:depth,title:value.title,fill:colors.fill,color:colors.color,children:[]};
      items.push(entry);entry.children=value.children.map(child=>topic(child,sheetIndex,depth+1));return entry;
    }
    payload.sheets.forEach((value,index)=>{
      if(!value||typeof value.title!=='string'||value.title.length>LIMITS.title||value.title.includes('\0'))throw Error('画布名称无效。');
      sheets.push({title:value.title||'未命名画布',root:topic(value.root,index,1)});
    });
    return {name:payload.name,format:payload.format,notice:typeof payload.notice==='string'?payload.notice.slice(0,8192):'',sheets,items};
  }
  function searchDocument(model,query){
    const term=String(query||'').slice(0,200).trim().toLocaleLowerCase();
    return term&&model?model.items.filter(item=>item.title.toLocaleLowerCase().includes(term)):[];
  }
  function createCopyTransaction(){
    let pending=null;
    return Object.freeze({
      begin(requestId){if(pending!==null||typeof requestId!=='string'||!/^[a-f0-9]{32}$/.test(requestId))throw Error('Invalid copy request.');pending=requestId;},
      accept(requestId){if(pending===null||requestId!==pending)return false;pending=null;return true;},
      clear(){pending=null;},
      isPending(){return pending!==null;}
    });
  }
  function bindMiddlePan(viewport,doc,win,enabled=()=>true){
    let pan=null,disposed=false;
    const listeners=[];
    const listen=(target,type,handler,options)=>{target.addEventListener(type,handler,options);listeners.push(()=>target.removeEventListener(type,handler,options));};
    function cancel(){
      if(!pan)return;
      const previous=pan;pan=null;viewport.classList.remove('panning');
      try{if(viewport.hasPointerCapture(previous.id))viewport.releasePointerCapture(previous.id);}catch{/* The view may already be detached. */}
    }
    function destroy(){if(disposed)return;cancel();disposed=true;listeners.splice(0).forEach(remove=>remove());}
    listen(viewport,'pointerdown',event=>{
      if(disposed||pan||event.button!==1||(event.buttons&4)===0||(event.pointerType&&event.pointerType!=='mouse')||!enabled())return;
      if(!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return;
      event.preventDefault();event.stopPropagation();
      pan={id:event.pointerId,x:event.clientX,y:event.clientY};viewport.classList.add('panning');
      try{viewport.setPointerCapture(event.pointerId);}catch{/* Document listeners retain the drag when capture is unavailable. */}
    });
    listen(doc,'pointermove',event=>{
      if(!pan||event.pointerId!==pan.id)return;
      if((event.buttons&4)===0||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY)){cancel();return;}
      event.preventDefault();
      // client coordinates and scroll offsets are both CSS pixels, including
      // WebView page zoom. Applying devicePixelRatio/ZoomFactor again would drift.
      viewport.scrollLeft+=pan.x-event.clientX;viewport.scrollTop+=pan.y-event.clientY;
      pan.x=event.clientX;pan.y=event.clientY;
    },{capture:true});
    listen(doc,'pointerup',event=>{if(pan&&event.pointerId===pan.id&&(event.button===1||(event.buttons&4)===0))cancel();},{capture:true});
    listen(doc,'pointercancel',event=>{if(pan&&event.pointerId===pan.id)cancel();},{capture:true});
    listen(viewport,'lostpointercapture',event=>{if(pan&&event.pointerId===pan.id)cancel();});
    for(const type of ['mousedown','auxclick'])listen(viewport,type,event=>{if(event.button===1){event.preventDefault();event.stopPropagation();}});
    // A zoom/resize starts a new coordinate space; leave the native wheel
    // behavior untouched and require a new middle press for a subsequent drag.
    listen(viewport,'wheel',cancel,{passive:true});
    for(const type of ['blur','pagehide','resize'])listen(win,type,cancel);
    listen(doc,'visibilitychange',()=>{if(doc.hidden)cancel();});
    listen(win,'unload',destroy);
    return Object.freeze({cancel,destroy,isPanning:()=>pan!==null});
  }
  function positionCanvas(viewport){
    // Keep at least a viewport of blank canvas on each side. Starting inside
    // that space permits dragging a small, fully visible tree in all directions.
    const x=Math.max(320,viewport.clientWidth||0),y=Math.max(240,viewport.clientHeight||0);
    viewport.style.setProperty('--pan-space-x',x+'px');viewport.style.setProperty('--pan-space-y',y+'px');
    viewport.scrollLeft=x;viewport.scrollTop=y;
  }
  const logic=Object.freeze({LIMITS,readableColors,contrastRatio,prepareDocument,searchDocument,createCopyTransaction,bindMiddlePan,positionCanvas});
  if(typeof module==='object'&&module.exports)module.exports=logic;
  if(typeof document==='undefined')return;
  const select=document.querySelector('#sheets'),query=document.querySelector('#query'),previous=document.querySelector('#previous'),next=document.querySelector('#next'),copy=document.querySelector('#copy'),count=document.querySelector('#searchCount'),notice=document.querySelector('#notice'),viewport=document.querySelector('#viewport'),tree=document.querySelector('#tree'),summary=document.querySelector('#summary'),status=document.querySelector('#status'),empty=document.querySelector('#empty');
  let model=null,activeSheet=0,selected=null,matches=[],matchIndex=-1,copyTimer=null;
  const copyTransaction=createCopyTransaction();
  const middlePan=bindMiddlePan(viewport,document,window,()=>!!model);
  let cards=new Map();
  const host=window.chrome&&window.chrome.webview;
  function setStatus(text){status.textContent=text;}
  function updateSearch(){
    count.textContent=query.value.trim()?(matches.length?(matchIndex+1)+'/'+matches.length:'无匹配'):'';
    previous.disabled=next.disabled=!matches.length;
    const keys=new Set(matches.map(item=>item.key));
    cards.forEach((card,key)=>card.classList.toggle('match',keys.has(key)));
  }
  function selectTopic(entry,{focus=false,reveal=false}={}){
    if(reveal)middlePan.cancel();
    selected=entry;copy.disabled=!entry||!entry.title.length||copyTransaction.isPending();
    cards.forEach((card,key)=>{const chosen=!!entry&&key===entry.key;card.classList.toggle('selected',chosen);card.setAttribute('aria-selected',String(chosen));card.tabIndex=chosen?0:-1;});
    const card=entry&&cards.get(entry.key);
    if(card){if(focus)card.focus({preventScroll:true});if(reveal)card.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'});}
  }
  function makeBranch(entry){
    const branch=document.createElement('div');branch.className='tree-branch'+(entry.children.length?' has-children':'');
    const card=document.createElement('button');card.type='button';card.className='topic level-'+entry.level;card.textContent=entry.title||'（空主题）';card.title=entry.title;card.setAttribute('role','treeitem');card.setAttribute('aria-level',String(entry.level));card.setAttribute('aria-selected','false');card.dataset.topic=entry.key;card.tabIndex=-1;card.style.backgroundColor=entry.fill;card.style.color=entry.color;card.style.setProperty('--topic-fill',entry.fill);
    if(entry.children.length)card.setAttribute('aria-expanded','true');
    card.addEventListener('click',event=>{if(event.button!==0)return;selectTopic(entry);setStatus('已选中主题；可选择文字或按 Ctrl+C 复制。');});
    card.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();selectTopic(entry);}
      else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
        const entries=model.items.filter(item=>item.sheet===activeSheet),index=entries.indexOf(entry);let target;
        if(event.key==='Home')target=entries[0];else if(event.key==='End')target=entries[entries.length-1];else target=entries[Math.max(0,Math.min(entries.length-1,index+(['ArrowUp','ArrowLeft'].includes(event.key)?-1:1)))];
        event.preventDefault();selectTopic(target,{focus:true,reveal:true});
      }
    });
    cards.set(entry.key,card);branch.appendChild(card);
    if(entry.children.length){const children=document.createElement('div');children.className='tree-children';children.setAttribute('role','group');entry.children.forEach(child=>children.appendChild(makeBranch(child)));branch.appendChild(children);}
    return branch;
  }
  function renderSheet(index){
    if(!model||!Number.isInteger(index)||index<0||index>=model.sheets.length)return;
    middlePan.cancel();
    activeSheet=index;select.value=String(index);cards=new Map();tree.replaceChildren(makeBranch(model.sheets[index].root));positionCanvas(viewport);
    const entries=model.items.filter(item=>item.sheet===index);summary.textContent='只读 · '+(index+1)+'/'+model.sheets.length+' 画布 · '+entries.length+' 个主题';
    selectTopic(model.sheets[index].root);updateSearch();
  }
  function revealMatch(index){
    if(!matches.length)return;matchIndex=(index+matches.length)%matches.length;const item=matches[matchIndex];
    if(item.sheet!==activeSheet)renderSheet(item.sheet);
    selectTopic(item,{reveal:true});updateSearch();setStatus('匹配位于第 '+(item.sheet+1)+' 个画布。');
  }
  function runSearch(){matches=searchDocument(model,query.value);matchIndex=matches.length?0:-1;if(matches.length)revealMatch(0);else{updateSearch();setStatus(query.value.trim()?'全部画布中没有匹配的主题。':'');}}
  function resetCopy(){copyTransaction.clear();if(copyTimer!==null)clearTimeout(copyTimer);copyTimer=null;}
  function finishCopy(requestId,ok,message){
    if(!copyTransaction.accept(requestId))return;
    if(copyTimer!==null)clearTimeout(copyTimer);copyTimer=null;copy.disabled=!selected||!selected.title.length;
    setStatus(message||(ok?'已复制主题文字。':'无法复制，请选择文字后按 Ctrl+C。'));
  }
  function copySelected(){
    if(!selected||!selected.title||copyTransaction.isPending())return;
    if(!host){setStatus('请在映序快速阅览窗口中使用复制。');return;}
    let requestId;
    try{
      const bytes=new Uint8Array(16);window.crypto.getRandomValues(bytes);requestId=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
      copyTransaction.begin(requestId);copy.disabled=true;
      copyTimer=setTimeout(()=>finishCopy(requestId,false,'复制未确认，可选中文字后按 Ctrl+C。'),5000);
      host.postMessage({action:'copy-xmind',text:selected.title,requestId});
    }catch{if(requestId)finishCopy(requestId,false);else setStatus('无法复制，请选择文字后按 Ctrl+C。');}
  }
  function receive(payload){
    if(payload&&payload.action==='copy-result'){
      if(typeof payload.ok==='boolean')finishCopy(payload.requestId,payload.ok,typeof payload.message==='string'?payload.message.slice(0,300):'');return;
    }
    middlePan.cancel();
    try{
      const prepared=prepareDocument(payload);resetCopy();model=prepared;selected=null;matches=[];matchIndex=-1;
      select.replaceChildren();model.sheets.forEach((sheet,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=(index+1)+'. '+sheet.title;select.appendChild(option);});select.disabled=false;query.value='';empty.hidden=true;tree.hidden=false;
      document.title=model.name+' · 映序快速阅览';notice.textContent=model.notice||'只读主题结构预览；图片、关系线、附件与复杂富文本请在映序工作台中查看。';renderSheet(0);setStatus('按住鼠标中键拖动；可选择主题、查找或复制文字。');
    }catch(error){
      resetCopy();model=null;selected=null;matches=[];cards=new Map();tree.replaceChildren();tree.hidden=true;select.replaceChildren();select.disabled=copy.disabled=previous.disabled=next.disabled=true;count.textContent='';summary.textContent='';notice.textContent='无法显示导图主题结构。原文件未修改。';empty.hidden=false;empty.textContent=error.message;setStatus('可使用标题栏按钮在映序工作台中打开。');
    }
  }
  select.addEventListener('change',()=>{renderSheet(Number(select.value));setStatus('已切换画布。');});query.addEventListener('input',runSearch);
  query.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();revealMatch(matchIndex+(event.shiftKey?-1:1));}else if(event.key==='Escape'){event.preventDefault();query.value='';runSearch();viewport.focus();}});
  previous.addEventListener('click',()=>revealMatch(matchIndex-1));next.addEventListener('click',()=>revealMatch(matchIndex+1));copy.addEventListener('click',copySelected);
  document.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='f'){event.preventDefault();query.focus();query.select();}
    else if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='c'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!String(window.getSelection())){event.preventDefault();copySelected();}
  });
  if(host)host.addEventListener('message',event=>receive(event.data));
  window.YingXuQuickXmind=Object.freeze({summary:()=>Object.freeze({ready:!!model,sheetCount:model?model.sheets.length:0,activeSheet,topicCount:model?model.items.length:0,renderedTopics:cards.size,selected:!!selected,matchCount:matches.length,matchIndex,copyPending:copyTransaction.isPending()})});
})();
