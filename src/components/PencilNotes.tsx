import { MAP_LABEL_MS, MAP_SHAFT_MS, MAP_WRITE_MS, mapLetterDelay, type PencilNote } from '../lib/pencilMapNotes';
import type { CSSProperties } from 'react';
import { dayLabel } from '../lib/reportDates';

export default function PencilNotes({ notes, erasing, writing = new Set<string>(), width, height, day, roadLabels }: {
  notes: PencilNote[];
  erasing: PencilNote[];
  writing?: ReadonlySet<string>;
  width: number;
  height: number;
  day: number;
  roadLabels: ReadonlyMap<string,string>;
}) {
  return <svg className="pencil-notes" viewBox={`0 0 ${width} ${height}`} aria-label="Your handwritten road notes">
    {[...notes.map(pencil=>({pencil, fading:false})), ...erasing.map(pencil=>({pencil, fading:true}))].map(({pencil:{note,label,bounds,fontSize,textWidth,shaft,head},fading})=>{
      const opacity=Math.max(.62,1-Math.max(0,day-note.markedAt)*.08);
      const description=`${label} · ${roadLabels.get(note.roadId)} · marked ${dayLabel(note.markedAt)}`;
      const id = `${note.roadId}:${note.kind}`;
      const isWriting = !fading && writing.has(id);
      const style = {opacity, ...(isWriting ? {
        '--pencil-label-ms': `${MAP_LABEL_MS}ms`,
        '--pencil-shaft-ms': `${MAP_SHAFT_MS}ms`,
        '--pencil-head-ms': `${MAP_WRITE_MS - MAP_LABEL_MS - MAP_SHAFT_MS}ms`,
      } : {})} as CSSProperties;
      return <g key={id} className={`pencil-note${fading ? ' is-erasing' : isWriting ? ' is-writing' : ''}`} data-note-road={note.roadId} data-note-kind={note.kind}
        role={fading ? undefined : "img"} aria-hidden={fading || undefined} aria-label={fading ? undefined : description} style={style}>
        <path className="pencil-line" d={shaft} pathLength={1} />
        <path className="pencil-line pencil-ghost" d={shaft} pathLength={1} transform="translate(.45 .4)" />
        <path className="pencil-head" d={head} pathLength={1} />
        <text className="pencil-label" x={bounds.x+bounds.w/2} y={bounds.y+bounds.h/2}
          dominantBaseline="central" textAnchor="middle" fontSize={fontSize} textLength={textWidth} lengthAdjust="spacingAndGlyphs">{isWriting
            ? Array.from(label).map((letter,index,letters)=><tspan key={index}
                className="pencil-letter" style={{animationDelay:`${mapLetterDelay(index,letters.length)}ms`}}>{letter}</tspan>)
            : label}</text>
      </g>;
    })}
  </svg>;
}
