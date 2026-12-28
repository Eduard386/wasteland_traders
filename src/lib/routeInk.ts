// Route ink is painted in screen pixels along the same surveyed curve used by
// the printed atlas. Dashes are separate strokes, not an animated dash offset
// sliding the whole line. One 1.62-second pencil sample covers route and cross.
import type { Point } from './mapGeometry.ts';

export const ROUTE_DRAW_MS = 1150;
export const TARGET_STROKE_MS = 150;
export const TARGET_STROKE_GAP_MS = 25;
export const TARGET_DRAW_MS = ROUTE_DRAW_MS + TARGET_STROKE_MS * 2 + TARGET_STROKE_GAP_MS;

export const strokeProgress = (elapsed: number, delay: number, duration: number) =>
  Math.max(0, Math.min(1, (elapsed - delay) / duration));

type Dash = { points: Point[]; delay: number; duration: number };

export function routeInkDashes(
  points: readonly Point[], width: number, height: number, reversed = false,
): Dash[] {
  if (points.length < 2 || width <= 0 || height <= 0) return [];
  const pixels = (reversed ? [...points].reverse() : points).map(point => ({
    x: point.x * width, y: point.y * height,
  }));
  const lengths = [0];
  for (let i = 1; i < pixels.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(pixels[i].x - pixels[i - 1].x, pixels[i].y - pixels[i - 1].y));
  }
  const length = lengths.at(-1) ?? 0;
  if (length < 1) return [];
  const at = (distance: number): Point => {
    const i = Math.max(1, lengths.findIndex(value => value >= distance));
    const fraction = (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    const a = pixels[i - 1], b = pixels[i];
    return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
  };

  // Keep the beginning and final stroke outside the destination cross. Adapt
  // the spacing to the length so even the shortest road has several dashes.
  const margin = Math.min(9, length * .12);
  const span = length - margin * 2;
  const count = Math.max(2, Math.round(span / 13));
  const step = span / count;
  const timeStep = ROUTE_DRAW_MS / count;
  return Array.from({length:count}, (_, index) => {
    const start = margin + step * index;
    const end = Math.min(length - margin, start + step * (.64 + (index % 3 - 1) * .035));
    // Preserve intermediate curve vertices inside every dash.
    const inside = pixels.filter((_, i) => lengths[i] > start && lengths[i] < end);
    return {
      points: [at(start), ...inside, at(end)],
      delay: index * timeStep,
      duration: timeStep * .74,
    };
  });
}
