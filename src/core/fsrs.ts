// The spaced repetition scheduler (FSRS, via ts-fsrs).
import { createEmptyCard, fsrs, State, type Card as FsrsCard, type Grade as FsrsGrade } from 'ts-fsrs';
import type { Grade } from './types';

export type { FsrsCard };
export { State };

/**
 * Day-based scheduling: a missed card comes back tomorrow, not in ten minutes.
 * Missed cards still get one more look at the end of a session, as practice.
 * Fuzz spreads intervals by a day or two so cards learned together don't all come back
 * on the same day. Its randomness is seeded from the review itself, so every device
 * replaying the same log gets the same schedule.
 */
export const scheduler = fsrs({
  request_retention: 0.9,
  enable_short_term: false,
  enable_fuzz: true,
});

export const newCard = (now: number): FsrsCard => createEmptyCard(new Date(now));

export function schedule(card: FsrsCard, now: number, grade: Grade): FsrsCard {
  return scheduler.next(card, new Date(now), grade as FsrsGrade).card;
}

/** Chance you can still recall the card right now (0 to 1). A card never studied is 0. */
export function retrievability(card: FsrsCard, now: number): number {
  if (card.state === State.New) return 0;
  return scheduler.get_retrievability(card, new Date(now), false);
}

export const isNew = (card: FsrsCard) => card.state === State.New;

export const isDue = (card: FsrsCard, now: number) =>
  card.state === State.New || card.due.getTime() <= now;
