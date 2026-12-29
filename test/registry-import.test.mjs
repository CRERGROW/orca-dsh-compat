import test from "node:test";
import assert from "node:assert/strict";
import {resolveLegacyImport,installRegistryImportHook,LEGACY_PACKAGE} from "../src/registry-import.js";
const opts = {targetURL:"file:///compat.js",orcaRoot:"file:///Root/Orca/",installedRoots:["file:///Root/Orca/installed/"]};
test("only old package inside Orca files is redirected",()=>{
 assert.equal(resolveLegacyImport({...opts,specifier:LEGACY_PACKAGE,parentURL:"file:///Root/Orca/lib/index.js"}),opts.targetURL);
 assert.equal(resolveLegacyImport({...opts,specifier:LEGACY_PACKAGE+"x",parentURL:"file:///Root/Orca/lib/index.js"}),undefined);
 assert.equal(resolveLegacyImport({...opts,specifier:LEGACY_PACKAGE,parentURL:"file:///Root/Another/lib/index.js"}),undefined);
 assert.equal(resolveLegacyImport({...opts,specifier:LEGACY_PACKAGE,parentURL:"file:///Root/Orca/installed/module.js"}),undefined);
 assert.equal(resolveLegacyImport({...opts,specifier:"some-other-module",parentURL:"file:///Root/Orca/lib/index.js"}),undefined);
});
test("hook delegates unaffected imports and can be stopped",async()=>{
 let cb, called=0;const opts2={targetURL:"file:///Root/Compat/index.js",orcaRoot:"file:///Root/Orca/",installedRoots:[]};
 const undo=installRegistryImportHook(h=>{cb=h.resolve;return {deregister:()=>{called++}}},opts2);
 const fallback={url:"file:///unchanged"}; const next=()=>fallback;
 assert.deepEqual(cb(LEGACY_PACKAGE,{parentURL:"file:///Root/Orca/lib/a.js"},next),{url:opts2.targetURL,shortCircuit:true});
 assert.equal(cb("node:fs",{parentURL:"file:///Root/Orca/lib/a.js"},next),fallback);
 await undo();await undo();assert.equal(called,1);assert.equal(cb(LEGACY_PACKAGE,{parentURL:"file:///Root/Orca/lib/a.js"},next),fallback);
});
