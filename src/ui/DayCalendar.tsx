// The calendar of days you showed up: one square per day, filled by how much of the plan you did.
import { useState } from 'react';
import { addDays, dayKey, dayStart, weekKey } from '../core/dates';
import { dayState, minimumMet, PLAN_START, type DayState } from '../core/plan';
import { useApp } from '../state';

const fmtDay = (key: string) => dayStart(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

const LABEL: Record<DayState, string> = {
  full: 'Full plan',
  minimum: 'Minimum done',
  some: 'Some work, minimum missed',
  none: 'Nothing',
  frozen: 'Freeze covered it',
  future: '',
};

export function DayCalendar({ weeks = 12 }: { weeks?: number }) {
  const { dayOf, stats } = useApp();
  const today = dayKey(Date.now());
  const [picked, setPicked] = useState<string | null>(null);
  const start = addDays(weekKey(today), -7 * (weeks - 1));
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  const frozen = new Set(stats.streak.frozenDays);
  const states = days.map((d) => dayState(d, dayOf(d), today, frozen));
  const elapsed = days.filter((d) => d <= today).length;
  const met = days.filter((d, i) => d <= today && (states[i] === 'full' || states[i] === 'minimum')).length;
  const pickedRecord = picked ? dayOf(picked) : null;

  return (
    <>
      <div className="heat" role="group" aria-label={`Minimum met on ${met} of the last ${elapsed} days`}>
        {days.map((d, i) => {
          const isFuture = states[i] === 'future';
          const label = `${fmtDay(d)}: ${LABEL[states[i]]}`;
          const toggle = () => setPicked(d === picked ? null : d);
          return (
            <i
              key={d}
              className={`day-${states[i]}${d === today ? ' today' : ''}${d === picked ? ' picked' : ''}`}
              title={isFuture ? undefined : label}
              role={isFuture ? undefined : 'button'}
              tabIndex={isFuture ? undefined : 0}
              aria-hidden={isFuture ? true : undefined}
              aria-label={isFuture ? undefined : label}
              aria-pressed={isFuture ? undefined : d === picked}
              onClick={isFuture ? undefined : toggle}
              onKeyDown={isFuture ? undefined : (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle();
                }
              }}
            />
          );
        })}
      </div>
      <div className="legend small muted">
        <span><i className="day-full" /> full</span>
        <span><i className="day-minimum" /> minimum</span>
        <span><i className="day-some" /> some</span>
        <span><i className="day-frozen" /> freeze</span>
      </div>
      {picked && pickedRecord ? (
        <p className="small" style={{ margin: '8px 0 0' }}>
          <b>{fmtDay(picked)}</b>:{' '}
          {picked < PLAN_START
            ? `${pickedRecord.cards} cards${minimumMet(picked, pickedRecord) ? ', counted' : ''} (before the daily plan)`
            : [
                pickedRecord.recall ? '✓ recall' : '✗ recall',
                pickedRecord.patch ? '✓ patch' : '· patch',
                pickedRecord.reviews ? '✓ reviews' : '✗ reviews',
                pickedRecord.close ? '✓ close' : '· close',
                `${pickedRecord.cards} cards`,
              ].join('  ')}
        </p>
      ) : (
        <p className="muted small num" style={{ margin: '8px 0 0' }}>
          Minimum met on {met} of the last {elapsed} days. Columns are weeks, Monday at the top. Tap a day.
        </p>
      )}
    </>
  );
}
