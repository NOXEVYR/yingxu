'use strict';
// Pure Node measurement of indexing, actual first-segment rendering and search.
// No browser, native window, network, user data or application service is used.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{performance}=require('node:perf_hooks');
const root=path.resolve(process.argv[2]),kind=process.argv[3],variant=process.argv[4]||'candidate';
const fixtures={
  ordinary:()=>('## Synthetic section\r\n\r\n'+'read-only synthetic paragraph '.repeat(24)+'\r\n\r\n').repeat(180)+'TAIL-ORDINARY',
  threshold:()=>('paragraph '.repeat(1999)+'\n\n').repeat(10)+'TAIL-THRESHOLD',
  long:()=>('paragraph '.repeat(999)+'\n\n').repeat(180)+'TAIL-LONG',
  maximum:()=>('paragraph '.repeat(999)+'\n\n').repeat(839)+'TAIL-MAXIMUM',
  short_lines:()=>('x\n').repeat(160000)+'TAIL-SHORT',
  dense_inline:()=>('*a* ').repeat(40000)+'TAIL-INLINE',
  wide_table:()=>('| '+Array(80).fill('cell').join(' | ')+' |\n')+('| '+Array(80).fill('---').join(' | ')+' |\n')+('| '+Array(80).fill('cell').join(' | ')+' |\n').repeat(300)+'TAIL-TABLE',
  giant_code:()=>'```text\n'+'code line\n'.repeat(100000)+'```\nTAIL-CODE',
  code_block:()=>'```text\n'+'code line\n'.repeat(5000)+'```\nTAIL-CODE',
};
if(!fixtures[kind])throw Error('Unknown synthetic fixture');
const raw=fixtures[kind]();if(Buffer.byteLength(raw)>8*1024*1024)throw Error('Fixture exceeds native quick-reader byte limit');
const sourceHash=crypto.createHash('sha256').update(raw).digest('hex'),context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'frontend/markdown-preview.js'),'utf8'),context);
const preview=context.window.YingXuPreview,{findMatches}=require(path.join(root,'frontend/document-search.js'));
global.gc?.();const initial=process.memoryUsage(),start=performance.now();
const model=variant==='baseline'?preview.createDocument(raw):preview.createQuickDocument(raw),indexed=performance.now();
const page=variant==='baseline'?{html:preview.render(raw.slice(model.pages[0].from,model.pages[0].to)),sourceFallback:false}:preview.renderPage(model,0),rendered=performance.now();
const result=findMatches([{text:raw}],raw.slice(-12)),searched=performance.now(),after=process.memoryUsage();
if(model.pages.map(p=>raw.slice(p.from,p.to)).join('')!==raw||!result.matches.length)throw Error('Lost source/search coverage');
console.log(JSON.stringify({kind,variant,utf16:raw.length,utf8:Buffer.byteLength(raw),source_sha256:sourceHash,pages:model.pages.length,first_segment:model.pages[0].to-model.pages[0].from,source_fallback:!!page.sourceFallback,html_elements:(page.html?.match(/<[a-z][^>]*>/gi)||[]).length,index_ms:indexed-start,render_ms:rendered-indexed,search_ms:searched-rendered,heap_before:initial.heapUsed,heap_after:after.heapUsed,rss_after:after.rss,peak_rss_kib:process.resourceUsage().maxRSS,source_unchanged:crypto.createHash('sha256').update(raw).digest('hex')===sourceHash,scope:'Node model/render/search; NOT WebView layout or native responsiveness'}));
