export const MAX_ROUTE_NOTES=6;
const retiredNotes=new Set(['Needlefly swarm','Sunstatic','Glasswind','Sporefall']);

export function cleanRouteNotes(notes:readonly string[]=[]):string[]{
  return [...new Set(notes.filter(n=>!retiredNotes.has(n)))].slice(0,MAX_ROUTE_NOTES);
}

// Existing notes remain erasable at the limit. Never silently replace one.
export function toggleRoadNote(notes:readonly string[],note:string):string[]{
  const clean=cleanRouteNotes(notes);
  if(clean.includes(note))return clean.filter(n=>n!==note);
  return clean.length>=MAX_ROUTE_NOTES||retiredNotes.has(note)?clean:[...clean,note];
}
