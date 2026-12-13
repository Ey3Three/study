// The weekly review: what to go deeper on, what's ready to upgrade, what to consolidate and preview.
import { dayKey, weekKey } from './dates';
import type { Marks } from './marks';
import type { ConceptInfo } from './mastery';
import type { ScoredEvent } from './replay';
import { cardKey, hasGap, type Card, type Deck } from './types';

/** Reviews in a row that put a card on a list. */
export const RUN = 3;

export interface WeeklyItem {
  deck: Deck;
  card: Card;
  /** When the third review in the run happened. Handling the card in a weekly review after this clears it. */
  runAt: number;
}

export interface WeeklyReview {
  /** Missed the last 3 scheduled reviews in a row: rewrite it, split it, add a hook, or let it go. */
  deeper: WeeklyItem[];
  /** Recalled the last 3 scheduled reviews in a row: ready to merge into a harder, higher-order card. */
  upgrade: WeeklyItem[];
  /** Concepts you studied or practiced this week with no brain dump since: explain them from memory. */
  consolidate: { deck: Deck; info: ConceptInfo }[];
  /** Concepts not studied yet: what's coming next. */
  preview: { deck: Deck; info: ConceptInfo }[];
}

export function weeklyReview(
  decks: Deck[],
  scored: ScoredEvent[],
  marks: Marks,
  concepts: { deck: Deck; info: ConceptInfo[] }[],
  now: number,
): WeeklyReview {
  // Scheduled grades per card, oldest first.
  const runs = new Map<string, { grade: number; ts: number }[]>();
  for (const s of scored) {
    if (!s.scheduled) continue;
    const key = cardKey(s.event.deckId, s.event.cardId);
    const list = runs.get(key) ?? [];
    list.push({ grade: s.event.grade, ts: s.event.ts });
    runs.set(key, list);
  }

  const deeper: WeeklyItem[] = [];
  const upgrade: WeeklyItem[] = [];
  for (const deck of decks) {
    for (const card of deck.cards) {
      const key = cardKey(deck.id, card.id);
      if (hasGap(card) || marks.suspended.has(key)) continue;
      const list = runs.get(key);
      if (!list || list.length < RUN) continue;
      const handledAt = marks.weeklyAt.get(key) ?? 0;
      const missed = list[list.length - 1].grade === 1;
      // Walk back to the start of the current run of misses (or of recalls).
      // For misses, only count misses after weeklyAt so a card that keeps slipping re-flags after 3 new misses.
      let start = list.length - 1;
      while (
        start > 0 &&
        (list[start - 1].grade === 1) === missed &&
        (!missed || list[start - 1].ts > handledAt)
      ) {
        start--;
      }
      if (missed && list[start].ts <= handledAt) continue;
      if (list.length - start < RUN) continue;
      const runAt = list[start + RUN - 1].ts;
      if (handledAt >= runAt) continue;
      (missed ? deeper : upgrade).push({ deck, card, runAt });
    }
  }

  const today = dayKey(now);
  const weekStart = weekKey(today);
  const inWeek = (ts: number) => {
    const dk = dayKey(ts);
    return dk >= weekStart && dk <= today;
  };
  const touched = new Set(
    scored.filter((s) => inWeek(s.event.ts)).map((s) => `${s.event.deckId}/${s.event.cardId}`),
  );
  const consolidate = concepts.flatMap(({ deck, info }) =>
    info
      .filter((i) => i.stage === 'rookie')
      .filter((i) => i.cards.some((c) => touched.has(cardKey(deck.id, c.id))))
      .filter((i) => !i.dumps.some((d) => inWeek(d.ts)))
      .map((i) => ({ deck, info: i })),
  );
  const preview = concepts.flatMap(({ deck, info }) => info.filter((i) => i.stage === 'new').slice(0, 1).map((i) => ({ deck, info: i })));

  return { deeper, upgrade, consolidate, preview };
}

/** Sunday, the day your i3 Weekly Review runs. */
export const isWeeklyReviewDay = (now: number) => new Date(now).getDay() === 0;
