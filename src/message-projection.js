/** Detect a committed reply that the old channel did not display from deltas. */
export function committedReply(event) {
  const message=event?.data?.message;
  if(!message || !Array.isArray(message.content)) return null;
  const text=message.content.filter(block=>block?.type==="text" && typeof block.text==="string").map(block=>block.text).join("");
  if(text==="") return null;
  if(!Array.isArray(event.data.stream)) return text;
  const displayed=event.data.stream.filter(item=>item.type==="chunk" && item.chunk?.type==="text-delta" && typeof item.chunk.text==="string").map(item=>item.chunk.text).join("");
  if(displayed==="" || displayed!==text) return text;
  return null;
}

export function adaptCompletion(channel,event) {
  if(event?.type!=="assistant/message") return false;
  const reply=committedReply(event);
  if(reply===null) return false;
  channel.appendChunk("assistant","assistant",reply);
  return true;
}
