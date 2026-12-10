// Totals for the game layer: deck XP, week against week, personal bests.
import { addDays, dayKey, weekKey } from './dates';
import type { ScoredEvent } from './replay';
import { computeStreak, type StreakInfo } from './streak';

export interface Stats {
  totalXp: number;
  xpByDeck: Map<string, number>;
  xpByDay: Map<string, number>;
  todayXp: number;
  thisWeekXp: number;
  lastWeekXp: number;
  bestDay: { day: string; xp: number } | null;
  bestWeek: { week: string; xp: number } | null;
  reviewsToday: number;
  totalReviews: number;
  /** Scheduled reviews only (practice left out), for milestones. */
  scheduledReviews: number;
  /** Cards answered per day, practice included, for the calendar. */
  reviewsByDay: Map<string, number>;
  streak: StreakInfo;
}

/**
 * `counted` overrides which days count toward the streak (the daily plan's minimum).
 * Without it, any day you answered a card counts.
 */
export function computeStats(scored: ScoredEvent[], now: number, counted?: Iterable<string>): Stats {
  const xpByDeck = new Map<string, number>();
  const xpByDay = new Map<string, number>();
  const xpByWeek = new Map<string, number>();
  const activeDays = new Set<string>();
  const reviewsByDay = new Map<string, number>();
  let scheduledReviews = 0;
  const today = dayKey(now);
  let totalXp = 0;
  let reviewsToday = 0;

  for (const s of scored) {
    const day = dayKey(s.event.ts);
    activeDays.add(day);
    reviewsByDay.set(day, (reviewsByDay.get(day) ?? 0) + 1);
    if (s.scheduled) scheduledReviews++;
    if (day === today) reviewsToday++;
    if (s.xp === 0) continue;
    totalXp += s.xp;
    xpByDeck.set(s.event.deckId, (xpByDeck.get(s.event.deckId) ?? 0) + s.xp);
    xpByDay.set(day, (xpByDay.get(day) ?? 0) + s.xp);
    const week = weekKey(day);
    xpByWeek.set(week, (xpByWeek.get(week) ?? 0) + s.xp);
  }

  const thisWeek = weekKey(today);
  const lastWeek = addDays(thisWeek, -7);

  return {
    totalXp,
    xpByDeck,
    xpByDay,
    todayXp: xpByDay.get(today) ?? 0,
    thisWeekXp: xpByWeek.get(thisWeek) ?? 0,
    lastWeekXp: xpByWeek.get(lastWeek) ?? 0,
    bestDay: maxEntry(xpByDay, 'day'),
    bestWeek: maxEntry(xpByWeek, 'week'),
    reviewsToday,
    totalReviews: scored.length,
    scheduledReviews,
    reviewsByDay,
    streak: computeStreak(counted ?? activeDays, now),
  };
}

function maxEntry<K extends string>(map: Map<string, number>, name: K) {
  let best: ({ xp: number } & Record<K, string>) | null = null;
  for (const [key, xp] of map) {
    if (!best || xp > best.xp) best = { [name]: key, xp } as { xp: number } & Record<K, string>;
  }
  return best;
}
