import type { ScheduledNote } from './notebookTimeline.ts';

// A cue is tied to the first reveal of a fresh item, not to re-rendering,
// browsing an archive or unmuting the game after a report was written.
export function dueReception(timeline: readonly ScheduledNote[], now: number, seen: Set<string>) {
  return timeline.filter(item => {
    const when = item.kind === 'radio' ? item.startsAt : item.speechAt;
    if (when === undefined || !Number.isFinite(when) || when > now || seen.has(item.key)) return false;
    seen.add(item.key);
    return now-when <= 1_500;
  });
}
