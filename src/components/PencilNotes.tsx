import type { PencilNote } from '../lib/pencilMapNotes';
import { dayLabel } from '../lib/reportDates';

export default function PencilNotes({ notes, erasing, width, height, day, roadLabels }: {
  notes: PencilNote[];
  erasing: PencilNote[];
  width: number;
  height: number;
  day: number;
  roadLabels: ReadonlyMap<string,string>;
}) {
  return <svg className="pencil-notes" viewBox={`0 0 ${width} ${height}`} aria-label="Your handwritten road notes">
    {[...notes.map(pencil=>({pencil, fading:false})), ...erasing.map(pencil=>({pencil, fading:true}))].map(({pencil:{note,label,bounds,fontSize,textWidth,shaft,head},fading})=>{
      const opacity=Math.max(.62,1-Math.max(0,day-note.markedAt)*.08);
      const description=`${label} · ${roadLabels.get(note.roadId)} · marked ${dayLabel(note.markedAt)}`;
      return <g key={`${note.roadId}:${note.kind}`} className={`pencil-note${fading ? ' is-erasing' : ''}`} data-note-road={note.roadId} data-note-kind={note.kind}
        role={fading ? undefined : "img"} aria-hidden={fading || undefined} aria-label={fading ? undefined : description} style={{opacity}}>
        <path className="pencil-line" d={shaft} />
        <path className="pencil-line pencil-ghost" d={shaft} transform="translate(.45 .4)" />
        <path className="pencil-head" d={head} />
        <text className="pencil-label" x={bounds.x+bounds.w/2} y={bounds.y+bounds.h/2}
          dominantBaseline="central" textAnchor="middle" fontSize={fontSize} textLength={textWidth} lengthAdjust="spacingAndGlyphs">{label}</text>
      </g>;
    })}
  </svg>;
}
