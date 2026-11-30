// Usage: node tools/canvas-brush-smoke.cjs <playwright module path> [Edge executable]
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const frontend=path.resolve(__dirname,'../frontend');
const shell=`<!doctype html><style>body{margin:0}iframe{width:100vw;height:100vh;border:0;display:block}</style><script>
let saving=0;
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==document.querySelector('iframe').contentWindow)return;
 if(e.data.type==='yingxu-canvas-ready')e.source.postMessage({type:'yingxu-canvas-load',value:JSON.stringify({type:'excalidraw',version:2,elements:[],appState:{},files:{}})},location.origin);
 if(e.data.type==='yingxu-canvas-change')saving++;
});
</script><iframe title="Synthetic canvas" src="/canvas/"></iframe>`;
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/'){res.setHeader('Content-Type','text/html');return res.end(shell);}
 const file=path.resolve(frontend,'.'+(url.pathname==='/canvas/'?'/canvas/index.html':url.pathname));
 if(!file.startsWith(frontend+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end();}
 const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2'};
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function main(){
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.argv[3]});
  for(const viewport of [{width:390,height:560},{width:1180,height:820}]){
   const page=await browser.newPage({viewport});const errors=[];
   page.on('pageerror',error=>errors.push(String(error)));
   await page.goto('http://127.0.0.1:'+server.address().port);
   const frame=page.frameLocator('iframe'),bar=frame.getByRole('group',{name:'新笔画设置'});
   const mode=bar.getByLabel('笔画'),width=bar.getByLabel('粗细'),color=bar.getByLabel('颜色');
   const canvas=frame.locator('.excalidraw__canvas.interactive');
   await canvas.waitFor();const box=await canvas.boundingBox();
   const scene=()=>canvas.evaluate(()=>JSON.parse(window.yingxuCanvas.getValue()).elements.filter(el=>!el.isDeleted));
   async function draw(y){
    const x=box.x+Math.round(box.width*(viewport.width<500?.28:.44));
    await page.mouse.move(x,box.y+y);
    await page.mouse.down();await page.mouse.move(x+160,box.y+y+23,{steps:9});await page.mouse.up();
   }
   await mode.selectOption('freedraw');await width.selectOption('4');await color.fill('#e53935');
   assert.equal(await page.evaluate(()=>saving),0,'palette changes alone never save');
   await draw(150);
   let elements=await scene();
   assert.deepEqual(elements.map(e=>[e.type,e.strokeWidth,e.strokeColor]),[['freedraw',4,'#e53935']]);
   await width.selectOption('1');await color.fill('#2864dc');await draw(215);
   elements=await scene();
   assert.deepEqual(elements.map(e=>[e.type,e.strokeWidth,e.strokeColor]),[['freedraw',4,'#e53935'],['freedraw',1,'#2864dc']]);
   for(const [index,style] of ['solid','dashed','dotted'].entries()){
    await mode.selectOption(style);await draw(280+index*55);
   }
   elements=await scene();
   assert.deepEqual(elements.slice(2).map(e=>[e.type,e.strokeStyle,e.strokeColor]),['solid','dashed','dotted'].map(style=>['line',style,'#2864dc']));
   await page.waitForFunction(()=>saving>0);
   assert.deepEqual(errors,[]);
   console.log(viewport.width+'px: toolbar, color, contrast of widths, all 3 line styles, old marks unchanged and saved');
   await page.close();
  }
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
