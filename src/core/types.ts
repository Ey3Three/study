// Shared types for decks, cards and the review log.

/** The literal a deck uses for anything your notes don't supply yet. */
export const GAP = 'GAP';

export type CardType = 'mc' | 'flip' | 'classify' | 'rewrite' | 'map';

interface BaseCard {
  /** Stable id, unique within the deck. Never reuse an id: progress is keyed on it. */
  id: string;
  type?: CardType;
  /** Concept this card tests (an id from the deck's `concepts`). */
  concept?: string;
  /** Link back to the Notion page the card came from. */
  source_url?: string;
  /** Fields you still need to fill from your notes. Cards with gaps stay out of reviews. */
  gaps?: string[];
  /** Fields Claude filled in (never study content) that you should confirm. */
  to_confirm?: string[];
}

/** Multiple choice: the original schema from your MI deck. */
export interface McCard extends BaseCard {
  type?: 'mc';
  q: string;
  o: string[];
  /** Index of the correct option in `o`. */
  c: number;
  /** Explanation shown after answering. */
  x?: string;
  /** Line shown when you answer right. */
  ok?: string;
  /** Line shown when you answer wrong. */
  no?: string;
}

/** Flip card: prompt on the front, answer on the back, you grade yourself. */
export interface FlipCard extends BaseCard {
  type: 'flip';
  front: string;
  back: string;
  x?: string;
}

export type Card = McCard | FlipCard;

export interface Concept {
  id: string;
  label: string;
}

export interface Deck {
  id: string;
  title: string;
  version?: number;
  source_url?: string;
  concepts?: Concept[];
  cards: Card[];
}

/** FSRS grades: 1 Again, 2 Hard, 3 Good, 4 Easy. */
export type Grade = 1 | 2 | 3 | 4;

/**
 * One answered card. The log of these events is the only progress that is stored;
 * schedules, XP, levels and the streak are all recomputed from it.
 */
export interface ReviewEvent {
  /** Random unique id, so logs from two devices merge without duplicates. */
  id: string;
  /** Milliseconds since epoch. */
  ts: number;
  deckId: string;
  cardId: string;
  cardType: CardType;
  grade: Grade;
  /** 'due' = a scheduled review. 'practice' = extra drilling: 0 XP, schedule untouched. */
  mode: 'due' | 'practice';
}

export const cardKey = (deckId: string, cardId: string) => `${deckId}/${cardId}`;

export const cardTypeOf = (card: Card): CardType => card.type ?? 'mc';

/** True when a card still has holes your notes need to fill. */
export function hasGap(card: Card): boolean {
  if (card.gaps && card.gaps.length > 0) return true;
  return Object.values(card).some(
    (v) => v === GAP || (Array.isArray(v) && v.some((item) => item === GAP)),
  );
}
