/** Use the installed DSH registry for old and new Orca entry shapes. */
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

/** Keep the host factory intact: the native Loop owns setup, commit, and cleanup. */
export function installOrcaBridge(registry, agents) {
  if (!registry || typeof registry.acquireScope !== "function" || typeof registry.mount !== "function" || typeof agents?.setFactory !== "function") {
    throw new TypeError("DSH 0.4 preset registry and agents.setFactory are required");
  }
}

export function apply(ctx) {
  return new Promise((attach) => {
    ctx.inject(["agentPresets", "agents"], (scope) => {
      installOrcaBridge(scope.get("agentPresets"), scope.get("agents"));
      attach();
    });
  });
}
export default { name, apply };
