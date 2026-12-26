import { useEffect, useRef } from 'react';
import type { Player, World } from '../lib/types';
import { reportDescription } from '../lib/radio';
import { cityName, journalNewsGroups, notebookPages, noteText } from '../lib/journal';
import { dayLabel } from '../lib/reportDates';

interface NotebookProps {
  world: World;
  player: Player;
  pageIndex?: number;
  onBack?: () => void;
  onNext?: () => void;
  onClose?: () => void;
}

export default function TravelNotebook({ world, player, pageIndex = 0, onBack, onNext, onClose }: NotebookProps) {
  const pages = notebookPages(world, player);
  const index = Math.max(0, Math.min(pageIndex, pages.length - 1));
  const page = pages[index];
  const entries = useRef<HTMLElement>(null);

  useEffect(() => {
    entries.current?.scrollTo({ top: 0 });
  }, [index]);

  return (
    <div className="journal-layout">
      <button type="button" className="field-close" autoFocus onClick={onClose} aria-label="Close journal">×</button>
      <section ref={entries} className="field-entries" tabIndex={0} aria-label="Journey entries">
        <div className="journal-sheet">
          {page.kind === 'day' ? (
            <article className="journal-day" aria-label={`${dayLabel(page.day)}${page.cityId ? `. ${cityName(world, page.cityId)}` : ''}`}>
              <h3 className="journal-day-heading">{dayLabel(page.day)}.{page.cityId && <> <strong>{cityName(world, page.cityId)}</strong>.</>}</h3>
              {journalNewsGroups(world, page.entries, page.cityId).map(group => (
                <section className="journal-news-group" key={group.key}>
                  <h4 className="journal-group-heading">{group.heading}</h4>
                  <ul className="journal-notes">{group.lines.map((line, i) => <li className="journal-note" key={i}>{line}</li>)}</ul>
                </section>
              ))}
              <ul className="journal-notes">
                {page.entries.filter(entry => entry.kind !== 'radio').map((entry, i) => {
                  const text = noteText(entry);
                  return text && <li className="journal-note" key={i}>{text}</li>;
                })}
              </ul>
            </article>
          ) : <article className="journal-day">
            <h3 className="journal-day-heading">Earlier observations</h3>
            <p className="journal-empty">Reception dates were not recorded.</p>
            <ul className="journal-notes">{page.reports.map(report => (
              <li className="journal-note" key={report.id}>{report.source === 'inspection' && <>{dayLabel(report.day)}. </>}{reportDescription(world, report).detail}</li>
            ))}</ul>
          </article>}
        </div>
      </section>
      <nav className="journal-navigation" aria-label="Journal pages">
        {index < pages.length - 1 && <button type="button" className="journal-back" onClick={onBack}>Back</button>}
        {index > 0 && <button type="button" className="journal-next" onClick={onNext}>Next</button>}
      </nav>
    </div>
  );
}
