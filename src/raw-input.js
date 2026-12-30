// The packaged host resolves native input lazily; ordinary plugin imports do not require it.
function inputPty(){
 // Use a host-provided occurrence of node-pty when available; compatibility is opt-in and never mutates the tree.
 const builtin=process.getBuiltinModule("node:module").createRequire;
 const paths=[];
 try{paths.push(process.getBuiltinModule("node:path").dirname(process.execPath)+"/node_modules/node-pty/package.json");}catch{}
 const roots=(process.env.PATH||"").split(process.getBuiltinModule("node:path").delimiter);
 for(const root of roots){if(!root)continue;for(const p of [root+"/node_modules/node-pty/package.json",root+"/../node_modules/node-pty/package.json"]){try{if(process.getBuiltinModule("node:fs").existsSync(p))paths.push(p);}catch{}}}
 for(const folder of paths){try{return builtin(folder)("node-pty");}catch{}}
 throw new Error("node-pty is unavailable; the host may provide its own terminal input instead");
}
export function rawCapableInput(stream) {
  if (!stream || typeof stream.setRawMode === "function" || process.platform !== "win32" || !stream.isTTY) return stream;
  let handle;
  try {
    handle = inputPty().spawn(process.execPath, ["-e", "setTimeout(()=>{}, 86400000)"], {
      name: "xterm-256color", cols: Math.max(1, stream.columns ?? 80), rows: Math.max(1, stream.rows ?? 24),
      useConptyDll: true, env: process.env,
    });
  } catch (error) { console.error("ORCA_INPUT",error?.message); return stream; }
  let paused = true; const listeners = new Set();
  const onData = data => { for (const fn of [...listeners]) fn(data); };
  let active = false, subscription; const enter = () => { if (active) return; active = true; subscription=handle.onData(onData); handle.write("\x1b[?2004h"); paused = false; };
  const leave = () => { if (!active) return; active = false; paused = true; subscription?.dispose(); subscription=undefined; try { handle.write("\x1b[?2004l"); } catch {} };
  process.once("exit", () => { try { if (active) { leave(); handle.kill(); } else handle.kill(); } catch {} });
  return {
    get isTTY() { return stream.isTTY; }, get columns() { return stream.columns; }, get rows() { return stream.rows; },
    setRawMode(on) { if (on) enter(); else leave(); return this; },
    resume() { enter(); return this; }, pause() { leave(); return this; },
    on(event, cb) { if (event !== "data") return stream.on(event, cb); listeners.add(cb); return this; },
    removeListener(event, cb) { if (event !== "data") return stream.removeListener(event, cb); listeners.delete(cb); return this; },
  };
}
export default rawCapableInput;
