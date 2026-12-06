// Today: your guide and the day's plan up front, the streak and XP in a small bar above.
import { useState } from 'react';
import { addDays, dayKey, dayStart } from '../core/dates';
import { dailyPlan, type PlanStep } from '../core/plan';
import { interleave, isHeavyWeek, shuffle, type QueueItem } from '../core/queue';
import { isBuilt } from '../core/types';
import { isWeeklyReviewDay } from '../core/weekly';
import { useApp } from '../state';
import { Guide, type Pose } from '../ui/Guide';

const QUICK = 5;
type Start = (items: QueueItem[], title: string, mode?: 'due' | 'practice') => void;

/** The guide's pose follows the first thing on the plan. */
const POSE_FOR: Record<PlanStep['kind'], Pose> = {
  due: 'warrior',
  drill: 'downdog',
  explain: 'seated',
  new: 'tree',
  preview: 'seated',
  study: 'tree',
};

export function Today({ onStart, onOpenDecks, onOpenWeekly }: { onStart: Start; onOpenDecks: () => void; onOpenWeekly: () => void }) {
  const { stats, queue, next7, settings, weekly, decks, replayed, concepts } = useApp();
  const weeklyCount = weekly.deeper.length + weekly.upgrade.length + weekly.consolidate.length;
  const sunday = isWeeklyReviewDay(Date.now());
  const [extraNew, setExtraNew] = useState(false);
  const due = queue.due.filter((i) => isBuilt(i.card));
  const fresh = queue.fresh.filter((i) => isBuilt(i.card));
  const heavy = isHeavyWeek(next7, fresh.length, settings.weeklyCap);
  const newToday = heavy && !extraNew ? [] : fresh;
  const reviewCount = due.length + newToday.length;
  const { streak } = stats;
  const lockedConcepts = new Set(queue.locked.map((i) => `${i.deck.id}/${i.card.concept}`)).size;
  const plan = dailyPlan({ decks, progress: replayed.progress, scored: replayed.scored, queue, concepts, newToday, now: Date.now(), conceptCap: settings.conceptCap });
  const steps = plan.steps;
  const mins = steps.reduce((a, s) => a + (s.minutes ?? 0), 0);
  const nextDay = next7.findIndex((n, i) => i > 0 && n > 0);
  const pose: Pose = steps.length ? POSE_FOR[steps[0].kind] : 'twist';

  return (
    <div className="screen">
      <div className="hud" aria-label="Your stats">
        <span><b className="num">{streak.current}</b> day streak{streak.todayDone ? ' ✓' : ''}</span>
        <span><b className="num">{stats.todayXp}</b> XP today</span>
        <span><b className="num">{reviewCount}</b> to review</span>
      </div>

      <Guide pose={pose}>
        {steps.length ? (
          <p>
            {steps.length === 1 ? 'One thing today' : `${steps.length} things today`}
            {mins ? `, about ${mins} ${mins === 1 ? 'minute' : 'minutes'} of cards` : ''}.
            {!streak.todayDone && streak.current > 0 ? ' One card keeps your streak.' : ''}
          </p>
        ) : (
          <p>
            You're clear for today.
            {nextDay > 0 ? ` Next reviews ${nextDay === 1 ? 'tomorrow' : dayStart(addDays(dayKey(Date.now()), nextDay)).toLocaleDateString(undefined, { weekday: 'long' })}.` : ''}{' '}
            Practice any deck from Decks if you want more.
          </p>
        )}
      </Guide>

      {reviewCount > 0 && (
        <div className="start-row">
          <button className="btn primary block" onClick={() => onStart(interleave(shuffle([...due, ...newToday])), 'Daily review')}>
            Start review · {reviewCount}
          </button>
          {due.length > QUICK && (
            <button className="btn block" onClick={() => onStart(shuffle(due.slice(0, QUICK)), 'Quick 5')}>
              Quick 5
            </button>
          )}
        </div>
      )}

      {steps.length > 0 && (
        <ol className="plan-steps">
          {steps.map((s, i) => (
            <li key={s.kind} className="panel">
              <div className="step-head">
                <span className="step-no">{i + 1}</span>
                <b>{s.title}</b>
              </div>
              <p className="muted small">{s.detail}{s.minutes ? ` About ${s.minutes} min.` : ''}</p>
              {s.items ? (
                <button className="btn small" onClick={() => onStart(interleave(shuffle(s.items!)), s.title, s.kind === 'drill' ? 'practice' : 'due')}>
                  Start
                </button>
              ) : (
                <button className="btn small" onClick={onOpenDecks}>Open Decks</button>
              )}
            </li>
          ))}
        </ol>
      )}

      {heavy && fresh.length > 0 && !extraNew && (
        <div className="notice">
          <p style={{ margin: 0 }}>
            The next 7 days already hold {next7.reduce((a, b) => a + b, 0)} reviews. New cards would push the week past
            your limit of {settings.weeklyCap}, so they're held back today.
          </p>
          <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={() => setExtraNew(true)}>
            Add {fresh.length} new anyway
          </button>
        </div>
      )}

      {(weeklyCount > 0 || sunday) && (
        <div className={`panel ${sunday ? 'accent' : ''}`} style={{ marginTop: 12 }}>
          <h3>Weekly review{sunday ? ': it’s Sunday' : ''}</h3>
          <p className="muted small" style={{ margin: '6px 0 12px' }}>
            {weekly.deeper.length} to go deeper on · {weekly.upgrade.length} ready to upgrade · {weekly.consolidate.length} to consolidate
          </p>
          <button className="btn block" onClick={onOpenWeekly}>Open weekly review</button>
        </div>
      )}

      <h2>The week ahead</h2>
      <WeekAhead counts={next7} />

      {(lockedConcepts > 0 || queue.gaps.length > 0) && (
        <p className="muted small" style={{ marginTop: 16 }}>
          {lockedConcepts > 0 && <>{queue.locked.length} new cards in {lockedConcepts} {lockedConcepts === 1 ? 'concept wait' : 'concepts wait'} for you to study the concept first. </>}
          {queue.gaps.length > 0 && <>{queue.gaps.length} {queue.gaps.length === 1 ? 'card waits' : 'cards wait'} on your notes (marked GAP). </>}
          <button className="btn quiet small" style={{ padding: 0, minHeight: 0 }} onClick={onOpenDecks}>See Decks →</button>
        </p>
      )}
    </div>
  );
}

function WeekAhead({ counts }: { counts: number[] }) {
  const today = dayKey(Date.now());
  const max = Math.max(1, ...counts);
  const label = (i: number) =>
    i === 0 ? 'Today' : dayStart(addDays(today, i)).toLocaleDateString(undefined, { weekday: 'narrow' });
  return (
    <div className="panel">
      <div className="week-bars" role="img" aria-label={`Reviews scheduled: ${counts.map((n, i) => `${i === 0 ? 'today' : `day ${i + 1}`} ${n}`).join(', ')}`}>
        {counts.map((n, i) => (
          <div key={i} className={n ? '' : 'zero'} style={{ height: `${(n / max) * 100}%` }} title={`${n} reviews`} />
        ))}
      </div>
      <div className="week-labels num">{counts.map((n, i) => <span key={i}>{n}</span>)}</div>
      <div className="week-labels">{counts.map((_, i) => <span key={i}>{label(i)}</span>)}</div>
      <p className="muted small" style={{ margin: '8px 0 0' }}>
        {counts.reduce((a, b) => a + b, 0)} reviews already scheduled. Overdue cards count toward today.
      </p>
    </div>
  );
}
