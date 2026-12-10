// Picks the cards for today's review.
import { addDays, dayKey, dayStart } from './dates';
import { isNew } from './fsrs';
import type { Marks } from './marks';
import { conceptOf, isUnlocked } from './mastery';
import type { CardProgress, ScoredEvent } from './replay';
import { cardKey, hasGap, type Card, type Deck } from './types';

export interface QueueItem {
  deck: Deck;
  card: Card;
  isNew: boolean;
}

export interface Queue {
  due: QueueItem[];
  /** New cards you can still start today, within the daily limit. */
  fresh: QueueItem[];
  /** New cards waiting for you to study their concept. */
  locked: QueueItem[];
  /** New cards in concepts that aren't a focus right now. */
  unfocused: QueueItem[];
  /** Cards waiting on your notes. */
  gaps: QueueItem[];
  /** Cards you suspended. */
  suspended: QueueItem[];
}

export function buildQueue(
  decks: Deck[],
  progress: Map<string, CardProgress>,
  scored: ScoredEvent[],
  now: number,
  newPerDay: number,
  marks: Marks,
): Queue {
  const today = dayKey(now);
  const startedToday = scored.filter((s) => s.firstReview && dayKey(s.event.ts) === today).length;

  const due: (QueueItem & { dueAt: number })[] = [];
  const fresh: QueueItem[] = [];
  const locked: QueueItem[] = [];
  const unfocused: QueueItem[] = [];
  const gaps: QueueItem[] = [];
  const suspended: QueueItem[] = [];

  for (const deck of decks) {
    for (const card of deck.cards) {
      const key = cardKey(deck.id, card.id);
      if (hasGap(card)) {
        gaps.push({ deck, card, isNew: true });
        continue;
      }
      const p = progress.get(key);
      const fresh_ = !p || isNew(p.fsrs);
      if (marks.suspended.has(key)) {
        suspended.push({ deck, card, isNew: fresh_ });
        continue;
      }
      if (fresh_) {
        const item = { deck, card, isNew: true };
        const concept = conceptOf(deck, card);
        // New cards come only from your focus concepts. Cards with no concept (your own cards) always can.
        if (concept !== null && !marks.focus.has(`${deck.id}/${concept}`)) unfocused.push(item);
        else if (isUnlocked(deck, concept, progress, marks)) fresh.push(item);
        else locked.push(item);
      } else if (p.fsrs.due.getTime() <= now) due.push({ deck, card, isNew: false, dueAt: p.fsrs.due.getTime() });
    }
  }

  due.sort((a, b) => a.dueAt - b.dueAt);
  // New cards come in a different order each day, so you learn each card, not its neighbors.
  const order = (i: QueueItem) => hash(`${today}|${cardKey(i.deck.id, i.card.id)}`);
  fresh.sort((a, b) => order(a) - order(b));
  return {
    due: due.map(({ dueAt: _, ...item }) => item),
    fresh: fresh.slice(0, Math.max(0, newPerDay - startedToday)),
    locked,
    unfocused,
    gaps,
    suspended,
  };
}

/**
 * Reviews already scheduled for each of the next `days` days, today first.
 * Anything overdue counts toward today. Suspended and GAP cards are left out.
 */
export function forecast(decks: Deck[], progress: Map<string, CardProgress>, marks: Marks, now: number, days = 7): number[] {
  const today = dayKey(now);
  const ends = Array.from({ length: days }, (_, i) => dayStart(addDays(today, i + 1)).getTime());
  const counts = new Array(days).fill(0);
  for (const deck of decks) {
    for (const card of deck.cards) {
      const key = cardKey(deck.id, card.id);
      const p = progress.get(key);
      if (!p || isNew(p.fsrs) || hasGap(card) || marks.suspended.has(key)) continue;
      const i = ends.findIndex((end) => p.fsrs.due.getTime() < end);
      if (i >= 0) counts[i]++;
    }
  }
  return counts;
}

/** Rough reviews a new card adds in its first week (the first look plus one or two follow-ups). */
export const NEW_CARD_WEEK_LOAD = 2;

/** True when today's new cards would push the coming week past your weekly limit. */
export function isHeavyWeek(next7: number[], freshCount: number, weeklyCap: number): boolean {
  if (weeklyCap <= 0) return false;
  const total = next7.reduce((a, b) => a + b, 0);
  return total + freshCount * NEW_CARD_WEEK_LOAD > weeklyCap;
}

/** Mixes decks so one subject doesn't come in a long block. */
export function interleave<T extends { deck: Deck }>(items: T[]): T[] {
  const byDeck = new Map<string, T[]>();
  for (const item of items) {
    const list = byDeck.get(item.deck.id) ?? [];
    list.push(item);
    byDeck.set(item.deck.id, list);
  }
  const lists = [...byDeck.values()];
  const out: T[] = [];
  for (let i = 0; out.length < items.length; i++) {
    for (const list of lists) if (i < list.length) out.push(list[i]);
  }
  return out;
}

/** Fisher–Yates shuffle with an optional random source (for tests). */
export function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Small stable string hash (FNV-1a). */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
