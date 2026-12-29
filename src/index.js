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

export function apply(ctx) {
  return new Promise((resolve) => {
    ctx.inject(["agentPresets", "agents"], (scope) => {
      const detach = installOrcaBridge(scope.get("agentPresets"), scope.get("agents"), scope.get("loader"), console, scope);
      scope.effect(() => detach);
      resolve();
    });
  });
}
export default { name, apply };
