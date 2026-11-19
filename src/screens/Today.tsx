// Today: your streak, today's XP, and the reviews waiting for you.
import { interleave, type QueueItem } from '../core/queue';
import { cardTypeOf } from '../core/types';
import { useApp } from '../state';

const BUILT = new Set(['mc', 'flip']);

export function Today({ onStart }: { onStart: (items: QueueItem[], title: string) => void }) {
  const { stats, queue, replayed } = useApp();
  const due = queue.due.filter((i) => BUILT.has(cardTypeOf(i.card)));
  const fresh = queue.fresh.filter((i) => BUILT.has(cardTypeOf(i.card)));
  const total = due.length + fresh.length;
  const { streak } = stats;

  const nextDue = [...replayed.progress.values()]
    .map((p) => p.fsrs.due.getTime())
    .filter((t) => t > Date.now())
    .sort((a, b) => a - b)[0];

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
          ? "Today counts toward your streak."
          : streak.current > 0
            ? 'Answer one card today to keep your streak.'
            : 'Answer one card to start a streak.'}{' '}
        {streak.freezeAvailable ? 'Weekly freeze ready.' : 'Freeze used this week.'}
      </p>

      {total > 0 ? (
        <div className="panel">
          <h3>Reviews</h3>
          <p className="muted" style={{ margin: '4px 0 14px' }}>
            {due.length} due{fresh.length > 0 ? ` · ${fresh.length} new` : ''}
          </p>
          <button className="btn primary block" onClick={() => onStart(interleave([...due, ...fresh]), 'Daily review')}>
            Start review
          </button>
        </div>
      ) : (
        <div className="panel">
          <h3>All clear</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            Nothing is due.{' '}
            {nextDue ? `Next card comes back ${new Date(nextDue).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}.` : ''}{' '}
            You can practice any deck from Decks, without XP.
          </p>
        </div>
      )}

      {queue.gaps.length > 0 && (
        <p className="notice">
          {queue.gaps.length} {queue.gaps.length === 1 ? 'card is' : 'cards are'} waiting on your notes (marked GAP). See Decks.
        </p>
      )}
    </div>
  );
}
