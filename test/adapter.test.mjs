import test from "node:test";
import assert from "node:assert/strict";
import {legacyPresetClass,installOrcaBridge} from "../src/index.js";
test("legacy resolve preserves the official object and accepts one preset name",async()=>{
  class Official{constructor(){this.calls=0;this.marker={}}async acquireScope(){}async mount(){}async resolve(id){this.calls++;return {id:id??"default"};}}
  const C=legacyPresetClass(Official); const x=new C();
  assert.equal(C.name,"AgentPresets");assert.equal(x.calls,0);assert.ok(x.marker);
  assert.deepEqual(await x.resolve("standard"),{id:"standard"});
  assert.deepEqual(await x.resolve(),{id:"default"});assert.equal(x.calls,2);
  await assert.rejects(()=>x.resolve(["standard","minimal"]),/one agent preset/i);
});
test("a missing native registry is not fabricated",()=>{
  assert.throws(()=>legacyPresetClass(null),/required/i);
  assert.throws(()=>legacyPresetClass(class {mount(){}}),/required/i);
});
test("adapter does not replace the host journal or factory",()=>{
  let original=()=>{};const registry={acquireScope(){},mount(){}};
  assert.equal(typeof installOrcaBridge(registry,{setFactory:original}),"function");
  assert.throws(()=>installOrcaBridge(null,{setFactory:original}),/required/i);
});
