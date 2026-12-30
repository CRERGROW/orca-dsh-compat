import {randomUUID} from "node:crypto";
export function adaptPresets(registry){
 return Object.create(registry,{resolve:{value:async(query)=>{if(Array.isArray(query)&&query.length>1)throw new TypeError("Choose one agent preset");return registry.resolve(typeof query==="string"?query:undefined);}},list:{value:()=>registry.list()}});
}
/** Read the native default without substituting a default for the user. */
export function adaptDefaultModel(model){
 if(!model)return undefined;
 const view=Object.create(model);
 view.currentSelection=()=>{const q=model.currentSelection();return q&&q.provider&&q.model?{provider:q.provider,model:q.model,...(q.reasoningEffort?{reasoningEffort:q.reasoningEffort}:{})}:undefined;};
 view.saveSelection=next=>model.saveSelection(next);return view;
}
/** Legacy picker label; the actual routing remains in native llm. */
export function adaptModels(llm){
 if(!llm||typeof llm.listModels!=="function")throw new TypeError("Native model catalog is required");
 const view=Object.create(llm);view.listProviders=()=>llm.listProviders().map(x=>({id:x.provider??x.id,name:x.name??x.displayName??x.id??x.provider,description:x.description}));return view;
}
import {nativeBootstrap} from "./native-view.js";

export function runOrcaView(ctx,config,runtime,pick){return nativeBootstrap(ctx,config,runtime.selected,pick);}


import {nativeDeps} from "./native-view.js";
let factoryPromise;
function createFactory(rendererDir){
 const urls=["adapter/channel.js","kernel/types.js","tui/chat.js","tui/input.js","tui/picker.js","tui/renderer.js","update.js"];
 return async function resolveView(){
  const [bridge,nativeMods,...loaded]=await Promise.all([import("./channel-bridge.js"),import("./native-view.js"),...urls.map(name=>import(new URL(name,rendererDir).href))]);
  const names=[["Channel"],["KERNEL_EVENTS"],["buildFrame","routeKey","routeLine","welcomeCard","IMAGE_SENTINEL"],["classify","Keyboard"],["openPicker","movePicker","pickedItem","togglePicker"],["Renderer"],["currentOrcaVersion","fetchLatestOrcaVersion","installLatestOrca","compareVersions"]];
  for(let i=0;i<names.length;i++)Object.assign(nativeDeps,Object.fromEntries(names[i].map(name=>[name,loaded[i][name]])));
  Object.assign(nativeDeps,{watchNative:bridge.setNativeWatch});
  return nativeMods.default;
 };
}
export default function(rendererDir){
 return factoryPromise??=createFactory(rendererDir)();
}