const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const plugin=()=>import(pathToFileURL(path.resolve(__dirname,'../tools/canvas-editor/selection-contrast-plugin.mjs')));

test('selection painting preserves original dash, transform and color across zoom levels',async()=>{
  const {strokeSelectionContrast}=await plugin();
  for(const zoom of [.25,.5,1,2,4]) {
    const state={lineWidth:1/zoom,strokeStyle:'#6965db',dash:[8/zoom,4/zoom],lineDashOffset:12/zoom,transform:[zoom,0,0,zoom,17,23]};
    const original=structuredClone(state),stack=[],draws=[];
    state.save=()=>stack.push({...state});
    state.restore=()=>Object.assign(state,stack.pop());
    strokeSelectionContrast(state,zoom,()=>draws.push({width:state.lineWidth*zoom,color:state.strokeStyle,dash:state.dash,offset:state.lineDashOffset,transform:state.transform}));
    assert.deepEqual(draws.map(d=>[d.width,d.color]),[[5,'#000'],[3,'#fff'],[1,'#6965db']]);
    for(const draw of draws){assert.deepEqual(draw.dash,original.dash);assert.deepEqual(draw.transform,original.transform);assert.equal(draw.offset,original.lineDashOffset);}
    for(const key of Object.keys(original))assert.deepEqual(state[key],original[key]);
    assert.equal(stack.length,0);
  }
});

test('a failed underlay restores canvas state before propagating the draw error',async()=>{
  const {strokeSelectionContrast}=await plugin();
  const state={lineWidth:1,strokeStyle:'purple',save(){this.saved=[this.lineWidth,this.strokeStyle]},restore(){[this.lineWidth,this.strokeStyle]=this.saved}};
  assert.throws(()=>strokeSelectionContrast(state,1,()=>{throw Error('draw failed')}),/draw failed/);
  assert.equal(state.lineWidth,1);assert.equal(state.strokeStyle,'purple');
});

test('build adaptation leaves unrelated scene and export drawing byte-for-byte alone',async()=>{
  const {selectionContrast}=await plugin();
  const source='function renderUserShape(ctx){ctx.strokeRect(1,2,3,4);ctx.fillRect(2,3,4,5)}';
  assert.deepEqual(selectionContrast(source),{contents:source,replacements:0});
  assert.throws(()=>selectionContrast('$1=(e,o,t)=>{let{angle:r,x1:n,y1:i,x2:a,y2:l,selectionColors:s,cx:c,cy:m,dashed:d,activeEmbeddable:p}=t,changedUpstream();'),/Pinned selection renderer/);
});
