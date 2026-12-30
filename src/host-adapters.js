let activeTerminal;
function runtimeTrace(...a){const p=process.env.ORCA_COMPAT_DIAGNOSTIC;if(p){try{appendFileSync(p,a.map(x=>x instanceof Error?x.stack:String(x)).join(" ")+String.fromCharCode(10));}catch{}}}
import {existsSync,mkdirSync,writeFileSync,appendFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {dirname} from "node:path";


function createHost(context){
 let id,current;const read=(name,fallback)=>context.get(name,fallback);
 const chosen=()=>{const selection=read("agentDefaultModel",false)?.currentSelection?.();if(!selection?.provider||!selection.model)return undefined;return {provider:selection.provider,model:selection.model,...(selection.reasoningEffort?{reasoningEffort:selection.reasoningEffort}:{})};};
 const host=Object.create(context,{get:{value:(name,fallback)=>{const value=read(name,false);if(name==="agentPresets"&&value){return Object.assign(Object.create(value),{resolve:async selected=>value.resolve(Array.isArray(selected)?selected[0]??undefined:selected),list:()=>value.list()});}return value??fallback;}},choose:{value:{current:chosen}},pick:{value:chosen},cwd:{value:process.cwd()},recordId:{value:value=>{id=value;}},ready:{value:async()=>{const readyService=context.get("appReady",false);await readyService?.wait?.();await context.get("loader",false)?.await();}}});
 return {view:host,set agent(value){current=value;},get agent(){return current;}};
}
export function createRuntime(host){
 return {live:ctx=>host.view,choose:model=>model?.currentSelection?.(),selected:()=>host.pick(),
  async prepare(){await host.ready();},async create(factory,signal,resumeId=undefined){if(signal?.aborted)return {settled:Promise.resolve(false)};const pick=host.pick();if(!pick)return {error:"请先选择支持当前账户的模型"};const settings={sessionId:("session-"+randomUUID()),signal,meta:{cwd:host.cwd},agentOptions:{...pick}};host.recordId(settings.sessionId);return {sessionId:settings.sessionId,settled:Promise.resolve(factory.create(settings)).then(value=>{host.agent=value.agent;return value;} )};},
  async resume(factory,signal,sessionId){return factory.resume?.({resumeSessionId:sessionId,signal});},
 };
}
export async function mountTerminal(ctx,config,source,url,readiness){
 await readiness;
 if(!process.stdout.isTTY||!process.stdin.isTTY)return undefined;if(activeTerminal)throw new Error("Another Orca terminal owns this process");const token=Symbol("terminal");activeTerminal=token;
 try{const host=createHost(ctx);const io=Object.assign(createRuntime(host),{ready:async()=>{await ctx.get("appReady",false)?.wait?.();await ctx.get("loader",false)?.await();},selected:()=>host.pick()});
 const ui=await import("./runtime.js?native="+process.pid);runtimeTrace("IMPORTED",Object.keys(ui));let stop;try{stop=await ui.runOrcaView(ctx,config,io,io.selected);runtimeTrace("VIEW_RETURNED",typeof stop);}catch(e){runtimeTrace("MOUNT_ERROR",e.stack);throw e;} return async()=>{try{await stop?.();}finally{if(activeTerminal===token)activeTerminal=undefined;}};
 }catch(e){if(activeTerminal===token)activeTerminal=undefined;throw e;}
}
export function installOrcaBridge(registry,agents,loader,logger=console,ctx){
 if(ctx?.get && ctx?.on && ctx?.publish){return attachResumePreset(ctx,()=>{const value=ctx.get("agentPresets",false);if(value&&typeof value.mount==="function"&&typeof value.acquireScope==="function")return value;throw new Error("Native agent preset registry required");},logger);}
 if(typeof registry?.mount!=="function"||typeof registry?.acquireScope!=="function"||typeof agents?.setFactory!=="function")throw new TypeError("Native agents and preset registry required");
 return ()=>{};
}

export function attachTerminal(ctx,config={},options={}){
 if(!process.stdout.isTTY||!process.stdin.isTTY){runtimeTrace("NOT_TTY",process.stdout.isTTY,process.stdin.isTTY);return()=>{};}runtimeTrace("ATTACH_ACCEPTED_TTY",process.stdout.isTTY,process.stdin.isTTY,process.stdin.constructor.name); const loader=ctx.get("loader",false);
  const ctxRequire=createRequire(import.meta.url);const installedOrca=dirname(createRequire(pathToFileURL(process.cwd()+"/package.json")).resolve("dsh-orca"));const entry=options.entry??(installedOrca+"/app.js");
 if(!existsSync(entry))throw new Error("Installed Orca renderer is unavailable: "+entry);
 const source=options.source??(async()=>{const fs=await import("node:fs/promises");return fs.readFile(entry,"utf8");});
 let disposed=false,unregister=()=>{};
 const parent=ctx.get("appReady",false)?.onReady??(callback=>{callback();return()=>{};});
 let running;
 const startup=Promise.resolve().then(()=>{if(!disposed)return loader?.await();}).then(async()=>{runtimeTrace("STARTUP_CALLBACK",disposed);if(disposed)return;return await mountTerminal(ctx,config,await source,new URL("./",pathToFileURL(dirname(entry)+"/")),Promise.resolve());});
 running=startup.then(action=>action??(()=>{}),error=>{if(!disposed&&!/Another Orca terminal/.test(error?.message??error))console.error("Could not start Orca:",error?.stack??error);return()=>{};});
 unregister=parent(()=>{void running;});
 return async()=>{disposed=true;unregister();const renderer=await running;await renderer();};
}
export function createTerminal(source,moduleURL){
 if(typeof source!=="string"||typeof moduleURL==="undefined")throw new TypeError("Orca source and original module directory are required");
 const start=source.indexOf("export function bootstrapApp"),end=source.indexOf("// ── helpers",start);
 if(start<0||end<=start)throw new TypeError("Unsupported Orca layout");
 let imports=source.slice(source.indexOf("import { randomUUID }"),start);
 for(const name of ["adapter/channel.js","kernel/types.js","tui/chat.js","tui/input.js","tui/picker.js","tui/renderer.js","update.js"]){
  imports=imports.replace("from './"+name+"';","from "+JSON.stringify(new URL(name,moduleURL).href)+";");
 }
 if(imports.includes("from './"))throw new TypeError("Unsupported Orca imports");
 let body=source.slice(start,end);
 const dispose="    const dispose = () => {";
 const create="        const buildCreateOptions = (withPreset) => ({";
 const endCreate="        let withPreset = presetComposed;";
 if(body.split(dispose).length!==2||body.split(create).length!==2||body.split(endCreate).length!==2)throw new Error("Unsupported Orca lifecycle seams");
 for(const [name,field] of [["getAgents","agents"],["getLlm","llm"],["getDefaultModel","agentDefaultModel"],["getAgentPresets","agentPresets"],["getSessionQuery","sessionQuery"]]){
  const test="    const "+name+" = () => ctx.get('"+field+"', false);";
  if(body.split(test).length!==2)throw new Error("Unsupported Orca service "+name);
  body=body.replace(test,"    const "+name+" = () => host."+name+"();");
 }
 const questions="    const getUserQuestions = () => ctx.get('userQuestions', false);";
 if(body.split(questions).length!==2)throw new Error("Unsupported Orca questions seam");
 body=body.replace(questions,"    const getUserQuestions = () => {const service=ctx.get('userQuestions',false);return service?.registerProvider?service:false;};");
 const open=body.indexOf(create),close=body.indexOf(endCreate);if(close<open)throw new Error("Invalid Orca session locality");
 const createHost=["        const createWithHost=(withPreset)=>injected.options((withPreset)=>buildCreateOptions(withPreset),withPreset);","        const host=injected.live(ctx);",""].join(String.fromCharCode(10));
 body=body.slice(0,open)+createHost+body.slice(close);
 body=body.replace("            const options = buildCreateOptions(withPreset);","            const options = createWithHost(withPreset);");
 body=body.replace("            sessionId: mintSessionId(),","            sessionId: host.sessionId,").replace("const selection0 = defaultModel?.currentSelection();","const selection0 = injected.choose(defaultModel);");
 body=body.replace("                    : await agentFactory.create(options);","                    : await Promise.resolve(agentFactory.create(options)).then(result=>{host.bindSession(result.agent.session.id);return result;});");
 body=body.replace("                    if (snapshot && !disposed && !signal.aborted)"+String.fromCharCode(10)+"                        channel.title = snapshot.title;","                    if (snapshot && !disposed && !signal.aborted)"+String.fromCharCode(10)+"                        channel.title = snapshot.title?.title ?? snapshot.title;");
 const watcher="    const detachWatch=watchChannel(channel,(target,text)=>target.appendChunk('assistant','assistant',text));"+String.fromCharCode(10);
 body=body.replace(dispose,watcher+dispose).replace("        disposed = true;"+String.fromCharCode(10)+"        sessionAbort.abort();","        disposed = true;"+String.fromCharCode(10)+"        detachWatch();"+String.fromCharCode(10)+"        sessionAbort.abort();");
 if(body.split("detachWatch();").length!==2||!body.includes("const records = await sessionQuery.listSessions();"))throw new Error("Unsupported Orca cleanup or history");
 return "import {watchChannel} from "+JSON.stringify(new URL("./channel-bridge.js",import.meta.url).href)+";"+String.fromCharCode(10)+imports+body+source.slice(end).replace("export function ","function ");
}

export function legacyPresetClass(Official){
 if(typeof Official!=="function"||typeof Official.prototype?.mount!=="function"||typeof Official.prototype?.acquireScope!=="function")throw new TypeError("Official registry required");
 return class AgentPresets extends Official{async resolve(query){if(Array.isArray(query))throw new TypeError("One agent preset is required");return super.resolve(query);}};
}
export function readRecordedPreset(session){ const value=session?.meta?.agentPreset??session?.preset;return typeof value==="string"&&value.length>0?value:undefined;}
export function readComposedPreset(ctx,registry){const value=registry?.composedPreset?.(ctx);return typeof value==="string"?value:typeof value?.id==="string"?value.id:undefined;}
export function attachResumePreset(ctx,registry,logger=console){
 if(typeof ctx?.on!=="function"||typeof ctx.publish!=="function"||typeof registry?.mount!=="function"||typeof registry?.acquireScope!=="function"||typeof registry?.presetForSession!=="function")throw new TypeError("Native agent preset registry required");
 const listener=async payload=>{if(payload?.source!=="resume"||!payload.agent)return;const session=payload.agent.session;if(readComposedPreset(payload.agent.ctx,registry))return;const id=readRecordedPreset(session);if(!id)return;await registry.mount(payload.agent.ctx,id);};
 const detach=ctx.on("agent/created",listener);let stopPromise;return ()=>{stopPromise??=Promise.resolve(detach()).then(()=>{});return stopPromise;};
}

export const Config={"~standard":{version:1,vendor:"orca-dsh-compat",validate(v){if(v!==undefined&&(!v||typeof v!=="object"||Array.isArray(v)))return {issues:[{message:"Options must be an object",path:[]}]};return {value:v??{}};}}};
export function apply(ctx,config={}){
 ctx.effect(()=>{
  let remove=()=>{},stopped=false,terminalPromise;
  remove=ctx.inject(["appReady"],child=>{
   const service=child.get("appReady",false);
   if(typeof service?.onReady!=="function")return;
   let detach=()=>{};
   const begin=()=>{
    if(stopped||!process.stdout.isTTY||!process.stdin.isTTY)return;
    terminalPromise=Promise.resolve().then(()=>attachTerminal(child,config,{}));
    terminalPromise.catch(e=>{try{console.error("Could not start Orca compatibility:",e?.stack??e);}catch{} });
    return terminalPromise;
   };
   detach=service.onReady(begin);
   if(service.ready===true)begin();
   return ()=>{try{const d=detach();if(typeof d==="function")d();}catch{}return terminalPromise;};
  });
  return ()=>{stopped=true;try{const d=remove();if(typeof d==="function")d();}catch{}return terminalPromise;};
 },"orca terminal");
}
const plugin={name:"orca-dsh-compat",Config,apply};
export default plugin;