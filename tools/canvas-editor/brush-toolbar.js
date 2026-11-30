// Expose Excalidraw's actual tool defaults outside its responsive edit panel.
// These controls affect subsequent strokes, not selected or saved objects.
export function createBrushToolbar(mount) {
  const bar=document.createElement('div');
  bar.className='yingxu-brush-toolbar';
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','新笔画设置');
  const make=(title,type,options)=>{
    const label=document.createElement('label');
    label.append(title);
    const control=document.createElement(type);
    if(options)for(const [value,caption] of options)control.add(new Option(caption,value));
    label.append(control);
    bar.append(label);
    return control;
  };
  const mode=make('笔画','select',[['','选择模式'],['freedraw','自由画笔'],['solid','实线'],['dashed','虚线'],['dotted','点线']]);
  const width=make('粗细','select',[['1','细'],['2','中'],['4','粗']]);
  const color=make('颜色','input');
  color.type='color';
  bar.title='仅设置接下来绘制的笔画。已画笔画请选中后在编辑面板调整。';
  mount.before(bar);
  let api=null;
  function sync(state) {
    const tool=state?.activeTool?.type;
    const line=tool==='line'||tool==='arrow';
    const nextMode=tool==='freedraw'?'freedraw':line?(state.currentItemStrokeStyle||'solid'):'';
    if(mode.value!==nextMode)mode.value=nextMode;
    if(mode.disabled!==!api)mode.disabled=width.disabled=color.disabled=!api;
    const stroke=String(state?.currentItemStrokeWidth??1);
    if(!['1','2','4'].includes(stroke)){
      if(width.options[3]?.value!==stroke){
        if(width.options[3])width.remove(3);
        width.add(new Option(stroke,stroke));
      }
    }else if(width.options[3])width.remove(3);
    if(width.value!==stroke)width.value=stroke;
    const hex=String(state?.currentItemStrokeColor??'#1e1e1e');
    const nextColor=/^#[0-9a-f]{6}$/i.test(hex)?hex.toLowerCase():'#1e1e1e';
    if(color.value!==nextColor)color.value=nextColor;
  }
  mode.addEventListener('change',()=>{
    const value=mode.value;
    if(!api)return;
    if(!value){api.setActiveTool({type:'selection'});return;}
    if(value==='freedraw'){api.setActiveTool({type:'freedraw'});return;}
    const type=api.getAppState().activeTool.type;
    if(type!=='arrow'&&type!=='line')api.setActiveTool({type:'line'});
    api.updateScene({appState:{currentItemStrokeStyle:value}});
  });
  const update=(key,value)=>{
    if(!api)return;
    const tool=api.getAppState().activeTool.type;
    if(!['freedraw','line','arrow'].includes(tool))api.setActiveTool({type:'freedraw'});
    api.updateScene({appState:{[key]:value}});
  };
  width.addEventListener('change',()=>update('currentItemStrokeWidth',Number(width.value)));
  color.addEventListener('change',()=>update('currentItemStrokeColor',color.value));
  sync();
  return {sync,setAPI(value){api=value;sync(value?.getAppState());}};
}
