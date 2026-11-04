/* Only the host supplies text. This page has no API, disk or network access. */
(() => {
  'use strict';
  const body=document.querySelector('#document'),name=document.querySelector('#filename'),mode=document.querySelector('#mode'),notice=document.querySelector('#notice');
  let file=null,source=false,model=null,reader=null,offset=0,search=null,serial=0;
  function render() {
    if(!file)return;
    if(reader)offset=reader.getOffset();
    reader?.destroy();reader=null;
    const paged=model.pages.length>1;body.classList.remove('source');
    reader=window.YingXuPreview.mount({parent:body,model,source,offset,compact:true,onPosition:value=>{offset=value;},scrollElement:window});
    mode.textContent=source?'排版阅览':'查看源码';
    notice.textContent=paged?'内容较长，已按大段载入；段内连续滚动，目录和查找覆盖全文。':'';
  }
  window.chrome.webview.addEventListener('message',event=>{
    const value=event.data;
    if(!value||typeof value.name!=='string'||typeof value.content!=='string'||typeof value.markdown!=='boolean')return;
    search?.close(false);reader?.destroy();reader=null;serial++;offset=0;file=value;model=window.YingXuPreview.createQuickDocument(file.content);source=!value.markdown;name.textContent=value.name;
    document.title=value.name+' · 映序快速阅览';mode.hidden=!value.markdown;render();window.scrollTo(0,0);
  });
  mode.addEventListener('click',()=>{source=!source;render();});
  window.addEventListener('resize',()=>{
    if(!reader||offset<=0)return;
    const current=reader, saved=offset;
    window.requestAnimationFrame(()=>{if(reader===current)current.restoreOffset(saved);});
  });
  const searchMount=document.querySelector('#readerSearch'),find=document.querySelector('#find');
  if(searchMount && window.YingXuDocumentSearch){
    search=window.YingXuDocumentSearch.install({parent:searchMount,getDocument:()=>file?{key:serial,segments:[{id:'document',text:file.content}]}:null,onReveal:match=>{
      return reader?.revealMatch(match);
    }});
    find.addEventListener('click',()=>search.open());
    document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='f'){event.preventDefault();search.open();}});
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a');if(!link)return;event.preventDefault();
    const href=link.getAttribute('href');if(href?.startsWith('#'))reader?.revealAnchor(href);
  });
  window.addEventListener('pagehide',()=>{serial++;search?.close(false);reader?.destroy();reader=null;file=null;model=null;});
})();
