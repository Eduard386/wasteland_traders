import { useEffect, useRef, type ReactNode } from 'react';
import type { Player, World } from '../lib/types';
import { reportDescription } from '../lib/radio';
import { cityName, journalNewsGroups, notebookPages, noteText } from '../lib/journal';
import { dayLabel } from '../lib/reportDates';
import { SETTLEMENTS } from '../lib/ambience';

interface NotebookProps {
  world: World;
  player: Player;
  pageIndex?: number;
  onBack?: () => void;
  onNext?: () => void;
  footerControl?: ReactNode;
}

function JournalNote({ children }: { children: ReactNode }) {
  return (
    <li className="journal-note">
      <span aria-hidden="true">—</span>
      <span>{children}</span>
    </li>
  );
}

export default function TravelNotebook({ world, player, pageIndex = 0, onBack, onNext, footerControl }: NotebookProps) {
  const pages = notebookPages(world, player);
  const index = Math.max(0, Math.min(pageIndex, pages.length - 1));
  const page = pages[index];
  const landmark = page.kind === 'day' && page.cityId ? SETTLEMENTS[page.cityId]?.landmark : undefined;
  const entries = useRef<HTMLElement>(null);

  useEffect(() => {
    entries.current?.scrollTo({ top: 0 });
  }, [index]);

  return (
    <div className="journal-layout">
      <section ref={entries} className="field-entries" tabIndex={0} aria-label="Journey entries">
        <div className="journal-sheet">
          {page.kind === 'day' ? (
            <article className="journal-day" aria-label={`${dayLabel(page.day)}${page.cityId ? `. ${cityName(world, page.cityId)}` : ''}`}>
              <h3 className="journal-day-heading">{dayLabel(page.day)}.{page.cityId && <> <strong>{cityName(world, page.cityId)}</strong>.</>}</h3>
              {landmark && <p className="journal-landmark">{landmark}</p>}
              {journalNewsGroups(world, page.entries, page.cityId).map(group => (
                <section className="journal-news-group" key={group.key}>
                  <h4 className="journal-group-heading">{group.heading}</h4>
                  <ul className="journal-notes">{group.lines.map((line, i) => <JournalNote key={i}>{line}</JournalNote>)}</ul>
                </section>
              ))}
              <ul className="journal-notes">
                {page.entries.filter(entry => entry.kind !== 'radio' && entry.kind !== 'barter').map((entry, i) => {
                  const text = noteText(entry);
                  return text && <JournalNote key={i}>{text}</JournalNote>;
                })}
              </ul>
            </article>
          ) : <article className="journal-day">
            <h3 className="journal-day-heading">Earlier observations</h3>
            <p className="journal-empty">Reception dates were not recorded.</p>
            <ul className="journal-notes">{page.reports.map(report => (
              <JournalNote key={report.id}>{report.source === 'inspection' && <>{dayLabel(report.day)}. </>}{reportDescription(world, report).detail}</JournalNote>
            ))}</ul>
          </article>}
        </div>
      </section>
      <nav className="journal-navigation" aria-label="Journal pages">
        {index < pages.length - 1 && <button type="button" className="journal-back" aria-label="Back" onClick={onBack}><span aria-hidden="true">←</span></button>}
        {footerControl}
        {index > 0 && <button type="button" className="journal-next" aria-label="Next" onClick={onNext}><span aria-hidden="true">→</span></button>}
      </nav>
    </div>
  );
}
