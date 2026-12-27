import type { PencilNote } from '../lib/pencilMapNotes';
import { dayLabel } from '../lib/reportDates';

export default function PencilNotes({ notes, width, height, day, roadLabels }: {
  notes: PencilNote[];
  width: number;
  height: number;
  day: number;
  roadLabels: ReadonlyMap<string,string>;
}) {
  return <svg className="pencil-notes" viewBox={`0 0 ${width} ${height}`} aria-label="Your handwritten road notes">
    {notes.map(({note,label,bounds,fontSize,textWidth,shaft,head})=>{
      const opacity=Math.max(.62,1-Math.max(0,day-note.markedAt)*.08);
      const description=`${label} · ${roadLabels.get(note.roadId)} · marked ${dayLabel(note.markedAt)}`;
      return <g key={`${note.roadId}:${note.kind}`} className="pencil-note" data-note-road={note.roadId} data-note-kind={note.kind}
        role="img" aria-label={description} style={{opacity}}>
        <path className="pencil-line" d={shaft} />
        <path className="pencil-line pencil-ghost" d={shaft} transform="translate(.45 .4)" />
        <path className="pencil-head" d={head} />
        <text className="pencil-label" x={bounds.x+bounds.w/2} y={bounds.y+bounds.h/2}
          dominantBaseline="central" textAnchor="middle" fontSize={fontSize} textLength={textWidth} lengthAdjust="spacingAndGlyphs">{label}</text>
      </g>;
    })}
  </svg>;
}
