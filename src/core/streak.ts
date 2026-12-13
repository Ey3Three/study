// Daily streak with one automatic freeze per week.
import { addDays, dayKey, weekKey } from './dates';

export interface StreakInfo {
  current: number;
  best: number;
  /** You've studied today. */
  todayDone: boolean;
  /** This week's freeze hasn't been used. */
  freezeAvailable: boolean;
  /** Days a freeze covered, as day keys. */
  frozenDays: string[];
}

/**
 * A day counts when you answered at least one card. Opening the app doesn't count.
 * One missed day per ISO week (Monday to Sunday) is covered by a freeze automatically.
 * Two missed days in a row, or a second miss in the same week, ends the streak.
 * Today never breaks the streak: you still have until midnight.
 */
export function computeStreak(activeDays: Iterable<string>, now: number): StreakInfo {
  const active = new Set(activeDays);
  const today = dayKey(now);
  const usedWeeks = new Set<string>();
  const frozenDays: string[] = [];
  const sorted = [...active].sort();

  let current = 0;
  let best = 0;
  let missedYesterday = false;

  if (sorted.length > 0) {
    for (let d = sorted[0]; d <= today; d = addDays(d, 1)) {
      if (active.has(d)) {
        current++;
        missedYesterday = false;
      } else if (d === today) {
        // Still time to study today.
      } else if (current > 0 && !missedYesterday && !usedWeeks.has(weekKey(d))) {
        usedWeeks.add(weekKey(d));
        frozenDays.push(d);
        missedYesterday = true;
      } else {
        current = 0;
        missedYesterday = false;
      }
      best = Math.max(best, current);
    }
  }

  return {
    current,
    best,
    todayDone: active.has(today),
    freezeAvailable: !usedWeeks.has(weekKey(today)) && !missedYesterday,
    frozenDays: frozenDays.filter((d) => current > 0 && d >= streakStart(active, frozenDays, today)),
  };
}

/** First day of the streak that is still running (used to report only its frozen days). */
function streakStart(active: Set<string>, frozen: string[], today: string): string {
  const frozenSet = new Set(frozen);
  let d = active.has(today) ? today : addDays(today, -1);
  while (active.has(addDays(d, -1)) || frozenSet.has(addDays(d, -1))) d = addDays(d, -1);
  return d;
}
