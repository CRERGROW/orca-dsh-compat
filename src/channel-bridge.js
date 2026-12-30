let nativeWatch;
import { committedReply } from "./message-projection.js";

const active = new WeakSet();

/** Observe an existing channel without running any completion projection twice. */
export function watchChannel(channel, onCommit) {
  const handle=channel?.ingest;
  if(typeof handle!=="function" || typeof channel.appendChunk!=="function" || typeof onCommit!=="function") throw new TypeError("An installed Orca channel and callback are required");
  if(active.has(channel)) throw new Error("This channel already has an observer");
  const descriptor=Object.getOwnPropertyDescriptor(channel,"ingest");
  if(descriptor && !descriptor.configurable) throw new TypeError("This channel method cannot be observed");
  const ingest=function(event) {
    const result=handle.call(this,event);
    if(event?.type==="assistant/message") {
      const reply=committedReply(event);
      if(reply!==null) onCommit(this,reply);
    }
    return result;
  };
  active.add(channel);
  Object.defineProperty(channel,"ingest",{configurable:true,enumerable:false,writable:true,value:ingest});
  return () => {
    if(!active.has(channel)) return;
    active.delete(channel);
    if(channel.ingest===ingest) { if(descriptor) Object.defineProperty(channel,"ingest",descriptor); else delete channel.ingest; }
  };
}

export function setNativeWatch(install){nativeWatch=install;}
