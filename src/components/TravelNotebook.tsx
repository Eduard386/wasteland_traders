import type { Player, World } from '../lib/types';
import { reportDescription } from '../lib/radio';
import { cityName, journalDays, noteText } from '../lib/journal';

export default function TravelNotebook({ world, player }: { world: World; player: Player }) {
  const days = journalDays(player.journal ?? []);
  return (
    <div className="journal-sheet">
      {days.length ? days.map(({ day, entries, cityId }) => (
        <article key={day} className="journal-day" aria-label={`Day ${day}${cityId ? `. ${cityName(world, cityId)}` : ''}`}>
          <h3 className="journal-day-heading">Day {day}.{cityId && <> <strong>{cityName(world, cityId)}</strong>.</>}</h3>
          <ul className="journal-notes">
            {[...entries.filter(e => e.kind === 'radio'), ...entries.filter(e => e.kind !== 'radio')].map((entry, index) => {
              const text = entry.report ? reportDescription(world, entry.report).detail : noteText(entry);
              return text && <li className="journal-note" key={entry.report?.id ?? index}>
                {text}
              </li>;
            })}
          </ul>
        </article>
      )) : <p className="journal-empty">No recorded entries yet.</p>}
      {!!player.legacyRadio?.length && <article className="journal-day">
        <h3 className="journal-day-heading">Earlier observations</h3>
        <p className="journal-empty">Reception dates were not recorded.</p>
        <ul className="journal-notes">{player.legacyRadio.map(report => (
          <li className="journal-note" key={report.id}>{report.source === 'inspection' && <>Day {report.day}. </>}{reportDescription(world, report).detail}</li>
        ))}</ul>
      </article>}
    </div>
  );
}
