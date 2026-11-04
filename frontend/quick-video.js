(() => {
  'use strict';
  let player=null;
  window.yingxuQuickVideoState=()=>{const value=player?.snapshot()||null;player?.pause();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});return value;};
  window.chrome.webview.addEventListener('message',event=>{
    const data=event.data;
    if(data?.action==='pause'){player?.pause();return;}
    if(data?.action==='exit-fullscreen'){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});return;}
    if(data?.action==='restore-playback'){player?.restore(data.playback);return;}
    if(data?.action!=='open-video'||typeof data.name!=='string'||data.src!==new URL('media',location.href).href)return;
    if(player)return; // Duplicate host readiness must never restart playback.
    document.title=data.name+' · 映序快速播放';
    player=window.YingXuVideo.mount(document.querySelector('#player'),{name:data.name,src:data.src,autoplay:!data.playback,playback:data.playback});
  });
  document.addEventListener('keydown',event=>{
    if(event.isComposing||event.altKey||event.metaKey||!event.ctrlKey||event.key.toLowerCase()!=='o'||event.target.closest('input,textarea,select,[contenteditable]'))return;
    event.preventDefault();window.chrome.webview.postMessage({action:'choose-video'});
  });
})();
