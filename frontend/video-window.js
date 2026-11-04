/* Browser quick window: read-only registered media, or an explicitly chosen local File. */
(() => {
  'use strict';
  const params=new URLSearchParams(location.search),source=params.get('source'),id=params.get('id'),nonce=params.get('handoff');
  const validId=/^[a-f0-9]{32}$/.test(id||'')&&['file','external'].includes(source);
  const opener=window.opener;let player=null,blob=null,disposed=false,playback=null,generation=0,received=false;
  const $=q=>document.querySelector(q),send=(action,extra={})=>{if(opener&&!opener.closed&&nonce)opener.postMessage({action,nonce,...extra},location.origin);};
  const error=text=>{$('#quickError').textContent=text;$('#quickError').hidden=!text;};
  $('#quickOpen').innerHTML=YingXuVideo.icon('folder');$('#quickStudio').innerHTML=YingXuVideo.icon('studio');
  function mount(name,src,initial=null){player?.destroy();player=YingXuVideo.mount($('#quickPlayer'),{name,src,autoplay:!initial,playback:initial});$('#quickTitle').textContent=name+' · 快速播放';document.title=name+' · 映序快速播放';error('');}
  window.addEventListener('message',event=>{
    const data=event.data;if(disposed||event.origin!==location.origin||event.source!==opener||!nonce||data?.nonce!==nonce||data.action!=='quick-window-state'||received)return;
    received=true;playback=data.playback||null;if(player)player.restore(playback);send('quick-window-accepted');
  });
  async function load(){
    if(!validId){if(id)error('视频引用无效，请返回工作台重新打开。');return;}
    const token=++generation;
    try{const response=await fetch(source==='file'?`/api/items/${id}`:`/api/external/${id}`);const detail=await response.json();if(!response.ok)throw Error(detail.error||'无法读取视频。');if(disposed||token!==generation)return;
      if(detail.kind!=='video'||String(detail.id)!==id)throw Error('此条目不是可播放的视频。');
      const url=source==='file'?`/api/media/${id}`:`/api/external-media/${id}`;
      // Parent playback state arrives after this readiness message; start paused until handoff.
      mount(detail.name,url,playback||{time:0,playing:!nonce,volume:1,muted:false,rate:1,loop:false});send('quick-window-ready');
    }catch(e){if(!disposed&&token===generation){error(e.message);send('quick-window-error',{error:e.message});}}
  }
  $('#quickOpen').onclick=()=>$('#quickFile').click();
  $('#quickFile').onchange=event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;generation++;received=true;send('quick-window-accepted');player?.destroy();if(blob)URL.revokeObjectURL(blob);blob=URL.createObjectURL(file);mount(file.name,blob);
  };
  $('#quickStudio').onclick=()=>{
    if(opener&&!opener.closed&&nonce&&validId&&!blob){send('quick-window-return',{playback:player?.snapshot()});player?.pause();opener.focus();}
    else if(opener&&!opener.closed){player?.pause();opener.focus();}
    else {player?.pause();window.open('/','_blank');}
  };
  document.addEventListener('keydown',event=>{if(event.isComposing||event.altKey||event.metaKey||!event.ctrlKey||event.key.toLowerCase()!=='o'||event.target.closest('input,textarea,select,[contenteditable]'))return;event.preventDefault();$('#quickFile').click();});
  window.addEventListener('pagehide',()=>{disposed=true;generation++;player?.destroy();if(blob)URL.revokeObjectURL(blob);send('quick-window-closed');});
  load();
})();
