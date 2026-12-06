// Today: your streak, today's XP, the reviews waiting for you, and the week ahead.
import { useState } from 'react';
import { addDays, dayKey, dayStart } from '../core/dates';
import { interleave, isHeavyWeek, shuffle, type QueueItem } from '../core/queue';
import { isBuilt } from '../core/types';
import { isWeeklyReviewDay } from '../core/weekly';
import { dailyPlan, type PlanStep } from '../core/plan';
import { useApp } from '../state';
import { Guide } from '../ui/Guide';

const QUICK = 5;

export function Today({ onStart, onOpenDecks, onOpenWeekly }: { onStart: (items: QueueItem[], title: string, mode?: 'due' | 'practice') => void; onOpenDecks: () => void; onOpenWeekly: () => void }) {
  const { stats, queue, next7, settings, weekly, decks, replayed, concepts } = useApp();
  const weeklyCount = weekly.deeper.length + weekly.upgrade.length + weekly.consolidate.length;
  const sunday = isWeeklyReviewDay(Date.now());
  const [extraNew, setExtraNew] = useState(false);
  const due = queue.due.filter((i) => isBuilt(i.card));
  const fresh = queue.fresh.filter((i) => isBuilt(i.card));
  const heavy = isHeavyWeek(next7, fresh.length, settings.weeklyCap);
  const newToday = heavy && !extraNew ? [] : fresh;
  const total = due.length + newToday.length;
  const { streak } = stats;
  const lockedConcepts = new Set(queue.locked.map((i) => `${i.deck.id}/${i.card.concept}`)).size;

  const nextDay = next7.findIndex((n, i) => i > 0 && n > 0);
  const plan = dailyPlan({ decks, progress: replayed.progress, scored: replayed.scored, queue, concepts, newToday, now: Date.now() });

  return (
    <div className="screen">
      <h1>Today</h1>

      <div className="stats">
        <div className="stat"><b>{streak.current}</b><span>day streak</span></div>
        <div className="stat"><b>{stats.todayXp}</b><span>XP today</span></div>
        <div className="stat"><b>{total}</b><span>to review</span></div>
      </div>

      <p className="muted small" style={{ marginTop: 0 }}>
        {streak.todayDone
          ? 'Today counts toward your streak.'
          : streak.current > 0
            ? 'Answer one card today to keep your streak.'
            : 'Answer one card to start a streak.'}{' '}
        {streak.freezeAvailable ? 'Weekly freeze ready.' : 'Freeze used this week.'}
      </p>

      <TodaysPlan steps={plan.steps} onStart={onStart} onOpenDecks={onOpenDecks} />

      {total > 0 ? (
        <div className="panel">
          <h3>Reviews</h3>
          <p className="muted" style={{ margin: '4px 0 14px' }}>
            {due.length} due{newToday.length > 0 ? ` · ${newToday.length} new` : ''}
          </p>
          <button
            className="btn primary block"
            onClick={() => onStart(interleave(shuffle([...due, ...newToday])), 'Daily review')}
          >
            Start review
          </button>
          {due.length > QUICK && (
            <button className="btn block" style={{ marginTop: 8 }} onClick={() => onStart(shuffle(due.slice(0, QUICK)), 'Quick 5')}>
              Quick 5 <span className="muted small">the 5 most overdue</span>
            </button>
          )}
        </div>
      ) : (
        <div className="panel">
          <h3>All clear</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            Nothing is due.{' '}
            {nextDay > 0 ? `Next reviews ${nextDay === 1 ? 'tomorrow' : dayStart(addDays(dayKey(Date.now()), nextDay)).toLocaleDateString(undefined, { weekday: 'long' })}.` : ''}{' '}
            You can practice any deck from Decks, without XP.
          </p>
        </div>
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

      {lockedConcepts > 0 && (
        <div className="notice">
          <p style={{ margin: 0 }}>
            {queue.locked.length} new cards in {lockedConcepts} {lockedConcepts === 1 ? 'concept wait' : 'concepts wait'} for
            you to study the concept first. Study it from your notes, then add its cards.
          </p>
          <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onOpenDecks}>Choose a concept →</button>
        </div>
      )}

      {(weeklyCount > 0 || sunday) && (
        <div className={`panel ${sunday ? 'accent' : ''}`} style={{ marginTop: 12 }}>
          <h3>Weekly review{sunday ? ': it’s Sunday' : ''}</h3>
          <p className="muted small" style={{ margin: '4px 0 12px' }}>
            {weekly.deeper.length} to go deeper on · {weekly.upgrade.length} ready to upgrade · {weekly.consolidate.length} to consolidate
          </p>
          <button className="btn block" onClick={onOpenWeekly}>Open weekly review</button>
        </div>
      )}

      <h2>The week ahead</h2>
      <WeekAhead counts={next7} />

      {queue.gaps.length > 0 && (
        <p className="notice">
          {queue.gaps.length} {queue.gaps.length === 1 ? 'card is' : 'cards are'} waiting on your notes (marked GAP). See Decks.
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

function TodaysPlan({ steps, onStart, onOpenDecks }: {
  steps: PlanStep[];
  onStart: (items: QueueItem[], title: string, mode?: 'due' | 'practice') => void;
  onOpenDecks: () => void;
}) {
  const mins = steps.reduce((a, s) => a + (s.minutes ?? 0), 0);
  const say = steps.length
    ? `Today's plan. ${steps.map((s, i) => `${i + 1}. ${s.title}.`).join(' ')}`
    : 'You are clear for today. Practice any deck from Decks if you want more.';
  return (
    <div className="panel plan">
      <Guide say={say}>
        {steps.length ? (
          <p style={{ margin: 0 }}>
            Your plan for today: {steps.length} {steps.length === 1 ? 'step' : 'steps'}
            {mins ? `, about ${mins} ${mins === 1 ? 'minute' : 'minutes'} of cards` : ''}. Tap me to hear it.
          </p>
        ) : (
          <p style={{ margin: 0 }}>You're clear for today. Practice any deck from Decks if you want more.</p>
        )}
      </Guide>
      {steps.length > 0 && (
        <ol className="plan-steps">
          {steps.map((s) => (
            <li key={s.kind}>
              <b>{s.title}</b>
              {s.minutes ? <span className="muted small"> · about {s.minutes} min</span> : null}
              <p className="muted small" style={{ margin: '2px 0 8px' }}>{s.detail}</p>
              {s.items ? (
                <button
                  className="btn small"
                  onClick={() => onStart(interleave(shuffle(s.items!)), s.title, s.kind === 'drill' ? 'practice' : 'due')}
                >
                  Start
                </button>
              ) : (
                <button className="btn small" onClick={onOpenDecks}>Open Decks</button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
