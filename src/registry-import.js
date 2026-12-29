/** Scope one legacy package import to Orca's own source. */
export const LEGACY_PACKAGE = "@deepseek-ai/dsh-agent-presets";

/** Map only the selected package, never other imports in the same module. */
export function resolveLegacyImport({specifier, parentURL, targetURL, orcaRoot, installedRoots = []}) {
  if (specifier !== LEGACY_PACKAGE || typeof targetURL !== "string") return undefined;
  if (typeof parentURL !== "string" || !parentURL.startsWith("file:")) return undefined;
  try {
    const parent = new URL(parentURL);
    const inside = root => { const base = new URL("./", root); return parent.protocol === base.protocol && parent.host === base.host && parent.pathname.startsWith(base.pathname) && !parent.pathname.slice(base.pathname.length).split("/").includes(".."); };
    if (!inside(orcaRoot) || installedRoots.some(inside)) return undefined;
  } catch { return undefined; }
  return targetURL;
}

/** Register a narrow Node resolver hook. The host file and preset implementation stay unchanged. */
export function installRegistryImportHook(registerHooks, {targetURL, orcaRoot, installedRoots = []}) {
  if (typeof registerHooks !== "function") throw new TypeError("A Node runtime with module registerHooks is required");
  if (!targetURL || !orcaRoot) throw new TypeError("Resolver target and the verified Orca installation root are required");
  let disposed = false;
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (!disposed) {
        const resolved = resolveLegacyImport({specifier, parentURL: context.parentURL, targetURL, orcaRoot, installedRoots});
        if (resolved !== undefined) return {url: resolved, shortCircuit: true};
      }
      return nextResolve(specifier, context);
    },
  });
  return async () => {
    if (disposed) return;
    disposed = true;
    await hooks?.deregister?.();
  };
}
