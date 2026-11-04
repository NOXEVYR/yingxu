/* Literal, bounded document search over the current draft; never edits content. */
(function(scope){
  'use strict';
  const MAX_MATCHES=10000,MAX_CHARACTERS=32*1024*1024,MAX_QUERY=256,SEARCH_CHUNK=65536;
  // Scan the entire supported document, yielding between bounded chunks. Keep
  // UTF-16 offsets and non-overlapping matches even across chunk boundaries.
  function* scanMatches(segments,query){
    query=String(query??'').slice(0,MAX_QUERY);
    const matches=[];let scanned=0,limited=false,sinceYield=0;
    if(!query)return {matches,limited,scanned};
    const regex=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'giu');
    for(let segmentIndex=0;segmentIndex<(segments||[]).length;segmentIndex++){
      const segment=segments[segmentIndex],source=String(segment.text??''),length=Math.min(source.length,MAX_CHARACTERS-scanned);
      if(length<source.length)limited=true;
      let offset=0;
      while(offset<length){
        let end=Math.min(length,offset+SEARCH_CHUNK);
        if(end<length && /[\uD800-\uDBFF]/.test(source[end-1]) && /[\uDC00-\uDFFF]/.test(source[end]))end--;
        const text=source.slice(offset,Math.min(length,end+query.length));regex.lastIndex=0;let match,lastEnd=offset;
        while((match=regex.exec(text)) && match.index<end-offset){
          if(matches.length===MAX_MATCHES)return {matches,limited:true,scanned};
          const from=offset+match.index,to=from+match[0].length;lastEnd=to;
          matches.push({segmentId:String(segment.id??segmentIndex),segmentIndex,from,to});
        }
        const next=Math.max(end,lastEnd);scanned+=next-offset;sinceYield+=next-offset;offset=next;
        if(sinceYield>=SEARCH_CHUNK){sinceYield=0;yield;}
      }
      if(limited)break;
    }
    return {matches,limited,scanned};
  }
  function findMatches(segments,query){const scan=scanMatches(segments,query);let step;do{step=scan.next();}while(!step.done);return step.value;}
  async function findMatchesAsync(segments,query,{cancelled=()=>false,yieldControl=()=>new Promise(resolve=>setTimeout(resolve,0))}={}){
    const scan=scanMatches(segments,query);let step;
    do{if(cancelled())return null;step=scan.next();if(!step.done)await yieldControl();}while(!step.done);
    return cancelled()?null:step.value;
  }
  function install({parent,getDocument,onReveal=()=>{},onClear=()=>{}}){
    const doc=parent.ownerDocument,win=doc.defaultView;
    const bar=doc.createElement('div');bar.className='document-search';bar.hidden=true;bar.setAttribute('role','search');bar.setAttribute('aria-label','当前文档查找');
    bar.innerHTML='<label><span class="sr-only">查找正文</span><input type="search" maxlength="256" placeholder="查找当前正文…" data-document-query autocomplete="off" spellcheck="false"></label><span class="document-search-count" data-document-count aria-live="polite"></span><button type="button" data-document-prev title="上一个（Shift+Enter）" aria-label="上一个匹配">↑</button><button type="button" data-document-next title="下一个（Enter）" aria-label="下一个匹配">↓</button><button type="button" data-document-close title="关闭查找（Esc）" aria-label="关闭文档查找">×</button><small data-document-notice></small>';
    parent.appendChild(bar);
    const input=bar.querySelector('[data-document-query]'),count=bar.querySelector('[data-document-count]'),notice=bar.querySelector('[data-document-notice]');
    const prev=bar.querySelector('[data-document-prev]'),next=bar.querySelector('[data-document-next]');
    let key=null,result={matches:[],limited:false},active=-1,timer=0,ticket=0,disposed=false,prior=null,busy=false,cached=null;
    function draw(){count.textContent=busy?'正在查找全文…':input.value?(result.matches.length?`${active+1} / ${result.matches.length}${result.limited?'+':''}`:'0 / 0'):'输入查找词';prev.disabled=next.disabled=busy||!result.matches.length;notice.textContent=result.limited?'匹配超过 10000 处或文稿超出 32 Mi 字符，仅显示限额内结果；请使用更具体的查找词。':'';}
    function current(){const value=getDocument();return value&&String(value.key)===key?value:null;}
    function matchesCurrent(snapshot){return snapshot&&cached&&cached.query===input.value&&cached.segments.length===snapshot.segments.length&&snapshot.segments.every((s,i)=>s.id===cached.segments[i].id&&s.text===cached.segments[i].text);}
    function cancel(){if(timer)win.clearTimeout(timer);timer=0;ticket++;}
    function close(restore=true){if(bar.hidden)return;cancel();bar.hidden=true;key=null;cached=null;busy=false;result={matches:[],limited:false};active=-1;onClear();if(restore&&prior?.isConnected)prior.focus({preventScroll:true});}
    async function reveal(focus=false){
      if(active<0||!result.matches.length||!current())return;
      const selected=result.matches[active],stamp=ticket,keepInput=doc.activeElement===input,from=input.selectionStart,to=input.selectionEnd;
      try{await onReveal(selected,{focus});}catch(error){if(stamp===ticket&&!bar.hidden)notice.textContent=error.message||'暂时无法定位此处。';}
      if(stamp===ticket&&!bar.hidden&&keepInput){input.focus();if(input.type!=='search')input.setSelectionRange(from,to);}
    }
    async function search(preserve=false,revealResult=true){
      timer=0;if(disposed||bar.hidden)return;
      const snapshot=current();if(!snapshot){close(false);return;}
      const previous=preserve?result.matches[active]:null,query=input.value,stamp=ticket;
      const same=matchesCurrent(snapshot);
      if(!same){
        busy=true;draw();const found=await findMatchesAsync(snapshot.segments,query,{cancelled:()=>disposed||bar.hidden||stamp!==ticket||!current(),yieldControl:()=>new Promise(resolve=>win.setTimeout(resolve,0))});
        if(!found || stamp!==ticket)return;result=found;cached={query,segments:snapshot.segments.map(s=>({id:s.id,text:s.text}))};
      }
      busy=false;
      active=result.matches.length?0:-1;
      if(previous){const index=result.matches.findIndex(m=>m.segmentId===previous.segmentId&&m.from===previous.from);if(index>=0)active=index;}
      onClear();draw();if(revealResult)reveal(false);
    }
    function refresh(){if(bar.hidden||disposed)return;cancel();timer=win.setTimeout(()=>search(true),100);}
    async function move(direction){
      if(bar.hidden||disposed)return;
      // Cached results are already complete. Advance synchronously so two rapid
      // navigation requests cannot cancel each other at an unnecessary await.
      if(matchesCurrent(current())){cancel();if(!result.matches.length)return;active=(active+direction+result.matches.length)%result.matches.length;onClear();draw();reveal(true);return;}
      cancel();const old=result.matches[active],stamp=ticket;await search(true,false);if(stamp!==ticket||!result.matches.length)return;if(old&&result.matches.some(m=>m.segmentId===old.segmentId&&m.from===old.from))active=(active+direction+result.matches.length)%result.matches.length;draw();reveal(true);
    }
    function open(seed){
      if(disposed)return false;const snapshot=getDocument();if(!snapshot||!Array.isArray(snapshot.segments))return false;
      if(bar.hidden){prior=doc.activeElement;key=String(snapshot.key);bar.hidden=false;}else if(key!==String(snapshot.key)){onClear();key=String(snapshot.key);}
      if(seed!==undefined)input.value=String(seed).slice(0,MAX_QUERY);
      cancel();search();input.focus();input.select();return true;
    }
    function changed(event){if(event.isComposing)return;refresh();}
    function composing(){cancel();busy=false;draw();}
    function keydown(event){if(event.isComposing)return;if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}else if(event.key==='Enter'){event.preventDefault();event.stopPropagation();move(event.shiftKey?-1:1);}}
    const click=event=>{if(event.target.closest('[data-document-close]'))close();else if(event.target.closest('[data-document-prev]'))move(-1);else if(event.target.closest('[data-document-next]'))move(1);};
    input.addEventListener('input',changed);input.addEventListener('compositionstart',composing);input.addEventListener('compositionend',refresh);bar.addEventListener('keydown',keydown);bar.addEventListener('click',click);draw();
    return {open,close,refresh,next:()=>move(1),previous:()=>move(-1),isOpen:()=>!bar.hidden,element:bar,
      getState:()=>({query:input.value,count:result.matches.length,active,limited:result.limited,key,busy}),
      destroy(){if(disposed)return;close(false);disposed=true;input.removeEventListener('input',changed);input.removeEventListener('compositionstart',composing);input.removeEventListener('compositionend',refresh);bar.removeEventListener('keydown',keydown);bar.removeEventListener('click',click);bar.remove();}};
  }
  scope.YingXuDocumentSearch={install,findMatches,findMatchesAsync,MAX_MATCHES,MAX_CHARACTERS,MAX_QUERY,SEARCH_CHUNK};
  if(typeof module!=='undefined')module.exports=scope.YingXuDocumentSearch;
})(typeof window!=='undefined'?window:globalThis);
