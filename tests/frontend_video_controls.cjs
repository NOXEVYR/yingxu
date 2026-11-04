const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('frontend/video-player.js','utf8'),ctx);
const {parseTime,parseSubtitles,time}=ctx.window.YingXuVideo;
test('time entry accepts milliseconds and rejects invalid clocks or code',()=>{
  for(const [s,n] of [['1:23.500',83.5],['01:02:03,250',3723.25],['73.5',73.5],['0',0]])assert.equal(parseTime(s),n);
  for(const s of ['-1','1:60','1:00:60','1e3','Infinity','alert(1)','1:2:3:4',''])assert.equal(parseTime(s),null);
  assert.equal(time(3723.25),'01:02:03.250');
});
test('local SRT and VTT preserve cue times with plain text only',()=>{
  const s=parseSubtitles('\ufeff1\r\n00:00:01,000 --> 00:00:02,500\r\n<b>文字</b>\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\n<img src=x onerror=alert(1)>safe');
  assert.equal(s.length,2);assert.equal(s[0].start,1);assert.equal(s[0].end,2.5);assert.equal(s[0].text,'文字');assert.equal(s[1].text,'safe');
  const v=parseSubtitles('WEBVTT\n\nNOTE ignore\nprivate note\n\ncue-id\n00:02.000 --> 00:03.000 align:center\nhello');
  assert.equal(v.length,1);assert.equal(v[0].start,2);assert.equal(v[0].text,'hello');
});
test('malformed, excessive and reversed subtitle cues fail explicitly',()=>{
  for(const raw of ['no cue','1\n00:02 --> 00:01\nback','1\n00:99 --> 00:100\nbad','x'.repeat(2*1024*1024+1)])assert.throws(()=>parseSubtitles(raw));
});
