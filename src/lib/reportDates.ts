// An observation is dated in the game's existing zero-based day counter.
// Relative age is based on when it was observed, not when it was received.
export function observationAge(today: number, observed: number | undefined): string {
  if (observed === undefined || observed > today) return 'Unknown date';
  const age = today - observed;
  if (age === 0) return 'Today';
  if (age === 1) return 'Yesterday';
  return `${age} days ago`;
}

export function observationDate(today: number, observed: number | undefined): string {
  if (observed === undefined || observed > today) return 'Unknown date';
  return `Day ${observed} · ${observationAge(today, observed)}`;
}
