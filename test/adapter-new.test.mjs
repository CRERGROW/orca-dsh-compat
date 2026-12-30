import test from "node:test";
import assert from "node:assert/strict";
import {adaptPresets,adaptModels,adaptDefaultModel} from "../src/runtime.js";
test("no mutation of native registration or invented providers",async()=>{
 const registry={list:async()=>[{id:"standard"}],resolve:async()=>{throw new Error("choose preset");}};
 await assert.rejects(adaptPresets(registry).resolve(),/choose preset/);assert.deepEqual(await adaptPresets(registry).list(),[{id:"standard"}]);await assert.rejects(adaptPresets(registry).resolve(["a","b"]),/one agent preset/);
 let saved;const model={currentSelection:()=>({provider:"account",model:"flash"}),saveSelection:async v=>{saved=v;}};
 assert.deepEqual(adaptDefaultModel(model).currentSelection(),{provider:"account",model:"flash"});await adaptDefaultModel(model).saveSelection({provider:"account",model:"next"});assert.equal(saved.model,"next");
 assert.equal(adaptModels({listProviders:()=>[{provider:"account",name:"Account"}],listModels:async()=>[]}).listProviders()[0].id,"account");
});