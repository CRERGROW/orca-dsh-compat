import test from "node:test";
import assert from "node:assert/strict";
import { adaptCompletion, committedReply } from "../src/message-projection.js";
import { watchChannel } from "../src/channel-bridge.js";

class TestChannel {
  rows=[];
  ingest(e) { this.raw=e; if(e.type==="assistant/chunk" && e.data.stream) this.appendChunk("assistant","assistant",e.data.stream); return "native"; }
  appendChunk(kind, role, text) { this.rows.push({kind,role,text}); }
}
const msg=(text,stream)=>({type:"assistant/message",data:{...stream===undefined?{}:{stream},message:{content:[{type:"text",text}]}}});

test("committed text preserves block order and ignores images",()=>{
  const e=msg("one"); e.data.message.content.push({type:"image",data:"opaque"},{type:"text",text:" two"});
  assert.equal(committedReply(e),"one two");
  for(const content of [undefined,{},[],{type:"text",text:"bad"}]) assert.equal(committedReply({type:"assistant/message",data:{message:{content}}}),null);
  assert.equal(committedReply(msg("")),null);
});

test("deltas are not shown twice; missing, divergent and legacy streams still need a final row",()=>{
  const delta={type:"chunk",chunk:{type:"text-delta",text:"done"}};
  assert.equal(committedReply(msg("done",[delta])),null);
  assert.equal(committedReply(msg("two blocks",[{type:"chunk",chunk:{type:"text-delta",text:"two "}},{type:"chunk",chunk:{type:"text-delta",text:"blocks"}}])),null);
  for(const stream of [undefined,[delta],[],null]) assert.equal(committedReply(msg("other",stream)),"other");
  assert.equal(committedReply(msg("",[delta])),null);
});

test("only final messages with unshown text are appended",()=>{
  const ch=new TestChannel(); assert.equal(adaptCompletion(ch,{type:"assistant/chunk",data:{text:"unfinished"}}),false);
  assert.equal(adaptCompletion(ch,msg("")),false); assert.equal(ch.rows.length,0);
  assert.equal(adaptCompletion(ch,msg("result")),true); assert.equal(ch.rows.length,1); assert.equal(ch.rows[0].text,"result");
});

test("native order, return value and cleanup remain intact",()=>{
  const ch=new TestChannel(); const seen=[]; const stop=watchChannel(ch,(c,text)=>{ seen.push(text); adaptCompletion(c,msg(text)); });
  const result=ch.ingest(msg("result")); assert.equal(result,"native"); assert.equal(ch.raw.type,"assistant/message"); assert.equal(ch.rows.length,1); assert.equal(seen[0],"result");
  stop(); assert.equal(ch.ingest.name,"ingest"); assert.equal(ch.ingest(msg("after-removal")),"native"); assert.equal(seen.length,1); assert.equal(ch.rows.length,1);
});

test("no duplicate observer or extra callback for visible or empty messages",()=>{
  const ch=new TestChannel(); const seen=[]; const stop=watchChannel(ch,(_c,e)=>seen.push(e));
  assert.throws(()=>watchChannel(ch,()=>{}),/already has/);
  const delta=[{type:"chunk",chunk:{type:"text-delta",text:"shown"}}];
  assert.equal(ch.ingest(msg("shown",delta)),"native"); assert.equal(ch.ingest(msg("")),"native"); assert.equal(seen.length,0); stop();
  let count=0; const ch2={ingest(){return 11;},appendChunk(){}}; watchChannel(ch2,()=>count++); assert.equal(ch2.ingest(msg("a")),11); assert.equal(count,1);
});
