/* Drawing-only adaptation of Excalidraw 0.18.1's interactive selection renderer.
 * Exact pinned anchors deliberately fail the build on upstream changes. No hit
 * testing, scene elements, history, document strokes or export code is patched.
 */
export function strokeSelectionContrast(context, zoom, draw) {
  const width = context.lineWidth;
  context.save();
  try {
    context.lineWidth = width + 4 / zoom;
    context.strokeStyle = '#000';
    draw();
    context.lineWidth = width + 2 / zoom;
    context.strokeStyle = '#fff';
    draw();
  } finally {
    context.restore();
  }
  draw(); // Original color, width, dash pattern, transform and geometry.
}

const patches = [
  {
    marker: '$1=(e,o,t)=>{let{angle:r,x1:n,y1:i,x2:a,y2:l,selectionColors:s,cx:c,cy:m,dashed:d,activeEmbeddable:p}=t,',
    end: '},y5=', context: 'e', zoom: 'o.zoom.value',
    stroke: 'nl(e,n-b,i-b,u+b*2,h+b*2,c,m,r)',
  },
  {
    marker: 'vP=(e,t,n,r)=>{t.save(),t.translate(e.x+n.scrollX,e.y+n.scrollY),t.fillStyle="rgba(0, 0, 200, 0.04)";',
    end: '},Fn=', context: 't', zoom: 'n.zoom.value',
    stroke: 't.strokeRect(o,o,e.width,e.height)',
  },
  {
    marker: 'C5=(e,o,t,r)=>{o.save();let n=vl*2/t.zoom.value,',
    end: '},Z1=', context: 'o', zoom: 't.zoom.value',
    stroke: 'o.strokeRect(c,m,i,a)',
  },
];

export function selectionContrast(source) {
  let contents = source, replacements = 0;
  for (const {marker, end, context, zoom, stroke} of patches) {
    const start = contents.indexOf(marker);
    if (start < 0) continue;
    const stop = contents.indexOf(end, start);
    if (stop < 0 || contents.indexOf(marker, start + marker.length) >= 0)
      throw new Error('Pinned selection renderer changed or is ambiguous');
    const original = contents.slice(start, stop);
    if (original.split(stroke).length !== 2)
      throw new Error('Pinned selection stroke changed or is ambiguous');
    const changed = original.replace(stroke,
      `yxStrokeSelectionContrast(${context},${zoom},()=>${stroke})`);
    contents = contents.slice(0, start) + changed + contents.slice(stop);
    replacements++;
  }
  if (replacements) {
    contents = `const yxStrokeSelectionContrast=${strokeSelectionContrast.toString()};\n` + contents;
  }
  return {contents, replacements};
}
