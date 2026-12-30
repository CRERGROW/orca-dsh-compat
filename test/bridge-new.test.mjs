import test from "node:test";
import assert from "node:assert/strict";
import {watchChannel} from "../src/channel-bridge.js";
import {committedReply} from "../src/message-projection.js";
test("detach restores ingest; standalone channel projects once",()=>{
 let calls=0,count=0;calls=0;const channel={appendChunk:()=>{calls++;return true;},ingest:()=>{count++;return 42;}};const old=channel.ingest;
 const stop=watchChannel(channel,(_c,text)=>{calls++;assert.equal(text,"ready");});
 const result=channel.ingest({type:"assistant/message",data:{message:{content:[{type:"text",text:"ready"}]},stream:[]}});assert.equal(result,42);
 assert.equal(calls,1);stop();assert.equal(channel.ingest,old);const n=count;channel.ingest({});assert.equal(count,n+1);assert.equal(calls,1);
});
test("visible and absent text are not projected",()=>{
 assert.equal(committedReply({data:{message:{content:[{type:"text",text:"done"}]},stream:[{type:"chunk",chunk:{type:"text-delta",text:"done"}}]}}),null);
 assert.equal(committedReply({data:{message:{content:[]}}}),null);
});