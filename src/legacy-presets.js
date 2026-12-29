/** Use DSH's real preset registry under the legacy module name. */
export function createLegacyPresets(Official) {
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
export default createLegacyPresets;
