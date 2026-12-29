import test from "node:test";
import assert from "node:assert/strict";
import {attachResumePreset,installOrcaBridge} from "../src/index.js";
function mockState(state={}) {
 const map=new Map();const listeners=new Map();
 const agents={setFactory(){}};
 const registry={
  acquireScope(){},async mount(ctx,id){map.set(ctx,id);return {id};},composedPreset(ctx){return map.get(ctx);},
  presetForSession(session){return session.preset??null;},
 };
 const ctx={on(event,cb){const list=listeners.get(event)??[];const fn=(...args)=>cb(...args);list.push(fn);listeners.set(event,list);return ()=>{list.splice(list.indexOf(fn),1);};},listenerCount(event){return listeners.get(event)?.length??0;},async publish(source) { for(const fn of [...(listeners.get("agent/created")??[])]) await fn({agent:state.agent,source});}};
 return {registry,ctx,map};
}
test("a resumed host agent gets its recorded preset in its own context, not the old object",async()=>{
 const state={agent:{ctx:{newAgent:true},session:{preset:"minimal"}}};const s=mockState(state);
 const detach=attachResumePreset(s.ctx,s.registry,{warn(){}});await s.ctx.publish("resume");
 assert.equal(s.map.get(state.agent.ctx),"minimal");assert.equal(s.map.get(undefined),undefined);detach();
});
test("fresh startup, an existing composition and a recordless session are not rewritten",async()=>{
 const fresh={ctx:{},session:{preset:"standard"}};const s=mockState({agent:fresh});let mountCalls=0;const mount=s.registry.mount;s.registry.mount=async(...args)=>{mountCalls++;return mount(...args);};
 const stop=attachResumePreset(s.ctx,s.registry);await s.ctx.publish("startup");
 assert.equal(mountCalls,0);assert.equal(s.registry.composedPreset(fresh.ctx),undefined);
 s.map.set(fresh.ctx,"minimal");await s.ctx.publish("resume"); assert.equal(mountCalls,0);assert.equal(s.map.get(fresh.ctx),"minimal");
 fresh.ctx={};fresh.session.preset=null;await s.ctx.publish("resume");assert.equal(mountCalls,0);stop();
});
test("failed restore is surfaced and plugin teardown removes its callback",async()=>{
 const state={agent:{ctx:{},session:{preset:"standard"}}};const s=mockState(state);s.registry.mount=async()=>{throw new Error("definition failed")};
 const detach=attachResumePreset(s.ctx,s.registry,{warn(){}});await assert.rejects(()=>s.ctx.publish("resume"),/definition failed/);await detach();
 assert.equal(typeof detach,"function");await detach();await s.ctx.publish("resume");assert.equal(s.map.get(state.agent.ctx),undefined);assert.equal(s.ctx.listenerCount("agent/created"),0);
});
