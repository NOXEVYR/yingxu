/* One media element per player. Timeline seeking is approximate, never frame exact. */
(() => {
  'use strict';
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const rates=[.25,.5,.75,1,1.25,1.5,2,3];
  const drawings={
    play:'<path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
    pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    replay:'<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>',
    back:'<path d="M8 4 3 8l5 4M3 8h10a7 7 0 0 1 0 14"/><text x="12" y="16" font-size="11" text-anchor="middle" fill="currentColor" stroke="none">5</text>',
    forward:'<path d="m16 4 5 4-5 4m5-4H11a7 7 0 0 0 0 14"/><text x="12" y="16" font-size="11" text-anchor="middle" fill="currentColor" stroke="none">5</text>',
    volume:'<path d="m11 5-5 4H3v6h3l5 4zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    mute:'<path d="m11 5-5 4H3v6h3l5 4zM16 9l6 6m0-6-6 6"/>',
    loop:'<path d="m18 2 4 4-4 4M2 11V8a2 2 0 0 1 2-2h18M6 22l-4-4 4-4m16-1v3a2 2 0 0 1-2 2H2"/>',
    fullscreen:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/>',
    restore:'<path d="M3 9h6V3m6 0v6h6M9 21v-6H3m18 0h-6v6"/>',
    fit:'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M7 5v14M17 5v14"/>',
    fill:'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="m8 9-3 3 3 3m8-6 3 3-3 3"/>',
    captions:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M10 9H6v6h4m8-6h-4v6h4"/>',
    pip:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 11h7v6h-7z" fill="currentColor"/>',
    more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    folder:'<path d="M3 7V4h6l3 3h9v3M3 7h8l2 3h9l-3 10H2z"/>',
    help:'<circle cx="12" cy="12" r="9"/><path d="M9 8a3 3 0 1 1 5 3c-2 1-2 2-2 3m0 3v.1"/>',
    enter:'<path d="M20 4v9a2 2 0 0 1-2 2H4m5-5-5 5 5 5"/>',
    previous:'<path d="M5 4v16m14-15L8 12l11 7z"/>',
    next:'<path d="M19 4v16M5 5l11 7-11 7z"/>',
    chart:'<path d="M3 3v18h18M8 16v-5m5 5V6m5 10v-8"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    mark:'<path d="M6 21V3h13l-3 5 3 5H6"/>',
    save:'<path d="M3 3h15l3 3v15H3zM7 3v6h10V3M7 21v-8h10v8"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    quick:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 8 6 4-6 4z"/>',
    studio:'<path d="M10 4H3v17h17v-7M14 3h7v7M9 15 21 3"/>'
  };
  function icon(name) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawings[name]||drawings.more}</svg>`; }
  function time(value) {
    if (!Number.isFinite(value)) return '—';
    const ms=Math.max(0,Math.round(value*1000));
    return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;
  }
  function parseTime(text) {
    const value=String(text).trim();
    if(!/^(?:\d+:){0,2}\d+(?:[.,]\d{1,3})?$/.test(value))return null;
    const parts=value.replace(',','.').split(':').map(Number);
    if(parts.some(n=>!Number.isFinite(n)) || parts.slice(1).some(n=>n>=60))return null;
    return parts.reduce((total,n)=>total*60+n,0);
  }
  function parseSubtitles(raw) {
    if(typeof raw!=='string'||raw.length>2*1024*1024)throw Error('字幕最多 2 MiB。');
    const cues=[];
    for(const block of raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split(/\n[ \t]*\n/)) {
      const lines=block.split('\n');if(/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0]))continue;
      const i=lines.findIndex(line=>line.includes('-->'));if(i<0)continue;
      const match=lines[i].match(/^\s*(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/);
      const start=match&&parseTime(match[1]),end=match&&parseTime(match[2]);
      if(start===null||end===null||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('字幕时间格式无效；请选择 UTF-8 的 SRT 或 WebVTT。');
      const text=lines.slice(i+1).join('\n').replace(/<[^>]*>/g,'').replace(/\{\\[^}]*\}/g,'');
      if(text.length>4000)throw Error('单条字幕过长。');
      cues.push({start,end,text});if(cues.length>10000)throw Error('字幕最多 10000 条。');
    }
    if(!cues.length)throw Error('未找到有效字幕；支持 UTF-8 SRT / WebVTT 纯文字。');
    return cues.sort((a,b)=>a.start-b.start);
  }
  function mount(parent, options={}) {
    const controller=new AbortController(),signal=controller.signal;
    const shell=document.createElement('section');shell.className='video-player';
    const button=(command,name,label,key='',extra='')=>`<button type="button" class="video-icon-button" data-command="${command}" title="${label}${key?' · '+key:''}" aria-label="${label}" ${extra}>${icon(name)}</button>`;
    shell.innerHTML=`<div class="video-screen" tabindex="0" aria-label="视频播放器"><video playsinline preload="auto"></video>
      <div class="video-subtitles" aria-live="off" hidden></div>
      <div class="video-message" role="status"><p></p>${button('retry','replay','重新加载视频','','hidden')}</div>
      <div class="video-notice" role="status" hidden></div>
      <div class="video-control-hit-area" aria-hidden="true"></div>
      <div class="video-controls"><div class="video-timeline"><div class="video-buffered" aria-hidden="true"></div><input class="video-seek" type="range" min="0" max="1" step="0.001" value="0" aria-label="播放位置" aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Home End PageUp PageDown"><output class="video-hover-time" hidden></output></div>
      <div class="video-buttons">${button('play','play','播放','Space / K','aria-keyshortcuts="Space K"')}${button('back','back','后退 5 秒','←；Shift+← 30 秒','aria-keyshortcuts="ArrowLeft Shift+ArrowLeft"')}${button('forward','forward','前进 5 秒','→；Shift+→ 30 秒','aria-keyshortcuts="ArrowRight Shift+ArrowRight"')}
      <button type="button" class="video-time" data-command="goto" title="跳转时间 · G" aria-label="输入时间定位" aria-keyshortcuts="G">00:00:00.000 / —</button><span class="video-spacer"></span>
      ${button('mute','volume','静音','M','aria-keyshortcuts="M" aria-pressed="false"')}<input class="video-volume" type="range" min="0" max="1" step="0.05" value="1" aria-label="音量" title="音量 · ↑ / ↓">
      <select class="video-rate" aria-label="播放倍速" title="播放倍速 · [ / ]">${rates.map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select>
      ${button('loop','loop','单片循环','L','aria-keyshortcuts="L" aria-pressed="false"')}${button('captions','captions','载入字幕','C','aria-keyshortcuts="C" aria-pressed="false"')}${button('fit','fit','填满画面（会裁掉边缘）','V','aria-keyshortcuts="V" aria-pressed="false"')}${button('more','more','播放选项与快捷键','','aria-expanded="false"')}${button('fullscreen','fullscreen','全屏','F / 双击；Esc 退出','aria-keyshortcuts="F" aria-pressed="false"')}</div></div>
      <section class="video-options" role="dialog" aria-label="播放选项" hidden tabindex="-1"><div class="video-panel-heading"><strong>播放选项</strong>${button('close-panel','close','关闭播放选项','Esc')}</div>
      <form class="video-goto-form"><label>跳转时间<input class="video-goto" type="text" inputmode="decimal" placeholder="00:01:23.500 或秒数" autocomplete="off"></label>${button('submit-goto','enter','跳转到输入时间','Enter')}</form>
      <p class="video-goto-error" role="status" hidden></p><div class="video-option-actions">${button('restart','replay','从头播放','Home 只定位')}${button('load-captions','folder','选择字幕文件')}${button('pip','pip','画中画')}${button('help','help','查看快捷键','?')}</div>
      <input class="video-subtitle-file" type="file" accept=".srt,.vtt" aria-label="选择本机字幕文件" hidden><p class="video-caption-info">字幕仅在本窗口读取：UTF-8 SRT / WebVTT 纯文字，不上传。</p><p class="video-media-info"></p>
      <dl class="video-help" hidden><dt>播放 / 暂停</dt><dd>Space / K</dd><dt>前后 5 秒 / 30 秒</dt><dd>← → / Shift + ← →</dd><dt>音量 / 静音</dt><dd>↑ ↓ / M</dd><dt>倍速减 / 增</dt><dd>[ / ]</dd><dt>首 / 尾 / 百分比</dt><dd>Home / End / 0—9</dd><dt>单片循环 / 字幕</dt><dd>L / C</dd><dt>显示比例 / 时间定位</dt><dd>V / G</dd><dt>全屏 / 退出</dt><dd>F / Esc</dd><dt>快捷键说明</dt><dd>?</dd></dl></section></div>`;
    parent.replaceChildren(shell);
    const $=q=>shell.querySelector(q),screen=$('.video-screen'),video=$('video'),controls=$('.video-controls'),hitArea=$('.video-control-hit-area'),message=$('.video-message'),seekbar=$('.video-seek'),panel=$('.video-options');
    video.setAttribute('aria-label',options.name||'视频');
    let destroyed=false,hideTimer=0,noticeTimer=0,clickTimer=0,scrubbing=false,wasPlaying=false,scrubStart=0,started=false,frameCallback=0,ab=null,lastPTS=null,pendingRestore=options.playback||null,subtitleGeneration=0,cues=[],captionsOn=false,subtitleIndex=0,lastSubtitleTime=-1;
    const on=(node,event,fn,extra={})=>node.addEventListener(event,fn,{signal,...extra});
    function status(text,retry=false) { $('.video-message p').textContent=text;message.hidden=!text;$('[data-command="retry"]').hidden=!retry;if(text)reveal(); }
    function notify(text) {const node=$('.video-notice');node.textContent=text;node.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{node.hidden=true;},1800);}
    function reveal() {
      if(destroyed)return;screen.classList.remove('controls-hidden');clearTimeout(hideTimer);
      if(!video.paused&&!scrubbing&&panel.hidden&&message.hidden)hideTimer=setTimeout(()=>{
        if(!controls.matches(':hover')&&!controls.contains(document.activeElement)&&panel.hidden)screen.classList.add('controls-hidden');
      },2200);
    }
    function decorate(command,name,label,key='') {
      const node=$(`[data-command="${command}"]`);
      if(node.dataset.icon!==name){node.innerHTML=icon(name);node.dataset.icon=name;}
      node.setAttribute('aria-label',label);node.title=label+(key?' · '+key:'');
    }
    function updateSubtitles() {
      const node=$('.video-subtitles'),t=video.currentTime;
      if(!captionsOn||!cues.length){node.hidden=true;return;}
      if(t<lastSubtitleTime)subtitleIndex=0;
      while(subtitleIndex<cues.length&&cues[subtitleIndex].end<=t)subtitleIndex++;
      const current=[];for(let i=subtitleIndex;i<cues.length&&cues[i].start<=t;i++)if(cues[i].end>t)current.push(cues[i].text);
      const text=current.join('\n');if(node.textContent!==text)node.textContent=text;node.hidden=!text;lastSubtitleTime=t;
    }
    function update() {
      if(destroyed)return;
      const duration=video.duration,available=Number.isFinite(duration)&&duration>0;
      seekbar.disabled=!available;seekbar.max=available?duration:1;
      if(!scrubbing)seekbar.value=Number.isFinite(video.currentTime)?video.currentTime:0;
      const current=scrubbing?Number(seekbar.value):video.currentTime;
      $('.video-time').textContent=`${time(current)} / ${time(duration)}`;seekbar.setAttribute('aria-valuetext',`${time(current)} / ${time(duration)}`);
      seekbar.style.setProperty('--progress',`${available?clamp(current/duration*100,0,100):0}%`);
      decorate('play',video.ended&&!video.loop?'replay':video.paused?'play':'pause',video.ended&&!video.loop?'重新播放':video.paused?'播放':'暂停','Space / K');
      const muted=video.muted||!video.volume;decorate('mute',muted?'mute':'volume',muted?'恢复声音':'静音','M');$('[data-command="mute"]').setAttribute('aria-pressed',String(muted));
      $('.video-volume').value=video.muted?0:video.volume;$('.video-volume').setAttribute('aria-valuetext',`${Math.round((video.muted?0:video.volume)*100)}%`);
      $('.video-rate').value=String(video.playbackRate);$('[data-command="loop"]').setAttribute('aria-pressed',String(video.loop));
      $('[data-command="fullscreen"]').disabled=!document.fullscreenEnabled;
      $('[data-command="pip"]').disabled=!(document.pictureInPictureEnabled&&video.requestPictureInPicture&&video.readyState>=2);
      $('[data-command="pip"]').title=$('[data-command="pip"]').disabled?'当前环境不支持画中画，或画面尚未就绪':'画中画';
      $('.video-media-info').textContent=video.videoWidth?`${video.videoWidth} × ${video.videoHeight} · 时长 ${time(duration)} · 时间定位不等于可靠逐帧`:'等待视频画面；可播放格式取决于当前环境。';
      updateSubtitles();options.onTime?.(video.currentTime,lastPTS);
    }
    function buffer() {
      const node=$('.video-buffered');node.replaceChildren();if(!Number.isFinite(video.duration)||video.duration<=0)return;
      for(let i=0;i<video.buffered.length;i++){const part=document.createElement('span');part.style.left=`${video.buffered.start(i)/video.duration*100}%`;part.style.width=`${(video.buffered.end(i)-video.buffered.start(i))/video.duration*100}%`;node.append(part);}
    }
    async function play() {
      if(destroyed)return;if(pendingRestore)pendingRestore={...pendingRestore,playing:true};try {await video.play();if(!destroyed)status('');}
      catch(error){if(destroyed||error.name==='AbortError')return;status(error.name==='NotAllowedError'?'自动播放受限，请点击播放。':'无法开始播放；请重试或检查文件编码。',error.name!=='NotAllowedError');update();}
    }
    function pause(){clearTimeout(clickTimer);if(pendingRestore)pendingRestore={...pendingRestore,playing:false};video.pause();}
    function toggle(){if(video.paused)play();else pause();}
    function seek(seconds){if(Number.isFinite(seconds)&&Number.isFinite(video.duration))video.currentTime=clamp(seconds,0,video.duration);reveal();update();}
    function snapshot(){return {time:Number.isFinite(video.currentTime)?video.currentTime:0,playing:!video.paused,volume:video.volume,muted:video.muted,rate:video.playbackRate,loop:video.loop,...(pendingRestore||{})};}
    function restore(value) {
      if(!value||destroyed)return;pendingRestore={...value};
      // Some engines expose duration before a seekable first picture. Applying
      // the initial time at metadata alone can silently clamp the handoff to 0.
      if(video.readyState<2)return;
      pendingRestore=null;
      if(Number.isFinite(value.volume))video.volume=clamp(value.volume,0,1);
      video.muted=value.muted===true;if(rates.includes(value.rate))video.playbackRate=value.rate;
      video.loop=value.loop===true;if(video.loop)setAB(null,null);if(Number.isFinite(value.time)&&value.time>=0)seek(value.time);
      if(value.playing===true)play();else pause();started=true;update();
    }
    async function fullscreen(){try{if(document.fullscreenElement===screen)await document.exitFullscreen();else await screen.requestFullscreen();}catch(_){notify('无法进入全屏，请重新点击全屏按钮。');}reveal();}
    function openPanel(mode='more') {
      panel.hidden=false;$('[data-command="more"]').setAttribute('aria-expanded','true');
      $('.video-goto').value=time(video.currentTime);$('.video-goto-error').hidden=true;$('.video-help').hidden=mode!=='help';
      (mode==='goto'?$('.video-goto'):panel).focus({preventScroll:true});if(mode==='goto')$('.video-goto').select();reveal();
    }
    function closePanel(){panel.hidden=true;$('[data-command="more"]').setAttribute('aria-expanded','false');screen.focus({preventScroll:true});reveal();}
    function goto(){const value=parseTime($('.video-goto').value);if(value===null||!Number.isFinite(video.duration)||value>video.duration){$('.video-goto-error').textContent='请输入范围内的秒数或 时:分:秒.毫秒。';$('.video-goto-error').hidden=false;return;}seek(value);closePanel();}
    function captions(){if(!cues.length){openPanel();$('.video-subtitle-file').click();return;}captionsOn=!captionsOn;$('[data-command="captions"]').setAttribute('aria-pressed',String(captionsOn));decorate('captions','captions',captionsOn?'关闭字幕':'显示字幕','C');updateSubtitles();notify(captionsOn?'字幕已开启':'字幕已关闭');}
    function volume(delta){video.volume=clamp(video.volume+delta,0,1);video.muted=false;notify(`音量 ${Math.round(video.volume*100)}%`);}
    function rate(delta){const i=rates.indexOf(video.playbackRate);video.playbackRate=rates[clamp((i<0?3:i)+delta,0,rates.length-1)];notify(`${video.playbackRate}×`);}
    const commands={play:toggle,back:()=>seek(video.currentTime-5),forward:()=>seek(video.currentTime+5),mute:()=>{if(!video.volume){video.volume=.5;video.muted=false;}else video.muted=!video.muted;},
      loop:()=>{video.loop=!video.loop;if(video.loop)setAB(null,null);update();notify(video.loop?'单片循环已开启':'单片循环已关闭');},fullscreen,
      fit:()=>{const fill=screen.classList.toggle('video-fill');decorate('fit',fill?'fill':'fit',fill?'完整显示画面':'填满画面（会裁掉边缘）','V');$('[data-command="fit"]').setAttribute('aria-pressed',String(fill));notify(fill?'填满画面 · 部分边缘裁切':'完整显示 · 保持原比例');},
      more:()=>panel.hidden?openPanel():closePanel(),goto:()=>openPanel('goto'),'close-panel':closePanel,'submit-goto':goto,help:()=>openPanel('help'),captions,'load-captions':()=>$('.video-subtitle-file').click(),
      restart:()=>{seek(0);play();closePanel();},retry:()=>{pendingRestore=snapshot();started=false;status('正在重新打开视频…');video.load();},
      pip:async()=>{try{if(document.pictureInPictureElement===video)await document.exitPictureInPicture();else await video.requestPictureInPicture();}catch(_){notify('当前环境未能打开画中画。');}}
    };
    on(screen,'click',event=>{const node=event.target.closest('[data-command]');if(!node||node.disabled)return;commands[node.dataset.command]?.();if(!controls.contains(node)&&!panel.contains(node)&&!['more','goto','captions'].includes(node.dataset.command))screen.focus({preventScroll:true});reveal();});
    on($('.video-goto-form'),'submit',event=>{event.preventDefault();goto();});
    on(video,'click',event=>{if(!panel.hidden){closePanel();return;}clearTimeout(clickTimer);if(event.detail<2)clickTimer=setTimeout(toggle,220);});
    on(video,'dblclick',event=>{event.preventDefault();clearTimeout(clickTimer);fullscreen();});
    on(screen,'pointermove',reveal);on(screen,'pointerleave',reveal);on(screen,'focusin',reveal);on(screen,'focusout',reveal);
    on(hitArea,'pointerenter',reveal);on(hitArea,'click',event=>{event.preventDefault();event.stopPropagation();reveal();});
    function beginScrub(){if(scrubbing||seekbar.disabled)return;wasPlaying=!video.paused;scrubStart=video.currentTime;scrubbing=true;video.pause();reveal();}
    function finishScrub(cancel=false){if(!scrubbing)return;const resume=wasPlaying;seek(cancel?scrubStart:Number(seekbar.value));scrubbing=false;if(resume)play();update();reveal();}
    on(seekbar,'pointerdown',beginScrub);on(seekbar,'input',()=>{beginScrub();if(Number.isFinite(video.duration))video.currentTime=Number(seekbar.value);update();});on(seekbar,'change',()=>finishScrub());
    on(seekbar,'keydown',event=>{
      if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.ctrlKey||event.metaKey||event.altKey||scrubbing||seekbar.disabled||!Number.isFinite(video.duration)||video.duration<=0)return;
      let target;
      if(event.key==='ArrowLeft')target=video.currentTime-(event.shiftKey?30:5);
      else if(event.key==='ArrowRight')target=video.currentTime+(event.shiftKey?30:5);
      else if(event.key==='PageUp')target=video.currentTime+30;
      else if(event.key==='PageDown')target=video.currentTime-30;
      else if(event.key==='Home')target=0;
      else if(event.key==='End')target=video.duration;
      else return;
      // Suppress the range's default input/change path: discrete keyboard seeks
      // keep play/pause state and must not restart playback at the end.
      event.preventDefault();event.stopPropagation();seek(target);
    });
    on(window,'pointerup',()=>finishScrub());on(window,'pointercancel',()=>finishScrub(true));on(seekbar,'blur',()=>finishScrub());
    on(seekbar,'pointermove',event=>{if(!Number.isFinite(video.duration))return;const r=seekbar.getBoundingClientRect(),fraction=clamp((event.clientX-r.left)/r.width,0,1),label=$('.video-hover-time');label.textContent=time(fraction*video.duration);label.style.left=`${clamp(fraction*100,8,92)}%`;label.hidden=false;});
    on(seekbar,'pointerleave',()=>{$('.video-hover-time').hidden=true;});
    on($('.video-volume'),'input',event=>{video.volume=Number(event.target.value);video.muted=false;});on($('.video-rate'),'change',event=>{video.playbackRate=Number(event.target.value);});
    on($('.video-subtitle-file'),'change',async event=>{
      const file=event.target.files[0],generation=++subtitleGeneration;event.target.value='';if(!file)return;
      try {if(file.size>2*1024*1024||!(/\.(srt|vtt)$/i.test(file.name)))throw Error('请选择不超过 2 MiB 的 SRT / WebVTT 字幕。');
        const parsed=parseSubtitles(await file.text());if(destroyed||generation!==subtitleGeneration)return;
        cues=parsed;captionsOn=true;subtitleIndex=0;lastSubtitleTime=-1;$('.video-caption-info').textContent=`${file.name} · ${cues.length} 条 · 仅本窗口，纯文字显示`;
        $('[data-command="captions"]').setAttribute('aria-pressed','true');decorate('captions','captions','关闭字幕','C');updateSubtitles();notify('字幕已载入');
      }catch(error){if(!destroyed&&generation===subtitleGeneration){$('.video-caption-info').textContent=error.message;notify(error.message);}}
    });
    on(screen,'keydown',event=>{
      if(event.defaultPrevented||event.isComposing||event.keyCode===229||event.ctrlKey||event.metaKey||event.altKey)return;
      const key=event.key.toLowerCase();
      if(key==='escape'&&!panel.hidden){event.preventDefault();event.stopPropagation();closePanel();return;}
      if(event.target.closest('input,textarea,select,button,[contenteditable]'))return;
      let handled=true;
      if(key===' '||key==='k')toggle();else if(key==='arrowleft')seek(video.currentTime-(event.shiftKey?30:5));else if(key==='arrowright')seek(video.currentTime+(event.shiftKey?30:5));
      else if(key==='arrowup')volume(.05);else if(key==='arrowdown')volume(-.05);else if(key==='m')commands.mute();else if(key==='l')commands.loop();else if(key==='f')fullscreen();
      else if(key==='home')seek(0);else if(key==='end')seek(video.duration);else if(/^[0-9]$/.test(key))seek(video.duration*Number(key)/10);
      else if(key==='[')rate(-1);else if(key===']')rate(1);else if(key==='g')openPanel('goto');else if(key==='v')commands.fit();else if(key==='c')captions();else if(key==='?')openPanel('help');
      else if(key==='escape'&&document.fullscreenElement===screen)document.exitFullscreen().catch(()=>{});else handled=false;
      if(handled){event.preventDefault();event.stopPropagation();reveal();update();}
    });
    on(video,'loadedmetadata',()=>{update();status('正在准备画面…');if(pendingRestore)restore(pendingRestore);});
    on(video,'loadeddata',()=>{status('');if(!started){started=true;if(pendingRestore)restore(pendingRestore);else if(options.autoplay)play();}update();});
    on(video,'waiting',()=>status('正在缓冲…'));on(video,'seeking',()=>status('正在定位…'));on(video,'seeked',()=>{status('');update();});on(video,'playing',()=>{status('');reveal();});
    on(video,'error',()=>{status(`无法播放此视频（${video.error?.code||'未知'}）。当前环境可能不支持文件容器或编码；重新加载仍失败时，请使用兼容格式。`,true);reveal();});
    for(const event of ['timeupdate','durationchange','play','pause','ended','volumechange','ratechange'])on(video,event,()=>{
      if(ab&&!video.paused&&video.currentTime>=ab[1])video.currentTime=ab[0];update();if(['play','pause','ended'].includes(event))reveal();
    });
    on(video,'progress',buffer);on(video,'durationchange',buffer);
    on(document,'fullscreenchange',()=>{const active=document.fullscreenElement===screen;decorate('fullscreen',active?'restore':'fullscreen',active?'退出全屏':'全屏','F / 双击；Esc 退出');$('[data-command="fullscreen"]').setAttribute('aria-pressed',String(active));reveal();});
    on(document,'visibilitychange',()=>{if(document.hidden&&document.pictureInPictureElement!==video)pause();});on(window,'pagehide',()=>destroy());
    if(video.requestVideoFrameCallback){const frame=(_,metadata)=>{if(destroyed)return;lastPTS=metadata.mediaTime;if(ab&&!video.paused&&!video.seeking&&video.currentTime>=ab[1])video.currentTime=ab[0];updateSubtitles();options.onTime?.(video.currentTime,lastPTS);frameCallback=video.requestVideoFrameCallback(frame);};frameCallback=video.requestVideoFrameCallback(frame);}
    function destroy(){if(destroyed)return;destroyed=true;controller.abort();clearTimeout(hideTimer);clearTimeout(noticeTimer);clearTimeout(clickTimer);if(frameCallback)video.cancelVideoFrameCallback(frameCallback);if(document.pictureInPictureElement===video)document.exitPictureInPicture().catch(()=>{});if(document.fullscreenElement===screen)document.exitFullscreen().catch(()=>{});video.pause();video.removeAttribute('src');video.load();cues=[];}
    function setAB(a,b){ab=Number.isFinite(a)&&Number.isFinite(b)&&b>a?[a,b]:null;if(ab)video.loop=false;video.dispatchEvent(new CustomEvent('yingxu-ab-change',{detail:{enabled:!!ab}}));update();}
    status('正在打开视频…');video.src=options.src;update();screen.focus({preventScroll:true});
    return {video,shell,screen,seek,play,pause,destroy,snapshot,restore,time,setAB,closeOptions:()=>{if(!panel.hidden)closePanel();}};
  }
  window.YingXuVideo={mount,time,parseTime,parseSubtitles,icon};
})();
