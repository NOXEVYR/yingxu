'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const source=fs.readFileSync(require('node:path').join(__dirname,'../frontend/production-workflow.js'),'utf8');
const context=vm.createContext({window:{}});vm.runInContext(source,context);
const parse=text=>Array.from(context.window.YingXuProduction.parseEpisodes(text));
test('continuous and discrete episode allocation preserves numeric order and de-duplicates',()=>{
  assert.deepEqual(parse('1-3, 8，5、2'),[1,2,3,5,8]);
  assert.deepEqual(parse('1 - 3， 8'),[1,2,3,8]);
  assert.deepEqual(parse('99998-99999'),[99998,99999]);
});
test('episode allocation rejects reversed, oversized and malformed ranges before writes',()=>{
  for(const input of ['', '0', '3-1', '1-501', '1-500,999', '100000', '1.5', '-1', '3x', '<script>'])assert.throws(()=>parse(input),undefined,input);
  assert.equal(parse('1-500').length,500);
});
