'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), os = require('node:os');
const {test} = require('node:test'), {execFile} = require('node:child_process'), {promisify} = require('node:util'), {pathToFileURL} = require('node:url');
const source = fs.readFileSync(path.join(__dirname, '../frontend/xmind-editor.js'), 'utf8');
const context = vm.createContext({window:{}});
vm.runInContext(source.replace('window.YingXuXmind = {mount};', 'window.YingXuXmind = {topicDisplayColors, colorContrast};'), context);
const {topicDisplayColors, colorContrast} = context.window.YingXuXmind;
const palette = {background:'#ffffff', text:'#171717'};

test('low contrast XMind colors get a readable display foreground without changing source style', () => {
  for (const fill of ['#000000', '#151515', '#777777', '#ffffff', '#eeeeee', '#ff0000', '#00ff00', '#0000ff']) {
    const style = Object.freeze({'svg:fill':fill, 'fo:color':fill, unknown:Object.freeze({preserve:'原字段'})});
    const before = JSON.stringify(style), colors = topicDisplayColors(style, palette, false);
    assert.equal(colors.fill, fill);
    assert.ok(colorContrast(colors.color, fill) >= 4.5, `${fill}: ${colors.color}`);
    assert.equal(JSON.stringify(style), before);
  }
});

test('legible document colors and their spelling are retained', () => {
  for (const [fill, color] of [['#000000','#aBCDEF'], ['#FFFFFF','#123456'], ['#24292d','#ffffff']]) {
    const colors = topicDisplayColors({'svg:fill':fill, 'fo:color':color}, palette, false);
    assert.equal(colors.fill, fill); assert.equal(colors.color, color);
  }
});

test('missing or unsupported colors use the effective central and ordinary theme surfaces', () => {
  for (const central of [false, true]) {
    for (const style of [{}, {'svg:fill':'#000000'}, {'svg:fill':'#ffffff'}, {'fo:color':'#ffffff'}, {'fo:color':'#171717'}, {'svg:fill':'url(https://example.invalid)', 'fo:color':'red'}]) {
      const colors = topicDisplayColors(style, palette, central);
      const surface = colors.fill || (central ? palette.text : palette.background);
      assert.ok(colorContrast(colors.color, surface) >= 4.5, JSON.stringify({style, central, colors}));
    }
  }
});

