import type { CSSProperties } from 'react';
import type { RoadDrawing } from '../lib/mapGeometry';
import { routeInkDashes, strokeProgress } from '../lib/routeInk';

export default function RouteInk({ drawing, from, width, height, animate, eraseElapsed }: {
  drawing: RoadDrawing; from: string; width: number; height: number; animate: boolean; eraseElapsed?: number;
}) {
  const dashes = routeInkDashes(drawing.points, width, height, drawing.road.from !== from);
  return <svg className={`map-route-ink${eraseElapsed !== undefined ? ' erasing' : animate ? ' drawing' : ''}`}
    viewBox={`0 0 ${width} ${height}`} aria-hidden="true" preserveAspectRatio="none">
    {dashes.map((dash, index) => {
      const progress = eraseElapsed === undefined ? 1 : strokeProgress(eraseElapsed, dash.delay, dash.duration);
      if (progress <= 0) return null;
      return <path key={index} pathLength={1}
        d={dash.points.map((p,i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ')}
        strokeDasharray={eraseElapsed === undefined ? undefined : 1}
        strokeDashoffset={eraseElapsed === undefined ? undefined : 1-progress}
        style={{'--dash-delay': `${dash.delay}ms`, '--dash-duration': `${dash.duration}ms`} as CSSProperties} />;
    })}
  </svg>;
}
