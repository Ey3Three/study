// Picks the cards for today's review.
import { dayKey } from './dates';
import { isNew } from './fsrs';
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
  /** Cards waiting on your notes. */
  gaps: QueueItem[];
}

export function buildQueue(
  decks: Deck[],
  progress: Map<string, CardProgress>,
  scored: ScoredEvent[],
  now: number,
  newPerDay: number,
): Queue {
  const today = dayKey(now);
  const startedToday = scored.filter((s) => s.firstReview && dayKey(s.event.ts) === today).length;

  const due: (QueueItem & { dueAt: number })[] = [];
  const fresh: QueueItem[] = [];
  const gaps: QueueItem[] = [];

  for (const deck of decks) {
    for (const card of deck.cards) {
      if (hasGap(card)) {
        gaps.push({ deck, card, isNew: true });
        continue;
      }
      const p = progress.get(cardKey(deck.id, card.id));
      if (!p || isNew(p.fsrs)) fresh.push({ deck, card, isNew: true });
      else if (p.fsrs.due.getTime() <= now) due.push({ deck, card, isNew: false, dueAt: p.fsrs.due.getTime() });
    }
  }

  due.sort((a, b) => a.dueAt - b.dueAt);
  return {
    due: due.map(({ dueAt: _, ...item }) => item),
    fresh: fresh.slice(0, Math.max(0, newPerDay - startedToday)),
    gaps,
  };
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
