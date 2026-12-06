// You against your past self: this week against last week, and personal bests.
import { addDays, dayKey, dayStart, weekKey } from '../core/dates';
import { useApp } from '../state';

const fmtDay = (key: string) => dayStart(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function Progress() {
  const { stats, badges } = useApp();
  const thisWeek = weekKey(dayKey(Date.now()));
  const days = Array.from({ length: 7 }, (_, i) => addDays(thisWeek, i));
  const lastWeekDays = days.map((d) => addDays(d, -7));
  const max = Math.max(1, ...days.map((d) => stats.xpByDay.get(d) ?? 0), ...lastWeekDays.map((d) => stats.xpByDay.get(d) ?? 0));
  const diff = stats.thisWeekXp - stats.lastWeekXp;

  return (
    <div className="screen">
      <h1>Progress</h1>

      <div className="panel" style={{ marginTop: 16 }}>
        <h3>This week against last week</h3>
        <p className="num" style={{ margin: '6px 0 0' }}>
          <b>{stats.thisWeekXp} XP</b> <span className="muted">vs {stats.lastWeekXp} XP last week</span>
        </p>
        <p className="muted small" style={{ margin: '2px 0 0' }}>
          {diff > 0 ? `${diff} XP ahead of last week.` : diff < 0 ? `${-diff} XP to match last week.` : 'Level with last week.'}
        </p>
        <WeekBars days={days} xpByDay={stats.xpByDay} max={max} />
      </div>

      <h2>Every day you studied</h2>
      <div className="panel">
        <HeatMap reviewsByDay={stats.reviewsByDay} />
      </div>

      <h2>Personal bests</h2>
      <div className="stats">
        <div className="stat"><b>{stats.streak.best}</b><span>longest streak</span></div>
        <div className="stat"><b>{stats.bestDay?.xp ?? 0}</b><span>best day{stats.bestDay ? `, ${fmtDay(stats.bestDay.day)}` : ''}</span></div>
        <div className="stat"><b>{stats.bestWeek?.xp ?? 0}</b><span>best week{stats.bestWeek ? `, from ${fmtDay(stats.bestWeek.week)}` : ''}</span></div>
      </div>

      <h2>Badges</h2>
      <ul className="badges">
        {badges.map((b) => (
          <li key={b.id} className={b.earned ? 'earned' : ''}>
            <b>{b.label}</b>
            <span>{b.earned ? 'Earned' : b.needs}</span>
          </li>
        ))}
      </ul>

      <p className="muted small num">
        {stats.totalReviews} reviews · {stats.totalXp} XP in total · current streak {stats.streak.current}
        {stats.streak.frozenDays.length ? ` (freeze covered ${stats.streak.frozenDays.map(fmtDay).join(', ')})` : ''}
      </p>
    </div>
  );
}

function WeekBars({ days, xpByDay, max }: { days: string[]; xpByDay: Map<string, number>; max: number }) {
  return (
    <>
      <div className="week-bars" role="img" aria-label="XP per day this week">
        {days.map((d) => {
          const xp = xpByDay.get(d) ?? 0;
          return <div key={d} className={xp ? '' : 'zero'} style={{ height: `${(xp / max) * 100}%` }} title={`${fmtDay(d)}: ${xp} XP`} />;
        })}
      </div>
      <div className="week-labels">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <span key={i}>{l}</span>)}</div>
    </>
  );
}

const WEEKS = 16;

/** The last 16 weeks, one square per day, darker for more cards answered. */
function HeatMap({ reviewsByDay }: { reviewsByDay: Map<string, number> }) {
  const today = dayKey(Date.now());
  const start = addDays(weekKey(today), -7 * (WEEKS - 1));
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i));
  const max = Math.max(1, ...days.map((d) => reviewsByDay.get(d) ?? 0));
  const level = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const studied = days.filter((d) => d <= today && (reviewsByDay.get(d) ?? 0) > 0).length;
  return (
    <>
      <div className="heat" role="img" aria-label={`Studied on ${studied} of the last ${WEEKS * 7} days`}>
        {days.map((d) => {
          const n = reviewsByDay.get(d) ?? 0;
          return <i key={d} className={d > today ? 'future' : `h${level(n)}`} title={`${fmtDay(d)}: ${n} cards`} />;
        })}
      </div>
      <p className="muted small num" style={{ margin: '8px 0 0' }}>
        {studied} study {studied === 1 ? "day" : "days"} in the last {WEEKS} weeks. Columns are weeks, Monday at the top.
      </p>
    </>
  );
}
