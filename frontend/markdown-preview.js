/* Shared, escaped Markdown preview for the workspace and offline reader. */
(() => {
'use strict';
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function inlineMarkdown(text,imageResolver = () => null,linkResolver = () => null) {
  const tokens = []; let raw = String(text).replace(/\u0000/g,'');
  const token = html => { const key = `\u0000${tokens.length}\u0000`; tokens.push(html); return key; };
  raw = raw.replace(/(`+)([\s\S]*?)\1(?!`)/g,(_,marks,code) => token(`<code>${escapeHtml(code)}</code>`));
  raw = raw.replace(/\\([\\!])/g,(_,character)=>token(escapeHtml(character)));
  raw = raw.replace(/!\[\[[^\]\r\n]+\]\]/g,source => {
    const spec=window.YingXuObsidian?.parseImage(source);if(!spec)return source;
    const resolved=imageResolver(encodeURIComponent(spec.path).replace(/%2F/gi,'/'),{wiki:true});
    return token(resolved ? `<img class="markdown-attachment" src="${escapeHtml(resolved)}" alt="${escapeHtml(spec.alt)}"${spec.width ? ` width="${spec.width}"` : ''}${spec.height ? ` height="${spec.height}" style="height:${spec.height}px;object-fit:contain"` : ''} loading="lazy" decoding="async">` : escapeHtml(source));
  });
  raw = raw.replace(/!\[([^\]\n]*)\]\((?:<([^>\n]+)>|([^\s)]+))\)/g,(source,alt,angle,url) => {
    const resolved = imageResolver(angle || url);
    return token(resolved ? `<img class="markdown-attachment" src="${escapeHtml(resolved)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">` : escapeHtml(source));
  });
  raw = raw.replace(/\[((?:\\.|[^\]\\\n])+)\]\((?:<([^>\n]+)>|([^\s)]+))\)/g,(source,label,angle,url)=>{
    const path=angle||url, name=label.replace(/\\([\\`*_{}\[\]()#+\-.!])/g,'$1');
    if(/^https?:\/\//i.test(path))return token(`<a href="${escapeHtml(path)}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>`);
    return token(linkResolver(name,path)||escapeHtml(source));
  });
  let value = escapeHtml(raw);
  value = value.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>').replace(/(?<!\*)\*([^*]+)\*(?!\*)/g,'<em>$1</em>').replace(/~~([^~]+)~~/g,'<del>$1</del>');
  return value.replace(/\u0000(\d+)\u0000/g,(_,index) => tokens[Number(index)] || '');
}
function render(raw,inline = text => inlineMarkdown(text),options = {}) {
  // Callers displaying a document use mount(), which renders one bounded page.
  // Keep the static snippet helper bounded for project handoff cards.
  const maximum = options.quickDocument ? QUICK_MAX_CHARACTERS+256 : 140000; const source = String(raw || ''); const truncated = source.length > maximum; const originalLines = source.slice(0,maximum).match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) || ['']; const offsets=[]; let cursor=options.offset || 0;
  const lines=originalLines.map(line=>{offsets.push(cursor);cursor+=line.length;return line.replace(/[\r\n]+$/,'');});
  let output = truncated ? '<div class="preview-notice">此处为交接摘要预览；可复制完整内容。</div>' : ''; let code = !!options.code,buffer = [],bufferOffsets=[],list = '',codeStart=options.offset || 0;
  const codeHtml=()=>options.quickDocument&&options.anchors ? buffer.map((line,index)=>`<span data-reading-offset="${bufferOffsets[index]}">${escapeHtml(line)}</span>`).join('\n') : escapeHtml(buffer.join('\n'));
  const anchor=index=>options.anchors ? ` data-reading-offset="${offsets[index]}"` : '';
  const closeList = () => { if (list) { output += `</${list}>`; list = ''; } };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]; if (/^\s*```/.test(line)) { closeList(); if (code) { output += `<pre${options.anchors ? ` data-reading-offset="${codeStart}"` : ''}><code>${codeHtml()}</code></pre>`; buffer = [];bufferOffsets=[]; } else codeStart=offsets[index]; code = !code; continue; }
    if (code) { buffer.push(line);bufferOffsets.push(offsets[index]); continue; }
    if (!line.trim()) { closeList(); continue; }
    if (/^\s*\|?.+\|.+/.test(line) && /^\s*\|?\s*:?-{3,}/.test(lines[index+1] || '')) {
      closeList(); const cells = value => value.trim().replace(/^\||\|$/g,'').split('|').map(cell => cell.trim()); const headers = cells(line); output += `<table${anchor(index)}><thead><tr>${headers.map(cell => `<th>${inline(cell)}</th>`).join('')}</tr></thead><tbody>`; index += 2; let rowCount = 0;
      while (index < lines.length && lines[index].includes('|') && rowCount < (options.quickDocument ? QUICK_MAX_LINES+1 : 1000)) { output += `<tr${anchor(index)}>${cells(lines[index]).map(cell => `<td>${inline(cell)}</td>`).join('')}</tr>`; index++; rowCount++; } index--; output += '</tbody></table>'; continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/); if (heading) { closeList(); output += `<h${heading[1].length}${anchor(index)}>${inline(heading[2])}</h${heading[1].length}>`; continue; }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) { closeList(); output += '<hr>'; continue; }
    const li = line.match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/); if (li) { const kind = li[2] ? 'ol' : 'ul'; if (list !== kind) { closeList(); list = kind; output += `<${kind}>`; } const value = li[3].replace(/^\[ \]\s*/,'☐ ').replace(/^\[x\]\s*/i,'☑ '); output += `<li${anchor(index)}>${inline(value)}</li>`; continue; }
    closeList(); if (/^>\s?/.test(line)) output += `<blockquote${anchor(index)}><p>${inline(line.replace(/^>\s?/,''))}</p></blockquote>`; else output += `<p${anchor(index)}>${inline(line)}</p>`;
  }
  closeList(); if (code) output += `<pre${options.anchors ? ` data-reading-offset="${codeStart}"` : ''}><code>${codeHtml()}</code></pre>`; return output || '<p style="color:var(--subtle)">从第一句话开始。</p>';
}

const PAGE_CHARACTERS=16000,PAGE_LINES=200,OUTLINE_PAGE=40;
// Quick reading has a separate policy: ordinary documents scroll continuously.
// Complete blocks may extend the target; exceptional blocks never remove bounds.
const QUICK_CHARACTERS=200000,QUICK_LINES=4000,QUICK_MAX_CHARACTERS=400000,QUICK_MAX_LINES=8000;
const QUICK_RENDER_ELEMENTS=12000,QUICK_RENDER_CHARACTERS=2*1024*1024;
function safeEnd(source,from,to){
  if(to<source.length && ((source[to-1]==='\r' && source[to]==='\n') || /[\uD800-\uDBFF]/.test(source[to-1]) && /[\uDC00-\uDFFF]/.test(source[to])))to--;
  return Math.max(from,to);
}
function createQuickDocument(value){
  const source=String(value ?? ''),pages=[],headings=[];
  let pageFrom=0,pageEnd=0,pageLines=0,pageCode=false;
  let blockFrom=0,blockEnd=0,blockLines=0,blockCode=false,oversized=false,code=false;
  function flushPage(){if(pageEnd>pageFrom){pages.push({from:pageFrom,to:pageEnd,code:pageCode});pageFrom=pageEnd;pageLines=0;}}
  function block(to,continuation=false){
    if(to<=blockFrom)return;
    const fallback=oversized||continuation;
    const targetReached=pageEnd-pageFrom>=QUICK_CHARACTERS||pageLines>=QUICK_LINES;
    // Do not strand a short final paragraph on its own segment. Hard budgets
    // still apply, even when the remaining tail is small.
    if(pageEnd>pageFrom && (fallback || targetReached&&source.length-pageEnd>=QUICK_CHARACTERS/4 || to-pageFrom>QUICK_MAX_CHARACTERS || pageLines+blockLines>QUICK_MAX_LINES))flushPage();
    if(fallback){pages.push({from:blockFrom,to,code:blockCode,sourceFallback:true});pageFrom=pageEnd=to;pageLines=0;}
    else{if(pageEnd===pageFrom)pageCode=blockCode;pageEnd=to;pageLines+=blockLines;}
    blockFrom=blockEnd=to;blockLines=0;blockCode=code;oversized=continuation;
  }
  const lines=/[^\r\n]*(?:\r\n|\r|\n|$)/g;let match;
  while((match=lines.exec(source)) && match[0].length){
    const line=match[0],start=match.index,stop=start+line.length,fence=/^\s*```/.test(line);
    const heading=!code && /^(?:#{1,6}[ \t]+\S|[ \t]*第[0-9０-９零〇一二三四五六七八九十百千万两]+[章节回卷集部])/.test(line.slice(0,256));
    // Headings and opening fences begin blocks; blanks and closing fences end them.
    if(!code && (heading||fence))block(start);
    if(heading)headings.push(start);
    let part=start;
    while(part<stop){
      if(blockLines>=QUICK_MAX_LINES || blockEnd-blockFrom>=QUICK_MAX_CHARACTERS)block(blockEnd,true);
      let next=safeEnd(source,part,Math.min(stop,blockFrom+QUICK_MAX_CHARACTERS));
      if(next===part){block(blockEnd,true);continue;}
      blockEnd=next;blockLines++;part=next;
      if(part<stop)block(blockEnd,true);
    }
    if(fence){code=!code;if(!code)block(stop);}
    else if(!code && (!line.trim()||heading))block(stop);
  }
  block(source.length);flushPage();if(!pages.length)pages.push({from:0,to:0,code:false});
  function pageAt(offset){let low=0,high=pages.length-1;while(low<high){const mid=(low+high+1)>>1;if(pages[mid].from<=offset)low=mid;else high=mid-1;}return low;}
  return Object.freeze({source,pages,headings,pageAt,quick:true});
}
function renderPage(model,index,{source=false,inline,matchEnd=0}={}){
  const chunk=model.pages[index],to=Math.max(chunk.to,Math.min(matchEnd,chunk.to+256)),text=model.source.slice(chunk.from,to);
  let sourceFallback=!!chunk.sourceFallback,html=null;
  if(!source&&!sourceFallback){
    const renderInline=inline || (model.quick ? (value=>inlineMarkdown(value,()=>null,(label,target)=>target.startsWith('#') ? `<a href="${escapeHtml(target)}">${escapeHtml(label)}</a>` : null)) : undefined);
    html=render(text,renderInline,{offset:chunk.from,code:chunk.code,anchors:true,quickDocument:!!model.quick});
    if(model.quick && (html.length>QUICK_RENDER_CHARACTERS || (html.match(/<[a-z][^\s/>]*/gi)||[]).length>QUICK_RENDER_ELEMENTS)){sourceFallback=true;html=null;}
  }
  return {text,html,sourceFallback,from:chunk.from,to};
}
// Repeated matches in a large paragraph must not all select its first word.
// When Markdown hides source characters, ambiguity falls back to exact source.
function renderedMatchOffset(raw,from,rendered,match){
  const needle=raw.slice(match.from,match.to),at=rendered.indexOf(needle);
  if(!needle||at<0)return -1;
  if(raw.slice(from,from+rendered.length)===rendered)return match.from-from;
  if(rendered.indexOf(needle,at+1)>=0)return -1;
  const fragment=raw.slice(from,from+QUICK_MAX_CHARACTERS+256),end=fragment.search(/[\r\n]/),line=end<0?fragment:fragment.slice(0,end),first=line.indexOf(needle);
  return first===match.from-from&&line.indexOf(needle,first+1)<0?at:-1;
}
function createDocument(value) {
  const source=String(value ?? ''),pages=[],headings=[];
  let from=0,end=0,count=0,code=false,pageCode=false;
  function flush(){if(end>from){pages.push({from,to:end,code:pageCode});from=end;count=0;pageCode=code;}}
  const lines=/[^\r\n]*(?:\r\n|\r|\n|$)/g;let match;
  while((match=lines.exec(source)) && match[0].length) {
    const line=match[0],start=match.index,stop=start+line.length;
    if(!code && /^(?:#{1,6}[ \t]+\S|[ \t]*第[0-9０-９零〇一二三四五六七八九十百千万两]+[章节回卷集部])/.test(line.slice(0,256)))headings.push(start);
    let part=start;
    while(part<stop){
      if(count>=PAGE_LINES || end-from>=PAGE_CHARACTERS)flush();
      let next=Math.min(stop,part+PAGE_CHARACTERS-(end-from));
      // Never split CRLF or a UTF-16 surrogate pair between pages.
      if(next<source.length && ((source[next-1]==='\r' && source[next]==='\n') || /[\uD800-\uDBFF]/.test(source[next-1]) && /[\uDC00-\uDFFF]/.test(source[next])))next--;
      if(next===part){flush();continue;}
      end=next;part=next;count++;
      if(part<stop)flush();
    }
    if(/^\s*```/.test(line))code=!code;
    if(count>=PAGE_LINES || end-from>=PAGE_CHARACTERS)flush();
  }
  flush();if(!pages.length)pages.push({from:0,to:0,code:false});
  function pageAt(offset){let low=0,high=pages.length-1;while(low<high){const mid=(low+high+1)>>1;if(pages[mid].from<=offset)low=mid;else high=mid-1;}return low;}
  return Object.freeze({source,pages,headings,pageAt});
}
function mount({parent,model,source=false,inline,offset=0,onPosition=()=>{},scrollElement=parent,compact=false}) {
  const doc=parent.ownerDocument,win=doc.defaultView;
  let page=model.pageAt(offset),position=offset,disposed=false,outlinePage=0,frame=0,drawnPage=-1,drawnTo=-1,nodes=[],effectiveSource=source;
  const segmented=model.pages.length>1,controls=!compact||segmented;
  parent.classList.toggle('reading-compact',compact&&!segmented);
  const previous=compact?'上一段':'上一页',next=compact?'下一段':'下一页',last=compact?'末段':'末页',unit=compact?'段落':'页码';
  parent.innerHTML='<div class="reading-navigation" role="navigation" aria-label="长文阅读"><span data-read-controls><button type="button" data-read-prev>'+previous+'</button><label>'+unit+' <input type="number" min="1" data-read-page aria-label="正文页码"></label><span data-read-count></span><button type="button" data-read-next>'+next+'</button><button type="button" data-read-last>'+last+'</button></span><details data-read-outline><summary></summary><label>目录页 <input type="number" min="1" data-outline-page aria-label="目录页码"></label><span data-outline-count></span><button type="button" data-outline-last>目录末页</button><select size="6" data-read-headings aria-label="选择章节或标题"></select></details></div><p class="preview-notice" data-read-fallback hidden></p><div class="reading-page"></div><div class="reading-footer"><button type="button" data-read-prev>'+previous+'</button><span>长文分段 · 全文已载入</span><button type="button" data-read-next>'+next+'</button></div>';
  const content=parent.querySelector('.reading-page'),pageInput=parent.querySelector('[data-read-page]'),outline=parent.querySelector('[data-read-outline]'),select=parent.querySelector('[data-read-headings]'),outlineInput=parent.querySelector('[data-outline-page]'),fallbackNotice=parent.querySelector('[data-read-fallback]');
  const outlineCount=Math.max(1,Math.ceil(model.headings.length/OUTLINE_PAGE));
  if(!controls){parent.querySelector('[data-read-controls]').style.display='none';parent.querySelector('.reading-footer').style.display='none';}
  if(compact&&!segmented&&!model.headings.length)parent.querySelector('.reading-navigation').style.display='none';
  pageInput.max=String(model.pages.length);outlineInput.max=String(outlineCount);outline.hidden=!model.headings.length;outline.querySelector('summary').textContent=`目录（${model.headings.length}）`;
  parent.querySelector('[data-read-count]').textContent=`/ ${model.pages.length}`;parent.querySelector('[data-outline-count]').textContent=`/ ${outlineCount}`;
  function drawOutline(){
    outlineInput.value=String(outlinePage+1);select.replaceChildren();
    for(let i=outlinePage*OUTLINE_PAGE;i<Math.min(model.headings.length,(outlinePage+1)*OUTLINE_PAGE);i++){
      const from=model.headings[i],label=model.source.slice(from,from+160).split(/[\r\n]/,1)[0].replace(/^#{1,6}\s+/,''),option=doc.createElement('option');option.value=String(from);option.textContent=`${i+1}. ${label}`;select.appendChild(option);
    }
    select.selectedIndex=-1;
  }
  function draw(matchEnd=0,forceSource=false){
    const chunk=model.pages[page],needed=Math.max(chunk.to,Math.min(matchEnd,chunk.to+256));
    if(drawnPage===page&&drawnTo>=needed&&!forceSource)return;
    const result=renderPage(model,page,{source:source||forceSource,inline,matchEnd});
    effectiveSource=source||forceSource||result.sourceFallback;
    content.classList.toggle('reading-source',effectiveSource);
    fallbackNotice.hidden=!result.sourceFallback;
    fallbackNotice.textContent=result.sourceFallback?'此段结构过大，按原文续读以保持响应；全文和查找仍然可用。':'';
    if(effectiveSource){
      // Inline spans preserve the exact text and selection while giving scroll
      // tracking bounded anchors even for a single very long source paragraph.
      const fragment=doc.createDocumentFragment();let at=result.from;
      while(at<result.to){const stop=safeEnd(model.source,at,Math.min(result.to,at+2048)),span=doc.createElement('span');span.dataset.readingOffset=String(at);span.textContent=model.source.slice(at,stop);fragment.appendChild(span);at=stop;}
      content.replaceChildren(fragment);
    }else content.innerHTML=result.html;
    nodes=[...content.querySelectorAll('[data-reading-offset]')];drawnPage=page;drawnTo=result.to;
    pageInput.value=String(page+1);parent.querySelectorAll('[data-read-prev]').forEach(n=>n.disabled=page===0);parent.querySelectorAll('[data-read-next],[data-read-last]').forEach(n=>n.disabled=page===model.pages.length-1);
  }
  function locate(rawOffset){
    if(!nodes.length)return content;let low=0,high=nodes.length-1;
    while(low<high){const mid=(low+high+1)>>1;if(Number(nodes[mid].dataset.readingOffset)<=rawOffset)low=mid;else high=mid-1;}
    return nodes[low];
  }
  function sourceRange(rawOffset,length=0){
    const walker=doc.createTreeWalker(content,win.NodeFilter.SHOW_TEXT);let n,left=rawOffset-model.pages[page].from,right=left+length,a=null,b=null;
    while((n=walker.nextNode())){if(!a&&left<=n.length)a=[n,left];if(right<=n.length){b=[n,right];break;}left-=n.length;right-=n.length;}
    if(!a||!b)return null;const range=doc.createRange();range.setStart(...a);range.setEnd(...b);return range;
  }
  function scrollRange(range){
    const rect=range.getBoundingClientRect();if(scrollElement===win)win.scrollBy(0,rect.top-win.innerHeight/2);else parent.scrollTop+=rect.top-parent.getBoundingClientRect().top-parent.clientHeight/2;
  }
  function paragraphLength(start){const text=model.source.slice(start,Math.min(model.source.length,start+QUICK_MAX_CHARACTERS)),end=text.search(/[\r\n]/);return end<0?text.length:end;}
  function rangeWithin(node,offset){
    const walker=doc.createTreeWalker(node,win.NodeFilter.SHOW_TEXT);let text,left=offset;
    while((text=walker.nextNode())){if(left<=text.length){const range=doc.createRange();range.setStart(text,left);range.setEnd(text,Math.min(text.length,left+1));return range;}left-=text.length;}return null;
  }
  function restorePosition(rawOffset,center=true){
    if(rawOffset<=model.pages[page].from){if(scrollElement===win)parent.scrollIntoView({block:'start'});else parent.scrollTop=0;return;}
    if(effectiveSource){const range=sourceRange(rawOffset,Math.min(1,drawnTo-rawOffset));if(range)scrollRange(range);}
    else{
      const node=locate(rawOffset),start=Number(node.dataset.readingOffset),text=node.firstChild;
      if(text?.nodeType===3&&text.length===node.textContent.length&&model.source.slice(start,start+text.length)===text.data){
        const range=doc.createRange(),at=Math.max(0,Math.min(text.length,rawOffset-start));range.setStart(text,at);range.setEnd(text,Math.min(text.length,at+1));scrollRange(range);
      }else if(node.tagName==='P'&&node.textContent.length){
        // Inline formatting changes the source/rendered character count. Keep
        // the position within a giant paragraph instead of jumping to its top.
        const length=paragraphLength(start),at=Math.min(node.textContent.length,Math.round((rawOffset-start)*node.textContent.length/Math.max(1,length))),range=rangeWithin(node,at);
        if(range)scrollRange(range);else node.scrollIntoView({block:center?'center':'start'});
      }else node.scrollIntoView({block:center?'center':'start'});
    }
  }
  function goTo(index,rawOffset){
    if(disposed)return;
    page=Math.max(0,Math.min(model.pages.length-1,Number(index)||0));
    position=Math.max(model.pages[page].from,Math.min(model.pages[page].to,rawOffset ?? model.pages[page].from));draw();onPosition(position);restorePosition(position);
  }
  function revealMatch(match){
    if(disposed)return false;
    page=model.pageAt(match.from);position=match.from;draw(match.to);onPosition(position);
    let range=null;
    if(!effectiveSource){
      const node=locate(match.from),needle=model.source.slice(match.from,match.to),at=renderedMatchOffset(model.source,Number(node.dataset.readingOffset)||model.pages[page].from,node.textContent,match);
      if(at>=0&&at+needle.length<=node.textContent.length){
        const walker=doc.createTreeWalker(node,win.NodeFilter.SHOW_TEXT);let n,left=at,right=at+needle.length,start=null,end=null;
        while((n=walker.nextNode())){if(!start&&left<=n.length)start=[n,left];if(right<=n.length){end=[n,right];break;}left-=n.length;right-=n.length;}
        if(start&&end){range=doc.createRange();range.setStart(...start);range.setEnd(...end);}
      }
      // Markdown syntax and paragraph boundaries can hide the literal source
      // match. Show that bounded segment verbatim so every result stays usable.
      if(!range){draw(match.to,true);fallbackNotice.hidden=false;fallbackNotice.textContent='此匹配跨越排版内容，已在原文中定位。';}
    }
    if(effectiveSource)range=sourceRange(match.from,match.to-match.from);
    if(range){const selection=win.getSelection();selection.removeAllRanges();selection.addRange(range);scrollRange(range);}
    else restorePosition(position);
    return !!range;
  }
  function revealAnchor(hash){
    if(disposed||typeof hash!=='string'||!hash.startsWith('#'))return false;
    let wanted;try{wanted=decodeURIComponent(hash.slice(1)).trim().toLowerCase();}catch{return false;}
    const slug=value=>value.replace(/<[^>]*>/g,'').replace(/[\[\]`*_~]/g,'').trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-');
    const counts=new Map();
    for(const from of model.headings){
      const label=model.source.slice(from,from+256).split(/[\r\n]/,1)[0].replace(/^#{1,6}\s+/,'').trim(),base=slug(label),count=counts.get(base)||0;counts.set(base,count+1);
      if(wanted===label.toLowerCase()||wanted===(count?base+'-'+count:base)){goTo(model.pageAt(from),from);return true;}
    }
    return false;
  }
  const click=event=>{if(event.target.closest('[data-read-prev]'))goTo(page-1);else if(event.target.closest('[data-read-next]'))goTo(page+1);else if(event.target.closest('[data-read-last]'))goTo(model.pages.length-1);else if(event.target.closest('[data-outline-last]')){outlinePage=outlineCount-1;drawOutline();}};
  const change=event=>{if(event.target===pageInput)goTo(Number(pageInput.value)-1);else if(event.target===outlineInput){outlinePage=Math.max(0,Math.min(outlineCount-1,(Number(outlineInput.value)||1)-1));drawOutline();}else if(event.target===select&&select.value!==''){const from=Number(select.value);goTo(model.pageAt(from),from);}};
  function track(){
    frame=0;if(disposed||!nodes.length)return;
    const top=(scrollElement===win?0:parent.getBoundingClientRect().top)+64;let low=0,high=nodes.length-1;
    // Source-order block tops are monotonic; avoid laying out every node on
    // every scroll event, especially after enlarging quick-reader segments.
    while(low<high){const mid=(low+high+1)>>1;if(nodes[mid].getBoundingClientRect().top<=top)low=mid;else high=mid-1;}
    const visible=nodes[low];position=Number(visible.dataset.readingOffset);
    const singleText=visible.firstChild;
    if(singleText?.nodeType===3&&(effectiveSource||singleText.length===visible.textContent.length&&model.source.slice(position,position+singleText.length)===singleText.data)){
      const text=visible.firstChild;let a=0,b=Math.max(0,text.length-1);
      while(a<b){const mid=(a+b+1)>>1,range=doc.createRange();range.setStart(text,mid);range.setEnd(text,Math.min(text.length,mid+1));if(range.getBoundingClientRect().top<=top)a=mid;else b=mid-1;}
      position+=a;
    }else if(visible.tagName==='P'&&visible.textContent.length&&doc.caretRangeFromPoint){
      const rect=visible.getBoundingClientRect(),caret=doc.caretRangeFromPoint(Math.max(0,rect.left+4),top+2);
      if(caret&&visible.contains(caret.startContainer)){const prefix=doc.createRange();prefix.selectNodeContents(visible);prefix.setEnd(caret.startContainer,caret.startOffset);position+=Math.round(prefix.toString().length*paragraphLength(position)/visible.textContent.length);}
    }
    onPosition(position);
  }
  const scroll=()=>{if(disposed||frame)return;frame=win.requestAnimationFrame?win.requestAnimationFrame(track):win.setTimeout(track,16);};
  parent.addEventListener('click',click);parent.addEventListener('change',change);scrollElement.addEventListener('scroll',scroll,{passive:true});drawOutline();draw();
  if(offset>0)restorePosition(position);
  return {goTo,revealMatch,revealAnchor,restoreOffset:value=>{if(!disposed)restorePosition(value);},getPage:()=>page,getOffset:()=>{if(frame){if(win.cancelAnimationFrame)win.cancelAnimationFrame(frame);else win.clearTimeout(frame);track();}return position;},destroy(){disposed=true;if(frame){if(win.cancelAnimationFrame)win.cancelAnimationFrame(frame);else win.clearTimeout(frame);}parent.removeEventListener('click',click);parent.removeEventListener('change',change);scrollElement.removeEventListener('scroll',scroll);}};
}
window.YingXuPreview = Object.freeze({inline:inlineMarkdown,render,createDocument,createQuickDocument,renderPage,renderedMatchOffset,mount,PAGE_CHARACTERS,PAGE_LINES,OUTLINE_PAGE,QUICK_CHARACTERS,QUICK_LINES,QUICK_MAX_CHARACTERS,QUICK_MAX_LINES,QUICK_RENDER_ELEMENTS,QUICK_RENDER_CHARACTERS});
})();
