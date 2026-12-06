// Rebuilds every card's schedule and every review's XP from the log.
import { isDue, isNew, newCard, retrievability, schedule, type FsrsCard } from './fsrs';
import { dayKey } from './dates';
import { sortEvents } from './log';
import { xpForReview } from './scoring';
import { cardKey, isReview, type LogEvent, type ReviewEvent } from './types';

export interface CardProgress {
  fsrs: FsrsCard;
  /** Scheduled reviews that moved the schedule. */
  reviews: number;
  lastTs?: number;
  lastGrade?: number;
  /** Day key of the last day this card earned XP. */
  xpDay?: string;
}

export interface ScoredEvent {
  event: ReviewEvent;
  xp: number;
  /** True when the review was due and moved the schedule. */
  scheduled: boolean;
  /** Retrievability just before the review. */
  r: number;
  /** True when this review was the card's first scheduled one (a new card started). */
  firstReview: boolean;
}

export interface ReplayResult {
  progress: Map<string, CardProgress>;
  scored: ScoredEvent[];
}

/**
 * Replays the log in time order.
 * A review counts toward the schedule and XP only if the card was due at that moment,
 * so a card reviewed twice (say on two devices) only counts once.
 */
export function replay(events: LogEvent[]): ReplayResult {
  const progress = new Map<string, CardProgress>();
  const scored: ScoredEvent[] = [];

  for (const event of sortEvents(events.filter(isReview))) {
    const key = cardKey(event.deckId, event.cardId);
    let p = progress.get(key);
    if (!p) {
      p = { fsrs: newCard(event.ts), reviews: 0 };
      progress.set(key, p);
    }

    const r = retrievability(p.fsrs, event.ts);
    const scheduled = event.mode === 'due' && isDue(p.fsrs, event.ts);
    const today = dayKey(event.ts);
    const firstReview = isNew(p.fsrs);
    const xp = xpForReview({
      grade: event.grade,
      scheduled,
      earnedToday: p.xpDay === today,
      firstReview,
      retrievability: r,
      difficulty: p.fsrs.difficulty,
    });

    if (scheduled) {
      p.fsrs = schedule(p.fsrs, event.ts, event.grade);
      p.reviews++;
    }
    if (xp > 0) p.xpDay = today;
    p.lastTs = event.ts;
    p.lastGrade = event.grade;
    scored.push({ event, xp, scheduled, r, firstReview: scheduled && firstReview });
  }

  return { progress, scored };
}
