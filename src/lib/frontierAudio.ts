// Presentation only. A frontier settlement has an audible first distant
// exchange, then irregular single events. No outcomes change or are revealed.
export type FrontierEffect = 'frontier-gunfire' | 'frontier-bullet' | 'frontier-explosion';
export function frontierDelay(first: boolean, random: number) {
  return first ? 3_500 + random * 3_500 : 10_000 + random * 15_000;
}
export function frontierEffect(first: boolean, random: number): FrontierEffect {
  return first || random < .73 ? 'frontier-gunfire' : random < .94 ? 'frontier-bullet' : 'frontier-explosion';
}
