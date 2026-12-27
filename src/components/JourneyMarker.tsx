import { useEffect, useState } from 'react';
import { journeyAnimationDuration, journeyPosition, type TripPresentation } from '../lib/tripPresentation';
import type { RoadDrawing } from '../lib/mapGeometry';

export default function JourneyMarker({drawing, trip, onMidpoint, onComplete}: {drawing: RoadDrawing; trip: TripPresentation; onMidpoint: () => void; onComplete: () => void}) {
  const phase = trip.encounter?.phase;
  const [progress, setProgress] = useState(phase === 'paused' || phase === 'resolved' ? .5 : 0);
  useEffect(() => {
    if (phase === 'paused') return;
    const from = phase === 'resolved' ? .5 : 0;
    const to = phase === 'approaching' ? .5 : 1;
    const finished = phase === 'approaching' ? onMidpoint : onComplete;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = setTimeout(finished, 250);
      return () => clearTimeout(timer);
    }
    const duration = journeyAnimationDuration(trip.duration) * (to-from);
    let frame = 0;
    const start = performance.now();
    const animate = (now: number) => {
      const fraction = Math.min(1, (now-start)/duration);
      setProgress(from + (to-from)*fraction);
      if (fraction < 1) frame = requestAnimationFrame(animate);
      else finished();
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [phase, trip.duration, onMidpoint, onComplete]);
  const point = journeyPosition(drawing.points, drawing.road.from !== trip.from, phase === 'paused' ? .5 : progress, trip);
  return <span className="journey-marker" role="img" aria-label="Your travelling caravan" style={{left: `${point.x*100}%`, top: `${point.y*100}%`}} />;
}

