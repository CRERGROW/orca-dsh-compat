/** Compatibility helpers for the pinned DSH graph. Do not implement an alternate preset store. */
export const name = "orca-dsh-compat";

export function legacyPresetClass(Official) {
  if (typeof Official !== "function" || typeof Official.prototype?.mount !== "function" || typeof Official.prototype?.acquireScope !== "function") {
    throw new TypeError("Official AgentPresetRegistry is required");
  }
  return class AgentPresets extends Official {
    async resolve(query) {
      if (Array.isArray(query) && query.length > 1) throw new TypeError("Choose one agent preset");
      return super.resolve(typeof query === "string" ? query : undefined);
    }
  };
}

/** Report the recorded preset without substituting a default or inventing a binding. */
export async function mountTerminal(ctx,config,source,url,readiness){
 await readiness;
 if(!process.stdout.isTTY||!process.stdin.isTTY)return undefined;
 if(activeTerminal)throw new Error("Another Orca terminal owns this process");
 const token=Symbol("terminal"); activeTerminal=token;
 try{
  const host=createHost(ctx);
  const readyService=ctx.get("appReady",false),loaderService=ctx.get("loader",false);
  const io=Object.assign(createRuntime(host),{ready:async()=>{await readyService?.wait?.();await loaderService?.await();},selected:()=>host.pick()});
  const factory=(await import("./runtime.js?native="+process.pid)).default;
  if(typeof factory!=="function")throw new TypeError("Renderer adapter module requires a factory export");
  runtimeTrace("IMPORTED");
  const render=await factory(url);runtimeTrace("RENDER_READY",typeof render);
  const stop=await Promise.resolve(render(ctx,config,io,io.selected)).catch(e=>{runtimeTrace("RENDER_ERROR",e.stack);throw e;});
  runtimeTrace("VIEW_RETURNED",typeof stop);
  return async()=>{try{await stop?.();}finally{if(activeTerminal===token)activeTerminal=undefined;}};
 }catch(e){if(activeTerminal===token)activeTerminal=undefined;throw e;}
}
export function readRecordedPreset(registry, session) {
  return registry.presetForSession(session);
}

/** Report the effective composition, which may be absent after the host resumes a session. */
export function readComposedPreset(registry, ctx) {
  return registry.composedPreset(ctx);
}

/** Attach to the installed Cordis event bus, never to an untraced AgentRegistry object. */
export function attachResumePreset(ctx, registry, logger = console) {
  if (!ctx || typeof ctx.on !== "function" || typeof registry?.mount !== "function" || typeof registry?.composedPreset !== "function" || typeof registry?.presetForSession !== "function") {
    throw new TypeError("DSH Cordis context with an official scoped preset registry is required");
  }
  return ctx.on("agent/created", async ({agent, source}) => {
    if (source !== "resume" || registry.composedPreset(agent.ctx) !== undefined) return;
    const preset = registry.presetForSession(agent.session);
    if (preset === null) return;
    try {
      const result = await registry.mount(agent.ctx, preset);
      if (result?.id !== preset || registry.composedPreset(agent.ctx) !== preset) {
        throw new Error("The effective preset is unavailable after resume");
      }
    } catch (error) {
      logger.warn?.("The resumed session could not restore its recorded preset", preset, error);
      throw error;
    }
  });
}

/** The official host owns creation, prompt tools, commits and cleanup. */
export function installOrcaBridge(registry, agents, _loader, logger = console, ctx) {
  if (!registry || typeof registry.acquireScope !== "function" || typeof registry.mount !== "function" || typeof agents?.setFactory !== "function") {
    throw new TypeError("DSH 0.4 preset registry and agents.setFactory are required");
  }
  return ctx ? attachResumePreset(ctx, registry, logger) : () => {};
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
    terminalPromise.catch(e=>{runtimeTrace("ATTACH_ERROR",e.stack??e);});
    return terminalPromise;
   };
   detach=service.onReady(begin);
   if(service.ready===true)begin();
   return ()=>{try{const d=detach();if(typeof d==="function")d();}catch{}return terminalPromise;};
  });
  return ()=>{stopped=true;try{const d=remove();if(typeof d==="function")d();}catch{}return terminalPromise;};
 },"orca terminal");
}
export default { name, apply };
