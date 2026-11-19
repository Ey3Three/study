import type { Grade, ReviewEvent } from '../src/core/types';

let n = 0;
/** A review event at a local date and time, for tests. */
export function ev(
  at: Date,
  grade: Grade,
  opts: { cardId?: string; deckId?: string; mode?: 'due' | 'practice'; id?: string } = {},
): ReviewEvent {
  return {
    id: opts.id ?? `e${String(++n).padStart(5, '0')}`,
    ts: at.getTime(),
    deckId: opts.deckId ?? 'mi',
    cardId: opts.cardId ?? 'mi-001',
    cardType: 'mc',
    grade,
    mode: opts.mode ?? 'due',
  };
}

/** Local date: day(2026, 11, 19, 9) = Nov 19 2026, 9:00. Month is 1-based. */
export const day = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min);