test('all current application palettes preserve readable default and explicit node colors', () => {
  const css = fs.readFileSync(path.join(__dirname, '../frontend/appearance.css'), 'utf8');
  let found = 0;
  for (const theme of ['swiss','graphite','pine','paper','ocean','plum']) {
    const block = css.match(new RegExp(':root\\[data-appearance="' + theme + '"\\]\\s*\\{([^}]+)'));
    assert.ok(block, theme);
    const themePalette = {background:block[1].match(/--bg:\s*(#[\da-f]{6})/i)?.[1], text:block[1].match(/--text:\s*(#[\da-f]{6})/i)?.[1]};
    assert.ok(themePalette.background && themePalette.text, theme); found++;
    for (const central of [false,true]) for (const fill of [undefined, '#24292d', '#fffffe']) {
      const colors = topicDisplayColors({'svg:fill':fill}, themePalette, central);
      assert.ok(colorContrast(colors.color, colors.fill || (central ? themePalette.text : themePalette.background)) >= 4.5, theme);
    }
  }
  assert.equal(found, 6);
});

test('rendered XMind contrast, selection, edit and live theme changes in Chromium', async t => {
  // Explicit opt-in lets the native acceptance coordinator keep a single UI worker.
  const browser = process.env.YINGXU_TEST_BROWSER;
  if (!browser || !fs.existsSync(browser)) { t.skip('Set YINGXU_TEST_BROWSER to an existing verified browser for rendered acceptance'); return; }
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'yingxu-xmind-contrast-'));
  t.after(() => { const owned = path.resolve(temporary); assert.ok(owned.startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(owned).startsWith('yingxu-xmind-contrast-')); fs.rmSync(owned, {recursive:true, force:true, maxRetries:10, retryDelay:100}); });
  for (const name of ['xmind-editor.js','xmind-editor.css','styles.css','appearance.css']) fs.copyFileSync(path.join(__dirname, '../frontend', name), path.join(temporary, name));
  fs.writeFileSync(path.join(temporary, 'runner.js'), `
(async () => {
  const rows=[], check=(name, ok)=>rows.push({name,ok}), parent=document.querySelector('#mount');
  const rgb=value=>value.match(/[\\d.]+/g).slice(0,3).map(Number);
  const luminance=value=>rgb(value).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  const card=id=>parent.querySelector('[data-topic-id="'+id+'"]');
  const readable=(node,surface=node)=>contrast(getComputedStyle(node).color,getComputedStyle(surface).backgroundColor)>=4.5;
  const cases=[['dark',{'svg:fill':'#151515','fo:color':'#202020'}],['light',{'svg:fill':'#ffffff','fo:color':'#eeeeee'}],['dark-no-text',{'svg:fill':'#151515'}],['light-no-text',{'svg:fill':'#ffffff'}],['default',{}],['text-only',{'fo:color':'#eeeeee'}],['preserve',{'svg:fill':'#ffffff','fo:color':'#123456'}]];
  try {
    for(const theme of ['swiss','graphite','pine','paper','ocean','plum']) {
      document.documentElement.dataset.appearance=theme;
      for(const [name,properties] of cases) {
        const model=[{id:'sheet',title:'合成对比度测试',unknown:{keep:true},rootTopic:{id:'root',title:'中心主题',style:{properties:{...properties}},children:{attached:[{id:'child',title:'测试分支',style:{properties:{...properties}},unknown:{raw:'保留'}}]}}}];
        const original=JSON.stringify(model);let changes=0;
        const editor=YingXuXmind.mount({parent,value:original,editable:true,onChange:()=>changes++});
        check(theme+' '+name+' central readable',readable(card('root')));
        check(theme+' '+name+' ordinary readable',readable(card('child')));
        card('child').click();check(theme+' '+name+' selection readable',readable(card('child')));
        card('child').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
        const input=parent.querySelector('.xmind-inline-editor');
        check(theme+' '+name+' inline edit readable',!!input&&readable(input,card('child')));
        document.documentElement.dataset.appearance=theme==='swiss'?'graphite':'swiss';await Promise.resolve();
        check(theme+' '+name+' live theme edit preserved',parent.querySelector('.xmind-inline-editor')===input&&readable(input,card('child')));
        check(theme+' '+name+' no document mutation',changes===0&&editor.getViewState().documentContent===original&&JSON.stringify(model)===original);
        if(name==='preserve')check(theme+' custom legible color retained',getComputedStyle(card('child')).color==='rgb(18, 52, 86)');
        editor.destroy();document.documentElement.dataset.appearance=theme;
      }
    }
    const original=JSON.stringify([{title:'Inherited',theme:{mainTopic:{properties:{'svg:fill':'#101010'}}},rootTopic:{id:'root',title:'中心',children:{attached:[{id:'child',title:'继承深背景',style:{properties:{'fo:color':'#202020'}}}]}}}]);
    let changes=0;const editor=YingXuXmind.mount({parent,value:original,editable:false,onChange:()=>changes++});
    check('sheet theme and topic override remain readable',readable(card('child')));card('child').click();
    check('read-only selection does not rewrite document',changes===0&&editor.getViewState().documentContent===original);editor.destroy();
  } catch(error) {rows.push({name:error.stack,ok:false});}
  document.querySelector('#result').textContent=JSON.stringify(rows);document.documentElement.dataset.testComplete='true';
})();`);
  fs.writeFileSync(path.join(temporary,'fixture.html'), '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="appearance.css"><link rel="stylesheet" href="xmind-editor.css"><style>body{display:block}#mount{width:1100px;height:780px}</style><div id="mount"></div><pre id="result"></pre><script src="xmind-editor.js"></script><script src="runner.js"></script>');
  const {stdout} = await promisify(execFile)(browser, ['--headless','--disable-gpu','--no-first-run','--disable-background-networking', '--disable-extensions', `--user-data-dir=${path.join(temporary,'profile')}`, '--dump-dom', pathToFileURL(path.join(temporary,'fixture.html')).href], {windowsHide:true, timeout:45000, maxBuffer:4*1024*1024});
  assert.match(stdout, /data-test-complete="true"/, 'browser must publish an explicit completion marker');
  const match=stdout.match(/<pre id="result">([^<]+)<\/pre>/);assert.ok(match,stdout.slice(-3000));
  const rows=JSON.parse(match[1].replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
  assert.equal(rows.length,260, 'expected all palette/selection/editor checks');assert.deepEqual(rows.filter(row=>!row.ok),[],JSON.stringify(rows.filter(row=>!row.ok)));
});
