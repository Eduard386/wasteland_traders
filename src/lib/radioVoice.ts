// Recorded English speech is assembled from short reusable phrases. Keeping
// the report text as the source of truth prevents voice and transcript drift.
import { createWorldGraph } from './graph.ts';

const graph = createWorldGraph();
const names = new Map(graph.cities.map(city => [city.id, city.name]));
const roadPhrases = graph.roads.flatMap(({from,to}) => [
  `between ${names.get(from)} and ${names.get(to)}`,
  `between ${names.get(to)} and ${names.get(from)}`,
]).sort((a,b) => b.length - a.length);

export function radioDateLabel(text: string): string | undefined {
  return text.match(/^Report from (Day \d+): /)?.[1];
}

export function radioVoiceParts(text: string): string[] {
  const date = radioDateLabel(text);
  const body = text.replace(/^Report from Day \d+: /, '');
  const split = body.indexOf(' between ');
  if (split < 0) return [];
  const prefix = body.slice(0, split);
  const tail = body.slice(split + 1);
  const road = roadPhrases.find(phrase => tail === phrase || tail.startsWith(`${phrase}.`) || tail.startsWith(`${phrase} `));
  if (!road) return [];
  const suffix = tail.slice(road.length).replace(/^\.\s*/, '').trim();
  return [...(date ? ['Earlier report.'] : []), prefix, road, ...(suffix ? [suffix] : [])];
}
